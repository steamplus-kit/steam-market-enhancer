#!/usr/bin/env node
/**
 * 生成「悠悠有品在售列表」测试夹具 —— 从真实响应脱敏而来。
 *
 * 为什么要脱敏：真实响应 `CommodityList[]` 里带**卖家的个人信息**
 *   （UserId / UserNickName / UserAvatar / SteamId / CommodityNo / Id）。
 *   这是第三方平台的用户 PII，**不能**进公开仓库的夹具。
 *   本脚本把这些字段整条抹掉，只保留脚本真正会读的字段。
 *
 * 用法：
 *   node test/gen-ratio-fixture.js <原始响应.json> <输出夹具.json>
 *
 * 原始响应怎么来的（2026-11-11 实测，匿名可用）：
 *   curl -s -X POST 'https://api.youpin898.com/api/homepage/es/commodity/GetCsGoPagedList' \
 *     -H 'Content-Type: application/json' \
 *     -H 'Origin: https://www.youpin898.com' \
 *     -H 'Referer: https://www.youpin898.com/' \
 *     -d '{"listSortType":1,"listType":10,"pageIndex":1,"pageSize":10,"sortType":1,"templateId":"1414"}'
 *
 * templateId=1414 = AK-47 | Redline (Field-Tested)（久经沙场）
 */

'use strict';

const fs = require('fs');
const path = require('path');

const PII_FIELDS = [
    'UserId', 'UserNickName', 'UserAvatar', 'SteamId', 'CommodityNo',
    'OldUserId', 'NameTags', 'Stickers', 'Id',
];

/** 抹掉一行商品上的 PII 与用户态字段 */
function sanitizeRow(row) {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
        if (PII_FIELDS.includes(k)) continue;
        if (k === 'IsFavorite' || k === 'OpenSublet' || k === 'OpenNewOrder') continue;
        out[k] = v;
    }
    return out;
}

function sanitize(src) {
    const d = src.Data || {};
    const ti = {};
    for (const [k, v] of Object.entries(d.TemplateInfo || {})) {
        if (PII_FIELDS.includes(k)) continue;
        if (k === 'IsFavorite' || k === 'IconUrl' || k === 'IconUrlLarge') continue;
        ti[k] = v;
    }
    return {
        Code: src.Code,
        Msg: src.Msg,
        TotalCount: src.TotalCount,
        HasNext: src.HasNext,
        Data: {
            CommodityList: (d.CommodityList || []).map(sanitizeRow),
            Filters: d.Filters || [],
            TemplateInfo: ti,
        },
    };
}

function main() {
    const [, , inPath, outPath] = process.argv;
    if (!inPath || !outPath) {
        console.error('用法: node test/gen-ratio-fixture.js <原始响应.json> <输出夹具.json>');
        process.exit(2);
    }
    const raw = JSON.parse(fs.readFileSync(inPath, 'utf8'));
    const clean = sanitize(raw);

    // 自检：脱敏后不允许再出现任何 PII 字段名
    const text = JSON.stringify(clean);
    const leaked = PII_FIELDS.filter((f) => new RegExp('"' + f + '"').test(text));
    if (leaked.length) {
        console.error('FAIL 脱敏后仍残留 PII 字段: ' + leaked.join(', '));
        process.exit(1);
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(clean, null, 2) + '\n', 'utf8');
    console.log('已生成夹具: ' + outPath
        + '（rows=' + clean.Data.CommodityList.length
        + ', OnSaleCount=' + clean.Data.TemplateInfo.OnSaleCount
        + ', SteamPrice=' + clean.Data.TemplateInfo.SteamPrice + '）');
}

// 只有直接命令行执行时才跑 main() —— 被 require 时只导出纯函数，
// 否则守卫 require 本文件会触发一次 process.exit，把守卫的退出码顶掉。
if (require.main === module) main();

module.exports = { sanitize, PII_FIELDS };
