/* deck-kit · steps：分步出现。给元素写 data-step="1"、"2"…，翻页键按一下出一层，出完再按才翻页；往回按一层层收。
   - 从前一页翻过来：从第 0 层开始；从后一页退回来：全部已出
   - 演讲者窗口说了算，投屏窗口和预览小窗跟着；预览小窗里还没出的层显示成半透明，演讲者看得到后面还有什么
   - 默认全部可见：脚本没跑、总览宫格、导出截图（地址加 ?steps=all）时都是出齐的样子 */
(function () {
  var K = window.DeckKit; if (!K) return;
  var Q = new URLSearchParams(location.search), ALL = Q.get('steps') === 'all' || Q.get('static') === '1';
  var max = {}, cur = {}, last = null;
  K.slides.forEach(function (s, i) { var m = 0;
    s.querySelectorAll('[data-step]').forEach(function (el) { m = Math.max(m, +el.dataset.step || 0); });
    if (m) { max[i] = m; cur[i] = m; } });
  if (!Object.keys(max).length || ALL) return;
  var FWD = ['ArrowRight', 'ArrowDown', 'PageDown', ' '], BACK = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  function paint(i) { var s = K.slides[i], k = cur[i];
    s.querySelectorAll('[data-step]').forEach(function (el) { el.classList.toggle('kit-step-off', +el.dataset.step > k); }); }
  function set(i, k, share) { if (!max[i]) return; cur[i] = Math.max(0, Math.min(max[i], k)); paint(i);
    if (share && K.mode() === 'presenter') K.send('step', { idx: i, k: cur[i] }); }
  K.steps = { at: function (i) { return cur[i]; }, max: function (i) { return max[i] || 0; } };

  K.onSlide(function (i, prev) {
    if (!max[i]) return;
    var mode = K.mode(), start = prev > i ? max[i] : 0;
    if ((mode === 'audience' || mode === 'preview') && last && last.idx === i && Date.now() - last.at < 1500) start = last.k;
    set(i, start, true);
  });
  K.on(function (m) {
    if (m.type !== 'step') return; var mode = K.mode(); if (mode !== 'audience' && mode !== 'preview') return;
    last = { idx: m.d.idx, k: m.d.k, at: Date.now() }; set(m.d.idx, m.d.k);
  });
  /* 演讲者每秒重发一次当前层数，投屏窗口重开或漏收也能对上 */
  setInterval(function () { var i = K.index(); if (K.mode() === 'presenter' && max[i]) K.send('step', { idx: i, k: cur[i] }); }, 1000);

  addEventListener('keydown', function (e) {
    if (K.passing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    var mode = K.mode(); if (mode !== 'deck' && mode !== 'presenter') return;
    if (K.editable(e.target) || K.busy()) return;
    var i = K.index(); if (!max[i]) return;
    var f = FWD.indexOf(e.key) >= 0, b = BACK.indexOf(e.key) >= 0; if (!f && !b) return;
    if (f && cur[i] < max[i]) { e.preventDefault(); e.stopImmediatePropagation(); set(i, cur[i] + 1, true); }
    else if (b && cur[i] > 0) { e.preventDefault(); e.stopImmediatePropagation(); set(i, cur[i] - 1, true); }
  }, true);
})();
