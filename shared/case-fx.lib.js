/*
 * case-fx.lib.js —— CS2 武器箱隐含汇率（纯计算，不发请求）
 * ===========================================================================
 *  canonical 位置：shared/case-fx.lib.js（本仓库）
 *  消费方式：① Node/测试：require('./case-fx.lib.js')
 *           ② 油猴脚本：原样内联（见 steam-market-enhancer 的 INLINE 标记块）
 *
 * 这个库回答的数：花 1 美元 Steam 钱包买箱子，按 BUFF 在售价卖掉能换回多少人民币。
 *   毛汇率 = BUFF在售最低价(CNY) / Steam美元区买家价(USD)
 *   净汇率 = 毛汇率 × (1 - buffFee)
 *   价差   = 净汇率 - 卡价          正数 = 箱子套现比卡价多出的人民币/美元
 *
 * 美元区买家价是美金卡入账之后真正付出的钱包美元（标价已含 Steam 购买侧费用）。
 * buffFee 只扣 BUFF 卖出手续费。不要再乘挂刀比价用的 0.85：那是另一条路径
 * （Steam 卖出到手 vs 第三方），乘进来会把价差算没。
 *
 * 标题汇率是有效箱子净汇率的中位数。偏离中位数超过 outlierPct、或 24h 成交量
 * 低于 minVolume 的不计入。有效只数 < minCount 时 median 为 null（unknown≠0）。
 *
 * 2026-11-06 改造（v2.2.0，依据见 fxq.lib.js 库头「血的教训」）：
 *   ① **离群阈值从 8% 收紧到 3%**，但阈值不是死数：
 *      实际判定用 `dev > max(outlierPct, 本行误差 + 中位数误差)`。
 *      理由：箱子单价只有 $0.12~$1.12，两位小数量化误差就有 ±0.4%~4.2%，
 *      固定 8% 抓不到量化噪声（实测 Kilowatt lowest 口径偏 5%），
 *      而固定 3% 又会把纯噪声当离群剔掉 → 必须让阈值跟着本行的精度走。
 *   ② **价格口径由调用方决定**（本库不猜）：调用方可用 steamPrice/buffPrice
 *      传入稳健统计量（Steam median / BUFF 前三档均价），
 *      缺省时仍用 steamUsd/buffCny（向后兼容，老调用方不受影响）。
 *   ③ 每行带 errPct（该行价格的量化误差上界），返回值带 uncertainty
 *      （有效样本里的最大误差，保守取 max）→ 调用方必须把它显示出来，
 *      精度不够的数字不能显示得像精确值。
 * ===========================================================================
 */
