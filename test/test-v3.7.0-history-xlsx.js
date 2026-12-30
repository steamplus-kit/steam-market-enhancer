/**
 * v3.7.0 交易记录导出升级：新版历史接口 + 零依赖 .xlsx
 *
 * 测试思路：从 userscript 切出两个纯计算层（MH-ACTIONS-PURE / MH-XLSX-PURE），
 * 用 vm 注入最小依赖桩执行真实代码；另外做静态接线守卫与变异自检。
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

function sliceLayer(startMark, endMark) {
    const a = SRC.indexOf(startMark);
    const b = SRC.indexOf(endMark, a);
    assert.ok(a > 0 && b > a, '未找到纯计算层边界: ' + startMark);
    return SRC.slice(a, b);
}

const ACTIONS = sliceLayer(
    '// ===== v3.7.0 交易历史新接口纯计算层开始（MH-ACTIONS-PURE） =====',
    '// ===== v3.7.0 交易历史新接口纯计算层结束（MH-ACTIONS-PURE） =====');
const XLSX = sliceLayer(
    '// ===== v3.7.0 XLSX 纯计算层开始（MH-XLSX-PURE） =====',
    '// ===== v3.7.0 XLSX 纯计算层结束（MH-XLSX-PURE） =====');

function fmtTs(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
        + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

function makeApi() {
    const sandbox = {
        console, Date, Math, JSON, Number, String, Array, Object, Map, Set,
        Uint8Array, Uint32Array, DataView, TextEncoder, TextDecoder,
        isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
        VERSION: '3.7.0-test',
        mhState: { totalCount: 3 },
        getCurrencyCode: (id) => ({ 23: 'CNY', 1: 'USD' }[Number(id)] || ''),
        getCurrencySymbol: (code) => ({ CNY: '¥', USD: '$' }[code] || ''),
        mhCurrencyCode: () => 'CNY',
        mhFmtTs: fmtTs,
        mhMarketUrl: (r) => (r && r.appId
            ? 'https://steamcommunity.com/market/listings/' + r.appId + '/X' : ''),
    };
    const code = '(function () {\n' + ACTIONS + '\n' + XLSX + '\n'
        + 'return { mhActionsUrl, mhActionsCents, mhNormalizeActionsEvent, '
        + 'mhParseActionsResponse, mhXlsxZip, mhXlsxEsc, mhXlsxCol, '
        + 'mhXlsxDateSerial, mhToXlsx, MH_XLSX_HEADERS }; })()';
    const api = vm.runInNewContext(code, sandbox, { filename: 'mh-v370.js' });
    api.__ = sandbox;
    return api;
}

function sellEvent() {
    return {
        listing: { listingid: '111', asset: { id: '9' } },
        description: { appid: 730, name: 'AK-47 | Redline', market_hash_name: 'AK-47 | Redline', icon_url: 'icon_a' },
        purchase: { received_amount: '295', received_currencyid: '2023', steamid_purchaser: '76561190000000001' },
        event_type: 3,
        time_event: 1796102292867,
        time_listing: 1796008924000,
    };
}

function buyEvent() {
    return {
        listing: { listingid: '222' },
        description: { appid: 570, name: 'Dota Card', market_hash_name: 'Dota Card', icon_url: 'icon_b' },
        purchase: { paid_amount: '1000', currencyid: '2023' },
        event_type: 4,
        time_event: 1796000000000,
        time_listing: 1795900000000,
    };
}

const summary = {
    count: 2,
    sold: { count: 1, grossCents: 295, feeCents: 15, netCents: 280 },
    bought: { count: 1, grossCents: 1000 },
    grossCents: -705, netCents: -720, roi: 28.0,
    byItem: [{ name: 'AK-47 | Redline', game: 'App 730', count: 1, soldCount: 1, boughtCount: 0, soldCents: 295, boughtCents: 0, netCents: 295 }],
};

// ============================================================

test('[1] 新版结构 rgItems/cTotal：卖出字段映射与真实时间', () => {
    const api = makeApi();
    const r = api.mhParseActionsResponse({ data: { eResult: 1, rgItems: [sellEvent()], cTotal: 1 } }, 0);
    assert.equal(r.ok, true);
    assert.equal(r.total, 1);
    assert.equal(r.more, false);
    assert.equal(r.rows.length, 1);
    const row = r.rows[0];
    assert.equal(row.action, 'sold');
    assert.equal(row.actionLabel, '卖出');
    assert.equal(row.priceCents, 295);
    assert.equal(row.priceText, '¥ 2.95');
    assert.equal(row.currency, 'CNY');
    assert.equal(row.tradeTs, 1796102292867);
    assert.equal(row.listedTs, 1796008924000);
    assert.equal(row.listingId, '111');
    assert.equal(row.appId, '730');
    assert.equal(row.counterpart, '76561190000000001');
    assert.ok(row.image.includes('icon_a/128fx128f'));
    assert.equal(row.tradeDateText, fmtTs(1796102292867), '完整年月日可由旧日期解析器读取，不会被推断覆盖');
});

test('[2] 买入 + 过渡结构 rgEvents/bMore 兼容', () => {
    const api = makeApi();
    const r = api.mhParseActionsResponse({ data: { eResult: 1, rgEvents: [buyEvent()], bMore: true } }, 0);
    assert.equal(r.ok, true);
    assert.equal(r.total, null);
    assert.equal(r.more, true);
    assert.equal(r.rows[0].action, 'bought');
    assert.equal(r.rows[0].priceCents, 1000);
    assert.equal(r.rows[0].priceText, '¥ 10.00');
});

test('[3] 只读成交：上架/取消（无 purchase）不建行', () => {
    const api = makeApi();
    const ev = { listing: { listingid: '3' }, description: { appid: 730, name: 'X' }, event_type: 2 };
    const r = api.mhParseActionsResponse({ data: { eResult: 1, rgItems: [sellEvent(), ev], cTotal: 2 } }, 0);
    assert.equal(r.rows.length, 1);
    assert.equal(r.rows[0].action, 'sold');
});

test('[4] 解析失败分类：登录失效 fatal / eResult 异常 / 结构不认', () => {
    const api = makeApi();
    for (const code of [3, 5, 15, 21]) {
        const r = api.mhParseActionsResponse({ data: { eResult: code, rgItems: [] } }, 0);
        assert.equal(r.ok, false, 'eResult ' + code + ' 不应算成功');
        assert.equal(r.fatal, true);
    }
    assert.equal(api.mhParseActionsResponse({ data: { eResult: 8, rgItems: [] } }, 0).reason, 'eresult-8');
    assert.equal(api.mhParseActionsResponse({ data: { eResult: 1 } }, 0).reason, 'shape-unknown');
    assert.equal(api.mhParseActionsResponse(null, 0).ok, false);
});

test('[5] 分页参数：起点 50 对齐、每页 100；金额分口径', () => {
    const api = makeApi();
    assert.ok(api.mhActionsUrl(100, 100).includes('qp=%5B100%2C100%5D'));
    assert.ok(api.mhActionsUrl(100, 100).includes('q=QueryMyHistory'));
    assert.equal(api.mhActionsCents('295'), 295);
    assert.equal(api.mhActionsCents('2.95'), 295);
    assert.equal(api.mhActionsCents(''), null);
});

test('[6] XLSX 是合法 ZIP 包且含两张工作表', () => {
    const api = makeApi();
    const rows = api.mhParseActionsResponse({
        data: { eResult: 1, rgItems: [sellEvent(), buyEvent()], cTotal: 2 },
    }, 0).rows;
    const bytes = api.mhToXlsx(rows, summary);
    const buf = Buffer.from(bytes);
    assert.equal(buf.slice(0, 4).toString('binary'), 'PK\u0003\u0004', 'ZIP 本地文件头');
    assert.ok(buf.slice(-22).toString('binary').startsWith('PK\u0005\u0006'), 'ZIP 中央目录结尾');
    for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml',
        'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
        assert.ok(buf.includes(Buffer.from(part)), '缺少 ZIP 部件: ' + part);
    }
    assert.ok(buf.includes(Buffer.from('交易明细')));
    assert.ok(buf.includes(Buffer.from('汇总')));
});

test('[7] XLSX 明细：冻结/筛选/金额数值/合计行', () => {
    const api = makeApi();
    const rows = api.mhParseActionsResponse({
        data: { eResult: 1, rgItems: [sellEvent(), buyEvent()], cTotal: 2 },
    }, 0).rows;
    const xml = Buffer.from(api.mhToXlsx(rows, summary)).toString('utf8');
    assert.ok(xml.includes('ySplit="1"'), '表头应冻结');
    assert.ok(xml.includes('autoFilter ref="A1:R3"'), '18 列 + 2 行明细应自动筛选 A1:R3');
    assert.ok(xml.includes('<v>2.95</v>'), '金额应写成数值单元格');
    assert.ok(xml.includes('<v>10</v>'), '整数金额也应写成数值');
    assert.ok(xml.includes('共 2 条'), '合计行应给出条数');
    assert.ok(xml.includes('净收益'), '汇总表应含净收益指标');
    assert.ok(xml.includes('AK-47 | Redline'), '物品 Top 表应入表');
});

test('[8] XML 转义与列号/日期序列单源', () => {
    const api = makeApi();
    assert.equal(api.mhXlsxEsc('<a&"b">'), '&lt;a&amp;&quot;b&quot;&gt;');
    assert.equal(api.mhXlsxEsc('x\u0001y'), 'xy', 'XML 非法控制字符应剔除');
    assert.equal(api.mhXlsxCol(1), 'A');
    assert.equal(api.mhXlsxCol(26), 'Z');
    assert.equal(api.mhXlsxCol(27), 'AA');
    assert.equal(api.mhXlsxDateSerial(0), null);
    assert.ok(api.mhXlsxDateSerial(1796102292867) > 40000);
});

test('[9] 接线守卫：接口优先 + 旧接口兜底 + 五格式齐全', () => {
    assert.ok(SRC.includes("q=${MH_ACTIONS_VERB}&qp="), '应采用新版 QueryMyHistory 接口');
    assert.ok(SRC.includes('mhState.apiMode = \'actions\''), '应标记当前接口模式');
    assert.ok(SRC.indexOf('mhFetchActionsPage(start, count)') < SRC.indexOf('const url = `https://steamcommunity.com/market/myhistory/render/'),
        '新接口必须先于旧接口探测');
    assert.ok(SRC.includes('mhState.apiMode = \'legacy\''), '结构不认/404 必须能降级旧接口');
    assert.ok(SRC.includes('MH_ACTIONS_NO_LOGIN'), '未登录 eResult 应单列');

    const formats = /const MH_EXPORT_FORMATS = \[([\s\S]*?)\];/.exec(SRC);
    assert.ok(formats && /id: 'xlsx'/.test(formats[1]), '导出面板应列出 xlsx');
    assert.ok(SRC.includes("xlsx: () => mhToXlsx(rows, summary)"), 'mhRunExport 应接 xlsx 分支');
    assert.ok(SRC.includes('<option value="xlsx">Excel (.xlsx)</option>'), '工具条下拉应含 xlsx');
    assert.ok(SRC.includes("['Excel（.xlsx 双表）', 'xlsx']"), '设置页下拉应含 xlsx');
    assert.ok(SRC.includes('binary ? mime : mime + \';charset=utf-8\''), '二进制下载不能拼 charset');

    assert.equal((SRC.match(/\/\/ @version\s+3\.10\.4/) || []).length, 1);
    assert.ok(SRC.includes("const VERSION = '3.10.4';"));
});

test('[10] 变异自检：守卫必须能被故意改坏', () => {
    const badExport = SRC.replace("xlsx: () => mhToXlsx(rows, summary)", "'xlsx': () => ''");
    assert.notEqual(badExport, SRC, '变异锚点应命中');
    assert.ok(!badExport.includes("xlsx: () => mhToXlsx(rows, summary)"), '去掉 xlsx 分支后接线断言必须翻红');

    const badMode = SRC.replace("mhState.apiMode = 'actions'", "mhState.apiMode = 'legacy'");
    assert.notEqual(badMode, SRC, '变异锚点应命中');
    assert.ok(!badMode.includes("mhState.apiMode = 'actions'"), '删掉 actions 标记后接口守卫必须翻红');

    const badParse = ACTIONS.replace("if (er !== 1) return { ok: false, reason: 'eresult-' + er };", 'if (false);');
    assert.notEqual(badParse, ACTIONS, '变异锚点应命中');
    const badApi = vm.runInNewContext('(function () {\n' + badParse + '\nreturn { mhParseActionsResponse }; })()',
        { Date, Math, JSON, Number, String, Array, isFinite, parseInt });
    const r = badApi.mhParseActionsResponse({ data: { eResult: 8, rgItems: [] } }, 0);
    assert.equal(r.ok, true, '去掉 eResult 守卫后异常结果被误判为成功（说明守卫确实生效）');
});
