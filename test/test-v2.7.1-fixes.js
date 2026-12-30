'use strict';
/**
 * v2.7.1 审核修复回归 —— 纯逻辑补强 + **真接线守卫**
 *
 * 起因（2026-11-18 审核）：v2.7.0 的 5 条「接线守卫」全是全文子串匹配，
 * 实测 5 处变异能全部骗过（挪进注释 / 下拉脱钩 / 辅助函数提交 / 删 429 清空…），
 * 也就是「假阳性 = 防护等于关闭」。本文件改用**函数体切片**（按大括号配对截取
 * 真实函数体）做断言，并把审核发现的缺陷逐条钉死。
 *
 * 覆盖的修复点：
 *   ① 窗口判定边界（<= 与 < 的差异，v2.7.0 无任何边界断言）
 *   ② 429 冷却「只挡不删」（不再清空全局记账）
 *   ③ 记账口径：doFetch 默认记账，逃生口只下沉到真正在通道内的调用点
 *   ④ 跨标签设置同步：按设置键逐个注册（不再监听假前缀 'sme_'）
 *   ⑤ 握手 caps：反映真实开关状态 + caps 名对齐规格（cnBook）
 *   ⑥ 锚定：LOWEST 优先用 Steam 权威 lowest_sell_order
 *   ⑦ SSA：onCnAnchor 只提示不提交（含辅助函数/事件派发黑名单）
 *   ⑧ 进度文案：平台 / 剩余秒数 / 退避项数 三字段分列
 *
 * 运行：node --test test/test-v2.7.1-fixes.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

// ---------------------------------------------------------------------------
// 纯计算层：从主脚本真实源码切出求值（杜绝「测试副本 vs 线上副本」分叉）
// ---------------------------------------------------------------------------
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

const PURE = extractBetween(SRC,
    '// ===== v2.7.0 纯计算层开始',
    '// ===== v2.7.0 纯计算层结束');
const sandbox = { Math, Number, String, Array, Object, JSON, Date, Set };
vm.createContext(sandbox);
vm.runInContext(PURE, sandbox, { filename: 'v271-pure.js' });
const P = sandbox;

/**
 * 去掉注释后再做代码形态断言。
 * ★ 否则「把违规写进注释」就能骗过守卫（这次审核里实测过：
 *   旧守卫 5 处变异全绿，其中一处就是把调用挪进注释）。
 *   行注释正则避开 `://`（URL 里的 // 不能当注释起点）。
 */
function stripComments(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 从 startIndex 起按大括号配对截取代码块 */
function balancedBlock(src, startIndex) {
    let i = src.indexOf('{', startIndex);
    assert.ok(i > 0, '代码块起始括号未找到');
    let depth = 0;
    for (let j = i; j < src.length; j++) {
        const ch = src[j];
        if (ch === '{') depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0) return src.slice(startIndex, j + 1);
        }
    }
    assert.fail('代码块括号未闭合');
}

/**
 * 按大括号配对截取真实函数体（已去注释）。
 * ★ 这比「全文子串匹配」强的关键：断言只能在该函数**体内**成立，
 *   注释里写同样字符串骗不过（注释已在切片前剥离）。
 */
function functionBody(name) {
    const re = new RegExp('^([ \\t]*)(?:async[ \\t]+)?function[ \\t]+' + name + '[ \\t]*\\(', 'm');
    const m = re.exec(SRC);
    assert.ok(m, '主脚本缺少函数: ' + name);
    return stripComments(balancedBlock(SRC, m.index));
}

/** 截取类方法体（如 SmeRateChannel.acquire） */
function methodBody(declRe) {
    const m = declRe.exec(SRC);
    assert.ok(m, '主脚本缺少方法: ' + declRe);
    return stripComments(balancedBlock(SRC, m.index));
}

