/**
 * v1.6.0 市场交易记录汇总与导出 —— 离线测试
 *
 * 零外部依赖，直接 `node test/test-market-history.js` 即可。
 *
 * 测试思路：
 *   1. 从 steam-market-enhancer.user.js 中切出 v1.6.0 模块源码（真实实现，不复制粘贴）
 *   2. 用 vm 在沙箱里注入最小 DOM / 依赖桩，执行真实代码
 *   3. 行解析直接喂「真实的 Steam 市场页存档 HTML」，验证选择器与字段映射
 *
 * 不引入 jsdom：仓库既有测试（shared/run-tests.js）同样是零依赖手写 mock，
 * 这里用只覆盖 Steam 实际标记子集的微型 HTML 解析器 + 选择器引擎。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ============================================================
// 从 userscript 中抽取源码
// ============================================================

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
// 可选：本地保存的 Steam 市场页存档（真实页面 HTML）。
// 通过环境变量 SME_MARKET_REFERENCE_HTML 指定；未提供时相关用例自动跳过，
// 仓库里不存放任何本机路径。
const REFERENCE_HTML = process.env.SME_MARKET_REFERENCE_HTML || '';
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

/** 按花括号配对抽取函数/常量声明，跳过字符串、模板串、正则与注释 */
function extractBlock(src, startRe) {
    const m = startRe.exec(src);
    if (!m) throw new Error('无法定位源码片段: ' + startRe);
    let i = src.indexOf('{', m.index);
    if (i === -1) {
        // 单行声明（如 const X = ...;）
        const end = src.indexOf(';', m.index);
        return src.slice(m.index, end + 1);
    }
    let depth = 0;
    let j = i;
    let prevMeaningful = '';
    while (j < src.length) {
        const ch = src[j];
        const two = src.slice(j, j + 2);
        if (two === '//') { j = src.indexOf('\n', j); if (j === -1) break; continue; }
        if (two === '/*') { j = src.indexOf('*/', j) + 2; continue; }
        if (ch === '"' || ch === "'" || ch === '`') {
            const quote = ch;
            j++;
            while (j < src.length) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === quote) break;
                j++;
            }
            j++;
            prevMeaningful = quote;
            continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) { j++; break; } }
        if (!/\s/.test(ch)) prevMeaningful = ch;
        // 粗略识别正则字面量：前一个有效字符是 ( , = : ! & | ? { ; 且当前是 /
        else if (ch === '/' && '([=,:!&|?{;+*-~^%'.includes(prevMeaningful)) {
            j++;
            let inClass = false;
            while (j < src.length) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '[') inClass = true;
                else if (src[j] === ']') inClass = false;
                else if (src[j] === '/' && !inClass) break;
                else if (src[j] === '\n') break;
                j++;
            }
            j++;
            prevMeaningful = '/';
            continue;
        }
        j++;
    }
    return src.slice(m.index, j);
}

/**
 * v2.0.0 纯计算层（SME-PURE-LAYER）。
 * 货币映射与手续费取整口径已迁到这里 —— 旧的 CURRENCY_CODES_TO_ROUND /
 * CURRENCY_ID_TO_CODE 字面量表已废弃（见 docs/market-enhancer-research-2026-11.md）。
 */
const PURE_LAYER = (() => {
    const a = SCRIPT_SRC.indexOf('// ==================== v2.0.0 纯计算层开始（SME-PURE-LAYER）');
    const b = SCRIPT_SRC.indexOf('// ==================== v2.0.0 纯计算层结束', a);
    if (a === -1 || b === -1) throw new Error('未找到 v2.0.0 纯计算层边界标记');
    return SCRIPT_SRC.slice(a, b);
})();

// v2.3.0 纯计算层：calcReceivedAmount 改用 smeBinaryMaxFit 后必须一起切出
const PURE_LAYER_V230 = (() => {
    const a = SCRIPT_SRC.indexOf('// ===== v2.3.0 纯计算层开始');
    const b = SCRIPT_SRC.indexOf('// ===== v2.3.0 纯计算层结束', a);
    if (a === -1 || b === -1) throw new Error('未找到 v2.3.0 纯计算层边界标记');
    return SCRIPT_SRC.slice(a, b);
})();

function fn(name) {
    return extractBlock(SCRIPT_SRC, new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\('));
}
/** 抓取 `const NAME = <值>;` 声明，按实际起始括号类型配对（数组/对象/字符串/表达式） */
function constDecl(name) {
    const m = new RegExp('const\\s+' + name + '\\s*=').exec(SCRIPT_SRC);
    if (!m) throw new Error('无法定位常量: ' + name);
    let i = m.index + m[0].length;
    while (i < SCRIPT_SRC.length && /\s/.test(SCRIPT_SRC[i])) i++;
    const head = SCRIPT_SRC[i];
    if (head === '[' || head === '{') {
        const close = head === '[' ? ']' : '}';
        let depth = 0;
        for (let j = i; j < SCRIPT_SRC.length; j++) {
            const ch = SCRIPT_SRC[j];
            if (ch === '"' || ch === "'" || ch === '`') {
                const q = ch;
                j++;
                while (j < SCRIPT_SRC.length) {
                    if (SCRIPT_SRC[j] === '\\') { j += 2; continue; }
                    if (SCRIPT_SRC[j] === q) break;
                    j++;
                }
                continue;
            }
            if (ch === head) depth++;
            else if (ch === close) { depth--; if (depth === 0) return SCRIPT_SRC.slice(m.index, j + 1); }
        }
        throw new Error('常量括号未闭合: ' + name);
    }
    const end = SCRIPT_SRC.indexOf(';', i);
    return SCRIPT_SRC.slice(m.index, end + 1);
}

const MH_MODULE = (() => {
    const start = SCRIPT_SRC.indexOf('// ==================== v1.6.0 市场交易记录汇总与导出 ====================');
    const end = SCRIPT_SRC.indexOf('// ==================== 初始化 ====================');
    assert.ok(start > 0, '未找到 v1.6.0 模块起点');
    assert.ok(end > start, '未找到初始化段落终点');
    return SCRIPT_SRC.slice(start, end);
})();

// ============================================================
// 微型 HTML 解析器 + 选择器引擎（只覆盖 Steam 市场页的标记子集）
// ============================================================

const VOID_TAGS = new Set(['img', 'br', 'input', 'meta', 'link', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);

function decodeEntities(s) {
    return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, ent) => {
        if (ent[0] === '#') {
            const code = (ent[1] === 'x' || ent[1] === 'X') ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
        }
        const map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
        return Object.prototype.hasOwnProperty.call(map, ent) ? map[ent] : whole;
    });
}

class NNode {
    constructor(type) {
        this.type = type;       // 'root' | 'element' | 'text'
        this.tag = '';
        this.attrs = Object.create(null);
        this.children = [];
        this.parent = null;
        this._text = '';
    }
    get textContent() {
        if (this.type === 'text') return this._text;
        let out = '';
        for (const c of this.children) out += c.textContent;
        return out;
    }
    get id() { return this.attrs.id || ''; }
    get src() { return this.attrs.src || ''; }
    getAttribute(name) {
        const v = this.attrs[String(name).toLowerCase()];
        return v === undefined ? null : v;
    }
    querySelector(sel) { const r = collect(this, sel); return r.length ? r[0] : null; }
    querySelectorAll(sel) { return collect(this, sel); }
}

function parseHTML(html) {
    const root = new NNode('root');
    const stack = [root];
    const push = (node) => { node.parent = stack[stack.length - 1]; stack[stack.length - 1].children.push(node); };
    const addText = (raw) => {
        if (!raw) return;
        const t = new NNode('text');
        t._text = decodeEntities(raw);
        push(t);
    };

    let i = 0;
    while (i < html.length) {
        const lt = html.indexOf('<', i);
        if (lt === -1) { addText(html.slice(i)); break; }
        if (lt > i) addText(html.slice(i, lt));
        if (html.startsWith('<!--', lt)) {
            const e = html.indexOf('-->', lt);
            i = e === -1 ? html.length : e + 3;
            continue;
        }
        if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
            const e = html.indexOf('>', lt);
            i = e === -1 ? html.length : e + 1;
            continue;
        }
        if (html.startsWith('</', lt)) {
            const gt = html.indexOf('>', lt);
            if (gt === -1) break;
            const name = html.slice(lt + 2, gt).trim().toLowerCase();
            for (let k = stack.length - 1; k > 0; k--) {
                if (stack[k].tag === name) { stack.length = k; break; }
            }
            i = gt + 1;
            continue;
        }
        const gt = html.indexOf('>', lt);
        if (gt === -1) { addText(html.slice(lt)); break; }
        let raw = html.slice(lt + 1, gt);
        const selfClose = raw.endsWith('/');
        if (selfClose) raw = raw.slice(0, -1);
        const m = raw.match(/^([a-zA-Z][\w:-]*)/);
        if (!m) { addText(html.slice(lt, gt + 1)); i = gt + 1; continue; }
        const tag = m[1].toLowerCase();
        const node = new NNode('element');
        node.tag = tag;
        const attrRe = /([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
        const rest = raw.slice(m[1].length);
        let am;
        while ((am = attrRe.exec(rest)) !== null) {
            const val = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : ''));
            node.attrs[am[1].toLowerCase()] = decodeEntities(val);
        }
        push(node);
        i = gt + 1;
        if (!selfClose && !VOID_TAGS.has(tag)) stack.push(node);
    }
    return root;
}

