'use strict';
/**
 * v3.2.0 守卫 —— 补 v3.1.1 的收尾 + 原地改价默认关
 *
 * 跑法：node test/test-v3.2.0-default-off.js
 *
 * 测什么：
 *   A. 版本号三处一致（@version / const VERSION / 运行时真相源 GM_info）
 *      ★ v3.1.1 只改了 @version，漏了 const VERSION → 12 组旧守卫集体变红
 *        （这是 v3.1.1 最大的收尾漏洞，本守卫把它钉死）。
 *   B. 原地改价默认关（写操作显式 opt-in）+ 设置面板开关仍在（用户仍可手动开）。
 *   C. @description 中英文都覆盖挂单能力
 *      ★ v3.1.1 把中文描述里的「挂单：」整段删了，英文描述却留着 Listing 段 →
 *        中英不一致 + 与项目约定「市场增强自有的挂单能力一律保留，别连坐删」冲突。
 *        本守卫防同类截短再次发生。
 *   D. 写操作默认关的纪律（对照同组其他写开关）。
 *   E. ★ 变异验证：注入违规 → 断言必须翻红（防恒绿）。
 */

const fs = require('fs');
const path = require('path');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

let passed = 0;
const fails = [];
function ok(cond, msg) {
    if (cond) { passed++; return true; }
    fails.push(msg);
    return false;
}
function section(name) {
    console.log('\n[' + name + ']');
}

// ============================================================
// A. 版本号一致
// ============================================================
section('A. 版本号三处一致');
{
    const mv = SRC.match(/\/\/ @version\s+([\d.]+)/);
    const cv = SRC.match(/const VERSION = '([\d.]+)'/);
    ok(mv && cv, '@version 与 const VERSION 都应存在');
    ok(mv && cv && mv[1] === cv[1], '@version 与 const VERSION 一致（实际 ' +
        (mv && mv[1]) + ' vs ' + (cv && cv[1]) + '）');
    ok(mv && mv[1] === '3.10.4', '当前版本应为 3.10.4（实际 ' + (mv && mv[1]) + '）');
    // 运行时真相源：GM_info.script.version（GM_info 不可用时回落 VERSION）
    ok(SRC.includes('GM_info.script.version'), '运行时版本真相源应为 GM_info.script.version');
    ok(/const SME_VERSION = .*GM_info\.script\.version.*\|\| VERSION;/.test(SRC),
        'SME_VERSION 应回落 const VERSION');
}