// ===========================================================================
// ① 窗口判定边界（v2.7.0 缺此断言 → `<=` 改 `<` 守卫全绿）
// ===========================================================================
test('smeGlobalWindowDecision: 恰好在窗口边缘仍占配额（<= 而非 <）', () => {
    // ts=[1000], window=62000 → 边缘 now = 1000+62000 = 63000
    const edge = P.smeGlobalWindowDecision([1000], 63000, 62000, 1);
    assert.equal(edge.allow, false, '窗口边缘应仍占配额（now-t === windowMs）');
    assert.equal(edge.reason, 'window');
    const out = P.smeGlobalWindowDecision([1000], 63001, 62000, 1);
    assert.equal(out.allow, true, '滑出窗口后应放行');
});

test('smeGlobalWindowDecision: 429 冷却只挡不删（冷却期一律拒绝）', () => {
    const r = P.smeGlobalWindowDecision([], 1000, 62000, 100, 5000);
    assert.equal(r.allow, false);
    assert.equal(r.reason, 'cooldown');
    assert.equal(r.waitMs, 4000);
    // 冷却结束 → 放行（记账没被清空，窗口判定继续生效）
    const after = P.smeGlobalWindowDecision([], 6000, 62000, 100, 5000);
    assert.equal(after.allow, true);
});

test('smeGlobalWindowDecision: 冷却优先于窗口（先看冷却再看配额）', () => {
    const r = P.smeGlobalWindowDecision([1000], 2000, 62000, 100, 9000);
    assert.equal(r.reason, 'cooldown');
});

test('smeGlobalWindowDecision: 无冷却参数时行为与 v2.7.0 一致', () => {
    assert.equal(P.smeGlobalWindowDecision([1000, 2000], 5000, 62000, 100).allow, true);
    assert.equal(P.smeGlobalWindowDecision([1000, 2000], 30000, 62000, 2).allow, false);
});

// ===========================================================================
// ② 跨标签设置同步的 key 生成
// ===========================================================================
test('smeValueListenerKeys: 按设置项逐个生成精确 GM key', () => {
    const keys = P.smeValueListenerKeys({ theme: 'dark', fxqBadge: true });
    assert.deepEqual(Array.from(keys), ['sme_theme', 'sme_fxqBadge']);
    assert.deepEqual(Array.from(P.smeValueListenerKeys({})), []);
    assert.deepEqual(Array.from(P.smeValueListenerKeys(null)), []);
});

// ===========================================================================
// ③ 锚定候选价（LOWEST 必须优先用 Steam 权威 lowest_sell_order）
// ===========================================================================
test('smeAnchorCandidates: lowestSell 优先并与档位去重', () => {
    const list = P.smeAnchorCandidates({ lowestSell: 90, sell: [{ cents: 100 }, { cents: 90 }] });
    assert.equal(list.length, 2);
    assert.equal(list[0].cents, 90);
    assert.equal(list[0].src, 'lowestSell');
});

test('smeAnchorCandidates: 无 lowestSell 时用清洗后的档位', () => {
    const list = P.smeAnchorCandidates({ sell: [{ cents: 100 }, { cents: 200 }] });
    assert.deepEqual(Array.from(list).map(x => x.cents), [100, 200]);
});

test('smeAnchorCandidates: 脏值一律排除（unknown ≠ 0）', () => {
    const list = P.smeAnchorCandidates({ lowestSell: 0, sell: [{ cents: 0 }, { cents: -1 }, { cents: 1.5 }, null] });
    assert.equal(list.length, 0);
});

test('smeAnchorStrategy + smeAnchorCandidates: LOWEST 取权威最低价而非清洗后首档', () => {
    // 清洗丢弃了首档 → sell[0].cents 高于真实最低卖单价
    const cands = P.smeAnchorCandidates({ lowestSell: 90, sell: [{ cents: 100 }] });
    assert.equal(P.smeAnchorStrategy(cands, 'LOWEST'), 90);
});

// ===========================================================================
// ④ 进度文案（三字段分列）
// ===========================================================================
test('smeProgressText: 平台 / 剩余秒数 / 退避项数 分列显示', () => {
    const s = P.smeProgressText({ items: 3, total: 10, platform: 'Steam+BUFF+悠悠', wait: 7, backoff: 2 });
    assert.equal(s, '3/10 · Steam+BUFF+悠悠 · 等待 7s · 退避 2 项');
});

