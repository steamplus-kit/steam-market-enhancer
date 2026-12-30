/**
 * test-v3.8.0-sim-borrow.js — v3.8.0 SIM 借鉴包守卫
 *
 * 借鉴 SIM - Steam Inventory Manager v1.2.0（engine.js，MIT 思路参考，非代码复制）：
 *   1) 出售引擎护栏：停止按钮/可中断睡眠、致命错误熔断、结果未知不重发、
 *      3 次限流重试、待确认单列、最低到手价护栏
 *   2) orderbook 轻量端点主路径 + priceoverview/SSR 回退链
 *   3) 报价新鲜度：出售路径 5 分钟 TTL；无市场价权威缓存 30 分钟（分层 TTL）
 *   4) 精确压价：买家价=最低卖-1分，二分求最小到手价（手续费跳档不多压）
 *   5) 勾选模式泛化 → 出售选中（允许堆叠，只要求可上架）
 *
 * A. 纯函数切片（vm 加载，不触网）：口径与边界
 * B. 接线守卫：端点形状、回退链、缓存分层、引擎护栏、对话框/勾选接线
 * C. 变异自检：故意注入违规，守卫必须翻红（防恒绿）
 *
 * 用法：node steam-market-enhancer/test/test-v3.8.0-sim-borrow.js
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
section('A. SIM 借鉴纯计算层');

const BEGIN = '// ===== v3.8.0 SIM 借鉴纯计算层开始 =====';
const END = '// ===== v3.8.0 SIM 借鉴纯计算层结束 =====';
const bi = SRC.indexOf(BEGIN), ei = SRC.indexOf(END);
assert(bi >= 0 && ei > bi, '纯计算层标记缺失');
const slice = SRC.slice(bi + BEGIN.length, ei);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(slice + '\nthis.__export = { SME_SELL_QUOTE_TTL, SME_NO_MARKET_TTL, smeQuoteFresh, smeIsFatalSellError, smeIsUnknownOutcomeError, smeSellConfirmation, smeUndercutReceived, smeParseOrderBookLite };', sandbox);
const { SME_SELL_QUOTE_TTL, SME_NO_MARKET_TTL, smeQuoteFresh, smeIsFatalSellError,
    smeIsUnknownOutcomeError, smeSellConfirmation, smeUndercutReceived, smeParseOrderBookLite } = sandbox.__export;

check('TTL 常量：出售报价 5 分钟 / 无市场价 30 分钟', () => {
    assert.strictEqual(SME_SELL_QUOTE_TTL, 5 * 60 * 1000);
    assert.strictEqual(SME_NO_MARKET_TTL, 30 * 60 * 1000);
});

check('新鲜度：TTL 内新鲜 / 过期不新鲜 / 边界恰到期不新鲜', () => {
    const now = 1000000;
    assert.strictEqual(smeQuoteFresh(now - 1000, now, 5000), true);
    assert.strictEqual(smeQuoteFresh(now - 6000, now, 5000), false);
    assert.strictEqual(smeQuoteFresh(now - 5000, now, 5000), false); // now-ts < ttl，恰到期=过期
});

check('新鲜度：ts 缺失/非法/来自未来一律不新鲜（宁可重抓）', () => {
    const now = 1000000;
    assert.strictEqual(smeQuoteFresh(undefined, now, 5000), false);
    assert.strictEqual(smeQuoteFresh(NaN, now, 5000), false);
    assert.strictEqual(smeQuoteFresh(0, now, 5000), false);
    assert.strictEqual(smeQuoteFresh(-5, now, 5000), false);
    assert.strictEqual(smeQuoteFresh(now + 1, now, 5000), false);
});

check('致命错误：会话失效中英标记全命中；普通错误不误伤', () => {
    assert.strictEqual(smeIsFatalSellError('The session mismatch error occurred'), true);
    assert.strictEqual(smeIsFatalSellError('Invalid session'), true);
    assert.strictEqual(smeIsFatalSellError('You are not logged in'), true);
    assert.strictEqual(smeIsFatalSellError('请先登录后再操作'), true);
    assert.strictEqual(smeIsFatalSellError('会话不匹配'), true);
    assert.strictEqual(smeIsFatalSellError('登录状态失效，请刷新页面后重试'), true);
    assert.strictEqual(smeIsFatalSellError('There was a problem listing your item'), false);
    assert.strictEqual(smeIsFatalSellError(''), false);
    assert.strictEqual(smeIsFatalSellError(null), false);
});

check('结果未知：仅 NetworkError/Timeout；限流/参数错误不算', () => {
    assert.strictEqual(smeIsUnknownOutcomeError({ code: 'NetworkError' }), true);
    assert.strictEqual(smeIsUnknownOutcomeError({ code: 'Timeout' }), true);
    assert.strictEqual(smeIsUnknownOutcomeError({ code: 'RateLimited' }), false);
    assert.strictEqual(smeIsUnknownOutcomeError({ code: 'BadRequest' }), false);
    assert.strictEqual(smeIsUnknownOutcomeError({ code: 'ServerError' }), false);
    assert.strictEqual(smeIsUnknownOutcomeError(null), false);
    assert.strictEqual(smeIsUnknownOutcomeError(new Error('x')), false);
});

check('待确认分类：手机/邮件/泛确认/无需确认', () => {
    assert.strictEqual(smeSellConfirmation({ needs_mobile_confirmation: true }), '手机');
    assert.strictEqual(smeSellConfirmation({ needs_email_confirmation: true }), '邮件');
    assert.strictEqual(smeSellConfirmation({ requires_confirmation: true }), 'Steam');
    assert.strictEqual(smeSellConfirmation({ success: true }), '');
    assert.strictEqual(smeSellConfirmation(null), '');
    // 手机优先于泛确认标记
    assert.strictEqual(smeSellConfirmation({ needs_mobile_confirmation: true, requires_confirmation: true }), '手机');
});

// SEE 2025-12 风格费率：买家价 = 到手 + max(1,⌊5%⌋) + max(1,⌊10%⌋)，单调不减、有跳档
const amountOf = r => r + Math.max(1, Math.floor(r * 0.05)) + Math.max(1, Math.floor(r * 0.10));

check('精确压价：跳档处不多压（115 分最低卖 → 到手 100 而非 99）', () => {
    // 旧算法「到手-1分」：99 → 买家 112，比目标 114 多压 2 分
    assert.strictEqual(amountOf(99), 112);
    assert.strictEqual(amountOf(100), 115);
    const r = smeUndercutReceived(115, 1, amountOf);
    assert.strictEqual(r, 100);
    assert(amountOf(r) >= 114, '结果买家价必须 ≥ 目标');
});

check('精确压价：无跳档时恰好压到目标（线性费 +15）', () => {
    const lin = r => r + 15;
    assert.strictEqual(smeUndercutReceived(200, 1, lin), 184); // 184+15=199
    assert.strictEqual(smeUndercutReceived(200, 0, lin), 185); // undercut=0 → 匹配
});

check('精确压价：目标低于最低可挂价 → null；入参非法 → null', () => {
    assert.strictEqual(smeUndercutReceived(3, 1, amountOf), null); // 目标 2 < amountOf(1)=3
    assert.strictEqual(smeUndercutReceived(0, 1, amountOf), null);
    assert.strictEqual(smeUndercutReceived(-5, 1, amountOf), null);
    assert.strictEqual(smeUndercutReceived(1.5, 1, amountOf), null);
    assert.strictEqual(smeUndercutReceived(100, 1, null), null);
});

check('精确压价：最小性抽样——result 可行且 result-1 不可行（300 档）', () => {
    for (let lowest = 4; lowest <= 3000; lowest += 10) {
        const r = smeUndercutReceived(lowest, 1, amountOf);
        assert.notStrictEqual(r, null, 'lowest=' + lowest + ' 应可行');
        assert(amountOf(r) >= lowest - 1, 'lowest=' + lowest + ' 买家价越界');
        if (r > 1) assert(amountOf(r - 1) < lowest - 1, 'lowest=' + lowest + ' result-1 仍可行=非最小');
    }
});

check('orderbook 解析：嵌套 data.data + 字符串整数（SIM 主形状）', () => {
    const p = smeParseOrderBookLite({ success: true, data: { success: true, data: { amtMinSellOrder: '115', amtMaxBuyOrder: '100' } } });
    assert.strictEqual(p.lowest, 115);
    assert.strictEqual(p.buy, 100);
    assert.strictEqual(p.noMarket, false);
});

check('orderbook 解析：扁平 data + 数字整数 + 旧键名回退', () => {
    const p1 = smeParseOrderBookLite({ success: true, data: { amtMinSellOrder: 230, amtMaxBuyOrder: 0 } });
    assert.strictEqual(p1.lowest, 230);
    assert.strictEqual(p1.buy, 0);
    const p2 = smeParseOrderBookLite({ success: true, data: { lowest_sell_order: 300, highest_buy_order: '250' } });
    assert.strictEqual(p2.lowest, 300);
    assert.strictEqual(p2.buy, 250);
});

check('orderbook 解析：最低卖=0 → 权威无市场价；买单缺失归 0', () => {
    const p = smeParseOrderBookLite({ success: true, data: { amtMinSellOrder: '0' } });
    assert.strictEqual(p.noMarket, true);
    assert.strictEqual(p.lowest, 0);
    const p2 = smeParseOrderBookLite({ success: true, data: { amtMinSellOrder: '100' } });
    assert.strictEqual(p2.buy, 0);
    assert.strictEqual(p2.noMarket, false);
});

check('orderbook 解析：软失败/畸形一律 null（绝不冒充无市场价）', () => {
    assert.strictEqual(smeParseOrderBookLite(null), null);
    assert.strictEqual(smeParseOrderBookLite({ success: false }), null); // 限流软失败也长这样
    assert.strictEqual(smeParseOrderBookLite({ success: true, data: { success: false, data: { amtMinSellOrder: '0' } } }), null);
    assert.strictEqual(smeParseOrderBookLite({ success: true, data: { amtMinSellOrder: 'abc' } }), null);
    assert.strictEqual(smeParseOrderBookLite({ success: true, data: { amtMinSellOrder: '1.5' } }), null);
    assert.strictEqual(smeParseOrderBookLite({ success: true, data: {} }), null);
    assert.strictEqual(smeParseOrderBookLite({ success: true }), null);
});

// ============================================================
// B. 接线守卫（守卫都是 src 的函数，供变异自检复用）
// ============================================================
section('B. 接线守卫');

/** 取函数体（从声明起的粗略切片，够守卫用；v3.9.0 逐行改价 UI 变长后可指定更大窗口） */
function fnBody(src, name, len) {
    const i = src.indexOf('async function ' + name) >= 0 ? src.indexOf('async function ' + name) : src.indexOf('function ' + name);
    if (i < 0) return '';
    return src.slice(i, i + (len || 6000));
}

