/**
 * 源码扫描器（仓内唯一实现）：剥掉注释与字符串字面量，**保留行号**，正则字面量可选保留。
 *
 * 来源：2026-11-07 在 steam-market-enhancer 里抽出的版本（由该插件
 * `test/verify-static-guards.js` 的探测器自检长期验证过）。2026-11-22 出现第二个消费方
 * （steam-badges-card-view）时上收到 shared/ —— **不要再写第三份**。
 *
 * 为什么必须复用：第一版自研扫描器漏了「正则字面量里可以含引号」（如 /['"]/），
 * 引号状态机错位后把后面整段代码误判成字符串抹掉 → 扫描器变成「永远报 0 命中」的假探测器，
 * 全绿但什么都没测到。
 *
 * 剥注释：文档注释里的示例文字（`// 这里的 6.72098 是说明`）会被误报成代码。
 * 保留正则（keepRegex 默认 true）：有些守卫要看正则字面量里的标记名（如 Market_LoadOrderSpread）。
 * keepRegex=false：把正则字面量抹成等长空格 —— 用于「扫赋值语句」这类场景，
 * 否则 `/item_nameid=(\d+)/` 里的 `item_nameid=` 会被误当成一次赋值。
 */

function stripCode(src, opt) {
    // opt.keepRegex：默认 true（保留正则字面量内容，有些守卫要看里面的标记名）。
    // 传 false 则把正则字面量整体抹成空格 —— 用于「扫赋值语句」这类场景：
    //   `/item_nameid=(\d+)/` 里的 item_nameid= 会被误当成一次赋值。
    const keepRegex = !(opt && opt.keepRegex === false);
    const n = src.length;
    let i = 0;
    let out = '';

    const prevSignificant = () => {
        for (let k = out.length - 1; k >= 0; k--) {
            const ch = out[k];
            if (ch === ' ' || ch === '\t' || ch === '\r') continue;
            if (ch === '\n') return '\n';   // 换行前 → 正则允许
            return ch;
        }
        return '';
    };
    // 正则字面量允许出现在这些字符之后
    const regexAllowed = (ch) => ch === '' || ch === '\n' || '(,=:[!&|?{};+-*%~^'.includes(ch);
    // ……或者某些关键字之后（return /x/ 、typeof /x/ …）。
    // ★ 少了这一条，遇到 `return /['"]/` 这类**正则里含引号**的写法就会状态错位，
    //   把后面整段代码误判成字符串而抹掉。
    const REGEX_KEYWORDS = new Set([
        'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
        'case', 'do', 'else', 'yield', 'await', 'throw',
    ]);
    const lastWord = () => {
        let k = out.length - 1;
        // ★ 先跳过空白，否则 `return /re/` 会被读成 ' ' 而不是 'return'
        while (k >= 0 && (out[k] === ' ' || out[k] === '\t' || out[k] === '\r')) k--;
        const end = k + 1;
        while (k >= 0 && /[A-Za-z0-9_$]/.test(out[k])) k--;
        return out.slice(k + 1, end);
    };

    function skipLineComment() {
        while (i < n && src[i] !== '\n') { out += ' '; i++; }
    }
    function skipBlockComment() {
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
            if (src[i] === '\n') out += '\n';
            i++;
        }
        i += 2;
    }
    function skipQuoted(q) {
        i++;                       // 跳过起始引号
        while (i < n) {
            const c = src[i];
            if (c === '\\') { out += '  '; i += 2; continue; }
            if (c === q) { i++; break; }
            if (c === '\n') out += '\n';
            else out += ' ';
            i++;
        }
    }
    function skipTemplate() {
        i++;                       // 跳过起始反引号
        while (i < n) {
            const c = src[i];
            if (c === '\\') { out += '  '; i += 2; continue; }
            if (c === '`') { i++; return; }
            if (c === '$' && src[i + 1] === '{') {
                out += '  ';
                i += 2;
                // 模板插值里是真正的代码 → 递归扫描，保留
                let depth = 1;
                while (i < n && depth > 0) {
                    const d = src[i];
                    if (d === '{') depth++;
                    else if (d === '}') { depth--; if (depth === 0) { out += ' '; i++; break; } }
                    if (depth > 0) {
                        if (d === '/' && src[i + 1] === '/') { skipLineComment(); continue; }
                        if (d === '/' && src[i + 1] === '*') { skipBlockComment(); continue; }
                        if (d === "'" || d === '"') { skipQuoted(d); continue; }
                        if (d === '`') { skipTemplate(); continue; }
                        out += d; i++;
                        continue;
                    }
                    out += d; i++;
                }
                continue;
            }
            if (c === '\n') out += '\n'; else out += ' ';
            i++;
        }
    }
    function skipRegex() {
        let j = i + 1;
        let inClass = false;
        while (j < n) {
            const d = src[j];
            if (d === '\\') { j += 2; continue; }
            if (d === '\n') return false;          // 换行 → 不是正则
            if (d === '[') inClass = true;
            else if (d === ']') inClass = false;
            else if (d === '/' && !inClass) {
                if (keepRegex) {
                    // 保留正则字面量内容（守卫需要看里面的标记名）
                    out += src.slice(i, j + 1);
                } else {
                    // 抹成等长空格（保持行号/列号不变）
                    out += src.slice(i, j + 1).replace(/[^\n]/g, ' ');
                }
                i = j + 1;
                // 正则后面的 flag 字母
                while (i < n && /[a-z]/.test(src[i])) { out += src[i]; i++; }
                return true;
            }
            j++;
        }
        return false;
    }

    while (i < n) {
        const c = src[i];
        const c2 = src[i + 1];
        if (c === '/' && c2 === '/') { skipLineComment(); continue; }
        if (c === '/' && c2 === '*') { skipBlockComment(); continue; }
        if (c === '/' && (regexAllowed(prevSignificant()) || REGEX_KEYWORDS.has(lastWord()))) {
            if (skipRegex()) continue;
        }
        if (c === "'" || c === '"') { skipQuoted(c); continue; }
        if (c === '`') { skipTemplate(); continue; }
        out += c;
        i++;
    }
    return out;
}

module.exports = { stripCode };
