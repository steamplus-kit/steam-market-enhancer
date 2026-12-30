// v2.10.5 回归：SPA 导航 SSR 快照（价格历史/订单簿取数修复）+ 分析面板统一底部浮窗
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const src = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

let passed = 0, failed = 0;
function ok(cond, name) {
    if (cond) { passed++; console.log('  PASS ' + name); }
    else { failed++; console.log('  FAIL ' + name); }
}
function between(a, b) {
    const s = src.indexOf(a), e = src.indexOf(b, s + 1);
    if (s < 0 || e < 0) throw new Error('找不到片段: ' + a + ' / ' + b);
    return src.slice(s, e);
}

// ---------- SSR 夹具 ----------
const listingSsrObj = {
    loaderData: [JSON.stringify({ buckets: [{ bucket_id: 'AK-47 | X (FT)', classid: '111' }], initialSelectedBucketID: 'AK-47 | X (FT)' })],
    renderContext: {
        queryData: JSON.stringify({
            queries: [
                { queryKey: ['market', 'orderbook', 730, 'AK-47 | X (FT)'], state: { data: { rgCompactSellOrders: [100, 2], rgCompactBuyOrders: [90, 3], amtMinSellOrder: 100, amtMaxBuyOrder: 90, eCurrency: 23 } } },
                { queryKey: ['market', 'pricehistory', 730, 'AK-47 | X (FT)'], state: { data: { ecurrency: 23, prices: [{ time: 1700000000, price_median: 1.5, purchases: 4 }] } } },
            ],
        }),
    },
};
const homeSsrObj = {
    loaderData: [JSON.stringify({ filterConfig: {} })],
    renderContext: { queryData: JSON.stringify({ queries: [{ queryKey: ['market_search', {}], state: { data: {} } }] }) },
};
const listingHtml = '<script id="valve-ssr-data" type="application/json">' + JSON.stringify(listingSsrObj) + '</script>';

function mkWorld(live) {
    const state = { href: 'https://steamcommunity.com/market/listings/730/G180720F7083004', now: 1000000, fetches: 0 };
    const unsafeWindow = { SSR: live, Config: {}, UserConfig: {} };
    const location = { get href() { return state.href; } };
    const smeRequest = async () => { state.fetches++; return listingHtml; };
    const code = between('function smeParseValveSsr(html) {', 'function smeSsrFocusVariant(ssr) {')
        + between('let _pageSsrOverride = null;', 'function getListingVariants() {');
    const api = new Function('unsafeWindow', 'location', 'smeRequest', 'L', 'Date',
        code + '\nreturn { has: ssrHasListingData, ensure: ensureListingSsr, get: getPageSsr, parse: smeParseValveSsr };')(
        unsafeWindow, location, smeRequest, () => {}, { now: () => state.now });
    return { state, unsafeWindow, api };
}

console.log('\n[1] SSR 快照：SPA 旧页 SSR → 抓本页 HTML 解析');
(async () => {
    const w = mkWorld(homeSsrObj);
    ok(w.api.has(homeSsrObj) === false, '首页 SSR 判为缺详情页数据');
    ok(w.api.has(listingSsrObj) === true, '含 orderbook query 判为有详情页数据');
    const got = await w.api.ensure();
    ok(got && got.renderContext && w.state.fetches === 1, 'live 缺数据时抓一次本页 HTML');
    ok(w.api.get() === got, 'getPageSsr 供给快照（消费方统一受益）');
    await w.api.ensure();
    ok(w.state.fetches === 1, '同 URL 5 分钟内不重复抓');
    const w2 = mkWorld(listingSsrObj);
    const got2 = await w2.api.ensure();
    ok(got2 && got2.loaderData === listingSsrObj.loaderData && w2.state.fetches === 0, 'live 已有详情页数据时零网络请求');
    const w3 = mkWorld(homeSsrObj);
    await w3.api.ensure();
    w3.state.href = 'https://steamcommunity.com/market/listings/730/OTHER';
    ok(w3.api.get().loaderData === homeSsrObj.loaderData, 'URL 变化后快照不串页');
    const w4 = mkWorld(homeSsrObj);
    await w4.api.ensure();
    w4.state.now += 6 * 60 * 1000;
    await w4.api.ensure();
    ok(w4.state.fetches === 2, '快照过 TTL 后重抓');
    rest();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
function rest() {

console.log('\n[2] 浮窗统一');
{
    const fn = new Function(between('function shouldUseFloatPanel() {', 'function listingPanelModeControl() {') + '\nreturn shouldUseFloatPanel;')();
    ok(fn() === true, 'shouldUseFloatPanel 恒 true（浏览器/客户端统一）');
    ok(src.indexOf('function injectPanel()') < 0, '顶部内嵌注入函数已移除');
    ok(src.indexOf('function browserListingPanelMode()') < 0 && src.indexOf('function applyListingPanelMode(') < 0, '模式记忆/切换函数已移除');
    const ctrl = between('function listingPanelModeControl() {', '/** v1.9.1');
    ok(ctrl.indexOf('select') < 0 && ctrl.indexOf('浮窗') >= 0 && ctrl.indexOf('sme-setting-badge') >= 0, '设置项改为静态说明（窄标牌，无下拉）');
    const present = between('function presentListingPanel(openFloat) {', 'function onListingOrdersReady() {');
    ok(present.indexOf('ensureAnalysisFab()') >= 0 && present.indexOf('injectPanel') < 0, 'presentListingPanel 只走浮窗');
    ok(src.indexOf("listingPanelMode: 'float'") >= 0, '设置默认 float');
}

console.log('\n[3] 取数链路接线');
{
    ok(between('function ssrMarketHashName() {', 'function getListingInfo() {').indexOf('getPageSsr()') >= 0, '规范名解析走 getPageSsr（含快照）');
    ok(between('function extractSSRData() {', '/**\n     * 从页面全局取 SSR 上下文').indexOf('(getPageSsr() || {}).loaderData') >= 0, 'extractSSRData 走快照');
    const ob = between('function extractOrderBookFromSSR() {', '/** 从页面 script 标签正则提取订单簿数据');
    ok(ob.indexOf('(getPageSsr() || {}).loaderData') >= 0 && ob.indexOf('(getPageSsr() || {}).renderContext') >= 0, '订单簿 SSR 两路走快照');
    const ph = between('async function fetchPriceHistory(appid, hashName) {', 'async function fetchOrderHistogram(');
    ok(ph.indexOf('await ensureListingSsr()') >= 0 && ph.indexOf('smeSsrFocusVariant(ssr)') >= 0, '价格历史先保快照 + slug 回退焦点变体');
    const obf = between('async function fetchOrderBook(force) {', 'function getItemNameId() {');
    ok(obf.indexOf('await ensureListingSsr()') >= 0, '订单簿先保快照');
    ok(obf.indexOf('if (force) {') >= 0 && obf.indexOf('fetchOrderBookForVariant(target)') >= 0, '强制刷新抓目标变体新鲜 SSR');
    const init = between('function initListingPage() {', 'function handleURLChange() {');
    ok(init.indexOf('ensureListingSsr()') >= 0 && init.indexOf('ensureAnalysisFab();') >= 0, '详情页初始化预取快照 + 放浮窗按钮');
    const mv = src.match(/\/\/ @version\s+([\d.]+)/), cv = src.match(/const VERSION = '([\d.]+)'/);
    ok(mv && cv && mv[1] === cv[1], '@version 与 const VERSION 一致');
    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed > 0 ? 1 : 0);
}
}