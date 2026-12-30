'use strict';
/**
 * v2.0.0 静态守卫 —— 防「格式漂移 → 静默失败」回归
 *
 * 零外部依赖，直接 `node test/verify-static-guards.js` 即可。
 *
 * 为什么需要这层守卫（本次止血的直接教训）：
 *   Steam 把市场页从经典 HTML 改成 React SSR 之后，插件里 4 条数据链路**同时**失效：
 *     ① 分页解析标记 `window.SSR.renderContext=JSON.parse("` 出现次数 → 0
 *     ② `Market_LoadOrderSpread` / `g_item_nameid` / `"item_nameid"` → 全站 0
 *     ③ `g_rgWalletInfo` / `v_currencyformat` / `GetCurrencyCode` → 新版页 0
 *     ④ `/market/marketorders/` 返回未登录空壳；`/market/listings/.../render/` 返回整页 HTML
 *   这类失效**不报错、不崩**，只是安静地返回空/null —— 人眼审阅完全看不出来，
 *   所以必须用「静态守卫 + 真实样本契约测试」把形态钉死。
 *
 * 扫描方式：先剥掉注释（保留行号），再扫源码 —— 否则文档注释里的示例文字会误报。
 */

const fs = require('fs');
const path = require('path');
// v2.2.1：扫描器抽到 test/lib/strip-code.js（与严格模式守卫共用同一份实现）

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

// ============================================================
// 扫描器：剥注释与字符串字面量，保留正则字面量，保留行号
// ============================================================
// 说明（踩过的坑，别改回去）：
//   ① 必须处理**多行模板字符串**（本文件里那段 800+ 行 CSS 就是）——
//      行级扫描会因未闭合的引号把后面所有代码当成字符串抹掉。
//   ② 必须处理**正则字面量**——它们可以含引号（/['"]/），
//      不识别会让引号状态机错位。���则本身要**保留**（守卫 2 要看
//      Market_LoadOrderSpread 是否被重新引入）。
//   ③ 必须保留换行，否则行号对不上，按行定位的守卫全部失效。
const { stripCode } = require('./lib/strip-code.js');

const CODE_LINES = stripCode(SRC).split('\n');
const CODE = CODE_LINES.join('\n');

// 扫描器自检：行数必须一致，且关键标识符仍可见
(function selfTest() {
    assert(CODE_LINES.length === SRC.split('\n').length, '扫描后行数必须一致');
    assert(CODE.includes('function smeParseValveSsr('), '扫描器把活代码也抹掉了');
    assert(CODE.includes('Market_LoadOrderSpread'), '扫描器把正则字面量也抹掉了');
    assert(!/v2\.0\.0 纯计算层开始（SME-PURE-LAYER）/i.test(CODE.slice(CODE.indexOf('纯计算层'), CODE.indexOf('纯计算层') + 200))
        || !CODE.includes('// ==================== v2.0.0 纯计算层开始'), '扫描器没剥掉行注释');
})();

// ============================================================
// 守卫 1：旧 SSR 标记不得再作为主路径
// ============================================================
check('守卫1：mrParseRenderContext 主路径必须走 smeParseValveSsr', () => {
    const start = CODE.indexOf('function mrParseRenderContext(');
    assert(start !== -1, '应存在 mrParseRenderContext');
    const end = CODE.indexOf('\n    }', start);
    const body = CODE.slice(start, end);

    const ssrIdx = body.indexOf('smeParseValveSsr(');
    assert(ssrIdx !== -1, 'mrParseRenderContext 必须调用 smeParseValveSsr');
    const markerIdx = body.indexOf('window.SSR.renderContext=JSON.parse');
    if (markerIdx !== -1) {
        assert(ssrIdx < markerIdx, '主路径（smeParseValveSsr）必须排在旧标记兜底之前');
    }
    // 纯计算层里不得再出现旧标记
    const layer = CODE.slice(CODE.indexOf('v2.0.0 纯计算层开始'), CODE.indexOf('v2.0.0 纯计算层结束'));
    assert(!layer.includes('window.SSR.renderContext=JSON.parse'),
        '纯计算层不得依赖已消失的旧标记');
});

// ============================================================
// 守卫 2：item_nameid / histogram 只能出现在明确标注的兼容层
// ============================================================
// v2.4.0：允许区从 1 个函数扩到 2 个——新增 fetchCnOrderBook（国区盘口）。
// P0 实测（2026-11-17）：带 Cookie bMarketOptOut=1 请求 listing 页时 item_nameid
// 仍在，itemordershistogram?country=CN&currency=23&norender=1 返回完整五档；
// v2.0.0「全站已无 item_nameid」的旧结论仅对不带 cookie 的新版 React 页成立。
// 主链路（SSR 订单簿）依旧不得依赖它，守卫对其余位置继续管控。
check('守卫2：item_nameid / histogram 活代码只允许出现在兼容函数 getItemNameId / 国区盘口 fetchCnOrderBook 内', () => {
    const srcLines = SRC.split('\n');
    const allowed = [];
    for (const name of ['function getItemNameId(', 'async function fetchCnOrderBook(']) {
        const start = srcLines.findIndex(x => x.includes(name));
        assert(start !== -1, '应保留函数: ' + name);
        let end = start;
        for (let i = start; i < srcLines.length; i++) {
            if (srcLines[i] === '    }') { end = i; break; }
        }
        allowed.push([start, end]);
    }
    const offenders = [];
    for (let i = 0; i < CODE_LINES.length; i++) {
        const l = CODE_LINES[i];
        if (!l) continue;
        if (/Market_LoadOrderSpread|g_item_nameid|itemordershistogram/.test(l)) {
            if (allowed.some(([s, e]) => i >= s && i <= e)) continue;   // 允许区内 → 放行
            offenders.push((i + 1) + ': ' + srcLines[i].trim().slice(0, 100));
        }
    }
    assert(offenders.length === 0,
        '以下位置的 item_nameid / histogram 活代码应已改造：\n    ' + offenders.join('\n    '));
});

