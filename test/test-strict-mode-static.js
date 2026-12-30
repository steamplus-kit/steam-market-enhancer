'use strict';
/**
 * v2.2.1 严格模式守卫 —— 盯住 `'use strict'` 挪到 IIFE 开头之后可能暴露的隐患。
 *
 * 背景（2026-11-07 外部代码审查发现）：
 *   `'use strict';` 原先放在 IIFE 里 `registerPlugin` 的 try 块**之后**。
 *   指令序言（directive prologue）必须是函数体的第一条语句 ——
 *   放在 try 块之后，它只是一个无副作用的字符串表达式，
 *   于是约 1.8 万行主体实际一直跑在**非严格模式**。
 *
 * 非严格 → 严格会暴露两类运行期问题：
 *   ① 隐式全局赋值（给未声明的变量赋值）→ 严格模式下直接抛 ReferenceError
 *   ② 给只读属性赋值（undefined / NaN / Infinity / eval / arguments）→ TypeError
 *   ③ 语法级问题（重复参数名 / with / 八进制字面量 / delete 变量）→ 解析期 SyntaxError
 *
 * 运行：node test/test-strict-mode-static.js
 *
 * ★ 本文件最关键的是**守卫 5（探测器自检）**：
 *   第一版探测器漏了「正则字面量里可以含引号」，状态机错位后把后面整段代码
 *   误判成字符串抹掉 → 扫描器变成「永远报 0 命中」的假探测器，
 *   看起来全绿、实际什么都测不到。守卫 5 故意注入一个隐式全局，
 *   要求探测器**必须**报出来 —— 探测器和被探测对象一样需要被测。
 */

const fs = require('fs');
const path = require('path');
const { stripCode } = require('./lib/strip-code.js');
const { findImplicitGlobals } = require('../shared/test/_implicit-globals.js');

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
// 隐式全局探测器
// ------------------------------------------------------------
// 实现已上收到 shared/test/_implicit-globals.js（2026-11-22 第二个消费方加入后）。
// 这里只做 require —— 不要再写第二份探测器。
// ============================================================

// ============================================================
// 守卫 1：'use strict' 必须是 IIFE 的第一条语句
// ============================================================
check("守卫1：'use strict' 必须是主 IIFE 的第一条语句", () => {
    const m = SRC.match(/\(function\s*\(\s*\)\s*\{/);
    assert(m, '应能找到主 IIFE 开头');
    const bodyStart = m.index + m[0].length;
    const head = SRC.slice(bodyStart, bodyStart + 400);
    const strictIdx = head.indexOf("'use strict'");
    assert(strictIdx !== -1, "IIFE 开头 400 字符内应出现 'use strict'");
    // 前面只允许有注释与空白
    const before = head.slice(0, strictIdx);
    const stripped = before.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').trim();
    assert(stripped === '', "'use strict' 之前只能有注释/空白，否则它不是指令序言（实参：' + JSON.stringify(stripped.slice(0, 80)) + '）");
});

// ============================================================
// 守卫 2：不得给只读全局赋值
// ============================================================
check('守卫2：不得给 undefined/NaN/Infinity/eval/arguments 赋值', () => {
    const code = stripCode(SRC);
    const bad = [];
    code.split('\n').forEach((ln, idx) => {
        const re = /(?:^|[;{}()\[\],?:!+\-*/%&|^])\s*(undefined|NaN|Infinity|eval|arguments)\s*=(?!=)/g;
        let m;
        while ((m = re.exec(ln)) !== null) {
            // 排除属性赋值 obj.undefined
            const before = ln.slice(0, m.index + m[0].indexOf(m[1]));
            if (/\.\s*$/.test(before)) continue;
            bad.push('L' + (idx + 1) + ' ' + m[1]);
        }
    });
    assert(bad.length === 0, '严格模式下这些赋值会抛 TypeError：' + bad.join(', '));
});

// ============================================================
// 守卫 3：不得有隐式全局赋值
// ============================================================
check('守卫3：不得有隐式全局赋值（严格模式下会抛 ReferenceError）', () => {
    // keepRegex:false —— 正则字面量里的 `item_nameid=(\d+)` 不是赋值语句
    const hits = findImplicitGlobals(stripCode(SRC, { keepRegex: false }));
    const text = hits.slice(0, 10).map(h => 'L' + h.line + ' ' + h.name + ' | ' + h.text).join('\n');
    assert(hits.length === 0, '发现 ' + hits.length + ' 处疑似隐式全局赋值：\n' + text);
});

// ============================================================
// 守卫 4：扫描器自检（行数一致 + 关键标识符可见）
// ============================================================
check('守卫4：扫描器自检（行数一致、正则与活代码未被抹掉）', () => {
    const code = stripCode(SRC);
    assert(code.split('\n').length === SRC.split('\n').length, '扫描后行数必须一致');
    assert(code.includes('function smeParseValveSsr('), '扫描器把活代码也抹掉了');
    assert(code.includes('Market_LoadOrderSpread'), '扫描器把正则字面量也抹掉了');
});

// ============================================================
// 守卫 5：探测器自身必须能抓到隐式全局（防止「永远报 0 命中」）
// ============================================================
check('守卫5：探测器自检 —— 注入的隐式全局必须被抓到', () => {
    const injected = SRC.replace(
        'function init() {',
        'function init() {\n        __sme_probe_implicit_global__ = 42;'
    );
    assert(injected !== SRC, '注入点没找到（主 init 函数签名变了？）');
    const hits = findImplicitGlobals(stripCode(injected, { keepRegex: false }));
    assert(hits.length > 0, '探测器对注入的隐式全局毫无反应 —— 它是个假探测器，守卫3 等于没写');
    assert(hits.some(h => h.name === '__sme_probe_implicit_global__'),
        '探测器报出来的名字里没有注入的那个：' + hits.map(h => h.name).join(', '));
});

console.log('');
if (failures) {
    console.error('严格模式守卫失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('严格模式守卫全部通过');
