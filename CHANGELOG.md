# CHANGELOG

> Steam 社区市场增强（steam-market-enhancer）的完整版本变更记录。
> 每版一个章节，按版本号从新到旧排列；与 [UPDATE.md](UPDATE.md) 的「版本总览」表互为索引。

## v3.10.4（2026-12-29） · 修复库存工具栏锚点选择 + 版本号对齐

## 主题：修复库存工具栏锚点选择 + 版本号对齐

### 修复

- **库存页批量操作工具栏不显示**：新版 Steam 库存页的结构里，工具栏的插入锚点优先取
  `#inventories`，取不到再依次回退 `.inventory_ctn` / `.filter_ctn` / `.games_list_tab_ctn`。
  此前只看后三个容器，在新版页面结构下可能一个都匹配不到 → 工具栏整体不渲染。

### 版本号

- `const VERSION` 与 `@version` 对齐到 `3.10.4`。
  上一次提交只升了脚本头部的 `@version`，内部常量仍停在 `3.10.3`，
  于是「@version / const VERSION / README / UPDATE 四处一致」的守卫集体翻红。

### 验证

- `node test/run-all.js`（全量门禁：语法检查 + node:test 用例 + 静态守卫）。

## v3.10.0（2026-12-22） · 卡牌卖卡服务增强（参考 steam-card-seller v12）

## 主题：卡牌卖卡服务增强（参考 steam-card-seller v12）

参考 steam-card-seller v12（集换式卡牌按最高求购价出售）的卖卡护栏口径，在既有批量出售引擎上补齐卡牌场景：

### 功能
- **卡牌默认按最高求购价**：「出售所有卡牌」打开的批量定价对话框默认选中 `instant`（最高买单即时成交），并提示可先试卖；其它入口默认 `match` 不变。
- **试卖 3 张**：对话框新增「试卖 3 张」按钮，只卖前 3 件验证价格与登录态；与确认出售共用逐行改价、最低到手价护栏与非法价禁用；试卖不触发勾选退出回调。
- **卡牌节流 2.6–4.2 秒**：卡牌上架间隔改为 2600ms + 0–1600ms 随机抖动（其它物品保持 1000–1500ms）。
- **连续失败熔断**：连续失败 3 次自动停止整批（成功即清零，跳过不计失败），与会话失效/结果未知熔断、停止按钮并存。

### 纯函数层
- 新增切片标记 `// ===== v3.10.0 卖卡服务纯计算层开始/结束 =====`：
  - `SME_CARD_SELL_DELAY_MIN = 2600` / `SME_CARD_SELL_DELAY_JITTER = 1600` / `SME_SELL_MAX_FAIL_STREAK = 3` / `SME_TRIAL_COUNT = 3`
  - `smeSellDelayMs(isCard, rand, miscMin, miscMax)`
  - `smeShouldAbortSell(failStreak, maxStreak)`

### 测试与守卫
- 新增 `test/test-v3.10.0-card-sell.js`（纯函数行为 + 接线守卫 + 变异自检），已登记 `test/run-all.js`。
- 旧版本号守卫（v3.2.0 / v3.4.0 / v3.7.0 / v3.7.1 / v3.7.2 / v3.7.3）与对话框调用形态断言（v3.8.0 / v3.9.0）随版本更新。
- 版本：`@version` / `const VERSION` / README / UPDATE 同步 3.10.0；本文件 `logs/CHANGELOG-3.10.0.md`。

## v3.9.0（2026-12-19） · SIM v1.3 借鉴包：逐行改价 + 搜索扫描提速 + 失败不丢件

## SIM v1.3 借鉴包：逐行改价 + 搜索扫描提速 + 失败不丢件

