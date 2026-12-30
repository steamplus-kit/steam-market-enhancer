'use strict';
/**
 * case-fx.lib.js 单元测试（node:test，零依赖）
 * 运行：node --test shared/test/case-fx.test.js
 *
 * 口径：毛汇率 = BUFF人民币 / Steam美元买家价；净汇率扣 BUFF 卖出手续费；
 * 标题汇率是有效样本的中位数，不足 3 只或单腿缺失时为 null。
 */

const test = require('node:test');
const assert = require('node:assert');
const Fx = require('../case-fx.lib.js');

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), `期望 ${b}，实际 ${a}`);

test('毛汇率与净汇率：3.20 / 0.50 = 6.40，2.5% 手续费后 6.24', () => {
    near(Fx.impliedRate(3.2, 0.5), 6.4);
    near(Fx.netRate(3.2, 0.5, 0.025), 6.4 * 0.975);
    near(Fx.netRate(3.2, 0.5, 0), 6.4, 1e-12);
    assert.equal(Fx.impliedRate(0, 0.5), null);
    assert.equal(Fx.impliedRate(3.2, 0), null);
    near(Fx.netRate(3.2, 0.5, 1), 6.4, 1e-12);
    near(Fx.netRate(3.2, 0.5, -1), 6.4, 1e-12);
});

test('价差：净汇率 6.25、卡价 5.90 → 每 100 刀 +35', () => {
    const s = Fx.spread(6.25, 5.90);
    near(s.perUsd, 0.35);
    near(s.per100, 35);
    assert.equal(Fx.spread(null, 5.9), null);
    assert.equal(Fx.spread(6.25, 0), null);
    assert.ok(Fx.spread(5.5, 5.9).per100 < 0);
});

test('中位数：6 只里 1 只偏离被剔除，标题取其余 5 只', () => {
    const items = [6.0, 6.0, 6.1, 6.1, 6.2, 8.0].map((rate, i) => ({
        name: 'C' + i,
        buffCny: rate,      // steamUsd = 1 → 净汇率在手续费 0 时等于这个数
        steamUsd: 1,
        volume: 1000,
    }));
    const r = Fx.evaluateBasket(items, { buffFee: 0 });
    assert.equal(r.used, 5);
    assert.equal(r.unknown, false);
    near(r.median, 6.1);
    const outlier = r.rows.find((row) => row.status === 'outlier');
    assert.ok(outlier);
    assert.equal(outlier.name, 'C5');
    assert.equal(r.rows.filter((row) => row.status === 'used').length, 5);
});

test('成交量不足不进中位数，但行上仍保留汇率', () => {
    const r = Fx.evaluateBasket([
        { name: 'a', buffCny: 6, steamUsd: 1, volume: 10 },
        { name: 'b', buffCny: 6.1, steamUsd: 1, volume: 800 },
        { name: 'c', buffCny: 6.2, steamUsd: 1, volume: 800 },
        { name: 'd', buffCny: 6.0, steamUsd: 1, volume: 800 },
    ], { buffFee: 0, minVolume: 50 });
    assert.equal(r.rows[0].status, 'thin');
    near(r.rows[0].net, 6);
    assert.equal(r.used, 3);
    assert.equal(r.unknown, false);
});

test('有效箱子少于 3 只时标题汇率为空，不拿 0 充数', () => {
    const r = Fx.evaluateBasket([
        { name: 'a', buffCny: 6, steamUsd: 1, volume: 100 },
        { name: 'b', buffCny: 0, steamUsd: 1, volume: 100, note: 'BUFF 暂无在售' },
        { name: 'c', buffCny: 6, steamUsd: 0, volume: 0, note: '无 Steam 报价' },
    ], { buffFee: 0 });
    assert.equal(r.median, null);
    assert.equal(r.unknown, true);
    assert.equal(r.min, null);
    assert.equal(r.used, 1);
    assert.equal(r.rows[1].status, 'missing');
    assert.equal(r.rows[1].reason, 'BUFF 暂无在售');
    assert.equal(r.rows[2].reason, '无 Steam 报价');
    assert.equal(r.rows[0].status, 'used');
});