function parseCompound(sel) {
    const c = { tag: null, classes: [], id: null, attrs: [] };
    const re = /([a-zA-Z][\w-]*)|\.([\w-]+)|#([\w-]+)|\[([\w:.-]+)(?:([~^$*|]?=)\s*"?'?([^\]"']*)"?'?)?\]/g;
    let m;
    while ((m = re.exec(sel)) !== null) {
        if (m[1]) c.tag = m[1].toLowerCase();
        else if (m[2]) c.classes.push(m[2]);
        else if (m[3]) c.id = m[3];
        else if (m[4]) c.attrs.push({ name: m[4].toLowerCase(), op: m[5] || null, value: m[6] !== undefined ? m[6] : null });
    }
    return c;
}

function matchCompound(node, c) {
    if (node.type !== 'element') return false;
    if (c.tag && node.tag !== c.tag) return false;
    if (c.id && node.attrs.id !== c.id) return false;
    for (const cls of c.classes) {
        const list = (node.attrs.class || '').split(/\s+/);
        if (!list.includes(cls)) return false;
    }
    for (const a of c.attrs) {
        const v = node.attrs[a.name];
        if (v === undefined) return false;
        if (!a.op) continue;
        if (a.op === '^=' && !v.startsWith(a.value)) return false;
        if (a.op === '$=' && !v.endsWith(a.value)) return false;
        if (a.op === '*=' && !v.includes(a.value)) return false;
        if (a.op === '=' && v !== a.value) return false;
        if (a.op === '~=' && !v.split(/\s+/).includes(a.value)) return false;
    }
    return true;
}

function walk(node, cb) {
    cb(node);
    for (const c of node.children) walk(c, cb);
}

function collect(root, selector) {
    const parts = selector.trim().split(/\s+/).map(parseCompound);
    let current = [root];
    for (const p of parts) {
        const next = [];
        for (const node of current) walk(node, (el) => { if (matchCompound(el, p)) next.push(el); });
        current = next;
    }
    return current;
}

// ============================================================
// 依赖桩
// ============================================================

function makeSandbox(overrides) {
    const toastLog = [];
    const stubElement = () => ({
        style: { setProperty() {} },
        classList: { add() {}, remove() {}, toggle() {} },
        setAttribute() {}, addEventListener() {}, appendChild() {},
        remove() {}, click() {}, focus() {}, contains: () => false,
    });

    const store = new Map();
    const sandbox = {
        VERSION: '1.6.0-test',
        PREFIX: 'sme',
        console,
        setTimeout, clearTimeout, setInterval, clearInterval,
        Promise, Math, JSON, Date, Number, String, Array, Object, Map, Set, RegExp, Error, isNaN, parseInt, parseFloat, encodeURIComponent,
        Infinity,
        Blob: typeof Blob !== 'undefined' ? Blob : function () {},
        URL: { createObjectURL: () => 'blob:stub', revokeObjectURL() {} },

        document: {
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: stubElement,
            body: { appendChild() {}, contains: () => false },
        },
        localStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, String(v)),
            removeItem: (k) => store.delete(k),
            get length() { return store.size; },
        },
        DOMParser: class { parseFromString(html) { return parseHTML(html); } },
        GM_addStyle() {},
        unsafeWindow: {},

        // --- 依赖桩 ---
        h(tag, props = {}, children = []) {
            const el = stubElement();
            el.tagName = tag;
            el.textContent = '';
            return el;
        },
        escapeHtml: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
        )),
        toast: (msg, type) => { toastLog.push({ msg, type }); },
        sleep: (ms) => new Promise((r) => setTimeout(r, 0)),
        L() {}, W() {},
        settings: {
            _v: Object.assign({
                marketHistoryPageSize: 100,
                marketHistoryDelay: 700,
                marketHistoryTopN: 20,
                marketHistoryFormat: 'csv',
                marketHistoryPanel: true,
            }, (overrides && overrides.settings) || {}),
            get(k) { return this._v[k]; },
            set(k, v) { this._v[k] = v; },
        },
        cache: {
            _m: new Map(),
            get(k) { return this._m.has(k) ? this._m.get(k) : null; },
            set(k, v) { this._m.set(k, v); },
            clear() { this._m.clear(); },
        },
        smeRequest: async () => { throw new Error('smeRequest 未桩接'); },
        SME_ERR: {
            RATE_LIMITED: 'RateLimited', BAD_REQUEST: 'BadRequest', AUTH: 'AuthError',
            TIMEOUT: 'Timeout', SERVER: 'ServerError', NETWORK: 'NetworkError',
        },
        friendlyError: (e) => (e && e.message) ? e.message : String(e),
        getSteamId: () => '76561190000000000',
        detectPageType: () => 'browse',
        showConfirmDialog: async () => true,
        ICONS: new Proxy({}, { get: () => '' }),
        RETRY_BACKOFF_MIN: 30000,
        RETRY_BACKOFF_MAX: 45000,
        formatCentsStr: (cents) => (cents / 100).toFixed(2),
        // v2.18.0 桩：最小符号币种检测（mhParseRow / mhLoadCache 迁移依赖；
        // 真实 detectCurrencyFromText 及其符号表的完整行为不在本文件切片内）
        detectCurrencyFromText: (t) => {
            const s = String(t || '');
            if (s.includes('₹')) return { code: 'INR', dc: false };
            if (/¥/.test(s) && !/JP¥|JPY/i.test(s)) return { code: 'CNY', dc: false };
            if (/€/.test(s)) return { code: 'EUR', dc: true };
            if (/\$/.test(s)) return { code: 'USD', dc: false };
            return null;
        },
        __toastLog: toastLog,
    };

    if (overrides) Object.assign(sandbox, overrides.globals || {});

    // 真实的手续费 / 价格解析实现（从 userscript 中抽取）
    const real = [
        'let _walletInfo = null;',
        PURE_LAYER,
        PURE_LAYER_V230,
        fn('getCurrencyCode'),
        fn('getWalletInfo'),
        fn('parsePriceToCents'),
        fn('calcAmountToSend'),
        fn('calcReceivedAmount'),
        fn('priceBeforeFees'),
    ].join('\n');

    const source = `(function () {\n'use strict';\n${real}\n${MH_MODULE}\n`
        + 'return { mhParseRows, mhParseRow, mhParseDateText, mhAssignTimestamps, mhToTs, '
        + 'mhSummarize, mhToCsv, mhToJson, mhCsvCell, mhDetectAction, mhNormalizeName, '
        + 'mhBuildAppIdMap, mhApplyAppIds, mhFmtTs, mhMonthKey, mhFetchAll, mhState, '
        + 'mhPageSize, mhPageDelay, mhEstimateSeconds, mhMarketUrl, priceBeforeFees, '
        + 'parsePriceToCents, getWalletInfo, '
        + 'mhMedian, mhHoldStats, mhFmtDuration, mhDaily, mhDayKey, mhMonthlySeries, '
        + 'mhPriceBuckets, mhDecorate, mhToTsv, mhToMarkdown, mdCell, mhCurrencyCode, '
        + 'mhFilteredRows, mhLedgerDimKey, mhLedgerDimOptions, mhRobustDomain, mhAxisNum, '
        + 'mhLoadCache, mhSaveCache, mhRowKey, mhCacheKey, mhFetchButtonMeta, mhCooldownLeft, '
        + 'mhUi, MH_EXPORT_FORMATS, MH_CSS, MH_CAL_SCALE, MH_CAL_EMPTY, mhCalLevel };\n})()';

    const context = vm.createContext(sandbox);
    const api = vm.runInContext(source, context, { filename: 'mh-module.js' });
    api.__sandbox = sandbox;
    return api;
}

// ============================================================
// 测试
// ============================================================

/** vm 沙箱内创建的对象来自另一个 realm，原型不同会让 deepStrictEqual 失败；序列化回本 realm 再比较 */
function plain(v) { return JSON.parse(JSON.stringify(v)); }
const API = makeSandbox();
let REFERENCE_ROWS_HTML = '';
if (fs.existsSync(REFERENCE_HTML)) {
    const html = fs.readFileSync(REFERENCE_HTML, 'utf8');
    // 只取「我的市场历史记录」表格区域，避免解析整页无关内容
    const from = html.indexOf('<div id="tabContentsMyMarketHistoryRows">');
    const to = html.indexOf('<div id="tabContentsMyMarketHistory_ctn"');
    REFERENCE_ROWS_HTML = from > 0 && to > from ? html.slice(from, to) : '';
}

test('行解析：从真实 Steam 页面存档中解析历史记录', (t) => {
    if (!REFERENCE_ROWS_HTML) {
        return t.skip('参考页面存档不存在：' + REFERENCE_HTML);
    }
    const rows = API.mhParseRows(REFERENCE_ROWS_HTML);
    assert.ok(rows.length >= 10, `应至少解析出 10 行，实际 ${rows.length}`);
    assert.equal(rows.length, 10);

    const first = rows[0];
    assert.equal(first.name, 'M4A1消音版 | 幽独');
    assert.equal(first.game, 'Counter-Strike 2');
    assert.equal(first.action, 'sold', '「已售出」应识别为卖出');
    assert.equal(first.actionLabel, '卖出');
    assert.equal(first.priceCents, 15602, '₹ 156.02 → 15602 分');
    assert.equal(first.eventId, '4345241138893612667');
    assert.equal(first.listingId, '523138308581041561');
    assert.equal(first.tradeDateText, '10 月 18 日');
    assert.match(first.image, /^https:\/\/community\.fastly\.steamstatic\.com\/economy\/image\/.+\/62fx62f$/,
        '应从 srcset 取 1x 完整地址');

    // 第 3 行带「(待处理)」
    const pendingRow = rows.find((r) => r.pending);
    assert.ok(pendingRow, '应识别出待处理记录');
    assert.equal(pendingRow.priceCents, 12904);

    // 最后一行是买入
    const last = rows[rows.length - 1];
    assert.equal(last.action, 'bought');
    assert.equal(last.name, '优良 比利时拉坎诺斯犬');
    assert.equal(last.game, '电子木鱼');
    assert.equal(last.priceCents, 300, '₹ 3 → 300 分');

    // 无名称的噪声行应被丢弃
    assert.ok(rows.every((r) => r.name && r.listingId));
});

