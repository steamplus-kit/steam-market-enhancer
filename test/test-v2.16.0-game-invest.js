/**
 * v2.16.0 游戏投入分析（市场买卖 + 内购）—— 离线守卫测试
 *
 * 零外部依赖，直接 `node test/test-v2.16.0-game-invest.js` 即可。
 * 思路同 test-market-history.js：从 userscript 切出真实源码（GI-PURE 纯计算层 +
 * 货币检测链 + giMakeParseMoney），vm 沙箱 + 微型 DOM 解析器桩接，喂真实消费历史夹具。
 *
 * 变异验证：SME_SCRIPT_PATH 可指向临时副本，逐条拆掉修复确认对应断言翻红（仓库不动）。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = process.env.SME_SCRIPT_PATH || path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const FIXTURE = path.join(__dirname, 'fixtures', 'wallet-history-sample.html');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

// ============================================================
// 源码抽取（花括号配对，跳过字符串/正则/注释）
// ============================================================
function extractBlock(src, startRe) {
    const m = startRe.exec(src);
    if (!m) throw new Error('无法定位源码片段: ' + startRe);
    let i = src.indexOf('{', m.index);
    if (i === -1) { const end = src.indexOf(';', m.index); return src.slice(m.index, end + 1); }
    let depth = 0, j = i, prev = '';
    while (j < src.length) {
        const ch = src[j], two = src.slice(j, j + 2);
        if (two === '//') { j = src.indexOf('\n', j); if (j === -1) break; continue; }
        if (two === '/*') { j = src.indexOf('*/', j) + 2; continue; }
        if (ch === '"' || ch === "'" || ch === '`') {
            const q = ch; j++;
            while (j < src.length) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === q) break; j++; }
            j++; prev = q; continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) { j++; break; } }
        if (!/\s/.test(ch)) prev = ch;
        else if (ch === '/' && '([=,:!&|?{;+*-~^%'.includes(prev)) {
            j++; let inClass = false;
            while (j < src.length) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '[') inClass = true;
                else if (src[j] === ']') inClass = false;
                else if (src[j] === '/' && !inClass) break;
                else if (src[j] === '\n') break;
                j++;
            }
            j++; prev = '/'; continue;
        }
        j++;
    }
    return src.slice(m.index, j);
}
function fn(name) { return extractBlock(SRC, new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(')); }
function constDecl(name) {
    const m = new RegExp('const\\s+' + name + '\\s*=').exec(SRC);
    if (!m) throw new Error('无法定位常量: ' + name);
    let i = m.index + m[0].length;
    while (i < SRC.length && /\s/.test(SRC[i])) i++;
    const head = SRC[i];
    if (head === '[' || head === '{') {
        const close = head === '[' ? ']' : '}';
        let depth = 0;
        for (let j = i; j < SRC.length; j++) {
            const ch = SRC[j];
            if (ch === '"' || ch === "'" || ch === '`') {
                const q = ch; j++;
                while (j < SRC.length) { if (SRC[j] === '\\') { j += 2; continue; } if (SRC[j] === q) break; j++; }
                continue;
            }
            if (ch === head) depth++;
            else if (ch === close) { depth--; if (depth === 0) return SRC.slice(m.index, j + 1); }
        }
        throw new Error('常量括号未闭合: ' + name);
    }
    const end = SRC.indexOf(';', i);
    return SRC.slice(m.index, end + 1);
}
const GI_PURE = (() => {
    const a = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层开始（GI-PURE） =====');
    const b = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层结束（GI-PURE） =====', a);
    if (a === -1 || b === -1) throw new Error('未找到 GI-PURE 边界标记');
    return SRC.slice(a, b);
})();

// ============================================================
// 微型 HTML 解析器 + 选择器引擎（覆盖消费历史页标记子集）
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
    constructor(type) { this.type = type; this.tag = ''; this.attrs = Object.create(null); this.children = []; this.parent = null; this._text = ''; }
    get textContent() { if (this.type === 'text') return this._text; let out = ''; for (const c of this.children) out += c.textContent; return out; }
    get id() { return this.attrs.id || ''; }
    getAttribute(name) { const v = this.attrs[String(name).toLowerCase()]; return v === undefined ? null : v; }
    querySelector(sel) { const r = collect(this, sel); return r.length ? r[0] : null; }
    querySelectorAll(sel) { return collect(this, sel); }
}
function parseHTML(html) {
    const root = new NNode('root'); const stack = [root];
    const push = (n) => { n.parent = stack[stack.length - 1]; stack[stack.length - 1].children.push(n); };
    const addText = (raw) => { if (!raw) return; const t = new NNode('text'); t._text = decodeEntities(raw); push(t); };
    let i = 0;
    while (i < html.length) {
        const lt = html.indexOf('<', i);
        if (lt === -1) { addText(html.slice(i)); break; }
        if (lt > i) addText(html.slice(i, lt));
        if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt); i = e === -1 ? html.length : e + 3; continue; }
        if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) { const e = html.indexOf('>', lt); i = e === -1 ? html.length : e + 1; continue; }
        if (html.startsWith('</', lt)) {
            const gt = html.indexOf('>', lt); if (gt === -1) break;
            const name = html.slice(lt + 2, gt).trim().toLowerCase();
            for (let k = stack.length - 1; k > 0; k--) { if (stack[k].tag === name) { stack.length = k; break; } }
            i = gt + 1; continue;
        }
        const gt = html.indexOf('>', lt); if (gt === -1) { addText(html.slice(lt)); break; }
        let raw = html.slice(lt + 1, gt); const selfClose = raw.endsWith('/'); if (selfClose) raw = raw.slice(0, -1);
        const m = raw.match(/^([a-zA-Z][\w:-]*)/); if (!m) { addText(html.slice(lt, gt + 1)); i = gt + 1; continue; }
        const tag = m[1].toLowerCase(); const node = new NNode('element'); node.tag = tag;
        const attrRe = /([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
        const rest = raw.slice(m[1].length); let am;
        while ((am = attrRe.exec(rest)) !== null) {
            const val = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : ''));
            node.attrs[am[1].toLowerCase()] = decodeEntities(val);
        }
        push(node); i = gt + 1;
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
    for (const cls of c.classes) { if (!(node.attrs.class || '').split(/\s+/).includes(cls)) return false; }
    for (const a of c.attrs) {
        const v = node.attrs[a.name]; if (v === undefined) return false;
        if (!a.op) continue;
        if (a.op === '^=' && !v.startsWith(a.value)) return false;
        if (a.op === '$=' && !v.endsWith(a.value)) return false;
        if (a.op === '*=' && !v.includes(a.value)) return false;
        if (a.op === '=' && v !== a.value) return false;
        if (a.op === '~=' && !v.split(/\s+/).includes(a.value)) return false;
    }
    return true;
}
function walk(node, cb) { cb(node); for (const c of node.children) walk(c, cb); }
function collect(root, selector) {
    const parts = selector.trim().split(/\s+/).map(parseCompound);
    let current = [root];
    for (const p of parts) { const next = []; for (const node of current) walk(node, (el) => { if (matchCompound(el, p)) next.push(el); }); current = next; }
    return current;
}

