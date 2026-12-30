/**
 * v3.7.3 路由修复：`/market/history` 未被识别为交易历史页。
 *
 * v3.7.0 已把抓取迁到 QueryMyHistory 并新增 XLSX，但 detectPageType 把新历史路由
 * 归为 mylistings，而 initMarketHistoryPanel 只接受 browse → 面板不注入、接口不触发。
 * 本守卫：纯函数验证路由分流 + 静态接线守卫 + 变异自检。
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

function between(a, b) {
    const i = SRC.indexOf(a);
    assert.ok(i > 0, '找不到起点: ' + a);
    const j = SRC.indexOf(b, i);
    assert.ok(j > i, '找不到终点: ' + b);
    return SRC.slice(i, j);
}

const DETECT = between(
    'function detectPageType() {',
    '/**\n     * Steam 客户端内置浏览器');

function detectAt(pathname) {
    const sandbox = { location: { pathname } };
    return vm.runInNewContext(
        DETECT + '\ndetectPageType();',
        sandbox,
        { filename: 'detect-v371.js' });
}

// ============================================================

test('[1] /market/history 分到 markethistory，不再混入 mylistings', () => {
    assert.equal(detectAt('/market/history'), 'markethistory');
    assert.equal(detectAt('/market/history/'), 'markethistory');
    assert.equal(detectAt('/market/activelistings'), 'mylistings');
    assert.equal(detectAt('/market/buyorders'), 'mylistings');
    assert.equal(detectAt('/market/'), 'browse');
});

test('[2] initMarketHistoryPanel 接受 browse 与 markethistory', () => {
    const body = between('function initMarketHistoryPanel() {', 'function cleanupMarketHistoryPanel()');
    assert.match(body, /pt !== 'browse' && pt !== 'markethistory'/,
        '历史面板必须在新历史页放行');
    assert.ok(!/detectPageType\(\) !== 'browse'/.test(body),
        '旧的单 browse 判定必须被替换');
});

test('[3] 初始化与 SPA 导航两处分支都接线', () => {
    const hit = SRC.match(/pageType === 'markethistory'[\s\S]{0,120}?initMarketHistoryPanel\(\)/g);
    assert.ok(hit && hit.length >= 2,
        '首屏与 URL 变化两处都要调用 initMarketHistoryPanel，实际 ' + (hit ? hit.length : 0));
});

test('[4] 版本三处同步 v3.10.4', () => {
    assert.match(SRC, /\/\/ @version\s+3\.10\.4/);
    assert.match(SRC, /const VERSION = '3\.10\.4';/);
});

test('[5] 变异自检：抽掉路由分支后守卫必须变红', () => {
    const mutated = SRC.replace(
        "if (/^\\/market\\/history\\/?$/.test(p)) return 'markethistory';",
        "if (false) return 'markethistory';");
    assert.notEqual(mutated, SRC, '变异锚点应命中');
    const a = mutated.indexOf('function detectPageType() {');
    const b = mutated.indexOf('/**\n     * Steam 客户端内置浏览器', a);
    const pt = vm.runInNewContext(
        mutated.slice(a, b) + '\ndetectPageType();',
        { location: { pathname: '/market/history' } },
        { filename: 'mutant-v371.js' });
    assert.notEqual(pt, 'markethistory',
        '抽掉新分支后 /market/history 不再识别为历史页（证明分支确实生效）');
});
