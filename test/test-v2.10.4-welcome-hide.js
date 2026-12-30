// v2.10.4 回归：首页欢迎面板隐藏（默认开）/ 文案定位 / 设置关闭恢复 / 防重绘接线
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'steam-market-enhancer.user.js');
const src = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

let passed = 0, failed = 0;
function ok(cond, name) {
    if (cond) { passed++; console.log('  PASS ' + name); }
    else { failed++; console.log('  FAIL ' + name); }
}
function between(a, b) {
    const s = src.indexOf(a), e = src.indexOf(b, s + 1);
    if (s < 0 || e < 0) throw new Error('找不到片段: ' + a + ' / ' + b);
    return src.slice(s, e);
}

function mkEl(tag, opts) {
    opts = opts || {};
    const e = {
        tagName: tag, children: [], style: {}, parentElement: null, isConnected: true,
        textContent: opts.text || '',
        getBoundingClientRect: () => ({ width: opts.w || 0, height: opts.h || 0 }),
        appendChild(node) { node.parentElement = this; this.children.push(node); return node; },
        querySelectorAll() { return e.leaves || []; },
    };
    return e;
}
function mkWorld(text) {
    const body = mkEl('body', { w: 2546 });
    const root = mkEl('div', { w: 2546 });
    const panel = mkEl('div', { w: 1200, h: 159 });
    const head = mkEl('div', { w: 172, h: 63 });
    const leaf = mkEl('span', { text: text || '来到 Steam 社区市场', w: 172 });
    body.appendChild(root); root.appendChild(panel); panel.appendChild(head); head.appendChild(leaf);
    root.leaves = [leaf];
    const store = { hideMarketWelcome: true };
    const document = { body, getElementById: (id) => (id === 'CommunityTemplate' ? root : null) };
    const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; } };
    return { body, root, panel, head, leaf, store, document, settings };
}
function load(w) {
    const code = between('const MARKET_WELCOME_TEXT_RE =', 'function setupWelcomeHideGuard() {');
    return new Function('document', 'settings',
        code + '\nreturn { find: findWelcomePanel, apply: applyMarketWelcomeHidden };')(w.document, w.settings);
}

console.log('\n[1] 文案定位面板容器');
{
    const w = mkWorld();
    const api = load(w);
    ok(api.find() === w.panel, '命中 1200 宽面板容器（非 172 宽标题列）');
    const w2 = mkWorld('Welcome to the Steam Community Market');
    ok(load(w2).find() === w2.panel, '英文文案同样命中');
    const w3 = mkWorld('欢迎来到 Steam 商店');
    ok(load(w3).find() === null, '非欢迎面板文案不误命中');
    const w4 = mkWorld();
    w4.leaf.children = [mkEl('span')];
    ok(load(w4).find() === null, '含子节点的容器不算文案叶子');
    const w5 = mkWorld();
    w5.panel.style.display = 'none';
    ok(load(w5).find() === w5.panel, '面板已隐藏时回溯认 display:none 祖先（不跳过致过度隐藏外层）');
}

console.log('\n[2] 隐藏 / 幂等 / 关闭恢复 / 缓存失效');
{
    const w = mkWorld();
    const api = load(w);
    api.apply();
    ok(w.panel.style.display === 'none', '默认设置下隐藏面板');
    api.apply();
    ok(w.panel.style.display === 'none', '重复调用幂等');
    w.store.hideMarketWelcome = false;
    api.apply();
    ok(w.panel.style.display === '', '关闭设置恢复面板显示');
    w.store.hideMarketWelcome = true;
    api.apply();
    ok(w.panel.style.display === 'none', '重新开启再次隐藏');
    w.panel.isConnected = false;                 // 模拟 React 重挂替换节点
    const panel2 = mkEl('div', { w: 1200 });
    const head2 = mkEl('div', { w: 172 });
    const leaf2 = mkEl('span', { text: '来到 Steam 社区市场' });
    w.root.appendChild(panel2); panel2.appendChild(head2); head2.appendChild(leaf2);
    w.root.leaves = [leaf2];
    api.apply();
    ok(panel2.style.display === 'none', '缓存失效后重扫命中新面板');
}

console.log('\n[3] 默认值 / UI / 接线');
{
    ok(/hideMarketWelcome: true,/.test(src), '设置默认值为 true（默认隐藏）');
    const ui = between("makeRow('隐藏首页欢迎面板'", 'makeRow(');
    ok(ui.indexOf('applyMarketWelcomeHidden()') >= 0, 'UI 开关切换立即生效');
    const init = between('function initBrowsePage() {', 'function handleURLChange() {');
    ok(init.indexOf('applyMarketWelcomeHidden()') >= 0 && init.indexOf('setupWelcomeHideGuard()') >= 0, 'browse 初始化隐藏 + 挂防重绘守卫');
    const guard = between('function setupWelcomeHideGuard() {', '// ==================== v1.7.0');
    ok(guard.indexOf('subtree: true') >= 0 && guard.indexOf('400') >= 0, '守卫观察 body subtree 且 400ms 节流');
    ok(guard.indexOf("settings.get('hideMarketWelcome')") >= 0, '守卫回调尊重设置开关');
    const cleanup = between('function handleURLChange() {', 'if (invObserver)');
    ok(cleanup.indexOf('welcomeHideObserver.disconnect()') >= 0 && cleanup.indexOf('welcomePanelEl = null') >= 0, 'SPA 换页断开守卫并清缓存');
    const mv = src.match(/\/\/ @version\s+([\d.]+)/), cv = src.match(/const VERSION = '([\d.]+)'/);
    ok(mv && cv && mv[1] === cv[1], '@version 与 const VERSION 一致');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);