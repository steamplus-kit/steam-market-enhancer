'use strict';
/**
 * v3.0.0 守卫 —— 挂单管理浮窗已整体移除 + 上游原件已归档
 *
 * 背景（2026-11-28）：
 *   steam-market-enhancer 在 v2.14.0 ~ v2.15.0 内联了 shared/listing-manager.{lib,ui}.js，
 *   做出「挂单管理」独立浮窗（借鉴自 Steam Market Listings Group 的能力面）。
 *   原作者要求**单独维护** —— 继续内联副本等于替原作者维护分叉，双方都会漂移。
 *   v3.0.0 起该浮窗整体移除，能力交还给原作者脚本。
 *
 * 这个守卫钉死两件事：
 *   ① 主脚本里**不许**再出现挂单管理的模块代码 / 入口 / 设置项；
 *   ② 上游原件**必须**在仓内归档（vendor/steam-market-listings-group/），
 *      且 @updateURL 指向 ScriptCat —— 否则「移除」就变成了「功能凭空消失」。
 *
 * 运行：node test/test-v3.0.0-lm-handoff.js
 * 零外部依赖。
 */

const fs = require('fs');
const path = require('path');
const { stripCode } = require('../shared/test/_strip-code.js');

const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');
// 去掉注释与字符串字面量后的「纯代码」视图 ——
// 说明备注（注释）里提到 listingManager 是**预期的**，要判的是「代码还在不在」。
const CODE = stripCode(SRC);
// 上游原件归档在仓内 vendor/steam-market-listings-group/
const VENDOR_DIR = path.join(ROOT, 'vendor', 'steam-market-listings-group');
const VENDOR = path.join(VENDOR_DIR, 'steam-market-listings-group.user.js');

