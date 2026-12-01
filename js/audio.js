/* deck-kit · audio：选声音从哪个设备出（接了投影、显示器、蓝牙音箱时不用去系统设置里改）。

   谁出声就改谁：只有投屏窗口（和单窗口放映）里的视频真的出声，所以选择最终落在那个 <video> 的 setSinkId 上。
   演讲者窗口只负责选：选择写进 localStorage（同一台电脑下次打开还在），同时经两窗口通道发给投屏窗口；
   投屏窗口每秒报一次「我现在实际用的是哪个设备」，演讲者这边据此显示。

   浏览器的规矩（2026-11-29 在 Chromium 147 实测，macOS）：
   - 要读到设备名字，必须先允许一次麦克风。这里只用来读名字：拿到就立刻关掉，不录音。
   - 用 http://localhost 打开（ppt 文件夹里的「开讲.command」）：允许一次就记住，下次不再问；设备 id 在两个窗口之间通用，重开浏览器也不变。
   - 直接双击 index.html（file://）打开：点了允许也读不到设备列表，也记不住。这时面板只给出两条退路，不弹授权。
   - 设备拔插：浏览器发 devicechange，列表自动刷新；选中的设备不在了就回到「跟随系统」，插回来自动切回去。

   键位：S 打开 / 关闭面板（演讲者窗口、单窗口都行），Esc 关闭。 */
