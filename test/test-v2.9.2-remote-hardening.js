'use strict';
/**
 * v2.9.2 远程数据加固守卫 —— @require 钉版 + 比价 ID 索引双 base 回退
 *
 * 背景（2026-11-21 与愿望单脚本同款加固）：
 *   P0  @require 用 @main → 上游任何 push 立即改变所有用户执行代码（供应链风险）。
 *       v3.2.0 更新：v3.1.1 把 @require 从 jsDelivr 钉版（@2788cfb）换到官方 Greasyfork
 *       发布（/scripts/608556/2018690/），两者内容实测等价（仅结尾换行差异）。
 *       守卫由「硬编码 @2788cfb」改为「钉版形态 + 已知钉版白名单」（见下方守卫 1 / 1b）。
 *   P1  RATIO_INDEX_BASE 单 jsdelivr 点 → 缓存过期遇上 jsdelivr 失败时整个挂刀比价
 *       不可用。现改双 base（jsdelivr + raw），成功 base 置顶（会话级）。
 *   P2  删除冗余 @connect latest.currency-api.pages.dev（已声明但无调用）。
 *
 * 零外部依赖，直接 `node test/test-v2.9.2-remote-hardening.js`。
 * ★ 内容等价核验（联网，另跑）：`node test/verify-require-pinning.live.js`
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

// ============================================================
// 守卫 1（P0）：@require 必须钉版，禁止 @main
// ============================================================
// ★ v3.2.0 扩展：v3.1.1 把 @require 从 jsDelivr 钉版（@2788cfb）换到了官方
//   Greasyfork 发布（/scripts/608556/2018690/）。两种都是**版本钉版**，
//   实测两份内容逐字节等价（仅结尾换行），换源本身不破坏供应链纪律。
//   但旧守卫把「必须含 @2788cfb」写死了 → 换源即红（v2.9.2 守卫失配）。
//   现在改成：① 形态守卫（禁 @main；jsDelivr 必须钉 commit；Greasyfork 必须钉版本号）
//            ② 白名单守卫（URL 必须在已知钉版清单里 —— 换源必须显式更新清单，变更可 review）
//   ★ 内容等价核验（联网）另见 test/verify-require-pinning.live.js。
const KNOWN_PINNED_REQUIRES = [
    // Greasyfork 官方发布（版本号钉版）
    'https://update.greasyfork.org/scripts/608556/2018690/SGLV%20Plugin%20Host%20%28Shared%20Library%29.js',
    // jsDelivr 钉 commit（历史来源，内容与之等价）
    'https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@2788cfb/libs/sglv-plugin-host.lib.js',
];

/** 取脚本里的 @require 行 → URL 列表 */
function requireUrls(src) {
    return (src.match(/^\/\/\s*@require\s+\S+$/gm) || [])
        .map(line => line.replace(/^\/\/\s*@require\s+/, '').trim());
}

