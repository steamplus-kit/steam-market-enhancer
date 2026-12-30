'use strict';
/**
 * topup-quote.lib.js 单元测试（node:test，零依赖）
 * 运行：node --test shared/test/topup-quote.test.js
 *
 * 夹具：2026-11-05 某 Steam 充值报价群的真实报价原文（截图）。
 * 覆盖：报价归一化、三锚点对比、色带边界、到账率期望成本/平衡到账率/风险档、
 *       群文本解析（独立数字行/混充歧义/到账区间挂载/89折/500R=472/防误判）、反算。
 */

const test = require('node:test');
const assert = require('node:assert');
const TQ = require('../topup-quote.lib.js');
const FxCore = require('../fx-core.lib.js');

// 2026-11-05 真实牌价折算出的 USD 枢纽表
const STEAM = FxCore.ratesFromCross({
    EUR: { CNY: 7.48817 }, INR: { CNY: 0.070657 },
    UAH: { CNY: 0.146468 }, USD: { CNY: 6.6692 },
}, 'CNY');
const SPOT = { USD: 1, CNY: 7.10, EUR: 0.91, INR: 84.0, UAH: 41.2 };
const TABLES = { spot: SPOT, steam: STEAM };

const SCREENSHOT_TEXT = [
    '#【蒸汽steam专区】',
    '【排队慢充】大额300美金以上起充',
    '590',
    '【快充]混充】欧元/多币种/到账非整数600',
    '【快充】纯美金冲整 610',
    '【steam充值受限地区】',
    '①乌克兰/印度 600',
    '（下单100刀只能到70~100之间，未到账部分退款）',
    '②国区到账500R=472',
    '【steam市场余额】 89折到账',
].join('\n');

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-6), `期望 ${b}，实际 ${a}`);

// ==================== normalize ====================
test('normalize：三种口径与非法输入', () => {
    assert.equal(TQ.normalize(null), null);
    assert.equal(TQ.normalize({ kind: 'per', pay: 0 }), null);
    assert.equal(TQ.normalize({ kind: 'factor', pay: 1.2, factor: 1.2 }), null, '折扣不能 >1');
    const per = TQ.normalize({ kind: 'per', pay: 600 });
    assert.equal(per.face, 100);
    assert.equal(per.ccy, 'USD');
    const same = TQ.normalize({ kind: 'same', face: 500, pay: 472 });
    assert.equal(same.ccy, 'CNY');
    const fac = TQ.normalize({ kind: 'factor', pay: 0.89, factor: 0.89 });
    assert.equal(fac.face, 1);
    assert.equal(TQ.normalize({ kind: 'per', pay: 600, arriveExp: 85 }).arriveExp, 0.85, '百分数到账率自动归一');
});

// ==================== evaluate：截图六条报价 ====================
test('慢充 590/100刀：隐含 5.90，Steam 比例 0.885 → 黄带', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'per', pay: 590, label: '慢充' }), TABLES);
    near(r.rImpl, 5.9);
    near(r.steam.ratio, 5.9 / 6.6692, 1e-6);
    near(r.spot.ratio, 5.9 / 7.10, 1e-6);
    assert.equal(r.band.id, 'yellow');
    assert.equal(r.band.basis, 'steam');
    near(r.steam.fair, 666.92, 1e-2);
    near(r.steam.diff, -76.92, 1e-2);
});

test('纯美金 610：黄带上沿；牌价口径已低于 0.85（锚点差异要分开展示）', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'per', pay: 610 }), TABLES);
    near(r.steam.ratio, 6.1 / 6.6692, 1e-6);
    assert.equal(r.band.id, 'yellow');
    near(r.spot.ratio, 6.1 / 7.1, 1e-6);
});

