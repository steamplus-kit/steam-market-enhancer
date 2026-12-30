'use strict';
/**
 * fxq.lib.js 单元测试（node:test，零依赖）
 * 运行：node --test shared/test/fxq.test.js
 *
 * 口径（全部来自 fxq.lib.js 库头与 2026-11-06 一线实测）：
 *   ① 价格量化误差 = ±0.005/price（两位小数）或 ±0.5/price（整数币种）；
 *      $76 档 ±0.01%，$0.12 档 ±4.2% —— 低精度不许显示得像精确值。
 *   ② Steam 腿优先 median（抗错价挂单），BUFF 腿优先 avg3（前三档均价）。
 *   ③ Steam 实测汇率 = 双币种比值，且 lowest/median 两个读数必须自洽（≤0.05%）。
 *   ④ unknown≠0 —— 缺任何一腿都返回 null，不拿 0 充数。
 */

const test = require('node:test');
const assert = require('node:assert');
const Fxq = require('../fxq.lib.js');

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), `期望 ${b}，实际 ${a}`);

// 2026-11-06 实测样本：Operation Bravo Case，USD $76.01/$75.51，CNY ¥510.83/¥507.42
const LIVE_USD = { lowest: 76.01, median: 75.51 };
const LIVE_CNY = { lowest: 510.83, median: 507.42 };
const LIVE_ANCHOR = { name: 'Operation Bravo Case' };

test('parseMoney：按币种小数位解析 Steam 本地化价格串', () => {
    near(Fxq.parseMoney('$76.01', 'USD'), 76.01);
    near(Fxq.parseMoney('¥ 510.83', 'CNY'), 510.83);
    near(Fxq.parseMoney('67,79€', 'EUR'), 67.79);          // 欧式逗号小数
    assert.equal(Fxq.parseMoney('¥ 12,054', 'JPY'), 12054);  // 整数币种：千分位是分隔符
    assert.equal(Fxq.parseMoney('₩ 102,360', 'KRW'), 102360);
    near(Fxq.parseMoney('0,11€', 'EUR'), 0.11);
    near(Fxq.parseMoney('$0.12', 'USD'), 0.12);
    near(Fxq.parseMoney('-$1.50', 'USD'), -1.5);
});

test('parseMoney：千分位不踩 1000× 坑（1,234.56 必须是 1234.56）', () => {
    near(Fxq.parseMoney('1,234.56', 'USD'), 1234.56);
    near(Fxq.parseMoney('1.234,56', 'USD'), 1234.56);       // 欧式混合
    // 反例：用 /[\d.,]+/ 一把梭会得到 1.234（差 1000 倍）
    assert.ok(Fxq.parseMoney('1,234.56', 'USD') > 1000, '不得解析成 1.234');
});

test('parseMoney：解析不出来返回 null（不是 0，0 是有效价格边界）', () => {
    assert.equal(Fxq.parseMoney('', 'USD'), null);
    assert.equal(Fxq.parseMoney(null, 'USD'), null);
    assert.equal(Fxq.parseMoney(undefined, 'USD'), null);
    assert.equal(Fxq.parseMoney('abc', 'USD'), null);
    assert.equal(Fxq.parseMoney('¥ 510.83', 'USD'), 510.83);  // 币种只影响小数位判定
});

test('quantErrPct：价格量化误差上界（$0.12 档就是 ±4.2%）', () => {
    near(Fxq.quantErrPct(76.01, 'USD'), 0.006578, 1e-6);
    near(Fxq.quantErrPct(0.12, 'USD'), 4.166667, 1e-6);      // 「$0.12 物品 ±4.2%」那个关键数字
    near(Fxq.quantErrPct(1.98, 'USD'), 0.252525, 1e-6);
    near(Fxq.quantErrPct(12054, 'JPY'), 0.004148, 1e-6);    // 整数币种步长 0.5
    // 价格缺失或 ≤0 → null（unknown≠0）
    assert.equal(Fxq.quantErrPct(0, 'USD'), null);
    assert.equal(Fxq.quantErrPct(-1, 'USD'), null);
    assert.equal(Fxq.quantErrPct(null, 'USD'), null);
    assert.equal(Fxq.quantErrPct(undefined, 'USD'), null);
});

test('synthUncertainty：保守取各样本的最大值，不假设误差独立', () => {
    near(Fxq.synthUncertainty([0.5, 1.2, 0.3]), 1.2);
    near(Fxq.synthUncertainty([0.5, 1.2, 0.3]), Math.max(0.5, 1.2, 0.3));
    assert.equal(Fxq.synthUncertainty([]), null);             // 空样本 → null
    assert.equal(Fxq.synthUncertainty(null), null);
    // 含非法值时忽略非法值
    near(Fxq.synthUncertainty([0.5, null, NaN, 'abc', 1.2]), 1.2);
    // 全非法 → null
    assert.equal(Fxq.synthUncertainty([NaN, 'abc', -1]), null);
    // 全是 null（= 没有误差信息）→ null，**不是 0%**（unknown≠0）
    assert.equal(Fxq.synthUncertainty([null]), null);
    assert.equal(Fxq.synthUncertainty([null, null]), null);
});

