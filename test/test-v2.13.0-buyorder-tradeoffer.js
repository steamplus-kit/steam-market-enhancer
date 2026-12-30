'use strict';
/**
 * v2.13.0 求购余额试算 + 批量取消求购单 + 收到的报价（快速拒绝 / 纯收礼接受）
 *   纯函数行为 + 接线 + 开关默认值 + SSA 红线 + 变异验证 + 真源码流程仿真
 *
 * 写操作白名单（本文件的 SSA 守卫就是在守这几条）：
 *   · 拒绝报价        —— 不损失任何资产
 *   · 纯收礼接受      —— 仅「我方不出任何物品」的报价；带备注 / 好友关系不确定 → 不接受
 *   · 取消求购单      —— 资金退回钱包，丢排队位
 * 明确不做：双向报价自动接受、Steam 令牌自动确认（mobileconf）、代下求购单。
 *
 * 零外部依赖，直接 `node test/test-v2.13.0-buyorder-tradeoffer.js`。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

let failures = 0;
function check(name, fn) {
    try {
        fn();
        console.log('PASS  ' + name);
    } catch (e) {
        failures++;
        console.log('FAIL  ' + name + ' —— ' + e.message);
    }
}
async function checkAsync(name, fn) {
    try {
        await fn();
        console.log('PASS  ' + name);
    } catch (e) {
        failures++;
        console.log('FAIL  ' + name + ' —— ' + e.message);
    }
}
function assert(cond, msg) {
    if (!cond) throw new Error(msg || '断言失败');
}

const PURE_START = '// ===== v2.13.0 求购与报价纯计算层开始 =====';
const PURE_END = '// ===== v2.13.0 求购与报价纯计算层结束 =====';

function extractPure() {
    const a = SRC.indexOf(PURE_START);
    const b = SRC.indexOf(PURE_END, a);
    assert(a !== -1 && b > a, 'v2.13.0 纯计算层标记缺失');
    return SRC.slice(a, b);
}

function sliceFunction(name) {
    const i = SRC.indexOf('function ' + name + '(');
    assert(i !== -1, '找不到函数 ' + name);
    const start = SRC.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < SRC.length; j++) {
        if (SRC[j] === '{') depth++;
        else if (SRC[j] === '}') {
            depth--;
            if (depth === 0) return SRC.slice(i, j + 1);
        }
    }
    throw new Error('函数 ' + name + ' 大括号未闭合');
}

function sliceUntilNext(name, nextName) {
    const a = SRC.indexOf('function ' + name + '(');
    assert(a !== -1, '找不到函数 ' + name);
    const b = SRC.indexOf('function ' + nextName + '(', a);
    assert(b > a, '找不到 ' + name + ' 之后的函数 ' + nextName);
    return SRC.slice(a, b);
}

function makeSandbox(code) {
    const sb = { Math, Number, String, Array, Set, Map, Object, Boolean, isFinite, JSON };
    vm.createContext(sb);
    vm.runInContext(
        (code || extractPure())
        + '\n;globalThis.__budget = smeBuyOrderBudget; globalThis.__classify = smeClassifyTradeOffer;'
        + 'globalThis.__plan = smePlanTradeOffers; globalThis.__acceptState = smeTradeOfferAcceptState;',
        sb
    );
    return sb;
}

const sb = makeSandbox();
const budget = sb.__budget;
const classify = sb.__classify;
const planOffers = sb.__plan;
const acceptState = sb.__acceptState;

// 报价夹具：GIFT = 纯收礼；NOTE = 纯收礼但带备注；TWO_WAY = 我方也出物品；BLOCK = 页面渲染了「我方给出」区块但没解析到物品
const base = { partner: 'Alice', partnerResolved: true, actionable: true };
const OFFER = {
    GIFT: Object.assign({}, base, { id: '1', receiveCount: 2, giveCount: 0, hasGiveBlock: false, hasNote: false }),
    NOTE: Object.assign({}, base, { id: '2', receiveCount: 1, giveCount: 0, hasGiveBlock: false, hasNote: true }),
    TWO_WAY: Object.assign({}, base, { id: '3', receiveCount: 1, giveCount: 2, hasGiveBlock: true, hasNote: false }),
    BLOCK: Object.assign({}, base, { id: '4', receiveCount: 1, giveCount: 0, hasGiveBlock: true, hasNote: false }),
    EMPTY: Object.assign({}, base, { id: '5', receiveCount: 0, giveCount: 0, hasGiveBlock: false, hasNote: false }),
    DONE: Object.assign({}, base, { id: '6', receiveCount: 1, giveCount: 0, hasGiveBlock: false, hasNote: false, actionable: false }),
    NOPARTNER: Object.assign({}, base, { id: '7', receiveCount: 1, giveCount: 0, hasGiveBlock: false, hasNote: false, partnerResolved: false }),
};

// ============================================================
// 纯函数行为
// ============================================================
check('求购试算1：数量/单价非正 → invalid；余额缺失 → unknown（缺失 ≠ 0）', () => {
    assert(budget(0, 100, 5000).level === 'invalid', '数量 0 应 invalid');
    assert(budget(2.9, 100, 5000).qty === 2, '数量应向下取整');
    assert(budget(1, 0, 5000).level === 'invalid', '单价 0 应 invalid');
    assert(budget('abc', 100, 5000).level === 'invalid', '非数字数量应 invalid');
    const u = budget(10, 100, null);
    assert(u.level === 'unknown' && u.totalCents === 1000 && u.balanceCents === null, '余额 null 应 unknown 且仍给出合计');
    assert(budget(10, 100).level === 'unknown' && budget(10, 100, undefined).level === 'unknown', '余额 undefined 应 unknown');
    assert(budget(10, 100, NaN).level === 'unknown' && budget(10, 100, -1).level === 'unknown', 'NaN/负余额应 unknown');
});

check('求购试算2：合计 ≤ 余额 → ok；> 余额 → over，并给出超出额与最多可买件数', () => {
    const ok = budget(3, 100, 300);
    assert(ok.level === 'ok' && ok.totalCents === 300 && ok.maxAffordable === 3 && ok.overCents === 0, '恰好等于余额应 ok');
    const over = budget(10, 250, 1000);
    assert(over.level === 'over' && over.totalCents === 2500 && over.overCents === 1500 && over.maxAffordable === 4,
        '10×250 vs 1000 应 over，超出 1500，最多 4 件');
    const zero = budget(1, 100, 0);
    assert(zero.level === 'over' && zero.maxAffordable === 0, '余额 0 是已知值（不是 unknown），应 over');
});

check('报价分类1：纯收礼白名单 —— 只有「对方有物品 + 我方无物品 + 无我方给出区块」才算 gift', () => {
    assert(classify(OFFER.GIFT).gift === true && classify(OFFER.GIFT).accept === true, '纯收礼应 gift+accept');
    assert(classify(OFFER.TWO_WAY).gift === false && classify(OFFER.TWO_WAY).accept === false, '双向报价绝不可 accept');
    assert(classify(OFFER.BLOCK).gift === false, '渲染了「我方给出」区块 → 即使没解析到物品也不算纯收礼');
    assert(classify(OFFER.EMPTY).gift === false, '没见到对方物品不算纯收礼');
    assert(classify(OFFER.NOTE).gift === true && classify(OFFER.NOTE).accept === false, '带备注：是纯收礼但不接受');
    assert(/带备注/.test(classify(OFFER.NOTE).reasons.join(',')), '应说明带备注');
});

check('报价分类2：已处理 / 无操作入口 → 既不接受也不拒绝；好友关系不确定 → 不接受（fail-closed）', () => {
    const done = classify(OFFER.DONE);
    assert(done.accept === false && done.decline === false, '无操作入口不可操作');
    const unknown = classify(Object.assign({}, OFFER.GIFT, { friendsOnly: true, isFriend: null }));
    assert(unknown.accept === false && /无法确认好友关系/.test(unknown.reasons.join(',')), '无法确认好友 → 不接受');
    const nonFriend = classify(Object.assign({}, OFFER.GIFT, { friendsOnly: true, isFriend: false }));
    assert(nonFriend.accept === false && /不在好友名单内/.test(nonFriend.reasons.join(',')), '非好友 → 不接受');
    const friend = classify(Object.assign({}, OFFER.GIFT, { friendsOnly: true, isFriend: true }));
    assert(friend.accept === true, '已确认好友 → 可接受');
    const noLimit = classify(Object.assign({}, OFFER.GIFT, { friendsOnly: false, isFriend: null }));
    assert(noLimit.accept === true, '不限定好友时忽略好友关系');
    assert(classify(OFFER.NOPARTNER).accept === false && /无法识别对方账号/.test(classify(OFFER.NOPARTNER).reasons.join(',')),
        '识别不出对方账号 → 不接受');
    assert(classify(null).accept === false && classify({}).decline === false, '空输入不可操作');
});

check('批量规划1：accept 只出白名单目标并列出跳过原因；同 ID 去重', () => {
    const list = [OFFER.GIFT, OFFER.NOTE, OFFER.TWO_WAY, OFFER.DONE, OFFER.GIFT /* 重复 */];
    const res = planOffers(list, { action: 'accept', friendsOnly: false });
    assert(res.targets.map(t => t.id).join(',') === '1', '应只规划 1 号，实际 [' + res.targets.map(t => t.id).join(',') + ']');
    assert(res.skipped.length === 3, '2/3/6 应进 skipped（重复项直接吞掉），实际 ' + res.skipped.length);
    const noFriend = planOffers([Object.assign({}, OFFER.GIFT, { isFriend: null })], { action: 'accept' });
    assert(noFriend.targets.length === 0 && noFriend.skipped.length === 1, '默认限定好友；无法确认 → 不规划');
    assert(planOffers(list, { action: 'decline' }).targets.map(t => t.id).join(',') === '1,2,3', '拒绝不要求纯收礼，但已处理的 6 不规划');
});