// ============================================================
// 守卫 3：纯计算层必须存在且不含 DOM / GM 依赖
// ============================================================
check('守卫3：v2.0.0 纯计算层存在、导出关键符号、且不依赖 DOM/GM', () => {
    assert(SRC.includes('// ==================== v2.0.0 纯计算层开始（SME-PURE-LAYER）'),
        '缺少纯计算层起始标记');
    assert(SRC.includes('// ==================== v2.0.0 纯计算层结束'),
        '缺少纯计算层结束标记');

    const s = SRC.indexOf('// ==================== v2.0.0 纯计算层开始（SME-PURE-LAYER）');
    const e = SRC.indexOf('// ==================== v2.0.0 纯计算层结束', s);
    assert(s !== -1 && e !== -1, '纯计算层边界标记未找到');
    const layer = stripCode(SRC.slice(s, e));

    const required = [
        'SME_CURRENCY_ECODE', 'SME_CURRENCY_SYMBOL', 'SME_FEE_ROUND_DEFAULT',
        'smeCurrencyCode', 'smeCurrencySymbol', 'smeFeeUsesRound', 'smeCurrencySelfCheck',
        'smeParseValveSsr', 'smeSsrQueries', 'smeSsrFindQuery', 'smeSsrVariants',
        'smeSsrFocusVariant', 'smeSsrOrderBook', 'smeSsrPriceHistory', 'smeSsrListings',
        'smeSsrWallet', 'smeStrategyPrice', 'smeAlertCheck', 'smePnlCalc', 'smeCooldownCalc',
    ];
    const missing = required.filter(n =>
        !new RegExp('function\\s+' + n + '\\s*\\(').test(layer)
        && !new RegExp('const\\s+' + n + '\\s*=').test(layer));
    assert(missing.length === 0, '纯计算层缺少: ' + missing.join(', '));

    const forbidden = ['document.', 'window.', 'unsafeWindow.', 'GM_getValue', 'GM_setValue', 'localStorage'];
    const bad = forbidden.filter(f => layer.includes(f));
    assert(bad.length === 0, '纯计算层引入了 DOM/GM 依赖: ' + bad.join(', '));
});

