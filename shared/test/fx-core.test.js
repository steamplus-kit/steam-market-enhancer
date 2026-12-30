'use strict';
/**
 * fx-core.lib.js 单元测试（node:test，零依赖）
 * 运行：node --test shared/test/fx-core.test.js
 *
 * 覆盖：交叉表折算（含查询币种缺席坑）、payload 新鲜度闸门（2022 陈旧数据必须被拒）、
 *      源降级、TTL 缓存不打网络、双锚点互不污染、快照/他脚本救援、手动汇率、方向自洽。
 */

const test = require('node:test');
const assert = require('node:assert');
const FxCore = require('../fx-core.lib.js');

const DAY = 24 * 3600 * 1000;

// 真实抓样（2026-11-05，裁剪）
const CROSS_SAMPLE = {
    EUR: { CNY: 7.48817 },
    INR: { CNY: 0.070657 },
    UAH: { CNY: 0.146468 },
    USD: { CNY: 6.6692 },
};
// 夹具里的牌价日期必须跟着「今天」走：即期牌价闸门只容忍 5 天，
// 写死日期过了日子整组用例会集体变红（2026-11-11 实测：写死 2026-11-04
// 的夹具从当天起全被判"陈旧"，连"旧域名兜底"那种用例也一起挂）。
const daysAgo = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const FRANK_SAMPLE = { base: 'USD', date: daysAgo(1), rates: { CNY: 7.10, EUR: 0.91, INR: 84.0, UAH: 41.2 } };
const JSDELIVR_SAMPLE = { date: daysAgo(1), usd: { cny: 7.10, eur: 0.91, inr: 84.0, uah: 41.2 } };
const ERAPI_FRESH = { time_last_update_unix: Math.floor(Date.now() / 1000) - 1000, rates: { USD: 1, CNY: 7.10, EUR: 0.91 } };
const ERAPI_STALE_2022 = { time_last_update_unix: 1652054552, rates: { USD: 1, CNY: 6.70, EUR: 0.949 } };

function makeHarness(opts) {
    opts = opts || {};
    const store = new Map(Object.entries(opts.gm || {}));
    const routes = opts.routes || {}; // url 子串 → data | Error
    const calls = [];
    let now = opts.now !== undefined ? opts.now : Date.now();
    const core = FxCore.create({
        now: () => now,
        gmGet: (k, d) => (store.has(k) ? store.get(k) : d),
        gmSet: (k, v) => { store.set(k, v); },
        fetchJson: (url) => {
            calls.push(url);
            for (const key of Object.keys(routes)) {
                if (url.indexOf(key) >= 0) {
                    const hit = routes[key];
                    if (hit instanceof Error) return Promise.reject(hit);
                    return Promise.resolve(hit);
                }
            }
            return Promise.reject(new Error('unmocked: ' + url));
        },
        log: () => {},
    });
    return {
        core, calls, store,
        advance: (ms) => { now += ms; },
        setNow: (t) => { now = t; },
    };
}

test('ratesFromCross：折成 USD 枢纽表并补上查询币种自己', () => {
    const rates = FxCore.ratesFromCross(CROSS_SAMPLE, 'CNY');
    assert.equal(rates.USD, 1);
    assert.ok(Math.abs(rates.CNY - 6.6692) < 1e-9);
    assert.ok(Math.abs(rates.INR - 6.6692 / 0.070657) < 1e-6);
    // 缺 USD 基准/空输入 → null，不硬凑
    assert.equal(FxCore.ratesFromCross({ INR: { CNY: 0.07 } }, 'CNY'), null);
    assert.equal(FxCore.ratesFromCross(null, 'CNY'), null);
    assert.equal(FxCore.ratesFromCross({}, 'CNY'), null);
});