test('行解析：价格文本解析覆盖多种货币写法', () => {
    const cases = [
        ['₹ 156.02', 15602],
        ['$0.03', 3],
        ['₹ 3', 300],
        ['¥1,234.56', 123456],
        ['₹ 1,23,456.78', 12345678],   // 印度 lakh 分组
        ['10 863,00', 1086300],        // 空格千分位 + 逗号小数
    ];
    for (const [text, expected] of cases) {
        assert.equal(API.parsePriceToCents(text), expected, text);
    }
});

test('动作识别：只承认卖出与买入两种交易类型', () => {
    assert.equal(API.mhDetectAction('已售出: 10 月 18 日').key, 'sold');
    assert.equal(API.mhDetectAction('已购买: 8 月 21 日').key, 'bought');
    assert.equal(API.mhDetectAction('Sold on Oct 18').key, 'sold');
    // 「已上架 / 已取消」是挂单的动作过程而非交易，不再作为独立类型，统一归入 other
    assert.equal(API.mhDetectAction('已上架: 1 月 1 日').key, 'other');
    assert.equal(API.mhDetectAction('已取消: 1 月 1 日').key, 'other');
    assert.equal(API.mhDetectAction('').key, 'other');
    assert.equal(API.mhDetectAction('随便什么文本').key, 'other');
});

test('日期解析与跨年推断', () => {
    assert.deepEqual(plain(API.mhParseDateText('10 月 18 日')), { year: null, month: 10, day: 18 });
    assert.deepEqual(plain(API.mhParseDateText('8月21日')), { year: null, month: 8, day: 21 });
    assert.deepEqual(plain(API.mhParseDateText('Oct 18, 2025')), { year: 2025, month: 10, day: 18 });
    assert.deepEqual(plain(API.mhParseDateText('2025-10-18')), { year: 2025, month: 10, day: 18 });
    assert.equal(API.mhParseDateText(''), null);

    // 接口按倒序返回：月份回大即跨年。构造「近 → 远、且中途跨年」的序列。
    const mk = (tradeDateText, listedDateText) => ({
        tradeDateText, listedDateText, tradeTs: 0, listedTs: 0,
    });
    const FIAT = [
        ['10 月 15 日', '10 月 13 日'],
        ['9 月 28 日', '9 月 26 日'],
        ['1 月 20 日', '1 月 18 日'],
        ['12 月 25 日', '12 月 23 日'],
    ];
    const rows = FIAT.map(([a, b]) => mk(a, b));
    API.mhAssignTimestamps(rows);
    const yearOf = (ts) => new Date(ts).getFullYear();
    const baseYear = new Date().getFullYear();
    assert.equal(yearOf(rows[0].tradeTs), baseYear, '最近一条取当前年');
    assert.equal(yearOf(rows[1].tradeTs), baseYear);
    assert.equal(yearOf(rows[2].tradeTs), baseYear);
    assert.equal(yearOf(rows[3].tradeTs), baseYear - 1, '月份回大 → 上一年');
    for (const r of rows) {
        assert.ok(r.listedTs <= r.tradeTs, '上架日期不得晚于交易日期');
        assert.ok(r.tradeTs > 0);
    }
    // 时间戳应严格不增（倒序）
    for (let i = 1; i < rows.length; i++) {
        assert.ok(rows[i].tradeTs <= rows[i - 1].tradeTs, '倒序输入应得到不增的时间戳');
    }

    // 游标模式：分批调用与一次性调用结果一致
    const split = FIAT.map(([a, b]) => mk(a, b));
    const cursor = API.mhAssignTimestamps(split.slice(0, 2), null);
    API.mhAssignTimestamps(split.slice(2), cursor);
    const oneShot = FIAT.map(([a, b]) => mk(a, b));
    API.mhAssignTimestamps(oneShot);
    assert.deepEqual(plain(split.map((r) => r.tradeTs)), plain(oneShot.map((r) => r.tradeTs)));
    assert.ok(split.every((r) => r.tradeTs > 0), '分批处理后每条都应有时间戳');
});

test('时间戳与月份键格式化', () => {
    const ts = new Date(2026, 9, 18, 14, 5, 9).getTime();
    assert.equal(API.mhFmtTs(ts), '2026-10-18 14:05:09');
    assert.equal(API.mhFmtTs(0), '');
    assert.equal(API.mhMonthKey(ts), '2026-10');
    assert.equal(API.mhMonthKey(0), '');
});

test('汇总：笔数、金额与手续费估算', () => {
    const rows = [
        { name: 'A', game: 'G1', action: 'sold', priceCents: 15602, tradeTs: new Date(2026, 9, 18).getTime(), listedTs: 0 },
        { name: 'A', game: 'G1', action: 'sold', priceCents: 15661, tradeTs: new Date(2026, 9, 18).getTime(), listedTs: 0 },
        { name: 'B', game: 'G1', action: 'bought', priceCents: 4702, tradeTs: new Date(2026, 8, 5).getTime(), listedTs: 0 },
        { name: 'C', game: 'G2', action: 'other', actionLabel: '其他', priceCents: 0, tradeTs: new Date(2026, 8, 5).getTime(), listedTs: 0 },
        { name: 'D', game: 'G2', action: 'other', actionLabel: '其他', priceCents: 0, tradeTs: 0, listedTs: 0 },
    ];
    const s = API.mhSummarize(rows);
    assert.equal(s.count, 5);
    assert.equal(s.sold.count, 2);
    assert.equal(s.sold.grossCents, 31263);
    assert.equal(s.bought.count, 1);
    assert.equal(s.bought.grossCents, 4702);
    assert.equal(s.other, 2);
    // v1.6.2：已移除 listed / canceled 计数（上架/取消不是交易类型）
    assert.equal(s.listed, undefined, '不再统计「上架」');
    assert.equal(s.canceled, undefined, '不再统计「取消」');

    // 15602 分 → 卖家到手 13568 分（Steam 5% + 发行商 10%，floor 取整）
    assert.equal(API.priceBeforeFees(15602), 13568);
    const net = API.priceBeforeFees(15602) + API.priceBeforeFees(15661);
    assert.equal(s.sold.netCents, net);
    assert.equal(s.sold.feeCents, 31263 - net);
    assert.ok(s.sold.feeCents > 0 && s.sold.netCents < s.sold.grossCents);
    assert.equal(s.grossCents, 31263 - 4702);
    assert.equal(s.netCents, net - 4702);

    // 分组
    assert.equal(s.byItem[0].name, 'A');
    assert.equal(s.byItem[0].count, 2);
    assert.equal(s.byItem[0].soldCents, 31263);
    assert.equal(s.byGame.length, 2);
    assert.deepEqual(plain(s.byMonth.map((m) => m.month)), ['2026-10', '2026-09']);
    assert.equal(s.firstTs, new Date(2026, 8, 5).getTime());
    assert.equal(s.lastTs, new Date(2026, 9, 18).getTime());
});

test('汇总：空输入不崩溃', () => {
    const s = API.mhSummarize([]);
    assert.equal(s.count, 0);
    assert.equal(s.netCents, 0);
    assert.equal(s.firstTs, 0);
    assert.deepEqual(plain(s.byItem), []);
});

test('CSV：转义、BOM 与汇总尾块', () => {
    const rows = [
        {
            eventId: '1', listingId: '2', name: 'M4A1, 消音版 "幽独"', game: 'CS2', appId: '730',
            actionLabel: '卖出', pending: false, priceText: '₹ 156.02', priceCents: 15602,
            tradeDateText: '10 月 18 日', tradeTs: new Date(2026, 9, 18).getTime(),
            listedDateText: '10 月 18 日', listedTs: new Date(2026, 9, 18).getTime(),
            counterpart: '', image: 'https://example/i.png',
        },
    ];
    const csv = API.mhToCsv(rows, API.mhSummarize(rows));
    assert.ok(csv.charCodeAt(0) === 0xFEFF, '应带 UTF-8 BOM 供 Excel 识别');
    const body = csv.slice(1);
    const lines = body.split('\r\n');
    assert.equal(lines[0].split(',')[3], '物品名称');
    assert.ok(lines[1].includes('"M4A1, 消音版 ""幽独"""'), '逗号与引号应被正确转义');
    assert.ok(lines[1].includes('https://steamcommunity.com/market/listings/730/'));
    assert.ok(!/[\n\r]/.test(lines[1]), '单条记录不得换行');
    assert.ok(body.includes('净收益'));
    assert.ok(body.includes('估算手续费'));
});

test('JSON：结构完整且可解析', () => {
    const rows = [{
        eventId: '1', listingId: '2', name: 'A', game: 'G', appId: '730',
        action: 'sold', actionLabel: '卖出', pending: false, priceText: '$1.00', priceCents: 100,
        tradeDateText: '10 月 18 日', tradeTs: new Date(2026, 9, 18).getTime(),
        listedDateText: '', listedTs: 0, counterpart: '', image: '',
    }];
    const parsed = JSON.parse(API.mhToJson(rows, API.mhSummarize(rows)));
    assert.equal(parsed.meta.recordCount, 1);
    assert.equal(parsed.meta.currency, 'USD');
    assert.ok(parsed.meta.generatedAt);
    assert.equal(parsed.summary.sold.count, 1);
    assert.equal(parsed.summary.sold.gross, 1);
    assert.equal(parsed.transactions.length, 1);
    assert.equal(parsed.transactions[0].name, 'A');
    assert.equal(parsed.transactions[0].price, 1);
    assert.equal(parsed.transactions[0].appId, '730');
    assert.ok(Array.isArray(parsed.byItem) && Array.isArray(parsed.byGame) && Array.isArray(parsed.byMonth));
    assert.ok(parsed.summary.period.from && parsed.summary.period.to);
});

