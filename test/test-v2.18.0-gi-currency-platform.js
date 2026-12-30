/**
 * v2.18.0 游戏投入——逐笔币种分桶 + Steam 平台消费分组 守卫测试
 *
 * 零外部依赖：`node test/test-v2.18.0-gi-currency-platform.js`
 * 功能层：切 GI-PURE 纯计算层进 vm 沙箱，验 giAggregate 按行币种分桶、
 * 表情/背景/卡牌/补充包统一归入「Steam 平台消费交易」+ platform 筛选。
 * 接线层：静态守卫钉住 mhParseRow 逐笔检测 / mhLoadCache 迁移 / 货币 chips 汇入市场行。
 * 变异验证：SME_SCRIPT_PATH 指向临时副本，拆掉修复确认对应断言翻红（仓库不动）。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = process.env.SME_SCRIPT_PATH || path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

// ---- GI-PURE 切片（同 v2.17.0 测试的边界标记法） ----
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
const API = vm.runInContext(source, vm.createContext(sandbox), { filename: 'gi-currency-module.js' });

function plain(v) { return JSON.parse(JSON.stringify(v)); }

/** 混币种市场行：USD 真游戏 + CNY/INR 同名真游戏 + 表情/背景平台条目（USD） */
function mixedMarket() {
    return [
        { game: 'Counter-Strike 2', name: 'AK-47 | 红线', action: 'sold', priceCents: 50000, currency: 'USD', appId: '730', tradeTs: 100 },
        { game: 'Counter-Strike 2', name: 'AK-47 | 红线', action: 'bought', priceCents: 6900, currency: 'CNY', appId: '730', tradeTs: 110 },
        { game: 'Counter-Strike 2', name: 'M4A4 | 二西莫夫', action: 'sold', priceCents: 400000, currency: 'INR', appId: '730', tradeTs: 120 },
        { game: '武侠', name: '兵器', action: 'bought', priceCents: 307, currency: 'USD', appId: '1234', tradeTs: 130 },
        { game: 'Fight or Die 2 稀有 表情', name: ':table_flip:', action: 'sold', priceCents: 244, currency: 'USD', appId: '', tradeTs: 140 },
        { game: 'Wooden House 稀有 个人资料背景', name: 'Wooden House', action: 'sold', priceCents: 224, currency: 'USD', appId: '', tradeTs: 150 },
        { game: '补充包', name: 'CS2 补充包', action: 'sold', priceCents: 11907, currency: 'USD', appId: '', tradeTs: 160 },
    ];
}
function ingameRows() {
    return [
        { game: 'Counter-Strike 2', item: '通行证', qty: 1, amountCents: 6900, currency: 'USD', appId: '730', ts: 900 },
        { game: 'Counter-Strike 2', item: '钥匙', qty: 1, amountCents: 1800, currency: 'CNY', appId: '730', ts: 910 },
    ];
}

// ============================================================
// giAggregate：逐笔币种分桶（功能层）
// ============================================================
test('逐笔币种：USD 视图只聚合 USD 行，CNY/INR 不混入', () => {
    const agg = API.giAggregate(mixedMarket(), ingameRows(), 'USD', 'USD');
    const cs2 = agg.games.find((g) => g.game === 'Counter-Strike 2');
    assert.ok(cs2, 'USD 视图应有 CS2');
    assert.equal(cs2.sellCents, 50000, '只计 USD 卖出（INR 400000 不混入）');
    assert.equal(cs2.buyCents, 0, '只计 USD 买入（CNY 6900 不混入）');
    assert.equal(cs2.ingameCents, 6900, '只计 USD 内购');
    const sm = agg.summary;
    assert.equal(sm.sellCents, 50000 + 244 + 224 + 11907, 'USD 卖出 = 真游戏 + 平台条目');
    assert.equal(sm.buyCents, 307, 'USD 买入只有武侠');
});

test('逐笔币种：切换 INR / CNY 视图各自独立统计', () => {
    const inr = API.giAggregate(mixedMarket(), ingameRows(), 'INR', 'USD');
    assert.equal(inr.games.length, 1, 'INR 视图只有 CS2');
    assert.equal(inr.games[0].sellCents, 400000, 'INR 卖出独立成桶');
    assert.equal(inr.games[0].buyCents, 0);
    assert.equal(inr.games[0].ingameCents, 0, 'INR 无内购行');

    const cny = API.giAggregate(mixedMarket(), ingameRows(), 'CNY', 'USD');
    const cs2 = cny.games.find((g) => g.game === 'Counter-Strike 2');
    assert.equal(cs2.buyCents, 6900, 'CNY 买入独立成桶');
    assert.equal(cs2.ingameCents, 1800, 'CNY 内购独立成桶');
    assert.equal(cs2.sellCents, 0, 'CNY 无卖出行');
    assert.equal(cny.summary.totalSpendCents, 6900 + 1800);
});

test('旧行兼容：无 currency 字段的行按 marketCurrency 回落', () => {
    const rows = [{ game: '武侠', name: '兵器', action: 'sold', priceCents: 1000, appId: '1234', tradeTs: 100 }];
    const agg = API.giAggregate(rows, [], 'USD', 'USD');
    assert.equal(agg.summary.sellCents, 1000, '旧行按 marketCurrency 计入');
    const agg2 = API.giAggregate(rows, [], 'CNY', 'USD');
    assert.equal(agg2.games.length, 0, 'marketCurrency 不匹配时不计入');
});

