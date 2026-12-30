'use strict';
/**
 * v2.2.4 挂刀比价 —— 悠悠有品在售列表解析（离线测试）
 *
 * 零外部依赖，`node --test test/test-ratio-uuyp.js` 即可。
 *
 * 覆盖两个层次（都从 steam-market-enhancer.user.js 里**切出真实实现**，不复制粘贴）：
 *   ① 纯计算层：ratioNum / ratioSteamPriceDivergence
 *   ② 解析层：ratioFetchUuyp（用 gmPostJson 桩件喂真实抓取并脱敏后的响应）
 *
 * 为什么值得测（这版修的就是两个静默错值）：
 *   ① 「在售」列在悠悠有品那格填的是 prices.length ——「我取的前 10 档里有几条合法价格」，
 *      跟 BUFF 的 total_count（真实在售数）根本不是一个口径。实测真实在售 11492 件，
 *      旧实现只显示 ≤10，**同一个数字，用户看不出它是假的**。
 *   ② 平台标的 Steam 价（TemplateInfo.SteamPrice）是平台自己缓存的价，**偏旧**。
 *      实测 204.10 vs Steam 实测中位 210.32 = -2.96%。它不能当锚点，
 *      但必须如实显示出来，否则用户会以为脚本的挂刀比例算错了。
 *
 * 夹具说明（test/fixtures/uuyp-sell-order.json）：
 *   2026-11-11 真实抓取，AK-47 | Redline (Field-Tested)（悠悠有品 templateId=1414）。
 *   ★ 已由 test/gen-ratio-fixture.js 脱敏：卖家的 UserId / UserNickName / UserAvatar /
 *     SteamId / CommodityNo 全部抹掉，只留脚本真正会读的字段。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SCRIPT_SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'uuyp-sell-order.json'), 'utf8'));

// ============================================================
// 抽取实现
// ============================================================

/** 截取两个标记注释之间的源码 */
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

/**
 * 切出一个函数（字符串/注释感知的花括号配平）。
 * 比朴素的 `{`/`}` 计数稳：函数体里的字符串若含花括号不会把边界数歪。
 */
function extractFunction(src, name) {
    const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
    const m = re.exec(src);
    if (!m) throw new Error('未找到函数: ' + name);
    let i = m.index;
    let depth = 0;
    let started = false;
    let quote = null;
    while (i < src.length) {
        const ch = src[i];
        if (quote) {
            if (ch === '\\') { i += 2; continue; }
            if (ch === quote) quote = null;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; i++; continue; }
        if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
        if (ch === '/' && src[i + 1] === '*') {
            i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') {
            depth--;
            if (started && depth === 0) { i++; break; }
        }
        i++;
    }
    return src.slice(m.index, i);
}

const PURE_LAYER = extractBetween(
    SCRIPT_SRC,
    '// ===== v2.2.4 挂刀比价纯计算层开始 =====',
    '// ===== v2.2.4 挂刀比价纯计算层结束 ====='
);
const FETCH_FN = extractFunction(SCRIPT_SRC, 'ratioFetchUuyp');

/** 建一个只含纯计算层 + ratioFetchUuyp 的沙箱；gmPostJson 由测试注入 */
function makeSandbox() {
    const sandbox = {
        console, JSON, Math, Number, String, Object, Array, Boolean,
        parseFloat, parseInt, isFinite, isNaN, Date,
    };
    vm.createContext(sandbox);
    vm.runInContext(PURE_LAYER + '\n' + FETCH_FN, sandbox, { filename: 'ratio-uuyp.js' });
    return sandbox;
}

const sb = makeSandbox();
const { ratioNum, ratioSteamPriceDivergence } = sb;
const ratioFetchUuyp = sb.ratioFetchUuyp;

/** 用桩件替换 gmPostJson，返回解析结果 */
async function fetchWith(response) {
    const calls = [];
    sb.gmPostJson = async (url, body, timeout) => {
        calls.push({ url, body, timeout });
        if (response instanceof Error) throw response;
        return response;
    };
    const out = await ratioFetchUuyp(1414);
    return { out, calls };
}

// ============================================================
// ① 纯计算层：ratioNum
// ============================================================

test('ratioNum：千分位字符串不能被读成小数点', () => {
    // ★ 这是本函数存在的全部理由：parseFloat("1,234.56") === 1 —— 遇到逗号就停，
    //   1234.56 被读成 1，金额直接错 1000 倍。
    assert.equal(parseFloat('1,234.56'), 1, '前置事实：parseFloat 遇到千分位逗号就截断');
    assert.equal(ratioNum('1,234.56'), 1234.56);
    assert.equal(ratioNum('¥ 210.68'), 210.68);
    assert.equal(ratioNum('￥159.50'), 159.5);
    assert.equal(ratioNum(' 12 '), 12);
});

test('ratioNum：number 直传与非法值', () => {
    assert.equal(ratioNum(204.1), 204.1);
    assert.equal(ratioNum(0), 0);
    assert.equal(ratioNum(null), 0);
    assert.equal(ratioNum(undefined), 0);
    assert.equal(ratioNum(''), 0);
    assert.equal(ratioNum('abc'), 0);
    assert.equal(ratioNum(NaN), 0);
    assert.equal(ratioNum(Infinity), 0);
    assert.equal(ratioNum('-12.5'), -12.5);
    assert.equal(ratioNum('159.50元'), 159.5, '带货币单位后缀也应能解析');
});

