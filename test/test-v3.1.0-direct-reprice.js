/**
 * test-v3.1.0-direct-reprice.js — v3.1.0 原地改价 + 服务端费率守卫
 *
 * 借鉴 Steam Economy Enhancer Upgraded 7.7.2 的三块能力：
 *   1) UpdateSellListingPrice mutationAction 原地改价（保留排队位，1 请求替代下架+重挂 3+ 请求）
 *   2) QueryFeeStructure + /market/userbillinginfo 服务端费率/钱包增量报价
 *   3) 改价对话框 60 秒快照过期守卫 + 出售瞬态重试白名单补全
 *
 * A. 纯函数切片（vm 加载，不触网）：报价/反推/校验的口径与边界
 * B. 接线守卫：API 形状、两条重挂流程的直改优先+回退、设置项、过期守卫
 * C. 变异自检：故意注入违规，守卫必须翻红（防恒绿）
 *
 * 用法：node steam-market-enhancer/test/test-v3.1.0-direct-reprice.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

let passed = 0, failed = 0;
function check(name, fn) {
    try { fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failed++; console.error('  ✗ ' + name + '\n    ' + (e && e.message)); }
}
function section(t) { console.log('\n== ' + t + ' =='); }

// ============================================================
// A. 纯函数切片
// ============================================================
section('A. 服务端费率报价纯计算层');

const BEGIN = '// ===== v3.1.0 服务端费率报价纯计算层开始 =====';
const END = '// ===== v3.1.0 服务端费率报价纯计算层结束 =====';
const bi = SRC.indexOf(BEGIN), ei = SRC.indexOf(END);
assert(bi >= 0 && ei > bi, '纯计算层标记缺失');
const slice = SRC.slice(bi + BEGIN.length, ei);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(slice + '\nthis.__export = { smeValidBillingWallet, smeValidFeeStructure, smeServerListingQuote, smeServerQuoteAtAsk };', sandbox);
const { smeValidBillingWallet, smeValidFeeStructure, smeServerListingQuote, smeServerQuoteAtAsk } = sandbox.__export;

const WALLET_CNY = { wallet_market_minimum: 1, wallet_currency_increment: 1 };
const WALLET_INC5 = { wallet_market_minimum: 1, wallet_currency_increment: 5 };
const FEES_STD = { steam_fee: { fee_rate: 0.05, fee_cap: null }, publisher_fee: { fee_rate: 0.10, fee_cap: null } };
const FEES_ZERO = { steam_fee: { fee_rate: 0, fee_cap: null }, publisher_fee: { fee_rate: 0, fee_cap: null } };
const FEES_CAP = { steam_fee: { fee_rate: 0.05, fee_cap: 3 }, publisher_fee: { fee_rate: 0.10, fee_cap: null } };

check('钱包校验：合法/缺字段/非整数/零增量', () => {
    assert.strictEqual(smeValidBillingWallet(WALLET_CNY), true);
    assert.strictEqual(smeValidBillingWallet({ wallet_market_minimum: 1 }), false);
    assert.strictEqual(smeValidBillingWallet({ wallet_market_minimum: 1.5, wallet_currency_increment: 1 }), false);
    assert.strictEqual(smeValidBillingWallet({ wallet_market_minimum: 1, wallet_currency_increment: 0 }), false);
    assert.strictEqual(smeValidBillingWallet(null), false);
});

check('费率校验：合法/cap 数值/负费率/NaN cap/缺项', () => {
    assert.strictEqual(smeValidFeeStructure(FEES_STD), true);
    assert.strictEqual(smeValidFeeStructure({ steam_fee: { fee_rate: 0.05, fee_cap: 100 }, publisher_fee: { fee_rate: 0.1, fee_cap: 0 } }), true);
    assert.strictEqual(smeValidFeeStructure({ steam_fee: { fee_rate: -0.05, fee_cap: null }, publisher_fee: { fee_rate: 0.1, fee_cap: null } }), false);
    assert.strictEqual(smeValidFeeStructure({ steam_fee: { fee_rate: 0.05, fee_cap: NaN }, publisher_fee: { fee_rate: 0.1, fee_cap: null } }), false);
    assert.strictEqual(smeValidFeeStructure({ steam_fee: { fee_rate: 0.05, fee_cap: null } }), false);
    assert.strictEqual(smeValidFeeStructure(null), false);
});

check('报价：标准 5%+10%（100 分到手 → 115 分买方）', () => {
    const q = smeServerListingQuote(100, FEES_STD, WALLET_CNY);
    // vm 跨 realm 对象不用 deepStrictEqual（原型不同恒不等），逐字段断言
    assert.strictEqual(q.seller, 100);
    assert.strictEqual(q.steamFee, 5);
    assert.strictEqual(q.publisherFee, 10);
    assert.strictEqual(q.price, 115);
});

check('报价：到手价低于钱包最低价 → 底价抬到最低价且各费保底', () => {
    const q = smeServerListingQuote(0, FEES_STD, WALLET_CNY);
    assert.strictEqual(q.seller, 1);
    assert.strictEqual(q.steamFee, 1);
    assert.strictEqual(q.publisherFee, 1);
    assert.strictEqual(q.price, 3);
});

check('报价：增量取整（inc=5，到手 102 → 底价 105）', () => {
    const q = smeServerListingQuote(102, FEES_STD, WALLET_INC5);
    assert.strictEqual(q.seller, 105);
    assert.strictEqual(q.steamFee, 5);
    assert.strictEqual(q.publisherFee, 10);
    assert.strictEqual(q.price, 120);
});

check('报价：fee_cap 封顶（steam 费 cap=3，大额不超 cap）', () => {
    const q = smeServerListingQuote(1000, FEES_CAP, WALLET_CNY);
    assert.strictEqual(q.steamFee, 3);
    assert.strictEqual(q.publisherFee, 100);
    assert.strictEqual(q.price, 1103);
});

check('报价：零费率游戏 → 买方价=底价', () => {
    const q = smeServerListingQuote(500, FEES_ZERO, WALLET_CNY);
    assert.strictEqual(q.steamFee, 0);
    assert.strictEqual(q.publisherFee, 0);
    assert.strictEqual(q.price, 500);
});

check('报价：非法入参一律 null', () => {
    assert.strictEqual(smeServerListingQuote(-1, FEES_STD, WALLET_CNY), null);
    assert.strictEqual(smeServerListingQuote(1.5, FEES_STD, WALLET_CNY), null);
    assert.strictEqual(smeServerListingQuote(100, null, WALLET_CNY), null);
    assert.strictEqual(smeServerListingQuote(100, FEES_STD, null), null);
});

check('反推：ask=115 → 最大到手 100（101 的买方价超 ask）', () => {
    assert.strictEqual(smeServerQuoteAtAsk(115, FEES_STD, WALLET_CNY), 100);
    assert.strictEqual(smeServerListingQuote(101, FEES_STD, WALLET_CNY).price, 116);
});

check('反推：ask=3 恰好可行返回最低价；ask=2 不可行返回 null', () => {
    assert.strictEqual(smeServerQuoteAtAsk(3, FEES_STD, WALLET_CNY), 1);
    assert.strictEqual(smeServerQuoteAtAsk(2, FEES_STD, WALLET_CNY), null);
    assert.strictEqual(smeServerQuoteAtAsk(0, FEES_STD, WALLET_CNY), null);
});

check('反推：零费率时到手价可顶到 ask 本身', () => {
    assert.strictEqual(smeServerQuoteAtAsk(500, FEES_ZERO, WALLET_CNY), 500);
});

check('反推：单调一致性（result 可行、result+1 不可行）抽样 200 档', () => {
    for (let ask = 3; ask <= 2000; ask += 10) {
        const r = smeServerQuoteAtAsk(ask, FEES_STD, WALLET_CNY);
        assert.notStrictEqual(r, null, 'ask=' + ask + ' 应可行');
        assert(smeServerListingQuote(r, FEES_STD, WALLET_CNY).price <= ask, 'ask=' + ask + ' result 买方价越界');
        if (r < ask) {
            assert(smeServerListingQuote(r + 1, FEES_STD, WALLET_CNY).price > ask, 'ask=' + ask + ' result+1 仍可行=非最大');
        }
    }
});

check('反推：带 cap 的大额场景不越界', () => {
    const fees = { steam_fee: { fee_rate: 0.05, fee_cap: 1000 }, publisher_fee: { fee_rate: 0.10, fee_cap: null } };
    const ask = 12000000;
    const r = smeServerQuoteAtAsk(ask, fees, WALLET_CNY);
    assert.notStrictEqual(r, null);
    assert(smeServerListingQuote(r, fees, WALLET_CNY).price <= ask);
    assert(smeServerListingQuote(r + 1, fees, WALLET_CNY).price > ask);
});

check('反推：非法入参一律 null', () => {
    assert.strictEqual(smeServerQuoteAtAsk(1.5, FEES_STD, WALLET_CNY), null);
    assert.strictEqual(smeServerQuoteAtAsk(100, null, WALLET_CNY), null);
    assert.strictEqual(smeServerQuoteAtAsk(100, FEES_STD, { wallet_market_minimum: 0, wallet_currency_increment: 1 }), null);
});

// ============================================================
// B. 接线守卫（守卫都是 src 的函数，供变异自检复用）
// ============================================================
section('B. 接线守卫');

/** 取函数体（从声明到下一个同级顶层声明前的粗略切片，够守卫用） */
function fnBody(src, name) {
    const i = src.indexOf('async function ' + name) >= 0 ? src.indexOf('async function ' + name) : src.indexOf('function ' + name);
    if (i < 0) return '';
    return src.slice(i, i + 6000);
}