test('AppID 尽力推断：命中则填，未命中留空', () => {
    const map = API.mhBuildAppIdMap({
        730: { 6: { '111': { market_hash_name: 'M4A1消音版 | 幽独', name: 'M4A1-Silencer' } } },
    });
    assert.equal(map.get('M4A1消音版 | 幽独'), '730');
    const rows = [
        { name: 'M4A1消音版 | 幽独', appId: '' },
        { name: 'm4a1消音版 | 幽独', appId: '' },   // 归一化后命中
        { name: '完全不存在的物品', appId: '' },
    ];
    API.mhApplyAppIds(rows, map);
    assert.equal(rows[0].appId, '730');
    assert.equal(rows[1].appId, '730', '大小写/空白差异应能归一化命中');
    assert.equal(rows[2].appId, '', '查不到时留空而非报错');
    assert.equal(API.mhBuildAppIdMap(null).size, 0);
    assert.equal(API.mhNormalizeName(' A™  B '), 'a b');
});

/** 生成一页历史记录 HTML。base 必须全局唯一——真实 Steam 的 eventId 不会跨页重复。 */
function mhPageHtml(names, base) {
    return names.map((n, i) => {
        const id = base + i;
        return `<div class="market_listing_row market_recent_listing_row" id="history_row_${id}_${id}">`
            + `<div class="market_listing_their_price"><span class="market_listing_price">₹ 1.00</span></div>`
            + `<div class="market_listing_right_cell market_listing_listed_date can_combine">10 月 18 日</div>`
            + `<div class="market_listing_right_cell market_listing_listed_date can_combine">10 月 17 日</div>`
            + `<div class="market_listing_item_name_block"><span class="market_listing_item_name">${n}</span>`
            + `<span class="market_listing_game_name">G</span>`
            + `<div class="market_listing_listed_date_combined">已售出: 10 月 18 日</div></div></div>`;
    }).join('');
}
function mhNames(from, n) {
    return Array.from({ length: n }, (_, i) => 'A' + (from + i));
}
const mhReadStart = (url) => parseInt(new URL(url).searchParams.get('start'), 10);

test('分页抓取：翻页偏移、终止条件与增量缓存', async () => {
    // mhPageSize() 下限为 10，故用 10 条/页构造
    const PAGES = [
        { from: 1, n: 10 },
        { from: 11, n: 10 },
        { from: 21, n: 5 },   // 末页不足一页
    ];
    const calls = [];
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async (url) => {
                // v3.7.0：主脚本会先探测新版 QueryMyHistory；本用例只验旧接口分页，
                // 用一个「结构不认」的响应让它自动降级，且不混入 start 序列。
                if (url.indexOf('/market/actions') >= 0) return { data: { eResult: 8 } };
                const start = mhReadStart(url);
                calls.push(start);
                const page = PAGES[start / 10];
                // total_count 故意报 100，让循环依赖「末页不足一页」来终止
                if (!page) return { success: true, results_html: '', total_count: 100, assets: {} };
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(page.from, page.n), start + 1),
                    total_count: 100,
                    assets: {},
                };
            },
        },
    });

    await api.mhFetchAll();

    assert.deepEqual(calls, [0, 10, 20], '应以实际条数递增 start');
    assert.equal(api.mhState.rows.length, 25, '末页不足一页时停止');
    // v1.6.8：total_count 是历史累计总数，而接口只开放有限窗口。
    // 末页不足一页即代表已到接口边界，必须以实抓量为准，
    // 否则 complete 永远为 false、「继续」按钮会陷入点了没进展的死循环。
    assert.equal(api.mhState.totalCount, 25, 'totalCount 应以实际索引到���量为准');
    assert.equal(api.mhState.fetching, false);
    assert.equal(api.mhState.complete, true, '抓完应标记 complete');
    assert.equal(api.mhState.nextOffset, 25, 'nextOffset 应等于已消费到的位置');
    assert.equal(plain(api.mhState.rows.map((r) => r.name))[0], 'A1');
    assert.equal(plain(api.mhState.rows.map((r) => r.name))[24], 'A25');
    assert.ok(api.mhState.rows.every((r) => r.tradeTs > 0), '每条都应推断出时间戳');
    assert.equal(api.__sandbox.cache._m.size, 1, '完成后应写入本地缓存');
});

test('分页抓取：限流时暂停而非报错，进度完整保留', async () => {
    // 第 2 页开始持续限流：应保存前 10 条 + 断点 + 进入冷却，而不是抛错丢状态
    let calls = 0;
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async (url) => {
                calls++;
                if (mhReadStart(url) > 0) {
                    const e = new Error('RateLimited');
                    e.code = 'RateLimited';
                    throw e;
                }
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(1, 10), 1),
                    total_count: 100,
                    assets: {},
                };
            },
            RETRY_BACKOFF_MIN: 0,
            RETRY_BACKOFF_MAX: 1,
        },
    });

    await api.mhFetchAll();

    assert.equal(api.mhState.fetching, false, '必须复位 fetching');
    assert.equal(api.mhState.rows.length, 10, '已抓取的 10 条必须保留');
    assert.equal(api.mhState.nextOffset, 10, '断点必须落在下一页起点');
    assert.equal(api.mhState.paused, true, '应进入限流暂停态');
    assert.ok(api.mhState.nextAt > Date.now(), '应设置冷却到期时间');
    assert.equal(api.mhState.complete, false, '未抓完不得标记 complete');

    // 缓存里必须有断点元数据，刷新后才能续传
    const saved = plain([...api.__sandbox.cache._m.values()][0]);
    assert.equal(saved._v, 2);
    assert.equal(saved.nextOffset, 10);
    assert.equal(saved.paused, true);
    assert.equal(saved.rows.length, 10);

    // 提示语应是 warning 而非 error（限流不是硬错误）
    const kinds = api.__sandbox.__toastLog.map((t) => t.type);
    assert.ok(kinds.includes('warning'), '限流应给出 warning 提示');
});

test('断点续传：再次调用从 nextOffset 继续，不重抓已索引部分', async () => {
    const calls = [];
    let total = 30;
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async (url) => {
                // 同上：新接口探测不参与旧接口分页断言
                if (url.indexOf('/market/actions') >= 0) return { data: { eResult: 8 } };
                const start = mhReadStart(url);
                calls.push(start);
                const n = Math.min(10, total - start);
                if (n <= 0) return { success: true, results_html: '', total_count: total, assets: {} };
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(start + 1, n), start + 1),
                    total_count: total,
                    assets: {},
                };
            },
        },
    });

    // 第一次：只抓够 1 页就人为中断
    api.mhState.rows = [];
    api.mhState.nextOffset = 0;
    let guard = 0;
    const realRequest = api.__sandbox.smeRequest;
    api.__sandbox.smeRequest = async (url) => {
        const r = await realRequest(url);
        // 新接口探测不算「已发一页」，别让旧接口用例在探测阶段就 abort
        if (url.indexOf('/market/actions') < 0 && ++guard >= 1) api.mhState.abort = true;
        return r;
    };
    await api.mhFetchAll();
    assert.equal(api.mhState.rows.length, 10);
    assert.equal(api.mhState.complete, false);

    // 第二次：应从 10 开始，绝不重抓 0
    api.mhState.abort = false;
    api.__sandbox.smeRequest = realRequest;
    await api.mhFetchAll();

    assert.ok(!calls.includes(0) || calls.filter((c) => c === 0).length === 1,
        'start=0 只应在第一次出现');
    assert.deepEqual(calls, [0, 10, 20], '续传应接着 10、20 往后走');
    assert.equal(api.mhState.rows.length, 30, '两次累计应覆盖全部 30 条');
    assert.equal(api.mhState.complete, true);
    assert.deepEqual(plain(api.mhState.rows.map((r) => r.name)),
        plain(Array.from({ length: 30 }, (_, i) => 'A' + (i + 1))), '顺序应保持倒序接口原样，无重复无遗漏');
});

test('去重：索引期间新增交易导致的重叠不会产生重复条目', async () => {
    // 场景：已抓到 A1..A10；此时 Steam 新增 2 条交易，倒序列表整体后移，
    // 同一个 start 再次请求会返回 A3..A12 —— 其中 A3..A10 与已有重复。
    const calls = [];
    const total = 22;
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async (url) => {
                const start = mhReadStart(url);
                calls.push(start);
                // 首次列表：N1..N22（最新在前）
                const base = start === 0 ? 1 : start + 3;   // 模拟新增 2 条后整体后移
                const n = Math.min(10, total - base + 1);
                if (n <= 0) return { success: true, results_html: '', total_count: total, assets: {} };
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(base, n), base),
                    total_count: total,
                    assets: {},
                };
            },
        },
    });

    let guard = 0;
    const realRequest = api.__sandbox.smeRequest;
    api.__sandbox.smeRequest = async (url) => {
        const r = await realRequest(url);
        // 新接口探测不算「已发一页」，别让旧接口用例在探测阶段就 abort
        if (url.indexOf('/market/actions') < 0 && ++guard >= 1) api.mhState.abort = true;
        return r;
    };
    await api.mhFetchAll();
    api.mhState.abort = false;
    api.__sandbox.smeRequest = realRequest;
    await api.mhFetchAll();

    const ids = plain(api.mhState.rows.map((r) => r.eventId));
    assert.equal(new Set(ids).size, ids.length, 'eventId 不得重复');
    // 偏移按接口返回条数推进，去重后仍要继续往后走
    assert.ok(calls.length >= 3, '应持续向后翻页');
    assert.equal(api.mhState.complete, true);
});

