/**
 * test-v3.9.0-sim-v13.js — v3.9.0 SIM v1.3 借鉴包守卫
 *
 * 借鉴 SIM - Steam Inventory Manager v1.3（github.com/azurer0xy/SIM-steam-inventory-manager，
 * MIT 思路参考，非代码复制）：
 *   1) 确认窗逐行改价：± 步进跨手续费空档（stepRowPrice）、override 校验绝不静默回退
 *   2) 标签批量搜索扫描（v1.9 思路）：≥8 种同 appid 扫热门页，早停，无命中绝不判无市场价
 *   3) 预取队尾重试：失败件放回队尾最多 2 次，不丢件
 *   4) 「续抓剩余 N」可见入口：只补失败件（×），不动已有价/无市场价标签
 *   5) 价格解析边界夹具（v1.8/v1.3 审计口径）：缺尾零/千分位/零小数币种
 *
 * A. 纯函数切片（vm 加载，不触网）
 * B. 接线守卫
 * C. 变异自检：故意注入违规，守卫必须翻红（防恒绿）
 *
 * 用法：node steam-market-enhancer/test/test-v3.9.0-sim-v13.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

let passed = 0, failed = 0;
function check(name, fn) {
    try { fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failed++; console.error('  ✗ ' + name + '\n    ' + (e && e.message)); }
}
function section(t) { console.log('\n== ' + t + ' =='); }

/** 按函数名取声明起 6000 字符（接线守卫用，够覆盖本批所有函数体） */
function fnBody(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert(i >= 0, name + ' 声明缺失');
    return src.slice(i, i + 6000);
}

// ============================================================
// A. 纯函数切片
// ============================================================
section('A. v3.9.0 纯计算层');

const BEGIN = '// ===== v3.9.0 SIM 借鉴纯计算层开始 =====';
const END = '// ===== v3.9.0 SIM 借鉴纯计算层结束 =====';
function loadPure(sliceSrc) {
    const bi = sliceSrc.indexOf(BEGIN), ei = sliceSrc.indexOf(END);
    assert(bi >= 0 && ei > bi, '纯计算层标记缺失');
    const slice = sliceSrc.slice(bi + BEGIN.length, ei);
    const sandbox = { Map, Set, Number, String, Array, parseInt, parseFloat, Math, JSON };
    vm.createContext(sandbox);
    vm.runInContext(slice + '\nthis.__export = { SME_SCAN_MAX_PAGES, SME_SCAN_MIN_GROUP, SME_SCAN_PAGE_GAP, smeNormHashName, smeScanMatchRows, smeScanShouldStop, smeParseRowOverride, smeRowQuote, smeRowStepBuyer };', sandbox);
    return sandbox.__export;
}
const P = loadPure(SRC);

// SEE 2025-12 风格手续费夹具：最低 1 分 Steam 费 + 最低 1 分发行商费，5%/10% 向下取整
const amountOf = r => r + Math.max(1, Math.floor(r * 0.05)) + Math.max(1, Math.floor(r * 0.10));
const receivedOf = buyer => {
    let lo = 1, hi = buyer;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (amountOf(mid) <= buyer) lo = mid; else hi = mid - 1;
    }
    return amountOf(lo) <= buyer ? lo : 0;
};

check('扫描常量：8 页上限 / ≥8 种启用 / 900ms 翻页间隔', () => {
    assert.strictEqual(P.SME_SCAN_MAX_PAGES, 8);
    assert.strictEqual(P.SME_SCAN_MIN_GROUP, 8);
    assert.strictEqual(P.SME_SCAN_PAGE_GAP, 900);
});

check('名称归一：NFC + 空白折叠 + 大小写 + 空值安全', () => {
    assert.strictEqual(P.smeNormHashName('AK-47 |  Redline\u00A0(Field-Tested)'), 'ak-47 | redline (field-tested)');
    assert.strictEqual(P.smeNormHashName('Cafe\u0301'), P.smeNormHashName('Caf\u00e9')); // 组合音 → NFC
    assert.strictEqual(P.smeNormHashName(null), '');
    assert.strictEqual(P.smeNormHashName('  a   b  '), 'a b');
});