check('接受结果判定：需确认 → needs_confirmation；有 tradeid → accepted；其它 → failed', () => {
    assert(acceptState({ needs_mobile_confirmation: true }) === 'needs_confirmation', '手机确认');
    assert(acceptState({ needs_email_confirmation: true }) === 'needs_confirmation', '邮件确认');
    assert(acceptState({ tradeid: '123' }) === 'accepted', '已接受');
    assert(acceptState({}) === 'failed' && acceptState(null) === 'failed' && acceptState('x') === 'failed', '无法确认一律 failed');
});

// ============================================================
// 接线 / 开关默认值 / 路由
// ============================================================
check('开关默认值：只读项默认开；三个写操作开关必须默认关', () => {
    assert(SRC.includes('buyOrderBudgetCheck: true'), '只读的求购试算应默认开');
    assert(SRC.includes('marketCancelBuyOrders: false'), '批量取消求购单是写操作，必须默认关');
    assert(SRC.includes('tradeQuickDecline: false'), '快速拒绝是写操作，必须默认关');
    assert(SRC.includes('tradeGiftAccept: false'), '纯收礼接受是写操作，必须默认关');
    ['buyOrderBudgetCheck', 'marketCancelBuyOrders', 'tradeQuickDecline', 'tradeGiftAccept', 'tradeGiftFriendsOnly'].forEach(k => {
        assert(SRC.includes("makeToggle('" + k + "'"), '设置面板缺开关 ' + k);
    });
});

