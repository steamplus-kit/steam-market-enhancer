/**
 * v3.7.3 交易索引缓存持久化守卫（sctl 真机发现）：
 * cache 底层自 v2.0.0 起已是 IndexedDB（无 GM 单键 2MB 限制），但容量守卫
 * CACHE_MAX_ITEM_BYTES=2MB / CACHE_MAX_BYTES=4MB 仍是 GM 时代遗留。
 * 5286 条交易索引实测 3.7MB，每次 mhSaveCache 都被 _remove 丢弃 → 刷新即
 * rows=0 → 点导出又提示重新索引。本守卫钉住：预算已放宽到 IDB 合理值 +
 * 注释说明 + LRU 淘汰保留 + 变异自检。
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

function numConst(name) {
    const m = SRC.match(new RegExp('const\\s+' + name + '\\s*=\\s*(\\d+)\\s*\\*\\s*1024\\s*\\*\\s*1024'));
    assert.ok(m, '找不到 ' + name + ' 的 MB 常量定义');
    return parseInt(m[1], 10);
}

test('[1] IDB 缓存预算已放宽：单条 ≥16MB、总量 ≥32MB', () => {
    const itemMB = numConst('CACHE_MAX_ITEM_BYTES');
    const totalMB = numConst('CACHE_MAX_BYTES');
    assert.ok(itemMB >= 16, '单条预算必须 ≥16MB（5286 条索引实测 3.7MB），实际 ' + itemMB);
    assert.ok(totalMB >= 32, '总预算必须 ≥32MB，实际 ' + totalMB);
    assert.ok(totalMB >= itemMB, '总预算不能小于单条预算');
});

test('[2] 注释须说明「IDB-backed / GM 单键限制已不适用」', () => {
    const a = SRC.indexOf('const CACHE_MAX_BYTES =');
    const b = SRC.indexOf('const cache = {', a);
    assert.ok(a > 0 && b > a, '找不到缓存预算声明区块');
    const block = SRC.slice(Math.max(0, a - 700), b);
    assert.match(block, /IndexedDB|IDB/, '必须说明底层是 IDB');
    assert.match(block, /GM/, '必须说明 GM 单键 2MB 限制已不适用');
    assert.match(block, /交易/, '必须点明被卡住的是交易索引');
});

test('[3] LRU 淘汰仍在（放宽预算 != 取消防护）', () => {
    const a = SRC.indexOf('_evict() {');
    assert.ok(a > 0, '找不到 _evict');
    const body = SRC.slice(a, a + 500);
    assert.match(body, /CACHE_MAX_BYTES/, '淘汰阈值必须仍引用预算常量');
    assert.match(body, /smeStore\.del\(SME_STORE_CACHE/, '淘汰必须真正删 IDB 条目');
});

test('[4] mhSaveCache 仍写入 cache.set（链路未断）', () => {
    const a = SRC.indexOf('function mhSaveCache(');
    const b = SRC.indexOf('\n    }', a);
    assert.ok(a > 0 && b > a, '找不到 mhSaveCache');
    const body = SRC.slice(a, b);
    assert.match(body, /cache\.set\(mhCacheKey\(\)/, '索引必须仍经 cache.set 落盘');
});

test('[5] 版本四处同步 v3.10.4', () => {
    assert.match(SRC, /\/\/ @version\s+3\.10\.4/);
    assert.match(SRC, /const VERSION = '3\.10\.4';/);
    assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /当前版本 `3\.10\.4`/);
    assert.match(fs.readFileSync(path.join(ROOT, 'UPDATE.md'), 'utf8'), /当前版本：\*\*3\.10\.4\*\*/);
});

test('[6] 变异自检：恢复 GM 时代 2MB 守卫后预算断言必须翻红', () => {
    const mutated = SRC.replace('const CACHE_MAX_ITEM_BYTES = 16 * 1024 * 1024;',
        'const CACHE_MAX_ITEM_BYTES = 2 * 1024 * 1024;');
    assert.notEqual(mutated, SRC, '变异锚点应命中');
    const m = mutated.match(/const\s+CACHE_MAX_ITEM_BYTES\s*=\s*(\d+)\s*\*\s*1024\s*\*\s*1024/);
    assert.equal(parseInt(m[1], 10), 2);
    assert.ok(parseInt(m[1], 10) < 16, '回退到 2MB 后 [1] 的断言必须失败（证明守卫确实生效）');
    void vm;
});