test('空篮子与缺省手续费', () => {
    const empty = Fx.evaluateBasket([]);
    assert.equal(empty.median, null);
    assert.equal(empty.total, 0);
    const one = Fx.evaluateBasket([
        { name: 'a', buffCny: 3.2, steamUsd: 0.5, volume: 100 },
        { name: 'b', buffCny: 3.2, steamUsd: 0.5, volume: 100 },
        { name: 'c', buffCny: 3.2, steamUsd: 0.5, volume: 100 },
    ]);
    near(one.median, 6.4 * (1 - Fx.DEFAULTS.buffFee));
});

// ===========================================================================
// v2.2.0 改造（2026-11-06，依据 shared/fxq.lib.js 库头「血的教训」）
//   ① 价格口径由调用方决定：给了 steamPrice / buffPrice 就用它们（稳健统计量），
//      没给才回落到老的 steamUsd / buffCny（老调用方不受影响）。
//   ② 离群阈值从 8% 收紧到 3%，且阈值跟着本行精度走：
//      dev > max(outlierPct, 本行误差 + 中位数误差) —— 量化误差能解释的偏离不算离群。
//   ③ 返回值带 uncertainty（有效样本里的最大误差，保守取 max）与 rejected 计数。
// ===========================================================================

test('稳健口径：给了 steamPrice / buffPrice 就用它们，不看老的 steamUsd / buffCny', () => {
    const r = Fx.evaluateBasket([
        // 老字段给的是最低价口径（$0.12 → 隐含汇率 6.33，偏 5%），新字段给稳健口径
        { name: 'a', steamUsd: 0.12, buffCny: 0.80, steamPrice: 76.01, buffPrice: 510.83, volume: 1000 },
        { name: 'b', steamUsd: 0.12, buffCny: 0.80, steamPrice: 75.51, buffPrice: 507.42, volume: 1000 },
        { name: 'c', steamUsd: 0.12, buffCny: 0.80, steamPrice: 76.00, buffPrice: 510.00, volume: 1000 },
    ], { buffFee: 0 });

    assert.equal(r.rows[0].steamUsd, 76.01, '行上必须回填调用方给的 steamPrice');
    assert.equal(r.rows[0].buffCny, 510.83, '行上必须回填调用方给的 buffPrice');
    near(r.rows[0].net, 510.83 / 76.01, 1e-12);
    assert.ok(Math.abs(r.rows[0].net - 0.80 / 0.12) > 1e-6, '不得按老的 steamUsd/buffCny 算');
    near(r.median, 507.42 / 75.51, 1e-9);   // 三行的中位数 → 第二行那个

    // 没给新字段 → 回落到老字段（向后兼容）
    const legacy = Fx.evaluateBasket([
        { name: 'a', steamUsd: 1, buffCny: 6, volume: 100 },
        { name: 'b', steamUsd: 1, buffCny: 6, volume: 100 },
        { name: 'c', steamUsd: 1, buffCny: 6, volume: 100 },
    ], { buffFee: 0 });
    assert.equal(legacy.rows[0].steamUsd, 1);
    assert.equal(legacy.rows[0].buffCny, 6);
    near(legacy.median, 6);
});