check('路由：@match 覆盖收到的报价页；detectPageType 只认精确的 /tradeoffers 路径', () => {
    assert(SRC.includes('// @match        https://steamcommunity.com/id/*/tradeoffers*'), '缺 id/*/tradeoffers 匹配');
    assert(SRC.includes('// @match        https://steamcommunity.com/profiles/*/tradeoffers*'), '缺 profiles/*/tradeoffers 匹配');
    const fn = sliceFunction('detectPageType');
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(fn + '\n;globalThis.__d = detectPageType;', ctx);
    const t = (p) => { ctx.location = { pathname: p }; return ctx.__d(); };
    assert(t('/profiles/76561198000000000/tradeoffers') === 'tradeoffers', 'profiles 路径应识别为 tradeoffers');
    assert(t('/id/alice/tradeoffers/') === 'tradeoffers', 'id 路径（带尾斜杠）应识别为 tradeoffers');
    assert(t('/id/alice/tradeoffers/sent/') === 'other', '已发送页不得识别为 tradeoffers');
    assert(t('/id/alice/tradeoffers/settings') === 'other', '设置页不得识别为 tradeoffers');
    assert(t('/tradeoffer/new/?partner=1') === 'tradeoffer', '发报价页仍为 tradeoffer');
    assert(t('/tradeoffer/123') === 'tradeoffer', '单条报价页仍为 tradeoffer（不注入批量模块）');
    assert(t('/profiles/76561198000000000/inventory/') === 'inventory', '库存页不受影响');
    const on = sliceFunction('isOnMarket');
    const ctx2 = {}; vm.createContext(ctx2);
    vm.runInContext(on + '\n;globalThis.__m = isOnMarket;', ctx2);
    ctx2.location = { pathname: '/id/alice/tradeoffers' };
    assert(ctx2.__m() === true, 'isOnMarket 必须放行收到的报价页，否则脚本根本不启动');
    ctx2.location = { pathname: '/id/alice/tradeoffers/sent/' };
    assert(ctx2.__m() === false, 'isOnMarket 不得放行已发送页');
    const dispatches = SRC.match(/pageType === 'tradeoffers'\) \{\s*initTradeOffersInbox\(\);/g) || [];
    assert(dispatches.length === 2, '两处分发（首载 + 重初始化）都要接 initTradeOffersInbox，实际 ' + dispatches.length);
    assert(SRC.includes('cleanupTradeOffersInbox();'), '换页清理必须调用 cleanupTradeOffersInbox');
});

