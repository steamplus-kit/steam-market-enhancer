# Steam 社区市场增强 · 更新日志

> 对应脚本：`steam-market-enhancer.user.js`
> 当前版本：**3.10.4**（2026-12-29）
> 完整功能介绍见 [README.md](README.md)，本文档只记录各版本更新变化。
>
> ⚠️ **更新日志只放这里，不再写进脚本的 `@description`**（v2.2.3 起）。
> 脚本 `@description` 只描述「核心功能 + 使用场景」，保持精简可读；
> 各版本改动以本文档 + `CHANGELOG.md` 为准。

## 版本总览

| 版本 | 日期 | 主要变化 |
|------|------|----------|
| v3.10.4 | 2026-12-29 | **修复库存工具栏锚点选择 + 版本号对齐**。①新版库存页批量操作工具栏插入锚点优先取 `#inventories`，找不到再回退 `.inventory_ctn` / `.filter_ctn` / `.games_list_tab_ctn`；②`const VERSION` 与 `@version` 对齐到 `3.10.4`（此前头部已升版、内部常量仍停在 `3.10.3`，版本守卫集体翻红） |
| v3.10.3 | 2026-12-28 | **批量操作按钮 3 列紧凑排布 + 轮廓质感 + 频次排序**。①固定 `repeat(3,minmax(0,1fr))`，去掉宽容器 5 列规则；②间距/内边距/图标收紧约 15%，按钮高度 31→26px；③按钮加渐变 + 内高光/内阴影 + 外投影 + 文字阴影轮廓质感，hover/active/危险态同步；④按使用频次重排：出售选中/出售所有卡牌/出售重复物品 → 出售所有箱子/出售所有物品/出售多个 → 发起报价/选中转宝石/加入池子 |
| v3.10.2 | 2026-12-28 | **库存页批量操作栏布局重构**（sctl 真机核对）。①标题改 `<fieldset>/<legend>` 压在边框上，不占按钮行；②按钮收进 `.sme-inv-actions` CSS Grid（窄列 3 列 3 行、宽列 `@container ≥760px` 固定 5 列，等宽居中）；③进度条+状态独立 `.sme-inv-footer` 底行，不再和按钮抢换行；实机 520px 栏高度 250→172px，9 按钮 3×3 整齐排布 |
| v3.10.1 | 2026-12-28 | **修复 /id/xxx/inventory 跳转后「出售选中」不可用**（sctl 真机）。Steam 把 `/my/inventory` 302 到 `/id/<vanity>/inventory`，原 `isOwnInventory()` 仅认 `/my/inventory`，且新版页 `UserYou.m_steamid` / `g_rgProfileData.steamid` 为空 → 恒判非本人库存。改用 `g_steamID` 与 `g_ActiveInventory.m_steamid` 比对 + `/profiles/<id>/inventory` 路径兜底，移除主页资料当本人依据的错误回退；同时修复多 `.inventory_ctn` 钩子只绑第一个（改 document 捕获委托）与 `h()` 的 `disabled: false` 仍输出布尔属性导致底栏按钮禁用两个阻断 |
| v3.10.0 | 2026-12-22 | **卡牌卖卡服务增强（参考 steam-card-seller v12）**。①「出售所有卡牌」对话框默认按最高求购价（instant 即时成交）；②新增「试卖 3 张」按钮（与确认出售共用逐行改价/最低到手价校验，只卖前 3 件）；③卡牌上架间隔 2600ms + 0–1600ms 抖动（其它物品保持 1000–1500ms）；④连续失败 3 次自动熔断整批（成功清零，跳过不计失败），与会话失效/结果未知熔断、停止按钮并存；⑤纯函数 `smeSellDelayMs` / `smeShouldAbortSell`，守卫 `test-v3.10.0-card-sell.js`（含变异自检） |
| v3.9.0 | 2026-12-19 | **SIM v1.3 借鉴包：逐行改价 + 搜索扫描提速 + 失败不丢件**（参考 GitHub azurer0xy/SIM-steam-inventory-manager v1.3，MIT 思路参考非代码复制）。①批量定价确认窗同名合并行逐行改价（留空=自动，非法价标红禁用确认绝不静默回退，预取命中刷新行内最低卖）；②±步进在到手价空间进行再映射回买家价，跨手续费取整死区；③同 appid ≥8 件改扫市场热门页 search/render（最多 8 页、命中≤3/剩余≤3 早停）批量落价，无命中绝不判无市场、429 只关扫描，新通道 900ms；④预取失败件队尾重排最多 2 次不丢件；⑤工具栏「续抓剩余 N」只补失败标签，SPA 切页代次递增旧结果不落账；⑥解析边界夹具审计（尾零/JP¥/逗号小数）无需修码。不借鉴：多平台现金底价、orderbook 70ms 自适应间隔。守卫 `test-v3.9.0-sim-v13.js`（36 项，含 11 项变异自检） |
| v3.8.0 | 2026-12-19 | **SIM 借鉴包：出售引擎护栏 + 取价提速 + 出售选中**（参考 SIM - Steam Inventory Manager v1.2.0，MIT 思路参考非代码复制）。①可中止批量出售：停止按钮 + 200ms 可中断睡眠；②会话失效致命错误熔断整批，剩余计跳过；③网络/超时=提交结果未知绝不重发，熔断防重复上架；④待确认（手机/邮件）单列不计成功，限流重试 1→3 次；⑤orderbook 轻量端点 `q=Load` 一次拿双边报价（整数分），软失败回退 priceoverview+SSR 旧链；⑥出售路径报价 5 分钟 TTL 过期重抓，无市场价权威缓存 30 分钟（分层 TTL），标签展示仍 24h；⑦精确压价：买家价=最低卖-1分二分求最小到手价，手续费跳档不多压（四处定价路径对齐）；⑧批量对话框新增最低到手价绝对底线；⑨勾选模式泛化→出售选中（允许堆叠，确认后自动退出勾选）。守卫 `test-v3.8.0-sim-borrow.js`（34 项，含 10 项变异自检） |
| v3.7.3 | 2026-12-15 | **修复交易索引缓存被丢弃**。索引 5286 条 3.7MB 被 GM 时代 2MB 单条上限丢弃 → 刷新归零 → 导出反复提示重抓；预算提到 16MB/32MB（IDB-backed，非 GM 放宽），LRU/TTL 保留。守卫 `test-v3.7.3-index-cache.js`（含变异自检） |
| v3.7.2 | 2026-12-15 | **修复新历史页导出汇总币种标错（sctl 真机）**。真机导出 5286 条后校验：明细逐行 INR、汇总却写 USD。根因新 React 历史页无 orderbook 查询，钱包数据在 SSR `queryData.CurrentUserWalletDetails`（`currency_code:24`=INR），`smeSsrWallet()` 漏读 → 兜底 USD。补读该查询；XLSX 合计/汇总币种改取明细主币种（跨币种以多数为准）。守卫 `test-v3.7.2-wallet-currency.js`（含 2 项变异自检） |
| v3.7.1 | 2026-12-15 | **修复新版历史页导出入口（sctl 真机）**。v3.7.0 已迁 `QueryMyHistory` + 新增 `.xlsx`，但 `/market/history` 被误归为 `mylistings`，历史面板只接受 `browse` → 工具条/请求都不出现。独立 `markethistory` 路由并接上首屏与 SPA 两处初始化，面板走 `#CommunityTemplate` 兜底宿主。守卫 `test-v3.7.1-history-route.js`（含变异自检） |
| v3.7.0 | 2026-12-15 | **交易记录导出升级：真 .xlsx + 新版历史接口**。①旧 `myhistory/render/` 实测 404，抓取改优先 `QueryMyHistory`（`rgItems/cTotal` + 过渡 `rgEvents/bMore`），毫秒真实时间不再跨年推断，接口不可用自动回退旧链路，限流退避/断点续传保留；②新增零依赖 `.xlsx` 导出（双 sheet：18 列明细冻结+筛选+合计 / 汇总笔数收支手续费 ROI + 物品 Top50），不新增 `@require`；③CSV/TSV/JSON/Markdown 与缓存结构不变。守卫 `test-v3.7.0-history-xlsx.js`（含变异自检） |
| v3.6.0 | 2026-12-12 | **合并社区补丁（作者 gyq180，ScriptCat 反馈 #2309）**。①**交易报价页双方价值汇总**：新建交易页展示双方物品清单、各自总价值与差额对比（我方多付 / 对方多付 / 双方价值相等），件数按交易栏实际物品统计、金额复用格子标签价；②**交易栏物品常驻价格标签**：价格贴在交易物品格子底部（`.sme-trade-price`），配色对齐库存标签，无价格 / 不可上架显示占位「—」；③**库存页价格标签错行修复**：`.sme-inv-price` 改绝对定位贴格子底部，容器为 `static` 时兜底补 `relative`；④**货币格式化尾随数字代码修复**：`formatCents` / `alMoney` / `getCurrencySymbol` / `formatCentsStr` 曾把数字币种代码（1=USD）直传原生 `v_currencyformat`（按字符串代码查表），数字落空后 fallback 把原始数字拼到金额后（`0.11 1`），现传参前先归一为字符串代码；⑤评审修正 4 项（`formatCents` 补 code 守卫 / 汇总金额读标签原始分值 / 面板内容未变不重建 / 清 `tradeRunToken` 死代码）。未动取价通道、汇率换算与库存主体，交易路径仍保持实时。守卫 `test-v3.6.0-community-patch.js`（47 项，含 5 项变异自检） |
| v3.5.0 | 2026-12-10 | **steam.tools 参考价库（库存估值提速）**。库存价格标签 / 持仓市值此前逐件 `priceoverview`（1000ms/件），大库存要几十分钟。①接入公开 CDN `value/{appid}.json`（`market_hash_name → 美分`）与 `value/753/<2hex>.json`（FNV-1a 32 位哈希**前 2 位**分 256 桶，按库存物品名按需取；>96 桶才退全量）；②24h IndexedDB 缓存 + 失败冷却；③标签先等参考价库最多 2.5s，命中显示冷色虚线下划线「steam.tools 参考价 · X 前（非实时）」，未命中/无汇率回退实时；④持仓市值缺价回退实时，仪表备注 N 件参考价；⑤**交易路径保持实时**（订单簿/快速出售/批量定价不读参考价库）。守卫 `test-v3.5.0-steam-tools-bulk.js`（6 项，含真实分桶 78 与 2 项变异自检） |
| v3.4.0 | 2026-12-08 | **适配 Steam 新版挂单接口**。①查询 `QueryMyListings` 返回结构改为 `rgItems` / `cTotal`（**无 bMore**），解析层不再要求 `rgListings`+`bMore`+`cTotalListings` 三字段齐全——旧实现的「三字段必须齐」正是把 200+eResult=1 判成「登录状态异常」的根因；②分页改**固定 50/页**（请求 25 会 HTTP 400/eResult 8），并加空页/重复页/短页/超长页的停手判定 + `cTotal` 完整性校验；③下架改 `POST /market/actions {m:'CancelSellListing', mp:[id]}`，成功判定只认 `data===1`，接口不认（400/404）回退旧 `/market/removelisting/`，超时/解析失败标记状态未知**不重复提交**；④旧路由 `/market/mylistings` 与它的 HTML 分页接口已 404、旧 DOM 通道全失效 → 新增 `/market/activelistings` **接口驱动面板**（全量收集/筛选/超价标记/批量下架/改价重挂）；⑤库存回库查询补 `more`/`more_start` 翻页，回库物品在后续页也能找到；⑥字段口径对齐上游 3.2.7 实测（`asset.id`=assetid、`asset.amount`=件数、`converted_price/fee` 本钱包口径、`status===1` 在售、`recent_price/market_low` 需同币种）。守卫 `test-v3.4.0-my-listings-api.js`（23 项，含 4 项变异自检） |
| v3.3.0 | 2026-12-05 | **存储用量搬进设置页**（只读）：原 `smeLogStorageStats` 只在启动时往控制台打一行体积诊断，用户看不到。①新增「存储用量」设置分组，逐项列出 `cache` / `KV(IDB 镜像)` / `settings(IDB 镜像)` / `GM` / `localStorage(sme_*)` 的条目数、UTF-8 体积与占比 + 合计，GM ≥ 8 MiB 时给迁移提示；②采集逻辑抽成 `smeCollectStorageStats()`，启动诊断与设置页**共用单源**，避免两套口径漂移；③只读、不新增删除入口（清理仍走「数据管理 → 清除缓存」），「重新统计」只重算不写存储；④零新增请求、零新增 `@connect`。借鉴 `内部借鉴分析文档` |
| v3.2.0 | 2026-12-03 | **不新增功能**，补 v3.1.1 收尾 + 原地改价默认关。①**版本号三处一致**：`const VERSION` 漏改（v3.1.1 只改了 `@version`）→ 12 组旧守卫集体变红，本次修复；②**`@description` 中英一致**：v3.1.1 把中文描述里的「挂单：」整段删了而英文 `Listing:` 段还在，与 项目约定「挂单能力一律保留，别连坐删」冲突，本次补回；③**`@require` 钉版守卫重构**：实测 Greasyfork `/2018690/` 与 jsDelivr `@2788cfb` 两源内容等价（仅结尾换行，md5 `0123a989…` vs `6efd4d11…`），换源本身安全，问题在旧守卫把 `@2788cfb` 写死 → 改为「钉版形态守卫 + 已知钉版白名单守卫 + 联网 MD5 等价核验脚本」，新增 3 项变异自检；④**原地改价默认关**：`relistDirectUpdate` 由 `true` 改 `false`（写操作的接口契约是从 SEE Upgraded 推断的，离线无法实测 Steam 端行为，不该默认对所有用户开启；功能一行未删，用户可手动开启，已手动开过的不受影响）。全量门禁 **14 → 2 组**（剩余 2 组为跨仓既有红）。守卫 `test-v3.2.0-default-off.js`（41 项，含 5 项变异自检） |
| v3.1.0 | 2026-11-29 | 借鉴 SEE Upgraded 7.7.2 四项：①**原地改价优先**——汇总页一键改价重挂与我的挂单页超价重挂改走新市场 `/market/actions` 的 `UpdateSellListingPrice`（同源 cookie 鉴权免 sessionid），**保留排队位**不再下架重挂；失败自动回退原下架+重挂链路；设置开关 `relistDirectUpdate`（默认开）；手机确认单计数提示 + 行内 ⏳待确认徽章与价格就地更新（多语言）；②**服务端费率核验**——`QueryFeeStructure` + `userbillinginfo` 取真实 fee_rate/fee_cap/钱包取整规则，纯计算层 `smeServerListingQuote`/`smeServerQuoteAtAsk`（二分反推），改价前 4 秒超时核验、与本地估算有差异时确认框明示；③**价格快照 60 秒过期守卫**——改价对话框超时点确认被拦截并提示重新取价；④瞬态重试白名单补全（刷新页面/物品服务器类错误）。守卫 `test-v3.1.0-direct-reprice.js`（31 项：14 纯函数 + 10 接线 + 7 变异自检） |
| v3.0.0 | 2026-11-28 | **破坏性变更**：挂单管理浮窗整体移除，移交给原作者独立维护的 [Steam Market Listings Group](https://keylol.com/t1045939-1-1)（RayRoad，MIT）。移除模块本体（`shared/listing-manager.{lib,ui}.js` + 两个 INLINE 块）、接线层（`initListingManager` / `openListingManager` / `cleanupListingManager` / ctx 注入）、全部入口（右侧竖排「挂单」把手 / 我的挂单工具条「挂单管理」按钮 / 设置浮窗与齿轮面板的开关行）、全部 `listingManager*` 设置项（9 项）、以及只服务于该模块的 `fetchInventoryAssetIds` 库存快照接口；**其余逻辑一律保留**（上架汇总 / 超价·低价检测 / 一键改价重挂 / 批量下架 / 跨页下架 / 批量取消求购单 / 我的挂单市场排名 + 看盘·库存·复盘·报价全线）。上游原件归档于 `vendor/steam-market-listings-group/`（钉 `@updateURL` 指向 ScriptCat，油猴可自动跟版）。守卫 `test-v3.0.0-lm-handoff.js`（13 项，含 3 项变异自检），旧的两份挂单管理守卫（v2.14.0 / v2.15.0）随功能一并删除 |
| v2.18.2 | 2026-11-28 | 游戏投入单品明细分页：平台桶上千条目全量渲染导致展开卡死，改 `giPaginate` 纯函数每页 50 行 + 翻页条（‹上一页 / 第 X/Y 页 / 下一页›），页码按游戏记忆、越界收敛、单页不出翻页条；守卫 `test-v2.18.2-gi-detail-paging.js`（6 项，全量回退/越界不收敛两变异翻红） |
| v2.18.1 | 2026-11-28 | 游戏投入展开明细表紧凑布局：根因一=`.sme-gi-detail-row td{padding:0 !important}` 后代选择器把内层表所有 td padding 清零（数字列相贴），改 `> td`；根因二=明细表 width:100% 拉满 + 数字列 width:1% 溢出侵入相邻列，改 width:auto（1025px 容器表宽 707px、数字列间距 18px）；物品名 span max-width:340px 省略号；守卫 `test-v2.18.1-gi-detail-compact.js`（5 项，2 变异翻红） |
| v2.18.0 | 2026-11-28 | 游戏投入逐笔币种分桶：市场历史每行按成交币种显示（₹/¥/$…），此前整批按钱包币种汇总=跨币种混算；现 `mhParseRow` 逐笔检测（`detectCurrencyFromText`+dc 解析），货币芯片可按 USD/CNY/INR 分别统计，旧缓存从 priceText 迁移；表情/个人资料背景（中英变体）与补充包、卡牌统一归入「Steam 平台消费交易」桶，筛选新增「平台消费」，「纯游戏」同步排除；守卫 `test-v2.18.0-gi-currency-platform.js`（12 项） |
| v2.17.1 | 2026-11-28 | 游戏投入表紧凑布局：买/卖/内购六列合并为「金额+笔数/件数」复合列（13→10 列）；`table-layout:fixed` + colgroup 定宽杜绝横向滚动条（Chrome 自动布局 nowrap 列压不缩，隔离实验实测）；单价/总价两列固定宽间距归零；明细表数字列 1% 收紧消除末列前错位空隙；无头 Edge 量测 1025px 容器横向滚动消失、游戏列 212px；守卫 `test-v2.17.1-gi-table-compact.js`（含 2 项变异） |
| v2.17.0 | 2026-11-28 | 游戏投入页双修复：新增筛选 chips（全部 / 纯游戏=剔除补充包与集换式卡牌伪游戏（中英+闪亮变体，单源 `GI_META_GAME_RE`） / 仅内购），统计卡与榜单共用筛选后汇总（`giSummarize` 单源）；`giAggregate` 结果按币种+两侧行数/fetchedAt 缓存，排序/展开/筛选切换不再全量重跑聚合（此前 5000+ 行每次重建 Map 是卡顿根因）；守卫 `test-v2.17.0-gi-filter-perf.js`（过滤/单源汇总/缓存键/版本） |
| v2.16.0 | 2026-11-28 | （补录）游戏投入分析页：按游戏聚合市场买卖 + 账户消费历史内购（`AjaxLoadMoreHistory` 游标分页 + 12h 缓存），总投入/净额/单价·总价最高单品统计卡、五维排序、单品明细展开、多币种分桶；GI-PURE 纯计算层 + 真实消费历史夹具守卫 |
| v2.15.0 | 2026-11-27 | 挂单管理升级（对齐 Steam Market Listings Group 3.1.8）：按物品/按日期/逐笔三种聚合视图；组合筛选（应用·价格口径与区间·挂单天数·同款笔数·日期范围·通常价格参考）+ 六种排序 + 每页 100 行；「分别定价重挂」（按商品分组填到手价、自动回算买方支付、堆叠/待改价整批拒绝）；严格回库核对（每上下文一次库存快照 + instanceid 比对，确认不到就停止该件）；QueryMyListings 富集补上架时间/通常价格/市场最低/待改价；CSV 增两列；31 项守卫（含 4 项变异） |
| v2.14.2 | 2026-11-26 | 设置浮窗布局修复：控件列 `flex:0 0 auto` + `nowrap`（「打开」不再竖排）、信息列 `min-width:0`、说明改 `仅浮窗` 窄标牌、浮窗 340px + border-box + z-index 高于右侧「挂单」把手；新增布局守卫 3 项变异自检 |
| v2.14.1 | 2026-11-26 | 修复挂单管理把「等待确认」挂单当成在售挂单：行解析限定 `#tabContentsMyActiveMarketListingsTable`；待确认数量单独从 `#my_market_listingstoconfirm_number` 读并只在提示里显示；0 笔不再当读取失败；新增 2 项守卫 + 2 项变异 |
| v2.14.0 | 2026-11-26 | 挂单管理收成独立浮窗：右侧竖排「挂单」/ 我的挂单工具条 / 设置三处入口；批量改价（下架+等回库+按新价上架，失败重试 3 次）、批量下架、暂停/停止、行情弹层（7/30/90 天中位 + 成交量）、查排名、CSV 导出；防自己压自己 / 平台底价保护；拆成 `shared/listing-manager.lib.js`（纯逻辑）+ `listing-manager.ui.js`（ctx 注入 UI），主脚本仅接线；29 项守卫（含 4 项变异验证） |
| v2.13.0 | 2026-11-25 | SIH 借鉴 Step 2（写操作扩张）落地：订单深度页「求购余额试算」（只读）；批量取消求购单（开关默认关）；新增收到的报价页匹配，提供快速拒绝与纯收礼接受（开关默认关；带备注/好友关系不确定不接受；不做双向报价自动接受与令牌确认）；纯函数 + 25 项守卫（含 SSA 红线与 8 项流程仿真） |
| v2.12.0 | 2026-11-25 | 价格历史图新增「成交量柱」开关（零新请求）；我的挂单页新增「跨页批量下架」（全分页收集 + 全部/仅超价单 + 按搜索词筛选 + 中途停止 + 429 立即中止/连续失败熔断 + 设置开关 `marketAutoDelist`）；接口异常明确报错；纯函数 + 26 项守卫（含 4 项变异验证与 9 项流程仿真） |
| v2.11.0 | 2026-11-25 | 借鉴 SIH 的 instant-sell protection 新增「防低卖保护」：快速出售/出售多件低于市场参考 30% 红警、15% 橙警；参考价优先最低挂单、缺则用已缓存历史中位价（零新请求）；过期成交参考只提示不硬算；只提示不拦截；纯函数 + 16 项守卫（含变异验证） |
| v2.10.5 | 2026-11-23 | 详情页分析面板移除顶部内嵌、统一底部浮窗；修复 SPA 导航进详情页后价格历史 BadRequest / 订单深度「SSR 无数据」：live SSR 缺详情页特征时抓本页 HTML 解析 valve-ssr-data 快照（按 URL 缓存 5min）统一供给；强制刷新改抓目标变体新鲜 SSR；守卫 22 项 |
| v2.10.4 | 2026-11-23 | 新增「隐藏首页欢迎面板」设置（默认开）：文案叶子定位哈希 class 欢迎面板 + JS 隐藏 + body subtree 防重绘守卫（400ms 节流）；设置关闭即恢复；回溯认 display:none 祖先防过度隐藏；守卫 17 项 |
| v2.10.3 | 2026-11-23 | 新版首页/搜索页入口横条（交易记录分析 + 池子行情）锚定「提供反馈」所在内容宽行（1200px，与游戏筛选块对齐），隐藏反馈按钮及其包装层；重绘补隐藏 + subtree 守卫补插；无反馈行回退页顶宿主；守卫 23 项 |
| v2.10.2 | 2026-11-23 | 新版 React 市场浏览页适配：整行 `<a>` 行适配器（已拥有徽章/池子收录/懒加载 observer）、`JP¥`/`US$` 货币别名（首页换算整页 0、US$ 误用 SGD 汇率）、池子/历史面板兜底宿主 + 重绘守卫（新版首页无 #myMarketTabs）；守卫 23 项 |
| v2.10.0 | 2026-11-22 | 汇率报价箱子表新增「Steam中位¥」折算列（Steam 中位价 × 运行时 Steam 参考汇率，与 BUFF 均价同口径可比，缺锚点显示 —）；交易记录分析窗口「导出」标签页移到最后；FXQ 守卫 6 钉死折算列与表头/单元格/空态列数一致 |
| v2.9.3 | 2026-11-21 | 防假求购检测（借鉴 greasyfork 410137 v2.4.45 实测规则）：求购比例<1 的"诱饵档"只有 1-2 份 → 红警自设假单、3-4 份橙警；纯函数 + fetchCnOrderBook 共享缓存 + 二分到手价；守卫 9 项 |
| v2.9.2 | 2026-11-21 | 远程数据加固：`@require` 钉版 `@2788cfb`（防供应链，守卫 1）/ 比价 ID 索引双 base 回退 jsdelivr+raw、成功置顶（守卫 2/3）/ 删冗余 `@connect`（守卫 4）；新增守卫 8 项 |
| v2.9.1 | 2026-11-20 | 图标重绘为「K 线 + 金红上升曲线」：6 根涨跌蜡烛 + 长弧收尖趋势线 + 蓝紫星空底满天星光；守卫 18 钉死图标形态 |
| v2.9.0 | 2026-11-20 | 库存勾选 → 生成好友交易报价（P1）：勾选模式 / 目标解析 / 方案落盘 smeKv / 打开报价页；**不自动加物品、不发送**（守卫 17 钉死） |
| v2.8.0 | 2026-11-18 | 报价页交易卡参考价（跨脚本事件总线协作，价格口径统一在本脚本） |
| v2.7.1 | 2026-11-18 | 审核修复：跨标签同步死代码 / 记账口径下沉到调用点（4 条路径仍在闸门外）/ 429 只挡不删 / 接线守卫重写为函数体切片 |
| v2.7.0 | 2026-11-18 | STM 借鉴：全局限流补漏（防双重记账）/ 跨脚本事件总线 + dataset 握手 / 盘口策略化定价（SSA）/ 进度可见性 |
| v1.0.0 | — | 初始版本：上架汇总 / 批量下架 / 价格历史 / 订单深度 / 已拥有标识 |
| v1.1.0 | — | 超价低价检测 / 四种定价算法 / 一键重新上架 / 手续费计算 |
| v1.2.0 | — | 库存缓存健壮性（会话级验证 / Map 序列化 / 请求队列限流） |
| v1.2.1 | — | 修复价格历史缓存 Date 序列化 / item_nameid 异步重试 |
| v1.2.2 | — | 修复新版 React 页面订单深度 / 多处价格单位 Bug / 蜡烛图图标 |
| v1.3.0 | — | 集成 Steam Economy Enhancer 核心能力（我的挂单页 / 库存页 / 交易报价页 / 货币取整） |
| v1.3.1 | — | 修复 renderContext.queryData 订单提取 / 圆环箭头新图标 |
| v1.3.2 | — | 修复库存批量出售跨游戏误计数 / 堆叠物品数量 |
| v1.3.3 | — | 修复品类筛选隐藏物品误收集 / 欧洲价格格式解析 100 倍错误 |
| v1.3.4 | — | 修复批量出售价格缩小 100 倍严重 Bug（钱包货币缓存回退值） |
| v1.3.6 | — | 重新上架深度优化（6 级 sessionid 回退 / assetid 重获取 / 自定义改价） |
| v1.4.0 | 2026-08-11 | 新增补充包制作器页面（利润计算 / 批量做包 / 卡牌均价） |
| v1.4.3 | — | 补充包英文名解析 / 市场链接修正 / 表格图标化 |
| v1.4.4 | — | 补充包 UI 改版：纯图标操作按钮 / 游戏横版封面多 CDN 回退链 |
| v1.4.5 | — | 新增库存页自主定价快速出售（突破定价限制 / 多模式 / 批量分组定价） |
| v1.4.6 | — | 新增我的挂单市场顺序跟踪（新版 React 市场页精确排名） |
| v1.4.7 | — | 订单深度增强：全量多档直方图 / 税后到手 / 累计分布 / 档数可调 |
| v1.4.8 | — | 修复市场顺序跟踪限流导致页面在售列表消失的严重性能问题 |
| v1.4.9 | 2026-10-11 | 新增参考货币换算 / 设置面板双列分组改版 / 价格解析增强 |
| v1.5.0 | 2026-10-12 | 新增市场物品页显示更多价格（新版 React 页 Hook 注入 / 行数可调） |
| **v2.0.0** | **2026-11-01** | **全面适配 Steam 新版 React 市场页：SSR 数据层重写 + 4 个静默故障修复 + 货币映射单一事实源 + 存储统一 IndexedDB + 价格提醒 + 新定价口径** |
| **v2.0.1** | **2026-11-01** | **新增「全库存浮盈浮亏」与「交易冷却可视化」（仪表浮窗两个新页签）+ 库存页/物品页冷却角标** |
| **v2.0.2** | **2026-11-05** | **新增汇率报价参考面板：美金卡报价对照 Steam 参考价与即期牌价 + 一组 CS2 武器箱的美元买家价相对 BUFF 在售价给出箱子净汇率** |
| **v2.1.0** | **2026-11-05** | **价格提醒新增波动率标注（近 30 天中位价的变异系数 + 趋势拟合），低波动物品的史低/降价提醒更可信** |
| **v2.2.0** | **2026-11-06** | **汇率报价面板提准：「Steam 参考价」改实测反推（第三方表低估 0.78%）+ 篮子两侧改稳健统计量 + 不确定度标注 + 锚点分歧提示 + 手动购汇成本锚 + 常驻汇率徽标；旧汇率层收敛到共享 FxCore（同页不再有两个汇率）** |
| **v2.2.1** | **2026-11-07** | **静默故障修复：7 处只写不读的持久化 + 交易冷却限制表不落盘 + 交易记录缓存超限被静默丢弃 + `'use strict'` 一直未生效 + 每次加载拉 5 个游戏库存 + 库存 429 短间隔重试；新增 8 条守卫** |
| **v2.2.2** | **2026-11-07** | **汇率报价的箱子列表默认显示中文名（可切回英文），行首带箱子图标** |
| **v2.2.3** | **2026-11-08** | **`@description` 改为「核心功能 + 使用场景」精简版，移除内嵌更新日志（改由本文档 + `CHANGELOG.md` 承载）；功能无改动** |
| **v2.2.4** | **2026-11-11** | **挂刀比价：悠悠有品「在售」列改用真实在售数（原为 `prices.length` 假数，最多 10）+ 新增「平台标 Steam 价」与背离提示 + 两平台价格解析从 `parseFloat` 换成严格解析器（价格字段实为字符串）；零额外请求** |
| **v2.2.5** | **2026-11-15** | **修复常驻汇率徽标在右下角不显示（样式未注入 / 重复节点直接 return null / 拖拽坐标越界 / 层级不足）+ 右下角三层浮层互让位 + 我的市场顺序在本人无挂单时不再显示错误提示 + 参考 SEE 新增「出售所有箱子」** |
| **v2.3.0** | **2026-11-17** | **参考 cn-sell 吸收三处算法/范式：盘口档位严格校验（脏档位丢弃降级）+ 反推收款价改二分收敛（替换 10 次迭代逼近）+ 异步回填快照防覆盖；P0 实测裁决 item_nameid 仍可用（带 bMarketOptOut cookie）并修复 histogram 尾斜杠恒 400 的隐藏 bug** |
| **v2.4.0** | **2026-11-17** | **P2 新功能「国区真实盘口」：订单深度显示 CNY 真实五档（默认关、按需请求、缓存 1 分钟）+「按国区最低价锚定定价」把国区价反推本币收款价（泛化全币种）；守卫 2 允许区扩展到国区取数函数** |
| **v2.4.1** | **2026-11-17** | **修复国区盘口取数失效：fetch 禁改 Cookie 头被浏览器静默丢弃 → listing 页改走 GM 层真实携带；锚定定价补齐钱包上下限（market_minimum / trade_max_balance）；守卫 16 固化教训（含变异自检）** |
| **v2.5.0** | **2026-11-17** | **P3 新功能「国区溢价率标注」：盘口下方显示国区最低价相对本币市场（含汇率）的溢价百分比，>0 国区更贵 / <0 国区更便宜；缺锚点（无在售/缺汇率）如实标注「无法计算」绝不硬算；纯计算函数进测试切出区 + 守卫 16 接线断言** |
| **v2.6.0** | **2026-11-17** | **UI 重排：①「国区盘口」与「挂刀比价」合并成一个「盘口比价」页（国区盘口原来压在订单深度最底、上面盖着最多 169 档买盘，是全页最难看到的一块）；② 订单簿改「固定高度 + 内部滚动」，面板不再被上百档撑到几千像素高；③ 国区盘口开关上移到区块标题行（页内直接开/关），Tab 恒存在不再按 CS2/DOTA2 条件挂载** |
| v1.6.x~v1.8.0 | — | 交易记录汇总导出 / 隐藏 Beta 公告 / 我的池子行情（详见 `CHANGELOG.md` 与 `CHANGELOG.md`） |
| v1.9.0 | 2026-10-28 | 新增跨平台挂刀比价（CS2/DOTA2 详情页 BUFF/悠悠有品比例 + 转平台到手对比 + 池子挂刀列扫描） |
| v1.9.1 | 2026-10-28 | 修复缓存配额处理逻辑写反导致的价格缓存无声失效 |
| v1.9.2 | 2026-10-28 | 修复详情页比价恒显「无映射」：Steam 把详情页 URL 302 成哈希 slug，改从 SSR 取规范 market_hash_name |

> 注：v1.4.1 / v1.4.2 未单独发布；仓库中 `steam-market-enhancer-1.4.6.user.js` 文件内为 `@version 1.4.7`（含 v1.4.6 + v1.4.7 两批改动）。

---

## v3.10.4（2026-12-29）· 修复库存工具栏锚点选择 + 版本号对齐

- **修复**：新版库存页的批量操作工具栏插入锚点改为优先取 `#inventories`，取不到再依次回退 `.inventory_ctn` / `.filter_ctn` / `.games_list_tab_ctn`（此前只看后三者，在新版页面结构下可能整体不显示）。
- **同步**：`const VERSION` 与 `@version` 对齐到 `3.10.4`——上一次提交只升了脚本头部的 `@version`，内部常量仍停在 `3.10.3`，导致版本三处一致的守卫集体翻红。

---

## v3.10.3（2026-12-28）· 批量操作按钮 3 列紧凑排布 + 轮廓质感 + 频次排序

- **每行 3 列**：`.sme-inv-actions` 固定 `repeat(3,minmax(0,1fr))`，删除 `@container` 5 列规则与容器查询。
- **紧凑**：toolbar gap 8→6、padding 10/12→8/10；按钮 padding 6/10→4/6、gap 5→4、图标 13→12px，按钮高度约 31→26px。
- **轮廓质感**：按钮使用纵向渐变底色、`inset` 顶部高光 + 底部内阴影 + 外投影 + 文字阴影；hover 加强边框/柔光，active 下沉 1px；危险按钮同步红色渐变。
- **频次排序**：按日常使用频次将高频入口前置、破坏性与低频入口后置——
  1. 出售选中 / 出售所有卡牌 / 出售重复物品
  2. 出售所有箱子 / 出售所有物品 / 出售多个
  3. 发起报价 / 选中转宝石 / 加入池子
- 守卫：`test-v2.9.0-trade-plan.js` 钉住固定 3 列、按钮轮廓阴影与 9 个按钮的顺序。

## v3.10.2（2026-12-28）· 库存页批量操作栏布局重构

- **问题分析**：旧 `.sme-inv-toolbar` 是一个 flex-wrap 大容器，标题「批量操作」作为普通子项占掉首行一个按钮位，按钮宽度随文字长短参差，进度条与状态又在末尾和按钮抢换行位置；窄列下退化成多行零碎排布。
- **边框标题**：改为 `<fieldset class="sme-inv-toolbar">` + `<legend class="sme-inv-toolbar-title">`，标题直接压在边框线上，不参与内部 flex/grid 布局。
- **按钮网格**：按钮收进 `.sme-inv-actions` 独立 CSS Grid（基础 `repeat(auto-fill,minmax(150px,1fr))`，`.sme-inv-toolbar` 设 `container-type:inline-size`，`@container (min-width:760px)` 固定 5 列）；按钮 `width:100%;justify-content:center`，等宽居中。
- **独立底行**：进度条 + 状态收进 `.sme-inv-footer` 固定独占底行，不再挤压按钮。
- **sctl 真机量测**：520px 库存主列下 9 个可见按钮 3×3 排布、工具栏高度 250.6→171.6px；宽列 ≥760px 走 5 列（9 按钮 2 行）。
- 守卫：`test-v2.9.0-trade-plan.js` 增加 fieldset/legend、actions 网格、footer 底行、容器列数断言。

## v3.10.1（2026-12-28）· 修复 /id/xxx/inventory 跳转后「出售选中」不可用

- **现场**：sctl 真机打开 `https://steamcommunity.com/my/inventory`，Steam 302 到 `/id/<vanity>/inventory`；页面 `g_ActiveInventory.m_steamid` 与 `g_steamID` 都有值，但 `UserYou.m_steamid` 为 `undefined`、`g_rgProfileData` 缺失。点击「出售选中」弹「只能在「我的库存」里勾选出售」。
- **根因**：`isOwnInventory()` 只把 `/my/inventory` 当本人；跳转页落到 `UserYou.m_steamid` / `g_rgProfileData.steamid` 分支均为空 → 返回 false。另 `g_rgProfileData.steamid === inv.m_steamid` 也不能证明是本人（别人主页同样相等）。
- **修复**：当前用户取 `UserYou.m_steamid` → `g_steamID` 兜底，与 `g_ActiveInventory.m_steamid` 比对；补 `/profiles/<id>/inventory` 路径兜底；移除错误的 `g_rgProfileData` 回退。
- **连带修复**：① 页面同时存在多个 `.inventory_ctn`（隐藏的 753 容器排最前），旧 `hookItemSelection()` 只绑 `querySelector` 命中的第一个 → 可见容器点击无反应；改 document 级捕获委托（限定 `.inventory_ctn .item`）。② `h()` 对 `disabled: false` 落到 `setAttribute` 生成 `disabled="false"`（HTML 布尔属性仍禁用）→ 已选物品后底栏「出售选中」仍点不动；布尔属性改为真值设空值、假值移除。
- **验证**：`test-v2.9.0-trade-plan.js` 新增 `/id`、`/profiles` 行为用例与钩子接线；`test-v3.8.0-sim-borrow.js` 钉住布尔属性处理；sctl 真机复测：`/id/<vanity>/inventory` 点击「出售选中」进入勾选 → 选 1 件 → 底栏按钮可点 → 打开「出售选中物品 — 定价确认」对话框。

## v3.10.0（2026-12-22）· 卡牌卖卡服务增强（参考 steam-card-seller v12）

参考 steam-card-seller v12（集换式卡牌按最高求购价出售）的卖卡护栏口径，补齐卡牌批量出售场景：

- **卡牌默认按最高求购价**：「出售所有卡牌」的定价对话框默认选中 `instant`（最高买单即时成交）并显示提示；其它入口默认 `match` 不变。
- **试卖 3 张**：对话框新增「试卖 3 张」按钮，只卖前 3 件验证价格与登录态；与确认出售共用逐行改价/最低到手价校验，非法价同样禁用。
- **卡牌节流 2.6–4.2 秒**：卡牌上架间隔 2600ms + 0–1600ms 随机抖动；其它物品保持 1000–1500ms。
- **连续失败熔断**：连续失败 3 次自动停止整批（成功即清零，跳过不计失败），与会话失效、提交结果未知熔断和停止按钮并存。
- **验证**：`node test/run-all.js`；新守卫 `test-v3.10.0-card-sell.js`（纯函数 + 接线 + 变异自检）。

## v3.9.0（2026-12-19）· SIM v1.3 借鉴包：逐行改价 + 搜索扫描提速 + 失败不丢件

参考 GitHub [azurer0xy/SIM-steam-inventory-manager](https://github.com/azurer0xy/SIM-steam-inventory-manager) v1.3（内部迭代至 v1.9；MIT 思路参考，非代码复制）。v3.8.0 已对齐分层 TTL/软失败语义/可中止/精确压价，本次只补剩余差距面：

- **确认窗逐行改价**：`showBatchSellDialog` 新增同名合并行（appid|hash 分组，含堆叠件数）：名称/×N/最低卖单/−/输入框/+/到手价。留空=自动定价；非法输入标红（`sme-row-invalid`）并禁用确认，toast 明示，**绝不静默回退**（SIM plan overrides 语义）。确认时收集 overrides（买家价→到手价取 max(…,1)）传 `batchSell` 第 6 参，override 优先于模式定价，最低到手价护栏仍生效。
- **± 跨手续费空档步进**：`smeRowStepBuyer` 在到手价空间 ±1 分再用 `priceIncludingFees` 映射回买家价——手续费取整死区（如 amountOf(19)=21、amountOf(20)=23，买家价 22 无效）天然跳过；空输入以标签最低价做起点，到手价 <1 分拒绝。
- **标签搜索扫描**：`fetchInvPriceForLabel` 尾部改 `smeLabelScanOrFetch`（800ms 收集窗口）；同 appid 待取价 ≥8 件走 `smeRunLabelScan`：`search/render/?norender=1&count=100&sort_column=popular&sort_dir=desc`，最多 8 页，单页命中≤3 或剩余≤3 早停；命中写缓存（含持久层），无命中绝不判 noMarket，剩余件交回逐件链路；新通道 `smeChInvSearch`（900ms 后置节流，`bookkeep:false` 防双重记账），429 只关扫描不熔断；SPA cleanup 代次递增 + 清收集窗口，旧结果不落账。纯层：`smeNormHashName`（NFC+空白折叠+小写）/`smeScanMatchRows`/`smeScanShouldStop`。
- **预取队尾重试**：队列元素改 `{appid,hashName,key,tries}`，失败/错误件 `tries<2` 队尾重排；成功才 `smeBatchRowFill` 刷新行（手动改价行不被覆盖）。
- **续抓剩余 N**：工具栏 `#sme_resume_price_btn`（有失败标签才显示），只重抓 `.sme-inv-price.sme-na` 错误件；批量进行中拒绝；IO 回调与缓存命中后刷新计数。
- **解析边界审计**：现有 `parsePriceToCents`/`detectCurrencyFromText` 通过全部夹具（$1.5→150、1,5 dc→150、JP¥1,234→123400、1.234,56 dc→123456 等），无需修码，夹具钉死防回归。
- **明确不借鉴**：多平台现金底价（Skinport/CSGO/Waxpeer，现金价低于钱包价会系统性低卖）；orderbook 70ms 自适应间隔（62s/100 全局闸门封顶，收益有限）；多标签租约（本版未选）。
- 纯计算层切片标记 `// ===== v3.9.0 SIM 借鉴纯计算层开始/结束 =====`；守卫 `test-v3.9.0-sim-v13.js`（36 项：8 纯函数 + 4 解析夹具 + 13 接线 + 11 变异自检），已登记 `run-all.js`；`test-v2.13.2` 预取断言同步队列形态。

## v3.8.0（2026-12-19）· SIM 借鉴包：出售引擎护栏 + 取价提速 + 出售选中

借鉴 SIM - Steam Inventory Manager v1.2.0（`engine.js`，MIT 思路参考，非代码复制；在线 demo princey.cn/steam-inventory）。市场增强已有的费率引擎/服务端核验/限流闸门/错误不缓存不弱于 SIM，本次只补差距面：

- **出售引擎护栏（batchSell 重写）**：
  - 工具栏「停止」按钮（批量进行中才显示、永不禁用）+ `smeBatchSleep` 200ms 粒度可中断睡眠——点停止立即生效，不用等完 30–45s 限流退避（SIM abortInRetry）；已上架的不会撤回。
  - 会话失效类致命错误（`smeIsFatalSellError`，session mismatch/未登录等中英标记）立即熔断整批，剩余计「跳过」；网络/超时（`smeIsUnknownOutcomeError`）=提交结果未知，**绝不自动重发**，熔断并提示核对市场挂单记录（防重复上架）。
  - 需手机/邮件确认的上架计「待确认」不计成功（`smeSellConfirmation`），结束额外 toast 提醒去确认；快速出售面板同步如实告知。限流瞬态错误重试 1→3 次（30–45s 退避保留）；无市场价/低于底线的物品计跳过。
- **orderbook 轻量端点主路径**：`fetchInvOrderBookLite` 请求 `/market/orderbook/?q=Load&qp=[appid,name]`，一次 JSON 拿最低卖+最高买（整数最小单位，免本地化字符串解析），替代 priceoverview + listing 整页 SSR 两请求；走现有加急/普通限流通道（bookkeep 逃生防双重记账）；软失败/畸形应答不缓存，`fetchInventoryOrderBook` 自动回退 v2.13.2 并行旧链。解析单源 `smeParseOrderBookLite`：顶层 success:false 不算「明确无数据」（限流软失败也长这样），只有 200+success+内层 success+最低卖=0 才是权威无挂单。
- **报价新鲜度 + 分层缓存**：出售路径 6 处调用（快速出售盘口/批量回退价/instant/match‖undercut/对话框预取/首件建议价）全部带 `SME_SELL_QUOTE_TTL`（5 分钟），过期重抓，绝不拿 24h 陈旧价上架；标签展示仍 24h。priceoverview success 但无任何挂单 = 权威「无市场价」缓存 30 分钟（`SME_NO_MARKET_TTL`，持久层 `nm` 标记），不再反复重抓；软失败仍不缓存。持久条目新增 `ts/buy/nm` 字段，lite 与 priceoverview 共享同一缓存。
- **精确压价（四处对齐）**：`smeUndercutReceived` 目标买家价=最低卖-1分，二分求「买家价≥目标」的最小到手价——手续费跳档处旧「到手价-1分」会让买家价一下掉 2 分（多压价）。批量定价/快速出售面板/多件对话框/多件出售页定价增强全部换用；不可行时回退匹配价。对话框文案改「精确压价（买家价=最低卖-1分）」。
- **最低到手价护栏**：批量定价对话框新增「最低到手价」输入（留空不限），`batchSell` 第 5 参 `minReceivedCents`，算出的到手价低于底线跳过不上架。
- **出售选中**：勾选模式泛化 `invSelPurpose`（'trade'‖'sell'，互斥）；出售勾选允许堆叠（sellItem 带 amount）、只要求可上架；报价勾选的拒堆叠/拒不可交易限制保留。工具栏新按钮「出售选中」+ 底栏主按钮按用途切换；`openSellSelectedDialog` 按 id 现查重建物品（翻页后失效件提示跳过），复用批量定价对话框，确认后自动退出勾选。
- 纯计算层（`smeQuoteFresh/smeIsFatalSellError/smeIsUnknownOutcomeError/smeSellConfirmation/smeUndercutReceived/smeParseOrderBookLite`）带切片标记，可整段 vm 加载测试。
- 守卫：`test-v3.8.0-sim-borrow.js`（34 项：14 纯函数 + 10 接线守卫 + 10 变异自检），已登记 `run-all.js`。

## v3.7.3（2026-12-15）· 修复交易索引缓存被丢弃（sctl 真机）

- **根因**：Steam 页面显示的记录 = React 自渲染（脚本读不到），导出用的是脚本自身 `QueryMyHistory` 索引 `mhState.rows`。该索引 5286 条约 3.7MB，被 `cache.set` 遗留的 GM 时代 2MB 单条守卫每次 `_remove`；底层自 v2.0.0 起是 IndexedDB，本无此限。刷新即 `rows=0` → 导出提示重抓。
- **改动**：`CACHE_MAX_ITEM_BYTES` 2MB→16MB、`CACHE_MAX_BYTES` 4MB→32MB（IDB 预算，非 GM 放宽）；LRU 淘汰、TTL（未完成 7 天 / 已完成 12h）保留；注释补齐来龙去脉。
- 守卫：`test-v3.7.3-index-cache.js`（预算 + IDB 注释 + LRU 保留 + mhSaveCache 接线 + 版本四处 + 变异自检）。

## v3.7.2（2026-12-15）· 修复新历史页导出汇总币种标错（sctl 真机）

- **根因**：真机导出 5286 条后校验 xlsx，明细逐行是 INR、汇总却写 `币种=USD`。新版 React `/market/history` 没有 `market/orderbook` 查询，`smeSsrWallet()` 读不到币种；钱包数据实际在 SSR `queryData` 的 `CurrentUserWalletDetails`（`currency_code:24`=INR、`formatted_balance:₹814.22`），`getWalletInfo()` 于是兜底 USD。
- **改动**：`smeSsrWallet()` 补读 `CurrentUserWalletDetails.currency_code` / `wallet_country_code`（orderbook 更精确时仍覆盖）；`mhToXlsx()` 的合计行与汇总币种改取明细主币种（`r.currency` 众数），跨币种各行仍保留自身币种。
- 守卫：`test-v3.7.2-wallet-currency.js`（SSR 纯函数 + XLSX 接线 + 2 项变异自检）。

## v3.7.1（2026-12-15）· 修复新版历史页导出入口（sctl 真机）

- **根因**：v3.7.0 的抓取/导出逻辑没问题，但入口断了。真机打开 `/market/history` 时 `Page type: mylistings`、`initMarketHistoryPanel()` 因只接受 `browse` 直接返回，工具条与 `QueryMyHistory` 请求都不出现；旧入口 `/market/myhistory` 已 404，功能等于不可用。
- **改动**：`detectPageType()` 把 `/market/history` 独立为 `markethistory`（`mylistings` 只保留 `activelistings`/`buyorders`）；`initMarketHistoryPanel()` 放行新类型；首屏初始化与 SPA `handleURLChange()` 两处接线。面板走 `#CommunityTemplate` 兜底宿主，不依赖新版 React 的不稳定 class。
- 守卫：`test-v3.7.1-history-route.js`（路由纯函数 + 接线 + 变异自检）。

## v3.7.0（2026-12-15）· 交易记录导出升级：真 .xlsx + 新版历史接口

- **背景**：实测 `/market/myhistory/render/` 已 404（未登录请求返回 404，新版 `/market/actions?q=QueryMyHistory` 返回 401，说明接口仍存在）；v3.6.0 及更早的交易记录抓取依赖旧接口，导出拿不到新数据。参考 ScriptCat 9644 v2.6.0 的 2026-12 接口实测口径改造。
- **接口层**：新增 `mhFetchActionsPage` / `mhParseActionsResponse` / `mhNormalizeActionsEvent`，优先 `QueryMyHistory`，每页 100 条、起点 50 对齐；同时认 `rgItems/cTotal`（新）与 `rgEvents/bMore`（过渡）；`purchase.received_amount` = 卖出、`paid_amount` = 买入，上架/取消不建行；毫秒时间戳直接落库，不再用「当天正午」覆盖时分秒。eResult 3/5/15/21 明确报会话失效；404 / 结构不认 / 起点不对齐自动降级旧接口，限流退避与断点续传保留。
- **导出层**：新增 `xlsx` 格式，零依赖 ZIP(store) + SpreadsheetML，不新增 `@require` / `@connect`。Sheet1「交易明细」18 列与原 CSV 同序 + 合计行，冻结表头、自动筛选、金额/日期数字格式；Sheet2「汇总」含导出时间 / 笔数 / 收支 / 手续费 / 净收益 / ROI + 按物品 Top 50。格式下拉、设置默认值、导出面板三处同步；二进制下载不再拼 `charset=utf-8`。
- **兼容**：CSV/TSV/JSON/Markdown 字段与顺序不变；缓存结构未变；新接口需要登录态。
- 守卫：`test-v3.7.0-history-xlsx.js`（新接口解析 + XLSX 结构 + 接线 + 变异自检）。

## v3.6.0（2026-12-12）· 合并社区补丁（交易报价汇总 + 交易栏价格标签 + 货币格式化修复）

> **补丁作者：gyq180** —— ScriptCat 反馈
> [#2309](https://scriptcat.org/zh-CN/script-show-page/7378/issue/2309)，
> 补丁仓库 <https://github.com/gyq180/steam-market-enhancer-patch>
> （基线 3.5.0 / 补丁 3.5.0-patch3，沿用 MIT）。感谢贡献！

### 功能增强（来自补丁）

1. **交易报价页双方价值汇总**：新建交易页展示双方物品清单、各自总价值与差额对比
   （我方多付 / 对方多付 / 双方价值相等）。件数按交易栏实际物品统计（每件 +1，
   与能否取到价无关）；金额复用格子上已贴出的价格标签，取不到价的物品不计金额。
   锚点解析 `resolveTradeAnchor` 以 SEE 原版 nth-child 选择器优先，逐级兜底到本页实测容器。
2. **交易栏物品常驻价格标签**：价格直接贴在交易物品格子底部（`.sme-trade-price`），
   不再需要悬停看悬浮窗；配色对齐库存标签，无价格 / 不可上架时显示占位「—」。
   取价复用内部 `fetchInvPriceOverview`（命中 24h 缓存则零请求）。
3. **库存页价格标签错行修复**：`.sme-inv-price` 原为普通块级元素，插在物品图后会多占一行、
   把格子撑高、价格挤到物品下方；改为绝对定位贴在格子底部，物品容器为 `static` 时兜底补 `relative`。

### BUG 修复（来自补丁）

- **货币格式化尾随数字代码**：`formatCents` / `alMoney` / `getCurrencySymbol` / `formatCentsStr`
  把数字币种代码（如 `1`=USD）直接传给原生 `v_currencyformat`，而该函数按**字符串**代码
  （`USD`）查 `g_rgCurrencyData`；数字查表落空后 fallback 会把原始数字拼到金额后面，
  表现为价格尾随一个 `1`（如 `0.11 1`，应为 `$0.11`）。
  现改为传参前先归一为字符串代码（`normalizeCurrencyCode`），
  缓存命中时按美分用修好的 `formatCents` 重新格式化展示文本。

### 评审修正（本次合并时补的）

1. **`formatCents` 补 `code` 守卫**：补丁在 `alMoney` 里加了「拿不到代码就不碰原生函数」，
   `formatCents` 却漏了 —— 传 `undefined` 同样查表落空，会把 `undefined` 拼到金额后。
2. **汇总金额优先读标签上的原始分值**（`dataset.cents`）：不再走「格式化文本 →
   `parsePriceToCents` 反解」，逗号小数位币种（EUR 等）反解会有取整误差；
   老标签无该属性时才回退解析文本。
3. **汇总面板内容未变时保留原节点**：面板是 `user-select:text` 可被选中复制的，
   原实现每次 observer 回调都 remove + 重建，会把用户的选中态清掉。
4. **删除 `tradeRunToken` 死代码**：取价已改为「标签异步贴出、汇总同步读标签」，
   全程无 `await`，令牌不可能变化；同批清理 `sumTradeOfferAssets` 上方过时的重复 JSDoc。

### 验证

- `node test/test-v3.6.0-community-patch.js`：47 项全绿（含 5 项变异自检）。
- `node test/run-all.js`：全绿。

未改动取价通道、汇率换算与库存主体等核心模块；交易路径仍保持实时 `priceoverview`
（不读 steam.tools 参考价库，与 v3.5.0 口径一致）。

---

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
`/market/activelistings` + `QueryMyListings`（查询）与 `CancelSellListing`（下架）。
本版按新契约重写数据层，并把新版页面接回来。

**接口变动（实测 + 官方 SSR bundle 取证）**

| 项 | 旧 | 新 |
|---|---|---|
| 查询 | `QueryMyListings` 返 `rgListings` / `bMore` / `cTotalListings` | 返 `rgItems` / `cTotal`，**无 bMore** |
| 分页 | 首批 50、后续 25 条 | **固定 50 条**（起始 50 + 请求 25 → HTTP 400 / eResult 8） |
| 下架 | `POST /market/removelisting/{id}`（表单带 sessionid） | `POST /market/actions` `{m:'CancelSellListing', mp:[id]}`，成功 = `data === 1` |
| 页面 | `/market/mylistings` + `#my_market_selllistings` DOM | `/market/activelistings`（React，旧 DOM 全无） |

- **解析层不再「猜字段」**：新旧两套形状都认，且**不要求 bMore/cTotalListings 同时存在**。
- **分页停手规则**：空页 / 重复页 / 异常短页 / 超长页一律报错停手（静默当「到底了」= 漏件）；
  `cTotal` 校验「唯一挂单数 == 总数」，加载期间总数变化则提示刷新。
- **下架通道**：新增设置「下架走新版接口」（`delistViaActions`，默认开）。接口层不认（HTTP 400/404）
  时才回退旧接口；超时/响应无法解析属「状态未知」，直接报错交给用户核对，**不重复提交**。
- **新版挂单页面板**：旧 DOM 模块在新页失效 → 改为接口驱动自建面板（全量收集 → 筛选/超价标记 →
  批量下架 / 改价重挂），不依赖官方 class 哈希，因此不需要「行 → listingid」映射。
- **库存回库查询**：按 `more` / `more_start` 翻完旧库存接口再按 classid 找 assetid。
- **字段口径**（对齐上游 Steam Market Listings Group 3.2.7）：本钱包口径优先 `converted_price`/`converted_fee`；
  `asset.id` 才是 assetid、`asset.amount` 是件数、`status===1` 才算在售（17 = 待手机确认）；
  `recent_price`/`market_low` 需 `recent_price_currency` 与挂单币种一致才采用。
- **已知边界**：`CancelSellListing` 为只读核对官方前端代码 + 文章记录，**未在真实登录环境提交下架实测**；
  若接口参数再变，会明确报错并回退旧通道，不会静默成功。

## v3.3.0（2026-12-05）· 存储用量搬进设置页

把启动时只在控制台输出的存储体积诊断搬进设置面板，做成**只读**仪表。

- **新增「存储用量」设置分组**：逐项列出 `cache` / `KV(IDB 镜像)` / `settings(IDB 镜像)` / `GM` / `localStorage(sme_*)` 的条目数、UTF-8 体积与占比，末尾给合计；GM 占用 ≥ 8 MiB 时给出迁移提示（与原控制台告警同口径）。
- **口径单源**：把原 `smeLogStorageStats` 的采集逻辑抽成 `smeCollectStorageStats()`，启动诊断与设置页共用同一份实现。
- **只读**：不新增任何删除入口，清理仍走「数据管理 → 清除缓存」；「重新统计」只重算、不写存储。
- **零新增请求 / 零新增权限**：未新增 `@connect` 或网络请求。

借鉴来源：`内部借鉴分析文档`（Steam Plus 的「存储用量仪表」）。

## v3.2.0（2026-12-03）· 补 v3.1.1 收尾 + 原地改价改为默认关

本版本**不新增功能**。v3.1.1 的改动被夹带在不相干的 commit 里，收尾没做干净，遗留 5 处（版本常量、描述中英不一致、钉版守卫写死、README/UPDATE 版本漂移）；同时把一个**未经真实环境验证的写操作**从「默认开」改成「默认关」。

完整说明见 [CHANGELOG.md](CHANGELOG.md)（v3.2.0. 章节）。要点：

- **版本号三处一致**：`const VERSION` `'3.1.0'` → `'3.2.0'`（`@version` 同）。v3.1.1 只改了 `@version` → **12 组旧守卫集体变红**，本次修复。
- **`@description` 中英一致**：补回被 v3.1.1 删掉的中文「挂单：…」段（英文 `Listing:` 段一直都在）。与 项目约定「市场增强自有的挂单能力一律保留，别连坐删」对齐。守卫 15 仍通过（未内嵌更新日志、长度 ≤ 1200）。
- **`@require` 钉版守卫重构**：实测 Greasyfork `/scripts/608556/2018690/` 与 jsDelivr `@2788cfb` **内容等价**（仅结尾换行，md5 `0123a989…` vs `6efd4d11…`），换源本身不破坏供应链纪律；问题是旧守卫把 `@2788cfb` 写死。改为：
  - 守卫 1（离线）钉版**形态**：禁 `@main`/`@latest`/`@master`；jsDelivr 必须 `@<commit>`；Greasyfork 必须带纯数字版本号段；
  - 守卫 1b（离线）**已知钉版白名单**：换源必须显式更新清单；
  - `test/verify-require-pinning.live.js`（**联网**，按需跑）实拉两源比对 MD5；
  - 新增 3 项变异自检。
- **原地改价默认关**：`relistDirectUpdate` `true` → `false`。理由：它的 API 契约（`m`/`mp`、`currency+2000`、双成功码）是从 SEE Upgraded 7.7.2 **推断**的，登录态写操作离线无法实测，31 项守卫证明的是控制流而非 Steam 端行为；默认开等于所有用户都在跑未验证的写路径，与 v2.13.0 起「写操作一律默认关」的纪律冲突。**功能一行未删**，用户可手动开启；已手动开过的不受影响。
- **门禁**：全量失败组 **14 → 2**；剩余 2 组为跨仓既有红（`inline-sync` / `lm-handoff`），与本次无关。

---

## v3.1.0（2026-11-29）· 原地改价优先 + 服务端费率核验（借鉴 SEE Upgraded 7.7.2）

参考 [Steam Economy Enhancer Upgraded](https://greasyfork.org/scripts/607638) 7.7.2 的新市场写操作范式，把「改价 = 下架 + 重挂」升级为「改价 = 原地改价，失败才回退」：

- **原地改价优先**（`relistDirectUpdate`，默认开）：新市场 `/market/actions` 端点（`x-valve-request-type: mutationAction` 头 + JSON `{m, mp}` 体，同源 cookie 鉴权**免 sessionid**）调用 `UpdateSellListingPrice`，mp=[listingid, 卖家到手分, 币种+2000]；成功判定 `eResult===1 && eUpdateResult===1` 双校验。**保留排队位**——不再下架回库重挂，改价即时生效。接入两条流程：汇总页 `handleRelist` 与我的挂单页 `onRelistOverpricedMyListings`；任何失败（接口拒绝/网络异常/旧版页面）自动回退原「下架 + 等回库 + 重挂」链路，行为不劣于旧版。
- **手机确认单处理**：`bRequiresConfirmation` 返回时计入「待确认」数并在完成文案提示；我的挂单页行内打 ⏳待确认徽章（`markMyListingPendingConfirm`），直改成功的行就地更新价格（`updateMyListingRowPrice`，多语言「你将收到/You will receive/…」前缀保留）并移除超价标记。
- **服务端费率核验**：新增 `fetchUserBillingInfo`（会话缓存）与 `fetchServerFeeStructure`（`QueryFeeStructure`，按 appid:currency 缓存、失败负缓存 10 分钟）；纯计算层 `smeServerListingQuote`（fee_rate + fee_cap 封顶 + wallet_market_minimum/currency_increment 取整）与 `smeServerQuoteAtAsk`（二分反推买家价）。汇总页改价前以 4 秒超时竞速取服务端报价，与本地估算有差异时确认框明示差额，不盲改。
- **价格快照 60 秒过期守卫**：`showPriceDialog` 记录打开时刻，超 60 秒点确认被拦截并提示重新取价（防拿过期盘口改价）；对话框内明示「价格快照 60 秒内有效」。
- **瞬态重试白名单补全**：`RETRY_MSG_RE` 增补「刷新页面 / refresh the page and try again / 物品服务器 / item server」类瞬态错误。
- 守卫：`test/test-v3.1.0-direct-reprice.js` **31 项**（14 纯函数 vm 切片含 200 档单调一致性抽样 + 10 接线守卫 + 7 变异自检），注册进 `run-all.js`；全量门禁失败集合与 HEAD 基线一致（仅既有的 inline-sync / lm-handoff 两组，非本次引入）。
- **已知边界**：`/market/actions` 参数结构取自参考实现推断，登录态写操作离线无法实测；首次使用建议先单笔试改确认生效再批量。

## v2.18.2（2026-11-28）· 游戏投入：单品明细分页（默认 50 行，修平台桶展开卡死）

- **卡死根因**：v2.18.0 把表情/背景/卡牌/补充包归入「Steam 平台消费交易」桶后，该桶单品数动辄上千。展开明细时渲染层 `g.items.map(...)` 一次性生成全部行（每行 2 次 escapeHtml + title 属性），浏览器再同步解析几千行 `<tr>` 进 DOM——单次点击内同步完成，面板卡死。
- **修复**：GI-PURE 层新增 `giPaginate(items, page, size)`（`GI_PAGE_SIZE = 50`；page 越界 / 0 / 负数 / NaN 自动收敛到有效范围；空列表恒 1 页）。明细默认只渲染当前页 50 行，多页时显示翻页条「‹ 上一页 / 第 X / Y 页 · 每页 50 行 / 下一页 ›」，两端自动禁用；页码按游戏记忆在 `mhUi.giPage`，收起再展开保持所在页。
- 标题改「共 N 种，按总额降序」；单页明细不渲染翻页条。
- 守卫 `test-v2.18.2-gi-detail-paging.js`（6 项）：切片/末页/越界收敛/空列表纯函数断言 + 接线守卫（禁残留全量渲染、翻页分支先于行展开分支）；变异验证「回退全量渲染」「去掉越界收敛」均翻红。

## v2.18.1（2026-11-28）· 游戏投入展开明细表紧凑布局

展开的单品明细表两个布局缺陷一起修（无头 Edge 量测验证）：

1. **数字列相贴**（`−$66.39$66.39`）：`.sme-gi-detail-row td{padding:0 !important}` 是后代选择器，本意只清外层 colspan 单元格的默认 padding，实际把明细内层表**所有 td** 的内边距也清零——表头 th（不被 !important 波及）有 14px 间距、正文 td 全为 0。改 `> td` 直接子代选择器。
2. **名字列大空白**：明细表 `width:100%` 强制拉满 + 数字列 `width:1%`（约束宽度下 nowrap 内容溢出侵入相邻列），名字列吃掉全部剩余宽度。改 `width:auto` 自适应内容：1025px 容器下表宽 707px（原约 1013px），数字列文本间距实测 18px。
3. 物品名列包 `sme-gi-dname` span（`max-width:340px` + ellipsis），超长物品名截断不顶宽整表。

- 守卫：`test/test-v2.18.1-gi-detail-compact.js` 5 项（width:auto / `>td` / width:1% 移除 / span 接线 / 版本），变异（`>td` 退后代选择器、width 回退 100%）均翻红；注册进 `run-all.js`。

## v2.18.0（2026-11-28）· 游戏投入：逐笔币种分桶 + Steam 平台消费分组

用户反馈两个口径问题一起修：

1. **跨币种混算**：市场历史的成交行按**成交时币种**显示（同一份索引里 ₹/¥/$ 混杂），此前聚合把全部市场行当钱包币种整批计入——CNY、INR 的成交全被算成 USD。现在 `mhParseRow` 逐笔用 `detectCurrencyFromText` 检测币种（小数逗号币种按 dc 解析金额），`giAggregate` 与内购行同样按行币种分桶；面板货币芯片自动汇集市场行里出现过的币种，切换后分别统计。旧缓存行无 currency 字段，`mhLoadCache` 从 `priceText` 迁移补齐（dc 币种金额一并重算）。
2. **表情/背景冒充游戏消费**：`稀有 表情`、`个人资料背景`（含繁体与 `Emoticon` / `Profile Background` 变体）是社区物品，与补充包、集换式卡牌一起统一归入单一伪游戏桶「Steam 平台消费交易」；筛选 chips 新增「平台消费」只看该桶，「纯游戏」同步排除；桶内保留物品粒度明细。

- 守卫：`test/test-v2.18.0-gi-currency-platform.js` 12 项（混币分桶 / INR·CNY 独立视图 / 旧行 marketCurrency 回落 / 平台归桶 / 中英繁变体 / platform·pure 筛选汇总重算 / 接线静态守卫），注册进 `run-all.js`。

## v2.17.1（2026-11-28）· 游戏投入表紧凑布局（复合列 / fixed 定宽 / 消横向滚动）

「游戏投入」榜约 13 列在 1080px 面板里横向滚动条过长、单价/总价两列间大空隙、展开明细错位——一起紧凑化，结论由无头 Edge 量测钉死。

- **复合列**：买/卖/内购的「笔数 + 金额」六列合并为三列「金额（上）· 笔数/件数（下）」，13→10 列，信息不丢。
- **fixed 定宽**：隔离实验证明 Chrome 自动表格布局对 nowrap 文本列按 max-content 计 min-content（三变体均压不缩），改 `table-layout:fixed` + colgroup：游戏列吃剩余宽度（1025px 容器下 212px）、gname `min-width:0` ellipsis；td `overflow:hidden` 防串列。窄容器（<~830px）允许出现短横向滚动条。
- **空隙归零**：单价/总价最高单品两列固定 138px 紧邻（原自动布局把剩余宽度塞进两列之间）；明细表数字列 `width:1%` 收紧（原来 width:100% 把空隙堆在「最高单价」列前）。
- 守卫：`test/test-v2.17.1-gi-table-compact.js`（复合列接线 / fixed 布局 / colgroup 六列定义 / colspan=10 同步 / 明细收紧规则），变异验证 fixed→auto 与 colspan 回退 13 均翻红；注册进 `run-all.js`。


## v2.17.0（2026-11-28）· 游戏投入：纯游戏筛选 + 排序切换性能修复

「游戏投入」页两个痛点一起修：卡牌/补充包伪游戏刷屏（截图里 1319 款中前十过半是卡牌），以及点排序明显卡顿。

- **卡顿根因**：`mhPaneGameInv` 每次渲染（排序/展开/切币种）都无条件重跑 `giAggregate`——对全部市场成交行 + 内购行重建 Map、逐游戏建单品明细并排序。排序本身只是对结果列表取字段，重的是聚合。修复：聚合结果按「币种 + 市场侧行数/fetchedAt + 内购侧行数/fetchedAt」缓存于 `mhUi.giAgg`，命中即只重排缓存的千行级列表；数据更新自动失效，无脏缓存窗口。
- **筛选 chips（单源 `GI_FILTERS`）**：`全部` / `纯游戏`（`GI_META_GAME_RE` 剔除「补充包」「集换式卡牌」等市场伪游戏，覆盖中文繁简、英文 Booster Pack / Trading Cards、闪亮与年份前缀变体）/ `仅内购`（只留有内购记录的游戏）。计数显示「共 X / Y 款游戏」；筛后空态有独立提示。
- **汇总单源化**：汇总内联代码抽成 `giSummarize`，`giAggregate` 与 `giApplyFilter` 共用——筛选后的统计卡与榜单永远同口径。
- 守卫：`test/test-v2.17.0-gi-filter-perf.js`（伪游戏剔除变体覆盖 / 筛选后汇总重算 / all 与原生汇总逐字段等价 / 缓存键必须含两侧数据版本 / 版本两处一致），注册进 `run-all.js`。


## v2.15.0（2026-11-27）· 挂单管理升级（聚合视图 / 组合筛选 / 分别定价 / 严格回库）

对照 Steam Market Listings Group 3.1.8 的能力面补齐挂单管理，沿用本仓口径：**价格只认买家支付 / 到手两套分，拿不到就说拿不到，不猜、不拿 0 充数**。

- **三种视图**（`listingManagerView`，默认按物品）：`按物品` = 同款 + 同价 + 同到手 + 同数量合成一行；`按日期` 在此基础上再按上架日期拆；`逐笔` 一单一行的原版视图。聚合行显示笔数·件数、到手合计、日期区间与「最长 N 天」。勾选 / 改价 / 下架始终作用于该组**全部 listingid** —— 聚合只影响显示，不改变操作范围。
- **组合筛选 + 排序 + 分页**：游戏/应用下拉（选项来自已读数据，零请求）、价格口径（买方 / 到手）与区间、至少挂单天数、同款至少笔数、上架起止日期、通常价格参考（高于 N% / 没有通常价）。六种排序（最新 / 最久 / 笔数 / 到手合计 / 单价 / 名称），每页 100 行。
  - 口径：日期 / 天数条件生效时，**没有上架时间的行被排除**（无法判断 ≠ 符合）；`minCount` 在其余条件筛完后再按商品统计。
- **分别定价重挂**：按商品分组，每组填「你将收到」，买方支付按当前手续费自动回算，弹层内实时显示该组到手合计。任一笔为堆叠挂单（数量 > 1）或待改价挂单 → **整批拒绝**并给出原因（这两种重挂会把整叠拆开 / 与 Steam 端未落库的改价打架）。弹层即确认，不再叠一层确认框。
- **严格回库核对**（`listingManagerStrictAsset`，面板内可关，默认开）：改价前按 `appid:contextid` 拍一次库存快照（每上下文一次；参考实现是每件一次），下架后只接受「快照外 + 未被占用」的资产，并把 instanceid 一并比对；确认不到就停止该件重挂（物品应在库存），绝不拿疑似资产去上架。快照读取失败则本件退回 classid 匹配并记一条 warn。
- **QueryMyListings 富集**（best-effort）：补上架时间（按日期视图 / 天数筛选的前提）、`recent_price`（通常价格）、`market_low`、堆叠数量、`has_pending_price_change`。参考价只在 `recent_price_currency === 挂单币种 - 2000` 时采信；富集失败只在状态栏提示，不影响挂单读取与价格口径（买家支付仍以 HTML 行为准）。
- **待改价 / 堆叠拦截**：`computeRow` 在算价前就把这两类挂单标为不可改价（状态显示「待改价」），不进入可改价队列。
- **导出**：CSV 增加「上架日期」「通常价格」两列。
- **验证**：
  - `test/test-v2.15.0-listing-manager-pro.js` 31 项（17 纯逻辑 + 9 接线 + 4 变异 + 1 自检），已登记 `run-all.js`；`test-v2.14.0` 的回库断言同步更新为新签名。
  - 无头 Edge 真 DOM 预览（假数据驱动完整读取链路）：列表 / 筛选 / 分别定价 / 分组勾选 / 240 笔翻页 / 已处理混组六场景 **0 运行时错误**；分组勾选选中组内 2 笔、筛选后行数与到手合计、弹层打开即回算买方支付、同组一笔已下架后数量列只算还挂着的并标注「含 1 笔已处理」，均实测通过。
  - `npm test` 全绿（含 inline-sync：`shared/` 与内联块逐字节一致）。

## v2.14.2（2026-11-26）· 设置浮窗布局修复

- **现象**：几何测量（真实页面）：浮窗 300px，首行说明控件 32px 两行、「打开」按钮 37px 竖排两字；右侧「挂单」把手与浮窗同为面板层，盖住浮窗右边。
- **修复**：
  - `.sme-setting-row` 加 `gap:12px`；`.sme-setting-info` 加 `flex:1 1 auto; min-width:0`（长描述改为自己换行，不再挤压控件）。
  - `.sme-btn` / `.sme-setting-inline` / `.sme-setting-badge` 全部 `white-space:nowrap` + `flex:0 0 auto`。
  - 「详情页分析面板」的说明控件由长句 desc 改为 `sme-setting-badge`（`仅浮窗`），文案并入描述行。
  - `.sme-fab-popup`：`width:min(340px,calc(100vw - 32px))` + `box-sizing:border-box` + `max-height:calc(100vh - 132px)` 内滚动 + `z-index:calc(var(--sme-z-panel) + 10)`。
- **实测（sctl，修复 CSS 注入同一页面）**：控件高度 32/37px → 24/21px 单行；浮窗 340px；行高 61px（两行描述）。
- **守卫**：`test/test-v2.14.2-settings-layout.js`（布局规则 + 3 项变异自检），已登记 `run-all.js`。

## v2.14.1（2026-11-26）· 修复：待确认挂单被当成在售挂单

- **现象**：面板列出 3 笔（Little Brother / Treasure Chest / Ajit Castelano），「当前价」「同款最低」全是「—」，状态「未取价」，点「行情」弹「缺少市场名，无法读取行情」。
- **根因**：`/market/mylistings/` 返回的 `results_html` 里含三张表——「我的出售挂单」「我正在等待确认的挂单」「我的求购挂单」，行 id 都是 `mylisting_<id>`。原 `parseHtmlRows` 用全局 `doc.querySelectorAll('.market_listing_row[id^="mylisting_"]')` 抓行，把 3 行待确认当成在售；待确认行没有 `RemoveMarketListing` 链接与在售价结构，于是 assetid/市场名/价格全空，`listings`（JSON，只含在售）也是 0 笔，补不上市场名。
- **修复**：行解析限定在 `#tabContentsMyActiveMarketListingsTable`（找不到即报「页面结构变了」，不退回全局抓行）；待确认数量从 `#my_market_listingstoconfirm_number` 单独读取，只在状态栏与空态提示「另有 N 笔等待确认（需先在 Steam 端确认）」，不进列表、不参与改价/下架/行情。
- **顺带修**：0 笔在售是正常空态。原来「两路都空」就抛错 → 面板显示红色「读取失败」；现在引入 `jsonOk`/`htmlOk`，只有两路请求都失败才报错。
- **验证**：sctl 连真实 Chrome 实测（0 在售 + 3 待确认），修复后解析结果为 0 行 + 3 待确认且不抛错；新增守卫 v2.14.1-A/B + 变异 E/F，`run-all.js` 33 项全绿。

## v2.14.0（2026-11-26）· 挂单管理独立浮窗（模块化接入）

- **入口**：市场页右侧竖排「挂单」把手（悬停「打开挂单管理」，随页面滚动不遮挡内容）；「我的挂单」工具条新增「挂单管理」；设置面板与右下角 FAB 双开关（默认开）。市场页之间跳转面板保活，离开市场页才销毁。
- **面板能力**：刷新挂单 / 搜索 / 仅高于底价 / 全选可改价 / 全选 / 清空选择 / 行情 / 查排名 / 导出 CSV；统计行（挂单笔数、买家总额、当前到手合计、高于底价笔数）；规则行（四种规则 + 一键压价 / 强制重取）；操作行（开始改价 / 批量下架 / 暂停 / 停止 / 间隔）；状态计数。
- **数据口径**：mylistings 的 JSON（`norender=1`）与 HTML（`results_html`）双路抓取按 listingid 合并，JSON 提供市场名、HTML 的「买家支付」优先；两路全空才报错，绝不把接口故障伪装成「你没有挂单」。当前页能拿到 `g_oMyListings` 时零请求补 classid。
- **定价**：买家支付价为唯一比较基准，到手价用现有费率反解；`当前价 ≤ 同款最低价` 跳过；平台底价保护排在「不高于最低价」夹紧之后（顺序反了会把价格夹回平台不接受的档）。
- **改价**：下架 → 按 classid 等物品回库（10s，取不到则冷却 1.2–1.8s）→ 按新价到手价上架，失败重试 3 次；失败项明确提示「物品已回库存」；登录失效整队中止。
- **模块化**：`shared/listing-manager.lib.js` 只算（规范化 / 合并 / 定价 / 排名 / 筛选 / 汇总 / CSV，无 DOM/GM/请求），`shared/listing-manager.ui.js` 通过 ctx 注入拿宿主能力；改完跑 `node scripts/sync-inline-libs.js` 重新内联，`inline-sync.test.js` 守卫逐字节一致。
- **测试**：`test/test-v2.14.0-listing-manager.js` 29 项（13 纯逻辑 + 9 接线 + 4 变异 + 3 辅助），登记进 `run-all.js`。

## v2.13.0（2026-11-25）· 求购余额试算 + 批量取消求购单 + 报价快速拒绝/纯收礼接受

SIH 借鉴 Step 2。先定写操作白名单——只做不损失资产的：拒绝报价、纯收礼接受、取消求购单；
不做双向报价自动接受（估价/暂挂/钓鱼）、代下求购单、Steam 令牌自动确认（需交出令牌密钥）。

### 改动

- **求购余额试算**（只读）：`smeBuyOrderBudget(qty, priceCents, balanceCents)` + `buildBuyOrderBudgetBar`，挂在订单深度页统计卡下方。
  余额来自 `g_rgWalletInfo.wallet_balance`（新版 React 市场页不暴露 → `unknown`，缺失不当 0）。设置 `buyOrderBudgetCheck`（默认开）。
- **批量取消求购单**：`collectMyBuyOrderRows`（只认 `mybuyorder_<id>` / `mbuyorder_<id>` 行）→ `onCancelMyBuyOrders`
  （二次确认 → 队列：可停止、429 立即中止、连续失败 3 次熔断）→ `cancelBuyOrder`（`POST /market/cancelbuyorder/`，`buy_orderid`）。
  工具栏挂载点兼容「只有求购单、没有卖单」。设置 `marketCancelBuyOrders`（默认关）。
- **收到的报价页**：新增 `@match` `/id/*/tradeoffers*`、`/profiles/*/tradeoffers*`；`detectPageType` 只认精确的 `/tradeoffers` 路径
  （不含已发送/设置/单条报价页）。`parseTradeOfferElement` 解析每条报价 → `smeClassifyTradeOffer` 白名单 → `smePlanTradeOffers` 规划
  → 确认弹窗（列出跳过原因）→ `runTradeOfferQueue`（逐条按钮与批量共用）。
  - `acceptTradeOffer`：`POST /tradeoffer/<id>/accept`，参数与 SIH 一致；返回体经 `smeTradeOfferAcceptState` 区分已接受 / 待确认 / 失败。
  - `declineTradeOffer`：`POST /tradeoffer/<id>/decline/`。
  - 好友核对 `loadFriendAccountIds`：读一次好友列表页，解析不到即视为「无法确认」→ 全部不接受。
  - 已处理的报价打 `data-sme-processed`，观察器重扫时不会再次入队。
  - 设置：`tradeQuickDecline`、`tradeGiftAccept`（默认关）、`tradeGiftFriendsOnly`（默认开）。

### 守卫

- `test/test-v2.13.0-buyorder-tradeoffer.js` **25 项**：6 纯函数行为 + 7 接线/开关默认值/路由 + 1 SSA 红线
  （全脚本不得出现 `mobileconf` / 令牌密钥 / 创建求购单接口）+ 1 版本 + 4 变异验证 + 8 项真源码流程仿真。
- 改后 `npm test` 全绿。

### 未验证项

- 报价页 / 求购单 / 好友名单接口均需登录态，离线无法实测；仿真只证明控制流。报价页 DOM 结构参照 SIH 所依赖的 Steam 结构。
- 拒绝报价的请求参数按 Steam 页面脚本与 SIH 接受请求同构推断。首次使用请先在一条报价上试逐条按钮。

## v2.12.0（2026-11-25）· 成交量柱 + 跨页批量下架（SIH 借鉴 Step 1）

SIH 的 `steam_graph.hide_cumulate/show_cumulate` 与我的挂单批量操作对应到本脚本的两项：价格图成交量柱、跨页批量下架。
成交量柱是纯展示；跨页下架是**写操作**，按「开关 + 范围确认 + 可停止 + 限流熔断」四重约束落地（下架可逆，物品回库存）。

### 改动

- `buildPriceChartSVG(prices, prefix, showVolume)` + 纯函数 `smeChartVolumeBars`：在价格曲线下方叠加成交量柱（占图高 28%），
  复用已取回的 `{t, p, v}` 采样点，**零新请求**。图表范围栏右侧有快捷开关；设置为 `showChartVolume`（基础设置，默认开）。
- 跨页收集 `fetchAllMyActiveListings`：走统一请求层请求 `/market/mylistings/?start=&count=100`，复用 `parseMyListingRow`
  解析卖单行（自动排除求购单行）、按 listingid 去重；接口异常 / 首页零行**抛错**，不静默当成「没有挂单」。
- 范围规划 `smePlanBatchDelist`：`all` / `filter` / `overpriced`。仅超价单优先用本页「选超价」检测结果，跨页行按
  **同名物品**套用本页建议买家价（`buildMyListingsNameRef`，零新请求）；无参考价计入 `unknownCount`，绝不凭未知价格下架。
- 范围弹窗 `showAutoDelistScopeDialog`：全部 / 仅超价单二选一并列明数量与「无参考价不会动」的件数；取消则零写请求。
- 队列 `onAutoDelistAllPages`：**429 立即中止**（不套 `withMarketRetry`——它会退避 30–45 秒重试 3 次）；非 429 连续失败 3 次
  由 `smeDelistRateGuard` 熔断；可随时点「停止」。停止按钮只在跨页下架运行期间出现（`myListingsStopCapable`）。
- 设置：`marketAutoDelist`（市场挂单页设置，默认开）控制「跨页下架」按钮是否出现。

### 守卫

- `test/test-v2.12.0-volume-and-autodelist.js` **26 项**：5 纯函数行为 + 7 接线/开关 + 1 版本 + 4 变异验证
  + 9 项**真源码流程仿真**（桩替换请求层与 DOM：跨 3 页去重收集、429 零重试即停、中途停止、连续失败熔断、
  仅超价单、弹窗取消与禁用回落、收集阶段停止、接口 429/零行零写请求）。
- 改后 `node --check` 通过、`npm test` 全绿。

### 未验证项

- `/market/mylistings/` 需登录态，离线无法实测；仿真只证明控制流，不证明 Steam 端接口行为。首版请先用搜索词缩小到 1–2 件试跑。

## v2.11.0（2026-11-25）· 防低卖保护（借鉴 SIH instant-sell protection）

拆包研读了 Chrome Web Store 的 Steam Inventory Helper v2.14.5（CRX3，68MB / 1616 文件），
其库存页「低于市场价出售保护」值得借鉴：默认卖价低于最低挂单/最近成交价 30% 时拦截，
超过 7 天未成交的稀有件也算风险。本脚本**只取思路，只提示不拦截**——绝不代用户下单。

### 改动

- `smeLowSellGuard(input)` 纯函数（独立 v2.11.0 纯计算层）：同口径比较拟售价（买家支付价）与市场参考价。
  30% 跌幅 → `high`，15% → `warn`；参考来源是 `sale` 且成交距今 > `staleDays`（默认 7 天）→ 只 `warn`
  「参考价值下降」，不拿过期价当硬锚；售价/参考价未知 → `none`（unknown ≠ 0）。
- `smeLowSellReference(lowestSellCents, hist, days)`：在售最低挂单优先；无挂单才退到**已缓存**的历史中位价，
  **不为此发新请求**（批量出售时不能打爆 Steam 配额）。
- 接线：快速出售 `updateWarning` 与出售多件 `updateState` 均走保护；红色/橙色警告文案明确「仅提示，
  是否出售由你决定」；原有「卖太贵」警告保留且低卖优先。
- 设置：库存页新增「防低卖保护」（默认开）、「低卖提示阈值」（默认 30%）、「成交参考有效期」（默认 7 天）。
- 守卫：`test/test-v2.11.0-low-sell-guard.js` 16 项 —— 7 行为 + 参考源组装 + 5 接线/SSA/版本 + 2 变异验证
  （阈值 30%→50%、过期参考判定改 false 均翻红），注册进 `test/run-all.js`。

## v2.10.5（2026-11-23）· 分析面板统一浮窗 + SPA 导航取数修复

**症状**（chrome-2bf2 复现）：从首页/搜索**点击行进入详情页（SPA 客户端导航）**后，
价格历史报 `BadRequest`、订单深度报「SSR 无数据且旧版 item_nameid 不可用」；整页刷新则正常。

**根因**：SPA 导航不刷新 `window.SSR`（仍是首页/搜索页的 React Query 状态），
详情页的 orderbook / pricehistory / buckets 全部缺位；规范名解析失败后 URL 哈希 slug 被当
market_hash_name 送给 pricehistory API → 400；实测该 API 全站已死（规范名也恒 400 `[]`），
SSR 是唯一数据源。另：顶部内嵌面板插在价格区上方，位置尴尬（用户截图）。

**修复**
- `ensureListingSsr()`：live SSR 缺详情页特征（无 orderbook query 且无 buckets）时抓一次当前 URL
  HTML，`smeParseValveSsr` 解析为快照（按 URL 缓存 5min）；`getPageSsr()` 统一供给快照，
  规范名 / extractSSRData / 订单簿 SSR 两路 / 变体 / 价格历史全部受益；详情页初始化预取；
- `fetchPriceHistory`：先保快照；slug 解析失败时回退焦点变体历史；API 仅作旧版页兜底；
- `fetchOrderBook(force)`：强制刷新改抓目标变体页的新鲜 SSR（`fetchOrderBookForVariant`），
  不再走已死的 histogram；非强制路径不变（SSR 优先 + 变体一致性校验）；
- **面板统一底部浮窗**：移除 `injectPanel` / `findListingContainer` / 模式记忆与下拉
  （`browserListingPanelMode` / `applyListingPanelMode`），`shouldUseFloatPanel()` 恒 true，
  设置项改静态说明；旧存储 `listingPanelMode:'inline'` 不再生效；
- 回归 `test/test-v2.10.5-spa-ssr-float.js` 22 项（快照抓取/缓存/TTL/不串页 + 浮窗统一 + 接线），
  变异拆快照供给翻红；`test-real-page-smoke.js` / `test-ssr-market-hashname.js` 沙箱补齐新依赖
  （ssrHasListingData / extractOrderBookFromScripts / 快照变量 / location）。

**实测**：搜索页 SPA 点行 → 右下角浮窗按钮（无内嵌面板）→ 开浮窗：价格历史与订单深度均有数据；
整页加载路径保持零网络请求（live SSR 优先）。

---

## v2.10.4（2026-11-23）· 隐藏首页欢迎面板（默认开）

新版首页「欢迎 / 来到 Steam 社区市场」介绍面板（截图红框，1200×159）占首屏且无信息量。
面板为哈希 class div、无稳定 id，不能像 Beta 公告条那样 CSS 常驻压制，故走 JS 隐藏 + 防重绘：

- 设置 `hideMarketWelcome` 默认 `true`；设置面板「交易记录汇总与导出」组新增开关，切换立即生效（关闭即恢复面板显示）；
- `findWelcomePanel`：文案叶子（来到 Steam 社区市场 / Welcome to the Steam Community Market，精确匹配）向上回溯，
  认第一个 `display:none` 或宽度 ≥600 的祖先 = 面板容器；先认 none 是防面板已隐藏时宽度 0 被跳过、误隐藏外层内容区；
- `setupWelcomeHideGuard`：body `childList+subtree` 观察器，400ms 节流；缓存面板被 React 重挂替换后重扫补隐藏；
  实测 `outerHTML` 自替换模拟重挂后 2s 内复隐藏，外层 281px 内容区不受影响；
- SPA 换页断开观察器并清缓存；旧版桌面页同样适用（文案定位不依赖 React 结构）；
- 回归 `test/test-v2.10.4-welcome-hide.js` 17 项（桩 DOM 行为级），变异拆宽度阈值翻红 7 项；
  v2.10.3 套件的版本断言改为「@version 与 const VERSION 一致」（不再钉死字面版本，升版不翻红）。

---

## v2.10.3（2026-11-23）· 入口横条锚定「提供反馈」行 + 隐藏反馈按钮

v2.10.2 的兜底宿主挂在 `#CommunityTemplate` 页顶（全宽 2546px、绿色头图之上），位置突兀。
新版首页/搜索页在头图与「按游戏筛选」之间有一条内容宽（1200px）行，原仅放右对齐的「提供反馈」按钮。
本次把交易记录分析 / 池子行情两条入口横条挪进该行并隐藏反馈按钮（chrome-2bf2 实测）：

- `smeFindFeedbackLink`：精确文案叶子 `a/button`（提供反馈 / 提供意見 / Provide feedback / Feedback），含子节点或文案不符不误命中；
- `smeFeedbackRow`：反馈按钮向上第一个宽度 ≥600 的祖先 = 内容宽行容器（按钮自身仅 ~84px）；
- 宿主插入行首，`flex:1 1 auto;width:100%;min-width:0` 自适应行宽；实测左边界/宽度与「按游戏筛选」块完全一致（673/1200）；
- `smeHideFeedback`：隐藏反馈链接 + 仅含它的包装层；缓存节点引用，重绘恢复可见时补隐藏，节点被替换时 1s 节流重扫（宿主路径强制重扫）；
- 守卫改 `subtree:true`（反馈行嵌套更深），回调先补隐藏再检查宿主孤儿面板补插；实测手动 wipe 宿主后 3s 内 2 面板挂回、反馈仍隐藏；
- 找不到反馈行（旧版桌面页走 `#myMarketTabs` 不受影响）回退 v2.10.2 页顶宿主；SPA 换页重置反馈缓存；
- 回归 `test/test-v2.10.3-feedback-anchor.js` 23 项（桩 DOM 行为级：识别/行定位/落点/隐藏/幂等/回退/节流/接线），变异验证拆反馈行分支翻红 4 项；
  顺带把 v2.10.2 守卫补登记进 `run-all.js`（上轮漏登记）。

---

## v2.10.2（2026-11-23）· 新版 React 市场浏览页适配

Steam 社区市场首页/搜索已切到 React 新布局（`#CommunityTemplate` + SSR hydration）：
旧 `a.market_listing_row_link` / `#searchResults` / `#myMarketTabs` / `#my_market_selllistings`
全部不存在，browse 页行级功能与面板锚点整体失效。本次适配（chrome-2bf2 实测）：

### 1. 行适配器（已拥有徽章 / 池子自动收录 / 懒加载 observer）
- 新版行是整行 `<a href="/market/listings/…">`（哈希 class）。新增 `browseRowLinks()`：
  旧选择器优先、缺省回退 `#CommunityTemplate a[href*="/market/listings/"]`；
  `browseRowFields()` 旧版走 name block/game name，新版按 hash name 匹配叶子 span
  （名称→游戏顺序，跳过「数量/起价」段；搜索行无游戏段不误判）。
- `processAllBrowseRows` / `setupBrowseObserver` / `poolInitBrowseTracker` 统一走适配器。

### 2. 货币别名：JP¥ → JPY、US$ → USD
- 首页 JPY 带 `JP¥` 前缀，裸 `¥` 先歧义匹配到 CNY 再被「同源跳过」→ 首页换算整页 0。
- 顺带修存量隐患：`US$4.00` 被子串 `S$` 误判 SGD（搜索页换算一直用新元汇率）。
  两个多字符别名进 `buildCurrencyDetectList`，按长度优先。

### 3. 面板兜底宿主 + 重绘守卫
- 新版首页没有 `#myMarketTabs`（Steam 把「我的挂单/历史」区移出首页）。池子/历史面板
  改挂 `smeBrowseToolsHost()`：CommunityTemplate 顶部自建 `#sme-browse-tools`，
  等 `SSR.hydrated` 再插；`setupBrowseToolsGuard()` 在宿主被重绘移除时重建并挂回面板；
  SPA 换页统一断开清理。myhistory/render 接口实测仍活着，历史面板数据不受影响。
- **我的挂单增强**（批量下架/超价重挂）依赖的 `#my_market_selllistings` 在新版首页已无入口，
  该模块保持旧版（桌面版网站）可用；新版入口 Steam 尚未提供，不做无 DOM 依据的猜测适配。

### 验证
- `test/test-v2.10.2-new-browse.js` 23 项全绿（三种行形状行为断言 + 货币别名行为断言 + 接线守卫）；
  变异验证：拆 JP¥ 别名 → 行为与静态断言变红 → 还原复绿。`test/run-all.js` 全部通过。
- chrome-2bf2 实测：首页换算恢复（JP¥6 → ¥0.27，JPY 汇率正确）；搜索页 US$4.00 → ¥26.66
  （USD 口径，修复前误为 SGD ¥20.67）；池子自动收录首页 10 件 + 搜索 33 件；
  池子/历史面板挂载兜底宿主可见。

---

## v2.9.1（2026-11-20）· 图标重绘：K 线 + 蝴蝶刀式上扬曲线

核心脚本的图标重做：不再画实物刀，改用「饰品行情」的语言，信息量和光效都往上提。

- **K 线柱体**：6 根涨跌蜡烛（涨 `#46d97c` / 跌 `#ff5a52`），带上下影线、
  霓虹外发光，底部一排金色成交量小柱；从 46 一线逐级抬高到 18.5，读起来就是一路走高。
- **上升曲线**：折线抬升后接一段长弧收尖（轮廓借鉴蝴蝶刀刃线），
  `#ffd166 → #ffa02f → #ff2f38` 金黄到红渐变，橙色外发光 + 白色内芯 + 白色上缘，
  末端是金色四角星芒，折点处三个白色价格节点。
- **背景**：蓝紫深空径向底 `#4a3a78 → #131029`，紫 / 橙双色星云，
  **满天星光**（18 颗大小星点 + 5 颗四角小星），叠斜向网格与金色细描边——深色但不发灰。
- **守卫**：守卫 18 改为校验金红曲线四色、≥5 根 K 线柱体与影线、折线接长弧的闭合路径、星芒点缀，
  体积上限 12 KB；变异自检保留（`@icon` 换成外链 URL 必须变红）；`npm run guards` 18/18 通过。
- 16/24/32/48/72/96px 逐档渲染检查：小尺寸仍保留「斜向刀刃 + 上升」轮廓。

---

## v2.9.0（2026-11-20）· 库存勾选 → 生成好友交易报价（P1）

参考兄弟脚本 `steam-badges-card-view` 的「卡牌交易换卡」体验，把「选物品 → 找好友 → 开报价页」搬到市场脚本的库存页。
本版是 **P1**：只做到「生成方案 + 打开报价页」，**不自动加物品、不发送**。

- **入口**：库存工具栏新增「发起报价」（`#sme_trade_plan_btn`），与「选中页面全部物品」「出售多个」并列；
  设置项 `tradeOfferPlan` 默认开。
- **勾选模式**：进入后给 `body` 加 `sme-sel-mode`，点物品即勾选（`.sme-sel-item` + 徽标 ✓），
  右下固定条显示「已选 n 件 / 下一步：填好友 / 退出勾选」；勾选期间点击事件先走 `smeToggleInvSel`，
  **不弹快速出售**，退出后原样恢复。
- **拒绝不可交易**：堆叠物品（`amount>1`）与 `description.tradable === false` 直接拒选并 toast；
  只在本人库存（`/my/inventory` 或页面 `m_steamid` 一致）允许勾选。
- **目标解析** `smeParseTradeTarget`：17 位 SteamID64 / ≤12 位 accountid / `/profiles/<sid64>` /
  完整交易链接（`partner=` + `token=`）。`/id/xxx` 自定义主页**明确拒绝**（不猜 accountid）。
- **方案**：结构 `{v,partner,token,items[],createdAt,nonce}`（与兄弟脚本的方案同构，但 key 独立为
  `sme_trade_plan`，两脚本互不覆盖）；写 `smeKv`（IndexedDB，localStorage 仅兜底）；
  `smeValidateTradePlan` 校验目标一致 / 10 分钟 TTL / 非空，P2 报价页侧复用同一份。
- **为什么不用 URL 预填**：Valve `economy_trade.js`（82KB）里 `ConfirmTradeOffer` / `you[]` / `them[]`
  出现 0 次 → `tradeoffer/new` 不解析这些参数，预填不可依赖；所以物品只能由 P2 在页内用
  `MoveItemToTrade` 逐件加入。
- **守卫**：`verify-static-guards.js` 守卫 17 断言源码内无 `ConfirmTradeOffer` / `ToggleReady`，
  方案落盘必须走 `smeKv`，开页前必须先过目标校验；带**双变异自检**（正文注入 + 文件末尾注入都必须变红）。
  文件末尾注入这条尤其关键：共享扫描器在 22k 行文件的最后十几行会状态错位，只用整文件扫描会漏报。
- 新增 `test/test-v2.9.0-trade-plan.js`（22 用例），注册进 `test/run-all.js`。

---

## v2.8.0（2026-11-18）· 报价页交易卡参考价（跨脚本协作）

配合兄弟脚本 `steam-badges-card-view` 的「卡牌交易增强」（报价页显示交易卡明细与 1:1 校验）：

- **事件总线取价**：徽章脚本派发 `sme:request-card-price`（`{ok:true, hashNames:[...]}`），
  本脚本作为**价格事实源**逐个取 `priceoverview` → 回 `sme:card-price`（`{ok:true, prices:{...}}`）。
  两边的信封结构与 v2.7.1 统一过的 `{ok:...}` 契约一致。
- **候选 appid 依次尝试**（纯函数 `smeCardPriceAppids`）：社区物品挂单在 `appid=753` 下，
  而 `market_hash_name` 带游戏前缀（`730-CardName`）→ 先 753 再前缀游戏 appid；
  都不通 = 没有价格（兄弟脚本显示「—」，**不猜价**）。
- **取价字段选择**（纯函数 `smePickPriceOverviewValue`）：最低价优先、中位价兜底；
  `success=false` 或无价格 → `null`（unknown ≠ 0）。**数字解析仍走 `parsePriceToCents`**（唯一事实源，不复制）。
- **限流**：走 `smeChMarketOverview` 通道（600ms 间隔 + 全局窗口记账），通道内显式 `bookkeep:false` 逃生；
  一次报价最多 12 张卡（硬性限量，防请求风暴）。
- **验证**：新增 `test/test-v2.8.0-card-price.js` 13 用例，注册进统一 runner；变异验证 7/7 全部变红
  （不走通道 / 去掉限量 / 信封缺 ok / 去掉前缀回退 / 返回 0 而非 null / 不注册事件桥 / 事件名改错）。

## v2.7.1（2026-11-18）· 审核修复：v2.7.0 的守卫是「假阳性」，两处功能实际从未生效

> 起因：对 v2.7.0（`63e15f1`）做独立代码审核 + 变异验证。结论 **FAIL**：
> 测试全绿，但生产链路有两处真实断裂，且 v2.7.0 变更日志里记录的「变异验证已通过」经实测不成立。

### ① 跨标签设置同步 100% 失效（零功能）

v2.7.0 监听的是 GM key `'sme_'`，而设置实际写入的 key 是 `'sme_' + 设置名`（`sme_theme` / `sme_fxqBadge` …）。
`GM_addValueChangeListener` 是**精确 key** 触发（无前缀通配）→ 永不触发；
即便宿主按前缀触发，`key='sme_'` 经 `slice(4)` 得空串也会被 `if (!settingKey) return` 直接丢掉。
两个路径下都是死代码，而 README/UPDATE 宣称该功能已实现。
`GM_removeValueChangeListener` 更是**从未被调用的死 grant**。

**修法**：按 `settings._defaults` 逐个注册精确 key（纯函数 `smeValueListenerKeys`），
回调里剥前缀后同步 `settings._mem` 并派发 `sme:settings-changed`；
页面 `pagehide` 时逐个 `GM_removeValueChangeListener` 移除。

### ② 全局限流补漏仍漏 4 条路径（正是增强 1 要堵的场景）

v2.7.0 把 `bookkeep:false` 写死在 `doFetch` 包装器里，但 `doFetch` 有 4 个调用方，只有 2 个真在限流通道内：
`getGooValue`（转换宝石）与 `fetchItemPrice`（多件出售页取价，N 路并发）在通道外，却整体绕过全局窗口；
另有 `ratioFetchSteamAnchor`（走 GM 层 `gmFetchJson`）与国区盘口的 GM 层 listing 抓取同样在闸门外。

**修法**：逃生口**下沉到调用点**——`doFetch` 默认记账，只有确实在通道内的调用方才显式 `bookkeep:false`；
`fetchItemPrice` 收进新的 `smeChMarketOverview` 通道（600ms 间隔）并显式逃生；
两条 GM 层请求改为先 `await smeGlobalAcquire()` 占全局名额。

### ③ 429 反而清空限流账（越被限流越宽松）

v2.7.0 的 `smeGlobalTs.length = 0` 与注释「与 `smeChMr.reset()` 同思路」不符（`reset()` 只清本通道 ts），
且清空全局记账会让「刚被限流」之后的 62s/100 安全网直接归零。规格文档要求的是 reset **本通道**窗口。

**修法**：改为「**只挡不删**」的冷却窗口（`smeGlobalCoolUntil`，Retry-After 优先、缺省 30s、上限 120s），
判定逻辑并入纯函数 `smeGlobalWindowDecision` 的 `coolUntil` 参数。

### ④ 接线守卫全是子串匹配（假阳性 = 防护等于关闭）

v2.7.0 的 5 条「接线守卫」用全文子串匹配，实测 5 处变异**全部骗过**：
把闸门调用挪进注释 / 把 3 处逃生口挪进注释 / 策略下拉脱钩 / SSA 走辅助函数提交 / 删掉 429 清空逻辑。
变更日志里写的「变异验证（窗口判定边界翻转）确认守卫有效」经实测同样不成立
（`<=` 改 `<` 守卫全绿，因为没有任何用例把时间戳放在窗口边缘）。

**修法**：接线守卫全部重写为**函数体切片**断言（按大括号配对截取真实函数体 + 剥离注释），
并补窗口边界断言（`now - t === windowMs` 仍占配额）。原 5 条子串守卫从 v2.7.0 文件移出，
避免留着两个方向的假安全感。

### ⑤ 其余修正

- **握手 caps 名对齐规格**：`orderBook` → `cnBook`（与 `内部 STM 借鉴规格` 规格文档一致）。
- **握手 caps 反映真实开关**：原先 4 个能力全硬编码 `true`，而 `cnOrderBook` 默认关、`crossPlatformQuote`/`fxqBadge` 可关。
- **版本真相源**：`smeVersion` 改取 `GM_info.script.version`（原先硬编码 `VERSION` 常量，与 `@version` 构成两处真相源）。
- **LOWEST 锚定回归**：v2.7.0 改用 `book.sell` 首档，丢掉了 Steam 权威的 `lowest_sell_order`；
  清洗丢弃脏档时首档会偏高 → 改为 `smeAnchorCandidates` 优先取 `book.lowestSell`。
- **进度文案分字段**：原先 `platform` 字段被挪用承载剩余秒数（正常路径下从不高亮）；
  现按规格分列 平台 / 剩余秒数 / 退避项数 三项。
- **事件总线统一信封**：`sme:inventory-ready` / `sme:orderbook-ready` 的 detail 改 `{ok:true,...}` / `{ok:false,...}`，
  与兄弟脚本 `steam-badges-card-view` 的 `sbc:*` 事件结构一致（此前一边裸 JSON、一边信封，跨脚本消费方会崩）。

### 验证

- `test/test-v2.7.1-fixes.js` **24 用例**（12 纯逻辑 + 12 真接线守卫），注册进统一 runner。
- 全量 `npm test` 通过（16 组）。
- **变异验证 10/10 全部变红**：窗口边界翻转 / 闸门挪进注释 / `doFetch` 写死逃逸 / 429 改回清空记账 /
  GM 监听改回假前缀 / caps 改回硬编码 true / 策略下拉脱钩 / 锚定改回 `book.sell` /
  `getGooValue` 改成逃逸 / `ratioFetchSteamAnchor` 去掉闸门。

## v2.7.0（2026-11-18）· STM 借鉴增强：补结构空白，不重复造轮子

> 依据 `内部 STM 借鉴分析文档`。
> 结论：脚本的取数/429/限流/缓存/竞态控制已远超 STM，STM 的价值在「补结构空白」而非抄功能。
>
> ⚠ **本版已被 v2.7.1 审核修正**：增强1 的记账口径有 4 条路径仍在闸门外、
> 增强2 的跨标签同步是零功能、429 清空全局账反而更宽松；
> 「14 条路径」实为 20 个 `smeRequest` 调用点；「变异验证（窗口判定边界翻转）确认守卫有效」经实测不成立。

- **增强1（最高优先）全局限流补漏**：此前 62s/100 全局窗口只在 `SmeRateChannel.acquire` 记账，
  直调 `smeRequest` 的订单簿 / 国区盘口 / priceoverview / 成交记录 / 写操作等 20 个调用点各自冷却、互不共享预算——
  盘口比价 + 挂刀比价同时刷新可能叠加撞 429。现在 `smeRequest` 出口默认经全局闸门
  （判定逻辑抽纯函数 `smeGlobalWindowDecision`，与 acquire 同口径）；
  已在通道内记账的 doFetch / enqueueInv / smeChMr 三处传 `bookkeep:false` 逃生，杜绝双重记账；
  429 时清空全局时间戳避免冷却后继续空转等待。
- **增强2 跨脚本协同**：`<html>` dataset 握手（`sme=1` / `smeVersion` / `smeCaps`）；
  `sme:ping`→`sme:pong`、`sme:request-inventory`→`sme:inventory-ready`、
  `sme:request-orderbook`→`sme:orderbook-ready` 只读回传缓存（不主动发请求）；
  加 `@grant GM_addValueChangeListener/GM_removeValueChangeListener` 实现多标签设置同步，宿主不支持则静默降级。
- **增强3 盘口策略化定价**：锚定按钮旁加「最低价 / 中位数 / 随机价」策略下拉，
  目标价经纯函数 `smeAnchorStrategy` 选取（随机化可避免多账号挂同价被识别）。
  **SSA：只反推建议收款价并 toast 提示，绝不自动改价提交。**
- **增强4 进度可见性**：挂刀批量扫描状态文案改由纯函数 `smeProgressText` 生成，
  暴露命中数 / 剩余秒数 / 平台熔断状态；原中止能力（`scanAbort`）保持不变。
- **1:1 盈亏配平**：纯函数 `smeBalanceBook` 已实现（按收益阈值筛选 + 排除原因），供后续批量改价场景复用。
- **验证**：`test/test-v2.7.0-stm-enhancements.js` 25 用例（20 纯逻辑 + 5 子串接线守卫），注册进统一 runner；
  全量 `npm test` 通过。
  ⚠ 上述 5 条接线守卫经 v2.7.1 审核实测**存在假阳性**（子串匹配，注释即可骗过），已迁至 v2.7.1 文件重写；
  「变异验证（窗口判定边界翻转）确认守卫有效」经实测**不成立**（`<=` 改 `<` 守卫全绿，无边界用例）。

## v2.6.0（2026-11-17）· 盘口比价合并页 + 订单簿瘦身（UI 重排）

这版不改任何取数与算法口径，**只解决两个「看得见但很难受」的问题**：

### ① 国区盘口藏得太深 → 和挂刀比价合并成一页

v2.4.0 把国区盘口挂在订单深度页的**最底部**。问题在于订单深度页本身可以极长：
实测一个 CS2 物品的买盘有 **169 档**，「显示前 85 档」时那一列就是 85 行，
国区盘口被压在最下面 —— 想看一眼国区五档，得先滚过上百行订单。
而挂刀比价又是另一个独立标签页，于是「两个都是跨市场价差参考」的东西分居两处。

v2.6.0 把两者合并成一个 **「盘口比价」** 页：

- 上半：**国区盘口（CNY 真实五档）** —— 在售/求购五档、国区溢价率、一键「按国区最低价锚定定价」；
- 下半：**挂刀比价（BUFF / 悠悠有品）** —— 最低价 / 前 3 档均价 / 在售 / 挂刀比例 / 转平台到手差；
- 开关从订单深度控制条挪到**国区盘口区块的标题行**（页内直接勾选启用 / 取消），
  设置页的同名开关保留且同步失效重建；
- 「盘口比价」Tab **恒存在**（原来挂刀比价只对 CS2/DOTA2 出现）——
  国区盘口对任意市场物品都可用，没有理由让整页消失；
  非 CS2/DOTA2 物品的挂刀比价降级为一行提示，不再整块报错。

### ② 订单深度内容过多 → 固定高度 + 内部滚动

订单簿原来直接铺在面板上，买盘一多，面板高度 = 买盘档数 × 行高（实测可达数千像素）。
现在：

- 两侧（卖单/买单）各自 `max-height:420px` 独立滚动，**面板高度封顶**；
- 标题留在滚动区外永远可见，表头 `position:sticky` 吸顶；
- 档数滑杆语义不变（仍决定渲染多少档），只是不再把页面撑长；
- 两侧高度差极大时（卖 9 档 / 买 169 档）尤其明显 —— 这是本次实拍的典型形态。

### 守卫

- 新增 `test/test-v2.6.0-compare-tab.js`：合并页接线 / 顺序 / 订单深度瘦身 /
  滚动容器固定高度 / 页内开关 / Tab 恒存在 / 旧入口清理，**含 6 类变异自检**；
- 守卫 16 按新契约重写（函数改名 + 挂载点搬家 + 页内开关断言），
  变异自检同步改为对「挂载调用被移除」敏感。

---

## v2.5.0（2026-11-17）· 国区溢价率标注（P3）

盘口区块下方新增一行溢价率：**国区最低在售价相对本币市场最低在售价（按汇率折算）的偏离百分比**。

- 口径：`premium = 国区最低(CNY 分) / (本币最低(本币分) × 本币→CNY 汇率) − 1`；
  `>0` 国区更贵（琥珀色），`<0` 国区更便宜（绿色）。
- 机制上对齐 fx-tool 的双锚点哲学：三个输入（国区价 / 本币价 / 汇率）全部来自已有
  数据（国区盘口请求、页面盘口 SSR、已缓存的汇率层），**零额外请求**；
  任一锚点缺失（本币无在售 / 钱包币种未知 / 汇率不可用 / 钱包本就是 CNY）如实
  标注「无法计算」，绝不硬算。
- 纯计算 `smeCnPremiumPct` 放进 v2.4.0 纯计算层切出区（新增
  `test/test-v2.5.0-cn-premium.js`），守卫 16 加 4 条接线断言。
- 「跨区价差排序视图」经评估缓做：每物品一次国区请求，全库存扫描 = 429 高危，
  等真实需求出现再立项。

---

## v2.4.1（2026-11-17）· 国区盘口取数修复 + 锚定定价补上下限

### 国区盘口为什么在真实浏览器里必然失败

v2.4.0 的取数路径 ①（listing 页抓 `item_nameid`）用 `smeRequest`（fetch）并在
`headers` 里传 `Cookie: bMarketOptOut=1`。但 `Cookie` 属于浏览器**禁改请求头**
（forbidden header name），fetch 会静默丢弃——无头 Chromium + 本地回环服务实测，
发出的请求 on the wire 根本没有此头。于是拿到的是新版 React 页 →
`Market_LoadOrderSpread(…)` 正则落空 → 恒报「Steam 未提供此物品的国区盘口」。
纯计算层测试全绿掩盖了这一点：测试只覆盖切出的纯函数，不覆盖请求层。

修复：新增 `gmFetchText(url, cookie)`——`GM_xmlhttpRequest` 由扩展层发请求，
`cookie` 字段真实生效（与参考实现 steam-market-cn-sell 的 `getText` 同路径，
`anonymous+cookie` 语义一致），仅 listing 页一步改走 GM 层；
histogram 同源请求仍走 `smeRequest`（429 冷却/超时/错误码统一）。

### 锚定定价补齐钱包上下限

v2.4.0 的 `onCnAnchor` 传 `maxTotal: 0`（不设上限）且 `minReceive` 只看
`wallet_fee_minimum`——反推结果可能低于 Steam 最低挂单价或超出钱包支付上限。
现在 `getWalletInfo` 真实路径（`g_rgWalletInfo`）补采
`wallet_market_minimum` / `wallet_trade_max_balance`（SSR 兜底路径无此二项，
按 0=不限处理，与参考实现对齐），锚定时：
`minReceive = max(1, fee_minimum, market_minimum)`，`maxTotal = trade_max_balance`（>0 才生效）。

### 守卫

守卫 16 新增两条断言：`fetchCnOrderBook` 必须走 `gmFetchText(`，且禁止
`headers: { Cookie` 写法回潮；变异验证通过（故意退回 v2.4.0 写法 → 守卫报红）。

---

## v2.2.5（2026-11-15）· 右下角浮层修复 + 无挂单不显示市场顺序

### 常驻汇率徽标为什么「右下角看不到」

四个独立原因叠在一起，任何一个都会让它消失：

1. **样式没注入**：徽标样式写在 `fxqEnsureStyle()` 里，而该函数只在打开汇率面板时调用。
   面板没开时徽标是一个没有 `position:fixed`、没有背景的裸 `<div>`，混在页面正文里几乎不可见。
   现在 `fxqEnsureBadge()` 自己先 `fxqEnsureStyle()`。
2. **重复节点直接返回 null**：原实现发现 `#sme-fxq-badge` 已存在就 `return null`，
   且没有回填 `fxqState.badge` → 后续 `fxqPaintBadge()` 永远拿不到元素。现在改为接管已有节点。
3. **拖拽坐标不夹视口**：拖动位置存了绝对 `left/top`，窗口变小或换分辨率后可能落在屏幕外。
   现在挂载后量尺寸并夹回视口（`4 ~ innerWidth/innerHeight - 自身尺寸 - 4`）。
4. **层级不足**：市场顺序浮窗 `z-index:9000`、浮动「汇率报价」按钮 `9500`，
   徽标原为 `9400`。现在提到 `9600`，并补齐 `--fxq-t3` 的兜底色（徽标不在面板 DOM 内，变量取不到）。
5. **开关语义不清**：原按钮只有高亮/不高亮两种状态，很多人误点关掉后以为「徽标坏了」。
   文案改成「常驻徽标：开/关」，并在升级后第一次启动自动恢复为开启（`sme_fxqBadgeV225` 一次性迁移，
   之后用户再关就尊重用户选择）。

### 右下角浮层互让位

- **常驻汇率徽标**：固定 `right:16px / bottom:16px`（最底一层）。
- **我的市场顺序浮窗**：`bottom` 16px → **56px**，落在徽标上方。
- **交易分析圆按钮 / 设置圆按钮**：`bottom:64px`；只有市场顺序浮窗确实可见时分析按钮才排到浮窗左侧
  （`right:280px`），浮窗隐藏时回到 `right:16px`，不再和徽标重叠。
- `mrRenderPanel()` 每次渲染后会重新调 `positionAnalysisFab()`，避免浮窗晚于按钮出现时错位。

### 我的市场顺序：没有本人挂单就不显示

原实现在「本人没有挂单」分支仍会渲染
「未在此物品发现您的上架物品 / 共 N 件在售」——用户看到的是「共 1 件在售」这种无意义提示。
现在 `phase=none`（确认无本人挂单）、`error`、或 `ok` 却无挂单时，整个浮窗直接隐藏；
只有扫描中/找到本人挂单时才显示。

### 参考 Steam Economy Enhancer：新增「出售所有箱子」

`steam-economy-enhancer` 的库存批量操作里有「出售所有箱子」，本插件此前只有
出售所有 / 重复 / 卡牌。新增 `isCrate()`（`tags` 里 `Type=Supply Crate`，另按名称
`Case/Crate/武器箱/箱子/Container` 兜底）与「出售所有箱子」按钮，复用既有的批量定价与确认弹窗。

### 守卫

新增 `test/test-v2.2.5-static.js`：源码检查 + 6 类变异验证（去掉样式注入 / 降层级 /
恢复无挂单提示 / 浮窗压回底部 / 设置按钮压回底部 / 删掉一次性迁移），全部登记进 `test/run-all.js`。

---

## v1.9.2（2026-10-28）

修复「挂刀详情加载不出来」：Steam 已把市场详情页 URL 302 成哈希 slug。

### 根因

实测 `https://steamcommunity.com/market/listings/730/★ Karambit | Fade (Factory New)`
会 302 到 `/market/listings/730/G18FB0320263003` —— URL 里已经不再是 `market_hash_name`。
脚本所有按名字查的接口（价格历史、订单深度、跨平台比价的 ID 索引映射）因此全部落空：
详情页比价标签页恒显示「该物品没有第三方平台映射（ID 索引未收录）」，
而这**不是**「未收录」，是名字被 URL 丢掉了；皮肤类物品连磨损等级都会丢
（易读 URL 会把同皮肤全部磨损 302 到同一个家族聚合页）。

### 修复

- 新增 `ssrMarketHashName()`：从页面 SSR 取规范 `market_hash_name` ——
  `loaderData` 里跟随默认 bucket（`initialSelectedBucketID` → `initialFallbackBucketID` → `buckets[0]`）
  拿焦点 classid，再到 `renderContext.queryData` 里按 classid 精确关联资产描述。
  实测（2026-10-28，真实载荷）：classid `7993042523` → `★ Karambit | Fade (Factory New)`。
- `getListingInfo()` 优先使用 SSR 规范名，解析不到才回落 URL 名（2s 内不重复试，等 SSR 注入）。
- `handleURLChange()` 作废 SSR 名缓存：SPA 跳到另一件物品不会串用上一件的名字。
- SSR 就绪后重解析 `listingInfo`，价格历史预加载不再拿着 slug 去查。
- 比价面板 Steam 锚点行区分「请求失败」与「该物品当前无在售 / 无 24h 成交」
  （Steam 对无挂单物品返回 `success:true` 但不带价格，混为一谈会被当成 bug）。

### 验证

- 新增 `test/test-ssr-market-hashname.js`（6 条，切真实实现跑）：真实形状夹具 /
  默认 bucket 选择 / queryData 已被预解析为对象 / classid 对不上不串名 / SSR 未就绪 / 结构异常不抛。
- 真实 Chromium + 真实 Steam 页面 + 真实接口端到端对照：
  修复前 `market_hash_name=G18FB0320263003` → 「该物品没有第三方平台映射」；
  修复后 `market_hash_name=★ Karambit | Fade (Factory New)` →
  BUFF ¥9999.00（在售 91）、悠悠有品 ¥9997.40（在售 10），无未捕获异常。

## v1.9.1（2026-10-28）

修复缓存配额处理逻辑错误导致的价格缓存失效：旧版 `_handleCacheQuota` 的大小判断写反
（`raw.length < 512KB` 时反而「跳过条目」，≥512KB 才清理重试），
普通大小的价格历史被误报「配额不足，已跳过缓存条目」，且一遇配额压力就粗暴全清。
改为：单条目超 512KB 在 `cache.set` 入口直接跳过（并清掉旧版）；
配额压力先按 LRU 逐条淘汰最旧缓存再重试写入，全清只作为最后手段；
仍写不进时打印 localStorage 占用 Top10，便于定位真正吃空间的元凶。

## v1.9.0（2026-10-28）

新增「跨平台挂刀比价」。数据源实测（2026-10-28，匿名可用）：BUFF / 悠悠有品（仅 CS2）；
IGXE/C5/ECO 已要求登录或无公开 API，不接。ID 映射来自
[SteamTradingSite-ID-Mapper](https://github.com/EricZhu-42/SteamTradingSite-ID-Mapper)（CC BY 4.0），
构建为合并索引发 [SmallRob/steam-namespace](https://github.com/SmallRob/steam-namespace)
`data/market-ratio-index-v1.{730,570}.json`，插件经 jsDelivr 懒加载（30 天 TTL + digest 判新）。
设计文档：`内部比价索引设计文档`。

### 新增：详情页「挂刀比价」标签页

- 仅 CS2(730)/DOTA2(570) 详情页渲染；**点开才发请求**，不自动产生平台流量
- 每平台一行：最低价 / 前3档均价 / 在售数 / 挂刀比例（平台最低 ÷ Steam 24h 中位，>100% 挂 Steam 划算，<85% 平台明显便宜）
- 转平台到手对比：平台最低×扣费系数（默认 0.85，可调 0.80~0.95）vs Steam 最低卖单税后到手
- Steam 锚点用 `priceoverview` 强制 CNY（中位价优先，抗最低单操纵）；平台价恒 CNY
- 护栏：429/403 平台级熔断 30 分钟；单物品连败 2 次 → 10 分钟退避；渠道限速 1.5s/件；未映射物品如实提示

### 新增：池子挂刀列与扫描（默认关）

- 池子明细表可选「挂刀」比例列（只显示缓存，绝不主动请求）
- 「扫描挂刀」按钮：仅 BUFF 单源、1.5s/件、单轮 100 件上限、可中断、首次点击弹确认

### 设置项

`crossPlatformQuote`（开）/ `crossPlatformAutoExpand`（关）/ `platformFeeFactor`（0.85）/ `poolRatioScan`（关）；「清除缓存」现在会连带清空 ID 索引与比价缓存。

## v2.2.4（2026-11-11）· 挂刀比价：在售数口径修正 + 平台标价背离提示

**零额外请求** —— 下面三个字段全在我们**早就调的那个响应**里，只是之前没读。

### 一、「在售」列在悠悠有品那格一直显示的是假数

比价卡表格有「在售」一列，两个平台填的却不是一回事：

| 平台 | 旧实现填的 | 实际含义 | 真实值 |
|---|---|---|---|
| BUFF | `data.total_count` | 真实在售数 | ✅ |
| 悠悠有品 | `prices.length` | **「我取的前 10 档里有几条合法价格」** | ❌ 最多 10 |

实测 AK-47 | 红线 (久经沙场)：真实在售 **11492 件**，旧实现只显示 ≤10。
用户看到的数字没有任何异常提示 —— 它不是 0、不是空，就是个看起来合理的数。

**根因**：悠悠有品的在售总数在 `Data.TemplateInfo.OnSaleCount`，而当时的实现
只取了 `Data.CommodityList[].Price`（在售价），把 `TemplateInfo` 整个丢掉了。
（顶层 `TotalCount` 也不行 —— 它是分页上限，实测恒为 500。）

**修法**：改读 `TemplateInfo.OnSaleCount`；平台没给时返回 0 → UI 显示「—」
（unknown≠0，不拿别的数顶）。

### 二、新增「平台标 Steam 价」与背离提示

同一个 `TemplateInfo` 里还有 `SteamPrice`（平台自己标的 Steam 价）与 `SteamUSDPrice`。
把它显示出来，是因为实测它**偏旧**：

| 读数 | 值 |
|---|---|
| 悠悠有品标的 Steam 价 | ¥204.10 |
| Steam `priceoverview` 24h 中位价（同一时刻） | ¥210.32 |
| 偏差 | **-2.96%** |

★ 这个值**不能**当锚点 —— 比价锚点仍然是 Steam 实测中位价，它只用来提示用户
「平台网页上标的 Steam 价和实时价不一样」，否则用户会以为脚本的挂刀比例算错了。
偏差 ≥5% 转黄、≥10% 转红；缺任一端不显示（不硬算）。

### 三、价格解析：`parseFloat` → 严格解析器

实测悠悠有品的 `Price` 字段是**字符串**（`"159"` / `"159.5"`），BUFF 的 `price` 同理。
原来的 `parseFloat(i.Price)` 有个经典坑：

```
parseFloat("1,234.56") === 1        // 遇到千分位逗号就截断，金额错 1000 倍
```

新解析器 `ratioNum()`：先剥掉千分位/货币符号，再**严格**匹配整个字符串。
宁可对脏输入返回 0（= 未知），也不像宽松正则那样从 `"12件起"` 里捞出 12 凭空造价。

### 四、测试

| 文件 | 作用 |
|---|---|
| `test/test-ratio-uuyp.js` | 纯计算层 + 解析层（14 项），用真实抓取并脱敏后的夹具 |
| `test/test-ratio-static.js` | 静态守卫：口径防回退 + **5 项变异验证** + 夹具 PII 检查 |
| `test/test-ratio-uuyp-live.js` | **在线**契约测试：上游改响应结构要报出来（网络不可达自动跳过） |
| `test/gen-ratio-fixture.js` | 夹具生成器：把真实响应的**卖家 PII** 剥掉再入库 |

三个测试都已登记进 `npm test` 统一门禁。

> 夹具的隐私处理：真实响应里带卖家的 `UserId` / `UserNickName` / `UserAvatar` /
> `SteamId` / `CommodityNo`，这些**不能**进公开仓库。生成器整条抹掉，
> 守卫每次都检查夹具里没有残留 PII。

### 五、本版没做的

悠悠有品的**成交量**（近 7 / 30 日成交笔数）需要登录态（`uu_token`），
跨站拿不到。那是「登录态第三方平台」的能力缺口 —— 第三方脚本靠 **hook 站内 XHR**
才能拿到（我们实测 `queryTemplateDetail` 匿名返回 `code:85100 当前app版本过低`）。
本插件是 Steam 侧脚本，要拿登录态数据需要另立专项，本版不碰。

---

## v2.2.3（2026-11-08）· 脚本描述精简

**功能零改动**，只改元数据。

- **`@description` 重写**：原来把 v2.0.0~v2.2.2 的更新日志整段塞进 `@description`（中文 1190 字 / 英文 2687 字），
  油猴脚本列表里只能看到一堵字墙，核心功能反而被淹没。
- **现在只留「核心功能 + 使用场景」**：按「挂单 / 看盘 / 清库存 / 复盘」分组罗列能力，
  末尾一句话点明适用人群（每天改价挂单的卖家、批量清库存的玩家、盯价格趋势与盈亏的收藏者、
  充值或转售前想先看清真实到手价的人）。
- **更新日志迁至本文档 + `CHANGELOG.md`**：原先只存在于 `@description` 里的 v2.0.2 / v2.1.0 / v2.2.2 条目
  已补进下面的版本总览表，本文档从此是更新日志的唯一事实源。
- 描述长度：中文 1190 → 283 字，英文 2687 → 825 字符。

---

## v2.2.2（2026-11-07）· 汇率报价箱子列表本地化

- **箱子列表默认显示中文名**（`fxqCaseLang: 'zh'`），可切回英文市场名
- **每行行首带箱子图标**（economy/image 哈希直画，不为图标再发请求）

---

## v2.2.1（2026-11-07）· 静默故障修复

修的是「功能根本没生效但没人知道」。详见 [CHANGELOG.md](CHANGELOG.md)（v2.2.1. 章节）。

- **7 处只写不读的持久化**（`smeKv.getSync` 缺失 + kv store 未 hydrate）
- **交易冷却角标只在触网那次显示**（限制表不随缓存落盘）
- **交易记录缓存超限被静默丢弃**（512KB → 2MB + 强制告警）
- **1.8 万行主体一直跑在非严格模式**（`'use strict'` 挪到 IIFE 开头 + 5 条守卫）
- **每次整页加载拉 5 个游戏库存** → 只拉当前 appid
- **库存 429 短间隔重试白吃配额** → 读 `Retry-After` 进冷却

---

## v2.2.0（2026-11-06）· 汇率报价面板提准

三个数字，两个是错的。详见 [CHANGELOG.md](CHANGELOG.md)（v2.2.0. 章节） 与 内部汇率报价设计文档(内部汇率报价设计文档)。

- **「Steam 参考价」改实测反推**：第三方表给 6.671，Steam 真实是 **6.7206（低估 0.78%）**，且该摩擦是人民币钱包专属
- **箱子净汇率两侧改稳健统计量**：Steam 中位价 + BUFF 前三档均价，消除错价挂单造成的 5% 偏差
- **每个数字带不确定度**，价差落在量化误差内标灰「不构成信号」
- **锚点分歧提示**（含「钱包换汇摩擦」这条最有价值的）
- **手动购汇成本锚**（独立存储，不污染自动汇率）
- **常驻汇率徽标**
- **旧汇率层收敛到共享 FxCore**（同页不再有两个汇率，补上 ECB 不公布的币种）

---

## v2.1.0（2026-11-05）· 价格提醒加波动率标注

- 价格提醒新增**波动率徽章**：近 30 天中位价的**变异系数（CV）+ 趋势拟合**
- 低波动物品的「史低」「降价」提醒因此更可信 —— 波动大时的一次性低点不值得当信号

---

## v2.0.2（2026-11-05）· 汇率报价参考面板上线

- **美金卡报价**：对照 **Steam 参考价** 与 **即期牌价** 两个锚点
- **CS2 武器箱净汇率**：取一组箱子的美元买家价，相对 BUFF 在售价给出净汇率

> 这一版的面板口径在 v2.2.0 被逐项重做（Steam 参考价改实测反推、篮子两侧改稳健统计量、
> 不确定度显式化），**面板现状请以 v2.2.0 的条目为准**，本条只记录「功能从哪一版出现」。

---

## v2.0.1（2026-11-01）· 全库存浮盈浮亏 + 交易冷却可视化

> 两件**全行业基本没人做**的事。对标：PriceCharting / SIH 的收藏品 P&L（浮盈浮亏）；交易冷却（7 天不可再挂 / Trade Protection）目前**没有任何工具**覆盖。
> 都放在「市场交易记录分析」浮窗里 —— 复用同一份成交记录数据源，不额外抓取。

### 一、全库存浮盈浮亏

仪表浮窗新增「**库存浮盈**」页签。

**口径纪律**（错一条整张表就歪）：

| 口径 | 做法 | 为什么 |
|---|---|---|
| 成本基准 | 成交记录按 **FIFO** 配对；成本用**卖家到手价**（买家支付价 − 手续费） | 直接拿买家支付价当成本 → 「买入即亏手续费」，成本虚高、浮亏虚高 |
| 已实现盈亏 | 卖出按 FIFO 消耗买入批次 | 只有 FIFO 才能把卖出与对应的买入批次配对 |
| 成本未知 | 买入记录不在索引窗口内 → 单独计数，**不猜成本** | 猜出来的成本会污染总数 |
| 现价 | `priceoverview` 最低卖价 | 与市场实际可成交价一致 |
| 未实现盈亏 | 现价 − 成本 | **未计**未来卖出手续费（界面已注明） |

面板内容：持仓件数 / 持仓市值 / 持仓成本 / 未实现盈亏 / 已实现盈亏 / 净收益 六张卡 + 逐物品明细表（按浮盈降序）。

### 二、交易冷却可视化

仪表浮窗新增「**交易冷却**」页签；库存页物品格加「锁 N 天」角标；市场物品页在面板顶部给冷却提示。

**规则与数据来源**（实测 + 官方文档核对）：

| 要素 | 来源 | 备注 |
|---|---|---|
| 冷却天数 | Steam 库存 API 的 `descriptions[].market_marketable_restriction` | **实测这是类级别天数（Valve 游戏为 7），不是「剩余天数」** —— 老物品也显示 7 |
| 获得时间 | 本地已索引的成交记录（市场买入时间） | 交易/赠送所得的物品没有买入记录 |
| 解锁日 | 获得时间 + 冷却天数 | |
| Trade Protection | 2025-07 起 CS2 交易所得物品另有 7 天可撤销保护期 | 起始时间不可得时**标注「来源未知」而非编造日期** |

**诚实性设计**：Steam 的社区库存 API **不暴露单个资产的剩余限制天数**（`asset_properties[]` 只有 Pattern/Wear/Certificate 等外观属性；限制天数是类级别的）。所以：
- 只有限制天数、没有获得时间 → **无法判断是否仍在冷却期** → 不显示角标（宁可少说，不可乱说）
- 交易/赠送所得 → 起始时间未知 → 冷却清单里单列「来源未知」一类

### 三、数据采集补充

- 库存 API 解析时顺带采集 `market_tradable_restriction` / `market_marketable_restriction`（此前完全没读这两个字段）。
- 新增 `fetchInventoryHoldings()`：汇总用户可市场物品的持仓（件数 + 冷却规则），复用既有的分页/缓存/限流。
- 市场物品页与库存页进入时**后台预热**一次库存限制数据（走库存限流通道，不阻塞首屏）。

### 四、工程

- 纯计算层新增 `smeCostBasis()`（FIFO 成本基准）与 `smeCooldownList()`（冷却清单），无 DOM 无 GM 依赖。
- 新增 10 个单测（33 个纯计算层用例）与 2 项静态守卫（守卫 10：仪表两页的接线与口径必须保持；守卫 11：图标名引用必须存在 —— 修掉一个会渲染成 undefined 的 `ICONS.wallet`）。
- `npm test` 现为 **115 个用例 + 11 项静态守卫**，全绿。

---

## v2.0.0（2026-11-01）· 新版市场页适配 + 存储统一

> 起因：一次面向真实用户的调研 + 一线实测（详见 [内部调研报告](内部调研报告)）。
> 结论：Steam 已把社区市场整体改版为 React SSR，插件里 **4 条数据链路同时静默失效** ——
> 它们不报错、不崩，只是安静地返回空值。本版把它们一次性修好，并把存储收敛到单一存储层。

### 一、止血：4 个静默故障

| # | 故障 | 现象 | 修法 |
|---|---|---|---|
| 1 | **市场顺序跟踪分页全废** | `mrParseRenderContext` 匹配 `window.SSR.renderContext=JSON.parse("`，而该标记在当前市场页出现次数 = **0** → 分页解析恒返回 null → 1683 条挂单只能看到前 20 条，**市场排名严重失真** | 改从 `<script id="valve-ssr-data">` 统一解析 |
| 2 | **订单深度取到别的磨损变体** | 新版是「同款家族聚合页」，一次 SSR 里混着三个变体：URL 变体 / `initialFallbackBucketID` / `buckets[0]`（实测 FT→orderbook 是 MW、listings 是 BS）。旧实现盲取第一个盘 → **超价/低价检测与定价建议全部失真** | 订单簿**变体感知**：从 queryKey 读归属变体并与目标比对，不一致时显式取目标变体的盘，面板如实标注 |
| 3 | **`item_nameid` 四条链路全断** | 全站 `Market_LoadOrderSpread` / `g_item_nameid` / `"item_nameid"` 计数均为 **0** → `itemordershistogram` 实际不可达 → 补充包卡牌均价、宝石袋价、库存页订单簿、我的挂单订单簿全失效 | 补充包改走 `market/search/render`（`results[]` 直接带 `sell_price`，1~2 次请求取代 20 次整页抓取）；订单簿改走物品页 SSR |
| 4 | **新版页手续费按美元算** | 新版页无 `g_rgWalletInfo` / `v_currencyformat` / `GetCurrencyCode` → `getWalletInfo()` 退回**硬编码 USD 默认值** → CNY 用户的税后到手价按美元口径 | 新增 SSR 钱包上下文：币种（`eCurrency`）/ 地区语言（`Config`）/ 发行商费率（`listings[].publisherFeePct`） |

### 二、货币映射改为单一事实源

依据 Steamworks 官方「Appendix A: ECurrency Values」逐条对齐，**修正旧表 5 处错误**：

| ID | 旧值 | 官方值 |
|---|---|---|
| 8 | 缺失（回退 USD） | **JPY** |
| 38 | UYU | **KWD** |
| 39 | CZK | **QAR** |
| 41 | QAR | **UYU** |
| 43 | JPY | **HRK**（已废弃） |

同时修掉 `CURRENCY_SYMBOLS` 与 `CURRENCY_ID_TO_CODE` 自相矛盾的问题（6/7/25-28 标错、缺 29-47），两张表合并为一份，并加了自检函数 + 单测断言。

### 三、存储统一到 IndexedDB

旧版是**四轨并存**（设置走 GM、缓存走 localStorage、池子/比价走 GM、补充包/MR/库存又走 localStorage），
localStorage 的 5MB 配额是最大痛点（代码里为此写了一套 LRU + 配额兜底）。现在：

- 统一到 IndexedDB `sme_store`（三个 store：`settings` / `cache` / `kv`）
- **读仍是同步**（内存镜像热层），**写是异步落盘**，不阻塞 UI
- 旧数据（GM 设置 + localStorage `sme_*`）**自动迁移**，迁移后不删旧数据（保留回滚余地）
- IndexedDB 不可用（隐私模式 / 老浏览器）→ 自动退回 GM + localStorage，功能不挂
- 设置额外保留一份 GM 同步镜像：插件 `@run-at document-start`，「显示更多价格」要在 react-dom 初始化前同步读到设置

### 四、新增功能

- **价格提醒**：详情页「价格提醒」按钮，记录当前价，跌破阈值（默认 10%）时站内提示 + 浏览器通知。**只读**，不下单不改价；基准是「添加那一刻的价格」而非滚动均值；同价位幂等不重复推送。竞品（SIH / Steam Helper）都有、本插件此前完全缺失的能力。
- **求购单（买盘）摘要**：订单深度面板新增「求购总量 / 在售总量 / 求购档数 / 在售档数」四张卡，并给出可执行结论：「把挂单价压到 X 或更低即可被求购方直接收走」。
- **同款各变体最低价一览**：`buckets[].min_price` 免费给出每个磨损变体的最低价，零额外请求。
- **两种新定价口径**（快速出售面板）：「近 N 日中位价」（惰性取历史，抗单笔异常成交）、「挂刀比价目标价」（压到「在 Steam 卖 ≈ 在平台卖」，只读已有比价缓存、不主动抓取）。

### 五、工程基建

- **v2.0.0 纯计算层**（`SME-PURE-LAYER`）：SSR 解析 / 货币映射 / 定价策略 / 价格提醒判定 / 库存浮盈 / 交易冷却，无 DOM 无 GM 依赖，可离线单测。
- **测试体系**：新增 `npm test` 统一入口（此前 6 个各自独立的脚本，没有 runner、没有 CI 入口）；新增纯计算层契约测试（23 例）、真实页面冒烟测试（8 例）、静态守卫（8 项）。
- **真实页面夹具**：`test/fixtures/steam-market-item-ssr.html` —— 2026-11-01 实抓的市场页 SSR（已裁剪），里面保留的正是「三变体并存」那个真实场景。
- **静态守卫**：把本次 4 个静默故障的形态钉死 —— 旧标记不得复活、`item_nameid` 不得重引入、纯计算层不得引入 DOM 依赖、裸 `fetch` 不得散落、货币映射不得退回字面量表。

### 破坏性变更

- 存储从 localStorage / GM 迁到 IndexedDB。**旧数据会自动迁移**，但如果用户回退到 v1.9.x，新版本写入的数据读不到（反之亦然）。设置仍保留 GM 镜像，回退后设置可读。
- 补��包「卡牌均价」的取价口径从「逐笔成交最低卖价」变为「`search/render` 的 `sell_price`」，两者同为最低卖价口径，数值应一致。

---

## v1.5.0（2026-10-12）

基于 v1.4.9 新建 `steam-market-enhancer-1.5.0.user.js`（9266 行），新增"市场物品页显示更多价格"（移植参考 [sffxzzp/marketshowmore](https://github.com/sffxzzp/userscripts/blob/master/steam/marketshowmore.user.js) 的思路）。

### 新增：显示更多价格（新版 React 市场物品页）

新版市场物品页为 React SSR + 客户端 hydrate，订单表格组件内部只渲染 `orders.slice(0, 6)`（默认 6 行）。本功能让订单表格直接渲染更多价格行：

- **假 React DevTools hook**：`installShowMoreHook()` 在 document-start 阶段（页面 react-dom 初始化之前）向 `window` 注入假的 `__REACT_DEVTOOLS_GLOBAL_HOOK__`。react-dom 初始化时调用 `hook.inject()` 即完成绑定，之后每次 commit 回调 `hook.onCommitFiberRoot`；若页面已存在真实 hook（用户装有 React DevTools 扩展）则本模块让位不注入
- **fiber 树 patch**：`smmProcessFiberRoot(root)` 在每次 commit 后（200ms 防抖合并连续 commit）遍历 fiber 树，将接收 `orders` 数组 prop（带 `currency` 属性）的组件定义替换为包装函数；包装函数把 `props.orders` 替换为 Proxy，拦截 `.slice(0, 6)` 并改写为 `.slice(0, N)`（N 为设置行数），借助页面自身渲染流程显示更多行
- **设置项**：`showMorePrices` 开关（默认开）+ `showMorePricesRows` 行数（默认 20，6-100 钳制）；行数改动即时生效（Proxy 在切片时读取设置），开关切换通过 `onShowMorePricesToggle` 统一处理（关闭时 `disableShowMorePrices` 停用 hook 并尽力还原组件定义，保留 hook 对象本身以维持 react-dom 绑定，重新开启无需刷新）

### 其他改动

- **`@run-at` document-idle → document-start**：假 hook 必须在 react-dom 初始化前注入才能被绑定，这是本功能的硬性要求；脚本主体逻辑原本就等待 DOM ready + URL 稳定后才初始化（见文件末尾启动段），提前执行不影响既有功能（顶层仅 `GM_addStyle` 与 XHR 拦截两个副作用，均不依赖 DOM）
- **URL 变化处理**：`handleURLChange` 进入物品页时幂等补注入（覆盖 SPA 导航场景；完整页面加载已在 document-start 注入）
- 描述、设置面板"显示更多价格"分组、浏览页悬浮设置弹窗、关于功能列表同步更新

### 验证

`node --check` 通过；冒烟测试（桩环境模拟 React commit）11 项全部 PASS：hook 注入与 inject、patch 前 6 行 / patch 后 20 行、原组件引用保留、连续 commit 不重复嵌套包装、非 orders+currency 组件不受影响、其它 `slice(0,3)` 调用不受干扰。

---

## v1.4.9（2026-10-11）

同步自 Chrome 扩展版 SteamKit（`SteamKit-Crx/ext/rob/market-enhancer.js` v1.4.9），新增文件 `steam-market-enhancer-1.4.9.user.js`（9031 行）。

### 新增：参考货币换算

在市场价格旁显示换算后的参考货币价格（如钱包为 INR 时显示 `≈¥xx.xx`），支持新版 React 市场页与旧版页面：

- **汇率获取**：`getExchangeRate` / `getExchangeRateSync`，数据源 fawazahmed0/currency-api（jsdelivr + pages.dev 双镜像回退），以 USD 为基准计算交叉汇率，6 小时内存缓存；`GM_xmlhttpRequest` 绕过 Steam CSP
- **货币识别**：`detectCurrencyFromText` 从价格文本符号检测货币（40 种货币符号映射 `CURRENCY_SYMBOLS_BY_CODE`、零小数位货币、逗号小数货币、符号歧义优先级、按符号长度降序匹配）
- **页面货币检测**：`detectPageCurrencyCode` 三级来源（SSR renderContext `wallet_currency` → `getWalletInfo` → 页面价格符号统计），1 分钟缓存
- **价格注入**：`injectAllReferencePrices` 匹配经典选择器 + 叶子 span 扫描（新版 React 页），注入 `.sme-ref-price` 标签（含到手价括号显示，订单深度区域省略）；`MutationObserver` 监听 React 重渲染自动补注（过滤自身注入避免死循环）；`isInsideSmeContainer` 排除设置面板/统计卡片等自有区域
- **设置项**：`referenceCurrency`（40 种参考货币下拉，默认 CNY）+ `showReferencePrice` 开关（关闭即清理所有注入标签）；`@connect` 新增 `cdn.jsdelivr.net` / `latest.currency-api.pages.dev` / `*`

### 其他改进

- **`parsePriceToCents` 重构**：新增 `decimalComma` 参数（已知逗号小数货币直接按欧式解析），支持空格千分位（如 `10 863,00`），双分隔符按最后出现位置判定的健壮逻辑
- **设置面板改版**：分组卡片式双列布局（`.sme-setting-group` + `createGroup`/`makeRow` 辅助函数），≤640px 单列响应式
- **价格历史页**：统计卡片 `makeStatCardWithRef` 附带参考货币价（`≈` 前缀同行显示），汇率缓存未命中时异步加载后自动重绘，钱包信息未就绪时轮询等待
- **市场顺序面板增强**：`mrFindFilterContainer` 尝试嵌入"筛选上架物品"侧边栏内部（重置搜索按钮下方，找不到则回退右下角浮动）；排名展示升级为"我的排名"标签 + 渐变大数字（上升绿 / 下降红渐变）；面板被 React 卸载后自动重新嵌入
- **订单深度**：价格/到手列宽改 `auto` 自适应，长价格不再换行
- **清理死代码**：移除无引用的 `PRICE_COLORS`、`isBoosterPack`、`isCrate`、`.sme-booster-loading` 样式

### 验证

`node --check` 通过；11 个关键新符号（`referenceCurrency`×7、`getExchangeRate`×7、`injectAllReferencePrices`×5、`setupRefPriceObserver`×4、`mrFindFilterContainer`×3 等）全部就位；无扩展版 SF-TOGGLE-GUARD 残留。

---

## v1.4.8

修复市场顺序跟踪在挂单数量多的物品页触发 Steam 限流、导致页面在售列表"几秒后消失无法加载"的严重性能问题（基于 v1.4.7 新建 `steam-market-enhancer-1.4.8.user.js`，8284 行）。

**根因**：探测轮页窗口数随本人挂单数量无上限增长（每挂单 3 个窗口页），数分钟内发出上百个带登录态请求触发 429，殃及页面自身 React Query 请求；徽章直接向 React 容器插入子节点造成 hydration 冲突整树重建。

**修复**：
1. **全局限速器** `mrAcquireSlot(gen)`：最小间隔 1100ms + 62s 窗口最多 18 请求 + 429 进入 60s 全局冷却
2. **探测页数上限** `MR_PROBE_MAX_PAGES`=12，窗口按挂单排名升序保留；未探测到的挂单沿用上次排名合并，不再触发全量重扫
3. **徽章改 data 属性渲染**：`setAttribute('data-sme-rank')` + CSS `::after` 伪元素（`content:attr(data-sme-rank)`），React diff 不移除非受控属性
4. **性能优化**：`mrParseRenderContext` 改 `indexOf` 跳跃式定位（整页 HTML 数 MB 时每页省数十 ms）；徽章扫描先按叶子节点过滤；Observer 回调加 `phase==='ok'` 与可见性检查

---

## v1.4.7（含于 `steam-market-enhancer-1.4.6.user.js` 文件，@version 1.4.7）

### 订单深度可视化增强

- **全量多档数据**：`fetchOrderHistogram` 解析 `sell_order_graph`/`buy_order_graph`（累计数量展开为逐档）+ `sell_order_table`/`buy_order_table` 双数据源，最多 200 档
- **税后到手列**：每档显示卖家实际到手价（扣除手续费）
- **累计分布**：订单累计数量列
- **档数可调**：滑块 5~200 档实时调节显示深度
- **一键刷新**：跳过缓存强制重新拉取（SSR 直读与 API 双通道）
- **控制条**：显示档数 / 买卖总挂单量统计

---

## v1.4.6（含于 `steam-market-enhancer-1.4.6.user.js` 文件）

### 新增：我的挂单市场顺序跟踪

针对新版 React 市场页实现我的上架物品在市场中的精确排名（价格升序）：

- **两阶段策略**：全量扫描（每页 20 条，上限 100 页 / 2000 条，650ms 间隔）定位"我的上架物品"标记行 → 周期探测（400ms 间隔，仅探测窗口页）跟踪变化
- **精确排名**：同价并列计数（tieCount），面板显示 `#排名 / 总数`、我的价格、同级件数
- **售出自动刷新**：探测发现排名前移自动更新；自动刷新间隔 30s~600s 可配置，连续失败指数退避（上限 2^5 倍）
- **DOM 徽章**：我的挂单行与卡片上注入排名徽章（最靠前高亮）
- **浮动面板**：右下角 `#sme-mr-panel`，可折叠，显示我的挂单列表与排名变化
- **设置项**：跟踪开关 / 自动刷新开关 / 刷新间隔

---

## v1.4.5

### 新增：库存页自主定价快速出售

在库存页快速出售面板基础上新增自主定价能力（+784 行，7218 行）：

- **突破 Steam 定价限制**：自定义到手价直接换算支付价，可低于 Steam 最低挂单价限制
- **多模式定价**：最高买单（即时成交）/ 最低卖单 -1 分（低价抢占）/ 与最低卖单同价 / 自定义到手价 / 自定义支付价，单选切换
- **实时联动**：自定义价格输入时实时显示手续费后到手价 / 买家支付价、与最低卖单的偏离比例警告
- **批量自定义价格出售**：`showMultiSellDialog` 对同名物品批量以指定价格出售
- **选中物品分组定价**：多选物品按组分别定价出售
- **物品信息解析**：`getActiveInvItem` 从 `.item.activeInfo` + `g_ActiveInventory` 提取 appid/contextid/market_hash_name

---

## v1.4.4

补充包制作器 UI 改版（6479 行，+135/-47）：

- **纯图标操作按钮**：队列（绿边框/激活蓝填充）/ 收藏（空心星/实心星）/ 拉黑（红边框/红填充）28×28 固定尺寸，状态变色 + hover 悬浮效果
- **游戏横版封面**：184×69 封面图多 CDN 回退链（`shared.akamai.steamstatic.com` capsule_231x87 → capsule_184x69 → capsule_467x181 → header.jpg → `cdn.cloudflare.steamstatic.com` 兜底 → 内联 SVG 占位图），成功结果 `localStorage` 缓存（`sme_cover_{appid}`）
- **表格优化**：横版封面列、已完成游戏名称删除线、链接组紧凑布局、容器横向滚动

---

## v1.4.3

补充包英文名解析与市场链接修正（6391 行，+297/-65）：

- **英文名解析**：`fetchEnglishName` 调用 `store.steampowered.com/api/appdetails?l=english` 获取游戏英文名（`gmFetchJson` GM 跨域封装，12s 超时），`pureName` 清理名称后缀（™ ® 等）
- **链接修正**：补充包市场链接使用 `{appid}-{EnglishName} Booster Pack` 格式（旧版用中文名导致链接 404）；`resolveBoosterEnglishName` 三级回退（缓存 → API → 原名兜底）
- **异步补链**：`updateBoosterLinksAsync` 对当前页游戏并发 3 路拉取英文名后回填表格行链接
- **英文名缓存**：`sme_booster_en_name_cache` localStorage 持久化
- **表格图标化**：操作按钮 / 链接 / 状态列改用 SVG 图标，新增提示行说明

---

## v1.4.0（2026-08-11）

新增补充包制作器页面适配（`/tradingcards/boostercreator/`，6160 行，+1027 行），参考过时脚本 `steam补充包制作增强-old.js`（v4.02）：

- **游戏数据**：从 `CBoosterCreatorPage.sm_rgBoosterData` 读取游戏列表与宝石成本
- **游戏列表表格**：名称 / 状态（可制作/冷却中/已完成）/ 宝石成本 / 卡牌均价（含补充包买单）/ 利润（绿正红负）/ 市场链接，表头排序 + 分页（5~100 条/页）
- **游戏分类**：队列 / 收藏 / 黑名单三态互斥管理，`localStorage` 持久化
- **卡牌均价查询**：`market/search/render` 搜普通卡牌 → 逐卡获取 `item_nameid` → `itemordershistogram` 最低售价，均价 ×3；600ms 限流，价格缓存持久化
- **利润计算**：max(卡牌均价×3×0.87, 补充包买单) − 宝珠成本（按一袋 1000 gems 市场价折算，支持自定义宝珠成本）
- **一键批量制作**：队列中可制作游戏逐个 POST `ajaxcreatebooster/`（1.5s 间隔），确认对话框 + 进度条，宝石不足自动停止
- **会话 ID**：复用 `resolveSessionId()` 6 级回退链（替代旧脚本的脆弱 cookie 解析）

---

## v1.3.6

参考 [Steam Market Listings Group 2.6.2](steam-market-listings-group/steam-market-listings-group.2.6.2.js) 深度优化重新上架流程：

- **6 级会话 ID 回退**：`g_sessionID` → meta 标签 → cookie → SSR 深度扫描（递归对象树）→ 页面源码正则 → 远端页面拉取，异步 `resolveSessionId()` 统一入口 + 会话级缓存（旧版仅 3 级同步来源，新版 SSR 页面可能全部失效）
- **assetid 重获取**：下架回库后按 `classid` 轮询库存 API 定位可用资产（1.5s 间隔 / 10s 超时），修正"assetid 下架后不变"的错误假设；`usedAssetIds` 防同批次重复
- **自定义改价对话框**：`showPriceDialog` 到手价↔支付价双向联动、预填建议价、货币小数位自适应、千分位/欧式逗号兼容
- **contextid 多来源解析**：`resolveContextId`（`g_rgAppContextData` → SSR loaderData → 页面正则 → 静态映射）
- **重新上架流程重写**：上架失败 2 次重试、delist/relist 失败分别追踪并展示 Steam 错误消息、`_relistBusy` 互斥
- 全量 sessionid 迁移：下架 / 转宝石等操作统一改用 `resolveSessionId()`

---

## v1.3.4

修复库存页批量出售/快速出售价格缩小 100 倍的严重 Bug（如 ₹221 上架为 ₹2.21）：

- **根因**：`getWalletInfo()` 将回退值（USD）写入缓存导致永久返回错误货币；`fetchOrderHistogram` 直读 `g_rgWalletInfo` 回退 USD；`fetchInvPriceOverview` 缺 `currency` 参数；`CURRENCY_SYMBOLS` ID 23/24（CNY/INR）映射互换
- **修复**：回退值不缓存（仅成功读取 `g_rgWalletInfo` 才缓存）；histogram 改经 `getWalletInfo()`；priceoverview 增加 `&currency=`；符号映射修正

---

## v1.3.3

修复库存页批量出售两个关键 Bug：

- **品类筛选物品收集**：被品类筛选隐藏的物品（`.itemHolder` display:none）仍被计入；增加元素与父级 display 检查
- **欧洲数字格式解析**：v1.3.2 先移除逗号再做欧式检测导致分支永不执行（价格放大 100 倍）；改为先检测后移除，验证 `221,00`→22100 ✓ / `1,234.56`→123456 ✓
- **配套**：价格概览失败结果不缓存（可重试）+ 429 自动重试（2 次，10s/15s）；`median_price` 回退；订单直方图回退定价防高价值物品低价出售

---

## v1.3.2

修复库存页"出售所有物品"批量出售数量错误：

- **根因**：`.inventory_ctn .item` 匹配到其他游戏隐藏库存容器的物品
- **修复**：按 `g_ActiveInventory.m_appid` 过滤当前游戏物品 + `.inventory_ctn` display 回退检查 + DOM 去重；`sellItem()` 支持堆叠物品数量（`amount` 参数）

---

## v1.3.1

修复新版 Steam 市场页面订单深度加载失败：

- **根因**：订单簿数据迁移至 `SSR.renderContext.queryData`（嵌套 JSON 字符串内 React Query dehydrated state），旧版仅搜 `loaderData`；正则兜底无法匹配多层转义
- **修复**：新增 `renderContext.queryData` 提取路径（`findOrderBookDeep` 递归搜索）；提取 `buildOrderBookFromRaw()` 消除三处重复；正则 `"?` 改 `[\\"]*` 兼容多层转义；放宽有效条件（接受仅有最高买/最低卖价）
- **图标**：升级"圆环·箭头·星"方案（渐变背景 + Steam 风格圆环 + 趋势箭头），16px 尺寸下辨识度更高

---

## v1.3.0

集成 [Steam Economy Enhancer](https://github.com/Sneer-Cat/Steam-Economy-Enhancer) 核心能力（+1836 行）：

- **货币特定取整**：`CURRENCY_CODES_TO_ROUND` 11 种货币（JPY/KRW/VND 等）手续费改 `Math.round`；`CURRENCY_ID_TO_CODE` 43 种货币映射；取整顺序与 SEE 对齐
- **我的挂单页增强**：批量选择（全选/5/25/超价）、批量下架/重挂、表头排序、实时搜索；`withMarketRetry` 429 退避
- **库存页支持**：价格标签（priceoverview API + 限流缓存）、快速出售面板、批量操作工具栏（出售所有/重复/卡牌、转宝石）、MutationObserver 监听新物品
- **交易报价页支持**：双方价值摘要 + 差额对比 + 选中全部物品按钮
- **物品类型差异化定价**：普通卡牌/闪箔卡牌/杂项独立价格范围
- **扩展 @match**：库存页、交易报价页

---

## v1.2.2

彻底修复新版 React 页面订单深度不可用（页面移除了 `item_nameid` 等旧全局变量）：

- 新增 `extractOrderBookFromSSR()` 直接从 SSR 提取 `rgCompactBuyOrders`/`rgCompactSellOrders`（压缩数组格式，零网络请求）+ 正则兜底
- 统一订单簿入口 `fetchOrderBook()`：SSR 优先 → API 降级
- 修复多处价格单位 Bug：`calcLowestListingPrice`/`calcHighestBuyOrderPrice` 的 `parseFloat×100` 100 倍误差、订单深度显示分值未除 100
- `CURRENCY_SYMBOLS` 28 种货币映射 + `getCurrencySymbol`（优先从 `v_currencyformat` 提取）

---

## v1.2.1

- 修复价格历史缓存 `Date` 序列化导致 `p.t.getTime is not a function`（统一存时间戳数字 + 旧缓存自动失效）
- 新增 `getItemNameIdAsync()`（6 次 × 500ms 重试）+ `findItemNameIdDeep` 递归搜索，修复 `g_item_nameid` 异步加载时订单深度不可用

---

## v1.2.0

已拥有物品标识健壮性增强（参考 `steam-market-owned-items.user.js`）：

- 会话级缓存验证（`sessionStorage` 检测新会话自动清过期缓存）
- 修复 Map 序列化为 `{}` 的 Bug（`Array.from(entries)` / `new Map(entries)`）
- 请求队列限流（`enqueueInv` 串行 + 600ms 间隔）
- 精细化错误处理（429 重试退避 / 400 降级 / 5xx 级联降级）+ 三级降级链（default → json → context 1）
- 详情页也显示 `×N` 徽章

---

## v1.1.0

借鉴 Steam Economy Enhancer 的价格管理能力（+753 行）：

- 超价/低价检测（红/琥珀/绿四色标注 + 建议价箭头）
- 四种定价算法（最高价优先 / 最低卖单 / 最高买单 / 历史均价）+ 价格偏移 + 范围钳制
- 智能异常低价过滤（按第二低价数量分级 5%~30% 阈值）
- 一键重新上架（下架 → 等待回库 → 建议价重挂，进度反馈）
- 手续费双向计算（迭代逼近法）+ 设置面板分组改版

---

## v1.0.0

初始版本，参考 [Steam Market Listings Group](https://greasyfork.org/scripts/590179) + 玻璃态 UI 设计语言：

- 上架汇总（SSR 提取卖单，按日期分组、价格聚合，统计卡片）
- 批量下架（按价格+数量精准下架 / 全部下架）
- 价格历史趋势（SVG 折线图 + 时间范围切换，30 分钟缓存）
- 订单深度可视化（`itemordershistogram`，5 分钟缓存）
- 已拥有物品标识（浏览页 `×N` 徽章，库存自动分页 + 753 特判 context 6）
- 设置面板 + 浏览页浮动按钮；`escapeHtml` XSS 防护、SPA URL 监听、429 重试
