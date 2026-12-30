'use strict';
/**
 * v2.8.0 报价页卡牌参考价 —— 纯逻辑 + 接线守卫
 *
 * 场景：兄弟脚本（steam-badges-card-view）在交易报价页请求交易卡市场参考价：
 *   sme:request-card-price {ok:true, hashNames:[...]} → 本脚本回 sme:card-price {ok:true, prices:{}}
 * 口径统一在本脚本（价格事实源），兄弟脚本只渲染。
 *
 * 运行：node --test test/test-v2.8.0-card-price.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

// ---------------------------------------------------------------------------
// 纯计算层切出求值（杜绝测试副本 vs 线上副本）
// ---------------------------------------------------------------------------
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}
const PURE = extractBetween(SRC, '// ===== v2.8.0 纯计算层开始', '// ===== v2.8.0 纯计算层结束');
const sandbox = { Math, Number, String, Array, Object, JSON, Date, Set };
vm.createContext(sandbox);
vm.runInContext(PURE, sandbox, { filename: 'v280-pure.js' });
const P = sandbox;

// ---------------------------------------------------------------------------
// 接线守卫：函数体切片（注释骗不过）
// ---------------------------------------------------------------------------
function stripCodeComments(src) {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function fnBody(code, name) {
    const re = new RegExp('^([ \\t]*)(?:async[ \\t]+)?function[ \\t]+' + name + '[ \\t]*\\(', 'm');
    const m = re.exec(code);
    assert.ok(m, '主脚本缺少函数: ' + name);
    let i = code.indexOf('{', m.index);
    assert.ok(i > 0);
    let depth = 0;
    for (let j = i; j < code.length; j++) {
        const ch = code[j];
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) return code.slice(m.index, j + 1); }
    }
    assert.fail('函数体括号未闭合: ' + name);
}
const CODE = stripCodeComments(SRC);

// ===========================================================================
// 纯逻辑
// ===========================================================================
test('smeCardPriceAppids: 社区物品 appid=753 优先，再试 hash_name 前缀的游戏 appid', () => {
    assert.deepEqual(Array.from(P.smeCardPriceAppids('730-CardName')), ['753', '730']);
    assert.deepEqual(Array.from(P.smeCardPriceAppids('570-Beta')), ['753', '570']);
});

test('smeCardPriceAppids: 无前缀 → 只有 753', () => {
    assert.deepEqual(Array.from(P.smeCardPriceAppids('SomeName')), ['753']);
});

test('smeCardPriceAppids: 前缀就是 753 时不重复', () => {
    assert.deepEqual(Array.from(P.smeCardPriceAppids('753-X')), ['753']);
});

test('smeCardPriceAppids: 空输入 → 只有 753（不崩）', () => {
    assert.deepEqual(Array.from(P.smeCardPriceAppids('')), ['753']);
    assert.deepEqual(Array.from(P.smeCardPriceAppids(null)), ['753']);
});

test('smePickPriceOverviewValue: 最低价优先，中位价兜底', () => {
    assert.equal(P.smePickPriceOverviewValue({ success: true, lowest_price: '0,23€', median_price: '0,30€' }).field, 'lowest_price');
    assert.equal(P.smePickPriceOverviewValue({ success: true, median_price: '0,30€' }).field, 'median_price');
});

test('smePickPriceOverviewValue: 无有效价 → null（unknown ≠ 0）', () => {
    assert.equal(P.smePickPriceOverviewValue({ success: true }), null);
    assert.equal(P.smePickPriceOverviewValue({ success: false }), null);
    assert.equal(P.smePickPriceOverviewValue(null), null);
});

// ===========================================================================
// 接线守卫
// ===========================================================================
test('接线: init() 注册了卡牌参考价桥', () => {
    const body = fnBody(CODE, 'init');
    assert.match(body, /setupCardPriceBridge\(\)/);
});

test('接线: 事件桥监听 sme:request-card-price 并回 sme:card-price', () => {
    const body = fnBody(CODE, 'setupCardPriceBridge');
    assert.match(body, /addEventListener\('sme:request-card-price'/, '必须监听兄弟脚本的取价事件');
    assert.match(body, /new CustomEvent\('sme:card-price'/, '必须回 sme:card-price');
    assert.match(body, /\{ ok: true, prices: prices \}/, '回包必须是统一信封 {ok:true, prices}');
});

test('接线: 请求参数严格校验（ok:true + hashNames 数组）', () => {
    const body = fnBody(CODE, 'setupCardPriceBridge');
    assert.match(body, /req\.ok !== true/, '必须校验 ok 字段');
    assert.match(body, /Array\.isArray\(req\.hashNames\)/, '必须校验 hashNames 是数组');
});

test('接线: 取价限量（一次报价最多 12 张卡，防请求风暴）', () => {
    const body = fnBody(CODE, 'setupCardPriceBridge');
    assert.match(body, /Math\.min\(names\.length, 12\)/, '必须有硬性限量');
});

test('接线: 取价走限流通道且显式逃生（不双重记账）', () => {
    const body = fnBody(CODE, 'fetchCardReferencePrice');
    assert.match(body, /smeChMarketOverview\.run\(/, '必须走限流通道');
    assert.match(body, /bookkeep: false/, '通道内已记账 → 必须显式逃生');
});

test('接线: 候选 appid 依次尝试，任一失败不影响下一个', () => {
    const body = fnBody(CODE, 'fetchCardReferencePrice');
    assert.match(body, /smeCardPriceAppids\(/, '必须用纯函数的候选列表');
    assert.match(body, /for \(/, '必须循环尝试');
    assert.match(body, /catch/, '单个 appid 失败不得中断整条链');
});

test('接线: 取不到价返回 null（不返回 0）', () => {
    const body = fnBody(CODE, 'fetchCardReferencePrice');
    assert.match(body, /return null;/, '取不到必须返回 null');
    assert.match(body, /cents > 0/, '0 分不算有效价');
});
