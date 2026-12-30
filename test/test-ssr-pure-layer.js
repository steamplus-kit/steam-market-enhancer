'use strict';
/**
 * v2.0.0 纯计算层（SME-PURE-LAYER）—— 离线契约测试
 *
 * 零外部依赖，直接 `node test/test-ssr-pure-layer.js` 即可。
 *
 * 测试思路（沿用 test-pool-quotes.js / test-ssr-market-hashname.js 的做法）：
 *   1. 从 steam-market-enhancer.user.js 里**切出真实实现**（不复制粘贴）
 *   2. 用 vm 在沙箱里执行纯计算层（该层刻意不引入 DOM / GM 依赖）
 *   3. 用**真实抓取的页面样本**做夹具（test/fixtures/steam-market-item-ssr.html）
 *
 * 为什么必须有这层测试：
 *   本次止血修的所有 bug 都是**「格式漂移 → 静默失败」**型 ——
 *   旧标记 `window.SSR.renderContext=JSON.parse("` 在当前页面出现次数为 0，
 *   于是市场顺序跟踪的分页解析恒返回 null、订单深度取到别的磨损变体的盘。
 *   这类 bug 靠人眼审阅看不出来（代码看着完全正常），只能靠「真实样本 + 契约断言」抓住。
 *
 * 夹具说明（2026-11-01 实抓 steamcommunity.com/market/listings/730/…）：
 *   页面 URL 是 AK-47 | Redline (Field-Tested)，但一次 SSR 里同时存在：
 *     · market/orderbook       → "AK-47 | Redline (Minimal Wear)"（= initialFallbackBucketID）
 *     · market_item_search 的 listings → classid 7993038091 = Battle-Scarred（= buckets[0]）
 *   —— 三个变体并存，正是「订单深度取错变体」这个静默 bug 的根因。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'steam-market-item-ssr.html');
const FIXTURE_HTML = fs.readFileSync(FIXTURE_PATH, 'utf8');

// ============================================================
// 抽取纯计算层
// ============================================================

function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ==================== v2.0.0 纯计算层开始（SME-PURE-LAYER）====================',
    '// ==================== v2.0.0 纯计算层结束 ====================');

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(PURE_LAYER, sandbox, { filename: 'sme-pure-layer.js' });
// ⚠️ vm 沙箱里 `const` 声明是**词法绑定**，不会挂到 globalThis 上，
//    只有 var / function 声明才会。这里显式把 const 导出来。
vm.runInContext(
    'globalThis.__consts = { SME_CURRENCY_ECODE, SME_CURRENCY_SYMBOL, SME_FEE_ROUND_DEFAULT };',
    sandbox);

const {
    smeCurrencyCode, smeCurrencySymbol, smeCurrencySymbolByCode, smeFeeUsesRound, smeCurrencySelfCheck,
    smeParseValveSsr, smeSsrQueries, smeSsrFindQuery, smeSsrVariants, smeSsrFocusVariant,
    smeSsrOrderBook, smeCompactToLevels, smeSsrPriceHistory, smeSsrListings, smeSsrWallet,
    smeStrategyPrice, smeAlertCheck, smePnlCalc, smeCooldownCalc,
    smeCostBasis, smeCooldownList,
} = sandbox;
const { SME_CURRENCY_ECODE, SME_CURRENCY_SYMBOL, SME_FEE_ROUND_DEFAULT } = sandbox.__consts;

// ⚠️ 沙箱内创建的数组/对象来自**另一个 realm**，原型不同，
//    assert.deepStrictEqual 会因原型不一致而失败 → 统一转成本 realm 再比。
const plain = (v) => JSON.parse(JSON.stringify(v));

// ============================================================
// ① SSR 解析
// ============================================================

test('smeParseValveSsr 能从真实样本解析出完整上下文', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    assert.ok(ssr, '应解析出对象');
    assert.ok(Array.isArray(ssr.loaderData), 'loaderData 应为数组');
    assert.equal(ssr.loaderData.length, 4, '实测 loaderData 是 4 元素数组');
    assert.ok(ssr.renderContext, 'renderContext 应存在');
    assert.equal(ssr.config.COUNTRY, 'HK');
});

test('smeParseValveSsr 对旧标记格式返回 null（回归守卫：旧标记已死）', () => {
    // 旧版页面把 SSR 数据写成 window.SSR.renderContext=JSON.parse("…")
    const oldFormat = '<script>window.SSR.renderContext=JSON.parse("{\\"a\\":1}");</script>';
    assert.equal(smeParseValveSsr(oldFormat), null,
        '纯计算层只认 valve-ssr-data 容器；旧格式必须由调用方的兜底分支处理');
});

test('smeParseValveSsr 对空/垃圾输入不抛异常', () => {
    for (const bad of ['', null, undefined, '<html></html>', 'not json at all']) {
        assert.doesNotThrow(() => smeParseValveSsr(bad));
    }
});

test('smeSsrQueries 归一化 React Query 状态（queryData 是嵌套 JSON 字符串）', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const queries = smeSsrQueries(ssr);
    assert.equal(queries.length, 22, '夹具里保留的 query 数');
    const keys = queries.map(q => q.key[0]);
    assert.ok(keys.includes('market_item_search'));
    assert.ok(keys.includes('market'));
});

test('smeSsrFindQuery 按前缀与尾部精确匹配', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const queries = smeSsrQueries(ssr);
    const ob = smeSsrFindQuery(queries, ['market', 'orderbook']);
    assert.ok(ob, '应找到 orderbook query');
    assert.equal(ob.key[3], 'AK-47 | Redline (Minimal Wear)');

    const ph = smeSsrFindQuery(queries, ['market', 'pricehistory'], 'AK-47 | Redline (Field-Tested)');
    assert.ok(ph, '应按变体名精确命中 pricehistory');
    assert.equal(ph.key[3], 'AK-47 | Redline (Field-Tested)');

    assert.equal(smeSsrFindQuery(queries, ['market', 'orderbook'], '不存在的变体'), null);
});

// ============================================================
// ② 变体感知（本次止血的核心）
// ============================================================

test('smeSsrVariants 列出同款全部变体并带 classid', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const variants = smeSsrVariants(ssr);
    assert.equal(variants.length, 10, '实测 AK-47 | Redline 家族有 10 个变体');
    const ft = variants.find(v => v.name === 'AK-47 | Redline (Field-Tested)');
    assert.ok(ft, '应包含 Field-Tested');
    assert.equal(ft.classid, '7993036958');
});

test('smeSsrFocusVariant 跟随 initialFallbackBucketID（实测 = Minimal Wear）', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    assert.equal(smeSsrFocusVariant(ssr), 'AK-47 | Redline (Minimal Wear)');
});

test('★ smeSsrOrderBook 变体感知：目标变体不同时必须报 mismatch', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const ob = smeSsrOrderBook(ssr, 'AK-47 | Redline (Field-Tested)');
    assert.ok(ob, '应取到订单簿');
    // 盘实际属于 Minimal Wear，而用户要的是 Field-Tested → 必须判定为不匹配
    assert.equal(ob.variantName, 'AK-47 | Redline (Minimal Wear)');
    assert.equal(ob.matched, false, '目标变体不一致时 matched 必须为 false');
    assert.equal(ob.currency, 29, 'eCurrency = 29 (HKD)');
    assert.ok(ob.sellLevels.length > 0);
    assert.ok(ob.buyLevels.length > 0);
    assert.ok(ob.highestBuyCents > 0);
    assert.ok(ob.lowestSellCents > 0);
});

test('★ smeSsrOrderBook 目标变体一致时 matched = true', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const ob = smeSsrOrderBook(ssr, 'AK-47 | Redline (Minimal Wear)');
    assert.equal(ob.matched, true);
});

test('smeCompactToLevels 解析 [price, qty, ...] 压缩格式', () => {
    const levels = plain(smeCompactToLevels([100, 5, 200, 0, 300, 7]));
    assert.equal(levels.length, 2, 'qty=0 的档位应被丢弃');
    assert.deepEqual(levels[0], { cents: 100, qty: 5 });
    assert.deepEqual(levels[1], { cents: 300, qty: 7 });
    assert.deepEqual(plain(smeCompactToLevels(null)), []);
});

// ============================================================
// ③ 价格历史 / 挂单 / 钱包
// ============================================================

test('smeSsrPriceHistory 解析新版格式 {time, price_median, purchases}', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const h = smeSsrPriceHistory(ssr, 'AK-47 | Redline (Battle-Scarred)');
    assert.ok(h, '应取到价格历史');
    assert.equal(h.prices.length, 3);
    const p0 = h.prices[0];
    assert.equal(p0.t, 1392940800 * 1000, 't 应为毫秒时间戳');
    // price_median 是货币单位（194.036…），medianCents 应是分
    assert.equal(p0.medianCents, Math.round(194.03616333007812 * 100));
    assert.equal(p0.p, 194.03616333007812, 'p 保持单位金额口径（兼容旧消费方）');
    assert.equal(p0.vol, 38, '成交量（purchases）');
    assert.equal(p0.v, 38, 'v 与 vol 同值（兼容旧消费方）');
});

test('smeSsrPriceHistory 对没有数据的变体返回 null（不返回空数组）', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    assert.equal(smeSsrPriceHistory(ssr, 'Souvenir AK-47 | Redline (Minimal Wear)'), null);
});

test('smeSsrListings 解析挂单并保留 classid / bMine / publisherFeePct', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const ls = smeSsrListings(ssr);
    assert.ok(ls);
    assert.equal(ls.total, 1682, '实测 total_count');
    assert.equal(ls.listings.length, 3);
    const l0 = ls.listings[0];
    assert.equal(l0.classid, '7993038091', 'Battle-Scarred 的 classid');
    assert.equal(typeof l0.bMine, 'boolean');
    assert.equal(l0.eCurrency, 29);
    assert.ok(Math.abs(l0.publisherFeePct - 0.1) < 0.001, '发行商费率应为 10%');
});

test('smeSsrWallet 取到币种/地区/语言/发行商费率（替代已消失的 g_rgWalletInfo）', () => {
    const ssr = smeParseValveSsr(FIXTURE_HTML);
    const w = smeSsrWallet(ssr);
    assert.equal(w.currency, 29, '币种应来自 orderbook.eCurrency');
    assert.equal(w.country, 'HK');
    assert.equal(w.language, 'english');
    assert.ok(Math.abs(w.publisherFeePct - 0.1) < 0.001);
});

// ============================================================
// ④ 货币映射（单一事实源）
// ============================================================

test('货币映射自检通过（ID ↔ 代码 ↔ 符号 三方一致）', () => {
    const issues = plain(smeCurrencySelfCheck());
    assert.deepEqual(issues, [], '自检问题: ' + issues.join('; '));
});

test('★ 货币 ID → 代码：官方 ECurrency 表关键锚点', () => {
    // 依据 Steamworks 官方「Appendix A: ECurrency Values」
    // https://partner.steamgames.com/doc/store/pricing/currencies
    const anchors = {
        1: 'USD', 2: 'GBP', 3: 'EUR', 6: 'PLN', 7: 'BRL', 8: 'JPY', 9: 'NOK',
        10: 'IDR', 11: 'MYR', 12: 'PHP', 13: 'SGD', 14: 'THB', 15: 'VND', 16: 'KRW',
        18: 'UAH', 20: 'CAD', 21: 'AUD', 22: 'NZD', 23: 'CNY', 24: 'INR', 25: 'CLP',
        26: 'PEN', 27: 'COP', 28: 'ZAR', 29: 'HKD', 30: 'TWD', 31: 'SAR', 32: 'AED',
        35: 'ILS', 37: 'KZT', 38: 'KWD', 39: 'QAR', 40: 'CRC', 41: 'UYU',
    };
    for (const id of Object.keys(anchors)) {
        assert.equal(smeCurrencyCode(Number(id)), anchors[id],
            'ID ' + id + ' 应为 ' + anchors[id]);
    }
});

test('★ 旧版地图的 5 处错误已修正', () => {
    // 旧 CURRENCY_ID_TO_CODE 的问题点
    assert.equal(smeCurrencyCode(8), 'JPY', '8 此前缺失 → 回退 USD；官方 8=JPY');
    assert.equal(smeCurrencyCode(38), 'KWD', '38 此前误写 UYU');
    assert.equal(smeCurrencyCode(39), 'QAR', '39 此前误写 CZK');
    assert.equal(smeCurrencyCode(41), 'UYU', '41 此前误写 QAR');
    assert.equal(smeCurrencyCode(43), 'HRK', '43 此前误写 JPY（官方 43=已废弃的 HRK）');
});

test('货币符号按代码查（HK$ / ¥ / € 等）', () => {
    assert.equal(smeCurrencySymbolByCode('HKD').prefix, 'HK$');
    assert.equal(smeCurrencySymbolByCode('CNY').prefix, '¥');
    assert.equal(smeCurrencySymbolByCode('EUR').prefix, '€');
    assert.equal(smeCurrencySymbolByCode('JPY').prefix, '¥');
    assert.equal(smeCurrencySymbolByCode('PLN').prefix, 'zł ');
    assert.equal(smeCurrencySymbolByCode('UNKNOWN').prefix, '$', '未知代码回退 $');
    // 按 ID 查
    assert.equal(smeCurrencySymbol(29).prefix, 'HK$');
    assert.equal(smeCurrencySymbol(23).prefix, '¥');
});

test('手续费进位币种集合：含官方 increment 币种 + UAH', () => {
    assert.ok(SME_FEE_ROUND_DEFAULT.includes('INR'), 'INR 官方要求 100 paise 增量');
    assert.ok(SME_FEE_ROUND_DEFAULT.includes('JPY'));
    assert.ok(SME_FEE_ROUND_DEFAULT.includes('KRW'));
    assert.ok(SME_FEE_ROUND_DEFAULT.includes('VND'));
    assert.ok(SME_FEE_ROUND_DEFAULT.includes('UAH'));
    assert.ok(!SME_FEE_ROUND_DEFAULT.includes('USD'), 'USD 不需要进位');
    assert.equal(smeFeeUsesRound('JPY'), true);
    assert.equal(smeFeeUsesRound('USD'), false);
    assert.equal(smeFeeUsesRound('JPY', ['USD']), false, '设置覆写应生效');
});

// ============================================================
// ⑤ 纯计算：定价策略 / 价格提醒 / 浮盈 / 冷却
// ============================================================

test('smeStrategyPrice：三种策略口径', () => {
    // undercut：最低卖价 - 1 分
    assert.equal(smeStrategyPrice({ mode: 'undercut', lowestSellCents: 1000 }).cents, 999);
    // undercut + 偏移
    assert.equal(smeStrategyPrice({ mode: 'undercut', lowestSellCents: 1000, offsetCents: 1 }).cents, 1000);
    // median：按中位价
    assert.equal(smeStrategyPrice({ mode: 'median', medianCents: 1234 }).cents, 1234);
    // ratio：跨平台目标价
    assert.equal(smeStrategyPrice({ mode: 'ratio', targetCents: 500 }).cents, 500);
    // 缺数据时返回 null，不给 0
    assert.equal(smeStrategyPrice({ mode: 'undercut' }), null);
    assert.equal(smeStrategyPrice(null), null);
});

test('smeAlertCheck：跌破阈值才触发，且同价位幂等', () => {
    const base = 10000;
    // 未跌破
    assert.equal(smeAlertCheck({ currentCents: 9500, baseCents: base, dropPct: 0.1 }).hit, false);
    // 跌破 10%
    const hit = smeAlertCheck({ currentCents: 8900, baseCents: base, dropPct: 0.1 });
    assert.equal(hit.hit, true);
    assert.equal(hit.reason, 'triggered');
    assert.ok(Math.abs(hit.drop - 0.11) < 1e-9);
    // 同价位重复触发 → 幂等（不重复推送）
    assert.equal(smeAlertCheck({ currentCents: 8900, baseCents: base, dropPct: 0.1, lastNotifiedCents: 8900 }).hit, false);
    // 跌得更低 → 应再次触发
    assert.equal(smeAlertCheck({ currentCents: 8000, baseCents: base, dropPct: 0.1, lastNotifiedCents: 8900 }).hit, true);
    // 缺数据
    assert.equal(smeAlertCheck({ currentCents: 0, baseCents: base }).hit, false);
});

test('smePnlCalc：按成本基准算浮盈浮亏，并区分已定价/未定价', () => {
    const holdings = [
        { name: 'AK-47 | Redline (Field-Tested)', qty: 2, costCents: 20000 },
        { name: '无价物品', qty: 1, costCents: 500 },
    ];
    const res = smePnlCalc(holdings, { 'AK-47 | Redline (Field-Tested)': 25000 });
    assert.equal(res.total, 2);
    assert.equal(res.priced, 1, '只有 1 个物品有现价');
    assert.equal(res.totalCost, 20000 * 2 + 500);
    assert.equal(res.totalValue, 25000 * 2);
    assert.equal(res.totalPnl, 25000 * 2 - (20000 * 2 + 500));
    const row0 = res.rows[0];
    assert.equal(row0.pnlCents, 5000 * 2);
    assert.ok(Math.abs(row0.pnlPct - 0.25) < 1e-9);
    assert.equal(res.rows[1].pnlCents, null, '无现价的物品不给浮盈');
});

// ============================================================
// ⑥ 成本基准引擎（v2.0.1 全库存浮盈浮亏）
// ============================================================

test('★ smeCostBasis：成本用「卖家到手价」而非买家支付价', () => {
    // 买家支付 115 分 → 卖家到手 100 分（netOf 模拟）
    const netOf = (c) => Math.round(c / 1.15);
    const res = smeCostBasis([
        { name: 'AK-47 | Redline (Field-Tested)', action: 'bought', priceCents: 115, tradeTs: 1000 },
    ], { netOf });
    assert.equal(res.holdings.length, 1);
    const h = res.holdings[0];
    assert.equal(h.qty, 1);
    assert.equal(h.costCents, 100, '成本应是到手价 100，而不是买家支付价 115');
    assert.equal(h.costTotalCents, 100);
});

test('★ smeCostBasis：卖出按 FIFO 消耗买入批次 → 已实现盈亏正确', () => {
    const netOf = (c) => c;
    const res = smeCostBasis([
        { name: 'X', action: 'bought', priceCents: 100, tradeTs: 1000 },   // 早
        { name: 'X', action: 'bought', priceCents: 200, tradeTs: 2000 },   // 晚
        { name: 'X', action: 'sold',  priceCents: 300, tradeTs: 3000 },   // 卖出 → 先消耗 100 那批
    ], { netOf });
    assert.equal(res.holdings.length, 1);
    assert.equal(res.holdings[0].qty, 1, '剩 1 件');
    assert.equal(res.holdings[0].costCents, 200, '剩下的是后买的那批（成本 200）');
    const rec = res.realized.get('X');
    assert.equal(rec.qty, 1);
    assert.equal(rec.proceedsCents, 300);
    assert.equal(rec.costCents, 100, 'FIFO 消耗的是最早那批（成本 100）');
    assert.equal(rec.proceedsCents - rec.costCents, 200, '已实现盈亏 = 300 - 100');
});

test('★ smeCostBasis：卖出找不到买入记录 → 记「成本未知」，不猜成本', () => {
    const netOf = (c) => c;
    const res = smeCostBasis([
        { name: 'Y', action: 'sold', priceCents: 500, tradeTs: 1000 },
    ], { netOf });
    const rec = res.realized.get('Y');
    assert.equal(rec.unknownCost, 1);
    assert.equal(rec.costCents, 0, '成本未知时不得凭空计成本');
    assert.equal(res.unmatchedSales, 1);
    assert.equal(res.holdings.length, 0);
});

test('smeCostBasis：无买入的持仓不进 holdings；按成本降序排列', () => {
    const res = smeCostBasis([
        { name: 'A', action: 'bought', priceCents: 100, tradeTs: 1 },
        { name: 'B', action: 'bought', priceCents: 900, tradeTs: 2 },
    ], { netOf: (c) => c });
    assert.equal(res.holdings.length, 2);
    assert.equal(res.holdings[0].name, 'B', '成本高的排前面');
});

test('smeCostBasis：空输入不炸', () => {
    const res = smeCostBasis([], { netOf: (c) => c });
    assert.equal(res.holdings.length, 0);
    assert.equal(res.unmatchedSales, 0);
    assert.doesNotThrow(() => smeCostBasis(null, null));
});

// ============================================================
// ⑦ 交易冷却清单（v2.0.1）
// ============================================================

test('★ smeCooldownList：解锁日 = 获得时间 + 冷却天数', () => {
    const now = Date.UTC(2026, 0, 10);
    const bought = now - 3 * 86400000;      // 3 天前买的
    const res = smeCostBasis([
        { name: 'Z', action: 'bought', priceCents: 100, tradeTs: bought },
    ], { netOf: (c) => c });
    const rules = { Z: { marketableDays: 7, tradableDays: 7 } };
    const list = smeCooldownList(res.holdings, rules, now);
    assert.equal(list.length, 1);
    assert.equal(list[0].daysLeft, 4, '7 天冷却，买了 3 天 → 还剩 4 天');
    assert.equal(list[0].untilTs, bought + 7 * 86400000);
    assert.equal(list[0].source, 'market-buy');
});

test('★ smeCooldownList：冷却已过期的物品不进清单', () => {
    const now = Date.UTC(2026, 0, 10);
    const bought = now - 20 * 86400000;
    const res = smeCostBasis([
        { name: 'Z', action: 'bought', priceCents: 100, tradeTs: bought },
    ], { netOf: (c) => c });
    const list = smeCooldownList(res.holdings, { Z: { marketableDays: 7 } }, now);
    assert.equal(list.length, 0, '20 天前买的早已解锁');
});

test('★ smeCooldownList：获得时间未知 → 标 source=unknown，且 daysLeft=null', () => {
    const now = Date.UTC(2026, 0, 10);
    // 没有任何成交记录 → holdings 为空，这里直接构造一个无时间戳的持仓
    const holdings = [{ name: 'W', qty: 1, costCents: 100, newestTs: 0, oldestTs: 0, lots: [] }];
    const list = smeCooldownList(holdings, { W: { marketableDays: 7 } }, now);
    assert.equal(list.length, 1);
    assert.equal(list[0].source, 'unknown');
    assert.equal(list[0].daysLeft, null, '无法确定剩余天数时不得编造');
    assert.equal(list[0].untilTs, 0);
});

test('smeCooldownList：无限制规则 / 冷却天数为 0 → 不进清单', () => {
    const res = smeCostBasis([
        { name: 'V', action: 'bought', priceCents: 100, tradeTs: Date.now() },
    ], { netOf: (c) => c });
    assert.equal(smeCooldownList(res.holdings, {}, Date.now()).length, 0);
    assert.equal(smeCooldownList(res.holdings, { V: { marketableDays: 0 } }, Date.now()).length, 0);
});

test('smeCooldownList：剩余天数多的排前面', () => {
    const now = Date.UTC(2026, 0, 10);
    const res = smeCostBasis([
        { name: 'A', action: 'bought', priceCents: 100, tradeTs: now - 6 * 86400000 },  // 剩 1 天
        { name: 'B', action: 'bought', priceCents: 100, tradeTs: now - 1 * 86400000 },  // 剩 6 天
    ], { netOf: (c) => c });
    const list = smeCooldownList(res.holdings, {
        A: { marketableDays: 7 }, B: { marketableDays: 7 },
    }, now);
    assert.equal(list.length, 2);
    assert.equal(list[0].name, 'B', '剩 6 天的排前面');
});

test('smeCooldownCalc：7 天交易冷却判定', () => {
    const now = Date.UTC(2026, 0, 10);
    const recent = now - 3 * 86400000;   // 3 天前获得
    const r = smeCooldownCalc(recent, now);
    assert.equal(r.locked, true);
    assert.equal(r.daysLeft, 4, '还剩 4 天');
    assert.equal(r.until, recent + 7 * 86400000);

    const old = now - 10 * 86400000;      // 10 天前
    assert.equal(smeCooldownCalc(old, now).locked, false);

    // 未知获得时间 → 不锁
    assert.equal(smeCooldownCalc(0, now).locked, false);
});
