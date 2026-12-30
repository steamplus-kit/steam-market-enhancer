'use strict';
/**
 * FXQ 静态守卫 —— 防「汇率口径漂移 → 面板说谎」的回归
 * ===========================================================================
 *  运行：node steam-market-enhancer/test/test-fxq-static.js
 *  零外部依赖；请登记进 steam-market-enhancer/test/run-all.js 的 GUARD_FILES
 *  （登记由维护者做；漏登记 = 防护关闭）。
 *
 *  为什么需要这层守卫（2026-11-06 FXQ 重构的直接教训）：
 *   ① **第三方汇率表 ≠ Steam 实际执行价**：AS 表给 6.67098，Steam 实际是 6.72056，
 *      差 0.78%。任何写死的汇率字面量都会让面板重新开始说谎 → 必须运行时算。
 *   ② **千分位解析反模式**：`text.match(/[\d.,]+/)` + `replace(',', '.')` 会把
 *      "1,234.56" 解析成 1.234（**1000× 错**），而且不报错、不崩，只是安静地错。
 *   ③ **绕开 FxCore 直连 AS**：AS 只能经 FxCore 进入，否则「实测反推」的降级链失效。
 *   ④ **不确定度不标注**：±4.2% 的数字显示得像 ±0.1%，等于骗人（本仓哲学：unknown≠0 / 不猜）。
 *
 *  ★ 开关 PENDING_PLUGIN_CHANGES
 *     下面标了「待插件改造」的守卫依赖 v2.2.x 的插件改造（插件改造落地后才会成立）。
 *     改造落地后把文件顶部的 PENDING_PLUGIN_CHANGES 改成 false，
 *     它们就会真正参与失败计数（当前这些守卫的真实 PASS/FAIL 仍会照常打印）。
 * ===========================================================================
 */

const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');
const SRC_LINES = SRC.split('\n');

// ★ 插件改造（v2.2.0）已落地，该开关早已置 false → 「待插件改造」的守卫开始计入失败
const PENDING_PLUGIN_CHANGES = false;

let failures = 0;         // 计入失败（已启用且不通过的守卫）
let pendingFailures = 0;  // 「待插件改造」且当前不通过的守卫（当前不计入失败）

/**
 * check(name, fn, opts)
 *   opts.pending = true → 这条守卫依赖尚未落地的插件改造：
 *                        当前不通过时只警告，不计入失败（但照样打印真实结果）。
 */
function check(name, fn, opts) {
    const pending = !!(opts && opts.pending);
    try {
        fn();
        console.log('PASS  ' + name);
    } catch (e) {
        if (pending && PENDING_PLUGIN_CHANGES) {
            pendingFailures++;
            console.log('FAIL  ' + name + ' —— ' + e.message);
            console.log('      ⏳ 待插件改造：当前不计入失败；把 PENDING_PLUGIN_CHANGES 改成 false 即启用');
        } else {
            failures++;
            console.log('FAIL  ' + name + ' —— ' + e.message);
        }
    }
}
function assert(cond, msg) {
    if (!cond) throw new Error(msg || '断言失败');
}

