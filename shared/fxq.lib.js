/*
 * fxq.lib.js —— 汇率报价面板的纯计算层（精度 / 稳健统计量 / Steam 实测反推 / 锚点分歧度）
 * ===========================================================================
 *  canonical 位置：shared/fxq.lib.js（本仓库）
 *  消费方式：① Node/测试：require('./fxq.lib.js')
 *           ② 油猴脚本：原样内联（见 steam-market-enhancer 的 INLINE 标记块）
 *
 * 这个库只回答「算得准不准」，不发一个请求：
 *   ① 一次价格读数有多准？        → quantErrPct / synthUncertainty
 *   ② 该用最低价还是中位价？      → pickSteamPrice / pickBuffPrice
 *   ③ Steam 到底按什么汇率定价？  → buildLiveRate（双币种反推 + 双读自洽）
 *   ④ 两个锚点差多少、算不算异常？→ divergence / explainDivergence
 *   ⑤ 价差是真的还是在噪声里？    → signalOf
 *
 * 血的教训（2026-11-06 一线实测，steam-market-enhancer 汇率报价面板 v2.1.0 现役缺陷）：
 *   ① **第三方汇率表 ≠ Steam 实际执行价**。AS 的 `rates/v1?to=CNY` 给 6.67098，
 *      而 Steam 把 $76.01 标成 ¥510.83 → 真实汇率 6.72056，**差 0.78%**。
 *      同物品多币种对比 ECB：EUR +0.10% / JPY +0.08% / GBP −0.06% / KRW +0.15%，
 *      而 **CNY +0.78%** → 这层摩擦是人民币钱包专属，不是全局手续费。
 *      → 「Steam 参考价」必须实测反推，不能引用第三方表。
 *   ② **价格量化误差 = ±0.005/price**（两位小数取整）。$76 档 ±0.01%，$0.12 档 ±4.2%。
 *      用 lowest_price 算「汇率」会把单个错价挂单放大成 5% 偏差
 *      （实测 Kilowatt lowest 隐含 6.3333 vs median 隐含 6.6667），
 *      而 8% 的离群阈值**根本抓不到** → 必须用稳健统计量 + 显式标注不确定度。
 *   ③ **价格串是本地化的**：EUR 是 "67,79€"、JPY 是 "¥ 12,054"、CNY 是 "¥ 510.83"。
 *      用 `/[\d.,]+/` 一把梭会把 "1,234.56" 解析成 1.234（**1000× 错**）
 *      → 必须按币种小数位解析（parseMoney）。
 *
 * 口径纪律（沿用本仓既有哲学）：
 *   unknown≠0 —— 缺任何一腿都返回 null，绝不拿 0 或另一个口径的数充数；
 *   不猜 —— 精度不够时把不确定度显式标出来，而不是把数字显示得像精确值。
 * ===========================================================================
 */
