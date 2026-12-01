/* deck-kit · video：任何一页放了 <video data-kit-video>，自动具备这套遥控。

   谁出声：只有「投屏窗口」（和没开演讲者模式时的单窗口）真的播放。演讲者窗口、预览小窗里的 video 永远不 play()，
   预览小窗只按投屏报回来的时间跳帧当缩略画面，所以不会有回声。
   谁说了算：投屏窗口是唯一的事实来源，每 250 毫秒报一次状态（播到哪、是否铺满、是否全屏、有没有被点过）；
   演讲者这边只发指令、显示状态，超过 2.5 秒没收到就显示「投屏无响应」。
   全屏：浏览器不允许别的窗口替它进系统全屏，所以投屏窗口打开时有一层「点这里进入全屏」，点一下同时满足
   「全屏要本窗口手势」和「带声音播放要本窗口手势」两条限制；播放时视频铺满投屏窗口（#kit-stage）。

   键位（演讲者窗口 / 单窗口，停在有视频的那页时）：
     → ↓ PageDown 空格   还没播：开始播；暂停中：继续；播完：收起视频并翻下一页；播放中：→ 不动作，空格暂停
     ← ↑ PageUp          视频开着：收起视频回到这页；没开：照常翻上一页
     Esc                 视频开着：收起视频回到这页
     Shift+← / Shift+→   退 / 进 10 秒        K  播放 / 暂停 */
