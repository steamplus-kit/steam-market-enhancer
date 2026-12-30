'use strict';
/**
 * v2.0.0 真实页面冒烟测试 —— 用 2026-11-01 实抓的 Steam 市场页做端到端验证
 *
 * 零外部依赖，直接 `node test/test-real-page-smoke.js` 即可。
 *
 * 与 test-ssr-pure-layer.js 的分工：
 *   · 纯计算层测试 —— 验证「解析函数本身」对不对
 *   · 本测试 —— 验证「整条链路接起来」对不对：
 *       页面 SSR → getPageSsr → 变体解析 → 订单簿（变体感知）→ 钱包上下文
 *     这些函数依赖 unsafeWindow / location / document，必须用桩件在 vm 里跑。
 *
 * 夹具记录的真实场景（这正是三个静默 bug 的根因）：
 *   页面 URL 是 AK-47 | Redline (Field-Tested)，但一次 SSR 里同时存在
 *     · market/orderbook        → "AK-47 | Redline (Minimal Wear)"（= initialFallbackBucketID）
 *     · market_item_search 挂单 → classid 7993038091 = Battle-Scarred（= buckets[0]）
 *     · URL 本身              → Field-Tested
 *   → 三个变体并存。旧实现盲取第一个盘，会把 MW 的盘当成 FT 的展示。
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
// 抽取实现
// ============================================================
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}
function extractBlock(src, name) {
    const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
    const m = re.exec(src);
    if (!m) throw new Error('未找到函数: ' + name);
    let i = m.index;
    let depth = 0;
    let started = false;
    for (; i < src.length; i++) {
        const ch = src[i];
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') {
            depth--;
            if (started && depth === 0) { i++; break; }
        }
    }
    return src.slice(m.index, i);
}

const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ==================== v2.0.0 纯计算层开始（SME-PURE-LAYER）====================',
    '// ==================== v2.0.0 纯计算层结束 ====================');

// v2.3.0 纯计算层：orderBookFromLevels 新增 smeSanitizeOrderLevels 调用
const PURE_LAYER_V230 = extractBetween(
    SCRIPT_SRC,
    '// ===== v2.3.0 纯计算层开始',
    '// ===== v2.3.0 纯计算层结束');

/**
 * 造一个沙箱：模拟真实页面环境。
 * @param {object} opt {pathname, currencyId}
 */
function makePage(opt) {
    const ssrJson = FIXTURE_HTML.match(/<script[^>]*id="valve-ssr-data"[^>]*>([\s\S]*?)<\/script>/)[1];
    const ssrData = JSON.parse(ssrJson);
    // 模拟页面内联脚本的效果：window.SSR / window.Config / window.UserConfig
    const pageSSR = {
        loaderData: ssrData.loaderData,
        renderContext: ssrData.renderContext,
        clientAssets: ssrData.clientAssets || null,
    };
    const sandbox = {
        console,
        unsafeWindow: {
            SSR: pageSSR,
            Config: ssrData.Config,
            UserConfig: ssrData.UserConfig,
        },
        location: {
            pathname: opt.pathname || '/market/listings/730/G1807209A023004',
            href: 'https://steamcommunity.com' + (opt.pathname || '/market/listings/730/G1807209A023004'),
            search: '',
        },
        document: { querySelectorAll: () => [], querySelector: () => null },
        setTimeout, clearTimeout, setInterval, clearInterval,
        URLSearchParams,
        JSON, Math, Date, Object, Array, String, Number, Boolean, isFinite, isNaN, parseInt, parseFloat,
        L() {}, W() {}, // v2.3.0：orderBookFromLevels 在脏档位降级时会打日志
    };
    vm.createContext(sandbox);

    // 需要的实现：纯计算层 + SSR 上下文 + 变体 + 订单簿 + 钱包
    const parts = [
        PURE_LAYER,
        PURE_LAYER_V230,
        extractBlock(SCRIPT_SRC, 'getPageSsr'),
        // v2.10.5：getPageSsr 依赖 SPA 快照判定；extractOrderBookFromSSR 兜底路依赖正则提取
        extractBlock(SCRIPT_SRC, 'ssrHasListingData'),
        extractBlock(SCRIPT_SRC, 'extractOrderBookFromScripts'),
        'let _pageSsrOverride = null;',
        'const PAGE_SSR_TTL = 5 * 60 * 1000;',
        extractBlock(SCRIPT_SRC, 'getListingVariants'),
        extractBlock(SCRIPT_SRC, 'getTargetVariantName'),
        extractBlock(SCRIPT_SRC, 'orderBookFromLevels'),
        extractBlock(SCRIPT_SRC, 'extractOrderBookFromSSR'),
        extractBlock(SCRIPT_SRC, 'getCurrencySymbol'),
        extractBlock(SCRIPT_SRC, 'formatCentsStr'),
        extractBlock(SCRIPT_SRC, 'getCurrencyCode'),
        extractBlock(SCRIPT_SRC, 'getWalletInfo'),
        // 依赖的常量
        'const CURRENCY_SYMBOLS = new Proxy({}, { get: (t,k) => smeCurrencySymbol(k) });',
        'const CURRENCY_ID_TO_CODE = new Proxy({}, { get: (t,k) => smeCurrencyCode(k) });',
        'let _walletInfo = null;',
        // 测试出口
        'globalThis.__api = { getPageSsr, getListingVariants, getTargetVariantName,'
        + ' extractOrderBookFromSSR, getWalletInfo, smeSsrOrderBook, smeSsrPriceHistory,'
        + ' smeSsrListings, smeSsrWallet, smeSsrVariants, smeSsrFocusVariant };',
    ].join('\n');
    vm.runInContext(parts, sandbox, { filename: 'page-smoke.js' });
    return sandbox.__api;
}