test('已完成索引：再次调用不会重复请求', async () => {
    let calls = 0;
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async () => {
                calls++;
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(1, 10), 1),
                    total_count: 10,
                    assets: {},
                };
            },
        },
    });
    await api.mhFetchAll();
    assert.equal(api.mhState.complete, true);
    const after = calls;
    await api.mhFetchAll();
    assert.equal(calls, after, '已完整索引时不应再发请求');
});

test('缓存往返：断点元数据可持久化并恢复', async () => {
    const api = makeSandbox({ settings: { marketHistoryPageSize: 10 } });
    api.mhState.rows = [mkRow({ eventId: 'e1' }), mkRow({ eventId: 'e2' })];
    api.mhState.totalCount = 100;
    api.mhState.nextOffset = 2;
    api.mhState.complete = false;
    api.mhState.paused = true;
    api.mhState.nextAt = Date.now() + 600000;
    api.mhSaveCache();

    // 模拟重新加载页面
    const api2 = makeSandbox({ settings: { marketHistoryPageSize: 10 } });
    api2.__sandbox.cache._m = api.__sandbox.cache._m;
    const loaded = api2.mhLoadCache();
    assert.equal(loaded, true);
    assert.equal(api2.mhState.rows.length, 2);
    assert.equal(api2.mhState.nextOffset, 2, 'nextOffset 必须恢复');
    assert.equal(api2.mhState.complete, false);
    assert.equal(api2.mhState.paused, true, '冷却中的暂停态必须恢复');
    assert.ok(api2.mhState.nextAt > 0, '冷却到期时间必须恢复');
});

test('缓存降级：v1 旧缓存仍可续传', async () => {
    const api = makeSandbox({});
    // 直接用模块自己的 key 生成器，避免手写前缀与实现漂移
    api.__sandbox.cache._m.set(api.mhCacheKey(), {
        rows: [mkRow({ eventId: 'x1' }), mkRow({ eventId: 'x2' }), mkRow({ eventId: 'x3' })],
        total: 50,
        at: Date.now(),
    });
    const loaded = api.mhLoadCache();
    assert.equal(loaded, true, '旧缓存不应被丢弃');
    assert.equal(api.mhState.rows.length, 3);
    assert.equal(api.mhState.nextOffset, 3, '应按已有条数降级推算断点');
    assert.equal(api.mhState.complete, false, '3 < 50 不得判定为完成');
});

test('分页抓取：非限流错误仍走错误提示，但保留已抓进度', async () => {
    let calls = 0;
    const api = makeSandbox({
        settings: { marketHistoryPageSize: 10 },
        globals: {
            smeRequest: async (url) => {
                if (mhReadStart(url) > 0) {
                    const e = new Error('BadRequest');
                    e.code = 'BadRequest';
                    throw e;
                }
                calls++;
                return {
                    success: true,
                    results_html: mhPageHtml(mhNames(1, 10), 1),
                    total_count: 100,
                    assets: {},
                };
            },
            RETRY_BACKOFF_MIN: 0,
            RETRY_BACKOFF_MAX: 1,
        },
    });
    await api.mhFetchAll();
    assert.equal(api.mhState.fetching, false, '失败后必须复位 fetching，否则后续按钮永久禁用');
    assert.equal(api.mhState.rows.length, 10, '已抓取的数据必须保留');
    assert.equal(api.mhState.nextOffset, 10, '断点必须保留');
    assert.equal(api.mhState.paused, false, '非限流错误不进入冷却');
    const toasts = api.__sandbox.__toastLog.filter((t) => t.type === 'error');
    assert.ok(toasts.length >= 1, '应给出错误提示');
});

test('分页参数受设置约束（Steam 单页上限 100）', () => {
    const api = makeSandbox({ globals: {}, settings: { marketHistoryPageSize: 5000, marketHistoryDelay: 1 } });
    assert.equal(api.mhPageSize(), 100, '不得超过 Steam 单页硬上限');
    assert.equal(api.mhPageDelay(), 200, '间隔下限 200ms');

    const api2 = makeSandbox({ settings: { marketHistoryPageSize: 100 } });
    api2.mhState.totalCount = 5266;
    assert.equal(api2.mhPageSize(), 100);

    // 诊断：设置覆盖必须真正传进沙箱，否则后续分页用例全部失真
    const api3 = makeSandbox({ settings: { marketHistoryPageSize: 50 } });
    assert.equal(api3.__sandbox.settings._v.marketHistoryPageSize, 50, '覆盖应写入 settings._v');
    assert.equal(api3.mhPageSize(), 50, 'settings 覆盖应生效');
    assert.equal(api3.__sandbox.__toastLog.length, 0);

    assert.equal(api2.mhEstimateSeconds(), Math.ceil(5266 / 100) * 0.7, '预估 53 页 × 0.7s');
});

test('CSV 单元格转义边界', () => {
    assert.equal(API.mhCsvCell('plain'), 'plain');
    assert.equal(API.mhCsvCell('a,b'), '"a,b"');
    assert.equal(API.mhCsvCell('say "hi"'), '"say ""hi"""');
    assert.equal(API.mhCsvCell('line1\nline2'), '"line1\nline2"');
    assert.equal(API.mhCsvCell(null), '');
    assert.equal(API.mhCsvCell(0), '0');
});

test('行解析：畸形与噪声输入不抛异常', () => {
    assert.deepEqual(plain(API.mhParseRows('')), []);
    assert.deepEqual(plain(API.mhParseRows(null)), []);
    assert.deepEqual(plain(API.mhParseRows('<div>没有历史行</div>')), []);
    // 有 history_row 前缀但缺名称 → 应被丢弃
    assert.deepEqual(plain(API.mhParseRows('<div class="market_listing_row" id="history_row_1_2"></div>')), []);
});

// ============================================================
// v1.6.1 衍生统计与导出格式
// ============================================================

/** 构造交易记录夹具 */
function mkRow(o) {
    return Object.assign({
        eventId: '1', listingId: '2', name: 'A', game: 'G', appId: '730',
        action: 'sold', actionLabel: '卖出', pending: false, priceText: '$1.00', priceCents: 100,
        tradeDateText: '10 月 18 日', tradeTs: 0, listedDateText: '', listedTs: 0,
        counterpart: '', image: '',
    }, o);
}

test('中位数', () => {
    assert.equal(API.mhMedian([]), 0);
    assert.equal(API.mhMedian([5]), 5);
    assert.equal(API.mhMedian([3, 1, 2]), 2);
    assert.equal(API.mhMedian([1, 2, 3, 4]), 3,   // (2+3)/2 = 2.5 → 四舍五入 3
        );
    assert.equal(API.mhMedian([10, 1]), 6);       // (1+10)/2 = 5.5 → 6
});

test('持有时长：仅统计卖出且同时有上架与交易时间的记录', () => {
    const D = 86400000;
    const rows = [
        mkRow({ tradeTs: new Date(2026, 0, 3).getTime(), listedTs: new Date(2026, 0, 1).getTime() }),   // 2 天
        mkRow({ tradeTs: new Date(2026, 0, 2).getTime(), listedTs: new Date(2026, 0, 1).getTime() }),   // 1 天
        mkRow({ tradeTs: new Date(2026, 0, 5).getTime(), listedTs: new Date(2026, 0, 2).getTime() }),   // 3 天
        mkRow({ action: 'bought', actionLabel: '买入', tradeTs: new Date(2026, 0, 5).getTime(), listedTs: new Date(2026, 0, 2).getTime() }),
        mkRow({ tradeTs: new Date(2026, 0, 5).getTime(), listedTs: 0 }),
        mkRow({ tradeTs: new Date(2026, 0, 5).getTime(), listedTs: new Date(2026, 0, 9).getTime() }),   // 负值，应剔除
    ];
    const h = API.mhHoldStats(rows);
    assert.equal(h.count, 3);
    assert.equal(h.minMs, D);
    assert.equal(h.maxMs, 3 * D);
    assert.equal(h.medianMs, 2 * D);
    assert.equal(h.avgMs, Math.round((2 + 1 + 3) * D / 3));

    assert.deepEqual(plain(API.mhHoldStats([])), { count: 0, avgMs: 0, medianMs: 0, minMs: 0, maxMs: 0 });
});

test('持有时长文案格式化', () => {
    const D = 86400000;
    assert.equal(API.mhFmtDuration(0), '-');
    assert.equal(API.mhFmtDuration(-1), '-');
    assert.equal(API.mhFmtDuration(30 * 60000), '30 分钟');
    assert.equal(API.mhFmtDuration(5 * 3600000), '5 小时');
    assert.equal(API.mhFmtDuration(3 * D), '3 天');
    assert.equal(API.mhFmtDuration(3 * D + 5 * 3600000), '3 天 5 小时');
    assert.equal(API.mhFmtDuration(60 * D), '2 个月');
    assert.equal(API.mhFmtDuration(400 * D), '1 年');
});