(function () {
  var K = window.DeckKit; if (!K) return;
  var vids = {}; /* slide index -> 页面里的 <video data-kit-video>（只当封面用，从不播放） */
  K.slides.forEach(function (s, i) {
    var v = s.querySelector('video[data-kit-video]'); if (!v) return;
    v.muted = true; v.controls = false; v.removeAttribute('autoplay'); vids[i] = v;
  });
  K.videoSlides = Object.keys(vids).map(Number);
  var B = document.body, FWD = ['ArrowRight', 'ArrowDown', 'PageDown', ' '], BACK = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function src(i) { return vids[i].getAttribute('src') || (vids[i].querySelector('source') || {}).src || ''; }

  /* ================= 本地播放器：投屏窗口、单窗口用；预览小窗里只用来跳帧 ================= */
  var stage = null, sv = null, P = { vid: -1, open: false, err: '' }, gateClicked = false;
  function ensureStage() {
    if (stage) return;
    stage = document.createElement('div'); stage.id = 'kit-stage';
    sv = document.createElement('video'); sv.playsInline = true; sv.preload = 'auto';
    stage.appendChild(sv); B.appendChild(stage);
    if (K.mode() === 'preview') { sv.muted = true; sv.volume = 0; }
    if (K.mode() === 'deck') sv.controls = true;
    if (K.audio && (K.mode() === 'deck' || K.mode() === 'audience')) K.audio.attach(sv); /* 声音从哪个设备出：见 audio.js */
    ['play', 'pause', 'ended', 'seeked', 'loadedmetadata', 'error'].forEach(function (n) { sv.addEventListener(n, function () {
      if (n === 'error' && P.open) { P.err = 'error'; show(false); }
      beat(true); paintLocal(); }); });
  }
  function load(i) { ensureStage(); if (P.vid === i) return; P.vid = i; P.err = ''; sv.src = src(i); sv.load(); }
  function show(on) { ensureStage(); P.open = !!on; stage.classList.toggle('on', P.open); B.classList.toggle('kit-video-on', P.open); paintLocal(); }
  function localState() {
    if (P.err) return P.err === 'NotAllowedError' ? 'blocked' : 'error';
    if (!P.open) return 'idle';
    return sv.ended ? 'ended' : sv.paused ? 'paused' : 'playing';
  }
  function localPlay() {
    var i = K.index(); if (!vids[i] || K.mode() === 'preview' || K.mode() === 'presenter') return;
    load(i); P.err = ''; sv.muted = false; sv.volume = 1; if (sv.ended) sv.currentTime = 0; show(true);
    var p = sv.play();
    /* 放不出声音就明说，绝不改成静音偷偷播 */
    if (p && p.catch) p.catch(function (e) { if (e && e.name === 'AbortError') return; P.err = (e && e.name) || 'error'; show(false); beat(true); });
    beat(true);
  }
  function localPause() { if (sv) sv.pause(); beat(true); }
  function localClose() { if (!sv) return; sv.pause(); show(false); try { sv.currentTime = 0; } catch (e) {} beat(true); } /* 收起就回到开头，再播是从头 */
  function localSeek(t) { if (!sv || !isFinite(sv.duration)) return; sv.currentTime = Math.max(0, Math.min(sv.duration - 0.05, t)); beat(true); }
  function localCmd(a, x) {
    if (a === 'play') localPlay(); else if (a === 'pause') localPause(); else if (a === 'close') localClose();
    else if (a === 'seek') localSeek(x); else if (a === 'seekBy') localSeek((sv ? sv.currentTime : 0) + x);
    else if (a === 'restart') { if (sv) sv.currentTime = 0; localPlay(); }
  }
  function paintLocal() { /* 页面里那块封面上的播放钮：视频开着时藏起来 */
    K.slides.forEach(function (s, i) { if (vids[i]) s.classList.toggle('kit-video-live', P.open && P.vid === i); });
  }

  /* ---- 投屏窗口：状态上报 ---- */
  function isFs() { return !!document.fullscreenElement || (innerHeight >= screen.height - 2 && innerWidth >= screen.width - 2); }
  function activated() { try { if (navigator.userActivation) return navigator.userActivation.hasBeenActive; } catch (e) {} return gateClicked; }
  /* 能不能出声：点过当然能；没点过时，浏览器有时也放行（比如这个窗口是演讲者按 P 开出来的）。
     用一个不发声的 AudioContext 探一下：浏览器对它用的是同一套自动播放规则，放行就是 running */
  var soundOk = false, probe = null;
  function canSound() {
    if (soundOk || activated()) return (soundOk = true);
    try { if (!probe) probe = new (window.AudioContext || window.webkitAudioContext)(); if (probe.state === 'running') soundOk = true; } catch (e) {}
    return soundOk;
  }
  var lastBeat = 0;
  function beat(force) {
    if (K.mode() !== 'audience') return;
    var now = Date.now(); if (!force && now - lastBeat < (P.open ? 240 : 900)) return; lastBeat = now;
    var i = K.index();
    K.send('vstat', { idx: i, has: !!vids[i], st: localState(), t: sv ? sv.currentTime : 0, dur: sv && isFinite(sv.duration) ? sv.duration : 0,
      open: P.open, fs: isFs(), act: canSound(), gate: gateClicked });
  }
  setInterval(function () { beat(false); }, 120);
  ['fullscreenchange', 'resize'].forEach(function (n) { addEventListener(n, function () { beat(true); }); });
  document.addEventListener('fullscreenchange', function () { beat(true); });

  /* ---- 投屏窗口：开讲前点一次的遮罩 ---- */
  function goFullscreen() { try { var p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  function mountGate() {
    var g = document.createElement('div'); g.id = 'kit-gate';
    g.innerHTML = '<div class="kit-gate-box"><div class="kit-gate-mark"></div><div class="kit-gate-big">点这里进入全屏</div>'
      + '<div class="kit-gate-sub">先把这个窗口拖到投影那块屏上，再点</div></div>';
    g.addEventListener('click', function (e) {
      e.stopPropagation(); gateClicked = true; goFullscreen(); g.remove(); B.classList.remove('kit-gate-on'); beat(true);
      setTimeout(function () { beat(true); }, 400);
    });
    B.appendChild(g); B.classList.add('kit-gate-on');
    /* 之后如果退出了全屏（比如误按 Esc）：在投屏窗口任意位置点一下就回到全屏，屏幕上不出现任何提示 */
    addEventListener('click', function () { if (gateClicked && !isFs()) goFullscreen(); });
  }

  /* ================= 遥控端状态（演讲者窗口看投屏报回来的；单窗口看自己） ================= */
  var R = { at: 0, d: null }, armed = false, pendingUntil = 0, note = '', noteUntil = 0;
  function fresh() { return R.d && Date.now() - R.at < 2500; }
  function state() { /* 统一成 {st, open, t, dur, live} */
    if (K.mode() === 'deck') return { st: localState(), open: P.open, t: sv ? sv.currentTime : 0, dur: sv && isFinite(sv.duration) ? sv.duration : 0, live: true, fs: true, act: true };
    if (!fresh()) return { st: 'offline', open: false, t: 0, dur: 0, live: false, fs: false, act: false };
    var d = R.d, here = d.idx === K.index() && d.has;
    return { st: here ? d.st : 'idle', open: here && d.open, t: here ? d.t : 0, dur: here ? d.dur : 0, live: true, fs: d.fs, act: d.act, sync: d.idx === K.index() };
  }
  function cmd(a, x) {
    if (K.mode() === 'deck') { localCmd(a, x); return; }
    if (K.mode() === 'presenter') { K.send('vcmd', { a: a, x: x, idx: K.index() }); if (a === 'play' || a === 'restart') pendingUntil = Date.now() + 1200; }
  }
  K.video = { cmd: cmd, state: state };

  K.on(function (m) {
    var mode = K.mode();
    if (m.type === 'vstat' && (mode === 'presenter' || mode === 'preview')) {
      R.at = Date.now(); R.d = m.d;
      if (m.d.st !== 'idle' || m.d.open) pendingUntil = 0;
      if (m.d.st === 'blocked' || m.d.st === 'error') m.d.act = m.d.st === 'blocked' ? false : m.d.act;
      if (mode === 'presenter') paintPanel(); else followPreview();
    }
    if (m.type === 'vcmd' && mode === 'audience') {
      if (m.d.idx !== K.index()) { beat(true); return; }
      localCmd(m.d.a, m.d.x);
    }
  });

  /* 预览小窗：不播放，只把画面跳到投屏报的时间；视频开着时也铺满小窗，演讲者看到的就是投屏上的样子 */
  function followPreview() {
    var d = R.d, i = K.index(); if (!d || !vids[i] || d.idx !== i) { if (stage) show(false); return; }
    if (!d.open) { if (stage) show(false); return; }
    load(i); show(true); sv.muted = true;
    if (!sv.seeking && Math.abs(sv.currentTime - d.t) > 0.3) { try { sv.currentTime = d.t; } catch (e) {} }
  }

  /* ---- 翻页：离开就停，回来从头 ---- */
  K.onSlide(function (i) {
    var mode = K.mode();
    if (stage) { sv.pause(); show(false); P.err = ''; if (P.vid !== i) { try { sv.removeAttribute('src'); sv.load(); } catch (e) {} P.vid = -1; } else { try { sv.currentTime = 0; } catch (e) {} } }
    armed = !!vids[i]; pendingUntil = 0; note = '';
    if (vids[i] && (mode === 'audience' || mode === 'deck')) { load(i); try { sv.currentTime = 0; } catch (e) {} }
    beat(true); if (mode === 'presenter') paintPanel();
  });

  /* ---- 键盘 ---- */
  addEventListener('keydown', function (e) {
    if (K.passing || e.metaKey || e.ctrlKey || e.altKey) return;
    var mode = K.mode(); if (mode !== 'deck' && mode !== 'presenter') return;
    if (K.editable(e.target) || K.busy()) return;
    if (!vids[K.index()]) return;
    var s = state(), k = e.key, eat = function () { e.preventDefault(); e.stopImmediatePropagation(); };
    if (s.open) {
      if (k === 'Escape' || BACK.indexOf(k) >= 0 && !e.shiftKey) { eat(); cmd('close'); return; }
      if (e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) { eat(); cmd('seekBy', k === 'ArrowRight' ? 10 : -10); return; }
      if (s.st === 'ended' && FWD.indexOf(k) >= 0) { cmd('close'); return; }           /* 不截：收起视频，同一下翻到下一页 */
      if (k === ' ' || k === 'k' || k === 'K') { eat(); cmd(s.st === 'playing' ? 'pause' : 'play'); return; }
      if (FWD.indexOf(k) >= 0) { eat(); if (s.st === 'paused') cmd('play'); return; }   /* 播放中再按 → 不动作，防翻页笔连击 */
      return;
    }
    if (FWD.indexOf(k) < 0 && k !== 'k' && k !== 'K') return;
    if (Date.now() < pendingUntil) { eat(); return; }                                   /* 刚发了播放、投屏还没回话 */
    if (!armed) return;                                                                 /* 这页已经播过或退出过：照常翻页 */
    eat(); armed = false;
    if (mode === 'presenter' && !s.live) { flash('投屏无响应，视频没放。再按一次翻到下一页'); return; }
    cmd('play');
  }, true);

  /* ---- 页面里的播放钮（单窗口直接点） ---- */
  K.slides.forEach(function (s, i) {
    if (!vids[i]) return;
    var box = vids[i].closest('.kit-video') || vids[i].parentNode;
    box.addEventListener('click', function () { if (K.mode() === 'deck') { armed = false; cmd('play'); } });
  });

  /* ================= 演讲者窗口：状态面板 ================= */
  var panel = null, chip = null, dragging = false;
  function flash(t) { note = t; noteUntil = Date.now() + 6000; paintPanel(); }
  function mountPanel() {
    var card = document.querySelector('#ppt-presenter .ppt-stage-card'); if (!card || panel) return;
    panel = document.createElement('div'); panel.id = 'kit-vpanel'; panel.hidden = true;
    panel.innerHTML = '<div class="kv-row"><span class="kv-state" data-kv="state"></span><span class="kv-time" data-kv="time"></span><span class="kv-where" data-kv="where"></span></div>'
      + '<input class="kv-bar" data-kv="bar" tabindex="-1" type="range" min="0" max="100" step="0.1" value="0" aria-label="进度">'
      + '<div class="kv-row"><button class="ppt-ui-btn kv-main" data-kv="toggle" type="button"></button>'
      + '<button class="ppt-ui-btn" data-kv="b10" type="button">退 10 秒</button><button class="ppt-ui-btn" data-kv="f10" type="button">进 10 秒</button>'
      + '<button class="ppt-ui-btn" data-kv="restart" type="button">从头播</button><button class="ppt-ui-btn" data-kv="close" type="button">收起视频（Esc）</button>'
      + '<span class="kv-warn" data-kv="warn"></span></div>';
    card.appendChild(panel);
    var q = function (n) { return panel.querySelector('[data-kv="' + n + '"]'); };
    q('toggle').onclick = function () { var s = state(); armed = false; cmd(s.st === 'playing' ? 'pause' : 'play'); this.blur(); };
    q('b10').onclick = function () { cmd('seekBy', -10); this.blur(); };
    q('f10').onclick = function () { cmd('seekBy', 10); this.blur(); };
    q('restart').onclick = function () { armed = false; cmd('restart'); this.blur(); };
    q('close').onclick = function () { cmd('close'); this.blur(); };
    var bar = q('bar');
    bar.addEventListener('pointerdown', function () { dragging = true; });
    bar.addEventListener('pointerup', function () { dragging = false; bar.blur(); });
    bar.addEventListener('input', function () { cmd('seek', +bar.value); });
    bar.addEventListener('change', function () { dragging = false; cmd('seek', +bar.value); bar.blur(); });
    bar.addEventListener('keydown', function (e) { e.preventDefault(); }); /* 方向键留给翻页和遥控，不让滑块自己吃掉 */
    var sync = document.getElementById('ppt-sync');
    if (sync && !chip) { chip = document.createElement('span'); chip.id = 'kit-aud'; chip.className = 'ppt-sync'; sync.parentNode.insertBefore(chip, sync.nextSibling); }
  }
  var LABEL = { idle: '未播放', playing: '正在播放', paused: '已暂停', ended: '已播完', blocked: '放不出来', error: '视频出错', offline: '投屏无响应' };
  function paintPanel() {
    if (K.mode() !== 'presenter') return;
    mountPanel(); if (!panel) return;
    var s = state();
    if (chip) {
      var t = !s.live ? '投屏 · 无响应' : !s.act ? '投屏 · 还没点过，没声音' : !s.fs ? '投屏 · 未全屏' : '投屏 · 已全屏，有声';
      chip.textContent = t; chip.dataset.state = !s.live ? 'disconnected' : (!s.act || !s.fs) ? 'blocked' : 'synced';
    }
    var has = !!vids[K.index()]; panel.hidden = !has; if (!has) return;
    var q = function (n) { return panel.querySelector('[data-kv="' + n + '"]'); };
    panel.dataset.state = s.st;
    q('state').textContent = LABEL[s.st] || s.st;
    q('time').textContent = fmt(s.t) + ' / ' + fmt(s.dur);
    q('where').textContent = !s.live ? '' : s.open ? (s.fs ? '投屏：全屏播放中' : '投屏：铺满窗口（窗口未全屏）') : '投屏：幻灯页';
    var bar = q('bar'); if (s.dur) bar.max = s.dur; if (!dragging) bar.value = s.t; bar.style.setProperty('--p', (s.dur ? s.t / s.dur * 100 : 0) + '%');
    q('toggle').textContent = s.st === 'playing' ? '暂停（空格）' : s.st === 'paused' ? '继续（空格）' : s.st === 'ended' ? '再播一遍' : '播放（空格 / →）';
    var w = '';
    if (Date.now() < noteUntil) w = note;
    else if (!s.live) w = '投屏窗口没有回应。点上面「重新打开观众屏」';
    else if (s.st === 'blocked' || !s.act) w = '投屏窗口还没点过，声音放不出来。到投屏窗口点一下';
    else if (s.st === 'error') w = '视频文件打不开';
    else if (!s.fs) w = '投屏窗口还没全屏：到投屏窗口点一下';
    q('warn').textContent = w;
  }
  setInterval(function () {
    var mode = K.mode();
    if (mode === 'presenter') { if (stage && P.open) localClose(); paintPanel(); }
    else if (mode === 'preview' && !fresh() && stage && P.open) show(false);
  }, 300);

  if (K.mode() === 'audience') mountGate();
})();