test('smeProgressText: 无退避时不追加退避段', () => {
    const s = P.smeProgressText({ items: 3, total: 10, platform: 'BUFF', wait: 0, backoff: 0 });
    assert.equal(s, '3/10 · BUFF');
});

// ===========================================================================
// ⑤ 握手 caps（命名对齐规格 + 只列启用项）
// ===========================================================================
test('smeBuildHandshakeCaps: caps 名为 cnBook（规格文档口径）', () => {
    assert.equal(P.smeBuildHandshakeCaps({ cnBook: true, compareTab: true, fx: true, ratio: true }),
        'cnBook,compareTab,fx,ratio');
});

// ===========================================================================
// ===== 真接线守卫（函数体切片） =====
// ===========================================================================

test('接线① smeRequest 函数体内接全局闸门（挪进注释骗不过）', () => {
    const body = functionBody('smeRequest');
    assert.match(body, /if \(smeBookkeepDecision\(opt\)\) await smeGlobalAcquire\(\);/,
        'smeRequest 函数体内必须有全局闸门调用');
    // 闸门必须早于超时计时器创建（等待窗口不消耗请求超时预算）
    const gateAt = body.indexOf('await smeGlobalAcquire()');
    const timerAt = body.indexOf('setTimeout');
    assert.ok(gateAt >= 0 && timerAt >= 0 && gateAt < timerAt, '闸门必须早于 setTimeout');
});

test('接线② doFetch 默认记账（不得写死 bookkeep:false）', () => {
    const body = functionBody('doFetch');
    assert.ok(!/bookkeep:\s*false/.test(body),
        'doFetch 不得写死 bookkeep:false —— 通道外调用方会被整体放过全局闸门');
    assert.match(body, /smeRequest\(url, Object\.assign\(\{ expect: 'json' \}, opt \|\| \{\}\)\)/);
});

