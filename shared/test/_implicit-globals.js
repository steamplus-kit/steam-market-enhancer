/**
 * 隐式全局探测器（仓内唯一实现）：找出「裸赋值给未声明名字」的地方。
 *
 * 来源：2026-11-07 在 steam-market-enhancer 的严格模式守卫里长期验证过的实现
 * （含两条「假探测器」教训的修正）。2026-11-22 出现第二个消费方时上收到 shared/。
 *
 * 保守策略：已声明集合**宁可多收**（函数参数一律算已声明、箭头参数在 `=>` 左侧也算）——
 * 宁可漏报（假阴性）也不要误报（假阳性烦人）。
 *
 * ⚠️ 两条必须保留的坑（改这里之前先读）：
 *   ① 多变量声明 `var a = 0, b = 0;` 只认第一个名字会漏掉后面那些 → 它们会被误报。
 *   ② 命中后**不要**再对匹配之后的文本做运算符判断 —— 运算符已被正则消费掉，
 *      在 after 里必然找不到，结果是所有命中都被跳过，探测器退化成「永远报 0」。
 *
 * 用法：findImplicitGlobals(stripCode(src, { keepRegex: false }))；
 * 传 keepRegex:false 是因为正则字面量里的 `key=(\d+)` 会被误当成一次赋值。
 */
'use strict';

// ============================================================
// 隐式全局探测器
// ============================================================
/**
 * 找出「裸赋值给未声明名字」的地方。
 * 保守策略：已声明集合**宁可多收**（函数参数一律算已声明）——
 * 宁可漏报（假阴性）也不要误报（假阳性烦人）。
 */
function findImplicitGlobals(code) {
    const lines = code.split('\n');
    const declared = new Set();

    // const/let/var 声明 —— **含多变量声明**（var a = 0, b = 0, c = 0;）
    // 只认第一个名字会漏掉后面那些 → 它们会被误报成隐式全局。
    const declHeadRe = /\b(?:const|let|var)\s+/g;
    let m;
    while ((m = declHeadRe.exec(code)) !== null) {
        let i = m.index + m[0].length;
        let depth = 0;
        let seg = '';
        const segs = [];
        while (i < code.length) {
            const c = code[i];
            if (c === '(' || c === '[' || c === '{') depth++;
            else if (c === ')' || c === ']' || c === '}') depth--;
            if (depth === 0 && c === ',') { segs.push(seg); seg = ''; i++; continue; }
            if (depth === 0 && (c === ';' || c === '\n')) break;
            seg += c;
            i++;
        }
        segs.push(seg);
        for (const s of segs) {
            const name = s.trim().match(/^([A-Za-z_$][\w$]*)/);
            if (name) declared.add(name[1]);
            const d = s.match(/^[{[]([^\]}]*)[}\]]/);
            if (d) d[1].replace(/[^\w$]/g, ' ').split(/\s+/).filter(Boolean).forEach(n => declared.add(n));
        }
    }

    // function / class 声明
    const declRe = /\b(?:function|class)\s+([A-Za-z_$][\w$]*)/g;
    while ((m = declRe.exec(code)) !== null) declared.add(m[1]);

    // 函数参数：一律算已声明，避免误报。
    // ① 带括号的**声明式**参数：function f(a, b) / catch (e)
    const paramRe = /(?:function\s*[A-Za-z_$]*\s*|\bcatch\s*)\(([^)]*)\)/g;
    while ((m = paramRe.exec(code)) !== null) {
        m[1].replace(/[^\w$]/g, ' ').split(/\s+/).filter(Boolean).forEach(n => declared.add(n));
    }
    // ② 箭头函数参数在 `=>` **左侧**：
    //    `(a, b) => {}` / `.then(loaded => {})` / `new MutationObserver(mutations => {})`
    //    —— 漏了这两类会把箭头参数当成隐式全局（假阳性）。
    const arrowRe = /=>/g;
    while ((m = arrowRe.exec(code)) !== null) {
        const before = code.slice(Math.max(0, m.index - 200), m.index);
        const paren = before.match(/\(([^()]*)\)\s*$/);
        if (paren) {
            paren[1].replace(/[^\w$]/g, ' ').split(/\s+/).filter(Boolean).forEach(n => declared.add(n));
            continue;
        }
        const single = before.match(/([A-Za-z_$][\w$]*)\s*$/);
        if (single) declared.add(single[1]);
    }

    const hits = [];
    lines.forEach((ln, idx) => {
        const re = /(?:^|[;{}()\[\],?:!+\-*/%&|^])\s*([A-Za-z_$][\w$]*)\s*(?:=[^=]|\+\+|--)/g;
        let mm;
        while ((mm = re.exec(ln)) !== null) {
            const name = mm[1];
            if (declared.has(name)) continue;
            const before = ln.slice(0, mm.index + mm[0].indexOf(name));
            if (/\.\s*$/.test(before)) continue;                                  // obj.prop =
            if (/\b(?:const|let|var|function|class)\s*$/.test(before)) continue;   // 声明语句本身
            // ★ 不要再对「匹配之后」的文本做运算符判断 ——
            //   运算符（= / ++ / --）已经被正则消费掉了，在 after 里找必然找不到，
            //   结果是**所有命中都被跳过**，探测器变成永远报 0 的假探测器。
            hits.push({ line: idx + 1, name: name, text: ln.trim().slice(0, 160) });
        }
    });
    return hits;
}

module.exports = { findImplicitGlobals };
