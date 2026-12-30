'use strict';
/**
 * vol-metrics.lib.js 单元测试（node:test，零依赖）
 * 运行：node --test shared/test/vol-metrics.test.js
 *
 * 覆盖：数学夹具（常数 / 线性升降 / 高噪声）、classifyVol 阈值边界值（0.05 / 0.15 / 0.6）、
 *      declining 覆盖优先级、非法输入（空 / 单元素 / 全 0 / 含非有限数）一律返回 null。
 */

const test = require('node:test');
const assert = require('node:assert');
const VolMetrics = require('../vol-metrics.lib.js');

// —— 数学夹具 ——
const CONSTANT = [5, 5, 5, 5];                                       // 完美平稳
const LINEAR_UP = Array.from({ length: 30 }, (_, i) => i + 1);        // [1..30] 完美上升
const LINEAR_DOWN = Array.from({ length: 30 }, (_, i) => 30 - i);     // [30..1] 完美下降
const NOISY = [100, 50, 120, 40, 130, 30, 110, 60, 140, 20];          // 高噪声震荡
const NEAR_FLAT = [100, 102, 101, 103, 102];                          // 现实中的平稳序列

test('常数序列：cv=0、r2=1（SST=0 视为完美平稳）、level=stable', () => {
    const m = VolMetrics.metricsOf(CONSTANT);
    assert.ok(m);
    assert.equal(m.cv, 0);
    assert.equal(m.r2, 1);
    assert.equal(m.slope, 0);
    assert.equal(m.level, 'stable');
    assert.equal(VolMetrics.cvOf(CONSTANT), 0);
    const lr = VolMetrics.linregOf(CONSTANT);
    assert.equal(lr.r2, 1);
    assert.equal(lr.slope, 0);
});

test('cvOf 已知值：[1,2,3] 样本标准差=1、均值=2 → cv=0.5', () => {
    assert.ok(Math.abs(VolMetrics.cvOf([1, 2, 3]) - 0.5) < 1e-12);
});

test('linregOf 已知值：完美直线的 slope=±1、r2=1', () => {
    const up = VolMetrics.linregOf([1, 2, 3]);
    assert.ok(Math.abs(up.slope - 1) < 1e-12);
    assert.ok(Math.abs(up.r2 - 1) < 1e-12);
    const down = VolMetrics.linregOf([3, 2, 1]);
    assert.ok(Math.abs(down.slope + 1) < 1e-12);
    assert.ok(Math.abs(down.r2 - 1) < 1e-12);
});

test('线性上升 [1..30]：r2≈1、slope>0，绝不判 declining', () => {
    const m = VolMetrics.metricsOf(LINEAR_UP);
    assert.ok(m);
    assert.ok(m.slope > 0);
    assert.ok(m.r2 > 0.999);
    assert.ok(m.cv > 0.15); // 完美斜线自身离散度高（cv≈0.57）→ volatile
    assert.notEqual(m.level, 'declining');
    assert.equal(m.level, 'volatile');
});

test('线性下降 [30..1]：slope<0、r2≈1、level=declining（覆盖 cv 分级）', () => {
    const m = VolMetrics.metricsOf(LINEAR_DOWN);
    assert.ok(m);
    assert.ok(m.slope < 0);
    assert.ok(m.r2 > 0.999);
    assert.equal(m.level, 'declining');
});

test('高噪声：cv>0.15、level=volatile（r2 太低不会误判 declining）', () => {
    const m = VolMetrics.metricsOf(NOISY);
    assert.ok(m);
    assert.ok(m.cv > 0.15);
    assert.ok(m.r2 < 0.6); // 拟合度不足，趋势不成立
    assert.equal(m.level, 'volatile');
});

test('近似平稳的现实序列：cv≤0.05 → stable', () => {
    const m = VolMetrics.metricsOf(NEAR_FLAT);
    assert.ok(m);
    assert.ok(m.cv <= 0.05);
    assert.equal(m.level, 'stable');
});

test('非法输入：空 / 单元素 / 全 0 / 非数组 / 含非有限数 → metricsOf 返回 null', () => {
    assert.equal(VolMetrics.metricsOf([]), null);
    assert.equal(VolMetrics.metricsOf([5]), null);
    assert.equal(VolMetrics.metricsOf([0, 0, 0]), null); // 均值≤0
    assert.equal(VolMetrics.metricsOf(null), null);
    assert.equal(VolMetrics.metricsOf('abc'), null);
    assert.equal(VolMetrics.metricsOf([1, NaN, 3]), null);
    assert.equal(VolMetrics.metricsOf([1, Infinity, 3]), null);
    // 单独的 cvOf / linregOf 同样如实返回 null
    assert.equal(VolMetrics.cvOf([]), null);
    assert.equal(VolMetrics.cvOf([5]), null);
    assert.equal(VolMetrics.cvOf([0, 0]), null);
    assert.equal(VolMetrics.linregOf([]), null);
    assert.equal(VolMetrics.linregOf([5]), null);
});

test('classifyVol 阈值边界：0.05 / 0.15 恰在界上归入低档', () => {
    assert.equal(VolMetrics.classifyVol(0.05, 0, 0).level, 'stable');
    assert.equal(VolMetrics.classifyVol(0.0499, 0, 0).level, 'stable');
    assert.equal(VolMetrics.classifyVol(0.0501, 0, 0).level, 'normal');
    assert.equal(VolMetrics.classifyVol(0.15, 0, 0).level, 'normal');
    assert.equal(VolMetrics.classifyVol(0.1501, 0, 0).level, 'volatile');
    assert.equal(VolMetrics.classifyVol(0.99, 0, 0).level, 'volatile');
});

test('classifyVol declining 覆盖一切：slope<0 且 r2≥0.6 优先于 cv 分级', () => {
    assert.equal(VolMetrics.classifyVol(0.02, 0.9, -0.5).level, 'declining'); // 覆盖 stable
    assert.equal(VolMetrics.classifyVol(0.1, 0.9, -0.5).level, 'declining');  // 覆盖 normal
    assert.equal(VolMetrics.classifyVol(0.3, 0.9, -0.5).level, 'declining');  // 覆盖 volatile
    assert.equal(VolMetrics.classifyVol(0.3, 0.6, -1).level, 'declining');   // r2 恰在下界
    // r2 不够 / slope 非负 → 不判 declining
    assert.equal(VolMetrics.classifyVol(0.3, 0.5999, -1).level, 'volatile');
    assert.equal(VolMetrics.classifyVol(0.3, 0.9, 0).level, 'volatile');
    assert.equal(VolMetrics.classifyVol(0.3, 0.9, 1).level, 'volatile');
});

test('classifyVol 返回值携带原始入参 {cv, r2, slope}', () => {
    const m = VolMetrics.classifyVol(0.07, 0.8, -0.3);
    assert.deepEqual(m, { level: 'declining', cv: 0.07, r2: 0.8, slope: -0.3 });
    // 任一参数非有限数 → null
    assert.equal(VolMetrics.classifyVol(null, 0.8, -0.3), null);
    assert.equal(VolMetrics.classifyVol(0.07, 'x', -0.3), null);
    assert.equal(VolMetrics.classifyVol(0.07, 0.8, NaN), null);
});

test('metricsOf 输出四字段齐全（level / cv / r2 / slope）', () => {
    const m = VolMetrics.metricsOf(LINEAR_DOWN);
    assert.deepEqual(Object.keys(m).sort(), ['cv', 'level', 'r2', 'slope']);
});
