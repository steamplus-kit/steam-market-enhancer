'use strict';
/**
 * v3.6.0 社区补丁合并守卫 —— 交易报价汇总 + 交易栏常驻价格标签 + 货币格式化修复
 *
 * 补丁来源：ScriptCat 反馈 #2309（作者 gyq180）
 *   https://scriptcat.org/zh-CN/script-show-page/7378/issue/2309
 *   https://github.com/gyq180/steam-market-enhancer-patch （基线 3.5.0 / 补丁 3.5.0-patch3）
 *
 * 测什么：
 *   A. 货币格式化出口：数字币种代码必须先归一成字符串代码再进 v_currencyformat
 *      （数字查 g_rgCurrencyData 落空 → fallback 把原始数字拼到金额后 = "0.11 1"）。
 *   B. 交易栏常驻价格标签：CSS 存在 + 贴标函数存在 + 取价复用内部 priceoverview 缓存。
 *   C. 交易报价汇总：件数按物品统计、金额复用格子标签、差额对比保留。
 *   D. 评审修正（本次合并时补的）：汇总金额读标签上的原始分值、面板内容未变不重建、
 *      formatCents 拿不到 code 时不碰原生函数。
 *   E. ★ 变异自检：挖掉关键接线后守卫必须变红（防恒绿）。
 *
 * 零外部依赖，直接 `node test/test-v3.6.0-community-patch.js`。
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
function section(name) { console.log('\n[' + name + ']'); }

/** 抽取函数体（按 `function name(` 起，到下一个顶层 `    }` 收尾） */
function extractFn(src, name) {
    const start = src.indexOf('function ' + name + '(');
    if (start < 0) return '';
    const end = src.indexOf('\n    }', start);
    return end < 0 ? src.slice(start) : src.slice(start, end + 6);
}

// ============================================================
// A. 货币格式化出口
// ============================================================
section('A. 货币格式化：数字币种代码归一');
{
    const norm = extractFn(SRC, 'normalizeCurrencyCode');
    ok(norm.length > 0, 'normalizeCurrencyCode 应存在');
    ok(norm.includes('GetCurrencyCode') || norm.includes('getCurrencyCode'),
        'normalizeCurrencyCode 必须把数字代码转成字符串代码');
    ok(/\^\\d\+\$/.test(norm) || norm.includes("typeof currencyCode === 'number'"),
        'normalizeCurrencyCode 必须识别数字币种代码');

    // 四个出口都不许再把原始数字直接喂给 v_currencyformat
    const symbol = extractFn(SRC, 'getCurrencySymbol');
    ok(symbol.includes('normalizeCurrencyCode(currencyCode)'),
        'getCurrencySymbol 调 v_currencyformat 前必须归一币种代码');
    ok(!/v_currencyformat\(123456,\s*currencyCode\s*\|\|\s*1\)/.test(symbol),
        'getCurrencySymbol 不得退回「currencyCode || 1」直传数字');

    const str = extractFn(SRC, 'formatCentsStr');
    ok(str.includes('normalizeCurrencyCode(currencyCode)'),
        'formatCentsStr 调 v_currencyformat 前必须归一币种代码');

    const cents = extractFn(SRC, 'formatCents');
    ok(!/v_currencyformat\(cents,\s*wi\.wallet_currency\)/.test(cents),
        'formatCents 不得再把数字 wallet_currency 直传 v_currencyformat');
    ok(cents.includes('wi.currency_code'),
        'formatCents 应改用字符串代码 wi.currency_code');

    const al = extractFn(SRC, 'alMoney');
    ok(!/v_currencyformat\(n,\s*getWalletInfo\(\)\.wallet_currency\)/.test(al),
        'alMoney 不得再把数字 wallet_currency 直传 v_currencyformat');
    ok(al.includes('alCurrencyCode()'), 'alMoney 应改用 alCurrencyCode()（字符串代码）');
}