test('色带边界：0.93 绿 / 0.85 红黄分界 / 1.0 灰', () => {
    const mk = (pay) => TQ.evaluate(TQ.normalize({ kind: 'per', pay: pay }), TABLES);
    near(mk(666.92 * 0.93).rImpl / 6.6692, 0.93, 1e-9);
    assert.equal(mk(666.92 * 0.93).band.id, 'green');
    assert.equal(mk(666.92 * 0.95).band.id, 'green');
    assert.equal(mk(666.92 * 0.88).band.id, 'yellow');
    assert.equal(mk(666.92 * 0.85).band.id, 'yellow', '0.85 含在黄带');
    assert.equal(mk(666.92 * 0.849).band.id, 'red');
    assert.equal(mk(700).band.id, 'gray');
});

test('国区 500R=472：同币口径 0.944 → 绿带（临界），不经过汇率表', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'same', face: 500, pay: 472 }), TABLES);
    near(r.rImpl, 0.944, 1e-9);
    near(r.steam.ratio, 0.944, 1e-9);
    near(r.spot.ratio, 0.944, 1e-9);
    assert.equal(r.band.id, 'green');
});

test('89折挂刀：factor 口径 0.89 → 黄带', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'factor', pay: 0.89, factor: 0.89 }), TABLES);
    near(r.rImpl, 0.89);
    assert.equal(r.band.id, 'yellow');
});

test('乌/印区 600 + 到账70~100：期望成本贵 5.8%，平衡到账率 89.97%，风险 mid', () => {
    const q = TQ.normalize({ kind: 'per', pay: 600, arriveLo: 0.7, arriveHi: 1, arriveExp: 0.85 });
    const r = TQ.evaluate(q, TABLES);
    assert.ok(r.arrival, '应有到账率评估');
    near(r.arrival.effRateExp, 600 / 85, 1e-6);
    near(r.arrival.effSteam.exp, (600 / 85) / 6.6692, 1e-4);
    assert.ok(r.arrival.effSteam.exp > 1.05, '期望到账 85 时实际比 Steam 价贵 5%+');
    // 区间：到 100 → 6.0 比例；到 70 → 8.571 比例
    near(r.arrival.effSteam.lo, 6.0 / 6.6692, 1e-4);
    near(r.arrival.effSteam.hi, (600 / 70) / 6.6692, 1e-4);
    near(r.arrival.breakEvenSteam, 600 / (100 * 6.6692), 1e-4);
    near(r.arrival.breakEvenSpot, 600 / (100 * 7.10), 1e-4);
    assert.ok(Math.abs(r.arrival.breakEvenSteam - 0.8997) < 0.001);
    assert.equal(r.arrival.risk, 'mid', '平衡到账率 0.90 → mid（到账不足 90 刀必亏）');
});

test('到账率极差（平衡到账率≥0.95）→ high 风险', () => {
    const q = TQ.normalize({ kind: 'per', pay: 660, arriveLo: 0.7, arriveHi: 1, arriveExp: 0.85 });
    const r = TQ.evaluate(q, TABLES);
    assert.equal(r.arrival.risk, 'high');
});

test('无到账率信息 → arrival 为 null；无任何汇率表 → band unknown', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'per', pay: 600 }), TABLES);
    assert.equal(r.arrival, null);
    const noFx = TQ.evaluate(TQ.normalize({ kind: 'per', pay: 600, ccy: 'USD' }), {});
    assert.equal(noFx.band.id, 'unknown');
    assert.equal(noFx.steam, null);
});

test('未知币种：锚点行返回 null，不猜数', () => {
    const r = TQ.evaluate(TQ.normalize({ kind: 'per', pay: 600, ccy: 'ZZZ' }), TABLES);
    assert.equal(r.steam, null);
    assert.equal(r.spot, null);
    assert.equal(r.band.id, 'unknown');
});