test('即期源：Frankfurter 新鲜数据正常，且键表为 USD 基准', async () => {
    const h = makeHarness({ routes: { 'frankfurter.dev': FRANK_SAMPLE, 'augmentedsteam': CROSS_SAMPLE } });
    const mem = await h.core.load();
    assert.ok(mem.spot, 'spot 锚点有值');
    assert.equal(mem.spot.source, 'frankfurter');
    assert.equal(mem.spot.rates.USD, 1);
    assert.ok(Math.abs(mem.spot.rates.CNY - 7.10) < 1e-9);
    assert.ok(mem.steam, 'steam 锚点有值');
    assert.equal(mem.steam.source, 'augmented');
    assert.ok(Math.abs(mem.steam.rates.CNY - 6.6692) < 1e-9);
});

test('Frankfurter 新域名（.dev）挂掉 → 旧域名（.app）兜底', async () => {
    // 2026-11-06 实测：api.frankfurter.app 已 301 到 api.frankfurter.dev/v1/latest。
    // 主源直连新域名，旧域名留作兜底 —— 不能因为主源挂了就整条 spot 锚死掉。
    const h = makeHarness({
        routes: {
            'frankfurter.dev': new Error('down'),
            'frankfurter.app': FRANK_SAMPLE,
            'augmentedsteam': CROSS_SAMPLE,
        },
    });
    const mem = await h.core.load();
    assert.ok(mem.spot, '旧域名应兜住');
    assert.equal(mem.spot.source, 'frankfurter-legacy');
    assert.ok(Math.abs(mem.spot.rates.CNY - 7.10) < 1e-9);
});

test('宽表模式：逐币种合并多个源，先到的源优先，后来者只补缺的币种', async () => {
    // 背景：ECB(frankfurter) 只有 ~30 个币种，RUB/TRY/UAH/VND/PHP/NOK/SEK/PLN 全都没有；
    // 只取第一个成功的源 → 这些币种一个都拿不到。宽表模式把各源合并。
    const store = new Map();
    const core = FxCore.create({
        now: () => Date.now(),
        gmGet: (k, d) => (store.has(k) ? store.get(k) : d),
        gmSet: (k, v) => { store.set(k, v); },
        fetchJson: (url) => {
            if (url.indexOf('frankfurter.dev') >= 0) {
                return Promise.resolve({ base: 'USD', date: daysAgo(1), rates: { CNY: 7.10, EUR: 0.91 } });
            }
            if (url.indexOf('cdn.jsdelivr.net') >= 0) {
                return Promise.resolve({ date: daysAgo(1), usd: { cny: 7.11, eur: 0.90, rub: 80.5, uah: 41.2 } });
            }
            if (url.indexOf('augmentedsteam') >= 0) return Promise.resolve(CROSS_SAMPLE);
            return Promise.reject(new Error('unmocked: ' + url));
        },
        log: () => {},
        wideTable: true,
    });
    const mem = await core.load();
    assert.ok(mem.spot, '宽表模式也要拿到 spot');
    assert.equal(mem.spot.merged, true);
    assert.ok(mem.spot.source.indexOf('merged:') === 0, 'source 标记为 merged:');
    assert.ok(Math.abs(mem.spot.rates.CNY - 7.10) < 1e-9, 'CNY 取先到的 frankfurter（7.10），不是 jsdelivr 的 7.11');
    assert.ok(Math.abs(mem.spot.rates.RUB - 80.5) < 1e-9, 'RUB 只在 jsdelivr 里有 → 由宽表补上');
    assert.ok(Math.abs(mem.spot.rates.EUR - 0.91) < 1e-9, 'EUR 取先到的 frankfurter（0.91）');
});

test('er-api 2022 陈旧数据：即使 HTTP 200 + success 形状也必须拒绝并降级', async () => {
    const h = makeHarness({
        routes: {
            'frankfurter.app': new Error('down'),
            'cdn.jsdelivr.net': new Error('down'),
            'open.er-api.com': ERAPI_STALE_2022,
            'augmentedsteam': CROSS_SAMPLE,
        },
    });
    const mem = await h.core.load();
    assert.equal(mem.spot, null, '三个即期源都不可用（er-api 因陈旧被拒）→ spot null，不许用 2022 的 6.70');
    const staleWarn = mem.warnings.find(w => w.source === 'erapi' && w.reason === 'stale');
    assert.ok(staleWarn, 'warnings 里点名 erapi stale');
    assert.ok(Math.abs(h.calls.filter(u => u.indexOf('open.er-api.com') >= 0).length - 1) === 0, 'er-api 只试一次');
});

