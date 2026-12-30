'use strict';
/**
 * v2.2.4 悠悠有品在售接口 —— **在线**契约测试
 *
 * 为什么要有在线版：离线夹具只能证明「解析器对当时那份响应是对的」，
 * 证明不了「上游今天还长这样」。第三方接口改字段名/改结构是常事
 * （Steam 成就页把 queryKey 从 `schema` 改成 `schema_v2`，整条 SSR 采集链静默失效，
 *  就是同一类事故）。这个测试就是那道「标记变化 → 静默失败」的哨兵。
 *
 * 网络不可达时**自动跳过**，不拖垮整个门禁（所以它可以安全地挂在默认入口里）。
 * 手工跑：node --test test/test-ratio-uuyp-live.js
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SCRIPT_SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

const API_URL = 'https://api.youpin898.com/api/homepage/es/commodity/GetCsGoPagedList';
const BODY = {
    listSortType: 1, listType: 10, pageIndex: 1, pageSize: 10, sortType: 1, templateId: '1414',
};
const HEADERS = {
    'Content-Type': 'application/json',
    'Origin': 'https://www.youpin898.com',
    'Referer': 'https://www.youpin898.com/',
};

/** 切出纯计算层 + ratioFetchUuyp（与离线测试同一套抽取方式） */
function extractBetween(src, a, b) {
    const s = src.indexOf(a);
    if (s === -1) throw new Error('未找到起始标记: ' + a);
    const e = src.indexOf(b, s);
    if (e === -1) throw new Error('未找到结束标记: ' + b);
    return src.slice(s, e);
}
function extractFunction(src, name) {
    const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
    const m = re.exec(src);
    if (!m) throw new Error('未找到函数: ' + name);
    let i = m.index, depth = 0, started = false, quote = null;
    while (i < src.length) {
        const ch = src[i];
        if (quote) {
            if (ch === '\\') { i += 2; continue; }
            if (ch === quote) quote = null;
            i++; continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; i++; continue; }
        if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
        if (ch === '/' && src[i + 1] === '*') {
            i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2; continue;
        }
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') { depth--; if (started && depth === 0) { i++; break; } }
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

async function fetchLive() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
        const res = await fetch(API_URL, {
            method: 'POST', headers: HEADERS, body: JSON.stringify(BODY), signal: ctl.signal,
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

test('悠悠有品在售接口契约（在线）', async (t) => {
    let live;
    try {
        live = await fetchLive();
    } catch (e) {
        t.skip('网络不可达或接口异常，跳过在线契约测试: ' + e.message);
        return;
    }

    // --- 上游结构契约 ---
    assert.equal(live.Code, 0, '接口返回码变了');
    assert.ok(live.Data, 'Data 字段消失');
    assert.ok(Array.isArray(live.Data.CommodityList), 'Data.CommodityList 不再是数组');
    assert.ok(live.Data.TemplateInfo, 'Data.TemplateInfo 消失（在售数与平台标价的来源）');
    assert.ok(live.Data.TemplateInfo.OnSaleCount !== undefined, 'TemplateInfo.OnSaleCount 消失');
    assert.ok(live.Data.TemplateInfo.SteamPrice !== undefined, 'TemplateInfo.SteamPrice 消失');

    // --- 用真实响应跑一遍解析实现 ---
    const sandbox = {
        console, JSON, Math, Number, String, Object, Array, Boolean,
        parseFloat, parseInt, isFinite, isNaN, Date,
    };
    vm.createContext(sandbox);
    vm.runInContext(PURE_LAYER + '\n' + FETCH_FN, sandbox, { filename: 'ratio-uuyp-live.js' });
    sandbox.gmPostJson = async () => live;

    const out = await sandbox.ratioFetchUuyp(1414);
    assert.ok(out.lowCny > 0, '解析不出最低价');
    assert.ok(out.count > 0, '解析不出在售数');
    assert.ok(out.steamPriceCny > 0, '解析不出平台标的 Steam 价');
    assert.ok(out.avg3Cny >= out.lowCny * 0.99, '前三档均价不该低于最低价太多');

    // 在售数必须远大于「前 10 档」的条数 —— 这是本版修的那个假数
    assert.ok(out.count > live.Data.CommodityList.length,
        '在售数（' + out.count + '）不应小于本页行数（' + live.Data.CommodityList.length + '）');

    console.log('  在线契约通过：在售 ' + out.count + ' 件 · 最低 ¥' + out.lowCny
        + ' · 平台标 Steam 价 ¥' + out.steamPriceCny);
});