// ============================================================
// Steam 平台消费分组（功能层）
// ============================================================
test('平台分组：表情/背景/补充包/卡牌统一归入「Steam 平台消费交易」', () => {
    const agg = API.giAggregate(mixedMarket(), [], 'USD', 'USD');
    const names = agg.games.map((g) => g.game);
    assert.equal(names.filter((n) => n === 'Steam 平台消费交易').length, 1, '平台桶唯一');
    assert.ok(!names.includes('Fight or Die 2 稀有 表情'), '表情条目不再单独成游戏');
    assert.ok(!names.includes('Wooden House 稀有 个人资料背景'), '背景条目不再单独成游戏');
    assert.ok(!names.includes('补充包'), '补充包不再单独成游戏');
    const plat = agg.games.find((g) => g.game === 'Steam 平台消费交易');
    assert.equal(plat.sellCents, 244 + 224 + 11907, '平台桶金额 = 表情+背景+补充包');
    assert.equal(plat.itemCount, 3, '平台桶单品明细保留物品粒度');
});

test('筛选：platform 只看平台桶；pure 排除平台桶；summary 同步重算', () => {
    const agg = plain(API.giAggregate(mixedMarket(), ingameRows(), 'USD', 'USD'));
    const plat = API.giApplyFilter(plain(agg.games), 'platform');
    assert.deepEqual(plat.games.map((g) => g.game), ['Steam 平台消费交易']);
    assert.equal(plat.summary.sellCents, 244 + 224 + 11907);
    assert.equal(plat.summary.totalSpendCents, 0, '平台桶无买入/内购');

    const pure = API.giApplyFilter(plain(agg.games), 'pure');
    assert.deepEqual(pure.games.map((g) => g.game).sort(), ['Counter-Strike 2', '武侠']);
    assert.equal(pure.summary.sellCents, 50000, '纯游戏统计不含平台桶');
});

test('平台判定变体：繁体背景 / 英文 Emoticon / Profile Background', () => {
    const rows = [
        { game: '某遊戲 稀有 個人資料背景', name: 'b', action: 'sold', priceCents: 100, currency: 'USD', appId: '', tradeTs: 1 },
        { game: 'Game Rare Emoticon', name: 'e', action: 'sold', priceCents: 100, currency: 'USD', appId: '', tradeTs: 2 },
        { game: 'Game Profile Background', name: 'p', action: 'sold', priceCents: 100, currency: 'USD', appId: '', tradeTs: 3 },
    ];
    const agg = API.giAggregate(rows, [], 'USD', 'USD');
    assert.deepEqual(plain(agg.games.map((g) => g.game)), ['Steam 平台消费交易'], '全部归入平台桶');
    assert.equal(agg.games[0].itemCount, 3);
});

// ============================================================
// 接线守卫（全文静态断言）
// ============================================================
test('接线：mhParseRow 逐笔币种检测 + 按 dc 解析', () => {
    assert.ok(/const curDet = detectCurrencyFromText\(priceText\)/.test(SRC), 'mhParseRow 应逐笔检测币种');
    assert.ok(/priceCents: parsePriceToCents\(priceText, curDet \? curDet\.dc : false\)/.test(SRC), '金额应按检测币种小数位解析');
    assert.ok(/currency: curDet \? curDet\.code : mhCurrencyCode\(\)/.test(SRC), '行应携带 currency 字段（检测不到回落钱包币种）');
});

test('接线：mhLoadCache 旧缓存迁移补 currency', () => {
    const m = SRC.match(/for \(const r of mhState\.rows\) \{\s*\n\s*if \(!r\.currency\) \{[\s\S]{0,400}?detectCurrencyFromText/);
    assert.ok(m, 'mhLoadCache 应有无 currency 行的迁移循环（priceText 补检测）');
    assert.ok(/if \(det && det\.dc\) r\.priceCents = parsePriceToCents\(r\.priceText \|\| '', true\)/.test(SRC), 'dc 币种旧行金额应重算');
});

test('接线：giAggregate 按行币种过滤（不再整批 marketCurrency 门）', () => {
    assert.ok(/if \(\(r\.currency \|\| marketCurrency\) !== currency\) continue;/.test(SRC), '市场行应按行币种跳过');
    assert.ok(!/if \(marketCurrency === currency\) \{/.test(SRC), '旧的整批 marketCurrency 门应已移除');
});

test('接线：货币 chips 汇入市场行币种', () => {
    assert.ok(/for \(const r of \(mhState\.rows \|\| \[\]\)\) if \(r\.currency\) curSet\.add\(r\.currency\)/.test(SRC), 'curSet 应包含市场行币种');
});

test('接线：GI_FILTERS 含 platform 筛选；giAggregate 平台桶路由在位', () => {
    assert.ok(/\{ id: 'platform', label: '平台消费'/.test(SRC), 'GI_FILTERS 应有平台消费 chip');
    assert.ok(/const isPlatform = GI_META_GAME_RE\.test\(r\.game\) \|\| GI_PLATFORM_ITEM_RE\.test\(r\.game\);/.test(SRC), '聚合应把平台条目路由到平台桶');
    assert.ok(/ensure\(isPlatform \? GI_PLATFORM_GAME : r\.game\)/.test(SRC), '平台条目应归入 GI_PLATFORM_GAME');
    assert.ok(/filter === 'platform'\) out = list\.filter\(\(g\) => g\.game === GI_PLATFORM_GAME\)/.test(SRC), 'giApplyFilter 应有 platform 分支');
});

test('版本两处一致且 >= 2.18.0', () => {
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    assert.ok(mv && cv, '应能取到 @version 与 const VERSION');
    assert.equal(mv[1], cv[1], '@version 与 const VERSION 必须一致');
    const parts = cv[1].split('.').map(Number);
    assert.ok(parts[0] > 2 || (parts[0] === 2 && (parts[1] > 18 || (parts[1] === 18))), '版本应 >= 2.18.0');
});
