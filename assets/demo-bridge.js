/* deck-kit · demo-bridge：让一个互动网页能嵌进幻灯（kit.demo(...)），由翻页笔一步一步地走。
   在你的演示网页里（生成时本文件会拷到 ppt/assets/）：
     <script src="../assets/demo-bridge.js"></script>
     <script>DeckDemo.init({ steps: 4, show: function (i) { ... 把第 i 步画出来 ... } });</script>
   - 翻页键（→ ↓ PageDown 空格 / ← ↑ PageUp）在演示里一下走一步；第一步按 ←、最后一步按 → 交回幻灯照常翻页
   - 演讲者窗口和投屏窗口各有一份演示：走到第几步、点了哪里、鼠标在哪，自动同步到另一边（投屏上画出演讲者的鼠标）
   - 要在页面里用按钮走：DeckDemo.go(i) / DeckDemo.next() / DeckDemo.prev()（按钮只在演示里走，不会翻走幻灯）
   单独打开（不在幻灯里）也能用键盘走。和 js/demo.js 之间的消息：收 cbDemoKey / cbDemoStep / cbDemoApply，发 cbDemoSync / cbDeckKey。 */
(function () {
  var NX = ['ArrowRight', 'ArrowDown', 'PageDown', ' '], PV = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  var S = { i: 0, n: 1, show: function () {} }, replaying = 0, lastLocal = 0, embedded = parent !== window;
  function post(m) { if (embedded) parent.postMessage(m, '*'); }
  function sync(m) { if (!replaying) { lastLocal = Date.now(); post({ cbDemoSync: m }); } }

  function go(i) {
    i = Math.max(0, Math.min(S.n - 1, i | 0)); if (i === S.i) return;
    S.i = i; S.show(i); sync({ k: 'step', s: i });
  }
  function key(k, replay) {
    var dir = NX.indexOf(k) >= 0 ? 1 : PV.indexOf(k) >= 0 ? -1 : 0; if (!dir) return;
    var to = S.i + dir;
    if (to < 0 || to >= S.n) { if (!replay) post({ cbDeckKey: k }); return; } /* 走到头：交回幻灯 */
    go(to);
  }
  function editable(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || editable(e.target)) return;
    if (NX.indexOf(e.key) >= 0 || PV.indexOf(e.key) >= 0) { e.preventDefault(); key(e.key); return; }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); post({ cbDeckKey: e.key }); } /* 鼠标显示开关交给幻灯 */
  });

  /* ---- 同步：点击按元素路径重放，鼠标画成一个指针 ---- */
  function pathOf(el) { var p = []; while (el && el.parentElement) { p.unshift([].indexOf.call(el.parentElement.children, el)); el = el.parentElement; } return p; }
  function byPath(p) { var el = document.documentElement; for (var i = 0; i < p.length && el; i++) el = el.children[p[i]]; return el || null; }
  if (embedded) {
    document.addEventListener('click', function (e) { if (e.isTrusted && !replaying) sync({ k: 'click', p: pathOf(e.target), x: e.clientX, y: e.clientY }); }, true);
    var mq = null, mr = 0;
    document.addEventListener('mousemove', function (e) { if (replaying) return; mq = { k: 'mv', x: e.clientX, y: e.clientY };
      if (!mr) mr = requestAnimationFrame(function () { mr = 0; if (mq) post({ cbDemoSync: mq }); mq = null; }); }, true);
    document.documentElement.addEventListener('mouseleave', function () { mq = null; post({ cbDemoSync: { k: 'mv', out: 1 } }); });
    setInterval(function () { if (!replaying && Date.now() - lastLocal < 60000) post({ cbDemoSync: { k: 'step', s: S.i } }); }, 2000);
  }
  var cur = null;
  function cursor(m) {
    if (!cur) { cur = document.createElement('div');
      cur.style.cssText = 'position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;display:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))';
      cur.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2l16 9.5-6.6 1.6 3.9 7.4-3 1.5-3.9-7.4L4.5 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      document.documentElement.appendChild(cur); }
    if (m.nc || m.out) { cur.style.display = 'none'; return; }
    cur.style.display = 'block'; cur.style.transform = 'translate(' + (m.x - 3) + 'px,' + (m.y - 2) + 'px)';
  }
  function ripple(x, y) { var r = document.createElement('div');
    r.style.cssText = 'position:fixed;left:' + (x - 22) + 'px;top:' + (y - 22) + 'px;width:44px;height:44px;border-radius:50%;border:3px solid #fff;background:rgba(255,255,255,.25);z-index:2147483646;pointer-events:none;transform:scale(.3);transition:transform .45s ease-out,opacity .45s ease-out';
    document.documentElement.appendChild(r); requestAnimationFrame(function () { r.style.transform = 'scale(1.4)'; r.style.opacity = '0'; });
    setTimeout(function () { r.remove(); }, 520); }
  addEventListener('message', function (e) {
    var d = e.data; if (!d) return;
    if (typeof d.cbDemoKey === 'string') { key(d.cbDemoKey); return; }
    if (typeof d.cbDemoStep === 'number') { replaying++; try { go(d.cbDemoStep); } finally { replaying--; } return; }
    var m = d.cbDemoApply; if (!m) return;
    replaying++;
    try {
      if (m.k === 'step') go(m.s);
      else if (m.k === 'mv') cursor(m);
      else if (m.k === 'click') { if (m.x != null) { cursor(m); if (!m.nc) ripple(m.x, m.y); } var el = m.p ? byPath(m.p) : null; if (el) el.click(); }
    } catch (_) {}
    setTimeout(function () { replaying--; }, 150);
  });

  window.DeckDemo = {
    init: function (o) { S.n = Math.max(1, o.steps | 0); S.show = o.show || S.show; S.i = 0; S.show(0); },
    go: go, next: function () { go(S.i + 1); }, prev: function () { go(S.i - 1); },
    step: function () { return S.i; }
  };
})();
