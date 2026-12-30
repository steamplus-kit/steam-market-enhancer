/**
 * v2.17.0 游戏投入——纯游戏筛选 + 聚合缓存 守卫测试
 *
 * 零外部依赖：`node test/test-v2.17.0-gi-filter-perf.js`
 * 思路同 test-v2.16.0-game-invest.js：切 GI-PURE 纯计算层进 vm 沙箱，
 * 验 giApplyFilter / giSummarize 单源口径 + 接线静态守卫（缓存键 / 筛选 chips / 版本）。
 * 变异验证：SME_SCRIPT_PATH 指向临时副本，拆掉修复确认对应断言翻红（仓库不动）。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = process.env.SME_SCRIPT_PATH || path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

// ---- GI-PURE 切片（同 v2.16.0 测试的边界标记法） ----
const GI_PURE = (() => {
    const a = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层开始（GI-PURE） =====');
    const b = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层结束（GI-PURE） =====', a);
    if (a === -1 || b === -1) throw new Error('未找到 GI-PURE 边界标记');
    return SRC.slice(a, b);
})();

const sandbox = {
    console, Math, JSON, Date, Number, String, Array, Object, Map, Set, RegExp, Error,
    isNaN, parseInt, parseFloat, encodeURIComponent, Infinity,
    DOMParser: class { parseFromString() { throw new Error('not needed'); } },
};
const source = `(function () {\n'use strict';\n${GI_PURE}\n`
    + 'return { giAggregate, giSummarize, giApplyFilter };\n})()';
const API = vm.runInContext(source, vm.createContext(sandbox), { filename: 'gi-filter-module.js' });

function plain(v) { return JSON.parse(JSON.stringify(v)); }

/** 合成聚合输入：补充包 / 卡牌伪游戏 + 真游戏（含内购与纯市场两种） */
function syntheticMarket() {
    return [
        { game: 'Counter-Strike 2', name: 'AK-47 | 红线', action: 'sold', priceCents: 50000, appId: '730', tradeTs: 100 },
        { game: '补充包', name: 'CS2 补充包', action: 'sold', priceCents: 11907, appId: '', tradeTs: 200 },
        { game: 'The Steam Awards - 2017 集换式卡牌', name: 'The Steam Awards - 2017 卡牌', action: 'sold', priceCents: 3069, appId: '', tradeTs: 300 },
        { game: 'Steam Summer 2017 闪亮 集换式卡牌', name: '闪亮卡牌', action: 'sold', priceCents: 2143, appId: '', tradeTs: 400 },
        { game: 'Elona 闪亮 集换式卡牌', name: 'Elona 卡牌', action: 'sold', priceCents: 6639, appId: '', tradeTs: 500 },
        { game: 'Booster Pack', name: 'PUBG Booster Pack', action: 'sold', priceCents: 100, appId: '', tradeTs: 600 },
        { game: 'Team Fortress 2 Trading Cards', name: 'TF2 Card', action: 'sold', priceCents: 50, appId: '', tradeTs: 700 },
        { game: '武侠', name: '兵器', action: 'bought', priceCents: 307, appId: '1234', tradeTs: 800 },
    ];
}
function syntheticIngame() {
    return [
        { game: 'Counter-Strike 2', item: '通行证', qty: 1, amountCents: 6900, currency: 'USD', appId: '730', ts: 900 },
    ];
}
function aggSynthetic() {
    return plain(API.giAggregate(syntheticMarket(), syntheticIngame(), 'USD', 'USD'));
}

// ============================================================
// giApplyFilter 纯函数
// ============================================================
test('giApplyFilter(pure)：剔除补充包/卡牌伪游戏，保留真游戏', () => {
    const agg = aggSynthetic();
    const names = agg.games.map((g) => g.game);
    // v2.18.0：补充包/卡牌伪游戏不再各自成条目，统一归入「Steam 平台消费交易」桶
    assert.ok(names.includes('Steam 平台消费交易'), '全量应含平台消费桶');
    assert.equal(names.filter((n) => n === 'Steam 平台消费交易').length, 1, '平台桶唯一');
    assert.ok(!names.includes('补充包') && !names.includes('Booster Pack'), '伪游戏名不再单独出现');
    const res = API.giApplyFilter(plain(agg.games), 'pure');
    const kept = res.games.map((g) => g.game);
    assert.deepEqual(kept.sort(), ['Counter-Strike 2', '武侠'], '纯游戏只留真游戏: ' + kept.join(','));
    // 变体形态全部覆盖：闪亮/前缀年份/英文 Booster Pack / Trading Cards / 表情 / 背景 / 平台桶本身
    for (const meta of ['补充包', 'The Steam Awards - 2017 集换式卡牌', 'Steam Summer 2017 闪亮 集换式卡牌', 'Elona 闪亮 集换式卡牌', 'Booster Pack', 'Team Fortress 2 Trading Cards', 'Fight or Die 2 稀有 表情', '稀有 个人资料背景', 'Steam 平台消费交易']) {
        assert.equal(API.giApplyFilter([{ game: meta }], 'pure').games.length, 0, meta + ' 应被剔除');
    }
});

