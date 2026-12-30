/**
 * v3.7.3 钱包币种修复（sctl 真机发现）：
 * 新版 React /market/history 没有 orderbook 查询，smeSsrWallet 漏读
 * CurrentUserWalletDetails → getWalletInfo 兜底 USD，而明细全是 INR。
 *
 * 守卫：SSR 纯函数 + XLSX 主币种接线 + 变异自检。
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'steam-market-enhancer.user.js'), 'utf8');

function grabFrom(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert.ok(i > 0, '找不到函数: ' + name);
    let depth = 0;
    let started = false;
    for (let j = i; j < src.length; j++) {
        if (src[j] === '{') { depth++; started = true; }
        else if (src[j] === '}') {
            depth--;
            if (started && depth === 0) return src.slice(i, j + 1);
        }
    }
    throw new Error('函数括号不平衡: ' + name);
}

const grabFn = (name) => grabFrom(SRC, name);

function between(a, b) {
    const i = SRC.indexOf(a);
    const j = SRC.indexOf(b, i);
    assert.ok(i > 0 && j > i, '找不到层边界: ' + a);
    return SRC.slice(i, j);
}

const SRR_CODE = [
    grabFn('smeSsrQueries'),
    grabFn('smeSsrFindQuery'),
    grabFn('smeSsrWallet'),
].join('\n');

function walletFrom(queries) {
    const ssr = { renderContext: { queryData: JSON.stringify({ queries }) } };
    return vm.runInNewContext(
        SRR_CODE + '\nsmeSsrWallet(__ssr);',
        { __ssr: ssr, JSON, parseInt, Array },
        { filename: 'ssr-wallet-v372.js' });
}

function walletQuery(currencyCode) {
    return {
        queryKey: ['CurrentUserWalletDetails', 1000000001],
        state: { data: { currency_code: currencyCode, wallet_country_code: 'IN', formatted_balance: '₹814.22' } },
    };
}

const XLSX = between(
    '// ===== v3.7.0 XLSX 纯计算层开始（MH-XLSX-PURE） =====',
    '// ===== v3.7.0 XLSX 纯计算层结束（MH-XLSX-PURE） =====');

// ============================================================

test('[1] 新 React 历史页：CurrentUserWalletDetails 提供钱包币种', () => {
    const w = walletFrom([walletQuery(24)]);
    assert.equal(w.currency, 24, '24=INR');
    assert.equal(w.country, 'IN');
});

test('[2] orderbook 更精确时覆盖钱包币种', () => {
    const w = walletFrom([
        walletQuery(24),
        { queryKey: ['market', 'orderbook', 730, 'AK'], state: { data: { eCurrency: 23 } } },
    ]);
    assert.equal(w.currency, 23);
});

test('[3] 无相关查询时保持 null，不误判', () => {
    const w = walletFrom([{ queryKey: ['AOWarningCookie'], state: { data: null } }]);
    assert.equal(w.currency, null);
});

test('[4] XLSX 汇总/合计用明细主币种，不再无条件 USD', () => {
    assert.match(XLSX, /const sumCur = dominantCur \|\| code/, '主币种计算必须存在');
    assert.match(XLSX, /totalRow\[10\] = \{ v: sumCur/, '合计行币种必须用主币种');
    assert.match(XLSX, /kv\('币种', sumCur\)/, '汇总币种必须用主币种');
});

test('[5] 版本三处同步 v3.10.4', () => {
    assert.match(SRC, /\/\/ @version\s+3\.10\.4/);
    assert.match(SRC, /const VERSION = '3\.10\.4';/);
});

test('[6] 变异自检：去掉 SSR 钱包解析或主币种接线，守卫必须变红', () => {
    const badSsr = SRC.replace("['CurrentUserWalletDetails']", "['__none__']");
    assert.notEqual(badSsr, SRC, 'SSR 变异锚点应命中');
    const mutantCode = ['smeSsrQueries', 'smeSsrFindQuery', 'smeSsrWallet']
        .map((n) => grabFrom(badSsr, n)).join('\n');
    const w = vm.runInNewContext(
        mutantCode + '\nsmeSsrWallet(__ssr);',
        { __ssr: { renderContext: { queryData: JSON.stringify({ queries: [walletQuery(24)] }) } }, JSON, parseInt, Array },
        { filename: 'mutant-v372.js' });
    assert.equal(w.currency, null, '去掉钱包查询后币种丢失（证明解析确实生效）');

    const badXlsx = SRC.replace("kv('币种', sumCur)", "kv('币种', code)");
    assert.notEqual(badXlsx, SRC, 'XLSX 变异锚点应命中');
    assert.ok(!/kv\('币种', sumCur\)/.test(badXlsx), '去掉主币种后接线断言必须翻红');
});