/** 守卫 1 本体（供变异自检复用）：钉版形态检查，违规即 throw */
function assertRequirePinned(src) {
    const urls = requireUrls(src);
    assert(urls.length > 0, '应至少有一条 @require');
    for (const url of urls) {
        assert(!/@main\b/.test(url), '发现未钉版的 @require: ' + url);
        assert(!/@(latest|master|head)\b/.test(url), '发现未钉版的 @require: ' + url);
        // jsdelivr gh 形式必须带 @<commit>（7-40 位十六进制），允许 @version 语义化版本
        const gh = url.match(/\/\/cdn\.jsdelivr\.net\/gh\/([^@]+)@([^/]+)/);
        if (gh) {
            assert(/^[0-9a-f]{7,40}$/.test(gh[2]) || /^\d+\.\d+\.\d+$/.test(gh[2]),
                '@require 引用未钉 commit/版本: ' + url);
        }
        // greasyfork 形式必须带版本号段（/scripts/<id>/<version>/…），不能是 @main
        const gf = url.match(/\/\/update\.greasyfork\.org\/scripts\/(\d+)\/([^/]+)\//);
        if (gf) {
            assert(/^\d+$/.test(gf[2]), 'Greasyfork @require 未钉版本号（应为纯数字版本）: ' + url);
        }
    }
}

/** 守卫 1b 本体（供变异自检复用）：必须在已知钉版白名单里 */
function assertRequireWhitelisted(src) {
    for (const url of requireUrls(src)) {
        assert(KNOWN_PINNED_REQUIRES.includes(url),
            '@require 不在已知钉版白名单里 —— 换源必须先更新本文件的 KNOWN_PINNED_REQUIRES '
            + '并跑 test/verify-require-pinning.live.js 核验两源内容等价: ' + url);
    }
}

check('守卫1：@require 钉版（@main 禁止出现，jsDelivr 钉 commit / Greasyfork 钉版本号）', () => {
    assertRequirePinned(SRC);
});

check('守卫1b：@require 在已知钉版白名单里（换源必须显式更新清单）', () => {
    assertRequireWhitelisted(SRC);
});

// ============================================================
// 守卫 2（P1）：RATIO_INDEX_BASES 双 base 且含 raw 回退
// ============================================================
check('守卫2：RATIO_INDEX_BASES 双 base（jsdelivr + raw 回退）', () => {
    const m = SRC.match(/const RATIO_INDEX_BASES = \[([\s\S]*?)\];/);
    assert(m, '应存在 RATIO_INDEX_BASES 数组');
    const urls = (m[1].match(/'(https?:\/\/[^']+)'/g) || []).map(s => s.slice(1, -1));
    assert(urls.length >= 2, '至少 2 个 base，实际 ' + urls.length);
    assert(urls.some(u => u.includes('cdn.jsdelivr.net')), '应含 jsdelivr base');
    assert(urls.some(u => u.includes('raw.githubusercontent.com')), '应含 raw 回退 base');
    for (const u of urls) {
        assert(u.endsWith('/'), 'base 必须以 / 结尾: ' + u);
        assert(u.includes('SmallRob/steam-namespace'), 'base 必须指向自家数据仓: ' + u);
        assert(u.includes('@main') || u.includes('/main/'), '数据 URL 按「数据 @main」纪律可留 @main: ' + u);
    }
});

// ============================================================
// 守卫 3（P1）：ratioLoadIndex 必须走 ratioFetchIndexJson，禁止直连 gmFetchJson
// ============================================================
check('守卫3：ratioLoadIndex 走 ratioFetchIndexJson（回退层）', () => {
    const start = SRC.indexOf('async function ratioLoadIndex(');
    assert(start !== -1, '应存在 ratioLoadIndex');
    const end = SRC.indexOf('\n    }\n', start);
    assert(end !== -1 && end > start, 'ratioLoadIndex 边界异常');
    const body = SRC.slice(start, end);
    assert(body.includes('ratioFetchIndexJson('), 'ratioLoadIndex 必须调用 ratioFetchIndexJson');
    assert(!body.includes('gmFetchJson('), 'ratioLoadIndex 不得绕过回退层直连 gmFetchJson');
    assert(!body.includes('RATIO_INDEX_BASE +'), '不得引用已删除的单 base 常量');
    assert(SRC.indexOf('RATIO_INDEX_BASE ') === -1 && !/\bRATIO_INDEX_BASE\b(?!S)/.test(SRC),
        '旧单 base 常量 RATIO_INDEX_BASE 应已删除');
});

// ============================================================
// 守卫 4（P2）：冗余 @connect 已删
// ============================================================
check('守卫4：无未使用的 @connect latest.currency-api.pages.dev', () => {
    assert(!SRC.includes('@connect      latest.currency-api.pages.dev'),
        'latest.currency-api.pages.dev 已声明但无调用，应删除');
    // 全脚本正文（非注释行）也不得出现该域名的实际调用
    assert(!/['"`]https:\/\/latest\.currency-api\.pages\.dev/.test(SRC),
        '正文里出现 pages.dev 调用却删了 @connect 会直接被油猴拒发');
});

// ============================================================
// 行为测试：base 轮转逻辑（vm 提取真源码执行）
// ============================================================
function extractRe(baseDeclName) {
    const decl = SRC.match(new RegExp('const ' + baseDeclName + ' = \\[[\\s\\S]*?\\];'));
    const pref = SRC.match(/let ratioIndexPreferredBase = 0;/);
    const fnStart = SRC.indexOf('async function ratioFetchIndexJson(');
    const fnEnd = SRC.indexOf('\n    }\n', fnStart);
    assert(decl && pref && fnStart !== -1 && fnEnd > fnStart, '真源码片段提取失败');
    return decl[0] + '\n' + pref[0] + '\n' + SRC.slice(fnStart, fnEnd + 7);
}

function runRotation(gmBehavior) {
    const snippet = extractRe('RATIO_INDEX_BASES');
    const calls = [];
    const sandbox = {
        gmFetchJson: (url, timeout) => gmBehavior(url, timeout, calls),
        L: () => {},
    };
    vm.createContext(sandbox);
    vm.runInContext(snippet + '\n;globalThis.__api = { ratioFetchIndexJson, RATIO_INDEX_BASES, state: () => ratioIndexPreferredBase };', sandbox);
    return { api: sandbox.__api, calls };
}

(async () => {
    // 行为 1：首选 base 成功 → 不打第二个 base
    check('行为1：首选 base 成功只打一次', async () => {
        const { api, calls } = runRotation(() => Promise.resolve({ ok: 1 }));
        const data = await api.ratioFetchIndexJson('market-ratio-index-v1.730.json', 1000);
        assert(data.ok === 1, '应返回成功结果');
        assert(calls.length === 1, '只应请求 1 次，实际 ' + calls.length);
        assert(api.state() === 0, '成功后 preferred 不变');
    });

    // 行为 2：jsdelivr 失败 → 回退 raw，且成功后置顶
    check('行为2：回退成功且 base 置顶', async () => {
        const { api, calls } = runRotation((url) => {
            if (url.includes('jsdelivr')) throw new Error('HTTP 503');
            return Promise.resolve({ ok: 1 });
        });
        const data = await api.ratioFetchIndexJson('market-ratio-index-v1.570.json', 1000);
        assert(data.ok === 1, '回退后应拿到结果');
        assert(calls.length === 2, '应请求 2 次，实际 ' + calls.length);
        assert(api.state() === 1, 'raw 成功后应置顶 preferred=1');
        // 行为 3：置顶后下一次直接走 raw（顺序敏感，放在同一 check 里）
        calls.length = 0;
        await api.ratioFetchIndexJson('market-ratio-index-v1.730.json', 1000);
        assert(calls.length === 1 && calls[0].includes('raw.githubusercontent.com'),
            '置顶后应直接走 raw，不再先撞 jsdelivr');
    });

    // 行为 4：全部 base 失败 → 抛最后一个错误（显式失败，不静默）
    check('行为4：全败抛错（unknown≠0）', async () => {
        const { api } = runRotation(() => Promise.reject(new Error('HTTP 404')));
        let caught = null;
        try { await api.ratioFetchIndexJson('x.json', 1000); }
        catch (e) { caught = e; }
        assert(caught && /HTTP 404/.test(caught.message), '应抛出最后一个 base 的错误，实际: ' + caught);
    });

    // 变异验证：删掉置顶逻辑 → 行为 2/3 断言翻红
    check('变异验证：删置顶逻辑必须翻红', async () => {
        const snippet = extractRe('RATIO_INDEX_BASES').replace(
            /if \(attempt > 0\) \{\s*ratioIndexPreferredBase = i;[\s\S]*?\}/,
            '/* mutated */');
        assert(!snippet.includes('ratioIndexPreferredBase = i'), '变异注入失败');
        const sandbox = {
            gmFetchJson: (url) => url.includes('jsdelivr') ? Promise.reject(new Error('503')) : Promise.resolve({ ok: 1 }),
            L: () => {},
        };
        vm.createContext(sandbox);
        vm.runInContext(snippet + '\n;globalThis.__fn = ratioFetchIndexJson; globalThis.__st = () => ratioIndexPreferredBase;', sandbox);
        await sandbox.__fn('x.json', 1000);
        assert(sandbox.__st() === 0, '变异后不应置顶（若这里失败说明变异没生效）');
        // 若守卫只做字符串匹配而行为未变，这里的 state 应为 1 —— 用它证伪
        assert(sandbox.__st() !== 1, '变异后 preferred 仍被置顶 → 守卫失效');
    });

    // ============================================================
    // 变异自检：守卫 1 / 1b 必须真的能红（v3.2.0 新增）
    // ============================================================
    // 为什么必须做：v3.1.1 把 @require 换成 Greasyfork 后，旧守卫里「必须含 @2788cfb」
    //   这条**硬编码**断言失配 → 守卫变红。但那不是「守卫抓到了问题」，
    //   而是「守卫与实现耦合过死」。改成形态 + 白名单后，必须证明它仍能抓真的违规。
    function mustFlipRequire(name, mutate, assertFn) {
        check(name, () => {
            const mutated = mutate(SRC);
            assert(mutated !== SRC, '变异未命中（锚点没找到）');
            assertFn(SRC); // 原样本必须绿
            let flipped = false;
            try {
                assertFn(mutated);
            } catch (e) {
                flipped = true;
            }
            assert(flipped, '变异后守卫仍绿 = 恒绿守卫');
        });
    }

    mustFlipRequire('变异A：@require 换成 @main → 钉版守卫翻红',
        s => s.replace(/^\/\/\s*@require\s+\S+$/m,
            '// @require https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@main/libs/sglv-plugin-host.lib.js'),
        assertRequirePinned);

    mustFlipRequire('变异B：Greasyfork 版本号段改成 latest → 钉版守卫翻红',
        s => s.replace('/scripts/608556/2018690/', '/scripts/608556/latest/'),
        assertRequirePinned);

    mustFlipRequire('变异C：@require 换成白名单外的钉版 URL → 白名单守卫翻红',
        s => s.replace(/^\/\/\s*@require\s+\S+$/m,
            '// @require https://cdn.jsdelivr.net/gh/Other/repo@abcdef1234567/libs/host.lib.js'),
        assertRequireWhitelisted);

    // 收尾
    console.log('─'.repeat(50));
    if (failures) {
        console.error('FAIL ' + failures + ' 项');
        process.exit(1);
    }
    console.log('ALL PASS (v2.9.2 remote-hardening)');
    process.exit(0);
})().catch(e => {
    console.error('FATAL', e);
    process.exit(1);
});