test('每日聚合', () => {
    const rows = [
        mkRow({ tradeTs: new Date(2026, 0, 1).getTime(), priceCents: 100 }),
        mkRow({ tradeTs: new Date(2026, 0, 1, 5).getTime(), priceCents: 200 }),
        mkRow({ tradeTs: new Date(2026, 0, 2).getTime(), action: 'bought', actionLabel: '买入', priceCents: 50 }),
        mkRow({ tradeTs: 0, listedTs: 0 }),
    ];
    const d = plain(API.mhDaily(rows));
    assert.equal(d.length, 2, '无时间的记录不参与日聚合');
    assert.equal(d[0].day, '2026-01-01');
    assert.equal(d[0].count, 2);
    assert.equal(d[0].soldCents, 300);
    assert.equal(d[1].day, '2026-01-02');
    assert.equal(d[1].boughtCents, 50);
    assert.equal(API.mhDayKey(new Date(2026, 0, 5).getTime()), '2026-01-05');
    assert.equal(API.mhDayKey(0), '');
});

test('月度序列：默认只含有数据的月份，可选补齐空月', () => {
    const rows = [
        mkRow({ tradeTs: new Date(2026, 0, 15).getTime(), priceCents: 100 }),
        mkRow({ tradeTs: new Date(2026, 5, 10).getTime(), priceCents: 200 }),
        mkRow({ tradeTs: new Date(2026, 5, 11).getTime(), action: 'bought', actionLabel: '买入', priceCents: 50 }),
    ];
    const sparse = plain(API.mhMonthlySeries(rows, false));
    assert.equal(sparse.length, 2);
    assert.equal(sparse[0].month, '2026-01');
    assert.equal(sparse[1].month, '2026-06');
    assert.equal(sparse[1].soldCents, 200);
    assert.equal(sparse[1].boughtCents, 50);
    // 200 分 → 到手 175 分（Steam 5% + 发行商 10%），手续费 25
    assert.equal(sparse[1].feeCents, 25);
    assert.equal(sparse[1].netCents, 125, 'netCents = 卖出 - 手续费 - 买入 = 200 - 25 - 50');

    const filled = plain(API.mhMonthlySeries(rows, true));
    assert.equal(filled.length, 6, '1 月到 6 月应补齐为 6 个月');
    assert.equal(filled[1].empty, true, '中间月份标记为 empty');
    assert.equal(filled[1].soldCents, 0);
    assert.equal(filled[5].month, '2026-06');
});

test('月度序列跨年补齐', () => {
    const rows = [
        mkRow({ tradeTs: new Date(2025, 11, 15).getTime(), priceCents: 100 }),
        mkRow({ tradeTs: new Date(2026, 1, 15).getTime(), priceCents: 200 }),
    ];
    const filled = plain(API.mhMonthlySeries(rows, true));
    assert.equal(filled.length, 3, '2025-12 → 2026-02 含中间月份共 3 个');
    assert.equal(filled[0].month, '2025-12');
    assert.equal(filled[1].month, '2026-01');
    assert.equal(filled[2].month, '2026-02');
    assert.equal(filled[1].empty, true);
    assert.ok(!filled[2].empty, '有数据的月份不带 empty 标记');
});

test('价格分档：对数分档，避免样本全挤在第一档', () => {
    // 复现 v1.6.4 的真实场景：价格跨 ₹0.01 ~ ₹1826.81，按对数均匀铺开。
    // 等宽分档时这种分布会有 99%+ 落进第一档（用户实测 5263/5266），直方图完全失真。
    const N = 5266, minC = 1, maxC = 182681;
    const lo = Math.log10(minC), hi = Math.log10(maxC);
    const rows = [];
    for (let i = 0; i < N; i++) {
        rows.push(mkRow({ priceCents: Math.round(Math.pow(10, lo + (hi - lo) * (i / (N - 1)))) }));
    }
    const b = plain(API.mhPriceBuckets(rows));
    assert.equal(b.reduce((a, x) => a + x.count, 0), rows.length, '分档总数必须等于样本数');
    assert.ok(b.length > 3, `跨 5 个数量级应产生多个分档，实际 ${b.length}`);

    const maxShare = Math.max(...b.map((x) => x.count)) / rows.length;
    assert.ok(maxShare < 0.6,
        `最大单档占比 ${(maxShare * 100).toFixed(1)}% 过高，对数分档未起到均摊作用`);

    // 分档必须单调不重叠，且覆盖完整价格范围
    for (let i = 1; i < b.length; i++) {
        assert.ok(b[i].from >= b[i - 1].to, `第 ${i} 档起点应不早于上一档终点`);
        assert.ok(b[i].to > b[i].from, `第 ${i} 档区间必须为正宽度`);
    }
    assert.ok(b[0].from <= minC, '最低档必须覆盖最小价格');
    assert.ok(b[b.length - 1].to >= maxC, '最高档必须覆盖到最大价格');

    // 极窄分布（全部 ₹0.01 + 一笔高价）也要能正确归档
    const skew = plain(API.mhPriceBuckets([
        ...Array.from({ length: 100 }, () => mkRow({ priceCents: 1 })),
        mkRow({ priceCents: maxC }),
    ]));
    assert.equal(skew.reduce((a, x) => a + x.count, 0), 101);

    // 全同价时收敛为单档
    const same = plain(API.mhPriceBuckets([mkRow({ priceCents: 500 }), mkRow({ priceCents: 500 })]));
    assert.equal(same.length, 1, '最高价=最低价时收敛为单档');
    assert.equal(same[0].count, 2);

    assert.deepEqual(plain(API.mhPriceBuckets([])), []);

    const one = plain(API.mhPriceBuckets([mkRow({ priceCents: 3400 })]));
    assert.equal(one.reduce((a, x) => a + x.count, 0), 1);
});

test('汇总补充派生指标', () => {
    const D = 86400000;
    const rows = [
        mkRow({ name: 'A', priceCents: 15602, tradeTs: new Date(2026, 0, 3).getTime(), listedTs: new Date(2026, 0, 1).getTime() }),
        mkRow({ name: 'A', priceCents: 10000, tradeTs: new Date(2026, 0, 2).getTime(), listedTs: new Date(2026, 0, 1).getTime() }),
        mkRow({ name: 'B', action: 'bought', actionLabel: '买入', priceCents: 5000, tradeTs: new Date(2026, 0, 1).getTime() }),
    ];
    const s = API.mhSummarize(rows);
    assert.equal(s.avgSoldCents, 12801, '15602+10000 = 25602 / 2');
    assert.equal(s.minSoldCents, 10000);
    assert.equal(s.maxSoldCents, 15602);
    assert.equal(s.medianSoldCents, 12801, '偶数个取中间两数平均并四舍五入');
    assert.equal(s.activeDays, 3, '1/1、1/2、1/3 共 3 个活跃日');
    assert.equal(s.spanDays, 3);
    assert.equal(s.perDay, 1);
    assert.ok(s.roi !== null);
    assert.ok(s.hold.count === 2);
    assert.ok(Array.isArray(s.daily) && s.daily.length === 3);
    // byMonth 同样必须带 feeCents / netCents，否则 JSON 导出会静默输出 0
    assert.equal(s.byMonth.length, 1, '三条记录同在 2026-01，月度桶只有 1 个');
    for (const m of s.byMonth) {
        assert.equal(typeof m.feeCents, 'number', 'byMonth 必须含 feeCents');
        assert.equal(typeof m.netCents, 'number', 'byMonth 必须含 netCents');
        assert.equal(m.netCents, m.soldCents - m.feeCents - m.boughtCents);
    }
    assert.ok(s.byItem.find((x) => x.name === 'A').avgSoldCents === 12801);

    // 无买入时 ROI 应为 null 而非 Infinity
    const s2 = API.mhSummarize([mkRow({ priceCents: 1000 })]);
    assert.equal(s2.roi, null, '无买入时不得产生 Infinity');
});

test('导出：TSV 格式', () => {
    const rows = [mkRow({
        name: 'M4A1\t带制表符', priceCents: 15602,
        tradeTs: new Date(2026, 9, 18).getTime(),
    })];
    const tsv = API.mhToTsv(rows);
    assert.equal(tsv.charCodeAt(0), 0xFEFF, '应带 BOM');
    const lines = tsv.slice(1).split('\r\n');
    assert.equal(lines[0].split('\t')[3], '物品名称');
    assert.ok(lines[1].includes('"M4A1\t带制表符"'), '字段内制表符必须被引号包裹');
    assert.equal(lines.length, 2, '单条记录不得换行');
});

test('导出：Markdown 报告', () => {
    const rows = [
        mkRow({ name: 'A|含竖线', priceCents: 15602, tradeTs: new Date(2026, 9, 18).getTime() }),
        mkRow({ name: 'B', action: 'bought', actionLabel: '买入', priceCents: 300, tradeTs: new Date(2026, 9, 17).getTime() }),
    ];
    const s = API.mhSummarize(rows);
    const md = API.mhToMarkdown(rows, s);
    assert.ok(md.startsWith('# Steam 市场交易记录汇总'));
    assert.ok(md.includes('## 总体'));
    assert.ok(md.includes('## 按物品'));
    assert.ok(md.includes('## 按月份'));
    assert.ok(md.includes('## 明细'));
    // v1.6.7：回归标准 GFM 反斜杠转义（此前 v1.6.6 用的是 HTML 实体）
    assert.ok(md.includes('A\\|含竖线'), '竖线应使用标准反斜杠转义');
    assert.ok(!md.includes('&#124;'), '不再使用 &#124; 实体');
    assert.ok(md.includes('平均持有时长'));
    assert.ok(!md.includes('\r'), 'Markdown 用 LF');
});

test('导出：格式清单完整性', () => {
    const ids = plain(API.MH_EXPORT_FORMATS).map((f) => f.id);
    assert.deepEqual(ids, ['csv', 'tsv', 'json', 'md', 'xlsx']);
});

