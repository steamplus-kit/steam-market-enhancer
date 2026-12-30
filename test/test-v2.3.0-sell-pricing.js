/**
 * v2.3.0 出售定价纯计算层测试 —— 盘口档位严格校验 + 二分反推收款价
 *
 * 参考实现来源：Steam 市场改价脚本（compactLevels / findReceivePrice）。
 * P0 实测（2026-11-17）真实国区盘口数据作为回归夹具：
 *   sell: 207.02/207.13/207.98/209.94/210.00（严格递增，分：20702…21000）
 *   buy : 205.51/205.44/204.86/204.76/202.26（严格递减，分：20551…20226）
 *
 * 零外部依赖：node test/test-v2.3.0-sell-pricing.js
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

// 纯计算层：smeSanitizeOrderLevels + smeBinaryMaxFit
const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ===== v2.3.0 纯计算层开始',
    '// ===== v2.3.0 纯计算层结束'
);

// calcReceivedAmount（依赖 getWalletInfo/calcAmountToSend，测试里 stub 前两者）
const CALC_RECV = extractBetween(
    SCRIPT_SRC,
    'function calcReceivedAmount',
    'function priceBeforeFees'
);

// 与主脚本一致的 floor 取整逻辑不可用于 stub（依赖 wallet），这里用 round 模式
// （2025-12 变更后部分货币走 round）：费用 = max(round(5%),1) + max(round(10%),1)
const SANDBOX_STUBS = `
    function getWalletInfo() {
        return { wallet_publisher_fee_percent_default: 0.10 };
    }
    function calcAmountToSend(received, publisherFee) {
        if (publisherFee === undefined) publisherFee = 0.10;
        const nSteamFee = Math.max(Math.round(received * 0.05), 1);
        const nPublisherFee = publisherFee > 0 ? Math.max(Math.round(received * publisherFee), 1) : 0;
        return { steam_fee: nSteamFee, publisher_fee: nPublisherFee, fees: nSteamFee + nPublisherFee, amount: received + nSteamFee + nPublisherFee };
    }
`;

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(PURE_LAYER + '\n' + SANDBOX_STUBS + '\n' + CALC_RECV, sandbox, { filename: 'v230-pure.js' });

const { smeSanitizeOrderLevels, smeBinaryMaxFit, calcReceivedAmount } = sandbox;

// ============================================================
// P0 实测真实数据夹具
// ============================================================
const REAL_SELL = [20702, 20713, 20798, 20994, 21000].map((c, i) => ({ price: '¥ ' + (c / 100).toFixed(2), qty: [1, 2, 1, 1, 1][i], _cents: c }));
const REAL_BUY = [20551, 20544, 20486, 20476, 20226].map((c, i) => ({ price: '¥ ' + (c / 100).toFixed(2), qty: [1, 2, 4, 1, 5][i], _cents: c }));

// ============================================================
// smeBinaryMaxFit
// ============================================================
test('二分反推：单调费用下收敛到最大可行值', () => {
    // fits(x) = x + 2 <= paid
    assert.equal(smeBinaryMaxFit(100, (x) => x + 2 <= 100), 98);
    assert.equal(smeBinaryMaxFit(3, (x) => x + 2 <= 3), 1);
    assert.equal(smeBinaryMaxFit(2, (x) => x + 2 <= 2), 0);
    assert.equal(smeBinaryMaxFit(0, (x) => x + 2 <= 0), 0);
});

test('二分反推：含最低手续费跳变仍收敛（旧迭代逼近的风险场景）', () => {
    // fee(x) = max(round(x*0.15), 1) —— x 小于 7 分时跳变为 1 分固定费用
    const fee = (x) => Math.max(Math.round(x * 0.15), 1);
    // 手算：x=2 → 2+max(0.3→0,1)=3 ✓；x=3 → 3+1=4 ✗
    assert.equal(smeBinaryMaxFit(3, (x) => x + fee(x) <= 3), 2);
    // paid=1：x=0 → 0+1=1 ✓；x=1 → 1+1=2 ✗
    assert.equal(smeBinaryMaxFit(1, (x) => x + fee(x) <= 1), 0);
});

test('二分反推：fits 恒真时返回 hardMax（上限钳制）', () => {
    assert.equal(smeBinaryMaxFit(5000, () => true), 5000);
    assert.equal(smeBinaryMaxFit(5000, () => false), 0);
});

// ============================================================
// calcReceivedAmount（round 费用 stub）
// ============================================================
test('calcReceivedAmount：与手算期望一致（5%+10% 各 min 1 分）', () => {
    // x=87: 87+round(4.35)=4+round(8.7)=9 → 100 ✓；x=88 → 101 ✗
    const r = calcReceivedAmount(100);
    assert.equal(r.received, 87);
    assert.equal(r.amount, 100);
});

test('calcReceivedAmount：paid=0 时 received=0（旧迭代版会得到负数）', () => {
    const r = calcReceivedAmount(0);
    assert.equal(r.received, 0);
});

test('calcReceivedAmount：低价位受最低手续费钳制（paid=3）', () => {
    // x=1: 1+1+1=3 ✓；x=2: 2+1+1=4 ✗（round(0.1)=0→min1, round(0.2)=0→min1）
    const r = calcReceivedAmount(3);
    assert.equal(r.received, 1);
    assert.equal(r.amount, 3);
});

// ============================================================
// smeSanitizeOrderLevels
// ============================================================
test('P0 实测真实国区盘口：卖盘严格递增全档通过', () => {
    const { orders, dropped } = smeSanitizeOrderLevels(REAL_SELL, 'sell');
    assert.equal(dropped, 0);
    assert.equal(orders.length, 5);
});

test('P0 实测真实国区盘口：买盘严格递减全档通过', () => {
    const { orders, dropped } = smeSanitizeOrderLevels(REAL_BUY, 'buy');
    assert.equal(dropped, 0);
    assert.equal(orders.length, 5);
});

test('脏档位：乱序丢弃并计数（降级不 throw）', () => {
    const dirty = [
        { _cents: 100, qty: 1 },
        { _cents: 90, qty: 2 },   // 卖盘出现更低价 → 违规丢弃
        { _cents: 110, qty: 1 },
        { _cents: 105, qty: 1 },  // 再次乱序 → 丢弃
    ];
    const { orders, dropped } = smeSanitizeOrderLevels(dirty, 'sell');
    assert.equal(dropped, 2);
    // vm 跨 realm 数组原型不同，deepStrictEqual 会误报 —— 先转本 realm
    assert.deepEqual(Array.from(orders, o => o._cents), [100, 110]);
});

test('脏档位：同价档按严格单调丢弃', () => {
    const dup = [{ _cents: 100, qty: 1 }, { _cents: 100, qty: 3 }, { _cents: 120, qty: 1 }];
    const { orders, dropped } = smeSanitizeOrderLevels(dup, 'sell');
    assert.equal(dropped, 1);
    assert.equal(orders.length, 2);
});

test('脏档位：非安全整数 / 非正数 / 非正数量 丢弃', () => {
    const bad = [
        { _cents: Number.MAX_SAFE_INTEGER + 1, qty: 1 }, // unsafe int
        { _cents: 0, qty: 1 },                            // 非正价格
        { _cents: 100, qty: 0 },                          // 非正数量
        { _cents: NaN, qty: 1 },                          // NaN
        { _cents: 100, qty: 2 },                          // 唯一有效
    ];
    const { orders, dropped } = smeSanitizeOrderLevels(bad, 'sell');
    assert.equal(dropped, 4);
    assert.equal(orders.length, 1);
});

test('兼容 SSR levels 形态 {cents, qty} 与 buy 侧单调方向', () => {
    const levels = [{ cents: 300, qty: 1 }, { cents: 250, qty: 2 }, { cents: 260, qty: 1 }];
    const { orders, dropped } = smeSanitizeOrderLevels(levels, 'buy');
    assert.equal(dropped, 1);
    assert.deepEqual(Array.from(orders, o => o.cents), [300, 250]);
});

test('非法输入：非数组/空数组安全返回', () => {
    for (const bad of [null, undefined, []]) {
        const r = smeSanitizeOrderLevels(bad, 'sell');
        assert.equal(r.dropped, 0);
        assert.equal(r.orders.length, 0);
    }
});
