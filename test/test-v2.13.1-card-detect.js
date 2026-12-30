'use strict';
/**
 * v2.13.1 卡牌类型判定回归守卫 —— 纯函数行为 + 接线 + 变异验证
 *
 * 背景（2026-11-25 用户实测）：点「出售所有卡牌」恒提示「没有可出售的卡牌」。
 * 根因：Steam 库存现代格式里 description.type 是「<游戏名> Trading Card」
 * （如 "Team Fortress 2 Trading Card"）而非字面量 "Trading Card"，tags 也是
 * 数组（category/internal_name）。旧 isTradingCard 的 tags.item_class 对象式
 * 检查对真实数据恒不命中，type 又只做 'trading card' / '交易卡牌' 精确匹配
 * → 真实库存里恒 false → collectSellableItems(isTradingCard) 恒空。
 * 同款坑的实测口径见 steam-badges-card-view 的 isTradingCardDesc（v1.20.0）。
 *
 * 零外部依赖，直接 `node test/test-v2.13.1-card-detect.js`。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

/** 从源码按函数名抽取完整函数体（大括号配平） */
function extractFn(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert(i !== -1, name + ' 定义缺失');
    const start = src.indexOf('{', i);
    let depth = 0;
    for (let j = start; j < src.length; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') {
            depth--;
            if (depth === 0) return src.slice(i, j + 1);
        }
    }
    throw new Error(name + ' 大括号未闭合');
}

/** 把三个判定函数抽进 vm 沙箱执行（真源码，不是复刻） */
function makeFns(src) {
    const sandbox = { Array, String, Object };
    vm.createContext(sandbox);
    const code = [extractFn(src, 'invTagList'), extractFn(src, 'isTradingCard'), extractFn(src, 'isFoilTradingCard')].join('\n')
        + '\n;globalThis.__isCard = isTradingCard; globalThis.__isFoil = isFoilTradingCard;';
    vm.runInContext(code, sandbox);
    return { isCard: sandbox.__isCard, isFoil: sandbox.__isFoil };
}

/** 接线守卫：返回违规清单（空 = 通过） */
function wiringProblems(src) {
    const out = [];
    if (!src.includes('collectSellableItems(isTradingCard)')) out.push('onBatchSellCards 未用 isTradingCard 过滤');
    if (!src.includes('if (isFoilTradingCard(item))')) out.push('getItemPriceInfo 未接 isFoilTradingCard');
    if (!src.includes('if (isTradingCard(item))')) out.push('getItemPriceInfo 未接 isTradingCard');
    return out;
}

const fns = makeFns(SRC);

// ============================================================
// ① 夹具区分度自检：现代格式必须能判负旧精确匹配（否则测试恒绿没有意义）
// ============================================================
check('区分度：现代格式 type 让旧精确匹配判负（夹具非平凡）', () => {
    const modernType = 'Team Fortress 2 Trading Card';
    const oldLogic = modernType.toLowerCase() === 'trading card' || modernType.toLowerCase() === '交易卡牌';
    assert(oldLogic === false, '旧精确匹配居然命中了现代夹具，夹具无效');
});

// ============================================================
// ② 行为测试（真源码 vm 执行）
// ============================================================
check('行为1：现代格式 type（<游戏名> Trading Card，无 tags）→ 是卡牌', () => {
    assert(fns.isCard({ type: 'Team Fortress 2 Trading Card' }) === true, '现代 EN type 应命中');
    assert(fns.isCard({ type: 'Alyx Vance Trading Card' }) === true, '游戏名前缀应命中');
});

check('行为2：tags 权威标记 item_class_2（数组）→ 是卡牌，locale 无关', () => {
    assert(fns.isCard({
        type: '神秘生物 交易卡牌',
        tags: [{ category: 'item_class', internal_name: 'item_class_2', localized_tag_name: 'Trading Card' }]
    }) === true, '数组 tags 应命中');
    // type 完全无关时靠 tags 认出
    assert(fns.isCard({
        type: 'Some Weird Localized Type',
        tags: [{ category: 'item_class', internal_name: 'item_class_2' }]
    }) === true, '仅 tags 命中');
});

check('行为3：中文 type 后缀（交易卡牌 / 集换式卡牌，带前缀）→ 是卡牌', () => {
    assert(fns.isCard({ type: 'Team Fortress 2 集换式卡牌' }) === true, '集换式卡牌前缀');
    assert(fns.isCard({ type: '交易卡牌' }) === true, '交易卡牌精确');
    assert(fns.isCard({ type: 'Team Fortress 2 交易卡牌' }) === true, '交易卡牌前缀');
});

check('行为4：旧格式兼容（精确 type / 旧对象形状 tags）→ 是卡牌', () => {
    assert(fns.isCard({ type: 'Trading Card' }) === true, '旧 EN 精确');
    assert(fns.isCard({ type: 'trading card' }) === true, '旧 EN 小写');
    assert(fns.isCard({ tags: { item_class: [{ internal_name: 'item_class_2' }] } }) === true, '旧对象形状 tags');
});

