// v3.4.0 我的挂单新版接口适配：QueryMyListings（rgItems/cTotal）解析 + 50/页分页判定
// + CancelSellListing 下架 + 新版 /market/activelistings 页面面板接线守卫。
// 依据 2026-12-08 接口变动记录（其乐 t1057571）+ 官方 SSR bundle 源码取证。
'use strict';
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = process.env.SME_SCRIPT_PATH || path.join(ROOT, 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

const START = '// ===== v3.4.0 我的挂单接口纯计算层开始（MLAPI-PURE） =====';
const END = '// ===== v3.4.0 我的挂单接口纯计算层结束（MLAPI-PURE） =====';

function extractPure(src) {
    const a = src.indexOf(START);
    const b = src.indexOf(END, a);
    if (!(a > 0 && b > a)) throw new Error('MLAPI-PURE 切片边界缺失');
    return src.slice(a, b);
}

function loadPure(src) {
    const block = extractPure(src);
    const sb = {
        console, Math, JSON, Date, Number, String, Array, Object, Map, Set, RegExp, Error,
        isNaN, parseInt, parseFloat, Infinity,
    };
    return vm.runInContext(
        `(function(){'use strict';${block};return {
            smeParseMyListingsResponse, smeNormalizeMyListingItem, smeMlPageVerdict, smeMlCoverage,
            smeCancelVerdict, smeMlNameRefFromItems, smeMlOverpriced, smeMlIsActionable,
            SME_ML_PAGE_SIZE, SME_ML_STATUS_PENDING_CONFIRM
        };})()`,
        vm.createContext(sb)
    );
}
const API = loadPure(SRC);

// ============================================================
// 夹具：新版 / 旧版 两种响应形状（字段口径按 2026-12-08 实测 + 官方 bundle）
// ============================================================
function newItem(over) {
    const o = over || {};
    return {
        listing: Object.assign({
            listingid: '5123456789',
            currencyid: 2005,
            converted_currencyid: 2023,
            price: 1000,
            converted_price: 1050,
            fee: 150,
            converted_fee: 158,
            steam_fee: 50,
            publisher_fee: 100,
            status: 1,
            active: true,
            time_created: 1700000000,
            time_finish_hold: 0,
            has_pending_price_change: false,
            publisher_fee_percent: 0.1,
            asset: { id: '98765432100', appid: 730, contextid: '2', classid: '310777', instanceid: '0', amount: 1 },
        }, o.listing || {}),
        description: Object.assign({
            market_name: 'AK-47 | Redline (Field-Tested)',
            market_hash_name: 'AK-47 | Redline (Field-Tested)',
            market_bucket_group_id: '310777_0',
            classid: '310777',
            appid: 730,
            type: 'Rifle',
            icon_url: '-9a81dlWLwJ2UUGcVs_nsVtzdOEdtWwKGZZLQHTxDZ7I56KU0Zwwo4NUX4oFJZEHLbXH5ApeO4YmlhxYQknCRv0',
        }, o.description || {}),
        recent_price: o.recent_price !== undefined ? o.recent_price : 1200,
        recent_price_currency: o.recent_price_currency !== undefined ? o.recent_price_currency : 23,
        market_low: o.market_low !== undefined ? o.market_low : 1100,
    };
}

test('[1] 解析新版响应：rgItems + cTotal，且不再要求 bMore/旧字段', () => {
    const body = { data: { eResult: 1, rgItems: [newItem()], cTotal: 1076 }, metrics: {} };
    const r = API.smeParseMyListingsResponse(body);
    assert.equal(r.ok, true);
    assert.equal(r.legacy, false);
    assert.equal(r.total, 1076);
    assert.equal(r.more, null, '新版没有 bMore，解析层不应伪造');
    assert.equal(r.items.length, 1);
    assert.equal(API.SME_ML_PAGE_SIZE, 50, '官方每页固定 50（请求 25 会被 HTTP 400 / eResult 8 拒绝）');
});

test('[2] ★ 事故回归：200 + eResult=1 但缺 bMore/cTotalListings/rgListings 仍必须判成功', () => {
    // 旧实现把这三个旧字段当「格式正确」判据 → 把新版响应误判成「登录状态异常」。
    const onlyNew = { data: { eResult: 1, rgItems: [] } };
    const r = API.smeParseMyListingsResponse(onlyNew);
    assert.equal(r.ok, true, '只带 rgItems 也必须算成功');
    assert.equal(r.total, null, '缺 cTotal 时为未知，不是 0');
    assert.equal(r.reason, '');
});

test('[3] 解析旧版响应仍可用（回滚兼容）', () => {
    const body = { data: { eResult: 1, rgListings: [newItem()], bMore: true, cTotalListings: 1076 } };
    const r = API.smeParseMyListingsResponse(body);
    assert.equal(r.ok, true);
    assert.equal(r.legacy, true);
    assert.equal(r.more, true);
    assert.equal(r.total, 1076);
});

test('[4] 解析失败分类（eResult≠1 / 结构不认识 / 非对象）', () => {
    const bad = API.smeParseMyListingsResponse({ data: { eResult: 8 } });
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'eresult-8', 'HTTP 400 场景的 eResult 8 要能报出来');
    const shape = API.smeParseMyListingsResponse({ data: { eResult: 1 } });
    assert.equal(shape.ok, false);
    assert.equal(shape.reason, 'shape-unknown');
    assert.equal(API.smeParseMyListingsResponse(null).ok, false);
});