参考实现：GitHub [azurer0xy/SIM-steam-inventory-manager](https://github.com/azurer0xy/SIM-steam-inventory-manager)
v1.3 正式版（内部迭代至 v1.9，README + OPTIMIZATION_REPORT；MIT 思路参考，非代码复制）。
v3.8.0 已对齐分层 TTL / 软失败语义 / 可中止引擎 / 精确压价 / 最低到手价护栏，
本次只补剩余差距面（用户确认推荐包 #1–#5），不照搬 SIM 的整套面板 UI。

### 1. 确认窗逐行改价（#1）

- `showBatchSellDialog` 新增同名合并行列表（appid|hash 分组，assets[] 含堆叠 amount）：
  名称 / ×N / 最低卖单 / − / 输入框（placeholder「自动」）/ + / 到手价。
- 留空 = 自动定价（走既有模式）；`smeParseRowOverride` 非法值返回 null →
  行标红 `sme-row-invalid` + 禁用确认 + toast 明示，**绝不静默回退**（SIM plan overrides 语义）。
- 确认时收集 overrides（输入买家价 → `max(priceBeforeFees(v), 1)` 到手价分），
  按 assetid 展开传 `batchSell(items, opLabel, priceMode, customPriceCents, minReceivedCents, overrides)`
  第 6 参；循环内 override 优先于模式定价，最低到手价护栏仍生效。
- `smeBatchRowFill`：对话框预取命中实时刷新行内最低卖单列（手动改价行不被覆盖）。
- 对话框加 `sme-has-rows`（max-width 560px），行区 `.sme-batch-rows` 240px 滚动。

### 2. ± 跨手续费空档步进（#1 附属）

- `smeRowStepBuyer(buyerCents, dir, amountOf, receivedOf)`：在**到手价空间** ±1 分，
  再 `amountOf(next)` 映射回买家价——手续费取整死区天然跳过
  （夹具：amountOf(19)=21、amountOf(20)=23 → 买家价 22 是无效档，
  旧「买家价±1」会按了没反应；smeRowStepBuyer(21,+1)→{received:20,buyer:23}）。
- 空输入以 `invPriceLabels` 最低价做起点；到手价 <1 分返回 null 拒绝。
- `smeRowQuote` 行内实时展示到手价与「已调整」标记。

### 3. 标签搜索扫描提速（#2，SIM v1.9 思路）

- `fetchInvPriceForLabel` 尾部改 `smeLabelScanOrFetch(appid, hashName)`：
  Promise 注册 + 800ms 收集窗口（`invScanPending`/`invScanTimer`/`invScanGen`）。
- `smeFlushLabelScan`：按 appid 分组、缓存先兑现；`m.size >= SME_SCAN_MIN_GROUP(8)`
  走扫描，否则逐件交回 `fetchInvPriceOverview`。
- `smeRunLabelScan`：`GET /market/search/render/?norender=1&start=N&count=100&sort_column=popular&sort_dir=desc&appid=X`，
  最多 `SME_SCAN_MAX_PAGES(8)` 页；`smeScanShouldStop`（单页命中≤3 / 剩余≤3 / 页数满）早停。
- 行匹配单源 `smeScanMatchRows`：`smeNormHashName`（NFC + 空白折叠 + 小写）归一，
  只认 `sell_price>0` 整数分，首命中生效；命中写 `invPriceStorePut`（内存 + 持久层）。
- **无命中绝不判 noMarket**（热门页没有 ≠ 无市场），剩余件 finally 交回逐件链路；
  429 只关本次扫描不熔断全局。
- 新通道 `smeChInvSearch`（gapAfter=900ms 后置节流），`bookkeep:false` 防双重记账
  （62s/100 全局闸门仍在 doFetch 层生效）。
- `cleanupLabelScan()`：SPA 切页代次递增 + 清收集窗口，pending 以错误条目兑现，旧结果不落账。

### 4. 预取队尾重试（#3）

- 批量对话框预取队列元素改 `{appid, hashName, key, tries:0}`；
  worker 内 `fetchInvPriceOverview(t.appid, t.hashName, true, SME_SELL_QUOTE_TTL)`
  失败/错误件且 `tries<2` 且未取消 → `tries++` 队尾重排（429 不丢件）；
  成功才 `smeBatchRowFill(t.key, entry)`。
- `test-v2.13.2-quicksell-speed.js` 预取断言同步队列形态（`t.appid, t.hashName`）。

### 5. 「续抓剩余 N」可见入口（#4）

- 工具栏 `#sme_resume_price_btn`（加入池子后、停止按钮前，默认隐藏）；
  `smeUpdateResumeBtn` 数 `.inventory_ctn .sme-inv-price.sme-na`，>0 显示「续抓剩余 N」。
- `onResumeFailedPrices`：批量进行中拒绝；只选失败标签重置「···」后重走
  `fetchInvPriceForLabel`（自动享受扫描/缓存/限流），尊重停止与代次。
- IO 回调与缓存命中两处 `.then` 末尾刷新计数。

### 6. 解析边界审计（#5）

- 夹具全量钉死现有 `parsePriceToCents` / `detectCurrencyFromText`：
  `$1.5→150`、`1,5 dc→150`、`JP¥1,234→123400`（零小数）、`1.234,56 dc→123456`、
  空格千分位、尾零等。**审计结论：无需修码**，夹具防回归。

### 明确不借鉴（诚实记录）

- 多平台现金底价（Skinport/CSGO/Waxpeer）：现金价系统性低于 Steam 钱包价，
  拿它当锚会引导低卖，与本脚本「真实到手价」立场冲突。
- orderbook 70ms 自适应间隔：本脚本 62s/100 全局闸门 + 分通道后置节流封顶，
  单点提速收益有限，徒增限流风险。
- 多标签租约（#6）：本版未选，留待后续。

### 测试

- 新增 `test/test-v3.9.0-sim-v13.js`（36 项：8 纯函数 + 4 解析夹具 + 13 接线守卫 + 11 变异自检），
  已登记 `test/run-all.js` GUARD_FILES。
- 纯计算层切片标记：`// ===== v3.9.0 SIM 借鉴纯计算层开始/结束 =====`。
- 6 个钉版守卫随版本更新（3.8.0→3.9.0，日期 2026-12-19）：
  v3.2.0-default-off / v3.4.0-my-listings-api / v3.7.0-history-xlsx /
  v3.7.1-history-route / v3.7.2-wallet-currency / v3.7.3-index-cache。

### 文档

- README.md / UPDATE.md 当前版本与 v3.9.0 章节；本文件 logs/CHANGELOG-3.9.0.md。
- `docs/script-versions.md` / `docs/repo-index.md` 由生成器同步（勿手改）。

## v3.8.0（2026-12-19） · SIM 借鉴包：出售引擎护栏 + 取价提速 + 出售选中

## SIM 借鉴包：出售引擎护栏 + 取价提速 + 出售选中

参考实现：SIM - Steam Inventory Manager v1.2.0（`E:\Downloads\SIM-v1.2.0-local` 的 `engine.js`/`panel.js`，
MIT 思路参考，非代码复制；在线 demo https://princey.cn/steam-inventory/demo.html?v=1.2.0）。
市场增强已有的费率引擎（SEE 2025-12 币种规则）、服务端费率核验、全局限流闸门（62s/100 + 429 冷却）、
错误不缓存、同名去重预取均不弱于 SIM，本次只补差距面，不照搬 SIM 的整套卡片面板 UI。

### 1. 出售引擎护栏（batchSell 重写）

- **停止按钮 + 可中断睡眠**：工具栏新增「停止」（`sme-inv-stop-btn`，批量进行中才显示、永不禁用，
  `setBatchButtonsDisabled` 用 `:not()` 排除）；`smeBatchSleep` 以 200ms 粒度检查 `invBatchAbort`，
  点停止立即生效，不用等完 30–45s 限流退避（SIM abortInRetry）。已上架的不会撤回。
- **致命错误熔断**：`smeIsFatalSellError`（session mismatch / invalid session / not logged in /
  会话不匹配 / 未登录 / 登录状态失效等中英标记）→ 立即中止整批，剩余计「跳过」，不再逐件撞墙。
- **结果未知绝不重发**：`smeIsUnknownOutcomeError`（SmeRequestError code=NetworkError/Timeout）→
  服务端是否已接受未知，自动重发可能重复上架 → 熔断整批并提示「核对市场挂单记录后再继续」。
- **待确认单列**：`smeSellConfirmation`（needs_mobile_confirmation→手机 / needs_email_confirmation→邮件 /
  requires_confirmation→Steam）→ 计「待确认」不计成功，结束额外 toast 提醒去确认；
  快速出售面板（doQuickSell）同步如实告知「已提交，待 X 确认」。
- **重试 1→3 次**：限流瞬态错误（isRetryMessage 白名单）最多重试 3 次，30–45s 随机退避保留；
  重试耗尽计失败。无市场价（price<=0）/低于底线的物品计跳过。
- 汇总文案：`成功 N, 待确认 N, 失败 N, 跳过 N`；中止时附原因（手动停止/登录失效/结果未知）。

### 2. orderbook 轻量端点主路径

- 新增 `fetchInvOrderBookLite`：`GET /market/orderbook/?q=Load&qp=[appid,hashName]`（encodeURIComponent），
  一次 JSON 请求拿最低卖单+最高买单（整数最小单位，免本地化字符串解析），
  替代 priceoverview + listing 整页 SSR 两请求。走现有加急/普通限流通道，`bookkeep:false` 防双重记账；
  429 重试 2 次（5s*attempt 退避）。
- 解析单源 `smeParseOrderBookLite`：兼容 `data.data` 嵌套与扁平、`amtMinSellOrder/amtMaxBuyOrder`
  与旧键名 `lowest_sell_order/highest_buy_order`；**顶层 success:false 不算「明确无数据」**
  （限流软失败也长这样），只有 success+内层 success+最低卖=0 才是权威无挂单（noMarket:true）。
- `fetchInventoryOrderBook` lite 优先；软失败/畸形/网络错误不缓存，自动回退 v2.13.2 的
  priceoverview + fetchOrderBookByPage 并行旧链，行为不变。
- lite 成功写共享缓存（invPriceLabels + 持久层，带 `ts/buy`），priceoverview 写入的条目没有 buy
  字段，不能冒充盘口（缓存命中要求 buy!==undefined）。

### 3. 报价新鲜度 + 分层缓存

- `SME_SELL_QUOTE_TTL=5min`：出售路径 6 处调用（快速出售盘口 / computeBatchSellPrice /
  instant 盘口 / match‖undercut 取价 / 对话框预取 / 首件建议价）全部带门槛，过期重抓，
  **绝不拿 24h 陈旧价上架**；库存价格标签展示仍 24h（`INV_PRICE_STORE_TTL`）。
- `SME_NO_MARKET_TTL=30min`：priceoverview success 但无任何挂单 = 权威「无市场价」，
  缓存 30 分钟不再反复重抓（SIM definitive 语义）；success:false/限流软失败仍不缓存。
- `invPriceStoreGet(key, maxAgeMs)` 分层 TTL：`it.nm ? 30min : (maxAgeMs || 24h)`，
  用 `smeQuoteFresh`（ts 缺失/非法/来自未来一律不新鲜）；`invPriceStorePut` 新增
  noMarket/buy 参（持久字段 `nm/b`）。内存缓存 invPriceLabels 条目带 ts，同门槛判定。

### 4. 精确压价（四处对齐）

- `smeUndercutReceived(lowestCents, undercutCents, amountOf)`：目标买家价=最低卖-undercut，
  二分求「amountOf(received)≥目标」的最小到手价。手续费跳档处旧「到手价-1分」会让买家价
  一下掉 2 分（多压价）；目标低于最低可挂价返回 null（调用方回退匹配价）。
- 换用四处：computeBatchPrice undercut / renderQuickSellPanel 压价按钮 / 多件出售对话框
  undercutReceived / 多件出售页（multisell）定价增强 applyMode。
  旧表达式 `priceBeforeFees(lowestSellCents) - 1` 全仓根除（守卫钉死）。
- 对话框文案：「精确压价（买家价=最低卖-1分）」+「手续费跳档时自动取可挂价，不多压」。

### 5. 最低到手价护栏

- 批量定价对话框新增「最低到手价」输入行（留空不限）；确认时解析为 `minReceivedCents`
  传 `batchSell` 第 5 参；算出的到手价低于底线 → 跳过不上架（计 skipped）。

### 6. 出售选中（勾选模式泛化）

- `invSelPurpose`（'trade'‖'sell'，互斥）：出售勾选允许堆叠（sellItem 带 amount）、
  只要求 `isInvMarketable`；报价勾选的拒堆叠/拒不可交易限制保留（不连坐删）。
- 工具栏新按钮 `#sme_sell_sel_btn`「出售选中」（无设置开关，与批量出售按钮同组常显）；
  `smeUpdateToolbarSelLabel` 双按钮计数/高亮；底栏主按钮按用途切换「出售选中」/「下一步：填好友」。
- `onSellSelectedClick` → `smeEnterSelMode('sell')`；`openSellSelectedDialog` 按 id 现查
  `getRgItemFromElement` 重建 {element,data}（翻页后失效件提示跳过），复用
  `showBatchSellDialog(items, opLabel, onConfirm)` 新回调参，确认后 `smeExitSelMode(true)`。
- 两种勾选模式互相切换时明确 toast 拒绝（先退出再进另一种）。

### 测试

- 新增 `test/test-v3.8.0-sim-borrow.js`（34 项：14 纯函数 + 10 接线守卫 + 10 变异自检），
  已登记 `test/run-all.js` GUARD_FILES。
- `test-v3.2.0-default-off.js` 版本钉死随版本更新（3.7.3→3.8.0，日期 2026-12-19）。
- 纯计算层切片标记：`// ===== v3.8.0 SIM 借鉴纯计算层开始/结束 =====`。

### 文档

- README.md / UPDATE.md 当前版本与 v3.8.0 章节；本文件 logs/CHANGELOG-3.8.0.md。
- `docs/script-versions.md` 由生成器同步（勿手改）。

## v3.7.3（2026-12-15） · 修复交易索引缓存被丢弃、导出反复要求重新索引

## 现象（sctl 真机）

新历史页 `/market/history` 上 Steam 已渲染全部交易记录（5286 条），脚本面板点「导出」却弹出「需要先抓取交易记录」，刷新后索引归零、必须重抓。

## 根因

两套数据系统被混淆 + 一道过期守卫：

1. 页面上的记录是 Steam React 自己渲染的（分页、无结构化字段），脚本无法读取；导出基于脚本**自身**用 `QueryMyHistory` 逐页抓的索引 `mhState.rows`，两者互不通用。
2. 该索引 5286 条约 **3.7MB**，而 `cache.set()` 仍套用 GM 时代的单条 **2MB** 上限——底层自 v2.0.0 起已是 IndexedDB（无此限制）。每次 `mhSaveCache` 都被 `_remove` 丢弃，刷新即 `rows=0`，于是导出再提示重抓。控制台证据：`缓存条目过大，已丢弃: mh_rows_v1_… 3688 KB > 2048 KB`。

## 改动

- `CACHE_MAX_ITEM_BYTES`：2MB → **16MB**；`CACHE_MAX_BYTES`：4MB → **32MB**（均为 IDB-backed 预算，不是 GM 写入放宽）。
- LRU 淘汰与 TTL（未完成 7 天 / 已完成 12h）保留，防无界增长。
- 注释补齐「IDB 无 GM 单键限制」的来龙去脉。
- 守卫 `test-v3.7.3-index-cache.js`（预算值 + IDB 注释 + LRU 保留 + mhSaveCache 接线 + 版本四处 + 变异自检）。

## 验证

- `node test/run-all.js` 全绿。
- sctl 真机：抓取完成后刷新，索引仍存活，导出直接落文件。

## v3.7.2（2026-12-15） · 修复新历史页导出汇总币种标错

## 问题（sctl 真机导出后发现）

v3.7.1 端到端导出 5286 条交易记录成功，xlsx 结构完好（7 部件 XML 全部可解析、5288 行含表头与合计、冻结/筛选生效、中文物品名正确内联）。但校验内容时发现：

- 「交易明细」每行币种为 **INR**、价格原文 `INR 178.26`（正确）；
- 「汇总」第 15 行却写 `币种 = USD`，合计行币种也是 USD。

根因：新版 React `/market/history` 没有 `market/orderbook` 查询，`smeSsrWallet()` 取不到币种，`getWalletInfo()` 兜底 `USD`。真机页面里钱包信息实际在 SSR `queryData` 的 `CurrentUserWalletDetails` 查询（`currency_code:24` = INR，`formatted_balance:"₹814.22"`），旧解析没读它。

## 改动

- `smeSsrWallet()` 补读 `CurrentUserWalletDetails.currency_code` 与 `wallet_country_code`；若页面有更精确的 `orderbook.eCurrency` 仍由其覆盖。
- `mhToXlsx()` 的合计行与汇总「币种」改取**明细主币种**（按行 `r.currency` 计多数），不再无条件用钱包币种兜底；跨币种历史各行仍保留自身币种。

## 验证

- 真机：`/market/history` 导出 5286 条 → 8.7MB `.xlsx`，明细 INR、汇总币种 INR（修复后）。
- `test/test-v3.7.2-wallet-currency.js`：SSR 纯函数 3 项 + XLSX 接线 + 版本 + 2 项变异自检。

## v3.7.1（2026-12-15） · 修复新版历史页未出现导出工具条

## 问题（sctl 真机调试发现）

v3.7.0 已把交易记录抓取迁到 `QueryMyHistory` 并新增 `.xlsx` 导出，但真机打开 `https://steamcommunity.com/market/history` 时发现：

- 控制台 `Page type: mylistings`，导出工具条未注入；
- 网络面板无 `/market/actions?q=QueryMyHistory` 请求；
- 原因：`detectPageType()` 在 v3.4.0 把 `/market/history` 与挂单页一起归为 `mylistings`，而 `initMarketHistoryPanel()` 只接受 `browse`。旧入口 `/market/myhistory` 已 404，导致新功能没有任何页面入口。

## 改动

- `detectPageType()`：`/market/history` 独立为 `markethistory`，`mylistings` 只保留 `activelistings` / `buyorders`。
- `initMarketHistoryPanel()`：放行 `browse` 与 `markethistory`；面板在新历史页通过 `#CommunityTemplate` 兜底宿主注入，无需页面特定 DOM。
- 首屏初始化与 SPA `handleURLChange()` 两处均接线 `markethistory → initMarketHistoryPanel()`。

## 验证

- `test/test-v3.7.1-history-route.js`：路由纯函数 + 接线 + 变异自检（5 项）。
- `node test/run-all.js` 全量门禁。
- sctl 真机：新历史页出现「交易记录」工具条与 Excel 格式选项，点击导出触发 `QueryMyHistory`。

## v3.7.0（2026-12-15） · 交易记录导出升级：真 .xlsx + 新版历史接口

## 背景

- 参考 ScriptCat 9644《Steam 市场历史批量导出 (Excel)》v2.6.0。
- 实测 `https://steamcommunity.com/market/myhistory/render/` 已返回 **404**；
  新版改为 `/market/actions?q=QueryMyHistory&qp=[start,count]`（未登录返回 401，接口存在）。
  本脚本 v3.6.0 及更早的交易记录抓取依赖旧接口 → 导出拿不到新数据。

## 改动

1. **抓取决口迁移**（保留旧接口兜底）
   - 新增 `mhFetchActionsPage`：优先 `QueryMyHistory`，每页 100 条，起点按 50 对齐。
   - 新增 `mhParseActionsResponse` / `mhNormalizeActionsEvent`：同时认 `rgItems/cTotal`（新）
     与 `rgEvents/bMore`（过渡）；事件毫秒时间戳直接落 `tradeTs`，不再靠跨年推断。
   - 只把有 `purchase` 的成交事件建行（收到金额=卖出，支付金额=买入）；上架/取消归 other。
   - 接口 404 / 结构不认 / 起点不对齐 → 自动降级旧 `myhistory/render`；限流仍走指数退避 + 断点续传。
   - 旧缓存断点的非对齐 `nextOffset` 向下取整，靠 eventId 去重消除重叠。
   - `mhAssignTimestamps` 对已有真实 `tradeTs` 的行只推进游标，不再用「当天正午」覆盖时分秒。

2. **新增 Excel（.xlsx）导出格式**
   - 零依赖 ZIP(store) + SpreadsheetML 生成器，不新增 `@require` / `@connect`。
   - Sheet「交易明细」：与 CSV/TSV 相同的 18 列 + 合计行，冻结表头、自动筛选、金额/日期数字格式。
   - Sheet「汇总」：导出时间、笔数、收支、手续费、净收益、ROI + 按物品 Top 50。
   - 格式下拉、设置页默认值、分析窗口导出面板三处同步；二进制下载不再拼 `charset=utf-8`。

## 兼容 / 风险

- CSV / TSV / JSON / Markdown 四种原格式与字段顺序不变。
- 历史缓存结构未变（仍是 `mh_rows_v1_<steamid>`），旧缓存可直接用。
- 新接口需要登录态；eResult 3/5/15/21 明确提示会话失效而非当作「抓完了」。
- 449-ish 行数变化不影响去重键；XLSX 中 XML 非法控制字符会被剔除，单元格文本截断 32000 字。

## 验证

- `node test/run-all.js`（全量门禁）
- `node test/test-v3.7.0-history-xlsx.js`（新接口解析 + XLSX 结构 + 接线 + 变异自检）

## v3.6.0（2026-12-12） · 合并社区补丁（交易报价汇总 + 交易栏价格标签 + 货币格式化修复）

日期：2026-12-12

## 来源与署名

**补丁作者：gyq180**（感谢贡献！）

- ScriptCat 反馈：<https://scriptcat.org/zh-CN/script-show-page/7378/issue/2309>
- 补丁仓库：<https://github.com/gyq180/steam-market-enhancer-patch>
  （基线 3.5.0 / 补丁 3.5.0-patch3，沿用 MIT，保留原作者 SmallRob 署名）

补丁作者在反馈中建议把「汇总 + 格子标签」的增强和「格式化尾随数字」的修复拆成两部分分别评审；
本次评审后**两部分一并合并**（两者改动面不重叠，且标签价正是汇总的金额来源，分开反而要维护两套口径）。

## 基线核对

- 补丁 `changes.patch` 的基线 blob `a873c6b` = 本仓 HEAD 的
  `steam-market-enhancer/steam-market-enhancer.user.js`，逐字节一致。
- 补丁文件为 CRLF、本仓为 LF，转 LF 后 `git apply` 干净应用，
  应用结果与补丁版 `steam-market-enhancer-patched.user.js` 内容完全一致（仅行尾差异）。
- 共 14 个 hunk，合并前后 `node --check` 通过。

## 变更

### 功能增强（来自补丁）

1. **交易报价页双方价值汇总**
   - 新建交易页展示双方物品清单、各自总价值与差额对比（我方多付 / 对方多付 / 双方价值相等）。
   - 件数按交易栏实际物品统计（每件 +1，与能否取到价无关）；金额复用格子上已贴出的价格标签，
     取不到价的物品不计金额 —— 汇总不再单独排队取价。
   - 新增 `resolveTradeAnchor()`（SEE 原版 nth-child 选择器优先，逐级兜底）与 `renderTradeSide()`。
2. **交易栏物品常驻价格标签**
   - 新增 `labelTradeSlotItems()`：给 `#your_slots` / `#their_slots` 里已放入的物品格子贴
     `.sme-trade-price` 标签，贴格子底部，配色对齐库存标签；无价格 / 不可上架显示占位「—」。
   - 取价复用内部 `fetchInvPriceOverview(appid, hashName, true)`（命中 24h 缓存则零请求）。
   - `setupTradeObserver()` 与 `initTradeOfferPage()` 都触发贴标。
3. **库存页价格标签错行修复**
   - `.sme-inv-price` 原为 `display:block`，插在物品图后多占一行、把格子撑高；
     改为 `position:absolute` 贴格子底部，物品容器为 `static` 时兜底补 `relative`。

### BUG 修复（来自补丁）

- **货币格式化尾随数字代码**：`formatCents` / `alMoney` / `getCurrencySymbol` / `formatCentsStr`
  把数字币种代码（如 `1`=USD）直接传给原生 `v_currencyformat`，而该函数按**字符串**代码
  （`USD`）查 `g_rgCurrencyData`；数字查表落空后 fallback 会把原始数字拼到金额后面，
  表现为价格尾随一个 `1`（如 `0.11 1`，应为 `$0.11`）。
  - 新增 `normalizeCurrencyCode()`：传参前把数字代码归一为字符串代码。
  - `fetchInvPriceOverview()` 缓存命中时按 `cents` 用修好的 `formatCents` 重新算展示文本，
    顺带洗掉旧缓存里的脏文本。

### 评审修正（本次合并时补的）

1. **`formatCents` 补 `code` 守卫**：补丁在 `alMoney` 里加了 `&& code`（「拿不到代码就不碰原生函数」），
   `formatCents` 却漏了 —— 传 `undefined` 同样查表落空，会把 `undefined` 拼到金额后。
2. **汇总金额优先读标签上的原始分值**（`label.dataset.cents`，贴标时写入）：
   不再走「格式化文本 → `parsePriceToCents` 反解」，逗号小数位币种（EUR 等）反解有取整误差；
   老标签无该属性时才回退解析文本。
3. **汇总面板内容未变时保留原节点**（`__smeSumHtml` 指纹比对）：面板是 `user-select:text`
   可被用户选中复制的，原实现每次 observer 回调都 remove + 重建，会把选中态清掉。
4. **删除 `tradeRunToken` 死代码**：取价已改为「标签异步贴出、汇总同步读标签」，全程无 `await`，
   令牌不可能变化；同批清理 `sumTradeOfferAssets` 上方过时的重复 JSDoc（第一段描述的
   「异步取价 / 返回 Promise」已被第二段的同步口径取代）。

## 未改动

- 取价通道（`SmeRateChannel` / `smeChInvPrice` / 加急通道）、汇率换算、库存主体均未动。
- **交易路径仍保持实时** `priceoverview`（不读 steam.tools 参考价库，与 v3.5.0 口径一致）——
  `test-v3.5.0-steam-tools-bulk.js` 的「交易路径保持实时」守卫合并后仍绿。

## 验证

- `node test/test-v3.6.0-community-patch.js`：47 项全绿
  （A 货币格式化 / B 交易栏标签 / C 交易汇总 / D 评审修正 / E 5 项变异自检）。
- `node test/run-all.js`：全绿。
- 版本号联动：`@version` + `const VERSION` + README/UPDATE/logs 四处同步为 3.6.0；
  旧守卫 `test-v3.2.0-default-off.js` / `test-v3.4.0-my-listings-api.js` 里钉死的版本断言一并同步。

## 待真机确认（离线无法验证）

- 交易页锚点 `div.offerheader:nth-child(1) > div:nth-child(3)` 取自 SEE 原版，
  本仓无交易页真实 DOM 夹具；`resolveTradeAnchor` 已做逐级兜底，但首次上线建议在真实交易页确认挂载位置。
- 交易栏标签的取价走加急通道（350ms 间隔），大额交易（双方各几十件）首次全量取价耗时需实测。

## v3.5.0（2026-12-10） · steam.tools 参考价库（库存估值提速）

日期：2026-12-10

## 背景

库存价格标签与「持仓市值」此前逐件走 `market/priceoverview`，库存通道间隔 1000ms，
大库存要几十分钟；而 steam.tools 已把物品级市场价做成公开 CDN 快照：

- `value/{appid}.json`：`market_hash_name → 美分`（730 37,250 / 570 34,376 / 440 163,354 件）
- `value/753/<2hex>.json`：753 社区物品按 FNV-1a 32 位哈希**前 2 个十六进制字符**分 256 桶
- `data/currency.json`：USD 枢纽汇率（换算到钱包币种）

实测（2026-12-10）：730 449KB gzip / 2.4MB raw；570 425KB / 1.6MB；753 单桶 19.5KB / 45KB。

## 变更

1. **新增参考价库模块**（`SME_BULK_*` / `smeBulk*`）
   - 键编码与 steam.tools 完全一致（`! ' ( ) * ~` 也要百分号转义）；753 分桶口径是
     `fnv1a32Hex2`（32 位哈希前 2 位），**不是**低 8 位。
   - 24h IndexedDB 缓存（`sme_bulk_v1_*` / `sme_bulk_753_*`），失败 10 分钟冷却。
   - 753 按当前库存物品名只取需要的分片；桶数 > 96 才退回全量（11MB raw）。
2. **库存价格标签**：新增 `fetchInvPriceForLabel()`，先等参考价库最多 2.5s，
   命中则显示冷色虚线下划线角标（`sme-ref`），title 标注「steam.tools 参考价 · X 前（非实时）」；
   未命中/无汇率才回退实时 `priceoverview`。
3. **持仓市值**：`dashFetchPrices()` 先查参考价库，缺价再走实时；`fetchInventoryHoldings()`
   保留来源 appid；仪表备注写明「其中 N 件使用 steam.tools 参考价（非实时）」。
4. **交易路径保持实时**：订单簿 / 快速出售 / 批量定价不读参考价库，避免用快照价做交易决策。

## 验证

- `node test/test-v3.5.0-steam-tools-bulk.js`：6 项全绿（含键编码、753 分桶真实值 78、
  接线守卫、2 项变异自检）。
- `node test/run-all.js`：全绿。
- 真实数据抽验：`730-Anarchist` → 分片 78 → 5 美分；CS2 匕首 `70589` 美分 → CNY 471,146 分。

## v3.4.0（2026-12-08） · 适配 Steam 新版挂单接口

日期：2026-12-08

## 背景

用户反馈「我的挂单」相关功能异常。排查依据：

1. 2026-12-08 其乐帖《Steam 新版市场接口变动记录》（t1057571）：挂单列表返回结构改为
   `rgItems` / `cTotal`（不再有 `bMore` / `rgListings` / `cTotalListings`），每页固定 50 条；
   下架改走 `POST /market/actions` 的 `CancelSellListing`，成功判定为 `data === 1`。
2. 本仓取证（2026-12-08 夜）：
   - 匿名请求 `https://steamcommunity.com/market/mylistings/?start=0&count=100` → **HTTP 404**
     （旧 HTML 分页接口已下线）
   - 匿名请求 `/market/actions?q=QueryMyListings&qp=[0,50,{...}]` → **HTTP 401**（存在，需登录）
   - 官方 SSR bundle（`CHKlaeDf.js` / `SbgRxzFM.js` / `UVpOzqfG.js` / `CSYcp6Y1.js`）里：
     `/market/activelistings` 路由 + `QueryMyListings` + `cPerPage:50` + `rgItems` + `CancelSellListing`

结论：旧实现三处同时失效——旧 HTML 分页接口（404）、旧 DOM 通道（新页无 `#my_market_selllistings`）、
旧下架通道（官方页已改用 mutationAction）。其中「三字段必须齐」的格式校验会把 200 + eResult=1
误判成「登录状态异常」，正是用户看到的现象。

## 变更

### 1. 纯计算层（MLAPI-PURE，可离线钉死）
- `smeParseMyListingsResponse`：新旧两套形状都认；缺 `bMore`/`cTotalListings` 不再判失败。
- `smeNormalizeMyListingItem`：字段口径对齐上游 3.2.7 实测——`asset.id`→assetid、`asset.amount`→件数、
  本钱包口径优先 `converted_price`/`converted_fee`（缺失回落 `price`/`fee`，再回落 `steam_fee+publisher_fee`）、
  `status===1` 才算在售（17=待手机确认）、`market_bucket_group_id` 优先做 marketKey、
  `recent_price`/`market_low` 需与挂单币种一致才采用；不可操作项带 `excludedReason` 而不是悄悄丢弃。
- `smeMlPageVerdict`：整页继续 / 末页结束 / 空页 / 重复页 / 短页 / 超长页六种判定。
- `smeMlCoverage`：唯一挂单数 == cTotal 且期间总数未变才算完整。
- `smeCancelVerdict`：只认 `data === 1`（HTTP 200 + 空对象不算成功）。
- `smeMlOverpriced`：三级参考（market_low > recent_price > 同名最低价），都没有则显式 unknown。
- `smeMlNameRefFromItems`：只统计可操作挂单，避免待确认单把基准价拉低。

### 2. IO 层
- `queryMyListingsPage`：`?q=QueryMyListings&qp=[start,50,{category,bGetAllData:true}]` + `x-valve-request-type: queryAction`；
  HTTP 400 转成 `InterfaceChanged`（多半是参数结构又变）。
- `cancelSellListingApi`：`POST /market/actions {m:'CancelSellListing', mp:[id]}` + `mutationAction`，不带 sessionid；
  失败分类 `InterfaceGone`（400/404，可回退）/ `MutationRejected`（业务拒绝，不换接口）/ 超时或解析失败（状态未知，不重复提交）。
- `fetchAllMyActiveListings`：新接口优先，旧 HTML 分页仅在接口层不可用时兜底。
- `smeFetchLegacyInventory`：按 `more`/`more_start` 翻完旧库存，游标不前进即报错。

### 3. UI
- 新版 `/market/activelistings` 面板（`#sme-al-root`）：加载全部 / 筛选 / 只看超价 / 分页 / 全选 /
  下架选中 / 改价重挂选中 / 下架当前筛选 / 停止；单件下架按钮；超价行标红并显示参考价来源。
- `detectPageType` 新增 `mylistings`（`/market/activelistings|buyorders|history`），接入初始化与 SPA 清理。
- 旧 DOM 模块在新页直接让位（不再白等 15 秒）。

### 4. 新增设置项
- 「下架走新版接口」`delistViaActions`，默认开：有官方前端源码取证 + 自动回退旧接口 + 失败显式，
  与 `relistDirectUpdate`（纯推断、默认关）的判定标准不同。

## 验证

- `node --check` 通过。
- 新增 `test/test-v3.4.0-my-listings-api.js`：23 项（13 纯函数行为 + 6 接线守卫 + 4 变异自检），
  其中「解析层退回必须有 bMore → 必须翻红」是本次事故的回归格。
- 全量门禁：`node test/run-all.js`。

## 未做 / 已知边界

- `CancelSellListing` 未在真实登录环境提交下架实测（只读核对官方前端代码 + 文章记录）。
- 新版面板不做「按发货日期/物品分组」与官方行的逐行勾选（那需要把官方 React 表格替换或做脆弱映射）。
- 旧 DOM 模块代码保留（旧页仍可能命中），未删除。

## v3.3.0（2026-12-05） · 存储用量搬进设置页

本版本只做一件事：把已经在跑、但**只有打开控制台才看得见**的存储体积诊断，搬进设置面板做成只读仪表。

---

## 〇、为什么做这一版

`smeLogStorageStats()` 从 v2.0.0（缓存迁 IndexedDB）起就在启动时统计各存储分区的真实 UTF-8 体积：

```
存储占用（UTF-8） | cache=… | KV(IDB 镜像)=… | settings(IDB 镜像)=… | GM=… | localStorage(sme_*)=…
```

但它只走 `L()`（控制台日志），并且在 GM 占用 ≥ 8 MiB 时 `W()` 告警。**用户看不到** —— 而「插件到底占了多少空间 / 为什么越来越慢」恰恰是最常被问的问题。借鉴分析（`docs/BORROWING-ANALYSIS-STEAM-PLUS.md`）里 Steam Plus 的「存储用量仪表」正是这一块。

## 一、改了什么

| 项 | 内容 |
|---|---|
| 新增设置分组 | 「存储用量」：逐项列出 5 个分区的条目数 / UTF-8 体积 / 占比，末尾合计；GM ≥ 8 MiB 时显示迁移提示 |
| 口径单源 | 采集逻辑抽成 `smeCollectStorageStats()`，`smeLogStorageStats()`（启动诊断）与设置页共用，避免两套口径漂移 |
| 交互 | 「重新统计」按钮只重算、不写存储；统计失败时在该分组内显示错误而不是静默空白 |
| 边界 | **只读**：不新增任何删除入口，清理仍走「数据管理 → 清除缓存」 |
| 权限 | 零新增请求、零新增 `@connect`（只读 `GM_listValues` / `GM_getValue` / `localStorage` 与既有内存镜像） |

## 二、刻意不做

- **不做「一键清理」**：删除是不可逆动作，且本仓已有明确的清理入口（数据管理 → 清除缓存）。仪表只负责「让人看见」。
- **不做配额百分比**：GM / localStorage 的配额上限各管理器不同、且不保证可读，写死一个数会变成假信息。只报真实占用。
- **不做后台轮询**：进设置页时统计一次 + 手动「重新统计」即可，避免为 diagnostics 引入定时器。

## 三、验证

- `node --check steam-market-enhancer.user.js` 通过。
- `npm test`（`test/run-all.js`）：本版本引入的失败为 0；全量门禁仍有 **3 组既有红**（`verify-static-guards.js` / `test-strict-mode-static.js` / `test-v3.0.0-lm-handoff.js`），已用 HEAD 基线比对确认与本次改动无关。
- 版本守卫 `test-v3.2.0-default-off.js` 的版本断言、变异锚点与文档同步断言已同步到 3.3.0。
- **未做真机验证**：设置页的实际渲染效果未在浏览器里看过。

## v3.2.0（2026-12-03） · 补 v3.1.1 收尾 + 原地改价改为默认关

本版本**不新增功能**，只做两件事：把 v3.1.1 没做完的收尾补上，以及把一个未经真实环境验证的**写操作**从「默认开」改成「默认关」。

---

## 〇、为什么有这一版（背景）

v3.1.1 的改动被夹带在 commit `733d8a2`（标题是「feat(steam-game-library-viewer): 成就 Tab 合并入主脚本」）里，提交信息与内容不符，收尾也没做干净，遗留 5 处：

| # | 遗留 | 后果 |
|---|---|---|
| 1 | `@version` 改到 `3.1.1`，但 `const VERSION` 还在 `'3.1.0'` | **12 组旧守卫集体变红**（全是「版本号一致」断言） |
| 2 | `@require` 换成 Greasyfork 版本钉版，但 v2.9.2 守卫把「必须含 `@2788cfb`」写死了 | **1 组守卫失配**（v2.9.2 红灯） |
| 3 | 中文 `@description` 里的「挂单：…」整段被删，英文 `@description:en` 却留着 `Listing:` 段 | 中英描述不一致；且与 AGENTS.md「市场增强自有的挂单能力**一律保留**，别连坐删」冲突 |
| 4 | `README.md` 仍写「当前版本 3.1.0」 | 文档漂移 |
| 5 | `UPDATE.md` 仍写「当前版本 3.1.0」 | 文档漂移 |

实测数据（同一套 `test/run-all.js`）：

| 状态 | 失败组数 | 失败项 |
|---|---|---|
| v3.1.1 原样 | **14** | 12 组版本一致断言 + v2.9.2 + 2 个跨仓既有红 |
| 回退到 v3.0.0（本次评估过、已放弃的方案） | 3 | 2 个跨仓既有红 + **v3.1.0 守卫变孤儿（新增红）** |
| **本版本（v3.2.0）** | **2** | 仅剩 2 个跨仓既有红（`inline-sync` / `lm-handoff`） |

> ⚠️ 曾评估「直接回退 v3.0.0」：会让 v3.1.0 的 31 项守卫（含 7 项变异自检）变成孤儿、新增 1 组红，且版本倒退违反语义化版本纪律（回退功能应是 minor/major，不是回滚）。故改为「补收尾」。

---

## 一、修复

### 1.1 版本号三处一致（遗留 1）

- `const VERSION`：`'3.1.0'` → `'3.2.0'`（`@version` 同为 `3.2.0`）。
- 运行时真相源不变：`SME_VERSION = GM_info.script.version || VERSION`。
- **12 组旧守卫恢复绿**。

### 1.2 `@description` 中英一致（遗留 3）

中文描述补回「挂单：上架汇总、超价/低价检测、一键改价重挂（**可选**原地改价·保留排队位·服务端费率核验）、批量下架、批量取消求购单、我的挂单市场排名…」，与英文描述的 `Listing:` 段对齐。

守卫 15（描述只讲功能与场景、长度 ≤ 1200、必须含核心功能关键词）仍然通过 —— 补回的挂单段本就是 v3.1.0 就在的内容，**没有引入更新日志**。

### 1.3 `@require` 钉版守卫重构（遗留 2）

**先说结论：换源本身是安全的。** 实测两份内容逐字节等价：

```
Greasyfork /scripts/608556/2018690/  → 21133 字节 · md5 0123a98910d22b7244fd680d730edb2d
jsDelivr  @2788cfb                   → 21134 字节 · md5 6efd4d116905d203b9f1677c2a35eec0
差异：仅结尾换行
```

Greasyfork 的 `/2018690/` 是**版本号钉版**（不是 `@main`），供应链纪律没有被破坏。**问题出在守卫的实现**：它把「必须含 `@2788cfb`」写死了 → 换源即红，属于「守卫与实现耦合过死」。

守卫改为两层：

| 守卫 | 内容 |
|---|---|
| 守卫 1（离线） | 钉版**形态**：禁 `@main`/`@latest`/`@master`；jsDelivr 必须 `@<commit>` 或 `@<semver>`；Greasyfork 必须带**纯数字版本号段** |
| 守卫 1b（离线） | URL 必须在**已知钉版白名单** `KNOWN_PINNED_REQUIRES` 里 → 换源必须显式更新清单，变更可 review |
| `verify-require-pinning.live.js`（**联网**，按需跑） | 实拉两源比对 MD5，内容不等价即退出码 1 |

新增 3 项变异自检（`@require` 换成 `@main` / Greasyfork 版本段改成 `latest` / 换成白名单外的钉版 URL），确保守卫不是恒绿。

### 1.4 文档版本同步（遗留 4、5）

`README.md` / `UPDATE.md` 的「当前版本」同步到 3.2.0。

---

## 二、行为变更：原地改价改为**默认关**

### 2.1 为什么

v3.1.0 引入的「原地改价优先」（`/market/actions` 的 `UpdateSellListingPrice`）**是一条写操作**，而它的 API 契约——`m`/`mp` 参数结构、`currency + 2000`、双成功码（`eResult === 1 && eUpdateResult === 1`）——是从 [SEE Upgraded 7.7.2](https://steamcommunity.com/sharedfiles/filedetails/?id=3166974093) 的参考实现**推断**的。

v3.1.0 的 changelog 自己写了这条边界：

> `/market/actions` 的参数结构取自 SEE Upgraded 7.7.2 参考实现推断，**登录态写操作离线无法实测**。守卫只证明控制流与纯计算，不证明 Steam 端行为。

也就是说：**31 项守卫（含 7 项变异自检）证明的是「控制流没写错」，不是「Steam 端行为正确」。** 而 v3.1.0 把默认值设成了 `relistDirectUpdate: true` —— 等于所有用户默认都在跑一条未经真实验证的写路径。

这与本脚本既有的纪律冲突：v2.13.0 起，「批量取消求购单」「快速拒绝报价」等写操作**一律默认关**，由用户逐项打开。

### 2.2 改了什么

- `relistDirectUpdate` 默认值 `true` → **`false`**（用户需在设置面板手动开启）。
- 设置项说明补上「★ 默认关：原地改价是写操作，其接口参数尚未在真实挂单上完整验证，建议先改一条挂单确认生效后再开启」。
- **功能本身完全保留**：API、费率核验、60 秒过期守卫、待确认徽章、失败回退链路，一行没删。用户开启后行为与 v3.1.1 相同。
- 旧用户本地存储里已显式开过 `relistDirectUpdate` 的，**不受影响**（默认值只在没有该键时生效）。

### 2.3 用户可见影响

| | v3.1.1 | v3.2.0 |
|---|---|---|
| 新装用户 | 原地改价**默认开** | 原地改价默认关，需手动开 |
| 已手动开过的用户 | 开 | 仍是开 |
| 关闭时行为 | 走下架 + 重挂 | 走下架 + 重挂（不变） |

---

## 三、代码与守卫

| 文件 | 变更 |
|---|---|
| `steam-market-enhancer.user.js` | 版本三处同步 `3.2.0`；`@description` 补回挂单段；`@require` 恢复钉版说明注释；`relistDirectUpdate` 默认 `false` + 设置项说明 |
| `test/test-v3.2.0-default-off.js` | **新增**（41 项）：版本三处一致 / 默认关 + 面板开关仍在 / 描述中英一致 / 写操作默认关纪律 / 文档版本同步 / **5 项变异自检** |
| `test/test-v2.9.2-remote-hardening.js` | 守卫 1 重构为「钉版形态」，新增守卫 1b「已知钉版白名单」，**新增 3 项变异自检** |
| `test/test-v3.1.0-direct-reprice.js` | 「设置项：默认开」改为「默认关」；对应变异自检改为「默认值改回开 → 必须翻红」 |
| `test/verify-require-pinning.live.js` | **新增**（联网，按需跑）：实拉两源比对 MD5 |
| `test/run-all.js` | 注册 `test-v3.2.0-default-off.js` |

### 全量门禁

- 失败组：**14 → 2**。剩余 2 组均为**跨仓既有红**，与本次改动无关：
  - `../shared/test/inline-sync.test.js`（跨仓）
  - `test/test-v3.0.0-lm-handoff.js`（上游归档目录不在本工作区，ENOENT）

---

## 四、已知边界（诚实口径）

- **原地改价的 Steam 端行为仍未经真实挂单实测**。本次只是把默认值改成关（减少暴露面），**没有**补上实测证据。
  下一步应该是拿一条挂单跑一次，确认：(a) 价格真的变了 (b) 排队位真的保留了 (c) 失败时真的回退了 —— 并把结果记进本文件。
- 守卫 1b 的白名单是**人工维护**的：换源时必须同时改脚本头 + 白名单 + 跑联网核验脚本，三步缺一不可。
- 联网核验脚本依赖两个 CDN 可达；网络不通时它会退出码 1（属于「核验未完成」，不是「核验通过」）。

---

## 五、引用

- [Steam Market Listings Group](https://keylol.com/t1045939-1-1)（原作者 RayRoad，MIT）—— 挂单管理浮窗的独立维护方，v3.0.0 起移交
- [Steam Economy Enhancer Upgraded 7.7.2](https://steamcommunity.com/sharedfiles/filedetails/?id=3166974093) —— 原地改价与费率核验的参考实现

## v3.1.0（2026-11-29） · 原地改价优先 + 服务端费率核验 + 价格快照过期守卫

参考 `reference/Steam-Economy-Enhancer-Upgraded.js`（SEE Upgraded 7.7.2）的新市场写操作范式。先划边界：

| 能力 | 资产风险 | 结论 |
|---|---|---|
| 原地改价（UpdateSellListingPrice） | 只改自己挂单的价格，保留排队位 | 做，开关默认开，失败回退旧链路 |
| 服务端费率报价（QueryFeeStructure） | 无（只读） | 做，改价前核验 |
| 价格快照过期守卫 | 无（防过期盘口改价） | 做，60 秒 |
| 自动手机确认 | 需交出令牌控制权 | **不做**（只标记待确认，由用户在手机上点） |

## 新增

- **原地改价优先**（`relistDirectUpdate`，默认开）：
  - 新 API `updateSellListingPrice(listingid, sellerCents, currencyId)`：POST `/market/actions`，
    头 `x-valve-request-type: mutationAction`，体 `{m:'UpdateSellListingPrice', mp:[listingid, sellerCents, currency+2000]}`；
    同源 cookie 鉴权**免 sessionid**（旧版下架/重挂才需要，改惰性 `ensureSessionId` 只在回退路径取）。
    成功判定 `eResult===1 && eUpdateResult===1` 双校验，否则 throw 走回退；
    返回 `{requiresConfirmation, sellerCents}`（`bRequiresConfirmation` / `nPrice`）。
  - 接入两条流程：汇总页 `handleRelist`、我的挂单页 `onRelistOverpricedMyListings`。
    直改成功：更新内存价格口径（buyerPrice/sellerPrice）、我的挂单行就地更新
    （`updateMyListingRowPrice`，多语言「你将收到 / You will receive / Sie erhalten / Вы receberá…」前缀保留换金额）、
    摘超价标记 + `myListingsPriceCheck.delete`；节流 `sleep(randInt(INV_REQUEST_DELAY, +500))`。
    直改失败（接口拒绝/网络异常）：catch 内回退原「下架 + 等回库 + 重挂」，行为不劣于旧版。
  - **手机确认单**：`requiresConfirmation` 计入 `pendingConfirm`，完成文案单列提示；
    我的挂单行 `markMyListingPendingConfirm` 打 ⏳待确认徽章（`data.pendingConfirm=true`）。
- **服务端费率核验**：
  - `fetchUserBillingInfo()`：`/market/userbillinginfo`，会话缓存 + pending 去重。
  - `fetchServerFeeStructure(appid, currency)`：`QueryFeeStructure`（queryAction），按 `appid:currency` Map 缓存，
    失败负缓存 10 分钟（不反复打失败接口）。
  - 纯计算层（vm 可切出，无 DOM/GM 依赖）：
    - `smeValidBillingWallet` / `smeValidFeeStructure`：入参校验，缺字段返回 null 不硬算。
    - `smeServerListingQuote(sellerCents, fees, wallet)`：base 向上取整到 `wallet_currency_increment`，
      费 = max(min, round(trunc(base×rate)/inc))×inc，`fee_cap` 封顶，rate≤1e-7 视 0；
      返回 `{seller, steamFee, publisherFee, price}`。
    - `smeServerQuoteAtAsk(askCents, fees, wallet)`：二分反推（40 轮）给定买家价对应的到手价。
  - 汇总页改价前 `Promise.race` 4 秒超时取服务端报价，与本地估算差异在确认框明示；超时/失败不阻塞改价。
- **价格快照 60 秒过期守卫**：`showPriceDialog` 记录 `openedAt`，OK 点击时超 60000ms 拦截 + toast 提示重新取价；
  对话框模板加提示行「价格快照 60 秒内有效」。
- **瞬态重试白名单补全**：`RETRY_MSG_RE` 增补 `刷新页面 | refresh the page and try again | 物品服务器 |
  unable to contact the game's item server | item server may be down`。

## 代码与守卫

- `test/test-v3.1.0-direct-reprice.js` **31 项**：
  - A 纯函数 vm 切片 14 项（报价取整/封顶/零费率/二分反推/200 档单调一致性抽样）；
  - B 接线守卫 10 项（直改优先分支、回退链路、待确认徽章、60 秒 gate、设置默认值、重试白名单等）；
  - C 变异自检 7 项（mustFlip：注入违规后守卫必须翻红，防恒绿）。
- 已登记进 `test/run-all.js` GUARD_FILES。
- 全量门禁：失败集合与 HEAD 基线完全一致（仅既有的 `../shared/test/inline-sync.test.js` 与
  `test/test-v3.0.0-lm-handoff.js` 两组——后者因上游归档目录不在本工作区 ENOENT，均非本次引入）。
- 版本三处同步：`@version` / `const VERSION` / 运行时 `GM_info`（真相源）。
  `@description` 只加功能描述不带版本号（守卫 15）。

## 已知边界（诚实口径）

- `/market/actions` 的参数结构（`m`/`mp`、currency+2000、双成功码）取自 SEE Upgraded 7.7.2 参考实现推断，
  **登录态写操作离线无法实测**。守卫只证明控制流与纯计算，不证明 Steam 端行为。
  首次使用请先在一条挂单上试改，确认生效（或正确回退）再批量。
- 我的挂单页超价重挂跨游戏，不做单 appid 服务端费率核验（费率按游戏不同）；汇总页单游戏场景才核验。
- 直改成功后 Steam 端价格生效可能有短暂延迟，行内更新的是脚本口径价格；以页面刷新后的真实价格为准。

## v2.13.3 · 交易报价「选中全部物品」修复

## 问题

交易报价页（`/tradeoffer/new/`）点「选中页面全部物品」报错：

```
选中全部物品失败: Failed to execute 'querySelectorAll' on 'Document':
'.inventory_ctn:visible > .inventory_page:visible > .itemHolder:visible, ...'
is not a valid selector.
```

## 根因

`selectAllItemsOnPage` 的选择器用了 `:visible` 伪类 —— 那是 **jQuery/Sizzle 扩展**，原生 `document.querySelectorAll` **不支持**，遇到即抛 `SyntaxError`。

更坑的是：原选择器是「`:visible` 分支 `,` 合法兜底分支」用逗号拼在同一个字符串里。`querySelectorAll` 解析时是对**整个选择器列表**做校验，只要其中一个 selector group 含非法伪类，**整个调用就抛错** —— 本应生效的合法兜底分支（`.inventory_ctn > .inventory_page:not([style*="none"]) > .itemHolder:not([style*="none"])`）也被连累，永远走不到。于是「选中全部物品」恒报错。

老 bug：从 1.5.0 起一直存在（那行代码从未改过）。

## 修复

`selectAllItemsOnPage` 改用：

1. **合法结构选择器**：`.inventory_ctn > .inventory_page > .itemHolder`（取所有页的 holder）。
2. **JS 可见性过滤**：`.filter(el => el.offsetParent !== null)` —— 等价 jQuery `:visible`，只保留当前可见页的 holder，兼容 `display:none` / `visibility` 等隐藏方式，不依赖 `style` 属性的精确字符串匹配（比 `:not([style*="none"])` 更稳）。

## 守卫

- `test/test-v2.13.3-trade-select-all.js` **3 项**：1 接线（全文件禁止 `querySelector*` 实参含 `:visible`/`:hidden` + `selectAllItemsOnPage` 用合法选择器 + `offsetParent` 过滤）+ 2 变异验证（加回 `:visible` / 删掉 `offsetParent` 过滤 → 守卫均变红）。
- 顺带全文件扫描：确认无其他 jQuery 专属伪类（`:visible`/`:hidden`/`:contains` 等）误用在原生 `querySelector*` 上。
- 全量门禁 `node steam-market-enhancer/test/run-all.js` 全绿。

## v2.13.2 · 快速出售取价提速

## 问题

v2.13.1 修好卡牌判定后，价格能取到了，但用户反馈「比较慢」——点一张卡右侧快速出售面板的价格要等好几秒才出来，批量出售卡牌时逐件取价也慢。

## 根因

取价链路有三处串行浪费：

1. **`fetchInventoryOrderBook` 串行取两个价**：先 `await fetchInvPriceOverview`（最低卖单），再 `await fetchOrderBookByPage`（最高买单，抓整个 listings 页 HTML）。两者取不同数据、走不同通道，本可并行，却被串行 → 时间叠加。
2. **`fetchInvPriceOverview` 任务体前置 `sleep(1000)`**：每个未命中缓存的请求都白等 1 秒再发出（`await sleep(attempt === 0 ? INV_REQUEST_DELAY …)`），首请求体感差。其实请求间隔本可由通道 `gapAfter` **后置**承担（节流下一请求，不延迟当前结果）。
3. **库存价格标签与单品/批量取价共用 `smeChInvPrice` 串行队列**：`inventoryPriceLabels` 默认开启，进库存页就给可见物品刷价格标签，全部排进同一队列。用户点一张卡时，取价请求排在标签队尾 —— 可见物品多时要等几十秒。

## 修复

- **并行化**：`fetchInventoryOrderBook` 改用 `Promise.all` 同时取 priceoverview 与 orderbook，单品面板价格显示时间约减半。
- **后置节流**：去掉 `fetchInvPriceOverview` 的前置 1s sleep，改由通道 `gapAfter: INV_REQUEST_DELAY` 后置节流 —— 当前请求立即发出，间隔作用于下一请求，防 429 强度不变，首请求少等 1s。
- **加急通道**：新增 `smeChInvPriceUrgent`（gapAfter 350ms），单品快速出售面板 / 批量出售取价走加急，与库存标签的 `smeChInvPrice` 队列隔离，不再被标签排队堵塞。两个通道都过全局窗口（62s/100 次）兜底，合计不撞 429。urgent 请求不参与 `invPricePending` 去重（不等排在队尾的在途 Promise），但写同一缓存，普通标签后续命中即跳过，不会重复请求。
- **批量按需取价**：`computeBatchPrice` 按定价模式取价 —— `instant` 才抓整页 orderbook（要最高买单），默认 `match`/`undercut` 只取最轻的 priceoverview（最低卖单），不再白抓整页。
- **批量预取**：批量出售对话框打开即后台限量（并发 3）预热最低卖单价缓存，默认模式点确认后命中缓存秒出；关闭/确认时取消未完成的预热。

## 守卫

- `test/test-v2.13.2-quicksell-speed.js` **5 项**：1 接线（并行 + 加急通道 + 按需取价 + 预取 全部到位）+ 4 变异验证（删 Promise.all / 抹加急通道 / 加回前置 sleep / 删预取 → 守卫均变红）。
- 全量门禁 `node steam-market-enhancer/test/run-all.js` 全绿。

## v2.13.1 · 修复「出售所有卡牌」恒提示没有可出售的卡牌

## 问题

用户实测：点「出售所有卡牌」恒提示「没有可出售的卡牌」，快速出售/批量出售的定价也异常。

## 根因

Steam 库存**现代格式**里 `description.type` 是「`<游戏名> Trading Card`」（如
"Team Fortress 2 Trading Card"）而非字面量 "Trading Card"，且 `tags` 是**数组**
（`category`/`internal_name`）。旧 `isTradingCard` 两道判定对真实数据双双失效：

1. `tags.item_class` 对象式检查 —— 数组没有 `.item_class` 属性，恒不命中；
2. `type` 只做 `'trading card'` / `'交易卡牌'` **精确匹配** —— 带游戏名前缀恒 false。

→ `collectSellableItems(isTradingCard)` 恒空 → 恒提示「没有可出售的卡牌」；
→ `getItemPriceInfo` 恒走 misc 价格档 → 出售定价异常。

同款坑的实测口径见同仓 steam-badges-card-view `isTradingCardDesc`（v1.20.0）。

## 修复

- `isTradingCard`：① tags 权威标记 `item_class` / `item_class_2`（数组与旧对象形状
  均兼容，新增 `invTagList` 归一化）；② 兜底 `type` 以 Trading Card / 交易卡牌 /
  集换式卡牌 结尾（容忍游戏名前缀、大小写不敏感）。
- `isFoilTradingCard`：对齐 `isFoilCardDesc` —— `cardborder_1` 标签优先，
  兜底 type/name/market_hash_name 含 Foil / 闪亮 / 闪箔。

## 守卫

- `test/test-v2.13.1-card-detect.js` **12 项**：1 夹具区分度 + 7 行为（现代 EN type、
  数组 tags、中文后缀、旧格式兼容、非卡牌负例、闪卡、普通卡）+ 1 端到端形状 + 1 接线 + 2 变异验证。
- 全量门禁 `node steam-market-enhancer/test/run-all.js` 全绿。

## v2.13.0（2026-11-25） · 求购余额试算 + 批量取消求购单 + 报价快速拒绝/纯收礼接受

SIH 拆包借鉴 **Step 2**（写操作扩张）的落地版本。先划边界，再落功能：

| 操作 | 资产风险 | 结论 |
|---|---|---|
| 求购余额试算 | 无（只读） | 做，默认开 |
| 快速拒绝报价 | 无（对方可重发；不可撤销） | 做，开关默认关 |
| 纯收礼接受 | 无（我方不出任何物品） | 做，开关默认关；带备注 / 好友关系不确定 → 不接受 |
| 批量取消求购单 | 资金退回钱包，只丢排队位 | 做，开关默认关 |
| 双向报价自动接受 | 估价、暂挂期、钓鱼报价 | **不做** |
| 快速创建求购单 | 花钱包余额 | **不做**（脚本不代下单） |
| Steam 令牌自动确认 | 需交出令牌密钥 = 交出全部交易控制权 | **不做** |

## 新增

- **求购余额试算**（只读，`buyOrderBudgetCheck` 默认开）：订单深度页显示「数量 × 单价 = 合计」，对照钱包余额给出
  够付 / 超出多少 / 最多可买几件；带 ×10 快捷档。借鉴 SIH 的求购单余额约束，但**只算不拦、零请求**。
  余额取不到（新版 React 市场页不暴露 `wallet_balance`）时明确写「未取到」，不把缺失当 0。
- **批量取消求购单**（`marketCancelBuyOrders` 默认关）：「我的挂单」页工具栏新增「取消求购单」按钮，
  二次确认（列出数量与将退回的金额）后取消当前页面已加载的求购单；可随时停止；遇 429 立即中止、连续失败 3 次熔断。
  只有求购单没有卖单的账号也会出现工具栏。
- **收到的报价页快捷操作**（新增页面匹配 `/id/*/tradeoffers`、`/profiles/*/tradeoffers`）：
  - `tradeQuickDecline`（默认关）：逐条「脚本：拒绝」+ 工具栏「快速拒绝」批量。拒绝不要求纯收礼。
  - `tradeGiftAccept`（默认关）：仅对「对方有物品 + 我方无物品 + 页面没有『我方给出』区块」的报价提供「脚本：收礼」与「批量收礼」；
    带备注的不接受；`tradeGiftFriendsOnly`（默认开）要求对方在好友名单内。
  - 确认弹窗列出将处理的报价与**每个被跳过项的原因**；取消则零写请求。队列可停止、429 立即中止。
  - Steam 要求确认的接受会标记「已接受，待手机/邮件确认」——脚本不做令牌确认，由用户在手机上点。
  - 两个写开关都关时，报价页**不注入任何东西**。

## 代码与守卫

- 纯计算层：`smeBuyOrderBudget`、`smeClassifyTradeOffer`（写操作白名单）、`smePlanTradeOffers`、`smeTradeOfferAcceptState`。
- 流程：`collectMyBuyOrderRows` / `cancelBuyOrder` / `onCancelMyBuyOrders`；
  `parseTradeOfferElement` / `loadFriendAccountIds` / `acceptTradeOffer` / `declineTradeOffer` / `runTradeOfferQueue` /
  `initTradeOffersInbox` / `cleanupTradeOffersInbox`。
- 接口依据：取消求购单 `POST /market/cancelbuyorder/`（`sessionid` + `buy_orderid`）与 SIH、同仓库 steam-economy-enhancer 一致；
  接受报价 `POST /tradeoffer/<id>/accept`（`sessionid, serverid=1, tradeofferid, partner, captcha=`）与返回体
  `needs_mobile_confirmation / needs_email_confirmation / tradeid` 取自 SIH v2.14.5。
- `test/test-v2.13.0-buyorder-tradeoffer.js` **25 项**：6 纯函数行为 + 7 接线/开关默认值/路由 + 1 SSA 红线 + 1 版本
  + 4 变异验证 + 8 项真源码流程仿真（限定好友收礼、取消零写、好友名单取不到全部跳过、不限定好友、批量拒绝、
  429 即停与中途停止、待确认标记、逐条按钮）。改后 `npm test` 全绿。

## 已知边界（诚实口径）

- 报价页、求购单接口、好友名单页**都需要登录态，离线无法实测**。守卫里的流程仿真只证明控制流，不证明 Steam 端行为。
  报价页的 DOM 结构（`#tradeofferid_<id>`、`.tradeoffer_footer`、`.tradeprimary`、`.tradesecondary`、`.tradeoffer_note`）
  参照 SIH 所依赖的结构；首次使用请先在一条报价上点逐条按钮试，确认结果标记正确再用批量。
- 「仍有可用操作入口」以页面自己的接受/拒绝链接为准；Steam 改版导致识别不到时，会明确提示「未识别到报价」而不是乱动。
- 备注标签因界面语言而异：剥不掉标签的语言里，无备注的报价会被当成「带备注」→ 不接受（方向是不接受）。
- 好友名单只读首页已加载的好友；名单很长时未加载的好友会被判为「不在好友名单内」而不接受。
- 拒绝报价的请求参数（`sessionid, serverid=1, tradeofferid`）按 Steam 页面脚本与 SIH 接受请求同构推断，未单独取证。
- 批量取消求购单只处理**当前页面已加载**的求购单，不做跨页收集。

## v2.12.0（2026-11-25） · 成交量柱 + 跨页批量下架自动化

推进 SIH 拆包借鉴 **Step 1**（见 `docs/sih-unpack-analysis.md` 候选 #2 与写操作分析）。

## 新增

- **价格图成交量柱开关**：
  - 在价格历史 SVG 图底部叠加半透明成交量柱（占图高 28%，零额外请求，复用现有采样点 `v`）。
  - 价格历史时间范围栏右侧新增「成交量柱」快捷切换按钮；设置面板「基础设置」提供 `showChartVolume` 开关（默认开）。
- **跨页批量下架自动化**（写操作，下架可逆——物品回库存）：
  - 我的挂单页新增「跨页下架」按钮，受设置开关 `marketAutoDelist` 控制（默认开）。
  - 通过 `/market/mylistings/?start=&count=100` 跨全部分页收集活跃卖单（复用 `parseMyListingRow`，自动排除求购单行、按 listingid 去重）。
  - 范围弹窗二选一：**全部** / **仅超价单**（可再按搜索框关键词过滤）。仅超价单优先用本页「选超价」检测结果；
    跨页行按**同名物品**套用本页建议买家价；无参考价的挂单计入「不会动」并在弹窗列明数量（unknown ≠ 不超价，但也绝不凭未知价格下架）。
  - 队列可随时点「停止」——当前这件请求完成后停手。停止按钮**只在跨页下架运行期间出现**（选超价 / 批量下架 / 超价重挂的循环不响应停止标志，不给点了没用的按钮）。
  - 遇 **429 立即中止**（不套 `withMarketRetry`——它会退避 30–45 秒重试 3 次）；非 429 连续失败 3 次也中止。
  - 接口异常（登录态失效 / 返回零行 / 结构变更）**明确报错**，不再静默当成「没有符合条件的挂单」。

## 代码与守卫

- 纯计算层 `smeChartVolumeBars`、`smePlanBatchDelist`（含 `nameRef` 回退与 `unknownCount`）、`smeDelistRateGuard`。
- 流程函数 `fetchAllMyActiveListings`、`buildMyListingsNameRef`、`showAutoDelistScopeDialog`、`onAutoDelistAllPages`。
- `test/test-v2.12.0-volume-and-autodelist.js`：**26 项** = 5 纯函数行为 + 7 接线/开关 + 1 版本 + 4 变异验证 + **9 项真源码流程仿真**（桩替换请求层与 DOM，验证跨 3 页去重收集、429 零重试即停、中途停止、连续失败熔断、仅超价单、弹窗取消/禁用、收集阶段停止、接口异常零写请求）。
- 改后 `node --check` 通过，`npm test` 全绿。

## 已知边界（诚实口径）

- `/market/mylistings/` 需要登录态，**离线无法实测**：流程仿真只证明控制流，不证明 Steam 端接口行为。首版真实使用请先小范围验证（如搜索词只匹配 1–2 件）。
- 仅超价单的跨页判断依赖「同名 = 同物品」。显示名相同但 `market_hash_name` 不同的物品会被一并套用参考价；无参考价的不会被下架。

## v2.11.0（2026-11-25） · 防低卖保护

拆包研读 Chrome 插件市场 **Steam Inventory Helper v2.14.5**（CRX3，68MB / 1616 文件），
把其库存页「instant-sell protection」思路落到本脚本：**只提示，不拦截**。

## 新增

- 快速出售 / 出售多件：拟售价明显低于市场参考时警告
  - 跌幅 ≥ 30% → 红警；≥ 15% → 橙警
  - 参考价 = 在售最低挂单优先；无挂单时退回已缓存的历史中位价（零新请求）
  - 参考来自最近成交且 > 7 天 → 橙警「参考价值下降」，不当硬锚
  - 售价或参考未知 → 不提示（unknown ≠ 0）
- 设置：防低卖保护（默认开）/ 阈值 30% / 成交参考有效期 7 天

## 代码

- 纯计算层 `smeLowSellGuard` + 参考源组装 `smeLowSellReference`，标记块独立
- `test/test-v2.11.0-low-sell-guard.js`：16 项（含 2 项变异验证），注册进统一 runner
- `@version` / `const VERSION` / README / UPDATE.md / docs/script-versions.md 同步

## v2.9.3（2026-11-21） · 防假求购检测

> 基线：v2.9.2
> 驱动：用户要求调研三个老挂刀/比价脚本，把仍有参考价值的规则集成进来
> 性质：新增一个防钓鱼提示 —— 不改任何既有取数路径与 UI 结构

---

## 一、调研结论（三个老脚本）

### ① greasyfork 35597「饰品比例计算脚本」v1.9（2018，作者 out）
- 机制：C5/BUFF/IGXE/V5FOX 详情页显示 Steam 盘口 + 税后 + 比例；`calcfee` 线性迭代税后反推。
- 结论：**无集成价值**。item_nameid 提取（`Market_LoadOrderSpread`）、itemordershistogram、
  税费反推 SME 全部已有且更优（v2.3.0 二分版收敛性优于线性迭代）；四站页面选择器是
  2018 年的，全部过时（各站多次改版），且 SME 不跑在这些站点上。

### ② greasyfork 411234「饰品比例列表计算」v0.1.23（~2020，作者 sourcewater）
- 机制：BUFF/C5/IGXE 列表页批量显示比例；g_rgWalletInfo + economy_common.js 官方费率；
  分批限速（32 个一半）。
- 结论：**无集成价值**。批量扫描、限速、官方费率算法 SME 全部已有（RATIO_SCAN_BATCH/
  SCAN_GAP、v2.3.0 精确费率层）。其 `buy_order_graph[0][0]` 取图首点的口径反而不如 SME
  用的 `highest_buy_order` 字段准确。

### ③ greasyfork 410137「网易BUFF价格比例(找挂刀)插件」v2.4.45（活跃维护）
- 机制：BUFF 全站比例标注、比例排序、渐变色、Steam 连接性检测、24h 销量、**防假求购检测**。
- 结论：**集成 1 项 —— 防假求购检测**（SME 没有、真实反欺诈价值）。
  其余不集成：比例渐变五色（0.9/0.8/0.74/0.67）与 SME 的 good/mid/bad 阈值口径不同
  （SME 比例分母是 24h 中位价，不是最低在售价税后，阈值不可搬）；在售数量/价格门槛是
  BUFF 列表页场景（跳过公共商品），SME 池子扫描的是自己库存不适用；24h 销量/连接性
  检测/汇率换算 SME 已有对应实现。

## 二、防假求购检测（规则移植）

**规则语义**（viableScale 规则，作者社区实测）：
- 求购比例 = BUFF 最低在售价 ÷ 该求购档税后到手（`getScale` 口径）。
- 比例 < 1 的档 = 接求购比在 BUFF 直接卖更赚 → "诱饵档"。
- 统计诱饵档求购份数总和：1-2 份 → 红警「小心卖家自设虚假求购单」；3-4 份 → 橙警
  「比例低于 1 的求购单过少」；0 或 ≥5 份 → 不提示（大面积低于 1 属市场异动，不是钓鱼）。

**SME 侧实现**：
- 纯函数 `ratioDetectFakeBuyOrders(buffLowCnyCents, buyLevels, receivedFn)` 放在挂刀比价
  纯计算层（v2.2.4 层内追加）；到手价通过参数注入 `priceBeforeFees`（v2.3.0 二分精确版）。
- 渲染 `paintFakeBuyOrderWarn`：比价表渲染后异步追加（不阻塞主表），插入到说明行之前；
  gen 代号校验防旧面板写入；请求失败静默（提示 ≠ 主数据）。
- 数据流零额外成本：BUFF 最低价复用比价结果 `data.buff.lowCny`；求购档位走
  `fetchCnOrderBook`（与国区盘口区块共享 60s 模块级缓存）。
- 与原版的差异：原版在 BUFF 页面用 `buy_order_table` DOM；SME 用结构化国区求购档
  （`smeParseCnyOrderTable` 前 10 档 + v2.3.0 严格校验），无汇总行需要排除。

## 三、守卫（test/test-v2.9.3-fake-buy-orders.js，9 项全绿）

- 行为 1-6（vm 提取真源码 + 注入固定费率到手函数）：非法输入 none / 全档 ≥1 不提示 /
  1-2 份 red / 3-4 份 orange / ≥5 份 none / minScale 与非法档跳过。
- 接线守卫：draw() 调用检测、BUFF 非空判断、fetchCnOrderBook + priceBeforeFees、
  失败静默、渲染代号校验。
- 变异验证：阈值 `lowQty >= 1` 改成 `>= 0` → 0 份场景翻红（证明守卫能区分原版与变异）。

## 四、验证

- `node test/test-v2.9.3-fake-buy-orders.js` → 9/9 PASS。
- `node test/run-all.js` → 全部通过（exit=0，65.3s）。

## v2.9.2（2026-11-21） · 远程数据加固

> 基线：v2.9.1
> 驱动：与愿望单脚本（SWE 1.4.31）同款加固思路的横向排查
> 性质：**远程数据层加固** —— 不改任何功能与 UI，不动 FxCore / smeRequest / 比价熔断层

---

## 一、排查结论

逐层过了一遍全部远程数据加载点，防御水平评估：

| 层 | 现状 | 结论 |
|---|---|---|
| 汇率锚（FxCore 内联副本） | 4 源有序回退 + payload 日期闸门 + 双锚点 + 快照 + 救援键 + 单飞 | ✅ 已完善，且属 `shared/fx-core` 逐字节副本，按纪律不动 |
| Steam 域请求（smeRequest） | 全局 62s/100 闸门、429 只挡不删冷却、Retry-After 透传 | ✅ 已完善 |
| 挂刀比价（buff/uuyp） | 平台级熔断 30min + 单物品退避 + 渠道限速 | ✅ 已完善 |
| 比价 ID 索引 | 30 天 TTL 双读缓存 + digest 校验，**但单 base** | ⚠️ P1 |
| `@require` 共享宿主 | **`@main` 未钉版** | ❌ P0 |
| `@connect` 声明面 | `latest.currency-api.pages.dev` 已声明但无调用 | ⚠️ P2 |

## 二、P0：`@require` 钉版

```diff
-// @require https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@main/libs/sglv-plugin-host.lib.js
+// @require https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@2788cfb/libs/sglv-plugin-host.lib.js
```

- 风险：`@main` 意味着 steam-namespace 任何 push 都立即改变所有用户的执行代码，而 host
  还带 `__PLUGIN_HOST__.registerPlugin` 注入能力（本脚本 L54-60 消费），属供应链风险。
- 钉版前验证：`@main` 与 `@2788cfb` 逐字节 MD5 一致
  （`6efd4d116905d203b9f1677c2a35eec0`，2026-11-21 比对；上游 v0.3.0，与 SWE 钉的同一 commit）。
- 升级方式：手动换 commit，脚本头注释里留了 MD5 与日期。

## 三、P1：比价 ID 索引双 base 回退

```diff
-const RATIO_INDEX_BASE = 'https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@main/data/';
+const RATIO_INDEX_BASES = [
+    'https://cdn.jsdelivr.net/gh/SmallRob/steam-namespace@main/data/',
+    'https://raw.githubusercontent.com/SmallRob/steam-namespace/main/data/',
+];
+let ratioIndexPreferredBase = 0;
+
+async function ratioFetchIndexJson(path, timeout) { /* 逐 base 尝试 + 成功置顶 + 全败抛错 */ }
```

- 风险：缓存过期（30 天 TTL）或首装用户遇上 jsdelivr 失败时 `ratioLoadIndex` 直接 throw，
  整个挂刀比价功能不可用。
- 策略：轻量（有序尝试 + 成功 base 置顶 + 会话级记忆）。ID 索引请求频率极低（30 天缓存），
  **不需要** SGLV 那套持久化退避层（`sglv_cache_remote_*` 模式）。
- 纪律：数据 URL 保持 `@main`（数据 @main、lib 钉 commit 的既定分工）。

## 四、P2：删冗余 `@connect`

`latest.currency-api.pages.dev` 在 v2.2.0 收敛到 FxCore 时就因「镜像间日期差一天」弃用，
声明残留至今。删除以缩小权限面（油猴权限最小化原则）。

## 五、守卫（test/test-v2.9.2-remote-hardening.js，8 项全绿）

- 守卫 1：`@require` 禁止 `@main`；jsdelivr gh 引用必须钉 commit 或语义化版本。
- 守卫 2：`RATIO_INDEX_BASES` ≥2 个 base，含 jsdelivr + raw，均指自家数据仓。
- 守卫 3：`ratioLoadIndex` 必须走 `ratioFetchIndexJson`，不得直连 `gmFetchJson`；旧单 base 常量已删。
- 守卫 4：`@connect latest.currency-api.pages.dev` 不得回写。
- 行为 1-4（vm 提取真源码执行）：首选成功只打一次 / 回退成功置顶、后续直走 raw /
  全败抛最后一个错误（unknown≠0）。
- 变异验证：删掉置顶逻辑 → 行为断言翻红（证伪字符串匹配式守卫）。

## 六、验证

- `node test/test-v2.9.2-remote-hardening.js` → 8/8 PASS。
- `node test/run-all.js` → 全部通过（exit=0，65.3s，含 `../shared/test/inline-sync.test.js`）。

## v2.6.0 · 盘口比价合并页 + 订单簿瘦身

> 基线：v2.5.0
> 驱动：用户实拍三张截图（订单深度页国区盘口藏得太深 / 订单深度内容过多 / 挂刀比价独立成页）
> 性质：**纯 UI 重排** —— 取数路径、算法口径、溢价率公式一律未动

---

## 一、实拍暴露的两个问题

### ① 国区盘口（CNY 真实五档）藏在订单深度页最底部

v2.4.0 把国区盘口挂在订单深度页末尾。实拍该页（AK-47 | Redline）：

- 买盘 **169 档**，「显示前 85 档」→ 买单那一列就是 85 行；
- 国区盘口在**滚到最底**才出现（第二张截图）；
- 而「挂刀比价」是另一个独立标签页（第三张截图）。

结果：两个性质相同的内容（**跨市场价差参考**）分居两处，
其中「国区五档」这一块还被压在一个几百行长的列表下面。

### ② 订单深度页内容过多

卖单 9 档 / 买单 169 档，两侧都直接铺在面板上（`align-items:start` + 各自撑高），
页面高度 = 买盘行数 × 行高 —— 实测面板被撑到数千像素，
什么对比都做不了，只能一路往下滚。

---

## 二、本版怎么改

### ① 合并成「盘口比价」页

| | v2.5.0 | v2.6.0 |
|---|---|---|
| 国区盘口 | 订单深度页**最底部** | **盘口比价页上半部（第一屏）** |
| 挂刀比价 | 独立标签页（仅 CS2/DOTA2） | 盘口比价页下半部（非 CS2/DOTA2 降级为一行提示） |
| 国区盘口开关 | 订单深度控制条 + 设置页 | **区块标题行（页内直接勾）** + 设置页 |
| 「盘口比价」Tab | — | **恒存在**（国区盘口对任意市场物品都可用） |

Tab 恒在的理由：旧 Tab 只在 CS2/DOTA2 出现，是为挂刀比价限的；
但国区盘口（`itemordershistogram?country=CN&currency=23`）对**任意**市场物品都成立，
把整页藏起来等于把「对所有物品都可用」的功能也一起藏了。

### ② 订单簿改「固定高度 + 内部滚动」

```css
.sme-order-scroll{max-height:var(--sme-ob-scroll-h,420px);overflow-y:auto;overflow-x:auto;…}
.sme-order-scroll .sme-order-head{position:sticky;top:0;z-index:2;background:#232730}
```

- 标题（卖单/买单）留在滚动区外 → 永远可见；
- 表头 sticky 吸顶；
- 两侧各自独立滚动 → 面板高度封顶；
- **档数滑杆语义不变**：仍决定渲染多少档，只是不再把页面撑长。

> 顺带收益：两侧高度差极大时（卖 9 档 / 买 169 档）尤其明显 —— 页面不再被买盘单方面拉长。

### ③ 溢价率锚点改为自取

v2.5.0 的溢价率靠「订单深度页把 `data.lowestSell` 传进来」，
搬到独立页后没有传参来源 → 新增 `getLocalLowestSellCents()`：

- 优先复用已加载的 `orderBookData`；
- 没有则走 `fetchOrderBook(false)` —— **SSR 路径零网络请求**；
- 取不到如实返回 0 → 溢价率显示「本币市场暂无在售，无法计算」，**绝不硬算**。

---

## 三、代码地图

| 位置 | 改动 |
|---|---|
| `renderOrderSection` | 表头与行移入 `.sme-order-scroll`（标题留在区外） |
| `renderOrderBookContent` | 删除国区盘口挂载 + 控制条里的「国区盘口」开关 |
| `renderCnOrderBookBlock` → `renderCnOrderBookSection` | 搬家 + 改名；新增页内开关与「⟳ 刷新」 |
| `renderRatioPane` → `renderRatioSection` | 拆成区块函数；非 CS2/DOTA2 降级为提示；刷新按钮改为区块内作用域查询 |
| `renderComparePane` | **新增**：合并页，依次渲染国区盘口 → 挂刀比价 |
| `getLocalLowestSellCents` | **新增**：溢价率的本币锚点 |
| `_cmpRenderGen` | **新增**：合并页渲染代号（旧回调失效） |
| `createPanel` / `switchTab` | Tab 恒存在；`ratio` → `compare` |

---

## 四、守卫

- **新增** `test/test-v2.6.0-compare-tab.js`（已注册进 `npm test`）：
  合并页同时渲染两块 / 国区盘口排在上面 / 订单深度页不再挂国区盘口 /
  滚动容器有 `max-height` + `overflow-y:auto` / 页内开关存在 / Tab 恒存在 /
  旧入口（`renderRatioPane` / `renderCnOrderBookBlock` / `sme-tab-ratio`）清理干净；
  **6 类变异自检**（去掉国区盘口 / 调换顺序 / 挂回订单深度 / 去掉固定高度 /
  Tab 退回条件挂载 / 摘掉页内开关）全部报红。
- **守卫 16 按新契约重写**：函数改名、挂载点搬家、页内开关断言，
  变异自检改为对「挂载调用被移除」敏感（原自检针对的是已不存在的旧写法）。

---

## 五、没改什么（避免误读）

- 国区盘口取数（`fetchCnOrderBook` / `bMarketOptOut` cookie / `norender=1`）**未动**；
- 溢价率公式 `smeCnPremiumPct` **未动**，纯计算层切出区未动；
- 挂刀比价的在售口径 / 价格解析 / 背离提示**未动**（守卫 4 组断言原样通过）；
- 订单档数滑杆的尾沿节流与 `content-visibility` 降级**未动**
  （`test/test-v1.6.9-perf.js` 原样通过）；
- 订单深度页仍然展示档数滑杆 / 税后到手 / CNY 到手 / 累计四个开关 —— 只是少了「国区盘口」那个
  （它已经不在这一页了）。

## v2.2.4 · 挂刀比价取数口径修正

> 基线：v2.2.3
> 驱动：第三方脚本「悠悠有品饰品折扣率计算」（ScriptCat #8940）的机制审读 + 一线实测
> 关联：`docs/market-ratio-design.md`（v1.9.0 跨平台挂刀比价设计）

---

## 一、这版改的是「接了同一个接口，却没用上的字段」

审读第三方脚本时确认了一件事：**它的核心公式和我们 v1.9.0 的挂刀比例完全同构**
（`平台价 ÷ (Steam 价 × 0.85)`），连 0.85 这个系数都一样。
所以「算法怎么算」这层没有可借鉴的 —— 真正的增量在**我们丢掉的字段**里。

我们 v1.9.0 调的是悠悠有品 `GetCsGoPagedList`，但当时只取了一个字段：

```js
const prices = j.Data.CommodityList.map(i => parseFloat(i.Price)).filter(p => p > 0);
```

同一个响应里还有 `Data.TemplateInfo` 和 `Data.Filters`，**整个被丢掉了**。

---

## 二、逐条核对与处理

| 条目 | 核对结论 | 本版处理 |
|---|---|---|
| 「在售」列在悠悠有品那格填 `prices.length` | ✅ **属实**（假在售数，最多 10） | ✅ 改读 `TemplateInfo.OnSaleCount` |
| 平台标的 Steam 价（`TemplateInfo.SteamPrice`）偏旧 | ✅ **属实**（实测 -2.96%） | ✅ 显示出来 + 背离提示，但**不**当锚点 |
| 价格字段是字符串、`parseFloat` 遇千分位截断 | ✅ **属实**（实测 `Price = "159"`） | ✅ 两个平台都换严格解析器 |
| 顶部 `TotalCount` 可当在售数 | ❌ **不成立** —— 实测恒为 500，是分页上限 | ⏭ 不用它 |
| 磨损级精度（平台价 vs Steam 价口径错配） | ❌ **不成立** —— 实测 ID 索引每个磨损档各有独立 `u`（FT=1414 / MW=1243），两档价格差异巨大，`CommodityName` 明确带「(久经沙场)」，**我们本来就是磨损精确的** | ⏭ 无需改 |
| 成交量（近 7/30 日成交笔数） | ⚠️ 需登录态 `uu_token`，跨站不可达 | ⏭ 见 §五 |

---

## 三、两个静默错值

### ① 「在售」列的口径不一致

| 平台 | 旧实现 | 实际含义 |
|---|---|---|
| BUFF | `data.total_count` | 真实在售数 ✅ |
| 悠悠有品 | `prices.length` | 「我取的前 10 档里有几条合法价格」❌ |

实测 AK-47 | 红线 (久经沙场)：真实在售 **11492 件**，旧实现只显示 ≤10。
用户看到的数字没有任何异常提示 —— 不是 0、不是空，就是个看起来合理的数。

### ② 价格解析的 1000 倍风险

```
parseFloat("1,234.56") === 1     // 遇千分位逗号就截断
```

实测悠悠有品 `Price` 是字符串、BUFF `price` 也是字符串 —— 这个坑是真实存在的，
只是当前价格量级还没到四位数才没暴露。新解析器 `ratioNum()` 严格匹配整个字符串，
脏输入（`"12件起"`）宁可返回 0 也不凭空造价。

---

## 四、平台标 Steam 价的用法（重要）

实测 AK-47 | 红线 (久经沙场)，同一时刻：

| 读数 | 值 |
|---|---|
| 悠悠有品标的 Steam 价 | ¥204.10 |
| Steam `priceoverview` 24h 中位价 | ¥210.32 |
| 偏差 | **-2.96%** |

★ **它不能当锚点。** 这与 v2.2.0 那条「第三方汇率表 ≠ Steam 实际执行价」是同一条纪律：
第三方标的价系统性偏旧，拿来当基准会把所有比价结论带偏。

它的用途是**解释差异**：用户在悠悠有品网页上看到的 Steam 价是 204.10，
脚本算出来的挂刀比例是基于 210.32 的 —— 没有这个提示，用户会以为脚本算错了。
偏差 ≥5% 转黄、≥10% 转红。

---

## 五、本版没做的

悠悠有品的**成交量**（近 7 / 30 日成交笔数）需要登录态 `uu_token`，跨站拿不到。
第三方脚本能拿到，是因为它 **hook 站内页面自己的 XHR**（我们实测
`queryTemplateDetail` 匿名返回 `code:85100 当前app版本过低`，只有站内已登录的请求才带得动鉴权）。

这是「登录态第三方平台」的能力缺口，也是我们当年放弃 IGXE / C5 的同一个原因。
要补的话，hook 模式是钥匙，但需要另立专项（且涉及跨站会话，边界要先想清楚）。

另外，第三方脚本里有两处**不该学**的地方，已在审读中排除：
硬编码 `0.85` 当净价系数（我们用 `ratioSteamNetCents()` 精确反推，含 2025-12 进位取整规则）、
阈值断在 0.8（我们是 0.93 / 0.85 两档 + unknown 灰蓝）。

---

## 六、测试

| 文件 | 作用 | 登记进门禁 |
|---|---|---|
| `test/test-ratio-uuyp.js` | 纯计算层 + 解析层，14 项，用真实抓取并脱敏后的夹具 | ✅ |
| `test/test-ratio-static.js` | 口径防回退 + **5 项变异验证** + 夹具 PII 检查 | ✅ |
| `test/test-ratio-uuyp-live.js` | **在线**契约测试，上游改结构要报出来（断网自动跳过） | ✅ |
| `test/gen-ratio-fixture.js` | 夹具生成器：剥离真实响应里的**卖家 PII** | — |

夹具隐私：真实响应含 `UserId` / `UserNickName` / `UserAvatar` / `SteamId` / `CommodityNo`，
生成器整条抹掉；守卫每次运行都检查夹具无 PII 残留，并自测脱敏器本身
（喂一条带 PII 的假响应，要求剥干净、且价格与在售数不能被误删）。

## v2.2.1 · 静默故障修复

> 基线：v2.2.0
> 驱动：外部代码审查报告（针对 v2.0.2 写的，本版逐条核对后落地）
> 关联：`docs/fx-quote-design.md`（v2.2.0 的汇率面板重构）

---

## 一、这批改的是「静默故障」

v2.2.0 修的是「算得准不准」，这批修的是**「功能根本没生效但没人知道」**。

审查报告列了 15 条，我逐条与当前代码核对后：

| 条目 | 核对结论 | 本版处理 |
|---|---|---|
| #1 `smeKv.getSync` 不存在 | ✅ **属实**（7 处只写不读） | ✅ 修 |
| #2 库存冷却限制表不落盘 | ✅ **属实** | ✅ 修 |
| #3 交易记录 >512KB 被静默丢弃 | ✅ 属实（但 O(n²) 那条**高估了**） | ✅ 修 |
| #4 `'use strict'` 不生效 | ✅ **属实** | ✅ 修 |
| #5 两套汇率引擎并存 | ⚪ **v2.2.0 已修**（M6） | — |
| #6 `cache.init` 启动时同步序列化 | ✅ 属实 | ✅ 修 |
| #7 每次整页加载拉 5 个库存 | ✅ 属实 | ✅ 修 |
| #8 `init()` 串行 await | ✅ 属实 | ✅ 修 |
| #9 URL 变化 800ms 轮询 | ✅ 属实但**本版不做** | ⏭ 见 §四 |
| #10 库存 429 重试间隔过短 | ✅ 属实 | ✅ 修 |
| #11 逐 key 开事务 | ⚪ 审查方自己标注「影响不大，备查」 | ⏭ |
| #12 `@require` 未锁版本 | ⚪ 与仓库既有约定冲突 | ⏭ 见 §四 |
| #13 版本号注释不一致 | ✅ 属实（且牵出我自己的漏改） | ✅ 修 |
| #14 同一逻辑两种写法 | ✅ 属实（可维护性） | ⏭ 见 §四 |
| #15 单文件体积 | ⚪ 大重构 | ⏭ 见 §四 |

---

## 二、已修

### 2.1 #1 `smeKv.getSync` 缺失 → 7 个功能只写不读（P0）

**症状**：`smeKv.set` 正常把数据写进 IndexedDB，但每次打开页面都读不回来 —— 功能从零开始。

**根因**：v2.0.0 从 `localStorage` 迁到 IndexedDB 时漏了这个同步读方法。7 处调用点：

| 调用点 | 受影响功能 |
|---|---|
| `loadInvCache` | 库存缓存跨页面恢复 |
| `invPriceStoreLoad` | 库存页价格标签持久缓存 |
| `mrLoadCache` | 市场排名跟踪状态恢复 |
| `loadBoosterConfig` | 补充包配置 |
| `loadBoosterPriceCache` | 补充包价格缓存 |
| `loadBoosterEnglishNameCache` | 补充包英文名缓存 |
| `getBoosterCoverUrl` | 封面缓存 |

每处都包在 `try {}` 里，所以**不报错**，只是永远读不到。

**修复**：
- 补 `smeKv.getSync(key, fallback)`（内存镜像 → localStorage 兜底，不发请求）
- 补 `await smeStore.hydrate(SME_STORE_KV)` —— kv store 原先**从来没被 hydrate 过**
  （`settings.init()` 只 hydrate 了 `settings`），内存镜像是空的，光加方法也读不到

**守卫**：守卫 12（`getSync` 存在 + kv store 已 hydrate）。

### 2.2 #2 交易冷却限制表不随库存缓存落盘（P0）

**症状**：库存页/物品页的「交易冷却 N 天」角标**只在真正触网的那次页面加载显示**，刷新一下就没了。

**根因**：`invRestrictions`（`market_hash_name` → 限制天数）只在**解析库存网络响应**时填充。缓存命中（30 分钟 TTL）时 `fetchInventory` 直接返回缓存的 `Map`，不重新解析 → `invRestrictions` 保持为空 → `invCooldownInfo` 直接返回 `null`。

**修复**：限制表随 `sme_inv_<sid>` 一起落盘（`restrictions` 字段），`loadInvCache` 时回填（只补缺的不覆盖 —— 真实响应解析出来的更权威）。

**守卫**：守卫 13。

### 2.3 #3 交易记录缓存超限被静默丢弃（P0）

**症状**：交易活跃的用户每次打开「市场交易记录分析」都要从头重抓，「断点 7 天 TTL」形同虚设。

**根因**：`cache.set` 对 `bytes >= CACHE_MAX_ITEM_BYTES (512KB)` 的条目执行 `_remove(key); return;` —— **无任何告警**。交易记录一行约 150–250 字节 JSON，2000–3500 条即超限。

**修复**：
- 单条目上限 512KB → **2MB**（总预算仍是 4MB，LRU 淘汰照旧；交易记录本来就比其它缓存更值得留着）
- 超限时**必须 `W()` 告警**，不再静默丢弃

> 审查报告顺带提的「每抓一页就全量 `JSON.stringify` → O(n²)」**高估了**：
> 代码里已经是**每 2 页**存一次（`Math.floor(start / size) % 2 === 0`），不是每页；
> 3500 条时全量序列化约 17 次、总计几十毫秒，不构成问题。本版未改这块。

**守卫**：守卫 14。

### 2.4 #4 `'use strict'` 之前一直没生效（P0）

**症状**：约 1.8 万行主体实际运行在**非严格模式**。

**根因**：指令序言（directive prologue）必须是函数体的**第一条**语句。原先它排在 `registerPlugin` 的 `try` 块之后 → 只是一个无副作用的字符串表达式。

**修复**：挪到 IIFE 开头。

**风险与对策**：开启严格模式会暴露两类运行期问题（隐式全局赋值 → ReferenceError；给只读属性赋值 → TypeError）。
为此做了两件事：

1. **静态扫描**：新守卫 `test/test-strict-mode-static.js`，5 条：
   - `'use strict'` 必须是主 IIFE 第一条语句
   - 不得给 `undefined/NaN/Infinity/eval/arguments` 赋值
   - 不得有隐式全局赋值
   - 扫描器自检（行数一致、正则与活代码未被抹掉）
   - **探测器自检**：故意注入一个隐式全局，要求探测器**必须**报出来
2. **扫描器抽取**：`stripCode` 从 `verify-static-guards.js` 抽到 `test/lib/strip-code.js`，两个守卫共用同一份实现
   （自己重写一份扫描器必然踩同样的坑 —— 第一版漏了「正则字面量里可以含引号」，状态机错位后
   把后面整段代码误判成字符串抹掉，扫描器变成「永远报 0 命中」的假探测器）

**结论**：全量扫描 0 处隐式全局、0 处只读属性赋值、0 处语法级违规 → 严格模式可安全开启。

### 2.5 #6 `cache.init` 启动时同步序列化全部缓存

**症状**：启动时对 IndexedDB 里每条缓存调用 `JSON.stringify` 估大小，最坏 4MB 内容在主线程同步序列化一遍。

**修复**：`cache.set` 落盘时把算好的 `bytes` 一起写进 entry，`init` 直接读（老条目没有该字段才回落到现算）。

### 2.6 #7 每次整页加载后台拉 5 个游戏库存

**症状**：物品页每次整页加载都固定拉 `730/2、730/6、570/2、440/2、753/6` 五个库存（每个最多 2000 件、可能分页），跟当前看的游戏毫无关系 —— 纯浪费请求配额，还更容易撞 Steam 限流。

**修复**：按页面类型取**当前 appid**（物品页取 `getListingInfo().appid`，库存页取 `g_ActiveInventory.m_appid`），取不到就不预热。

### 2.7 #8 `init()` 串行 await 三个独立加载

`poolLoad` / `ratioLoadQuotes` / `alertsLoad` 互不依赖 → 改为 `Promise.allSettled` 并行。
`alertsEvaluate()` 仍放在三者全部完成之后（它可能读池子数据）。

### 2.8 #10 库存 429 的短间隔重试白吃配额

**症状**：`RateLimited` 等 800ms / 1600ms 就重试，但 Steam 的限流窗口以**分钟**计 —— 这种重试基本必失败，还白白吃掉全局 62s/100 次的请求配额。

**修复**：
- `smeRequest` 在 429 时读 `Retry-After` 头带进错误对象
- `fetchOnePage` 遇 429 → 进入冷却（优先用 `Retry-After`，缺省 60s），**不再短间隔重试**
- 冷却期内直接失败（不发请求），上层降级用缓存
- 只有网络错误/超时才走原来的短间隔重试

### 2.9 #13 + 一个我自己漏的：版本号

- 修 `#13`：IIFE 开头注释写着「v2.32.0 插件版本清单注册」—— 明显是从别的插件复制来的，与本插件版本对不上 → 改为 v2.2.1
- **顺带修我自己在 v2.2.0 漏的**：`const VERSION = '2.1.0'` 没跟着 `@version` 走
  （上一轮只改了 `@version`，插件内部常量还停在 2.1.0）→ 一并校正为 v2.2.1
  —— 这条是审查报告的 #13「版本号注释不一致」提醒后才注意到的，属于它的同类问题

---

## 三、新增的守卫

| 文件 | 条数 | 作用 |
|---|---|---|
| `test/test-strict-mode-static.js` | 5 | 严格模式隐患 + **探测器自检** |
| `test/verify-static-guards.js`（新增 12–14） | 3 | getSync/kv hydrate、限制表落盘、缓存超限告警 |
| `test/lib/strip-code.js` | — | 扫描器抽成共享模块（两个守卫共用同一份实现） |

**全部登记进 `test/run-all.js`** —— 不登记 = 防护关闭。

---

## 四、本版明确不做的（附理由）

| 条目 | 不做的理由 |
|---|---|
| #9 URL 变化改 hook history | 收益低（800ms 间隔只做一次字符串比较，开销可忽略）、风险高（SPA 导航检测是全插件的承重墙，改坏了详情页/浏览页/库存页的切换全废）。留到有实机回归手段时再做 |
| #12 `@require` 锁 commit | 与仓库既有约定冲突（`docs/market-ratio-design.md` 明确「数据索引走 `@main` 不钉 commit」）。供应链策略应全仓统一决策，不宜在这次修 bug 里夹带 |
| #11 批量事务 | 审查方自己标注「影响不大，列出备查」；迁移是一次性的 |
| #14 `SME_CONTAINER_SELECTOR` 统一 | 可维护性改进，与静默故障无关，风险大于收益；留作清理项 |
| #15 拆分源文件 + 构建脚本 | 大重构。v2.2.0 已先做了共享库的内联同步脚本（`scripts-tools/sync-inline-libs.js`），算半个前置 |

---

## 五、验证

| 层 | 结果 |
|---|---|
| `npm test`（run-all.js） | 全绿 |
| 严格模式守卫 | 5/5（含探测器自检） |
| 静态守卫 | 17 条全绿 |
| shared 单测 | 117 例全绿 |
| 下游插件（personal-calendar / wishlist-exporter） | 全绿，零回归 |

**严格模式守卫的探测器做过变异验证**：注入隐式全局 → 守卫 3 会红；
把探测器换成「永远报 0」的实现 → 守卫 5 会红。

## v2.2.0 · 汇率报价面板提准

> 基线：v2.1.0
> 驱动：需求 —— 拿第三方「Steam 汇率悬浮窗」脚本做参照，审一遍市场增强插件的「汇率报价」功能
> 设计文档：`docs/fx-quote-design.md`
> 参照脚本：`TM-JB/scripts/STEAM/STEAM-huilvjiaqing.user.js` v6.6.6（俄区）

---

## 一、为什么要动：三个数字，两个是错的

v2.1.0 的「汇率报价」面板展示三个数：**箱子净汇率 / Steam 参考 / 即期牌价**。
2026-11-06 一线实测后发现，其中两个都站不住：

### 1.1 「Steam 参考价」引用的是第三方表，而那个表是错的

面板的「Steam 参考」取自 `api.augmentedsteam.com/rates/v1?to=CNY` → **6.67098**。
实测 Steam 自己怎么定价：

```
Operation Bravo Case（$76 档位，量化误差最小）
  priceoverview?currency=1  → lowest $76.01   median $75.51
  priceoverview?currency=23 → lowest ¥510.83  median ¥507.42
  → 隐含 Steam 实际汇率 = 510.83/76.01 = 6.72056
                    （median 口径 507.42/75.51 = 6.71990，两个独立读数一致到 1e-4）
```

**第三方表比 Steam 真实执行价低 0.78%。** 再测多个币种，确认这层摩擦的性质：

| 币种 | Steam 隐含汇率 | ECB 即期 | 溢价 |
|---|---|---|---|
| EUR | 0.89186 | 0.89095 | +0.102% |
| JPY | 158.58440 | 158.46000 | +0.079% |
| GBP | 0.74253 | 0.74299 | −0.061% |
| KRW | 1346.66491 | 1344.69000 | +0.147% |
| **CNY** | **6.72056** | 6.66840 | **+0.782%** |

→ Steam 对绝大多数货币基本按即期价，**唯独人民币钱包多付 0.78%**。
AS 的表约等于即期，把这层摩擦整个抹平了。

**这不是显示问题，是算错**：面板拿 6.671 去和箱净汇率比，会**系统性高估约 0.05 元/美元**的价差（$100 额度上 ≈ ¥5 假利润）。

### 1.2 箱子净汇率用最低价，能被一个错价挂单带偏 5%

`priceoverview` 的价格是两位小数量化的，误差上界 `±0.005 / 价格`：

| 箱子 | USD 最低价 | 量化误差 | lowest 隐含汇率 | median 隐含汇率 | 差 |
|---|---|---|---|---|---|
| Kilowatt Case | $0.12 | ±4.2% | **6.3333** | 6.6667 | **5.0%** |
| Revolution Case | $0.19 | ±2.6% | 6.8421 | 6.7368 | 1.6% |
| Recoil Case | $0.29 | ±1.7% | 6.6552 | 6.5172 | 2.1% |
| Fracture Case | $0.48 | ±1.0% | 6.6458 | 6.7174 | 1.1% |

而 v2.1.0 的离群阈值是 **8%** —— **5% 的偏差根本抓不到**。

（另：8 只箱子的 24h 成交量最低的也有 4236，`minVolume: 50` 从来不是瓶颈。）

### 1.3 同页两个汇率，其中一个不做日期校验

v2.1.0 里并存两套汇率引擎：

| | FxCore（`shared/fx-core.lib.js`） | 旧层 `_exchangeCache` |
|---|---|---|
| 源 | 4 个 + payload 日期校验 | 2 个 currency-api 镜像，**不看 `data.date`** |
| TTL | 1h | 6h |
| 快照 / 他脚本救援 | ✅ | ❌ |
| 使用方 | **只有 FXQ 面板** | **8 处业务调用**（参考货币换算、价格历史、订单深度、库存标签、比价目标分…） |

同一个页面上，FXQ 面板显示的汇率和价格标签用的汇率**可能不是同一张表**。
实测两个 currency-api 镜像本身就差一天（jsdelivr `2026-11-05` / pages.dev `2026-11-06`），旧层两个都当"新鲜"用。

---

## 二、交付内容

### 2.1 「Steam 参考价」改为实测反推（M2）

新增探针：同一物品拉 `priceoverview?currency=1` 与 `?currency=23`，**比值即 Steam 实际应用的汇率**。

- 锚点清单 `FXQ_RATE_ANCHORS`：Operation Bravo Case（$76，±0.01%）/ Operation Hydra Case（$35）/ Chroma 2 Case（$4.7，±0.11%）
- **双读自洽检查**：`lowest` 与 `median` 两个独立读数的相对偏差必须 ≤ 0.05%，否则这只锚的报价本身有问题 → 换下一只
- **低价拒绝**：美元价 < $10 的锚不用（量化误差太大）
- 结果缓存 6 小时（`sme_fxq_steamlive_v1`）
- **降级链**：探针成功 → 实测值；探针失败 → AS 表（UI 必须标注「第三方声称，未实测」）；都失败 → 快照；全失败 → 显示 `—`，色带 unknown（**绝不拿即期牌价冒充 Steam 价**）

### 2.2 稳健统计量 + 不确定度显式化（M3）

| 环节 | v2.1.0 | v2.2.0 | 理由 |
|---|---|---|---|
| Steam 价 | `lowest_price` | **`median_price`** | 抗错价挂单 |
| BUFF 价 | `lowCny` | **`avg3Cny`** | 前三档均价抗单笔异常（`ratioFetchBuff` 现成字段） |
| 离群阈值 | 固定 8% | `max(3%, 本行误差 + 中位数误差)` | 固定 8% 抓不到量化噪声；固定 3% 又会把纯噪声当离群 |
| 数字显示 | 只有值 | **值 + `±x.xx%`** | ±4% 的数字不能显示得像 ±0.1% 的数字 |

新增共享库 **`shared/fxq.lib.js`**（299 行，零依赖纯函数）：
`parseMoney` / `quantErrPct` / `synthUncertainty` / `pickSteamPrice` / `pickBuffPrice` /
`selectAnchorItems` / `buildLiveRate` / `divergence` / `explainDivergence` / `signalOf`

### 2.3 手动购汇成本锚（M4）

- `TopupQuote.evaluate` 的**第三个锚槽位 `cost`** 一直是空的，现在接上
- `FxCore.applyManualRate` 早就实现了（`shared/fx-core.lib.js`，有单测），`steam-personal-calendar` / `steam-price-converter` 都接了，**市场增强是最后一个**
- 手动值**独立存键**（`sme_fxq_manual_v1`），**绝不写回** `fxcore_*` 自动锚缓存
  （参照脚本把手动值写进自动缓存 → 手动模式污染自动模式的数据流）
- 非法值一律拒绝并保留原值，不静默忽略
- UI：工具条加「购汇成本」双控件（写法下拉 + 数值 + 应用/清除）
- 美金卡表新增「相对购汇成本」列

### 2.4 锚点分歧度（M5）

面板新增分歧块，把三个数之间的关系讲清楚：

| 比较 | 阈值 | 文案方向 |
|---|---|---|
| Steam 实测 vs 即期牌价 | 1.5% / 3% | 「这就是人民币钱包的换汇摩擦 —— 在 Steam 充值比在外面买余额贵这么多」 |
| 箱净汇率 vs Steam 实测 | 3% | 「BUFF 报价相对 Steam 定价的偏离」；**差额落在量化误差内 → 标灰「不构成信号」** |

### 2.5 常驻汇率徽标（M7）

- 市场页右下角常驻小胶囊，显示当前汇率 + 来源标记（实测 / 第三方表 / 手动 ✎）
- 可拖动，位置存 `sme_fxq_badge_pos`；点击打开面板
- 后台取数：先吃 6h 缓存，没有才发探针请求
- 面板工具条有开关（设置项 `fxqBadge`，默认开）

### 2.6 旧汇率层收敛到 FxCore（M6）

`_exchangeCache` / `_fetchExchangeTable` **整层删除**，8 处业务调用改走 FxCore：

- 4 个源 + payload 级新鲜度闸门 + 双锚点隔离 + 快照/救援 + **单飞**（并发调用不再惊群）
- **宽表模式**（`wideTable`，opt-in）：spot 锚逐币种合并各源，补上 **ECB 不公布的币种**
  （RUB / TRY / UAH / VND / PHP / NOK / SEK / PLN —— ECB 2022 年后不公布卢布，
  只取第一个成功的源 → 这些币种一个都拿不到）
- 顺带修旧层的陈旧交叉汇率 bug（`rates[from][to]` 在新表落地后不失效）

### 2.7 汇率源加固

- **Frankfurter 已迁域名**：`api.frankfurter.app/latest` 现在 301 → `api.frankfurter.dev/v1/latest`
  （路径也多了 `/v1`）。主源改直连新域名，旧域名留作兜底（实测：主源挂掉时旧域名能兜住）
- 三个内联该库的插件同步补 `@connect api.frankfurter.dev`

---

## 三、共享库与工程化

| 变更 | 说明 |
|---|---|
| **新增** `shared/fxq.lib.js` | 汇率报价面板的纯计算层（299 行） |
| **新增** `shared/test/fxq.test.js` | 14 个用例（解析 / 精度 / 稳健统计量 / 实测反推 / 分歧度 / 噪声判定） |
| **改** `shared/case-fx.lib.js` | 稳健口径可选（`steamPrice`/`buffPrice`/`errPct`）、离群阈值不确定度感知、`uncertainty`/`rejected` 返回值 |
| **改** `shared/test/case-fx.test.js` | 追加 4 个用例（原 6 个逐字节未动） |
| **改** `shared/fx-core.lib.js` | 宽表模式（opt-in）、`load()` 单飞、Frankfurter 新域名 + 旧域名兜底、`getRate()` 同步取价 |
| **改** `shared/test/fx-core.test.js` | 15 → 17 个用例（新增「旧域名兜底」「宽表逐币种合并」） |
| **改** `shared/test/inline-sync.test.js` | 内联清单加 `fxq.lib.js`；新增「v2.2.0 四项改造必须真实接线」断言 |
| **新增** `scripts-tools/sync-inline-libs.js` | 把 `shared/` 的库重新内联进各 userscript（`--check` 只校验）。以前改完库要手工拼，迟早漏 |
| **新增** `steam-market-enhancer/test/test-fxq-static.js` | 5 条静态守卫：禁硬编码汇率常数 / 禁千分位解析反模式 / 禁绕 FxCore 直连 AS / 强制不确定度标注 / 版本与接线 |
| **改** `steam-market-enhancer/test/run-all.js` | 登记新用例与新守卫（**不登记 = 防护关闭**） |

### 参照脚本的四个 bug（抄之前先知道它哪儿错了）

1. **千分位解析错 1000 倍**：`text.match(/[\d.,]+/)` 命中 `"1,234.56"` → `replace(',', '.')` → `"1.234.56"` → `parseFloat` → **1.234**
2. **核心功能在新版页面静默失效**：依赖 `.market_commodity_orders_table` / `#market_commodity_buyreqeusts_table` / `.market_listing_price`，
   用插件自己的 SSR fixture 核对，**三者出现次数均为 0** → 表格换算一行都不做，也不报错
3. **「或更高」整行跳过**：正常表格路径遇到 `或更高` 直接 `return`
4. **硬编码兜底 `0.08` 已偏 1.85%**（实测 `RUB.CNY = 0.081482`）

值得借鉴的是交互形态（就地换算 / 常驻汇率窗 / 手动汇率自救），**不是算法**。

---

## 四、验证

| 层 | 内容 | 结果 |
|---|---|---|
| 纯计算层 | `shared/test/fxq.test.js` 14 例 + `case-fx.test.js` 10 例 | 全绿 |
| 汇率引擎 | `shared/test/fx-core.test.js` 17 例 | 全绿 |
| 内联同步 | `shared/test/inline-sync.test.js` 14 例（含「v2.2.0 接线」断言） | 全绿 |
| 静态守卫 | `test/verify-static-guards.js` + `test/test-fxq-static.js` 5 条 | 全绿 |
| 市场增强全量 | `npm test`（run-all.js） | 全绿 |
| 下游插件 | personal-calendar 5 个测试文件 + wishlist-exporter 3 个 | 全绿（共享库改动无回归） |

新守卫做了**变异验证**（临时副本注入违规后确认会红）：

```
注入硬编码汇率 6.72056   → 守卫1 FAIL
注入 parseFloat+replace  → 守卫2 FAIL
注入直连 AS 的调用       → 守卫3 FAIL
抹掉 errPct/uncertainty  → 守卫4 FAIL
版本号退回 2.1.0         → 守卫5 FAIL
```

---

## 五、已知限制 / 未做

- **就地换算（市场表格里直接显示 ¥ 折算价）未做**：新版 React 市场页没有 `.market_listing_price`，
  参考脚本的选择器方案不适用；要基于 SSR 的 listings 注入，且需处理 React 重渲染抖动 → 单独评估
- **篮子仍是写死的 8 只 CS2 箱子**：写死意味着新箱子进不来；「可配置 + 按成交量选样」留到下一版
- **高价锚只用于测 Steam 汇率，不参与箱净汇率**：BUFF 侧高价 CS2 物品的可得性没有保证，
  所以把「汇率精度」和「BUFF 价差」两件事解耦 —— 前者用 $76 锚测，后者用篮子实测
- **箱净汇率的固有精度上限是 ±4%**（箱子单价只有 $0.12~$1.12，两分位精度），
  面板现在把这个数**显式标出来**，而不是显示得像精确值
- **共享库 `fx-core.lib.js` 的宽表模式是 opt-in**，另外三个插件行为完全不变（只改了代码文本，行为零变化）

## v1.8.0 · 我的池子行情

> 基线：v1.7.7
> 驱动：需求 —— 参考某第三方「游戏行情」App 的形态，给社区市场补一套**交易行情分析**

---

## 一、需求对齐：参考图的行情是什么

参考图（Steam 商店折扣行情 App）的形态是：

| 参考图元素 | 口径 |
|---|---|
| 市场折扣指数 27.06% + 日变动 +3.20 点 | 全池平均折扣及其日环比 |
| 折扣覆盖 310/715 | 有折扣款数 / 付费样本款数 |
| 记录低价 200 款 | 当前价 ≤ 历史最低价 |
| 行情总览 / 板块行情 / 市场热图 | 三个页签 |
| 我的库优惠 ¥8,099.20 | Σ(原价 − 现价) over 我的库 |

**关键判断**：参考图的数据域是**商店折扣**，而本插件的域是**Steam 社区市场**。两者不是同一个市场，不能照搬。

社区市场的现实约束：

- Steam **没有全市场行情端点**，只有逐物品的 `pricehistory` / `itemordershistogram`；
- 因此纯客户端做不出"全市场指数"，能做且有意义的是**「我关心的这一批」**——即"我的池子"。

于是 v1.8.0 的定位是：**用参考图的形态，为社区市场做一个「我的池子行情」**。

---

## 二、交付内容

### 2.1 池子（数据来源）

| 来源 | 入口 | 说明 |
|---|---|---|
| 浏览市场自动收录 | 市场浏览页 | 扫 `.market_listing_row_link`，解析 appid + hash name，节流 600ms |
| 详情页手动关注 | 物品详情页分析面板头部 | 「关注」按钮，星标态表示已在池中 |
| 库存页批量收录 | 库存页工具条 | 「加入池子」，收当前已加载的可市场物品 |

容量上限 `poolMaxItems`（默认 300，范围 20–300）。超出后不再自动收录。

### 2.2 行情采集

- 逐件调用既有 `fetchPriceHistory`（自带 TTL 缓存 + in-flight 去重）
- 并发 2、间隔 600ms（`POOL_REFRESH_DELAY`）
- **采集中断也会落盘**：已经采到的日快照是有效数据，丢了等于白跑
- 采集中再点一次「刷新行情」= 中断

### 2.3 日快照存储

- 落在 **GM 存储**（不占 localStorage 的 5MB 配额）
- 结构：`Map<appid::hashName, [[dayIdx, cents, vol], ...]>`
- `dayIdx = Math.floor(ts / 86400000)` —— 相对 1970-01-01 的天数，5 位数，比时间戳省一半
- 每物品只保留最近 180 天（`POOL_SNAP_DAYS`）

### 2.4 四个页签

| 页签 | 内容 |
|---|---|
| **总览** | 五张指标卡：池子价格指数 / 日变动 / 价格覆盖 / 历史新低 / 池子市值；指数曲线（**带峰值标注 + 期初标注**）；历史新低清单 |
| **板块** | 按品类 / 按游戏分组，每组给物品数、有价数、指数、较期初、新低数、市值 |
| **热图** | 分组 × 日期 的涨跌矩阵，涨绿跌红 5 档色阶 |
| **池子** | 物品明细表：当前价 / 较期初 / 新低标记 / 来源 / 移除 |

时间窗口：7日 / 30日 / 90日 / 全部（记住选择）。

---

## 三、口径纪律（每条都是"错一条整张盘就歪"）

1. **单位换算**：pricehistory 返回的 `p` 是**单位金额**（如 `20.70`），不是分 —— 入库一律 `×100` 存分。
2. **当日价 = VWAP**：当日成交价按成交量加权；无成交量则退化为当日收盘价（最后一条）。
3. **指数基期 = 100**：基期取窗口内**首个有价日**；权重 = 该物品在窗口内的**总成交量**（固定），逐日变化只反映价格变化、不受权重漂移影响。
4. **单点物品不参与**：窗口内只有 1 个有价点的物品没有"变化"信息，让它以 ratio=1 参与会把指数往 100 拽（稀释真实涨跌）——必须排除。
5. **前值延续最多 7 天**：物品当日无成交时沿用最近一次有价，超过 7 天视为无价（否则"僵尸价"会把指数拖平）。
6. **历史新低容差 0.5%**：当前价 ≤ 窗口内最低价 × 1.005 才算。
7. **占比必须写明分母**：所有百分比都同时给出分子/分母（参与计算的物品数），不给孤零零的百分比。

---

## 四、踩过的坑（实现过程中被测试逮出来的）

| # | 坑 | 症状 | 修法 |
|---|---|---|---|
| P1 | `poolBasePoint` 返回的是对象 `{day, price, weight}`，调用处却按数组取 `base[1]` | 指数恒为 `NaN` | 改为 `base.price` |
| P2 | 指数日序列从**窗口起点**起算 | 窗口前半段全是"无数据占位点"（index=100），画出来是一段**假平线** | 起点取 `max(cutoff, 最早有价日)` |
| P3 | 单点物品以 ratio=1 参与指数 | 真实涨跌被稀释（实测 110 被拉成 102.3） | `poolBasePoint` 回传 `count`，`count < 2` 不参与 |
| P4 | `poolFoldHistory(null)` 未防御 | `prices is not iterable` | 入参非数组直接返回 `[]` |
| P5 | 复用 `mhStatCard` | 它的样式依赖作用域限定在 `.sme-mh-*` 上的 `--mh-*` token，**交易记录面板关闭时 MH_CSS 不注入 → 卡片掉样式** | 池子模块自持 `poolStatCard` + 自带 token 与样式 |

---

## 五、测试

新增两套离线测试（零依赖，`node --test`）：

| 文件 | 覆盖 | 结果 |
|---|---|---|
| `test/test-pool-quotes.js` | 纯计算层 25 例：单位换算 / VWAP / 指数加权 / 单点排除 / 前值延续 / 新低容差 / 分组聚合 / 合并裁剪 | **25/25 通过** |
| `test/test-pool-static.js` | 静态自检：未定义引用 / 误用 mh 私有符号 / 外部依赖存在性 / 模块内重复定义 / 纯计算层零 DOM-GM 依赖 | **全通过** |

纯计算层用 `vm` 沙箱执行**真实源码**（从 userscript 里切出来，不复制粘贴），标记：

```
// ===== v1.7.0 纯计算层开始（可离线测试，勿在此引入 DOM / GM 依赖） =====
// ===== v1.7.0 纯计算层结束 =====
```

---

## 六、顺手修的存量问题

| 问题 | 影响 | 修法 |
|---|---|---|
| `test/test-v1.6.9-perf.js` 的版本断言写死 `1.6.9` | HEAD 早已是 1.7.7，该用例**长期红灯** | 改为断言 `1.8.0` |
| `test/test-market-history.js` 的 Beta 公告条用例直接 `fs.readFileSync` 外部存档 | 存档不在本机时 ENOENT **带崩整个测试文件** | 存档缺失时 `skip`，而不是抛异常 |

---

## 七、已知边界

- **社区市场没有全市场 API**，本模块做的是「我的池子」指数，**不是**全市场指数。池子外的物品不参与。
- 社区市场是 24/7 连续交易，**日快照按自然日（UTC 天序号）折叠**，与"交易日"无关。
- 首次使用前池子是空的，且**没有任何历史** —— 指数曲线的深度取决于累计采集天数。7 日 / 30 日窗口随用随有，90 日 / 全部需要时间积累。
- 采集 300 件物品约需 90 秒（并发 2 × 600ms），期间 Steam 有 429 风险，失败件会跳过并在状态栏计数。
- 品类分类是**简化规则**（CS2 / Dota2 关键词匹配），非官方分类，覆盖不全时归入「其他」。

## v1.6.8 · 索引断点续传 · 限流暂停 · 重复去重

> 基线：v1.6.7
> 驱动：用户实机反馈 —— 索引到 2000/5266 条触发限流，停止后刷新**从头重来**而不是接着抓

---

## 一、问题分析

用户截图显示 `已索引 2000 条（Steam 共 5266 条，已抓 2000 条）` 后停住。
代码里共 **9 个缺陷**叠加导致「续传」完全不可能：

| # | 缺陷 | 位置 | 后果 |
| --- | --- | --- | --- |
| D1 | 刷新按钮无条件 `mhState.rows = []` | 工具条 onClick | 点一下，已抓 2000 条全丢 |
| D2 | `const rows = []` + `let start = 0` | `mhFetchAll` | 永远从第 0 条重来 |
| D3 | 限流重试耗尽后 `throw err` | `mhFetchAll` catch | 断点元数据全丢；状态栏被错误文案覆盖，看不出已抓多少 |
| D4 | 缓存只存 `{rows,total,at}` | `mhSaveCache` | 恢复后**不知道从哪继续** |
| D5 | 每 500 条才落盘 | `rows.length % (size*5)===0` | 限流时最多丢 400 条 |
| D6 | 切页面直接 `abort = true` 且不保存 | `cleanupMarketHistoryPanel` | SPA 导航切走即丢进度 |
| D7 | 固定 30–45s 随机退避 | `mhFetchPage` | 非指数退避，连续限流时一直踩同一节奏 |
| D8 | 续传用 `start = rows.length` 未去重 | 续传逻辑 | 索引期间新增交易 → 倒序列表后移 → **重复 + 漏掉** |
| D9 | 状态文案重复同一数字 | `mhRefreshStatus` | 「已索引 2000 条（…已抓 2000 条）」 |

---

## 二、核心改造：断点续传状态机

### 2.1 状态字段

```js
mhState = {
    rows, totalCount, fetchedAt,
    nextOffset: 0,   // 下次请求的 start 偏移
    complete: false, // 是否已抓完
    paused:   false, // 是否因限流暂停
    nextAt:   0,     // 限流冷却到期时间戳
    fetching, abort, format,
};
```

### 2.2 缓存结构升级 v1 → v2

```js
{ _v: 2, rows, total, at, nextOffset, complete, paused, nextAt }
```

**TTL 分档**：

| 缓存状态 | TTL | 理由 |
| --- | --- | --- |
| 未完成（断点） | **7 天** | 一次限流不该让断点过期，否则用户被迫从头再来 |
| 已完成 | 12h（`MH_CACHE_TTL`） | 需要反映新增的交易 |

**v1 旧缓存降级**：没有 `_v` 字段时，数据照常复用，按 `nextOffset = rows.length`、
`complete = rows.length >= total` 推算，不浪费用户此前已抓的数据。

### 2.3 续传主循环

```js
const rows = mhState.rows.slice();            // ← 复用已有，不再 const []
const seen  = new Set(rows.map(mhRowKey));    // ← 去重集合
let start   = mhState.nextOffset || rows.length;
```

每页成功后：

```js
start += batch.length;      // ← 按【接口返回条数】推进，不是去重后条数
```

> 这一行是 D8 的关键。如果按去重后的条数推进，一旦出现重复，偏移就会**永久性错位**，
> 后面每一页都取错位置。按接口返回条数推进则天然免疫。

### 2.4 限流不再抛错

`mhFetchPage` 的 3 次重试耗尽后，`mhFetchAll` 捕获 `RateLimited` 并**不 rethrow**：

```js
mhState.paused = true;
mhState.nextAt = Date.now() + cool;        // 60s 起，每次限流 ×2，上限 15 分钟
mhState.nextOffset = start;
mhSaveCache(rows, total, start);
mhSetStatus(`触发 Steam 限流：已保存 ${rows.length} 条，${mm:ss} 后可继续`, 'err');
break;
```

**非限流错误**同样先落盘再上报，已抓数据不丢。

### 2.5 退避改为指数 + 抖动

```
attempt 0/1/2 → 30s / 60s / 120s，各加 ±25% 抖动
```

原先固定 30–45s 随机，连续限流时节奏不变，永远撞不出去。

### 2.6 按钮语义随状态变化

| 索引状态 | 按钮 | 行为 |
| --- | --- | --- |
| 未开始 | **索引** | 从头抓 |
| 部分完成 | **继续** | 从 `rows.length + 1` 接着抓，**不清空** |
| 已完整 | **重新索引** | **二次确认后**才清空重来 |
| 限流冷却中 | 继续 | 点击提示剩余秒数，不发请求 |

「重新索引」是唯一的破坏性操作，且带确认框。这消除了「点一下 2000 条没了」的隐患。

### 2.7 冷却倒计时

每秒刷新状态栏：`限流冷却中 1:24 · 已保留 2000 / 5266 条`，
到点自动解除暂停并提示「冷却结束，可从第 2001 条继续索引」。

---

## 三、顺带修掉的一个隐性死循环

测试暴露出：`total_count` 是 Steam 的**历史累计总数**，而
`/market/myhistory/render/` **只开放有限窗口**，二者不等。

原逻辑遇到末页不足一页时 `total = Math.max(total, rows.length)` = 100，
于是 `complete = 25 >= 100` 永远为 false —— 「继续」按钮会陷入**点了没进展的死循环**。

现在遇到短页/空页即认定已到接口边界，`total = rows.length`，`complete` 正确置位。

> 这个 bug 在加测试之前不会被发现，因为它只在「Steam 报告总数 > 接口实际可返回量」时触发，
> 而这恰恰是绝大多数老账号的常态。

---

## 四、测试（43/43）

重写 3 个分页用例，新增 6 个：

| # | 用例 | 覆盖缺陷 |
| --- | --- | --- |
| 11 | 翻页偏移 / 终止条件 / `complete` / `nextOffset` | D2、第三节 |
| 12 | 限流暂停：保留 10 条 + 断点 10 + `paused` + 缓存含元数据 + warning 提示 | **D3** |
| 13 | **断点续传**：第二次调用 start 为 10、20，**绝不重抓 0**；30 条无重复无遗漏 | **D1、D2** |
| 14 | **去重**：模拟新增 2 条导致列表后移，eventId 不重复 | **D8** |
| 15 | 已完整索引时再调用**不发请求** | 新增 |
| 16 | 缓存往返：`nextOffset`/`complete`/`paused`/`nextAt` 可持久化并恢复 | **D4** |
| 17 | v1 旧缓存降级：仍可续传 | D4 |
| 18 | 非限流错误保留进度 + error 提示 | D3 |

### 夹具修正

原分页夹具用 `id="history_row_${i}_${i}"` 且 `i` **每页从 0 重来**，
导致各页 eventId 冲突被新去重逻辑正确剔除（25 → 10）。
真实 Steam 的 eventId 全局唯一，夹具已改为按 `start` 生成全局唯一 id。

---

## 五、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ **43/43** |
| `shared/run-tests.js` | ✅ 44/44 |
| `test/markdown-reader-escape.test.js` | ✅ 10/10 |
| 版本 | `@version 1.6.8` / `VERSION = '1.6.8'` |

## 六、人工回归路径

1. 点「索引」→ 抓取中途手动点「停止」→ 状态栏显示「已停止，保留 N / M 条」
2. 点「继续」→ 状态栏显示「正在从第 N+1 条继续索引…」→ 请求偏移从 N 开始，**Network 面板可见**
3. 反复「停止 / 继续」，最终 `complete = true`，按钮变为「重新索引」
4. 点「重新索引」→ 弹出二次确认 → 取消则数据保留；确认才清空
5. 抓取中途触发限流 → 状态栏「限流冷却中 1:24 · 已保留 2000 / 5266 条」，每秒跳动
6. 冷却期间点「继续」→ 提示剩余秒数，**不发任何请求**
7. 冷却结束后 → 自动提示「冷却结束，可从第 2001 条继续索引」
8. 限流后**刷新整个页面** → 工具条仍显示已索引条数与「继续」按钮
9. 抓取中途切到别的市场页再回来 → 进度保留（切页前已落盘）
10. 完成后点「导出」→ 数据为全量

## 七、已知限制

1. 索引期间 Steam 新增交易会被去重跳过；若新交易恰好排在已抓区间之后，
   需等索引完成后（12h 缓存过期）重新抓取才能纳入
2. 限流冷却按次数递增（60s → 120s → …上限 15 分钟），不跨会话记忆计数
3. 接口窗口上限由 Steam 决定，`totalCount` 以实抓量为准而非 Steam 报告值
4. 年份为倒序分页推断值；AppID 尽力匹配；手续费为费率估算（同前）

## v1.6.6 · Markdown 导出适配 markdown-reader.js

> 基线：v1.6.5
> 驱动：用户反馈「导出的 md 存在转义问题」，并指明消费方是 `scripts-tools/markdown-reader.js`
> 样本：`E:/Downloads/steam-market-history-2026-10-18-08-22-53.md`（632,598 字节 / 5,401 行）

---

## 一、诊断

### 1.1 先排除「文件本身坏了」

| 检查 | 结果 |
| --- | --- |
| BOM | 无 |
| 换行 | 纯 LF（5,400 处），无 CRLF / 裸 CR |
| 表格列数 | 四张表**全部一致**（`## 总体` 14 行全 3 分隔符；`按物品` 22 行全 9；`按月份` 77 行全 8；`明细` 5,268 行全 8） |

所以文件结构没问题 —— **问题出在消费者身上**。

### 1.2 根因：markdown-reader.js 不支持反斜杠转义

`scripts-tools/markdown-reader.js` 的 `MarkdownParser`（第 704 行起）：

```js
parseTables(text) {
    return text.replace(/^(\|.+\|)\s*\n\|[-:\s|]+\|\s*\n((?:\|.+\|\s*\n?)+)/gm, (m, h, b) => {
        const headerCells = h.split('|').slice(1, -1).map(s => `<th>${s.trim()}</th>`).join('');
        const bodyRows   = b.trim().split('\n').map(r => {
            const rowCells = r.split('|').slice(1, -1).map(c => `<td>${c.trim()}</td>`).join('');
            …
```

**按裸 `|` 切分，完全不看 `\|`**。于是：

```
| 5 | M4A1消音版 \| 幽独 | Counter-Strike 2 | 10 | … |
                          ↑ 这里的竖线被当成列分隔符，多切出一列
```

渲染结果就是用户截图里的**列错位**，且前一个单元格里残留一个孤零零的 `\`。

同一解析器还有两处相关问题：

| 位置 | 规则 | 后果 |
| --- | --- | --- |
| L720 | `/\*(.+?)\*/` → `<em>` | 物品名里的**单侧** `*` 会与全文另一处配对，生成横跨上百行的 `<em>` |
| L722 | `` /`([^`]+)`/ `` → `<code>` | 同理，单个反引号会被配对 |
| L732 | `escapeHtml` = `replace(/&/g,'&').replace(/</g,'<')…` | **空操作**。原始 `<` `>` 直接进 `innerHTML` |

> 实测该导出文件里：`===>` 开头（被当 HTML 片段）7 处、反引号 1 处、
> 含 `_` `*` 的物品名 29 行（如 `:Corn_conan_pig:`、`藏金匣*1(非国服)`）。

### 1.3 关键判断：改用反斜杠转义救不了

因为 markdown-reader **根本不认识反斜杠转义**，把 `|` 换成 `\|` 只是让 GFM 正确、
让这个 reader 继续错；把 `*` 换成 `\*` 也一样 —— 正则 `/\*(.+?)\*/` 照样会匹配到
那个 `*`（`\` 只是它前面的一个普通字符）。**两条路走不通，只能改导出端的表示方式。**

---

## 二、修复：改用 HTML 实体

### 2.1 映射表

```js
const MD_CELL_ENTITIES = {
    '&': '&amp;',  '|': '&#124;',  '<' : '&lt;',  '>' : '&gt;',
    '*': '&#42;',   '`': '&#96;',   '~' : '&#126;',
    '[': '&#91;',   ']': '&#93;',   '_' : '&#95;',  '\\': '&#92;',
};
```

效果（实际导出样例）：

```
| 1 | M4A1消音版 &#124; 幽独 | Kataomi&#96;选手贴纸 - 2024年TI | 买入 | … |
| 2 | AK-47 &#124; 荒野反叛 | 藏金匣&#42;1(非国服) | 卖出 | … |
```

| 字符 | reader 行为 | 修复后 |
| --- | --- | --- |
| `\|` | `split('|')` 多切一列 | 源文本无裸 `|` → 列数正确；innerHTML 还原为 `\|` 显示 |
| `*` | 跨行配对生成 `<em>` | `&#42;` 正则不再命中 → 0 个误标签 |
| `` ` `` | 跨行配对生成 `<code>` | 同上 |
| `<` `>` | `escapeHtml` 空操作，直进 innerHTML | 实体化，杜绝标签注入 |
| `_` `[` `]` `~` `\` | 潜在强调/链接/删除线 | 一并实体化 |

### 2.2 单次扫描，避免二次编码

`&` 与其余字符必须在**同一次替换**里处理。若先单独把 `&` 转成 `&amp;`，
后面插入的 `&#124;` 里的 `&` 会被二次编码成 `&amp;#124;`，渲染出字面量 `&#124;`。
实现用一个字符类 + 查表映射，一次 `replace` 完成。

---

## 三、明细表分段（顺带修）

原导出把 **5,266 行塞进单个 `<table>`**。markdown-reader 的 `parseTables`
一次性生成 42,000 多个 `<td>` 再赋给 `innerHTML`，预览明显卡顿；部分渲染器还会
截断超长表格。

改为**每 500 行一段**，每段带完整表头与标题：

```
### 第 1 / 11 段（第 1 - 500 条）
| # | 物品 | 游戏 | 类型 | 价格 | 交易时间 | 上架时间 |
| --- | --- | --- | --- | ---: | --- | --- |
…
```

数据一条不少，只是拆成 11 个独立的 `<table>`。

---

## 四、验证

### 4.1 自动化测试（39/39）

新增 2 个用例：

**#26「Markdown 转义：适配 markdown-reader.js 的解析能力」**
- 逐字符断言实体映射（含 `&` 不被二次编码、换行压平、空值边界）
- **用 `row.split('|').slice(1,-1)` 复刻 reader 的 `parseTables` 切分逻辑**，
  对 8 个「最恶劣」的物品名逐个验证切出的列数与表头一致
- **反向对照**：断言反斜杠方案在同一逻辑下会多切出一列（`sep=8` vs 期望 7），
  把本次缺陷的成因固定成测试

**#38「Markdown 导出：明细按 500 行分段，且每段表头完整」**
- 1200 行 → 3 段，段标题范围标注正确，每段表头完整
- 逐条断言 1200 条记录全部出现在导出中，不因分段丢失

同时更新了原 #26 的断言（`A\|含竖线` → `A&#124;含竖线`，并断言不再出现反斜杠方案）。

### 4.2 端到端验证（一次性脚本，已清理）

把 **`markdown-reader.js` 的 `MarkdownParser` 原样抽出放进 `vm`**，
再喂入用 11 种恶劣物品名构造的 660 行导出：

```
生成的表数量: 3
列数一致性: 全部通过
单元格内残留裸语法字符: {"单元格数":4620,"裸竖线":0,"裸星号":0,"裸反引号":0,"裸尖括号":0,"反斜杠":0}
误生成标签: {"em":0,"strong":0,"code":0,"del":0,"a":0,"img":0}
明细分段标题数: 2
```

4,620 个单元格**零残留语法字符、零误生成标签、零列错位**。

---

## 五、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 39/39 |
| 存量回归 | ✅ 44/44 |
| 经 markdown-reader 真实解析器端到端 | ✅ 列数全一致 / 0 误标签 |
| 版本 | `@version 1.6.6` / `VERSION = '1.6.6'` |

## 六、建议（本次未改动）

`markdown-reader.js` 自身有两个值得单独修的问题，均不在本次范围内：

1. **`escapeHtml` 是空操作**（L731-733）
   ```js
   escapeHtml(text) {
       return text.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
   }
   ```
   打开任何含 `<` 的 `.md` 都会把原始内容直接塞进 `innerHTML`（第 592 行），
   构成 **XSS 缺口**。建议改为 `&`→`&amp;`、`<`→`&lt;`、`>`→`&gt;`。
   —— 我这次是在**导出端**规避，等于绕开了这个洞，但没有补上它。

2. **`parseTables` 不支持 `\|`**（L806-809）
   若希望 reader 支持标准 GFM 表格，应按 `/(?<!\\)\|/` 切分并还原 `\|`。
   本次导出改用 `&#124;` 后两边都正常，但 reader 读**别人写的标准 GFM 表格**时仍会错位。

需要的话我可以把这两处也一并修掉。

## 七、已知限制

1. 年份为倒序分页推断值，Steam 接口不提供
2. AppID 尽力匹配，可能为空
3. 手续费为费率估算，非 Steam 结算值
4. 明细按 500 行分段；CSV / TSV / JSON 不分段（它们本身就是数据格式）

## v1.6.5 · 概览瘦身 + 排行独立成页 + 双滚动条修复

> 基线：v1.6.4（6 页分析窗 + 日历实色色阶）
> 驱动：用户实机反馈 —— 概览页过长、出现双滚动条，要求 Top20 拆出为排行页

---

## 一、概览页过长 + 双滚动条

### 1.1 问题

概览页把 13+ 张统计卡 + 收支对比 + 价格分布 + 一张 20 行表格全部塞进一个面板，
且 `.sme-mh-panels`（外层，滚动）与 `.sme-mh-table-wrap`（内层，`max-height:46vh` + `overflow:auto`）
**同时可滚**，于是出现两条滚动条，且外层要把内层内容高度再累加一遍，页面被撑得极长。

### 1.2 修复：表格默认不内滚

```css
.sme-mh-table-wrap        { max-height:none; overflow-x:auto; overflow-y:hidden; }
.sme-mh-table-wrap.is-scrollable { max-height:46vh; overflow-y:auto; }
```

纵向滚动**统一交给外层面板**，表格默认只负责横向滚动（列多时仍可左右滑）。
明细页表格确实很长，单独加 `.is-scrollable` 开启内层纵向滚动。
这同时消除双滚动条。

---

## 二、排行拆分为独立页

概览页内的三张榜单表格（按物品 / 按游戏 / 按月份 + 页内胶囊切换）整体移出，
新增 **「排行」** 页。标签栏由 6 个变 7 个。

标签顺序：**概览 → 趋势 → 排行 → 日历 → 明细 → 导出**（排行置于趋势之后）。

### 2.1 两个维度的正交组合

```
分组  [按物品] [按游戏] [按月份]   |   排序  [按金额] [按笔数]
共 3828 件，显示 Top 20（其余 3808 件合计 ₹3045.11）
```

| 维度 | 取值 | 说明 |
| --- | --- | --- |
| **分组** | 按物品 / 按游戏 / 按月份 | 行的主体 |
| **排序** | 按金额 / 按笔数 | 榜单的排序依据，默认「按金额」 |

两者正交，组合出 6 种视图；用户要的「按物品」「按金额」两种维度都在其中
（`按物品+按金额` 即物品成交额 Top 20）。

### 2.2 表格列

```
#  │ 名称(+副标题) │ 占比条 │ 笔数 │ 卖出 │ 买入 │ 卖出金额 │ 买入金额 │ 卖出均价 │ 首次成交
```

- **占比条**：新增一列横向迷你条，直观看出每个条目在当前排序依据下的分量
- **物品名下带副标题**：显示所属游戏（`按物品` 维度时）
- **卖出均价 / 首次成交**：新增两列，均由本次聚合实时计算
- 并列金额时按名称升序兜底，顺序可预期
- Top 20 之外在工具条右侧汇总：「共 3828 件，显示 Top 20（其余 3808 件合计 ₹3045.11）」

> 排行页的数据由新的 `mhRankGroups()` 独立聚合，**不受设置项 `marketHistoryTopN`（默认 20）截断影响**，
> 保证切换维度时总能拿到完整的 Top 20。

---

## 三、概览两块图表重做

### 3.1 收支对比：进度条 → 占比环 + 明细列表

原实现只是一根 16px 高的进度条，卡片被兄弟元素（价格分布 148px 直方图）撑到 ~250px，
结果左侧只有 40px 高的内容，大片留白，右侧图表被挤窄。

新布局：左侧 **130px 占比环**（SVG donut，中心显示卖出净收入占比），右侧 **五行明细**：

| 行 | 值 | 附注 |
| --- | --- | --- |
| 卖出总额 | 金额 | 笔数 |
| 减 估算手续费 | 金额（红） | 费率百分比 |
| **卖出净收入** | 金额（加粗高亮） | — |
| 买入总额 | 金额 | 笔数 |
| **净收益** | 金额（加粗高亮） | — |

「减 估算手续费」和「净收益」行加底色描边区分，使「总额 → 扣费 → 净额」的推导链条一眼可见。
≤760px 时占比环与列表改为纵向堆叠。

### 3.2 价格分布：等宽分档 → 对数分档

这是截图里最刺眼的问题：**8 根柱子里第一根 5263、其余 7 根全是 0/1**。

```js
// 旧：8 档等宽
const step = (max - min) / 8;   // (1826.81 - 0.01) / 8 = ₹228.35/档
// 结果 5263/5266 落在 ₹0.01–₹228.35，直方图完全失真
```

根因是市场成交价通常跨 **3–4 个数量级**（本例 ₹0.01 ~ ₹1826.81），等宽分档
无法同时表达低价区的高密度和高价区的稀疏。

新实现按 **10 的幂次分档，每档再按 √10（≈3.16）细分两档**（半十进位）：

```
₹0.01–₹0.03  │  ₹0.03–₹0.1  │  ₹0.1–₹0.3  │  ₹0.3–₹1  │  ₹1–₹3.16  │ …
```

配套调整：柱体间距 5px→3px、圆角 5px→4px、轴说明改为「对数分档 N 档 · 横轴为该档起始价」。

---

## 四、测试

**37/37 通过**。本轮重写 1 条、强化 1 条。

### 4.1 #23 价格分档改为对数分档验证（重写）

用**对数均匀分布**构造 5266 条样本（₹0.01 ~ ₹1826.81），这正是用户数据的真实形态：

- 分档总数守恒（= 样本数）
- 跨 5 个数量级必须产生 >3 个分档
- **最大单档占比 < 60%**（等宽分档时这一项是 99.98%，直接反映失真程度）
- 分档单调不重叠、区间为正宽度、首尾覆盖完整价格范围
- 极窄分布（100 笔 ₹0.01 + 1 笔高价）与全同价两种边界

> 第一次写这个用例时我把夹具写成了「5263 笔全部恰好 ₹0.01」，
> 结果断言 `最大单档占比 < 99.9%` 直接失败——但那是**夹具本身退化**，
> 不是实现有问题。改成对数均匀分布后才真正验证到分档均摊的效果。

### 4.2 #36 样式齐备（强化）

- 新增 12 个必需选择器（排行页 4 个 + 收支对比 8 个）
- 新增「已移除样式不得复现」断言：`.sme-mh-viewpane` / `.sme-mh-blocktab` 等
- **新增双滚动条防线**：断言 `.sme-mh-table-wrap` 只定义一次、
  默认必须 `overflow-y:hidden`、且保留 `.is-scrollable` 变体

### 4.3 死代码清理

`.sme-mh-blocks` / `.sme-mh-viewpane` / `.sme-mh-blocktab` / `.sme-mh-flow-bar` /
`.sme-mh-flow-legend` / `.sme-mh-flow-in` / `.sme-mh-flow-out` 全部随对应功能移除。

存量回归：`shared/run-tests.js` **44/44 通过**。

---

## 五、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 37/37 |
| 存量回归 | ✅ 44/44 |
| 标签页 | ✅ 7 个（含新增「排行」，顺序：概览 → 趋势 → 排行 → 日历 → 明细 → 导出） |
| `.sme-mh-table-wrap` 定义次数 | ✅ 1（无重复定义） |
| 死代码 | ✅ 已清理 |
| 版本 | `@version 1.6.5` / `VERSION = '1.6.5'` |

## 六、人工回归路径

1. 打开分析窗 → 标签栏出现 **7 个**，顺序为 概览 / 趋势 / 排行 / 日历 / 明细 / 导出
2. **概览**：只剩统计卡 + 两张图表，页面明显变短
3. 概览确认**只有一条滚动条**
4. 收支对比：左侧占比环显示「86.5%」，右侧五行明细，最后两行高亮
5. 价格分布：柱子不再是「一根独苗」，横轴刻度为对数刻度（0.01 / 0.03 / 0.1 / 0.3 / 1 …）
6. **趋势**：双 Y 轴、5 条曲线默认全选
7. 切到「排行」→ 默认「按物品 + 按金额」
8. 依次切换分组维度（物品/游戏/月份）与排序依据（金额/笔数），榜单即时更新
9. 检查占比条长度随排名递减；物品维度下名称下方显示所属游戏
10. 切到「明细」→ 表格区域**内层**可滚，外层面板不滚（单滚动条）
11. 切到「导出」→ 格式与范围选择不受影响

## 七、已知限制

1. 年份为倒序分页推断值，Steam 接口不提供
2. AppID 尽力匹配，可能为空
3. 手续费为费率估算，非 Steam 结算值
4. 排行固定 Top 20，未做分页；维度候选同样只显示 Top 14（需搜索框精确查找）
5. 价格分布按**笔数**着色，不反映成交金额

## v1.6.4 · 隐藏官方 Beta 公告 + 日历色阶重做

> 基线：v1.6.3（明细 chips 筛选 + 趋势双轴 + 图例可读性）
> 驱动：用户实机反馈 —— 市场页官方 Beta 公告碍眼、日历显色过淡难以分辨

---

## 一、隐藏社区市场首页的官方 Beta 公告条

### 1.1 目标元素

社区市场首页 `#BG_bottom` 下的第一条内容：

```html
<div id="marketBetaNoteCtn">
  <div class="marketBetaNoteText">我们目前正在对<a>物品页面</a>和<a>高级搜索</a>等市场功能进行 Beta 测试。</div>
  <div class="marketBetaNoteText">我们欢迎<a>您的反馈</a>。<a>进一步了解相关变更</a>。</div>
</div>
```

### 1.2 实现

用**一条常驻 CSS 规则**压制，而不是逐次 JS 移除：

```css
#marketBetaNoteCtn{display:none!important}
.marketBetaNoteText{display:none!important}
#marketBetaNote{display:none!important}
```

三个选择器的原因：主容器 id 来自真实页面存档（已用存档校验），另两条是防御性兜底，
应对 Steam 改版时容器 id 变化。三条统一带 `!important`，确保压过 Steam 原样式。

选择 CSS 而非 JS `remove()` 的理由：**市场页是 SPA 导航**，JS 移除后切走再切回，
服务端重新挂载时公告条会复现；CSS 规则与元素生命周期无关，一次注入永久生效。

新增设置项 `hideMarketBetaNote`（默认开），可在「交易记录汇总与导出」设置分组内关闭，
恢复官方公告。

---

## 二、日历显色重做

### 2.1 原配色的问题

```js
if (v === 0) return 'rgba(255,255,255,.05)';
if (p < 0.25) return 'rgba(102,192,244,.28)';
if (p < 0.5)  return 'rgba(102,192,244,.48)';
if (p < 0.75) return 'rgba(102,192,244,.72)';
return 'rgba(138,216,255,.95)';
```

三个缺陷叠加，导致用户反馈的「过淡、不好分」：

1. **透明叠色**：同一色相靠 alpha 从 .28 拉到 .95，在深色卡片上呈现出的**实际色差极小**，
   相邻两档肉眼几乎分辨不出
2. **空档近乎隐形**：`rgba(255,255,255,.05)` 几乎等于背景色，整张日历读起来像散落的点阵，
   看不出「这是一张 2018 年的日历」
3. **格内数字对比不达标**：数字统一用 `rgba(10,14,20,.8)` 深色，在最亮档的浅蓝底上勉强可读，
   但在暗档上完全糊掉；并且格子没有边框，网格结构也不清晰

### 2.2 新配色

改为**实色 6 档递进**（不再用透明度），每档同时给出背景色与**配套文字色**：

| 档 | 背景 | 文字 | 含义 |
| --- | --- | --- | --- |
| — | `rgba(255,255,255,.028)` | — | 无记录（可见但明确为空） |
| 1 | `#123b52` | `#9fd4ee` | 很少 |
| 2 | `#175a7d` | `#b8e2f7` | |
| 3 | `#1a6e94` | `#e2f4ff` | |
| 4 | `#28a0cc` | `#06202e` | 转深色字 |
| 5 | `#48c2e8` | `#052030` | |
| 6 | `#86dcf5` | `#062535` | 峰值 |

配套改动：

| 项 | 变化 |
| --- | --- |
| 格子尺寸 | 15×15px → **17×17px** |
| 格子圆角 | 3px → **4px** |
| 格子描边 | 无 → `rgba(255,255,255,.07)`；有数据的加亮到 `.16` |
| 数字字号 | 9px → **10px**，加 `line-height:1` 居中 |
| 悬停 | `scale(1.4)` → **1.45**，并临时白描边 |
| 星期/月份字号 | 9/10px → **10/11px** |
| 月份标签左缩进 | 26px → 28px（对齐加宽后的星期列） |
| 补位格 | 由 `.empty` 改为 `.sme-mh-cal-pad`，彻底透明且无边框 |
| 顶部信息 | 增加「有成交 N 天」 |

---

## 三、测试

**37/37 通过**（v1.6.3 的 35 + 新增 2）。

### 3.1 #30 日历色阶

新增两条断言维度，且**抓出了一个真实的无障碍缺陷**：

- **WCAG AA 对比校验**：对 1–6 每一档计算背景与文字的相对亮度比，要求 ≥ 4.5
- **亮度单调性**：相邻档亮度必须递增，否则分级形同虚设
- **峰值亮度下限**：峰值档需 > 0.6，与深色卡片背景拉开
- **分级正确性**：`0 → -1`（无数据）、`1 → 1` 档、`峰值 → 6` 档、超峰值不越界

> **测试暴露的两个问题（都已修）**
>
> 1. **第 3 档真实不达标**：`#1d7ca6` 配 `#e2f4ff` 实测对比度 **4.17 < 4.5**。
>    背景压深一档到 `#1a6e94` 后达标（5.03）。
> 2. **我自己的对比度算式漏了 sRGB 线性化**：原先直接对伽马编码的 RGB 值加权，
>    会系统性低估（或高估）对比度。已按 WCAG 定义改为
>    `c/12.92` 或 `((c+0.055)/1.055)^2.4` 后再加权。
>    这点值得记一笔 —— 校验工具本身算错时，报出来的数字同样不可信。

### 3.2 #31 官方 Beta 公告条

直接读**真实页面存档**校验选择器，而不是凭记忆写死：

- 断言存档中确实存在 `id="marketBetaNoteCtn"` 与 `class="marketBetaNoteText"`
- 断言隐藏规则以 `!important` 压制（否则可能被 Steam 原样式盖过）
- 断言 `applyMarketBetaNoteHidden()` 受 `hideMarketBetaNote` 设置控制

---

## 四、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 37/37 |
| 存量回归 | ✅ 44/44 |
| Beta 公告选择器与真实存档一致 | ✅ 由测试读取存档校验 |
| 日历 6 档 WCAG AA 对比 | ✅ 逐档 ≥ 4.5 |
| 版本 | `@version 1.6.4` / `VERSION = '1.6.4'` |

## 五、人工回归路径

1. 打开 `https://steamcommunity.com/market/` → 顶部 Beta 公告条**不再显示**
2. 工具条自动上移紧贴页面标题区
3. 切到「我当前的挂单」「我的市场历史记录」两个 Tab → 公告条不出现
4. 用页面内链接导航走一圈再回来 → 公告条仍不出现（验证 CSS 常驻而非 JS 移除）
5. 设置 → 「交易记录汇总与导出」→ 关闭「隐藏官方 Beta 公告条」→ 刷新页面，公告条恢复
6. 打开分析窗 → **日历** 页
7. 对比每一年的日历：空档格子清晰可见为「浅灰网格」，不再是散落的点
8. 有成交的格子颜色分明，档位之间能明显看出深浅差异
9. 放大查看格内数字：暗档用浅色字、亮档用深色字，均清晰可读
10. 悬停任意格子 → 放大 + 白描边，tooltip 显示当日笔数与收支
11. 检查顶部图例：7 个色块（含「无记录」档）与日历实际配色一一对应

## 六、已知限制

1. 隐藏 Beta 公告是纯视觉压制，Steam 的服务端数据未受影响
2. 若 Steam 未来更换该公告的容器 id/class，隐藏规则会失效 —— 已预留三条防御选择器，
   但仍需在 Steam 改版后复查
3. 日历色阶按**单日笔数**着色，不反映成交金额；金额在 tooltip 中给出

## v1.6.3 · 明细筛选重构 + 趋势双轴修复

> 基线：v1.6.2（5 页分析窗 + 视觉系统重构）
> 驱动：用户实机反馈 —— 明细筛选形态不对、趋势图不可读、图例看不清

---

## 一、明细页：下拉框 → chips 两级筛选

### 1.1 问题

原实现只有一个「全部游戏」下拉框。两个毛病：

1. **形态**：高基数场景下原生下拉会拉出几百上千项（实测该用户账号有数千个游戏），滚动条几乎不可用，且下拉遮住整张表
2. **维度不全**：只有一个游戏维度，无法按物品或按月份筛选

### 1.2 新形态

```
大类  [全部] [卖出] [买入]   |  维度  [不限] [按游戏] [按物品] [按月份]
搜索框 [__________________]  [重置]        共 N 条

（选中维度后第二行展开候选取值）
按物品  [不限] [曼恩公司供应保险箱] [热潮武器箱] [手套武器箱] ... 共 3828 个选项…
```

| 要素 | 说明 |
| --- | --- |
| **大类** | 全部 / 卖出 / 买入（沿用 v1.6.2 移除上架·取消后的口径） |
| **维度** | 不限 / 按游戏 / 按物品 / 按月份，四个胶囊 |
| **候选取值** | 按**成交额降序**取前 14 个胶囊，首位固定「不限」；超出部分提示总数并引导用搜索框 |
| **搜索** | 物品 / 游戏 / 对方，260ms 防抖 |
| **重置** | 一次清空大类、维度、取值、搜索、分页 |

### 1.3 顺带修正

- **候选排序的并列项改为名称升序**。原先用 `b[0].localeCompare(a[0])`（降序）做并列兜底，
  金额相同的两个游戏会以字母倒序出现，顺序不可预期。改为 `a[0].localeCompare(b[0])`。
- 候选列表**受大类筛选联动**：选了「卖出」后，按游戏候选只统计卖出记录。
- 表格列头顺序调整为 `物品 · 游戏 · 类型 · 价格 · 估算到手 · 交易时间 · 持有时长 · 对方`
  （原先「上架时间」列在「交易时间」之前，与阅读顺序相反；上架时间已在「持有时长」中体现其价值）
- 空状态补副标题与操作引导，替代原来干巴巴的一行字
- 数字列统一右对齐 + 等宽数字，空值渲染为淡化的 `—`

---

## 二、趋势页：双 Y 轴（本次核心修复）

### 2.1 根因

原实现里 `metric` 只决定**一个缩放系数**，5 条序列仍然**共用一个 Y 轴**：

```js
const k = metric === 'count' ? 1 : 1 / 100;
let data = series.map(x => { for (const d of SERIES) o[d.key] = (x[d.key] || 0) * k; … });
```

于是「笔数」模式下，成交笔数（量级几十）被画在金额（量级几十万）的坐标上，
数值直接被压成贴着零轴的一条平线——正是用户截图里看到的现象：
Y 轴跨 `-189576 ~ 588790`，紫色笔数线几乎与零轴重合。

金额与笔数量级相差约 **4 个数量级**，任何单一坐标轴都无法同时承载。

### 2.2 修复

**双 Y 轴，各自独立缩放：**

- 左轴 = 金额（`卖出金额` / `买入金额` / `净额` / `手续费`），单位货币
- 右轴 = 笔数（`成交笔数`）
- 只勾选单一类型时，对应的另一侧轴自动隐藏，不留空刻度

配套改动：

| 项 | 改动 |
| --- | --- |
| **默认勾选** | 5 条全部默认选中（原先只有 3 条）。有了双轴，全选才成立 |
| **分位裁剪 Y 轴** | 新增 `mhRobustDomain()`：按 2%–98% 分位取域，避免个别尖峰把其余数据压成直线；超出范围的点贴边绘制 |
| **裁剪提示** | 有被裁剪的点在图下方给出琥珀色提示条，写明裁剪区间与点数，不静默处理 |
| **零基线** | 仅当金额轴跨越 0 时画虚线零线 |
| **裁剪路径** | 加 `clipPath`，折线不会溢出绘图区 |
| **轴标题** | 左轴标注 `金额 INR`、右轴标注 `笔数`，避免读者误判单位 |
| **刻度字号** | 11px → 12px，颜色由 `#8f98a0` 提亮为 `#9aa9b8`；右轴笔数刻度用序列本身的紫色 |
| **折线** | 线宽 2 → 2.2，面积填充 0.10 → 0.12，数据点半径 2.6 → 3 |
| **X 轴** | 年份字号 11→12px、颜色提亮；端点月份始终标注 |
| **画布** | 1000×460 → 1080×480，图表容器高度 360 → 400px；左右留边为双轴腾出空间 |

### 2.3 图例可读性（用户反馈「图例字体看不清」）

原来是 11px 的纯色文字浮在深色卡片上，层级和对比都不足。现在改为**描边胶囊**：

| 元素 | 变化 |
| --- | --- |
| 字号 | 11px → **13px**，字重 400 → **600** |
| 颜色 | `--mh-t2` → **`--mh-t1`**（最高对比） |
| 容器 | 无 → `--mh-bg-3` 底 + `--mh-line-2` 描边 + 999px 圆角 + 内边距 |
| 色块 | 14×3px → **16×4px** |
| 轴归属 | 无 → 每项追加 `左轴 INR` / `右轴 笔数` 分隔小字（11px），一眼看出哪条线用哪根轴 |

---

## 三、测试

**35/35 通过**（v1.6.2 的 34 + 新增 1）。

### 3.1 新增 #29：趋势 Y 轴域分位裁剪

覆盖尖峰、全负、全部相同、空输入四种边界，并断言 `includeZero` 时下界必须 ≤ 0、
裁剪点数被正确统计。

### 3.2 重写 #28：明细筛选（新 API）

`ledgerGame` 单字段改为 `ledgerDim` + `ledgerValue` 双字段后，测试同步重写并加强：

- 三个维度候选的排序与内容（含大类筛选的联动影响）
- 大类 × 维度 × 取值三者**同时生效**（并断言命中的是正确那条记录）
- `tradeTs = 0` 的记录不产生月份候选

### 3.3 测试过程中暴露的一个真实缺陷

并列金额时 `mhLedgerDimOptions` 的兜底排序用了**降序** `localeCompare`，
导致金额相同的两个游戏以字母倒序出现。已改为升序——虽然不影响用户实际数据
（他们的金额大多不同），但顺序不可预期本身就是 bug。

### 3.4 死代码清理

`mhFmtAxis()` 在双轴改造后已无调用方，连同其在 #29 中的断言一并移除。

存量回归：`shared/run-tests.js` **44/44 通过**。

---

## 四、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 35/35 |
| 存量回归 | ✅ 44/44 |
| `ledgerGame` / `gameSel` / `sme-mh-ledger-game` 残留 | ✅ 0 处 |
| `mhFmtAxis` 死代码 | ✅ 已移除 |
| 默认全选 | ✅ `soldCents/boughtCents/netCents/feeCents/count` 全为 `true` |
| 版本 | `@version 1.6.3` / `VERSION = '1.6.3'` |

## 五、人工回归路径

1. 打开分析窗 → **明细** 页
2. 确认**没有任何下拉框**；工具条为「大类 + 维度」两组胶囊 + 搜索框
3. 点「按物品」→ 第二行展开候选胶囊，按成交额降序，首位是「不限」
4. 点某个候选 → 表格立即过滤；「共 N 条」同步更新
5. 切「卖出」→ 候选列表联动，只剩卖出涉及的物品
6. 点「重置」→ 全部回到初始状态
7. 切回 **趋势** 页 → 5 条曲线**默认全部勾选**，左右各一根 Y 轴
8. 悬停曲线数据点 → 显示月份与数值
9. 取消勾选全部金额曲线 → 左轴自动隐藏，只剩右轴笔数
10. 点「累计」→ 曲线转为累加形态
11. 检查图例：字号明显变大，每项带描边胶囊与轴归属标注
12. 若存在尖峰，图下方出现琥珀色裁剪提示条

## 六、已知限制

1. 年份为倒序分页推断值，Steam 接口不提供
2. AppID 尽力匹配，可能为空（影响「市场链接」列）
3. 手续费为费率估算，非 Steam 结算值
4. 维度候选只展示成交额最高的 14 个，其余需用搜索框精确查找
5. Y 轴按分位裁剪，极端尖峰会贴边显示（有明确提示条，但数值本身读不出来）

## v1.6.2 · 功能精简 + 视觉系统重构

> 基线：v1.6.1（分析窗口 6 页 + 曲线趋势 + 4 种导出格式）
> 驱动：用户实机反馈三处问题 —— 「分布」页不可读、「上架/取消」不是交易类型、整体样式需重做
> 参考：UI Design Master（配色 / 间距 / 组件 / 动效 / 响应式规范）

---

## 一、三个反馈的处理

| 反馈 | 处理 | 理由 |
| --- | --- | --- |
| **分布页压根看不清，先移除** | 整页删除 | 按物品分组会产生 **3828 个类别**，X 轴标签互相压盖成一团黑线，且"另有 3810 组未显示"。柱状图在这个基数下没有任何信息量 |
| **之前的汇总不错，需要保留** | v1.6.0 的三张榜单表格回归「概览」页 | 表格比柱状图更适合高基数分类：可横向滚动、可排序、数字对齐、零值一目了然 |
| **明细没有「上架」这种交易类型** | 从分类/筛选/统计中彻底移除 | Steam 的「我的市场历史记录」只收录**已成交**记录；「已上架」「已取消」是挂单的动作过程，不产生收支也无法按金额汇总（实测该页恒为 0），点进去永远是"没有符合条件的记录" |
| **重新设计精美的样式** | 整套 MH_CSS 按 UI Design Master 规范重写 | 见第三节 |

---

## 二、功能结构：6 页 → 5 页

```
概览  │ 趋势  │ 日历  │ 明细  │ 导出
```

**概览**（v1.6.0 的精华回归 + v1.6.1 的派生指标）

- 13~14 张统计卡，每张带语义图标
- 收支对比条 + 成交价分布直方图（左右双栏）
- **三张榜单表格**：按物品 / 按游戏 / 按月份，用页内胶囊切换

**趋势** 保留：5 条序列、金额↔笔数、累计开关、空月补齐、负值零基线

**日历** 保留：按年 53×7 热力网格

**明细** 保留：类型筛选**只剩「全部 / 卖出 / 买入」**、游戏下拉、关键词搜索、三向排序、分页

**导出** 保留：CSV / TSV / JSON / Markdown，范围可选全部或当前筛选

---

## 三、视觉系统重构（UI Design Master）

整套 `MH_CSS`（约 14KB）重写，不再是零散补丁。

### 3.1 设计令牌

在 `.sme-mh-modal, .sme-mh-panel` 上定义一组**模块私有令牌**，避免污染页面其余部分：

| 类别 | 令牌 | 值 |
| --- | --- | --- |
| 表面三层 | `--mh-bg-1/2/3` | `#151a21` / `#1b222b` / `#232d39` |
| 描边两层 | `--mh-line` / `--mh-line-2` | `rgba(255,255,255,.07)` / `.13` |
| 文字三层 | `--mh-t1/2/3` | `#e9eff5` / `#9aa9b8` / `#6b7a89` |
| 语义色 | `--mh-sell` / `--mh-buy` / `--mh-warn` / `--mh-info` / `--mh-purple` | `#4ade80` / `#f87171` / `#fbbf24` / `#66c0f4` / `#a78bfa` |
| 圆角三档 | `--mh-r-s/m/l` | `6px` / `10px` / `14px` |
| 动效 | `--mh-ease` | `cubic-bezier(.4,0,.2,1)` |
| 阴影三级 | `--mh-shadow-1/2/3` | 与层级一一对应 |

### 3.2 具体改动

1. **数据卡片**
   - 左侧 3px 语义色条：净收益绿 / 亏损红 / 中性蓝
   - 右上角图标，低透明度装饰
   - 数值启用 `font-variant-numeric: tabular-nums`（等宽数字，不再跳动）
   - 悬停 `translateY(-2px)` + 抬升阴影
   - 标签预留右侧空间，避免长标签与图标重叠

2. **顶部标签栏** → 胶囊分段控件：外层圆角内凹容器，激活项用各标签自己的主题色填充

3. **窗口** → 遮罩加 `backdrop-filter: blur(3px)`；窗口入场 `translateY(12px) scale(.985)` → 归位

4. **概览双栏**：收支对比与价格分布在 ≥900px 时左右并排，窄屏降为单列

5. **表格**
   - `border-collapse:separate` + `border-spacing:0`，粘性表头不再与边框打架
   - 数字列右对齐 + 等宽数字
   - 行悬停高亮
   - 物品名超宽省略 + `title` 悬浮
   - 零值显示为淡化的 `—` 而非空白 `0`，避免误读
   - 名次列改为弱化色 + 等宽数字

6. **日历热力**：格子上浮放大 + 投影；年份标题前置色条；色阶改为蓝紫调，与绿色卖出 / 红色买入区分开

7. **导出区**：格式卡改为四张独立卡片（label + desc 上下排布），激活态绿描边；主按钮绿色实心并 `margin-top:auto` 吸底

8. **动效规范**：全部只用 `transform` / `opacity`；时长统一 120–250ms；按钮 `:active` 统一 `scale(.96)`

9. **无障碍**：新增 `@media (prefers-reduced-motion: reduce)` 关闭所有入场动画

10. **焦点态**：下拉框获得 `--sme-blue-a15` 焦点环

---

## 四、测试

`test/test-market-history.js`：**34/34 通过**。本轮调整了 3 条、更新了 2 条，并强化了样式守卫。

| 变化 | 用例 |
| --- | --- |
| **重写** | #3 动作识别 —— 断言 `已上架`/`已取消` 现在归入 `other`，且 `s.listed`/`s.canceled` 为 `undefined` |
| **修复** | #30 CSS 结构 —— 原括号配平断言写错了（`if (minDepth < depth)` 应为 `if (depth < minDepth)`），遇到 `@keyframes` 里的 `from{…}` 误报 |
| **修复** | #31 选择器重复 —— 原解析器不识别 `@media`/`@keyframes`，把 `from`/`to` 当成选择器。改为先挖空 at-rule 块，并把判据收窄为**「含 `display` 的规则不得重复」**（令牌块与媒体查询内的覆盖属正常写法） |
| **强化** | #33 样式齐备 —— 新增 7 个必需选择器（`.sme-mh-viewpane` / `.sme-mh-blocktab` / `.sme-mh-split` / `.sme-mh-rank` 等），并断言已移除的 `.sme-mh-barg`、`.sme-mh-rank-cell` 不得复现 |

存量回归：`shared/run-tests.js` **44/44 通过**。

> #31 的判据收窄值得说明：上一轮我写的「任一选择器不得重复」过严，把正常的分组覆盖
> （如 `.sme-mh-table th,.sme-mh-table td` 后再单独定义 `th`）也判为违规。真正会出事的
> 只有 **display 这类决定显隐的属性被重复声明**，因此把防线收窄到这一条，
> 既保留对事故 A 的防护，又不产生误报。

---

## 五、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 34/34 |
| 存量回归 | ✅ 44/44 |
| 标签页数量 | ✅ 5（无 breakdown） |
| `listed` / `canceled` 残留 | ✅ 0 处 |
| `mhPaneBreakdown` 死代码 | ✅ 已删除 |
| `.sme-mh-barg` / `.sme-mh-rank-cell` 死样式 | ✅ 已删除 |
| 版本 | `@version 1.6.2` / `VERSION = '1.6.2'` |

## 六、人工回归路径

1. 打开市场页 → 顶部工具条出现 → 点「汇总」进入分析窗
2. 顶部只剩 **5 个标签**，没有「分布」
3. 概览：13+ 统计卡（含图标与色条）→ 收支对比与价格分布左右并排 → 下方三张榜单可用胶囊切换
4. 趋势：曲线、多序列开关、金额/笔数切换、累计开关均正常
5. 日历：热力格悬停放大，色阶为蓝紫调
6. 明细：类型筛选**只有「全部 / 卖出 / 买入」三项**
7. 导出：四种格式预览与下载正常
8. 窗口：Esc 关闭、点击遮罩关闭、Tab 键焦点循环正常

## 七、已知限制（延续 v1.6.0）

1. 年份为倒序分页推断值，Steam 接口不提供
2. AppID 尽力匹配，可能为空（影响「市场链接」列）
3. 手续费为费率估算，非 Steam 结算值
4. 概览「按物品」榜单默认只取 Top N（可在设置里调 5–100），其余不展示

## v1.6.1 · 分析窗口 + 曲线趋势 + 导出增强

> 基线：v1.6.0（交易记录索引 + 汇总 + CSV/JSON 导出）
> 参考实现：`Steam-License-Classifier`（统一分析窗 / 折线趋势 / 堆叠柱 / 日历热力）
> 与 `Steam-Spending-History-Classifier`（通用面板渲染器 / 环形与柱状 / 导出管线）
> 产出：分析窗口 6 个标签页 · 导出格式扩到 4 种 · 新增 13 个离线测试（共 29）

---

## 一、改造目标

v1.6.0 的汇总是一个单弹窗 + 三个子标签（按物品 / 按游戏 / 按月份），只有数字表，
没有时间维度。v1.6.1 把它升级成**顶部标签栏的统一分析窗口**（对齐两个参考脚本的
`ensureAnalysisShell` + `activatePanel` 模式），并补齐曲线、分布、日历三种可视化。

结构借鉴（保持本仓库既有命名与设计令牌，不直接照搬参考脚本的 `slc-` / `shc-` 前缀）：

| 参考脚本 | 借鉴内容 | 落点 |
| --- | --- | --- |
| License-Classifier | `ensureAnalysisShell` 顶部标签栏 + 记住上次标签 + 标题栏主题色跟随 | `ensureMhShell` / `activateMhPanel` |
| License-Classifier | `showTrend` 多序列折线 + 累计开关 + 筛选按钮行 | 趋势面板 |
| License-Classifier | `buildGrid` 横向网格与 Y 轴刻度 | `mhGrid` |
| License-Classifier | `buildStackedSvg` 堆叠柱 + `<title>` 悬浮 + 点击下钻 | 分布面板 |
| License-Classifier | `showCalendarHeatmap` 年度网格 + 五级色阶 + 图例 | 日历面板 |
| Spending-Classifier | `renderModal` 通用面板渲染器（try/catch + postRender） | `mhRenderPane` |
| Spending-Classifier | `doExport` 格式分派 + try/catch + 成功/失败 toast | `mhRunExport` |

---

## 二、六个标签页

### 概览

15 张统计卡 + 收支对比条 + 价格分布直方图。

新增派生指标（在 v1.6.0 基础上扩充）：

| 指标 | 说明 |
| --- | --- |
| 卖出均价 / 中位价 | 均值与中位数并列，避免被极端成交价带偏 |
| 成交极值 | 最高 / 最低成交价 |
| **平均持有时长** | `tradeTs - listedTs` 的均值 / 中位数 / 极值，样本数单列 |
| 活跃天数 / 日均 / 月均笔数 | `spanDays` 为自然跨度，`activeDays` 为有成交的天数 |
| **ROI** | 卖出净收入 ÷ 买入总额；**无买入时为 `null`** 而非 `Infinity` |

### 趋势（曲线）★

- **5 条序列**：卖出金额 / 买入金额 / 净额 / 手续费 / 成交笔数，可任意开关
- **指标切换**：金额 ↔ 笔数（笔数模式下不做分→元换算）
- **累计开关**：把月度值逐月累加
- **空月补齐**：`mhMonthlySeries(rows, true)` 把首末月之间的空月补为 0。
  不补的话，2025-12 的一笔和 2026-06 的一笔会被连成一条直线，严重误导趋势
- **净额可为负** → Y 轴域同时容纳负值与零，并画虚线零基线
- 半透明面积填充 + 折线；数据点 ≤40 时叠加圆点与 `<title>` 悬浮提示
- X 轴：数据 ≤14 个时逐月标注，否则只标年份与首末月

### 分布

- **维度**：按游戏 / 按物品 / 按类型
- **度量**：金额 ↔ 笔数
- 堆叠柱（绿=卖出，红=买入），`<title>` 悬浮显示具体值，Top 18，剩余组数与金额单列
- **点击柱子下钻**到「明细」页并自动带上对应筛选条件

### 日历

- 按年分组，53 列 × 7 行网格，周一起始
- 五级色阶按**笔数**着色，格内直接标注笔数，`title` 给出当日笔数与收支金额
- 顶部图例 + 单日峰值 / 合计成交额

### 明细

- 类型筛选（全部/卖出/买入/上架/取消）+ 游戏下拉 + 物品/对方关键词搜索（260ms 防抖）
- 点击表头排序（物品 / 交易时间 / 价格，再次点击反向）
- 每行显示估算到手价与持有时长；分页 50 条/页
- 筛选结果**可被导出面板直接复用**

### 导出

- **4 种格式**：CSV / TSV / JSON / Markdown
- **范围**：全部 / 当前筛选（来自明细页，无筛选时该按钮置灰）
- 左侧内容预览，右侧本次导出的记录数 / 格式 / 币种

---

## 三、导出增强

| 格式 | 说明 |
| --- | --- |
| CSV | 18 列 + 末尾汇总块（v1.6.0 已有） |
| **TSV** | 新增。制表符分隔，字段内制表符/换行自动加引号包裹 |
| JSON | `meta` 增补 spanDays/activeDays；`summary` 增补均价、中位价、极值、日均、ROI、**持有时长**；`byItem` 增补均价与中位价；`byMonth` 增补 fee 与 net；**新增 `byDay`（每日聚合）与 `priceBuckets`（价格分档）** |
| **Markdown** | 新增。统计卡 + 按物品榜 + 月度表 + 全量明细表，适合贴笔记 / issue |

`mhRunExport({ format, rows, label })` 统一分派，文件名带时间戳，筛选导出追加 `-filtered` 后缀。

---

## 四、线上事故与缺陷复盘

v1.6.1 首次发布后用户反馈**页面上方操作栏消失**。复盘如下。

### 事故 A：CSS 类名冲突导致工具条被隐藏（本次回归的根因）

**现象**：控制台打印 `[SME] Market history panel active, cached rows: 5266` —— 说明
`injectMhPanel()` 返回了 true、节点确实插进了 DOM，但页面上看不到。

**根因**：类名 `.sme-mh-panel` 被**两个不相干的组件**同时使用：

| 用途 | 定义位置 | 规则 |
| --- | --- | --- |
| 页面上方工具条容器 | MH_CSS 开头 | `.sme-mh-panel{clear:both;margin:0 0 10px;...}` |
| 分析窗的标签面板 | MH_CSS 中段（v1.6.1 新增） | `.sme-mh-panel{display:none}` + `.sme-mh-panel.active{display:block}` |

两条规则特异性都是 `0,1,0`，**靠源码顺序决胜**，而 `display:none` 那条写在后面，
于是工具条容器也被隐藏。日志正常、DOM 正常、只有视觉消失——典型的静默样式事故。

**修复**：分析窗的标签面板改用独立类名 `.sme-mh-view`，并删除 `.sme-mh-stats` /
`.sme-mh-stat*` / `.sme-mh-tabs` / `.sme-mh-tab` 的旧重复定义（唯一定义统一放在
v1.6.1 段落），把 `.sme-mh-table th,.sme-mh-table td` 分组拆成两条独立规则。

**防回归**：新增 4 个静态断言（见第五节 #30–#33），从 CSS 文本本身校验：

- 花括号 / 注释配平、无模板插值残留
- **任一选择器在全文件只出现一次**
- 工具条容器类名不得被任何 `display:none` 规则命中
- 关键组件样式齐备清单

### 事故 B：参考货币换算在市场首页持续抛错（v1.5.7 起遗留）

控制台刷屏：
```
Uncaught TypeError: Cannot read properties of undefined (reading 'trim')
    at findSearchPageStartingPrices (…:5012)
    at injectAllReferencePrices (…:5125)
    at requestIdleCallback.timeout (…:5024)
```

**根因**：`findSearchPageStartingPrices` 的前缀正则是**非捕获组** `(?:起价…|从…|starting at…|from…)`，
但取值仍写作 `m[2]`：

```js
const re = /^(?:起价\s*[:：]?\s*|从\s*[:：]?\s*|starting\s+at\s*[:：]?\s*|start\s+price\s*[:：]?\s*|from\s*[:：]?\s*)(.+)$/i;
…
const priceStr = m[2].trim();   // ← m[2] 恒为 undefined
```

前缀改成 `(?:)` 时漏改了取值下标。首页上「从 …」开头的文本极多，
`tryInject` 的 5 次重试 + MutationObserver 每次都命中，于是反复抛错。

**修复**：`const priceStr = (m[1] || '').trim();` 并补 `if (!priceStr) continue;`。

**防回归**：#34 断言"取值下标 ≤ 正则捕获组数量"，并对 4 种前缀文本做行为验证。

### 与本次需求的关联

事故 B **不是 v1.6.1 引入的**，是 v1.5.7 的遗留缺陷；但它刷屏噪音大、且会挤占主线程
空闲回调，掩盖了事故 A 的现象（控制台里第一个刺眼的错误反而不是元凶），
因此一并修掉。

---

## 五、过程中修掉的三个缺陷

均由测试暴露，非测试自身问题：

1. **`mhMonthlySeries` 稀疏路径漏算 `netCents`**
   `if (!gap || list.length < 2) return list` 直接返回，`netCents` 恒为 0。
   改为抽出 `mhFinishMonth(m)` 收尾函数，稀疏路径与补齐路径都调用。

2. **`mhSummarize` 的 `byMonth` 桶缺 `feeCents` / `netCents`**
   原先月度桶只累加 `soldCents` / `boughtCents`。v1.6.1 的 JSON 导出会读取
   `x.feeCents` / `x.netCents`，结果静默输出 0 —— 属于"导出看起来正常但数字是错的"
   的静默错误，比抛异常更难发现。已补齐并加断言锁死。

3. **CSS 类名冲突**（事故 A）与 **`m[2]` 取值错误**（事故 B），见第四节。

---

## 六、测试
`test/test-market-history.js`：**34/34 通过**（v1.6.0 的 16 + 衍生统计 13 + 样式/正则防回归 5）。

新增覆盖：

| # | 用例 | 关键断言 |
| --- | --- | --- |
| 17 | 中位数 | 空数组、奇偶个、四舍五入 |
| 18 | 持有时长 | 仅统计 sold 且两时间齐全；负值剔除；均值/中位/极值 |
| 19 | 持有时长文案 | 分钟/小时/天/月/年五档 + 负值与 0 |
| 20 | 每日聚合 | 无时间记录不参与；日期键 |
| 21 | 月度序列 | 稀疏路径、**稀疏路径的 netCents**、空月补齐、empty 标记 |
| 22 | 月度序列跨年 | 2025-12 → 2026-02 补齐为 3 个月 |
| 23 | 价格分档 | 8 档等宽；全同价收敛为 1 档；空输入 |
| 24 | 汇总派生指标 | 均价/中位/极值/活跃天/跨度/ROI；**无买入时 ROI 为 null 而非 Infinity**；byMonth 必含 fee/net |
| 25 | TSV 导出 | BOM；字段内制表符被引号包裹；单条不换行 |
| 26 | Markdown 导出 | 四个二级标题；**竖线转义**；LF 换行 |
| 27 | 格式清单 | 四个 id 齐全且有序 |
| 28 | 明细筛选 | 类型+游戏+关键词组合；大小写不敏感；三种排序方向 |
| 29 | 坐标轴刻度 | 千分位缩写、小数位自适应、笔数模式 |
| 30 | **CSS 结构** | 花括号/注释配平、无 `${` 残留 |
| 31 | **CSS 选择器唯一性** | 任一选择器不得重复定义（事故 A 的直接防线） |
| 32 | **CSS 隐藏防护** | 工具条容器类名不得被任何 `display:none` 命中；分析窗面板须用独立类名 |
| 33 | **CSS 样式齐备** | 17 个关键选择器必须存在，防止删规则时静默失效 |
| 34 | **正则捕获组一致性** | `priceStr` 取值下标 ≤ 捕获组数量；4 种前缀行为验证（事故 B 的防线） |

```
node --test steam-market-enhancer/test/test-market-history.js
```

存量回归：`shared/run-tests.js` **44/44 通过**（未改动任何既有函数）。

---

## 七、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ |
| 离线测试 | ✅ 29/29 |
| 存量回归 | ✅ 44/44 |
| 死代码清理 | ✅ `showMhSummaryDialog` / `.sme-mh-pane` / `.sme-mh-dialog-box` 全部移除 |
| 版本 | `@version 1.6.1` / `VERSION = '1.6.1'` |

## 八、人工回归路径

1. 打开市场页 → 点「汇总」→ 弹窗顶部出现 6 个标签
2. 切「趋势」→ 勾选/取消曲线、切金额↔笔数、开累计 → 曲线与图例同步
3. 切「分布」→ 换维度与度量 → 点击某根柱子 → 自动跳到「明细」且带上筛选
4. 切「日历」→ 看到按年分组的热力格，悬停显示当日笔数与金额
5. 切「明细」→ 类型/游戏/搜索组合筛选 → 点表头排序 → 翻页
6. 切「导出」→ 四种格式各点一次预览与下载 → 用 Excel 打开 CSV 与 TSV
7. 在「明细」设好筛选后回「导出」→ 「当前筛选」按钮可用 → 下载的文件名带 `-filtered`
8. 关闭再打开分析窗 → 停留在上次所在的标签
9. 切到别的市场页再回来 → 分析窗已销毁、工具条仍在

## 九、已知限制（延续 v1.6.0）

1. 年份为倒序分页推断值，Steam 接口不提供
2. AppID 尽力匹配，可能为空（影响「市场链接」列）
3. 手续费为费率估算，非 Steam 结算值
4. 全部图表基于**当前索引窗口**，若只抓到部分记录，趋势末端会自然缺失

## v1.6.0 · 市场交易记录汇总与导出

> 基线：v1.5.7
> 产出：新增「市场交易记录汇总与导出」模块 + 离线测试（16 用例）

---

## 一、新功能：交易记录汇总与导出

### 1.1 交互位置

在 `https://steamcommunity.com/market/` 的 Tab 行（`#myMarketTabs`）**上方**插入一个独立容器
`<div class="sme-mh-panel">`，工具条全部渲染在该容器内：

```
┌────────────────────────────────────────────────────────────────┐
│ [📈 交易记录]  [已索引 5266 条 · 2026/10/18 15:12]   [汇总][CSV▾][导出][刷新][停止] │
│ ━━━━━━━━━━━━━━━━━━━━━━━━░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
└────────────────────────────────────────────────────────────────┘
  [我当前的挂单(0)] [我的市场历史记录]                          [出售物品]
```

> **布局约束（v1.6.0 修正）**：首版把工具条以 `float:right` 插进 `#myMarketTabs` 内、
> `.pick_and_sell_button` 之前，试图靠浮动顺序落在"出售物品"左侧。实际渲染中
> **Tab 行宽度不足时右浮动元素会相互挤压覆盖**，"出售物品"按钮被压住。
> 现改为**独立块级容器插在 `#myMarketTabs` 之前**（作为其前一个兄弟节点），
> 完全不参与 Tab 行的 float 布局，零重叠，也不修改 Steam 原有样式。

容器结构：

- `.sme-mh-panel` —— 独立块级容器，`clear:both`，`margin-bottom:10px`
- `.sme-mh-panel-inner` —— flex 行：标题 + 状态文字 + 操作按钮组
- `.sme-mh-actions` —— `margin-left:auto` 右对齐；窄屏时整组换行，不挤压左侧状态
- `.sme-mh-progress` —— 容器底部通栏进度条（不再挤在按钮行里）

按钮：

- **汇总**：打开多维统计弹窗
- **格式下拉**：CSV / JSON，切换即记忆
- **导出**：按当前格式导出**全部已索引记录**（不是本页可见的 10 条）
- **刷新**：清空并重新分页抓取
- **停止**：抓取中途停止，保留已抓到的部分

首次点击「汇总」或「导出」时若无缓存，会弹确认框说明记录条数与预计耗时，用户同意后才开始抓取。

### 1.2 数据源

| 项 | 值 |
| --- | --- |
| 接口 | `GET https://steamcommunity.com/market/myhistory/render/?query=&start={n}&count={m}` |
| 单页上限 | 100（`count` 硬上限，代码按 10–100 夹取） |
| 返回 | `{ success, results_html, total_count, hovers, assets }` |
| 说明 | Steam 只返回渲染好的 HTML 片段，需在本地解析行节点 |

> 注意：交易记录用的是 `/market/myhistory/render/`，**不是** `/market/mylistings/render/`（后者是"我当前的挂单"）。两者 `results_html` 的行结构完全不同，用错会导致解析为空。

### 1.3 行解析

表头列序为 `价格 → 交易日期 → 上架日期 → 对手方 → 名称`，且 `.market_listing_row`
使用 `flex-direction: row-reverse`，因此**两个 `.market_listing_listed_date.can_combine`
在 DOM 顺序上是 `[0]=交易日期`、`[1]=上架日期`**，与截图里的视觉列序相反。解析按 DOM 顺序取值。

抽取字段：`eventId` / `listingId`（来自 `history_row_{eventId}_{listingId}`）、物品名、游戏名、
类型（已售出/已购买/已上架/已取消 → sold/bought/listed/canceled）、价格原文与分价、
交易日期与上架日期原文、待处理标记、对手方、图片 1x 完整地址。

### 1.4 时间戳推断（重要限制）

Steam 历史表格**不返回年份**，只渲染「10 月 18 日」。`mhAssignTimestamps` 利用接口
倒序分页做跨年推断：首条以当前年为基准，其后每逢「月份比上一条更大」即判定跨年回退一年。
日期取当天**正午**构造，避免时区把日期推到前一天；上架日期若晚于交易日期则回退一年。

年份是推断值而非 Steam 原始数据，JSON 导出的 `meta.note` 里已写明这一点。

### 1.5 汇总维度

- 记录总数、统计区间
- 卖出笔数 / 卖出总额 / **估算手续费** / 卖出净收入
- 买入笔数 / 买入总额
- 上架中 / 已取消笔数
- 净收益 = 卖出净收入 − 买入总额
- 三张榜单：**按物品**（可配置条数，默认 20）/ **按游戏** / **按月份**

手续费复用既有 `priceBeforeFees` → `calcReceivedAmount` 迭代反推（Steam 5% + 发行商 10%，
含最低手续费与 2025-12 的 `Math.round` 货币规则），按**当前钱包费率**估算，非 Steam 结算值。

### 1.6 导出格式

**CSV**（`text/csv`，前置 UTF-8 BOM 供 Excel 直接双击打开）

18 列：序号 / 事件ID / 挂单ID / 物品名称 / 游戏 / AppID / 类型 / 状态 / 价格原文 / 价格 /
币种 / 交易日期原文 / 交易时间 / 上架日期原文 / 上架时间 / 对手方 / 市场链接 / 图片链接。
表格末尾追加汇总区块（记录总数、卖出笔数、卖出总额、估算手续费、卖出净收入、买入笔数、
买入总额、净收益），便于在表格软件里直接对数。

**JSON**（`application/json`，`JSON.stringify(..., null, 2)`）

```
{ meta, summary, byItem[], byGame[], byMonth[], transactions[] }
```

`meta` 含生成器版本、生成时间、数据源、SteamID、币种、记录数、Steam 报告总数、
是否被截断（`truncated`）、索引时间与年份推断说明。

### 1.7 AppID 尽力推断

历史表格行本身不带 appid。从响应的 `assets`（按 `appid → contextid → assetid` 组织）
建立 `market_hash_name`/`name` → appid 的查找表，原始名与归一化名（去 `™®©`、压缩空白、
小写）各存一份再匹配。**查不到就留空，不影响导出**——因此 `AppID` / `市场链接` 两列
允许为空。查找表跨页累积，避免单页物品种类不足导致漏配。

### 1.8 抓取健壮性

| 关注点 | 处理 |
| --- | --- |
| 限流 | 429/5xx/网络错误/超时自动重试 3 次，退避 30–45s（`RETRY_BACKOFF_MIN/MAX`） |
| 状态复位 | `finally` 中必置 `fetching=false`，失败后按钮不会永久禁用 |
| 中途停止 | 停止后保留已抓部分并落盘，状态栏明示"已停止（保留已抓取部分）" |
| 增量落盘 | 每 5 页写一次缓存，崩溃/关页不丢已抓数据 |
| 缓存 | `mh_rows_v1_{steamid}`，TTL 12h，走既有 `cache`（LRU + 4MB 上限 + 配额告警） |
| 跨页导航 | `cleanupMarketHistoryPanel` 只摘 DOM，**保留** `mhState.rows`，切回页面免重抓 |
| 估算耗时 | 确认框按 `总条数/页大小 × 间隔` 预估秒数 |

### 1.9 新增设置项

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| 汇总与导出工具条 | 开 | 总开关 |
| 默认导出格式 | CSV | 与工具条下拉双向同步 |
| 抓取请求间隔 | 700ms | 下限 200ms，过小易触发限流 |
| 汇总榜单条目数 | 20 | 5–100 |

「清除缓存」同时复位交易记录索引的内存态。

---

## 二、测试

新增 `test/test-market-history.js`，**零外部依赖**（与 `shared/run-tests.js` 同一风格，
不引入 jsdom）：从 userscript 中**切出真实模块源码**在 `vm` 沙箱内执行，用手写的微型
HTML 解析器 + 选择器引擎喂真实标记。

**16/16 通过**：

| # | 用例 |
| --- | --- |
| 1 | 从**真实 Steam 页面存档**解析历史记录（名称/游戏/类型/价格/事件ID/图片/待处理/买入） |
| 2 | 价格解析覆盖 ₹ / $ / 空格千分位 / 印度 lakh 分组 |
| 3 | 动作识别（中英） |
| 4 | 日期解析与**跨年推断**、倒序单调性、分批游标 ≡ 一次性 |
| 5 | 时间戳与月份键格式化 |
| 6 | 汇总笔数/金额/**手续费精确值**（₹156.02 → 到手 ₹135.68）与分组排序 |
| 7 | 空输入不崩溃 |
| 8 | CSV 转义、BOM、汇总尾块 |
| 9 | JSON 结构完整且可 `JSON.parse` |
| 10 | AppID 尽力推断：命中 / 归一化命中 / 留空 |
| 11 | 分页：`start` 递增、末页不足一页即停、`totalCount` 保留原值、落盘 |
| 12 | 请求失败不吞异常且 `fetching` 复位 |
| 13 | 中途停止保留已抓部分 |
| 14 | 分页参数夹取（≤100 / ≥200ms）与耗时预估 |
| 15 | CSV 单元格转义边界（逗号/引号/换行/空/0） |
| 16 | 畸形与噪声输入不抛异常 |

```
node --test steam-market-enhancer/test/test-market-history.js
```

---

## 三、验证结果

| 检查项 | 结果 |
| --- | --- |
| `node --check steam-market-enhancer.user.js` | ✅ 通过 |
| `node --check test/test-market-history.js` | ✅ 通过 |
| 离线测试 16 用例 | ✅ 16/16 |
| `node --test shared/run-tests.js`（存量回归） | ✅ 无影响（模块仅新增，未改动既有函数） |
| 版本号 | `@version 1.6.0` / `VERSION = '1.6.0'` 同步 |
| 挂载点 | `initBrowsePage` → `initMarketHistoryPanel()`；`handleURLChange` → `cleanupMarketHistoryPanel()` |

## 四、人工回归路径

1. 打开 `https://steamcommunity.com/market/` → Tab 行**上方**出现独立容器，**不与"出售物品"重叠**
2. 点「汇总」→ 确认框显示条数与预估 → 同意 → 进度条推进 → 弹窗出统计卡与三张榜单
3. 下拉切 JSON → 点「导出」→ 浏览器下载 `steam-market-history-*.json`
4. 切回 CSV → 导出 → Excel 打开中文不乱码，末尾有汇总块
5. 点「刷新」→ 重新抓取；抓取中点「停止」→ 状态栏提示保留部分
6. 切到其他市场页再切回 → 容器在，状态仍显示已索引条数（未重复抓取）
7. 缩窄窗口到 1200px 以下 → 按钮组整体换行，状态文字不被挤压，"出售物品"始终可点
8. 设置里改「抓取请求间隔」→ 下次抓取生效
9. 设置里「清除缓存」→ 状态回到"尚未索引交易记录"

## 五、已知限制

1. **年份是推断值**（见 1.4），Steam 接口本身不提供
2. **AppID 可能为空**（见 1.7），Steam 历史行不带该字段
3. **抓取耗时随记录数线性增长**：5,266 条 ≈ 53 页 × 0.7s ≈ 37s（不含退避）
4. **缓存体积**：5,000+ 条约 1.3MB，占既有 4MB LRU 上限的约三分之一

## v1.5.1 · 合并 + P1 全量 + P2 全量

> 基线：主分支功能版 v1.5.0（含"市场物品页显示更多价格"SMM 功能，9263 行）
> 合并：`2026-10-15-20-51-07/Steam 社区市场增强-1.5.0.user.js`（P0 正确性修正版，9185 行）
> 产出：9862 行 · 定位：合并 P0 修复 + P1-C/P1-A/P1-B 全量完成 + P2-A/B/C 全量完成

---

## 〇.8、第四轮迭代（P2-A 交互重构 + P2-B 性能优化 + P2-C 可访问性）

### P2-B：库存页价格标签提速（"2000 件 33 分钟"问题）

1. **按需标注（IntersectionObserver）**：价格请求只对进入视口（含前方 400px 预取）的物品发起。大库存不再一次性把全部物品排进 1s/件的串行队列——用户实际能看到的物品通常只有一两屏，网络请求量下降一个数量级；快速出售/多件出售面板仍直接请求（不经观察器）
2. **持久缓存（24h，按币种隔离）**：`sme_inv_prices_v1`，成功价格（cents>0，与内存缓存策略一致）2s 防抖落盘，重复访问库存页对已查询物品零请求
3. **全页扫描优化**：参考价格注入的 `findPriceLeafSpans` 由 `querySelectorAll('span')` 全量物化（市场页 ~10⁴ 节点）改为 **TreeWalker 流式遍历**，SME 容器排除由逐级 parentElement 遍历改为单次 `closest()`；注入统一走 **requestIdleCallback 空闲调度**（不可见时跳过）
4. **SSR 快照缓存**：`documentElement.innerHTML` 全量序列化（主线程数百 ms）按页面生命周期缓存一次，sessionid/contextid 提取共用

### P2-A：交互重构

1. **Tab 缓存**：4 个常驻 pane（复用既有 `.sme-tab-pane` 样式），首次渲染后仅 display 切换——消除每次切 Tab 的整块清空重绘与重复请求。数据新鲜度：面板重建时清空缓存；下架/重上架完成后 `invalidateTabPane('summary')` 失效重建
2. **价格检测原地更新**：检测完成后仅替换独立表格容器（`#sme-summary-table-wrap`），信息条原地改写——消除 `container.innerHTML=''` 整块重建闪烁；重新上架区域挂到 summary pane 内随 Tab 显隐
3. **原生 confirm 清零**：批量下架全部/选中下架/清空卡牌缓存 3 处 `confirm()` 全部替换为 `showConfirmDialog`（含 async 改造）；顺带移除无调用方的死代码 `invConfirm`
4. **错误文案映射**：新增 `friendlyError()`（SME 错误码 → 中文文案），6 处用户可见 toast 的 `err.message` 英文直出替换
5. **空态复用**：汇总页手写空态改为 `makeEmpty()`

### P2-C：可访问性

1. **对话框**：`showConfirmDialog` 补 `role="dialog"` + `aria-modal="true"` + ESC 关闭 + Tab 焦点陷阱 + 关闭后焦点还原 + 默认聚焦确认键；`showPriceDialog` 补 role/aria-modal/ESC
2. **Tab 组语义**：标签栏 `role="tablist"`、按钮 `role="tab"` + `aria-selected`（switchTab 维护）、pane `role="tabpanel"`
3. **控件可访问名称**：`makeRow` 为行内 input/select 自动补 `aria-label`（取行名）
4. **对比度**：`.sme-booster-cell-prompt` 从 `--sme-blue-a40`（2.6:1）提升到 `a70`（≥4.5:1，WCAG AA）

### P2-D：设置 Tab 切走不消失修复

**症状**：点击设置 Tab 后再切到其他 Tab（汇总/价格历史/订单深度），设置页内容仍残留显示

**根因**：`renderSettings(container)` 给 pane 同时挂了 `.sme-tab-pane` 和 `.sme-settings-grid`。两条 CSS 规则：
```css
.sme-tab-pane            { display: none }                  /* 特异性 0,1,0 */
.sme-tab-pane.active     { display: block }                 /* 0,2,0 */
.sme-settings-grid       { display: flex; flex-direction: column; gap: 12px }  /* 0,1,0 行 924 */
```
pane 失活后只剩 `.sme-tab-pane`（行 234）与 `.sme-settings-grid`（行 924）同优先级竞争，**行号在后的 `.sme-settings-grid` 因源码顺序覆盖 `display:none` → 设置 pane 仍以 flex 显示**

**修复**：布局容器下沉为内层 wrapper——`renderSettings` 内 `const layout = h('div', { class: 'sme-settings-grid' })`，所有 `createGroup` 改挂到 layout，函数末尾 `container.appendChild(layout)`。pane 自身只剩 `.sme-tab-pane`，显隐规则正常生效；layout 继承 flex 列布局负责设置项排版

**验证**：CSS 级联模拟（相同特异性后写覆盖）+ 手工回归（设置 → 汇总 / 设置 → 价格历史 / 设置 → 订单深度，切换后设置区不再残留；重进设置仍正常渲染）

### P2-E：市场顺序"共 1 件在售"误报修复

**症状**：部分物品详情页看不到任何在售挂单，但"我的市场顺序"面板仍显示"共 1 件在售"

**根因**：Steam 的 `market_item_search` 查询（SSR + API）偶尔会返回 `total_count=1` 但 `listings=[]` 的不一致数据（残留计数 / 自己的挂单刚被自己下架后 Steam 尚未清理等）。原逻辑把 `result.total` 直接写入 `mrState.total` 并渲染：
```javascript
mrState.total = result.total;        // result.total=1
mrState.phase = 'none';              // 没找到自己的挂单
// 渲染：共 1 件在售
```
结果用户看到页面上 0 件在售、面板说 1 件，体感是误报

**修复**：`mrRunCycle` 初始周期收尾时（line 8147-8150），如果 `result.mine.length === 0` 且 `result.scanned === 0`（本轮真实扫到的挂单数），把 `mrState.total` 校正为 0——以本轮实际看到的为准，Steam 数据残留不再透出到面板
```javascript
if (result.mine.length === 0) {
    if (result.scanned === 0 && mrState.total > 0) mrState.total = 0;  // P2-E
    mrState.phase = 'none';
    mrState.changeNote = '';
}
```

**保留的正确性**：
- 物品真有人（非自己）挂 1 单：`scanned=1` → total 仍为 1，"共 1 件在售"如实显示
- 物品完全无挂单：`scanned=0` 且 total 被校正为 0，"共 0 件在售"不再误导
- 探测阶段的 'none' 跳转（用户原本有挂单全部售出）暂不动：那种情况下 probe.total 反映的是用户挂单售出瞬间的市场总数，与 0 listings 的场景不同

**验证**：`node --check` 通过；人工回归路径（开一个无挂单物品详情页）应显示"共 0 件在售"；开一个真有 1 件他人挂单的物品详情页应仍显示"共 1 件在售"

### P2-F：市场顺序面板在 total=0 时整体隐藏

**症状**：物品详情页扫描确认 0 件在售 + 没有用户挂单时，面板仍显示"未在此物品发现您的上架物品 / 共 0 件在售"两条无意义提示，污染侧边栏

**修复**：`mrRenderPanel` 的 `phase === 'none'` 分支判断 `mrState.total === 0` 时直接 `panelEl.style.display = 'none'` 隐藏整个面板，并在 `none` 分支外加 `panelEl.style.display = ''` 兜底——其他 phase（init/scanning/error/ok）以及 `none` 但 total>0 时正常显示。total 后续从 0 变 >0（新挂单）扫描完成会自动恢复显示，无需手动清理

**保留的正确性**：
- 物品无在售、用户无挂单：面板隐藏（最常见且最无价值）
- 物品有人挂单但不是我的：面板显示"未在此物品 / 共 N 件在售"（N≥1，提示信息有价值）
- 用户有挂单：面板正常显示排名信息
- error 状态：面板仍显示错误 + 倒计时，便于排查

### P2-G：商品搜索主页添加参考货币换算

**场景**：`https://steamcommunity.com/market/search?appid=<gameid>`（如 Dota2 / CS2 / TF2 等游戏的市场搜索页），结果卡内价格形如 `起价: ₹9.00`（label + price 一体的 span/div），旧版纯价格 leaf span 扫描（`findPriceLeafSpans`）无法命中

**修复**：新增 `findSearchPageStartingPrices()`，与 `findPriceLeafSpans` 同样的 TreeWalker 流式遍历，但匹配规则改为正则：
```javascript
/^(起价\s*[:：]\s*|Starting at\s*[:：]\s*|Start price\s*[:：]\s*)(.+)$/i
```
- 匹配后 `priceStr = m[2].trim()` 取出价格部分
- `detectCurrencyFromText(priceStr)` 识别货币（与详情页逻辑一致，自动处理欧式逗号/千分位/零小数位货币）
- 推入 `priceItems` 复用主流程：`parsePriceToCents` + 汇率换算 + `formatReferencePrice` + 到手价括号（`showNet = true`，搜索页非订单深度区默认显示到手价）

**兼容性**：
- 注入方式仍是 `el.appendChild(refEl)`，新加 child 后 `childElementCount=1`，下次扫描被 TreeWalker 过滤
- 复用 `data-sme-ref-injected` 标记，与详情页 / 库存页共用同一去重机制
- 中文/英文起价标签 + 全/半角冒号都覆盖
- 搜索页面的"我的市场顺序"面板（侧边栏内）通过 `#sme-mr-panel` 排除；统计卡 `.sme-stats-grid` / `.sme-spread-box` 同样排除，无误伤

### 兼容性说明

- Tab 缓存仅改变渲染时机，渲染函数内部逻辑零改动；`getElementById('sme-content')` 相关路径均有 pane 兜底
- 价格标签按需化后，屏幕外物品的标签在滚动到时才填充（原为排队等待几十分钟）；这是行为改善而非回归
- 汇率/参考价格注入的四个触发点全部改走空闲调度，DOM 写入时机略有延后（≤2s），用户无感知

---

## 〇、第二轮迭代（P1-C 收尾 + P1-A）

### P1-C 收尾

1. **语义色 alpha 家族全部 token 化**：绿/红/琥珀/紫/玫瑰 5 个家族共 **73 处**内联 rgba → `--sme-{green|red|amber|purple|danger}-aXX`（令牌按实际出现组合自动生成），加玫瑰红专用 `--sme-danger` / `--sme-danger-soft` / `--sme-danger-grad` / `--sme-danger-border`。`:root` 之外内联 rgba 清零
2. **按钮去重**：
   - 实心危险渐变按钮（`.sme-delist-btn` / `.sme-dialog-ok`）共享一条规则（同款 `#c44→#a33` 渐变）
   - 玫瑰红次要危险按钮（`.sme-delist-all-btn` / `.sme-danger-btn`）共享一条规则
3. 按钮体系补充说明：新增的 `.sme-btn` 规范体系在第一轮已落地（`--sm/--ghost/--danger/--success/--warning`）

### P1-A 请求层统一（完成）

新增统一请求层（`smeRequest` / `SmeRequestError` / `SME_ERR`），统一负责：

- credentials（默认 `include`）/ 超时（AbortController，默认 15s）/ 外部 signal 透传
- 错误码分类：`RateLimited`(429) / `BadRequest`(400) / `AuthError`(401/403) / `ServerError`(5xx) / `Timeout` / `NetworkError`
- `expect: 'json'|'text'|'none'` 与 `onNonOk: 'throw'|'null'` 两种旧语义兼容模式
- 错误消息保持与旧实现一致（`'RateLimited'` / `'BadRequest'` / `'HTTP xxx'`），`withMarketRetry` 重试判定零改动

**17 处网络出口全部迁移**，全文件裸 `fetch` 收敛为**仅统一层内部 1 处**：

| 类别 | 出口 |
| --- | --- |
| GET JSON | doFetch（薄包装）、价格历史、订单簿直方图、库存 JSON（assetid 重获取） |
| GET text | 我的挂单 item_nameid、库存页 item_nameid、MR 分页（保留外部 signal + 429 冷却）、补充包 3 项 item_nameid、sessionid 远程兜底 |
| POST | 上架 sellitem、批量下架 removelisting、重上架前下架、挂单下架、转宝石、制作补充包 |
| 跨域 | 汇率镜像下载（`credentials: 'omit'`，避免带 cookie 触发 CORS 严格模式） |

**兼容性处理**：MR 循环的中止判定从 `e.name === 'AbortError'` 扩展为 `|| e.code === SME_ERR.TIMEOUT`（请求层将中止/超时统一为 Timeout 码）。`gmFetchJson`（GM_xmlhttpRequest 跨域）保留原实现。

---

## 〇.5、第三轮迭代（P1-A 深化 + P1-B 完成）

### P1-A 深化：4 套限流器收敛为统一调度器

新增 `SmeRateChannel` 统一调度器 + 全局跨通道记账窗口（62s 内所有通道合计 ≤100 次带凭据请求，≈1.6 req/s 的安全网，正常单通道使用不触达）：

| 旧限流器 | 迁移后 | 兼容性保证 |
| --- | --- | --- |
| `invQueue`（600ms 完成后节流 FIFO） | `smeChInv`（gapAfter=600ms） | 结果 Promise 不被节流延迟，等待只作用于后续任务（与旧语义逐点一致） |
| `invPriceQueueTail`（串行尾指针） | `smeChInvPrice`（纯串行 + 全局记账） | 节奏策略保留在任务体内（1s 首延 + 429 重试退避），零改动 |
| `mrAcquireSlot`（1.1s 间隔 + 18 次/62s 窗口 + 429 冷却） | `smeChMr`（gapBefore + window/max）+ 外层保留冷却循环 | 策略常量不变；作废时返回 false 语义不变；429 时 `smeChMr.reset()` |
| 批量操作裸 sleep（300/800/1500ms） | 暂保留（用户触发型操作，保守间隔） | 留待 P2-A 一并处理 |

调度器经 Node 行为测试 **13/13 通过**：FIFO 顺序、结果不被延迟、gapAfter/gapBefore/窗口饱和节流、取消语义（任务已作废）、错误隔离（tail 链不毒化）、reset 立即放行。

### P1-B：缓存层重构（完成）

1. **LRU + 4MB 容量上限**：`cache` 模块新增内存尺寸索引（惰性扫描 localStorage 纳入历史条目），写入超 4MB 时按 LRU 淘汰最旧条目——替代此前"逼近 5MB 配额 → QuotaExceededError → 告警/粗暴全清"的模式；get 命中触碰移到尾部
2. **in-flight 去重**：新增 `cache.inflight(key, factory)`；`fetchPriceHistory` / `fetchOrderHistogram` 网络段已包装——TTL 到期瞬间同物品并发调用共享同一 Promise，消除多入口同时穿透
3. **settings.get 内存缓存**：`_mem` Map 驻留，首次读取后不再逐次跨脚本边界同步读 GM 存储（`ownedBadges` 在 MutationObserver 回调高频调用）；`set` 时同步更新缓存

---

## 一、合并说明（第一轮）

此前存在两个分叉的 v1.5.0：

| 分支 | 内容 | 问题 |
| --- | --- | --- |
| 主 `steam-market-enhancer.user.js` | SMM 新功能（新版 React 物品页订单表格显示更多价格，React DevTools Hook 注入） | **缺失全部 P0 正确性修复**，且重新引入了 `@connect *` |
| 文件夹 1.5.0 | P0-1～P0-11 全量修复（见 CHANGELOG-1.5.0.md） | 无 SMM 功能 |

v1.5.1 以 P0 修复版为基底，完整移植 SMM 模块（设置项/设置 UI/模块本体/SPA 补注入/document-start 同步注入），并保留 P0-8 的安全收紧（**不恢复 `@connect *`**——SMM 为纯前端 Hook 注入，不产生跨域请求）。

### 合并后标记校验

| 标记 | 数量 | 说明 |
| --- | --- | --- |
| `MR_CACHE_TTL` / `_fetchExchangeTable` / `retryCooldown` | 各 2 | P0-2/3/4 ✓ |
| `_toastStack` / `.sme-info` toast 变体 | 9 / ✓ | P0-6/7 ✓ |
| `_handleCacheQuota` / `sme_xhr_restore` | 3 / 4 | P0-10/11 ✓ |
| `MAX_ATTEMPTS`（waitForReturnedAsset 退避封顶） | 2 | P0-9 ✓ |
| `@connect` 声明 | 3（无通配） | P0-8 ✓ |
| `installShowMoreHook` / `showMorePrices` | 4 / 11 | SMM 移植 ✓ |

`@run-at` 采用 `document-start`（SMM 硬性要求，见元数据内注释）。

---

## 二、P1-C UI token 化（按路线图启动优化开发）

### 1. 设计令牌体系（`:root` 扩充，方法论参考 `steam-industrial-theme.css`）

- **蓝色透明度梯度**：全文件 20 余种内联 `rgba(102,192,244,X)` 写法 → `--sme-blue-a0` ～ `--sme-blue-a95` 共 19 档语义 token，**86 处内联 rgba 清零**
- **语义色柔和底**：`--sme-blue/green/red/amber-soft`（按钮/徽章背景）
- **文字层级**：新增 `--sme-text-muted`（三级暗灰）
- **轨道色**：`--sme-track`（进度条底）
- **圆角**：11 种 → **3 档 + 胶囊**（`--sme-radius-xs/sm/[md]` + `--sme-radius-pill`），64 处收敛
- **间距**：17 种 → **5 档**（`--sme-space-1..5`，新代码使用，存量渐进迁移）
- **z-index**：3 套体系 → 3 个层级 token（`--sme-z-panel:500 / --sme-z-overlay:9000 / --sme-z-top:99999`）

### 2. 硬编码色清零

- `#66c0f4` ×15、`#8f98a0` ×11、`#e24a4a`/`#4caf50`/`#f59e0b`/`#8b5cf6` → 全部替换为对应 `var(--sme-*)`，共 **34 处**
- **合理豁免**（var() 不生效的上下文）：console.log 样式串、SVG 图表 stroke/fill 属性色、`var(--color-text-body-subtitle, #8f98a0)` 回退值、令牌定义本身

### 3. 进度条统一：4 套 → 1 套

`.sme-progress-bar` / `.sme-inv-progress-bar` / `.sme-ml-progress-bar` / `.sme-booster-progress-bar` 四套逐字重复的填充实现收敛为**单一基类选择器组**（同一条渐变 `blue→green` + 同一过渡曲线）；轨道仅保留各自的高度/边距差异，底色统一 `--sme-track`。JS 调用点零改动。

### 4. 规范按钮体系 `.sme-btn`

新增规范基类 + 修饰类（新代码一律使用，存量 22 个按钮类保持兼容运行、按模块渐进迁移）：

```
.sme-btn            默认（蓝色主操作）
.sme-btn--sm        小尺寸
.sme-btn--ghost     次要操作
.sme-btn--danger    危险操作
.sme-btn--success   确认操作
.sme-btn--warning   警示操作
```

### 5. 其他

- 换行符统一为 LF（1.5.0 changelog 声称 LF 但文件实际为 CRLF，本次落实）

---

## 三、验证结果

| 检查项 | 结果 |
| --- | --- |
| Node 语法校验 `node --check` | ✅ 通过 |
| P0 修复标记（11 项） | ✅ 全部在位 |
| SMM 功能标记 | ✅ 完整移植 |
| 内联 rgba（:root 外） | 全部清零（蓝 86 + 语义色家族 73 + 玫瑰红） |
| 硬编码语义 hex | 34 处清零（4 处合理豁免） |
| 圆角值种类 | 11 → 3 档 + pill |
| 进度条实现 | 4 → 1 |
| 裸 fetch 出口 | 20 → **1**（仅统一层内部） |
| smeRequest 迁移点 | 17 处（11 GET + 6 POST） |

---

## 四、后续路线（对应 roadmap）

| 项 | 归属 |
| --- | --- |
| 存量 22 个按钮类 JS 调用点迁移至 `.sme-btn` | P1-C 尾款 |
| 间距 17 种 → 5 档的存量替换 | P1-C 尾款 |
| 批量操作裸 sleep 纳入调度器治理 | P2-A |
| Tab 缓存（切 Tab 必重新请求）+ 价格检测原地更新防闪烁 | P2-A（v1.6.0） |
| 库存页价格标签提速（2000 件 33 分钟问题：并发池 + 持久缓存） | P2-B（v1.6.0） |
| 对话框 ARIA + 焦点陷阱 + ESC 关闭 | P2-C |
| SSR 快照缓存 / 解析轮询 MutationObserver 化 | P2-B |

---

## 升级说明

1. 替换 Tampermonkey 中的旧脚本（从 1.4.x/1.5.0 任一分支升级均可）
2. 若从主分支的 v1.5.0（含 SMM）升级：本次已收敛 `@connect`，若某功能报跨域错误属预期收紧，反馈后补精确域名声明