// ============================================================
// 扫描器：剥注释（保留行号）；可选地连字符串内容一起剥掉
// ============================================================
// 说明（踩过的坑，别改回去）：
//   ① 必须处理**多行模板字符串**（本文件里那段 800+ 行 CSS 就是）——
//      行级扫描会因未闭合的引号把后面所有代码当成字符串抹掉。
//   ② 必须处理**正则字面量**——它们可以含引号（/['"]/），
//      不识别会让引号状态机错位。正则本身要**保留**。
//   ③ 必须保留换行，否则行号对不上，按行定位的守卫全部失效。
//   ④ 字符串内容默认被抹成空白（否则 CSS 里的 rgba(255,255,255,0.08) 会被
//      「硬编码汇率常数」守卫误报）；需要看字面量时用 keepStrings 再扫一遍。
function stripCode(src, opts) {
    const keepStrings = !!(opts && opts.keepStrings);
    const n = src.length;
    let i = 0;
    let out = '';

    const put = (text) => { out += text; };
    // 把 [from,to) 输出成等长空白（换行保留）
    const blankRange = (from, to) => {
        out += src.slice(from, to).replace(/[^\n]/g, ' ');
    };
    const lastSignificantChar = () => {
        for (let k = out.length - 1; k >= 0; k--) {
            const ch = out[k];
            if (ch === ' ' || ch === '\t' || ch === '\r') continue;
            if (ch === '\n') return '\n';
            return ch;
        }
        return '';
    };
    const lastWord = () => {
        let k = out.length - 1;
        while (k >= 0 && (out[k] === ' ' || out[k] === '\t' || out[k] === '\r')) k--;
        const end = k + 1;
        while (k >= 0 && /[A-Za-z0-9_$]/.test(out[k])) k--;
        return out.slice(k + 1, end);
    };
    const REGEX_KEYWORDS = new Set([
        'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
        'case', 'do', 'else', 'yield', 'await', 'throw',
    ]);
    const regexAllowed = (ch) => ch === '' || ch === '\n' || '(,=:[!&|?{};+-*%~^'.includes(ch);

    function skipLineComment() {
        const start = i;
        while (i < n && src[i] !== '\n') i++;
        blankRange(start, i);
    }
    function skipBlockComment() {
        const start = i;
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i = Math.min(n, i + 2);
        blankRange(start, i);
    }
    function skipQuoted(q) {
        const start = i;
        i++;                                   // 起始引号
        const contentStart = i;
        while (i < n) {
            const c = src[i];
            if (c === '\\') { i += 2; continue; }
            if (c === q) break;
            i++;
        }
        const contentEnd = i;
        if (i < n) i++;                        // 结束引号
        if (keepStrings) {
            put(src.slice(start, i));
        } else {
            // 引号保留（保持状态机正确），内容抹成空白
            put(q);
            blankRange(contentStart, contentEnd);
            put(q);
        }
    }
    function skipTemplate() {
        put('`');
        i++;
        while (i < n) {
            const c = src[i];
            if (c === '\\') {
                if (keepStrings) put(src.slice(i, i + 2));
                else { put('  '); }
                i += 2;
                continue;
            }
            if (c === '`') { put('`'); i++; return; }
            if (c === '$' && src[i + 1] === '{') {
                put('${');
                i += 2;
                let depth = 1;
                while (i < n && depth > 0) {
                    const d = src[i];
                    if (d === '{') depth++;
                    else if (d === '}') {
                        depth--;
                        if (depth === 0) { put('}'); i++; break; }
                    }
                    if (depth > 0) {
                        if (d === '/' && src[i + 1] === '/') { skipLineComment(); continue; }
                        if (d === '/' && src[i + 1] === '*') { skipBlockComment(); continue; }
                        if (d === "'" || d === '"') { skipQuoted(d); continue; }
                        if (d === '`') { skipTemplate(); continue; }
                        put(d); i++;
                        continue;
                    }
                    put(d); i++;
                }
                continue;
            }
            if (keepStrings) put(c);
            else out += (c === '\n' ? '\n' : ' ');
            i++;
        }
    }
    function skipRegex() {
        let j = i + 1;
        let inClass = false;
        while (j < n) {
            const d = src[j];
            if (d === '\\') { j += 2; continue; }
            if (d === '\n') return false;          // 换行 → 不是正则
            if (d === '[') inClass = true;
            else if (d === ']') inClass = false;
            else if (d === '/' && !inClass) {
                put(src.slice(i, j + 1));          // 正则字面量保留
                i = j + 1;
                while (i < n && /[a-z]/.test(src[i])) { put(src[i]); i++; }
                return true;
            }
            j++;
        }
        return false;
    }

    while (i < n) {
        const c = src[i];
        const c2 = src[i + 1];
        if (c === '/' && c2 === '/') { skipLineComment(); continue; }
        if (c === '/' && c2 === '*') { skipBlockComment(); continue; }
        if (c === '/' && (regexAllowed(lastSignificantChar()) || REGEX_KEYWORDS.has(lastWord()))) {
            if (skipRegex()) continue;
        }
        if (c === "'" || c === '"') { skipQuoted(c); continue; }
        if (c === '`') { skipTemplate(); continue; }
        put(c);
        i++;
    }
    return out;
}

// CODE：注释 + 字符串内容都抹掉（看数字字面量用这个）
// RAW ：只抹注释，字符串内容保留（看 URL / 文案用这个）
const CODE = stripCode(SRC);
const RAW = stripCode(SRC, { keepStrings: true });
const CODE_LINES = CODE.split('\n');
const RAW_LINES = RAW.split('\n');