check('搜索行匹配：hash_name/name 双键、只认 sell_price>0、首个命中生效', () => {
    const wanted = new Map([['ak-47 | redline (ft)', '730|AK-47 | Redline (FT)'], ['case a', '730|Case A']]);
    const rows = [
        { hash_name: 'AK-47 | Redline (FT)', sell_price: 1234 },
        { hash_name: 'AK-47 | Redline (FT)', sell_price: 999 },   // 重复行不覆盖
        { name: 'Case A', sell_price: 0 },                        // 0 价不落
        { hash_name: 'Unknown', sell_price: 50 },                 // 不在待抓表
        { hash_name: 'Case A', sell_price: '77' },                // 字符串分也认
    ];
    const hits = P.smeScanMatchRows(rows, wanted);
    assert.strictEqual(hits.get('730|AK-47 | Redline (FT)'), 1234);
    assert.strictEqual(hits.get('730|Case A'), 77);
    assert.strictEqual(hits.size, 2);
    assert.strictEqual(P.smeScanMatchRows(null, wanted).size, 0);
    assert.strictEqual(P.smeScanMatchRows(rows, null).size, 0);
});

check('扫描早停：命中 ≤3 / 剩余 ≤3 / 翻满 8 页，其余继续', () => {
    assert.strictEqual(P.smeScanShouldStop(3, 50, 1), true);
    assert.strictEqual(P.smeScanShouldStop(4, 50, 1), false);
    assert.strictEqual(P.smeScanShouldStop(10, 3, 1), true);
    assert.strictEqual(P.smeScanShouldStop(10, 4, 1), false);
    assert.strictEqual(P.smeScanShouldStop(10, 50, 8), true);
    assert.strictEqual(P.smeScanShouldStop(10, 50, 7), false);
});

check('逐行输入解析：空=自动(0)，非法=null，合法=整数分，绝不静默回退', () => {
    assert.strictEqual(P.smeParseRowOverride(''), 0);
    assert.strictEqual(P.smeParseRowOverride('   '), 0);
    assert.strictEqual(P.smeParseRowOverride(null), 0);
    assert.strictEqual(P.smeParseRowOverride('abc'), null);
    assert.strictEqual(P.smeParseRowOverride('-1'), null);
    assert.strictEqual(P.smeParseRowOverride('0'), null);
    assert.strictEqual(P.smeParseRowOverride('0.001'), null); // 四舍五入后 0 分
    assert.strictEqual(P.smeParseRowOverride('0.01'), 1);
    assert.strictEqual(P.smeParseRowOverride('1.5'), 150);
    assert.strictEqual(P.smeParseRowOverride('0.33'), 33);
});

check('行报价：空档价如实告知 adjusted（0.22 归一为 0.21）', () => {
    // 夹具下 amountOf(19)=21、amountOf(20)=23 → 买家价 22 是空档
    const q = P.smeRowQuote(22, amountOf, receivedOf);
    assert.strictEqual(q.received, 19);
    assert.strictEqual(q.buyer, 21);
    assert.strictEqual(q.adjusted, true);
    const exact = P.smeRowQuote(23, amountOf, receivedOf);
    assert.strictEqual(exact.received, 20);
    assert.strictEqual(exact.adjusted, false);
    assert.strictEqual(P.smeRowQuote(0, amountOf, receivedOf), null);
    assert.strictEqual(P.smeRowQuote(1.5, amountOf, receivedOf), null);
});

check('± 步进跨空档：21 → +1 得 23（到手 19→20），朴素 +1=22 到手不变', () => {
    const up = P.smeRowStepBuyer(21, 1, amountOf, receivedOf);
    assert.strictEqual(up.received, 20);
    assert.strictEqual(up.buyer, 23);
    // 朴素买家价 +1 落在空档：到手价纹丝不动（SIM 卡死根因）
    assert.strictEqual(receivedOf(22), receivedOf(21));
    const down = P.smeRowStepBuyer(21, -1, amountOf, receivedOf);
    assert.strictEqual(down.received, 18);
    assert.strictEqual(down.buyer, 20);
});

check('步进边界：到手 1 减无可减 → null；非法方向/入参 → null', () => {
    assert.strictEqual(P.smeRowStepBuyer(3, -1, amountOf, receivedOf), null); // received=1
    assert.strictEqual(P.smeRowStepBuyer(21, 0, amountOf, receivedOf), null);
    assert.strictEqual(P.smeRowStepBuyer(21, 2, amountOf, receivedOf), null);
    assert.strictEqual(P.smeRowStepBuyer(0, 1, amountOf, receivedOf), null);
    assert.strictEqual(P.smeRowStepBuyer(-5, 1, amountOf, receivedOf), null);
});

// ============================================================
// A2. 价格解析边界夹具（#5：SIM v1.8/v1.3 审计口径）
// ============================================================
section('A2. 价格解析边界（尾零/千分位/零小数币种）');

