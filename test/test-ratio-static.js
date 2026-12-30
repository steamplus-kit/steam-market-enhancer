'use strict';
/**
 * v2.2.4 挂刀比价静态守卫
 *
 * 守的是「这次修的两个静默错值不回退」：
 *   ① 悠悠有品「在售」列必须是 TemplateInfo.OnSaleCount（真实在售数），
 *      不能退回 prices.length（那是「前 10 档里有几条合法价格」，最多 10）。
 *   ② 两个平台的价格解析必须走 ratioNum（真实响应的 Price 是字符串，
 *      parseFloat 遇千分位逗号就截断 → 金额错 1000 倍）。
 *   ③ 纯计算层不能引入 DOM / GM 依赖（否则离线测试跑不起来）。
 *   ④ UI 必须真的用上 ratioSteamPriceDivergence（否则「平台标价背离」是死代码）。
 *   ⑤ 已入库的夹具不得残留卖家 PII。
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
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'uuyp-sell-order.json');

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

/** 截取两个标记注释之间的源码；标记缺失返回 null */
function extractBetween(src, startMark, endMark) {
    const s = src.indexOf(startMark);
    if (s === -1) return null;
    const e = src.indexOf(endMark, s);
    if (e === -1) return null;
    return src.slice(s, e);
}

const PURE_START = '// ===== v2.2.4 挂刀比价纯计算层开始 =====';
const PURE_END = '// ===== v2.2.4 挂刀比价纯计算层结束 =====';

// ============================================================
// §一 检测器（纯函数：输入源码 → 输出问题列表）
// ============================================================

/**
 * @param {string} src 被检查的源码
 * @returns {string[]} 问题列表；空数组 = 通过
 */
