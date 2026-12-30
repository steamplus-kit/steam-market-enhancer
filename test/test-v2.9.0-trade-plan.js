'use strict';
/**
 * v2.9.0 P1 —— 库存勾选 → 生成好友交易报价（纯计算层 + 接线守卫）
 *
 * 这一版**不**碰报价页（自动加物品是 P2，单独开关默认关），所以本文件只验：
 *   ① 目标输入解析（SteamID64 / accountid / 主页链接 / 交易链接）
 *   ② SteamID64 ↔ accountid 换算（BigInt，不能用 Number）
 *   ③ plan 序列化：无 assetid 丢弃、空列表拒绝
 *   ④ plan 校验：目标不一致 / 过期 / 无物品一律拒绝（安全兜底）
 *   ⑤ 报价 URL 不含 you[]/them[]（Valve 交易页不解析它们，预填不可依赖）
 *   ⑥ 接线：@match /my/inventory、路由分支、工具栏按钮、勾选模式拦截快速出售
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

const PURE = extractBetween(SRC,
    '// ===== v2.9.0 纯计算层开始',
    '// ===== v2.9.0 纯计算层结束');

const sandbox = { BigInt, Math, Number, String, Array, Object, JSON, Date, isFinite, encodeURIComponent };
vm.createContext(sandbox);
vm.runInContext(PURE, sandbox, { filename: 'v290-pure.js' });
const P = sandbox;

function stripComments(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const CODE = stripComments(SRC);

function fnBody(name) {
    const i = CODE.indexOf('function ' + name + '(');
    assert.ok(i > -1, '源码里找不到函数 ' + name);
    let j = CODE.indexOf('{', i);
    let depth = 0;
    for (; j < CODE.length; j++) {
        if (CODE[j] === '{') depth++;
        else if (CODE[j] === '}') { depth--; if (depth === 0) return CODE.slice(i, j + 1); }
    }
    assert.fail('函数大括号未闭合: ' + name);
}

// ---------------------------------------------------------------- 换算
test('steamId64 → accountid：BigInt 精确换算', () => {
    assert.equal(P.smeSteamId64ToAccountId('76561198960265729'), '1000000001');
    assert.equal(P.smeSteamId64ToAccountId('76561197960265728'), null, '基数本身不是有效账号');
    assert.equal(P.smeSteamId64ToAccountId('123'), null, '非 17 位直接拒绝');
    assert.equal(P.smeSteamId64ToAccountId('7656119814201155x'), null, '非数字直接拒绝');
});

test('accountid → steamId64：可逆', () => {
    assert.equal(P.smeAccountIdToSteamId64('1000000001'), '76561198960265729');
    assert.equal(P.smeAccountIdToSteamId64('abc'), null);
    assert.equal(P.smeAccountIdToSteamId64('999999999999999'), null, '超过 12 位拒绝');
});

// ---------------------------------------------------------------- 目标解析
test('解析 SteamID64', () => {
    const r = P.smeParseTradeTarget('76561198960265729');
    assert.equal(r.ok, true);
    assert.equal(r.partner, '1000000001');
    assert.equal(r.steamId64, '76561198960265729');
    assert.equal(r.token, null);
});

test('解析 accountid（12 位以内纯数字）', () => {
    const r = P.smeParseTradeTarget('1000000003');
    assert.equal(r.ok, true);
    assert.equal(r.partner, '1000000003');
    assert.equal(r.steamId64, P.smeAccountIdToSteamId64('1000000003'));
});

test('解析 /profiles/ 链接', () => {
    const r = P.smeParseTradeTarget('https://steamcommunity.com/profiles/76561198960265729/');
    assert.equal(r.ok, true);
    assert.equal(r.partner, '1000000001');
});

test('解析交易链接：partner + token 都取到', () => {
    const r = P.smeParseTradeTarget('https://steamcommunity.com/tradeoffer/new/?partner=1000000003&token=-abcDEF_123');
    assert.equal(r.ok, true);
    assert.equal(r.partner, '1000000003');
    assert.equal(r.token, '-abcDEF_123');
});

test('自定义主页链接 /id/xxx 明确拒绝（绝不猜 partner）', () => {
    const r = P.smeParseTradeTarget('https://steamcommunity.com/id/TestVanity');
    assert.equal(r.ok, false);
    assert.match(r.reason, /accountid|交易链接|SteamID64/);
});

test('空输入 / 乱七八糟的输入都拒绝', () => {
    assert.equal(P.smeParseTradeTarget('').ok, false);
    assert.equal(P.smeParseTradeTarget('hello world').ok, false);
    assert.equal(P.smeParseTradeTarget('https://example.com/x').ok, false);
});

// ---------------------------------------------------------------- plan 生成
test('plan 只保留合法三元组，绝不写 undefined', () => {
    const plan = P.smeBuildTradePlan('1000000003', null, [
        { appid: 440, contextid: '2', assetid: '16363207035', name: 'TF2 帽子' },
        { appid: '730', contextid: 2, assetid: '111', name: 'CS2 箱' },
        { appid: '730', contextid: '2' },                       // 缺 assetid → 丢
        { appid: 'abc', contextid: '2', assetid: '1' },         // 非法 appid → 丢
        null,
    ], 1700000000000, 'n1');
    assert.equal(plan.count, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(plan.items[0])), { appid: '440', contextid: '2', assetid: '16363207035', name: 'TF2 帽子' });
    assert.equal(plan.v, 1);
    assert.equal(plan.nonce, 'n1');
    assert.equal(plan.createdAt, 1700000000000);
});

test('plan 空列表 / 缺 partner 直接返回 null', () => {
    assert.equal(P.smeBuildTradePlan('1000000003', null, [], 1, 'n'), null);
    assert.equal(P.smeBuildTradePlan('', null, [{ appid: '1', contextid: '2', assetid: '3' }], 1, 'n'), null);
});

// ---------------------------------------------------------------- plan 校验
test('校验：目标不一致必须拒绝（防止发错人）', () => {
    const plan = P.smeBuildTradePlan('1000000003', null, [{ appid: '440', contextid: '2', assetid: '1' }], 1000, 'n');
    const r = P.smeValidateTradePlan(plan, 2000, '999');
    assert.equal(r.ok, false);
    assert.match(r.reason, /不一致/);
});

test('校验：过期方案必须拒绝', () => {
    const plan = P.smeBuildTradePlan('1000000003', null, [{ appid: '440', contextid: '2', assetid: '1' }], 0, 'n');
    const r = P.smeValidateTradePlan(plan, 11 * 60 * 1000, null);
    assert.equal(r.ok, false);
    assert.match(r.reason, /过期/);
    // 刚过期不误伤：9 分钟内仍可用
    assert.equal(P.smeValidateTradePlan(plan, 9 * 60 * 1000, null).ok, true);
});

test('校验：空 plan / 无物品 / 缺 partner 全拒绝', () => {
    assert.equal(P.smeValidateTradePlan(null, 1, null).ok, false);
    assert.equal(P.smeValidateTradePlan({ partner: '1', items: [] }, 1, null).ok, false);
    assert.equal(P.smeValidateTradePlan({ items: [{ assetid: '1' }] }, 1, null).ok, false);
});

test('校验：pagePartner 读不到时跳过该比较（但其余校验照做）', () => {
    const plan = P.smeBuildTradePlan('1000000003', null, [{ appid: '440', contextid: '2', assetid: '1' }], 1000, 'n');
    assert.equal(P.smeValidateTradePlan(plan, 2000, null).ok, true);
    assert.equal(P.smeValidateTradePlan(plan, 2000, '1000000003').ok, true);
});

// ---------------------------------------------------------------- URL
test('报价 URL 只带 partner/token，不带 you[]/them[]（预填不可依赖）', () => {
    const u1 = P.smeBuildTradeOfferUrl('1000000003', null);
    assert.equal(u1, 'https://steamcommunity.com/tradeoffer/new/?partner=1000000003');
    const u2 = P.smeBuildTradeOfferUrl('1000000003', '-abc_D');
    assert.match(u2, /token=-abc_D/);
    assert.ok(!/you%5B%5D|them%5B%5D/.test(u1 + u2), '不得拼 you[]/them[]：Valve 交易页不解析这两个参数');
});

// ---------------------------------------------------------------- 接线
test('接线：@match 补上 /my/inventory（否则自己库存页脚本根本不跑）', () => {
    assert.match(SRC, /@match\s+https:\/\/steamcommunity\.com\/my\/inventory\*/, '缺少 /my/inventory 的 @match');
});

