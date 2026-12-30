'use strict';
/**
 * v2.13.2 快速出售取价提速回归守卫 —— 接线 + 变异验证
 *
 * 背景（2026-11-25 用户实测）：v2.13.1 修好了卡牌判定后价格能取到，但「比较慢」。
 * 根因有三：
 *   ① fetchInventoryOrderBook 把 priceoverview（最低卖单）与 orderbook（最高买单，抓整页）
 *      串行 await —— 两者取不同数据、走不同通道，本可并行；
 *   ② fetchInvPriceOverview 任务体前置 sleep 1s —— 每个未命中缓存的请求都白等 1s 再发，
 *      首请求体感差（间隔本可由通道 gapAfter 后置承担）；
 *   ③ 库存价格标签（默认开）与单品/批量取价共用 smeChInvPrice 串行队列 —— 用户点一张卡，
 *      取价请求排在标签队尾，可见物品多时等几十秒。
 * 修复：并行化 + 后置节流 + 独立加急通道 smeChInvPriceUrgent + 批量按模式按需取价
 *      （match/undercut 不抓整页）+ 对话框打开后台预取。
 * v3.8.0 适配：取价主路径改 orderbook 轻量端点（fetchInvOrderBookLite），本守卫的
 *      并行断言改为钉「回退链仍并行」；出售路径调用点带 5 分钟新鲜度门槛
 *      SME_SELL_QUOTE_TTL（第 4 参 maxAgeMs），签名/调用断言同步四参形态。
 *
 * 零外部依赖，直接 `node test/test-v2.13.2-quicksell-speed.js`。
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

/** 去注释后再断言，防「把违规写进注释」骗过守卫 */
function stripComments(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 守卫：返回违规清单（空 = 通过）。对真源码应空，对变异应非空。 */
function problems(src) {
    const out = [];
    const obBody = stripComments(extractFn(src, 'fetchInventoryOrderBook'));
    const poBody = stripComments(extractFn(src, 'fetchInvPriceOverview'));
    const bpBody = stripComments(extractFn(src, 'computeBatchPrice'));

    // ① 主路径 lite 优先（v3.8.0），软失败回退链仍 Promise.all 并行取 priceoverview + orderbook
    if (!/fetchInvOrderBookLite\(appid,\s*hashName,\s*urgent,\s*maxAgeMs\)/.test(obBody)) out.push('fetchInventoryOrderBook 未走 lite 端点主路径');
    if (!/await\s+Promise\.all\s*\(/.test(obBody)) out.push('fetchInventoryOrderBook 未用 Promise.all 并行取价');
    if (obBody.search(/fetchInvOrderBookLite\(/) > obBody.search(/Promise\.all\s*\(/)) out.push('lite 主路径必须先于并行回退链');
    if (!/fetchInvPriceOverview\(appid,\s*hashName,\s*urgent,\s*maxAgeMs\)\.catch/.test(obBody)) out.push('并行分支未调 fetchInvPriceOverview');
    if (!/fetchOrderBookByPage\(appid,\s*hashName\)\.catch/.test(obBody)) out.push('并行分支未调 fetchOrderBookByPage');

    // ② 加急通道存在
    if (!/smeChInvPriceUrgent\s*=\s*new SmeRateChannel\(\s*'invPriceUrgent'/.test(src)) out.push('缺 smeChInvPriceUrgent 加急通道');
    // 普通通道改后置节流（gapAfter），不再靠任务体前置 sleep
    if (!/smeChInvPrice\s*=\s*new SmeRateChannel\(\s*'invPrice',\s*\{\s*gapAfter:\s*INV_REQUEST_DELAY\s*\}\s*\)/.test(src)) {
        out.push('smeChInvPrice 未配置 gapAfter: INV_REQUEST_DELAY（后置节流）');
    }

    // ③ fetchInvPriceOverview 支持 urgent，按 urgent 选通道（v3.8.0 第 4 参 maxAgeMs = 新鲜度门槛）
    if (!/function fetchInvPriceOverview\(appid,\s*hashName,\s*urgent,\s*maxAgeMs\)/.test(poBody)) out.push('fetchInvPriceOverview 缺 urgent/maxAgeMs 形参');
    if (!/urgent\s*\?\s*smeChInvPriceUrgent\s*:\s*smeChInvPrice/.test(poBody)) out.push('fetchInvPriceOverview 未按 urgent 选通道');
    // urgent 不等普通通道在途 Promise（绕过排队），但普通请求仍去重
    if (!/!urgent\s*&&\s*invPricePending\.has\(key\)/.test(poBody)) out.push('urgent 未绕过 invPricePending 去重');
    if (!/if\s*\(!urgent\)\s*\{[\s\S]*invPricePending\.set\(key/.test(poBody)) out.push('普通请求未写 invPricePending 去重');

    // ④ 前置 1s sleep 已去掉（间隔由通道 gapAfter 承担）
    if (/attempt\s*===\s*0\s*\?\s*INV_REQUEST_DELAY/.test(poBody)) out.push('fetchInvPriceOverview 仍有前置 1s sleep');
    if (!/if\s*\(attempt\s*>\s*0\)\s*await\s+sleep/.test(poBody)) out.push('fetchInvPriceOverview 缺少重试退避');

    // ⑤ 接线：单品面板走加急 + 5 分钟新鲜度门槛（v3.8.0）
    if (!/fetchInventoryOrderBook\(data\.appid,\s*data\.market_hash_name,\s*true,\s*SME_SELL_QUOTE_TTL\)/.test(src)) {
        out.push('单品 showQuickSell 未传 urgent=true + SME_SELL_QUOTE_TTL');
    }
    // 批量 computeBatchPrice：instant 抓整页，match/undercut 只取 priceoverview
    if (!/priceMode\s*===\s*'instant'/.test(bpBody)) out.push('computeBatchPrice 缺 instant 分支');
    if (!/fetchInventoryOrderBook\(data\.appid,\s*data\.market_hash_name,\s*true,\s*SME_SELL_QUOTE_TTL\)/.test(bpBody)) {
        out.push('computeBatchPrice instant 分支未走加急完整订单簿');
    }
    if (!/fetchInvPriceOverview\(data\.appid,\s*data\.market_hash_name,\s*true,\s*SME_SELL_QUOTE_TTL\)/.test(bpBody)) {
        out.push('computeBatchPrice match/undercut 未走加急轻量 priceoverview');
    }

    // ⑥ 批量对话框打开后台预取
    if (!/prefetchBatchPrices/.test(src)) out.push('批量对话框缺后台预取');
    if (!/CONCURRENCY\s*=\s*3/.test(src)) out.push('批量预取缺并发上限');
    if (!/fetchInvPriceOverview\(t\.appid,\s*t\.hashName,\s*true,\s*SME_SELL_QUOTE_TTL\)/.test(src)) {
        out.push('批量预取未走加急 fetchInvPriceOverview');
    }
    // 预取可取消（对话框关闭时停止）
    if (!/prefetchCancel/.test(src)) out.push('批量预取缺取消标记');

    return out;
}

// ============================================================
// ① 真源码守卫全绿
// ============================================================
check('接线：并行 + 加急通道 + 按需取价 + 预取 全部到位', () => {
    const p = problems(SRC);
    assert(p.length === 0, p.join('；'));
});

// ============================================================
// ② 变异验证（守卫必须能变红，否则等于没写）
// ============================================================
check('变异A：并行改回串行（删 Promise.all）→ 守卫变红', () => {
    const mutated = SRC.split('await Promise.all([').join('await __SERIAL__([');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /Promise\.all 并行/.test(x)), '删 Promise.all 后守卫居然全绿：' + p.join('；'));
});

check('变异B：加急通道改名抹掉 → 守卫变红', () => {
    const mutated = SRC.split('smeChInvPriceUrgent').join('smeChInvPrice');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /smeChInvPriceUrgent 加急通道/.test(x)), '抹掉加急通道后守卫居然全绿：' + p.join('；'));
});

check('变异C：前置 1s sleep 加回来 → 守卫变红', () => {
    const mutated = SRC.split('if (attempt > 0) await sleep(5000 * attempt);')
        .join('await sleep(attempt === 0 ? INV_REQUEST_DELAY : 5000 * (attempt + 1));');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /前置 1s sleep/.test(x)), '加回前置 sleep 后守卫居然全绿：' + p.join('；'));
});

check('变异D：批量预取删掉 → 守卫变红', () => {
    const mutated = SRC.split('prefetchBatchPrices').join('__NO_PREFETCH__');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /后台预取/.test(x)), '删预取后守卫居然全绿：' + p.join('；'));
});

check('变异E：出售路径抽掉 5 分钟新鲜度门槛 → 守卫变红', () => {
    const mutated = SRC.split(', true, SME_SELL_QUOTE_TTL)').join(', true)');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /SME_SELL_QUOTE_TTL|加急/.test(x)), '抽掉新鲜度门槛后守卫居然全绿：' + p.join('；'));
});

if (failures) {
    console.error('\n失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('\n全部通过');