// ============================================================
// B. 原地改价默认关
// ============================================================
section('B. 原地改价默认关（写操作显式 opt-in）');
{
    ok(SRC.includes('relistDirectUpdate: false'), 'relistDirectUpdate 默认应为 false');
    ok(!/relistDirectUpdate\s*:\s*true/.test(SRC), '不应存在 relistDirectUpdate: true 的默认值');
    // 面板开关仍在（用户仍可手动开启）
    ok(/makeToggle\('relistDirectUpdate',\s*settings\.get\('relistDirectUpdate'\)/.test(SRC),
        '设置面板仍应提供「原地改价优先」开关');
    // 设置项说明里必须写清「默认关」
    const row = SRC.match(/makeRow\('原地改价优先',\s*'([^']*)'/);
    ok(row && row[1].includes('默认关'), '设置项说明应注明「默认关」');
    // 读开关的两条流程仍在（功能没被删，只是默认关）
    ok(SRC.includes("settings.get('relistDirectUpdate')"), '仍应读取 relistDirectUpdate 开关');
    ok(SRC.includes('updateSellListingPrice('), '原地改价 API 仍在（只是默认不启用）');
    // 回退链路仍在 —— 默认关时走的正是它
    ok(SRC.includes('ensureSessionId') && SRC.includes('sellItem('),
        '下架+重挂的回退链路必须保留');
}

// ============================================================
// C. @description 中英文都覆盖挂单能力
// ============================================================
section('C. @description 中英一致（防再次截短）');
{
    const dz = (/^\/\/ @description\s{2}(.*)$/m.exec(SRC) || [])[1] || '';
    const de = (/^\/\/ @description:en\s{2}(.*)$/m.exec(SRC) || [])[1] || '';
    ok(dz.length > 0 && de.length > 0, '中英描述都应存在');
    // 中文描述必须含挂单能力关键词（v3.1.1 把整段删了）
    for (const kw of ['挂单', '一键改价重挂', '我的挂单市场排名']) {
        ok(dz.includes(kw), '中文描述应含「' + kw + '」');
    }
    // 英文侧对应能力必须同样在位
    const en = de.toLowerCase();
    for (const kw of ['listing', 'one-click relist', 'my-listing market rank']) {
        ok(en.includes(kw), '英文描述应含「' + kw + '」');
    }
    // 两边都提到「原地改价」这一可选能力（中文标「可选」，英文对应 optional）
    ok(dz.includes('原地改价'), '中文描述应提到「原地改价」');
    ok(/可选原地改价|optional in-place/i.test(dz + de), '原地改价应标注为可选');
}

// ============================================================
// D. 写操作默认关的纪律
// ============================================================
section('D. 写操作默认关（与同组其他写开关一致）');
{
    // 这三个都是写操作 → 默认都必须关
    for (const key of ['relistDirectUpdate', 'marketCancelBuyOrders']) {
        ok(new RegExp(key + ': false').test(SRC), key + ' 是写操作，默认应为 false');
    }
    // 只读项默认开（对照，避免把只读也关了）
    for (const key of ['buyOrderBudgetCheck', 'marketBatchButtons', 'marketAutoDelist']) {
        ok(new RegExp(key + ': true').test(SRC), key + ' 是只读/低风险项，默认应为 true');
    }
}

// ============================================================
// E. 变异验证
// ============================================================
section('E. ★ 变异验证（注入违规 → 断言必须变红）');
{
    // E1：默认改回 true → B 组断言必须翻红
    {
        const mutated = SRC.replace('relistDirectUpdate: false,', 'relistDirectUpdate: true,');
        ok(mutated !== SRC, '变异未命中（锚点没找到）');
        // B 组的「默认关」判定：包含 false 且不含 true。变异后该判定必须为假（＝守卫会翻红）
        const guardSaysOff = mutated.includes('relistDirectUpdate: false')
            && !/relistDirectUpdate\s*:\s*true/.test(mutated);
        ok(!guardSaysOff, '变异后「默认关」判定必须翻红');
    }
    // E2：const VERSION 落后 → A 组断言必须翻红
    {
        const mutated = SRC.replace("const VERSION = '3.10.4';", "const VERSION = '3.1.1';");
        ok(mutated !== SRC, '变异未命中（锚点没找到）');
        const mv = mutated.match(/\/\/ @version\s+([\d.]+)/);
        const cv = mutated.match(/const VERSION = '([\d.]+)'/);
        ok(!(mv && cv && mv[1] === cv[1]), '变异后版本一致判定必须翻红');
    }
    // E3：中文描述删掉「一键改价重挂」→ C 组断言必须翻红
    //   （锚点选「一键改价重挂」而不是「挂单」—— 后者在「适合每天改价挂单的卖家」
    //     里还会再出现一次，改不掉，变异会打空）
    {
        const mutated = SRC.replace('一键改价重挂', '一键调价重挂');
        ok(mutated !== SRC, '变异未命中（锚点没找到）');
        const dz = (/^\/\/ @description\s{2}(.*)$/m.exec(mutated) || [])[1] || '';
        ok(!dz.includes('一键改价重挂'), '变异后中英覆盖判定必须翻红');
    }
    // E4：删掉设置面板开关 → B 组断言必须翻红
    {
        const mutated = SRC.replace(
            /makeToggle\('relistDirectUpdate',\s*settings\.get\('relistDirectUpdate'\)/,
            "makeToggle('relistDirectUpdateX', settings.get('relistDirectUpdate'))");
        ok(mutated !== SRC, '变异未命中（锚点没找到）');
        ok(!/makeToggle\('relistDirectUpdate',\s*settings\.get\('relistDirectUpdate'\)/.test(mutated),
            '变异后面板开关断言必须翻红');
    }
}

// ============================================================
// F. 文档版本同步（v3.1.1 遗留 4、5）
// ============================================================
section('F. 文档版本同步');
{
    const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
    const update = fs.readFileSync(path.join(__dirname, '..', 'UPDATE.md'), 'utf8');
    // v3.1.1 改了脚本版本，README.md / UPDATE.md 却仍写「当前版本 3.1.0」→ 文档漂移
    ok(/当前版本\s*`3\.10\.4`/.test(readme), 'README.md 应写「当前版本 `3.10.4`」');
    ok(/当前版本：\*\*3\.10\.4\*\*/.test(update), 'UPDATE.md 应写「当前版本：**3.10.4**」');
    ok(/## v3\.10\.0（2026-12-22）/.test(readme), 'README.md 应有 v3.10.0 章节');
    ok(/## v3\.10\.0（2026-12-22）/.test(update), 'UPDATE.md 应有 v3.10.0 章节');
    // 逐版变更记录的正式载体是仓根 CHANGELOG.md（每版一个章节，从新到旧）
    const changelogPath = path.join(__dirname, '..', 'CHANGELOG.md');
    ok(fs.existsSync(changelogPath), 'CHANGELOG.md 应存在');
    const changelog = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : '';
    ok(/^## v3\.10\.0（2026-12-22）/m.test(changelog), 'CHANGELOG.md 应有 v3.10.0 章节');
    // E5：README 版本漂移 → F 组断言必须翻红
    {
        const readmePath = path.join(__dirname, '..', 'README.md');
        const mutated = fs.readFileSync(readmePath, 'utf8').replace('当前版本 `3.10.4`', '当前版本 `3.1.0`');
        ok(mutated !== fs.readFileSync(readmePath, 'utf8'), '变异未命中（锚点没找到）');
        ok(!/当前版本\s*`3\.10\.4`/.test(mutated), '变异后文档版本断言必须翻红');
    }
    // E6：CHANGELOG.md 章节头被改坏 → F 组断言必须翻红
    {
        const mutated = changelog.replace('## v3.10.0（2026-12-22）', '## v3.10.0-removed（2026-12-22）');
        ok(mutated !== changelog, '变异未命中（锚点没找到）');
        ok(!/^## v3\.10\.0（2026-12-22）/m.test(mutated), '变异后 CHANGELOG 章节断言必须翻红');
    }
}

console.log('');
console.log('结果: ' + passed + ' 通过, ' + fails.length + ' 失败');
if (fails.length) {
    console.log('失败项：\n  - ' + fails.join('\n  - '));
    process.exit(1);
}