// ============================================================
// 测试
// ============================================================

test('页面 SSR 能被解析，且拿到全部结构', () => {
    const api = makePage({});
    const ssr = api.getPageSsr();
    assert.ok(ssr, '应拿到 SSR 上下文');
    assert.equal(ssr.loaderData.length, 4);
    assert.equal(ssr.config.COUNTRY, 'HK');
    assert.equal(ssr.config.LANGUAGE, 'english');
});

test('★ 变体清单：10 个变体，各自带 classid 与最低价', () => {
    const api = makePage({});
    const variants = api.getListingVariants();
    assert.equal(variants.length, 10, 'AK-47 | Redline 家族应有 10 个变体');
    const ft = variants.find(v => v.name === 'AK-47 | Redline (Field-Tested)');
    assert.ok(ft, '应含 Field-Tested');
    assert.equal(ft.classid, '7993036958');
    assert.ok(ft.minPriceCents > 0, '每个变体都应带最低价（buckets[].min_price）');
});

test('★ 目标变体：URL 第 3 段优先，否则跟随焦点变体', () => {
    // 无 bucket 段 → 焦点变体（实测 = Minimal Wear）
    const api1 = makePage({ pathname: '/market/listings/730/G1807209A023004' });
    assert.equal(api1.getTargetVariantName(), 'AK-47 | Redline (Minimal Wear)');

    // 带 bucket 段 → 就是它
    const api2 = makePage({ pathname: '/market/listings/730/G1807209A023004/AK-47%20%7C%20Redline%20(Field-Tested)' });
    assert.equal(api2.getTargetVariantName(), 'AK-47 | Redline (Field-Tested)');
});

test('★ 订单簿提取：盘归属变体被正确识别（不再盲取）', () => {
    const api = makePage({});
    const ob = api.extractOrderBookFromSSR();
    assert.ok(ob, '应提取到订单簿');
    assert.equal(ob.variantName, 'AK-47 | Redline (Minimal Wear)');
    assert.ok(ob.sellOrders.length > 0, '卖盘应有档位');
    assert.ok(ob.buyOrders.length > 0, '买盘（求购单）应有档位');
    assert.ok(parseInt(ob.highestBuy, 10) > 0, '最高求购价应存在');
    assert.ok(parseInt(ob.lowestSell, 10) > 0, '最低卖价应存在');
    assert.equal(ob.prefix, 'HK$', '币种符号应来自官方映射表');
});

test('★ 目标变体与盘不一致时，variantMatched 必须为 false', () => {
    const api = makePage({ pathname: '/market/listings/730/G1807209A023004/AK-47%20%7C%20Redline%20(Field-Tested)' });
    const ob = api.extractOrderBookFromSSR();
    assert.equal(ob.variantName, 'AK-47 | Redline (Minimal Wear)');
    assert.equal(ob.variantMatched, false,
        'URL 要的是 FT、盘是 MW → 必须报不匹配（旧实现会默默当成 FT 展示）');
});

test('★ 钱包上下文：币种/地区/发行商费率都取自 SSR（不再退化成 USD 默认值）', () => {
    const api = makePage({});
    const wi = api.getWalletInfo();
    assert.ok(wi, '应拿到钱包信息');
    assert.equal(wi.wallet_currency, 29, '币种应来自 orderbook.eCurrency（HKD）');
    assert.equal(wi.currency_code, 'HKD');
    assert.equal(wi.country, 'HK');
    assert.equal(wi.language, 'english');
    assert.ok(Math.abs(wi.wallet_publisher_fee_percent_default - 0.1) < 0.001,
        '发行商费率应来自 listings[].publisherFeePct');
    assert.equal(wi._fromSsr, true, '应标记为来自 SSR');
    // 关键回归：旧实现这里会返回硬编码 USD 默认值
    assert.notEqual(wi.currency_code, 'USD');
});

test('价格历史：SSR 版 {time, price_median, purchases} 可解析', () => {
    const api = makePage({});
    const h = api.smeSsrPriceHistory(api.getPageSsr(), 'AK-47 | Redline (Battle-Scarred)');
    assert.ok(h, '应取到价格历史');
    assert.ok(h.prices.length > 0);
    const p0 = h.prices[0];
    assert.ok(p0.medianCents > 0, '中位价（分）应存在');
    assert.ok(p0.vol >= 0, '成交量应存在');
    assert.equal(p0.t, 1392940800 * 1000);
});

test('挂单列表：带 classid / bMine / 发行商费率', () => {
    const api = makePage({});
    const ls = api.smeSsrListings(api.getPageSsr());
    assert.ok(ls);
    assert.equal(ls.total, 1682);
    assert.ok(ls.listings.length > 0);
    assert.equal(ls.listings[0].classid, '7993038091');
});
