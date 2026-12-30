# Steam 社区市场增强

![Steam 社区市场增强首图](assets/readme-hero.png)

> **Steam Community Market Enhancer** —— Steam 社区市场的一站式交易助手
>
> 挂单改价，先看清真实到手价。
>
> 对应脚本：`steam-market-enhancer.user.js`（当前版本 `3.10.4`）
> 更新日期：2026-12-29 ｜ 版本总览：[UPDATE.md](UPDATE.md) ｜ 完整变更记录：[CHANGELOG.md](CHANGELOG.md)

本仓库是「Steam 社区市场增强」用户脚本的**独立开源版本**：脚本本体是一个自包含的
`steam-market-enhancer.user.js`，配套共享计算库、离线测试与静态守卫，MIT 协议。

## 简介

Steam 社区市场增强脚本，在市场详情页、浏览页、库存页和交易报价页注入增强功能面板。

参考 [Steam Market Listings Group](https://greasyfork.org/scripts/590179) 的上架汇总与批量下架功能，深度集成 [Steam Economy Enhancer](https://github.com/Sneer-Cat/Steam-Economy-Enhancer) 的核心能力，结合 玻璃态 UI 设计语言，实现以下特性：

- **上架汇总**：按上架日期和价格分组聚合卖单，买家/卖家总价分离，统计卡片一目了然
- **超价/低价检测**：自动获取订单簿+价格历史，按定价算法标注每个价格的状态（红/黄/绿）和建议价
- **一键重新上架**：超价物品自动下架后以建议价格重新上架，三步流程+进度反馈
- **四种定价算法**：最高价优先 / 最低卖单 / 最高买单 / 历史均价，支持价格偏移和范围限制
- **智能异常低价过滤**：最低价挂单数量极少时使用第二低价，避免异常价干扰
- **批量下架**：按价格+数量精准下架，或一键全部下架，进度条实时反馈
- **价格历史趋势**：SVG 折线图 + 渐变面积，支持 7天/30天/90天/全部 时间范围切换
- **订单深度可视化**：买卖盘挂单深度条形图，价差一览
- **已拥有物品标识**：市场浏览页和详情页自动检测库存，名称前显示 `×N` 数量徽章，会话级缓存+请求队列限流
- **我的挂单排序搜索批量操作**：市场挂单页支持表头排序、实时搜索、批量选择（全选/5/25/超价）和批量下架/重新上架
- **库存页价格标签**：库存物品上显示市场参考价，串行限流+缓存去重
- **快速出售**：选中库存物品时显示快速出售面板（最高买单/最低卖单/自定义价格），一键上架
- **库存批量操作**：出售所有物品 / 出售重复物品 / 出售所有卡牌 / 选中转宝石，进度条反馈
- **交易报价价值摘要**：双方物品清单+总价值+差额对比，实时更新
- **物品类型差异化定价**：普通卡牌/闪箔卡牌/杂项物品独立价格范围
- **货币特定取整**：2025年12月Steam变更，11种货币使用 Math.round 计算手续费
- **手续费计算**：Steam 5% + 发行商手续费的精确双向计算（迭代逼近法）
- **设置面板**：基础设置 + 价格检测 + 物品类型定价 + 库存页 + 市场挂单页 + 交易报价 + 数据管理

## 脚本综述

**Steam 社区市场增强**是一款专为 Steam 社区市场设计的全功能增强工具，旨在为玩家提供智能化的市场交易体验。该脚本通过深度集成 Steam 市场 API 和页面数据，实现了从物品上架、价格分析、批量操作到库存管理的全流程自动化，帮助玩家最大化交易收益并提升操作效率。

### 核心价值

1. **智能价格分析**：自动检测超价/低价物品，提供四种定价算法和智能异常低价过滤，确保您的商品定价合理
2. **批量操作自动化**：支持批量下架、批量重新上架、批量出售等操作，大幅减少重复劳动
3. **数据可视化**：价格历史趋势图、订单深度可视化、上架汇总统计等，让市场数据一目了然
4. **库存管理增强**：已拥有物品标识、快速出售面板、库存价格标签等功能，提升库存管理效率
5. **交易报价辅助**：双方物品价值摘要、差额对比，帮助您做出明智的交易决策

### 技术特性

- **玻璃态 UI 设计**：采用 Steam 风格的现代界面设计，视觉体验舒适
- **智能缓存系统**：多级缓存策略，减少网络请求，提升响应速度
- **限流保护**：内置请求队列和退避机制，避免触发 Steam 限流
- **多页面支持**：市场详情页、浏览页、库存页、交易报价页、补充包制作器全面覆盖
- **货币智能处理**：支持 2025 年 12 月 Steam 货币取整规则变更
- **安全可靠**：XSS 防护、输入验证、错误边界处理

### 适用场景

- **市场交易者**：需要频繁上架、下架、调整价格的玩家
- **收藏家**：拥有大量物品需要高效管理的玩家
- **投资者**：关注价格趋势、订单深度的玩家
- **批量操作需求**：需要一次性处理大量物品的玩家

### 主要功能模块

| 模块 | 功能 | 价值 |
|------|------|------|
| **上架汇总** | 按日期和价格分组聚合卖单 | 一目了然的挂单状态 |
| **超价/低价检测** | 自动获取订单簿+价格历史 | 避免定价过高或过低 |
| **一键重新上架** | 超价物品自动下架后以自定义/建议价重新上架 | assetid重获取+多级会话ID回退+自定义改价 |
| **批量下架** | 按价格+数量精准下架 | 高效清理挂单 |
| **价格历史趋势** | SVG 折线图+渐变面积 | 分析价格走势 |
| **订单深度可视化** | 买卖盘挂单深度条形图 | 了解市场供需 |
| **已拥有物品标识** | 市场浏览页和详情页自动检测库存 | 避免重复购买 |
| **我的挂单排序搜索** | 表头排序+实时搜索 | 快速找到目标物品 |
| **库存页价格标签** | 物品上显示市场参考价 | 快速了解物品价值 |
| **快速出售** | 选中物品时显示快速出售面板 | 一键上架 |
| **库存批量操作** | 出售所有/重复/卡牌物品 | 批量处理库存 |
| **交易报价价值摘要** | 双方物品清单+总价值+差额对比 | 交易决策辅助 |
| **补充包制作器** | 利润计算/批量做包/卡牌均价查询/游戏队列管理 | 最大化拆包利润 |
| **价格提醒** | 记录当前价，跌破阈值时通知（站内+浏览器） | 只读，不下单 |
| **求购单摘要** | 求购总量/档数 + 压到求购价即可即时成交 | 看清买盘需求 |
| **同款各变体最低价** | 每个磨损变体的最低卖价一览 | 免去逐个切变体 |
| **全库存浮盈浮亏** | FIFO 成本基准 · 未实现/已实现/净收益 · 逐物品明细 | 看清楚自己到底赚没赚 |
| **交易冷却可视化** | 7 天不可再挂 / Trade Protection · 解锁倒计时 · 物品角标 | 批量出售前先看能不能卖 |

### 技术实现亮点

1. **SSR 数据深度解析**：直接从页面 SSR 数据提取订单簿，零网络请求
2. **智能降级策略**：多级数据获取回退，确保功能在各种情况下可用
3. **货币特定取整**：支持 11 种货币的 Math.round 计算规则
4. **物品类型差异化定价**：普通卡牌/闪箔卡牌/杂项物品独立价格范围
5. **会话级缓存**：浏览器重启后自动清除过期缓存，同会话刷新恢复缓存
6. **多级会话ID回退**：6级sessionid获取链（g_sessionID→meta→cookie→SSR扫描→源码正则→远端拉取），兼容新版Steam SSR页面
7. **assetid重获取**：下架回库后按classid轮询库存API定位可用资产，修正assetid可能变化的兼容问题

### 测试与守卫

```bash
npm test        # 一条命令跑全部：语法检查 + 全部 node:test 用例 + 全部静态守卫
npm run guards  # 只跑静态守卫
```

| 文件 | 作用 |
|---|---|
| `test/test-ssr-pure-layer.js` | v2.0.0 纯计算层契约测试（SSR 解析 / 货币映射 / 提醒 / 盈亏 / 冷却） |
| `test/test-real-page-smoke.js` | **真实页面冒烟**：用 2026-11-01 实抓的市场页 SSR 跑端到端链路 |
| `test/fixtures/steam-market-item-ssr.html` | 真实夹具（保留「三变体并存」那个真实场景） |
| `test/verify-static-guards.js` | 静态守卫：把 4 个静默故障的形态钉死，防止复发 |

### 用户收益

- **节省时间**：批量操作减少重复劳动，效率提升 10 倍以上
- **增加收益**：智能定价避免低价出售，超价检测防止定价过高
- **降低风险**：限流保护避免账号受限，错误处理确保功能稳定
- **提升体验**：现代 UI 设计，操作直观，反馈及时

---

v1.4.0 新增补充包制作器页面（`/tradingcards/boostercreator/`）适配，参考过时脚本 `steam补充包制作增强-old.js`（v4.02 by 逍遥千寻）和页面源码 `Steam 社区 __ 补充包制作器.html`，将补充包制作功能集成到市场增强脚本中。文件从 5133 行增至 6160 行（+1027 行）。**分析过时脚本**：旧脚本（v4.02）使用 `@include *://steamcommunity.com/*` 宽泛匹配，通过 `pageLocation` 变量区分 5 种页面类型（默认/补充包/app详情/软锁/市场搜索），核心功能包括：游戏数据从 `CBoosterCreatorPage.sm_rgBoosterData` 获取（`{appid, name, series, price}` 数组）、游戏分类管理（队列/收藏/黑名单，存 `localStorage`）、一袋宝珠市场价格获取（`itemordershistogram` API）、卡牌均价查询（`market/search/render` + 逐卡牌页获取 `item_nameid` + `itemordershistogram`）、补充包制作（POST `ajaxcreatebooster/`）、批量制作队列、利润计算（宝珠成本 vs 卡牌均价×3×0.87）、数据导出/导入。旧脚本使用同步 `sessionId = cookie.split('sessionid=')[1].split(';')[0]` 获取会话ID（脆弱），使用 `$J.ajax` 原生 jQuery（依赖页面 jQuery），UI 使用内联样式（无统一设计语言）。**改进内容**：① **页面匹配**——新增 `@match https://steamcommunity.com/tradingcards/boostercreator*`；`detectPageType()` 新增 `'booster'` 类型检测；`isOnMarket()` 和 `init()`/`handleURLChange()` 新增 booster 页面路由。② **游戏数据获取**——`initBoosterPage()` 等待 `.booster_creator_area` DOM 加载后，从 `unsafeWindow.CBoosterCreatorPage.sm_rgBoosterData` 读取游戏列表；获取 `.goovalue` 显示的用户宝石余额。③ **游戏列表表格**——`renderBoosterPanel()` 构建玻璃态设计的数据表格，列包括：操作按钮（Q/★/×）、游戏名称、状态（可制作/冷却中/已完成）、宝石成本、卡牌均价（含补充包买单价格）、利润（绿正红负）、市场链接（补充包/卡牌搜索）；表头可点击排序（名称/状态/宝石成本/卡牌均价/利润）；支持分页（可配置每页数量 5-100，默认 15）。④ **游戏分类管理**——`handleBoosterAction(appid, action)` 支持 queue（队列）/fav（收藏）/black（黑名单）三种操作，互斥逻辑（加入队列时移出黑名单等），配置存储到 `localStorage('sme_booster_config')`。⑤ **搜索与过滤**——工具栏含搜索框（实时按游戏名称过滤）、分类下拉（全部/队列/收藏/可制作/黑名单）、每页数量输入、自定义宝珠成本价输入（留空使用市场价）。⑥ **卡牌均价查询**——`fetchCardPrice(appid)` 通过 `market/search/render` API 搜索该游戏的普通卡牌（`category_753_cardborder[]=tag_cardborder_0`），逐个卡牌获取 `item_nameid`（先查 `localStorage` 缓存，未命中则 `fetch` 卡牌详情页正则提取 `Market_LoadOrderSpread`），再通过 `itemordershistogram` API 获取最低售价，计算均价×3（补充包含3张卡牌）；`autoQueryCardPrices()` 支持批量自动查询（可停止），600ms 请求间隔避免限流，价格缓存到 `localStorage('sme_booster_price_cache')`。⑦ **补充包市场价格查询**——`fetchBoosterMarketPrice(appid, name)` 获取补充包的买单/卖单价格（同样先查缓存再 fetch 详情页），可勾选"同时查询补充包"在卡牌查询时一并获取。⑧ **一袋宝珠市场价格**——`fetchGemsSackPrice()` 从 `753-Sack of Gems` 市场页面获取 `item_nameid`（缓存到 `localStorage`），通过 `itemordershistogram` 获取最低售价。⑨ **利润计算**——`calcBoosterProfit(appid)` = max(卡牌均价×0.87, 补充包买单) - 宝珠成本（按一袋1000 gems市场价或自定义价计算每gem价值×该游戏宝石消耗量）。⑩ **一键批量制作**——`batchCreateBoosters()` 获取队列中所有状态为 `available` 的游戏，弹出 `showConfirmDialog` 确认对话框（显示数量和宝石消耗总量），逐个 POST `ajaxcreatebooster/`（使用 `resolveSessionId()` 异步获取会话ID，1.5秒间隔避免限流），进度条实时显示，宝石不足时自动停止。⑪ **制作API**——`createBoosterPack(appid, series)` 复用 `resolveSessionId()` 获取会话ID（6级回退链，比旧脚本的 cookie 解析更可靠），POST 参数 `{sessionid, appid, series, tradability_preference:1}`。⑫ **游戏状态检测**——`getGameStatus(appid)` 从 `#booster_game_selector` 的 `<option>` 元素的 class 判断（`available`/`unavailable`），制作成功后加入 `boosterDoneList` 标记为已完成。⑬ **清理逻辑**——`cleanupBoosterPage()` 在 URL 变化时移除面板、重置状态。⑭ **CSS样式**——新增 `.sme-booster-*` 系列 CSS 类（面板/头部/工具栏/表格/按钮/进度条/分页/toast），沿用玻璃态设计语言和 CSS 变量体系。⑮ **Toast通知**——`boosterToast()` 独立 toast 组件（支持 success/error/info/warning 四种类型），不干扰原有 `toast()` 组件。通过 `node --check` 语法校验。

v1.3.6 参考 [Steam Market Listings Group 2.6.2](steam-market-listings-group/steam-market-listings-group.2.6.2.js) 的改价重新上架功能，深度优化重新上架流程的会话ID获取、assetid重获取、自定义改价等关键环节。**分析借鉴**：参考脚本在自定义改价重新上架方面有三项核心优势——① **多级会话ID回退**（6级：`g_sessionID`→meta标签→cookie→SSR深度扫描→页面源码正则→远端页面拉取），而旧版仅有3级同步来源（`g_sessionID`→meta→cookie），在新版Steam SSR页面可能完全不含sessionid时全部失效；② **下架后assetid重新获取**（通过`classid`轮询库存API定位回库资产），而旧版错误假设"assetid在下架后保持不变"并仅固定等待1.5-2.5秒，实际下架回库后assetid可能变化导致上架失败；③ **自定义价格输入对话框**（到手价↔买方支付价实时联动计算），而旧版仅使用算法建议价无法自定义。**改进内容**：① **会话ID获取增强**——新增`extractSessionIdFromText()`（4种正则模式匹配转义引号/大小写变体）、`findSessionIdInObject()`（递归扫描对象树深度8层）、`scanSSRForSessionId()`（SSR全局对象扫描）、`fetchSessionIdFromRemote()`（拉取inventory/market页面提取）、`resolveSessionId()`（异步包装：同步本地链→异步远端兜底→缓存到会话结束）；`getSessionId()` 增加缓存和SSR/页面源码两个新来源。② **自定义对话框基础设施**——新增`.sme-dialog-overlay/.sme-dialog-box/.sme-price-input/.sme-price-grid`等CSS样式（玻璃态设计语言）；新增`showConfirmDialog(message, opts)`（支持HTML内容、自定义标题/按钮文本/按钮颜色、点击遮罩取消）；新增`showPriceDialog(oldPrice, count, suggestedCents)`（到手价↔买方支付价双向联动输入、预填建议价、货币小数位自适应0/2位、兼容千分位逗号与欧式小数逗号、Enter键提交）。③ **assetid重新获取**——新增`findReturnedAssetId(appId, contextId, classid, excludeIds)`（查库存JSON API按classid定位可用资产）、`waitForReturnedAsset(appId, contextId, classid, excludeIds, timeoutMs)`（1.5秒间隔轮询、10秒超时）；`usedAssetIds` Set 避免同批次重复选中同一资产。④ **contextid多来源解析**——新增`resolveContextId(appId)`：`g_rgAppContextData`（兼容数组/对象结构）→SSR loaderData深度扫描→页面HTML正则→静态映射`APP_CONTEXT`→默认值'2'；`getAssetInfoFromOrder()`和`getMyListingAssetInfo()`均改用此函数。⑤ **SSR数据增强**——`extractSSRData()`新增提取`classid`（从`asset_description.classid`）；新增`_globalClassid`全局变量，SSR数据加载时为缺少classid的订单补充。⑥ **sellItem优化**——改用`await resolveSessionId()`替代同步`getSessionId()`；返回完整data对象（含listingid/message）。⑦ **汇总页handleRelist重写**——使用异步`resolveSessionId`；弹出`showPriceDialog`让用户自定义价格（预填建议到手价）；使用`showConfirmDialog`替代原生`confirm()`（HTML格式金额展示）；使用`waitForReturnedAsset`按classid重新定位assetid；上架失败2次重试；分别追踪`delistFailed`/`relistFailed`并展示Steam错误消息；`_relistBusy`互斥标志防止并发操作。⑧ **我的挂单页onRelistOverpricedMyListings重写**——同样使用异步sessionid+assetid重获取+自定义价格对话框+上架重试+分别追踪失败；修正"assetid在下架后保持不变"的错误注释和逻辑；`getMyListingAssetInfo()`新增classid提取（从`g_rgAssets`/asset.description/info.classid多级回退）。⑨ **全量sessionid迁移**——`removeMyListing()`、`handleDelist()`、`turnIntoGems()` 均从`getSessionId()`迁移到`await resolveSessionId()`。⑩ **清理优化**——移除重复的`escapeHtml`定义（保留原有DOM-based版本）；`showPriceDialog`使用`CURRENCY_CODES_TO_ROUND`常量替代硬编码列表；移除未使用的`symbol`/`priceDisplay`变量。通过`node --check`语法校验。

v1.3.4 修复库存页批量出售/快速出售价格缩小 100 倍的严重 Bug（如 ₹221 被上架为 ₹2.21）。**根因分析**：Steam `sellitem` API 的 `price` 参数为卖家到手价（不含手续费，单位：分），代码通过 `priceBeforeFees()` 转换是正确的。但价格数据来源 API 返回了错误货币的价格——以 USD 价格（如 $2.21）代替用户钱包货币价格（如 ₹221），由于 USD→INR 汇率约 83-100:1，导致上架价缩小约 100 倍。具体根因有四个层面：① **`getWalletInfo()` 缓存回退值**——函数首次调用时若 `g_rgWalletInfo` 尚未加载（库存页脚本初始化早于页面 JS），回退值（`wallet_currency:1`=USD）被写入 `_walletInfo` 缓存，此后所有调用永远返回 USD 货币信息，即使 `g_rgWalletInfo` 后续已加载也无法修正。② **`fetchOrderHistogram` 直接读取 `g_rgWalletInfo?.wallet_currency`**——当 `g_rgWalletInfo` 不可用或 `wallet_currency` 为 null 时，`currency` 回退为 `1`（USD），导致 `itemordershistogram` API 返回 USD 价格。③ **`fetchInvPriceOverview` 未传递 `currency` 参数**——`priceoverview` API 在无 `currency` 参数时可能不使用用户会话的钱包货币，返回 USD 价格。④ **`CURRENCY_SYMBOLS` 映射 ID 23/24 互换**——ID 23 应为 CNY(¥) 但映射为 INR(₹)，ID 24 应为 INR(₹) 但映射为 CNY(¥)，与 `CURRENCY_ID_TO_CODE` 映射矛盾，导致 `v_currencyformat` 不可用时货币符号显示错误。**修复方案**：① **`getWalletInfo()` 不缓存回退值**——回退路径改为 `return { ... }`（不赋值 `_walletInfo`），且增加 `wi.wallet_currency != null` 前置检查，确保仅在成功读取 `g_rgWalletInfo` 时才缓存；新增 `wallet_country` 字段。② **`fetchOrderHistogram` 改用 `getWalletInfo()`**——不再直接访问 `g_rgWalletInfo?.wallet_currency`，而是通过 `getWalletInfo()` 获取 `wallet_currency` 和 `wallet_country`，受益于不缓存回退值的修复，在 `g_rgWalletInfo` 加载后能获取正确货币。③ **`fetchInvPriceOverview` 增加 `currency` 参数**——API URL 增加 `&currency=${wi.wallet_currency}`，确保返回用户钱包货币的价格。④ **修复 `CURRENCY_SYMBOLS` 映射**——交换 ID 23→CNY(¥)、24→INR(₹)，与 `CURRENCY_ID_TO_CODE` 一致。通过 `node --check` 语法校验。

v1.3.3 修复库存页批量出售的两个关键 Bug：品类筛选后仍收集隐藏物品 + 价格解析错误导致定价异常。**根因分析**：① **品类筛选物品收集 Bug**——v1.3.2 的 `getInventoryItemElements()` 增加了 appid 过滤，仅收集当前激活游戏的物品。但 Steam 库存页在同一游戏内还支持品类筛选（如 TF2 中仅显示"工具"类），被筛选隐藏的物品（如饰品箱、战绘箱）仍在 DOM 中且其 `.itemHolder` 父元素被设置 `display:none`，但 `.item` 元素本身的 `display` 属性未改变，导致 v1.3.2 的 appid 过滤无法排除这些物品。用户筛选后仅可见 1 件 Mann Co. 供应箱钥匙，但 2 件被品类筛选隐藏的 TF2 箱子也被计入，确认对话框显示"3 件"。② **`parsePriceToCents` 欧洲数字格式 Bug**——原代码 `let numStr = m[1].replace(/,/g, '')` 先移除所有逗号再做欧洲格式检测 `numStr.lastIndexOf('.') < numStr.lastIndexOf(',')`，但此时逗号已被移除，`lastIndexOf(',')` 恒为 -1，欧洲格式分支永远不会执行。对于欧洲格式价格（如 `"221,00"` 表示 ₽221.00），解析结果为 `22100 * 100 = 2210000` 分（₽22100.00），比实际高 100 倍；对于 `"2,21"`（₽2.21），解析结果为 `221 * 100 = 22100` 分（₽221.00），比实际高 100 倍。③ **`fetchInvPriceOverview` 缓存错误结果**——API 返回 429 限流或网络错误时，错误条目（`cents:0`）被缓存到 `invPriceLabels`，后续调用直接返回缓存的零价格，永远不会重试。④ **价格概览 API 仅使用 `lowest_price`**——Steam `priceoverview` API 同时返回 `lowest_price` 和 `median_price`，但原代码仅使用前者，当 `lowest_price` 为空但 `median_price` 有值时也回退到极低的默认最低价。⑤ **`computeBatchSellPrice` 回退定价过低**——当价格概览 API 失败时，直接回退到 `getItemPriceInfo(data).min`（默认 0.05 本地货币），对于高价值物品（如 TF2 钥匙 ~₽221）导致严重低价出售。**修复方案**：① **`getInventoryItemElements()` 增加品类筛选可见性检查**——在 appid 过滤之后，增加 `el.style.display === 'none'` 和 `el.parentElement.style.display === 'none'` 检查，跳过被品类筛选隐藏的物品（Steam 在 `.itemHolder` 上设置 `display:none`）。② **修复 `parsePriceToCents` 欧洲格式解析**——将格式检测移到分隔符移除之前：先检测 `lastIndexOf('.') < lastIndexOf(',')` 判断是否为欧洲格式，再分别处理（欧洲：移除句点、逗号转句点；美国：移除逗号），验证 "221,00"→22100✓、"1,234.56"→123456✓、"1.234,56"→123456✓、"2,21"→221✓。③ **`fetchInvPriceOverview` 不缓存错误结果**——仅当 `cents > 0` 时才写入 `invPriceLabels` 缓存，错误/零值结果不缓存，允许后续重试。④ **`fetchInvPriceOverview` 增加 429 自动重试**——最多重试 2 次，重试延迟 10s/15s，避免单次限流导致价格获取永久失败。⑤ **`fetchInvPriceOverview` 增加 `median_price` 回退**——当 `lowest_price` 为空时使用 `median_price` 作为价格来源。⑥ **`computeBatchSellPrice` 增加订单直方图回退**——当价格概览 API 失败时，通过 `fetchItemNameIdByListing` + `fetchOrderHistogram` 获取订单直方图数据，优先使用最高买单价（`priceBeforeFees(highestBuy)`），其次使用最低卖单价（`priceBeforeFees(lowestSell)`），确保高价值物品不会因 API 失败而被低价出售。通过 `node --check` 语法校验。

v1.3.2 修复库存页"出售所有物品"批量出售数量错误的 Bug。**根因分析**：`getInventoryItemElements()` 使用 `.inventory_ctn .item` 选择器匹配页面上所有库存容器中的物品 DOM 元素，但 Steam 库存页会同时加载多个游戏的库存容器（`.inventory_ctn`），仅当前选中游戏的容器可见，其余游戏容器的 `display:none` 隐藏但仍存在于 DOM 中。这导致 `collectSellableItems()` 将其他游戏隐藏库存中的可交易物品也计入批量出售列表——例如用户当前游戏库存仅有 1 件可交易物品，但页面上还有其他 2 个游戏的可交易物品隐藏在 DOM 中，确认对话框错误显示"3 件可市场物品"，且批量出售尝试操作不存在/不可见的物品导致失败。**修复方案**：① **`getInventoryItemElements()` 增加 appid 过滤**——优先从 `unsafeWindow.g_ActiveInventory.m_appid`（或 `.appid`）获取当前激活游戏的 appid，仅收集元素 id（`appid_contextid_assetid` 格式）中 appid 匹配当前游戏的物品；若 `g_ActiveInventory` 不可用则回退到检查父级 `.inventory_ctn` 容器的 `display` 属性，跳过 `display:none` 的隐藏容器。② **增加 DOM 元素去重**——使用 `Set` 记录已处理的元素 id，防止同一 assetid 的重复 DOM 元素被重复计入。③ **`sellItem()` 支持堆叠物品数量**——`amount` 参数从硬编码 `'1'` 改为 `String(params.amount || 1)`，`batchSell()` 传递 `data.amount` 以正确出售堆叠物品的全部数量。通过 `node --check` 语法校验。

v1.3.1 修复新版 Steam 社区市场页面订单深度加载失败问题，并升级插件图标。**根因分析**：v1.2.2 的 `extractOrderBookFromSSR()` 仅搜索 `window.SSR.loaderData` 数组，但新版 React SSR 页面已将订单簿数据（`rgCompactBuyOrders`/`rgCompactSellOrders`）迁移至 `window.SSR.renderContext.queryData`——这是一个嵌套 JSON 字符串，包含 React Query 的 dehydrated state（`{mutations:[], queries:[...]}`），订单簿数据位于 `queries` 数组中某个 query 的 `state.data` 内；`loaderData` 数组（仅 4 个条目，23KB）不再包含订单簿数据。同时，正则兜底方案 `extractOrderBookFromScripts()` 的 regex `rgCompactBuyOrders"?\s*:\s*\[` 无法匹配多层 JSON 转义后的文本（实际文本为 `\\\"rgCompactBuyOrders\\\":[...]`，关键词与冒号间存在 `\\\"` 转义引号）。**修复方案**：① **新增 `renderContext.queryData` 提取路径**——`extractOrderBookFromSSR()` 新增第 2 步：访问 `unsafeWindow.SSR.renderContext`（已被浏览器 `JSON.parse` 为对象），读取 `renderContext.queryData`（嵌套 JSON 字符串），二次 `JSON.parse` 后用 `findOrderBookDeep()` 递归搜索（路径 `queries[N].state.data.rgCompactBuyOrders`，深度 4 < 限制 6），也直接递归搜索 `renderContext` 本身作为备选。② **提取 `buildOrderBookFromRaw()` 辅助函数**——将订单簿结果构建逻辑从 `extractOrderBookFromSSR()` 内联代码提取为独立函数，消除三处重复代码，`_source` 标签细化（`ssr-loaderData`/`ssr-renderContext`/`ssr-renderContext-obj`）。③ **修复正则转义**——`extractOrderBookFromScripts()` 的 5 个 regex 中 "?\s*` 改为 `[\\\"]*\s*`，匹配任意数量的反斜杠、引号和空白字符，兼容多层 JSON 转义。④ **放宽 `fetchOrderBook()` 有效条件**——SSR 数据有效判定从 `sellOrders.length > 0 || buyOrders.length > 0` 扩展为也接受 `highestBuy || lowestSell`（低流动性物品可能无订单明细但有价格）。⑤ **升级插件图标**——`@icon` 从蜡烛图+趋势线设计升级为"圆环·箭头·星"方案：深蓝渐变背景（`#1b2838`→`#0d0f15`）+ Steam 风格渐变蓝圆环（`#66c0f4`→`#2e6d8e`，r=39，含虚线内圈装饰）+ 粗体渐变趋势箭头（5px 描边，`#2e6d8e`→`#66c0f4`→`#8ad8ff`，从左下升至右上）+ L 形箭头头部 + 四角星闪烁点缀（`#66c0f4`，opacity 0.85），融合 Steam 品牌圆环与强劲趋势箭头，极简风格在 16px 工具栏尺寸下辨识度最高。验证：旧 regex 在实测 HTML 上匹配失败，新 regex 成功提取 600 条买单+347 条卖单+正确价格（¥2067.00/¥2070.00）和货币代码（24=CNY）。文件从 4529 行增至 4555 行（+26 行），通过 `node --check` 语法校验。

v1.3.0 深度分析并集成 [Steam Economy Enhancer](https://github.com/Sneer-Cat/Steam-Economy-Enhancer) 的核心能力，新增四大功能模块，文件从 2693 行增至 4529 行（+1836 行）。① **货币特定取整（2025年12月Steam变更）**——新增 `CURRENCY_CODES_TO_ROUND` 常量（11种货币：JPY/IDR/UAH/CLP/COP/TWD/KZT/CRC/UYU/KRW/VND），这些货币使用 `Math.round` 而非 `Math.floor` 计算手续费；新增 `CURRENCY_ID_TO_CODE` 映射表（43种货币ID→代码）和 `getCurrencyCode()` 函数（优先调用 Steam 原生 `GetCurrencyCode`）；`getWalletInfo()` 新增 `currency_code` 和 `use_round` 属性；`calcAmountToSend()` 根据 `use_round` 标志动态选择取整方式，取整顺序改为"计算百分比→加base→取整→与minFee比较"（与 SEE 一致，修复旧版"先floor再比较"的差异）。② **市场我的挂单页增强**——新增 `initMyListingsEnhancement()` 模块：批量选择（每行注入复选框+全选/选5个/选25个/选超价按钮）、批量操作（批量下架/超价重挂，三步流程下架→等待→重新上架）、排序（点击表头按名称/价格/日期升降序）、搜索过滤（实时按物品名称过滤）；价格检测复用既有 `calcSellPrice` 和 `fetchPriceHistory`/`fetchOrderHistogram`；`withMarketRetry()` 包装处理429和重试消息退避（30-45s）。③ **库存页面支持**——新增 `initInventoryPage()` 模块：价格标签（遍历可见可交易物品，通过 `priceoverview` API 获取参考价，串行限流1s间隔，按 `appid|hash` 缓存去重）、快速出售面板（选中物品时注入面板，显示最高买单/最低卖-1/最低卖/自定义价格按钮，订单簿 best-effort 获取）、批量操作工具栏（出售所有物品/出售重复物品/出售所有卡牌/选中转宝石，进度条+状态反馈）、宝石转换（`getGooValue` + `grindintogoo` API）、MutationObserver 监听新物品加载。④ **交易报价页面支持**——新增 `initTradeOfferPage()` 模块：双方物品价值摘要（按名称分组计数+总价汇总+差额对比提示，红色"你多付"/绿色"对方多付"）、"选中页面全部物品"按钮（250ms间隔逐个 `MoveItemToTrade`，跳过堆叠和不可交易物品）、MutationObserver 实时更新摘要。⑤ **物品类型差异化定价**——新增 `isTradingCard`/`isFoilTradingCard`/`isBoosterPack`/`isGems`/`isCrate` 检测函数（通过 tags.item_class 和 type/name 名称双重检测）、`getItemPriceInfo()` 按物品类型返回差异化价格范围（普通卡牌0.05-2.50/闪箔卡牌0.15-10/杂项0.05-10）、设置面板新增"物品类型差异化定价"分组。⑥ **扩展 @match 规则**——新增库存页（`/id/*/inventory*`、`/profiles/*/inventory*`）和交易报价页（`/tradeoffer/*`）匹配；`detectPageType()` 新增 `inventory` 和 `tradeoffer` 类型检测；`isOnMarket()` 扩展为支持所有新页面类型；`init()` 和 `handleURLChange()` 新增对应页面初始化和清理逻辑。⑦ **增强设置面板**——新增"库存页设置"（价格标签/快速出售开关）、"市场挂单页设置"（批量操作/排序/搜索开关）、"交易报价设置"（价值摘要开关）、"物品类型差异化定价"（三类物品价格范围）四个新分组，共 13 个新设置项。⑧ **基础设施**——新增 `PRICE_COLORS` 颜色常量（7种状态色）、`RETRY_MSG_RE` 重试消息正则、`randInt()` 随机整数、`INV_REQUEST_DELAY`/`SELL_DELAY_MIN/MAX`/`RETRY_BACKOFF_MIN/MAX` 限流常量、11个新 SVG 图标（tag/sell/copy/gem/unpack/exchange/sort/search/selectAll/scale）；新增 `GM_xmlhttpRequest` 授权。通过 `node --check` 语法校验。

v1.2.1 修复两个关键 Bug：① **价格历史缓存导致 `p.t.getTime is not a function`**——`cache.set()` 使用 `JSON.stringify` 序列化数据，`Date` 对象被转为 ISO 字符串，`JSON.parse` 后仍为字符串而非 `Date`，导致 `p.t.getTime()` 报错；修复方案：`fetchPriceHistory` 中将 `parsePriceDate(p[0])` 改为 `parsePriceDate(p[0]).getTime()` 存储时间戳（数字），数字可完美通过 JSON 往返；同步更新所有消费方：`calcAverageHistoryPrice` 的 `p.t.getTime() >= cutoff` → `p.t >= cutoff`，`renderPriceHistoryContent` 的 `p.t.getTime() >= cutoff` → `p.t >= cutoff`，`buildPriceChartSVG` 的 `const d = data[idx].t` → `const d = new Date(data[idx].t)`；新增缓存数据验证：`fetchPriceHistory` 读取缓存时检查 `typeof cached.prices[0].t === 'number'`，旧版字符串缓存自动失效重取。② **无法获取 `item_nameid` 导致订单深度不可用**——CS2(appid=730)等物品页面 `g_item_nameid` 可能在脚本执行时尚未设置（异步加载），原 `getItemNameId()` 同步调用返回 null；修复方案：(a) 新增 `findItemNameIdDeep(obj, depth)` 递归搜索 SSR 数据中的 `item_nameid` 属性（最多 5 层深度），处理嵌套结构如 `mediators/servicehelpers`；(b) 新增正则 `"item_nameid"\s*:\s*"?(\d+)` 匹配 JSON 格式的 item_nameid；(c) 新增 `getItemNameIdAsync(maxRetries=6, interval=500ms)` 异步重试函数，等待 `g_item_nameid` 异步加载完成；(d) `renderOrderBook` 和 `renderSummaryWithPriceCheck` 改用 `getItemNameIdAsync()`，价格历史获取（不依赖 item_nameid）立即启动，item_nameid 异步获取后再启动订单簿获取，两者并行。通过 `node --check` 语法校验，文件从 2469 行增至 2520 行（+51 行）。

v1.2.0 参考 `steam-market-owned-items.user.js` 的库存检测架构，大幅增强已拥有物品标识功能的健壮性。新增 6 项改进：① **会话级缓存验证**——通过 `sessionStorage` 检测浏览器新会话（`isFreshSession`/`markSession`/`loadCacheForSession`），浏览器重启后自动清除过期库存缓存，避免使用陈旧数据；同会话刷新页面则从 `localStorage` 恢复缓存，减少网络请求。② **修复 Map 序列化 Bug**——v1.1.0 的 `loadInvCache`/`saveInvCache` 直接 `JSON.stringify(invCache)` 导致 Map 对象序列化为空对象（`{}`），刷新后缓存全部丢失；v1.2.0 改用 `Array.from(map.entries())` / `new Map(entries)` 正确序列化/反序列化 Map，缓存跨刷新有效。③ **请求队列限流**——新增 `enqueueInv`/`drainInvQueue` 串行请求队列（间隔 `REQUEST_DELAY`），浏览页大量物品同时请求库存时自动排队，避免触发 429 限流。④ **精细化错误处理**——`fetchOnePage` 区分 `RateLimited`（重试+退避）/ `BadRequest`（不重试，触发 count 降级）/ `HTTP 5xx`（不重试，返回 null 触发格式+context 级联降级）；`fetchInventory` 新增 5xx 处理（缓存 null 触发级联降级）和 `jsonFallbackDone` 追踪（避免逐条触发 json 格式降级）。⑤ **结构化降级链**——`getOwnedCount` 重构为三级降级：default 格式 → json 传统格式（`jsonFallbackDone` 追踪）→ context 1（跳过 570/Dota2），全部通过请求队列限流。⑥ **详情页已拥有标识**——新增 `processDetailPageBadge` 在物品详情页（`/market/listings/`）物品名称前也显示 `×N` 徽章，设置面板和 FAB 弹窗同步更新。通过 `node --check` 语法校验，文件从 2291 行增至 2469 行（+178 行）。

v1.1.0 借鉴 [Steam Economy Enhancer](https://github.com/Nuklon/Steam-Economy-Enhancer) 的超价检测、定价算法和重新上架功能，大幅增强价格管理能力。新增 7 项功能：① **超价/低价检测**——进入上架汇总页自动获取订单簿+价格历史，按定价算法计算建议价格，每个价格标签颜色标注（红色超价/琥珀色低价/绿色合理），标签内显示建议价箭头（如 `¥3.50 → ¥3.20`）；② **四种定价算法**——1=最高价优先（max(历史均价,最低卖单)）2=最低卖单 3=最高买单或最低卖单 4=历史均价，设置面板可切换；③ **智能异常低价过滤**——最低价挂单数量极少时（按数量分级 5%-30% 阈值）使用第二低价作为参考价，避免异常低价干扰定价；④ **一键重新上架**——检测到超价物品后显示紫色重新架区域，列出当前价→建议价对照，点击后自动执行三步流程（下架→等待1.5-2.5s→以建议价重新上架），进度条+Toast 反馈；⑤ **手续费计算**——`calcAmountToSend`/`calcReceivedAmount` 双向计算（迭代逼近法解决 floor 误差），统计卡片显示买家总价（含费）和卖家到手价（去费）；⑥ **价格偏移**——在建议价基础上加减偏移量（可为负，如 -0.01 低于建议价1分上架），设置面板可配置；⑦ **增强设置面板**——新增"价格检测设置"分组（算法选择/偏移量/历史窗口/低价过滤/价格范围限制），分组标题带 SVG 图标。通过 `node --check` 语法校验，文件从 1538 行增至 2291 行（+753 行）。

## 功能详情

### 上架汇总（详情页）

进入任意物品市场详情页（`/market/listings/{appid}/{hashName}`）时，自动从页面 SSR 数据提取当前用户该物品的全部卖单，按上架日期分组、每组内按价格聚合：

- **统计卡片**：在售总数 · 买家总价（含手续费）· 卖家到手价（去手续费）· 价格种类
- **价格检测信息条**：显示当前定价算法 + 超价/低价/合理/未检数量统计
- **分组表格**：日期（降序）→ 价格标签（升序，标注件数+状态颜色+建议价箭头）→ 合计
- **下架操作区**：价格下拉选择 + 数量输入 + 下架按钮 + 全部下架按钮 + 进度条

### 超价/低价检测

进入上架汇总页时自动获取订单簿和价格历史数据，按定价算法计算建议价格：

- **颜色标注**：红色（超价，当前价 > 建议价）· 琥珀色（低价，当前价 < 建议价）· 绿色（合理）
- **建议价显示**：超价/低价标签内显示建议价箭头（如 `¥3.50 → ¥3.20`）
- **价格来源**：建议价旁标注数据源（历史均价/最低卖单/最高买单）

### 四种定价算法

| 算法 | 名称 | 逻辑 |
|------|------|------|
| 1（默认） | 最高价优先 | max(历史加权均价, 最低卖单价) |
| 2 | 最低卖单 | 直接使用最低卖单价 |
| 3 | 最高买单 | 使用最高买单价（即时卖出） |
| 4 | 历史均价 | 仅使用历史加权均价 |

- **价格偏移**：在建议价基础上加减偏移量（可为负，如 -0.01 表示低于建议价 1 分上架）
- **价格范围限制**：建议价被钳制在 min/max 范围内
- **买单覆盖**：当买单价格高于计算价格时，自动使用买单价格（算法 4 除外）
- **历史加权均价**：按可配置时间窗口（默认 12 小时）内的成交量加权计算

### 智能异常低价过滤

最低价挂单数量极少时（可能是异常低价），使用第二低价作为参考：

| 第二低价数量 | 使用第二低价的阈值 |
|-------------|-------------------|
| ≥ 1000 | 最低价数量占比 ≤ 5% |
| ≥ 100 | ≤ 10% |
| ≥ 50 | ≤ 15% |
| ≥ 25 | ≤ 20% |
| ≥ 10 | ≤ 25% |
| < 10 | ≤ 30% |

### 一键重新上架

检测到超价物品后显示紫色重新上架区域：

- **价格对照**：列出当前价（红色删除线）→ 建议价（绿色）+ 数据源标注
- **三步流程**：下架（POST `/market/removelisting/`）→ 等待 1.5-2.5s 物品返回库存 → 以建议价重新上架（POST `/market/sellitem/`）
- **进度反馈**：逐件处理，实时进度条 + 状态文字（下架中/等待返回/上架中）+ Toast 通知
- **自动刷新**：完成后自动清除检测结果并刷新汇总

### 手续费计算

- **双向计算**：`calcAmountToSend`（到手价→支付价）和 `calcReceivedAmount`（支付价→到手价，迭代逼近法解决 floor 误差）
- **费率来源**：从页面 `g_rgWalletInfo` 读取（Steam 5% + 发行商 10%），读不到时使用默认值
- **格式化**：优先复用 Steam 原生 `v_currencyformat` 函数

### 批量下架

- **按价格下架**：选择特定价格，输入数量，精准下架该价格下最新上架的 N 件
- **全部下架**：一键下架全部挂单（含二次确认）
- **进度反馈**：逐件下架，实时进度条 + 状态文字 + Toast 通知
- **自动刷新**：下架完成后自动刷新汇总表格

### 价格历史趋势（详情页）

调用 Steam `pricehistory` API 获取成交记录，渲染交互式 SVG 图表：

- **时间范围切换**：7天 / 30天 / 90天 / 全部
- **折线图**：渐变面积填充 + 数据点 + 网格线 + X 轴日期标签
- **统计摘要**：最高价 · 最低价 · 均价 · 成交量 · 时间范围
- **缓存**：30 分钟 TTL，localStorage 持久化

### 订单深度可视化（详情页）

调用 Steam `itemordershistogram` API 获取买卖盘挂单深度：

- **卖盘 / 买盘**：分组展示，每行价格 + 数量 + 相对深度条（背景色透明度映射成交量占比）
- **价差**：买一价与卖一价之差居中高亮显示
- **缓存**：5 分钟 TTL

### 已拥有物品标识（浏览页 + 详情页）

在市场浏览页（`/market` 和 `/market/search`）和详情页（`/market/listings/`）自动检测库存：

- **库存拉取**：调用 Steam Inventory API，支持新格式（assets/descriptions 数组）和旧格式（rgInventory/rgDescriptions 对象），自动分页（`more_items` + `last_assetid` 递归）
- **会话级缓存**：`sessionStorage` 检测浏览器新会话，重启后清除过期缓存；同会话刷新页面从 `localStorage` 恢复缓存，减少网络请求
- **Map 序列化**：`Array.from(map.entries())` / `new Map(entries)` 正确序列化/反序列化 Map 对象，缓存跨刷新有效
- **请求队列限流**：`enqueueInv`/`drainInvQueue` 串行请求队列（间隔 600ms），大量物品同时请求时自动排队，避免 429 限流
- **精细化错误处理**：`RateLimited`（重试+退避）/ `BadRequest`（不重试→count 降级）/ `HTTP 5xx`（不重试→返回 null 触发级联降级）
- **三级降级链**：default 格式 → json 传统格式（`jsonFallbackDone` 追踪避免逐条触发）→ context 1（跳过 570/Dota2）
- **批量标识（浏览页）**：MutationObserver 监听动态加载的搜索结果，自动在物品名称前插入 `×N` 蓝色徽章
- **详情页标识**：`processDetailPageBadge` 在物品详情页名称前也显示 `×N` 徽章
- **上下文感知**：Steam 社区物品（appid=753）使用 context=6，其他游戏使用默认 context=2
- **缓存 TTL**：30 分钟，防抖 200ms 写入 localStorage

### 设置面板

详情页设置标签页 / 浏览页浮动按钮弹窗均可访问：

**基础设置**：
- 已拥有物品标识：开关，控制浏览页和详情页库存徽章功能
- 自动加载价格历史：开关，进入详情页时自动拉取价格趋势数据
- 默认价格历史范围：下拉选择 7天/30天/90天/全部

**价格检测设置**：
- 自动价格检测：开关，进入汇总页时自动检测超价/低价
- 定价算法：下拉选择 4 种算法
- 价格偏移：数字输入，可正可负（如 -0.01 低于建议价 1 分上架）
- 历史均价时间窗口：数字输入，默认 12 小时
- 智能过滤异常低价挂单：开关
- 价格范围限制：min~max 双输入框

**数据管理**：
- 清除缓存：一键清除所有缓存数据（价格历史 + 订单深度 + 库存）

### UI 设计

采用 玻璃态设计语言：

- **CSS 变量**：统一颜色/圆角/过渡参数，蓝绿红琥珀紫五色体系
- **渐变背景**：面板头部 135° 蓝色渐变，卡片半透明叠加
- **过渡动画**：统一 `0.2s cubic-bezier(0.4,0,0.2,1)` 缓动，标签切换淡入
- **SVG 图标**：统一 24×24 viewBox + `currentColor` 继承，16px/14px 两级尺寸
- **加载/空/错误状态**：统一 spinner + 文案 + 图标的视觉组件
- **Toast 通知**：底部居中胶囊，支持 info/success/error/warning 四色

## 截图

| 盘口比价 · 汇率 | 我的池子行情 | 交易复盘 |
|---|---|---|
| ![盘口比价与汇率报价](assets/screenshots/fx-quote.png) | ![我的池子行情](assets/screenshots/pool-dashboard.png) | ![交易复盘总览](assets/screenshots/trade-overview.png) |

## 技术实现

| 模块 | 数据源 | 缓存 |
|------|--------|------|
| 上架汇总 | 页面 SSR `SSR.loaderData` + `unsafeWindow` | 无（实时提取） |
| 超价/低价检测 | 订单簿 + 价格历史 | 复用各自缓存 |
| 定价算法 | 综合 3 个数据源计算 | 无 |
| 重新上架 | `POST /market/removelisting/` + `POST /market/sellitem/` | 无 |
| 手续费计算 | 页面 `g_rgWalletInfo` | 内存缓存 |
| 批量下架 | `POST /market/removelisting/{listingid}` | 无 |
| 价格历史 | `GET /market/pricehistory/` | localStorage 30min |
| 订单深度 | SSR `renderContext.queryData` → React Query dehydrated state（新版）/ `SSR.loaderData`（旧版SSR）/ `GET /market/itemordershistogram/`（旧版API） | localStorage 5min（仅旧版 API） |
| 库存检测 | `GET /inventory/{sid}/{appid}/{ctx}` 或 `/inventory/json/` | localStorage 30min + sessionStorage 会话验证 + 请求队列限流 |
| 设置项 | `GM_getValue` / `GM_setValue` | 永久 |

**安全措施**：
- `escapeHtml()` 转义所有外部数据拼入 HTML 的场景
- SSR 三级提取订单簿数据：`renderContext.queryData`（新版 React SSR）→ `loaderData`（旧版 SSR）→ 正则兜底（多层转义兼容），降级到 `item_nameid` + API（旧版页面兼容）
- URL 变化监听 + 800ms 稳定检测，适配 Steam SPA 导航
- iframe 守卫（仅顶层窗口执行）

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)
   （脚本使用 `GM_xmlhttpRequest` / `GM_getValue` 等油猴 API）
2. 新建脚本，粘贴 `steam-market-enhancer.user.js` 的全部内容并保存
3. 打开 [Steam 社区市场](https://steamcommunity.com/market) 即可自动生效

脚本匹配市场首页 / 搜索页 / 详情页、库存页（`/my/inventory`、`/id/*/inventory`、
`/profiles/*/inventory`）、交易报价页与补充包制作器页；分析面板统一收在右下角浮窗。

> 若你把自己的 `steam-market-enhancer.user.js` 托管在任意公开地址，
> 建议在脚本头部补上 `@updateURL` / `@downloadURL` 指向该地址，油猴即可自动跟版。

## 开发与测试

仓库结构：

```
steam-market-enhancer.user.js   脚本本体（单文件，自包含）
shared/                          共享计算库（canonical 源）
  ├─ fx-core.lib.js              汇率引擎（多源 + 日期闸门 + 双锚点）
  ├─ topup-quote.lib.js          充值报价
  ├─ case-fx.lib.js              箱子净汇率
  ├─ vol-metrics.lib.js          成交量指标
  └─ fxq.lib.js                  汇率报价面板计算层
scripts/sync-inline-libs.js      把 shared/ 重新内联进脚本本体
test/                            离线测试与静态守卫（node:test）
shared/test/                     共享计算层单测
vendor/steam-market-listings-group/   上游「挂单管理」脚本归档（原作者单独维护）
assets/                          图标、首图与截图
```

常用命令：

```bash
npm test                  # 全量门禁：语法检查 + 全部 node:test 用例 + 全部静态守卫
npm run check             # 只做语法检查
npm run guards            # 只跑静态守卫
node scripts/sync-inline-libs.js           # 改完 shared/ 后重新内联
node scripts/sync-inline-libs.js --check   # 校验内联块与 canonical 逐字节一致
```

⚠️ `shared/` 是唯一事实源：改完必须跑一次 `sync-inline-libs.js`，
否则 `shared/test/inline-sync.test.js` 守卫会翻红。

## 版本历史速览
## v3.10.4（2026-12-29）· 修复库存工具栏锚点选择

- **修复**：新版库存页的批量操作工具栏插入锚点改为优先取 `#inventories`，找不到再回退 `.inventory_ctn` / `.filter_ctn` / `.games_list_tab_ctn`。
- **同步**：`const VERSION` 与 `@version` 对齐到 `3.10.4`（此前头部已升版、内部常量仍停在 `3.10.3`，导致版本守卫集体翻红）。

## v3.10.3（2026-12-28）· 批量操作按钮 3 列紧凑排布 + 轮廓质感 + 频次排序

- **固定 3 列**：去掉 `@container` 5 列规则，`.sme-inv-actions` 永远 `repeat(3,minmax(0,1fr))`，9 个可见按钮固定 3×3 排布。
- **紧凑尺寸**：工具栏/网格间距收紧（gap 8→6，padding 10/12→8/10），按钮 padding 6/10→4/6、图标 13→12px，高度约 31→26px。
- **轮廓质感**：按钮改为上亮下暗渐变 + 内高光/内阴影 + 外投影 + 文字阴影，hover 加亮边框与柔光，active 下沉 1px；危险按钮同步红色质感。
- **按使用频次排序**：第 1 行「出售选中 / 出售所有卡牌 / 出售重复物品」，第 2 行「出售所有箱子 / 出售所有物品 / 出售多个」，第 3 行「发起报价 / 选中转宝石 / 加入池子」；破坏性与低频入口后置。
- 守卫：`test-v2.9.0-trade-plan.js` 钉住 3 列、轮廓阴影与按钮顺序。

## v3.10.2（2026-12-28）· 库存页批量操作栏布局重构

- **问题分析**：旧工具栏把「批量操作」标题、9 个按钮、进度条、状态全塞在一个 flex-wrap 容器里——标题占了首行一个按钮位，按钮宽度随文字长短参差，末尾进度条被挤到和按钮抢行，窄容器下换行更零碎。
- **边框标题**：工具栏改为 `<fieldset>` + `<legend>`，让「批量操作」直接压在边框线上，不再占用容器内按钮布局；保留图标与主题色。
- **等宽网格**：按钮移入 `.sme-inv-actions` CSS Grid（`minmax(150px,1fr)`，宽容器 `@container ≥760px` 固定 5 列）；窄库存主列 3 列 3 行、桌面宽列 2 行，按钮等宽居中。
- **独立底行**：进度条与状态文本收进 `.sme-inv-footer`，固定独占底行，不再和按钮抢换行位置。
- 守卫：`test-v2.9.0-trade-plan.js` 增加 fieldset/legend、actions 网格、footer 底行与容器列数断言。

## v3.10.1（2026-12-28）· 修复 /id/xxx/inventory 跳转后「出售选中」不可用

- Steam 会把 `/my/inventory` 302 到 `/id/<vanity>/inventory` 或 `/profiles/<id>/inventory`；原 `isOwnInventory()` 只认 `/my/inventory` 路径，进入跳转页后依赖的 `UserYou.m_steamid` / `g_rgProfileData.steamid` 在新版库存页均为空 → 恒判「不是我的库存」，点击「出售选中」直接弹警告。
- 改为用页面稳定存在的 `g_steamID` 作为当前登录用户，与 `g_ActiveInventory.m_steamid` 比对；补 `/profiles/<id>/inventory` 路径兜底；移除把主页资料 steamid 当本人依据的错误回退（别人主页也会相等）。
- 同时修复两个阻断「出售选中」真机可用的问题：① 库存页多个 `.inventory_ctn`（隐藏的 753 容器排前）时，点击钩子只绑第一个 → 改 document 级捕获委托（`.inventory_ctn .item`）；② `h()` 对 `disabled: false` 仍写 `disabled="false"` 布尔属性 → 底栏按钮永远点不动，现按布尔属性真值增删。
- 守卫：`test-v2.9.0-trade-plan.js` 增加 `/id` 与 `/profiles` 行为用例（本人放行 / 他人拒绝 / 无法确认保守拒绝）+ 钩子接线；`test-v3.8.0-sim-borrow.js` 钉住布尔属性处理。

## v3.10.0（2026-12-22）· 卡牌卖卡服务增强（参考 steam-card-seller v12）

参考 steam-card-seller v12（集换式卡牌按最高求购价出售）的卖卡护栏口径，在既有批量出售引擎上补齐卡牌场景：

- **卡牌默认按最高求购价**：「出售所有卡牌」打开的批量定价对话框默认选中 `instant`（最高买单即时成交），并提示可先试卖；其它入口默认 `match` 不变。
- **试卖 3 张**：对话框新增「试卖 3 张」按钮（与确认出售共用校验、逐行改价、最低到手价护栏），只卖前 3 件验证价格与登录态，不触发勾选退出回调。
- **卡牌节流 2.6–4.2 秒**：卡牌上架间隔改为 2600ms + 0–1600ms 随机抖动（其它物品保持 1000–1500ms），降低连续上架触发限流概率。
- **连续失败熔断**：连续失败 3 次自动停止整批（成功即清零），与既有会话失效/结果未知熔断、停止按钮并存；被跳过的物品不计失败。
- 纯函数层 `smeSellDelayMs` / `smeShouldAbortSell`；守卫 `test-v3.10.0-card-sell.js`（纯函数 + 接线 + 变异自检）。

## v3.9.0（2026-12-19）· SIM v1.3 借鉴包：逐行改价 + 搜索扫描提速 + 失败不丢件

参考 GitHub [azurer0xy/SIM-steam-inventory-manager](https://github.com/azurer0xy/SIM-steam-inventory-manager) v1.3（MIT 思路参考，非代码复制），在 v3.8.0 基础上继续补差距面：

- **确认窗逐行改价**：批量定价对话框新增同名合并行列表（名称/件数/最低卖单/输入框/到手价），每行可单独填买家价，留空=自动；非法价标红并禁用确认，绝不静默回退。预取命中实时刷新行内最低卖单。
- **± 跨手续费空档步进**：行内 −/+ 按钮在**到手价空间**步进再映射回买家价，天然跳过手续费取整死区（如买家价 22 分是 21→23 之间的无效档，旧「买家价±1」会按了没反应）。
- **标签搜索扫描提速**：同一 appid ≥8 件待取价时，改扫市场热门页 `search/render?norender=1&sort_column=popular`（最多 8 页，单页命中≤3/剩余≤3 早停），一页 100 条批量落价，替代逐件 priceoverview；无命中绝不判「无市场」，剩余件交回逐件链路；429 只关扫描不熔断全局。新独立通道 900ms 后置节流。
- **预取队尾重试**：批量对话框预取失败件（含 429）不丢弃，队尾重排最多 2 次；手动改价行不被重试结果覆盖。
- **「续抓剩余 N」按钮**：库存工具栏可见入口，只重抓失败标签（× 错误件），尊重停止与代次；SPA 切页时扫描代次递增，旧结果不落账。
- **解析边界审计**：尾零/零小数币种（JP¥）/逗号小数/空格千分位等夹具全量钉死现有 `parsePriceToCents`，审计结论无需修码。

明确不借鉴：多平台现金底价（Skinport/Waxpeer 等会系统性低卖）、orderbook 70ms 自适应间隔（62s/100 全局闸门封顶收益有限）。

验证：`node test/run-all.js`；新守卫 `test-v3.9.0-sim-v13.js`（36 项：8 纯函数 + 4 解析夹具 + 13 接线 + 11 变异自检）。

## v3.8.0（2026-12-19）· SIM 借鉴包：出售引擎护栏 + 取价提速 + 出售选中

借鉴 SIM - Steam Inventory Manager v1.2.0（engine.js，MIT 思路参考，非代码复制）：

- **可中止批量出售**：工具栏新增「停止」按钮（批量进行中才显示），200ms 粒度可中断睡眠——点停止立即生效，不用等完 30–45s 限流退避；已上架的不会撤回。
- **致命错误熔断**：会话失效类错误（session mismatch / 未登录等中英标记）立即中止整批，剩余计「跳过」，不再逐件撞墙。
- **结果未知绝不重发**：网络/超时错误的提交结果未知，自动重发可能重复上架 → 熔断整批并提示核对市场挂单记录。
- **待确认单列**：需手机/邮件确认的上架计「待确认」不计成功（快速出售面板同步如实告知）；限流瞬态错误重试 1→3 次。
- **orderbook 轻量端点**：`/market/orderbook/?q=Load` 一次 JSON 请求拿最低卖+最高买（整数分，免本地化字符串解析），替代 priceoverview + listing 整页 SSR 两请求；软失败自动回退旧链路。
- **报价新鲜度**：出售路径（快速出售/批量定价/预取）报价 5 分钟 TTL，过期重抓，绝不拿 24h 陈旧价上架；标签展示仍 24h。明确无市场价的物品权威缓存 30 分钟，不再反复重抓。
- **精确压价**：目标买家价=最低卖-1分，二分求最小到手价——手续费跳档处旧「到手价-1分」会让买家价一下掉 2 分（多压价），现四处定价路径（批量/快速出售/多件对话框/多件出售页）全部对齐。
- **最低到手价护栏**：批量定价对话框新增绝对底线输入，算出的到手价低于它就跳过不上架（留空不限）。
- **出售选中**：勾选模式泛化为报价/出售双用途（互斥），出售勾选允许堆叠、只要求可上架；工具栏/底栏「出售选中」走批量定价对话框，确认后自动退出勾选。

验证：`node test/run-all.js` 全绿；新守卫 `test-v3.8.0-sim-borrow.js`（34 项：14 纯函数 + 10 接线 + 10 变异自检）。

## v3.7.3（2026-12-15）· 修复交易索引缓存被丢弃（sctl 真机）

点「导出」反复要求重新索引的根因：索引 5286 条约 3.7MB，被 GM 时代遗留的 **2MB 单条缓存上限**每次丢弃；底层其实自 v2.0.0 起已是 IndexedDB（无此限制）。本版把单条预算提到 16MB、总量 32MB，LRU 淘汰与 TTL 保留。刷新后索引存活，导出不再重抓。

验证：`node test/run-all.js` 全绿；新守卫 `test-v3.7.3-index-cache.js`（含变异自检）。

## v3.7.2（2026-12-15）· 修复新历史页导出汇总币种标错（sctl 真机）

端到端导出 5286 条交易记录后发现：明细每行币种是 INR，汇总却标 `USD`。根因是新 React 历史页的钱包信息在 SSR `queryData.CurrentUserWalletDetails`（`currency_code:24`=INR），`smeSsrWallet()` 没读它 → `getWalletInfo()` 兜底 USD。本版补读该查询；XLSX 的合计行与汇总币种改取明细主币种（跨币种以多数为准，各行仍保留自身币种）。

验证：`node test/test-v3.7.2-wallet-currency.js`（6 项，含 2 项变异自检）+ `node test/run-all.js` 全绿。

## v3.7.1（2026-12-15）· 修复新版历史页导出入口（sctl 真机）

sctl 真机调试发现：v3.7.0 的 QueryMyHistory 抓取与 .xlsx 导出虽已实现，但 /market/history 被 v3.4.0 的路由判定误归为 mylistings，而历史面板只允许 browse 页 → 工具条不出现、接口不触发。本版把 /market/history 独立为 markethistory 并接上首屏与 SPA 导航两处初始化。

验证：`node test/test-v3.7.1-history-route.js`（5 项，含变异自检）+ `node test/run-all.js` 全绿。

## v3.7.0（2026-12-15）· 交易记录导出升级：真 .xlsx + 新版历史接口

参考 ScriptCat 9644《Steam 市场历史批量导出 (Excel)》v2.6.0 改造交易记录的抓取与导出：

1. **接口迁移**：旧 `myhistory/render/` 实测已 404，改优先走新版 `/market/actions?q=QueryMyHistory&qp=[start,100]`；认 `rgItems/cTotal` 与过渡期 `rgEvents/bMore`，用事件里的毫秒真实时间替代跨年推断。接口 404 / 结构不认时自动回退旧接口，限流与断点续传逻辑保留。
2. **新增 Excel（.xlsx）导出**：零依赖 ZIP+SpreadsheetML，不新增 `@require`。「交易明细」18 列与原 CSV 同序，冻结表头 + 自动筛选 + 金额/日期数字格式；「汇总」含笔数、收支、手续费、净收益、ROI 与按物品 Top 50。
3. 四种原格式（CSV/TSV/JSON/Markdown）字段与顺序不变，历史缓存兼容。

验证：`node test/test-v3.7.0-history-xlsx.js` + `node test/run-all.js` 全绿。

## v3.6.0（2026-12-12）· 合并社区补丁（交易报价汇总 + 交易栏价格标签 + 货币格式化修复）

> **补丁作者：gyq180** —— 来自 ScriptCat 反馈
> [#2309](https://scriptcat.org/zh-CN/script-show-page/7378/issue/2309)，
> 补丁仓库 <https://github.com/gyq180/steam-market-enhancer-patch>（基线 3.5.0 / 补丁 3.5.0-patch3，MIT）。
> 感谢贡献！本版在合并其改动的基础上补了 4 处评审修正（见下）。

**功能增强（来自补丁）**

1. **交易报价页双方价值汇总**：新建交易页展示双方物品清单、各自总价值与差额对比
   （我方多付 / 对方多付 / 双方价值相等）。件数按交易栏实际物品统计（每件 +1，与能否取到价无关），
   金额复用格子上已贴出的价格标签，取不到价的物品不计金额。
2. **交易栏物品常驻价格标签**：价格直接贴在交易物品格子底部（`.sme-trade-price`），
   不再需要悬停看悬浮窗；配色对齐库存标签，无价格 / 不可上架时显示占位「—」。
3. **库存页价格标签错行修复**：`.sme-inv-price` 原为普通块级元素，插在物品图后会多占一行、
   把格子撑高；改为绝对定位贴在格子底部，物品容器为 `static` 时兜底补 `relative`。

**BUG 修复（来自补丁）**

- **货币格式化尾随数字代码**：`formatCents` / `alMoney` / `getCurrencySymbol` / `formatCentsStr`
  把数字币种代码（如 `1`=USD）直接传给原生 `v_currencyformat`，而该函数按**字符串**代码
  （`USD`）查 `g_rgCurrencyData`；数字查表落空后 fallback 会把原始数字拼到金额后面，
  表现为价格尾随一个 `1`（如 `0.11 1`，应为 `$0.11`）。现改为传参前先归一为字符串代码
  （`normalizeCurrencyCode`），缓存命中时按美分用修好的 `formatCents` 重新格式化展示。

**评审修正（本次合并时补的）**

1. `formatCents` 补 `code` 守卫：补丁在 `alMoney` 里加了「拿不到代码就不碰原生函数」，
   `formatCents` 却漏了 —— 传 `undefined` 同样查表落空，会把 `undefined` 拼到金额后。
2. 汇总金额优先读标签上的原始分值（`dataset.cents`），不再走「格式化文本 → `parsePriceToCents`
   反解」—— 逗号小数位币种（EUR 等）反解会有取整误差；老标签无该属性时才回退解析文本。
3. 汇总面板内容未变时**保留原节点**：面板是 `user-select:text` 可被选中复制的，
   原实现每次 observer 回调都 remove + 重建，会把用户的选中态清掉。
4. 删除补丁遗留的 `tradeRunToken` 死代码：取价已改为「标签异步贴出、汇总同步读标签」，
   全程无 `await`，令牌不可能变化；同批清理了 `sumTradeOfferAssets` 上方过时的重复 JSDoc。

未改动取价通道、汇率换算与库存主体等核心模块；交易路径仍保持实时 `priceoverview`
（不读 steam.tools 参考价库，与 v3.5.0 口径一致）。

验证：`node test/test-v3.6.0-community-patch.js`（47 项，含 5 项变异自检）+ `node test/run-all.js` 全绿。

## v3.5.0（2026-12-10）· steam.tools 参考价库（库存估值提速）

库存价格标签与「持仓市值」此前逐件走 `priceoverview`（库存通道 1000ms/件），
大库存要几十分钟。本版接入 steam.tools 的公开 CDN 物品价格快照：

- `value/{appid}.json`：`market_hash_name → 美分`（730 / 570 / 440 等）。
- `value/753/<2hex>.json`：753 社区物品按 FNV-1a 32 位哈希**前 2 个十六进制字符**分 256 桶。
- `data/currency.json`：USD 枢纽汇率，换算到钱包币种后才显示。

行为：

- 库存标签先等参考价库最多 2.5s，命中显示冷色虚线下划线角标，title 标注
  「steam.tools 参考价 · X 前（非实时）」；未命中/无汇率回退实时 `priceoverview`。
- 持仓市值先查参考价库，缺价再走实时；仪表备注写明「N 件使用参考价（非实时）」。
- **交易路径保持实时**：订单簿 / 快速出售 / 批量定价不读参考价库。

验证：`node test/test-v3.5.0-steam-tools-bulk.js`（6 项，含真实分桶 78 与 2 项变异自检）+ `node test/run-all.js` 全绿。

## v3.4.0（2026-12-08）· 适配 Steam 新版挂单接口（rgItems/cTotal + CancelSellListing）

Steam 在 2026-12-08 前后重做了「我的挂单」：旧路由 `/market/mylistings` 与它的
`?start=&count=` HTML 分页接口都已消失（匿名实测 404），官方前端改成
`/market/activelistings` + `QueryMyListings`。本版按新契约重写数据层，并把新版页面接回来。

**接口变动（实测 + 官方 SSR bundle 取证）**

| 项 | 旧 | 新 |
|---|---|---|
| 查询 | `QueryMyListings` 返 `rgListings` / `bMore` / `cTotalListings` | 返 `rgItems` / `cTotal`，**无 bMore** |
| 分页 | 首批 50、后续 25 条 | **固定 50 条**（起始 50 + 请求 25 → HTTP 400 / eResult 8） |
| 下架 | `POST /market/removelisting/{id}`（表单带 sessionid） | `POST /market/actions` `{m:'CancelSellListing', mp:[id]}`，成功 = `data === 1` |
| 页面 | `/market/mylistings` + `#my_market_selllistings` DOM | `/market/activelistings`（React，旧 DOM 全无） |

- **解析层不再「猜字段」**：`smeParseMyListingsResponse` 新旧两套形状都认，**不要求 bMore/cTotalListings 同时存在**。旧实现的「三字段必须齐」正是把 200+eResult=1 判成「登录状态异常」的根因（本次事故复盘的核心）。
- **分页按文章要求逐格钉死**：空页 / 重复页 / 异常短页 / 超长页一律**停手报错**（静默当「到底了」= 漏件）；用完 `cTotal` 校验「唯一挂单数 == 总数」，加载期间总数变化则提示刷新，不宣告已全部加载。
- **下架改 `CancelSellListing`**（新增设置「下架走新版接口」`delistViaActions`，默认开）：接口层不认（HTTP 400/404）自动回退旧 `/market/removelisting/`；**超时/响应无法解析属状态未知，直接报错不重复提交**（避免同一件被打两次下架）。成功判定只认 `data === 1`，HTTP 200 + 空对象不算。
- **新版挂单页接回来**（`/market/activelistings`）：旧 DOM 模块在新页已失效，改为**接口驱动自建面板**——全量收集 → 本页筛选/超价标记（`market_low` 直接来自接口，零额外请求）→ 批量下架 / 改价重挂（原地改价优先，失败回退下架+等回库+重挂）。不依赖官方 class（构建哈希），因此不用做「行 → listingid」的脆弱映射。
- **库存回库查询补分页**：旧 `/my/inventory/json/{app}/{ctx}` 按 `more`/`more_start` 翻完再找 classid，否则回库物品在后续页时永远找不到（重挂会拿错/拿不到 assetid）。
- **字段口径对齐上游实测**（Steam Market Listings Group 3.2.7）：`asset.id` 才是 assetid、`asset.amount` 是件数、本钱包口径优先用 `converted_price`/`converted_fee`、`status===1` 才算在售（17=待手机确认）、`recent_price`/`market_low` 需核 `recent_price_currency` 币种一致。
- **验证**：新增 `test/test-v3.4.0-my-listings-api.js`（23 组：13 项纯函数行为 + 6 项接线守卫 + 4 项变异自检，含「必须有 bMore 就会翻红」的回归格）；`node --check` 通过。

## v3.3.0（2026-12-05）· 存储用量搬进设置页

把启动时只在控制台输出的存储体积诊断搬进设置面板，做成**只读**仪表。

- **新增「存储用量」设置分组**：逐项列出 `cache` / `KV(IDB 镜像)` / `settings(IDB 镜像)` / `GM` / `localStorage(sme_*)` 的条目数、UTF-8 体积与占比，末尾给合计；GM 占用 ≥ 8 MiB 时给出迁移提示（与原控制台告警同口径）。
- **口径单源**：把原 `smeLogStorageStats` 的采集逻辑抽成 `smeCollectStorageStats()`，启动诊断与设置页共用同一份实现，避免两套口径漂移。
- **只读**：不新增任何删除入口，清理仍走「数据管理 → 清除缓存」；「重新统计」按钮只重算、不写存储。
- **零新增请求 / 零新增权限**：只读 `GM_listValues` / `GM_getValue` / `localStorage` 与既有内存镜像，未新增 `@connect` 或网络请求。

借鉴来源：内部借鉴分析文档(../内部借鉴分析文档)（Steam Plus 的「存储用量仪表」）。

## v3.2.0（2026-12-03）· 补 v3.1.1 收尾 + 原地改价改为默认关

不新增功能。本版把 v3.1.1 没做完的收尾补上，并**把「原地改价优先」由默认开改为默认关**。

- **原地改价默认关**（行为变更）：v3.1.0 引入的原地改价走新市场 `/market/actions` 写接口，其参数契约是从参考实现**推断**的，登录态写操作离线无法实测 —— 31 项守卫证明的是控制流与纯计算，不是 Steam 端行为。默认开等于所有用户都在跑一条未验证的写路径，与 v2.13.0 起「写操作一律默认关」的纪律冲突。改为默认关后需在设置面板手动开启；**功能一行未删**，已手动开过的不受影响。设置项说明已注明「建议先改一条挂单确认生效后再开启」。
- **版本号三处一致**：v3.1.1 只改了 `@version`、漏了 `const VERSION` → **12 组旧守卫集体变红**（全是「版本号一致」断言）。本次修复。
- **`@description` 中英一致**：v3.1.1 把中文描述里的「挂单：…」整段删了，英文 `Listing:` 段却还在 —— 中英不一致，且与 项目约定「市场增强自有的挂单能力一律保留，别连坐删」冲突。本次补回。
- **`@require` 钉版守卫重构**：实测 Greasyfork `/2018690/` 与 jsDelivr `@2788cfb` **内容等价**（仅结尾换行），换源本身安全；问题是旧守卫把 `@2788cfb` 写死。改为「钉版形态守卫 + 已知钉版白名单守卫」，另加联网核验脚本实拉两源比对 MD5。
- **验证**：新增 `test/test-v3.2.0-default-off.js`（41 项，含 5 项变异自检）+ `test/verify-require-pinning.live.js`（联网）；v2.9.2 守卫新增 3 项变异自检。全量门禁失败组 **14 → 2**（剩余 2 组为跨仓既有红）。
- **已知边界**：原地改价的 Steam 端行为**仍未经真实挂单实测** —— 本版只是缩小了暴露面，没有补上实测证据。

## v3.1.0（2026-11-29）· 原地改价优先 + 服务端费率核验（借鉴 SEE Upgraded 7.7.2）

「一键改价重挂」从「下架 + 等回库 + 重挂」升级为**原地改价优先**：改价不再丢排队位，失败才回退旧链路。

- **原地改价**：走新市场 `/market/actions` 的 `UpdateSellListingPrice`（同源 cookie 鉴权，免 sessionid），汇总页一键改价重挂与我的挂单页超价重挂两条流程都接入；设置开关「原地改价优先」（`relistDirectUpdate`，**v3.1.0 默认开 → v3.2.0 起默认关**，见上）。任何失败自动回退原下架+重挂，行为不劣于旧版。
- **手机确认单**：Steam 要求手机确认时计入「待确认」提示；我的挂单行打 ⏳待确认徽章，直改成功的行就地更新价格（多语言）并摘掉超价标记。
- **服务端费率核验**：改价前用 `QueryFeeStructure` + `userbillinginfo` 的真实费率（fee_rate/fee_cap/钱包取整）核验目标价（4 秒超时不阻塞），与本地估算有差异时确认框明示。
- **价格快照 60 秒过期守卫**：改价对话框打开超 60 秒再点确认会被拦截，提示重新取价，防拿过期盘口改价。
- **验证**：`test/test-v3.1.0-direct-reprice.js` 31 项（14 纯函数 + 10 接线守卫 + 7 变异自检），已登记进 `run-all.js`；全量门禁与 HEAD 基线一致无回归。
- **已知边界**：写接口参数结构取自参考实现推断，登录态离线无法实测；首次使用建议先单笔试改再批量。

## v3.0.0（2026-11-28）· 挂单管理浮窗移交给原作者

「挂单管理」独立浮窗（v2.14.0 引入、v2.15.0 升级）已**整体移除**。原因不是功能不好用，而是**原作者要求单独维护**。

- **背景**：该浮窗的能力面对标 [Steam Market Listings Group](https://keylol.com/t1045939-1-1)（作者 RayRoad，MIT）。v2.14.0 起本脚本内联了一份它的副本（`shared/listing-manager.lib.js` 纯逻辑 + `shared/listing-manager.ui.js` UI/队列），此后副本已不再跟上游同步 —— 等于替原作者维护分叉，双方实现都会漂移。
- **移除范围**：模块本体（两个 INLINE 块 + 两个 shared 库文件）、接线层（`initListingManager` / `openListingManager` / `cleanupListingManager` / ctx 注入）、全部入口（右侧竖排「挂单」把手、我的挂单工具条「挂单管理」按钮、设置浮窗里的开关行 + 齿轮面板里的开关行）、全部设置项（`listingManager*` 共 9 项）、以及只服务于该模块的 `fetchInventoryAssetIds` 库存快照接口。
- **保留不动**：本脚本自有的挂单能力全部保留 —— 上架汇总、超价/低价检测、一键改价重挂、批量下架、跨页自动下架、批量取消求购单、我的挂单市场排名；看盘 / 库存 / 复盘 / 报价等全线功能一律未动。
- **能力归属**：挂单聚合视图、组合筛选与排序分页、分别定价重挂、严格回库核对、同款最低价与通常价格、CSV 导出 → 交给原作者脚本，仓库内归档于 [`vendor/steam-market-listings-group/`](vendor/steam-market-listings-group/)（已钉 `@updateURL`，油猴可自动跟版）。
- **升级说明**：这是**破坏性变更**（浮窗与相关设置项消失）。旧用户本地存储里残留的 `listingManager*` 键会被忽略，不做迁移清理 —— 无害残留。若需要该浮窗，请直接安装原作者脚本，两个脚本可并存。
- **验证**：新增 `test/test-v3.0.0-lm-handoff.js` 守卫 13 项（移除彻底性 + 自有能力未被连坐删除 + 上游原件已归档且 `@updateURL` 指向 ScriptCat + 3 项变异自检），已登记进 `run-all.js`；已实跑变异验证（把 `__SME_LM_CREATE__` 与 `listingManager` 设置项分别塞回主脚本，守卫均翻红）。

---

完整的逐版变更记录见 [CHANGELOG.md](CHANGELOG.md)（每版一个章节）与
[UPDATE.md](UPDATE.md)（版本总览表 + 逐版说明）。
## 致谢与边界

- **挂单管理浮窗**（挂单聚合视图、组合筛选与排序分页、分别定价重挂、严格回库核对、
  同款最低价与通常价格、CSV 导出）自 v3.0.0 起**移交原作者单独维护**：
  [Steam Market Listings Group](https://greasyfork.org/scripts/590179)（RayRoad，MIT）。
  本仓库只在 `vendor/steam-market-listings-group/` 归档其原件以备追溯，**不接管其开发**。
  本项目自有的挂单能力（上架汇总 / 超价·低价检测 / 一键改价重挂 / 批量下架 / 跨页下架 /
  批量取消求购单 / 我的挂单市场排名）全部保留。
- 借鉴与参考：[Steam Economy Enhancer](https://github.com/Sneer-Cat/Steam-Economy-Enhancer)、
  [Steam Economy Enhancer Upgraded](https://greasyfork.org/scripts/607638)（TinyKiecoo，MIT）、
  [网易BUFF价格比例(找挂刀)插件](https://greasyfork.org/scripts/410137)（Newell Gabe L.，AGPL-3.0）、
  [SIM – Steam Inventory Manager](https://github.com/azurer0xy/SIM-steam-inventory-manager)、
  [Steam Inventory Helper](https://github.com/DoctorMcKay/SteamInventoryHelper)、
  [Steam Market Listings Group](https://greasyfork.org/scripts/590179)。
  以上均为公开项目，本项目只借鉴**思路与公开实测口径**，未复制其代码。

## 许可

[MIT](LICENSE) © 2026 SmallRob
