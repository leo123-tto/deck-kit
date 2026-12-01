#!/usr/bin/env node
/* deck-kit · 逐页截图：node shots.cjs <ppt/index.html> <输出目录> [宽 高]
   用 ?static=1 打开：分步的层全部出齐、入场动效跳过、动态背景停在固定的一帧，所以每次截出来都一样。 */
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium } = require('./_playwright.cjs')();
const [file, out, w = '1600', h = '900'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', e => console.log('报错：' + e));
  await p.goto('file://' + encodeURI(path.resolve(file)) + '?static=1'); await p.waitForTimeout(1200);
  await p.addStyleTag({ content: '#hint{display:none!important}' });
  const ids = await p.evaluate(() => [...document.querySelectorAll('#deck > .slide')].map(s => s.dataset.slideId));
  for (let i = 0; i < ids.length; i++) {
    await p.evaluate(i => go(i, { force: true }), i); await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(out, String(i + 1).padStart(2, '0') + '_' + ids[i] + '.png') });
  }
  await b.close(); console.log(ids.length + ' 页 → ' + out);
})();