// ============================================================
// B. 交易栏常驻价格标签
// ============================================================
section('B. 交易栏常驻价格标签');
{
    ok(/\.sme-trade-price\{/.test(SRC), '.sme-trade-price 样式应存在');
    ok(/\.sme-trade-price\.sme-na\{/.test(SRC), '无价格占位态样式应存在');
    ok(/\.sme-trade-price\.sme-ref\{/.test(SRC), '参考价区分样式应存在');
    ok(/position:absolute/.test(SRC.split('.sme-trade-price{')[1] || ''),
        '交易栏标签应绝对定位贴在格子底部');

    const label = extractFn(SRC, 'labelTradeSlotItems');
    ok(label.length > 0, 'labelTradeSlotItems 应存在');
    ok(label.includes('#your_slots') && label.includes('#their_slots'),
        '应覆盖双方交易栏');
    ok(label.includes('fetchInvPriceOverview'),
        '取价必须复用内部 priceoverview 缓存通道（不另起请求层）');
    ok(label.includes('sme-trade-price'), '标签类名应为 sme-trade-price');
    ok(label.includes("textContent = '—'"), '取不到价应显示占位「—」');

    // 接线：observer 与首轮初始化都要触发贴标
    const observer = extractFn(SRC, 'setupTradeObserver');
    ok(observer.includes('labelTradeSlotItems'), 'observer 回调必须触发贴标');
    const init = extractFn(SRC, 'initTradeOfferPage');
    ok(init.includes('labelTradeSlotItems'), '初始化必须触发贴标');
}

// ============================================================
// C. 交易报价汇总
// ============================================================
section('C. 交易报价双方价值汇总');
{
    const sum = extractFn(SRC, 'sumTradeOfferAssets');
    ok(sum.includes('root'), 'sumTradeOfferAssets 应接收交易栏容器选择器');
    ok(sum.includes('sme-trade-price'), '金额应复用格子上的价格标签');
    ok(sum.includes('escapeHtml'), '物品名入 HTML 必须转义');
    ok(sum.includes('唯一物品数') && sum.includes('物品总数'), '应给出唯一物品数与物品总数');

    const render = extractFn(SRC, 'renderTradeSide');
    ok(render.includes('trade_offer_sum'), '面板类名应为 trade_offer_sum');
    ok(render.includes('resolveTradeAnchor'), '应走锚点解析');

    const anchor = extractFn(SRC, 'resolveTradeAnchor');
    ok(anchor.includes('.offerheader.left') && anchor.includes('.offerheader.right'),
        '锚点解析应保留 offerheader 兜底');

    const update = extractFn(SRC, 'updateTradeOfferSummary');
    ok(update.includes('你多付') && update.includes('对方多付') && update.includes('双方价值相等'),
        '差额对比三态必须保留');
    ok(update.includes('trade_offer_diff'), '差额节点 id 应保留');
}

// ============================================================
// D. 评审修正
// ============================================================
section('D. 评审修正（本次合并补的）');
{
    // D1：汇总金额优先读标签上的原始分值，避免「格式化文本 → 反解分」取整误差
    const sum = extractFn(SRC, 'sumTradeOfferAssets');
    ok(sum.includes('dataset.cents'), '汇总应优先读标签上的原始分值');
    ok(sum.includes('parsePriceToCents'), '老标签无 dataset 时应回退解析文本');

    const label = extractFn(SRC, 'labelTradeSlotItems');
    ok(label.includes('dataset.cents'), '贴标时应把原始分值挂到标签上');

    // D2：面板内容未变不重建（面板 user-select:text，重建会打断用户选中复制）
    const render = extractFn(SRC, 'renderTradeSide');
    ok(/old\s*&&\s*old\.parentNode\s*===\s*anchor\s*&&\s*old\.__smeSumHtml\s*===\s*sum\.html\)\s*return;/.test(render),
        '面板内容未变时应保留原节点（early-return 必须存在）');
    ok(render.includes('__smeSumHtml = sum.html'), '重建时应记录本次内容指纹');

    // D3：formatCents 拿不到字符串代码时不得把 undefined 喂给原生函数
    const cents = extractFn(SRC, 'formatCents');
    ok(/if\s*\(code\)\s*return\s*unsafeWindow\.v_currencyformat\(cents,\s*code\)/.test(cents),
        'formatCents 必须在 code 为空时跳过原生格式化');

    // D4：补丁自带的并发令牌已随取价改同步而失效，不应留死代码
    ok(!SRC.includes('tradeRunToken'), '同步流程不应残留并发令牌死代码');
}

// ============================================================
// E. 变异自检
// ============================================================
section('E. ★ 变异验证（注入违规 → 断言必须变红）');
{
    // E1：formatCents 退回直传数字 wallet_currency → A 组必须翻红
    {
        const mutated = SRC.replace(
            'if (code) return unsafeWindow.v_currencyformat(cents, code);',
            'return unsafeWindow.v_currencyformat(cents, wi.wallet_currency);'
        );
        ok(mutated !== SRC, 'E1 变异未命中（锚点没找到）');
        const cents = extractFn(mutated, 'formatCents');
        ok(/v_currencyformat\(cents,\s*wi\.wallet_currency\)/.test(cents),
            'E1 变异后 A 组「不得直传数字」断言必须翻红');
    }
    // E2：去掉 formatCents 的 code 守卫 → D3 必须翻红
    {
        const mutated = SRC.replace(
            'if (code) return unsafeWindow.v_currencyformat(cents, code);',
            'return unsafeWindow.v_currencyformat(cents, code);'
        );
        ok(mutated !== SRC, 'E2 变异未命中（锚点没找到）');
        const cents = extractFn(mutated, 'formatCents');
        ok(!/if\s*\(code\)\s*return\s*unsafeWindow\.v_currencyformat\(cents,\s*code\)/.test(cents),
            'E2 变异后 D3 断言必须翻红');
    }
    // E3：汇总改回不读 dataset → D1 必须翻红
    {
        const mutated = SRC.replace("const raw = priceEl.dataset ? priceEl.dataset.cents : '';", "const raw = '';");
        ok(mutated !== SRC, 'E3 变异未命中（锚点没找到）');
        ok(!extractFn(mutated, 'sumTradeOfferAssets').includes('dataset.cents'),
            'E3 变异后 D1 断言必须翻红');
    }
    // E4：贴标改走独立请求（不复用内部缓存通道）→ B 组必须翻红
    {
        const mutated = SRC.replace(
            'fetchInvPriceOverview(String(appid), hashName, true).catch(() => null).then(entry => {',
            'doFetch("https://steamcommunity.com/market/priceoverview/?appid=" + appid).then(entry => {'
        );
        ok(mutated !== SRC, 'E4 变异未命中（锚点没找到）');
        ok(!extractFn(mutated, 'labelTradeSlotItems').includes('fetchInvPriceOverview'),
            'E4 变异后 B 组「复用内部取价通道」断言必须翻红');
    }
    // E5：面板每次都重建 → D2 必须翻红
    {
        const mutated = SRC.replace(
            'if (old && old.parentNode === anchor && old.__smeSumHtml === sum.html) return;',
            ''
        );
        ok(mutated !== SRC, 'E5 变异未命中（锚点没找到）');
        const render = extractFn(mutated, 'renderTradeSide');
        ok(!/old\s*&&\s*old\.parentNode\s*===\s*anchor\s*&&\s*old\.__smeSumHtml\s*===\s*sum\.html\)\s*return;/.test(render),
            'E5 变异后 D2 断言必须翻红');
    }
}

console.log('');
console.log('结果: ' + passed + ' 通过, ' + fails.length + ' 失败');
if (fails.length) {
    console.log('失败项：\n  - ' + fails.join('\n  - '));
    process.exit(1);
}
