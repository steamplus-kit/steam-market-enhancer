'use strict';
/**
 * @require 钉版内容等价核验（**联网**，按需跑，不进默认门禁）
 *
 * 跑法：node test/verify-require-pinning.live.js
 *
 * 为什么单独一个联网脚本：
 *   离线门禁（test/test-v2.9.2-remote-hardening.js）只管「形态安全」——
 *   禁 @main / jsDelivr 必须钉 commit / Greasyfork 必须钉版本号 / 必须在已知白名单里。
 *   但**换源之后两个源的内容是否还等价**，离线测不了（要真下载）。
 *   v3.1.1 换源时就是靠人工比对发现的：Greasyfork /2018690/ 与 jsDelivr @2788cfb
 *   两份内容**只差一个结尾换行**（md5 6efd4d11… vs 0123a989…，2026-12-03 实测）。
 *
 * 换 @require 源的流程（别跳步）：
 *   1. 改脚本头的 @require；
 *   2. 跑本脚本 → 两源 MD5 必须一致（或差异必须被逐行解释）；
 *   3. 把新 URL 加进 test/test-v2.9.2-remote-hardening.js 的 KNOWN_PINNED_REQUIRES；
 *   4. 跑 `node test/run-all.js` 全量门禁。
 *
 * 退出码：0 = 等价（或差异已解释并记录）；1 = 不等价 / 下载失败。
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCRIPT_PATH = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

// 两个已知来源：当前使用的 Greasyfork 版本钉版 + 历史 jsDelivr 钉 commit
const SOURCES = [
    {
        name: 'Greasyfork（当前 @require）',
        url: 'https://update.greasyfork.org/scripts/608556/2018690/SGLV%20Plugin%20Host%20%28Shared%20Library%29.js',
    },
    {
        name: 'jsDelivr（钉 commit）',
        url: 'https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@2788cfb/libs/sglv-plugin-host.lib.js',
    },
];

// 已知可忽略的差异：结尾换行（实测两源唯一差异）
function normalize(text) {
    return text.replace(/\s+$/, '');
}

async function fetchText(url) {
    const res = await fetch(url, {
        headers: { 'User-Agent': 'steam-market-enhancer/verify-require-pinning' },
        redirect: 'follow',
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
    return await res.text();
}

(async () => {
    const scriptRequires = (SRC.match(/^\/\/\s*@require\s+\S+$/gm) || [])
        .map(line => line.replace(/^\/\/\s*@require\s+/, '').trim());
    console.log('脚本头 @require：');
    scriptRequires.forEach(u => console.log('  · ' + u));

    if (!scriptRequires.some(u => u.includes('greasyfork.org'))) {
        console.error('\n✗ 脚本头没有 Greasyfork 钉版 @require —— 本脚本针对当前钉版形态，请先确认换源流程');
        process.exit(1);
    }

    const bodies = [];
    for (const s of SOURCES) {
        try {
            const text = await fetchText(s.url);
            const md5 = crypto.createHash('md5').update(text).digest('hex');
            bodies.push({ ...s, text, md5 });
            console.log('\n' + s.name);
            console.log('  · ' + s.url);
            console.log('  · 字节 ' + Buffer.byteLength(text) + ' · md5 ' + md5);
        } catch (e) {
            console.error('\n✗ ' + s.name + ' 下载失败：' + e.message);
            process.exit(1);
        }
    }

    const [a, b] = bodies;
    const na = normalize(a.text);
    const nb = normalize(b.text);

    console.log('\n─── 判定 ───');
    if (a.md5 === b.md5) {
        console.log('✅ 两源逐字节一致（md5 相同）');
        process.exit(0);
    }
    if (na === nb) {
        console.log('✅ 两源内容等价（仅结尾换行差异）—— md5 ' + a.md5 + ' vs ' + b.md5);
        process.exit(0);
    }
    console.error('✗ 两源内容不一致（超出结尾换行差异）');
    console.error('  ' + a.name + ' md5 ' + a.md5 + '（' + Buffer.byteLength(a.text) + ' 字节）');
    console.error('  ' + b.name + ' md5 ' + b.md5 + '（' + Buffer.byteLength(b.text) + ' 字节）');
    console.error('  → 换源引入了行为变化，必须逐行解释后重跑本脚本');
    process.exit(1);
})().catch(e => {
    console.error('FATAL', e);
    process.exit(1);
});
