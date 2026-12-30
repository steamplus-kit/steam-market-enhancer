/**
 * SME 挂刀比价 · 浏览器端到端验证脚本（一次性复现「挂刀详情加载不出来」）
 *
 * 用法：
 *   node steam-market-enhancer/test/verify-ratio-in-browser.js
 *   SME_CHROMIUM="C:\path\to\chrome.exe" node ...    # 指定浏览器
 *   SME_SCRIPT="...\before.user.js" node ...          # 指定被测脚本（默认仓库当前版本）
 *
 * 它做什么：
 *   1. 起一个隔离 Chromium（不碰你日常浏览器），打开 Steam 市场详情页
 *   2. 用 CDP 把 **GM_* 垫片 + 仓库里那份真实 .user.js** 注入页面
 *   3. GM_xmlhttpRequest 由 Node 代发（等价脚本猫扩展后台发请求，不受 Steam 的 CSP 限制）
 *   4. 点开「挂刀比价」标签页，输出渲染结果 / 关键请求 URL / console / 未捕获异常 / 截图
 *
 * 为什么需要它：Steam 把详情页 URL 302 成哈希 slug 后，只有真浏览器里跑一遍才能确认
 * 「取到的 market_hash_name 是不是规范名」「第三方平台报价能不能出来」。
 *
 * 浏览器从哪来（按顺序找）：
 *   ① 环境变量 SME_CHROMIUM
 *   ② Playwright 下载的 Chromium（%LOCALAPPDATA%\ms-playwright\chromium-*\chrome-win64\chrome.exe）
 *   ③ 系统安装的 Chrome（注意：Chrome 136+ 默认数据目录禁开远程调试，这里用隔离 profile 无碍）
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const HERE = __dirname;
const REPO = path.resolve(HERE, '..', '..');
const SCRIPT = process.env.SME_SCRIPT || path.join(REPO, 'steam-market-enhancer', 'steam-market-enhancer.user.js');
const OUT = path.join(REPO, '.tmp', 'sme-verify');
const PORT = Number(process.env.SME_CDP_PORT || 9333);
const PROFILE = path.join(REPO, '.tmp', 'chromium-sme-verify');
const TARGET_URL = process.env.SME_TARGET_URL
    || 'https://steamcommunity.com/market/listings/730/%E2%98%85%20Karambit%20%7C%20Fade%20(Factory%20New)';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** 找一个可用的 Chromium */
function findChromium() {
    if (process.env.SME_CHROMIUM) return process.env.SME_CHROMIUM;
    const pw = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
    if (fs.existsSync(pw)) {
        const dir = fs.readdirSync(pw).find(d => /^chromium-\d+$/.test(d));
        if (dir) {
            const p = path.join(pw, dir, 'chrome-win64', 'chrome.exe');
            if (fs.existsSync(p)) return p;
        }
    }
    for (const p of [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ]) if (fs.existsSync(p)) return p;
    throw new Error('找不到 Chromium：装 Playwright 的 Chromium，或用 SME_CHROMIUM 指定 chrome.exe');
}

// ---------------- GM_* 垫片 ----------------
const PRELUDE = `
var __gmStore = {};
var __gmSeq = 0;
var __gmPending = {};
window.__gmXhrResolve = function(id, ok, payload){
  var p = __gmPending[id]; if (!p) return;
  delete __gmPending[id];
  if (ok) { if (p.onload) p.onload(payload); }
  else { if (p.onerror) p.onerror(new Error((payload && payload.message) || 'Network error')); }
};
function GM_addStyle(css){ try { var s=document.createElement('style'); s.textContent=css; (document.head||document.documentElement).appendChild(s); } catch(e){} }
function GM_getValue(k, d){ return Object.prototype.hasOwnProperty.call(__gmStore, k) ? __gmStore[k] : d; }
function GM_setValue(k, v){ __gmStore[k]=v; }
function GM_deleteValue(k){ delete __gmStore[k]; }
var unsafeWindow = window;
var GM_info = { script: { version: 'dev', name: 'Steam 社区市场增强', namespace: 'steam-market-enhancer' }, scriptHandler: 'verify-harness', version: 'dev' };
// GM_xmlhttpRequest 垫片：真正发请求的是 Node（等价扩展后台 fetch，不受页面 CSP 约束）
function GM_xmlhttpRequest(o){
  var id = 'x' + (++__gmSeq);
  __gmPending[id] = { onload: o.onload, onerror: o.onerror, ontimeout: o.ontimeout };
  try {
    window.__gmXhrCall(JSON.stringify({ id: id, url: o.url, method: o.method || 'GET', headers: o.headers || {}, data: (o.data === undefined || o.data === null) ? null : String(o.data), timeout: o.timeout || 0 }));
  } catch (e) {
    delete __gmPending[id];
    if (o.onerror) o.onerror(e);
  }
}
`;