check('行为5：非卡牌物品不得误判（宝石/表情/背景/补充包/徽章修饰）', () => {
    assert(fns.isCard({ type: 'Gems' }) === false, '宝石');
    assert(fns.isCard({ type: 'Emoticon', tags: [{ category: 'item_class', internal_name: 'item_class_3' }] }) === false, '表情');
    assert(fns.isCard({ type: 'Profile Background', tags: [{ category: 'item_class', internal_name: 'item_class_4' }] }) === false, '背景');
    assert(fns.isCard({ type: 'Team Fortress 2 Booster Pack', tags: [{ category: 'item_class', internal_name: 'item_class_5' }] }) === false, '补充包（item_class_5）');
    assert(fns.isCard({ type: 'Profile Modifier', tags: [{ category: 'item_class', internal_name: 'item_class_8' }] }) === false, '徽章修饰（item_class_8）');
    assert(fns.isCard({ type: 'Trading Card Badge Level 5' }) === false, '徽章不是卡牌');
    assert(fns.isCard(null) === false, '空输入');
    assert(fns.isCard({}) === false, '无 type 无 tags');
});

check('行为6：闪卡判定（cardborder_1 标签 / Foil 文本 / 闪亮 闪箔）', () => {
    assert(fns.isFoil({
        type: 'Space Mechanic Simulator Foil Trading Card',
        tags: [{ category: 'cardborder', internal_name: 'cardborder_1' }, { category: 'item_class', internal_name: 'item_class_2' }]
    }) === true, 'cardborder_1 标签');
    assert(fns.isFoil({ type: 'Space Mechanic Simulator Foil Trading Card' }) === true, 'type 含 Foil');
    assert(fns.isFoil({ type: 'Team Fortress 2 集换式卡牌', name: '某某 闪亮的集换式卡牌' }) === true, '中文闪亮');
    assert(fns.isFoil({ type: 'Team Fortress 2 Trading Card', name: '某某 闪箔卡' }) === true, '旧闪箔措辞');
});

check('行为7：普通卡非闪卡；非卡牌含 Foil 字样也不算闪卡', () => {
    assert(fns.isFoil({ type: 'Team Fortress 2 Trading Card', tags: [{ internal_name: 'cardborder_0' }, { internal_name: 'item_class_2' }] }) === false, 'cardborder_0 普通卡');
    assert(fns.isFoil({ type: 'Emoticon', name: 'Foil Emote' }) === false, '非卡牌带 Foil 不算');
});

check('行为8：normalizeInvItem 穿透的数组 tags 能被认出（端到端形状）', () => {
    const normalized = {
        type: 'Team Fortress 2 Trading Card',
        market_hash_name: 'Team Fortress 2 (Trading Card)',
        marketable: 1,
        tags: [{ category: 'item_class', internal_name: 'item_class_2', localized_tag_name: 'Trading Card' }]
    };
    assert(fns.isCard(normalized) === true, '穿透后的数组 tags 应命中');
});

// ============================================================
// ③ 接线守卫
// ============================================================
check('接线：onBatchSellCards 用 isTradingCard 过滤、getItemPriceInfo 接双判定', () => {
    const problems = wiringProblems(SRC);
    assert(problems.length === 0, problems.join('；'));
});

// ============================================================
// ④ 变异验证（守卫必须能变红，否则等于没写）
// ============================================================
check('变异A：判定退回旧精确匹配 → 现代夹具判负（守卫变红）', () => {
    const mutated = SRC
        .split("t.internal_name === 'item_class_2'").join("t.internal_name === 'item_class_2_muted'")
        .split('return /(?:trading\\s*cards?|交易卡牌|集换式卡牌)$/i.test(type);')
        .join('return String(type).toLowerCase() === \'trading card\' || String(type).toLowerCase() === \'交易卡牌\';');
    assert(mutated !== SRC, '变异未注入');
    const m = makeFns(mutated);
    assert(m.isCard({ type: 'Team Fortress 2 Trading Card' }) === false, '变异后现代夹具应判负');
    assert(m.isCard({ tags: [{ category: 'item_class', internal_name: 'item_class_2' }] }) === false, '变异后 tags 标记应判负');
});

check('变异B：接线被换掉 → 接线守卫报违规（守卫变红）', () => {
    const mutated = SRC.split('collectSellableItems(isTradingCard)').join('collectSellableItems(isCrate)');
    assert(mutated !== SRC, '变异未注入');
    const problems = wiringProblems(mutated);
    assert(problems.length > 0, '接线变异后守卫居然全绿');
});

if (failures) {
    console.error('\n失败 ' + failures + ' 项');
    process.exit(1);
}
console.log('\n全部通过');
