#!/usr/bin/env node
/* deck-kit · 实测脚本：视频遥控（演讲者窗口 + 投屏窗口）、单窗口、内嵌演示的键盘交接、声音输出、断网。
   用法：node verify.cjs <ppt/index.html> [--record <输出.mp4>] [--headless] [--http]
   --http：整套都用本地服务（开讲.command 那种打开方式）跑；不加就是直接双击 index.html 的方式。声音输出那一段两种方式都会测。
   只用 Playwright 自带的 Chromium，不碰本机的 Google Chrome。
   注意：page.evaluate 会被浏览器当成「用户点过」，所以「没点过遮罩」那一段在尝试播放之前不对投屏页执行任何脚本，
   状态一律从演讲者窗口读（它显示的就是投屏报回来的）。 */
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('./_playwright.cjs')();
const args = process.argv.slice(2);
const file = path.resolve(args[0] || 'index.html');
const rec = args.includes('--record') ? path.resolve(args[args.indexOf('--record') + 1]) : null;
const headless = args.includes('--headless');
const HTTP = args.includes('--http'), PORT = 17866;
const { spawn } = require('child_process');
const FILE_URL = 'file://' + encodeURI(file);
const HTTP_URL = 'http://localhost:' + PORT + '/' + encodeURIComponent(path.basename(path.dirname(file)) === 'ppt' ? path.basename(path.dirname(path.dirname(file))) : path.basename(path.dirname(file))) + '/index.html';
const URL = HTTP ? HTTP_URL : FILE_URL;
let server = null;
async function startServer() { /* 底版自带的本地服务，测试用另一个端口，不和真在用的那个撞 */
  server = spawn('python3', [path.join(__dirname, 'serve.py'), path.dirname(file), '--no-open', '--port', String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/__deckkit'); if (r.ok) return; } catch (e) {} await sleep(150); }
  throw new Error('本地服务没起来'); }
const VP = rec ? { width: 1440, height: 900 } : { width: 1280, height: 720 }; /* 录像时用投屏弹窗的原始大小，两边画面才不会被裁 */
const results = []; let external = 0; const errors = []; let recLag = 0;
const ok = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); console.log((cond ? '  ✓ ' : '  ✗ ') + name + (detail ? '  · ' + detail : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function watch(ctx) {
  ctx.on('page', p => hook(p));
  return ctx.route('**/*', r => { const u = r.request().url();
    if (/^(file|data|blob|about):/.test(u) || u.startsWith('http://localhost:' + PORT + '/')) return r.continue(); external++; console.log('    外部请求：' + u); return r.abort(); });
}
function hook(p) {
  p.on('pageerror', e => { errors.push(String(e)); console.log('    报错：' + e); });
  p.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('    控制台报错：' + m.text()); } });
}
const idx = p => p.evaluate(() => window.__currentSlideIndex || 0);
const panel = p => p.evaluate(() => { const q = n => document.querySelector('#kit-vpanel [data-kv="' + n + '"]');
  const el = document.getElementById('kit-vpanel'); if (!el) return null;
  return { hidden: el.hidden, state: q('state').textContent, time: q('time').textContent, where: q('where').textContent, warn: q('warn').textContent,
    chip: (document.getElementById('kit-aud') || {}).textContent || '' }; });
/* 一个窗口里（含所有 iframe）的全部 video：有没有哪个在出声 */
async function videos(p) {
  const out = [];
  for (const f of p.frames()) { try { out.push(...await f.evaluate(() => [...document.querySelectorAll('video')].map(v => ({
    stage: !!v.closest('#kit-stage'), paused: v.paused, muted: v.muted, vol: v.volume, t: +v.currentTime.toFixed(2), dur: v.duration || 0, ended: v.ended,
    rect: (r => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)])(v.getBoundingClientRect()),
    shown: getComputedStyle(v.closest('#kit-stage') || v).display !== 'none', win: [innerWidth, innerHeight], mode: new URLSearchParams(location.search).get('mode') || 'top' })))); } catch (e) {} }
  return out;
}
const audible = vs => vs.filter(v => !v.paused && !v.muted && v.vol > 0);
async function openPresenter(ctx) {
  const t0 = Date.now(); const pres = await ctx.newPage(); await pres.goto(URL); await pres.waitForTimeout(900);
  const [aud] = await Promise.all([ctx.waitForEvent('page'), pres.keyboard.press('p')]);
  recLag = (Date.now() - t0) / 1000; /* 投屏窗口晚开了这么久，合成录像时补在它前面，两边时间才对得上 */
  await aud.waitForLoadState('domcontentloaded');
  await aud.setViewportSize(VP);
  await pres.waitForFunction(() => document.getElementById('ppt-sync')?.dataset.state === 'synced', null, { timeout: 8000 });
  return { pres, aud };
}
const vSlide = p => p.evaluate(() => window.DeckKit.videoSlides[0]);
async function gotoSlide(p, i) { for (let n = 0; n < 60 && await idx(p) !== i; n++) { await p.keyboard.press(await idx(p) < i ? 'PageDown' : 'PageUp'); await p.waitForTimeout(120); } }

