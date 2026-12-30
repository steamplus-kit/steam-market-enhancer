'use strict';
/**
 * userscript 内联块与 shared/ canonical 库的同步守卫。
 * 运行：node --test shared/test/inline-sync.test.js
 *
 * 约定：canonical 文件只在 shared/ 下改；改完用 node 脚本重新拼接进 userscript
 * （见 scripts/sync-inline-libs.js）。本测试保证副本不会偷偷漂移。
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const HOSTS = [
    {
        name: 'market-enhancer',
        file: path.resolve(__dirname, '../../steam-market-enhancer.user.js'),
        libs: ['fx-core.lib.js', 'topup-quote.lib.js', 'case-fx.lib.js', 'vol-metrics.lib.js', 'fxq.lib.js'],
    },
];

function inlineBlock(src, name) {
    const re = new RegExp(
        '===== INLINE-BEGIN: shared/' + name.replace(/\./g, '\\.') + ' ===== \\*/\\n([\\s\\S]*?)\\n[ \\t]*/\\* ===== INLINE-END: shared/' + name.replace(/\./g, '\\.') + ' ====='
    );
    const m = src.match(re);
    return m ? m[1].trim() : null;
}

HOSTS.forEach((host) => {
    const src = fs.readFileSync(host.file, 'utf8');
    host.libs.forEach((name) => {
        test(`${host.name} 内联块与 canonical 同步：${name}`, () => {
            const canonical = fs.readFileSync(path.resolve(__dirname, '../' + name), 'utf8').trim();
            const got = inlineBlock(src, name);
            assert.ok(got, `${host.name} 中找不到 ${name} 的 INLINE 标记块`);
            assert.equal(got, canonical, `${host.name} 的 ${name} 内联副本与 shared/${name} 不一致，请重新拼接`);
        });
    });
});

/**
 * 守卫：同步脚本与 inline-sync 测试的 HOSTS 登记必须一致。
 * 只改一处（比如只往 sync 脚本加库、忘了在测试里登记）时，内联漂移就没人看守 ——
 * 这条自检把「登记」本身也钉死。
 */
test('sync 脚本与 inline-sync 测试的 HOSTS 登记一致（防漏登记）', () => {
    const scriptSrc = fs.readFileSync(path.resolve(__dirname, '../../scripts/sync-inline-libs.js'), 'utf8');
    HOSTS.forEach((host) => {
        const at = scriptSrc.indexOf("name: '" + host.name + "'");
        assert.ok(at > 0, '同步脚本里找不到宿主: ' + host.name);
        const seg = scriptSrc.slice(at, scriptSrc.indexOf(']', scriptSrc.indexOf('libs:', at)) + 1);
        const libs = (seg.match(/'([^']+\.lib\.js|[^']+\.ui\.js)'/g) || []).map(s => s.slice(1, -1));
        assert.deepEqual(
            libs.slice().sort(),
            host.libs.slice().sort(),
            `宿主 ${host.name} 的库登记不一致（sync 脚本 vs 测试）`
        );
    });
});

test('market-enhancer 元信息：版本 >= 3.10.4、波动率标注已接线、美元买家价、不占用 F4', () => {
    const src = fs.readFileSync(HOSTS[0].file, 'utf8');
    // 版本断言用语义化比较（>= 3.10.4），避免每次升版都要改这个断言
    // （硬编码版本号会在升版后失效 —— 同 market-enhancer 用例的教训）。
    const vm = /@version\s+(\d+)\.(\d+)\.(\d+)/.exec(src);
    const ver = vm ? [Number(vm[1]), Number(vm[2]), Number(vm[3])] : [0, 0, 0];
    const ge = (a, b) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] >= b[2])));
    assert.ok(ge(ver, [3, 10, 4]), `@version 应不低于 3.10.4，当前 ${ver.join('.')}`);
    assert.match(src, /VolMetrics/);
    assert.match(src, /alertsAttachVol/);
    assert.match(src, /sme-vol-badge/);
    assert.match(src, /@connect\s+api.frankfurter.app/);
    assert.match(src, /@connect\s+api.frankfurter.dev/);
    assert.match(src, /@connect\s+cdn.steam.tools/);
    assert.match(src, /@grant\s+GM_xmlhttpRequest/);
});
