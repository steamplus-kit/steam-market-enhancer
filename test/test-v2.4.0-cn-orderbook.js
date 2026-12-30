/**
 * v2.4.0 国区参考价纯计算层测试
 *
 * 覆盖三块纯计算：
 *   ① smeParseCnyAmount —— 人民币金额严格解析（¥/￥、千分位、≤2 位小数、拒绝畸形）
 *   ② smeParseCnyOrderTable —— 国区盘口档位解析（真实 P0 夹具 + 畸形项跳过 + 上限）
 *   ③ smeCnyTargetToReceive —— 目标 CNY 价反推本币收款价（二分收敛 / 上限 / 无解）
 *
 * 零外部依赖：node test/test-v2.4.0-cn-orderbook.js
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
vm.runInContext(PURE_LAYER, sandbox, { filename: 'v240-pure.js' });

const { smeParseCnyAmount, smeParseCnyOrderTable, smeCnyTargetToReceive } = sandbox;

// ============================================================
// ① smeParseCnyAmount
// ============================================================
test('CNY 解析：带符号/千分位/1-2 位小数', () => {
    assert.equal(smeParseCnyAmount('¥ 207.02'), 20702);
    assert.equal(smeParseCnyAmount('￥1,234.5'), 123450);
    assert.equal(smeParseCnyAmount('207'), 20700);
    assert.equal(smeParseCnyAmount('  ¥12,345.67  '), 1234567);
});

test('CNY 解析：拒绝畸形输入（unknown≠null 边界）', () => {
    for (const bad of ['', '  ', 'abc', '¥', '-5', '1.234', '¥ -3.00', null, undefined, '1e3', '¥1,23.00']) {
        assert.equal(smeParseCnyAmount(bad), null, '应拒绝: ' + JSON.stringify(bad));
    }
});

// ============================================================
// ② smeParseCnyOrderTable（P0 真实夹具）
// ============================================================
const P0_SELL = [
    { price: '¥ 207.02', quantity: '1' },
    { price: '¥ 207.13', quantity: '2' },
    { price: '¥ 207.98', quantity: '1' },
    { price: '¥ 209.94', quantity: '1' },
    { price: '¥ 210.00', quantity: '1' },
];
const P0_BUY = [
    { price: '¥ 205.51', quantity: '1' },
    { price: '¥ 205.44', quantity: '2' },
    { price: '¥ 204.86', quantity: '4' },
    { price: '¥ 204.76', quantity: '1' },
    { price: '¥ 202.26', quantity: '5' },
];

test('P0 真实国区盘口：五档金额/数量解析正确', () => {
    const sell = smeParseCnyOrderTable(P0_SELL, 10);
    assert.equal(sell.length, 5);
    assert.deepEqual(Array.from(sell, o => o.cents), [20702, 20713, 20798, 20994, 21000]);
    assert.deepEqual(Array.from(sell, o => o.qty), [1, 2, 1, 1, 1]);
    const buy = smeParseCnyOrderTable(P0_BUY, 10);
    assert.deepEqual(Array.from(buy, o => o.cents), [20551, 20544, 20486, 20476, 20226]);
});

test('盘口解析：畸形项跳过、数量 0 跳过、limit 生效', () => {
    const dirty = [
        { price: '¥ 1.00', quantity: '3' },
        { price: 'bad', quantity: '1' },
        { price: '¥ 2.00', quantity: '0' },
        { price: '￥3,000.00', quantity: '1,200' },
        { price: '¥ 4.00', quantity: '2' },
    ];
    const all = smeParseCnyOrderTable(dirty, 10);
    assert.equal(all.length, 3);
    assert.deepEqual(Array.from(all, o => o.cents), [100, 300000, 400]);
    assert.equal(all[1].qty, 1200, '千分位数量应解析为 1200');
    assert.equal(smeParseCnyOrderTable(dirty, 2).length, 2, 'limit 应截断');
});

test('盘口解析：非数组安全返回', () => {
    assert.equal(smeParseCnyOrderTable(null, 5).length, 0);
    assert.equal(smeParseCnyOrderTable(undefined, 5).length, 0);
});

// ============================================================
// ③ smeCnyTargetToReceive（目标价反推）
// ============================================================
// 费用模型：buyer = receive + max(round(5%),1) + max(round(10%),1)
const fee = (r) => Math.max(Math.round(r * 0.05), 1) + Math.max(Math.round(r * 0.10), 1);
const getTotal = (r) => r + fee(r);

test('反推：正常场景收敛到最大可行收款价', () => {
    // 1 本币 = 0.07 CNY（约印度卢比量级），目标 207.02 元 → 预算 ≈ 2957 本币分
    const r = smeCnyTargetToReceive({
        targetCnyCents: 20702,
        cnyPerWallet: 0.07,
        minReceive: 1,
        maxTotal: 0,
        getTotal,
        buffer: 0,
    });
    assert.ok(r != null && r > 0);
    // 反推结果满足：getTotal(r) <= 预算，且 r+1 不满足
    const budget = Math.floor(20702 / 0.07);
    assert.ok(getTotal(r) <= budget, '到手价对应总支付不应超预算');
    assert.ok(getTotal(r + 1) > budget, '再加 1 分应超预算（证明是最大值）');
});

test('反推：3‰ 汇率缓冲使预算更保守', () => {
    const a = { targetCnyCents: 20702, cnyPerWallet: 0.07, minReceive: 1, maxTotal: 0, getTotal, buffer: 0 };
    const b = Object.assign({}, a, { buffer: 0.003 });
    const noBuf = smeCnyTargetToReceive(a);
    const withBuf = smeCnyTargetToReceive(b);
    assert.ok(withBuf <= noBuf, '带缓冲的收款价不应更高');
});

test('反推：超上限 / 低于最低价 / 非法参数 返回 null', () => {
    const base = { targetCnyCents: 20702, cnyPerWallet: 0.07, minReceive: 1, maxTotal: 0, getTotal };
    assert.equal(smeCnyTargetToReceive(Object.assign({}, base, { maxTotal: 1 })), null, '预算超上限应 null');
    assert.equal(smeCnyTargetToReceive(Object.assign({}, base, { targetCnyCents: 1, minReceive: 99999 })), null, '低于最低价应 null');
    assert.equal(smeCnyTargetToReceive(Object.assign({}, base, { cnyPerWallet: 0 })), null, '汇率为 0 应 null');
    assert.equal(smeCnyTargetToReceive(Object.assign({}, base, { targetCnyCents: 0 })), null, '目标价 0 应 null');
    assert.equal(smeCnyTargetToReceive(null), null, '空参数应 null');
});

test('反推：getTotal 单调即可，含最低费跳变仍收敛', () => {
    // 极低预算下费用跳变为固定 1+1=2 分
    const r = smeCnyTargetToReceive({
        targetCnyCents: 5,
        cnyPerWallet: 1,   // 1 本币 = 1 CNY
        minReceive: 1,
        maxTotal: 0,
        getTotal,
        buffer: 0,
    });
    // 预算 5 分：r=3 → 3+1+1=5 ✓；r=4 → 4+1+1=6 ✗
    assert.equal(r, 3);
});
