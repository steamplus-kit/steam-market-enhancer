'use strict';
/**
 * v2.2.5 右下角浮窗 / 市场顺序静态守卫
 * ===========================================================================
 *  运行：node steam-market-enhancer/test/test-v2.2.5-static.js
 *  零外部依赖；已登记进 steam-market-enhancer/test/run-all.js 的 GUARD_FILES。
 *
 *  守的是这次修的三件事不回退：
 *   ① **常驻汇率徽标必须真的能显示在右下角**：徽标样式原先只在汇率面板里注入，
 *      面板没打开时徽标是个没有定位/背景的裸 div；且重复节点分支直接 return null，
 *      拖拽保存的旧坐标不夹回视口 → 用户看到的就是「右下角没有徽标」。
 *   ② **右下角三层浮层不得互相遮挡**：徽标（最底）→ 市场顺序浮窗上移 → 交易分析按钮再上移。
 *   ③ **本人没有在售物品时不渲染市场顺序浮窗**：不再摆一条
 *      「未在此物品发现您的上架物品 / 共 1 件在售」的错误提示。
 *
 *  ★ 探测器自检（变异验证）：下面 §二 往源码副本里注入多类违规，
 *    要求检查器必须报红；报不出来就说明守卫退化成了假探测器。
 *
 *  退出码：0 = 通过；1 = 有问题（含探测器漏报）。
 * ===========================================================================
 */

const fs = require('fs');
const path = require('path');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

/** 按 4 空格缩进的函数边界切出一段源码（本文件要检查的函数都是同步且不嵌套） */
function sliceFn(src, name) {
    const start = src.indexOf('function ' + name + '(');
    if (start < 0) return '';
    const next = src.indexOf('\n    function ', start + 1);
    return src.slice(start, next < 0 ? src.length : next);
}

/** 返回问题列表；空数组 = 通过 */
function checkSource(src) {
    const problems = [];

    // ① 徽标自足：样式 / 挂载 / 视口夹取
    const badge = sliceFn(src, 'fxqEnsureBadge');
    if (!badge) {
        problems.push('找不到 fxqEnsureBadge');
    } else {
        if (!/fxqEnsureStyle\s*\(\s*\)/.test(badge)) {
            problems.push('fxqEnsureBadge 没有自行注入样式（面板未打开时徽标无样式）');
        }
        if (!/document\.body/.test(badge)) {
            problems.push('fxqEnsureBadge 没有检查/挂载到 document.body');
        }
        if (!/Math\.min\(\s*window\.innerWidth/.test(badge)) {
            problems.push('保存的拖拽坐标没有夹回视口（窗口变小后徽标会跑到屏幕外）');
        }
    }

    // ② 徽标层级必须高于右下角浮层（市场顺序浮窗 / 汇率按钮都是 9000~9500）
    const badgeCss = /\.sme-fxq-badge\s*\{[^}]*z-index\s*:\s*(\d+)/.exec(src);
    if (!badgeCss) {
        problems.push('缺少 .sme-fxq-badge 的 z-index');
    } else if (Number(badgeCss[1]) <= 9000) {
        problems.push('徽标 z-index=' + badgeCss[1] + '，未高于右下角浮层（必须 >9000）');
    }

    // ③ 市场顺序浮窗必须给徽标让出底部
    const mrCss = /\.sme-mr-panel\s*\{[^}]*bottom\s*:\s*(\d+)px/.exec(src);
    if (!mrCss) {
        problems.push('缺少 .sme-mr-panel 的 bottom');
    } else if (Number(mrCss[1]) < 48) {
        problems.push('.sme-mr-panel bottom=' + mrCss[1] + 'px，会压住右下角常驻徽标（应 ≥48px）');
    }

    // ④ 交易分析按钮必须同时处理「浮窗可见/隐藏」并抬高，避免和徽标重叠
    const fab = sliceFn(src, 'positionAnalysisFab');
    if (!fab) {
        problems.push('找不到 positionAnalysisFab');
    } else {
        if (!/rankShown/.test(fab)) problems.push('positionAnalysisFab 没有判断浮窗是否可见');
        if (!/bottom\s*=\s*'64px'/.test(fab)) problems.push('positionAnalysisFab 没有把按钮抬到徽标上方（bottom=64px）');
    }
    // 设置圆按钮（.sme-fab）同样不能在底部压住徽标
    const fabCss = /\.sme-fab\s*\{[^}]*bottom\s*:\s*(\d+)px/.exec(src);
    if (!fabCss) {
        problems.push('缺少 .sme-fab 的 bottom');
    } else if (Number(fabCss[1]) < 48) {
        problems.push('.sme-fab bottom=' + fabCss[1] + 'px，会压住右下角常驻徽标（应 ≥48px）');
    }

    // ⑤ 无本人挂单时不再渲染市场顺序浮窗
    //    只认「活代码」里的字符串：注释里解释这条修复本身不算违规。
    const hasOldNote = src.split('\n').some((line) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return false;
        return line.includes('未在此物品发现您的上架物品');
    });
    if (hasOldNote) {
        problems.push('仍会渲染「未在此物品发现您的上架物品」提示');
    }
    const mr = sliceFn(src, 'mrRenderPanel');
    if (!mr) {
        problems.push('找不到 mrRenderPanel');
    } else {
        if (!/mrState\.phase === 'none'/.test(mr)) {
            problems.push('mrRenderPanel 没有在 phase=none 时隐藏浮窗');
        }
        if (!/display\s*=\s*'none'/.test(mr)) {
            problems.push('mrRenderPanel 没有隐藏浮窗的 display=none');
        }
    }

    // ⑥ 升级后要一次性把徽标恢复为开启（旧开关只靠高亮，容易误关后以为坏掉）
    if (!/sme_fxqBadgeV225/.test(src)) {
        problems.push('缺少「升级后一次性恢复常驻徽标开启」的迁移');
    }

    return problems;
}