// ---------------- 极简 CDP 客户端 ----------------
class Cdp {
    constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = []; }
    static async attach(wsUrl) {
        const ws = new WebSocket(wsUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        const c = new Cdp(ws);
        ws.onmessage = (ev) => {
            const msg = JSON.parse(ev.data);
            if (msg.id && c.pending.has(msg.id)) {
                const { res, rej } = c.pending.get(msg.id);
                c.pending.delete(msg.id);
                msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
            } else if (msg.method) {
                c.handlers.forEach(h => { try { h(msg); } catch (e) {} });
            }
        };
        return c;
    }
    send(method, params = {}) {
        const id = ++this.id;
        return new Promise((res, rej) => {
            this.pending.set(id, { res, rej });
            this.ws.send(JSON.stringify({ id, method, params }));
            setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout: ' + method)); } }, 60000);
        });
    }
    async eval(expression, awaitPromise = true) {
        const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error('eval threw: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
        return r.result && r.result.value;
    }
}

(async () => {
    const chromium = findChromium();
    console.log('浏览器:', chromium);
    console.log('被测脚本:', SCRIPT);
    fs.mkdirSync(OUT, { recursive: true });
    try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
    fs.mkdirSync(PROFILE, { recursive: true });

    const chrome = spawn(chromium, [
        `--user-data-dir=${PROFILE}`,
        `--remote-debugging-port=${PORT}`,
        '--no-first-run', '--no-default-browser-check',
        '--disable-web-security',       // 配合 Node 侧 GM_xhr 代理，不受页面 CSP 约束
        TARGET_URL,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    chrome.stderr.on('data', () => {});

    // 等 CDP 就绪
    let list = null;
    for (let i = 0; i < 40; i++) {
        try {
            list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
            if (list.some(t => t.type === 'page')) break;
        } catch (e) {}
        await sleep(500);
    }

    // 逐个 page target 实探 location.href（target 里的 url 字段可能过期）
    let page = null, cdp = null;
    for (const t of (list || []).filter(x => x.type === 'page')) {
        let probe;
        try { probe = await Cdp.attach(t.webSocketDebuggerUrl); } catch (e) { continue; }
        try {
            const href = await probe.eval('location.href');
            console.log('  probe target ->', String(href).slice(0, 110));
            if (String(href).includes('steamcommunity.com')) { page = t; cdp = probe; break; }
        } catch (e) {}
    }
    if (!page) {
        console.log('新建标签页打开市场详情页');
        let created;
        try { created = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(TARGET_URL)}`, { method: 'PUT' })).json(); }
        catch (e) { created = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(TARGET_URL)}`)).json(); }
        page = created; cdp = await Cdp.attach(page.webSocketDebuggerUrl);
        await sleep(7000);
    }
    if (!page || !cdp) { console.log('NO PAGE TARGET'); process.exit(1); }

    const consoleMsgs = [], exceptions = [], reqUrls = [];
    cdp.handlers.push(msg => {
        if (msg.method === 'Runtime.consoleAPICalled') {
            const args = (msg.params.args || []).map(a => {
                if (a.value !== undefined) return String(a.value);
                if (a.preview) return a.preview.description || (a.preview.properties && a.preview.properties.map(p => p.name + '=' + p.value).join(',')) || a.type;
                return a.description || a.type;
            });
            consoleMsgs.push({ type: msg.params.type, text: args.join(' ') });
        } else if (msg.method === 'Runtime.exceptionThrown') {
            exceptions.push(msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || msg.params.exceptionDetails.text);
        } else if (msg.method === 'Network.requestWillBeSent') {
            const u = msg.params.request.url;
            if (/pricehistory|priceoverview|market-ratio-index|buff\.163|youpin898/i.test(u)) reqUrls.push(u);
        }
    });

    // GM_xmlhttpRequest 代理：请求由 Node 发出（等价脚本猫扩展后台，不受页面 CSP 约束）
    await cdp.send('Runtime.addBinding', { name: '__gmXhrCall' });
    cdp.handlers.push(async msg => {
        if (msg.method !== 'Runtime.bindingCalled' || msg.params.name !== '__gmXhrCall') return;
        let job;
        try { job = JSON.parse(msg.params.payload); } catch (e) { return; }
        const reply = (ok, payload) => cdp.send('Runtime.evaluate', {
            expression: `window.__gmXhrResolve(${JSON.stringify(job.id)}, ${ok}, ${JSON.stringify(payload)})`,
            returnByValue: true,
        }).catch(() => {});
        try {
            const headers = { 'User-Agent': UA, 'Accept': '*/*' };
            if (job.headers) Object.keys(job.headers).forEach(k => {
                if (/^referer$/i.test(k)) headers['Referer'] = job.headers[k];
                else if (/^content-type$/i.test(k)) headers['Content-Type'] = job.headers[k];
                else headers[k] = job.headers[k];
            });
            const init = { method: (job.method || 'GET').toUpperCase(), headers };
            if (job.data) init.body = job.data;
            const res = await fetch(job.url, init);
            const txt = await res.text();
            console.log('  [GM_xhr]', res.status, String(job.url).slice(0, 120), 'len=' + txt.length);
            await reply(true, { status: res.status, responseText: txt, response: txt, finalUrl: res.url });
        } catch (e) {
            console.log('  [GM_xhr 失败]', String(job.url).slice(0, 110), e.message);
            await reply(false, { message: e.message });
        }
    });

    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Page.enable');

    for (let i = 0; i < 60; i++) {
        const st = await cdp.eval('document.readyState');
        if (st === 'complete') break;
        await sleep(500);
    }
    await sleep(1500);

    const src = fs.readFileSync(SCRIPT, 'utf8');
    console.log('注入脚本（字符数）:', src.length);
    const inj = await cdp.eval(`(function(){ try { ${PRELUDE}\n${src}\n; return 'INJECTED'; } catch (e) { return 'INJECT_ERROR: ' + (e && e.stack || e); } })()`, false);
    console.log('注入结果:', String(inj).slice(0, 300));

    let tabExists = false;
    for (let i = 0; i < 50; i++) {
        await sleep(500);
        const r = await cdp.eval(`(function(){ return JSON.stringify({tab: !!document.querySelector('#sme-tab-ratio'), url: location.href}); })()`);
        try { if (JSON.parse(r).tab) { tabExists = true; console.log('「挂刀比价」标签页就绪:', r); break; } } catch (e) {}
    }
    if (!tabExists) console.log('!! 挂刀比价标签页未出现（检查 crossPlatformQuote 开关 / appid 是否 730、570）');

    await cdp.eval(`(function(){ var t=document.querySelector('#sme-tab-ratio'); if(t){ t.click(); return 'clicked'; } return 'no-tab'; })()`, false);

    for (let i = 0; i < 45; i++) {
        await sleep(1000);
        const txt = await cdp.eval(`(function(){ var p=document.querySelector('#sme-pane-ratio'); return p ? p.innerText : ''; })()`);
        if (txt && !/拉取中/.test(txt)) break;
    }

    // 面板可能被重新渲染（presentListingPanel 会重建整个面板，把之前点的标签页丢掉），
    // 所以循环重试点标签，直到比价面板真的有尺寸（可见）为止
    for (let i = 0; i < 12; i++) {
        const st = await cdp.eval(`(function(){
            var p = document.querySelector('#sme-pane-ratio');
            var vis = p && p.offsetWidth > 100 && p.offsetHeight > 20;
            return JSON.stringify({vis: !!vis, w: p ? p.offsetWidth : 0, h: p ? p.offsetHeight : 0});
        })()`);
        let o = {};
        try { o = JSON.parse(st); } catch (e) {}
        if (o.vis) { console.log('比价面板可见:', st); break; }
        await cdp.eval(`(function(){ var t=document.querySelector('#sme-tab-ratio'); if(t) t.click(); return 'reclick'; })()`, false);
        await sleep(900);
    }

    const info = await cdp.eval(`(function(){
        var p = document.querySelector('#sme-pane-ratio');
        return JSON.stringify({
            href: location.href,
            hasTable: !!(p && p.querySelector('.sme-ratio-table')),
            err: p && p.querySelector('.sme-ratio-err') ? p.querySelector('.sme-ratio-err').innerText : null,
            rows: p ? Array.from(p.querySelectorAll('.sme-ratio-table tbody tr')).map(tr => tr.innerText.replace(/\\s+/g,' ')) : []
        });
    })()`);
    console.log('\n===== 渲染结果 =====\n' + info);

    console.log('\n===== 关键请求 URL =====');
    [...new Set(reqUrls)].forEach(u => console.log('  ' + decodeURIComponent(u).slice(0, 180)));

    console.log('\n===== 控制台（SME） =====');
    consoleMsgs.filter(m => /SME|市场增强/i.test(m.text)).forEach(m => console.log(`[${m.type}] ${m.text.slice(0, 300)}`));
    console.log('\n===== 未捕获异常 =====\n' + (exceptions.length ? exceptions.join('\n---\n').slice(0, 1200) : '(无)'));

    try {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        const p = path.join(OUT, 'ratio-pane.png');
        fs.writeFileSync(p, Buffer.from(shot.data, 'base64'));
        console.log('\n整页截图:', p);
    } catch (e) { console.log('截图失败', e.message); }

    // 比价面板特写（滚到面板再按元素区域截）
    try {
        const rect = await cdp.eval(`(function(){
            var p = document.querySelector('#sme-pane-ratio');
            if (!p) return null;
            p.scrollIntoView({block:'center'});
            var r = p.getBoundingClientRect();
            // Page.captureScreenshot 的 clip 用的是文档坐标（不是视口坐标）
            var x = r.left + window.scrollX, y = r.top + window.scrollY;
            return JSON.stringify({x: Math.max(0, x-8), y: Math.max(0, y-8), width: r.width+16, height: r.height+16,
                                    dbg: {rectW: r.width, rectH: r.height, offW: p.offsetWidth, offH: p.offsetHeight, scrollY: window.scrollY}});
        })()`);
        await sleep(600);
        if (rect) {
            const clip = JSON.parse(rect);
            console.log('面板裁剪矩形:', rect);
            if (clip.width > 40 && clip.height > 40) {
                const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: 1 } });
                const p2 = path.join(OUT, 'ratio-pane-closeup.png');
                fs.writeFileSync(p2, Buffer.from(shot2.data, 'base64'));
                console.log('面板特写:', p2);
            } else {
                console.log('面板尺寸异常，改用整页截图');
            }
        }
    } catch (e) { console.log('面板特写失败', e.message); }

    // 比价面板的可视证据：把面板 HTML + 脚本里的 .sme-ratio-* 样式单独渲染成一张图
    // （注入时机晚于 React hydrate，原页面里的面板会被 React 重建掉，所以单独渲染更可靠）
    try {
        const paneHtml = await cdp.eval(`(function(){
            var p = document.querySelector('#sme-pane-ratio');
            return p ? p.outerHTML : '';
        })()`);
        const cssM = src.match(/const RATIO_CSS = `([\s\S]*?)`;/);
        const css = cssM ? cssM[1] : '';
        if (paneHtml) {
            const doc = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>
                ${css}
                :root{--sme-text:#c7d5e0;--sme-text-dim:#8b98a5;--sme-text-muted:#6b7684}
                body{margin:0;padding:22px;background:#1b1f27;color:var(--sme-text);
                     font-family:"Segoe UI","Microsoft YaHei",system-ui,sans-serif;font-size:13px}
                .wrap{max-width:880px}
                h3{margin:0 0 12px;font-size:15px;color:#66c0f4}
                .sme-ratio-table{border-collapse:collapse}
                .sme-btn{background:#2a313b;color:#c7d5e0;border:1px solid #3a4450;border-radius:6px;padding:5px 12px}
            </style></head><body><div class="wrap">
            <h3>Steam 社区市场增强 v1.9.2 · 挂刀比价（★ Karambit | Fade (Factory New)）</h3>
            ${paneHtml}</div></body></html>`;
            await cdp.send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(doc) });
            await sleep(1200);
            const shot3 = await cdp.send('Page.captureScreenshot', { format: 'png' });
            const p3 = path.join(OUT, 'ratio-panel-render.png');
            fs.writeFileSync(p3, Buffer.from(shot3.data, 'base64'));
            console.log('比价面板渲染图:', p3);
        }
    } catch (e) { console.log('比价面板渲染失败', e.message); }

    try { chrome.kill(); } catch (e) {}
    process.exit(0);
})().catch(e => { console.error('验证脚本出错:', e); process.exit(1); });