test('[5] 归一化：converted_price/converted_fee 优先，asset.id 才是 assetid', () => {
    const it = API.smeNormalizeMyListingItem(newItem(), 2023);
    assert.equal(it.listingid, '5123456789');
    assert.equal(it.sellerCents, 1050, '本钱包口径优先（converted_price）');
    assert.equal(it.feeCents, 158, 'converted_fee 优先');
    assert.equal(it.buyerCents, 1050 + 158);
    assert.equal(it.assetid, '98765432100', 'asset.id 是 assetid（不是 asset.assetid）');
    assert.equal(it.classid, '310777');
    assert.equal(it.amount, 1);
    assert.equal(it.marketKey, '310777_0', '优先 market_bucket_group_id');
    assert.equal(it.currencyId, 2023);
    assert.equal(it.listedTs, 1700000000 * 1000);
    assert.equal(it.excludedReason, '', '正常在售挂单必须可操作');
    assert.equal(API.smeMlIsActionable(it), true);
});

test('[6] 归一化：缺 converted_* 时回落到 price/fee（再回落 steam_fee+publisher_fee）', () => {
    const raw = newItem({ listing: { converted_price: null, converted_fee: null, fee: null, price: 900 } });
    raw.recent_price_currency = 23;
    const it = API.smeNormalizeMyListingItem(raw, 2023);
    assert.equal(it.sellerCents, 900);
    assert.equal(it.feeCents, 150, 'fee 缺失时用 steam_fee + publisher_fee');
    assert.equal(it.buyerCents, 1050);
});

test('[7] 归一化：待确认(17)/非在售/暂挂/币种不一致 → 带 excludedReason，不进批量', () => {
    const pending = API.smeNormalizeMyListingItem(newItem({ listing: { status: API.SME_ML_STATUS_PENDING_CONFIRM } }), 2023);
    assert.equal(pending.pendingConfirm, true);
    assert.equal(pending.excludedReason, '待手机确认');
    assert.equal(API.smeMlIsActionable(pending), false);

    const inactive = API.smeNormalizeMyListingItem(newItem({ listing: { active: false } }), 2023);
    assert.ok(inactive.excludedReason.indexOf('非在售') === 0);

    const hold = API.smeNormalizeMyListingItem(newItem({ listing: { time_finish_hold: Math.floor(Date.now() / 1000) + 3600 } }), 2023);
    assert.equal(hold.excludedReason, '交易暂挂中');

    const otherCurrency = API.smeNormalizeMyListingItem(newItem(), 2005);
    assert.ok(otherCurrency.excludedReason.indexOf('币种不一致') === 0);
});

test('[8] 归一化：listingid 非法直接丢弃（绝不打错 id）', () => {
    assert.equal(API.smeNormalizeMyListingItem(newItem({ listing: { listingid: 'abc' } }), 2023), null);
    assert.equal(API.smeNormalizeMyListingItem(null), null);
});

