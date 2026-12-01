/* deck-kit · core：窗口身份、两窗口之间的消息、翻页通知、演讲者预览里的按键转发
   模板（guizang template-swiss）自己的同步只管翻页，而且会丢掉不认识的消息，所以这里另开一条线。 */
(function () {
  var B = document.body, Q = new URLSearchParams(location.search);
  var K = window.DeckKit = {};

  /* deck = 单窗口放映；presenter = 演讲者窗口；audience = 投屏窗口；preview = 演讲者窗口里的预览小窗 */
  K.mode = function () {
    var c = B.classList, q = Q.get('mode');
    if (c.contains('ppt-audience') || q === 'audience') return 'audience';
    if (c.contains('ppt-preview') || q === 'preview') return 'preview';
    return c.contains('ppt-presenter') ? 'presenter' : 'deck';
  };
  K.session = function () {
    var s = Q.get('session'); if (s) return s;
    try { return window.__pptPresenter.debugState().session; } catch (e) { return ''; }
  };
  K.slides = [].slice.call(document.querySelectorAll('#deck > .slide'));
  K.index = function () { return window.__currentSlideIndex || 0; };
  K.editable = function (t) { return !!(t && t.type !== 'range' && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))); };
  /* 演讲者视图里开着宫格或对话框、单窗口开着总览时，按键归它们，各模块不要截 */
  K.busy = function () {
    var ov = document.getElementById('overview'); if (ov && ov.style.display === 'block') return true;
    var dlg = document.getElementById('ppt-dialog'); if (dlg && !dlg.hidden) return true;
    try { if (window.__pptPresenter.debugState().presenterOverviewOn) return true; } catch (e) {}
    if (K.audioPanelOpen && K.audioPanelOpen()) return true;
    return false;
  };

  /* ---- 消息：BroadcastChannel 和 localStorage 的 storage 事件各发一份，按随机号去重；file:// 下两条都通 ---- */
  var KEY = 'deckkit-sync:' + location.pathname, bc = null, seen = {}, order = [], subs = [];
  function recv(m) {
    if (!m || m.__kit !== 1 || m.session !== K.session() || seen[m.n]) return;
    seen[m.n] = 1; order.push(m.n); if (order.length > 400) delete seen[order.shift()];
    for (var i = 0; i < subs.length; i++) { try { subs[i](m); } catch (e) { console.error(e); } }
  }
  try { bc = new BroadcastChannel(KEY); bc.onmessage = function (e) { recv(e.data); }; } catch (e) {}
  addEventListener('storage', function (e) {
    if (e.key !== KEY || !e.newValue) return;
    try { recv(JSON.parse(e.newValue)); } catch (_) {}
  });
  /* light = 高频的小消息（鼠标位置）：只走 BroadcastChannel，不写 localStorage；没有 BroadcastChannel 时降到每秒 10 次以内 */
  var lightAt = 0;
  K.send = function (type, d, light) {
    var m = { __kit: 1, session: K.session(), from: K.mode(), type: type, d: d || {}, n: Date.now().toString(36) + Math.random().toString(36).slice(2) };
    seen[m.n] = 1; order.push(m.n);
    try { if (bc) bc.postMessage(m); } catch (e) {}
    if (light) { if (bc || Date.now() - lightAt < 100) return; lightAt = Date.now(); }
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
  };
  K.on = function (f) { subs.push(f); };

  /* ---- 翻页通知：模板翻页时改 #deck 的 transform ---- */
  var cur = -1, slideSubs = [];
  function tick() { var i = K.index(); if (i === cur) return; var prev = cur; cur = i;
    for (var j = 0; j < slideSubs.length; j++) { try { slideSubs[j](i, prev); } catch (e) { console.error(e); } } }
  K.onSlide = function (f) { slideSubs.push(f); };
  var deck = document.getElementById('deck');
  if (deck) new MutationObserver(tick).observe(deck, { attributes: true, attributeFilter: ['style'] });
  setInterval(tick, 150); setTimeout(tick, 0);

  /* ---- 按键转发：演讲者在预览小窗里点过以后焦点留在小窗里，翻页等按键转回演讲者窗口 ----
     passing > 0 表示这一下是内嵌演示「交回来」的翻页键，各模块不要再截 */
  K.passing = 0; K.passSources = [];
  var FWD = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End', 'Escape', '0', '1', '2', '3', 'd', 'D', 'm', 'M', 'k', 'K', 'e', 'E', 's', 'S'];
  addEventListener('keydown', function (e) {
    if (K.mode() !== 'preview' || parent === window || e.metaKey || e.ctrlKey || e.altKey) return;
    if (FWD.indexOf(e.key) < 0) return;
    e.preventDefault(); parent.postMessage({ cbDeckKey: e.key, shift: e.shiftKey ? 1 : 0 }, '*');
  });
  /* 投屏窗口也转：他刚在投屏窗口点过「进入全屏」，键盘焦点还留在那边，这时按翻页笔要照样管用。
     Esc 不转（在全屏窗口里按 Esc 是浏览器退出全屏，页面收不到） */
  var AUD = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End', 'k', 'K', 'e', 'E'];
  addEventListener('keydown', function (e) {
    if (K.mode() !== 'audience' || e.metaKey || e.ctrlKey || e.altKey || AUD.indexOf(e.key) < 0) return;
    e.preventDefault(); K.send('key', { key: e.key, shift: e.shiftKey ? 1 : 0 });
  });
  K.on(function (m) {
    if (m.type !== 'key' || K.mode() !== 'presenter') return;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: m.d.key, shiftKey: !!m.d.shift, bubbles: true }));
  });
  addEventListener('message', function (e) {
    var d = e.data; if (!d || e.source === window || !d.cbDeckKey) return;
    var fromDemo = K.passSources.some(function (f) { return f.contentWindow === e.source; });
    K.passSources.forEach(function (f) { try { f.blur(); } catch (_) {} });
    var pass = d.cbPass || (fromDemo ? 1 : 0);
    if (K.mode() === 'preview' && parent !== window) { parent.postMessage({ cbDeckKey: d.cbDeckKey, cbPass: pass, shift: d.shift }, '*'); return; }
    if (pass) K.passing++;
    /* 发在 body 上而不是 window 上：这样各模块在 window 捕获阶段的拦截一定排在模板自己的按键处理前面 */
    try { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: d.cbDeckKey, shiftKey: !!d.shift, bubbles: true })); }
    finally { if (pass) K.passing--; }
  });
})();
