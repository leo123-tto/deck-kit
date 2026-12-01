#!/usr/bin/env node
/* deck-kit · 带讲稿备注的 PDF：node pdf_notes.cjs <ppt/index.html> <截图目录> <输出.pdf>
   每页 A4 竖版：上面是幻灯截图，下面是这一页的讲稿备注（要讲的话、带到下一页的话、提示）。截图目录用 shots.cjs 先出。 */
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium } = require('./_playwright.cjs')();
const [file, shots, out] = process.argv.slice(2);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + encodeURI(path.resolve(file)) + '?static=1');
  const notes = await p.evaluate(() => window.__SPEAKER_NOTES__), title = await p.title();
  const [acc, ink] = await p.evaluate(() => { const c = getComputedStyle(document.documentElement); return [c.getPropertyValue('--kp-accent').trim() || '#999', c.getPropertyValue('--kp-light-acc').trim() || '#333']; });
  const imgs = fs.readdirSync(shots).filter(f => /^\d\d_.*\.png$/.test(f)).sort();
  const pages = notes.map((n, i) => {
    const src = 'data:image/png;base64,' + fs.readFileSync(path.join(shots, imgs[i])).toString('base64');
    const row = (k, v) => v ? `<div class="r"><b>${k}</b><span>${esc(v)}</span></div>` : '';
    return `<section><img src="${src}"><h2>${String(i + 1).padStart(2, '0')} · ${esc(n.title)}<i>${esc(n.section || '')} · ${n.minutes} 分钟</i></h2>
      ${row('目的', n.purpose)}<ol>${(n.talk || []).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      ${row('带到下一页', n.transition)}${row('怎么讲', n.delivery)}${row('操作', n.cue)}${row('出状况', n.fallback)}</section>`;
  }).join('');
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>
    @page{size:A4;margin:12mm 13mm}body{margin:0;font:11.5pt/1.6 -apple-system,"PingFang SC",sans-serif;color:#141414}
    section{page-break-after:always}img{width:100%;display:block;outline:1px solid #dcdcd6}
    h2{font:600 15pt/1.3 -apple-system,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif;margin:6mm 0 3mm;display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid ${acc};padding-bottom:2mm}
    h2 i{font:400 9.5pt -apple-system,"PingFang SC";color:#6f6f6a;font-style:normal}
    ol{margin:2mm 0 3mm;padding-left:6mm}li{margin:.6mm 0}.r{display:grid;grid-template-columns:22mm 1fr;gap:2mm;margin:1.2mm 0;font-size:10pt;color:#333}.r b{color:${ink};font-weight:600}
  </style><title>${esc(title)}</title>${pages}`);
  await p.pdf({ path: out, format: 'A4', printBackground: true });
  await b.close(); console.log(notes.length + ' 页 → ' + out);
})();