test('[9] 分页判定：整页继续 / 末页结束 / 空页 / 重复页 / 短页 / 超长页', () => {
    const mkIds = (n, off) => Array.from({ length: n }, (_, i) => String((off || 0) + i + 1));
    const st = (start, total) => ({ seen: new Set(), total: total === undefined ? null : total, start: start, pageSize: 50 });

    // 第 1 页满 50，总数 1076 → 继续
    let seen = new Set();
    let s = { seen, total: null, start: 0, pageSize: 50 };
    let v = API.smeMlPageVerdict(s, { ids: mkIds(50), total: 1076 });
    assert.equal(v.action, 'continue');
    assert.equal(v.total, 1076);

    // 末页：start=1050 总数 1076，返回 26 条 → 结束
    seen = new Set(mkIds(1050));
    s = { seen, total: 1076, start: 1050, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: mkIds(26, 1050), total: 1076 });
    assert.equal(v.action, 'done');

    // 空页但还没到末尾 → 错误（静默当「到底了」会漏件）
    s = { seen: new Set(mkIds(50)), total: 1076, start: 50, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: [], total: 1076 });
    assert.equal(v.action, 'error');
    assert.equal(v.reason, 'empty-page');

    // 重复页（start 被忽略）
    seen = new Set(mkIds(50));
    s = { seen, total: 1076, start: 50, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: mkIds(50), total: 1076 });
    assert.equal(v.action, 'error');
    assert.equal(v.reason, 'repeat-page');

    // 未到末尾却短页
    s = { seen: new Set(mkIds(50)), total: 1076, start: 50, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: mkIds(10, 50), total: 1076 });
    assert.equal(v.action, 'error');
    assert.equal(v.reason, 'short-page');

    // 超过请求条数（服务端忽略 count）
    s = { seen: new Set(), total: 1076, start: 0, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: mkIds(60), total: 1076 });
    assert.equal(v.action, 'error');
    assert.equal(v.reason, 'overlong-page');

    // 无总数时靠短页收敛
    s = { seen: new Set(), total: null, start: 0, pageSize: 50 };
    v = API.smeMlPageVerdict(s, { ids: mkIds(20), total: null });
    assert.equal(v.action, 'done');
});

test('[10] 完整性判定：唯一数=总数才完整；总数变化要提示刷新', () => {
    assert.equal(API.smeMlCoverage(1076, 1076, false).complete, true);
    assert.equal(API.smeMlCoverage(1000, 1076, false).complete, false);
    const changed = API.smeMlCoverage(1076, 1076, true);
    assert.equal(changed.complete, false);
    assert.ok(changed.note.indexOf('刷新') > 0);
    assert.equal(API.smeMlCoverage(5, null, false).complete, true, '没有总数时以读到数据为准');
});

test('[11] CancelSellListing：只有数字 1 才算成功', () => {
    assert.equal(API.smeCancelVerdict({ data: 1 }).ok, true);
    assert.equal(API.smeCancelVerdict(1).ok, true, '直接返回数字 1 也是成功');
    assert.equal(API.smeCancelVerdict({ data: 0 }).ok, false);
    assert.equal(API.smeCancelVerdict({ data: {} }).ok, false, 'HTTP 200 + 空对象不算成功');
    assert.equal(API.smeCancelVerdict({}).code, 'shape', '没有 data 字段的结构不算成功');
    assert.equal(API.smeCancelVerdict(null).ok, false);
});

test('[12] 超价判定三级参考：market_low > recent_price > 同名最低价', () => {
    const base = API.smeNormalizeMyListingItem(newItem(), 2023);
    const low = API.smeMlOverpriced(base, 999999);
    assert.equal(low.source, 'market_low');
    assert.equal(low.overpriced, true, '1208 > 1100');

    const noLow = API.smeNormalizeMyListingItem(newItem({ market_low: null }), 2023);
    assert.equal(API.smeMlOverpriced(noLow, 999999).source, 'recent_price');

    const noRef = API.smeNormalizeMyListingItem(newItem({ market_low: null, recent_price: null }), 2023);
    const byName = API.smeMlOverpriced(noRef, 1208);
    assert.equal(byName.source, '同名最低价');
    assert.equal(byName.overpriced, false, '等于同名最低价 → 不算超价');

    const unknown = API.smeMlOverpriced(noRef, 0);
    assert.equal(unknown.unknown, true, '没有参考价必须显式 unknown，不能当「不超价」也可以用');
});

test('[13] 同名最低价参考表：取最小买家价，跳过不可操作条目', () => {
    const noFee = { converted_fee: 0, fee: 0, steam_fee: 0, publisher_fee: 0 };
    const a = API.smeNormalizeMyListingItem(newItem({ listing: Object.assign({ listingid: '1', converted_price: 2000 }, noFee) }), 2023);
    const b = API.smeNormalizeMyListingItem(newItem({ listing: Object.assign({ listingid: '2', converted_price: 1500 }, noFee) }), 2023);
    const bad = API.smeNormalizeMyListingItem(newItem({ listing: { listingid: '3', converted_price: 1, status: 17 } }), 2023);
    const ref = API.smeMlNameRefFromItems([a, b, bad]);
    assert.equal(ref.get('AK-47 | Redline (Field-Tested)'), 1500);
    assert.equal(ref.size, 1);
});

