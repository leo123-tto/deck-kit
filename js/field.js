/* deck-kit · field：会动的背景「字符场」。三层：最远是起伏的方点阵（品牌的侧光点阵），中间是缓慢漂移的小字符行，
   最近是稀疏的大字符。字符默认是 { } => 0 1 § // 这类，换成自己的：kit.assemble(..., field_tokens=[...])。
   鼠标（或演讲者同步过来的鼠标）把附近的字符推开，移走后慢慢合拢，被推开的字符会亮成强调色，等于一个带效果的指示光标。

   用法：给那一页的 section 写 data-field="0~1"（强度，0 或不写 = 这页没有）和 data-field-mask（哪里有字符）：
     side   从右侧淡入，左边正文区是净的（默认，讲解页用）
     full   满屏，中间偏左的正文区压暗（封面、金句用）
     top    只在上沿一条        bottom  只在下沿一条        corner  右上角一片
   颜色取那一页的 CSS 变量 --k-field-ink / --k-field-hi / --k-field-dot / --k-field-dot-hi（主题里定，深浅页各一套）。

   稳：Canvas 2D + 字形图集（每个字只排一次版，之后按格子贴图），限 30 帧；只画当前页；窗口不可见、视频播放、
   互动演示页、演讲者窗口及其预览小窗里都不跑（只留一帧静态画面）；帧率持续偏低先减层、再退成静态。
   开关：E 键（演讲者窗口按，投屏跟着关），或模板自带的 B「静态」；地址加 ?static=1 也是静态（导出截图用）。 */