// ============================================================
// 沙箱：GI-PURE + 真实货币检测链 + giMakeParseMoney
// ============================================================
function makeAPI() {
    const sandbox = {
        console, setTimeout, clearTimeout, Promise, Math, JSON, Date, Number, String, Array, Object, Map, Set, RegExp, Error,
        isNaN, parseInt, parseFloat, encodeURIComponent, Infinity,
        DOMParser: class { parseFromString(html) { return parseHTML(html); } },
    };
    const real = [
        constDecl('CURRENCY_SYMBOLS_BY_CODE'),
        constDecl('DECIMAL_COMMA_CURRENCIES'),
        constDecl('SYMBOL_AMBIGUITY_PRIORITY'),
        'let _currencyDetectList = null;',
        fn('buildCurrencyDetectList'),
        fn('detectCurrencyFromText'),
        fn('parsePriceToCents'),
        fn('giMakeParseMoney'),
        GI_PURE,
    ].join('\n');
    const source = `(function () {\n'use strict';\n${real}\n`
        + 'return { giClassify, giParseQty, giParseWalletDate, giWalletDateTs, giExtractCursor, giFormBody, '
        + 'giParseIngameRow, giParseWalletRows, giAggregate, giMakeParseMoney, detectCurrencyFromText, parsePriceToCents };\n})()';
    return vm.runInContext(source, vm.createContext(sandbox), { filename: 'gi-module.js' });
}
function plain(v) { return JSON.parse(JSON.stringify(v)); }
const API = makeAPI();
const FIX = fs.existsSync(FIXTURE) ? fs.readFileSync(FIXTURE, 'utf8') : '';