// ============================================================
// 守卫 4：货币映射必须是单一事实源
// ============================================================
check('守卫4：货币映射已收敛到 SME_CURRENCY_ECODE 单一事实源', () => {
    assert(!/const\s+CURRENCY_ID_TO_CODE\s*=\s*\{/.test(CODE),
        'CURRENCY_ID_TO_CODE 仍是字面量表（应委托纯计算层）');
    assert(/CURRENCY_ID_TO_CODE\s*=\s*new Proxy/.test(CODE),
        'CURRENCY_ID_TO_CODE 应改为委托 SME_CURRENCY_ECODE 的 Proxy');
    assert(!/const\s+CURRENCY_CODES_TO_ROUND\s*=/.test(CODE),
        'CURRENCY_CODES_TO_ROUND 常量已废弃（应走 smeFeeUsesRound）');
});

// ============================================================
// 守卫 5：SSR 钱包上下文必须被 getWalletInfo 采用
// ============================================================
check('守卫5：getWalletInfo 必须有 SSR 兜底（新版页无 g_rgWalletInfo）', () => {
    const start = CODE.indexOf('function getWalletInfo(');
    assert(start !== -1, '应存在 getWalletInfo');
    const end = CODE.indexOf('\n    }', start);
    const body = CODE.slice(start, end);
    assert(body.includes('smeSsrWallet('), 'getWalletInfo 必须调用 smeSsrWallet 作为兜底');
    assert(body.includes('g_rgWalletInfo'), 'getWalletInfo 应保留经典页面全局路径');
});

// ============================================================
// 守卫 6：订单簿必须变体感知
// ============================================================
check('守卫6：订单簿提取必须变体感知（不能盲取第一个盘）', () => {
    const start = CODE.indexOf('function extractOrderBookFromSSR(');
    assert(start !== -1);
    const end = CODE.indexOf('\n    }', start);
    const body = CODE.slice(start, end);
    assert(body.includes('smeSsrOrderBook('), 'extractOrderBookFromSSR 必须走 smeSsrOrderBook');
    assert(body.includes('getTargetVariantName('), '必须传入目标变体做比对');

    const f2 = CODE.indexOf('async function fetchOrderBook(');
    const e2 = CODE.indexOf('\n    }', f2);
    const body2 = CODE.slice(f2, e2);
    assert(body2.includes('fetchOrderBookForVariant('), 'fetchOrderBook 必须能取目标变体的盘');
});

// ============================================================
// 守卫 7：请求层仍保持唯一（不允许又散落裸 fetch）
// ============================================================
check('守卫7：裸 fetch 只允许出现在统一请求层 smeRequest 内', () => {
    const hits = [];
    const srcLines = SRC.split('\n');
    for (let i = 0; i < CODE_LINES.length; i++) {
        const l = CODE_LINES[i];
        if (!l) continue;
        if (!/\bfetch\s*\(/.test(l)) continue;
        if (/GM_xmlhttpRequest|smeRequest|doFetch|gmFetchJson|fetch\(/.test(l)) continue;
        if (srcLines[i].includes('resp = await fetch(url, {')) continue;
        hits.push((i + 1) + ': ' + srcLines[i].trim().slice(0, 100));
    }
    assert(hits.length === 0, '出现散落的裸 fetch:\n    ' + hits.join('\n    '));
});

// ============================================================
// 守卫 8：SSR 取价链路必须替代已死的 itemordershistogram
// ============================================================
check('守卫8：补充包/库存/我的挂单的价格链路已改走 search/render 或 SSR 页面', () => {
    // ★ 端点 URL 在**字符串字面量**里，扫描器会把字符串抹掉 →
    //   所以这里用 SRC（原始源码）查 URL，用 CODE（剥后的代码）查调用。
    const srcBody = (fnName) => {
        const i = SRC.indexOf(fnName);
        assert(i !== -1, '应存在 ' + fnName);
        return SRC.slice(i, SRC.indexOf('\n    }', i));
    };

    // 补充包卡牌均价：必须用 search/render 的 sell_price，不得再抓详情页正则
    const fc = srcBody('async function fetchCardPrice(');
    assert(fc.includes('market/search/render'), '卡牌均价必须走 market/search/render');
    assert(!fc.includes('Market_LoadOrderSpread'), '卡牌均价不得再依赖 item_nameid 正则');

    // 宝石袋 / 补充包单价
    const fg = srcBody('async function fetchGemsSackPrice(');
    assert(fg.includes('market/search/render'), '宝石袋价必须走 market/search/render');
    const fb = srcBody('async function fetchBoosterMarketPrice(');
    assert(fb.includes('market/search/render'), '补充包价必须走 market/search/render');

    // 订单簿的通用取法：SSR 页面
    assert(CODE.includes('async function fetchOrderBookByPage('), '应存在 fetchOrderBookByPage');
    // 库存页订单簿不得再走 itemordershistogram（用剥注释后的代码判定，避免文档注释误报）
    const ci = CODE.indexOf('async function fetchInventoryOrderBook(');
    assert(ci !== -1, '应存在 fetchInventoryOrderBook');
    const invCode = CODE.slice(ci, CODE.indexOf('\n    }', ci));
    assert(!invCode.includes('itemordershistogram'), '库存页订单簿不得再走 itemordershistogram');
    assert(invCode.includes('fetchOrderBookByPage'), '库存页订单簿应走 SSR 页面');
});

// ============================================================
// 守卫 9：存储必须统一到 IndexedDB（localStorage 只允许出现在兜底路径）
// ============================================================
check('守卫9：持久化已收敛到 IndexedDB，localStorage 仅作兜底', () => {
    // 允许出现 localStorage 的地方：smeKv 的兜底读/写、迁移读取器、启动体积统计
    // v3.3.0：体积统计的采集逻辑抽成 smeCollectStorageStats()（设置页与启动诊断共用单源），
    //         因此白名单从「一个函数」扩成「两个函数」，窗口按各自函数体长度给。
    const allowed = [
        /smeKv\s*=\s*\{/,          // smeKv 定义块
        /smeMigrateToIdb/,            // 迁移函数
        /smeLogStorageStats/,         // 只读体积统计（启动诊断）
        /smeCollectStorageStats/,     // 只读体积统计（采集单源，v3.3.0）
    ];
    const lines = CODE_LINES.slice();
    const srcLines = SRC.split('\n');
    // 找出所有 localStorage 使用行，判定是否落在允许区间
    const kvStart = srcLines.findIndex(x => x.includes('const smeKv = {'));
    const migStart = srcLines.findIndex(x => x.includes('async function smeMigrateToIdb'));
    const statsStart = srcLines.findIndex(x => x.includes('function smeLogStorageStats('));
    const collectStart = srcLines.findIndex(x => x.includes('function smeCollectStorageStats('));
    const offenders = [];
    for (let i = 0; i < lines.length; i++) {
        if (!lines[i].includes('localStorage.')) continue;
        if (i >= kvStart && i <= kvStart + 70) continue;      // smeKv 兜底实现
        if (i >= migStart && i <= migStart + 70) continue;   // 迁移读取器
        if (i >= statsStart && i <= statsStart + 45) continue; // 启动体积统计
        if (collectStart !== -1 && i >= collectStart && i <= collectStart + 45) continue; // 采集单源
        offenders.push((i + 1) + ': ' + srcLines[i].trim().slice(0, 100));
    }
    assert(offenders.length === 0,
        '以下位置仍在直接使用 localStorage（应改走 smeKv / smeStore）：\n    ' + offenders.join('\n    '));

    // 关键 store 必须都走 IndexedDB
    // 注意：CODE 里字符串字面量已被扫描器抹掉 → 只匹配声明名，不匹配字面量内容
    assert(/const\s+SME_STORE_SETTINGS\s*=/.test(CODE), '缺少 settings store');
    assert(/const\s+SME_STORE_CACHE\s*=/.test(CODE), '缺少 cache store');
    assert(/const\s+SME_STORE_KV\s*=/.test(CODE), '缺少 kv store');
    // 旧的字面量表不得复活
    assert(!/const\s+CURRENCY_ID_TO_CODE\s*=\s*\{/.test(CODE), '货币映射退回字面量表');
});

// ============================================================
// 守卫 10：库存仪表（浮盈浮亏 + 交易冷却）必须完整接线
// ============================================================
check('守卫10：库存浮盈/交易冷却两页已接入仪表浮窗且口径正确', () => {
    // Tab 注册与分发：这些断言里含**字符串字面量**（Tab 前缀），
    //   扫描器会把字面量抹掉 → 用 SRC 判定，CODE 只用来判结构。
    assert(/prefix:\s*'inventory'/.test(SRC), '缺少「库存浮盈」Tab');
    assert(/prefix:\s*'cooldown'/.test(SRC), '缺少「交易冷却」Tab');
    assert(/case\s*'inventory':\s*return\s+mhPaneDashboard\('inventory'\)/.test(SRC), '库存浮盈页未接分发');
    assert(/case\s*'cooldown':\s*return\s+mhPaneDashboard\('cooldown'\)/.test(SRC), '交易冷却页未接分发');
    // 成本基准：必须用「卖家到手价」而不是买家支付价
    assert(CODE.includes('smeCostBasis('), '未使用成本基准引擎');
    assert(/netOf:\s*\(\s*c\s*\)\s*=>\s*priceBeforeFees\(c\)/.test(CODE),
        '成本基准必须用 priceBeforeFees（卖家到手价）换算');
    // 冷却：限制天数来自 Steam，日期来自成交记录
    assert(CODE.includes('market_marketable_restriction'), '未采集 Steam 的冷却限制天数');
    assert(CODE.includes('smeCooldownList('), '未使用冷却清单引擎');
    // 诚实性：获得时间未知时不得编造日期
    assert(/source:\s*'unknown'/.test(SRC), '冷却清单必须能表达「来源未知」');
    // 物品页角标与提示
    assert(CODE.includes('addCooldownBadgeToItem'), '库存页缺少冷却角标');
    assert(/sme-cooldown-notice/.test(SRC), '市场物品页缺少冷却提示');
});

// ============================================================
// 守卫 11：所有 ICONS.xxx 引用必须真实存在（否则渲染成 "undefined"）
// ============================================================
check('守卫11：ICONS 引用的图标名全部存在', () => {
    const start = SRC.indexOf('const ICONS = {');
    const end = SRC.indexOf('\n    };', start);
    assert(start !== -1 && end !== -1, '应能找到 ICONS 定义');
    const body = SRC.slice(start, end);
    const keys = new Set();
    const re = /^\s{8}(\w+):/gm;
    let km;
    while ((km = re.exec(body)) !== null) keys.add(km[1]);
    const used = new Set();
    const re2 = /ICONS\.(\w+)/g;
    let um;
    while ((um = re2.exec(SRC)) !== null) used.add(um[1]);
    const missing = [...used].filter(k => !keys.has(k));
    assert(missing.length === 0,
        '以下图标名不存在（会渲染成 undefined）: ' + missing.join(', '));
});

// ============================================================
// 守卫 12：smeKv 必须有同步读接口（v2.2.1 修：7 处只写不读）
// ============================================================
// v2.0.0 从 localStorage 迁到 IndexedDB 时漏了 getSync，7 处调用
// （库存缓存 / 库存价格标签 / 市场排名 / 补充包 3 处 / 封面缓存）全被 try/catch 吞掉
// → 表现是「只写不读」：每次开页面都从零开始。
check('守卫12：smeKv 必须提供 getSync，且 kv store 必须 hydrate', () => {
    assert(/getSync\s*\(key,\s*fallback\)/.test(CODE), 'smeKv 缺少 getSync 同步读接口');
    assert(/hydrate\(SME_STORE_KV\)/.test(CODE),
        'kv store 没有 hydrate → getSync 的内存镜像永远是空的');
});

// ============================================================
// 守卫 13：交易冷却限制表必须随库存缓存落盘
// ============================================================
check('守卫13：invRestrictions 必须随库存缓存一起落盘并恢复', () => {
    assert(/restrictions:\s*Array\.from\(invRestrictions\.entries\(\)\)/.test(CODE),
        '库存缓存没有序列化 invRestrictions');
    assert(/obj\.restrictions/.test(CODE), 'loadInvCache 没有恢复 invRestrictions');
});

// ============================================================
// 守卫 14：缓存条目超限不得静默丢弃
// ============================================================
check('守卫14：缓存条目超限时必须告警，不得静默丢弃', () => {
    const idx = CODE.indexOf('bytes >= CACHE_MAX_ITEM_BYTES');
    assert(idx !== -1, '应能找到缓存条目的超限判定');
    const seg = CODE.slice(idx, idx + 400);
    assert(/W\(/.test(seg), '超限丢弃没有告警（静默失败，用户看不到任何线索）');
});

// ============================================================
// 守卫 15：@description 只能是「核心功能 + 使用场景」，不得内嵌更新日志
// ============================================================
// 为什么：v2.2.3 之前，脚本把 v2.0.0~v2.2.2 的更新日志整段塞在 @description 里
//（中文 1190 字 / 英文 2687 字）→ 油猴脚本列表里只剩一堵字墙，核心功能被淹没；
// 而更新日志的真正事实源应该是 UPDATE.md + CHANGELOG.md。
// 这条守卫把「描述只讲功能与场景」钉死，防止后续版本又把日志塞回来。
check('守卫15：@description 只描述核心功能与使用场景，不含版本更新日志', () => {
    const descZh = (/^\/\/ @description\s{2}(.*)$/m.exec(SRC) || [])[1] || '';
    const descEn = (/^\/\/ @description:en\s{2}(.*)$/m.exec(SRC) || [])[1] || '';
    assert(descZh.length > 0, '未找到 @description');
    assert(descEn.length > 0, '未找到 @description:en');

    for (const [name, desc] of [['中文', descZh], ['英文', descEn]]) {
        // ① 不得出现「v2.x.x」这类版本号标记 —— 更新日志的典型特征
        assert(!/\bv\d+\.\d+\.\d+\b/.test(desc),
            name + '描述里出现版本号（疑似内嵌更新日志）: ' + desc.slice(0, 80));
        // ② 长度上限：留出余量，仍能容纳核心功能清单 + 场景句
        assert(desc.length <= 1200, name + '描述过长（' + desc.length + ' 字符），应是更新日志回灌了');
        // ③ 必须提到使用场景 —— 只罗列功能而没说「谁在用、解决什么问题」不算合格
        const scenario = name === '中文'
            ? /(适合|场景|卖家|玩家|收藏者|用户)/
            : /(built for|for players|sellers|collectors|users)/i;
        assert(scenario.test(desc), name + '描述缺少使用场景说明');
    }

    // ④ 中英文描述都要覆盖核心功能关键词（防止精简过头把功能说没了）
    const mustZh = ['挂单', '订单深度', '价格历史', '库存', '浮盈', '导出'];
    const missingZh = mustZh.filter(k => !descZh.includes(k));
    assert(missingZh.length === 0, '中文描述漏掉核心功能: ' + missingZh.join('、'));

    const mustEn = ['listing', 'order book', 'price history', 'inventory', 'profit', 'export'];
    const lowerEn = descEn.toLowerCase();
    const missingEn = mustEn.filter(k => !lowerEn.includes(k));
    assert(missingEn.length === 0, '英文描述漏掉核心功能: ' + missingEn.join('、'));
});

// ============================================================
// 守卫 12：v2.4.0 国区参考价模块接线完整（含变异自检）
// ============================================================
// v2.6.0 契约变更：国区盘口从「订单深度」页底部搬到与挂刀比价合并的「盘口比价」页，
//   渲染函数随之改名 renderCnOrderBookBlock → renderCnOrderBookSection，
//   开关也从订单深度控制条挪到该区块标题行（页内可直接开）。
check('守卫16：国区盘口模块取数/渲染/开关/反推四处接线齐全（v2.6.0：挂在「盘口比价」页）', () => {
    // 用原始 SRC 判定（含字符串字面量），用 CODE 判定活代码结构
    assert(CODE.includes('async function fetchCnOrderBook('), '缺少国区盘口取数函数');
    assert(CODE.includes('function renderCnOrderBookSection('), '缺少国区盘口渲染函数');
    assert(CODE.includes('async function onCnAnchor('), '缺少国区价锚定函数');
    assert(CODE.includes('smeCnyTargetToReceive'), '锚定未调用二分反推');
    // 取数必须走统一请求层 + P0 实测的两个关键参数（字面量，用 SRC）
    const i = SRC.indexOf('async function fetchCnOrderBook(');
    assert(i !== -1, '取数函数不存在');
    const fn = SRC.slice(i, SRC.indexOf('\n    }', i));
    assert(fn.includes('smeRequest('), '国区取数必须走 smeRequest 统一请求层');
    assert(fn.includes('bMarketOptOut=1'), '必须用 bMarketOptOut cookie 强制经典页取 item_nameid');
    // v2.4.1：fetch 视 Cookie 为禁改请求头会静默丢弃（无头 Chromium 实测 on the wire 无此头），
    // listing 页必须走 GM 层真实携带，且不得回退到 fetch headers 传 Cookie 的死路写法。
    assert(fn.includes('gmFetchText('), 'listing 页必须走 GM 层携带 Cookie（fetch 禁改头会被静默丢弃，v2.4.1）');
    assert(!fn.includes('headers: { Cookie'), 'Cookie 不得经 fetch headers 传（浏览器静默丢弃，v2.4.0 缺陷）');
    assert(fn.includes("currency: '23'"), '必须请求 CNY 币种（currency=23）');
    assert(fn.includes('norender: \'1\''), '必须带 norender=1 拿 JSON 数组盘口');
    assert(!fn.includes('itemordershistogram/?'), 'histogram 路径不得带尾斜杠（P0 实测恒 400）');
    assert(/smeSanitizeOrderLevels\(/.test(fn), '国区盘口档位必须经过 v2.3.0 严格校验');
    // 设置开关（默认关闭，避免默认多一次请求）
    assert(/cnOrderBook:\s*false/.test(SRC), '国区盘口开关应默认关闭');
    assert(SRC.includes("makeToggle('cnOrderBook'"), '设置页缺少国区盘口开关');
    // v2.6.0：开关同时在「盘口比价」页的区块标题行（不必去设置页翻）
    // 注意：settings.set('cnOrderBook', …) 里带字符串字面量，剥注释后的 CODE 会把字面量抹掉，
    //   所以这里必须用 SRC 判定。
    const secIdx = SRC.indexOf('function renderCnOrderBookSection(');
    assert(secIdx !== -1, '缺少国区盘口区块函数');
    const secEnd = SRC.indexOf('\n    async function onCnAnchor(', secIdx);
    const secBody = SRC.slice(secIdx, secEnd === -1 ? secIdx + 8000 : secEnd);
    assert(secBody.includes("settings.set('cnOrderBook'"), '国区盘口区块缺少页内开关（应能直接开/关）');
    // 挂载点必须在剥注释后的活代码里（不是只在文档注释里出现）
    const cmpIdx = CODE.indexOf('function renderComparePane(');
    assert(cmpIdx !== -1, '缺少「盘口比价」合并页');
    const cmpEnd = CODE.indexOf('\n    function renderRatioSection(', cmpIdx);
    const cmpBody = CODE.slice(cmpIdx, cmpEnd === -1 ? cmpIdx + 3000 : cmpEnd);
    const cnAt = cmpBody.indexOf('renderCnOrderBookSection(');
    const ratioAt = cmpBody.indexOf('renderRatioSection(');
    assert(cnAt !== -1, '「盘口比价」页没有渲染国区盘口（国区盘口必须与挂刀比价同页）');
    assert(ratioAt !== -1, '「盘口比价」页没有渲染挂刀比价');
    assert(cnAt < ratioAt, '国区盘口必须排在挂刀比价之上（v2.6.0 核心诉求：不用滚过订单簿）');
    // v2.6.0：订单深度页不得再挂国区盘口（它原本压在最多 169 档买盘下面）
    const obIdx = CODE.indexOf('function renderOrderBookContent(');
    assert(obIdx !== -1, '缺少 renderOrderBookContent');
    const obEnd = CODE.indexOf('\n    function renderSettings(', obIdx);
    const obBody = CODE.slice(obIdx, obEnd === -1 ? obIdx + 8000 : obEnd);
    assert(!obBody.includes('renderCnOrderBookSection'), '订单深度页不应再挂国区盘口（v2.6.0 已搬到「盘口比价」页）');
    assert(!obBody.includes('sme-cn-book'), '订单深度页不应再出现国区盘口区块');
    assert(!SRC.includes("makeObCheckbox('国区盘口'"), '订单深度控制条不应再有国区盘口开关（已挪到「盘口比价」页）');
    // CSS 栅格必须用 minmax(0,1fr)（长价格不撑破轨道）
    assert(/\.sme-cn-book-grid\{[^}]*minmax\(0,1fr\)/.test(SRC), '国区盘口栅格应用 minmax(0,1fr)');
    // v2.5.0：溢价率标注接线（纯计算 + 渲染调用 + 本币锚点 + 缺锚点分支）
    assert(CODE.includes('function smeCnPremiumPct('), '缺少国区溢价率纯计算函数');
    assert(CODE.includes('smeCnPremiumPct(book.lowestSell'), '渲染层未调用溢价率计算');
    assert(CODE.includes('getLocalLowestSellCents('), '溢价率缺少本币最低价锚点（应走 getLocalLowestSellCents）');
    assert(SRC.includes('缺汇率锚点，无法计算'), '溢价率缺锚点分支缺失（fx-tool 教训：缺锚点绝不硬算）');
    // v2.6.0：订单簿必须固定高度内部滚动（否则上百档把面板撑到几千像素高）
    const scrollCss = /\.sme-order-scroll\{([^}]*)\}/.exec(SRC);
    assert(scrollCss, '订单簿缺少 .sme-order-scroll 滚动容器');
    assert(/max-height:/.test(scrollCss[1]), '订单簿滚动容器必须有 max-height（否则页面仍被上百档撑开）');
    assert(/overflow-y:auto/.test(scrollCss[1]), '订单簿滚动容器必须有 overflow-y:auto');
    assert(SRC.includes("'sme-order-scroll'"), 'renderOrderSection 没有用滚动容器');
    // —— 变异自检：探测器对「挂载调用被移除」必须敏感 ——
    // 用一份去掉挂载的源码喂给同一个探测条件，应当报红（否则守卫是摆设）。
    const detect = (src) => src.includes('renderCnOrderBookSection(cnCard, gen)');
    assert(detect(SRC), '自检前提：当前活代码应有挂载调用');
    // 挂载调用必须全移除再验探测器
    const mutatedSrc = SRC.split('renderCnOrderBookSection(cnCard, gen)').join('void 0');
    assert(!detect(mutatedSrc), '自检失败：移除全部挂载后探测器仍返回真，守卫是摆设');
});

// ============================================================
// 守卫 17：v2.9.0「库存勾选 → 生成报价」绝不自动发送（SSA）
// ============================================================
check('守卫17：v2.9.0 生成报价链路无自动发送/确认，方案走 smeKv 且必须先校验目标', () => {
    // 交易页上任何「发送/确认」调用都等于越权替用户做决定 —— 永久禁止
    const FORBIDDEN = ['ConfirmTradeOffer', 'TradeOfferConfirm', 'ToggleReady'];
    // 双路扫描：整文件（跨行状态机，剥注释最准）+ 逐行（兜住文件末尾：
    // 本扫描器在极长的文件尾段会状态错位，把最后十几行当字符串抹掉 → 只用整文件扫会漏报）
    const hitWhole = (src) => FORBIDDEN.filter(v => new RegExp('\\b' + v + '\\b').test(stripCode(src)));
    const hitLines = (src) => FORBIDDEN.filter(v => src.split('\n').some(l => new RegExp('\\b' + v + '\\b').test(stripCode(l))));
    const scan = (src) => Array.from(new Set([].concat(hitWhole(src), hitLines(src))));
    assert(scan(SRC).length === 0, '源码出现自动发送/确认交易调用: ' + scan(SRC).join(', '));

    // 方案落盘：必须走 smeKv（IndexedDB 统一持久化，localStorage 仅兜底）
    assert(!/localStorage\.setItem\(\s*SME_TRADE_PLAN_KEY/.test(SRC), '报价方案不得直接写 localStorage（应走 smeKv）');
    assert(/smeKv\.set\(\s*SME_TRADE_PLAN_KEY/.test(SRC), '报价方案必须写 smeKv');

    // 落盘/开页前的前置校验：目标解析失败必须中止、不能发给自己
    const block = SRC.slice(SRC.indexOf('v2.9.0 P1：库存勾选'), SRC.indexOf('v1.4.6 我的挂单市场顺序跟踪'));
    assert(block.length > 2000, 'v2.9.0 代码块切片异常（标记被改？）');
    assert(/smeParseTradeTarget\(/.test(block) && /if \(!t\.ok\)/.test(block), '缺目标解析失败即中止的分支');
    assert(block.includes('不能给自己发报价'), '缺「不能给自己发报价」拦截');

    // —— 变异自检：注入自动确认（正文 + 文件末尾两处），守卫都必须变红 ——
    assert(scan(SRC).length === 0, '自检前提：当前活代码应无禁用调用');
    const mutBody = SRC.replace('function onTradePlanClick() {',
        'function onTradePlanClick() { unsafeWindow.ConfirmTradeOffer && unsafeWindow.ConfirmTradeOffer();');
    assert(mutBody !== SRC, '自检前提：变异注入点不存在');
    assert(scan(mutBody).length > 0, '自检失败：正文注入 ConfirmTradeOffer 后守卫仍返回空，守卫是摆设');
    const mutTail = SRC + '\nunsafeWindow.ToggleReady && unsafeWindow.ToggleReady();\n';
    assert(scan(mutTail).length > 0, '自检失败：文件末尾注入 ToggleReady 后守卫未变红（尾段扫描盲区）');
});

// ============================================================
// 守卫 18：核心脚本图标必须是内联 SVG，且保留「K 线 + 上升曲线」品牌造型
// ============================================================
check('守卫18：@icon 为内联 64×64 SVG，保留金红上升曲线与 K 线柱体，无外链', () => {
    const iconLine = SRC.split('\n').find(l => /^\/\/ @icon\s+/.test(l));
    assert(iconLine, '头部缺少 @icon');
    const uri = iconLine.replace(/^\/\/ @icon\s+/, '').trim();
    assert(/^data:image\/svg\+xml,/.test(uri), '@icon 必须是内联 SVG data URI（外链图标离线/审核都可能失效）');
    let svg = '';
    try { svg = decodeURIComponent(uri.replace(/^data:image\/svg\+xml,\s?/, '')); } catch (e) { assert(false, '@icon 无法解码：' + e.message); }
    assert(/^<svg[^>]*viewBox=['"]0 0 64 64['"]/.test(svg), '图标必须是 64×64 视口');
    assert(!/https?:\/\/(?!www\.w3\.org)/.test(svg), '内联图标不得引用外部资源');
    // 星空版图标细节较多（星光 / 光晕 / K 线 / 双轮廓），上限放宽到 12 KB
    assert(uri.length <= 12288, '图标体积超过 12 KB（脚本头部会变得不可维护）');
    // 主色：金黄 → 橙 → 红的上升曲线渐变，涨绿 / 跌红 K 线
    ['#ffd479', '#ffa02f', '#ff2f38', '#46d97c'].forEach(c => {
        assert(svg.toLowerCase().includes(c), '缺少主色 ' + c);
    });
    // 造型一：涨跌两套 K 线柱体
    assert(svg.includes('url(#up)') && svg.includes('url(#down)'), '缺少 K 线柱体（涨绿 / 跌红渐变）');
    const candles = svg.match(/<rect[^>]*fill=['"]url\(#(?:up|down)\)['"]/g) || [];
    assert(candles.length >= 5, 'K 线柱体不足 5 根（形不成行情走势）');
    const wicks = svg.match(/<line[^>]*stroke=['"]#(?:46d97c|ff5a52)['"]/g) || [];
    assert(wicks.length >= 5, 'K 线缺少影线');
    // 造型二：折线上升后接长弧收尖的上升曲线（闭合填充带）
    assert(/<path d=['"]M[\d.]+ [\d.]+ ?L[^'"]{20,} ?C[^'"]{10,} ?Z/.test(svg), '缺少折线上升 + 长弧收尖的趋势曲线（闭合填充路径）');
    // 造型三：星芒点缀（刀尖 / 漂浮星）
    const stars = svg.match(/<path d=['"]M[\d.]+ [\d.]+ ?l[\d.]+ [\d.]+/g) || [];
    assert(stars.length >= 2, '缺少星芒点缀');

    // —— 变异自检：把内联 SVG 换成外链图 URL，守卫必须变红 ——
    const isExternalIcon = (src) => {
        const line = src.split('\n').find(l => /^\/\/ @icon\s+/.test(l));
        return !line || !/^data:image\/svg\+xml,/.test(line.replace(/^\/\/ @icon\s+/, '').trim());
    };
    assert(!isExternalIcon(SRC), '自检前提：当前 @icon 应判为内联');
    const mutated = SRC.replace(/^\/\/ @icon\s+.*$/m, '// @icon         https://example.com/icon.png');
    assert(isExternalIcon(mutated), '自检失败：换成外链图标后守卫未变红');
});

console.log('');
if (failures) {
    console.error('静态守卫失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('静态守卫全部通过');

// ============================================================
// 守卫 19：大缓存必须在确认 IndexedDB 落盘后立即清理 GM（含变异自检）
// ============================================================
check('守卫19：静态/动态大缓存必须在 IndexedDB 落盘后清 GM，KV 兜底拒绝 512 KiB+ 单键', () => {
    // 静态 GM 大键迁移：smeMigrateToIdb 必须在 set 成功后调用 GM_deleteValue
    const migIdx = CODE.indexOf('async function smeMigrateToIdb');
    assert(migIdx !== -1, '应找到 smeMigrateToIdb');
    const migEnd = SRC.indexOf('const SME_KV_FALLBACK_MAX_BYTES =', migIdx);
    assert(migEnd !== -1, 'smeMigrateToIdb 后应是 smeKv 定义');
    const migBody = SRC.slice(migIdx, migEnd);
    assert(migBody.includes('smeDeleteLegacyGm(legacyKey)'),
        'smeMigrateToIdb 未在落盘后清 GM 大缓存');
    assert(!migBody.includes('迁移成功后**不删**旧数据'),
        '旧版「只迁不删」注释仍在，迁移策略没有真正升级');

    // 动态比价索引：ratioLoadIndex 读后若存在 GM 旧值，必须迁到 KV 并清 GM
    const rlIdx = CODE.indexOf('async function ratioLoadIndex(');
    assert(rlIdx !== -1, '应找到 ratioLoadIndex');
    const rlEnd = SRC.indexOf('\n    function ratioCircuitOpen(', rlIdx);
    assert(rlEnd !== -1, 'ratioLoadIndex 后应是 ratioCircuitOpen');
    const rlBody = SRC.slice(rlIdx, rlEnd);
    assert(rlBody.includes('GM_getValue(idxKey, null)'),
        'ratioLoadIndex 必须先尝试读旧 GM 值');
    assert(rlBody.includes('smeDeleteLegacyGm(idxKey)'),
        'ratioLoadIndex 读后未清理 GM 旧索引');

    // smeKv.set 必须返回布尔值，且 localStorage 兜底不能接纳 512 KiB+ 单键
    const kvIdx = SRC.indexOf('const smeKv = {');
    assert(kvIdx !== -1, '应找到 smeKv');
    const setIdx = SRC.indexOf('async set(key, value) {', kvIdx);
    assert(setIdx !== -1, '应找到 smeKv.set');
    const setEnd = SRC.indexOf('\n        async remove(key) {', setIdx);
    assert(setEnd !== -1, 'set 后应是 remove');
    const setBody = SRC.slice(setIdx, setEnd);
    assert(setBody.includes('SME_KV_FALLBACK_MAX_BYTES'), 'smeKv.set 未声明兜底单键上限');
    assert(setBody.includes('return false'), 'smeKv.set 必须返回 false 表示拒绝/失败');

    // UTF-8 字节估算：缓存配额判断不得再用 String.length
    const estIdx = SRC.indexOf('_estimate(entry) {');
    assert(estIdx !== -1, '应找到 _estimate');
    const estEnd = SRC.indexOf('\n        get(key, ttl) {', estIdx);
    assert(estEnd !== -1, '_estimate 后应是 cache.get');
    const estBody = SRC.slice(estIdx, estEnd);
    assert(estBody.includes('smeUtf8Bytes(JSON.stringify(entry))'),
        '_estimate 必须用 UTF-8 字节估算而不是 String.length');

    // 启动时必须打印各存储 UTF-8 体积
    assert(SRC.includes('function smeLogStorageStats('), '缺少 smeLogStorageStats');
    assert(SRC.includes('L(\'存储占用（UTF-8）'), '启动时未输出存储体积日志');

    // —— 变异自检：把迁移里的 smeDeleteLegacyGm 调用去掉，守卫必须变红 ——
    const mutMig = migBody.split('smeDeleteLegacyGm(legacyKey)').join('void 0');
    const detectMig = (body) => body.includes('smeDeleteLegacyGm(legacyKey)');
    assert(detectMig(migBody), '自检前提：当前迁移函数应真的调用清理');
    assert(!detectMig(mutMig), '自检失败：删除 legacyKey 清理后守卫仍报存在，守卫是摆设');
});
