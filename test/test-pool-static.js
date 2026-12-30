'use strict';
/**
 * 静态自检：v1.7.0 池子行情模块
 *  1. 模块内调用的 poolXxx 标识符是否都有定义（漏定义会在运行时才炸）
 *  2. 模块是否误用了 mh 模块的私有符号（跨模块耦合）
 *  3. 关键外部依赖（listingInfo 字段 / 复用的全局函数）是否存在
 */
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'steam-market-enhancer.user.js'), 'utf8');

const startMark = '// ==================== v1.7.0 我的池子行情 ====================';
const endMark = '    // ==================== 初始化 ====================';
const s = SRC.indexOf(startMark);
const e = SRC.indexOf(endMark, s);
if (s < 0 || e < 0) { console.error('FAIL: 定位模块失败'); process.exit(1); }
const mod = SRC.slice(s, e);

// --- 1. poolXxx 定义 vs 调用 ---
// 定义查全文件：poolRatioScan 等定义在「初始化」标记之后（同 IIFE 作用域，运行时可达），
// 只在模块切片里找定义会误报「未定义引用」（2026-11-06 实测遗留误报）。
const defined = new Set();
for (const m of SRC.matchAll(/function\s+(pool\w+)\s*\(/g)) defined.add(m[1]);
for (const m of SRC.matchAll(/(?:const|let|var)\s+(pool\w+)\s*=/g)) defined.add(m[1]);

const called = new Set();
for (const m of mod.matchAll(/\b(pool[A-Z]\w*)\s*\(/g)) called.add(m[1]);

const missing = [...called].filter((n) => !defined.has(n));
console.log('=== poolXxx 定义 ' + defined.size + ' 个 / 调用 ' + called.size + ' 个 ===');
if (missing.length) {
    console.log('FAIL 未定义引用: ' + missing.join(', '));
} else {
    console.log('PASS 无未定义引用');
}

// --- 2. 是否误用 mh 私有符号 ---
const mhPrivate = ['mhState', 'mhUi', '_mhShell', '_mhMeta', 'MH_TABS', 'mhShowPanel', 'mhRenderPane', 'activateMhPanel', 'mhTabIcon', 'ensureMhShell'];
const used = mhPrivate.filter((n) => new RegExp('\\b' + n + '\\b').test(mod));
console.log('=== mh 模块私有符号使用 ===');
console.log(used.length ? 'FAIL 误用: ' + used.join(', ') : 'PASS 未误用 mh 私有符号');

// --- 3. 外部依赖核对 ---
const checks = [
    ['listingInfo.marketHashName 字段存在', /marketHashName\s*[:=]/.test(SRC)],
    ['getListingInfo 返回 marketHashName', /function getListingInfo\(\)[\s\S]{0,600}?marketHashName/.test(SRC)],
    ['fetchPriceHistory 可用', /function fetchPriceHistory\s*\(/.test(SRC)],
    ['getWalletInfo 可用', /function getWalletInfo\s*\(/.test(SRC)],
    ['formatCentsStr 可用', /function formatCentsStr\s*\(/.test(SRC)],
    ['getRgItemFromElement 可用', /function getRgItemFromElement\s*\(/.test(SRC)],
    ['isInvMarketable 可用', /function isInvMarketable\s*\(/.test(SRC)],
    ['sleep 可用', /function sleep\s*\(/.test(SRC)],
    ['toast 可用', /function toast\s*\(/.test(SRC)],
    ['h() 可用', /function h\s*\(tag, props/.test(SRC)],
    ['escapeHtml 可用', /function escapeHtml\s*\(/.test(SRC)],
    ['ICONS.starFilled 存在', /starFilled:/.test(SRC)],
    ['ICONS.calendar 存在', /calendar:/.test(SRC)],
    ['ICONS.dollarSign 存在', /dollarSign:/.test(SRC)],
    ['ICONS.refreshCw 存在', /refreshCw:/.test(SRC)],
    ['ICONS.trash 存在', /trash:/.test(SRC)],
];
console.log('=== 外部依赖 ===');
let bad = 0;
for (const [label, ok] of checks) {
    console.log((ok ? 'PASS  ' : 'FAIL  ') + label);
    if (!ok) bad++;
}

// --- 4. 重复函数定义检查 ---
// 只查**池子模块内**的重复：那里全是本模块新写的，同名会互相覆盖。
// 全文件范围的同名函数声明（如两处 onModeChange）分属不同函数作用域，是合法的，
// 跨作用域做全局计数会误报 —— 所以只对模块区域报警。
const modDefs = new Map();
for (const m of mod.matchAll(/function\s+(\w+)\s*\(/g)) {
    modDefs.set(m[1], (modDefs.get(m[1]) || 0) + 1);
}
const modDup = [...modDefs.entries()].filter(([, n]) => n > 1);
console.log('=== 池子模块内重复函数定义 ===');
if (modDup.length) {
    console.log('FAIL 重复定义: ' + modDup.map(([n, c]) => n + '×' + c).join(', '));
    bad++;
} else {
    console.log('PASS 池子模块内无重复函数定义');
}

// 全文件同名声明（信息项）：列出行号，便于人工确认是否同作用域
const allDefs = new Map();
for (const m of SRC.matchAll(/function\s+(\w+)\s*\(/g)) {
    if (!allDefs.has(m[1])) allDefs.set(m[1], []);
    allDefs.get(m[1]).push(SRC.slice(0, m.index).split('\n').length);
}
const dup = [...allDefs.entries()].filter(([, v]) => v.length > 1);
if (dup.length) {
    console.log('INFO 全文件同名函数声明（多为不同作用域的局部函数，合法）: '
        + dup.map(([n, v]) => n + '@' + v.join('/')).join(', '));
}

// --- 5. 纯计算层不依赖 DOM / GM ---
const pureStart = mod.indexOf('// ===== v1.7.0 纯计算层开始');
const pureEnd = mod.indexOf('// ===== v1.7.0 纯计算层结束');
const pure = mod.slice(pureStart, pureEnd);
const forbidden = ['document', 'GM_getValue', 'GM_setValue', 'localStorage', 'window'];
const hits = forbidden.filter((n) => new RegExp('\\b' + n + '\\b').test(pure));
console.log('=== 纯计算层依赖检查 ===');
console.log(hits.length ? 'FAIL 纯计算层引入了: ' + hits.join(', ') : 'PASS 纯计算层零 DOM/GM 依赖');
if (hits.length) bad++;

process.exit(bad ? 1 : 0);