const guards = {
    '原地改价 API：POST /market/actions + mutationAction 头 + {m,mp} 体': src => {
        const b = fnBody(src, 'updateSellListingPrice');
        return b.includes("smeRequest('https://steamcommunity.com/market/actions'")
            && b.includes("method: 'POST'")
            && b.includes("'x-valve-request-type': 'mutationAction'")
            && b.includes("m: 'UpdateSellListingPrice'")
            && /mp:\s*\[id,\s*cents,\s*cur >= 2000 \? cur : cur \+ 2000\]/.test(b);
    },
    '原地改价 API：eResult 与 eUpdateResult 双成功校验 + bRequiresConfirmation/nPrice 透传': src => {
        const b = fnBody(src, 'updateSellListingPrice');
        return b.includes('data.eResult !== 1 || data.eUpdateResult !== 1')
            && b.includes('requiresConfirmation: data.bRequiresConfirmation === true')
            && b.includes('Number.isSafeInteger(data.nPrice) ? data.nPrice : cents');
    },
    '费率结构 API：QueryFeeStructure + queryAction 头 + 校验 + 负缓存': src => {
        const b = fnBody(src, 'fetchServerFeeStructure');
        return b.includes('q=QueryFeeStructure')
            && b.includes("'x-valve-request-type': 'queryAction'")
            && b.includes('smeValidFeeStructure(fees)')
            && b.includes('600000');
    },
    '钱包计费 API：userbillinginfo + wallet_info 校验 + 会话缓存': src => {
        const b = fnBody(src, 'fetchUserBillingInfo');
        return b.includes('https://steamcommunity.com/market/userbillinginfo')
            && b.includes('data.wallet_info')
            && b.includes('smeValidBillingWallet(wallet)')
            && b.includes('_billingInfoCache');
    },
    '汇总页重挂：直改优先（先 updateSellListingPrice 后下架请求）且保留回退': src => {
        const i = src.indexOf('async function handleRelist');
        if (i < 0) return false;
        const b = src.slice(i, i + 12000);
        const du = b.indexOf('updateSellListingPrice(order.listingid');
        const rm = b.indexOf('removelisting/${order.listingid}');
        return du >= 0 && rm > du
            && b.includes("settings.get('relistDirectUpdate')")
            && b.includes('pendingConfirm++')
            && b.includes('order.buyerPrice = formatCents(newBuyer)')
            && b.includes('ensureSessionId')
            && b.includes('sellItem('); // 回退路径仍在
    },
    '我的挂单页重挂：直改优先 + 行内价格同步 + 待确认标记 + 回退保留': src => {
        const i = src.indexOf('async function onRelistOverpricedMyListings');
        if (i < 0) return false;
        const b = src.slice(i, i + 10000);
        const du = b.indexOf('updateSellListingPrice(d.listingid');
        const rm = b.indexOf('removeMyListing(d.listingid)');
        return du >= 0 && rm > du
            && b.includes("settings.get('relistDirectUpdate')")
            && b.includes('updateMyListingRowPrice(row, d, res.sellerCents, newBuyer)')
            && b.includes('markMyListingPendingConfirm(row, d)')
            && b.includes("row.classList.remove('sme-ml-overpriced')");
    },
    // v3.2.0：默认由「开」改为「关」（写操作未经真实挂单验证 → 显式 opt-in）。
    // 守卫跟着改：断言默认值本身 + 面板开关接线仍在（用户仍可手动开）。
    '设置项：默认关（v3.2.0 写操作显式 opt-in）+ 面板开关接线': src =>
        src.includes('relistDirectUpdate: false')
        && !src.includes('relistDirectUpdate: true')
        && /makeToggle\('relistDirectUpdate',\s*settings\.get\('relistDirectUpdate'\)/.test(src),
    '改价对话框：60 秒快照过期守卫（确认前拦截）': src => {
        const i = src.indexOf('function showPriceDialog');
        if (i < 0) return false;
        const b = src.slice(i, i + 6000);
        const opened = b.indexOf('const openedAt = Date.now();');
        const gate = b.indexOf('Date.now() - openedAt > 60000');
        // 确认动作以 cleanup 提交为锚（parseAmount 在 input 监听里也出现，不能当锚）
        const commit = b.indexOf('cleanup({ receivedCents, buyerCents })');
        return opened >= 0 && gate > opened && commit > gate && b.includes('价格快照已过期');
    },
    '重试白名单：三条官方瞬态消息全覆盖': src => {
        const m = src.match(/const RETRY_MSG_RE = (\/[^\n]+\/i);/);
        if (!m) return false;
        const re = new RegExp(m[1].slice(1, -2), 'i');
        return re.test('There was an error before your previous action has completed.')
            && re.test('There was a problem listing your item. Refresh the page and try again.')
            && re.test("We were unable to contact the game's item server. Please try again later.")
            && re.test('在上一个操作完成之前，您无法执行此操作')
            && !re.test('该物品已被出售'); // 非瞬态错误不许误命中
    },
    '行级辅助：价格同步保留多语言前缀 + 待确认徽章': src => {
        const b = fnBody(src, 'updateMyListingRowPrice');
        const p = fnBody(src, 'markMyListingPendingConfirm');
        return b.includes('data.sellerCents = newSellerCents')
            && b.includes('你将收到|You will receive')
            && p.includes('data.pendingConfirm = true')
            && p.includes('sme-ml-pending-badge');
    },
};

for (const [name, g] of Object.entries(guards)) {
    check(name, () => assert(g(SRC), '守卫未通过'));
}

// ============================================================
// C. 变异自检（守卫不许恒绿）
// ============================================================
section('C. 变异自检');

function mustFlip(name, mutate, guardKey) {
    check(name, () => {
        const mutated = mutate(SRC);
        assert(mutated !== SRC, '变异未命中（锚点没找到）');
        assert(guards[guardKey](SRC), '原样本守卫本应绿');
        assert(!guards[guardKey](mutated), '变异后守卫仍绿=恒绿守卫');
    });
}

mustFlip('变异1：去掉 eUpdateResult 校验 → 双成功守卫翻红',
    s => s.replace('data.eResult !== 1 || data.eUpdateResult !== 1', 'data.eResult !== 1'),
    '原地改价 API：eResult 与 eUpdateResult 双成功校验 + bRequiresConfirmation/nPrice 透传');

mustFlip('变异2：货币 +2000 改成 +1000 → API 形状守卫翻红',
    s => s.replace('cur >= 2000 ? cur : cur + 2000', 'cur >= 2000 ? cur : cur + 1000'),
    '原地改价 API：POST /market/actions + mutationAction 头 + {m,mp} 体');

mustFlip('变异3：汇总页删掉直改调用 → 直改优先守卫翻红',
    s => s.replace('const res = await updateSellListingPrice(order.listingid, receivedCents, getWalletInfo().wallet_currency);',
        'const res = { requiresConfirmation: false, sellerCents: receivedCents };'),
    '汇总页重挂：直改优先（先 updateSellListingPrice 后下架请求）且保留回退');

mustFlip('变异4：我的挂单页删掉直改调用 → 直改优先守卫翻红',
    s => s.replace('const res = await updateSellListingPrice(d.listingid, receivedCents, getWalletInfo().wallet_currency);',
        'const res = { requiresConfirmation: false, sellerCents: receivedCents };'),
    '我的挂单页重挂：直改优先 + 行内价格同步 + 待确认标记 + 回退保留');

mustFlip('变异5：删掉 60 秒过期拦截 → 过期守卫翻红',
    s => s.replace('if (Date.now() - openedAt > 60000) {', 'if (false) {'),
    '改价对话框：60 秒快照过期守卫（确认前拦截）');

mustFlip('变异6：设置默认值改回「开」→ 默认关守卫翻红',
    s => s.replace('relistDirectUpdate: false,', 'relistDirectUpdate: true,'),
    '设置项：默认关（v3.2.0 写操作显式 opt-in）+ 面板开关接线');

mustFlip('变异7：重试白名单退回旧版（只留一条消息）→ 白名单守卫翻红',
    s => s.replace(/const RETRY_MSG_RE = \/[^\n]+\/i;/,
        'const RETRY_MSG_RE = /(?:在上一个操作完成之前|before your previous action|You cannot do this right now)/i;'),
    '重试白名单：三条官方瞬态消息全覆盖');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