test('明细筛选：大类 + 维度候选 + 关键词（chips 方案，无下拉）', () => {
    const api = makeSandbox({});
    api.mhState.rows = [
        mkRow({ name: 'A', game: 'CS2', action: 'sold', actionLabel: '卖出', tradeTs: 3000 }),
        mkRow({ name: 'B', game: 'CS2', action: 'bought', actionLabel: '买入', tradeTs: 2000 }),
        mkRow({ name: 'C', game: 'DOTA', action: 'sold', actionLabel: '卖出', counterpart: 'steamid_x', tradeTs: 1000 }),
    ];
    const ui = api.mhUi;

    // v1.6.3：ledgerGame 下拉已移除，改为 ledgerDim + ledgerValue 双字段
    ui.ledgerType = 'all'; ui.ledgerDim = 'all'; ui.ledgerValue = '';
    ui.ledgerQuery = ''; ui.ledgerSort = 'ts'; ui.ledgerDesc = true;
    assert.equal(plain(api.mhFilteredRows()).length, 3);

    ui.ledgerType = 'sold';
    assert.equal(plain(api.mhFilteredRows()).length, 2);

    // 维度候选按成交额降序
    const gameOpts = plain(api.mhLedgerDimOptions('game'));
    assert.deepEqual(gameOpts, ['CS2', 'DOTA']);
    assert.deepEqual(plain(api.mhLedgerDimOptions('all')), [], '不限维度时无候选');
    assert.deepEqual(plain(api.mhLedgerDimOptions('item')), ['A', 'C'], '按物品维度受大类筛选影响');
    assert.deepEqual(plain(api.mhLedgerDimOptions('month')), ['1970-01'], '按月份用 tradeTs 推导');

    ui.ledgerDim = 'game';
    ui.ledgerValue = 'CS2';
    assert.equal(plain(api.mhFilteredRows()).length, 1);

    // 维度与取值同时生效：CS2 下唯一的一条买入是 B
    ui.ledgerType = 'bought';
    const composed = plain(api.mhFilteredRows());
    assert.equal(composed.length, 1, '大类 + 维度 + 取值应同时生效');
    assert.equal(composed[0].name, 'B');

    ui.ledgerType = 'all';
    ui.ledgerDim = 'all';
    ui.ledgerValue = '';
    ui.ledgerQuery = 'steamid';
    const found = plain(api.mhFilteredRows());
    assert.equal(found.length, 1);
    assert.equal(found[0].name, 'C', '关键词应命中对方字段');

    ui.ledgerQuery = 'cs2';
    assert.equal(plain(api.mhFilteredRows()).length, 2, '关键词应大小写不敏感，且只命中 CS2 的两条');
    ui.ledgerType = 'sold';
    assert.equal(plain(api.mhFilteredRows()).length, 1, '大类筛选与关键词应同时生效');

    ui.ledgerType = 'all';
    ui.ledgerQuery = '';
    ui.ledgerSort = 'ts'; ui.ledgerDesc = true;
    assert.equal(plain(api.mhFilteredRows()).map((r) => r.name)[0], 'A', '按时间倒序');
    ui.ledgerDesc = false;
    assert.equal(plain(api.mhFilteredRows()).map((r) => r.name)[0], 'C', '按时间正序');

    ui.ledgerSort = 'name'; ui.ledgerDesc = true;
    assert.equal(plain(api.mhFilteredRows()).map((r) => r.name)[0], 'C', '按名称降序');
    ui.ledgerDesc = false;
    assert.equal(plain(api.mhFilteredRows()).map((r) => r.name)[0], 'A', '按名称升序');

    ui.ledgerSort = 'price'; ui.ledgerDesc = false;
    assert.equal(plain(api.mhFilteredRows()).map((r) => r.priceCents)[0], 100, '按价格升序');

    // 无有效 tradeTs 的记录不应进入按月份候选
    api.mhState.rows.push(mkRow({ name: 'D', game: 'X', action: 'sold', tradeTs: 0 }));
    assert.deepEqual(plain(api.mhLedgerDimOptions('month')), ['1970-01'], 'tradeTs=0 的记录不产生月份候选');
});

test('趋势 Y 轴域：分位裁剪 + 始终包含 0', () => {
    // 尖峰会把其余数据压成直线，用 2%–98% 分位裁剪并统计被裁掉的点数
    const vals = [];
    for (let i = 0; i < 100; i++) vals.push(10);
    vals.push(999999);   // 极端尖峰
    const d = API.mhRobustDomain(vals, true);
    assert.ok(d.hi < 999999, '尖峰不应撑满 Y 轴');
    assert.ok(d.lo <= 0, 'includeZero 时下界必须 <= 0');
    assert.ok(d.hi > d.lo);
    assert.equal(d.clipped, 1, '应统计被裁剪的点数');

    const allNeg = API.mhRobustDomain([-500, -400, -300], true);
    assert.ok(allNeg.lo <= -500 && allNeg.hi >= -300, '全负数据的区间必须包住全部取值');
    assert.ok(allNeg.lo < allNeg.hi);

    const flat = API.mhRobustDomain([5, 5, 5], false);
    assert.ok(flat.hi > flat.lo, '全部相同时不得出现零跨度');

    const empty = API.mhRobustDomain([], false);
    assert.ok(empty.hi > empty.lo, '空输入需返回可用区间');
    assert.equal(empty.clipped, 0);
});