let failures = 0;
function check(name, fn) {
    try { fn(); console.log('PASS  ' + name); }
    catch (e) { failures++; console.log('FAIL  ' + name + ' —— ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || '断言失败'); }

// ============================================================
// ① 主脚本里不许再有挂单管理的痕迹
// ============================================================

check('主脚本不含挂单管理模块代码（INLINE 块 + 全局句柄）', () => {
    assert(!/INLINE-BEGIN: shared\/listing-manager\./.test(SRC), 'listing-manager 的 INLINE 块还在');
    assert(!/INLINE-END: shared\/listing-manager\./.test(SRC), 'listing-manager 的 INLINE 块还在');
    assert(!/__SME_LM_CORE__/.test(CODE), '__SME_LM_CORE__ 全局句柄还在');
    assert(!/__SME_LM_CREATE__/.test(CODE), '__SME_LM_CREATE__ 全局句柄还在');
    assert(!/\bsmeLm[A-Z]/.test(CODE), 'smeLm* 接线函数还在');
    assert(!/\bsme-lm-/.test(CODE), 'sme-lm-* 浮窗样式/类名还在');
});

check('主脚本不含挂单管理入口与设置项', () => {
    assert(!/initListingManager/.test(CODE), 'initListingManager 还在');
    assert(!/openListingManager/.test(CODE), 'openListingManager 还在');
    assert(!/cleanupListingManager/.test(CODE), 'cleanupListingManager 还在');
    assert(!/sme-ml-open-manager/.test(CODE), '「挂单管理」工具条按钮还在');
    assert(!/listingManager/.test(CODE), 'listingManager* 设置项还在');
    assert(!/fetchInventoryAssetIds/.test(CODE), '只为挂单管理引入的库存快照接口还在');
    // 设置面板里的两处「挂单管理浮窗」文案（属于界面文案，要连注释一起查）
    assert(!/挂单管理浮窗/.test(SRC.replace(/^\s*\/\/.*$/gm, '')), '设置项「挂单管理浮窗」文案还在');
});

check('主脚本仍保留自有挂单能力（不能连坐删掉）', () => {
    // 这些是本脚本自己的能力，与上游浮窗无关，必须留着
    assert(/marketBatchButtons/.test(SRC), '「批量操作按钮」设置项被误删');
    assert(/marketAutoDelist/.test(SRC), '「跨页自动下架」设置项被误删');
    assert(/marketCancelBuyOrders/.test(SRC), '「批量取消求购单」设置项被误删');
    assert(/onRemoveSelectedMyListings/.test(SRC), '「批量下架」实现被误删');
    assert(/onRelistOverpricedMyListings/.test(SRC), '「超价重挂」实现被误删');
    assert(/onAutoDelistAllPages/.test(SRC), '「跨页下架」实现被误删');
    assert(/onCancelMyBuyOrders/.test(SRC), '「取消求购单」实现被误删');
    assert(/sme-ml-relist-overpriced/.test(SRC), '「超价重挂」按钮被误删');
});

check('主脚本保留了「移交给原作者」的说明备注', () => {
    assert(/原作者要求单独维护/.test(SRC), '缺少「原作者要求单独维护」的说明备注');
    assert(/Steam Market Listings Group/.test(SRC), '说明备注里没点名上游脚本');
});

check('版本两处一致且 ≥ 3.0.0', () => {
    const m = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(SRC);
    const v = /const VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(SRC);
    assert(m, '@version 缺失');
    assert(v, 'const VERSION 缺失');
    assert(m.slice(1).join('.') === v.slice(1).join('.'), '@version 与 const VERSION 不一致');
    const [maj, min, pat] = m.slice(1).map(Number);
    assert(maj > 3 || (maj === 3 && (min > 0 || (min === 0 && pat >= 0))), '@version 应 ≥ 3.0.0');
});

// ============================================================
// ② 上游原件必须在仓内归档（否则「移除」= 功能消失）
// ============================================================

check('上游原件已归档在 vendor/steam-market-listings-group/', () => {
    assert(fs.existsSync(VENDOR), '归档目录不存在：' + VENDOR);
    assert(fs.existsSync(VENDOR), '归档脚本不存在：' + VENDOR);
    const src = fs.readFileSync(VENDOR, 'utf8');
    assert(/@name\s+Steam Market Listings Group/.test(src), '归档脚本 @name 不对');
    assert(/@author\s+RayRoad/.test(src), '归档脚本 @author 不是原作者 RayRoad');
    assert(/@license\s+MIT/.test(src), '归档脚本 @license 丢失');
});

check('归档脚本保留上游 @updateURL（油猴能自动跟版）', () => {
    const src = fs.readFileSync(VENDOR, 'utf8');
    // 2026-12 上游把更新源钉到 Greasyfork 590179（原 ScriptCat 9307 已弃用）
    assert(/@updateURL\s+https:\/\/update\.greasyfork\.org\/scripts\/590179\//.test(src), '@updateURL 未指向上游 Greasyfork 590179');
    assert(/@downloadURL\s+https:\/\/update\.greasyfork\.org\/scripts\/590179\//.test(src), '@downloadURL 未指向上游 Greasyfork 590179');
});

check('归档目录有 README 说明维护边界', () => {
    const readme = path.join(VENDOR_DIR, 'README.md');
    assert(fs.existsSync(readme), '归档目录缺少 README.md');
    const txt = fs.readFileSync(readme, 'utf8');
    assert(/RayRoad/.test(txt), 'README 没写明原作者');
    assert(/单独维护/.test(txt), 'README 没写明「单独维护」的边界');
});

check('仓内不再有 shared/listing-manager.* 残留', () => {
    assert(!fs.existsSync(path.join(ROOT, 'shared', 'listing-manager.lib.js')), 'shared/listing-manager.lib.js 还在');
    assert(!fs.existsSync(path.join(ROOT, 'shared', 'listing-manager.ui.js')), 'shared/listing-manager.ui.js 还在');
    assert(!fs.existsSync(path.join(ROOT, 'test', 'test-v2.14.0-listing-manager.js')), 'v2.14.0 挂单管理守卫还在');
    assert(!fs.existsSync(path.join(ROOT, 'test', 'test-v2.15.0-listing-manager-pro.js')), 'v2.15.0 挂单管理守卫还在');
});

check('内联同步登记表不再登记 listing-manager', () => {
    const sync = fs.readFileSync(path.join(ROOT, 'scripts', 'sync-inline-libs.js'), 'utf8');
    assert(!/listing-manager\.lib\.js/.test(sync), 'sync-inline-libs.js 还登记着 listing-manager.lib.js');
    assert(!/listing-manager\.ui\.js/.test(sync), 'sync-inline-libs.js 还登记着 listing-manager.ui.js');
    const test = fs.readFileSync(path.join(ROOT, 'shared', 'test', 'inline-sync.test.js'), 'utf8');
    assert(!/listing-manager\.lib\.js/.test(test), 'inline-sync.test.js 还登记着 listing-manager.lib.js');
    assert(!/listing-manager\.ui\.js/.test(test), 'inline-sync.test.js 还登记着 listing-manager.ui.js');
});

// ============================================================
// 变异自检（守卫不许恒绿）
// ============================================================

check('变异1：把 __SME_LM_CREATE__ 塞回主脚本 → 守卫必须翻红', () => {
    const mutated = SRC.replace('    // ==================== 库存页 ====================',
        '    window.__SME_LM_CREATE__ = function () { return { mount() {}, open() {}, destroy() {} }; };\n    // ==================== 库存页 ====================');
    assert(mutated !== SRC, '变异未命中（库存页锚点没找到）');
    assert(/__SME_LM_CREATE__/.test(stripCode(mutated)), '变异后仍找不到 __SME_LM_CREATE__');
    assert(!/__SME_LM_CREATE__/.test(CODE), '原样本本就不该有 __SME_LM_CREATE__');
});

check('变异2：把 listingManager 设置项塞回主脚本 → 守卫必须翻红', () => {
    const mutated = SRC.replace("            marketSorting: true,",
        "            listingManager: true,\n            marketSorting: true,");
    assert(mutated !== SRC, '变异未命中（marketSorting 锚点没找到）');
    assert(/listingManager/.test(stripCode(mutated)), '变异后仍找不到 listingManager');
    assert(!/listingManager/.test(CODE), '原样本本就不该有 listingManager');
});

check('变异3：删掉归档脚本的 @updateURL → 守卫必须翻红', () => {
    const src = fs.readFileSync(VENDOR, 'utf8');
    const mutated = src.replace(/^\/\/ @updateURL.*\n/m, '');
    assert(mutated !== src, '变异未命中（@updateURL 行没找到）');
    assert(!/@updateURL\s+https:\/\/update\.greasyfork\.org\/scripts\/590179\//.test(mutated), '变异后 @updateURL 仍在');
    assert(/@updateURL\s+https:\/\/update\.greasyfork\.org\/scripts\/590179\//.test(src), '原样本本就该有 @updateURL');
});

console.log('');
if (failures) {
    console.error('v3.0.0 挂单管理移交守卫：失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('v3.0.0 挂单管理移交守卫：全部通过');
