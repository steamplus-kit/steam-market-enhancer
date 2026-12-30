// ==UserScript==
// @name         Steam Market Listings Group
// @namespace    https://steamcommunity.com/
// @version      3.2.9
// @description  增强 Steam 挂单详情与当前出售挂单页，支持聚合筛选、批量下架与重新上架。
// @author       RayRoad
// @match        *://steamcommunity.com/market/*
// @homepageURL  https://keylol.com/t1056455-1-1
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiBmaWxsPSJub25lIiBzdHJva2Utd2lkdGg9IjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHJlY3Qgd2lkdGg9IjEyOCIgaGVpZ2h0PSIxMjgiIHJ4PSIyNCIgZmlsbD0iIzFkMWYyMyIvPjxwYXRoIGQ9Ik00NCAyNmg0OGExMCAxMCAwIDAgMSAxMCAxMHY0NCIgc3Ryb2tlPSIjNDg1MDVlIi8+PHJlY3QgeD0iMjYiIHk9IjQwIiB3aWR0aD0iNjIiIGhlaWdodD0iNjIiIHJ4PSI4IiBzdHJva2U9IiMxYTlmZmYiLz48cmVjdCBpZD0iYSIgeD0iMzYiIHk9IjUxIiB3aWR0aD0iMTAiIGhlaWdodD0iMTAiIHJ4PSIyIiBmaWxsPSIjMWE5ZmZmIi8+PHVzZSBocmVmPSIjYSIgeT0iMTQiLz48cGF0aCBkPSJtMzguNSA1NiAyIDIgMy41LTRtLTUuNSAxNiAyIDIgMy41LTQiIHN0cm9rZT0iI2YxZjJmMyIgc3Ryb2tlLXdpZHRoPSIxLjgiLz48cmVjdCB4PSIzNiIgeT0iNzkiIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCIgcng9IjIiIHN0cm9rZT0iIzQ4NTA1ZSIgc3Ryb2tlLXdpZHRoPSIyIi8+PHBhdGggZD0iTTU1IDU2aDIwTTU1IDcwaDE0TTU1IDg0aDIwIiBzdHJva2U9IiNjN2Q1ZTAiIHN0cm9rZS13aWR0aD0iNCIvPjwvc3ZnPg==
// @run-at       document-end
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/590179/Steam%20Market%20Listings%20Group.user.js
// @updateURL https://update.greasyfork.org/scripts/590179/Steam%20Market%20Listings%20Group.meta.js
// ==/UserScript==