test('Frankfurter 陈旧（>5天）→ 继续降级到 jsDelivr', async () => {
    const oldFrank = Object.assign({}, FRANK_SAMPLE, { date: daysAgo(9) });
    const h = makeHarness({
        now: Date.now(),
        routes: { 'frankfurter.dev': oldFrank, 'cdn.jsdelivr.net': JSDELIVR_SAMPLE, 'augmentedsteam': CROSS_SAMPLE },
    });
    const mem = await h.core.load();
    assert.equal(mem.spot.source, 'jsdelivr', '降级到 jsdelivr');
    assert.equal(mem.spot.rates.USD, 1);
    assert.ok(mem.warnings.some(w => w.source === 'frankfurter' && w.reason === 'stale'));
});

test('er-api 新鲜数据（小延迟）可用，且排在第三顺位', async () => {
    const h = makeHarness({
        routes: {
            'frankfurter.app': new Error('x'),
            'cdn.jsdelivr.net': new Error('x'),
            'open.er-api.com': ERAPI_FRESH,
            'augmentedsteam': CROSS_SAMPLE,
        },
    });
    const mem = await h.core.load();
    assert.equal(mem.spot.source, 'erapi');
    assert.ok(Math.abs(mem.spot.rates.CNY - 7.10) < 1e-9);
});

test('TTL 缓存命中：不打网络', async () => {
    const h = makeHarness({ routes: { 'frankfurter.app': FRANK_SAMPLE, 'augmentedsteam': CROSS_SAMPLE } });
    await h.core.load();
    assert.ok(h.calls.length >= 2);
    h.calls.length = 0;
    h.advance(10 * 60 * 1000); // 10 分钟后
    await h.core.load();
    assert.equal(h.calls.length, 0, 'TTL 内零请求（GM 缓存路径）');
});

test('force=true 强刷无视 TTL', async () => {
    const h = makeHarness({ routes: { 'frankfurter.app': FRANK_SAMPLE, 'augmentedsteam': CROSS_SAMPLE } });
    await h.core.load();
    h.calls.length = 0;
    await h.core.load(true);
    assert.ok(h.calls.length >= 2);
});

test('双锚点互不污染：spot 全挂不影响 steam，反之亦然', async () => {
    const h = makeHarness({
        routes: {
            'frankfurter.app': new Error('x'),
            'cdn.jsdelivr.net': new Error('x'),
            'open.er-api.com': new Error('x'),
            'augmentedsteam': CROSS_SAMPLE,
        },
    });
    const mem = await h.core.load();
    assert.equal(mem.spot, null);
    assert.ok(mem.steam);
    assert.ok(mem.warnings.some(w => w.anchor === 'spot' && w.reason === 'unavailable'));
});

test('网络全挂 → 自己的无 TTL 快照兜底，时间戳如实保留', async () => {
    const yesterday = Date.now() - DAY;
    const h = makeHarness({
        gm: {
            fxcore_snap_v1: {
                ts: yesterday,
                spot: { rates: { USD: 1, CNY: 7.05, EUR: 0.9 }, ts: yesterday, source: 'frankfurter' },
                steam: { rates: { USD: 1, CNY: 6.60, EUR: 0.89 }, ts: yesterday, source: 'augmented' },
            },
        },
        routes: {
            'frankfurter.app': new Error('x'), 'cdn.jsdelivr.net': new Error('x'),
            'open.er-api.com': new Error('x'), 'augmentedsteam': new Error('x'),
        },
    });
    const mem = await h.core.load();
    assert.ok(mem.spot);
    assert.ok(mem.steam);
    assert.equal(mem.spot.rates.CNY, 7.05);
    assert.equal(mem.spot.ts, yesterday, '快照时间不许被刷新成现在');
});

