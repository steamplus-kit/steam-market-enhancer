// v2.18.2 游戏投入明细分页：平台桶上千条目全量渲染卡死 → 默认每页 50 行 + 翻页。
// GI-PURE 层 giPaginate 纯函数 + 面板接线（分页切片 / 翻页按钮 / 状态字段）守卫。
'use strict';
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = process.env.SME_SCRIPT_PATH || path.join(ROOT, 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

const plain = (v) => JSON.parse(JSON.stringify(v));

// 抽 GI-PURE 纯计算层（与 test-v2.17.0 / test-v2.18.0 同款切片）
const a = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层开始（GI-PURE） =====');
const b = SRC.indexOf('// ===== v2.16.0 游戏投入纯计算层结束（GI-PURE） =====', a);
assert.ok(a > 0 && b > a, 'GI-PURE 切片边界应存在');
const GI = SRC.slice(a, b);
const sb = { console, Math, JSON, Date, Number, String, Array, Object, Map, Set, RegExp, Error, isNaN, parseInt, parseFloat, encodeURIComponent, Infinity };
const API = vm.runInContext(`(function(){'use strict';${GI};return {giPaginate,GI_PAGE_SIZE};})()`, vm.createContext(sb));

const mkItems = (n) => Array.from({ length: n }, (_, i) => ({ name: 'item-' + i, totalCents: n - i }));

test('giPaginate：默认每页 50 行，page1 切前 50', () => {
    assert.equal(API.GI_PAGE_SIZE, 50);
    const items = mkItems(120);
    const pg = API.giPaginate(plain(items), 1);
    assert.equal(pg.rows.length, 50);
    assert.equal(pg.rows[0].name, 'item-0', '首页应从总额最高开始');
    assert.equal(pg.rows[49].name, 'item-49');
    assert.equal(pg.page, 1);
    assert.equal(pg.pageCount, 3);
    assert.equal(pg.total, 120);
    assert.equal(pg.pageSize, 50);
});

test('giPaginate：中间页/末页/越界收敛', () => {
    const items = mkItems(120);
    const p2 = API.giPaginate(plain(items), 2);
    assert.equal(p2.rows.length, 50);
    assert.equal(p2.rows[0].name, 'item-50');
    const p3 = API.giPaginate(plain(items), 3);
    assert.equal(p3.rows.length, 20, '末页只含余量');
    assert.equal(p3.rows[0].name, 'item-100');
    // 越界自动收敛：超出末页 → 末页；0/负/NaN → 第 1 页
    assert.equal(API.giPaginate(plain(items), 99).page, 3);
    assert.equal(API.giPaginate(plain(items), 0).page, 1);
    assert.equal(API.giPaginate(plain(items), -2).page, 1);
    assert.equal(API.giPaginate(plain(items), 'abc').page, 1);
    // 末页翻「下一页」由渲染 disabled 保证，纯函数兜底收敛到末页（不越界）
    const over = API.giPaginate(plain(items), 4);
    assert.equal(over.page, 3);
    assert.equal(over.rows.length, 20);
    assert.equal(over.rows[0].name, 'item-100');
});

test('giPaginate：空/不足一页', () => {
    assert.equal(API.giPaginate([], 1).rows.length, 0);
    assert.equal(API.giPaginate([], 1).pageCount, 1, '空也应为 1 页（不产生 0 页）');
    const few = API.giPaginate(plain(mkItems(7)), 1);
    assert.equal(few.rows.length, 7);
    assert.equal(few.pageCount, 1);
});

test('接线：明细渲染走 giPaginate 切片 + 翻页按钮 + 状态字段', () => {
    assert.ok(SRC.includes('const pg = giPaginate(g.items, mhUi.giPage[g.game], GI_PAGE_SIZE)'), '明细行应渲染 pg.rows 切片');
    assert.ok(!/const detailRows = g\.items\.map/.test(SRC), '不得残留 g.items 全量渲染');
    assert.ok(/data-gipage="\$\{p\}"/.test(SRC) && /pageBtn\(pg\.page - 1/.test(SRC) && /pageBtn\(pg\.page \+ 1/.test(SRC), '上一页/下一页按钮应在位');
    assert.ok(SRC.includes('data-gipagegame="${escapeHtml(g.game)}"'), '翻页按钮应携带游戏标识');
    assert.ok(/pageBtn = \(p, label, disabled\) => `<button class="sme-mh-chip sme-gi-pagebtn" data-gipage="\$\{p\}" data-gipagegame="\$\{escapeHtml\(g\.game\)\}"\$\{disabled \? ' disabled' : ''\}/.test(SRC), 'pageBtn helper 应统一处理 disabled 与游戏标识');
    assert.ok(/pageBtn\(pg\.page - 1, '‹ 上一页', pg\.page <= 1\)/.test(SRC), '首页上一页应传禁用');
    assert.ok(/pageBtn\(pg\.page \+ 1, '下一页 ›', pg\.page >= pg\.pageCount\)/.test(SRC), '末页下一页应传禁用');
    assert.ok(SRC.includes('giPage: {},'), 'mhUi 应有 giPage 状态');
    assert.ok(!SRC.includes(`单品明细（\${g.itemCount} 种`), '旧的全量计数标题应替换');
    assert.ok(SRC.includes('共 ${pg.total} 种'), '标题应显示分页总数');
});

test('接线：翻页点击分支先于行展开分支（避免 data-gipagegame 行内点击误触发展开）', () => {
    const handler = SRC.slice(SRC.indexOf('const onClick = (e) => {', SRC.indexOf('gameinv')));
    const pageIdx = handler.indexOf("button[data-gipage]");
    const rowIdx = handler.indexOf("tr.sme-gi-row");
    assert.ok(pageIdx > 0 && rowIdx > pageIdx, 'gipage 分支应在 gi-row 分支之前');
    assert.ok(handler.includes('mhUi.giPage[pageBtn.dataset.gipagegame]'), '点击应写入页码状态');
    assert.ok(handler.includes("pageBtn.dataset.gipagegame"), '应读取游戏标识');
});

test('接线：pager 仅多页时渲染', () => {
    assert.ok(/const pager = pg\.pageCount > 1 \?/.test(SRC), '单页明细不应出现翻页条');
});
