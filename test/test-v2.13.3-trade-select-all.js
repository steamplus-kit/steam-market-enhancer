'use strict';
/**
 * v2.13.3 交易报价「选中全部物品」修复回归守卫 —— 接线 + 变异验证
 *
 * 背景（2026-11-25 用户实测）：交易报价页点「选中页面全部物品」报错
 *   选中全部物品失败: Failed to execute 'querySelectorAll' on 'Document':
 *   '.inventory_ctn:visible > ...' is not a valid selector.
 * 根因：selectAllItemsOnPage 用了 :visible 伪类——那是 jQuery/Sizzle 扩展，
 *   原生 querySelectorAll 不支持，遇到即抛 SyntaxError，导致整个选择器字符串
 *   （含本应生效的合法兜底分支）整体失效。老 bug，从 1.5.0 起一直存在。
 * 修复：合法结构选择器 + JS offsetParent 可见性过滤（等价 :visible）。
 *
 * 零外部依赖，直接 `node test/test-v2.13.3-trade-select-all.js`。
 */

const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

let failures = 0;
function check(name, fn) {
    try { fn(); console.log('PASS  ' + name); }
    catch (e) { failures++; console.log('FAIL  ' + name + ' —— ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || '断言失败'); }

/** 从源码按函数名抽取完整函数体（大括号配平）；兼容 async function */
function extractFn(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert(i !== -1, name + ' 定义缺失');
    const start = src.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < src.length; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1); }
    }
    throw new Error(name + ' 大括号未闭合');
}
/** 去注释后再断言，防「把违规写进注释」骗过守卫 */
function stripComments(code) {
    return code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 返回违规清单（空 = 通过） */
function problems(src) {
    const out = [];
    const code = stripComments(src);

    // ① 全文件禁令：任何 querySelectorAll / querySelector 实参里不得出现 :visible / :hidden
    //    （jQuery 专属伪类，原生 DOM 不支持 → SyntaxError）。用注释里写 :visible 不算违规（已去注释）。
    const qsRe = /querySelector(?:All)?\s*\(([\s\S]*?)\)/g;
    let m;
    while ((m = qsRe.exec(code)) !== null) {
        const arg = m[1];
        if (/:(visible|hidden)\b/.test(arg)) {
            out.push('querySelector* 实参含 jQuery 专属伪类 :visible/:hidden → ' + arg.trim().slice(0, 80));
        }
    }

    // ② selectAllItemsOnPage 必须用合法结构选择器取 holder
    const fn = stripComments(extractFn(src, 'selectAllItemsOnPage'));
    if (!/querySelectorAll\(\s*['"]\.inventory_ctn\s*>\s*\.inventory_page\s*>\s*\.itemHolder['"]\s*\)/.test(fn)) {
        out.push('selectAllItemsOnPage 未用合法结构选择器 .inventory_ctn > .inventory_page > .itemHolder');
    }
    // ③ 必须有 JS 可见性过滤（等价 :visible），不能把隐藏页的 itemHolder 也选中
    if (!/offsetParent\s*!==\s*null/.test(fn)) {
        out.push('selectAllItemsOnPage 缺少 offsetParent 可见性过滤');
    }

    return out;
}

// ============================================================
// ① 真源码守卫全绿
// ============================================================
check('接线：selectAllItemsOnPage 不含 :visible，用合法选择器 + offsetParent 过滤', () => {
    const p = problems(SRC);
    assert(p.length === 0, p.join('；'));
});

// ============================================================
// ② 变异验证（守卫必须能变红，否则等于没写）
// ============================================================
check('变异A：把 :visible 加回 querySelectorAll → 守卫变红', () => {
    const mutated = SRC.split(
        "document.querySelectorAll('.inventory_ctn > .inventory_page > .itemHolder')"
    ).join(
        "document.querySelectorAll('.inventory_ctn:visible > .inventory_page:visible > .itemHolder:visible')"
    );
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /:visible\/:hidden/.test(x)), '加回 :visible 后守卫居然全绿：' + p.join('；'));
});

check('变异B：删掉 offsetParent 可见性过滤 → 守卫变红', () => {
    const mutated = SRC.split('.filter(el => el.offsetParent !== null)').join('');
    assert(mutated !== SRC, '变异未注入');
    const p = problems(mutated);
    assert(p.some(x => /offsetParent 可见性过滤/.test(x)), '删过滤后守卫居然全绿：' + p.join('；'));
});

if (failures) {
    console.error('\n失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('\n全部通过');
