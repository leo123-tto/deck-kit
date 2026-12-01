/* deck-kit · enter：入场动效。给元素写 data-in（up 默认 / left / right / fade / scale / draw），翻到这页时按先后顺序出现。
   只在真正放映的窗口（单窗口、投屏）跑；演讲者窗口、预览小窗、静态模式（B 键或 ?static=1）、总览宫格里一律直接显示最终样子。 */
(function () {
  var K = window.DeckKit; if (!K) return;
  var B = document.body, STATIC = new URLSearchParams(location.search).get('static') === '1';
  K.slides.forEach(function (s) { var n = 0; s.querySelectorAll('[data-in]').forEach(function (el) {
    if (el.dataset.i) n = +el.dataset.i; el.style.setProperty('--i', n); n++; }); });
  function on() { var m = K.mode(); return !STATIC && (m === 'deck' || m === 'audience') && !window.__lowPowerMode; }
  function apply() { B.classList.toggle('kit-anim', on()); }
  K.onSlide(function (i) {
    apply(); var s = K.slides[i]; if (!s) return;
    /* 只有当前页先藏后出；其余页保持最终样子（总览、校验测量、翻回去时都不会看到半截） */
    K.slides.forEach(function (x, j) { x.classList.toggle('k-cur', j === i); });
    s.classList.remove('is-in'); void s.offsetWidth;
    setTimeout(function () { if (K.index() === i) s.classList.add('is-in'); }, 340);
  });
  new MutationObserver(apply).observe(B, { attributes: true, attributeFilter: ['class'] });
  apply();
})();
