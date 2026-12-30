'use strict';
/**
 * v2.12.0 成交量柱 + 跨页批量下架自动化 —— 纯函数行为 + 接线 + 变异验证
 *
 * 零外部依赖，直接 `node test/test-v2.12.0-volume-and-autodelist.js`。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

const PURE_START = '// ===== v2.12.0 成交量柱与跨页自动下架纯计算层开始 =====';
const PURE_END = '// ===== v2.12.0 成交量柱与跨页自动下架纯计算层结束 =====';

function extractPure() {
    const a = SRC.indexOf(PURE_START);
    const b = SRC.indexOf(PURE_END, a);
    assert(a !== -1 && b > a, 'v2.12.0 纯计算层标记缺失');
    return SRC.slice(a, b);
}

function makeSandbox(code) {
    const sb = { Math, Number, String, Array, Set, Map, isFinite, Boolean };
    vm.createContext(sb);
    vm.runInContext(
        (code || extractPure())
        + '\n;globalThis.__bars = smeChartVolumeBars; globalThis.__plan = smePlanBatchDelist; globalThis.__rate = smeDelistRateGuard;',
        sb
    );
    return sb;
}

function sliceFunction(name) {
    const i = SRC.indexOf('function ' + name + '(');
    assert(i !== -1, '找不到函数 ' + name);
    // 参数可能带解构/默认值（`function f({ a, b } = {}) {`）：必须先把参数表的 ) 匹配掉，
    // 否则会把参数里的 `}` 当成函数体结束（v2.12.0 的 fetchAllMyActiveListings 就是这样截断的）。
    let k = SRC.indexOf('(', i);
    let pdepth = 0;
    for (; k < SRC.length; k++) {
        if (SRC[k] === '(') pdepth++;
        else if (SRC[k] === ')') { pdepth--; if (pdepth === 0) { k++; break; } }
    }
    const start = SRC.indexOf('{', k);
    let depth = 0;
    for (let j = start; j < SRC.length; j++) {
        if (SRC[j] === '{') depth++;
        else if (SRC[j] === '}') {
            depth--;
            if (depth === 0) return SRC.slice(i, j + 1);
        }
    }
    throw new Error('函数 ' + name + ' 大括号未闭合');
}

// 解构参数 `function f({ a, b } = {}) {` 会让 sliceFunction 把参数的 `}` 当成函数结尾 ——
// 这类函数改为按「下一个顶层函数声明」切片。
function sliceUntilNext(name, nextName) {
    const a = SRC.indexOf('function ' + name + '(');
    assert(a !== -1, '找不到函数 ' + name);
    const b = SRC.indexOf('function ' + nextName + '(', a);
    assert(b > a, '找不到 ' + name + ' 之后的函数 ' + nextName);
    return SRC.slice(a, b);
}

const sb = makeSandbox();
const bars = sb.__bars;
const plan = sb.__plan;
const rateGuard = sb.__rate;

// ============================================================
// 纯函数行为测试
// ============================================================
check('成交量柱1：空输入 / 长度不匹配 / 全 0 成交量 → 返回空数组', () => {
    assert(bars([], [], { pL: 52, pT: 16, cw: 732, ch: 232 }).length === 0, '空输入应 []');
    assert(bars([{ v: 10 }], [], { pL: 52, pT: 16, cw: 732, ch: 232 }).length === 0, '长度不匹配应 []');
    assert(bars([{ v: 0 }, { v: 0 }], [{ x: 100, y: 50 }, { x: 200, y: 60 }], { pL: 52, pT: 16, cw: 732, ch: 232 }).length === 0, '全 0 成交量应 []');
});

check('成交量柱2：高度按最大值等比缩放且不超过 maxRatio * ch，底部对齐 pT + ch', () => {
    const data = [{ v: 50 }, { v: 100 }, { v: 0 }];
    const pts = [{ x: 60, y: 100 }, { x: 400, y: 80 }, { x: 760, y: 90 }];
    const out = bars(data, pts, { pL: 52, pT: 16, cw: 732, ch: 200, maxRatio: 0.25 });
    assert(out.length === 2, 'v=0 跳过，应有 2 根柱');
    assert(Math.abs(out[1].h - 50) < 1e-6, '最大成交量柱高应为 200*0.25=50，实际 ' + out[1].h);
    assert(Math.abs(out[0].h - 25) < 1e-6, '半量柱高应为 25，实际 ' + out[0].h);
    assert(Math.abs((out[1].y + out[1].h) - 216) < 1e-6, '柱底应落在 pT+ch=216');
    assert(out[0].x >= 52 && out[1].x + out[1].w <= 52 + 732, 'x 坐标应夹紧在绘图区内');
});

check('批量下架规划1：all / filter / overpriced 模式与去重', () => {
    const list = [
        { listingid: '1', name: 'AK-47 | Redline', hash: 'AK-47 | Redline' },
        { listingid: '1', name: 'AK-47 | Redline', hash: 'AK-47 | Redline' }, // 重复
        { listingid: '2', name: 'AWP | Asiimov', hash: 'AWP | Asiimov' },
        { listingid: '', name: 'Bad Row' },
    ];
    const allRes = plan(list, { mode: 'all' });
    assert(allRes.targets.length === 2, 'all 应去重并过滤空 listingid，实际 ' + allRes.targets.length);

    const filterRes = plan(list, { mode: 'filter', query: 'redline' });
    assert(filterRes.targets.length === 1 && filterRes.targets[0].listingid === '1', 'filter 应大小写不敏感匹配');

    const overRes = plan(list, { mode: 'overpriced', priceCheckMap: { '2': { overpriced: true } } });
    assert(overRes.targets.length === 1 && overRes.targets[0].listingid === '2', 'overpriced 应只选超价项');
    assert(overRes.unknownCount === 1, '无检测结果的 1 号应计入 unknownCount，实际 ' + overRes.unknownCount);
});

check('批量下架规划2：仅超价单 —— 本页检测结果优先，跨页行按同名参考价回退，无参考不下架', () => {
    const list = [
        { listingid: '11', name: 'AK', buyerCents: 500 },  // 本页已检测：超价
        { listingid: '12', name: 'AK', buyerCents: 300 },  // 本页已检测：不超价
        { listingid: '21', name: 'AK', buyerCents: 600 },  // 跨页：同名参考 450 → 超价
        { listingid: '22', name: 'AK', buyerCents: 450 },  // 跨页：等于参考 → 不超价
        { listingid: '31', name: 'AWP', buyerCents: 900 }, // 无参考 → unknown（哪怕看起来很贵）
        { listingid: '32', name: 'M4', buyerCents: 100 },  // 检测失败 → unknown
    ];
    const chk = new Map([['11', { overpriced: true }], ['12', { overpriced: false }], ['32', { overpriced: false, unknown: true }]]);
    const res = plan(list, { mode: 'overpriced', priceCheckMap: chk, nameRef: new Map([['AK', 450]]) });
    assert(res.targets.map(t => t.listingid).join(',') === '11,21', '应只选 11 与 21，实际 ' + res.targets.map(t => t.listingid).join(','));
    assert(res.unknownCount === 2, '31/32 应计入 unknownCount=2，实际 ' + res.unknownCount);
    // 普通对象形态的 Map 也要支持（纯函数对两种容器一视同仁）
    const res2 = plan(list, { mode: 'overpriced', priceCheckMap: { '11': { overpriced: true } }, nameRef: { AK: 450 } });
    assert(res2.targets.length === 2, '对象形态：应命中 11+21，实际 ' + res2.targets.length);
    assert(res2.unknownCount === 2, '对象形态：31（无参考）与 32（检测失败）共 2 件无结果，实际 ' + res2.unknownCount);
    // 搜索词对仅超价单同样生效
    assert(plan(list, { mode: 'overpriced', query: 'awp', priceCheckMap: chk, nameRef: new Map([['AK', 450]]) }).targets.length === 0,
        '搜索词应过滤掉不匹配的超价项');
});

check('限流熔断：429 立即中止；连续失败 ≥3 次中止；<3 次且非 429 放行', () => {
    assert(rateGuard(0, 429).abort === true, '429 必须立即中止');
    assert(rateGuard(3, 500).abort === true, '连续失败 3 次必须中止');
    assert(rateGuard(2, 500).abort === false, '连续失败 2 次非 429 应放行');
    assert(rateGuard(0, 200).abort === false, '正常应放行');
});

// ============================================================
// 接线与开关守卫
// ============================================================
check('接线守卫：buildPriceChartSVG 调用 smeChartVolumeBars 并输出 <rect', () => {
    const body = sliceFunction('buildPriceChartSVG');
    assert(body.includes('smeChartVolumeBars('), '必须调用 smeChartVolumeBars');
    assert(body.includes('<rect '), '必须渲染 SVG rect 柱');
});

check('接线守卫：renderPriceHistoryContent 含成交量柱开关并传给 buildPriceChartSVG', () => {
    const body = sliceFunction('renderPriceHistoryContent');
    assert(body.includes('sme-chart-volume-toggle'), '缺图表内成交量柱开关按钮');
    assert(body.includes("settings.get('showChartVolume')"), '必须读取 showChartVolume 设置');
});

check('接线守卫：injectMyListingsToolbar 含跨页下架按钮与停止按钮', () => {
    const body = sliceFunction('injectMyListingsToolbar');
    assert(body.includes("settings.get('marketAutoDelist')"), '必须受 marketAutoDelist 开关控制');
    assert(body.includes('sme-ml-auto-delist'), '缺跨页下架按钮');
    assert(body.includes('sme-ml-stop'), '缺中途停止按钮');
});

check('接线守卫：onAutoDelistAllPages 含跨页收集、范围选择、确认、停止标志与限流熔断', () => {
    const body = sliceFunction('onAutoDelistAllPages');
    assert(body.includes('fetchAllMyActiveListings('), '必须调用跨页收集');
    assert(body.includes('smePlanBatchDelist('), '必须调用纯函数规划');
    assert(body.includes("mode: 'overpriced'"), '必须提供「仅超价单」范围');
    assert(body.includes('buildMyListingsNameRef('), '仅超价单必须带同名参考价');
    assert(body.includes('showAutoDelistScopeDialog('), '下架前必须让用户选范围（取消则不动）');
    assert(body.includes('smeDelistRateGuard('), '必须调用限流熔断');
    assert(body.includes('myListingsStopRequested'), '必须支持中途停止');
});

check('接线守卫：429 立即中止 —— 跨页下架不得套 withMarketRetry（它会退避 30–45s 重试 3 次）', () => {
    const body = sliceFunction('onAutoDelistAllPages');
    assert(!body.includes('withMarketRetry('), '跨页下架队列不得使用 withMarketRetry');
    assert(body.includes('removeMyListing(item.listingid)'), '必须直接调用 removeMyListing');
});

check('接线守卫：「停止」按钮只在会响应停止标志的队列期间显示', () => {
    const dis = sliceFunction('setMyListingsButtonsDisabled');
    assert(dis.includes('myListingsStopCapable'), '停止按钮显隐必须受 myListingsStopCapable 控制');
    const body = sliceFunction('onAutoDelistAllPages');
    assert(body.includes('myListingsStopCapable = true'), '跨页下架开始必须置 stopCapable=true');
    assert(body.includes('myListingsStopCapable = false'), '跨页下架结束必须复位 stopCapable=false');
    // 选超价 / 批量下架 / 超价重挂 不响应停止标志 → 不得置 stopCapable
    ['onSelectOverpricedMyListings', 'onRemoveSelectedMyListings', 'onRelistOverpricedMyListings'].forEach(fn => {
        assert(!sliceFunction(fn).includes('myListingsStopCapable = true'), fn + ' 不应显示停止按钮');
    });
});

check('接线守卫：跨页收集优先新接口、旧 HTML 分页仅兜底，且两条路径都不会静默当成「没有挂单」', () => {
    // v3.4.0 起：新接口（QueryMyListings）优先，旧 HTML 分页只在接口层不可用时兜底
    const body = sliceFunction('fetchAllMyActiveListings');
    assert(body.includes('queryMyListingsPage('), '必须先走新版 QueryMyListings 接口');
    assert(body.includes('smeMlPageVerdict('), '必须按分页判定停手（空页/重复页/短页都要报错）');
    assert(body.includes('smeMlCoverage('), '必须校验完整性（唯一数 == cTotal 且总数未变）');
    assert(body.includes('fetchAllMyActiveListingsLegacy'), '接口不可用时必须能回退旧通道');
    assert((body.match(/throw /g) || []).length >= 3, '接口异常/不完整必须抛错');

    const legacy = sliceFunction('fetchAllMyActiveListingsLegacy');
    assert(legacy.includes('parseMyListingRow('), '旧通道必须复用 parseMyListingRow 解析卖单行');
    assert((legacy.match(/throw new Error\(/g) || []).length >= 2, '旧通道接口异常/首页零行必须抛错');
    assert(legacy.includes('data.success === false'), 'success:false 必须当异常');
    assert(!legacy.includes('tabContentsMyActiveMarketListingsTable'), '不得依赖分页片段里不存在的表格外壳选择器');
});

check('接线守卫：设置默认值与设置面板 UI 齐全', () => {
    assert(SRC.includes('marketAutoDelist: true'), '缺 marketAutoDelist 默认值');
    assert(SRC.includes('showChartVolume: true'), '缺 showChartVolume 默认值');
    assert(SRC.includes("makeToggle('marketAutoDelist'"), '缺跨页自动下架设置开关');
    assert(SRC.includes("makeToggle('showChartVolume'"), '缺成交量柱设置开关');
});

check('版本守卫：@version 与 const VERSION 一致且 ≥2.12.0', () => {
    const m = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    assert(m, '@version 缺失');
    const v = /const VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(SRC);
    assert(v, 'const VERSION 缺失');
    assert(m.slice(1).join('.') === v.slice(1).join('.'), '@version 与 VERSION 不一致');
    const [maj, min, pat] = m.slice(1).map(Number);
    assert(maj > 2 || (maj === 2 && (min > 12 || (min === 12 && pat >= 0))),
        '@version 应 ≥ 2.12.0（当前 ' + m[0] + '）');
});

// ============================================================
// 变异验证：确保守卫不是恒绿空壳
// ============================================================
check('变异验证1：429 判定改 false 后必须翻红', () => {
    const mutated = extractPure().replace('Number(httpStatus) === 429', 'false');
    assert(mutated !== extractPure(), '变异注入失败');
    const msb = makeSandbox(mutated);
    assert(msb.__rate(0, 429).abort === false, '变异版 429 未触发中止（证明守卫有效）');
    assert(rateGuard(0, 429).abort === true, '原版 429 必须中止');
});

check('变异验证2：全 0 成交量短路改 false 后必须不再返回空数组（除零/NaN 暴露）', () => {
    const mutated = extractPure().replace('if (maxVol <= 0) return [];', 'if (false) return [];');
    assert(mutated !== extractPure(), '变异注入失败');
    const msb = makeSandbox(mutated);
    const out = msb.__bars([{ v: 0 }], [{ x: 100, y: 50 }], { pL: 52, pT: 16, cw: 732, ch: 200 });
    assert(out.length === 0, 'v=0 仍被跳过');
    // 改 maxVol=0 后再给 v=10 但 maxVol<=0 条件失效场景：把 maxVol 强置 0
    const mutated2 = extractPure().replace('if (v > maxVol) maxVol = v;', 'if (false) maxVol = v;');
    const msb2 = makeSandbox(mutated2);
    const out2 = msb2.__bars([{ v: 10 }], [{ x: 100, y: 50 }], { pL: 52, pT: 16, cw: 732, ch: 200 });
    assert(out2.length === 0, '原版依赖 maxVol>0，变异后 maxVol=0 仍被拦；再移除拦阻检查：');
    const mutated3 = mutated2.replace('if (maxVol <= 0) return [];', '');
    const msb3 = makeSandbox(mutated3);
    const out3 = msb3.__bars([{ v: 10 }], [{ x: 100, y: 50 }], { pL: 52, pT: 16, cw: 732, ch: 200 });
    assert(!Number.isFinite(out3[0].h), '移除 maxVol<=0 守卫后应产生 Infinity/NaN，证明该守卫非冗余');
});

check('变异验证3：仅超价单的同名参考比较方向改反必须翻红', () => {
    const mutated = extractPure().replace('Number(item.buyerCents) > refCents', 'Number(item.buyerCents) <= refCents');
    assert(mutated !== extractPure(), '变异注入失败');
    const msb = makeSandbox(mutated);
    const list = [
        { listingid: '21', name: 'AK', buyerCents: 600 },
        { listingid: '22', name: 'AK', buyerCents: 440 },
    ];
    const opts = { mode: 'overpriced', nameRef: new Map([['AK', 450]]) };
    const mIds = msb.__plan(list, opts).targets.map(t => t.listingid).join(',');
    const oIds = plan(list, opts).targets.map(t => t.listingid).join(',');
    assert(oIds === '21', '原版应只选超价的 21，实际 ' + oIds);
    assert(mIds !== '21', '变异版必须给出不同结果（证明比较方向被守住），实际 ' + mIds);
});

check('变异验证4：unknownCount 不再累计（把无参考当成「不超价」直接放行）必须翻红', () => {
    const mutated = extractPure().replace('if (!(refCents > 0)) { unknownCount++; return false; }', 'if (!(refCents > 0)) { return false; }');
    assert(mutated !== extractPure(), '变异注入失败');
    const msb = makeSandbox(mutated);
    const list = [{ listingid: '31', name: 'AWP', buyerCents: 900 }];
    assert(plan(list, { mode: 'overpriced' }).unknownCount === 1, '原版无参考必须计入 unknownCount');
    assert(msb.__plan(list, { mode: 'overpriced' }).unknownCount === 0, '变异版 unknownCount 应丢失');
});

// ============================================================
// 流程仿真：真源码 + 桩。
//   /market/mylistings/ 需要 Steam 登录态，离线无法实测；这里用桩替换请求层与 DOM，
//   验证 onAutoDelistAllPages / fetchAllMyActiveListings 的**控制流**（不证明 Steam 端行为）。
// ============================================================
const PURE_ALL = SRC.indexOf('// ===== v2.12.0 成交量柱与跨页自动下架纯计算层开始 =====');
const PURE_ALL_END = SRC.indexOf('// ===== v2.12.0 成交量柱与跨页自动下架纯计算层结束 =====');
// v3.4.0：收集函数拆成「新接口优先 + 旧通道兜底」两个，切片必须同时覆盖两者
const FLOW_LEGACY_A = SRC.indexOf('async function fetchAllMyActiveListingsLegacy(');
const FLOW_NEW_A = SRC.indexOf('async function fetchAllMyActiveListings(');
const FLOW_A = Math.min(FLOW_LEGACY_A === -1 ? Infinity : FLOW_LEGACY_A, FLOW_NEW_A === -1 ? Infinity : FLOW_NEW_A);
const FLOW_B = SRC.indexOf('async function onRelistOverpricedMyListings(');
const FLOW_MID = SRC.indexOf('function buildMyListingsNameRef(');
assert(PURE_ALL !== -1 && FLOW_A > PURE_ALL_END && FLOW_MID > FLOW_A && FLOW_B > FLOW_MID, '流程仿真源码切片定位失败');
const FLOW_SRC = SRC.slice(PURE_ALL, PURE_ALL_END) + SRC.slice(FLOW_A, FLOW_B);

function mkRow(id, name, buyerCents) { return { listingid: String(id), name, buyerCents }; }

// 最小 DOM 桩：够真实 showAutoDelistScopeDialog 跑起来（appendChild 后在微任务里替用户点按钮）
function mkEl() {
    return {
        _html: '', className: '', listeners: {}, children: {}, removed: false, value: '',
        set innerHTML(v) { this._html = v; },
        get innerHTML() { return this._html; },
        addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
        remove() { this.removed = true; },
        querySelector(sel) { if (!this.children[sel]) this.children[sel] = mkEl(); return this.children[sel]; },
        focus() {},
    };
}

async function simulateRun(cfg) {
    const stopFlag = { value: false };
    const fetches = [], removes = [], statuses = [];
    const sb = {
        Math, Number, String, Array, Set, Map, Object, Boolean, Promise, Error, Infinity, NaN, isFinite,
        setTimeout: (fn) => fn(),
        escapeHtml: (s) => String(s),
        randInt: () => 0,
        sleep: async () => {},
        INV_REQUEST_DELAY: 1000,
        settings: { get: () => true },
        toast: () => {},
        myListingsSearchQ: cfg.query || '',
        myListingsPriceCheck: new Map(cfg.priceCheck || []),
        myListingsBusy: false, myListingsStopCapable: false,
        document: {
            getElementById: () => null,
            addEventListener: () => {}, removeEventListener: () => {},
            // 一个桩同时服务两种用途：挂单分页片段（innerHTML 存页号 → querySelectorAll 给该页行）
            // 与范围弹窗元素（appendChild 后在微任务里替用户点按钮）
            body: {
                appendChild(overlay) {
                    sb.__dialogHtml = overlay.innerHTML;
                    // 盖住真实弹窗：禁用的「仅超价单」单选框点不了 → 回落到「全部」
                    const wantOver = /value="overpriced" checked/.test(overlay.innerHTML);
                    const choice = wantOver ? 'overpriced' : 'all';
                    overlay.children['input[name="sme-ml-autodelist-scope"]:checked'] = { value: choice };
                    Promise.resolve().then(() => {
                        const btn = cfg.cancelDialog ? overlay.children['#sme-dlg-cancel'] : overlay.children['#sme-dlg-ok'];
                        (btn.listeners.click || []).forEach(fn => fn());
                    });
                },
            },
            createElement: () => {
                const el = mkEl();
                el.querySelectorAll = function () { return cfg.pages[Number(String(el._html).slice(4))] || []; };
                return el;
            },
        },
        parseMyListingRow: (row) => row,
        smeRequest: async (url) => {
            const start = Number(/start=(\d+)/.exec(url)[1]);
            fetches.push(start);
            if (cfg.stopDuringFetch) stopFlag.value = true;
            if (cfg.fetch429) throw Object.assign(new Error('RateLimited'), { status: 429, code: 'RateLimited' });
            // 真实接口的 total_count 是挂单总数；桩按「页数 × pageSize」给，保证会翻完所有页
            const tc = cfg.totalCount !== undefined ? cfg.totalCount : cfg.pages.length * 100;
            return { success: true, total_count: tc, results_html: 'page' + (start / 100) };
        },
        setMyListingsButtonsDisabled: (d) => { sb.__stopVisibleAtEnd = d && sb.myListingsStopCapable; },
        getMyListingsStatusEls: () => ({}),
        showMyListingsProgress: () => {}, setMyListingsProgress: () => {},
        setMyListingsStatus: (el, msg) => statuses.push(msg),
        removeMyListing: async (lid) => {
            removes.push(lid);
            sb.__stopVisibleDuringRun = sb.__stopVisibleDuringRun || (sb.myListingsBusy && sb.myListingsStopCapable);
            const f = cfg.fail && cfg.fail[lid];
            if (f) {
                if (cfg.stopAfterFailed) stopFlag.value = true;
                throw Object.assign(new Error(f.message || 'x'), { status: f.status || 0, code: f.code });
            }
            if (cfg.stopAfterRemove && removes.length >= cfg.stopAfterRemove) stopFlag.value = true;
            return true;
        },
        updateMyListingsCount: () => {},
        friendlyError: (e) => e.message,
        // v3.4.0：本套仿真专门验证「旧 HTML 分页通道」的跨页控制流（新接口通道见
        // test-v3.4.0-my-listings-api.js）。这里让新接口固定报「接口变了」，
        // 从而确定性地走 fetchAllMyActiveListingsLegacy 的兜底路径。
        SME_ML_PAGE_SIZE: 50,
        queryMyListingsPage: async () => {
            throw Object.assign(new Error('InterfaceChanged'), { code: 'InterfaceChanged', status: 400 });
        },
        smeNormalizeMyListingItem: (x) => x,
        smeMlPageVerdict: () => ({ action: 'done', added: 0, total: null, changed: false, reason: '' }),
        smeMlCoverage: () => ({ complete: true, note: '' }),
        L: () => {},
        W: () => {},
    };
    Object.defineProperty(sb, 'myListingsStopRequested', {
        get: () => stopFlag.value, set: (v) => { stopFlag.value = v; }, configurable: true,
    });
    vm.createContext(sb);
    vm.runInContext(FLOW_SRC, sb);
    await sb.onAutoDelistAllPages();
    return { fetches, removes, statuses, last: statuses[statuses.length - 1] || '', sb };
}

async function checkAsync(name, fn) {
    try {
        await fn();
        console.log('PASS  ' + name);
    } catch (e) {
        failures++;
        console.log('FAIL  ' + name + ' —— ' + e.message);
    }
}

(async () => {
    await checkAsync('仿真1：跨 3 页收集（含跨页重复行）→ 全部范围按序下架，队列期间显示停止、结束后隐藏', async () => {
        const r = await simulateRun({
            pages: [[mkRow(1, 'AK', 100), mkRow(2, 'AWP', 200)], [mkRow(2, 'AWP', 200), mkRow(3, 'M4', 300)], [mkRow(4, 'Karambit', 400)]],
        });
        assert(r.fetches.join(',') === '0,100,200', '应请求 3 页，实际 ' + r.fetches.join(','));
        assert(r.removes.join(',') === '1,2,3,4', '应去重后按序下架 1,2,3,4，实际 [' + r.removes.join(',') + ']；状态轨迹: ' + r.statuses.join(' | '));
        assert(/跨页下架完成：成功 4 件/.test(r.last), '结束状态应为完成 4 件，实际 ' + r.last);
        assert(r.sb.__stopVisibleDuringRun === true, '队列运行期间停止按钮应可见');
        assert(r.sb.__stopVisibleAtEnd === false && r.sb.myListingsStopCapable === false, '结束后停止按钮应隐藏');
        assert(r.sb.myListingsBusy === false, '结束后 busy 应复位');
    });

    await checkAsync('仿真2：下架途中遇 429 → 不重试、立即中止，已成功的保留', async () => {
        const r = await simulateRun({
            pages: [[mkRow(1, 'AK', 1), mkRow(2, 'AWP', 2), mkRow(3, 'M4', 3)]],
            fail: { 2: { status: 429, code: 'RateLimited', message: 'RateLimited' } },
        });
        assert(r.removes.join(',') === '1,2', '429 后不得再发第 3 个请求，实际 ' + r.removes.join(','));
        assert(/已中止（触发 Steam 429 限流.*）：成功 1 件/.test(r.last), '状态应说明 429 中止与成功数，实际 ' + r.last);
    });

    await checkAsync('仿真3：点「停止」→ 当前请求完成后停手，后面的不再下架', async () => {
        const r = await simulateRun({ pages: [[mkRow(1, 'A', 1), mkRow(2, 'B', 2), mkRow(3, 'C', 3), mkRow(4, 'D', 4)]], stopAfterRemove: 1 });
        assert(r.removes.join(',') === '1', '停止后只应下架 1 件，实际 ' + r.removes.join(','));
        assert(/用户手动停止/.test(r.last), '状态应为用户手动停止，实际 ' + r.last);
        assert(r.sb.myListingsStopRequested === false, '结束后停止标志应复位');
    });

    await checkAsync('仿真4：非 429 连续失败 3 次 → 自动中止，不继续撞', async () => {
        const fail = { 1: { message: 'HTTP 500' }, 2: { message: 'HTTP 500' }, 3: { message: 'HTTP 500' } };
        const r = await simulateRun({
            pages: [[mkRow(1, 'A', 1), mkRow(2, 'B', 2), mkRow(3, 'C', 3), mkRow(4, 'D', 4), mkRow(5, 'E', 5)]], fail,
        });
        assert(r.removes.join(',') === '1,2,3', '连续失败 3 次后应停，实际 ' + r.removes.join(','));
        assert(/连续失败/.test(r.last), '状态应说明连续失败中止，实际 ' + r.last);
    });

    await checkAsync('仿真5：仅超价单 → 真实范围弹窗默认选中它，只下架本页检测为超价的挂单', async () => {
        const r = await simulateRun({
            pages: [[mkRow(1, 'AK', 500), mkRow(2, 'AWP', 200), mkRow(3, 'M4', 300), mkRow(4, 'Karambit', 900)]],
            priceCheck: [['1', { overpriced: true }], ['2', { overpriced: false }], ['3', { overpriced: false, unknown: true }]],
        });
        assert(r.removes.join(',') === '1', '应只下架 1，实际 [' + r.removes.join(',') + ']；状态: ' + r.last);
        const html = r.sb.__dialogHtml;
        assert(/<strong>4<\/strong> 件/.test(html) && /<strong>1<\/strong> 件/.test(html), '弹窗应展示 全部4 / 超价1 的计数');
        assert(/无参考价的 2 件不会动/.test(html), '弹窗应说明 2 件无参考价不会动');
    });

    await checkAsync('仿真5b：弹窗点「取消」→ 零写请求；没有超价检测结果时「仅超价单」为禁用', async () => {
        const a = await simulateRun({ pages: [[mkRow(1, 'A', 1), mkRow(2, 'B', 2)]], cancelDialog: true });
        assert(a.removes.length === 0 && /已取消跨页下架/.test(a.last), '取消后不得下架，实际 [' + a.removes.join(',') + '] ' + a.last);
        assert(a.sb.myListingsBusy === false, '取消后 busy 应复位');
        const b = await simulateRun({ pages: [[mkRow(1, 'A', 500)]], scope: 'overpriced' }); // 无检测结果
        assert(/value="overpriced" disabled/.test(b.sb.__dialogHtml), '无超价结果时该选项应禁用');
        assert(b.removes.join(',') === '1', '禁用时回落「全部」，实际 [' + b.removes.join(',') + ']');
    });

    await checkAsync('仿真6：收集阶段点停止 → 不进入下架，零写请求', async () => {
        const r = await simulateRun({ pages: [[mkRow(1, 'A', 1)], [mkRow(2, 'B', 2)]], stopDuringFetch: true });
        assert(r.removes.length === 0, '收集阶段停止后不得下架');
        assert(/已停止收集挂单/.test(r.last), '状态应为已停止收集，实际 ' + r.last);
    });

    await checkAsync('仿真7：接口首页 429 / 返回零行 → 明确报错，零写请求（不伪装成「没有挂单」）', async () => {
        const a = await simulateRun({ pages: [[mkRow(1, 'A', 1)]], fetch429: true });
        assert(a.removes.length === 0 && a.fetches.length === 1, '收集 429 不得重试也不得下架');
        assert(/跨页下架出错/.test(a.last), '应明确报错，实际 ' + a.last);
        const b = await simulateRun({ pages: [[]], totalCount: 7 });
        assert(b.removes.length === 0, '零行时不得下架');
        assert(/未返回可解析的挂单行/.test(b.last), '应报结构异常而非「没有符合条件的挂单」，实际 ' + b.last);
    });

    console.log('─'.repeat(50));
    if (failures) {
        console.error('测试失败 ' + failures + ' 项');
        process.exit(1);
    }
    console.log('全部通过');
})();
