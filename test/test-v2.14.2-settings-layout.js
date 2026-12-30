'use strict';
/**
 * v2.14.2 设置浮窗布局守卫 —— 右侧控件不许被长描述挤成两行/竖排
 *
 * 背景（2026-11-26 用户实测截图）：右下角齿轮打开的「市场增强设置」浮窗里
 *   · 说明标牌「底部浮窗（右下角按钮）」被挤成两行；
 *   · 「打开」按钮被压成竖排两个字（按钮高度 37px）；
 *   · 右侧「挂单」把手盖在浮窗右边。
 * 根因：浮窗只有 300px，行布局没有给信息列 min-width:0、控件列没有 flex 保护，
 *   按钮/标牌没有 nowrap，于是 flex 收缩把控件挤变形。
 * 修复：信息列 min-width:0、控件列 flex:0 0 auto、按钮/标牌 nowrap、
 *   浮窗 340px + border-box + z-index 抬到面板层之上。
 *
 * 零外部依赖，直接 `node test/test-v2.14.2-settings-layout.js`。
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

/** 取某条 CSS 规则原文（从 `选择器{` 到配对的第一个 `}`，规则体无嵌套） */
function rule(src, selector) {
    const i = src.indexOf(selector + '{');
    if (i === -1) return '';
    const end = src.indexOf('}', i);
    return end === -1 ? '' : src.slice(i, end + 1);
}

/** 返回违规清单（空 = 通过） */
function problems(src) {
    const out = [];

    const row = rule(src, '.sme-setting-row');
    if (!/gap:12px/.test(row)) out.push('.sme-setting-row 必须 gap:12px（文案与控件之间留白，防贴死）');

    const info = rule(src, '.sme-setting-info');
    if (!/min-width:0/.test(info)) out.push('.sme-setting-info 缺 min-width:0 → 长描述会把右侧控件挤扁');

    const btn = rule(src, '.sme-btn');
    if (!/white-space:nowrap/.test(btn)) out.push('.sme-btn 缺 white-space:nowrap → 「打开」会被压成竖排两字');
    if (!/flex-shrink:0/.test(btn)) out.push('.sme-btn 缺 flex-shrink:0 → 按钮会被 flex 收缩');

    const inline = rule(src, '.sme-setting-inline');
    if (!/flex:0 0 auto/.test(inline)) out.push('.sme-setting-inline 必须 flex:0 0 auto（开关+按钮整体不被压）');
    if (!/white-space:nowrap/.test(inline)) out.push('.sme-setting-inline 缺 white-space:nowrap');

    const badge = rule(src, '.sme-setting-badge');
    if (!badge) out.push('.sme-setting-badge 规则缺失（说明性控件需要不换行的窄标牌）');
    else if (!/white-space:nowrap/.test(badge)) out.push('.sme-setting-badge 缺 white-space:nowrap → 标牌会断成两行');

    const pop = rule(src, '.sme-fab-popup');
    if (!/width:min\(340px/.test(pop)) out.push('.sme-fab-popup 宽度不足（应 min(340px, calc(100vw - 32px))）');
    if (!/box-sizing:border-box/.test(pop)) out.push('.sme-fab-popup 缺 box-sizing:border-box → 340 + padding 会变 374');
    if (!/z-index:calc\(var\(--sme-z-panel\) \+ 10\)/.test(pop)) out.push('.sme-fab-popup z-index 必须高于面板层，否则右侧「挂单」把手会盖住浮窗');
    if (!/max-height:calc\(100vh - 132px\)/.test(pop)) out.push('.sme-fab-popup 缺 max-height，矮窗口会溢出屏幕');

    if (!/class: 'sme-setting-badge', text: '仅浮窗'/.test(src)) out.push('listingPanelModeControl 必须返回 nowrap 标牌（不得再用长句 desc 当控件）');

    return out;
}

check('布局规则齐全（零违规）', () => {
    const p = problems(SRC);
    assert(p.length === 0, '\n  - ' + p.join('\n  - '));
});

// ---------------------------------------------------------------- 变异自检（守卫不许恒绿）

check('变异1：去掉按钮 nowrap → 守卫必须翻红', () => {
    const mutated = SRC.replace(/(\.sme-btn\{[^\n]*?)white-space:nowrap;/g, '$1');
    assert(mutated !== SRC, '变异未命中 .sme-btn 的 nowrap');
    assert(problems(mutated).some(x => x.includes('white-space:nowrap')), '守卫未发现按钮 nowrap 被移除');
});

check('变异2：把浮窗宽度退回 300px → 守卫必须翻红', () => {
    const mutated = SRC.replace('width:min(340px,calc(100vw - 32px))', 'width:300px');
    assert(mutated !== SRC, '变异未命中浮窗宽度');
    assert(problems(mutated).some(x => x.includes('宽度不足')), '守卫未发现浮窗宽度退回');
});

check('变异3：把信息列 min-width:0 去掉 → 守卫必须翻红', () => {
    const mutated = SRC.replace('.sme-setting-info{display:flex;flex-direction:column;gap:3px;flex:1 1 auto;min-width:0}',
        '.sme-setting-info{display:flex;flex-direction:column;gap:3px;flex:1 1 auto}');
    assert(mutated !== SRC, '变异未命中 .sme-setting-info');
    assert(problems(mutated).some(x => x.includes('min-width:0')), '守卫未发现 min-width:0 被移除');
});

console.log('');
if (failures) {
    console.error('v2.14.2 设置浮窗布局守卫：失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('v2.14.2 设置浮窗布局守卫：全部通过');
