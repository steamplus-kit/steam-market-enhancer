/**
 * v2.17.1 游戏投入表紧凑布局 —— 离线守卫测试
 *
 * 零外部依赖：`node test/test-v2.17.1-gi-table-compact.js`
 * 布局结论由无头 Edge 量测钉死（1025px 容器：无横向滚动 / 单价-总价列间距 0 /
 * 明细表末列前空隙 0），本文件钉接线不回退：
 *  - 买/卖/内购「笔数+金额」合并为复合列（13→10 列），旧六列表头必须消失
 *  - .sme-gi-table 必须 table-layout:fixed（Chrome 自动布局对 nowrap 文本列
 *    按 max-content 计 min-content，实测压不缩；fixed 是杜绝横向滚动的唯一机制）
 *  - colgroup 定宽列与明细表 1% 收紧规则在位
 * 变异验证：SME_SCRIPT_PATH 指向临时副本，拆掉修复确认翻红。
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = process.env.SME_SCRIPT_PATH || path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

test('接线：复合列（金额 + 笔数/件数）替换旧六列', () => {
    assert.ok(/class="sme-num sme-gi-amount"/.test(SRC), '行单元格应有 sme-gi-amount');
    assert.ok(SRC.includes("'<span class=\"sme-mh-sub\">' + g.buyCount + ' 笔</span>'"), '买入列应带笔数子行');
    assert.ok(SRC.includes("'<span class=\"sme-mh-sub\">' + g.ingameCount + ' 件</span>'"), '内购列应带件数子行');
    // 只检查游戏投入表自身的表头（排行页 ranktable 合法保留「买入金额」等表头）
    const a = SRC.indexOf('sme-mh-ranktable sme-gi-table');
    const b = SRC.indexOf('</thead>', a);
    assert.ok(a !== -1 && b !== -1, '应能定位 gi 表头切片');
    const giHead = SRC.slice(a, b);
    for (const gone of ['买入笔数', '买入金额', '卖出笔数', '卖出金额', '内购件数', '内购金额']) {
        assert.ok(!giHead.includes(gone), 'gi 表头不应残留「' + gone + '」');
    }
    assert.ok(/<th[^>]*title="金额（上）· 笔数（下）"/.test(SRC), '复合列表头应有提示');
});

test('接线：fixed 布局 + colgroup 定宽（杜绝横向滚动条）', () => {
    assert.ok(/\.sme-gi-table\{table-layout:fixed\}/.test(SRC), '必须 table-layout:fixed');
    assert.ok(/\.sme-gi-table td\{overflow:hidden\}/.test(SRC), 'fixed 布局 td 须 overflow:hidden 防串列');
    for (const c of ['gi-c-rank', 'gi-c-bar', 'gi-c-amt', 'gi-c-sum', 'gi-c-net', 'gi-c-item']) {
        assert.ok(new RegExp('<col class="' + c + '"').test(SRC), 'colgroup 应含 ' + c);
        assert.ok(new RegExp('\\.sme-gi-table col\\.' + c + '\\{width:\\d+px\\}').test(SRC), 'CSS 应定义 ' + c + ' 宽度');
    }
    assert.ok(/<col>/.test(SRC), '游戏列应为无宽 col（吃剩余空间）');
});

test('接线：明细表收紧 + 展开行跨度同步 10 列', () => {
    assert.ok(SRC.includes('colspan="10"'), '明细行 colspan 应为 10');
    assert.ok(!SRC.includes('colspan="13"'), '不得残留 colspan="13"');
    // v2.18.1 起数字列改 width:auto 自适应（1% 在约束宽度下让 nowrap 内容溢出侵入相邻列），移除规则
    assert.ok(!/\.sme-gi-detail [^{]*\{[^}]*width:1%/.test(SRC), 'width:1% 收紧规则应已移除（v2.18.1）');
});

test('版本：两处一致且 >= 2.17.1', () => {
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    assert.ok(mv && cv, '应能取到 @version 与 const VERSION');
    assert.equal(mv[1], cv[1], '@version 与 const VERSION 必须一致');
    const [maj, min, pat] = cv[1].split('.').map(Number);
    assert.ok(maj > 2 || min > 17 || (min === 17 && pat >= 1), '版本应 >= 2.17.1');
});
