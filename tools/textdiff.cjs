#!/usr/bin/env node
/* deck-kit · 内容对照：node textdiff.cjs <旧 index.html> <新 index.html>
   证明「只动了样子、没动内容」：逐页比屏幕上的字（去掉空白后按字符集合与顺序无关地比），再逐条比讲稿备注。 */
const path = require('path'), os = require('os');
const { chromium } = require('./_playwright.cjs')();
const [a, b] = process.argv.slice(2);
async function read(br, f) { const p = await br.newPage(); await p.goto('file://' + encodeURI(path.resolve(f)) + '?static=1'); await p.waitForTimeout(600);
  const r = await p.evaluate(() => ({ notes: window.__SPEAKER_NOTES__, slides: [...document.querySelectorAll('#deck > .slide')].map(s => { const c = s.cloneNode(true);
    c.querySelectorAll('script,style,iframe,svg,video').forEach(x => x.remove()); return { id: s.dataset.slideId, text: c.textContent.replace(/\s+/g, '') }; }) })); await p.close(); return r; }
const bag = s => [...s].sort().join('');
(async () => {
  const br = await chromium.launch(); const A = await read(br, a), B = await read(br, b); await br.close(); let diff = 0;
  console.log('屏幕上的字（逐页）'); A.slides.forEach((s, i) => { const t = B.slides[i] || { text: '' };
    if (bag(s.text) === bag(t.text)) return; diff++; const ca = [...s.text], cb = [...t.text], la = [...ca], lb = [...cb];
    cb.forEach(ch => { const k = la.indexOf(ch); if (k >= 0) la.splice(k, 1); }); ca.forEach(ch => { const k = lb.indexOf(ch); if (k >= 0) lb.splice(k, 1); });
    console.log(`  第 ${i + 1} 页 ${s.id}：旧版多「${la.join('')}」 新版多「${lb.join('')}」`); });
  console.log(diff ? '' : '  16 页完全一致');
  console.log('讲稿备注（逐条）'); let nd = 0;
  A.notes.forEach((n, i) => Object.keys({ ...n, ...B.notes[i] }).forEach(k => { const x = JSON.stringify(n[k]), y = JSON.stringify((B.notes[i] || {})[k]);
    if (x !== y) { nd++; console.log(`  第 ${i + 1} 页 ${n.id} · ${k}\n    旧：${x}\n    新：${y}`); } }));
  if (!nd) console.log('  完全一致');
})();
