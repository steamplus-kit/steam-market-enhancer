/**
 * v1.7.0 我的池子行情 —— 离线测试
 *
 * 零外部依赖，直接 `node test/test-pool-quotes.js` 即可。
 *
 * 测试思路（沿用 test-market-history.js 的做法）：
 *   1. 从 steam-market-enhancer.user.js 里**切出真实实现**（不复制粘贴）
 *   2. 用 vm 在沙箱里执行纯计算层（该层刻意不引入 DOM / GM 依赖）
 *   3. 用构造的日序列验证口径
 *
 * 重点覆盖三个最容易出错、错了整张盘就歪的口径：
 *   ① pricehistory 的 p 是**单位金额**（20.70），入库必须 ×100 存分
 *   ② 价格指数的基期 = 窗口内首个有价日 = 100，权重 = 窗口内总成交量
 *   ③ 前值延续最多 7 天，超过视为无价（否则指数会被"僵尸价"拖平）
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

// ============================================================
// 抽取源码
// ============================================================

/** 截取两个标记注释之间的源码 */
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

/** 抽取一条形如 `const NAME = ...;` 的声明 */
function extractConst(src, name) {
    const re = new RegExp('const\\s+' + name + '\\s*=\\s*[^;]+;');
    const m = re.exec(src);
    if (!m) throw new Error('未找到常量: ' + name);
    return m[0];
}

const CONSTS = ['POOL_LOW_TOLERANCE', 'POOL_CARRY_DAYS', 'POOL_SNAP_DAYS']
    .map((n) => extractConst(SCRIPT_SRC, n)).join('\n');

const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ===== v1.7.0 纯计算层开始',
    '// ===== v1.7.0 纯计算层结束'
);

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(CONSTS + '\n' + PURE_LAYER, sandbox, { filename: 'pool-pure-layer.js' });

const {
    poolDayIndex, poolSlice, poolCurrentPoint, poolVolume,
    poolComputeIndex, poolBasePoint, poolComputeIndexSeries,
    poolComputeRecordLows, poolComputeValue, poolComputeCoverage,
    poolGroupStats, poolFoldHistory, poolMergeSeries, poolGroupIndexByDay,
} = sandbox;

// ============================================================
// 工具
// ============================================================

/** 造一个 dayIdx 基准（2026-01-01 附近），避免受"今天"影响 */
const DAY0 = 20454; // 2026-01-01 前后
const ts = (day, hour) => day * 86400000 + hour * 3600000;

/** 把 sandbox realm 的数组/对象转成宿主 realm，否则 assert.deepStrictEqual 会因原型不同而误判 */
function plain(v) { return JSON.parse(JSON.stringify(v)); }

/** 把 [[day, cents, vol]] 数组包成 Map */
function asMap(obj) {
    return new Map(Object.entries(obj).map(([k, v]) => [k, v]));
}

// ============================================================
// ① 单位换算：pricehistory 的 p 是单位金额，必须 ×100
// ============================================================

test('poolFoldHistory：成交量加权 + 单位转分', () => {
    const prices = [
        { t: ts(DAY0, 1), p: 20.70, v: 2 },
        { t: ts(DAY0, 2), p: 21.00, v: 1 },
        { t: ts(DAY0 + 1, 1), p: 19.00, v: 0 },
    ];
    const folded = poolFoldHistory(prices);
    assert.equal(folded.length, 2, '应折叠成 2 天');

    // 当日 VWAP = (20.70*2 + 21.00*1) / 3 = 20.8 → 2080 分
    assert.equal(folded[0][0], DAY0);
    assert.equal(folded[0][1], 2080, '当日价必须是 2080 分（20.80 × 100）');
    assert.equal(folded[0][2], 3, '当日成交量应为 3');

    // 无成交量时退化为当日收盘价（最后一条）：19.00 → 1900 分
    assert.equal(folded[1][0], DAY0 + 1);
    assert.equal(folded[1][1], 1900, '无成交量时应取收盘价 1900 分');
    assert.equal(folded[1][2], 0);
});

