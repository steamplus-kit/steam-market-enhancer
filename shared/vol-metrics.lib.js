/*
 * vol-metrics.lib.js —— 价格序列波动率度量（CV 变异系数 + 下标线性回归趋势拟合）
 * ===========================================================================
 *  canonical 位置：shared/vol-metrics.lib.js（本仓库）
 *  消费方式：① Node/测试：require('./vol-metrics.lib.js')
 *           ② 油猴脚本：原样内联（见 steam-market-enhancer 的 INLINE 标记块）
 *
 * 为什么要有这个库（借鉴 AetherSwap 的 CV + R² 选品思想）：
 *   「史低 / 降价提醒」只有在低波动序列上才可信 ——
 *   CV 0.4 的物品今天史低，明天可能再跌 20%，跌破阈值是家常便饭而非机会；
 *   而持续阴跌（slope<0 且拟合度高）的「降价」是趋势而非买点。
 *   用两个正交维度给序列定性：
 *     CV（变异系数 = 样本标准差 / 均值）  —— 震荡幅度，量纲无关，可跨价格量级比较
 *     R² + slope（对下标的最小二乘回归） —— 趋势方向与置信度
 *
 * 分级语义（classifyVol，阈值冻结）：
 *   stable    cv ≤ 0.05            波动小，提醒可信度高
 *   normal    0.05 < cv ≤ 0.15     一般
 *   volatile  cv > 0.15            价格剧烈震荡，阈值提醒参考价值低
 *   declining slope<0 且 r2 ≥ 0.6  趋势性下跌（覆盖上面的分级，最优先判定）
 *
 * 输入约定：prices 为数值数组；空 / 单元素 / 均值≤0 / 含非有限数一律返回 null
 * —— unknown≠0，算不出就如实说算不出，绝不拿脏数据硬算。
 * ===========================================================================
 */
(function () {
    'use strict';

    var STABLE_CV_MAX = 0.05;   // stable 上界（含）
    var NORMAL_CV_MAX = 0.15;   // normal 上界（含）
    var DECLINE_R2_MIN = 0.6;   // declining 判定要求的拟合度下界（含）

    /** 数组 → 有限数值数组；非数组 / 含非有限数返回 null */
    function toNums(prices) {
        if (!Array.isArray(prices)) return null;
        var out = [];
        for (var i = 0; i < prices.length; i++) {
            var v = Number(prices[i]);
            if (!Number.isFinite(v)) return null;
            out.push(v);
        }
        return out;
    }

    /**
     * CV 变异系数 = 样本标准差（n-1 分母）/ 均值。
     * 空 / 单元素 / 均值≤0 → null（均值≤0 时 CV 无意义，负价序列本就是脏数据）。
     */
    function cvOf(prices) {
        var arr = toNums(prices);
        if (!arr || arr.length < 2) return null;
        var n = arr.length;
        var sum = 0;
        for (var i = 0; i < n; i++) sum += arr[i];
        var mean = sum / n;
        if (!(mean > 0)) return null;
        var ss = 0;
        for (var j = 0; j < n; j++) {
            var d = arr[j] - mean;
            ss += d * d;
        }
        return Math.sqrt(ss / (n - 1)) / mean;
    }

    /**
     * 对下标 0..n-1 做最小二乘线性回归，返回 {slope, r2}。
     * r2 = 1 - SSE/SST；SST=0（常数序列）时 r2=1（完美平稳）。
     * 空 / 单元素 / 含非有限数 → null（两点才成线）。
     */
    function linregOf(prices) {
        var arr = toNums(prices);
        if (!arr || arr.length < 2) return null;
        var n = arr.length;
        var sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        for (var i = 0; i < n; i++) {
            sumX += i;
            sumY += arr[i];
            sumXY += i * arr[i];
            sumXX += i * i;
        }
        var slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
        var intercept = (sumY - slope * sumX) / n;
        var meanY = sumY / n;
        var sse = 0, sst = 0;
        for (var j = 0; j < n; j++) {
            var fit = intercept + slope * j;
            var e = arr[j] - fit;
            sse += e * e;
            var d = arr[j] - meanY;
            sst += d * d;
        }
        var r2 = sst === 0 ? 1 : 1 - sse / sst;
        if (r2 < 0) r2 = 0; // 浮点误差兜底（带截距的最小二乘数学上 SSE≤SST）
        if (r2 > 1) r2 = 1;
        return { slope: slope, r2: r2 };
    }

    /**
     * 分级（阈值见文件头；declining 覆盖一切）。任一参数非有限数 → null。
     * 返回 {level, cv, r2, slope}。
     */
    function classifyVol(cv, r2, slope) {
        // null/undefined 显式拒绝（Number(null)===0，不拦会把缺参当 0 混进分级）
        if (cv == null || r2 == null || slope == null) return null;
        var c = Number(cv), r = Number(r2), s = Number(slope);
        if (!Number.isFinite(c) || !Number.isFinite(r) || !Number.isFinite(s)) return null;
        var level;
        if (s < 0 && r >= DECLINE_R2_MIN) level = 'declining';
        else if (c <= STABLE_CV_MAX) level = 'stable';
        else if (c <= NORMAL_CV_MAX) level = 'normal';
        else level = 'volatile';
        return { level: level, cv: c, r2: r, slope: s };
    }

    /** 一步到位：cvOf + linregOf + classifyVol；输入非法 → null */
    function metricsOf(prices) {
        var cv = cvOf(prices);
        if (cv === null) return null;
        var lr = linregOf(prices);
        if (!lr) return null;
        return classifyVol(cv, lr.r2, lr.slope);
    }

    var api = {
        cvOf: cvOf,
        linregOf: linregOf,
        classifyVol: classifyVol,
        metricsOf: metricsOf,
    };

    // UMD-lite：Node 测试走 require；油猴内联时挂 window（主脚本经 window.VolMetrics 取用）
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.VolMetrics = api;
    if (typeof self !== 'undefined' && !self.VolMetrics) self.VolMetrics = api;
})();
