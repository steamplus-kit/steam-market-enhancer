/**
 * v2.5.0 国区溢价率纯计算层测试
 *
 * 覆盖 smeCnPremiumPct：正常溢价/折价、缺锚点返回 null（绝不硬算）、非法输入。
 * 零外部依赖：node --test test/test-v2.5.0-cn-premium.js
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ===== v2.4.0 纯计算层开始',
    '// ===== v2.4.0 纯计算层结束'
);

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(PURE_LAYER, sandbox, { filename: 'v250-pure.js' });

const { smeCnPremiumPct } = sandbox;

test('溢价率：正常收敛（1 本币分 = 0.07 CNY 分，印度卢比量级）', () => {
    // 本币最低 295700 分 × 0.07 = 20699 CNY 分；国区 20702 → 溢价 ≈ +0.0145%
    const pct = smeCnPremiumPct(20702, 295700, 0.07);
    assert.ok(Math.abs(pct - (20702 / (295700 * 0.07) - 1)) < 1e-12);
});

test('溢价率：国区更贵为正、更便宜为负', () => {
    assert.ok(smeCnPremiumPct(25000, 20000, 1) > 0, '国区 250 > 本币 200（同币种汇率 1）应为正');
    assert.ok(smeCnPremiumPct(15000, 20000, 1) < 0, '国区 150 < 本币 200 应为负');
    assert.equal(smeCnPremiumPct(20000, 20000, 1), 0, '平价应为 0');
});

test('溢价率：缺锚点返回 null（fx-tool 教训：绝不硬算）', () => {
    assert.equal(smeCnPremiumPct(0, 20000, 1), null, '国区无在售应 null');
    assert.equal(smeCnPremiumPct(20000, 0, 1), null, '本币无在售应 null');
    assert.equal(smeCnPremiumPct(20000, -5, 1), null, '负价应 null');
    assert.equal(smeCnPremiumPct(20000, 20000, 0), null, '汇率为 0 应 null');
    assert.equal(smeCnPremiumPct(20000, 20000, -1), null, '负汇率应 null');
    assert.equal(smeCnPremiumPct(20000, 20000, Infinity), null, '无穷汇率应 null');
    assert.equal(smeCnPremiumPct(20000, 20000, NaN), null, 'NaN 汇率应 null');
    assert.equal(smeCnPremiumPct(20000, 20000, '0.07'), null, '字符串汇率应 null');
    assert.equal(smeCnPremiumPct(1.5, 20000, 1), null, '非整数分应 null');
    assert.equal(smeCnPremiumPct(null, 20000, 1), null, 'null 应 null');
    assert.equal(smeCnPremiumPct(20000, undefined, 1), null, 'undefined 应 null');
});