test('giApplyFilter(ingame)：只留有内购记录的游戏', () => {
    const agg = aggSynthetic();
    const res = API.giApplyFilter(plain(agg.games), 'ingame');
    assert.deepEqual(res.games.map((g) => g.game), ['Counter-Strike 2']);
});

test('giApplyFilter(all)：summary 与 giAggregate 原生汇总逐字段一致（单源口径）', () => {
    const agg = aggSynthetic();
    const res = API.giApplyFilter(plain(agg.games), 'all');
    // plain() 出参经 JSON 往返是 null-prototype，回程再过一遍对齐原型
    assert.deepEqual(plain(res.summary), agg.summary);
    assert.deepEqual(plain(res.games), agg.games, 'all 不应改动列表');
});

test('giApplyFilter(pure)：筛选后汇总重算正确（卡片脏数据不再污染统计卡）', () => {
    const agg = aggSynthetic();
    const res = API.giApplyFilter(plain(agg.games), 'pure');
    assert.equal(res.summary.gameCount, 2);
    // 纯游戏：CS2 卖出 50000 + 武侠买入 307（卡牌/补充包的 7 条卖出全部剔除）
    assert.equal(res.summary.sellCents, 50000);
    assert.equal(res.summary.sellCount, 1);
    assert.equal(res.summary.buyCents, 307);
    assert.equal(res.summary.ingameCents, 6900);
    assert.equal(res.summary.totalSpendCents, 307 + 6900);
    // maxUnit 汇总只从保留游戏取：CS2 单品 50000（而不是伪游戏的卡牌）
    assert.equal(res.summary.maxUnit.cents, 50000);
    assert.equal(res.summary.maxUnit.game, 'Counter-Strike 2');
});

test('giSummarize：空列表返回零值汇总不抛错', () => {
    const s = API.giSummarize([]);
    assert.equal(s.gameCount, 0);
    assert.equal(s.maxUnit, null);
    assert.equal(s.topItem, null);
});

// ============================================================
// 接线守卫（全文断言）
// ============================================================
test('接线：面板筛选状态 / chips / 点击分支 / 空态', () => {
    assert.ok(/giFilter:\s*'all'/.test(SRC), 'mhUi 应有 giFilter 状态');
    assert.ok(/data-gifilter=/.test(SRC), '工具条应渲染 data-gifilter chips');
    assert.ok(/GI_FILTERS\.map\(filterChip\)/.test(SRC), 'chips 应来自 GI_FILTERS 单源');
    assert.ok(/button\[data-gifilter\]/.test(SRC), '点击处理应有 data-gifilter 分支');
    assert.ok(/giApplyFilter\(fullList,\s*filter\)/.test(SRC), '面板应调用 giApplyFilter 过滤');
    assert.ok(SRC.includes('当前筛选（'), '筛后空态应有独立提示');
    assert.ok(/筛选后重算汇总必须与全量口径逐字段一致/.test(SRC), 'giSummarize 单源纪律注释应在位');
});

test('接线：聚合缓存键必须含两侧数据版本（防脏缓存）', () => {
    const m = SRC.match(/const aggKey = \[([^\]]+)\]/);
    assert.ok(m, '应能定位 aggKey 缓存键构造');
    const keyExpr = m[1];
    assert.ok(keyExpr.includes('mhState.rows.length') && keyExpr.includes('mhState.fetchedAt'), '缓存键须含市场侧行数+时间戳');
    assert.ok(keyExpr.includes('giState.rows.length') && keyExpr.includes('giState.fetchedAt'), '缓存键须含内购侧行数+时间戳');
    assert.ok(/if\s*\(!mhUi\.giAgg\s*\|\|\s*mhUi\.giAgg\.key\s*!==\s*aggKey\)/.test(SRC), '命中判断须比对完整 aggKey');
    assert.ok(/mhUi\.giAgg = \{\s*key:\s*aggKey,\s*agg:\s*giAggregate\(/.test(SRC), '缓存应存 giAggregate 结果');
});

test('接线：版本两处一致且 >= 2.17.0', () => {
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    assert.ok(mv && cv, '应能取到 @version 与 const VERSION');
    assert.equal(mv[1], cv[1], '@version 与 const VERSION 必须一致');
    const parts = cv[1].split('.').map(Number);
    assert.ok(parts[0] > 2 || (parts[0] === 2 && (parts[1] > 17 || (parts[1] === 17))), '版本应 >= 2.17.0');
});