test('日历色阶：6 档实色 + 配套文字色，数字在任意档都可读', () => {
    const scale = plain(API.MH_CAL_SCALE);
    assert.equal(scale.length, 7, '第 0 档为「无记录」，1–6 为数据档');

    const parse = (c) => {
        const h = c.replace('#', '');
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    };
    // WCAG 相对亮度必须先做 sRGB 线性化；直接对伽马编码值加权会低估对比度
    const chan = (v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const lum = (c) => { const [r, g, b] = parse(c); return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b); };
    const contrast = (a, b) => {
        const l1 = lum(a), l2 = lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    // 旧版的问题是「透明叠色 + 统一深色字」，这里逐档校验 WCAG 对比
    for (let i = 1; i < scale.length; i++) {
        const c = scale[i];
        const ratio = contrast(c.bg, c.fg);
        assert.ok(ratio >= 4.5, `第 ${i} 档对比度 ${ratio.toFixed(2)} < 4.5（WCAG AA 正文）`);
    }
    // 相邻档必须有可感知的亮度差，否则分级形同虚设
    for (let i = 1; i < scale.length - 1; i++) {
        assert.ok(lum(scale[i + 1].bg) > lum(scale[i].bg), `第 ${i} → ${i + 1} 档亮度未递增`);
    }
    // 第 0 档是「无记录」，必须比第 1 档暗
    assert.ok(lum(scale[0].bg) < lum(scale[1].bg), '无记录档应最暗');
    assert.ok(lum(scale[6].bg) > 0.6, '峰值档应足够亮，与深色卡片背景拉开');

    // 分级：0 → 无数据；峰值 → 最后一档
    const lv = API.mhCalLevel;
    assert.equal(lv(0, 100), -1);
    assert.equal(lv(1, 100), 1, '最小非零值落在第 1 档');
    assert.equal(lv(100, 100), 6, '峰值落在最后一档');
    assert.equal(lv(101, 100), 6, '超峰值不得越界');
    assert.equal(lv(50, 100), 3);
});

// 该用例依赖本机保存的 Steam 市场页存档（通过环境变量 SME_MARKET_REFERENCE_HTML 指定）。
// 存档不在时跳过，而不是让 fs.readFileSync 抛 ENOENT 把整个测试文件带崩。
test('官方 Beta 公告条：选择器覆盖真实页面结构', {
    skip: REFERENCE_HTML && fs.existsSync(REFERENCE_HTML) ? false : '参考页面存档缺失（需设置 SME_MARKET_REFERENCE_HTML），本用例跳过',
}, () => {
    const ref = REFERENCE_HTML;
    assert.ok(ref, '参考页面存档缺失，无法校验选择器');
    const html = fs.readFileSync(ref, 'utf8');
    assert.ok(html.includes('id="marketBetaNoteCtn"'), '页面应存在 #marketBetaNoteCtn');
    assert.ok(html.includes('class="marketBetaNoteText"'), '子节点应使用 .marketBetaNoteText');

    const src = SCRIPT_SRC;
    const css = src.slice(src.indexOf('const MARKET_BETA_HIDE_CSS'));
    const block = css.slice(0, css.indexOf('`;'));
    for (const sel of ['#marketBetaNoteCtn', '.marketBetaNoteText']) {
        assert.ok(block.includes(sel + '{display:none!important}'),
            `隐藏规则必须以 !important 压制 Steam 原样式: ${sel}`);
    }
    // 开关必须真的控制这条规则
    assert.ok(/function applyMarketBetaNoteHidden\(\)\s*\{\s*if \(!settings\.get\('hideMarketBetaNote'\)\) return;/.test(src),
        'applyMarketBetaNoteHidden 应受 hideMarketBetaNote 设置控制');
});

test('Markdown 导出：明细按 500 行分段，且每段表头完整', () => {
    const rows = [];
    for (let i = 0; i < 1200; i++) rows.push(mkRow({ name: 'item' + i, game: 'G' }));
    const md = API.mhToMarkdown(rows, API.mhSummarize(rows));
    const lines = md.split('\n');

    const segHeads = lines.filter((L) => /^### 第 \d+ \/ \d+ 段/.test(L));
    assert.equal(segHeads.length, 3, '1200 行应分成 3 段（500/500/200）');
    assert.ok(/第 1 \/ 3 段（第 1 - 500 条）/.test(segHeads[0]), '首段范围标注');
    assert.ok(/第 3 \/ 3 段（第 1001 - 1200 条）/.test(segHeads[2]), '末段范围标注');

    const tableHeads = lines.filter((L) => L === '| # | 物品 | 游戏 | 类型 | 价格 | 交易时间 | 上架时间 |');
    assert.equal(tableHeads.length, 3, '每段都要重复完整表头');

    // 全部记录都在，不能因分段丢失
    for (let i = 0; i < 1200; i++) {
        assert.ok(md.includes(`| ${i + 1} | item${i} |`), `第 ${i + 1} 条应出现在导出中`);
    }
});

test('坐标轴刻度：按币种小数位自适应', () => {
    assert.equal(API.mhCurrencyCode(), 'USD');
    assert.equal(API.mhAxisNum(123456, 'amount'), '1.2k');
    assert.equal(API.mhAxisNum(12345678, 'amount'), '123k');
    assert.equal(API.mhAxisNum(560, 'amount'), '5.6');
    assert.equal(API.mhAxisNum(5600, 'amount'), '56');
    assert.equal(API.mhAxisNum(42, 'count'), '42');
});

// ============================================================
// CSS 回归（v1.6.1 线上事故：工具条被同类名规则隐藏）
// ============================================================

/**
 * 解析 CSS 为 [{selector, body}]。
 * 先剥掉注释，再把 @media / @keyframes / @supports 等 at-rule 整块挖空——
 * 否则嵌套在其中的 from/to 会被误当成选择器，媒体查询内的规则也会与外层重复。
 */
function parseCssRules(css) {
    let s = css.replace(/\/\*[\s\S]*?\*\//g, '');
    // 反复挖空 at-rule 块（@keyframes 内部还有嵌套大括号）
    for (let guard = 0; guard < 20; guard++) {
        const before = s;
        s = s.replace(/@(?:media|keyframes|supports|font-face)[^{]*\{/g, (m) => m.replace(/\{/, '{'));
        // 用占位符替换 at-rule 整块内容
        let out = '';
        let i = 0;
        while (i < s.length) {
            const at = s.slice(i).search(/@(?:media|keyframes|supports)\b/);
            if (at === -1) { out += s.slice(i); break; }
            out += s.slice(i, i + at);
            let j = s.indexOf('{', i + at);
            if (j === -1) { out += s.slice(i + at); break; }
            let depth = 0;
            for (; j < s.length; j++) {
                if (s[j] === '{') depth++;
                else if (s[j] === '}') { depth--; if (depth === 0) { j++; break; } }
            }
            i = j;
        }
        if (out === before) { s = out; break; }
        s = out;
    }
    const out = [];
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(s)) !== null) {
        const sel = m[1].trim();
        if (!sel) continue;
        for (const one of sel.split(',')) {
            const x = one.trim();
            if (x) out.push({ selector: x, body: m[2] });
        }
    }
    return out;
}

test('CSS：MH_CSS 结构完整', () => {
    const css = API.MH_CSS;
    assert.ok(css.length > 1000, 'MH_CSS 不应为空');
    let depth = 0, minDepth = 0;
    for (const ch of css) {
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth < minDepth) minDepth = depth; }
    }
    assert.equal(depth, 0, '花括号必须配平');
    assert.equal(minDepth, 0, '不得出现 } 早于 { 的错位');
    assert.equal((css.match(/\/\*/g) || []).length, (css.match(/\*\//g) || []).length, '注释必须成对');
    assert.ok(!css.includes('${'), 'CSS 内不得出现模板插值占位');
});

test('CSS：含 display 的规则不得重复定义同一选择器', () => {
    // 事故 A 的成因：.sme-mh-panel 被两个组件共用，后面的 display:none 覆盖了前面的工具条样式。
    // 令牌块（.sme-mh-modal,.sme-mh-panel{--x:...}）与 @media 内的规则不算重复定义，
    // 只有「真正决定显隐」的 display 被重复声明时才危险。
    const rules = parseCssRules(API.MH_CSS);
    const withDisplay = rules.filter((r) => /(^|;)\s*display\s*:/i.test(r.body));
    const seen = new Map();
    const dupes = [];
    for (const r of withDisplay) {
        if (seen.has(r.selector)) dupes.push(r.selector);
        else seen.set(r.selector, r);
    }
    assert.deepEqual(dupes, [], `display 被重复定义（后者覆盖前者）: ${dupes.join(', ')}`);
});

test('CSS：页面上方工具条容器不得被任何 display:none 规则命中', () => {
    // 事故复现：.sme-mh-panel 既是工具条容器，又是分析窗标签面板的类名；
    // 分析窗那条 .sme-mh-panel{display:none} 写在后面，把工具条一起隐藏了。
    const rules = parseCssRules(API.MH_CSS);
    const hits = rules.filter((r) => /(^|[\s,])\.sme-mh-panel(?![-\w])/.test(r.selector)
        && /(^|;)\s*display\s*:\s*none/i.test(r.body));
    assert.deepEqual(hits.map((h) => h.selector), [], '工具条容器类名不得命中 display:none');

    // 分析窗标签面板必须使用独立的类名
    assert.ok(rules.some((r) => r.selector === '.sme-mh-view' && /display\s*:\s*none/i.test(r.body)),
        '分析窗面板应有 .sme-mh-view{display:none}');
    assert.ok(rules.some((r) => r.selector === '.sme-mh-view.active' && /display\s*:\s*block/i.test(r.body)),
        '分析窗面板应有 .sme-mh-view.active{display:block}');
});

test('CSS：工具条容器与操作按钮样式齐备', () => {
    const sels = new Set(parseCssRules(API.MH_CSS).map((r) => r.selector));
    for (const required of [
        '.sme-mh-panel', '.sme-mh-panel-inner', '.sme-mh-title', '.sme-mh-actions',
        '.sme-mh-status', '.sme-mh-progress', '.sme-mh-progress-bar',
        '.sme-mh-modal', '.sme-mh-win', '.sme-mh-tabs', '.sme-mh-tab',
        '.sme-mh-chip', '.sme-mh-chartbox', '.sme-mh-cal-cells', '.sme-mh-pager', '.sme-mh-pre',
        // v1.6.5：排行页 + 概览页两块重做的图表
        '.sme-mh-barcell', '.sme-mh-barfill', '.sme-mh-sub', '.sme-mh-th-bar',
        '.sme-mh-flowbox', '.sme-mh-donut', '.sme-mh-flowlist', '.sme-mh-flowrow',
        '.sme-mh-flowdot', '.sme-mh-flowlabel', '.sme-mh-flowsub', '.sme-mh-flowval',
        '.sme-mh-stat-ico', '.sme-mh-stat-hint', '.sme-mh-card', '.sme-mh-table',
    ]) {
        assert.ok(sels.has(required), `缺少样式: ${required}`);
    }
    // v1.6.5：概览榜单已拆到「排行」页，旧的页内切换样式不得残留
    for (const removed of ['.sme-mh-barg', '.sme-mh-rank-cell', '.sme-mh-viewpane', '.sme-mh-blocktab']) {
        assert.ok(!sels.has(removed), `已移除的样式仍存在: ${removed}`);
    }
    // 双滚动条防线：表格默认不得内层纵向滚动，只有明细页显式加 .is-scrollable
    const wrapRules = parseCssRules(API.MH_CSS).filter((r) => r.selector === '.sme-mh-table-wrap');
    assert.equal(wrapRules.length, 1, '.sme-mh-table-wrap 只能定义一次');
    assert.ok(/overflow-y\s*:\s*hidden/.test(wrapRules[0].body),
        '表格默认必须关闭内层纵向滚动，否则与外层面板形成双滚动条');
    assert.ok(/overflow-x\s*:\s*auto/.test(wrapRules[0].body), '横向滚动仍需保留');
    const scrollRules = parseCssRules(API.MH_CSS).filter((r) => r.selector === '.sme-mh-table-wrap.is-scrollable');
    assert.equal(scrollRules.length, 1, '应保留一个 .is-scrollable 变体供明细页使用');
});

test('参考货币换算：findSearchPageStartingPrices 取值下标与正则捕获组一致', () => {
    // 事故：前缀改为非捕获组 (?:…) 后取值仍是 m[2]，
    // 导致市场首页上 "Cannot read properties of undefined (reading 'trim')" 持续刷屏。
    const src = SCRIPT_SRC;
    const fnStart = src.indexOf('function findSearchPageStartingPrices');
    assert.ok(fnStart > 0, '未找到 findSearchPageStartingPrices');
    const body = src.slice(fnStart, src.indexOf('\n    }', fnStart));

    const reMatch = body.match(/const re = \/(.+)\/([a-z]*);/);
    assert.ok(reMatch, '未找到正则定义');
    const flags = reMatch[2];
    const re = new RegExp(reMatch[1], flags);

    const groups = new RegExp(reMatch[1] + '|').exec('').length - 1;
    const idxMatch = body.match(/const priceStr = \(m\[(\d+)\]/);
    assert.ok(idxMatch, '未找到 priceStr 取值');
    const idx = Number(idxMatch[1]);

    assert.ok(groups >= 1, '正则必须至少有一个捕获组');
    assert.ok(idx >= 1 && idx <= groups,
        `priceStr 取 m[${idx}]，但正则只有 ${groups} 个捕获组 —— 会取到 undefined`);

    // 行为验证：前缀命中后价格应落在被取值的下标上
    for (const [text, expect] of [['起价: ₹32.00', '₹32.00'], ['从 ₹9.00', '₹9.00'],
    ['Starting at $0.32', '$0.32'], ['From $1.00', '$1.00']]) {
        const m = re.exec(text);
        assert.ok(m, `应匹配: ${text}`);
        assert.equal((m[idx] || '').trim(), expect, `取值下标错误: ${text}`);
    }
});
