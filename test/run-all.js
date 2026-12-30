'use strict';
/**
 * 统一测试入口 —— `npm test`
 *
 * 之前 test/ 下是 6 个各自独立的 node 脚本，没有 runner、没有 CI 入口，
 * 改坏东西只能靠人肉记得逐个跑（本次 v2.0.0 改造就因为漏跑而踩到
 * test-market-history.js 引用了已删除的 CURRENCY_CODES_TO_ROUND）。
 *
 * 现在一条命令跑全部：
 *   ① node --check 主文件语法
 *   ② 全部 node:test 用例
 *   ③ 静态守卫脚本
 *
 * 新增测试请在下面数组里登记，避免「写了但没人跑」。
 */

const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'steam-market-enhancer.user.js');

// node:test 用例文件
const TEST_FILES = [
    'test/test-ssr-pure-layer.js',      // v2.0.0 纯计算层契约测试
    'test/test-real-page-smoke.js',     // v2.0.0 真实页面冒烟（端到端）
    'test/test-market-history.js',      // 交易记录汇总与导出
    'test/test-v2.16.0-game-invest.js', // v2.16.0 游戏投入分析（市场买卖 + 内购聚合 / 真实消费历史夹具）
    'test/test-v2.17.0-gi-filter-perf.js', // v2.17.0 游戏投入纯游戏筛选 + 聚合缓存（单源汇总 / 缓存键防脏）
    'test/test-v2.18.0-gi-currency-platform.js', // v2.18.0 逐笔币种分桶 + Steam 平台消费分组（表情/背景/卡牌/补充包归桶）
    'test/test-v2.18.1-gi-detail-compact.js', // v2.18.1 展开明细表紧凑布局（width:auto / >td padding / 名字列截断）
    'test/test-v2.18.2-gi-detail-paging.js', // v2.18.2 明细分页（默认 50 行/翻页/越界收敛，修平台桶展开卡死）
    'test/test-v3.4.0-my-listings-api.js', // v3.4.0 我的挂单新版接口（rgItems/cTotal + 50 分页 + CancelSellListing）
    'test/test-v3.7.0-history-xlsx.js', // v3.7.0 交易历史新版接口 + 零依赖 xlsx 导出（含变异自检）
    'test/test-v3.7.1-history-route.js', // v3.7.1 新版 /market/history 路由接线（含变异自检）
    'test/test-v3.7.2-wallet-currency.js', // v3.7.2 SSR 钱包币种 + XLSX 主币种（含变异自检）
    'test/test-v3.7.3-index-cache.js', // v3.7.3 IDB 索引缓存预算（含变异自检）
    'test/test-v2.17.1-gi-table-compact.js', // v2.17.1 游戏投入表紧凑布局（复合列 / fixed 布局 / colspan 同步）
    'test/test-pool-quotes.js',         // 池子行情纯计算层
    'test/test-pool-static.js',         // 池子模块静态自检
    'test/test-ssr-market-hashname.js', // 规范 market_hash_name 解析
    'test/test-v1.6.9-perf.js',         // 订单深度渲染性能
    'test/test-v2.3.0-sell-pricing.js', // v2.3.0 盘口档位校验 + 二分反推收款价（P0 实测夹具）
    'test/test-v2.4.0-cn-orderbook.js', // v2.4.0 国区参考价纯计算层（CNY 解析 + 目标价反推）
    'test/test-v2.5.0-cn-premium.js',   // v2.5.0 国区溢价率纯计算层（缺锚点不硬算）
    'test/test-ratio-uuyp.js',           // v2.2.4 挂刀比价：悠悠有品在售解析（离线夹具）
    'test/test-ratio-uuyp-live.js',      // v2.2.4 悠悠有品接口在线契约（网络不可达时自动跳过）
    'shared/test/case-fx.test.js',   // 箱子汇率纯计算
    'shared/test/fxq.test.js',       // v2.2.0 汇率报价面板纯计算层（精度/分歧度/实测反推）
    'shared/test/vol-metrics.test.js', // 波动率纯计算（v2.1.0 价格提醒）
    'shared/test/fx-core.test.js',   // 共享汇率引擎（多源 + 日期闸门 + 双锚点 + 快照救援）
    'shared/test/topup-quote.test.js', // 充值报价计算层（截图解析 + 到账区间 + 锚点反算）
    'shared/test/inline-sync.test.js', // 内联库与 shared/ 一致
];

