'use strict';
/**
 * v2.6.0 静态守卫 —— 「盘口比价」合并页 + 订单簿瘦身
 *
 * 守的是这次重构的两条契约（都是用户实拍痛点，不是洁癖）：
 *   ① 国区盘口（CNY 真实五档）不再挂在订单深度页最底部 ——
 *      那里压着最多 169 档买盘，是全页最难看到的一块；
 *      它必须和挂刀比价并到同一个「盘口比价」页，且排在上面。
 *   ② 订单簿必须「固定高度 + 内部滚动」——
 *      否则买盘一多，整个面板被撑到几千像素高，什么都对比不了。
 *
 * ★ 探测器自检（变异验证）：本守卫自己也会「坏」——
 *   正则写错、标记改名、代码挪位，都可能让它变成**永远报 0 命中的假探测器**，
 *   看起来全绿、实际什么都没测到。所以下面 §四 会往源码副本里**注入违规**，
 *   要求检测器必须报红；报不出来就判定这个守卫不合格。
 *
 * 退出码：0 = 通过；1 = 有问题（含「探测器漏报」）。
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

// ============================================================
// 工具
// ============================================================

/** 切出一个函数（字符串/注释感知的花括号配平） */
function extractFunction(src, name) {
    const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
    const m = re.exec(src);
    if (!m) return null;
    let i = m.index;
    let depth = 0;
    let started = false;
    let quote = null;
    while (i < src.length) {
        const ch = src[i];
        if (quote) {
            if (ch === '\\') { i += 2; continue; }
            if (ch === quote) quote = null;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; i++; continue; }
        if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
        if (ch === '/' && src[i + 1] === '*') {
            i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') {
            depth--;
            if (started && depth === 0) { i++; break; }
        }
        i++;
    }
    return src.slice(m.index, i);
}

// ============================================================
// §一 检测器（纯函数：输入源码 → 输出问题列表）
// ============================================================

/**
 * @param {string} src 被检查的源码
 * @returns {string[]} 问题列表；空数组 = 通过
 */
function detect(src) {
    const problems = [];

    // --- ① 合并页：国区盘口 + 挂刀比价 同页，且国区盘口在上 ---
    const cmp = extractFunction(src, 'renderComparePane');
    if (!cmp) {
        problems.push('找不到 renderComparePane（「盘口比价」合并页）');
    } else {
        const cnAt = cmp.indexOf('renderCnOrderBookSection(');
        const ratioAt = cmp.indexOf('renderRatioSection(');
        if (cnAt === -1) problems.push('合并页没有渲染国区盘口（国区盘口必须与挂刀比价同页）');
        if (ratioAt === -1) problems.push('合并页没有渲染挂刀比价');
        if (cnAt !== -1 && ratioAt !== -1 && cnAt > ratioAt) {
            problems.push('合并页顺序错误：国区盘口必须排在挂刀比价之上');
        }
    }

    // --- ② 订单深度页不得再挂国区盘口 ---
    const ob = extractFunction(src, 'renderOrderBookContent');
    if (!ob) {
        problems.push('找不到 renderOrderBookContent');
    } else {
        if (/renderCnOrderBookSection/.test(ob)) {
            problems.push('订单深度页仍挂着国区盘口（v2.6.0 已搬到「盘口比价」页）');
        }
        if (/sme-cn-book/.test(ob)) {
            problems.push('订单深度页仍出现国区盘口区块（.sme-cn-book）');
        }
    }
    if (/makeObCheckbox\(\s*'国区盘口'/.test(src)) {
        problems.push('订单深度控制条仍有国区盘口开关（已挪到「盘口比价」页内）');
    }

    // --- ③ 订单簿：固定高度 + 内部滚动 ---
    const scrollCss = /\.sme-order-scroll\{([^}]*)\}/.exec(src);
    if (!scrollCss) {
        problems.push('缺少 .sme-order-scroll 滚动容器（订单簿仍会把面板撑到几千像素高）');
    } else {
        if (!/max-height:/.test(scrollCss[1])) {
            problems.push('订单簿滚动容器没有 max-height（页面仍被上百档撑开）');
        }
        if (!/overflow-y:auto/.test(scrollCss[1])) {
            problems.push('订单簿滚动容器没有 overflow-y:auto');
        }
    }
    const obSection = extractFunction(src, 'renderOrderSection');
    if (!obSection) {
        problems.push('找不到 renderOrderSection');
    } else if (!/sme-order-scroll/.test(obSection)) {
        problems.push('renderOrderSection 没有把表头与行放进滚动容器');
    }

    // --- ④ 合并页必须有页内开关（不必去设置页翻） ---
    const cnSec = extractFunction(src, 'renderCnOrderBookSection');
    if (!cnSec) {
        problems.push('找不到 renderCnOrderBookSection（国区盘口区块）');
    } else if (!/settings\.set\(\s*'cnOrderBook'/.test(cnSec)) {
        problems.push('国区盘口区块缺少页内开关（应能在页面上直接开/关）');
    }

    // --- ⑤ Tab 恒存在（不再按 CS2/DOTA2 条件挂载） ---
    const tabIdx = src.indexOf("id: 'sme-tab-compare'");
    if (tabIdx === -1) {
        problems.push('缺少「盘口比价」Tab（sme-tab-compare）');
    } else {
        const before = src.slice(Math.max(0, tabIdx - 260), tabIdx);
        if (/\?\s*h\('button'/.test(before) || /&&\s*\(/.test(before)) {
            problems.push('「盘口比价」Tab 又变成条件挂载（国区盘口对任意物品都该可见）');
        }
    }
    if (!/switchTab\('compare'\)/.test(src)) {
        problems.push('「盘口比价」Tab 没有接到 switchTab');
    }
    if (!/compare:\s*'盘口比价'/.test(src)) {
        problems.push('switchTab 的 aria-label 映射缺少 compare');
    }

    // --- ⑥ 旧入口必须清干净（不留半截接线） ---
    const leftovers = [
        ['renderRatioPane', '还残留旧的 renderRatioPane（已拆成 renderRatioSection）'],
        ['renderCnOrderBookBlock', '还残留旧的 renderCnOrderBookBlock（已改名 renderCnOrderBookSection）'],
        ["sme-tab-ratio", "还残留旧的 sme-tab-ratio Tab id"],
    ];
    for (const [token, msg] of leftovers) {
        if (src.includes(token)) problems.push(msg);
    }

    return problems;
}

// ============================================================
// §二 检查当前源码
// ============================================================

console.log('=== v2.6.0 盘口比价合并页静态守卫 ===');
const problems = detect(SRC);
if (problems.length) {
    problems.forEach((p) => console.log('FAIL ' + p));
} else {
    console.log('PASS 源码检查通过（合并页接线 / 订单深度瘦身 / 滚动容器 / 页内开关 / Tab 恒存在）');
}

// ============================================================
// §三 版本下限
// ============================================================

{
    const m = /^\/\/ @version\s+(\d+)\.(\d+)\.(\d+)/m.exec(SRC);
    const ver = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    const ge = (a, b) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] >= b[2])));
    if (!ge(ver, [2, 6, 0])) {
        console.log('FAIL 版本需 ≥ 2.6.0，当前 ' + ver.join('.'));
        problems.push('版本需 ≥ 2.6.0，当前 ' + ver.join('.'));
    } else {
        console.log('PASS 版本 ' + ver.join('.') + ' ≥ 2.6.0');
    }
}