test('pickSteamPrice：优先中位价（抗错价挂单），没有中位价才退最低价', () => {
    const a = Fxq.pickSteamPrice({ lowest: 0.12, median: 0.12 }, 'USD');
    near(a.price, 0.12);
    assert.equal(a.field, 'median');
    near(a.errPct, 4.166667, 1e-6);

    const b = Fxq.pickSteamPrice({ lowest: 0.48, median: 0.46 }, 'USD');
    near(b.price, 0.46, 1e-12);
    assert.equal(b.field, 'median', '优先中位价，不取最低价');

    const c = Fxq.pickSteamPrice({ lowest: 0.48 }, 'USD');
    near(c.price, 0.48);
    assert.equal(c.field, 'lowest');

    const d = Fxq.pickSteamPrice({}, 'USD');
    assert.equal(d.price, 0);
    assert.equal(d.field, null);
    assert.equal(d.errPct, null);
});

test('pickBuffPrice：优先前三档均价（avg3），没有才退最低价', () => {
    const a = Fxq.pickBuffPrice({ lowCny: 0.76, avg3Cny: 0.80 });
    near(a.price, 0.80);
    assert.equal(a.field, 'avg3');
    near(a.errPct, 0.625, 1e-6);                              // CNY 两位小数

    const b = Fxq.pickBuffPrice({ lowCny: 0.76 });
    near(b.price, 0.76);
    assert.equal(b.field, 'low');

    const c = Fxq.pickBuffPrice({});
    assert.equal(c.price, 0);
    assert.equal(c.field, null);
    assert.equal(c.errPct, null);
});

test('selectAnchorItems：低于门槛的不入选，入选的按美元价降序', () => {
    // 同时给出两套字段名：兼容 pickSteamPrice（lowest/median）与
    // 「name / steamUsd / steamUsdMed」形态，避免口径调整后测试假失败。
    const items = [
        { name: 'cheap', lowest: 4.71, median: 4.71, steamUsd: 4.71, steamUsdMed: 4.71 },
        { name: 'mid', lowest: 35.00, median: 35.00, steamUsd: 35.00, steamUsdMed: 35.00 },
        { name: 'top', lowest: 76.01, median: 75.51, steamUsd: 76.01, steamUsdMed: 75.51 },
    ];
    const picked = Fxq.selectAnchorItems(items);
    assert.deepEqual(picked.map((it) => it.name), ['top', 'mid']);
    near(picked[0].median, 75.51);
    near(picked[1].median, 35.00);

    // 门槛可调：$4.71 的兜底锚在 minAnchorUsd=3 时可以入选
    const loose = Fxq.selectAnchorItems(items, { minAnchorUsd: 3 });
    assert.deepEqual(loose.map((it) => it.name), ['top', 'mid', 'cheap']);

    // 缺价格 / 非数组 → 空
    assert.deepEqual(Fxq.selectAnchorItems([]), []);
    assert.deepEqual(Fxq.selectAnchorItems(null), []);
});

test('buildLiveRate：双读自洽 → 实测汇率 6.72023（2026-11-06 实测样本）', () => {
    const r = Fxq.buildLiveRate(LIVE_USD, LIVE_CNY, LIVE_ANCHOR);
    assert.equal(r.ok, true);
    assert.equal(r.reason, '');
    // lowest 口径 510.83/76.01 = 6.72056；median 口径 507.42/75.51 = 6.71990
    near(r.rateLow, 6.720563, 1e-6);
    near(r.rateMed, 6.719905, 1e-6);
    near(r.rate, 6.720234, 1e-6);                              // 两个读数取中点
    near(r.rate, (510.83 / 76.01 + 507.42 / 75.51) / 2, 1e-12);
    assert.ok(r.selfDelta < 1e-4, `双读自洽：selfDelta 应 <1e-4，实际 ${r.selfDelta}`);
    assert.ok(r.errPct < 0.02, `$76 锚的不确定度应极小，实际 ${r.errPct}`);
    near(r.errPct, 0.006622, 1e-6);
    assert.equal(r.anchorName, 'Operation Bravo Case');
    assert.equal(r.walletCode, 'CNY');
    near(r.priceUsd, 76.01);
});

