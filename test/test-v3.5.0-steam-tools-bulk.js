'use strict';
/**
 * v3.5.0 steam.tools 参考价库接线守卫 —— 纯函数 + 静态接线 + 变异自检
 *
 * 关键口径（已用真实 CDN 数据核对）：
 *   · 数据集键 = quoteSteamKey(market_hash_name)，必须与 steam.tools 完全一致；
 *   · 753 分片桶 = FNV-1a 32(UTF-8(qk)) 低 8 位，2 位十六进制；
 *   · 参考价只用于库存标签/持仓市值，交易路径（订单簿/快速出售）仍走实时 priceoverview。
 *
 * 零外部依赖，直接 `node test/test-v3.5.0-steam-tools-bulk.js`。
 */

const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

let failures = 0;
function check(name, fn) {
    try {
        fn();
        console.log('PASS  ' + name);
    } catch (e) {
        failures++;
        console.log('FAIL  ' + name + ' —— ' + e.message);
    }
}
function assert(cond, msg) {
    if (!cond) throw new Error(msg || '断言失败');
}

/** 从源码按函数名抽取完整函数体（大括号配平）；兼容 async function */
function extractFn(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert(i !== -1, name + ' 定义缺失');
    const start = src.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < src.length; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') {
            depth--;
            if (depth === 0) return src.slice(i, j + 1);
        }
    }
    throw new Error(name + ' 大括号未闭合');
}
function stripComments(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

// ------------------------------------------------------------
// 1) 纯函数：键编码 + 753 分桶，必须与 steam.tools 逐字节一致
// ------------------------------------------------------------
function buildPure() {
    const src = [
        extractFn(SRC, 'smeQuoteSteamKey'),
        extractFn(SRC, 'smeBulkUtf8Bytes'),
        extractFn(SRC, 'smeFnv1a32Hex2'),
    ].join('\n');
    return new Function(src + '\nreturn { smeQuoteSteamKey, smeFnv1a32Hex2 };')();
}

check('纯函数：quoteSteamKey 对普通键保持不变', () => {
    const { smeQuoteSteamKey } = buildPure();
    assert(smeQuoteSteamKey('730-Anarchist') === '730-Anarchist', '普通键被改写');
});

check('纯函数：quoteSteamKey 对空格/斜杠/括号的编码与数据集一致', () => {
    const { smeQuoteSteamKey } = buildPure();
    const got = smeQuoteSteamKey('★ Butterfly Knife | Crimson Web (Minimal Wear)');
    const want = '%E2%98%85%20Butterfly%20Knife%20%7C%20Crimson%20Web%20%28Minimal%20Wear%29';
    assert(got === want, '实际=' + got);
});

check('纯函数：FNV-1a 前 2 位分桶与真实分片吻合（730-Anarchist → 78）', () => {
    const { smeQuoteSteamKey, smeFnv1a32Hex2 } = buildPure();
    const hex = smeFnv1a32Hex2(smeQuoteSteamKey('730-Anarchist'));
    assert(hex === '78', '实际=' + hex + '（期望 78，对应 v/00b0a82a/value/753/78.json）');
});

// ------------------------------------------------------------
// 2) 静态接线：参考价必须只进「标签/持仓」，不能污染交易取价
// ------------------------------------------------------------
function problems(src) {
    const out = [];
    const c = stripComments(src);

    if (!src.includes('@connect      cdn.steam.tools')) out.push('缺少 @connect cdn.steam.tools');

    const label = extractFn(src, 'fetchInvPriceForLabel');
    if (!label.includes('smeBulkTryEntry')) out.push('fetchInvPriceForLabel 未先查参考价');
    // v3.9.0 适配：标签尾部改走搜索扫描分组（smeLabelScanOrFetch），实时回退挪到
    //      smeFlushLabelScan（小分组）/ smeRunLabelScan（扫描剩余），仍是 fetchInvPriceOverview(..., false)
    if (!label.includes('smeLabelScanOrFetch')) out.push('标签未走搜索扫描分组入口');
    const flush = extractFn(src, 'smeFlushLabelScan');
    const scan = extractFn(src, 'smeRunLabelScan');
    if (!flush.includes('fetchInvPriceOverview(appid, g.hashName, false)')
        || !scan.includes('fetchInvPriceOverview(appid, g.hashName, false)')) out.push('参考价未命中时未回退实时取价');

    const dash = extractFn(src, 'dashFetchPrices');
    if (!dash.includes('smeBulkTryEntry')) out.push('dashFetchPrices 未查参考价');
    if (!dash.includes('dashState.bulkCount')) out.push('dashFetchPrices 未记录参考价件数');

    const ensure = extractFn(src, 'smeBulkEnsureApp');
    if (!ensure.includes('SME_BULK_753_SHARD_LIMIT')) out.push('753 缺少分片/全量阈值');
    if (!ensure.includes('smeBulkLoadFull753')) out.push('753 缺少全量兜底');

    const shard = extractFn(src, 'smeBulkLoadShard');
    if (!shard.includes("manifest.shards['value/753']")) out.push('753 分片未从 manifest 取 sha8');
    if (!shard.includes("'/value/753/'")) out.push('753 分片 URL 形状缺失');

    const appMap = extractFn(src, 'smeBulkLoadAppMap');
    if (!appMap.includes("'/value/' + encodeURIComponent(appid)")) out.push('非 753 数据集 URL 缺失');

    const addLabel = extractFn(src, 'addPriceLabelToItem');
    if (!addLabel.includes('fetchInvPriceForLabel')) out.push('库存标签未走参考价入口');
    if (!addLabel.includes('sme-ref')) out.push('参考价标签未加区分类');

    const init = extractFn(src, 'initInventoryPage');
    if (!init.includes('smeBulkPrimeForPage')) out.push('库存页未预载参考价库');

    const holdings = extractFn(src, 'fetchInventoryHoldings');
    if (!holdings.includes('appid: String(appid)')) out.push('持仓未保留 appid，参考价无法分表');

    // 交易路径不得被参考价污染：订单簿仍调用不带 allowBulk 的实时取价
    const ob = extractFn(src, 'fetchInventoryOrderBook');
    if (ob.includes('smeBulkTryEntry') || ob.includes('fetchInvPriceForLabel')) {
        out.push('订单簿被参考价污染（交易路径必须实时）');
    }
    return out;
}

check('接线：参考价只进标签/持仓，交易路径保持实时', () => {
    const p = problems(SRC);
    assert(p.length === 0, p.join('；'));
});

// ------------------------------------------------------------
// 3) 变异自检：挖掉关键接线后守卫必须变红
// ------------------------------------------------------------
check('变异自检：去掉库存标签的参考价入口 → 守卫变红', () => {
    const mutated = SRC.replace(
        'fetchInvPriceForLabel(data.appid, data.market_hash_name).then(entry => {',
        'fetchInvPriceOverview(data.appid, data.market_hash_name).then(entry => {'
    );
    assert(mutated !== SRC, '变异未生效（目标字符串不存在）');
    assert(problems(mutated).length > 0, '变异后守卫仍全绿');
});

check('变异自检：去掉 753 分片 manifest 依赖 → 守卫变红', () => {
    const mutated = SRC.replace("manifest.shards['value/753']", 'null');
    assert(mutated !== SRC, '变异未生效');
    assert(problems(mutated).length > 0, '变异后守卫仍全绿');
});

console.log('\n' + (failures ? ('FAILED ' + failures) : 'ALL PASS'));
process.exit(failures ? 1 : 0);
