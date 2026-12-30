/**
 * test-v3.10.0-card-sell.js — v3.10.0 卡牌卖卡服务增强守卫
 *
 * 参考 steam-card-seller v12（集换式卡牌按最高求购价出售）的护栏口径：
 *   1) 「出售所有卡牌」默认按最高求购价（instant 即时成交）
 *   2) 对话框「试卖 3 张」：只卖前 3 件验证价格与登录态
 *   3) 卡牌上架间隔 2600ms + 0–1600ms 随机抖动（其它物品保持 1000–1500ms）
 *   4) 连续失败 3 次自动熔断整批（成功清零，跳过不计失败）
 *
 * A. 纯函数切片（vm 加载，不触网）
 * B. 接线守卫
 * C. 变异自检：故意注入违规，守卫必须翻红（防恒绿）
 *
 * 用法：node steam-market-enhancer/test/test-v3.10.0-card-sell.js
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

function fnBody(src, name, len) {
    const i = src.indexOf('async function ' + name) >= 0 ? src.indexOf('async function ' + name) : src.indexOf('function ' + name);
    if (i < 0) return '';
    return src.slice(i, i + (len || 6000));
}

// ============================================================
// A. 纯函数切片
// ============================================================
section('A. v3.10.0 卖卡服务纯计算层');

const BEGIN = '// ===== v3.10.0 卖卡服务纯计算层开始 =====';
const END = '// ===== v3.10.0 卖卡服务纯计算层结束 =====';
function loadPure(sliceSrc) {
    const bi = sliceSrc.indexOf(BEGIN), ei = sliceSrc.indexOf(END);
    assert(bi >= 0 && ei > bi, '纯计算层标记缺失');
    const slice = sliceSrc.slice(bi + BEGIN.length, ei);
    const sandbox = { Number, String, Math };
    vm.createContext(sandbox);
    vm.runInContext(slice + '\nthis.__export = { SME_CARD_SELL_DELAY_MIN, SME_CARD_SELL_DELAY_JITTER, SME_SELL_MAX_FAIL_STREAK, SME_TRIAL_COUNT, smeSellDelayMs, smeShouldAbortSell };', sandbox);
    return sandbox.__export;
}
const P = loadPure(SRC);

check('常量：卡牌延迟 2600 / 抖动 1600 / 连续失败 3 / 试卖 3', () => {
    assert.strictEqual(P.SME_CARD_SELL_DELAY_MIN, 2600);
    assert.strictEqual(P.SME_CARD_SELL_DELAY_JITTER, 1600);
    assert.strictEqual(P.SME_SELL_MAX_FAIL_STREAK, 3);
    assert.strictEqual(P.SME_TRIAL_COUNT, 3);
});

check('卡牌延迟：2600ms + 0–1600ms 抖动（上限 4200）', () => {
    assert.strictEqual(P.smeSellDelayMs(true, 0), 2600);
    assert.strictEqual(P.smeSellDelayMs(true, 0.999999), 4200);
    assert.strictEqual(P.smeSellDelayMs(true, 0.5), 2600 + Math.floor(0.5 * 1601));
    assert.strictEqual(P.smeSellDelayMs(true, -1), 2600, '负随机数按 0');
    assert.strictEqual(P.smeSellDelayMs(true, NaN), 2600, 'NaN 按 0');
    assert.strictEqual(P.smeSellDelayMs(true, 2), 4200, '越界夹到上限');
});

check('非卡牌延迟：沿用 1000–1500ms（可注入自定义区间）', () => {
    assert.strictEqual(P.smeSellDelayMs(false, 0), 1000);
    assert.strictEqual(P.smeSellDelayMs(false, 0.999999), 1500);
    assert.strictEqual(P.smeSellDelayMs(false, 0.5, 1000, 1500), 1250);
    assert.strictEqual(P.smeSellDelayMs(false, 0, 200, 400), 200);
    assert.strictEqual(P.smeSellDelayMs(false, 0.999999, 200, 400), 400);
});

check('连续失败熔断：达 3 次才停，成功清零由引擎负责', () => {
    assert.strictEqual(P.smeShouldAbortSell(0), false);
    assert.strictEqual(P.smeShouldAbortSell(2), false);
    assert.strictEqual(P.smeShouldAbortSell(3), true);
    assert.strictEqual(P.smeShouldAbortSell(4), true);
    assert.strictEqual(P.smeShouldAbortSell(1, 2), false);
    assert.strictEqual(P.smeShouldAbortSell(2, 2), true);
});

// ============================================================
// B. 接线守卫
// ============================================================
section('B. 接线守卫');

const guards = {
    version: src => /^\/\/ @version\s+3\.10\.4$/m.test(src) && src.includes("const VERSION = '3.10.4';"),
    cardsDefaultInstant: src => fnBody(src, 'onBatchSellCards').includes(
        "showBatchSellDialog(items, '出售所有卡牌', null, { defaultMode: 'instant' })"),
    dialogDefaultMode: src => {
        const b = fnBody(src, 'showBatchSellDialog', 18000);
        return b.includes('opts = opts || {};')
            && b.includes("const defaultMode = opts.defaultMode && modeOptions.some(o => o.v === opts.defaultMode) ? opts.defaultMode : 'match';")
            && b.includes('modeSelect.value = defaultMode;');
    },
    trialButton: src => {
        const b = fnBody(src, 'showBatchSellDialog', 18000);
        return b.includes('sme-dialog-trial') && b.includes('SME_TRIAL_COUNT')
            && b.includes('submitBatchSell(true)') && b.includes('items.slice(0, SME_TRIAL_COUNT)')
            && b.includes('if (!trial && typeof onConfirm === \'function\')');
    },
    dialogSubmit: src => fnBody(src, 'showBatchSellDialog', 18000).includes(
        'batchSell(runItems, runLabel, mode, customPriceCents, minReceivedCents, overrides)'),
    failStreak: src => {
        const b = fnBody(src, 'batchSell', 8000);
        return b.includes('let failStreak = 0;')
            && b.includes('failStreak = 0;')
            && b.includes('failStreak++;')
            && b.includes('smeShouldAbortSell(failStreak)')
            && b.includes('连续失败 ')
            && b.includes('skipped += items.length - i - 1;');
    },
    cardDelay: src => {
        const b = fnBody(src, 'batchSell', 8000);
        return b.includes('smeSellDelayMs(isTradingCard(data), Math.random(), SELL_DELAY_MIN, SELL_DELAY_MAX)')
            && !b.includes('randInt(SELL_DELAY_MIN, SELL_DELAY_MAX)');
    },
    otherCallsUnchanged: src => fnBody(src, 'onBatchSellAll').includes("showBatchSellDialog(items, '出售所有物品')")
        && fnBody(src, 'onBatchSellDuplicates').includes("showBatchSellDialog(items, '出售重复物品')")
        && fnBody(src, 'onBatchSellCrates').includes("showBatchSellDialog(items, '出售所有箱子')"),
};

const guardNames = {
    version: '版本号 @version / const VERSION 同步 3.10.4',
    cardsDefaultInstant: '「出售所有卡牌」默认 instant（最高求购价）',
    dialogDefaultMode: '对话框支持 defaultMode 且校验合法值',
    trialButton: '「试卖 3 张」按钮接线（只卖前 3 件，不触发 onConfirm）',
    dialogSubmit: '试卖/全量共用 batchSell 调用',
    failStreak: '连续失败 3 次熔断整批',
    cardDelay: '卡牌走 2.6–4.2 秒延迟（其它物品保持原延迟）',
    otherCallsUnchanged: '其它批量出售入口默认模式不变',
};
for (const k of Object.keys(guards)) {
    check('接线：' + guardNames[k], () => assert(guards[k](SRC), k + ' 失配'));
}

// ============================================================
// C. 变异自检（守卫必须能翻红）
// ============================================================
section('C. 变异自检');

function mustFlip(name, mutate, guardKey) {
    check('变异：' + name, () => {
        const mutated = mutate(SRC);
        assert.notStrictEqual(mutated, SRC, '变异锚点未命中');
        assert(guards[guardKey](SRC), '原样本守卫本应通过');
        assert(!guards[guardKey](mutated), '注入违规后守卫仍绿（恒绿守卫）');
    });
}

mustFlip('卡牌入口退回默认 match',
    s => s.replace("showBatchSellDialog(items, '出售所有卡牌', null, { defaultMode: 'instant' })",
        "showBatchSellDialog(items, '出售所有卡牌')"),
    'cardsDefaultInstant');
mustFlip('对话框忽略 defaultMode',
    s => s.replace('modeSelect.value = defaultMode;', "modeSelect.value = 'match';"),
    'dialogDefaultMode');
mustFlip('试卖按钮改成全量提交',
    s => s.replace('submitBatchSell(true)', 'submitBatchSell(false)'),
    'trialButton');
mustFlip('删掉连续失败熔断判定',
    s => s.replace('if (smeShouldAbortSell(failStreak)) {', 'if (false) {'),
    'failStreak');
mustFlip('卡牌延迟退回统一 1–1.5 秒',
    s => s.replace('await smeBatchSleep(smeSellDelayMs(isTradingCard(data), Math.random(), SELL_DELAY_MIN, SELL_DELAY_MAX));',
        'await smeBatchSleep(randInt(SELL_DELAY_MIN, SELL_DELAY_MAX));'),
    'cardDelay');
mustFlip('试卖成功也触发勾选退出回调',
    s => s.replace("if (!trial && typeof onConfirm === 'function')", "if (typeof onConfirm === 'function')"),
    'trialButton');
mustFlip('版本号漂移',
    s => s.replace("const VERSION = '3.10.4';", "const VERSION = '3.9.0';"),
    'version');

check('变异：延迟纯函数恒 2600 → 边界断言翻红', () => {
    const mutated = SRC.replace('if (isCard) return SME_CARD_SELL_DELAY_MIN + Math.floor(u * (SME_CARD_SELL_DELAY_JITTER + 1));',
        'if (isCard) return SME_CARD_SELL_DELAY_MIN;');
    assert.notStrictEqual(mutated, SRC, '变异锚点未命中');
    const bad = loadPure(mutated);
    assert.strictEqual(bad.smeSellDelayMs(true, 0.999999), 2600);
    assert.notStrictEqual(P.smeSellDelayMs(true, 0.999999), 2600);
});

// ============================================================
console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
if (failed > 0) process.exit(1);