const guards = {
    'lite 端点：q=Load + qp=[appid,name] + bookkeep 逃生 + 解析单源': src => {
        const b = fnBody(src, 'fetchInvOrderBookLite');
        return b.includes('/market/orderbook/?q=Load&qp=')
            && b.includes('JSON.stringify([Number(appid), hashName])')
            && b.includes('bookkeep: false')
            && b.includes('smeParseOrderBookLite(d)')
            && b.includes('channel.run(');
    },
    '盘口：lite 优先 + priceoverview/SSR 回退链保留': src => {
        const b = fnBody(src, 'fetchInventoryOrderBook');
        const lite = b.indexOf('fetchInvOrderBookLite(appid, hashName, urgent, maxAgeMs)');
        const ssr = b.indexOf('fetchOrderBookByPage(appid, hashName)');
        return lite >= 0 && ssr > lite
            && b.includes('fetchInvPriceOverview(appid, hashName, urgent, maxAgeMs)');
    },
    '缓存：分层 TTL（nm 30min/有价 maxAgeMs‖24h）+ noMarket/buy 持久化': src => {
        const g = fnBody(src, 'invPriceStoreGet');
        const p = fnBody(src, 'invPriceStorePut');
        return g.includes('it.nm ? SME_NO_MARKET_TTL : (maxAgeMs || INV_PRICE_STORE_TTL)')
            && g.includes('smeQuoteFresh(it.ts, Date.now(), ttl)')
            && p.includes('if (noMarket) it.nm = 1;')
            && p.includes('if (buy > 0) it.b = buy;');
    },
    'priceoverview：success 无价=权威无市场价缓存；软失败不缓存': src => {
        const b = fnBody(src, 'fetchInvPriceOverview');
        const gate = b.indexOf('if (po && po.success) {');
        const put = b.indexOf("invPriceStorePut(key, 0, '—', true);");
        return b.includes('maxAgeMs')
            && b.includes('smeQuoteFresh(cached.ts, Date.now(), maxAgeMs)')
            && gate >= 0 && put > gate;
    },
    '新鲜度：出售路径 6 处调用全部带 SME_SELL_QUOTE_TTL': src => {
        const n = (src.match(/, true, SME_SELL_QUOTE_TTL\)/g) || []).length;
        return n >= 6;
    },
    '引擎：致命熔断 + 结果未知不重发（先于限流重试判定）+ 待确认单列 + 3 次重试': src => {
        const b = fnBody(src, 'batchSell');
        const fatal = b.indexOf('smeIsFatalSellError(e.message)');
        const unknown = b.indexOf('smeIsUnknownOutcomeError(e)');
        const retry = b.indexOf('isRetryMessage(e.message) && attempt < 3');
        return fatal >= 0 && unknown > fatal && retry > unknown
            && b.includes('attempt <= 3')
            && b.includes('smeSellConfirmation(res)')
            && b.includes('pending++')
            && (b.match(/invBatchAbort = true;/g) || []).length >= 3; // 致命+未知+连续失败熔断
    },
    '停止：工具栏停止按钮 + 200ms 可中断睡眠 + 停止按钮永不禁用': src => {
        const sleepB = fnBody(src, 'smeBatchSleep');
        const disB = fnBody(src, 'setBatchButtonsDisabled');
        return src.includes('sme-inv-stop-btn sme-danger')
            && src.includes('onclick: () => { invBatchAbort = true; }')
            && sleepB.includes('!invBatchAbort')
            && sleepB.includes('Math.min(200, end - Date.now())')
            && disB.includes('.sme-inv-btn:not(.sme-inv-stop-btn)')
            && disB.includes('stopBtn.disabled = false');
    },
    '护栏：最低到手价输入 → batchSell 第 5 参 → 低于底线跳过': src => {
        const b = fnBody(src, 'batchSell');
        const d = fnBody(src, 'showBatchSellDialog', 16000); // v3.10.0：试卖/全量共用 submitBatchSell，调用点后移
        return b.includes('minReceivedCents > 0 && price < minReceivedCents')
            && b.includes('skipped++')
            && d.includes('minRecvInput')
            && d.includes('batchSell(runItems, runLabel, mode, customPriceCents, minReceivedCents, overrides)'); // v3.10.0：试卖 3 张/全量共用
    },
    '精确压价：三处出售定价全走 smeUndercutReceived，旧「到手-1分」根除': src => {
        const b = fnBody(src, 'computeBatchPrice');
        return b.includes('smeUndercutReceived(lowestSellCents, 1, priceIncludingFees)')
            && (src.match(/smeUndercutReceived\(lowestSellCents, 1, priceIncludingFees\)/g) || []).length >= 3
            && !src.includes('priceBeforeFees(lowestSellCents) - 1');
    },
    '出售选中：按钮/入口/重建对话框/确认后退出勾选 + trade 限制保留': src => {
        const t = fnBody(src, 'smeToggleInvSel');
        const o = fnBody(src, 'openSellSelectedDialog');
        return src.includes("id: 'sme_sell_sel_btn'")
            && src.includes('function onSellSelectedClick')
            && src.includes("smeEnterSelMode('sell')")
            && t.includes("invSelPurpose === 'sell'")
            && t.includes('isInvMarketable(full)')
            && t.includes('it.stackable') // trade 路径的堆叠拒绝不许连坐删
            && o.includes('getRgItemFromElement(el)')
            && o.includes("showBatchSellDialog(items, '出售选中物品', () => smeExitSelMode(true))")
            && src.includes("k === 'disabled' || k === 'checked'")
            && src.includes('else el.removeAttribute(k);');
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

mustFlip('变异1：删掉结果未知分支 → 引擎护栏守卫翻红',
    s => s.replace('} else if (smeIsUnknownOutcomeError(e)) {', '} else if (false) {'),
    '引擎：致命熔断 + 结果未知不重发（先于限流重试判定）+ 待确认单列 + 3 次重试');

mustFlip('变异2：致命错误只记失败不熔断 → 引擎护栏守卫翻红',
    s => s.replace("abortReason = '登录状态失效，整批中止，请刷新页面重新登录';\n                        invBatchAbort = true;",
        "abortReason = '登录状态失效';"),
    '引擎：致命熔断 + 结果未知不重发（先于限流重试判定）+ 待确认单列 + 3 次重试');

mustFlip('变异3：批量压价退回旧「到手-1分」→ 精确压价守卫翻红',
    s => s.replace('const r = smeUndercutReceived(lowestSellCents, 1, priceIncludingFees);',
        'const r = Math.max(priceBeforeFees(lowestSellCents) - 1, 1);'),
    '精确压价：三处出售定价全走 smeUndercutReceived，旧「到手-1分」根除');

mustFlip('变异4：缓存退回单一 24h TTL → 分层 TTL 守卫翻红',
    s => s.replace('const ttl = it.nm ? SME_NO_MARKET_TTL : (maxAgeMs || INV_PRICE_STORE_TTL);',
        'const ttl = INV_PRICE_STORE_TTL;'),
    '缓存：分层 TTL（nm 30min/有价 maxAgeMs‖24h）+ noMarket/buy 持久化');

mustFlip('变异5：停止按钮也被批量禁用 → 停止守卫翻红',
    s => s.replace("invToolbarEl.querySelectorAll('.sme-inv-btn:not(.sme-inv-stop-btn)')",
        "invToolbarEl.querySelectorAll('.sme-inv-btn')"),
    '停止：工具栏停止按钮 + 200ms 可中断睡眠 + 停止按钮永不禁用');

mustFlip('变异6：删掉最低到手价拦截 → 护栏守卫翻红',
    s => s.replace('if (minReceivedCents > 0 && price < minReceivedCents) {', 'if (false) {'),
    '护栏：最低到手价输入 → batchSell 第 5 参 → 低于底线跳过');

mustFlip('变异7：lite 端点绕过限流通道记账逃生 → 端点形状守卫翻红',
    s => s.replace('const d = await doFetch(url, { bookkeep: false });\n                    const parsed = smeParseOrderBookLite(d);',
        'const d = await doFetch(url);\n                    const parsed = smeParseOrderBookLite(d);'),
    'lite 端点：q=Load + qp=[appid,name] + bookkeep 逃生 + 解析单源');

mustFlip('变异8：出售勾选放行不可上架物品 → 出售选中守卫翻红',
    s => s.replace('if (!full || !isInvMarketable(full) || !full.market_hash_name) {', 'if (false) {'),
    '出售选中：按钮/入口/重建对话框/确认后退出勾选 + trade 限制保留');

mustFlip('变异9：出售路径摘掉新鲜度门槛 → 新鲜度守卫翻红',
    s => s.split(', true, SME_SELL_QUOTE_TTL)').join(', true)'),
    '新鲜度：出售路径 6 处调用全部带 SME_SELL_QUOTE_TTL');

mustFlip('变异10：盘口回退链删掉 SSR 兜底 → 回退链守卫翻红',
    s => s.replace('fetchOrderBookByPage(appid, hashName).catch(() => null),', 'Promise.resolve(null),'),
    '盘口：lite 优先 + priceoverview/SSR 回退链保留');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);