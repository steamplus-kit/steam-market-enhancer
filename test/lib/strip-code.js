/**
 * 兼容壳：实现已上收到 `shared/test/_strip-code.js`（2026-11-22 第二个消费方加入后）。
 *
 * 保留本文件是因为历史守卫（`verify-static-guards.js` / `test-strict-mode-static.js`）都按
 * `./lib/strip-code.js` 引入 —— 改成 re-export 后两者零改动，且全仓只有一份扫描实现。
 * 新代码请直接 require shared 那份，不要在这里加逻辑。
 */
'use strict';

module.exports = require('../../shared/test/_strip-code.js');