// ============================================================
// 纯函数：分类 / 数量 / 日期 / 游标 / 请求体
// ============================================================
test('giClassify：内购/市场买卖/退款/商店', () => {
    assert.equal(API.giClassify('游戏内购买 钱包', '-¥ 69.00'), 'ingame');
    assert.equal(API.giClassify('In-Game Purchase', '-$1.00'), 'ingame');
    assert.equal(API.giClassify('10 市场交易 钱包', '+₹ 1,903.80'), 'market_sell');
    assert.equal(API.giClassify('市场交易', '-₹ 68'), 'market_buy');
    assert.equal(API.giClassify('退款', '+₹ 68'), 'refund');
    assert.equal(API.giClassify('购买 钱包', '-₹ 68'), 'store');
    assert.equal(API.giClassify('礼物购买', '-₹ 68'), 'gift');
    assert.equal(API.giClassify('', ''), 'other');
});

test('giParseQty：数量前缀（含真实夹具 "2 胶囊"）', () => {
    assert.deepEqual(plain(API.giParseQty('2 2025年奥斯汀锦标赛竞争组印花胶囊')), { qty: 2, name: '2025年奥斯汀锦标赛竞争组印花胶囊' });
    assert.deepEqual(plain(API.giParseQty('3 x 钥匙')), { qty: 3, name: '钥匙' });
    assert.deepEqual(plain(API.giParseQty('2025年布达佩斯锦标赛观众通行证')), { qty: 1, name: '2025年布达佩斯锦标赛观众通行证' });
    assert.deepEqual(plain(API.giParseQty('普通物品')), { qty: 1, name: '普通物品' });
    assert.equal(API.giParseQty('999 x 超限').qty, 1, 'n>100 不认数量前缀');
});

test('giParseWalletDate：含年份的中/英/ISO', () => {
    assert.deepEqual(plain(API.giParseWalletDate('2025 年 11 月 16 日')), { year: 2025, month: 11, day: 16 });
    assert.deepEqual(plain(API.giParseWalletDate('16 Nov, 2025')), { year: 2025, month: 11, day: 16 });
    assert.deepEqual(plain(API.giParseWalletDate('Nov 16, 2025')), { year: 2025, month: 11, day: 16 });
    assert.deepEqual(plain(API.giParseWalletDate('2025-11-16')), { year: 2025, month: 11, day: 16 });
    assert.equal(API.giParseWalletDate('无效'), null);
    const ts = API.giWalletDateTs('2025 年 11 月 16 日');
    assert.equal(new Date(ts).getFullYear(), 2025);
    assert.equal(new Date(ts).getMonth(), 10);
});

test('giExtractCursor / giFormBody：游标与 form 编码', () => {
    const html = '<script>var g_historyCursor = {"wallet_txnid":"123","timestamp_newest":1700000000,"balance":"10000","currency":24};</script>'
        + '<script>var g_sessionID = "abc123";</script>';
    const meta = API.giExtractCursor(html);
    assert.equal(meta.sessionid, 'abc123');
    assert.equal(meta.cursor.wallet_txnid, '123');
    const body = API.giFormBody(meta.cursor, meta.sessionid);
    assert.ok(body.includes('cursor%5Bwallet_txnid%5D=123'), 'cursor[wallet_txnid] 需 form 编码: ' + body);
    assert.ok(body.includes('cursor%5Bcurrency%5D=24'));
    assert.ok(body.includes('sessionid=abc123'));
    assert.equal(API.giExtractCursor('no cursor here').sessionid, '');
    assert.equal(API.giExtractCursor('no cursor here').cursor, null);
});

// ============================================================
// 真实夹具：giParseWalletRows（真实货币检测）
// ============================================================
test('giParseWalletRows：真实消费历史夹具提取内购', (t) => {
    if (!FIX) return t.skip('夹具不存在: ' + FIXTURE);
    const parseMoney = API.giMakeParseMoney('USD');
    const res = API.giParseWalletRows(FIX, parseMoney);
    assert.equal(res.ingame.length, 3, '夹具含 3 条内购（CS2）');
    assert.ok(res.total >= 9, '应解析到全部 9 行: ' + res.total);
    const r0 = res.ingame[0];
    assert.equal(r0.game, 'Counter-Strike 2');
    assert.equal(r0.item, '2025年布达佩斯锦标赛观众通行证');
    assert.equal(r0.qty, 1);
    assert.equal(r0.amountCents, 6900, '¥ 69.00 → 6900 分');
    assert.equal(r0.currency, 'CNY');
    assert.equal(r0.appId, '730');
    assert.equal(r0.transid, '10000000000000001');
    assert.equal(new Date(r0.ts).getFullYear(), 2025);
    // 数量前缀行：总额 400 分 / 2 件
    const r1 = res.ingame[1];
    assert.equal(r1.qty, 2);
    assert.equal(r1.item, '2025年奥斯汀锦标赛竞争组印花胶囊');
    assert.equal(r1.amountCents, 400);
    // 市场/商店/退款行不得混入内购
    assert.ok(res.ingame.every((r) => r.game === 'Counter-Strike 2'));
});

