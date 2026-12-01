#!/usr/bin/env node
/* deck-kit · 动态背景的性能实测和录屏：node perf.cjs <ppt/index.html> [--record <输出.mp4>]
   有界面的 Chromium（走显卡），1920×1080。每页分别测「背景开 / 背景关」：页面帧率、每帧绘制耗时、Chromium 全部进程的 CPU 占用。 */
const path = require('path'), fs = require('fs'), os = require('os'), { execSync, execFileSync } = require('child_process');
const { chromium } = require('./_playwright.cjs')();
const args = process.argv.slice(2), file = path.resolve(args[0]);
const rec = args.includes('--record') ? path.resolve(args[args.indexOf('--record') + 1]) : null;
const URL = 'file://' + encodeURI(file);
const cpu = () => { try { return execSync("ps -axo %cpu,command | grep -i 'ms-playwright/chromium' | grep -v grep | awk '{s+=$1} END {print s}'").toString().trim(); } catch (e) { return '?'; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function measure(p, secs) {
  await p.evaluate(() => { window.__f = 0; (function t() { window.__f++; window.__raf = requestAnimationFrame(t); })(); });
  const samples = []; for (let i = 0; i < secs; i++) { await sleep(1000); samples.push(+cpu()); }
  const frames = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__f; });
  const st = await p.evaluate(() => window.DeckKit.field.stats());
  samples.sort((a, b) => a - b);
  return { pageFps: Math.round(frames / secs), fieldFps: Math.round(st.fps || 0), drawMs: +(st.cost || 0).toFixed(2), glyphs: st.glyphs, cpu: samples[Math.floor(samples.length / 2)], live: st.live, level: st.level };
}
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--window-size=1920,1080', '--window-position=0,0'] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(1500);
  const list = await p.evaluate(() => window.DeckKit.slides.map((s, i) => ({ i, id: s.dataset.slideId, k: +s.dataset.field || 0, mask: s.dataset.fieldMask || '' })).filter(x => x.k > 0 && ['cover', 'origin', 'answer-result', 'closing'].includes(x.id)));
  console.log('| 页 | 强度 | 背景 | 页面帧率 | 背景帧率 | 每帧绘制 | 字符数 | Chromium CPU 合计 |\n|---|---|---|---|---|---|---|---|');
  for (const s of list) {
    await p.evaluate(i => go(i, { force: true }), s.i); await p.mouse.move(1300, 400); await sleep(2500);
    for (const on of [true, false]) {
      if (await p.evaluate(() => window.DeckKit.field.enabled()) !== on) { await p.keyboard.press('e'); }
      await sleep(2600);
      const m = await measure(p, 6);
      console.log(`| ${s.id} | ${s.k} · ${s.mask} | ${on ? '开' : '关（静态）'} | ${m.pageFps} | ${on ? m.fieldFps : '—'} | ${on ? m.drawMs + ' ms' : '—'} | ${m.glyphs} | ${m.cpu}% |`);
    }
    await p.keyboard.press('e'); await sleep(300);
  }
  await ctx.close(); await b.close();
  if (rec) { /* 录屏：封面、一页讲解页、金句页，各带一段鼠标互动 */
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitfield-'));
    const b2 = await chromium.launch({ headless: false, args: ['--window-size=1600,900'] });
    const c2 = await b2.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir, size: { width: 1600, height: 900 } } });
    const q = await c2.newPage(); await q.goto(URL); await q.addStyleTag({ content: '#hint{display:none!important}' }); await sleep(2500);
    const sweep = async (pts, ms) => { for (const [x, y] of pts) { await q.mouse.move(x, y, { steps: 40 }); await sleep(ms); } };
    await sweep([[1300, 200], [900, 520], [1250, 700], [400, 780], [1100, 300]], 900);
    const ids = await q.evaluate(() => window.DeckKit.slides.map(s => s.dataset.slideId));
    await q.mouse.move(1500, 880); await q.evaluate(i => go(i, { force: true }), ids.indexOf('origin')); await sleep(2800);
    await sweep([[1350, 250], [1150, 180], [1450, 420], [1000, 240]], 900);
    await q.mouse.move(1500, 880); await q.evaluate(i => go(i, { force: true }), ids.indexOf('closing')); await sleep(2600);
    await q.keyboard.press('ArrowRight'); await sleep(1600);
    await sweep([[1300, 200], [800, 250], [1200, 800], [500, 820], [1400, 500]], 900);
    const vp = await q.video().path(); await c2.close(); await b2.close();
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', vp, '-r', '30', '-pix_fmt', 'yuv420p', '-crf', '20', rec]); console.log('录屏：' + rec);
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