test('不确定度感知离群：量化误差能解释的偏离不算离群，超出去才算', () => {
    // 全组都是 $0.12 低价样本 → 每行 errPct ≈ 4.17%（两位小数量化误差）
    // 偏离 2% 在误差能解释的范围内 → 不算离群
    const r = Fx.evaluateBasket([
        { name: 'a', steamPrice: 0.12, buffPrice: 0.80, volume: 1000 },
        { name: 'b', steamPrice: 0.12, buffPrice: 0.80, volume: 1000 },
        { name: 'c', steamPrice: 0.12, buffPrice: 0.80, volume: 1000 },
        { name: 'd', steamPrice: 0.12, buffPrice: 0.816, volume: 1000 },  // 净汇率 6.8 → 偏离 2%
        { name: 'e', steamPrice: 0.12, buffPrice: 0.80, volume: 1000 },
    ], { buffFee: 0 });

    near(r.rows[3].errPct, 4.166667, 1e-6);
    near(r.rows[3].net, 6.8, 1e-9);
    near(Math.abs(r.rows[3].net - r.median) / r.median, 0.02, 1e-9);
    assert.equal(r.rows[3].status, 'used', '2% 的偏离在量化误差内，不该被判为离群');
    assert.equal(r.used, 5);
    assert.equal(r.rejected, 0);

    // 同组里一只低价样本偏离 5%：超出了它自己 4.17% 的量化误差能解释的范围 → 离群
    const r2 = Fx.evaluateBasket([
        { name: 'h1', steamPrice: 30.00, buffPrice: 200.00, volume: 1000 },
        { name: 'h2', steamPrice: 30.00, buffPrice: 200.00, volume: 1000 },
        { name: 'h3', steamPrice: 30.00, buffPrice: 200.00, volume: 1000 },
        { name: 'h4', steamPrice: 30.00, buffPrice: 200.00, volume: 1000 },
        { name: 'low', steamPrice: 0.12, buffPrice: 0.84, volume: 1000 },   // 净汇率 7.0 → 偏离 5%
    ], { buffFee: 0 });

    const low = r2.rows[4];
    near(low.errPct, 4.166667, 1e-6);
    near(low.net, 7.0, 1e-9);
    near(Math.abs(low.net - r2.median) / r2.median, 0.05, 1e-9);
    assert.equal(low.status, 'outlier', '5% 的偏离超出了 4.17% 的量化误差 → 判为离群');
    assert.equal(r2.used, 4);
    assert.equal(r2.rejected, 1);
});

test('离群阈值收紧到 3%：高价样本偏离 4% 判为离群（老 8% 阈值抓不到）', () => {
    assert.equal(Fx.DEFAULTS.outlierPct, 0.03, '离群阈值已从 8% 收紧到 3%');

    const r = Fx.evaluateBasket([
        { name: 'a', steamPrice: 100, buffPrice: 666.67, volume: 1000 },
        { name: 'b', steamPrice: 100, buffPrice: 666.67, volume: 1000 },
        { name: 'c', steamPrice: 100, buffPrice: 666.67, volume: 1000 },
        { name: 'd', steamPrice: 100, buffPrice: 666.67, volume: 1000 },
        { name: 'e', steamPrice: 100, buffPrice: 693.3368, volume: 1000 },  // 净汇率偏离 4%
    ], { buffFee: 0 });

    const outlier = r.rows[4];
    near(outlier.errPct, 0.005, 1e-6);                      // $100 价位 → 误差极小
    near(Math.abs(outlier.net - r.median) / r.median, 0.04, 1e-6);
    assert.equal(outlier.status, 'outlier', '4% 的偏离必须被抓出来（阈值 3%）');
    assert.ok(outlier.reason.includes('偏离中位数'), '离群要写明原因');
    assert.equal(r.used, 4);
    assert.equal(r.rejected, 1);
    near(r.median, 666.67 / 100, 1e-9);
});

test('uncertainty / rejected：不确定度取有效样本里的最大误差', () => {
    const r = Fx.evaluateBasket([
        { name: 'low', steamPrice: 0.12, buffPrice: 0.80, volume: 1000 },    // errPct 4.17%
        { name: 'mid', steamPrice: 0.50, buffPrice: 3.3333, volume: 1000 },  // errPct 1.00%
        { name: 'high', steamPrice: 1.00, buffPrice: 6.6667, volume: 1000 }, // errPct 0.50%
        { name: 'thin', steamPrice: 1.00, buffPrice: 6.6667, volume: 10 },  // 量不足 → 被剔除
    ], { buffFee: 0 });

    near(r.rows[0].errPct, 4.166667, 1e-6);
    near(r.rows[1].errPct, 1.0, 1e-6);
    near(r.rows[2].errPct, 0.5, 1e-6);
    assert.equal(r.rows[3].status, 'thin');
    assert.equal(r.used, 3);
    assert.equal(r.rejected, 1, '被剔除的样本要计数（离群 + 量不足）');
    near(r.uncertainty, 4.166667, 1e-6);   // 不确定度 = 有效样本里的最大误差（保守取 max）
    assert.equal(r.unknown, false);
});