// ============================================================
// INLINE 块：shared/ 下的库是内联副本，库内部的定义不算「插件接线」
// ============================================================
function inlineRanges(src) {
    const lines = src.split('\n');
    const ranges = [];
    let start = -1;
    let name = '';
    lines.forEach((line, idx) => {
        const b = line.match(/INLINE-BEGIN:\s*shared\/([\w.\-]+)/);
        if (b) { start = idx; name = b[1]; return; }
        const e = line.match(/INLINE-END:\s*shared\/([\w.\-]+)/);
        if (e && start !== -1) { ranges.push({ name: name, from: start, to: idx }); start = -1; }
    });
    return ranges;
}
const INLINE_RANGES = inlineRanges(SRC);

// 插件自身代码 = CODE 去掉所有 INLINE 块
const PLUGIN_CODE_LINES = CODE_LINES.slice();
INLINE_RANGES.forEach((r) => {
    for (let i = r.from; i <= r.to && i < PLUGIN_CODE_LINES.length; i++) PLUGIN_CODE_LINES[i] = '';
});
const PLUGIN_CODE = PLUGIN_CODE_LINES.join('\n');
const PLUGIN_RAW_LINES = RAW_LINES.slice();
INLINE_RANGES.forEach((r) => {
    for (let i = r.from; i <= r.to && i < PLUGIN_RAW_LINES.length; i++) PLUGIN_RAW_LINES[i] = '';
});
const PLUGIN_RAW = PLUGIN_RAW_LINES.join('\n');

// ============================================================
// 扫描器自检：行数必须一致，且关键标识符仍可见
// ============================================================
(function selfTest() {
    assert(CODE_LINES.length === SRC_LINES.length, '扫描后行数必须一致');
    assert(RAW_LINES.length === SRC_LINES.length, '扫描后行数必须一致');
    assert(CODE.includes('function buildLiveRate('), '扫描器把活代码也抹掉了');
    assert(RAW.includes('api.augmentedsteam.com'), 'keepStrings 模式把字面量也抹掉了');
    assert(!/\bbuildLiveRate\b/.test(CODE.split('\n').slice(0, 5).join('\n')), '扫描器没剥掉行注释');
})();

// ============================================================
// 守卫 1：禁止硬编码汇率常数
// ============================================================
// 为什么：AS 表给 6.67098、Steam 实际 6.72056，参考脚本的硬编码兜底 0.08 实测偏 1.85%。
// 任何写死的汇率字面量都会让面板重新开始说谎 —— 汇率必须运行时算（实测反推 / FxCore）。
// 口径：只看剥掉注释与字符串内容之后的活代码（CSS 里的 rgba(...,0.08) 不算）。
const HARDCODED_RATE_RULES = [
    {
        name: '旧兜底常数 0.08',
        re: /[:=]\s*0\.08\b/,
        why: '参考脚本的硬编码兜底汇率 0.08 实测偏 1.85%；旧的 8% 离群阈值也已作废',
    },
    {
        name: '第三方表 / 实测汇率字面量',
        re: /\b6\.(?:66|67|72)\d{2,}\b/,
        why: '6.67098（AS 表）/ 6.66840（即期）/ 6.72056（实测）只能运行时算出来，不能写死',
    },
    {
        name: '形如 = 6.67 的汇率赋值',
        re: /[:=]\s*6\.(?:6[4-9]|7[0-5])(?:\.\d+)?\b/,
        why: '任何写死的人民币汇率都会绕过「实测反推」',
    },
];

check('守卫1：源码里不得出现硬编码汇率常数', () => {
    const offenders = [];
    for (const rule of HARDCODED_RATE_RULES) {
        for (let i = 0; i < CODE_LINES.length; i++) {
            if (!rule.re.test(CODE_LINES[i])) continue;
            offenders.push((i + 1) + ': ' + SRC_LINES[i].trim().slice(0, 110)
                + '   ← ' + rule.name);
        }
    }
    assert(offenders.length === 0,
        '以下位置疑似硬编码汇率常数（汇率必须运行时算）：\n    ' + offenders.join('\n    '));
});

