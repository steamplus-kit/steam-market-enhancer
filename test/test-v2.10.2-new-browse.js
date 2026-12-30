// v2.10.2 新版 React 市场浏览页适配回归：行适配器 / JP¥ 货币别名 / 面板兜底宿主接线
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

// ---------- [1] 行字段提取：旧版 / 新版首页 / 新版搜索 ----------
console.log('\n[1] browseRowFields 三种行形状');
{
    const code = between('function browseRowFields(row) {', 'function processBrowseRow(row) {');
    const fields = new Function(code + '\nreturn browseRowFields;')();
    const span = (t) => ({ textContent: t, children: [], parentElement: { tag: 'wrap' } });
    // 旧版行
    const oldBlock = { tag: 'block' };
    const oldName = { textContent: 'AK-47 | Redline', closest: () => oldBlock, parentElement: oldBlock };
    const oldGame = { textContent: 'Counter-Strike 2' };
    const oldRow = {
        querySelector: (s) => (s === '.market_listing_item_name' ? oldName : s === '.market_listing_game_name' ? oldGame : null),
    };
    const f0 = fields(oldRow);
    ok(f0.nameEl === oldName && f0.nameBlock === oldBlock && f0.gameEl === oldGame, '旧版行仍走 name block/game name');
    // 新版首页行：[类别, 名称, 游戏, 数量：N, N, 起价：X]
    const homeSpans = [span('等级 22 配方'), span('高级连杀记录式 辉煌护盾 工具包 加工器'), span('Team Fortress 2'), span('数量：474'), span('474'), span('起价：JP¥6')];
    const homeRow = {
        querySelector: () => null,
        querySelectorAll: () => homeSpans,
        getAttribute: () => 'https://steamcommunity.com/market/listings/440/%E9%AB%98%E7%BA%A7%E8%BF%9E%E6%9D%80%E8%AE%B0%E5%BD%95%E5%BC%8F%20%E8%BE%89%E7%85%8C%E6%8A%A4%E7%9B%BE%20%E5%B7%A5%E5%85%B7%E5%8C%85%20%E5%8A%A0%E5%B7%A5%E5%99%A8',
    };
    const f1 = fields(homeRow);
    ok(f1.nameEl === homeSpans[1], '新版首页行按 hash name 命中名称 span');
    ok(f1.gameEl === homeSpans[2], '新版首页行名称后一段为游戏名');
    ok(f1.nameBlock === homeSpans[1].parentElement, '徽章宿主 = 名称 span 的父节点');
    // 新版搜索行：[类别, 名称, 数量：N, N, 起价：X]（无游戏段）
    const searchSpans = [span('受限级 步枪'), span('AK-47 | 墨岩'), span('数量：9,684'), span('9,684'), span('起价：US$4.00')];
    const searchRow = {
        querySelector: () => null,
        querySelectorAll: () => searchSpans,
        getAttribute: () => 'https://steamcommunity.com/market/listings/730/AK-47%20%7C%20%E5%A2%A8%E5%B2%A9',
    };
    const f2 = fields(searchRow);
    ok(f2.nameEl === searchSpans[1], '新版搜索行命中名称 span');
    ok(f2.gameEl === null, '搜索行无游戏段时不误把数量/起价当游戏');
}

// ---------- [2] 行发现回退 ----------
console.log('\n[2] browseRowLinks 新旧回退');
{
    const code = between('const SME_NEW_ROW_SEL =', 'function browseRowFields(row) {');
    const oldRow = { tag: 'old' }, newRow = { tag: 'new' };
    const mkDoc = (oldList, newList) => ({
        querySelectorAll: (sel) => (sel === 'a.market_listing_row_link' ? oldList : newList),
    });
    const fn = new Function('document', code + '\nreturn browseRowLinks;');
    const withOld = fn(mkDoc([oldRow], [newRow]));
    ok(withOld().length === 1 && withOld()[0] === oldRow, '旧版行存在时优先旧选择器');
    const onlyNew = fn(mkDoc([], [newRow]));
    ok(onlyNew().length === 1 && onlyNew()[0] === newRow, '旧版缺省回退新版整行链接');
    ok(src.indexOf("const SME_NEW_ROW_SEL = '#CommunityTemplate a[href*=\"/market/listings/\"]'") >= 0, '新选择器锚定 CommunityTemplate 内的 listings 链接');
}

// ---------- [3] JP¥ 货币别名 ----------
console.log('\n[3] JP¥ → JPY 别名（首页换算不再被同源跳过）');
{
    const seg = between('const CURRENCY_SYMBOLS_BY_CODE = {', 'function detectCurrencyFromText(priceText) {');
    const detect = between('function detectCurrencyFromText(priceText) {', '/**\n     * 从卖家到手价反推买家支付价');
    const fn = new Function(seg + detect + '\nreturn detectCurrencyFromText;');
    const d = fn();
    ok((d('JP¥6') || {}).code === 'JPY', 'JP¥6 判为 JPY（不再误判 CNY）');
    ok((d('¥6.00') || {}).code === 'CNY', '裸 ¥ 仍判 CNY');
    ok((d('US$4.00') || {}).code === 'USD', 'US$ 仍判 USD');
    ok((d('₹94,780.00') || {}).code === 'INR', '₹ 仍判 INR');
}

// ---------- [4] 接线守卫 ----------
console.log('\n[4] 新版适配接线');
{
    ok(between('function processAllBrowseRows() {', 'function setupBrowseObserver() {').indexOf('browseRowLinks()') >= 0, '全量扫行走统一入口');
    const obs = between('function setupBrowseObserver() {', '// ==================== 浏览页：浮动设置按钮');
    ok(obs.indexOf('SME_NEW_ROW_SEL') >= 0, '懒加载/翻页 observer 认新版行');
    ok(between('function poolInitBrowseTracker() {', '// ---------- 详情页「关注」按钮').indexOf('browseRowFields(row)') >= 0, '池子自动收录走统一字段提取');
    ok(src.indexOf('function smeBrowseToolsHost() {') >= 0 && src.indexOf('function setupBrowseToolsGuard() {') >= 0, '兜底宿主与重绘守卫存在');
    const mh = between('function injectMhPanel() {', 'function initMarketHistoryPanel() {');
    ok(mh.indexOf('smeBrowseToolsHost()') >= 0, '历史面板接兜底宿主');
    ok(between('function poolInjectPanel() {', 'function initPoolPanel() {').indexOf('smeBrowseToolsHost()') >= 0, '池子面板接兜底宿主');
    ok(between('function initBrowsePage() {', 'function handleURLChange() {').indexOf('setupBrowseToolsGuard()') >= 0, 'browse 初始化挂重绘守卫');
    ok(between('function handleURLChange() {', 'if (invObserver)').indexOf('browseToolsGuard') >= 0, 'SPA 换页断开守卫并清宿主');
    ok(src.indexOf("list.push(['JP¥', 'JPY']);") >= 0, '货币检测表含 JP¥ 别名');
    ok(src.indexOf("list.push(['US$', 'USD']);") >= 0, '货币检测表含 US$ 别名（防 S$ 子串误判）');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);