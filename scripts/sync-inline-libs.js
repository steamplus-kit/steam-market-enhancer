#!/usr/bin/env node
'use strict';
/**
 * 把 shared/ 下的 canonical 库重新内联进本仓 userscript 的 INLINE 标记块。
 *
 * 为什么需要这个脚本：
 *   shared/*.lib.js 是唯一事实源，插件里靠
 *   `/* ===== INLINE-BEGIN: shared/xxx ===== *\/`
 *   标记块放一份**逐字节相同**的副本（由 shared/test/inline-sync.test.js 守卫）。
 *   以前改完库要手工拼，迟早漏 —— 本脚本把「改库 → 重新内联 → 跑守卫」变成一条命令。
 *
 * 用法：
 *   node scripts/sync-inline-libs.js            # 同步 + 校验
 *   node scripts/sync-inline-libs.js --check    # 只校验，不写入（不一致则退出码 1）
 *
 * 约定：
 *   · canonical 文件只在 shared/ 下改
 *   · 插件里标记块之间的内容必须与 canonical 逐字节相同（trim 后）
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SHARED = path.join(ROOT, 'shared');

/** 需要内联的主机文件 → 它内联的库列表 */
const HOSTS = [
    {
        name: 'market-enhancer',
        file: path.join(ROOT, 'steam-market-enhancer.user.js'),
        libs: ['fx-core.lib.js', 'topup-quote.lib.js', 'case-fx.lib.js', 'vol-metrics.lib.js', 'fxq.lib.js'],
    },
];

const CHECK_ONLY = process.argv.includes('--check');

function beginMarker(lib) {
    return `/* ===== INLINE-BEGIN: shared/${lib} ===== */`;
}
function endMarker(lib) {
    return `/* ===== INLINE-END: shared/${lib} ===== */`;
}

/**
 * 在 src 里找到 [beginMarker, endMarker] 的整块（含标记行），返回 {start, end, indent, content}
 * content 是两标记行之间的原始文本（不含换行）。
 */
function findBlock(src, lib) {
    const b = beginMarker(lib);
    const e = endMarker(lib);
    const bi = src.indexOf(b);
    if (bi === -1) return null;
    // 标记行必须整行出现（前面只有空白）
    const lineStart = src.lastIndexOf('\n', bi) + 1;
    const indent = src.slice(lineStart, bi);
    if (indent.trim() !== '') return null;

    const ei = src.indexOf(e, bi + b.length);
    if (ei === -1) return null;
    const eLineStart = src.lastIndexOf('\n', ei) + 1;
    const eIndent = src.slice(eLineStart, ei);
    if (eIndent.trim() !== '') return null;

    const contentStart = bi + b.length + 1;   // 跳过标记行后的换行
    const contentEnd = ei > 0 && src[ei - 1] === '\n' ? ei - 1 : ei;
    return {
        start: lineStart,
        end: ei + e.length,
        indent,
        content: src.slice(contentStart, contentEnd),
    };
}

/** 把块内容替换成 canonical（trim 后逐字节一致） */
function spliceBlock(src, lib, canonical) {
    const blk = findBlock(src, lib);
    if (!blk) return null;
    const replacement =
        blk.indent + beginMarker(lib) + '\n' +
        canonical.trim() + '\n' +
        blk.indent + endMarker(lib);
    return src.slice(0, blk.start) + replacement + src.slice(blk.end);
}

let changed = 0;
let problems = 0;

for (const host of HOSTS) {
    if (!fs.existsSync(host.file)) {
        console.error(`✗ ${host.name}: 文件不存在 ${host.file}`);
        problems++;
        continue;
    }
    let src = fs.readFileSync(host.file, 'utf8');
    const hostChanges = [];

    for (const lib of host.libs) {
        const libPath = path.join(SHARED, lib);
        if (!fs.existsSync(libPath)) {
            console.error(`✗ ${host.name}: 找不到 canonical 库 shared/${lib}`);
            problems++;
            continue;
        }
        const canonical = fs.readFileSync(libPath, 'utf8');

        if (findBlock(src, lib) === null) {
            // 标记块不存在 → 首次内联：插到**最后一个**已有 INLINE-END 之后，保持库顺序稳定
            const re = /^[ \t]*\/\* ===== INLINE-END: shared\/[^\n]*?\*\/[ \t]*$/gm;
            let last = null;
            let m;
            while ((m = re.exec(src)) !== null) last = m;
            if (!last) {
                console.error(`✗ ${host.name}: 找不到任何 INLINE-END 标记，无法插入 ${lib}`);
                problems++;
                continue;
            }
            const insertAt = last.index + last[0].length;
            const indent = (last[0].match(/^[ \t]*/) || [''])[0];
            const block =
                '\n\n' + indent + beginMarker(lib) + '\n' +
                canonical.trim() + '\n' +
                indent + endMarker(lib);
            src = src.slice(0, insertAt) + block + src.slice(insertAt);
            hostChanges.push(lib + '(新增)');
            continue;
        }

        const blk = findBlock(src, lib);
        if (blk.content.trim() !== canonical.trim()) {
            const next = spliceBlock(src, lib, canonical);
            if (next === null) {
                console.error(`✗ ${host.name}: 替换 ${lib} 失败`);
                problems++;
                continue;
            }
            src = next;
            hostChanges.push(lib);
        }
    }

    if (hostChanges.length) {
        changed++;
        if (CHECK_ONLY) {
            console.error(`✗ ${host.name}: 内联副本落后 → ${hostChanges.join(', ')}（请跑同步脚本）`);
            problems++;
        } else {
            fs.writeFileSync(host.file, src, 'utf8');
            console.log(`✓ ${host.name}: 已同步 ${hostChanges.join(', ')}`);
        }
    } else {
        console.log(`· ${host.name}: 内联副本已是最新`);
    }
}

if (CHECK_ONLY && problems) {
    console.error('\n内联副本与 shared/ 不一致');
    process.exit(1);
}
console.log(changed ? `\n同步完成：${changed} 个插件` : '\n全部已是最新');