// 独立脚本式守卫（非 node:test）
const GUARD_FILES = [
    'test/verify-static-guards.js',
    'test/test-fxq-static.js',         // v2.2.0 汇率报价面板静态守卫
    'test/test-strict-mode-static.js', // v2.2.1 严格模式守卫（含探测器自检）
    'test/test-ratio-static.js',       // v2.2.4 挂刀比价守卫（含变异验证 + 夹具 PII 检查）
    'test/test-v2.2.5-static.js',      // v2.2.5 右下角浮窗 / 无在售不显示市场顺序（含变异验证）
    'test/test-v2.6.0-compare-tab.js',  // v2.6.0 盘口比价合并页 / 订单簿瘦身（含变异验证）
    'test/test-v2.7.0-stm-enhancements.js', // v2.7.0 STM 借鉴增强（纯逻辑；接线守卫已迁 v2.7.1）
    'test/test-v2.7.1-fixes.js',           // v2.7.1 审核修复（纯逻辑补强 + 真接线守卫）
    'test/test-v2.8.0-card-price.js',      // v2.8.0 报价页卡牌参考价（纯逻辑 + 接线守卫）
'test/test-v2.9.0-trade-plan.js',      // v2.9.0 P1 库存勾选 → 生成报价（纯逻辑 + 接线守卫）
    'test/test-v2.9.2-remote-hardening.js', // v2.9.2 远程数据加固（@require 钉版 + 双 base 回退，含变异验证）
    'test/test-v2.9.3-fake-buy-orders.js',  // v2.9.3 防假求购检测（纯函数行为 + 接线 + 变异验证）
    'test/test-v2.10.2-new-browse.js',      // v2.10.2 新版 React 浏览页行适配 / 货币别名 / 兜底宿主
    'test/test-v2.10.3-feedback-anchor.js', // v2.10.3 入口横条锚定反馈行 + 隐藏反馈按钮（含变异验证）
    'test/test-v2.10.4-welcome-hide.js',    // v2.10.4 首页欢迎面板隐藏（默认开 + 防重绘，含变异验证）
    'test/test-v2.10.5-spa-ssr-float.js',   // v2.10.5 SPA 导航 SSR 快照取数修复 + 面板统一浮窗（含变异验证）
    'test/test-v2.11.0-low-sell-guard.js',  // v2.11.0 防低卖保护（纯函数 + 接线 + SSA + 变异验证）
    'test/test-v2.12.0-volume-and-autodelist.js', // v2.12.0 成交量柱 + 跨页批量下架（纯函数 + 接线 + 变异验证）
    'test/test-v2.13.0-buyorder-tradeoffer.js',   // v2.13.0 求购余额试算 + 批量取消求购单 + 报价快速拒绝/纯收礼接受（SSA 红线 + 流程仿真）
    'test/test-v2.13.1-card-detect.js',            // v2.13.1 卡牌类型判定修复（现代格式 tags/type + 接线 + 变异验证）
    'test/test-v2.13.2-quicksell-speed.js',        // v2.13.2 快速出售取价提速（并行 + 加急通道 + 按需取价 + 预取，含变异验证）
    'test/test-v2.13.3-trade-select-all.js',       // v2.13.3 交易报价「选中全部物品」:visible 选择器修复（含变异验证）
    'test/test-v2.14.2-settings-layout.js',         // v2.14.2 设置浮窗布局（控件不换行 + 浮窗宽度/z-index，含变异验证）
    'test/test-v3.0.0-lm-handoff.js',                // v3.0.0 挂单管理浮窗移交原作者（浮窗已移除 + 上游原件归档，含变异验证）
    'test/test-v3.1.0-direct-reprice.js',            // v3.1.0 原地改价 + 服务端费率（纯函数 + 接线 + 变异验证）
    'test/test-v3.2.0-default-off.js',                // v3.2.0 版本三处一致 + 原地改价默认关 + 描述中英一致（含变异验证）
    'test/test-v3.5.0-steam-tools-bulk.js',           // v3.5.0 steam.tools 参考价库（纯函数 + 接线 + 变异验证）
    'test/test-v3.6.0-community-patch.js',            // v3.6.0 社区补丁合并（交易汇总 + 交易栏标签 + 货币格式化，含变异验证）
    'test/test-v3.8.0-sim-borrow.js',                 // v3.8.0 SIM 借鉴包（出售引擎护栏 + orderbook lite + 新鲜度 + 精确压价 + 出售选中，含变异自检）
    'test/test-v3.9.0-sim-v13.js',                    // v3.9.0 SIM v1.3 借鉴包（逐行改价跨空档步进 + 搜索扫描 + 队尾重试 + 续抓按钮 + 解析夹具，含变异自检）
    'test/test-v3.10.0-card-sell.js',                 // v3.10.0 卡牌卖卡服务增强（默认最高求购价 + 试卖 3 张 + 2.6–4.2s 节流 + 连续失败熔断，含变异自检）
];

let failed = 0;
const started = Date.now();

function run(label, file, args) {
    process.stdout.write('\n[36m── ' + label + '[0m\n');
    const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) {
        failed++;
        process.stdout.write('[31m✗ ' + label + ' 失败（exit ' + r.status + '）[0m\n');
    }
    return r.status === 0;
}

// ① 语法检查
run('node --check 主文件', SCRIPT, ['--check', SCRIPT]);

// ② node:test 用例
for (const f of TEST_FILES) {
    if (!fs.existsSync(path.join(ROOT, f))) {
        console.log('[33m! 跳过（文件不存在）: ' + f + '[0m');
        continue;
    }
    run(f, path.join(ROOT, f), ['--test', path.join(ROOT, f)]);
}

// ③ 静态守卫
for (const f of GUARD_FILES) {
    if (!fs.existsSync(path.join(ROOT, f))) {
        console.log('[33m! 跳过（文件不存在）: ' + f + '[0m');
        continue;
    }
    run(f, path.join(ROOT, f), [path.join(ROOT, f)]);
}

const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log('\n' + '─'.repeat(50));
if (failed) {
    console.error('[31m测试失败 ' + failed + ' 组[0m（耗时 ' + secs + 's）');
    process.exit(1);
}
console.log('[32m全部通过[0m（耗时 ' + secs + 's）');