test('poolFoldHistory：丢弃非法点并按天排序', () => {
    const prices = [
        { t: ts(DAY0 + 2, 1), p: 5.00, v: 1 },
        { t: ts(DAY0, 1), p: 0, v: 1 },      // 价格为 0 → 丢弃
        { t: 0, p: 1.00, v: 1 },            // 时间戳非法 → 丢弃
        { t: ts(DAY0 + 1, 1), p: 7.00, v: 1 },
    ];
    const folded = poolFoldHistory(prices);
    assert.equal(folded.length, 2);
    assert.deepEqual(plain(folded.map((p) => p[0])), [DAY0 + 1, DAY0 + 2], '必须按天升序');
});

test('poolFoldHistory：空输入返回空数组', () => {
    assert.deepEqual(plain(poolFoldHistory([])), []);
    assert.deepEqual(plain(poolFoldHistory(null)), []);
});

// ============================================================
// ② 价格指数：基期 = 100，权重 = 窗口内总成交量
// ============================================================

test('poolComputeIndex：基期=100 的成交量加权指数', () => {
    // A: 100 → 110，窗口成交量 30
    // B: 100 →  90，窗口成交量 10
    // 指数 = 100 × (30×1.1 + 10×0.9) / 40 = 105
    const seriesMap = asMap({
        A: [[DAY0, 1000, 30], [DAY0 + 5, 1100, 0]],
        B: [[DAY0, 1000, 10], [DAY0 + 5, 900, 0]],
    });
    const r = poolComputeIndex(seriesMap, 30, DAY0 + 5);
    assert.equal(r.priced, 2);
    assert.equal(r.total, 2);
    assert.ok(Math.abs(r.index - 105) < 1e-9, `指数应为 105，实际 ${r.index}`);
});

test('poolComputeIndex：单点物品不参与（无法算变化）', () => {
    const seriesMap = asMap({
        A: [[DAY0, 1000, 30], [DAY0 + 5, 1100, 0]],
        B: [[DAY0 + 5, 1000, 99]],   // 只有一个点
    });
    const r = poolComputeIndex(seriesMap, 30, DAY0 + 5);
    assert.equal(r.priced, 1, '只有一个点的物品不应参与指数');
    assert.equal(r.total, 2);
    assert.ok(Math.abs(r.index - 110) < 1e-9, `指数应只算 A，得 110，实际 ${r.index}`);
});

test('poolComputeIndex：权重为 0 时退化为等权', () => {
    const seriesMap = asMap({
        A: [[DAY0, 1000, 0], [DAY0 + 5, 1100, 0]],
        B: [[DAY0, 1000, 0], [DAY0 + 5, 900, 0]],
    });
    const r = poolComputeIndex(seriesMap, 30, DAY0 + 5);
    assert.ok(Math.abs(r.index - 100) < 1e-9, `等权时应为 100，实际 ${r.index}`);
});

test('poolComputeIndex：空池返回基期 100', () => {
    const r = poolComputeIndex(new Map(), 30, DAY0);
    assert.equal(r.index, 100);
    assert.equal(r.total, 0);
});

test('poolBasePoint：基期取窗口内首个有价点', () => {
    const series = [[DAY0 - 40, 500, 1], [DAY0, 1000, 5], [DAY0 + 3, 1200, 7]];
    const base = poolBasePoint(series, 30, DAY0 + 5);
    assert.equal(base.day, DAY0, '窗口外的点不能当基期');
    assert.equal(base.price, 1000);
    assert.equal(base.weight, 12, '权重应为窗口内成交量合计 5+7');
});

// ============================================================
// ③ 前值延续上限
// ============================================================

test('poolCurrentPoint：前值延续最多 7 天', () => {
    const nowDay = DAY0 + 10;
    // 3 天前有价 → 沿用
    assert.ok(poolCurrentPoint([[DAY0 + 7, 1000, 0]], nowDay), '3 天内的价应可沿用');
    // 10 天前有价 → 视为无价
    assert.equal(poolCurrentPoint([[DAY0, 1000, 0]], nowDay), null, '超过 7 天的价应视为无价');
    // carryDays = -1 时不限制
    assert.ok(poolCurrentPoint([[DAY0, 1000, 0]], nowDay, -1), 'carryDays=-1 应无限延续');
});

test('poolCurrentPoint：忽略未来日期的点', () => {
    assert.equal(poolCurrentPoint([[DAY0 + 5, 1000, 0]], DAY0), null, '未来的点不能当当前价');
});

// ============================================================
// ④ 覆盖 / 新低 / 市值
// ============================================================