// ============================================================
// 接线守卫（真实源码逐条断言，不靠「看起来像」）
// ============================================================
function grabFn(name) {
    const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
    const m = re.exec(SRC);
    assert.ok(m, '未找到函数 ' + name);
    // 参数可能带解构（{...}），不能从第一个 { 就开始数括号——先把参数表的 ) 匹配掉
    let i = SRC.indexOf('(', m.index);
    let pdepth = 0;
    for (; i < SRC.length; i++) {
        if (SRC[i] === '(') pdepth++;
        else if (SRC[i] === ')') { pdepth--; if (pdepth === 0) { i++; break; } }
    }
    const bodyStart = SRC.indexOf('{', i);
    assert.ok(bodyStart > 0, name + ' 未找到函数体');
    let depth = 0, started = false;
    for (i = bodyStart; i < SRC.length; i++) {
        const ch = SRC[i];
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') { depth--; if (started && depth === 0) return SRC.slice(bodyStart, i + 1); }
    }
    throw new Error('函数体未闭合: ' + name);
}

test('[14] 接线：查询走 QueryMyListings + queryAction + 固定 50', () => {
    const fn = grabFn('queryMyListingsPage');
    assert.ok(fn.includes('q=QueryMyListings'), '必须用 QueryMyListings');
    assert.ok(fn.includes("'x-valve-request-type': 'queryAction'"), '查询必须带 queryAction 头');
    assert.ok(fn.includes('SME_ML_PAGE_SIZE'), '每页数量必须走常量（50）');
    assert.ok(!/count\s*:\s*25/.test(fn), '不能再用 25 条/页（会被 HTTP 400 拒绝）');
});

test('[15] 接线：下架优先 CancelSellListing，且状态未知不重复提交', () => {
    const cancel = grabFn('cancelSellListingApi');
    assert.ok(cancel.includes("m: 'CancelSellListing'"), '必须用 CancelSellListing');
    assert.ok(cancel.includes("'x-valve-request-type': 'mutationAction'"));
    assert.ok(!cancel.includes('sessionid'), '新版调用不带 sessionid 表单字段');
    assert.ok(cancel.includes('smeCancelVerdict'), '不能把 200 当成功，必须过业务码判定');

    const remove = grabFn('removeMyListing');
    assert.ok(remove.includes('cancelSellListingApi'), '下架必须优先新接口');
    assert.ok(remove.includes('unknownState'), '超时/解析失败必须标记状态未知');
    assert.ok(remove.includes('delistViaActions'), '必须有开关，便于回滚');
    assert.ok(remove.includes('removelisting'), '旧接口必须保留兜底');
});

test('[16] 接线：跨页收集不再依赖已下线的旧 HTML 分页，且校验完整性', () => {
    const fn = grabFn('fetchAllMyActiveListings');
    assert.ok(fn.includes('queryMyListingsPage'), '必须走新接口');
    assert.ok(fn.includes('smeMlPageVerdict'), '必须按分页判定停手');
    assert.ok(fn.includes('smeMlCoverage'), '必须校验完整性');
    const legacy = grabFn('fetchAllMyActiveListingsLegacy');
    assert.ok(legacy.includes('/market/mylistings/?start='), '旧 HTML 分页仅作兜底保留');
});

test('[17] 接线：新版挂单页面板 + 路由分发', () => {
    assert.ok(SRC.includes("return /^\\/market\\/activelistings\\/?$/.test(location.pathname)"), '必须识别新版挂单路由');
    assert.ok(SRC.includes('activelistings|buyorders') && SRC.includes("return 'markethistory';"),
        'detectPageType 必须把挂单与历史路由分开（v3.7.3）');
    assert.ok(SRC.includes('initActiveListingsPage()'), '必须有初始化入口');
    assert.ok(SRC.includes('cleanupActiveListingsPage()'), 'SPA 换页必须清理');
    const panel = grabFn('alRelist');
    assert.ok(panel.includes('waitForReturnedAsset'), '重挂必须等物品回库并重定位 assetid');
    assert.ok(panel.includes('sellItem'), '重挂必须走 sellItem（receivedCents 口径）');
});

