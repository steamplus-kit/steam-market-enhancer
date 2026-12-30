/**
 * v1.9.2 市场详情页规范 market_hash_name 解析 —— 离线回归测试
 *
 * 零外部依赖，直接 `node test/test-ssr-market-hashname.js` 即可。
 *
 * 背景（实测 2026-10-28）：
 *   Steam 把市场详情页 URL 302 成哈希 slug：
 *     /market/listings/730/★ Karambit | Fade (Factory New)
 *       → /market/listings/730/G18FB0320263003
 *   URL 里已经不再是 market_hash_name，于是：
 *     ① 价格历史 / 订单簿等按名字查的接口全部查不到；
 *     ② v1.9.0 的「挂刀比价」标签页按名字查第三方平台 ID 索引，
 *        必然查不到 → 面板永远显示「该物品没有第三方平台映射」，
 *        也就是用户看到的「挂刀详情加载不出来」。
 *
 * 修法：从页面 SSR 取规范名 —— loaderData 里跟随默认 bucket 拿焦点 classid，
 *       再到 renderContext.queryData 里按 classid 精确关联 market_hash_name。
 *
 * 测试思路（沿用 test-pool-quotes.js 的做法）：
 *   1. 从 steam-market-enhancer.user.js 里**切出真实实现**（不复制粘贴）
 *   2. vm 沙箱里注入 mock 的 unsafeWindow，跑真实函数
 *   3. 夹具按线上真实载荷形状构造（2026-10-28 实抓 Steam SSR）：
 *        loaderData 是 4 元素的数组，第 4 个带 buckets；
 *        queryData 是**嵌套 JSON 字符串**，资产描述在 queries[i].state.data，
 *        同一个对象里同时有 market_hash_name 与 classid。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

/** 截取两个标记之间的源码 */
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

// 切出真实实现：_ssrHashName 声明 + ssrMarketHashName() 函数
// v2.10.5：ssrMarketHashName 改走 getPageSsr（含 SPA 快照），需一并切入其依赖
const IMPL = extractBetween(
    SCRIPT_SRC,
    'function smeParseValveSsr(html) {',
    'function smeSsrFocusVariant(ssr) {'
) + extractBetween(
    SCRIPT_SRC,
    'let _pageSsrOverride = null;',
    'function getListingVariants() {'
) + extractBetween(
    SCRIPT_SRC,
    'let _ssrHashName;',
    'function getListingInfo() {'
);

/**
 * 用给定 unsafeWindow 造一个全新的解析器。
 * 每个用例都用全新沙箱：函数内部有「成功后缓存」和「2 秒内不重试」两个状态，
 * 共用沙箱会让用例之间互相污染。
 */
function makeResolver(unsafeWindow) {
    const sandbox = { unsafeWindow, location: { href: 'https://steamcommunity.com/market/listings/730/G1807209A023004' } };
    vm.createContext(sandbox);
    vm.runInContext(IMPL, sandbox, { filename: 'ssr-market-hashname.js' });
    return sandbox.ssrMarketHashName;
}

// ============================================================
// 夹具（按线上真实载荷形状）
// ============================================================

const KARAMBIT_CLASSID = '7993042523';
const STATTRAK_CLASSID = '7993051857';
const KARAMBIT_NAME = '★ Karambit | Fade (Factory New)';
const STATTRAK_NAME = '★ StatTrak™ Karambit | Fade (Factory New)';

/** 一份 loaderData：前三个是无关页面数据，第四个带 buckets */
function makeLoaderData(selectedBucketId = KARAMBIT_NAME) {
    return [
        { steamid: '76561198960265729', header: {}, storeBrowseContext: {} },
        { backgroundAppID: 730, filterConfig: {}, marketEligibility: {} },
        {},
        {
            initialSelectedBucketID: selectedBucketId,
            initialFallbackBucketID: selectedBucketId,
            buckets: [
                { bucket_id: KARAMBIT_NAME, localized_name: KARAMBIT_NAME, classid: KARAMBIT_CLASSID, min_price: '0' },
                { bucket_id: STATTRAK_NAME, localized_name: STATTRAK_NAME, classid: STATTRAK_CLASSID, min_price: '0' },
            ],
        },
    ];
}

/** queryData：嵌套 JSON 字符串，资产描述在 queries[i].state.data */
function makeQueryData(asString = true) {
    const qd = {
        queries: [
            { queryKey: ['market', 'pricehistory'], state: { data: { prices: [] } } },
            {
                queryKey: ['market', 'asset', KARAMBIT_CLASSID],
                state: {
                    data: {
                        appid: 730,
                        classid: KARAMBIT_CLASSID,
                        instanceid: '0',
                        currency: 23,
                        background_color: '0',
                        market_hash_name: KARAMBIT_NAME,
                        descriptions: [],
                        tradable: 1,
                    },
                },
            },
            {
                queryKey: ['market', 'asset', STATTRAK_CLASSID],
                state: {
                    data: {
                        appid: 730,
                        classid: STATTRAK_CLASSID,
                        market_hash_name: STATTRAK_NAME,
                    },
                },
            },
        ],
    };
    return asString ? JSON.stringify(qd) : qd;
}

function makeSSR(opts = {}) {
    return {
        loaderData: opts.loaderData || makeLoaderData(opts.selectedBucketId),
        renderContext: {
            localizationSettings: {},
            queryData: opts.queryData !== undefined ? opts.queryData : makeQueryData(),
            cookiePrefs: {},
            manifest: {},
        },
    };
}

// ============================================================
// 用例
// ============================================================

test('从 SSR 解析出规范 market_hash_name（而不是 URL 里的哈希 slug）', () => {
    const resolve = makeResolver({ SSR: makeSSR() });
    assert.equal(resolve(), KARAMBIT_NAME);
});

test('跟随页面默认 bucket：选中 StatTrak 时取 StatTrak 的名字，不取 buckets[0]', () => {
    const resolve = makeResolver({ SSR: makeSSR({ selectedBucketId: STATTRAK_NAME }) });
    assert.equal(resolve(), STATTRAK_NAME);
});

test('queryData 已被预解析为对象时同样能解析', () => {
    const resolve = makeResolver({ SSR: makeSSR({ queryData: makeQueryData(false) }) });
    assert.equal(resolve(), KARAMBIT_NAME);
});

test('classid 对不上时返回 null（绝不串到别的物品名）', () => {
    const loaderData = makeLoaderData();
    // 把焦点 bucket 的 classid 改成一个不存在的值
    loaderData[3].buckets[0].classid = '9999999999';
    const resolve = makeResolver({ SSR: makeSSR({ loaderData }) });
    assert.equal(resolve(), null);
});

test('SSR 尚未注入时返回 null（document-start 阶段常态）', () => {
    const resolve = makeResolver({});
    assert.equal(resolve(), null);
});

test('SSR 结构异常时不抛异常（返回 null）', () => {
    const resolve = makeResolver({ SSR: { loaderData: 'not-an-array', renderContext: { queryData: '{坏 JSON' } } });
    assert.equal(resolve(), null);
});