(function () {
    'use strict';

    var DEFAULTS = {
        buffFee: 0.025,
        minVolume: 50,
        outlierPct: 0.03,
        minCount: 3,
    };

    /** 两位小数取整的量化步长（本库口径固定 USD/CNY，都是两位小数） */
    var PRICE_STEP = 0.005;

    function num(v) {
        var n = Number(v);
        return Number.isFinite(n) ? n : NaN;
    }

    /** 价格量化误差上界（百分比）。价格缺失 → null */
    function priceErrPct(price) {
        var p = num(price);
        if (!(p > 0)) return null;
        return (PRICE_STEP / p) * 100;
    }

    function medianOf(sorted) {
        var n = sorted.length;
        if (!n) return null;
        var mid = Math.floor(n / 2);
        if (n % 2) return sorted[mid];
        return (sorted[mid - 1] + sorted[mid]) / 2;
    }

    /** BUFF 人民币在售价 / Steam 美元买家价。缺腿返回 null。 */
    function impliedRate(buffCny, steamUsd) {
        var b = num(buffCny);
        var s = num(steamUsd);
        if (!(b > 0) || !(s > 0)) return null;
        return b / s;
    }

    /**
     * 扣掉 BUFF 卖出手续费后的汇率。
     * buffFee 为 0~1 的比例；缺省、非法视为 0（净汇率 = 毛汇率），不拿错的扣减去算。
     */
    function netRate(buffCny, steamUsd, buffFee) {
        var gross = impliedRate(buffCny, steamUsd);
        if (gross === null) return null;
        var fee = num(buffFee);
        if (!Number.isFinite(fee) || fee < 0 || fee >= 1) fee = 0;
        return gross * (1 - fee);
    }

    /** 正数：箱子净汇率高于卡价（每 1 美元多出的人民币）。缺任一端返回 null。 */
    function spread(caseNet, cardRate) {
        var c = num(caseNet);
        var k = num(cardRate);
        if (!(c > 0) || !(k > 0)) return null;
        var perUsd = c - k;
        return { perUsd: perUsd, per100: perUsd * 100 };
    }

    function feeOf(opts) {
        var fee = opts && opts.buffFee != null ? num(opts.buffFee) : DEFAULTS.buffFee;
        if (!Number.isFinite(fee) || fee < 0 || fee >= 1) return 0;
        return fee;
    }

    /**
     * @param items [{name, buffCny, steamUsd, volume, note?}]
     *        可选：steamPrice / buffPrice（调用方已选好的稳健口径）、
     *              errPct（调用方算好的误差上界，覆盖本库估算）
     * @param opts  {buffFee, minVolume, outlierPct, minCount} 缺省用 DEFAULTS
     * @returns {rows, median, min, max, used, total, unknown, uncertainty, rejected}
     *   row.status: used | outlier | thin | missing
     */
    function evaluateBasket(items, opts) {
        opts = opts || {};
        var fee = feeOf(opts);
        var minVolume = opts.minVolume != null ? opts.minVolume : DEFAULTS.minVolume;
        var outlierPct = opts.outlierPct != null ? opts.outlierPct : DEFAULTS.outlierPct;
        var minCount = opts.minCount != null ? opts.minCount : DEFAULTS.minCount;
        var list = Array.isArray(items) ? items : [];

        var rows = list.map(function (it) {
            it = it || {};
            var name = it.name ? String(it.name) : '';
            var vol = num(it.volume);
            if (!Number.isFinite(vol) || vol < 0) vol = 0;
            // 价格口径：调用方给了稳健口径就用稳健口径，否则回落到老字段
            var steamPrice = it.steamPrice != null ? num(it.steamPrice) : num(it.steamUsd);
            var buffPrice = it.buffPrice != null ? num(it.buffPrice) : num(it.buffCny);
            if (!(steamPrice > 0)) steamPrice = 0;
            if (!(buffPrice > 0)) buffPrice = 0;
            var gross = impliedRate(buffPrice, steamPrice);
            var net = gross === null ? null : gross * (1 - fee);
            var errPct = it.errPct != null ? num(it.errPct) : null;
            if (!Number.isFinite(errPct) || errPct < 0) {
                var e1 = priceErrPct(steamPrice);
                var e2 = priceErrPct(buffPrice);
                errPct = e1 === null ? e2 : (e2 === null ? e1 : Math.max(e1, e2));
            }
            var row = {
                name: name,
                buffCny: buffPrice,
                steamUsd: steamPrice,
                volume: vol,
                gross: gross,
                net: net,
                errPct: errPct,
                status: 'candidate',
                reason: '',
            };
            if (gross === null) {
                row.status = 'missing';
                row.reason = it.note ? String(it.note) : '无报价';
                return row;
            }
            if (vol < minVolume) {
                row.status = 'thin';
                row.reason = '24小时成交 ' + vol + '，低于 ' + minVolume;
                return row;
            }
            return row;
        });

        var candidates = rows.filter(function (r) { return r.status === 'candidate'; });
        var candNets = candidates.map(function (r) { return r.net; }).sort(function (a, b) { return a - b; });
        var pivot = medianOf(candNets);
        // 中位数自身的误差：候选行误差的中位数（保守）
        var pivotErr = medianOf(candidates.map(function (r) { return r.errPct || 0; }).sort(function (a, b) { return a - b; })) || 0;
        if (pivot > 0) {
            candidates.forEach(function (r) {
                var dev = Math.abs(r.net - pivot) / pivot;
                // 阈值跟着精度走：量化误差能解释的偏离不算离群
                // （errPct / pivotErr 是百分数，先折成小数再和 outlierPct 同量纲比）
                var tol = Math.max(outlierPct, ((r.errPct || 0) + pivotErr) / 100);
                if (dev > tol) {
                    r.status = 'outlier';
                    r.reason = '偏离中位数 ' + (dev * 100).toFixed(1) + '%';
                } else {
                    r.status = 'used';
                }
            });
        }

        var used = rows.filter(function (r) { return r.status === 'used'; });
        var usedNets = used.map(function (r) { return r.net; }).sort(function (a, b) { return a - b; });
        var median = used.length >= minCount ? medianOf(usedNets) : null;
        // 不确定度：有效样本里的最大误差（保守取 max，不假设误差独立）
        var uncertainty = null;
        used.forEach(function (r) {
            var e = r.errPct || 0;
            if (uncertainty === null || e > uncertainty) uncertainty = e;
        });
        return {
            rows: rows,
            median: median,
            min: median === null ? null : usedNets[0],
            max: median === null ? null : usedNets[usedNets.length - 1],
            used: used.length,
            total: rows.length,
            rejected: rows.filter(function (r) { return r.status === 'outlier' || r.status === 'thin'; }).length,
            uncertainty: uncertainty,
            unknown: median === null,
        };
    }

    var api = {
        DEFAULTS: DEFAULTS,
        impliedRate: impliedRate,
        netRate: netRate,
        spread: spread,
        evaluateBasket: evaluateBasket,
        priceErrPct: priceErrPct,
        _internals: { medianOf: medianOf },
    };

    if (typeof module === 'object' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.CaseFx = api;
    if (typeof self !== 'undefined' && !self.CaseFx) self.CaseFx = api;
})();