(function () {
    'use strict';

    var DEFAULTS = {
        minAnchorUsd: 10,        // 高价锚的最低美元价（低于它量化误差太大，不采信）
        anchorSelfTol: 0.0005,   // lowest/median 双读自洽容差（0.05%）
        minCount: 3,              // 有效样本下限（不足不给中位数）
        divWarn: 0.015,           // 锚点分歧：注意线
        divAlert: 0.03,           // 锚点分歧：告警线
        asCrossAlert: 0.02,       // 实测值与第三方表的分歧告警线
        zeroDecimals: ['JPY', 'KRW', 'CLP', 'VND', 'IDR', 'CRC'],
    };

    /**
     * 转数字。**null / undefined / 空串 → NaN**（不是 0）。
     * 理由：unknown≠0 —— 「没有这个数」和「这个数是 0」是两回事，
     * 混在一起会让 synthUncertainty 把「全都不知道」报成 0% 误差，
     * 也会让 signalOf 把「不知道不确定度」当成「零误差 → 有差就是真信号」。
     */
    function num(v) {
        if (v === null || v === undefined || v === '') return NaN;
        var n = Number(v);
        return Number.isFinite(n) ? n : NaN;
    }

    /** 该币种价格串的小数位：0（整数币种）或 2 */
    function decimalsOf(code) {
        var c = String(code || '').toUpperCase();
        return DEFAULTS.zeroDecimals.indexOf(c) >= 0 ? 0 : 2;
    }

    /**
     * 解析 Steam 本地化价格串（千分位/小数点/欧式逗号小数/整数币种）。
     * 返回 number 或 null（解析不出来就是 null，不返回 0 —— 0 是有效价格边界）。
     *
     *   parseMoney('$76.01', 'USD')      → 76.01
     *   parseMoney('¥ 510.83', 'CNY')    → 510.83
     *   parseMoney('67,79€', 'EUR')      → 67.79   （欧式逗号小数）
     *   parseMoney('¥ 12,054', 'JPY')    → 12054   （整数币种，千分位是分隔符）
     *   parseMoney('1,234.56', 'USD')    → 1234.56
     */
    function parseMoney(s, code) {
        if (s === null || s === undefined) return null;
        var raw = String(s);
        var neg = /^\s*-/.test(raw);
        var t = raw.replace(/[^\d.,]/g, '');
        if (!/\d/.test(t)) return null;
        if (decimalsOf(code) === 0) {
            t = t.replace(/[.,]/g, '');
        } else if (/^\d{1,3}([.,]\d{3})+$/.test(t)) {
            // 纯千分位：1,234 / 1.234
            t = t.replace(/[.,]/g, '');
        } else if (/^\d{1,3}([.,]\d{3})+\.\d{1,2}$/.test(t) || /^\d{1,3}([.,]\d{3})*,\d{1,2}$/.test(t)) {
            // 混合：1,234.56 / 1.234,56 —— 靠后的那个是小数点
            var lastDot = t.lastIndexOf('.');
            var lastComma = t.lastIndexOf(',');
            if (lastComma > lastDot) t = t.replace(/\./g, '').replace(',', '.');
            else t = t.replace(/,/g, '');
        } else if (/^\d+,\d{1,2}$/.test(t)) {
            t = t.replace(',', '.');           // 欧式小数逗号
        } else if (!/^\d+\.\d{1,2}$/.test(t)) {
            // 兜底：最后一个分隔符当小数点
            var ld = t.lastIndexOf('.');
            var lc = t.lastIndexOf(',');
            if (lc > ld) t = t.replace(/\./g, '').replace(',', '.');
            else if (ld >= 0) t = t.replace(/,/g, '');
        }
        var v = parseFloat(t);
        if (!Number.isFinite(v)) return null;
        return neg ? -v : v;
    }

    /**
     * 价格量化误差上界（百分比）。
     * 两位小数 → 步长 0.005；整数币种 → 步长 0.5。
     * $76.01 → 0.007%；$0.12 → 4.17%；$1.98 → 0.25%。
     */
    function quantErrPct(price, code) {
        var p = num(price);
        if (!(p > 0)) return null;
        var step = decimalsOf(code) === 0 ? 0.5 : 0.005;
        return (step / p) * 100;
    }

    /**
     * 合成不确定度：保守取各样本的最大值（不假设误差独立同分布）。
     * 空样本 / 全非法 → null（unknown≠0）。
     */
    function synthUncertainty(errs) {
        var list = (Array.isArray(errs) ? errs : []).map(num)
            .filter(function (v) { return Number.isFinite(v) && v >= 0; });
        if (!list.length) return null;
        return Math.max.apply(null, list);
    }

    /**
     * Steam 价格取哪个口径：优先 median（抗错价挂单），退回 lowest。
     * pov = { lowest, median }
     */
    function pickSteamPrice(pov, code) {
        pov = pov || {};
        var med = num(pov.median);
        var low = num(pov.lowest);
        var price = med > 0 ? med : (low > 0 ? low : 0);
        if (!(price > 0)) return { price: 0, field: null, errPct: null };
        return { price: price, field: med > 0 ? 'median' : 'lowest', errPct: quantErrPct(price, code || 'USD') };
    }

    /**
     * BUFF 价格取哪个口径：优先 avg3Cny（前三档均价，抗单笔异常），退回 lowCny。
     * buff = { lowCny, avg3Cny }
     */
    function pickBuffPrice(buff) {
        buff = buff || {};
        var avg = num(buff.avg3Cny);
        var low = num(buff.lowCny);
        var price = avg > 0 ? avg : (low > 0 ? low : 0);
        if (!(price > 0)) return { price: 0, field: null, errPct: null };
        return { price: price, field: avg > 0 ? 'avg3' : 'low', errPct: quantErrPct(price, 'CNY') };
    }

    /**
     * 从候选里挑「高价锚」：美元价 ≥ minAnchorUsd，按价格降序。
     * items 形如 { name, lowest, median }（priceoverview 的两个口径）
     */
    function selectAnchorItems(items, opts) {
        opts = opts || {};
        var minUsd = opts.minAnchorUsd != null ? opts.minAnchorUsd : DEFAULTS.minAnchorUsd;
        var list = (Array.isArray(items) ? items : []).filter(function (it) {
            if (!it) return false;
            return pickSteamPrice(it, 'USD').price >= minUsd;
        });
        list.sort(function (a, b) {
            return pickSteamPrice(b, 'USD').price - pickSteamPrice(a, 'USD').price;
        });
        return list;
    }

    /**
     * 从两个币种的价格列表反推 Steam 实际应用的汇率。
     *
     * povUsd    = { lowest, median }   currency=1（美元）
     * povWallet = { lowest, median }   currency=<钱包币种>
     * anchor    = { name }
     *
     * 双重保险：
     *   ① lowest 与 median 两个独立读数必须自洽（差 ≤ anchorSelfTol），
     *      否则说明这个物品的报价本身有问题 → 换下一只锚。
     *   ② 美元价必须 ≥ minAnchorUsd，否则量化误差大到不能当汇率用。
     *
     * 失败返回 { ok:false, reason }，成功返回 { ok:true, rate, errPct, ... }。
     */
    function buildLiveRate(povUsd, povWallet, anchor, opts) {
        opts = opts || {};
        var selfTol = opts.anchorSelfTol != null ? opts.anchorSelfTol : DEFAULTS.anchorSelfTol;
        var minUsd = opts.minAnchorUsd != null ? opts.minAnchorUsd : DEFAULTS.minAnchorUsd;
        var walletCode = String((opts && opts.walletCode) || 'CNY').toUpperCase();
        var anchorName = (anchor && anchor.name) ? String(anchor.name) : '';
        function fail(reason) {
            return { ok: false, reason: reason, anchorName: anchorName, rate: null, errPct: null };
        }

        var ul = num(povUsd && povUsd.lowest);
        var um = num(povUsd && povUsd.median);
        var wl = num(povWallet && povWallet.lowest);
        var wm = num(povWallet && povWallet.median);
        if (!(ul > 0)) return fail('noUsdLowest');
        if (!(wl > 0)) return fail('noWalletLowest');
        if (Math.max(ul, um > 0 ? um : ul) < minUsd) return fail('priceTooLow');

        var rateLow = wl / ul;
        var rateMed = null;
        if (wm > 0 && um > 0) rateMed = wm / um;

        var selfDelta = null;
        var rate;
        if (rateMed !== null) {
            selfDelta = Math.abs(rateLow - rateMed) / Math.max(rateLow, rateMed);
            if (selfDelta > selfTol) return fail('selfInconsistent');
            rate = (rateLow + rateMed) / 2;
        } else {
            rate = rateLow;
        }

        var errPct = synthUncertainty([
            quantErrPct(ul, 'USD'),
            quantErrPct(um > 0 ? um : ul, 'USD'),
            quantErrPct(wl, walletCode),
            quantErrPct(wm > 0 ? wm : wl, walletCode),
        ]);

        return {
            ok: true,
            reason: '',
            rate: rate,
            rateLow: rateLow,
            rateMed: rateMed,
            selfDelta: selfDelta,
            errPct: errPct,
            anchorName: anchorName,
            priceUsd: ul,
            priceField: 'lowest+median',
            walletCode: walletCode,
        };
    }

    /** 相对分歧度 |a−b| / max(a,b)；任一端缺失 → null */
    function divergence(a, b) {
        var x = num(a);
        var y = num(b);
        if (!(x > 0) || !(y > 0)) return null;
        return Math.abs(x - y) / Math.max(x, y);
    }

    /**
     * 给一对锚点分歧定级并写人话。
     * opts = { warn, alert, label, hintOk, hintWarn, hintAlert }
     */
    function explainDivergence(a, b, opts) {
        opts = opts || {};
        var warn = opts.warn != null ? opts.warn : DEFAULTS.divWarn;
        var alert = opts.alert != null ? opts.alert : DEFAULTS.divAlert;
        var d = divergence(a, b);
        if (d === null) {
            return { level: 'unknown', div: null, text: (opts.label || '两个锚点') + '：缺一个可比口径', hint: '' };
        }
        var level = d >= alert ? 'alert' : (d >= warn ? 'warn' : 'ok');
        var pct = (d * 100).toFixed(2);
        var text = (opts.label || '两个锚点') + ' 相差 ' + pct + '%';
        var hint;
        if (level === 'ok') hint = opts.hintOk || '在正常范围内';
        else if (level === 'warn') hint = opts.hintWarn || '差异偏大，值得看一眼';
        else hint = opts.hintAlert || '差异异常，两个口径可能有一个失效';
        return { level: level, div: d, text: text, hint: hint };
    }

    /**
     * 判断一个价差是真信号还是在噪声里。
     * delta        —— 价差（与 reference 同量纲）
     * uncertaintyPct —— 不确定度（百分比）
     * reference    —— 参考量（价差相对于它衡量）
     * → 'real' | 'noise' | 'unknown'
     */
    function signalOf(delta, uncertaintyPct, reference) {
        var d = num(delta);
        var u = num(uncertaintyPct);
        var ref = num(reference);
        if (!Number.isFinite(d) || !Number.isFinite(u) || u < 0) return 'unknown';
        if (!Number.isFinite(ref) || !(ref > 0)) return 'unknown';
        var tol = (u / 100) * ref;
        if (!(tol > 0)) return 'real';          // 没有不确定度信息 → 有差就是有差
        return Math.abs(d) <= tol ? 'noise' : 'real';
    }

    var api = {
        DEFAULTS: DEFAULTS,
        decimalsOf: decimalsOf,
        parseMoney: parseMoney,
        quantErrPct: quantErrPct,
        synthUncertainty: synthUncertainty,
        pickSteamPrice: pickSteamPrice,
        pickBuffPrice: pickBuffPrice,
        selectAnchorItems: selectAnchorItems,
        buildLiveRate: buildLiveRate,
        divergence: divergence,
        explainDivergence: explainDivergence,
        signalOf: signalOf,
    };

    if (typeof module === 'object' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.Fxq = api;
    if (typeof self !== 'undefined' && !self.Fxq) self.Fxq = api;
})();