test('[18] 接线：库存旧接口按 more/more_start 翻页（回库查询不能只看第一页）', () => {
    const fn = grabFn('smeFetchLegacyInventory');
    assert.ok(fn.includes('more_start'), '必须处理 more_start 游标');
    assert.ok(fn.includes("data.more === true || data.more === 1"), 'more 的两种取值都要认');
    assert.ok(fn.includes('next <= start'), '游标不前进必须报错停手');
    const finder = grabFn('findReturnedAssetId');
    assert.ok(finder.includes('smeFetchLegacyInventory'), '回库查询必须用完整库存');
});

test('[19] 版本三处一致 + 文档同步 + 开关默认值', () => {
    const head = SRC.match(/^\/\/\s*@version\s+([\d.]+)/m);
    assert.ok(head, '脚本头必须有 @version');
    assert.equal(head[1], '3.10.4');
    assert.ok(SRC.includes("const VERSION = '3.10.4'"), '内部 VERSION 必须同步');
    assert.ok(README.includes('`3.10.4`'), 'README 版本号必须同步');
    assert.ok(/delistViaActions:\s*true/.test(SRC), '下架新接口默认开启（有官方源码取证 + 自动回退）');
});

// ============================================================
// 变异自检：注入违规 → 断言必须变红（防止守卫退化成恒绿）
// ============================================================
function expectRed(mutate, pick, assertFn, label) {
    const mutated = mutate(SRC);
    assert.notEqual(mutated, SRC, label + '：变异未生效');
    let pure, err = null;
    try {
        pure = pick === 'pure' ? loadPure(mutated) : null;
    } catch (e) { err = e; }
    let failed = false;
    try {
        if (pick === 'pure') assertFn(pure); else assertFn(mutated);
    } catch (e) { failed = true; }
    assert.equal(failed, true, label + '：变异后守卫仍然通过 = 假守卫');
}

test('[20] 变异1：解析层退回「必须有 bMore」→ 新版响应必须被判失败（守卫生效）', () => {
    expectRed(
        (s) => s.replace("        if (Array.isArray(d.rgItems)) {", "        if (Array.isArray(d.rgItems) && typeof d.bMore === 'boolean') {"),
        'pure',
        (pure) => {
            const r = pure.smeParseMyListingsResponse({ data: { eResult: 1, rgItems: [], cTotal: 5 } });
            assert.equal(r.ok, true);
        },
        '必须有 bMore'
    );
});

test('[21] 变异2：CancelSellListing 判定放宽成「有响应即成功」→ 空对象必须翻红', () => {
    expectRed(
        (s) => s.replace('        if (d === 1) return { ok: true, code: \'ok\', reason: \'\' };',
            '        if (d !== undefined) return { ok: true, code: \'ok\', reason: \'\' };'),
        'pure',
        (pure) => assert.equal(pure.smeCancelVerdict({ data: {} }).ok, false),
        '放宽成功判定'
    );
});

test('[22] 变异3：空页不再报错（改成 done）→ 漏件守卫必须翻红', () => {
    expectRed(
        (s) => s.replace("                : { action: 'error', added: added, total: total, changed: changed, reason: 'empty-page' };",
            "                : { action: 'done', added: added, total: total, changed: changed, reason: '' };"),
        'pure',
        (pure) => {
            const v = pure.smeMlPageVerdict({ seen: new Set(), total: 100, start: 50, pageSize: 50 }, { ids: [], total: 100 });
            assert.equal(v.action, 'error');
        },
        '空页当到底'
    );
});

test('[23] 变异4：下架回退不再区分「状态未知」→ 重复提交守卫必须翻红', () => {
    const mutated = SRC.replace(/err\.unknownState = \(code !== 'MutationRejected'\);/, '/* removed */');
    assert.notEqual(mutated, SRC, '变异未生效');
    assert.ok(SRC.includes("err.unknownState = (code !== 'MutationRejected')"), '源码里必须存在状态未知标记');
    const re = /async\s+function\s+removeMyListing\s*\(/;
    const m = re.exec(mutated);
    assert.ok(m, '变异后仍应能找到 removeMyListing');
    const bodyStart = mutated.indexOf('{', mutated.indexOf(')', m.index));
    let depth = 0, started = false, end = -1;
    for (let i = bodyStart; i < mutated.length; i++) {
        const ch = mutated[i];
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') { depth--; if (started && depth === 0) { end = i; break; } }
    }
    assert.ok(end > bodyStart);
    const fn = mutated.slice(bodyStart, end + 1);
    assert.ok(!fn.includes('unknownState'), '变异成功后函数里不应再有 unknownState');
    assert.ok(!fn.includes('err.unknownState'), '变异后状态未知分支必须消失');
});
