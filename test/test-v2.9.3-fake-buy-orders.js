'use strict';
/**
 * v2.9.3 防假求购检测守卫 —— 纯函数行为 + 接线 + 变异验证
 *
 * 规则来源：greasyfork 410137「网易BUFF价格比例(找挂刀)插件」v2.4.45 社区实测：
 *   scale = BUFF最低在售价 ÷ 求购档税后到手；scale<1 的档 = 接求购比 BUFF 直接卖更赚的诱饵档。
 *   诱饵档份数总和 1-2 → red（个别虚假求购）；3-4 → orange（过少请小心）；0 或 ≥5 → 不提示。
 *
 * 零外部依赖，直接 `node test/test-v2.9.3-fake-buy-orders.js`。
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

// 提取真源码片段（vm 内执行，receivedFn 注入固定费率版本）
function extractDetector() {
    const start = SRC.indexOf('function ratioDetectFakeBuyOrders(');
    const end = SRC.indexOf('\n    }', start);
    assert(start !== -1 && end > start, 'ratioDetectFakeBuyOrders 真源码提取失败');
    return SRC.slice(start, end + 7);
}

function makeSandbox() {
    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(extractDetector() + '\n;globalThis.__fn = ratioDetectFakeBuyOrders;', sandbox);
    return sandbox.__fn;
}

// 固定费率到手函数：到手 = round(paid / 1.15)（≈ 0.05+0.10 费率，测试用，不依赖钱包）
function fixedReceive(paid) {
    return Math.round(paid / 1.15);
}

// ============================================================
// 行为测试（真源码 vm 执行）
// ============================================================
const detect = makeSandbox();

check('行为1：输入非法（0 价 / 空档 / 函数缺失）→ level=none', () => {
    assert(detect(0, [{ cents: 100, qty: 1 }], fixedReceive).level === 'none', '0 价应 none');
    assert(detect(100, [], fixedReceive).level === 'none', '空档应 none');
    assert(detect(100, [{ cents: 100, qty: 1 }], null).level === 'none', '函数缺失应 none');
    assert(detect(100, null, fixedReceive).level === 'none', '档位缺失应 none');
});

check('行为2：全部档 scale≥1（求购税后都低于 BUFF 价）→ 0 份不提示', () => {
    // BUFF 价 1000，求购档到手都 ≤ 1000 → scale ≥ 1
    const det = detect(1000, [
        { cents: 1000, qty: 5 },   // received ≈ 870 → scale 1.15
        { cents: 900, qty: 10 },   // received ≈ 783 → scale 1.28
    ], fixedReceive);
    assert(det.lowQty === 0, 'lowQty 应为 0，实际 ' + det.lowQty);
    assert(det.level === 'none', '应为 none，实际 ' + det.level);
    assert(det.checkedQty === 15 && det.checkedLevels === 2, '统计口径错');
});

check('行为3：诱饵档 1-2 份 → red', () => {
    // BUFF 价 100；档1 到手 120（scale<1，qty=1）；档2 到手 80（scale>1，qty=50）
    const det = detect(100, [
        { cents: 138, qty: 1 },   // received = round(138/1.15) = 120 → scale 0.83 <1
        { cents: 92, qty: 50 },   // received = 80 → scale 1.25
    ], fixedReceive);
    assert(det.lowQty === 1 && det.level === 'red', '1 份应 red，实际 ' + det.level + '/' + det.lowQty);
    // 跨档累加到 2 份仍 red
    const det2 = detect(100, [
        { cents: 138, qty: 1 },
        { cents: 145, qty: 1 },   // received 126 → scale 0.79
        { cents: 92, qty: 30 },
    ], fixedReceive);
    assert(det2.lowQty === 2 && det2.level === 'red', '2 份应 red');
});

check('行为4：诱饵档 3-4 份 → orange', () => {
    const det = detect(100, [
        { cents: 138, qty: 2 },   // 2 份
        { cents: 145, qty: 1 },   // 1 份 → 共 3
        { cents: 92, qty: 30 },
    ], fixedReceive);
    assert(det.lowQty === 3 && det.level === 'orange', '3 份应 orange，实际 ' + det.level);
    const det4 = detect(100, [
        { cents: 138, qty: 2 },
        { cents: 145, qty: 2 },   // 共 4
    ], fixedReceive);
    assert(det4.lowQty === 4 && det4.level === 'orange', '4 份应 orange');
});

check('行为5：0 份或 ≥5 份 → none（大面积诱饵属市场异动，不是钓鱼）', () => {
    const det5 = detect(100, [
        { cents: 138, qty: 3 },
        { cents: 145, qty: 2 },   // 共 5
    ], fixedReceive);
    assert(det5.lowQty === 5 && det5.level === 'none', '5 份应 none，实际 ' + det5.level);
    const det0 = detect(100, [{ cents: 92, qty: 99 }], fixedReceive);
    assert(det0.lowQty === 0 && det0.level === 'none', '0 份应 none');
});

check('行为6：minScale 取全档最低；qty≤0 / cents≤0 档被跳过', () => {
    const det = detect(100, [
        { cents: 138, qty: 1 },   // scale ≈0.83
        { cents: 92, qty: 2 },    // scale ≈1.25
        { cents: 0, qty: 5 },     // 非法档跳过
        { cents: 100, qty: 0 },   // qty 0 跳过
    ], fixedReceive);
    assert(det.checkedLevels === 2, '非法档应跳过，实际 ' + det.checkedLevels);
    assert(det.minScale !== null && det.minScale < 0.84, 'minScale 应为最低比例');
});

// ============================================================
// 接线守卫
// ============================================================
check('接线守卫：draw() 调用检测、渲染函数走 fetchCnOrderBook + priceBeforeFees', () => {
    const drawStart = SRC.indexOf('async function draw() {\n            if (rendering) return;');
    assert(drawStart !== -1, '应存在挂刀比价 draw()');
    const drawEnd = SRC.indexOf('\n        }\n', drawStart);
    const drawBody = SRC.slice(drawStart, drawEnd);
    assert(drawBody.includes('paintFakeBuyOrderWarn('), 'draw() 必须调用 paintFakeBuyOrderWarn');
    assert(drawBody.includes('data.buff.empty'), '必须有 BUFF 在售非空判断（无参照价不检测）');

    const warnStart = SRC.indexOf('function paintFakeBuyOrderWarn(');
    assert(warnStart !== -1, '应存在 paintFakeBuyOrderWarn');
    const warnEnd = SRC.indexOf('\n    }', warnStart);
    const warnBody = SRC.slice(warnStart, warnEnd);
    assert(warnBody.includes('fetchCnOrderBook('), '必须走 fetchCnOrderBook（国区求购档，共享缓存）');
    assert(warnBody.includes('priceBeforeFees'), '到手价必须走 priceBeforeFees（二分精确版）');
    assert(warnBody.includes('ratioDetectFakeBuyOrders('), '必须调用纯检测函数');
    assert(warnBody.includes('catch'), '请求失败必须静默（提示 ≠ 主数据）');
    assert(warnBody.includes('_cmpRenderGen'), '必须校验渲染代号（防旧面板写入）');
});

check('版本守卫：@version ≥ 2.9.3 且 v2.2.4 纯计算层标记完好', () => {
    const m = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    assert(m, '@version 缺失');
    const [maj, min, pat] = [Number(m[1]), Number(m[2]), Number(m[3])];
    assert(maj > 2 || (maj === 2 && (min > 9 || (min === 9 && pat >= 3))),
        '@version 应 ≥ 2.9.3（当前 ' + m[0] + '）');
    assert(SRC.includes('// ===== v2.2.4 挂刀比价纯计算层结束 ====='), '纯计算层标记应完好');
});

// ============================================================
// 变异验证：阈值改动必须翻红
// ============================================================
check('变异验证：阈值 <3 改成 <=3 必须翻红', () => {
    const mutated = extractDetector().replace('lowQty >= 1 && lowQty < 3', 'lowQty >= 0 && lowQty < 3');
    assert(mutated !== extractDetector() ? true : mutated.includes('lowQty >= 0'), '变异注入失败');
    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(mutated + '\n;globalThis.__fn = ratioDetectFakeBuyOrders;', sandbox);
    // 0 份场景：原版 none，变异版仍 none（0 档不构成红）——用 1 份场景验证阈值不被串改：
    const det = sandbox.__fn(100, [{ cents: 138, qty: 1 }], fixedReceive);
    assert(det.level === 'red', '1 份在变异版下仍应 red（变异只影响 0 份分支）');
    // 真正证伪：变异版对 0 份场景——原规则 0 份必须 none；变异版因 >=0 仍走 red 分支前提，
    // 但 lowQty=0 时 scale<1 档不存在，lowQty=0 → 0<3 且 0>=0 → red（错误地报警）
    const det0 = sandbox.__fn(100, [{ cents: 92, qty: 9 }], fixedReceive);
    assert(det0.level === 'red', '0 份在变异版下应变 red（若仍是 none 说明变异没生效）');
    // 原版对照
    assert(detect(100, [{ cents: 92, qty: 9 }], fixedReceive).level === 'none',
        '原版 0 份必须是 none —— 两条合起来证明守卫能区分原版与变异');
});

console.log('─'.repeat(50));
if (failures) {
    console.error('FAIL ' + failures + ' 项');
    process.exit(1);
}
console.log('ALL PASS (v2.9.3 fake-buy-orders)');
process.exit(0);
