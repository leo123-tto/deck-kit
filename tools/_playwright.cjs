/* 找 Playwright：先看环境变量 PLAYWRIGHT_DIR（指到某个 node_modules/playwright），再找仓库自己 npm install 装的。
   只用 Playwright 自带的 Chromium（npx playwright install chromium），不碰本机装的 Google Chrome。 */
module.exports = function () {
  const tries = [process.env.PLAYWRIGHT_DIR, 'playwright'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } }
  console.error('找不到 Playwright。在 deck-kit 目录下跑：npm install && npx playwright install chromium\n或者设环境变量 PLAYWRIGHT_DIR 指到已有的 node_modules/playwright。');
  process.exit(3);
};