test('ratioNum：严格匹配 —— 不从脏字符串里「捞数字」', () => {
    // 宽松正则会把 "12件起" 读成 12，凭空造出一个价格。宁可 0（未知）也不能造数。
    assert.equal(ratioNum('12件起'), 0);
    assert.equal(ratioNum('暂无报价'), 0);
    assert.equal(ratioNum('N/A'), 0);
});

// ============================================================
// ② 纯计算层：ratioSteamPriceDivergence
// ============================================================

test('ratioSteamPriceDivergence：实测样本（平台标 204.10 vs Steam 中位 210.32）', () => {
    const dv = ratioSteamPriceDivergence(20410, 21032);
    assert.ok(dv, '两端都有值时应算出背离度');
    assert.ok(Math.abs(dv.pct - (-0.0296)) < 0.0005, '实际偏差约 -2.96%，实测 ' + dv.pct);
    assert.equal(dv.level, 'ok', '3% 以内属正常范围');
    assert.equal(dv.lag, true, '平台标价低于实测 → 平台数据偏旧');
});

test('ratioSteamPriceDivergence：缺任一端返回 null（unknown≠0）', () => {
    assert.equal(ratioSteamPriceDivergence(0, 21032), null);
    assert.equal(ratioSteamPriceDivergence(20410, 0), null);
    assert.equal(ratioSteamPriceDivergence(null, null), null);
    assert.equal(ratioSteamPriceDivergence(-100, 21032), null);
});

test('ratioSteamPriceDivergence：阈值分档 5% / 10%', () => {
    assert.equal(ratioSteamPriceDivergence(10000, 10000).level, 'ok', '完全相等 → ok');
    assert.equal(ratioSteamPriceDivergence(9500, 10000).level, 'warn', '5% 边界 → warn');
    assert.equal(ratioSteamPriceDivergence(9510, 10000).level, 'ok', '4.9% 未到阈值 → ok');
    assert.equal(ratioSteamPriceDivergence(9000, 10000).level, 'bad', '10% 边界 → bad');
    assert.equal(ratioSteamPriceDivergence(11000, 10000).level, 'bad', '反向 10% → bad');
});

test('ratioSteamPriceDivergence：平台标价高于实测时 lag=false', () => {
    const dv = ratioSteamPriceDivergence(25000, 20000);
    assert.equal(dv.lag, false);
    assert.ok(dv.pct > 0);
});

// ============================================================
// ③ 解析层：ratioFetchUuyp（真实脱敏夹具）
// ============================================================

test('ratioFetchUuyp：真实响应 → 在售数取真实值，不是 prices.length', async () => {
    const { out, calls } = await fetchWith(FIXTURE);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.includes('GetCsGoPagedList'));
    assert.equal(calls[0].body.templateId, '1414');

    // ★ 本版修的核心：真实在售 11492 件
    assert.equal(out.count, 11492, '在售数必须来自 TemplateInfo.OnSaleCount');
    assert.notEqual(out.count, FIXTURE.Data.CommodityList.length,
        '在售数绝不能是 prices.length（那只是「前 10 档里有几条合法价格」）');
});

test('ratioFetchUuyp：价格字段是字符串 —— 解析必须走 ratioNum', async () => {
    const { out } = await fetchWith(FIXTURE);
    assert.equal(typeof FIXTURE.Data.CommodityList[0].Price, 'string',
        '前置事实：真实响应的 Price 字段是字符串');
    assert.equal(out.lowCny, 159);
    assert.ok(Math.abs(out.avg3Cny - (159 + 159.5 + 159.5) / 3) < 1e-9,
        '前三档均价应等于 (159+159.5+159.5)/3，实际 ' + out.avg3Cny);
});

test('ratioFetchUuyp：顺带取回平台标的 Steam 价与外观', async () => {
    const { out } = await fetchWith(FIXTURE);
    assert.equal(out.steamPriceCny, 204.1);
    assert.equal(out.steamPriceUsd, 25.12);
    assert.equal(out.exterior, '久经沙场');
});

test('ratioFetchUuyp：平台没给在售数时返回 0（未知），不拿 prices.length 顶', async () => {
    const noTi = JSON.parse(JSON.stringify(FIXTURE));
    delete noTi.Data.TemplateInfo;
    const { out } = await fetchWith(noTi);
    assert.equal(out.count, 0, '未知就是 0，UI 会显示「—」');
    assert.equal(out.lowCny, 159, '价格该有还是有');
    assert.equal(out.steamPriceCny, 0, '平台标价缺失 → 0，不显示背离提示');
});

test('ratioFetchUuyp：平台无在售时，count 仍是真实在售数', async () => {
    const empty = JSON.parse(JSON.stringify(FIXTURE));
    empty.Data.CommodityList = [];
    const { out } = await fetchWith(empty);
    assert.equal(out.empty, true);
    assert.equal(out.lowCny, 0);
    assert.equal(out.count, 11492);
});

test('ratioFetchUuyp：响应异常要抛错，不能静默返回空', async () => {
    await assert.rejects(
        () => fetchWith({ Code: 1, Data: null }),
        /悠悠有品响应异常/
    );
});

// ============================================================
// ④ 端到端：解析结果 → 背离度
// ============================================================

test('端到端：夹具的平台标价与 Steam 实测价算出 -2.96% 背离（warn 级以内）', async () => {
    const { out } = await fetchWith(FIXTURE);
    // Steam priceoverview 2026-11-11 实测中位价 ¥210.32
    const dv = ratioSteamPriceDivergence(Math.round(out.steamPriceCny * 100), 21032);
    assert.ok(dv);
    assert.ok(Math.abs(dv.pct - (-0.0296)) < 0.0005);
    assert.equal(dv.level, 'ok');
});
