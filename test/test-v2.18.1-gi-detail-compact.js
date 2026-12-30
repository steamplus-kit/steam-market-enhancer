/**
 * v2.18.1 游戏投入——展开明细表紧凑布局 守卫测试
 *
 * 零外部依赖：`node test/test-v2.18.1-gi-detail-compact.js`
 * 静态守卫钉住三条 CSS 修复 + 名字列 span 接线；变异验证见本文件底部说明。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = process.env.SME_SCRIPT_PATH || path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

test('明细表不再 width:100% 拉满（width:auto 自适应内容）', () => {
    assert.ok(/\.sme-gi-detail table\{width:auto;min-width:460px;/.test(SRC), '明细表应 width:auto');
    assert.ok(!/\.sme-gi-detail table\{width:100%/.test(SRC), '旧 width:100% 应已移除');
});

test('padding:0 !important 限定外层 colspan 单元格（> td）', () => {
    // 后代选择器会把明细内层表所有 td 的 padding 一并清零 → 数字列相贴的根因
    assert.ok(/\.sme-gi-detail-row > td\{padding:0 !important;/.test(SRC), '应为直接子代选择器 > td');
    assert.ok(!/\.sme-gi-detail-row td\{padding/.test(SRC), '旧后代选择器应已移除');
    assert.ok(/\.sme-gi-detail td\{padding:4px 8px;/.test(SRC), '内层 td 自身 padding 规则应保留');
});

test('数字列 width:1% 已移除（约束宽度下 nowrap 内容溢出侵入相邻列）', () => {
    assert.ok(!/\.sme-gi-detail [^{]*\{[^}]*width:1%/.test(SRC), 'width:1% 规则应已移除');
    assert.ok(/\.sme-gi-detail th:not\(:first-child\),\.sme-gi-detail td:not\(:first-child\)\{white-space:nowrap;padding-left:14px/.test(SRC), '数字列 nowrap+14px 间距规则应在位');
});

test('物品名省略号截断接线（sme-gi-dname span + max-width）', () => {
    assert.ok(/<span class="sme-gi-dname">\$\{escapeHtml\(it\.name\)\}<\/span>/.test(SRC), '明细物品名应包 span');
    assert.ok(/\.sme-gi-dname\{display:inline-block;max-width:340px;overflow:hidden;text-overflow:ellipsis;/.test(SRC), 'span 应有 max-width+ellipsis');
});

test('版本两处一致且 >= 2.18.1', () => {
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    assert.ok(mv && cv, '应能取到 @version 与 const VERSION');
    assert.equal(mv[1], cv[1], '@version 与 const VERSION 必须一致');
    const parts = cv[1].split('.').map(Number);
    assert.ok(parts[0] > 2 || (parts[0] === 2 && (parts[1] > 18 || (parts[1] === 18 && parts[2] >= 1))), '版本应 >= 2.18.1');
});