test('giMakeParseMoney：货币别名与逗号小数', () => {
    const pm = API.giMakeParseMoney('USD');
    assert.equal(pm('JP¥ 1200').code, 'JPY', 'JP¥ 别名优先于裸 ¥');
    assert.equal(pm('US$ 4.00').code, 'USD', 'US$ 不被 S$ 误判');
    assert.equal(pm('US$ 4.00').cents, 400);
    assert.equal(pm('-¥ 69.00').code, 'CNY');
    assert.equal(pm('-¥ 69.00').cents, 6900, '符号丢弃取绝对值');
    assert.equal(pm('₹ 1,903.80').code, 'INR');
    assert.equal(pm('₹ 1,903.80').cents, 190380);
    assert.equal(pm('1.234,56 €').code, 'EUR');
    assert.equal(pm('1.234,56 €').cents, 123456, 'EUR 逗号小数');
    assert.equal(pm('').code, 'USD', '空文本回退主货币');
});

// ============================================================
// giAggregate：按游戏聚合（合成数据，精确断言）
// ============================================================
test('giAggregate：市场买卖 + 内购按游戏聚合', () => {
    const market = [
        { game: 'CS2', name: 'AK-47 | 红线', action: 'bought', priceCents: 10000, appId: '730', tradeTs: 1000 },
        { game: 'CS2', name: 'AK-47 | 红线', action: 'sold', priceCents: 15000, appId: '730', tradeTs: 2000 },
        { game: 'CS2', name: 'AWP | 巨龙传说', action: 'sold', priceCents: 90000, appId: '730', tradeTs: 3000 },
        { game: 'DOTA2', name: '至宝', action: 'bought', priceCents: 5000, appId: '570', tradeTs: 4000 },
        { game: 'CS2', name: '噪声', action: 'other', priceCents: 999, appId: '730', tradeTs: 5000 },
    ];
    const ingame = [
        { game: 'CS2', item: '通行证', qty: 1, amountCents: 6900, currency: 'CNY', appId: '730', ts: 6000 },
        { game: 'CS2', item: '胶囊', qty: 2, amountCents: 400, currency: 'CNY', appId: '730', ts: 7000 },
        { game: 'DOTA2', item: '勇士令状', qty: 1, amountCents: 999, currency: 'USD', appId: '570', ts: 8000 },
    ];
    // 面板币种 CNY，市场币种 CNY → 市场计入；内购仅 CNY（DOTA2 的 USD 内购被过滤）
    const agg = plain(API.giAggregate(market, ingame, 'CNY', 'CNY'));
    assert.equal(agg.summary.gameCount, 2);
    const cs = agg.games.find((g) => g.game === 'CS2');
    assert.equal(cs.buyCount, 1); assert.equal(cs.buyCents, 10000);
    assert.equal(cs.sellCount, 2); assert.equal(cs.sellCents, 105000);
    assert.equal(cs.ingameCount, 3); assert.equal(cs.ingameCents, 7300);
    assert.equal(cs.totalSpendCents, 17300);
    assert.equal(cs.netCents, 105000 - 17300);
    // 单价最高单品：AWP 巨龙传说 90000（卖出）
    assert.equal(cs.maxUnit.name, 'AWP | 巨龙传说');
    assert.equal(cs.maxUnit.cents, 90000);
    assert.equal(cs.maxUnit.kind, 'sell');
    // 总价最高单品：AK-47 红线 买10000+卖15000=25000 > AWP 90000? 否 → AWP 90000
    assert.equal(cs.topItem.name, 'AWP | 巨龙传说');
    assert.equal(cs.topItem.cents, 90000);
    // DOTA2：USD 内购被过滤，仅市场买入
    const dota = agg.games.find((g) => g.game === 'DOTA2');
    assert.equal(dota.ingameCents, 0);
    assert.equal(dota.buyCents, 5000);
    // 全局汇总
    assert.equal(agg.summary.buyCents, 15000);
    assert.equal(agg.summary.sellCents, 105000);
    assert.equal(agg.summary.ingameCents, 7300);
    assert.equal(agg.summary.maxUnit.cents, 90000);
    // 默认按总投入降序：CS2(17300) > DOTA2(5000)
    assert.equal(agg.games[0].game, 'CS2');
});