// 货币常量 + 检测函数整段切片；parsePriceToCents 单独按大括号配平抽取
const curStart = SRC.indexOf('const CURRENCY_SYMBOLS_BY_CODE');
assert(curStart >= 0, '货币常量缺失');
function extractFn(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert(i >= 0, name + ' 缺失');
    const start = src.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < src.length; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1); }
    }
    throw new Error(name + ' 大括号未闭合');
}
const detectFn = extractFn(SRC, 'detectCurrencyFromText');
const curSlice = SRC.slice(curStart, SRC.indexOf(detectFn) + detectFn.length);
const parseFn = extractFn(SRC, 'parsePriceToCents');
const psandbox = { Math, parseInt, parseFloat, String, Number, Set, Array };
vm.createContext(psandbox);
vm.runInContext(curSlice + '\n' + parseFn + '\nthis.__export = { parsePriceToCents, detectCurrencyFromText };', psandbox);
const { parsePriceToCents, detectCurrencyFromText } = psandbox.__export;

check('缺尾零：$1.5 / $0.5 / 1,5（逗号小数）按小数解析', () => {
    assert.strictEqual(parsePriceToCents('$1.5'), 150);
    assert.strictEqual(parsePriceToCents('$0.5'), 50);
    assert.strictEqual(parsePriceToCents('1,5', true), 150);
});

check('千分位：3 位分组一律千分位（含零小数币种 ¥/₩）', () => {
    assert.strictEqual(parsePriceToCents('$1,234'), 123400);
    assert.strictEqual(parsePriceToCents('JP¥1,234'), 123400);
    assert.strictEqual(parsePriceToCents('₩1,234'), 123400);
    assert.strictEqual(parsePriceToCents('1.234', true), 123400); // 欧区点号千分位
});

check('混合分隔符：最后出现者是小数点；空格千分位支持', () => {
    assert.strictEqual(parsePriceToCents('$1,234.56'), 123456);
    assert.strictEqual(parsePriceToCents('1.234,56', true), 123456);
    assert.strictEqual(parsePriceToCents('1 234,56', true), 123456);
    assert.strictEqual(parsePriceToCents('123,45€', true), 12345);
});

check('货币检测：JP¥/US$ 别名优先，不被裸 ¥/S$ 歧义误判', () => {
    assert.strictEqual(detectCurrencyFromText('JP¥1,234').code, 'JPY');
    assert.strictEqual(detectCurrencyFromText('US$4.00').code, 'USD');
    assert.strictEqual(detectCurrencyFromText('123,45€').code, 'EUR');
    assert.strictEqual(detectCurrencyFromText('123,45€').dc, true);
});

// ============================================================
// B. 接线守卫
// ============================================================
section('B. 接线守卫');

const guards = {
    scanChannel: src => /const smeChInvSearch = new SmeRateChannel\('invSearch', \{ gapAfter: SME_SCAN_PAGE_GAP \}\)/.test(src),
    labelFallback: src => src.includes('return smeLabelScanOrFetch(appid, hashName);'),
    scanShape: src => {
        const b = fnBody(src, 'smeRunLabelScan');
        return b.includes('norender=1') && b.includes('sort_column=popular&sort_dir=desc')
            && b.includes('smeChInvSearch.run') && b.includes('bookkeep: false');
    },
    scanNoFake: src => {
        const b = fnBody(src, 'smeRunLabelScan');
        return !/noMarket/.test(b) && b.includes('invPriceStorePut(key, cents, text)');
    },
    scanEarlyStop: src => fnBody(src, 'smeRunLabelScan').includes('smeScanShouldStop(hits.size, pending.size, page + 1)'),
    scanGroupMin: src => fnBody(src, 'smeFlushLabelScan').includes('m.size >= SME_SCAN_MIN_GROUP'),
    scanCleanup: src => src.includes('cleanupLabelScan(); //') && fnBody(src, 'cleanupLabelScan').includes('invScanGen++'),
    overrideFirst: src => src.includes('async function batchSell(items, opLabel, priceMode, customPriceCents, minReceivedCents, overrides)')
        && src.includes('overrides[data.assetid] > 0 ? overrides[data.assetid] : 0'),
    rowDialog: src => src.includes('batchSell(runItems, runLabel, mode, customPriceCents, minReceivedCents, overrides)')
        && src.includes('if (okBtn) okBtn.disabled = bad > 0;')
        && src.includes('const r = Math.max(priceBeforeFees(v), 1);'),
    rowStep: src => src.includes('smeRowStepBuyer(base, dir, priceIncludingFees, priceBeforeFees)'),
    prefetchRequeue: src => {
        const b = fnBody(src, 'prefetchBatchPrices');
        return b.includes('t.tries < 2') && b.includes('queue.push(t)') && b.includes('smeBatchRowFill(t.key, entry)');
    },
    resumeBtn: src => src.includes("id: 'sme_resume_price_btn'") && src.includes('onclick: onResumeFailedPrices')
        && fnBody(src, 'onResumeFailedPrices').includes('.sme-inv-price.sme-na')
        && fnBody(src, 'smeUpdateResumeBtn').includes('.sme-inv-price.sme-na'),
    invalidCss: src => src.includes('.sme-batch-row.sme-row-invalid .sme-batch-row-input{border-color:var(--sme-red)}'),
};