test('poolComputeCoverage：当日有价物品数 / 总数', () => {
    const seriesMap = asMap({
        A: [[DAY0, 1000, 1]],
        B: [[DAY0, 2000, 1]],
        C: [[DAY0 - 30, 3000, 1]],   // 太久远，无有效当前价
    });
    const r = poolComputeCoverage(seriesMap, DAY0);
    assert.equal(r.priced, 2);
    assert.equal(r.total, 3);
});

test('poolComputeRecordLows：当前价触及窗口最低价才算新低', () => {
    const seriesMap = asMap({
        HIT: [[DAY0, 1000, 1], [DAY0 + 1, 900, 1], [DAY0 + 2, 900, 1]],
        MISS: [[DAY0, 1000, 1], [DAY0 + 1, 900, 1], [DAY0 + 2, 950, 1]],
    });
    const hits = poolComputeRecordLows(seriesMap, 30, DAY0 + 2);
    assert.equal(hits.length, 1, '只有真正触及新低的物品才算');
    assert.equal(hits[0].key, 'HIT');
    assert.equal(hits[0].price, 900);
    assert.equal(hits[0].low, 900);
});

test('poolComputeRecordLows：容差 0.5% 内视为持平', () => {
    // 窗口最低 900，当前价 904 → 904 <= 900×1.005 = 904.5 → 算新低
    const hit = asMap({ A: [[DAY0, 900, 1], [DAY0 + 1, 904, 1]] });
    assert.equal(poolComputeRecordLows(hit, 30, DAY0 + 1).length, 1);
    // 窗口最低 900，当前价 905 → 905 > 904.5 → 超出容差，不算
    const miss = asMap({ A: [[DAY0, 900, 1], [DAY0 + 1, 905, 1]] });
    assert.equal(poolComputeRecordLows(miss, 30, DAY0 + 1).length, 0, '905 超出容差不算新低');
});

test('poolComputeValue：市值 = 当前价 × 数量', () => {
    const seriesMap = asMap({ A: [[DAY0, 1000, 1]], B: [[DAY0, 2500, 1]] });
    const itemsMap = new Map([['A', { qty: 3 }], ['B', { qty: 2 }]]);
    const r = poolComputeValue(seriesMap, itemsMap, DAY0);
    assert.equal(r.cents, 1000 * 3 + 2500 * 2);
    assert.equal(r.priced, 2);
    assert.equal(r.count, 5);
});

// ============================================================
// ⑤ 指数日序列
// ============================================================

test('poolComputeIndexSeries：基期固定，逐日变化只反映价格', () => {
    // A: 第 0 天 1000，第 1 天 1100；B: 第 0 天 1000，第 1 天 900
    const seriesMap = asMap({
        A: [[DAY0, 1000, 10], [DAY0 + 1, 1100, 0]],
        B: [[DAY0, 1000, 10], [DAY0 + 1, 900, 0]],
    });
    const out = poolComputeIndexSeries(seriesMap, 30, DAY0 + 1);
    assert.equal(out.length, 2);
    assert.equal(out[0][0], DAY0);
    assert.ok(Math.abs(out[0][1] - 100) < 1e-9, '基期日指数应为 100');
    assert.ok(Math.abs(out[1][1] - 100) < 1e-9, '等权等幅涨跌应回到 100');
    assert.equal(out[1][2], true, '有数据的点应标记 hasData');
});

test('poolComputeIndexSeries：单边上涨应高于 100', () => {
    const seriesMap = asMap({ A: [[DAY0, 1000, 10], [DAY0 + 1, 1200, 0]] });
    const out = poolComputeIndexSeries(seriesMap, 30, DAY0 + 1);
    assert.ok(Math.abs(out[1][1] - 120) < 1e-9, `应等于 120，实际 ${out[1][1]}`);
});

test('poolComputeIndexSeries：无有效基期返回空数组', () => {
    assert.deepEqual(plain(poolComputeIndexSeries(new Map(), 30, DAY0)), []);
});

// ============================================================
// ⑥ 分组聚合
// ============================================================