(async () => {
  await startServer();
  const browser = await chromium.launch({ headless, args: ['--autoplay-policy=document-user-activation-required'] });

  /* ---------- A. 没点过遮罩 ---------- */
  console.log('A. 投屏窗口没点过遮罩');
  {
    const ctx = await browser.newContext({ viewport: VP }); await watch(ctx);
    /* 演讲者按 P 开出来的投屏窗口，浏览器常常直接放行声音；这里模拟更糟的情况：投屏窗口是单独打开或刷新过的，没有任何点击 */
    const pres = await ctx.newPage(); await pres.goto(URL + '?mode=presenter&session=verifyA'); await pres.waitForTimeout(600);
    const aud = await ctx.newPage(); await aud.goto(URL + '?mode=audience&session=verifyA&slide=1');
    await pres.bringToFront();
    const V = await vSlide(pres);
    await pres.waitForTimeout(1600);
    let s = await panel(pres);
    ok('演讲者顶栏提示「还没点过」', /还没点过/.test(s.chip), s.chip);
    await gotoSlide(pres, V); await pres.waitForTimeout(1200);
    s = await panel(pres);
    ok('到视频页就出现提示', !s.hidden && /还没点过/.test(s.warn), s.warn);
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(1500);
    s = await panel(pres);
    ok('按播放后状态是「放不出来」', s.state === '放不出来', s.state + ' / ' + s.warn);
    const av = await videos(aud);
    ok('投屏窗口没有静音偷播', av.every(v => v.paused), JSON.stringify(av.map(v => [v.paused, v.muted])));
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(900);
    ok('再按一下照常翻到下一页（翻页笔不会卡住）', await idx(pres) === V + 1, 'idx=' + await idx(pres));
    await ctx.close();
  }

  /* ---------- B. 整套流程（可录像） ---------- */
  console.log('B. 整套流程');
  let vidFiles = null;
  {
    const dir = rec ? fs.mkdtempSync(path.join(os.tmpdir(), 'kitrec-')) : null;
    const ctx = await browser.newContext({ viewport: VP, ...(rec ? { recordVideo: { dir, size: VP } } : {}) }); await watch(ctx);
    /* 无界面录像时，页面进全屏会把画面按一块更大的「屏幕」重排，录下来只剩左上角；所以只在录像的这一个上下文里把进全屏变成空操作（真全屏另在 F 段测） */
    if (rec && headless) await ctx.addInitScript(() => { Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; });
    const { pres, aud } = await openPresenter(ctx);
    const V = await vSlide(pres), pace = rec ? 1100 : 250;
    await pres.waitForTimeout(pace + 600);
    ok('投屏窗口打开时有全屏遮罩', await aud.locator('#kit-gate').count() === 1);
    await aud.mouse.click(640, 360); await pres.waitForTimeout(1200);
    let s = await panel(pres);
    ok('点遮罩后遮罩消失', await aud.locator('#kit-gate').count() === 0);
    ok('演讲者看到「已全屏，有声」', /已全屏/.test(s.chip), s.chip);
    /* 刚点完遮罩，键盘焦点在投屏窗口：这时按翻页笔也要管用 */
    await aud.keyboard.press('ArrowRight'); await pres.waitForTimeout(pace + 900);
    ok('焦点留在投屏窗口时按 → 照样翻页', await idx(pres) === 1 && await idx(aud) === 1, 'idx=' + await idx(pres));
    if (V === 1) { await aud.keyboard.press('ArrowRight'); await pres.waitForTimeout(1800);
      ok('焦点留在投屏窗口时按 → 也能开始播放', (await panel(pres)).state === '正在播放');
      await aud.keyboard.press('ArrowLeft'); await pres.waitForTimeout(pace + 600);
      ok('焦点留在投屏窗口时按 ← 收起视频', (await panel(pres)).state === '未播放' && await idx(pres) === 1); }
    await pres.bringToFront(); await gotoSlide(pres, 0); await pres.waitForTimeout(pace + 600);
    await gotoSlide(pres, V); await pres.waitForTimeout(pace + 900);
    ok('投屏窗口跟到视频页', await idx(aud) === V);
    await pres.waitForTimeout(600);
    s = await panel(pres); ok('视频页出现状态面板，未播放', !s.hidden && s.state === '未播放', s.state + ' ' + s.time);
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(2200);
    let av = await videos(aud), pv = await videos(pres);
    let st = av.find(v => v.stage);
    ok('按 → 后投屏的视频在播、没静音', st && !st.paused && !st.muted && st.vol === 1 && st.t > 0.5, JSON.stringify(st));
    ok('视频铺满投屏窗口', st && st.rect[0] === 0 && st.rect[1] === 0 && st.rect[2] === st.win[0] && st.rect[3] === st.win[1], st && st.rect.join(',') + ' / ' + st.win.join('×'));
    ok('投屏窗口只有这一个 video 在出声', audible(av).length === 1);
    ok('演讲者窗口（含预览小窗）没有出声的 video', audible(pv).length === 0 && pv.every(v => v.paused), pv.length + ' 个 video，全部暂停');
    s = await panel(pres); const t1 = s.time; await pres.waitForTimeout(1500); const s2 = await panel(pres);
    ok('演讲者状态「正在播放」，时间在走', s.state === '正在播放' && s2.time !== t1, t1 + ' → ' + s2.time + ' · ' + s2.where);
    { const [ta, tp] = await Promise.all([aud.evaluate(() => document.querySelector('#kit-stage video').currentTime), pres.evaluate(() => window.DeckKit.video.state().t)]);
      const tv = (await videos(pres)).find(v => v.stage).t;
      ok('两边时间对得上：演讲者显示的时间、预览缩略画面，和投屏实际播到的差不到 0.6 秒', Math.abs(ta - tp) < 0.6 && Math.abs(ta - tv) < 0.9, '投屏 ' + ta.toFixed(2) + ' · 演讲者状态 ' + tp.toFixed(2) + ' · 缩略画面 ' + tv.toFixed(2)); }
    const prevThumb = (await videos(pres)).find(v => v.stage);
    ok('预览小窗有跟着跳帧的缩略画面（静音、不播放）', prevThumb && prevThumb.paused && prevThumb.muted && prevThumb.t > 0.5, JSON.stringify(prevThumb && [prevThumb.t, prevThumb.paused, prevThumb.muted]));
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(700);
    ok('播放中再按 → 不翻页、不停', await idx(pres) === V && (await panel(pres)).state === '正在播放');
    await pres.keyboard.press(' '); await pres.waitForTimeout(pace + 500);
    ok('空格暂停', (await panel(pres)).state === '已暂停' && (await videos(aud)).find(v => v.stage).paused);
    await pres.keyboard.press(' '); await pres.waitForTimeout(pace + 500);
    ok('空格继续', (await panel(pres)).state === '正在播放' && !(await videos(aud)).find(v => v.stage).paused);
    let t0 = (await videos(aud)).find(v => v.stage).t;
    await pres.keyboard.press('Shift+ArrowRight'); await pres.waitForTimeout(pace + 400);
    let t = (await videos(aud)).find(v => v.stage).t; ok('Shift+→ 前进 10 秒', t - t0 > 9 && t - t0 < 14, t0 + ' → ' + t);
    await pres.click('#kit-vpanel [data-kv="b10"]'); await pres.waitForTimeout(pace + 400);
    let tb = (await videos(aud)).find(v => v.stage).t; ok('点「退 10 秒」', t - tb > 6, t + ' → ' + tb);
    const bar = pres.locator('#kit-vpanel [data-kv="bar"]'); const bb = await bar.boundingBox();
    await pres.mouse.move(bb.x + 4, bb.y + bb.height / 2); await pres.mouse.down(); await pres.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height / 2, { steps: 12 }); await pres.mouse.up();
    await pres.waitForTimeout(pace + 500);
    st = (await videos(aud)).find(v => v.stage);
    ok('拖进度条到一半', Math.abs(st.t / st.dur - 0.5) < 0.08, (st.t / st.dur * 100).toFixed(0) + '%');
    /* 焦点在预览小窗里时 Esc 也要管用 */
    const fb = await pres.locator('#ppt-current-frame').boundingBox();
    await pres.mouse.click(fb.x + fb.width / 2, fb.y + 40); await pres.waitForTimeout(300);
    await pres.keyboard.press('Escape'); await pres.waitForTimeout(pace + 500);
    st = (await videos(aud)).find(v => v.stage); s = await panel(pres);
    ok('Esc 收起视频、回到幻灯，时间回到 0:00', st.paused && !st.shown && s.state === '未播放' && /^0:00/.test(s.time) && await idx(pres) === V, s.state + ' ' + s.time + ' · ' + s.where);
    ok('Esc 没有误开宫格', await pres.evaluate(() => !window.__pptPresenter.debugState().presenterOverviewOn));
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(pace + 900);
    ok('再按 → 正常翻到下一页', await idx(pres) === V + 1 && await idx(aud) === V + 1);
    await pres.keyboard.press('ArrowLeft'); await pres.waitForTimeout(pace + 1000);
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(2000);
    st = (await videos(aud)).find(v => v.stage);
    ok('翻回来再按 → 能从头重播', await idx(pres) === V && !st.paused && st.t < 4 && !st.muted, 't=' + st.t);
    await pres.evaluate(() => window.DeckKit.video.cmd('seek', window.DeckKit.video.state().dur - 2)); await pres.waitForTimeout(3600);
    st = (await videos(aud)).find(v => v.stage); s = await panel(pres);
    ok('播完停在最后一帧、不自动翻页', st.ended && st.shown && s.state === '已播完' && await idx(pres) === V, s.state + ' ' + s.time);
    await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(pace + 1000);
    st = (await videos(aud)).find(v => v.stage);
    ok('播完再按 → 收起视频并翻到下一页', await idx(pres) === V + 1 && await idx(aud) === V + 1 && (!st || !st.shown));
    ok('全程演讲者窗口没有出过声的 video', audible(await videos(pres)).length === 0);
    /* 动态背景：只在投屏窗口跑；演讲者在预览小窗里动鼠标，投屏上的字符被推开；E 键一键关 */
    const F = await pres.evaluate(() => { const s = window.DeckKit.slides.findIndex((x, i) => i > window.DeckKit.index() && +x.dataset.field > 0 && !x.querySelector('[data-kit-video],[data-demo-stage]')); return s; });
    if (F >= 0) {
      await gotoSlide(pres, F); await pres.waitForTimeout(2600);
      const fb2 = await pres.locator('#ppt-current-frame').boundingBox();
      await pres.mouse.move(fb2.x + fb2.width * 0.7, fb2.y + fb2.height * 0.3, { steps: 8 }); await pres.mouse.move(fb2.x + fb2.width * 0.6, fb2.y + fb2.height * 0.5, { steps: 8 });
      await pres.waitForTimeout(500);
      let fa = await aud.evaluate(() => window.DeckKit.field.stats());
      ok('背景动效在投屏窗口跑', fa.live && fa.glyphs > 50, JSON.stringify(fa));
      ok('演讲者的鼠标同步到投屏的背景上', fa.ptr === true);
      const fp = await pres.evaluate(() => window.DeckKit.field.stats());
      const prevLive = (await Promise.all(pres.frames().filter(f => /mode=preview/.test(f.url())).map(f => f.evaluate(() => window.DeckKit.field.stats().live)))).some(Boolean);
      ok('演讲者窗口和预览小窗不跑动效', !fp.live && !prevLive);
      await pres.keyboard.press('e'); await pres.waitForTimeout(900);
      fa = await aud.evaluate(() => window.DeckKit.field.stats());
      ok('按 E 关掉，投屏跟着停成静态', !fa.live && !fa.on);
      await pres.keyboard.press('e'); await pres.waitForTimeout(1200);
      ok('再按 E 恢复', (await aud.evaluate(() => window.DeckKit.field.stats())).live);
    }
    await pres.waitForTimeout(pace);
    if (rec) vidFiles = [await pres.video().path(), await aud.video().path()];
    await ctx.close();
  }
  if (rec && vidFiles) {
    try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', vidFiles[0], '-i', vidFiles[1], '-filter_complex',
      `[0:v]scale=960:600,pad=968:600:0:0:black[a];[1:v]tpad=start_duration=${recLag.toFixed(2)}:color=black,scale=960:600[b];[a][b]hstack=inputs=2:shortest=0[v]`, '-map', '[v]', '-r', '25', '-pix_fmt', 'yuv420p', rec]);
      console.log('  录像：' + rec + '（左：演讲者窗口，右：投屏窗口）'); } catch (e) { console.log('  录像合成失败：' + e.message); }
    try { fs.rmSync(path.dirname(vidFiles[0]), { recursive: true, force: true }); } catch (e) {}
  }

  /* ---------- F. 真全屏（只在有界面时测：不固定视口，窗口大小就是真窗口，全屏是浏览器真的全屏） ---------- */
  if (!headless) {
    console.log('F. 投屏窗口的真全屏');
    const ctx = await browser.newContext({ viewport: null }); await watch(ctx);
    const pres = await ctx.newPage(); await pres.goto(URL); await pres.waitForTimeout(900);
    const [aud] = await Promise.all([ctx.waitForEvent('page'), pres.keyboard.press('p')]);
    await aud.waitForLoadState('domcontentloaded'); await pres.waitForTimeout(2200);
    let s = await panel(pres);
    ok('点遮罩之前，演讲者这边显示的不是「已全屏」', !/已全屏/.test(s.chip), s.chip);
    const g = await aud.locator('#kit-gate').boundingBox(); await aud.mouse.click(g.x + g.width / 2, g.y + g.height / 2); await pres.waitForTimeout(2500);
    const fsOn = await aud.evaluate(() => [!!document.fullscreenElement, innerWidth, innerHeight, screen.width, screen.height]);
    s = await panel(pres);
    /* 自动化控制下的 Chromium 只在页面层面进全屏（fullscreenElement 有值），系统窗口不会真的铺满屏幕；铺满这一步只能接真屏幕由人看 */
    ok('点遮罩后投屏窗口进入全屏状态（页面层面）', fsOn[0], '窗口 ' + fsOn[1] + '×' + fsOn[2] + '，屏幕 ' + fsOn[3] + '×' + fsOn[4] + (fsOn[1] === fsOn[3] ? '' : '：测试浏览器不会把窗口真的铺满，这一步要接真屏幕看'));
    ok('演讲者这边跟着显示「已全屏」', /已全屏/.test(s.chip), s.chip);
    await aud.evaluate(() => document.exitFullscreen()); await pres.waitForTimeout(2200);
    s = await panel(pres);
    ok('退出全屏后演讲者这边显示「未全屏」', /未全屏/.test(s.chip), s.chip);
    await aud.mouse.click(300, 300); await pres.waitForTimeout(2500);
    ok('在投屏窗口再点一下回到全屏', await aud.evaluate(() => !!document.fullscreenElement) && /已全屏/.test((await panel(pres)).chip));
    await ctx.close();
  }

  /* ---------- C. 单窗口 ---------- */
  console.log('C. 单窗口放映');
  {
    const ctx = await browser.newContext({ viewport: VP }); await watch(ctx);
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(900);
    const V = await vSlide(p);
    await gotoSlide(p, V); await p.waitForTimeout(1200);
    const bx = await p.locator('.slide').nth(V).locator('.kit-video').boundingBox();
    await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.waitForTimeout(1800);
    let st = (await videos(p)).find(v => v.stage);
    ok('直接点视频就播，有声音，铺满窗口', st && !st.paused && !st.muted && st.rect[2] === st.win[0] && st.rect[3] === st.win[1], JSON.stringify(st && [st.t, st.rect]));
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    st = (await videos(p)).find(v => v.stage);
    ok('Esc 收起，回到幻灯', st.paused && !st.shown && await p.evaluate(() => document.getElementById('overview').style.display !== 'block'));
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1200);
    ok('→ 翻到下一页', await idx(p) === V + 1);
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1200);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500);
    st = (await videos(p)).find(v => v.stage);
    ok('翻回来按 → 用键盘重播', await idx(p) === V && !st.paused && st.t < 3);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);

    /* ---------- D. 内嵌演示的键盘交接 ---------- */
    const D = await p.evaluate(() => { const s = document.querySelector('[data-demo-stage]'); return s ? window.DeckKit.slides.indexOf(s.closest('.slide')) : -1; });
    if (D >= 0) {
      console.log('D. 演示页键盘交接');
      /* 前一页如果有分步（data-step），→ 先把层出完，再进演示页 */
      const enter = async () => { for (let n = 0; n < 8 && await idx(p) !== D; n++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(n ? 700 : 1600); } };
      await gotoSlide(p, D - 1); await p.waitForTimeout(1000);
      await enter();
      ok('从前一页按 → 进演示页', await idx(p) === D);
      await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1300);
      ok('还没点过时按 ← 回前一页', await idx(p) === D - 1);
      await enter(); await p.waitForTimeout(600);
      let n = 0; while (n < 200 && await idx(p) === D) { await p.keyboard.press('ArrowRight'); n++; await p.waitForTimeout(330); }
      ok('一路按 → 走完演示，翻到下一页', await idx(p) === D + 1, n + ' 下');
    }
    await ctx.close();
  }

  /* ---------- G. 声音输出 ---------- */
  console.log('G. 声音输出');
  {
    const ap = p => p.evaluate(() => { const el = document.getElementById('kit-audio-panel'); if (!el || el.hidden) return null;
      return { text: el.querySelector('[data-ka="body"]').textContent, devs: [...el.querySelectorAll('.ka-dev')].map(b => ({ label: b.textContent, on: b.classList.contains('on') })), msg: el.querySelector('[data-ka="msg"]').textContent, auth: !!el.querySelector('[data-ka="auth"]') }; });
    const ast = p => p.evaluate(() => window.DeckKit.audio.state());
    /* G1 直接双击打开（file://）：读不到设备，面板给退路，不弹授权 */
    { const ctx = await browser.newContext({ viewport: VP }); await watch(ctx);
      const p = await ctx.newPage(); await p.goto(FILE_URL); await p.waitForTimeout(800); await p.mouse.click(400, 300);
      await p.keyboard.press('s'); await p.waitForTimeout(500); let a = await ap(p);
      ok('直接双击打开时按 S：面板说明读不到设备，并给出两条退路', a && /开讲\.command/.test(a.text) && /菜单栏/.test(a.text) && !a.auth && a.devs.length === 0, a && a.text.slice(0, 40));
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
      ok('面板开着时按翻页键不翻页', await idx(p) === 0);
      await p.click('#kit-audio-panel [data-ka="beep"]'); await p.waitForTimeout(900); a = await ap(p);
      ok('这种方式下试音仍然能放（系统当前的输出）', /系统当前的输出/.test(a.msg) && /放了两声/.test(a.msg), a.msg);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      ok('Esc 关闭面板，没有误开总览', await ap(p) === null && await p.evaluate(() => document.getElementById('overview').style.display !== 'block'));
      await ctx.close(); }
    /* G2 用本地服务打开、还没授权：面板先讲清楚再让他点，开面板本身不触发授权 */
    { const ctx = await browser.newContext({ viewport: VP }); await watch(ctx);
      const p = await ctx.newPage(); await p.goto(HTTP_URL); await p.waitForTimeout(800); await p.mouse.click(400, 300);
      await p.keyboard.press('s'); await p.waitForTimeout(600); const a = await ap(p);
      ok('本地服务打开、没授权时：面板写明「只用来读取设备名字，不录音」，有「读取设备列表」按钮', a && a.auth && /不录音/.test(a.text) && a.devs.length === 0);
      ok('打开面板本身不会触发授权', await p.evaluate(async () => (await navigator.permissions.query({ name: 'microphone' })).state) === 'prompt');
      await ctx.close(); }
    /* G3 已授权（真实授权弹窗的表现另外用系统点击测过，见说明）：选设备、同步到投屏、试音、记住 */
    if (headless) console.log('  （无界面模式下浏览器不列出声音设备，选设备这一段跳过；要测请不加 --headless）');
    else { const ctx = await browser.newContext({ viewport: VP, permissions: ['microphone'] }); await watch(ctx);
      const pres = await ctx.newPage(); await pres.goto(HTTP_URL); await pres.waitForTimeout(900);
      const [aud] = await Promise.all([ctx.waitForEvent('page'), pres.keyboard.press('p')]);
      await aud.waitForLoadState('domcontentloaded'); await pres.waitForFunction(() => document.getElementById('ppt-sync')?.dataset.state === 'synced', null, { timeout: 8000 });
      await aud.mouse.click(600, 300); await pres.waitForTimeout(1200);
      const chip0 = await pres.evaluate(() => document.getElementById('kit-snd')?.textContent || '');
      ok('演讲者顶栏有「声音」一项，默认跟随系统', /声音 · 跟随系统/.test(chip0), chip0);
      await pres.click('#kit-snd'); await pres.waitForTimeout(700); let a = await ap(pres);
      ok('点开列出输出设备（第一项是跟随系统）', a && a.devs.length >= 2 && /跟随系统/.test(a.devs[0].label) && a.devs[0].on, a && a.devs.map(d => d.label).join(' / '));
      const V = await vSlide(pres);
      if (a && a.devs.length >= 3) {
        const target = a.devs[a.devs.length - 1].label;
        await pres.locator('#kit-audio-panel .ka-dev').last().click(); await pres.waitForTimeout(1600); a = await ap(pres);
        const want = (await ast(pres)).saved, au = await ast(aud);
        ok('选一个设备：投屏窗口收到并切过去（停在第 1 页，还没到视频页）', want.id && au.applied.id === want.id && !au.applied.err && au.beepSink === want.id, target + (au.applied.err ? ' · ' + au.applied.err : ''));
        ok('演讲者这边显示当前选的设备，并确认投屏已在用', /已经在用/.test(a.msg) && (await pres.evaluate(() => document.getElementById('kit-snd').textContent)).includes(target.slice(0, 6)), a.msg);
        await pres.click('#kit-audio-panel [data-ka="beep"]'); await pres.waitForTimeout(1300); a = await ap(pres);
        ok('试音：提示音由投屏窗口在选定的设备上放', /投屏窗口已经在/.test(a.msg) && (await ast(aud)).beepSink === want.id, a.msg);
        await pres.keyboard.press('Escape'); await pres.waitForTimeout(300);
        await gotoSlide(pres, V); await pres.waitForTimeout(1500); await pres.keyboard.press('ArrowRight'); await pres.waitForTimeout(2200);
        let sv = await aud.evaluate(() => { const v = document.querySelector('#kit-stage video'); return { sink: v.sinkId, paused: v.paused, muted: v.muted, t: v.currentTime }; });
        ok('视频在选定的设备上播放（投屏窗口那个 video 的输出设备 = 选的那个）', sv.sink === want.id && !sv.paused && !sv.muted && sv.t > 0.5, JSON.stringify(sv));
        await pres.keyboard.press('s'); await pres.waitForTimeout(500); await pres.locator('#kit-audio-panel .ka-dev').first().click(); await pres.waitForTimeout(1500);
        sv = await aud.evaluate(() => { const v = document.querySelector('#kit-stage video'); return { sink: v.sinkId, paused: v.paused }; });
        ok('播放中切回「跟随系统」，视频不停', sv.sink === '' && !sv.paused, JSON.stringify(sv));
        await pres.locator('#kit-audio-panel .ka-dev').last().click(); await pres.waitForTimeout(1200); await pres.keyboard.press('Escape'); await pres.keyboard.press('Escape'); await pres.waitForTimeout(400);
        /* 记住：同一个浏览器里重新打开，选择还在，投屏窗口一开就用上 */
        const p2 = await ctx.newPage(); await p2.goto(HTTP_URL); await p2.waitForTimeout(900);
        ok('重新打开幻灯，上次的选择还在', (await ast(p2)).saved.id === want.id);
        /* 单窗口：S 调出同一个面板，选完直接作用在本窗口的视频上 */
        await p2.keyboard.press('s'); await p2.waitForTimeout(600); a = await ap(p2);
        ok('单窗口按 S 调出同一个面板，上次选的那项是选中的', a && a.devs.length >= 3 && a.devs[a.devs.length - 1].on);
        await p2.keyboard.press('Escape'); await gotoSlide(p2, V); await p2.waitForTimeout(1200);
        const bx = await p2.locator('.slide').nth(V).locator('.kit-video').boundingBox(); await p2.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await p2.waitForTimeout(1600);
        sv = await p2.evaluate(() => { const v = document.querySelector('#kit-stage video'); return { sink: v.sinkId, paused: v.paused }; });
        ok('单窗口放视频也走选定的设备', sv.sink === want.id && !sv.paused, JSON.stringify(sv));
        await p2.keyboard.press('Escape');
        /* 设备拔掉了的情况：存着的设备不存在 → 回到跟随系统，面板里说明 */
        await p2.evaluate(() => localStorage.setItem('kit-audio-sink', JSON.stringify({ id: 'f'.repeat(64), label: '会场音箱' })));
        const p3 = await ctx.newPage(); await p3.goto(HTTP_URL); await p3.waitForTimeout(900); await gotoSlide(p3, V); await p3.waitForTimeout(1500);
        const g = await ast(p3); await p3.keyboard.press('s'); await p3.waitForTimeout(600); a = await ap(p3);
        ok('上次选的设备没接上：声音回到跟随系统，面板里说明', g.applied.id === '' && !!g.applied.err && /没接上/.test(a.text), g.applied.err + ' · ' + a.text.slice(-40));
        /* 换了场地：记着的设备不在，演讲者和投屏都停在第 1 页（没到视频页），演讲者这边也必须如实显示 */
        const p4 = await ctx.newPage(); await p4.goto(HTTP_URL); await p4.waitForTimeout(800);
        const [a4] = await Promise.all([ctx.waitForEvent('page'), p4.keyboard.press('p')]); await a4.waitForLoadState('domcontentloaded'); await p4.waitForTimeout(2600);
        const c4 = await p4.evaluate(() => { const c = document.getElementById('kit-snd'); return [c.textContent, c.dataset.state]; });
        await p4.click('#kit-snd'); await p4.waitForTimeout(700); const m4 = await ap(p4);
        ok('记着的设备不在、还没到视频页：顶栏如实显示「没接上」，不说「已经在用」', /没接上/.test(c4[0]) && c4[1] === 'blocked' && !/已经在用/.test(m4.msg) && /没接上/.test(m4.msg + m4.text), c4.join(' · ') + ' · ' + m4.msg);
        /* 设备插回来（模拟：把存着的选择换回真设备，再手动发一次浏览器的「设备变了」通知；真拔插这台机器测不了） */
        await a4.evaluate(w => { localStorage.setItem('kit-audio-sink', JSON.stringify(w)); navigator.mediaDevices.dispatchEvent(new Event('devicechange')); }, want);
        await p4.waitForTimeout(1800);
        const c5 = await p4.evaluate(() => { const c = document.getElementById('kit-snd'); return [c.textContent, c.dataset.state]; });
        ok('收到「设备变了」的通知后重新套用（模拟的通知）', (await ast(a4)).applied.id === want.id && c5[1] === 'synced', c5.join(' · '));
        await p3.evaluate(() => localStorage.removeItem('kit-audio-sink'));
      } else ok('这台机器上只有一个输出设备，切换没法测', false, a && a.devs.map(d => d.label).join(' / '));
      await ctx.close(); }
  }

  /* ---------- E. 断网、逐页 ---------- */
  console.log('E. file:// 断网逐页');
  {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }); await watch(ctx);
    const p = await ctx.newPage(); await p.goto(URL + '?steps=all'); await p.waitForTimeout(800);
    const total = await p.evaluate(() => document.querySelectorAll('#deck > .slide').length);
    for (let i = 0; i < total; i++) { await p.evaluate(i => go(i, { force: true }), i); await p.waitForTimeout(350); }
    ok('页面结构完整（模板数到的页数 = 实际页数）', total === await p.evaluate(() => document.querySelectorAll('section.slide').length) && total === await p.evaluate(() => total), total + ' 页');
    const fonts = await p.evaluate(async () => [(await document.fonts.load('16px Inter')).length > 0 && (await document.fonts.load('500 16px "JetBrains Mono"')).length > 0, !!window.Motion, document.body.classList.contains('motion-ready')]);
    ok('本地字体、动画库都在', fonts.every(Boolean), fonts.join(','));
    await ctx.close();
  }
  ok('外部请求 0', external === 0, String(external));
  ok('报错 0', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); if (server) server.kill();
  const bad = results.filter(r => !r.ok);
  console.log('\n' + (bad.length ? '未通过 ' + bad.length + ' 项：' + bad.map(b => b.name).join('；') : '全部通过') + '（共 ' + results.length + ' 项）');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); if (server) server.kill(); process.exit(2); });