check('接线：求购试算条零请求；受 buyOrderBudgetCheck 控制', () => {
    const bar = sliceUntilNext('buildBuyOrderBudgetBar', 'renderOrderBookContent');
    assert(bar.includes('smeBuyOrderBudget('), '必须调用纯函数');
    assert(bar.includes('getWalletBalanceCents('), '必须读钱包余额');
    assert(!/smeRequest\(|fetch\(|withMarketRetry\(/.test(bar), '只读试算不得发任何请求');
    assert(!/sellItem\(|createbuyorder|buylisting/i.test(bar), '试算不得下单');
    const ob = sliceFunction('renderOrderBookContent');
    assert(/settings\.get\('buyOrderBudgetCheck'\)[\s\S]{0,200}buildBuyOrderBudgetBar\(/.test(ob), '订单深度页必须受开关控制地挂载试算条');
    const wb = sliceFunction('getWalletBalanceCents');
    assert(wb.includes('return null'), '余额取不到必须返回 null（未知 ≠ 0）');
});

check('接线：批量取消求购单 —— 接口参数、二次确认、停止、熔断、不套重试', () => {
    const req = sliceFunction('cancelBuyOrder');
    assert(req.includes('https://steamcommunity.com/market/cancelbuyorder/'), '取消求购单接口地址');
    assert(req.includes('buy_orderid='), '参数必须是 buy_orderid（SIH 与 steam-economy-enhancer 同参）');
    const body = sliceFunction('onCancelMyBuyOrders');
    assert(body.includes('showConfirmDialog(') && body.includes('if (!ok) return;'), '取消前必须二次确认');
    assert(body.includes('smeDelistRateGuard('), '必须走限流熔断');
    assert(body.includes('myListingsStopRequested'), '必须支持中途停止');
    assert(!body.includes('withMarketRetry('), '不得套重试层（429 须立即停手）');
    assert(body.includes('myListingsStopCapable = true'), '队列运行期间才显示停止按钮');
    const collect = sliceFunction('collectMyBuyOrderRows');
    assert(collect.includes('(?:mybuyorder|mbuyorder)_(\\d+)'), '只认求购单行 id，绝不能误收卖单行 mylisting_');
    assert(!/createbuyorder|sellItem\(/i.test(body + collect + req), '取消求购单模块不得出现下单接口');
});

check('接线：报价写操作 —— 接受必须经白名单规划；两条写路径都要二次确认', () => {
    const acc = sliceFunction('acceptTradeOffer');
    assert(acc.includes('/accept') && acc.includes('partner=') && acc.includes('serverid=1') && acc.includes('tradeofferid='), '接受请求参数须与 Steam/SIH 同构');
    assert(/缺少对方 SteamID/.test(acc), '缺对方 SteamID 必须直接拒绝发起请求');
    const dec = sliceFunction('declineTradeOffer');
    assert(dec.includes('/decline/') && dec.includes('serverid=1') && dec.includes('tradeofferid='), '拒绝请求参数');
    const run = sliceFunction('runTradeOfferQueue');
    assert(run.includes('smePlanTradeOffers('), '必须经纯函数白名单规划');
    assert(/for \(let i = 0; i < plan\.targets\.length; i\+\+\)[\s\S]*acceptTradeOffer\(t\.id, p\.partnerSteamId\)/.test(run),
        '接受只能作用于 plan.targets 里的目标');
    assert(run.includes('showConfirmDialog(') && run.includes('if (!confirmed)'), '执行前必须二次确认，取消则零写请求');
    assert(run.includes('smeDelistRateGuard(') && run.includes('tradeInboxStopRequested'), '必须可停止 + 限流熔断');
    assert(!run.includes('withMarketRetry('), '不得套重试层');
    assert(run.includes('smeTradeOfferAcceptState(') && run.includes("'needs_confirmation'"), '必须区分「待手机确认」');
    const init = sliceFunction('initTradeOffersInbox');
    assert(/if \(!declineOn && !acceptOn\) return;/.test(init), '两个写开关都关时整页不注入任何东西');
});

check('SSA 红线：全脚本不得出现 Steam 令牌自动确认接口；不得代下求购单；不得自动接受双向报价', () => {
    assert(!/mobileconf|ajaxop|identity_secret|shared_secret|oauth_token/i.test(SRC), '脚本不得触碰令牌确认接口或密钥');
    assert(!/market\/createbuyorder|market\/buylisting|market\/multibuy/i.test(SRC), '脚本不得创建求购单');
    const inbox = sliceUntilNext('parseTradeOfferElement', 'initTradeOfferPage');
    assert(!/AcceptTradeOffer\s*\(/.test(inbox.replace(/acceptTradeOffer\(/g, '')), '不得调用 Steam 页面自带的 AcceptTradeOffer（绕过白名单）');
    assert(!/ConfirmTradeOffer|ToggleReady|DeclineTradeOffer\('/.test(inbox), '不得调用页面自带的确认/就绪函数');
});

check('版本守卫：@version 与 const VERSION 一致且 ≥2.13.0', () => {
    const m = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    const v = /const VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(SRC);
    assert(m && v, '版本号缺失');
    assert(m.slice(1).join('.') === v.slice(1).join('.'), '@version 与 VERSION 不一致');
    const [maj, min, pat] = m.slice(1).map(Number);
    assert(maj > 2 || (maj === 2 && (min > 13 || (min === 13 && pat >= 0))), '@version 应 ≥ 2.13.0');
});

// ============================================================
// 变异验证
// ============================================================
check('变异验证1：去掉「无我方给出区块」条件后，带区块的报价变得可接受 —— 必须能区分', () => {
    const mutated = extractPure().replace('give === 0 && !o.hasGiveBlock', 'give === 0');
    assert(mutated !== extractPure(), '变异注入失败');
    const m = makeSandbox(mutated).__classify;
    assert(classify(OFFER.BLOCK).accept === false, '原版：有我方给出区块不可接受');
    assert(m(OFFER.BLOCK).accept === true, '变异版应放行 —— 证明该条件被守住');
});

check('变异验证2：好友判定改成不检查后，非好友可被接受 —— 必须能区分', () => {
    const mutated = extractPure().replace('o.friendsOnly && o.isFriend !== true', 'false');
    assert(mutated !== extractPure(), '变异注入失败');
    const m = makeSandbox(mutated).__classify;
    const nonFriend = Object.assign({}, OFFER.GIFT, { friendsOnly: true, isFriend: false });
    assert(classify(nonFriend).accept === false && m(nonFriend).accept === true, '变异版应放行非好友');
});

check('变异验证3：余额比较方向改反后，超预算被判 ok —— 必须能区分', () => {
    const mutated = extractPure().replace("total > b ? 'over' : 'ok'", "total < b ? 'over' : 'ok'");
    assert(mutated !== extractPure(), '变异注入失败');
    const mb = makeSandbox(mutated).__budget;
    assert(budget(10, 250, 1000).level === 'over' && mb(10, 250, 1000).level === 'ok', '变异版应把超预算判 ok');
});

check('变异验证4：待确认判定改成不检查后，需确认被当成失败重试 —— 必须能区分', () => {
    const mutated = extractPure().replace('if (resp.needs_mobile_confirmation || resp.needs_email_confirmation) return', 'if (false) return');
    assert(mutated !== extractPure(), '变异注入失败');
    const ms = makeSandbox(mutated).__acceptState;
    assert(acceptState({ needs_mobile_confirmation: true }) === 'needs_confirmation' && ms({ needs_mobile_confirmation: true }) === 'failed',
        '变异版应把待确认判 failed');
});

// ============================================================
// 流程仿真：真源码 + 桩（报价页需登录态，离线无法实测；只验证控制流）
// ============================================================
class FakeNode {
    constructor(init) {
        this.children = []; this.dataset = {}; this._cls = []; this.style = {}; this.attrs = {}; this.textContent = '';
        this._q = null;
        Object.assign(this, init || {});
    }
    get classList() { const a = this._cls; return { contains: (c) => a.includes(c), add: (c) => a.push(c) }; }
    get firstChild() { return this.children[0] || null; }
    appendChild(n) { this.children.push(n); return n; }
    insertBefore(n) { this.children.unshift(n); return n; }
    remove() {}
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    querySelector(sel) {
        const hit = this.children.find(c => c._sel === sel);
        if (hit) return hit;
        return this._q ? this._q(sel) : null;
    }
    querySelectorAll(sel) { return this.children.filter(c => c._sel === sel); }
}

/** 一条「收到的报价」的页面元素桩：只实现 parseTradeOfferElement / markTradeOfferResult 用到的那几个查询 */
function mkOfferEl(o) {
    const footer = new FakeNode();
    const el = new FakeNode({ id: 'tradeofferid_' + o.id });
    el._cls = o.classes || [];
    el._q = (sel) => {
        if (sel === '.tradeoffer_footer') return o.noFooter ? null : footer;
        if (sel === '.tradesecondary') {
            if (!o.giveBlock && !o.give) return null; // 页面没有「我方给出」区块
            const blk = new FakeNode();
            blk.querySelectorAll = () => new Array(o.give || 0).fill(new FakeNode());
            return blk;
        }
        if (sel === '.tradeprimary') {
            const blk = new FakeNode();
            blk.querySelectorAll = () => new Array(o.receive || 0).fill(new FakeNode());
            return blk;
        }
        if (sel === '.tradeoffer_note') return o.note ? new FakeNode({ textContent: o.note }) : null;
        if (sel.includes('tradeoffer_header')) {
            return o.accountId ? new FakeNode({ textContent: o.partner || '', attrs: { 'data-miniprofile': o.accountId } }) : null;
        }
        return null;
    };
    el.querySelectorAll = (sel) => {
        // 页面自己的接受/拒绝链接；已处理的报价没有
        if (sel.includes('TradeOffer')) return o.actionable === false ? [] : [new FakeNode()];
        return [];
    };
    return el;
}

async function simulateRun(cfg) {
    const statusNode = new FakeNode();
    const bar = new FakeNode();
    bar._q = (sel) => (sel === '#sme-ti-status' ? statusNode : null);
    bar.querySelectorAll = () => [];
    bar.__isBar = true;
    const accepts = [], declines = [], friendFetches = [], confirms = [];
    let requestStop = () => {};
    const sbox = {
        Math, Number, String, Array, Set, Map, Object, Boolean, Promise, Error, Infinity, NaN, isFinite, JSON, BigInt,
        setTimeout: () => 0, clearTimeout: () => {},
        randInt: () => 0,
        sleep: async () => {},
        INV_REQUEST_DELAY: 1000,
        settings: { get: (k) => (cfg.settings && k in cfg.settings ? cfg.settings[k] : true) },
        toast: () => {},
        W: () => {}, friendlyError: (e) => e.message, escapeHtml: (s) => String(s),
        h: (tag, props, children) => {
            const n = new FakeNode({ _tag: tag });
            if (props && props.text) n.textContent = props.text;
            if (props && props.class) n._sel = '.' + String(props.class).split(' ')[0];
            (Array.isArray(children) ? children : [children]).filter(Boolean).forEach(c => n.appendChild(c));
            return n;
        },
        showConfirmDialog: async (html) => { confirms.push(String(html)); return cfg.confirm !== false; },
        resolveSessionId: async () => 'SESSION',
        smeRequest: async (url) => {
            if (url.includes('/my/friends/')) { friendFetches.push(url); return cfg.friendsHtml || ''; }
            if (/\/accept$/.test(url)) {
                accepts.push(url);
                if (cfg.stopAfterFirst) requestStop();
                if (cfg.accept429) throw Object.assign(new Error('RateLimited'), { status: 429, code: 'RateLimited' });
                return cfg.acceptResp || { tradeid: '9' };
            }
            if (url.includes('/decline/')) {
                declines.push(url);
                if (cfg.stopAfterFirst) requestStop();
                return null;
            }
            throw new Error('unexpected request: ' + url);
        },
        tradeInboxActive: true, tradeInboxBusy: false, tradeInboxStopRequested: false, __bar: bar,
        document: {
            body: { appendChild() {}, contains: () => true },
            querySelectorAll: (sel) => (sel === '.tradeoffer[id^="tradeofferid_"]' ? cfg.offers.map(mkOfferEl) : []),
        },
    };

    // 连同模块级状态（好友缓存等）一起切进来，否则 loadFriendAccountIds 会因变量未定义而抛错
    const FA = SRC.indexOf('const TRADE_OFFER_FRIENDS_TTL_MS');
    const FB = SRC.indexOf('function cleanupTradeOffersInbox(');
    assert(FA !== -1 && FB > FA, '流程仿真源码切片定位失败');
    vm.createContext(sbox);
    // 熔断函数 smeDelistRateGuard 定义在 v2.12.0 纯计算层，一并切入
    const P212A = SRC.indexOf('// ===== v2.12.0 成交量柱与跨页自动下架纯计算层开始 =====');
    const P212B = SRC.indexOf('// ===== v2.12.0 成交量柱与跨页自动下架纯计算层结束 =====');
    assert(P212A !== -1 && P212B > P212A, 'v2.12.0 纯计算层定位失败');
    vm.runInContext(SRC.slice(P212A, P212B) + extractPure() + SRC.slice(FA, FB) + '\n;globalThis.__run = runTradeOfferQueue;', sbox);
    // 切片里的模块级 `let tradeInboxBarEl = null` 会在 vm 全局词法环境里遮蔽沙箱属性，
    // 必须在上下文内赋值才能让真源码看到状态栏、也让「停止」能被真源码读到。
    const setLex = (code) => vm.runInContext(code, sbox);
    setLex('tradeInboxBarEl = __bar;');
    requestStop = () => setLex('tradeInboxStopRequested = true;');
    await sbox.__run(cfg.action, cfg.onlyIds);
    return { accepts, declines, friendFetches, confirms, status: statusNode.textContent };
}

// 好友名单里只有 100（Alice）
const FRIENDS_HTML = '<div class="friendBlock_" data-miniprofile="100"></div><div class="friendBlock_" data-miniprofile="777"></div>';
const OFFERS = [
    { id: '101', partner: 'Alice', accountId: '100', receive: 2, give: 0 },                                  // 纯收礼 + 好友
    { id: '102', partner: 'Bob', accountId: '200', receive: 1, give: 0, note: '先送你，回头帮我' },           // 纯收礼但带备注
    { id: '103', partner: 'Carol', accountId: '300', receive: 1, give: 3, giveBlock: true },                 // 双向
    { id: '104', partner: 'Dave', receive: 1, give: 0 },                                                    // 识别不出对方账号
    { id: '105', partner: 'Eve', accountId: '500', receive: 1, give: 0 },                                    // 非好友
    { id: '106', partner: 'Frank', accountId: '600', receive: 1, give: 0, actionable: false },               // 已处理
];

(async () => {
    await checkAsync('仿真1：批量收礼（限定好友）→ 只接受好友的纯收礼；带备注/双向/非好友/无账号/已处理全部跳过并列明', async () => {
        const r = await simulateRun({ action: 'accept', offers: OFFERS, friendsHtml: FRIENDS_HTML });
        assert(r.accepts.length === 1 && /\/tradeoffer\/101\/accept$/.test(r.accepts[0]), '只应接受 101，实际 ' + r.accepts.join(','));
        assert(r.friendFetches.length === 1, '好友名单只应读一次');
        assert(r.confirms.length === 1, '执行前应且仅应弹一次确认');
        ['带备注', '含我方物品', '无法识别对方账号', '不在好友名单内', '无可用操作入口'].forEach(k => {
            assert(r.confirms[0].includes(k), '确认弹窗应列明跳过原因：' + k);
        });
        assert(/我方不出任何物品/.test(r.confirms[0]) && /脚本不会代你确认/.test(r.confirms[0]), '确认弹窗应声明边界');
        assert(/成功 1 个/.test(r.status), '状态应汇总成功 1 个，实际 ' + r.status);
    });

    await checkAsync('仿真2：确认弹窗点取消 → 零写请求（请求层一次都没被调用）', async () => {
        const r = await simulateRun({ action: 'accept', offers: OFFERS, friendsHtml: FRIENDS_HTML, confirm: false });
        assert(r.accepts.length === 0 && r.confirms.length === 1, '取消后不得发接受请求');
    });

    await checkAsync('仿真3：好友名单取不到（空页 / 结构变更）→ 全部按「无法确认」跳过，零写请求', async () => {
        const r = await simulateRun({ action: 'accept', offers: OFFERS, friendsHtml: '<html>改版了，没有 data-miniprofile</html>' });
        assert(r.accepts.length === 0 && r.confirms.length === 0, '无法确认好友关系时不得进入确认与执行');
    });

    await checkAsync('仿真4：不限定好友 → 无备注的纯收礼可接受，带备注/双向仍跳过', async () => {
        const r = await simulateRun({
            action: 'accept', offers: OFFERS, friendsHtml: FRIENDS_HTML,
            settings: { tradeGiftFriendsOnly: false },
        });
        assert(r.accepts.map(u => u.match(/tradeoffer\/(\d+)/)[1]).join(',') === '101,105', '应接受 101 与 105，实际 ' + r.accepts.join(','));
        assert(r.friendFetches.length === 0, '不限定好友时不应读好友名单');
    });

    await checkAsync('仿真5：批量拒绝 → 所有仍有操作入口的报价都被拒绝（含带备注与双向），已处理的不动；不读好友、不接受', async () => {
        const r = await simulateRun({ action: 'decline', offers: OFFERS, friendsHtml: FRIENDS_HTML });
        assert(r.declines.map(u => u.match(/tradeoffer\/(\d+)/)[1]).join(',') === '101,102,103,104,105', '应拒绝 5 条，实际 ' + r.declines.join(','));
        assert(r.accepts.length === 0 && r.friendFetches.length === 0, '拒绝流程不得接受、不得读好友');
        assert(/拒绝不可撤销/.test(r.confirms[0]), '拒绝确认应声明不可撤销');
    });

    await checkAsync('仿真6：下架式熔断 —— 接受遇 429 立即中止不重试；中途停止后不再发请求', async () => {
        const two = [OFFERS[0], OFFERS[4]];
        const a = await simulateRun({ action: 'accept', offers: two, friendsHtml: FRIENDS_HTML, settings: { tradeGiftFriendsOnly: false }, accept429: true });
        assert(a.accepts.length === 1 && /429/.test(a.status), '429 后不得发第二个请求（实际请求数 ' + a.accepts.length + '）；状态: ' + a.status);
        const d = await simulateRun({ action: 'decline', offers: two, stopAfterFirst: true });
        assert(d.declines.length === 1 && /用户手动停止/.test(d.status), '停止后只应处理 1 条，实际 ' + d.declines.length);
    });

    await checkAsync('仿真7：Steam 要求确认 → 计入「待手机确认」并标记，不重复处理', async () => {
        const r = await simulateRun({
            action: 'accept', offers: [OFFERS[0]], friendsHtml: FRIENDS_HTML,
            acceptResp: { needs_mobile_confirmation: true },
        });
        assert(/待手机\/邮件确认/.test(r.status), '状态应说明待确认，实际 ' + r.status);
        assert(/成功 1 个/.test(r.status), '待确认也算接受成功');
    });

    await checkAsync('仿真8：逐条按钮（onlyIds）只处理指定报价；指定一条非好友的纯收礼 → 不弹确认、零写请求', async () => {
        const r = await simulateRun({ action: 'accept', offers: OFFERS, friendsHtml: FRIENDS_HTML, onlyIds: ['105'] });
        assert(r.accepts.length === 0 && r.confirms.length === 0, '非好友不应被接受');
        const r2 = await simulateRun({ action: 'decline', offers: OFFERS, onlyIds: ['103'] });
        assert(r2.declines.length === 1 && /\/tradeoffer\/103\/decline\//.test(r2.declines[0]), '逐条拒绝只应处理 103');
    });

    console.log('─'.repeat(50));
    if (failures) {
        console.error('测试失败 ' + failures + ' 项');
        process.exit(1);
    }
    console.log('全部通过');
})();
