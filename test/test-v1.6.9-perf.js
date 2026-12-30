/**
 * v1.6.9 性能治理回归测试（SME 市场增强）
 *
 * 覆盖两项改动：
 *   1. 订单深度滑杆尾沿节流（debounce）
 *      - 拖动期间不执行、停手后只执行一次、取到的是最终值
 *      - cancel() 能取消挂起的调用（防止面板重建后写进脱离文档的 DOM）
 *   2. 订单簿行 content-visibility 降级
 *      - 规则存在且作用域限定在 .sme-order-section
 *      - 绝不触碰 .sme-mh-table（表格元素不适用，且其 th 用 position:sticky）
 *      - contain-intrinsic-size 必须带 auto 前缀（否则高度估算永不更新）
 *
 * 用法：node steam-market-enhancer/test/test-v1.6.9-perf.js
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '../steam-market-enhancer.user.js');
const src = fs.readFileSync(SRC, 'utf8');

let pass = 0, fail = 0;
function check(name, cond, extra) {
    if (cond) { pass++; console.log('PASS ' + name); }
    else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}

// ---------- 1. 从真实源码切出 debounce ----------
const dStart = src.indexOf('function debounce(fn, delay = 120)');
const dEnd = src.indexOf('function h(tag, props = {}, children = [])');
check('extract: debounce 源码可定位', dStart > 0 && dEnd > dStart, `start=${dStart} end=${dEnd}`);
const debounceSrc = src.slice(dStart, dEnd);

// 用同步可控的假定时器验证语义
function makeDebounce(fakeSetTimeout) {
    const factory = new Function('setTimeout', 'clearTimeout',
        debounceSrc + '\n;return debounce;');
    return factory(fakeSetTimeout.set, fakeSetTimeout.clear);
}

function fakeClock() {
    let now = 0, seq = 0;
    const timers = new Map();
    return {
        set(fn, delay) { const id = ++seq; timers.set(id, { fn, at: now + delay }); return id; },
        clear(id) { timers.delete(id); },
        tick(ms) {
            now += ms;
            for (const [id, t] of Array.from(timers)) {
                if (t.at <= now) { timers.delete(id); t.fn(); }
            }
        },
        pending() { return timers.size; },
    };
}

// (a) 40 次连续触发 → 停手后只执行 1 次
{
    const clk = fakeClock();
    const debounce = makeDebounce(clk);
    let calls = 0, lastArg = null;
    const fn = debounce((v) => { calls++; lastArg = v; }, 120);

    for (let lv = 5; lv <= 200; lv += 5) fn(lv);   // 模拟一次拖动的 40 个 input 事件
    check('debounce: 无执行发生在拖动过程中', calls === 0, 'calls=' + calls);
    check('debounce: 仅保留一个挂起定时器', clk.pending() === 1, 'pending=' + clk.pending());

    clk.tick(119);
    check('debounce: 120ms 未到不触发', calls === 0, 'calls=' + calls);
    clk.tick(1);
    check('debounce: 120ms 到点触发一次', calls === 1, 'calls=' + calls);
    check('debounce: 取到的是最终值而非首个值', lastArg === 200, 'lastArg=' + lastArg);
}

// (b) 连续两次拖动之间应各自触发一次
{
    const clk = fakeClock();
    const debounce = makeDebounce(clk);
    let calls = 0;
    const fn = debounce(() => { calls++; }, 120);
    fn(1); clk.tick(130);
    fn(2); clk.tick(130);
    check('debounce: 两次独立拖动触发两次', calls === 2, 'calls=' + calls);
}

// (c) cancel 取消挂起调用
{
    const clk = fakeClock();
    const debounce = makeDebounce(clk);
    let calls = 0;
    const fn = debounce(() => { calls++; }, 120);
    fn(1);
    check('debounce: cancel 存在且可调用', typeof fn.cancel === 'function');
    fn.cancel();
    clk.tick(200);
    check('debounce: cancel 后不再执行（防止写入脱离文档的 DOM）', calls === 0, 'calls=' + calls);
}

// (d) this 绑定（wrapped 需透传调用上下文）
{
    const clk = fakeClock();
    const debounce = makeDebounce(clk);
    const obj = {
        v: 7, seen: null,
        run() {
            // 注意：必须调用返回的 wrapper，且用 .call(obj) 才能验证 this 透传
            debounce(function () { this.seen = this.v; }, 10).call(this);
        },
    };
    obj.run();
    clk.tick(20);
    check('debounce: this 上下文透传', obj.seen === 7, 'seen=' + obj.seen);
}

// ---------- 2. 滑杆接入点 ----------
{
    const sliderIdx = src.indexOf("slider.addEventListener('input'");
    check('slider: input 监听存在', sliderIdx > 0);
    const seg = src.slice(sliderIdx - 500, sliderIdx + 400);
    check('slider: 已接入 debounce 而非直接 renderLists',
        /applyLevels\(\)/.test(seg) && /debounce\(/.test(seg),
        seg.slice(0, 120));
    check('slider: 节流回调内有 isConnected 守卫',
        /!listWrap\.isConnected/.test(seg));
    check('slider: 档位文本即时反馈（不等待节流）',
        /levelsVal\.textContent\s*=\s*state\.levels/.test(src.slice(sliderIdx, sliderIdx + 400)));
}

// ---------- 3. content-visibility CSS ----------
{
    const cvIdx = src.indexOf('.sme-order-section .sme-order-row{content-visibility:auto');
    check('css: 订单簿行降级规则存在', cvIdx > 0);

    const rule = src.slice(cvIdx, src.indexOf('}', cvIdx) + 1);
    check('css: 使用 auto 而非 hidden（保留可搜索性）',
        /content-visibility:auto/.test(rule) && !/content-visibility:hidden/.test(rule), rule);
    check('css: contain-intrinsic-size 带 auto 前缀（浏览器自行记忆真实高度）',
        /contain-intrinsic-size:auto/.test(rule), rule);
    check('css: 估算值与既有 min-height:22px 对齐',
        /22px/.test(rule), rule);
    check('css: 作用域限定 .sme-order-section',
        /^\.sme-order-section \.sme-order-row/.test(rule.trim()));

    // 表格元素禁用 content-visibility，且其 th 用 sticky —— 必须未被波及。
    // 先剥掉注释再断言，否则会被我们自己写的说明文字误命中。
    const codeOnly = src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
    check('css: 未对 .sme-mh-table 施加 content-visibility（表格禁用且 th 为 sticky）',
        !/\.sme-mh-table[^{]*\{[^}]*content-visibility/.test(codeOnly),
        '检测到对 mh-table 的 content-visibility');
    check('css: 市场历史表头仍是 position:sticky（未被破坏）',
        /\.sme-mh-table th\{[\s\S]*?position:sticky/.test(codeOnly));
}

// ---------- 4. 版本 ----------
// 断言写成硬编码版本号会在每次升版后失效（v1.9.0 起就一直红着），
// 改成语义化比较：只要求不低于 1.8.0，以后升版不会再假失败。
{
    const m = /^\/\/ @version\s+(\d+)\.(\d+)\.(\d+)/m.exec(src);
    const ver = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    const ge = (a, b) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] >= b[2])));
    check('version: 已升至 1.8.0 及以上', ge(ver, [1, 8, 0]), `当前 ${ver.join('.')}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