test('接线：detectPageType 把 /my/inventory 归到 inventory', () => {
    const detect = fnBody('detectPageType');
    assert.match(detect, /\^\\\/my\\\/inventory/, '/my/inventory 分支缺失 → 页面初始化不会触发');
});

test('接线：设置项与工具栏按钮', () => {
    assert.match(SRC, /tradeOfferPlan:\s*true/, '缺少 tradeOfferPlan 默认值');
    const toolbar = fnBody('addInventoryToolbar');
    assert.match(toolbar, /sme_trade_plan_btn/, '工具栏缺少「发起报价」按钮');
    assert.match(toolbar, /onTradePlanClick/, '按钮必须绑定 onTradePlanClick');
    const init = fnBody('initInventoryPage');
    assert.match(init, /settings\.get\('tradeOfferPlan'\)/, '初始化必须把 tradeOfferPlan 纳入工具栏条件');
});

test('v3.10.2：工具栏标题压边框 + 按钮网格 + 进度独立底行', () => {
    const toolbar = fnBody('addInventoryToolbar');
    assert.match(toolbar, /h\('fieldset', \{ class: 'sme-inv-toolbar' \}/, '工具栏应为 fieldset，标题才能压在边框上');
    assert.match(toolbar, /h\('legend', \{ class: 'sme-inv-toolbar-title'/, '「批量操作」应为 legend（边框标题）');
    assert.match(toolbar, /'sme-inv-actions'/, '按钮必须收进独立网格容器，不再与标题混排');
    assert.match(toolbar, /'sme-inv-footer'/, '进度条/状态必须独立底行，不挤占按钮换行');
    assert.match(SRC, /\.sme-inv-actions\{[^}]*display:grid/, '按钮容器应为 CSS Grid 等宽排布');
    assert.match(SRC, /\.sme-inv-actions\{[^}]*repeat\(3,minmax\(0,1fr\)\)/, '每行必须固定 3 列');
    assert.match(SRC, /\.sme-inv-btn\{[^}]*box-shadow:[^}]*inset 0 1px 0/, '按钮应有内高光/阴影轮廓质感');
});

test('v3.10.3：按钮按使用频次排序（高频在前，破坏性/低频在后）', () => {
    const toolbar = fnBody('addInventoryToolbar');
    const order = ['出售选中', '出售所有卡牌', '出售重复物品', '出售所有箱子', '出售所有物品', '出售多个', '发起报价', '选中转宝石', '加入池子'];
    let last = -1;
    for (const label of order) {
        const i = toolbar.indexOf('<span>' + label + '</span>');
        assert.ok(i > -1, '缺少按钮：' + label);
        assert.ok(i > last, '按钮排序错误：' + label + ' 应排在前一项之后');
        last = i;
    }
});

test('接线：勾选模式必须拦截快速出售（同一个点击不能弹两个 UI）', () => {
    const hook = fnBody('hookItemSelection');
    assert.match(hook, /if \(invSelMode\)/, '勾选模式必须先判断');
    assert.match(hook, /smeToggleInvSel\(itemEl\)/, '勾选模式点击必须走 toggle');
    assert.match(hook, /__smeSelHooked/, '重复初始化必须防重复绑定');
    assert.match(hook, /document\.addEventListener\('click', handler, true\)/, 'v3.10.1：必须挂 document 级捕获，覆盖所有 .inventory_ctn');
    assert.match(hook, /closest\('\.inventory_ctn \.item'\)/, 'v3.10.1：只认库存容器内的物品');
});

test('接线：plan 落盘 key 独立（不与徽章脚本 sbc_trade_plan 冲突）', () => {
    assert.match(SRC, /SME_TRADE_PLAN_KEY\s*=\s*'sme_trade_plan'/, 'plan key 必须是 sme_trade_plan');
    assert.ok(!/sbc_trade_plan/.test(CODE), '不得复用兄弟脚本的 key（会造成两脚本互相覆盖方案）');
});

test('SSA：本版不得出现任何自动发送/确认交易调用', () => {
    assert.ok(!/ConfirmTradeOffer/.test(CODE), '出现 ConfirmTradeOffer = 违反「绝不自动发送」');
    assert.ok(!/ToggleReady/.test(CODE), '出现 ToggleReady = 违反「绝不自动发送」');
    const block = SRC.slice(SRC.indexOf('v2.9.0 P1：库存勾选'), SRC.indexOf('v1.4.6 我的挂单市场顺序跟踪'));
    assert.ok(block.length > 2000, 'v2.9.0 代码块切片异常');
    assert.ok(!/MoveItemToTrade/.test(block), 'P1 不该出现 MoveItemToTrade（自动加物品属于 P2）');
});

test('接线：自己的库存才允许勾选（别人主页拒绝）', () => {
    const own = fnBody('isOwnInventory');
    assert.match(own, /\^\\\/my\\\/inventory/, '/my/inventory 必须直接认定为本人');
    assert.match(own, /m_steamid/, '还必须比对库存归属（防在别人主页勾选）');
    assert.match(own, /g_steamID/, 'v3.10.1：/id|/profiles 库存页要以 g_steamID 兜底当前用户');
    assert.match(own, /profiles\\\/\(\\d\+\)\\\/inventory/, 'v3.10.1：/profiles/<id>/inventory 路径兜底');
    assert.ok(!/g_rgProfileData/.test(own), '不得拿主页资料 steamid 当「本人」依据（别人主页也会相等）');
});

test('行为：/id/xxx/inventory 跳转后仍判定为本人库存', () => {
    const own = fnBody('isOwnInventory');
    function runCase(pathname, win) {
        const ctx = { location: { pathname }, unsafeWindow: win };
        vm.createContext(ctx);
        return vm.runInContext('(' + own + ')()', ctx);
    }
    // 真机现场：/my/inventory 302 到 /id/TestVanity/inventory；UserYou.m_steamid undefined，g_steamID 有值
    assert.equal(runCase('/id/TestVanity/inventory', {
        g_ActiveInventory: { m_steamid: '76561198960265729' },
        UserYou: {},
        g_steamID: '76561198960265729',
    }), true, '/id/<vanity>/inventory 本人库存应放行');
    assert.equal(runCase('/id/TestVanity/inventory', {
        g_ActiveInventory: { m_steamid: '76561198960265729' },
        g_steamID: '76561198000000000',
    }), false, '别人主页的 /id 库存必须拒绝');
    assert.equal(runCase('/profiles/76561198960265729/inventory', {
        g_steamID: '76561198960265729',
    }), true, '/profiles/<own>/inventory 无 g_ActiveInventory 时按路径放行');
    assert.equal(runCase('/profiles/76561198000000000/inventory', {
        g_steamID: '76561198960265729',
    }), false, '/profiles/<other>/inventory 必须拒绝');
    assert.equal(runCase('/my/inventory', {}), true, '/my/inventory 直接放行');
    assert.equal(runCase('/id/TestVanity/inventory', {}), false, '无法确认归属时保守拒绝');
});