(function () {
  var K = window.DeckKit; if (!K) return;
  var LS = 'kit-audio-sink', FILE = location.protocol === 'file:', md = navigator.mediaDevices;
  var CAN = !!(md && md.enumerateDevices && 'setSinkId' in HTMLMediaElement.prototype);
  function saved() { try { var s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && typeof s.id === 'string') return s; } catch (e) {} return { id: '', label: '' }; }
  function save(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {} }
  function outputs() { return K.mode() === 'deck' || K.mode() === 'audience'; }  /* 这个窗口会不会真的出声 */

  /* ================= 出声的那一侧：把选择落到元素上 ================= */
  var els = [], applied = { id: '', err: '' }, beepEl = null;
  function setSink(el, id) { try { return el.setSinkId ? el.setSinkId(id || '') : Promise.reject(new Error('unsupported')); } catch (e) { return Promise.reject(e); } }
  /* 排队做：同一个选择会从两条路同时到（localStorage 的通知 + 两窗口通道），两次切换叠在一起会互相打断 */
  var queue = Promise.resolve();
  function apply() { queue = queue.then(doApply, doApply); return queue; }
  function doApply() {
    if (!outputs() || !CAN) return Promise.resolve();
    /* 试音用的那个元素一开始就建好：这样不管停在哪一页，都有一个真元素去试设备，报回去的「实际在用」才是真的 */
    ensureBeep();
    var want = saved().id, list = els.concat([beepEl]);
    return Promise.all(list.map(function (el) { return setSink(el, want); })).then(function () { applied = { id: want, err: '' }; }, function (e) {
      /* 设备不在了、或没权限：回到跟随系统，别让视频没声音 */
      applied = { id: '', err: (e && e.name) || 'error' }; list.forEach(function (el) { setSink(el, '').catch(function () {}); });
    }).then(report);
  }
  function report() { if (K.mode() === 'audience') K.send('astat', { sink: applied.id, err: applied.err, want: saved().id }); paint(); }
  function wav() { /* 两声短提示音（低→高），0.7 秒，现算出来，不带外部文件 */
    var sr = 44100, n = Math.floor(sr * 0.7), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), i;
    function str(o, s) { for (var j = 0; j < s.length; j++) v.setUint8(o + j, s.charCodeAt(j)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) { var t = i / sr, f = t < 0.32 ? 660 : 990, tt = t < 0.32 ? t : t - 0.32, env = Math.min(1, tt / 0.01) * Math.exp(-tt * 7);
      v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * f * t) * env * 0.5 * 32767), true); }
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function ensureBeep() { if (!beepEl) { beepEl = new Audio(wav()); beepEl.preload = 'auto'; } }
  function beep() { /* 在选定的设备上放提示音；返回实际用的设备 id */
    ensureBeep();
    var want = saved().id;
    return setSink(beepEl, want).catch(function () { want = ''; return setSink(beepEl, '').catch(function () {}); }).then(function () {
      beepEl.currentTime = 0; return beepEl.play(); }).then(function () { return want; });
  }
  K.audio = { attach: function (el) { els.push(el); apply(); }, state: function () { return { saved: saved(), applied: applied, remote: remote, can: CAN, file: FILE, beepSink: beepEl ? beepEl.sinkId : null }; }, beep: beep, open: function () { toggle(true); } };

  addEventListener('storage', function (e) { if (e.key === LS) { apply(); paint(); } });
  setTimeout(apply, 0); /* 一打开就把记住的选择套上 */
  if (md && md.addEventListener) md.addEventListener('devicechange', function () { apply(); if (panel && !panel.hidden) render(); });
  setInterval(function () { if (K.mode() === 'audience') K.send('astat', { sink: applied.id, err: applied.err, want: saved().id }); }, 1000);

  /* ================= 两窗口之间 ================= */
  var remote = { at: 0, d: null }, beepWait = null;
  K.on(function (m) {
    var mode = K.mode();
    if (m.type === 'sink' && mode === 'audience') { save(m.d); apply(); }
    if (m.type === 'beep' && mode === 'audience') beep().then(function (id) { K.send('beepack', { ok: 1, sink: id }); }, function (e) { K.send('beepack', { ok: 0, err: (e && e.name) || 'error' }); });
    if (m.type === 'astat' && mode === 'presenter') { remote = { at: Date.now(), d: m.d }; paint(); }
    if (m.type === 'beepack' && mode === 'presenter' && beepWait) { var f = beepWait; beepWait = null; f(m.d); }
  });
  function live() { return remote.d && Date.now() - remote.at < 2500; }

  /* ================= 选的那一侧：顶栏的一小块 + 面板 ================= */
  var chip = null, panel = null, devs = [], msg = '', named = false;
  function short(s) { s = (s || '').replace(/^(默认|Default)\s*-\s*/, '').replace(/\s*\((Built-in|内建|内置|Virtual|虚拟)\)\s*$/i, ''); return s.length > 10 ? s.slice(0, 9) + '…' : s; }
  function paint() {
    var mode = K.mode(); if (mode !== 'presenter') { if (chip) chip.hidden = true; return; }
    if (!chip) { var sync = document.getElementById('ppt-sync'); if (!sync) return;
      chip = document.createElement('button'); chip.id = 'kit-snd'; chip.type = 'button'; chip.className = 'ppt-sync'; chip.title = '选声音从哪个设备出（S）';
      chip.onclick = function () { toggle(); chip.blur(); }; sync.parentNode.insertBefore(chip, sync.nextSibling); }
    chip.hidden = false;
    var s = saved(), bad = live() && (remote.d.err || remote.d.sink !== s.id);
    var lost = live() && remote.d.err && s.id;
    chip.textContent = '声音 · ' + (lost ? '没接上，跟随系统' : s.id ? short(s.label) || '已选设备' : '跟随系统');
    chip.dataset.state = bad ? 'blocked' : 'synced';
    if (panel && !panel.hidden) status();
  }
  setInterval(paint, 700);

  function mount() {
    if (panel) return;
    panel = document.createElement('div'); panel.id = 'kit-audio-panel'; panel.hidden = true;
    panel.innerHTML = '<div class="ka-box" role="dialog" aria-label="声音输出"><div class="ka-head"><b>声音从哪里出</b><button class="ka-x" type="button" data-ka="close">关闭（Esc）</button></div>'
      + '<div class="ka-body" data-ka="body"></div><div class="ka-foot"><button class="ka-btn" type="button" data-ka="beep">试音</button><span class="ka-msg" data-ka="msg"></span></div></div>';
    document.body.appendChild(panel);
    panel.addEventListener('click', function (e) { if (e.target === panel) toggle(false); });
    panel.querySelector('[data-ka="close"]').onclick = function () { toggle(false); };
    panel.querySelector('[data-ka="beep"]').onclick = function () { this.blur(); test(); };
  }
  function toggle(on) { mount(); on = on == null ? panel.hidden : on; panel.hidden = !on; if (on) { msg = ''; render(); } }
  K.audioPanelOpen = function () { return !!(panel && !panel.hidden); };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function render() {
    var body = panel.querySelector('[data-ka="body"]');
    if (!CAN) { body.innerHTML = '<p class="ka-note">这个浏览器不支持在网页里选输出设备。请用 Chrome，或者用下面系统的办法。</p>' + sysTip(); status(); return; }
    if (FILE) { body.innerHTML = '<p class="ka-note"><b>现在是直接双击打开的，浏览器不让读设备列表。</b>两个办法：</p>'
      + '<ol class="ka-ol"><li>关掉这个窗口，双击 ppt 文件夹里的 <b>开讲.command</b> 重新打开，这里就能选了（第一次会问一次麦克风，只用来读设备名字，不录音）。</li>'
      + '<li>不想重开：' + sysTipText() + '</li></ol>'; status(); return; }
    md.enumerateDevices().then(function (all) {
      var outs = all.filter(function (d) { return d.kind === 'audiooutput'; }); named = outs.some(function (d) { return d.label; });
      if (!named) { body.innerHTML = '<p class="ka-note">要先读一次这台电脑上有哪些输出设备。浏览器会问「是否允许使用麦克风」：<b>只用来读取设备名字，不录音</b>，读完立刻关掉。同一台电脑只问这一次。</p>'
        + '<button class="ka-btn ka-main" type="button" data-ka="auth">读取设备列表</button>';
        body.querySelector('[data-ka="auth"]').onclick = authorize; status(); return; }
      var def = outs.filter(function (d) { return d.deviceId === 'default'; })[0], s = saved();
      devs = [{ id: '', label: '跟随系统' + (def ? '（现在是 ' + short(def.label) + '）' : '') }].concat(outs.filter(function (d) { return d.deviceId !== 'default'; }).map(function (d) { return { id: d.deviceId, label: d.label }; }));
      var gone = s.id && !devs.some(function (d) { return d.id === s.id; });
      body.innerHTML = devs.map(function (d, i) { return '<button class="ka-dev' + (d.id === s.id ? ' on' : '') + '" type="button" data-i="' + i + '"><i></i>' + esc(d.label) + '</button>'; }).join('')
        + (gone ? '<p class="ka-note ka-warn">上次选的「' + esc(short(s.label)) + '」现在没接上，声音先跟随系统；接上以后会自动切回去。</p>' : '');
      [].forEach.call(body.querySelectorAll('.ka-dev'), function (b) { b.onclick = function () { pick(devs[+b.dataset.i]); b.blur(); }; });
      status();
    }, function () { body.innerHTML = '<p class="ka-note">读不到设备列表。</p>' + sysTip(); });
  }
  function sysTipText() { return '点屏幕右上角菜单栏的声音图标（没有就点控制中心 → 声音），在「输出」里直接选；按住 Option 再点能看到更全的列表。'; }
  function sysTip() { return '<p class="ka-note">系统的办法：' + sysTipText() + '</p>'; }
  function authorize() {
    md.getUserMedia({ audio: true }).then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); msg = ''; render(); }, function (e) {
      msg = (e && e.name) === 'NotAllowedError' ? '没有允许。两处都要放行：① 点地址栏左边的图标，把麦克风改成允许；② 系统设置 → 隐私与安全性 → 麦克风，打开 Google Chrome。嫌麻烦就用系统的办法：' + sysTipText() : '读不到：' + ((e && e.name) || '') + '。' + sysTipText(); status(); });
  }
  function pick(d) {
    save({ id: d.id, label: d.id ? d.label : '' }); msg = '';
    if (K.mode() === 'presenter') K.send('sink', saved()); else apply();
    render(); paint();
  }
  function status() {
    if (!panel) return; var el = panel.querySelector('[data-ka="msg"]'), s = saved(), t = msg;
    if (!t && K.mode() === 'presenter') {
      if (!live()) t = '投屏窗口没开：选择已记住，打开后自动生效。';
      else if (remote.d.err && s.id) t = '投屏窗口切不到「' + short(s.label) + '」（多半是没接上），声音现在跟随系统。';
      else if (remote.d.sink === s.id) t = FILE || !named ? '' : '投屏窗口已经在用：' + (s.id ? short(s.label) : '跟随系统');
      else t = '正在切换…';
    }
    if (!t && K.mode() === 'deck' && applied.err && s.id) t = '切不到这个设备（' + applied.err + '），现在跟随系统。';
    el.textContent = t;
  }
  function test() {
    var s = saved(), name = function (id) { return id ? '「' + short(s.label) + '」' : '系统当前的输出'; };
    if (K.mode() === 'presenter' && live()) {
      msg = '正在让投屏窗口放提示音…'; status();
      var t = setTimeout(function () { if (beepWait) { beepWait = null; msg = '投屏窗口没有回应。'; status(); } }, 2500);
      beepWait = function (d) { clearTimeout(t); msg = d.ok ? '投屏窗口已经在' + name(d.sink) + '上放了两声提示音。听到了就对了。' : (d.err === 'NotAllowedError' ? '投屏窗口还没点过，放不出声音。去投屏窗口点一下再试。' : '投屏窗口放不出来（' + d.err + '）。'); status(); };
      K.send('beep', {}); return;
    }
    /* 单窗口，或投屏窗口还没开：就在本窗口放，走的是同一台电脑的同一个输出设备 */
    beep().then(function (id) { msg = (K.mode() === 'presenter' ? '投屏窗口没开，这两声是从本窗口放的：' : '') + '已经在' + name(id) + '上放了两声提示音。听到了就对了。'; status(); },
      function (e) { msg = '放不出来（' + ((e && e.name) || '') + '）。'; status(); });
  }

  addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var mode = K.mode(); if (mode !== 'deck' && mode !== 'presenter') return;
    if (K.audioPanelOpen()) { e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key === 's' || e.key === 'S') { e.preventDefault(); toggle(false); } return; } /* 面板开着：键盘不往下传，免得误翻页 */
    if ((e.key === 's' || e.key === 'S') && !K.editable(e.target) && !K.busy()) { e.preventDefault(); e.stopImmediatePropagation(); toggle(true); }
  }, true);
})();