// ============================================================
// §一 真实源码必须干净
// ============================================================
console.log('=== v2.2.5 右下角浮窗 / 市场顺序静态守卫 ===');
const realProblems = checkSource(SRC);
if (realProblems.length) {
    console.error('真实源码存在问题：');
    realProblems.forEach((p) => console.error('  ✗ ' + p));
    process.exit(1);
}
console.log('PASS  源码检查（徽标自足 / 层级 / 浮窗让位 / 无在售隐藏）');

// ============================================================
// §二 探测器自检（变异验证）
// ============================================================
const mutations = [
    {
        name: '去掉徽标样式注入',
        apply: (s) => s.replace(/(function fxqEnsureBadge\(\) \{[\s\S]*?)fxqEnsureStyle\(\);/, '$1'),
        expect: /样式/,
    },
    {
        name: '把徽标 z-index 降到浮层之下',
        apply: (s) => s.replace(/(\.sme-fxq-badge\s*\{[^}]*z-index\s*:\s*)9600/, '$18000'),
        expect: /z-index/,
    },
    {
        name: '恢复「未在此物品发现您的上架物品」提示',
        apply: (s) => s.replace(
            "        // phase === 'ok'（此时 hasMine 必为真，其余分支已在函数开头隐藏浮窗）",
            "        if (mrState.phase === 'none') { body.appendChild(h('div', { text: '未在此物品发现您的上架物品' })); return; }\n        // phase === 'ok'"
        ),
        expect: /未在此物品发现您的上架物品/,
    },
    {
        name: '让市场顺序浮窗压回右下角',
        apply: (s) => s.replace(/(\.sme-mr-panel\s*\{[^}]*bottom\s*:\s*)56px/, '$116px'),
        expect: /bottom/,
    },
    {
        name: '让设置圆按钮压回右下角',
        apply: (s) => s.replace(/(\.sme-fab\s*\{[^}]*bottom\s*:\s*)64px/, '$124px'),
        expect: /bottom/,
    },
    {
        name: '删掉徽标一次性恢复开启的迁移',
        apply: (s) => s.replace(/sme_fxqBadgeV225/g, 'sme_fxqBadgeXXX'),
        expect: /恢复常驻徽标开启/,
    },
];

let mutantFailures = 0;
for (const m of mutations) {
    const mutated = m.apply(SRC);
    if (mutated === SRC) {
        mutantFailures++;
        console.error('  ✗ 变异「' + m.name + '」没有生效（注入点已改名？）');
        continue;
    }
    const problems = checkSource(mutated);
    const hit = problems.some((p) => m.expect.test(p));
    if (hit) {
        console.log('PASS  变异验证：' + m.name + ' → 守卫报红');
    } else {
        mutantFailures++;
        console.error('  ✗ 变异验证失败：' + m.name + ' 注入后守卫没有报红（探测器漏报）');
    }
}

if (mutantFailures) {
    console.error('探测器自检失败 ' + mutantFailures + ' 项');
    process.exit(1);
}
console.log('探测器自检通过（' + mutations.length + ' 类变异全部报红）');