(() => {
  "use strict";

  // <smg-language-settings>
  // Custom language: edit these settings and TEXT values only. Keep keys and {0}, {1} placeholders.
  const LANGUAGE = { "locale": "zh-CN", "cardKeyWidth": "5em" };
  // </smg-language-settings>

  // <smg-text-parameters>
  const TEXT = {
  "fast": "快速",
  "standard": "原速",
  "slow": "慢速",
  "setMinimumListingThreshold": "⚙ 设置最少检测上架数量阈值",
  "minimumListingThresholdCurrentHideTheDetailPanelWhen": "请输入最少检测上架数量阈值（当前: {0}）\n上架商品数 ≤ 此值时不显示汇总面板",
  "enterAValidNonNegativeInteger": "请输入有效的非负整数",
  "thresholdSavedRefreshThePageToApply": "已保存，阈值: {0}。刷新页面后生效",
  "setRelistingSpeed": "⚙ 设置重新上架速度",
  "waitForTheCurrentBatchToFinishBeforeChanging": "请等待当前批量操作结束后再切换速度",
  "currentEnterAPreset1Fast400MsBetween": "当前：{0}\n输入档位：1 快速（每件400毫秒，回库重查750毫秒）\n2 原速（800/1500毫秒）\n3 慢速（1500/2500毫秒）\n仅调整等待间隔，实际速度仍取决于 Steam 响应。",
  "enter12Or3": "请输入 1、2 或 3",
  "speedSetToAppliesToTheNextRelistBatch": "已切换为{0}，下次重新上架立即生效",
  "loadingSellListings": "正在加载上架数据...",
  "confirmRemoval": "确认下架",
  "cancel": "取消",
  "netPricesVary": "到手价不同",
  "select": "选择",
  "at": "的",
  "items": "件商品",
  "listedOn": "上架日期",
  "price": "价格",
  "net": "到手",
  "quantity": "数量",
  "netTotal": "到手合计",
  "remove": "下架",
  "relist": "重新上架",
  "sellMyListings": "出售 - 我的上架物品",
  "total": "共",
  "items1": "件",
  "expand": "展开",
  "collapse": "收起",
  "listingDisplayMode": "挂单显示模式",
  "byPrice": "按价格",
  "byDate": "按日期",
  "original": "原版",
  "selectAll": "全选",
  "removeSelected": "下架选中",
  "relistSelected": "重新上架选中",
  "clearSelection": "清空选择",
  "removeAll": "全部下架",
  "relistAll": "全部重新上架",
  "sellerNetTotal": "卖方到手合计：",
  "sellerNetPricePerItemIsShownInParentheses": "括号内为单件卖方到手价",
  "name": "名称",
  "actions": "操作",
  "noSellListings": "暂无上架物品",
  "itemsSelected": "已选 {0} 件",
  "select1": "选择 {0} {1} {2}",
  "modifyListing": "修改上架物品",
  "invalidOperationScope": "无效的操作范围",
  "selectItemsFirst": "请先选择要操作的商品",
  "noItemsAvailable": "没有可操作的商品",
  "aBatchIsAlreadyRunningPleaseWait": "已有批量操作进行中，请稍候",
  "all": "全部",
  "selected": "选中的",
  "specified": "指定的",
  "relist1": "将",
  "itemsAtTheSameNewPrice": "件商品以同一新价格重新上架：",
  "cancelled": "已取消",
  "buyerPays": "买方支付",
  "totalYouReceive": "您将总共收到",
  "youAreAboutTo": "即将",
  "itemsContinue": "件商品，确认继续？",
  "confirm": "确认{0}",
  "couldNotObtainASessionId": "无法获取会话ID",
  "couldNotDetermineTheAppIdRefreshAndRetry": "无法获取应用 appid，请刷新页面重试",
  "operationFailedRefreshToVerifyYourListings": "操作失败，请刷新页面核对挂单",
  "timedOutSecondsCheckYourSteamStatus": "{0}超时（{1} 秒），请核对 Steam 状态",
  "listingRemoval": "下架请求",
  "removalFailedHttp": "下架失败: HTTP {0}",
  "steamRejectedTheRemoval": "Steam 拒绝下架",
  "removing": "正在下架 {0}/{1}...",
  "listings": "笔",
  "removalCompleteSucceeded": "下架完成: 成功 {0} {1}{2}",
  "failed": "，失败 {0} {1}",
  "relistEnterANewPrice": "重新上架 - 输入新价格",
  "relistItemsCurrentlyPricedAt": "将价格",
  "itemsAtANewPrice": "件商品以新价格重新上架:",
  "youReceive": "您将收到 (",
  "buyerPays1": "买方支付 (",
  "totalYouReceive1": "您将总共收到:",
  "items2": "件)",
  "next": "下一步",
  "returnedItemInventoryLookup": "回库库存查询",
  "inventoryLookupFailedHttp": "回库库存查询失败: HTTP {0}",
  "invalidInventoryResponse": "回库库存响应无效",
  "relisting": "正在重新上架 {0}/{1}...",
  "inventoryVerificationOrRemovalFailed": "库存核对或下架失败",
  "relistingWaitingForTheItemToReturnToInventory": "正在重新上架 {0}/{1}: 等待物品返回库存...",
  "couldNotVerifyTheReturnedAssetRelistingThisItem": "未能确认回库资产，已停止该件上架；请在库存核对",
  "listingResponseIsUncertainRefreshTheMarketOrInventory": "上架响应不明，请刷新页面或库存核对",
  "listingSubmittedCompleteAnyRequiredConfirmationThenRefreshTo": "上架已提交，请完成所需确认并刷新页面核对",
  "relistingCompleteItemsSucceeded": "重新上架完成: 成功 {0} 件",
  "removalsFailed": "，下架失败 {0} 件",
  "listingsFailedItemsReturnedToInventory": "，上架失败 {0} 件（已回到库存）",
  "itemsPendingVerificationConfirmation": "，待核实/确认 {0} 件",
  "cannotReadInventoryBeforeRemovalHttp": "无法读取回库前的库存: HTTP {0}",
  "cannotVerifyInventoryBeforeRemovalThisItemHasNot": "无法核对回库前库存，尚未下架该件物品",
  "buyMyBuyOrders": "购买 - 我的报价",
  "currentItem": "当前商品",
  "steamCommunityItems": "Steam 社区物品",
  "appNameDataIsMissing": "缺少应用名称数据",
  "listingCurrencyDataIsIncomplete": "挂单货币信息不完整",
  "cannotIdentifyTheWalletCurrencyReliablyRefreshSteamAnd": "无法可靠识别钱包货币，请刷新 Steam 页面后重试",
  "listingIsMissingListingDescriptionAssetFields": "挂单缺少 listing / description / asset 字段",
  "invalidListingIdQuantityOrDate": "挂单标识、数量或日期无效",
  "multipleWalletCurrenciesReturnedAmountsHaveNotBeenCombined": "服务器返回多种钱包货币，请刷新后核对，未混合计算金额",
  "listingAmountIsNotAValidIntegerInThe": "挂单金额不是有效的最低货币单位整数",
  "listingIsMissingAMarketItemIdentifier": "挂单缺少市场商品标识",
  "app": "应用 {0}",
  "uncategorized": "未分类",
  "failedToLoadListingsHttp": "加载挂单失败: HTTP {0}",
  "unexpectedListingResponseOrLoginStateRefreshSteam": "挂单响应格式或登录状态异常，请刷新 Steam 页面",
  "requestFailedRetry2": "请求失败，{0}/2 次重试",
  "noNewListingsInThisPageLoadingStoppedTo": "分页没有返回新挂单，已停止以避免重复加载",
  "loadingListings": "正在加载 · {0}/{1} 笔",
  "listingsChangedDuringLoadingOrCountsDifferRefreshTo": "加载期间列表发生变化或数量不一致，请刷新数据核对",
  "pageLimitReachedDataIsStillIncomplete": "达到分页安全上限，当前数据尚未完整",
  "loadingCancelledYouCanResumeTheRemainingPages": "已取消加载；可继续读取剩余分页",
  "filterAmountsAndQuantitiesMustBeNonNegativeNumbers": "筛选金额和数量需为非负数字",
  "filterValueIsOutOfRange": "筛选数值超出有效范围",
  "minimumDuplicateCountMustBeAPositiveInteger": "重复挂单数量需为正整数",
  "minimumPriceCannotExceedMaximumPrice": "最低价格不能大于最高价格",
  "startDateCannotBeLaterThanEndDate": "开始日期不能晚于结束日期",
  "filters": "筛选条件",
  "active": "（已设置）",
  "gameApp": "游戏 / 应用",
  "allGamesApps": "全部游戏 / 应用",
  "itemCategory": "物品类别",
  "allCategories": "全部类别",
  "listedFrom": "上架开始日期",
  "listedUntil": "上架结束日期",
  "minimumListingAgeDays": "至少挂单天数",
  "priceBasis": "价格口径",
  "sellerReceives": "卖方到手",
  "minimumPrice": "最低要价",
  "maximumPrice": "最高要价",
  "minimumListingsPerProduct": "同商品至少挂单数",
  "typicalPriceReference": "通常价格参考",
  "any": "不限",
  "askingPriceAboveTypicalPrice": "要价高于通常价格",
  "noTypicalPrice": "没有通常价格",
  "minimumPremiumAboveTypicalPrice": "高于通常价格至少 %",
  "clearFilters": "清空筛选",
  "typicalPriceIsNotTheCurrentLowestPriceAll": "通常价格不是当前最低价；金额均以当前钱包货币显示，堆叠挂单为整笔金额。条件组合后再按同商品挂单数筛选。",
  "close": "关闭",
  "done": "完成",
  "readyToLoad": "等待加载",
  "loading": "正在加载",
  "allListingsLoaded": "全部加载完成",
  "partialDataVerificationNeeded": "部分数据，需核对",
  "loadingFailedDataIncomplete": "加载失败，数据不完整",
  "cancelledDataIncomplete": "已取消，数据不完整",
  "listings1": "{0}/{1} 笔",
  "listings2": "笔挂单",
  "oldest": "最长",
  "days": "天",
  "askingPrice": "要价",
  "entireListing": "（整笔）",
  "items3": " / {0} 件",
  "typicalPrice": "通常价格",
  "lowest": "最低",
  "myActiveSellListings": "我当前的出售挂单",
  "resumeLoading": "继续加载",
  "loadAll": "加载全部",
  "refreshData": "刷新数据",
  "cancelLoading": "取消加载",
  "showEnhancedView": "展开增强",
  "hideEnhancedView": "收起增强",
  "byItem": "按物品",
  "searchListings": "搜索挂单",
  "nameCategoryLevelCombineKeywordsWithSpaces": "名称、类别、等级；空格组合关键词",
  "sort": "排序",
  "newestFirst": "最新上架",
  "oldestFirst": "挂单最久",
  "mostListings": "数量最多",
  "highestNetTotal": "到手合计最高",
  "lowestUnitPrice": "单价最低",
  "itemName": "商品名称",
  "selectFilteredListings": "全选筛选结果",
  "removeFiltered": "下架筛选结果",
  "relistFiltered": "重新上架筛选结果",
  "matched": "匹配",
  "listings3": "笔 /",
  "productsSellerNetTotal": "种商品 · 卖方到手合计",
  "lastScanFinishedAt": "最近扫描结束 {0}",
  "totalsIncludeOnlyLoadedData": "当前统计仅含已加载数据",
  "excludedNonActiveListings": " · 排除 {0} 笔非正常出售记录",
  "originalItemByItemLayoutAllLoadedListingsAre": "原版逐件布局 · 已加载记录在同一页展示；收起增强可查看 Steam 原生列表。",
  "noLoadedListingsMatchYourFilters": "没有匹配的已加载挂单",
  "selectAllFilteredListings": "全选筛选结果 {0} 笔",
  "selected1": "已选 {0} 笔{1}",
  "outsideCurrentFilters": "（筛选外 {0} 笔）",
  "assetDataFeesOrListingStatusDoNotSupport": "{0} 的资产、费率或挂单状态不支持安全重新上架，请在 Steam 原生界面操作",
  "relistSetPricesPerProduct": "重新上架 · 按商品设置新价格",
  "productGroupsSetEachGroupSPriceParenthesesShow": "组商品。每组分别定价，括号内为当前买方价范围。",
  "productQuantity": "商品 / 数量",
  "youReceive1": "您将收到",
  "listings4": "笔（",
  "previewConfirm": "预览确认",
  "setRelistingPricesPerProduct": "按商品设置重新上架价格",
  "enterAValidNewNetPriceForEveryGroup": "请为每组商品填写有效的新到手单价",
  "waitForOrCancelTheCurrentLoadingBatchOperation": "请先等待或取消当前加载/批量操作",
  "selectListingsFirst": "请先选择要操作的挂单",
  "listingsNetPerItemBuyerPays": "{0}：{1} 笔，单件到手 {2}，买方支付 {3}",
  "estimatedNetTotal": "预计到手合计",
  "loadedFiltered": "筛选匹配的已加载",
  "selected2": "选定的",
  "outsideCurrentFilters1": "（其中 {0} 笔在当前筛选外）",
  "theListIsIncompleteOnlyTheLoadedRecordsSpecified": "当前列表未完整加载，本次仅处理上述已加载记录。",
  "pageChangedUnstartedOperationsWereCancelled": "页面已切换，已取消尚未执行的操作",
  "relistingCompleteListingsSucceeded": "重新上架完成：成功 {0} 笔",
  "notProcessedRemovalFailed": "，未处理/下架失败 {0} 笔",
  "listingFailuresItemsReturnedToInventory": "，上架失败 {0} 笔（已回到库存）",
  "pendingVerificationConfirmation": "，待核实/确认 {0} 笔",
  "operationFailedRefreshToVerify": "操作失败，请刷新核对",
  "localResultsUpdatedRefreshToVerifyServerStateBefore": "本地列表已同步操作结果；再次操作前可刷新核对服务器状态",
  "sellListingGroupingAndFilters": "出售挂单聚合筛选",
  "backToTop": "回到顶部",
  "quantityHint": "执行数量可按组调整，0 表示跳过该组；每组按最新上架优先执行，未执行物品保留。",
  "quantityAvailable": "本组已选 {0} 件",
  "quantityForGroup": "{0} 的执行数量",
  "quantityInvalid": "请填写 0 至该组已选数量之间的整数，且至少执行 1 件。",
  "executeQuantity": "执行数量",
  "decreaseQuantity": "减少 {0} 的执行数量",
  "increaseQuantity": "增加 {0} 的执行数量"
};
  // </smg-text-parameters>

  // Placeholder contract for offline checks; do not change when translating.
  const TEXT_ARGUMENTS = {
  "minimumListingThresholdCurrentHideTheDetailPanelWhen": [
    0
  ],
  "thresholdSavedRefreshThePageToApply": [
    0
  ],
  "currentEnterAPreset1Fast400MsBetween": [
    0
  ],
  "speedSetToAppliesToTheNextRelistBatch": [
    0
  ],
  "itemsSelected": [
    0
  ],
  "select1": [
    0,
    1,
    2
  ],
  "confirm": [
    0
  ],
  "timedOutSecondsCheckYourSteamStatus": [
    0,
    1
  ],
  "removalFailedHttp": [
    0
  ],
  "removing": [
    0,
    1
  ],
  "removalCompleteSucceeded": [
    0,
    1,
    2
  ],
  "failed": [
    0,
    1
  ],
  "inventoryLookupFailedHttp": [
    0
  ],
  "relisting": [
    0,
    1
  ],
  "relistingWaitingForTheItemToReturnToInventory": [
    0,
    1
  ],
  "relistingCompleteItemsSucceeded": [
    0
  ],
  "removalsFailed": [
    0
  ],
  "listingsFailedItemsReturnedToInventory": [
    0
  ],
  "itemsPendingVerificationConfirmation": [
    0
  ],
  "cannotReadInventoryBeforeRemovalHttp": [
    0
  ],
  "app": [
    0
  ],
  "failedToLoadListingsHttp": [
    0
  ],
  "requestFailedRetry2": [
    0
  ],
  "loadingListings": [
    0,
    1
  ],
  "listings1": [
    0,
    1
  ],
  "items3": [
    0
  ],
  "lastScanFinishedAt": [
    0
  ],
  "excludedNonActiveListings": [
    0
  ],
  "selectAllFilteredListings": [
    0
  ],
  "selected1": [
    0,
    1
  ],
  "outsideCurrentFilters": [
    0
  ],
  "assetDataFeesOrListingStatusDoNotSupport": [
    0
  ],
  "listingsNetPerItemBuyerPays": [
    0,
    1,
    2,
    3
  ],
  "outsideCurrentFilters1": [
    0
  ],
  "relistingCompleteListingsSucceeded": [
    0
  ],
  "notProcessedRemovalFailed": [
    0
  ],
  "listingFailuresItemsReturnedToInventory": [
    0
  ],
  "pendingVerificationConfirmation": [
    0
  ],
  "quantityAvailable": [
    0
  ],
  "quantityForGroup": [
    0
  ],
  "decreaseQuantity": [
    0
  ],
  "increaseQuantity": [
    0
  ]
};
  const uiLocale = LANGUAGE.locale;
  function t(key, values = []) {
    return TEXT[key].replace(/\{(\d+)\}/g, (placeholder, index) => index < values.length ? String(values[index] ?? "") : placeholder);
  }
  function html(strings, ...values) {
    return strings.map((part, index) => part + (index < values.length ? String(values[index] ?? "") : "")).join("");
  }

  // ── Configuration ──────────────────────────────────────
  const CONFIG = {
    minOrders: GM_getValue("minOrders", 0),
  };
  const RELIST_SPEEDS = {
    fast: { label: t("fast"), itemDelay: 400, pollDelay: 750 },
    normal: { label: t("standard"), itemDelay: 800, pollDelay: 1500 },
    slow: { label: t("slow"), itemDelay: 1500, pollDelay: 2500 },
  };
  let relistSpeed = GM_getValue("relistSpeed", "fast");
  if (!Object.hasOwn(RELIST_SPEEDS, relistSpeed)) relistSpeed = "fast";

  function isActiveListingsPage() { return /^\/market\/activelistings\/?$/.test(location.pathname); }

  // 已知游戏的非默认 contextid 映射（其余游戏默认 context 为 2，Steam 社区物品为 6）
  const KNOWN_APP_CONTEXT = { 753: "6" };
  const DEFAULT_CONTEXT_ID = "2";

  // 2025年12月Steam市场规则变更：这些货币手续费用 Math.round 而非 Math.floor
  const CURRENCY_CODES_TO_ROUND = ["JPY", "IDR", "UAH", "CLP", "COP", "TWD", "KZT", "CRC", "UYU", "KRW", "VND"];
  // Official ECurrency IDs shared by wallets and economy IDs (2000 + ID).
  // https://partner.steamgames.com/doc/store/pricing/currencies
  const CURRENCY_ID_TO_CODE = {
    "1": "USD",
    "2": "GBP",
    "3": "EUR",
    "4": "CHF",
    "5": "RUB",
    "6": "PLN",
    "7": "BRL",
    "8": "JPY",
    "9": "NOK",
    "10": "IDR",
    "11": "MYR",
    "12": "PHP",
    "13": "SGD",
    "14": "THB",
    "15": "VND",
    "16": "KRW",
    "17": "TRY",
    "18": "UAH",
    "19": "MXN",
    "20": "CAD",
    "21": "AUD",
    "22": "NZD",
    "23": "CNY",
    "24": "INR",
    "25": "CLP",
    "26": "PEN",
    "27": "COP",
    "28": "ZAR",
    "29": "HKD",
    "30": "TWD",
    "31": "SAR",
    "32": "AED",
    "33": "SEK",
    "34": "ARS",
    "35": "ILS",
    "36": "BYN",
    "37": "KZT",
    "38": "KWD",
    "39": "QAR",
    "40": "CRC",
    "41": "UYU",
    "42": "BGN",
    "43": "HRK",
    "44": "CZK",
    "45": "DKK",
    "46": "HUF",
    "47": "RON"
};
  // 2025年12月Steam变更：单笔手续费最低额提高到 $0.01 等值（国区 ¥0.07，旧值 0.01 元）；
  // 已用真实挂单数据验证：到手 0.85 → 买方 1.00（Steam费4 + 发行商费8），到手 0.60 → 买方 0.74（两费各按最低 0.07）
  // 仅收录有实测数据佐证的货币；其余货币依赖 wallet_fee_minimum，不臆造数值
  const MIN_FEE_BY_CURRENCY = { CNY: 7 };
  // 货币元数据：小数位数与符号格式（最低货币单位换算因子 unit = 10^decimals）；
  // 未收录货币回退 {decimals:2, symbol:'$', prefix:true}（USD 规则）
  const CURRENCY_META = {
    USD: { decimals: 2, symbol: "$", prefix: true },
    EUR: { decimals: 2, symbol: "€", prefix: true },
    GBP: { decimals: 2, symbol: "£", prefix: true },
    CNY: { decimals: 2, symbol: "¥", prefix: true },
    JPY: { decimals: 2, symbol: "¥", prefix: true },
    KRW: { decimals: 2, symbol: "₩", prefix: true },
    RUB: { decimals: 2, symbol: "₽", prefix: false },
    BRL: { decimals: 2, symbol: "R$", prefix: true },
    MXN: { decimals: 2, symbol: "MX$", prefix: true },
    CAD: { decimals: 2, symbol: "C$", prefix: true },
    AUD: { decimals: 2, symbol: "A$", prefix: true },
    NZD: { decimals: 2, symbol: "NZ$", prefix: true },
    CHF: { decimals: 2, symbol: "CHF", prefix: true },
    HKD: { decimals: 2, symbol: "HK$", prefix: true },
    TWD: { decimals: 2, symbol: "NT$", prefix: true },
    THB: { decimals: 2, symbol: "฿", prefix: true },
    INR: { decimals: 2, symbol: "₹", prefix: true },
    IDR: { decimals: 2, symbol: "Rp", prefix: true },
    MYR: { decimals: 2, symbol: "RM", prefix: true },
    PHP: { decimals: 2, symbol: "₱", prefix: true },
    SGD: { decimals: 2, symbol: "S$", prefix: true },
    TRY: { decimals: 2, symbol: "₺", prefix: true },
    UAH: { decimals: 2, symbol: "₴", prefix: false },
    VND: { decimals: 2, symbol: "₫", prefix: false },
    ZAR: { decimals: 2, symbol: "R", prefix: true },
    NOK: { decimals: 2, symbol: "kr", prefix: false },
    SEK: { decimals: 2, symbol: "kr", prefix: false },
    DKK: { decimals: 2, symbol: "kr", prefix: false },
    PLN: { decimals: 2, symbol: "zł", prefix: false },
    CZK: { decimals: 2, symbol: "Kč", prefix: false },
    AED: { decimals: 2, symbol: "AED", prefix: true },
    SAR: { decimals: 2, symbol: "SAR", prefix: true },
    ILS: { decimals: 2, symbol: "₪", prefix: true },
    CLP: { decimals: 2, symbol: "$", prefix: true },
    COP: { decimals: 2, symbol: "$", prefix: true },
    CRC: { decimals: 2, symbol: "₡", prefix: true },
    UYU: { decimals: 2, symbol: "$U", prefix: true },
    KZT: { decimals: 2, symbol: "₸", prefix: true },
    QAR: { decimals: 2, symbol: "QR", prefix: true },
    KWD: { decimals: 2, symbol: "KD", prefix: true },
    PEN: { decimals: 2, symbol: "S/.", prefix: true },
    ARS: { decimals: 2, symbol: "ARS$", prefix: true },
    BYN: { decimals: 2, symbol: "Br", prefix: true },
    BGN: { decimals: 2, symbol: "лв", prefix: false },
    HRK: { decimals: 2, symbol: "kn", prefix: false },
    HUF: { decimals: 2, symbol: "Ft", prefix: false },
    RON: { decimals: 2, symbol: "lei", prefix: false },
  };
  // 价格字符串前缀 → 货币代码（无钱包信息的新版 SSR 页面用；匹配时最长前缀优先）
  const SYMBOL_TO_CODE = {
    "¥": "CNY",
    "￥": "CNY",
    "€": "EUR",
    "£": "GBP",
    "₩": "KRW",
    "₽": "RUB",
    "₹": "INR",
    "₺": "TRY",
    "₴": "UAH",
    "฿": "THB",
    "₱": "PHP",
    "₡": "CRC",
    "₸": "KZT",
    "₪": "ILS",
    "₫": "VND",
    R$: "BRL",
    MX$: "MXN",
    C$: "CAD",
    A$: "AUD",
    NZ$: "NZD",
    HK$: "HKD",
    NT$: "TWD",
    S$: "SGD",
    RM: "MYR",
    zł: "PLN",
    Kč: "CZK",
    kr: "SEK",
    $: "USD",
  };

  GM_registerMenuCommand(t("setMinimumListingThreshold"), () => {
    const val = prompt(
      t("minimumListingThresholdCurrentHideTheDetailPanelWhen", [CONFIG.minOrders]),
      String(CONFIG.minOrders),
    );
    if (val === null) return;
    const num = parseInt(val, 10);
    if (isNaN(num) || num < 0) {
      alert(t("enterAValidNonNegativeInteger"));
      return;
    }
    CONFIG.minOrders = num;
    GM_setValue("minOrders", num);
    alert(t("thresholdSavedRefreshThePageToApply", [num]));
  });

  // ── Styles ──────────────────────────────────────────────

  GM_registerMenuCommand(t("setRelistingSpeed"), () => {
    if (batchBusy) {
      alert(t("waitForTheCurrentBatchToFinishBeforeChanging"));
      return;
    }
    const value = prompt(t("currentEnterAPreset1Fast400MsBetween", [RELIST_SPEEDS[relistSpeed].label]), String(["fast", "normal", "slow"].indexOf(relistSpeed) + 1));
    if (value === null) return;
    const speed = /^[123]$/.test(value.trim()) ? ["fast", "normal", "slow"][Number(value.trim()) - 1] : null;
    if (!speed) {
      alert(t("enter12Or3"));
      return;
    }
    relistSpeed = speed;
    GM_setValue("relistSpeed", speed);
    alert(t("speedSetToAppliesToTheNextRelistBatch", [RELIST_SPEEDS[speed].label]));
  });

  GM_addStyle(`

    .smg-quantity-dialog { width:min(520px,94vw); box-sizing:border-box; }
    .smg-quantity-row { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:10px 0; }
    .smg-quantity-row span { min-width:0; overflow-wrap:anywhere; }
    .smg-quantity-row small { display:block; color:#8f98a0; margin-top:4px; }
    .smg-quantity-row .smg-price-input { width:88px; flex:0 0 88px; box-sizing:border-box; }
    .smg-qty-sec { margin:14px 0 2px; }
    .smg-qty-sec-tip { font-size:11px; color:#8f98a0; margin:0 0 6px; }
    .smg-qty-row { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:8px 0; border-bottom:1px solid #3d4450; }
    .smg-qty-row > span { min-width:0; overflow-wrap:anywhere; }
    .smg-qty-row small { display:block; color:#8f98a0; font-size:11px; margin-top:3px; }
    .smg-qty-row small.smg-qty-price { color:#c7d5e0; font-variant-numeric:tabular-nums; }
    .smg-qty-stepper { display:inline-flex; align-items:center; border:1px solid #3d4450; border-radius:3px; overflow:hidden; flex:0 0 auto; }
    .smg-qty-stepper button { width:30px; height:30px; background:#31404d; color:#c7d5e0; border:0; font-size:16px; line-height:1; cursor:pointer; transition:background .12s,transform .12s; }
    .smg-qty-stepper button:hover { background:#3d4b59; }
    .smg-qty-stepper button:active { transform:scale(.94); }
    .smg-qty-stepper .smg-price-input { width:40px; height:30px; box-sizing:border-box; flex:0 0 40px; text-align:center; border:0; border-left:1px solid #3d4450; border-right:1px solid #3d4450; border-radius:0; padding:5px 2px; -moz-appearance:textfield; }
    .smg-qty-stepper .smg-price-input::-webkit-inner-spin-button,.smg-qty-stepper .smg-price-input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0; }
    /* stepper 的 overflow:hidden 会裁切画在框外的默认焦点环；内缩描边让焦点边框四边完整可见 */
    .smg-qty-stepper .smg-price-input:focus { outline:2px solid #1a9fff; outline-offset:-2px; }
    .smg-qty-row.invalid { outline:1px solid #d1555b; outline-offset:1px; }
    .smg-qty-readonly { display:flex; justify-content:space-between; gap:10px; padding:8px 0; border-bottom:1px solid #3d4450; font-size:13px; }
    .smg-qty-readonly small { display:block; color:#8f98a0; font-size:11px; margin-top:2px; }
    .smg-qty-readonly strong { color:#fff; font-weight:600; white-space:nowrap; }
    .smg-price-input {
      background: #31404d; border: 1px solid #3d4450; color: #c7d5e0;
      padding: 6px 10px; border-radius: 3px; font-size: 14px; width: 140px; text-align: center;
    }
    .smg-relist-price-grid {
      display: grid; grid-template-columns: 1fr 1fr; column-gap: 14px; row-gap: 6px; margin-bottom: 10px;
    }
    .smg-relist-price-label {
      color: #8f98a0; font-size: 13px; white-space: nowrap;
    }
    .smg-relist-price-grid .smg-price-input { width: 100%; box-sizing: border-box; }
    /* 弹框挂在 body 下，不走 #smg-root :focus-visible；显式给价格输入统一的蓝色焦点环 */
    .smg-relist-price-grid .smg-price-input:focus { outline:2px solid #1a9fff; outline-offset:2px; }
    .smg-delist-status { color: #8f98a0; font-size: 12px; margin-top: 8px; }
    .smg-delist-status.smg-error { color: #e44; }
    .smg-delist-status.smg-ok { color: #5c7; }

    /* ── Loading overlay ── */
    #smg-loading {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 99998;
      background: rgba(27,40,56,.85);
      display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 16px;
      transition: opacity .25s ease;
    }
    #smg-loading.smg-fade-out { opacity: 0; pointer-events: none; }
    .smg-spinner {
      width: 36px; height: 36px;
      border: 3px solid rgba(102,192,244,.2); border-top-color: #66c0f4;
      border-radius: 50%; animation: smg-spin .7s linear infinite;
    }
    @keyframes smg-spin { to { transform: rotate(360deg); } }
    .smg-loading-text { color: #8f98a0; font-size: 13px; font-family: "Motiva Sans", Arial, sans-serif; }

    /* ── Confirm dialog ── */
    .smg-confirm-overlay {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 99999;
      background: rgba(0,0,0,.6);
      display: flex; align-items: center; justify-content: center;
    }
    .smg-confirm-box {
      background: var(--color-dull-5, #1d1f23); border: 1px solid #48505e; border-radius: 3px;
      padding: 24px 28px; max-width: 400px; width: 90%;
      box-shadow: 0 8px 32px rgba(0,0,0,.5);
    }
    .smg-confirm-title { color: #66c0f4; font-size: 15px; font-weight: 600; margin-bottom: 12px; }
    .smg-confirm-body { color: #c7d5e0; font-size: 13px; line-height: 1.6; margin-bottom: 20px; }
    .smg-confirm-body strong { color: #fff; }
    .smg-confirm-actions { display: flex; gap: 10px; justify-content: flex-end; }
    .smg-confirm-btn {
      padding: 6px 20px; border-radius: 3px; font-size: 13px; cursor: pointer;
      border: 1px solid #3d4450; transition: all .15s;
    }
    .smg-confirm-cancel { background: #31404d; color: #c7d5e0; }
    .smg-confirm-cancel:hover { background: #3d4f60; }
    .smg-confirm-ok {
      background: linear-gradient(180deg, #c44 0%, #a33 100%); color: #fff; border-color: #a33;
    }
    .smg-confirm-ok:hover { opacity: .85; }
    .smg-confirm-blue {
      background: linear-gradient(180deg, #66c0f4 0%, #417a9b 100%); color: #fff; border-color: #417a9b;
    }
    .smg-confirm-blue:hover { opacity: .85; }

    /* ── Delist progress bar ── */
    .smg-progress-wrap {
      margin-top: 8px; height: 6px; background: #31404d;
      border-radius: 3px; overflow: hidden; display: none;
    }
    .smg-progress-wrap.smg-visible { display: block; }
    .smg-progress-bar {
      height: 100%; background: linear-gradient(90deg, #66c0f4, #5c7);
      border-radius: 3px; transition: width .15s ease; width: 0%;
    }

    /* ── Toast notifications ── */
    .smg-toast-container {
      position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
      z-index: 99999; display: flex; flex-direction: column-reverse;
      gap: 8px; align-items: center; pointer-events: none;
    }
    .smg-toast {
      background: #1b2838; border: 1px solid #3d4450; border-radius: 4px;
      padding: 10px 20px; font-size: 13px; color: #c7d5e0;
      font-family: "Motiva Sans", Arial, Helvetica, sans-serif;
      box-shadow: 0 4px 16px rgba(0,0,0,.4);
      pointer-events: auto; opacity: 0; transform: translateY(12px);
      transition: opacity .3s, transform .3s;
    }
    .smg-toast.smg-toast-show { opacity: 1; transform: translateY(0); }
    .smg-toast.smg-toast-hide { opacity: 0; transform: translateY(12px); }
    .smg-toast.smg-ok { border-color: #5c7; color: #5c7; }
    .smg-toast.smg-error { border-color: #e44; color: #e44; }
    /* 直接使用示例页的 Steam CSS 变量和原容器，原版列表节点保持不变。 */
    #smg-root { width:100%; min-width:0; }
    #smg-panel { box-sizing:border-box; background:transparent; border:0; border-radius:0; margin:0; padding:8px; width:100%; font-family:inherit; color:var(--color-text-body, #acb2b8); }
    #smg-root [hidden], .smg-native-grid[hidden], .smg-native-grid [hidden] { display:none !important; }
    .smg-header { display:flex; align-items:center; justify-content:flex-start; gap:12px; margin-bottom:8px; flex-wrap:wrap; }
    .smg-title, #smg-buy-root .smg-buy-title { margin:0; font:inherit; font-size:18px; font-weight:600; color:var(--color-text-body-title,#f1f2f3); }
    #smg-root:not(.smg-active-root) .smg-title, #smg-buy-root .smg-buy-title { margin-bottom:8px; }
    #smg-toggle { margin-left:auto; }
    .smg-toolbar { display:flex; gap:8px 12px; align-items:center; flex-wrap:wrap; padding:8px; }
    .smg-modes { display:flex; gap:2px; }
    #smg-root button, .smg-native-grid button { font:inherit; font-size:13px; min-height:32px; padding:5px 12px; border:1px solid transparent; border-radius:2px; color:var(--color-text-body-title,#f1f2f3); background:rgba(72,80,94,.35); cursor:pointer; }
    #smg-root button:hover, .smg-native-grid button:hover { background:rgba(72,80,94,.65); }
    /* 同类操作统一配色，覆盖工具栏、聚合行及原版行操作弹窗。 */
    #smg-root :is(#smg-selected-delist, #smg-delist-all-btn, [data-smg-action="delist"]),
    .smg-native-actions [data-action="delist"] { background:#a33138; border-color:#c44c55; color:#fff; }
    #smg-root :is(#smg-selected-delist, #smg-delist-all-btn, [data-smg-action="delist"]):hover:not(:disabled),
    .smg-native-actions [data-action="delist"]:hover:not(:disabled) { background:#bd3b44; }
    #smg-root :is(#smg-selected-relist, #smg-relist-all-btn, [data-smg-action="relist"]),
    .smg-native-actions [data-action="relist"] { background:#216394; border-color:#3885ba; color:#fff; }
    #smg-root :is(#smg-selected-relist, #smg-relist-all-btn, [data-smg-action="relist"]):hover:not(:disabled),
    .smg-native-actions [data-action="relist"]:hover:not(:disabled) { background:#287bb5; }
    #smg-root button[aria-pressed="true"] { background:var(--color-accent-8,#1a9fff); color:#fff; }
    #smg-root button:disabled, .smg-native-grid button:disabled { opacity:.45; cursor:default; }
    #smg-root :focus-visible, .smg-native-grid :focus-visible { outline:2px solid var(--color-accent-8,#1a9fff); outline-offset:2px; }
    #smg-root input[type="checkbox"], .smg-native-select { width:18px; height:18px; accent-color:var(--color-accent-8,#1a9fff); cursor:pointer; flex-shrink:0; }
    .smg-select-label { display:flex; align-items:center; gap:6px; padding:5px 0; }
    #smg-selection-count { color:var(--color-text-body-title,#f1f2f3); }
    .smg-all-actions { display:flex; flex-wrap:wrap; gap:8px; margin-left:auto; justify-content:flex-end; }
    .smg-totals { display:flex; gap:8px; flex-wrap:wrap; padding:8px 0 12px; font-size:13px; }
    .smg-totals span { margin-left:auto; }
    .smg-table-wrap { overflow-x:auto; }
    .smg-table { width:100%; border-collapse:separate; border-spacing:0 4px; }
    .smg-table th, .smg-table td { padding:6px 8px; border:0; background:rgba(72,80,94,.2); color:inherit; text-align:center; font-size:13px; }
    .smg-table th { font-weight:500; }
    .smg-table th:nth-child(2), .smg-table td:nth-child(2) { text-align:left; }
    .smg-table tr:hover td { background:rgba(72,80,94,.32); }
    .smg-item { display:flex; align-items:center; gap:8px; min-width:180px; }
    .smg-item img { object-fit:contain; }
    .smg-item strong { display:block; color:var(--color-text-body-title,#f1f2f3); font-weight:500; }
    .smg-item span, .smg-note { display:block; font-size:12px; color:var(--color-text-body-subtitle,#acb2b8); margin-top:4px; }
    .smg-date, .smg-money { white-space:nowrap; font-variant-numeric:tabular-nums; }
    .smg-row-actions { white-space:nowrap; }
    .smg-row-actions button + button { margin-left:4px; }
    .smg-card-only { display:none; }
    #smg-back-to-top {
      position:fixed; right:max(16px,env(safe-area-inset-right)); bottom:max(16px,env(safe-area-inset-bottom));
      z-index:1000; min-height:44px; padding:8px 12px; border:1px solid #48505e; border-radius:2px;
      background:var(--color-dull-5,#1d1f23); color:var(--color-text-body-title,#f1f2f3);
      font:inherit; font-size:13px; cursor:pointer;
    }
    #smg-back-to-top[hidden] { display:none; }
    #smg-back-to-top:hover { background:#31404d; }
    #smg-back-to-top:focus-visible { outline:2px solid var(--color-accent-8,#1a9fff); outline-offset:2px; }
    .smg-native-grid > :first-child { display:none !important; }
    .smg-native-grid [style*="--grid-columns: subgrid"] > :first-child { display:flex; align-items:center; gap:8px; }
    .smg-native-sell-part[hidden] { display:none !important; }
    .smg-native-sell-row > :first-child { display:flex; align-items:center; gap:8px; }
    #smg-buy-root {
      margin-top:16px; padding:16px; box-sizing:border-box; min-width:0;
      border:2px solid var(--color-accent-8,#1a9fff); border-radius:3px;
      background:var(--color-dull-5,#1d1f23);
    }
    .smg-native-select { margin:0 4px; }
    @media (max-width:700px) { .smg-toolbar { gap:8px; } .smg-item { min-width:130px; } .smg-row-actions button { display:block; margin:4px 0 !important; } #smg-panel { padding:4px; } }
    @media (prefers-reduced-motion:reduce) { .smg-toast, .smg-progress-bar { transition:none; } .smg-spinner { animation:none; } }

    .smg-active-source { display:none !important; }
    .smg-load-actions, .smg-selection-summary, .smg-selected-actions { display:contents; }
    #smg-filter-open { display:none; }
    .smg-filter-drawer {
      box-sizing:border-box; position:fixed; inset:0 0 0 auto; margin:0; width:min(400px,100%);
      max-width:100%; height:100dvh; max-height:100dvh; padding:0; border:0; border-left:1px solid #48505e;
      background:var(--color-dull-5,#1d1f23); color:#c7d5e0; font-family:inherit;
    }
    .smg-filter-drawer[open] { display:flex; flex-direction:column; }
    .smg-filter-drawer::backdrop { background:rgba(0,0,0,.65); }
    html:has(.smg-filter-drawer[open]) { overflow:hidden; }
    .smg-filter-drawer-header, .smg-filter-drawer-footer { flex:none; padding:16px; }
    .smg-filter-drawer-header { display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:2px solid #171a1e; }
    .smg-filter-drawer-header h2 { margin:0; font-size:18px; }
    .smg-filter-drawer-body { min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:16px; }
    .smg-filter-drawer label { display:flex; flex-direction:column; gap:6px; font-size:13px; min-width:0; }
    #smg-root .smg-filter-drawer #smg-active-filters { border:0; margin:0; padding:0; }
    .smg-filter-drawer #smg-active-filters summary { display:none; }
    #smg-root .smg-filter-drawer .smg-filter-grid { grid-template-columns:minmax(0,1fr); padding:0; gap:16px; }
    .smg-filter-drawer-footer { border-top:2px solid #171a1e; }
    #smg-root .smg-filter-drawer button, #smg-root .smg-filter-drawer input, #smg-root .smg-filter-drawer select { min-height:44px; }
    #smg-root.smg-active-root .smg-filter-drawer input, #smg-root.smg-active-root .smg-filter-drawer select { min-height:44px; }
    #smg-root .smg-filter-drawer-footer button { width:100%; }
    .smg-active-manager { margin:12px 0 !important; border:1px solid #3d4450 !important; background:var(--color-dull-5,#1d1f23) !important; padding:12px !important; }
    .smg-active-manager .smg-item { min-width:200px; }
    .smg-active-manager a { color:var(--color-accent-8,#1a9fff); text-decoration:none; }
    .smg-active-manager a:hover { text-decoration:underline; }
    #smg-root.smg-active-root input:not([type="checkbox"]), #smg-root.smg-active-root select,
    .smg-price-plan input { box-sizing:border-box; min-height:34px; max-width:100%; background:#171a21; color:#f1f2f3; border:1px solid #48505e; border-radius:2px; padding:5px 8px; font:inherit; }
    .smg-search { flex:1 1 260px; }
    .smg-search input { width:100%; }
    .smg-active-manager label { display:flex; flex-direction:column; gap:5px; font-size:13px; }
    .smg-active-manager label.smg-select-label { flex-direction:row; }
    .smg-active-sticky { position:sticky; top:0; z-index:50; background:var(--color-dull-5,#1d1f23); padding:8px 0; border-bottom:1px solid #3d4450; box-shadow:0 6px 12px rgba(0,0,0,.2); max-height:70vh; overflow:auto; }
    .smg-active-manager label.smg-search, .smg-active-manager label.smg-sort { flex-direction:row; align-items:center; gap:8px; white-space:nowrap; min-width:0; }
    .smg-active-manager .smg-search input { flex:1; min-width:0; width:auto; }
    .smg-sort select { min-width:0; }
    #smg-active-filters { border-block:1px solid #3d4450; margin-block:8px; padding-block:10px; }
    #smg-active-filters summary { cursor:pointer; padding:4px 8px; color:#c7d5e0; }
    .smg-filter-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; padding:12px 8px; align-items:end; }
    .smg-active-error { color:#ff9da4; font-size:13px; margin:4px 0; }
    .smg-active-error:empty { display:none; }
    .smg-list-loading { min-height:180px; display:flex; align-items:center; justify-content:center; gap:12px; padding:24px 16px; color:#acb2b8; font-size:13px; }
    .smg-list-loading .smg-spinner { width:20px; height:20px; border-width:2px; flex:none; }
    .smg-price-plan { width:min(1000px,94vw); max-width:1000px; padding:20px; box-sizing:border-box; }
    .smg-reprice-dialog { display:flex; flex-direction:column; box-sizing:border-box; min-width:0; max-height:calc(100vh - 32px); max-height:calc(100dvh - 32px); }
    html:has(.smg-reprice-dialog) { overflow:hidden; }
    .smg-reprice-dialog .smg-confirm-title, .smg-reprice-dialog .smg-confirm-actions { flex:none; }
    .smg-reprice-dialog .smg-confirm-body { min-height:0; overflow-y:auto; overscroll-behavior:contain; }
    /* Keep outward focus rings inside the scrollport without shifting field alignment. */
    .smg-reprice-dialog:not(.smg-price-plan) .smg-confirm-body { padding:6px; margin-inline:-6px; }
    .smg-reprice-dialog .smg-confirm-body > p:first-child { margin-top:0; }
    .smg-plan-product { overflow-wrap:anywhere; }
    .smg-plan-field-label { display:none; }
    .smg-plan-table { width:100%; border-collapse:collapse; font-size:13px; }
    .smg-plan-table th, .smg-plan-table td { padding:8px; text-align:left; border-bottom:1px solid #3d4450; }
    .smg-plan-table input { width:130px; }
    .smg-plan-table input:focus-visible { outline:2px solid #1a9fff; outline-offset:2px; }
    @media(max-width:700px) { .smg-active-manager { padding:8px !important; } .smg-active-manager .smg-header { align-items:flex-start; } .smg-active-manager .smg-item { min-width:160px; } }
    @media(max-width:700px) {
      .smg-reprice-dialog { width:calc(100% - 24px); max-width:480px; padding:16px; }
      .smg-reprice-dialog .smg-confirm-title { margin:0; padding-bottom:14px; border-bottom:2px solid #48505e; }
      .smg-reprice-dialog .smg-confirm-body { margin:0; padding:16px 0; overflow-x:hidden; }
      .smg-reprice-dialog:not(.smg-price-plan) .smg-confirm-body { margin-inline:-6px; padding:16px 6px; }
      .smg-reprice-dialog .smg-confirm-actions { padding-top:14px; border-top:2px solid #48505e; gap:8px; padding-bottom:env(safe-area-inset-bottom,0px); }
      .smg-reprice-dialog .smg-confirm-actions button { flex:1; min-width:0; min-height:36px; padding:8px; white-space:normal; }
      .smg-price-plan .smg-table-wrap { overflow:visible; }
      .smg-plan-table, .smg-plan-table tbody { display:block; }
      .smg-plan-table thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
      .smg-plan-table tbody { display:grid; gap:12px; }
      .smg-plan-table tbody tr { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; padding:14px; background:rgba(72,80,94,.2); border:1px solid #48505e; border-radius:3px; }
      .smg-plan-table td { min-width:0; padding:0; border:0; }
      .smg-plan-table .smg-plan-product { grid-column:1 / -1; line-height:1.6; }
      .smg-plan-table .smg-note { display:block; margin-top:4px; }
      .smg-plan-field-label { display:block; color:#acb2b8; font-size:12px; margin-bottom:6px; }
      .smg-plan-table input, .smg-reprice-dialog .smg-price-input { width:100%; min-width:0; min-height:40px; font-size:16px; }
      .smg-plan-table .smg-plan-total { grid-column:1 / -1; display:flex; justify-content:space-between; gap:12px; color:#66c0f4; }
      .smg-plan-total .smg-plan-field-label { margin:0; }
      .smg-reprice-dialog .smg-relist-price-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:16px; }
      .smg-reprice-dialog .smg-relist-price-label { white-space:normal; }
      .smg-qty-stepper button { min-width:44px; height:44px; font-size:19px; }
      .smg-qty-stepper .smg-price-input { min-width:48px; height:44px; font-size:16px; }
    }

    /* One set of real rows/actions: wide tables become narrow cards without copying controls. */
    @media (max-width:700px) {
      #smg-root .smg-table-wrap { overflow:visible; }
      #smg-root .smg-table { display:block; border-spacing:0; --smg-card-key-width:5em; }
      #smg-root .smg-table:lang(en) { --smg-card-key-width:8em; }
      #smg-root .smg-table thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
      #smg-root .smg-table tbody { display:flex; flex-direction:column; gap:12px; }
      #smg-root .smg-table tbody > tr {
        display:grid; grid-template-columns:22px minmax(0,1fr); column-gap:12px;
        padding:16px; background:rgba(72,80,94,.2); border-radius:2px; min-width:0;
      }
      #smg-root .smg-table td { background:transparent; padding:0; min-width:0; text-align:left; }
      #smg-root .smg-table td:first-child { grid-column:1; grid-row:1; display:flex; align-items:center; }
      #smg-root .smg-table td:nth-child(2) { grid-column:2; grid-row:1; }
      #smg-root .smg-table .smg-item { min-width:0; align-items:center; }
      #smg-root .smg-table .smg-item > div { min-width:0; overflow-wrap:anywhere; }
      #smg-root .smg-table .smg-item img { width:44px; height:44px; flex:none; }
      #smg-root .smg-table .smg-item :is(strong,a) { font-size:13px; }
      #smg-root .smg-table .smg-card-field {
        grid-column:1 / -1; display:grid; grid-template-columns:var(--smg-card-key-width) minmax(0,1fr);
        column-gap:8px; padding-block:2px; white-space:normal; line-height:20px; font-size:13px;
      }
      #smg-root .smg-table .smg-card-field::before { content:attr(data-label) ":"; text-align:right; overflow-wrap:anywhere; }
      #smg-root .smg-table .smg-card-start { border-top:2px solid #48505e; margin-top:12px; padding-top:12px; }
      #smg-root .smg-table .smg-card-end { border-bottom:2px solid #48505e; padding-bottom:12px; margin-bottom:12px; }
      #smg-root .smg-table .smg-cell-value { min-width:0; overflow-wrap:anywhere; }
      #smg-root .smg-table .smg-cell-value > .smg-note { display:inline; margin:0; font-size:12px; }
      #smg-root .smg-table .smg-cell-value > .smg-note::before { content:" · "; white-space:pre; }
      #smg-root .smg-table .smg-card-only { display:inline; }
      #smg-root .smg-table .smg-wide-only { display:none; }
      #smg-root .smg-table .smg-row-actions { grid-column:1 / -1; display:flex; gap:8px; white-space:normal; }
      #smg-root .smg-table .smg-row-actions button { flex:1 1 0; min-width:0; min-height:32px; margin:0 !important; white-space:normal; overflow-wrap:anywhere; }
      #smg-root .smg-table td[colspan] { grid-column:1 / -1; grid-row:auto; }
      #smg-root .smg-header .smg-title { flex-basis:100%; }
      #smg-root .smg-toolbar { padding-inline:0; min-width:0; }
      #smg-root .smg-modes { flex:1 0 100%; min-width:0; }
      #smg-root .smg-modes button { flex:1; min-width:0; padding-inline:6px; white-space:normal; }
      #smg-root .smg-all-actions { margin-left:0; width:100%; }
      #smg-root .smg-all-actions button { flex:1; min-width:0; white-space:normal; }
      #smg-root .smg-totals span { margin-left:0; }
      #smg-root .smg-active-manager label.smg-search { flex-direction:column; align-items:stretch; flex-basis:100%; }
      #smg-root .smg-active-manager .smg-search input { width:100%; flex:auto; }
      #smg-root .smg-active-sticky { max-height:none; overflow:visible; box-shadow:none; }
      #smg-root .smg-filter-grid { grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr)); padding-inline:0; }
      #smg-root .smg-sort { max-width:100%; }
      #smg-root .smg-active-manager .smg-header { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; }
      #smg-root .smg-load-actions { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
      #smg-root .smg-load-actions:has(#smg-active-cancel-load:not([hidden])) { grid-template-columns:repeat(2,minmax(0,1fr)); }
      #smg-root .smg-load-actions button { min-width:0; margin:0; white-space:normal; padding-inline:4px; }
      #smg-root .smg-active-query { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:12px 8px; }
      #smg-root .smg-active-query :is(.smg-modes,.smg-search) { grid-column:1 / -1; }
      #smg-root .smg-active-query .smg-sort { grid-column:1; }
      #smg-root .smg-active-query .smg-sort select { flex:1; width:0; }
      #smg-root #smg-filter-open { display:block; grid-column:2; min-height:34px; }
      #smg-root .smg-active-filter-host { display:none; }
      #smg-root .smg-active-selection { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; }
      #smg-root .smg-selection-summary { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
      #smg-root .smg-selection-summary .smg-select-label { flex:1 1 auto; }
      #smg-root .smg-selection-summary #smg-clear-selection { margin-left:auto; }
      #smg-root .smg-selected-actions, #smg-root .smg-active-selection .smg-all-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      #smg-root .smg-active-selection button { min-width:0; white-space:normal; }
    }

  `);

  // ── Utility ─────────────────────────────────────────────

  function escapeHtml(str) {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return str.replace(/[&<>"']/g, (c) => map[c]);
  }

  function formatDateParts(ts) {
    const d = new Date(ts * 1000);
    return {
      y: d.getFullYear(),
      m: String(d.getMonth() + 1).padStart(2, "0"),
      day: String(d.getDate()).padStart(2, "0"),
      h: String(d.getHours()).padStart(2, "0"),
      min: String(d.getMinutes()).padStart(2, "0"),
    };
  }

  function tsToDateKey(ts) {
    const { y, m, day } = formatDateParts(ts);
    return `${y}-${m}-${day}`;
  }

  function tsToDateTime(ts) {
    const { y, m, day, h, min } = formatDateParts(ts);
    return `${y}-${m}-${day} ${h}:${min}`;
  }

  // ── sessionid ────────────────────────────────────

  // 从任意文本中提取 sessionid（兼容转义引号 \"、大小写变体 sessionID/sessionId）；
  // Steam sessionid 为 8–48 位十六进制串
  function extractSessionIdFromText(text) {
    if (!text) return "";
    const patterns = [
      /g_sessionID\s*[:=]\s*\\?\s*["']([0-9a-fA-F]{8,48})\\?["']/,
      /\\?["']g_sessionID\\?["']\s*\\?\s*:\s*\\?["']([0-9a-fA-F]{8,48})\\?["']/,
      /\\?["']session[-_]?id\\?["']\s*\\?\s*:\s*\\?["']([0-9a-fA-F]{8,48})\\?["']/i,
      /name=["']sessionid["']\s+content=["']([0-9a-fA-F]{8,48})["']/i,
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) return m[1];
    }
    return "";
  }

  // 递归扫描对象树中的 sessionid 字段（含嵌套 JSON 字符串内的转义形式）
  function findSessionId(node, depth) {
    if (!node || depth > 8) return "";
    if (typeof node === "string") {
      return node.length > 20 ? extractSessionIdFromText(node) : "";
    }
    if (typeof node !== "object") return "";
    if (Array.isArray(node)) {
      for (const v of node) {
        const r = findSessionId(v, depth + 1);
        if (r) return r;
      }
      return "";
    }
    for (const [k, v] of Object.entries(node)) {
      if (/^session[-_]?id$/i.test(k) && typeof v === "string" && /^[0-9a-fA-F]{8,48}$/.test(v)) return v;
    }
    for (const v of Object.values(node)) {
      const r = findSessionId(v, depth + 1);
      if (r) return r;
    }
    return "";
  }

  function scanSSRForSessionId() {
    try {
      if (unsafeWindow.SSR) {
        const r = findSessionId(unsafeWindow.SSR, 0);
        if (r) return r;
      }
    } catch (e) {
      /* SSR 结构不可遍历 */
    }
    return "";
  }

  // 本地同步来源：旧版全局变量 → meta 标签 → cookie → SSR 深度扫描 → 页面源码正则
  let _sessionIdCache = "";
  function getSessionId() {
    if (_sessionIdCache) return _sessionIdCache;
    let sid = "";
    try {
      sid = unsafeWindow.g_sessionID || "";
    } catch (e) {
      /* 旧版全局变量可能不存在 */
    }
    if (!sid) {
      const meta = document.querySelector('meta[name="sessionid"]');
      if (meta && meta.content) sid = meta.content;
    }
    if (!sid) {
      const match = document.cookie.match(/(^|;\s*)sessionid=([^;]+)/);
      if (match) sid = decodeURIComponent(match[2]);
    }
    if (!sid) sid = scanSSRForSessionId();
    if (!sid) sid = extractSessionIdFromText(document.documentElement.innerHTML);
    if (sid) _sessionIdCache = sid;
    return sid;
  }

  // 本地全部落空时（新版 SSR 页面可能完全不含 sessionid）：拉取其他 Steam 页面提取
  async function fetchSessionIdFromRemote() {
    for (const url of ["https://steamcommunity.com/my/inventory", "https://steamcommunity.com/market/"]) {
      try {
        const resp = await fetch(url, { credentials: "include", redirect: "follow" });
        if (!resp.ok) continue;
        const sid = extractSessionIdFromText(await resp.text());
        if (sid) {
          console.log(`[SMG] sessionid resolved via remote fetch: ${url}`);
          return sid;
        }
      } catch (e) {
        console.warn(`[SMG] sessionid remote fetch failed: ${url}`, e);
      }
    }
    return "";
  }

  // 批量操作统一入口：同步本地链 → 异步远端兜底；成功结果缓存到会话结束
  async function resolveSessionId() {
    let sid = getSessionId();
    if (!sid) {
      sid = await fetchSessionIdFromRemote();
      if (sid) _sessionIdCache = sid;
    }
    if (sid) {
      console.log("[SMG] sessionid resolved");
    } else {
      console.warn("[SMG] sessionid not found via g_sessionID / meta / cookie / SSR scan / page source / remote fetch");
    }
    return sid;
  }

  // ── Currency ────────────────────────────────────

  // 货币在会话内恒定：main() 提取订单后一次性解析，后续格式化/解析/费用计算共用同一 meta
  let currencyMeta = null;

  function buildCurrencyMeta(code) {
    const spec = CURRENCY_META[code] || { decimals: 2, symbol: "$", prefix: true };
    return { code, decimals: spec.decimals, unit: Math.pow(10, spec.decimals), symbol: spec.symbol, prefix: spec.prefix };
  }

  // 价格字符串前缀 → 货币代码（最长前缀优先，如 MX$ 先于 $）
  function detectCodeBySymbol(priceStr) {
    if (!priceStr) return "";
    priceStr = String(priceStr).trim();
    const symbols = Object.keys(SYMBOL_TO_CODE).sort((a, b) => b.length - a.length);
    for (const sym of symbols) {
      if (sym !== "kr" && priceStr.startsWith(sym)) return SYMBOL_TO_CODE[sym];
    }
    // Unambiguous ISO codes and Steam-specific aliases can occur before or after the amount.
    for (const code of Object.keys(CURRENCY_META)) {
      if (new RegExp(`(?:^|[^A-Za-z])${code}(?=$|[^A-Za-z])`, "i").test(priceStr)) return code;
    }
    const aliases = { "CDN$":"CAD", "Mex$":"MXN", "CLP$":"CLP", "COL$":"COP", "S/.":"PEN", "AED":"AED", "SR":"SAR", "KD":"KWD", "QR":"QAR", "Rp":"IDR", "zł":"PLN", "Kč":"CZK", "Ft":"HUF", "lei":"RON", "лв":"BGN", "kn":"HRK" };
    for (const [symbol, code] of Object.entries(aliases)) {
      if (priceStr.startsWith(symbol) || priceStr.endsWith(symbol)) return code;
    }
    // Unique suffixes are safe; ambiguous symbols such as kr need an explicit currency ID.
    for (const [symbol, code] of Object.entries(SYMBOL_TO_CODE)) {
      if (!/[A-Za-z$¥￥]|^kr$/.test(symbol) && priceStr.endsWith(symbol)) return code;
    }
    // Steam can place hryvnia after the number, including bracketed seller amounts.
    if (/\d[\d\s.,]*₴/u.test(priceStr)) return "UAH";
    if (/\d[\d\s.,]*(?:₽|руб\.?)(?=$|[\s()（）])/iu.test(priceStr)) return "RUB";
    return "";
  }

  // 货币解析优先级：① 钱包信息（wallet_currency ID → GetCurrencyCode/本地映射）
  // → ② 订单价格符号推断（新版 SSR 页面常见无钱包信息）→ ③ USD 默认规则
  function resolveCurrency() {
    try {
      const wi = unsafeWindow.g_rgWalletInfo;
      if (wi && wi.wallet_currency != null) {
        let code = "";
        try {
          if (typeof unsafeWindow.GetCurrencyCode === "function") code = unsafeWindow.GetCurrencyCode(wi.wallet_currency) || "";
        } catch (e) {
          /* 使用本地映射表 */
        }
        code = CURRENCY_ID_TO_CODE[Number(wi.wallet_currency) >= 2000 ? Number(wi.wallet_currency) - 2000 : Number(wi.wallet_currency)] || code;
        if (code) {
          currencyMeta = buildCurrencyMeta(code);
          console.log(`[SMG] Currency resolved: ${code} (via wallet info)`);
          return currencyMeta;
        }
      }
    } catch (e) {
      /* 继续符号推断 */
    }

    const sample = allOrders && allOrders[0] ? allOrders[0].buyerPrice || allOrders[0].sellerPrice || "" : "";
    const code = detectCodeBySymbol(sample);
    if (code) {
      currencyMeta = buildCurrencyMeta(code);
      console.log(`[SMG] Currency resolved: ${code} (via symbol)`);
      return currencyMeta;
    }

    console.warn("[SMG] Currency detection failed; falling back to USD rules");
    currencyMeta = buildCurrencyMeta("USD");
    return currencyMeta;
  }

  function getCurrencyMeta() {
    if (!currencyMeta) resolveCurrency();
    return currencyMeta;
  }

  // 最低货币单位整数 → 展示字符串（前缀货币符号后补空格，与 SSR 的 "¥ 0.95" 格式一致）
  function formatMoney(cents, meta) {
    const m = meta || getCurrencyMeta();
    const amount = (cents / m.unit).toFixed(m.decimals);
    return m.prefix ? `${m.symbol} ${amount}` : `${amount} ${m.symbol}`;
  }

  // 用户输入金额 → 最低货币单位整数；兼容千分位逗号与欧式小数逗号，非法/≤0 返回 0
  function parseAmount(str, meta) {
    const m = meta || getCurrencyMeta();
    let s = String(str).replace(/\s/g, "");
    if (m.symbol) s = s.split(m.symbol).join("");
    if (s.includes(",") && s.includes(".")) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (/\d,\d{3}(?:\D|$)/.test(s)) {
      s = s.replace(/,/g, ""); // 仅逗号且其后恰为 3 位数字：千分位
    } else {
      s = s.replace(",", "."); // 其余情况：欧式小数逗号
    }
    const num = parseFloat(s.replace(/[^\d.]/g, ""));
    return !isNaN(num) && num > 0 ? Math.round(num * m.unit) : 0;
  }

  // ── Loading Overlay ─────────────────────────────────────

  function showLoading() {
    if (document.getElementById("smg-loading")) return;
    const el = document.createElement("div");
    el.id = "smg-loading";
    el.innerHTML = html`<div class="smg-spinner"></div><div class="smg-loading-text">${escapeHtml(t("loadingSellListings"))}</div>`;
    document.body.appendChild(el);
  }

  function hideLoading() {
    const el = document.getElementById("smg-loading");
    if (!el) return;
    el.classList.add("smg-fade-out");
    setTimeout(() => el.remove(), 300);
  }

  // ── Confirm Dialog ──────────────────────────────────────

  function configureDialog(overlay, title, cancel) {
    const box = overlay.querySelector(".smg-confirm-box");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", title);
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
      if (e.key !== "Tab") return;
      const controls = [...box.querySelectorAll("button, input")].filter((el) => !el.disabled);
      const first = controls[0],
        last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    });
  }

  function showConfirmDialog(message, opts) {
    const { title = t("confirmRemoval"), okText = t("confirmRemoval"), action = "delist" } = opts || {};
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "smg-confirm-overlay";
      overlay.innerHTML = html`
        <div class="smg-confirm-box">
          <div class="smg-confirm-title">${escapeHtml(title)}</div>
          <div class="smg-confirm-body"><div data-confirm-message>${message}</div><div data-confirm-quantities></div></div>
          <div class="smg-confirm-actions">
            <button class="smg-confirm-btn smg-confirm-cancel" id="smg-confirm-cancel">${escapeHtml(t("cancel"))}</button>
            <button class="smg-confirm-btn ${escapeHtml(action === "relist" ? "smg-confirm-blue" : "smg-confirm-ok")}" id="smg-confirm-ok">${escapeHtml(okText)}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);

      const cleanup = (result) => {
        overlay.remove();
        resolve(result);
      };
      configureDialog(overlay, title, () => cleanup(false));
      overlay.querySelector("#smg-confirm-cancel").focus();
      overlay.querySelector("#smg-confirm-cancel").addEventListener("click", () => cleanup(false));
      const groups = opts?.quantityGroups;
      let chosen = groups?.flatMap(row => row.items);
      const ok = overlay.querySelector("#smg-confirm-ok");
      if (groups?.some(row => row.items.length > 1) && opts.readOnlyQuantities) {
        // 重新上架：数量已在价格弹框中分配，确认弹框只做只读核对
        overlay.querySelector(".smg-confirm-box").classList.add("smg-quantity-dialog");
        const host = overlay.querySelector("[data-confirm-quantities]");
        host.innerHTML = html`<div class="smg-qty-sec">${escapeHtml(t("executeQuantity"))}${groups.filter(row => row.items.length > 1).map(row => {
          const label = groupDateLabel(row);
          return html`<div class="smg-qty-readonly"><span>${escapeHtml(label)}<small>${escapeHtml(t("quantityAvailable", [row.items.length]))}</small></span><strong>${row.items.length} ${escapeHtml(t("items1"))}</strong></div>`;
        }).join("")}</div>`;
      } else if (groups?.some(row => row.items.length > 1)) {
        overlay.querySelector(".smg-confirm-box").classList.add("smg-reprice-dialog", "smg-quantity-dialog");
        const host = overlay.querySelector("[data-confirm-quantities]");
        host.innerHTML = html`<p>${escapeHtml(t("quantityHint"))}</p>${groups.map((row, index) => {
          const label = groupDateLabel(row);
          return html`<div class="smg-qty-row"><span>${escapeHtml(label)}<small>${escapeHtml(t("quantityAvailable", [row.items.length]))}</small></span><div class="smg-qty-stepper"><button type="button" data-qty-step="-1" data-qty-index="${index}" aria-label="${escapeHtml(t("decreaseQuantity", [label]))}">−</button><input class="smg-price-input" type="number" inputmode="numeric" min="0" max="${row.items.length}" step="1" value="${row.items.length}" data-confirm-quantity="${index}" aria-label="${escapeHtml(t("quantityForGroup", [label]))}"><button type="button" data-qty-step="1" data-qty-index="${index}" aria-label="${escapeHtml(t("increaseQuantity", [label]))}">＋</button></div></div>`;
        }).join("")}<p data-quantity-error class="smg-active-error" role="status"></p>`;
        const update = () => {
          const fields = [...host.querySelectorAll("[data-confirm-quantity]")];
          const valid = fields.every(input => input.value.trim() !== "" && input.checkValidity() && Number.isSafeInteger(Number(input.value)));
          chosen = valid ? groups.flatMap((row, index) => row.items.slice().sort((a, b) => b.rtListed - a.rtListed).slice(0, Number(fields[index].value))) : [];
          ok.disabled = !valid || !chosen.length;
          host.querySelector("[data-quantity-error]").textContent = ok.disabled ? t("quantityInvalid") : "";
          if (!ok.disabled) overlay.querySelector("[data-confirm-message]").innerHTML = opts.renderMessage(chosen);
        };
        host.addEventListener("input", update);
        host.addEventListener("click", (e) => {
          const button = e.target.closest("[data-qty-step]");
          if (!button) return;
          const input = host.querySelector(`[data-confirm-quantity="${button.dataset.qtyIndex}"]`);
          if (!input) return;
          const next = Math.max(0, Math.min(Number(input.max), (Number(input.value) || 0) + Number(button.dataset.qtyStep)));
          input.value = String(next);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        });
        update();
      }
      ok.addEventListener("click", () => {
        if (ok.disabled) return;
        if (chosen) opts.onQuantityConfirmed(chosen);
        cleanup(true);
      });
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cleanup(false);
      });
    });
  }

  // ── Data Extraction ──────────────────────────────────────

  function extractOrders() {
    console.log("[SMG] Extracting orders from SSR data...");
    const ssr = unsafeWindow.SSR?.loaderData;
    if (!Array.isArray(ssr)) {
      console.warn("[SMG] SSR data not available");
      return null;
    }

    for (const entry of ssr) {
      try {
        const data = typeof entry === "string" ? JSON.parse(entry) : entry;
        const orders = data?.myOrders?.rgSellOrders;
        if (Array.isArray(orders) && orders.length > 0) {
          console.log(`[SMG] Found ${orders.length} sell orders`);
          return orders.map((o) => ({
            listingid: o.listingid,
            assetid: o.assetid,
            appid: o.appid,
            classid: o.classid,
            rtListed: o.rtListed,
            dateKey: tsToDateKey(o.rtListed),
            dateTime: tsToDateTime(o.rtListed),
            buyerPrice: (o.strBuyerPrice || "").trim(),
            sellerPrice: (o.strSellerPrice || "").trim(),
          }));
        }
      } catch (e) {
        /* skip */
      }
    }

    console.warn("[SMG] No sell orders found in SSR data");
    return null;
  }

  // ── Grouping ────────────────────────────────────────────

  function groupOrders(orders) {
    const dateMap = new Map();

    for (const o of orders) {
      if (!dateMap.has(o.dateKey)) {
        dateMap.set(o.dateKey, { dateKey: o.dateKey, prices: new Map(), items: [] });
      }
      const dg = dateMap.get(o.dateKey);
      if (!dg.prices.has(o.buyerPrice)) {
        dg.prices.set(o.buyerPrice, []);
      }
      dg.prices.get(o.buyerPrice).push(o);
      dg.items.push(o);
    }

    for (const g of dateMap.values()) {
      for (const items of g.prices.values()) {
        items.sort((a, b) => b.rtListed - a.rtListed);
      }
    }

    return [...dateMap.values()]
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .map((g) => ({
        dateKey: g.dateKey,
        prices: g.prices,
        sortedPrices: [...g.prices.keys()].sort((a, b) => parseFloat(a.replace(/[^0-9.]/g, "")) - parseFloat(b.replace(/[^0-9.]/g, ""))),
        totalCount: g.items.length,
      }));
  }

  // ── Rendering ───────────────────────────────────────────

  // 计算所有订单的卖方到手总额（最低货币单位整数）
  function computeTotalReceived(orders, fallbackAppId) {
    let totalCents = 0;
    for (const o of orders) {
      if (o.sellerPrice) {
        totalCents += parseAmount(o.sellerPrice);
      } else {
        // 重新上架后 sellerPrice 为空，从 buyerPrice 反推
        const buyerCents = parseAmount(o.buyerPrice);
        if (buyerCents > 0) {
          totalCents += calcReceivedFromTotal(buyerCents, o.appid || fallbackAppId);
        }
      }
    }
    return totalCents;
  }

  // 选择始终对应具体 listingid；聚合模式只改变视图，不改变操作范围。
  function buildViewRows(orders, mode) {
    if (mode === "original") return orders.map((item) => ({ items: [item] }));
    const rows = new Map();
    for (const item of orders) {
      const key = JSON.stringify(mode === "date" ? [item.dateKey, item.buyerPrice] : [item.buyerPrice]);
      if (!rows.has(key)) rows.set(key, { items: [] });
      rows.get(key).items.push(item);
    }
    return [...rows.values()].sort((a, b) => {
      const x = a.items[0],
        y = b.items[0];
      return (mode === "date" ? y.dateKey.localeCompare(x.dateKey) : 0) || parseAmount(x.buyerPrice) - parseAmount(y.buyerPrice) || x.buyerPrice.localeCompare(y.buyerPrice);
    });
  }

  // 分组日期标签
  function groupDateLabel(row) {
    const dates = [...new Set(row.items.map(item => item.dateKey))].sort();
    return `${dates[0]}${dates.length > 1 ? ` ～ ${dates[dates.length - 1]}` : ""}`;
  }

  // 每组单价标签：挂单价 + 到手价（与列表页 renderSummary 同口径）
  // 组内 buyerPrice 相同（分组依据）；到手价缺失时从挂单价反推，组内不一致则标注
  function groupPriceLabel(row) {
    const item = row.items[0];
    const sellerValues = new Set(row.items.map((o) => o.sellerPrice || formatMoney(calcReceivedFromTotal(parseAmount(o.buyerPrice), o.appid))));
    const seller = sellerValues.size === 1 ? [...sellerValues][0] : t("netPricesVary");
    return `${item.buyerPrice} · ${t("net")} ${seller}`;
  }

  function getSelectedOrders() {
    return allOrders.filter((item) => selectedIds.has(String(item.listingid)));
  }

  function setItemsSelected(items, checked) {
    for (const item of items) {
      if (checked) selectedIds.add(String(item.listingid));
      else selectedIds.delete(String(item.listingid));
    }
  }

  function renderSummary(unusedGrouped, orders) {
    viewRows = buildViewRows(orders, viewMode);
    const rows = viewRows
      .map((row, index) => {
        const item = row.items[0];
        const dates = [...new Set(row.items.map((o) => o.dateKey))].sort();
        const date = dates.length > 1 ? `${dates[0]} ～ ${dates[dates.length - 1]}` : dates[0];
        const received = computeTotalReceived(row.items, item.appid);
        const sellerValues = new Set(row.items.map((o) => o.sellerPrice || formatMoney(calcReceivedFromTotal(parseAmount(o.buyerPrice), o.appid))));
        const seller = sellerValues.size === 1 ? [...sellerValues][0] : t("netPricesVary");
        return html`<tr>
        <td><input type="checkbox" data-smg-row="${index}" aria-label="${escapeHtml(t("select"))} ${escapeHtml(date)} ${escapeHtml(item.buyerPrice)}${escapeHtml(t("at"))} ${row.items.length} ${escapeHtml(t("items"))}"></td>
        <td><div class="smg-item">${itemPresentation.image ? `<img src="${escapeHtml(itemPresentation.image)}" alt="" width="48" height="48">` : ""}<div><strong>${escapeHtml(itemPresentation.name)}</strong><span>${escapeHtml(itemPresentation.game)}</span></div></div></td>
        <td class="smg-date smg-card-field smg-card-start" data-label="${escapeHtml(t("listedOn"))}"><span class="smg-cell-value">${escapeHtml(date)}</span></td>
        <td class="smg-money smg-card-field" data-label="${escapeHtml(t("price"))}"><span class="smg-cell-value">${escapeHtml(item.buyerPrice)}<span class="smg-note"><span class="smg-wide-only">(</span><span class="smg-card-only">${escapeHtml(t("net"))} </span>${escapeHtml(seller)}<span class="smg-wide-only">)</span></span></span></td>
        <td class="smg-money smg-card-field smg-card-end" data-label="${escapeHtml(t("quantity"))}"><span class="smg-cell-value">${row.items.length}<span class="smg-note">${escapeHtml(t("netTotal"))} ${escapeHtml(formatMoney(received))}</span></span></td>
        <td class="smg-row-actions"><button type="button" data-smg-action="delist" data-smg-index="${index}">${escapeHtml(t("remove"))}</button><button type="button" data-smg-action="relist" data-smg-index="${index}">${escapeHtml(t("relist"))}</button></td>
      </tr>`;
      })
      .join("");
    return html`<div id="smg-panel">
      <div class="smg-header"><h2 class="smg-title">${escapeHtml(t("sellMyListings"))}</h2><span>${escapeHtml(t("total"))} ${orders.length} ${escapeHtml(t("items1"))}</span><button type="button" class="smg-toggle-btn" id="smg-toggle" aria-expanded="${!panelCollapsed}">${escapeHtml(panelCollapsed ? t("expand") : t("collapse"))}</button></div>
      <div class="smg-content" ${escapeHtml(panelCollapsed ? "hidden" : "")}>
        <div class="smg-toolbar"><div class="smg-modes" role="group" aria-label="${escapeHtml(t("listingDisplayMode"))}">${[
          ["price", t("byPrice")],
          ["date", t("byDate")],
          ["original", t("original")],
        ]
          .map(([mode, label]) => `<button type="button" data-smg-mode="${mode}" aria-pressed="${viewMode === mode}">${escapeHtml(label)}</button>`)
          .join(
            "",
          )}</div><label class="smg-select-label"><input type="checkbox" id="smg-select-all">${escapeHtml(t("selectAll"))} ${orders.length} ${escapeHtml(t("items1"))}</label><span id="smg-selection-count" role="status" aria-live="polite"></span><button type="button" id="smg-selected-delist">${escapeHtml(t("removeSelected"))}</button><button type="button" id="smg-selected-relist">${escapeHtml(t("relistSelected"))}</button><button type="button" id="smg-clear-selection">${escapeHtml(t("clearSelection"))}</button><div class="smg-all-actions"><button type="button" id="smg-delist-all-btn">${escapeHtml(t("removeAll"))}</button><button type="button" id="smg-relist-all-btn">${escapeHtml(t("relistAll"))}</button></div></div>
        ${renderProgressSection()}
        <div class="smg-totals">${escapeHtml(t("sellerNetTotal"))}<strong>${escapeHtml(formatMoney(computeTotalReceived(orders)))}</strong><span>${escapeHtml(t("sellerNetPricePerItemIsShownInParentheses"))}</span></div>
        <div class="smg-table-wrap" ${escapeHtml(viewMode === "original" ? "hidden" : "")}><table class="smg-table" lang="${uiLocale}" style="--smg-card-key-width:${escapeHtml(LANGUAGE.cardKeyWidth)}"><thead><tr><th scope="col">${escapeHtml(t("select"))}</th><th scope="col">${escapeHtml(t("name"))}</th><th scope="col">${escapeHtml(t("listedOn"))}</th><th scope="col">${escapeHtml(t("price"))}</th><th scope="col">${escapeHtml(t("quantity"))}</th><th scope="col">${escapeHtml(t("actions"))}</th></tr></thead><tbody>${rows || html`<tr><td colspan="6">${escapeHtml(t("noSellListings"))}</td></tr>`}</tbody></table></div>
      </div>
    </div>`;
  }

  function renderProgressSection() {
    return `<div id="smg-delist-status" class="smg-delist-status" role="status" aria-live="polite">${escapeHtml(batchProgress)}</div><div id="smg-progress-wrap" class="smg-progress-wrap ${escapeHtml(batchProgress ? "smg-visible" : "")}"><div id="smg-progress-bar" class="smg-progress-bar" style="width:${batchPercent}%"></div></div>`;
  }

  function refreshPanel() {
    if (isActiveListingsPage()) {
      renderActivePanel();
      return;
    }
    const liveIds = new Set(allOrders.map((o) => String(o.listingid)));
    for (const id of selectedIds) if (!liveIds.has(id)) selectedIds.delete(id);
    const wrapper = document.getElementById("smg-root");
    if (!wrapper) return;
    wrapper.innerHTML = renderSummary(grouped, allOrders);
    bindPanelEvents();
    syncNativeList();
  }

  function updateSelectionUI() {
    if (isActiveListingsPage()) {
      updateActiveSelection();
      return;
    }
    const count = getSelectedOrders().length;
    const summary = document.getElementById("smg-selection-count");
    if (summary) summary.textContent = t("itemsSelected", [count]);
    function sync(box, items) {
      const n = items.filter((o) => selectedIds.has(String(o.listingid))).length;
      box.checked = items.length > 0 && n === items.length;
      box.indeterminate = n > 0 && n < items.length;
      box.disabled = batchBusy || items.length === 0;
    }
    const all = document.getElementById("smg-select-all");
    if (all) sync(all, allOrders);
    document.querySelectorAll("[data-smg-row]").forEach((box) => sync(box, viewRows[Number(box.dataset.smgRow)].items));
    for (const [row, item] of nativeBindings) {
      if (!row.isConnected) {
        nativeBindings.delete(row);
        continue;
      }
      const box = row.querySelector(".smg-native-select");
      if (box) sync(box, [item]);
    }
    for (const id of ["smg-selected-delist", "smg-selected-relist", "smg-clear-selection"]) {
      const button = document.getElementById(id);
      if (button) button.disabled = batchBusy || count === 0;
    }
  }

  function bindPanelEvents() {
    const root = document.getElementById("smg-root");
    root.querySelector("#smg-toggle").addEventListener("click", () => {
      panelCollapsed = !panelCollapsed;
      refreshPanel();
    });
    root.querySelectorAll("[data-smg-mode]").forEach((button) =>
      button.addEventListener("click", () => {
        viewMode = button.dataset.smgMode;
        GM_setValue("viewMode", viewMode);
        refreshPanel();
        document.querySelector(`[data-smg-mode="${viewMode}"]`)?.focus();
      }),
    );
    root.querySelector("#smg-select-all").addEventListener("change", (e) => {
      setItemsSelected(allOrders, e.target.checked);
      updateSelectionUI();
    });
    root.querySelectorAll("[data-smg-row]").forEach((box) =>
      box.addEventListener("change", () => {
        setItemsSelected(viewRows[Number(box.dataset.smgRow)].items, box.checked);
        updateSelectionUI();
      }),
    );
    root.querySelector("#smg-clear-selection").addEventListener("click", () => {
      selectedIds.clear();
      updateSelectionUI();
    });
    for (const [id, action, scope] of [
      ["smg-delist-all-btn", "delist", "all"],
      ["smg-relist-all-btn", "relist", "all"],
      ["smg-selected-delist", "delist", "selected"],
      ["smg-selected-relist", "relist", "selected"],
    ])
      root.querySelector(`#${id}`).addEventListener("click", () => runBatch(action, scope));
    root
      .querySelectorAll("[data-smg-action]")
      .forEach((button) => button.addEventListener("click", () => runBatch(button.dataset.smgAction, "row", viewRows[Number(button.dataset.smgIndex)].items)));
    setAllBatchButtonsDisabled(batchBusy);
    updateSelectionUI();
  }

  // 保留原版真实节点；只在原行名称前加复选框，修改入口复用同一批量流程。
  function syncNativeList() {
    if (!nativeGrid?.isConnected) return;
    const region = findDetailSellRegion(nativeGrid);
    if (!region || region.grid !== nativeGrid) return;
    const rows = region.rows;
    const hide = viewMode !== "original" || panelCollapsed;
    if (region.exclusive) {
      nativeGrid.classList.add("smg-native-grid");
      nativeGrid.hidden = hide;
    } else {
      for (const node of region.nodes) {
        node.classList.add("smg-native-sell-part");
        node.hidden = hide || node.contains(region.heading);
      }
    }
    const assigned = new Set([...nativeBindings].filter(([row]) => row.isConnected).map(([, item]) => item));
    for (const row of rows) {
      let item = nativeBindings.get(row);
      if (!item) {
        const dateText = row.children[1]?.textContent.trim().replace(/\//g, "-");
        const price = row.children[2]?.firstElementChild?.textContent.trim();
        item = nativeSnapshots.find((s) => !assigned.has(s.item) && s.dateKey === dateText && s.buyerPrice === price)?.item;
        if (!item) continue;
        nativeBindings.set(row, item);
        assigned.add(item);
      }
      const active = allOrders.includes(item);
      row.classList.add("smg-native-sell-row");
      row.hidden = !active || (!region.exclusive && hide);
      if (!active) continue;
      const nameCell = row.children[0];
      if (!row.querySelector(".smg-native-select")) {
        const box = document.createElement("input");
        box.type = "checkbox";
        box.className = "smg-native-select";
        box.setAttribute("aria-label", t("select1", [itemPresentation.name, item.dateKey, item.buyerPrice]));
        box.addEventListener("change", () => {
          setItemsSelected([item], box.checked);
          updateSelectionUI();
        });
        nameCell.prepend(box);
      }
      // 用当前 item 引用处理修改，重新上架后不会调用原版闭包中的旧 listingid。
      const modify = row.children[3]?.querySelector("button");
      if (modify && !modify.dataset.smgBound) {
        modify.dataset.smgBound = "true";
        modify.addEventListener(
          "click",
          (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            showNativeActions(item);
          },
          true,
        );
      }
      if (item.locallyUpdated) {
        const date = item.dateKey.replace(/-/g, "/");
        if (row.children[1].textContent !== date) row.children[1].textContent = date;
        const priceCell = row.children[2];
        if (priceCell.firstElementChild.textContent !== item.buyerPrice) priceCell.firstElementChild.textContent = item.buyerPrice;
        const seller = `(${item.sellerPrice || formatMoney(calcReceivedFromTotal(parseAmount(item.buyerPrice), item.appid))})`;
        if (priceCell.children[1] && priceCell.children[1].textContent !== seller) priceCell.children[1].textContent = seller;
      }
    }
    updateSelectionUI();
  }

  function showNativeActions(item) {
    if (batchBusy || !allOrders.includes(item)) return;
    if (document.querySelector(".smg-native-actions")) return;
    const overlay = document.createElement("div");
    overlay.className = "smg-confirm-overlay smg-native-actions";
    overlay.innerHTML = html`<div class="smg-confirm-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(t("modifyListing"))}"><div class="smg-confirm-title">${escapeHtml(t("modifyListing"))}</div><div class="smg-confirm-body">${escapeHtml(itemPresentation.name)}<br>${escapeHtml(item.buyerPrice)}</div><div class="smg-confirm-actions"><button type="button" data-action="cancel" class="smg-confirm-btn">${escapeHtml(t("cancel"))}</button><button type="button" data-action="delist" class="smg-confirm-btn">${escapeHtml(t("remove"))}</button><button type="button" data-action="relist" class="smg-confirm-btn">${escapeHtml(t("relist"))}</button></div></div>`;
    overlay.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (!action && e.target !== overlay) return;
      overlay.remove();
      if (action && action !== "cancel") runBatch(action, "row", [item]);
    });
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Escape") overlay.remove();
    });
    document.body.appendChild(overlay);
    overlay.querySelector("button").focus();
  }

  // 状态提示统一入口：autoHide=true 时显示为底部浮动 Toast（非进度类提示）；
  // 进度类消息传 false 保持常显于面板内状态区域
  function showStatus(el, text, cls, autoHide) {
    if (autoHide) {
      showToast(text, cls);
      return;
    }
    // 进度类：写入面板内状态元素；若元素已脱离 DOM（refreshPanel 后），降级为 Toast
    if (el && el.isConnected) {
      el.textContent = text;
      el.className = "smg-delist-status" + (cls ? " " + cls : "");
    } else {
      showToast(text, cls);
    }
  }

  // 底部居中浮动 Toast 提示（5 秒后自动消失）
  function showToast(message, cls) {
    let container = document.getElementById("smg-toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "smg-toast-container";
      container.className = "smg-toast-container";
      document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    toast.className = "smg-toast" + (cls ? " " + cls : "");
    toast.setAttribute("role", "status");
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("smg-toast-show"));
    setTimeout(() => {
      toast.classList.add("smg-toast-hide");
      setTimeout(() => toast.remove(), 300);
    }, 5000);
  }

  function setAllBatchButtonsDisabled(disabled) {
    document.querySelectorAll("#smg-root button, #smg-root select, #smg-root input, .smg-native-sell-row button, .smg-native-select").forEach((el) => {
      el.disabled = disabled;
    });
  }

  function updateProgress(text, percent) {
    batchProgress = text;
    batchPercent = percent;
    showStatus(document.getElementById("smg-delist-status"), text);
    const wrap = document.getElementById("smg-progress-wrap");
    const bar = document.getElementById("smg-progress-bar");
    wrap?.classList.add("smg-visible");
    if (bar) bar.style.width = `${percent}%`;
  }

  function selectBatchOrders(scope, rowItems) {
    let items;
    if (scope === "all") items = allOrders.slice();
    else if (scope === "selected") items = getSelectedOrders();
    else if (scope === "row") items = (rowItems || []).filter((item) => allOrders.includes(item));
    else throw new Error(t("invalidOperationScope"));
    if (!items.length) throw new Error(scope === "selected" ? t("selectItemsFirst") : t("noItemsAvailable"));
    return items.sort((a, b) => b.rtListed - a.rtListed);
  }

  async function runBatch(action, scope, rowItems) {
    if (isActiveListingsPage()) return runActiveBatch(action, scope === "all" ? "filtered" : scope, rowItems);
    if (batchBusy) {
      showToast(t("aBatchIsAlreadyRunningPleaseWait"), "smg-error");
      return;
    }
    // 从选择快照到确认、交易完成全程加锁，阻止异步弹窗期间重复提交。
    batchBusy = true;
    setAllBatchButtonsDisabled(true);
    try {
      let items = selectBatchOrders(scope, rowItems);
      const originPath = location.pathname;
      const description = scope === "all" ? t("all") : scope === "selected" ? t("selected") : t("specified");
      let priceResult;
      if (action === "relist") {
        priceResult = await showPriceDialog(items[0].buyerPrice, items.length, items[0].appid, html`${escapeHtml(t("relist1"))}${escapeHtml(description)} <strong>${items.length}</strong> ${escapeHtml(t("itemsAtTheSameNewPrice"))}`, buildViewRows(items, viewMode));
        if (!priceResult) {
          showToast(t("cancelled"));
          return;
        }
        // 数量在价格弹框内已按最新优先切片，最终执行集就此确定
        items = priceResult.chosen ? priceResult.chosen.sort((a, b) => b.rtListed - a.rtListed) : items;
      }
      const label = action === "relist" ? t("relist") : t("remove");
      const confirmationMessage = chosen => {
        const priceMessage = priceResult
          ? html`<br>${escapeHtml(t("totalYouReceive"))} <strong>${escapeHtml(formatMoney(priceResult.receivedCents * chosen.length))}</strong>。` : "";
        return html`${escapeHtml(t("youAreAboutTo"))}${escapeHtml(label)}${escapeHtml(chosen.length === items.length ? description : t("specified"))} <strong>${chosen.length}</strong> ${escapeHtml(t("itemsContinue"))}${priceMessage}`;
      };
      const confirmed = await showConfirmDialog(confirmationMessage(items), {
        title: t("confirm", [label]), okText: t("confirm", [label]), action,
        quantityGroups: buildViewRows(items, viewMode), renderMessage: confirmationMessage,
        readOnlyQuantities: action === "relist",
        onQuantityConfirmed: chosen => { items = chosen.sort((a, b) => b.rtListed - a.rtListed); },
      });
      if (!confirmed) {
        showToast(t("cancelled"));
        return;
      }
      if (location.pathname !== originPath) throw new Error(t("pageChangedUnstartedOperationsWereCancelled"));
      const sessionid = action === "relist" ? await resolveSessionId() : "";
      if (action === "relist" && !sessionid) throw new Error(t("couldNotObtainASessionId"));
      if (action === "delist") await executeDelist(items);
      else {
        const { appId, contextId } = getAppContext(items[0].appid);
        if (!appId) throw new Error(t("couldNotDetermineTheAppIdRefreshAndRetry"));
        await executeRelist(items, sessionid, appId, contextId || KNOWN_APP_CONTEXT[String(appId)] || DEFAULT_CONTEXT_ID, priceResult.receivedCents, priceResult.buyerCents);
      }
    } catch (e) {
      console.warn("[SMG] Batch operation failed:", e);
      showToast(e.message || t("operationFailedRefreshToVerifyYourListings"), "smg-error");
    } finally {
      batchBusy = false;
      activeState.ensureRoute?.();
      batchProgress = "";
      batchPercent = 0;
      grouped = groupOrders(allOrders);
      refreshPanel();
      setAllBatchButtonsDisabled(false);
      updateSelectionUI();
    }
  }

  async function requestMarketJson(url, options, stage, timeoutMs = 15000) {
    const controller = new AbortController();
    let timer;
    try {
      return await Promise.race([
        (async () => {
          const response = await fetch(url, { ...options, signal: controller.signal });
          const data = await response.json();
          return { response, data };
        })(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(t("timedOutSecondsCheckYourSteamStatus", [stage, Math.ceil(timeoutMs / 1000)])));
            controller.abort();
          }, timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function removeListing(item) {
    const { response, data } = await requestMarketJson("https://steamcommunity.com/market/actions", {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: { "Content-Type": "application/json; charset=utf-8", "x-valve-request-type": "mutationAction" },
      body: JSON.stringify({ m: "CancelSellListing", mp: [String(item.listingid)] }),
    }, t("listingRemoval"));
    if (!response.ok) throw new Error(t("removalFailedHttp", [response.status]));
    // Current Steam returns { data: EResult }. Only the explicit numeric success
    // commits removal; never fall back or retry an ambiguous mutation.
    if (data?.data !== 1) throw new Error(data?.message || `${t("steamRejectedTheRemoval")}${Number.isInteger(data?.data) ? ` (EResult ${data.data})` : ""}`);
  }

  async function executeDelist(items) {
    let success = 0,
      failed = 0;
    for (let i = 0; i < items.length; i++) {
      updateProgress(t("removing", [i + 1, items.length]), (i / items.length) * 100);
      try {
        await removeListing(items[i]);
        allOrders = allOrders.filter((item) => item !== items[i]);
        selectedIds.delete(String(items[i].listingid));
        success++;
      } catch (e) {
        failed++;
        console.warn(`[SMG] Failed to delist ${items[i].listingid}:`, e);
      }
      if (i < items.length - 1) await sleep(800);
    }
    const unit = isActiveListingsPage() ? t("listings") : t("items1");
    showToast(t("removalCompleteSucceeded", [success, unit, failed ? t("failed", [failed, unit]) : ""]), failed ? "smg-error" : "smg-ok");
  }

  // ── Relist ─────────────────────────────────────────

  // 钱包费率信息（仅缓存从 g_rgWalletInfo 成功读取的结果，回退值不缓存）
  let _walletInfoCache = null;
  function getWalletInfo() {
    if (_walletInfoCache) return _walletInfoCache;
    try {
      const wi = unsafeWindow.g_rgWalletInfo;
      if (wi && wi.wallet_currency != null) {
        // 货币代码/小数位统一走 resolveCurrency，与格式化/解析入口保持一致
        const m = getCurrencyMeta();
        _walletInfoCache = {
          feePercent: parseFloat(wi.wallet_fee_percent) || 0.05,
          feeBase: parseInt(wi.wallet_fee_base, 10) || 0,
          feeMinimum: parseInt(wi.wallet_fee_minimum, 10) || 1,
          pubPercentDefault: parseFloat(wi.wallet_publisher_fee_percent_default) || 0.1,
          currency: wi.wallet_currency,
          currencyCode: m.code,
          useRound: CURRENCY_CODES_TO_ROUND.includes(m.code),
          decimals: m.decimals,
          unit: m.unit,
        };
        return _walletInfoCache;
      }
    } catch (e) {
      /* 回退默认费率 */
    }
    // 默认值不缓存，下次调用重试 g_rgWalletInfo；
    // 无钱包信息时（新版 SSR 页面常见）货币由 resolveCurrency 统一解析（订单价格符号推断 → USD 默认）
    const m = getCurrencyMeta();
    return {
      feePercent: 0.05,
      feeBase: 0,
      feeMinimum: 1,
      pubPercentDefault: 0.1,
      currency: Number(Object.keys(CURRENCY_ID_TO_CODE).find(id => CURRENCY_ID_TO_CODE[id] === m.code)) || 1,
      currencyCode: m.code,
      useRound: CURRENCY_CODES_TO_ROUND.includes(m.code),
      decimals: m.decimals,
      unit: m.unit,
    };
  }

  function getFeeRates(appId) {
    const wi = getWalletInfo();
    let pubRate = wi.pubPercentDefault;
    try {
      // app 级发行商费率优先（官方 economy_v2.js 同样优先读 market_pubfee_rate）
      const appCtx = unsafeWindow.g_rgAppContextData && unsafeWindow.g_rgAppContextData[appId];
      if (appCtx && appCtx.market_pubfee_rate != null && !isNaN(parseFloat(appCtx.market_pubfee_rate))) {
        pubRate = parseFloat(appCtx.market_pubfee_rate);
      }
    } catch (e) {
      /* 保持钱包默认费率 */
    }
    return {
      pubRate,
      steamRate: wi.feePercent,
      feeBase: wi.feeBase,
      feeMinimum: wi.feeMinimum,
      currencyCode: wi.currencyCode,
      useRound: wi.useRound,
      decimals: wi.decimals,
      unit: wi.unit,
    };
  }

  // 卖方到手价 -> 买方支付（百分比 → 加 base → 取整 → 与最低费取 max；
  // 2025年12月起最低费为 $0.01 等值，国区 ¥0.07，见 MIN_FEE_BY_CURRENCY）
  function calcBuyerTotal(receivedCents, appId, publisherRate) {
    const rates = getFeeRates(appId);
    const { steamRate, feeBase, feeMinimum, currencyCode, useRound } = rates;
    const pubRate = Number.isFinite(publisherRate) ? publisherRate : rates.pubRate;
    const effMin = Math.max(feeMinimum, MIN_FEE_BY_CURRENCY[currencyCode] || 0);
    const roundFee = useRound ? Math.round : Math.floor;
    const steamFee = Math.max(parseInt(roundFee(receivedCents * steamRate + feeBase), 10), effMin);
    const publisherFee = pubRate > 0 ? Math.max(parseInt(roundFee(receivedCents * pubRate), 10), effMin) : 0;
    return { total: receivedCents + steamFee + publisherFee, fee: steamFee + publisherFee, steamFee, publisherFee };
  }

  // 买方支付 -> 卖方到手价（迭代逼近，与参考实现 calcReceivedAmount 一致）
  function calcReceivedFromTotal(buyerCents, appId, publisherRate) {
    let estimated = buyerCents;
    let lastAmount = 0;
    for (let i = 0; i < 10; i++) {
      const { total, fee } = calcBuyerTotal(estimated, appId, publisherRate);
      if (total === buyerCents || total === lastAmount) return estimated;
      lastAmount = total;
      estimated = buyerCents - fee;
      if (estimated <= 0) return 0;
    }
    return estimated;
  }

  function showPriceDialog(oldPrice, count, appId, dialogMsg, groups) {
    return new Promise((resolve) => {
      const meta = getCurrencyMeta();
      // 输入框内只填数字（不带符号）；小数位数随货币自适应（如 JPY 为整数）
      const fmtAmount = (cents) => (cents / meta.unit).toFixed(meta.decimals);
      const placeholder = (0).toFixed(meta.decimals);
      const quantityGroups = Array.isArray(groups) ? groups : [];
      const qtyValues = quantityGroups.map(row => row.items.length);
      const hasQty = quantityGroups.some(row => row.items.length > 1);
      // 每组按最新上架优先取件，数量由步进器决定；无数量区时等同全选
      const chosenOf = () => quantityGroups.flatMap((row, index) => row.items.slice().sort((a, b) => b.rtListed - a.rtListed).slice(0, qtyValues[index]));
      const runCount = () => chosenOf().length;
      const overlay = document.createElement("div");
      overlay.className = "smg-confirm-overlay";
      overlay.innerHTML = html`
        <div class="smg-confirm-box smg-reprice-dialog">
          <div class="smg-confirm-title">${escapeHtml(t("relistEnterANewPrice"))}</div>
          <div class="smg-confirm-body">
            ${dialogMsg || html`${escapeHtml(t("relistItemsCurrentlyPricedAt"))} <strong>${escapeHtml(oldPrice)}</strong> ${escapeHtml(t("at"))} <strong>${count}</strong> ${escapeHtml(t("itemsAtANewPrice"))}`}
          <div>
            <div class="smg-relist-price-grid">
              <label for="smg-relist-received" class="smg-relist-price-label">${escapeHtml(t("youReceive"))}${escapeHtml(meta.symbol)}):</label>
              <label for="smg-relist-buyer" class="smg-relist-price-label">${escapeHtml(t("buyerPays1"))}${escapeHtml(meta.symbol)}):</label>
              <input type="text" inputmode="decimal" class="smg-price-input" id="smg-relist-received" placeholder="${placeholder}">
              <input type="text" inputmode="decimal" class="smg-price-input" id="smg-relist-buyer" placeholder="${placeholder}">
            </div>
            <div id="smg-relist-total" style="color:#66c0f4;font-size:13px;margin-top:8px;">
              ${escapeHtml(t("totalYouReceive1"))} <strong>--</strong> (${escapeHtml(t("total"))} ${hasQty ? 0 : count} ${escapeHtml(t("items2"))}
            </div>
            ${hasQty ? html`<div class="smg-qty-sec">${escapeHtml(t("executeQuantity"))}${quantityGroups.map((row, index) => row.items.length > 1 ? html`<div class="smg-qty-row" data-price-row="${index}"><span>${escapeHtml(groupDateLabel(row))}<small class="smg-qty-price">${escapeHtml(groupPriceLabel(row))}</small><small>${escapeHtml(t("quantityAvailable", [row.items.length]))}</small></span><div class="smg-qty-stepper"><button type="button" data-price-step="-1" data-price-index="${index}" aria-label="${escapeHtml(t("decreaseQuantity", [groupDateLabel(row)]))}">−</button><input class="smg-price-input" type="number" inputmode="numeric" min="0" max="${row.items.length}" step="1" value="${qtyValues[index]}" data-price-quantity="${index}" aria-label="${escapeHtml(t("quantityForGroup", [groupDateLabel(row)]))}"><button type="button" data-price-step="1" data-price-index="${index}" aria-label="${escapeHtml(t("increaseQuantity", [groupDateLabel(row)]))}">＋</button></div></div>` : "").join("")}</div>` : ""}
          </div>
          </div>
          <div class="smg-confirm-actions">
            <button class="smg-confirm-btn smg-confirm-cancel" id="smg-price-cancel">${escapeHtml(t("cancel"))}</button>
            <button class="smg-confirm-btn smg-confirm-blue" id="smg-price-ok">${escapeHtml(t("next"))}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);

      const receivedInput = overlay.querySelector("#smg-relist-received");
      const buyerInput = overlay.querySelector("#smg-relist-buyer");
      const totalEl = overlay.querySelector("#smg-relist-total");
      const qtyInputs = [...overlay.querySelectorAll("[data-price-quantity]")];
      const cleanup = (result) => {
        overlay.remove();
        resolve(result);
      };
      configureDialog(overlay, t("relistEnterANewPrice"), () => cleanup(null));

      // 更新总余额显示：合计 = 到手单价 × 实际执行件数
      const updateTotal = (receivedCents) => {
        const n = hasQty ? runCount() : count;
        if (!Number.isSafeInteger(receivedCents) || receivedCents <= 0 || !Number.isSafeInteger(receivedCents * n)) {
          totalEl.innerHTML = html`${escapeHtml(t("totalYouReceive1"))} <strong>--</strong> (${escapeHtml(t("total"))} ${n} ${escapeHtml(t("items2"))}`;
          return;
        }
        totalEl.innerHTML = html`${escapeHtml(t("totalYouReceive1"))} <strong>${escapeHtml(formatMoney(receivedCents * n))}</strong> (${escapeHtml(t("total"))} ${n} ${escapeHtml(t("items2"))}`;
      };

      receivedInput.addEventListener("input", () => {
        const receivedCents = parseAmount(receivedInput.value, meta);
        if (!receivedCents) {
          buyerInput.value = "";
          updateTotal(0);
          return;
        }
        buyerInput.value = fmtAmount(calcBuyerTotal(receivedCents, appId).total);
        updateTotal(receivedCents);
      });

      buyerInput.addEventListener("input", () => {
        const buyerCents = parseAmount(buyerInput.value, meta);
        if (!buyerCents) {
          receivedInput.value = "";
          updateTotal(0);
          return;
        }
        const receivedCents = calcReceivedFromTotal(buyerCents, appId);
        receivedInput.value = fmtAmount(receivedCents);
        updateTotal(receivedCents);
      });

      if (hasQty) {
        qtyInputs.forEach(input => {
          input.addEventListener("input", () => {
            const index = Number(input.dataset.priceQuantity);
            const value = input.value.trim() === "" ? NaN : Number(input.value);
            const valid = Number.isSafeInteger(value) && value >= 0 && value <= Number(input.max);
            input.closest(".smg-qty-row").classList.toggle("invalid", !valid);
            if (valid) qtyValues[index] = value;
            updateTotal(parseAmount(receivedInput.value, meta));
          });
          input.addEventListener("keydown", (e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              input.value = String(Math.max(0, Math.min(Number(input.max), (Number(input.value) || 0) + (e.key === "ArrowUp" ? 1 : -1))));
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
          });
        });
        overlay.addEventListener("click", (e) => {
          const button = e.target.closest("[data-price-step]");
          if (!button) return;
          const input = overlay.querySelector(`[data-price-quantity="${button.dataset.priceIndex}"]`);
          if (!input) return;
          input.value = String(Math.max(0, Math.min(Number(input.max), (Number(input.value) || 0) + Number(button.dataset.priceStep))));
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        });
      }

      overlay.querySelector("#smg-price-cancel").addEventListener("click", () => cleanup(null));
      overlay.querySelector("#smg-price-ok").addEventListener("click", () => {
        // 以"您将收到"为唯一事实来源重算买方价：sellitem 实际只提交 receivedCents，
        // 若两输入框不一致仍原样提交，确认页展示的买方支付将与 Steam 实际挂单价不符
        const receivedCents = parseAmount(receivedInput.value, meta);
        const chosen = hasQty ? chosenOf() : null;
        const total = hasQty ? chosen.length : count;
        const invalidQty = hasQty && qtyInputs.some(input => {
          const value = input.value.trim() === "" ? NaN : Number(input.value);
          return !Number.isSafeInteger(value) || value < 0 || value > Number(input.max);
        });
        if (!Number.isSafeInteger(receivedCents) || receivedCents <= 0 || !Number.isSafeInteger(receivedCents * total) || /-/.test(receivedInput.value) || invalidQty || total < 1) {
          (invalidQty ? overlay.querySelector(".smg-qty-row.invalid input") : receivedInput)?.focus();
          return;
        }
        const buyerCents = calcBuyerTotal(receivedCents, appId).total;
        cleanup({ buyerCents, receivedCents, chosen });
      });
      [receivedInput, buyerInput].forEach((inp) =>
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") overlay.querySelector("#smg-price-ok").click();
        }),
      );
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cleanup(null);
      });
      receivedInput.focus();
    });
  }

  function getAppContext(appidHint) {
    // appid: 优先订单数据自带字段，其次旧版全局变量，最后 URL 路径
    let appId = appidHint || unsafeWindow.g_appId;
    if (!appId) {
      const m = location.pathname.match(/\/market\/listings\/(\d+)\//);
      appId = m ? Number(m[1]) : 0;
    }

    // contextid: 多来源探测（新版 SSR 页面可能不提供旧版全局变量）
    let contextId = "";

    // 1) 旧版 g_rgAppContextData（兼容数组与对象两种结构）
    const appCtx = unsafeWindow.g_rgAppContextData && unsafeWindow.g_rgAppContextData[appId];
    if (Array.isArray(appCtx) && appCtx.length > 0 && appCtx[0].id) {
      contextId = String(appCtx[0].id);
    } else if (appCtx && typeof appCtx === "object") {
      if (appCtx.contexts && typeof appCtx.contexts === "object") {
        const first = Object.keys(appCtx.contexts).find((k) => /^\d+$/.test(k));
        if (first) contextId = first;
      } else {
        const first = Object.keys(appCtx).find((k) => /^\d+$/.test(k));
        if (first) contextId = first;
      }
    }

    // 2) SSR loaderData 深度扫描 contextid 字段
    if (!contextId) contextId = scanSSRForContextId();

    // 3) 页面 HTML 源码（SSR 序列化 JSON / 链接参数）正则扫描
    if (!contextId) {
      const html = document.documentElement.innerHTML;
      const m = html.match(/"contextid"\s*:\s*"?(\d+)"?/i) || html.match(/contextid=(\d+)/i);
      if (m) contextId = m[1];
    }

    if (!contextId) {
      console.warn(
        "[SMG] contextid not found; SSR keys:",
        (unsafeWindow.SSR?.loaderData || []).map((e, i) => {
          try {
            return `${i}:${typeof e === "string" ? Object.keys(JSON.parse(e)).join(",") : Object.keys(e || {}).join(",")}`;
          } catch (err) {
            return `${i}:?`;
          }
        }),
      );
    }
    console.log(`[SMG] App context: appid=${appId}, contextid=${contextId || "(not found)"}`);
    return { appId, contextId };
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // The legacy inventory endpoint paginates by offset (more_start -> start).
  // Never expose a partial snapshot to transaction identity checks.
  async function fetchInventoryEntries(appId, contextId, timeoutMs = 15000, beforeRemoval = false) {
    const entries = new Map();
    const started = Date.now();
    let start = 0;
    for (let page = 0; page < 100; page++) {
      const remaining = timeoutMs - (Date.now() - started);
      if (remaining <= 0) throw new Error(t("invalidInventoryResponse"));
      const url = new URL(`https://steamcommunity.com/my/inventory/json/${appId}/${contextId}`);
      if (start) url.searchParams.set("start", String(start));
      const { response, data } = await requestMarketJson(url.href, {
        credentials: "include", cache: "no-store", headers: { Accept: "application/json" },
      }, t("returnedItemInventoryLookup"), remaining);
      if (!response.ok) throw new Error((beforeRemoval ? t("cannotReadInventoryBeforeRemovalHttp", [response.status]) : t("inventoryLookupFailedHttp", [response.status])));
      const inventory = data?.rgInventory;
      if ((data?.success !== true && data?.success !== 1) || !inventory || typeof inventory !== "object" ||
          (Array.isArray(inventory) && inventory.length !== 0) ||
          (data.more !== undefined && ![true, false, 0, 1].includes(data.more)))
        throw new Error(String(data?.Error || data?.message || (beforeRemoval ? t("cannotVerifyInventoryBeforeRemovalThisItemHasNot") : t("invalidInventoryResponse"))));
      let added = 0;
      for (const [id, entry] of Object.entries(inventory)) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error(t("invalidInventoryResponse"));
        if (!entries.has(id)) added++;
        entries.set(id, entry);
      }
      if (!data.more) return entries;
      const next = Number(data.more_start);
      if (!added || !/^\d+$/.test(String(data.more_start)) || !Number.isSafeInteger(next) || next <= start)
        throw new Error(t("invalidInventoryResponse"));
      start = next;
    }
    throw new Error(t("invalidInventoryResponse"));
  }

  // 下架回库后 assetid 可能变化：单次查库存，按 classid 定位可用资产
  async function findReturnedAssetId(appId, contextId, classid, excludeIds, instanceid, strict = false, timeoutMs = 8000) {
    try {
      const inventory = await fetchInventoryEntries(appId, contextId, timeoutMs);
      for (const [assetId, entry] of inventory) {
        if (
          entry &&
          String(entry.classid) === String(classid) &&
          (instanceid === undefined || String(entry.instanceid || "0") === String(instanceid)) &&
          !excludeIds.has(assetId)
        ) {
          return assetId;
        }
      }
    } catch (e) {
      console.warn("[SMG] inventory lookup error:", e);
      if (strict) throw e;
    }
    return "";
  }

  // 轮询等待物品回库并返回其（可能已变化的）assetid，超时返回空串
  async function waitForReturnedAsset(appId, contextId, classid, excludeIds, timeoutMs, instanceid, strict = false) {
    const start = Date.now();
    const interval = RELIST_SPEEDS[relistSpeed].pollDelay;
    const attempts = Math.ceil(timeoutMs / interval);
    for (let attempt = 0; attempt < attempts && Date.now() - start < timeoutMs; attempt++) {
      const assetId = await findReturnedAssetId(appId, contextId, classid, excludeIds, instanceid, strict, Math.min(8000, timeoutMs - (Date.now() - start)));
      if (assetId) return assetId;
      const remaining = timeoutMs - (Date.now() - start);
      if (attempt + 1 < attempts && remaining > 0) await sleep(Math.min(interval, remaining));
    }
    return "";
  }

  function scanSSRForContextId() {
    const ssr = unsafeWindow.SSR?.loaderData;
    if (!Array.isArray(ssr)) return "";
    for (const entry of ssr) {
      let obj = entry;
      if (typeof entry === "string") {
        try {
          obj = JSON.parse(entry);
        } catch (e) {
          continue;
        }
      }
      const found = findContextId(obj, 0);
      if (found) return found;
    }
    return "";
  }

  function findContextId(node, depth) {
    if (!node || typeof node !== "object" || depth > 8) return "";
    if (Array.isArray(node)) {
      for (const v of node) {
        const r = findContextId(v, depth + 1);
        if (r) return r;
      }
      return "";
    }
    // 直接字段 contextid / context_id
    for (const [k, v] of Object.entries(node)) {
      const lk = k.toLowerCase();
      if ((lk === "contextid" || lk === "context_id") && (typeof v === "string" || typeof v === "number")) {
        return String(v);
      }
    }
    // contexts 映射 { "2": {...} }
    for (const [k, v] of Object.entries(node)) {
      const lk = k.toLowerCase();
      if ((lk === "contexts" || lk === "rgcontexts" || lk === "app_contexts") && v && typeof v === "object") {
        const first = Object.keys(v).find((key) => /^\d+$/.test(key));
        if (first) return first;
      }
    }
    // 递归子节点
    for (const v of Object.values(node)) {
      if (v && typeof v === "object") {
        const r = findContextId(v, depth + 1);
        if (r) return r;
      }
    }
    return "";
  }

  // 按价格重新上架（从面板选择器获取价格和数量）
  async function executeRelist(items, sessionid, appId, contextId, receivedCents, buyerCents, options = {}) {
    const activeBatch = isActiveListingsPage();
    let success = 0,
      delistFailed = 0,
      relistFailed = 0,
      pending = 0;
    let lastMessage = "";
    const usedAssetIds = options.usedAssetIds || new Set();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const position = (options.progressOffset || 0) + i;
      const count = options.progressTotal || items.length;
      let excludedIds = usedAssetIds;
      updateProgress(t("relisting", [position + 1, count]), (position / count) * 100);
      try {
        if (options.strictAssetMatch) {
          const before = await fetchActiveInventoryIds(appId, contextId);
          excludedIds = new Set([...usedAssetIds, ...before]);
        }
        await removeListing(item);
      } catch (e) {
        delistFailed++;
        lastMessage = String(e.message || t("inventoryVerificationOrRemovalFailed"));
        console.warn(`[SMG] Relist: failed to delist ${item.listingid}:`, e);
        if (i < items.length - 1) await sleep(RELIST_SPEEDS[relistSpeed].itemDelay);
        continue;
      }
      // 下架成功立即同步：后续任何异常均不会在本地保留已销毁的 listingid。
      allOrders = allOrders.filter((order) => order !== item);
      selectedIds.delete(String(item.listingid));
      try {
        updateProgress(t("relistingWaitingForTheItemToReturnToInventory", [position + 1, count]), (position / count) * 100);
        const returnedId = item.classid && (await waitForReturnedAsset(appId, contextId, item.classid, excludedIds, 10000, options.strictAssetMatch ? item.instanceid : undefined));
        if (options.strictAssetMatch && !returnedId) throw new Error(t("couldNotVerifyTheReturnedAssetRelistingThisItem"));
        const assetid = returnedId || item.assetid;
        usedAssetIds.add(String(assetid));
        let data;
        let message = "";
        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt) await sleep(1500);
          let response;
          try {
            response = await fetch("https://steamcommunity.com/market/sellitem/", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({ sessionid, appid: appId, contextid: contextId, assetid, amount: "1", price: String(receivedCents) }).toString(),
            });
            data = await response.json();
          } catch (e) {
            // 请求可能已经成功送达，网络/解析失败不盲目重试，防止重复提交。
            data = null;
            message = t("listingResponseIsUncertainRefreshTheMarketOrInventory");
            break;
          }
          if (response.ok && (data?.success === true || data?.success === 1)) break;
          message = String(data?.message || `HTTP ${response.status}`);
          console.warn(`[SMG] Relist: sellitem failed (attempt ${attempt + 1}): ${message}`);
          data = { success: false };
        }
        if (
          !data ||
          ((data.success === true || data.success === 1) && (!data.listingid || data.requires_confirmation || data.needs_mobile_confirmation || data.needs_email_confirmation))
        ) {
          pending++;
          lastMessage = message || t("listingSubmittedCompleteAnyRequiredConfirmationThenRefreshTo");
        } else if (data.success !== true && data.success !== 1) {
          relistFailed++;
          lastMessage = message;
        } else {
          item.listingid = String(data.listingid);
          item.assetid = String(assetid);
          item.rtListed = Math.floor(Date.now() / 1000);
          item.dateKey = tsToDateKey(item.rtListed);
          item.dateTime = tsToDateTime(item.rtListed);
          item.buyerPrice = formatMoney(buyerCents);
          item.sellerPrice = formatMoney(receivedCents);
          if (activeBatch) {
            item.buyerCents = buyerCents;
            item.sellerCents = receivedCents;
          }
          item.locallyUpdated = true;
          allOrders.push(item);
          success++;
        }
      } catch (e) {
        relistFailed++;
        lastMessage = e.message;
        console.warn("[SMG] Relist: item returned to inventory:", e);
      }
      if (i < items.length - 1) await sleep(RELIST_SPEEDS[relistSpeed].itemDelay);
    }
    let message = t("relistingCompleteItemsSucceeded", [success]);
    if (delistFailed) message += t("removalsFailed", [delistFailed]);
    if (relistFailed) message += t("listingsFailedItemsReturnedToInventory", [relistFailed]);
    if (pending) message += t("itemsPendingVerificationConfirmation", [pending]);
    if (lastMessage) message += `：${lastMessage}`;
    if (!options.silent) showToast(message, delistFailed || relistFailed || pending ? "smg-error" : "smg-ok");
    return { success, delistFailed, relistFailed, pending, lastMessage };
  }

  async function fetchActiveInventoryIds(appId, contextId) {
    const inventory = await fetchInventoryEntries(appId, contextId, 15000, true);
    return new Set(inventory.keys());
  }

  // ── Main ────────────────────────────────────────────────

  function findDetailSellRegion(scope = document) {
    const rowSelector = '[style*="--grid-columns: subgrid"]';
    const headingSelector = 'h1,h2,h3,h4,[role="heading"]';
    const candidates = [];
    for (const heading of scope.querySelectorAll(headingSelector)) {
      if (heading.closest("#smg-root,#smg-buy-root")) continue;
      let grid = heading.parentElement;
      while (grid && !grid.querySelector(rowSelector)) grid = grid.parentElement;
      if (!grid || grid === document.body || grid === document.documentElement) continue;
      const children = [...grid.children].filter((node) => node.id !== "smg-root");
      const start = children.findIndex((node) => node === heading || node.contains(heading));
      if (start < 0) continue;
      const nodes = [];
      for (const node of children.slice(start)) {
        if (!node.contains(heading) && (node.matches(headingSelector) || node.querySelector(headingSelector))) break;
        nodes.push(node);
      }
      const rows = nodes.flatMap((node) => node.matches(rowSelector) ? [node] : [...node.querySelectorAll(rowSelector)]);
      if (rows.length) {
        const region = { grid, heading, nodes, rows, exclusive: nodes.length === children.length };
        if (/我的上架物品|My (?:sell )?listings|My active listings/i.test(heading.textContent)) return region;
        candidates.push(region);
      }
    }
    // Unknown Steam languages: accept only a unique region matching every SSR sell row.
    // A border/style alone cannot distinguish sell listings from buy orders.
    if (!nativeSnapshots.length) return null;
    const matching = candidates.filter((region) => {
      if (region.rows.length !== nativeSnapshots.length) return false;
      const remaining = nativeSnapshots.slice();
      for (const row of region.rows) {
        const date = row.children[1]?.textContent.trim().replace(/\//g, "-");
        const price = row.children[2]?.firstElementChild?.textContent.trim();
        const index = remaining.findIndex((entry) =>
          (entry.dateKey === date && entry.buyerPrice === price) ||
          (entry.item.dateKey === date && entry.item.buyerPrice === price));
        if (index < 0) return false;
        remaining.splice(index, 1);
      }
      return true;
    });
    const unique = [...new Map(matching.map((region) => [region.grid, region])).values()];
    return unique.length === 1 ? unique[0] : null;
  }

  function findTargetElement() {
    return findDetailSellRegion()?.grid.parentElement || null;
  }

  function separateDetailBuyOffers(targetEl) {
    const headingSelector = 'h1,h2,h3,h4,[role="heading"]';
    const rowSelector = '[style*="--grid-columns: subgrid"]';
    const heading = [...document.querySelectorAll(headingSelector)].find((el) =>
      !el.closest("#smg-root,#smg-buy-root") && /[购購][买買]\s*[-－—–]?\s*我的[报報][价價]|My buy orders|Buy\s*[-－—–]\s*My/i.test(el.textContent));
    if (!heading) return;
    heading.classList.add("smg-buy-title");
    let grid = heading.parentElement;
    while (grid && !grid.querySelector(rowSelector) && !grid.style.getPropertyValue("--grid-columns")) grid = grid.parentElement;
    if (!grid || grid === document.body || grid === document.documentElement || grid.contains(targetEl)) return;
    const shared = [...grid.querySelectorAll(headingSelector)].some((el) =>
      el !== heading && /我的上架物品|My (?:sell )?listings|My active listings/i.test(el.textContent));
    let content = grid;
    if (shared) {
      const children = [...grid.children];
      const start = children.findIndex((node) => node === heading || node.contains(heading));
      if (start < 0) return;
      const parts = [];
      for (const node of children.slice(start)) {
        if (!node.contains(heading) && (node.matches(headingSelector) || node.querySelector(headingSelector))) break;
        parts.push(node);
      }
      content = grid.cloneNode(false);
      content.removeAttribute("id");
      content.classList.remove("smg-native-grid");
      content.hidden = false;
      content.append(...parts);
    }
    let wrapper = document.getElementById("smg-buy-root");
    if (!wrapper) {
      wrapper = document.createElement("section");
      wrapper.id = "smg-buy-root";
      wrapper.setAttribute("aria-label", t("buyMyBuyOrders"));
    }
    wrapper.replaceChildren(content);
    targetEl.after(wrapper);
  }

  function ensurePanel(orders, groups, targetEl) {
    separateDetailBuyOffers(targetEl);
    if (document.getElementById("smg-panel")) return;
    const region = findDetailSellRegion(targetEl);
    if (!region) return;
    nativeGrid = region.grid;
    const firstRow = region.rows[0];
    const image = firstRow?.querySelector("img");
    const labels = firstRow?.children[0]?.querySelectorAll("span");
    if (labels?.length) {
      itemPresentation.name = labels[0].textContent.trim();
      itemPresentation.game = labels[1]?.textContent.trim() || "";
    }
    // 只复用受信任的 Steam 商品图片地址，拒绝任意 URL 协议。
    if (image) {
      try {
        const url = new URL(image.src);
        if (url.protocol === "https:" && /(^|\.)(steamstatic\.com|steamcommunity\.com|akamaihd\.net)$/.test(url.hostname)) itemPresentation.image = url.href;
      } catch (e) {
        /* 无有效图片时只显示名称 */
      }
    }
    const wrapper = document.createElement("div");
    wrapper.id = "smg-root";
    wrapper.innerHTML = renderSummary(groups, orders);
    nativeGrid.parentElement.insertBefore(wrapper, nativeGrid);
    bindPanelEvents();
    syncNativeList();
    console.log("[SMG] Panel injected");
    updateBackToTop();
    hideLoading();
  }

  let reinjectObserver = null;
  let reinjectScheduled = false;
  function proceed(targetEl) {
    const detailPath = location.pathname;
    ensurePanel(allOrders, grouped || groupOrders(allOrders), targetEl);
    if (reinjectObserver) return;
    reinjectObserver = new MutationObserver((records) => {
      // 自身控件更新不触发整面板重建，避免 observer 反馈循环。
      if (records.every((record) => record.target.closest?.("#smg-root, #smg-buy-root, .smg-native-select"))) return;
      if (reinjectScheduled) return;
      reinjectScheduled = true;
      queueMicrotask(() => {
        reinjectScheduled = false;
        if (location.pathname !== detailPath || isActiveListingsPage()) return;
        const currentTarget = findTargetElement();
        if (!currentTarget) return;
        separateDetailBuyOffers(currentTarget);
        const root = document.getElementById("smg-root");
        if (!root || !currentTarget.contains(root)) {
          root?.remove();
          ensurePanel(allOrders, groupOrders(allOrders), currentTarget);
        } else {
          nativeGrid = findDetailSellRegion(currentTarget)?.grid || nativeGrid;
          syncNativeList();
          setAllBatchButtonsDisabled(batchBusy);
          updateSelectionUI();
        }
      });
    });
    reinjectObserver.observe(document.body, { childList: true, subtree: true });
  }

  let allOrders = [];
  let grouped = null;
  let batchBusy = false;
  const savedMode = GM_getValue("viewMode", "price");
  let viewMode = ["price", "date", "original"].includes(savedMode) ? savedMode : "price";
  let viewRows = [];
  const selectedIds = new Set();
  let panelCollapsed = false;
  let batchProgress = "";
  let batchPercent = 0;
  let nativeGrid = null;
  const nativeBindings = new Map();
  let nativeSnapshots = [];
  const itemPresentation = { name: t("currentItem"), game: "", image: "" };

  // ── 当前出售挂单管理器（QueryMyListings，2026-11-26 核验） ──
  const ACTIVE_LOAD_DELAY = 0;
  const activeState = {
    mode: ["item", "date", "original"].includes(GM_getValue("activeViewMode", "item")) ? GM_getValue("activeViewMode", "item") : "item",
    filters: { query: "", app: "", category: "", from: "", to: "", days: "", priceBasis: "buyer", minPrice: "", maxPrice: "", minCount: "", reference: "", premium: "" },
    sort: "newest",
    rows: [],
    filtered: [],
    filterError: "",
    filtersOpen: false,
    status: "idle",
    loading: false,
    total: null,
    offset: 0,
    requestCount: 100,
    loadDelay: ACTIVE_LOAD_DELAY,
    controller: null,
    namesController: null,
    changed: false,
    dirty: false,
    loadedAt: "",
    error: "",
    batchResult: "",
    currencyId: null,
    observedIds: new Set(),
    excluded: 0,
    gameLabels: new Map(),
    gameNamesRequested: false,
    observer: null,
    scheduled: false,
  };

  function activeProductKey(item) {
    return JSON.stringify([String(item.appid), item.marketKey, item.contextid, item.currencyId]);
  }

  function collectActiveGameLabels() {
    collectActiveAppNames(unsafeWindow.SSR?.loaderData);
    document.querySelectorAll('a[href*="store.steampowered.com/app/"]').forEach((link) => {
      const id = link.href.match(/\/app\/(\d+)/)?.[1];
      const name = link.textContent.trim() || link.querySelector("img")?.alt;
      if (id && name) activeState.gameLabels.set(id, name);
    });
    activeState.gameLabels.set("753", t("steamCommunityItems"));
  }

  function collectActiveAppNames(loaderData) {
    if (!loaderData || typeof loaderData !== "object") return;
    for (let data of Object.values(loaderData)) {
      try {
        if (typeof data === "string") data = JSON.parse(data);
      } catch {
        continue;
      }
      // Steam 搜索页 SSR 的官方 participatingApps 字典，不把物品名称当游戏名。
      const apps = data?.participatingApps;
      if (!apps || typeof apps !== "object") continue;
      for (const [id, app] of Object.entries(apps)) {
        if (/^[1-9]\d*$/.test(id) && String(app?.appid) === id && typeof app.name === "string" && app.name.trim() && !activeState.gameLabels.has(id)) {
          activeState.gameLabels.set(id, app.name.trim());
        }
      }
    }
  }

  async function resolveActiveGameNames(listings, signal) {
    if (signal.aborted) return;
    collectActiveGameLabels();
    const missing = listings.some((raw) => !activeState.gameLabels.has(String(raw.listing?.asset?.appid || raw.description?.appid)));
    if (!missing || activeState.gameNamesRequested) return;
    activeState.gameNamesRequested = true;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 8000);
    try {
      if (signal.aborted) return;
      const response = await fetch(new URL("/market/search", location.origin).href, { credentials: "include", signal: controller.signal, redirect: "error" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      if (signal.aborted || controller.signal.aborted) return;
      const doc = new DOMParser().parseFromString(text, "text/html");
      const payload = doc.getElementById("valve-ssr-data");
      if (!payload) throw new Error(t("appNameDataIsMissing"));
      collectActiveAppNames(JSON.parse(payload.textContent).loaderData);
      return true;
    } catch (error) {
      if (!signal.aborted) console.warn("[SMG] 游戏名称读取失败，保留应用 ID，可刷新重试:", error);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }

  function updateActiveGameNames() {
    for (const item of allOrders) item.game = activeState.gameLabels.get(String(item.appid)) || t("app", [item.appid]);
    // Patch text only: a late dictionary must not replace focused inputs, selections or dialogs.
    document.querySelectorAll('#smg-root [data-smg-game-app]').forEach((label) => {
      const name = activeState.gameLabels.get(label.dataset.smgGameApp) || t("app", [label.dataset.smgGameApp]);
      label.textContent = `${name} · ${label.dataset.smgGameCategory}`;
    });
    document.querySelectorAll('#smg-filter-app option').forEach((option) => {
      if (option.value && activeState.gameLabels.has(option.value)) option.textContent = activeState.gameLabels.get(option.value);
    });
  }

  function updateActiveLoadProgress() {
    const progress = document.getElementById("smg-active-load-status");
    if (progress) progress.textContent = t("loadingListings", [activeState.observedIds.size, activeState.total ?? "?"]);
    const listProgress = document.getElementById("smg-active-list-loading");
    if (listProgress) listProgress.textContent = t("loadingListings", [activeState.observedIds.size, activeState.total ?? "?"]);
    const error = document.querySelector("#smg-root .smg-active-error");
    if (error) error.textContent = activeState.error;
  }

  function findActiveNavigation() {
    const link = [...document.querySelectorAll("a[href]")].find((link) => {
      try {
        if (link.closest("[popover],#smg-root") || new URL(link.href).pathname !== "/market/activelistings") return false;
        return [...link.parentElement.querySelectorAll("a[href]")].some((sibling) =>
          new URL(sibling.href).pathname === "/market/buyorders");
      } catch { return false; }
    });
    return link?.parentElement || null;
  }

  function findActiveSourceGrid() {
    const nav = findActiveNavigation();
    return [...document.querySelectorAll('[style*="nameblock-start"]')].find((grid) =>
      !grid.closest("#smg-root") && (grid.querySelector('[style*="--grid-column: modify;"]') || grid.querySelector('[style*="--grid-column: nameblock"]')) &&
      (!nav || Boolean(nav.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING))) || null;
  }

  const activeNativeVisibility = new Map();
  function hideActiveNativeContent(grid = findActiveSourceGrid(), nav = findActiveNavigation()) {
    if (!isActiveListingsPage()) return;
    if (panelCollapsed) {
      restoreActiveNativeContent();
      return;
    }
    const nodes = new Set(grid ? [grid] : []);
    // Current Steam pagers are numeric rows with two arrow buttons. Scope to
    // listing siblings, never language menus, market tabs or pending sections.
    const siblings = new Set([...(grid?.parentElement?.children || []), ...(nav?.parentElement?.children || [])]);
    for (const sibling of siblings) {
      if (sibling === nav || sibling.id === "smg-root" || sibling === grid || sibling.contains(nav)) continue;
      if (nav && !(nav.compareDocumentPosition(sibling) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      for (const node of [sibling, ...sibling.querySelectorAll('div,nav,[role="navigation"]')]) {
        if (node.closest("#smg-root") || node.contains(grid) || node.querySelector('[style*="nameblock-start"]')) continue;
        if (node.querySelectorAll("button").length >= 2 &&
            /\p{N}/u.test(node.textContent) && /^[\p{N}\s….,٬٫]+$/u.test(node.textContent.trim())) {
          nodes.add(node);
          const row = node.parentElement, first = row?.firstElementChild;
          const sizes = first ? [...first.querySelectorAll("span")].map(span => span.textContent.trim()) : [];
          // New pager rows pair the arrows with a range summary or 15/30/50/100 selector.
          if (row?.children.length === 2 && row.lastElementChild === node &&
              !row.contains(grid) && !row.contains(nav) && !row.querySelector("#smg-root") &&
              (first.tagName === "SPAN" || ["15", "30", "50", "100"].every(size => sizes.includes(size)))) nodes.add(row);
        }
      }
    }
    for (const node of nodes) {
      if (!activeNativeVisibility.has(node)) activeNativeVisibility.set(node, node.hidden);
      if (!node.classList.contains("smg-active-source")) node.classList.add("smg-active-source");
      if (!node.hidden) node.hidden = true;
    }
  }

  function restoreActiveNativeContent() {
    for (const [node, hidden] of activeNativeVisibility) {
      node.hidden = hidden;
      node.classList.remove("smg-active-source");
    }
    activeNativeVisibility.clear();
  }

  // Economy2000-offset IDs and detail wallets share the canonical ECurrency table.
  const ACTIVE_WALLET_CURRENCY_CODES = CURRENCY_ID_TO_CODE;
  function resolveActiveCurrency(data) {
    if (activeState.currencyId !== null || !data.rgListings.length) return;
    const first = data.rgListings[0];
    const listing = first.listing;
    const currencyId = Number(listing.converted_currencyid || listing.currencyid);
    if (!Number.isInteger(currencyId) || currencyId < 2000) throw new Error(t("listingCurrencyDataIsIncomplete"));
    // Economy ID = 2000 + ECurrency; Steamworks documents18=UAH and23=CNY.
    const walletId = currencyId - 2000;
    let code = ACTIVE_WALLET_CURRENCY_CODES[walletId] || "";
    try {
      if (!code) {
        const pageCode = String(unsafeWindow.GetCurrencyCode?.(walletId) || "").toUpperCase();
        if (Object.hasOwn(CURRENCY_META, pageCode)) code = pageCode;
      }
    } catch {
      /* 使用页面符号 */
    }
    const nativePrice = findActiveSourceGrid()?.querySelector('[style*="--grid-column: price;"]')?.textContent || "";
    code = code || detectCodeBySymbol(nativePrice);
    if (!code || !CURRENCY_META[String(code).toUpperCase()]) throw new Error(t("cannotIdentifyTheWalletCurrencyReliablyRefreshSteamAnd"));
    currencyMeta = buildCurrencyMeta(String(code).toUpperCase());
    _walletInfoCache = null;
    activeState.currencyId = currencyId;
    console.log(`[SMG] Active listings currency: ${currencyMeta.code} (${currencyId})`);
  }

  function normalizeActiveListing(raw) {
    const listing = raw?.listing,
      description = raw?.description,
      asset = listing?.asset;
    if (!listing || !description || !asset) throw new Error(t("listingIsMissingListingDescriptionAssetFields"));
    if (listing.active === false || Number(listing.status) !== 1 || Number(listing.time_finish_hold) > Date.now() / 1000) return null;
    const id = String(listing.listingid || "");
    const appid = Number(asset.appid || description.appid);
    const amount = Number(asset.amount);
    const rtListed = Number(listing.time_created);
    const currencyId = Number(listing.converted_currencyid || listing.currencyid);
    if (!/^\d+$/.test(id) || !Number.isSafeInteger(appid) || appid <= 0 || !Number.isSafeInteger(amount) || amount < 1 || !Number.isFinite(rtListed))
      throw new Error(t("invalidListingIdQuantityOrDate"));
    if (currencyId !== activeState.currencyId) throw new Error(t("multipleWalletCurrenciesReturnedAmountsHaveNotBeenCombined"));
    const converted = Number(listing.converted_currencyid) === currencyId;
    const sellerCents = Number(converted ? listing.converted_price : listing.price);
    const fee = Number(converted ? listing.converted_fee : listing.fee);
    if (![sellerCents, fee, sellerCents + fee].every((n) => Number.isSafeInteger(n) && n >= 0)) throw new Error(t("listingAmountIsNotAValidIntegerInThe"));
    const marketKey = String(description.market_bucket_group_id || description.market_hash_name || "");
    if (!marketKey) throw new Error(t("listingIsMissingAMarketItemIdentifier"));
    const tags = Array.isArray(description.tags) ? description.tags : [];
    const originGame = tags.find((tag) => tag.category === "Game")?.localized_tag_name || "";
    const game = activeState.gameLabels.get(String(appid)) || t("app", [appid]);
    const referenceMatches = Number(raw.recent_price_currency) === currencyId - 2000;
    const validReference = (value) => (referenceMatches && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);
    const publisherRate = Number(listing.publisher_fee_percent);
    return {
      listingid: id,
      appid,
      assetid: String(asset.id || ""),
      contextid: String(asset.contextid || ""),
      classid: String(asset.classid || description.classid || ""),
      instanceid: String(asset.instanceid || description.instanceid || "0"),
      amount,
      rtListed,
      dateKey: tsToDateKey(rtListed),
      dateTime: tsToDateTime(rtListed),
      currencyId,
      sellerCents,
      buyerCents: sellerCents + fee,
      sellerPrice: formatMoney(sellerCents),
      buyerPrice: formatMoney(sellerCents + fee),
      name: String(description.market_name || description.name || marketKey),
      marketKey,
      url: `https://steamcommunity.com/market/listings/${appid}/${encodeURIComponent(marketKey)}`,
      image: description.icon_url ? `https://community.fastly.steamstatic.com/economy/image/${encodeURI(String(description.icon_url))}/96fx96f` : "",
      game,
      originGame,
      category: String(description.type || t("uncategorized")),
      recentCents: validReference(raw.recent_price),
      marketLowCents: validReference(raw.market_low),
      publisherRate: Number.isFinite(publisherRate) && publisherRate >= 0 && publisherRate <= 1 ? publisherRate : null,
      originalCurrencyId: Number(listing.currencyid),
      pendingPriceChange: Boolean(listing.has_pending_price_change),
    };
  }

  async function requestActivePage(start, count, signal) {
    const url = new URL("/market/actions", location.origin);
    url.searchParams.set("q", "QueryMyListings");
    url.searchParams.set("qp", JSON.stringify([start, count, { bGetAllData: true, category: "active" }]));
    for (let attempt = 0; attempt < 3; attempt++) {
      const timeout = new AbortController();
      const abort = () => timeout.abort();
      signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 15000);
      try {
        if (signal.aborted) throw new DOMException(t("cancelled"), "AbortError");
        const response = await fetch(url.href, { credentials: "include", signal: timeout.signal, redirect: "error", headers: { "x-valve-request-type": "queryAction" } });
        if (!response.ok) {
          if (count === 100 && response.status === 400) return requestActivePage(start, 50, signal);
          if (response.status === 429) activeState.loadDelay = Math.min(2000, Math.max(1000, activeState.loadDelay * 2));
          const error = new Error(t("failedToLoadListingsHttp", [response.status]));
          error.retryable = response.status === 429 || response.status >= 500;
          throw error;
        }
        const { data } = await response.json();
        // Current paged API accepts 100 with aligned offsets; preserve legacy 50/25 support.
        // Normalize only a complete, verified shape; retain the legacy contract below.
        const paged = data && Object.prototype.hasOwnProperty.call(data, "rgItems");
        const listings = paged ? data.rgItems : data?.rgListings;
        const total = paged ? data.cTotal : data?.cTotalListings;
        if (count === 100 && (Number(data?.eResult) === 8 || (!paged && Number(data?.eResult) === 1 && Array.isArray(listings)) ||
            (paged && Number(data.eResult) === 1 && Array.isArray(listings) && listings.length === 50 && Number.isSafeInteger(total) && start + 50 < total)))
          return requestActivePage(start, 50, signal);
        if (
          Number(data?.eResult) !== 1 ||
          !Array.isArray(listings) ||
          (!paged && typeof data.bMore !== "boolean") ||
          !Number.isSafeInteger(total) ||
          total < 0 ||
          (paged && (listings.length > count || (listings.length < count && start + listings.length < total)))
        ) {
          const error = new Error(t("unexpectedListingResponseOrLoginStateRefreshSteam"));
          error.retryable = false;
          throw error;
        }
        return paged ? { ...data, rgListings: listings, cTotalListings: total, bMore: start + count < total, nextRequestCount: count, requestCountUsed: count } : { ...data, requestCountUsed: count };
      } catch (error) {
        if (signal.aborted) throw new DOMException(t("cancelled"), "AbortError");
        if (error.retryable === false || attempt === 2) throw error;
        activeState.error = t("requestFailedRetry2", [attempt + 1]);
        updateActiveLoadProgress();
        await abortableActiveDelay((attempt + 1) * 1500, signal);
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
    }
  }

  function abortableActiveDelay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException(t("cancelled"), "AbortError"));
        return;
      }
      const abort = () => {
        clearTimeout(timer);
        reject(new DOMException(t("cancelled"), "AbortError"));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, ms);
      signal.addEventListener("abort", abort, { once: true });
    });
  }

  async function loadActiveListings(reset = false) {
    if (activeState.loading || batchBusy) return;
    activeState.namesController?.abort();
    activeState.gameNamesRequested = false;
    if (reset || activeState.dirty) {
      allOrders = [];
      activeState.offset = 0;
      activeState.requestCount = 100;
      activeState.total = null;
      activeState.observedIds.clear();
      activeState.excluded = 0;
      activeState.changed = false;
      activeState.dirty = false;
      activeState.loadedAt = "";
      activeState.gameNamesRequested = false;
    }
    activeState.loading = true;
    activeState.loadDelay = ACTIVE_LOAD_DELAY;
    activeState.batchResult = "";
    activeState.status = "loading";
    activeState.error = "";
    activeState.controller = new AbortController();
    activeState.namesController = activeState.controller;
    const controller = activeState.controller;
    const signal = controller.signal;
    renderActivePanel();
    try {
      let pages = 0;
      while (!signal.aborted && pages++ < 3000) {
        const start = activeState.offset,
          count = activeState.requestCount;
        const data = await requestActivePage(start, count, signal);
        if (signal.aborted) throw new DOMException(t("cancelled"), "AbortError");
        resolveActiveCurrency(data);
        // Names are supplementary: never hold the completed listing scan or its controls locked.
        if (!activeState.gameNamesRequested) {
          void resolveActiveGameNames(data.rgListings, signal).then((updated) => {
            if (updated && !signal.aborted && /^\/market\/activelistings\/?$/.test(location.pathname)) updateActiveGameNames();
          }).catch((error) => {
            if (!signal.aborted) console.warn("[SMG] Application names:", error);
          });
        }
        if (signal.aborted) throw new DOMException(t("cancelled"), "AbortError");
        if (activeState.total !== null && activeState.total !== data.cTotalListings) activeState.changed = true;
        activeState.total = data.cTotalListings;
        const nextOrders = data.rgListings.map(normalizeActiveListing);
        let added = 0;
        for (let i = 0; i < data.rgListings.length; i++) {
          const id = String(data.rgListings[i].listing.listingid);
          if (activeState.observedIds.has(id)) continue;
          activeState.observedIds.add(id);
          added++;
          if (nextOrders[i]) allOrders.push(nextOrders[i]);
          else activeState.excluded++;
        }
        if (data.bMore && (!data.rgListings.length || !added)) throw new Error(t("noNewListingsInThisPageLoadingStoppedTo"));
        activeState.offset = start + data.requestCountUsed;
        activeState.requestCount = data.nextRequestCount || 25;
        activeState.error = "";
        updateActiveLoadProgress();
        if (!data.bMore) {
          const complete = activeState.observedIds.size === data.cTotalListings && !activeState.changed;
          activeState.status = complete ? "complete" : "partial";
          activeState.error = complete ? "" : t("listingsChangedDuringLoadingOrCountsDifferRefreshTo");
          activeState.dirty = !complete;
          activeState.loadedAt = new Date().toLocaleTimeString(uiLocale);
          const live = new Set(allOrders.map((item) => item.listingid));
          for (const id of selectedIds) if (!live.has(id)) selectedIds.delete(id);
          return;
        }
        if (activeState.loadDelay > 0) await abortableActiveDelay(activeState.loadDelay, signal);
      }
      if (signal.aborted) throw new DOMException(t("cancelled"), "AbortError");
      throw new Error(t("pageLimitReachedDataIsStillIncomplete"));
    } catch (error) {
      if (activeState.controller !== controller) return;
      activeState.status = signal.aborted ? "cancelled" : "error";
      activeState.error = signal.aborted ? t("loadingCancelledYouCanResumeTheRemainingPages") : error.message;
      console.warn("[SMG] Active listings loader:", error);
    } finally {
      if (activeState.controller === controller) {
        if (signal.aborted) {
          activeState.status = "cancelled";
          activeState.error = t("loadingCancelledYouCanResumeTheRemainingPages");
        }
        activeState.loading = false;
        activeState.controller = null;
        renderActivePanel();
      }
    }
  }

  function filteredActiveOrders() {
    const f = activeState.filters;
    activeState.filterError = "";
    const numeric = (text, money = false) => {
      if (text === "") return null;
      if (!/^\d+(?:[.,]\d+)?$/.test(text)) throw new Error(t("filterAmountsAndQuantitiesMustBeNonNegativeNumbers"));
      const value = money ? parseAmount(text) : Number(text);
      if (!Number.isFinite(value) || (money && !Number.isSafeInteger(value))) throw new Error(t("filterValueIsOutOfRange"));
      return value;
    };
    try {
      const days = numeric(f.days),
        minimum = numeric(f.minPrice, true),
        maximum = numeric(f.maxPrice, true);
      const minCount = numeric(f.minCount),
        premium = numeric(f.premium);
      if (minCount !== null && (!Number.isInteger(minCount) || minCount < 1)) throw new Error(t("minimumDuplicateCountMustBeAPositiveInteger"));
      if (minimum !== null && maximum !== null && minimum > maximum) throw new Error(t("minimumPriceCannotExceedMaximumPrice"));
      if (f.from && f.to && f.from > f.to) throw new Error(t("startDateCannotBeLaterThanEndDate"));
      const terms = f.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
      let items = allOrders.filter((item) => {
        const searchable = `${item.name} ${item.marketKey} ${item.category}`.toLocaleLowerCase();
        const price = f.priceBasis === "seller" ? item.sellerCents : item.buyerCents;
        if (!terms.every((term) => searchable.includes(term))) return false;
        if (f.app && String(item.appid) !== f.app) return false;
        if (f.category && item.category !== f.category) return false;
        if ((f.from && item.dateKey < f.from) || (f.to && item.dateKey > f.to)) return false;
        if (days !== null && Date.now() / 1000 - item.rtListed < days * 86400) return false;
        if ((minimum !== null && price < minimum) || (maximum !== null && price > maximum)) return false;
        if (f.reference === "missing" && item.recentCents !== null) return false;
        if (f.reference === "above" && (item.recentCents === null || item.buyerCents <= item.recentCents * (1 + (premium || 0) / 100))) return false;
        return true;
      });
      if (minCount !== null) {
        const counts = new Map();
        items.forEach((item) => counts.set(activeProductKey(item), (counts.get(activeProductKey(item)) || 0) + 1));
        items = items.filter((item) => counts.get(activeProductKey(item)) >= minCount);
      }
      return items;
    } catch (error) {
      activeState.filterError = error.message;
      return [];
    }
  }

  function buildActiveRows(items, mode = activeState.mode) {
    const map = new Map();
    for (const item of items) {
      const key =
        mode === "original" ? item.listingid : JSON.stringify([activeProductKey(item), item.buyerCents, item.sellerCents, item.amount, ...(mode === "date" ? [item.dateKey] : [])]);
      if (!map.has(key)) map.set(key, { items: [], total: 0, oldest: item.rtListed, newest: item.rtListed });
      const row = map.get(key);
      row.items.push(item);
      row.total += item.sellerCents;
      row.oldest = Math.min(row.oldest, item.rtListed);
      row.newest = Math.max(row.newest, item.rtListed);
    }
    return [...map.values()].sort((a, b) => {
      if (activeState.sort === "oldest") return a.oldest - b.oldest;
      if (activeState.sort === "count") return b.items.length - a.items.length || b.newest - a.newest;
      if (activeState.sort === "total") return b.total - a.total;
      if (activeState.sort === "price") return a.items[0].buyerCents - b.items[0].buyerCents;
      if (activeState.sort === "name") return a.items[0].name.localeCompare(b.items[0].name, uiLocale) || a.items[0].buyerCents - b.items[0].buyerCents;
      return b.newest - a.newest;
    });
  }

  function activeOptions(values, selected, label) {
    return (
      `<option value="">${escapeHtml(label)}</option>` +
      values.map(([value, text]) => `<option value="${escapeHtml(String(value))}" ${escapeHtml(String(value) === selected ? "selected" : "")}>${escapeHtml(String(text))}</option>`).join("")
    );
  }

  function renderActiveFilters() {
    const f = activeState.filters;
    const apps = [...new Map(allOrders.map((item) => [String(item.appid), item.game])).entries()].sort((a, b) => a[1].localeCompare(b[1], uiLocale));
    const categories = [...new Set(allOrders.map((item) => item.category))].sort().map((value) => [value, value]);
    const field = (name, label, type = "text", extra = "") =>
      `<label>${escapeHtml(label)}<input id="smg-filter-${name}" data-smg-filter="${name}" type="${type}" value="${escapeHtml(f[name])}" ${extra}></label>`;
    return html`<details id="smg-active-filters" ${escapeHtml(activeState.filtersOpen ? "open" : "")}><summary>${escapeHtml(t("filters"))}${escapeHtml(Object.entries(f).filter(([key, value]) => key !== "priceBasis" && value).length ? t("active") : "")}</summary><div class="smg-filter-grid">
      <label>${escapeHtml(t("gameApp"))}<select id="smg-filter-app" data-smg-filter="app">${activeOptions(apps, f.app, t("allGamesApps"))}</select></label>
      <label>${escapeHtml(t("itemCategory"))}<select id="smg-filter-category" data-smg-filter="category">${activeOptions(categories, f.category, t("allCategories"))}</select></label>
      ${field("from", t("listedFrom"), "date")}${field("to", t("listedUntil"), "date")}${field("days", t("minimumListingAgeDays"), "number", 'min="0" step="1"')}
      <label>${escapeHtml(t("priceBasis"))}<select id="smg-filter-priceBasis" data-smg-filter="priceBasis"><option value="buyer" ${escapeHtml(f.priceBasis === "buyer" ? "selected" : "")}>${escapeHtml(t("buyerPays"))}</option><option value="seller" ${escapeHtml(f.priceBasis === "seller" ? "selected" : "")}>${escapeHtml(t("sellerReceives"))}</option></select></label>
      ${field("minPrice", t("minimumPrice"), "text", 'inputmode="decimal"')}${field("maxPrice", t("maximumPrice"), "text", 'inputmode="decimal"')}${field("minCount", t("minimumListingsPerProduct"), "number", 'min="1" step="1"')}
      <label>${escapeHtml(t("typicalPriceReference"))}<select id="smg-filter-reference" data-smg-filter="reference"><option value="">${escapeHtml(t("any"))}</option><option value="above" ${escapeHtml(f.reference === "above" ? "selected" : "")}>${escapeHtml(t("askingPriceAboveTypicalPrice"))}</option><option value="missing" ${escapeHtml(f.reference === "missing" ? "selected" : "")}>${escapeHtml(t("noTypicalPrice"))}</option></select></label>
      ${field("premium", t("minimumPremiumAboveTypicalPrice"), "number", 'min="0" step="1"')}<button type="button" id="smg-filter-clear">${escapeHtml(t("clearFilters"))}</button>
      </div><p class="smg-note">${escapeHtml(t("typicalPriceIsNotTheCurrentLowestPriceAll"))}</p></details>`;
  }

  let closeActiveFilterDrawer = null;

  function openActiveFilterDrawer(root) {
    if (activeState.loading || batchBusy || window.innerWidth > 700 || closeActiveFilterDrawer) return;
    const details = root.querySelector("#smg-active-filters");
    if (!details) return;
    const host = details.parentElement, wasOpen = details.open;
    const opener = root.querySelector("#smg-filter-open");
    const drawer = document.createElement("dialog");
    drawer.className = "smg-filter-drawer";
    drawer.id = "smg-filter-drawer";
    drawer.setAttribute("aria-labelledby", "smg-filter-drawer-title");
    drawer.innerHTML = html`<div class="smg-filter-drawer-header"><h2 id="smg-filter-drawer-title">${escapeHtml(t("filters"))}</h2><button type="button" data-smg-drawer-close aria-label="${escapeHtml(t("close"))}">×</button></div><div class="smg-filter-drawer-body"></div><div class="smg-filter-drawer-footer"><p id="smg-filter-drawer-error" class="smg-active-error" role="status">${escapeHtml(activeState.filterError)}</p><button type="button" data-smg-drawer-close>${escapeHtml(t("done"))}</button></div>`;
    let closed = false;
    const onResize = () => { if (window.innerWidth > 700) close(false); };
    const close = (restoreFocus = true) => {
      if (closed) return;
      closed = true;
      closeActiveFilterDrawer = null;
      window.removeEventListener("resize", onResize);
      if (drawer.open && typeof drawer.close === "function") drawer.close();
      details.open = wasOpen;
      if (host.isConnected) host.append(details);
      drawer.remove();
      opener?.setAttribute("aria-expanded", "false");
      if (restoreFocus && opener?.isConnected && !opener.disabled) opener.focus({ preventScroll: true });
    };
    closeActiveFilterDrawer = close;
    details.open = true;
    drawer.querySelector(".smg-filter-drawer-body").append(details);
    root.append(drawer);
    opener?.setAttribute("aria-expanded", "true");
    drawer.querySelectorAll("[data-smg-drawer-close]").forEach(button => button.addEventListener("click", () => close()));
    drawer.addEventListener("cancel", event => { event.preventDefault(); close(); });
    drawer.addEventListener("close", () => close());
    drawer.addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); close(); } });
    drawer.addEventListener("click", event => {
      const rect = drawer.getBoundingClientRect();
      if (event.target === drawer && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) close();
    });
    window.addEventListener("resize", onResize);
    if (typeof drawer.showModal === "function") drawer.showModal();
    else drawer.setAttribute("open", "");
    drawer.querySelector("button").focus({ preventScroll: true });
  }

  function renderActivePanel(root = document.getElementById("smg-root"), resultsOnly = false) {
    if (!root || !isActiveListingsPage() || !/^\/market\/activelistings\/?$/.test(location.pathname)) return;
    if (!resultsOnly) closeActiveFilterDrawer?.(false);
    collectActiveGameLabels();
    for (const item of allOrders) item.game = activeState.gameLabels.get(String(item.appid)) || t("app", [item.appid]);
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const focus = focused ? { id: focused.id, start: focused.selectionStart, end: focused.selectionEnd } : null;
    const details = root.querySelector("#smg-active-filters");
    if (details) activeState.filtersOpen = details.open;
    activeState.filtered = filteredActiveOrders();
    activeState.rows = buildActiveRows(activeState.filtered);
    const labels = { idle: t("readyToLoad"), loading: t("loading"), complete: t("allListingsLoaded"), partial: t("partialDataVerificationNeeded"), error: t("loadingFailedDataIncomplete"), cancelled: t("cancelledDataIncomplete") };
    const prefix = activeState.loading ? t("listings1", [activeState.observedIds.size, activeState.total ?? "?"]) : t("listings1", [allOrders.length, activeState.total ?? "?"]);
    const rows = (activeState.loading ? [] : activeState.rows)
      .map((row, index) => {
        const item = row.items[0];
        const quantity = row.items.reduce((n, order) => n + order.amount, 0);
        const date =
          activeState.mode === "original"
            ? item.dateTime
            : tsToDateKey(row.oldest) === tsToDateKey(row.newest)
              ? tsToDateKey(row.oldest)
              : `${tsToDateKey(row.oldest)} ～ ${tsToDateKey(row.newest)}`;
        return html`<tr><td><input type="checkbox" data-smg-active-row="${index}" aria-label="${escapeHtml(t("select"))} ${escapeHtml(item.name)} ${row.items.length} ${escapeHtml(t("listings2"))}"></td>
        <td><div class="smg-item">${item.image ? `<img data-smg-image src="${escapeHtml(item.image)}" width="48" height="48" loading="lazy" decoding="async" alt="">` : ""}<div><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a><span data-smg-game-app="${escapeHtml(String(item.appid))}" data-smg-game-category="${escapeHtml(item.category)}">${escapeHtml(item.game)} · ${escapeHtml(item.category)}</span>${item.originGame ? `<span>${escapeHtml(item.originGame)}</span>` : ""}</div></div></td>
        <td class="smg-date smg-card-field smg-card-start" data-label="${escapeHtml(t("listedOn"))}"><span class="smg-cell-value">${escapeHtml(date)}<span class="smg-note">${escapeHtml(t("oldest"))} ${Math.max(0, Math.floor((Date.now() / 1000 - row.oldest) / 86400))} ${escapeHtml(t("days"))}</span></span></td>
        <td class="smg-money smg-card-field" data-label="${escapeHtml(t("askingPrice"))}"><span class="smg-cell-value">${escapeHtml(formatMoney(item.buyerCents))}<span class="smg-note">${escapeHtml(t("net"))} ${escapeHtml(formatMoney(item.sellerCents))}${escapeHtml(item.amount > 1 ? t("entireListing") : "")}</span></span></td>
        <td class="smg-money smg-card-field" data-label="${escapeHtml(t("quantity"))}"><span class="smg-cell-value">${row.items.length} ${escapeHtml(t("listings"))}${quantity !== row.items.length ? t("items3", [quantity]) : ""}<span class="smg-note">${escapeHtml(t("netTotal"))} ${escapeHtml(formatMoney(row.total))}</span></span></td>
        <td class="smg-money smg-card-field smg-card-end" data-label="${escapeHtml(t("typicalPrice"))}"><span class="smg-cell-value">${item.recentCents === null ? "—" : escapeHtml(formatMoney(item.recentCents))}<span class="smg-note">${escapeHtml(t("lowest"))} ${item.marketLowCents === null ? "—" : escapeHtml(formatMoney(item.marketLowCents))}</span></span></td>
        <td class="smg-row-actions"><button type="button" data-smg-action="delist" data-smg-scope="row" data-smg-active-index="${index}">${escapeHtml(t("remove"))}</button><button type="button" data-smg-action="relist" data-smg-scope="row" data-smg-active-index="${index}">${escapeHtml(t("relist"))}</button></td></tr>`;
      })
      .join("");
    const rendered = document.createElement("div");
    rendered.innerHTML = html`<div id="smg-panel" class="smg-active-manager"><div class="smg-header"><h2 class="smg-title">${escapeHtml(t("myActiveSellListings"))}</h2><span id="smg-active-load-status" role="status" aria-live="polite">${escapeHtml(labels[activeState.status])} · ${escapeHtml(prefix)}</span><div class="smg-load-actions"><button type="button" id="smg-active-load">${escapeHtml(activeState.offset && !activeState.dirty && activeState.status !== "complete" ? t("resumeLoading") : t("loadAll"))}</button><button type="button" id="smg-active-refresh">${escapeHtml(t("refreshData"))}</button><button type="button" id="smg-active-cancel-load" ${escapeHtml(activeState.loading ? "" : "hidden")}>${escapeHtml(t("cancelLoading"))}</button><button type="button" id="smg-toggle">${escapeHtml(panelCollapsed ? t("showEnhancedView") : t("hideEnhancedView"))}</button></div></div>
      <div class="smg-content" ${escapeHtml(panelCollapsed ? "hidden" : "")}><div class="smg-active-sticky"><div class="smg-toolbar smg-active-query"><div class="smg-modes" role="group" aria-label="${escapeHtml(t("listingDisplayMode"))}">${[
        ["item", t("byItem")],
        ["date", t("byDate")],
        ["original", t("original")],
      ]
        .map(([mode, label]) => `<button type="button" data-smg-active-mode="${mode}" aria-pressed="${mode === activeState.mode}">${escapeHtml(label)}</button>`)
        .join(
          "",
        )}</div><label class="smg-search">${escapeHtml(t("searchListings"))}<input id="smg-filter-query" data-smg-filter="query" type="search" placeholder="${escapeHtml(t("nameCategoryLevelCombineKeywordsWithSpaces"))}" value="${escapeHtml(activeState.filters.query)}"></label><label class="smg-sort">${escapeHtml(t("sort"))}<select id="smg-active-sort">${[
        ["newest", t("newestFirst")],
        ["oldest", t("oldestFirst")],
        ["count", t("mostListings")],
        ["total", t("highestNetTotal")],
        ["price", t("lowestUnitPrice")],
        ["name", t("itemName")],
      ]
        .map(([value, text]) => `<option value="${value}" ${escapeHtml(value === activeState.sort ? "selected" : "")}>${escapeHtml(text)}</option>`)
        .join("")}</select></label><button type="button" id="smg-filter-open" aria-haspopup="dialog" aria-expanded="false">${escapeHtml(t("filters"))}${escapeHtml(Object.entries(activeState.filters).some(([key,value]) => key !== "priceBasis" && value) ? t("active") : "")}</button></div>
      <div class="smg-active-filter-host">${renderActiveFilters()}</div><div class="smg-toolbar smg-active-selection"><div class="smg-selection-summary"><label class="smg-select-label"><input id="smg-select-all" type="checkbox">${escapeHtml(t("selectFilteredListings"))} ${activeState.filtered.length} ${escapeHtml(t("listings"))}</label><span id="smg-selection-count" role="status" aria-live="polite"></span><button type="button" id="smg-clear-selection">${escapeHtml(t("clearSelection"))}</button></div><div class="smg-selected-actions"><button type="button" id="smg-selected-delist" data-smg-action="delist" data-smg-scope="selected">${escapeHtml(t("removeSelected"))}</button><button type="button" id="smg-selected-relist" data-smg-action="relist" data-smg-scope="selected">${escapeHtml(t("relistSelected"))}</button></div><div class="smg-all-actions"><button type="button" data-smg-action="delist" data-smg-scope="filtered">${escapeHtml(t("removeFiltered"))}</button><button type="button" data-smg-action="relist" data-smg-scope="filtered">${escapeHtml(t("relistFiltered"))}</button></div></div>
      ${renderProgressSection()}<p class="smg-active-error" role="status">${escapeHtml(activeState.filterError || activeState.error)}</p><p id="smg-active-batch-result" role="status" class="smg-note" ${escapeHtml(activeState.batchResult ? "" : "hidden")}>${escapeHtml(activeState.batchResult)}</p></div><div class="smg-totals">${escapeHtml(t("matched"))} ${activeState.filtered.length} ${escapeHtml(t("listings3"))} ${new Set(activeState.filtered.map(activeProductKey)).size} ${escapeHtml(t("productsSellerNetTotal"))} <strong>${escapeHtml(formatMoney(activeState.filtered.reduce((n, item) => n + item.sellerCents, 0)))}</strong><span>${activeState.loadedAt ? t("lastScanFinishedAt", [escapeHtml(activeState.loadedAt)]) : t("totalsIncludeOnlyLoadedData")}${activeState.excluded ? t("excludedNonActiveListings", [activeState.excluded]) : ""}</span></div>
      ${activeState.mode === "original" ? html`<p class="smg-note">${escapeHtml(t("originalItemByItemLayoutAllLoadedListingsAre"))}</p>` : ""}<div class="smg-table-wrap" aria-busy="${activeState.loading}">${activeState.loading ? html`<div class="smg-list-loading"><span class="smg-spinner" aria-hidden="true"></span><span id="smg-active-list-loading">${escapeHtml(t("loadingListings", [activeState.observedIds.size, activeState.total ?? "?"]))}</span></div>` : html`<table class="smg-table" lang="${uiLocale}" style="--smg-card-key-width:${escapeHtml(LANGUAGE.cardKeyWidth)}"><thead><tr><th scope="col">${escapeHtml(t("select"))}</th><th scope="col">${escapeHtml(t("name"))}</th><th scope="col">${escapeHtml(t("listedOn"))}</th><th scope="col">${escapeHtml(t("askingPrice"))}</th><th scope="col">${escapeHtml(t("quantity"))}</th><th scope="col">${escapeHtml(t("typicalPrice"))}</th><th scope="col">${escapeHtml(t("actions"))}</th></tr></thead><tbody>${rows || html`<tr><td colspan="7">${escapeHtml(t("noLoadedListingsMatchYourFilters"))}</td></tr>`}</tbody></table>`}</div></div></div>`;
    if (resultsOnly && root.querySelector("#smg-panel")) {
      // number 输入框不支持选区恢复；保留真实筛选节点，只替换结果区域。
      for (const selector of [".smg-totals", ".smg-table-wrap"]) {
        root.querySelector(selector).replaceWith(rendered.querySelector(selector));
      }
      for (const selector of [".smg-active-error", "#smg-active-filters summary", "#smg-filter-open"]) {
        root.querySelector(selector).textContent = rendered.querySelector(selector).textContent;
      }
      const drawerError = root.querySelector("#smg-filter-drawer-error");
      if (drawerError) drawerError.textContent = activeState.filterError;
      const selectLabel = root.querySelector(".smg-select-label");
      selectLabel.lastChild.textContent = t("selectAllFilteredListings", [activeState.filtered.length]);
      updateActiveSelection();
      return;
    }
    root.replaceChildren(...rendered.childNodes);
    const loading = activeState.loading;
    root.querySelector("#smg-active-load").disabled = loading || batchBusy || activeState.status === "complete";
    root.querySelector("#smg-active-refresh").disabled = loading || batchBusy;
    if (batchBusy || loading)
      root.querySelectorAll(batchBusy ? "button, input, select" : ".smg-content button, .smg-content input, .smg-content select").forEach((control) => {
        control.disabled = true;
      });
    updateActiveSelection();
    hideActiveNativeContent();
    if (focus?.id) {
      const field = document.getElementById(focus.id);
      if (field && !field.disabled) {
        field.focus({ preventScroll: true });
        if (focus.start !== null && ["text", "search"].includes(field.type)) field.setSelectionRange(focus.start, focus.end);
      }
    }
  }

  function updateActiveSelection() {
    const root = document.getElementById("smg-root");
    if (!root) return;
    const filteredIds = new Set(activeState.filtered.map((item) => item.listingid));
    const selected = getSelectedOrders(),
      hidden = selected.filter((item) => !filteredIds.has(item.listingid)).length;
    const label = root.querySelector("#smg-selection-count");
    if (label) label.textContent = t("selected1", [selected.length, hidden ? t("outsideCurrentFilters", [hidden]) : ""]);
    const sync = (box, items) => {
      const count = items.filter((item) => selectedIds.has(item.listingid)).length;
      box.checked = items.length > 0 && count === items.length;
      box.indeterminate = count > 0 && count < items.length;
      box.disabled = batchBusy || activeState.loading || !items.length;
    };
    const all = root.querySelector("#smg-select-all");
    if (all) sync(all, activeState.filtered);
    root.querySelectorAll("[data-smg-active-row]").forEach((box) => sync(box, activeState.rows[Number(box.dataset.smgActiveRow)].items));
    root.querySelectorAll("[data-smg-action]").forEach((button) => {
      const scope = button.dataset.smgScope;
      button.disabled = batchBusy || activeState.loading || (scope === "selected" ? !selected.length : !activeState.filtered.length);
    });
    const clear = root.querySelector("#smg-clear-selection");
    if (clear) clear.disabled = batchBusy || activeState.loading || !selectedIds.size;
  }

  function bindActiveRoot(root) {
    // Image errors do not bubble. One CDN fallback per image; never retry in a loop.
    root.addEventListener("error", (event) => {
      const image = event.target;
      if (!image.matches?.("img[data-smg-image]")) return;
      const url = new URL(image.src);
      if (!image.dataset.smgImageRetried && url.hostname === "community.fastly.steamstatic.com") {
        image.dataset.smgImageRetried = "1";
        url.hostname = "community.akamai.steamstatic.com";
        image.src = url.href;
      } else {
        image.style.visibility = "hidden";
      }
    }, true);
    const composingFields = new WeakSet();
    const applyTextFilter = (field) => {
      if (activeState.loading || batchBusy || field.disabled) return;
      if (field.dataset.smgFilter && field.tagName === "INPUT") {
        activeState.filters[field.dataset.smgFilter] = field.value;
        renderActivePanel(undefined, true);
      }
    };
    root.addEventListener("compositionstart", (event) => {
      if (event.target.matches("input[data-smg-filter]")) composingFields.add(event.target);
    });
    root.addEventListener("compositionend", (event) => {
      const field = event.target;
      if (!field.matches("input[data-smg-filter]")) return;
      composingFields.delete(field);
      applyTextFilter(field);
    });
    root.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      if (activeState.loading && button.closest(".smg-content")) return;
      if (button.id === "smg-filter-open") openActiveFilterDrawer(root);
      else if (button.dataset.smgActiveMode) {
        activeState.mode = button.dataset.smgActiveMode;
        GM_setValue("activeViewMode", activeState.mode);
        renderActivePanel();
      } else if (button.dataset.smgAction) {
        const items = activeState.rows[Number(button.dataset.smgActiveIndex)]?.items;
        runActiveBatch(button.dataset.smgAction, button.dataset.smgScope, items);
      } else if (button.id === "smg-active-load") loadActiveListings(false);
      else if (button.id === "smg-active-refresh") loadActiveListings(true);
      else if (button.id === "smg-active-cancel-load") activeState.controller?.abort();
      else if (button.id === "smg-toggle") {
        panelCollapsed = !panelCollapsed;
        renderActivePanel();
      } else if (button.id === "smg-clear-selection") {
        selectedIds.clear();
        updateActiveSelection();
      } else if (button.id === "smg-filter-clear") {
        Object.keys(activeState.filters).forEach((key) => {
          activeState.filters[key] = key === "priceBasis" ? "buyer" : "";
        });
        root.querySelectorAll("[data-smg-filter]").forEach(field => { field.value = activeState.filters[field.dataset.smgFilter]; });
        renderActivePanel(undefined, true);
      }
    });
    root.addEventListener("input", (event) => {
      const field = event.target;
      // 组词期间重建 input 会终止输入法，即使随后 focus() 也无法恢复候选框。
      if (event.isComposing || composingFields.has(field)) return;
      applyTextFilter(field);
    });
    root.addEventListener("change", (event) => {
      const field = event.target;
      if (activeState.loading || batchBusy || field.disabled) return;
      if (field.id === "smg-select-all") setItemsSelected(activeState.filtered, field.checked);
      else if (field.dataset.smgActiveRow !== undefined) setItemsSelected(activeState.rows[Number(field.dataset.smgActiveRow)].items, field.checked);
      else if (field.dataset.smgFilter && field.tagName === "SELECT") {
        activeState.filters[field.dataset.smgFilter] = field.value;
        renderActivePanel(undefined, true);
      } else if (field.id === "smg-active-sort") {
        activeState.sort = field.value;
        renderActivePanel();
      }
      updateActiveSelection();
    });
  }

  function showActivePricePlan(items) {
    const groups = new Map();
    for (const item of items) {
      if (item.amount !== 1 || !/^\d+$/.test(item.assetid) || !/^\d+$/.test(item.contextid) || !item.classid || item.publisherRate === null || item.pendingPriceChange) {
        throw new Error(t("assetDataFeesOrListingStatusDoNotSupport", [item.name]));
      }
      const key = `${activeProductKey(item)}:${item.publisherRate}`;
      if (!groups.has(key)) groups.set(key, { items: [], publisherRate: item.publisherRate });
      groups.get(key).items.push(item);
    }
    const plans = [...groups.values()];
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "smg-confirm-overlay";
      overlay.innerHTML = html`<div class="smg-confirm-box smg-price-plan smg-reprice-dialog"><div class="smg-confirm-title">${escapeHtml(t("relistSetPricesPerProduct"))}</div><div class="smg-confirm-body"><p>${escapeHtml(t("total"))} ${items.length} ${escapeHtml(t("listings3"))} ${plans.length} ${escapeHtml(t("productGroupsSetEachGroupSPriceParenthesesShow"))}</p><div class="smg-table-wrap"><table class="smg-plan-table"><thead><tr><th>${escapeHtml(t("productQuantity"))}</th><th>${escapeHtml(t("youReceive1"))}</th><th>${escapeHtml(t("buyerPays"))}</th><th>${escapeHtml(t("netTotal"))}</th></tr></thead><tbody>${plans
        .map((plan, index) => {
          const first = plan.items[0],
            prices = plan.items.map((item) => item.buyerCents);
          return html`<tr><td class="smg-plan-product">${escapeHtml(first.name)}<span class="smg-note">${plan.items.length} ${escapeHtml(t("listings4"))}${escapeHtml(formatMoney(Math.min(...prices)))} ～ ${escapeHtml(formatMoney(Math.max(...prices)))}）</span></td><td><label><span class="smg-plan-field-label">${escapeHtml(t("youReceive1"))}</span><input type="text" inputmode="decimal" data-plan="${index}" data-price-side="seller" aria-label="${escapeHtml(first.name)} ${escapeHtml(t("youReceive1"))}"></label></td><td><label><span class="smg-plan-field-label">${escapeHtml(t("buyerPays"))}</span><input type="text" inputmode="decimal" data-plan="${index}" data-price-side="buyer" aria-label="${escapeHtml(first.name)} ${escapeHtml(t("buyerPays"))}"></label></td><td class="smg-plan-total"><span class="smg-plan-field-label">${escapeHtml(t("netTotal"))}</span><span data-plan-total="${index}">—</span></td></tr>`;
        })
        .join(
          "",
        )}</tbody></table></div><p id="smg-plan-error" class="smg-active-error" role="status"></p></div><div class="smg-confirm-actions"><button type="button" class="smg-confirm-btn smg-confirm-cancel" data-plan-cancel>${escapeHtml(t("cancel"))}</button><button type="button" class="smg-confirm-btn smg-confirm-blue" data-plan-ok>${escapeHtml(t("previewConfirm"))}</button></div></div>`;
      const finish = (result) => {
        overlay.remove();
        resolve(result);
      };
      configureDialog(overlay, t("setRelistingPricesPerProduct"), () => finish(null));
      const parse = (value) => (/^[\d.,\s]+$/.test(value) ? parseAmount(value) : 0);
      overlay.addEventListener("input", (event) => {
        const input = event.target;
        if (!input.dataset.priceSide) return;
        const index = Number(input.dataset.plan),
          plan = plans[index],
          item = plan.items[0];
        const amount = parse(input.value);
        const seller = input.dataset.priceSide === "seller" ? amount : calcReceivedFromTotal(amount, item.appid, plan.publisherRate);
        const other = overlay.querySelector(`[data-plan="${index}"][data-price-side="${input.dataset.priceSide === "seller" ? "buyer" : "seller"}"]`);
        const otherAmount = input.dataset.priceSide === "seller" ? calcBuyerTotal(seller, item.appid, plan.publisherRate).total : seller;
        other.value = seller > 0 ? (otherAmount / getCurrencyMeta().unit).toFixed(getCurrencyMeta().decimals) : "";
        overlay.querySelector(`[data-plan-total="${index}"]`).textContent = seller > 0 ? formatMoney(seller * plan.items.length) : "—";
      });
      overlay.querySelector("[data-plan-cancel]").addEventListener("click", () => finish(null));
      overlay.querySelector("[data-plan-ok]").addEventListener("click", () => {
        for (let index = 0; index < plans.length; index++) {
          const plan = plans[index];
          const input = overlay.querySelector(`[data-plan="${index}"][data-price-side="seller"]`);
          const amount = parse(input.value);
          if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(amount * plan.items.length)) {
            overlay.querySelector("#smg-plan-error").textContent = t("enterAValidNewNetPriceForEveryGroup");
            input.focus();
            return;
          }
          plan.receivedCents = amount;
          plan.buyerCents = calcBuyerTotal(amount, plan.items[0].appid, plan.publisherRate).total;
        }
        finish(plans);
      });
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) finish(null);
      });
      document.body.appendChild(overlay);
      overlay.querySelector("input").focus();
    });
  }

  async function runActiveBatch(action, scope, rowItems) {
    if (!/^\/market\/activelistings\/?$/.test(location.pathname)) return;
    if (batchBusy || activeState.loading) {
      showToast(t("waitForOrCancelTheCurrentLoadingBatchOperation"), "smg-error");
      return;
    }
    batchBusy = true;
    activeState.batchResult = "";
    setAllBatchButtonsDisabled(true);
    let executed = false;
    try {
      const items = (
        scope === "selected" ? getSelectedOrders() : scope === "filtered" ? activeState.filtered.slice() : (rowItems || []).filter((item) => allOrders.includes(item))
      ).sort((a, b) => b.rtListed - a.rtListed);
      if (!items.length) throw new Error(t("selectListingsFirst"));
      const plans = action === "relist" ? await showActivePricePlan(items) : null;
      if (action === "relist" && !plans) {
        showToast(t("cancelled"));
        return;
      }
      const label = action === "relist" ? t("relist") : t("remove");
      const hidden = items.filter((item) => !activeState.filtered.includes(item)).length;
      const planMessage = plans
        ? plans
            .map(
              (plan) =>
                t("listingsNetPerItemBuyerPays", [escapeHtml(plan.items[0].name), plan.items.length, escapeHtml(formatMoney(plan.receivedCents)), escapeHtml(formatMoney(plan.buyerCents))]),
            )
            .join("<br>") + html`<br><strong>${escapeHtml(t("estimatedNetTotal"))} ${escapeHtml(formatMoney(plans.reduce((n, plan) => n + plan.receivedCents * plan.items.length, 0)))}</strong>`
        : "";
      const confirmed = await showConfirmDialog(
        html`${escapeHtml(t("youAreAboutTo"))}${escapeHtml(label)}${escapeHtml(scope === "filtered" ? t("loadedFiltered") : t("selected2"))} <strong>${items.length}</strong> ${escapeHtml(t("listings2"))}${hidden ? t("outsideCurrentFilters1", [hidden]) : ""}。<br>${activeState.status !== "complete" ? html`${escapeHtml(t("theListIsIncompleteOnlyTheLoadedRecordsSpecified"))}<br>` : ""}${planMessage}`,
        { title: t("confirm", [label]), okText: t("confirm", [label]), action },
      );
      if (!confirmed) {
        showToast(t("cancelled"));
        return;
      }
      if (!/^\/market\/activelistings\/?$/.test(location.pathname)) throw new Error(t("pageChangedUnstartedOperationsWereCancelled"));
      const sessionid = action === "relist" ? await resolveSessionId() : "";
      if (action === "relist" && !sessionid) throw new Error(t("couldNotObtainASessionId"));
      executed = true;
      if (action === "delist") await executeDelist(items);
      else {
        const totals = { success: 0, delistFailed: 0, relistFailed: 0, pending: 0 };
        const usedByContext = new Map();
        let offset = 0,
          lastMessage = "";
        for (const plan of plans) {
          const item = plan.items[0];
          const contextKey = `${item.appid}:${item.contextid}`;
          if (!usedByContext.has(contextKey)) usedByContext.set(contextKey, new Set());
          const usedAssetIds = usedByContext.get(contextKey);
          const result = await executeRelist(plan.items, sessionid, item.appid, item.contextid, plan.receivedCents, plan.buyerCents, {
            silent: true,
            strictAssetMatch: true,
            usedAssetIds,
            progressOffset: offset,
            progressTotal: items.length,
          });
          Object.keys(totals).forEach((key) => {
            totals[key] += result[key];
          });
          lastMessage = result.lastMessage || lastMessage;
          offset += plan.items.length;
        }
        let message = t("relistingCompleteListingsSucceeded", [totals.success]);
        if (totals.delistFailed) message += t("notProcessedRemovalFailed", [totals.delistFailed]);
        if (totals.relistFailed) message += t("listingFailuresItemsReturnedToInventory", [totals.relistFailed]);
        if (totals.pending) message += t("pendingVerificationConfirmation", [totals.pending]);
        if (lastMessage) message += `：${lastMessage}`;
        activeState.batchResult = message;
        showToast(message, totals.delistFailed || totals.relistFailed || totals.pending ? "smg-error" : "smg-ok");
      }
    } catch (error) {
      console.warn("[SMG] Active batch:", error);
      activeState.batchResult = error.message || t("operationFailedRefreshToVerify");
      showToast(error.message || t("operationFailedRefreshToVerify"), "smg-error");
    } finally {
      batchBusy = false;
      activeState.ensureRoute?.();
      batchProgress = "";
      batchPercent = 0;
      if (executed) {
        activeState.dirty = true;
        activeState.status = "partial";
        activeState.error = t("localResultsUpdatedRefreshToVerifyServerStateBefore");
      }
      renderActivePanel();
    }
  }

  function mountActivePanel() {
    if (!isActiveListingsPage()) return false;
    collectActiveGameLabels();
    const grid = findActiveSourceGrid();
    const nav = findActiveNavigation();
    const target = nav || grid;
    if (!target?.parentElement) return false;
    hideActiveNativeContent(grid, nav);
    const existing = document.getElementById("smg-root");
    const parent = target.parentElement;
    const before = nav ? nav.nextSibling : grid;
    if (existing) {
      // Keep the same inputs and selection when hydration replaces native nodes.
      if (existing.parentElement !== parent || (nav ? nav.nextSibling !== existing : existing.nextSibling !== grid)) {
        parent.insertBefore(existing, before);
      }
      return true;
    }
    const root = document.createElement("section");
    root.id = "smg-root";
    root.className = "smg-active-root";
    root.setAttribute("aria-label", t("sellListingGroupingAndFilters"));
    renderActivePanel(root);
    parent.insertBefore(root, before);
    bindActiveRoot(root);
    updateActiveSelection();
    updateBackToTop();
    return true;
  }

  function initActiveListings() {
    if (activeState.observer) return;
    let started = false;
    let wasActive = false;
    const ensure = () => {
      updateBackToTop();
      if (!isActiveListingsPage()) {
        if (!wasActive) return;
        wasActive = false;
        started = false;
        closeActiveFilterDrawer?.(false);
        activeState.controller?.abort();
        activeState.namesController?.abort();
        activeState.controller = null;
        activeState.loading = false;
        document.querySelector("#smg-root.smg-active-root")?.remove();
        restoreActiveNativeContent();
        document.querySelectorAll(".smg-confirm-overlay").forEach((overlay) => overlay.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
        return;
      }
      if (!wasActive) {
        // Never replace transaction state while an already-confirmed batch is running.
        if (batchBusy) return;
        reinjectObserver?.disconnect();
        reinjectObserver = null;
        reinjectScheduled = false;
        document.querySelector("#smg-root:not(.smg-active-root)")?.remove();
        document.querySelectorAll(".smg-native-grid, .smg-native-sell-part, .smg-native-sell-row").forEach((node) => {
          node.hidden = false;
          node.classList.remove("smg-native-grid", "smg-native-sell-part", "smg-native-sell-row");
        });
        document.querySelectorAll(".smg-native-select").forEach((node) => node.remove());
        const buyCard = document.getElementById("smg-buy-root");
        if (buyCard) { buyCard.before(...buyCard.childNodes); buyCard.remove(); }
        allOrders = [];
        grouped = null;
        nativeBindings.clear();
        nativeSnapshots = [];
        nativeGrid = null;
        selectedIds.clear();
        panelCollapsed = false;
        currencyMeta = null;
        _walletInfoCache = null;
        activeState.currencyId = null;
        batchProgress = "";
        batchPercent = 0;
        wasActive = true;
      }
      if (!isActiveListingsPage() || !mountActivePanel()) return;
      if (!started) {
        started = true;
        loadActiveListings(true);
      }
    };
    const scheduleEnsure = () => {
      if (activeState.scheduled) return;
      activeState.scheduled = true;
      queueMicrotask(() => {
        activeState.scheduled = false;
        ensure();
      });
    };
    activeState.ensureRoute = scheduleEnsure;
    let observedPath = location.pathname;
    activeState.observer = new MutationObserver((records) => {
      const changedRoute = observedPath !== location.pathname;
      observedPath = location.pathname;
      const relevant = records.filter((record) => record.type !== "attributes" || activeNativeVisibility.has(record.target));
      if (!changedRoute && (!relevant.length || relevant.every((record) => record.target.closest?.("#smg-root, .smg-confirm-overlay, .smg-toast-container")))) return;
      scheduleEnsure();
    });
    activeState.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    for (const event of ["popstate", "urlchange", "pageshow"]) window.addEventListener(event, scheduleEnsure);
    // Some managers do not emit urlchange; DOM observation also covers Steam's Navigation API.
    const pageHistory = unsafeWindow.history || window.history;
    for (const method of ["pushState", "replaceState"]) {
      const original = pageHistory[method];
      try {
        pageHistory[method] = function (...args) {
          const result = Reflect.apply(original, this, args);
          scheduleEnsure();
          return result;
        };
      } catch { /* DOM/popstate observation remains available when history is not writable. */ }
    }
    ensure();
  }

  let updateBackToTop = () => {};
  let backToTopButton = null;
  function initBackToTop() {
    if (backToTopButton) { updateBackToTop(); return; }
    const button = document.createElement("button");
    backToTopButton = button;
    button.id = "smg-back-to-top";
    button.type = "button";
    button.textContent = `↑ ${t("backToTop")}`;
    button.setAttribute("aria-label", t("backToTop"));
    button.hidden = true;
    document.body.append(button);
    // Steam layouts may scroll a content wrapper instead of the window.
    // Only listing ancestors count: scrolling a filter or dialog is unrelated.
    const scrollContainers = () => {
      const containers = new Set([document.scrollingElement, document.documentElement, document.body]);
      for (let node = document.getElementById("smg-root")?.parentElement; node; node = node.parentElement) {
        if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY)) containers.add(node);
      }
      return [...containers].filter(Boolean);
    };
    updateBackToTop = () => {
      if (!button.isConnected) document.body.append(button);
      const supported = /^\/market\/(?:activelistings\/?$|listings\/)/.test(location.pathname);
      const top = Math.max(window.scrollY || 0, ...scrollContainers().map(node => node.scrollTop || 0));
      button.hidden = !supported || !document.getElementById("smg-root") || top < 300;
    };
    let scheduled = false;
    const scheduleUpdate = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; updateBackToTop(); });
    };
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    document.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("popstate", updateBackToTop);
    button.addEventListener("click", () => {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const options = { top:0, left:0, behavior:reduceMotion ? "instant" : "smooth" };
      for (const node of scrollContainers()) {
        if (node.scrollTop > 0) {
          if (typeof node.scrollTo === "function") node.scrollTo(options);
          else node.scrollTop = 0;
        }
      }
      window.scrollTo(options);
    });
    updateBackToTop();
  }

  function main() {
    initBackToTop();
    initActiveListings();
    if (isActiveListingsPage()) {
      return;
    }
    if (!/^\/market\/listings\//.test(location.pathname)) return;
    const detailPath = location.pathname;
    console.log("[SMG] Script started on", location.href);
    showLoading();

    // [OPT] 数据预提取：不依赖 DOM，立即开始
    allOrders = extractOrders();
    if (!allOrders || allOrders.length <= CONFIG.minOrders) {
      console.log(`[SMG] Skipping: only ${allOrders?.length || 0} orders (minimum ${CONFIG.minOrders})`);
      hideLoading();
      return;
    }
    // [OPT] 货币一次性解析（订单数据已就绪，符号推断可用）：后续格式化/解析/费用计算共用
    nativeSnapshots = allOrders.map((item) => ({ item, dateKey: item.dateKey, buyerPrice: item.buyerPrice }));
    resolveCurrency();
    grouped = groupOrders(allOrders);
    console.log(`[SMG] Pre-grouped into ${grouped.length} date groups`);

    let targetEl = findTargetElement();
    if (targetEl) {
      console.log("[SMG] Target element found immediately");
      proceed(targetEl);
      return;
    }

    // [OPT] 主动轮询 + MutationObserver 双保险
    console.log("[SMG] Target element not found, polling + observing...");
    let found = false;
    let pollCount = 0;

    function onFound(el) {
      if (found || location.pathname !== detailPath) return;
      found = true;
      if (waitObs) waitObs.disconnect();
      console.log("[SMG] Target element found");
      proceed(el);
    }

    // 递归 setTimeout 实现退避轮询
    function poll() {
      if (found || location.pathname !== detailPath) { waitObs?.disconnect(); return; }
      pollCount++;
      const target = findTargetElement();
      if (target) {
        onFound(target);
        return;
      }
      // 退避策略：前10次50ms，之后200ms，超过30次停止轮询仅靠Observer
      if (pollCount >= 30) return;
      const delay = pollCount <= 10 ? 50 : 200;
      setTimeout(poll, delay);
    }
    setTimeout(poll, 50);

    // [OPT] MutationObserver 缩小范围：只监听 body 直接子节点
    const waitObs = new MutationObserver(() => {
      const target = findTargetElement();
      if (target) onFound(target);
    });
    waitObs.observe(document.body, { childList: true, subtree: false });

    // 超时清理
    setTimeout(() => {
      if (!found) {
        if (waitObs) waitObs.disconnect();
        console.warn("[SMG] Target element not found after timeout");
        hideLoading();
      }
    }, 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