function detect(src) {
    const problems = [];

    // --- ① 在售数口径 ---
    const uuyp = extractFunction(src, 'ratioFetchUuyp');
    if (!uuyp) {
        problems.push('找不到 ratioFetchUuyp 函数');
    } else {
        if (/count\s*:\s*prices\.length/.test(uuyp)) {
            problems.push('悠悠有品「在售」数回退成 prices.length（假在售数，最多 10）');
        }
        if (!/count\s*:\s*onSale/.test(uuyp)) {
            problems.push('悠悠有品「在售」数没有取自 TemplateInfo.OnSaleCount');
        }
        if (!/OnSaleCount/.test(uuyp)) {
            problems.push('悠悠有品解析没有读 TemplateInfo.OnSaleCount');
        }
        // --- ② 价格解析 ---
        if (/parseFloat\(\s*i\.Price\s*\)/.test(uuyp)) {
            problems.push('悠悠有品价格解析回退成 parseFloat（千分位字符串会错 1000 倍）');
        }
        if (!/ratioNum\(\s*i\.Price\s*\)/.test(uuyp)) {
            problems.push('悠悠有品价格解析没有走 ratioNum');
        }
    }

    const buff = extractFunction(src, 'ratioFetchBuff');
    if (buff) {
        if (/parseFloat\(\s*i\.price\s*\)/.test(buff)) {
            problems.push('BUFF 价格解析回退成 parseFloat（千分位字符串会错 1000 倍）');
        }
        if (!/ratioNum\(\s*i\.price\s*\)/.test(buff)) {
            problems.push('BUFF 价格解析没有走 ratioNum');
        }
    }

    // --- ③ 纯计算层：标记 + 零 DOM/GM 依赖 ---
    const pure = extractBetween(src, PURE_START, PURE_END);
    if (!pure) {
        problems.push('缺少 v2.2.4 挂刀比价纯计算层标记（离线测试靠它切源码）');
    } else {
        const forbidden = ['document', 'GM_getValue', 'GM_setValue', 'localStorage', 'window', 'navigator'];
        const hits = forbidden.filter((n) => new RegExp('\\b' + n + '\\b').test(pure));
        if (hits.length) {
            problems.push('纯计算层引入了 DOM/GM 依赖: ' + hits.join(', '));
        }
    }

    // --- ④ UI 必须真的调用背离函数（定义 + 至少一处调用）---
    const divCalls = (src.match(/ratioSteamPriceDivergence\(/g) || []).length;
    if (divCalls < 2) {
        problems.push('ratioSteamPriceDivergence 只有定义没有调用（平台标价背离提示是死代码）');
    }
    const numCalls = (src.match(/ratioNum\(/g) || []).length;
    if (numCalls < 4) {
        problems.push('ratioNum 调用点少于 4 处（定义 + 两个平台价格 + 在售数 + 平台标价），疑似被绕过');
    }

    return problems;
}

// ============================================================
// §二 检查当前源码
// ============================================================

console.log('=== v2.2.4 挂刀比价静态守卫 ===');
const problems = detect(SRC);
if (problems.length) {
    problems.forEach((p) => console.log('FAIL ' + p));
} else {
    console.log('PASS 源码检查通过（在售口径 / 价格解析 / 纯计算层 / 背离提示调用）');
}

// ============================================================
// §三 夹具 PII 检查
// ============================================================

console.log('=== 夹具 PII 检查 ===');
let fixtureBad = false;
try {
    const raw = fs.readFileSync(FIXTURE_PATH, 'utf8');
    const PII = ['UserId', 'UserNickName', 'UserAvatar', 'SteamId', 'CommodityNo'];
    const leaked = PII.filter((f) => new RegExp('"' + f + '"').test(raw));
    if (leaked.length) {
        console.log('FAIL 夹具残留卖家 PII: ' + leaked.join(', '));
        fixtureBad = true;
    } else {
        const fx = JSON.parse(raw);
        const ti = fx.Data && fx.Data.TemplateInfo;
        if (!ti || typeof ti.OnSaleCount !== 'number' || ti.OnSaleCount <= 0) {
            console.log('FAIL 夹具缺少 TemplateInfo.OnSaleCount（解析测试会失去意义）');
            fixtureBad = true;
        } else {
            console.log('PASS 夹具无 PII，OnSaleCount=' + ti.OnSaleCount);
        }
    }
} catch (e) {
    console.log('FAIL 夹具读取失败: ' + e.message);
    fixtureBad = true;
}

// ============================================================
// §四 探测器自检（变异验证）
// ============================================================
// 往源码副本注入违规，要求 detect() 必须报红。报不出来 = 这个守卫是假探测器。

console.log('=== 探测器自检（注入违规，要求必须报出来）===');

const MUTATIONS = [
    {
        name: '在售数退回 prices.length',
        mutate: (s) => s.replace(
            'count: onSale > 0 ? Math.round(onSale) : 0',
            'count: prices.length'
        ),
        expect: /在售/,
    },
    {
        name: '价格解析退回 parseFloat',
        mutate: (s) => s.replace('ratioNum(i.Price)', 'parseFloat(i.Price)'),
        expect: /parseFloat/,
    },
    {
        name: '纯计算层引入 DOM 依赖',
        mutate: (s) => s.replace(
            'function ratioNum(v) {',
            'function ratioNum(v) { const _probe = document.getElementById("x");'
        ),
        expect: /纯计算层引入/,
    },
    {
        name: '背离函数被摘掉（调用点消失）',
        mutate: (s) => s.replace(
            'ratioSteamPriceDivergence(Math.round(p.steamPriceCny * 100), st.medianCny)',
            'null'
        ),
        expect: /死代码|调用/,
    },
    {
        name: '纯计算层标记被删',
        mutate: (s) => s.replace(PURE_START, '// 标记被删掉了'),
        expect: /纯计算层标记/,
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
// §五 夹具生成器自检（脱敏器自己也要被测）
// ============================================================

console.log('=== 夹具生成器脱敏自检 ===');
try {
    const gen = require(path.join(__dirname, 'gen-ratio-fixture.js'));
    // 造一条带 PII 的假响应，喂给脱敏器
    const fake = {
        Code: 0, Msg: 'success', TotalCount: 1, HasNext: false,
        Data: {
            CommodityList: [{
                Id: 2098183176, Price: '159', TemplateId: 1414,
                UserId: 5616720, UserNickName: '卖家昵称', UserAvatar: 'https://x/avatar.png',
                SteamId: '7656119...', CommodityNo: '20261111755363504997220352',
                IsFavorite: true,
            }],
            Filters: [],
            TemplateInfo: { Id: 9, IsFavorite: true, OnSaleCount: 11492, SteamPrice: 204.1, Exterior: '久经沙场' },
        },
    };
    const clean = gen.sanitize(fake);
    const text = JSON.stringify(clean);
    const leaked = gen.PII_FIELDS.filter((f) => text.indexOf('"' + f + '"') !== -1);
    if (leaked.length) {
        console.log('FAIL 脱敏器漏掉了 PII 字段: ' + leaked.join(', '));
        mutationBad++;
    } else if (clean.Data.CommodityList[0].Price !== '159') {
        console.log('FAIL 脱敏器把价格字段也删了（会破坏夹具的测试价值）');
        mutationBad++;
    } else if (clean.Data.TemplateInfo.OnSaleCount !== 11492) {
        console.log('FAIL 脱敏器把 TemplateInfo.OnSaleCount 删了');
        mutationBad++;
    } else {
        console.log('PASS 脱敏器剥掉 PII、保留价格与在售数');
    }
} catch (e) {
    console.log('FAIL 脱敏器自检抛错: ' + e.message);
    mutationBad++;
}

console.log('---');
const failed = problems.length + (fixtureBad ? 1 : 0) + mutationBad;
if (failed) {
    console.error('守卫失败：' + failed + ' 项');
    process.exit(1);
}
console.log('守卫全部通过');