test('接线③ 记账口径：通道内显式逃生 / 通道外默认记账', () => {
    // 通道内（通道已记账 → 显式逃生，防双重记账）
    for (const fn of ['fetchOnePage', 'fetchInvPriceOverview']) {
        const body = functionBody(fn);
        assert.match(body, /doFetch\(url, \{ bookkeep: false \}\)/, fn + ' 应显式逃生');
    }
    // fetchItemPrice 现在在通道内（smeChMarketOverview）→ 同样显式逃生
    const fp = functionBody('fetchItemPrice');
    assert.match(fp, /smeChMarketOverview\.run\(/, '多件出售取价必须走限流通道');
    assert.match(fp, /doFetch\(url, \{ bookkeep: false \}\)/);
    // 通道外（getGooValue）→ 必须走默认记账
    const goo = functionBody('getGooValue');
    assert.ok(!/bookkeep:\s*false/.test(goo), 'getGooValue 不在通道内，必须默认记账');
    assert.match(goo, /await doFetch\(url\);/);
});

test('接线④ GM 层请求也占全局窗口名额（ratioFetchSteamAnchor / 国区 listing 抓取）', () => {
    const anchor = functionBody('ratioFetchSteamAnchor');
    assert.match(anchor, /await smeGlobalAcquire\(\);/,
        '走 GM 层的 Steam 请求必须显式占全局窗口名额');
    const cnBook = functionBody('fetchCnOrderBook');
    assert.match(cnBook, /await smeGlobalAcquire\(\);/,
        '国区盘口的 GM 层 listing 抓取必须占全局窗口名额');
});

test('接线⑤ 跨标签同步：按设置键逐个注册，不再监听假前缀', () => {
    const body = functionBody('smeSetupValueSync');
    assert.match(body, /smeValueListenerKeys\(settings\._defaults\)/,
        '必须按 settings._defaults 生成精确 key 列表');
    assert.ok(!/GM_addValueChangeListener\(\s*'sme_'/.test(body),
        '不得监听 \'sme_\' 假前缀（GM 监听是精确 key，永不触发）');
    assert.match(body, /GM_addValueChangeListener\(gmKey,/);
    // 卸载时成对移除（此前 GM_removeValueChangeListener 是死 grant）
    const teardown = functionBody('smeTeardownValueSync');
    assert.match(teardown, /GM_removeValueChangeListener\(id\)/);
    assert.match(SRC, /addEventListener\('pagehide', smeTeardownValueSync/);
});

test('接线⑥ 握手 caps 反映真实开关（不得硬编码 true）', () => {
    const handshake = functionBody('smeSetupDatasetHandshake');
    assert.match(handshake, /smeBuildHandshakeCaps\(smeActiveCaps\(\)\)/);
    const caps = functionBody('smeActiveCaps');
    assert.match(caps, /settings\.get\('cnOrderBook'\)/);
    assert.match(caps, /settings\.get\('crossPlatformQuote'\)/);
    assert.match(caps, /settings\.get\('fxqBadge'\)/);
    assert.ok(!/:\s*true,\s*\}/.test(caps), '能力开关不得硬编码 true');
});

test('接线⑦ 事件总线统一信封 {ok:...}（与兄弟脚本 sbc:* 一致）', () => {
    const bus = functionBody('smeSetupEventBus');
    assert.match(bus, /'sme:ping'/);
    assert.match(bus, /'sme:request-inventory'/);
    assert.match(bus, /'sme:request-orderbook'/);
    assert.match(bus, /\{ ok: true,/);
    assert.match(bus, /\{ ok: false,/);
});

test('接线⑧ onCnAnchor：用权威候选价 + 策略真的传进去 + SSA 不提交', () => {
    const body = functionBody('onCnAnchor');
    assert.match(body, /smeAnchorCandidates\(book\)/, '锚定必须走权威候选价');
    assert.match(body, /smeAnchorStrategy\(candidates, strategy \|\| 'LOWEST'\)/);
    assert.match(body, /仅建议，请手动改价/);
    // SSA：函数体内不得出现任何提交/点击/事件派发
    assert.ok(!/\.submit\(|\.click\(|dispatchEvent\(|onClick\s*:/.test(body),
        'onCnAnchor 不得自动提交改价');
});

test('接线⑨ 策略下拉真的把 strategySel.value 传给 onCnAnchor', () => {
    // 切片 anchorBtn 定义块（含 onClick）
    const at = SRC.indexOf("class: 'sme-cn-book-anchor'");
    assert.ok(at > 0, '未找到锚定按钮定义');
    const block = SRC.slice(at, at + 700);
    assert.match(block, /onClick: \(\) => onCnAnchor\(book, strategySel\.value\)/,
        '策略下拉脱钩（不传 strategySel.value）必须被抓到');
});

test('接线⑩ 进度文案：平台 / 剩余秒数 / 退避项数 三字段都传了', () => {
    const call = /smeProgressText\(\{[^}]*\}/.exec(SRC);
    assert.ok(call, '未找到 smeProgressText 调用点');
    const obj = call[0];
    assert.match(obj, /items: done/);
    assert.match(obj, /total: totalN/);
    assert.match(obj, /platform:/);
    assert.match(obj, /wait: remainSec/);
    assert.match(obj, /backoff:/);
});

test('接线⑪ 429 分支不得清空全局记账（只挡不删）', () => {
    const body = functionBody('smeRequest');
    assert.ok(!/smeGlobalTs\.length\s*=\s*0/.test(body),
        '429 不得清空全局记账（清空会让限流后的窗口更宽松）');
    assert.match(body, /smeGlobalCoolUntil\s*=\s*Math\.max\(/);
});

test('接线⑫ 全局闸门冷却态生效（acquire 传 coolUntil）', () => {
    const acq = functionBody('smeGlobalAcquire');
    assert.match(acq, /smeGlobalWindowDecision\(smeGlobalTs, now, SME_GLOBAL_WINDOW, SME_GLOBAL_MAX, smeGlobalCoolUntil\)/);
    const ch = methodBody(/^([ \t]*)async acquire\(cancel\)/m);
    assert.match(ch, /smeGlobalWindowDecision\(smeGlobalTs, now, SME_GLOBAL_WINDOW, SME_GLOBAL_MAX, smeGlobalCoolUntil\)/);
});