(function () {
  var K = window.DeckKit; if (!K) return;
  var Q = new URLSearchParams(location.search), STATIC = Q.get('static') === '1';
  var B = document.body, SW = 'kit-field';
  var TOK = (Array.isArray(window.DECKKIT_FIELD_TOKENS) && window.DECKKIT_FIELD_TOKENS.length) ? window.DECKKIT_FIELD_TOKENS
    : ['{', '}', '=>', '0', '1', '//', '§', '+', '<', '/>', '→', '(', ')', ';', 'if', 'md', '#', '*', '[ ]', '::', 'AI', '01', '…', '%'];
  var MASK = {
    side: function (x, y) { return hd(y) * sm(0.42, 0.98, x) * (0.75 + 0.25 * Math.sin(y * 3.1)); },
    full: function (x, y) { var dx = (x - 0.36) / 0.5, dy = (y - 0.5) / 0.42, c = Math.exp(-(dx * dx + dy * dy)); var bx = (x - 0.22) / 0.34, by = (y - 0.87) / 0.1; /* 左下署名那一行也留净 */
      return hd(y) * (1 - 0.72 * c) * (1 - 0.7 * Math.exp(-(bx * bx + by * by))); },
    top: function (x, y) { return hd(y) * (1 - sm(0.1, 0.34, y)) * (0.35 + 0.65 * x); },
    bottom: function (x, y) { return sm(0.66, 1, y); },
    corner: function (x, y) { var d = Math.hypot(1 - x, y * 1.2); return hd(y) * (1 - sm(0.15, 0.8, d)); }
  };
  function hd(y) { return sm(0.055, 0.115, y); } /* 页眉那一条留净 */
  function sm(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

  var items = {}; /* slide index -> {cv, ctx, k(强度), mask, dark, built} */
  K.slides.forEach(function (s, i) {
    var k = parseFloat(s.dataset.field || '0'); if (!(k > 0)) return;
    var card = s.querySelector('.canvas-card') || s, cv = document.createElement('canvas');
    cv.className = 'kit-field'; cv.setAttribute('aria-hidden', 'true'); cv.width = cv.height = 1;
    card.insertBefore(cv, card.firstChild);
    var cs = getComputedStyle(s), col = function (n, d) { return (cs.getPropertyValue(n) || '').trim() || d; };
    items[i] = { cv: cv, ctx: cv.getContext('2d'), k: Math.min(1, k), mask: MASK[s.dataset.fieldMask] || MASK.side, dark: s.classList.contains('dark'), slide: s,
      col: { ink: col('--k-field-ink', '#888'), hi: col('--k-field-hi', '#888'), dot: col('--k-field-dot', '#888'), dotHi: col('--k-field-dot-hi', '#888') } };
  });
  if (!Object.keys(items).length) return;
  try { document.fonts.load('500 16px "JetBrains Mono"').then(function () { atlases = {}; wake(); }); } catch (e) {}

  /* ---- 字形图集 ---- */
  var atlases = {};
  function atlas(px, color, dpr) {
    var key = px + color + dpr; if (atlases[key]) return atlases[key];
    var chars = {}, list = []; TOK.join('').split('').forEach(function (c) { if (!chars[c]) { chars[c] = 1; list.push(c); } });
    var cell = Math.ceil(px * 1.25 * dpr), c = document.createElement('canvas'); c.width = cell * list.length; c.height = cell;
    var a = c.getContext('2d'); a.font = '500 ' + (px * dpr) + 'px "JetBrains Mono","PingFang SC","Noto Sans CJK SC","Microsoft YaHei",monospace';
    a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = color;
    var map = {}; list.forEach(function (ch, n) { a.fillText(ch, n * cell + cell / 2, cell / 2); map[ch] = n; });
    return (atlases[key] = { c: c, cell: cell, map: map });
  }

  /* ---- 排版：每层若干行，每行一串带空隙的字符；位置是确定的（同一页每次都一样），只有推开的位移是状态 ---- */
  function build(it, w, h) {
    var R = rng(977 + Object.keys(items).indexOf(String(K.slides.indexOf(it.slide))) * 131), layers = [];
    [{ px: Math.max(11, w * 0.0105), gap: 2.0, speed: 0.012, amp: 0.012, fill: 0.58, a: 0.55, hi: 0.03 },
     { px: Math.max(18, w * 0.021), gap: 3.1, speed: -0.02, amp: 0.022, fill: 0.34, a: 1, hi: 0.1 }].forEach(function (L, li) {
      var cw = L.px * 1.12, rows = [], n = Math.ceil(h / (L.px * L.gap)) + 1, cols = Math.ceil(w / cw) + 2;
      for (var r = 0; r < n; r++) {
        var str = [], hi = [];
        while (str.length < cols) {
          if (R() > L.fill) { var sp = 1 + Math.floor(R() * 4); while (sp--) { str.push(''); hi.push(0); } continue; }
          var t = TOK[Math.floor(R() * TOK.length)], h1 = R() < L.hi ? 1 : 0;
          for (var c = 0; c < t.length; c++) { str.push(t[c]); hi.push(h1); }
          str.push(''); hi.push(0);
        }
        rows.push({ str: str, hi: hi, y: (r + 0.5) * L.px * L.gap, ph: R() * 6.283, sp: L.speed * (0.6 + R() * 0.8), dx: new Float32Array(str.length), dy: new Float32Array(str.length) });
      }
      layers.push({ L: L, cw: cw, rows: rows, cols: cols });
    });
    var step = w * 0.03, dots = [];
    for (var y = step / 2; y < h; y += step) for (var x = step / 2; x < w; x += step) dots.push(x, y);
    it.layers = layers; it.dots = dots; it.ddx = new Float32Array(dots.length / 2); it.ddy = new Float32Array(dots.length / 2); it.w = w; it.h = h;
  }
  function fit(it) {
    var w = it.slide.clientWidth, h = it.slide.clientHeight; if (!w || !h) return false;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (it.cv.width !== Math.round(w * dpr) || it.cv.height !== Math.round(h * dpr) || !it.layers) {
      it.cv.width = Math.round(w * dpr); it.cv.height = Math.round(h * dpr); it.dpr = dpr; build(it, w, h);
    }
    return true;
  }

  /* ---- 鼠标：单窗口用自己的；投屏窗口用演讲者同步过来的（预览小窗里的鼠标位置）---- */
  var ptr = { x: -9, y: -9, on: 0, at: 0 }, level = 0, stat = { fps: 0, glyphs: 0, level: 0, live: false };
  function setPtr(x, y) { ptr.x = x; ptr.y = y; ptr.on = 1; ptr.at = performance.now(); }
  addEventListener('mousemove', function (e) {
    var mode = K.mode(), x = e.clientX / innerWidth, y = e.clientY / innerHeight;
    if (mode === 'deck') setPtr(x, y);
    else if (mode === 'preview') { var now = performance.now(); if (now - ptr.at > 30) { ptr.at = now; K.send('ptr', { x: x, y: y }, true); } }
  }, { passive: true });
  document.addEventListener('mouseleave', function () { if (K.mode() === 'deck') ptr.on = 0; else if (K.mode() === 'preview') K.send('ptr', { out: 1 }, true); });
  K.on(function (m) { if (m.type !== 'ptr' || K.mode() !== 'audience') return; if (m.d.out) ptr.on = 0; else setPtr(m.d.x, m.d.y); });

  /* ---- 画一帧 ---- */
  function push(px, py, x, y, R, out) { /* 目标位移：离鼠标越近推得越远 */
    var dx = x - px, dy = y - py, d = Math.sqrt(dx * dx + dy * dy);
    if (d >= R || d < 0.001) { out[0] = 0; out[1] = 0; return; }
    var f = 1 - d / R; f = f * f * R * 0.55; out[0] = dx / d * f; out[1] = dy / d * f;
  }
  var tmp = [0, 0];
  function draw(it, t, live) {
    var ctx = it.ctx, w = it.w, h = it.h, dpr = it.dpr, k = it.k, dark = it.dark;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, it.cv.width, it.cv.height);
    var base = it.col.ink, hiC = it.col.hi, aBase = dark ? 0.34 : 0.15, aHi = dark ? 0.9 : 0.5;
    var act = ptr.on && live ? Math.max(0, 1 - (performance.now() - ptr.at - 2500) / 1500) : 0; if (act > 1) act = 1;
    var px = ptr.x * w, py = ptr.y * h, R = w * 0.16, n = 0, i, x, y, m, a;
    /* 一道斜着扫过去的亮波：经过的字符亮一下，约 9 秒一趟 */
    var crest = (t * 0.17) % 1.7 - 0.35, cb;
    /* 远：方点阵，沿对角线起伏 */
    var ds = Math.max(2, w * 0.0021) * dpr;
    for (i = 0; i < it.dots.length; i += 2) {
      x = it.dots[i]; y = it.dots[i + 1]; m = it.mask(x / w, y / h) * k; if (m < 0.03) continue;
      var wv = 0.5 + 0.5 * Math.sin(x * 0.006 + y * 0.004 - t * 0.7);
      cb = (x / w * 0.8 + y / h * 0.2 - crest) / 0.06; cb = Math.exp(-cb * cb); wv = Math.min(1, wv + cb);
      var j = i >> 1; if (live) { if (act) push(px, py, x, y, R, tmp); else { tmp[0] = tmp[1] = 0; }
        it.ddx[j] += (tmp[0] * act - it.ddx[j]) * (tmp[0] ? 0.22 : 0.05); it.ddy[j] += (tmp[1] * act - it.ddy[j]) * (tmp[1] ? 0.22 : 0.05); }
      var moved = Math.abs(it.ddx[j]) + Math.abs(it.ddy[j]) > 1.5;
      ctx.globalAlpha = Math.min(1, m * (dark ? 0.5 : 0.34) * (0.25 + 0.75 * wv) + (moved ? 0.35 : 0));
      ctx.fillStyle = moved || wv > 0.93 ? it.col.dotHi : it.col.dot;
      var s2 = ds * (0.8 + 0.5 * wv); ctx.fillRect((x + it.ddx[j]) * dpr - s2 / 2, (y + it.ddy[j]) * dpr - s2 / 2, s2, s2); n++;
    }
    /* 中、近：字符行 */
    for (var li = level >= 1 ? 1 : 0; li < it.layers.length; li++) {
      var Ly = it.layers[li], L = Ly.L, A = atlas(Math.round(L.px), base, dpr), H = atlas(Math.round(L.px), hiC, dpr), cw = Ly.cw, cell = A.cell;
      for (var r = 0; r < Ly.rows.length; r++) {
        var row = Ly.rows[r], len = row.str.length, span = len * cw, off = ((t * row.sp * w) % span + span) % span;
        for (var c = 0; c < len; c++) {
          var ch = row.str[c]; if (!ch) continue;
          x = c * cw - off; if (x < -cw) x += span; if (x > w + cw) continue;
          y = row.y + Math.sin(x * 0.0042 + t * 0.55 + row.ph) * h * L.amp;
          m = it.mask(x / w, y / h) * k; if (m < 0.04) { if (live && (row.dx[c] || row.dy[c])) { row.dx[c] = row.dy[c] = 0; } continue; }
          if (live) { if (act) push(px, py, x, y, R, tmp); else { tmp[0] = tmp[1] = 0; }
            row.dx[c] += (tmp[0] * act - row.dx[c]) * (tmp[0] ? 0.2 : 0.045); row.dy[c] += (tmp[1] * act - row.dy[c]) * (tmp[1] ? 0.2 : 0.045); }
          cb = (x / w * 0.8 + y / h * 0.2 - crest) / 0.07; cb = Math.exp(-cb * cb);
          var mv = Math.abs(row.dx[c]) + Math.abs(row.dy[c]) > 2, hi = row.hi[c] || mv || cb > 0.75;
          var br = 0.45 + 0.55 * Math.sin(x * 0.0016 - t * 0.21 + row.ph * 2 + r * 0.7); /* 一团一团的明暗，不是满屏匀的 */
          a = m * L.a * (hi ? aHi : aBase) * (0.35 + 0.65 * br * br) * (1 + 1.6 * cb) + (mv ? 0.25 * m : 0); if (a < 0.015) continue;
          ctx.globalAlpha = a > 1 ? 1 : a;
          var At = hi ? H : A;
          ctx.drawImage(At.c, At.map[ch] * cell, 0, cell, cell, (x + row.dx[c]) * dpr - cell / 2, (y + row.dy[c]) * dpr - cell / 2, cell, cell); n++;
        }
      }
    }
    ctx.globalAlpha = 1; stat.glyphs = n;
  }

  /* ---- 循环与开关 ---- */
  function enabled() { try { return localStorage.getItem(SW) !== '0'; } catch (e) { return true; } }
  function canRun(i) {
    var mode = K.mode(); if (STATIC || (mode !== 'deck' && mode !== 'audience')) return false;
    if (!items[i] || document.hidden || window.__lowPowerMode || !enabled() || level >= 2) return false;
    if (B.classList.contains('kit-video-on') || B.classList.contains('kit-gate-on')) return false;
    return true;
  }
  var raf = 0, last = 0, cur = -1, t0 = performance.now(), acc = 0, frames = 0, win = 0, slow = 0, staticDrawn = -1;
  function loop(now) {
    raf = 0; var i = K.index(), it = items[i];
    if (!it) { stat.live = false; return; }
    var live = canRun(i);
    if (live) {
      if (now - last >= 31) {
        if (fit(it)) { var c0 = performance.now(); draw(it, (now - t0) / 1000, true); acc += performance.now() - c0; frames++; }
        last = now;
        if (!win) win = now;
        if (now - win >= 2000) { /* 每 2 秒看一次：帧率持续低于 20 先去掉中层，再不行就静态 */
          stat.fps = frames * 1000 / (now - win); stat.cost = acc / Math.max(1, frames);
          if (stat.fps < 20 && !document.hidden) { if (++slow >= 2) { level++; slow = 0; console.info('[deck-kit] 背景帧率偏低（' + stat.fps.toFixed(0) + '），降一级：' + level); } } else slow = 0;
          win = now; frames = 0; acc = 0;
        }
      }
      staticDrawn = -1; stat.live = true; stat.level = level; schedule();
    } else {
      stat.live = false; win = 0; frames = 0; acc = 0;
      if (staticDrawn !== i && fit(it)) { draw(it, 12.5, false); staticDrawn = i; }
    }
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(loop); }
  function wake() { staticDrawn = -1; win = 0; schedule(); }
  K.onSlide(function (i, prev) {
    /* 离开的那页保留最后一帧到翻页动画结束，再把画布缩回去省内存 */
    if (items[prev]) setTimeout(function () { if (K.index() !== prev) { items[prev].cv.width = items[prev].cv.height = 1; items[prev].layers = null; } }, 1300);
    ptr.on = K.mode() === 'deck' ? ptr.on : 0; wake();
  });
  ['resize', 'storage'].forEach(function (n) { addEventListener(n, wake); });
  document.addEventListener('visibilitychange', wake);
  new MutationObserver(wake).observe(B, { attributes: true, attributeFilter: ['class'] });
  setInterval(schedule, 1000);

  function toggle() { var on = !enabled(); try { localStorage.setItem(SW, on ? '1' : '0'); } catch (e) {} if (on) level = 0; wake(); paintBtn(); }
  addEventListener('keydown', function (e) {
    if ((e.key !== 'e' && e.key !== 'E') || e.metaKey || e.ctrlKey || e.altKey || K.editable(e.target)) return;
    var mode = K.mode(); if (mode === 'deck' || mode === 'presenter') toggle();
  });
  function paintBtn() { var b = document.getElementById('kit-field-btn'); if (!b) return; b.textContent = '动效' + (enabled() ? '开' : '关'); b.classList.toggle('is-active', false); }
  setInterval(function () { /* 演讲者视图「当前页」工具排里的开关（放顶栏会把别的按钮挤变形） */
    var tools = document.querySelector('.ppt-annotation-tools'); if (!tools || document.getElementById('kit-field-btn')) return;
    var b = document.createElement('button'); b.id = 'kit-field-btn'; b.type = 'button'; b.className = 'ppt-ui-btn'; b.title = '背景动效开关（E）'; b.onclick = function () { toggle(); b.blur(); };
    tools.insertBefore(b, tools.firstChild); paintBtn();
  }, 600);
  K.field = { stats: function () { stat.ptr = !!ptr.on; stat.on = enabled(); return stat; }, toggle: toggle, enabled: enabled };
  wake();
})();