// ============================================================
// 守卫 2：禁止千分位解析反模式
// ============================================================
// 为什么：参考脚本 `text.match(/[\d.,]+/)` + `replace(',', '.')` 会把 "1,234.56"
// 解析成 1.234（1000× 错），且不报错、不崩，只是安静地错。
// 只拦 parseFloat 紧跟 replace(',', '.') / replace(/,/g, '.') 这一种形态。
const ANTI_COMMA_TO_DOT = /\.replace\s*\(\s*['"]\s*,\s*['"]\s*,\s*['"]\s*\.\s*['"]\s*\)/;
const ANTI_COMMA_TO_DOT_G = /\.replace\s*\(\s*\/\s*,\s*\/g\s*,\s*['"]\s*\.\s*['"]\s*\)/;

check('守卫2：不得出现 parseFloat + replace(\',\', \'.\') 这类千分位解析反模式', () => {
    const hits = [];
    const re = /parseFloat\s*\(/g;
    let m;
    while ((m = re.exec(RAW)) !== null) {
        // 窗口 = 本条语句（到第一个分号为止），最多 300 字符
        let win = RAW.slice(m.index, m.index + 300);
        const semi = win.indexOf(';');
        if (semi >= 0) win = win.slice(0, semi);
        if (!ANTI_COMMA_TO_DOT.test(win) && !ANTI_COMMA_TO_DOT_G.test(win)) continue;
        const line = RAW.slice(0, m.index).split('\n').length;
        hits.push(line + ': ' + SRC_LINES[line - 1].trim().slice(0, 110));
    }
    assert(hits.length === 0,
        '以下位置把逗号当小数点且只替换第一个（1,234.56 → 1.234，1000× 错）：\n    ' + hits.join('\n    '));
});

// ============================================================
// 守卫 3：禁止绕过 FxCore 直连 AS
// ============================================================
// 为什么：AS 表只能经 FxCore 进入（降级链的前提）。插件自己直连 AS 就等于
// 把「第三方声称的汇率」又塞回面板，正好是这次重构要消灭的病根。
const AS_DOMAIN = 'api.augmentedsteam.com';
const NET_CALL = /\b(?:fetch|GM_xmlhttpRequest|smeRequest|gmFetchJson|gmPostJson)\s*\(/;

check('守卫3：AS 汇率只能经 FxCore 进入，插件不得自己直连', () => {
    // ① 插件自身代码（去掉内联库）里不得出现 AS 域名
    const inPlugin = [];
    PLUGIN_RAW_LINES.forEach((line, idx) => {
        if (line.includes(AS_DOMAIN)) inPlugin.push((idx + 1) + ': ' + SRC_LINES[idx].trim().slice(0, 110));
    });
    assert(inPlugin.length === 0,
        '插件自身代码不得出现 AS 域名（只能走 FxCore 的源列表）：\n    ' + inPlugin.join('\n    '));

    // ② FxCore 内联块里的 AS 源定义不得直接挂在网络调用上
    const hits = [];
    RAW_LINES.forEach((line, idx) => {
        if (!line.includes(AS_DOMAIN)) return;
        for (let j = Math.max(0, idx - 4); j <= Math.min(RAW_LINES.length - 1, idx + 4); j++) {
            if (!NET_CALL.test(RAW_LINES[j])) continue;
            hits.push((idx + 1) + ': ' + SRC_LINES[idx].trim().slice(0, 110));
            break;
        }
    });
    assert(hits.length === 0,
        'AS 域名不得直接作为网络调用的参数：\n    ' + hits.join('\n    '));
});

// ============================================================
// 守卫 4：强制不确定度标注
// ============================================================
// 为什么：$0.12 的箱子两位小数量化误差就有 ±4.2%。不标不确定度的数字等于骗人
// （本仓哲学：unknown≠0 / 不猜）。显示净汇率的地方必须带 ± / 不确定度标注。
check('守卫4：显示箱子净汇率的地方必须带不确定度标注', () => {
    assert(/\buncertainty\b/i.test(PLUGIN_CODE),
        '插件自身代码没有消费 uncertainty（面板拿不到合成不确定度）');
    assert(/\berrPct\b/.test(PLUGIN_CODE),
        '插件自身代码没有消费 errPct（行级量化误差没被带进面板）');
    assert(/±|不确定度|精度|误差/.test(PLUGIN_RAW),
        '面板没有把不确定度渲染出来（缺 ± / 不确定度 / 精度 / 误差 标记）');
});

// ============================================================
// 守卫 5：版本与接线
// ============================================================
// 为什么：版本号是发版契约（inline-sync 与 run-all 都按它核对）；
// Fxq / buildLiveRate / applyManualRate 三个接线点缺一个，面板就会退回旧口径
// （引用第三方表、没有实测反推、没有手动汇率自救）。
//
// 版本断言改成**语义化比较**（>= 2.2.2）而不是硬编码 2.2.2：
// 硬编码版本号会在每次升版后失效（v1.9.0 起就一直红着，同 test-v1.6.9-perf.js 的教训）。
// 这里要守的是「汇率面板的三项接线存在且 @version 不低于引入它们的那一版」。
// ============================================================
check('守卫5：@version >= 2.2.2，Fxq / buildLiveRate / applyManualRate 均已接线', () => {
    const missing = [];
    const vm = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    const ver = vm ? [Number(vm[1]), Number(vm[2]), Number(vm[3])] : [0, 0, 0];
    const ge = (a, b) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] >= b[2])));
    if (!ge(ver, [2, 2, 2])) missing.push('@version 低于 2.2.2（当前 ' + ver.join('.') + '）');
    if (!/\bFxq\b/.test(PLUGIN_CODE)) missing.push('插件自身代码没有引用 Fxq');
    if (!/buildLiveRate\s*\(/.test(PLUGIN_CODE)) missing.push('插件自身代码没有调用 buildLiveRate（实测反推没接线）');
    if (!/applyManualRate\s*\(/i.test(PLUGIN_CODE)) missing.push('插件自身代码没有调用 applyManualRate（手动汇率自救没接线）');
    assert(missing.length === 0, 'FXQ 接线缺失：\n    ' + missing.join('\n    '));
}, { pending: true });

// ============================================================
// 守卫 6：箱子表的「Steam中位¥」折算列
// ============================================================
// 为什么：这列把美元中位价折成人民币，好跟 BUFF 均价直接比。两个坑：
//   ① 汇率写死 → 面板说谎（守卫1 同款病），折算必须用运行时 Steam 参考锚；
//   ② 列数在表头数组、行单元格、空态 colspan 三处各写一遍，漏一处整表错位。
check('守卫6：Steam中位¥ 列用运行时锚点汇率折算，表头/单元格/空态列数一致', () => {
    const headStart = PLUGIN_RAW.indexOf("['箱子',");
    const headEnd = PLUGIN_RAW.indexOf('].map(([t, tip])', headStart);
    assert(headStart >= 0 && headEnd > headStart, '找不到箱子表表头数组');
    const headSrc = PLUGIN_RAW.slice(headStart, headEnd);
    const thCount = (headSrc.match(/\['/g) || []).length;
    assert(/Steam中位¥/.test(headSrc), '表头缺「Steam中位¥」列');

    const paintRaw = PLUGIN_RAW.slice(PLUGIN_RAW.indexOf('function fxqPaintDerived'));
    assert(paintRaw.length > 100, '找不到 fxqPaintDerived');
    const rowStart = paintRaw.indexOf('rows.forEach((row, i) =>');
    const rowEnd = paintRaw.indexOf('ui.tbody.appendChild(tr);', rowStart);
    assert(rowStart >= 0 && rowEnd > rowStart, '找不到箱子表行渲染');
    const tdCount = (paintRaw.slice(rowStart, rowEnd).match(/tr\.appendChild\(/g) || []).length;
    assert(thCount === tdCount, '表头 ' + thCount + ' 列 ≠ 行单元格 ' + tdCount + ' 列');

    const cs = /colspan:\s*'(\d+)'/.exec(paintRaw);
    assert(cs && Number(cs[1]) === thCount,
        '空态 colspan 与列数不一致（表头 ' + thCount + ' 列，colspan ' + (cs ? cs[1] : '缺失') + '）');

    const paintCode = PLUGIN_CODE.slice(PLUGIN_CODE.indexOf('function fxqPaintDerived'));
    assert(/steam\.rate/.test(paintCode.slice(0, 6000)),
        'CNY 折算没有用运行时 Steam 参考锚（fxqAnchorBits 的 rate）');
});

console.log('');
if (failures) {
    console.error('FXQ 静态守卫失败 ' + failures + ' 项');
    process.exit(1);
}
if (pendingFailures) {
    console.warn('另有 ' + pendingFailures + ' 条「待插件改造」守卫未通过（当前不计入失败）');
}
console.log('FXQ 静态守卫全部通过');