// ============================================================
// §四 探测器自检（变异验证）
// ============================================================

console.log('=== 探测器自检（注入违规，要求必须报出来）===');

const MUTATIONS = [
    {
        name: '合并页不再渲染国区盘口',
        mutate: (s) => s.replace('renderCnOrderBookSection(cnCard, gen);', 'void 0;'),
        expect: /国区盘口/,
    },
    {
        name: '国区盘口被排到挂刀比价下面',
        mutate: (s) => s.replace(
            'renderCnOrderBookSection(cnCard, gen);',
            'renderRatioSection(cnCard, gen);\n        renderCnOrderBookSection(cnCard, gen);'
        ),
        expect: /顺序/,
    },
    {
        name: '国区盘口又被挂回订单深度页',
        mutate: (s) => s.replace(
            '        container.appendChild(listWrap);',
            '        container.appendChild(listWrap);\n        renderCnOrderBookSection(container, _cmpRenderGen);'
        ),
        expect: /订单深度/,
    },
    {
        name: '订单簿滚动容器去掉固定高度',
        mutate: (s) => s.replace('max-height:var(--sme-ob-scroll-h,420px);', ''),
        expect: /max-height|固定高度|撑/,
    },
    {
        name: '「盘口比价」Tab 退回条件挂载',
        mutate: (s) => s.replace(
            "h('button', { class: 'sme-tab', id: 'sme-tab-compare'",
            "? h('button', { class: 'sme-tab', id: 'sme-tab-compare'"
        ),
        expect: /条件挂载/,
    },
    {
        name: '国区盘口页内开关被摘掉',
        mutate: (s) => s.replace("settings.set('cnOrderBook', toggle.checked);", 'void 0;'),
        expect: /页内开关/,
    },
];

let mutationBad = 0;
for (const m of MUTATIONS) {
    const mutated = m.mutate(SRC);
    if (mutated === SRC) {
        console.log('FAIL 变异未生效（源码里找不到待替换的片段，守卫可能已失效）: ' + m.name);
        mutationBad++;
        continue;
    }
    const found = detect(mutated);
    const hit = found.some((p) => m.expect.test(p));
    if (!hit) {
        console.log('FAIL 探测器漏报: ' + m.name + '（注入后仍未报出: ' + (found.join('; ') || '无') + '）');
        mutationBad++;
    } else {
        console.log('PASS 变异被捕获: ' + m.name + ' → ' + found.find((p) => m.expect.test(p)));
    }
}

// ============================================================
// §五 收口
// ============================================================

console.log('---');
const failed = problems.length + mutationBad;
if (failed) {
    console.error('守卫失败：' + failed + ' 项');
    process.exit(1);
}
console.log('守卫全部通过');