const guardNames = {
    scanChannel: '扫描独立限流通道（仍过全局闸门）',
    labelFallback: '标签实时取价 fallback 走扫描分组',
    scanShape: '扫描端点形状：norender+popular+通道内记账逃生',
    scanNoFake: '扫描绝不判无市场价（无 noMarket，只写有价）',
    scanEarlyStop: '扫描早停接线（命中/剩余/页数）',
    scanGroupMin: '≥8 种才启用扫描，小分组走逐件旧链路',
    scanCleanup: 'SPA 清理接线 + 代次递增',
    overrideFirst: 'batchSell 第 6 参 overrides 逐件优先',
    rowDialog: '确认窗收集 overrides + 非法价禁用上架',
    rowStep: '± 步进走跨空档纯函数',
    prefetchRequeue: '预取队尾重试 ≤2 次 + 行内最低价刷新',
    resumeBtn: '续抓按钮只针对失败标签（sme-na）',
    invalidCss: '非法价标红样式存在',
};
for (const k of Object.keys(guards)) {
    check('接线：' + guardNames[k], () => assert(guards[k](SRC), k + ' 失配'));
}

// ============================================================
// C. 变异自检（守卫必须能翻红）
// ============================================================
section('C. 变异自检');

function mustFlip(name, mutate, guardKey) {
    check('变异：' + name, () => {
        const mutated = mutate(SRC);
        assert.notStrictEqual(mutated, SRC, '变异锚点未命中');
        assert(!guards[guardKey](mutated), '注入违规后守卫居然全绿（恒绿守卫）');
    });
}

mustFlip('标签 fallback 退回逐件（绕过扫描）',
    s => s.replace('return smeLabelScanOrFetch(appid, hashName);', 'return fetchInvPriceOverview(appid, hashName, false);'),
    'labelFallback');
mustFlip('扫描据无命中判无市场价',
    s => s.replace('invPriceStorePut(key, cents, text);', 'invPriceStorePut(key, cents, text); entry.noMarket = true;'),
    'scanNoFake');
mustFlip('删掉早停（翻满 8 页不停）',
    s => s.replace('if (smeScanShouldStop(hits.size, pending.size, page + 1)) break;', 'if (false) break;'),
    'scanEarlyStop');
mustFlip('小分组也走扫描（<8 种浪费请求）',
    s => s.replace('if (m.size >= SME_SCAN_MIN_GROUP) {', 'if (true) {'),
    'scanGroupMin');
mustFlip('SPA 清理摘掉扫描收口',
    s => s.replace('cleanupLabelScan(); //', 'void 0; //'),
    'scanCleanup');
mustFlip('overrides 不优先（逐行改价被全局模式覆盖）',
    s => s.replace('const ov = overrides && overrides[data.assetid] > 0 ? overrides[data.assetid] : 0;', 'const ov = 0;'),
    'overrideFirst');
mustFlip('非法价不再禁用上架',
    s => s.replace('if (okBtn) okBtn.disabled = bad > 0;', 'if (okBtn) okBtn.disabled = false;'),
    'rowDialog');
mustFlip('± 步进退回朴素买家价 ±1（卡死空档）',
    s => s.replace('const step = smeRowStepBuyer(base, dir, priceIncludingFees, priceBeforeFees);', 'const step = { received: 0, buyer: base + dir };'),
    'rowStep');
mustFlip('预取失败件直接丢（删队尾重试）',
    s => s.replace('queue.push(t);', 'void t;'),
    'prefetchRequeue');
mustFlip('续抓误抓全部标签（含已有价）',
    s => s.replace("const failed = document.querySelectorAll('.inventory_ctn .item .sme-inv-price.sme-na');", "const failed = document.querySelectorAll('.inventory_ctn .item .sme-inv-price');"),
    'resumeBtn');

check('变异：早停纯函数恒 false → 边界断言翻红', () => {
    const mutated = SRC.replace('return pagesDone >= SME_SCAN_MAX_PAGES || pageHits <= 3 || remaining <= 3;', 'return false;');
    assert.notStrictEqual(mutated, SRC, '变异锚点未命中');
    const bad = loadPure(mutated);
    assert.strictEqual(bad.smeScanShouldStop(0, 100, 1), false, '恒 false 早停必须被边界用例识破');
    assert.strictEqual(P.smeScanShouldStop(0, 100, 1), true);
});

// ============================================================
console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
if (failed > 0) process.exit(1);