test('网络全挂且无自身快照 → 读他脚本（swe/spc）快照救援并点名', async () => {
    const oldTs = Date.now() - 3 * DAY;
    const h = makeHarness({
        gm: { swe_fx_snap_v1: { rates: { USD: 1, CNY: 7.00, EUR: 0.9 }, ts: oldTs, base: 'USD' } },
        routes: {
            'frankfurter.app': new Error('x'), 'cdn.jsdelivr.net': new Error('x'),
            'open.er-api.com': new Error('x'), 'augmentedsteam': new Error('x'),
        },
    });
    const mem = await h.core.load();
    assert.ok(mem.spot, 'spot 被 swe 快照救起');
    assert.equal(mem.spot.source, 'snapshot:swe_fx_snap_v1');
    assert.ok(mem.warnings.some(w => w.reason === 'rescue'));
});

test('网络全挂且无任何快照 → 锚点 null，绝不硬凑表', async () => {
    const h = makeHarness({
        routes: {
            'frankfurter.app': new Error('x'), 'cdn.jsdelivr.net': new Error('x'),
            'open.er-api.com': new Error('x'), 'augmentedsteam': new Error('x'),
        },
    });
    const mem = await h.core.load();
    assert.equal(mem.spot, null);
    assert.equal(mem.steam, null);
});

test('成功取数后写 TTL 缓存与快照（含两个锚点各自的桶）', async () => {
    const h = makeHarness({ routes: { 'frankfurter.app': FRANK_SAMPLE, 'augmentedsteam': CROSS_SAMPLE } });
    await h.core.load();
    assert.ok(h.store.has('fxcore_spot_v1'));
    assert.ok(h.store.has('fxcore_steam_v1'));
    const snap = h.store.get('fxcore_snap_v1');
    assert.ok(snap.spot && snap.steam);
});

test('convert：USD 枢纽方向自洽，INR→CNY 与交叉表原关系一致', () => {
    const rates = FxCore.ratesFromCross(CROSS_SAMPLE, 'CNY');
    assert.ok(Math.abs(FxCore.create({}).convert(1, 'INR', 'CNY', rates) - 0.070657) < 1e-9);
    assert.ok(Math.abs(FxCore.create({}).convert(100, 'USD', 'CNY', rates) - 666.92) < 1e-6);
    assert.equal(FxCore.create({}).convert(100, 'USD', 'CNY', null), null);
    assert.equal(FxCore.create({}).convert('x', 'USD', 'CNY', rates), null);
});

test('cnyPerUnit：方向固定为「1 单位外币 = ? CNY」', () => {
    const rates = FxCore.ratesFromCross(CROSS_SAMPLE, 'CNY');
    const fx = FxCore.create({});
    assert.equal(fx.cnyPerUnit('CNY', rates), 1);
    assert.equal(fx.cnyPerUnit('RMB', rates), 1);
    assert.ok(Math.abs(fx.cnyPerUnit('USD', rates) - 6.6692) < 1e-9);
    assert.equal(fx.cnyPerUnit('XYZ', rates), null);
    assert.equal(fx.cnyPerUnit('USD', null), null);
});

test('applyManualRate：购汇成本写表、原值不改、非法值拒绝', () => {
    const rates = FxCore.ratesFromCross(CROSS_SAMPLE, 'CNY');
    const fx = FxCore.create({});
    const r = fx.applyManualRate(rates, { currency: 'CNY', per: 'usd', value: 7.20 });
    assert.equal(r.ok, true);
    assert.equal(r.rates.CNY, 7.20);
    assert.equal(rates.CNY, 6.6692, '原表不被修改');
    assert.equal(fx.applyManualRate(rates, { currency: 'CNY', per: 'usd', value: 0 }).ok, false);
    assert.equal(fx.applyManualRate(rates, { currency: 'CNY', per: 'usd', value: 'abc' }).ok, false);
    assert.equal(fx.applyManualRate(rates, null).ok, false);
    assert.equal(fx.applyManualRate(null, { currency: 'CNY', per: 'usd', value: 7 }).ok, false);
    // per='cur'：1 CNY = 0.1385 USD → 1 USD = 7.2202... CNY
    const r2 = fx.applyManualRate(rates, { currency: 'CNY', per: 'cur', value: 0.1385 });
    assert.ok(Math.abs(r2.rates.CNY - 1 / 0.1385) < 1e-6);
});