test('giAggregate：币种隔离（市场币种 ≠ 面板币种时市场不计入）', () => {
    const market = [{ game: 'CS2', name: 'X', action: 'sold', priceCents: 10000, appId: '730', tradeTs: 1 }];
    const ingame = [{ game: 'CS2', item: '通行证', qty: 1, amountCents: 6900, currency: 'CNY', appId: '730', ts: 2 }];
    // 面板 CNY，市场 INR → 市场不计入，仅内购
    const agg = plain(API.giAggregate(market, ingame, 'CNY', 'INR'));
    const cs = agg.games.find((g) => g.game === 'CS2');
    assert.equal(cs.sellCents, 0);
    assert.equal(cs.ingameCents, 6900);
    assert.equal(cs.totalSpendCents, 6900);
    assert.equal(cs.maxUnit.kind, 'ingame');
    assert.equal(cs.maxUnit.cents, 6900);
});

test('giAggregate：内购单价 = 总额 / 件数', () => {
    const ingame = [{ game: 'G', item: '胶囊', qty: 4, amountCents: 1000, currency: 'CNY', appId: '', ts: 1 }];
    const agg = plain(API.giAggregate([], ingame, 'CNY', 'CNY'));
    const g = agg.games[0];
    assert.equal(g.ingameCount, 4);
    assert.equal(g.maxUnit.cents, 250, '1000/4=250 单价');
    assert.equal(g.topItem.cents, 1000, '总额 1000');
});

test('giAggregate：真实夹具内购聚合（CS2 CNY）', (t) => {
    if (!FIX) return t.skip('夹具不存在');
    const res = API.giParseWalletRows(FIX, API.giMakeParseMoney('USD'));
    const agg = plain(API.giAggregate([], res.ingame, 'CNY', 'INR'));
    assert.equal(agg.summary.gameCount, 1);
    const cs = agg.games[0];
    assert.equal(cs.game, 'Counter-Strike 2');
    assert.equal(cs.ingameCount, 5, '1+2+2 件');
    assert.equal(cs.ingameCents, 7700, '6900+400+400');
    assert.equal(cs.itemCount, 3);
    assert.equal(cs.maxUnit.name, '2025年布达佩斯锦标赛观众通行证');
    assert.equal(cs.maxUnit.cents, 6900);
    assert.equal(cs.topItem.cents, 6900);
});

// ============================================================
// 接线守卫（全文断言）
// ============================================================
test('接线：版本两处一致且 >= 2.16.0', () => {
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    assert.ok(mv && cv, '应能取到 @version 与 const VERSION');
    assert.equal(mv[1], cv[1], '@version 与 const VERSION 必须一致');
    const parts = cv[1].split('.').map(Number);
    assert.ok(parts[0] > 2 || (parts[0] === 2 && parts[1] >= 16), '版本应 >= 2.16.0');
});

test('接线：MH_TABS / mhShowPanel / 设置 / CSS / 抓取', () => {
    assert.ok(/prefix:\s*'gameinv'/.test(SRC), 'MH_TABS 应含 gameinv');
    assert.ok(/case 'gameinv':\s*return mhPaneGameInv/.test(SRC), 'mhShowPanel 应有 gameinv 分支');
    assert.ok(/gameInvIngame:\s*true/.test(SRC), 'settings 默认应含 gameInvIngame');
    assert.ok(/makeToggle\('gameInvIngame'/.test(SRC), '设置面板应有 gameInvIngame 开关');
    assert.ok(SRC.includes('function mhPaneGameInv'), '应定义 mhPaneGameInv');
    assert.ok(SRC.includes('giCurrency') && SRC.includes('giExpanded'), 'mhUi 应有游戏投入状态');
    assert.ok(SRC.includes('.sme-gi-cards'), '应注入游戏投入 CSS');
    assert.ok(SRC.includes('AjaxLoadMoreHistory/'), '内购分页接口应为 AjaxLoadMoreHistory');
    assert.ok(/anonymous:\s*false/.test(SRC), 'giRequest 须 anonymous:false 携带商店 Cookie');
    assert.ok(SRC.includes('gi_rows_v1_'), '内购缓存键前缀');
    assert.ok(/prefix === 'gameinv'/.test(SRC), '空记录引导应覆盖 gameinv');
});