test('poolGroupStats：按品类分组并各自算指数', () => {
    const itemsMap = new Map([
        ['A', { appid: '730', hashName: 'A', name: 'A', game: 'CS2', kind: '武器箱', qty: 1 }],
        ['B', { appid: '730', hashName: 'B', name: 'B', game: 'CS2', kind: '武器箱', qty: 1 }],
        ['C', { appid: '570', hashName: 'C', name: 'C', game: 'DOTA2', kind: '贴纸', qty: 1 }],
    ]);
    const seriesMap = asMap({
        A: [[DAY0, 1000, 10], [DAY0 + 1, 1200, 0]],
        B: [[DAY0, 1000, 10], [DAY0 + 1, 1200, 0]],
        C: [[DAY0, 1000, 10], [DAY0 + 1, 800, 0]],
    });
    const groups = poolGroupStats(itemsMap, seriesMap, 'kind', 30, DAY0 + 1);
    assert.equal(groups.length, 2);

    const box = groups.find((g) => g.name === '武器箱');
    const sticker = groups.find((g) => g.name === '贴纸');
    assert.equal(box.count, 2);
    assert.ok(Math.abs(box.index - 120) < 1e-9, `武器箱组指数应为 120，实际 ${box.index}`);
    assert.ok(Math.abs(sticker.index - 80) < 1e-9, `贴纸组指数应为 80，实际 ${sticker.index}`);
    assert.equal(box.valueCents, 1200 + 1200);
});

test('poolGroupStats：按游戏分组', () => {
    const itemsMap = new Map([
        ['A', { appid: '730', hashName: 'A', name: 'A', game: 'CS2', kind: '武器箱', qty: 1 }],
        ['C', { appid: '570', hashName: 'C', name: 'C', game: 'DOTA2', kind: '贴纸', qty: 1 }],
    ]);
    const seriesMap = asMap({
        A: [[DAY0, 1000, 1], [DAY0 + 1, 1100, 0]],
        C: [[DAY0, 1000, 1], [DAY0 + 1, 900, 0]],
    });
    const groups = poolGroupStats(itemsMap, seriesMap, 'game', 30, DAY0 + 1);
    assert.equal(groups.length, 2);
    assert.ok(groups.some((g) => g.name === 'CS2'));
    assert.ok(groups.some((g) => g.name === 'DOTA2'));
});

test('poolGroupIndexByDay：每个分组一条逐日指数', () => {
    const groups = [{
        name: 'G', series: new Map([['A', [[DAY0, 1000, 1], [DAY0 + 1, 1100, 0]]]]),
    }];
    const byDay = poolGroupIndexByDay(groups, 30, DAY0 + 1);
    const m = byDay.get('G');
    assert.ok(m.has(DAY0));
    assert.ok(Math.abs(m.get(DAY0 + 1) - 110) < 1e-9);
});

// ============================================================
// ⑦ 合并与切片
// ============================================================

test('poolMergeSeries：同一天以新数据为准，且保持升序', () => {
    const merged = poolMergeSeries(
        [[DAY0, 1000, 1], [DAY0 + 1, 2000, 1]],
        [[DAY0 + 1, 2500, 5], [DAY0 + 2, 3000, 1]]
    );
    assert.deepEqual(plain(merged), [[DAY0, 1000, 1], [DAY0 + 1, 2500, 5], [DAY0 + 2, 3000, 1]]);
});

test('poolMergeSeries：空历史也能接上新数据', () => {
    assert.deepEqual(plain(poolMergeSeries(null, [[DAY0, 100, 1]])), [[DAY0, 100, 1]]);
    assert.deepEqual(plain(poolMergeSeries([], [])), []);
});

test('poolSlice：按窗口裁剪', () => {
    const series = [[DAY0, 1, 0], [DAY0 + 2, 2, 0], [DAY0 + 4, 3, 0]];
    assert.deepEqual(plain(poolSlice(series, 3, DAY0 + 4).map((p) => p[0])), [DAY0 + 2, DAY0 + 4]);
    assert.deepEqual(plain(poolSlice(series, Infinity, DAY0 + 4).map((p) => p[0])), [DAY0, DAY0 + 2, DAY0 + 4]);
});

test('poolVolume：窗口成交量合计', () => {
    assert.equal(poolVolume([[1, 2, 3], [2, 4, 5]]), 8);
    assert.equal(poolVolume([]), 0);
});

test('poolDayIndex：时间戳折天序号', () => {
    assert.equal(poolDayIndex(0), 0);
    assert.equal(poolDayIndex(86400000 - 1), 0);
    assert.equal(poolDayIndex(86400000), 1);
});
