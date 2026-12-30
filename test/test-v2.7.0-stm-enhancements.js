'use strict';
/**
 * v2.7.0 STM 借鉴增强 —— 纯计算层回归测试
 *
 * 覆盖从主脚本「// ===== v2.7.0 纯计算层开始/结束」标记切出的纯函数：
 *   ① smeGlobalWindowDecision —— 全局限流窗口判定（增强1）
 *   ② smeBookkeepDecision     —— 请求是否计入全局记账（增强1，防双重记账）
 *   ③ smeBuildHandshakeCaps   —— dataset 握手 caps（增强2a）
 *   ④ smeAnchorStrategy       —— 盘口锚定策略：最低价/中位数/随机化（增强3）
 *   ⑤ smeBalanceBook          —— 1:1 盈亏配平 + 排除清单（增强3，SSA 只给建议）
 *   ⑥ smeProgressText         —— 进度浮层文案（增强4）
 *
 * 零外部依赖：node --test test/test-v2.7.0-stm-enhancements.js
 * 守卫从源码切出求值，杜绝「测试副本 vs 线上副本」分叉。
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const SCRIPT = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT, 'utf8');

function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) throw new Error('未找到起始标记: ' + startMark);
    const e = src.indexOf(endMark, s);
    if (e === -1) throw new Error('未找到结束标记: ' + endMark);
    return src.slice(s, e);
}

const PURE = extractBetween(SRC,
    '// ===== v2.7.0 纯计算层开始',
    '// ===== v2.7.0 纯计算层结束');
const sandbox = { Math, Number, String, Array, Object, JSON, Date };
vm.createContext(sandbox);
vm.runInContext(PURE, sandbox, { filename: 'v270-pure.js' });
const P = sandbox;

// ---------------------------------------------------------------------------
// 增强1：全局限流窗口判定
// ---------------------------------------------------------------------------
test('smeGlobalWindowDecision: 窗口未满 → 立即放行', () => {
    const r = P.smeGlobalWindowDecision([1000, 2000], 5000, 62000, 100);
    assert.equal(r.allow, true);
    assert.equal(r.waitMs, 0);
});

test('smeGlobalWindowDecision: 窗口饱和 → 等最早一条滑出', () => {
    const now = 30000;
    // max=2 饱和；ts[0]=1000, window=62000 → 需等到 1000+62000=63000，+100 余量
    const r = P.smeGlobalWindowDecision([1000, 2000], now, 62000, 2);
    assert.equal(r.allow, false);
    assert.equal(r.waitMs, 63000 + 100 - now); // 33100
});

test('smeGlobalWindowDecision: 滑出窗口的旧记录不占用配额', () => {
    // now=70000 时 1000/2000 都已滑出（>62000），实际计数=0 → 放行
    const r = P.smeGlobalWindowDecision([1000, 2000], 70000, 62000, 2);
    assert.equal(r.allow, true);
});

test('smeGlobalWindowDecision: max<=0  defensive 放行', () => {
    assert.equal(P.smeGlobalWindowDecision([], 1000, 62000, 0).allow, true);
});

// ---------------------------------------------------------------------------
// 增强1：记账决策（防双重记账）
// ---------------------------------------------------------------------------
test('smeBookkeepDecision: 默认记账（直调缺口补记账）', () => {
    assert.equal(P.smeBookkeepDecision(undefined), true);
    assert.equal(P.smeBookkeepDecision({}), true);
    assert.equal(P.smeBookkeepDecision({ expect: 'json' }), true);
});

test('smeBookkeepDecision: 通道内逃生口 false → 不记账', () => {
    assert.equal(P.smeBookkeepDecision({ bookkeep: false }), false);
    assert.equal(P.smeBookkeepDecision({ globalBookkeeping: false }), false);
});

test('smeBookkeepDecision: 显式 true 优先', () => {
    assert.equal(P.smeBookkeepDecision({ bookkeep: true, globalBookkeeping: false }), true);
});

// ---------------------------------------------------------------------------
// 增强2a：dataset 握手 caps
// ---------------------------------------------------------------------------
test('smeBuildHandshakeCaps: 全能力', () => {
    assert.equal(P.smeBuildHandshakeCaps({ cnBook: true, compareTab: true, fx: true, ratio: true }),
        'cnBook,compareTab,fx,ratio');
});

test('smeBuildHandshakeCaps: 只列启用的能力，顺序稳定', () => {
    assert.equal(P.smeBuildHandshakeCaps({ fx: true, cnBook: false, ratio: true, compareTab: false }),
        'fx,ratio');
});

test('smeBuildHandshakeCaps: 全关返回空串', () => {
    assert.equal(P.smeBuildHandshakeCaps({}), '');
});

// ---------------------------------------------------------------------------
// 增强3：盘口锚定策略
// ---------------------------------------------------------------------------
test('smeAnchorStrategy: LOWEST 取最低在售价', () => {
    assert.equal(P.smeAnchorStrategy([{ cents: 300 }, { cents: 100 }, { cents: 200 }], 'LOWEST'), 100);
});

test('smeAnchorStrategy: MEDIAN 取中位数（偶数取下中位）', () => {
    assert.equal(P.smeAnchorStrategy([{ cents: 300 }, { cents: 100 }, { cents: 200 }], 'MEDIAN'), 200);
    assert.equal(P.smeAnchorStrategy([{ cents: 100 }, { cents: 300 }], 'MEDIAN'), 100);
});

test('smeAnchorStrategy: RANDOM 从在售价里选（确定性 rng 注入）', () => {
    const prices = [{ cents: 100 }, { cents: 200 }, { cents: 300 }];
    assert.equal(P.smeAnchorStrategy(prices, 'RANDOM', () => 0), 100);
    assert.equal(P.smeAnchorStrategy(prices, 'RANDOM', () => 0.99), 300);
});

test('smeAnchorStrategy: 空/无有效价返回 null（unknown≠0）', () => {
    assert.equal(P.smeAnchorStrategy([], 'LOWEST'), null);
    assert.equal(P.smeAnchorStrategy([{ cents: 0 }, { cents: -1 }], 'MEDIAN'), null);
});

// ---------------------------------------------------------------------------
// 增强3：1:1 盈亏配平（SSA 只给建议）
// ---------------------------------------------------------------------------
test('smeBalanceBook: 只留盈亏为正的物品，按收益降序', () => {
    const items = [
        { id: 'a', profit: 100 }, { id: 'b', profit: -50 }, { id: 'c', profit: 300 }
    ];
    const r = P.smeBalanceBook(items, 0);
    assert.equal(Array.from(r.accepted, x => x.id).join(','), 'c,a');
    assert.equal(Array.from(r.excluded, x => x.item.id).join(','), 'b');
});

test('smeBalanceBook: 阈值过滤，排除项带原因', () => {
    const items = [{ id: 'a', profit: 100 }, { id: 'b', profit: 10 }, { id: 'c', profit: -20 }];
    const r = P.smeBalanceBook(items, 50);
    assert.equal(Array.from(r.accepted, x => x.id).join(','), 'a');
    assert.equal(r.excluded.length, 2);
    assert.ok(Array.from(r.excluded).every(x => x.reason === 'below-threshold'));
});

test('smeBalanceBook: profit 非数按 unknown 排除（unknown≠0）', () => {
    const r = P.smeBalanceBook([{ id: 'x' }, { id: 'y', profit: NaN }], 0);
    assert.equal(r.accepted.length, 0);
    assert.equal(r.excluded.length, 2);
});

// ---------------------------------------------------------------------------
// 增强4：进度浮层文案
// ---------------------------------------------------------------------------
test('smeProgressText: 正常进度', () => {
    assert.equal(P.smeProgressText({ items: 12, total: 40, platform: 'BUFF', wait: 3, attempt: 1 }),
        '12/40 · BUFF · 等待 3s（第 1 次）');
});

test('smeProgressText: 未知总数不硬算百分比', () => {
    assert.equal(P.smeProgressText({ items: 5, total: 0, platform: '悠悠有品' }),
        '5/? · 悠悠有品');
});

test('smeProgressText: 无等待不显示等待段', () => {
    assert.equal(P.smeProgressText({ items: 8, total: 8, platform: 'Steam' }),
        '8/8 · Steam');
});

// ---------------------------------------------------------------------------
// 接线守卫：**已迁至 test/test-v2.7.1-fixes.js**（2026-11-18 审核后重写）
//
// 原 5 条接线断言全是「全文子串匹配」，实测 5 处变异能全部骗过它们：
//   ① 把闸门调用挪进注释        → 仍绿（只证明字符串存在，不证明它在 smeRequest 里）
//   ② 把 3 处逃生口挪进注释      → 仍绿（数的是全文出现次数，不是真实调用点）
//   ③ 策略下拉脱钩              → 仍绿（不校验 strategySel.value 是否传进去）
//   ④ SSA 辅助函数提交           → 仍绿（只认 .submit()/.click() 字面量）
//   ⑤ 删掉 429 清空全局记账       → 仍绿（该行为完全没有测试）
// 即「假阳性 = 防护等于关闭」。新守卫改用**函数体切片**（按函数边界截取），
// 断言接线点在正确的函数里、参数真的被传递、危险调用真的不存在。
// ---------------------------------------------------------------------------
