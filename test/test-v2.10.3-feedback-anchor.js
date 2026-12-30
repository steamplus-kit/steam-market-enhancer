// v2.10.3 回归：新版首页入口横条锚定「提供反馈」行（内容宽）+ 隐藏反馈按钮 + 重绘补隐藏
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

// ---------- 桩 DOM ----------
function mkEl(tag, opts) {
    opts = opts || {};
    const e = {
        tagName: tag, id: opts.id || null, children: [], style: {}, attrs: {},
        parentElement: null, isConnected: true, textContent: opts.text || '',
        get firstChild() { return this.children[0] || null; },
        getBoundingClientRect: () => ({ width: opts.w || 0, height: opts.h || 0 }),
        setAttribute(k, v) { this.attrs[k] = v; },
        insertBefore(node, ref) {
            if (node.parentElement) node.parentElement.children.splice(node.parentElement.children.indexOf(node), 1);
            node.parentElement = this;
            const i = ref ? this.children.indexOf(ref) : -1;
            if (i < 0) this.children.push(node); else this.children.splice(i, 0, node);
            return node;
        },
        appendChild(node) { return this.insertBefore(node, null); },
        querySelectorAll() { return e.links || []; },
    };
    return e;
}
function mkWorld(withFeedback) {
    const map = {};
    const body = mkEl('body', { w: 2546 });
    const root = mkEl('div', { id: 'CommunityTemplate', w: 2546 });
    map.CommunityTemplate = root;
    const row = mkEl('div', { w: 1200 });
    const wrap = mkEl('div', { w: 84 });
    const fb = mkEl('a', { text: '提供反馈', w: 84 });
    const other = mkEl('a', { text: '查看所有游戏', w: 120 });
    root.appendChild(row); row.appendChild(wrap); wrap.appendChild(fb);
    root.links = withFeedback ? [other, fb] : [other];
    const document = {
        body,
        getElementById: (id) => map[id] || null,
    };
    const h = (tag, attrs) => {
        const e = mkEl(tag);
        if (attrs && attrs.id) { e.id = attrs.id; map[attrs.id] = e; }
        return e;
    };
    const window = { SSR: { hydrated: true } };
    return { map, body, root, row, wrap, fb, other, document, h, window };
}
function load(world) {
    const code = between('function smeFindFeedbackLink(root) {', 'let browseToolsGuard = null;');
    return new Function('document', 'h', 'window', 'unsafeWindow',
        code + '\nreturn { find: smeFindFeedbackLink, row: smeFeedbackRow, hide: smeHideFeedback, host: smeBrowseToolsHost };')(
        world.document, world.h, world.window, undefined);
}

// ---------- [1] 反馈链接识别与行定位 ----------
console.log('\n[1] 反馈链接识别 / 内容宽行定位');
{
    const w = mkWorld(true);
    const api = load(w);
    ok(api.find(w.root) === w.fb, '命中叶子「提供反馈」链接');
    ok(api.row(w.fb) === w.row, '行容器 = 第一个宽度>=600 的祖先（1200 内容宽行）');
    const w2 = mkWorld(true);
    w2.fb.textContent = '提供反馈帮助';
    const api2 = load(w2);
    ok(api2.find(w2.root) === null, '非精确文案不误命中');
    const w3 = mkWorld(true);
    w3.fb.children = [mkEl('span')];
    const api3 = load(w3);
    ok(api3.find(w3.root) === null, '含子节点的容器不算反馈按钮');
}

// ---------- [2] 宿主落点与隐藏 ----------
console.log('\n[2] 宿主插入反馈行 + 隐藏反馈按钮');
{
    const w = mkWorld(true);
    const api = load(w);
    const spot = api.host();
    const host = w.map['sme-browse-tools'];
    ok(!!host && host.parentElement === w.row, '宿主插入反馈行内');
    ok(w.row.children[0] === host, '宿主为行首节点（横幅占满内容宽）');
    ok(/width:100%/.test(host.style.cssText) && /flex:1/.test(host.style.cssText), '宿主宽度自适应行容器');
    ok(w.fb.style.display === 'none', '反馈按钮被隐藏');
    ok(w.wrap.style.display === 'none', '仅含反馈按钮的包装层一并隐藏');
    const spot2 = api.host();
    ok(spot2.host === host && w.row.children.length === 2, '重复调用幂等不叠宿主');
    ok(spot.anchor === null, '反馈行模式 anchor=null（守卫可挂回面板）');
}

// ---------- [3] 无反馈行回退 / 旧版 tabs 路径 ----------
console.log('\n[3] 回退路径');
{
    const w = mkWorld(false);
    const api = load(w);
    api.host();
    const host = w.map['sme-browse-tools'];
    ok(host.parentElement === w.root && w.root.children[0] === host, '无反馈行时回退页顶兜底宿主');
    ok(/margin:10px 0/.test(host.style.cssText), '回退宿主保留 v2.10.2 样式');
    const w2 = mkWorld(true);
    const tabs = mkEl('div', { id: 'myMarketTabs' });
    const tabsParent = mkEl('div');
    tabsParent.appendChild(tabs);
    w2.map.myMarketTabs = tabs;
    tabs.parentNode = tabsParent;
    const api2 = load(w2);
    const spot = api2.host();
    ok(spot.anchor === tabs && spot.host === tabsParent, '旧版 #myMarketTabs 路径不变');
    ok(w2.fb.style.display !== 'none', '旧版路径不动反馈按钮');
}

// ---------- [4] 重绘补隐藏与节流 ----------
console.log('\n[4] smeHideFeedback 缓存 / 节流 / 强制重扫');
{
    const w = mkWorld(true);
    const api = load(w);
    api.hide(w.root, true);
    ok(w.fb.style.display === 'none', '首次隐藏生效');
    w.fb.style.display = '';           // 模拟 React 重绘恢复可见
    api.hide(w.root, false);
    ok(w.fb.style.display === 'none', '缓存命中时重绘后立即补隐藏');
    w.fb.isConnected = false;          // 模拟节点被替换
    const fb2 = mkEl('a', { text: 'Provide feedback', w: 84 });
    const wrap2 = mkEl('div', { w: 84 });
    wrap2.appendChild(fb2);
    w.row.appendChild(wrap2);
    w.root.links = [fb2];
    ok(api.hide(w.root, false) === null, '失效缓存 + 1s 内非强制不重扫（节流）');
    const got = api.hide(w.root, true);
    ok(got === fb2 && fb2.style.display === 'none', '强制重扫命中英文文案并隐藏');
}

// ---------- [5] 接线守卫 ----------
console.log('\n[5] 守卫 / 清理接线');
{
    const guard = between('function setupBrowseToolsGuard() {', 'function injectMhPanel() {');
    ok(guard.indexOf('smeHideFeedback(cur, false)') >= 0, '守卫回调补隐藏反馈按钮');
    ok(guard.indexOf('subtree: true') >= 0, '守卫观察 subtree（反馈行嵌套更深）');
    const cleanup = between('function handleURLChange() {', 'if (invObserver)');
    ok(cleanup.indexOf('browseFeedbackEl = null') >= 0, 'SPA 换页重置反馈缓存');
    const mv = src.match(/\/\/ @version\s+([\d.]+)/), cv = src.match(/const VERSION = '([\d.]+)'/);
    ok(mv && cv && mv[1] === cv[1], '@version 与 const VERSION 一致');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);