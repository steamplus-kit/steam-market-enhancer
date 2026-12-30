# Steam Market Listings Group

> **第三方脚本归档** —— 由原作者 **RayRoad** 独立维护，本仓库**不接管**其功能开发。

| 项 | 值 |
|---|---|
| 脚本 | `steam-market-listings-group.user.js` |
| `@name` | Steam Market Listings Group |
| `@version` | 3.2.9 |
| `@author` | RayRoad |
| `@license` | MIT |
| 上游 | https://update.greasyfork.org/scripts/590179/Steam%20Market%20Listings%20Group.user.js |
| 更新源 | Greasyfork 590179（脚本内自带 `@updateURL` / `@downloadURL`，油猴可自动跟版） |
| 主页 | https://keylol.com/t1056455-1-1（接口变动记录：https://keylol.com/t1057571-1-1） |

## 为什么要归档到这里

`steam-market-enhancer`（本仓主力脚本）在 **v2.14.0 ~ v2.15.0** 期间借鉴过本脚本的
「挂单管理」能力面，做了一个内联副本（按物品/日期聚合视图、组合筛选与排序分页、
批量改价/下架、分别定价重挂、严格回库核对、同款最低价与通常价格、市场排名、CSV 导出）。

**原作者要求单独维护** —— 继续在本仓内联一份副本等于替原作者维护分叉，
双方实现都会漂移，且这份副本已经不再跟上游同步。因此：

- **v3.0.0 起**，`steam-market-enhancer` 已把挂单管理浮窗**整体移除**（模块 + 入口 + 设置项）；
- 本脚本作为**上游原件**归档在本目录，供需要该能力的用户直接安装；
- 本仓**不**在其基础上做二次开发，也不承诺跟进上游版本。

## 安装

直接用油猴 / ScriptCat 安装上游脚本即可：

```
https://greasyfork.org/scripts/590179/steam-market-listings-group
```

本目录下的 `.user.js` 是**归档副本**，与上游逐字节一致（脚本内自带 `@updateURL` /
`@downloadURL` 指向上游 Greasyfork，行为与上游相同，油猴可自动跟版）。

## 能力边界（与本仓市场增强的分工）

| 需求 | 用哪个 |
|---|---|
| 挂单聚合视图 / 组合筛选 / 分页 / 分别定价重挂 / 严格回库核对 / CSV 导出 | **本脚本**（RayRoad） |
| 上架汇总 / 超价·低价检测 / 一键改价重挂 / 批量下架 / 批量取消求购单 / 我的挂单市场排名 | `steam-market-enhancer` |
| 订单深度 / 价格历史 / 盘口比价 / 库存价格标签 / 交易记录分析 | `steam-market-enhancer` |

两个脚本的 `@match` 有重叠（都命中 `steamcommunity.com/market/listings/*`），
但功能互补，可同时安装。

## 更新方式

上游发新版时：

```bash
curl -sL "https://update.greasyfork.org/scripts/590179/Steam%20Market%20Listings%20Group.user.js" \
  -o vendor/steam-market-listings-group/steam-market-listings-group.user.js
```

再提交即可（上游脚本已自带指向自己的 `@updateURL` / `@downloadURL`）。
