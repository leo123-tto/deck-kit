/* deck-kit · demo：把一个互动网页（iframe）嵌成一页幻灯。页面里放：
     <div data-demo-stage><iframe src="demo/app.html"></iframe></div>
   - 演示网页在每个窗口都固定 1280×720 再整体缩放，各窗口版面一模一样，点击、滚动、鼠标位置才对得上
   - 停在这页时，方向键、空格、翻页笔交给演示，一下点一处；演示到头（还没点过时按 ←、结束卡上按 →）它交回来，照常翻页
   - 演讲者预览、投屏窗口各有一份演示，经 localStorage 的 storage 事件互相重放；投屏上画出演讲者的鼠标（M 键或工具栏「鼠标」开关）
   演示网页那一侧要配合的消息：收 cbDemoKey / cbDemoStep / cbDemoApply，发 cbDemoSync / cbDeckKey（现成的一侧：assets/demo-bridge.js，示例见 examples/basic/demo/app.html） */
(function () {
  var K = window.DeckKit; if (!K) return;
  var stage = document.querySelector('[data-demo-stage]'); if (!stage) return;
  var sec = stage.closest('.slide'), fr = stage.querySelector('iframe'), W = 1280, H = 720, KEY = 'cb-demo-sync';
  K.passSources.push(fr);
  function fit() { var w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; var k = Math.min(w / W, h / H);
    fr.style.height = H + 'px'; fr.style.left = ((w - W * k) / 2) + 'px'; fr.style.top = ((h - H * k) / 2) + 'px'; fr.style.transform = 'scale(' + k + ')'; }
  addEventListener('resize', fit); setTimeout(fit, 0); setInterval(fit, 1000);
  function share(m) { try { localStorage.setItem(KEY, JSON.stringify({ m: m, n: Math.random() })); } catch (e) {} }
  addEventListener('storage', function (e) { if (e.key !== KEY || !e.newValue) return; var m;
    try { m = JSON.parse(e.newValue).m; } catch (_) { return; }
    if (m.k === 'rail') { try { fr.contentWindow.postMessage({ cbDemoStep: m.s }, '*'); } catch (_) {} }
    else { if ((m.k === 'mv' || m.k === 'click') && !cursorOn()) m.nc = 1; try { fr.contentWindow.postMessage({ cbDemoApply: m }, '*'); } catch (_) {} } });
  /* 鼠标模式：投屏窗口的演示里画出演讲者的鼠标和点击（默认开） */
  var KC = 'cb-demo-cursor';
  function cursorOn() { try { return localStorage.getItem(KC) !== '0'; } catch (_) { return true; } }
  function setCursor(on) { try { localStorage.setItem(KC, on ? '1' : '0'); } catch (_) {} paintBtn(); if (!on) share({ k: 'mv', out: 1 }); }
  function paintBtn() { var b = document.getElementById('cb-cursor-btn'); if (!b) return; var on = cursorOn();
    b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (K.mode() !== 'preview' && parent === window) {
    setInterval(function () {
      var tools = document.querySelector('.ppt-annotation-tools'); if (!tools || document.getElementById('cb-cursor-btn')) return;
      var b = document.createElement('button'); b.id = 'cb-cursor-btn'; b.type = 'button'; b.className = 'ppt-ui-btn'; b.title = '鼠标（M）'; b.textContent = '鼠标';
      b.onclick = function () { setCursor(!cursorOn()); };
      var laser = tools.querySelector('[data-ppt-tool="laser"]'); tools.insertBefore(b, laser || null); paintBtn();
    }, 500);
    addEventListener('keydown', function (e) { if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (K.editable(e.target)) return;
      if (K.mode() === 'presenter') setCursor(!cursorOn()); } });
    addEventListener('storage', function (e) { if (e.key === KC) paintBtn(); });
  }
  /* 停在演示页时把翻页键交给演示 */
  var SLIDE = K.slides.indexOf(sec), NAV = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' '];
  addEventListener('keydown', function (e) {
    if (K.passing || e.metaKey || e.ctrlKey || e.altKey || NAV.indexOf(e.key) < 0) return;
    if (K.index() !== SLIDE) return;
    var mode = K.mode(); if (mode === 'audience' || (mode === 'preview' && parent !== window)) return;
    if (K.editable(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try { fr.contentWindow.postMessage({ cbDemoKey: e.key }, '*'); } catch (_) {}
  }, true);
  addEventListener('message', function (e) { var d = e.data; if (!d || e.source !== fr.contentWindow) return;
    if (d.cbDemoSync) share(d.cbDemoSync); });
})();