test('buildLiveRate：失败必须给出明确 reason（不猜、不拿 0 充数）', () => {
    // 双读不自洽：median 口径偏离远超 0.05% 容差
    const bad = Fxq.buildLiveRate(LIVE_USD, { lowest: 510.83, median: 500 }, LIVE_ANCHOR);
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'selfInconsistent');
    assert.equal(bad.rate, null);

    // 美元价太低：量化误差大到不能当汇率用
    const low = Fxq.buildLiveRate({ lowest: 0.12, median: 0.12 }, { lowest: 0.80, median: 0.80 }, { name: 'Kilowatt Case' });
    assert.equal(low.ok, false);
    assert.equal(low.reason, 'priceTooLow');

    // 缺美元最低价
    const noUsd = Fxq.buildLiveRate({ median: 75.51 }, LIVE_CNY, LIVE_ANCHOR);
    assert.equal(noUsd.ok, false);
    assert.equal(noUsd.reason, 'noUsdLowest');

    // 缺钱包币种价格
    const noWallet = Fxq.buildLiveRate(LIVE_USD, { median: 507.42 }, LIVE_ANCHOR);
    assert.equal(noWallet.ok, false);
    assert.equal(noWallet.reason, 'noWalletLowest');
});

test('buildLiveRate：只有 lowest 没有 median 时仍可用（单读口径）', () => {
    const r = Fxq.buildLiveRate({ lowest: 76.01 }, { lowest: 510.83 }, LIVE_ANCHOR);
    assert.equal(r.ok, true);
    assert.equal(r.reason, '');
    near(r.rate, 510.83 / 76.01, 1e-12);
    assert.equal(r.rateMed, null);
    assert.equal(r.selfDelta, null);
});

test('divergence：相对分歧度 |a−b|/max(a,b)，缺一端返回 null', () => {
    near(Fxq.divergence(6.72056, 6.66840), 0.0077613, 1e-6);   // 人民币钱包摩擦 ≈0.78%
    near(Fxq.divergence(6.66840, 6.72056), 0.0077613, 1e-6);   // 对称
    assert.equal(Fxq.divergence(0, 6.66840), null);
    assert.equal(Fxq.divergence(6.72056, 0), null);
    assert.equal(Fxq.divergence(null, 6.66840), null);
    assert.equal(Fxq.divergence(6.72056, undefined), null);
});

test('explainDivergence：分级 ok / warn / alert / unknown，阈值可覆盖', () => {
    // 0.5% → ok
    const ok = Fxq.explainDivergence(6.72, 6.72 * 0.995);
    assert.equal(ok.level, 'ok');
    near(ok.div, 0.005, 1e-12);
    assert.ok(ok.text.includes('相差'), '文案要写清差多少');
    assert.ok(ok.hint.length > 0);

    // 2% → warn（默认 warn=1.5%）
    const warn = Fxq.explainDivergence(6.72, 6.72 * 0.98);
    assert.equal(warn.level, 'warn');
    near(warn.div, 0.02, 1e-12);

    // 5% → alert（默认 alert=3%）
    const alert = Fxq.explainDivergence(6.72, 6.72 * 0.95);
    assert.equal(alert.level, 'alert');
    near(alert.div, 0.05, 1e-12);

    // 缺一端 → unknown
    const unknown = Fxq.explainDivergence(6.72, null);
    assert.equal(unknown.level, 'unknown');
    assert.equal(unknown.div, null);

    // 阈值可覆盖：warn 抬到 2.5% 后，同样 2% 的差异降级为 ok
    const custom = Fxq.explainDivergence(6.72, 6.72 * 0.98, { warn: 0.025, alert: 0.06 });
    assert.equal(custom.level, 'ok');
    const custom2 = Fxq.explainDivergence(6.72, 6.72 * 0.98, { warn: 0.01, alert: 0.05 });
    assert.equal(custom2.level, 'warn');
});

test('signalOf：价差在不确定度内是噪声，超出去才是信号', () => {
    // 明确超过不确定度能解释的范围 → real
    assert.equal(Fxq.signalOf(0.05, 0.5, 6.72), 'real');
    // 落在不确定度以内 → noise
    assert.equal(Fxq.signalOf(0.02, 0.5, 6.72), 'noise');
    // 不确定度为 0 → 有差就是有差
    assert.equal(Fxq.signalOf(0.02, 0, 6.72), 'real');
    // 缺不确定度 / 缺参考量 → unknown（不猜）
    assert.equal(Fxq.signalOf(0.02, undefined, 6.72), 'unknown');
    assert.equal(Fxq.signalOf(0.02, NaN, 6.72), 'unknown');
    // null = 「不知道不确定度」→ unknown（不能当成「零误差 → 有差就是真信号」）
    assert.equal(Fxq.signalOf(0.02, null, 6.72), 'unknown');
    assert.equal(Fxq.signalOf(0.02, 0.5, undefined), 'unknown');
    assert.equal(Fxq.signalOf(0.02, 0.5, 0), 'unknown');
});