// ==================== parseQuoteText：截图夹具 ====================
test('截图原文解析出 6 条报价，口径/置信度/到账区间正确', () => {
    const qs = TQ.parseQuoteText(SCREENSHOT_TEXT);
    assert.equal(qs.length, 6, JSON.stringify(qs.map(q => [q.label, q.payCny, q.ccy])));

    const byPay = (p) => qs.filter(q => q.payCny === p);
    const slow = qs[0];
    assert.equal(slow.payCny, 590);
    assert.equal(slow.ccy, 'USD');
    assert.equal(slow.kind, 'per');
    assert.equal(slow.confidence, 'hi', '上文「300美金」给定 USD 口径');
    assert.ok(/慢充/.test(slow.label));

    const mixed = byPay(600).find(q => q.altCcy === 'EUR');
    assert.ok(mixed, '混充欧元行存在且标 altCcy=EUR');
    assert.equal(mixed.ccy, 'USD', '混充按美金名义口径');
    assert.equal(mixed.confidence, 'lo', '混充必须低置信度');

    const pure = qs.find(q => /纯美金|快充/.test(q.label) && q.payCny === 610);
    assert.ok(pure);
    assert.equal(pure.ccy, 'USD');

    const ua = qs.find(q => q.arriveLo === 0.7 && q.arriveHi === 1);
    assert.ok(ua, '70~100 区间挂到乌克兰/印度那条 600 上');
    assert.equal(ua.payCny, 600);
    assert.equal(ua.arriveExp, 0.85, '期望到账率默认取区间中点');
    assert.equal(ua.confidence, 'lo', '区域口径低置信度');

    const same = qs.find(q => q.kind === 'same');
    assert.ok(same);
    assert.equal(same.face, 500);
    assert.equal(same.payCny, 472);

    const fac = qs.find(q => q.kind === 'factor');
    assert.ok(fac);
    near(fac.payCny, 0.89, 1e-9);
});

test('解析防误判：纯聊天/无关数字不产出报价', () => {
    assert.equal(TQ.parseQuoteText('今天天气不错').length, 0);
    assert.equal(TQ.parseQuoteText('784条新消息').length, 0);
    // 到账说明行单独出现、前面没有报价 → 不凭空造一条
    assert.equal(TQ.parseQuoteText('下单100刀只能到70~100之间').length, 0);
});

test('解析：8.9折 / 全角等号 / 独立成行报价', () => {
    const a = TQ.parseQuoteText('【余额】8.9折');
    assert.equal(a.length, 1);
    near(a[0].payCny, 0.89, 1e-9);
    const b = TQ.parseQuoteText('国区 500R＝472');
    assert.equal(b.length, 1);
    assert.equal(b[0].kind, 'same');
    assert.equal(b[0].payCny, 472);
    const c = TQ.parseQuoteText('【快充】欧元100欧\n640');
    assert.equal(c.length, 1);
    assert.equal(c[0].ccy, 'EUR');
    assert.equal(c[0].payCny, 640);
});

test('解析结果可直接喂给 evaluate（端到端）', () => {
    const qs = TQ.parseQuoteText(SCREENSHOT_TEXT);
    const rs = qs.map(q => TQ.evaluate(q, TABLES));
    assert.equal(rs.length, 6);
    assert.ok(rs.every(r => r && r.rImpl > 0));
    const ua = rs.find(r => r.arrival && r.arrival.breakEvenSteam > 0.89);
    assert.ok(ua);
});

// ==================== payable 反算 ====================
test('payable：按锚点反算应付人民币', () => {
    const p1 = TQ.payable(300, 'USD', STEAM);
    near(p1.cny, 300 * 6.6692, 1e-2);
    const p2 = TQ.payable(100, 'EUR', STEAM);
    near(p2.rate, 7.48817, 1e-4);
    near(p2.cny, 748.817, 1e-2);
    assert.equal(TQ.payable(0, 'USD', STEAM), null);
    assert.equal(TQ.payable(100, 'ZZZ', STEAM), null);
    assert.equal(TQ.payable(100, 'USD', null), null);
});
