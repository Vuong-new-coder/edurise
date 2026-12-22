/* ===== Giấy nháp ===== */
// Giấy nháp lưu nét vẽ trong localStorage. keyNow lấy URL để chọn nháp riêng cho bài, cuộc thi,
// thi thử hoặc nháp chung. window.On10Nhap cung cấp thao tác mở và đóng bảng.
(function () {
  'use strict';
  var LS = 'onvan10.nhap.v1', MAXK = 30;
  var COLORS = [['#1B2333', 'Đen'], ['#2357C9', 'Xanh'], ['#D23B3B', 'Đỏ']];
  var SIZES = [[2, 'Mảnh'], [4, 'Vừa'], [8, 'Đậm']];
  var BGS = [['luoi', 'Ô li'], ['dong', 'Kẻ dòng'], ['trang', 'Trắng']];
  var T = { open: false, tool: 'pen', color: 0, size: 1, bg: 0, key: 'chung', page: 0, store: null, hist: [], redo: [], drawing: null };
  var EL, CV, CTX, W = 0, H = 0, DPR = 1;

  function loadStore() {
    if (T.store) return T.store;
    try { T.store = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { T.store = {}; }
    if (!T.store.d) T.store = { d: {}, order: [], pref: {} };
    var p = T.store.pref || {};
    if (p.color != null) T.color = p.color; if (p.size != null) T.size = p.size; if (p.bg != null) T.bg = p.bg;
    return T.store;
  }
  var saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      var st = T.store;
      st.pref = { color: T.color, size: T.size, bg: T.bg };
      while (st.order.length > MAXK) { var k = st.order.shift(); delete st.d[k]; }
      try { localStorage.setItem(LS, JSON.stringify(st)); }
      catch (e) {
        while (st.order.length > 3) { delete st.d[st.order.shift()]; try { localStorage.setItem(LS, JSON.stringify(st)); return; } catch (e2) { /* tiếp tục bỏ bớt */ } }
      }
    }, 400);
  }
  function keyNow() {
    var h = location.hash || '';
    var m = /^#\/bai\/([^/?#]+)/.exec(h);
    if (m) return { k: 'bai:' + m[1], lab: 'Nháp cho bài ' + decodeURIComponent(m[1]) };
    m = /^#\/cuoc-thi\/([^/?#]+)/.exec(h);
    if (m && m[1] !== 'moi') return { k: 'thi:' + m[1], lab: 'Nháp cho cuộc thi này' };
    m = /^#\/on-luyen\/thi-thu/.exec(h);
    if (m) return { k: 'thithu', lab: 'Nháp cho đề thi thử' };
    return { k: 'chung', lab: 'Nháp chung' };
  }
  function pages() {
    var st = loadStore();
    if (!st.d[T.key]) st.d[T.key] = { p: [[]] };
    return st.d[T.key].p;
  }
  function strokes() { var ps = pages(); if (T.page >= ps.length) T.page = ps.length - 1; return ps[T.page]; }
  function touchKey() { var st = T.store, i = st.order.indexOf(T.key); if (i >= 0) st.order.splice(i, 1); st.order.push(T.key); }

  // ---------- vẽ ----------
  function bg() {
    var t = BGS[T.bg][0];
    CTX.fillStyle = '#FFFDF7'; CTX.fillRect(0, 0, W, H);
    if (t === 'trang') return;
    CTX.lineWidth = 1;
    if (t === 'luoi') {
      CTX.strokeStyle = 'rgba(70,110,190,.13)';
      for (var x = 0.5; x < W; x += 20) { CTX.beginPath(); CTX.moveTo(x, 0); CTX.lineTo(x, H); CTX.stroke(); }
      for (var y = 0.5; y < H; y += 20) { CTX.beginPath(); CTX.moveTo(0, y); CTX.lineTo(W, y); CTX.stroke(); }
      CTX.strokeStyle = 'rgba(70,110,190,.28)';
      for (x = 0.5; x < W; x += 80) { CTX.beginPath(); CTX.moveTo(x, 0); CTX.lineTo(x, H); CTX.stroke(); }
      for (y = 0.5; y < H; y += 80) { CTX.beginPath(); CTX.moveTo(0, y); CTX.lineTo(W, y); CTX.stroke(); }
    } else {
      CTX.strokeStyle = 'rgba(70,110,190,.22)';
      for (y = 32.5; y < H; y += 30) { CTX.beginPath(); CTX.moveTo(0, y); CTX.lineTo(W, y); CTX.stroke(); }
      CTX.strokeStyle = 'rgba(210,60,60,.3)';
      CTX.beginPath(); CTX.moveTo(44.5, 0); CTX.lineTo(44.5, H); CTX.stroke();
    }
  }
  function drawStroke(s) {
    var p = s.p, n = p.length / 3;
    if (!n) return;
    CTX.strokeStyle = s.c; CTX.fillStyle = s.c; CTX.lineCap = 'round'; CTX.lineJoin = 'round';
    if (n === 1) { CTX.beginPath(); CTX.arc(p[0], p[1], s.w * (p[2] || 1) / 2, 0, 7); CTX.fill(); return; }
    if (s.t === 'line') { CTX.lineWidth = s.w; CTX.beginPath(); CTX.moveTo(p[0], p[1]); CTX.lineTo(p[3], p[4]); CTX.stroke(); return; }
    for (var i = 1; i < n; i++) {
      var x0 = p[(i - 1) * 3], y0 = p[(i - 1) * 3 + 1], x1 = p[i * 3], y1 = p[i * 3 + 1];
      var xm0 = i > 1 ? (p[(i - 2) * 3] + x0) / 2 : x0, ym0 = i > 1 ? (p[(i - 2) * 3 + 1] + y0) / 2 : y0;
      var xm1 = (x0 + x1) / 2, ym1 = (y0 + y1) / 2;
      CTX.lineWidth = s.w * ((p[(i - 1) * 3 + 2] + p[i * 3 + 2]) / 2);
      CTX.beginPath(); CTX.moveTo(xm0, ym0); CTX.quadraticCurveTo(x0, y0, xm1, ym1);
      if (i === n - 1) CTX.lineTo(x1, y1);
      CTX.stroke();
    }
  }
  function redraw() {
    if (!CTX) return;
    CTX.setTransform(DPR, 0, 0, DPR, 0, 0);
    bg();
    strokes().forEach(drawStroke);
    if (T.drawing) drawStroke(T.drawing);
  }
  function resize() {
    if (!CV) return;
    var r = CV.parentNode.getBoundingClientRect();
    DPR = Math.min(3, window.devicePixelRatio || 1);
    W = Math.max(50, Math.round(r.width)); H = Math.max(50, Math.round(r.height));
    CV.width = Math.round(W * DPR); CV.height = Math.round(H * DPR);
    CV.style.width = W + 'px'; CV.style.height = H + 'px';
    redraw();
  }
  function pt(e) {
    var r = CV.getBoundingClientRect(), pr = e.pointerType === 'pen' && e.pressure > 0 ? 0.45 + e.pressure * 0.9 : 1;
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10, Math.round(pr * 100) / 100];
  }
  function distSeg(px, py, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l)) : 0;
    var qx = x0 + t * dx - px, qy = y0 + t * dy - py;
    return Math.sqrt(qx * qx + qy * qy);
  }
  function erase(x, y) {
    var ss = strokes(), hit = false, R = 10;
    for (var i = ss.length - 1; i >= 0; i--) {
      var p = ss[i].p, n = p.length / 3, rr = R + ss[i].w / 2, h2 = false;
      if (n === 1) h2 = Math.hypot(p[0] - x, p[1] - y) < rr;
      for (var j = 1; j < n && !h2; j++) if (distSeg(x, y, p[(j - 1) * 3], p[(j - 1) * 3 + 1], p[j * 3], p[j * 3 + 1]) < rr) h2 = true;
      if (h2) { T.hist.push({ del: ss.splice(i, 1)[0], at: i }); T.redo = []; hit = true; }
    }
    if (hit) { redraw(); touchKey(); save(); ui(); }
  }
  var pid = null;
  // down bắt đầu nét, move cập nhật lúc kéo, up kết thúc. undo và redo thay đổi lịch sử rồi vẽ lại.
  function down(e) {
    if (pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    pid = e.pointerId;
    try { CV.setPointerCapture(pid); } catch (er) { /* */ }
    var q = pt(e);
    if (T.tool === 'eraser') { erase(q[0], q[1]); return; }
    T.drawing = { t: T.tool, c: COLORS[T.color][0], w: SIZES[T.size][0], p: T.tool === 'line' ? [q[0], q[1], 1, q[0], q[1], 1] : q };
    redraw();
  }
  function move(e) {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (!evs.length) evs = [e];
    if (T.tool === 'eraser') { var q0 = pt(e); erase(q0[0], q0[1]); return; }
    var d = T.drawing; if (!d) return;
    if (d.t === 'line') {
      var q = pt(e), x = q[0], y = q[1];
      if (e.shiftKey) { if (Math.abs(x - d.p[0]) > Math.abs(y - d.p[1])) y = d.p[1]; else x = d.p[0]; }
      else {
        var ang = Math.atan2(y - d.p[1], x - d.p[0]), snapA = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
        if (Math.abs(ang - snapA) < 0.06) { var len = Math.hypot(x - d.p[0], y - d.p[1]); x = d.p[0] + len * Math.cos(snapA); y = d.p[1] + len * Math.sin(snapA); }
      }
      d.p[3] = Math.round(x * 10) / 10; d.p[4] = Math.round(y * 10) / 10;
    } else {
      evs.forEach(function (ev) {
        var q2 = pt(ev), n = d.p.length;
        if (Math.hypot(q2[0] - d.p[n - 3], q2[1] - d.p[n - 2]) >= 1.2) d.p.push(q2[0], q2[1], q2[2]);
      });
    }
    redraw();
  }
  function up(e) {
    if (e.pointerId !== pid) return;
    pid = null;
    var d = T.drawing; T.drawing = null;
    if (d) {
      if (d.t === 'line' && Math.hypot(d.p[3] - d.p[0], d.p[4] - d.p[1]) < 2) d.p = d.p.slice(0, 3);
      strokes().push(d); T.hist.push({ add: d }); T.redo = []; touchKey(); save();
    }
    redraw(); ui();
  }
  function doAct(h, ss) {
    if (h.add) ss.push(h.add);
    else if (h.del) { var i = ss.indexOf(h.del); if (i >= 0) ss.splice(i, 1); }
    else if (h.clear) ss.splice(0, ss.length);
  }
  function undoAct(h, ss) {
    if (h.add) { var i = ss.lastIndexOf(h.add); if (i >= 0) ss.splice(i, 1); }
    else if (h.del) ss.splice(Math.min(h.at, ss.length), 0, h.del);
    else if (h.clear) h.clear.forEach(function (x) { ss.push(x); });
  }
  function undo() { var h = T.hist.pop(); if (!h) return; undoAct(h, strokes()); T.redo.push(h); redraw(); touchKey(); save(); ui(); }
  function redo() { var h = T.redo.pop(); if (!h) return; doAct(h, strokes()); T.hist.push(h); redraw(); touchKey(); save(); ui(); }

  // ---------- giao diện ----------
  function ico(path) { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>'; }
  var I = {
    pen: ico('<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>'),
    line: ico('<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.6" fill="currentColor"/><circle cx="19" cy="5" r="1.6" fill="currentColor"/>'),
    eraser: ico('<path d="M8 20h12"/><path d="M4.5 14.5l9-9a2 2 0 012.8 0l3.2 3.2a2 2 0 010 2.8L13 18H8.5z"/><path d="M9.5 9.5l6 6"/>'),
    undo: ico('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    redo: ico('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    trash: ico('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
    save: ico('<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
    bg: ico('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/>')
  };
  function build() {
    EL = document.createElement('div');
    EL.className = 'nh'; EL.id = 'nh'; EL.hidden = true; EL.tabIndex = -1;
    EL.setAttribute('role', 'dialog'); EL.setAttribute('aria-label', 'Giấy nháp');
    EL.innerHTML =
      '<div class="nh-head" id="nh-head"><b>📝 Giấy nháp</b><span class="nh-lab" id="nh-lab"></span>' +
        '<span class="nh-pg"><button type="button" class="nh-b" id="nh-prev" title="Trang trước" aria-label="Trang trước">‹</button><span id="nh-pn"></span><button type="button" class="nh-b" id="nh-next" title="Trang sau / thêm trang" aria-label="Trang sau">›</button></span>' +
        '<button type="button" class="nh-b nh-x" id="nh-x" title="Đóng" aria-label="Đóng giấy nháp">×</button></div>' +
      '<div class="nh-bar">' +
        '<span class="nh-grp"><button type="button" class="nh-t" data-tool="pen" title="Bút">' + I.pen + '</button><button type="button" class="nh-t" data-tool="line" title="Kẻ đường thẳng">' + I.line + '</button><button type="button" class="nh-t" data-tool="eraser" title="Tẩy (xoá cả nét)">' + I.eraser + '</button></span>' +
        '<span class="nh-grp">' + COLORS.map(function (c, i) { return '<button type="button" class="nh-c" data-color="' + i + '" title="' + c[1] + '" style="--c:' + c[0] + '"></button>'; }).join('') + '</span>' +
        '<span class="nh-grp">' + SIZES.map(function (s, i) { return '<button type="button" class="nh-s" data-size="' + i + '" title="' + s[1] + '"><i style="width:' + (s[0] + 3) + 'px;height:' + (s[0] + 3) + 'px"></i></button>'; }).join('') + '</span>' +
        '<span class="nh-grp"><button type="button" class="nh-t" id="nh-undo" title="Hoàn tác (Ctrl+Z)">' + I.undo + '</button><button type="button" class="nh-t" id="nh-redo" title="Làm lại (Ctrl+Y)">' + I.redo + '</button></span>' +
        '<span class="nh-grp nh-r"><button type="button" class="nh-t" id="nh-bg" title="Đổi nền giấy">' + I.bg + '</button><button type="button" class="nh-t" id="nh-save" title="Lưu thành ảnh">' + I.save + '</button><button type="button" class="nh-t" id="nh-clr" title="Xoá trang này">' + I.trash + '</button></span>' +
      '</div>' +
      '<div class="nh-paper"><canvas id="nh-cv"></canvas><div class="nh-hint" id="nh-hint">Viết nháp bằng chuột, ngón tay hoặc bút cảm ứng ✍️</div></div>';
    document.body.appendChild(EL);
    CV = EL.querySelector('#nh-cv'); CTX = CV.getContext('2d');
    CV.addEventListener('pointerdown', down);
    CV.addEventListener('pointermove', move);
    CV.addEventListener('pointerup', up);
    CV.addEventListener('pointercancel', up);
    EL.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { T.tool = b.dataset.tool; ui(); return; }
      if (b.dataset.color) { T.color = +b.dataset.color; if (T.tool === 'eraser') T.tool = 'pen'; save(); ui(); return; }
      if (b.dataset.size) { T.size = +b.dataset.size; if (T.tool === 'eraser') T.tool = 'pen'; save(); ui(); return; }
      switch (b.id) {
        case 'nh-x': close(); return;
        case 'nh-undo': undo(); return;
        case 'nh-redo': redo(); return;
        case 'nh-bg': T.bg = (T.bg + 1) % BGS.length; save(); redraw(); flash('Nền: ' + BGS[T.bg][1]); return;
        case 'nh-save': savePng(); return;
        case 'nh-clr':
          if (!strokes().length) return;
          if (!confirm('Xoá hết nét vẽ trên trang này?')) return;
          var ss = strokes(); T.hist.push({ clear: ss.slice() }); T.redo = []; ss.splice(0, ss.length); touchKey(); save(); redraw(); ui(); return;
        case 'nh-prev': if (T.page > 0) { T.page--; T.hist = []; T.redo = []; redraw(); ui(); } return;
        case 'nh-next':
          var ps = pages();
          if (T.page < ps.length - 1) T.page++;
          else { if (!ps[T.page].length) { flash('Trang này còn trống'); return; } if (ps.length >= 10) { flash('Tối đa 10 trang'); return; } ps.push([]); T.page = ps.length - 1; touchKey(); save(); }
          T.hist = []; T.redo = []; redraw(); ui(); return;
      }
    });
    EL.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); }
      else if (e.key === 'Escape') close();
    });
    EL.addEventListener('pointerdown', function () { front(); }, true);
    dragHead(EL.querySelector('#nh-head'));
    if (window.ResizeObserver) new ResizeObserver(function () { if (!EL.hidden) resize(); }).observe(EL.querySelector('.nh-paper'));
    window.addEventListener('resize', function () { if (!EL.hidden) resize(); });
    window.addEventListener('hashchange', function () { if (T.open) bind(); });
  }
  function front() {
    var cz = document.getElementById('cz');
    EL.style.zIndex = 72; if (cz) cz.style.zIndex = 70;
  }
  function flash(t) {
    var d = document.createElement('div'); d.className = 'nh-flash'; d.textContent = t;
    EL.appendChild(d); setTimeout(function () { d.remove(); }, 1500);
  }
  function savePng() {
    var a = document.createElement('a');
    a.download = 'giay-nhap-trang-' + (T.page + 1) + '.png';
    a.href = CV.toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
  }
  function ui() {
    if (!EL) return;
    EL.querySelectorAll('[data-tool]').forEach(function (b) { b.classList.toggle('on', b.dataset.tool === T.tool); b.setAttribute('aria-pressed', b.dataset.tool === T.tool); });
    EL.querySelectorAll('[data-color]').forEach(function (b) { b.classList.toggle('on', +b.dataset.color === T.color && T.tool !== 'eraser'); });
    EL.querySelectorAll('[data-size]').forEach(function (b) { b.classList.toggle('on', +b.dataset.size === T.size && T.tool !== 'eraser'); b.style.color = COLORS[T.color][0]; });
    var ps = pages();
    EL.querySelector('#nh-pn').textContent = 'Trang ' + (T.page + 1) + '/' + ps.length;
    EL.querySelector('#nh-prev').disabled = T.page === 0;
    EL.querySelector('#nh-next').title = T.page < ps.length - 1 ? 'Trang sau' : 'Thêm trang mới';
    EL.querySelector('#nh-next').textContent = T.page < ps.length - 1 ? '›' : '+';
    EL.querySelector('#nh-undo').disabled = !T.hist.length;
    EL.querySelector('#nh-redo').disabled = !T.redo.length;
    EL.querySelector('#nh-hint').hidden = ps.some(function (p) { return p.length; });
    CV.style.cursor = T.tool === 'eraser' ? 'cell' : 'crosshair';
  }
  function bind() {
    var k = keyNow();
    if (k.k !== T.key) { T.key = k.k; T.page = 0; T.hist = []; T.redo = []; }
    EL.querySelector('#nh-lab').textContent = k.lab;
    redraw(); ui();
  }
  function dragHead(h) {
    var sx, sy, ox, oy, on = false;
    h.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || window.innerWidth < 600) return;
      on = true; sx = e.clientX; sy = e.clientY;
      var r = EL.getBoundingClientRect(); ox = r.left; oy = r.top;
      h.setPointerCapture(e.pointerId);
    });
    h.addEventListener('pointermove', function (e) {
      if (!on) return;
      EL.style.left = Math.max(0, Math.min(window.innerWidth - 120, ox + e.clientX - sx)) + 'px';
      EL.style.top = Math.max(0, Math.min(window.innerHeight - 60, oy + e.clientY - sy)) + 'px';
      EL.style.right = 'auto'; EL.style.bottom = 'auto';
    });
    h.addEventListener('pointerup', function () { on = false; });
  }
  function open() {
    if (!EL) build();
    loadStore();
    T.open = true; EL.hidden = false; front();
    var f = document.getElementById('nh-fab'); if (f) f.setAttribute('aria-expanded', 'true');
    resize(); bind();
    try { EL.focus({ preventScroll: true }); } catch (e) { /* */ }
  }
  function close() {
    if (!EL) return;
    T.open = false; EL.hidden = true;
    var f = document.getElementById('nh-fab'); if (f) f.setAttribute('aria-expanded', 'false');
  }
  function mount() {
    var w = document.getElementById('tipw'), cz = document.getElementById('cz-fab');
    if (!w || !cz) { setTimeout(mount, 400); return; }
    if (document.getElementById('nh-fab')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'nh-fab'; b.className = 'nh-fab';
    b.title = 'Giấy nháp'; b.setAttribute('aria-label', 'Mở giấy nháp'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="4.5" y="3" width="13" height="18" rx="1.6" fill="#FFFDF7" stroke="#8A6A2F" stroke-width="1.2"/><path d="M7 7.5h8M7 10.5h8M7 13.5h5" stroke="#9DB3DE" stroke-width="1.1" stroke-linecap="round"/><path d="M12.5 19.5l1-3.2 6.2-6.2 2.2 2.2-6.2 6.2z" fill="#E0A145" stroke="#6B4A12" stroke-width="1"/><path d="M12.5 19.5l1-3.2 2.2 2.2z" fill="#3A2A10"/></svg>';
    b.onclick = function () { if (T.open) close(); else open(); };
    w.insertBefore(b, cz);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.On10Nhap = { open: open, close: close, T: T };
})();