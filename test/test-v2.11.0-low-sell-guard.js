'use strict';
/**
 * v2.11.0 防低卖保护守卫 —— 纯函数行为 + 参考源 + 接线 + 变异验证
 *
 * 借鉴 SIH (Steam Inventory Helper) instant-sell protection 默认策略：
 *   到手价低于最低挂单/最近成交价 30% 以上 → high；15% 以上 → warn；
 *   最近成交参考超过 7 天 → 只 warn，不拿过期价当硬锚；无参考/售价未知 → none。
 * 本脚本只提示不拦截（SSA），故纯函数返回等级而非拒绝下单。
 *
 * 零外部依赖，直接 `node test/test-v2.11.0-low-sell-guard.js`。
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
function assert(cond, msg) {
    if (!cond) throw new Error(msg || '断言失败');
}

const PURE_START = '// ===== v2.11.0 防低卖保护纯计算层开始 =====';
const PURE_END = '// ===== v2.11.0 防低卖保护纯计算层结束 =====';

function extractPure() {
    const a = SRC.indexOf(PURE_START);
    const b = SRC.indexOf(PURE_END, a);
    assert(a !== -1 && b > a, 'v2.11.0 纯计算层标记缺失');
    return SRC.slice(a, b);
}

// 参考源函数依赖 calcWindowMedianCents（定义在文件后半），测试里直接切真源码进来
function extractMedianHelper() {
    const i = SRC.indexOf('function calcWindowMedianCents(');
    assert(i !== -1, 'calcWindowMedianCents 缺失');
    const start = SRC.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < SRC.length; j++) {
        if (SRC[j] === '{') depth++;
        else if (SRC[j] === '}') {
            depth--;
            if (depth === 0) return SRC.slice(i, j + 1);
        }
    }
    throw new Error('calcWindowMedianCents 大括号未闭合');
}

function makeSandbox() {
    const sandbox = { Date, Math, isFinite, Array, String, Number };
    vm.createContext(sandbox);
    vm.runInContext(extractMedianHelper() + '\n' + extractPure()
        + '\n;globalThis.__guard = smeLowSellGuard; globalThis.__ref = smeLowSellReference;', sandbox);
    return sandbox;
}

const sandbox = makeSandbox();
const guard = sandbox.__guard;
const ref = sandbox.__ref;

// ============================================================
// 行为测试（真源码 vm 执行）
// ============================================================
check('行为1：售价未知 / 参考价未知 → none（unknown ≠ 0）', () => {
    assert(guard(null).level === 'none', '空输入应 none');
    assert(guard({ sellCents: 0, referenceCents: 1000 }).level === 'none', '0 售价应 none');
    assert(guard({ sellCents: 500, referenceCents: 0 }).level === 'none', '0 参考应 none');
    assert(guard({ sellCents: -1, referenceCents: 1000 }).level === 'none', '负售价应 none');
    assert(guard({ sellCents: NaN, referenceCents: 1000 }).level === 'none', 'NaN 应 none');
});

check('行为2：跌 ≥30% → high；恰好 30% 也算 high（边界钉死）', () => {
    assert(guard({ sellCents: 700, referenceCents: 1000 }).level === 'high', '70% 应 high');
    assert(guard({ sellCents: 600, referenceCents: 1000 }).level === 'high', '60% 应 high');
    // drop=(ref-sell)/ref：sell=710 → 29%，sell=700 → 30%（边界）
    assert(guard({ sellCents: 710, referenceCents: 1000 }).level === 'warn', '29% 应 warn');
    assert(guard({ sellCents: 700, referenceCents: 1000 }).level === 'high', '30% 边界应 high');
});

check('行为3：跌 15%~30% → warn；<15% → none', () => {
    assert(guard({ sellCents: 850, referenceCents: 1000 }).level === 'warn', '15% 边界应 warn');
    assert(guard({ sellCents: 849, referenceCents: 1000 }).level === 'warn', '15.1% 应 warn');
    assert(guard({ sellCents: 900, referenceCents: 1000 }).level === 'none', '10% 应 none');
    assert(guard({ sellCents: 1000, referenceCents: 1000 }).level === 'none', '平价应 none');
    assert(guard({ sellCents: 1200, referenceCents: 1000 }).level === 'none', '高于参考不应触发低卖');
});

check('行为4：自定义 pct 生效，非法 pct 回落 30', () => {
    assert(guard({ sellCents: 750, referenceCents: 1000, pct: 20 }).level === 'high', 'pct=20 时 25% 跌幅应 high');
    assert(guard({ sellCents: 750, referenceCents: 1000, pct: 0 }).level === 'warn', 'pct=0 非法应回落 30 → warn');
    assert(guard({ sellCents: 750, referenceCents: 1000, pct: NaN }).level === 'warn', 'pct=NaN 应回落 30');
});

check('行为5：最近成交参考过期（>staleDays）→ warn，不拿过期价当硬锚', () => {
    const g = guard({ sellCents: 500, referenceCents: 1000, referenceSource: 'sale', lastSaleAgeDays: 8 });
    assert(g.level === 'warn' && /超过 7 天/.test(g.reason), '过期应 warn 且说明有效期');
    const ok = guard({ sellCents: 500, referenceCents: 1000, referenceSource: 'sale', lastSaleAgeDays: 6 });
    assert(ok.level === 'high', '有效期内应正常判 high');
    const custom = guard({ sellCents: 500, referenceCents: 1000, referenceSource: 'sale', lastSaleAgeDays: 14, staleDays: 30 });
    assert(custom.level === 'high', '自定义 staleDays=30 时 14 天应判 high');
});

check('行为6：在售参考（listing）不受 staleDays 影响', () => {
    const g = guard({ sellCents: 500, referenceCents: 1000, referenceSource: 'listing', lastSaleAgeDays: 999 });
    assert(g.level === 'high', 'listing 参考不应判过期');
});

check('行为7：dropPct 只读正值，reason 可解释', () => {
    const g = guard({ sellCents: 500, referenceCents: 1000 });
    assert(Math.abs(g.dropPct - 0.5) < 1e-9, 'dropPct 应为 0.5，实际 ' + g.dropPct);
    assert(/低于市场参考 50%/.test(g.reason), 'reason 应含跌幅与阈值');
    const up = guard({ sellCents: 1200, referenceCents: 1000 });
    assert(up.dropPct === 0, '涨价时 dropPct 应为 0');
});

// 参考源组装（依赖 Date.now；vm 沙箱注入真实 Date）
check('参考源：最低挂单优先；无挂单才退到历史中位价；都无则 null', () => {
    const listing = ref(1234, { prices: [{ t: Date.now() - 1000, medianCents: 900 }] }, 30);
    assert(listing && listing.referenceCents === 1234 && listing.referenceSource === 'listing', '在售价应优先');
    const sale = ref(0, { prices: [{ t: Date.now() - 1000, medianCents: 900 }] }, 30);
    assert(sale && sale.referenceCents === 900 && sale.referenceSource === 'sale', '无挂单应退历史中位价');
    assert(sale.lastSaleAgeDays >= 0 && sale.lastSaleAgeDays < 1, '成交年龄应 <1 天');
    assert(ref(0, null, 30) === null, '都无应 null');
    assert(ref(0, { prices: [] }, 30) === null, '空历史应 null');
    assert(ref(0, { prices: [{ t: Date.now(), p: 9 }] }, 30).referenceCents === 900, '旧格式 p（元）应转分');
});

// ============================================================
// 接线守卫（函数体切片，不用全文子串）
// ============================================================
function sliceFunction(name) {
    const i = SRC.indexOf('function ' + name + '(');
    assert(i !== -1, '找不到函数 ' + name);
    // 大括号配对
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

check('接线守卫：快速出售 updateWarning 调 smeLowSellGuard + 参考源 + 设置项', () => {
    const body = sliceFunction('updateWarning');
    assert(body.includes('smeLowSellGuard('), '必须调用纯函数');
    assert(body.includes('smeLowSellReference('), '必须经参考源组装');
    assert(body.includes("settings.get('lowSellGuard')"), '必须受开关控制');
    assert(body.includes('settings.get(\'lowSellGuardPct\')') && body.includes('settings.get(\'lowSellGuardStaleDays\')'),
        '必须传阈值与有效期设置');
    assert(body.includes('仅提示，是否出售由你决定'), '必须声明不拦截');
    assert(!/fetchPriceHistory\(/.test(body), '不得为低卖提示发新请求');
});

check('接线守卫：出售多件 updateState 同样接低卖提示', () => {
    // updateState 是内部函数，直接取 showMultiSellDialog 函数体切片
    const body = sliceFunction('showMultiSellDialog');
    assert(body.includes('smeLowSellGuard('), '多件出售必须调用纯函数');
    assert(body.includes("settings.get('lowSellGuard')"), '多件出售必须受开关控制');
});

check('接线守卫：设置默认值齐全 + 设置面板有开关与阈值输入', () => {
    assert(SRC.includes('lowSellGuard: true'), '缺 lowSellGuard 默认值');
    assert(SRC.includes('lowSellGuardPct: 30'), '缺 lowSellGuardPct 默认值');
    assert(SRC.includes('lowSellGuardStaleDays: 7'), '缺 lowSellGuardStaleDays 默认值');
    assert(SRC.includes('sme-setting-low-sell-guard-pct'), '缺阈值输入框');
    assert(SRC.includes('sme-setting-low-sell-guard-stale-days'), '缺有效期输入框');
});

check('SSA 守卫：代码不自动确认/发送交易、不自动改价', () => {
    const pure = extractPure();
    assert(!/ConfirmTradeOffer|ToggleReady|AcceptTradeOffer/.test(pure), '纯计算层不得出现自动确认');
    const body = sliceFunction('updateWarning');
    assert(!/sellItem\(|batchSell\(|doQuickSell\(|postData/.test(body), '警告函数不得下单');
});

check('版本守卫：@version 与 const VERSION 一致且 ≥2.11.0', () => {
    const m = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    assert(m, '@version 缺失');
    const v = /const VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(SRC);
    assert(v, 'const VERSION 缺失');
    assert(m.slice(1).join('.') === v.slice(1).join('.'), '@version 与 VERSION 不一致');
    const [maj, min, pat] = m.slice(1).map(Number);
    assert(maj > 2 || (maj === 2 && (min > 11 || (min === 11 && pat >= 0))),
        '@version 应 ≥ 2.11.0（当前 ' + m[0] + '）');
});

// ============================================================
// 变异验证：阈值/参考口径改坏必须翻红
// ============================================================
check('变异验证：high 阈值 30% 改成 50% 必须翻红', () => {
    const mutated = extractPure().replace('drop >= pct / 100', 'drop >= pct / 50');
    assert(mutated !== extractPure(), '变异注入失败');
    const sb = {};
    vm.createContext(sb);
    // 变异只注入纯函数（无 calcWindowMedianCents 依赖）
    sb.calcWindowMedianCents = () => 0;
    vm.runInContext(mutated + '\n;globalThis.__g = smeLowSellGuard; globalThis.__r = smeLowSellReference;', sb);
    const g = sb.__g({ sellCents: 600, referenceCents: 1000 }); // 40% 跌幅：原版 high，阈值翻倍后应降到 warn
    assert(g.level !== 'high', '变异版 40% 应低于 high（原版 high）——变异必须能区分');
    assert(guard({ sellCents: 600, referenceCents: 1000 }).level === 'high', '原版 40% 必须 high');
});

check('变异验证：过期参考判定改成不检查必须翻红', () => {
    const mutated = extractPure().replace("input.referenceSource === 'sale'", 'false');
    assert(mutated !== extractPure(), '变异注入失败');
    const sb = {};
    vm.createContext(sb);
    sb.calcWindowMedianCents = () => 0;
    vm.runInContext(mutated + '\n;globalThis.__g = smeLowSellGuard; globalThis.__r = smeLowSellReference;', sb);
    const g = sb.__g({ sellCents: 500, referenceCents: 1000, referenceSource: 'sale', lastSaleAgeDays: 30 });
    assert(g.level === 'high', '变异版过期参考应误判 high');
    assert(guard({ sellCents: 500, referenceCents: 1000, referenceSource: 'sale', lastSaleAgeDays: 30 }).level === 'warn',
        '原版过期参考必须 warn');
});

console.log('─'.repeat(50));
if (failures) {
    console.error('测试失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('全部通过');
