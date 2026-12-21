/* ===================== js/app.js ===================== */
// Ôn Toán 10 OJ – giao diện. Định tuyến bằng hash (#/...), mỗi trang là một hàm view*.
(function () {
  // @11 Giao diện, bài tập và bài nộp
  // V là vùng #view. Các hàm view… lấy dữ liệu qua DB, dựng HTML rồi gắn sự kiện cho nút và ô nhập.
  // Muốn biết trang nào gọi hàm nào, tìm var ROUTES. Lệnh route() ở cuối js/app.js mở trang đầu tiên.
  var V = document.getElementById('view');
  var h = R.esc;
  var KHO = { 1: 'Dễ', 2: 'Trung bình', 3: 'Khó' };
  var LOAI = { dien_so: 'Điền đáp số', trac_nghiem: 'Trắc nghiệm', dung_sai: 'Đúng/Sai', tu_luan: 'Tự luận' };
  var VERDICT = {
    AC: { cls: 'v-ac', short: 'Đúng', long: 'Chính xác' },
    WA: { cls: 'v-wa', short: 'Sai', long: 'Chưa đúng' },
    PE: { cls: 'v-pe', short: 'Lỗi định dạng', long: 'Chưa đọc được đáp số' },
    BL: { cls: 'v-pe', short: 'Bỏ trống', long: 'Bỏ trống' }
  };

  // Trạng thái giữ giữa các lần vẽ lại
  var F = { q: '', dang: '', kho: '', tt: '' };      // bộ lọc danh sách bài
  var LAST = {};                                     // kết quả nộp gần nhất theo bài
  var SUBS_MINE = false;
  var NEXT = null;                                   // trang quay lại sau khi đăng nhập
  var BULK_TEXT = '';
  var IMPORTED_QUESTIONS = [];
  var CONTEST_DRAFT = null;                          // cuộc thi đang soạn dở khi rẽ sang nhập Word
  var IMPORT_NAME = '';
  var MG = { q: '', scope: '', kind: '' };          // bộ lọc ngân hàng bài (giáo viên)                              // tên file Word vừa nhập → gợi ý tên cuộc thi
  var CT_LOP = { cid: null, lop: '' };              // lọc lớp ở bảng xếp hạng cuộc thi
  var RANK_LOP = null;                               // lọc lớp ở bảng xếp hạng luyện tập (null = mặc định lớp của mình)
  var STATS_LOP = '';                                // lọc lớp ở thống kê
  var NEW_ACCOUNTS = null;
  var CUR_ME = null;                                 // người đang đăng nhập (cập nhật mỗi lần chuyển trang)                           // tài khoản vừa cấp – hiện một lần để phát cho HS

  // ---------- tiện ích ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(t) {
    var d = new Date(t);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
  }
  function khoChip(k) { return '<span class="chip kho-' + k + '">' + KHO[k] + '</span>'; }
  function verdictChip(v) { var x = VERDICT[v] || VERDICT.WA; return '<span class="verdict ' + x.cls + '">' + x.short + '</span>'; }
  function $(sel) { return V.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(V.querySelectorAll(sel)); }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  function toast(msg, kind) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 2600);
  }
  function requireLogin() { NEXT = location.hash; go('#/dang-nhap'); }
  function statusIcon(st) {
    if (st === 'ac') return '<span class="st st-ac" title="Đã giải">✓</span>';
    if (st === 'tried') return '<span class="st st-tried" title="Đã thử, chưa đúng">•</span>';
    return '<span class="st"></span>';
  }

  // Menu điện thoại: dùng được bằng bàn phím, đóng khi chọn trang.
  var menuToggle = document.getElementById('menu-toggle');
  function closeMenu() {
    document.querySelector('.top').classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
  }
  menuToggle.onclick = function () {
    var open = document.querySelector('.top').classList.toggle('menu-open');
    menuToggle.setAttribute('aria-expanded', String(open));
  };
  document.querySelector('.top').addEventListener('click', function (e) {
    if (e.target.closest('a')) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { closeMenu(); menuToggle.focus(); }
  });
  function loginPrompt(title, message) {
    V.innerHTML = '<section class="card entry-prompt"><div class="eyebrow">Học cùng lớp của bạn</div><h1>' + h(title) + '</h1><p>' + h(message) + '</p><div class="actions"><a class="btn btn-primary" id="entry-login" href="#/dang-nhap">Đăng nhập</a><a class="btn" href="#/dang-ky">Đăng ký học sinh</a></div><p class="muted">Đăng ký xong là dùng được ngay. Bạn cũng có thể <a href="#/">làm thử ngay tại trang chủ</a>.</p></section>';
    $('#entry-login').onclick = function (e) { e.preventDefault(); requireLogin(); };
  }

  // ---------- khung trang ----------
  // Bản gốc chọn mục menu theo URL và hiển thị tài khoản. Hai lần gán lại drawHeader phía dưới
  // gọi tiếp hàm cũ để thêm nhận diện trường (orgBrand) và vạch chỉ trang (fxInk).
  async function drawHeader() {
    var me = await DB.me(), org = await DB.org();
    var path = location.hash || '#/';
    document.querySelectorAll('#nav a').forEach(function (a) {
      var key = a.getAttribute('data-key');
      // Mục Giáo viên chỉ hiện với giáo viên (hoặc khi chưa thiết lập để còn đường vào)
      if (key === 'giao-vien') a.hidden = !(me ? me.staff : !org.hasTeacher);
      var on = key === 'home' ? (path === '#/' || path === '#' || path === '')
        : key === 'giao-vien' ? (path.indexOf('#/giao-vien') === 0 || path.indexOf('#/soan') === 0)
        : path.indexOf('#/' + key) === 0;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.getElementById('userbox').innerHTML = me
      ? (me ? '<a class="bell" href="#/thong-bao" title="Thông báo" aria-label="Thông báo' + (me.unread ? ', ' + me.unread + ' chưa đọc' : '') + '">' +
            '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>' +
            (me.unread ? '<span class="badge">' + (me.unread > 99 ? '99+' : me.unread) + '</span>' : '') + '</a>' : '') +
        '<a class="who-wrap" href="#/ho-so" title="Hồ sơ của bạn">' + avatarHtml(me.name, me.decor && me.decor.avatar, 'hd', me.staff ? 'av-gold' : '') +
          '<span class="who">' + h(me.name) + '<small>' + h(me.admin ? 'Admin' : me.staff ? 'Giáo viên' : me.lopTen ? 'Lớp ' + me.lopTen : 'Chưa xếp lớp') + '</small></span></a>' +
        '<button type="button" class="btn btn-sm btn-ghost-light" id="btn-logout">Đăng xuất</button>'
      : '<a class="btn btn-sm btn-ghost-light" href="#/dang-ky">Đăng ký</a><a class="btn btn-sm btn-accent" href="#/dang-nhap">Đăng nhập</a>';
    hydrateMedia(document.getElementById('userbox'));
    var lo = document.getElementById('btn-logout');
    if (lo) lo.onclick = async function () { await DB.logout(); toast('Đã đăng xuất'); route(); };
  }

  // ======================================================================
  // Danh sách bài
  // ======================================================================
  // #/bai lấy danh sách qua DB.listProblems, loại câu riêng rồi áp dụng bộ lọc trong F.
  async function viewList() {
    var ps = (await DB.listProblems()).filter(function (p) { return !p.rieng; }), me = await DB.me();
    if (!me && DB.mode === 'supabase') { loginPrompt('Đăng nhập để xem bài tập', 'Luyện theo dạng, lưu tiến độ và xem những bài phù hợp với bạn sau khi đăng nhập.'); return; }
    var tags = {};
    ps.forEach(function (p) { tags[p.dang] = (tags[p.dang] || 0) + 1; });
    var tagNames = Object.keys(tags).sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    var solved = ps.filter(function (p) { return p.status === 'ac'; }).length;
    var byKho = [1, 2, 3].map(function (k) {
      var all = ps.filter(function (p) { return p.do_kho === k; });
      return { k: k, all: all.length, ok: all.filter(function (p) { return p.status === 'ac'; }).length };
    });

    V.innerHTML =
      '<div class="layout">' +
      '<section class="col-main">' +
        '<div class="page-head"><h1>Bài tập</h1><span class="muted">' + ps.length + ' bài</span></div>' +
        '<div class="filters">' +
          '<input id="f-q" class="input grow" type="search" placeholder="Tìm theo mã, tên hoặc nội dung…" value="' + h(F.q) + '">' +
          '<select id="f-dang" class="input"><option value="">Mọi dạng bài</option>' +
            tagNames.map(function (t) { return '<option value="' + h(t) + '"' + (F.dang === t ? ' selected' : '') + '>' + h(t) + '</option>'; }).join('') +
          '</select>' +
          '<select id="f-kho" class="input"><option value="">Mọi độ khó</option>' +
            [1, 2, 3].map(function (k) { return '<option value="' + k + '"' + (F.kho === String(k) ? ' selected' : '') + '>' + KHO[k] + '</option>'; }).join('') +
          '</select>' +
          (me ? '<select id="f-tt" class="input"><option value="">Mọi trạng thái</option>' +
            [['chua', 'Chưa làm'], ['tried', 'Đang thử'], ['ac', 'Đã giải']].map(function (o) {
              return '<option value="' + o[0] + '"' + (F.tt === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select>' : '') +
        '</div>' +
        '<div class="card flush"><div class="table-wrap"><table class="tbl tbl-problems">' +
          '<thead><tr><th class="c-st"></th><th>Mã</th><th>Tên bài</th><th>Độ khó</th><th class="num">Đã giải</th><th class="num">Tỉ lệ đúng</th></tr></thead>' +
          '<tbody id="p-rows"></tbody></table></div></div>' +
      '</section>' +
      '<aside class="col-side">' +
        (me
          ? '<div class="card dark"><div class="muted-light">Tiến độ của ' + h(me.name) + '</div>' +
            '<div class="big">' + solved + '<span>/' + ps.length + '</span></div>' +
            '<div class="bar"><div style="width:' + (ps.length ? Math.round(solved / ps.length * 100) : 0) + '%"></div></div>' +
            byKho.map(function (x) {
              return '<div class="kv"><span>' + KHO[x.k] + '</span><b>' + x.ok + '/' + x.all + '</b></div>';
            }).join('') + '</div>'
          : '<div class="card dark"><b>Đăng nhập để nộp bài</b><p class="muted-light">Theo dõi bài đã giải và lên bảng xếp hạng.</p><a class="btn btn-accent" href="#/dang-nhap">Đăng nhập</a></div>') +
        '<div class="card"><h3>Dạng bài</h3><div class="tag-list">' +
          '<button type="button" class="tag' + (F.dang === '' ? ' on' : '') + '" data-tag="">Tất cả <b>' + ps.length + '</b></button>' +
          tagNames.map(function (t) {
            return '<button type="button" class="tag' + (F.dang === t ? ' on' : '') + '" data-tag="' + h(t) + '">' + h(t) + ' <b>' + tags[t] + '</b></button>';
          }).join('') +
        '</div></div>' +
      '</aside></div>';

    var body = $('#p-rows');
    function draw() {
      var q = R.plain(F.q).trim();
      var rows = ps.filter(function (p) {
        if (q && p.searchText.indexOf(q) < 0) return false;
        if (F.dang && p.dang !== F.dang) return false;
        if (F.kho && String(p.do_kho) !== F.kho) return false;
        if (F.tt === 'chua' && p.status) return false;
        if (F.tt && F.tt !== 'chua' && p.status !== F.tt) return false;
        return true;
      });
      body.innerHTML = rows.length ? rows.map(function (p) {
        return '<tr class="' + (p.status === 'ac' ? 'row-ac' : '') + '">' +
          '<td class="c-st">' + statusIcon(p.status) + '</td>' +
          '<td class="mono"><a href="#/bai/' + h(p.id) + '">' + h(p.id) + '</a></td>' +
          '<td><a class="p-title" href="#/bai/' + h(p.id) + '">' + R.inline(p.tieu_de) + '</a>' +
            '<div class="p-meta"><span class="chip chip-tag">' + h(p.dang) + '</span><span class="chip chip-loai">' + LOAI[p.loai] + '</span></div></td>' +
          '<td>' + khoChip(p.do_kho) + '</td>' +
          '<td class="num mono">' + p.stats.solvedBy + '</td>' +
          '<td class="num mono">' + (p.stats.rate === null ? '—' : p.stats.rate + '%') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">' + (!ps.length && !me ? 'Đăng nhập để xem bài tập.' : 'Không có bài nào khớp bộ lọc.') + '</td></tr>';
    }
    draw();

    $('#f-q').addEventListener('input', function (e) { F.q = e.target.value; draw(); });
    $('#f-dang').addEventListener('change', function (e) { F.dang = e.target.value; route(); });
    $('#f-kho').addEventListener('change', function (e) { F.kho = e.target.value; draw(); });
    if ($('#f-tt')) $('#f-tt').addEventListener('change', function (e) { F.tt = e.target.value; draw(); });
    $$('.tag').forEach(function (b) { b.onclick = function () { F.dang = b.getAttribute('data-tag'); route(); }; });
  }

  // ======================================================================
  // Một bài
  // ======================================================================
  // #/bai/<mã> lấy đề và lịch sử, sau đó chọn ô trả lời theo p.loai.
  // Câu tự luận dùng tlWidget. Các loại khác đi qua submit → DB.submit → showVerdict.
  async function viewProblem(id) {
    var p = await DB.getProblem(id), me = await DB.me();
    if (!p) { V.innerHTML = '<div class="card"><h1>Không tìm thấy bài ' + h(id) + '</h1><a href="#/bai">← Về danh sách bài</a></div>'; return; }
    var mine = me ? await DB.submissions({ pid: id, mine: true }) : [];
    var last = LAST[id] || null;
    var picked = last && p.loai !== 'dien_so' ? last.answer : null;
    var confirmView = false;

    var answerBox;
    if (p.loai === 'tu_luan') { answerBox = '<div id="tl-box"></div>';
    } else if (p.loai === 'dung_sai') { answerBox = TF.controls(p,picked);
    } else if (p.loai === 'trac_nghiem') {
      answerBox = '<div class="opts">' + p.lua_chon.map(function (o, i) {
        return '<button type="button" class="opt" data-i="' + i + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + R.inline(o) + '</span></button>';
      }).join('') + '</div>';
    } else {
      answerBox =
        '<label class="lbl" for="ans">Đáp số của bạn</label>' +
        '<div class="ans-row"><input id="ans" class="input mono grow" autocomplete="off" spellcheck="false" placeholder="VD: 3   ·   -1; 2   ·   2sqrt(3)   ·   3/4" value="' + h(last ? last.answer : '') + '"></div>' +
        '<div id="ans-preview" class="ans-preview"></div>' +
        '<details class="howto"><summary>Cách nhập đáp số</summary><ul>' +
          '<li>Nhiều đáp số: cách nhau bởi dấu <code>;</code> &nbsp;(<code>-1; 2</code>), không cần đúng thứ tự</li>' +
          '<li>Số thập phân: <code>1,5</code> hoặc <code>1.5</code> · Phân số: <code>3/4</code></li>' +
          '<li>Căn: gõ <code>căn 3</code>, <code>2 căn 3</code> hoặc bấm nút <code>√</code> · Phân số: <code>3/4</code> hoặc <code>3 phần 4</code></li>' +
          '<li>Lũy thừa: <code>2^3</code> hoặc <code>2 mũ 3</code> · Số π: bấm <code>π</code> hoặc gõ <code>pi</code> · Số âm: <code>-2</code> hoặc <code>âm 2</code></li>' +
          '<li>Có thể ghi <code>x = 3</code> hoặc <code>x1 = -1; x2 = 2</code></li>' +
        '</ul></details>';
    }

    V.innerHTML =
      '<div class="layout">' +
      '<section class="col-main">' +
        '<div class="crumbs"><a href="#/bai">Bài tập</a> / <span class="mono">' + h(p.id) + '</span>' +
          (me && me.staff && p.canEdit ? ' · <a href="#/soan/' + h(p.id) + '">Sửa bài</a>' : '') + '</div>' +
        '<article class="card problem">' +
          '<h1 class="p-h1"><span class="mono pid">' + h(p.id) + '</span> ' + R.inline(p.tieu_de) + '</h1>' +
          '<div class="p-meta">' + khoChip(p.do_kho) + '<span class="chip chip-tag">' + h(p.dang) + '</span><span class="chip chip-loai">' + LOAI[p.loai] + '</span>' +
            (p.solved ? '<span class="chip chip-ac">✓ Đã giải</span>' : '') + '</div>' +
          '<div class="statement">' + R.block(p.de) + '</div>' +
          (p.goi_y ? '<details class="hint"><summary>Gợi ý</summary><div>' + R.block(p.goi_y) + '</div></details>' : '') +
        '</article>' +
        '<section class="card">' +
          '<h2>Nộp bài</h2>' + answerBox +
          '<div id="verdict"></div>' +
          (p.loai === 'tu_luan' ? '' : '<div class="actions"><button type="button" id="btn-submit" class="btn btn-primary">' + (me ? 'Nộp bài' : 'Đăng nhập để nộp bài') + '</button></div>') +
        '</section>' +
        '<section class="card" id="sol"></section>' +
        '<section class="card bl-card"><div id="bl-box" class="bl-box"></div></section>' +
      '</section>' +
      '<aside class="col-side">' +
        '<div class="card"><h3>Thống kê</h3>' +
          '<div class="kv"><span>Số người giải</span><b class="mono">' + p.stats.solvedBy + '</b></div>' +
          '<div class="kv"><span>Lượt nộp</span><b class="mono">' + p.stats.nopCount + '</b></div>' +
          '<div class="kv"><span>Tỉ lệ đúng</span><b class="mono">' + (p.stats.rate === null ? '—' : p.stats.rate + '%') + '</b></div>' +
        '</div>' +
        (me && p.loai === 'tu_luan' ? '<div class="card" id="tl-hist"></div>' : '') +
        (me ? '<div class="card"><h3>Bài nộp của bạn</h3>' + (mine.length
          ? '<table class="tbl tbl-mini"><tbody>' + mine.slice(0, 12).map(function (s) {
              return '<tr><td class="muted">' + fmtTime(s.at) + '</td><td class="mono ans-cell">' + h(s.answer) + '</td><td>' + verdictChip(s.verdict) + '</td></tr>';
            }).join('') + '</tbody></table>'
          : '<p class="muted">Chưa nộp lần nào.</p>') + '</div>' : '') +
        '<div class="card pager">' +
          (p.prev ? '<a class="btn" href="#/bai/' + h(p.prev) + '">← ' + h(p.prev) + '</a>' : '<span></span>') +
          (p.next ? '<a class="btn" href="#/bai/' + h(p.next) + '">' + h(p.next) + ' →</a>' : '') +
        '</div>' +
      '</aside></div>';

    baoLoiMount($('#bl-box'), p.id, me);

    // --- kết quả lần nộp trước ---
    function showVerdict(r) {
      var box = $('#verdict');
      if (!r) { box.innerHTML = ''; return; }
      var x = r.queued ? { cls: 'v-pe', long: '📴 Đã lưu bài – chờ có mạng' } : VERDICT[r.verdict];
      var extra = r.verdict === 'AC' ? 'Bài được tính vào bảng xếp hạng nếu bạn chưa xem lời giải trước đó.'
        : r.verdict === 'WA' ? 'Kiểm tra lại các bước tính rồi nộp lại nhé.'
        : (r.msg || '');
      box.innerHTML = '<div class="vbox ' + x.cls + '"><b>' + x.long + '</b><span>' + h(extra) + '</span></div>';
    }
    if (last) showVerdict(last.r);

    // --- trả lời ---
    if (p.loai === 'tu_luan') {
      tlWidget($('#tl-box'), { pid: p.id, me: me, onGraded: function () { tlHistory($('#tl-hist'), p.id); drawHeader(); } });
      if (me) tlHistory($('#tl-hist'), p.id);
    } else if (p.loai === 'dung_sai') {
      $$('[data-tf]').forEach(function (e) { e.onchange = function () { picked = TF.value(V); showVerdict(null); }; });
    } else if (p.loai === 'trac_nghiem') {
      var optBtns = $$('.opt');
      function paint() { optBtns.forEach(function (b, i) { b.classList.toggle('on', i === picked); }); }
      optBtns.forEach(function (b, i) { b.onclick = function () { picked = i; paint(); showVerdict(null); }; });
      paint();
    } else {
      var inp = $('#ans'), pv = $('#ans-preview');
      function preview() {
        var d = Checker.describe(inp.value);
        pv.innerHTML = !inp.value.trim() ? '' : d.ok
          ? '<span class="muted">Máy hiểu là:</span> <b class="mono">' + h(d.text) + '</b>'
          : '<span class="warn">' + h(d.text) + '</span> <span class="muted">(nếu đáp án là chữ thì cứ nộp)</span>';
      }
      inp.addEventListener('input', preview);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      preview();
    }

    async function submit() {
      if (!me) { requireLogin(); return; }
      var answer = p.loai === 'dung_sai' ? TF.value(V) : p.loai === 'trac_nghiem' ? picked : $('#ans').value;
      if (p.loai === 'trac_nghiem' && picked === null) { showVerdict({ verdict: 'PE', msg: 'Hãy chọn một phương án.' }); return; }
      try {
        var r = await DB.submit(p.id, answer);
        LAST[p.id] = { r: r, answer: answer };
        if (r.verdict === 'PE') { showVerdict(r); return; }
        await viewProblem(id);
        await drawHeader();
      } catch (e) { toast(e.message, 'err'); }
    }
    if ($('#btn-submit')) $('#btn-submit').onclick = submit;

    // --- lời giải ---
    function drawSol() {
      var box = $('#sol');
      if (p.loi_giai !== undefined) {
        box.innerHTML = '<h2>Lời giải</h2>' +
          '<div class="answer-key">Đáp án: <b>' + R.inline(p.dap_an_hien) + '</b></div>' +
          (p.loi_giai ? '<div class="statement">' + R.block(p.loi_giai) + '</div>' : '<p class="muted">Bài này chưa có lời giải chi tiết.</p>');
        return;
      }
      box.innerHTML = '<h2>Lời giải</h2>' +
        (confirmView
          ? '<p class="warn-box">Xem lời giải thì bài này <b>không được tính</b> vào bảng xếp hạng của bạn nữa. Vẫn xem?</p>' +
            '<div class="actions"><button type="button" class="btn btn-danger" id="btn-view-yes">Vẫn xem lời giải</button><button type="button" class="btn" id="btn-view-no">Thôi, làm tiếp</button></div>'
          : '<p class="muted">Lời giải mở khi bạn giải đúng. Bí quá thì có thể xem trước.</p>' +
            '<div class="actions"><button type="button" class="btn" id="btn-view">Xem lời giải</button></div>');
      var v = document.getElementById('btn-view');
      if (v) v.onclick = function () { if (!me) { requireLogin(); return; } confirmView = true; drawSol(); };
      var y = document.getElementById('btn-view-yes');
      if (y) y.onclick = async function () { await DB.viewSolution(p.id); viewProblem(id); };
      var n = document.getElementById('btn-view-no');
      if (n) n.onclick = function () { confirmView = false; drawSol(); };
    }
    drawSol();
    if (p.loai !== 'tu_luan') hocMount(p, me, mine);
  }

  // ======================================================================
  // Bài nộp
  // ======================================================================
  // viewSubs hiển thị lịch sử lượt nộp. viewRank ngay sau đó trình bày thứ hạng theo bộ lọc lớp.
  async function viewSubs() {
    var me = await DB.me();
    var subs = await DB.submissions({ mine: SUBS_MINE && !!me, limit: 300 });
    var staff = !!me && me.staff;
    var counted = false; V.classList.remove('sb-still');
    var open = null, confirmPid = null;          // dòng đang mở chi tiết; bài đang hỏi xác nhận xem lời giải
    // Học sinh chỉ thấy câu trả lời của mình (tránh chép đáp án); giáo viên thấy hết
    function canSee(s) { return s.isMe || staff; }

    function draw() {
      V.innerHTML =
        '<div class="page-head"><h1>Bài nộp</h1><span class="muted">' + subs.length + ' lượt gần nhất</span>' +
          (me ? '<label class="check"><input type="checkbox" id="mine"' + (SUBS_MINE ? ' checked' : '') + '> Chỉ bài của tôi</label>' : '') + '</div>' +
        '<p class="muted lead">' + (staff ? 'Bấm “Xem” để xem câu trả lời của học sinh cùng đáp án và lời giải.'
          : 'Bấm “Xem” ở bài nộp của bạn để xem lại đề, đáp án và lời giải. Câu trả lời của bạn khác được ẩn.') + '</p>' +
        subsSummary(subs) +
        '<div class="card flush"><div class="table-wrap"><table class="tbl tbl-subs">' +
          '<thead><tr><th>Thời gian</th><th>Người nộp</th><th>Bài</th><th>Đáp án đã nộp</th><th>Kết quả</th><th></th></tr></thead><tbody>' +
          (subs.length ? subs.map(function (s) {
            var see = canSee(s), isOpen = open === s.id;
            return '<tr class="' + (s.isMe ? 'row-me' : '') + (isOpen ? ' row-open' : '') + '"><td class="muted nowrap">' + fmtTime(s.at) + '</td>' +
              '<td>' + h(s.userName) + '</td>' +
              '<td><a href="#/bai/' + h(s.pid) + '"><span class="mono">' + h(s.pid) + '</span> · ' + R.inline(s.title) + '</a></td>' +
              '<td class="mono ans-cell">' + (see ? h(s.answer) : '<span class="muted" title="Chỉ người nộp và giáo viên xem được">ẩn</span>') + '</td>' +
              '<td>' + verdictChip(s.verdict) + '</td>' +
              '<td class="nowrap">' + (see ? '<button type="button" class="btn btn-sm sub-open" data-id="' + h(s.id) + '" aria-expanded="' + isOpen + '">' + (isOpen ? 'Đóng' : 'Xem') + '</button>' : '') + '</td></tr>' +
              (isOpen ? '<tr class="sub-detail"><td colspan="6"><div id="sub-box">Đang tải…</div></td></tr>' : '');
          }).join('') : '<tr><td colspan="6" class="empty">Chưa có lượt nộp nào.</td></tr>') +
        '</tbody></table></div></div>';
      var m = $('#mine');
      if (m) m.onchange = function () { SUBS_MINE = m.checked; viewSubs(); };
      $$('.sub-open').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-id');
          open = String(open) === id ? null : subs.find(function (x) { return String(x.id) === id; }).id;
          confirmPid = null;
          draw();
        };
      });
      if (open !== null) fillDetail(subs.find(function (x) { return x.id === open; }));
      if (!counted) { counted = true; countUp(); } else V.classList.add('sb-still');
    }

    async function fillDetail(s) {
      var box = $('#sub-box');
      try {
        var p = await DB.getProblem(s.pid);
        if (!p) { box.innerHTML = '<p class="muted">Bài này đã bị xoá.</p>'; return; }
        var unlocked = p.loi_giai !== undefined;
        var head =
          '<div class="statement small-st">' + R.block(p.de) + '</div>' +
          (p.loai === 'dung_sai' ? TF.statements(p) : p.loai === 'trac_nghiem' ? '<div class="opts">' + p.lua_chon.map(function (o, i) {
            var cls = unlocked && p.dap_an_tn === i ? ' correct' : '';
            return '<div class="opt' + cls + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + R.inline(o) + '</span></div>';
          }).join('') + '</div>' : '') +
          '<div class="review-ans"><span class="muted">' + (s.isMe ? 'Bạn trả lời' : h(s.userName) + ' trả lời') + ':</span> <b class="mono">' + h(s.answer) + '</b> ' + verdictChip(s.verdict) + '</div>';
        if (unlocked) {
          box.innerHTML = head +
            '<div class="review-ans"><span class="muted">Đáp án đúng:</span> <b class="ok">' + R.inline(p.dap_an_hien) + '</b></div>' +
            (p.loi_giai ? '<div class="sol-box"><b>Lời giải</b>' + R.block(p.loi_giai) + '</div>' : '<p class="muted">Bài này chưa có lời giải chi tiết.</p>');
        } else if (confirmPid === s.pid) {
          box.innerHTML = head +
            '<p class="warn-box">Bạn chưa giải đúng bài này. Xem đáp án và lời giải thì bài <b>không được tính</b> vào bảng xếp hạng của bạn nữa. Vẫn xem?</p>' +
            '<div class="actions"><button type="button" class="btn btn-danger" id="sol-yes">Vẫn xem</button><button type="button" class="btn" id="sol-no">Thôi</button>' +
            '<a class="btn btn-primary" href="#/bai/' + h(s.pid) + '">Làm lại bài này</a></div>';
          $('#sol-yes').onclick = async function () {
            try { await DB.viewSolution(s.pid); confirmPid = null; fillDetail(s); }
            catch (e) { toast(e.message, 'err'); }
          };
          $('#sol-no').onclick = function () { confirmPid = null; fillDetail(s); };
        } else {
          box.innerHTML = head +
            '<p class="muted">Đáp án và lời giải mở khi bạn giải đúng bài này.</p>' +
            '<div class="actions"><a class="btn btn-primary" href="#/bai/' + h(s.pid) + '">Làm lại bài này</a><button type="button" class="btn" id="sol-ask">Xem đáp án & lời giải</button></div>';
          $('#sol-ask').onclick = function () { confirmPid = s.pid; fillDetail(s); };
        }
      } catch (e) { box.innerHTML = '<p class="warn">' + h(e.message) + '</p>'; }
    }
    draw();
  }

  // ======================================================================
  // Xếp hạng
  // ======================================================================
  async function viewRank() {
    var me = await DB.me(), classes = await DB.listClasses();
    var lop = RANK_LOP !== null ? RANK_LOP : (me && me.lopId ? me.lopId : '');
    var rows = await DB.ranking(lop || undefined);
    V.innerHTML =
      '<div class="page-head"><h1>Bảng xếp hạng</h1><span class="muted">' + rows.length + ' người</span>' +
        (classes.length ? '<span class="push">' + lopSelect('rk-lop', classes, lop) + '</span>' : '') + '</div>' +
      '<p class="muted lead">Xếp theo số bài giải được. Bằng nhau thì ít lần nộp sai hơn đứng trên, rồi đến ai đạt sớm hơn. Bài đã xem lời giải trước khi giải không được tính.</p>' + podium(rows) +
      '<div class="card flush"><div class="table-wrap"><table class="tbl">' +
        '<thead><tr><th class="c-rank">Hạng</th><th>Họ tên</th><th class="num">Bài đã giải</th><th class="num">Lần nộp sai</th><th class="num">Bài đã thử</th><th>Giải gần nhất</th></tr></thead><tbody>' +
        (rows.length ? rows.map(function (r, i) {
          return '<tr class="' + (r.isMe ? 'row-me' : '') + '"><td class="c-rank"><span class="rank rank-' + (i < 3 ? i + 1 : 'n') + '">' + (i + 1) + '</span></td>' +
            '<td><span class="rk-who">' + profLink(r.userId, avatarHtml(r.name, r.decor && r.decor.avatar, 'sm') + '<b>' + nameHtml(r.name, r.decor) + '</b>') + (r.isMe ? ' <span class="chip chip-tag">bạn</span>' : '') + (r.lopTen && !lop ? ' <span class="muted small">' + h(r.lopTen) + '</span>' : '') + '</span></td>' +
            '<td class="num mono big-num">' + r.solved + '</td><td class="num mono">' + r.wa + '</td><td class="num mono">' + r.tried + '</td>' +
            '<td class="muted">' + (r.last ? fmtTime(r.last) : '—') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" class="empty">Chưa có ai nộp bài.</td></tr>') +
      '</tbody></table></div></div>';
    var sel = $('#rk-lop');
    if (sel) sel.onchange = function () { RANK_LOP = sel.value; viewRank(); };
    countUp();
    duaMount();
  }

  // ======================================================================
  // Đăng nhập – tài khoản do giáo viên cấp
  // ======================================================================
  // Khung "phòng học ban đêm" (js/auth-fx.js) cho đăng nhập / đăng ký
  function authKicker(org) { return h(org.ten ? 'KỲ THI VÀO 10 · ' + org.ten.toUpperCase() : 'KỲ THI VÀO LỚP 10 · ÔN10'); }

  // @12 Đăng nhập và đăng ký
  // viewLogin gắn sự kiện gửi vào #f-login. Sau khi DB.login thành công, NEXT cho biết trang cần quay lại.
  // viewRegister xử lý đăng ký, viewSetup thiết lập ban đầu, viewAccount quản lý tài khoản đã đăng nhập.
  async function viewLogin() {
    var me = await DB.me(), org = await DB.org();
    V.classList.add('bleed');
    V.innerHTML = AuthFX.html({
      kind: 'login',
      kicker: authKicker(org),
      title: 'Đăng nhập Ôn Toán 10',
      sub: 'Đăng nhập để luyện bài và tham gia cuộc thi.',
      body:
        '<form id="f-login" autocomplete="on">' +
          (me ? '<p class="ax-note">Đang đăng nhập: <b>' + h(me.name) + '</b>. Đăng nhập tài khoản khác để đổi người.</p>' : '') +
          '<label class="lbl" for="un">Tên đăng nhập</label>' +
          '<input id="un" class="input mono" data-sbd autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="VD: an.nm">' +
          '<label class="lbl" for="pw">Mật khẩu</label>' + AuthFX.pw('pw', 'current-password') +
          '<div id="login-err">' + (DB.authMsg ? '<div class="warn-box">' + h(DB.authMsg) + '</div>' : '') + '</div>' +
          '<div class="actions"><button type="submit" class="btn btn-primary btn-lg ax-go" id="l-go">Đăng nhập</button></div>' +
          (DB.mode === 'supabase' ? '<p class="ax-foot qmk-link"><a href="#/quen-mat-khau">Quên tên đăng nhập hoặc mật khẩu?</a></p>' : '') +
          (DB.mode === 'supabase' && org.hasTeacher ? '<p class="ax-foot">Chưa có tài khoản? <a href="#/dang-ky">Đăng ký</a> – dùng được ngay.</p>' : '') +
        '</form>' +
        (!org.hasTeacher
          ? '<div class="ax-setup"><b>Lần đầu dùng?</b> Chưa có tài khoản giáo viên nào. Thầy cô tạo trường/trung tâm, tài khoản giáo viên và lớp đầu tiên tại đây. <a href="#/thiet-lap">Thiết lập cho giáo viên →</a></div>'
          : '')
    });
    var fx = AuthFX.mount($('.ax-stage'), { greet: 'Chào bạn! Đăng nhập để bắt đầu học nhé ✍️' });
    if (window.__on10Un) { $('#un').value = window.__on10Un; window.__on10Un = ''; $('#pw').focus({ preventScroll: true }); }
    else $('#un').focus({ preventScroll: true });
    $('#f-login').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('#l-go');
      btn.disabled = true;
      try {
        var u = await DB.login($('#un').value, $('#pw').value);
        $('#login-err').innerHTML = '';
        await fx.success('ĐĂNG NHẬP<br>THÀNH CÔNG', 'Chúc ' + u.name + ' làm bài tốt! 🍀');
        toast('Xin chào ' + u.name + '!', 'ok');
        var back = NEXT; NEXT = null;
        go(back && back.indexOf('#/dang-nhap') < 0 && back.indexOf('#/thiet-lap') < 0 ? back : '#/');
      } catch (err) {
        btn.disabled = false;
        $('#login-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>';
        fx.fail('Ối… sai rồi, thử lại nhé');
        $('#pw').select();
      }
    });
  }

  // Độ mạnh mật khẩu 0–4 → "công suất" bóng đèn
  function pwScore(p) {
    if (!p || p.length < 6) return 0;
    var s = 1;
    if (p.length >= 10) s++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return Math.min(4, s);
  }

  async function viewRegister() {
    var me = await DB.me(), org = await DB.org();
    V.classList.add('bleed');
    function stage(title, sub, body) {
      V.innerHTML = AuthFX.html({ kind: 'register', kicker: authKicker(org), title: title, sub: sub, body: body });
      return AuthFX.mount($('.ax-stage'), { greet: 'Điền vài dòng là vào học ngay 🚀' });
    }
    if (me) {
      stage('Bạn đang đăng nhập', 'Đăng xuất trước nếu muốn đăng ký tài khoản khác.', '<div class="actions"><a class="btn" href="#/">← Trang chủ</a></div>');
      return;
    }
    var lops = [];
    try { lops = await DB.signupClasses(); } catch (e) { /* chỉ dùng để gợi ý */ }
    if (DB.mode !== 'supabase') {
      stage('Chưa mở đăng ký',
        h('Đăng ký chỉ có khi web đã nối máy chủ.'),
        '<div class="actions"><a class="btn" href="#/dang-nhap">← Đăng nhập</a></div>');
      return;
    }
    var orgList = [];
    lops.forEach(function (l) { if (l.truong && orgList.indexOf(l.truong) < 0) orgList.push(l.truong); });
    function khoa(t) { return R.plain(String(t || '')).replace(/[^a-z0-9]/g, ''); }
    var VN = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
    function khoaDau(t) { return String(t || '').normalize('NFC').toLowerCase().replace(new RegExp('[^a-z0-9' + VN + ']', 'g'), ''); }
    // kiểm tra tên trường: phải có dấu và phải là trường đã có trên web
    function ktTruong(t) {
      t = String(t || '').trim();
      if (!t) return 'Nhập tên trường / trung tâm của bạn.';
      if (!orgList.length) return '';
      var kd = khoaDau(t), kd2 = kd.replace(/^trường/, '');
      var hit = orgList.filter(function (o) { var k = khoaDau(o); return k === kd || k === kd2; });
      if (!hit.length && kd2.length >= 6) hit = orgList.filter(function (o) { return khoaDau(o).indexOf(kd2) >= 0; });
      if (hit.length === 1) return '';
      if (hit.length > 1) return 'Tên này trùng nhiều trường – gõ đầy đủ hơn hoặc chọn trong danh sách gợi ý.';
      // chưa có trên web: chỉ bắt gõ có dấu; máy chủ sẽ kiểm tra có phải trường thật ở Nghệ An không
      if (/[a-z]/i.test(t) && !new RegExp('[' + VN + ']', 'i').test(t.normalize('NFC')))
        return 'Hãy gõ tên trường CÓ DẤU (tiếng Việt), ví dụ: THCS Thành Vinh 4.';
      return '';
    }
    function baoTruong() {
      var e = ktTruong($('#r-org').value), box = $('#r-org-err');
      $('#r-org').setAttribute('aria-invalid', e ? 'true' : 'false');
      box.innerHTML = e ? '<div class="err-box small">' + h(e) + '</div>' : '';
      return e;
    }
    function lopGoiY(truong) {
      var k = khoa(truong).replace(/^truong/, ''), seen = [];
      lops.forEach(function (l) {
        var kt = khoa(l.truong);
        if (k && (kt === k || (k.length >= 5 && kt.indexOf(k) >= 0)) && seen.indexOf(l.ten) < 0) seen.push(l.ten);
      });
      return seen.map(function (t) { return '<option value="' + h(t) + '">'; }).join('');
    }
    var WATT = [['△ Tam giác', 'Quá ngắn'], ['□ Tứ giác', 'Yếu'], ['⬠ Ngũ giác', 'Tạm được'], ['⬡ Lục giác', 'Khá mạnh'], ['◯ Hình tròn', 'Rất mạnh']];
    var fx = stage('Đăng ký học sinh',
      'Đăng ký xong là dùng được ngay – không cần chờ giáo viên duyệt.',
      '<form id="f-reg" autocomplete="on">' +
        '<label class="lbl" for="r-name">Họ và tên</label><input id="r-name" class="input" maxlength="40" autocomplete="name" placeholder="VD: Trần Thu Hà">' +
        '<div class="grid2 reg-tl">' +
          '<div><label class="lbl" for="r-org">Trường / trung tâm</label><input id="r-org" class="input" list="r-org-dl" maxlength="80" autocomplete="organization" placeholder="VD: THCS Trường Vinh 3">' +
            '<datalist id="r-org-dl">' + orgList.map(function (t) { return '<option value="' + h(t) + '">'; }).join('') + '</datalist><div id="r-org-err" aria-live="polite"></div></div>' +
          '<div><label class="lbl" for="r-lop">Lớp</label><input id="r-lop" class="input" list="r-lop-dl" maxlength="20" autocapitalize="characters" placeholder="VD: 9A1"><datalist id="r-lop-dl"></datalist></div>' +
        '</div>' +
        '<p class="muted small reg-note">Gõ <b>loại trường + tên thật</b>, <b>có dấu</b> (VD: THCS Thành Vinh 4, THCS Nguyễn Du) hoặc chọn trong gợi ý – tên trường bịa sẽ không đăng ký được. Nếu chưa khớp lớp nào, thầy cô sẽ xếp lớp cho bạn sau.</p>' +
        '<label class="lbl" for="r-un">Tên đăng nhập <span class="ax-hintx">chữ thường không dấu, số, dấu chấm</span></label>' +
        '<input id="r-un" class="input mono" data-sbd maxlength="24" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="VD: ha.tt">' +
        '<label class="lbl" for="r-mail">Gmail <span class="ax-hintx">để lấy lại mật khẩu khi quên</span></label>' +
        '<input id="r-mail" class="input" type="email" maxlength="120" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="VD: ha.tran2011@gmail.com">' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="r-pw">Mật khẩu <span class="ax-hintx">≥ 6 ký tự</span></label>' + AuthFX.pw('r-pw', 'new-password') + '</div>' +
          '<div><label class="lbl" for="r-pw2">Nhập lại mật khẩu</label>' + AuthFX.pw('r-pw2', 'new-password') + '</div>' +
        '</div>' +
        '<div class="ax-watt" id="r-watt" data-s="0"><span class="ax-watt-bar"><i></i></span><span class="ax-watt-t">Độ mạnh mật khẩu – càng mạnh, hình càng nhiều cạnh</span></div>' +
        '<div id="r-err"></div>' +
        '<div class="actions"><button type="submit" class="btn btn-primary btn-lg ax-go" id="r-go">Đăng ký →</button><a class="btn" href="#/dang-nhap">Đã có tài khoản</a></div>' +
      '</form>');
    $('#r-org').addEventListener('input', function (e) { $('#r-lop-dl').innerHTML = lopGoiY(e.target.value); if ($('#r-org-err').innerHTML) baoTruong(); });
    $('#r-org').addEventListener('blur', function (e) { if (e.target.value.trim()) baoTruong(); });
    $('#r-lop').addEventListener('blur', function (e) { e.target.value = e.target.value.trim().toUpperCase().replace(/^LỚP\s*/, ''); });
    var nameIn = $('#r-name'), unIn = $('#r-un'), pwIn = $('#r-pw'), pw2In = $('#r-pw2'), watt = $('#r-watt'), touched = false;
    nameIn.focus({ preventScroll: true });
    unIn.addEventListener('input', function () { touched = true; });
    nameIn.addEventListener('input', function () {
      if (touched) return;
      var w = R.plain(nameIn.value).replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
      unIn.value = !w.length ? '' : w.length === 1 ? w[0] : w[w.length - 1] + '.' + w.slice(0, -1).map(function (x) { return x[0]; }).join('');
      unIn.dispatchEvent(new Event('input'));   // cập nhật số báo danh
      touched = false;
    });
    var lastScore = -1, matched = false;
    function onPw() {
      var p = pwIn.value, s = pwScore(p);
      watt.setAttribute('data-s', p ? s + 1 : 0);
      watt.querySelector('.ax-watt-t').textContent = p ? WATT[s][0] + ' · ' + WATT[s][1] : 'Độ mạnh mật khẩu – càng mạnh, hình càng nhiều cạnh';
      if (fx.setStrength) fx.setStrength(p ? s + 1 : 0);
      if (p && s !== lastScore && s === 4) fx.say('Tròn trịa hoàn hảo! Mật khẩu rất mạnh 😎', 1800);
      lastScore = p ? s : -1;
      var m = !!p && p === pw2In.value;
      if (m && !matched) fx.say('Khớp rồi ✓', 1200);
      matched = m;
    }
    pwIn.addEventListener('input', onPw);
    pw2In.addEventListener('input', onPw);
    $('#f-reg').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('#r-go');
      btn.disabled = true;
      try {
        if (baoTruong()) { $('#r-org').focus(); throw new Error(ktTruong($('#r-org').value)); }
        var kq = await DB.register({ name: nameIn.value, truong: $('#r-org').value, lop: $('#r-lop').value, username: unIn.value, email: $('#r-mail').value, pass: pwIn.value, pass2: pw2In.value });
        var lopTen = kq.lop || '';
        fx.setPower(1);
        var un0 = unIn.value.trim().toLowerCase(), pw0 = pwIn.value;
        await fx.success('ĐĂNG KÝ<br>THÀNH CÔNG', 'Chào mừng bạn đến với Ôn Toán 10 🎉');
        try { await DB.login(un0, pw0); location.hash = '#/'; return; } catch (e2) { /* đăng nhập tự động lỗi → mời đăng nhập tay */ }
        $('.ax-title').textContent = 'Đăng ký thành công';
        var sub = $('.ax-sub'); if (sub) sub.remove();
        $('.ax-body').innerHTML =
          '<p>Tài khoản <b class="mono">' + h(un0) + '</b> ' + (lopTen ? 'đã vào lớp <b>' + h(lopTen) + '</b>' : 'đã tạo xong ở trường <b>' + h(kq.truong || '') + '</b> – thầy cô sẽ xếp lớp cho bạn sau') + ' và dùng được ngay.</p>' +
          '<div class="actions"><a class="btn btn-primary" href="#/dang-nhap">Đăng nhập</a></div>';
      } catch (err) {
        btn.disabled = false;
        $('#r-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>';
        fx.fail('Đơn còn thiếu gì đó… xem lại nhé');
      }
    });
  }

  async function viewSetup() {
    var org = await DB.org();
    if (org.hasTeacher) {
      V.innerHTML = '<div class="narrow"><div class="card"><h1>Đã thiết lập xong</h1><p class="muted">' + h(org.ten || '') + ' đã có tài khoản giáo viên.</p><a class="btn btn-primary" href="#/dang-nhap">Đăng nhập</a></div></div>';
      return;
    }
    V.innerHTML =
      '<div class="narrow">' +
      '<form class="card" id="f-setup">' +
        '<div class="eyebrow">THIẾT LẬP LẦN ĐẦU</div>' +
        '<h1>Tạo trường & tài khoản giáo viên</h1>' +
        '<p class="muted">Học sinh thuộc lớp, lớp thuộc trường/trung tâm. Sau bước này thầy cô vào mục <b>Lớp & học sinh</b> để cấp tài khoản cho cả lớp.</p>' +
        '<label class="lbl" for="s-org">Trường / trung tâm</label>' +
        '<input id="s-org" class="input" maxlength="80" placeholder="VD: THCS Nguyễn Du">' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="s-lop">Lớp đầu tiên <span class="muted">(có thể để trống)</span></label><input id="s-lop" class="input" maxlength="40" placeholder="VD: 9A1"></div>' +
          '<div><label class="lbl" for="s-nk">Năm học</label><input id="s-nk" class="input" maxlength="20" value="' + h(schoolYear()) + '"></div>' +
        '</div>' +
        '<h3>Tài khoản giáo viên</h3>' +
        '<label class="lbl" for="s-name">Họ tên</label>' +
        '<input id="s-name" class="input" maxlength="40" placeholder="VD: Nguyễn Thị Lan">' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="s-un">Tên đăng nhập</label><input id="s-un" class="input mono" maxlength="24" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="VD: co.lan"></div>' +
          '<div><label class="lbl" for="s-pw">Mật khẩu <span class="muted">(ít nhất 6 ký tự)</span></label><input id="s-pw" class="input mono" type="password" autocomplete="new-password"></div>' +
        '</div>' +
        (DB.mode === 'supabase' ? '<label class="check"><input type="checkbox" id="s-mau" checked> Thêm 14 bài mẫu và 1 đề thi thử vào ngân hàng</label>' : '') +
        '<div id="s-err"></div>' +
        '<div class="actions"><button type="submit" class="btn btn-primary" id="s-go">Tạo và đăng nhập</button></div>' +
      '</form></div>';
    $('#s-org').focus();
    $('#f-setup').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('#s-go');
      btn.disabled = true; btn.textContent = 'Đang tạo…';
      try {
        await DB.setup({ org: $('#s-org').value, lop: $('#s-lop').value, nienKhoa: $('#s-nk').value, name: $('#s-name').value, username: $('#s-un').value, pass: $('#s-pw').value, mau: !!($('#s-mau') && $('#s-mau').checked) });
        toast('Đã tạo xong – tiếp theo hãy thêm học sinh', 'ok');
        go('#/giao-vien/lop');
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Tạo và đăng nhập';
        $('#s-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>';
      }
    });
  }
  function schoolYear() {
    var d = new Date(), y = d.getFullYear();
    return d.getMonth() >= 7 ? y + '–' + (y + 1) : (y - 1) + '–' + y;
  }

  async function viewAccount() {
    var me = await DB.me();
    if (!me) { requireLogin(); return; }
    V.innerHTML =
      '<div class="narrow">' +
      '<div class="card">' +
        '<div class="card-head"><h1>' + h(me.name) + '</h1><a class="btn btn-sm" href="#/ho-so">Xem hồ sơ</a></div>' +
        '<div class="kv"><span>Tên đăng nhập</span><b class="mono">' + h(me.username) + '</b></div>' +
        '<div class="kv"><span>Vai trò</span><b>' + (me.admin ? 'Admin' : me.staff ? 'Giáo viên' : 'Học sinh') + '</b></div>' +
        (!me.staff ? '<div class="kv"><span>Lớp</span><b>' + h(me.lopTen || 'Chưa xếp lớp') + '</b></div>' : '') +
        '<div class="kv"><span>Trường / trung tâm</span><b>' + h(me.orgTen || '—') + '</b></div>' +
      '</div>' +
      (DB.mode === 'supabase' ? '<form class="card" id="f-gm"><h2>Gmail lấy lại mật khẩu</h2>' +
        '<p class="muted small">Khi quên tên đăng nhập hoặc mật khẩu, web gửi link đặt lại về Gmail này.</p>' +
        '<label class="lbl" for="gm-in">Gmail</label><input id="gm-in" class="input" type="email" maxlength="120" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="VD: ten.cua.ban@gmail.com">' +
        '<div id="gm-err"></div><div class="actions"><button type="submit" class="btn btn-primary">Lưu Gmail</button></div></form>' : '') +
      '<form class="card" id="f-pw">' +
        '<h2>Đổi mật khẩu</h2>' +
        '<label class="lbl" for="pw-old">Mật khẩu hiện tại</label><input id="pw-old" class="input mono" type="password" autocomplete="current-password">' +
        '<label class="lbl" for="pw-new">Mật khẩu mới <span class="muted">(ít nhất 6 ký tự)</span></label><input id="pw-new" class="input mono" type="password" autocomplete="new-password">' +
        '<div id="pw-err"></div>' +
        '<div class="actions"><button type="submit" class="btn btn-primary">Đổi mật khẩu</button></div>' +
      '</form></div>';
    if ($('#f-gm') && DB.myGmail) {
      DB.myGmail().then(function (g) { if (g && g.email && $('#gm-in')) $('#gm-in').value = g.email; }).catch(function () {});
      $('#f-gm').addEventListener('submit', async function (e) {
        e.preventDefault();
        try { var g = await DB.setGmail($('#gm-in').value); $('#gm-in').value = g.email; $('#gm-err').innerHTML = ''; toast('Đã lưu Gmail', 'ok'); if (window.On10Gm) On10Gm.ok(); }
        catch (err) { $('#gm-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>'; }
      });
    }
    $('#f-pw').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await DB.changePassword($('#pw-old').value, $('#pw-new').value);
        toast('Đã đổi mật khẩu', 'ok');
        viewAccount();
      } catch (err) { $('#pw-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>'; }
    });
  }

  // Trang của giáo viên: chưa đăng nhập → đăng nhập; học sinh → báo không có quyền
  async function gvOnly() {
    var me = await DB.me();
    if (me && me.staff) return me;
    if (!me) { requireLogin(); return null; }
    V.innerHTML = '<div class="narrow"><div class="card"><h1>Trang dành cho giáo viên</h1><p class="muted">Tài khoản <b>' + h(me.name) + '</b> là tài khoản học sinh nên không vào được mục này.</p><a class="btn" href="#/">← Về trang chủ</a></div></div>';
    return null;
  }
  // Ô chọn lớp dùng cho bảng xếp hạng / thống kê
  function lopSelect(id, classes, value, withNone) {
    return '<select id="' + id + '" class="input input-sm" aria-label="Lọc theo lớp">' +
      '<option value="">Tất cả các lớp</option>' +
      classes.map(function (l) { return '<option value="' + h(l.id) + '"' + (value === l.id ? ' selected' : '') + '>Lớp ' + h(l.ten) + '</option>'; }).join('') +
      (withNone ? '<option value="none"' + (value === 'none' ? ' selected' : '') + '>Chưa xếp lớp</option>' : '') +
    '</select>';
  }

  // ======================================================================
  // Soạn bài – danh sách quản lý
  // ======================================================================
  // Câu "chỉ dùng trong đề" của giáo viên khác không hiện ở ngân hàng chung
  // @13 Ngân hàng bài và gõ nhanh
  // viewManage lọc ngân hàng theo từ khóa và phạm vi. Các hàm dưới đây xét câu nào được liệt kê.
  function bankVisible(p) { return !p.thuoc_thi && (!p.rieng || p.mine || p.canEdit); }
  function riengChip(p) { return p.rieng ? '<span class="chip chip-rieng" title="Chỉ dùng trong đề thi, học sinh không thấy ở mục Bài tập">Riêng đề thi</span>' : ''; }
  function setName(p) { return p.bo_de || 'Chưa xếp bộ đề'; }
  function setOptions(ps, cur) {
    var names = {};
    ps.forEach(function (p) { var k = p.bo_de || ''; names[k] = (names[k] || 0) + 1; });
    return '<option value="">Mọi bộ đề</option>' + Object.keys(names).sort(function (a, b) { return a ? b ? a.localeCompare(b, 'vi') : -1 : 1; }).map(function (k) {
      var v = k || '\u0000';
      return '<option value="' + h(v) + '"' + (cur === v ? ' selected' : '') + '>' + h(k || 'Chưa xếp bộ đề') + ' (' + names[k] + ')</option>';
    }).join('');
  }
  function setMatch(p, v) { return !v || (v === '\u0000' ? !p.bo_de : p.bo_de === v); }

  async function viewManage() {
    if (!(await gvOnly())) return;
    var all = (await DB.listProblems()).filter(bankVisible);
    var armed = null;
    if (!MG.scope) MG.scope = all.some(function (p) { return p.mine; }) ? 'mine' : 'all';
    V.innerHTML =
      teacherHead('bank', all.length + ' bài trong ngân hàng') +
      '<div class="actions wrap">' +
        '<a class="btn btn-primary" href="#/soan/moi">+ Bài mới</a>' +
        '<a class="btn" href="#/soan/nhieu">Nhập đề Word</a>' +
        '<button type="button" class="btn" id="btn-export">Xuất file JSON</button>' +
        '<label class="btn" for="imp">Nhập file JSON</label><input id="imp" type="file" accept=".json,application/json" hidden>' +
      '</div>' +
      '<div class="filters bank-filters">' +
        '<input id="m-q" class="input grow" type="search" placeholder="Tìm câu hoặc bộ đề…" value="' + h(MG.q) + '">' +
        '<select id="m-scope" class="input" aria-label="Người soạn"><option value="mine">Câu của tôi</option><option value="all">Cả trường</option></select>' +
        '<select id="m-kind" class="input" aria-label="Phạm vi dùng"><option value="">Mọi câu</option><option value="pub">Dùng cho luyện tập</option><option value="rieng">Chỉ dùng trong đề thi</option></select>' +
      '</div>' +
      '<div id="m-groups"></div>';
    $('#m-scope').value = MG.scope; $('#m-kind').value = MG.kind;

    function draw() {
      var q = R.plain(MG.q).trim();
      var rows = all.filter(function (p) {
        return (MG.scope === 'all' || p.mine) && (!MG.kind || (MG.kind === 'rieng') === p.rieng) && (!q || p.searchText.indexOf(q) >= 0);
      });
      var groups = {}, order = [];
      rows.forEach(function (p) {
        var k = p.bo_de || '';
        if (!groups[k]) { groups[k] = []; order.push(k); }
        groups[k].push(p);
      });
      // Bộ mới nhập lên đầu; câu chưa xếp bộ đề xuống cuối
      var newest = function (k) { return Math.max.apply(null, groups[k].map(function (p) { return p.createdAt || 0; })); };
      order.sort(function (a, b) { return !a ? 1 : !b ? -1 : newest(b) - newest(a); });
      $('#m-groups').innerHTML = !rows.length ? '<div class="card"><p class="muted">' + (all.length ? 'Không có câu nào khớp bộ lọc.' : 'Ngân hàng chưa có câu nào.') + '</p></div>' :
        order.map(function (k, gi) {
          var g = groups[k], own = g.filter(function (p) { return p.canEdit; }), nr = g.filter(function (p) { return p.rieng; }).length;
          var ownPriv = own.filter(function (p) { return p.rieng; }).length;
          return '<details class="card flush set-group"' + (q || order.length <= 3 || gi === 0 ? ' open' : '') + ' data-set="' + h(k) + '">' +
            '<summary><span class="set-name">' + h(k || 'Chưa xếp bộ đề') + '</span><span class="muted small">' + g.length + ' câu' + (nr ? ' · ' + nr + ' riêng đề thi' : '') + '</span></summary>' +
            '<div class="set-actions actions wrap">' +
              '<button type="button" class="btn btn-sm btn-primary" data-mkct="' + gi + '">Tạo cuộc thi từ bộ này</button>' +
              (own.length ? (ownPriv ? '<button type="button" class="btn btn-sm" data-pub="' + gi + '">Mở ' + ownPriv + ' câu cho luyện tập</button>'
                                     : '<button type="button" class="btn btn-sm" data-priv="' + gi + '">Chuyển thành riêng đề thi</button>') +
                (k ? '<button type="button" class="btn btn-sm" data-rename="' + gi + '">Đổi tên bộ</button>' : '') : '') +
            '</div>' +
            '<div class="table-wrap"><table class="tbl">' +
            '<thead><tr><th>Mã</th><th>Tên bài</th><th>Dạng</th><th>Loại</th><th>Độ khó</th><th class="num">Lượt nộp</th><th></th></tr></thead><tbody>' +
            g.map(function (p) {
              return '<tr><td class="mono"><a href="#/bai/' + h(p.id) + '">' + h(p.id) + '</a></td><td>' + R.inline(p.tieu_de) + (nr && nr < g.length ? ' ' + riengChip(p) : '') + '</td>' +
                '<td class="muted">' + h(p.dang) + '</td><td class="muted">' + LOAI[p.loai] + '</td><td>' + khoChip(p.do_kho) + '</td>' +
                '<td class="num mono">' + p.stats.nopCount + '</td>' +
                '<td class="nowrap">' + (p.canEdit ? '<a class="btn btn-sm" href="#/soan/' + h(p.id) + '">Sửa</a> <button type="button" class="btn btn-sm btn-danger-soft del" data-id="' + h(p.id) + '">Xoá</button>' : '<span class="muted">Chỉ xem</span>') + '</td></tr>';
            }).join('') +
            '</tbody></table></div></details>';
        }).join('');
      var G = function (b, attr) { return groups[order[+b.getAttribute(attr)]]; };
      var ids = function (list) { return list.map(function (p) { return p.id; }); };
      $$('[data-mkct]').forEach(function (b) { b.onclick = function () {
        var g = G(b, 'data-mkct'); IMPORTED_QUESTIONS = ids(g); IMPORT_NAME = g[0].bo_de || ''; go('#/cuoc-thi/moi');
      }; });
      $$('[data-pub]').forEach(function (b) { b.onclick = async function () {
        try { var n = await DB.setPrivate(ids(G(b, 'data-pub').filter(function (p) { return p.canEdit && p.rieng; })), false); toast('Đã mở ' + n + ' câu cho luyện tập', 'ok'); viewManage(); }
        catch (e) { toast(e.message, 'err'); }
      }; });
      $$('[data-priv]').forEach(function (b) { b.onclick = async function () {
        try { var n = await DB.setPrivate(ids(G(b, 'data-priv').filter(function (p) { return p.canEdit; })), true); toast('Đã chuyển ' + n + ' câu thành riêng đề thi', 'ok'); viewManage(); }
        catch (e) { toast(e.message, 'err'); }
      }; });
      $$('[data-rename]').forEach(function (b) { b.onclick = function () {
        var g = G(b, 'data-rename'), box = b.closest('.set-actions');
        box.innerHTML = '<input class="input" id="m-newname" maxlength="120" value="' + h(g[0].bo_de) + '" aria-label="Tên bộ đề mới"><button type="button" class="btn btn-sm btn-primary" id="m-rename-ok">Lưu tên</button><button type="button" class="btn btn-sm" id="m-rename-no">Huỷ</button>';
        $('#m-newname').focus();
        $('#m-rename-no').onclick = draw;
        $('#m-rename-ok').onclick = async function () {
          try { await DB.renameSet(ids(g.filter(function (p) { return p.canEdit; })), $('#m-newname').value); toast('Đã đổi tên bộ đề', 'ok'); viewManage(); }
          catch (e) { toast(e.message, 'err'); }
        };
      }; });
      $$('.del').forEach(function (b) {
        b.onclick = async function () {
          var id = b.getAttribute('data-id');
          if (armed !== id) {
            $$('.del').forEach(function (x) { x.textContent = 'Xoá'; x.classList.remove('btn-danger'); });
            armed = id; b.textContent = 'Bấm lần nữa để xoá'; b.classList.add('btn-danger');
            return;
          }
          await DB.deleteProblem(id);
          toast('Đã xoá bài ' + id, 'ok');
          viewManage();
        };
      });
    }
    $('#m-q').addEventListener('input', function (e) { MG.q = e.target.value; draw(); });
    $('#m-scope').onchange = function (e) { MG.scope = e.target.value; draw(); };
    $('#m-kind').onchange = function (e) { MG.kind = e.target.value; draw(); };
    draw();
    $('#btn-export').onclick = async function () {
      var d = await DB.exportData();
      var blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'on10-ngan-hang-bai-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
    $('#imp').onchange = function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = async function () {
        try {
          var d = JSON.parse(rd.result);
          var list = Array.isArray(d) ? d : d.problems;
          if (!Array.isArray(list) || !list.length) throw new Error('File không có danh sách bài.');
          var ids = await DB.addProblems(list);
          toast('Đã nhập ' + ids.length + ' bài (' + ids[0] + ' – ' + ids[ids.length - 1] + ')', 'ok');
          viewManage();
        } catch (err) { toast('Không nhập được: ' + err.message, 'err'); }
      };
      rd.readAsText(f, 'utf-8');
    };
  }

  // ======================================================================
  // Soạn một bài – có xem trước trực tiếp
  // ======================================================================
  // ---------- Bảng cách gõ công thức (trang soạn bài) ----------
  // easyMath xử lý chữ giáo viên gõ trong viewEditor và viewBulk. Ví dụ, can(x) được đổi thành căn bậc hai.
  // scan đọc một biểu thức từ vị trí cho trước. convert quét cả đoạn và giữ nguyên LaTeX cùng ảnh đã nhúng.
  const templates=new Map();
  const easyMath=(()=>{
    const funcs={psnho:'psnho',honso:'honso',ngoac:'ngoac',tap:'tap',kyhieugoc:'kyhieugoc',sdcung:'sdcung',doan:'doan',gach:'gach',tgv:'tgvuong',tgvuong:'tgvuong',tron:'tron',giao:'giao',dophut:'dophut',so:'so',max:'max',min:'min',hoac:'hoac',biendoi:'biendoi',bang:'bang',cachnho:'cachnho',cachvua:'cachvua',cachlon:'cachlon',donvi:'donvi',dam:'dam',
      can:'sqrt','căn':'sqrt',sqrt:'sqrt','√':'sqrt',can3:'root','căn3':'root',cbrt:'root','∛':'root',
      ps:'frac',frac:'frac',goc:'widehat','góc':'widehat',vecto:'overrightarrow',vt:'overrightarrow',vec:'overrightarrow',
      cung:'arc',abs:'abs',gt:'abs',he:'system','hệ':'system',tg:'triangle',sin:'sin',cos:'cos',tan:'tan',cot:'cot',log:'log'
    };
    const symbols={vg:'perp','_|_':'perp','~':'backsim',thuoc:'in',khongthuoc:'notin',tapcon:'subset',chiahet:'vdots',vuonggoc:'perp',songsong:'parallel','<=>':'Leftrightarrow','⇔':'Leftrightarrow','=>':'Rightarrow','⇒':'Rightarrow','<=':'le','≤':'le','>=':'ge','≥':'ge','!=':'ne','≠':'ne','+-':'pm','±':'pm','//':'parallel','∥':'parallel','⊥':'perp','≈':'approx','×':'times','*':'cdot','·':'cdot','÷':'div','π':'pi',pi:'pi','Δ':'Delta',delta:'Delta',alpha:'alpha',beta:'beta',gamma:'gamma','∞':'infty','∈':'in'};
    const token=/_\|_|vg(?=\s|[A-Z]|$)|khongthuoc|kyhieugoc|tgvuong|tgv|biendoi|cachnho|cachvua|cachlon|chiahet|sdcung|dophut|tapcon|psnho|honso|ngoac|donvi|thuoc|doan|gach|tron|giao|hoac|bang|tap|max|min|dam|so|[:~%]|vuonggoc|songsong|can3?|căn3?|sqrt|cbrt|frac|ps|góc|goc|vecto|vec|vt|cung|abs|gt|he|hệ|tg|sin|cos|tan|cot|log|[√∛]|alpha|beta|gamma|delta|pi|[πΔ∞]|\d+(?:[.,]\d+)?|[A-Z]{1,4}|[a-z]|<=>|=>|<=|>=|!=|\+-|\/\/|[∈∥⊥≤≥≠⇔⇒±≈×÷·=+\-−*<>/^_();°²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉]/gy;
    const word=/[\p{L}\p{M}]/u;
    function scan(s,start,forced){
      const special=/^(?:[a-z]+\(\)|<=>|=>)/.exec(s.slice(start));
      if(special&&templates.has(special[0])&&(!forced||special[0].length===s.length))
        return {tex:templates.get(special[0]),stop:start+special[0].length};
      let tokens=[],end=start,depth=0,cut=0,stop=start,signal=false;
      // Bound work while the teacher is still typing an unfinished expression.
      while(tokens.length<256&&end<s.length){
        let i=end;
        while(s[i]===' '||s[i]==='\t')i++;
        token.lastIndex=i;const m=token.exec(s);if(!m)break;
        const v=m[0],next=s[token.lastIndex]||'',prev=tokens[tokens.length-1];
        if(v==='r'&&s.startsWith('rong()',i)){tokens.push({v:'rong',kind:'atom'});end=i+6;if(!depth){cut=tokens.length;stop=end;}continue;}
        const shortAngle=v==='g'&&/^\([A-Z]{1,3}\)/.test(s.slice(token.lastIndex));
        const fn=shortAngle||Object.hasOwn(funcs,v);
        if(s.startsWith('**',i)||v===':'&&(i>end||!next||/\s/.test(next)))break;
        if(!forced&&prev&&/^\d/.test(prev.v)&&/^(?:cm|mm|km|dm|kg|ml|m|g|l|ha)(?![\p{L}\d])/u.test(s.slice(i)))break;
        if(fn&&next!=='('&&!['√','∛'].includes(v))break;
        if(!depth&&word.test(v[0])&&word.test(next)&&!forced&&!/^[a-z]{1,2}(?:[^a-zA-Z\u00C0-\u1EFF]|$)/.test(s.slice(token.lastIndex)))break;
        const kind=(['thuoc','khongthuoc','tapcon','chiahet','vg','_|_'].includes(v)||v==='vuonggoc'||v==='songsong')?'op':fn?'fn':v==='('?'open':v===')'?'close':/^[²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉°%]$/.test(v)?'post':/^[\dA-Za-zπΔ∞]/.test(v)?'atom':'op';
        if(!prev&&(kind==='op'&&!['-','−','+'].includes(v)||kind==='close'||kind==='post'))break;
        if(kind==='close'&&!depth)break;
        if(v===';'&&!depth)break;
        if(prev&&i>end&&['atom','post','close'].includes(prev.kind)&&['atom','fn','open'].includes(kind)&&!forced)break;
        if(kind==='open'&&++depth>24)break;
        if(kind==='close')depth--;
        tokens.push({v:shortAngle?'kyhieugoc':v,kind});end=token.lastIndex;
        if(!depth&&['atom','post','close'].includes(kind)){cut=tokens.length;stop=end;}
      }
      if(!cut||forced&&stop!==s.length)return null;
      tokens.length=cut;
      if(!forced){
        const raw=s.slice(start,stop);
        if(raw==='rong()')return {tex:'\\varnothing',stop};
        signal=tokens.some(t=>t.kind==='fn'||t.kind==='post'||/[=^_<>∥⊥πΔ≠≤≥≈±∈÷×]/.test(t.v))||
          /[+\-*/]/.test(raw)&&/[a-zA-Z()]/.test(raw)||/^\d+\/\d+$/.test(raw);
        if(/(?:vg|vuonggoc|songsong|thuoc|tapcon|chiahet)/.test(raw)||/\d\s*[/+*]\s*[\d(]/.test(raw))signal=true;
        if(/^\d{1,2}[A-Z]\s*-\s*\d{1,2}[A-Z]$/.test(raw))return null;
        if(/^(?:pi|\d+,\d+|[A-Za-z]:[A-Za-z])$/.test(raw))signal=true;
        if(!signal||(/[\p{L}\p{M}\d]/u.test(s[stop]||'')&&!/^(?:cm|mm|km|dm|kg|ml|m|g|l|ha)(?![\p{L}\d])/u.test(s.slice(stop)))||/^\d+\/\d+\/\d+$/.test(raw))return null;
      }
      let j=0;
      const peek=()=>tokens[j]?.v;
      function atom(){
        const t=tokens[j++];if(!t)throw Error();
        const v=t.v;
        if(v==='-'||v==='−'||v==='+')return (v==='+'?'+':'-')+atom();
        if(v==='('){const a=expr();if(tokens[j++]?.v!==')')throw Error();return '('+a+')';}
        if(t.kind==='fn'){
          const f=funcs[v],args=[];
          if(peek()==='('){
            j++;args.push(expr());while(peek()===';'){j++;args.push(expr());}
            if(tokens[j++]?.v!==')')throw Error();
          }else args.push(atom());
          const [a,b,c]=args;
          if(f==='tap')return '\\{'+args.join(';\\,')+'\\}';
          if(f==='honso'&&args.length===3)return a+'\\frac{'+b+'}{'+c+'}';
          if(f==='hoac'&&args.length>=2)return '\\left[\\begin{array}{l}'+args.join('\\\\')+'\\end{array}\\right.';
          if(f==='biendoi'&&args.length>=2)return '\\begin{aligned}'+args.map(x=>x.replace('=','&=')).join('\\\\')+'\\end{aligned}';
          if(f==='bang'&&args.length>=4&&args.length%2===0&&args.length<=32){
            const n=args.length/2;
            return '\\begin{array}{'+Array(n).fill('c').join('|')+'}'+args.slice(0,n).join('&')+'\\\\\\hline '+args.slice(n).join('&')+'\\end{array}';
          }
          if(args.length===2){
            if(f==='psnho')return '\\frac{'+a+'}{'+b+'}';
            if(f==='tron')return '('+a+';\\,'+b+')';
            if(f==='giao')return a+'\\cap '+b;
            if(f==='dophut')return a+'^\\circ '+b+"'";
            if(f==='tgvuong')return '\\triangle '+a+'\\;(\\widehat{'+b+'}=90^\\circ)';
            if(f.startsWith('cach'))return a+({cachnho:'\\,',cachvua:'\\;',cachlon:'\\quad '})[f]+b;
          }
          if(args.length===1){
            if(f==='doan')return a;
            if(f==='ngoac')return '\\left('+a+'\\right)';
            if(f==='sdcung')return '\\text{sđ}\\,\\overset{\\frown}{'+a+'}';
            if(f==='donvi')return '\\,\\mathrm{'+a+'}';
            if(['max','min'].includes(f))return '\\'+f+' '+a;
            const cmd={kyhieugoc:'angle',gach:'overline',so:'mathbb',dam:'mathbf'}[f];
            if(cmd)return '\\'+cmd+'{'+a+'}';
          }
          if(f==='frac'&&args.length===2)return '\\dfrac{'+a+'}{'+args[1]+'}';
          if(f==='system'&&args.length>1)return '\\begin{cases}'+args.join('\\\\')+'\\end{cases}';
          if(f==='sqrt'&&args.length===2)return '\\sqrt['+a+']{'+args[1]+'}';
          if(args.length!==1||f==='frac'||f==='system')throw Error();
          if(f==='root')return '\\sqrt[3]{'+a+'}';
          if(f==='abs')return '\\left|'+a+'\\right|';
          if(f==='arc')return '\\overset{\\frown}{'+a+'}';
          if(['sin','cos','tan','cot','log'].includes(f))return '\\'+f+'('+a+')';
          return '\\'+f+'{'+a+'}';
        }
        if(t.kind!=='atom')throw Error();
        if(v==='rong')return '\\varnothing';
        return Object.hasOwn(symbols,v)?'\\'+symbols[v]+' ':v.replace(',','{,}');
      }
      function unwrap(a){
        if(a[0]!=='('||!a.endsWith(')'))return a;
        let d=0;for(let k=0;k<a.length-1;k++){if(a[k]==='(')d++;if(a[k]===')'&&--d===0)return a;}
        return a.slice(1,-1);
      }
      function power(){
        let a=atom();
        while(j<cut){
          const v=peek();
          if(v==='^'||v==='_'){j++;a+=v+'{'+unwrap(atom())+'}';}
          else if(v==='%'){j++;a+='\\%';}
          else if(v==='°'){j++;a+='^{\\circ}';}
          else if(tokens[j].kind==='post'){
            const sub=/[₀-₉]/.test(v),digits=sub?'₀₁₂₃₄₅₆₇₈₉':'⁰¹²³⁴⁵⁶⁷⁸⁹';
            let n='';while(j<cut&&digits.includes(peek()))n+=digits.indexOf(tokens[j++].v);
            a+=(sub?'_':'^')+'{'+n+'}';
          }else break;
        }
        return a;
      }
      function expr(){
        let out='';
        while(j<cut&&peek()!==')'&&peek()!==';'){
          const v=peek();
          if(tokens[j].kind==='op'&&!['/','^','_'].includes(v)){
            j++;out+=Object.hasOwn(symbols,v)?'\\'+symbols[v]+' ':v==='−'?'-':v;continue;
          }
          let a=power();
          while(peek()==='/'){j++;a='\\dfrac{'+unwrap(a)+'}{'+unwrap(power())+'}';}
          out+=a;
        }
        if(!out)throw Error();return out;
      }
      try{
        const tex=expr().trim();
        if(j!==cut||!tex)return null;
        if(window.katex)katex.renderToString(tex,{throwOnError:true,trust:false,maxExpand:1000,strict:'ignore'});
        return {tex,stop};
      }catch{return null;}
    }
    function convert(value){
      if(!value)return value;
      const protectedPart=/\b\d{1,2}[A-Z]\d*\s*[-–]\s*\d{1,2}[A-Z]\d*\b|\b(?:km|cm|mm|dm|m|g|kg|l|ml)\/(?:h|s|phút|giây|m|l|kg)(?!\p{L})|!\[\d*\]\(data:[^)]+\)|https?:\/\/\S+|\\\$|\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\\[[\s\S]*?\\\]|\\\([^\n]*?\\\)|\[\[[^\]\n]+\]\]|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\\[a-zA-Z]+(?:\{[^{}\n]*\})*/gu;
      function plain(s){
        let out='',i=0;
        while(i<s.length){
          if(!/[\dA-Za-zΔπ√∛(−\-<=]/.test(s[i])||i&&/[\p{L}\p{M}\d\\]/u.test(s[i-1])){out+=s[i++];continue;}
          const hit=scan(s,i,false);
          if(hit){
            const wrap=/^\\(?:begin\{(?:aligned|cases)\}|left\[\\begin)/.test(hit.tex)&&!s.slice(s.lastIndexOf('\n',i-1)+1,i).trim()&&/^[ \t]*(?:\n|$)/.test(s.slice(hit.stop))?'$$':'$';
            out+=wrap+hit.tex+wrap;i=hit.stop;
          }
          else out+=s[i++];
        }
        return out;
      }
      let out='',last=0;
      for(const match of value.matchAll(protectedPart)){
        out+=plain(value.slice(last,match.index));
        const part=match[0];
        if(part.startsWith('[[')){
          const hit=scan(part.slice(2,-2).trim(),0,true);
          out+=hit?'$'+hit.tex+'$':part;
        }else out+=part;
        last=match.index+part.length;
      }
      return out+plain(value.slice(last));
    }
    return {convert,scan};
  })();

  // CHEAT là dữ liệu cho bảng tra. cheatHtml dựng các nhóm, cheatInsert chèn mẫu vào ô đang soạn,
  // quickMathKey xử lý phím tắt. Cú pháp có tham số được phân tích trong easyMath.scan.
  // [Tên mẫu, mã TeX, nhiều dòng, cách gõ nhanh]
  var CHEAT = [
    ["Cơ bản", [
      ["Lũy thừa", "x^2", false, "x^2"],
      ["Lũy thừa nhiều chữ số", "x^{10}", false, "x^10"],
      ["Chỉ số dưới", "x_1", false, "x_1"],
      ["Chỉ số dưới nhiều chữ số", "x_{12}", false, "x_12"],
      ["Căn bậc hai", "\\sqrt{3}", false, "can(3)"],
      ["Căn của biểu thức", "\\sqrt{x^2 + 1}", false, "can(x^2+1)"],
      ["Căn bậc ba", "\\sqrt[3]{8}", false, "can3(8)"],
      ["Phân số", "\\dfrac{a}{b}", false, "a/b"],
      ["Hỗn số", "2\\frac{1}{3}", false, "honso(2;1;3)"],
      ["Nhân (dấu chấm)", "a \\cdot b", false, "a*b"],
      ["Nhân (dấu x)", "a \\times b", false, "a×b"],
      ["Chia", "a : b", false, "a:b"],
      ["Cộng trừ", "x = \\pm 2", false, "x=+-2"],
      ["Giá trị tuyệt đối", "|x - 1|", false, "abs(x-1)"],
      ["Ngoặc tự giãn theo nội dung", "\\left( \\dfrac{a}{b} \\right)^2", false, "ngoac(a/b)^2"],
      ["Ngoặc nhọn", "\\{ 1;\\, 2 \\}", false, "tap(1;2)"],
      ["Số thập phân (dấu phẩy)", "6{,}5", false, "6,5"],
      ["Phần trăm", "50\\%", false, "50%"],
      ["Xấp xỉ", "\\sqrt{2} \\approx 1{,}41", false, "can(2)≈1,41"],
      ["Vô cực", "\\infty", false, "vocuc()"],
    ]],
    ["So sánh & suy luận", [
      ["Lớn hơn hoặc bằng", "x \\ge 0", false, "x>=0"],
      ["Nhỏ hơn hoặc bằng", "x \\le 5", false, "x<=5"],
      ["Khác", "x \\ne 1", false, "x!=1"],
      ["Suy ra", "\\Rightarrow", false, "=>"],
      ["Tương đương", "\\Leftrightarrow", false, "<=>"],
      ["Khi và chỉ khi", "\\iff", false, "khivachi()"],
      ["Vì, nên", "\\because \\quad \\therefore", false, "vinen()"],
      ["Chữ trong công thức", "x = 1 \\text{ hoặc } x = 2", false, "x=1 hoặc x=2"],
      ["Mọi, tồn tại", "\\forall x,\\ \\exists y", false, "moitontai()"],
    ]],
    ["Hình học", [
      ["Góc", "\\widehat{ABC}", false, "goc(ABC)"],
      ["Góc một chữ", "\\widehat{A}", false, "goc(A)"],
      ["Góc (kí hiệu ∠)", "\\angle ABC", false, "g(ABC)"],
      ["Cung AB", "\\overset{\\frown}{AB}", false, "cung(AB)"],
      ["Cung AmB (có điểm giữa)", "\\overset{\\frown}{AmB}", false, "cung(AmB)"],
      ["Số đo cung", "\\text{sđ}\\,\\overset{\\frown}{AB} = 60^\\circ", false, "sdcung(AB)=60°"],
      ["Dây cung, đoạn thẳng AB", "AB", false, "doan(AB)"],
      ["Đoạn thẳng (gạch trên)", "\\overline{AB}", false, "gach(AB)"],
      ["Vectơ", "\\overrightarrow{AB}", false, "vt(AB)"],
      ["Tam giác", "\\triangle ABC", false, "tg(ABC)"],
      ["Tam giác vuông tại A", "\\triangle ABC \\ (\\widehat{A} = 90^\\circ)", false, "tgv(ABC;A)"],
      ["Đồng dạng", "\\triangle ABC \\backsim \\triangle DEF", false, "tg(ABC)~tg(DEF)"],
      ["Bằng nhau", "\\triangle ABC = \\triangle DEF", false, "tg(ABC)=tg(DEF)"],
      ["Song song", "AB \\parallel CD", false, "AB // CD"],
      ["Vuông góc", "AB \\perp CD", false, "AB vg CD"],
      ["Đường tròn tâm O bán kính R", "(O;\\, R)", false, "tron(O;R)"],
      ["Điểm thuộc đường tròn", "M \\in (O)", false, "M thuoc (O)"],
      ["Giao điểm", "AB \\cap CD = \\{ I \\}", false, "giao(AB;CD)=tap(I)"],
      ["Độ", "70^\\circ", false, "70°"],
      ["Độ và phút", "30^\\circ 15'", false, "dophut(30;15)"],
      ["Số pi", "\\pi", false, "pi"],
      ["Diện tích hình tròn", "S=\\pi \\cdot R^{2}", false, "S=pi*R^2"],
      ["Chu vi hình tròn", "C=2\\cdot \\pi \\cdot R", false, "C=2*pi*R"],
      ["Độ dài cung n°", "l=\\dfrac{\\pi \\cdot R\\cdot n}{180}", false, "l=(pi*R*n)/180"],
      ["Diện tích hình quạt", "S=\\dfrac{\\pi \\cdot R^{2}\\cdot n}{360}", false, "S=(pi*R^2*n)/360"],
      ["Thể tích hình cầu", "V=\\dfrac{4}{3}\\cdot \\pi \\cdot R^{3}", false, "V=4/3*pi*R^3"],
      ["Chữ Hy Lạp", "\\alpha,\\ \\beta,\\ \\gamma,\\ \\varphi", false, "hylap()"],
      ["Tỉ số lượng giác", "\\sin \\alpha,\\ \\cos \\alpha,\\ \\tan \\alpha,\\ \\cot \\alpha", false, "luonggiac()"],
      ["Hệ thức lượng giác", "\\sin(\\alpha )^{2}+\\cos(\\alpha )^{2}=1", false, "sin(alpha)^2+cos(alpha)^2=1"],
      ["Định lí Pythagore", "BC^2 = AB^2 + AC^2", false, "BC^2=AB^2+AC^2"],
    ]],
    ["Đại số & hàm số", [
      ["Biệt thức Delta", "\\Delta = b^2 - 4ac", false, "delta=b^2-4ac"],
      ["Delta phẩy", "\\Delta' = b'^2 - ac", false, "deltaphay()"],
      ["Công thức nghiệm", "x_{1,2} = \\dfrac{-b \\pm \\sqrt{\\Delta}}{2a}", false, "nghiem()"],
      ["Tổng hai nghiệm (Vi-ét)", "x_1 + x_2 = -\\dfrac{b}{a}", false, "x_1+x_2=-b/a"],
      ["Tích hai nghiệm (Vi-ét)", "x_{1}\\cdot x_{2}=\\dfrac{c}{a}", false, "x_1*x_2=c/a"],
      ["Hàm số bậc hai", "y = ax^2 \\ (a \\ne 0)", false, "y=ax^2 (a!=0)"],
      ["Hàm số", "f(x) = 2x + 1", false, "f(x)=2x+1"],
      ["Điều kiện xác định", "x \\ge 0;\\ x \\ne 1", false, "x>=0; x!=1"],
      ["Tập nghiệm", "S = \\{ 1;\\, 2 \\}", false, "S=tap(1;2)"],
      ["Tập rỗng", "S = \\varnothing", false, "S=rong()"],
      ["Tập số", "\\mathbb{N},\\ \\mathbb{Z},\\ \\mathbb{Q},\\ \\mathbb{R}", false, "tapso()"],
      ["Thuộc, không thuộc", "x \\in \\mathbb{R},\\ x \\notin \\mathbb{Z}", false, "x thuoc so(R), x khongthuoc so(Z)"],
      ["Tập con", "A \\subset B", false, "A tapcon B"],
      ["Chia hết", "a \\,\\vdots\\, 3", false, "a chiahet 3"],
      ["Hằng đẳng thức – bình phương một tổng", "(a + b)^2 = a^2 + 2ab + b^2", false, "(a+b)^2=a^2+2ab+b^2"],
      ["GTLN, GTNN", "\\max A = 5,\\ \\min A = -1", false, "max(A)=5, min(A)=-1"],
    ]],
    ["Nhiều dòng", [
      ["Hệ phương trình", "\\begin{cases} x + y = 3 \\\\ x - y = 1 \\end{cases}", true, "he(x+y=3;x-y=1)"],
      ["Hoặc (ngoặc vuông)", "\\left[ \\begin{array}{l} x = 1 \\\\ x = 2 \\end{array} \\right.", true, "hoac(x=1;x=2)"],
      ["Biến đổi thẳng hàng dấu =", "\\begin{aligned} A &= (x + 1)^2 - x^2 \\\\ &= 2x + 1 \\end{aligned}", true, "biendoi(A=(x+1)^2-x^2;=2x+1)"],
      ["Phân số lồng nhau", "\\dfrac{1}{1 + \\dfrac{1}{x}}", true, "1/(1+1/x)"],
      ["Bảng giá trị", "\\begin{array}{c|c|c|c} x & -1 & 0 & 1 \\\\ \\hline y & 1 & 0 & 1 \\end{array}", true, "bang(x;-1;0;1;y;1;0;1)"],
    ]],
    ["Khoảng trắng & chữ", [
      ["Cách nhỏ", "a\\,b", false, "cachnho(a;b)"],
      ["Cách vừa", "a\\;b", false, "cachvua(a;b)"],
      ["Cách lớn", "a \\quad b", false, "cachlon(a;b)"],
      ["Đơn vị", "5\\ \\text{cm}^2", false, "5donvi(cm)^2"],
      ["Chữ đậm trong công thức", "\\mathbf{A}", false, "dam(A)"],
      ["Dấu đô la", "\\text{\\textdollar}", false, "dola()"],
    ]],
    ["Hằng đẳng thức", [
      ["Bình phương một hiệu", "(a-b)^2=a^2-2ab+b^2", false, "(a-b)^2=a^2-2ab+b^2"],
      ["Hiệu hai bình phương", "a^2-b^2=(a+b)(a-b)", false, "a^2-b^2=(a+b)(a-b)"],
      ["Lập phương một tổng", "(a+b)^3=a^3+3a^2b+3ab^2+b^3", false, "lptong()"],
      ["Lập phương một hiệu", "(a-b)^3=a^3-3a^2b+3ab^2-b^3", false, "lphieu()"],
      ["Tổng hai lập phương", "a^3+b^3=(a+b)(a^2-ab+b^2)", false, "tonglap()"],
      ["Hiệu hai lập phương", "a^3-b^3=(a-b)(a^2+ab+b^2)", false, "hieulap()"],
    ]],
    ["Căn & phân thức", [
      ["Căn của bình phương", "\\sqrt{x^2}=\\lvert x\\rvert", false, "canbp()"],
      ["Bình phương căn, x không âm", "(\\sqrt{x})^2=x\\quad(x\\ge0)", false, "bpcan()"],
      ["Căn của tích, a và b không âm", "\\sqrt{ab}=\\sqrt{a}\\sqrt{b}", false, "cantich()"],
      ["Căn của thương, a ≥ 0 và b > 0", "\\sqrt{\\dfrac{a}{b}}=\\dfrac{\\sqrt a}{\\sqrt b}", false, "canthuong()"],
      ["Đưa thừa số ra ngoài căn, b ≥ 0", "\\sqrt{a^2b}=\\lvert a\\rvert\\sqrt b", false, "rutcan()"],
      ["Trục căn ở mẫu, a > 0", "\\dfrac{1}{\\sqrt a}=\\dfrac{\\sqrt a}{a}", false, "truccan()"],
      ["Phân thức có căn", "\\dfrac{\\sqrt{x}+1}{\\sqrt{x}-1}", false, "(can(x)+1)/(can(x)-1)"],
      ["Phân số với tử và mẫu là đa thức", "\\dfrac{x^2-1}{x+2}", false, "(x^2-1)/(x+2)"],
    ]],
    ["Phương trình & đồ thị", [
      ["Phương trình bậc nhất", "ax+b=0\\quad(a\\ne0)", false, "ptnhat()"],
      ["Phương trình tích", "(x-2)(x+3)=0", false, "(x-2)(x+3)=0"],
      ["Phương trình bậc hai", "ax^2+bx+c=0\\quad(a\\ne0)", false, "pthai()"],
      ["Nghiệm kép khi Delta bằng 0", "x_1=x_2=-\\dfrac b{2a}", false, "nghiemkep()"],
      ["Hai nghiệm phân biệt khi Delta dương", "x_1=\\dfrac{-b+\\sqrt\\Delta}{2a},\\quad x_2=\\dfrac{-b-\\sqrt\\Delta}{2a}", false, "hainghiem()"],
      ["Bất phương trình bậc nhất", "2x-3\\ge5", false, "2x-3>=5"],
      ["Hệ phương trình có phân số", "\\begin{cases}\\dfrac{x}{2}+y=4\\\\x-y=2\\end{cases}", true, "he(x/2+y=4;x-y=2)"],
      ["Đường thẳng bậc nhất", "y=ax+b\\quad(a\\ne0)", false, "duongthang()"],
      ["Tọa độ điểm", "M(x_0;\\,y_0)", false, "toado()"],
      ["Phương trình hoành độ giao điểm", "ax^2=mx+n", false, "giaodiem()"],
    ]],
    ["Lượng giác", [
      ["Sin của góc B, tam giác ABC vuông tại A", "\\sin B=\\dfrac{AC}{BC}", false, "sinb()"],
      ["Cos của góc B, tam giác ABC vuông tại A", "\\cos B=\\dfrac{AB}{BC}", false, "cosb()"],
      ["Tan của góc B, tam giác ABC vuông tại A", "\\tan B=\\dfrac{AC}{AB}", false, "tanb()"],
      ["Cot của góc B, tam giác ABC vuông tại A", "\\cot B=\\dfrac{AB}{AC}", false, "cotb()"],
      ["Tan theo sin và cos, góc nhọn", "\\tan\\alpha=\\dfrac{\\sin\\alpha}{\\cos\\alpha}", false, "tanqua()"],
      ["Tích tan và cot, góc nhọn", "\\tan\\alpha\\cdot\\cot\\alpha=1", false, "tancot()"],
      ["Sin và cos hai góc phụ nhau", "\\sin(90^\\circ-\\alpha)=\\cos\\alpha", false, "sinphu()"],
      ["Tan và cot hai góc nhọn phụ nhau", "\\tan(90^\\circ-\\alpha)=\\cot\\alpha", false, "tanphu()"],
      ["Sin và cos góc 45 độ", "\\sin45^\\circ=\\cos45^\\circ=\\dfrac{\\sqrt2}{2}", false, "gocbonlam()"],
      ["Sin 30 độ và cos 60 độ", "\\sin30^\\circ=\\cos60^\\circ=\\dfrac12", false, "gocdacbiet()"],
    ]],
    ["Diện tích & thể tích", [
      ["Diện tích tam giác", "S=\\dfrac{ah}{2}", false, "stg()"],
      ["Diện tích hình thang", "S=\\dfrac{(a+b)h}{2}", false, "sthang()"],
      ["Diện tích hình thoi", "S=\\dfrac{d_1d_2}{2}", false, "sthoi()"],
      ["Diện tích xung quanh hình trụ", "S_{\\mathrm{xq}}=2\\pi Rh", false, "sxqtru()"],
      ["Thể tích hình trụ", "V=\\pi R^2h", false, "vtru()"],
      ["Diện tích xung quanh hình nón", "S_{\\mathrm{xq}}=\\pi Rl", false, "sxqnon()"],
      ["Thể tích hình nón", "V=\\dfrac13\\pi R^2h", false, "vnon()"],
      ["Diện tích mặt cầu", "S=4\\pi R^2", false, "scau()"],
      ["Diện tích vành khuyên, R > r", "S=\\pi(R^2-r^2)", false, "svanh()"],
      ["Thể tích hình chóp", "V=\\dfrac13 S_{\\text{đáy}}h", false, "vchop()"],
    ]],
    ["Xác suất & thống kê", [
      ["Không gian mẫu khi gieo xúc xắc", "\\Omega=\\{1;2;3;4;5;6\\}", false, "khonggian()"],
      ["Biến cố ra số chẵn", "A=\\{2;\\,4;\\,6\\}", false, "A=tap(2;4;6)"],
      ["Xác suất khi các kết quả đồng khả năng", "P(A)=\\dfrac{n(A)}{n(\\Omega)}", false, "xacsuat()"],
      ["Giới hạn xác suất", "0\\le P(A)\\le1", false, "chanxs()"],
      ["Xác suất biến cố đối", "P(\\overline A)=1-P(A)", false, "xsdoi()"],
      ["Xác suất thực nghiệm, k lần xảy ra trong n lần thử", "P_{\\mathrm{TN}}(A)=\\dfrac{k}{n}", false, "xstn()"],
      ["Tần số tương đối theo phần trăm", "f_i=\\dfrac{n_i}{N}\\cdot100\\%", false, "tanso()"],
      ["Cỡ mẫu từ bảng tần số", "N=n_1+n_2+\\cdots+n_k", false, "comau()"],
      ["Số trung bình cộng", "\\overline{x}=\\dfrac{x_1+x_2+\\cdots+x_n}{n}", false, "trungbinh()"],
      ["Trung bình cộng theo tần số", "\\overline{x}=\\dfrac{n_1x_1+\\cdots+n_kx_k}{N}", false, "tbtanso()"],
    ]],
    ["Tập hợp & đơn vị", [
      ["Hợp hai tập hợp", "A\\cup B", false, "hop()"],
      ["Giao hai tập hợp", "A\\cap B", false, "giao(A;B)"],
      ["Hiệu hai tập hợp", "A\\setminus B", false, "hieutap()"],
      ["Tập số vô tỉ", "\\mathbb R\\setminus\\mathbb Q", false, "voti()"],
      ["Tập số tự nhiên khác 0", "\\mathbb N^{*}", false, "tapsao()"],
      ["Tập hợp theo điều kiện", "\\{x\\in\\mathbb R\\mid x\\ge0\\}", false, "tapdk()"],
      ["Đơn vị thể tích", "12\\ \\text{cm}^3", false, "12donvi(cm)^3"],
      ["Vận tốc theo km/h", "v=60\\,\\mathrm{km/h}", false, "vantoc()"],
      ["Đổi lít sang đề-xi-mét khối", "1\\,\\mathrm{L}=1\\,\\mathrm{dm}^3", false, "doilit()"],
      ["Đổi mét vuông sang xăng-ti-mét vuông", "1\\,\\mathrm{m}^2=10\\,000\\,\\mathrm{cm}^2", false, "doidientich()"],
    ]],
  ];
  CHEAT.flatMap(group=>group[1]).forEach(row=>{
    if(/^(?:[a-z]+\(\)|=>|<=>)$/.test(row[3]))templates.set(row[3],row[1]);
  });
  function cheatHtml() {
    return '<details class="card cheat" open><summary>Cách gõ công thức</summary>' +
      '<p class="muted small cheat-tip">Gõ trực tiếp <code>can(x+1)</code>, <code>(a+b)/c</code>, <code>x^2</code> hoặc <code>he(x+y=5;x-y=1)</code>. Bôi đen biểu thức rồi nhấn <b>Alt+M</b> để đổi ngay. Bấm mẫu bên dưới để chèn.</p>' +
      '<input class="input cheat-q" id="cheat-q" type="search" placeholder="Tìm: cung, góc, vectơ, căn, hệ…" aria-label="Tìm cách gõ công thức">' +
      '<div class="cheat-tabs" role="group" aria-label="Nhóm"><button type="button" class="on" data-g="">Tất cả</button>' +
        CHEAT.map(function (g) { return '<button type="button" data-g="' + h(g[0]) + '">' + h(g[0]) + '</button>'; }).join('') + '</div>' +
      '<div class="cheat-list">' + CHEAT.map(function (g) {
        return '<section class="cheat-g" data-g="' + h(g[0]) + '"><h4>' + h(g[0]) + (g[0] === 'Nhiều dòng' ? ' <span>ngăn các dòng bằng dấu ;</span>' : '') + '</h4>' +
          g[1].map(function (r) {
            return '<div class="cheat-r" role="button" tabindex="0" data-short="' + h(r[3]) + '" data-code="' + h(r[1]) + '"' + (r[2] ? ' data-disp="1"' : '') + ' data-k="' + h(r[0] + ' ' + r[1] + ' ' + r[3]+(r[3]==='AB vg CD'?' vuonggoc _|_ ⊥':r[3]==='g(ABC)'?' kyhieugoc':'')) + '">' +
              '<span class="cheat-out">' + R.inline((r[2] ? '$$' : '$') + r[1] + (r[2] ? '$$' : '$')) + '</span>' +
              '<span class="cheat-m"><span class="cheat-name">' + h(r[0]) + '</span><code class="cheat-code">' + h(r[3]) + '</code></span>' +
              '<span class="cheat-add" aria-hidden="true">+</span></div>';
          }).join('') + '</section>';
      }).join('') + '<p class="muted cheat-none" id="cheat-none" hidden>Không tìm thấy – thử từ khác, ví dụ “cung”, “góc”, “căn”.</p></div>' +
      '<p class="muted small">Gõ theo mẫu, không cần thêm dấu $. Với mẫu có dấu ngoặc rỗng như <code>nghiem()</code>, bấm để chèn cả công thức. Vẫn có thể dùng LaTeX trong <code>$...$</code>.</p>' +
    '</details>';
  }
  function cheatInsert(ta, code, disp, simple) {
    var s = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    const prior=s.slice(0,a).replace(/\\\$/g,'');
    var inMath=(prior.match(/\$\$|(?<!\$)\$(?!\$)/g)||[]).length%2===1||
      prior.lastIndexOf('\\(')>prior.lastIndexOf('\\)')||prior.lastIndexOf('\\[')>prior.lastIndexOf('\\]');
    var ins = inMath ? code : disp ? (a && s[a - 1] !== '\n' ? '\n' : '') + '$$' + code + '$$\n' : '$' + code + '$';
    if(simple&&!inMath){
      const nl=disp&&ta.tagName==='TEXTAREA';
      ins=(a&&s[a-1]!=='\n'&&nl?'\n':a&&/[\p{L}\d]/u.test(s[a-1])?' ':'')+simple+
        (nl&&s[b]!=='\n'?'\n':b<s.length&&/[\p{L}\d]/u.test(s[b])?' ':'');
    }
    ta.focus();
    ta.setRangeText(ins, a, b, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function quickMathKey(event){
    const ta=event.target;
    if(!event.altKey||event.ctrlKey||event.metaKey||event.isComposing||event.code!=='KeyM'||!ta.matches('#e-title,#e-de,#e-goiy,#e-lg,.opt-in,.tf-edit,#b-text'))return;
    event.preventDefault();
    const s=ta.value.slice(ta.selectionStart,ta.selectionEnd).trim();
    if(!s){toast('Bôi đen công thức cần đổi trước khi nhấn Alt+M.');return;}
    // A complete example may contain words or punctuation separating several expressions.
    let hit=easyMath.scan(s,0,true);
    if(!hit){
      const sample=CHEAT.flatMap(group=>group[1]).find(row=>row[3]===s);
      if(sample)hit={tex:sample[1]};
    }
    if(!hit){toast('Kiểm tra dấu ngoặc hoặc thử chọn riêng biểu thức.');return;}
    const raw=ta.value.slice(ta.selectionStart,ta.selectionEnd);
    ta.setSelectionRange(ta.selectionStart+raw.length-raw.trimStart().length,ta.selectionEnd-(raw.length-raw.trimEnd().length));
    cheatInsert(ta,hit.tex,false);
  }
  function bindCheat() {
    var NAMES = { 'e-de': 'Đề bài', 'e-goiy': 'Gợi ý', 'e-lg': 'Lời giải' }, last = $('#e-de'), grp = '';
    Object.keys(NAMES).forEach(function (id) { var t = $('#' + id); if (t) t.addEventListener('focus', function () { last = t; }); });
    const form=last.closest('.ed-form');
    form.addEventListener('keydown',quickMathKey);
    form.addEventListener('focusin',e=>{if(e.target.matches('#e-title,.opt-in,.tf-edit'))last=e.target;});
    function filt() {
      var q = R.plain($('#cheat-q').value.trim()), shown = 0;
      $$('.cheat-g').forEach(function (g) {
        var any = 0;
        Array.prototype.forEach.call(g.querySelectorAll('.cheat-r'), function (r) {
          var ok = (!grp || g.getAttribute('data-g') === grp) && (!q || R.plain(r.getAttribute('data-k')).indexOf(q) >= 0);
          r.hidden = !ok; if (ok) any++;
        });
        g.hidden = !any; shown += any;
      });
      $('#cheat-none').hidden = shown > 0;
    }
    $('#cheat-q').addEventListener('input', filt);
    $$('.cheat-tabs button').forEach(function (b) {
      b.onclick = function () { grp = b.getAttribute('data-g'); $$('.cheat-tabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); filt(); };
    });
    $$('.cheat-r').forEach(function (r) {
      function go() {
        if (!last||!last.isConnected)last=$('#e-de');
        cheatInsert(last, r.getAttribute('data-code'), r.hasAttribute('data-disp'),r.dataset.short);
        r.classList.remove('done'); void r.offsetWidth; r.classList.add('done');
        toast('Đã chèn vào ô ' + (NAMES[last.id]||(last.id==='e-title'?'Tiêu đề':'Phương án')), 'ok');
      }
      r.addEventListener('mousedown', function (e) { e.preventDefault(); });   // giữ con trỏ trong ô đang soạn
      r.addEventListener('click', go);
      r.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* GEO2: bộ dựng hình đọc đề tổng quát (thay cho việc chọn mẫu); bộ cũ bên dưới là phương án dự phòng */
/* GEO2: dựng hình hình học từ đề bài tiếng Việt.
   Đọc đề -> các phép dựng có tên -> tọa độ chính xác -> bản mô tả hình (scene) -> vẽ lên canvas 600x400.
   Không phụ thuộc thư viện ngoài. */
/* GEO2: dựng hình hình học từ đề bài tiếng Việt.
   Đọc đề -> các phép dựng có tên -> tọa độ chính xác -> bản mô tả hình (scene) -> vẽ lên canvas 600x400.
   Không phụ thuộc thư viện ngoài. */
/* GEO2: dựng hình hình học từ đề bài tiếng Việt.
   Đọc đề -> các phép dựng có tên -> tọa độ chính xác -> bản mô tả hình (scene) -> vẽ lên canvas 600x400.
   Không phụ thuộc thư viện ngoài. */
var GEO2=(function(){
'use strict';
const V={
  add:(a,b)=>[a[0]+b[0],a[1]+b[1]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1]],mul:(a,k)=>[a[0]*k,a[1]*k],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1],cr:(a,b)=>a[0]*b[1]-a[1]*b[0],len:a=>Math.hypot(a[0],a[1]),
  dist:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),unit:a=>{const l=Math.hypot(a[0],a[1])||1;return [a[0]/l,a[1]/l]},
  perp:a=>[-a[1],a[0]],lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],
  polar:(c,r,t)=>[c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)],ang:(c,p)=>Math.atan2(p[1]-c[1],p[0]-c[0])
};
const TAU=2*Math.PI;
const norm=a=>{a%=TAU;return a<0?a+TAU:a};
function circum(a,b,c){
  const d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));
  if(Math.abs(d)<1e-12)return null;
  const A=a[0]*a[0]+a[1]*a[1],B=b[0]*b[0]+b[1]*b[1],C=c[0]*c[0]+c[1]*c[1];
  const ux=(A*(b[1]-c[1])+B*(c[1]-a[1])+C*(a[1]-b[1]))/d,uy=(A*(c[0]-b[0])+B*(a[0]-c[0])+C*(b[0]-a[0]))/d;
  return {c:[ux,uy],r:Math.hypot(a[0]-ux,a[1]-uy)};
}
const footOf=(p,a,b)=>{const d=V.sub(b,a);return V.add(a,V.mul(d,V.dot(V.sub(p,a),d)/V.dot(d,d)))};
function llInter(p1,d1,p2,d2){
  const den=V.cr(d1,d2);if(Math.abs(den)<1e-12)return null;
  return V.add(p1,V.mul(d1,V.cr(V.sub(p2,p1),d2)/den));
}
function lcInter(p,d,c,r){
  const f=V.sub(p,c),b=V.dot(f,d),disc=b*b-(V.dot(f,f)-r*r);
  if(disc<-1e-9*Math.max(1,r*r))return [];
  const q=Math.sqrt(Math.max(0,disc));
  return q<1e-9?[{t:-b,p:V.add(p,V.mul(d,-b))}]:[{t:-b-q,p:V.add(p,V.mul(d,-b-q))},{t:-b+q,p:V.add(p,V.mul(d,-b+q))}];
}
function ccInter(c1,r1,c2,r2){
  const d=V.dist(c1,c2);if(d<1e-12||d>r1+r2+1e-9||d<Math.abs(r1-r2)-1e-9)return [];
  const a=(r1*r1-r2*r2+d*d)/(2*d),h=Math.sqrt(Math.max(0,r1*r1-a*a)),u=V.unit(V.sub(c2,c1)),m=V.add(c1,V.mul(u,a)),n=V.perp(u);
  return [V.add(m,V.mul(n,h)),V.sub(m,V.mul(n,h))];
}
function tangentPts(c,r,m){ // hai tiếp điểm từ điểm ngoài m
  const d=V.dist(c,m);if(d<=r+1e-9)return [];
  const a=Math.acos(r/d),b=V.ang(c,m);return [V.polar(c,r,b+a),V.polar(c,r,b-a)];
}

/* ---------- chuẩn hóa đề ---------- */
const OPEN='\u27e6',CLOSE='\u27e7';
const KW=new Set('CHO TAM GIAC VA LA CO TU DI KE TAI CAT TIA DOAN LAY NOI VE NHON VUONG CAN DEU TRON DUONG THUOC TREN HAI BA GOI SAO VOI QUA CUA NHAU BAN KINH GOC CUNG NHO LON DAY CANH TIEP XUC TUYEN DIEM HINH CHU NHAT THOI THANG BINH HANH NUA DONG QUY SONG NGOAI TRONG XUNG DOI CHAN CAO TRUNG PHAN GIAO CHINH GIUA HA MOT KHAC NAM CHUNG MINH THEO THU'.split(' '));
function prep(text){
  let s=String(text).replace(/!\[\d*\]\(data:[^)]+\)/g,' ').slice(0,20000).normalize('NFKC');
  s=s.replace(/\\[()\[\]]/g,' ').replace(/\\(?:left|right|displaystyle|text|mathrm|mathbf|mathit|quad|qquad)\b/g,' ').replace(/\\[,;:! ]/g,' ')
    .replace(/\\(?:d|t)?frac\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}/g,'$1/$2').replace(/\\sqrt\s*\{\s*(\d+)\s*\}/g,'√$1')
    .replace(/\\(?:triangle|bigtriangleup)\b|[△▵Δ∆]/g,' tam giác ')
    .replace(/\\perp\b|⊥|⟂/g,' vuông góc ').replace(/\\parallel\b|∥|\/\//g,' song song ')
    .replace(/\\in\b|∈/g,' thuộc ').replace(/\\cap\b|∩/g,' giao ')
    .replace(/\\(?:widehat|hat|angle)\s*\{?\s*([A-Z][A-Z0-9']*)\s*\}?|∠\s*([A-Z][A-Z0-9']*)/g,(_,a,b)=>' góc '+(a||b)+' ')
    .replace(/\\(?:overline|overrightarrow|overleftrightarrow|vec|widetilde)\s*\{?\s*([A-Z][A-Z0-9']*)\s*\}?/g,' $1 ')
    .replace(/\^\s*\{?\s*\\circ\s*\}?|º/g,'°').replace(/\\(?:leq|le)\b|≤/g,' ≤ ').replace(/\\(?:geq|ge)\b|≥/g,' ≥ ')
    .replace(/\\(?:neq|ne)\b|≠/g,' khac ').replace(/\\(?:Rightarrow|Leftrightarrow|rightarrow|Longrightarrow)|[⇒⇔→]/g,' . ')
    .replace(/\\cdot|\\times|×/g,'*').replace(/[$\\{}^~_]/g,' ').replace(/[′’`]/g,"'");
  // (O; R) · (O; 5 cm) · bán kính R = 5
  s=s.replace(/\(\s*([A-Z][A-Z0-9']*)\s*[;,]\s*(?:R|r)\s*(?:=\s*([\d.,]+)\s*(?:cm|mm|dm|m)?)?\s*\)/g,(_,o,v)=>' '+o+(v?' bán kính '+v.replace(',','.'):'')+' ')
    .replace(/\(\s*([A-Z][A-Z0-9']*)\s*[;,]\s*([\d.,]+)\s*(?:cm|mm|dm|m)?\s*\)/g,(_,o,v)=>' '+o+' bán kính '+v.replace(',','.')+' ')
    .replace(/\(\s*([A-Z][A-Z0-9']*)\s*[;,]\s*\1\s*([A-Z][A-Z0-9']*)\s*\)/g,' $1 ')
    .replace(/b[aá]n\s*k[ií]nh\s*(?:c[uủ]a[^.;,]{0,20}?)?\bR\b\s*(?:=\s*([\d.,]+)\s*(?:cm|mm|dm|m)?)?/gi,(_,v)=>' bán kính '+(v||'').replace(',','.')+' ')
    .replace(/\bR\s*=\s*([\d.,]+)\s*(?:cm|mm|dm|m)?/g,(_,v)=>' bán kính '+v.replace(',','.')+' ');
  s=s.replace(/(\d),(\d)/g,'$1.$2').replace(/(?<![A-Za-z'\d.])(\d+(?:\.\d+)?)(?=[A-Z])/g,'$1 ');
  // tách tên điểm (chữ hoa liền nhau, có thể kèm ' hoặc chỉ số) khỏi từ tiếng Việt
  s=s.replace(/(?<![\p{L}\p{N}'])([A-Z](?:'|\d)*(?:[A-Z](?:'|\d)*){0,5}[xyzt]?)(?![\p{L}\p{N}'])/gu,(m,n)=>{
    if(n.length>=2&&KW.has(n))return n.toLowerCase();
    return OPEN+n+CLOSE;
  });
  s=s.replace(/đ/g,'d').replace(/Đ/g,'D').normalize('NFD').replace(/\p{M}/gu,'');
  s=s.split(/(\u27e6[^\u27e7]*\u27e7)/).map((x,i)=>i%2?x:x.toLowerCase()).join('');
  s=s.replace(/[()\[\]]/g,' ').replace(/[–—−]/g,'-').replace(/\s+/g,' ').trim();
  // bỏ các yêu cầu chứng minh, tính toán: không phải giả thiết dựng hình
  s=s.replace(/\b(?:chung minh|chung to|cmr|hay tinh|tinh|tim|xac dinh|so sanh|hay chung minh|ve hinh)\b[^.;]*?(?=\.|;|$|\b(?:goi|ke|lay|ve them|cho) )/g,m=>{const k=/ (?:voi|trong do|ma|biet) /.exec(m);return ' . '+(k?m.slice(k.index):'')});
  return s.replace(/\s+/g,' ');
}
const NM='\u27e6([A-Z][A-Z0-9\']*[xyzt]?)\u27e7',LST='((?:\u27e6[A-Z][A-Z0-9\']*[xyzt]?\u27e7)(?:\\s*(?:,|va)\\s*\u27e6[A-Z][A-Z0-9\']*[xyzt]?\u27e7)*)';
const SG='\u27e6[A-Z](?:\'|\\d)*[A-Z](?:\'|\\d)*[xyzt]?\u27e7';
const SEGLST='('+SG+'(?:\\s*(?:,|va)\\s*'+SG+')*)';
const R=(src,fl='g')=>new RegExp(src.replace(/@/g,NM).replace(/#/g,LST).replace(/&/g,SEGLST),fl);
const names=str=>[...String(str).matchAll(/\u27e6([A-Z][A-Z0-9']*[xyzt]?)\u27e7/g)].map(m=>m[1]);
const pts=n=>String(n).match(/[A-Z](?:'|\d)*|[xyzt]/g)||[];
const numOf=t=>{if(t==null)return NaN;t=String(t);if(t[0]==='√')return Math.sqrt(+t.slice(1));if(t.includes('/')){const[x,y]=t.split('/');return +x/+y}return +t};

/* ---------- vẽ lên canvas 600x400 (logic) ---------- */
function paint(ctx,sc,opt){
  opt=opt||{};
  const W=600,H=400,k=ctx.canvas.width/W;
  ctx.save();ctx.scale(k,k);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
  const P=sc.pts,anchors=[];
  // khung bao
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  const grow=(x,y)=>{x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)};
  for(const id in P)grow(P[id][0],P[id][1]);
  for(const l of sc.lines){grow(l.a[0],l.a[1]);grow(l.b[0],l.b[1])}
  for(const c of sc.circles){
    if(c.arc){const n=48;for(let i=0;i<=n;i++){const a=c.arc[0]+(c.arc[1]-c.arc[0])*i/n;grow(c.c[0]+c.r*Math.cos(a),c.c[1]+c.r*Math.sin(a))}}
    else{grow(c.c[0]-c.r,c.c[1]-c.r);grow(c.c[0]+c.r,c.c[1]+c.r)}}
  if(!(x1>x0)){x0-=1;x1+=1}if(!(y1>y0)){y0-=1;y1+=1}
  const bx=[46,W-46],by=[40,H-38];
  const s=Math.min((bx[1]-bx[0])/(x1-x0),(by[1]-by[0])/(y1-y0));
  const ox=(bx[0]+bx[1])/2-s*(x0+x1)/2,oy=(by[0]+by[1])/2+s*(y0+y1)/2;
  const X=p=>[ox+s*p[0],oy-s*p[1]];
  const NAVY='#15365a',BLUE='#2366bb',GREEN='#007e75',GOLD='#a5540a';
  const segs=[]; // đoạn trên màn hình để tránh đè nhãn
  ctx.lineCap='round';ctx.lineJoin='round';
  // đường tròn
  for(const c of sc.circles){const q=X(c.c);ctx.strokeStyle=BLUE;ctx.lineWidth=1.8;ctx.beginPath();
    if(c.arc)ctx.arc(q[0],q[1],c.r*s,-c.arc[1],-c.arc[0]);else ctx.arc(q[0],q[1],c.r*s,0,Math.PI*2);ctx.stroke();
    const n=64;let prev=null;for(let i=0;i<=n;i++){const a=c.arc?c.arc[0]+(c.arc[1]-c.arc[0])*i/n:Math.PI*2*i/n;const p=[q[0]+c.r*s*Math.cos(a),q[1]-c.r*s*Math.sin(a)];if(prev)segs.push([prev,p]);prev=p}}
  // đoạn thẳng
  for(const l of sc.lines){const a=X(l.a),b=X(l.b);ctx.strokeStyle=l.dash?GREEN:NAVY;ctx.lineWidth=l.dash?1.4:1.9;
    ctx.setLineDash(l.dash?[5,4]:[]);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.setLineDash([]);segs.push([a,b])}
  // góc vuông
  for(const r of sc.rights){const p=X(r.p),u=[r.u[0],-r.u[1]],v=[r.v[0],-r.v[1]],z=9;
    ctx.strokeStyle=NAVY;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(p[0]+u[0]*z,p[1]+u[1]*z);
    ctx.lineTo(p[0]+(u[0]+v[0])*z,p[1]+(u[1]+v[1])*z);ctx.lineTo(p[0]+v[0]*z,p[1]+v[1]*z);ctx.stroke()}
  // dấu bằng nhau
  for(const t of sc.ticks){const a=X(t.a),b=X(t.b),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<24)continue;
    const u=[(b[0]-a[0])/d,(b[1]-a[1])/d],n=[-u[1],u[0]];ctx.strokeStyle=GOLD;ctx.lineWidth=1.5;
    for(let i=0;i<t.n;i++){const o=(i-(t.n-1)/2)*4;ctx.beginPath();ctx.moveTo(m[0]+u[0]*o+n[0]*5,m[1]+u[1]*o+n[1]*5);ctx.lineTo(m[0]+u[0]*o-n[0]*5,m[1]+u[1]*o-n[1]*5);ctx.stroke()}}
  // cung góc
  const texts=[];
  for(const g of sc.angs){const v=X(g.v),a=X(g.a),b=X(g.b);
    let a1=Math.atan2(a[1]-v[1],a[0]-v[0]),a2=Math.atan2(b[1]-v[1],b[0]-v[0]);
    let d=a2-a1;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    const rr=g.eq?20:24;ctx.strokeStyle=GOLD;ctx.lineWidth=1.5;
    const cnt=g.n||1;
    for(let i=0;i<(g.label?1:cnt);i++){ctx.beginPath();ctx.arc(v[0],v[1],rr+i*3.5,d>0?a1:a2,d>0?a2:a1);ctx.stroke()}
    if(g.label){const mid=a1+d/2;texts.push({x:v[0]+(rr+14)*Math.cos(mid),y:v[1]+(rr+14)*Math.sin(mid),t:g.label,col:GOLD,fixed:true})}}
  // độ dài
  for(const l of sc.segs){const a=X(l.a),b=X(l.b),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/d,(b[0]-a[0])/d];
    texts.push({x:m[0]+n[0]*13,y:m[1]+n[1]*13,t:l.text,col:GOLD,fixed:false,seg:true})}
  // điểm
  const ids=Object.keys(P),sp=ids.map(i=>X(P[i]));
  ctx.fillStyle=NAVY;for(const q of sp){ctx.beginPath();ctx.arc(q[0],q[1],3.6,0,Math.PI*2);ctx.fill()}
  // nhãn điểm: chọn hướng ít đụng nét vẽ nhất
  ctx.font='bold 19px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  const placed=[],labelSet=new Set(sc.labels||ids);
  const ptDist=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L2));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
  const rects=[];
  const order=ids.map((id,i)=>({id,p:sp[i]})).filter(o=>labelSet.has(o.id));
  // các điểm nhiều nét đi qua thì xử lý trước
  const busy=o=>segs.reduce((n,sg)=>n+(ptDist(o.p,sg[0],sg[1])<12?1:0),0);
  order.sort((a,b)=>busy(b)-busy(a));
  const dirs=[];for(let i=0;i<16;i++)dirs.push(i*Math.PI/8);
  const overlap=(r1,r2)=>!(r1[2]<r2[0]||r2[2]<r1[0]||r1[3]<r2[1]||r2[3]<r1[1]);
  for(const o of order){
    const w=ctx.measureText(o.id).width,h=20;let best=null,bc=1e18;
    for(const R0 of [13,17,22])for(const a of dirs){
      const cx=o.p[0]+(R0+w/3)*Math.cos(a),cy=o.p[1]-(R0)*Math.sin(a)*0.95;
      const r=[cx-w/2-1,cy-h/2,cx+w/2+1,cy+h/2];let c=(R0-13)*1.2;
      if(r[0]<4||r[2]>W-4||r[1]<4||r[3]>H-4)c+=500;
      for(const q of rects)if(overlap(r,q))c+=400;
      for(const q of sp)if(q!==o.p&&q[0]>r[0]-5&&q[0]<r[2]+5&&q[1]>r[1]-5&&q[1]<r[3]+5)c+=300;
      for(const sg of segs){const d=ptDist([cx,cy],sg[0],sg[1]);if(d<h/2+2)c+=60+(h/2+2-d)*6}
      for(const t of texts){const tr=[t.x-10,t.y-9,t.x+10,t.y+9];if(overlap(r,tr))c+=200}
      // ưu tiên phía ngoài hình: xa trọng tâm các điểm
      c+=Math.cos(a-Math.atan2(-(o.p[1]-(by[0]+by[1])/2),o.p[0]-(bx[0]+bx[1])/2))*-3;
      if(c<bc){bc=c;best={x:cx,y:cy,r}}}
    rects.push(best.r);ctx.fillStyle=NAVY;ctx.fillText(o.id,best.x,best.y);
    anchors.push({id:o.id,x:o.p[0],y:o.p[1],lx:best.x,ly:best.y});
  }
  ctx.font='bold 15px Arial';
  for(const t of texts){ctx.fillStyle=t.col;ctx.fillText(t.t,t.x,t.y)}
  ctx.restore();
  // trả tọa độ điểm theo hệ 600x400 để dùng làm mốc bắt dính
  return {anchors:ids.map((id,i)=>({id,x:sp[i][0],y:sp[i][1]})),labels:anchors,toScreen:X,scale:s};
}

/* ---------- bộ giải ---------- */
function setup(text){
  const s=prep(text);
  const P={},lines=new Map(),circles=[],rights=[],ticks=[],angs=[],tris=[],quads=[],lens=new Map(),eqs=[],cmps=[],angVal=new Map();
  const notes=new Set(),warns=new Set(),auto=new Set(),texts=[],T=[],regd=new Map(),segLabels=[],diamIds=new Set(),diamDone=new Set();
  const all=new Set();for(const n of names(s))for(const p of pts(n))all.add(p);
  const has=id=>!!P[id],put=(id,p)=>{if(!P[id])P[id]=[p[0],p[1]];return P[id]};
  const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
  const nf=x=>Number.isFinite(x);
  function L(a,b){
    const k=key(a,b);let r=lines.get(k);
    if(!r){r={a,b,geom:null,pts:new Set(),draw:false,ext:0,ray:false,dash:false,col:null};lines.set(k,r)}
    if(has(a))r.pts.add(a);if(has(b))r.pts.add(b);return r;
  }
  function G(r){
    if(r.geom)return r.geom;
    if(has(r.a)&&has(r.b)){const d=V.sub(P[r.b],P[r.a]);if(V.len(d)>1e-9)return {p:P[r.a],d:V.unit(d)}}
    return null;
  }
  const side=(a,b,draw=true)=>{const r=L(a,b);if(draw)r.draw=true;return r};
  const onL=(r,id)=>{if(has(id))r.pts.add(id)};
  // đường thẳng qua hai điểm đã biết, có thể là cạnh hoặc đường kéo dài
  const lineAB=(a,b)=>has(a)&&has(b)?L(a,b):null;
  const C0=()=>circles[0]||null;
  const circleAt=id=>circles.find(c=>c.id===id)||null;
  function circleOn(id){ // đường tròn đi qua điểm id
    if(!has(id))return null;
    return circles.find(c=>Math.abs(V.dist(c.c,P[id])-c.r)<1e-6*Math.max(1,c.r))||null;
  }
  function ptsOnCircle(c){return Object.keys(P).filter(k=>Math.abs(V.dist(c.c,P[k])-c.r)<1e-6*Math.max(1,c.r))}
  function addCircle(o){circles.push(o);return o}
  let scale=1; // đơn vị chiều dài của hình

  /* ----- số đo, so sánh, góc ----- */
  for(const m of s.matchAll(R('@\\s*=\\s*(\\d+(?:\\.\\d+)?|\\d+/\\d+|√\\d+)(?: ?(?:cm|mm|dm|m)\\b)?(?![\\d./])(?!\\s*\u27e6)'))){
    const p=pts(m[1]);if(p.length===2){const v=numOf(m[2]);if(v>0&&nf(v)){lens.set(p[0]+p[1],v);lens.set(p[1]+p[0],v)}}
  }
  for(const m of s.matchAll(R('@\\s*=\\s*@(?!\\s*[=\\d])'))){const a=pts(m[1]),b=pts(m[2]);if(a.length===2&&b.length===2)eqs.push([m[1],m[2]])}
  for(const m of s.matchAll(R('@\\s*([<>])\\s*@')))cmps.push([m[2],m[1],m[3]]);
  for(const m of s.matchAll(R('goc @\\s*=\\s*(\\d+(?:\\.\\d+)?)\\s*°?')))if(pts(m[1]).length===3)angVal.set(m[1],+m[2]);
  const rad=(()=>{const m=s.match(/ban kinh (\d+(?:\.\d+)?)/);return m?+m[1]:null})();

  /* ----- tam giác ----- */
  function placeTriangle(sp){
    const [A,B,C]=sp.pts,len=(x,y)=>lens.get(x+y);
    let kind=sp.kind,at=sp.at||'';
    const ang=v=>{for(const [k,val] of angVal)if(k[1]===v&&sp.pts.includes(k[0])&&sp.pts.includes(k[2]))return val;return null};
    for(const v of sp.pts){if(ang(v)===90&&!at){kind='right';at=v}}
    if(kind==='right'&&!at)at=A;
    if((kind==='iso'||kind==='isoright')&&!at)at=A;
    for(const [a,b] of eqs){ // AB = AC -> cân tại A
      if(kind||at)break;const x=pts(a),y=pts(b);
      if(x.every(v=>sp.pts.includes(v))&&y.every(v=>sp.pts.includes(v))){const c=x.find(v=>y.includes(v));if(c){kind='iso';at=c}}
    }
    let lay,out;
    const lt=(a,b)=>{for(const [op,x,y] of cmps){const p=pts(x),q=pts(y);if(p.length==2&&q.length==2&&p[0]===q[0]&&a===p[1]&&b===q[1])return op==='<';if(p.length==2&&q.length==2&&p[0]===q[0]&&a===q[1]&&b===p[1])return op==='>'}return null};
    if(kind==='right'||kind==='isoright'){
      const X=at,[Y,Z]=sp.pts.filter(v=>v!==X);
      let l1=len(X,Y),l2=len(X,Z),h=len(Y,Z);
      if(kind==='isoright'){const v=l1||l2||(h?h/Math.SQRT2:1);l1=l2=v}
      if(l1&&l2&&!h)h=Math.hypot(l1,l2);
      else if(l1&&h&&!l2)l2=Math.sqrt(Math.max(h*h-l1*l1,1e-6));
      else if(l2&&h&&!l1)l1=Math.sqrt(Math.max(h*h-l2*l2,1e-6));
      else if(l1&&!l2&&!h){l2=l1*1.33;h=Math.hypot(l1,l2)}
      else if(l2&&!l1&&!h){l1=l2*0.75;h=Math.hypot(l1,l2)}
      else if(h&&!l1&&!l2){const f=lt(Y,Z)===false?[0.8,0.6]:[0.6,0.8];l1=h*f[0];l2=h*f[1]}
      else {let f=[3,4];if(lt(Y,Z)===false)f=[4,3];l1=f[0];l2=f[1];h=5;
        if(kind==='isoright'){l1=l2=3.5;h=l1*Math.SQRT2}}
      const k=h;out={[Y]:[0,0],[Z]:[h,0],[X]:[l1*l1/h,l1*l2/h]};
      if(!len(X,Y)||!len(X,Z))auto.add('tri');
    }else if(kind==='iso'||kind==='equi'){
      const X=at||A,[Y,Z]=sp.pts.filter(v=>v!==X);
      let m=len(Y,Z),l=len(X,Y)||len(X,Z);
      if(kind==='equi'){const v=m||l||sp.def||1;m=l=v}
      if(!l&&!m){l=1;m=0.86}else if(!l)l=m*1.15;else if(!m)m=l*0.86;
      if(m>=2*l)throw Error('Tam giác cân không tồn tại với số đo đã cho.');
      out={[Y]:[0,0],[Z]:[m,0],[X]:[m/2,Math.sqrt(l*l-m*m/4)]};
    }else{
      let a=len(B,C),b=len(C,A),c=len(A,B),obt=sp.kind==='obtuse';
      const known=[a,b,c].filter(Boolean).length;
      const aA=ang(A),aB=ang(B),aC=ang(C);
      if(known===0){
        const w=obt?[0.7,0.62,1.0]:[1.0,1.12,0.985]; // a,b,c
        if(lt(C,A)===false||lt(A,B)===true&&lt(A,C)===false){}
        let sw=false;const q=lt(B,C);if(q===false)sw=true;
        [a,b,c]=sw?[w[0],w[2],w[1]]:w;
        if(!obt&&aA&&aA>0&&aA<180){const t=aA*Math.PI/180;a=Math.sqrt(b*b+c*c-2*b*c*Math.cos(t))}
      }else if(known===1){
        const k=a||b||c;const w=obt?[0.7,0.62,1.0]:[1.0,1.12,0.985],base=a?w[0]:b?w[1]:w[2];
        a=a||w[0]*k/base;b=b||w[1]*k/base;c=c||w[2]*k/base;
        if(aA&&!a&&b&&c){const t=aA*Math.PI/180;a=Math.sqrt(b*b+c*c-2*b*c*Math.cos(t))}
      }else if(known===2){
        const t=((aA&&!a)?aA:(aB&&!b)?aB:(aC&&!c)?aC:70)*Math.PI/180;
        if(!a)a=Math.sqrt(b*b+c*c-2*b*c*Math.cos((aA&&aA>0)?aA*Math.PI/180:t));
        else if(!b)b=Math.sqrt(a*a+c*c-2*a*c*Math.cos((aB&&aB>0)?aB*Math.PI/180:t));
        else c=Math.sqrt(a*a+b*b-2*a*b*Math.cos((aC&&aC>0)?aC*Math.PI/180:t));
      }
      if(!(a+b>c&&a+c>b&&b+c>a))throw Error('Ba cạnh đã cho không tạo thành tam giác.');
      const x=(c*c+a*a-b*b)/(2*a),y=Math.sqrt(Math.max(c*c-x*x,1e-9));
      out={[B]:[0,0],[C]:[a,0],[A]:[x,y]};
      if(known<3)auto.add('tri');
    }
    for(const id of sp.pts)put(id,out[id]);
    tris.push({pts:sp.pts.slice(),kind,at});
    side(A,B);side(B,C);side(C,A);
    return true;
  }
  const triRe=R('tam giac (?:(nhon|tu|deu|vuong can|vuong|can) )?@([^.;]{0,90})');
  for(const m of s.matchAll(triRe)){
    const pp=pts(m[2]);if(pp.length!==3||new Set(pp).size!==3)continue;
    const tail=' '+(m[3]||'').split(/ (?:noi tiep|ngoai tiep|co |voi )/)[0];
    let kind='',at='';const k0=m[1]||'';
    const tm=R('^\\s*(?:co ba goc nhon |ba goc nhon |)?(nhon|tu|deu|vuong can|vuong|can)?(?: tai @)?').exec(tail);
    let kw=k0||(tm&&tm[1])||'',atn=tm&&tm[2]?pts(tm[2])[0]:'';
    const m2=R('(vuong can|vuong|can) tai @').exec(tail);if(m2){kw=m2[1];atn=pts(m2[2])[0]}
    if(/ba goc nhon/.test(tail)&&!kw)kw='nhon';
    kind={nhon:'acute',tu:'obtuse',deu:'equi','vuong can':'isoright',vuong:'right',can:'iso'}[kw]||'';at=atn||'';
    // đường kính của đường tròn ngoại tiếp: tam giác vuông tại đỉnh còn lại
    const dk=R('duong kinh @').exec(tail);
    if(!kind&&dk&&/noi tiep/.test((m[3]||'')+s.slice(m.index+m[0].length,m.index+m[0].length+30))){const d=pts(dk[1]);if(d.length===2&&d.every(v=>pp.includes(v))){kind='right';at=pp.find(v=>!d.includes(v))}}
    T.push({i:m.index,tag:'tri',f:()=>{
      const placed=pp.filter(has).length;
      if(placed===3){for(let i=0;i<3;i++)side(pp[i],pp[(i+1)%3]);if(!tris.some(t=>t.pts.slice().sort().join('')===pp.slice().sort().join('')))tris.push({pts:pp.slice(),kind,at});return true}
      if(placed>0||tris.length&&pp.some(v=>tris[0].pts.includes(v)))return placed>0?null:true;
      if(tris.length)return true;
      return placeTriangle({pts:pp,kind,at});
    }});
  }

  /* ----- hình bốn cạnh ----- */
  for(const m of s.matchAll(R('(?:hinh (vuong|chu nhat|binh hanh|thoi|thang can|thang vuong|thang)|tu giac) (?:nhon )?@'))){
    const pp=pts(m[2]);if(pp.length!==4)continue;let kind=m[1]||'quad';
    T.push({i:m.index,tag:'quad',f:()=>{
      const placed=pp.filter(has).length;
      if(placed===4){for(let i=0;i<4;i++)side(pp[i],pp[(i+1)%4]);if(!quads.some(q=>q.pts.join('')===pp.join('')))quads.push({pts:pp,kind});return true}
      if(placed>0||quads.length)return placed>0?null:true;
      if(kind==='quad'&&/noi tiep/.test(s.slice(m.index,m.index+160))&&!/^nhon/.test(''))return null; // để phép nội tiếp đặt
      const [A,B,C,D]=pp,l=(x,y)=>lens.get(x+y);let out;
      if(kind==='vuong'){const a=l(A,B)||l(B,C)||1;out=[[0,0],[a,0],[a,a],[0,a]]}
      else if(kind==='chu nhat'){let a=l(A,B)||l(C,D),b=l(B,C)||l(A,D);if(!a&&!b){a=1.6;b=1}else if(!a)a=b*1.6;else if(!b)b=a*0.62;out=[[0,0],[a,0],[a,b],[0,b]]}
      else if(kind==='binh hanh'){const a=l(A,B)||1.6;out=[[0,0],[a,0],[a+0.55*a/1.6*1,0.8*a/1.6],[0.55*a/1.6,0.8*a/1.6]]}
      else if(kind==='thoi'){const a=l(A,B)||1;out=[[-a,0],[0,-a*0.62],[a,0],[0,a*0.62]]}
      else if(kind.startsWith('thang')){
        let lo=l(A,B)||(l(C,D)?l(C,D)*1.7:1.8),hi=l(C,D)||(l(A,B)?l(A,B)*0.55:1);
        if(kind==='thang vuong'){const h=l(A,D)||0.5*Math.max(lo,hi);out=[[0,0],[lo,0],[hi,h],[0,h]]}
        else{const leg=l(B,C)||l(A,D),df=Math.abs(lo-hi)/2;let h=leg&&leg>df?Math.sqrt(leg*leg-df*df):0.5*Math.max(lo,hi);
          const sh=kind==='thang'?0.12*Math.max(lo,hi):0;out=[[0,0],[lo,0],[(lo+hi)/2+hi/2+sh,h],[(lo-hi)/2+sh,h]];}
      }else out=[[0,0],[1.6,0.1],[1.35,1.1],[0.15,0.95]];
      pp.forEach((v,i)=>put(v,out[i]));auto.add('quad');
      quads.push({pts:pp,kind});for(let i=0;i<4;i++)side(pp[i],pp[(i+1)%4]);return true;
    }});
  }

  /* ----- đường tròn ----- */
  function mkCircle(id,c,r,extra){const o=addCircle(Object.assign({id,c:[c[0],c[1]],r},extra||{}));if(id&&!has(id))put(id,c);return o}
  function diamCircle(A,B,id){
    if(!has(A)&&!has(B)){const r=rad||(tris.length||quads.length?1:1);put(A,[-r,0]);put(B,[r,0]);auto.add('diam')}
    else if(!has(A)||!has(B)){const k=has(A)?A:B,o=has(A)?B:A;put(o,[2*(rad||1)*(has(A)?1:-1)+P[k][0],P[k][1]])}
    const mid=V.lerp(P[A],P[B],.5),r=V.dist(P[A],P[B])/2;
    const ex=circles.find(c=>c.id===id&&id);if(ex)return ex;
    const c=mkCircle(id,mid,r,{diam:[A,B]});L(A,B);return c;
  }
  // "đường tròn (O)" chỉ ghi nhận tên; hình được dựng bởi phép tiếp theo (đường kính, ngoại tiếp, bán kính)
  for(const m of s.matchAll(R('(nua )?duong tron (?:tam )?@(?! nam )(?: ban kinh (\\d+(?:\\.\\d+)?))?(?:[ ,]*(?:co )?duong kinh @)?'))){
    const c=pts(m[2]);if(c.length!==1)continue;
    const r=m[3]?+m[3]:null,dk=m[4]?pts(m[4]):null,semi=!!m[1];
    if(!regd.has(c[0]))regd.set(c[0],{r,semi,i:m.index});else{const o=regd.get(c[0]);if(r&&!o.r)o.r=r;if(semi)o.semi=true}
    if(dk&&dk.length===2)T.push({i:m.index,tag:'circ',f:()=>{
      if(circleAt(c[0]))return true;
      const o=diamCircle(dk[0],dk[1],c[0]);if(regd.get(c[0]).semi)o.semi={side:1};return true;
    }});
  }
  for(const m of s.matchAll(R('(nua )?duong tron duong kinh @(?:[ ,]*(?:tam|goi la) @)?'))){
    const d=pts(m[2]);if(d.length!==2)continue;const id=m[3]&&pts(m[3]).length===1?pts(m[3])[0]:null;
    T.push({i:m.index,tag:'circ',f:()=>{
      const ex=circles.find(c=>c.diam&&c.diam.join('')===d.join('')||c.diam&&c.diam.join('')===d.slice().reverse().join(''));
      if(ex){if(id&&!ex.id)ex.id=id;return true}
      if(!has(d[0])&&!has(d[1])&&circles.length&&tris.length===0)return null;
      if(!has(d[0])&&!has(d[1])&&(tris.length||quads.length))return null;
      const o=diamCircle(d[0],d[1],id);if(m[1])o.semi={side:1};return true;
    }});
  }
  // ngoại tiếp / nội tiếp đường tròn
  const polyRe=[
    ['a',R('(tam giac|tu giac) (?:(?:nhon|tu|deu|vuong can|vuong|can) )?@[^.;]{0,50}?noi tiep (?:trong )?(?:duong tron )?(?:tam )?@'),1,2,3],
    ['b',R('(?:duong tron )?(?:tam )?@ ngoai tiep (tam giac|tu giac) (?:(?:nhon|tu|deu|vuong can|vuong|can) )?@'),2,3,1],
    ['c',R('duong tron ngoai tiep (tam giac|tu giac) (?:(?:nhon|tu|deu|vuong can|vuong|can) )?@(?:[ ,]*(?:co )?tam)?(?: @)?'),1,2,3],
    ['d',R('@ la tam duong tron ngoai tiep (tam giac|tu giac) @'),2,3,1]
  ];
  for(const [kd,re,ik,ip,ic] of polyRe)for(const m of s.matchAll(re)){
    const kind=m[ik],poly=pts(m[ip]),cid=m[ic]&&pts(m[ic]).length===1?pts(m[ic])[0]:null;
    if(poly.length!==(kind==='tam giac'?3:4))continue;
    T.push({i:m.index,tag:'circum',f:()=>{
      if(cid&&circleAt(cid)&&poly.every(has))return true;
      if(poly.every(has)){
        if(kind==='tam giac'){const o=circum(P[poly[0]],P[poly[1]],P[poly[2]]);if(!o)throw Error('Ba đỉnh thẳng hàng.');mkCircle(cid,o.c,o.r,{tri:poly});return true}
        const o=circum(P[poly[0]],P[poly[1]],P[poly[2]]);if(o&&Math.abs(V.dist(o.c,P[poly[3]])-o.r)<1e-6*o.r){mkCircle(cid,o.c,o.r,{tri:poly});return true}
        return true;
      }
      if(kind==='tu giac'){
        let c=cid&&circleAt(cid)||circles.find(o=>poly.some(v=>has(v)&&Math.abs(V.dist(o.c,P[v])-o.r)<1e-6));
        if(!c){if(poly.some(has))return null;c=mkCircle(cid,[0,0],rad||1,{});}
        // đặt các đỉnh chưa có trên cung, theo thứ tự ngược chiều kim đồng hồ
        const n=poly.length,known=poly.map((v,i)=>has(v)?norm(V.ang(c.c,P[v])):null);
        if(known.every(x=>x==null)){[200,330,50,150].forEach((d,i)=>put(poly[i],V.polar(c.c,c.r,d*Math.PI/180)))}
        else{
          for(let i=0;i<n;i++)if(known[i]==null){
            let j=i;while(known[j%n]==null)j++;const nxt=known[j%n];let p=i-1;while(known[(p+n)%n]==null)p--;const prv=known[(p+n)%n];
            let span=norm(nxt-prv);if(span<1e-6)span=TAU;const cnt=j-p;
            const a=prv+span*(i-p)/cnt;put(poly[i],V.polar(c.c,c.r,a));
          }
        }
        auto.add('quad');for(let i=0;i<n;i++)side(poly[i],poly[(i+1)%n]);quads.push({pts:poly,kind:'quad'});return true;
      }
      return null;
    }});
  }
  // đường tròn đi qua / tâm đường tròn tiếp xúc: A, B, C thuộc (O)
  // đường tròn nội tiếp, tiếp xúc ba cạnh
  for(const m of s.matchAll(R('duong tron (?:(?:tam )?@ )?noi tiep (?:tam giac )?@([^.;]{0,90})'))){
    const tri=pts(m[2]);if(tri.length!==3)continue;
    let cid=m[1]?pts(m[1])[0]:null;const tail=m[3]||'';
    const tm=R('(?:tam|goi la|ky hieu) @').exec(tail),tp=R('tiep xuc[^.;]{0,50}? tai #').exec(tail);
    if(!cid&&tm)cid=pts(tm[1])[0];
    const tpts=[];
    const tm2=R('(?:^| )@ (?:la )?(?:tam )?duong tron noi tiep').exec(' '+s.slice(Math.max(0,m.index-30),m.index+m[0].length));
    T.push({i:m.index,tag:'incircle',f:()=>{
      if(!tri.every(has))return null;
      const [A,B,C]=tri,a=V.dist(P[B],P[C]),b=V.dist(P[C],P[A]),c=V.dist(P[A],P[B]),p=a+b+c;
      const I=V.mul(V.add(V.add(V.mul(P[A],a),V.mul(P[B],b)),V.mul(P[C],c)),1/p);
      const id=cid||'I';
      const r=Math.abs(V.cr(V.sub(P[B],P[A]),V.sub(P[C],P[A])))/p;
      if(!has(id))put(id,I);
      const o=mkCircle(id,I,r,{incircle:tri});
      const sd=[[B,C],[C,A],[A,B]];
      tpts.forEach((nm,i)=>{const q=sd[i];if(!q)return;if(!has(nm)){put(nm,footOf(I,P[q[0]],P[q[1]]));L(q[0],q[1]).pts.add(nm);const r2=side(I,nm,true);r2.dash=true;rights.push({p:P[nm],a:I,b:P[q[0]]})}});
      return true;
    }});
  }

  /* ----- điểm thuộc đường tròn ----- */
  function mainCircleFor(cid){
    if(cid){const c=circleAt(cid);if(c)return c;return null}
    return circles[0]||null;
  }
  function onCircle(id,c,o={}){
    if(has(id))return true;
    // vùng góc cho phép
    let lo=0,hi=TAU,pref=null;
    const ex=ptsOnCircle(c).map(k=>norm(V.ang(c.c,P[k])));
    if(c.diam&&has(c.diam[0])&&has(c.diam[1])){
      const nn=V.perp(V.unit(V.sub(P[c.diam[1]],P[c.diam[0]])));
      const up=nn[1]>=0?V.ang(c.c,P[c.diam[1]]):V.ang(c.c,P[c.diam[0]]);
      lo=o.lower?up+Math.PI:up;hi=lo+Math.PI;
    }
    if(o.arc){lo=o.arc[0];hi=o.arc[0]+norm(o.arc[1]-o.arc[0])}
    const span=hi-lo;
    let best=null,bs=-1;
    const target=o.target!=null?o.target:lo+span*(o.frac!=null?o.frac:0.36);
    for(let i=1;i<120;i++){
      const a=lo+span*i/120;
      let sep=Math.min(...ex.map(e=>{const d=Math.abs(norm(a-e));return Math.min(d,TAU-d)}),3);
      const score=Math.min(sep,0.5)*10-Math.abs(a-target)*(o.pref===false?0:1.2);
      if(score>bs){bs=score;best=a}
    }
    put(id,V.polar(c.c,c.r,best));auto.add(id);return true;
  }
  // lấy điểm / ... thuộc đường tròn
  const onRes=[
    R('(?:lay |chon )?(?:mot )?(?:diem )?# (?:la (?:mot )?(?:diem )?)?(?:bat ky |di dong )?(?:thuoc|nam tren|nam trong|tren) (nua )?(?:duong tron|cung nho|cung lon)(?: @)?'),
    R('tren (nua )?duong tron(?: @)?[^.;]{0,15}?lay (?:diem )?(#)'),
    R('(?:lay |chon )?(?:mot )?(?:diem )?# (?:la (?:mot )?(?:diem )?)?(?:bat ky )?(?:thuoc|nam tren|tren) (nua )?@(?![A-Z])')
  ];
  for(let k=0;k<onRes.length;k++)for(const m of s.matchAll(onRes[k])){
    const first=names(m[1]).filter(n=>pts(n).length>=1);let cid=null,semi=false;
    if(k===0){cid=m[3]?pts(m[3])[0]:null;semi=!!m[2]}
    else if(k===1){cid=m[1]?pts(m[1])[0]:null;semi=!!m[1]}
    // k===2 : tên điểm kết thúc bằng một chữ cái duy nhất là tâm đường tròn
    let list=k===1?names(m[2]):names(m[1]);
    if(k===2){cid=pts(m[3]||m[2])[0];list=names(m[1]);if(!circleAt(cid)&&!regd.has(cid))continue}
    const ids=list.filter(n=>pts(n).length===1).map(n=>pts(n)[0]);
    const seg=s.slice(m.index+m[0].length,m.index+m[0].length+60);
    for(const id of ids)T.push({i:m.index,tag:'onc',f:()=>{
      if(has(id))return true;
      if(diamIds.has(id)&&!diamDone.has(id))return null;
      const c=mainCircleFor(cid);if(!c)return null;
      const o={};
      // so sánh độ dài hai dây từ đường kính: AC < BC
      const ab=c.diam||null;
      const ctx=s.slice(Math.max(0,m.index-10),m.index+m[0].length+70);
      let pref=0.36;
      if(ab&&has(ab[0])&&has(ab[1])){
        const nn=V.perp(V.unit(V.sub(P[ab[1]],P[ab[0]])));const startEnd=nn[1]>=0?ab[1]:ab[0];
        for(const [op,x,y] of cmps){const p=pts(x),q=pts(y);if(p.length===2&&q.length===2&&p[1]===id&&q[1]===id){
          const X=p[0],Z=q[0];const nearX=(op==='<');// AC<BC: C gần A
          const target=nearX?X:Z;if(target!==ab[0]&&target!==ab[1])continue;
          pref=(startEnd===target)?0.3:0.7}}}
      if(/cung nho/.test(m[0])||/cung nho/.test(ctx)){const ar=R('cung (nho|lon) #').exec(ctx);}
      onCircle(id,c,{frac:pref});return true;
    }});
  }
  // điểm chính giữa cung
  for(const m of s.matchAll(R('@ la diem chinh giua (?:cua )?cung (nho |lon )?@'))){
    const id=pts(m[1])[0],ab=pts(m[3]);if(pts(m[1]).length!==1||ab.length!==2)continue;
    const big=(m[2]||'').trim()==='lon';
    T.push({i:m.index,tag:'arcmid',f:()=>{
      if(has(id))return true;if(!has(ab[0])||!has(ab[1]))return null;
      const c=circleOn(ab[0]);if(!c)return null;
      const a0=V.ang(c.c,P[ab[0]]),a1=V.ang(c.c,P[ab[1]]);let d=norm(a1-a0);let mid=a0+d/2;
      // cung nhỏ chứa điểm giữa gần đường thẳng nối tâm; cung lớn: điểm đối xứng
      if(d>Math.PI)mid+=Math.PI;if(big)mid+=Math.PI;
      // ưu tiên nửa trên khi đề không rõ
      if(!big&&Math.sin(mid)<-0.2&&c.diam)mid+=Math.PI;
      put(id,V.polar(c.c,c.r,mid));return true;
    }});
  }
  /* ====== PHẦN 2: các phép dựng ====== */
  const lazyT=(i,tag,f)=>T.push({i,tag,f,lazy:true});
  const udir=(a,b)=>V.unit(V.sub(P[b],P[a]));
  const addRight=(z,d1,d2)=>{if(V.len(d1)>1e-9&&V.len(d2)>1e-9)rights.push({p:z.slice(),u:V.unit(d1),v:V.unit(d2)})};
  const refLen=()=>{let m=0;const ks=Object.keys(P);for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++)m=Math.max(m,V.dist(P[ks[i]],P[ks[j]]));return m||1};
  const lineP=(a,b)=>{const r=L(a,b);return G(r)?r:null};
  const bind=(id,pt,...recs)=>{if(!has(id))put(id,pt);for(const r of recs)if(r){r.pts.add(id);r.draw=true}};
  const triOf=v=>tris.find(t=>t.pts.includes(v))||tris[0]||null;
  const near=(p,q)=>V.dist(p,q)<1e-6*Math.max(1,refLen());
  const segsOf=str=>names(str).filter(n=>pts(n).length===2);
  const lineHas=(r,id)=>{const g=G(r);return g&&has(id)&&Math.abs(V.cr(g.d,V.sub(P[id],g.p)))<1e-6*Math.max(1,refLen())};
  const sentEnd=i=>{const m=/[.;]/.exec(s.slice(i));return m?i+m.index:s.length};
  const sepIds=(arr)=>arr.filter(n=>pts(n).length===1).map(n=>pts(n)[0]);
  const circForId=cid=>cid?circleAt(cid):(circles[0]||null);
  function getCircle(cid){ // đường tròn tâm cid, nếu chưa có thì chờ
    const c=circForId(cid);return c}

  /* --- đường kính --- */
  function doDiam(d,cid){
    const cc=cid?circleAt(cid):null;
    const onC=circles.find(o=>has(d[0])&&Math.abs(V.dist(o.c,P[d[0]])-o.r)<1e-6*Math.max(1,o.r))||null;
    const c=cc||onC;
    if(has(d[0])&&has(d[1])){
      if(!circles.length&&!tris.length&&!quads.length){diamCircle(d[0],d[1],cid);return true}
      side(d[0],d[1]);return true}
    if(c){
      if(has(d[0])){put(d[1],V.sub(V.mul(c.c,2),P[d[0]]));side(d[0],d[1]);return true}
      if(has(d[1])){put(d[0],V.sub(V.mul(c.c,2),P[d[1]]));side(d[0],d[1]);return true}
      const a=Math.PI*0.82;put(d[0],V.polar(c.c,c.r,a));put(d[1],V.polar(c.c,c.r,a+Math.PI));side(d[0],d[1]);auto.add('diam');return true}
    if(!circles.length&&!tris.length&&!quads.length){diamCircle(d[0],d[1],cid);auto.add('diam');return true}
    return null;
  }
  for(const m of s.matchAll(R('@ la duong kinh(?: cua duong tron @)?'))){
    const d=pts(m[1]);if(d.length!==2)continue;const cid=m[2]?pts(m[2])[0]:null;d.forEach(x=>diamIds.add(x));
    T.push({i:m.index,tag:'diam',f:()=>doDiam(d,cid)});
  }
  for(const m of s.matchAll(R('(?:@ )?(?:(?:ke|ve|co|la) )?duong kinh @(?: cua duong tron @)?'))){
    const d=pts(m[2]);if(d.length!==2)continue;d.forEach(x=>diamIds.add(x));
    const c0=m[1]&&pts(m[1]).length===1?pts(m[1])[0]:null;const cid=m[3]?pts(m[3])[0]:(c0&&(regd.has(c0)||circleAt(c0))?c0:null);
    T.push({i:m.index,tag:'diam',f:()=>doDiam(d,cid)});
  }

  /* --- trung điểm, chân đường cao, tỉ lệ --- */
  for(const m of s.matchAll(R('# (?:lan luot )?(?:la )?trung diem (?:cua )?(?:cac |hai )?(?:canh |doan |day )?&'))){
    const ids=sepIds(names(m[1])),sg=segsOf(m[2]);
    if(!ids.length||!sg.length)continue;
    ids.forEach((id,k)=>{const sp=pts(sg[Math.min(k,sg.length-1)]);
      T.push({i:m.index,tag:'mid',f:()=>{
        if(has(id)){const r=L(sp[0],sp[1]);if(lineHas(r,id))r.pts.add(id);return true}
        if(!has(sp[0])||!has(sp[1]))return null;
        const r=L(sp[0],sp[1]);bind(id,V.lerp(P[sp[0]],P[sp[1]],.5),r);
        ticks.push({a:sp[0],b:id,n:1},{a:id,b:sp[1],n:1});return true}})});
  }
  function footTask(vtx,fid,U,W,seg){
    return ()=>{
      if(!has(vtx)||!has(U)||!has(W))return null;
      const r=L(U,W),f=has(fid)?P[fid]:footOf(P[vtx],P[U],P[W]);
      bind(fid,f,r);if(seg)side(vtx,fid);
      const d1=V.sub(P[vtx],f);
      const far=V.dist(f,P[U])>V.dist(f,P[W])?U:W;
      if(V.len(V.sub(f,P[far]))>1e-9&&V.len(d1)>1e-9)addRight(f,d1,V.sub(P[far],f));
      return true};
  }
  const altNames=(list,triNm,H,idx)=>{
    const nm=segsOf(list);if(!nm.length)return;
    const tn=triNm?pts(triNm):null;
    const feet=[];
    nm.forEach(n=>{const [X,Y]=pts(n);
      T.push({i:idx,tag:'alt',f:()=>{
        const tri=tn&&tn.length===3&&tn.every(has)?{pts:tn}:triOf(X);if(!tri)return null;
        if(!tri.pts.includes(X)||!tri.pts.every(has))return null;
        const [U,W]=tri.pts.filter(v=>v!==X);
        const ok=footTask(X,Y,U,W,true)();if(ok)feet.push([X,Y]);return ok}})});
    if(H&&pts(H).length===1){const h=pts(H)[0];
      T.push({i:idx,tag:'orth',f:()=>{
        if(feet.length<Math.min(2,nm.length))return null;
        if(has(h)){return true}
        const g1=G(L(feet[0][0],feet[0][1])),g2=G(L(feet[1][0],feet[1][1]));
        if(!g1||!g2)return null;const x=llInter(g1.p,g1.d,g2.p,g2.d);if(!x)return null;
        put(h,x);for(const [a,b] of feet){const r=L(a,b);r.pts.add(h)}return true}})}
  };
  for(const m of s.matchAll(R('duong cao #(?: cua tam giac @)?(?: (?:cat nhau|giao nhau|dong quy) (?:tai|o) @)?')))altNames(m[1],m[2],m[3],m.index);
  for(const m of s.matchAll(R('# (?:deu )?la (?:cac |hai |ba )?duong cao(?: cua tam giac @)?(?: (?:cat nhau|giao nhau|dong quy) (?:tai|o) @)?')))altNames(m[1],m[2],m[3],m.index);
  // chân các đường cao: D, E, F lần lượt là chân đường cao kẻ từ A, B, C
  for(const m of s.matchAll(R('# (?:lan luot )?la chan (?:cac )?(?:duong cao|duong vuong goc) (?:ke |ha )?(?:tu )?#'))){
    const ids=sepIds(names(m[1])),vs=sepIds(names(m[2]));
    ids.forEach((id,k)=>{const v=vs[k];if(!v)return;
      T.push({i:m.index,tag:'foot',f:()=>{const tri=triOf(v);if(!tri||!tri.pts.every(has))return null;const [U,W]=tri.pts.filter(x=>x!==v);return footTask(v,id,U,W,true)()}})});
  }
  for(const m of s.matchAll(R('chan duong cao (?:ke )?(?:tu )?@ (?:xuong |len )?(?:canh )?(?:@ )?la @'))){
    const v=pts(m[1])[0],id=pts(m[3])[0];if(pts(m[1]).length!==1||pts(m[3]).length!==1)continue;
    T.push({i:m.index,tag:'foot',f:()=>{const tri=triOf(v);if(!tri||!tri.pts.every(has))return null;const [U,W]=tri.pts.filter(x=>x!==v);return footTask(v,id,U,W,true)()}});
  }
  for(const m of s.matchAll(R('@ la hinh chieu (?:vuong goc )?cua @ (?:len|tren|xuong) (?:duong thang |canh |doan )?@'))){
    const f=pts(m[1]),v=pts(m[2]),l=pts(m[3]);if(f.length!==1||v.length!==1||l.length!==2)continue;
    T.push({i:m.index,tag:'foot',f:footTask(v[0],f[0],l[0],l[1],true)});
  }
  for(const m of s.matchAll(R('tu @ (?:ke|ha|dung|ve) (?:duong thang )?(?:vuong goc|duong cao) (?:voi |xuong )?(?:duong thang |canh |doan )?@[^.;]{0,25}?(?:tai|o) (?:diem )?@'))){
    const v=pts(m[1]),l=pts(m[2]),f=pts(m[3]);if(v.length!==1||l.length!==2||f.length!==1)continue;
    T.push({i:m.index,tag:'foot',f:footTask(v[0],f[0],l[0],l[1],true)});
  }
  for(const m of s.matchAll(R('(?:duong thang )?@ la truc tam (?:cua )?(?:tam giac )?@|truc tam @(?: cua tam giac @)?'))){
    const h=pts(m[1]||m[3])[0],tp=pts(m[2]||m[4]||'');if(pts(m[1]||m[3]).length!==1||tp.length!==3)continue;
    T.push({i:m.index,tag:'orth0',f:()=>{if(!tp.every(has))return null;if(has(h))return true;
      const [A,B,C]=tp,o=circum(P[A],P[B],P[C]);if(!o)return false;
      put(h,V.sub(V.add(V.add(P[A],P[B]),P[C]),V.mul(o.c,2)));return true}});
  }
  // trọng tâm, trung tuyến
  for(const m of s.matchAll(R('@ la trong tam (?:cua )?(?:tam giac )?@|trong tam @(?: cua tam giac @)?'))){
    const g=pts(m[1]||m[3]),tp=pts(m[2]||m[4]||'');if(g.length!==1||tp.length!==3)continue;
    T.push({i:m.index,tag:'cent',f:()=>{if(!tp.every(has))return null;if(has(g[0]))return true;
      put(g[0],V.mul(V.add(V.add(P[tp[0]],P[tp[1]]),P[tp[2]]),1/3));return true}});
  }
  for(const m of s.matchAll(R('(?:duong )?trung tuyen #(?: cua tam giac @)?(?: (?:cat nhau|giao nhau) (?:tai|o) @)?|# (?:deu )?la (?:cac |hai |ba )?(?:duong )?trung tuyen(?: cua tam giac @)?(?: (?:cat nhau|giao nhau) (?:tai|o) @)?'))){
    const lst=m[1]||m[4],gid=m[3]||m[6],nm=segsOf(lst),mids=[];
    nm.forEach(n=>{const [X,M]=pts(n);
      T.push({i:m.index,tag:'median',f:()=>{const tri=triOf(X);if(!tri||!tri.pts.every(has))return null;
        const [U,W]=tri.pts.filter(v=>v!==X);if(!has(M)){const r=L(U,W);bind(M,V.lerp(P[U],P[W],.5),r);ticks.push({a:U,b:M,n:1},{a:M,b:W,n:1})}
        side(X,M);mids.push([X,M]);return true}})});
    if(gid&&pts(gid).length===1)T.push({i:m.index,tag:'cent',f:()=>{if(mids.length<Math.min(2,nm.length))return null;if(has(gid))return true;
      const g1=G(L(...mids[0])),g2=G(L(...mids[1]));if(!g1||!g2)return null;const x=llInter(g1.p,g1.d,g2.p,g2.d);if(!x)return null;
      put(gid,x);for(const [a,b] of mids)L(a,b).pts.add(gid);return true}});
  }
  // vuông góc
  function perpTask(X1,X2,U,W,Z,idx){
    const run=()=>{
      const rUW=L(U,W),rX=L(X1,X2);
      const fin=(f)=>{const far=V.dist(f,P[U])>V.dist(f,P[W])?U:W;const other=near(P[X1],f)?X2:X1;
        side(X1,X2);rUW.pts.add(Z&&has(Z)?Z:'');rUW.pts.delete('');
        if(V.len(V.sub(P[other],f))>1e-9&&V.len(V.sub(P[far],f))>1e-9)addRight(f,V.sub(P[other],f),V.sub(P[far],f))};
      if(Z&&(Z===X1||Z===X2)){const o=Z===X1?X2:X1;if(!has(o)||!has(U)||!has(W))return null;
        const f=has(Z)?P[Z]:footOf(P[o],P[U],P[W]);bind(Z,f,rUW);fin(f);return true}
      if(Z&&(Z===U||Z===W))return perpTask(U,W,X1,X2,Z,idx)();
      if(!has(U)||!has(W)){ // UW chưa biết
        if(has(X1)&&has(X2)&&(has(U)||has(W)))return null;return null}
      if(Z){ // Z nằm trên cả hai
        if(has(X1)&&has(X2)){const g=G(rX),h=G(rUW);const x=llInter(g.p,g.d,h.p,h.d);if(x){bind(Z,x,rX,rUW);fin(x)}return true}
        let zz=has(Z)?P[Z]:null;
        if(!zz&&(has(X1)||has(X2))){const q=has(X1)?X1:X2;zz=footOf(P[q],P[U],P[W])}
        if(!zz){const lc=circles.find(c=>c.diam&&((c.diam[0]===U&&c.diam[1]===W)||(c.diam[0]===W&&c.diam[1]===U)))||circles[0];
          const t=0.34;zz=V.lerp(P[U],P[W],t);auto.add(Z)}
        bind(Z,zz,rUW);
        const nrm=V.perp(V.unit(V.sub(P[W],P[U])));
        const c=circles.find(o=>Math.abs(V.cr(V.unit(V.sub(P[W],P[U])),V.sub(o.c,P[U])))<1e-6&&V.dist(o.c,zz)<o.r)||null;
        let h=c?Math.sqrt(Math.max(c.r*c.r-V.dist(c.c,zz)**2,0)):V.dist(P[U],P[W])*0.28;
        if(!has(X1)&&!has(X2)){put(X1,V.add(zz,V.mul(nrm,h)));put(X2,V.sub(zz,V.mul(nrm,h)));}
        else{const q=has(X1)?X1:X2,o=has(X1)?X2:X1;put(o,V.add(zz,V.mul(V.sub(zz,P[q]),c?1:0.8)));if(c){const dd=V.sub(zz,P[q]);put(o,V.add(zz,dd))}}
        rX.pts.add(Z);side(X1,X2);rX.pts.add(X1);rX.pts.add(X2);
        addRight(zz,nrm,V.sub(P[W],zz));
        ticks.push();return true}
      // không có Z: điểm chưa biết là chân
      if(has(X1)&&has(X2)){const g=G(rX),h=G(rUW);if(g&&h){const x=llInter(g.p,g.d,h.p,h.d);if(x){fin(x)}}return true}
      const q=has(X1)?X1:has(X2)?X2:null;if(!q)return null;const o=q===X1?X2:X1;
      const f=footOf(P[q],P[U],P[W]);bind(o,f,rUW);fin(f);return true;
    };return run}
  for(const m of s.matchAll(R('(?:duong thang |doan |day |tia )?@ vuong goc (?:voi )?(?:duong thang |doan |canh |day |tia )?@(?: (?:tai|o) (?:diem )?@)?'))){
    const a=pts(m[1]),b=pts(m[2]),z=m[3]&&pts(m[3]).length===1?pts(m[3])[0]:null;
    if(a.length!==2||b.length!==2)continue;
    T.push({i:m.index,tag:'perp',f:perpTask(a[0],a[1],b[0],b[1],z,m.index)});
  }

  /* --- đường thẳng cắt nhau --- */
  function putTargets(ts,xs,recs){ // xs: các điểm cắt (đã sắp theo thứ tự), ts: tên cần gán
    const free=xs.filter(x=>!Object.keys(P).some(k=>near(P[k],x)));
    let fi=0;
    for(const id of ts){
      if(has(id)){for(const r of recs)if(r&&lineHas(r,id))r.pts.add(id);continue}
      if(fi>=free.length)continue;bind(id,free[fi++],...recs)}
    for(const r of recs)if(r)r.draw=true;
    return true}
  function resolveObj(nm){
    const p=pts(nm);
    if(p.length===2)return {k:'line',r:L(p[0],p[1])};
    if(p.length===1){const c=circleAt(p[0]);if(c)return {k:'circ',c};return {k:'wait',id:p[0]}}
    return null}
  function cutTask(n1,n2,ts,pre1){
    return ()=>{
      let o1=pre1?pre1():resolveObj(n1),o2=resolveObj(n2);if(o1===null&&pre1)return null;if(!o1||!o2)return false;
      if(o1.k==='wait'||o2.k==='wait'){const id=(o1.k==='wait'?o1:o2).id;return regd.has(id)?null:false}
      if(o1.k==='circ'&&o2.k==='line')[o1,o2]=[o2,o1];
      if(o1.k==='line'&&o2.k==='line'){
        const g1=G(o1.r),g2=G(o2.r);if(!g1||!g2)return null;
        if(ts.every(has)){return putTargets(ts,[],[o1.r,o2.r])}
        const x=llInter(g1.p,g1.d,g2.p,g2.d);if(!x){warns.add('Hai đường thẳng '+n1+' và '+n2+' song song, không cắt nhau.');return false}
        return putTargets(ts.slice(0,1),[x],[o1.r,o2.r])}
      if(o1.k==='line'&&o2.k==='circ'){
        const g=G(o1.r);if(!g)return null;const xs=lcInter(g.p,g.d,o2.c.c,o2.c.r);if(!xs.length){warns.add('Đường thẳng '+n1+' không cắt đường tròn.');return false}
        const sorted=xs.sort((a,b)=>a.t-b.t).map(x=>x.p);
        const known=sorted.filter(x=>Object.keys(P).some(k=>near(P[k],x)));
        let cand=sorted;
        if(ts.length===1&&known.length===0&&sorted.length===2){ // chọn giao điểm xa điểm đầu của đường thẳng
          const base=has(o1.r.a)?P[o1.r.a]:g.p;cand=sorted.sort((a,b)=>V.dist(b,base)-V.dist(a,base)).slice(0,1)}
        return putTargets(ts,cand,[o1.r])}
      if(o1.k==='circ'&&o2.k==='circ'){
        const xs=ccInter(o1.c.c,o1.c.r,o2.c.c,o2.c.r);if(!xs.length){warns.add('Hai đường tròn không cắt nhau.');return false}
        const a=xs.slice().sort((p,q)=>q[1]-p[1]);return putTargets(ts,a,[])}
      return false}}
  const objWord='(?:duong thang |tia |doan |day |tiep tuyen |duong cao |duong cheo |trung tuyen |phan giac )?';
  const tgtWord='(?:tai|o) (?:diem )?(?:thu hai |thu 2 )?';
  for(const m of s.matchAll(R(objWord+'@ (?:cat|giao voi) (?:lai )?(?:'+objWord+'|duong tron )@ '+tgtWord+'#'))){
    const ts=sepIds(names(m[3]));T.push({i:m.index,tag:'cut',f:cutTask(m[1],m[2],ts)});
  }
  // cắt nhau tại (hai hoặc nhiều đường)
  for(const m of s.matchAll(R(objWord+'# (?:cat nhau|giao nhau|dong quy) '+tgtWord+'@'))){
    const ln=segsOf(m[1]),id=pts(m[2])[0];if(ln.length<2||pts(m[2]).length!==1)continue;
    T.push({i:m.index,tag:'cutn',f:()=>{
      const rs=ln.map(n=>L(...pts(n)));
      if(has(id)){for(const r of rs)if(lineHas(r,id))r.pts.add(id);rs.forEach(r=>r.draw=true);return true}
      const gs=rs.map(G);if(gs.some(g=>!g))return null;
      const x=llInter(gs[0].p,gs[0].d,gs[1].p,gs[1].d);if(!x){warns.add('Hai đường '+ln[0]+' và '+ln[1]+' song song.');return false}
      bind(id,x,...rs.filter(r=>lineHas(r,id)||true));return true}});
  }
  // giao điểm của ... và ...
  for(const m of s.matchAll(R('@ la giao diem (?:cua )?(?:hai |ba )?(?:duong thang |doan |tia |duong cao |duong cheo |tiep tuyen |duong tron |day )?@ (?:va|voi) (?:duong thang |doan |tia |duong tron |day )?@'))){
    const id=pts(m[1]);if(id.length!==1)continue;T.push({i:m.index,tag:'cut',f:cutTask(m[2],m[3],[id[0]])});
  }

  /* --- điểm thuộc đoạn, trung điểm cung, điểm trên cung --- */
  const memb=new Map(),ratio=new Map();
  const memRe=R('# (?:la (?:diem )?)?(?:(?:nam|di dong|bat ky|bat ki|co dinh|duoc lay) )*(?:thuoc|tren) (?:canh |doan |tia |duong thang |duong cao |duong kinh |ban kinh |day |duong trung tuyen |trung tuyen )?&');
  const memAdd=(id,sg,idx)=>{
    if(!memb.has(id))memb.set(id,[]);memb.get(id).push(sg);
    T.push({i:idx,tag:'mem',f:()=>{if(!has(id))return null;const r=L(sg[0],sg[1]);if(has(sg[0])&&has(sg[1])&&lineHas(r,id))r.pts.add(id);return true}});
    lazyT(idx,'memp',()=>{
      if(has(id))return true;if(!has(sg[0])||!has(sg[1]))return null;
      const r=L(sg[0],sg[1]);let t=ratio.has(id)?ratio.get(id):null;
      if(t==null){const cands=[.4,.66,.22,.82,.55];const used=[...r.pts].filter(k=>has(k)).map(k=>V.dot(V.sub(P[k],P[sg[0]]),udir(sg[0],sg[1]))/V.dist(P[sg[0]],P[sg[1]]));
        t=cands.find(c=>used.every(u=>Math.abs(u-c)>.12));if(t==null)t=.5}
      bind(id,V.lerp(P[sg[0]],P[sg[1]],t),r);auto.add(id);return true});
  };
  for(const m of s.matchAll(memRe)){
    const ids=sepIds(names(m[1])),sg=segsOf(m[2]);if(!ids.length||!sg.length)continue;
    const all2=names(m[2]).filter(n=>pts(n).length===1);if(all2.length&&!sg.length)continue;
    ids.forEach((id,k)=>memAdd(id,pts(sg[Math.min(k,sg.length-1)]),m.index));
  }
  for(const m of s.matchAll(R('# (?:nam )?giua @ va @'))){
    const ids=sepIds(names(m[1])),a=pts(m[2]),b=pts(m[3]);if(ids.length!==1||a.length!==1||b.length!==1)continue;memAdd(ids[0],[a[0],b[0]],m.index)}
  for(const m of s.matchAll(R('@ = (\\d+(?:\\.\\d+)?|\\d+/\\d+) ?\\*? ?@'))){
    const p=pts(m[1]),q=pts(m[3]);if(p.length!==2||q.length!==2)continue;const k=numOf(m[2]);if(!(k>0))continue;
    T.push({i:m.index,tag:'ratio',f:()=>{
      if(p[0]===q[0]&&!has(p[1])){if(!has(p[0])||!has(q[1]))return null;const r=L(p[0],q[1]);bind(p[1],V.lerp(P[p[0]],P[q[1]],k),r);return true}
      const qq=q[1]===p[1]?[q[1],q[0]]:q;
      if(p[1]===qq[0]&&!has(p[1])){if(!has(p[0])||!has(qq[1]))return null;const r=L(p[0],qq[1]);bind(p[1],V.lerp(P[p[0]],P[qq[1]],k/(k+1)),r);return true}
      return true}});
    if(p[0]===q[0]&&q[1]!==p[1]){if(k<=1)ratio.set(p[1],k)}
  }
  // đặt tỉ lệ sớm cho điểm thuộc đoạn khi đề cho AD = k AB
  for(const m of s.matchAll(R('@ = (\\d+(?:\\.\\d+)?|\\d+/\\d+) ?\\*? ?@'))){
    const p=pts(m[1]),q=pts(m[3]);if(p.length!==2||q.length!==2)continue;const k=numOf(m[2]);
    if(p[1]===q[0]&&p[0]!==q[1])ratio.set(p[1],k/(k+1));
  }
  for(const m of s.matchAll(R('# (?:la (?:mot )?diem )?(?:di dong |bat ky |nam |bat ki )*(?:thuoc|tren) cung (nho |lon )?@(?: cua (?:duong tron )?@)?'))){
    const ids=sepIds(names(m[1])),ab=pts(m[3]);if(!ids.length||ab.length!==2)continue;const big=(m[2]||'').trim()==='lon';
    ids.forEach((id,k)=>T.push({i:m.index,tag:'onarc',f:()=>{
      if(has(id))return true;if(!has(ab[0])||!has(ab[1]))return null;
      const c=(m[4]?circleAt(pts(m[4])[0]):null)||circleOn(ab[0]);if(!c)return null;
      const a0=V.ang(c.c,P[ab[0]]);let d=norm(V.ang(c.c,P[ab[1]])-a0);let start=a0,span=d;
      if(big===(d<Math.PI)){start=a0+d;span=TAU-d}
      const fr=[.5,.3,.7,.4][k%4];put(id,V.polar(c.c,c.r,start+span*fr));auto.add(id);return true}}));
  }

  /* --- đối xứng --- */
  for(const m of s.matchAll(R('@ (?:la )?(?:diem )?doi xung (?:voi |cua )?@ qua (?:duong thang |tam |diem )?@'))){
    const n=pts(m[1]),o=pts(m[2]),ax=pts(m[3]);if(n.length!==1||o.length!==1||!ax.length||ax.length>2)continue;
    T.push({i:m.index,tag:'sym',f:()=>{
      if(has(n[0]))return true;if(!has(o[0]))return null;
      if(ax.length===1){if(!has(ax[0]))return null;put(n[0],V.sub(V.mul(P[ax[0]],2),P[o[0]]));return true}
      if(!has(ax[0])||!has(ax[1]))return null;const f=footOf(P[o[0]],P[ax[0]],P[ax[1]]);put(n[0],V.sub(V.mul(f,2),P[o[0]]));return true}});
  }

  /* --- song song / vuông góc đi qua một điểm --- */
  const cutPairs=(from)=>{ // đọc "cắt X tại D" / "cắt X, Y lần lượt tại D, E" sau mệnh đề
    const seg=s.slice(from,Math.min(sentEnd(from),from+160)),out=[];
    for(const q of seg.matchAll(R('cat (?:cac |hai )?(?:duong thang |canh |doan |tia |day )?# (?:lan luot )?(?:tai|o) (?:diem )?#'))){
      const a=names(q[1]),b=names(q[2]);a.forEach((x,k)=>{if(b[k])out.push([x,b[k]])})}
    return out};
  for(const m of s.matchAll(R('(?:qua|tu) (?:diem )?@[^.;]{0,30}?(song song|vuong goc) (?:voi )?(?:duong thang |canh |doan )?@'))){
    const o=pts(m[1]),l=pts(m[3]);if(o.length!==1||l.length!==2)continue;const perp=m[2]==='vuong goc';
    const pairs=cutPairs(m.index+m[0].length);
    const ref=L(o[0],'~l'+m.index);
    T.push({i:m.index,tag:'thru',f:()=>{
      if(!has(o[0])||!has(l[0])||!has(l[1]))return null;
      let d=udir(l[0],l[1]);if(perp)d=V.perp(d);ref.geom={p:P[o[0]],d};ref.pts.add(o[0]);ref.draw=true;ref.ext=0.18;
      const base=L(l[0],l[1]);
      for(const [ln,pt] of pairs){const p2=pts(ln),ids=pts(pt);if(p2.length!==2||ids.length!==1)continue;
        const r2=L(p2[0],p2[1]),g2=G(r2);if(!g2)return null;
        const x=llInter(ref.geom.p,d,g2.p,g2.d);if(!x)continue;bind(ids[0],x,ref,r2)}
      if(perp&&has(l[0])){const f=llInter(ref.geom.p,d,P[l[0]],udir(l[0],l[1]));if(f)addRight(f,V.sub(P[o[0]],f),V.sub(P[l[1]],f))}
      return true}});
  }
  for(const m of s.matchAll(R('(?:duong thang |doan |day )?@ song song (?:voi )?(?:duong thang |canh |doan |day )?@'))){
    const a=pts(m[1]),b=pts(m[2]);if(a.length!==2||b.length!==2)continue;
    T.push({i:m.index,tag:'par',f:()=>{
      if(!has(b[0])||!has(b[1]))return null;
      const d=udir(b[0],b[1]);
      if(has(a[0])&&has(a[1])){side(a[0],a[1]);return true}
      const q=has(a[0])?a[0]:has(a[1])?a[1]:null;
      if(!q)return null;const u=q===a[0]?a[1]:a[0];
      const ms=memb.get(u);
      if(ms&&ms.length){for(const sg of ms){if(!has(sg[0])||!has(sg[1]))continue;const r=L(sg[0],sg[1]),g=G(r);
        const x=llInter(P[q],d,g.p,g.d);if(x){bind(u,x,r);side(a[0],a[1]);return true}}return null}
      const mem2=memb.get(q);
      put(u,V.add(P[q],V.mul(d,V.dist(P[b[0]],P[b[1]])*0.6)));side(a[0],a[1]);auto.add(u);return true}});
  }

  /* --- phân giác --- */
  function bisTask(vtx,X,Z,D,lineT,circT,idx){
    return ()=>{
      let v=vtx,arms=[X,Z];
      if(!arms[0]){const tri=triOf(v);if(!tri)return null;arms=tri.pts.filter(q=>q!==v)}
      if(!has(v)||!arms.every(has))return null;
      const e1=V.unit(V.sub(P[arms[0]],P[v])),e2=V.unit(V.sub(P[arms[1]],P[v])),d=V.unit(V.add(e1,e2));
      const rb=D?L(v,D):null;
      if(D&&!has(D)){const g=lineT?G(L(...pts(lineT))):null;const lA=L(arms[0],arms[1]),gA=G(lA);
        let x=null;const gg=g||gA;if(gg)x=llInter(P[v],d,gg.p,gg.d);
        if(!x)return null;bind(D,x,rb,lineT?L(...pts(lineT)):lA)}
      if(D&&rb){rb.draw=true;rb.pts.add(D)}
      angs.push({v:P[v].slice(),a:P[arms[0]].slice(),b:V.add(P[v],d),n:1,eq:true},{v:P[v].slice(),a:V.add(P[v],d),b:P[arms[1]].slice(),n:1,eq:true});
      if(circT){const c=circleAt(circT.c)||circleOn(v);if(c){const xs=lcInter(P[v],d,c.c,c.r).filter(q=>!near(q.p,P[v]));if(xs.length&&circT.id){const r=D?rb:L(v,circT.id);bind(circT.id,xs[xs.length-1].p,r);r.draw=true}}}
      return true}}
  const bisFollow=(from)=>{const seg=s.slice(from,Math.min(sentEnd(from),from+120));let lineT=null,circT=null,D=null;
    const q1=R('cat (?:canh |doan |duong thang )?@ (?:tai|o) (?:diem )?@').exec(seg);
    if(q1&&pts(q1[1]).length===2){lineT=q1[1];D=pts(q1[2])[0]}
    for(const q2 of seg.matchAll(R('cat (?:lai )?(?:duong tron )?(?:@ )?(?:tai|o) (?:diem )?(?:thu hai )?@'))){
      const a=q2[1]?pts(q2[1]):[];if(a.length===1&&pts(q2[2]).length===1){circT={c:a[0],id:pts(q2[2])[0]};break}}
    if(!circT){const q3=R('cat (?:lai )?duong tron (?:tai|o) (?:diem )?(?:thu hai )?@').exec(seg);if(q3)circT={c:null,id:pts(q3[1])[0]}}
    return {lineT,circT,D}};
  for(const m of s.matchAll(R('@ la (?:duong |tia )?phan giac (?:trong )?(?:cua )?(?:goc )?@'))){
    const a=pts(m[1]),g=pts(m[2]);if(a.length!==2||(g.length!==1&&g.length!==3))continue;
    const f=bisFollow(m.index+m[0].length);
    T.push({i:m.index,tag:'bis',f:bisTask(g.length===3?g[1]:g[0],g.length===3?g[0]:null,g.length===3?g[2]:null,a[1],f.lineT,f.circT,m.index)})}
  for(const m of s.matchAll(R('(?:duong |tia )?phan giac (?:trong )?(?:cua )?goc @'))){
    const g=pts(m[1]);if(g.length!==1&&g.length!==3)continue;const f=bisFollow(m.index+m[0].length);
    if(!f.D&&!f.circT)continue;
    T.push({i:m.index,tag:'bis',f:bisTask(g.length===3?g[1]:g[0],g.length===3?g[0]:null,g.length===3?g[2]:null,f.D,f.lineT,f.circT,m.index)})}
  for(const m of s.matchAll(R('(?:duong |tia )?phan giac (?:trong )?@(?! ?(?:cua )?goc)'))){
    const a=pts(m[1]);if(a.length!==2)continue;
    T.push({i:m.index,tag:'bis',f:bisTask(a[0],null,null,a[1],null,null,m.index)})}

  /* --- tiếp tuyến --- */
  function onCircId(id){return has(id)?circleOn(id):null}
  function tangentAt(c,id,nameLine){
    const rad=V.sub(P[id],c.c);const d=V.unit(V.perp(rad));
    const r=nameLine?L(nameLine[0],nameLine[1]):L(id,'~t'+id);
    r.geom={p:P[id].slice(),d};r.pts.add(id);r.draw=true;r.ext=0.3;
    addRight(P[id],rad.map(x=>-x),d);
    return r}
  const tanFollow=(from,rec,idx)=>{
    const prs=cutPairs(from);
    return ()=>{for(const [ln,pt] of prs){const p2=pts(ln),ids=pts(pt);if(!ids.length)continue;
      if(p2.length===2){const r2=L(p2[0],p2[1]),g2=G(r2);if(!g2)return null;const x=llInter(rec.geom.p,rec.geom.d,g2.p,g2.d);if(x)bind(ids[0],x,rec,r2)}
      else if(p2.length===1){const c2=circleAt(p2[0]);if(c2){const xs=lcInter(rec.geom.p,rec.geom.d,c2.c,c2.r);xs.forEach((q,k)=>{if(ids[k]&&!has(ids[k]))bind(ids[k],q.p,rec)})}}}
      return true}};
  for(const m of s.matchAll(R('tiep tuyen (?:chung )?(?:@ )?(?:cua (?:duong tron )?@ )?tai (?:diem )?@(?: cua (?:duong tron )?@)?'))){
    const nm=m[1]&&pts(m[1]).length===2?pts(m[1]):null,pt=pts(m[3]);if(pt.length!==1)continue;
    const cid=(m[2]?pts(m[2])[0]:null)||(m[4]?pts(m[4])[0]:null);
    const rec=nm?L(nm[0],nm[1]):L(pt[0],'~t'+m.index);
    const fol=tanFollow(m.index+m[0].length,rec,m.index);
    let made=false;
    T.push({i:m.index,tag:'tan',f:()=>{
      if(!made){if(!has(pt[0]))return null;const c=cid?circleAt(cid):circleOn(pt[0]);if(!c)return null;
        const rad=V.sub(P[pt[0]],c.c);const d=V.unit(V.perp(rad));rec.geom={p:P[pt[0]].slice(),d};rec.pts.add(pt[0]);rec.draw=true;rec.ext=0.3;
        addRight(P[pt[0]],V.mul(rad,-1),d);made=true}
      return fol()}});
  }
  // Ax, By là các tiếp tuyến (tia tiếp tuyến tại đầu mút)
  for(const m of s.matchAll(R('(?:cac |hai )?tiep tuyen #(?: (?:cua|voi) (?:nua )?(?:duong tron )?@)?'))){
    const nl=names(m[1]).filter(n=>pts(n).length===2);if(!nl.length)continue;const cid=m[2]?pts(m[2])[0]:null;
    // tiếp tuyến từ điểm ngoài: các tên có chung một chữ cái và các chữ còn lại thuộc đường tròn
    T.push({i:m.index,tag:'tanset',f:()=>{
      const pp=nl.map(n=>pts(n));
      const c=cid?circleAt(cid):(circles[0]||null);
      const common=pp.length>=2?pp[0].find(x=>pp.every(q=>q.includes(x))):null;
      if(common&&pp.length>=2){
        if(!c){return (cid&&regd.has(cid))||!cid&&regd.size?null:null}
        const oth=pp.map(q=>q.find(x=>x!==common));
        if(!has(common)){put(common,V.polar(c.c,c.r*2.1,0.35));auto.add(common)}
        const ts=tangentPts(c.c,c.r,P[common]);if(ts.length<2)return false;
        oth.forEach((o,k)=>{if(!has(o))put(o,ts[k%2]);side(common,o);const r=L(common,o);addRight(P[o],V.sub(c.c,P[o]),V.sub(P[common],P[o]));r.pts.add(o)});
        // nối tâm với tiếp điểm bằng nét đứt
        for(const o of oth){const r=side(circleCenterId(c)||'',o);if(r&&circleCenterId(c))r.dash=true}
        return true}
      for(const q of pp){ // một tên: Ax (A thuộc đường tròn) hoặc MA (M ngoài)
        const [X,Y]=q;
        if(!has(X)&&has(Y)&&c&&onCircId(Y)){ // tiếp tuyến từ điểm ngoài X đến tiếp điểm Y
          const ts=tangentPts(c.c,c.r,V.polar(c.c,c.r*2.1,.35));const k=ts.findIndex(p=>near(p,P[Y]));
          const M=V.polar(c.c,c.r*2.1,.35);const tp=P[Y];const dir=V.unit(V.perp(V.sub(tp,c.c)));
          const cand=[V.add(tp,V.mul(dir,c.r*1.55)),V.sub(tp,V.mul(dir,c.r*1.55))];put(X,cand[0]);side(X,Y);addRight(tp,V.sub(c.c,tp),V.sub(P[X],tp));continue}
        if(has(X)&&has(Y)&&c){side(X,Y);continue}
        if(has(X)&&!has(Y)&&c){
          const on=onCircId(X);
          if(on){const rad=V.sub(P[X],c.c);const d=V.unit(V.perp(rad));const sgn=(d[1]>=0?1:-1);
            const r=L(X,Y);r.geom={p:P[X].slice(),d};r.pts.add(X);put(Y,V.add(P[X],V.mul(d,sgn*c.r*1.35)));r.pts.add(Y);r.draw=true;r.ext=0.1;r.rayStart=X;addRight(P[X],V.mul(rad,-1),d);continue}
          // M ngoài đường tròn: một tiếp điểm
          const ts=tangentPts(c.c,c.r,P[X]);if(ts.length){put(Y,ts[0]);side(X,Y)}continue}
        if(!has(X)&&!has(Y))return null;
      }
      return pp.every(q=>q.every(has))?true:null}});
  }
  function circleCenterId(c){return c.id||null}
  // từ điểm M ngoài đường tròn kẻ hai tiếp tuyến MA, MB
  for(const m of s.matchAll(R('(?:tu )?(?:diem )?@ (?:nam ngoai (?:duong tron )?@? ?)?(?:ke|ve|dung)[^.;]{0,20}?(?:hai |cac )?tiep tuyen #(?:[^.;]{0,15}?(?:voi|den|toi|cua) (?:duong tron )?@)?'))){
    const M=pts(m[1]);if(M.length!==1)continue;const nl=names(m[3]).filter(n=>pts(n).length===2);if(!nl.length)continue;
    // gộp thành tên có chung điểm M (đã được tanset xử lý nếu có "tiep tuyen MA, MB")
  }
  // M ở ngoài (O)
  for(const m of s.matchAll(R('@ (?:la diem )?nam ngoai (?:duong tron )?@?'))){
    const M=pts(m[1]);if(M.length!==1)continue;const cid=m[2]?pts(m[2])[0]:null;
    lazyT(m.index,'outpt',()=>{if(has(M[0]))return true;const c=cid?circleAt(cid):circles[0];if(!c)return null;put(M[0],V.polar(c.c,c.r*2.1,.35));auto.add(M[0]);return true});
  }
  // cát tuyến MCD
  for(const m of s.matchAll(R('cat tuyen @(?: (?:cua|voi|den) (?:duong tron )?@)?'))){
    const q=pts(m[1]);if(q.length!==3)continue;const cid0=m[2]?pts(m[2])[0]:null;const cid=cid0&&(regd.has(cid0))?cid0:null;
    T.push({i:m.index,tag:'secant',f:()=>{
      const c=cid?circleAt(cid):circles[0];if(!c)return null;
      const [M,C,D]=q;if(has(C)&&has(D)){if(!has(M))return null;side(M,D);return true}
      if(!has(M)){put(M,V.polar(c.c,c.r*2.1,.35));auto.add(M)}
      const dm=V.dist(c.c,P[M]);const base=V.ang(P[M],c.c);const lim=Math.asin(Math.min(1,c.r/dm));
      const ang=base-lim*0.55;const dir=[Math.cos(ang),Math.sin(ang)];
      const xs=lcInter(P[M],dir,c.c,c.r);if(xs.length<2)return false;
      const r=L(M,D);put(C,xs[0].p);put(D,xs[1].p);r.pts.add(C);r.pts.add(M);r.draw=true;return true}});
  }
  // đường tròn đi qua ba điểm
  for(const m of s.matchAll(R('duong tron (?:tam )?@ (?:di qua|qua) (?:ba diem |cac diem |ca ba diem )?#'))){
    const cid=pts(m[1]);if(cid.length!==1)continue;const q=sepIds(names(m[2]));
    T.push({i:m.index,tag:'thr',f:()=>{
      if(circleAt(cid[0]))return true;if(q.length<3||!q.slice(0,3).every(has))return null;
      const o=circum(P[q[0]],P[q[1]],P[q[2]]);if(!o)return false;mkCircle(cid[0],o.c,o.r,{});return true}});
  }
  // tiếp tuyến với cạnh tại các điểm: (I) tiếp xúc BC, CA, AB lần lượt tại D, E, F
  for(const m of s.matchAll(R('duong tron @ (?:noi tiep (?:tam giac @ )?)?(?:co ba goc nhon )?tiep xuc (?:voi )?(?:cac )?(?:canh )?# (?:lan luot )?(?:tai|o) #'))){
    const cid=pts(m[1])[0],sg=segsOf(m[3]),ts=names(m[4]);if(pts(m[1]).length!==1)continue;
    T.push({i:m.index,tag:'tanpts',f:()=>{
      let c=circleAt(cid);
      if(!c){const tri=tris[0];if(!tri||!tri.pts.every(has))return null;c=makeIncircle(tri.pts,cid)}
      sg.forEach((n,k)=>{const q=pts(n),id=ts[k];if(!id||pts(id).length!==1||!has(q[0])||!has(q[1]))return;
        if(!has(id)){const f=footOf(c.c,P[q[0]],P[q[1]]);put(id,f)}L(q[0],q[1]).pts.add(id);
        const r=side(c.id||cid,id);r.dash=true;addRight(P[id],V.sub(c.c,P[id]),V.sub(P[q[0]],P[id]))});
      return true}});
  }
  function makeIncircle(tri,cid){
    const [A,B,C]=tri,a=V.dist(P[B],P[C]),b=V.dist(P[C],P[A]),c=V.dist(P[A],P[B]),p=a+b+c;
    const I=V.mul(V.add(V.add(V.mul(P[A],a),V.mul(P[B],b)),V.mul(P[C],c)),1/p);
    const r=Math.abs(V.cr(V.sub(P[B],P[A]),V.sub(P[C],P[A])))/p;
    const id=cid||'I';if(!has(id))put(id,I);return mkCircle(id,I,r,{incircle:tri})}
  for(const m of s.matchAll(R('@ la tam (?:cua )?duong tron noi tiep (?:tam giac )?@'))){
    const cid=pts(m[1]),tp=pts(m[2]);if(cid.length!==1||tp.length!==3)continue;
    T.push({i:m.index,tag:'incenter',f:()=>{if(!tp.every(has))return null;if(circleAt(cid[0]))return true;makeIncircle(tp,cid[0]);return true}});
  }
  // hai đường tròn tiếp xúc nhau
  for(const m of s.matchAll(R('(?:hai )?duong tron @ va (?:duong tron )?@ tiep xuc (ngoai |trong )?(?:nhau )?(?:tai )?@?'))){
    const o1=pts(m[1])[0],o2=pts(m[2])[0],pt=m[4]?pts(m[4])[0]:null,inn=(m[3]||'').trim()==='trong';
    T.push({i:m.index,tag:'tan2',f:()=>{
      if(circleAt(o1)&&circleAt(o2))return true;
      const r1=1,r2=inn?0.5:0.7;mkCircle(o1,[0,0],r1,{});mkCircle(o2,inn?[r1-r2,0]:[r1+r2,0],r2,{});if(pt)put(pt,[r1,0]);auto.add(o1);return true}});
  }
  for(const m of s.matchAll(R('(?:hai )?(?:duong tron )?@ va (?:duong tron )?@ cat nhau'))){
    for(const q of [m[1],m[2]]){if(pts(q).length!==1)continue;const id=pts(q)[0];if(!regd.has(id))regd.set(id,{r:null,semi:false,i:m.index})}}
  // đường tròn tâm O bán kính R / (O) cắt (O') tại A, B -> tạo đường tròn trễ
  for(const [cid,info] of regd){
    lazyT(info.i||0,'mkcirc',()=>{
      if(circleAt(cid))return true;
      // hai đường tròn cắt nhau: đặt lệch nhau
      const others=[...regd.keys()].filter(k=>k!==cid);
      const hasCut=new RegExp('duong tron \u27e6'+cid+'\u27e7 va (?:duong tron )?\u27e6[A-Z\']+\u27e7 cat nhau|\u27e6'+cid+'\u27e7 va \u27e6[A-Z\']+\u27e7 cat nhau').test(s)||/hai duong tron/.test(s);
      const k=circles.length;
      let c=[0,0],r=info.r?+info.r:1;
      if(k>0&&(hasCut||regd.size>1)){const c0=circles[0];c=[c0.c[0]+c0.r*1.15,c0.c[1]];r=info.r?+info.r:c0.r*0.9}
      if(info.semi){const o=mkCircle(cid,c,r,{});o.semi={side:1};return true}
      mkCircle(cid,c,r,{});return true});
  }
  // tam giác chưa có: nếu chỉ có đường tròn và điểm trên đường tròn thì không cần
  // vẽ nối
  for(const m of s.matchAll(R('(?:noi|ve|ke|keo dai) (?:doan thang |doan |duong thang |tia |day )?@(?: (?:voi|va) @)?'))){
    const a=pts(m[1]),b=m[2]?pts(m[2]):null;
    const pr=b&&a.length===1&&b.length===1?[a[0],b[0]]:a.length===2?a:null;if(!pr)continue;
    T.push({i:m.index,tag:'draw',f:()=>{if(!has(pr[0])||!has(pr[1]))return null;side(pr[0],pr[1]);return true}});
  }
  for(const m of s.matchAll(R('(?:duong cheo|doan thang|day cung|day) #'))){
    for(const n of segsOf(m[1])){const pr=pts(n);T.push({i:m.index,tag:'draw',f:()=>{if(!has(pr[0])||!has(pr[1]))return null;side(pr[0],pr[1]);return true}})}
  }
  // đường kính thứ hai / bán kính OA
  for(const m of s.matchAll(R('ban kinh @'))){
    const pr=pts(m[1]);if(pr.length!==2)continue;
    T.push({i:m.index,tag:'draw',f:()=>{if(!has(pr[0])||!has(pr[1]))return null;const r=side(pr[0],pr[1]);return true}});
  }


  // đường tròn đường kính BH cắt AB tại E
  for(const m of s.matchAll(R('duong tron duong kinh @ (?:cat|giao voi) (?:lai )?(?:canh |duong thang |doan |tia |day )?@ (?:tai|o) (?:diem )?(?:thu hai )?#'))){
    const d=pts(m[1]),ts=sepIds(names(m[3]));if(d.length!==2)continue;
    const find=()=>{if(!has(d[0])||!has(d[1]))return null;const c=circles.find(o=>o.diam&&((o.diam[0]===d[0]&&o.diam[1]===d[1])||(o.diam[0]===d[1]&&o.diam[1]===d[0])));
      if(c)return {k:'circ',c};const mid=V.lerp(P[d[0]],P[d[1]],.5);return {k:'circ',c:mkCircle(null,mid,V.dist(P[d[0]],P[d[1]])/2,{diam:[d[0],d[1]]})}};
    T.push({i:m.index,tag:'cut',f:cutTask('',m[2],ts,find)});
  }
  for(const m of s.matchAll(R('(?:hai )?(?:duong tron )?@ va (?:duong tron )?@ cat nhau (?:tai|o) (?:diem )?#'))){
    const ts=sepIds(names(m[3]));if(pts(m[1]).length!==1||pts(m[2]).length!==1)continue;
    T.push({i:m.index,tag:'cut',f:cutTask(m[1],m[2],ts)});
    for(const q of [m[1],m[2]]){const id=pts(q)[0];if(!regd.has(id))regd.set(id,{r:null,semi:false,i:m.index})}
  }
  // đường thẳng qua A cắt (O) tại C và (O') tại D
  for(const m of s.matchAll(R('qua @ cat (?:duong tron )?@ (?:tai|o) (?:diem )?@ va (?:cat )?(?:duong tron )?@ (?:tai|o) (?:diem )?@'))){
    const A=pts(m[1]);if(A.length!==1)continue;const ps=[[m[2],m[3]],[m[4],m[5]]];const rec=L(A[0],'~d'+m.index);
    T.push({i:m.index,tag:'thruA',f:()=>{
      if(!has(A[0]))return null;const cs=ps.map(([c])=>circleAt(pts(c)[0]));if(cs.some(c=>!c))return null;
      const d=[Math.cos(0.22),Math.sin(0.22)];rec.geom={p:P[A[0]].slice(),d};rec.pts.add(A[0]);rec.draw=true;rec.ext=0.12;
      ps.forEach(([c,t],k)=>{const id=pts(t)[0];if(has(id))return;const xs=lcInter(P[A[0]],d,cs[k].c,cs[k].r).filter(q=>!near(q.p,P[A[0]]));if(xs.length)bind(id,xs[0].p,rec)});return true}});
  }
  // AB = AC = 6
  for(const m of s.matchAll(R('@ = @ = (\\d+(?:\\.\\d+)?)'))){
    const a=pts(m[1]),b=pts(m[2]),v=+m[3];if(a.length===2&&b.length===2&&v>0){lens.set(a[0]+a[1],v);lens.set(a[1]+a[0],v);lens.set(b[0]+b[1],v);lens.set(b[1]+b[0],v);eqs.push([m[1],m[2]])}}

  // dây cung AB (có thể kèm độ dài)
  for(const m of s.matchAll(R('day (?:cung )?@'))){
    const ab=pts(m[1]);if(ab.length!==2)continue;
    T.push({i:m.index,tag:'chord',f:()=>{
      const c=circles[0];if(!c)return null;
      const [A,B]=ab;if(has(A)&&has(B)){side(A,B);return true}
      const len=lens.get(A+B)||lens.get(B+A);
      if(has(A)||has(B)){const q=has(A)?A:B,o=has(A)?B:A;const a0=V.ang(c.c,P[q]);const dl=len&&len<2*c.r?2*Math.asin(len/(2*c.r)):1.7;put(o,V.polar(c.c,c.r,a0-dl));side(A,B);return true}
      let L2=len&&len<2*c.r?len:c.r*1.5;const h=Math.sqrt(Math.max(c.r*c.r-L2*L2/4,0));
      put(A,[c.c[0]-L2/2,c.c[1]-h]);put(B,[c.c[0]+L2/2,c.c[1]-h]);side(A,B);auto.add('chord');return true}});
  }
  // tiếp tuyến chung của hai đường tròn
  for(const m of s.matchAll(R('tiep tuyen chung (ngoai |trong )?@'))){
    const bc=pts(m[2]);if(bc.length!==2)continue;
    T.push({i:m.index,tag:'comtan',f:()=>{
      if(circles.length<2)return null;const c1=circles[0],c2=circles[1];
      const d=V.dist(c1.c,c2.c),u=V.unit(V.sub(c2.c,c1.c)),pp=V.perp(u);
      const inner=(m[1]||'').trim()==='trong';
      const ct=inner?(c1.r+c2.r)/d:(c1.r-c2.r)/d;if(Math.abs(ct)>=1)return false;const st=Math.sqrt(1-ct*ct);
      let n=V.add(V.mul(u,ct),V.mul(pp,st));if(n[1]>0)n=V.add(V.mul(u,ct),V.mul(pp,-st));
      const B=V.add(c1.c,V.mul(n,c1.r)),C=inner?V.sub(c2.c,V.mul(n,c2.r)):V.add(c2.c,V.mul(n,c2.r));
      put(bc[0],B);put(bc[1],C);side(bc[0],bc[1]);
      addRight(B,V.sub(c1.c,B),V.sub(C,B));addRight(C,V.sub(c2.c,C),V.sub(B,C));return true}});
  }

  /* --- chạy bộ giải --- */
  T.sort((x,y)=>x.i-y.i);
  const runTask=t=>{
    let r;try{r=t.f()}catch(e){warns.add(e.message);t.done=true;return false}
    if(r===true){t.done=true;return true}
    if(r===false){t.done=true}
    return false};
  function pass(){let any=false,guard=0,prog=true;
    while(prog&&guard++<60){prog=false;for(const t of T){if(t.done||t.lazy)continue;if(runTask(t)){prog=true;any=true}}}
    return any}
  pass();
  for(let g=0;g<80;g++){
    let moved=false;
    for(const t of T){if(t.done||!t.lazy)continue;if(runTask(t)){moved=true;break}}
    if(!moved)break;pass();
  }
  for(const id of diamIds)diamDone.add(id);
  pass();
  // đánh dấu bằng nhau và hoàn thiện
  const done2=new Set();
  for(const [a,b] of eqs){const p=pts(a),q=pts(b);if(![...p,...q].every(has))continue;
    const k=[a,b].sort().join('=');if(done2.has(k))continue;done2.add(k);
    ticks.push({a:p[0],b:p[1],n:2},{a:q[0],b:q[1],n:2});side(p[0],p[1]);side(q[0],q[1])}
  for(const [nm,val] of angVal){const q=pts(nm);if(!q.every(has))continue;
    if(val===90)addRight(P[q[1]],V.sub(P[q[0]],P[q[1]]),V.sub(P[q[2]],P[q[1]]));
    else angs.push({v:P[q[1]].slice(),a:P[q[0]].slice(),b:P[q[2]].slice(),n:0,label:val+'°'})}
  for(const t of tris){if((t.kind==='right'||t.kind==='isoright')&&t.at&&t.pts.every(has)){
    const o=t.pts.filter(v=>v!==t.at);addRight(P[t.at],V.sub(P[o[0]],P[t.at]),V.sub(P[o[1]],P[t.at]))}
    if((t.kind==='iso'||t.kind==='equi'||t.kind==='isoright')&&t.pts.every(has)){
      const x=t.at||t.pts[0],o=t.pts.filter(v=>v!==x);ticks.push({a:x,b:o[0],n:1},{a:x,b:o[1],n:1});
      if(t.kind==='equi')ticks.push({a:o[0],b:o[1],n:1})}}
  for(const q of quads){if(!q.pts.every(has))continue;const [A,B,C,D]=q.pts;
    if(q.kind==='vuong'||q.kind==='chu nhat'){for(let i=0;i<4;i++){const a=q.pts[i],v=q.pts[(i+1)%4],b=q.pts[(i+2)%4];addRight(P[v],V.sub(P[a],P[v]),V.sub(P[b],P[v]))}}
    if(q.kind==='thang vuong'){addRight(P[A],V.sub(P[B],P[A]),V.sub(P[D],P[A]));addRight(P[D],V.sub(P[A],P[D]),V.sub(P[C],P[D]))}
    if(q.kind==='vuong'||q.kind==='thoi'){ticks.push({a:A,b:B,n:1},{a:B,b:C,n:1},{a:C,b:D,n:1},{a:D,b:A,n:1})}}
  // độ dài ghi trên cạnh
  const seenL=new Set();
  for(const [k,v] of lens){const a=k.length>=2?pts(k):[];if(a.length!==2)continue;const kk=[a[0],a[1]].sort().join('');if(seenL.has(kk))continue;seenL.add(kk);
    if(has(a[0])&&has(a[1])){segLabels.push({a:a[0],b:a[1],text:String(+v.toFixed(3))});side(a[0],a[1])}}
  // chỉ nhận lens sinh bởi đề: bỏ nhãn nếu cạnh không phải đoạn đã dựng theo số đo
  return finish();

  function finish(){
    const ref=refLen();
    const outP={};for(const k of Object.keys(P))if(k[0]!=='~'&&P[k]&&nf(P[k][0])&&nf(P[k][1]))outP[k]=P[k].slice();
    const outL=[];
    for(const r of lines.values()){
      if(!r.draw)continue;
      if(has(r.a))r.pts.add(r.a);if(has(r.b))r.pts.add(r.b);
      const g=G(r);if(!g)continue;
      const ps=[...r.pts].filter(k=>has(k)&&k[0]!=='~');
      if(ps.length<1)continue;
      const ts=ps.map(k=>V.dot(V.sub(P[k],g.p),g.d));
      let lo=Math.min(...ts),hi=Math.max(...ts);
      if(hi-lo<1e-9&&!r.ext)continue;
      const e=(r.ext||0)*ref;if(r.rayStart&&has(r.rayStart)){const t0=V.dot(V.sub(P[r.rayStart],g.p),g.d);hi+=e;lo=Math.min(lo,t0)}else{lo-=e;hi+=e}
      if(hi-lo<1e-9)continue;
      outL.push({a:V.add(g.p,V.mul(g.d,lo)),b:V.add(g.p,V.mul(g.d,hi)),dash:!!r.dash,ids:[r.a,r.b]});
    }
    const outC=circles.map(c=>{const o={c:c.c.slice(),r:c.r,id:c.id||null};
      if(c.semi&&c.diam&&has(c.diam[0])&&has(c.diam[1])){const n=V.perp(V.unit(V.sub(P[c.diam[1]],P[c.diam[0]])));
        const st=n[1]>=0?V.ang(c.c,P[c.diam[1]]):V.ang(c.c,P[c.diam[0]]);o.arc=[st,st+Math.PI]}
      else if(c.semi){o.arc=[0,Math.PI]}
      return o});
    const allK=[...all].filter(k=>has(k)||k!=='R');
    const cover=allK.filter(k=>has(k)).length;
    const missing=allK.filter(k=>!has(k)&&!/^[xyzt]$/.test(k));
    if(missing.length)warns.add('Chưa dựng được điểm: '+missing.join(', ')+' (đề thiếu dữ kiện hoặc chưa đọc được).');
    if(auto.size)notes.add('Vị trí các điểm tự do chỉ để minh họa, không phải số đo thật.');
    const named=[...all].filter(k=>has(k));
    const lab=Object.keys(outP).filter(k=>all.has(k)||/^[xyzt]$/.test(k));
    const scene={pts:outP,lines:outL,circles:outC,rights:rights.filter(r=>nf(r.p[0])),
      ticks:ticks.filter(t=>has(t.a)&&has(t.b)).map(t=>({a:P[t.a].slice(),b:P[t.b].slice(),n:t.n})),
      angs:angs.filter(a=>a.v.every(nf)),
      segs:segLabels.filter(l=>has(l.a)&&has(l.b)).map(l=>({a:P[l.a].slice(),b:P[l.b].slice(),text:l.text})),
      labels:lab,notes:[...notes],warns:[...warns]};
    return {scene,coverage:allK.length?cover/allK.length:0,total:allK.length,placed:cover,hasBase:!!(tris.length||circles.length||quads.length),warns:[...warns],notes:[...notes],P,T:T.map(t=>t.tag+':'+(t.done?'ok':'--')),all:[...all],s};
  }
}
return {paint,solve:setup,setup,prep,V,circum,footOf,llInter,lcInter,ccInter,tangentPts,names,pts,R};
})();


  const geomTypes=[
    ['Tam giác vuông','ABC','AB','AC'],
    ['Đường tròn','OA','OA'],
    ['Đường cao tam giác vuông','ABCH','BH','HC'],
    ['Dây cung và khoảng cách','OABH','OA','AB'],
    ['Tứ giác nội tiếp','ABCD','Góc ABC (°)'],
    ['Tiếp tuyến','OAM','OA','OM'],
    ['Hình quạt tròn','OAB','OA','Góc AOB (°)'],
    ['Hai dây vuông góc','ABCDM','MA','MB','MC'],
    ['Đường tròn nội tiếp tam giác vuông','ABCI','AB','AC'],
    ['Hình chữ nhật','ABCD','AB','BC'],
    ['Vẽ tự do',''],
    ['Đường cao · biết hai cạnh góc vuông','ABCH','AB','AC'],
    ['Đường cao · biết AB và cạnh huyền','ABCH','AB','BC'],
    ['Đường cao · biết AC và cạnh huyền','ABCH','AC','BC'],
    ['Tam giác biết ba cạnh','ABC','AB','AC','BC'],
    ['Tam giác và đường tròn ngoại tiếp','ABCO','AB','AC','BC'],
    ['Tam giác nhọn và ba đường cao','ABCDEFH','AB','AC','BC'],
    ['Ba đường cao và đường tròn ngoại tiếp','ABCDEFHO','AB','AC','BC'],
    ['Ba đường cao, trung điểm và đường kính','ABCDEFHOMK','AB','AC','BC'],
    ['Góc nội tiếp chắn đường kính','ABCO','AB','AC'],
    ['Góc nội tiếp chắn đường kính và đường cao','ABCOH','AB','AC'],
    ['Góc nội tiếp chắn đường kính (minh họa)','ABCO'],
    ['Góc nội tiếp và đường cao (minh họa)','ABCOH'],
    ['Dựng tự động (đọc đề)','']
  ];
  // @14 Vẽ hình, soạn bài và nhập đề
  // geoRead đọc dữ kiện từ chữ, geoPaint dựng hình trên canvas, geoTeacher quản lý công cụ chỉnh hình.
  // Ảnh chèn vào bài là PNG. Hình tương tác khi ôn tập nằm trong HH.
  // Sửa một ký tự thiếu, thừa, sai hoặc đảo chỗ khi từ còn lại của cụm hình học đã khớp.
  const geoPhrases=['TAM GIAC','DUONG TRON','DUONG KINH','BAN KINH','DUONG CAO','VUONG GOC',
    'VUONG TAI','TRUNG DIEM','TIEP TUYEN','GIAO DIEM','HINH CHIEU','NOI TIEP','SONG SONG','TRUNG TUYEN']
    .map(phrase=>phrase.split(' '));
  function geoSpelling(s,notes){
    const words=s.split(' ');
    function near(a,b){
      if(a.length<3||b.length<4||Math.abs(a.length-b.length)>1||!/^[A-Z01]+$/.test(a))return false;
      if(a===b)return true;
      let i=0;while(a[i]===b[i])i++;
      if(a.length!==b.length)return a.slice(i+(a.length>b.length?1:0))===b.slice(i+(b.length>a.length?1:0));
      return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
    }
    for(let i=0;i<words.length;i++){
      const a=words[i],b=words[i+1]||'';
      if(a.length<3||geoPhrases.some(([x,y])=>a===x&&b===y))continue;
      const match=geoPhrases.find(([x,y])=>x+y===a||(x===a&&near(b,y))||(b===y&&near(a,x)));
      if(!match)continue;
      if(match.join('')===a)words[i]=match.join(' ');
      else [words[i],words[i+1]]=match;
      notes.add('Đã hiệu chỉnh từ có thể bị quét sai. Hãy đối chiếu đề.');
    }
    return words.join(' ');
  }
  // Chỉ chuẩn hóa bản dùng để dựng hình. Không thay chữ, số hay LaTeX trong đề gốc.
  function geoInput(text,notes){
    let s=String(text).replace(/!\[\d*\]\(data:[^)]+\)/g,' ').slice(0,16000)
      .normalize('NFKC').replace(/dãy/gi,'chuoi').replace(/[đĐ]/g,'D').normalize('NFD').replace(/\p{M}/gu,'')
      .replace(/\btg(?:v|vuong)\(([A-Z]{3});([A-Z])\)/gi,' TAM GIAC $1 VUONG TAI $2 ')
      .replace(/\\(?:triangle|Delta)|[△Δ∆]|\btg\s*\(/gi,' TAM GIAC ')
      .replace(/\\perp|⊥|⟂|_\|_|\b(?:vg|vuonggoc)\b/gi,' VUONG GOC ')
      .replace(/\\parallel|∥|\/\/|\bsongsong\b/gi,' SONG SONG ')
      .replace(/\\in\b|∈/gi,' THUOC ').replace(/\\cap\b|∩/gi,' GIAO ')
      .replace(/\\(?:widehat|angle|hat)|∠/gi,' GOC ')
      .replace(/\\(?:d|t)?frac\s*\{(\d+)\}\s*\{(\d+)\}/g,'$1/$2')
      .replace(/\\sqrt\s*\{(\d+)\}/g,'√$1')
      .replace(/\\(?:left|right|text|mathrm|mathbf|mathit|overline|operatorname|quad|qquad|circ|,|;|!|:)/gi,' ')
      .replace(/(\d)\{,\}(\d)/g,'$1.$2').replace(/(\d),(\d)/g,'$1.$2')
      .replace(/[$\\{}^~*]/g,' ').replace(/[–—−]/g,'-').replace(/\s+/g,' ').toUpperCase()
      .replace(/\(\s*0\s*([;)])/g,(_,end)=>{notes.add('Đọc ký hiệu 0 trong tên đường tròn là O.');return '(O'+end})
      .replace(/\(\s*([A-Z])\s*(?=[;)])/g,' ($1')
      .replace(/\bCHO\s*\(([A-Z])(?=;|\).{0,100}(?:KINH|TRON|THUOC|TIEP TUYEN|DAY CUNG))/g,'CHO DUONG TRON ($1')
      .replace(/[()]/g,' ').replace(/\s+/g,' ').trim()
      .replace(/ *([,;]) */g,'$1 ').replace(/\bBAT KI\b/g,'BAT KY').replace(/\bTAM GIAC\s*:/g,'TAM GIAC ')
      // Không dùng kết luận cần chứng minh như một giả thiết, vẫn đọc các phép dựng ở ý sau.
      .replace(/\b(?:CHUNG MINH|CHUNG TO|CMR|HAY TINH|TINH DO DAI|TINH DIEN TICH|HINH VE CAN CO)\b[^.;]*?(?=\.|;|$|\b(?:GOI|KE|LAY|VE THEM) )/g,' . ');
    // Chỉ sửa các nhầm lẫn OCR có ngữ cảnh, không đoán tên điểm bằng khớp gần đúng.
    s=geoSpelling(s,notes).replace(/\b(?:G0C|DLEM|D1EM|THU0C)\b/g,w=>{
      notes.add('Đã hiệu chỉnh từ có thể bị quét sai. Hãy đối chiếu đề.');
      return ({G0C:'GOC',DLEM:'DIEM',D1EM:'DIEM',THU0C:'THUOC'})[w];
    }).replace(/\bTAM GIAC (NHON|TU|DEU|VUONG CAN|VUONG|CAN) ([A-Z]{3})\b/g,'TAM GIAC $2 $1')
      .replace(/\b([A-Z]{2}(?:(?:,| VA) [A-Z]{2}){0,2}) LA (?:CAC |HAI |BA )?(DUONG CAO|TRUNG TUYEN)\b/g,'$2 $1')
      .replace(/\b(VUONG GOC|SONG SONG) (?:VOI )?(?:DUONG THANG |DOAN THANG )?/g,' $1 ')
      .replace(/\b(TAM GIAC|DUONG KINH|DUONG CAO|HINH CHU NHAT)\s*([A-Z]) ([A-Z])(?: ([A-Z])\b)?(?: ([A-Z])\b)?\b/g,
        (_,kw,a,b,c,d)=>kw+' '+a+b+(c||'')+(d||''))
      .replace(/\b([A-Z]) ([A-Z])\s*(?==|VUONG GOC|SONG SONG)/g,'$1$2 ')
      .replace(/\b(VUONG GOC|SONG SONG|TRUNG DIEM (?:CUA )?)\s*([A-Z]) ([A-Z])\b/g,'$1 $2$3')
      .replace(/\b(?:BANG|CO DO DAI(?: LA)?)\s*(?=\d)/g,'= ')
      .replace(/(=|BAN KINH)\s*([0-9OIL]+(?:\.[0-9OIL]+)?)(?=\s|[,;.]|(?:CM|MM|DM|M)\b|$)/g,(_,prefix,n)=>{
        if(!/[OIL]/.test(n)||!/\d/.test(n))return _;
        const value=n.replace(/O/g,'0').replace(/[IL]/g,'1');
        notes.add('Đọc “'+n+'” là '+value+'. Hãy kiểm tra số đo.');return prefix+' '+value;
      }).replace(/\s+/g,' ').trim();
    return s;
  }

  // Đưa các yêu cầu phụ về phép dựng có tên. Có thể khai báo giao điểm trước hai đường tạo ra nó.
  function geoSteps(s,tri,center){
    const steps=[],seen=new Set();
    function add(...op){
      const key=op.join(' ');
      if(!seen.has(key)&&steps.length<60){steps.push(op);seen.add(key);}
    }
    const matches=(re,fn)=>{for(const m of s.matchAll(re))fn(...m.slice(1))};
    matches(/\b([A-Z]) (?:LA )?TRUNG DIEM (?:CUA )?(?:DOAN (?:THANG )?)?([A-Z]{2})\b/g,(m,ab)=>add('mid',m,...ab));
    matches(/\bTRUNG DIEM (?:CUA )?([A-Z]{2}) LA ([A-Z])\b/g,(ab,m)=>add('mid',m,...ab));
    matches(/\b([A-Z])(?:,| VA) ([A-Z]) (?:LAN LUOT )?LA (?:CAC )?TRUNG DIEM (?:CUA )?([A-Z]{2})(?:,| VA) ([A-Z]{2})\b/g,
      (m,n,ab,cd)=>{add('mid',m,...ab);add('mid',n,...cd)});
    matches(/\b([A-Z]) (?:LA )?(?:HINH CHIEU(?: VUONG GOC)?|CHAN DUONG VUONG GOC) (?:CUA |TU )?([A-Z]) (?:TREN|XUONG|DEN) (?:DUONG THANG )?([A-Z]{2})\b/g,
      (h,p,ab)=>add('foot',h,p,...ab));
    matches(/\b([A-Z])(?:,| VA) ([A-Z]) (?:LAN LUOT )?LA (?:CAC )?HINH CHIEU (?:VUONG GOC )?CUA ([A-Z]) (?:TREN|XUONG) ([A-Z]{2})(?:,| VA) ([A-Z]{2})\b/g,
      (d,e,p,ab,ac)=>{add('foot',d,p,...ab);add('foot',e,p,...ac)});
    matches(/\b([A-Z]{2}) VUONG GOC ([A-Z]{2})\b(?: TAI ([A-Z])\b)?/g,
      (ph,ab,h)=>{if(h&&!ph.includes(h)&&!ab.includes(h))add('inter',h,...ph,...ab);
        else if(h&&ab.includes(h))add('foot',h,ab.replace(h,''),...ph);
        else add('foot',h||ph[1],h?ph.replace(h,''):ph[0],...ab)});
    matches(/\b([A-Z]) (?:LA )?GIAO (?:DIEM )?(?:CUA )?(?:HAI DUONG THANG )?([A-Z]{2})(?:,| VA| VOI| GIAO) ([A-Z]{2})\b/g,
      (m,ab,cd)=>add('inter',m,...ab,...cd));
    matches(/\b([A-Z])\s*=\s*([A-Z]{2}) GIAO ([A-Z]{2})\b/g,(m,ab,cd)=>add('inter',m,...ab,...cd));
    matches(/\b([A-Z]{2})(?: VA|,)? (?:CAT(?: NHAU)? (?:DUONG THANG )?([A-Z]{2})|([A-Z]{2}) CAT NHAU) (?:TAI|O|LA) ([A-Z])\b/g,
      (ab,cd,ef,m)=>add('inter',m,...ab,...(cd||ef)));
    matches(/\b(?:QUA |TU )?([A-Z]) (?:KE |VE )?(?:DUONG THANG )?(SONG SONG|VUONG GOC) ([A-Z]{2})[, ]+CAT ([A-Z]{2}) TAI ([A-Z])\b/g,
      (p,kind,ab,cd,m)=>add(kind==='SONG SONG'?'parallel':'perp',m,p,...ab,...cd));
    matches(/\b([A-Z])([A-Z]) SONG SONG ([A-Z]{2})[, ]+(?:CAT |(?:VOI )?\2 (?:THUOC|NAM TREN) )([A-Z]{2})\b/g,
      (p,m,ab,cd)=>add('parallel',m,p,...ab,...cd));
    matches(/\b(?:NOI|VE|KE) (?:DOAN (?:THANG )?)?([A-Z]{2})\b/g,(ab)=>{if(!['TU','VA'].includes(ab))add('line',...ab)});
    if(tri){
      const [A,B,C]=tri;
      matches(/\bPHAN GIAC (?:CUA )?(?:GOC )?([A-Z]{1,3}) CAT ([A-Z]{2}) (?:TAI|O) ([A-Z])\b/g,
        (angle,base,m)=>{
          const p=angle.length===3?angle[1]:angle;
          if(tri.includes(p)&&!base.includes(p)){add('bis',m,p,...base);add('line',p,m)}
        });
      matches(/\b(DUONG CAO|TRUNG TUYEN|PHAN GIAC) ([A-Z]{2})\b(?:,? (?:VA )?([A-Z]{2})\b)?(?:,? (?:VA )?([A-Z]{2})\b)?/g,
        (kind,...pairs)=>{
          for(const pair of pairs){
            if(!pair||!tri.includes(pair[0])||tri.includes(pair[1])||/^(VA|LA|TA|CO)$/.test(pair))continue;
            const [p,m]=pair,base=tri.replace(p,'');
            if(kind==='DUONG CAO')add('foot',m,p,...base);
            else {if(kind==='TRUNG TUYEN')add('mid',m,...base);else add('bis',m,p,...base);add('line',p,m)}
          }
        });
      const h=s.match(/\bTRUC TAM ([A-Z])\b/)?.[1]||s.match(/\b([A-Z]) LA TRUC TAM\b/)?.[1]
        ||s.match(/\bDUONG CAO [^.;]{1,60}?(?:DONG QUY TAI|CAT NHAU TAI) ([A-Z])\b/)?.[1];
      const alts=steps.filter(x=>x[0]==='foot'&&tri.includes(x[2])&&x.slice(3).every(v=>tri.includes(v)));
      if(h&&alts.length>=2)add('inter',h,alts[0][2],alts[0][1],alts[1][2],alts[1][1]);
      else if(h&&s.includes('TRUC TAM'))add('ortho',h,A,B,C);
      matches(/\b(?:TRONG TAM ([A-Z])|([A-Z]) LA TRONG TAM)\b/g,(g,k)=>add('centroid',g||k,A,B,C));
    }
    if(center){
      // Một đường tròn mới có đường kính là đoạn đã dựng, khác với việc kéo dài bán kính.
      matches(/\bDUONG KINH ([A-Z]{2})\b/g,ab=>{
        const extra=tri&&s.match(new RegExp('DUONG TRON (?:([A-Z]) )?DUONG KINH '+ab+'\\b'));
        if(extra)add('ring',extra[1]||'',...ab);
        else add('diam',ab[1],center,ab[0]);
      });
      matches(/\bTIEP TUYEN (?:CUA (?:DUONG TRON )?[A-Z] )?TAI ([A-Z]) (?:CUA (?:DUONG TRON )?[A-Z] )?CAT (?:DUONG THANG )?([A-Z]{2}) (?:TAI|O) ([A-Z])\b/g,
        (p,ab,m)=>add('perp',m,p,center,p,...ab));
      matches(/\b([A-Z]{2}) CAT (?:LAI )?(?:DUONG TRON )?([A-Z]) (?:LAN (?:THU )?HAI |LAN 2 )?TAI (?:DIEM (?:THU HAI )?)?([A-Z])\b/g,
        (ab,o,p)=>{if(o===center)add('sec',p,o,...ab)});
    }
    return steps;
  }

  function geoRead(text){
    try{
      const g2=GEO2.solve(text);
      if(g2.hasBase&&g2.total>=2&&g2.coverage>=0.6&&Object.keys(g2.scene.pts).length>=2)
        return {t:23,names:'',vals:[],example:null,steps:[],scene:g2.scene,notice:[...g2.notes,...g2.warns].join(' '),conflict:'',derived:false,sketch:false};
    }catch(err){}
    const notes=new Set(), s=geoInput(text,notes);
    const tri=s.match(/\bTAM GIAC\s*([A-Z]{3})\b/)?.[1];
    const rect=s.match(/\b(?:HINH )?(CHU NHAT|VUONG) ([A-Z]{4})\b/);
    const diam=s.match(/\bDUONG KINH\s*(?:LA )?([A-Z]{2})\b/)?.[1]||s.match(/\b([A-Z]{2}) (?:LA )?DUONG KINH\b/)?.[1];
    const circle=s.match(/\b(?:NOI TIEP (?:DUONG TRON )?|DUONG TRON NGOAI TIEP )(?:TAM )?([A-Z])\b/)?.[1]
      ||s.match(/\b([A-Z]) (?:LA TAM DUONG TRON )?NGOAI TIEP TAM GIAC/)?.[1];
    const O=circle||s.match(/(?:DUONG TRON|HINH TRON|TRON) (?:TAM )?([A-Z])\b/)?.[1]||s.match(/\bTAM ([A-Z])\b/)?.[1]||'O';
    const hasCircle=!!circle||/\b(?:DUONG TRON|HINH TRON|TRON [A-Z]\s*;|TIEP TUYEN [A-Z]{2})\b/.test(s);
    const onCircle=s.match(/\b([A-Z]) (?:LA (?:MOT )?DIEM )?(?:BAT KY )?(?:NAM TREN|THUOC|TREN) (?:NUA )?(?:DUONG TRON|[A-Z]\b)/)?.[1]
      ||s.match(/\bTREN (?:NUA )?(?:DUONG TRON )?(?:[A-Z]\b)?\s*,? (?:LAY|CHON) (?:DIEM )?([A-Z])\b/)?.[1];
    const sizes=new Map(), units=new Set();
    let conflict='',derived=false;
    const close=(a,b)=>Math.abs(a-b)<=1e-5*Math.max(a,b);
    function put(code,v){
      if(!code)return;
      if(!(v>0&&v<=100000))conflict='Số đo '+code+' nằm ngoài khoảng cho phép.';
      else if(sizes.has(code)&&!close(sizes.get(code),v))conflict='Có hai số đo khác nhau cho '+code+'.';
      else {sizes.set(code,v);sizes.set([...code].reverse().join(''),v)}
    }
    // Chỉ đọc các dạng số xác định. Không lấy riêng hệ số đầu trong biểu thức như 2x hoặc 3√2.
    for(const m of s.matchAll(/\b([A-Z]{2,3})\s*=\s*(?:([A-Z]{2})\s*=\s*)?(-?\d+(?:\.\d+)?(?: *[√/] *\d+(?:\.\d+)?)?|√ *\d+)(?![\d/]|\.\d|\s*[+×/√]) *(MM|CM|DM|M)?(?![A-Z0-9])/g)){
      const [x,y]=m[3].split(/[√/]/);
      let v=Number(x);
      if(y!=null){v=m[3].includes('/')?v/Number(y):Number(x||1)*Math.sqrt(Number(y));derived=true}
      put(m[1],v);put(m[2],v);if(m[4])units.add(m[4]);
    }
    if(units.size>1)conflict='Hãy đổi các độ dài về cùng đơn vị.';
    const get=k=>sizes.get(k)??'';
    const r=s.match(/\bBAN KINH\s*(?:R\s*)?(?:=|LA)?\s*(\d+(?:\.\d+)?)/)?.[1]
      ||s.match(new RegExp('\\b'+O+'\\s*;\\s*(\\d+(?:\\.\\d+)?)'))?.[1]||s.match(/\bR\s*=\s*(\d+(?:\.\d+)?)/)?.[1];
    const radius=r?+r:'';
    const steps=geoSteps(s,tri,hasCircle?O:null);
    // Chỉ minh họa điểm tự do nếu không có một phép dựng xác định vị trí của nó.
    function onSide(id,ab){
      if(!tri||tri.includes(id)||!tri.includes(ab[0])||!tri.includes(ab[1])||steps.length>=60)return;
      if(steps.some(x=>x[0]!=='line'&&x[1]===id))return;
      const x=get(ab[0]+id),y=get(ab[1]+id),total=get(ab);
      const ratio=x&&y?x/(x+y):total&&x?x/total:total&&y?1-y/total:null;
      if(ratio===null)notes.add('Vị trí '+id+' trên '+ab+' chỉ để minh họa.');
      else if(ratio<=0||ratio>=1){conflict='Kiểm tra vị trí '+id+' trên '+ab+'.';return}
      steps.push(['on',id,...ab,ratio??0.39]);
    }
    for(const m of s.matchAll(/\bTREN (?:CANH |DOAN )?([A-Z]{2}),? (?:LAY|CHON) (?:DIEM )?([A-Z])\b/g))onSide(m[2],m[1]);
    for(const m of s.matchAll(/\b([A-Z]) (?:BAT KY )?(?:THUOC|NAM TREN|TREN) (?:CANH |DOAN )?([A-Z]{2})\b/g))onSide(m[1],m[2]);
    function result(t,names,vals,example){
      const sketch=(!!example&&vals.includes(''))||t===21||t===22;
      if(sketch)notes.add('Hình minh họa, chưa đủ số đo để xác định tỉ lệ.');
      if(derived)notes.add('Hình ẩn số đo đã tính để không lộ đáp án.');
      if(t===7)notes.add('Hai dây được minh họa vuông góc.');
      const todo=steps.filter(([op,id,...args])=>{
        if(t===10||op==='ring'&&[19,20,21,22].includes(t)&&args.every(k=>names.slice(0,2).includes(k)))return false;
        if(op==='inter'&&steps.some(x=>['parallel','perp'].includes(x[0])&&x[1]===id))return false;
        if(op==='line')return !steps.some(x=>x[0]==='foot'&&x[1]===args[0]&&x[2]===id);
        if(names.includes(id)&&['diam','foot','mid'].includes(op))return false;
        return true;
      });
      return {t,names,vals,example:sketch?example:null,steps:todo,notice:[...notes].join(' '),conflict,derived,sketch};
    }
    function checkRight(x,y,z){
      if(!x||!y||!z||close(Math.hypot(x,y),z))return;
      if(Math.abs(Math.hypot(x,y)-z)<=z*0.01&&z>Math.max(x,y)){
        notes.add('Số đo lệch trong khoảng 1%. Đã dựng góc vuông, hãy kiểm tra phần làm tròn.');
        derived=true;
      }else conflict='Ba số đo không thỏa định lý Pythagore. Kiểm tra lại hai cạnh góc vuông và cạnh huyền.';
    }
    // Đường kính và điểm trên đường tròn. Dùng hai dây nếu đề không ghi độ dài đường kính.
    if(diam&&hasCircle&&(!tri||tri.includes(diam[0])&&tri.includes(diam[1]))){
      let [A,B]=diam;
      const C=onCircle
        ||(tri&&tri.includes(A)&&tri.includes(B)?tri.replace(A,'').replace(B,''):'');
      if(C&&new Set([A,B,C,O]).size===4){
        const H=steps.find(x=>x[0]==='foot'&&x[2]===C&&diam.includes(x[3])&&diam.includes(x[4]))?.[1]
          ||s.match(new RegExp('DUONG CAO '+C+'([A-Z])\\b'))?.[1]||'';
        if(!get(A+C)&&get(B+C))[A,B]=[B,A];
        let d=get(A+B),l=get(A+C),other=get(B+C);
        if(d&&radius&&!close(d,2*radius))conflict='Đường kính phải bằng hai lần bán kính.';
        if(!d&&radius){d=2*radius;derived=true}
        if(!d&&l&&other){d=Math.hypot(l,other);derived=true}
        checkRight(l,other,d);
        const names=A+B+C+O+H;
        if(!d&&!l)return result(H?22:21,names,[]);
        return result(H?20:19,names,[d,l],[d||l/0.61,l||d*0.61]);
      }
      if(!tri){
        const d=get(A+B);
        if(d&&radius&&!close(d,2*radius))conflict='Đường kính phải bằng hai lần bán kính.';
        if(d&&!radius)derived=true;
        if(!steps.some(x=>x[0]==='diam'&&x[1]===B))steps.push(['diam',B,O,A]);
        return result(1,O+A,[radius||(d?d/2:'')],[1]);
      }
    }
    if(rect){
      const [A,B,C,D]=rect[2];
      let a=get(A+B)||get(C+D),b=get(B+C)||get(D+A);
      if(rect[1]==='VUONG'){
        if(a&&b&&!close(a,b))conflict='Hai cạnh của hình vuông phải bằng nhau.';
        const side=s.match(/\bCANH (?:BANG |LA |= )?(\d+(?:\.\d+)?)/)?.[1];
        a=b=a||b||Number(side)||'';
      }
      if(s.includes('DUONG CHEO')){
        const i=s.match(/\b([A-Z]) LA GIAO DIEM (?:CUA )?(?:HAI )?DUONG CHEO/)?.[1]||s.match(/\bDUONG CHEO CAT NHAU TAI ([A-Z])\b/)?.[1];
        if(i)steps.push(['inter',i,A,C,B,D]);
        else steps.push(['line',A,C],['line',B,D]);
      }
      const k=(a||b||1);
      return result(9,rect[2],[a,b],rect[1]==='VUONG'?[k,k]:[a||1.5*k,b||k*0.67]);
    }
    // Hai tiếp tuyến chung một điểm ngoài. Dựng tiếp điểm thứ hai và cát tuyến theo đúng bán kính.
    const tang=s.match(/\b(?:HAI |2 )?TIEP TUYEN\s+([A-Z]{2})(?:,| VA| )\s*([A-Z]{2})\b/);
    if(tang&&!['VA','LA','CO','TU','DI'].includes(tang[2])){
      const M=[...tang[1]].find(v=>tang[2].includes(v));
      if(M){
        const A=tang[1].replace(M,''),B=tang[2].replace(M,'');
        if(new Set([M,A,B,O]).size===4){
          const a=radius||get(O+A)||get(O+B),b=get(O+M);
          steps.unshift(['tan',B,M,O,A]);
          const sec=s.match(new RegExp('CAT TUYEN '+M+'([A-Z])([A-Z])\\b'));
          if(sec){steps.push(['chord',sec[1],sec[2],M,O,A]);notes.add('Hướng cát tuyến chỉ để minh họa.')}
          return result(5,O+A+M,[a,b],[a||b/2||1,b||2*(a||1)]);
        }
      }
    }
    if(tri&&new Set(tri).size===3){
      const perp=[...s.matchAll(/\b([A-Z]{2}) VUONG GOC ([A-Z]{2})\b/g)].find(m=>
        [...m[1]+m[2]].every(v=>tri.includes(v))&&new Set(m[1]+m[2]).size===3);
      const right=s.match(/\bVUONG (?:CAN )?(?:TAI|O) ([A-Z])\b/)?.[1]
        ||s.match(/\bGOC ([A-Z])\s*=\s*90\b/)?.[1]||s.match(/\b(?:GOC )?[A-Z]([A-Z])[A-Z]\s*=\s*90\b/)?.[1]
        ||(perp&&[...perp[1]].find(p=>perp[2].includes(p)));
      const iso=s.match(/\bCAN TAI ([A-Z])\b/)?.[1];
      const inc=/DUONG TRON NOI TIEP|NOI TIEP TAM GIAC/.test(s);
      if(right&&tri.includes(right)){
        const A=right,[B,C]=tri.replace(A,''),z=get(B+C);
        let x=get(A+B),y=get(A+C);
        const H=steps.find(p=>p[0]==='foot'&&p[2]===A&&(p[3]+p[4]===B+C||p[3]+p[4]===C+B))?.[1];
        const h=H||(!steps.some(p=>p[0]==='foot')&&s.includes('DUONG CAO')?'H':'');
        const names=A+B+C;
        if(iso===A){
          if(x&&y&&!close(x,y))conflict='Hai cạnh góc vuông phải bằng nhau.';
          if(!!x!==!!y)derived=true;
          x=y=x||y;
        }
        checkRight(x,y,z);
        if(z&&Math.max(x,y)>=z)conflict='Cạnh huyền phải dài hơn cạnh góc vuông.';
        if(h&&!inc&&!circle){
          if(x&&y)return result(11,names+h,[x,y]);
          if(get(B+h)&&get(C+h))return result(2,names+h,[get(B+h),get(C+h)]);
          if(z&&(x||y))return result(x?12:13,names+h,[x||y,z]);
        }
        if(z&&!conflict&&(!x||!y)&&(x||y||iso===A)){
          if(!x&&!y)x=y=z/Math.SQRT2;
          else if(!x)x=Math.sqrt(z*z-y*y);
          else y=Math.sqrt(z*z-x*x);
          derived=true;
        }
        const k=x||y||z||1;
        if(circle&&!inc)steps.unshift(['circ',circle,A,B,C]);
        const I=s.match(/DUONG TRON (?:TAM )?([A-Z]) NOI TIEP/)?.[1]||'I';
        return result(inc?8:0,names+(inc?I:''),[x,y],iso===A?[k,k]:[x||0.75*k,y||k*4/3]);
      }
      const [A,B,C]=tri,edges=[A+B,A+C,B+C],vals=edges.map(get);
      // Hai cạnh và góc xen giữa xác định cạnh thứ ba theo định lý cosin.
      for(const [i,j,k,angle] of [[0,1,2,B+A+C],[0,2,1,A+B+C],[1,2,0,A+C+B]]){
        const deg=get(angle);
        if(!deg||!vals[i]||!vals[j])continue;
        if(deg>=180){conflict='Góc trong tam giác phải nhỏ hơn 180°.';continue}
        const side=Math.sqrt(vals[i]**2+vals[j]**2-2*vals[i]*vals[j]*Math.cos(deg*Math.PI/180));
        if(!vals[k]){vals[k]=side;derived=true}
        else if(!close(side,vals[k]))conflict='Góc '+angle+' không khớp với ba cạnh.';
      }
      const equal=s.includes('TAM GIAC '+tri+' DEU');
      const matches=edges.map((pair,i)=>equal||iso&&pair.includes(iso)?i:-1).filter(i=>i>=0);
      const size=matches.map(i=>vals[i]).find(Boolean);
      if(size)for(const i of matches){
        if(vals[i]&&!close(vals[i],size))conflict='Số đo không khớp với các cạnh bằng nhau.';
        if(!vals[i]){vals[i]=size;derived=true}
      }
      const ex=vals.slice(),known=ex.filter(Boolean);
      if(known.length===2)ex[ex.indexOf('')]=Math.max(...known)-Math.min(...known)*0.08;
      if(known.length<2){
        const ratio=s.includes('TAM GIAC '+tri+' TU')?[5,6,10]:[6,7,8];
        if(new RegExp(A+B+'\\s*>\\s*'+A+C+'|'+A+C+'\\s*<\\s*'+A+B).test(s))[ratio[0],ratio[1]]=[ratio[1],ratio[0]];
        const scale=known.length?known[0]/ratio[ex.indexOf(known[0])]:1;
        ex.forEach((n,i)=>{if(!n)ex[i]=ratio[i]*scale});
      }
      if(matches.length&&!size)for(const i of matches)ex[i]=Math.max(...ex)*0.88;
      if(!circle&&s.includes('NGOAI TIEP TAM GIAC'))steps.unshift(['circ',O,A,B,C]);
      if(inc)steps.push(['inc',s.match(/DUONG TRON (?:TAM )?([A-Z]) NOI TIEP/)?.[1]||'I',A,B,C]);
      return result(circle?15:14,tri+(circle||''),vals,ex);
    }
    // Mẫu đơn và các mẫu nhập số đo thủ công.
    let t=/TU GIAC.*NOI TIEP/.test(s)?4:/HAI DAY (?:CUNG|[A-Z]{2}\b)|DAY .*DAY .*CAT NHAU/.test(s)?7:hasCircle&&/TIEP TUYEN/.test(s)?5:
      /HINH QUAT|GOC O TAM/.test(s)?6:/\bDAY (?:CUNG |(?!SO\b)[A-Z]{2}\b)/.test(s)?3:/DUONG CAO/.test(s)?2:
      /CHU NHAT/.test(s)?9:/TAM GIAC.*VUONG/.test(s)?0:hasCircle?1:10;
    let names=geomTypes[t][1];
    const radial=[...sizes.keys()].find(k=>k.length===2&&k[0]===O);
    if(t===1)names=onCircle?O+onCircle:radial||O+(O==='A'?'B':'A');
    if(t===3){
      const ab=s.match(/\bDAY (?:CUNG )?([A-Z]{2})\b/)?.[1]||'AB';
      names=O+ab+(steps.find(step=>step[0]==='foot'&&step[2]===O)?.[1]||'H');
    }
    if(t===4)names=s.match(/\bTU GIAC ([A-Z]{4})\b/)?.[1]||names;
    if(t===5){
      const ma=s.match(/\bTIEP TUYEN ([A-Z]{2})\b/)?.[1];
      const m=s.match(/\bTU (?:DIEM )?([A-Z])\b/)?.[1]||ma?.[0]||'M';
      names=O+(ma?.replace(m,'')||'A')+m;
    }
    if(t===6){
      const abc=s.match(/\bGOC (?:O TAM )?([A-Z]{3})\b/)?.[1];
      names=abc?abc[1]+abc[0]+abc[2]:O+'AB';
    }
    const vals=geomTypes[t].slice(2).map((label,i)=>{
      const code=[...label.replace('Góc ','').split(' ')[0]].map(x=>names[geomTypes[t][1].indexOf(x)]).join('');
      return get(code)||(!i&&[1,3,5,6].includes(t)?radius:'');
    });
    const [a,b]=vals;
    return result(t,names,vals,({1:[1],3:[a||b||1,b||1.3*(a||1)],4:[68],5:[a||b/2||1,b||2*(a||1)],6:[a||1,b||60]})[t]);
  }
  // Dựng phần phụ bằng cùng các phép dựng với bài hình học tương tác (HH.build).
  // Thu tọa độ trước để giao điểm ngoài tam giác vẫn nằm trong khung khi xuất PNG.
  function geoComposite(t,n,vals,labels,steps,pen){
    const P={},edges=[],rings=[],corners=[],numbers=[],warnings=new Set();
    const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const line=(ps,color,dash)=>edges.push([ps,color,dash]);
    const right=(a,b,c)=>{if(length(a,b)>1e-6&&length(a,c)>1e-6)corners.push([a,b,c])};
    const aux='#007e75';
    geoBase(t,n,vals,labels,{
      line,arc:(p,r,...args)=>rings.push([p,r,...args]),square:right,
      dot:(p,id)=>{P[id]=p},
      txt:(p,value)=>numbers.push([p,value]),
      mid:(p,q,value,dx,dy)=>{if(labels)numbers.push([[(p[0]+q[0])/2+dx,(p[1]+q[1])/2+dy],value])}
    });
    function calc(op,...args){
      return HH.build({pts:[...Object.entries(P),['tmp',op,...args]]}).tmp;
    }
    const measure=(a,b)=>length(P[a],P[b]);
    function store(id,p){
      if(!p.every(Number.isFinite)||Math.max(...p.map(Math.abs))>5000)throw Error('Điểm nằm quá xa khung hình.');
      P[id]=p;
    }
    function build([op,id,...args]){
      const [a,b,c,d,e]=args;
      if(op==='line'){
        if(!P[id]||!P[a])return false;
        line([P[id],P[a]]);return true;
      }
      if(op==='ring'){
        if(!P[a]||!P[b])return false;
        const p=calc('mid',a,b);
        if(id&&!P[id])store(id,p);
        rings.push([p,measure(a,b)/2]);line([P[a],P[b]],aux,true);
        return true;
      }
      if(op==='diam'&&!P[b]&&P[id])return build(['diam',b,a,id]);
      if(P[id])return true;
      if(op==='on'){
        if(!P[a]||!P[b])return false;
        store(id,calc('lin',a,b,c));return true;
      }
      if(op==='chord'){
        if(!P[b]||!P[c]||!P[d])return false;
        // Chọn một cát tuyến minh họa cách tâm một phần ba bán kính.
        const r=measure(c,d),dist=measure(b,c);
        const v=Math.asin(r/(3*dist)),u=Math.atan2(P[c][1]-P[b][1],P[c][0]-P[b][0])+v;
        const h=dist*Math.cos(v),k=Math.sqrt(r*r-(r/3)**2);
        const at=x=>[P[b][0]+Math.cos(u)*x,P[b][1]+Math.sin(u)*x];
        store(id,at(h-k));store(a,at(h+k));line([P[b],P[a]]);return true;
      }
      if(!args.every(k=>P[k]))return false;
      let p;
      if(op==='diam')p=calc('lin',b,a,2);
      else if(op==='bis'){
        const u=measure(a,b),v=measure(a,c);
        p=calc('lin',b,c,u/(u+v));
      }else if(op==='parallel'||op==='perp'){
        const x=P[c][0]-P[b][0],y=P[c][1]-P[b][1];
        P.ref=[P[a][0]+(op==='parallel'?x:-y),P[a][1]+(op==='parallel'?y:x)];
        try{p=calc('inter',a,'ref',d,e)}finally{delete P.ref}
      }else if(op==='inc'){
        const x=measure(b,c),y=measure(a,c),z=measure(a,b);
        p=[0,1].map(i=>(x*P[a][i]+y*P[b][i]+z*P[c][i])/(x+y+z));
      }else if(op==='centroid')p=[0,1].map(i=>(P[a][i]+P[b][i]+P[c][i])/3);
      else if(op==='ortho'){
        const o=calc('circ',a,b,c);
        p=[0,1].map(i=>P[a][i]+P[b][i]+P[c][i]-2*o[i]);
      }else if(op==='sec'){
        const ring=rings.find(([o])=>length(o,P[a])<1e-5);
        const x=ring&&Math.abs(measure(a,b)-ring[1])<1e-5?b:c;
        if(!ring||Math.abs(measure(a,x)-ring[1])>1e-5)throw Error('Chưa biết điểm trên đường tròn.');
        p=calc('sec',a,x,x,x===b?c:b);
        if(length(p,P[x])<1e-5)throw Error('Tiếp xúc tại một điểm.');
      }else p=calc(op,...args);
      store(id,p);
      if(op==='foot'){
        line([P[a],p],aux,true);
        if(measure(b,id)+measure(c,id)>measure(b,c)+1e-5)line([P[b],p,P[c]],aux,true);
        right(p,P[a],measure(id,b)>measure(id,c)?P[b]:P[c]);
      }
      if(op==='inter'){line([P[a],p,P[b]],aux,true);line([P[c],p,P[d]],aux,true)}
      if(op==='parallel'||op==='perp'){
        line([P[a],p],aux,true);line([P[d],p,P[e]]);
        if(op==='perp'&&(a===b||a===c)){const q=P[a===b?c:b];line([P[a],q],aux,true);right(P[a],p,q)}
      }
      if(op==='tan'){line([P[b],p,P[a]]);right(p,P[a],P[b])}
      if(op==='sec')line([P[b],p,P[c]]);
      if(op==='circ')rings.push([p,measure(id,a)]);
      if(op==='inc')rings.push([p,length(p,calc('foot',id,a,b))]);
      if(op==='diam')line([P[b],p],'#a5540a');
      return true;
    }
    let pending=steps.slice();
    while(pending.length){
      const rest=pending.filter(op=>{
        try{return !build(op)}
        catch(err){warnings.add('Kiểm tra '+op[1]+' · '+err.message);return false}
      });
      if(rest.length===pending.length){
        warnings.add('Chưa dựng được '+[...new Set(rest.map(x=>x[0]==='line'?x.slice(1).join(''):x[1]))].join(', ')+'.');
        break;
      }
      pending=rest;
    }
    const points=Object.values(P);
    const bounds=points.slice();
    for(const [[x,y],r] of rings)bounds.push([x-r,y-r],[x+r,y+r]);
    const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>p[1]);
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    const scale=Math.min(1,510/(Math.max(...xs)-Math.min(...xs)),308/(Math.max(...ys)-Math.min(...ys)));
    const fit=p=>[300+(p[0]-cx)*scale,200+(p[1]-cy)*scale];
    for(const [p,r,...opts] of rings)pen.arc(fit(p),r*scale,...opts);
    for(const [ps,col,dash] of edges)pen.line(ps.map(fit),col,dash);
    // Chọn vị trí tên điểm ít va chạm nhất với các nhãn, điểm và nét đã vẽ.
    const placed=[],dots=points.map(fit),segments=[];
    for(const [p,q,r] of corners)if(Math.min(length(p,q),length(p,r))*scale>15){
      pen.square(fit(p),fit(q),fit(r));
      dots.push(fit(p).map((v,i)=>v+11*((q[i]-p[i])/length(p,q)+(r[i]-p[i])/length(p,r))));
    }
    for(const [ps] of edges)for(let i=1;i<ps.length;i++)segments.push([fit(ps[i-1]),fit(ps[i])]);
    function gap(p,[u,v]){
      const x=v[0]-u[0],y=v[1]-u[1];
      const k=Math.max(0,Math.min(1,((p[0]-u[0])*x+(p[1]-u[1])*y)/(x*x+y*y||1)));
      return length(p,[u[0]+x*k,u[1]+y*k]);
    }
    function cost(q){
      let score=0;
      for(const v of placed)score+=Math.max(0,25-length(q,v))*10;
      for(const v of dots)score+=Math.max(0,18-length(q,v))*5;
      for(const seg of segments)score+=Math.max(0,12-gap(q,seg));
      for(const [o,r] of rings)score+=Math.max(0,12-Math.abs(length(q,fit(o))-r*scale));
      return score;
    }
    for(const [pos,v] of numbers){
      const p=fit(pos);
      let best=p,score=cost(p);
      for(const dx of [-20,20,-36,36]){
        const q=[p[0]+dx,p[1]],next=cost(q)+Math.abs(dx)*0.03;
        if(q[0]>30&&q[0]<570&&next<score){score=next;best=q}
      }
      pen.txt(best,String(v),'#2366bb');placed.push(best);
    }
    for(const [id,pos] of Object.entries(P)){
      const p=fit(pos);
      let best=Infinity,dx=0,dy=-20;
      for(let i=0;i<16;i++){
        const angle=Math.atan2(p[1]-200,p[0]-300)+Math.PI*i/8;
        const q=[p[0]+21*Math.cos(angle),p[1]+21*Math.sin(angle)];
        const score=cost(q)+Math.min(i,16-i)*0.1;
        if(score<best){best=score;dx=q[0]-p[0];dy=q[1]-p[1]}
      }
      placed.push([p[0]+dx,p[1]+dy]);pen.dot(p,id,dx,dy);
    }
    return [...warnings].join(' ');
  }

  function geoPaint(ctx,t,n,vals,labels,marks,anchors=[],steps=[]){
    const navy='#15365a',blue='#2366bb',green='#007e75',gold='#a5540a';
    const scale=(ctx.canvas?.width||1200)/600;
    ctx.setTransform(scale,0,0,scale,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,600,400);
    function line(points,col=navy,dash=false){
      ctx.beginPath();ctx.setLineDash(dash?[7,5]:[]);ctx.strokeStyle=col;ctx.lineWidth=2.4;
      points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);
    }
    function arc(p,r,start=0,end=2*Math.PI,fill=false){
      ctx.beginPath();if(fill)ctx.moveTo(...p);ctx.arc(...p,r,start,end);
      if(fill){ctx.closePath();ctx.fillStyle='#d7effe';ctx.fill();}
      ctx.strokeStyle=blue;ctx.lineWidth=2.5;ctx.stroke();
    }
    function txt(p,v,col=navy){
      ctx.font='bold 19px Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      let x=Math.max(9+ctx.measureText(v).width/2,Math.min(591-ctx.measureText(v).width/2,p[0])),y=Math.max(15,Math.min(385,p[1]));
      ctx.lineWidth=5;ctx.strokeStyle='white';ctx.strokeText(v,x,y);ctx.fillStyle=col;ctx.fillText(v,x,y);
    }
    function dot(p,name,dx=0,dy=-19){anchors.push(p);ctx.fillStyle=navy;ctx.beginPath();ctx.arc(...p,4,0,Math.PI*2);ctx.fill();if(name)txt([p[0]+dx,p[1]+dy],name);}
    function mid(p,q,v,dx,dy){if(labels)txt([(p[0]+q[0])/2+dx,(p[1]+q[1])/2+dy],String(v),blue);}
    function square(p,q,r){
      let vec=a=>{let x=a[0]-p[0],y=a[1]-p[1],k=13/Math.hypot(x,y);return [x*k,y*k];};
      let [x,y]=vec(q),[u,v]=vec(r);line([[p[0]+x,p[1]+y],[p[0]+x+u,p[1]+y+v],[p[0]+u,p[1]+v]],green);
    }
    const pen={line,arc,txt,dot,mid,square};
    const warning=steps.length?geoComposite(t,n,vals,labels,steps,pen):geoBase(t,n,vals,labels,pen);
    marks.forEach(m=>{
      if(m.mode==='text')txt(m.p,m.name,gold);
      else if(m.mode==='point')dot(m.p,m.name);
      else if(m.mode==='circle')arc(m.p,Math.hypot(m.p[0]-m.q[0],m.p[1]-m.q[1]));
      else line([m.p,m.q],m.mode==='dash'?green:navy,m.mode==='dash');
    });
    return warning||'';
  }
  function geoBase(t,n,vals,labels,{line,arc,txt,dot,mid,square}){
    const blue='#2366bb',green='#007e75',gold='#a5540a';
    const [a,b,c]=vals,O=[300,200],R=156,pi=Math.PI;
    const polar=(d,r=R)=>[300+r*Math.cos(d*pi/180),200-r*Math.sin(d*pi/180)];
    if(vals.some(v=>!Number.isFinite(v)||v<=0||v>100000))throw Error('Điền đủ dữ kiện dương, tối đa 100 000. Dùng cùng một đơn vị.');
    if(n.length!==geomTypes[t][1].length||!/^[A-Z]*$/.test(n)||new Set(n).size!==n.length)throw Error('Nhập đủ tên điểm, mỗi điểm một chữ cái khác nhau.');
    if(t>=19&&t<=22){
      const measured=t<=20, withFoot=t===20||t===22;
      if(measured&&b>=a)throw Error('Dây cung phải ngắn hơn đường kính.');
      const ratio=measured?b/a:0.61;
      const A=[300-R,200],B=[300+R,200],x=R*(2*ratio*ratio-1);
      const C=[300+x,200-Math.sqrt(R*R-x*x)],H=[C[0],200];
      arc(O,R);line([A,C,B,A]);
      if(withFoot){
        line([C,H],green,true);
        if(Math.min(200-C[1],R+Math.abs(x))>15)square(H,C,x<0?A:B);
        dot(H,n[4],Math.abs(x)<28?(x<0?-13:13):0,21);
      }
      dot(O,n[3],withFoot&&Math.abs(x)<28?(x<0?13:-13):0,21);
      dot(A,n[0],-21,5);dot(B,n[1],21,5);
      dot(C,n[2],20*x/R,22*(C[1]-200)/R);
      if(measured&&labels){
        txt([300,265],n[0]+n[1]+' = '+a,blue);
        txt([79,99],n[0]+n[2]+' = '+b,blue);
      }
    }else if(t>=14){
      if(!(a+b>c&&a+c>b&&b+c>a))throw Error('Ba cạnh không tạo thành tam giác.');
      const x=(a*a+c*c-b*b)/(2*c),y=Math.sqrt(a*a-x*x),z=(a*a-c*x)/(2*y);
      if(t>=16&&!(x>0&&x<c&&z>0))throw Error('Mẫu ba đường cao cần tam giác nhọn.');
      const circ=t!==14&&t!==16, scale=circ?157/Math.hypot(c/2,z):Math.min(440/(Math.max(c,x)-Math.min(0,x)),295/y);
      const point=(u,v)=>[300+scale*(u-(circ?c/2:(Math.max(c,x)+Math.min(0,x))/2)),200-scale*(v-(circ?z:y/2))];
      const A=point(x,y),B=point(0,0),C=point(c,0);
      if(circ)arc(O,157);
      line([A,B,C,A]);
      if(t>=16){
        const foot=(p,q,r)=>{
          const u=r[0]-q[0],v=r[1]-q[1],f=((p[0]-q[0])*u+(p[1]-q[1])*v)/(u*u+v*v);
          return [q[0]+u*f,q[1]+v*f];
        };
        const D=point(x,0),E=foot(B,A,C),F=foot(C,A,B),H=point(x,y-2*z);
        if(t===18){
          const M=point(c/2,0),K=point(c-x,2*z-y);
          line([A,K],gold);line([B,K,C],blue);line([H,M],gold,true);
          dot(M,n[8],-9,20);dot(K,n[9],12,18);
        }
        for(const [p,q,r] of [[A,D,C],[B,E,A],[C,F,A]]){
          line([p,q],green,true);square(q,p,r);
        }
        dot(D,n[3],-6,20);dot(E,n[4],14,-15);dot(F,n[5],-16,-14);dot(H,n[6],-14,18);
      }
      if(circ)dot(O,n[t===15?3:7],19,-5);
      dot(A,n[0],0,-20);dot(B,n[1],-18,9);dot(C,n[2],18,9);
      mid(A,B,a,-24,2);mid(A,C,b,24,-4);mid(B,C,c,t===18?75:0,-16);
    }else if([0,8,9].includes(t)){
      let w=t===9?a:b,h=t===9?b:a,k=Math.min(440/w,270/h);w*=k;h*=k;
      let A=[300-w/2,200+h/2],B=[A[0],A[1]-h],C=[A[0]+w,A[1]],D=[C[0],B[1]];
      if(t===9){line([A,C,D,B,A]);dot(D,n[2],16,-12);}
      else line([A,B,C,A]);
      square(A,B,C);dot(A,n[0],-15,15);dot(B,t===9?n[3]:n[1],-15,-12);dot(C,t===9?n[1]:n[2],16,15);
      mid(A,B,t===9?b:a,-28,0);mid(A,C,t===9?a:b,0,23);
      if(t===8){let r=(w+h-Math.hypot(w,h))/2,I=[A[0]+r,A[1]-r];arc(I,r);line([I,[I[0],A[1]]],green,true);dot(I,n[3]);}
    }else if([11,12,13].includes(t)){
      if(t!==11 && b<=a)throw Error('Cạnh huyền phải dài hơn cạnh góc vuông.');
      const other=t===11?b:Math.sqrt(b*b-a*a);
      const ab=t===13?other:a,ac=t===13?a:other,bc=Math.hypot(ab,ac);
      const height=ab*ac/bc, k=Math.min(444/bc,260/height);
      const B=[300-bc*k/2,200+height*k/2],C=[600-B[0],B[1]];
      const H=[B[0]+ab*ab*k/bc,B[1]],A=[H[0],B[1]-height*k];
      line([B,A,C,B]);line([A,H],green,true);square(H,A,C);square(A,B,C);
      dot(A,n[0],0,-24);dot(B,n[1],-21,8);dot(C,n[2],21,8);dot(H,n[3],0,21);
      if(t!==13)mid(A,B,a,-23,-13);
      if(t!==12)mid(A,C,t===11?b:a,23,-13);
      if(t!==11&&labels)txt([300,B[1]+47],n[1]+n[2]+' = '+b,blue);
    }else if(t===2){
      let k=Math.min(460/(a+b),270/Math.sqrt(a*b)),h=k*Math.sqrt(a*b);
      let B=[300-k*(a+b)/2,200+h/2],C=[600-B[0],B[1]],H=[B[0]+k*a,B[1]],A=[H[0],H[1]-h];
      line([B,A,C,B]);line([A,H],green,true);square(H,A,C);square(A,B,C);
      dot(A,n[0]);dot(B,n[1],-18,0);dot(C,n[2],18,0);dot(H,n[3],0,22);mid(B,H,a,0,22);mid(H,C,b,0,22);
    }else if(t===1||t===6){
      if(t===6&&b>=360)throw Error('Góc ở tâm phải nhỏ hơn 360°.');
      arc(O,R);let A=polar(0);
      if(t===6){arc(O,R,-b*pi/180,0,true);dot(polar(b),n[2],20*Math.cos(b*pi/180),-20*Math.sin(b*pi/180));if(labels)txt(polar(b/2,72),b+'°',gold);}
      line([O,A]);dot(O,n[0],-15,16);dot(A,n[1],20,0);mid(O,A,a,0,21);
    }else if(t===3){
      if(b>=2*a)throw Error('Dây phải ngắn hơn đường kính để H khác O.');
      let x=R*b/(2*a),y=200+Math.sqrt(R*R-x*x),A=[300-x,y],B=[300+x,y],H=[300,y];
      arc(O,R);line([A,B]);line([O,A],blue);line([O,H],green,true);square(H,O,B);
      dot(O,n[0]);dot(A,n[1],-18,0);dot(B,n[2],18,0);dot(H,n[3],0,19);mid(O,A,a,-13,-15);if(labels)txt([85,320],n[1]+n[2]+' = '+b,blue);
    }else if(t===4){
      if(a>=180)throw Error('Góc nội tiếp phải nhỏ hơn 180°.');
      let A=polar(270-a),B=polar(90),C=polar(270+a),D=polar(270);
      arc(O,R);line([A,B,C,D,A]);dot(A,n[0],-19,0);dot(B,n[1]);dot(C,n[2],19,0);dot(D,n[3],0,20);
      arc(B,30,(90-a/2)*pi/180,(90+a/2)*pi/180);if(labels)txt([300,96],a+'°',gold);
    }else if(t===5){
      if(b<=a)throw Error('Điểm ngoài phải cách tâm một khoảng lớn hơn bán kính.');
      let k=Math.min(150/a,460/(a+b)),r=k*a,P=[300+(a-b)*k/2,200],M=[P[0]+k*b,200],A=[P[0]+r*a/b,200-r*Math.sqrt(1-(a/b)**2)];
      arc(P,r);line([P,A,M]);line([P,M],green,true);square(A,P,M);dot(P,n[0],-16,16);dot(A,n[1]);dot(M,n[2],18,0);mid(P,A,a,-18,-12);mid(P,M,b,0,22);
    }else if(t===7){
      let d=a*b/c,x=(b-a)/2,y=(d-c)/2,k=R/Math.hypot(a+x,y),M=[300-x*k,200-y*k];
      let A=[M[0]-a*k,M[1]],B=[M[0]+b*k,M[1]],C=[M[0],M[1]-c*k],D=[M[0],M[1]+d*k];
      arc(O,R);line([A,B]);line([C,D]);dot(A,n[0],-19,0);dot(B,n[1],19,0);dot(C,n[2]);dot(D,n[3],0,20);dot(M,n[4],-16,16);
      mid(M,A,a,0,-18);mid(M,B,b,0,-18);mid(M,C,c,19,0);
    }
  }
  // Dùng cùng một bản dựng cho hình xem trước, cửa sổ chỉnh hình và PNG cuối cùng.
  function geoRender(ctx,o,labels,anchors=[]){
    if(o.scene){
      const info=GEO2.paint(ctx,o.scene);
      for(const q of info.anchors)anchors.push([q.x,q.y]);
      return o.notice||'';
    }
    const vals=(o.example||o.vals).map(x=>Number(String(x).replace(',','.')));
    const warning=geoPaint(ctx,o.t,o.names,vals,labels&&!o.sketch&&!o.derived&&!o.conflict,[],anchors,o.steps);
    return [o.notice,warning,o.conflict].filter(Boolean).join(' ');
  }
  function geoPreview(o,cv,info){
    cv.hidden=true;
    try{
      const note=geoRender(cv.getContext('2d'),o,true);
      info.textContent='Hình dự kiến · '+geomTypes[o.t][0]+(note?' · '+note:' · Kiểm tra trước khi chèn.');
      info.classList.toggle('geo-note',!!note);
      cv.hidden=false;
      return !o.conflict;
    }catch(err){
      info.textContent=err.message+' Mở “Vẽ hình từ đề bài” để kiểm tra.';
      info.classList.add('geo-note');return false;
    }
  }
  function geoTeacher(bulk){
    const src=bulk?{value:bulk.text}:$('#e-de'),dlg=document.createElement('dialog');
    const tools=[
      ['line','╱','Đoạn thẳng','điểm đầu|điểm cuối'],['dash','┄','Nét đứt','điểm đầu|điểm cuối'],
      ['point','●','Điểm','vị trí đặt điểm'],['text','T','Ghi chú','vị trí đặt chữ'],
      ['circle','◯','Đường tròn','tâm|một điểm trên đường tròn'],['tri','△','Tam giác','đỉnh thứ nhất|đỉnh thứ hai|đỉnh thứ ba'],
      ['mid','⊙','Trung điểm','đầu thứ nhất của đoạn|đầu còn lại'],
      ['foot','⊥','Đường cao','đỉnh cần hạ đường cao|điểm đầu của đáy|điểm thứ hai của đáy'],
      ['parallel','∥','Song song','điểm đường mới đi qua|điểm đầu của đường gốc|điểm thứ hai của đường gốc'],
      ['perp','⊥','Vuông góc','điểm đường mới đi qua|điểm đầu của đường gốc|điểm thứ hai của đường gốc'],
      ['bis','∠','Phân giác','đỉnh góc|điểm trên cạnh thứ nhất|điểm trên cạnh thứ hai'],
      ['circ','◎','Ngoại tiếp','đỉnh thứ nhất|đỉnh thứ hai|đỉnh thứ ba'],
      ['angle','∡','Đánh dấu góc','đỉnh góc|điểm trên cạnh thứ nhất|điểm trên cạnh thứ hai'],
      ['tick','≃','Gạch bằng','đầu đoạn cần đánh dấu|đầu còn lại'],
      ['tangent','⊣','Tiếp tuyến','tâm đường tròn|tiếp điểm trên đường tròn'],
      ['mediator','⊥','Trung trực','đầu thứ nhất của đoạn|đầu còn lại'],
      ['cross','⋂','Giao điểm','điểm đầu đường thứ nhất|điểm cuối đường thứ nhất|điểm đầu đường thứ hai|điểm cuối đường thứ hai'],
      ['erase','×','Xóa từng nét','nét đã vẽ thêm cần xóa']
    ];
    const sample='Cho đường tròn (O) đường kính AB = 10 cm. Lấy điểm C thuộc đường tròn sao cho AC = 6 cm. Kẻ CH vuông góc với AB tại H.';
    const advanced='Cho tam giác nhọn ABC nội tiếp đường tròn (O). Ba đường cao AD, BE, CF đồng quy tại H. Gọi M là trung điểm của BC. Kẻ đường kính AK. Nối HM.';
    dlg.id='geo-teach';dlg.setAttribute('aria-label','Vẽ hình từ đề bài');
    dlg.innerHTML=`
      <div class="gz-row gz-head"><strong>Vẽ hình từ đề bài</strong><button id="gz-demo">Thử ví dụ</button><button id="gz-advanced">Thử đề nâng cao</button><button id="gz-free">Vẽ tự do</button><button id="gz-close">Đóng ×</button></div>
      <div class="gz-layout"><div class="gz-side">
        <div class="gz-tabs"><button id="gz-a">1. Chọn hình</button><button id="gz-b">2. Vẽ thêm</button></div>
        <div id="gz-base"><small id="gz-stale" style="color:#a53917" hidden>Đề đã thay đổi. Chọn “Lấy đề gốc” để dựng lại theo nội dung mới.</small>
          <label for="gz-src">Nội dung cần dựng hình</label><textarea rows="4" id="gz-src"></textarea>
          <div class="gz-row" style="margin-top:6px"><button id="gz-read">Đọc lại dữ kiện</button><button id="gz-reset">Lấy đề gốc</button></div>
          <small>Sửa lỗi quét ở đây rồi chọn “Đọc lại dữ kiện”. Đề gốc vẫn được giữ nguyên.</small>
          <label for="gz-type">Mẫu hình</label><select id="gz-type">${geomTypes.map((r,i)=>'<option value="'+i+'">'+r[0]+'</option>').join('')}</select>
          <div id="gz-fields"><label id="gz-order" for="gz-points"></label><input id="gz-points" maxlength="16" autocomplete="off">
          <div id="gz-nums"></div><label><input id="gz-values" type="checkbox"> Hiện số đo đã cho</label></div>
          <button id="gz-next" class="gz-main" style="width:100%;margin-top:12px">Vẽ thêm nét và ký hiệu →</button>
          <small>Đổi mẫu, sửa tên điểm, số đo hoặc đọc lại đề sẽ bỏ các nét thêm. Dùng Hoàn tác để khôi phục.</small>
        </div>
        <div id="gz-extra" hidden>
        ${[0,6,12].map((i,k)=>'<div class="gz-title">'+['VẼ CƠ BẢN','DỰNG HÌNH','KÝ HIỆU VÀ CHỈNH SỬA'][k]+'</div><div class="gz-tools">'+tools.slice(i,i+6).map(t=>'<button data-tool="'+t[0]+'"><b aria-hidden="true">'+t[1]+'</b>'+t[2]+'</button>').join('')+'</div>').join('')}
        <label id="gz-namer">Tên / nhãn <input id="gz-name" maxlength="30" placeholder="Tên điểm (tùy chọn)"></label>
        <div class="gz-row"><select id="gz-color" aria-label="Màu nét" style="flex:1"><option value="#17365a">Xanh đậm</option><option value="#08786e">Xanh ngọc</option><option value="#b63627">Đỏ</option><option value="#275cc3">Xanh lam</option><option value="#151515">Đen</option></select><select id="gz-width" aria-label="Độ dày" style="flex:1"><option value="2.3">Nét vừa</option><option value="1.4">Nét mảnh</option><option value="3.5">Nét đậm</option></select></div>
        <small>Chạm vào điểm có sẵn để nối chính xác. Trên điện thoại, vuốt ngang từng nhóm để xem thêm.</small></div>
      </div>
      <div class="gz-work">
        <div class="gz-row"><button id="gz-undo" title="Ctrl + Z">↶ Hoàn tác</button><button id="gz-redo" title="Ctrl + Y">↷ Làm lại</button><button id="gz-clear">Xóa nét thêm</button>
        <label><input type="checkbox" id="gz-snap" checked> Bắt điểm</label><label><input type="checkbox" id="gz-grid"> Lưới</label></div>
        <div id="gz-tip" role="status"></div><div id="gz-note" role="status"></div><div id="gz-status" role="alert"></div>
        <canvas width="1200" height="800" id="gz-board" aria-label="Khung vẽ hình học"></canvas>
        <div class="gz-row gz-foot"><button id="gz-download">Tải PNG</button><button id="gz-sol">Chèn vào lời giải</button><button class="gz-main" id="gz-add">Chèn vào đề</button></div>
        <small id="gz-footer">Kiểm tra ảnh nhỏ trước khi thay. Chọn “Thêm hình mới” để giữ hình cũ. Bản vẽ được giữ khi đóng và mở lại trong cùng màn hình soạn bài.</small>
      </div></div>`;
    document.body.appendChild(dlg);
    const g=id=>dlg.querySelector('#gz-'+id),cv=g('board'),ctx=cv.getContext('2d');
    const original=()=>src.value.replace(/!\[\d*\]\(data:[^)]+\)/g,'').trim();
    const make=(o,text)=>({...o,text,labels:true,marks:[]});
    let state=src.geoDraft||make(geoRead(original()),original()),past=[],future=[],steps=[],mode='line',extra=false,anchors=[],valid=false,hot=null;
    const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1]],sub=(a,b)=>add(a,b,-1),rot=([x,y])=>[-y,x],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
    function unit(v){let l=Math.hypot(...v);if(l<1e-5)throw Error('Hãy chọn hai điểm khác nhau.');return [v[0]/l,v[1]/l];}
    function ray(p,u){
      let t=Math.min(...u.map((v,i)=>Math.abs(v)<1e-8?Infinity:((v>0?(i?393:593):7)-p[i])/v));
      return add(p,u,t);
    }
    function paint(m){
      const [a,b,c]=m.pts,k=m.mode;
      ctx.strokeStyle=ctx.fillStyle=m.color;ctx.lineWidth=m.width;ctx.lineJoin='round';ctx.setLineDash(k==='dash'||k==='foot'?[7,5]:[]);
      function path(...ps){ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();}
      function circle(p,r){ctx.beginPath();ctx.arc(...p,r,0,2*Math.PI);ctx.stroke();}
      function point(p,label=true){
        if(k!=='text'){anchors.push(p);ctx.beginPath();ctx.arc(...p,3.6,0,Math.PI*2);ctx.fill();}
        if(label&&m.name){
          ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
          const w=Math.min(280,ctx.measureText(m.name).width/2+5),x=Math.min(600-w,Math.max(w,p[0])),y=k==='text'?Math.max(12,Math.min(388,p[1])):p[1]+(p[1]<32?19:-18);
          ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.strokeText(m.name,x,y,550);ctx.fillText(m.name,x,y,550);
        }
      }
      if(k==='text'||k==='point'){point(a);return;}
      anchors.push(...m.pts);
      if(k==='line'||k==='dash')path(a,b);
      if(k==='circle'){const r=dist(a,b);if(r>Math.min(a[0],600-a[0],a[1],400-a[1]))throw Error('Đường tròn vượt khung. Chọn bán kính nhỏ hơn.');circle(a,r);}
      if(k==='tri'){if(Math.abs(dot(rot(sub(b,a)),sub(c,a)))<.001)throw Error('Ba đỉnh không được thẳng hàng.');path(a,b,c,a);}
      if(k==='mid')point(add(a,sub(b,a),.5));
      if(k==='cross'){
        const u=sub(b,a),v=sub(m.pts[3],c),den=dot(rot(u),v);
        if(Math.abs(den)<1e-6)throw Error('Hai đường thẳng song song hoặc trùng nhau.');
        const x=add(a,u,dot(rot(sub(c,a)),v)/den);
        if(x[0]<0||x[0]>600||x[1]<0||x[1]>400)throw Error('Giao điểm nằm ngoài khung vẽ.');
        point(x);
      }
      if(k==='tangent'||k==='mediator'){
        const p=k==='tangent'?b:add(a,sub(b,a),.5),v=rot(unit(sub(b,a)));
        path(ray(p,v),ray(p,v.map(x=>-x)));anchors.push(p);
      }
      if(k==='tick'){const p=add(a,sub(b,a),.5),u=rot(unit(sub(b,a)));path(add(p,u,-7),add(p,u,7));}
      if(['parallel','perp','foot'].includes(k)){
        const u=unit(sub(c,b)),v=k==='parallel'?u:rot(u),h=add(b,u,dot(sub(a,b),u));
        if(k==='foot'){
          if(dist(a,h)<2)throw Error('Đỉnh phải nằm ngoài đường đáy.');
          path(a,h);if(dot(sub(h,b),sub(h,c))>0)path(h,dist(h,b)<dist(h,c)?b:c);
          ctx.setLineDash([]);const j=unit(sub(a,h)),w=unit(sub(dist(h,b)>dist(h,c)?b:c,h)),r=Math.min(11,dist(a,h)/2);
          path(add(h,j,r),add(add(h,j,r),w,r),add(h,w,r));point(h);
        }else{path(ray(a,v),ray(a,v.map(x=>-x)));if(k==='perp')anchors.push(h);}
      }
      if(k==='circ'){
        const u=sub(b,a),v=sub(c,a),det=2*dot(rot(u),v);
        if(Math.abs(det)<.001)throw Error('Ba điểm thẳng hàng. Chọn lại điểm thứ ba.');
        const o=add(add(a,rot(u),dot(v,v)/det),rot(v),-dot(u,u)/det),r=dist(o,a);
        if(o[0]-r<0||o[0]+r>600||o[1]-r<0||o[1]+r>400)throw Error('Đường tròn vượt khung. Chọn các điểm gần giữa khung hơn.');
        circle(o,r);point(o);
      }
      if(k==='angle'||k==='bis'){
        const u=unit(sub(b,a)),v=unit(sub(c,a)),t=Math.atan2(dot(rot(u),v),dot(u,v)),start=Math.atan2(u[1],u[0]);
        if(Math.abs(Math.sin(t))<1e-6)throw Error('Chọn ba điểm không thẳng hàng.');
        if(k==='bis')path(a,ray(a,unit(add(u,v))));
        else if(Math.abs(dot(u,v))<.0001)path(add(a,u,12),add(add(a,u,12),v,12),add(a,v,12));
        else{ctx.beginPath();ctx.arc(...a,Math.min(24,dist(a,b)/2,dist(a,c)/2),start,start+t,t<0);ctx.stroke();}
      }
    }
    function mark(m){ctx.save();try{paint(m);}finally{ctx.restore();}}
    function draw(clean=false){
      anchors=[];valid=false;g('status').textContent='';g('note').textContent='';
      const tool=tools.find(t=>t[0]===mode),parts=tool[3].split('|');
      g('tip').textContent=extra?tool[2]+' · '+(steps.length+1)+'/'+parts.length+' · Chọn '+parts[steps.length]+(steps.length?' (Esc để hủy).':'.'):state.t===10?'Chọn mẫu bên trái hoặc mở Vẽ thêm để bắt đầu.':geomTypes[state.t][0]+(state.t===7?' · Hai dây được minh họa vuông góc.':' · Kiểm tra hình trước khi chèn.');
      try{
        ctx.setLineDash([]);
        g('note').textContent=geoRender(ctx,state,state.labels,anchors);
        if(!clean&&g('grid').checked){
          ctx.save();ctx.fillStyle='#829ab680';for(let x=20;x<600;x+=20)for(let y=20;y<400;y+=20)ctx.fillRect(x-1,y-1,2,2);ctx.restore();
        }
        state.marks.forEach(mark);
        valid=!state.conflict&&(state.t!==10||state.marks.length>0);
        if(!clean){
          if(hot&&steps.length&&steps.length+1===parts.length&&steps.every(a=>dist(a,hot)>1)){
            const count=anchors.length;
            ctx.save();ctx.globalAlpha=.45;
            try{mark({mode,pts:[...steps,hot],name:'',width:+g('width').value,color:g('color').value});}
            catch(_){}finally{anchors.length=count;ctx.restore();}
          }
          ctx.save();ctx.strokeStyle='#ec781f';ctx.lineWidth=2;
          for(const p of steps.concat(hot?[hot]:[])){ctx.beginPath();ctx.arc(...p,7,0,Math.PI*2);ctx.stroke();}
          ctx.restore();
        }
      }catch(e){g('status').textContent=e.message;}
      if(state.pending)g('tip').textContent='Mở Chọn hình → Đọc lại dữ kiện để cập nhật hình.';
      else if(state.conflict)g('tip').textContent='Dữ kiện mâu thuẫn. Sửa nội dung và đọc lại trước khi chèn.';
      for(const id of ['add','sol','download'])g(id).disabled=state.pending||!valid||!!steps.length;
      g('undo').disabled=!steps.length&&!past.length;g('redo').disabled=!future.length;
      g('clear').disabled=!state.marks.length&&!steps.length;
    }
    function tab(on){
      extra=on;steps=[];hot=null;
      g('base').hidden=on;g('extra').hidden=!on;
      g('a').setAttribute('aria-pressed',!on);g('b').setAttribute('aria-pressed',on);
      dlg.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',mode===b.dataset.tool));
      g('namer').hidden=!['text','point','mid','circ','foot','cross'].includes(mode);
      g('name').placeholder=mode==='text'?'Nhập ghi chú':'Tên điểm (tùy chọn)';
      draw();
    }
    function fields(){
      const row=geomTypes[state.t];
      [...g('nums').children].forEach((l,i)=>l.firstChild.textContent=row[i+2].replace(/[A-Z]{2,3}/g,x=>[...x].map(a=>state.names[row[1].indexOf(a)]||a).join('')));
    }
    // loadState đưa trạng thái lên màn hình. save và restore lưu các bước để hoàn tác hoặc làm lại khi vẽ.
    function loadState(){
      g('stale').hidden=!state.originChanged;const row=geomTypes[state.t];g('src').value=state.text;g('type').value=state.t;g('fields').hidden=state.t===10||state.t===23;
      g('order').textContent='Tên điểm theo thứ tự '+row[1];g('points').value=state.names;g('values').checked=state.labels;
      g('points').readOnly=!!state.steps?.length||state.t===23;
      if(g('points').readOnly)g('order').textContent='Đổi tên điểm trong nội dung rồi đọc lại';
      g('values').disabled=!!(state.sketch||state.derived||state.conflict);
      if(g('values').disabled)g('values').checked=false;
      g('nums').innerHTML=row.slice(2).map((label,i)=>'<label>'+label+'<input class="gz-num" inputmode="decimal" placeholder="Số đo"></label>').join('');
      dlg.querySelectorAll('.gz-num').forEach((el,i)=>el.value=state.vals[i]??'');fields();tab(extra);
    }
    function save(){
      past.push(JSON.stringify(state));if(past.length>60)past.shift();future=[];steps=[];hot=null;
    }
    function change(o,text){save();state=make(o,text);extra=false;loadState();}
    function restore(from,to){
      if(!from.length)return;
      to.push(JSON.stringify(state));state=JSON.parse(from.pop());loadState();
    }
    g('undo').onclick=()=>{if(steps.length){steps.pop();hot=null;draw();}else restore(past,future);};
    g('redo').onclick=()=>restore(future,past);
    g('clear').onclick=()=>{save();state.marks=[];draw();};
    g('grid').onchange=g('snap').onchange=()=>{hot=null;draw();};
    g('a').onclick=()=>tab(false);g('b').onclick=g('next').onclick=()=>tab(true);
    g('demo').onclick=()=>change(geoRead(sample),sample);
    g('advanced').onclick=()=>change(geoRead(advanced),advanced);
    g('reset').onclick=()=>change(geoRead(original()),original());
    g('read').onclick=()=>change(geoRead(g('src').value),g('src').value);
    function free(){change({t:10,names:'',vals:[]},g('src').value);mode='line';tab(true);}
    g('free').onclick=free;
    g('type').onchange=()=>{
      const t=+g('type').value;if(t===10)return free();
      if(t===23)return change(geoRead(g('src').value),g('src').value);
      change({t,names:geomTypes[t][1],vals:geomTypes[t].slice(2).map(()=>'')},g('src').value);
    };
    g('fields').oninput=e=>{
      save();state.names=g('points').value.toUpperCase().replace(/[\s,]/g,'');
      state.vals=Array.from(dlg.querySelectorAll('.gz-num'),el=>el.value);
      state.labels=g('values').checked;
      if(e.target!==g('values')){
        state.marks=[];
        if(state.vals.every(x=>x.trim())){
          state.example=null;state.sketch=false;state.derived=false;
          if(!state.conflict){state.notice='';g('values').disabled=false}
        }else if(state.example){
          state.example=state.example.map((v,i)=>state.vals[i].trim()||v);
        }
      }
      fields();draw();
    };
    g('src').oninput=()=>{state.text=g('src').value;state.pending=true;draw();};
    dlg.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{mode=b.dataset.tool;g('name').value='';tab(true);if(mode==='text')g('name').focus();});
    function locate(e){
      const r=cv.getBoundingClientRect(),p=[600*(e.clientX-r.left)/r.width,400*(e.clientY-r.top)/r.height];
      if(!g('snap').checked||mode==='erase'||mode==='text')return p;
      let best=12*600/r.width,q=null;
      for(const a of anchors){const d=dist(p,a);if(d<best){q=a;best=d;}}
      return q||(g('grid').checked?p.map(x=>Math.round(x/20)*20):p);
    }
    cv.onpointermove=e=>{if(extra&&e.pointerType==='mouse'){hot=locate(e);draw();}};
    cv.onpointerleave=()=>{hot=null;draw();};
    cv.onclick=e=>{
      if(state.pending){tab(false);return;}if(!extra)tab(true);if(!valid&&state.t!==10){tab(false);return;}
      const p=locate(e),name=g('name').value.trim();hot=null;
      if(mode==='erase'){
        let i=state.marks.length;
        while(i--){
          ctx.clearRect(0,0,600,400);mark(state.marks[i]);
          if(ctx.getImageData(Math.round(p[0]*2)-12,Math.round(p[1]*2)-12,25,25).data.some((v,j)=>j%4===3&&v)){
            save();state.marks.splice(i,1);draw();return;
          }
        }
        draw();g('status').textContent='Chỉ xóa được nét vẽ thêm. Hãy chọn ngay trên nét.';return;
      }
      if(mode==='text'&&!name){g('name').focus();g('status').textContent='Nhập nội dung ghi chú trước.';return;}
      if((mode==='cross'?steps.slice(steps.length<2?0:2):steps).some(q=>dist(q,p)<1)){g('status').textContent='Chọn một điểm khác.';return;}
      const pts=[...steps,p];
      if(pts.length<tools.find(t=>t[0]===mode)[3].split('|').length){steps=pts;draw();return;}
      const m={mode,pts,name:g('namer').hidden?'':name,color:g('color').value,width:+g('width').value};
      try{mark(m);}catch(err){draw();g('status').textContent=err.message;return;}
      save();state.marks.push(m);g('name').value='';draw();
    };
    dlg.onkeydown=e=>{
      if(e.key==='Escape'&&steps.length){e.preventDefault();steps=[];hot=null;draw();}
      if((e.ctrlKey||e.metaKey)&&!e.target.matches('input,textarea')&&['z','y'].includes(e.key.toLowerCase())){
        e.preventDefault();g(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click();
      }
    };
    // png vẽ lại ở chế độ xuất ảnh. bindImageTarget xác định ảnh cần thay hoặc nơi chèn trong ô văn bản.
    function png(){draw(true);const url=cv.toDataURL('image/png');draw();return url;}
    // Keep the destination independent for the question and its solution.
    function bindImageTarget(target,button,label){
      const before=target.value;
      const images=Array.from(before.matchAll(/!\[(\d*)\]\((data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+)\)/gi));
      const picker=document.createElement('select');
      picker.add(new Option('Thêm hình mới','-1'));
      let choice=-1;
      if(images.length){
        const row=document.createElement('div'),title=document.createElement('label'),thumb=document.createElement('img');
        row.className='gz-row';row.style.marginTop='8px';
        picker.id=button.id+'-target';title.htmlFor=picker.id;title.textContent=label;
        title.style.minWidth='70px';picker.style.width='auto';picker.style.flex='1';
        thumb.alt='Hình sẽ được thay';thumb.style.cssText='width:72px;height:48px;object-fit:contain;background:white;border-radius:5px';
        images.forEach((m,i)=>picker.add(new Option('Thay hình '+(i+1),String(i))));
        // Older drawings were exported as 1200 × 800 PNGs at display width 480.
        const drawing=images.map((m,i)=>{
          if(m[1]!=='480'||!m[2].startsWith('data:image/png;base64,'))return -1;
          try{
            const bytes=atob(m[2].split(',')[1].slice(0,32));
            return bytes.slice(16,24)==='\x00\x00\x04\xb0\x00\x00\x03\x20'?i:-1;
          }catch{return -1;}
        }).filter(i=>i>=0);
        if(target.geoLast){
          const hits=images.map((m,i)=>m[2]===target.geoLast.url?i:-1).filter(i=>i>=0);
          if(hits.length===1)choice=hits[0];
          else if(hits.includes(target.geoLast.index)&&target.geoLast.text===before)choice=target.geoLast.index;
        }else if(drawing.length===1)choice=drawing[0];
        if(choice<0)picker.options[0].text='Chọn hình cần thay hoặc thêm mới';
        if(choice<0){
          picker.options[0].value='-2';
          picker.add(new Option('Thêm hình mới','-1'));
          choice=-2;
        }
        picker.value=String(choice);
        picker.onchange=()=>{
          choice=Number(picker.value);
          thumb.hidden=choice<0;
          if(choice>=0)thumb.src=images[choice][2];
          button.textContent=choice>=0?'Thay hình '+(choice+1)+' trong '+label.toLowerCase():'Chèn vào '+label.toLowerCase();
        };
        row.append(title,picker,thumb);g('download').parentElement.before(row);picker.onchange();
      }
      button.onclick=()=>{
        if(!valid||steps.length||state.pending)return;
        if(choice===-2){picker.focus();g('status').textContent='Chọn hình muốn thay hoặc chọn Thêm hình mới.';return;}
        if(target.value!==before){g('status').textContent='Nội dung đã thay đổi. Đóng và mở lại công cụ để chọn đúng hình.';return;}
        const url=png(),old=images[choice];
        if(old){
          const start=old.index+old[0].indexOf(old[2]);
          target.value=before.slice(0,start)+url+before.slice(start+old[2].length);
        }else target.value=before.trimEnd()+'\n\n![480]('+url+')\n';
        target.geoLast={url,index:old?choice:images.length,text:target.value};
        target.dispatchEvent(new Event('input',{bubbles:true}));dlg.close();
        toast((old?'Đã thay hình. ':'Đã chèn hình. ')+'Kiểm tra bản xem trước rồi lưu bài.','ok');
      };
    }
    if(bulk){
      g('sol').hidden=true;
      g('footer').textContent='Chèn thêm hình vào câu đang xem. Ảnh gốc được giữ nguyên. Kiểm tra lại trước khi lưu đề.';
      g('add').onclick=()=>{if(valid&&!steps.length&&!state.pending&&bulk.insert(png()))dlg.close()};
    }else{
      bindImageTarget(src,g('add'),'Đề');
      bindImageTarget($('#e-lg'),g('sol'),'Lời giải');
    }
    g('download').onclick=()=>{const a=document.createElement('a');a.href=png();a.download='hinh-hoc.png';a.click();};
    g('close').onclick=()=>dlg.close();
    dlg.onclose=()=>{state.origin=original();src.geoDraft=state;dlg.remove();};
    if(src.geoDraft&&state.origin!==original())state.originChanged=true;loadState();dlg.showModal();
  }
  // viewEditor dùng chung khi tạo và sửa một câu. Khi có id, DB.getProblemFull nạp cả đáp án vào biểu mẫu.
  async function viewEditor(id) {
    if (!(await gvOnly())) return;
    var p = id ? await DB.getProblemFull(id) : null;
    if (id && !p) { V.innerHTML = '<div class="card"><h1>Không tìm thấy bài ' + h(id) + '</h1></div>'; return; }
    p = p || { tieu_de: '', dang: '', do_kho: 2, loai: 'dien_so', de: '', lua_chon: ['', '', '', ''], dap_an: '', goi_y: '', loi_giai: '' };
    var st = {
      loai: p.loai,
      lua_chon: (p.lua_chon || ['', '', '', '']).slice(),
      dapTN: p.loai === 'trac_nghiem' ? p.dap_an : null,
      dapTF: p.loai === 'dung_sai' ? TF.normalize(p.dap_an) : '????',
      dapSo: p.loai === 'dien_so' ? p.dap_an : '',
      dapTL: p.loai === 'tu_luan' ? (p.dap_an || '') : ''
    };
    var tags = await DB.tags();
    var sets = Object.keys((await DB.listProblems()).reduce(function (o, x) { if (x.bo_de && x.mine) o[x.bo_de] = 1; return o; }, {})).sort();

    V.innerHTML =
      '<div class="crumbs"><a href="#/giao-vien">Giáo viên</a> / ' + (id ? 'Sửa <span class="mono">' + h(id) + '</span>' : 'Bài mới') + '</div>' +
      '<div class="editor live-editor">' +
      '<section class="card ed-form">' +
        '<h1>' + (id ? 'Sửa bài ' + h(id) : 'Bài mới') + '</h1>' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="e-dang">Dạng bài</label><input id="e-dang" class="input" list="dl-dang" value="' + h(p.dang) + '" placeholder="Chọn hoặc gõ dạng mới">' +
            '<datalist id="dl-dang">' + tags.map(function (t) { return '<option value="' + h(t) + '">'; }).join('') + '</datalist></div>' +
          '<div><label class="lbl" for="e-kho">Độ khó</label><select id="e-kho" class="input">' +
            [1, 2, 3].map(function (k) { return '<option value="' + k + '"' + (p.do_kho === k ? ' selected' : '') + '>' + KHO[k] + '</option>'; }).join('') + '</select></div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="e-set">Bộ đề <span class="muted">(không bắt buộc)</span></label><input id="e-set" class="input" maxlength="120" list="dl-set" value="' + h(p.bo_de || '') + '" placeholder="VD: Đề thi thử lần 1">' +
            '<datalist id="dl-set">' + sets.map(function (t) { return '<option value="' + h(t) + '">'; }).join('') + '</datalist></div>' +
          '<div><span class="lbl">Phạm vi</span><label class="check"><input type="checkbox" id="e-rieng"' + (p.rieng ? ' checked' : '') + '> Chỉ dùng trong đề thi (ẩn ở mục Bài tập)</label></div>' +
        '</div>' +
        '<label class="lbl" for="e-title">Tên bài <span class="muted">(để trống sẽ lấy câu đầu của đề)</span></label>' +
        '<input id="e-title" class="input" maxlength="120" value="' + h(p.tieu_de) + '">' +
        '<div class="live-pair"><div><label class="lbl" for="e-de">Đề bài</label>' +
        '<textarea id="e-de" class="input mono tall" spellcheck="false" placeholder="Cho phương trình x^2 - 5x + 6 = 0. Tính x_1 + x_2.">' + h(p.de) + '</textarea></div>' +
        '<div class="live-right"><div class="lbl" id="live-heading">Xem trước đề bài</div><div id="live-question" role="region" aria-labelledby="live-heading" class="statement" tabindex="0"></div></div></div>' +
        '<div class="live-bottom"><div class="live-settings">' +
        '<div class="actions"><button type="button" class="btn" id="geo-open">Vẽ hình từ đề bài</button></div><div id="geo-auto" hidden><p id="geo-info" class="small muted" role="status"></p><canvas width="1200" height="800" style="width:100%;height:auto;background:white;border-radius:12px" aria-label="Hình dựng tự động"></canvas><button type="button" class="btn btn-primary" id="geo-insert">Chèn hình vào đề</button></div>' +
        '<span class="lbl">Kiểu trả lời</span>' +
        '<div class="seg" id="e-loai">' +
          '<button type="button" data-v="dien_so">Điền đáp số</button><button type="button" data-v="trac_nghiem">Trắc nghiệm A–D</button><button type="button" data-v="dung_sai">Đúng/Sai a–d</button><button type="button" data-v="tu_luan">✍️ Tự luận</button>' +
        '</div>' +
        '<div id="e-ans"></div>' +
        '<label class="lbl" for="e-goiy">Gợi ý <span class="muted">(không bắt buộc)</span></label>' +
        '<textarea id="e-goiy" class="input mono" spellcheck="false">' + h(p.goi_y) + '</textarea>' +
        '<label class="lbl" for="e-lg">Lời giải</label>' +
        '<textarea id="e-lg" class="input mono tall" spellcheck="false">' + h(p.loi_giai) + '</textarea>' +
        '<div id="e-err"></div>' +
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" id="e-save">' + (id ? 'Lưu thay đổi' : 'Đăng bài') + '</button>' +
          '<a class="btn" href="#/giao-vien">Huỷ</a>' +
        '</div>' +
      '</div>' +
      '<section class="ed-preview">' +
        '<div class="card problem"><div class="muted small">XEM TRƯỚC TOÀN BỘ BÀI</div><div id="pv"></div></div>' +
        cheatHtml() +
      '</section></div></section></div>';

    $('#geo-open').onclick=()=>geoTeacher();
    (function(){
      const src=$('#e-de'), box=$('#geo-auto'), info=$('#geo-info'), cv=box.querySelector('canvas'), insert=$('#geo-insert');
      let delay;
      function preview(){
        clearTimeout(delay);box.hidden=true;insert.disabled=true;
        if(!src.isConnected||/!\[\d*\]\(data:image\//.test(src.value))return;
        const o=geoRead(src.value);
        if(o.t===10)return;
        box.hidden=false;insert.disabled=!geoPreview(o,cv,info);
      }
      src.addEventListener('input',()=>{clearTimeout(delay);box.hidden=true;delay=setTimeout(preview,300);});
      insert.onclick=()=>{preview();if(insert.disabled)return;
        const text=src.value.trimEnd(),url=cv.toDataURL('image/png');
        src.geoDraft={...geoRead(text),text,origin:text.trim(),labels:true,marks:[]};
        src.value=text+'\n\n![480]('+url+')\n';
        src.geoLast={url,index:0,text:src.value};
        src.dispatchEvent(new Event('input',{bubbles:true}));toast('Đã chèn hình vào đề bài.','ok');};
      preview();
    })();
    function drawAns() {
      $$('#e-loai button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === st.loai); });
      var box = $('#e-ans');
      if (st.loai === 'dung_sai') {
        box.innerHTML = '<p class="muted">Nhập 4 ý và chọn đáp án cho từng ý.</p>' + st.lua_chon.map(function (o,i) {
          return '<label class="tf-line"><span><b>'+'abcd'[i]+')</b><input class="input tf-edit" data-i="'+i+'" value="'+h(o)+'"></span><select class="input tf-key" data-i="'+i+'"><option value="?">Chọn</option><option value="D"'+(st.dapTF[i]==='D'?' selected':'')+'>Đúng</option><option value="S"'+(st.dapTF[i]==='S'?' selected':'')+'>Sai</option></select></label>';
        }).join('');
        $$('.tf-edit').forEach(function (e) { e.oninput=function(){st.lua_chon[+e.dataset.i]=e.value;drawPreview();}; });
        $$('.tf-key').forEach(function (e) { e.onchange=function(){var a=st.dapTF.padEnd(4,'?').split('');a[+e.dataset.i]=e.value;st.dapTF=a.join('');drawPreview();}; });
      } else if (st.loai === 'trac_nghiem') {
        box.innerHTML = '<span class="lbl">Phương án <span class="muted">– bấm chữ cái để chọn đáp án đúng</span></span>' +
          st.lua_chon.map(function (o, i) {
            return '<div class="opt-edit"><button type="button" class="pick' + (st.dapTN === i ? ' on' : '') + '" data-i="' + i + '" title="Chọn ' + 'ABCD'[i] + ' là đáp án đúng">' + 'ABCD'[i] + '</button>' +
              '<input class="input mono grow opt-in" data-i="' + i + '" value="' + h(o) + '" spellcheck="false"></div>';
          }).join('');
        $$('.pick').forEach(function (b) { b.onclick = function () { st.dapTN = +b.getAttribute('data-i'); drawAns(); drawPreview(); }; });
        $$('.opt-in').forEach(function (inp) { inp.addEventListener('input', function () { st.lua_chon[+inp.getAttribute('data-i')] = inp.value; drawPreview(); }); });
      } else if (st.loai === 'tu_luan') {
        box.innerHTML = '<div class="tl-edhint"><b>✍️ Bài tự luận</b> – học sinh nộp <b>ảnh chụp bài làm</b> hoặc <b>viết trên bảng vẽ</b>, AI chấm theo thang 10 dựa trên ô <b>Lời giải</b> bên dưới (hãy viết đầy đủ các bước; có thể ghi điểm từng ý, VD “(1 điểm)”). Thầy cô xem và chấm lại ở mục Giáo viên → Tự luận.</div>' +
          '<label class="lbl" for="e-daptl">Đáp số / kết luận cuối <span class="muted">(không bắt buộc – giúp AI chấm chuẩn hơn)</span></label>' +
          '<input id="e-daptl" class="input mono" value="' + h(st.dapTL) + '" placeholder="VD: x = 2; y = -1   ·   Vậy tứ giác ABCD nội tiếp">';
        $('#e-daptl').addEventListener('input', function (e) { st.dapTL = e.target.value; });
      } else {
        box.innerHTML = '<label class="lbl" for="e-dapso">Đáp số đúng</label>' +
          '<input id="e-dapso" class="input mono" value="' + h(st.dapSo) + '" placeholder="VD: 2   ·   -1; 2   ·   sqrt(3)   ·   3/4   ·   vô nghiệm">' +
          '<div class="ans-preview" id="e-dapso-pv"></div>' +
          '<p class="muted small">Nhiều đáp số: dấu <code>;</code> (không cần thứ tự). Nhiều cách viết được chấp nhận: dấu <code>|</code>, vd <code>0 | vô nghiệm</code>.</p>';
        var inp = $('#e-dapso');
        var pv = $('#e-dapso-pv');
        var upd = function () { var d = Checker.describeSpec(inp.value); pv.innerHTML = d ? '<span class="muted">Chấm đúng khi học sinh nhập:</span> <b class="mono">' + h(d) + '</b>' : ''; };
        inp.addEventListener('input', function () { st.dapSo = inp.value; upd(); });
        upd();
      }
    }

    const memo=new Map();
    // mathField giữ nguyên trường cũ chưa sửa và nhớ kết quả chuyển đổi. collect ghép các ô thành một bài
    // dùng chung cho drawPreview và nút lưu. Đối chiếu #e-de với #live-question tại đây.
    function mathField(key,value,original){
      if(id&&value===original)return value;
      const old=memo.get(key);
      if(old&&old.value===value)return old.text;
      const text=easyMath.convert(value);
      memo.set(key,{value,text});return text;
    }
    function collect() {
      return {
        id: id || null,
        tieu_de: mathField('title',$('#e-title').value,p.tieu_de), dang: $('#e-dang').value, do_kho: +$('#e-kho').value,
        loai: st.loai, de: mathField('de',$('#e-de').value,p.de),
        lua_chon: st.loai === 'trac_nghiem' || st.loai === 'dung_sai' ? st.lua_chon.map((x,i)=>mathField('opt'+i,x,p.lua_chon?.[i])) : null,
        dap_an: st.loai === 'dung_sai' ? st.dapTF : st.loai === 'trac_nghiem' ? st.dapTN : st.loai === 'tu_luan' ? st.dapTL : st.dapSo,
        goi_y: mathField('hint',$('#e-goiy').value,p.goi_y), loi_giai: mathField('solution',$('#e-lg').value,p.loi_giai),
        bo_de: $('#e-set').value, rieng: $('#e-rieng').checked
      };
    }

    let lastQuestion,questionHTML;
    function drawPreview() {
      var q = collect();
      if(q.de!==lastQuestion){
        const live=$('#live-question'),src=$('#e-de');
        const stayAtEnd=src.selectionEnd===src.value.length&&document.activeElement===src;
        const y=live.scrollTop;
        lastQuestion=q.de;
        questionHTML=q.de.trim()?R.block(q.de):'<p class="muted">Đề bài sẽ hiện ở đây.</p>';
        live.innerHTML=questionHTML;
        live.scrollTop=stayAtEnd?live.scrollHeight:y;
        live.querySelectorAll('img').forEach(img=>img.addEventListener('load',()=>{
          if(stayAtEnd&&src.selectionEnd===src.value.length&&live.contains(img))live.scrollTop=live.scrollHeight;
        },{once:true}));
      }
      var title = q.tieu_de.trim() || (q.de.trim() ? q.de.trim().split('\n')[0].slice(0, 70) : 'Tên bài');
      $('#pv').innerHTML =
        '<h2 class="p-h1">' + R.inline(title) + '</h2>' +
        '<div class="p-meta">' + khoChip(q.do_kho) + (q.dang ? '<span class="chip chip-tag">' + h(q.dang) + '</span>' : '') + '<span class="chip chip-loai">' + LOAI[q.loai] + '</span></div>' +
        '<div class="statement">' + questionHTML + '</div>' +
        (q.loai === 'dung_sai' ? TF.statements(q) + '<div class="answer-key">'+h(TF.format(q.dap_an))+'</div>' : q.loai === 'trac_nghiem' ? '<div class="opts">' + q.lua_chon.map(function (o, i) {
          return '<div class="opt' + (q.dap_an === i ? ' correct' : '') + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + (o.trim() ? R.inline(o) : '<span class="muted">…</span>') + '</span></div>';
        }).join('') + '</div>' : q.loai === 'tu_luan' ? '<div class="tl-edhint small">✍️ Học sinh trả lời bằng ảnh chụp / bảng vẽ – AI chấm thang 10.</div>' : '') +
        (q.goi_y.trim() ? '<div class="pv-sec"><b>Gợi ý</b>' + R.block(q.goi_y) + '</div>' : '') +
        (q.loi_giai.trim() ? '<div class="pv-sec"><b>Lời giải</b>' + R.block(q.loi_giai) + '</div>' : '');
      var errs = [];
      [q.de, q.goi_y, q.loi_giai].concat(q.lua_chon || []).forEach(function (t) { errs = errs.concat(R.texErrors(t)); });
      $('#e-err').innerHTML = errs.length ? '<div class="err-box"><b>Lỗi công thức</b><ul>' + errs.map(function (e) { return '<li>' + h(e) + '</li>'; }).join('') + '</ul></div>' : '';
    }

    $$('#e-loai button').forEach(function (b) { b.onclick = function () { st.loai = b.getAttribute('data-v'); drawAns(); drawPreview(); }; });
    ['#e-title', '#e-dang', '#e-de', '#e-goiy', '#e-lg'].forEach(function (s) { $(s).addEventListener('input', drawPreview); });
    bindCheat();
    $('#e-kho').addEventListener('change', drawPreview);
    // Nút lưu kiểm tra công thức, gọi DB.saveProblem rồi chuyển sang trang bài vừa lưu.
    $('#e-save').onclick = async function () {
      var q = collect();
      var texErr = [q.de, q.goi_y, q.loi_giai].concat(q.lua_chon || []).some(function (t) { return R.texErrors(t).length; });
      if (texErr) { toast('Sửa lỗi công thức trước khi lưu', 'err'); return; }
      try {
        var newId = await DB.saveProblem(q);
        toast((id ? 'Đã lưu ' : 'Đã đăng bài ') + newId, 'ok');
        go('#/bai/' + newId);
      } catch (e) { toast(e.message, 'err'); }
    };
    drawAns();
    drawPreview();
  }

  // ======================================================================
  // Dán nhiều bài
  // ======================================================================
  // viewBulk nhận đề dạng văn bản. upload đọc Word, run tách và kiểm tra từng câu, save lưu cả danh sách.
  // Dữ liệu từ aiRun cũng đi qua màn hình này để giáo viên kiểm tra trước khi lưu.
  async function viewBulk() {
    if (!(await gvOnly())) return;
    var target = CONTEST_DRAFT, back = target ? (target.cid ? '#/cuoc-thi/' + target.cid + '/sua' : '#/cuoc-thi/moi') : '';
    V.innerHTML =
      (target ? '<div class="crumbs"><a href="#/cuoc-thi">Cuộc thi</a> / <a href="' + back + '">' + h(target.c.ten || (target.cid ? 'Sửa cuộc thi' : 'Tạo mới')) + '</a> / Nhập câu từ Word</div>'
        : '<div class="crumbs"><a href="#/giao-vien">Giáo viên</a> / Nhập đề Word</div>') +
      '<div class="page-head"><h1>Nhập đề từ Word</h1></div>' +
      '<p class="muted lead">Chọn file .docx hoặc dán nội dung theo mẫu. Hỗ trợ trắc nghiệm A–D, Đúng/Sai a–d và trả lời ngắn. Mỗi câu có dòng “Đáp án:” và có thể thêm “Lời giải:”. Xem trước và sửa nội dung trước khi lưu.</p>' +
      '<div class="editor">' +
      '<section class="card ed-form">' +
        '<div class="word-drop" id="word-drop"><label for="word-file"><b>Chọn hoặc kéo thả file Word</b> · .docx, tối đa 10 MB</label><input id="word-file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><p><a href="' + window.ON10_SAMPLE_DOCX + '" download="De_mau_On10.docx">Tải đề Word mẫu Ôn Toán 10</a></p><p class="muted small">Đọc file ngay trên trình duyệt. Tự chuyển ảnh (PNG/JPG), công thức Word và MathType sang dạng hiển thị trên web. Hình vẽ bằng Shapes, biểu đồ, ảnh WMF/EMF chưa chuyển được sẽ được đánh dấu để sửa; không tự bỏ qua.</p><div id="word-status" role="status" aria-live="polite"></div></div>' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="b-set">Tên bộ đề</label><input class="input" id="b-set" maxlength="120" placeholder="VD: Thi thử lần 1 – Toán 9" value="' + h(target ? target.c.ten : IMPORT_NAME) + '"></div>' +
          '<div><label class="lbl" for="b-topic">Dạng bài chung <span class="muted">(cho câu chưa ghi Dạng:)</span></label><input class="input" id="b-topic" value="Chưa phân loại" maxlength="120"></div>' +
        '</div>' +
        (target ? '<p class="warn-box" id="b-own">Câu nhập ở đây chỉ thuộc đề thi này, <b>không đưa vào ngân hàng chung</b> và học sinh không thấy ở mục Bài tập. Xoá cuộc thi thì các câu này bị xoá theo.</p>'
          : '<p class="muted small" id="b-own">“Lưu và tạo cuộc thi”: câu chỉ thuộc cuộc thi đó, không đưa vào ngân hàng chung.</p><label class="check"><input type="checkbox" id="b-rieng" checked> Chỉ dùng trong đề thi <span class="muted">(khi “Chỉ thêm vào ngân hàng”: học sinh không thấy ở mục Bài tập; mở cho luyện tập sau được)</span></label>') +
        '<div class="actions"><button type="button" class="btn btn-sm" id="b-sample">Chèn mẫu</button><button type="button" class="btn btn-sm" id="b-clear">Xoá trắng</button></div>' +
        '<textarea id="b-text" class="input mono huge" spellcheck="false" placeholder="Câu 1. ...">' + h(BULK_TEXT) + '</textarea>' +
        '<div id="b-sum" role="status"></div><label class="check"><input type="checkbox" id="b-reviewed">Tôi đã kiểm tra đủ câu, nội dung và đáp án trong bản xem trước.</label>' +
        '<div class="actions">' + (target ? '<button type="button" class="btn btn-primary" id="b-add">Thêm vào đề thi</button><a class="btn" href="' + back + '">Quay lại đề thi</a>'
          : '<button type="button" class="btn btn-primary" id="b-add">Lưu và tạo cuộc thi</button><button type="button" class="btn" id="b-bank">Chỉ thêm vào ngân hàng</button>') + '</div>' +
      '</section>' +
      '<section class="ed-preview" id="b-pv"></section></div>';

    var ta = $('#b-text'), result = { items: [] }, timer = null, reading = false, saving = false;
    // Đề quét và Word cùng đi qua đây. Chỉ tạo canvas khi câu hỏi sắp hiện trên màn hình.
    const geoObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting&&entry.target.isConnected){
        geoObserver.unobserve(entry.target);entry.target.showFigure();
      }
    },{rootMargin:'300px'}):null;
    function bulkFigure(card,item,model){
      const area=document.createElement('div'),btn=document.createElement('button');
      area.className='geo-scan';
      btn.type='button';btn.className='btn btn-sm';btn.textContent='Vẽ hình từ đề bài';
      btn.onclick=()=>{
        if(reading||saving||ta.value!==BULK_TEXT)return;
        const before=ta.value;
        geoTeacher({text:item.p.de,insert(url){
          if(!ta.isConnected||ta.value!==before||reading||saving){
            toast('Đề đã thay đổi. Mở lại câu cần chèn hình.','err');return false;
          }
          const lines=before.split('\n');
          lines.splice(item.statementEnd,0,'![480]('+url+')');
          ta.value=lines.join('\n');
          ta.dispatchEvent(new Event('input',{bubbles:true}));
          toast('Đã chèn hình vào câu '+item.no+'. Kiểm tra lại trước khi lưu.','ok');return true;
        }});
      };
      area.append(btn);
      card.querySelector('.statement').after(area);
      if(/!\[\d*\]\(data:image\//.test(item.p.de))return;
      area.showFigure=()=>{
        const cv=document.createElement('canvas'),info=document.createElement('div');
        cv.width=600;cv.height=400;cv.setAttribute('aria-label','Hình dự kiến cho câu '+item.no);
        info.className='small';area.prepend(info,cv);
        geoPreview(model,cv,info);
      };
      if(geoObserver)geoObserver.observe(area);else area.showFigure();
    }
    ta.addEventListener('keydown',quickMathKey);
    function run(reset) {
      if (!ta.isConnected) return;
      if (reset !== false) $('#b-reviewed').checked = false;
      BULK_TEXT = ta.value;
      result = BulkParser.parse(ta.value);
      result.items.forEach(({p})=>{
        for(const key of ['de','goi_y','loi_giai','tieu_de'])if(p[key])p[key]=easyMath.convert(p[key]);
        if(Array.isArray(p.lua_chon))p.lua_chon=p.lua_chon.map(easyMath.convert);
      });
      var items = result.items;
      items.forEach(function(it){ if(it.p.dang==='Chưa phân loại')it.p.dang=$('#b-topic').value.trim()||'Chưa phân loại'; it.errors=Array.from(new Set(it.errors.concat(DB.validate(it.p)))); });
      var bad = items.filter(function (x) { return x.errors.length; }).length;
      $('#b-sum').innerHTML = !items.length
        ? '<p class="muted">Chưa tìm thấy bài nào (mỗi bài bắt đầu bằng "Câu 1." …).</p>'
        : '<p>' + items.length + ' bài · <b class="' + (bad ? 'warn' : 'ok') + '">' + (bad ? bad + ' bài có lỗi' : 'không có lỗi') + '</b>' +
          (result.ignored ? ' · <span class="muted">bỏ qua ' + result.ignored + ' dòng trước "Câu 1"</span>' : '') + '</p>';
      var add = $('#b-add'), bank = $('#b-bank');
      if(result.error) $('#b-sum').innerHTML='<p class="err-box">'+h(result.error)+'</p>';
      add.disabled = reading || saving || !items.length || bad > 0 || !!result.error || !$('#b-reviewed').checked;
      if (bank) bank.disabled = add.disabled;
      add.textContent = bad ? 'Sửa ' + bad + ' câu lỗi trước khi lưu' : !items.length ? (target ? 'Thêm vào đề thi' : 'Lưu và tạo cuộc thi')
        : target ? 'Thêm ' + items.length + ' câu vào đề thi' : 'Lưu ' + items.length + ' câu và tạo cuộc thi';
      if (bank) bank.textContent = items.length && !bad ? 'Chỉ thêm ' + items.length + ' câu vào ngân hàng' : 'Chỉ thêm vào ngân hàng';
      var counts={trac_nghiem:0,dung_sai:0,dien_so:0,tu_luan:0};items.forEach(function(it){counts[it.p.loai]++;});
      geoObserver?.disconnect();
      $('#b-pv').innerHTML = (items.length?'<p><b>Xem trước</b> · '+counts.trac_nghiem+' trắc nghiệm · '+counts.dung_sai+' Đúng/Sai · '+counts.dien_so+' trả lời ngắn'+(counts.tu_luan?' · '+counts.tu_luan+' tự luận':'')+'</p>':'') + items.map(function (it) {
        var q = it.p;
        return '<div class="card problem' + (it.errors.length ? ' has-err' : '') + '">' +
          '<div class="muted small">CÂU ' + it.no + ' · ' + LOAI[q.loai].toUpperCase() + '</div>' +
          '<div class="p-meta">' + khoChip(q.do_kho) + '<span class="chip chip-tag">' + h(q.dang) + '</span></div>' +
          '<div class="statement">' + R.block(q.de) + '</div>' +
          (q.loai === 'dung_sai' ? TF.statements(q) + '<div class="answer-key">'+h(TF.format(q.dap_an))+'</div>' : q.loai === 'trac_nghiem' ? '<div class="opts">' + q.lua_chon.map(function (o, i) {
            return '<div class="opt' + (q.dap_an === i ? ' correct' : '') + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + R.inline(o) + '</span></div>';
          }).join('') + '</div>' : (q.dap_an ? '<div class="answer-key">Đáp số: <b class="mono">' + h(q.dap_an) + '</b> <span class="muted">→ ' + h(Checker.describeSpec(q.dap_an)) + '</span></div>' : '')) +
          (q.loi_giai ? '<details class="hint"><summary>Lời giải</summary>' + R.block(q.loi_giai) + '</details>' : '') +
          (it.errors.length ? '<div class="err-box"><ul>' + it.errors.map(function (e) { return '<li>' + h(e) + '</li>'; }).join('') + '</ul></div>' : '') +
        '</div>';
      }).join('');
      $('#b-pv').querySelectorAll(':scope > .problem').forEach((card,i)=>{
        const item=items[i],model=geoRead(item.p.de);
        if(model.t!==10)bulkFigure(card,item,model);
      });
    }
    ta.addEventListener('input', function () { $('#b-reviewed').checked=false; $('#b-add').disabled=true; if($('#b-bank'))$('#b-bank').disabled=true; clearTimeout(timer); timer=setTimeout(run,250); });
    $('#b-topic').oninput=function(){run();};
    $('#b-set').oninput=function(){delete $('#b-set').dataset.auto;};
    $('#b-reviewed').onchange=function(){run(false);};
    async function upload(file) {
      if (!file || reading || saving) return;
      if(ta.value.trim()&&!confirm('Thay nội dung nháp đang xem bằng file Word mới?')) return;
      reading=true; ta.disabled=true; $('#b-add').disabled=true; $('#word-file').disabled=true;
      $('#word-status').textContent='Đang đọc '+file.name+'…';
      try {
        var parsed=await DocxImport.read(file); if(!ta.isConnected)return;
        IMPORT_NAME=file.name.replace(/\.docx$/i,'').replace(/_+/g,' ').trim().slice(0,120);
        if(!$('#b-set').value.trim()||$('#b-set').dataset.auto)$('#b-set').value=IMPORT_NAME,$('#b-set').dataset.auto='1';
        ta.value=parsed.text; $('#word-status').innerHTML='<b>'+h(file.name)+'</b>'+parsed.warnings.map(function(w){return '<p class="warn-box">'+h(w)+'</p>';}).join('');
      } catch(e) { if(ta.isConnected)$('#word-status').innerHTML='<p class="err-box">'+h(e.message)+'</p>'; }
      finally { reading=false;if(ta.isConnected){ta.disabled=false;$('#word-file').disabled=false;$('#word-file').value='';run();} }
    }
    $('#word-file').onchange=function(e){upload(e.target.files[0]);};
    var drop=$('#word-drop');
    ['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('over');});});
    ['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('over');});});
    drop.addEventListener('drop',function(e){if(e.dataTransfer.files.length!==1){$('#word-status').textContent='Chọn một file mỗi lần.';return;}upload(e.dataTransfer.files[0]);});
    $('#b-sample').onclick = function () { if(reading||saving)return; ta.value = BulkParser.SAMPLE; run(); };
    $('#b-clear').onclick = function () { if(reading||saving)return; ta.value = ''; run(); ta.focus(); };
    // Lưu vào đề thi sẽ chuyển mã câu qua IMPORTED_QUESTIONS cho viewContestEdit. Chế độ bank lưu vào ngân hàng.
    async function save(mode) {
      clearTimeout(timer); run(false);
      if (saving || reading || !$('#b-reviewed').checked || result.error || !result.items.length || result.items.some(function (x) { return x.errors.length; })) return;
      saving=true; $('#b-add').disabled=true;
      [ta,$('#word-file'),$('#b-topic'),$('#b-reviewed'),$('#b-set'),$('#b-rieng')].filter(Boolean).forEach(function(e){e.disabled=true;});
      try {
        var setName = $('#b-set').value.trim().replace(/\s+/g, ' ').slice(0, 120), own = mode === 'contest', rieng = own || !!($('#b-rieng') && $('#b-rieng').checked);
        var ids = await DB.addProblems(result.items.map(function (x) { return Object.assign({}, x.p, own ? { bo_de: setName, rieng: true, thuoc_thi: true } : { bo_de: setName, rieng: rieng }); }));
        if (setName) IMPORT_NAME = setName;
        BULK_TEXT = '';
        toast(own ? 'Đã thêm ' + ids.length + ' câu vào đề (không đưa vào ngân hàng)' : 'Đã thêm ' + ids.length + ' bài vào ngân hàng: ' + ids[0] + (ids.length > 1 ? ' – ' + ids[ids.length - 1] : ''), 'ok');
        if (mode === 'contest') { IMPORTED_QUESTIONS = ids.slice(); ta.value = ''; go(target ? back : '#/cuoc-thi/moi'); return; }
        IMPORT_NAME = '';
        V.innerHTML='<section class="card"><h1>Đã nhập '+ids.length+' câu hỏi</h1><p>Các câu đã được lưu vào ngân hàng. Bạn có thể tạo cuộc thi với toàn bộ câu vừa nhập.</p><div class="actions"><button class="btn btn-primary" id="import-contest">Tạo cuộc thi từ các câu này</button><a class="btn" href="#/giao-vien">Xem ngân hàng bài</a><a class="btn" href="#/soan/nhieu" onclick="location.reload()">Nhập file khác</a></div></section>';
        $('#import-contest').onclick=function(){IMPORTED_QUESTIONS=ids.slice();go('#/cuoc-thi/moi');};
      } catch (e) { toast(e.message, 'err'); }
      finally {saving=false;if(ta.isConnected){[ta,$('#word-file'),$('#b-topic'),$('#b-reviewed'),$('#b-set'),$('#b-rieng')].filter(Boolean).forEach(function(e){e.disabled=false;});run(false);}}
    }
    $('#b-add').onclick = function () { save('contest'); };
    if ($('#b-bank')) $('#b-bank').onclick = function () { save('bank'); };
    run();
  }

  // ======================================================================
  // Tiện ích hiển thị thời gian, điểm và thẻ cuộc thi. Bảng định tuyến nằm tại var ROUTES.
  // ======================================================================
  // ---------- tiện ích dùng chung cho các trang dưới ----------
  function fmtSecs(s) { s = Math.max(0, Math.ceil(s)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }
  function point10(score, total) { return total ? (Math.round(score / total * 100) / 10).toFixed(1).replace('.', ',') : '0'; }
  function tile(label, value, note, small) {
    return '<div class="tile"><span class="tile-l">' + label + '</span><span class="tile-v' + (small ? ' sm' : '') + '">' + value + '</span><span class="tile-n">' + (note || '') + '</span></div>';
  }
  function levelChip(d) {
    var tip = d.thanhThao === null || d.thanhThao === undefined ? '' : ' title="Tỉ lệ đúng lần đầu ở các bài chưa xem lời giải trước: ' + d.thanhThao + '%"';
    switch (d.level) {
      case 'good': return '<span class="chip lv-good"' + tip + '>Đang làm tốt</span>';
      case 'mid': return '<span class="chip lv-mid"' + tip + '>Khá</span>';
      case 'weak': return '<span class="chip lv-weak"' + tip + '>Cần luyện</span>';
      case 'new': return '<span class="chip lv-none" title="Làm thêm vài bài để đánh giá">Chưa đủ dữ liệu</span>';
      default: return '<span class="chip lv-none">Chưa làm</span>';
    }
  }
  function rateChip(rate) {
    if (rate === null || rate === undefined) return '<span class="muted">—</span>';
    var cls = rate >= 75 ? 'lv-good' : rate >= 50 ? 'lv-mid' : 'lv-weak';
    return '<span class="chip ' + cls + ' mono">' + rate + '%</span>';
  }
  // ---- giờ mở / đóng cuộc thi ----
  function ctState(c, now) {
    now = now || Date.now();
    if (c.batDau && now < c.batDau) return 'sap';
    if (c.ketThuc && now >= c.ketThuc) return 'xong';
    return 'dang';
  }
  function fmtGio(t) {
    var d = new Date(t), now = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) +
      (d.getFullYear() !== now.getFullYear() ? '/' + d.getFullYear() : '');
  }
  function fmtCon(ms) {           // khoảng thời gian còn lại, dễ đọc
    var s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400);
    if (d >= 1) return d + ' ngày ' + Math.floor(s % 86400 / 3600) + ' giờ';
    return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
  }
  function ctStateChip(c) {
    var st = ctState(c);
    if (st === 'sap') return '<span class="chip st-sap">Sắp diễn ra</span>';
    if (st === 'xong') return '<span class="chip st-xong">Đã kết thúc</span>';
    return c.batDau || c.ketThuc ? '<span class="chip st-dang">Đang diễn ra</span>' : '';
  }
  function ctWhen(c) {
    if (!c.batDau && !c.ketThuc) return '';
    var st = ctState(c);
    if (st === 'sap') return 'Mở lúc <b>' + fmtGio(c.batDau) + '</b>' + (c.ketThuc ? ' · đóng ' + fmtGio(c.ketThuc) : '');
    if (st === 'xong') return 'Đã đóng lúc ' + fmtGio(c.ketThuc);
    return c.ketThuc ? 'Đóng lúc <b>' + fmtGio(c.ketThuc) + '</b>' : 'Mở từ ' + fmtGio(c.batDau);
  }
  function contestCards(list, withEdit) {
    return list.map(function (c) {
      var st = ctState(c), when = ctWhen(c);
      return '<div class="card ct-card ct-' + st + '">' +
        '<h3>' + h(c.ten) + '</h3>' +
        '<div class="muted">' + c.soCau + ' câu · ' + c.phut + ' phút · ' + c.soNguoi + ' người đã thi</div>' +
        '<div class="p-meta">' + ctStateChip(c) + '<span class="chip chip-lop">' + h(c.lop) + '</span></div>' +
        (when ? '<div class="ct-when">' + when + '</div>' : '') +
        (c.leader
          ? '<div class="leader"><span class="rank rank-1 rank-sm">1</span><span>' + h(c.leader.name) + ' · ' + c.leader.score + '/' + c.leader.total + ' câu · ' + fmtSecs(c.leader.secs) + '</span></div>'
          : '<div class="muted">Chưa có ai thi.</div>') +
        (c.mine ? '<div class="muted">Bạn: hạng ' + c.mine.hang + ' · ' + c.mine.score + '/' + c.mine.total + ' câu</div>' : '') +
        '<div class="actions">' +
          (c.dangLam
            ? '<a class="btn btn-primary" href="#/cuoc-thi/' + h(c.id) + '/lam">Làm tiếp</a>'
            : '<a class="btn' + (st === 'dang' ? ' btn-primary' : '') + '" href="#/cuoc-thi/' + h(c.id) + '">' +
                (st === 'dang' ? 'Vào thi' : st === 'sap' ? 'Xem thể lệ' : 'Xem kết quả') + '</a>') +
          (withEdit && c.canEdit ? '<a class="btn" href="#/cuoc-thi/' + h(c.id) + '/phan-tich">Phân tích</a><a class="btn" href="#/cuoc-thi/' + h(c.id) + '/sua">Sửa đề</a>' : '') +
        '</div></div>';
    }).join('');
  }

  // ======================================================================
  // Trang chủ
  // ======================================================================
  var THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function homDate() {
    var n = new Date();
    return THU[n.getDay()] + ', ' + pad(n.getDate()) + '/' + pad(n.getMonth() + 1) + '/' + n.getFullYear();
  }

  // Việc nên làm tiếp: cuộc thi đang mở (chưa thi) → bài gợi ý
  function nextUp(d, w) {
    var open = d.contests.filter(function (c) { return ctState(c) === 'dang' && (c.dangLam || !c.mine); })[0];
    if (open) {
      return '<a class="sh-next is-ct" href="#/cuoc-thi/' + h(open.id) + (open.dangLam ? '/lam' : '') + '">' +
        '<span class="sh-next-k">' + (open.dangLam ? 'Bài thi đang làm dở' : 'Cuộc thi đang mở') + '</span>' +
        '<span class="sh-next-t">' + h(open.ten) + '</span>' +
        '<span class="sh-next-m">' + open.soCau + ' câu · ' + open.phut + ' phút' + (open.ketThuc ? ' · đóng ' + fmtGio(open.ketThuc) : '') + '</span>' +
        (open.ketThuc ? '<span class="sh-next-cd"><em>Còn</em><b class="mono" data-until="' + open.ketThuc + '">' + fmtCon(open.ketThuc - Date.now()) + '</b></span>' : '') +
        '<span class="sh-next-go">' + (open.dangLam ? 'Làm tiếp' : 'Vào thi') + ' <span aria-hidden="true">→</span></span></a>';
    }
    var p = d.goiY[0];
    if (!p) return '';
    return '<a class="sh-next" href="#/bai/' + h(p.id) + '">' +
      '<span class="sh-next-k">' + (w ? 'Luyện dạng yếu · ' + h(w.dang) : 'Bài nên làm tiếp') + '</span>' +
      '<span class="sh-next-t"><span class="mono pid">' + h(p.id) + '</span> ' + R.inline(p.tieu_de) + '</span>' +
      '<span class="sh-next-m">' + h(p.dang) + ' · ' + KHO[p.do_kho] + '</span>' +
      '<span class="sh-next-go">' + (p.status === 'tried' ? 'Làm lại' : 'Bắt đầu') + ' <span aria-hidden="true">→</span></span></a>';
  }

  // ---------- Trang giới thiệu (chưa đăng nhập) ----------
  var DEMO = [
    { de: 'Giải phương trình $x^2 - 5x + 6 = 0$.', dap: '2; 3', mau: '2; 3', goiY: 'Có $\\Delta = 25 - 24 = 1$ nên $x_1 = 2,\\ x_2 = 3$. Nhiều nghiệm thì ngăn bằng dấu ;' },
    { de: 'Rút gọn $A = \\sqrt{12} - \\sqrt{3}$.', dap: 'sqrt(3)', mau: 'sqrt(3)', goiY: '$\\sqrt{12} = 2\\sqrt{3}$ nên $A = \\sqrt{3}$. Viết căn là sqrt(3) hoặc √3.' },
    { de: 'Đồ thị hàm số $y = ax^2$ đi qua điểm $M(2;\\,-8)$. Tìm $a$.', dap: '-2', mau: '-2', goiY: 'Thay $x = 2,\\ y = -8$: $4a = -8$ nên $a = -2$.' },
    { de: 'Tìm $m$ để phương trình $x^2 - 2x + m = 0$ có nghiệm kép.', dap: '1', mau: '1', goiY: 'Nghiệm kép khi $\\Delta\' = 1 - m = 0$, tức $m = 1$.' }
  ];
  var DEMO_I = 0;

  // @15 Trang chủ theo vai trò
  // Đọc viewHome trước để biết trang chủ nào được chọn. viewLanding tạo phần giới thiệu cho khách.
  // Các hàm mock… bên dưới cung cấp số liệu minh họa ở phần giới thiệu.
  async function viewLanding(d) {
    var org = await DB.org();
    V.classList.add('bleed');
    var DEF = ['Phương trình bậc hai', 'Hệ thức Vi-ét', 'Rút gọn biểu thức chứa căn', 'Hàm số y = ax²', 'Hệ phương trình bậc nhất hai ẩn',
      'Giải bài toán bằng cách lập phương trình', 'Góc với đường tròn', 'Tứ giác nội tiếp', 'GTLN – GTNN'];
    var names = d.dangs.length >= 5 ? d.dangs.map(function (x) { return x.dang; }) : DEF;
    var marq = names.map(function (n) { return '<span>' + h(n) + '</span><i>✦</i>'; }).join('');
    var stats = d.total ? [[d.total, 'bài luyện'], [d.dangs.length, 'dạng bài']].concat(d.contests.length ? [[d.contests.length, 'cuộc thi']] : []) : [];
    var CHALK = [['Δ = b² − 4ac', 4, 12, -6, 26], ['x₁ + x₂ = −b/a', 30, 6, 3, 22], ['x₁ · x₂ = c/a', 58, 84, -3, 22], ['a² + b² = c²', 88, 70, 5, 28],
      ['S = πR²', 47, 92, -8, 24], ['y = ax²', 92, 14, 6, 24], ['√(a²) = |a|', 8, 78, 4, 22], ['sin²α + cos²α = 1', 14, 44, -4, 20], ['(a + b)² = a² + 2ab + b²', 62, 3, 2, 18]];
    var formats = ['x = 3', '-1; 2', '√3', '3/4', '1,5', '2sqrt(2)'];
    var ICO = {
      dang: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><rect x="5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="7" width="3" height="10" rx="1"/><rect x="16" y="4" width="3" height="13" rx="1"/></svg>',
      thi: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2.5M9.5 2.5h5M12 2.5V6"/></svg>',
      gv: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16"/><path d="M7 15l4-5 3 3 5-6"/><circle cx="19" cy="7" r="1.2" fill="currentColor"/></svg>'
    };
    var trio = [['hx-s1', '01', ICO.dang, 'Luyện theo dạng', 'Hệ thống đo độ thành thạo từng dạng và chỉ bài nên làm tiếp.'],
      ['hx-s2', '02', ICO.thi, 'Thi thử có giờ', 'Đồng hồ đếm ngược, tự nộp khi hết giờ, bảng xếp hạng cả lớp.'],
      ['hx-s3', '03', ICO.gv, 'Phân tích cho thầy cô', 'Độ khó, độ phân biệt từng câu và dạng bài lớp cần dạy lại.']];

    V.innerHTML = '<div class="hx">' +
      // ---- mở đầu: phòng thi ban đêm ----
      '<section class="hx-hero" id="hx-hero">' +
        '<div class="hx-sky" aria-hidden="true"><div class="hx-aurora"><i></i><i></i><i></i></div><div class="hx-rays"><i></i><i></i><i></i><i></i></div>' +
          '<svg class="hx-big10" viewBox="0 0 640 400"><defs><linearGradient id="hxG10" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#F7E3B5"/><stop offset=".5" stop-color="#8FB4FF"/><stop offset="1" stop-color="#C9A45C"/></linearGradient></defs><text x="0" y="350">10</text></svg>' +
          '<div class="hx-meteors"><i></i><i></i><i></i><i></i></div><div class="hx-fx"></div><canvas class="hx-net"></canvas><div class="hx-stars"></div><div class="hx-grid"></div><div class="hx-beam"></div><div class="hx-glow"></div><div class="hx-chalk">' +
          CHALK.map(function (c, i) { return '<span style="left:' + c[1] + '%;top:' + c[2] + '%;--r:' + c[3] + 'deg;font-size:' + c[4] + 'px;animation-delay:' + (-i * 1.7) + 's">' + c[0] + '</span>'; }).join('') +
        '</div></div>' +
        '<div class="hx-in hx-hero-in">' +
          '<div class="hx-hero-txt">' +
            '<div class="hx-badge"><span class="hx-pulse"></span>Môn Toán · Ôn thi vào lớp 10' + (org.ten ? ' · ' + h(org.ten) : '') + '</div>' +
            '<h1 class="hx-h1">' + 'Ôn Toán vào 10 như đang ngồi'.split(' ').map(function (w, i) { return '<span class="hx-w" style="--i:' + i + '">' + w + '</span>'; }).join(' ') +
              ' <span class="hx-emw"><em>trong phòng thi.</em><svg class="hx-ul" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M4 16 C 60 4, 110 22, 160 12 S 250 4, 296 14"/></svg></span></h1>' +
            '<p class="hx-lead">Luyện theo dạng, biết ngay đúng sai và thi thử cùng lớp. Làm thử một câu ngay trên trang này — chưa cần tài khoản.</p>' +
            '<div class="hx-cta"><a class="hx-btn hx-btn-gold" href="#/dang-nhap">Vào luyện ngay <span aria-hidden="true">→</span></a><a class="hx-btn hx-btn-ghost" href="#/dang-ky">Tạo tài khoản học sinh</a></div>' +
            '<ul class="hx-ticks"><li>Chấm ngay khi nộp</li><li>Thi thử có xếp hạng</li><li>Dùng tốt trên điện thoại</li></ul>' +
            (stats.length ? '<div class="hx-stats">' + stats.map(function (s) { return '<div><b data-count="' + s[0] + '">' + s[0] + '</b><span>' + s[1] + '</span></div>'; }).join('') + '</div>' : '') +
          '</div>' +
          '<div class="hx-stage" id="hx-stage">' +
            hxRings() +
            '<div class="hx-sheet hx-sheet-2" aria-hidden="true"></div><div class="hx-sheet hx-sheet-1" aria-hidden="true"></div>' +
            '<div class="lp-paper hx-paper" id="lp-demo"></div>' +
            '<div class="hx-stamp" aria-hidden="true">Làm thử</div>' +
            '<div class="hx-float hx-f1" aria-hidden="true"><span class="hx-f-ico">✓</span><div><b>Vững dạng Vi-ét</b><span>9/10 câu đúng lần đầu</span></div></div>' +
            '<div class="hx-float hx-f2" aria-hidden="true"><b class="mono">32:14</b><span>Thi thử · còn lại</span></div>' +
            '<div class="hx-float hx-f3" aria-hidden="true"><span class="hx-f-ico hx-ico-ai">✍️</span><div><b>AI chấm tự luận</b><span>Bài làm: <i>8,5</i>/10 điểm</span></div></div>' +
            '<div class="hx-float hx-f4" aria-hidden="true"><span class="hx-f-ico hx-ico-cup">🏆</span><div><b>Hạng 1 tuần này</b><span>Thi đua cả lớp</span></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<div class="hx-marq" aria-hidden="true"><div class="hx-marq-track">' + marq + marq + '</div></div>' +

      // ---- ba điểm chính ----
      '<section class="hx-trio-sec"><div class="hx-in">' +
        '<div class="hx-trio-head" data-rv><div class="hx-kicker">Một nơi cho cả lớp</div><h2 class="hx-h2">Học sinh luyện đúng chỗ hổng.<br><em>Thầy cô thấy cả lớp.</em></h2></div>' +
        '<div class="hx-trio">' + trio.map(function (t, i) {
          return '<button type="button" class="hx-card" data-to="' + t[0] + '" data-rv style="--d:' + i + '"><span class="hx-card-no" aria-hidden="true">' + t[1] + '</span>' +
            '<span class="hx-ico">' + t[2] + '</span><h3>' + t[3] + '</h3><p>' + t[4] + '</p><span class="hx-more">Xem chi tiết <span aria-hidden="true">↓</span></span></button>';
        }).join('') + '</div>' +
      '</div></section>' +

      hxSection('hx-s1', '01', 'Luyện theo dạng', 'Biết mình hổng ở đâu, <em>không phải đoán.</em>',
        'Mỗi bài thuộc một dạng của đề tuyển sinh. Sau vài lượt nộp, hệ thống chấm độ thành thạo từng dạng và đưa bạn tới bài nên làm tiếp – ưu tiên dạng yếu nhất.',
        ['Chỉ phân loại khi có ít nhất 3 bài với lần trả lời đầu chưa xem lời giải', 'Gợi ý bài kế tiếp từ dễ đến khó trong dạng còn yếu', 'Lời giải chỉ mở khi bạn chủ động xem'],
        mockMastery(), false, 'on10 · tiến độ dạng bài', '') +
      hxSection('hx-s2', '02', 'Thi có giờ, có xếp hạng', 'Áp lực phòng thi, <em>trước ngày thi.</em>',
        'Thầy cô soạn đề, đặt giờ mở và đóng. Đồng hồ chạy ngay khi bạn bắt đầu, hết giờ tự nộp. Bảng xếp hạng giữ lần thi tốt nhất của mỗi bạn.',
        ['Nhiều câu đúng hơn đứng trên; bằng nhau thì ai nhanh hơn', 'Đáp án và lời giải chỉ hiện sau khi cuộc thi đóng', 'Xếp hạng theo lớp hoặc toàn trường'],
        mockContest(), true, 'on10 · phòng thi', ' alt') +
      hxSection('hx-s3', '03', 'Dành cho thầy cô', 'Mỗi đề thi là <em>một bản phân tích.</em>',
        'Sau mỗi cuộc thi, trang phân tích tính độ khó và độ phân biệt của từng câu, độ tin cậy của đề, và viết sẵn kết luận: dạng nào cần dạy lại, em nào chưa nắm.',
        ['Độ khó p, độ phân biệt D (nhóm 27%), hệ số KR-20', 'Xếp loại Giỏi – Khá – Trung bình theo thang 10', 'Thống kê lớp theo dạng bài, theo học sinh'],
        mockAnalysis(), false, 'on10 · phân tích đề', '') +

      // ---- cách nhập đáp số ----
      '<section class="hx-fmt"><div class="hx-in">' +
        '<div class="hx-fmt-head" data-rv><div><div class="hx-kicker light">Máy chấm hiểu cách bạn viết</div><h2 class="hx-h2 light">Viết đáp số <em>như viết ra giấy.</em></h2></div>' +
          '<p>Căn, phân số, số thập phân dùng dấu phẩy, nhiều nghiệm không cần đúng thứ tự — gõ sao cũng được, máy đọc lại cho bạn xem trước khi nộp.</p></div>' +
        '<div class="hx-fmt-grid">' + formats.map(function (f, i) {
          var r = Checker.describe(f);
          return '<div class="hx-fmt-c" data-rv style="--d:' + i + '"><div class="hx-fmt-lbl">Bạn gõ</div><div class="hx-fmt-in"><span>' + h(f) + '</span><i class="hx-caret" aria-hidden="true"></i></div>' +
            '<div class="hx-fmt-out"><span>Máy hiểu</span><b>' + h(r.ok ? r.text : '—') + '</b></div></div>';
        }).join('') + '</div>' +
      '</div></section>' +

      // ---- dữ liệu thật (nếu xem được) ----
      (d.dangs.length || d.contests.length
        ? '<section class="hx-data"><div class="hx-in">' +
            '<div data-rv><div class="hx-kicker">Có sẵn để luyện</div><h2 class="hx-h2">Ngân hàng bài <em>theo từng dạng.</em></h2></div>' +
            '<div class="hx-data-in' + (d.dangs.length && d.contests.length ? '' : ' one') + '">' +
            (d.dangs.length ? '<ol class="hx-toc">' + d.dangs.map(function (x, i) {
              return '<li data-rv style="--d:' + (i % 6) + '"><a href="#/bai" class="hx-dang" data-dang="' + h(x.dang) + '"><span class="hx-dang-n mono">' + pad(i + 1) + '</span><span class="hx-dang-t">' + h(x.dang) + '</span><span class="hx-dang-c">' + x.total + ' bài</span><span class="hx-dang-go" aria-hidden="true">→</span></a></li>';
            }).join('') + '</ol>' : '') +
            (d.contests.length ? '<div class="hx-cts" data-rv><h3>Cuộc thi đang có</h3><div class="hx-cts-list">' + contestCards(d.contests) + '</div></div>' : '') +
          '</div></div></section>'
        : '') +

      // ---- kết ----
      '<section class="hx-end"><div class="hx-beam" aria-hidden="true"></div><div class="hx-end-glow" aria-hidden="true"></div><div class="hx-in" data-rv>' +
        '<div class="hx-kicker light">Đến ngày thi</div>' +
        '<p class="hx-quote">Mỗi ngày một ít.<br><em>Đến ngày thi, không còn dạng nào lạ.</em></p>' +
        '<div class="hx-cta center"><a class="hx-btn hx-btn-gold" href="#/dang-nhap">Vào luyện ngay <span aria-hidden="true">→</span></a><a class="hx-btn hx-btn-ghost" href="#/dang-ky">Chưa có tài khoản? Đăng ký</a></div>' +
      '</div></section>' +
    '</div>';

    $$('.hx-dang').forEach(function (a) { a.addEventListener('click', function () { F.dang = a.getAttribute('data-dang'); }); });
    $$('.hx-card').forEach(function (b) {
      b.addEventListener('click', function () { var t = document.getElementById(b.getAttribute('data-to')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    drawDemo();
    countUp();
    hxMotion();
    hxDeco();
  }

  function hxSection(id, no, kicker, title, text, points, fig, flip, url, tone) {
    return '<section class="hx-sec' + tone + '" id="' + id + '"><div class="hx-in hx-sec-in' + (flip ? ' flip' : '') + '">' +
      '<div class="hx-sec-txt" data-rv>' +
        '<div class="hx-no" aria-hidden="true">' + no + '</div>' +
        '<div class="hx-kicker">' + kicker + '</div>' +
        '<h2 class="hx-h2">' + title + '</h2>' +
        '<p>' + text + '</p>' +
        '<ul class="hx-pts">' + points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>' +
      '</div>' +
      '<figure class="hx-fig" data-rv style="--d:2"><div class="hx-win"><div class="hx-win-bar" aria-hidden="true"><i></i><i></i><i></i><span>' + url + '</span></div>' + fig + '</div><figcaption>Minh hoạ giao diện</figcaption></figure>' +
    '</div></section>';
  }

  // ---------- hoạ tiết trang giới thiệu: vòng thước đo góc, chòm sao, khối 3D ----------
  function hxRings() {
    var t = '', lb = '', k, a, r1, r2;
    for (k = 0; k < 360; k += 5) {
      a = k * Math.PI / 180; r1 = 238; r2 = k % 30 ? (k % 10 ? 230 : 226) : 218;
      t += 'M' + (r1 * Math.cos(a)).toFixed(1) + ' ' + (r1 * Math.sin(a)).toFixed(1) + 'L' + (r2 * Math.cos(a)).toFixed(1) + ' ' + (r2 * Math.sin(a)).toFixed(1);
      if (!(k % 30)) lb += '<text x="' + (205 * Math.cos(a)).toFixed(1) + '" y="' + (205 * Math.sin(a)).toFixed(1) + '" transform="rotate(' + (k + 90) + ' ' + (205 * Math.cos(a)).toFixed(1) + ' ' + (205 * Math.sin(a)).toFixed(1) + ')">' + k + '°</text>';
    }
    var sym = ['π', '√', 'Δ', '∑', '∞', '∠', 'x²', '≥'].map(function (c, i) {
      var b = i * Math.PI / 4, x = (276 * Math.cos(b)).toFixed(1), y = (276 * Math.sin(b)).toFixed(1);
      return '<g transform="translate(' + x + ' ' + y + ')"><g class="hx-sym"><circle r="15"/><text>' + c + '</text></g></g>';
    }).join('');
    return '<svg class="hx-rings" viewBox="-300 -300 600 600" aria-hidden="true">' +
      '<circle class="hx-r0" r="292"/>' +
      '<g class="hx-r1"><circle r="238"/><path d="' + t + '"/>' + lb + '</g>' +
      '<g class="hx-r2"><circle r="186"/></g>' +
      '<g class="hx-r3">' + sym + '<circle class="hx-orb" r="276"/></g>' +
      '<g class="hx-r4"><circle r="152" style="stroke:none"/><path d="M-150 0A150 150 0 0 1 150 0"/><circle cx="150" cy="0" r="5"/><circle cx="-150" cy="0" r="5"/></g>' +
    '</svg>';
  }
  function hxDeco() {
    var hero = $('#hx-hero');
    if (!hero) return;
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = matchMedia('(max-width: 760px)').matches;
    var st = hero.querySelector('.hx-stars');
    if (st) {
      var sh = '';
      for (var i = 0; i < (small ? 12 : 24); i++) {
        var z = 1 + (i % 3);
        sh += '<i style="left:' + ((i * 37.13) % 100).toFixed(2) + '%;top:' + ((i * 59.7 + 7) % 100).toFixed(2) + '%;width:' + z + 'px;height:' + z + 'px;animation-delay:' + ((i % 9) * 0.45).toFixed(2) + 's"></i>';
      }
      st.innerHTML = sh;
    }
    var cv = hero.querySelector('.hx-net'), stage = $('#hx-stage');
    if (!cv || still) return;
    // vệt hình học theo chuột + gợn sóng khi bấm
    var fx = hero.querySelector('.hx-fx');
    if (fx && matchMedia('(hover: hover) and (pointer: fine)').matches && document.documentElement.classList.contains('fx-full')) {
      var last = 0, SH = ['c', 't', 's', 'p'];
      hero.addEventListener('pointermove', function (e) {
        var now = performance.now();
        if (now - last < 110 || !document.documentElement.classList.contains('fx-full')) return; last = now;
        var r = hero.getBoundingClientRect(), el = document.createElement('i');
        el.className = 'hx-tr hx-tr-' + SH[(Math.random() * 4) | 0];
        el.style.left = (e.clientX - r.left) + 'px'; el.style.top = (e.clientY - r.top) + 'px';
        el.style.setProperty('--dx', ((Math.random() - .5) * 60).toFixed(0) + 'px');
        el.style.setProperty('--dy', (20 + Math.random() * 50).toFixed(0) + 'px');
        el.style.setProperty('--rr', ((Math.random() - .5) * 360).toFixed(0) + 'deg');
        fx.appendChild(el);
        setTimeout(function () { el.remove(); }, 1100);
      });
      hero.addEventListener('pointerdown', function (e) {
        if (e.target.closest('a, button, input, .hx-paper') || !document.documentElement.classList.contains('fx-full')) return;
        var r = hero.getBoundingClientRect();
        ['hx-rip-c', 'hx-rip-h', 'hx-rip-t'].forEach(function (c, i) {
          var el = document.createElement('i');
          el.className = 'hx-rip ' + c;
          el.style.left = (e.clientX - r.left) + 'px'; el.style.top = (e.clientY - r.top) + 'px';
          el.style.animationDelay = (i * 0.12) + 's';
          fx.appendChild(el);
          setTimeout(function () { el.remove(); }, 1500);
        });
      });
    }

    return;   // bản nhẹ: không vẽ chòm sao / khối 3D liên tục
    var cx = cv.getContext('2d'), PHI = (1 + Math.sqrt(5)) / 2;
    var VV = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
    var EE = [];
    for (var a = 0; a < 12; a++) for (var b = a + 1; b < 12; b++) {
      if (Math.abs(Math.hypot(VV[a][0] - VV[b][0], VV[a][1] - VV[b][1], VV[a][2] - VV[b][2]) - 2) < 0.01) EE.push([a, b]);
    }
    var N = small ? 30 : 70, pts = [];
    for (var n = 0; n < N; n++) pts.push({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .0002, vy: (Math.random() - .5) * .0002, r: .6 + Math.random() * 1.4 });
    var W = 0, H = 0, dpr = 1, raf = 0, vis = true, t0 = performance.now(), ptr = { x: -9e3, y: -9e3 }, rx = 0, ry = 0, tx = 0, ty = 0;
    function onMove(e) {
      if (!hero.isConnected) { cleanup(); return; }
      var r = hero.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
      tx = (ptr.x / (r.width || 1) - .5) * 2; ty = (ptr.y / (r.height || 1) - .5) * 2;
    }
    window.addEventListener('pointermove', onMove, { passive: true });
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (en) { vis = en[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(frame); }) : null;
    if (io) io.observe(hero);
    function cleanup() { cancelAnimationFrame(raf); raf = 0; window.removeEventListener('pointermove', onMove); if (io) io.disconnect(); }
    function frame(now) {
      raf = 0;
      if (!hero.isConnected) { cleanup(); return; }
      if (!vis || document.hidden) { setTimeout(function () { if (!raf && hero.isConnected) raf = requestAnimationFrame(frame); }, 400); return; }
      raf = requestAnimationFrame(frame);
      var w = hero.clientWidth, hh = hero.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (w !== W || hh !== H || d !== dpr) { W = w; H = hh; dpr = d; cv.width = w * d; cv.height = hh * d; }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      var t = (now - t0) / 1000, i, j;
      // khối 20 mặt vàng mờ sau tờ đề
      var hr = hero.getBoundingClientRect(), sr = stage ? stage.getBoundingClientRect() : hr;
      var ox = sr.left - hr.left + sr.width / 2, oy = sr.top - hr.top + sr.height / 2, S = Math.min(320, Math.max(150, sr.width * .5));
      rx += ((t * .16 + ty * .4) - rx) * .04; ry += ((t * .22 + tx * .5) - ry) * .04;
      var c1 = Math.cos(rx), s1 = Math.sin(rx), c2 = Math.cos(ry), s2 = Math.sin(ry);
      var pr = VV.map(function (v) {
        var x1 = v[0] * c2 + v[2] * s2, z1 = -v[0] * s2 + v[2] * c2, y2 = v[1] * c1 - z1 * s1, z2 = v[1] * s1 + z1 * c1, k = 4.4 / (4.4 + z2);
        return [ox + x1 * S * k, oy + y2 * S * k, z2];
      });
      cx.lineWidth = 1.2;
      EE.forEach(function (e) {
        var al = Math.max(.03, Math.min(.2, .05 + (1.8 - (pr[e[0]][2] + pr[e[1]][2]) / 2) * .045));
        cx.strokeStyle = 'rgba(242,216,153,' + al.toFixed(3) + ')';
        cx.beginPath(); cx.moveTo(pr[e[0]][0], pr[e[0]][1]); cx.lineTo(pr[e[1]][0], pr[e[1]][1]); cx.stroke();
      });
      pr.forEach(function (p) { cx.fillStyle = 'rgba(255,240,210,' + Math.max(.08, .3 - p[2] * .09).toFixed(3) + ')'; cx.beginPath(); cx.arc(p[0], p[1], 2.4, 0, 6.2832); cx.fill(); });
      // chòm sao kéo về phía chuột
      var P2 = pts.map(function (o) {
        o.x += o.vx * 16; o.y += o.vy * 16;
        if (o.x < 0 || o.x > 1) o.vx *= -1; if (o.y < 0 || o.y > 1) o.vy *= -1;
        var x = o.x * W, y = o.y * H, dx = ptr.x - x, dy = ptr.y - y, dd = Math.hypot(dx, dy);
        if (dd < 200) { x += dx * (1 - dd / 200) * .2; y += dy * (1 - dd / 200) * .2; }
        return [x, y, o.r];
      });
      var L = 140;
      for (i = 0; i < P2.length; i++) {
        for (j = i + 1; j < P2.length; j++) {
          var ddx = P2[i][0] - P2[j][0], ddy = P2[i][1] - P2[j][1], q = ddx * ddx + ddy * ddy;
          if (q < L * L) { cx.strokeStyle = 'rgba(143,180,255,' + (.15 * (1 - Math.sqrt(q) / L)).toFixed(3) + ')'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(P2[i][0], P2[i][1]); cx.lineTo(P2[j][0], P2[j][1]); cx.stroke(); }
        }
        var mx = P2[i][0] - ptr.x, my = P2[i][1] - ptr.y, md = Math.hypot(mx, my);
        if (md < 180) { cx.strokeStyle = 'rgba(242,216,153,' + (.32 * (1 - md / 180)).toFixed(3) + ')'; cx.beginPath(); cx.moveTo(P2[i][0], P2[i][1]); cx.lineTo(ptr.x, ptr.y); cx.stroke(); }
        cx.fillStyle = 'rgba(233,227,214,' + (.35 + .3 * Math.sin(t * 1.3 + i)).toFixed(3) + ')';
        cx.beginPath(); cx.arc(P2[i][0], P2[i][1], P2[i][2], 0, 6.2832); cx.fill();
      }
    }
    raf = requestAnimationFrame(frame);
  }

  // Hiệu ứng trang giới thiệu: hiện dần khi cuộn, ánh đèn và tờ giấy nhích theo chuột
  function hxMotion() {
    var root = $('.hx'), hero = $('#hx-hero');
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ('IntersectionObserver' in window) {
      root.classList.add('anim');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -6% 0px' });
      $$('.hx [data-rv]').forEach(function (el) { io.observe(el); });
    }
    if (!hero || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var raf = 0, px = 0, py = 0;
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(function () {
        raf = 0;
        hero.style.setProperty('--px', px.toFixed(3)); hero.style.setProperty('--py', py.toFixed(3));
        hero.style.setProperty('--mx', (50 + px * 70).toFixed(1) + '%'); hero.style.setProperty('--my', (30 + py * 50).toFixed(1) + '%');
      });
    });
    hero.addEventListener('mouseleave', function () { ['--px', '--py', '--mx', '--my'].forEach(function (k) { hero.style.removeProperty(k); }); });
  }

  function lpSection(no, kicker, title, text, points, fig, flip) {
    return '<section class="lp-sec"><div class="lp-in lp-sec-in' + (flip ? ' flip' : '') + '">' +
      '<div class="lp-sec-txt">' +
        '<div class="lp-no">' + no + '<span>' + kicker + '</span></div>' +
        '<h2 class="lp-h2">' + title + '</h2>' +
        '<p>' + text + '</p>' +
        '<ul class="lp-pts">' + points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>' +
      '</div>' +
      '<figure class="lp-fig">' + fig + '<figcaption>Minh hoạ giao diện</figcaption></figure>' +
    '</div></section>';
  }

  function mockMastery() {
    var rows = [['Phương trình bậc hai', 9, 10, 'good', 'Vững'], ['Rút gọn biểu thức chứa căn', 7, 9, 'good', 'Vững'],
      ['Hệ thức Vi-ét', 4, 8, 'mid', 'Khá'], ['Góc với đường tròn', 2, 9, 'weak', 'Yếu'], ['Hàm số y = ax²', 1, 6, 'none', 'Mới làm']];
    return '<div class="mk mk-mastery"><div class="mk-h"><b>Bản đồ dạng bài</b><span>đã giải / tổng</span></div>' +
      rows.map(function (r) {
        return '<div class="mk-row"><span class="mk-name">' + r[0] + '</span><span class="mk-bar"><i style="width:' + Math.round(r[1] / r[2] * 100) + '%"></i></span>' +
          '<span class="mono mk-n">' + r[1] + '/' + r[2] + '</span><span class="chip lv-' + r[3] + '">' + r[4] + '</span></div>';
      }).join('') +
      '<div class="mk-next"><span>Nên làm tiếp</span><b><span class="mono">HH-07</span> Chứng minh tứ giác nội tiếp</b><em>Góc với đường tròn · Trung bình</em></div></div>';
  }

  function mockContest() {
    var dots = '';
    for (var i = 1; i <= 15; i++) dots += '<span class="mk-dot' + (i <= 9 ? ' done' : i === 10 ? ' cur' : '') + '">' + i + '</span>';
    var lb = [['1', 'Nguyễn Minh Anh', '14/15', '28:10'], ['2', 'Trần Thu Hà', '14/15', '31:42'], ['3', 'Lê Hoàng Quân', '13/15', '25:03']];
    return '<div class="mk mk-contest">' +
      '<div class="mk-ct-top"><div><b>Thi thử giữa học kỳ I</b><span>15 câu · 45 phút</span></div><div class="mk-timer"><span class="mono">32:14</span><em>còn lại</em></div></div>' +
      '<div class="mk-dots">' + dots + '</div>' +
      '<div class="mk-lb"><div class="mk-lb-h">Bảng xếp hạng</div>' + lb.map(function (r) {
        return '<div class="mk-lb-r"><span class="rank rank-sm' + (r[0] === '1' ? ' rank-1' : '') + '">' + r[0] + '</span><span class="mk-lb-n">' + r[1] + '</span><span class="mono">' + r[2] + '</span><span class="mono muted">' + r[3] + '</span></div>';
      }).join('') + '</div></div>';
  }

  function mockAnalysis() {
    var q = [['Câu 1', 0.91, 0.18, 'Dễ', 'good'], ['Câu 4', 0.62, 0.47, 'Vừa', 'mid'], ['Câu 7', 0.34, 0.52, 'Khó', 'weak'], ['Câu 9', 0.28, 0.06, 'Xem lại đề', 'none']];
    return '<div class="mk mk-ana">' +
      '<div class="mk-h"><b>Phân tích · Thi thử giữa kỳ</b><span>32 học sinh</span></div>' +
      '<div class="mk-kpis"><div><span class="mono">6,8</span><em>điểm TB</em></div><div><span class="mono">0,81</span><em>KR-20</em></div><div><span class="mono">9</span><em>Giỏi</em></div></div>' +
      '<table class="mk-tbl"><thead><tr><th>Câu</th><th>Độ khó p</th><th>D</th><th></th></tr></thead><tbody>' +
      q.map(function (r) {
        return '<tr><td>' + r[0] + '</td><td><span class="mk-bar sm"><i style="width:' + r[1] * 100 + '%"></i></span><span class="mono">' + String(r[1]).replace('.', ',') + '</span></td>' +
          '<td class="mono">' + String(r[2]).replace('.', ',') + '</td><td><span class="chip lv-' + r[4] + '">' + r[3] + '</span></td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="mk-note"><b>Nên dạy lại:</b> Hệ thức Vi-ét – 38% đúng, 17/32 học sinh chưa nắm.</div></div>';
  }

  // Câu làm thử trên trang giới thiệu – chấm bằng đúng bộ chấm của hệ thống
  function drawDemo() {
    var box = $('#lp-demo');
    if (!box) return;
    var q = DEMO[DEMO_I % DEMO.length];
    box.innerHTML =
      '<div class="lp-paper-head"><span>Đề luyện tập · Môn Toán</span><span class="mono">Câu ' + (DEMO_I % DEMO.length + 1) + '/' + DEMO.length + '</span></div>' +
      '<div class="lp-paper-body">' +
        '<div class="lp-try">Làm thử – không cần tài khoản</div>' +
        '<div class="lp-q">' + R.inline(q.de) + '</div>' +
        '<form id="lp-f" autocomplete="off">' +
          '<label class="lbl" for="lp-ans">Đáp số</label>' +
          '<div class="lp-ans-row"><input id="lp-ans" class="input mono" placeholder="Nhập đáp số rồi bấm Nộp" spellcheck="false" autocapitalize="none">' +
          '<button class="btn btn-primary" type="submit">Nộp</button></div>' +
          '<div class="lp-read mono" id="lp-read">&nbsp;</div>' +
        '</form>' +
        '<div id="lp-res" class="lp-res" aria-live="polite"></div>' +
      '</div>' +
      '<div class="lp-paper-foot"><button type="button" class="lp-more" id="lp-next">Câu khác <span aria-hidden="true">→</span></button></div>';
    var inp = $('#lp-ans'), read = $('#lp-read'), res = $('#lp-res'), tries = 0;
    inp.addEventListener('input', function () {
      var r = Checker.describe(inp.value);
      read.innerHTML = inp.value.trim() ? (r.ok ? 'Máy đọc được: <b>' + h(r.text) + '</b>' : h(r.text)) : '&nbsp;';
      read.classList.toggle('bad', !r.ok && !!inp.value.trim());
    });
    $('#lp-f').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = Checker.check(inp.value, q.dap);
      tries++;
      if (r.verdict === 'AC') {
        res.className = 'lp-res ok';
        res.innerHTML = '<b>Chính xác.</b> Trong bài thật, lượt nộp này được ghi vào tiến độ dạng bài của bạn.';
      } else if (r.verdict === 'PE') {
        res.className = 'lp-res pe';
        res.innerHTML = '<b>' + h(r.msg || 'Chưa đọc được đáp số.') + '</b>';
      } else {
        res.className = 'lp-res wa';
        res.innerHTML = '<b>Chưa đúng.</b> ' + (tries >= 2 ? '<span class="lp-sol">' + R.inline(q.goiY) + '</span>' : 'Thử lại – sai lần nữa sẽ hiện gợi ý.');
      }
    });
    $('#lp-next').addEventListener('click', function () { DEMO_I++; drawDemo(); $('#lp-ans').focus({ preventScroll: true }); });
  }

  // Trang chủ phân nhánh theo DB.me(). Nhân sự nhà trường dùng viewTeacherHome, khách dùng viewLanding,
  // học sinh dùng studentHome với dữ liệu từ dashboard và lịch sử nộp bài.
  async function viewHome() {
    var me = await DB.me();
    if (me && me.staff) return viewTeacherHome(me);
    var d = await DB.dashboard();
    if (!me) {
      await viewLanding(d);
    } else {
      var subs = [];
      try { subs = await DB.submissions({ mine: true, limit: 2000 }); } catch (e) { /* không có lịch sử thì bỏ qua lịch */ }
      V.innerHTML = studentHome(me, d, subs);
      $$('.sx-dang').forEach(function (a) { a.addEventListener('click', function () { F.dang = a.getAttribute('data-dang'); }); });
      countUp();
      liveCountdown();
    }
  }

  // ---------- Trang chủ học sinh ----------
  var LV_ORDER = { weak: 0, mid: 1, new: 2, none: 3, good: 4 };
  var LV_TEN = { good: 'Đang làm tốt', mid: 'Cần củng cố', weak: 'Cần luyện', new: 'Chưa đủ dữ liệu', none: 'Chưa làm' };
  function dayKey(t) { var x = new Date(t); return x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate(); }
  function agoText(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    var dd = Math.floor(s / 86400);
    return dd === 1 ? 'hôm qua' : dd < 7 ? dd + ' ngày trước' : fmtTime(t).slice(6);
  }
  // Số đếm chạy từ 0 lên khi vào trang
  function countUp() {
    var els = $$('[data-count]');
    if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var t0 = performance.now();
    els.forEach(function (el) { el.textContent = '0'; });
    (function step(now) {
      var k = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - k, 4);
      els.forEach(function (el) { el.textContent = Math.round(+el.getAttribute('data-count') * e); });
      if (k < 1 && els[0].isConnected) requestAnimationFrame(step);
    })(t0);
  }
  // Đồng hồ đếm ngược trên thẻ cuộc thi
  function liveCountdown() {
    var el = $('[data-until]');
    if (!el) return;
    var until = +el.getAttribute('data-until');
    var tick = function () {
      if (!el.isConnected) { clearInterval(iv); return; }
      var ms = until - Date.now();
      el.textContent = ms > 0 ? fmtCon(ms) : 'đã đóng';
    };
    var iv = setInterval(tick, 1000);
    tick();
  }

  // Bản cũ. Lệnh studentHome = function ở phần trang chủ học sinh phía dưới thay hàm này trước lần gọi đầu tiên.
  function studentHome(me, d, subs) {
    var w = d.weakest, i = 0;
    var stg = function () { return ' style="--i:' + (i++) + '"'; };

    // ---- hoạt động theo ngày (18 tuần) ----
    var per = {}, ac = {};
    subs.forEach(function (s) { var k = dayKey(s.at); per[k] = (per[k] || 0) + 1; if (s.verdict === 'AC') ac[k] = (ac[k] || 0) + 1; });
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var dow = (today.getDay() + 6) % 7;                     // 0 = Thứ Hai
    var WEEKS = 18, start = new Date(today); start.setDate(start.getDate() - dow - (WEEKS - 1) * 7);
    var cells = '', daysOn = 0, months = '', lastM = -1;
    for (var c = 0; c < WEEKS; c++) {
      var colDay = new Date(start); colDay.setDate(start.getDate() + c * 7);
      if (colDay.getMonth() !== lastM) { months += '<span style="grid-column:' + (c + 1) + '">Th' + (colDay.getMonth() + 1) + '</span>'; lastM = colDay.getMonth(); }
      for (var r = 0; r < 7; r++) {
        var dt = new Date(start); dt.setDate(start.getDate() + c * 7 + r);
        if (dt > today) { cells += '<i class="hm-x"></i>'; continue; }
        var k = dayKey(dt), n = per[k] || 0;
        if (n) daysOn++;
        var lv = n === 0 ? 0 : n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : 4;
        cells += '<i class="hm-' + lv + '" data-tip="' + (n ? n + ' lượt · ' + (ac[k] || 0) + ' đúng' : 'Không luyện') + ' · ' + pad(dt.getDate()) + '/' + pad(dt.getMonth() + 1) + '"></i>';
      }
    }
    // chuỗi ngày luyện liên tiếp (tính đến hôm nay, hoặc hôm qua nếu hôm nay chưa luyện)
    var streak = 0, cur = new Date(today);
    if (!per[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
    while (per[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var week = '';
    for (var q = 0; q < 7; q++) {
      var wd = new Date(today); wd.setDate(today.getDate() - dow + q);
      week += '<span class="' + (per[dayKey(wd)] ? 'on' : '') + (q === dow ? ' today' : '') + '">' + ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][q] + '</span>';
    }

    // ---- tổng quan dạng ----
    var dangs = d.dangs.slice().sort(function (a, b) {
      return LV_ORDER[a.level] - LV_ORDER[b.level] || (a.thanhThao || 0) - (b.thanhThao || 0) || a.dang.localeCompare(b.dang, 'vi');
    });
    var cnt = { good: 0, mid: 0, weak: 0, new: 0, none: 0 };
    d.dangs.forEach(function (x) { cnt[x.level]++; });
    var mix = ['good', 'mid', 'weak', 'new', 'none'].filter(function (k) { return cnt[k]; });
    var solvedPct = Math.round(d.solved / Math.max(1, d.total) * 100);
    var R0 = 22, CIRC = 2 * Math.PI * R0, rate = d.rate || 0;

    return '' +
      // ---- đầu trang ----
      '<header class="sh-head sx-in"' + stg() + '>' +
        '<div class="sh-greet">' +
          '<div class="eyebrow">' + h(((me.lopTen ? 'Lớp ' + me.lopTen + ' · ' : '') + (me.orgTen || 'Môn Toán · ôn thi vào lớp 10')).toUpperCase()) + '</div>' +
          '<div class="sh-date">' + homDate() + '</div>' +
          '<h1>Chào ' + h(me.name) + ',<br><em>hôm nay luyện gì?</em></h1>' +
          '<p class="muted">' + (d.nop ? 'Phân tích từ <b>' + d.nop + '</b> lượt nộp bài của bạn.' : 'Bạn chưa nộp bài nào – làm vài bài để hệ thống tìm ra dạng bạn còn yếu.') + '</p>' +
        '</div>' +
        nextUp(d, w) + '<a class="btn btn-primary btn-lg" href="#/luyen-hom-nay">Luyện hôm nay · xem gợi ý</a>' +
      '</header>' +

      // ---- chỉ số ----
      '<section class="sx-kpis">' +
        '<div class="sx-kpi sx-in"' + stg() + '><span class="sx-k">Bài đã giải</span>' +
          '<span class="sx-v"><b data-count="' + d.solved + '">' + d.solved + '</b><small>/ ' + d.total + '</small></span>' +
          '<span class="sx-meter"><i style="--w:' + solvedPct + '%"></i></span><span class="sx-n">' + solvedPct + '% ngân hàng bài</span></div>' +
        '<div class="sx-kpi sx-in"' + stg() + '><span class="sx-k">Tỉ lệ nộp đúng</span>' +
          '<span class="sx-v sx-ring-row"><b>' + (d.rate === null ? '—' : '<span data-count="' + d.rate + '">' + d.rate + '</span><small>%</small>') + '</b>' +
            '<svg class="sx-ring" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="' + R0 + '"/><circle class="arc" cx="28" cy="28" r="' + R0 + '" style="stroke-dasharray:' + CIRC.toFixed(1) + ';--off:' + (CIRC * (1 - rate / 100)).toFixed(1) + ';--full:' + CIRC.toFixed(1) + '"/></svg></span>' +
          '<span class="sx-n">' + d.ac + ' / ' + d.nop + ' lượt nộp</span></div>' +
        '<div class="sx-kpi sx-in"' + stg() + '><span class="sx-k">Xếp hạng luyện tập</span>' +
          '<span class="sx-v"><b>' + (d.hang ? '<small>#</small><span data-count="' + d.hang + '">' + d.hang + '</span>' : '—') + '</b>' + (d.hang ? '<small>/ ' + d.soNguoi + '</small>' : '') + '</span>' +
          '<span class="sx-n">' + (d.hang ? 'trong ' + (me.lopTen ? 'lớp ' + h(me.lopTen) : 'toàn trường') + ' · <a href="#/xep-hang">xem bảng</a>' : 'giải một bài để có hạng') + '</span></div>' +
        '<div class="sx-kpi sx-in"' + stg() + '><span class="sx-k">Chuỗi ngày luyện</span>' +
          '<span class="sx-v"><b data-count="' + streak + '">' + streak + '</b><small>ngày</small></span>' +
          '<span class="sx-week">' + week + '</span></div>' +
      '</section>' +

      '<div class="sx-grid">' +
        // ---- bản đồ dạng bài ----
        '<section class="sx-card sx-map sx-in"' + stg() + '>' +
          '<div class="sx-card-h"><div><h2>Bản đồ dạng bài</h2><p>Sắp theo mức cần chú ý – dạng yếu lên đầu.</p></div>' +
            '<a class="sx-more" href="#/bai">Tất cả bài <span aria-hidden="true">→</span></a></div>' +
          (d.dangs.length
            ? '<div class="sx-mix" role="img" aria-label="' + mix.map(function (k) { return cnt[k] + ' dạng ' + LV_TEN[k]; }).join(', ') + '">' +
                mix.map(function (k) { return '<span class="mx-' + k + '" style="flex:' + cnt[k] + '"></span>'; }).join('') + '</div>' +
              '<div class="sx-legend">' + mix.map(function (k) { return '<span><i class="mx-' + k + '"></i>' + LV_TEN[k] + ' <b>' + cnt[k] + '</b></span>'; }).join('') + '</div>' +
              '<div class="sx-dangs">' + dangs.map(function (x) {
                var big = x.thanhThao !== null && x.duDuLieu ? x.thanhThao + '<small>%</small>' : '<span class="sx-dash">—</span>';
                return '<a class="sx-dang lv-b-' + x.level + '" href="#/bai" data-dang="' + h(x.dang) + '">' +
                  '<span class="sx-dang-top"><b>' + h(x.dang) + '</b>' + levelChip(x) + '</span>' +
                  '<span class="sx-dang-mid"><span class="sx-dang-pct">' + big + '</span><span class="sx-dang-lbl">thành thạo</span></span>' +
                  '<span class="sx-meter thin"><i style="--w:' + x.pct + '%"></i></span>' +
                  '<span class="sx-dang-foot"><span>' + x.solved + '/' + x.total + ' bài' + (x.nop ? ' · ' + x.ac + '/' + x.nop + ' lượt đúng' : '') + '</span><span class="sx-go">Luyện <span aria-hidden="true">→</span></span></span>' +
                '</a>';
              }).join('') + '</div>' +
              '<p class="sx-fine">Chỉ báo dựa trên tỉ lệ đúng ở lần trả lời đầu của từng bài, loại trừ bài đã xem lời giải trước đó. Cần ít nhất 3 bài có bằng chứng; đây chưa phải phép đo năng lực đã được kiểm định.</p>'
            : '<p class="muted">Ngân hàng bài chưa có bài nào.</p>') +
        '</section>' +

        // ---- cột phải ----
        '<aside class="sx-side">' +
          '<section class="sx-card sx-in"' + stg() + '><div class="sx-card-h"><h2>Gợi ý luyện tiếp</h2></div>' +
            (d.goiY.length ? '<ol class="sx-list">' + d.goiY.map(function (p) {
              return '<li><a class="sx-item" href="#/bai/' + h(p.id) + '">' +
                '<span class="sx-item-id mono">' + h(p.id) + '</span>' +
                '<span class="sx-item-b"><span class="sx-item-t">' + R.inline(p.tieu_de) + '</span>' +
                  '<span class="sx-item-m">' + h(p.dang) + ' · ' + KHO[p.do_kho] + (p.status === 'tried' ? ' · <em>đã thử</em>' : '') + '</span></span>' +
                '<span class="sx-arrow" aria-hidden="true">→</span></a></li>';
            }).join('') + '</ol>' : '<p class="muted">Bạn đã giải hết ngân hàng bài!</p>') +
          '</section>' +
          '<section class="sx-card sx-in"' + stg() + '><div class="sx-card-h"><h2>Cuộc thi</h2><a class="sx-more" href="#/cuoc-thi">Tất cả <span aria-hidden="true">→</span></a></div>' +
            (d.contests.length ? '<ul class="sx-list">' + d.contests.map(function (c) {
              var st = ctState(c);
              return '<li><a class="sx-item sx-ct sxs-' + st + '" href="#/cuoc-thi/' + h(c.id) + (c.dangLam ? '/lam' : '') + '">' +
                '<span class="sx-dot" aria-hidden="true"></span>' +
                '<span class="sx-item-b"><span class="sx-item-t">' + h(c.ten) + '</span>' +
                  '<span class="sx-item-m">' + (st === 'sap' ? 'Sắp mở · ' : st === 'xong' ? 'Đã đóng · ' : c.dangLam ? 'Đang làm dở · ' : 'Đang mở · ') +
                    c.soCau + ' câu · ' + c.phut + ' phút' + (c.mine ? ' · bạn hạng ' + c.mine.hang : '') + '</span></span>' +
                '<span class="sx-arrow" aria-hidden="true">→</span></a></li>';
            }).join('') + '</ul>' : '<p class="muted">Chưa có cuộc thi.</p>') +
          '</section>' +
        '</aside>' +
      '</div>' +

      // ---- hoạt động ----
      '<section class="sx-card sx-act sx-in"' + stg() + '>' +
        '<div class="sx-act-l">' +
          '<div class="sx-card-h"><div><h2>Nhịp luyện tập</h2><p><b>' + daysOn + '</b> ngày có luyện trong ' + WEEKS + ' tuần qua</p></div></div>' +
          '<div class="hm"><div class="hm-m" style="grid-template-columns:repeat(' + WEEKS + ',minmax(0,1fr))">' + months + '</div>' +
            '<div class="hm-body"><div class="hm-d"><span>T2</span><span></span><span>T4</span><span></span><span>T6</span><span></span><span>CN</span></div>' +
            '<div class="hm-g" style="grid-template-columns:repeat(' + WEEKS + ',minmax(0,1fr))">' + cells + '</div></div>' +
            '<div class="hm-key">Ít <i class="hm-0"></i><i class="hm-1"></i><i class="hm-2"></i><i class="hm-3"></i><i class="hm-4"></i> Nhiều</div></div>' +
        '</div>' +
        '<div class="sx-act-r">' +
          '<div class="sx-card-h"><h2>Bài nộp gần đây</h2><a class="sx-more" href="#/nop">Tất cả <span aria-hidden="true">→</span></a></div>' +
          (d.recent.length ? '<ol class="sx-feed">' + d.recent.map(function (s) {
            return '<li class="v-' + (s.verdict === 'AC' ? 'ok' : 'no') + '"><a href="#/bai/' + h(s.pid) + '">' +
              '<span class="sx-feed-t"><span class="mono">' + h(s.pid) + '</span> ' + R.inline(s.title) + '</span>' +
              '<span class="sx-feed-m">' + (VERDICT[s.verdict] || VERDICT.WA).short + ' · ' + agoText(s.at) + '</span></a></li>';
          }).join('') + '</ol>' : '<p class="muted">Chưa có lượt nộp nào. <a href="#/bai">Vào danh sách bài →</a></p>') +
        '</div>' +
      '</section>';
  }

  // ======================================================================
  // Cuộc thi
  // ======================================================================
  // @16 Tạo cuộc thi và làm bài thi
  // viewContests liệt kê cuộc thi. viewContest mở chi tiết để người dùng vào thi hoặc xem kết quả.
  async function viewContests() {
    var list = await DB.listContests(), me = await DB.me();
    if (!me) { loginPrompt('Đăng nhập để xem cuộc thi', 'Các cuộc thi được hiển thị theo lớp của bạn. Đăng nhập để xem lịch thi và bài thầy cô đã giao.'); return; }
    var gv = !!me && me.staff;
    V.innerHTML =
      '<div class="page-head"><h1>Cuộc thi</h1><span class="muted">' + list.length + ' cuộc thi</span>' +
        (gv ? '<span class="actions push"><a class="btn" href="#/soan/nhieu">Tạo từ file Word</a><a class="btn btn-primary" href="#/cuoc-thi/moi">+ Tạo cuộc thi</a></span>' : '') + '</div>' +
      '<p class="muted lead">' + (me && !gv ? 'Các cuộc thi giao cho ' + (me.lopTen ? 'lớp ' + h(me.lopTen) : 'mọi lớp') + '. ' : '') +
        'Mỗi bạn thi được nhiều lần; bảng xếp hạng giữ lần tốt nhất – nhiều câu đúng hơn đứng trên, bằng nhau thì ai làm nhanh hơn.</p>' +
      (list.length ? '<div class="ct-grid">' + contestCards(list, gv) + '</div>'
        : '<div class="card muted">' + (gv ? 'Chưa có cuộc thi nào. Bấm “Tạo cuộc thi” để soạn đề.' : 'Chưa có cuộc thi nào cho lớp bạn.') + '</div>');
  }

  async function viewContest(cid) {
    var c = await DB.getContest(cid), me = await DB.me();
    if (!c) { V.innerHTML = '<div class="card"><h1>Không tìm thấy cuộc thi ' + h(cid) + '</h1><p class="muted">Cuộc thi không tồn tại hoặc không giao cho lớp của bạn.</p><a href="#/cuoc-thi">← Danh sách cuộc thi</a></div>'; return; }
    var gv = !!me && me.staff;
    var classes = await DB.listClasses();
    if (CT_LOP.cid !== cid) CT_LOP = { cid: cid, lop: '' };
    var rk = await DB.contestRanking(cid, CT_LOP.lop || undefined), mine = me ? await DB.myAttempts(cid) : [];
    var st = ctState(c), here = location.hash;
    var startBtn;
    if (!me) startBtn = '<button type="button" class="btn btn-primary btn-lg" id="need-login">Đăng nhập để thi</button>';
    else if (c.dangLam) startBtn = '<a class="btn btn-primary btn-lg" href="#/cuoc-thi/' + h(c.id) + '/lam">Làm tiếp bài đang dở</a>';
    else if (gv) startBtn = '<a class="btn btn-primary btn-lg" href="#/cuoc-thi/' + h(c.id) + '/lam">Làm thử (không tính xếp hạng)</a>';
    else if (st === 'sap') startBtn = '<button type="button" class="btn btn-lg" disabled>Chưa đến giờ thi</button>';
    else if (st === 'xong') startBtn = '';
    else startBtn = '<a class="btn btn-primary btn-lg" href="#/cuoc-thi/' + h(c.id) + '/lam">Bắt đầu làm bài</a>';
    var banner = '';
    if (st === 'sap') banner = '<div class="ct-banner sap">Cuộc thi bắt đầu sau <b class="mono" id="ct-cd"></b> · mở lúc ' + fmtGio(c.batDau) + '</div>';
    else if (st === 'dang' && c.ketThuc) banner = '<div class="ct-banner dang">Đang diễn ra · còn <b class="mono" id="ct-cd"></b> trước khi đóng (' + fmtGio(c.ketThuc) + ')</div>';
    else if (st === 'xong') banner = '<div class="ct-banner xong">Cuộc thi đã kết thúc lúc ' + fmtGio(c.ketThuc) + '. Bảng xếp hạng dưới đây là kết quả chính thức.</div>';
    V.innerHTML =
      '<div class="crumbs"><a href="#/cuoc-thi">Cuộc thi</a> / <span class="mono">' + h(c.id) + '</span></div>' +
      '<div class="layout"><section class="col-main">' +
        '<div class="card">' +
          '<div class="card-head"><h1>' + h(c.ten) + '</h1>' + (gv && c.canEdit ? '<span class="actions"><a class="btn btn-sm btn-primary" href="#/cuoc-thi/' + h(c.id) + '/phan-tich">Phân tích kết quả</a><a class="btn btn-sm" href="#/cuoc-thi/' + h(c.id) + '/sua">Sửa đề</a></span>' : '') + '</div>' +
          '<div class="p-meta">' + ctStateChip(c) + '<span class="chip chip-lop">' + h(c.lop) + '</span><span class="chip chip-tag">' + c.soCau + ' câu</span><span class="chip chip-tag">' + c.phut + ' phút</span><span class="chip chip-tag">' + c.soNguoi + ' người đã thi</span></div>' +
          ((c.batDau || c.ketThuc) ? '<dl class="ct-times"><div><dt>Bắt đầu</dt><dd>' + (c.batDau ? fmtGio(c.batDau) : 'Mở ngay') + '</dd></div>' +
            '<div><dt>Kết thúc</dt><dd>' + (c.ketThuc ? fmtGio(c.ketThuc) : 'Không giới hạn') + '</dd></div></dl>' : '') +
          banner +
          (startBtn ? '<div class="actions">' + startBtn + '</div>' : '') +
        '</div>' +
        '<div class="card flush"><div class="card-pad card-head"><h2>Bảng xếp hạng</h2>' + (!c.congKhai && classes.length > 1 ? lopSelect('ct-lop', classes, CT_LOP.lop) : '') + '</div><div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th class="c-rank">Hạng</th><th>Thí sinh</th><th class="num">Số câu đúng</th><th class="num">Điểm /10</th><th class="num">Thời gian</th><th class="num">Số lần thi</th><th>Nộp lúc</th></tr></thead><tbody>' +
          (rk.length ? rk.map(function (r, i) {
            return '<tr class="' + (r.isMe ? 'row-me' : '') + '"><td class="c-rank"><span class="rank rank-' + (i < 3 ? i + 1 : 'n') + '">' + (i + 1) + '</span></td>' +
              '<td><span class="rk-who">' + profLink(r.userId, avatarHtml(r.name, r.decor && r.decor.avatar, 'sm') + '<b>' + nameHtml(r.name, r.decor) + '</b>') + (r.isMe ? ' <span class="chip chip-tag">bạn</span>' : '') + (r.lopTen ? ' <span class="muted small">' + h(r.lopTen) + '</span>' : '') + '</span></td>' +
              '<td class="num mono big-num">' + r.score + '/' + r.total + '</td><td class="num mono">' + point10(r.score, r.total) + '</td>' +
              '<td class="num mono">' + fmtSecs(r.secs) + '</td><td class="num mono">' + r.tries + '</td><td class="muted nowrap">' + fmtTime(r.at) + '</td></tr>';
          }).join('') : '<tr><td colspan="7" class="empty">Chưa có ai nộp bài.</td></tr>') +
        '</tbody></table></div></div>' +
      '</section><aside class="col-side">' +
        '<div class="card dark"><h3>Thể lệ</h3><ul class="rules">' +
          '<li>' + c.soCau + ' câu, có thể gồm cả câu điền đáp số và trắc nghiệm.</li>' +
          '<li>Thời gian ' + c.phut + ' phút tính từ lúc bấm bắt đầu, hết giờ bài tự nộp.</li>' +
          (c.batDau ? '<li>Mở lúc ' + fmtGio(c.batDau) + ' – trước giờ này chưa vào thi được.</li>' : '') +
          (c.ketThuc ? '<li>Đóng lúc ' + fmtGio(c.ketThuc) + ': mọi bài phải nộp trước giờ này, vào thi muộn thì còn ít thời gian hơn.</li>' +
            '<li>Đáp án và lời giải công bố sau khi cuộc thi kết thúc.</li>' : '') +
          '<li>Được chuyển qua lại giữa các câu và đổi đáp án trước khi nộp. Tải lại trang không mất bài.</li>' +
          '<li>Xếp theo số câu đúng; bằng nhau thì ai nhanh hơn đứng trên.</li></ul></div>' +
        (me ? '<div class="card"><h3>Các lần thi của bạn</h3>' + (mine.length
          ? '<table class="tbl tbl-mini"><tbody>' + mine.map(function (a) {
              return '<tr><td class="muted nowrap">' + fmtTime(a.at) + '</td><td class="mono"><b>' + a.score + '/' + a.total + '</b></td><td class="mono">' + fmtSecs(a.secs) + '</td><td><a href="#/cuoc-thi/' + h(cid) + '/ket-qua/' + h(a.id) + '">Xem</a></td></tr>';
            }).join('') + '</tbody></table>'
          : '<p class="muted">Chưa thi lần nào.</p>') + '</div>' : '') +
      '</aside></div>';
    var nl = $('#need-login');
    if (nl) nl.onclick = requireLogin;
    var sel = $('#ct-lop');
    if (sel) sel.onchange = function () { CT_LOP.lop = sel.value; viewContest(cid); };
    // Đếm ngược; tới giờ mở / đóng thì vẽ lại trang
    var cd = $('#ct-cd');
    if (cd) {
      var tick = function () {
        if (location.hash !== here) { stopTimer(); return; }
        if (ctState(c) !== st) { stopTimer(); viewContest(cid); return; }
        cd.textContent = fmtCon((st === 'sap' ? c.batDau : c.ketThuc) - Date.now());
      };
      tick();
      TIMER = setInterval(tick, 1000);
    }
  }

  // viewContestEdit quản lý thứ tự câu, lớp dự thi và thời gian. Khi quay lại từ Nhập đề,
  // CONTEST_DRAFT khôi phục thiết lập và IMPORTED_QUESTIONS bổ sung mã các câu vừa nhập.
  async function viewContestEdit(cid) {
    if (!(await gvOnly())) return;
    var classes = await DB.listClasses();
    // Cuộc thi mới: mặc định chỉ giao cho lớp mình quản lý (không mặc định "mọi lớp" để tránh lộ sang lớp khác)
    var mine = classes.filter(function (l) { return l.quanLy; }).map(function (l) { return l.id; });
    var macDinh = classes.length === 1 ? [classes[0].id] : mine.length < classes.length ? mine : [];
    var c = cid ? await DB.getContestFull(cid) : { ten: '', phut: 15, pids: [], lopIds: macDinh, batDau: null, ketThuc: null };
    if (c && CONTEST_DRAFT && CONTEST_DRAFT.cid === (cid || null)) c = Object.assign({}, c, CONTEST_DRAFT.c);
    if (c) c.pids = c.pids.concat(IMPORTED_QUESTIONS.filter(function (id) { return c.pids.indexOf(id) < 0; }));
    if (c && !c.ten && IMPORT_NAME) c.ten = IMPORT_NAME;
    CONTEST_DRAFT = null; IMPORTED_QUESTIONS = []; IMPORT_NAME = '';
    if (cid && !c) { V.innerHTML = '<div class="card"><h1>Không tìm thấy cuộc thi ' + h(cid) + '</h1></div>'; return; }
    var lopAll = !c.lopIds, lopPicked = (c.lopIds || []).slice();
    var allPs = await DB.listProblems(), byId = {}, tags = {};
    allPs.forEach(function (p) { byId[p.id] = p; });
    var ps = allPs.filter(bankVisible);
    ps.forEach(function (p) { tags[p.dang] = 1; });
    var picked = c.pids.filter(function (id) { return byId[id]; });
    var fq = '', fd = '', fset = '', fscope = ps.some(function (p) { return p.mine; }) ? 'mine' : 'all', armed = false;

    V.innerHTML =
      '<div class="crumbs"><a href="#/cuoc-thi">Cuộc thi</a> / ' + (cid ? 'Sửa <span class="mono">' + h(cid) + '</span>' : 'Tạo mới') + '</div>' +
      '<div class="editor">' +
      '<section class="card ed-form">' +
        '<h1>' + (cid ? 'Sửa cuộc thi' : 'Tạo cuộc thi') + '</h1>' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="c-ten">Tên cuộc thi</label><input id="c-ten" class="input" maxlength="120" value="' + h(c.ten) + '" placeholder="VD: Thi thử chuyên đề Vi-ét"></div>' +
          '<div><label class="lbl" for="c-phut">Thời gian làm bài (phút)</label><input id="c-phut" class="input" type="number" min="1" max="180" value="' + h(c.phut) + '"></div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="c-bd">Bắt đầu</label><input id="c-bd" class="input" type="datetime-local" value="' + h(toLocalInput(c.batDau)) + '"></div>' +
          '<div><label class="lbl" for="c-kt">Kết thúc</label><input id="c-kt" class="input" type="datetime-local" value="' + h(toLocalInput(c.ketThuc)) + '"></div>' +
        '</div>' +
        '<p class="muted small" id="c-gio-note"></p>' +
        '<label class="lbl" for="c-public">Phạm vi cuộc thi</label><select id="c-public" class="input"><option value="0">Nội bộ tổ chức</option><option value="1"' + (c.congKhai ? ' selected' : '') + '>Công khai toàn hệ thống</option></select><p class="muted small">Công khai: mọi tài khoản đang hoạt động đều có thể tham gia; không giới hạn lớp.</p>' + '<span class="lbl">Lớp được thi (chỉ áp dụng nội bộ)</span>' +
        '<div class="lop-pick">' +
          '<label class="check"><input type="radio" name="c-lopmode" value="all"' + (lopAll ? ' checked' : '') + '> Mọi lớp trong trường</label>' +
          '<label class="check"><input type="radio" name="c-lopmode" value="some"' + (lopAll ? '' : ' checked') + '> Chỉ các lớp:</label>' +
          (classes.length ? classes.map(function (l) {
            return '<label class="check lop-cb"><input type="checkbox" value="' + h(l.id) + '"' + (lopPicked.indexOf(l.id) >= 0 ? ' checked' : '') + '> ' + h(l.ten) + '</label>';
          }).join('') : '<span class="muted small">Chưa có lớp – <a href="#/giao-vien/lop">tạo lớp</a></span>') +
        '</div>' +
        '<span class="lbl">Câu trong đề <span class="muted" id="c-count"></span></span>' +
        '<div id="c-picked"></div>' +
        '<div class="actions"><button type="button" class="btn btn-sm" id="c-word">+ Nhập câu từ file Word</button><span class="muted small">Câu nhập từ Word chỉ thuộc đề này, không đưa vào ngân hàng chung. Bỏ câu đó khỏi đề rồi lưu thì câu bị xoá.</span><span id="c-own"></span></div>' +
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" id="c-save">' + (cid ? 'Lưu thay đổi' : 'Tạo cuộc thi') + '</button>' +
          '<a class="btn" href="#/cuoc-thi' + (cid ? '/' + h(cid) : '') + '">Huỷ</a>' +
          (cid ? '<button type="button" class="btn btn-danger-soft push" id="c-del">Xoá cuộc thi</button>' : '') +
        '</div>' +
      '</section>' +
      '<section class="ed-preview"><div class="card">' +
        '<h2>Ngân hàng bài</h2>' +
        '<div class="filters"><input id="c-q" class="input grow" type="search" placeholder="Tìm bài…">' +
          '<select id="c-scope" class="input" aria-label="Người soạn"><option value="mine"' + (fscope === 'mine' ? ' selected' : '') + '>Câu của tôi</option><option value="all"' + (fscope === 'all' ? ' selected' : '') + '>Cả trường</option></select>' +
          '<select id="c-set" class="input" aria-label="Bộ đề"></select>' +
          '<select id="c-dang" class="input"><option value="">Mọi dạng</option>' +
          Object.keys(tags).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).map(function (t) { return '<option value="' + h(t) + '">' + h(t) + '</option>'; }).join('') +
        '</select></div>' +
        '<div id="c-bank"></div>' +
      '</div></section></div>';

    function drawPicked() {
      $('#c-count').textContent = '(' + picked.length + ' câu)';
      $('#c-picked').innerHTML = picked.length
        ? '<ol class="picked">' + picked.map(function (id, i) {
            var p = byId[id];
            return '<li><span class="mono pid">' + h(id) + '</span><span class="grow">' + R.inline(p.tieu_de) + '</span>' + (p.thuoc_thi ? '<span class="chip chip-set" title="Câu nhập từ Word, chỉ thuộc đề này">của đề</span>' : '') + khoChip(p.do_kho) +
              '<span class="icons"><button type="button" class="icon-btn" data-up="' + i + '" aria-label="Đưa lên"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
              '<button type="button" class="icon-btn" data-down="' + i + '" aria-label="Đưa xuống"' + (i === picked.length - 1 ? ' disabled' : '') + '>↓</button>' +
              '<button type="button" class="icon-btn" data-rm="' + i + '" aria-label="Bỏ khỏi đề">✕</button></span></li>';
          }).join('') + '</ol>'
        : '<p class="muted">Chưa chọn câu nào – bấm “+ Thêm” ở ngân hàng bài bên cạnh.</p>';
      var own = picked.filter(function (id) { return byId[id].thuoc_thi && byId[id].canEdit; });
      $('#c-own').innerHTML = own.length ? ' <button type="button" class="btn btn-sm" id="c-tobank">Đưa ' + own.length + ' câu của đề vào ngân hàng</button>' : '';
      if ($('#c-tobank')) $('#c-tobank').onclick = async function () {
        if (!confirm('Đưa ' + own.length + ' câu nhập từ Word vào ngân hàng chung? Câu vẫn là câu riêng (chỉ dùng trong đề thi) và không bị xoá khi xoá cuộc thi.')) return;
        try { await DB.moveToBank(own); own.forEach(function (id) { byId[id].thuoc_thi = false; if (ps.indexOf(byId[id]) < 0) ps.push(byId[id]); }); toast('Đã đưa ' + own.length + ' câu vào ngân hàng', 'ok'); drawPicked(); drawBank(); }
        catch (e) { toast(e.message, 'err'); }
      };
      $$('[data-up]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-up'); var t = picked[i - 1]; picked[i - 1] = picked[i]; picked[i] = t; drawPicked(); }; });
      $$('[data-down]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-down'); var t = picked[i + 1]; picked[i + 1] = picked[i]; picked[i] = t; drawPicked(); }; });
      $$('[data-rm]').forEach(function (b) { b.onclick = function () { picked.splice(+b.getAttribute('data-rm'), 1); drawPicked(); drawBank(); }; });
    }
    function drawBank() {
      var q = R.plain(fq).trim();
      var scoped = ps.filter(function (p) { return fscope === 'all' || p.mine; });
      $('#c-set').innerHTML = setOptions(scoped, fset);
      if (fset && !scoped.some(function (p) { return setMatch(p, fset); })) { fset = ''; $('#c-set').value = ''; }
      var rows = scoped.filter(function (p) { return (!q || p.searchText.indexOf(q) >= 0) && (!fd || p.dang === fd) && setMatch(p, fset); });
      var addAll = rows.filter(function (p) { return picked.indexOf(p.id) < 0; });
      $('#c-bank').innerHTML = rows.length ? rows.map(function (p) {
        var on = picked.indexOf(p.id) >= 0;
        return '<div class="bank-row"><span class="mono pid">' + h(p.id) + '</span><span class="grow">' + R.inline(p.tieu_de) +
          '<span class="p-meta"><span class="chip chip-tag">' + h(p.dang) + '</span>' + khoChip(p.do_kho) + '<span class="chip chip-loai">' + LOAI[p.loai] + '</span>' +
          (p.bo_de ? '<span class="chip chip-set">' + h(p.bo_de) + '</span>' : '') + riengChip(p) + '</span></span>' +
          '<button type="button" class="btn btn-sm' + (on ? '' : ' btn-primary') + '" data-add="' + h(p.id) + '"' + (on ? ' disabled' : '') + '>' + (on ? 'Đã chọn' : '+ Thêm') + '</button></div>';
      }).join('') : '<p class="muted">' + (fscope === 'mine' && !scoped.length ? 'Bạn chưa soạn câu nào – chọn “Cả trường” để xem câu của giáo viên khác.' : 'Không có bài nào khớp.') + '</p>';
      if (fset && addAll.length > 1) $('#c-bank').insertAdjacentHTML('afterbegin', '<div class="actions"><button type="button" class="btn btn-sm" id="c-addall">+ Thêm cả ' + addAll.length + ' câu của bộ này</button></div>');
      if ($('#c-addall')) $('#c-addall').onclick = function () { addAll.forEach(function (p) { picked.push(p.id); }); drawPicked(); drawBank(); };
      $$('[data-add]').forEach(function (b) { b.onclick = function () { picked.push(b.getAttribute('data-add')); drawPicked(); drawBank(); }; });
    }
    $('#c-word').onclick = function () {
      var mode = (V.querySelector('input[name="c-lopmode"]:checked') || {}).value;
      CONTEST_DRAFT = { cid: cid || null, c: { ten: $('#c-ten').value, phut: $('#c-phut').value, pids: picked.slice(), congKhai: $('#c-public').value === '1',
        lopIds: mode === 'all' ? null : $$('.lop-cb input:checked').map(function (x) { return x.value; }),
        batDau: fromLocalInput($('#c-bd').value), ketThuc: fromLocalInput($('#c-kt').value) } };
      go('#/soan/nhieu');
    };
    $('#c-q').addEventListener('input', function (e) { fq = e.target.value; drawBank(); });
    $('#c-dang').addEventListener('change', function (e) { fd = e.target.value; drawBank(); });
    $('#c-scope').addEventListener('change', function (e) { fscope = e.target.value; drawBank(); });
    $('#c-set').addEventListener('change', function (e) { fset = e.target.value; drawBank(); });
    $('#c-save').onclick = async function () {
      try {
        var mode = (V.querySelector('input[name="c-lopmode"]:checked') || {}).value;
        var lopIds = mode === 'all' ? null : $$('.lop-cb input:checked').map(function (x) { return x.value; });
        var id = await DB.saveContest({ id: cid, ten: $('#c-ten').value, phut: $('#c-phut').value, pids: picked, congKhai: $('#c-public').value === '1', lopIds: lopIds,
          batDau: fromLocalInput($('#c-bd').value), ketThuc: fromLocalInput($('#c-kt').value) });
        toast((cid ? 'Đã lưu ' : 'Đã tạo cuộc thi ') + id, 'ok');
        go('#/cuoc-thi/' + id);
      } catch (e) { toast(e.message, 'err'); }
    };
    var del = $('#c-del');
    if (del) del.onclick = async function () {
      if (!armed) {
        armed = true; del.textContent = 'Bấm lần nữa để xoá cả kết quả'; del.classList.add('btn-danger');
        var own = await DB.privateOnlyIn(cid), nOwn = picked.filter(function (id) { return byId[id].thuoc_thi; }).length;
        if (own.length) del.insertAdjacentHTML('afterend', '<label class="check" id="c-del-rieng"><input type="checkbox" checked> Xoá luôn ' + own.length + ' câu riêng trong ngân hàng chỉ dùng trong đề này</label>');
        if (nOwn) del.insertAdjacentHTML('afterend', '<p class="muted small" id="c-del-own">' + nOwn + ' câu nhập từ Word của đề sẽ bị xoá theo.</p>');
        return;
      }
      var box = $('#c-del-rieng input');
      var n = await DB.deleteContest(cid, { xoaRieng: !!(box && box.checked) });
      toast('Đã xoá cuộc thi' + (n ? ' và ' + n + ' câu của đề' : ''), 'ok');
      go('#/cuoc-thi');
    };
    $$('.lop-cb input').forEach(function (cb) {
      cb.addEventListener('change', function () { if (cb.checked) V.querySelector('input[name="c-lopmode"][value="some"]').checked = true; });
    });
    function drawGioNote() {
      var bd = fromLocalInput($('#c-bd').value), kt = fromLocalInput($('#c-kt').value), ph = +$('#c-phut').value || 0, msg;
      if (bd && kt && kt <= bd) msg = '<span class="warn">Giờ kết thúc phải sau giờ bắt đầu.</span>';
      else if (bd && kt && kt - bd < ph * 60000) msg = '<span class="warn">Khung giờ ngắn hơn thời gian làm bài ' + ph + ' phút – học sinh sẽ không đủ giờ.</span>';
      else if (!bd && !kt) msg = 'Để trống cả hai: cuộc thi mở ngay và không đóng.';
      else msg = (bd ? 'Mở lúc ' + fmtGio(bd) : 'Mở ngay') + ' · ' + (kt ? 'đóng lúc ' + fmtGio(kt) + '. Các câu được khóa ở mục luyện tập đến giờ đóng. Câu đã từng công khai có thể đã được học sinh biết trước.' : 'không đóng: dùng để luyện tập, không giữ kín lời giải.') +
        ' Giáo viên làm thử lúc nào cũng được.';
      $('#c-gio-note').innerHTML = msg;
    }
    ['#c-bd', '#c-kt', '#c-phut'].forEach(function (s) { $(s).addEventListener('input', drawGioNote); });
    drawGioNote();
    drawPicked();
    drawBank();
  }
  function toLocalInput(t) {
    if (!t) return '';
    var d = new Date(t);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fromLocalInput(v) {
    if (!v) return null;
    var t = new Date(v).getTime();       // chuỗi không có múi giờ → hiểu theo giờ máy
    return isNaN(t) ? null : t;
  }

  // ---- Làm bài thi (có đếm giờ) ----
  var TIMER = null;
  function stopTimer() { if (TIMER) { clearInterval(TIMER); TIMER = null; } }

  // viewTake lấy lượt thi từ DB.startAttempt. draw hiển thị câu hiện tại, startClock đếm ngược đến endsAt.
  // Bản nháp trong sessionStorage được tách theo học sinh và lượt thi để phục hồi câu chưa lưu.
  async function viewTake(cid) {
    var me = await DB.me();
    if (!me) { requireLogin(); return; }
    var a;
    try { a = await DB.startAttempt(cid); }
    catch (e) { V.innerHTML = '<div class="card err-box"><b>' + h(e.message) + '</b><p><a href="#/cuoc-thi">← Danh sách cuộc thi</a></p></div>'; return; }
    if (!a.problems.length) { V.innerHTML = '<div class="card">Đề thi chưa có câu nào.</div>'; return; }
    var n = a.problems.length, qi = 0, confirmSubmit = false, finishing = false;
    var pending = null, queue = Promise.resolve(), unsaved = {}, saving = 0;
    var draftKey = 'on10.draft.' + me.id + '.' + a.id;
    try {
      var draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}');
      a.problems.forEach(function (p) { if (Object.prototype.hasOwnProperty.call(draft, p.id)) { a.answers[p.id] = draft[p.id]; unsaved[p.id] = draft[p.id]; } });
    } catch (e) {}
    function keepDraft() { try { sessionStorage.setItem(draftKey, JSON.stringify(unsaved)); } catch (e) {} }
    function status() {
      var el = document.getElementById('t-save');
      if (el) el.textContent = saving ? 'Đang lưu bài…' : Object.keys(unsaved).length ? 'Chưa lưu hết. Kiểm tra mạng rồi bấm Lưu lại.' : 'Đã lưu bài';
    }
    function has(pid) { var v = a.answers[pid], q=a.problems.find(function(p){return p.id===pid;}); if(q&&q.loai==='dung_sai')return TF.complete(v); return v !== undefined && v !== null && String(v).trim() !== ''; }
    function count() { return a.problems.filter(function (p) { return has(p.id); }).length; }
    function left() { return (a.endsAt - Date.now()) / 1000; }
    function onErr(e) { toast(e.message, 'err'); }
    // saveOne nối yêu cầu lưu vào hàng đợi. flush đưa phần nhập đang chờ vào hàng, saveAll đợi trước khi nộp.
    function saveOne(pid, value) {
      unsaved[pid] = value; keepDraft(); saving++; status();
      queue = queue.then(async function () {
        try {
          await DB.saveAnswer(a.id, pid, value);
          if (unsaved[pid] === value) delete unsaved[pid];
        } catch (e) { onErr(e); }
        finally { saving--; keepDraft(); status(); }
      });
      return queue;
    }
    function flush() {
      if (pending) { clearTimeout(pending.t); var x = pending; pending = null; saveOne(x.pid, x.value); }
      return queue;
    }
    async function saveAll() {
      await flush();
      Object.keys(unsaved).forEach(function (pid) { saveOne(pid, unsaved[pid]); });
      await queue;
      if (Object.keys(unsaved).length) throw new Error('Bài chưa lưu hết nên chưa nộp. Hãy kiểm tra kết nối rồi thử lại.');
    }
    var warnLeave = function (e) {
      if (location.hash === here && (pending || saving || Object.keys(unsaved).length)) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warnLeave);
    function detach() { window.removeEventListener('beforeunload', warnLeave); window.removeEventListener('hashchange', detach); }
    window.addEventListener('hashchange', detach);
    function refreshSide() {
      var cnt = count();
      var c1 = document.getElementById('t-cnt'); if (c1) c1.textContent = 'Đã trả lời ' + cnt + '/' + n + ' câu';
      var b1 = document.getElementById('t-bar'); if (b1) b1.style.width = Math.round(cnt / n * 100) + '%';
      $$('.qdot').forEach(function (b, i) { b.classList.toggle('done', has(a.problems[i].id)); });
    }
    function goQ(i) { flush(); qi = i; draw(); window.scrollTo(0, 0); }

    function draw() {
      var p = a.problems[qi], ans = a.answers[p.id], cnt = count(), l = left();
      V.innerHTML =
        '<div class="take-bar">' +
          '<div class="take-title"><div class="eyebrow">ĐANG THI</div><b>' + h(a.ten) + '</b></div>' +
          '<span id="ct-timer" class="timer' + (l <= 60 ? ' low' : '') + '" role="timer" aria-label="Thời gian còn lại">' + fmtSecs(l) + '</span>' +
        '</div>' +
        '<div class="layout"><section class="col-main">' +
          '<article class="card problem">' +
            '<div class="muted small">CÂU ' + (qi + 1) + '/' + n + ' · ' + LOAI[p.loai].toUpperCase() + '</div>' +
            '<div class="statement">' + R.block(p.de) + '</div>' +
            (p.loai === 'tu_luan' ? '<div id="tl-box"></div>' : p.loai === 'dung_sai' ? TF.controls(p,ans) : p.loai === 'trac_nghiem'
              ? '<div class="opts">' + p.lua_chon.map(function (o, i) {
                  return '<button type="button" class="opt' + (has(p.id) && +ans === i ? ' on' : '') + '" data-i="' + i + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + R.inline(o) + '</span></button>';
                }).join('') + '</div>'
              : '<label class="lbl" for="t-ans">Đáp số</label>' +
                '<input id="t-ans" class="input mono ans-big" autocomplete="off" spellcheck="false" value="' + h(has(p.id) ? ans : '') + '" placeholder="VD: 3   ·   -1; 2   ·   2sqrt(3)   ·   3/4">' +
                '<div id="t-pv" class="ans-preview"></div>') +
            '<div class="actions spread">' +
              '<button type="button" class="btn" id="t-prev"' + (qi === 0 ? ' disabled' : '') + '>← Câu trước</button>' +
              '<button type="button" class="btn btn-dark" id="t-next"' + (qi === n - 1 ? ' disabled' : '') + '>Câu sau →</button>' +
            '</div>' +
          '</article>' +
        '</section><aside class="col-side">' +
          '<div class="card dark">' +
            '<span class="muted-light">Thí sinh</span><b class="who-big">' + h(me.name) + '</b>' +
            '<span class="muted-light" id="t-cnt">Đã trả lời ' + cnt + '/' + n + ' câu</span>' +
            '<div class="bar"><div id="t-bar" style="width:' + Math.round(cnt / n * 100) + '%"></div></div>' +
            '<div class="qnav">' + a.problems.map(function (q, i) {
              return '<button type="button" class="qdot' + (has(q.id) ? ' done' : '') + (i === qi ? ' cur' : '') + '" data-q="' + i + '" aria-label="Câu ' + (i + 1) + '">' + (i + 1) + '</button>';
            }).join('') + '</div>' +
            (confirmSubmit ? '<div class="warn-box">Còn ' + (n - cnt) + ' câu chưa trả lời. Bấm “Vẫn nộp bài” để nộp luôn.</div>' : '') +
            '<p id="t-save" role="status" aria-live="polite"></p><button type="button" class="btn btn-ghost-light" id="t-retry">Lưu lại</button>' +
            '<button type="button" class="btn btn-accent" id="t-submit">' + (confirmSubmit ? 'Vẫn nộp bài' : 'Nộp bài') + '</button>' +
          '</div>' +
        '</aside></div>';

      if (p.loai === 'tu_luan') {
        tlWidget($('#tl-box'), { pid: p.id, me: me, exam: true, baiThiId: a.id, daNop: has(p.id),
          onGraded: function (r) { var v = String(r.id); a.answers[p.id] = v; confirmSubmit = false; saveOne(p.id, v); refreshSide(); } });
      } else if (p.loai === 'dung_sai') {
        $$('[data-tf]').forEach(function(e){e.onchange=function(){var value=TF.value(V);a.answers[p.id]=value;confirmSubmit=false;saveOne(p.id,value);refreshSide();};});
      } else if (p.loai === 'trac_nghiem') {
        $$('.opt').forEach(function (b) {
          b.onclick = function () {
            var i = +b.getAttribute('data-i');
            a.answers[p.id] = i;
            confirmSubmit = false;
            saveOne(p.id, i);
            draw();
          };
        });
      } else {
        var inp = $('#t-ans'), pv = $('#t-pv');
        var upd = function () {
          var d = Checker.describe(inp.value);
          pv.innerHTML = !inp.value.trim() ? '' : d.ok
            ? '<span class="muted">Máy hiểu là:</span> <b class="mono">' + h(d.text) + '</b>'
            : '<span class="warn">' + h(d.text) + '</span>';
        };
        inp.addEventListener('input', function () {
          a.answers[p.id] = inp.value;
          unsaved[p.id] = inp.value; keepDraft(); status();
          if (pending) clearTimeout(pending.t);
          pending = { pid: p.id, value: inp.value, t: setTimeout(flush, 400) };
          upd();
          refreshSide();
        });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && qi < n - 1) goQ(qi + 1); });
        upd();
        inp.focus();
      }
      $('#t-prev').onclick = function () { if (qi > 0) goQ(qi - 1); };
      $('#t-next').onclick = function () { if (qi < n - 1) goQ(qi + 1); };
      $$('.qdot').forEach(function (b) { b.onclick = function () { goQ(+b.getAttribute('data-q')); }; });
      status();
      $('#t-retry').onclick = function () { saveAll().catch(onErr); };
      if (finishing) V.querySelectorAll('button, input, select').forEach(function (el) { el.disabled = true; });
      $('#t-submit').onclick = function () {
        flush();
        if (count() < n && !confirmSubmit) { confirmSubmit = true; draw(); return; }
        finish(false);
      };
    }

    // Cả nút nộp và đồng hồ đều gọi finish. Chỉ xóa bản nháp sau khi DB.finishAttempt thành công.
    async function finish(auto) {
      if (finishing) return;
      finishing = true;
      stopTimer();
      V.querySelectorAll('button, input, select').forEach(function (el) { el.disabled = true; });
      try {
        await saveAll();
        await DB.finishAttempt(a.id, auto);
        try { sessionStorage.removeItem(draftKey); } catch (e) {} detach();
        toast(auto ? 'Hết giờ – bài đã được nộp' : 'Đã nộp bài', 'ok');
        go('#/cuoc-thi/' + cid + '/ket-qua/' + a.id);
      } catch (e) { finishing = false; onErr(e); draw(); if (left() > 0) startClock(); }
    }

    draw();
    stopTimer();
    var here = location.hash;
    function startClock() { stopTimer(); TIMER = setInterval(function () {
      if (location.hash !== here) { flush(); stopTimer(); return; }
      var l = left(), el = document.getElementById('ct-timer');
      if (el) { el.textContent = fmtSecs(l); el.classList.toggle('low', l <= 60); }
      if (l <= 0) finish(true);
    }, 500); }
    startClock();
    if (Object.keys(unsaved).length) saveAll().catch(onErr);
  }

  // viewResult trình bày kết quả của một lượt. Để xem toàn bộ cuộc thi theo lớp, tìm viewAnalysis.
  async function viewResult(cid, aid) {
    var r = await DB.getResult(aid);
    if (!r) { V.innerHTML = '<div class="card"><h1>Không tìm thấy kết quả</h1><a href="#/cuoc-thi/' + h(cid) + '">← Về cuộc thi</a></div>'; return; }
    V.innerHTML =
      '<div class="crumbs"><a href="#/cuoc-thi">Cuộc thi</a> / <a href="#/cuoc-thi/' + h(cid) + '">' + h(r.ten) + '</a> / Kết quả</div>' +
      '<div class="col-main narrow-wide">' +
        '<div class="card dark res-hero">' +
          '<div class="eyebrow light">KẾT QUẢ CỦA ' + h(r.name.toUpperCase()) + '</div>' +
          '<div class="res-score"><span class="mono">' + r.score + '/' + r.total + '</span><span>câu đúng · ' + point10(r.score, r.total) + ' điểm (thang 10)</span></div>' +
          '<div class="p-meta"><span class="chip chip-dark">Thời gian ' + fmtSecs(r.secs) + '</span>' +
            (r.rank ? '<span class="chip chip-gold">Hạng ' + r.rank + ' / ' + r.of + '</span>' : '') + '</div>' +
          (r.auto ? '<p class="note-light">Hết giờ – bài đã được nộp tự động.</p>' : '') +
          (r.anDapAn ? '<p class="note-light">' + (r.ketThuc && Date.now() >= r.ketThuc
            ? 'Đề có câu riêng của giáo viên (hoặc câu đang dùng trong cuộc thi khác) nên chưa công khai đáp án, lời giải.'
            : 'Đáp án và lời giải sẽ hiện sau khi cuộc thi kết thúc' + (r.ketThuc ? ' (' + fmtGio(r.ketThuc) + ')' : '') + '.') + '</p>' : '') +
          (r.best ? '<p class="muted-light">Bảng xếp hạng giữ lần thi tốt nhất: ' + r.best.score + '/' + r.best.total + ' câu trong ' + fmtSecs(r.best.secs) + '.</p>' : '') +
          '<div class="actions"><a class="btn btn-accent" href="#/cuoc-thi/' + h(cid) + '">Xem bảng xếp hạng</a>' +
            (r.isMe && !(r.ketThuc && Date.now() >= r.ketThuc && !(CUR_ME && CUR_ME.staff)) ? '<a class="btn btn-ghost-light" href="#/cuoc-thi/' + h(cid) + '/lam">Thi lại</a>' : '') + '</div>' +
        '</div>' +
        '<div class="card"><h2>Xem lại bài làm</h2>' + r.details.map(function (d, i) {
          var ok = d.verdict === 'AC';
          return '<div class="review ' + (ok ? 'ok' : 'bad') + '">' +
            '<div class="review-head"><b>Câu ' + (i + 1) + '</b><span class="mono muted">' + h(d.pid) + '</span>' + verdictChip(d.verdict) + '</div>' +
            '<div class="statement small-st">' + R.block(d.de) + '</div>' +
            '<div class="review-ans"><span class="muted">Bạn trả lời:</span> ' + (d.answer ? '<b>' + R.inline(d.answer) + '</b>' : '<i class="muted">bỏ trống</i>') + '</div>' +
            (ok || !d.key ? '' : '<div class="review-ans"><span class="muted">Đáp án đúng:</span> <b class="ok">' + R.inline(d.key) + '</b></div>') +
            (d.loi_giai ? '<details class="hint"><summary>Lời giải</summary>' + R.block(d.loi_giai) + '</details>' : '') +
          '</div>';
        }).join('') + '</div>' +
      '</div>';
  }

  // ======================================================================
  // Giáo viên
  // ======================================================================
  // @17 Quản lý lớp và phân tích kết quả
  // teacherHead tạo thanh điều hướng. viewStats hiển thị số liệu lớp, viewClasses liệt kê lớp được quản lý,
  // viewClass mở danh sách học sinh, viewTeachers quản lý tài khoản giáo viên.
  function teacherHead(tab, sub) {
    return '<div class="page-head"><h1>Giáo viên</h1>' + (sub ? '<span class="muted">' + h(sub) + '</span>' : '') + '</div>' +
      '<nav class="tabs" aria-label="Mục giáo viên">' +
        '<a href="#/giao-vien/lop"' + (tab === 'lop' ? ' class="on"' : '') + '>Lớp & học sinh</a>' +
        '<a href="#/giao-vien"' + (tab === 'bank' ? ' class="on"' : '') + '>Ngân hàng bài</a>' +
        '<a href="#/giao-vien/thong-ke"' + (tab === 'stats' ? ' class="on"' : '') + '>Thống kê</a>' +
        (CUR_ME && CUR_ME.admin ? '<a href="#/giao-vien/gv"' + (tab === 'gv' ? ' class="on"' : '') + '>Giáo viên</a>' : '') +
        '<a href="#/giao-vien/to-chuc"' + (tab === 'org' ? ' class="on"' : '') + '>Tổ chức & cơ sở</a>' +
        '<a href="#/giao-vien/tu-luan"' + (tab === 'tl' ? ' class="on"' : '') + '>✍️ Tự luận</a>' +
        '<a href="#/giao-vien/hieu-qua"' + (tab === 'hq' ? ' class="on"' : '') + '>📊 Hiệu quả</a>' +
        '<a href="#/giao-vien/bao-loi"' + (tab === 'bl' ? ' class="on"' : '') + '>⚠️ Báo lỗi</a>' +
        '<a href="#/giao-vien/hoat-dong"' + (tab === 'hd' ? ' class="on"' : '') + '>📈 Hoạt động</a>' +
        '<a href="#/giao-vien/nghien-cuu">Theo dõi thực nghiệm</a><a href="#/cuoc-thi">Cuộc thi</a>' +
      '</nav>';
  }

  // ---------- biểu đồ cho trang thống kê ----------
  var ST_LV = {
    weak: { ten: 'Cần luyện gấp', mau: '#C4564B', goi: 'Dạy lại' },
    mid: { ten: 'Cần củng cố', mau: '#D7A13E', goi: 'Luyện thêm' },
    good: { ten: 'Đang tốt', mau: '#3F8C62', goi: 'Duy trì' },
    none: { ten: 'Chưa có lượt nộp', mau: '#D9D3C6', goi: 'Chưa làm' }
  };
  var ST_ORDER = ['weak', 'mid', 'good', 'none'];
  function stLv(rate, kem) { return rate === null || rate === undefined ? 'none' : rate < kem ? 'weak' : rate < 75 ? 'mid' : 'good'; }
  function stSegs(list, kem) {
    var c = { weak: 0, mid: 0, good: 0, none: 0 };
    list.forEach(function (x) { c[stLv(x.rate, kem)]++; });
    return ST_ORDER.map(function (k) { return { key: k, ten: ST_LV[k].ten, mau: ST_LV[k].mau, v: c[k] }; });
  }
  // Biểu đồ tròn (dạng vành khuyên): mỗi phần là một cung, đo bằng pathLength = 100
  function stDonut(segs, center, label) {
    var total = segs.reduce(function (s, x) { return s + x.v; }, 0), off = 0;
    var n = segs.filter(function (x) { return x.v; }).length, gap = n > 1 ? 1.2 : 0;
    var arcs = total ? segs.map(function (x, i) {
      if (!x.v) return '';
      var p = x.v / total * 100;
      var a = '<circle class="stx-arc" cx="70" cy="70" r="54" pathLength="100" stroke="' + x.mau + '" stroke-dasharray="' + Math.max(0.01, p - gap).toFixed(2) + ' 100" stroke-dashoffset="' + (-off).toFixed(2) + '" style="--i:' + i + '">' +
        '<title>' + h(x.ten) + ': ' + x.v + ' (' + Math.round(p) + '%)</title></circle>';
      off += p;
      return a;
    }).join('') : '';
    return '<div class="stx-donut" role="img" aria-label="' + h(label) + '"><svg viewBox="0 0 140 140" aria-hidden="true"><circle class="stx-track" cx="70" cy="70" r="54"/>' +
      '<g transform="rotate(-90 70 70)">' + arcs + '</g></svg><div class="stx-donut-c">' + center + '</div></div>';
  }
  function stLegend(segs) {
    var total = segs.reduce(function (s, x) { return s + x.v; }, 0);
    return '<ul class="stx-legend">' + segs.map(function (x) {
      return '<li class="' + (x.v ? '' : 'zero') + '"><i style="background:' + x.mau + '"></i><span>' + x.ten + '</span><b class="mono">' + x.v + '<em>' + (total ? Math.round(x.v / total * 100) : 0) + '%</em></b></li>';
    }).join('') + '</ul>';
  }
  function stPct(rate) { return rate === null || rate === undefined ? '—' : rate + '%'; }

  async function viewStats() {
    if (!(await gvOnly())) return;
    var classes = await DB.listClasses();
    if (STATS_LOP && STATS_LOP !== 'none' && !classes.some(function (l) { return l.id === STATS_LOP; })) STATS_LOP = '';
    var s = await DB.classStats(STATS_LOP || undefined);
    var ng = s.nguong, KEM = ng.kem;
    var dangSegs = stSegs(s.dangs, KEM);
    var hsLam = s.students.filter(function (u) { return u.nop; });
    var hsSegs = stSegs(s.students, KEM);
    var lvAll = stLv(s.rate, KEM);
    var focus = s.dangs.filter(function (d) { var l = stLv(d.rate, KEM); return l === 'weak' || l === 'mid'; })
      .sort(function (a, b) { return a.rate - b.rate || b.nop - a.nop; });
    var chuaLam = s.dangs.filter(function (d) { return d.rate === null; });
    var canKem = hsLam.filter(function (u) { return u.rate < KEM || u.weak; })
      .sort(function (a, b) { return a.rate - b.rate || b.nop - a.nop; });
    var hsChua = s.students.length - hsLam.length;
    var bars = s.dangs.slice().sort(function (a, b) { return (a.rate === null) - (b.rate === null) || a.rate - b.rate; });
    var pv = focus[0];

    V.innerHTML =
      teacherHead('stats', '') +
      '<div class="stx">' +
      '<div class="filters stx-filters">' + lopSelect('st-lop', classes, STATS_LOP, true) +
        '<span class="stx-key"><i style="background:' + ST_LV.weak.mau + '"></i>dưới ' + KEM + '% <i style="background:' + ST_LV.mid.mau + '"></i>' + KEM + '–74% <i style="background:' + ST_LV.good.mau + '"></i>từ 75% đúng</span></div>' +

      // ---- lời khuyên chính ----
      (pv ? '<div class="stx-alert lv-' + stLv(pv.rate, KEM) + '"><span class="stx-alert-ico" aria-hidden="true">!</span><div><b>Ưu tiên ôn trước: ' + h(pv.dang) + '</b>' +
        '<span>Chỉ ' + pv.rate + '% lượt nộp đúng · ' + pv.soHs + ' học sinh đã làm · ' + pv.nop + ' lượt nộp.' +
        (focus.length > 1 ? ' Còn ' + (focus.length - 1) + ' dạng khác chưa đạt 75%.' : '') + '</span></div>' +
        '<a class="btn btn-sm to-dang" href="#/bai" data-dang="' + h(pv.dang) + '">Xem bài dạng này</a></div>'
        : s.nop ? '<div class="stx-alert lv-good"><span class="stx-alert-ico" aria-hidden="true">✓</span><div><b>Lớp đang làm tốt</b><span>Mọi dạng đã có lượt nộp đều đạt từ 75% đúng trở lên.</span></div></div>' : '') +

      // ---- ba biểu đồ tròn ----
      '<div class="stx-top">' +
        '<section class="stx-card stx-overall"><h2>Tỉ lệ đúng chung</h2>' +
          stDonut(s.rate === null ? [] : [{ ten: 'Đúng', mau: ST_LV[lvAll].mau, v: s.rate }, { ten: 'Chưa đúng', mau: 'transparent', v: 100 - s.rate }],
            '<b class="stx-big">' + stPct(s.rate) + '</b><span>' + (s.rate === null ? 'chưa có lượt nộp' : ST_LV[lvAll].ten.toLowerCase()) + '</span>', 'Tỉ lệ đúng chung ' + stPct(s.rate)) +
          '<div class="stx-kpis"><div><b class="mono">' + s.soHs + '</b><span>học sinh</span></div><div><b class="mono">' + s.nop + '</b><span>lượt nộp</span></div><div><b class="mono">' + s.soBai + '</b><span>bài</span></div></div>' +
        '</section>' +
        '<section class="stx-card"><h2>Dạng bài theo mức</h2><p class="muted small">' + s.dangs.length + ' dạng trong ngân hàng</p>' +
          '<div class="stx-pie">' + stDonut(dangSegs, '<b class="stx-big">' + dangSegs[0].v + '</b><span>dạng cần<br>luyện gấp</span>', 'Phân bố dạng bài theo mức') + stLegend(dangSegs) + '</div>' +
        '</section>' +
        '<section class="stx-card"><h2>Học sinh theo mức</h2><p class="muted small">Theo tỉ lệ đúng của từng em</p>' +
          '<div class="stx-pie">' + stDonut(hsSegs, '<b class="stx-big">' + hsSegs[0].v + '</b><span>em cần<br>kèm thêm</span>', 'Phân bố học sinh theo mức') + stLegend(hsSegs) + '</div>' +
        '</section>' +
      '</div>' +

      // ---- cần luyện thêm + học sinh cần kèm ----
      '<div class="stx-mid">' +
        '<section class="stx-card"><div class="stx-h"><h2>Phần cần luyện thêm</h2><span class="muted small">Xếp theo mức ưu tiên – yếu nhất lên đầu</span></div>' +
          (focus.length ? '<ol class="stx-focus">' + focus.slice(0, 6).map(function (d, i) {
            var l = stLv(d.rate, KEM);
            return '<li><a href="#/bai" class="to-dang stx-fi lv-' + l + '" data-dang="' + h(d.dang) + '">' +
              '<span class="stx-rank mono">' + (i + 1) + '</span>' +
              '<span class="stx-fi-m"><span class="stx-fi-t">' + h(d.dang) + '<em class="stx-tag">' + ST_LV[l].goi + '</em></span>' +
                '<span class="stx-meter"><i style="--w:' + d.rate + '%"></i><u style="left:' + KEM + '%"></u><u style="left:75%"></u></span>' +
                '<span class="muted small-line">' + d.soHs + ' học sinh đã làm · ' + d.nop + ' lượt nộp · ' + d.soBai + ' bài</span></span>' +
              '<b class="stx-fi-p mono">' + d.rate + '%</b></a></li>';
          }).join('') + '</ol>' + (focus.length > 6 ? '<p class="muted small">… và ' + (focus.length - 6) + ' dạng khác, xem biểu đồ bên dưới.</p>' : '')
            : '<p class="stx-empty">' + (s.nop ? 'Không có dạng nào dưới 75% đúng.' : 'Chưa có lượt nộp nào – khi học sinh bắt đầu luyện, phần yếu sẽ hiện ở đây.') + '</p>') +
          (chuaLam.length ? '<div class="stx-untouched"><span>Chưa ai luyện (' + chuaLam.length + '):</span>' + chuaLam.map(function (d) {
            return '<a href="#/bai" class="to-dang chip" data-dang="' + h(d.dang) + '">' + h(d.dang) + '</a>';
          }).join('') + '</div>' : '') +
        '</section>' +
        '<section class="stx-card"><div class="stx-h"><h2>Học sinh cần kèm thêm</h2><span class="muted small">Dưới ' + KEM + '% đúng hoặc có dạng yếu</span></div>' +
          (canKem.length ? '<ul class="stx-kids">' + canKem.slice(0, 7).map(function (u) {
            return '<li><span class="stx-ava lv-' + stLv(u.rate, KEM) + '">' + h((u.name.trim().split(/\s+/).pop() || '?').charAt(0)) + '</span>' +
              '<span class="stx-kid-m"><b>' + h(u.name) + '</b>' + (!STATS_LOP && u.lopTen ? ' <span class="muted small">' + h(u.lopTen) + '</span>' : '') +
              '<span class="muted small-line">' + (u.weak ? 'Yếu nhất: ' + h(u.weak) + ' (' + u.weakRate + '%)' + (u.weakMore ? ' · +' + u.weakMore + ' dạng' : '') : u.nop + ' lượt nộp') + '</span></span>' +
              rateChip(u.rate) + '</li>';
          }).join('') + '</ul>' + (canKem.length > 7 ? '<p class="muted small">… và ' + (canKem.length - 7) + ' em khác trong bảng bên dưới.</p>' : '')
            : '<p class="stx-empty">' + (hsLam.length ? 'Không có em nào dưới ' + KEM + '% đúng.' : 'Chưa có học sinh nào nộp bài.') + '</p>') +
          (hsChua ? '<p class="stx-note"><b>' + hsChua + '</b> học sinh chưa luyện bài nào.</p>' : '') +
        '</section>' +
      '</div>' +

      // ---- biểu đồ cột tất cả các dạng ----
      '<section class="stx-card stx-barcard"><div class="stx-h"><h2>Tỉ lệ đúng theo từng dạng</h2><span class="muted small">Vạch mờ: ngưỡng ' + KEM + '% và 75%</span></div>' +
        (bars.length ? '<div class="stx-bars">' + bars.map(function (d, i) {
          var l = stLv(d.rate, KEM);
          return '<a href="#/bai" class="to-dang stx-bar-r" data-dang="' + h(d.dang) + '" style="--i:' + i + '"><span class="stx-bar-n">' + h(d.dang) + '</span>' +
            '<span class="stx-bar-t"><i class="lv-' + l + '" style="--w:' + (d.rate || 0) + '%"></i><u style="left:' + KEM + '%"></u><u style="left:75%"></u></span>' +
            '<b class="mono stx-bar-p">' + (d.rate === null ? '<span class="muted">chưa làm</span>' : d.rate + '%') + '</b></a>';
        }).join('') + '<div class="stx-axis" aria-hidden="true"><span></span><span class="stx-axis-in"><em style="left:0">0%</em><em style="left:' + KEM + '%">' + KEM + '%</em><em style="left:75%">75%</em><em style="left:100%">100%</em></span><span></span></div></div>'
          : '<p class="stx-empty">Ngân hàng chưa có bài.</p>') +
      '</section>' +

      '<div class="layout"><section class="col-main">' +
        '<div class="card flush"><div class="card-pad"><h2>Theo học sinh</h2></div><div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>Học sinh</th><th class="num">Bài đã giải</th><th class="num">Lượt nộp</th><th class="num">Tỉ lệ đúng</th><th title="Dạng có tỉ lệ đúng dưới ' + KEM + '%">Dạng yếu (&lt; ' + KEM + '%)</th><th>Hoạt động gần nhất</th></tr></thead><tbody>' +
          (s.students.length ? s.students.map(function (u) {
            return '<tr><td><b>' + h(u.name) + '</b>' + (!STATS_LOP && u.lopTen ? ' <span class="muted small">' + h(u.lopTen) + '</span>' : '') + '</td><td class="num mono">' + u.solved + '</td><td class="num mono">' + u.nop + '</td><td class="num">' + rateChip(u.rate) + '</td>' +
              '<td>' + (u.weak ? '<span class="chip lv-weak">' + h(u.weak) + ' · ' + u.weakRate + '%</span>' + (u.weakMore ? ' <span class="muted small">+' + u.weakMore + ' dạng</span>' : '')
                : '<span class="muted">' + (u.nop ? 'không có' : '—') + '</span>') + '</td>' +
              '<td class="muted nowrap">' + (u.last ? fmtTime(u.last) : '—') + '</td></tr>';
          }).join('') : '<tr><td colspan="6" class="empty">Chưa có học sinh nào.</td></tr>') +
        '</tbody></table></div></div>' +
      '</section><aside class="col-side">' +
        '<div class="card"><h3>Bài lớp làm kém</h3><p class="muted small">Chỉ gồm các bài có tỉ lệ đúng dưới ' + KEM + '%.</p>' + (s.hardest.length
          ? s.hardest.map(function (p) {
              return '<a class="goiy" href="#/bai/' + h(p.id) + '"><span class="goiy-t"><span class="mono pid">' + h(p.id) + '</span>' + R.inline(p.tieu_de) + '<span class="muted small-line">' + p.nop + ' lượt nộp</span></span>' + rateChip(p.rate) + '</a>';
            }).join('')
          : '<p class="muted">' + (s.nop ? 'Không có bài nào lớp làm kém.' : 'Chưa có lượt nộp.') + '</p>') + '</div>' +
        '<div class="card"><h3>Cuộc thi</h3><p class="muted small">Bấm tên cuộc thi để xem phân tích chi tiết: phổ điểm, câu khó, dạng cần dạy lại.</p>' + (s.contests.length
          ? '<table class="tbl tbl-mini"><tbody>' + s.contests.map(function (c) {
              return '<tr><td><a href="#/cuoc-thi/' + h(c.id) + '/phan-tich" title="Phân tích kết quả">' + h(c.ten) + '</a></td><td class="num mono">' + c.soNguoi + ' HS</td><td class="num mono">' + (c.tb === null ? '—' : 'TB ' + String(c.tb).replace('.', ',')) + '</td></tr>';
            }).join('') + '</tbody></table>'
          : '<p class="muted">Chưa có cuộc thi.</p>') + '</div>' +
      '</aside></div>' +
      '</div>';
    $$('.to-dang').forEach(function (a) { a.addEventListener('click', function () { F.dang = a.getAttribute('data-dang'); }); });
    $('#st-lop').onchange = function (e) { STATS_LOP = e.target.value; viewStats(); };
    hocStatsBlock();
  }

  // ---------- Lớp & học sinh ----------
  var STATUS = {
    hoat_dong: '<span class="chip lv-good">Hoạt động</span>',
    cho_duyet: '<span class="chip lv-mid">Chờ duyệt</span>',
    khoa: '<span class="chip lv-weak">Đã khoá</span>'
  };

  async function viewClasses() {
    var me = await gvOnly();
    if (!me) return;
    var all = await DB.listClasses(), none = await DB.unassignedCount(), org = await DB.orgInfo();
    var classes = all.filter(function (l) { return l.quanLy; });
    var total = classes.reduce(function (s, l) { return s + l.soHs; }, 0) + none;
    var cho = classes.reduce(function (s, l) { return s + l.soCho; }, 0);
    V.innerHTML =
      teacherHead('lop', me.orgTen || '') +
      (cho ? '<div class="warn-box">Có <b>' + cho + '</b> học sinh tự đăng ký đang chờ duyệt – mở lớp có nhãn “chờ duyệt” để kích hoạt.</div>' : '') +
      '<div class="layout"><section class="col-main">' +
        lopGroups(classes, org, none ? '<a class="card ct-card lop-card lop-none" href="#/giao-vien/lop/none"><div class="eyebrow">CẦN XẾP LỚP</div><h3 class="lop-ten">Chưa xếp lớp</h3><div class="muted">' + none + ' học sinh</div></a>' : '') +
        (!classes.length && !none ? '<div class="card muted">' + (me.admin ? 'Chưa có lớp nào. Tạo lớp ở bên cạnh rồi thêm học sinh.' : 'Bạn chưa được phân công lớp nào – nhờ admin phân lớp ở mục Giáo viên.') + '</div>' : '') +
      '</section><aside class="col-side">' +
        (me.admin ? '<form class="card" id="f-lop"><h3>Tạo lớp mới</h3>' +
          '<label class="lbl" for="l-ten">Tên lớp</label><input id="l-ten" class="input" maxlength="40" placeholder="VD: 9A2">' +
          '<label class="lbl" for="l-nk">Năm học</label><input id="l-nk" class="input" maxlength="20" value="' + h(schoolYear()) + '">' +
          (org.coSo.length ? '<label class="lbl" for="l-cs">Cơ sở</label><select id="l-cs" class="input"><option value="">— Chưa thuộc cơ sở —</option>' + org.coSo.map(function (c) { return '<option value="' + h(c.id) + '">' + h(c.ten) + '</option>'; }).join('') + '</select>' : '') +
          '<div class="actions"><button type="submit" class="btn btn-primary">Tạo lớp</button></div>' +
        '</form>' : '') +
        '<div class="card dark"><h3>Tổ chức</h3>' +
          '<div class="og-side-brand">' + orgLogo(org, 'md') + '<span><b>' + h(org.ten || me.orgTen || '—') + '</b>' + (org.khauHieu ? '<em>' + h(org.khauHieu) + '</em>' : '') + '</span></div>' +
          '<div class="kv"><span>Cơ sở</span><b>' + org.coSo.length + '</b></div>' +
          '<div class="kv"><span>' + (me.admin ? 'Số lớp' : 'Lớp bạn quản lý') + '</span><b>' + classes.length + '</b></div>' +
          '<div class="kv"><span>Học sinh</span><b>' + total + '</b></div>' +
          '<p class="muted-light small">' + (me.admin
            ? 'Bạn là admin: tạo lớp, cấp tài khoản giáo viên và phân lớp ở tab “Giáo viên”.'
            : 'Bạn quản lý học sinh các lớp được admin phân công: duyệt đăng ký, khoá, đặt lại mật khẩu.') + '</p>' +
          '<a class="btn btn-accent og-side-btn" href="#/giao-vien/to-chuc">Tuỳ chỉnh tổ chức & cơ sở →</a>' +
        '</div>' +
      '</aside></div>';
    var f = $('#f-lop');
    if (f) f.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var id = await DB.saveClass({ ten: $('#l-ten').value, nienKhoa: $('#l-nk').value });
        if ($('#l-cs') && $('#l-cs').value) await DB.setClassCoSo(id, $('#l-cs').value);
        toast('Đã tạo lớp', 'ok');
        go('#/giao-vien/lop/' + id);
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function viewClass(lid) {
    var me = await gvOnly();
    if (!me) return;
    var isNone = lid === 'none';
    var l = isNone ? { id: 'none', ten: 'Chưa xếp lớp', nienKhoa: '' } : await DB.getClass(lid);
    if (!l) { V.innerHTML = '<div class="card"><h1>Không tìm thấy lớp</h1><a href="#/giao-vien/lop">← Danh sách lớp</a></div>'; return; }
    if (isNone ? !me.admin : me.quanLy.indexOf(lid) < 0) {
      V.innerHTML = '<div class="card"><h1>Bạn không quản lý lớp này</h1><p class="muted">Admin phân công lớp cho giáo viên ở mục Giáo viên → tab Giáo viên.</p><a href="#/giao-vien/lop">← Lớp của bạn</a></div>';
      return;
    }
    var classes = (await DB.listClasses()).filter(function (c) { return c.quanLy; });
    var all = await DB.listStudents(lid);
    var pending = all.filter(function (u) { return u.status === 'cho_duyet'; });
    var hs = all.filter(function (u) { return u.status !== 'cho_duyet'; });
    var fresh = NEW_ACCOUNTS && NEW_ACCOUNTS.lid === lid ? NEW_ACCOUNTS.list : null;
    NEW_ACCOUNTS = null;
    var showPw = !!fresh, armedDel = null, armedLop = false, editing = false;
    var pwHidden = hs.length && hs[0].pass === undefined;   // máy chủ: mật khẩu đã mã hoá, không xem lại được

    function lopOpts(cur) {
      return (me.admin ? '<option value=""' + (!cur ? ' selected' : '') + '>Chưa xếp lớp</option>' : '') +
        classes.map(function (c) { return '<option value="' + h(c.id) + '"' + (cur === c.id ? ' selected' : '') + '>' + h(c.ten) + '</option>'; }).join('');
    }

    function draw() {
      V.innerHTML =
        '<div class="crumbs"><a href="#/giao-vien/lop">Lớp & học sinh</a> / ' + h(l.ten) + '</div>' +
        '<div class="page-head">' +
          (editing
            ? '<form id="f-ren" class="filters"><input id="r-ten" class="input" maxlength="40" value="' + h(l.ten) + '" aria-label="Tên lớp"><input id="r-nk" class="input" maxlength="20" value="' + h(l.nienKhoa || '') + '" aria-label="Năm học" placeholder="Năm học"><button type="submit" class="btn btn-primary">Lưu</button><button type="button" class="btn" id="r-cancel">Huỷ</button></form>'
            : '<h1>' + (isNone ? 'Chưa xếp lớp' : 'Lớp ' + h(l.ten)) + '</h1><span class="muted">' + hs.length + ' học sinh' + (l.nienKhoa ? ' · năm học ' + h(l.nienKhoa) : '') + '</span>') +
          (me.admin && !isNone && !editing ? '<span class="push actions tight"><button type="button" class="btn btn-sm" id="l-ren">Đổi tên</button><button type="button" class="btn btn-sm btn-danger-soft" id="l-del">' + (armedLop ? 'Bấm lần nữa để xoá lớp' : 'Xoá lớp') + '</button></span>' : '') +
        '</div>' +
        (armedLop ? '<p class="warn-box">Xoá lớp không xoá học sinh: các bạn chuyển sang “Chưa xếp lớp”, bài làm vẫn giữ.</p>' : '') +
        (pending.length ? '<div class="card pending"><div class="card-head"><h2>Chờ duyệt (' + pending.length + ')</h2><span class="muted small">Học sinh tự đăng ký – kiểm tra đúng tên trong lớp rồi kích hoạt</span></div>' +
          '<div class="table-wrap"><table class="tbl"><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Đăng ký lúc</th><th></th></tr></thead><tbody>' +
          pending.map(function (u) {
            return '<tr><td><b>' + h(u.name) + '</b></td><td class="mono">' + h(u.username) + '</td><td class="muted nowrap">' + (u.createdAt ? fmtTime(u.createdAt) : '—') + '</td>' +
              '<td class="nowrap"><button type="button" class="btn btn-sm btn-primary ok-btn" data-id="' + h(u.id) + '">Kích hoạt</button> ' +
              '<button type="button" class="btn btn-sm ' + (armedDel === u.id ? 'btn-danger' : 'btn-danger-soft') + ' dl" data-id="' + h(u.id) + '">' + (armedDel === u.id ? 'Chắc chắn từ chối?' : 'Từ chối') + '</button></td></tr>';
          }).join('') + '</tbody></table></div></div>' : '') +
        (fresh ? '<div class="card fresh"><div class="card-head"><h2>' + (fresh.length > 1 ? 'Đã cấp ' + fresh.length + ' tài khoản' : 'Tài khoản / mật khẩu mới') + '</h2><button type="button" class="btn btn-sm btn-accent" id="copy-new">Sao chép danh sách</button></div>' +
          '<p class="muted-light">Phát cho từng bạn tên đăng nhập và mật khẩu dưới đây – mật khẩu chỉ hiện một lần. Các bạn có thể tự đổi mật khẩu sau khi đăng nhập.</p>' +
          '<div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Mật khẩu</th></tr></thead><tbody>' +
          fresh.map(function (a) { return '<tr><td>' + h(a.name) + '</td><td class="mono">' + h(a.username) + '</td><td class="mono">' + h(a.pass) + '</td></tr>'; }).join('') +
          '</tbody></table></div></div>' : '') +
        '<div class="layout"><section class="col-main">' +
          '<div class="card flush"><div class="card-pad card-head"><h2>Danh sách học sinh</h2>' +
            (hs.length ? '<span class="actions tight">' + (pwHidden ? '' : '<label class="check"><input type="checkbox" id="show-pw"' + (showPw ? ' checked' : '') + '> Hiện mật khẩu</label>') +
              '<button type="button" class="btn btn-sm" id="copy-all">Sao chép ' + (pwHidden ? 'tên đăng nhập' : 'tài khoản') + '</button></span>' : '') + '</div>' +
          (pwHidden && hs.length ? '<p class="muted small card-pad-x">Mật khẩu được mã hoá trên máy chủ nên không xem lại được. Học sinh quên mật khẩu → bấm “Đặt lại MK”.</p>' : '') +
          '<div class="table-wrap"><table class="tbl">' +
            '<thead><tr><th class="num">#</th><th>Họ tên</th><th>Tên đăng nhập</th>' + (pwHidden ? '' : '<th>Mật khẩu</th>') + '<th>Trạng thái</th><th class="num">Đã giải</th><th>Lớp</th><th></th></tr></thead><tbody>' +
            (hs.length ? hs.map(function (u, i) {
              var locked = u.status === 'khoa';
              var ghi = (u.truongNhap || u.lopNhap) && (!u.lopId || isNone) ? '<div class="muted small">Tự ghi: ' + h([u.truongNhap, u.lopNhap ? 'lớp ' + u.lopNhap : ''].filter(Boolean).join(' · ')) + '</div>' : '';
              return '<tr class="' + (locked ? 'row-locked' : '') + '"><td class="num muted">' + (i + 1) + '</td><td><b>' + h(u.name) + '</b>' + ghi + '</td>' +
                '<td class="mono">' + h(u.username) + '</td>' +
                (pwHidden ? '' : '<td class="mono">' + (showPw ? h(u.pass) : '••••••') + '</td>') +
                '<td>' + (STATUS[u.status] || '') + '</td>' +
                '<td class="num mono">' + u.solved + '</td>' +
                '<td><select class="input input-sm mv" data-id="' + h(u.id) + '" aria-label="Chuyển lớp cho ' + h(u.name) + '">' + lopOpts(u.lopId) + '</select></td>' +
                '<td class="nowrap"><button type="button" class="btn btn-sm rs" data-id="' + h(u.id) + '">Đặt lại MK</button> ' +
                  '<button type="button" class="btn btn-sm lk" data-id="' + h(u.id) + '" data-lock="' + (locked ? '0' : '1') + '">' + (locked ? 'Mở khoá' : 'Khoá') + '</button> ' +
                  '<button type="button" class="btn btn-sm ' + (armedDel === u.id ? 'btn-danger' : 'btn-danger-soft') + ' dl" data-id="' + h(u.id) + '">' + (armedDel === u.id ? 'Xoá cả bài làm?' : 'Xoá') + '</button></td></tr>';
            }).join('') : '<tr><td colspan="8" class="empty">' + (isNone ? 'Không còn học sinh nào chưa xếp lớp.' : 'Lớp chưa có học sinh – dán danh sách tên ở bên cạnh, hoặc để học sinh tự đăng ký rồi duyệt.') + '</td></tr>') +
          '</tbody></table></div></div>' +
        '</section><aside class="col-side">' +
          '<form class="card" id="f-add"><h3>Thêm học sinh' + (isNone ? '' : ' vào lớp ' + h(l.ten)) + '</h3>' +
            '<p class="muted small">Mỗi dòng một họ tên (dán thẳng từ Excel/Word được). Hệ thống tự cấp tên đăng nhập và mật khẩu 6 số.</p>' +
            '<textarea id="a-names" class="input" rows="8" placeholder="Nguyễn Minh An&#10;Trần Thu Hà&#10;Lê Quốc Bảo"></textarea>' +
            '<div id="a-sum" class="muted small"></div>' +
            '<div class="actions"><button type="submit" class="btn btn-primary">Cấp tài khoản</button></div>' +
          '</form>' +
          (!isNone ? '<div class="card"><h3>Học sinh tự đăng ký</h3><p class="muted small">Học sinh vào trang <b>Đăng nhập → Đăng ký</b>, chọn lớp ' + h(l.ten) + '. Bạn nhận thông báo ở chuông 🔔 và kích hoạt tại đây. Tài khoản chưa kích hoạt không làm bài được.</p></div>' : '') +
          (!isNone ? '<div class="card"><h3>Trong lớp này</h3><p class="muted small">Giao cuộc thi cho lớp ở trang <a href="#/cuoc-thi">Cuộc thi</a> → Sửa đề → “Lớp được thi”. Xem tiến độ lớp ở <a href="#/giao-vien/thong-ke" id="to-stats">Thống kê</a>.</p></div>' : '') +
        '</aside></div>';
      bind();
    }

    function accountsText(list) {
      var withPw = list.length && list[0].pass !== undefined;
      return 'Họ tên\tTên đăng nhập' + (withPw ? '\tMật khẩu' : '') + '\n' +
        list.map(function (a) { return a.name + '\t' + a.username + (withPw ? '\t' + a.pass : ''); }).join('\n');
    }
    async function copy(text) {
      try { await navigator.clipboard.writeText(text); toast('Đã sao chép – dán vào Excel/Word để in phát cho lớp', 'ok'); }
      catch (e) { toast('Trình duyệt không cho sao chép – hãy bôi đen bảng và Ctrl+C', 'err'); }
    }
    async function act(fn, msg) {
      try { await fn(); if (msg) toast(msg, 'ok'); viewClass(lid); }
      catch (err) { toast(err.message, 'err'); }
    }

    function bind() {
      var sp = $('#show-pw'); if (sp) sp.onchange = function () { showPw = sp.checked; draw(); };
      var ca = $('#copy-all'); if (ca) ca.onclick = function () { copy(accountsText(hs)); };
      var cn = $('#copy-new'); if (cn) cn.onclick = function () { copy(accountsText(fresh)); };
      var ts = $('#to-stats'); if (ts) ts.onclick = function () { STATS_LOP = lid; };
      var ren = $('#l-ren'); if (ren) ren.onclick = function () { editing = true; draw(); $('#r-ten').focus(); };
      var rc = $('#r-cancel'); if (rc) rc.onclick = function () { editing = false; draw(); };
      var fr = $('#f-ren');
      if (fr) fr.addEventListener('submit', function (e) {
        e.preventDefault();
        act(function () { return DB.saveClass({ id: l.id, ten: $('#r-ten').value, nienKhoa: $('#r-nk').value }); }, 'Đã đổi tên lớp');
      });
      var del = $('#l-del');
      if (del) del.onclick = async function () {
        if (!armedLop) { armedLop = true; draw(); return; }
        try { await DB.deleteClass(l.id); toast('Đã xoá lớp ' + l.ten, 'ok'); go('#/giao-vien/lop'); }
        catch (err) { toast(err.message, 'err'); }
      };
      $$('.ok-btn').forEach(function (b) {
        b.onclick = function () { b.disabled = true; act(function () { return DB.approveStudent(b.getAttribute('data-id')); }, 'Đã kích hoạt tài khoản'); };
      });
      $$('.lk').forEach(function (b) {
        b.onclick = function () {
          var lock = b.getAttribute('data-lock') === '1';
          act(function () { return DB.setLocked(b.getAttribute('data-id'), lock); }, lock ? 'Đã khoá tài khoản' : 'Đã mở khoá');
        };
      });
      $$('.mv').forEach(function (s) {
        s.onchange = function () { act(function () { return DB.updateStudent(s.getAttribute('data-id'), { lopId: s.value || null }); }, 'Đã chuyển lớp'); };
      });
      $$('.rs').forEach(function (b) {
        b.onclick = async function () {
          var id = b.getAttribute('data-id');
          try {
            var pw = await DB.resetPassword(id);
            var u = hs.find(function (x) { return x.id === id; });
            NEW_ACCOUNTS = { lid: lid, list: [{ name: u.name, username: u.username, pass: pw }] };
            viewClass(lid);
          } catch (err) { toast(err.message, 'err'); }
        };
      });
      $$('.dl').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-id');
          if (armedDel !== id) { armedDel = id; draw(); return; }
          var wasPending = pending.some(function (u) { return u.id === id; });
          act(function () { return DB.deleteStudent(id); }, wasPending ? 'Đã từ chối đăng ký' : 'Đã xoá học sinh');
        };
      });
      var ta = $('#a-names');
      ta.addEventListener('input', function () {
        var n = ta.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).length;
        $('#a-sum').textContent = n ? n + ' học sinh' : '';
      });
      $('#f-add').addEventListener('submit', async function (e) {
        e.preventDefault();
        try {
          // Bỏ số thứ tự đầu dòng và cột thừa khi dán từ Excel ("1  Nguyễn Văn A  ...")
          var names = ta.value.split('\n').map(function (x) {
            var cells = x.split('\t').map(function (c) { return c.trim(); }).filter(Boolean);
            var cell = cells.find(function (c) { return /[^\d\s.,)]/.test(c); }) || '';
            return cell.replace(/^\d+[.)]?\s+/, '');
          });
          var list = await DB.addStudents(isNone ? null : l.id, names);
          NEW_ACCOUNTS = { lid: lid, list: list };
          toast('Đã cấp ' + list.length + ' tài khoản', 'ok');
          viewClass(lid);
        } catch (err) { toast(err.message, 'err'); }
      });
    }
    draw();
  }

  // ---------- Admin: tài khoản giáo viên & phân lớp ----------
  async function viewTeachers() {
    var me = await gvOnly();
    if (!me) return;
    if (!me.admin) { V.innerHTML = teacherHead('gv', '') + '<div class="card muted">Chỉ admin quản lý tài khoản giáo viên.</div>'; return; }
    var ts = await DB.listTeachers(), classes = await DB.listClasses();
    var fresh = NEW_ACCOUNTS && NEW_ACCOUNTS.lid === 'gv' ? NEW_ACCOUNTS.list : null;
    NEW_ACCOUNTS = null;
    var lopName = {};
    classes.forEach(function (l) { lopName[l.id] = l.ten; });
    function boxes(prefix, picked) {
      return classes.length ? classes.map(function (l) {
        return '<label class="check"><input type="checkbox" class="' + prefix + '" value="' + h(l.id) + '"' + (picked.indexOf(l.id) >= 0 ? ' checked' : '') + '> ' + h(l.ten) + '</label>';
      }).join('') : '<span class="muted small">Chưa có lớp – tạo lớp ở tab “Lớp & học sinh”.</span>';
    }
    V.innerHTML =
      teacherHead('gv', ts.length + ' tài khoản') +
      (fresh ? '<div class="card fresh"><div class="card-head"><h2>Tài khoản giáo viên</h2></div>' +
        '<p class="muted-light">Gửi cho thầy cô tên đăng nhập và mật khẩu – mật khẩu chỉ hiện một lần.</p>' +
        '<div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Mật khẩu</th></tr></thead><tbody>' +
        fresh.map(function (a) { return '<tr><td>' + h(a.name) + '</td><td class="mono">' + h(a.username) + '</td><td class="mono">' + h(a.pass) + '</td></tr>'; }).join('') +
        '</tbody></table></div></div>' : '') +
      '<div class="layout"><section class="col-main">' +
        ts.map(function (t) {
          var isAdm = t.role === 'admin', locked = t.status === 'khoa';
          return '<div class="card gv-card' + (locked ? ' row-locked' : '') + '" data-id="' + h(t.id) + '">' +
            '<div class="card-head"><h3>' + h(t.name) + ' <span class="mono muted small">' + h(t.username) + '</span></h3>' +
              '<span>' + (isAdm ? '<span class="chip chip-gold">Admin</span>' : (STATUS[t.status] || '')) + '</span></div>' +
            (isAdm ? '<p class="muted small">Quản lý mọi lớp.</p>'
              : '<span class="lbl">Lớp quản lý</span><div class="lop-pick">' + boxes('gl', t.lopIds) + '</div>' +
                '<div class="actions"><button type="button" class="btn btn-sm btn-primary sv">Lưu phân lớp</button>' +
                '<button type="button" class="btn btn-sm rs">Đặt lại MK</button>' +
                '<button type="button" class="btn btn-sm lk" data-lock="' + (locked ? '0' : '1') + '">' + (locked ? 'Mở khoá' : 'Khoá') + '</button></div>') +
          '</div>';
        }).join('') +
      '</section><aside class="col-side">' +
        '<form class="card" id="f-gv"><h3>Thêm giáo viên</h3>' +
          '<label class="lbl" for="g-name">Họ tên</label><input id="g-name" class="input" maxlength="40" placeholder="VD: Trần Văn Nam">' +
          '<span class="lbl">Phân công lớp</span><div class="lop-pick">' + boxes('ng', []) + '</div>' +
          '<div class="actions"><button type="submit" class="btn btn-primary">Tạo tài khoản</button></div>' +
        '</form>' +
        '<div class="card dark"><h3>Phân quyền</h3><ul class="rules">' +
          '<li><b>Admin</b>: toàn quyền – tạo lớp, tài khoản giáo viên, phân lớp, khoá giáo viên.</li>' +
          '<li><b>Giáo viên</b>: soạn bài, tạo cuộc thi; quản lý học sinh <i>các lớp được phân</i> – duyệt đăng ký, khoá, đặt lại mật khẩu.</li>' +
          '<li>Học sinh tự đăng ký → thông báo tới giáo viên của lớp đó và admin.</li></ul></div>' +
      '</aside></div>';

    $('#f-gv').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var r = await DB.addTeacher($('#g-name').value, $$('.ng:checked').map(function (x) { return x.value; }));
        NEW_ACCOUNTS = { lid: 'gv', list: [r] };
        toast('Đã tạo tài khoản giáo viên', 'ok');
        viewTeachers();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('.gv-card').forEach(function (card) {
      var id = card.getAttribute('data-id');
      var sv = card.querySelector('.sv'), rs = card.querySelector('.rs'), lk = card.querySelector('.lk');
      if (sv) sv.onclick = async function () {
        try {
          await DB.assignClasses(id, Array.prototype.map.call(card.querySelectorAll('.gl:checked'), function (x) { return x.value; }));
          toast('Đã lưu phân lớp', 'ok');
        } catch (err) { toast(err.message, 'err'); }
      };
      if (rs) rs.onclick = async function () {
        try {
          var pw = await DB.resetPassword(id);
          var t = ts.find(function (x) { return x.id === id; });
          NEW_ACCOUNTS = { lid: 'gv', list: [{ name: t.name, username: t.username, pass: pw }] };
          viewTeachers();
        } catch (err) { toast(err.message, 'err'); }
      };
      if (lk) lk.onclick = async function () {
        try { await DB.setLocked(id, lk.getAttribute('data-lock') === '1'); viewTeachers(); }
        catch (err) { toast(err.message, 'err'); }
      };
    });
  }

  // ---------- Thông báo ----------
  var NOTIF_LABEL = { dang_ky: 'Đăng ký mới', cuoc_thi: 'Cuộc thi', kich_hoat: 'Tài khoản' };
  async function viewNotifs() {
    var me = await DB.me();
    if (!me) { requireLogin(); return; }
    var list = await DB.notifications();
    var unread = list.filter(function (n) { return !n.daDoc; }).length;
    V.innerHTML =
      '<div class="page-head"><h1>Thông báo</h1><span class="muted">' + unread + ' chưa đọc</span>' +
        (unread ? '<button type="button" class="btn btn-sm push" id="read-all">Đánh dấu đã đọc hết</button>' : '') + '</div>' +
      '<div class="card flush">' + (list.length ? list.map(function (n) {
        return '<a class="notif' + (n.daDoc ? '' : ' unread') + '" href="' + h(n.lienKet || '#/thong-bao') + '" data-id="' + h(n.id) + '">' +
          '<span class="notif-dot" aria-hidden="true"></span>' +
          '<span class="grow"><b>' + (NOTIF_LABEL[n.loai] || 'Thông báo') + '</b> · ' + h(n.noiDung) + '</span>' +
          '<span class="muted nowrap small">' + fmtTime(n.at) + '</span></a>';
      }).join('') : '<p class="card-pad muted">Chưa có thông báo nào.</p>') + '</div>';
    var ra = $('#read-all');
    if (ra) ra.onclick = async function () { await DB.markRead(null); viewNotifs(); };
    $$('.notif').forEach(function (a) {
      a.addEventListener('click', function () { if (a.classList.contains('unread')) DB.markRead(+a.getAttribute('data-id')).catch(function () {}); });
    });
  }

  // ---------- Trang chủ của giáo viên ----------
  // ======================================================================
  // Banner trang chủ giáo viên: mẫu động có sẵn, ảnh / GIF / video riêng, chữ và hiệu ứng
  // Cài đặt lưu trong trình duyệt (theo tài khoản); ảnh/video tải lên kho ảnh như ảnh bài đăng.
  // ======================================================================
  var TB_THEMES = [
    ['night', 'Đêm sao', 'stars', true], ['aurora', 'Cực quang', 'stars', false], ['dawn', 'Bình minh', 'none', false], ['ocean', 'Đại dương', 'bubbles', false],
    ['sakura', 'Hoa anh đào', 'petals', false], ['winter', 'Mùa đông', 'snow', false], ['festival', 'Lễ hội', 'confetti', false], ['chalk', 'Bảng phấn', 'none', true]
  ];
  var TB_FX = [['none', 'Không'], ['stars', 'Sao lấp lánh'], ['snow', 'Tuyết rơi'], ['petals', 'Cánh hoa'], ['bubbles', 'Bong bóng'], ['confetti', 'Pháo giấy']];
  var TB_ACCENT = { gold: ['Vàng đồng', '#94702F', '#EBD3A0', '#C9A45E'], rose: ['Hồng', '#A8456B', '#FFC9DB', '#E07A9F'], mint: ['Ngọc', '#2E8C7A', '#BDF3E3', '#5CC6AE'],
    sky: ['Xanh trời', '#3A64B8', '#CBDDFF', '#7DA6F0'], violet: ['Tím', '#6B46B0', '#E4D6FF', '#A784E8'], white: ['Bạc', '#8E97A8', '#FFFFFF', '#D5DBE6'] };
  var TB_SPEED = [[1.7, 'Chậm'], [1, 'Vừa'], [0.6, 'Nhanh']];
  var TB_CHALK = ['Δ = b² − 4ac', 'x₁ + x₂ = −b/a', 'a² + b² = c²', 'S = πR²', 'y = ax²', '√(a²) = |a|', 'sin²α + cos²α = 1'];
  function tbDefault() { return { v: 1, theme: 'night', fx: 'stars', speed: 1, formulas: true, accent: 'gold', media: null, dim: 45, pos: 'center', zoom: true, greet: '', quote: '', ring: true }; }
  function tbKey(me) { return 'on10.banner.v1.' + (me && me.id || 'x'); }
  function tbClean(o) {
    var d = tbDefault(); o = o && typeof o === 'object' ? o : {};
    var themes = TB_THEMES.map(function (t) { return t[0]; }), fx = TB_FX.map(function (f) { return f[0]; });
    if (themes.indexOf(o.theme) >= 0) d.theme = o.theme;
    if (fx.indexOf(o.fx) >= 0) d.fx = o.fx;
    if (TB_SPEED.some(function (s) { return s[0] === o.speed; })) d.speed = o.speed;
    if (TB_ACCENT[o.accent]) d.accent = o.accent;
    if (['top', 'center', 'bottom'].indexOf(o.pos) >= 0) d.pos = o.pos;
    ['formulas', 'zoom', 'ring'].forEach(function (k) { if (typeof o[k] === 'boolean') d[k] = o[k]; });
    if (typeof o.dim === 'number') d.dim = Math.max(0, Math.min(85, Math.round(o.dim)));
    if (o.media && typeof o.media.path === 'string' && o.media.path) d.media = { path: o.media.path.slice(0, 300), kind: o.media.kind === 'video' ? 'video' : 'anh' };
    d.greet = String(o.greet || '').slice(0, 40); d.quote = String(o.quote || '').slice(0, 120);
    return d;
  }
  function tbLoad(me) { try { return tbClean(JSON.parse(localStorage.getItem(tbKey(me)))); } catch (e) { return tbDefault(); } }
  function tbStore(me, cfg) { localStorage.setItem(tbKey(me), JSON.stringify(cfg)); }

  // số ngẫu nhiên có hạt giống: hạt giữ nguyên thì vị trí hạt hiệu ứng giữ nguyên
  function tbRnd(seed) { var s = seed % 2147483647 || 7; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function tbFx(kind, n) {
    if (!kind || kind === 'none') return '';
    var r = tbRnd(kind.length * 131 + n), out = '';
    var CONF = ['#F2C94C', '#EB5757', '#56CCF2', '#6FCF97', '#BB6BD9', '#F2994A', '#FFFFFF'];
    for (var i = 0; i < n; i++) {
      var x = (r() * 100).toFixed(1), st;
      if (kind === 'stars') st = 'left:' + x + '%;top:' + (r() * 100).toFixed(1) + '%;--s:' + (1 + r() * 2.2).toFixed(1) + 'px;--dur:' + (2 + r() * 3).toFixed(1) + 's;--del:-' + (r() * 5).toFixed(1) + 's';
      else if (kind === 'snow') st = 'left:' + x + '%;--s:' + (2 + r() * 5).toFixed(1) + 'px;--dur:' + (8 + r() * 10).toFixed(1) + 's;--del:-' + (r() * 18).toFixed(1) + 's;--sw:' + (10 + r() * 40).toFixed(0) + 'px;opacity:' + (0.5 + r() * 0.5).toFixed(2);
      else if (kind === 'petals') st = 'left:' + x + '%;--s:' + (8 + r() * 8).toFixed(1) + 'px;--dur:' + (9 + r() * 8).toFixed(1) + 's;--del:-' + (r() * 17).toFixed(1) + 's;--sw:' + (40 + r() * 90).toFixed(0) + 'px;--rot:' + (r() * 360).toFixed(0) + 'deg';
      else if (kind === 'bubbles') st = 'left:' + x + '%;--s:' + (6 + r() * 18).toFixed(1) + 'px;--dur:' + (7 + r() * 8).toFixed(1) + 's;--del:-' + (r() * 15).toFixed(1) + 's;--sw:' + (8 + r() * 24).toFixed(0) + 'px';
      else st = 'left:' + x + '%;--w:' + (5 + r() * 5).toFixed(1) + 'px;--h:' + (9 + r() * 8).toFixed(1) + 'px;--dur:' + (5 + r() * 5).toFixed(1) + 's;--del:-' + (r() * 10).toFixed(1) + 's;--sw:' + (20 + r() * 60).toFixed(0) + 'px;--rot:' + (r() * 360).toFixed(0) + 'deg;background:' + CONF[i % CONF.length];
      out += '<i style="' + st + '"></i>';
    }
    return '<div class="tb-fx fx-' + kind + '" aria-hidden="true">' + out + '</div>';
  }
  var TB_WAVE = '<svg viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 60 C 240 10 480 110 720 60 C 960 10 1200 110 1440 60 L1440 120 L0 120 Z"/></svg>';
  var TB_HILLS = '<svg viewBox="0 0 1440 200" preserveAspectRatio="none"><path d="M0 200 L0 120 L160 40 L300 130 L460 20 L640 140 L780 70 L940 150 L1120 30 L1280 120 L1440 60 L1440 200 Z"/></svg>';
  function tbLayers(t, mini) {
    switch (t) {
      case 'night': return '<i class="th-blob b1"></i><i class="th-blob b2"></i><i class="th-blob b3"></i><div class="th-grid"></div>';
      case 'aurora': return '<i class="au a1"></i><i class="au a2"></i><i class="au a3"></i>';
      case 'dawn': return '<i class="dw-sun"></i><i class="dw-cloud c1"></i><i class="dw-cloud c2"></i><i class="dw-cloud c3"></i>';
      case 'ocean': return '<i class="oc-ray r1"></i><i class="oc-ray r2"></i><i class="oc-ray r3"></i><div class="oc-wave w1">' + TB_WAVE + TB_WAVE + '</div><div class="oc-wave w2">' + TB_WAVE + TB_WAVE + '</div>';
      case 'sakura': return '<i class="sk-glow g1"></i><i class="sk-glow g2"></i>';
      case 'winter': return '<i class="wt-moon"></i><div class="wt-hills h1">' + TB_HILLS + '</div><div class="wt-hills h2">' + TB_HILLS + '</div>';
      case 'festival': return [[18, 30, '#F2C94C', 0], [72, 22, '#EB5757', 1.1], [45, 55, '#56CCF2', 2.2], [86, 60, '#BB6BD9', 0.6], [30, 70, '#6FCF97', 1.7]].map(function (f) {
        return '<i class="fw" style="left:' + f[0] + '%;top:' + f[1] + '%;--c:' + f[2] + ';--del:-' + f[3] + 's"></i>';
      }).join('') + '<i class="fs-glow"></i>';
      case 'chalk': return '<i class="ck-tex"></i><i class="ck-smudge"></i><i class="ck-ledge"></i>';
    }
    return '';
  }
  function tbSky(cfg, mini) {
    var html = '<div class="th-sky tb-' + cfg.theme + '" style="--spd:' + cfg.speed + '" aria-hidden="true">' + tbLayers(cfg.theme, mini);
    if (cfg.media && !mini) {
      var pos = { top: 'center top', center: 'center', bottom: 'center bottom' }[cfg.pos];
      html += '<div class="tb-media' + (cfg.zoom ? ' zoom' : '') + '" style="--pos:' + pos + '">' + (cfg.media.kind === 'video'
        ? '<video data-media="' + h(cfg.media.path) + '" muted loop playsinline ' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : 'autoplay ') + 'preload="auto"></video>'
        : '<img alt="" data-media="' + h(cfg.media.path) + '">') + '</div><div class="tb-shade" style="--dim:' + (cfg.dim / 100) + '"></div>';
    }
    if (cfg.formulas) html += TB_CHALK.slice(0, mini ? 3 : 7).map(function (c, i) {
      return '<span class="th-chalk" style="left:' + [6, 24, 41, 63, 78, 52, 90][i] + '%;top:' + [18, 72, 12, 80, 20, 48, 62][i] + '%;animation-delay:' + (-i * 2.1) + 's">' + c + '</span>';
    }).join('');
    html += tbFx(cfg.fx, mini ? 12 : { stars: 40, snow: 70, petals: 30, bubbles: 26, confetti: 46 }[cfg.fx] || 0);
    return html + '<div class="tb-scrim"></div></div>';
  }
  function tbVars(cfg) { if (cfg.accent === 'gold') return ''; var a = TB_ACCENT[cfg.accent]; return '--g3:' + a[1] + ';--g1:' + a[2] + ';--g2:' + a[3]; }
  function tbGreet(cfg, chao) { return cfg.greet.trim() || chao + ','; }

  // Vẽ lại banner theo cài đặt (dùng cho xem trước khi đang chỉnh)
  function tbApply(cfg, chao) {
    var hero = $('#th-hero');
    if (!hero) return;
    hero.setAttribute('style', tbVars(cfg));
    $('#th-sky-wrap').innerHTML = tbSky(cfg, false);
    $('#th-greet').textContent = tbGreet(cfg, chao);
    var q = $('#th-quote'); q.textContent = cfg.quote; q.hidden = !cfg.quote.trim();
    $('#th-ring').hidden = !cfg.ring;
    hero.classList.toggle('has-media', !!cfg.media);
    hydrateMedia(hero);
  }

  function tbPanel(me, saved, chao) {
    if (document.getElementById('tb-panel')) return;
    var draft = JSON.parse(JSON.stringify(saved)), uploaded = [], busy = false;
    var wrap = document.createElement('div');
    wrap.innerHTML = '<div class="tb-veil" id="tb-veil"></div>' +
      '<aside class="tb-panel" id="tb-panel" role="dialog" aria-modal="true" aria-labelledby="tb-h">' +
        '<div class="tb-head"><div><div class="tb-kick">Trang chủ của bạn</div><h2 id="tb-h">Tuỳ chỉnh banner</h2></div><button type="button" class="tb-x" id="tb-x" aria-label="Đóng">×</button></div>' +
        '<div class="tb-tabs" role="tablist">' + [['mau', 'Mẫu động'], ['anh', 'Ảnh / GIF / video'], ['chu', 'Chữ & hiệu ứng']].map(function (t, i) {
          return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (i ? 'false' : 'true') + '">' + t[1] + '</button>';
        }).join('') + '<i class="tb-tab-ink"></i></div>' +
        '<div class="tb-body">' +
          '<section data-pane="mau"><p class="tb-help">Chọn một mẫu có chuyển động sẵn. Mọi thay đổi hiện ngay trên banner phía sau.</p><div class="tb-grid">' +
            TB_THEMES.map(function (t) {
              return '<button type="button" class="tb-tile" data-theme="' + t[0] + '"><span class="tb-mini">' + tbSky(tbClean({ theme: t[0], fx: t[2], formulas: t[3] }), true) + '<span class="tb-check" aria-hidden="true">✓</span></span><b>' + t[1] + '</b></button>';
            }).join('') + '</div></section>' +
          '<section data-pane="anh" hidden>' +
            '<div class="tb-drop" id="tb-drop"><span class="tb-drop-ico" aria-hidden="true">⬆</span><b>Kéo thả hoặc chọn ảnh, GIF động, video</b><span>JPG, PNG · GIF tối đa 8 MB (giữ chuyển động) · MP4, WebM tối đa 50 MB</span>' +
              '<button type="button" class="tb-btn gold" id="tb-up">Chọn tệp</button></div>' +
            '<div id="tb-st" class="tb-st" role="status" aria-live="polite"></div>' +
            '<div id="tb-media-opts"></div>' +
          '</section>' +
          '<section data-pane="chu" hidden>' +
            '<label class="tb-lbl" for="tb-greet">Lời chào</label><input class="tb-in" id="tb-greet" maxlength="40" placeholder="Tự động theo giờ: ' + h(chao) + ',">' +
            '<label class="tb-lbl" for="tb-quote">Câu khẩu hiệu <span>(hiện dưới lời chào)</span></label><input class="tb-in" id="tb-quote" maxlength="120" placeholder="VD: Mỗi ngày một ít – đến ngày thi không còn dạng nào lạ.">' +
            '<div class="tb-lbl">Màu nhấn</div><div class="tb-sw">' + Object.keys(TB_ACCENT).map(function (k) {
              var a = TB_ACCENT[k];
              return '<button type="button" data-accent="' + k + '" title="' + a[0] + '" aria-label="' + a[0] + '" style="background:linear-gradient(135deg,' + a[2] + ',' + a[1] + ')"></button>';
            }).join('') + '</div>' +
            '<div class="tb-lbl">Hiệu ứng chuyển động</div><div class="tb-seg" id="tb-fx">' + TB_FX.map(function (f) { return '<button type="button" data-fx="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
            '<div class="tb-lbl">Tốc độ</div><div class="tb-seg" id="tb-spd">' + TB_SPEED.map(function (s) { return '<button type="button" data-spd="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
            '<label class="tb-tog"><input type="checkbox" id="tb-formulas"><span></span>Công thức toán trôi trên nền</label>' +
            '<label class="tb-tog"><input type="checkbox" id="tb-ring"><span></span>Vòng tỉ lệ đúng chung</label>' +
          '</section>' +
        '</div>' +
        '<div class="tb-foot"><button type="button" class="tb-btn ghost" id="tb-reset">Khôi phục mặc định</button><span class="tb-sp"></span><button type="button" class="tb-btn" id="tb-cancel">Huỷ</button><button type="button" class="tb-btn gold" id="tb-save">Lưu banner</button></div>' +
        '<p class="tb-note">' + (DB.mode === 'supabase' ? 'Ảnh/video tải lên kho ảnh của trường; cài đặt banner lưu trên trình duyệt này.' : 'Bản chạy thử: banner và ảnh lưu trong trình duyệt này.') + '</p>' +
      '</aside>';
    document.body.appendChild(wrap);
    var panel = document.getElementById('tb-panel'), opener = document.activeElement;
    document.body.classList.add('tb-open');
    requestAnimationFrame(function () { wrap.classList.add('show'); });
    if (innerWidth < 760) window.scrollTo({ top: 0, behavior: 'smooth' });

    function q(sel) { return panel.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(panel.querySelectorAll(sel)); }
    function apply() { tbApply(draft, chao); sync(); }
    function sync() {
      qa('.tb-tile').forEach(function (b) { var on = !draft.media && b.getAttribute('data-theme') === draft.theme; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      qa('[data-accent]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-accent') === draft.accent); });
      qa('[data-fx]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-fx') === draft.fx); });
      qa('[data-spd]').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-spd') === draft.speed); });
      q('#tb-formulas').checked = draft.formulas; q('#tb-ring').checked = draft.ring;
      if (document.activeElement !== q('#tb-greet')) q('#tb-greet').value = draft.greet;
      if (document.activeElement !== q('#tb-quote')) q('#tb-quote').value = draft.quote;
      var mo = q('#tb-media-opts');
      mo.innerHTML = draft.media
        ? '<div class="tb-cur"><span class="tb-cur-ico" aria-hidden="true">' + (draft.media.kind === 'video' ? '▶' : '🖼') + '</span><span><b>Đang dùng ' + (draft.media.kind === 'video' ? 'video' : 'ảnh') + ' của bạn</b><em>Hiệu ứng và màu nhấn vẫn chỉnh được ở tab “Chữ & hiệu ứng”.</em></span><button type="button" class="tb-btn ghost sm" id="tb-rm">Bỏ, dùng mẫu động</button></div>' +
          '<label class="tb-lbl" for="tb-dim">Độ tối lớp phủ <output id="tb-dim-o">' + draft.dim + '%</output></label><input type="range" class="tb-range" id="tb-dim" min="0" max="85" step="5" value="' + draft.dim + '">' +
          '<div class="tb-lbl">Căn ảnh</div><div class="tb-seg" id="tb-pos">' + [['top', 'Phía trên'], ['center', 'Giữa'], ['bottom', 'Phía dưới']].map(function (p) {
            return '<button type="button" data-pos="' + p[0] + '" class="' + (draft.pos === p[0] ? 'on' : '') + '">' + p[1] + '</button>'; }).join('') + '</div>' +
          '<label class="tb-tog"><input type="checkbox" id="tb-zoom"' + (draft.zoom ? ' checked' : '') + '><span></span>Phóng chậm (hiệu ứng điện ảnh)</label>'
        : '<p class="tb-help">Chưa có ảnh riêng – banner đang dùng mẫu “' + TB_THEMES.filter(function (t) { return t[0] === draft.theme; })[0][1] + '”. Mẫu vẫn hiện bên dưới ảnh khi ảnh đang tải.</p>';
      if (draft.media) {
        q('#tb-rm').onclick = function () { draft.media = null; apply(); };
        q('#tb-dim').oninput = function (e) { draft.dim = +e.target.value; q('#tb-dim-o').textContent = draft.dim + '%'; var sh = $('#th-hero .tb-shade'); if (sh) sh.style.setProperty('--dim', draft.dim / 100); };
        qa('[data-pos]').forEach(function (b) { b.onclick = function () { draft.pos = b.getAttribute('data-pos'); apply(); }; });
        q('#tb-zoom').onchange = function (e) { draft.zoom = e.target.checked; apply(); };
        setTimeout(function () { var miss = $('#th-hero .tb-media .media-miss'); if (miss) q('#tb-st').innerHTML = '<p class="tb-warn">Không mở được ảnh/video đã lưu (có thể đã bị xoá hoặc lưu trên máy khác). Hãy chọn lại tệp.</p>'; }, 1500);
      }
    }
    function tab(name) {
      qa('[role=tab]').forEach(function (b, i) {
        var on = b.getAttribute('data-tab') === name;
        b.setAttribute('aria-selected', String(on));
        if (on) { var ink = q('.tb-tab-ink'); ink.style.left = b.offsetLeft + 'px'; ink.style.width = b.offsetWidth + 'px'; }
      });
      qa('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== name; });
    }
    qa('[role=tab]').forEach(function (b) { b.onclick = function () { tab(b.getAttribute('data-tab')); }; });
    qa('.tb-tile').forEach(function (b) {
      b.onclick = function () {
        var t = TB_THEMES.filter(function (x) { return x[0] === b.getAttribute('data-theme'); })[0];
        draft.theme = t[0]; draft.fx = t[2]; draft.formulas = t[3]; draft.media = null; apply();
      };
    });
    qa('[data-accent]').forEach(function (b) { b.onclick = function () { draft.accent = b.getAttribute('data-accent'); apply(); }; });
    qa('[data-fx]').forEach(function (b) { b.onclick = function () { draft.fx = b.getAttribute('data-fx'); apply(); }; });
    qa('[data-spd]').forEach(function (b) { b.onclick = function () { draft.speed = +b.getAttribute('data-spd'); apply(); }; });
    q('#tb-formulas').onchange = function (e) { draft.formulas = e.target.checked; apply(); };
    q('#tb-ring').onchange = function (e) { draft.ring = e.target.checked; apply(); };
    q('#tb-greet').oninput = function (e) { draft.greet = e.target.value.slice(0, 40); $('#th-greet').textContent = tbGreet(draft, chao); };
    q('#tb-quote').oninput = function (e) { draft.quote = e.target.value.slice(0, 120); var qq = $('#th-quote'); qq.textContent = draft.quote; qq.hidden = !draft.quote.trim(); };

    async function upload(file) {
      if (!file || busy) return;
      var st = q('#tb-st'), isVid = /^video\//.test(file.type);
      if (!isVid && !/^image\//.test(file.type)) { st.innerHTML = '<p class="tb-warn">Chỉ nhận ảnh (JPG, PNG, GIF, WebP) hoặc video (MP4, WebM, MOV).</p>'; return; }
      busy = true; q('#tb-up').disabled = true;
      st.innerHTML = '<p class="tb-prog"><i></i>Đang xử lý ' + h(file.name) + '…</p>';
      try {
        var x = isVid ? await prepVideo(file) : await prepImage(file, 2400);
        var flat = !isVid && file.type === 'image/gif' && x.ext !== 'gif';
        st.innerHTML = '<p class="tb-prog"><i></i>Đang tải lên…</p>';
        var path = await DB.uploadMedia(x.blob, x.ext);
        uploaded.push(path);
        draft.media = { path: path, kind: isVid ? 'video' : 'anh' };
        st.innerHTML = '<p class="tb-ok">✓ Đã tải lên. Bấm “Lưu banner” để giữ.' + (flat ? ' GIF lớn hơn 8 MB nên đã chuyển thành ảnh tĩnh.' : '') + '</p>';
        apply();
      } catch (e) { st.innerHTML = '<p class="tb-warn">' + h(e.message) + '</p>'; }
      finally { busy = false; q('#tb-up').disabled = false; }
    }
    q('#tb-up').onclick = async function () { var fs = await pickFiles('image/*,video/mp4,video/webm,video/quicktime', false); upload(fs[0]); };
    var drop = q('#tb-drop');
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { upload(e.dataTransfer.files[0]); });

    function close() {
      document.removeEventListener('keydown', onKey);
      wrap.classList.remove('show'); document.body.classList.remove('tb-open');
      setTimeout(function () { wrap.remove(); }, 320);
      if (opener && opener.focus) opener.focus();
    }
    function drop_(paths) { paths = paths.filter(Boolean); if (paths.length && DB.removeMedia) DB.removeMedia(paths).catch(function () {}); }
    function cancel() {
      if (busy) return;
      drop_(uploaded.filter(function (p) { return !saved.media || p !== saved.media.path; }));
      tbApply(saved, chao); close();
    }
    function onKey(e) { if (e.key === 'Escape') cancel(); }
    document.addEventListener('keydown', onKey);
    q('#tb-x').onclick = cancel; q('#tb-cancel').onclick = cancel; document.getElementById('tb-veil').onclick = cancel;
    q('#tb-reset').onclick = function () { var keepMedia = null; draft = tbDefault(); draft.media = keepMedia; apply(); };
    q('#tb-save').onclick = function () {
      if (busy) return;
      try { tbStore(me, tbClean(draft)); }
      catch (e) { q('#tb-st').innerHTML = '<p class="tb-warn">Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn.</p>'; tab('anh'); return; }
      var keep = draft.media && draft.media.path;
      drop_(uploaded.filter(function (p) { return p !== keep; }).concat(saved.media && saved.media.path !== keep ? [saved.media.path] : []));
      Object.keys(draft).forEach(function (k) { saved[k] = draft[k]; });
      toast('Đã lưu banner', 'ok');
      close();
    };
    sync(); tab('mau');
    setTimeout(function () { var f = q('[role=tab]'); if (f) f.focus({ preventScroll: true }); }, 50);
  }

  // Trang chủ giáo viên ghép danh sách lớp, số học sinh chờ duyệt, thống kê và banner theo tài khoản.
  async function viewTeacherHome(me) {
    var classes = (await DB.listClasses()).filter(function (l) { return l.quanLy; }), s = await DB.classStats(), cts = await DB.listContests(), none = await DB.unassignedCount();
    var cho = classes.reduce(function (n, l) { return n + l.soCho; }, 0);
    // tỉ lệ đúng từng lớp (lỗi ở một lớp thì bỏ qua lớp đó)
    var per = await Promise.all(classes.map(function (l) { return DB.classStats(l.id).catch(function () { return null; }); }));
    V.classList.add('bleed');
    var cfg = tbLoad(me);
    var KEM = s.nguong.kem, lvAll = stLv(s.rate, KEM);
    var now = new Date(), hr = now.getHours();
    var chao = hr < 11 ? 'Chào buổi sáng' : hr < 13 ? 'Chào buổi trưa' : hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    var THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var ngay = THU[now.getDay()] + ', ' + pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear();
    var focus = s.dangs.filter(function (d) { var l = stLv(d.rate, KEM); return l === 'weak' || l === 'mid'; })
      .sort(function (a, b) { return a.rate - b.rate || b.nop - a.nop; }).slice(0, 5);
    var hsSegs = stSegs(s.students, KEM);
    var dangMo = cts.filter(function (c) { return ctState(c) === 'dang'; }).length;
    var CHALK = ['Δ = b² − 4ac', 'x₁ + x₂ = −b/a', 'a² + b² = c²', 'S = πR²', 'y = ax²', '√(a²) = |a|', 'sin²α + cos²α = 1'];
    var ICO = {
      lop: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',
      hs: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.4.2 4 1.8 4.6 4.5"/>',
      nop: '<path d="M4 12.5l5 5L20 6.5"/>',
      thi: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2.5M9.5 2.5h5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>', doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
      chart: '<path d="M4 20V4M4 20h16"/><path d="M7 15l4-5 3 3 5-6"/>', lab: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>'
    };
    function ico(k) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[k] + '</svg>'; }
    function kpi(k, label, value, note, extra, i) {
      return '<div class="th-kpi" data-rv style="--d:' + i + '"><span class="th-kpi-ico">' + ico(k) + '</span><span class="th-kpi-l">' + label + '</span>' +
        '<b class="th-kpi-v" data-count="' + value + '">' + value + '</b><span class="th-kpi-n">' + (note || '&nbsp;') + '</span>' + (extra || '') + '</div>';
    }
    var GRAD = ['#C9A45E,#8C6D3D', '#4E7BD6,#2B4C99', '#3F8C62,#24603F', '#C4564B,#8E3229', '#8A63C9,#5B3C94', '#D7A13E,#A5741C'];

    V.innerHTML = '<div class="th">' +
      // ---- đầu trang ----
      '<section class="th-hero' + (cfg.media ? ' has-media' : '') + '" id="th-hero" style="' + tbVars(cfg) + '">' +
        '<div id="th-sky-wrap">' + tbSky(cfg, false) + '</div>' +
        '<button type="button" class="th-custom" id="th-custom"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.6 1.2-2 2.5-2H18a3 3 0 0 0 3-3c0-6-4.5-11-9-11z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/></svg>Tuỳ chỉnh banner</button>' +
        '<div class="th-in th-hero-in">' +
          '<div class="th-hello">' +
            '<div class="th-org"><span class="th-dot"></span>' + h(me.orgTen || 'Giáo viên') + '<span class="th-sep">·</span>' + ngay + '</div>' +
            '<h1><span id="th-greet">' + h(tbGreet(cfg, chao)) + '</span><br><span class="th-name">' + h(me.name) + '</span><span class="th-wave" aria-hidden="true">👋</span></h1>' +
            '<p>' + classes.length + ' lớp · ' + s.soHs + ' học sinh · ' + s.soBai + ' bài trong ngân hàng' + (dangMo ? ' · <b>' + dangMo + ' cuộc thi đang diễn ra</b>' : '') + '</p>' +
            '<p class="th-quote" id="th-quote"' + (cfg.quote.trim() ? '' : ' hidden') + '>' + h(cfg.quote) + '</p>' +
            '<div class="th-acts">' +
              '<a class="th-btn gold" href="#/cuoc-thi/moi">' + ico('plus') + 'Tạo cuộc thi</a>' +
              '<a class="th-btn" href="#/soan/moi">' + ico('doc') + 'Bài mới</a>' +
              '<a class="th-btn" href="#/giao-vien/thong-ke">' + ico('chart') + 'Thống kê</a>' +
              '<a class="th-btn" href="#/giao-vien/nghien-cuu">' + ico('lab') + 'Thực nghiệm</a>' +
            '</div>' +
          '</div>' +
          '<div class="th-ring" id="th-ring"' + (cfg.ring ? '' : ' hidden') + '>' +
            '<div class="th-ring-spin" aria-hidden="true"></div>' +
            stDonut(s.rate === null ? [] : [{ ten: 'Đúng', mau: ST_LV[lvAll].mau, v: s.rate }, { ten: 'Chưa đúng', mau: 'transparent', v: 100 - s.rate }],
              '<b class="th-ring-v">' + (s.rate === null ? '—' : '<i class="th-ring-n" data-count="' + s.rate + '">' + s.rate + '</i>%') + '</b><span>tỉ lệ đúng chung</span><em class="lv-' + lvAll + '">' + (s.rate === null ? 'chưa có lượt nộp' : ST_LV[lvAll].ten) + '</em>',
              'Tỉ lệ đúng chung') +
          '</div>' +
        '</div>' +
      '</section>' +

      '<div class="th-in th-body">' +
        // ---- số liệu nhanh ----
        '<div class="th-kpis">' +
          kpi('lop', 'Lớp', classes.length, none ? none + ' HS chưa xếp lớp' : 'đang quản lý', '', 0) +
          kpi('hs', 'Học sinh', s.soHs, hsSegs[0].v ? hsSegs[0].v + ' em cần kèm thêm' : 'trong các lớp', '', 1) +
          kpi('nop', 'Lượt nộp luyện tập', s.nop, s.rate === null ? 'chưa có lượt nộp' : s.rate + '% đúng',
            s.rate === null ? '' : '<span class="th-kpi-bar"><i class="lv-' + lvAll + '" style="--w:' + s.rate + '%"></i></span>', 2) +
          kpi('thi', 'Cuộc thi', cts.length, dangMo ? dangMo + ' đang diễn ra' : 'đã tạo', '', 3) +
        '</div>' +

        (cho ? '<a class="th-alert" href="#/giao-vien/lop" data-rv><span class="th-alert-ico">' + cho + '</span><span><b>' + cho + ' học sinh tự đăng ký đang chờ bạn duyệt</b><em>Bấm để mở danh sách lớp và kích hoạt tài khoản</em></span><span class="th-go" aria-hidden="true">→</span></a>' : '') +

        '<div class="th-grid2">' +
          '<div class="th-col">' +
            // ---- các lớp ----
            '<section class="th-card" data-rv><div class="th-card-h"><h2>Các lớp</h2><a class="th-link" href="#/giao-vien/lop">Quản lý lớp <span aria-hidden="true">→</span></a></div>' +
              (classes.length ? '<div class="th-classes">' + classes.map(function (l, i) {
                var st = per[i], r = st ? st.rate : null, lv = stLv(r, KEM);
                return '<div class="th-class" style="--d:' + i + '">' +
                  '<a class="th-class-main" href="#/giao-vien/lop/' + h(l.id) + '"><span class="th-class-ava" style="background:linear-gradient(140deg,' + GRAD[i % GRAD.length] + ')">' + h(l.ten) + '</span>' +
                  '<span class="th-class-m"><b>Lớp ' + h(l.ten) + '</b><span>' + h(l.nienKhoa || '') + (l.soCho ? ' · <em>' + l.soCho + ' chờ duyệt</em>' : '') + '</span></span></a>' +
                  '<span class="th-class-n"><b class="mono" data-count="' + l.soHs + '">' + l.soHs + '</b><span>học sinh</span></span>' +
                  '<span class="th-class-r"><span class="th-mini-bar"><i class="lv-' + lv + '" style="--w:' + (r || 0) + '%"></i></span><b class="mono">' + (r === null ? '—' : r + '%') + '</b></span>' +
                  '<a class="th-class-st to-st" href="#/giao-vien/thong-ke" data-lop="' + h(l.id) + '">Thống kê <span aria-hidden="true">→</span></a>' +
                '</div>';
              }).join('') + '</div>' : '<p class="th-empty">Chưa có lớp. <a href="#/giao-vien/lop">Tạo lớp đầu tiên →</a></p>') +
            '</section>' +
            // ---- dạng cần chú ý ----
            '<section class="th-card" data-rv><div class="th-card-h"><h2>Dạng bài cần chú ý</h2><a class="th-link" href="#/giao-vien/thong-ke">Thống kê chi tiết <span aria-hidden="true">→</span></a></div>' +
              (focus.length ? '<ol class="th-focus">' + focus.map(function (d, i) {
                var l = stLv(d.rate, KEM);
                return '<li style="--d:' + i + '"><a href="#/bai" class="to-dang lv-' + l + '" data-dang="' + h(d.dang) + '"><span class="th-focus-no mono">' + (i + 1) + '</span>' +
                  '<span class="th-focus-m"><span class="th-focus-t">' + h(d.dang) + '<em>' + ST_LV[l].goi + '</em></span><span class="th-mini-bar big"><i class="lv-' + l + '" style="--w:' + d.rate + '%"></i><u style="left:' + KEM + '%"></u><u style="left:75%"></u></span>' +
                  '<span class="th-focus-s">' + d.soHs + ' học sinh · ' + d.nop + ' lượt nộp</span></span><b class="th-focus-p mono">' + d.rate + '%</b></a></li>';
              }).join('') + '</ol>'
                : '<p class="th-empty">' + (s.nop ? '🎉 Mọi dạng đã làm đều đạt từ 75% đúng – lớp đang làm rất tốt.' : 'Chưa có lượt nộp nào. Khi học sinh bắt đầu luyện, dạng yếu sẽ hiện ở đây.') + '</p>') +
            '</section>' +
          '</div>' +
          '<aside class="th-col">' +
            // ---- học sinh theo mức ----
            '<section class="th-card th-pie" data-rv><div class="th-card-h"><h2>Học sinh theo mức</h2></div>' +
              stDonut(hsSegs, '<b class="stx-big">' + hsSegs[0].v + '</b><span>em cần<br>kèm thêm</span>', 'Phân bố học sinh theo mức') + stLegend(hsSegs) +
            '</section>' +
            // ---- cuộc thi ----
            '<section class="th-card th-cts" data-rv><div class="th-card-h"><h2>Cuộc thi gần đây</h2><a class="th-link" href="#/cuoc-thi">Tất cả <span aria-hidden="true">→</span></a></div>' +
              (cts.length ? contestCards(cts.slice(0, 3), true) : '<p class="th-empty">Chưa có cuộc thi. <a href="#/cuoc-thi/moi">Tạo cuộc thi đầu tiên →</a></p>') +
            '</section>' +
          '</aside>' +
        '</div>' +
      '</div>' +
    '</div>';

    $$('.to-st').forEach(function (a) { a.addEventListener('click', function () { STATS_LOP = a.getAttribute('data-lop'); }); });
    $$('.th .to-dang').forEach(function (a) { a.addEventListener('click', function () { F.dang = a.getAttribute('data-dang'); }); });
    $('#th-custom').onclick = function () { tbPanel(me, cfg, chao); };
    countUp();
    thMotion();
  }

  // Hiệu ứng trang chủ giáo viên: hiện dần khi cuộn, thẻ nghiêng nhẹ theo chuột, nút có vệt sáng theo con trỏ
  function thMotion() {
    var root = $('.th');
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ('IntersectionObserver' in window) {
      root.classList.add('anim');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -5% 0px' });
      $$('.th [data-rv]').forEach(function (el) { io.observe(el); });
    }
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    $$('.th-kpi, .th-btn').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        if (el.classList.contains('th-kpi')) { el.style.setProperty('--tx', ((y - 0.5) * -8).toFixed(2) + 'deg'); el.style.setProperty('--ty', ((x - 0.5) * 10).toFixed(2) + 'deg'); }
      });
      el.addEventListener('mouseleave', function () { ['--tx', '--ty'].forEach(function (k) { el.style.removeProperty(k); }); });
    });
  }

  // ---------- Phân tích kết quả một cuộc thi ----------
  var PT = { cid: null, lop: '', lan: 'dau' };
  var XEPLOAI = {
    gioi: { ten: 'Giỏi', nguong: '≥ 8', cls: 'xl-gioi' }, kha: { ten: 'Khá', nguong: '6,5 – 7,9', cls: 'xl-kha' },
    tb: { ten: 'Trung bình', nguong: '5 – 6,4', cls: 'xl-tb' }, yeu: { ten: 'Yếu', nguong: '3,5 – 4,9', cls: 'xl-yeu' },
    kem: { ten: 'Kém', nguong: '< 3,5', cls: 'xl-kem' }
  };
  var MUC_KHO = { de: '<span class="chip lv-good">Dễ</span>', vua: '<span class="chip lv-mid">Vừa</span>', kho: '<span class="chip lv-weak">Khó</span>' };
  var MUC_D = { tot: '<span class="chip lv-good">Tốt</span>', kha: '<span class="chip lv-good">Khá</span>', tam: '<span class="chip lv-mid">Tạm</span>', kem: '<span class="chip lv-weak">Kém</span>',
    cuc: '<span class="chip lv-none" title="Câu gần như ai cũng đúng (hoặc cùng sai) thì không phân biệt được – điều này bình thường">Không xét</span>' };
  var MUC_DANG = { day_lai: '<span class="chip lv-weak">Cần dạy lại</span>', on_them: '<span class="chip lv-mid">Cần ôn thêm</span>', vung: '<span class="chip lv-good">Đã vững</span>' };
  function so(x, d) { return x === null || x === undefined ? '—' : String(d === undefined ? x : x.toFixed(d)).replace('.', ','); }
  function dsTen(list, max) {
    max = max || 6;
    return list.slice(0, max).map(h).join(', ') + (list.length > max ? ' và ' + (list.length - max) + ' bạn khác' : '');
  }
  function bar(pct, cls) {
    return '<span class="pt-bar" title="' + pct + '%"><span class="' + (cls || '') + '" style="width:' + Math.max(0, Math.min(100, pct)) + '%"></span></span>';
  }
  function rateCls(r) { return r >= 75 ? 'b-good' : r >= 50 ? 'b-mid' : 'b-weak'; }

  // Những câu "kết luận" viết sẵn cho giáo viên đọc nhanh
  function ptKetLuan(a) {
    var out = [];
    var dayLai = a.dangs.filter(function (d) { return d.muc === 'day_lai'; });
    var onThem = a.dangs.filter(function (d) { return d.muc === 'on_them'; });
    var vung = a.dangs.filter(function (d) { return d.muc === 'vung'; });
    if (dayLai.length) out.push({ muc: 'bad', html: '<b>Nên dạy lại:</b> ' + dayLai.map(function (d) {
      return '<b>' + h(d.dang) + '</b> (' + d.rate + '% đúng, ' + d.soChuaNam + '/' + a.soThi + ' HS chưa nắm)'; }).join('; ') + '.' });
    if (onThem.length) out.push({ muc: 'mid', html: '<b>Cần ôn thêm:</b> ' + onThem.map(function (d) { return h(d.dang) + ' (' + d.rate + '%)'; }).join('; ') + '.' });
    if (vung.length) out.push({ muc: 'good', html: '<b>Lớp đã nắm vững:</b> ' + vung.map(function (d) { return h(d.dang) + ' (' + d.rate + '%)'; }).join('; ') + '.' });
    a.cau.forEach(function (q) {
      q.notes.forEach(function (nt) {
        if (nt.muc === 'bad') out.push({ muc: 'bad', html: '<b>Câu ' + q.stt + '</b> (' + h(q.dang) + '): ' + R.inline(nt.text) });
      });
    });
    var yeu = a.hocSinh.filter(function (r) { return r.diem < 5; }).map(function (r) { return r.name; });
    if (yeu.length) out.push({ muc: 'bad', html: '<b>' + yeu.length + ' học sinh dưới 5 điểm</b> cần phụ đạo: ' + dsTen(yeu, 8) + '.' });
    if (a.thiLai && a.thiLai.tot > a.thiLai.dau) out.push({ muc: 'good', html: a.thiLai.so + ' học sinh thi lại, điểm trung bình tăng từ <b>' + so(a.thiLai.dau, 1) + '</b> lên <b>' + so(a.thiLai.tot, 1) + '</b> – đây là thay đổi quan sát được, chưa chứng minh hiệu quả học tập.' });
    if (a.chuaThi.length) out.push({ muc: 'mid', html: '<b>' + a.chuaThi.length + ' học sinh chưa thi:</b> ' + dsTen(a.chuaThi.map(function (u) { return u.name; }), 8) + '.' });
    if (a.kr20 !== null && a.kr20 < 0.5) out.push({ muc: 'mid', html: 'Độ tin cậy của đề thấp (KR-20 = ' + so(a.kr20, 2) + '): kết quả nên dùng để tham khảo; cần rà soát chất lượng câu hỏi và thử nghiệm thêm trước khi kết luận.' });
    return out;
  }

  function ptCsv(a) {
    var esc = function (x) { x = x === null || x === undefined ? '' : String(x); return /[",;\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var head = ['Hạng', 'Học sinh', 'Lớp', 'Số câu đúng', 'Điểm /10', 'Xếp loại', 'Thời gian (giây)', 'Số lần thi']
      .concat(a.cau.map(function (q) { return 'Câu ' + q.stt; })).concat(['Dạng còn yếu']);
    var lines = [head.map(esc).join(',')];
    a.hocSinh.forEach(function (r, i) {
      lines.push([i + 1, r.name, r.lopTen || '', r.score + '/' + r.total, so(r.diem, 2), XEPLOAI[r.loai].ten, r.secs, r.tries]
        .concat(r.v.map(function (v) { return v === 'AC' ? 1 : v === null ? '' : 0; })).concat([r.yeu.join('; ')]).map(esc).join(','));
    });
    lines.push(['', 'Tỉ lệ đúng', '', '', '', '', '', ''].concat(a.cau.map(function (q) { return q.rate === null ? '' : q.rate + '%'; })).concat(['']).map(esc).join(','));
    lines.push(['', 'Độ phân biệt D', '', '', '', '', '', ''].concat(a.cau.map(function (q) { return q.D === null ? '' : so(q.D, 2); })).concat(['']).map(esc).join(','));
    return '﻿' + lines.join('\r\n');
  }

  // viewAnalysis nhận dữ liệu từ DB.contestAnalysis. ptKetLuan viết nhận xét theo dạng bài, ptCsv tạo bản xuất.
  async function viewAnalysis(cid) {
    if (!(await gvOnly())) return;
    if (PT.cid !== cid) PT = { cid: cid, lop: '', lan: 'dau' };
    var classes = await DB.listClasses();
    var a = await DB.contestAnalysis(cid, { lop: PT.lop || undefined, lan: PT.lan });
    if (!a) { V.innerHTML = '<div class="card"><h1>Không tìm thấy cuộc thi ' + h(cid) + '</h1><a href="#/cuoc-thi">← Danh sách cuộc thi</a></div>'; return; }
    var lopCt = a.lopIds ? classes.filter(function (l) { return a.lopIds.indexOf(l.id) >= 0; }) : classes;
    var crumbs = '<div class="crumbs"><a href="#/cuoc-thi">Cuộc thi</a> / <a href="#/cuoc-thi/' + h(a.id) + '">' + h(a.ten) + '</a> / Phân tích</div>';
    var filters = '<div class="filters pt-filters">' +
      (lopCt.length > 1 ? '<select id="pt-lop" aria-label="Lớp"><option value="">Tất cả các lớp được giao</option>' + lopCt.map(function (l) {
        return '<option value="' + h(l.id) + '"' + (PT.lop === l.id ? ' selected' : '') + '>Lớp ' + h(l.ten) + '</option>'; }).join('') + '</select>' : '') +
      '<div class="seg" role="group" aria-label="Tính theo lần thi">' +
        '<button type="button" data-lan="dau" class="' + (a.lan === 'dau' ? 'on' : '') + '" title="Phản ánh đúng năng lực ban đầu – nên dùng để đánh giá">Lần thi đầu</button>' +
        '<button type="button" data-lan="tot" class="' + (a.lan === 'tot' ? 'on' : '') + '" title="Kết quả sau khi học sinh thi lại">Lần tốt nhất</button></div>' +
      (a.soThi ? '<button type="button" class="btn btn-sm push" id="pt-csv">Tải bảng điểm (Excel)</button>' : '') + '</div>';
    var head = crumbs + '<div class="page-head"><h1>Phân tích kết quả</h1><span class="muted">' + h(a.ten) + ' · ' + a.soCau + ' câu · ' + a.phut + ' phút</span></div>' + filters;
    if (!a.soThi) {
      V.innerHTML = head + '<div class="card"><h2>Chưa có học sinh nào nộp bài</h2><p class="muted">Khi học sinh nộp bài, trang này sẽ tự tính phổ điểm, độ khó từng câu và những dạng bài cần dạy lại.</p>' +
        (a.chuaThi.length ? '<p><b>' + a.chuaThi.length + ' học sinh được giao chưa thi:</b> ' + dsTen(a.chuaThi.map(function (u) { return u.name; }), 30) + '</p>' : '') + '</div>';
      ptBind(a); return;
    }
    var kl = ptKetLuan(a);
    var maxPho = a.pho.reduce(function (m, b) { return Math.max(m, b.so); }, 1);
    var tiLeThi = Math.round(a.soThi / a.soGiao * 100);
    var krNote = a.kr20 === null ? (a.soThi < 5 ? 'cần ≥ 5 bài để tính' : 'chưa tính được') : a.kr20 >= 0.7 ? 'tốt' : a.kr20 >= 0.5 ? 'chấp nhận được' : 'thấp';

    V.innerHTML = head +
      '<div class="tiles">' +
        tile('Đã thi', a.soThi + '<small>/' + a.soGiao + '</small>', tiLeThi + '% học sinh được giao') +
        tile('Điểm trung bình', so(a.tb, 1), 'trung vị ' + so(a.trungVi, 1) + ' · độ lệch ' + so(a.doLech, 1)) +
        tile('Đạt (≥ 5 điểm)', a.dat + '%', 'cao nhất ' + so(a.cao, 1) + ' · thấp nhất ' + so(a.thap, 1)) +
        tile('Khá, giỏi (≥ 6,5)', Math.round((a.xepLoai.gioi + a.xepLoai.kha) / a.soThi * 100) + '%', a.xepLoai.gioi + ' giỏi · ' + a.xepLoai.kha + ' khá') +
        tile('Độ tin cậy của đề', a.kr20 === null ? '—' : so(a.kr20, 2), 'KR-20 · ' + krNote) +
      '</div>' +
      // Kết luận
      '<div class="card pt-kl"><h2>Kết luận cho giáo viên</h2>' + (kl.length
        ? '<ul class="pt-kl-list">' + kl.map(function (x) { return '<li class="kl-' + x.muc + '">' + x.html + '</li>'; }).join('') + '</ul>'
        : '<p class="muted">Không có điểm gì đáng lo – các dạng bài đều ở mức ổn.</p>') + '</div>' +
      '<div class="pt-grid">' +
        // Phổ điểm
        '<div class="card"><h2>Phổ điểm</h2><p class="muted small">Số học sinh theo số câu đúng (điểm thang 10 ở dưới).</p>' +
          '<div class="pho" role="img" aria-label="Phổ điểm">' + a.pho.map(function (b) {
            var d = b.total ? b.score / b.total * 10 : 0;
            return '<div class="pho-col" title="' + b.score + '/' + b.total + ' câu (' + so(Math.round(d * 10) / 10) + ' điểm): ' + b.so + ' học sinh">' +
              '<span class="pho-n">' + (b.so || '') + '</span>' +
              '<span class="pho-bar ' + (d >= 5 ? 'dat' : 'chua') + '" style="height:' + (b.so ? Math.max(4, b.so / maxPho * 100) : 0) + '%"></span>' +
              '<span class="pho-x">' + so(Math.round(d * 10) / 10) + '</span></div>';
          }).join('') + '</div>' +
          '<div class="pho-legend"><span><i class="sw dat"></i>Đạt (≥ 5)</span><span><i class="sw chua"></i>Chưa đạt</span></div>' +
        '</div>' +
        // Xếp loại
        '<div class="card"><h2>Xếp loại</h2>' +
          '<div class="xl-stack" role="img" aria-label="Tỉ lệ xếp loại">' + ['gioi', 'kha', 'tb', 'yeu', 'kem'].map(function (k) {
            var c = a.xepLoai[k]; return c ? '<span class="' + XEPLOAI[k].cls + '" style="flex:' + c + '" title="' + XEPLOAI[k].ten + ': ' + c + ' HS"></span>' : '';
          }).join('') + '</div>' +
          '<table class="tbl tbl-mini"><tbody>' + ['gioi', 'kha', 'tb', 'yeu', 'kem'].map(function (k) {
            var c = a.xepLoai[k];
            return '<tr><td><i class="sw ' + XEPLOAI[k].cls + '"></i>' + XEPLOAI[k].ten + ' <span class="muted small">(' + XEPLOAI[k].nguong + ')</span></td><td class="num mono">' + c + ' HS</td><td class="num mono">' + Math.round(c / a.soThi * 100) + '%</td></tr>';
          }).join('') + '</tbody></table>' +
          '<p class="muted small">Thời gian làm trung bình: <b class="mono">' + fmtSecs(a.tgTb) + '</b> / ' + a.phut + ' phút.</p>' +
        '</div>' +
      '</div>' +
      // Theo dạng
      '<div class="card flush"><div class="card-pad"><h2>Nên dạy kỹ phần nào?</h2><p class="muted">Tỉ lệ đúng của lớp theo từng dạng bài trong đề, xếp từ yếu đến mạnh. Dưới 50%: cần dạy lại · 50–74%: ôn thêm · từ 75%: đã vững.</p></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>Dạng bài</th><th>Câu</th><th>Tỉ lệ đúng</th><th>Mức</th><th>Học sinh chưa nắm (đúng &lt; 50%)</th></tr></thead><tbody>' +
        a.dangs.map(function (d) {
          return '<tr class="' + (d.muc === 'day_lai' ? 'row-kem' : '') + '"><td><b>' + h(d.dang) + '</b></td><td class="mono nowrap">' + d.cau.join(', ') + '</td>' +
            '<td class="nowrap">' + (d.rate === null ? '—' : bar(d.rate, rateCls(d.rate)) + ' <b class="mono">' + d.rate + '%</b>') + '</td><td>' + (MUC_DANG[d.muc] || '') + '</td>' +
            '<td>' + (d.soChuaNam ? '<b>' + d.soChuaNam + '/' + a.soThi + '</b> <span class="muted small">' + dsTen(d.chuaNam, 5) + '</span>' : '<span class="muted">không có</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' +
      // Từng câu
      '<div class="card flush"><div class="card-pad"><h2>Phân tích từng câu</h2><p class="muted">Độ khó = tỉ lệ làm đúng. Độ phân biệt D = tỉ lệ đúng của nhóm điểm cao trừ nhóm điểm thấp' +
        (a.nhom ? ' (mỗi nhóm ' + a.nhom + ' HS, 27% số bài)' : ' (cần ≥ 5 bài để tính)') + '. Bấm vào một câu để xem đề và các phương án học sinh chọn.</p></div>' +
        '<div class="table-wrap"><table class="tbl pt-cau"><thead><tr><th>Câu</th><th>Dạng</th><th>Độ khó</th><th class="num">Độ phân biệt</th><th class="num">Bỏ trống</th><th>Sai hay gặp</th></tr></thead><tbody>' +
        a.cau.map(function (q) {
          return '<tr class="cau-row" data-i="' + (q.stt - 1) + '" tabindex="0"><td class="nowrap"><b>Câu ' + q.stt + '</b> <span class="mono muted small">' + h(q.pid) + '</span>' +
              (q.notes.length ? ' <span class="pt-flag ' + q.notes[0].muc + '" title="' + h(q.notes.map(function (x) { return x.text; }).join(' ')) + '">!</span>' : '') + '</td>' +
            '<td>' + h(q.dang) + '</td>' +
            '<td class="nowrap">' + (q.rate === null ? '—' : bar(q.rate, rateCls(q.rate)) + ' <b class="mono">' + q.rate + '%</b> ' + MUC_KHO[q.mucKho]) + '</td>' +
            '<td class="num nowrap">' + (q.D === null ? '<span class="muted">—</span>' : '<span class="mono">' + so(q.D, 2) + '</span> ' + MUC_D[q.mucD]) + '</td>' +
            '<td class="num mono">' + (q.lam ? Math.round(q.bl / q.lam * 100) + '%' : '—') + '</td>' +
            '<td>' + (q.sai.length ? q.sai.slice(0, 2).map(function (s) { return '<span class="pt-sai"><span class="pt-sai-v">' + R.inline(s.text) + '</span> <span class="muted small">' + s.so + ' HS</span></span>'; }).join(' ') : '<span class="muted">—</span>') + '</td></tr>' +
            '<tr class="cau-detail" hidden><td colspan="6">' +
              '<div class="statement small-st">' + R.block(q.de) + '</div>' +
              '<p><span class="muted">Đáp án đúng:</span> <b class="ok">' + R.inline(q.key || '—') + '</b> · ' + q.ac + ' đúng, ' + q.wa + ' sai, ' + q.bl + ' bỏ trống</p>' +
              (q.phuongAn ? '<div class="pa-list">' + q.phuongAn.map(function (o) {
                return '<div class="pa' + (o.dung ? ' dung' : '') + '"><span class="pa-k">' + o.nhan + '</span><span class="pa-t">' + R.inline(o.text) + '</span>' + bar(o.tile, o.dung ? 'b-good' : 'b-gray') + '<span class="mono small">' + o.so + ' HS · ' + o.tile + '%</span></div>';
              }).join('') + '</div>' : q.sai.length ? '<p class="muted small">Các đáp số sai hay gặp: ' + q.sai.map(function (s) { return '<b>' + R.inline(s.text) + '</b> (' + s.so + ')'; }).join(', ') + '</p>' : '') +
              (q.notes.length ? '<ul class="pt-kl-list">' + q.notes.map(function (x) { return '<li class="kl-' + x.muc + '">' + R.inline(x.text) + '</li>'; }).join('') + '</ul>' : '') +
            '</td></tr>';
        }).join('') + '</tbody></table></div></div>' +
      // Ma trận
      '<div class="card flush"><div class="card-pad"><h2>Bảng chi tiết học sinh × câu</h2><p class="muted">Mỗi ô là một câu của một học sinh: <span class="mx ac">✓</span> đúng · <span class="mx wa">✗</span> sai · <span class="mx bl">–</span> bỏ trống. Xếp theo điểm từ cao đến thấp.</p></div>' +
        '<div class="table-wrap"><table class="tbl mx-tbl"><thead><tr><th>Học sinh</th><th class="num">Điểm</th>' +
          a.cau.map(function (q) { return '<th class="mx-h" title="' + h(q.dang) + '">' + q.stt + '</th>'; }).join('') + '<th>Dạng còn yếu</th></tr></thead><tbody>' +
          a.hocSinh.map(function (r) {
            return '<tr><td class="nowrap"><a href="#/cuoc-thi/' + h(a.id) + '/ket-qua/' + h(r.attemptId) + '"><b>' + h(r.name) + '</b></a>' + (!PT.lop && lopCt.length > 1 && r.lopTen ? ' <span class="muted small">' + h(r.lopTen) + '</span>' : '') +
                (r.tries > 1 ? ' <span class="muted small" title="Số lần thi">×' + r.tries + '</span>' : '') + '</td>' +
              '<td class="num nowrap"><span class="chip ' + XEPLOAI[r.loai].cls + '-chip mono">' + so(Math.round(r.diem * 10) / 10) + '</span></td>' +
              r.v.map(function (v, i) {
                var cls = v === 'AC' ? 'ac' : v === 'WA' ? 'wa' : v === 'BL' ? 'bl' : 'na';
                return '<td class="mx-c"><span class="mx ' + cls + '" title="Câu ' + (i + 1) + ': ' + (v === 'AC' ? 'đúng' : v === 'WA' ? 'sai' : v === 'BL' ? 'bỏ trống' : 'không có trong đề lần này') + '">' + (v === 'AC' ? '✓' : v === 'WA' ? '✗' : v === 'BL' ? '–' : '') + '</span></td>';
              }).join('') +
              '<td class="small">' + (r.yeu.length ? r.yeu.map(h).join(', ') : '<span class="muted">—</span>') + '</td></tr>';
          }).join('') +
          '<tr class="mx-foot"><td><b>Tỉ lệ đúng</b></td><td></td>' + a.cau.map(function (q) { return '<td class="mx-c mono small">' + (q.rate === null ? '—' : q.rate) + '</td>'; }).join('') + '<td></td></tr>' +
        '</tbody></table></div></div>' +
      // So sánh lớp
      (!PT.lop && a.cacLop.length > 1 ? '<div class="card flush"><div class="card-pad"><h2>So sánh các lớp</h2></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Lớp</th><th class="num">Đã thi</th><th class="num">Điểm TB</th><th>Tỉ lệ đạt</th></tr></thead><tbody>' +
        a.cacLop.map(function (l) {
          return '<tr><td><b>' + h(l.ten) + '</b></td><td class="num mono">' + l.thi + '/' + l.giao + '</td><td class="num mono">' + so(l.tb, 1) + '</td><td class="nowrap">' + (l.dat === null ? '—' : bar(l.dat, rateCls(l.dat)) + ' <span class="mono">' + l.dat + '%</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' : '') +
      (a.chuaThi.length ? '<div class="card"><h3>Học sinh được giao nhưng chưa thi (' + a.chuaThi.length + ')</h3><p>' + a.chuaThi.map(function (u) { return h(u.name) + (u.lopTen && !PT.lop && lopCt.length > 1 ? ' <span class="muted small">(' + h(u.lopTen) + ')</span>' : ''); }).join(', ') + '</p></div>' : '') +
      '<details class="card pt-help"><summary><b>Cách đọc các chỉ số</b></summary>' +
        '<ul class="rules">' +
          '<li><b>Độ khó (p)</b> = số học sinh làm đúng / số học sinh làm câu đó. p ≥ 70%: dễ · 30–69%: vừa · dưới 30%: khó.</li>' +
          '<li><b>Độ phân biệt (D)</b> = p của 27% học sinh điểm cao nhất − p của 27% học sinh điểm thấp nhất. D ≥ 0,4: tốt · 0,3–0,39: khá · 0,2–0,29: tạm · dưới 0,2: kém (nên sửa câu). D âm: học sinh giỏi lại sai nhiều hơn → nên kiểm tra đề hoặc đáp án.</li>' +
          '<li><b>Độ tin cậy KR-20</b> cho biết đề đo năng lực ổn định đến đâu (0 → 1). Từ 0,7 là tốt; đề ngắn (ít câu) thường cho KR-20 thấp.</li>' +
          '<li><b>Lần thi đầu</b> phản ánh đúng năng lực khi chưa biết đề nên dùng để đánh giá; <b>Lần tốt nhất</b> cho thấy học sinh tiến bộ sau khi thi lại.</li>' +
          '<li><b>Xếp loại</b> theo thang 10: Giỏi ≥ 8 · Khá 6,5–7,9 · Trung bình 5–6,4 · Yếu 3,5–4,9 · Kém dưới 3,5.</li>' +
        '</ul></details>';
    ptBind(a);
  }
  function ptBind(a) {
    var sel = $('#pt-lop');
    if (sel) sel.onchange = function () { PT.lop = sel.value; viewAnalysis(a.id); };
    $$('.seg [data-lan]').forEach(function (b) { b.onclick = function () { PT.lan = b.getAttribute('data-lan'); viewAnalysis(a.id); }; });
    $$('.cau-row').forEach(function (tr) {
      var open = function () { var d = tr.nextElementSibling; d.hidden = !d.hidden; tr.classList.toggle('row-open', !d.hidden); };
      tr.onclick = open;
      tr.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
    var csv = $('#pt-csv');
    if (csv) csv.onclick = function () {
      var blob = new Blob([ptCsv(a)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'ket-qua-' + a.id + (PT.lop ? '-' + (a.cacLop[0] ? a.cacLop[0].ten : PT.lop) : '') + '.csv';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    };
  }

  // ======================================================================
  // Hồ sơ cá nhân – kiểu mạng xã hội: ảnh bìa, ảnh đại diện, bài đăng ảnh/video,
  // màu tên, tick xác thực, huy hiệu
  // ======================================================================
  var MAU_TEN_TEN = { '': 'Mực đen', navy: 'Xanh hải quân', ruou: 'Đỏ rượu vang', reu: 'Xanh rêu', cham: 'Chàm',
                      dong: 'Nâu đồng', man: 'Tím mận', hoang_hon: 'Hoàng hôn', vang_kim: 'Vàng kim' };
  var TICK_INFO = {
    gv:   { ten: 'Giáo viên', moTa: 'Tài khoản giáo viên của trường' },
    vang: { ten: 'Học sinh xuất sắc', moTa: 'Tick vàng: giải nhiều bài, tỉ lệ đúng cao và có điểm thi tốt' },
    xanh: { ten: 'Học sinh tích cực', moTa: 'Tick xanh: chăm luyện tập và làm bài chính xác' }
  };
  var AV_MAU = ['#1B2E52', '#7A2335', '#2F5D46', '#33478F', '#8A5A24', '#5B3A7A', '#3B4152'];
  var SEAL = (function () {
    var n = 12, d = '';
    for (var i = 0; i < n * 2; i++) {
      var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? 9.2 : 11;
      d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  })();
  var IC = {
    cam: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    tim: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
    xoa: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
    anh: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.5" r="1.5" fill="currentColor"/></svg>',
    khoa: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1v10H6V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="rgba(14,26,46,.55)"/><path fill="#fff" d="M10 8l6 4-6 4z"/></svg>'
  };
  var BADGE_IC = {
    khoi_dau: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
    cham_chi: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5zM5 20.5A2.5 2.5 0 0 0 7.5 23H19M9 7.5h6"/>',
    ben_bi: '<path d="M12 3c1 3.2 5 5.2 5 10.2a5 5 0 0 1-10 0c0-2.2 1-3.7 2-4.7 0 2 1 3.2 2.2 3.2C11.2 8.6 10 6.6 12 3z"/>',
    chinh_xac: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9" fill="currentColor"/>',
    chinh_phuc: '<path d="M3 20l6.5-11 4 6.5 2.5-4L21 20zM9.5 9l1.8-3"/>',
    da_nang: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    diem_10: '<text x="12" y="16.3" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" stroke="none" font-family="Playfair Display, Georgia, serif">10</text><circle cx="12" cy="12" r="9"/>',
    thu_khoa: '<path d="M3.5 8l4.5 4L12 5l4 7 4.5-4-2 11h-13z"/>'
  };

  var PF = { uid: null, tab: 'posts', text: '', files: [], busy: false };

  function tickHtml(t, big) {
    if (!t || !TICK_INFO[t]) return '';
    var x = TICK_INFO[t];
    return '<span class="tick tick-' + t + (big ? ' tick-big' : '') + '" title="' + h(x.ten + ' – ' + x.moTa) + '" aria-label="' + h(x.ten) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="tick-seal" d="' + SEAL + '"/><path class="tick-chk" d="M7.6 12.4l3 3 5.9-6.2"/></svg></span>';
  }
  function nameHtml(name, d, cls) {
    d = d || {};
    return '<span class="nm' + (d.mau ? ' nm-' + d.mau : '') + (cls ? ' ' + cls : '') + '">' + h(name) + '</span>' + tickHtml(d.tick);
  }
  function initials(name) {
    var w = String(name || '?').trim().split(/\s+/);
    return (w[w.length - 1] || '?').charAt(0).toUpperCase();
  }
  function avMau(name) {
    var s = 0, t = String(name || '');
    for (var i = 0; i < t.length; i++) s = (s * 31 + t.charCodeAt(i)) >>> 0;
    return AV_MAU[s % AV_MAU.length];
  }
  function avatarHtml(name, path, size, extra) {
    return '<span class="av av-' + (size || 'sm') + (extra ? ' ' + extra : '') + '" style="background:' + avMau(name) + '" aria-hidden="true">' +
      '<span class="av-i">' + h(initials(name)) + '</span>' + (path ? '<img alt="" data-media="' + h(path) + '">' : '') + '</span>';
  }
  function profLink(id, inner) { return '<a class="pf-link" href="#/ho-so/' + h(id) + '">' + inner + '</a>'; }

  // Gắn đường dẫn thật cho ảnh/video (Storage cần link có chữ ký; chạy thử lấy từ IndexedDB)
  // @18 Hồ sơ, danh hiệu và bài đăng
  // hydrateMedia lấy địa chỉ ảnh và video để điền vào trang sau khi HTML đã được tạo.
  async function hydrateMedia(root) {
    if (!DB.mediaUrls) return;
    var els = Array.prototype.slice.call((root || document).querySelectorAll('[data-media]:not([data-ok])'));
    if (!els.length) return;
    var paths = [];
    els.forEach(function (e) { var p = e.getAttribute('data-media'); if (paths.indexOf(p) < 0) paths.push(p); });
    var urls = {};
    try { urls = await DB.mediaUrls(paths); } catch (e) { return; }
    els.forEach(function (e) {
      var u = urls[e.getAttribute('data-media')];
      e.setAttribute('data-ok', '1');
      if (!u) { e.classList.add('media-miss'); return; }
      if (e.tagName === 'IMG') e.onload = function () { e.classList.add('loaded'); };
      e.src = u;
    });
  }

  function relTime(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    if (s < 172800) return 'hôm qua';
    if (s < 7 * 86400) return Math.floor(s / 86400) + ' ngày trước';
    var d = new Date(t);
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  // ---- xử lý tệp trước khi tải lên: ảnh thu nhỏ + nén, video kiểm tra dung lượng ----
  var VIDEO_MAX = 50 * 1024 * 1024;
  function loadImg(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { res({ im: im, url: u }); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Không đọc được ảnh "' + file.name + '".')); };
      im.src = u;
    });
  }
  async function prepImage(file, max, square) {
    var x = await loadImg(file), im = x.im, w = im.naturalWidth, hh = im.naturalHeight;
    try {
      if (file.type === 'image/gif' && !square && file.size <= 8 * 1024 * 1024) return { blob: file, ext: 'gif', w: w, h: hh };   // giữ ảnh động
      var sx = 0, sy = 0, sw = w, sh = hh;
      if (square) { var m = Math.min(w, hh); sx = (w - m) / 2; sy = (hh - m) / 2; sw = sh = m; }
      var k = Math.min(1, max / Math.max(sw, sh)), cw = Math.max(1, Math.round(sw * k)), ch = Math.max(1, Math.round(sh * k));
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      var g = cv.getContext('2d');
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cw, ch);
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, sx, sy, sw, sh, 0, 0, cw, ch);
      var blob = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.86); });
      if (!blob) throw new Error('Không nén được ảnh.');
      return { blob: blob, ext: 'jpg', w: cw, h: ch };
    } finally { URL.revokeObjectURL(x.url); }
  }
  function prepVideo(file) {
    var ext = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[file.type];
    if (!ext) return Promise.reject(new Error('Video cần định dạng MP4, WebM hoặc MOV.'));
    if (file.size > VIDEO_MAX) return Promise.reject(new Error('Video "' + file.name + '" nặng ' + (file.size / 1048576).toFixed(0) + ' MB – tối đa 50 MB. Hãy cắt ngắn hoặc giảm chất lượng.'));
    return new Promise(function (res) {
      var u = URL.createObjectURL(file), v = document.createElement('video'), done = false;
      function fin(w, hh) { if (done) return; done = true; URL.revokeObjectURL(u); res({ blob: file, ext: ext, w: w || 0, h: hh || 0 }); }
      v.preload = 'metadata';
      v.onloadedmetadata = function () { fin(v.videoWidth, v.videoHeight); };
      v.onerror = function () { fin(0, 0); };
      setTimeout(function () { fin(0, 0); }, 4000);
      v.src = u;
    });
  }
  function pickFiles(accept, multiple) {
    return new Promise(function (res) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple;
      inp.onchange = function () { res(Array.prototype.slice.call(inp.files || [])); };
      inp.click();
    });
  }

  // ---- lightbox xem ảnh/video ----
  function openViewer(items, i) {
    var box = document.createElement('div');
    box.className = 'lb';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    document.body.appendChild(box);
    document.body.classList.add('no-scroll');
    function draw() {
      var m = items[i];
      box.innerHTML = '<button type="button" class="lb-x" aria-label="Đóng">' + IC.x + '</button>' +
        (items.length > 1 ? '<button type="button" class="lb-nav lb-prev" aria-label="Trước">‹</button><button type="button" class="lb-nav lb-next" aria-label="Sau">›</button>' : '') +
        '<div class="lb-stage">' + (m.kind === 'video'
          ? '<video data-media="' + h(m.path) + '" controls autoplay playsinline></video>'
          : '<img alt="" data-media="' + h(m.path) + '">') + '</div>' +
        (items.length > 1 ? '<div class="lb-count">' + (i + 1) + ' / ' + items.length + '</div>' : '');
      hydrateMedia(box);
      box.querySelector('.lb-x').onclick = close;
      var pv = box.querySelector('.lb-prev'), nx = box.querySelector('.lb-next');
      if (pv) pv.onclick = function (e) { e.stopPropagation(); i = (i - 1 + items.length) % items.length; draw(); };
      if (nx) nx.onclick = function (e) { e.stopPropagation(); i = (i + 1) % items.length; draw(); };
    }
    function close() { document.removeEventListener('keydown', key); box.remove(); document.body.classList.remove('no-scroll'); }
    function key(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && items.length > 1) { i = (i - 1 + items.length) % items.length; draw(); }
      else if (e.key === 'ArrowRight' && items.length > 1) { i = (i + 1) % items.length; draw(); }
    }
    box.addEventListener('click', function (e) { if (e.target === box || e.target.classList.contains('lb-stage')) close(); });
    document.addEventListener('keydown', key);
    draw();
  }

  function mediaGrid(media, pid) {
    if (!media.length) return '';
    var n = Math.min(media.length, 4);
    return '<div class="pg pg-' + n + '">' + media.slice(0, 4).map(function (m, i) {
      var r = n === 1 && m.w && m.h ? ' style="aspect-ratio:' + Math.max(0.6, Math.min(2.2, m.w / m.h)).toFixed(3) + '"' : '';
      return '<button type="button" class="pg-i" data-post="' + h(String(pid)) + '" data-i="' + i + '"' + r + ' aria-label="Xem ' + (m.kind === 'video' ? 'video' : 'ảnh') + '">' +
        (m.kind === 'video'
          ? '<video data-media="' + h(m.path) + '" preload="metadata" muted playsinline></video><span class="pg-play">' + IC.play + '</span>'
          : '<img alt="" loading="lazy" data-media="' + h(m.path) + '">') + '</button>';
    }).join('') + '</div>';
  }

  function postHtml(p, P) {
    return '<article class="card post" data-id="' + h(String(p.id)) + '">' +
      '<header class="post-h">' + avatarHtml(P.user.name, P.ho.avatar, 'md') +
        '<div class="post-who"><div>' + nameHtml(P.user.name, { mau: P.ho.mau, tick: P.tick }) + '</div><div class="muted small" title="' + h(new Date(p.at).toLocaleString('vi-VN')) + '">' + relTime(p.at) + '</div></div>' +
        (p.canDel ? '<button type="button" class="icon-btn post-del" title="' + (p.mine ? 'Xoá bài đăng' : 'Xoá bài đăng (quyền giáo viên)') + '" aria-label="Xoá bài đăng">' + IC.xoa + '</button>' : '') +
      '</header>' +
      (p.text ? '<div class="post-text">' + h(p.text) + '</div>' : '') +
      mediaGrid(p.media, p.id) +
      '<footer class="post-f"><button type="button" class="like' + (p.liked ? ' on' : '') + '" aria-pressed="' + p.liked + '">' + IC.tim + '<span>' + (p.likes ? p.likes : '') + ' Thích</span></button>' +
        (p.likers.length ? '<span class="muted small likers" title="' + h(p.likers.join(', ')) + '">' + h(p.likers.slice(0, 2).join(', ')) + (p.likers.length > 2 ? ' và ' + (p.likers.length - 2) + ' người khác' : '') + ' đã thích</span>' : '') +
      '</footer></article>';
  }

  function pfStat(v, lbl, sub) {
    return '<div class="pf-stat"><b>' + v + '</b><span>' + lbl + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }

  // ---------- Danh hiệu ở hồ sơ ----------
  var DH_ORDER = ['than', 'kc', 'vang', 'bac', 'dong'], DH_F = { loc: 'all' };
  function dhShown(P) {
    var got = {};
    (P.danhHieu || []).forEach(function (d) { if (d.co) got[d.id] = d; });
    return (P.ho.dh || []).filter(function (id) { return got[id]; }).map(function (id) { return got[id]; });
  }
  function dhChip(d, main) {
    return '<span class="dh-chip t-' + d.bac + (main ? ' main' : '') + '" title="' + h(d.bacTen + ' · ' + d.cach) + '"><i aria-hidden="true">' + d.ic + '</i>' + h(d.ten) + '</span>';
  }
  function dhHeroHtml(P) {
    var sh = dhShown(P);
    if (!sh.length) return P.isMe && (P.danhHieu || []).some(function (d) { return d.co; }) ? '<div class="dh-hero"><button type="button" class="dh-pick-hint" data-dh-go="1">🏅 Chọn danh hiệu để trưng bày</button></div>' : '';
    return '<div class="dh-hero">' + sh.map(function (d, i) { return dhChip(d, i === 0); }).join('') + '</div>';
  }
  function dhTabHtml(P) {
    var L = P.danhHieu || [], co = L.filter(function (d) { return d.co; }), sh = dhShown(P), shIds = sh.map(function (d) { return d.id; });
    var byT = {}; DH_ORDER.forEach(function (t) { byT[t] = { co: 0, all: 0 }; });
    L.forEach(function (d) { byT[d.bac].all++; if (d.co) byT[d.bac].co++; });
    var f = DH_F.loc, list = L.filter(function (d) {
      return f === 'all' || (f === 'co' && d.co) || (f === 'chua' && !d.co) || f === d.bac;
    }).sort(function (a, b) { return (b.co - a.co) || DH_ORDER.indexOf(a.bac) - DH_ORDER.indexOf(b.bac) || (b.cur / b.can) - (a.cur / a.can); });
    var pc = L.length ? Math.round(co.length / L.length * 100) : 0;
    return '<div class="card dh-top">' +
        '<div class="dh-ring" style="--p:' + pc + '"><b>' + co.length + '</b><span>/ ' + L.length + '</span></div>' +
        '<div class="dh-top-m"><h3>Bộ sưu tập danh hiệu</h3><p class="muted small">' + (P.isMe ? 'Mở khoá bằng thành tích thật. Chọn tối đa 3 danh hiệu để trưng bày dưới tên – ai xem hồ sơ cũng thấy.' : 'Những danh hiệu ' + h(P.user.name) + ' đã mở khoá.') + '</p>' +
          '<div class="dh-tiers">' + DH_ORDER.slice().reverse().map(function (t) { return '<span class="dh-tier t-' + t + '"><i></i>' + h(DH_TIER_TEN[t]) + ' <b>' + byT[t].co + '/' + byT[t].all + '</b></span>'; }).join('') + '</div></div>' +
      '</div>' +
      (P.isMe ? '<div class="card dh-show"><div class="dh-show-h"><h3>Đang trưng bày</h3><span class="muted small">' + sh.length + ' / 3 · danh hiệu đầu tiên là danh hiệu chính</span></div><div class="dh-slots">' +
        [0, 1, 2].map(function (i) {
          var d = sh[i];
          return d ? '<div class="dh-slot on t-' + d.bac + '"><span class="dh-em" aria-hidden="true">' + d.ic + '</span><span class="dh-slot-m"><b>' + h(d.ten) + '</b><em>' + (i === 0 ? 'Danh hiệu chính' : h(d.bacTen)) + '</em></span>' +
              (i > 0 ? '<button type="button" class="dh-mini" data-dh-main="' + d.id + '" title="Đặt làm danh hiệu chính" aria-label="Đặt ' + h(d.ten) + ' làm danh hiệu chính">★</button>' : '') +
              '<button type="button" class="dh-mini" data-dh-off="' + d.id + '" aria-label="Bỏ trưng bày ' + h(d.ten) + '">×</button></div>'
            : '<div class="dh-slot"><span class="dh-em" aria-hidden="true">＋</span><span class="dh-slot-m"><b>Ô trống</b><em>Bấm “Trưng bày” ở một danh hiệu đã mở</em></span></div>';
        }).join('') + '</div></div>' : '') +
      '<div class="dh-filter" role="group" aria-label="Lọc danh hiệu">' + [['all', 'Tất cả'], ['co', 'Đã mở'], ['chua', 'Chưa mở']].concat(DH_ORDER.map(function (t) { return [t, DH_TIER_TEN[t]]; })).map(function (x) {
        return '<button type="button" data-dh-f="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + h(x[1]) + '</button>';
      }).join('') + '</div>' +
      '<div class="dh-grid">' + list.map(function (d, i) {
        var p = Math.max(0, Math.min(100, d.cur / d.can * 100)), on = shIds.indexOf(d.id) >= 0;
        return '<div class="dh-card t-' + d.bac + (d.co ? ' co' : '') + '" style="--i:' + Math.min(i, 20) + '">' +
          '<span class="dh-em" aria-hidden="true">' + (d.co ? d.ic : '🔒') + '</span>' +
          '<span class="dh-bac">' + h(d.bacTen) + '</span>' +
          '<b class="dh-ten">' + h(d.an && !d.co ? '???' : d.ten) + '</b>' +
          '<span class="dh-cach">' + h(d.an && !d.co ? 'Danh hiệu bí mật – hãy tự khám phá' : d.cach) + '</span>' +
          (d.co ? '<span class="dh-ok">✓ Đã mở khoá</span>' : d.an ? '<span class="dh-num mono">🔒 ???</span>' : '<span class="dh-prog"><i style="width:' + p.toFixed(1) + '%"></i></span><span class="dh-num mono">' + fmtN(d.cur) + d.donVi + ' / ' + fmtN(d.can) + d.donVi + '</span>') +
          (P.isMe && d.co ? '<button type="button" class="dh-btn' + (on ? ' on' : '') + '" data-dh-t="' + d.id + '">' + (on ? '✓ Đang trưng bày' : 'Trưng bày') + '</button>' : '') +
        '</div>';
      }).join('') + (list.length ? '' : '<p class="muted dh-none">Không có danh hiệu nào ở mục này.</p>') + '</div>';
  }
  var DH_TIER_TEN = { dong: 'Thường', bac: 'Hiếm', vang: 'Sử thi', kc: 'Huyền thoại', than: 'Thần thoại' };
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function dhBind(P) {
    var go = V.querySelector('[data-dh-go]');
    if (go) go.onclick = function () { PF.tab = 'dh'; viewProfile(P.user.id); };
    $$('[data-dh-f]').forEach(function (b) { b.onclick = function () { DH_F.loc = b.getAttribute('data-dh-f'); viewProfile(P.user.id); }; });
    if (P.isMe) {
      var cur = dhShown(P).map(function (d) { return d.id; });
      var save = async function (ids, msg) {
        try { await DB.saveTitles(ids); toast(msg, 'ok'); viewProfile(P.user.id); }
        catch (e) { toast(e.message, 'err'); }
      };
      $$('[data-dh-t]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-dh-t'), i = cur.indexOf(id);
          if (i >= 0) { save(cur.filter(function (x) { return x !== id; }), 'Đã bỏ trưng bày'); return; }
          if (cur.length >= 3) { toast('Chỉ trưng bày tối đa 3 danh hiệu – bỏ bớt một cái trước nhé.', 'err'); return; }
          save(cur.concat([id]), 'Đã trưng bày danh hiệu');
        };
      });
      $$('[data-dh-off]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-dh-off'); save(cur.filter(function (x) { return x !== id; }), 'Đã bỏ trưng bày'); }; });
      $$('[data-dh-main]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-dh-main'); save([id].concat(cur.filter(function (x) { return x !== id; })), 'Đã đặt làm danh hiệu chính'); }; });
      // chúc mừng danh hiệu mới mở khoá (so với lần xem trước trên máy này)
      var key = 'on10.dh.seen.' + P.user.id, seen = null;
      try { seen = JSON.parse(localStorage.getItem(key)); } catch (e) { seen = null; }
      var now = (P.danhHieu || []).filter(function (d) { return d.co; }).map(function (d) { return d.id; });
      try { localStorage.setItem(key, JSON.stringify(now)); } catch (e) { /* bỏ qua */ }
      if (Array.isArray(seen)) {
        var moi = (P.danhHieu || []).filter(function (d) { return d.co && seen.indexOf(d.id) < 0; });
        if (moi.length && typeof fxCelebrate === 'function') setTimeout(function () { fxCelebrate('Danh hiệu mới!', moi[0].ic + ' ' + moi[0].ten + (moi.length > 1 ? ' và ' + (moi.length - 1) + ' danh hiệu khác' : ''), 1.2); }, 500);
      }
    }
  }

  // viewProfile dựng hồ sơ và danh hiệu. pfBind gắn thao tác với bài đăng, editProfile mở biểu mẫu chỉnh sửa.
  async function viewProfile(id) {
    var me = CUR_ME || await DB.me();
    if (!me) { requireLogin(); return; }
    var P = await DB.profile(id || me.id);
    if (!P) { V.innerHTML = '<div class="narrow"><div class="card"><h1>Không tìm thấy hồ sơ</h1><p class="muted">Tài khoản này không còn hoặc không thuộc trường của bạn.</p><a class="btn" href="#/">← Trang chủ</a></div></div>'; return; }
    if (PF.uid !== P.user.id) { PF.uid = P.user.id; PF.tab = 'posts'; }
    var u = P.user, s = P.stats, isMe = P.isMe;
    var allMedia = [];
    P.posts.forEach(function (p) { p.media.forEach(function (m) { allMedia.push({ path: m.path, kind: m.kind, w: m.w, h: m.h, pid: p.id }); }); });
    var vai = u.admin ? 'Admin · Giáo viên' : u.staff ? 'Giáo viên' : u.lopTen ? 'Học sinh lớp ' + u.lopTen : 'Học sinh';
    var since = u.createdAt > 1.5e12 ? 'Tham gia tháng ' + (new Date(u.createdAt).getMonth() + 1) + '/' + new Date(u.createdAt).getFullYear() : '';

    var stats = u.staff ? '' : '<div class="pf-stats">' +
      pfStat(s.solved, 'Bài đã giải', s.tried > s.solved ? 'đã thử ' + s.tried + ' bài' : '') +
      pfStat(s.acc === null ? '—' : s.acc + '%', 'Nộp đúng', s.firstTry ? s.firstTry + ' bài đúng ngay lần đầu' : '') +
      pfStat(s.streak, 'Chuỗi ngày', 'kỷ lục ' + s.bestStreak + ' ngày') +
      pfStat(s.contests, 'Cuộc thi', s.bestDiem !== null ? 'cao nhất ' + String(s.bestDiem).replace('.', ',') + ' điểm' : '') +
      (P.rank ? pfStat(P.rank.hang ? '#' + P.rank.hang : '—', 'Hạng ' + (P.rank.lopTen ? 'lớp ' + h(P.rank.lopTen) : 'chung'), P.rank.of ? 'trên ' + P.rank.of + ' bạn' : '') : '') +
    '</div>';

    // Danh hiệu (tick) + tiến độ
    var tickCard = '';
    if (P.tick) {
      tickCard = '<div class="card pf-tickcard"><h3>Dấu tích</h3><div class="pf-tickrow">' + tickHtml(P.tick, true) +
        '<div><b>' + h(TICK_INFO[P.tick].ten) + '</b><p class="muted small">' + h(TICK_INFO[P.tick].moTa) + '</p></div></div>' +
        (P.next && isMe ? nextHtml(P.next) : '') + '</div>';
    } else if (P.next) {
      tickCard = '<div class="card pf-tickcard"><h3>Dấu tích</h3>' +
        (isMe ? '<p class="muted small">Chưa có tick. Đạt đủ các mốc dưới đây để nhận tick xanh bên cạnh tên.</p>' : '<p class="muted small">Chưa có danh hiệu.</p>') +
        (isMe ? nextHtml(P.next) : '') + '</div>';
    }
    function nextHtml(nx) {
      return '<div class="pf-next"><div class="pf-next-h">Tiến tới ' + tickHtml(nx.tick) + ' <b>' + h(TICK_INFO[nx.tick].ten) + '</b></div>' +
        nx.items.map(function (it) {
          var pc = Math.max(0, Math.min(100, it.cur / it.can * 100));
          return '<div class="pf-goal' + (it.ok ? ' ok' : '') + '"><div class="pf-goal-t"><span>' + h(it.ten) + '</span><span class="mono">' + String(it.cur).replace('.', ',') + (it.donVi || '') + ' / ' + it.can + (it.donVi || '') + '</span></div>' +
            '<div class="pf-goal-b"><span style="width:' + pc.toFixed(0) + '%"></span></div></div>';
        }).join('') + '</div>';
    }
    var co = P.badges.filter(function (b) { return b.co; }).length;
    var badgeCard = u.staff ? '' : '<div class="card"><div class="card-head"><h3>Huy hiệu</h3><span class="muted small mono">' + co + '/' + P.badges.length + '</span></div><div class="bdg-grid">' +
      P.badges.map(function (b) {
        return '<div class="bdg' + (b.co ? ' on' : '') + '" title="' + h(b.moTa + (b.co ? ' – đã đạt' : ' – ' + b.cur + '/' + b.can)) + '">' +
          '<span class="bdg-m"><svg viewBox="0 0 24 24" aria-hidden="true">' + BADGE_IC[b.id] + '</svg></span><span class="bdg-t">' + h(b.ten) + '</span>' +
          (!b.co && b.can > 1 ? '<span class="bdg-p"><span style="width:' + (b.cur / b.can * 100).toFixed(0) + '%"></span></span>' : '') + '</div>';
      }).join('') + '</div></div>';
    var dangCard = P.dangTop.length ? '<div class="card"><h3>Dạng toán thế mạnh</h3><ul class="pf-dang">' +
      P.dangTop.map(function (d) { return '<li><span>' + h(d.dang) + '</span><b class="mono">' + d.so + ' bài</b></li>'; }).join('') + '</ul></div>' : '';

    var composer = isMe && PF.tab === 'posts' ? '<div class="card composer">' +
      '<div class="cmp-row">' + avatarHtml(u.name, P.ho.avatar, 'md') +
        '<textarea id="cmp-text" class="input" rows="2" maxlength="2000" placeholder="Hôm nay bạn học được gì?">' + h(PF.text) + '</textarea></div>' +
      '<div class="cmp-files" id="cmp-files"></div>' +
      '<div class="cmp-bar"><button type="button" class="btn btn-sm btn-ghost" id="cmp-add">' + IC.anh + ' Ảnh / video</button>' +
        '<span class="muted small cmp-note">Mọi người trong trường xem được · tối đa 4 tệp, video ≤ 50 MB</span>' +
        '<button type="button" class="btn btn-sm btn-primary" id="cmp-go">Đăng</button></div>' +
      '<div id="cmp-err"></div></div>' : '';

    var feed = PF.tab === 'dh' ? dhTabHtml(P) : PF.tab === 'posts'
      ? (P.postsErr ? '<div class="warn-box">' + h(P.postsErr) + '</div>' : '') +
        (P.posts.length ? P.posts.map(function (p) { return postHtml(p, P); }).join('')
          : '<div class="card pf-empty">' + (isMe ? 'Bạn chưa đăng gì. Chia sẻ một lời giải hay, một khoảnh khắc ôn thi…' : h(u.name) + ' chưa có bài đăng nào.') + '</div>')
      : (allMedia.length ? '<div class="gal">' + allMedia.map(function (m, i) {
          return '<button type="button" class="gal-i" data-g="' + i + '" aria-label="Xem">' + (m.kind === 'video'
            ? '<video data-media="' + h(m.path) + '" preload="metadata" muted playsinline></video><span class="pg-play">' + IC.play + '</span>'
            : '<img alt="" loading="lazy" data-media="' + h(m.path) + '">') + '</button>';
        }).join('') + '</div>' : '<div class="card pf-empty">Chưa có ảnh hay video nào.</div>');

    V.innerHTML =
      '<div class="pf">' +
      '<section class="card flush pf-hero">' +
        '<div class="pf-cover' + (P.ho.cover ? ' has' : '') + '">' + (P.ho.cover ? '<img alt="" data-media="' + h(P.ho.cover) + '">' : '') +
          (isMe ? '<button type="button" class="pf-cover-btn" id="pf-cover">' + IC.cam + '<span>' + (P.ho.cover ? 'Đổi ảnh bìa' : 'Thêm ảnh bìa') + '</span></button>' : '') + '</div>' +
        '<div class="pf-id">' +
          '<div class="pf-av">' + avatarHtml(u.name, P.ho.avatar, 'xl', u.staff ? 'av-gold' : '') +
            (isMe ? '<button type="button" class="pf-av-btn" id="pf-av" title="Đổi ảnh đại diện" aria-label="Đổi ảnh đại diện">' + IC.cam + '</button>' : '') + '</div>' +
          '<div class="pf-name"><h1>' + nameHtml(u.name, { mau: P.ho.mau, tick: P.tick }, 'pf-nm') + '</h1>' +
            '<div class="pf-sub"><span class="mono">@' + h(u.username) + '</span><span>' + h(vai) + '</span>' + (since ? '<span>' + since + '</span>' : '') + '</div></div>' +
          (isMe ? '<div class="pf-act"><button type="button" class="btn btn-sm btn-primary" id="pf-edit">Chỉnh sửa hồ sơ</button><a class="btn btn-sm" href="#/tai-khoan">Mật khẩu</a></div>' : '') +
        '</div>' +
        dhHeroHtml(P) +
        (P.ho.bio ? '<p class="pf-bio">' + h(P.ho.bio) + '</p>' : isMe ? '<p class="pf-bio muted"><button type="button" class="linkish" id="pf-bio-add">+ Thêm vài dòng giới thiệu về bạn</button></p>' : '') +
        stats +
      '</section>' +
      '<div class="pf-grid">' +
        '<aside class="pf-side">' + tickCard + badgeCard + dangCard + '</aside>' +
        '<section class="pf-main">' +
          '<div class="pf-tabs" role="tablist"><button type="button" role="tab" data-tab="posts" class="' + (PF.tab === 'posts' ? 'on' : '') + '">Bài đăng <span>' + P.posts.length + '</span></button>' +
            '<button type="button" role="tab" data-tab="media" class="' + (PF.tab === 'media' ? 'on' : '') + '">Ảnh & video <span>' + allMedia.length + '</span></button>' +
            '<button type="button" role="tab" data-tab="dh" class="' + (PF.tab === 'dh' ? 'on' : '') + '">🏅 Danh hiệu <span>' + (P.danhHieu || []).filter(function (d) { return d.co; }).length + '/' + (P.danhHieu || []).length + '</span></button></div>' +
          composer + feed +
        '</section>' +
      '</div></div>';

    hydrateMedia(V);
    pfBind(P, allMedia);
    dhBind(P);
  }

  function pfBind(P, allMedia) {
    var rerender = function () { return viewProfile(P.user.id); };
    $$('.pf-tabs [data-tab]').forEach(function (b) { b.onclick = function () { PF.tab = b.getAttribute('data-tab'); rerender(); }; });
    // xem ảnh trong bài
    $$('.pg-i').forEach(function (b) {
      b.onclick = function () {
        var p = P.posts.find(function (x) { return String(x.id) === b.getAttribute('data-post'); });
        if (p) openViewer(p.media, +b.getAttribute('data-i'));
      };
    });
    $$('.gal-i').forEach(function (b) { b.onclick = function () { openViewer(allMedia, +b.getAttribute('data-g')); }; });
    // thích / xoá
    $$('.post').forEach(function (el) {
      var id = el.getAttribute('data-id');
      var p = P.posts.find(function (x) { return String(x.id) === id; });
      if (!p) return;
      var lk = el.querySelector('.like');
      lk.onclick = async function () {
        lk.disabled = true;
        try { await DB.likePost(p.id, !p.liked); await rerender(); }
        catch (e) { toast(e.message, 'err'); lk.disabled = false; }
      };
      var del = el.querySelector('.post-del');
      if (del) del.onclick = function () {
        confirmBox('Xoá bài đăng này?', p.mine ? 'Ảnh và video trong bài cũng bị xoá.' : 'Bạn đang xoá bài của học sinh với quyền giáo viên.', 'Xoá', async function () {
          await DB.deletePost(p.id); toast('Đã xoá bài đăng'); rerender();
        });
      };
    });
    if (!P.isMe) return;
    // ảnh đại diện / ảnh bìa
    async function changeImg(which) {
      var f = (await pickFiles('image/*'))[0];
      if (!f) return;
      toast('Đang tải ảnh lên…');
      try {
        var x = which === 'avatar' ? await prepImage(f, 480, true) : await prepImage(f, 1800, false);
        if (x.ext === 'gif') x = await prepImage(new File([x.blob], 'a.jpg', { type: 'image/jpeg' }), which === 'avatar' ? 480 : 1800, which === 'avatar');
        var path = await DB.uploadMedia(x.blob, x.ext);
        toast('Đang kiểm tra ảnh…');
        var kd;
        try { kd = await DB.kiemDuyetAnh(path); }
        catch (e1) { DB.removeMedia([path]).catch(function () {}); throw e1; }
        if (!kd || kd.an_toan !== true) {
          DB.removeMedia([path]).catch(function () {});
          toast((kd && kd.error) || 'Ảnh không phù hợp nên không được dùng.', 'err');
          return;
        }
        var o = { mau: P.ho.mauChon, bio: P.ho.bio, avatar: P.ho.avatar, cover: P.ho.cover }, old = o[which];
        o[which] = path;
        await DB.saveProfile(o);
        if (old) DB.removeMedia([old]).catch(function () {});
        toast(which === 'avatar' ? 'Đã đổi ảnh đại diện' : 'Đã đổi ảnh bìa', 'ok');
        rerender();
      } catch (e) { toast(e.message, 'err'); }
    }
    $('#pf-av').onclick = function () { changeImg('avatar'); };
    $('#pf-cover').onclick = function () { changeImg('cover'); };
    $('#pf-edit').onclick = function () { editProfile(P); };
    var ba = $('#pf-bio-add');
    if (ba) ba.onclick = function () { editProfile(P, true); };

    // soạn bài đăng
    var ta = $('#cmp-text');
    if (!ta) return;
    ta.oninput = function () { PF.text = ta.value; ta.style.height = 'auto'; ta.style.height = Math.min(320, ta.scrollHeight + 2) + 'px'; };
    function drawFiles() {
      $('#cmp-files').innerHTML = PF.files.map(function (f, i) {
        return '<div class="cmp-f">' + (f.kind === 'video' ? '<video src="' + f.url + '" muted playsinline></video><span class="pg-play">' + IC.play + '</span>' : '<img alt="" src="' + f.url + '">') +
          '<button type="button" class="cmp-rm" data-i="' + i + '" aria-label="Bỏ tệp">' + IC.x + '</button></div>';
      }).join('');
      $$('.cmp-rm').forEach(function (b) {
        b.onclick = function () { var f = PF.files.splice(+b.getAttribute('data-i'), 1)[0]; URL.revokeObjectURL(f.url); drawFiles(); };
      });
    }
    drawFiles();
    $('#cmp-add').onclick = async function () {
      var fs = await pickFiles('image/*,video/mp4,video/webm,video/quicktime', true), bad = [];
      fs.forEach(function (f) {
        var kind = /^video\//.test(f.type) ? 'video' : /^image\//.test(f.type) ? 'anh' : null;
        if (!kind) { bad.push(f.name + ': không phải ảnh/video'); return; }
        if (kind === 'video' && f.size > VIDEO_MAX) { bad.push(f.name + ': video quá 50 MB'); return; }
        if (PF.files.length >= 4) { bad.push('Tối đa 4 tệp mỗi bài'); return; }
        PF.files.push({ file: f, kind: kind, url: URL.createObjectURL(f) });
      });
      $('#cmp-err').innerHTML = bad.length ? '<div class="warn-box">' + h(bad.filter(function (x, i, a) { return a.indexOf(x) === i; }).join(' · ')) + '</div>' : '';
      drawFiles();
    };
    $('#cmp-go').onclick = async function () {
      if (PF.busy) return;
      var btn = $('#cmp-go'), up = [];
      if (!PF.text.trim() && !PF.files.length) { ta.focus(); return; }
      PF.busy = true; btn.disabled = true;
      try {
        for (var i = 0; i < PF.files.length; i++) {
          btn.textContent = PF.files.length > 1 ? 'Đang tải ' + (i + 1) + '/' + PF.files.length + '…' : 'Đang tải…';
          var f = PF.files[i];
          var x = f.kind === 'video' ? await prepVideo(f.file) : await prepImage(f.file, 1600, false);
          var path = await DB.uploadMedia(x.blob, x.ext);
          up.push({ path: path, kind: f.kind, w: x.w, h: x.h });
        }
        btn.textContent = 'Đang đăng…';
        await DB.createPost({ text: PF.text, media: up });
        PF.files.forEach(function (f) { URL.revokeObjectURL(f.url); });
        PF.text = ''; PF.files = [];
        toast('Đã đăng', 'ok');
        PF.busy = false;
        rerender();
      } catch (e) {
        if (up.length) DB.removeMedia(up.map(function (m) { return m.path; })).catch(function () {});
        PF.busy = false; btn.disabled = false; btn.textContent = 'Đăng';
        $('#cmp-err').innerHTML = '<div class="err-box">' + h(e.message) + '</div>';
      }
    };
  }

  // Hộp xác nhận nhỏ (thay cho confirm())
  function confirmBox(title, msg, okText, onOk) {
    var box = document.createElement('div');
    box.className = 'modal-bg';
    box.innerHTML = '<div class="modal modal-sm" role="dialog" aria-modal="true"><h2>' + h(title) + '</h2><p class="muted">' + h(msg) + '</p><div id="cf-err"></div>' +
      '<div class="actions"><button type="button" class="btn btn-danger" id="cf-ok">' + h(okText) + '</button><button type="button" class="btn" id="cf-no">Huỷ</button></div></div>';
    document.body.appendChild(box);
    function close() { box.remove(); }
    box.querySelector('#cf-no').onclick = close;
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('#cf-ok').onclick = async function () {
      this.disabled = true;
      try { await onOk(); close(); } catch (e) { this.disabled = false; box.querySelector('#cf-err').innerHTML = '<div class="err-box">' + h(e.message) + '</div>'; }
    };
    box.querySelector('#cf-ok').focus();
  }

  // Hộp chỉnh sửa hồ sơ: màu tên, giới thiệu, gỡ ảnh
  function editProfile(P, focusBio) {
    var st = { name: P.user.name, mau: P.ho.mauChon && P.mauList.some(function (c) { return c.id === P.ho.mauChon && c.mo; }) ? P.ho.mauChon : '', bio: P.ho.bio, avatar: P.ho.avatar, cover: P.ho.cover };
    var box = document.createElement('div');
    box.className = 'modal-bg';
    document.body.appendChild(box);
    document.body.classList.add('no-scroll');
    function close() { document.removeEventListener('keydown', key); box.remove(); document.body.classList.remove('no-scroll'); }
    function key(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    function draw() {
      box.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="ed-h">' +
        '<div class="modal-h"><h2 id="ed-h">Chỉnh sửa hồ sơ</h2><button type="button" class="icon-btn" id="ed-x" aria-label="Đóng">' + IC.x + '</button></div>' +
        '<div class="ed-preview">' + avatarHtml(st.name, st.avatar, 'md') + '<div class="ed-pv-name">' + nameHtml(st.name, { mau: st.mau, tick: P.tick }) + '</div></div>' +
        '<label class="lbl" for="ed-name">Họ và tên</label>' +
        '<input id="ed-name" class="input" maxlength="50" autocomplete="off" value="' + h(st.name) + '" placeholder="VD: Nguyễn Văn An">' +
        '<div class="ed-imgs"><button type="button" class="btn btn-sm" id="ed-av">📷 ' + (st.avatar ? 'Đổi' : 'Thêm') + ' ảnh đại diện</button><button type="button" class="btn btn-sm" id="ed-cv">🖼 ' + (st.cover ? 'Đổi' : 'Thêm') + ' ảnh bìa</button></div>' +
        '<div class="lbl">Màu tên</div><div class="sw-grid">' + P.mauList.map(function (c) {
          var lock = !c.mo;
          return '<button type="button" class="swc' + (st.mau === c.id ? ' on' : '') + (lock ? ' lock' : '') + '" data-mau="' + c.id + '"' + (lock ? ' disabled' : '') +
            ' title="' + h(MAU_TEN_TEN[c.id] + (lock ? ' – cần ' + TICK_INFO[c.can].ten.toLowerCase() + ' (tick ' + (c.can === 'vang' ? 'vàng' : 'xanh') + ')' : '')) + '">' +
            '<span class="swc-dot nmbg-' + (c.id || 'muc') + '"></span><span class="swc-t">' + h(MAU_TEN_TEN[c.id]) + '</span>' + (lock ? '<span class="swc-lock">' + IC.khoa + '</span>' : '') + '</button>';
        }).join('') + '</div>' +
        '<p class="muted small">Màu <b>Hoàng hôn</b> mở khi có tick xanh, <b>Vàng kim</b> mở khi có tick vàng.</p>' +
        '<label class="lbl" for="ed-bio">Giới thiệu <span class="muted" id="ed-cnt">' + st.bio.length + '/200</span></label>' +
        '<textarea id="ed-bio" class="input" rows="3" maxlength="200" placeholder="VD: Mê hình học, mục tiêu đỗ chuyên Toán 💪">' + h(st.bio) + '</textarea>' +
        '<div class="ed-imgs">' +
          (st.avatar ? '<button type="button" class="btn btn-sm" id="ed-rm-av">Gỡ ảnh đại diện</button>' : '') +
          (st.cover ? '<button type="button" class="btn btn-sm" id="ed-rm-cv">Gỡ ảnh bìa</button>' : '') + '</div>' +
        '<div id="ed-err"></div>' +
        '<div class="actions"><button type="button" class="btn btn-primary" id="ed-ok">Lưu</button><button type="button" class="btn" id="ed-no">Huỷ</button></div></div>';
      box.querySelector('#ed-x').onclick = close;
      box.querySelector('#ed-no').onclick = close;
      Array.prototype.forEach.call(box.querySelectorAll('.swc:not(.lock)'), function (b) {
        b.onclick = function () { st.bio = box.querySelector('#ed-bio').value; st.name = box.querySelector('#ed-name').value; st.mau = b.getAttribute('data-mau'); draw(); };
      });
      var bio = box.querySelector('#ed-bio');
      bio.oninput = function () { box.querySelector('#ed-cnt').textContent = bio.value.length + '/200'; };
      function viaPage(id) { return function () { close(); var b = document.getElementById(id); if (b) b.click(); }; }
      box.querySelector('#ed-av').onclick = viaPage('pf-av');
      box.querySelector('#ed-cv').onclick = viaPage('pf-cover');
      var ra = box.querySelector('#ed-rm-av'), rc = box.querySelector('#ed-rm-cv');
      if (ra) ra.onclick = function () { st.bio = bio.value; st.name = box.querySelector('#ed-name').value; st.avatar = ''; draw(); };
      if (rc) rc.onclick = function () { st.bio = bio.value; st.name = box.querySelector('#ed-name').value; st.cover = ''; draw(); };
      box.querySelector('#ed-ok').onclick = async function () {
        st.bio = bio.value; st.name = box.querySelector('#ed-name').value;
        this.disabled = true;
        try {
          if (st.name.trim() !== P.user.name && DB.setName) await DB.setName(st.name);
          await DB.saveProfile(st);
          var gone = [];
          if (P.ho.avatar && !st.avatar) gone.push(P.ho.avatar);
          if (P.ho.cover && !st.cover) gone.push(P.ho.cover);
          if (gone.length) DB.removeMedia(gone).catch(function () {});
          close(); toast('Đã lưu hồ sơ', 'ok'); viewProfile(P.user.id);
        } catch (e) { this.disabled = false; box.querySelector('#ed-err').innerHTML = '<div class="err-box">' + h(e.message) + '</div>'; }
      };
      hydrateMedia(box);
      if (focusBio) { bio.focus(); focusBio = false; }
    }
    draw();
  }

  // @19 Điều hướng và khởi động
  // Mỗi dòng gồm mẫu URL, hàm hiển thị và tiêu đề. Ví dụ, #/bai/T001 gọi viewProblem với id là T001.
  // route chọn dòng khớp đầu tiên. Tìm thêm ROUTES.splice để thấy các trang được chèn sau, như #/soan/anh.
  var ROUTES = [
    [/^#?\/?$/, viewHome, 'Trang chủ'],
    [/^#\/bai$/, viewList, 'Bài tập'],
    [/^#\/bai\/([A-Za-z0-9_-]+)$/, viewProblem, 'Bài'],
    [/^#\/luyen-hom-nay$/, function () { return On10Learning.today(V); }, 'Luyện hôm nay'],
    [/^#\/giao-vien\/nghien-cuu$/, function () { return On10Learning.research(V); }, 'Theo dõi thực nghiệm'],
    [/^#\/cuoc-thi$/, viewContests, 'Cuộc thi'],
    [/^#\/cuoc-thi\/moi$/, function () { return viewContestEdit(null); }, 'Tạo cuộc thi'],
    [/^#\/cuoc-thi\/([A-Za-z0-9_-]+)$/, viewContest, 'Cuộc thi'],
    [/^#\/cuoc-thi\/([A-Za-z0-9_-]+)\/sua$/, viewContestEdit, 'Sửa cuộc thi'],
    [/^#\/cuoc-thi\/([A-Za-z0-9_-]+)\/lam$/, viewTake, 'Đang thi'],
    [/^#\/cuoc-thi\/([A-Za-z0-9_-]+)\/phan-tich$/, viewAnalysis, 'Phân tích kết quả'],
    [/^#\/cuoc-thi\/([A-Za-z0-9_-]+)\/ket-qua\/([A-Za-z0-9_-]+)$/, viewResult, 'Kết quả'],
    [/^#\/nop$/, viewSubs, 'Bài nộp'],
    [/^#\/xep-hang$/, viewRank, 'Xếp hạng'],
    [/^#\/ho-so$/, function () { return viewProfile(null); }, 'Hồ sơ'],
    [/^#\/ho-so\/([A-Za-z0-9_-]+)$/, viewProfile, 'Hồ sơ'],
    [/^#\/dang-nhap$/, viewLogin, 'Đăng nhập'],
    [/^#\/thiet-lap$/, viewSetup, 'Thiết lập'],
    [/^#\/tai-khoan$/, viewAccount, 'Tài khoản'],
    [/^#\/giao-vien$/, viewManage, 'Giáo viên'],
    [/^#\/giao-vien\/lop$/, viewClasses, 'Lớp & học sinh'],
    [/^#\/giao-vien\/lop\/([A-Za-z0-9_-]+)$/, viewClass, 'Lớp'],
    [/^#\/giao-vien\/gv$/, viewTeachers, 'Giáo viên'],
    [/^#\/giao-vien\/to-chuc$/, viewOrg, 'Tổ chức & cơ sở'],
    [/^#\/thong-bao$/, viewNotifs, 'Thông báo'],
    [/^#\/dang-ky$/, viewRegister, 'Đăng ký'],
    [/^#\/giao-vien\/thong-ke$/, viewStats, 'Thống kê lớp'],
    [/^#\/soan$/, viewManage, 'Giáo viên'],
    [/^#\/soan\/moi$/, function () { return viewEditor(null); }, 'Bài mới'],
    [/^#\/soan\/nhieu$/, viewBulk, 'Nhập đề Word'],
    [/^#\/soan\/([A-Za-z0-9_-]+)$/, viewEditor, 'Sửa bài']
  ];

  var current = null;
  // Khi đổi trang, dừng đồng hồ cũ, lấy tài khoản, truyền các phần URL bắt được cho hàm hiển thị,
  // rồi cập nhật tiêu đề, thanh menu và ảnh. URL không khớp sẽ quay về trang chủ.
  async function route() {
    var hash = location.hash || '#/';
    closeMenu();
    for (var i = 0; i < ROUTES.length; i++) {
      var m = ROUTES[i][0].exec(hash);
      if (m) {
        var fn = ROUTES[i][1];
        var changed = current !== hash;
        current = hash;
        stopTimer();
        V.classList.remove('bleed');
        try { CUR_ME = await DB.me(); } catch (e) { CUR_ME = null; }
        try { await fn.apply(null, m.slice(1)); }
        catch (e) {
          console.error(e);
          V.innerHTML = '<div class="card err-box"><b>Có lỗi khi hiển thị trang</b><p>' + h(e.message) + '</p></div>';
        }
        document.title = (m[1] ? m[1] + ' · ' : '') + ROUTES[i][2] + ' · Ôn Toán 10';
        await drawHeader();
        hydrateMedia(V);
        if (changed) window.scrollTo(0, 0);
        return;
      }
    }
    go('#/');
  }

  DB.onChange = function () {
    // Tab khác vừa nộp bài / sửa đề: vẽ lại các trang chỉ đọc
    if (/^#\/(xep-hang|nop|bai|cuoc-thi|cuoc-thi\/[A-Za-z0-9_-]+|giao-vien\/thong-ke)?$|^#?\/?$/.test(location.hash || '#/')) route(); else drawHeader();
  };
  if (DB.mode === 'supabase') {
    document.getElementById('mode-note').parentNode.hidden = true;
  }
  // hashchange xử lý những lần đổi URL sau khi mở web. Lần đầu chạy tại lệnh route() cuối khối js/app.js.
  window.addEventListener('hashchange', route);
  setInterval(function () { if (!TIMER) drawHeader().catch(function () {}); }, 60000);
  window.addEventListener('load', function () {
    if (!window.katex) document.getElementById('katex-warn').hidden = false;
  });
  // ======================================================================
  // Tổ chức: tên, khẩu hiệu, logo, màu chủ đạo · các cơ sở · xếp lớp vào cơ sở
  // ======================================================================
  // @20 Tổ chức và cơ sở
  // applyOrgTheme áp màu của tổ chức. orgBrand cập nhật logo và tên trường trên thanh đầu trang.
  var ORG_PAL = {
    '': ['Vàng đồng', '#EBD3A0', '#C9A45E', '#94702F'], xanh: ['Xanh dương', '#CFE0FF', '#5B8DEF', '#2C56B0'], do: ['Đỏ', '#FFD2CC', '#E0614F', '#A8352A'],
    luc: ['Xanh lá', '#CDEFD9', '#4CAF7A', '#2B7A50'], tim: ['Tím', '#E6D9FF', '#9B74E0', '#6440A8'], cam: ['Cam', '#FFE0C2', '#F08A3C', '#B85C18'],
    ngoc: ['Ngọc', '#C8F1EA', '#2FB3A0', '#1D7A6D'], hong: ['Hồng', '#FFD6E6', '#E46B9C', '#A83A68']
  };
  function orgVars(k) { var p = ORG_PAL[k] || ORG_PAL['']; return '--o1:' + p[1] + ';--o2:' + p[2] + ';--o3:' + p[3]; }
  function applyOrgTheme(k) {
    var r = document.documentElement.style;
    ['--o1', '--o2', '--o3', '--gold', '--accent', '--gold-d'].forEach(function (v) { r.removeProperty(v); });
    var p = k && ORG_PAL[k];
    if (!p) return;
    r.setProperty('--o1', p[1]); r.setProperty('--o2', p[2]); r.setProperty('--o3', p[3]);
    r.setProperty('--gold', p[2]); r.setProperty('--accent', p[2]); r.setProperty('--gold-d', p[3]);
  }
  function orgInitials(t) { var w = String(t || '?').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); }
  function orgLogo(o, cls) {
    return '<span class="og-logo ' + (cls || '') + '">' + (o.logo ? '<img alt="" data-media="' + h(o.logo) + '">' : '<b>' + h(orgInitials(o.ten)) + '</b>') + '</span>';
  }
  // Logo và màu của tổ chức trên thanh trên cùng (chạy sau mỗi lần vẽ thanh trên)
  async function orgBrand() {
    var o = null;
    try { if (DB.orgInfo) o = await DB.orgInfo(); } catch (e) { o = null; }
    applyOrgTheme(o && o.mau);
    var lg = document.querySelector('.top .logo');
    if (!lg) return;
    var want = (o && o.logo) || '';
    if (lg.getAttribute('data-logo') === want) return;
    lg.setAttribute('data-logo', want);
    lg.classList.toggle('has-img', !!want);
    lg.innerHTML = want ? '<img alt="" data-media="' + h(want) + '">' : '10';
    if (want) hydrateMedia(lg.parentNode);
  }
  var drawHeaderBase = drawHeader;
  drawHeader = async function () { await drawHeaderBase(); await orgBrand(); };

  // thẻ lớp, nhóm theo cơ sở (trang Lớp & học sinh)
  function lopCard(l) {
    return '<a class="card ct-card lop-card" href="#/giao-vien/lop/' + h(l.id) + '">' +
      '<div class="eyebrow">' + (l.nienKhoa ? 'NĂM HỌC ' + h(l.nienKhoa) : 'LỚP') + '</div>' +
      '<h3 class="lop-ten">' + h(l.ten) + '</h3>' +
      '<div class="muted">' + l.soHs + ' học sinh</div>' +
      '<div class="muted small-line">GV: ' + (l.gv.length ? h(l.gv.join(', ')) : 'chưa phân công') + '</div>' +
      (l.soCho ? '<div class="p-meta"><span class="chip lv-mid">' + l.soCho + ' chờ duyệt</span></div>' : '') +
    '</a>';
  }
  function lopGroups(classes, org, noneCard) {
    if (!org.coSo.length) return '<div class="ct-grid">' + classes.map(lopCard).join('') + noneCard + '</div>';
    var groups = org.coSo.map(function (c) { return { c: c, ls: classes.filter(function (l) { return l.coSoId === c.id; }) }; });
    var rest = classes.filter(function (l) { return !l.coSoId || !org.coSo.some(function (c) { return c.id === l.coSoId; }); });
    return groups.filter(function (g) { return g.ls.length; }).map(function (g, i) {
      return '<section class="og-group" style="--d:' + i + '"><div class="og-group-h"><span class="og-pin" aria-hidden="true">📍</span><h2>' + h(g.c.ten) + '</h2><span class="muted">' + g.ls.length + ' lớp</span></div>' +
        '<div class="ct-grid">' + g.ls.map(lopCard).join('') + '</div></section>';
    }).join('') +
    (rest.length || noneCard ? '<section class="og-group"><div class="og-group-h"><span class="og-pin" aria-hidden="true">🗂</span><h2>Chưa thuộc cơ sở nào</h2>' +
      '<a class="th-link" href="#/giao-vien/to-chuc">Xếp vào cơ sở →</a></div><div class="ct-grid">' + rest.map(lopCard).join('') + noneCard + '</div></section>' : '');
  }

  // viewOrg quản lý thông tin trường, cơ sở và việc xếp lớp vào từng cơ sở qua các hàm DB.
  async function viewOrg() {
    var me = await gvOnly();
    if (!me) return;
    var o = await DB.orgInfo(), all = await DB.listClasses();
    var mine = all.filter(function (l) { return l.quanLy; });
    var draft = { ten: o.ten, khauHieu: o.khauHieu, logo: o.logo, mau: o.mau }, uploaded = [], busy = false;
    var soLop = all.length, soHs = all.reduce(function (s, l) { return s + (l.soHs || 0); }, 0);
    var sysOrgs = null;
    if (DB.mode === 'supabase' && DB.listOrgs) { try { sysOrgs = await DB.listOrgs(); } catch (e) { sysOrgs = null; } }   // chỉ chủ hệ thống mới có
    V.innerHTML =
      teacherHead('org', o.ten) +
      (DB.mode === 'supabase' && !o.ready ? '<div class="og-warn"><b>Máy chủ chưa có phần “Tổ chức & cơ sở”.</b> Admin mở Supabase → SQL Editor, dán và chạy file <code>Supabase_cap_nhat_On10.sql</code> một lần, rồi tải lại trang. Trước khi chạy, các nút lưu bên dưới sẽ báo lỗi.</div>' : '') +
      '<div class="og">' +
        // ---- hồ sơ tổ chức ----
        '<section class="og-card og-profile">' +
          '<div class="og-prev" id="og-prev" style="' + orgVars(draft.mau) + '">' +
            '<i class="og-prev-glow" aria-hidden="true"></i><i class="og-prev-ring" aria-hidden="true"></i>' +
            '<div id="og-prev-logo">' + orgLogo(draft, 'xl') + '</div>' +
            '<div class="og-prev-t"><div class="og-prev-k">Xem trước</div><h2 id="og-prev-ten">' + h(draft.ten || 'Tên tổ chức') + '</h2>' +
              '<p id="og-prev-kh"' + (draft.khauHieu ? '' : ' hidden') + '>' + h(draft.khauHieu) + '</p>' +
              '<div class="og-prev-chips"><span><b>' + o.coSo.length + '</b> cơ sở</span><span><b>' + soLop + '</b> lớp</span><span><b>' + soHs + '</b> học sinh</span></div></div>' +
          '</div>' +
          '<form id="og-f" class="og-form" autocomplete="off">' +
            '<label class="lbl" for="og-ten">Tên trường / trung tâm</label><input id="og-ten" class="input" maxlength="80" value="' + h(draft.ten) + '" placeholder="VD: Hệ thống Giáo dục IMA Việt Nam">' +
            '<label class="lbl" for="og-kh">Khẩu hiệu / giới thiệu ngắn <span class="muted">(tuỳ chọn)</span></label><input id="og-kh" class="input" maxlength="140" value="' + h(draft.khauHieu) + '" placeholder="VD: Học thật – Thi thật – Đỗ thật">' +
            '<div class="lbl">Logo</div><div class="og-logo-row"><div id="og-logo-cur">' + orgLogo(draft, 'md') + '</div>' +
              '<button type="button" class="btn" id="og-up">Chọn ảnh logo</button><button type="button" class="btn btn-ghost" id="og-rm"' + (draft.logo ? '' : ' hidden') + '>Bỏ logo</button>' +
              '<span class="muted small og-hint">PNG/JPG vuông, nền trong suốt càng đẹp</span></div><div id="og-st" role="status"></div>' +
            '<div class="lbl">Màu chủ đạo</div><div class="og-sw" role="radiogroup" aria-label="Màu chủ đạo">' + Object.keys(ORG_PAL).map(function (k) {
              var p = ORG_PAL[k];
              return '<button type="button" role="radio" data-mau="' + k + '" aria-checked="' + (draft.mau === k) + '" title="' + p[0] + '" style="background:linear-gradient(135deg,' + p[1] + ',' + p[2] + ' 55%,' + p[3] + ')"><span>' + p[0] + '</span></button>';
            }).join('') + '</div>' +
            '<div class="actions"><button type="submit" class="btn btn-primary" id="og-save">Lưu thông tin tổ chức</button><span class="muted small" id="og-dirty"></span></div>' +
          '</form>' +
        '</section>' +

        // ---- cơ sở ----
        '<section class="og-card og-coso">' +
          '<div class="og-h"><div><div class="og-k">Hệ thống</div><h2>Các cơ sở</h2></div><span class="og-count">' + o.coSo.length + '</span></div>' +
          '<form class="og-add" id="og-add"><input class="input" id="og-cs-ten" maxlength="60" placeholder="Tên cơ sở mới – VD: Cơ sở Vinh"><button type="submit" class="btn btn-primary">+ Tạo cơ sở</button></form>' +
          (o.coSo.length ? '<div class="og-list">' + o.coSo.map(function (c, i) {
            var ls = all.filter(function (l) { return l.coSoId === c.id; });
            return '<div class="og-cs" style="--d:' + i + '" data-id="' + h(c.id) + '">' +
              '<span class="og-cs-ico" aria-hidden="true">' + h(orgInitials(c.ten)) + '</span>' +
              '<div class="og-cs-m"><b class="og-cs-ten">' + h(c.ten) + '</b><span>' + c.soLop + ' lớp · ' + c.soHs + ' học sinh</span>' +
                (ls.length ? '<div class="og-cs-lops">' + ls.map(function (l) { return '<a class="chip" href="#/giao-vien/lop/' + h(l.id) + '">' + h(l.ten) + '</a>'; }).join('') + '</div>' : '') + '</div>' +
              '<div class="og-cs-act"><button type="button" class="btn btn-sm og-rename">Đổi tên</button><button type="button" class="btn btn-sm btn-ghost og-del" aria-label="Xoá cơ sở ' + h(c.ten) + '">Xoá</button></div>' +
            '</div>';
          }).join('') + '</div>'
            : '<div class="og-empty"><span aria-hidden="true">🏫</span><b>Chưa có cơ sở nào</b><p>Tạo cơ sở khi trường/trung tâm có nhiều điểm học. Mỗi lớp sẽ thuộc một cơ sở, bạn lọc và quản lý theo từng nơi.</p></div>') +
        '</section>' +

        // ---- xếp lớp ----
        '<section class="og-card og-assign">' +
          '<div class="og-h"><div><div class="og-k">Phân bổ</div><h2>Xếp lớp vào cơ sở</h2></div></div>' +
          (!o.coSo.length ? '<p class="muted">Tạo ít nhất một cơ sở để xếp lớp.</p>'
            : !mine.length ? '<p class="muted">Bạn chưa quản lý lớp nào.</p>'
            : '<div class="og-rows">' + mine.map(function (l, i) {
              return '<div class="og-row" style="--d:' + i + '"><span class="og-row-ten"><b>' + h(l.ten) + '</b><span class="muted small">' + l.soHs + ' HS</span></span>' +
                '<select class="input og-pick" data-lop="' + h(l.id) + '" aria-label="Cơ sở của lớp ' + h(l.ten) + '"><option value="">— Chưa thuộc cơ sở —</option>' +
                o.coSo.map(function (c) { return '<option value="' + h(c.id) + '"' + (l.coSoId === c.id ? ' selected' : '') + '>' + h(c.ten) + '</option>'; }).join('') + '</select></div>';
            }).join('') + '</div>') +
        '</section>' +
        (sysOrgs ? '<section class="og-card og-sys">' +
          '<div class="og-h"><div><div class="og-k">Chủ hệ thống</div><h2>Tất cả trường / trung tâm</h2></div><span class="og-count">' + sysOrgs.length + '</span></div>' +
           '<p class="muted small">Tạo tổ chức và cấp tài khoản admin riêng; mỗi admin chỉ quản lý tổ chức của mình.</p>' +
          '<form id="og-create-org" class="og-form" autocomplete="off"><h3>+ Tạo tổ chức mới</h3>' +
          '<label class="lbl" for="og-new-ten">Tên tổ chức</label><input required class="input" id="og-new-ten" maxlength="80">' +
          '<label class="lbl" for="og-new-name">Họ tên admin tổ chức</label><input required class="input" id="og-new-name" maxlength="40">' +
          '<label class="lbl" for="og-new-user">Tên đăng nhập</label><input required class="input" id="og-new-user" maxlength="24" autocapitalize="none">' +
          '<label class="lbl" for="og-new-pass">Mật khẩu ban đầu</label><input required class="input" id="og-new-pass" type="password" minlength="8" autocomplete="new-password">' +
          '<div class="actions"><button class="btn btn-primary" type="submit">Tạo tổ chức và admin</button></div></form>' +
          '<div class="og-list">' + sysOrgs.map(function (t, i) {
            return '<div class="og-cs og-sysrow" style="--d:' + i + '" data-id="' + h(t.id) + '">' +
              '<span class="og-cs-ico" aria-hidden="true">' + h(orgInitials(t.ten)) + '</span>' +
              '<div class="og-cs-m"><b class="og-cs-ten">' + h(t.ten) + (t.cua_toi ? ' <span class="chip">Của bạn</span>' : '') + (t.xac_minh === false ? ' <span class="chip og-unv" title="Học sinh tự gõ tên trường này khi đăng ký – kiểm tra có thật không">⚠️ Chưa xác minh</span>' : '') + '</b>' +
                '<span>' + (t.so_gv || 0) + ' giáo viên · ' + (t.so_hs || 0) + ' học sinh' + (t.admin ? ' · Admin: ' + h(t.admin) : '') + '</span></div>' +
              '<div class="og-cs-act">' + (t.xac_minh === false ? '<button type="button" class="btn btn-sm btn-primary og-sys-ok">✓ Xác minh</button>' : '') + '<button type="button" class="btn btn-sm og-sys-rename">Đổi tên</button>' +
                (t.cua_toi ? '' : '<button type="button" class="btn btn-sm btn-ghost og-sys-del" aria-label="Xoá tổ chức ' + h(t.ten) + '">Xoá</button>') + '</div>' +
            '</div>';
          }).join('') + '</div>' +
        '</section>' : '') +
      '</div>';

    var createOrgForm = $('#og-create-org');
    if (createOrgForm) createOrgForm.onsubmit = async function (e) {
      e.preventDefault();
      var btn = createOrgForm.querySelector('button'); btn.disabled = true;
      try {
        await DB.createOrg({ ten: $('#og-new-ten').value, name: $('#og-new-name').value, username: $('#og-new-user').value, pass: $('#og-new-pass').value });
        createOrgForm.reset(); toast('Đã tạo tổ chức và tài khoản admin', 'ok'); await viewOrg();
      } catch (err) { toast(err.message, 'err'); }
      finally { btn.disabled = false; }
    };
    $$('.og-sysrow').forEach(function (row) {
      var id = row.getAttribute('data-id'), t = sysOrgs.find(function (x) { return x.id === id; });
      row.querySelector('.og-sys-rename').onclick = function () {
        var m = row.querySelector('.og-cs-m b');
        m.outerHTML = '<form class="og-inline"><input class="input" maxlength="80" value="' + h(t.ten) + '" aria-label="Tên mới của tổ chức"><button class="btn btn-sm btn-primary">Lưu</button><button type="button" class="btn btn-sm og-x">Huỷ</button></form>';
        var fm = row.querySelector('.og-inline'), inp = fm.querySelector('input');
        inp.focus(); inp.select();
        fm.querySelector('.og-x').onclick = function () { viewOrg(); };
        fm.onsubmit = async function (ev) {
          ev.preventDefault();
          try { await DB.renameOrg(id, inp.value); toast('Đã đổi tên tổ chức', 'ok'); if (t.cua_toi) await drawHeader(); viewOrg(); }
          catch (err) { toast(err.message, 'err'); }
        };
      };
      var okb = row.querySelector('.og-sys-ok');
      if (okb) okb.onclick = async function () {
        try { await DB.verifyOrg(id); toast('Đã xác minh ' + t.ten, 'ok'); viewOrg(); } catch (err) { toast(err.message, 'err'); }
      };
      var del = row.querySelector('.og-sys-del');
      if (del) del.onclick = async function () {
        var ok = prompt('XOÁ VĨNH VIỄN “' + t.ten + '”?\n\nMọi tài khoản (' + (t.so_gv || 0) + ' giáo viên, ' + (t.so_hs || 0) + ' học sinh), lớp, bài, cuộc thi và bài làm của tổ chức này sẽ bị xoá, không khôi phục được.\n\nGõ đúng tên tổ chức để xác nhận:');
        if (ok == null) return;
        try { await DB.deleteOrg(id, ok); toast('Đã xoá ' + t.ten, 'ok'); viewOrg(); }
        catch (err) { toast(err.message, 'err'); }
      };
    });

    function prev() {
      var p = $('#og-prev');
      p.setAttribute('style', orgVars(draft.mau));
      $('#og-prev-ten').textContent = draft.ten.trim() || 'Tên tổ chức';
      var kh = $('#og-prev-kh'); kh.textContent = draft.khauHieu; kh.hidden = !draft.khauHieu.trim();
      $('#og-prev-logo').innerHTML = orgLogo(draft, 'xl'); $('#og-logo-cur').innerHTML = orgLogo(draft, 'md');
      $('#og-rm').hidden = !draft.logo;
      $$('[data-mau]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-mau') === draft.mau)); });
      var dirty = draft.ten !== o.ten || draft.khauHieu !== o.khauHieu || draft.logo !== o.logo || draft.mau !== o.mau;
      $('#og-dirty').textContent = dirty ? 'Có thay đổi chưa lưu' : '';
      hydrateMedia(V);
    }
    $('#og-ten').oninput = function (e) { draft.ten = e.target.value; prev(); };
    $('#og-kh').oninput = function (e) { draft.khauHieu = e.target.value; prev(); };
    $$('[data-mau]').forEach(function (b) { b.onclick = function () { draft.mau = b.getAttribute('data-mau'); prev(); }; });
    $('#og-rm').onclick = function () { draft.logo = ''; prev(); };
    $('#og-up').onclick = async function () {
      if (busy) return;
      var f = (await pickFiles('image/png,image/jpeg,image/webp,image/gif', false))[0];
      if (!f) return;
      busy = true; $('#og-st').innerHTML = '<p class="muted small">Đang tải logo lên…</p>';
      try {
        var x = await prepImage(f, 512);
        var path = await DB.uploadMedia(x.blob, x.ext);
        uploaded.push(path); draft.logo = path;
        $('#og-st').innerHTML = '<p class="ok small">✓ Đã tải logo. Bấm “Lưu thông tin tổ chức” để giữ.</p>';
        prev();
      } catch (e) { $('#og-st').innerHTML = '<p class="err-box">' + h(e.message) + '</p>'; }
      finally { busy = false; }
    };
    $('#og-f').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (busy) return;
      var btn = $('#og-save'); btn.disabled = true;
      try {
        await DB.saveOrg(draft);
        var gone = uploaded.filter(function (p) { return p !== draft.logo; });
        if (o.logo && o.logo !== draft.logo) gone.push(o.logo);
        if (gone.length && DB.removeMedia) DB.removeMedia(gone).catch(function () {});
        toast('Đã lưu thông tin tổ chức', 'ok');
        await drawHeader();
        viewOrg();
      } catch (err) { btn.disabled = false; toast(err.message, 'err'); }
    });
    $('#og-add').addEventListener('submit', async function (e) {
      e.preventDefault();
      try { await DB.saveCoSo({ ten: $('#og-cs-ten').value }); toast('Đã tạo cơ sở', 'ok'); viewOrg(); }
      catch (err) { toast(err.message, 'err'); }
    });
    $$('.og-coso .og-cs').forEach(function (row) {
      var id = row.getAttribute('data-id'), c = o.coSo.find(function (x) { return x.id === id; });
      row.querySelector('.og-rename').onclick = function () {
        var m = row.querySelector('.og-cs-m b');
        m.outerHTML = '<form class="og-inline"><input class="input" maxlength="60" value="' + h(c.ten) + '" aria-label="Tên mới của cơ sở"><button class="btn btn-sm btn-primary">Lưu</button><button type="button" class="btn btn-sm og-x">Huỷ</button></form>';
        var fm = row.querySelector('.og-inline'), inp = fm.querySelector('input');
        inp.focus(); inp.select();
        fm.querySelector('.og-x').onclick = function () { viewOrg(); };
        fm.onsubmit = async function (ev) {
          ev.preventDefault();
          try { await DB.saveCoSo({ id: id, ten: inp.value }); toast('Đã đổi tên cơ sở', 'ok'); viewOrg(); }
          catch (err) { toast(err.message, 'err'); }
        };
      };
      row.querySelector('.og-del').onclick = async function () {
        if (!confirm('Xoá cơ sở “' + c.ten + '”? ' + (c.soLop ? c.soLop + ' lớp của cơ sở này sẽ chuyển về “Chưa thuộc cơ sở”, không mất học sinh hay bài làm.' : ''))) return;
        try { await DB.deleteCoSo(id); toast('Đã xoá cơ sở', 'ok'); viewOrg(); }
        catch (err) { toast(err.message, 'err'); }
      };
    });
    $$('.og-pick').forEach(function (s) {
      s.onchange = async function () {
        s.disabled = true;
        try { await DB.setClassCoSo(s.getAttribute('data-lop'), s.value); toast('Đã xếp lớp', 'ok'); viewOrg(); }
        catch (err) { s.disabled = false; toast(err.message, 'err'); }
      };
    });
    hydrateMedia(V);
  }

  // ======================================================================
  // Lớp trang trí cho các trang Bài tập, Cuộc thi, Bài nộp, Xếp hạng, Giáo viên:
  // biến phần đầu trang thành banner động, thêm hiệu ứng nghiêng/ánh sáng cho thẻ.
  // Chỉ thêm phần trang trí, không đổi nội dung hay cách các trang xử lý.
  // ======================================================================
  var PG_ICO = {
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 12h5"/>',
    clock: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2.5M9.5 2.5h5M19 6l1.5-1.5"/>',
    inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1.5 3h5L16 13h5"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5v4h-5z"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>'
  };
  var PG = {
    bai: { re: /^#\/bai$/, kick: 'Luyện theo dạng · chấm ngay khi nộp', ico: 'book', fx: 'stars' },
    thi: { re: /^#\/cuoc-thi$/, kick: 'Phòng thi trực tuyến', ico: 'clock', fx: 'stars' },
    nop: { re: /^#\/nop$/, kick: 'Lịch sử nộp bài', ico: 'inbox', fx: 'bubbles' },
    rank: { re: /^#\/xep-hang$/, kick: 'Vinh danh người chăm chỉ', ico: 'trophy', fx: 'stars' },
    gv: { re: /^#\/(giao-vien(\/(lop|gv|thong-ke|to-chuc)(\/[A-Za-z0-9_-]+)?)?|soan)$/, kick: 'Khu vực giáo viên', ico: 'cap', fx: 'stars' }
  };
  // pgSkin đọc URL rồi gắn data-pg cho vùng nội dung. Tìm [data-pg] trong CSS để đổi kiểu trang danh sách.
  function pgSkin() {
    var hash = location.hash || '#/', key = null;
    Object.keys(PG).forEach(function (k) { if (!key && PG[k].re.test(hash)) key = k; });
    if (!key) { V.removeAttribute('data-pg'); return; }
    V.setAttribute('data-pg', key);
    var head = V.querySelector('.page-head');
    if (!head || head.classList.contains('pg-hero')) return;
    var c = PG[key];
    head.classList.add('pg-hero');
    var sky = document.createElement('div');
    sky.className = 'pg-sky'; sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<i class="pg-blob b1"></i><i class="pg-blob b2"></i><div class="pg-grid"></div>' + tbFx(c.fx, 24) +
      '<svg class="pg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' + PG_ICO[c.ico] + '</svg>';
    head.insertBefore(sky, head.firstChild);
    var kick = document.createElement('div');
    kick.className = 'pg-kick'; kick.innerHTML = '<span class="pg-dot"></span>' + h(c.kick);
    head.insertBefore(kick, sky.nextSibling);
    var lead = head.nextElementSibling;
    if (lead && lead.classList.contains('lead')) { lead.classList.add('pg-lead'); head.appendChild(lead); }
  }
  new MutationObserver(function () { pgSkin(); }).observe(V, { childList: true });
  // thẻ nghiêng nhẹ và có đốm sáng theo con trỏ
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    V.addEventListener('mousemove', function (e) {
      var el = e.target.closest && e.target.closest('[data-pg] .ct-card, [data-pg] .lop-card, [data-pg] .sb-tile, [data-pg] .pd-col');
      if (!el) return;
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      el.style.setProperty('--tx', ((y - 0.5) * -6).toFixed(2) + 'deg'); el.style.setProperty('--ty', ((x - 0.5) * 8).toFixed(2) + 'deg');
    });
    V.addEventListener('mouseout', function (e) {
      var el = e.target.closest && e.target.closest('.ct-card, .lop-card, .sb-tile, .pd-col');
      if (el && !el.contains(e.relatedTarget)) { el.style.removeProperty('--tx'); el.style.removeProperty('--ty'); }
    });
  }

  // Bục vinh danh 3 hạng đầu (trang Xếp hạng)
  function podium(rows) {
    var top = rows.slice(0, 3);
    if (!top.length || !top[0].solved) return '';
    return '<section class="pd" aria-label="Ba hạng đầu">' + tbFx('confetti', 34) + '<i class="pd-beam l" aria-hidden="true"></i><i class="pd-beam r" aria-hidden="true"></i><div class="pd-row">' +
      [1, 0, 2].map(function (i) {
        var r = top[i];
        if (!r) return '<div class="pd-col pd-empty"></div>';
        return '<div class="pd-col pd-' + (i + 1) + '">' + (i === 0 ? '<span class="pd-crown" aria-hidden="true">👑</span>' : '') +
          '<div class="pd-av">' + profLink(r.userId, avatarHtml(r.name, r.decor && r.decor.avatar, 'xl')) + '</div>' +
          '<div class="pd-name">' + profLink(r.userId, nameHtml(r.name, r.decor)) + (r.isMe ? ' <span class="chip chip-tag">bạn</span>' : '') + '</div>' +
          '<div class="pd-score"><b data-count="' + r.solved + '">' + r.solved + '</b> bài đã giải</div>' +
          '<div class="pd-step"><span>' + (i + 1) + '</span></div></div>';
      }).join('') + '</div></section>';
  }
  // Dải tóm tắt (trang Bài nộp)
  function subsSummary(subs) {
    var nAc = subs.filter(function (s) { return s.verdict === 'AC'; }).length, nWa = subs.length - nAc;
    var rate = subs.length ? Math.round(nAc / subs.length * 100) : 0, pids = {};
    subs.forEach(function (s) { pids[s.pid] = 1; });
    function tile(cls, ico, label, v, i) {
      return '<div class="sb-tile ' + cls + '" style="--d:' + i + '"><span class="sb-ico" aria-hidden="true">' + ico + '</span><span class="sb-l">' + label + '</span><b data-count="' + v + '">' + v + '</b></div>';
    }
    return '<div class="sb-sum">' +
      '<div class="sb-tile sb-pie" style="--d:0">' + stDonut(subs.length ? [{ ten: 'Đúng', mau: '#3F8C62', v: nAc }, { ten: 'Chưa đúng', mau: '#C4564B', v: nWa }] : [],
        '<b class="stx-big"><i class="th-ring-n" data-count="' + rate + '">' + rate + '</i>%</b><span>lượt đúng</span>', 'Tỉ lệ lượt nộp đúng ' + rate + '%') + '</div>' +
      tile('t-all', '⇪', 'Tổng lượt nộp', subs.length, 1) + tile('t-ok', '✓', 'Đúng', nAc, 2) + tile('t-wa', '✕', 'Chưa đúng', nWa, 3) + tile('t-p', '#', 'Bài khác nhau', Object.keys(pids).length, 4) +
    '</div>';
  }

  // ======================================================================
  // @21 Hiệu ứng, mẹo và phím tắt
  // fxInit dựng nền động. fxPick đọc mức hiệu ứng đã lưu hoặc gọi fxAuto, fxProbe đo tốc độ khung hình.
  // ======================================================================
  var FX_KEY = 'on10.fx.v2', FX_NAME = { full: 'Đầy đủ', lite: 'Nhẹ', off: 'Tắt' };
  var FX = { level: 'full', raf: 0, cv: null, ctx: null, pts: [], mx: -9999, my: -9999, d: 1, col: [180, 147, 92], tick: 0, lastSpark: 0, sx: 0, sy: 0, sparks: 0, hash: null };
  // Mức hiệu ứng: người dùng tự chọn (nút góc trái) > tự nhận biết cấu hình máy
  function fxAuto() {
    var n = navigator, mem = n.deviceMemory || 8, cpu = n.hardwareConcurrency || 8;
    var save = n.connection && n.connection.saveData, coarse = matchMedia('(pointer: coarse)').matches;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || save || mem <= 2 || cpu <= 2) return 'off';
    if (mem <= 4 || cpu <= 4 || coarse || innerWidth < 900) return 'lite';
    return 'full';
  }
  function fxPick() {
    try { localStorage.removeItem('on10.fx.v1'); var v = localStorage.getItem(FX_KEY); if (FX_NAME[v]) { FX.manual = true; return v; } } catch (e) { /* */ }
    return fxAuto();
  }
  // Đo tốc độ khung hình vài giây đầu: máy chậm thì tự hạ mức (chỉ khi người dùng chưa tự chọn)
  function fxProbe() {
    if (FX.manual || FX.level === 'off') return;
    var ts = [], last = 0;
    function f(t) {
      if (document.hidden) { setTimeout(fxProbe, 2000); return; }
      if (last) ts.push(t - last);
      last = t;
      if (ts.length < 70) { requestAnimationFrame(f); return; }
      ts.sort(function (a, b) { return a - b; });
      var med = ts[ts.length >> 1], slow = ts[Math.floor(ts.length * 0.9)];
      var next = FX.level === 'full' && (med > 24 || slow > 45) ? 'lite' : FX.level === 'lite' && (med > 30 || slow > 60) ? 'off' : '';
      if (next) { FX.level = next; fxApply(); setTimeout(fxProbe, 1500); }
    }
    setTimeout(function () { requestAnimationFrame(f); }, 1200);
  }
  function fxSet(v) {
    FX.level = v; FX.manual = true;
    try { localStorage.setItem(FX_KEY, v); } catch (e) { /* */ }
    fxApply();
    if (typeof toast === 'function') toast('Hiệu ứng: ' + FX_NAME[v] + (v === 'off' ? ' – web chạy nhẹ nhất' : ''), 'ok');
  }
  function fxTog() {
    var b = document.getElementById('fx-tog');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'fx-tog';
      b.onclick = function () { fxSet({ full: 'lite', lite: 'off', off: 'full' }[FX.level]); };
      document.body.appendChild(b);
    }
    b.innerHTML = '<span class="fx-tog-i" aria-hidden="true">✦</span>Hiệu ứng: <b>' + FX_NAME[FX.level] + '</b>';
    b.title = 'Bấm để đổi mức hiệu ứng (Đầy đủ → Nhẹ → Tắt). Máy yếu nên chọn Nhẹ hoặc Tắt.';
    b.setAttribute('aria-label', 'Mức hiệu ứng: ' + FX_NAME[FX.level] + '. Bấm để đổi.');
  }
  function fxColor() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim(), m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) FX.col = [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); });
  }
  function fxInit() {
    FX.level = fxPick();
    var SYM = ['π', '√x', 'Δ', '∞', '∑', '∫', 'x²', 'θ', '≈', '≠', 'α', 'β', '%', '÷', '±', '∠', '⊥', '∥', 'y = ax²', 'a² + b² = c²', 'sin α', '(O; R)', 'x₁ + x₂', '⌒AB'];
    var bg = document.createElement('div');
    bg.id = 'fxbg'; bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = '<i class="fxb b1"></i><i class="fxb b2"></i><i class="fxb b3"></i><i class="fxb b4"></i><div class="fx-grid"></div><canvas id="fx-cv"></canvas>' +
      '<div class="fx-sym">' + SYM.map(function (s, i) {
        return '<span style="left:' + ((i * 41 + 7) % 96) + '%;--dur:' + (22 + (i * 7) % 18) + 's;--del:-' + ((i * 13) % 34) + 's;--sz:' + (15 + (i * 5) % 22) + 'px;--rot:' + ((i % 2 ? 1 : -1) * (20 + (i * 17) % 70)) + 'deg">' + s + '</span>';
      }).join('') + '</div><div class="fx-spot"></div>';
    document.body.insertBefore(bg, document.body.firstChild);
    var bar = document.createElement('div'); bar.id = 'fx-prog'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
    FX.cv = bg.querySelector('#fx-cv'); FX.ctx = FX.cv.getContext('2d');
    addEventListener('resize', fxSize); fxSize();
    addEventListener('scroll', fxScroll, { passive: true }); fxScroll();
    addEventListener('pointermove', fxMove, { passive: true });
    document.addEventListener('pointerleave', function () { FX.mx = FX.my = -9999; });
    document.addEventListener('visibilitychange', fxLoop);
    document.addEventListener('pointerdown', fxRipple, true);
    // hiệu ứng vào trang khi đổi trang
    new MutationObserver(function () {
      if (location.hash === FX.hash) return;
      FX.hash = location.hash;
      V.classList.remove('fx-enter'); void V.offsetWidth; V.classList.add('fx-enter');
    }).observe(V, { childList: true });
    V.addEventListener('animationend', function (e) { if (e.target === V) V.classList.remove('fx-enter'); });
    fxApply();
    fxProbe();
  }
  function fxApply() {
    var c = document.documentElement.classList;
    c.remove('fx-full', 'fx-lite', 'fx-off'); c.add('fx-' + FX.level);
    fxColor(); fxLoop(); fxTog();
  }
  function fxSize() {
    var w = innerWidth, hh = innerHeight, d = Math.min(devicePixelRatio || 1, 1.5);
    FX.d = d; FX.cv.width = Math.round(w * d); FX.cv.height = Math.round(hh * d);
    var n = Math.min(60, Math.max(20, Math.round(w * hh / 22000)));
    FX.pts = [];
    for (var i = 0; i < n; i++) FX.pts.push({ x: Math.random() * w, y: Math.random() * hh, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: 1 + Math.random() * 1.8 });
  }
  function fxLoop() {
    cancelAnimationFrame(FX.raf); FX.raf = 0;
    FX.ctx.clearRect(0, 0, FX.cv.width, FX.cv.height);
    if (FX.level !== 'full' || document.hidden) return;
    var last = 0;
    function step(t) { FX.raf = requestAnimationFrame(step); if (t - last < 33) return; last = t; fxDraw(); }
    FX.raf = requestAnimationFrame(step);
  }
  function fxDraw() {
    var c = FX.ctx, d = FX.d, w = innerWidth, hh = innerHeight, p = FX.pts, col = FX.col.join(','), i, j;
    if (++FX.tick % 90 === 0) fxColor();
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, hh);
    for (i = 0; i < p.length; i++) {
      var a = p[i], dx = a.x - FX.mx, dy = a.y - FX.my, dm = dx * dx + dy * dy;
      if (dm < 22500 && dm > 1) { var f = 0.6 / Math.sqrt(dm); a.vx += dx * f * 0.02; a.vy += dy * f * 0.02; }   // né nhẹ con trỏ
      a.vx = Math.max(-0.8, Math.min(0.8, a.vx * 0.995)); a.vy = Math.max(-0.8, Math.min(0.8, a.vy * 0.995));
      a.x += a.vx; a.y += a.vy;
      if (a.x < -20) a.x = w + 20; else if (a.x > w + 20) a.x = -20;
      if (a.y < -20) a.y = hh + 20; else if (a.y > hh + 20) a.y = -20;
    }
    c.lineWidth = 1;
    for (i = 0; i < p.length; i++) {
      for (j = i + 1; j < p.length; j++) {
        var ex = p[i].x - p[j].x, ey = p[i].y - p[j].y, e = ex * ex + ey * ey;
        if (e < 16900) { c.strokeStyle = 'rgba(' + col + ',' + (0.42 * (1 - e / 16900)).toFixed(3) + ')'; c.beginPath(); c.moveTo(p[i].x, p[i].y); c.lineTo(p[j].x, p[j].y); c.stroke(); }
      }
      var mx = p[i].x - FX.mx, my = p[i].y - FX.my, mm = mx * mx + my * my;
      if (mm < 32400) { c.strokeStyle = 'rgba(' + col + ',' + (0.7 * (1 - mm / 32400)).toFixed(3) + ')'; c.beginPath(); c.moveTo(p[i].x, p[i].y); c.lineTo(FX.mx, FX.my); c.stroke(); }
    }
    c.fillStyle = 'rgba(' + col + ',0.9)';
    for (i = 0; i < p.length; i++) { c.beginPath(); c.arc(p[i].x, p[i].y, p[i].r, 0, 6.283); c.fill(); }
  }
  function fxScroll() {
    var de = document.documentElement, max = de.scrollHeight - innerHeight;
    document.getElementById('fx-prog').style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scrollY / max) : 0).toFixed(4) + ')';
    de.classList.toggle('fx-scrolled', scrollY > 8);
  }
  function fxMove(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    FX.mx = e.clientX; FX.my = e.clientY;
    if (FX.level === 'off') return;
    var bg = document.getElementById('fxbg');
    bg.style.setProperty('--mx', e.clientX + 'px'); bg.style.setProperty('--my', e.clientY + 'px');
    var card = e.target.closest && e.target.closest('.card, .th-card, .stx-card, .og-card');
    if (card) { var r = card.getBoundingClientRect(); card.style.setProperty('--sx', (e.clientX - r.left) + 'px'); card.style.setProperty('--sy', (e.clientY - r.top) + 'px'); }
    // tia lấp lánh theo chuột
    var now = performance.now(), dx = e.clientX - FX.sx, dy = e.clientY - FX.sy;
    if (FX.level !== 'full' || now - FX.lastSpark < 45 || dx * dx + dy * dy < 400 || FX.sparks > 24) return;
    FX.lastSpark = now; FX.sx = e.clientX; FX.sy = e.clientY; FX.sparks++;
    var s = document.createElement('i');
    s.className = 'fx-spark'; s.textContent = Math.random() < 0.5 ? '✦' : '•';
    s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
    s.style.setProperty('--dx', ((Math.random() - 0.5) * 40).toFixed(0) + 'px'); s.style.setProperty('--dy', (10 + Math.random() * 30).toFixed(0) + 'px');
    s.style.fontSize = (8 + Math.random() * 9).toFixed(0) + 'px';
    document.body.appendChild(s);
    setTimeout(function () { s.remove(); FX.sparks--; }, 850);
  }
  function fxRipple(e) {
    if (FX.level === 'off') return;
    var host = e.target.closest && e.target.closest('.btn, .th-btn, .hx-btn, .tb-btn, .cheat-tabs button, .tabs a, .tb-seg button, #fx-tog');
    if (!host) return;
    var cs = getComputedStyle(host);
    if (cs.position === 'static') host.style.position = 'relative';
    if (cs.overflow === 'visible') host.style.overflow = 'hidden';
    var r = host.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2, rip = document.createElement('span');
    rip.className = 'fx-rip';
    rip.style.width = rip.style.height = s + 'px';
    rip.style.left = (e.clientX - r.left - s / 2) + 'px'; rip.style.top = (e.clientY - r.top - s / 2) + 'px';
    host.appendChild(rip);
    setTimeout(function () { rip.remove(); }, 650);
  }
  fxInit();

  // ======================================================================
  // Hiệu ứng đợt 2: ăn mừng khi làm đúng, rung khi sai, vòng con trỏ, nút hút theo chuột,
  // thanh chỉ trang trượt trên menu, thẻ hiện dần khi cuộn tới, tiêu đề hiện từng chữ.
  // Tuân theo nút "Hiệu ứng": Tắt → không chạy; Nhẹ → chỉ chữ chúc mừng, không pháo giấy, không con trỏ.
  // ======================================================================
  var FX_FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // ---- ăn mừng / báo sai ----
  function fxConfetti(power) {
    var cv = document.createElement('canvas'), d = Math.min(devicePixelRatio || 1, 1.5), w = innerWidth, hh = innerHeight;
    cv.className = 'fx-confetti'; cv.width = w * d; cv.height = hh * d;
    document.body.appendChild(cv);
    var c = cv.getContext('2d'), P = [], COLS = ['#F2C94C', '#EB5757', '#56CCF2', '#6FCF97', '#BB6BD9', '#F2994A', getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#B4935C'];
    function burst(x, y, ang, spread, n, sp) {
      for (var i = 0; i < n; i++) {
        var a = ang + (Math.random() - 0.5) * spread, v = sp * (0.55 + Math.random() * 0.6);
        P.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35, col: COLS[i % COLS.length], round: Math.random() < 0.3 });
      }
    }
    var n = Math.round(70 * power);
    burst(0, hh, -Math.PI / 3.2, 0.9, n, 17); burst(w, hh, -Math.PI + Math.PI / 3.2, 0.9, n, 17); burst(w / 2, hh * 0.42, -Math.PI / 2, 6.28, Math.round(n * 0.8), 10);
    var t0 = performance.now();
    (function step(t) {
      var k = (t - t0) / 1000;
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, hh);
      c.globalAlpha = Math.max(0, Math.min(1, (3.2 - k) / 0.8));
      P.forEach(function (p) {
        p.vy += 0.38; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col;
        if (p.round) { c.beginPath(); c.arc(0, 0, p.w / 2.4, 0, 6.28); c.fill(); }
        else c.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
        c.restore();
      });
      if (k < 3.2) requestAnimationFrame(step); else cv.remove();
    })(t0);
  }
  function fxPop(text, sub, kind) {
    var old = document.querySelector('.fx-pop'); if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'fx-pop ' + kind; el.setAttribute('role', 'status');
    el.innerHTML = '<div class="fx-pop-ring" aria-hidden="true"></div><b>' + h(text) + '</b>' + (sub ? '<span>' + h(sub) + '</span>' : '');
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, kind === 'good' ? 1500 : 1100);
    setTimeout(function () { el.remove(); }, 2100);
  }
  var FX_PRAISE = ['Chính xác!', 'Xuất sắc!', 'Tuyệt vời!', 'Quá đỉnh!', 'Giỏi lắm!'];
  function fxCelebrate(text, sub, power) {
    if (FX.level === 'off') return;
    fxPop(text, sub, 'good');
    var f = document.createElement('i'); f.className = 'fx-flash good'; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 900);
    if (FX.level === 'full') fxConfetti(power || 1);
  }
  function fxWrong() {
    if (FX.level === 'off') return;
    var f = document.createElement('i'); f.className = 'fx-flash bad'; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 700);
    fxPop('Chưa đúng', 'Thử lại nhé – bạn làm được!', 'bad');
    setTimeout(function () {
      var box = V.querySelector('.card.problem') || V.querySelector('.card');
      if (box) { box.classList.remove('fx-shake'); void box.offsetWidth; box.classList.add('fx-shake'); }
    }, 120);
  }
  // Từ đây DB.submit được gán lại nhiều lần. Mỗi lần giữ hàm trước đó để gọi tiếp và trả kết quả cho bên ngoài.
  // fxSubmit0 giữ hàm nộp gốc. Các lớp tiếp theo thêm hiệu ứng, chuỗi đúng, thử thách ngày và sổ lỗi sai.
  var fxSubmit0 = DB.submit;
  DB.submit = async function () {
    var r = await fxSubmit0.apply(DB, arguments);
    if (r && r.verdict === 'AC') setTimeout(function () { fxCelebrate(FX_PRAISE[Math.floor(Math.random() * FX_PRAISE.length)], 'Bài đã được tính vào tiến độ', 1); }, 200);
    else if (r && r.verdict && r.verdict !== 'PE') fxWrong();
    return r;
  };
  var fxFinish0 = DB.finishAttempt;
  if (fxFinish0) DB.finishAttempt = async function (aid, auto) {
    var r = await fxFinish0.apply(DB, arguments);
    setTimeout(function () { fxCelebrate(auto ? 'Hết giờ!' : 'Đã nộp bài!', 'Cùng xem kết quả nào', 0.8); }, 300);
    return r;
  };

  // ---- vòng con trỏ + nút hút theo chuột ----
  var CUR = { el: null, x: -100, y: -100, tx: -100, ty: -100, raf: 0, mag: null };
  var MAG_SEL = '.btn-primary, .th-btn, .hx-btn, .pg-hero .btn, .tb-btn.gold, #fx-tog';
  var HOT_SEL = 'a, button, [role=button], input, select, textarea, label, summary, .cheat-r, .ct-card, .lop-card';
  if (FX_FINE) {
    CUR.el = document.createElement('div'); CUR.el.id = 'fx-cur'; CUR.el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(CUR.el);
    addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      CUR.tx = e.clientX; CUR.ty = e.clientY;
      var hot = e.target.closest && e.target.closest(HOT_SEL);
      CUR.el.classList.toggle('hot', !!hot);
      CUR.el.classList.toggle('txt', !!(hot && /^(INPUT|TEXTAREA)$/.test(hot.tagName)));
      if (!CUR.raf && FX.level === 'full') CUR.raf = requestAnimationFrame(curStep);
      var m = FX.level === 'full' && e.target.closest && e.target.closest(MAG_SEL);
      if (CUR.mag && CUR.mag !== m) { CUR.mag.style.removeProperty('translate'); CUR.mag = null; }
      if (m) {
        var r = m.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        m.style.translate = (dx * 0.22).toFixed(1) + 'px ' + (dy * 0.3).toFixed(1) + 'px'; CUR.mag = m;
      }
    }, { passive: true });
    document.addEventListener('pointerdown', function () { CUR.el.classList.add('down'); });
    document.addEventListener('pointerup', function () { CUR.el.classList.remove('down'); });
    document.documentElement.addEventListener('mouseleave', function () { CUR.tx = CUR.ty = -100; });
  }
  function curStep() {
    CUR.x += (CUR.tx - CUR.x) * 0.2; CUR.y += (CUR.ty - CUR.y) * 0.2;
    CUR.el.style.transform = 'translate(' + CUR.x.toFixed(1) + 'px,' + CUR.y.toFixed(1) + 'px)';
    if (Math.abs(CUR.tx - CUR.x) + Math.abs(CUR.ty - CUR.y) > 0.3) CUR.raf = requestAnimationFrame(curStep); else CUR.raf = 0;
  }

  // ---- thanh chỉ trang trượt trên menu ----
  function fxInk(target) {
    var nav = document.getElementById('nav');
    if (!nav) return;
    var ink = document.getElementById('fx-ink');
    if (!ink) { ink = document.createElement('i'); ink.id = 'fx-ink'; ink.setAttribute('aria-hidden', 'true'); nav.insertBefore(ink, nav.firstChild); }
    var a = target || nav.querySelector('a.on');
    if (!a || !nav.offsetParent || a.offsetParent === null) { ink.style.opacity = '0'; return; }
    ink.style.opacity = '1'; ink.style.left = a.offsetLeft + 'px'; ink.style.top = a.offsetTop + 'px';
    ink.style.width = a.offsetWidth + 'px'; ink.style.height = a.offsetHeight + 'px';
  }
  var fxDrawHeader0 = drawHeader;
  drawHeader = async function () { await fxDrawHeader0(); fxInk(); };
  (function () {
    var nav = document.getElementById('nav');
    if (!nav) return;
    nav.addEventListener('mouseover', function (e) { var a = e.target.closest('a'); if (a && nav.contains(a)) fxInk(a); });
    nav.addEventListener('mouseleave', function () { fxInk(); });
    addEventListener('resize', function () { fxInk(); });
  })();

  // ---- thẻ hiện dần khi cuộn tới + tiêu đề hiện từng chữ ----
  var FX_RV_SEL = '.card, .th-card, .stx-card, .og-card, .og-group, .sb-sum, .pd, .cheat, .stx-alert';
  var fxIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('fx-in'); fxIO.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -4% 0px' }) : null;
  function fxWords(el) {
    if (el.id || el.getAttribute('data-fxw') || el.children.length || !el.textContent.trim()) return;
    el.setAttribute('data-fxw', '1');
    var words = el.textContent.normalize('NFC').split(/(\s+)/);
    el.setAttribute('aria-label', el.textContent);
    el.innerHTML = words.map(function (w, i) { return /^\s+$/.test(w) ? w : '<span class="fx-w" aria-hidden="true" style="--i:' + i + '">' + h(w) + '</span>'; }).join('');
  }
  function fxReveal() {
    if (!fxIO || FX.level === 'off') return;
    requestAnimationFrame(function () {
      var vh = innerHeight;
      V.querySelectorAll(FX_RV_SEL).forEach(function (el) {
        if (el.classList.contains('fx-rv') || el.closest('.fx-rv') || el.closest('.tb-panel')) return;
        if (el.getBoundingClientRect().top < vh - 20) return;         // đang thấy rồi thì để yên
        el.classList.add('fx-rv'); fxIO.observe(el);
        el.querySelectorAll('h2, h3').forEach(function (t) { if (!t.closest('a')) fxWords(t); });
      });
    });
  }
  new MutationObserver(fxReveal).observe(V, { childList: true });

  // ======================================================================
  // Mẹo nhỏ (bóng đèn góc phải) · Phím tắt (nhấn ?) · 10 bí mật (easter egg)
  // ======================================================================
  var TIPS = {
    lam: [
      ['Nhập đáp số', 'Căn bậc hai gõ sqrt(3) hoặc √3 đều được, máy hiểu cả hai.'],
      ['Nhập đáp số', 'Nhiều nghiệm thì viết cách nhau bằng dấu chấm phẩy, ví dụ: -1; 2 – không cần đúng thứ tự.'],
      ['Nhập đáp số', 'Phân số gõ 3/4, số thập phân dùng dấu phẩy: 1,5.'],
      ['Nộp nhanh', 'Gõ xong đáp số, nhấn Enter là nộp luôn.'],
      ['Gợi ý trước', 'Bí quá thì mở “Gợi ý” trước. Xem lời giải sẽ làm bài không được tính vào bảng xếp hạng.'],
      ['Combo', 'Làm đúng liên tiếp nhiều bài sẽ có điều bất ngờ đấy 🔥']
    ],
    thi: [
      ['Chiến thuật', 'Làm câu dễ trước, đánh dấu câu khó để quay lại sau.'],
      ['Đồng hồ', 'Hết giờ bài tự nộp – để ý đồng hồ đếm ngược.'],
      ['Xếp hạng', 'Nhiều câu đúng hơn đứng trên; bằng nhau thì ai làm nhanh hơn đứng trên.'],
      ['Thi lại', 'Mỗi cuộc thi được làm nhiều lần, bảng xếp hạng giữ lần tốt nhất.']
    ],
    gv: [
      ['Soạn nhanh', 'Trong bảng “Cách gõ công thức”, bấm một dòng là công thức được chèn vào ô đang soạn.'],
      ['Nhập từ Word', 'Soạn nhiều bài một lúc từ file Word ở mục “Soạn nhiều bài” – tải đề mẫu để xem định dạng.'],
      ['Thống kê', 'Trang Thống kê chỉ ra dạng bài lớp làm kém và học sinh cần kèm thêm.'],
      ['Phân tích đề', 'Sau mỗi cuộc thi, bấm “Phân tích” để xem độ khó, độ phân biệt từng câu.'],
      ['Banner', 'Đổi banner trang chủ (ảnh, GIF, video, mẫu động) ở nút “Tuỳ chỉnh banner”.'],
      ['Tổ chức', 'Đổi tên, logo, màu chủ đạo và tạo cơ sở ở tab “Tổ chức & cơ sở”.']
    ],
    toan: [
      ['Phương trình bậc hai', 'Giải xong, thử lại bằng Vi-ét: x₁ + x₂ = −b/a và x₁x₂ = c/a.'],
      ['Phương trình bậc hai', 'Nếu a + b + c = 0 thì phương trình có nghiệm x = 1 và x = c/a.'],
      ['Phương trình bậc hai', 'Nếu a − b + c = 0 thì phương trình có nghiệm x = −1 và x = −c/a.'],
      ['Phương trình bậc hai', 'a và c trái dấu thì phương trình luôn có hai nghiệm trái dấu.'],
      ['Phương trình bậc hai', 'Khi b chẵn, dùng Δ\' = b\'² − ac với b\' = b/2 để tính gọn hơn.'],
      ['Căn thức', 'Rút gọn biểu thức chứa căn: luôn viết điều kiện xác định trước.'],
      ['Căn thức', '√(a²) = |a| – đừng quên dấu giá trị tuyệt đối.'],
      ['Căn thức', 'Trục căn ở mẫu: nhân cả tử và mẫu với biểu thức liên hợp.'],
      ['Hàm số', 'Đồ thị y = ax² (a ≠ 0) là parabol đỉnh O; a > 0 thì quay bề lõm lên trên.'],
      ['Đường tròn', 'Góc nội tiếp bằng nửa số đo cung bị chắn.'],
      ['Đường tròn', 'Góc tạo bởi tia tiếp tuyến và dây cung bằng nửa số đo cung bị chắn.'],
      ['Đường tròn', 'Tứ giác có tổng hai góc đối bằng 180° là tứ giác nội tiếp.'],
      ['Đường tròn', 'Đường kính vuông góc với một dây thì đi qua trung điểm của dây đó.'],
      ['Đường tròn', 'Tiếp tuyến vuông góc với bán kính tại tiếp điểm.'],
      ['Đường tròn', 'Hai tiếp tuyến cắt nhau tại một điểm thì điểm đó cách đều hai tiếp điểm.'],
      ['Lượng giác', 'Hai góc phụ nhau: sin góc này bằng cos góc kia.'],
      ['Bất đẳng thức', 'Cô-si: a + b ≥ 2√(ab) với a, b ≥ 0 – hay dùng để tìm GTNN.'],
      ['Lập phương trình', 'Đặt ẩn, ghi rõ đơn vị và điều kiện của ẩn, cuối bài đối chiếu điều kiện.'],
      ['Hình học', 'Vẽ hình to, rõ, đúng tỉ lệ – nhiều tính chất tự hiện ra.'],
      ['Cách học', 'Học 25 phút, nghỉ 5 phút giúp tập trung lâu hơn.'],
      ['Cách học', 'Làm lại bài sai sau 1–2 ngày để nhớ lâu hơn.'],
      ['Cách học', 'Đọc kĩ đề, gạch chân dữ kiện trước khi bắt tay vào giải.']
    ],
    web: [
      ['Phím tắt', 'Nhấn ? để xem toàn bộ phím tắt.'],
      ['Phím tắt', 'Nhấn / để nhảy tới ô tìm kiếm của trang.'],
      ['Phím tắt', 'Nhấn g rồi b để mở Bài tập, g rồi x để mở Xếp hạng.'],
      ['Máy chậm?', 'Bấm nút ✦ ở góc trái dưới để giảm hoặc tắt hiệu ứng.'],
      ['Bí mật', 'Web có 10 bí mật được giấu kĩ. Nhấn ? để xem bạn tìm được mấy cái 🥚']
    ]
  };
  var EGGS = [
    ['konami', '🎮', 'Ma trận toán học', 'Mã game huyền thoại: ↑ ↑ ↓ ↓ ← → ← → B A'],
    ['logo', '🎯', '10 điểm vào 10', 'Logo có số 10… bấm thử 10 lần?'],
    ['pi', 'π', 'Số Pi bất tận', 'Gõ tên một hằng số nổi tiếng (2 chữ cái).'],
    ['chim', '🥭', 'Chim Xoài ghé thăm', 'Gõ tên một chú chim thích ăn xoài (viết liền, không dấu).'],
    ['vao10', '🎓', 'Đỗ nguyện vọng 1', 'Gõ mục tiêu của cả năm lớp 9 (viết liền, không dấu).'],
    ['combo', '🔥', 'Combo không thể cản phá', 'Làm đúng 5 bài liên tiếp.'],
    ['cu', '🦉', 'Cú đêm', 'Ghé web vào lúc đêm khuya…'],
    ['credits', '🎬', 'Hậu trường', 'Chân trang có số phiên bản… bấm nhanh 3 lần.'],
    ['mua', '🎄', 'Bí mật theo mùa', 'Chỉ xuất hiện vào dịp đặc biệt cuối năm.'],
    ['fexivity', '⚡', 'Fexivity', 'Gõ biệt danh của người tạo ra web này (viết liền, không dấu).']
  ];
  var EGG_KEY = 'on10.egg.v1';
  function eggGot() { try { return JSON.parse(localStorage.getItem(EGG_KEY)) || {}; } catch (e) { return {}; } }
  function eggFind(id) {
    var g = eggGot();
    if (g[id]) return false;
    g[id] = Date.now();
    try { localStorage.setItem(EGG_KEY, JSON.stringify(g)); } catch (e) { /* bỏ qua */ }
    var n = Object.keys(g).length, e = EGGS.find(function (x) { return x[0] === id; });
    setTimeout(function () { toast('🥚 Bạn tìm thấy bí mật “' + e[2] + '” (' + n + '/' + EGGS.length + ')', 'ok'); }, 1600);
    return true;
  }
  function egCtx() {
    var hs = location.hash || '#/';
    if (/^#\/bai\/./.test(hs)) return 'lam';
    if (/^#\/cuoc-thi\/./.test(hs) || hs === '#/cuoc-thi') return 'thi';
    if (/^#\/(giao-vien|soan)/.test(hs)) return 'gv';
    return '';
  }
  function egTipList() {
    var c = egCtx(), L = [];
    if (c) TIPS[c].forEach(function (t) { L.push(t); });
    TIPS.toan.concat(TIPS.web).forEach(function (t) { L.push(t); });
    return L;
  }

  // ---- bóng đèn mẹo nhỏ ----
  var TIP = { box: null, list: [], i: 0, timer: 0, open: false, peeks: 0 };
  // tipInit tạo cụm nút #tipw. Cuối tệp, máy tính và giấy nháp gắn thêm nút vào cùng vị trí.
  function tipInit() {
    var w = document.createElement('div');
    w.id = 'tipw';
    w.innerHTML = '<div class="tip-card" id="tip-card" role="dialog" aria-label="Mẹo nhỏ" hidden>' +
        '<div class="tip-h"><span class="tip-bulb-s" aria-hidden="true">💡</span><b>Mẹo nhỏ</b><span class="tip-cat" id="tip-cat"></span><button type="button" class="tip-x" id="tip-x" aria-label="Thu gọn">×</button></div>' +
        '<p class="tip-t" id="tip-t" aria-live="polite"></p>' +
        '<div class="tip-f"><button type="button" class="tip-nav" id="tip-prev" aria-label="Mẹo trước">‹</button><span class="tip-n" id="tip-n"></span><button type="button" class="tip-nav" id="tip-next" aria-label="Mẹo sau">›</button>' +
        '<button type="button" class="tip-help" id="tip-help">⌨ Phím tắt & bí mật</button></div>' +
        '<i class="tip-bar" id="tip-bar"></i>' +
      '</div>' +
      '<div class="tip-peek" id="tip-peek" hidden></div>' +
      '<button type="button" class="tip-btn" id="tip-btn" aria-expanded="false" aria-controls="tip-card" title="Mẹo nhỏ"><span aria-hidden="true">💡</span></button>';
    document.body.appendChild(w);
    TIP.box = w;
    $id('tip-btn').onclick = function () { tipOpen(!TIP.open); };
    $id('tip-x').onclick = function () { tipOpen(false); };
    $id('tip-next').onclick = function () { tipShow(TIP.i + 1); tipAuto(); };
    $id('tip-prev').onclick = function () { tipShow(TIP.i - 1); tipAuto(); };
    $id('tip-help').onclick = function () { tipOpen(false); helpOpen(); };
    $id('tip-peek').onclick = function () { tipOpen(true); };
  }
  function $id(i) { return document.getElementById(i); }
  function tipShuffle() {
    TIP.list = egTipList();
    var c = egCtx(), n0 = c ? TIPS[c].length : 0, rest = TIP.list.slice(n0);
    for (var i = rest.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    TIP.list = TIP.list.slice(0, n0).concat(rest); TIP.i = 0;
  }
  function tipShow(i) {
    var L = TIP.list; TIP.i = (i + L.length) % L.length;
    var t = L[TIP.i], p = $id('tip-t');
    $id('tip-cat').textContent = t[0]; $id('tip-n').textContent = (TIP.i + 1) + ' / ' + L.length;
    p.classList.remove('in'); void p.offsetWidth; p.textContent = t[1]; p.classList.add('in');
  }
  function tipAuto() {
    clearInterval(TIP.timer);
    var bar = $id('tip-bar'); bar.classList.remove('run'); void bar.offsetWidth;
    if (!TIP.open) return;
    bar.classList.add('run');
    TIP.timer = setInterval(function () { tipShow(TIP.i + 1); bar.classList.remove('run'); void bar.offsetWidth; bar.classList.add('run'); }, 12000);
  }
  function tipOpen(on) {
    TIP.open = on;
    $id('tip-card').hidden = !on; $id('tip-peek').hidden = true;
    $id('tip-btn').setAttribute('aria-expanded', String(on));
    TIP.box.classList.toggle('open', on);
    if (on) { if (!TIP.list.length) tipShuffle(); tipShow(TIP.i); }
    tipAuto();
  }
  function tipOnRoute() {
    if (!TIP.box) return;
    tipShuffle();
    if (TIP.open) { tipShow(0); tipAuto(); return; }
    if (TIP.peeks >= 3) return;          // chỉ ló ra ở 3 lần đổi trang đầu
    TIP.peeks++;
    var pk = $id('tip-peek'), t = TIP.list[0];
    pk.innerHTML = '<b>💡 ' + h(t[0]) + ':</b> ' + h(t[1]);
    pk.hidden = false; pk.classList.remove('go'); void pk.offsetWidth; pk.classList.add('go');
    clearTimeout(TIP.peekT); TIP.peekT = setTimeout(function () { pk.hidden = true; }, 6500);
  }

  // ---- bảng phím tắt & bí mật ----
  // helpOpen hiển thị hướng dẫn phím tắt. Nhóm hàm egg… bên dưới xử lý các hiệu ứng ẩn.
  function helpOpen() {
    if ($id('help-ov')) return;
    var g = eggGot(), n = Object.keys(g).length;
    var KEYS = [['?', 'Mở bảng này'], ['/', 'Tới ô tìm kiếm'], ['g  h', 'Trang chủ'], ['g  b', 'Bài tập'], ['g  c', 'Cuộc thi'], ['g  n', 'Bài nộp'], ['g  x', 'Xếp hạng'], ['g  v', 'Khu giáo viên'], ['m', 'Mở/đóng mẹo nhỏ'], ['inf', 'Phông nền vô hạn ∞ (gõ lần nữa để tắt)'], ['Esc', 'Đóng bảng, thu gọn mẹo']];
    var ov = document.createElement('div');
    ov.id = 'help-ov'; ov.className = 'help-ov';
    ov.innerHTML = '<div class="help" role="dialog" aria-modal="true" aria-labelledby="help-h">' +
      '<button type="button" class="help-x" aria-label="Đóng">×</button>' +
      '<h2 id="help-h">Phím tắt & bí mật</h2>' +
      '<div class="help-cols"><section><h3>⌨ Phím tắt</h3><ul class="help-keys">' + KEYS.map(function (k) {
        return '<li><span>' + k[0].split('  ').map(function (x) { return '<kbd>' + h(x) + '</kbd>'; }).join(' <i>rồi</i> ') + '</span><em>' + h(k[1]) + '</em></li>';
      }).join('') + '</ul><p class="muted small">Phím tắt không chạy khi bạn đang gõ trong ô nhập.</p></section>' +
      '<section><h3>🥚 Bí mật đã tìm <b class="help-cnt">' + n + ' / ' + EGGS.length + '</b></h3><div class="help-prog"><i style="width:' + Math.round(n / EGGS.length * 100) + '%"></i></div><ul class="help-eggs">' + EGGS.map(function (e, i) {
        var ok = !!g[e[0]];
        return '<li class="' + (ok ? 'got' : '') + '" style="--i:' + i + '"><span class="egg-i" aria-hidden="true">' + (ok ? e[1] : '🔒') + '</span><span><b>' + (ok ? h(e[2]) : '???') + '</b><em>' + h(e[3]) + '</em></span></li>';
      }).join('') + '</ul></section></div></div>';
    document.body.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('show'); });
    var x = ov.querySelector('.help-x'); x.focus();
    function close() { ov.classList.remove('show'); setTimeout(function () { ov.remove(); }, 250); document.removeEventListener('keydown', esc, true); }
    function esc(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', esc, true);
    x.onclick = close; ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    if (n === EGGS.length) setTimeout(function () { fxCelebrate('Thợ săn bí mật!', 'Bạn đã tìm đủ ' + EGGS.length + ' bí mật', 1.2); }, 300);
  }

  // ---- các bí mật ----
  function eggMatrix() {
    var cv = document.createElement('canvas'), w = innerWidth, hh = innerHeight;
    cv.className = 'egg-matrix'; cv.width = w; cv.height = hh; document.body.appendChild(cv);
    var c = cv.getContext('2d'), fs = 18, cols = Math.ceil(w / fs), y = [], CH = 'πΔ∑∫√∞≈≠±÷×αβθ0123456789xyz=+−'.split(''), t0 = performance.now();
    for (var i = 0; i < cols; i++) y[i] = Math.random() * -40;
    (function step(t) {
      var k = (t - t0) / 1000;
      c.fillStyle = 'rgba(6, 12, 23, 0.16)'; c.fillRect(0, 0, w, hh);
      c.font = fs + 'px "JetBrains Mono", monospace';
      for (var i = 0; i < cols; i++) {
        c.fillStyle = Math.random() < 0.06 ? '#FFF6DF' : '#D9B86A';
        c.fillText(CH[Math.floor(Math.random() * CH.length)], i * fs, y[i] * fs);
        if (y[i] * fs > hh && Math.random() > 0.97) y[i] = 0; else y[i] += 1;
      }
      cv.style.opacity = k > 6 ? Math.max(0, 1 - (k - 6)) : 1;
      if (k < 7) requestAnimationFrame(step); else cv.remove();
    })(t0);
    fxPop('Ma trận toán học', 'Bạn đã nhập mã bí mật 🎮', 'good');
  }
  function eggPi() {
    var el = document.createElement('div');
    el.className = 'egg-pi'; el.setAttribute('aria-hidden', 'true');
    var d = '3,14159 26535 89793 23846 26433 83279 50288 41971 69399 37510 58209 74944 59230 78164 06286 20899 86280 34825 34211 70679';
    el.innerHTML = '<span>π = ' + d + ' …</span>';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 9000);
    fxPop('π', 'Số Pi không bao giờ kết thúc', 'good');
  }
  function eggBird() {
    var b = document.createElement('div');
    b.className = 'egg-bird'; b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<span class="egg-bird-b">🐦</span><span class="egg-bird-m">🥭</span>';
    b.style.top = (18 + Math.random() * 40) + 'vh';
    document.body.appendChild(b);
    setTimeout(function () { b.remove(); }, 6200);
    toast('🥭 Chim Xoài ghé thăm! Chúc bạn học vui!', 'ok');
  }
  // ---- Credits điện ảnh cho bí mật Fexivity ----
  function eggCreditsPro() {
    if ($id('egg-cr2')) return;
    var AU = ['Trần Anh Quân', 'Lê Anh Nguyên'];
    var SC = [
      { t: 'title' },
      { r: 'Ý tưởng', n: AU },
      { r: 'Thiết kế', n: AU },
      { r: 'Lập trình & xây dựng', n: AU },
      { r: 'Kiểm thử & hoàn thiện', n: AU },
      { r: 'Cảm ơn', n: ['Các thầy cô đã soạn từng bài', 'Và bạn – người học cùng Ôn Toán 10'], sm: 1 },
      { r: 'Tác giả', n: AU },
      { t: 'fin' }
    ];
    var DUR = { title: 4600, role: 3900, fin: 0 };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lite = FX.level === 'off' || reduce;
    var o = document.createElement('div');
    o.id = 'egg-cr2'; o.className = 'cr2'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Credits');
    o.innerHTML = '<canvas class="cr2-bg"></canvas><div class="cr2-vig"></div><div class="cr2-stage"></div><button type="button" class="cr2-x">Bỏ qua ✕</button><div class="cr2-bar"><i></i></div>';
    document.body.appendChild(o);
    var stage = o.querySelector('.cr2-stage'), cv = o.querySelector('canvas'), bar = o.querySelector('.cr2-bar i'), ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 1.5), stars = [], glyphs = [], parts = [], shoot = null, raf = 0, T = [], dead = false, fin = false, t0 = performance.now(), nextFw = 0, fwLeft = 0;
    var GL = 'πΔ∑∫√∞≈≠±÷×αβθ0123456789xyz=+−'.split('');
    function size() {
      W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = []; var n = lite ? 50 : Math.min(190, Math.round(W * H / 7000));
      for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.9, p: Math.random() * 6.28, c: Math.random() < 0.2 ? '201,164,94' : Math.random() < 0.4 ? '110,231,249' : '255,255,255' });
      glyphs = []; if (!lite) for (i = 0; i < 22; i++) glyphs.push({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 16, s: 14 + Math.random() * 26, g: GL[(Math.random() * GL.length) | 0], a: 0.05 + Math.random() * 0.12 });
    }
    size(); window.addEventListener('resize', size);
    function burst(x, y) {
      var hue = [45, 190, 265, 330, 30][(Math.random() * 5) | 0], n = lite ? 26 : 70;
      for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = 60 + Math.random() * 230; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, d: 0.5 + Math.random() * 0.7, h: hue + Math.random() * 30 - 15 }); }
    }
    var last = performance.now();
    function frame(now) {
      if (dead) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now; var tt = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      stars.forEach(function (s) {
        s.y -= s.z * 6 * dt; if (s.y < -2) { s.y = H + 2; s.x = Math.random() * W; }
        var a = 0.35 + 0.65 * Math.abs(Math.sin(tt * s.z + s.p));
        ctx.fillStyle = 'rgba(' + s.c + ',' + (a * s.z * 0.85).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(s.x, s.y, s.z * 1.4, 0, 6.283); ctx.fill();
      });
      if (glyphs.length) { ctx.textAlign = 'center'; glyphs.forEach(function (g) {
        g.y -= g.v * dt; if (g.y < -40) { g.y = H + 40; g.x = Math.random() * W; }
        ctx.font = g.s + 'px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(217,184,106,' + g.a + ')'; ctx.fillText(g.g, g.x, g.y);
      }); }
      if (!lite) {
        if (!shoot && Math.random() < dt * 0.35) shoot = { x: Math.random() * W * 0.8, y: Math.random() * H * 0.4, l: 0 };
        if (shoot) { shoot.l += dt * 1.6; var sx = shoot.x + shoot.l * 520, sy = shoot.y + shoot.l * 260, gr = ctx.createLinearGradient(sx - 130, sy - 65, sx, sy);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,' + Math.max(0, 1 - shoot.l) + ')'); ctx.strokeStyle = gr; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx - 130, sy - 65); ctx.lineTo(sx, sy); ctx.stroke(); if (shoot.l > 1) shoot = null; }
      }
      if (fin && !reduce && fwLeft !== 0 && now > nextFw) { burst(W * (0.12 + Math.random() * 0.76), H * (0.12 + Math.random() * 0.45)); nextFw = now + 650 + Math.random() * 700; if (fwLeft > 0) fwLeft--; }
      ctx.globalCompositeOperation = 'lighter';
      parts = parts.filter(function (p) { return p.l > 0; });
      parts.forEach(function (p) {
        p.vy += 120 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= p.d * dt;
        ctx.fillStyle = 'hsla(' + p.h + ',100%,' + (55 + 25 * p.l) + '%,' + Math.max(0, p.l).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.2 + 1.8 * p.l, 0, 6.283); ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    function chars(str) { var i = 0; return String(str).split('').map(function (c) { return c === ' ' ? ' ' : '<span class="cr2-ch" style="--i:' + (i++) + '">' + h(c) + '</span>'; }).join(''); }
    function later(fn, ms) { T.push(setTimeout(fn, ms)); }
    var total = 0; SC.forEach(function (s) { total += s.t === 'fin' ? 0 : (s.t ? DUR.title : DUR.role); });
    bar.style.transition = 'width ' + (total / 1000) + 's linear'; requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = '100%'; }); });
    function show(i) {
      if (dead) return;
      var s = SC[i], el = document.createElement('div'); el.className = 'cr2-scene';
      if (s.t === 'title') {
        el.innerHTML = '<div class="cr2-ring"></div><div class="cr2-ring b"></div><div class="cr2-title">Ôn Toán 10</div><div class="cr2-sub">Luyện thi vào lớp 10</div>';
      } else if (s.t === 'fin') {
        fin = true; fwLeft = lite ? 4 : -1; nextFw = performance.now() + 900; bar.style.opacity = '0';
        el.innerHTML = '<svg class="cr2-bolt" viewBox="0 0 100 160" aria-hidden="true"><path d="M60 4 L18 92 H46 L36 156 L84 62 H54 Z"/></svg><div class="cr2-flash"></div><div class="cr2-fin" aria-label="Fexivity">' + chars('FEXIVITY') + '</div><div class="cr2-sub">Biệt danh · người tạo ra web này</div><div class="cr2-hint">Bấm vào đâu đó để đóng</div>';
      } else {
        el.innerHTML = '<div class="cr2-role">' + h(s.r) + '</div>' + s.n.map(function (n, k) { return (k ? '<span class="cr2-amp">&amp;</span>' : '') + '<span class="cr2-name' + (s.sm ? ' sm' : '') + '">' + chars(n) + '</span>'; }).join('');
      }
      stage.innerHTML = ''; stage.appendChild(el);
      if (s.t === 'fin') return;
      var d = s.t ? DUR.title : DUR.role;
      later(function () { el.classList.add('out'); }, d - 800);
      later(function () { show(i + 1); }, d);
    }
    function close() {
      if (dead) return; dead = true; cancelAnimationFrame(raf); T.forEach(clearTimeout);
      window.removeEventListener('resize', size); document.removeEventListener('keydown', esc, true);
      o.classList.add('bye'); setTimeout(function () { o.remove(); }, 600);
    }
    function esc(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', esc, true);
    o.addEventListener('click', close);
    o.querySelector('.cr2-x').addEventListener('click', function (e) { e.stopPropagation(); close(); });
    show(0);
  }
  // ---- Phông nền vô hạn: gõ "inf" (bật/tắt) ----
  function eggInf() {
    var old = $id('inf-bg');
    if (old) { old.__close && old.__close(); return; }
    var lite = FX.level === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var o = document.createElement('div');
    o.id = 'inf-bg'; o.className = 'inf'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Phông nền vô hạn');
    o.innerHTML = '<div class="inf-g"></div><div class="inf-dots"></div><canvas></canvas><div class="inf-hint">∞ · Bấm vào đâu đó, nhấn Esc hoặc gõ inf lần nữa để thoát</div>';
    document.body.appendChild(o);
    var cv = o.querySelector('canvas'), ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0, items = [], raf = 0, dead = false, t0 = performance.now(), last = t0;
    var PAL = ['#A5B4FC', '#F9A8D4', '#5EEAD4', '#FDE68A', '#93C5FD', '#FCA5A5', '#C4B5FD', '#86EFAC'];
    var FORM = ['a² + b² = c²', 'e^(iπ) + 1 = 0', 'x = (−b ± √Δ) / 2a', 'sin²x + cos²x = 1', 'S = πr²', 'C = 2πr', 'V = ⁴⁄₃ πr³', '(a+b)² = a² + 2ab + b²', 'Δ = b² − 4ac', '∑ 1/n² = π²/6', 'tan x = sin x / cos x', 'a/sin A = 2R', 'S = ½ ah', 'lim 1/n = 0', 'x₁·x₂ = c/a', 'log ab = log a + log b', '∫ 2x dx = x² + C', 'cos 2x = 1 − 2sin²x', 'i² = −1', 'φ = (1+√5)/2', 'AM ≥ GM', '|a| ≥ 0'];
    var FONT = '"Segoe Print","Bradley Hand","Comic Sans MS","Chalkboard SE","Marker Felt",cursive';
    function R(a, b) { return a + Math.random() * (b - a); }
    function pick(a) { return a[(Math.random() * a.length) | 0]; }
    function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); window.addEventListener('resize', size);
    // nét vẽ tay: chia nhỏ đoạn thẳng + rung nhẹ
    function wob(P, jit) {
      var out = [];
      for (var i = 0; i < P.length - 1; i++) {
        var a = P[i], b = P[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 6));
        for (var k = 0; k < n; k++) { var t = k / n; out.push([a[0] + (b[0] - a[0]) * t + R(-jit, jit), a[1] + (b[1] - a[1]) * t + R(-jit, jit)]); }
      }
      out.push(P[P.length - 1]); return out;
    }
    function circ(cx, cy, r, a0, a1) { var P = [], n = 48, i; for (i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return P; }
    // mỗi hình = { s: [các đường], t: [[chữ, x, y, cỡ]] } trong khung ~ 200×200
    var SH = [
      function () { var A = [20, 150], B = [180, 150], C = [60, 30]; var f = [(C[0] * 1), 150]; return { s: [[A, B, C, A], [C, f], [[f[0] - 10, 150], [f[0] - 10, 140], [f[0], 140]]], t: [['A', 4, 168, 22], ['B', 184, 168, 22], ['C', 56, 22, 22], ['h', 66, 100, 20]] }; },
      function () { var P = circ(100, 100, 70, 0, 6.3); var a = R(0, 6.28); var T = [0, 2.1, 4.2, 0].map(function (k) { return [100 + 70 * Math.cos(a + k), 100 + 70 * Math.sin(a + k)]; }); return { s: [P, T, [[100, 100], [100 + 70 * Math.cos(a + 2.1), 100 + 70 * Math.sin(a + 2.1)]]], t: [['O', 86, 96, 20]] }; },
      function () { var P = circ(100, 90, 60, 0, 6.3); return { s: [P, [[40, 150], [190, 150]], [[100, 90], [100, 150]], [[94, 144], [106, 144]]], t: [['O', 86, 84, 20], ['M', 104, 170, 20], ['d', 190, 138, 20]] }; },
      function () { var S = [], i; for (i = 0; i <= 60; i++) { var x = i / 60 * 360; S.push([10 + x * 0.5, 100 - 62 * Math.sin(x * Math.PI / 180)]); } return { s: [S, [[10, 100], [196, 100]], [[10, 30], [10, 170]]], t: [['y = sin x', 108, 30, 18], ['π', 98, 122, 18], ['2π', 178, 122, 18]] }; },
      function () { var S = [], i; for (i = -20; i <= 20; i++) { var x = i / 10; S.push([100 + x * 40, 150 - (x * x) * 30]); } return { s: [S, [[10, 150], [196, 150]], [[100, 20], [100, 176]]], t: [['y = x²', 140, 60, 18], ['O', 84, 168, 18]] }; },
      function () { return { s: [[[30, 170], [30, 80], [120, 80], [120, 170], [30, 170]], [[120, 170], [170, 170], [170, 120], [120, 120]], [[30, 80], [75, 30], [120, 80]], [[30, 170], [120, 80]]], t: [['a', 70, 190, 20], ['b', 176, 150, 20], ['c', 62, 42, 20]] }; },
      function () { return { s: [[[100, 20], [170, 55], [170, 135], [100, 170], [30, 135], [30, 55], [100, 20]], [[30, 55], [100, 90], [170, 55]], [[100, 90], [100, 170]]], t: [['V = a³', 120, 196, 18]] }; },
      function () { var r = R(0.6, 1.1); return { s: [[[20, 160], [190, 160]], [[20, 160], [150, 40]], circ(20, 160, 50, -0.85, 0)], t: [['α', 62, 150, 22], ['O', 6, 178, 18]] }; },
      function () { var P = [], i, n = 5, k = R(0, 6); for (i = 0; i <= n; i++) { var a = k + i * 4 * Math.PI / n; P.push([100 + 70 * Math.cos(a), 100 + 70 * Math.sin(a)]); } return { s: [P, circ(100, 100, 70, 0, 6.3)], t: [] }; },
      function () { var S = [], i; for (i = 0; i <= 120; i++) { var a = i * 0.16, r = 3 * Math.pow(1.17, i * 0.16 * 4 / 3); S.push([100 + r * Math.cos(a) * 0.7, 100 + r * Math.sin(a) * 0.7]); } return { s: [S], t: [['φ', 150, 40, 24]] }; },
      function () { var P = [], i; for (i = 0; i <= 80; i++) { var t = i / 80 * 6.2832, d = 1 + Math.sin(t) * Math.sin(t); P.push([100 + 80 * Math.cos(t) / d, 100 + 80 * Math.sin(t) * Math.cos(t) / d]); } return { s: [P], t: [] }; }
    ];
    function spawn(initial) {
      var isText = Math.random() < 0.45, sc = R(0.8, 1.6) * Math.min(1, Math.max(0.65, W / 1000)), it = { x: R(0.04, 0.9) * W, y: R(0.06, 0.9) * H, rot: R(-0.35, 0.35), vx: R(-5, 5), vy: R(-6, 3), dur: R(11, 19), age: initial ? R(0, 9) : 0, col: pick(PAL), sc: sc, draw: R(2.6, 4.2) };
      if (isText) { it.text = pick(FORM); it.fs = R(22, 44) * Math.min(1.2, Math.max(0.7, W / 1100)); ctx.font = it.fs + 'px ' + FONT; it.w = ctx.measureText(it.text).width; if (it.x + it.w > W - 10) it.x = Math.max(10, W - it.w - 10); }
      else { var sh = pick(SH)(); it.s = sh.s.map(function (p) { return wob(p, 1.3); }); it.t = sh.t; it.len = 0; it.s.forEach(function (p) { for (var i = 1; i < p.length; i++) it.len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); }); }
      return it;
    }
    var N = lite ? 9 : Math.max(10, Math.min(26, Math.round(W * H / 52000)));
    for (var i = 0; i < N; i++) items.push(spawn(true));
    function ease(t) { return 1 - Math.pow(1 - t, 3); }
    function drawItem(it, dt) {
      it.age += dt; it.x += it.vx * dt; it.y += it.vy * dt;
      var a = it.age / it.dur, fadeIn = Math.min(1, it.age / 0.6), fadeOut = a > 0.82 ? Math.max(0, 1 - (a - 0.82) / 0.18) : 1, op = fadeIn * fadeOut * 0.9;
      var p = ease(Math.min(1, it.age / it.draw));
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot); ctx.globalAlpha = op; ctx.strokeStyle = it.col; ctx.fillStyle = it.col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = it.col; ctx.shadowBlur = lite ? 0 : 10;
      if (it.text) {
        ctx.font = it.fs + 'px ' + FONT; ctx.textBaseline = 'alphabetic';
        ctx.beginPath(); ctx.rect(-4, -it.fs * 1.2, (it.w + 8) * p, it.fs * 1.8); ctx.clip();
        ctx.fillText(it.text, 0, 0);
      } else {
        ctx.scale(it.sc, it.sc); ctx.lineWidth = 2.4 / it.sc * Math.max(1, it.sc * 0.9); var left = it.len * p, i, j;
        for (i = 0; i < it.s.length && left > 0; i++) {
          var P = it.s[i]; ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
          for (j = 1; j < P.length && left > 0; j++) { var d = Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]); if (d <= left) { ctx.lineTo(P[j][0], P[j][1]); left -= d; } else { var f = left / d; ctx.lineTo(P[j - 1][0] + (P[j][0] - P[j - 1][0]) * f, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * f); left = 0; } }
          ctx.stroke();
        }
        if (p > 0.85) { ctx.shadowBlur = 0; it.t.forEach(function (t) { ctx.font = t[3] + 'px ' + FONT; ctx.globalAlpha = op * Math.min(1, (p - 0.85) / 0.15); ctx.fillText(t[0], t[1], t[2]); }); }
      }
      ctx.restore();
    }
    // chữ ∞ trung tâm: chấm sáng chạy mãi trên đường lemniscate, để lại vệt
    function lem(t, R0) { var d = 1 + Math.sin(t) * Math.sin(t); return [W / 2 + R0 * Math.cos(t) / d, H / 2 + R0 * Math.sin(t) * Math.cos(t) / d * 1.25]; }
    function frame(now) {
      if (dead) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now; var tt = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      var R0 = Math.min(W * 0.34, H * 0.62, 420), i;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.5; ctx.shadowBlur = 0; ctx.beginPath();
      for (i = 0; i <= 120; i++) { var g = lem(i / 120 * 6.2832, R0); if (i) ctx.lineTo(g[0], g[1]); else ctx.moveTo(g[0], g[1]); }
      ctx.stroke();
      var N2 = lite ? 60 : 140, head = tt * 1.1;
      for (i = 0; i < N2; i++) {
        var a = head - i * 0.022, q = lem(a, R0), q2 = lem(a - 0.022, R0), k = 1 - i / N2;
        ctx.strokeStyle = 'hsla(' + ((tt * 30 + i * 1.4) % 360) + ',95%,72%,' + (k * 0.9).toFixed(3) + ')'; ctx.lineWidth = 2 + k * 5;
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = lite ? 0 : 16;
        ctx.beginPath(); ctx.moveTo(q2[0], q2[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      }
      ctx.restore();
      var hd = lem(head, R0); ctx.save(); ctx.fillStyle = '#FFFFFF'; ctx.shadowColor = '#FFFFFF'; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(hd[0], hd[1], 5.5, 0, 6.283); ctx.fill(); ctx.restore();
      for (i = 0; i < items.length; i++) { drawItem(items[i], dt); if (items[i].age >= items[i].dur) items[i] = spawn(false); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    function close() {
      if (dead) return; dead = true; cancelAnimationFrame(raf);
      window.removeEventListener('resize', size); document.removeEventListener('keydown', esc, true);
      o.classList.add('bye'); setTimeout(function () { o.remove(); }, 500);
    }
    function esc(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', esc, true);
    o.addEventListener('click', close); o.__close = close;
  }
  function eggFexivity() {
    fxCelebrate('Fexivity ⚡', 'Bạn vừa gọi tên người tạo ra web này!', 1.4);
    setTimeout(function () { if (FX.level === 'full') fxConfetti(1.2); }, 700);
    eggFind('fexivity');
    setTimeout(eggCreditsPro, 1500);
    if (DB.moKhoa) DB.moKhoa('fexivity').then(function (ok) {
      if (!ok) return;
      setTimeout(function () { toast('🗝️ Mở khoá danh hiệu “Kẻ giải mã bí mật” – xem ở Hồ sơ → Danh hiệu.', 'ok'); }, 2600);
      if (/ho-so|profile/.test(location.hash)) { try { route(); } catch (x) { /* */ } }
    }).catch(function () { /* chưa đăng nhập: chỉ tính bí mật cục bộ */ });
  }
  function eggVao10() {
    fxCelebrate('Đỗ nguyện vọng 1!', 'Cố lên – vào 10 trong tầm tay 🎓', 1.6);
    setTimeout(function () { if (FX.level === 'full') fxConfetti(1); }, 900);
  }
  function eggCredits(custom) {
    if ($id('egg-cr')) return;
    var o = document.createElement('div'); o.id = 'egg-cr'; o.className = 'egg-cr';
    Promise.resolve(DB.orgInfo ? DB.orgInfo() : null).catch(function () { return null; }).then(function (org) {
      var L = custom || [['Ôn Toán 10', 'Luyện thi vào lớp 10'], ['Dành cho', (org && org.ten) || 'học sinh lớp 9'], ['Được làm với', 'rất nhiều ☕ và ❤'], ['Nền động', 'π · √ · Δ · ∞ và những chòm sao'],
        ['Cảm ơn', 'các thầy cô đã soạn từng bài'], ['Và đặc biệt', 'bạn – người vừa tìm ra màn hình này 🎉'], ['', 'Bấm vào đâu đó để đóng']];
      o.innerHTML = '<div class="egg-cr-roll">' + L.map(function (r) { return '<div>' + (r[0] ? '<em>' + h(r[0]) + '</em>' : '') + '<b>' + h(r[1]) + '</b></div>'; }).join('') + '</div>';
      document.body.appendChild(o);
      o.onclick = function () { o.remove(); };
      setTimeout(function () { if (o.parentNode) o.remove(); }, 16000);
    });
  }
  function eggSnow() {
    if ($id('egg-snow')) return;
    var s = document.createElement('div'); s.id = 'egg-snow'; s.setAttribute('aria-hidden', 'true');
    s.innerHTML = tbFx('snow', 60);
    document.body.appendChild(s);
  }
  // combo: làm đúng liên tiếp
  var fxSubmit1 = DB.submit;
  DB.submit = async function () {
    var r = await fxSubmit1.apply(DB, arguments);
    if (!r || r.verdict === 'PE') return r;
    var s = 0;
    try { s = r.verdict === 'AC' ? (+sessionStorage.getItem('on10.combo') || 0) + 1 : 0; sessionStorage.setItem('on10.combo', s); } catch (e) { /* bỏ qua */ }
    var MSG = { 3: ['Combo x3 🔥', 'Đang vào guồng rồi đấy!'], 5: ['Combo x5 🔥🔥', 'Không thể cản phá!'], 10: ['Combo x10 🔥🔥🔥', 'Huyền thoại của lớp!'] };
    if (MSG[s] && FX.level !== 'off') setTimeout(function () { fxPop(MSG[s][0], MSG[s][1], 'good combo'); if (s >= 5 && FX.level === 'full') fxConfetti(s >= 10 ? 1.6 : 0.7); }, 2300);
    if (s >= 5) eggFind('combo');
    return r;
  };

  // ---- bàn phím: phím tắt + mã bí mật ----
  var KEYBUF = '', GPEND = 0, KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'], KPOS = 0;
  document.addEventListener('keydown', function (e) {
    var k = e.key, t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    KPOS = (k.toLowerCase() === KONAMI[KPOS].toLowerCase()) ? KPOS + 1 : (k === 'ArrowUp' ? (KPOS === 2 ? 2 : 1) : 0);
    if (KPOS === KONAMI.length) { KPOS = 0; eggMatrix(); eggFind('konami'); return; }
    if (k === 'Escape' && TIP.open) { tipOpen(false); return; }
    if (k === '?') { e.preventDefault(); helpOpen(); return; }
    if (k === '/') {
      var q = V.querySelector('input[type=search], #f-q, #cheat-q, .filters .input');
      if (q) { e.preventDefault(); q.focus(); q.select && q.select(); }
      return;
    }
    if (GPEND && Date.now() - GPEND < 1200) {
      GPEND = 0;
      var GO = { h: '#/', b: '#/bai', c: '#/cuoc-thi', n: '#/nop', x: '#/xep-hang', v: '#/giao-vien/lop' };
      if (GO[k]) { e.preventDefault(); location.hash = GO[k]; return; }
    }
    if (k === 'g') { GPEND = Date.now(); }
    if (k === 'm') { tipOpen(!TIP.open); }
    if (k.length === 1) {
      KEYBUF = (KEYBUF + k.toLowerCase()).slice(-12);
      if (/pi$/.test(KEYBUF) && !/(api|epi|opi)$/.test(KEYBUF)) { KEYBUF = ''; eggPi(); eggFind('pi'); }
      else if (/chimxoai$/.test(KEYBUF)) { KEYBUF = ''; eggBird(); eggFind('chim'); }
      else if (/vao10$/.test(KEYBUF)) { KEYBUF = ''; eggVao10(); eggFind('vao10'); }
      else if (/fexivity$/.test(KEYBUF)) { KEYBUF = ''; eggFexivity(); }
      else if (/inf$/.test(KEYBUF) && !/(info|sinf|linf|binf)$/.test(KEYBUF)) { KEYBUF = ''; eggInf(); }
    }
  });
  // logo bấm 10 lần
  (function () {
    var n = 0, t = 0, brand = document.querySelector('.top .brand');
    if (!brand) return;
    brand.addEventListener('click', function () {
      var now = Date.now(); n = now - t < 900 ? n + 1 : 1; t = now;
      var lg = brand.querySelector('.logo');
      if (lg) { lg.classList.remove('egg-tap'); void lg.offsetWidth; lg.classList.add('egg-tap'); }
      if (n === 10) {
        n = 0;
        if (lg) { lg.classList.remove('egg-spin'); void lg.offsetWidth; lg.classList.add('egg-spin'); }
        fxCelebrate('10 điểm vào 10! 🎯', 'Bạn đã bấm logo đủ 10 lần', 1.2); eggFind('logo');
      }
    });
  })();
  // chân trang bấm 3 lần
  (function () {
    var f = document.querySelector('.foot');
    if (!f) return;
    f.addEventListener('click', function (e) { if (e.detail === 3) { eggCredits(); eggFind('credits'); } });
  })();
  // cú đêm & theo mùa (kiểm tra một lần khi mở web)
  (function () {
    var d = new Date(), hr = d.getHours(), key = 'on10.egg.day.' + d.toDateString();
    if (hr >= 22 || hr < 5) {
      var seen = false; try { seen = sessionStorage.getItem(key); sessionStorage.setItem(key, '1'); } catch (e) { /* bỏ qua */ }
      if (!seen) setTimeout(function () { toast('🦉 Cú đêm! Học khuya rồi – nhớ ngủ đủ giấc để mai học tốt hơn nhé.', 'ok'); }, 2500);
      eggFind('cu');
    }
    var m = d.getMonth() + 1, day = d.getDate();
    if (m === 12 && day >= 20 && day <= 26) {
      if (FX.level === 'full') eggSnow();
      setTimeout(function () { toast('🎄 Giáng sinh an lành! Chúc bạn một mùa lễ thật vui.', 'ok'); }, 4500);
      eggFind('mua');
    } else if ((m === 12 && day === 31) || (m === 1 && day === 1)) {
      setTimeout(function () { fxCelebrate('Chúc mừng năm mới! 🎆', 'Năm mới – điểm mới – trường mới', 1.4); }, 1500);
      eggFind('mua');
    }
  })();
  tipInit();
  new MutationObserver(function () { if (location.hash !== TIP.hash) { TIP.hash = location.hash; setTimeout(tipOnRoute, 1200); } }).observe(V, { childList: true });

  // ======================================================================
  // GÓC VUI: Tính nhẩm siêu tốc · Vòng quay may mắn · Đồng hồ tập trung + âm thanh · Đếm ngược ngày thi
  // + Thử thách hôm nay (trang Bài tập) + Giấy nháp (trang làm bài)
  // ======================================================================
  // @22 Góc vui và thử thách hằng ngày
  // lsGet và lsSet đọc, ghi dữ liệu JSON trong trình duyệt. Góc vui và phần ôn luyện cùng dùng hai hàm này.
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  function todayKey(t) { var d = t ? new Date(t) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayDiff(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
  PG_ICO.game = '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="14" r="1"/>';
  PG.vui = { re: /^#\/vui$/, kick: 'Học mà chơi – chơi mà học', ico: 'game', fx: 'stars' };
  TIPS.web.push(['Góc vui', 'Mệt thì ghé “Góc vui”: tính nhẩm siêu tốc, vòng quay chọn bài, đồng hồ tập trung có tiếng mưa.']);
  (function () {
    var nav = document.getElementById('nav'), xh = nav && nav.querySelector('a[data-key=xep-hang]');
    if (!nav || nav.querySelector('a[data-key=vui]')) return;
    var a = document.createElement('a'); a.href = '#/vui'; a.setAttribute('data-key', 'vui'); a.textContent = 'Góc vui';
    if (xh && xh.nextSibling) nav.insertBefore(a, xh.nextSibling); else nav.appendChild(a);
  })();

  // ---------------- Âm thanh (tự tạo bằng WebAudio, không cần tệp) ----------------
  var SND = { ctx: null, src: null, gain: null, kind: 'off', vol: 0.5 };
  function sndCtx() { if (!SND.ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; SND.ctx = new C(); } if (SND.ctx.state === 'suspended') SND.ctx.resume(); return SND.ctx; }
  function noiseBuf(c, type) {
    var n = c.sampleRate * 4, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0, p = [0, 0, 0];
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (type === 'pink') { p[0] = 0.997 * p[0] + w * 0.029591; p[1] = 0.985 * p[1] + w * 0.032534; p[2] = 0.95 * p[2] + w * 0.048056; d[i] = (p[0] + p[1] + p[2] + w * 0.05) * 1.6; }
      else d[i] = w * 0.5;
    }
    return b;
  }
  function sndPlay(kind) {
    sndStop(); SND.kind = kind;
    if (kind === 'off') return;
    var c = sndCtx(); if (!c) { toast('Trình duyệt không phát được âm thanh.', 'err'); return; }
    var s = c.createBufferSource(); s.buffer = noiseBuf(c, kind === 'white' ? 'white' : kind === 'rain' ? 'pink' : 'brown'); s.loop = true;
    var g = c.createGain(); g.gain.value = SND.vol * (kind === 'white' ? 0.25 : 0.6);
    var out = s;
    if (kind === 'rain') { var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900; out.connect(f); out = f; }
    if (kind === 'sea') {
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; out.connect(lp); out = lp;
      var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = SND.vol * 0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start(); SND.lfo = lfo;
    }
    out.connect(g); g.connect(c.destination); s.start();
    SND.src = s; SND.gain = g;
  }
  function sndStop() { try { if (SND.src) SND.src.stop(); if (SND.lfo) SND.lfo.stop(); } catch (e) { /* bỏ qua */ } SND.src = SND.lfo = null; SND.kind = 'off'; }
  function chime() {
    var c = sndCtx(); if (!c) return;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1);
    });
  }

  // ---------------- Đồng hồ tập trung (Pomodoro) ----------------
  var POMO = { mode: 'focus', len: { focus: 25 * 60, break: 5 * 60 }, left: 25 * 60, endAt: 0, run: false, timer: 0 };
  function pomoDone() { var d = lsGet('on10.pomo', {}); return d[todayKey()] || 0; }
  function pomoTick() {
    if (POMO.run) POMO.left = Math.max(0, Math.round((POMO.endAt - Date.now()) / 1000));
    if (POMO.run && POMO.left <= 0) {
      POMO.run = false; clearInterval(POMO.timer); chime();
      if (POMO.mode === 'focus') {
        var d = lsGet('on10.pomo', {}); d[todayKey()] = (d[todayKey()] || 0) + 1; lsSet('on10.pomo', d);
        if (typeof fxCelebrate === 'function') fxCelebrate('Xong một phiên!', 'Nghỉ 5 phút cho đầu óc thư giãn nhé ☕', 0.8);
        POMO.mode = 'break';
      } else { toast('Hết giờ nghỉ – vào phiên tập trung mới nào! 💪', 'ok'); POMO.mode = 'focus'; }
      POMO.left = POMO.len[POMO.mode];
    }
    pomoPaint();
  }
  function pomoStart() { if (POMO.run) return; sndCtx(); POMO.run = true; POMO.endAt = Date.now() + POMO.left * 1000; clearInterval(POMO.timer); POMO.timer = setInterval(pomoTick, 500); pomoPaint(); }
  function pomoPause() { if (!POMO.run) return; pomoTick(); POMO.run = false; clearInterval(POMO.timer); pomoPaint(); }
  function pomoReset(mode) { pomoPause(); POMO.mode = mode || POMO.mode; POMO.left = POMO.len[POMO.mode]; pomoPaint(); }
  function mmss(s) { return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }
  function pomoPaint() {
    var t = mmss(POMO.left), frac = 1 - POMO.left / POMO.len[POMO.mode];
    var el = document.getElementById('pm-time');
    if (el) {
      el.textContent = t;
      document.getElementById('pm-ring').style.setProperty('--p', (frac * 100).toFixed(2));
      document.getElementById('pm-mode').textContent = POMO.mode === 'focus' ? 'Tập trung' : 'Nghỉ ngơi';
      document.getElementById('pm-go').textContent = POMO.run ? '⏸ Tạm dừng' : '▶ Bắt đầu';
      document.getElementById('pm-card').classList.toggle('brk', POMO.mode === 'break');
      document.getElementById('pm-card').classList.toggle('run', POMO.run);
      document.getElementById('pm-done').textContent = pomoDone();
      $$('[data-pm-mode]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-pm-mode') === POMO.mode); });
    }
    var pill = document.getElementById('pomo-pill');
    if (!pill) { pill = document.createElement('a'); pill.id = 'pomo-pill'; pill.href = '#/vui'; document.body.appendChild(pill); }
    pill.hidden = !(POMO.run && location.hash !== '#/vui');
    pill.className = POMO.mode === 'break' ? 'brk' : '';
    pill.innerHTML = '<i aria-hidden="true">' + (POMO.mode === 'focus' ? '🎯' : '☕') + '</i><b>' + t + '</b><span>' + (POMO.mode === 'focus' ? 'tập trung' : 'nghỉ') + '</span>';
  }

  // ---------------- Tính nhẩm siêu tốc ----------------
  var SPRINT = { run: false, score: 0, combo: 0, left: 60, q: null, timer: 0, right: 0, wrong: 0 };
  function ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function sprintQ() {
    var t = ri(0, 8), a, b, q, ans;
    if (t === 0) { a = ri(12, 99); b = ri(12, 99); q = a + ' + ' + b; ans = a + b; }
    else if (t === 1) { a = ri(30, 150); b = ri(11, a - 1); q = a + ' − ' + b; ans = a - b; }
    else if (t === 2) { a = ri(3, 19); b = ri(3, 9); q = a + ' × ' + b; ans = a * b; }
    else if (t === 3) { a = ri(11, 25); q = a + '²'; ans = a * a; }
    else if (t === 4) { a = ri(4, 25); q = '√' + (a * a); ans = a; }
    else if (t === 5) { var pc = [10, 20, 25, 50, 75][ri(0, 4)]; b = ri(1, 12) * 20; q = pc + '% của ' + b; ans = b * pc / 100; }
    else if (t === 6) { a = ri(2, 9); var x = ri(-9, 12); b = ri(-15, 15); q = a + 'x ' + (b < 0 ? '− ' + (-b) : '+ ' + b) + ' = ' + (a * x + b) + ' → x ='; ans = x; }
    else if (t === 7) { a = ri(2, 10); q = '2^' + a; ans = Math.pow(2, a); }
    else { a = ri(2, 9); b = ri(2, 9); var c = a * b * ri(1, 4); q = c + ' : ' + a; ans = c / a; }
    return { q: q, ans: ans };
  }
  function sprintPaint() {
    var box = document.getElementById('sp-box'); if (!box) return;
    var best = lsGet('on10.sprint.best', 0);
    if (!SPRINT.run && !SPRINT.q) {
      box.innerHTML = '<div class="sp-intro"><div class="sp-big" aria-hidden="true">⚡</div><p>Trả lời càng nhiều phép tính càng tốt trong <b>60 giây</b>: cộng, trừ, nhân, chia, bình phương, căn, phần trăm, phương trình. Đúng liên tiếp 5 câu được +5 giây!</p>' +
        '<div class="sp-best">Kỉ lục của bạn: <b>' + best + '</b> điểm</div><button type="button" class="btn btn-primary sp-start" id="sp-start">Bắt đầu</button></div>';
      document.getElementById('sp-start').onclick = sprintStart;
      return;
    }
    if (!SPRINT.run) {
      var rec = SPRINT.score > 0 && SPRINT.score >= best;
      box.innerHTML = '<div class="sp-end"><div class="sp-big" aria-hidden="true">' + (rec ? '🏆' : '🎉') + '</div><div class="sp-res"><b>' + SPRINT.score + '</b> điểm</div>' +
        '<p>' + SPRINT.right + ' câu đúng · ' + SPRINT.wrong + ' câu sai' + (rec ? ' · <b class="sp-rec">Kỉ lục mới!</b>' : ' · kỉ lục ' + best) + '</p><button type="button" class="btn btn-primary sp-start" id="sp-start">Chơi lại</button></div>';
      document.getElementById('sp-start').onclick = sprintStart;
      return;
    }
    box.innerHTML = '<div class="sp-play"><div class="sp-top"><span class="sp-score">Điểm <b id="sp-score">' + SPRINT.score + '</b></span><span class="sp-combo" id="sp-combo"></span><span class="sp-left mono" id="sp-left">' + SPRINT.left + 's</span></div>' +
      '<div class="sp-bar"><i id="sp-bar"></i></div><div class="sp-q" id="sp-q">' + h(SPRINT.q.q) + '</div>' +
      '<form id="sp-f" class="sp-f" autocomplete="off">' +
      '<button type="button" id="sp-sign" class="btn" aria-label="Đổi dấu đáp số">±</button>' +
      '<input id="sp-in" class="input" inputmode="numeric" placeholder="Đáp số" aria-label="Đáp số"><button class="btn btn-primary" aria-label="Gửi đáp số">↵</button></form><div class="sp-fb" id="sp-fb" aria-live="polite"></div></div>';
    var inp = document.getElementById('sp-in'); inp.focus();
    var sign = document.getElementById('sp-sign');
    sign.onpointerdown = function (e) { e.preventDefault(); };
    sign.onclick = function () {
      var value = inp.value.trim();
      inp.value = /^[-−]/.test(value) ? value.slice(1) : '-' + value.replace(/^\+/, '');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    document.getElementById('sp-f').onsubmit = function (e) {
      e.preventDefault();
      var v = inp.value.trim().replace(',', '.').replace('−', '-');
      if (v === '' || v === '-') return;
      var fb = document.getElementById('sp-fb'), qEl = document.getElementById('sp-q');
      if (Number(v) === SPRINT.q.ans) {
        SPRINT.right++; SPRINT.combo++; SPRINT.score += SPRINT.combo >= 10 ? 3 : SPRINT.combo >= 5 ? 2 : 1;
        if (SPRINT.combo % 5 === 0) { SPRINT.left += 5; fb.innerHTML = '<span class="ok">+5 giây! Combo ' + SPRINT.combo + ' 🔥</span>'; }
        else fb.innerHTML = '<span class="ok">✓ Đúng</span>';
        qEl.classList.remove('sp-ok', 'fx-shake'); void qEl.offsetWidth; qEl.classList.add('sp-ok');
      } else {
        SPRINT.wrong++; SPRINT.combo = 0;
        fb.innerHTML = '<span class="bad">✗ ' + h(SPRINT.q.q) + ' = ' + SPRINT.q.ans + '</span>';
        qEl.classList.remove('sp-ok', 'fx-shake'); void qEl.offsetWidth; qEl.classList.add('fx-shake');
      }
      SPRINT.q = sprintQ(); qEl.textContent = SPRINT.q.q; inp.value = '';
      document.getElementById('sp-score').textContent = SPRINT.score;
      document.getElementById('sp-combo').textContent = SPRINT.combo >= 2 ? 'Combo x' + SPRINT.combo + (SPRINT.combo >= 5 ? ' 🔥' : '') : '';
    };
  }
  function sprintStart() {
    SPRINT = { run: true, score: 0, combo: 0, left: 60, q: sprintQ(), timer: 0, right: 0, wrong: 0, total: 60 };
    sprintPaint();
    SPRINT.timer = setInterval(function () {
      if (!document.getElementById('sp-box')) { clearInterval(SPRINT.timer); SPRINT.run = false; SPRINT.q = null; return; }
      SPRINT.left--;
      var l = document.getElementById('sp-left'), bar = document.getElementById('sp-bar');
      if (l) { l.textContent = SPRINT.left + 's'; l.classList.toggle('hot', SPRINT.left <= 10); }
      if (bar) bar.style.width = Math.max(0, Math.min(100, SPRINT.left / 60 * 100)) + '%';
      if (SPRINT.left <= 0) {
        clearInterval(SPRINT.timer); SPRINT.run = false;
        var best = lsGet('on10.sprint.best', 0);
        if (SPRINT.score > best) { lsSet('on10.sprint.best', SPRINT.score); if (typeof fxCelebrate === 'function') fxCelebrate('Kỉ lục mới!', SPRINT.score + ' điểm tính nhẩm ⚡', 1.2); }
        sprintPaint();
      }
    }, 1000);
  }

  // ---------------- Thử thách hôm nay ----------------
  // dailyPick chọn bài trong ngày. Khi nộp đúng bài đó, hàm bọc DB.submit bên dưới ghi ngày hoàn thành.
  function dailyPick(ps) {
    var t = todayKey(), cur = lsGet('on10.daily.pick', null);
    if (cur && cur.d === t && ps.some(function (p) { return p.id === cur.pid; })) return ps.find(function (p) { return p.id === cur.pid; });
    var pool = ps.filter(function (p) { return p.status !== 'ac'; });
    if (!pool.length) pool = ps;
    if (!pool.length) return null;
    var seed = 0; t.split('').forEach(function (c) { seed = (seed * 31 + c.charCodeAt(0)) % 100003; });
    var p = pool[seed % pool.length];
    lsSet('on10.daily.pick', { d: t, pid: p.id });
    return p;
  }
  function dailyStreak() {
    var done = lsGet('on10.daily.done', []), t = todayKey();
    if (!done.length) return 0;
    var last = done[done.length - 1];
    if (dayDiff(last, t) > 1) return 0;
    var n = 1;
    for (var i = done.length - 1; i > 0; i--) { if (dayDiff(done[i - 1], done[i]) === 1) n++; else break; }
    return n;
  }
  var fxSubmit2 = DB.submit;
  DB.submit = async function (pid) {
    var r = await fxSubmit2.apply(DB, arguments);
    var pick = lsGet('on10.daily.pick', null), t = todayKey();
    if (r && r.verdict === 'AC' && pick && pick.d === t && pick.pid === pid) {
      var done = lsGet('on10.daily.done', []);
      if (done[done.length - 1] !== t) {
        done.push(t); lsSet('on10.daily.done', done.slice(-400));
        setTimeout(function () { toast('🌞 Hoàn thành Thử thách hôm nay! Chuỗi ' + dailyStreak() + ' ngày', 'ok'); }, 4200);
      }
    }
    return r;
  };
  function dailyHtml(p) {
    if (!p) return '';
    var done = lsGet('on10.daily.done', []).slice(-1)[0] === todayKey(), st = dailyStreak();
    return '<section class="dc-card' + (done ? ' done' : '') + '">' +
      '<div class="dc-sun" aria-hidden="true">' + (done ? '✅' : '🌞') + '</div>' +
      '<div class="dc-m"><div class="dc-k">Thử thách hôm nay · ' + new Date().toLocaleDateString('vi-VN') + '</div>' +
        '<b class="dc-t">' + h(p.id) + ' · ' + R.inline(p.tieu_de) + '</b>' +
        '<span class="dc-s">' + h(p.dang || '') + (p.do_kho ? ' · ' + (KHO[p.do_kho] || '') : '') + '</span></div>' +
      '<div class="dc-r"><span class="dc-streak" title="Số ngày liên tiếp hoàn thành thử thách">🔥 <b>' + st + '</b> ngày</span>' +
        '<a class="btn ' + (done ? '' : 'btn-primary') + '" href="#/bai/' + h(p.id) + '">' + (done ? 'Xem lại' : 'Làm ngay →') + '</a></div>' +
    '</section>';
  }

  // ---------------- Trang Góc vui ----------------
  // viewFun dựng trang #/vui và gắn các trò chơi. fun2Mount bổ sung nhóm tiện ích thứ hai.
  async function viewFun() {
    var ps = [];
    try { ps = (await DB.listProblems()).filter(function (p) { return !p.rieng; }); } catch (e) { ps = []; }
    var me = await DB.me(), exam = lsGet('on10.exam', '');
    V.innerHTML =
      '<div class="page-head"><h1>Góc vui</h1><span class="muted">10 hoạt động</span></div>' +
      '<p class="muted lead">Nghỉ giải lao mà vẫn giỏi Toán: nuôi thú cưng, mở rương báu, đấu với rô-bốt, thi tính nhẩm, lật thẻ công thức, vẽ đồ thị và nhiều thứ nữa.</p>' +
      '<nav class="fv-jump" aria-label="Đi tới">' + [['fv-pet', '🐣', 'Bạn đồng hành'], ['fv-game', '🎮', 'Trò chơi'], ['fv-hoc', '🧠', 'Học vui'], ['fv-tool', '⏱', 'Tiện ích']].map(function (x) { return '<a href="#' + x[0] + '" data-jump="' + x[0] + '"><span aria-hidden="true">' + x[1] + '</span>' + x[2] + '</a>'; }).join('') + '</nav>' +
      (me ? dailyHtml(dailyPick(ps)) : '') +
      '<div id="fv-pet-slot"></div>' +
      '<h2 class="ol-h fv-h" id="fv-game">🎮 Trò chơi &amp; tiện ích</h2><span id="fv-tool"></span>' +
      '<div class="fun-grid">' +
        '<section class="card fun-card sp-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">⚡</span><div><h2>Tính nhẩm siêu tốc</h2><p class="muted small">60 giây · cộng dồn combo</p></div></div><div id="sp-box" class="sp-box"></div></section>' +
        '<section class="card fun-card wh-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">🎡</span><div><h2>Vòng quay may mắn</h2><p class="muted small">Không biết làm bài nào? Để vòng quay chọn!</p></div></div><div id="wh-box"></div></section>' +
        '<section class="card fun-card pm-card" id="pm-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">🍅</span><div><h2>Đồng hồ tập trung</h2><p class="muted small">25 phút học · 5 phút nghỉ · hôm nay xong <b id="pm-done">0</b> phiên</p></div></div>' +
          '<div class="pm-modes"><button type="button" data-pm-mode="focus">Tập trung 25′</button><button type="button" data-pm-mode="break">Nghỉ 5′</button></div>' +
          '<div class="pm-ring" id="pm-ring"><div><b id="pm-time" class="mono">25:00</b><span id="pm-mode">Tập trung</span></div></div>' +
          '<div class="pm-act"><button type="button" class="btn btn-primary" id="pm-go">▶ Bắt đầu</button><button type="button" class="btn" id="pm-reset">↺ Đặt lại</button></div>' +
          '<div class="pm-snd"><label for="pm-s">Âm thanh nền</label><select id="pm-s" class="input"><option value="off">Tắt</option><option value="rain">🌧 Tiếng mưa</option><option value="sea">🌊 Sóng biển</option><option value="brown">🌫 Tiếng ồn nâu (ấm)</option><option value="white">📻 Tiếng ồn trắng</option></select>' +
            '<input type="range" id="pm-v" min="0" max="100" value="' + Math.round(SND.vol * 100) + '" aria-label="Âm lượng"></div></section>' +
        '<section class="card fun-card cd-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">⏳</span><div><h2>Đếm ngược ngày thi</h2><p class="muted small">Đặt ngày thi vào 10 của bạn</p></div></div>' +
          '<div class="cd-in"><input type="date" id="cd-date" class="input" value="' + h(exam) + '" aria-label="Ngày thi"><button type="button" class="btn" id="cd-save">Lưu</button></div>' +
          '<div id="cd-box" class="cd-box"></div></section>' +
      '</div>';

    // vòng quay
    var pool = ps.filter(function (p) { return p.status !== 'ac'; });
    if (pool.length < 4) pool = ps.slice();
    pool = pool.sort(function () { return Math.random() - 0.5; }).slice(0, 8);
    var WC = ['#C9A45E', '#4E7BD6', '#3F8C62', '#C4564B', '#8A63C9', '#D7A13E', '#2FB3A0', '#E46B9C'], n = pool.length, seg = 360 / Math.max(n, 1), rot = 0;
    var wb = document.getElementById('wh-box');
    if (!n) wb.innerHTML = '<p class="muted">Chưa có bài nào trong ngân hàng.</p>';
    else {
      var paths = pool.map(function (p, i) {
        var a0 = (i * seg - 90) * Math.PI / 180, a1 = ((i + 1) * seg - 90) * Math.PI / 180, r = 100, mid = ((i + 0.5) * seg - 90) * Math.PI / 180;
        return '<path d="M0 0 L' + (r * Math.cos(a0)).toFixed(2) + ' ' + (r * Math.sin(a0)).toFixed(2) + ' A' + r + ' ' + r + ' 0 0 1 ' + (r * Math.cos(a1)).toFixed(2) + ' ' + (r * Math.sin(a1)).toFixed(2) + ' Z" fill="' + WC[i % WC.length] + '"/>' +
          '<text x="' + (62 * Math.cos(mid)).toFixed(2) + '" y="' + (62 * Math.sin(mid)).toFixed(2) + '" transform="rotate(' + ((i + 0.5) * seg).toFixed(1) + ' ' + (62 * Math.cos(mid)).toFixed(2) + ' ' + (62 * Math.sin(mid)).toFixed(2) + ')">' + h(p.id) + '</text>';
      }).join('');
      wb.innerHTML = '<div class="wh-wrap"><div class="wh-pin" aria-hidden="true">▼</div><svg class="wh" id="wh" viewBox="-104 -104 208 208" role="img" aria-label="Vòng quay chọn bài"><g id="wh-g">' + paths + '</g><circle r="16" fill="#0B1526"/><circle r="6" fill="#EBD3A0"/></svg></div>' +
        '<div class="wh-act"><button type="button" class="btn btn-primary" id="wh-go">🎲 Quay!</button></div><div id="wh-res" class="wh-res" aria-live="polite"></div>';
      document.getElementById('wh-go').onclick = function () {
        var g = document.getElementById('wh-g'), btn = this, k = Math.floor(Math.random() * n);
        btn.disabled = true; document.getElementById('wh-res').innerHTML = '';
        rot = rot - (rot % 360) + 360 * 6 + (360 - (k + 0.5) * seg);
        g.style.transition = 'transform 4.6s cubic-bezier(0.15, 0.7, 0.12, 1)';
        g.style.transform = 'rotate(' + rot + 'deg)';
        setTimeout(function () {
          btn.disabled = false;
          var p = pool[k];
          document.getElementById('wh-res').innerHTML = '<div class="wh-hit"><span>Bài may mắn của bạn</span><b>' + h(p.id) + ' · ' + R.inline(p.tieu_de) + '</b><em>' + h(p.dang || '') + '</em><a class="btn btn-primary btn-sm" href="#/bai/' + h(p.id) + '">Làm bài này →</a></div>';
          if (typeof fxConfetti === 'function' && FX.level === 'full') fxConfetti(0.4);
        }, 4700);
      };
    }
    // đồng hồ
    $$('[data-pm-mode]').forEach(function (b) { b.onclick = function () { pomoReset(b.getAttribute('data-pm-mode')); }; });
    document.getElementById('pm-go').onclick = function () { if (POMO.run) pomoPause(); else pomoStart(); };
    document.getElementById('pm-reset').onclick = function () { pomoReset(); };
    var sel = document.getElementById('pm-s'); sel.value = SND.kind;
    sel.onchange = function () { sndPlay(sel.value); };
    document.getElementById('pm-v').oninput = function (e) { SND.vol = e.target.value / 100; if (SND.kind !== 'off') sndPlay(SND.kind); };
    pomoPaint();
    // đếm ngược
    function cdPaint() {
      var box = document.getElementById('cd-box'); if (!box) { clearInterval(cdPaint.t); return; }
      var d = lsGet('on10.exam', '');
      if (!d) { box.innerHTML = '<p class="muted small">Chọn ngày thi rồi bấm Lưu – ngày thi chính thức xem theo thông báo của Sở GD&ĐT.</p>'; return; }
      var ms = new Date(d + 'T07:30:00') - Date.now();
      if (ms <= 0) { box.innerHTML = '<div class="cd-done">🎓 Đã tới ngày thi – chúc bạn bình tĩnh, tự tin và thành công!</div>'; return; }
      var s = Math.floor(ms / 1000), u = [[Math.floor(s / 86400), 'ngày'], [Math.floor(s % 86400 / 3600), 'giờ'], [Math.floor(s % 3600 / 60), 'phút'], [s % 60, 'giây']];
      box.innerHTML = '<div class="cd-units">' + u.map(function (x, i) { return '<div class="cd-u' + (i === 3 ? ' tick' : '') + '"><b class="mono">' + (i ? pad(x[0]) : x[0]) + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>' +
        '<p class="cd-say">' + (u[0][0] > 100 ? 'Còn nhiều thời gian – mỗi ngày một ít là đủ.' : u[0][0] > 30 ? 'Giai đoạn tăng tốc! Ôn lại các dạng còn yếu.' : 'Nước rút! Làm đề thi thử và ngủ đủ giấc nhé.') + '</p>';
    }
    document.getElementById('cd-save').onclick = function () { lsSet('on10.exam', document.getElementById('cd-date').value); cdPaint(); toast('Đã lưu ngày thi', 'ok'); };
    clearInterval(cdPaint.t); cdPaint(); cdPaint.t = setInterval(cdPaint, 1000);
    // tính nhẩm
    if (!SPRINT.run) SPRINT.q = null;
    sprintPaint();
    await fun2Mount(me);
  }
  ROUTES.splice(1, 0, [/^#\/vui$/, viewFun, 'Góc vui']);

  // ---------------- Thử thách hôm nay trên trang Bài tập ----------------
  new MutationObserver(function () {
    if (location.hash !== '#/bai' || V.querySelector('.dc-card')) return;
    var head = V.querySelector('.page-head');
    if (!head) return;
    DB.me().then(function (me) {
      if (!me) return;
      return DB.listProblems().then(function (ps) {
        var p = dailyPick(ps.filter(function (x) { return !x.rieng; }));
        if (!p || V.querySelector('.dc-card') || location.hash !== '#/bai') return;
        var wrap = document.createElement('div'); wrap.innerHTML = dailyHtml(p);
        head.parentNode.insertBefore(wrap.firstChild, head.nextSibling);
      });
    }).catch(function () { /* bỏ qua */ });
  }).observe(V, { childList: true });

  new MutationObserver(function () { pomoPaint(); }).observe(V, { childList: true });

  // ======================================================================
  // ÔN LUYỆN: Sổ lỗi sai (ôn lặp lại ngắt quãng) · Thi thử theo ma trận đề · Lộ trình học cá nhân
  // Dữ liệu riêng của từng học sinh lưu trên trình duyệt: on10.ol.<loại>.<id người dùng>
  // ======================================================================
  var OL_IV = [1, 3, 7, 14, 30];             // khoảng ôn sau mỗi bậc (ngày)
  var OL_BUSY = false;                         // đang chấm đề thi thử → không xử lý từng lượt nộp
  // @23 Sổ lỗi sai, thi thử và lộ trình
  // olKey tách dữ liệu theo tài khoản và hoạt động. Các hàm nb… quản lý sổ lỗi sai,
  // viewMock mở thi thử, viewPlan hiển thị lộ trình cá nhân.
  function olKey(uid, k) { return 'on10.ol.' + k + '.' + uid; }
  function addDays(k, n) { var d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return todayKey(d.getTime()); }
  function weekStart(k) { var d = new Date((k || todayKey()) + 'T12:00:00'); return addDays(todayKey(d.getTime()), -((d.getDay() + 6) % 7)); }
  function dmy(k) { var a = k.split('-'); return a[2] + '/' + a[1]; }
  function dueLabel(k) {
    var n = dayDiff(todayKey(), k);
    return n < 0 ? 'quá hạn ' + (-n) + ' ngày' : n === 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : 'sau ' + n + ' ngày (' + dmy(k) + ')';
  }
  function olShuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  async function olMe() { try { return await DB.me(); } catch (e) { return null; } }
  async function olProblems() { try { return (await DB.listProblems()).filter(function (p) { return !p.rieng && !p.thuoc_thi; }); } catch (e) { return []; } }
  function olMap(ps) { var m = {}; ps.forEach(function (p) { m[p.id] = p; }); return m; }

  PG_ICO.route = '<path d="M5 19c3-1 4-4 7-4s4 2 7 1"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="6" r="2"/><path d="M19 8v3M12 15c-1-3 2-5 5-6"/>';
  PG.ol = { re: /^#\/on-luyen(\/(loi-sai|thi-thu|lo-trinh))?$/, kick: 'Ôn đúng chỗ yếu · tiến bộ mỗi tuần', ico: 'route', fx: 'stars' };
  TIPS.web.push(['Sổ lỗi sai', 'Bài nào làm sai sẽ tự vào “Sổ lỗi sai”. Ôn lại đúng hẹn 5 lần là coi như đã thuộc!']);
  TIPS.web.push(['Thi thử', 'Vào Ôn luyện → Thi thử để tự tạo đề theo ma trận Dễ – Trung bình – Khó, có tính giờ và chấm thang 10.']);
  (function () {
    var nav = document.getElementById('nav'), bai = nav && nav.querySelector('a[data-key=bai]');
    if (!nav || nav.querySelector('a[data-key=on-luyen]')) return;
    var a = document.createElement('a'); a.href = '#/on-luyen'; a.setAttribute('data-key', 'on-luyen'); a.innerHTML = 'Ôn luyện<i class="ol-badge" hidden></i>';
    if (bai && bai.nextSibling) nav.insertBefore(a, bai.nextSibling); else nav.appendChild(a);
  })();

  // ---------------- Sổ lỗi sai ----------------
  function nbLoad(uid) { return lsGet(olKey(uid, 'loi'), {}); }
  function nbSave(uid, nb) { lsSet(olKey(uid, 'loi'), nb); }
  function nbWrong(nb, pid, at) {
    var it = nb[pid], d = todayKey(at);
    if (!it) nb[pid] = { box: 0, due: addDays(d, 1), added: at, wrong: 1, rev: 0 };
    else { it.wrong = (it.wrong || 0) + 1; it.box = 0; it.due = addDays(d, 1); it.done = false; it.removed = false; it.doneAt = null; }
  }
  function nbRight(nb, pid, at) {
    var it = nb[pid], d = todayKey(at);
    if (!it || it.done || it.removed || d < it.due) return null;
    it.rev = (it.rev || 0) + 1; it.last = at;
    if (it.box >= OL_IV.length - 1) { it.done = true; it.doneAt = at; return 'done'; }
    it.box++; it.due = addDays(d, OL_IV[it.box]);
    return 'up';
  }
  // Đọc các lượt nộp mới (kể cả nộp trên máy khác khi dùng máy chủ) và cập nhật sổ
  // nbSync đọc các lượt nộp sau mốc seen theo thứ tự thời gian. Sai thì thêm vào sổ, đúng thì cập nhật bậc ôn.
  async function nbSync(me) {
    var nb = nbLoad(me.id), seenK = olKey(me.id, 'seen'), seen = lsGet(seenK, 0), ev = [];
    var subs = [];
    try { subs = await DB.submissions({ mine: true, limit: 20000 }); } catch (e) { return { nb: nb, ev: ev }; }
    subs.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (s) {
      if (s.at <= seen) return;
      if (s.verdict === 'WA') nbWrong(nb, s.pid, s.at);
      else if (s.verdict === 'AC') { var r = nbRight(nb, s.pid, s.at); if (r) ev.push({ pid: s.pid, kind: r }); }
      seen = Math.max(seen, s.at);
    });
    nbSave(me.id, nb); lsSet(seenK, seen);
    return { nb: nb, ev: ev };
  }
  function nbActive(nb) { return Object.keys(nb).filter(function (k) { return !nb[k].removed && !nb[k].done; }); }
  function nbDue(nb) { var t = todayKey(); return nbActive(nb).filter(function (k) { return nb[k].due <= t; }).sort(function (a, b) { return nb[a].due < nb[b].due ? -1 : nb[a].due > nb[b].due ? 1 : 0; }); }
  async function olBadge() {
    var me = await olMe(), b = document.querySelector('#nav a[data-key=on-luyen] .ol-badge');
    if (!b) return;
    if (!me) { b.hidden = true; return; }
    var n = nbDue(nbLoad(me.id)).length;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
    b.title = n + ' bài đến hạn ôn';
  }
  var olSubmit0 = DB.submit;
  DB.submit = async function () {
    var r = await olSubmit0.apply(DB, arguments);
    if (!OL_BUSY && r && (r.verdict === 'AC' || r.verdict === 'WA')) {
      var me = await olMe();
      if (me) {
        var res = await nbSync(me), nd = nbDue(res.nb);
        res.ev.forEach(function (e) {
          var it = res.nb[e.pid];
          setTimeout(function () {
            toast(e.kind === 'done' ? '📗 ' + e.pid + ' đã thuộc – rời khỏi sổ lỗi sai!' : '📕 Ôn xong ' + e.pid + ' · lần ôn tới: ' + dmy(it.due) + (nd.length ? ' · còn ' + nd.length + ' bài đến hạn' : ''), 'ok');
          }, 3000);
        });
        olBadge();
      }
    }
    return r;
  };

  function olTabs(cur) {
    var T = [['lo-trinh', '🧭', 'Lộ trình'], ['loi-sai', '📕', 'Sổ lỗi sai'], ['thi-thu', '📝', 'Thi thử'], ['du-doan', '📈', 'Dự đoán điểm'], ['ly-thuyet', '📘', 'Lý thuyết'], ['hinh-hoc', '📐', 'Hình học'], ['thach-dau', '⚔️', 'Thách đấu'], ['giai-dau', '🏆', 'Giải đấu']];
    return '<nav class="ol-tabs" aria-label="Ôn luyện">' + T.map(function (t) {
      return '<a href="#/on-luyen/' + t[0] + '" class="' + (t[0] === cur ? 'on' : '') + '"' + (t[0] === cur ? ' aria-current="page"' : '') + '><span aria-hidden="true">' + t[1] + '</span>' + t[2] + '</a>';
    }).join('') + '</nav>';
  }
  function olNeedLogin(title) {
    V.innerHTML = '<div class="page-head"><h1>' + title + '</h1></div><p class="muted lead">Đăng nhập để có sổ lỗi sai, đề thi thử và lộ trình của riêng bạn.</p>' +
      '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">🔒</div><a class="btn btn-primary" href="#/dang-nhap">Đăng nhập</a></div>';
  }
  function boxDots(it) {
    var s = '';
    for (var i = 0; i < OL_IV.length; i++) s += '<i class="' + (it.done || i < it.box ? 'on' : i === it.box ? 'cur' : '') + '"></i>';
    return '<span class="nb-dots" title="Bậc ôn ' + (it.done ? OL_IV.length : it.box + 1) + '/' + OL_IV.length + '">' + s + '</span>';
  }

  async function viewMistakes() {
    var me = await olMe();
    if (!me) { olNeedLogin('Sổ lỗi sai'); return; }
    var ps = await olProblems(), pm = olMap(ps), nb = (await nbSync(me)).nb;
    var keys = Object.keys(nb).filter(function (k) { return pm[k] && !nb[k].removed; });
    var act = keys.filter(function (k) { return !nb[k].done; }), done = keys.filter(function (k) { return nb[k].done; });
    var t = todayKey(), due = act.filter(function (k) { return nb[k].due <= t; }).sort(function (a, b) { return nb[a].due < nb[b].due ? -1 : 1; });
    var later = act.filter(function (k) { return nb[k].due > t; }).sort(function (a, b) { return nb[a].due < nb[b].due ? -1 : nb[a].due > nb[b].due ? 1 : 0; });
    var dangs = {}; keys.forEach(function (k) { dangs[pm[k].dang] = (dangs[pm[k].dang] || 0) + 1; });
    function card(k, i) {
      var p = pm[k], it = nb[k];
      return '<article class="nb-card' + (it.done ? ' done' : it.due <= t ? ' due' : '') + '" data-dang="' + h(p.dang) + '" style="--i:' + (i % 12) + '">' +
        '<div class="nb-top"><span class="mono nb-id">' + h(p.id) + '</span>' + khoChip(p.do_kho) + boxDots(it) + '</div>' +
        '<b class="nb-t">' + R.inline(p.tieu_de) + '</b><span class="nb-d">' + h(p.dang) + '</span>' +
        '<div class="nb-meta"><span>❌ sai ' + (it.wrong || 1) + ' lần</span><span>' + (it.done ? '📗 đã thuộc ' + fmtTime(it.doneAt) : '⏰ ôn ' + dueLabel(it.due)) + '</span></div>' +
        '<div class="nb-act"><a class="btn ' + (it.due <= t && !it.done ? 'btn-primary' : '') + ' btn-sm" href="#/bai/' + h(p.id) + '">' + (it.done ? 'Làm lại' : it.due <= t ? 'Ôn ngay →' : 'Xem bài') + '</a>' +
          '<button type="button" class="nb-rm" data-rm="' + h(p.id) + '" title="Bỏ khỏi sổ" aria-label="Bỏ ' + h(p.id) + ' khỏi sổ">×</button></div></article>';
    }
    var groups = {}; later.forEach(function (k) { (groups[nb[k].due] = groups[nb[k].due] || []).push(k); });
    V.innerHTML =
      '<div class="page-head"><h1>Sổ lỗi sai</h1><span class="muted">' + act.length + ' bài đang ôn</span></div>' +
      '<p class="muted lead">Mỗi bài làm sai tự vào sổ. Ôn lại đúng hẹn 1 → 3 → 7 → 14 → 30 ngày; làm sai thì quay về bậc đầu. Qua đủ 5 lần là đã thuộc.</p>' +
      olTabs('loi-sai') +
      '<div class="ol-stats">' +
        '<div class="ol-st hot"><b data-count="' + due.length + '">' + due.length + '</b><span>Cần ôn hôm nay</span></div>' +
        '<div class="ol-st"><b data-count="' + later.length + '">' + later.length + '</b><span>Đang chờ đến hạn</span></div>' +
        '<div class="ol-st ok"><b data-count="' + done.length + '">' + done.length + '</b><span>Đã thuộc</span></div>' +
        '<div class="ol-st"><b data-count="' + keys.length + '">' + keys.length + '</b><span>Lỗi đã gặp</span></div>' +
      '</div>' +
      (keys.length ? '<div class="nb-bar">' + (due.length ? '<a class="btn btn-primary" href="#/bai/' + h(due[0]) + '">▶ Ôn lần lượt (' + due.length + ' bài)</a>' : '<span class="nb-ok">🎉 Hôm nay không còn bài nào đến hạn.</span>') +
        '<label class="nb-f">Dạng <select id="nb-f" class="input"><option value="">Tất cả</option>' + Object.keys(dangs).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).map(function (d) { return '<option value="' + h(d) + '">' + h(d) + ' (' + dangs[d] + ')</option>'; }).join('') + '</select></label></div>' : '') +
      (!keys.length ? '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">📗</div><h2>Sổ còn trống</h2><p class="muted">Khi bạn nộp sai một bài, bài đó sẽ tự xuất hiện ở đây để ôn lại đúng lúc.</p><a class="btn btn-primary" href="#/bai">Đi làm bài</a></div>' : '') +
      (due.length ? '<h2 class="ol-h">⏰ Đến hạn hôm nay</h2><div class="nb-grid">' + due.map(card).join('') + '</div>' : '') +
      (later.length ? '<h2 class="ol-h">🗓 Lịch ôn sắp tới</h2><div class="nb-tl">' + Object.keys(groups).sort().map(function (d) {
        return '<div class="nb-day"><div class="nb-dl"><b>' + dmy(d) + '</b><span>' + dueLabel(d) + '</span></div><div class="nb-grid">' + groups[d].map(card).join('') + '</div></div>';
      }).join('') + '</div>' : '') +
      (done.length ? '<details class="nb-done"><summary>📗 Đã thuộc (' + done.length + ')</summary><div class="nb-grid">' + done.map(card).join('') + '</div></details>' : '');
    countUp(V);
    var f = document.getElementById('nb-f');
    if (f) f.onchange = function () { $$('.nb-card').forEach(function (c) { c.hidden = !!f.value && c.getAttribute('data-dang') !== f.value; }); };
    $$('[data-rm]').forEach(function (b) {
      b.onclick = function () {
        if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Bỏ?'; setTimeout(function () { b.classList.remove('sure'); b.textContent = '×'; }, 3000); return; }
        var x = nbLoad(me.id), id = b.getAttribute('data-rm'); if (x[id]) x[id].removed = true; nbSave(me.id, x);
        toast('Đã bỏ ' + id + ' khỏi sổ. Nếu làm sai lại, bài sẽ tự vào sổ.', 'ok'); olBadge(); viewMistakes();
      };
    });
    hocLoiBlock(me, V.querySelector('.ol-stats'));
    olBadge();
  }

  // Băng nhắc trên trang làm bài
  new MutationObserver(function () {
    var m = /^#\/bai\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!m || V.querySelector('.ol-pb')) return;
    var main = V.querySelector('.col-main'); if (!main) return;
    olMe().then(function (me) {
      if (!me || V.querySelector('.ol-pb') || location.hash !== m[0]) return;
      var it = nbLoad(me.id)[m[1]];
      if (!it || it.removed) return;
      var d = document.createElement('div'), t = todayKey();
      d.className = 'ol-pb' + (it.done ? ' done' : it.due <= t ? ' due' : '');
      d.innerHTML = '<span class="ol-pb-i" aria-hidden="true">' + (it.done ? '📗' : '📕') + '</span><div><b>' + (it.done ? 'Bài đã thuộc trong sổ lỗi sai' : 'Bài trong sổ lỗi sai · bậc ' + (it.box + 1) + '/' + OL_IV.length) + '</b>' +
        '<span>' + (it.done ? 'Bạn đã ôn đủ 5 lần. Làm lại thoải mái!' : it.due <= t ? 'Đến hạn ôn hôm nay – làm đúng để lên bậc.' : 'Lần ôn tới: ' + dueLabel(it.due) + '. Làm đúng trước hạn không tính lên bậc.') + '</span></div>' +
        boxDots(it) + '<a class="btn btn-sm" href="#/on-luyen/loi-sai">Sổ lỗi sai</a>';
      var cr = main.querySelector('.crumbs');
      main.insertBefore(d, cr ? cr.nextSibling : main.firstChild);
    });
  }).observe(V, { childList: true });

  // ---------------- Thi thử theo ma trận đề ----------------
  var OL_MT = {
    'co-ban': { ten: 'Cơ bản', m: [50, 40, 10], mo: 'Củng cố kiến thức nền' },
    'chuan': { ten: 'Chuẩn vào 10', m: [40, 40, 20], mo: 'Gần cấu trúc đề thi thật' },
    'nang-cao': { ten: 'Nâng cao', m: [20, 40, 40], mo: 'Thử sức trường chuyên' }
  };
  var OL_KC = ['#3F8C62', '#D7A13E', '#C4564B'];
  function olExams(uid) { return lsGet(olKey(uid, 'thi'), []); }
  function rating(s) { return s >= 9 ? ['Xuất sắc', '🏆'] : s >= 8 ? ['Giỏi', '🌟'] : s >= 6.5 ? ['Khá', '👍'] : s >= 5 ? ['Trung bình', '💪'] : ['Cần cố gắng', '📚']; }
  function fmt10(x) { return (Math.round(x * 100) / 100).toString().replace('.', ','); }
  // olGen chọn câu cho đề thi thử. viewMockRun lưu tiến độ làm bài, viewMockResult hiển thị kết quả.
  function olGen(ps, o, dashDangs) {
    var pool = ps.filter(function (p) { return o.dangs.indexOf(p.dang) >= 0 && p.loai !== 'tu_luan'; });
    var n = Math.min(o.n, pool.length), m = OL_MT[o.mt].m;
    var t1 = Math.round(n * m[0] / 100), t2 = Math.round(n * m[1] / 100), want = { 1: t1, 2: t2, 3: n - t1 - t2 };
    var lv = {}; (dashDangs || []).forEach(function (d) { lv[d.dang] = d; });
    function weak(d) { var x = lv[d]; return x && (x.level === 'weak' || x.level === 'mid') ? 1 : 0; }
    var chosen = {}, out = [];
    function take(k, t) {
      var cand = pool.filter(function (p) { return !chosen[p.id] && (k === 0 || +p.do_kho === k); });
      var by = {};
      olShuffle(cand).sort(function (a, b) { return (o.moi ? (a.status === 'ac') - (b.status === 'ac') : 0); }).forEach(function (p) { (by[p.dang] = by[p.dang] || []).push(p); });
      var order = olShuffle(Object.keys(by));
      if (o.yeu) order.sort(function (a, b) { return weak(b) - weak(a); });
      var got = 0, round = 0;
      while (got < t && order.some(function (d) { return by[d].length; })) {
        order.forEach(function (d) {
          if (got >= t || !by[d].length) return;
          if (o.yeu && round % 2 === 1 && !weak(d)) return;   // dạng yếu được lấy gấp đôi
          var p = by[d].shift(); chosen[p.id] = 1; out.push(p); got++;
        });
        round++;
        if (round > 400) break;
      }
      return got;
    }
    var miss = 0;
    [1, 2, 3].forEach(function (k) { miss += want[k] - take(k, want[k]); });
    if (miss > 0) take(0, miss);
    return out.sort(function (a, b) { return (+a.do_kho || 0) - (+b.do_kho || 0); });
  }
  function scoreChart(list) {
    var L = list.slice(0, 12).reverse();
    if (L.length < 2) return '';
    var W = 560, H = 170, px = function (i) { return 30 + i * (W - 50) / (L.length - 1); }, py = function (s) { return 18 + (10 - s) * (H - 40) / 10; };
    var pts = L.map(function (e, i) { return px(i).toFixed(1) + ',' + py(e.diem).toFixed(1); });
    return '<svg class="tt-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Biểu đồ điểm các lần thi thử">' +
      [0, 5, 8, 10].map(function (s) { return '<line x1="30" x2="' + (W - 20) + '" y1="' + py(s) + '" y2="' + py(s) + '" class="g' + (s === 8 ? ' g8' : '') + '"/><text x="22" y="' + (py(s) + 4) + '">' + s + '</text>'; }).join('') +
      '<polygon points="' + px(0) + ',' + py(0) + ' ' + pts.join(' ') + ' ' + px(L.length - 1) + ',' + py(0) + '" class="area"/>' +
      '<polyline points="' + pts.join(' ') + '" class="ln"/>' +
      L.map(function (e, i) { return '<circle cx="' + px(i).toFixed(1) + '" cy="' + py(e.diem).toFixed(1) + '" r="5"><title>' + fmt10(e.diem) + ' điểm · ' + fmtTime(e.at) + '</title></circle>'; }).join('') + '</svg>';
  }

  async function viewMock() {
    var me = await olMe();
    if (!me) { olNeedLogin('Thi thử'); return; }
    var ps = await olProblems(), dash = null;
    try { dash = await DB.dashboard(); } catch (e) { dash = null; }
    var dd = dash ? dash.dangs : [], hist = olExams(me.id), cur = lsGet(olKey(me.id, 'exam'), null);
    var allDang = {}; ps.forEach(function (p) { allDang[p.dang] = (allDang[p.dang] || 0) + 1; });
    var DL = Object.keys(allDang).sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    var o = Object.assign({ n: 20, mins: 45, mt: 'chuan', dangs: DL.slice(), moi: true, yeu: false }, lsGet(olKey(me.id, 'thiopt'), {}));
    o.dangs = o.dangs.filter(function (d) { return allDang[d]; }); if (!o.dangs.length) o.dangs = DL.slice();
    var best = hist.reduce(function (m, e) { return Math.max(m, e.diem); }, 0), avg = hist.length ? hist.slice(0, 5).reduce(function (s, e) { return s + e.diem; }, 0) / Math.min(5, hist.length) : 0;
    V.innerHTML =
      '<div class="page-head"><h1>Thi thử</h1><span class="muted">' + hist.length + ' đề đã làm</span></div>' +
      '<p class="muted lead">Tự tạo đề từ ngân hàng bài theo ma trận Dễ – Trung bình – Khó, làm có tính giờ và chấm thang điểm 10.</p>' +
      olTabs('thi-thu') +
      (cur ? '<div class="tt-resume"><span aria-hidden="true">⏳</span><div><b>Bạn đang có một đề làm dở (' + cur.pids.length + ' câu)</b><span>' + (cur.endsAt > Date.now() ? 'Còn ' + Math.ceil((cur.endsAt - Date.now()) / 60000) + ' phút' : 'Đã hết giờ – vào để nộp và xem điểm') + '</span></div><a class="btn btn-primary" href="#/on-luyen/thi-thu/lam">Tiếp tục</a><button type="button" class="btn" id="tt-drop">Huỷ đề</button></div>' : '') +
      '<div class="tt-grid"><section class="card tt-setup">' +
        '<h2>Tạo đề mới</h2>' +
        '<div class="tt-row"><label>Số câu<select id="tt-n" class="input">' + [10, 15, 20, 30, 40].map(function (x) { return '<option' + (x === o.n ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
          '<label>Thời gian<select id="tt-m" class="input">' + [15, 30, 45, 60, 90, 120].map(function (x) { return '<option value="' + x + '"' + (x === o.mins ? ' selected' : '') + '>' + x + ' phút</option>'; }).join('') + '</select></label></div>' +
        '<div class="tt-lbl">Ma trận mức độ</div><div class="tt-mt">' + Object.keys(OL_MT).map(function (k) {
          var x = OL_MT[k];
          return '<button type="button" data-mt="' + k + '" class="' + (k === o.mt ? 'on' : '') + '"><b>' + x.ten + '</b><span>' + x.mo + '</span><i class="tt-mbar">' + x.m.map(function (v, i) { return '<em style="width:' + v + '%;background:' + OL_KC[i] + '"></em>'; }).join('') + '</i><small>' + x.m.join(' · ') + '%</small></button>';
        }).join('') + '</div>' +
        '<div id="tt-plan" class="tt-plan"></div>' +
        '<div class="tt-lbl">Dạng bài <button type="button" class="tt-all" id="tt-all">Chọn tất cả / bỏ chọn</button></div>' +
        '<div class="tt-dangs">' + DL.map(function (d) { return '<label class="tt-d"><input type="checkbox" value="' + h(d) + '"' + (o.dangs.indexOf(d) >= 0 ? ' checked' : '') + '><span>' + h(d) + ' <em>' + allDang[d] + '</em></span></label>'; }).join('') + '</div>' +
        '<div class="tt-opts"><label><input type="checkbox" id="tt-moi"' + (o.moi ? ' checked' : '') + '> Ưu tiên bài chưa giải</label><label><input type="checkbox" id="tt-yeu"' + (o.yeu ? ' checked' : '') + '> Ưu tiên dạng còn yếu</label></div>' +
        '<button type="button" class="btn btn-primary btn-lg tt-go" id="tt-go">📝 Tạo đề và bắt đầu</button>' +
        '<p class="muted small">Câu trả lời trong đề thi thử được chấm như một lượt nộp luyện tập. Câu sai và câu bỏ trống tự vào Sổ lỗi sai.</p>' +
      '</section>' +
      '<section class="card tt-hist"><h2>Kết quả các lần thi</h2>' +
        (hist.length ? '<div class="tt-kpi"><div><b>' + fmt10(hist[0].diem) + '</b><span>Lần gần nhất</span></div><div><b>' + fmt10(best) + '</b><span>Cao nhất</span></div><div><b>' + fmt10(Math.round(avg * 4) / 4) + '</b><span>TB 5 lần gần</span></div></div>' + scoreChart(hist) +
          '<div class="tt-list">' + hist.slice(0, 15).map(function (e) {
            var r = rating(e.diem);
            return '<a class="tt-li" href="#/on-luyen/thi-thu/kq/' + h(e.id) + '"><b class="tt-sc s' + Math.floor(e.diem / 2.5) + '">' + fmt10(e.diem) + '</b><span><b>' + r[1] + ' ' + r[0] + ' · ' + e.right + '/' + e.total + ' câu</b><em>' + h((OL_MT[e.mt] || {}).ten || '') + ' · ' + fmtTime(e.at) + '</em></span><i aria-hidden="true">›</i></a>';
          }).join('') + '</div>'
          : '<div class="ol-empty"><div class="ol-big" aria-hidden="true">📝</div><p class="muted">Chưa có đề nào. Tạo đề đầu tiên để biết mình đang ở mức nào nhé!</p></div>') +
      '</section></div>';
    function readO() {
      o.n = +document.getElementById('tt-n').value; o.mins = +document.getElementById('tt-m').value;
      o.dangs = $$('.tt-d input').filter(function (x) { return x.checked; }).map(function (x) { return x.value; });
      o.moi = document.getElementById('tt-moi').checked; o.yeu = document.getElementById('tt-yeu').checked;
      lsSet(olKey(me.id, 'thiopt'), o);
    }
    function plan() {
      readO();
      var pool = ps.filter(function (p) { return o.dangs.indexOf(p.dang) >= 0 && p.loai !== 'tu_luan'; }), n = Math.min(o.n, pool.length), m = OL_MT[o.mt].m;
      var t1 = Math.round(n * m[0] / 100), t2 = Math.round(n * m[1] / 100), w = [t1, t2, n - t1 - t2];
      var have = [1, 2, 3].map(function (k) { return pool.filter(function (p) { return +p.do_kho === k; }).length; });
      document.getElementById('tt-plan').innerHTML = '<div class="tt-cells">' + ['Dễ', 'Trung bình', 'Khó'].map(function (l, i) {
        return '<div style="--c:' + OL_KC[i] + '"><b>' + w[i] + '</b><span>' + l + '</span><em>có ' + have[i] + ' bài</em></div>';
      }).join('') + '<div class="tt-sum"><b>' + n + '</b><span>câu</span><em>' + o.mins + ' phút</em></div></div>' +
        (n < o.n ? '<p class="tt-warn">⚠ Các dạng đã chọn chỉ có ' + pool.length + ' bài – đề sẽ gồm ' + n + ' câu.</p>' : '') +
        (w.some(function (x, i) { return x > have[i]; }) && n ? '<p class="tt-warn">⚠ Thiếu bài ở một mức độ – máy sẽ lấy bù từ mức khác.</p>' : '');
      document.getElementById('tt-go').disabled = !n;
    }
    $$('[data-mt]').forEach(function (b) { b.onclick = function () { o.mt = b.getAttribute('data-mt'); $$('[data-mt]').forEach(function (x) { x.classList.toggle('on', x === b); }); plan(); }; });
    ['tt-n', 'tt-m', 'tt-moi', 'tt-yeu'].forEach(function (id) { document.getElementById(id).onchange = plan; });
    $$('.tt-d input').forEach(function (x) { x.onchange = plan; });
    document.getElementById('tt-all').onclick = function () { var all = $$('.tt-d input'), on = all.every(function (x) { return x.checked; }); all.forEach(function (x) { x.checked = !on; }); plan(); };
    document.getElementById('tt-go').onclick = function () {
      readO();
      if (lsGet(olKey(me.id, 'exam'), null) && !this.classList.contains('sure')) { this.classList.add('sure'); this.textContent = 'Đề làm dở sẽ bị huỷ – bấm lần nữa'; return; }
      var list = olGen(ps, o, dd);
      if (!list.length) { toast('Chưa có bài phù hợp để tạo đề.', 'err'); return; }
      var now = Date.now();
      lsSet(olKey(me.id, 'exam'), { id: 'TT' + now.toString(36).toUpperCase(), mt: o.mt, mins: o.mins, startedAt: now, endsAt: now + o.mins * 60000, pids: list.map(function (p) { return p.id; }), answers: {}, flags: {} });
      location.hash = '#/on-luyen/thi-thu/lam';
    };
    var dr = document.getElementById('tt-drop');
    if (dr) dr.onclick = function () {
      if (!dr.classList.contains('sure')) { dr.classList.add('sure'); dr.textContent = 'Bấm lần nữa để huỷ'; return; }
      lsSet(olKey(me.id, 'exam'), null); viewMock();
    };
    plan();
  }

  async function viewMockRun() {
    var me = await olMe();
    if (!me) { olNeedLogin('Thi thử'); return; }
    var K = olKey(me.id, 'exam'), ex = lsGet(K, null);
    if (!ex) { location.hash = '#/on-luyen/thi-thu'; return; }
    V.innerHTML = '<div class="card ol-empty"><div class="ol-big spin" aria-hidden="true">📝</div><p>Đang chuẩn bị đề…</p></div>';
    var qs = (await Promise.all(ex.pids.map(function (id) { return DB.getProblem(id).catch(function () { return null; }); }))).filter(Boolean);
    if (!qs.length) { lsSet(K, null); toast('Các câu trong đề không còn mở để luyện tập.', 'err'); location.hash = '#/on-luyen/thi-thu'; return; }
    if (qs.length !== ex.pids.length) { ex.pids = qs.map(function (q) { return q.id; }); lsSet(K, ex); }
    if (Date.now() >= ex.endsAt) { await grade(true); return; }
    var N = qs.length;
    function has(q) { var v = ex.answers[q.id]; return q.loai === 'dung_sai' ? TF.complete(v || '') : q.loai === 'trac_nghiem' ? v !== undefined && v !== null : !!String(v || '').trim(); }
    V.innerHTML =
      '<div class="ex-wrap">' +
      '<div class="ex-bar" id="ex-bar"><div class="ex-b1"><span class="ex-tag">Đề ' + h(ex.id) + ' · ' + h((OL_MT[ex.mt] || {}).ten || '') + '</span><b id="ex-time" class="mono">--:--</b></div>' +
        '<div class="ex-prog"><i id="ex-pf"></i></div><div class="ex-b2"><span id="ex-cnt"></span><button type="button" class="btn btn-primary" id="ex-sub">Nộp bài</button></div>' +
        '<div class="ex-nav" id="ex-nav">' + qs.map(function (q, i) { return '<button type="button" data-go="' + i + '">' + (i + 1) + '</button>'; }).join('') + '</div></div>' +
      '<div class="ex-qs">' + qs.map(function (q, i) {
        var v = ex.answers[q.id], box;
        if (q.loai === 'dung_sai') box = TF.controls(q, v || '');
        else if (q.loai === 'trac_nghiem') box = '<div class="opts">' + q.lua_chon.map(function (o, j) { return '<button type="button" class="opt' + (v === j ? ' on' : '') + '" data-i="' + j + '"><span class="key">' + 'ABCD'[j] + '</span><span class="opt-body">' + R.inline(o) + '</span></button>'; }).join('') + '</div>';
        else box = '<label class="lbl" for="ex-in-' + i + '">Đáp số</label><input id="ex-in-' + i + '" class="input mono ex-in" autocomplete="off" spellcheck="false" placeholder="VD: 3 · -1; 2 · 2sqrt(3) · 3/4" value="' + h(v || '') + '">';
        return '<article class="card ex-q" id="exq-' + i + '" data-i="' + i + '"><div class="ex-qh"><span class="ex-n">Câu ' + (i + 1) + '</span>' + khoChip(q.do_kho) + '<span class="chip chip-tag">' + h(q.dang) + '</span>' +
          '<button type="button" class="ex-flag' + (ex.flags[q.id] ? ' on' : '') + '" title="Đánh dấu để xem lại">🚩<span> Xem lại</span></button></div>' +
          '<div class="statement">' + R.block(q.de) + '</div>' + box + '</article>';
      }).join('') + '</div>' +
      '<div class="ex-end"><button type="button" class="btn btn-primary btn-lg" id="ex-sub2">Nộp bài và xem điểm</button></div></div>';
    hydrateMedia(V);
    function save() { lsSet(K, ex); paint(); }
    function paint() {
      var n = qs.filter(has).length;
      document.getElementById('ex-cnt').textContent = 'Đã làm ' + n + '/' + N;
      document.getElementById('ex-pf').style.width = (n / N * 100) + '%';
      $$('[data-go]').forEach(function (b, i) { b.classList.toggle('on', has(qs[i])); b.classList.toggle('fl', !!ex.flags[qs[i].id]); });
    }
    qs.forEach(function (q, i) {
      var c = document.getElementById('exq-' + i);
      if (q.loai === 'dung_sai') c.querySelectorAll('[data-tf]').forEach(function (s) { s.onchange = function () { ex.answers[q.id] = TF.value(c); save(); }; });
      else if (q.loai === 'trac_nghiem') c.querySelectorAll('.opt').forEach(function (b) { b.onclick = function () { ex.answers[q.id] = +b.getAttribute('data-i'); c.querySelectorAll('.opt').forEach(function (x) { x.classList.toggle('on', x === b); }); save(); }; });
      else c.querySelector('.ex-in').oninput = function (e) { ex.answers[q.id] = e.target.value; save(); };
      c.querySelector('.ex-flag').onclick = function () { ex.flags[q.id] = !ex.flags[q.id]; this.classList.toggle('on', !!ex.flags[q.id]); save(); };
    });
    $$('[data-go]').forEach(function (b) { b.onclick = function () { var el = document.getElementById('exq-' + b.getAttribute('data-go')); scrollTo({ top: el.getBoundingClientRect().top + scrollY - (document.getElementById('ex-bar').offsetHeight + 90), behavior: 'smooth' }); }; });
    function ask(btn) {
      var left = N - qs.filter(has).length;
      if (!btn.classList.contains('sure')) {
        btn.classList.add('sure'); btn.textContent = left ? 'Còn ' + left + ' câu trống – bấm lần nữa để nộp' : 'Bấm lần nữa để nộp';
        setTimeout(function () { btn.classList.remove('sure'); btn.textContent = btn.id === 'ex-sub' ? 'Nộp bài' : 'Nộp bài và xem điểm'; }, 4000);
        return;
      }
      grade(false);
    }
    document.getElementById('ex-sub').onclick = function () { ask(this); };
    document.getElementById('ex-sub2').onclick = function () { ask(this); };
    function tick() {
      var el = document.getElementById('ex-time');
      if (!el) { clearInterval(tick.t); return; }
      var s = Math.max(0, Math.ceil((ex.endsAt - Date.now()) / 1000));
      el.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
      el.classList.toggle('hot', s <= 300); el.classList.toggle('crit', s <= 60);
      if (s <= 0) { clearInterval(tick.t); grade(true); }
    }
    var hd = document.querySelector('header.top'); if (hd) document.getElementById('ex-bar').style.top = (Math.round(hd.getBoundingClientRect().height) + 10) + 'px';
    clearInterval(viewMockRun.t); tick(); tick.t = viewMockRun.t = setInterval(tick, 1000);
    paint();

    // Thi thử chấm từng câu qua fxSubmit0 để tránh chạy hiệu ứng nộp bài liên tiếp. Sau đó cập nhật sổ lỗi sai.
    async function grade(auto) {
      clearInterval(viewMockRun.t);
      if (grade.busy) return; grade.busy = true;
      V.innerHTML = '<div class="card ol-empty ex-grading"><div class="ol-big spin" aria-hidden="true">🧮</div><h2>' + (auto ? 'Hết giờ! ' : '') + 'Đang chấm bài…</h2><div class="ex-prog"><i id="gr-pf"></i></div><p class="muted" id="gr-t">0/' + qs.length + '</p></div>';
      OL_BUSY = true;
      var items = [], right = 0, byDang = {}, nb = nbLoad(me.id), acs = [];
      try {
        for (var i = 0; i < qs.length; i++) {
          var q = qs[i], v = ex.answers[q.id], it = { pid: q.id, t: q.tieu_de, d: q.dang, k: q.do_kho, v: 'NA' };
          var ok = q.loai === 'dung_sai' ? TF.complete(v || '') : q.loai === 'trac_nghiem' ? v !== undefined && v !== null : !!String(v || '').trim();
          if (ok) {
            try { var r = await fxSubmit0.call(DB, q.id, v); it.v = r.verdict; } catch (e) { it.v = 'ERR'; }
            it.a = q.loai === 'trac_nghiem' ? 'ABCD'[v] : q.loai === 'dung_sai' ? TF.format(v) : String(v).slice(0, 60);
          }
          if (it.v === 'AC') { right++; acs.push(q.id); }
          var bd = byDang[q.dang] || (byDang[q.dang] = [0, 0]); bd[1]++; if (it.v === 'AC') bd[0]++;
          items.push(it);
          var pf = document.getElementById('gr-pf'); if (pf) pf.style.width = ((i + 1) / qs.length * 100) + '%';
          var gt = document.getElementById('gr-t'); if (gt) gt.textContent = (i + 1) + '/' + qs.length;
        }
      } finally { OL_BUSY = false; }
      // câu bỏ trống / sai định dạng cũng vào sổ lỗi sai
      var now = Date.now();
      var res0 = await nbSync(me); nb = res0.nb;
      items.forEach(function (it) { if (it.v === 'NA' || it.v === 'PE') nbWrong(nb, it.pid, now); });
      nbSave(me.id, nb);
      // thử thách hôm nay
      var pick = lsGet('on10.daily.pick', null), tk = todayKey();
      if (pick && pick.d === tk && acs.indexOf(pick.pid) >= 0) { var dn = lsGet('on10.daily.done', []); if (dn[dn.length - 1] !== tk) { dn.push(tk); lsSet('on10.daily.done', dn.slice(-400)); } }
      var diem = Math.round(right / qs.length * 40) / 4;
      var rec = { id: ex.id, at: now, mt: ex.mt, mins: ex.mins, secs: Math.round((Math.min(now, ex.endsAt) - ex.startedAt) / 1000), auto: !!auto, total: qs.length, right: right, diem: diem, byDang: byDang, items: items };
      var hist = olExams(me.id); hist.unshift(rec); lsSet(olKey(me.id, 'thi'), hist.slice(0, 60));
      lsSet(K, null);
      olBadge();
      try { await drawHeader(); } catch (e) { /* bỏ qua */ }
      location.hash = '#/on-luyen/thi-thu/kq/' + ex.id;
      if (typeof fxCelebrate === 'function') setTimeout(function () { var r = rating(diem); fxCelebrate(fmt10(diem) + ' điểm ' + r[1], r[0] + ' · đúng ' + right + '/' + qs.length + ' câu', diem >= 8 ? 1.4 : 0.6); }, 400);
    }
  }

  async function viewMockResult(id) {
    var me = await olMe();
    if (!me) { olNeedLogin('Kết quả thi thử'); return; }
    var hist = olExams(me.id), k = -1;
    hist.forEach(function (e, i) { if (e.id === id && k < 0) k = i; });
    var e = hist[k];
    if (!e) { V.innerHTML = '<div class="card"><h1>Không tìm thấy kết quả ' + h(id) + '</h1><a href="#/on-luyen/thi-thu">← Về Thi thử</a></div>'; return; }
    var prev = hist[k + 1], r = rating(e.diem), wrong = e.items.filter(function (x) { return x.v !== 'AC'; }).length;
    var dangs = Object.keys(e.byDang).map(function (d) { return { d: d, r: e.byDang[d][0], t: e.byDang[d][1] }; }).sort(function (a, b) { return a.r / a.t - b.r / b.t; });
    V.innerHTML =
      '<div class="crumbs"><a href="#/on-luyen/thi-thu">Thi thử</a> / <span class="mono">' + h(e.id) + '</span></div>' +
      '<section class="kq-hero s' + Math.floor(e.diem / 2.5) + '">' +
        '<div class="kq-ring" style="--p:' + (e.diem * 10) + '"><div><b>' + fmt10(e.diem) + '</b><span>/ 10 điểm</span></div></div>' +
        '<div class="kq-m"><div class="kq-r">' + r[1] + ' ' + r[0] + '</div><h1>Kết quả thi thử</h1>' +
          '<div class="kq-kv"><span>✅ Đúng <b>' + e.right + '/' + e.total + '</b></span><span>⏱ ' + Math.floor(e.secs / 60) + ' phút ' + pad(e.secs % 60) + ' giây' + (e.auto ? ' (hết giờ)' : '') + '</span><span>🧩 ' + h((OL_MT[e.mt] || {}).ten || '') + '</span>' +
          (prev ? '<span class="' + (e.diem >= prev.diem ? 'up' : 'dn') + '">' + (e.diem > prev.diem ? '▲ +' + fmt10(e.diem - prev.diem) : e.diem < prev.diem ? '▼ ' + fmt10(e.diem - prev.diem) : '＝') + ' so với lần trước</span>' : '') + '</div>' +
          '<div class="kq-act"><a class="btn btn-primary" href="#/on-luyen/thi-thu">📝 Làm đề mới</a>' + (wrong ? '<a class="btn" href="#/on-luyen/loi-sai">📕 Ôn ' + wrong + ' câu chưa đúng</a>' : '') + '<a class="btn" href="#/on-luyen/lo-trinh">🧭 Lộ trình</a></div></div>' +
      '</section>' +
      '<div class="kq-grid"><section class="card"><h2>Theo dạng bài</h2><div class="kq-dangs">' + dangs.map(function (x, i) {
        var pc = Math.round(x.r / x.t * 100);
        return '<div class="kq-d" style="--i:' + i + '"><span>' + h(x.d) + '</span><i><em style="width:' + pc + '%;background:' + (pc >= 75 ? OL_KC[0] : pc >= 50 ? OL_KC[1] : OL_KC[2]) + '"></em></i><b>' + x.r + '/' + x.t + '</b></div>';
      }).join('') + '</div>' + (dangs.length && dangs[0].r / dangs[0].t < 0.5 ? '<p class="kq-tip">💡 Nên luyện thêm: <b>' + h(dangs[0].d) + '</b></p>' : '') + '</section>' +
      '<section class="card"><h2>Từng câu</h2><div class="kq-qs">' + e.items.map(function (x, i) {
        var c = x.v === 'AC' ? 'ac' : x.v === 'NA' ? 'na' : 'wa';
        return '<a class="kq-q ' + c + '" href="#/bai/' + h(x.pid) + '" style="--i:' + (i % 20) + '"><span class="kq-n">' + (i + 1) + '</span><span class="kq-t"><b>' + R.inline(x.t) + '</b><em>' + h(x.pid) + ' · ' + h(x.d) + (x.a ? ' · trả lời: ' + h(x.a) : '') + '</em></span><span class="kq-v">' + (c === 'ac' ? '✓ Đúng' : c === 'na' ? '— Bỏ trống' : '✗ ' + (x.v === 'PE' ? 'Sai định dạng' : 'Sai')) + '</span></a>';
      }).join('') + '</div></section></div>';
  }

  // ---------------- Lộ trình học cá nhân ----------------
  var OL_MUC = { nhe: { ten: 'Nhẹ nhàng', bai: 15, thi: 1, mo: '~15 bài/tuần' }, vua: { ten: 'Đều đặn', bai: 25, thi: 1, mo: '~25 bài/tuần' }, tang: { ten: 'Tăng tốc', bai: 40, thi: 2, mo: '~40 bài/tuần' } };
  var OL_LV = { weak: [0, 'Ưu tiên luyện', '#C4564B'], mid: [1, 'Cần củng cố', '#D7A13E'], new: [2, 'Mới bắt đầu', '#4E7BD6'], none: [3, 'Chưa làm', '#8D96A8'], good: [4, 'Đang làm tốt', '#3F8C62'] };
  function olPhase() {
    var d = lsGet('on10.exam', '');
    if (!d) return null;
    var n = dayDiff(todayKey(), d);
    var P = n < 0 ? null : n <= 30 ? ['Nước rút', 3, 'Làm đề thi thử thường xuyên, ôn sổ lỗi sai, ngủ đủ giấc.'] : n <= 90 ? ['Tăng tốc', 2, 'Tập trung các dạng còn yếu và làm đề định kỳ mỗi tuần.'] : n <= 150 ? ['Củng cố', 1, 'Lấp các dạng chưa vững, ôn lỗi sai đều đặn.'] : ['Nền tảng', 0, 'Làm chắc các dạng cơ bản, mỗi ngày một ít.'];
    return P ? { ten: P[0], i: P[1], mo: P[2], n: n, d: d } : null;
  }
  // Lộ trình thích ứng: chỉ dùng dữ liệu người học đã được phép đọc.
  function alSettings(raw) {
    raw = raw || {};
    var v = Number(raw.score);
    return { school: raw.school === 'chuyen' ? 'chuyen' : 'thuong',
      score: Number.isFinite(v) && v >= 5 && v <= 10 ? Math.round(v * 2) / 2 : 8 };
  }
  // alChoose chọn bài theo mục tiêu, độ khó, dạng bài và lịch sử. Câu riêng của cuộc thi bị loại khỏi tập chọn.
  function alChoose(ps, dd, subs, nb, opt, today) {
    var map = Object.create(null), last = Object.create(null), seen = Object.create(null);
    var topics = Object.create(null), picked = [], counts = [0, 0, 0, 0];
    opt = alSettings(opt); nb = nb || {};
    (dd || []).forEach(function(d) { if (d && d.dang) map[d.dang] = d; });
    (subs || []).forEach(function(s) {
      if (!s || (s.verdict !== 'AC' && s.verdict !== 'WA') || !Number.isFinite(+s.at)) return;
      if (!last[s.pid] || +s.at > +last[s.pid].at) last[s.pid] = s;
    });
    var pool = (ps || []).filter(function(p) {
      if (!p || !p.id || seen[p.id] || p.rieng || p.thuoc_thi || [1,2,3].indexOf(+p.do_kho) < 0 ||
          ['dien_so','trac_nghiem','dung_sai'].indexOf(p.loai) < 0) return false;
      seen[p.id] = true; return true;
    });
    var n = Math.min(15, pool.length);
    // Ma trận định hướng tự luyện, không phải cấu trúc đề tuyển sinh chính thức.
    var hard = opt.school === 'chuyen' ? 0.30 + (opt.score-5)*0.04 : 0.10 + (opt.score-5)*0.04;
    var easy = opt.school === 'chuyen' ? 0.35 - (opt.score-5)*0.03 : 0.55 - (opt.score-5)*0.05;
    var want = [0, Math.round(n*easy), 0, Math.round(n*hard)];
    want[2] = n-want[1]-want[3];
    var cand = pool.map(function(p) {
      var d = map[p.dang], ev = d ? (+d.evidence || 0) : 0;
      var known = ev >= 3 && d.thanhThao != null && Number.isFinite(+d.thanhThao);
      var rate = known ? Math.max(0,Math.min(100,+d.thanhThao)) : null;
      var due = Object.prototype.hasOwnProperty.call(nb,p.id) && nb[p.id] && !nb[p.id].done && !nb[p.id].removed && nb[p.id].due <= today;
      var wrong = last[p.id] && last[p.id].verdict === 'WA';
      var solved = p.status === 'ac' || (last[p.id] && last[p.id].verdict === 'AC');
      var gap = known ? Math.max(0,opt.score*10-rate) : 35;
      var preferred = !known || rate < 50 ? 1 : rate < 75 ? 2 : opt.school === 'chuyen' || opt.score >= 8.5 ? 3 : 2;
      var k = +p.do_kho;
      var reason = due ? 'Đến hạn ôn lỗi sai' : wrong ? 'Lần gần nhất trả lời sai' :
        !known ? 'Khảo sát thêm năng lực' : rate < opt.score*10 ? 'Củng cố dạng dưới mục tiêu' : 'Duy trì / nâng cao';
      return { p:p, k:k, reason:reason, known:known, rate:rate, base: .65*gap + (due ? 24 : 0) + (wrong ? 17 : 0) +
        (solved && !due && !wrong ? -30 : 0) - 10*Math.abs(k-preferred) };
    });
    while (picked.length < n && cand.length) {
      var best = 0, max = -Infinity;
      var hasQuota = cand.some(function(x) {return counts[x.k] < want[x.k];});
      cand.forEach(function(x,i) {
        if (hasQuota && counts[x.k] >= want[x.k]) return;
        var topic = x.p.dang || 'Chưa phân loại';
        var value = x.base - 8*(topics[topic] || 0);
        if (value > max || (value === max && String(x.p.id) < String(cand[best].p.id))) { best=i; max=value; }
      });
      var row = cand.splice(best,1)[0], topic = row.p.dang || 'Chưa phân loại';
      counts[row.k]++; topics[topic] = (topics[topic] || 0)+1; picked.push(row);
    }
    return { rows:picked, counts:counts, want:want, topics:topics };
  }
  // Đề tự luyện AI tách khỏi bài thi chính thức và bản nháp Thi thử.
  function ltQuestion(p,r,old) {
    var bad = new Error('Câu AI trả về bị trùng hoặc thiếu dữ liệu. Bấm tạo tiếp để thử lại.');
    function clean(x,n) {
      if(typeof x!=='string'||x.length>n||x.includes('\0')) throw bad;
      return x.trim();
    }
    function norm(x){return x.normalize('NFC').toLowerCase().replace(/\s+/g,'');}
    var de=clean(r.de,4000), ans=clean(String(r.dap_an==null?'':r.dap_an),300), opts=[];
    if(!de||!ans||old.some(function(q){return norm(q.de)===norm(de);})) throw bad;
    if(p.loai!=='dien_so'){
      if(!Array.isArray(r.lua_chon)||r.lua_chon.length!==4) throw bad;
      opts=r.lua_chon.map(function(x){return clean(x,1200).replace(/^\(?[a-d]\s*[.)]\s+/i,'');});
      if(opts.some(function(x){return !x;})||new Set(opts.map(norm)).size!==4) throw bad;
      if(p.loai==='trac_nghiem'){
        if(!/^[A-D](?:[.)\s]|$)/i.test(ans)) throw bad;
        ans=ans[0].toUpperCase();
      }else{
        ans=TF.normalize(ans); if(!TF.complete(ans)) throw bad;
      }
    }else if(Checker.check(ans.split('|')[0],ans).verdict!=='AC') throw bad;
    return {de:de,loai:p.loai,dang:p.dang,ans:ans,lua_chon:opts,sol:clean(r.loi_giai||'',8000)};
  }
  function ltCorrect(q,v){
    if(!v) return false;
    return q.loai==='dien_so' ? Checker.check(v,q.ans).verdict==='AC' : v===q.ans;
  }
  function on10Zoom(){
    return '<div class="on10-tools"><button type="button" class="btn btn-sm" data-on10zoom aria-pressed="false">Phóng to hình</button></div>';
  }
  document.addEventListener('click',function(e){
    var button=e.target.closest && e.target.closest('[data-on10zoom]');
    if(!button)return;
    var stage=button.parentElement.previousElementSibling;
    if(!stage||!stage.classList.contains('hh-stage'))return;
    var big=stage.classList.toggle('on10-large');
    button.setAttribute('aria-pressed',String(big));
    button.textContent=big?'Thu về vừa màn hình':'Phóng to hình';
    stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2;
    stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2;
  });
  function variantFigure(q){
    if(!q.fig || ![5,7].includes(q.t)) return '';
    var a=Number(q.fig[0]),b=Number(q.fig[1]),c=Number(q.fig[2]);
    if(![a,b,c].every(function(n){return Number.isSafeInteger(n)&&n>0&&n<100000;}))return '';
    var tri=q.t===5, scale=Math.min(262/a,165/b), w=a*scale,y=b*scale,
        x0=204-w/2,x1=x0+w,y0=117-y/2,y1=y0+y,mark=Math.min(12,w/5,y/5);
    function label(x,y,t){return '<text x="'+x+'" y="'+y+'" text-anchor="middle">'+h(t)+'</text>';}
    var path='M'+x0+' '+y0+' V'+y1+' H'+x1+(tri?'':' V'+y0)+' Z';
    var picture='<path d="'+path+'" fill="#e2eefb" stroke="#245595" stroke-width="2.3"/>';
    if(tri){
      picture+='<path d="M'+x0+' '+(y1-mark)+' h'+mark+' v'+mark+'" stroke="#ad6124" stroke-width="2" fill="none"/>';
      picture+=label(204,y1+23,a+' cm')+label(x0-36,122,q.k===1?b+' cm':'?')+label(234,99,q.k===1?'?':c+' cm');
    }else{
      if(q.k===3)picture+='<rect x="'+x0+'" y="'+y0+'" width="'+w+'" height="'+scale+'" fill="#edb754" stroke="#9d6415"/>'+label(204,y0-8,'Dải rộng 1 m');
      picture+=label(204,y1+24,q.k===1?a+' m':'x + '+c+' (m)')+label(x0-28,123,q.k===1?b+' m':'x (m)');
    }
    return '<div class="on10-diagram"><div class="hh-stage" tabindex="0"><svg class="hh-svg" role="img" aria-label="'+(tri?'Tam giác vuông':'Hình chữ nhật')+'" viewBox="0 0 408 240" preserveAspectRatio="xMidYMid meet">'+picture+'</svg></div>'+on10Zoom()+'</div>';
  }
  // variantSet tạo câu biến thể bằng mẫu và số ngẫu nhiên tại máy. ltAI bên dưới gọi dịch vụ tạo câu sinh đôi.
  function variantSet(rows,opt,prior,repeat){
    const names=['Phương trình bậc nhất','Hệ phương trình','Hệ thức Vi-ét','Căn thức','Hàm số bậc hai','Định lý Pythagore','Phần trăm','Hình chữ nhật'];
    const patterns=[/bậc nhất|phương trình tuyến tính/i,/hệ phương trình/i,/vi.?ét|phương trình bậc hai/i,/căn/i,/parabol|hàm số/i,/pyth|pitago|tam giác vuông/i,/phần trăm|lãi suất|giảm giá/i,/chữ nhật|diện tích/i];
    const rand=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
    const pick=a=>a[rand(0,a.length-1)];
    const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=rand(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;};
    const recent=new Set((prior||[]).map(q=>q.de)), used=new Set(), counts=names.map(()=>0);
    const fallback=shuffle(names.map((_,i)=>i));
    const hard=Math.round(15*((opt.school==='chuyen' ? 0.30:.10)+(opt.score-5)*.04));
    const easy=Math.round(15*(opt.school==='chuyen' ? 0.35-(opt.score-5)*.03:.55-(opt.score-5)*.05));
    return Array.from({length:15},(_,i)=>{
      const old=prior&&prior[i], row=rows[i], matched=row?patterns.findIndex(r=>r.test(row.p.dang)):-1;
      const t=repeat?old.t:matched>=0&&counts[matched]<4?matched:fallback.reduce((a,b)=>counts[b]<counts[a]?b:a);
      counts[t]++;
      const k=repeat?old.k:row?Number(row.k):i<easy?1:i<15-hard?2:3;
      for(let attempt=0;attempt<200;attempt++){
        const x=rand(2,10+4*k), y=rand(2,12+3*k), a=rand(2,4+2*k), b=rand(1,9), z=x+y;
        let de,sol,v,fig=null;
        switch(t){
          case 0:{
            const m=k===1?0:rand(1,5), n=k===3?b:0, c=a*(x+n)+b;
            de='Tìm x sao cho '+(m+a)+(n?'(x + '+n+')':'x')+' + '+b+' = '+(m?m+'x + ':'')+(c+m*n)+'.';
            v=x;sol='Thu gọn và chuyển vế được '+a+'x = '+a*x+', suy ra x = '+x+'.';break;
          }
          case 1:{
            const m=k===1?1:a, c=m*x+y;
            de='Cho '+(m===1?'':m)+'x + y = '+c+' và x − y = '+(x-y)+'. Tính '+(k===3?'x² + y²':k===2?'y':'x')+'.';
            v=k===3?x*x+y*y:k===2?y:x;sol='Cộng hai phương trình được '+(m+1)+'x = '+(m+1)*x+'. Suy ra x = '+x+', y = '+y+'. Kết quả bằng '+v+'.';break;
          }
          case 2:{
            const p=x*y;
            de='Gọi u, v là hai nghiệm của phương trình x² − '+z+'x + '+p+' = 0. Tính '+['','u + v','u² + v²','u³ + v³'][k]+'.';
            v=k===1?z:k===2?z*z-2*p:z*z*z-3*p*z;
            sol='Theo Vi-ét, u + v = '+z+', uv = '+p+'. '+['','Vậy tổng là '+z,'(u + v)² − 2uv = '+v,'(u + v)³ − 3uv(u + v) = '+v][k]+'.';break;
          }
          case 3:{
            const d=pick([2,3,5,7]), m=k===1?1:a;
            de='Tính $('+(m===1?'':m)+'\\sqrt{'+x*x*d+'} + \\sqrt{'+y*y*d+'})'+(k===3?'\\sqrt{'+d+'}':'/\\sqrt{'+d+'}')+'$.';
            v=(m*x+y)*(k===3?d:1);sol='Biểu thức trong ngoặc rút gọn thành $'+(m*x+y)+'\\sqrt{'+d+'}$. Kết quả là '+v+'.';break;
          }
          case 4:{
            const m=k===1?0:b, n=k===3?y:0;
            de='Cho f(x) = '+a+'x²'+(m?' − '+m+'x':'')+(n?' + '+n:'')+'. Tính f('+(k===2?-x:x)+').';
            v=a*x*x-m*(k===2?-x:x)+n;sol='Thay x = '+(k===2?-x:x)+' vào hàm số, được '+a*x*x+(k===3?' − '+m*x+' + '+n:' + '+m*x)+' = '+v+'.';break;
          }
          case 5:{
            const m=rand(3,8+k), n=rand(1,m-1), A=(m*m-n*n)*b,B=2*m*n*b,C=(m*m+n*n)*b;
            de='Tam giác vuông có '+(k===1?'hai cạnh góc vuông dài '+A+' cm và '+B+' cm. Tính cạnh huyền (cm).':'cạnh huyền dài '+C+' cm và một cạnh góc vuông dài '+A+' cm. Tính '+(k===2?'cạnh góc vuông còn lại (cm).':'diện tích (cm²).'));
            fig=[A,B,C];v=k===1?C:k===2?B:A*B/2;sol='Theo Pythagore, '+A+'² + '+B+'² = '+C+'².'+(k===3?' Diện tích bằng '+A+' × '+B+' / 2 = '+v+'.':' Suy ra độ dài cần tìm là '+v+' cm.');break;
          }
          case 6:{
            const price=x*20, rate=5*a, after=price*(100-rate)/100, item=pick(['chiếc áo','ba lô','bộ sách','đôi giày']);
            de='Một '+item+(k===3?' sau khi giảm '+rate+'% có giá '+after+' nghìn đồng. Hỏi giá gốc':' giá '+price+' nghìn đồng được giảm '+rate+'%. Tính '+(k===1?'số tiền giảm':'giá sau giảm'))+' (nghìn đồng).';
            v=k===3?price:k===1?price-after:after;sol=k===3?after+' × 100 / '+(100-rate)+' = '+price+'.':'Số tiền giảm là '+price+' × '+rate+' / 100 = '+(price-after)+'. Giá còn lại là '+after+'.';break;
          }
          case 7:{
            const w=x,l=x+y;
            de='Một '+pick(['vườn rau','sân chơi','mảnh đất'])+' hình chữ nhật '+(k===1?'rộng '+w+' m, dài '+l+' m': 'có chu vi '+2*(w+l)+' m, chiều dài hơn chiều rộng '+y+' m')+'. Tính diện tích '+(k===3?'còn lại sau khi dành một dải rộng 1 m dọc theo một cạnh dài, kéo hết chiều dài':'')+' (m²).';
            fig=[l,w,y];v=l*(w-(k===3?1:0));sol=(k>1?'Nửa chu vi bằng '+(w+l)+' m. Chiều rộng bằng ('+(w+l)+' − '+y+') / 2 = '+w+' m. ':'')+'Diện tích cần tìm là '+l+' × '+(k===3?w-1:w)+' = '+v+'.';break;
          }
        }
        if(v<=0||used.has(de)||recent.has(de)||(old&&old.t===t&&old.v===v))continue;
        used.add(de);
        const mc=repeat?old.loai==='trac_nghiem':i%3!==2;
        const step=rand(1,Math.max(1,Math.floor(Math.abs(v)/6)));
        const opts=mc?shuffle([v,v+step,v+2*step,v+3*step]):[];
        if(mc){const shift=rand(0,Math.min(3,Math.floor((v-1)/step)));for(let j=0;j<4;j++)opts[j]-=shift*step;}
        return {t,k,v,de,sol,fig,dang:names[t],loai:mc?'trac_nghiem':'dien_so',lua_chon:opts.map(String),ans:mc?'ABCD'[opts.indexOf(v)]:String(v)};
      }
      throw Error('Chưa tạo đủ câu khác nhau. Hãy thử lại.');
    });
  }
  function ltVariant(root,me,rows,opt){
    var key=olKey(me.id,'variantsV1'), saved=lsGet(key,null);
    var test=saved && Array.isArray(saved.q) && Array.isArray(saved.ids) && saved.ids.length===15 && saved.a ? saved : null;
    var note='', timer;
    function save(){
      try {localStorage.setItem(key,JSON.stringify(test));return true;}
      catch(e){note='Không lưu được trên thiết bị. Hãy kiểm tra dung lượng trình duyệt.';return false;}
    }
    function btn(id,title,main){return '<button type="button" id="ltvar-'+id+'" class="btn '+(main?'btn-primary':'')+'">'+title+'</button>';}
    function bind(id,fn){var b=root.querySelector('#ltvar-'+id);if(b)b.onclick=fn;}
    function draw(){
      clearInterval(timer);
      var count=test?test.q.length:0, full=count===15;
      var view='<h3>Đề biến thể · 15 câu</h3><p class="muted">Luyện 10 câu trắc nghiệm và 5 câu điền số trong 45 phút. Đề đổi số liệu và ngữ cảnh, ưu tiên những dạng phù hợp với lộ trình. Không dùng lượt AI.</p>';
      if(test) view+='<p><b>'+ (test.school==='chuyen'?'Chuyên Phan Bội Châu':'THPT công lập')+' · '+h(test.score)+'/10</b> · '+new Set(test.q.map(function(q){return q.t;})).size+' dạng toán</p>';
      if(note)view+='<p role="status">'+h(note)+'</p>';
      if(!full)view+=btn('make','Tạo đề biến thể',true);
      else if(!test.end)view+=btn('begin','Bắt đầu làm bài',true);
      else if(!test.done)view+=btn('resume','Tiếp tục làm bài',true);
      else view+='<p>Đúng '+test.right+'/15 · '+fmt10(Math.round(test.right*100/15)/10)+'/10 điểm</p>'+btn('review','Xem lại bài')+' '+btn('repeat','Luyện lại cùng dạng',true);
      if(test)view+=' '+btn('make','Tạo theo mục tiêu hiện tại');
      view+='<p class="muted small">Bài tự luyện lưu riêng trên trình duyệt này và không tính xếp hạng. Đề mới sẽ thay thế đề biến thể trước.</p>';
      root.innerHTML=view;
      function make(repeat){
        if(test && !confirm('Thay thế đề biến thể hiện tại và kết quả đã lưu?'))return;
        var goal=repeat?test:opt;
        try{
          var q=variantSet(rows,goal,test && test.q,repeat);
          test={q:q,a:[],ids:q.map(function(x){return x.t;}),school:goal.school,score:goal.score};
          note='Đã tạo 15 câu. Đồng hồ chạy khi bạn bấm bắt đầu.';save();draw();
        }catch(e){note=e.message;draw();}
      }
      bind('make',function(){make(false);});bind('repeat',function(){make(true);});
      bind('begin',function(){note='';test.end=Date.now()+2700000;save();run();});
      bind('review',run);bind('resume',run);
      if(full && test.end && !test.done && Date.now()>=test.end)finish();
    }
    function finish(){
      if(test.done)return;
      clearInterval(timer); test.done=true;
      test.right=test.q.filter(function(q,i){return ltCorrect(q,test.a[i]);}).length;
      save();run();
    }
    function run(){
      clearInterval(timer);
      if(!test.done && Date.now()>=test.end){finish();return;}
      var done=test.done;
      root.innerHTML='<div class="card-head"><h3>'+(done?'Đúng '+test.right+'/15 câu':'Đề biến thể')+'</h3>'+btn('back','Về lộ trình')+'</div>'+
        (done?'<p>Điểm tham khảo · '+fmt10(Math.round(test.right*100/15)/10)+'/10</p>':'<div class="td-bar" style="position:sticky;top:72px;z-index:5"><b id="ltvar-time"></b><span id="ltvar-count"></span>'+btn('send','Nộp bài',true)+'</div>')+
        '<p id="ltvar-note" role="status">'+h(note)+'</p>'+test.q.map(function(q,i){
          var v=test.a[i]||'', body='';
          if(q.loai==='trac_nghiem') body=q.lua_chon.map(function(x,j){var letter='ABCD'[j];return '<label class="check" style="padding:9px"><input type="radio" name="ltvar'+i+'" value="'+letter+'" '+(v===letter?'checked':'')+'> '+letter+'. '+R.inline(x)+'</label>';}).join('');
          else if(q.loai==='dung_sai')body=TF.controls(q,v);
          else body='<input class="input" maxlength="300" aria-label="Đáp số câu '+(i+1)+'" placeholder="Nhập đáp số" value="'+h(v)+'">';
          function show(x){return !x?'Bỏ trống':q.loai==='dung_sai'?TF.format(x):x;}
          return '<article class="card" data-ltvar="'+i+'"><b>Câu '+(i+1)+' · '+h(q.dang)+' · '+['','Dễ','Trung bình','Khó'][q.k]+'</b><div class="statement">'+R.inline(q.de)+'</div>'+variantFigure(q)+'<fieldset style="border:0;padding:0;min-width:0" '+(done?'disabled':'')+'>'+body+'</fieldset>'+
            (done?'<p><b>'+(ltCorrect(q,v)?'Đúng':'Chưa đúng')+'</b> · Bạn chọn '+h(show(v))+' · Đáp án '+h(show(q.ans))+'</p>'+(q.sol?'<details><summary>Lời giải</summary>'+R.inline(q.sol)+'</details>':''):'')+'</article>';
        }).join('')+(done?btn('close','Về lộ trình'):btn('submit','Nộp bài',true));
      bind('back',draw);bind('close',draw);if(done)return;
      function tick(){
        if(!root.isConnected){clearInterval(timer);return;}
        var t=Math.ceil((test.end-Date.now())/1000);
        if(t<=0){finish();return;}
        root.querySelector('#ltvar-time').textContent=pad(Math.floor(t/60))+':'+pad(t%60);
        root.querySelector('#ltvar-count').textContent=test.q.filter(function(q,i){return q.loai==='dung_sai'?TF.complete(test.a[i]):String(test.a[i]||'').trim();}).length+'/15 câu';
      }
      root.querySelectorAll('[data-ltvar]').forEach(function(box,i){
        box.oninput=box.onchange=function(e){
          if(test.done||Date.now()>=test.end){finish();return;}
          test.a[i]=test.q[i].loai==='dung_sai'?TF.value(box):e.target.value;
          if(!save())root.querySelector('#ltvar-note').textContent=note;
          tick();
        };
      });
      function submit(){if(confirm('Nộp bài và xem lời giải?'))finish();}
      bind('send',submit);bind('submit',submit);timer=setInterval(tick,1000);tick();
    }
    draw();
  }
  function ltAI(root,me,rows,opt){
    var key=olKey(me.id,'aiPracticeV1'), saved=lsGet(key,null);
    var test=saved && Array.isArray(saved.q) && Array.isArray(saved.ids) && saved.ids.length===15 && saved.a ? saved : null;
    var busy=false, stop=false, note='', timer;
    function save(){
      try {localStorage.setItem(key,JSON.stringify(test));return true;}
      catch(e){note='Không lưu được trên thiết bị. Hãy kiểm tra dung lượng trình duyệt.';return false;}
    }
    function btn(id,title,main){return '<button type="button" id="ltai-'+id+'" class="btn '+(main?'btn-primary':'')+'">'+title+'</button>';}
    function bind(id,fn){var b=root.querySelector('#ltai-'+id);if(b)b.onclick=fn;}
    function draw(){
      clearInterval(timer);
      var count=test?test.q.length:0, full=count===15;
      var view='<h3>Đề tự luyện do AI tạo</h3><p class="muted small">15 câu mới theo dạng bài trong lộ trình · 45 phút từ khi bắt đầu. Mỗi lần tạo một câu dùng một lượt AI. Đề và điểm tự luyện lưu trên trình duyệt này, không tính xếp hạng. AI có thể sai đáp án.</p>';
      if(test) view+='<p><b>'+ (test.school==='chuyen'?'Chuyên Phan Bội Châu':'THPT công lập')+' · '+h(test.score)+'/10</b> · Đã tạo '+count+'/15 câu</p>';
      if(!hocOk()) view+='<p>Chưa kết nối trợ lý AI.</p>';
      if(note) view+='<p role="status">'+h(note)+'</p>';
      if(busy) view+='<progress max="15" value="'+count+'"></progress> '+btn('stop','Tạm dừng');
      else if(!full){
        if(hocOk() && (test||rows.length)) view+=btn('make',test?'Tạo tiếp các câu còn thiếu':'Tạo đề AI 15 câu',true);
        else if(!rows.length) view+='<p>Cần ít nhất một bài mẫu đang mở để tạo câu cùng dạng.</p>';
      }else if(!test.end) view+=btn('begin','Bắt đầu làm bài',true);
      else if(!test.done) view+=btn('resume','Tiếp tục làm bài',true);
      else view+='<p><b>Đúng '+test.right+'/15 · '+fmt10(Math.round(test.right*100/15)/10)+'/10 điểm</b></p>'+btn('review','Xem lại bài',true);
      if(test&&!busy) view+=' '+btn('reset',test.done?'Tạo bộ khác':'Bỏ đề này');
      root.innerHTML=view;
      bind('reset',function(){if(confirm('Xóa bộ AI hiện tại và kết quả trên thiết bị này?')){test=null;note='';save();draw();}});
      bind('stop',function(){stop=true;this.disabled=true;this.textContent='Đang chờ câu hiện tại…';});
      bind('make',generate);
      bind('begin',function(){test.end=Date.now()+2700000;save();run();});
      bind('review',run);bind('resume',run);
      if(full && test.end && !test.done && Date.now()>=test.end) finish();
    }
    async function generate(){
      if(busy)return;
      if(!test){
        if(!rows.length)return;
        test={school:opt.school,score:opt.score,ids:Array.from({length:15},function(_,i){return rows[i%rows.length].p.id;}),q:[],a:[]};
      }
      busy=true;stop=false;note='Đang tạo từng câu…';draw();
      try{
        var available=await olProblems();
        while(test.q.length<15 && !stop && root.isConnected){
          var id=test.ids[test.q.length], p=available.find(function(x){return x.id===id;});
          if(!p||!['trac_nghiem','dien_so','dung_sai'].includes(p.loai))throw Error('Bài mẫu không còn mở. Hãy bỏ đề và tạo lại.');
          if((await DB.me()).id!==me.id || !root.isConnected)return;
          var r=await DB.aiHoc({bai_id:id,che_do:'sinh_doi'});
          if((await DB.me()).id!==me.id || !root.isConnected)return;
          var next=ltQuestion(p,r,test.q);
          test.q.push(next);
          note=test.q.length===15?'Đề đã sẵn sàng.':stop?'Đã tạm dừng.':'Đang tạo từng câu…';
          if(!save())break;
          if(r.luot_con===0 && test.q.length<15){note='Đã hết lượt AI. Bạn có thể tạo tiếp khi được cấp thêm lượt.';break;}
          if(root.isConnected)draw();
        }
      }catch(e){note=e.message||'Chưa tạo được câu. Hãy thử lại.';}
      finally{busy=false;if(root.isConnected)draw();}
    }
    function finish(){
      if(test.done)return;
      clearInterval(timer); test.done=true;
      test.right=test.q.filter(function(q,i){return ltCorrect(q,test.a[i]);}).length;
      save();run();
    }
    function run(){
      clearInterval(timer);
      if(!test.done && Date.now()>=test.end){finish();return;}
      var done=test.done;
      root.innerHTML='<div class="card-head"><h3>'+(done?'Đúng '+test.right+'/15 câu':'Đề tự luyện AI')+'</h3>'+btn('back','Về lộ trình')+'</div>'+
        (done?'<p>Điểm tham khảo · '+fmt10(Math.round(test.right*100/15)/10)+'/10</p>':'<div class="td-bar" style="position:sticky;top:72px;z-index:5"><b id="ltai-time"></b><span id="ltai-count"></span>'+btn('send','Nộp bài',true)+'</div>')+
        '<p id="ltai-note" role="status">'+h(note)+'</p>'+test.q.map(function(q,i){
          var v=test.a[i]||'', body='';
          if(q.loai==='trac_nghiem') body=q.lua_chon.map(function(x,j){var letter='ABCD'[j];return '<label class="check" style="padding:9px"><input type="radio" name="ltai'+i+'" value="'+letter+'" '+(v===letter?'checked':'')+'> '+letter+'. '+R.inline(x)+'</label>';}).join('');
          else if(q.loai==='dung_sai')body=TF.controls(q,v);
          else body='<input class="input" maxlength="300" aria-label="Đáp số câu '+(i+1)+'" placeholder="Nhập đáp số" value="'+h(v)+'">';
          function show(x){return !x?'Bỏ trống':q.loai==='dung_sai'?TF.format(x):x;}
          return '<article class="card" data-ltai="'+i+'"><b>Câu '+(i+1)+' · '+h(q.dang)+'</b><div class="statement">'+R.inline(q.de)+'</div><fieldset style="border:0;padding:0;min-width:0" '+(done?'disabled':'')+'>'+body+'</fieldset>'+
            (done?'<p><b>'+(ltCorrect(q,v)?'Đúng':'Chưa đúng')+'</b> · Bạn chọn '+h(show(v))+' · Đáp án '+h(show(q.ans))+'</p>'+(q.sol?'<details><summary>Lời giải AI</summary>'+R.inline(q.sol)+'</details>':''):'')+'</article>';
        }).join('')+(done?btn('close','Về lộ trình'):btn('submit','Nộp bài',true));
      bind('back',draw);bind('close',draw);if(done)return;
      function tick(){
        if(!root.isConnected){clearInterval(timer);return;}
        var t=Math.ceil((test.end-Date.now())/1000);
        if(t<=0){finish();return;}
        root.querySelector('#ltai-time').textContent=pad(Math.floor(t/60))+':'+pad(t%60);
        root.querySelector('#ltai-count').textContent=test.q.filter(function(q,i){return q.loai==='dung_sai'?TF.complete(test.a[i]):String(test.a[i]||'').trim();}).length+'/15 câu';
      }
      root.querySelectorAll('[data-ltai]').forEach(function(box,i){
        box.oninput=box.onchange=function(e){
          if(test.done||Date.now()>=test.end){finish();return;}
          test.a[i]=test.q[i].loai==='dung_sai'?TF.value(box):e.target.value;
          if(!save())root.querySelector('#ltai-note').textContent=note;
          tick();
        };
      });
      function submit(){if(confirm('Nộp bài và xem lời giải?'))finish();}
      bind('send',submit);bind('submit',submit);timer=setInterval(tick,1000);tick();
    }
    draw();
  }
  function alPanel(me, ps, dash, subs, nb) {
    var el = document.getElementById('al-panel'); if (!el) return;
    var key = olKey(me.id,'adaptive'), opt = alSettings(lsGet(key,{}));
    el.innerHTML = '<div class="card-head"><h2>Lộ trình ôn tập thích ứng</h2><span class="chip chip-tag">Cá nhân hóa</span></div>' +
      '<p class="muted">Chọn mục tiêu để hệ thống kết hợp bản đồ kỹ năng, lịch sử trả lời và lỗi sai, sau đó đề xuất một bộ luyện tập riêng.</p>' +
      '<div class="grid2"><div><label class="lbl" for="al-school">Mục tiêu tuyển sinh</label><select class="input" id="al-school"><option value="thuong">THPT công lập</option><option value="chuyen">THPT chuyên Phan Bội Châu</option></select></div>' +
      '<div><label class="lbl" for="al-score">Điểm Toán mục tiêu /10</label><select class="input" id="al-score">' +
      Array.from({length:11},function(_,i){var x=5+i*.5; return '<option value="'+x+'">'+x.toFixed(1).replace('.',',')+'</option>';}).join('') +
      '</select></div></div><p class="muted small">Mục tiêu chỉ định hướng mức độ luyện tập, không phải điểm chuẩn, dự báo điểm hay ma trận đề chính thức. Cài đặt lưu trên trình duyệt này theo tài khoản.</p>' +
      '<section id="ltvar" class="card" style="margin:18px 0;overflow-wrap:anywhere"></section><section id="ltai" class="card" style="margin:18px 0;overflow-wrap:anywhere"></section><div id="al-output" aria-live="polite"></div>';
    var school = el.querySelector('#al-school'), score = el.querySelector('#al-score');
    school.value = opt.school; score.value = String(opt.score);
    function draw() {
      opt = alSettings({school:school.value,score:score.value}); lsSet(key,opt);
      var plan = alChoose(ps,dash ? dash.dangs : [],subs,nb,opt,todayKey()), rows = plan.rows;
      var known = rows.some(function(x){return x.known;});
      var draft = lsGet(olKey(me.id,'exam'),null);
      el.querySelector('#al-output').innerHTML =
        '<div class="divider" style="margin:16px 0"></div><div class="card-head"><h3>Bộ câu hỏi đề xuất · '+rows.length+'/15 câu</h3></div>' +
        '<p class="muted small">'+ (!dash ? 'Chưa tải được bản đồ năng lực; đề xuất tạm theo lịch sử hiện có và mục tiêu.' : !known ? 'Chưa đủ dữ liệu độc lập ở các dạng được chọn (tối thiểu 3 bài/dạng). Bộ này giúp đánh giá thêm.' : 'Ưu tiên dạng chưa đạt mục tiêu, bài sai gần đây và bài đến hạn ôn; điều chỉnh độ khó theo năng lực.') +'</p>' +
        (rows.length<15 ? '<p class="tt-warn">Ngân hàng hiện chỉ có '+rows.length+' câu phù hợp; không tự tạo hoặc lặp câu để bù.</p>':'') +
        (rows.length ? '<div class="p-meta"><span class="chip">Dễ: '+plan.counts[1]+'</span><span class="chip">Trung bình: '+plan.counts[2]+'</span><span class="chip">Khó: '+plan.counts[3]+'</span></div>' +
          '<p class="muted small">Phân bổ theo dạng: '+Object.keys(plan.topics).map(function(k){return h(k)+' ('+plan.topics[k]+')';}).join(' · ')+'</p>' +
          '<div class="actions">'+(draft ? '<a class="btn btn-primary" href="#/on-luyen/thi-thu/lam">Tiếp tục đề đang làm</a><span class="muted small">Hoàn thành hoặc huỷ đề cũ trong Thi thử trước khi bắt đầu bộ mới.</span>' : '<button type="button" class="btn btn-primary" id="al-start">Làm bộ '+rows.length+' câu · 45 phút</button>')+'</div>' +
          '<div class="kq-qs">'+rows.map(function(x,i){var p=x.p; return '<a class="kq-q" href="#/bai/'+h(p.id)+'"><span class="kq-n">'+(i+1)+'</span><span class="kq-t"><b>'+h(p.tieu_de || p.id)+'</b><em>'+h(p.dang || 'Chưa phân loại')+' · '+h(x.reason)+(x.known?' · đúng lần đầu '+x.rate+'%':'')+'</em></span>'+khoChip(x.k)+'</a>';}).join('')+'</div>' : '<p class="muted">Chưa có bài luyện phù hợp. Hãy thử tải lại hoặc nhờ giáo viên bổ sung ngân hàng bài.</p>');
      var start = el.querySelector('#al-start');
      if (start) start.onclick = async function() {
        start.disabled=true;
        try {
          var current=await DB.me();
          if (!current || current.id !== me.id || current.staff) {toast('Vui lòng đăng nhập lại bằng tài khoản học sinh.','err');return;}
          if (lsGet(olKey(me.id,'exam'),null)) {toast('Bạn đang có đề làm dở.','err');draw();return;}
          var fresh=await DB.listProblems();
          var valid=new Set(fresh.filter(function(p){return !p.rieng&&!p.thuoc_thi&&['dien_so','trac_nghiem','dung_sai'].indexOf(p.loai)>=0;}).map(function(p){return p.id;}));
          if (rows.some(function(x){return !valid.has(x.p.id);})) {toast('Ngân hàng bài đã thay đổi. Hãy tải lại lộ trình.','err');return;}
          if (!el.isConnected || !start.isConnected) return;
          if (lsGet(olKey(me.id,'exam'),null)) {toast('Bạn đang có đề làm dở.','err');draw();return;}
          var now=Date.now(), exam={id:'LT'+now.toString(36).toUpperCase(),mt:opt.school==='chuyen'?'nang-cao':'chuan',mins:45,startedAt:now,endsAt:now+45*60000,pids:rows.map(function(x){return x.p.id;}),answers:{},flags:{}};
          lsSet(olKey(me.id,'exam'),exam);
          var saved=lsGet(olKey(me.id,'exam'),null);
          if (!saved || saved.id!==exam.id) {toast('Không lưu được đề trên trình duyệt.','err');return;}
          location.hash='#/on-luyen/thi-thu/lam';
        } catch(e) {toast('Không thể bắt đầu bộ luyện: '+e.message,'err');}
        finally {start.disabled=false;}
      };
    }
    var liveRows=[];
    function update(){draw();liveRows.splice(0,liveRows.length,...alChoose(ps,dash?dash.dangs:[],subs,nb,opt,todayKey()).rows);}
    school.onchange=score.onchange=update;update();
    ltVariant(el.querySelector('#ltvar'),me,liveRows,{get school(){return opt.school;},get score(){return opt.score;}});
    ltAI(el.querySelector('#ltai'),me,liveRows,{get school(){return opt.school;},get score(){return opt.score;}});

  }

  async function viewPlan() {
    var me = await olMe();
    if (!me) { olNeedLogin('Lộ trình học'); return; }
    var ps = await olProblems(), dash = null;
    try { dash = await DB.dashboard(); } catch (e) { dash = null; }
    var nb = (await nbSync(me)).nb, subs = [];
    try { subs = await DB.submissions({ mine: true, limit: 20000 }); } catch (e) { subs = []; }
    var opt = Object.assign({ muc: 'vua' }, lsGet(olKey(me.id, 'plan'), {})), M = OL_MUC[opt.muc] || OL_MUC.vua, ph = olPhase();
    var t = todayKey(), ws = weekStart(t), we = addDays(ws, 6), wsT = new Date(ws + 'T00:00:00').getTime();
    var pm = olMap(ps), wk = subs.filter(function (s) { return s.at >= wsT; });
    var triedW = {}; wk.forEach(function (s) { var p = pm[s.pid]; if (p) (triedW[p.dang] = triedW[p.dang] || {})[s.pid] = 1; });
    var dangs = (dash ? dash.dangs : []).filter(function (d) { return ps.some(function (p) { return p.dang === d.dang; }); });
    var unsolved = {}; ps.forEach(function (p) { if (p.status !== 'ac') unsolved[p.dang] = (unsolved[p.dang] || 0) + 1; });
    var pri = dangs.filter(function (d) { return unsolved[d.dang]; }).slice().sort(function (a, b) {
      return (OL_LV[a.level] || OL_LV.none)[0] - (OL_LV[b.level] || OL_LV.none)[0] || (a.thanhThao == null ? 101 : a.thanhThao) - (b.thanhThao == null ? 101 : b.thanhThao) || a.pct - b.pct;
    });
    var dueW = nbActive(nb).filter(function (k) { return nb[k].due <= we && pm[k]; });
    var revDone = Object.keys(nb).filter(function (k) { return nb[k].last && nb[k].last >= wsT; }).length;
    var revT = Math.min(dueW.length + revDone, Math.round(M.bai * 0.3));
    // chia số bài cho các dạng ưu tiên (50% · 30% · 20%), không giao quá số bài còn lại của dạng; phần dư chuyển sang dạng kế tiếp
    var practice = M.bai - revT, shares = [0.5, 0.3, 0.2], tasks = [], left = practice;
    pri.forEach(function (d, i) {
      if (left <= 0 || tasks.length >= 5) return;
      var got = Object.keys(triedW[d.dang] || {}).length, cap = unsolved[d.dang] + got;
      var want = Math.min(i < 3 ? Math.max(2, Math.round(practice * shares[i])) : left, left, cap);
      if (want <= 0) return;
      tasks.push({ d: d, want: want, got: got }); left -= want;
    });
    var exW = olExams(me.id).filter(function (e) { return e.at >= wsT; }).length, exT = M.thi + (ph && ph.i >= 3 ? 1 : 0);
    function why(d) {
      if (d.level === 'weak') return 'Tỉ lệ đúng lần đầu ' + d.thanhThao + '% trên ' + d.evidence + ' bài – làm từ bài dễ lên.';
      if (d.level === 'mid') return 'Tỉ lệ đúng lần đầu ' + d.thanhThao + '% – luyện thêm để chắc tay.';
      if (d.level === 'new') return 'Mới có ' + (d.evidence || 0) + ' bài làm độc lập – cần thêm để đánh giá.';
      if (d.level === 'none') return 'Chưa làm bài nào của dạng này.';
      return 'Đang làm tốt (' + d.thanhThao + '%) – thử các bài khó hơn.';
    }
    function nextP(d) {
      var c = ps.filter(function (p) { return p.dang === d.dang && p.status !== 'ac'; });
      c.sort(function (a, b) { return (d.level === 'good' ? b.do_kho - a.do_kho : a.do_kho - b.do_kho) || ((a.status === 'tried') - (b.status === 'tried')); });
      return c[0];
    }
    var allT = tasks.reduce(function (s, x) { return s + Math.min(x.got, x.want); }, 0) + Math.min(revDone, revT) + Math.min(exW, exT);
    var allW = tasks.reduce(function (s, x) { return s + x.want; }, 0) + revT + exT, pct = allW ? Math.round(allT / allW * 100) : 0;
    var DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    var days = DN.map(function (n, i) { var k = addDays(ws, i); return { n: n, k: k, c: wk.filter(function (s) { return todayKey(s.at) === k; }).length }; });
    function taskCard(icon, title, sub, got, want, href, btn, color, i) {
      var done = got >= want, p = Math.min(100, Math.round(got / Math.max(want, 1) * 100));
      return '<article class="lt-task' + (done ? ' done' : '') + '" style="--c:' + color + ';--i:' + i + '"><div class="lt-ic" aria-hidden="true">' + (done ? '✅' : icon) + '</div>' +
        '<div class="lt-m"><b>' + title + '</b><span>' + sub + '</span><div class="lt-bar"><i style="width:' + p + '%"></i></div></div>' +
        '<div class="lt-n"><b>' + Math.min(got, want) + '</b>/' + want + '</div>' + (href ? '<a class="btn btn-sm' + (done ? '' : ' btn-primary') + '" href="' + href + '">' + btn + '</a>' : '') + '</article>';
    }
    var ti = 0;
    V.innerHTML =
      '<div class="page-head"><h1>Lộ trình học</h1><span class="muted">Tuần ' + dmy(ws) + ' – ' + dmy(we) + '</span></div>' +
      '<p class="muted lead">Kế hoạch tuần tự điều chỉnh theo kết quả của bạn: dạng nào yếu được ưu tiên, bài sai được ôn đúng hẹn, mỗi tuần một đề thi thử.</p>' +
      olTabs('lo-trinh') +
      (!me.staff ? '<section class="card" id="al-panel" style="margin-bottom:20px"></section>' : '') +
      '<section class="lt-hero">' +
        '<div class="lt-ring" style="--p:' + pct + '"><div><b>' + pct + '%</b><span>kế hoạch tuần</span></div></div>' +
        '<div class="lt-hm"><div class="lt-week">' + days.map(function (d) {
          return '<div class="lt-day' + (d.k === t ? ' now' : '') + (d.c ? ' on' : '') + (d.k > t ? ' fut' : '') + '"><span>' + d.n + '</span><i>' + (d.c ? (d.c > 9 ? '9+' : d.c) : d.k > t ? '' : '·') + '</i></div>';
        }).join('') + '</div>' +
        '<div class="lt-muc"><span>Nhịp học:</span>' + Object.keys(OL_MUC).map(function (k) { return '<button type="button" data-muc="' + k + '" class="' + (k === opt.muc ? 'on' : '') + '" title="' + OL_MUC[k].mo + '">' + OL_MUC[k].ten + '</button>'; }).join('') + '</div>' +
        (ph ? '<div class="lt-ph"><div class="lt-phs">' + ['Nền tảng', 'Củng cố', 'Tăng tốc', 'Nước rút'].map(function (n, i) { return '<span class="' + (i < ph.i ? 'past' : i === ph.i ? 'now' : '') + '">' + n + '</span>'; }).join('') + '</div><p>🎯 Còn <b>' + ph.n + ' ngày</b> tới ngày thi (' + dmy(ph.d) + ') · giai đoạn <b>' + ph.ten + '</b>: ' + ph.mo + '</p></div>'
          : '<p class="lt-noexam">📅 Chưa đặt ngày thi. <a href="#/vui">Đặt ở Góc vui</a> để lộ trình chia giai đoạn cho bạn.</p>') +
        '</div></section>' +
      '<h2 class="ol-h">📋 Việc của tuần này</h2><div class="lt-tasks">' +
        tasks.map(function (x) {
          var L = OL_LV[x.d.level] || OL_LV.none, np = nextP(x.d);
          return taskCard('📘', 'Luyện ' + x.want + ' bài: ' + h(x.d.dang), '<em style="color:' + L[2] + '">' + L[1] + '</em> · ' + why(x.d), x.got, x.want, np ? '#/bai/' + h(np.id) : '', 'Bài tiếp →', L[2], ti++);
        }).join('') +
        (revT ? taskCard('📕', 'Ôn ' + revT + ' bài trong sổ lỗi sai', dueW.length ? dueW.length + ' bài đến hạn trong tuần' : 'Ôn đúng hẹn để nhớ lâu', revDone, revT, '#/on-luyen/loi-sai', 'Mở sổ', '#8A63C9', ti++) : '') +
        taskCard('📝', 'Làm ' + exT + ' đề thi thử', 'Đo tiến bộ và tập quản lý thời gian', exW, exT, '#/on-luyen/thi-thu', 'Thi thử', '#2B56B0', ti++) +
        (!tasks.length ? '<div class="ol-empty"><p class="muted">Bạn đã giải hết ngân hàng bài! Hãy thi thử thường xuyên để giữ phong độ.</p></div>' : '') +
      '</div>' +
      '<h2 class="ol-h">🗺 Bản đồ kỹ năng</h2><p class="muted small">Màu theo tỉ lệ đúng ở lần trả lời đầu (không tính bài đã xem lời giải trước) – chỉ là chỉ báo hỗ trợ luyện tập. Bấm vào một dạng để làm bài tiếp theo.</p>' +
      '<div class="lt-map">' + dangs.slice().sort(function (a, b) { return (OL_LV[a.level] || OL_LV.none)[0] - (OL_LV[b.level] || OL_LV.none)[0] || a.dang.localeCompare(b.dang, 'vi'); }).map(function (d, i) {
        var L = OL_LV[d.level] || OL_LV.none, np = nextP(d);
        return '<a class="lt-sk" style="--c:' + L[2] + ';--i:' + i + '" href="' + (np ? '#/bai/' + h(np.id) : '#/bai') + '"><b>' + h(d.dang) + '</b><span class="lt-lv">' + L[1] + (d.thanhThao != null && d.duDuLieu ? ' · đúng ' + d.thanhThao + '%' : '') + '</span>' +
          '<i class="lt-cov"><em style="width:' + d.pct + '%"></em></i><small>Đã giải ' + d.solved + '/' + d.total + ' bài</small></a>';
      }).join('') + '</div>';
    if (!me.staff) alPanel(me, ps, dash, subs, nb);
    $$('[data-muc]').forEach(function (b) { b.onclick = function () { opt.muc = b.getAttribute('data-muc'); lsSet(olKey(me.id, 'plan'), opt); viewPlan(); }; });
    olBadge();
  }

  ROUTES.splice(1, 0,
    [/^#\/on-luyen$/, function () { location.replace('#/on-luyen/lo-trinh'); }, 'Ôn luyện'],
    [/^#\/on-luyen\/lo-trinh$/, viewPlan, 'Lộ trình học'],
    [/^#\/on-luyen\/loi-sai$/, viewMistakes, 'Sổ lỗi sai'],
    [/^#\/on-luyen\/thi-thu$/, viewMock, 'Thi thử'],
    [/^#\/on-luyen\/thi-thu\/lam$/, viewMockRun, 'Đang thi thử'],
    [/^#\/on-luyen\/thi-thu\/kq\/([A-Za-z0-9_-]+)$/, viewMockResult, 'Kết quả thi thử']);
  addEventListener('hashchange', function () { setTimeout(olBadge, 300); });
  setTimeout(olBadge, 800);

  // ======================================================================
  // GÓC VUI (phần 2): Thú cưng học tập · Rương báu & album sticker · Thách đấu Rô-bốt
  //                   · Thẻ công thức · Vẽ đồ thị y = ax² và y = mx + n
  // ======================================================================

  // ---------------- Thú cưng học tập ----------------
  // @24 Thú cưng, thẻ công thức và đồ thị
  // fun2Mount ghép các tiện ích vào Góc vui. Các nhóm pet, chest, duel, fc và gr lần lượt xử lý
  // thú cưng, rương thưởng, đấu rô-bốt, thẻ công thức và đồ thị. Hàm đuôi Html dựng giao diện, Bind gắn sự kiện.
  var PET_LV = [
    [0, '🥚', 'Quả trứng toán học'], [60, '🐣', 'Chim non mới nở'], [180, '🐥', 'Chim con lon ton'], [400, '🐤', 'Chim vàng chăm chỉ'],
    [750, '🐦', 'Chim xanh lanh lợi'], [1300, '🦜', 'Vẹt thông thái'], [2100, '🦚', 'Công rực rỡ'], [3300, '🦅', 'Đại bàng tính nhanh'], [5000, '🐉', 'Rồng toán học']
  ];
  var PET_SAY = {
    vui: ['Hôm nay học giỏi quá! 🎉', 'Thêm một bài nữa là mình lớn nhanh lắm!', 'Bạn có biết: số 0 không âm cũng không dương đó!', 'π ≈ 3,14159… mình thuộc tới đó thôi 😅', 'Học xong nhớ uống nước nha!', 'Mình thích nhất là hệ thức Vi-ét!'],
    nho: ['Mình nhớ bạn quá…', 'Hôm nay mình chưa được ăn bài nào 🥺', 'Làm 1 bài thôi cũng được mà!'],
    doi: ['Đói quá… cho mình 1 bài toán đi! 🍽', 'Bụng kêu ọc ọc rồi nè 😢', 'Làm 1 bài để mình có sức nhé!'],
    ngu: ['Zzz… 😴', 'Mình ngủ đông rồi… làm bài để đánh thức mình nhé', 'Lâu quá không gặp…']
  };
  async function petData(me) {
    var subs = [];
    try { subs = await DB.submissions({ mine: true, limit: 20000 }); } catch (e) { subs = []; }
    var ac = {}, last = 0;
    subs.forEach(function (s) { if (s.verdict === 'AC') ac[s.pid] = 1; last = Math.max(last, s.at); });
    var nb = nbLoad(me.id), rev = Object.keys(nb).reduce(function (t, k) { return t + (nb[k].rev || 0); }, 0);
    var ex = olExams(me.id).length, daily = lsGet('on10.daily.done', []).length;
    var parts = [['Bài đã giải', Object.keys(ac).length, 20], ['Lượt nộp', subs.length, 2], ['Lần ôn lỗi sai', rev, 15], ['Đề thi thử', ex, 30], ['Thử thách hôm nay', daily, 25]];
    var xp = parts.reduce(function (t, p) { return t + p[1] * p[2]; }, 0);
    var lv = 0; PET_LV.forEach(function (x, i) { if (xp >= x[0]) lv = i; });
    var gap = last ? dayDiff(todayKey(last), todayKey()) : 99;
    var mood = gap === 0 ? 'vui' : gap === 1 ? 'nho' : gap <= 3 ? 'doi' : 'ngu';
    return { xp: xp, lv: lv, parts: parts, mood: mood, gap: gap, today: subs.filter(function (s) { return todayKey(s.at) === todayKey(); }).length };
  }
  function petFace(em, lv) {
    if (lv < 1 || lv > 7) return em; // trứng và rồng giữ nguyên
    var sc = [0, 0.72, 0.8, 0.88, 0.95, 1, 1.06, 1.12][lv], u = 'mg' + lv;
    return '<svg class="pet-mango" viewBox="0 0 100 100" width="1em" height="1em" style="width:1em;height:1em;display:block;overflow:visible" role="img" aria-label="Chim xoài"><g transform="translate(50 100) scale(' + sc + ') translate(-50 -100)">' +
      '<defs><linearGradient id="' + u + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2493F"/><stop offset=".38" stop-color="#F7833A"/><stop offset=".72" stop-color="#FFC531"/><stop offset="1" stop-color="#FFD84A"/></linearGradient>' +
      '<radialGradient id="' + u + 'h" cx=".35" cy=".28" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + u + 'l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6DBB5A"/><stop offset="1" stop-color="#2F8A3F"/></linearGradient></defs>' +
      '<path d="M40 86 v7 M60 86 v7 M34 94 h13 M54 94 h13" stroke="#F29A2E" stroke-width="3.2" stroke-linecap="round" fill="none"/>' +
      '<path d="M50 14 C26 14 12 36 13 58 C14 80 30 90 50 90 C72 90 88 78 88 58 C88 36 74 14 50 14Z" fill="url(#' + u + 'b)"/>' +
      '<path d="M50 14 C26 14 12 36 13 58 C14 80 30 90 50 90 C72 90 88 78 88 58 C88 36 74 14 50 14Z" fill="url(#' + u + 'h)"/>' +
      '<path d="M52 12 C60 4 74 6 80 14 C70 22 56 22 52 12Z" fill="url(#' + u + 'l)"/><path d="M54 13 C62 12 70 12 77 14" stroke="#2F7A38" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
      '<path d="M14 50 L26 47 L24 60 Z" fill="#F7B6A4" stroke="#E9967F" stroke-width="1" stroke-linejoin="round"/>' +
      '<circle cx="37" cy="40" r="3.6" fill="#1B1B22"/><circle cx="38.2" cy="38.8" r="1.1" fill="#fff"/>' +
      '<ellipse cx="33" cy="52" rx="5" ry="3" fill="#FF8A7A" opacity=".45"/>' +
      '<path d="M58 56 C70 54 80 62 76 74 C68 78 58 72 58 56Z" fill="#E8742B" opacity=".35"/></g></svg>';
  }
  function petHtml(me, d) {
    var L = PET_LV[d.lv], N = PET_LV[d.lv + 1], name = lsGet(olKey(me.id, 'pet.ten'), 'Xoài');
    var pct = N ? Math.round((d.xp - L[0]) / (N[0] - L[0]) * 100) : 100;
    var MOOD = { vui: ['😄', 'Vui vẻ', 'Đã được ăn hôm nay'], nho: ['🙂', 'Nhớ bạn', 'Hôm qua có học – hôm nay chưa'], doi: ['😢', 'Đói bụng', d.gap + ' ngày chưa học'], ngu: ['😴', 'Ngủ đông', d.gap >= 99 ? 'Chưa làm bài nào' : d.gap + ' ngày chưa học'] }[d.mood];
    return '<section class="card fun-card pet-card mood-' + d.mood + '">' +
      '<div class="fun-h"><span class="fun-ic" aria-hidden="true">🐣</span><div><h2>Thú cưng học tập</h2><p class="muted small">Lớn lên mỗi khi bạn giải bài, ôn lỗi sai, thi thử</p></div></div>' +
      '<div class="pet-stage"><div class="pet-sky" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<button type="button" class="pet" id="pet" aria-label="Vuốt ve ' + h(name) + '"><span class="pet-e">' + petFace(L[1], d.lv) + '</span><span class="pet-sh"></span></button>' +
        '<div class="pet-say" id="pet-say">' + h(PET_SAY[d.mood][0]) + '</div></div>' +
      '<div class="pet-name"><b id="pet-n">' + h(name) + '</b><button type="button" class="pet-ren" id="pet-ren" title="Đặt tên" aria-label="Đặt tên thú cưng">✏️</button><span class="pet-lv">Cấp ' + (d.lv + 1) + ' · ' + L[2] + '</span></div>' +
      '<div class="pet-xp"><i style="width:' + pct + '%"></i><span>' + fmtN(d.xp) + ' XP' + (N ? ' · còn ' + fmtN(N[0] - d.xp) + ' XP để thành ' + N[1] + ' ' + N[2] : ' · cấp tối đa!') + '</span></div>' +
      '<div class="pet-mood"><span class="pet-m">' + MOOD[0] + ' <b>' + MOOD[1] + '</b></span><span class="muted small">' + MOOD[2] + '</span>' + (d.mood !== 'vui' ? '<a class="btn btn-primary btn-sm" href="#/bai">Cho ăn: làm 1 bài 🍽</a>' : '') + '</div>' +
      '<details class="pet-how"><summary>XP đến từ đâu?</summary><ul>' + d.parts.map(function (p) { return '<li><span>' + p[0] + '</span><b>' + p[1] + ' × ' + p[2] + '</b></li>'; }).join('') + '</ul>' +
        '<div class="pet-evo">' + PET_LV.map(function (x, i) { return '<span class="' + (i <= d.lv ? 'on' : '') + '" title="' + x[2] + ' · ' + fmtN(x[0]) + ' XP">' + (i <= d.lv ? x[1] : '❔') + '</span>'; }).join('') + '</div></details>' +
    '</section>';
  }
  function petBind(me, d) {
    var pet = document.getElementById('pet'), say = document.getElementById('pet-say'), k = 0;
    pet.onclick = function () {
      k++;
      var lines = PET_SAY[d.mood];
      say.textContent = k % 5 === 0 ? 'Hihi, nhột quá! 🤭' : lines[k % lines.length];
      say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop');
      pet.classList.remove('hop'); void pet.offsetWidth; pet.classList.add('hop');
      for (var i = 0; i < 3; i++) {
        var hrt = document.createElement('span'); hrt.className = 'pet-heart'; hrt.textContent = ['💛', '💖', '✨'][i];
        hrt.style.setProperty('--x', (Math.random() * 80 - 40) + 'px'); hrt.style.animationDelay = (i * 0.12) + 's';
        pet.parentNode.appendChild(hrt); setTimeout(function (x) { x.remove(); }.bind(null, hrt), 1600);
      }
    };
    document.getElementById('pet-ren').onclick = function () {
      var n = document.getElementById('pet-n');
      if (n.querySelector('input')) return;
      var cur = n.textContent;
      n.innerHTML = '<input class="input pet-in" maxlength="16" value="' + h(cur) + '" aria-label="Tên thú cưng">';
      var inp = n.querySelector('input'); inp.focus(); inp.select();
      function done() { var v = inp.value.trim().slice(0, 16) || 'Xoài'; lsSet(olKey(me.id, 'pet.ten'), v); n.textContent = v; toast('Đã đặt tên: ' + v, 'ok'); }
      inp.onkeydown = function (e) { if (e.key === 'Enter') inp.blur(); };
      inp.onblur = done;
    };
  }

  // ---------------- Rương báu hằng ngày & album sticker ----------------
  var STK_R = { t: ['Thường', '#8D96A8', 60], h: ['Hiếm', '#4E7BD6', 28], s: ['Sử thi', '#8A63C9', 10], l: ['Huyền thoại', '#D7A13E', 2] };
  var STK = [
    ['pi', 'π', 'Số Pi', 'l'], ['inf', '∞', 'Vô cực', 'l'], ['rong', '🐉', 'Rồng toán học', 'l'],
    ['vie', '🎯', 'Thần Vi-ét', 's'], ['delta', 'Δ', 'Delta quyền năng', 's'], ['pyt', '📐', 'Pitago', 's'], ['vuong', '👑', 'Vua căn bậc hai', 's'], ['sao', '🌟', 'Ngôi sao điểm 10', 's'],
    ['can', '√', 'Dấu căn', 'h'], ['tong', '∑', 'Xích-ma', 'h'], ['tron', '⭕', 'Đường tròn', 'h'], ['para', '🌈', 'Parabol', 'h'], ['thuoc', '📏', 'Thước kẻ', 'h'], ['compa', '🧭', 'Com-pa', 'h'], ['hoa', '🌸', 'Bông hoa đối xứng', 'h'], ['ten', '🚀', 'Tên lửa đồ thị', 'h'], ['kim', '💎', 'Kim cương lục giác', 'h'], ['oc', '🐚', 'Ốc xoắn Fibonacci', 'h'],
    ['cong', '➕', 'Phép cộng', 't'], ['tru', '➖', 'Phép trừ', 't'], ['nhan', '✖️', 'Phép nhân', 't'], ['chia', '➗', 'Phép chia', 't'], ['bang', '🟰', 'Dấu bằng', 't'], ['but', '✏️', 'Bút chì', 't'], ['tay', '🧽', 'Cục tẩy', 't'], ['sach', '📘', 'Sách giáo khoa', 't'], ['vo', '📓', 'Vở nháp', 't'],
    ['may', '🧮', 'Bàn tính', 't'], ['dong', '⏰', 'Đồng hồ thi', 't'], ['coc', '☕', 'Cốc trà ôn bài', 't'], ['banh', '🍰', 'Bánh chia phần', 't'], ['xuc', '🎲', 'Xúc xắc xác suất', 't'], ['ghim', '📌', 'Ghim tọa độ', 't'], ['bieu', '📊', 'Biểu đồ cột', 't'],
    ['tam', '🔺', 'Tam giác', 't'], ['vuongh', '🟦', 'Hình vuông', 't'], ['khoi', '🧊', 'Khối lập phương', 't'], ['cau', '⚽', 'Hình cầu', 't'], ['non', '🍦', 'Hình nón', 't'], ['tru2', '🥫', 'Hình trụ', 't']
  ];
  function stkRoll() {
    var r = Math.random() * 100, k = r < 2 ? 'l' : r < 12 ? 's' : r < 40 ? 'h' : 't';
    var pool = STK.filter(function (s) { return s[3] === k; });
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function chestHtml(me, d) {
    var al = lsGet(olKey(me.id, 'stk'), {}), opened = lsGet(olKey(me.id, 'ruong'), '') === todayKey();
    var have = STK.filter(function (s) { return al[s[0]]; }).length;
    return '<section class="card fun-card ch-card">' +
      '<div class="fun-h"><span class="fun-ic" aria-hidden="true">🎁</span><div><h2>Rương báu hằng ngày</h2><p class="muted small">Làm ít nhất 1 bài mỗi ngày để mở rương · album ' + have + '/' + STK.length + '</p></div></div>' +
      '<div class="ch-stage" id="ch-stage">' + (opened ? '<div class="ch-done"><span aria-hidden="true">📭</span><b>Hôm nay đã mở rương</b><span class="muted small">Quay lại vào ngày mai nhé!</span></div>'
        : '<button type="button" class="ch-box' + (d.today ? ' ready' : ' locked') + '" id="ch-open"' + (d.today ? '' : ' aria-disabled="true"') + '><span class="ch-e" aria-hidden="true">' + (d.today ? '🎁' : '🔒') + '</span><b>' + (d.today ? 'Bấm để mở rương!' : 'Làm 1 bài hôm nay để mở khoá') + '</b></button>') + '</div>' +
      '<div class="stk-legend">' + Object.keys(STK_R).map(function (k) { return '<span style="--c:' + STK_R[k][1] + '">' + STK_R[k][0] + ' ' + STK_R[k][2] + '%</span>'; }).join('') + '</div>' +
      '<details class="stk-al"><summary>📒 Album sticker (' + have + '/' + STK.length + ')</summary><div class="stk-grid">' + STK.map(function (s) {
        var n = al[s[0]] || 0;
        return '<div class="stk' + (n ? ' on' : '') + '" style="--c:' + STK_R[s[3]][1] + '" title="' + (n ? h(s[2]) + ' · ' + STK_R[s[3]][0] : 'Chưa có') + '"><span class="stk-e">' + (n ? s[1] : '?') + '</span><small>' + (n ? h(s[2]) : '???') + '</small>' + (n > 1 ? '<em>×' + n + '</em>' : '') + '</div>';
      }).join('') + '</div></details>' +
    '</section>';
  }
  function chestBind(me, d) {
    var b = document.getElementById('ch-open');
    if (!b) return;
    b.onclick = function () {
      if (!d.today) { toast('Làm ít nhất 1 bài hôm nay để mở rương nhé!', 'err'); b.classList.remove('fx-shake'); void b.offsetWidth; b.classList.add('fx-shake'); return; }
      if (b.classList.contains('opening')) return;
      b.classList.add('opening');
      setTimeout(function () {
        var s = stkRoll(), al = lsGet(olKey(me.id, 'stk'), {}), isNew = !al[s[0]];
        al[s[0]] = (al[s[0]] || 0) + 1; lsSet(olKey(me.id, 'stk'), al); lsSet(olKey(me.id, 'ruong'), todayKey());
        var R0 = STK_R[s[3]];
        document.getElementById('ch-stage').innerHTML = '<div class="stk-win" style="--c:' + R0[1] + '"><div class="stk-rays" aria-hidden="true"></div><span class="stk-big">' + s[1] + '</span><b>' + h(s[2]) + '</b><span class="stk-rar">' + R0[0] + (isNew ? ' · MỚI!' : ' · đã có, thêm ×1') + '</span></div>';
        if (s[3] === 'l' || s[3] === 's') { if (typeof fxCelebrate === 'function') fxCelebrate(s[3] === 'l' ? 'HUYỀN THOẠI!' : 'Sử thi!', s[1] + ' ' + s[2], s[3] === 'l' ? 2 : 1); }
        else if (typeof fxConfetti === 'function') fxConfetti(0.4);
        setTimeout(function () { if (location.hash === '#/vui') fun2Refresh(me, 'ch'); }, 3200);
      }, 1300);
    };
  }

  // ---------------- Thách đấu Rô-bốt ----------------
  var BOT = { de: ['🤖', 'Rô-bốt Tập Sự', [6500, 9500], 0.7], vua: ['🦾', 'Rô-bốt Lanh Lợi', [4200, 6200], 0.85], kho: ['👾', 'Rô-bốt Siêu Tốc', [2600, 4000], 0.95] };
  var DUEL = null;
  function duelChoices(ans) {
    var set = {}, out = [ans]; set[ans] = 1;
    var cand = [ans + 1, ans - 1, ans + 2, ans - 10, ans + 10, -ans, ans * 2, Math.round(ans / 2), ans + 3, ans - 3];
    olShuffle(cand).forEach(function (c) { if (out.length < 4 && !set[c] && isFinite(c)) { set[c] = 1; out.push(c); } });
    return olShuffle(out);
  }
  function duelHtml(me) {
    var w = lsGet(olKey(me ? me.id : 'khach', 'bot'), {});
    return '<section class="card fun-card bot-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">🤖</span><div><h2>Thách đấu Rô-bốt</h2><p class="muted small">10 câu tính nhanh · ai trả lời đúng trước được điểm</p></div></div><div id="bot-box">' +
      '<div class="bot-pick">' + Object.keys(BOT).map(function (k) {
        var b = BOT[k], st = w[k] || { thang: 0, thua: 0 };
        return '<button type="button" data-bot="' + k + '"><span class="bot-av">' + b[0] + '</span><b>' + b[1] + '</b><small>Nghĩ ' + (b[2][0] / 1000) + '–' + (b[2][1] / 1000) + ' giây · đúng ' + Math.round(b[3] * 100) + '%</small><em>Thắng ' + st.thang + ' · Thua ' + st.thua + '</em></button>';
      }).join('') + '</div></div></section>';
  }
  function duelBind(me) {
    $$('[data-bot]').forEach(function (b) { b.onclick = function () { duelStart(me, b.getAttribute('data-bot')); }; });
  }
  function duelStart(me, lv) {
    DUEL = { me: me, lv: lv, i: 0, you: 0, bot: 0, q: null, t: 0, locked: false, log: [] };
    duelNext();
  }
  function duelNext() {
    var box = document.getElementById('bot-box'); if (!box) { DUEL = null; return; }
    if (DUEL.i >= 10) return duelEnd();
    var q = sprintQ(); DUEL.q = q; DUEL.locked = false; DUEL.wrongYou = false;
    var b = BOT[DUEL.lv], think = b[2][0] + Math.random() * (b[2][1] - b[2][0]);
    DUEL.ch = duelChoices(q.ans);
    box.innerHTML = '<div class="duel">' +
      '<div class="duel-top"><div class="duel-p you"><span>🧑‍🎓</span><b>Bạn</b><em id="du-you">' + DUEL.you + '</em></div><div class="duel-vs">Câu ' + (DUEL.i + 1) + '/10</div><div class="duel-p bot"><em id="du-bot">' + DUEL.bot + '</em><b>' + b[1] + '</b><span>' + b[0] + '</span></div></div>' +
      '<div class="duel-think"><i id="du-th" style="animation-duration:' + Math.round(think) + 'ms"></i><span id="du-tt">' + b[0] + ' đang nghĩ…</span></div>' +
      '<div class="duel-q">' + h(q.q) + '</div>' +
      '<div class="duel-ch">' + DUEL.ch.map(function (c, i) { return '<button type="button" data-ch="' + i + '">' + String(c).replace('.', ',') + '</button>'; }).join('') + '</div>' +
      '<div class="duel-fb" id="du-fb" aria-live="polite"></div></div>';
    $$('[data-ch]').forEach(function (btn) {
      btn.onclick = function () {
        if (DUEL.locked || DUEL.wrongYou) return;
        var v = DUEL.ch[+btn.getAttribute('data-ch')];
        if (v === DUEL.q.ans) { btn.classList.add('ok'); duelScore('you', 'Bạn nhanh hơn! +1 ⚡'); }
        else { btn.classList.add('bad'); DUEL.wrongYou = true; document.getElementById('du-fb').innerHTML = '<span class="bad">Sai rồi – chờ rô-bốt…</span>'; }
      };
    });
    clearTimeout(DUEL.t);
    DUEL.t = setTimeout(function () {
      if (!DUEL || DUEL.locked || !document.getElementById('bot-box')) return;
      var right = Math.random() < b[3];
      var tt = document.getElementById('du-tt');
      if (right) {
        var k = DUEL.ch.indexOf(DUEL.q.ans), el = V.querySelector('[data-ch="' + k + '"]'); if (el) el.classList.add('botok');
        duelScore('bot', b[0] + ' nhanh hơn! Đáp án: ' + String(DUEL.q.ans).replace('.', ','));
      } else {
        if (tt) tt.textContent = b[0] + ' trả lời sai! Cơ hội cho bạn';
        if (DUEL.wrongYou) duelScore(null, 'Cả hai đều sai. Đáp án: ' + String(DUEL.q.ans).replace('.', ','));
        else DUEL.t = setTimeout(function () { if (DUEL && !DUEL.locked) duelScore(null, 'Hết giờ! Đáp án: ' + String(DUEL.q.ans).replace('.', ',')); }, 5000);
      }
    }, think);
  }
  function duelScore(who, msg) {
    DUEL.locked = true; clearTimeout(DUEL.t);
    if (who) DUEL[who]++;
    DUEL.log.push(who);
    var y = document.getElementById('du-you'), bo = document.getElementById('du-bot'), fb = document.getElementById('du-fb'), th = document.getElementById('du-th');
    if (y) y.textContent = DUEL.you; if (bo) bo.textContent = DUEL.bot;
    if (th) th.style.animationPlayState = 'paused';
    if (fb) fb.innerHTML = '<span class="' + (who === 'you' ? 'ok' : 'bad') + '">' + h(msg) + '</span>';
    var el = document.getElementById(who === 'you' ? 'du-you' : 'du-bot'); if (el && who) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    DUEL.i++;
    DUEL.t = setTimeout(duelNext, 1500);
  }
  function duelEnd() {
    var box = document.getElementById('bot-box'); if (!box) { DUEL = null; return; }
    var b = BOT[DUEL.lv], key = olKey(DUEL.me ? DUEL.me.id : 'khach', 'bot');
    var w = lsGet(key, {}), st = w[DUEL.lv] || { thang: 0, thua: 0, hoa: 0 }, res = DUEL.you > DUEL.bot ? 'thang' : DUEL.you < DUEL.bot ? 'thua' : 'hoa';
    st[res] = (st[res] || 0) + 1; w[DUEL.lv] = st; lsSet(key, w);
    box.innerHTML = '<div class="duel-end ' + res + '"><div class="duel-big" aria-hidden="true">' + (res === 'thang' ? '🏆' : res === 'thua' ? b[0] : '🤝') + '</div>' +
      '<b>' + (res === 'thang' ? 'Bạn thắng ' + b[1] + '!' : res === 'thua' ? b[1] + ' thắng rồi…' : 'Hoà!') + '</b><div class="duel-sc">' + DUEL.you + ' : ' + DUEL.bot + '</div>' +
      '<div class="duel-log">' + DUEL.log.map(function (x) { return '<i class="' + (x || 'none') + '"></i>'; }).join('') + '</div>' +
      '<div class="duel-act"><button type="button" class="btn btn-primary" id="du-again">Đấu lại</button><button type="button" class="btn" id="du-back">Chọn rô-bốt khác</button></div></div>';
    if (res === 'thang' && typeof fxCelebrate === 'function') fxCelebrate('Chiến thắng!', 'Bạn đã hạ ' + b[1] + ' ' + DUEL.you + ' : ' + DUEL.bot, DUEL.lv === 'kho' ? 1.6 : 0.9);
    var lv = DUEL.lv, me = DUEL.me;
    document.getElementById('du-again').onclick = function () { duelStart(me, lv); };
    document.getElementById('du-back').onclick = function () { DUEL = null; var w2 = document.createElement('div'); w2.innerHTML = duelHtml(me); box.innerHTML = w2.querySelector('#bot-box').innerHTML; duelBind(me); };
  }

  // ---------------- Thẻ công thức ----------------
  var FC = [
    ['Hằng đẳng thức', '(a + b)²', 'a² + 2ab + b²'], ['Hằng đẳng thức', '(a − b)²', 'a² − 2ab + b²'], ['Hằng đẳng thức', 'a² − b²', '(a − b)(a + b)'],
    ['Hằng đẳng thức', '(a + b)³', 'a³ + 3a²b + 3ab² + b³'], ['Hằng đẳng thức', '(a − b)³', 'a³ − 3a²b + 3ab² − b³'], ['Hằng đẳng thức', 'a³ + b³', '(a + b)(a² − ab + b²)'], ['Hằng đẳng thức', 'a³ − b³', '(a − b)(a² + ab + b²)'],
    ['Căn thức', '√(A²) = ?', '|A|  (= A nếu A ≥ 0; = −A nếu A < 0)'], ['Căn thức', '√A xác định khi nào?', 'A ≥ 0'], ['Căn thức', '√(AB) với A ≥ 0, B ≥ 0', '√A · √B'], ['Căn thức', 'Trục căn: 1 / (√a − √b)  (a, b ≥ 0, a ≠ b)', '(√a + √b) / (a − b)'],
    ['Phương trình bậc hai', 'Biệt thức Δ của ax² + bx + c = 0', 'Δ = b² − 4ac'], ['Phương trình bậc hai', 'Nghiệm khi Δ > 0', 'x₁,₂ = (−b ± √Δ) / (2a)'], ['Phương trình bậc hai', 'Δ′ (với b = 2b′)', "Δ′ = b′² − ac;  x₁,₂ = (−b′ ± √Δ′) / a"],
    ['Phương trình bậc hai', 'Vi-ét: x₁ + x₂ và x₁·x₂', 'x₁ + x₂ = −b/a;  x₁·x₂ = c/a'], ['Phương trình bậc hai', 'x₁² + x₂² theo S, P', 'S² − 2P'], ['Phương trình bậc hai', 'Nhẩm nghiệm khi a + b + c = 0', 'x₁ = 1;  x₂ = c/a'], ['Phương trình bậc hai', 'Nhẩm nghiệm khi a − b + c = 0', 'x₁ = −1;  x₂ = −c/a'],
    ['Phương trình bậc hai', 'Hai nghiệm trái dấu khi nào?', 'a·c < 0'],
    ['Hàm số & đồ thị', 'y = ax² (a > 0): đồng biến / nghịch biến khi?', 'Nghịch biến khi x < 0, đồng biến khi x > 0'], ['Hàm số & đồ thị', 'Hai đường thẳng y = ax + b, y = a′x + b′ song song', 'a = a′ và b ≠ b′'], ['Hàm số & đồ thị', 'Hai đường thẳng vuông góc', 'a · a′ = −1'],
    ['Hàm số & đồ thị', 'Số giao điểm parabol y = ax² và đường thẳng y = mx + n', 'Số nghiệm của ax² − mx − n = 0 (xét Δ = m² + 4an)'],
    ['Tam giác vuông', 'Pi-ta-go (cạnh huyền a)', 'a² = b² + c²'], ['Tam giác vuông', 'Hệ thức với đường cao h, hình chiếu b′, c′', "h² = b′·c′;  a·h = b·c"], ['Tam giác vuông', 'Cạnh góc vuông theo hình chiếu', "b² = a·b′;  c² = a·c′"],
    ['Tam giác vuông', '1/h² = ?', '1/b² + 1/c²'], ['Tam giác vuông', 'sin α, cos α, tan α', 'đối/huyền · kề/huyền · đối/kề'], ['Tam giác vuông', 'sin²α + cos²α', '1'],
    ['Đường tròn', 'Khoảng cách d từ tâm đến dây AB', 'R² = d² + (AB/2)²'], ['Đường tròn', 'Góc nội tiếp so với góc ở tâm cùng chắn một cung', 'Bằng nửa góc ở tâm'], ['Đường tròn', 'Tứ giác nội tiếp ⇔ tổng hai góc đối', '180°'],
    ['Đường tròn', 'Độ dài cung n°', 'l = πRn / 180'], ['Đường tròn', 'Diện tích hình quạt n°', 'S = πR²n / 360'], ['Đường tròn', 'Chu vi và diện tích hình tròn', 'C = 2πR;  S = πR²'],
    ['Hình khối', 'Hình trụ: Sxq và V', 'Sxq = 2πrh;  V = πr²h'], ['Hình khối', 'Hình nón: Sxq và V (đường sinh l)', 'Sxq = πrl;  V = ⅓πr²h'], ['Hình khối', 'Hình cầu: S và V', 'S = 4πR²;  V = ⁴⁄₃πR³']
  ];
  var FCS = { i: 0, list: null, nhom: '', chi: false };
  function fcHtml() {
    var nhom = {}; FC.forEach(function (c) { nhom[c[0]] = 1; });
    return '<section class="card fun-card fc-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">🃏</span><div><h2>Thẻ công thức</h2><p class="muted small">' + FC.length + ' công thức hay gặp trong đề vào 10 · bấm thẻ để lật</p></div></div>' +
      '<div class="fc-tools"><select id="fc-g" class="input" aria-label="Nhóm công thức"><option value="">Tất cả nhóm</option>' + Object.keys(nhom).map(function (g) { return '<option>' + h(g) + '</option>'; }).join('') + '</select>' +
        '<label class="fc-only"><input type="checkbox" id="fc-only"> Chỉ thẻ chưa nhớ</label><button type="button" class="btn btn-sm" id="fc-mix">🔀 Trộn</button></div>' +
      '<div id="fc-box"></div></section>';
  }
  function fcBind(me) {
    var K = olKey(me ? me.id : 'khach', 'fc');
    function build() {
      var mem = lsGet(K, {});
      FCS.list = FC.map(function (c, i) { return i; }).filter(function (i) { return (!FCS.nhom || FC[i][0] === FCS.nhom) && (!FCS.chi || !mem[i]); });
      FCS.i = 0; paint();
    }
    function paint(dir) {
      var box = document.getElementById('fc-box'); if (!box) return;
      var mem = lsGet(K, {}), n = FCS.list.length, done = FC.filter(function (c, i) { return mem[i]; }).length;
      if (!n) { box.innerHTML = '<div class="fc-all"><span aria-hidden="true">🎓</span><b>Bạn đã nhớ hết các thẻ trong nhóm này!</b><button type="button" class="btn btn-sm" id="fc-reset">Học lại từ đầu</button></div>'; document.getElementById('fc-reset').onclick = function () { var m = lsGet(K, {}); FC.forEach(function (c, i) { if (!FCS.nhom || c[0] === FCS.nhom) delete m[i]; }); lsSet(K, m); build(); }; return; }
      var c = FC[FCS.list[FCS.i]], idx = FCS.list[FCS.i];
      box.innerHTML = '<div class="fc-prog"><i style="width:' + Math.round(done / FC.length * 100) + '%"></i><span>Đã nhớ ' + done + '/' + FC.length + '</span></div>' +
        '<button type="button" class="fc' + (dir ? ' in-' + dir : '') + (mem[idx] ? ' known' : '') + '" id="fc" aria-label="Lật thẻ"><span class="fc-in"><span class="fc-f"><em>' + h(c[0]) + '</em><b>' + h(c[1]) + '</b><small>Bấm để xem đáp án ↻</small></span>' +
          '<span class="fc-b"><em>' + h(c[1]) + '</em><b>' + h(c[2]) + '</b>' + (mem[idx] ? '<small>✓ Đã nhớ</small>' : '<small>Bạn nhớ đúng chưa?</small>') + '</span></span></button>' +
        '<div class="fc-nav"><button type="button" class="btn btn-sm" id="fc-prev" aria-label="Thẻ trước">←</button><span>' + (FCS.i + 1) + ' / ' + n + '</span>' +
          '<button type="button" class="btn btn-sm fc-no" id="fc-no">Chưa nhớ</button><button type="button" class="btn btn-sm btn-primary" id="fc-yes">Đã nhớ ✓</button><button type="button" class="btn btn-sm" id="fc-next" aria-label="Thẻ sau">→</button></div>';
      document.getElementById('fc').onclick = function () { this.classList.toggle('flip'); };
      document.getElementById('fc-prev').onclick = function () { FCS.i = (FCS.i - 1 + n) % n; paint('l'); };
      document.getElementById('fc-next').onclick = function () { FCS.i = (FCS.i + 1) % n; paint('r'); };
      document.getElementById('fc-yes').onclick = function () {
        var m = lsGet(K, {}); m[idx] = 1; lsSet(K, m);
        if (FCS.chi) { FCS.list.splice(FCS.i, 1); if (FCS.i >= FCS.list.length) FCS.i = 0; } else FCS.i = (FCS.i + 1) % n;
        var dn = FC.filter(function (x, i) { return m[i]; }).length;
        if (dn === FC.length && typeof fxCelebrate === 'function') fxCelebrate('Thuộc hết công thức!', FC.length + ' thẻ – quá đỉnh 🎓', 1.2);
        paint('r');
      };
      document.getElementById('fc-no').onclick = function () { var m = lsGet(K, {}); delete m[idx]; lsSet(K, m); FCS.i = (FCS.i + 1) % n; paint('r'); };
    }
    document.getElementById('fc-g').onchange = function () { FCS.nhom = this.value; build(); };
    document.getElementById('fc-only').onchange = function () { FCS.chi = this.checked; build(); };
    document.getElementById('fc-mix').onclick = function () { olShuffle(FCS.list); FCS.i = 0; paint('r'); };
    document.getElementById('fc-g').value = FCS.nhom; document.getElementById('fc-only').checked = FCS.chi;
    build();
  }

  // ---------------- Vẽ đồ thị y = ax² và y = mx + n ----------------
  var GR = { a: 1, m: 1, n: 2, line: true };
  function grHtml() {
    function sl(id, lab, min, max, st, v) { return '<label class="gr-sl"><span>' + lab + ' = <b id="gr-' + id + 'v">' + String(v).replace('.', ',') + '</b></span><input type="range" id="gr-' + id + '" min="' + min + '" max="' + max + '" step="' + st + '" value="' + v + '"></label>'; }
    return '<section class="card fun-card gr-card"><div class="fun-h"><span class="fun-ic" aria-hidden="true">📈</span><div><h2>Vẽ đồ thị</h2><p class="muted small">Parabol (P): y = ax² và đường thẳng (d): y = mx + n</p></div></div>' +
      '<div class="gr-wrap"><canvas id="gr-cv" aria-label="Đồ thị parabol và đường thẳng" role="img"></canvas><div class="gr-side">' +
        sl('a', 'a', -3, 3, 0.25, GR.a) + sl('m', 'm', -6, 6, 0.5, GR.m) + sl('n', 'n', -6, 6, 0.5, GR.n) +
        '<label class="gr-chk"><input type="checkbox" id="gr-line"' + (GR.line ? ' checked' : '') + '> Hiện đường thẳng (d)</label>' +
        '<div class="gr-info" id="gr-info" aria-live="polite"></div></div></div></section>';
  }
  function grBind() {
    ['a', 'm', 'n'].forEach(function (k) {
      document.getElementById('gr-' + k).oninput = function (e) {
        var v = +e.target.value; if (k === 'a' && v === 0) v = 0.25;
        GR[k] = v; document.getElementById('gr-' + k + 'v').textContent = String(v).replace('.', ','); grDraw();
      };
    });
    document.getElementById('gr-line').onchange = function (e) { GR.line = e.target.checked; grDraw(); };
    grDraw();
    if (!grBind.rs) { grBind.rs = 1; addEventListener('resize', function () { if (document.getElementById('gr-cv')) grDraw(); }); }
  }
  function f2(x) { var r = Math.round(x * 100) / 100; return (Object.is(r, -0) ? 0 : r).toString().replace('.', ','); }
  function grDraw() {
    var cv = document.getElementById('gr-cv'); if (!cv) return;
    var W = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    var c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    var U = Math.min(W / 13, H / 13), ox = W / 2, oy = H / 2;
    function X(x) { return ox + x * U; } function Y(y) { return oy - y * U; }
    c.strokeStyle = 'rgba(43,76,153,0.08)'; c.lineWidth = 1;
    for (var i = -Math.ceil(ox / U); i <= Math.ceil(ox / U); i++) { c.beginPath(); c.moveTo(X(i), 0); c.lineTo(X(i), H); c.stroke(); }
    for (var j = -Math.ceil(oy / U); j <= Math.ceil(oy / U); j++) { c.beginPath(); c.moveTo(0, Y(j)); c.lineTo(W, Y(j)); c.stroke(); }
    c.strokeStyle = '#0B1526'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(0, oy); c.lineTo(W, oy); c.moveTo(ox, 0); c.lineTo(ox, H); c.stroke();
    c.fillStyle = '#0B1526'; c.font = '12px Inter, system-ui, sans-serif';
    c.fillText('x', W - 14, oy - 8); c.fillText('y', ox + 8, 14); c.fillText('O', ox - 14, oy + 14);
    c.fillStyle = '#8D96A8'; c.font = '10px ui-monospace, monospace';
    for (i = -6; i <= 6; i++) if (i && X(i) > 10 && X(i) < W - 10) { c.fillText(i, X(i) - 3, oy + 13); c.fillText(i, ox + 4, Y(i) + 3); }
    // parabol
    c.strokeStyle = '#C9A45E'; c.lineWidth = 3; c.beginPath();
    var first = true;
    for (var px = 0; px <= W; px += 2) { var x = (px - ox) / U, y = GR.a * x * x, py = Y(y); if (py < -50 || py > H + 50) { first = true; continue; } if (first) { c.moveTo(px, py); first = false; } else c.lineTo(px, py); }
    c.stroke();
    var info = '<div class="gr-eq"><span class="gr-p">(P): y = ' + (GR.a === 1 ? '' : GR.a === -1 ? '−' : f2(GR.a)) + 'x²</span>' +
      '<span class="muted small">' + (GR.a > 0 ? 'a > 0: bề lõm hướng lên, O là điểm thấp nhất' : 'a < 0: bề lõm hướng xuống, O là điểm cao nhất') + '</span></div>';
    if (GR.line) {
      c.strokeStyle = '#2B56B0'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, Y(GR.m * (-ox / U) + GR.n)); c.lineTo(W, Y(GR.m * ((W - ox) / U) + GR.n)); c.stroke();
      var D = GR.m * GR.m + 4 * GR.a * GR.n, pts = [];
      if (D > 1e-9) { var s = Math.sqrt(D); pts = [(GR.m - s) / (2 * GR.a), (GR.m + s) / (2 * GR.a)]; }
      else if (Math.abs(D) <= 1e-9) pts = [GR.m / (2 * GR.a)];
      pts.forEach(function (x0) {
        var y0 = GR.a * x0 * x0;
        c.fillStyle = '#C4564B'; c.beginPath(); c.arc(X(x0), Y(y0), 6, 0, 6.29); c.fill();
        c.strokeStyle = '#FFFFFF'; c.lineWidth = 2; c.stroke();
      });
      var ms = (GR.m === 1 ? '' : GR.m === -1 ? '−' : f2(GR.m)) + 'x', ns = GR.n ? (GR.n > 0 ? ' + ' + f2(GR.n) : ' − ' + f2(-GR.n)) : '';
      info += '<div class="gr-eq"><span class="gr-d">(d): y = ' + (GR.m ? ms + ns : f2(GR.n)) + '</span></div>' +
        '<div class="gr-calc">Phương trình hoành độ giao điểm:<br><b>' + (GR.a === 1 ? '' : GR.a === -1 ? '−' : f2(GR.a).replace('-', '−')) + 'x² ' + (GR.m ? (GR.m > 0 ? '− ' + f2(GR.m) : '+ ' + f2(-GR.m)) + 'x ' : '') + (GR.n ? (GR.n > 0 ? '− ' + f2(GR.n) : '+ ' + f2(-GR.n)) : '') + ' = 0</b><br>' +
        'Δ = m² + 4an = <b>' + f2(D) + '</b> → ' + (D > 1e-9 ? '<span class="ok">cắt nhau tại 2 điểm</span>' : Math.abs(D) <= 1e-9 ? '<span class="mid">tiếp xúc (1 điểm)</span>' : '<span class="bad">không giao nhau</span>') +
        (pts.length ? '<ul>' + pts.map(function (x0) { return '<li>(' + f2(x0) + '; ' + f2(GR.a * x0 * x0) + ')</li>'; }).join('') + '</ul>' : '') + '</div>';
    }
    document.getElementById('gr-info').innerHTML = info;
  }

  // ---------------- Gắn vào trang Góc vui ----------------
  async function fun2Mount(me) {
    var slot = document.getElementById('fv-pet-slot'); if (!slot) return;
    var d = me ? await petData(me) : null;
    if (!document.getElementById('fv-pet-slot')) return;
    slot.outerHTML = '<h2 class="ol-h fv-h" id="fv-pet">🐣 Bạn đồng hành</h2>' +
      (me ? '<div class="fun-grid fv-pet">' + petHtml(me, d) + chestHtml(me, d) + '</div>'
        : '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">🥚</div><p class="muted">Đăng nhập để ấp trứng thú cưng và mở rương báu mỗi ngày.</p><a class="btn btn-primary" href="#/dang-nhap">Đăng nhập</a></div>');
    var grid = V.querySelector('.fun-grid:not(.fv-pet)');
    grid.insertAdjacentHTML('afterend', '<div class="fv-bot">' + duelHtml(me) + '</div>' +
      '<h2 class="ol-h fv-h" id="fv-hoc">🧠 Học vui</h2><div class="fun-grid fv-hoc">' + fcHtml() + grHtml() + '</div>');
    if (me) { petBind(me, d); chestBind(me, d); }
    duelBind(me); fcBind(me); grBind();
    $$('[data-jump]').forEach(function (a) {
      a.onclick = function (e) { e.preventDefault(); var t = document.getElementById(a.getAttribute('data-jump')); if (t) scrollTo({ top: t.getBoundingClientRect().top + scrollY - 100, behavior: 'smooth' }); };
    });
  }
  async function fun2Refresh(me, what) {
    var d = await petData(me), w = document.createElement('div');
    if (what === 'ch') { var old = V.querySelector('.ch-card'); if (!old) return; w.innerHTML = chestHtml(me, d); old.replaceWith(w.firstChild); chestBind(me, d); }
  }

  // ======================================================================
  // TẠO BÀI TỪ ẢNH BẰNG AI: chụp ảnh · chọn ảnh / PDF · kéo thả · dán ảnh
  // AI trả về danh sách câu → chuyển sang đúng mẫu văn bản của trang "Nhập đề" → dùng lại
  // phần xem trước, báo lỗi, ô "đã kiểm tra" và nút lưu sẵn có.
  // ======================================================================
  // @25 Giáo viên tạo đề từ ảnh hoặc PDF
  // aiMount gắn bảng nhận diện vào viewBulk. aiAdd nhận tệp, aiPdfPages tách các trang PDF,
  // aiRun gọi nhận diện theo nhóm rồi đưa câu hỏi về ô #b-text cho giáo viên kiểm tra.
  if (!DB.aiRecognize) DB.aiRecognize = async function () {
    throw new Error('Nhận diện bằng AI cần chạy với máy chủ Supabase (bản chạy thử trong trình duyệt chưa có AI). Bạn vẫn có thể nhập đề bằng file Word hoặc dán văn bản bên dưới.');
  };
  var AI_MAX = 40, AI_PX = 1600, AI_PDF_MB = 40, AI_PDF_RAW_MB = 10, AI_LO = 2, AI_SONG = 3;   // AI_LO: số trang mỗi lần gửi · AI_SONG: số lượt quét cùng lúc
  var AI = { files: [], busy: false, seq: 0, stream: null, stop: false, thieuDA: [] };
  var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/';
  function aiSleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function aiNote(t) { var el = document.getElementById('ai-st'); if (el) { el.textContent = t || ''; el.hidden = !t; } }
  // pdf.js chỉ tải khi giáo viên thả PDF vào
  function aiPdfLib() {
    if (aiPdfLib.p) return aiPdfLib.p;
    aiPdfLib.p = import(PDFJS + 'pdf.min.mjs').then(function (lib) {
      var blob = new Blob(['import "' + PDFJS + 'pdf.worker.min.mjs";'], { type: 'text/javascript' });
      lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      return lib;
    }).catch(function (e) { aiPdfLib.p = null; throw e; });
    return aiPdfLib.p;
  }
  async function aiPdfPages(file, room) {
    var lib = await aiPdfLib();
    var doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    var n = Math.min(doc.numPages, room), out = [];
    for (var i = 1; i <= n; i++) {
      aiNote('Đang tách “' + file.name + '”: trang ' + i + '/' + n + '…');
      var pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), sc = Math.min(3, AI_PX / Math.max(v0.width, v0.height));
      var vp = pg.getViewport({ scale: sc }), c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      var x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: x, viewport: vp, canvas: c }).promise;
      out.push({ img: c, name: file.name.replace(/\.pdf$/i, '') + ' · trang ' + i });
    }
    try { doc.destroy(); } catch (e) { /* bỏ qua */ }
    return { pages: out, total: doc.numPages };
  }
  function aiToWord(file) {
    var wf = document.getElementById('word-file');
    if (!wf || wf.disabled) { toast('File Word: dùng ô “Chọn hoặc kéo thả file Word” bên dưới.', 'err'); return; }
    var dt = new DataTransfer(); dt.items.add(file); wf.files = dt.files;
    wf.dispatchEvent(new Event('change', { bubbles: true }));
    toast('📄 “' + file.name + '” là file Word – đang đọc bằng bộ nhập Word (không cần AI).', 'ok');
    var wd = document.getElementById('word-drop'); if (wd) wd.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // File Word → đọc chữ, công thức (LaTeX) và hình ngay trên trình duyệt, rồi chia đoạn gửi AI sắp thành câu hỏi
  var AI_W_CHARS = 5000, AI_W_IMGS = 5;
  async function aiWordAdd(file) {
    if (typeof DocxImport === 'undefined') { aiToWord(file); return 0; }
    var nm = file.name || 'de.docx', r;
    aiNote('📄 Đang đọc “' + nm + '”…');
    try { r = await DocxImport.read(file); } catch (e) { toast('Không đọc được “' + nm + '”: ' + (e.message || 'lỗi file Word'), 'err'); return 0; }
    var urls = [];
    var text = String(r.text || '').replace(/!\[(\d*)\]\((data:image\/[^)\s]+)\)/g, function (_, w, url) { urls.push(url); return '[[HINH' + (urls.length - 1) + ']]'; });
    if (!text.replace(/\[\[HINH\d+\]\]/g, '').trim()) { toast('“' + nm + '” không có chữ nào để quét.', 'err'); return 0; }
    // chia đoạn: ưu tiên cắt ở đầu một câu/bài mới
    var lines = text.split('\n'), chunks = [], cur = [], len = 0, ni = 0;
    function nImg(l) { return (l.match(/\[\[HINH\d+\]\]/g) || []).length; }
    lines.forEach(function (l) {
      var head = /^\s*(câu|bài)\s*\d+\s*[.:)]/i.test(l), k = nImg(l);
      if (cur.length && ((head && (len > AI_W_CHARS * 0.7 || ni + k > AI_W_IMGS)) || len + l.length > AI_W_CHARS * 1.6 || ni + k > AI_W_IMGS)) { chunks.push(cur.join('\n')); cur = []; len = 0; ni = 0; }
      cur.push(l); len += l.length + 1; ni += k;
    });
    if (cur.length) chunks.push(cur.join('\n'));
    // Bảng đáp án / hướng dẫn giải ở cuối file → gửi kèm mọi phần để AI tra đáp án
    var key = '', kpos = -1;
    lines.forEach(function (l, j) { if (kpos < 0 && j > lines.length * 0.4 && /^\s*(bảng\s+)?(đáp án|hướng dẫn (giải|chấm))\b/i.test(l) && l.length < 80) kpos = j; });
    if (kpos >= 0) key = lines.slice(kpos).join('\n').replace(/\[\[HINH\d+\]\]/g, '').slice(0, 6000);
    if (key && chunks.length > 1) chunks = chunks.map(function (c) { return c.indexOf(key.slice(0, 200)) >= 0 ? c : c + '\n\n--- PHẦN ĐÁP ÁN Ở CUỐI FILE (chỉ để tra đáp án cho các câu ở trên, KHÔNG chép thành câu hỏi) ---\n' + key; });
    var added = 0;
    for (var c = 0; c < chunks.length; c++) {
      if (AI.files.length >= AI_MAX) { toast('“' + nm + '” dài – lần này quét ' + c + '/' + chunks.length + ' phần, phần còn lại quét ở lượt sau.', 'err'); break; }
      var imgs = [], seen = {};
      var t = chunks[c].replace(/\[\[HINH(\d+)\]\]/g, function (_, g) {
        if (!(g in seen)) { seen[g] = imgs.length + 1; imgs.push(urls[+g]); }
        return '[Ảnh số ' + seen[g] + ']';
      });
      var fim = [];
      for (var j = 0; j < imgs.length; j++) {
        var f0 = { id: ++AI.seq, name: 'hinh-' + (j + 1), rot: 0, kind: 'image' };
        try { f0.img = await aiImg(imgs[j]); aiRender(f0); fim.push(f0); } catch (e) { fim.push(null); }
      }
      // ảnh không đọc được (WMF/EMF…) → để AI biết là thiếu
      fim.forEach(function (f1, j) { if (!f1) t = t.split('[Ảnh số ' + (j + 1) + ']').join('[CHƯA CHUYỂN: hình vẽ]'); });
      fim = fim.filter(Boolean);
      AI.files.push({ id: ++AI.seq, name: nm + (chunks.length > 1 ? ' · phần ' + (c + 1) + '/' + chunks.length : ''), kind: 'wtext', text: t, imgs: fim, size: t.length });
      added++;
    }
    (r.warnings || []).filter(function (w) { return /CHƯA|chưa chuyển|ký hiệu/i.test(w); }).slice(0, 2).forEach(function (w) { toast(w, 'err'); });
    aiNote('');
    if (added) toast('📄 Đã đọc “' + nm + '” (' + added + ' phần' + (urls.length ? ', ' + urls.length + ' hình' : '') + ') – bấm Quét để AI sắp thành câu hỏi.', 'ok');
    return added;
  }
  function aiFilesOf(lot) { return lot[0] && lot[0].kind === 'wtext' ? [null].concat(lot[0].imgs) : lot; }
  function aiPayload(lot) {
    if (lot[0] && lot[0].kind === 'wtext') return [{ type: 'text', data: lot[0].text }].concat(lot[0].imgs.map(function (f) { return { type: 'image', media_type: f.media_type, data: f.b64 }; }));
    return lot.map(function (f) { return f.kind === 'pdf' ? { type: 'pdf', data: f.b64 } : { type: 'image', media_type: f.media_type, data: f.b64 }; });
  }

  function aiReadUrl(file) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; r.readAsDataURL(file); }); }
  function aiImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('img')); }; i.src = src; }); }
  function aiRender(f) {
    var im = f.img, rot = f.rot % 360, sw = im.naturalWidth || im.width, shh = im.naturalHeight || im.height, k = Math.min(1, AI_PX / Math.max(sw, shh));
    var w = Math.round(sw * k), hh = Math.round(shh * k), side = rot % 180 !== 0;
    var c = document.createElement('canvas'); c.width = side ? hh : w; c.height = side ? w : hh;
    var x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); x.drawImage(im, -w / 2, -hh / 2, w, hh);
    if (f.lamRo !== false && !f.fromPdf && !/^hinh-/.test(f.name || '')) aiLamRo(c);
    f.canvas = c; f.url = c.toDataURL('image/jpeg', 0.84); f.media_type = 'image/jpeg'; f.b64 = f.url.split(',')[1];
  }
  // Làm rõ ảnh chụp: kéo giãn độ sáng – tối (giấy xám thành trắng, chữ mờ thành đậm) → AI đọc đúng hơn
  function aiLamRo(c) {
    try {
      var x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), a = d.data, n = a.length / 4, hist = new Uint32Array(256), i;
      var step = Math.max(1, Math.floor(n / 200000));
      for (i = 0; i < n; i += step) hist[(a[i * 4] * 77 + a[i * 4 + 1] * 150 + a[i * 4 + 2] * 29) >> 8]++;
      var tot = 0; for (i = 0; i < 256; i++) tot += hist[i];
      var lo = 0, hi = 255, acc = 0;
      for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > tot * 0.01) { lo = i; break; } }
      acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > tot * 0.04) { hi = i; break; } }
      if (hi - lo < 40 || (lo < 12 && hi > 243)) return;          // ảnh đã đủ rõ
      var lut = new Uint8ClampedArray(256), k = 255 / (hi - lo);
      for (i = 0; i < 256; i++) lut[i] = (i - lo) * k;
      for (i = 0; i < a.length; i += 4) { a[i] = lut[a[i]]; a[i + 1] = lut[a[i + 1]]; a[i + 2] = lut[a[i + 2]]; }
      x.putImageData(d, 0, 0);
    } catch (e) { /* ảnh lạ → giữ nguyên */ }
  }
  async function aiAdd(list) {
    var added = 0, full = false;
    for (var i = 0; i < list.length; i++) {
      var file = list[i], nm = file.name || '';
      if (/\.docx$/i.test(nm) || /wordprocessingml/.test(file.type || '')) { added += await aiWordAdd(file); continue; }
      if (AI.files.length >= AI_MAX) { full = true; break; }
      var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(nm);
      if (!isPdf && !/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(nm)) { toast('Bỏ qua “' + (nm || 'tệp') + '”: chỉ nhận ảnh, PDF hoặc file Word.', 'err'); continue; }
      try {
        if (isPdf) {
          if (file.size > AI_PDF_MB * 1048576) { toast('PDF “' + nm + '” lớn hơn ' + AI_PDF_MB + ' MB – hãy tách bớt.', 'err'); continue; }
          var room = AI_MAX - AI.files.length, kq = null;
          try { kq = await aiPdfPages(file, room); } catch (e) { kq = null; }
          if (kq) {
            kq.pages.forEach(function (pg) { var f = { id: ++AI.seq, name: pg.name, rot: 0, img: pg.img, kind: 'image', fromPdf: true }; aiRender(f); AI.files.push(f); added++; });
            if (kq.total > kq.pages.length) { full = true; toast('“' + nm + '” có ' + kq.total + ' trang – lần này quét ' + kq.pages.length + ' trang đầu, phần còn lại quét ở lượt sau.', 'err'); }
          } else {
            if (file.size > AI_PDF_RAW_MB * 1048576) { toast('Không tách được trang của “' + nm + '” và file lớn hơn ' + AI_PDF_RAW_MB + ' MB – hãy tách PDF hoặc chụp ảnh từng trang.', 'err'); continue; }
            var url0 = await aiReadUrl(file);
            AI.files.push({ id: ++AI.seq, name: nm, rot: 0, kind: 'pdf', b64: String(url0).split(',')[1], size: file.size }); added++;
          }
        } else {
          var url = await aiReadUrl(file), f = { id: ++AI.seq, name: nm || ('anh-' + AI.seq + '.jpg'), rot: 0 };
          try { f.img = await aiImg(url); } catch (e) { toast('Không đọc được ảnh “' + f.name + '” (ảnh HEIC?) – hãy chụp lại hoặc đổi sang JPG/PNG.', 'err'); continue; }
          f.kind = 'image'; aiRender(f); AI.files.push(f); added++;
        }
      } catch (e) { toast('Không đọc được “' + (nm || 'tệp') + '”.', 'err'); }
      if (added && added % 4 === 0) aiPaint();
    }
    aiNote('');
    if (full) toast('Mỗi lượt quét tối đa ' + AI_MAX + ' ảnh/trang – phần còn lại hãy thêm sau khi quét xong.', 'err');
    if (added) aiPaint();
    return added;
  }
  function aiPaint() {
    var box = document.getElementById('ai-thumbs'); if (!box) return;
    box.innerHTML = AI.files.map(function (f, i) {
      return '<figure class="ai-th' + (f.kind === 'pdf' || f.kind === 'wtext' ? ' pdf' : '') + '" style="--i:' + i + '">' +
        (f.kind === 'wtext' ? '<div class="ai-pdf"><span aria-hidden="true">📘</span><b>Word</b><small>' + f.text.length + ' ký tự' + (f.imgs.length ? ' · ' + f.imgs.length + ' hình' : '') + '</small></div>'
          : f.kind === 'pdf' ? '<div class="ai-pdf"><span aria-hidden="true">📕</span><b>PDF</b><small>' + (Math.round(f.size / 102.4) / 10) + ' KB</small></div>' : '<img src="' + f.url + '" alt="Ảnh ' + (i + 1) + '">') +
        '<figcaption><span class="ai-no">' + (f.kind === 'wtext' ? 'Word' : f.kind === 'pdf' ? 'PDF' : f.fromPdf ? 'Trang' : 'Ảnh') + ' ' + (i + 1) + '</span><span class="ai-nm">' + h(f.name) + '</span></figcaption>' +
        '<div class="ai-tb">' + (f.kind === 'image' ? '<button type="button" data-ai-rot="' + f.id + '" title="Xoay ảnh 90°" aria-label="Xoay ảnh ' + (i + 1) + '">↻</button>' : '') +
        '<button type="button" data-ai-del="' + f.id + '" title="Bỏ ảnh này" aria-label="Bỏ tệp ' + (i + 1) + '">×</button></div><i class="ai-scan" aria-hidden="true"></i></figure>';
    }).join('');
    box.querySelectorAll('[data-ai-rot]').forEach(function (b) { b.onclick = function () { var f = AI.files.find(function (x) { return x.id === +b.getAttribute('data-ai-rot'); }); if (!f || AI.busy) return; f.rot += 90; aiRender(f); aiPaint(); }; });
    box.querySelectorAll('[data-ai-del]').forEach(function (b) { b.onclick = function () { if (AI.busy) return; AI.files = AI.files.filter(function (x) { return x.id !== +b.getAttribute('data-ai-del'); }); aiPaint(); }; });
    var go = document.getElementById('ai-go'), n = AI.files.length;
    if (go && !AI.busy) { go.disabled = !n; var lo = aiLots(AI.files).length; go.innerHTML = n ? '✨ Quét ' + n + (n > 1 ? ' ảnh/trang' : ' tệp') + ' bằng AI' + (lo > 1 ? ' <small>(' + lo + ' lượt, chạy ' + Math.min(AI_SONG, lo) + ' lượt cùng lúc · ~' + Math.max(1, Math.round(Math.ceil(lo / AI_SONG) * 0.4)) + ' phút)</small>' : '') : '✨ Nhận diện bằng AI'; }
    var dz = document.getElementById('ai-drop'); if (dz) dz.classList.toggle('has', !!n);
  }

  // ---- ảnh → câu hỏi theo mẫu văn bản của trang Nhập đề ----
  var AI_HEAD = /^(\s*)(câu|bài)(\s*\d+\s*[.:)])/gim, AI_META = /^(\s*)(dạng|độ khó|đáp số|đáp án|gợi ý|lời giải|tiêu đề)(\s*:)/gim, AI_OPT = /^(\s*)\*?\s*([A-Da-d])\s*[.)]\s+/gm;
  function aiClean(s, stmt) {
    var t = String(s == null ? '' : s).replace(/\r/g, '').replace(AI_HEAD, '$1Ý$3').replace(AI_META, '$1⇒ $2$3');
    if (stmt) t = t.replace(AI_OPT, '$1($2) ');
    return t.trim();
  }
  function aiLine(s) { return aiClean(s, true).replace(/\s*\n+\s*/g, ' '); }
  function aiCrop(f, b) {
    if (!f || f.kind !== 'image' || !f.canvas || !b) return '';
    var W = f.canvas.width, H = f.canvas.height, pad = 0.015;
    var x = Math.max(0, (+b.x || 0) - pad), y = Math.max(0, (+b.y || 0) - pad), x2 = Math.min(1, (+b.x || 0) + (+b.w || 0) + pad), y2 = Math.min(1, (+b.y || 0) + (+b.h || 0) + pad);
    if (!(x2 - x > 0.03 && y2 - y > 0.03)) return '';
    var cw = Math.round((x2 - x) * W), ch = Math.round((y2 - y) * H), k = Math.min(1, 720 / cw);
    var c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
    c.getContext('2d').drawImage(f.canvas, x * W, y * H, cw, ch, 0, 0, c.width, c.height);
    return '![' + Math.min(420, c.width) + '](' + c.toDataURL('image/jpeg', 0.88) + ')';
  }
  // Tìm phương án đúng từ câu trả lời của AI: "B", "b", "B.", "Đáp án B", "Chọn B", hoặc chép lại nội dung phương án
  function aiLetter(dap, opts, loose) {
    var t = String(dap || '').trim();
    if (!t) return -1;
    var m = /^\(?([A-Da-d])\)?(?:[.):\s]|$)/.exec(t) ||
      /(?:đáp án|chọn|phương án|đáp số)\s*(?:đúng\s*)?(?:là\s*)?:?\s*\(?([A-Da-d])\)?(?![\p{L}\d])/iu.exec(t);
    if (m) return 'ABCD'.indexOf(m[1].toUpperCase());
    if (loose) return -1;
    var n = aiKey(t);
    for (var j = 0; j < (opts || []).length; j++) if (n && aiKey(opts[j]) === n) return j;
    return -1;
  }
  // aiToText chuyển câu nhận diện được sang định dạng văn bản mà BulkParser hiểu.
  function aiToText(cau, files, start) {
    start = start || 1;
    return cau.map(function (c, i) {
      var L = ['Câu ' + (start + i) + '. ' + aiClean(c.de, true)];
      (Array.isArray(c.hinh) ? c.hinh : []).forEach(function (b) { var m = aiCrop(files[b && b.anh], b); if (m) L.push(m); });
      var opts = Array.isArray(c.lua_chon) ? c.lua_chon : [], dap = String(c.dap_an == null ? '' : c.dap_an).trim();
      if (c.loai === 'trac_nghiem') {
        opts = opts.map(function (o) { return String(o == null ? '' : o); });
        var star = -1;
        opts = opts.map(function (o, j) { var t = o.replace(/^\s*\*\s*/, ''); if (t !== o && star < 0) star = j; return t.replace(/^\s*\(?[A-Da-d]\s*[.)]\s+/, ''); });
        var k = aiLetter(dap, opts);
        if (k < 0) k = star;
        if (k < 0) {   // tìm "chọn B" / "đáp án B" ở bất kỳ đâu trong lời giải (lấy lần cuối)
          var all = String(c.loi_giai || '') + ' ' + String(c.ghi_chu || ''), re = /(?:đáp án|chọn|phương án)\s*(?:đúng\s*)?(?:là\s*)?:?\s*\(?([A-D])\)?(?![\p{L}\d])/giu, mm, last = null;
          while ((mm = re.exec(all))) last = mm[1];
          if (last) k = 'ABCD'.indexOf(last.toUpperCase());
        }
        if (k < 0) AI.thieuDA.push(start + i);
        opts.forEach(function (o, j) { L.push((j === k ? '*' : '') + 'ABCD'.charAt(j) + '. ' + aiLine(o)); });
      } else if (c.loai === 'dung_sai') {
        opts.forEach(function (o, j) { L.push('abcd'.charAt(j) + ') ' + aiLine(o)); });
        if (dap) L.push('Đáp án: ' + dap.replace(/\s+/g, '').split('').join(' '));
      } else if (dap) L.push('Đáp số: ' + aiLine(dap));
      var kho = [1, 2, 3].indexOf(+c.do_kho) >= 0 ? +c.do_kho : 2;
      L.push('Tiêu đề: ' + aiLine(c.tieu_de).replace(/\|/g, '/').slice(0, 120) + ' | Dạng: ' + (aiLine(c.dang).replace(/\|/g, '/') || 'Chưa phân loại') + ' | Độ khó: ' + kho);
      if (c.goi_y && String(c.goi_y).trim()) L.push('Gợi ý: ' + aiClean(c.goi_y));
      if (c.loi_giai && String(c.loi_giai).trim()) L.push('Lời giải: ' + aiClean(c.loi_giai));
      return L.join('\n');
    }).join('\n\n');
  }

  // Khoá so sánh câu: bỏ dấu cách, ký hiệu LaTeX và dấu câu – giữ chữ và số
  function aiKey(de) {
    return String(de || '').toLowerCase().normalize('NFC')
      .replace(/\\(text|mathrm|widehat|overline|left|right|dfrac|frac|sqrt|cdot|circ|angle)/g, '')
      .replace(/[^0-9a-zà-ỹđ]/g, '');
  }
  function aiLots(files) {
    var lots = [], cur = [];
    files.forEach(function (f) {
      if (f.kind === 'pdf' || f.kind === 'wtext') { if (cur.length) { lots.push(cur); cur = []; } lots.push([f]); }
      else { cur.push(f); if (cur.length >= AI_LO) { lots.push(cur); cur = []; } }
    });
    if (cur.length) lots.push(cur);
    return lots;
  }
  var AI_HE_THONG = /máy chủ|khoá|khóa|Chỉ giáo viên|đăng nhập|kích hoạt|chưa cài|kiểm tra mạng|Supabase/i;
  async function aiCallLot(files, opt, dangs, note) {
    for (var lan = 0; ; lan++) {
      try {
        var out = await DB.aiRecognize({ files: aiPayload(files), options: opt, dangs: dangs });
        return { ok: true, out: out || {} };
      } catch (e) {
        var m = e.message || 'Lỗi không rõ.', het = /hết lượt|429|quota|exhausted/i.test(m), ban = /bận|quá tải|503|overload/i.test(m);
        if (AI_HE_THONG.test(m) && !het && !ban) return { ok: false, msg: m, heThong: true };
        if ((!het && !ban) || lan >= 3 || AI.stop) return { ok: false, msg: m };
        for (var sGiay = het ? 40 : 15; sGiay > 0; sGiay--) {
          if (AI.stop) return { ok: false, msg: 'Đã dừng.' };
          note('⏳ ' + (het ? 'Hết lượt miễn phí tạm thời' : 'Google đang bận') + ' – tự thử lại sau ' + sGiay + ' giây…');
          await aiSleep(1000);
        }
        note('🔁 Đang thử lại…');
      }
    }
  }
  function aiLotName(lot, start) {
    var a = start + 1, b = start + lot.length;
    return lot[0].kind === 'wtext' ? 'Word “' + lot[0].name + '”' : lot[0].kind === 'pdf' ? 'PDF “' + lot[0].name + '”' : (a === b ? 'Ảnh ' + a : 'Ảnh ' + a + '–' + b);
  }
  // aiRun theo dõi tiến độ từng nhóm, gộp kết quả, lọc câu lặp và giữ các trang lỗi để thử lại.
  async function aiRun() {
    if (AI.busy || !AI.files.length) return;
    var go = document.getElementById('ai-go'), res = document.getElementById('ai-res'), box = document.getElementById('ai-box');
    var snap = AI.files.slice(), lots = aiLots(snap);
    var opt = { tu_giai: document.getElementById('ai-tg').checked, cat_hinh: document.getElementById('ai-ch').checked, chi_tiet: document.getElementById('ai-ct').checked };
    AI.busy = true; AI.stop = false; box.classList.add('busy'); go.disabled = true;
    var t0 = Date.now();
    function tick() { if (!document.getElementById('ai-go')) return clearInterval(tick.t); var s = Math.round((Date.now() - t0) / 1000); go.innerHTML = '<span class="ai-spin" aria-hidden="true"></span> Đang quét… ' + Math.floor(s / 60) + ':' + pad(s % 60); }
    tick(); tick.t = setInterval(tick, 1000);
    var start = 0;
    res.innerHTML = '<div class="ai-run"><div class="ai-run-h"><b id="ai-pt">Lượt 1/' + lots.length + '</b>' + (lots.length > 1 ? '<button type="button" class="btn btn-sm" id="ai-stop">⏹ Dừng sau lượt này</button>' : '') + '</div>' +
      '<div class="ai-pbar"><i id="ai-pf"></i></div>' +
      '<ol class="ai-lots">' + lots.map(function (lot, i) { var li = '<li id="ai-lot-' + i + '" class="wait"><span class="ai-li-i" aria-hidden="true">⏳</span><b>' + h(aiLotName(lot, start)) + '</b><em>đang chờ</em></li>'; start += lot.length; return li; }).join('') + '</ol>' +
      '<p class="muted small">Quét ' + Math.min(AI_SONG, lots.length) + ' lượt cùng lúc, mỗi lượt ' + AI_LO + ' ảnh/trang. Đừng đóng trang nhé – có thể làm việc khác trong lúc chờ.</p></div>';
    var stopBtn = document.getElementById('ai-stop');
    if (stopBtn) stopBtn.onclick = function () { AI.stop = true; stopBtn.disabled = true; stopBtn.textContent = 'Sẽ dừng sau lượt này…'; };
    function setLot(i, cls, icon, text) { var li = document.getElementById('ai-lot-' + i); if (!li) return; li.className = cls; li.querySelector('.ai-li-i').textContent = icon; li.querySelector('em').textContent = text; }
    var dangs = []; try { dangs = (await DB.tags()).slice(0, 60); } catch (e) { dangs = []; }
    var parts = [], failed = [], allCau = [], bo = [], notes = [], cut = [], abort = '', n = 1, doneLots = 0, seenDe = {}, trung = 0;
    AI.thieuDA = [];
    // Quét SONG SONG nhiều lượt một lúc (nhanh gấp ~3 lần), rồi ghép kết quả theo đúng thứ tự trang
    var results = new Array(lots.length), next = 0, xong = 0, abortMsg = '';
    function lotWorker() {
      return (async function () {
        for (;;) {
          if (AI.stop || abortMsg || !document.getElementById('ai-box')) return;
          var i = next++;
          if (i >= lots.length) return;
          setLot(i, 'run', '🔍', 'đang quét…');
          var t1 = Date.now();
          var r = await aiCallLot(lots[i], opt, dangs, (function (k) { return function (t) { setLot(k, 'run', '🔍', t); }; })(i));
          r.giay = Math.max(1, Math.round((Date.now() - t1) / 1000));
          results[i] = r; xong++;
          if (r.ok) { var nc = Array.isArray(r.out.cau) ? r.out.cau.length : 0; setLot(i, 'ok', '✅', nc + ' câu · ' + r.giay + ' giây' + (r.out.cat_ngang ? ' · có thể thiếu câu cuối' : '')); }
          else { setLot(i, 'err', '⚠️', r.msg); if (r.heThong) abortMsg = r.msg; }
          var pt0 = document.getElementById('ai-pt'); if (pt0) pt0.textContent = 'Đã xong ' + xong + '/' + lots.length + ' lượt';
          var pf0 = document.getElementById('ai-pf'); if (pf0) pf0.style.width = (xong / lots.length * 100) + '%';
        }
      })();
    }
    var pt1 = document.getElementById('ai-pt'); if (pt1) pt1.textContent = 'Đang quét ' + Math.min(AI_SONG, lots.length) + ' lượt cùng lúc…';
    var pool = []; for (var w = 0; w < Math.min(AI_SONG, lots.length); w++) pool.push(lotWorker());
    await Promise.all(pool);
    if (abortMsg) abort = abortMsg;
    for (var i = 0; i < lots.length; i++) {
      var r = results[i];
      if (!r) { if (!AI.stop) { failed = failed.concat(lots[i]); if (abort) setLot(i, 'wait', '⏸', 'chưa quét'); } continue; }
      if (r.ok) {
        var cau = Array.isArray(r.out.cau) ? r.out.cau.filter(function (c) {
          if (!c || !c.de) return false;
          var key = aiKey(c.de);                       // AI đôi khi chép lặp một câu nhiều lần → chỉ giữ lần đầu
          if (key.length > 8 && seenDe[key]) { trung++; return false; }
          seenDe[key] = 1; return true;
        }) : [];
        if (cau.length) { parts.push(aiToText(cau, aiFilesOf(lots[i]), n)); cau.forEach(function (c) { allCau.push({ c: c, no: n++ }); }); }
        (r.out.bo_qua || []).forEach(function (x) { bo.push(x); });
        if (r.out.ghi_chu) notes.push(aiLotName(lots[i], 0).replace(/^Ảnh \d+(–\d+)?/, 'Lượt ' + (i + 1)) + ': ' + r.out.ghi_chu);
        if (r.out.cat_ngang) cut.push(i + 1);
        doneLots++;
      } else failed = failed.concat(lots[i]);
    }
    if (AI.stop) { for (var k = 0; k < lots.length; k++) { var li = document.getElementById('ai-lot-' + k); if (li && li.className === 'wait') { failed = failed.concat(lots[k]); setLot(k, 'wait', '⏸', 'chưa quét (đã dừng)'); } } }
    if (AI.thieuDA.length) notes.unshift('Câu ' + AI.thieuDA.join(', ') + ': AI chưa cho biết đáp án – hãy thêm dấu * trước phương án đúng trong ô bên dưới (hoặc bật “AI tự giải” rồi quét lại).');
    if (trung) notes.unshift('Đã bỏ ' + trung + ' câu bị AI chép lặp (giữ lại lần xuất hiện đầu tiên).');
    clearInterval(tick.t); AI.busy = false; AI.stop = false;
    if (!document.getElementById('ai-box')) return;
    box.classList.remove('busy');
    AI.files = failed; aiPaint();
    var run = res.querySelector('.ai-run'); if (run) { var sb = run.querySelector('#ai-stop'); if (sb) sb.remove(); }
    if (abort && !allCau.length) { res.insertAdjacentHTML('afterbegin', '<div class="err-box ai-err"><b>Chưa nhận diện được.</b> ' + h(abort) + '</div>'); return; }
    var summary = '';
    if (allCau.length) {
      var ta = document.getElementById('b-text'); if (!ta) return;
      var text = parts.join('\n\n'), had = ta.value.trim();
      ta.value = had ? ta.value.replace(/\s+$/, '') + '\n\nPHẦN ' + (((ta.value.match(/^\s*PHẦN\s+/gim) || []).length) + 2) + '. Câu nhận diện từ ảnh\n' + text : text;
      var set = document.getElementById('b-set');
      if (set && !set.value.trim()) { var d = new Date(); set.value = 'Đề từ ảnh ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); set.dataset.auto = '1'; }
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      var warn = [];
      allCau.forEach(function (x) {
        var c = x.c;
        if (c.dap_an_nguon === 'ai_giai') warn.push(['🤖', 'Câu ' + x.no + ': đáp án do AI tự giải – hãy kiểm tra kỹ.']);
        if (c.dap_an_nguon === 'khong_ro' || !String(c.dap_an || '').trim()) warn.push(['✍️', 'Câu ' + x.no + ': chưa có đáp án – cần điền trước khi lưu.']);
        if (c.ghi_chu) warn.push(['🔎', 'Câu ' + x.no + ': ' + c.ghi_chu]);
        // tự kiểm tra lại đáp án AI trả về có đúng mẫu không
        var da = String(c.dap_an || '').trim();
        if (da) {
          if (c.loai === 'trac_nghiem' && (!Array.isArray(c.lua_chon) || c.lua_chon.length !== 4)) warn.push(['🧩', 'Câu ' + x.no + ': trắc nghiệm nhưng có ' + (Array.isArray(c.lua_chon) ? c.lua_chon.length : 0) + ' phương án (cần đúng 4).']);
          else if (c.loai === 'dung_sai' && !/^[ĐDS]{4}$/i.test(da.replace(/[\s,;.-]/g, ''))) warn.push(['🧩', 'Câu ' + x.no + ': đáp án Đúng/Sai “' + da + '” chưa đủ 4 ý.']);
          else if (c.loai === 'dien_so' && typeof Checker !== 'undefined') {
            var ok = true; try { ok = Checker.check(da, da).verdict === 'AC'; } catch (e) { ok = false; }
            if (!ok) warn.push(['🧩', 'Câu ' + x.no + ': máy chấm chưa đọc được đáp số “' + da + '” – hãy sửa lại cho đúng mẫu (VD 3/4, 2sqrt(3), -1; 2).']);
          }
        }
      });
      var nAi = allCau.filter(function (x) { return x.c.dap_an_nguon === 'ai_giai'; }).length, nFig = allCau.reduce(function (t, x) { return t + (Array.isArray(x.c.hinh) ? x.c.hinh.length : 0); }, 0);
      summary = '<div class="ai-ok"><div class="ai-ok-h"><span aria-hidden="true">✅</span><div><b>Đã nhận diện ' + allCau.length + ' câu từ ' + (snap.length - failed.length) + '/' + snap.length + ' ảnh/trang' + (had ? ' – thêm vào cuối ô soạn' : '') + '</b>' +
          '<span>' + (nAi ? nAi + ' câu AI tự giải · ' : '') + (nFig ? nFig + ' hình vẽ đã cắt · ' : '') + 'Kéo xuống phần xem trước để kiểm tra từng câu.</span></div></div>' +
        (cut.length ? '<p class="warn-box">Lượt ' + cut.join(', ') + ' có nhiều nội dung nên có thể thiếu câu cuối – hãy so lại với ảnh gốc.</p>' : '') +
        (notes.length ? '<details class="ai-skip"><summary>💬 Ghi chú của AI (' + notes.length + ')</summary><ul>' + notes.map(function (t) { return '<li>' + h(t) + '</li>'; }).join('') + '</ul></details>' : '') +
        (warn.length ? '<details class="ai-skip" open><summary>Cần kiểm tra (' + warn.length + ')</summary><ul class="ai-warn">' + warn.map(function (w) { return '<li><span aria-hidden="true">' + w[0] + '</span>' + h(w[1]) + '</li>'; }).join('') + '</ul></details>' : '') +
        (bo.length ? '<details class="ai-skip"><summary>Không chuyển được ' + bo.length + ' phần (bài chứng minh, vẽ hình…)</summary><ul>' + bo.map(function (x) { return '<li><b>' + h(x.mo_ta) + '</b> – ' + h(x.ly_do) + '</li>'; }).join('') + '</ul></details>' : '') +
        '<p class="ai-note">AI có thể đọc nhầm số hoặc công thức. Hãy so từng câu với ảnh gốc trước khi tích “Tôi đã kiểm tra…” và lưu. Câu hỏi nằm vắt qua hai trang nên kiểm tra kỹ hơn.</p></div>';
      if (typeof fxConfetti === 'function') fxConfetti(0.35);
      setTimeout(function () { var s2 = document.getElementById('b-sum'); if (s2) scrollTo({ top: s2.getBoundingClientRect().top + scrollY - 120, behavior: 'smooth' }); }, 600);
    } else if (doneLots) {
      summary = '<div class="warn-box"><b>AI không tìm thấy câu hỏi chấm tự động được.</b> ' + h(notes.join(' · ')) + (bo.length ? '<ul>' + bo.map(function (x) { return '<li>' + h(x.mo_ta) + ' – ' + h(x.ly_do) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }
    if (failed.length) summary += '<div class="warn-box ai-left"><b>Còn ' + failed.length + ' ảnh/trang chưa quét xong</b>' + (abort ? ' – ' + h(abort) : '') + '. Các ảnh đó vẫn nằm trong khung ở trên – bấm <b>✨ Quét</b> lần nữa để quét tiếp phần còn lại.</div>';
    res.insertAdjacentHTML('afterbegin', summary);
  }

  // ---- camera ----
  function aiCamStop() { if (AI.stream) { AI.stream.getTracks().forEach(function (t) { t.stop(); }); AI.stream = null; } var m = document.getElementById('ai-cam-m'); if (m) m.remove(); }
  async function aiCamera() {
    var coarse = matchMedia('(pointer: coarse)').matches;
    if (coarse || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { document.getElementById('ai-cap').click(); return; }
    aiCamStop();
    var m = document.createElement('div'); m.id = 'ai-cam-m'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Chụp ảnh đề');
    m.innerHTML = '<div class="ai-cam"><div class="ai-cam-v"><video id="ai-v" autoplay playsinline muted></video><div class="ai-cam-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="ai-flash" id="ai-flash"></div></div>' +
      '<p class="ai-cam-tip">Đặt trang đề nằm gọn trong khung, đủ sáng, chụp thẳng từ trên xuống.</p>' +
      '<div class="ai-cam-bar"><button type="button" class="btn" id="ai-cam-x">Đóng</button><button type="button" class="ai-shot" id="ai-shot" aria-label="Chụp"></button><button type="button" class="btn btn-primary" id="ai-cam-ok">Xong <b id="ai-cam-n"></b></button></div></div>';
    document.body.appendChild(m);
    var n = 0;
    document.getElementById('ai-cam-x').onclick = aiCamStop;
    document.getElementById('ai-cam-ok').onclick = aiCamStop;
    m.addEventListener('click', function (e) { if (e.target === m) aiCamStop(); });
    try {
      AI.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (!document.getElementById('ai-v')) { aiCamStop(); return; }
      document.getElementById('ai-v').srcObject = AI.stream;
    } catch (e) {
      aiCamStop(); toast('Không mở được camera (chưa cho phép hoặc máy không có camera). Hãy dùng “Chọn ảnh / PDF”.', 'err'); return;
    }
    document.getElementById('ai-shot').onclick = function () {
      var v = document.getElementById('ai-v'); if (!v || !v.videoWidth) return;
      var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
      var fl = document.getElementById('ai-flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
      c.toBlob(function (b) { if (!b) return; n++; aiAdd([new File([b], 'chup-' + n + '.jpg', { type: 'image/jpeg' })]); var t = document.getElementById('ai-cam-n'); if (t) t.textContent = '(' + n + ')'; }, 'image/jpeg', 0.9);
    };
  }

  // ---- gắn vào trang Nhập đề ----
  function aiPanel() {
    return '<section class="ai-box" id="ai-box">' +
      '<div class="ai-head"><span class="ai-spark" aria-hidden="true">✨</span><div><b>Tạo bài từ ảnh bằng AI</b><span>Chụp ảnh đề, chọn ảnh / PDF hoặc kéo thả vào đây. AI đọc đề, công thức, đáp án và điền sẵn vào ô soạn bên dưới để bạn kiểm tra rồi lưu.</span></div></div>' +
      '<div class="ai-drop" id="ai-drop" tabindex="0" aria-label="Kéo thả ảnh hoặc PDF vào đây">' +
        '<div class="ai-drop-in"><div class="ai-ic" aria-hidden="true"><span>📄</span><span>📷</span><span>🖼</span></div><b>Kéo thả ảnh, cả file PDF hoặc Word vào đây</b><span class="ai-hint">hoặc dán ảnh bằng Ctrl + V · chụp/chọn nhiều ảnh cùng lúc · PDF nhiều trang tự tách từng trang · tối đa ' + AI_MAX + ' ảnh/trang mỗi lượt</span>' +
        '<div class="ai-btns"><button type="button" class="btn ai-cam-b" id="ai-cam">📷 Chụp ảnh</button><button type="button" class="btn" id="ai-pick">🖼 Chọn ảnh / PDF</button></div></div>' +
        '<input type="file" id="ai-file" accept="image/*,application/pdf,.pdf,.docx" multiple hidden><input type="file" id="ai-cap" accept="image/*" capture="environment" hidden>' +
      '</div>' +
      '<div class="ai-thumbs" id="ai-thumbs"></div>' +
      '<div class="ai-opts"><label class="check"><input type="checkbox" id="ai-tg" checked> AI tự giải nếu đề chưa có đáp án</label><label class="check"><input type="checkbox" id="ai-ch" checked> Tự cắt hình vẽ từ ảnh</label><label class="check"><input type="checkbox" id="ai-ct" checked> Lời giải chi tiết từng bước</label></div><div class="ai-st" id="ai-st" role="status" aria-live="polite" hidden></div>' +
      '<button type="button" class="btn btn-primary ai-go" id="ai-go" disabled>✨ Nhận diện bằng AI</button>' +
      '<div id="ai-res" aria-live="polite"></div>' +
    '</section>';
  }
  function aiMount() {
    var form = V.querySelector('.ed-form'), ta = document.getElementById('b-text');
    if (!form || !ta || document.getElementById('ai-box')) return;
    var wd = form.querySelector('.word-drop');
    if (wd) wd.insertAdjacentHTML('beforebegin', aiPanel() + '<div class="ai-or"><span>hoặc nhập từ file Word / dán văn bản</span></div>');
    else form.insertAdjacentHTML('afterbegin', aiPanel());
    if (location.hash === '#/soan/anh') {
      var h1 = V.querySelector('.page-head h1'); if (h1) h1.textContent = 'Tạo bài từ ảnh (AI)';
      var cr = V.querySelector('.crumbs'); if (cr && !CONTEST_DRAFT) cr.innerHTML = '<a href="#/giao-vien">Giáo viên</a> / Tạo bài từ ảnh';
      var ld = V.querySelector('.page-head + .lead'); if (ld) ld.textContent = 'Chụp ảnh hoặc tải ảnh/PDF đề toán lên – AI chép đề, công thức, đáp án, cắt hình vẽ và phân loại dạng bài. Bạn kiểm tra, sửa nếu cần rồi lưu vào ngân hàng hoặc tạo cuộc thi.';
    }
    AI.files = []; AI.busy = false;
    var drop = document.getElementById('ai-drop'), inp = document.getElementById('ai-file'), cap = document.getElementById('ai-cap');
    document.getElementById('ai-pick').onclick = function (e) { e.stopPropagation(); inp.click(); };
    document.getElementById('ai-cam').onclick = function (e) { e.stopPropagation(); aiCamera(); };
    inp.onchange = function () { aiAdd(Array.from(inp.files)); inp.value = ''; };
    cap.onchange = function () { aiAdd(Array.from(cap.files)); cap.value = ''; };
    drop.onclick = function (e) { if (e.target === drop || e.target.closest('.ai-drop-in') && !e.target.closest('button')) inp.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) {
      var fs = Array.from(e.dataTransfer.files || []);
      aiAdd(fs);
    });
    document.getElementById('ai-go').onclick = aiRun;
    aiPaint();
  }
  document.addEventListener('paste', function (e) {
    if (!document.getElementById('ai-box') || AI.busy) return;
    var fs = Array.from((e.clipboardData && e.clipboardData.files) || []).filter(function (f) { return /^image\//.test(f.type); });
    if (!fs.length) return;
    e.preventDefault(); aiAdd(fs).then(function (n) { if (n) toast('Đã dán ' + n + ' ảnh', 'ok'); });
  });
  addEventListener('hashchange', aiCamStop);
  // nút "Tạo bài từ ảnh (AI)" cạnh các nút nhập đề có sẵn
  function aiLinks() {
    V.querySelectorAll('a.btn[href="#/soan/nhieu"]').forEach(function (a) {
      if (a.closest('#ai-box') || (a.nextElementSibling && a.nextElementSibling.getAttribute('href') === '#/soan/anh') || a.getAttribute('onclick')) return;
      a.insertAdjacentHTML('afterend', '<a class="btn ai-link" href="#/soan/anh">✨ Tạo bài từ ảnh (AI)</a>');
    });
    V.querySelectorAll('a.th-btn[href="#/soan/moi"]').forEach(function (a) {
      if (a.parentNode.querySelector('a[href="#/soan/anh"]')) return;
      a.insertAdjacentHTML('afterend', '<a class="th-btn ai-link" href="#/soan/anh"><span aria-hidden="true">✨</span> Từ ảnh (AI)</a>');
    });
  }
  new MutationObserver(function () { aiMount(); aiLinks(); }).observe(V, { childList: true, subtree: true });
  ROUTES.splice(1, 0, [/^#\/soan\/anh$/, viewBulk, 'Tạo bài từ ảnh (AI)']);
  TIPS.web.push(['Tạo bài từ ảnh', 'Giáo viên: chụp ảnh đề giấy hoặc kéo thả ảnh/PDF ở mục “Tạo bài từ ảnh (AI)” – AI chép đề, công thức và đáp án giúp bạn.']);

  // ======================================================================
  // Trang chủ học sinh – giao diện mới (thay hàm studentHome cũ, giữ nguyên dữ liệu)
  // ======================================================================
  var H2_ICO = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5v4h-5z"/>',
    flame: '<path d="M12 2c1 3.5 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 .2 1.8 1 3 2.2 3.4C11 8.5 11 5 12 2z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>',
    route: '<path d="M5 19c3-1 4-4 7-4s4 2 7 1"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="6" r="2"/><path d="M19 8v3M12 15c-1-3 2-5 5-6"/>',
    game: '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M15.5 11.5h.01M18 13.5h.01"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'
  };
  function h2i(k, cls) {
    return '<svg class="' + (cls || 'h2-svg') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + H2_ICO[k] + '</svg>';
  }
  // vòng tiến độ: pct 0–100
  function h2Ring(pct, r, sw, cls) {
    var C = 2 * Math.PI * r, s = (r + sw) * 2;
    pct = Math.max(0, Math.min(100, pct || 0));
    return '<svg class="h2-ring ' + (cls || '') + '" viewBox="0 0 ' + s + ' ' + s + '" aria-hidden="true">' +
      '<circle class="tr" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" stroke-width="' + sw + '"/>' +
      '<circle class="ar" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" stroke-width="' + sw + '" stroke-dasharray="' + C.toFixed(2) + '" ' +
        'style="--c:' + C.toFixed(2) + ';--o:' + (C * (1 - pct / 100)).toFixed(2) + '" transform="rotate(-90 ' + s / 2 + ' ' + s / 2 + ')"/></svg>';
  }
  function h2Ten(name) {
    var p = String(name || '').trim().split(/\s+/);
    return p.length > 2 ? p[p.length - 1] : p.join(' ');
  }
  var H2_LV = { good: 'Đang làm tốt', mid: 'Khá', weak: 'Cần luyện', new: 'Chưa đủ dữ liệu', none: 'Chưa làm' };

  function h2Next(d, w) {
    var open = d.contests.filter(function (c) { return ctState(c) === 'dang' && (c.dangLam || !c.mine); })[0];
    if (open) {
      return '<a class="h2-next is-ct" href="#/cuoc-thi/' + h(open.id) + (open.dangLam ? '/lam' : '') + '">' +
        '<span class="h2-next-k"><i class="h2-live"></i>' + (open.dangLam ? 'Bài thi đang làm dở' : 'Cuộc thi đang mở') + '</span>' +
        '<span class="h2-next-t">' + h(open.ten) + '</span>' +
        '<span class="h2-next-tags"><span>' + h2i('note') + open.soCau + ' câu</span><span>' + h2i('clock') + open.phut + ' phút</span></span>' +
        (open.ketThuc ? '<span class="h2-next-cd">Đóng sau <b class="mono" data-until="' + open.ketThuc + '">' + fmtCon(open.ketThuc - Date.now()) + '</b></span>' : '') +
        '<span class="h2-next-go">' + (open.dangLam ? 'Làm tiếp' : 'Vào thi ngay') + h2i('arrow') + '</span></a>';
    }
    var p = d.goiY[0];
    if (!p) return '<a class="h2-next" href="#/bai"><span class="h2-next-k">' + h2i('spark') + 'Tuyệt vời</span>' +
      '<span class="h2-next-t">Bạn đã giải hết ngân hàng bài!</span><span class="h2-next-go">Xem lại các bài' + h2i('arrow') + '</span></a>';
    return '<a class="h2-next" href="#/bai/' + h(p.id) + '">' +
      '<span class="h2-next-k">' + h2i('target') + (w ? 'Luyện dạng yếu' : 'Bài nên làm tiếp') + '</span>' +
      '<span class="h2-next-t">' + R.inline(p.tieu_de) + '</span>' +
      '<span class="h2-next-tags"><span class="mono">' + h(p.id) + '</span><span>' + h(p.dang) + '</span><span>' + KHO[p.do_kho] + '</span></span>' +
      '<span class="h2-next-go">' + (p.status === 'tried' ? 'Làm lại' : 'Bắt đầu') + h2i('arrow') + '</span></a>';
  }

  V.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.h2-dang[data-dang]');
    if (a) F.dang = a.getAttribute('data-dang');
  });
  // @26 Trang chủ học sinh đang dùng
  // Đây là studentHome mà viewHome gọi sau khi khởi động. me là tài khoản, d là số liệu tổng hợp,
  // subs là lịch sử nộp. Hàm trả về HTML cho #view, dùng các lớp CSS có tiền tố h2-.
  studentHome = function (me, d, subs) {
    var w = d.weakest, i = 0;
    var stg = function () { return ' style="--i:' + (i++) + '"'; };

    // ---- hoạt động theo ngày ----
    var per = {}, ac = {};
    subs.forEach(function (s) { var k = dayKey(s.at); per[k] = (per[k] || 0) + 1; if (s.verdict === 'AC') ac[k] = (ac[k] || 0) + 1; });
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var dow = (today.getDay() + 6) % 7;
    var WEEKS = 18, start = new Date(today); start.setDate(start.getDate() - dow - (WEEKS - 1) * 7);
    var cells = '', daysOn = 0, months = '', lastM = -1, tong = 0;
    for (var c = 0; c < WEEKS; c++) {
      var colDay = new Date(start); colDay.setDate(start.getDate() + c * 7);
      if (colDay.getMonth() !== lastM) { months += '<span style="grid-column:' + (c + 1) + '">Th' + (colDay.getMonth() + 1) + '</span>'; lastM = colDay.getMonth(); }
      for (var r = 0; r < 7; r++) {
        var dt = new Date(start); dt.setDate(start.getDate() + c * 7 + r);
        if (dt > today) { cells += '<i class="qx"></i>'; continue; }
        var k = dayKey(dt), n = per[k] || 0;
        if (n) { daysOn++; tong += n; }
        var lv = n === 0 ? 0 : n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : 4;
        cells += '<i class="q' + lv + (+dt === +today ? ' td' : '') + '" data-tip="' + (n ? n + ' lượt · ' + (ac[k] || 0) + ' đúng' : 'Không luyện') + ' · ' + pad(dt.getDate()) + '/' + pad(dt.getMonth() + 1) + '"></i>';
      }
    }
    var streak = 0, cur = new Date(today);
    if (!per[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
    while (per[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var luyenHomNay = !!per[dayKey(today)];
    var week = '';
    for (var q = 0; q < 7; q++) {
      var wd = new Date(today); wd.setDate(today.getDate() - dow + q);
      week += '<span class="' + (per[dayKey(wd)] ? 'on' : '') + (q === dow ? ' today' : '') + (q > dow ? ' fut' : '') + '"><i>' + (per[dayKey(wd)] ? h2i('check', 'h2-mini') : '') + '</i>' + ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][q] + '</span>';
    }

    // ---- dạng bài ----
    var dangs = d.dangs.slice().sort(function (a, b) {
      return LV_ORDER[a.level] - LV_ORDER[b.level] || (a.thanhThao || 0) - (b.thanhThao || 0) || a.dang.localeCompare(b.dang, 'vi');
    });
    var cnt = { good: 0, mid: 0, weak: 0, new: 0, none: 0 };
    d.dangs.forEach(function (x) { cnt[x.level]++; });
    var mix = ['good', 'mid', 'weak', 'new', 'none'].filter(function (k) { return cnt[k]; });
    var solvedPct = Math.round(d.solved / Math.max(1, d.total) * 100);
    var rate = d.rate || 0;

    // ---- lời chào ----
    var gio = new Date().getHours();
    var buoi = gio < 11 ? 'Chào buổi sáng' : gio < 14 ? 'Chào buổi trưa' : gio < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    var loi = !d.nop ? 'Làm vài bài đầu tiên để Ôn Toán 10 tìm ra dạng bạn còn yếu nhé.'
      : streak && !luyenHomNay ? 'Bạn đang giữ chuỗi <b>' + streak + ' ngày</b> – luyện một bài hôm nay để không đứt chuỗi!'
      : streak ? 'Chuỗi <b>' + streak + ' ngày</b> liên tục, giữ phong độ nhé!'
      : w ? 'Hôm nay thử tập trung vào dạng <b>' + h(w.dang) + '</b> – đây là chỗ bạn tiến bộ nhanh nhất.'
      : 'Đã có <b>' + d.nop + '</b> lượt nộp – tiếp tục chinh phục ngân hàng bài nào!';
    var lopLine = (me.lopTen ? 'Lớp ' + h(me.lopTen) : 'Học sinh') + (me.orgTen ? ' · ' + h(me.orgTen) : '');

    var quick = [
      ['#/on-luyen/loi-sai', 'note', 'Sổ lỗi sai', 'Ôn lại câu từng làm sai', 'c-rose'],
      ['#/on-luyen/thi-thu', 'clock', 'Thi thử', 'Đề theo ma trận vào 10', 'c-indigo'],
      ['#/on-luyen/lo-trinh', 'route', 'Lộ trình tuần', 'Kế hoạch học vừa sức', 'c-teal'],
      ['#/vui', 'game', 'Góc vui', 'Thử thách, thú cưng, rương', 'c-amber'],
      ['#/on-luyen/thach-dau', 'swords', 'Thách đấu 1–1', 'Đấu 15 câu với bạn học', 'c-rose'],
      ['#/on-luyen/hinh-hoc', 'tri', 'Hình học từng bước', 'Hình tự vẽ, có lời giải', 'c-teal']
    ];

    return '<div class="h2">' +
      // ================= HERO =================
      '<section class="h2-hero h2-in"' + stg() + '>' +
        '<div class="h2-sky" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i><span class="h2-grid"></span>' +
          '<span class="h2-f f1">x² + y² = r²</span><span class="h2-f f2">Δ = b² − 4ac</span><span class="h2-f f3">√2</span><span class="h2-f f4">π</span><span class="h2-f f5">x₁ + x₂ = −b/a</span></div>' +
        '<div class="h2-hero-l">' +
          '<div class="h2-who">' +
            '<span class="h2-av">' + h2Ring(solvedPct, 34, 4, 'gold') + '<b>' + h((me.name || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</b></span>' +
            '<span class="h2-who-t"><span class="h2-chip">' + lopLine + '</span><span class="h2-date">' + homDate() + '</span></span>' +
          '</div>' +
          '<h1>' + buoi + ',<br><span class="h2-name">' + h(h2Ten(me.name)) + '</span> <span class="h2-wave" aria-hidden="true">👋</span></h1>' +
          '<p class="h2-lead">' + loi + '</p>' +
          '<div class="h2-cta">' +
            '<a class="h2-btn pri" href="#/luyen-hom-nay">' + h2i('spark') + 'Luyện hôm nay</a>' +
            '<a class="h2-btn ghost" href="#/bai">' + h2i('book') + 'Ngân hàng bài</a>' +
          '</div>' +
        '</div>' +
        '<div class="h2-hero-r">' + h2Next(d, w) + '</div>' +
      '</section>' +

      // ================= CHỈ SỐ =================
      '<section class="h2-kpis">' +
        '<div class="h2-kpi c-indigo h2-in"' + stg() + '>' +
          '<span class="h2-kpi-ic">' + h2i('check') + '</span><span class="h2-kpi-k">Bài đã giải</span>' +
          '<span class="h2-kpi-v"><b data-count="' + d.solved + '">' + d.solved + '</b><small>/ ' + d.total + '</small></span>' +
          '<span class="h2-bar"><i style="--w:' + solvedPct + '%"></i></span>' +
          '<span class="h2-kpi-n">' + solvedPct + '% ngân hàng bài</span></div>' +
        '<div class="h2-kpi c-teal h2-in"' + stg() + '>' +
          '<span class="h2-kpi-ic">' + h2i('target') + '</span><span class="h2-kpi-k">Tỉ lệ nộp đúng</span>' +
          '<span class="h2-kpi-ring">' + h2Ring(rate, 30, 7, 'teal') + '<b>' + (d.rate === null ? '—' : '<span data-count="' + d.rate + '">' + d.rate + '</span><small>%</small>') + '</b></span>' +
          '<span class="h2-kpi-n">' + d.ac + ' / ' + d.nop + ' lượt nộp đúng</span></div>' +
        '<div class="h2-kpi c-amber h2-in"' + stg() + '>' +
          '<span class="h2-kpi-ic">' + h2i('trophy') + '</span><span class="h2-kpi-k">Xếp hạng luyện tập</span>' +
          '<span class="h2-kpi-v">' + (d.hang ? '<b><small>#</small><span data-count="' + d.hang + '">' + d.hang + '</span></b><small>/ ' + d.soNguoi + '</small>' + (d.hang <= 3 ? '<span class="h2-medal m' + d.hang + '">' + ['', '🥇', '🥈', '🥉'][d.hang] + '</span>' : '') : '<b>—</b>') + '</span>' +
          '<span class="h2-kpi-n">' + (d.hang ? 'trong ' + (me.lopTen ? 'lớp ' + h(me.lopTen) : 'toàn trường') + ' · <a href="#/xep-hang">xem bảng →</a>' : 'giải một bài để có hạng') + '</span></div>' +
        '<div class="h2-kpi c-rose h2-in' + (streak ? ' hot' : '') + '"' + stg() + '>' +
          '<span class="h2-kpi-ic">' + h2i('flame') + '</span><span class="h2-kpi-k">Chuỗi ngày luyện</span>' +
          '<span class="h2-kpi-v"><b data-count="' + streak + '">' + streak + '</b><small>ngày</small></span>' +
          '<span class="h2-week">' + week + '</span></div>' +
      '</section>' +

      // ================= LỐI TẮT =================
      '<nav class="h2-quick" aria-label="Lối tắt">' + quick.map(function (x) {
        return '<a class="h2-q ' + x[4] + ' h2-in"' + stg() + ' href="' + x[0] + '"><span class="h2-q-ic">' + h2i(x[1]) + '</span>' +
          '<span class="h2-q-t"><b>' + x[2] + '</b><small>' + x[3] + '</small></span>' + h2i('arrow', 'h2-q-go') + '</a>';
      }).join('') + '</nav>' +

      '<div class="h2-grid2">' +
        // ================= BẢN ĐỒ DẠNG =================
        '<section class="h2-card h2-map h2-in"' + stg() + '>' +
          '<div class="h2-card-h"><div><h2>Bản đồ dạng bài</h2><p>Dạng cần chú ý nhất xếp lên đầu.</p></div>' +
            '<a class="h2-more" href="#/bai">Tất cả bài' + h2i('arrow') + '</a></div>' +
          (d.dangs.length
            ? '<div class="h2-mix" role="img" aria-label="' + mix.map(function (k) { return cnt[k] + ' dạng ' + H2_LV[k]; }).join(', ') + '">' +
                mix.map(function (k) { return '<span class="lv-' + k + '" style="flex:' + cnt[k] + '"></span>'; }).join('') + '</div>' +
              '<div class="h2-legend">' + mix.map(function (k) { return '<span class="lv-' + k + '"><i></i>' + H2_LV[k] + ' <b>' + cnt[k] + '</b></span>'; }).join('') + '</div>' +
              '<div class="h2-dangs">' + dangs.map(function (x) {
                var has = x.thanhThao !== null && x.duDuLieu;
                var pv = has ? x.thanhThao : x.pct;
                return '<a class="h2-dang lv-' + x.level + '" href="#/bai" data-dang="' + h(x.dang) + '">' +
                  '<span class="h2-dang-ring">' + h2Ring(pv, 22, 5, 'lv') + '<b>' + (has ? x.thanhThao + '<small>%</small>' : x.solved + '<small>/' + x.total + '</small>') + '</b></span>' +
                  '<span class="h2-dang-b"><b>' + h(x.dang) + '</b>' +
                    '<span class="h2-tag">' + H2_LV[x.level] + '</span>' +
                    '<small>' + (has ? 'thành thạo · ' : '') + x.solved + '/' + x.total + ' bài' + (x.nop ? ' · ' + x.ac + '/' + x.nop + ' đúng' : '') + '</small></span>' +
                  h2i('arrow', 'h2-dang-go') + '</a>';
              }).join('') + '</div>' +
              '<p class="h2-fine">Thành thạo = tỉ lệ đúng ở lần trả lời đầu của từng bài (không tính bài đã xem lời giải trước). Cần ít nhất 3 bài để đánh giá.</p>'
            : '<p class="muted">Ngân hàng bài chưa có bài nào.</p>') +
        '</section>' +

        '<aside class="h2-side">' +
          '<section class="h2-card h2-in"' + stg() + '><div class="h2-card-h"><h2>Gợi ý luyện tiếp</h2></div>' +
            (d.goiY.length ? '<ol class="h2-sug">' + d.goiY.map(function (p, j) {
              return '<li><a href="#/bai/' + h(p.id) + '"><span class="h2-sug-n">' + (j + 1) + '</span>' +
                '<span class="h2-sug-b"><b>' + R.inline(p.tieu_de) + '</b>' +
                  '<small><span class="mono">' + h(p.id) + '</span> · ' + h(p.dang) + '</small>' +
                  '<span class="h2-kho k' + p.do_kho + '"><i></i><i></i><i></i>' + KHO[p.do_kho] + (p.status === 'tried' ? ' · <em>đã thử</em>' : '') + '</span></span>' +
                h2i('arrow', 'h2-sug-go') + '</a></li>';
            }).join('') + '</ol>' : '<p class="muted">Bạn đã giải hết ngân hàng bài! 🎉</p>') +
          '</section>' +
          '<section class="h2-card h2-in"' + stg() + '><div class="h2-card-h"><h2>Cuộc thi</h2><a class="h2-more" href="#/cuoc-thi">Tất cả' + h2i('arrow') + '</a></div>' +
            (d.contests.length ? '<ul class="h2-ct">' + d.contests.map(function (c) {
              var st = ctState(c);
              return '<li><a class="st-' + st + (c.dangLam ? ' st-lam' : '') + '" href="#/cuoc-thi/' + h(c.id) + (c.dangLam ? '/lam' : '') + '">' +
                '<span class="h2-ct-ic">' + h2i('trophy') + '</span>' +
                '<span class="h2-ct-b"><b>' + h(c.ten) + '</b><small>' + c.soCau + ' câu · ' + c.phut + ' phút' + (c.mine ? ' · bạn hạng ' + c.mine.hang : '') + '</small></span>' +
                '<span class="h2-st">' + (st === 'sap' ? 'Sắp mở' : st === 'xong' ? 'Đã đóng' : c.dangLam ? 'Đang làm' : 'Đang mở') + '</span></a></li>';
            }).join('') + '</ul>' : '<p class="muted">Chưa có cuộc thi.</p>') +
          '</section>' +
        '</aside>' +
      '</div>' +

      // ================= NHỊP LUYỆN + BÀI NỘP =================
      '<div class="h2-grid3">' +
        '<section class="h2-card h2-act h2-in"' + stg() + '>' +
          '<div class="h2-card-h"><div><h2>Nhịp luyện tập</h2><p>18 tuần gần nhất</p></div></div>' +
          '<div class="h2-act-stats"><span><b>' + daysOn + '</b>ngày có luyện</span><span><b>' + tong + '</b>lượt nộp</span><span><b>' + streak + '</b>ngày liên tiếp</span></div>' +
          '<div class="h2-hm"><div class="h2-hm-m" style="grid-template-columns:repeat(' + WEEKS + ',minmax(0,1fr))">' + months + '</div>' +
            '<div class="h2-hm-body"><div class="h2-hm-d"><span>T2</span><span></span><span>T4</span><span></span><span>T6</span><span></span><span>CN</span></div>' +
            '<div class="h2-hm-g" style="grid-template-columns:repeat(' + WEEKS + ',minmax(0,1fr))">' + cells + '</div></div>' +
            '<div class="h2-hm-key">Ít <i class="q0"></i><i class="q1"></i><i class="q2"></i><i class="q3"></i><i class="q4"></i> Nhiều</div></div>' +
        '</section>' +
        '<section class="h2-card h2-in"' + stg() + '>' +
          '<div class="h2-card-h"><h2>Bài nộp gần đây</h2><a class="h2-more" href="#/nop">Tất cả' + h2i('arrow') + '</a></div>' +
          (d.recent.length ? '<ol class="h2-feed">' + d.recent.map(function (s) {
            var ok = s.verdict === 'AC';
            return '<li class="' + (ok ? 'ok' : 'no') + '"><a href="#/bai/' + h(s.pid) + '">' +
              '<span class="h2-feed-ic">' + h2i(ok ? 'check' : 'x') + '</span>' +
              '<span class="h2-feed-b"><b>' + R.inline(s.title) + '</b><small><span class="mono">' + h(s.pid) + '</span> · ' + agoText(s.at) + '</small></span>' +
              '<span class="h2-feed-v">' + (VERDICT[s.verdict] || VERDICT.WA).short + '</span></a></li>';
          }).join('') + '</ol>' : '<p class="muted">Chưa có lượt nộp nào. <a href="#/bai">Vào danh sách bài →</a></p>') +
        '</section>' +
      '</div>' +
    '</div>';
  };

  // ======================================================================
  // HỌC CÙNG AI: 🩺 chẩn đoán lỗi sai · 📷 chấm bài làm tay · 🔁 câu sinh đôi · 🧑‍🏫 gia sư gợi mở
  //              📈 dự đoán điểm thi vào 10 · 🩺 lỗi hay mắc (sổ lỗi sai, thống kê lớp)
  // @27 Đọc ảnh vở, trợ lý và dự đoán điểm
  // hocMount gọi DB.aiHoc để hỗ trợ học tập. Phần dự đoán điểm chạy trong trình duyệt qua ddModel.
  // ======================================================================
  var LOI = {
    tinh_toan: ['🧮', 'Tính toán nhầm'], dau: ['➖', 'Sai dấu / chuyển vế'], cong_thuc: ['📐', 'Nhớ sai công thức'],
    dkxd: ['⚠️', 'Quên điều kiện'], doc_de: ['👀', 'Đọc sai đề'], thieu_nghiem: ['🧩', 'Thiếu nghiệm / trường hợp'],
    khai_niem: ['💡', 'Hiểu sai khái niệm'], nhap_dap_so: ['⌨️', 'Ghi đáp số sai cách'], chua_ro: ['❓', 'Chưa rõ nguyên nhân']
  };
  function loiChip(k) { var x = LOI[k] || LOI.chua_ro; return '<span class="hoc-chip loi-' + h(k || 'chua_ro') + '">' + x[0] + ' ' + x[1] + '</span>'; }
  function hocOk() { return DB.mode === 'supabase' && typeof DB.aiHoc === 'function'; }
  function hocSpin(t) { return '<div class="hoc-wait"><span class="ai-spin" aria-hidden="true"></span> ' + h(t) + '</div>'; }
  function hocErr(e) { return '<div class="err-box">' + h((e && e.message) || 'Có lỗi – thử lại sau.') + '</div>'; }
  function hocLuot(r) { return r && typeof r.luot_con === 'number' && r.luot_con <= 10 ? '<p class="muted small">Còn ' + r.luot_con + ' lượt trợ lý AI hôm nay.</p>' : ''; }
  function fileB64(blob) { return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(String(f.result).split(',')[1]); }; f.onerror = function () { no(f.error); }; f.readAsDataURL(blob); }); }
  async function anhNho(file, max) {
    var url = URL.createObjectURL(file);
    try {
      var im = await new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('Không đọc được ảnh (ảnh HEIC?) – hãy chụp lại hoặc đổi sang JPG.')); }; i.src = url; });
      var w = im.naturalWidth, hh = im.naturalHeight, k = Math.min(1, max / Math.max(w, hh));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hh * k);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      return { url: c.toDataURL('image/jpeg', 0.85), b64: c.toDataURL('image/jpeg', 0.85).split(',')[1] };
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- khung "Học cùng AI" dưới trang làm bài ----------
  // A separate OCR request cannot call the grader.
  // reviewNotebook hiển thị từng ảnh cạnh bản đọc từ DB.scanNotebook. Xác nhận trả về văn bản ghép theo
  // thứ tự trang, Quay lại trả về null. Cả công cụ chấm ảnh và khung tự luận đều dùng hộp thoại này.
  function reviewNotebook(owner, photos, drafts, extra, hasBoard, hand) {
    return new Promise((resolve,reject)=>{
      const dlg=document.createElement('dialog');
      dlg.className='nb-review';
      dlg.setAttribute('aria-label','Đối chiếu bài làm');
      dlg.innerHTML='<header><strong>Kiểm tra bài trước khi chấm</strong><button type="button" class="btn" data-back>Quay lại</button></header>'+
        '<p>Đối chiếu từng dòng với ảnh, nhất là dấu âm, phân số và số mũ. Sửa trực tiếp vào ô bên cạnh. AI chỉ chấm bản em xác nhận'+(hasBoard?' và các trang bảng vẽ':'')+'. Ảnh gốc không được nộp. Nếu có hình, hãy mô tả hình bằng chữ.</p>'+
        '<div class="nb-pages"></div><footer><span role="status"></span><button type="button" class="btn btn-primary" disabled>Xác nhận và chấm bài</button></footer>';
      const pages=dlg.querySelector('.nb-pages'),ok=dlg.querySelector('footer button'),status=dlg.querySelector('[role=status]');
      let pending=0,closed=false;
      const fields=[],retries=[];
      function finish(value){
        if(closed)return;
        closed=true;observer.disconnect();window.removeEventListener('hashchange',cancel);
        dlg.close();dlg.remove();resolve(value);
      }
      function cancel(){finish(null)}
      const observer=new MutationObserver(()=>{if(!owner.isConnected||!dlg.isConnected)cancel()});
      const values=()=>fields.map(f=>f.value.trim());
      function validate(){
        const parts=values(),text=parts.join('\n\n'),limit=hand?3200:8000;
        const bad=parts.findIndex(v=>!v||/\[(không rõ|hình vẽ)\]/i.test(v));
        const msg=pending?'Đang quét ảnh… Chưa chấm bài.':bad>=0?'Hãy điền đủ phần '+(bad+1)+' và sửa các chỗ trong ngoặc vuông.':
          text.length>limit?'Bài vượt giới hạn '+limit+' ký tự.':!hand&&!hasBoard&&text.length<8?'Hãy trình bày thêm các bước giải.':'';
        status.textContent=msg||text.length+' / '+limit+' ký tự · Chưa chấm bài';
        ok.disabled=!!msg;retries.forEach(b=>b.disabled=!!pending);
      }
      function add(photo,i){
        const row=document.createElement('section');
        row.innerHTML=(photo?'<a target="_blank" rel="noopener"><img alt="Ảnh gốc"><small>Mở ảnh lớn</small></a>':'')+
          '<div><label><b></b><textarea rows="9" class="input" spellcheck="false" placeholder="Nhập lại bài làm nếu AI không đọc được"></textarea></label><div class="nb-note" role="status"></div></div>';
        pages.append(row);
        const f=row.querySelector('textarea'),note=row.querySelector('.nb-note');
        fields.push(f);row.querySelector('b').textContent=photo?'Trang '+(i+1)+' · Bản đọc từ ảnh':'Phần đã gõ';
        // drafts dùng nội dung ảnh làm khóa nên hai trang có ảnh giống hệt nhau có thể dùng chung bản sửa.
        f.value=photo?(drafts.get(photo)||''):extra;
        f.oninput=()=>{if(photo)drafts.set(photo,f.value);validate()};
        if(!photo)return;
        const img=row.querySelector('img');img.src=photo;
        const link=row.querySelector('a');link.removeAttribute('target');link.href='#';
        link.onclick=e=>{e.preventDefault();row.classList.toggle('large');link.querySelector('small').textContent=row.classList.contains('large')?'Thu nhỏ':'Mở ảnh lớn'};
        const retry=document.createElement('button');retry.type='button';retry.className='btn';retry.textContent='Quét lại';
        note.after(retry);retries.push(retry);
        async function scan(){
          if(closed)return;
          pending++;f.readOnly=true;note.textContent='Đang đọc trang '+(i+1)+'…';validate();
          try{
            const text=await DB.scanNotebook(photo);
            if(!closed){f.value=text;drafts.set(photo,text);note.textContent='Đã quét. Em kiểm tra lại trước khi xác nhận.'}
          }catch(e){note.textContent=(e.message||'Chưa đọc được ảnh.')+' Có thể nhập tay hoặc quét lại.'}
          finally{pending--;f.readOnly=false;validate()}
        }
        retry.onclick=()=>{if(!pending&&(!f.value||confirm('Quét lại sẽ thay bản sửa của trang này nếu thành công. Tiếp tục?')))scan()};
        return drafts.has(photo)?null:scan;
      }
      const queue=photos.map(add).filter(Boolean);
      if(extra)add(null,photos.length);
      ok.onclick=()=>{validate();if(!closed&&!ok.disabled&&owner.isConnected)finish(values().join('\n\n'))};
      dlg.querySelector('[data-back]').onclick=cancel;
      dlg.oncancel=e=>{e.preventDefault();cancel()};
      if(!owner.isConnected)return resolve(null);
      document.body.append(dlg);dlg.showModal();
      observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('hashchange',cancel);
      validate();
      (async()=>{for(const scan of queue){if(closed)break;await scan()}})();
    });
  }
  // The existing step-by-step grader accepts a JPEG only.
  function notebookJpeg(text){
    const c=document.createElement('canvas');c.width=1560;
    const g=c.getContext('2d'),font='32px Arial, sans-serif',lines=[];
    g.font=font;
    for(const line of text.split('\n')){
      let part='';
      for(const ch of line){
        if(g.measureText(part+ch).width>1460){lines.push(part);part=''}
        part+=ch;
      }
      if(part.trim())lines.push(part);
    }
    if(!lines.length||lines.length>84)throw Error('Hãy gộp bài làm thành tối đa 84 dòng rồi xác nhận lại.');
    c.height=76+lines.length*46;g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#101828';g.font=font;
    lines.forEach((s,i)=>g.fillText(s,48,62+i*46));
    const data=c.toDataURL('image/jpeg',0.9);
    if(!data.startsWith('data:image/jpeg;base64,'))throw Error('Chưa tạo được bản nộp. Hãy rút ngắn bài.');
    return data.split(',')[1];
  }
  // hocMount gắn công cụ hỗ trợ vào trang bài tập. Tìm chamAnh để xem bước gửi bài làm tay sau khi đối chiếu.
  function hocMount(p, me, mine) {
    var sol = document.getElementById('sol');
    if (!sol || !me || document.getElementById('hoc')) return;
    var sec = document.createElement('section'); sec.className = 'card hoc'; sec.id = 'hoc';
    sol.parentNode.insertBefore(sec, sol);
    var sai = mine && mine[0] && mine[0].verdict === 'WA';
    sec.innerHTML =
      '<div class="hoc-h"><h2>🤖 Học cùng AI</h2><span class="muted small">AI gợi ý để em tự sửa – không lộ đáp án</span></div>' +
      (!hocOk() ? '<p class="muted">Trợ lý AI chỉ chạy khi web đã nối máy chủ.</p>' :
      '<div class="hoc-tools">' +
        '<button type="button" class="hoc-tool' + (sai ? ' hot' : '') + '" data-hoc="chan_doan"' + (sai ? '' : ' disabled title="Nộp sai thì AI mới chẩn đoán được"') + '><span>🩺</span><b>Vì sao mình sai?</b><small>' + (sai ? 'AI đoán em sai ở bước nào' : 'Dùng sau khi nộp sai') + '</small></button>' +
        '<button type="button" class="hoc-tool" data-hoc="cham_anh"><span>📷</span><b>Chấm bài làm tay</b><small>Chụp bài giải trên giấy</small></button>' +
        '<button type="button" class="hoc-tool" data-hoc="gia_su"><span>🧑‍🏫</span><b>Hỏi gia sư</b><small>Gợi mở từng bước</small></button>' +
        '<button type="button" class="hoc-tool" data-hoc="sinh_doi"><span>🔁</span><b>Câu sinh đôi</b><small>Cùng dạng, khác số</small></button>' +
      '</div><div id="hoc-out" aria-live="polite"></div>');
    if (!hocOk()) return;
    var out = sec.querySelector('#hoc-out'), busy = false;
    function on(k) { $$('.hoc-tool', sec).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-hoc') === k); }); }
    $$('.hoc-tool', sec).forEach(function (b) {
      b.onclick = function () {
        if (busy || b.disabled) return;
        var k = b.getAttribute('data-hoc'); on(k);
        ({ chan_doan: chanDoan, cham_anh: chamAnh, gia_su: giaSu, sinh_doi: sinhDoi })[k]();
      };
    });

    async function goi(payload, wait) {
      busy = true; out.innerHTML = hocSpin(wait);
      try { return await DB.aiHoc(Object.assign({ bai_id: p.id }, payload)); }
      finally { busy = false; }
    }

    // 🩺 Chẩn đoán lỗi sai
    async function chanDoan() {
      try {
        var r = await goi({ che_do: 'chan_doan' }, 'AI đang xem vì sao em sai…');
        out.innerHTML = '<div class="hoc-cd">' +
          '<div class="hoc-cd-h">' + loiChip(r.loai_loi) + '<b>' + R.inline(r.tieu_de || '') + '</b></div>' +
          '<div class="hoc-cd-b"><h4>Em có thể đã sai ở đâu</h4>' + R.block(r.sai_o_dau || '') + '</div>' +
          '<div class="hoc-cd-b"><h4>Cách sửa</h4>' + R.block(r.cach_sua || '') + '</div>' +
          (r.meo ? '<div class="hoc-meo">💡 <b>Mẹo nhớ:</b> ' + R.inline(r.meo) + '</div>' : '') +
          '<div class="actions"><button type="button" class="btn btn-primary" id="hoc-lai">Sửa và nộp lại</button><button type="button" class="btn" id="hoc-sd">🔁 Luyện câu sinh đôi</button><a class="btn btn-ghost" href="#/on-luyen/loi-sai">Lỗi hay mắc của em</a></div>' +
          hocLuot(r) + '</div>';
        document.getElementById('hoc-lai').onclick = function () { var a = document.getElementById('ans') || V.querySelector('.opt, [data-tf]'); if (a) { a.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { a.focus(); } catch (e) { /* */ } } };
        document.getElementById('hoc-sd').onclick = function () { on('sinh_doi'); sinhDoi(); };
      } catch (e) { out.innerHTML = hocErr(e); }
    }

    // 📷 Chấm bài làm tay
    function chamAnh() {
      out.innerHTML = '<div class="hoc-anh"><p>Ảnh sẽ được gửi tới Groq để đọc chữ. Chỉ chụp phần bài làm, che thông tin cá nhân. Em có thể sửa bản quét trước khi chấm.</p>' +
        '<label class="btn btn-primary hoc-up">📷 Chụp / chọn ảnh bài làm<input type="file" accept="image/*" capture="environment" hidden id="hoc-file"></label></div>';
      document.getElementById('hoc-file').onchange = async function (e) {
        var f = e.target.files && e.target.files[0]; if (!f) return;
        try {
          busy=true;e.target.disabled=true;
          var x = await anhNho(f, 1600), drafts=new Map();
          if(!out.isConnected)return;
          async function reviewHand(){
            busy=true;
            try{
              const confirmed=await reviewNotebook(out,[x.url],drafts,'',false,true);
              if(confirmed===null){chamAnh();return}
              const image=notebookJpeg(confirmed);
          var r = await goi({ che_do: 'cham_anh', anh: { media_type: 'image/jpeg', data: image } }, 'AI đang chấm bản em đã xác nhận…');
          if(!out.isConnected)return;
          if(!r.doc_duoc)throw Error(r.ket_luan||'Chưa đọc được bản nộp.');
          var steps = Array.isArray(r.cac_buoc) ? r.cac_buoc : [], bad = +r.buoc_sai_dau;
          out.innerHTML = '<div class="hoc-cham">' +
            '<div class="vbox ' + (r.dung_het ? 'v-ac' : 'v-wa') + '"><b>' + (r.dung_het ? '🎉 Bài làm đúng!' : '✍️ Có bước cần sửa') + '</b><span>' + R.inline(r.ket_luan || '') + '</span></div>' +
            (!r.dung_het ? '<div class="hoc-cd-h">' + loiChip(r.loai_loi) + '</div>' : '') +
            '<div class="hoc-split"><ol class="hoc-steps">' + steps.map(function (s, i) {
              return '<li class="' + (s.dung ? 'ok' : 'no') + (i === bad ? ' first' : '') + '"><span class="hoc-si">' + (s.dung ? '✓' : '✗') + '</span><div><div>' + R.inline(s.noi_dung || '') + '</div>' +
                (s.nhan_xet ? '<small>' + R.inline(s.nhan_xet) + '</small>' : '') + (i === bad ? '<em>← bước sai đầu tiên</em>' : '') + '</div></li>';
            }).join('') + '</ol><div><b>Bản đã xác nhận</b><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' + h(confirmed) + '</pre></div></div>' +
            '<div class="actions">' + (r.dung_het ? '<button type="button" class="btn btn-primary" id="hoc-lai">Nộp đáp số</button>' : '<button type="button" class="btn btn-primary" id="hoc-again">Sửa xong – chụp lại</button><button type="button" class="btn" id="hoc-gs">🧑‍🏫 Hỏi gia sư bước này</button>') + '</div>' +
            hocLuot(r) + '</div>';
          var a1 = document.getElementById('hoc-again'); if (a1) a1.onclick = chamAnh;
          var a2 = document.getElementById('hoc-lai'); if (a2) a2.onclick = function () { var a = document.getElementById('ans') || V.querySelector('.opt, [data-tf]'); if (a) a.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
          var a3 = document.getElementById('hoc-gs'); if (a3) a3.onclick = function () { on('gia_su'); giaSu('Em làm đến bước "' + String((steps[bad] && steps[bad].noi_dung) || '').slice(0, 200) + '" thì bị sai. Em nên sửa thế nào ạ?'); };
            }catch(err){
              out.innerHTML=hocErr(err)+'<button type="button" class="btn">Kiểm tra lại bản nộp</button>';
              out.querySelector('button').onclick=reviewHand;
            }finally{busy=false}
          }
          await reviewHand();
        }catch(err){out.innerHTML=hocErr(err)+'<button type="button" class="btn">Chọn ảnh khác</button>';out.querySelector('button').onclick=chamAnh}
        finally{busy=false}
      };
    }

    // 🧑‍🏫 Gia sư gợi mở
    var chat = [];
    function giaSu(first) {
      if (!chat.length) chat.push({ ai: true, text: 'Chào em! Mình cùng làm bài này nhé. Đề cho mình biết những gì, và cần tìm gì? Em đang vướng ở bước nào?' });
      out.innerHTML = '<div class="hoc-chat"><div class="hoc-msgs" id="hoc-msgs"></div>' +
        '<form class="hoc-send" id="hoc-send"><input class="input" id="hoc-q" maxlength="600" autocomplete="off" placeholder="Nhập câu hỏi hoặc bước em đã làm… (công thức gõ trong $...$)"><button class="btn btn-primary">Gửi</button></form>' +
        '<div class="hoc-quick">' + ['Em không biết bắt đầu từ đâu', 'Gợi ý bước tiếp theo', 'Em làm thế này có đúng không?'].map(function (q) { return '<button type="button" class="chip">' + h(q) + '</button>'; }).join('') + '</div></div>';
      var box = document.getElementById('hoc-msgs'), q = document.getElementById('hoc-q');
      function paint(wait) {
        box.innerHTML = chat.map(function (m) { return '<div class="hoc-m ' + (m.ai ? 'ai' : 'me') + '">' + (m.ai ? '<span class="hoc-av">🧑‍🏫</span>' : '') + '<div class="hoc-bub">' + R.block(m.text) + '</div></div>'; }).join('') +
          (wait ? '<div class="hoc-m ai"><span class="hoc-av">🧑‍🏫</span><div class="hoc-bub"><span class="ai-spin" aria-hidden="true"></span> đang nghĩ…</div></div>' : '');
        box.scrollTop = box.scrollHeight;
      }
      async function send(t) {
        t = String(t || '').trim(); if (!t || busy) return;
        chat.push({ ai: false, text: t }); q.value = ''; paint(true); busy = true;
        try {
          var r = await DB.aiHoc({ bai_id: p.id, che_do: 'gia_su', tin_nhan: chat.slice(-14) });
          chat.push({ ai: true, text: String(r.tra_loi || '…') });
        } catch (e) { chat.push({ ai: true, text: '⚠️ ' + ((e && e.message) || 'Có lỗi – thử lại sau.') }); }
        busy = false; paint(false); q.focus();
      }
      document.getElementById('hoc-send').onsubmit = function (e) { e.preventDefault(); send(q.value); };
      $$('.hoc-quick .chip', out).forEach(function (b) { b.onclick = function () { send(b.textContent); }; });
      paint(false);
      if (first) send(first); else q.focus({ preventScroll: true });
    }

    // 🔁 Câu sinh đôi (chấm ngay trên máy, có lời giải sau khi làm)
    async function sinhDoi() {
      var r;
      try { r = await goi({ che_do: 'sinh_doi' }, 'AI đang tạo câu sinh đôi…'); } catch (e) { out.innerHTML = hocErr(e); return; }
      var opts = (Array.isArray(r.lua_chon) ? r.lua_chon : []).map(function (o) { return String(o).replace(/^\s*\(?[A-Da-d]\s*[.)]\s+/, ''); });
      var dap = String(r.dap_an || '').trim(), key;
      if (p.loai === 'trac_nghiem') { key = 'ABCD'.indexOf(dap.charAt(0).toUpperCase()); if (opts.length !== 4 || key < 0) { out.innerHTML = hocErr(new Error('AI tạo câu chưa đạt – bấm lại để tạo câu khác.')); return; } }
      else if (p.loai === 'dung_sai') { key = TF.normalize(dap.replace(/Đ/gi, 'D').replace(/[^DS]/gi, '')); if (opts.length !== 4 || key.length !== 4) { out.innerHTML = hocErr(new Error('AI tạo câu chưa đạt – bấm lại để tạo câu khác.')); return; } }
      else key = dap;
      var q = { loai: p.loai, lua_chon: opts }, picked = null;
      var box = p.loai === 'dung_sai' ? TF.controls(q, null)
        : p.loai === 'trac_nghiem' ? '<div class="opts">' + opts.map(function (o, i) { return '<button type="button" class="opt" data-sd="' + i + '"><span class="key">' + 'ABCD'[i] + '</span><span class="opt-body">' + R.inline(o) + '</span></button>'; }).join('') + '</div>'
        : '<label class="lbl" for="sd-ans">Đáp số của em</label><input id="sd-ans" class="input mono" autocomplete="off" spellcheck="false" placeholder="VD: 3 · -1; 2 · 2sqrt(3) · 3/4">';
      out.innerHTML = '<div class="hoc-sd"><div class="eyebrow">🔁 CÂU SINH ĐÔI · cùng dạng ' + h(p.dang) + '</div>' +
        '<div class="statement">' + R.block(r.de || '') + '</div>' + box +
        '<div id="sd-v"></div><div class="actions"><button type="button" class="btn btn-primary" id="sd-go">Kiểm tra</button><button type="button" class="btn" id="sd-new">Câu khác</button></div>' +
        '<div id="sd-sol"></div>' + hocLuot(r) + '</div>';
      $$('[data-sd]', out).forEach(function (b) { b.onclick = function () { picked = +b.getAttribute('data-sd'); $$('[data-sd]', out).forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      var inp = document.getElementById('sd-ans'); if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') document.getElementById('sd-go').click(); });
      document.getElementById('sd-new').onclick = sinhDoi;
      document.getElementById('sd-go').onclick = function () {
        var ok;
        if (p.loai === 'trac_nghiem') { if (picked === null) { toast('Chọn một phương án.', 'err'); return; } ok = picked === key; }
        else if (p.loai === 'dung_sai') { var v = TF.value(out); if (!TF.complete(v)) { toast('Chọn Đúng/Sai cho cả 4 ý.', 'err'); return; } ok = TF.normalize(v) === key; }
        else { var a = inp.value.trim(); if (!a) { toast('Nhập đáp số.', 'err'); return; } try { ok = Checker.check(a, key).verdict === 'AC'; } catch (e) { ok = false; } }
        var st = lsGet('on10.sinhdoi.' + me.id, {}), it = st[p.id] || { ok: 0, n: 0 };
        it.n++; if (ok) it.ok++; st[p.id] = it; lsSet('on10.sinhdoi.' + me.id, st);
        document.getElementById('sd-v').innerHTML = '<div class="vbox ' + (ok ? 'v-ac' : 'v-wa') + '"><b>' + (ok ? '🎉 Chính xác!' : '❌ Chưa đúng') + '</b><span>' +
          (ok ? (it.ok >= 2 ? 'Em đã làm đúng ' + it.ok + ' câu sinh đôi của bài này – dạng này em nắm chắc rồi!' : 'Làm thêm một câu sinh đôi nữa để chắc chắn nhé.') : 'Đáp án: ' + h(p.loai === 'trac_nghiem' ? 'ABCD'[key] : p.loai === 'dung_sai' ? TF.format(key) : key)) + '</span></div>';
        document.getElementById('sd-sol').innerHTML = r.loi_giai ? '<details class="hint"' + (ok ? '' : ' open') + '><summary>Lời giải câu sinh đôi</summary><div>' + R.block(r.loi_giai) + '</div></details>' : '';
        if (p.loai === 'trac_nghiem') $$('[data-sd]', out).forEach(function (x, i) { x.classList.toggle('ok', i === key); x.disabled = true; });
        this.disabled = true;
      };
    }
  }

  // ---------- 🩺 Lỗi hay mắc (sổ lỗi sai của học sinh, thống kê lớp của giáo viên) ----------
  function loiTally(list) {
    var by = {};
    list.forEach(function (d) { var k = LOI[d.loai_loi] ? d.loai_loi : 'chua_ro'; (by[k] = by[k] || []).push(d); });
    return Object.keys(by).map(function (k) { return { k: k, n: by[k].length, ds: by[k] }; }).sort(function (a, b) { return b.n - a.n; });
  }
  async function hocLoiBlock(me, anchor) {
    if (!hocOk() || !DB.diagnoses || !anchor) return;
    var list = [];
    try { list = await DB.diagnoses(me.id); } catch (e) { return; }
    var t = loiTally(list), max = t.length ? t[0].n : 1;
    var div = document.createElement('section'); div.className = 'card hoc-loi';
    div.innerHTML = '<div class="hoc-h"><h2>🩺 Lỗi em hay mắc</h2><span class="muted small">Từ ' + list.length + ' lần AI chẩn đoán</span></div>' +
      (!t.length ? '<p class="muted">Khi nộp sai một bài, bấm <b>🩺 Vì sao mình sai?</b> hoặc <b>📷 Chấm bài làm tay</b> ở cuối trang bài – AI sẽ ghi lại loại lỗi ở đây để em biết mình hay sai kiểu gì.</p>' :
      '<div class="hoc-bars">' + t.map(function (x) {
        return '<details class="hoc-bar"><summary><span class="hoc-bar-l">' + LOI[x.k][0] + ' ' + LOI[x.k][1] + '</span><i><em style="width:' + Math.round(x.n / max * 100) + '%"></em></i><b>' + x.n + '</b></summary><ul>' +
          x.ds.slice(0, 5).map(function (d) { return '<li><a href="#/bai/' + h(d.bai_id) + '" class="mono">' + h(d.bai_id) + '</a> ' + R.inline(d.tom_tat || '') + ' <span class="muted small">· ' + fmtTime(new Date(d.created_at).getTime()) + '</span></li>'; }).join('') + '</ul></details>';
      }).join('') + '</div>' +
      '<p class="hoc-meo">👉 Lỗi nhiều nhất của em: <b>' + LOI[t[0].k][1].toLowerCase() + '</b>. Trước khi nộp, hãy dò lại đúng kiểu lỗi này.</p>');
    anchor.parentNode.insertBefore(div, anchor.nextSibling);
  }
  async function hocStatsBlock() {
    if (!hocOk() || !DB.diagnoses) return;
    var host = V.querySelector('.page-head') || V.firstElementChild; if (!host) return;
    var list = [];
    try { list = await DB.diagnoses(null); } catch (e) { return; }
    var me = await DB.me(); list = list.filter(function (d) { return !me || d.user_id !== me.id; });
    if (!list.length || V.querySelector('.hoc-loi')) return;
    var t = loiTally(list), max = t[0].n, hs = {};
    list.forEach(function (d) { hs[d.user_id] = 1; });
    var sec = document.createElement('section'); sec.className = 'card hoc-loi';
    sec.innerHTML = '<div class="hoc-h"><h2>🩺 Lỗi học sinh hay mắc</h2><span class="muted small">' + list.length + ' lần AI chẩn đoán · ' + Object.keys(hs).length + ' học sinh</span></div>' +
      '<div class="hoc-bars">' + t.map(function (x) {
        var u = {}; x.ds.forEach(function (d) { u[d.user_id] = 1; });
        return '<div class="hoc-bar"><div class="hoc-bar-s"><span class="hoc-bar-l">' + LOI[x.k][0] + ' ' + LOI[x.k][1] + '</span><i><em style="width:' + Math.round(x.n / max * 100) + '%"></em></i><b>' + x.n + '</b><span class="muted small">' + Object.keys(u).length + ' HS</span></div></div>';
      }).join('') + '</div><p class="hoc-meo">👉 Lỗi phổ biến nhất: <b>' + LOI[t[0].k][1].toLowerCase() + '</b> – nên dành vài phút đầu giờ nhắc cả lớp.</p>';
    var last = V.lastElementChild; V.appendChild(sec);
  }

  // ---------- 📈 Dự đoán điểm thi vào 10 ----------
  var DD_W = [0.4, 0.4, 0.2];   // ma trận "Chuẩn vào 10": Dễ – Trung bình – Khó
  // Mỗi bài chỉ lấy lượt đúng hoặc sai gần nhất tính đến mốc until. Cần ít nhất 5 bài để ước lượng
  // điểm theo độ khó và số dạng đã luyện. viewPredict trình bày kết quả này.
  function ddModel(subs, pm, until) {
    var last = {};
    subs.forEach(function (s) { if (!pm[s.pid] || (until && s.at > until) || (s.verdict !== 'AC' && s.verdict !== 'WA')) return; if (!last[s.pid] || s.at > last[s.pid].at) last[s.pid] = s; });
    var ids = Object.keys(last), n = ids.length;
    if (n < 5) return null;
    var ok = ids.filter(function (k) { return last[k].verdict === 'AC'; }).length, p0 = (ok + 1) / (n + 2);
    var lv = [[0, 0], [0, 0], [0, 0]], dg = {};
    ids.forEach(function (k) {
      var p = pm[k], L = Math.min(3, Math.max(1, +p.do_kho || 2)) - 1, a = last[k].verdict === 'AC' ? 1 : 0;
      lv[L][0] += a; lv[L][1]++;
      var d = dg[p.dang] || (dg[p.dang] = [0, 0]); d[0] += a; d[1]++;
    });
    // khó hơn thì kỳ vọng thấp hơn khi chưa có dữ liệu
    var acc = lv.map(function (x, i) { var pr = p0 * [1.1, 0.9, 0.65][i]; pr = Math.min(0.95, pr); return (x[0] + 2 * pr) / (x[1] + 2); });
    var est = 10 * (DD_W[0] * acc[0] + DD_W[1] * acc[1] + DD_W[2] * acc[2]);
    // dạng chưa làm → trừ nhẹ
    var allD = {}; Object.keys(pm).forEach(function (k) { allD[pm[k].dang] = (allD[pm[k].dang] || 0) + 1; });
    var nD = Object.keys(allD).length, triedD = Object.keys(dg).length, untried = nD ? (nD - triedD) / nD : 0;
    est *= 1 - 0.15 * untried;
    return { est: est, n: n, acc: acc, lv: lv, dg: dg, allD: allD, untried: untried, p0: p0 };
  }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  async function viewPredict() {
    var me = await olMe();
    if (!me) { olNeedLogin('Dự đoán điểm'); return; }
    var ps = await olProblems(), pm = olMap(ps), subs = [];
    try { subs = await DB.submissions({ mine: true, limit: 20000 }); } catch (e) { subs = []; }
    var m = ddModel(subs, pm, 0), ex = olExams(me.id).slice(0, 3);
    var head = '<div class="page-head"><h1>Dự đoán điểm thi vào 10</h1></div><p class="muted lead">Ước tính điểm Toán nếu thi hôm nay, dựa trên bài em đã luyện và các đề thi thử. Đây là số tham khảo để biết nên ôn gì – không phải điểm thật.</p>' + olTabs('du-doan');
    if (!m) {
      V.innerHTML = head + '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">📈</div><h2>Cần thêm dữ liệu</h2><p class="muted">Làm ít nhất 5 bài khác nhau (hoặc 1 đề thi thử) để web ước tính được điểm của em.</p><a class="btn btn-primary" href="#/luyen-hom-nay">Luyện hôm nay →</a></div>';
      return;
    }
    var est = m.est, exAvg = null;
    if (ex.length) { exAvg = ex.reduce(function (s, e) { return s + (+e.diem || 0); }, 0) / ex.length; est = 0.5 * est + 0.5 * exAvg; }
    est = Math.max(0, Math.min(10, est));
    var w = m.n < 10 ? 1.5 : m.n < 30 ? 1 : m.n < 80 ? 0.7 : 0.5; if (ex.length >= 2) w = Math.max(0.4, w - 0.2);
    var lo = Math.max(0, est - w), hi = Math.min(10, est + w);
    var tin = m.n < 10 ? 'thấp' : m.n < 30 ? 'vừa' : 'khá cao';
    var old = ddModel(subs, pm, Date.now() - 28 * 864e5), diff = old ? m.est - old.est : null;
    // dạng nên luyện: phần điểm có thể lấy thêm
    var tong = 0; Object.keys(m.allD).forEach(function (d) { tong += m.allD[d]; });
    var gain = Object.keys(m.allD).map(function (d) {
      var x = m.dg[d] || [0, 0], a = (x[0] + 2 * m.p0 * 0.85) / (x[1] + 2), share = m.allD[d] / tong;
      return { d: d, a: a, tried: x[1], g: 10 * share * Math.max(0, 0.85 - a) * 0.6 };
    }).filter(function (x) { return x.g >= 0.05; }).sort(function (a, b) { return b.g - a.g; }).slice(0, 4);
    function next(d) { var p = ps.find(function (q) { return q.dang === d && !q.solved; }) || ps.find(function (q) { return q.dang === d; }); return p ? '#/bai/' + p.id : '#/bai'; }
    var r = rating(est);
    V.innerHTML = head +
      '<section class="dd-hero">' +
        '<div class="kq-ring" style="--p:' + Math.round(est * 10) + '"><div><b>' + f1(est) + '</b><span>/ 10 điểm</span></div></div>' +
        '<div class="dd-t"><div class="eyebrow">NẾU THI HÔM NAY</div><h2>' + r[1] + ' Khoảng <b>' + f1(lo) + ' – ' + f1(hi) + '</b> điểm</h2>' +
          '<p>Mức ' + r[0].toLowerCase() + '. Độ tin cậy <b>' + tin + '</b> (dựa trên ' + m.n + ' bài' + (ex.length ? ' và ' + ex.length + ' đề thi thử' : '') + ').</p>' +
          (diff !== null && Math.abs(diff) >= 0.1 ? '<p class="dd-trend ' + (diff > 0 ? 'up' : 'down') + '">' + (diff > 0 ? '▲ Tăng ' : '▼ Giảm ') + f1(Math.abs(diff)) + ' điểm so với 4 tuần trước</p>' : '') +
        '</div></section>' +
      '<div class="dd-grid">' +
        '<section class="card"><h3>Theo mức độ câu hỏi</h3><p class="muted small">Đề chuẩn vào 10 khoảng 40% dễ · 40% trung bình · 20% khó.</p>' +
          ['Dễ', 'Trung bình', 'Khó'].map(function (t, i) {
            return '<div class="dd-row"><span>' + t + '</span><i><em style="width:' + Math.round(m.acc[i] * 100) + '%;background:' + OL_KC[i] + '"></em></i><b>' + Math.round(m.acc[i] * 100) + '%</b><small class="muted">' + m.lv[i][0] + '/' + m.lv[i][1] + ' bài</small></div>';
          }).join('') +
          (exAvg !== null ? '<p class="muted small">Trung bình ' + ex.length + ' đề thi thử gần nhất: <b>' + f1(exAvg) + '</b> điểm.</p>' : '<p class="muted small">Làm thêm <a href="#/on-luyen/thi-thu">đề thi thử</a> để dự đoán chính xác hơn.</p>') +
        '</section>' +
        '<section class="card"><h3>🚀 Cách tăng điểm nhanh nhất</h3>' +
          (gain.length ? '<ol class="dd-gain">' + gain.map(function (x) {
            return '<li><div><b>' + h(x.d) + '</b><small class="muted">' + (x.tried ? 'đúng khoảng ' + Math.round(x.a * 100) + '% · ' + x.tried + ' bài' : 'chưa luyện bài nào') + '</small><a class="small" href="#/on-luyen/ly-thuyet/' + encodeURIComponent(x.d) + '">📘 Xem lý thuyết</a></div><span class="dd-plus">+' + f1(x.g) + '</span><a class="btn btn-sm" href="' + next(x.d) + '">Luyện</a></li>';
          }).join('') + '</ol><p class="muted small">Số điểm ước tính có thể tăng thêm nếu em luyện vững dạng đó.</p>'
            : '<p>Các dạng em đều đang làm tốt. Thử sức với <a href="#/on-luyen/thi-thu">đề nâng cao</a> nhé!</p>') +
          (m.untried > 0 ? '<p class="warn-box small">Còn ' + Math.round(m.untried * Object.keys(m.allD).length) + ' dạng em chưa luyện bài nào – dự đoán đang trừ bớt điểm cho phần này.</p>' : '') +
        '</section></div>' +
      '<p class="muted small">Cách tính: tỉ lệ đúng (lần nộp gần nhất mỗi bài) theo mức Dễ – Trung bình – Khó, nhân với tỉ trọng của đề chuẩn, kết hợp điểm các đề thi thử gần nhất.</p>';
    olBadge();
  }

  PG.ol.re = /^#\/on-luyen(\/(loi-sai|thi-thu|lo-trinh|du-doan))?$/;
  ROUTES.splice(1, 0, [/^#\/on-luyen\/du-doan$/, viewPredict, 'Dự đoán điểm']);
  TIPS.web.push(['Học cùng AI', 'Nộp sai? Kéo xuống cuối trang bài, bấm “🩺 Vì sao mình sai?” – AI chỉ ra em sai ở bước nào mà không lộ đáp án.']);
  TIPS.web.push(['Dự đoán điểm', 'Vào Ôn luyện → Dự đoán điểm để biết nếu thi hôm nay em được khoảng bao nhiêu và nên luyện dạng nào.']);


  // ======================================================================
  // NHẬP ĐÁP SỐ KIỂU TỰ NHIÊN: "căn 3", "2 căn 3", "√3", "3 phần 4", "2 mũ 3", "âm 2", "1 và 2", "2 pi"
  // → đổi về dạng máy chấm hiểu (sqrt(3), 3/4, 2^3, -2, 1; 2) trước khi chấm / gửi lên máy chủ.
  // ======================================================================
  // @28 Nhập đáp số bằng tiếng Việt
  // viIn chuẩn hóa cách viết đáp số trước khi chuyển tiếp cho Checker, DB.submit và DB.saveAnswer.
  // Công thức trong lời giải tự luận có bộ chuyển riêng là tlToTex.
  function viIn(s) {
    if (typeof s !== 'string') return s;
    var t = s.normalize('NFC');
    t = t.replace(/căn\s*bậc\s*(?:hai|2)\s*(?:của\s*)?/gi, 'căn ');
    t = t.replace(/(^|[\s;(=])âm\s*/gi, '$1-');
    t = t.replace(/(\d)\s*phần\s*(?=[\d(√]|căn)/gi, '$1/');
    t = t.replace(/\s*mũ\s*/gi, '^');
    t = t.replace(/\s+(?:và|hoặc)\s+/gi, '; ');
    for (var k = 0; k < 3; k++) {
      t = t.replace(/(?:căn|√)\s*\(([^()]*)\)/gi, 'sqrt($1)');
      t = t.replace(/(?:căn|√)\s*(\d+(?:[.,]\d+)?)/gi, 'sqrt($1)');
    }
    t = t.replace(/(\d)\s+(?=sqrt|pi|π)/gi, '$1');
    return t;
  }
  (function () {
    var ck0 = Checker.check, ds0 = Checker.describe;
    if (ck0) Checker.check = function (a, k) { return ck0.call(Checker, viIn(a), k); };
    if (ds0) Checker.describe = function (a) {
      var t = viIn(a), d = ds0.call(Checker, t);
      if (d && d.ok && /sqrt|pi|\^|\//i.test(t)) {   // hiện cả dạng đẹp: 2√3 ≈ 3,464
        var dep = t.replace(/sqrt\(([^()]*)\)/gi, function (_, x) { return /^[\d.,]+$/.test(x) ? '√' + x : '√(' + x + ')'; }).replace(/pi/gi, 'π').replace(/\s*;\s*/g, '; ');
        d = Object.assign({}, d, { text: dep + '  ≈  ' + d.text });
      }
      return d;
    };
    var sb0 = DB.submit; DB.submit = function (pid, ans) { var a = [].slice.call(arguments); a[1] = viIn(ans); return sb0.apply(DB, a); };
    var sa0 = DB.saveAnswer; if (sa0) DB.saveAnswer = function (aid, pid, ans) { var a = [].slice.call(arguments); a[2] = viIn(ans); return sa0.apply(DB, a); };
  })();
  // Bàn phím nhỏ dưới ô đáp số
  var MPAD = [['√', '√'], ['π', 'π'], ['/', '/'], ['^', '^'], ['( )', '()'], ['−', '-'], [';', '; ']];
  function mathPad(inp) {
    if (!inp || inp.getAttribute('data-pad')) return;
    inp.setAttribute('data-pad', '1');
    inp.placeholder = 'VD: 3 · -1; 2 · căn 3 · 2√3 · 3/4';
    var d = document.createElement('div'); d.className = 'mpad';
    d.innerHTML = MPAD.map(function (b) { return '<button type="button" tabindex="-1" data-ins="' + h(b[1]) + '" title="Chèn ' + h(b[0]) + '">' + h(b[0]) + '</button>'; }).join('') +
      '<span class="mpad-tip">hoặc gõ chữ: <b>căn 3</b>, <b>2 căn 3</b>, <b>3 phần 4</b>, <b>1 và 2</b></span>';
    var host = inp.closest('.ans-row') || inp;
    host.parentNode.insertBefore(d, host.nextSibling);
    d.addEventListener('mousedown', function (e) { e.preventDefault(); });
    d.querySelectorAll('[data-ins]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-ins'), st = inp.selectionStart == null ? inp.value.length : inp.selectionStart, en = inp.selectionEnd == null ? st : inp.selectionEnd;
        inp.value = inp.value.slice(0, st) + v + inp.value.slice(en);
        var c = st + (v === '()' ? 1 : v.length);
        inp.focus(); try { inp.setSelectionRange(c, c); } catch (e) { /* */ }
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      };
    });
  }
  new MutationObserver(function () {
    V.querySelectorAll('#ans, #t-ans, .ex-in, #sd-ans').forEach(mathPad);
  }).observe(V, { childList: true, subtree: true });


  // ======================================================================
  // 📊 HIỆU QUẢ (đầu vào – đầu ra, khảo sát, mức sử dụng, xuất số liệu) · 📋 KHẢO SÁT
  // 📘 LÝ THUYẾT THEO DẠNG · 🏆 THI ĐUA TUẦN GIỮA CÁC LỚP / TRƯỜNG
  // ======================================================================
  // @29 Khảo sát, báo cáo và lý thuyết
  // viewSurvey thu phản hồi, viewEffect tổng hợp số liệu báo cáo, dlCsv xuất bảng dữ liệu.
  // Để tìm màn hình lọc riêng lịch sử luyện tập theo ngày, xem On10Learning.research.
  function svOk() { return DB.mode === 'supabase' && typeof DB.sendSurvey === 'function'; }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2).replace('.', ','); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function dlCsv(name, rows) {
    var cell = (typeof On10Learning !== 'undefined' && On10Learning.csvCell) || function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  // ---------------- 📋 Khảo sát ----------------
  var KS = {
    hs: [
      ['hs1', 'Ôn Toán 10 giúp em biết mình còn yếu ở dạng bài nào.'],
      ['hs2', 'Được chấm ngay và xem lời giải giúp em hiểu bài hơn.'],
      ['hs3', 'Sổ lỗi sai, chẩn đoán lỗi và câu sinh đôi giúp em sửa được lỗi mình hay mắc.'],
      ['hs4', 'Từ khi dùng Ôn Toán 10, em luyện Toán đều đặn hơn.'],
      ['hs5', 'Em tự tin hơn khi làm bài thi Toán vào lớp 10.'],
      ['hs6', 'Web dễ dùng trên điện thoại và máy tính.'],
      ['hs7', 'Em muốn tiếp tục dùng Ôn Toán 10 để ôn thi.']
    ],
    gv: [
      ['gv1', 'Ôn Toán 10 giúp tôi tiết kiệm thời gian soạn đề và chấm bài.'],
      ['gv2', 'Thống kê cho tôi biết rõ lớp và từng học sinh yếu ở dạng nào.'],
      ['gv3', 'Nhập đề từ Word / ảnh bằng AI đủ chính xác để dùng (sau khi tôi kiểm tra).'],
      ['gv4', 'Học sinh của tôi luyện tập nhiều hơn khi dùng Ôn Toán 10.'],
      ['gv5', 'Tôi muốn tiếp tục dùng và giới thiệu Ôn Toán 10 cho đồng nghiệp.']
    ]
  };
  var KS_MUC = ['Hoàn toàn không đồng ý', 'Không đồng ý', 'Phân vân', 'Đồng ý', 'Hoàn toàn đồng ý'];
  var KS_MINE = null;
  async function viewSurvey() {
    var me = await DB.me();
    if (!me) { V.innerHTML = '<div class="card"><h1>Khảo sát ý kiến</h1><p>Đăng nhập để làm khảo sát.</p><a class="btn btn-primary" href="#/dang-nhap">Đăng nhập</a></div>'; return; }
    if (!svOk()) { V.innerHTML = '<div class="card"><h1>Khảo sát ý kiến</h1><p class="muted">Khảo sát chỉ chạy khi web đã nối máy chủ.</p></div>'; return; }
    var vt = me.staff ? 'gv' : 'hs', items = KS[vt], old = null;
    try { old = await DB.mySurvey(); } catch (e) { old = null; }
    var ans = Object.assign({}, old && old.tra_loi);
    V.innerHTML = '<div class="page-head"><h1>📋 Khảo sát ý kiến</h1><span class="muted">khoảng 1 phút · ẩn danh với bạn bè</span></div>' +
      '<p class="muted lead">' + (vt === 'hs' ? 'Ý kiến của em giúp thầy cô và nhóm làm Ôn Toán 10 biết web đã giúp em đến đâu. Hãy chọn đúng cảm nhận thật của em nhé.' : 'Ý kiến của thầy cô giúp đánh giá hiệu quả của Ôn Toán 10 trong dạy học.') + '</p>' +
      (old ? '<div class="ok-box">✓ ' + (vt === 'hs' ? 'Em' : 'Bạn') + ' đã gửi phiếu lúc ' + fmtTime(new Date(old.updated_at).getTime()) + '. Có thể sửa và gửi lại.</div>' : '') +
      '<form id="ks-f" class="card ks">' + items.map(function (q, i) {
        return '<fieldset class="ks-q"><legend><b>' + (i + 1) + '.</b> ' + h(q[1]) + '</legend><div class="ks-sc">' +
          [1, 2, 3, 4, 5].map(function (v) { return '<label title="' + KS_MUC[v - 1] + '"><input type="radio" name="' + q[0] + '" value="' + v + '"' + (ans[q[0]] === v ? ' checked' : '') + '><span>' + v + '</span></label>'; }).join('') +
          '</div><div class="ks-lg"><span>Không đồng ý</span><span>Rất đồng ý</span></div></fieldset>';
      }).join('') +
      '<label class="lbl" for="ks-yk">' + (vt === 'hs' ? 'Điều em thích nhất, hoặc muốn Ôn Toán 10 làm tốt hơn' : 'Góp ý thêm') + ' <span class="muted">(không bắt buộc)</span></label>' +
      '<textarea id="ks-yk" class="input" rows="3" maxlength="1000">' + h(old ? old.y_kien : '') + '</textarea>' +
      '<div id="ks-err"></div><div class="actions"><button class="btn btn-primary">Gửi phiếu</button></div></form>';
    $('#ks-f').addEventListener('submit', async function (e) {
      e.preventDefault();
      var tl = {}, thieu = [];
      items.forEach(function (q, i) { var c = V.querySelector('input[name="' + q[0] + '"]:checked'); if (c) tl[q[0]] = +c.value; else thieu.push(i + 1); });
      if (thieu.length) { $('#ks-err').innerHTML = '<div class="err-box">Còn câu ' + thieu.join(', ') + ' chưa chọn.</div>'; return; }
      try {
        await DB.sendSurvey(tl, $('#ks-yk').value);
        KS_MINE = true;
        V.innerHTML = '<div class="card ks-done"><div class="ol-big">💌</div><h1>Cảm ơn ' + (vt === 'hs' ? 'em' : 'bạn') + '!</h1><p class="muted">Phiếu đã được ghi nhận.</p><a class="btn btn-primary" href="#/">Về trang chủ</a></div>';
      } catch (err) { $('#ks-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>'; }
    });
  }
  // nhắc học sinh làm khảo sát ở trang chủ (một lần cho tới khi gửi)
  new MutationObserver(function () {
    if ((location.hash || '#/') !== '#/' || V.querySelector('.ks-banner') || !svOk()) return;
    DB.me().then(function (me) {
      if (!me || me.staff || KS_MINE === true || (location.hash || '#/') !== '#/') return;
      try { if (sessionStorage.getItem('on10.ks.an')) return; } catch (e) { /* */ }
      return (KS_MINE === false ? Promise.resolve(null) : DB.mySurvey()).then(function (m) {
        KS_MINE = !!m; if (m || V.querySelector('.ks-banner') || (location.hash || '#/') !== '#/') return;
        var d = document.createElement('div'); d.className = 'ks-banner';
        d.innerHTML = '<span aria-hidden="true">📋</span><div><b>Khảo sát 1 phút</b><span>Ôn Toán 10 có giúp em ôn thi tốt hơn không? Cho thầy cô biết nhé!</span></div><a class="btn btn-primary btn-sm" href="#/khao-sat">Làm khảo sát</a><button type="button" class="nb-rm" aria-label="Ẩn">×</button>';
        d.querySelector('button').onclick = function () { d.remove(); try { sessionStorage.setItem('on10.ks.an', '1'); } catch (e) { /* */ } };
        V.insertBefore(d, V.firstChild);
      });
    }).catch(function () {});
  }).observe(V, { childList: true });

  // ---------------- 📊 Hiệu quả (giáo viên) ----------------
  function ksTong(rows, items) {
    return items.map(function (q) {
      var v = rows.map(function (r) { return r.tra_loi && r.tra_loi[q[0]]; }).filter(function (x) { return x >= 1 && x <= 5; });
      var dist = [0, 0, 0, 0, 0]; v.forEach(function (x) { dist[x - 1]++; });
      return { id: q[0], text: q[1], n: v.length, tb: v.length ? v.reduce(function (s, x) { return s + x; }, 0) / v.length : 0, dong_y: v.length ? (dist[3] + dist[4]) / v.length : 0, dist: dist };
    });
  }
  function ksBar(t) {
    var c = ['#C4564B', '#E0937A', '#D9D2C3', '#7DB58F', '#3F8C62'];
    return '<div class="ks-row"><div class="ks-rt">' + h(t.text) + '</div><div class="ks-stack">' + (t.n ? t.dist.map(function (d, i) { return d ? '<i style="width:' + (d / t.n * 100) + '%;background:' + c[i] + '" title="' + KS_MUC[i] + ': ' + d + '"></i>' : ''; }).join('') : '<i class="none">chưa có phiếu</i>') + '</div>' +
      '<b>' + (t.n ? f2(t.tb) : '—') + '</b><span class="muted small">' + (t.n ? pct(t.dong_y) + ' đồng ý' : '') + '</span></div>';
  }
  function dumbbell(rows) {
    var W = 640, rh = 26, H = rows.length * rh + 34, x = function (v) { return 150 + v / 10 * (W - 170); };
    var g = '';
    for (var k = 0; k <= 10; k += 2) g += '<line x1="' + x(k) + '" x2="' + x(k) + '" y1="18" y2="' + (H - 6) + '" stroke="#EEE9DF"/><text x="' + x(k) + '" y="12" text-anchor="middle" font-size="10" fill="#6A6E79">' + k + '</text>';
    rows.forEach(function (r, i) {
      var y = 30 + i * rh, up = r.after >= r.before;
      g += '<text x="0" y="' + (y + 4) + '" font-size="12" fill="#3B4152">' + h(String(r.name).slice(0, 22)) + '</text>' +
        '<line x1="' + x(r.before) + '" x2="' + x(r.after) + '" y1="' + y + '" y2="' + y + '" stroke="' + (up ? '#7DB58F' : '#E0937A') + '" stroke-width="3"/>' +
        '<circle cx="' + x(r.before) + '" cy="' + y + '" r="5" fill="#B9B3A6"><title>Đầu vào ' + f2(r.before) + '</title></circle>' +
        '<circle cx="' + x(r.after) + '" cy="' + y + '" r="6" fill="' + (up ? '#3F8C62' : '#C4564B') + '"><title>Đầu ra ' + f2(r.after) + '</title></circle>';
    });
    return '<svg class="hq-db" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Điểm đầu vào và đầu ra của từng học sinh">' + g + '</svg>' +
      '<div class="hq-key"><span><i style="background:#B9B3A6"></i>Đầu vào</span><span><i style="background:#3F8C62"></i>Đầu ra (tăng)</span><span><i style="background:#C4564B"></i>Đầu ra (giảm)</span></div>';
  }
  // Giáo viên chọn lớp và hai cuộc thi đầu vào, đầu ra. Trang ghép kết quả với khảo sát và mức sử dụng web.
  async function viewEffect() {
    var me = await gvOnly();
    if (!me) return;
    var classes = (await DB.listClasses()).filter(function (c) { return c.quanLy; }), contests = await DB.listContests();
    var st = lsGet('on10.hq.' + me.id, {}) || {};
    var data = DB._internal.getData();
    V.innerHTML = teacherHead('hq', 'Số liệu cho báo cáo KHKT, sáng kiến, báo cáo tổ') +
      '<p class="muted lead">Gom ba loại bằng chứng: điểm <b>trước và sau</b> khi dùng Ôn Toán 10, <b>ý kiến</b> của học sinh và giáo viên, và <b>mức độ sử dụng</b>. Có thể xuất Excel và chép đoạn văn tóm tắt vào báo cáo.</p>' +
      '<section class="card"><div class="hq-f">' +
        '<label>Lớp<select id="hq-lop" class="input"><option value="">Tất cả lớp tôi quản lý</option>' + classes.map(function (c) { return '<option value="' + h(c.id) + '"' + (st.lop === c.id ? ' selected' : '') + '>' + h(c.ten) + '</option>'; }).join('') + '</select></label>' +
        '<label>Bài kiểm tra đầu vào<select id="hq-pre" class="input"><option value="">— Chọn cuộc thi —</option>' + contests.map(function (c) { return '<option value="' + h(c.id) + '"' + (st.pre === c.id ? ' selected' : '') + '>' + h(c.ten) + '</option>'; }).join('') + '</select></label>' +
        '<label>Bài kiểm tra đầu ra<select id="hq-post" class="input"><option value="">— Chọn cuộc thi —</option>' + contests.map(function (c) { return '<option value="' + h(c.id) + '"' + (st.post === c.id ? ' selected' : '') + '>' + h(c.ten) + '</option>'; }).join('') + '</select></label>' +
      '</div><p class="muted small">Cách làm: tạo 2 cuộc thi cùng ma trận, cùng độ khó (ở mục <a href="#/cuoc-thi/moi">Cuộc thi</a>) – cho học sinh làm bài đầu vào khi bắt đầu dùng web, sau 3–4 tuần làm bài đầu ra.</p></section>' +
      '<section class="card" id="hq-a"></section><section class="card" id="hq-b"></section><section class="card" id="hq-c"></section>' +
      '<section class="card hq-exp"><h2>📤 Xuất số liệu</h2><div class="actions"><button type="button" class="btn" id="hq-x1">Bảng điểm đầu vào – đầu ra (.csv)</button><button type="button" class="btn" id="hq-x2">Kết quả khảo sát (.csv)</button><button type="button" class="btn btn-primary" id="hq-txt">📋 Chép đoạn văn tóm tắt</button></div>' +
        '<p class="muted small">File .csv mở bằng Excel. Học sinh được thay bằng mã ẩn danh (HS-…) để đưa vào báo cáo.</p><div id="hq-para"></div></section>';
    var R1 = null, KSR = null, USE = null;
    function ids() {
      var lop = $('#hq-lop').value, ok = {};
      classes.forEach(function (c) { if (!lop || c.id === lop) ok[c.id] = 1; });
      return new Set(data.users.filter(function (u) { return u.role === 'hs' && ok[u.lopId]; }).map(function (u) { return u.id; }));
    }
    function name(uid) { var u = data.users.find(function (x) { return x.id === uid; }); return u ? u.name : '?'; }
    function partA() {
      var box = $('#hq-a'), pre = $('#hq-pre').value, post = $('#hq-post').value;
      lsSet('on10.hq.' + me.id, { lop: $('#hq-lop').value, pre: pre, post: post });
      R1 = null;
      if (!pre || !post) { box.innerHTML = '<h2>📈 Điểm đầu vào – đầu ra</h2><p class="muted">Chọn hai cuộc thi ở trên để so sánh.</p>'; return; }
      if (pre === post) { box.innerHTML = '<h2>📈 Điểm đầu vào – đầu ra</h2><p class="warn-box">Hãy chọn hai cuộc thi khác nhau.</p>'; return; }
      var rows = [];
      try { rows = On10Learning.paired(data, ids(), pre, post, '', ''); } catch (e) { rows = []; }
      if (!rows.length) { box.innerHTML = '<h2>📈 Điểm đầu vào – đầu ra</h2><p class="muted">Chưa có học sinh nào làm đủ cả hai bài.</p>'; return; }
      rows = rows.map(function (r) { return Object.assign({ name: name(r.userId) }, r); }).sort(function (a, b) { return (b.after - b.before) - (a.after - a.before); });
      var n = rows.length, tb1 = rows.reduce(function (s, r) { return s + r.before; }, 0) / n, tb2 = rows.reduce(function (s, r) { return s + r.after; }, 0) / n;
      var d = rows.map(function (r) { return r.after - r.before; }), md = tb2 - tb1;
      var sd = n > 1 ? Math.sqrt(d.reduce(function (s, x) { return s + (x - md) * (x - md); }, 0) / (n - 1)) : 0;
      var es = sd > 0 ? md / sd : null, up = d.filter(function (x) { return x > 0; }).length;
      R1 = { n: n, tb1: tb1, tb2: tb2, md: md, es: es, up: up, rows: rows };
      var muc = es === null ? '' : Math.abs(es) >= 0.8 ? 'lớn' : Math.abs(es) >= 0.5 ? 'trung bình' : Math.abs(es) >= 0.2 ? 'nhỏ' : 'rất nhỏ';
      box.innerHTML = '<h2>📈 Điểm đầu vào – đầu ra</h2>' +
        '<div class="ol-stats hq-st">' +
          '<div class="ol-st"><b>' + n + '</b><span>học sinh đủ 2 bài</span></div>' +
          '<div class="ol-st"><b>' + f2(tb1) + ' → ' + f2(tb2) + '</b><span>điểm TB (thang 10)</span></div>' +
          '<div class="ol-st ' + (md >= 0 ? 'ok' : 'hot') + '"><b>' + (md >= 0 ? '+' : '') + f2(md) + '</b><span>thay đổi trung bình</span></div>' +
          '<div class="ol-st ok"><b>' + pct(up / n) + '</b><span>học sinh tiến bộ (' + up + '/' + n + ')</span></div>' +
        '</div>' +
        (es !== null ? '<p class="muted small">Hệ số ảnh hưởng (Cohen’s d cho mẫu cặp) = <b>' + f2(es) + '</b> – mức ' + muc + '. ' + (n < 10 ? 'Mẫu còn ít (dưới 10 học sinh), nên thận trọng khi kết luận.' : '') + '</p>' : '') +
        dumbbell(rows.slice(0, 40)) + (rows.length > 40 ? '<p class="muted small">Biểu đồ hiện 40 học sinh đầu; file xuất có đủ.</p>' : '');
    }
    async function partB() {
      var box = $('#hq-b');
      box.innerHTML = '<h2>💬 Khảo sát ý kiến</h2>' + hocSpin('Đang tải phiếu khảo sát…');
      if (!svOk()) { box.innerHTML = '<h2>💬 Khảo sát ý kiến</h2><p class="muted">Cần nối máy chủ.</p>'; return; }
      try { KSR = await DB.surveyResults(); } catch (e) { box.innerHTML = '<h2>💬 Khảo sát ý kiến</h2>' + hocErr(e); return; }
      var lop = $('#hq-lop').value, hs = KSR.filter(function (r) { return r.vai_tro === 'hs' && (!lop || r.lop_id === lop); }), gv = KSR.filter(function (r) { return r.vai_tro === 'gv'; });
      var th = ksTong(hs, KS.hs), tg = ksTong(gv, KS.gv);
      var link = location.origin + location.pathname + '#/khao-sat';
      box.innerHTML = '<h2>💬 Khảo sát ý kiến</h2>' +
        '<div class="hq-link"><span>Gửi link này cho học sinh / giáo viên:</span><code>' + h(link) + '</code><button type="button" class="btn btn-sm" id="hq-cp">Chép link</button></div>' +
        '<h3>Học sinh · ' + hs.length + ' phiếu</h3>' + th.map(ksBar).join('') +
        '<h3>Giáo viên · ' + gv.length + ' phiếu</h3>' + tg.map(ksBar).join('') +
        '<div class="hq-key"><span><i style="background:#C4564B"></i>1 Hoàn toàn không đồng ý</span><span><i style="background:#E0937A"></i>2</span><span><i style="background:#D9D2C3"></i>3 Phân vân</span><span><i style="background:#7DB58F"></i>4</span><span><i style="background:#3F8C62"></i>5 Hoàn toàn đồng ý</span></div>' +
        (function () { var yk = hs.concat(gv).filter(function (r) { return r.y_kien && r.y_kien.trim(); }).slice(0, 12); return yk.length ? '<details class="hq-yk"><summary>Góp ý viết tay (' + yk.length + ')</summary><ul>' + yk.map(function (r) { return '<li><span class="chip">' + (r.vai_tro === 'hs' ? 'HS' : 'GV') + '</span> ' + h(r.y_kien) + '</li>'; }).join('') + '</ul></details>' : ''; })();
      KSR.th = th; KSR.tg = tg; KSR.nhs = hs.length; KSR.ngv = gv.length;
      $('#hq-cp').onclick = function () { navigator.clipboard.writeText(link).then(function () { toast('Đã chép link khảo sát', 'ok'); }, function () { toast(link, 'ok'); }); };
    }
    async function partC() {
      var box = $('#hq-c'), set = ids(), since = Date.now() - 30 * 864e5;
      var subs = data.subs.filter(function (s) { return set.has(s.userId) && s.at >= since; });
      var act = {}; subs.forEach(function (s) { act[s.userId] = 1; });
      var ac = subs.filter(function (s) { return s.verdict === 'AC'; }).length, cd = 0;
      try { if (DB.diagnoses) cd = (await DB.diagnoses(null)).filter(function (x) { return set.has(x.user_id) && new Date(x.created_at).getTime() >= since; }).length; } catch (e) { cd = 0; }
      USE = { hs: set.size, act: Object.keys(act).length, subs: subs.length, ac: ac, cd: cd };
      box.innerHTML = '<h2>⏱ Mức độ sử dụng (30 ngày qua)</h2><div class="ol-stats hq-st">' +
        '<div class="ol-st"><b>' + USE.act + '/' + USE.hs + '</b><span>học sinh có luyện tập</span></div>' +
        '<div class="ol-st"><b>' + USE.subs + '</b><span>lượt nộp bài</span></div>' +
        '<div class="ol-st ok"><b>' + (USE.subs ? pct(USE.ac / USE.subs) : '—') + '</b><span>lượt nộp đúng</span></div>' +
        '<div class="ol-st"><b>' + USE.cd + '</b><span>lần AI chẩn đoán lỗi</span></div></div>';
    }
    function para() {
      var lopT = $('#hq-lop').value ? 'lớp ' + (classes.find(function (c) { return c.id === $('#hq-lop').value; }) || {}).ten : 'các lớp thử nghiệm';
      var s = [];
      if (USE) s.push('Trong 30 ngày, ' + USE.act + '/' + USE.hs + ' học sinh ' + lopT + ' đã luyện tập trên Ôn Toán 10 với ' + USE.subs + ' lượt nộp bài' + (USE.subs ? ' (' + pct(USE.ac / USE.subs) + ' lượt đúng)' : '') + '.');
      if (R1) s.push('So sánh bài kiểm tra đầu vào và đầu ra của ' + R1.n + ' học sinh: điểm trung bình tăng từ ' + f2(R1.tb1) + ' lên ' + f2(R1.tb2) + ' (thang 10, thay đổi ' + (R1.md >= 0 ? '+' : '') + f2(R1.md) + ' điểm); ' + R1.up + '/' + R1.n + ' học sinh (' + pct(R1.up / R1.n) + ') có điểm đầu ra cao hơn đầu vào' + (R1.es !== null ? '; hệ số ảnh hưởng d = ' + f2(R1.es) : '') + '.');
      if (KSR && KSR.nhs) {
        var best = KSR.th.filter(function (t) { return t.n; }).sort(function (a, b) { return b.dong_y - a.dong_y; })[0], all = KSR.th.filter(function (t) { return t.n; });
        var tb = all.reduce(function (x, t) { return x + t.tb; }, 0) / (all.length || 1);
        s.push('Khảo sát ' + KSR.nhs + ' học sinh cho điểm đồng ý trung bình ' + f2(tb) + '/5' + (best ? '; ' + pct(best.dong_y) + ' học sinh đồng ý rằng “' + (function (t) { t = t.replace(/\.$/, ''); return /^Ôn Toán/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); })(best.text) + '”' : '') + '.');
      }
      if (KSR && KSR.ngv) { var g = KSR.tg.filter(function (t) { return t.n; }), tg = g.reduce(function (x, t) { return x + t.tb; }, 0) / (g.length || 1); s.push(KSR.ngv + ' giáo viên tham gia khảo sát, điểm đồng ý trung bình ' + f2(tg) + '/5.'); }
      return s.join(' ');
    }
    $('#hq-x1').onclick = async function () {
      if (!R1) { toast('Chọn hai cuộc thi có dữ liệu trước.', 'err'); return; }
      var rows = [['ma_hoc_sinh', 'diem_dau_vao', 'diem_dau_ra', 'chenh_lech']];
      for (var i = 0; i < R1.rows.length; i++) {
        var r = R1.rows[i], dg = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('on10-research-' + r.userId));
        rows.push(['HS-' + Array.from(new Uint8Array(dg)).slice(0, 4).map(function (n) { return n.toString(16).padStart(2, '0'); }).join(''), r.before.toFixed(2), r.after.toFixed(2), (r.after - r.before).toFixed(2)]);
      }
      rows.push([]); rows.push(['so_hoc_sinh', R1.n]); rows.push(['diem_tb_dau_vao', R1.tb1.toFixed(2)]); rows.push(['diem_tb_dau_ra', R1.tb2.toFixed(2)]); rows.push(['ti_le_tien_bo', (R1.up / R1.n * 100).toFixed(1) + '%']);
      if (R1.es !== null) rows.push(['cohen_d', R1.es.toFixed(2)]);
      dlCsv('on-toan-10-dau-vao-dau-ra.csv', rows);
    };
    $('#hq-x2').onclick = function () {
      if (!KSR || !(KSR.nhs + KSR.ngv)) { toast('Chưa có phiếu khảo sát nào.', 'err'); return; }
      var rows = [['doi_tuong', 'cau', 'noi_dung', 'so_phieu', 'diem_tb', 'ti_le_dong_y', 'muc_1', 'muc_2', 'muc_3', 'muc_4', 'muc_5']];
      [['HS', KSR.th], ['GV', KSR.tg]].forEach(function (g) { g[1].forEach(function (t, i) { rows.push([g[0], i + 1, t.text, t.n, t.n ? t.tb.toFixed(2) : '', t.n ? (t.dong_y * 100).toFixed(1) + '%' : ''].concat(t.dist)); }); });
      dlCsv('on-toan-10-khao-sat.csv', rows);
    };
    $('#hq-txt').onclick = function () {
      var t = para();
      if (!t) { toast('Chưa có số liệu để tóm tắt.', 'err'); return; }
      $('#hq-para').innerHTML = '<blockquote class="hq-q">' + h(t) + '</blockquote>';
      navigator.clipboard.writeText(t).then(function () { toast('Đã chép đoạn văn – dán vào báo cáo nhé', 'ok'); }, function () { toast('Bôi đen đoạn văn bên dưới để chép', 'ok'); });
    };
    ['#hq-pre', '#hq-post'].forEach(function (s) { $(s).onchange = partA; });
    $('#hq-lop').onchange = function () { partA(); partB(); partC(); };
    partA(); partB(); partC();
  }

  // ---------------- 📘 Lý thuyết theo dạng ----------------
  function khongDau(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase(); }
  var LT = {
    can: { ten: 'Căn bậc hai · Rút gọn biểu thức chứa căn',
      ct: ['$\\sqrt{A^2}=|A|$', '$\\sqrt{AB}=\\sqrt{A}\\cdot\\sqrt{B}$ với $A\\ge 0,\\ B\\ge 0$', '$\\sqrt{\\dfrac{A}{B}}=\\dfrac{\\sqrt{A}}{\\sqrt{B}}$ với $A\\ge 0,\\ B>0$', 'Đưa thừa số ra ngoài dấu căn: $\\sqrt{A^2B}=|A|\\sqrt{B}$ với $B\\ge 0$', 'Trục căn thức ở mẫu: $\\dfrac{1}{\\sqrt{a}-\\sqrt{b}}=\\dfrac{\\sqrt{a}+\\sqrt{b}}{a-b}$ với $a,b\\ge 0,\\ a\\ne b$', 'Hằng đẳng thức hay dùng: $x-1=(\\sqrt{x}-1)(\\sqrt{x}+1)$ với $x\\ge 0$'],
      pp: ['Tìm điều kiện xác định: biểu thức dưới căn $\\ge 0$, mẫu $\\ne 0$.', 'Phân tích tử và mẫu thành nhân tử (đặt nhân tử chung, hằng đẳng thức).', 'Quy đồng theo mẫu chung, cộng/trừ các phân thức.', 'Rút gọn, đối chiếu điều kiện rồi kết luận.'],
      vd: [['Tính $\\sqrt{12}+\\sqrt{27}-\\sqrt{48}$.', '$\\sqrt{12}=2\\sqrt3,\\ \\sqrt{27}=3\\sqrt3,\\ \\sqrt{48}=4\\sqrt3$.\nVậy biểu thức $=2\\sqrt3+3\\sqrt3-4\\sqrt3=\\sqrt3$.'],
           ['Rút gọn $A=\\dfrac{1}{\\sqrt{x}-1}-\\dfrac{1}{\\sqrt{x}+1}$ với $x\\ge 0,\\ x\\ne 1$.', 'Mẫu chung $(\\sqrt x-1)(\\sqrt x+1)=x-1$.\n$A=\\dfrac{(\\sqrt x+1)-(\\sqrt x-1)}{x-1}=\\dfrac{2}{x-1}$.']],
      loi: ['Viết $\\sqrt{a+b}=\\sqrt a+\\sqrt b$ (sai).', 'Quên giá trị tuyệt đối: $\\sqrt{A^2}=A$ chỉ đúng khi $A\\ge0$.', 'Quên điều kiện xác định hoặc quên đối chiếu điều kiện ở bước cuối.'] },
    viet: { ten: 'Hệ thức Vi-ét',
      ct: ['Phương trình $ax^2+bx+c=0\\ (a\\ne0)$ có hai nghiệm $x_1,x_2$ thì $x_1+x_2=-\\dfrac{b}{a}$ và $x_1x_2=\\dfrac{c}{a}$.', '$x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$', '$(x_1-x_2)^2=(x_1+x_2)^2-4x_1x_2$', '$\\dfrac{1}{x_1}+\\dfrac{1}{x_2}=\\dfrac{x_1+x_2}{x_1x_2}$', 'Nhẩm nghiệm: $a+b+c=0\\Rightarrow x_1=1,\\ x_2=\\dfrac ca$; $\\ a-b+c=0\\Rightarrow x_1=-1,\\ x_2=-\\dfrac ca$.', 'Hai số có tổng $S$, tích $P$ là nghiệm của $X^2-SX+P=0$ (cần $S^2\\ge 4P$).'],
      pp: ['Tìm điều kiện để phương trình có nghiệm: $\\Delta\\ge0$ (hai nghiệm phân biệt: $\\Delta>0$).', 'Viết hệ thức Vi-ét: tổng $S$, tích $P$.', 'Biến đổi biểu thức đề cho về $S$ và $P$.', 'Giải tìm tham số, đối chiếu với điều kiện ở bước 1.'],
      vd: [['Cho $x^2-5x+3=0$. Tính $x_1^2+x_2^2$.', '$\\Delta=25-12=13>0$ nên có hai nghiệm.\n$S=5,\\ P=3$.\n$x_1^2+x_2^2=S^2-2P=25-6=19$.'],
           ['Tìm $m$ để $x^2-2x+m=0$ có hai nghiệm thỏa $x_1^2+x_2^2=10$.', '$\\Delta\'=1-m\\ge0\\Leftrightarrow m\\le1$.\n$S=2,\\ P=m$ nên $S^2-2P=4-2m=10\\Leftrightarrow m=-3$.\n$m=-3$ thỏa $m\\le1$. Vậy $m=-3$.']],
      loi: ['Quên dấu trừ: $x_1+x_2=-\\dfrac ba$.', 'Không kiểm tra điều kiện có nghiệm $\\Delta\\ge0$.', 'Bình phương tổng nhầm thành tổng bình phương.'] },
    ptb2: { ten: 'Phương trình bậc hai',
      ct: ['$ax^2+bx+c=0\\ (a\\ne0)$, $\\ \\Delta=b^2-4ac$.', '$\\Delta>0$: hai nghiệm $x_{1,2}=\\dfrac{-b\\pm\\sqrt\\Delta}{2a}$ · $\\Delta=0$: nghiệm kép $x=-\\dfrac{b}{2a}$ · $\\Delta<0$: vô nghiệm.', 'Khi $b=2b\'$: $\\Delta\'=b\'^2-ac$, $\\ x_{1,2}=\\dfrac{-b\'\\pm\\sqrt{\\Delta\'}}{a}$.'],
      pp: ['Đưa phương trình về dạng $ax^2+bx+c=0$, xác định $a,b,c$ (chú ý dấu).', 'Thử nhẩm nghiệm ($a+b+c=0$ hoặc $a-b+c=0$) trước cho nhanh.', 'Tính $\\Delta$ (hoặc $\\Delta\'$), kết luận số nghiệm, tính nghiệm.'],
      vd: [['Giải $x^2-5x+6=0$.', '$\\Delta=25-24=1$.\n$x_1=\\dfrac{5+1}{2}=3,\\ x_2=\\dfrac{5-1}{2}=2$.'], ['Giải $2x^2+4x-6=0$.', '$a+b+c=2+4-6=0$ nên $x_1=1,\\ x_2=\\dfrac{c}{a}=-3$.']],
      loi: ['Tính $\\Delta$ sai dấu khi $c<0$ (VD: $-4ac$ với $c=-6$ là $+48$).', 'Quên chia cho $2a$.', 'Chưa đưa về vế phải bằng 0 đã xác định $a,b,c$.'] },
    he: { ten: 'Hệ phương trình bậc nhất hai ẩn',
      ct: ['Hệ $\\begin{cases}ax+by=c\\\\a\'x+b\'y=c\'\\end{cases}$ (hệ số khác 0):', '$\\dfrac{a}{a\'}\\ne\\dfrac{b}{b\'}$: nghiệm duy nhất · $\\dfrac{a}{a\'}=\\dfrac{b}{b\'}\\ne\\dfrac{c}{c\'}$: vô nghiệm · $\\dfrac{a}{a\'}=\\dfrac{b}{b\'}=\\dfrac{c}{c\'}$: vô số nghiệm.'],
      pp: ['Phương pháp cộng: nhân để hệ số một ẩn đối nhau (hoặc bằng nhau), rồi cộng (trừ) hai phương trình.', 'Phương pháp thế: rút một ẩn từ phương trình đơn giản, thế vào phương trình kia.', 'Tìm ẩn còn lại, thử lại vào cả hai phương trình.'],
      vd: [['Giải hệ $\\begin{cases}x+y=5\\\\2x-y=1\\end{cases}$.', 'Cộng hai phương trình: $3x=6\\Rightarrow x=2$.\nThay vào: $y=5-2=3$. Nghiệm $(x;y)=(2;3)$.'], ['Giải hệ $\\begin{cases}2x+3y=7\\\\x-y=1\\end{cases}$.', 'Từ phương trình 2: $x=y+1$.\nThế: $2(y+1)+3y=7\\Rightarrow 5y=5\\Rightarrow y=1$, $x=2$.']],
      loi: ['Nhân một vế mà quên nhân vế còn lại.', 'Trừ hai phương trình bị sai dấu.', 'Không thử lại nghiệm.'] },
    lap: { ten: 'Giải bài toán bằng cách lập phương trình / hệ phương trình',
      ct: ['Chuyển động: $s=v\\cdot t$ · xuôi dòng $v+v_{n}$, ngược dòng $v-v_{n}$.', 'Năng suất $=\\dfrac{\\text{khối lượng công việc}}{\\text{thời gian}}$; làm chung: $\\dfrac1x+\\dfrac1y=\\dfrac1t$.', 'Hình chữ nhật: chu vi $2(a+b)$, diện tích $ab$.'],
      pp: ['Chọn ẩn, ghi rõ đơn vị và điều kiện của ẩn.', 'Biểu diễn các đại lượng chưa biết theo ẩn.', 'Lập phương trình (hệ) từ dữ kiện còn lại.', 'Giải, đối chiếu điều kiện, loại nghiệm không thỏa, trả lời đủ câu hỏi.'],
      vd: [['Mảnh vườn hình chữ nhật có chu vi 34 m, diện tích 60 m². Tính chiều dài.', 'Gọi chiều dài là $x$ (m), $8{,}5<x<17$; chiều rộng $17-x$.\n$x(17-x)=60\\Leftrightarrow x^2-17x+60=0\\Leftrightarrow x=12$ hoặc $x=5$.\n$x=5$ loại (phải $>8{,}5$). Chiều dài 12 m, chiều rộng 5 m.']],
      loi: ['Quên đặt điều kiện cho ẩn nên không loại được nghiệm sai.', 'Nhầm đơn vị (phút – giờ, km – m).', 'Trả lời thiếu đại lượng đề hỏi.'] },
    ham: { ten: 'Hàm số $y=ax^2$ và đường thẳng',
      ct: ['Đồ thị $y=ax^2\\ (a\\ne0)$ là parabol đỉnh $O$, nhận $Oy$ làm trục đối xứng; $a>0$ quay lên, $a<0$ quay xuống.', 'Điểm $M(x_0;y_0)$ thuộc $(P)\\Leftrightarrow y_0=ax_0^2$.', 'Hoành độ giao điểm của $(P): y=ax^2$ và $(d): y=mx+n$ là nghiệm của $ax^2-mx-n=0$: $\\Delta>0$ cắt tại 2 điểm, $\\Delta=0$ tiếp xúc, $\\Delta<0$ không cắt.'],
      pp: ['Thay tọa độ điểm vào hàm số để tìm hệ số.', 'Lập phương trình hoành độ giao điểm, đưa về bậc hai.', 'Giải (hoặc dùng $\\Delta$, Vi-ét), rồi tính tung độ bằng cách thay vào $(P)$ hoặc $(d)$.'],
      vd: [['Tìm giao điểm của $(P): y=x^2$ và $(d): y=x+2$.', '$x^2=x+2\\Leftrightarrow x^2-x-2=0\\Leftrightarrow x=-1$ hoặc $x=2$.\nGiao điểm $(-1;1)$ và $(2;4)$.'], ['Tìm $a$ biết $(P): y=ax^2$ đi qua $A(2;-8)$.', '$-8=a\\cdot 2^2\\Rightarrow a=-2$.']],
      loi: ['Thay nhầm hoành độ và tung độ.', 'Tìm được hoành độ nhưng quên tính tung độ giao điểm.'] },
    tgnt: { ten: 'Tứ giác nội tiếp',
      ct: ['Tứ giác nội tiếp $\\Leftrightarrow$ tổng hai góc đối bằng $180^\\circ$.', 'Hai đỉnh kề nhau cùng nhìn cạnh nối hai đỉnh còn lại dưới hai góc bằng nhau.', 'Góc ngoài tại một đỉnh bằng góc trong của đỉnh đối diện.', 'Bốn đỉnh cách đều một điểm (tâm đường tròn).'],
      pp: ['Tìm các góc vuông hoặc góc bằng nhau có sẵn (đường cao, tiếp tuyến, góc nội tiếp chắn nửa đường tròn).', 'Chọn dấu hiệu phù hợp và chỉ rõ cặp góc dùng.'],
      vd: [['Tam giác $ABC$ nhọn có đường cao $BE, CF$. Chứng minh $BCEF$ nội tiếp.', '$\\widehat{BEC}=\\widehat{BFC}=90^\\circ$.\nHai đỉnh $E, F$ cùng nhìn $BC$ dưới góc vuông nên thuộc đường tròn đường kính $BC$. Vậy $BCEF$ nội tiếp.']],
      loi: ['Dùng cặp góc kề nhau thay vì đối nhau.', 'Không nêu rõ góc nào bằng góc nào.'] },
    dtron: { ten: 'Đường tròn · Góc với đường tròn',
      ct: ['Góc ở tâm bằng số đo cung bị chắn.', 'Góc nội tiếp bằng nửa số đo cung bị chắn; góc nội tiếp chắn nửa đường tròn bằng $90^\\circ$.', 'Góc tạo bởi tia tiếp tuyến và dây cung bằng nửa số đo cung bị chắn.', 'Tiếp tuyến vuông góc với bán kính tại tiếp điểm; hai tiếp tuyến cắt nhau tại $M$ thì $MA=MB$.', 'Độ dài đường tròn $C=2\\pi R$; cung $n^\\circ$: $l=\\dfrac{\\pi Rn}{180}$; diện tích hình tròn $\\pi R^2$; hình quạt $\\dfrac{\\pi R^2n}{360}$.'],
      pp: ['Xác định góc thuộc loại nào (ở tâm, nội tiếp, tiếp tuyến – dây) và cung bị chắn.', 'Dùng quan hệ góc – cung để tính hoặc chứng minh góc bằng nhau.'],
      vd: [['Góc nội tiếp chắn cung $100^\\circ$ có số đo bao nhiêu?', 'Bằng nửa cung bị chắn: $50^\\circ$.'], ['Đường tròn $R=6$ cm. Tính độ dài cung $60^\\circ$.', '$l=\\dfrac{\\pi\\cdot6\\cdot60}{180}=2\\pi\\approx6{,}28$ cm.']],
      loi: ['Nhầm góc nội tiếp với góc ở tâm (quên chia 2).', 'Nhầm công thức độ dài cung và diện tích hình quạt.'] },
    gtln: { ten: 'GTLN – GTNN · Bất đẳng thức',
      ct: ['$A^2\\ge0$ với mọi $A$; $\\ (x-a)^2+k\\ge k$, dấu "=" khi $x=a$.', 'Bất đẳng thức Cô-si: với $a,b\\ge0$: $a+b\\ge2\\sqrt{ab}$, dấu "=" khi $a=b$.'],
      pp: ['Biến đổi về dạng bình phương cộng hằng số, hoặc dùng Cô-si.', 'Chỉ ra giá trị của biến để dấu "=" xảy ra – bắt buộc phải có.'],
      vd: [['Tìm GTNN của $x^2-4x+7$.', '$x^2-4x+7=(x-2)^2+3\\ge3$, dấu "=" khi $x=2$. GTNN bằng 3.'], ['Với $x>0$, tìm GTNN của $x+\\dfrac4x$.', 'Cô-si: $x+\\dfrac4x\\ge2\\sqrt{4}=4$, dấu "=" khi $x=\\dfrac4x\\Leftrightarrow x=2$.']],
      loi: ['Không chỉ ra khi nào dấu "=" xảy ra.', 'Dùng Cô-si khi số hạng có thể âm.'] },
    bpt: { ten: 'Bất phương trình bậc nhất một ẩn',
      ct: ['Chuyển vế phải đổi dấu hạng tử.', 'Nhân (chia) hai vế với số dương: giữ chiều; với số âm: đổi chiều bất phương trình.'],
      pp: ['Chuyển các hạng tử chứa ẩn về một vế, số về vế kia.', 'Chia cho hệ số của ẩn, nhớ đổi chiều nếu hệ số âm.', 'Kết luận tập nghiệm.'],
      vd: [['Giải $3-2x>7$.', '$-2x>4\\Leftrightarrow x<-2$ (chia cho $-2$ nên đổi chiều).']],
      loi: ['Quên đổi chiều khi chia cho số âm.'] },
    ltg: { ten: 'Hệ thức lượng · Tỉ số lượng giác trong tam giác vuông',
      ct: ['$\\sin\\alpha=\\dfrac{\\text{đối}}{\\text{huyền}},\\ \\cos\\alpha=\\dfrac{\\text{kề}}{\\text{huyền}},\\ \\tan\\alpha=\\dfrac{\\text{đối}}{\\text{kề}}$.', 'Tam giác $ABC$ vuông tại $A$, đường cao $AH$: $AB^2=BC\\cdot BH$, $AH^2=BH\\cdot HC$, $AB\\cdot AC=BC\\cdot AH$.', 'Cạnh góc vuông = cạnh huyền × sin góc đối = cạnh huyền × cos góc kề.'],
      pp: ['Xác định tam giác vuông chứa đại lượng cần tìm và góc đã biết.', 'Chọn tỉ số lượng giác nối đại lượng đã biết với đại lượng cần tìm.', 'Tính, làm tròn theo yêu cầu đề.'],
      vd: [['Đứng cách chân cây 22 m (đo từ mắt), góc nâng nhìn ngọn cây là $35^\\circ$, mắt cao 1,6 m. Tính chiều cao cây.', 'Phần cây trên tầm mắt: $22\\cdot\\tan35^\\circ\\approx15{,}40$ m.\nChiều cao cây $\\approx15{,}40+1{,}6=17{,}0$ m.']],
      loi: ['Chọn nhầm sin/cos/tan.', 'Quên cộng chiều cao tầm mắt.', 'Máy tính để chế độ radian thay vì độ.'] }
  };
  function ltKey(dang) {
    var d = khongDau(dang);
    if (/viet|vi-et/.test(d)) return 'viet';
    if (/bat phuong trinh/.test(d)) return 'bpt';
    if (/lap (he )?phuong trinh|bai toan thuc te|lap he/.test(d)) return 'lap';
    if (/he phuong trinh|nghiem he/.test(d)) return 'he';
    if (/phuong trinh bac hai|cong thuc nghiem/.test(d)) return 'ptb2';
    if (/tu giac noi tiep/.test(d)) return 'tgnt';
    if (/duong tron|goc noi tiep|tiep tuyen|cung/.test(d)) return 'dtron';
    if (/gtln|gtnn|bat dang thuc|cuc tri|lon nhat|nho nhat/.test(d)) return 'gtln';
    if (/luong giac|tam giac vuong|he thuc luong/.test(d)) return 'ltg';
    if (/ham so|parabol|ax\u00b2|ax2|do thi/.test(d)) return 'ham';
    if (/\bcan\b/.test(d)) return 'can';
    return null;
  }
  function ltHtml(x) {
    return '<section class="card lt-sec"><h2>📌 Công thức cần nhớ</h2><ul class="lt-ct">' + x.ct.map(function (c) { return '<li>' + R.inline(c) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="card lt-sec"><h2>🧭 Phương pháp giải</h2><ol class="lt-pp">' + x.pp.map(function (c) { return '<li>' + R.inline(c) + '</li>'; }).join('') + '</ol></section>' +
      '<section class="card lt-sec"><h2>✍️ Ví dụ mẫu</h2>' + x.vd.map(function (v, i) { return '<div class="lt-vd"><div class="lt-vd-h">Ví dụ ' + (i + 1) + '</div><div class="statement">' + R.block(v[0]) + '</div><details' + (i ? '' : ' open') + '><summary>Lời giải</summary><div>' + R.block(v[1]) + '</div></details></div>'; }).join('') + '</section>' +
      '<section class="card lt-sec lt-loi"><h2>⚠️ Lỗi hay gặp</h2><ul>' + x.loi.map(function (c) { return '<li>' + R.inline(c) + '</li>'; }).join('') + '</ul></section>';
  }
  function ytEmbed(u) { var m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(u || ''); return m ? 'https://www.youtube-nocookie.com/embed/' + m[1] : ''; }
  async function ltList() { var m = {}; try { if (DB.theory) (await DB.theory()).forEach(function (t) { m[t.dang] = t; }); } catch (e) { /* */ } return m; }
  // viewTheoryList liệt kê dạng bài. viewTheory mở nội dung theo dạng. duaMount gắn bảng thi đua vào Xếp hạng.
  async function viewTheoryList() {
    var me = await DB.me(), ps = await olProblems(), cust = await ltList();
    var by = {}; ps.forEach(function (p) { if (p.dang && p.dang !== 'Chưa phân loại') (by[p.dang] = by[p.dang] || []).push(p); });
    var dangs = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
    var covered = {}; dangs.forEach(function (d) { var k = ltKey(d); if (k) covered[k] = 1; });
    Object.keys(LT).forEach(function (k) { if (!covered[k]) dangs.push('@' + k); });
    V.innerHTML = '<div class="page-head"><h1>Lý thuyết theo dạng</h1></div><p class="muted lead">Học công thức, phương pháp và ví dụ mẫu trước khi luyện – mỗi dạng một trang ngắn.</p>' + (me ? olTabs('ly-thuyet') : '') +
      '<div class="lt-grid">' + dangs.map(function (d, i) {
        var builtin = d.charAt(0) === '@', key = builtin ? d.slice(1) : ltKey(d), ten = builtin ? LT[key].ten : d, n = builtin ? 0 : by[d].length;
        var has = !builtin && cust[d] || key;
        return '<a class="lt-card' + (has ? '' : ' empty') + '" style="--i:' + (i % 12) + '" href="#/on-luyen/ly-thuyet/' + encodeURIComponent(builtin ? '@' + key : d) + '"><b>' + R.inline(ten) + '</b><span>' + (n ? n + ' bài luyện' : 'chưa có bài') + (cust[d] ? ' · GV soạn' : key ? '' : ' · chưa có lý thuyết') + (cust[d] && cust[d].video ? ' · 🎬' : '') + '</span></a>';
      }).join('') + '</div>';
  }
  async function viewTheory(raw) {
    var dang = decodeURIComponent(raw || ''), me = await DB.me(), builtin = dang.charAt(0) === '@';
    var key = builtin ? dang.slice(1) : ltKey(dang), x = key && LT[key], cust = builtin ? null : (await ltList())[dang];
    var ps = builtin ? [] : (await olProblems()).filter(function (p) { return p.dang === dang; });
    var ten = builtin ? (x ? x.ten : dang) : dang, nx = ps.find(function (p) { return !p.solved; }) || ps[0];
    var vid = cust && cust.video ? ytEmbed(cust.video) : '';
    V.innerHTML = '<div class="crumbs"><a href="#/on-luyen/ly-thuyet">Lý thuyết</a> / ' + R.inline(ten) + '</div>' +
      '<div class="page-head"><h1>' + R.inline(ten) + '</h1>' + (nx ? '<a class="btn btn-primary push" href="#/bai/' + h(nx.id) + '">Luyện dạng này (' + ps.length + ' bài) →</a>' : '') + '</div>' +
      (cust && cust.noi_dung ? '<section class="card lt-sec lt-gv"><div class="eyebrow">THẦY CÔ SOẠN</div><div class="statement">' + R.block(cust.noi_dung) + '</div></section>' : '') +
      (vid ? '<section class="card lt-sec"><h2>🎬 Video bài giảng</h2><div class="lt-vid"><iframe src="' + h(vid) + '" title="Video bài giảng" allowfullscreen loading="lazy"></iframe></div></section>' : cust && cust.video ? '<section class="card lt-sec"><a class="btn" href="' + h(cust.video) + '" target="_blank" rel="noopener">🎬 Xem video bài giảng</a></section>' : '') +
      (x ? ltHtml(x) : !cust ? '<div class="card ol-empty"><div class="ol-big">📘</div><h2>Chưa có lý thuyết cho dạng này</h2><p class="muted">' + (me && me.staff ? 'Bấm “Soạn lý thuyết” để thêm cho học sinh.' : 'Thầy cô sẽ bổ sung sớm.') + '</p></div>' : '') +
      (me && me.staff && !builtin && DB.saveTheory ? '<section class="card"><details' + (cust ? '' : '') + '><summary><b>✏️ Soạn lý thuyết cho dạng này</b> <span class="muted small">– hiện cho học sinh trường bạn, phía trên phần mặc định</span></summary>' +
        '<label class="lbl" for="lt-nd">Nội dung (công thức viết trong $...$, gạch đầu dòng bằng dấu -)</label><textarea id="lt-nd" class="input mono" rows="10" maxlength="30000">' + h(cust ? cust.noi_dung : '') + '</textarea>' +
        '<label class="lbl" for="lt-vd">Link video YouTube (không bắt buộc)</label><input id="lt-vd" class="input" placeholder="https://www.youtube.com/watch?v=..." value="' + h(cust ? cust.video : '') + '">' +
        '<div class="actions"><button type="button" class="btn btn-primary" id="lt-save">Lưu</button>' + (cust ? '<button type="button" class="btn btn-ghost" id="lt-del">Xoá phần đã soạn</button>' : '') + '</div></details></section>' : '');
    var sv = document.getElementById('lt-save');
    if (sv) sv.onclick = async function () { try { await DB.saveTheory(dang, $('#lt-nd').value, $('#lt-vd').value.trim()); toast('Đã lưu lý thuyết', 'ok'); viewTheory(raw); } catch (e) { toast(e.message, 'err'); } };
    var dl = document.getElementById('lt-del');
    if (dl) dl.onclick = async function () { if (!confirm('Xoá phần lý thuyết thầy cô đã soạn cho dạng này?')) return; try { await DB.saveTheory(dang, '', ''); toast('Đã xoá', 'ok'); viewTheory(raw); } catch (e) { toast(e.message, 'err'); } };
  }
  // nút "📘 Lý thuyết" trên trang bài
  new MutationObserver(function () {
    if (!/^#\/bai\/[A-Za-z0-9_-]+$/.test(location.hash)) return;
    var meta = V.querySelector('.problem .p-meta'); if (!meta || meta.querySelector('.lt-link')) return;
    var tag = meta.querySelector('.chip-tag'); if (!tag) return;
    var d = tag.textContent;
    var a = document.createElement('a'); a.className = 'chip lt-link'; a.href = '#/on-luyen/ly-thuyet/' + encodeURIComponent(d); a.textContent = '📘 Lý thuyết dạng này';
    meta.appendChild(a);
  }).observe(V, { childList: true, subtree: true });

  // ---------------- 🏆 Thi đua tuần ----------------
  var DUA = { kieu: 'lop', tuan: 0 };
  async function duaMount() {
    if (!(DB.mode === 'supabase' && DB.league) || V.querySelector('.dua')) return;
    var me = await DB.me(); if (!me || location.hash !== '#/xep-hang') return;
    var sec = document.createElement('section'); sec.className = 'card dua';
    var head = V.querySelector('.page-head'); V.insertBefore(sec, head ? head.nextSibling : V.firstChild);
    var org = I0org();
    async function draw() {
      sec.innerHTML = '<div class="dua-h"><h2>🏆 Thi đua tuần</h2><div class="dua-tg">' +
        '<button type="button" data-k="lop" class="' + (DUA.kieu === 'lop' ? 'on' : '') + '">Lớp</button><button type="button" data-k="truong" class="' + (DUA.kieu === 'truong' ? 'on' : '') + '">Trường</button></div>' +
        '<div class="dua-tg"><button type="button" data-t="0" class="' + (DUA.tuan === 0 ? 'on' : '') + '">Tuần này</button><button type="button" data-t="1" class="' + (DUA.tuan === 1 ? 'on' : '') + '">Tuần trước</button></div></div>' + hocSpin('Đang tải…');
      var r;
      try { r = await DB.league(DUA.tuan); } catch (e) { sec.innerHTML = '<h2>🏆 Thi đua tuần</h2>' + hocErr(e); return; }
      var rows = (r.lop || []).slice().sort(function (a, b) { return b.diem - a.diem || b.so_bai - a.so_bai; });
      if (DUA.kieu === 'truong') {
        var t = {};
        rows.forEach(function (x) { var o = t[x.to_chuc_id] || (t[x.to_chuc_id] = { truong: x.truong, to_chuc_id: x.to_chuc_id, si_so: 0, tham_gia: 0, so_bai: 0, so_lop: 0 }); o.si_so += +x.si_so; o.tham_gia += +x.tham_gia; o.so_bai += +x.so_bai; o.so_lop++; });
        rows = Object.keys(t).map(function (k) { var o = t[k]; o.diem = o.so_bai / Math.max(1, o.si_so); return o; }).sort(function (a, b) { return b.diem - a.diem || b.so_bai - a.so_bai; });
      }
      var tu = new Date(r.tu), den = new Date(new Date(r.den).getTime() - 1);
      var mine = function (x) { return DUA.kieu === 'lop' ? me.lopId && x.lop_id === me.lopId : org && x.to_chuc_id === org; };
      sec.innerHTML = sec.innerHTML.replace(/<div class="hoc-wait">[\s\S]*$/, '') +
        '<p class="muted small">' + dmyFull(tu) + ' – ' + dmyFull(den) + ' · Điểm = số bài khác nhau làm đúng trong tuần ÷ sĩ số ' + (DUA.kieu === 'lop' ? 'lớp' : 'trường') + '. Lớp dưới 3 học sinh không xếp hạng.</p>' +
        (rows.length ? '<div class="table-wrap"><table class="tbl dua-t"><thead><tr><th class="c-rank">Hạng</th><th>' + (DUA.kieu === 'lop' ? 'Lớp' : 'Trường') + '</th><th class="num">Sĩ số</th><th class="num">Tham gia</th><th class="num">Bài đúng</th><th class="num">Điểm/HS</th></tr></thead><tbody>' +
          rows.slice(0, 20).map(function (x, i) {
            return '<tr class="' + (mine(x) ? 'row-me' : '') + '"><td class="c-rank"><span class="rank rank-' + (i < 3 ? i + 1 : 'n') + '">' + (i + 1) + '</span></td><td><b>' + h(DUA.kieu === 'lop' ? x.lop : x.truong) + '</b>' + (DUA.kieu === 'lop' ? '<span class="muted small"> · ' + h(x.truong) + '</span>' : '<span class="muted small"> · ' + x.so_lop + ' lớp</span>') + (mine(x) ? ' <span class="chip chip-tag">' + (DUA.kieu === 'lop' ? 'Lớp bạn' : 'Trường bạn') + '</span>' : '') + '</td>' +
              '<td class="num mono">' + x.si_so + '</td><td class="num mono">' + x.tham_gia + '</td><td class="num mono">' + x.so_bai + '</td><td class="num mono big-num">' + f2(+x.diem) + '</td></tr>';
          }).join('') + '</tbody></table></div>' + (rows[0] && +rows[0].so_bai > 0 ? '<p class="dua-top">' + (DUA.tuan ? '👑 Vô địch tuần trước: ' : '🔥 Đang dẫn đầu: ') + '<b>' + h(DUA.kieu === 'lop' ? rows[0].lop + ' (' + rows[0].truong + ')' : rows[0].truong) + '</b></p>' : '')
          : '<p class="muted">Chưa có lớp nào đủ 3 học sinh.</p>');
      sec.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { DUA.kieu = b.getAttribute('data-k'); draw(); }; });
      sec.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { DUA.tuan = +b.getAttribute('data-t'); draw(); }; });
    }
    draw();
  }
  function dmyFull(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function I0org() { try { var o = DB._internal.getData().org; return o && o.id; } catch (e) { return null; } }

  PG.ol.re = /^#\/on-luyen(\/(loi-sai|thi-thu|lo-trinh|du-doan|ly-thuyet)(\/.*)?)?$/;
  ROUTES.splice(1, 0,
    [/^#\/khao-sat$/, viewSurvey, 'Khảo sát'],
    [/^#\/giao-vien\/hieu-qua$/, viewEffect, 'Hiệu quả'],
    [/^#\/on-luyen\/ly-thuyet$/, viewTheoryList, 'Lý thuyết'],
    [/^#\/on-luyen\/ly-thuyet\/(.+)$/, viewTheory, 'Lý thuyết']);
  TIPS.web.push(['Lý thuyết', 'Bí một dạng bài? Bấm “📘 Lý thuyết dạng này” trên trang bài để xem công thức và ví dụ mẫu.']);
  TIPS.web.push(['Thi đua tuần', 'Vào Xếp hạng để xem lớp và trường nào đang dẫn đầu tuần này!']);


  // ======================================================================
  // 👀 GIÁM SÁT CHỐNG DÙNG AI / GIAN LẬN
  // Khi thi (cuộc thi, thi thử): ghi lại rời trang / chuyển tab, dán đáp án, sao chép đề, thoát toàn màn hình.
  // Khi luyện bài: chặn sao chép đề và dán đáp án.
  // Giáo viên xem số lần ở bảng xếp hạng cuộc thi.
  // ======================================================================
  var GS = { ctx: null, exam: false, away: 0, awayAt: 0, dem: { roi_trang: 0, dan: 0, sao_chep: 0, thoat_toan_man_hinh: 0 }, hello: {} };
  var GS_NAME = { roi_trang: 'rời trang', dan: 'dán', sao_chep: 'sao chép đề', thoat_toan_man_hinh: 'thoát toàn màn hình' };
  // @30 Giám sát khi làm bài
  // gsCtx xác định trang và lượt làm bài. gsBind đặt lại bộ đếm khi ngữ cảnh đổi.
  // gsLog ghi nhận sự kiện để giáo viên xem xét. Một lần chuyển tab tự nó chưa chứng minh gian lận.
  function gsCtx() {
    var hh = location.hash || '', m;
    if ((m = /^#\/cuoc-thi\/([A-Za-z0-9_-]+)\/lam$/.exec(hh))) return { k: 'ct:' + m[1], exam: true };
    if (/^#\/on-luyen\/thi-thu\/lam/.test(hh)) return { k: 'tt:thithu', exam: true };
    if ((m = /^#\/bai\/([A-Za-z0-9_-]+)$/.exec(hh))) return { k: 'bai:' + m[1], exam: false };
    return null;
  }
  function gsLog(loai, giay) {
    if (!GS.ctx) return;
    GS.dem[loai] = (GS.dem[loai] || 0) + 1;
    if (DB.mode === 'supabase' && DB.gsLog) DB.gsLog(GS.ctx, loai, giay || 0).catch(function () { /* mất mạng: bỏ qua */ });
    gsBadge();
  }
  function gsBadge() {
    if (!GS.exam) return;
    var bar = V.querySelector('.take-bar, .ex-b2');
    var el = document.getElementById('gs-chip');
    var n = GS.dem.roi_trang + GS.dem.dan + GS.dem.sao_chep + GS.dem.thoat_toan_man_hinh;
    if (!el && bar) { el = document.createElement('span'); el.id = 'gs-chip'; bar.appendChild(el); }
    if (!el) return;
    el.className = 'gs-chip' + (n ? ' warn' : '');
    el.title = 'Thầy cô sẽ thấy các lần rời trang, dán đáp án, sao chép đề';
    el.innerHTML = n ? '👀 Đã ghi nhận: ' + ['roi_trang', 'dan', 'sao_chep', 'thoat_toan_man_hinh'].filter(function (k) { return GS.dem[k]; }).map(function (k) { return GS_NAME[k] + ' ' + GS.dem[k] + ' lần'; }).join(' · ')
      : '👀 Đang giám sát';
  }
  function gsWarn(text) {
    var old = document.getElementById('gs-warn'); if (old) old.remove();
    var d = document.createElement('div');
    d.id = 'gs-warn'; d.className = 'gs-warn'; d.setAttribute('role', 'alert');
    d.innerHTML = '<span aria-hidden="true">⚠️</span><div>' + text + '</div><button type="button" class="btn btn-sm">Đã hiểu</button>';
    d.querySelector('button').onclick = function () { d.remove(); };
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.remove(); }, 9000);
  }
  // ---- rời trang / chuyển tab / mở ứng dụng khác ----
  function gsAwayStart() { if (!GS.exam || GS.awayAt) return; GS.awayAt = Date.now(); }
  function gsAwayEnd() {
    if (!GS.exam || !GS.awayAt) return;
    var s = Math.round((Date.now() - GS.awayAt) / 1000); GS.awayAt = 0;
    if (s < 2) return;                      // chạm nhầm thanh thông báo… bỏ qua
    gsLog('roi_trang', s);
    gsWarn('Bạn vừa rời khỏi trang thi <b>' + s + ' giây</b> (lần thứ ' + GS.dem.roi_trang + '). Việc chuyển tab, mở ứng dụng khác hay dùng AI để giải đều được <b>ghi lại và báo cho thầy cô</b>.');
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) gsAwayStart(); else gsAwayEnd(); });
  window.addEventListener('blur', function () { setTimeout(function () { if (!document.hasFocus()) gsAwayStart(); }, 300); });
  window.addEventListener('focus', gsAwayEnd);
  // ---- sao chép đề ----
  function gsCopy(e) {
    if (!GS.ctx) return;
    var t = e.target && e.target.closest ? e.target : null;
    var sel = String(window.getSelection ? window.getSelection() : '');
    var inAns = t && t.closest && t.closest('input, textarea');
    if (inAns && !GS.exam) return;
    if (!sel && !inAns) return;
    e.preventDefault();
    try { e.clipboardData.setData('text/plain', 'Đề bài trên Ôn Toán 10 – hãy tự giải nhé 💪'); } catch (er) { /* */ }
    gsLog('sao_chep', 0);
    toast(GS.exam ? 'Không sao chép được đề thi – lần này đã được ghi lại.' : 'Đề bài không sao chép được – hãy tự giải nhé 💪', 'err');
  }
  document.addEventListener('copy', gsCopy, true);
  document.addEventListener('cut', gsCopy, true);
  document.addEventListener('contextmenu', function (e) {
    if (GS.ctx && e.target.closest && e.target.closest('.statement, .problem, .opts, .tf-wrap, .ex-q')) e.preventDefault();
  }, true);
  document.addEventListener('dragstart', function (e) {
    if (GS.ctx && e.target.closest && e.target.closest('.statement, .problem')) e.preventDefault();
  }, true);
  // ---- dán đáp án ----
  document.addEventListener('paste', function (e) {
    if (!GS.ctx) return;
    var t = e.target;
    if (!(t && t.matches && t.matches('#t-ans, #ans, .ex-in, #sd-ans, .tt-in, .ans-big, .tl-txt'))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    gsLog('dan', 0);
    if (GS.exam) gsWarn('Không được <b>dán</b> đáp án vào bài thi – hãy tự gõ. Lần dán này đã được <b>ghi lại</b>.');
    else toast('Không dán đáp án được – hãy tự gõ kết quả bạn giải ra nhé.', 'err');
  }, true);
  // ---- toàn màn hình ----
  document.addEventListener('fullscreenchange', function () {
    if (!document.fullscreenElement && GS.exam && GS.fs) { GS.fs = false; gsLog('thoat_toan_man_hinh', 0); gsFsBtn(); }
  });
  function gsFs() {
    var el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().then(function () { GS.fs = true; gsFsBtn(); }).catch(function () { /* trình duyệt không cho */ });
  }
  function gsFsBtn() {
    var bar = V.querySelector('.take-bar, .ex-b2');
    if (!bar || !document.documentElement.requestFullscreen) return;
    var b = document.getElementById('gs-fs');
    if (document.fullscreenElement) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'gs-fs'; b.className = 'btn btn-sm gs-fs'; b.textContent = '⛶ Toàn màn hình'; b.onclick = gsFs; bar.appendChild(b); }
  }
  // ---- thông báo đầu giờ thi ----
  function gsHello() {
    if (GS.hello[GS.ctx]) return;
    GS.hello[GS.ctx] = 1;
    var d = document.createElement('div');
    d.className = 'gs-modal'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'gs-h');
    d.innerHTML = '<div class="gs-box"><div class="gs-ico" aria-hidden="true">👀</div><h2 id="gs-h">Bài thi có giám sát</h2>' +
      '<p>Để kết quả công bằng, trong lúc làm bài web sẽ <b>ghi lại và báo cho thầy cô</b> khi bạn:</p>' +
      '<ul><li>Chuyển sang tab khác, mở ứng dụng khác (kể cả ứng dụng AI, máy giải toán)</li><li>Dán đáp án vào ô trả lời</li><li>Sao chép đề bài</li><li>Thoát chế độ toàn màn hình</li></ul>' +
      '<p class="muted small">Muốn tính toán thì dùng <b>Máy tính</b> và <b>Giấy nháp</b> có sẵn ở góc phải – không bị tính là rời trang.</p>' +
      '<div class="actions">' + (document.documentElement.requestFullscreen ? '<button type="button" class="btn btn-primary" id="gs-go-fs">⛶ Vào toàn màn hình & làm bài</button>' : '') +
      '<button type="button" class="btn" id="gs-go">Tôi hiểu, làm bài</button></div></div>';
    document.body.appendChild(d);
    var close = function () { d.remove(); gsBadge(); gsFsBtn(); };
    var f = d.querySelector('#gs-go-fs');
    if (f) { f.onclick = function () { gsFs(); close(); }; setTimeout(function () { f.focus(); }, 50); }
    d.querySelector('#gs-go').onclick = close;
  }
  // ---- gắn theo trang ----
  function gsWatermark(on) {
    var me = typeof CUR_ME !== 'undefined' ? CUR_ME : null;
    V.querySelectorAll('.problem, .ex-q, .statement').forEach(function (el) {
      if (!on || !me) { el.style.backgroundImage = ''; return; }
      if (el.dataset.wm) return;
      el.dataset.wm = '1';
      var txt = (me.name || '') + ' · ' + (me.username || '');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="160"><text x="10" y="100" transform="rotate(-18 150 80)" font-family="sans-serif" font-size="15" fill="rgba(14,26,46,0.06)">' + h(txt) + '</text></svg>';
      el.style.backgroundImage = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")';
    });
  }
  function gsBind() {
    var c = gsCtx();
    var k = c && c.k;
    if (k !== GS.ctx) {
      GS.ctx = k; GS.exam = !!(c && c.exam); GS.awayAt = 0;
      GS.dem = { roi_trang: 0, dan: 0, sao_chep: 0, thoat_toan_man_hinh: 0 };
      document.body.classList.toggle('gs-on', !!k);
      document.body.classList.toggle('gs-exam', GS.exam);
      if (!k && document.fullscreenElement && GS.fs) { GS.fs = false; try { document.exitFullscreen(); } catch (e) { /* */ } }
    }
    if (!k) return;
    if (GS.exam) {
      var me = typeof CUR_ME !== 'undefined' ? CUR_ME : null;
      if (V.querySelector('.take-bar, .ex-bar') && !(me && me.staff)) gsHello();
      gsBadge(); gsFsBtn(); gsWatermark(true);
    }
  }
  new MutationObserver(function () { gsBind(); }).observe(V, { childList: true });
  window.addEventListener('hashchange', function () { setTimeout(gsBind, 0); });

  // ---- giáo viên: cột giám sát trong bảng xếp hạng cuộc thi ----
  new MutationObserver(function () {
    var m = /^#\/cuoc-thi\/([A-Za-z0-9_-]+)$/.exec(location.hash || '');
    if (!m || !DB.gsList || DB.mode !== 'supabase') return;
    var me = typeof CUR_ME !== 'undefined' ? CUR_ME : null;
    if (!me || !me.staff) return;
    var tbl = V.querySelector('.card.flush .tbl');
    if (!tbl || tbl.dataset.gs) return;
    tbl.dataset.gs = '1';
    DB.gsList('ct:' + m[1]).then(function (rows) {
      var map = {}; (rows || []).forEach(function (r) { map[r.user_id] = r; });
      var th = document.createElement('th'); th.textContent = '👀 Giám sát'; th.title = 'Số lần rời trang / dán đáp án / sao chép đề / thoát toàn màn hình khi thi';
      var hr = tbl.querySelector('thead tr'); if (hr) hr.appendChild(th);
      tbl.querySelectorAll('tbody tr').forEach(function (tr) {
        var td = document.createElement('td');
        var a = tr.querySelector('[href^="#/ho-so/"], a[data-u], .rk-who a');
        var uid = a ? (a.getAttribute('href') || '').split('/').pop() : '';
        var r = map[uid];
        if (tr.querySelector('.empty')) return;
        if (!r) td.innerHTML = '<span class="gs-ok">✓ Sạch</span>';
        else {
          var parts = [];
          if (r.roi_trang) parts.push('rời trang ' + r.roi_trang + ' lần (' + fmtSecs(r.giay_roi) + ')');
          if (r.dan) parts.push('dán ' + r.dan + ' lần');
          if (r.sao_chep) parts.push('chép đề ' + r.sao_chep + ' lần');
          if (r.thoat) parts.push('thoát toàn MH ' + r.thoat + ' lần');
          var nang = r.dan > 0 || r.roi_trang >= 3 || r.giay_roi >= 60;
          td.innerHTML = '<span class="gs-flag' + (nang ? ' hi' : '') + '">' + (nang ? '⚠️ ' : '') + h(parts.join(' · ')) + '</span>';
        }
        tr.appendChild(td);
      });
    }).catch(function () { tbl.dataset.gs = ''; });
  }).observe(V, { childList: true, subtree: true });


  // ======================================================================
  // ✍️ BÀI TỰ LUẬN: chụp ảnh bài làm hoặc viết trên bảng vẽ → AI chấm thang 10 → giáo viên xem / chấm lại
  // ======================================================================
  // @31 Nộp và chấm lại bài tự luận
  // Bắt đầu ở tlWidget để theo dõi thao tác nộp. tlShrink nén ảnh, tlBoard quản lý trang vẽ,
  // tlResHtml trình bày kết quả, tlHistory liệt kê các lần nộp. Các giới hạn ảnh nằm ở TL_MAX và TL_PX.
  var TL_MAX = 4, TL_PX = 1400, TLC = {};
  function tlAvail() { return DB.mode === 'supabase' && typeof DB.chamTuLuan === 'function'; }
  function tlFmt(d) { return d === null || d === undefined || d === '' ? '—' : String(Math.round(+d * 100) / 100).replace('.', ','); }
  function tlLv(d) { return d >= 8 ? 'good' : d >= 5 ? 'mid' : 'weak'; }
  function tlDiem(t) { return t.diem_gv !== null && t.diem_gv !== undefined ? +t.diem_gv : t.diem !== null && t.diem !== undefined ? +t.diem : null; }
  function tlReadFile(f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; r.readAsDataURL(f); }); }
  function tlShrink(src) {
    return new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, TL_PX / Math.max(im.naturalWidth, im.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.74));
      };
      im.onerror = function () { no(new Error('Không đọc được ảnh (thử chụp lại hoặc dùng ảnh JPG/PNG).')); };
      im.src = src;
    });
  }

  // ---- bảng vẽ nhiều trang ----
  var TLB_W = 1200, TLB_H = 1100;
  var TLB_COL = [['#1B2333', 'Đen'], ['#2357C9', 'Xanh'], ['#D23B3B', 'Đỏ']];
  // Bảng vẽ này tạo ảnh để gửi chấm. Giấy nháp riêng của học sinh được quản lý bởi On10Nhap ở cuối tệp.
  function tlBoard(host, st) {
    var tool = 'pen', color = 0, size = 1, sizes = [2.5, 4, 7], hist = [], drawing = null, scale = 1, dpr = 1, pid = null;
    host.innerHTML =
      '<div class="tlb-bar">' +
        '<span class="tlb-g"><button type="button" class="tlb-t on" data-t="pen" title="Bút">✏️</button><button type="button" class="tlb-t" data-t="line" title="Kẻ thẳng">📏</button><button type="button" class="tlb-t" data-t="er" title="Tẩy (xoá nét)">🧽</button></span>' +
        '<span class="tlb-g">' + TLB_COL.map(function (c, i) { return '<button type="button" class="tlb-c' + (i ? '' : ' on') + '" data-c="' + i + '" title="' + c[1] + '" style="--c:' + c[0] + '"></button>'; }).join('') + '</span>' +
        '<span class="tlb-g">' + sizes.map(function (s, i) { return '<button type="button" class="tlb-s' + (i === 1 ? ' on' : '') + '" data-s="' + i + '" title="Nét ' + ['mảnh', 'vừa', 'đậm'][i] + '"><i style="width:' + (s + 3) + 'px;height:' + (s + 3) + 'px"></i></button>'; }).join('') + '</span>' +
        '<span class="tlb-g"><button type="button" class="tlb-t" data-a="undo" title="Hoàn tác">↶</button><button type="button" class="tlb-t" data-a="clr" title="Xoá trang">🗑</button></span>' +
        '<span class="tlb-g tlb-pg"><button type="button" class="tlb-t" data-a="prev" aria-label="Trang trước">‹</button><b class="tlb-pn"></b><button type="button" class="tlb-t" data-a="next" aria-label="Trang sau / thêm trang">›</button></span>' +
      '</div>' +
      '<div class="tlb-wrap"><canvas class="tlb-cv" aria-label="Bảng vẽ: viết lời giải từng bước"></canvas></div>' +
      '<p class="muted small">Viết lời giải <b>từng bước</b> như trên giấy (dùng bút cảm ứng, ngón tay hoặc chuột). Hết chỗ thì bấm › để sang trang mới (tối đa ' + TL_MAX + ' trang).</p>';
    var cv = host.querySelector('canvas'), ctx = cv.getContext('2d'), wrap = host.querySelector('.tlb-wrap');
    function page() { return st.pages[st.cur]; }
    function fit() {
      var w = wrap.clientWidth || 600;
      scale = w / TLB_W; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(TLB_H * scale * dpr);
      cv.style.width = w + 'px'; cv.style.height = Math.round(TLB_H * scale) + 'px';
      draw();
    }
    function line(c, s) {
      var p = s.p, n = p.length / 2;
      c.strokeStyle = s.c; c.fillStyle = s.c; c.lineWidth = s.w; c.lineCap = 'round'; c.lineJoin = 'round';
      if (n === 1) { c.beginPath(); c.arc(p[0], p[1], s.w / 2, 0, 7); c.fill(); return; }
      c.beginPath(); c.moveTo(p[0], p[1]);
      if (s.t === 'line') { c.lineTo(p[2], p[3]); c.stroke(); return; }
      for (var i = 1; i < n - 1; i++) { var mx = (p[i * 2] + p[i * 2 + 2]) / 2, my = (p[i * 2 + 1] + p[i * 2 + 3]) / 2; c.quadraticCurveTo(p[i * 2], p[i * 2 + 1], mx, my); }
      c.lineTo(p[(n - 1) * 2], p[(n - 1) * 2 + 1]); c.stroke();
    }
    function paper(c) {
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, TLB_W, TLB_H);
      c.strokeStyle = 'rgba(70,110,190,.16)'; c.lineWidth = 1;
      for (var y = 60; y < TLB_H; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(TLB_W, y); c.stroke(); }
    }
    function draw() {
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      paper(ctx);
      page().forEach(function (s) { line(ctx, s); });
      if (drawing) line(ctx, drawing);
      host.querySelector('.tlb-pn').textContent = 'Trang ' + (st.cur + 1) + '/' + st.pages.length;
      host.querySelector('[data-a="next"]').textContent = st.cur < st.pages.length - 1 ? '›' : '+';
    }
    function pt(e) { var r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / scale * 10) / 10, Math.round((e.clientY - r.top) / scale * 10) / 10]; }
    function erase(x, y) {
      var ss = page(), hit = false;
      for (var i = ss.length - 1; i >= 0; i--) {
        var p = ss[i].p, n = p.length / 2, near = false;
        for (var j = 0; j < n && !near; j++) {
          var x0 = p[j * 2], y0 = p[j * 2 + 1], x1 = j < n - 1 ? p[j * 2 + 2] : x0, y1 = j < n - 1 ? p[j * 2 + 3] : y0;
          var dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l)) : 0;
          if (Math.hypot(x0 + t * dx - x, y0 + t * dy - y) < 14 + ss[i].w / 2) near = true;
        }
        if (near) { hist.push({ del: ss.splice(i, 1)[0], at: i, pg: st.cur }); hit = true; }
      }
      if (hit) { draw(); st.changed && st.changed(); }
    }
    cv.addEventListener('pointerdown', function (e) {
      if (pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (er) { /* */ }
      var q = pt(e);
      if (tool === 'er') { erase(q[0], q[1]); return; }
      drawing = { t: tool, c: TLB_COL[color][0], w: sizes[size] * (e.pointerType === 'pen' && e.pressure > 0 ? 0.6 + e.pressure * 0.8 : 1), p: tool === 'line' ? [q[0], q[1], q[0], q[1]] : q };
      draw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      e.preventDefault();
      if (tool === 'er') { var q0 = pt(e); erase(q0[0], q0[1]); return; }
      if (!drawing) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
      if (drawing.t === 'line') { var q1 = pt(e); drawing.p[2] = q1[0]; drawing.p[3] = q1[1]; }
      else evs.forEach(function (ev) { var q = pt(ev), n = drawing.p.length; if (Math.hypot(q[0] - drawing.p[n - 2], q[1] - drawing.p[n - 1]) >= 1.5) drawing.p.push(q[0], q[1]); });
      draw();
    });
    function up(e) {
      if (e.pointerId !== pid) return;
      pid = null;
      if (drawing) { if (drawing.t === 'line' && Math.hypot(drawing.p[2] - drawing.p[0], drawing.p[3] - drawing.p[1]) < 3) drawing.p = drawing.p.slice(0, 2); page().push(drawing); hist.push({ add: drawing, pg: st.cur }); st.changed && st.changed(); }
      drawing = null; draw();
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    host.querySelector('.tlb-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { tool = b.dataset.t; host.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      if (b.dataset.c) { color = +b.dataset.c; if (tool === 'er') tool = 'pen'; host.querySelectorAll('[data-c]').forEach(function (x) { x.classList.toggle('on', x === b); }); host.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x.dataset.t === tool); }); return; }
      if (b.dataset.s) { size = +b.dataset.s; host.querySelectorAll('[data-s]').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      var a = b.dataset.a;
      if (a === 'undo') {
        var hh = hist.pop(); if (!hh) return;
        var ss = st.pages[hh.pg];
        if (hh.add) { var i = ss.lastIndexOf(hh.add); if (i >= 0) ss.splice(i, 1); }
        else if (hh.del) ss.splice(Math.min(hh.at, ss.length), 0, hh.del);
        else if (hh.clr) hh.clr.forEach(function (x) { ss.push(x); });
        st.cur = hh.pg; draw(); st.changed && st.changed();
      } else if (a === 'clr') {
        if (!page().length || !confirm('Xoá hết nét trên trang này?')) return;
        hist.push({ clr: page().slice(), pg: st.cur }); page().length = 0; draw(); st.changed && st.changed();
      } else if (a === 'prev') { if (st.cur > 0) { st.cur--; draw(); } }
      else if (a === 'next') {
        if (st.cur < st.pages.length - 1) st.cur++;
        else { if (!page().length) { toast('Trang này còn trống.', 'err'); return; } if (st.pages.length >= TL_MAX) { toast('Tối đa ' + TL_MAX + ' trang.', 'err'); return; } st.pages.push([]); st.cur = st.pages.length - 1; }
        draw();
      }
    });
    if (window.ResizeObserver) new ResizeObserver(function () { if (document.body.contains(cv)) fit(); }).observe(wrap);
    fit();
    return {
      images: function () {
        return st.pages.filter(function (p) { return p.length; }).map(function (p) {
          var c = document.createElement('canvas'); c.width = TLB_W; c.height = TLB_H;
          var x = c.getContext('2d'); paper(x); p.forEach(function (s) { line(x, s); });
          return c.toDataURL('image/jpeg', 0.8);
        });
      }
    };
  }

  // ---- kết quả chấm ----
  var TL_DG = { dung: ['✓', 'ok', 'Đúng'], sai: ['✗', 'bad', 'Sai'], thieu: ['…', 'mid', 'Thiếu'], chua_ro: ['?', 'mid', 'Chưa rõ'] };
  function tlResHtml(t) {
    var k = t.ket_qua || t, d = tlDiem(t.ket_qua ? t : { diem: k.diem });
    if (t.diem_gv !== undefined && t.diem_gv !== null) d = +t.diem_gv;
    var steps = Array.isArray(k.cac_buoc) ? k.cac_buoc : [];
    return '<div class="tl-res">' +
      '<div class="tl-score ' + tlLv(d || 0) + '"><b>' + tlFmt(d) + '</b><span>/10</span></div>' +
      '<div class="tl-sum"><b>' + (k.doc_duoc === false ? 'AI chưa đọc được bài làm' : k.dung_bai === false ? 'Bài làm không khớp với đề này' : (d >= 7 ? '🎉 Đạt' : 'Chưa đạt (cần từ 7 điểm)')) + '</b>' +
        (t.diem_gv !== undefined && t.diem_gv !== null ? '<span class="chip chip-ac">Thầy cô đã chấm lại' + (t.diem !== null && t.diem !== undefined ? ' · AI: ' + tlFmt(t.diem) : '') + '</span>' : '<span class="muted small">Điểm do AI chấm – thầy cô có thể chấm lại</span>') +
        (k.nhan_xet ? '<p>' + R.inline(k.nhan_xet) + '</p>' : '') + '</div></div>' +
      (t.nhan_xet_gv ? '<div class="tl-gvnote"><b>💬 Nhận xét của thầy cô</b><p>' + h(t.nhan_xet_gv) + '</p></div>' : '') +
      (steps.length ? '<ol class="tl-steps">' + steps.map(function (s) {
        var g = TL_DG[s.danh_gia] || TL_DG.chua_ro;
        return '<li class="' + g[1] + '"><span class="tl-ic" title="' + g[2] + '">' + g[0] + '</span><div><div class="tl-st">' + R.inline(String(s.noi_dung || '')) + '</div>' + (s.nhan_xet ? '<small>' + R.inline(String(s.nhan_xet)) + '</small>' : '') + '</div>' +
          '<b class="tl-pt">' + tlFmt(s.diem_dat) + '/' + tlFmt(s.diem_toi_da) + '</b></li>';
      }).join('') + '</ol>' : '') +
      (Array.isArray(k.buoc_thieu) && k.buoc_thieu.length ? '<div class="tl-miss"><b>Còn thiếu</b><ul>' + k.buoc_thieu.map(function (x) { return '<li>' + R.inline(String(x)) + '</li>'; }).join('') + '</ul></div>' : '') +
      (k.uu_diem || k.can_sua ? '<div class="tl-2">' + (k.uu_diem ? '<div><b>👍 Làm tốt</b><p>' + R.inline(k.uu_diem) + '</p></div>' : '') + (k.can_sua ? '<div><b>🛠 Cần sửa</b><p>' + R.inline(k.can_sua) + '</p></div>' : '') + '</div>' : '') +
    '</div>';
  }


  // ---- gõ tay lời giải: ký hiệu nhanh → công thức (sqrt(3) = căn bậc hai, cbrt(3) = căn bậc ba) ----
  var TL_FN = { sqrt: 1, cbrt: 1, pi: 1, delta: 1, sin: 1, cos: 1, tan: 1, cot: 1, log: 1, ln: 1, abs: 1 };
  function tlNorm(line) {
    return String(line)
      .replace(/∛\s*/g, 'cbrt')
      .replace(/√\s*/g, 'sqrt')
      .replace(/căn\s*bậc\s*(?:3|ba)\s*(?:của\s*)?/gi, 'cbrt')
      .replace(/căn\s*bậc\s*(?:2|hai)\s*(?:của\s*)?/gi, 'sqrt')
      .replace(/căn\s*(?=\(|\d|[A-Za-z](?![A-Za-zÀ-ỹ]))/gi, 'sqrt');
  }
  function tlMatch(s, i) { // s[i] === '(' → vị trí ')' tương ứng (hoặc cuối chuỗi)
    var d = 0;
    for (var j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')') { d--; if (!d) return j; } }
    return s.length;
  }
  function tlMath(s) {
    var i = 0, L = [];
    function esc(c) { return ({ '#': '\\#', '%': '\\%', '&': '\\&', '$': '\\$', '{': '\\{', '}': '\\}', '~': '\\sim ' })[c] || c; }
    function group() { var j = tlMatch(s, i), inner = tlMath(s.slice(i + 1, j)); i = Math.min(j + 1, s.length); return inner; }
    function simple() { // 1 khối sau dấu căn / mũ: (…), số, chữ, pi
      var m;
      if (s[i] === '(') return group();
      if ((m = /^\d+(?:[.,]\d+)?/.exec(s.slice(i)))) { i += m[0].length; return m[0].replace(',', '{,}'); }
      if ((m = /^pi\b/i.exec(s.slice(i)))) { i += 2; return '\\pi'; }
      if ((m = /^[A-Za-z]/.exec(s.slice(i)))) { i += 1; return m[0]; }
      return '';
    }
    function atom() {
      var r = s.slice(i), m;
      if ((m = /^(sqrt|cbrt)\s*/i.exec(r))) {
        i += m[0].length;
        var a = simple();
        return { a: (m[1].toLowerCase() === 'cbrt' ? '\\sqrt[3]{' : '\\sqrt{') + a + '}' };
      }
      if ((m = /^abs\s*(?=\()/i.exec(r))) { i += m[0].length; var g = group(); return { a: '\\left|' + g + '\\right|', i: g }; }
      if (s[i] === '(') { var g2 = group(); return { a: '\\left(' + g2 + '\\right)', i: g2 }; }
      if (s[i] === '|') { var k = s.indexOf('|', i + 1); if (k > i) { var g3 = tlMath(s.slice(i + 1, k)); i = k + 1; return { a: '\\left|' + g3 + '\\right|' }; } }
      if ((m = /^\d+(?:[.,]\d+)?/.exec(r))) { i += m[0].length; return { a: m[0].replace(',', '{,}') }; }
      if ((m = /^pi(?![A-Za-z])/i.exec(r))) { i += 2; return { a: '\\pi ' }; }
      if ((m = /^delta(?![A-Za-z])/i.exec(r))) { i += 5; return { a: '\\Delta ' }; }
      if ((m = /^([A-Za-z])(\d{1,2})(?![\d.,])/.exec(r)) && !/[A-Za-z\d]/.test(s[i - 1] || '')) { i += m[0].length; return { a: m[1] + '_{' + m[2] + '}' }; }
      if ((m = /^(sin|cos|tan|cot|log|ln)(?![A-Za-z])/i.exec(r))) { i += m[0].length; return { a: '\\' + m[1].toLowerCase() + ' ' }; }
      if ((m = /^[A-Za-z]/.exec(r))) { i += 1; return { a: m[0] }; }
      if (s[i] === '°') { i += 1; return { a: '^{\\circ}' }; }
      return null;
    }
    while (i < s.length) {
      var r = s.slice(i), m, op = null;
      if (/^\s/.test(r)) { i++; L.push({ o: ' ' }); continue; }
      if ((m = /^(<=>|<->|=>|->|>=|<=|!=|=\/=|\+-|\+\/-|\*|×|:)/.exec(r))) {
        op = { '<=>': '\\Leftrightarrow ', '<->': '\\Leftrightarrow ', '=>': '\\Rightarrow ', '->': '\\Rightarrow ', '>=': '\\ge ', '<=': '\\le ', '!=': '\\ne ', '=/=': '\\ne ', '+-': '\\pm ', '+/-': '\\pm ', '*': '\\cdot ', '×': '\\cdot ', ':': ':' }[m[1]];
        i += m[1].length; L.push({ o: op }); continue;
      }
      var at = atom();
      if (at) {
        // mũ / chỉ số dính sau khối
        while (s[i] === '^' || s[i] === '_') {
          var c = s[i]; i++;
          var e = simple();
          if (!e && (m = /^-?\d+/.exec(s.slice(i)))) { i += m[0].length; e = m[0]; }
          at.a += c + '{' + e + '}'; at.i = null;
        }
        L.push(at); continue;
      }
      L.push({ o: esc(s[i]) }); i++;
    }
    // a/b → phân số khi hai bên là khối
    var out = [];
    for (var k = 0; k < L.length; k++) {
      var x = L[k];
      if (x.o === '/' && out.length && out[out.length - 1].a !== undefined && L[k + 1] && L[k + 1].a !== undefined) {
        var A = out.pop(), B = L[++k];
        out.push({ a: '\\dfrac{' + (A.i != null ? A.i : A.a) + '}{' + (B.i != null ? B.i : B.a) + '}' });
        continue;
      }
      out.push(x);
    }
    return out.map(function (x) { return x.a !== undefined ? x.a : x.o; }).join('').replace(/\s+/g, ' ').trim();
  }
  function tlIsText(tok) {
    var t = tok.replace(/^[(\[]+|[.,;:!?)\]]+$/g, '');
    if (!t) return /^[.,;:!?]+$/.test(tok);
    if (/[À-ỹĐđ]/.test(t)) return true;
    var runs = t.match(/[A-Za-z]+/g) || [];
    var bad = runs.filter(function (w) { return !TL_FN[w.toLowerCase()] && !(w.length <= 4 && w === w.toUpperCase()); });
    if (!bad.length) return false;
    if (/^[A-Za-z]+$/.test(t)) return t.length >= 2 && !TL_FN[t.toLowerCase()];
    return bad.some(function (w) { return w.length >= 3; });
  }
  function tlToks(line) { // tách theo khoảng trắng nhưng giữ nguyên (…)
    var out = [], cur = '', d = 0;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (c === '(') d++; else if (c === ')') d = Math.max(0, d - 1);
      if (/\s/.test(c) && !d) { if (cur) out.push(cur); cur = ''; } else cur += c;
    }
    if (cur) out.push(cur);
    return out;
  }
  // tlToTex chuyển phần học sinh gõ thành công thức để xem trước. st.text trong tlWidget giữ nội dung nhập.
  function tlToTex(text) {
    return String(text || '').split('\n').map(function (raw) {
      var line = tlNorm(raw);
      if (/\$/.test(line)) return line; // đã gõ LaTeX sẵn
      var toks = tlToks(line), res = [], math = [];
      function flush() { if (math.length) { var tx = tlMath(math.join(' ')); res.push(tx ? '$' + tx + '$' : math.join(' ')); math = []; } }
      toks.forEach(function (t) {
        if (tlIsText(t)) {
          var m = /^(.*?)([.,;:!?]*)$/.exec(t);
          flush(); res.push(t);
        } else math.push(t);
      });
      flush();
      return res.join(' ');
    }).join('\n');
  }
  window.On10TL = { toTex: tlToTex };

  // ---- khung nộp bài tự luận (dùng ở trang bài và trong lúc thi) ----
  // viewProblem và viewTake đều gắn khung này. TLC giữ bản đang làm trong bộ nhớ theo tài khoản, lượt thi và câu.
  function tlWidget(host, opt) {
    var key = (opt.me?.id||'guest') + ':' + (opt.baiThiId || 'bai') + ':' + opt.pid;
    var st = TLC[key] || (TLC[key] = { photos: [], pages: [[]], cur: 0, tab: 'anh', text: '', done: null });
    if (!tlAvail()) {
      host.innerHTML = '<div class="warn-box">Bài tự luận được <b>AI chấm</b> nên cần web nối máy chủ. Bản chạy thử chưa nộp được.</div>';
      return;
    }
    host.innerHTML =
      '<div class="tl">' +
        '<p class="tl-lead">Đây là <b>bài tự luận</b>: trình bày lời giải đầy đủ từng bước, rồi nộp bằng <b>ảnh chụp bài làm</b>, <b>viết trên bảng vẽ</b> hoặc <b>gõ lời giải</b> (có thể kết hợp). AI chấm theo thang 10' + (opt.exam ? '; điểm xem sau khi nộp bài thi.' : ' và chỉ ra từng bước đúng/sai.') + '</p>' +
        '<div class="tl-tabs" role="tablist">' +
          '<button type="button" role="tab" data-tab="anh">📷 Chụp / tải ảnh bài làm</button>' +
          '<button type="button" role="tab" data-tab="bang">✍️ Viết trên bảng vẽ</button>' +
          '<button type="button" role="tab" data-tab="go">⌨️ Gõ lời giải</button>' +
        '</div>' +
        '<div class="tl-pane" data-p="anh"><div class="tl-thumbs"></div>' +
          '<div class="actions tight"><label class="btn"><input type="file" accept="image/*" capture="environment" class="tl-cam" hidden>📷 Chụp ảnh</label>' +
          '<label class="btn"><input type="file" accept="image/*" multiple class="tl-pick" hidden>🖼 Chọn ảnh</label></div>' +
          '<p class="muted small">Che thông tin cá nhân. Bấm “Quét và kiểm tra bài” để gửi ảnh tới Groq đọc chữ. Em sẽ được sửa trước khi chấm. Tối đa ' + TL_MAX + ' ảnh, đúng thứ tự trang.</p></div>' +
        '<div class="tl-pane" data-p="bang" hidden></div>' +
        '<div class="tl-pane" data-p="go" hidden>' +
          '<div class="tlg-keys" aria-label="Chèn ký hiệu">' +
'<button type="button" class="tlg-k" data-ins="sqrt()" data-back="1">√ căn</button>' +
'<button type="button" class="tlg-k" data-ins="cbrt()" data-back="1">∛ căn bậc 3</button>' +
'<button type="button" class="tlg-k" data-ins="^2" data-back="0">x²</button>' +
'<button type="button" class="tlg-k" data-ins="^()" data-back="1">xⁿ</button>' +
'<button type="button" class="tlg-k" data-ins="()/()" data-back="4">a/b</button>' +
'<button type="button" class="tlg-k" data-ins="pi" data-back="0">π</button>' +
'<button type="button" class="tlg-k" data-ins="+-" data-back="0">±</button>' +
'<button type="button" class="tlg-k" data-ins="&gt;=" data-back="0">≥</button>' +
'<button type="button" class="tlg-k" data-ins="&lt;=" data-back="0">≤</button>' +
'<button type="button" class="tlg-k" data-ins="!=" data-back="0">≠</button>' +
'<button type="button" class="tlg-k" data-ins=" =&gt; " data-back="0">⇒</button>' +
'<button type="button" class="tlg-k" data-ins=" &lt;=&gt; " data-back="0">⇔</button>' +
'<button type="button" class="tlg-k" data-ins="abs()" data-back="1">|x|</button>' +
'<button type="button" class="tlg-k" data-ins="°" data-back="0">°</button>' +
          '</div>' +
          '<textarea class="input tl-txt" rows="8" maxlength="8000" spellcheck="false" placeholder="Mỗi bước một dòng. VD:\nĐKXĐ: x >= 0\nA = sqrt(12) - sqrt(3) = 2sqrt(3) - sqrt(3) = sqrt(3)\nVậy A = sqrt(3)" aria-label="Gõ lời giải"></textarea>' +
          '<p class="muted small tlg-help">Gõ nhanh: <code>sqrt(3)</code> = √3 (căn bậc hai) · <code>cbrt(8)</code> = ∛8 (căn bậc ba) · <code>x^2</code> · <code>(a+1)/(b-2)</code> phân số · <code>pi</code> · <code>&gt;=</code> <code>&lt;=</code> <code>!=</code> · <code>=&gt;</code> suy ra · <code>&lt;=&gt;</code> tương đương. Gõ <code>căn 3</code>, <code>căn bậc 3 (8)</code> cũng được.</p>' +
          '<div class="tlg-prev-h muted small">XEM TRƯỚC</div><div class="tlg-prev statement"></div>' +
        '</div>' +
        '<div class="actions"><button type="button" class="btn btn-primary tl-go">🤖 Nộp cho AI chấm</button><span class="muted small tl-st" role="status" aria-live="polite"></span></div>' +
        '<div class="tl-out"></div>' +
      '</div>';
    var board = null, notebookDrafts=new Map(), loadingPhotos=0;
    function tabs() {
      host.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === st.tab); b.setAttribute('aria-selected', b.dataset.tab === st.tab); });
      host.querySelectorAll('.tl-pane').forEach(function (p) { p.hidden = p.dataset.p !== st.tab; });
      if (st.tab === 'bang' && !board) board = tlBoard(host.querySelector('[data-p="bang"]'), st);
    }
    function thumbs() {
      for(const photo of notebookDrafts.keys())if(!st.photos.includes(photo))notebookDrafts.delete(photo);
      host.querySelector('.tl-go').textContent=st.photos.length?'Quét và kiểm tra bài':'🤖 Nộp cho AI chấm';
      host.querySelector('.tl-thumbs').innerHTML = st.photos.map(function (u, i) {
        return '<figure><img src="' + u + '" alt="Ảnh bài làm ' + (i + 1) + '"><figcaption>Trang ' + (i + 1) + '</figcaption><button type="button" class="tl-x" data-i="' + i + '" aria-label="Bỏ ảnh ' + (i + 1) + '">×</button></figure>';
      }).join('') || '<div class="tl-empty">Chưa có ảnh nào</div>';
      host.querySelectorAll('.tl-x').forEach(function (b) { b.onclick = function () { st.photos.splice(+b.dataset.i, 1); thumbs(); }; });
    }
    async function addFiles(fl) {
      if(loadingPhotos||host.querySelector('.tl-go').disabled)return;
      loadingPhotos++;host.querySelector('.tl-go').disabled=true;
      var list = Array.prototype.slice.call(fl || []);
      for (var i = 0; i < list.length; i++) {
        if (st.photos.length >= TL_MAX) { toast('Tối đa ' + TL_MAX + ' ảnh.', 'err'); break; }
        try { st.photos.push(await tlShrink(await tlReadFile(list[i]))); } catch (e) { toast(e.message, 'err'); }
      }
      loadingPhotos--;host.querySelector('.tl-go').disabled=false;
      thumbs();
    }
    host.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { st.tab = b.dataset.tab; tabs(); }; });
    var ta = host.querySelector('.tl-txt'), pv = host.querySelector('.tlg-prev'), pvT = 0;
    function prev() {
      var v = ta.value.trim();
      pv.innerHTML = v ? R.block(tlToTex(ta.value)) : '<span class="muted">Phần bạn gõ sẽ hiện thành công thức ở đây.</span>';
    }
    ta.value = st.text || '';
    ta.oninput = function () { st.text = ta.value; clearTimeout(pvT); pvT = setTimeout(prev, 150); };
    host.querySelectorAll('.tlg-k').forEach(function (b) {
      b.onclick = function () {
        var ins = b.dataset.ins, back = +b.dataset.back || 0, a = ta.selectionStart, z = ta.selectionEnd, sel = ta.value.slice(a, z);
        if (sel && back) { // bôi đen rồi bấm √ → bọc phần đã chọn
          var k = ins.indexOf('()'); if (k >= 0) { ins = ins.slice(0, k + 1) + sel + ins.slice(k + 1); back = ins.length - (k + 1 + sel.length); }
        }
        ta.setRangeText(ins, a, z, 'end');
        var p0 = ta.selectionEnd - back; ta.setSelectionRange(p0, p0); ta.focus();
        ta.oninput();
      };
    });
    prev();
    host.querySelector('.tl-cam').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
    host.querySelector('.tl-pick').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
    function showDone() {
      var out = host.querySelector('.tl-out');
      if (!st.done && opt.exam && opt.daNop) { out.innerHTML = '<div class="ok-box">✓ Câu này đã có bài làm được chấm. Nộp lại sẽ thay bài cũ.</div>'; return; }
      if (!st.done) { out.innerHTML = ''; return; }
      out.innerHTML = opt.exam
        ? '<div class="ok-box">✓ Đã nộp bài làm câu này lúc ' + fmtTime(st.done.at) + (st.done.doc_duoc === false ? ' – <b>AI chưa đọc được</b>, hãy chụp / viết rõ hơn rồi nộp lại.' : '. Điểm và nhận xét xem sau khi nộp bài thi. Nộp lại sẽ thay bài cũ.') + '</div>'
        : tlResHtml(st.done) + '<p class="muted small">Muốn cải thiện? Sửa bài rồi bấm “Nộp cho AI chấm” lần nữa.</p>';
    }
    host.querySelector('.tl-go').onclick = async function () {
      if (!opt.me) { requireLogin(); return; }
      var imgs = st.photos.slice(), dung = st.photos.length ? 'anh' : '';
      if (board || st.pages.some(function (p) { return p.length; })) {
        if (!board) board = tlBoard(host.querySelector('[data-p="bang"]'), st);
        var bi = board.images();
        if (bi.length) { imgs = imgs.concat(bi); dung = dung ? 'ca_hai' : 'bang_ve'; }
      }
      var txt = String(st.text || '').trim();
      if (txt) dung = imgs.length ? 'hon_hop' : 'go';
      if (!imgs.length && !txt) { toast('Hãy chụp ảnh, viết trên bảng vẽ hoặc gõ lời giải trước.', 'err'); return; }
      if (txt && txt.length < 8 && !imgs.length) { toast('Phần gõ quá ngắn – hãy trình bày các bước giải.', 'err'); return; }
      if (imgs.length > TL_MAX) { toast('Tối đa ' + TL_MAX + ' ảnh/trang mỗi lần nộp (đang có ' + imgs.length + ').', 'err'); return; }
      if(this.disabled||loadingPhotos)return;
      // Ảnh vở đi qua reviewNotebook. Sau khi học sinh xác nhận, txt chứa bản đọc đã sửa và phần gõ,
      // còn imgs chỉ giữ ảnh từ bảng vẽ để gửi sang DB.chamTuLuan.
      if(st.photos.length){
        this.disabled=true;
        try{
          const photos=st.photos.slice(),boardImages=imgs.slice(photos.length);
          const approved=await reviewNotebook(this,photos,notebookDrafts,txt,!!boardImages.length,false);
          if(approved===null||!this.isConnected)return;
          if(txt){
            const prefix=photos.map(photo=>notebookDrafts.get(photo).trim()).join('\n\n');
            ta.value=approved.slice(prefix.length).trim();ta.oninput();
          }
          imgs=boardImages;txt=approved;dung=imgs.length?'hon_hop':'go';
        }catch(e){toast(e.message,'err');return}
        finally{this.disabled=false}
      }
      var btn = this, stEl = host.querySelector('.tl-st'), t0 = Date.now();
      btn.disabled = true;
      var tick = setInterval(function () { stEl.textContent = '🤖 AI đang đọc và chấm từng bước… ' + Math.round((Date.now() - t0) / 1000) + ' giây'; }, 500);
      try {
        var r = await DB.chamTuLuan(opt.pid, imgs, dung, opt.baiThiId || null, txt);
        r.at = Date.now();
        st.done = r;
        if (opt.onGraded) opt.onGraded(r);
        showDone();
        stEl.textContent = typeof r.luot_con === 'number' && r.luot_con >= 0 ? 'Còn ' + r.luot_con + ' lượt AI hôm nay.' : '';
        if (!opt.exam && typeof fxConfetti === 'function' && r.diem >= 8) fxConfetti(0.4);
      } catch (e) { stEl.textContent = ''; toast(e.message, 'err'); }
      finally { clearInterval(tick); btn.disabled = false; }
    };
    tabs(); thumbs(); showDone();
  }

  // ---- trang bài: lịch sử bài tự luận của mình ----
  async function tlHistory(host, pid) {
    if (!tlAvail() || !DB.myTuLuan) return;
    var rows = [];
    try { rows = await DB.myTuLuan(pid); } catch (e) { return; }
    if (!rows.length) { host.innerHTML = ''; return; }
    host.innerHTML = '<h3>Các lần nộp tự luận</h3><table class="tbl tbl-mini"><tbody>' + rows.slice(0, 10).map(function (t) {
      var d = tlDiem(t);
      return '<tr><td class="muted nowrap">' + fmtTime(new Date(t.created_at).getTime()) + '</td><td><b class="tl-pill ' + tlLv(d || 0) + '">' + tlFmt(d) + '/10</b>' + (t.diem_gv !== null && t.diem_gv !== undefined ? ' <span class="chip">GV</span>' : '') + '</td><td><a href="#/tu-luan/' + t.id + '">Xem</a></td></tr>';
    }).join('') + '</tbody></table>';
  }

  // ---- trang xem 1 bài làm (học sinh xem của mình, giáo viên xem & chấm lại) ----
  // viewTuLuan mở một bài đã nộp. Giáo viên có thể gọi DB.regradeTuLuan để lưu điểm và nhận xét
  // hoặc chuyển về điểm AI. viewTuLuanList bên dưới hiển thị danh sách bài.
  async function viewTuLuan(id) {
    var me = await DB.me();
    if (!me) { requireLogin(); return; }
    if (!tlAvail()) { V.innerHTML = '<div class="card"><h1>Bài tự luận</h1><p class="muted">Cần web nối máy chủ.</p></div>'; return; }
    V.innerHTML = '<div class="card">' + hocSpin('Đang tải bài làm…') + '</div>';
    var t;
    try { t = await DB.getTuLuan(id); } catch (e) { V.innerHTML = '<div class="card err-box">' + h(e.message) + '</div>'; return; }
    if (!t) { V.innerHTML = '<div class="card"><h1>Không tìm thấy bài làm</h1><a href="#/tu-luan">← Bài tự luận</a></div>'; return; }
    var p = null; try { p = await DB.getProblem(t.bai_id); } catch (e) { p = null; }
    var data = DB._internal.getData(), u = data.users.find(function (x) { return x.id === t.user_id; });
    var d = tlDiem(t);
    V.innerHTML =
      '<div class="crumbs"><a href="' + (me.staff ? '#/giao-vien/tu-luan' : '#/tu-luan') + '">Bài tự luận</a> / #' + h(t.id) + '</div>' +
      '<div class="page-head"><h1>' + h(u ? u.name : 'Bài làm') + ' · <span class="mono">' + h(t.bai_id) + '</span></h1><span class="muted">' + fmtTime(new Date(t.created_at).getTime()) + (t.bai_thi_id ? ' · trong cuộc thi' : '') + ' · ' + ({ anh: '📷 ảnh chụp', bang_ve: '✍️ bảng vẽ', ca_hai: '📷 + ✍️', go: '⌨️ gõ tay', hon_hop: '🧩 ảnh/bảng vẽ + gõ tay' }[t.nguon] || '') + '</span></div>' +
      '<div class="layout"><section class="col-main">' +
        (p ? '<div class="card"><div class="muted small">ĐỀ BÀI</div><h2>' + R.inline(p.tieu_de) + '</h2><div class="statement">' + R.block(p.de) + '</div></div>' : '') +
        '<div class="card"><h2>Bài làm</h2>' +
          (t.van_ban ? '<div class="tlg-done"><div class="muted small">⌨️ PHẦN GÕ</div><div class="statement">' + R.block(tlToTex(t.van_ban)) + '</div>' +
            '<details class="tlg-raw"><summary class="muted small">Xem nguyên văn đã gõ</summary><pre>' + h(t.van_ban) + '</pre></details></div>' : '') +
          ((t.anh || []).length ? '<div class="tl-imgs">' + t.anh.map(function (u2, i) { return '<a href="#" class="tl-zoom" data-i="' + i + '"><img src="' + u2 + '" alt="Trang ' + (i + 1) + ' bài làm" loading="lazy"></a>'; }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="card"><h2>Kết quả chấm</h2>' + tlResHtml(t) + '</div>' +
      '</section><aside class="col-side">' +
        (me.staff ? '<div class="card tl-gv"><h3>✍️ Thầy cô chấm lại</h3>' +
          '<label class="lbl" for="tl-d">Điểm (0–10, bước 0,25)</label><input id="tl-d" class="input mono" type="number" min="0" max="10" step="0.25" value="' + (t.diem_gv !== null && t.diem_gv !== undefined ? t.diem_gv : (t.diem !== null ? t.diem : '')) + '">' +
          '<label class="lbl" for="tl-n">Nhận xét gửi học sinh</label><textarea id="tl-n" class="input" rows="4" maxlength="2000">' + h(t.nhan_xet_gv || '') + '</textarea>' +
          '<div class="actions"><button type="button" class="btn btn-primary" id="tl-save">Lưu điểm</button>' + (t.diem_gv !== null && t.diem_gv !== undefined ? '<button type="button" class="btn btn-ghost" id="tl-ai">Dùng lại điểm AI</button>' : '') + '</div>' +
          '<p class="muted small">Đạt khi từ 7 điểm. Lưu xong học sinh nhận thông báo; điểm cuộc thi tự tính lại.</p></div>' : '') +
        (p && p.loi_giai ? '<div class="card"><h3>Lời giải mẫu</h3><div class="statement small">' + R.block(p.loi_giai) + '</div></div>' : '') +
      '</aside></div>';
    $$('.tl-zoom').forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault();
        var src = t.anh[+a.dataset.i], d0 = document.createElement('div');
        d0.className = 'tl-lb'; d0.innerHTML = '<img src="' + src + '" alt="Bài làm phóng to"><button type="button" class="btn btn-sm">Đóng</button>';
        d0.onclick = function () { d0.remove(); };
        document.body.appendChild(d0);
      };
    });
    var sv = document.getElementById('tl-save');
    if (sv) sv.onclick = async function () {
      var v = document.getElementById('tl-d').value;
      if (v === '' || isNaN(+v) || +v < 0 || +v > 10) { toast('Nhập điểm từ 0 đến 10.', 'err'); return; }
      try { await DB.regradeTuLuan(t.id, +v, document.getElementById('tl-n').value); toast('Đã lưu điểm ' + tlFmt(Math.round(+v * 4) / 4) + '/10', 'ok'); viewTuLuan(id); }
      catch (e) { toast(e.message, 'err'); }
    };
    var ai = document.getElementById('tl-ai');
    if (ai) ai.onclick = async function () { try { await DB.regradeTuLuan(t.id, null, ''); toast('Đã dùng lại điểm AI', 'ok'); viewTuLuan(id); } catch (e) { toast(e.message, 'err'); } };
  }

  // ---- danh sách: giáo viên (cả lớp) / học sinh (của mình) ----
  var TL_LOC = { cho: false, bai: '' };
  async function viewTuLuanList() {
    var me = await DB.me();
    if (!me) { requireLogin(); return; }
    var staff = me.staff;
    if (staff && !(await gvOnly())) return;
    if (!tlAvail()) { V.innerHTML = (staff ? teacherHead('tl', 'Bài tự luận của học sinh') : '') + '<div class="card"><p class="muted">Cần web nối máy chủ.</p></div>'; return; }
    V.innerHTML = (staff ? teacherHead('tl', 'Bài tự luận học sinh đã nộp – AI chấm trước, thầy cô xem và chấm lại') : '<div class="page-head"><h1>Bài tự luận của tôi</h1></div>') + '<div class="card">' + hocSpin('Đang tải…') + '</div>';
    var rows;
    try { rows = staff ? await DB.listTuLuan(null) : await DB.myTuLuan(null); } catch (e) { V.querySelector('.card:last-child').innerHTML = hocErr(e); return; }
    var data = DB._internal.getData();
    function pTitle(pid) { var x = data.problems.find(function (q) { return q.id === pid; }); return x ? x.tieu_de : pid; }
    function draw() {
      var list = rows.filter(function (t) { return (!TL_LOC.cho || t.diem_gv === null || t.diem_gv === undefined) && (!TL_LOC.bai || t.bai_id === TL_LOC.bai); });
      var bais = Object.keys(rows.reduce(function (o, t) { o[t.bai_id] = 1; return o; }, {}));
      var box = V.querySelector('.card:last-child');
      box.className = 'card flush';
      box.innerHTML = '<div class="card-pad card-head"><h2>' + list.length + ' bài làm</h2><span class="actions tight">' +
          (bais.length > 1 ? '<select id="tl-fb" class="input input-sm"><option value="">Tất cả bài</option>' + bais.map(function (b) { return '<option value="' + h(b) + '"' + (TL_LOC.bai === b ? ' selected' : '') + '>' + h(b) + ' · ' + h(String(pTitle(b)).slice(0, 40)) + '</option>'; }).join('') + '</select>' : '') +
          (staff ? '<label class="check"><input type="checkbox" id="tl-fc"' + (TL_LOC.cho ? ' checked' : '') + '> Chỉ bài chưa chấm lại</label>' : '') + '</span></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>Lúc nộp</th>' + (staff ? '<th>Học sinh</th><th>Lớp</th>' : '') + '<th>Bài</th><th>Cách nộp</th><th class="num">AI</th><th class="num">GV</th><th></th></tr></thead><tbody>' +
        (list.length ? list.map(function (t) {
          var d = tlDiem(t);
          return '<tr><td class="muted nowrap">' + fmtTime(new Date(t.created_at).getTime()) + '</td>' +
            (staff ? '<td><b>' + h(t.ho_ten || '') + '</b></td><td>' + h(t.lop || '—') + '</td>' : '') +
            '<td><span class="mono">' + h(t.bai_id) + '</span> · ' + R.inline(String(t.tieu_de || pTitle(t.bai_id)).slice(0, 60)) + (t.bai_thi_id ? ' <span class="chip">Thi</span>' : '') + '</td>' +
            '<td>' + ({ anh: '📷', bang_ve: '✍️', ca_hai: '📷✍️', go: '⌨️', hon_hop: '🧩' }[t.nguon] || '') + '</td>' +
            '<td class="num"><b class="tl-pill ' + tlLv(t.diem === null ? 0 : +t.diem) + '">' + tlFmt(t.diem) + '</b></td>' +
            '<td class="num">' + (t.diem_gv !== null && t.diem_gv !== undefined ? '<b class="tl-pill ' + tlLv(+t.diem_gv) + '">' + tlFmt(t.diem_gv) + '</b>' : '<span class="muted">—</span>') + '</td>' +
            '<td><a class="btn btn-sm' + (staff && (t.diem_gv === null || t.diem_gv === undefined) ? ' btn-primary' : '') + '" href="#/tu-luan/' + t.id + '">' + (staff ? 'Xem & chấm' : 'Xem') + '</a></td></tr>';
        }).join('') : '<tr><td colspan="8" class="empty">' + (staff ? 'Chưa có bài tự luận nào. Tạo bài kiểu “Tự luận” ở Soạn bài, rồi giao trong Cuộc thi hoặc để học sinh luyện ở Bài tập.' : 'Bạn chưa nộp bài tự luận nào.') + '</td></tr>') +
        '</tbody></table></div>';
      var fb = document.getElementById('tl-fb'); if (fb) fb.onchange = function () { TL_LOC.bai = fb.value; draw(); };
      var fc = document.getElementById('tl-fc'); if (fc) fc.onchange = function () { TL_LOC.cho = fc.checked; draw(); };
    }
    draw();
  }

  ROUTES.splice(1, 0,
    [/^#\/tu-luan\/(\d+)$/, viewTuLuan, 'Bài tự luận'],
    [/^#\/tu-luan$/, viewTuLuanList, 'Bài tự luận'],
    [/^#\/giao-vien\/tu-luan$/, viewTuLuanList, 'Chấm tự luận']);

  // ===== Quên tên đăng nhập / mật khẩu (gửi link về Gmail) + bắt buộc cập nhật Gmail =====
  var GM_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
  // @32 Khôi phục tài khoản và Gmail
  // viewForgot gửi yêu cầu khôi phục. viewReset kiểm tra liên kết và nhận mật khẩu mới.
  // gmGate kiểm tra tài khoản có cần bổ sung Gmail rồi mới mở gmModal.
  async function viewForgot() {
    var org = await DB.org();
    V.classList.add('bleed');
    V.innerHTML = AuthFX.html({
      kind: 'login', kicker: authKicker(org),
      title: 'Quên tên đăng nhập / mật khẩu',
      sub: 'Nhập Gmail đã đăng ký (hoặc tên đăng nhập). Web sẽ gửi tên đăng nhập và link đặt lại mật khẩu về Gmail.',
      body: DB.mode !== 'supabase'
        ? '<div class="warn-box">Chức năng này chỉ có khi web đã nối máy chủ.</div><div class="actions"><a class="btn" href="#/dang-nhap">← Đăng nhập</a></div>'
        : '<form id="f-fg" autocomplete="on">' +
            '<label class="lbl" for="fg-id">Gmail hoặc tên đăng nhập</label>' +
            '<input id="fg-id" class="input" maxlength="120" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="VD: ha.tran2011@gmail.com">' +
            '<div id="fg-out" aria-live="polite"></div>' +
            '<div class="actions"><button type="submit" class="btn btn-primary btn-lg ax-go" id="fg-go">Gửi về Gmail</button><a class="btn" href="#/dang-nhap">← Đăng nhập</a></div>' +
            '<p class="ax-foot muted small">Tài khoản chưa có Gmail? Hãy nhờ thầy cô đặt lại mật khẩu, rồi vào web cập nhật Gmail.</p>' +
          '</form>'
    });
    var fx = AuthFX.mount($('.ax-stage'), { greet: 'Đừng lo, lấy lại được ngay 📬' });
    if (!$('#f-fg')) return;
    $('#fg-id').focus({ preventScroll: true });
    $('#f-fg').addEventListener('submit', async function (e) {
      e.preventDefault();
      var v = $('#fg-id').value.trim(), btn = $('#fg-go'), out = $('#fg-out');
      if (!v) { out.innerHTML = '<div class="err-box">Nhập Gmail hoặc tên đăng nhập.</div>'; return; }
      if (v.indexOf('@') >= 0 && !GM_RE.test(v.toLowerCase())) { out.innerHTML = '<div class="err-box">Gmail không hợp lệ – ví dụ: ten.cua.ban@gmail.com</div>'; return; }
      btn.disabled = true; btn.textContent = 'Đang gửi…';
      try {
        var r = await DB.forgot(v);
        out.innerHTML = '<div class="ok-box">📬 ' + h((r && r.thong_bao) || 'Đã gửi.') + '</div>';
        fx.say('Mở Gmail xem thư nhé ✉️', 2200);
        btn.textContent = 'Gửi lại';
        setTimeout(function () { btn.disabled = false; }, 30000);
      } catch (err) {
        out.innerHTML = '<div class="err-box">' + h(err.message) + '</div>';
        fx.fail('Chưa gửi được…');
        btn.disabled = false; btn.textContent = 'Gửi về Gmail';
      }
    });
  }

  async function viewReset() {
    var ma = (/dat-lai-mat-khau\/([0-9a-f]{48})/.exec(location.hash) || [])[1] || '';
    var org = await DB.org();
    V.classList.add('bleed');
    function stage(title, sub, body) {
      V.innerHTML = AuthFX.html({ kind: 'register', kicker: authKicker(org), title: title, sub: sub, body: body });
      return AuthFX.mount($('.ax-stage'), { greet: 'Đặt mật khẩu mới thôi 🔑' });
    }
    if (DB.mode !== 'supabase' || !DB.resetCheck) { stage('Đặt lại mật khẩu', 'Chức năng này chỉ có khi web đã nối máy chủ.', '<div class="actions"><a class="btn" href="#/dang-nhap">← Đăng nhập</a></div>'); return; }
    stage('Đặt lại mật khẩu', 'Đang kiểm tra link…', '<div class="muted">⏳</div>');
    var acc;
    try { acc = await DB.resetCheck(ma); }
    catch (err) {
      stage('Link không dùng được', '', '<div class="err-box">' + h(err.message) + '</div><div class="actions"><a class="btn btn-primary" href="#/quen-mat-khau">Gửi link mới</a><a class="btn" href="#/dang-nhap">Đăng nhập</a></div>');
      return;
    }
    var fx = stage('Đặt lại mật khẩu', 'Tài khoản của bạn:',
      '<div class="qmk-acc"><b>' + h(acc.ho_ten || '') + '</b><span>Tên đăng nhập: <b class="mono">' + h(acc.ten_dn || '') + '</b></span></div>' +
      '<form id="f-rs" autocomplete="on">' +
        '<input type="text" class="sr-only" autocomplete="username" value="' + h(acc.ten_dn || '') + '" tabindex="-1" aria-hidden="true">' +
        '<div class="grid2">' +
          '<div><label class="lbl" for="rs-pw">Mật khẩu mới <span class="ax-hintx">≥ 6 ký tự</span></label>' + AuthFX.pw('rs-pw', 'new-password') + '</div>' +
          '<div><label class="lbl" for="rs-pw2">Nhập lại mật khẩu</label>' + AuthFX.pw('rs-pw2', 'new-password') + '</div>' +
        '</div>' +
        '<div id="rs-err"></div>' +
        '<div class="actions"><button type="submit" class="btn btn-primary btn-lg ax-go" id="rs-go">Lưu mật khẩu mới</button></div>' +
      '</form>');
    $('#rs-pw').focus({ preventScroll: true });
    $('#f-rs').addEventListener('submit', async function (e) {
      e.preventDefault();
      var a = $('#rs-pw').value, b = $('#rs-pw2').value, btn = $('#rs-go');
      if (a.length < 6) { $('#rs-err').innerHTML = '<div class="err-box">Mật khẩu mới ít nhất 6 ký tự.</div>'; return; }
      if (a !== b) { $('#rs-err').innerHTML = '<div class="err-box">Hai lần nhập mật khẩu không khớp.</div>'; return; }
      btn.disabled = true;
      try {
        var r = await DB.resetDo(ma, a);
        await fx.success('ĐÃ ĐỔI<br>MẬT KHẨU', 'Đăng nhập bằng mật khẩu mới nhé 🎉');
        try { await DB.logout(); } catch (e2) { /* */ }
        window.__on10Un = (r && r.ten_dn) || acc.ten_dn || '';
        toast('Đã đặt mật khẩu mới – hãy đăng nhập.', 'ok');
        location.hash = '#/dang-nhap';
      } catch (err) {
        btn.disabled = false;
        $('#rs-err').innerHTML = '<div class="err-box">' + h(err.message) + '</div>';
        fx.fail('Chưa lưu được…');
      }
    });
  }
  ROUTES.splice(1, 0,
    [/^#\/quen-mat-khau$/, viewForgot, 'Quên mật khẩu'],
    [/^#\/dat-lai-mat-khau\/(?:[0-9a-f]{48})$/, viewReset, 'Đặt lại mật khẩu']);

  // Tài khoản chưa có Gmail → bắt buộc cập nhật (không đóng được, chỉ lưu hoặc đăng xuất)
  var GM = { ok: false, busy: false, open: false };
  async function gmGate() {
    if (DB.mode !== 'supabase' || !DB.needGmail || GM.ok || GM.busy || GM.open) return;
    if (/^#\/(dang-nhap|dang-ky|quen-mat-khau|dat-lai-mat-khau|thiet-lap)/.test(location.hash || '')) return;
    GM.busy = true;
    var need = false;
    try { need = await DB.needGmail(); } catch (e) { need = false; }
    GM.busy = false;
    if (!need) { GM.ok = !!(await DB.me().catch(function () { return null; })); return; }
    gmModal();
  }
  function gmModal() {
    GM.open = true;
    var d = document.createElement('div');
    d.className = 'gm-ov';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'gm-t');
    d.innerHTML = '<form class="gm-card" id="gm-f">' +
      '<div class="gm-ic" aria-hidden="true">📬</div>' +
      '<h2 id="gm-t">Cập nhật Gmail cho tài khoản</h2>' +
      '<p>Từ nay mỗi tài khoản cần có <b>Gmail</b>. Khi quên tên đăng nhập hoặc mật khẩu, web sẽ gửi link lấy lại về Gmail này.</p>' +
      '<label class="lbl" for="gm-m">Gmail của bạn (hoặc của bố mẹ)</label>' +
      '<input id="gm-m" class="input" type="email" maxlength="120" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="VD: ten.cua.ban@gmail.com" required>' +
      '<div id="gm-e" aria-live="polite"></div>' +
      '<div class="actions"><button type="submit" class="btn btn-primary" id="gm-go">Lưu Gmail</button><button type="button" class="btn btn-ghost" id="gm-out">Đăng xuất</button></div>' +
    '</form>';
    document.body.appendChild(d);
    document.body.classList.add('gm-lock');
    setTimeout(function () { var i = d.querySelector('#gm-m'); if (i) i.focus(); }, 50);
    d.querySelector('#gm-f').addEventListener('submit', async function (e) {
      e.preventDefault();
      var v = d.querySelector('#gm-m').value.trim().toLowerCase(), box = d.querySelector('#gm-e'), btn = d.querySelector('#gm-go');
      if (!GM_RE.test(v)) { box.innerHTML = '<div class="err-box">Gmail không hợp lệ – ví dụ: ten.cua.ban@gmail.com</div>'; return; }
      btn.disabled = true;
      try { await DB.setGmail(v); gmClose(); GM.ok = true; toast('Đã lưu Gmail – cảm ơn bạn!', 'ok'); }
      catch (err) { box.innerHTML = '<div class="err-box">' + h(err.message) + '</div>'; btn.disabled = false; }
    });
    d.querySelector('#gm-out').onclick = async function () { gmClose(); try { await DB.logout(); } catch (e) { /* */ } GM.ok = false; location.hash = '#/dang-nhap'; route(); };
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') e.preventDefault(); });
  }
  function gmClose() { var d = document.querySelector('.gm-ov'); if (d) d.remove(); document.body.classList.remove('gm-lock'); GM.open = false; }
  window.On10Gm = { ok: function () { GM.ok = true; gmClose(); }, check: gmGate };
  var gmLogin = DB.login, gmLogout = DB.logout;
  DB.login = async function () { var r = await gmLogin.apply(DB, arguments); GM.ok = false; setTimeout(gmGate, 1200); return r; };
  DB.logout = async function () { GM.ok = false; gmClose(); return gmLogout.apply(DB, arguments); };
  window.addEventListener('hashchange', function () { setTimeout(gmGate, 600); });
  setTimeout(gmGate, 1800);


  // ======================================================================
  // HÌNH HỌC TỪNG BƯỚC  (#/on-luyen/hinh-hoc, #/on-luyen/hinh-hoc/<mã>)
  // Hình được DỰNG từ phép dựng (trung điểm, chân đường vuông góc, giao điểm, tiếp điểm...)
  // nên toạ độ luôn đúng; mỗi bước chỉ vẽ thêm đúng phần đang nói tới.
  // ======================================================================
  // @33 Học hình học từng bước
  // HH dựng hình tương tác. build tính tọa độ, check kiểm tra dữ kiện, frame chọn vùng nhìn,
  // scene tạo nội dung SVG cho bước hiện tại. Tìm THƯ VIỆN BÀI MẪU để xem dữ liệu.
  var HH = (function () {
    var W = 640, HT = 440, PAD = 48;
    var COL = { seg: '#1E3A5F', circ: '#2563EB', a: '#2563EB', r: '#DC2626', g: '#15803D', o: '#EA580C', p: '#7C3AED', k: '#1E3A5F' };

    function d2(a, b) { var x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); }
    function fin(p, id) { if (!isFinite(p[0]) || !isFinite(p[1])) throw new Error('Không dựng được điểm ' + id); return p; }

    // ---- dựng điểm ----
    function build(def) {
      var P = {};
      function g(id) { if (!P[id]) throw new Error('Điểm ' + id + ' chưa được định nghĩa'); return P[id]; }
      (def.pts || []).forEach(function (d) {
        var id = String(d[0]), k = d[1], a = d.slice(2), p;
        if (!/^[A-Za-z][A-Za-z0-9']{0,3}$/.test(id)) throw new Error('Tên điểm không hợp lệ: ' + id);
        if (Array.isArray(k)) { P[id] = fin([+k[0], +k[1]], id); return; }
        if (k === 'mid') { var m1 = g(a[0]), m2 = g(a[1]); p = [(m1[0] + m2[0]) / 2, (m1[1] + m2[1]) / 2]; }
        else if (k === 'lin') { var l1 = g(a[0]), l2 = g(a[1]), t = +a[2]; p = [l1[0] + t * (l2[0] - l1[0]), l1[1] + t * (l2[1] - l1[1])]; }
        else if (k === 'foot') {
          var q = g(a[0]), r1 = g(a[1]), r2 = g(a[2]), u = [r2[0] - r1[0], r2[1] - r1[1]];
          var uu = u[0] * u[0] + u[1] * u[1]; if (uu < 1e-12) throw new Error('Đường thẳng suy biến');
          var tt = ((q[0] - r1[0]) * u[0] + (q[1] - r1[1]) * u[1]) / uu; p = [r1[0] + tt * u[0], r1[1] + tt * u[1]];
        }
        else if (k === 'inter') {
          var p1 = g(a[0]), p2 = g(a[1]), p3 = g(a[2]), p4 = g(a[3]);
          var e1 = [p2[0] - p1[0], p2[1] - p1[1]], e2 = [p4[0] - p3[0], p4[1] - p3[1]];
          var den = e1[0] * e2[1] - e1[1] * e2[0]; if (Math.abs(den) < 1e-9) throw new Error('Hai đường thẳng song song');
          var s = ((p3[0] - p1[0]) * e2[1] - (p3[1] - p1[1]) * e2[0]) / den; p = [p1[0] + s * e1[0], p1[1] + s * e1[1]];
        }
        else if (k === 'circ') {
          var A = g(a[0]), B = g(a[1]), C = g(a[2]);
          var D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])); if (Math.abs(D) < 1e-9) throw new Error('Ba điểm thẳng hàng');
          var a2 = A[0] * A[0] + A[1] * A[1], b2 = B[0] * B[0] + B[1] * B[1], c2 = C[0] * C[0] + C[1] * C[1];
          p = [(a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / D, (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / D];
        }
        else if (k === 'rot') {
          var O = g(a[0]), X = g(a[1]), th = (+a[2]) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th), vx = X[0] - O[0], vy = X[1] - O[1];
          p = [O[0] + vx * c - vy * sn, O[1] + vx * sn + vy * c];
        }
        else if (k === 'tan') {                       // tiếp điểm kẻ từ điểm ngoài a0 tới đường tròn tâm a1 đi qua a2; a3 = 0|1
          var E = g(a[0]), C0 = g(a[1]), rr = d2(C0, g(a[2])), dd = d2(E, C0);
          if (dd <= rr + 1e-9) throw new Error('Điểm nằm trong đường tròn');
          var al = Math.acos(rr / dd) * (a[3] ? -1 : 1), ux = (E[0] - C0[0]) / dd, uy = (E[1] - C0[1]) / dd;
          p = [C0[0] + rr * (ux * Math.cos(al) - uy * Math.sin(al)), C0[1] + rr * (ux * Math.sin(al) + uy * Math.cos(al))];
        }
        else if (k === 'sec' || k === 'cl') {          // 'sec': giao điểm thứ hai của đường a2a3 (a2 trên đường tròn); 'cl': giao điểm thứ a4 (0|1)
          var Oc = g(a[0]), R = d2(Oc, g(a[1])), S = g(a[2]), T = g(a[3]), L = d2(S, T); if (L < 1e-9) throw new Error('Đường thẳng suy biến');
          var ux2 = (T[0] - S[0]) / L, uy2 = (T[1] - S[1]) / L, fx = S[0] - Oc[0], fy = S[1] - Oc[1];
          var bb = fx * ux2 + fy * uy2, cc = fx * fx + fy * fy - R * R, tq;
          if (k === 'sec') tq = -2 * bb;
          else { var ds = bb * bb - cc; if (ds < 0) throw new Error('Đường thẳng không cắt đường tròn'); tq = -bb + (a[4] ? 1 : -1) * Math.sqrt(ds); }
          p = [S[0] + tq * ux2, S[1] + tq * uy2];
        }
        else throw new Error('Phép dựng không hợp lệ: ' + k);
        P[id] = fin(p, id);
      });
      return P;
    }

    // ---- kiểm tra dữ liệu (dùng cho hình do AI dựng) ----
    var ITEMS = { seg: 2, circ: 2, arc: 3, ang: 3, rt: 3, tick: 2, par: 2, poly: 1, dot: 1 };
    function check(def) {
      if (!def || !Array.isArray(def.pts) || !Array.isArray(def.steps) || !def.steps.length) throw new Error('Thiếu điểm hoặc bước');
      if (def.pts.length > 30 || def.steps.length > 14) throw new Error('Hình quá phức tạp');
      var P = build(def);
      def.steps.forEach(function (st, i) {
        (st.show || []).forEach(function (id) { if (!P[id]) throw new Error('Bước ' + (i + 1) + ': điểm ' + id + ' chưa có'); });
        (st.draw || []).forEach(function (it) {
          if (!Array.isArray(it) || !ITEMS[it[0]]) throw new Error('Bước ' + (i + 1) + ': nét vẽ không hợp lệ');
          if (it[0] === 'poly') { if (!Array.isArray(it[1]) || it[1].length < 3 || it[1].some(function (id) { return !P[id]; })) throw new Error('Bước ' + (i + 1) + ': đa giác sai'); return; }
          for (var j = 1; j <= ITEMS[it[0]]; j++) if (!P[it[j]]) throw new Error('Bước ' + (i + 1) + ': điểm ' + it[j] + ' chưa có');
        });
      });
      return P;
    }

    // ---- khung nhìn ----
    function frame(def, P) {
      var xs = [], ys = [];
      function add(id) { var p = P[id]; if (p) { xs.push(p[0]); ys.push(p[1]); } }
      function addC(o, r) { xs.push(o[0] - r, o[0] + r); ys.push(o[1] - r, o[1] + r); }
      def.steps.forEach(function (st) {
        (st.show || []).forEach(add);
        (st.draw || []).forEach(function (it) {
          var k = it[0];
          if (k === 'seg') { add(it[1]); add(it[2]); }
          else if (k === 'poly') it[1].forEach(add);
          else if (k === 'circ' || k === 'arc') addC(P[it[1]], d2(P[it[1]], P[it[2]]));
        });
      });
      var minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs), miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
      var bw = Math.max(maxx - minx, 1e-6), bh = Math.max(maxy - miny, 1e-6);
      var s = Math.min((W - 2 * PAD) / bw, (HT - 2 * PAD) / bh), cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
      var shown = {}; def.steps.forEach(function (st) { (st.show || []).forEach(function (id) { shown[id] = 1; }); });
      var gx = 0, gy = 0, gn = 0; Object.keys(shown).forEach(function (id) { gx += P[id][0]; gy += P[id][1]; gn++; });
      return { s: s, X: function (x) { return W / 2 + (x - cx) * s; }, Y: function (y) { return HT / 2 - (y - cy) * s; }, g: gn ? [gx / gn, gy / gn] : [cx, cy] };
    }

    function f1(x) { return (Math.round(x * 10) / 10).toString(); }
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    // ---- vẽ một cảnh: các bước 0..cur; bước cur có hiệu ứng nếu anim ----
    function scene(def, P, F, cur, anim) {
      var L = { poly: [], curve: [], seg: [], mark: [], pt: [] }, first = {}, defCol = 0;
      function sx(id) { return F.X(P[id][0]); }
      function sy(id) { return F.Y(P[id][1]); }
      def.steps.forEach(function (st, si) {
        if (si > cur) return;
        var isNew = anim && si === cur, cls = isNew ? ' hh-new' : '';
        (st.show || []).forEach(function (id, j) {
          if (first[id] !== undefined) return;
          first[id] = si;
          var x = sx(id), y = sy(id), vx = x - F.X(F.g[0]), vy = y - F.Y(F.g[1]), n = Math.sqrt(vx * vx + vy * vy);
          var o = def.lab && def.lab[id];
          if (o) { vx = o[0]; vy = -o[1]; n = 1; } else if (n < 14) { vx = 0.7; vy = 0.7; n = 1; }
          vx /= n; vy /= n;
          var offset = F.dragKey===id ? 25 : 15; var lx = x + vx * offset, ly = y + vy * offset + 4.5, an = vx > 0.35 ? 'start' : vx < -0.35 ? 'end' : 'middle';
          if (an === 'start') lx -= 4; else if (an === 'end') lx += 4;
          L.pt.push('<g class="hh-pt' + (first[id] === cur && isNew ? ' hh-new hh-pop' : '') + '" style="--d:' + (j * 0.18).toFixed(2) + 's"><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="3.6"/>' +
            '<text x="' + f1(lx) + '" y="' + f1(ly) + '" text-anchor="' + an + '">' + esc(id) + '</text></g>');
        });
        (st.draw || []).forEach(function (it, j) {
          var k = it[0], op = (it[it.length - 1] && typeof it[it.length - 1] === 'object' && !Array.isArray(it[it.length - 1])) ? it[it.length - 1] : {};
          var col = COL[op.c] || null, dl = ' style="--d:' + (j * 0.4).toFixed(2) + 's"';
          if (k === 'seg') {
            var dash = op.d ? ' stroke-dasharray="6 5"' : '';
            L.seg.push('<line class="hh-seg ' + (op.d ? 'hh-fade' : 'hh-draw') + cls + '"' + dl + (op.d ? '' : ' pathLength="1"') + dash + ' x1="' + f1(sx(it[1])) + '" y1="' + f1(sy(it[1])) + '" x2="' + f1(sx(it[2])) + '" y2="' + f1(sy(it[2])) + '" stroke="' + (col || COL.seg) + '"/>');
          } else if (k === 'circ') {
            var cr = d2(P[it[1]], P[it[2]]) * F.s;
            L.curve.push('<circle class="hh-cir hh-draw' + cls + '"' + dl + ' pathLength="1" cx="' + f1(sx(it[1])) + '" cy="' + f1(sy(it[1])) + '" r="' + f1(cr) + '" stroke="' + (col || COL.circ) + '"/>');
          } else if (k === 'arc') {
            var O = P[it[1]], Pa = P[it[2]], Qa = P[it[3]], R = d2(O, Pa), a1 = Math.atan2(Pa[1] - O[1], Pa[0] - O[0]), a2 = Math.atan2(Qa[1] - O[1], Qa[0] - O[0]);
            var sw = a2 - a1; if (op.cw) { while (sw > 0) sw -= 2 * Math.PI; while (sw <= -2 * Math.PI) sw += 2 * Math.PI; } else { while (sw < 0) sw += 2 * Math.PI; while (sw >= 2 * Math.PI) sw -= 2 * Math.PI; }
            var x1 = F.X(O[0] + R * Math.cos(a1)), y1 = F.Y(O[1] + R * Math.sin(a1)), x2 = F.X(O[0] + R * Math.cos(a2)), y2 = F.Y(O[1] + R * Math.sin(a2));
            L.curve.push('<path class="hh-arc hh-draw' + cls + '"' + dl + ' pathLength="1" fill="none" stroke="' + (col || COL.o) + '" d="M' + f1(x1) + ' ' + f1(y1) + ' A' + f1(R * F.s) + ' ' + f1(R * F.s) + ' 0 ' + (Math.abs(sw) > Math.PI ? 1 : 0) + ' ' + (op.cw ? 1 : 0) + ' ' + f1(x2) + ' ' + f1(y2) + '"/>');
          } else if (k === 'poly') {
            L.poly.push('<polygon class="hh-poly hh-fade' + cls + '"' + dl + ' fill="' + (col || COL.o) + '" points="' + it[1].map(function (id) { return f1(sx(id)) + ',' + f1(sy(id)); }).join(' ') + '"/>');
          } else if (k === 'ang' || k === 'rt') {
            var vxs = sx(it[1]), vys = sy(it[1]), pu = [sx(it[2]) - vxs, sy(it[2]) - vys], qu = [sx(it[3]) - vxs, sy(it[3]) - vys];
            var pl = Math.sqrt(pu[0] * pu[0] + pu[1] * pu[1]) || 1, ql = Math.sqrt(qu[0] * qu[0] + qu[1] * qu[1]) || 1;
            pu = [pu[0] / pl, pu[1] / pl]; qu = [qu[0] / ql, qu[1] / ql];
            if (k === 'rt') {
              var a = 11, c1 = [vxs + pu[0] * a, vys + pu[1] * a], c2 = [vxs + qu[0] * a, vys + qu[1] * a], c3 = [c1[0] + qu[0] * a, c1[1] + qu[1] * a];
              L.mark.push('<path class="hh-rt hh-fade' + cls + '"' + dl + ' d="M' + f1(c1[0]) + ' ' + f1(c1[1]) + ' L' + f1(c3[0]) + ' ' + f1(c3[1]) + ' L' + f1(c2[0]) + ' ' + f1(c2[1]) + '" stroke="' + (col || COL.p) + '" fill="' + (col || COL.p) + '"/>');
            } else {
              var lab = it[4] && typeof it[4] === 'string' ? it[4] : '', cnt = typeof it[5] === 'number' ? it[5] : 1;
              var cr2 = pu[0] * qu[1] - pu[1] * qu[0], ccol = col || ['#DC2626', '#15803D', '#7C3AED', '#EA580C'][(defCol++) % 4];
              if (op.c === undefined && lab) { var key = '__' + lab; if (!def._cl) def._cl = {}; if (def._cl[key] === undefined) def._cl[key] = ccol; ccol = def._cl[key]; }
              for (var m = 0; m < cnt; m++) {
                var rad = 24 + m * 5, ax = vxs + pu[0] * rad, ay = vys + pu[1] * rad, bx = vxs + qu[0] * rad, by = vys + qu[1] * rad;
                L.mark.push('<path class="hh-ang hh-draw' + cls + '"' + dl + ' pathLength="1" fill="none" stroke="' + ccol + '" d="M' + f1(ax) + ' ' + f1(ay) + ' A' + rad + ' ' + rad + ' 0 0 ' + (cr2 > 0 ? 1 : 0) + ' ' + f1(bx) + ' ' + f1(by) + '"/>');
              }
              if (lab) {
                var bx2 = pu[0] + qu[0], by2 = pu[1] + qu[1], bl = Math.sqrt(bx2 * bx2 + by2 * by2);
                if (bl < 0.2) { bx2 = -pu[1]; by2 = pu[0]; bl = 1; }
                var rl = 24 + (cnt - 1) * 5 + 13;
                L.mark.push('<text class="hh-al hh-fade' + cls + '"' + dl + ' fill="' + ccol + '" text-anchor="middle" x="' + f1(vxs + bx2 / bl * rl) + '" y="' + f1(vys + by2 / bl * rl + 4) + '">' + esc(lab) + '</text>');
              }
            }
          } else if (k === 'tick' || k === 'par') {
            var n = typeof it[3] === 'number' ? it[3] : 1, mx = (sx(it[1]) + sx(it[2])) / 2, my = (sy(it[1]) + sy(it[2])) / 2;
            var dx = sx(it[2]) - sx(it[1]), dy = sy(it[2]) - sy(it[1]), dl2 = Math.sqrt(dx * dx + dy * dy) || 1; dx /= dl2; dy /= dl2;
            var nx = -dy, ny = dx, path = '';
            for (var t = 0; t < n; t++) {
              var off = (t - (n - 1) / 2) * 7, bx3 = mx + dx * off, by3 = my + dy * off;
              if (k === 'tick') path += 'M' + f1(bx3 - nx * 6) + ' ' + f1(by3 - ny * 6) + ' L' + f1(bx3 + nx * 6) + ' ' + f1(by3 + ny * 6) + ' ';
              else path += 'M' + f1(bx3 - dx * 4 - nx * 5) + ' ' + f1(by3 - dy * 4 - ny * 5) + ' L' + f1(bx3 + dx * 3) + ' ' + f1(by3 + dy * 3) + ' L' + f1(bx3 - dx * 4 + nx * 5) + ' ' + f1(by3 - dy * 4 + ny * 5) + ' ';
            }
            L.mark.push('<path class="hh-tk hh-fade' + cls + '"' + dl + ' fill="none" stroke="' + (col || COL.r) + '" d="' + path + '"/>');
          } else if (k === 'dot') {
            L.mark.push('<circle class="hh-ring hh-fade' + cls + '"' + dl + ' cx="' + f1(sx(it[1])) + '" cy="' + f1(sy(it[1])) + '" r="9" fill="none" stroke="' + (col || COL.o) + '"/>');
          }
        });
      });
      return L.poly.join('') + L.curve.join('') + L.seg.join('') + L.mark.join('') + L.pt.join('');
    }

    function svgOf(def, P, F, cur, anim) {
      return '<svg class="hh-svg" preserveAspectRatio="xMidYMid meet" viewBox="0 0 ' + W + ' ' + HT + '" role="img" aria-label="' + esc(def.ten || 'Hình học') + '">' +
        '<defs><pattern id="hhg" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#E3E8F2" stroke-width="1"/></pattern></defs>' +
        '<rect width="' + W + '" height="' + HT + '" fill="#FCFDFF"/><rect width="' + W + '" height="' + HT + '" fill="url(#hhg)"/>' +
        scene(def, P, F, cur, anim) + '</svg>';
    }

    // Each lesson has one independent parameter. Rebuild dependent points with build().
    // explore xử lý thao tác di chuyển điểm và tính lại các đại lượng hiển thị khi khám phá hình.
    function explore(el,def,stage,stop,update){
      const configs={
        'goc-noi-tiep-90':['C',24,156,62,'trên nửa đường tròn','Khi hai cạnh AC và BC thay đổi, góc ACB có đổi không?',t=>({C:['rot','O','B',t]}), (d,a)=>[['AC',d('AC')],['BC',d('BC')],['∠ACB',a('ACB'),'°']]],
        'cung-chung-goc':['C',70,186,110,'trên cung phía trên AB','Hai góc cùng chắn cung AB thay đổi thế nào khi C di chuyển?',t=>({C:['rot','O','B',t+36.86989764584402],D:['rot','O','B',68.86989764584402]}),(d,a)=>[['AC',d('AC')],['∠ACB',a('ACB'),'°'],['∠ADB',a('ADB'),'°']]],
        'bcef-noi-tiep':['A',1.5,3.25,2.4,'sang trái hoặc phải','E và F di chuyển. Khoảng cách từ chúng đến trung điểm M có đổi không?',t=>({A:[[t,5.6]]}),d=>[['BE',d('BE')],['ME',d('ME')],['MF',d('MF')]]],
        'hai-tiep-tuyen':['A',4.35,9,7.2,'ra xa hoặc lại gần O','So sánh hai đoạn tiếp tuyến AB và AC khi A di chuyển.',t=>({A:[[t,.8]]}),d=>[['OA',d('OA')],['AB',d('AB')],['AC',d('AC')]]],
        'he-thuc-luong':['A',1,8,2,'trên cung đường kính BC','So sánh bình phương đường cao với tích hai hình chiếu.',t=>({A:[[t,Math.sqrt(t*(9-t))]]}),d=>[['AH',d('AH')],['AH²',d('AH')**2],['BH × HC',d('BH')*d('HC')]]],
        'tiep-tuyen-cat-tuyen':['M',-8.7,-4.1,-7,'dọc theo đường thẳng MO','Khi M dịch chuyển, MA² và MB × MC có còn bằng nhau?',t=>({M:[[t,0]]}),d=>[['MA',d('MA')],['MA²',d('MA')**2],['MB × MC',d('MB')*d('MC')]]],
        'duong-kinh-day':['B',14,62,35,'trên đường tròn để thay đổi dây AB','Khi dây dài hơn, OH thay đổi thế nào? So sánh HA và HB.',t=>({A:['rot','O','X',160-t],B:['rot','O','X',t]}),d=>[['OH',d('OH')],['HA',d('HA')],['HB',d('HB')]]],
        'ta-let-dong-dang':['D',.18,.81,.4,'dọc theo cạnh AB','E tự dịch chuyển để DE song song với BC. Ba tỉ số có quan hệ gì?',t=>({D:['lin','A','B',t],E:['lin','A','C',t]}),d=>[['AD / AB',d('AD')/d('AB')],['AE / AC',d('AE')/d('AC')],['DE / BC',d('DE')/d('BC')]]],
        'tiep-tuyen-day-cung':['B',305,393,340,'trên đường tròn','So sánh góc tạo bởi tiếp tuyến và dây cung với góc nội tiếp cùng chắn cung AB.',t=>({B:['rot','O','X',t]}),(d,a)=>[['AB',d('AB')],['∠TAB',a('TAB'),'°'],['∠ACB',a('ACB'),'°']]]
      };
      const cfg=configs[def.id];if(!cfg)return;
      const [key,lo,hi,start,direction,prompt,move,read]=cfg;
      function points(t){
        const overrides=move(t);
        return build({pts:def.pts.map(row=>overrides[row[0]]?[row[0],...overrides[row[0]]]:row)});
      }
      // One fixed scale throughout a drag, including all auxiliary circles.
      const samples=Array.from({length:161},(_,i)=>points(lo+(hi-lo)*i/160));
      const bounds=[Infinity,-Infinity,Infinity,-Infinity];
      for(const p of samples){
        const f=frame(def,p),cx=(W/2-f.X(0))/f.s,cy=(f.Y(0)-HT/2)/f.s;
        const w=(W/2-PAD)/f.s,h=(HT/2-PAD)/f.s;
        bounds[0]=Math.min(bounds[0],cx-w);bounds[1]=Math.max(bounds[1],cx+w);
        bounds[2]=Math.min(bounds[2],cy-h);bounds[3]=Math.max(bounds[3],cy+h);
      }
      const [l,r,b,u]=bounds,s=Math.min((W-2*PAD)/(r-l),(HT-2*PAD)/(u-b));
      const f={dragKey:key,s,X:x=>W/2+s*(x-(l+r)/2),Y:y=>HT/2-s*(y-(b+u)/2),g:frame(def,points(start)).g};
      const pos=p=>[f.X(p[key][0]),f.Y(p[key][1])],track=samples.map(pos);
      const root=el.querySelector('.hh'),bar=document.createElement('div'),panel=document.createElement('div');
      bar.className='hx-tabs';panel.className='hx-panel';
      bar.innerHTML='<button type="button">Kéo điểm khám phá</button><button type="button">Lời giải từng bước</button>';
      panel.innerHTML='<div class="hx-tag">THỬ KÉO ĐIỂM '+key+'</div><strong>'+prompt+'</strong><p>Kéo điểm '+key+' màu cam '+direction+' hoặc dùng thanh trượt.</p>'+
        '<input type="range" min="0" max="160" step="1" aria-label="Vị trí điểm '+key+'"><div class="hx-values"></div>'+
        '<div class="hx-actions"><button type="button">Ghim số đo</button><button type="button">Đặt lại</button></div><small>Số đo làm tròn đến 2 chữ số thập phân. Chọn lời giải để xem chứng minh.</small>';
      root.prepend(bar);stage.after(panel);
      const [lab,proof]=bar.children,[pin,reset]=panel.querySelectorAll('button'),slider=panel.querySelector('input'),values=panel.querySelector('.hx-values');
      const stepNodes=[...root.children].filter(x=>x!==bar&&x!==stage&&x!==panel&& !x.classList.contains('on10-tools'));
      let active=false,drag=null,pinned=null,now=start,last=[],raf=0;
      const format=x=>Number(x.toFixed(9)).toLocaleString('vi-VN',{maximumFractionDigits:2});
      function measure(p){
        const d=k=>d2(p[k[0]],p[k[1]]);
        const angle=k=>{
          const [a,c,b]=[...k].map(i=>p[i]),x=a[0]-c[0],y=a[1]-c[1],z=b[0]-c[0],w=b[1]-c[1];
          return Math.atan2(Math.abs(x*w-y*z),x*z+y*w)*180/Math.PI;
        };
        return read(d,angle);
      }
      function paint(){
        if(!active)return;
        const p=points(now),[x,y]=pos(p);
        const handle='<g class="hx-handle" transform="translate('+x+' '+y+')"><circle r="28" fill="transparent"/><circle r="13" fill="#ff9c241f" stroke="#c44d09" stroke-width="2"/><circle r="8" fill="#ee640d" stroke="white" stroke-width="2"/></g>';
        stage.innerHTML=svgOf(def,p,f,def.steps.length-1,false).replace('</svg>',handle+'</svg>');
        last=measure(p);
        values.innerHTML=last.map(([name,num,unit=''],i)=>'<div><span>'+name+'</span><b>'+format(num)+unit+'</b>'+(pinned?'<small>Đã ghim<br>'+format(pinned[i][1])+unit+'</small>':'')+'</div>').join('');
        slider.value=Math.round((now-lo)*160/(hi-lo));
        slider.setAttribute('aria-valuetext',last.map(([name,num,unit=''])=>name+' '+format(num)+unit).join(', '));
      }
      function toggle(on){
        stop();active=on;drag=null;
        lab.setAttribute('aria-pressed',String(on));proof.setAttribute('aria-pressed',String(!on));
        panel.hidden=!on;root.classList.toggle('hx-live',on);
        stepNodes.forEach(n=>n.hidden=on);
        if(on)paint();else update(points(now),f);
      }
      lab.onclick=()=>toggle(true);proof.onclick=()=>toggle(false);
      slider.oninput=()=>{now=lo+(hi-lo)*Number(slider.value)/160;paint();};
      pin.onclick=()=>{pinned=pinned?null:last;pin.textContent=pinned?'Bỏ ghim':'Ghim số đo';paint();};
      reset.onclick=()=>{now=start;pinned=null;pin.textContent='Ghim số đo';paint();};
      function follow(e){
        if(!active||drag!==e.pointerId)return;
        const svg=stage.querySelector('svg'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
        const q=pt.matrixTransform(svg.getScreenCTM().inverse());
        let best=Infinity,index=0;
        track.forEach(([x,y],i)=>{const d=(x-q.x)**2+(y-q.y)**2;if(d<best){best=d;index=i;}});
        now=lo+(hi-lo)*index/160;
        if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint();});
      }
      stage.addEventListener('pointerdown',e=>{
        if(!active||drag!==null||e.button!==0||!e.target.closest('.hx-handle'))return;
        e.preventDefault();drag=e.pointerId;stage.setPointerCapture(drag);
      });
      stage.addEventListener('pointermove',follow);
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(ev,e=>{if(drag===e.pointerId)drag=null;});
      toggle(true);
    }
    // ---- trình phát: nút Bước tiếp / Bước trước / Tự chạy ----
    // mount gắn hình và lời giải vào trang. show cập nhật bước khi học sinh bấm chuyển hoặc bật tự chạy.
    function mount(el, def, opt) {
      opt = opt || {};
      var P = check(def), F = frame(def, P), n = def.steps.length, cur = 0, timer = null;
      el.innerHTML =
        '<div class="hh">' +
          '<div class="hh-stage" tabindex="0" aria-label="Hình vẽ từng bước"></div>' + on10Zoom() +
          '<div class="hh-say" aria-live="polite"><div class="hh-sn"></div><div class="hh-txt"></div><div class="hh-why" hidden></div></div>' +
          '<div class="hh-dots" role="tablist" aria-label="Các bước">' + def.steps.map(function (_, i) { return '<button type="button" class="hh-dot" data-i="' + i + '" aria-label="Bước ' + (i + 1) + '"></button>'; }).join('') + '</div>' +
          '<div class="hh-ctl">' +
            '<button type="button" class="btn" data-a="reset" title="Về bước đầu">⟲ Làm lại</button>' +
            '<button type="button" class="btn" data-a="prev">‹ Bước trước</button>' +
            '<button type="button" class="btn btn-primary" data-a="next">Bước tiếp ›</button>' +
            '<button type="button" class="btn" data-a="play">▶ Tự chạy</button>' +
          '</div>' +
        '</div>';
      var stage = el.querySelector('.hh-stage'), sn = el.querySelector('.hh-sn'), tx = el.querySelector('.hh-txt'), why = el.querySelector('.hh-why');
      var bNext = el.querySelector('[data-a=next]'), bPrev = el.querySelector('[data-a=prev]'), bPlay = el.querySelector('[data-a=play]');
      function stop() { if (timer) { clearInterval(timer); timer = null; } bPlay.textContent = '▶ Tự chạy'; }
      function show(i, anim) {
        cur = Math.max(0, Math.min(n - 1, i));
        stage.innerHTML = svgOf(def, P, F, cur, anim !== false);
        var st = def.steps[cur];
        sn.textContent = 'Bước ' + (cur + 1) + '/' + n + (cur === n - 1 ? ' · Kết luận' : '');
        tx.innerHTML = R.block(st.say || '');
        why.hidden = !st.why; why.innerHTML = st.why ? '<b>Căn cứ:</b> ' + R.inline(st.why) : '';
        el.querySelectorAll('.hh-dot').forEach(function (d, k) { d.classList.toggle('on', k === cur); d.classList.toggle('done', k < cur); });
        bPrev.disabled = cur === 0; bNext.disabled = cur === n - 1;
        if (cur === n - 1) stop();
        if (opt.onStep) opt.onStep(cur, n);
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a],[data-i]'); if (!b || !el.contains(b)) return;
        var a = b.getAttribute('data-a');
        if (b.hasAttribute('data-i')) { stop(); show(+b.getAttribute('data-i'), +b.getAttribute('data-i') === cur + 1); return; }
        if (a === 'next') { stop(); show(cur + 1); }
        else if (a === 'prev') { stop(); show(cur - 1, false); }
        else if (a === 'reset') { stop(); show(0); }
        else if (a === 'play') {
          if (timer) { stop(); return; }
          if (cur === n - 1) show(0);
          bPlay.textContent = '❚❚ Tạm dừng';
          timer = setInterval(function () { if (!document.body.contains(el)) { stop(); return; } show(cur + 1); }, 5200);
        }
      });
      el.setAttribute('tabindex', '0');
      el.addEventListener('keydown', function (e) {
        if(stage.closest('.hx-live')||e.target.matches('input,button,select,textarea'))return;
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); stop(); show(cur + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); show(cur - 1, false); }
      });
      show(0);
      if(opt.dynamic)explore(el,def,stage,stop,(points,frameNow)=>{P=points;F=frameNow;show(cur,false);});
      return { show: show, stop: stop, steps: n, cur: function () { return cur; } };
    }

    // ---- ảnh xem trước (bước cuối, không hiệu ứng) ----
    function thumb(def) { var P = check(def), F = frame(def, P); return svgOf(def, P, F, def.steps.length - 1, false); }

    // ====================== THƯ VIỆN BÀI MẪU ======================
    var LESSONS = [
      { id: 'goc-noi-tiep-90', ten: 'Góc nội tiếp chắn nửa đường tròn', dang: 'Đường tròn', muc: 1,
        de: 'Cho đường tròn $(O)$ đường kính $AB$, điểm $C$ thuộc đường tròn ($C$ khác $A$, $B$). Chứng minh $\\widehat{ACB} = 90^\\circ$.',
        pts: [['O', [0, 0]], ['A', [-4, 0]], ['B', [4, 0]], ['C', 'rot', 'O', 'B', 62]],
        lab: { O: [0, -1] },
        steps: [
          { show: ['O', 'A', 'B'], draw: [['circ', 'O', 'A'], ['seg', 'A', 'B']], say: 'Vẽ đường tròn $(O)$ và đường kính $AB$ (đi qua tâm $O$).' },
          { show: ['C'], draw: [['seg', 'A', 'C'], ['seg', 'C', 'B']], say: 'Lấy $C$ bất kì trên đường tròn rồi nối $CA$, $CB$. Cần chứng minh $\\widehat{ACB} = 90^\\circ$.' },
          { draw: [['seg', 'O', 'C', { d: 1 }], ['tick', 'O', 'A', 1], ['tick', 'O', 'B', 1], ['tick', 'O', 'C', 1]], say: 'Nối $OC$. Ba đoạn $OA$, $OB$, $OC$ đều bằng bán kính $R$.', why: '$A, B, C$ cùng thuộc $(O)$' },
          { draw: [['ang', 'A', 'O', 'C', '\u03b1'], ['ang', 'C', 'A', 'O', '\u03b1']], say: '$\\triangle OAC$ cân tại $O$ nên hai góc ở đáy bằng nhau: $\\widehat{OAC} = \\widehat{OCA} = \\alpha$.', why: 'tam giác cân có hai cạnh bên bằng nhau' },
          { draw: [['ang', 'B', 'O', 'C', '\u03b2'], ['ang', 'C', 'O', 'B', '\u03b2']], say: '$\\triangle OBC$ cân tại $O$ nên $\\widehat{OBC} = \\widehat{OCB} = \\beta$.', why: 'tam giác cân có hai cạnh bên bằng nhau' },
          { draw: [['poly', ['A', 'C', 'B'], { c: 'g' }]], say: 'Trong $\\triangle ABC$, tổng ba góc bằng $180^\\circ$: $\\alpha + \\beta + (\\alpha + \\beta) = 180^\\circ$, suy ra $\\alpha + \\beta = 90^\\circ$.', why: 'tổng ba góc trong tam giác bằng $180^\\circ$' },
          { draw: [['rt', 'C', 'A', 'B']], say: 'Mà $\\widehat{ACB} = \\alpha + \\beta$ nên $\\widehat{ACB} = 90^\\circ$.\n\n**Kết luận:** góc nội tiếp chắn nửa đường tròn bằng $90^\\circ$. Ngược lại, nếu $\\widehat{ACB} = 90^\\circ$ thì $AB$ là đường kính.' }
        ] },

      { id: 'cung-chung-goc', ten: 'Hai góc nội tiếp cùng chắn một cung', dang: 'Đường tròn', muc: 1,
        de: 'Cho đường tròn $(O)$, dây $AB$. Hai điểm $C$, $D$ nằm cùng phía với $AB$ trên đường tròn. Chứng minh $\\widehat{ACB} = \\widehat{ADB}$.',
        pts: [['O', [0, 0]], ['A', [-3.2, -2.4]], ['B', [3.2, -2.4]], ['C', [-1.368, 3.759]], ['D', [2, 3.4641]]],
        lab: { O: [0, -1] },
        steps: [
          { show: ['O', 'A', 'B'], draw: [['circ', 'O', 'A'], ['seg', 'A', 'B']], say: 'Vẽ đường tròn $(O)$ và dây $AB$.' },
          { show: ['C'], draw: [['seg', 'A', 'C'], ['seg', 'C', 'B'], ['ang', 'C', 'A', 'B', '\u03b1']], say: 'Lấy $C$ trên cung lớn $AB$. Góc nội tiếp $\\widehat{ACB}$ chắn cung nhỏ $AB$.' },
          { show: ['D'], draw: [['seg', 'A', 'D'], ['seg', 'D', 'B'], ['ang', 'D', 'A', 'B', '\u03b1']], say: 'Lấy thêm $D$ cùng phía với $C$. Góc nội tiếp $\\widehat{ADB}$ cũng chắn cung nhỏ $AB$.' },
          { draw: [['arc', 'O', 'A', 'B', { c: 'o' }]], say: 'Cả hai góc đều chắn **cùng một cung** $AB$ (cung màu cam).' },
          { draw: [['seg', 'O', 'A', { d: 1 }], ['seg', 'O', 'B', { d: 1 }], ['ang', 'O', 'A', 'B', '2\u03b1']], say: 'Góc ở tâm cùng chắn cung $AB$ có số đo bằng $\\widehat{AOB}$. Mỗi góc nội tiếp bằng **một nửa** góc ở tâm.', why: 'góc nội tiếp bằng nửa số đo cung bị chắn' },
          { say: 'Vậy $\\widehat{ACB} = \\widehat{ADB} = \\dfrac{1}{2}\\widehat{AOB}$.\n\n**Kết luận:** các góc nội tiếp cùng chắn một cung thì bằng nhau. Đảo lại: hai điểm $C$, $D$ cùng phía $AB$ nhìn $AB$ dưới góc bằng nhau thì $A, B, C, D$ cùng thuộc một đường tròn.' }
        ] },

      { id: 'bcef-noi-tiep', ten: 'Chứng minh tứ giác nội tiếp từ hai đường cao', dang: 'Tứ giác nội tiếp', muc: 2,
        de: 'Cho tam giác nhọn $ABC$, hai đường cao $BE$, $CF$ cắt nhau tại $H$. Chứng minh: a) $BCEF$ nội tiếp; b) $AEHF$ nội tiếp; c) $AH \\perp BC$.',
        pts: [['B', [0, 0]], ['C', [8, 0]], ['A', [2.4, 5.6]], ['E', 'foot', 'B', 'A', 'C'], ['F', 'foot', 'C', 'A', 'B'], ['H', 'inter', 'B', 'E', 'C', 'F'],
          ['M', 'mid', 'B', 'C'], ['N', 'mid', 'A', 'H'], ['D', 'foot', 'A', 'B', 'C']],
        lab: { H: [-1, -0.4], M: [0, -1], N: [1, 0.2], D: [0, -1] },
        steps: [
          { show: ['A', 'B', 'C'], draw: [['seg', 'A', 'B'], ['seg', 'B', 'C'], ['seg', 'C', 'A']], say: 'Vẽ tam giác nhọn $ABC$.' },
          { show: ['E', 'F', 'H'], draw: [['seg', 'B', 'E'], ['seg', 'C', 'F'], ['rt', 'E', 'B', 'C'], ['rt', 'F', 'C', 'B']], say: 'Kẻ đường cao $BE \\perp AC$ và $CF \\perp AB$; chúng cắt nhau tại $H$.' },
          { draw: [['seg', 'E', 'F', { d: 1 }], ['poly', ['B', 'C', 'E', 'F'], { c: 'a' }]], say: '**a) $BCEF$ nội tiếp.** Xét tứ giác $BCEF$: $\\widehat{BEC} = 90^\\circ$ và $\\widehat{BFC} = 90^\\circ$ — hai đỉnh $E$, $F$ cùng nhìn đoạn $BC$ dưới một góc vuông.' },
          { show: ['M'], draw: [['seg', 'M', 'E', { d: 1 }], ['seg', 'M', 'F', { d: 1 }], ['tick', 'M', 'B', 1], ['tick', 'M', 'C', 1], ['tick', 'M', 'E', 1], ['tick', 'M', 'F', 1]], say: 'Gọi $M$ là trung điểm $BC$. Trong $\\triangle BEC$ vuông tại $E$, $EM$ là trung tuyến ứng với cạnh huyền nên $ME = \\dfrac{BC}{2}$. Tương tự $MF = \\dfrac{BC}{2}$.', why: 'trung tuyến ứng với cạnh huyền bằng nửa cạnh huyền' },
          { draw: [['circ', 'M', 'B']], say: 'Vậy $MB = MC = ME = MF$: bốn điểm $B, C, E, F$ cùng thuộc đường tròn tâm $M$, đường kính $BC$.\n\n**Kết luận a):** tứ giác $BCEF$ nội tiếp.' },
          { show: ['N'], draw: [['rt', 'E', 'A', 'B'], ['rt', 'F', 'A', 'C'], ['circ', 'N', 'A', { c: 'g' }]], say: '**b) $AEHF$ nội tiếp.** Có $\\widehat{AEH} = 90^\\circ$ và $\\widehat{AFH} = 90^\\circ$ nên $\\widehat{AEH} + \\widehat{AFH} = 180^\\circ$. Tứ giác $AEHF$ nội tiếp đường tròn đường kính $AH$ (tâm $N$ là trung điểm $AH$).', why: 'tứ giác có tổng hai góc đối bằng $180^\\circ$ thì nội tiếp' },
          { show: ['D'], draw: [['seg', 'A', 'D'], ['rt', 'D', 'A', 'C']], say: '**c) $AH \\perp BC$.** $H$ là giao của hai đường cao $BE$, $CF$ nên $H$ là **trực tâm** $\\triangle ABC$. Do đó $AH$ cũng là đường cao: $AH \\perp BC$ tại $D$.', why: 'ba đường cao của tam giác đồng quy tại trực tâm' }
        ] },

      { id: 'hai-tiep-tuyen', ten: 'Hai tiếp tuyến cắt nhau', dang: 'Tiếp tuyến', muc: 2,
        de: 'Từ điểm $A$ nằm ngoài $(O; R)$ kẻ hai tiếp tuyến $AB$, $AC$ ($B$, $C$ là tiếp điểm). Chứng minh: a) $ABOC$ nội tiếp; b) $OA \\perp BC$ tại $H$; c) $AB^2 = AH \\cdot AO$.',
        pts: [['O', [0, 0]], ['X', [3, 0]], ['A', [7.2, 0.8]], ['B', 'tan', 'A', 'O', 'X', 0], ['C', 'tan', 'A', 'O', 'X', 1], ['H', 'inter', 'O', 'A', 'B', 'C'], ['P', 'mid', 'O', 'A']],
        lab: { O: [-1, -0.5], H: [0, 1.2] },
        steps: [
          { show: ['O', 'A'], draw: [['circ', 'O', 'X']], say: 'Cho đường tròn $(O)$ và điểm $A$ nằm ngoài đường tròn.' },
          { show: ['B', 'C'], draw: [['seg', 'A', 'B'], ['seg', 'A', 'C']], say: 'Kẻ hai tiếp tuyến $AB$, $AC$ với $B$, $C$ là các tiếp điểm.' },
          { draw: [['seg', 'O', 'B'], ['seg', 'O', 'C'], ['rt', 'B', 'O', 'A'], ['rt', 'C', 'O', 'A']], say: 'Nối $OB$, $OC$. Tiếp tuyến vuông góc với bán kính tại tiếp điểm nên $OB \\perp AB$, $OC \\perp AC$.', why: 'tiếp tuyến vuông góc với bán kính đi qua tiếp điểm' },
          { draw: [['seg', 'O', 'A', { d: 1 }], ['circ', 'P', 'A', { c: 'g' }]], say: '**a)** $\\widehat{ABO} + \\widehat{ACO} = 90^\\circ + 90^\\circ = 180^\\circ$ nên $ABOC$ nội tiếp, đường tròn đường kính $OA$ (màu xanh lá).', why: 'tổng hai góc đối bằng $180^\\circ$' },
          { show: ['H'], draw: [['seg', 'B', 'C'], ['tick', 'A', 'B', 1], ['tick', 'A', 'C', 1], ['tick', 'O', 'B', 2], ['tick', 'O', 'C', 2], ['rt', 'H', 'O', 'B']], say: '**b)** Hai tiếp tuyến cắt nhau nên $AB = AC$; lại có $OB = OC = R$. Do đó $OA$ là đường trung trực của $BC$, suy ra $OA \\perp BC$ tại trung điểm $H$.', why: 'tính chất hai tiếp tuyến cắt nhau' },
          { draw: [['poly', ['B', 'H', 'A'], { c: 'o' }]], say: '**c)** Trong $\\triangle OBA$ vuông tại $B$ có đường cao $BH$. Theo hệ thức lượng: $AB^2 = AH \\cdot AO$.', why: 'hệ thức lượng: cạnh góc vuông bình phương bằng hình chiếu nhân cạnh huyền' }
        ] },

      { id: 'he-thuc-luong', ten: 'Hệ thức lượng trong tam giác vuông', dang: 'Tam giác đồng dạng', muc: 1,
        de: 'Tam giác $ABC$ vuông tại $A$, đường cao $AH$. Chứng minh $AB^2 = BH \\cdot BC$, $AC^2 = CH \\cdot BC$ và $AH^2 = BH \\cdot HC$.',
        pts: [['B', [0, 0]], ['C', [9, 0]], ['A', [2, 3.7417]], ['H', 'foot', 'A', 'B', 'C']],
        lab: { H: [0, -1] },
        steps: [
          { show: ['A', 'B', 'C'], draw: [['seg', 'A', 'B'], ['seg', 'B', 'C'], ['seg', 'C', 'A'], ['rt', 'A', 'B', 'C']], say: 'Vẽ tam giác $ABC$ vuông tại $A$.' },
          { show: ['H'], draw: [['seg', 'A', 'H'], ['rt', 'H', 'A', 'C']], say: 'Kẻ đường cao $AH \\perp BC$ ($H$ thuộc $BC$). Hình chia thành hai tam giác nhỏ $HBA$ và $HAC$.' },
          { draw: [['poly', ['H', 'B', 'A'], { c: 'o' }], ['ang', 'B', 'H', 'A', '\u03b2']], say: 'So sánh $\\triangle HBA$ và $\\triangle ABC$: chung góc $B$, và $\\widehat{BHA} = \\widehat{BAC} = 90^\\circ$.\n\nSuy ra $\\triangle HBA \\sim \\triangle ABC$ (g.g).', why: 'hai tam giác có hai cặp góc bằng nhau thì đồng dạng' },
          { say: 'Từ $\\triangle HBA \\sim \\triangle ABC$: $\\dfrac{BH}{BA} = \\dfrac{BA}{BC}$, tức là\n\n$$AB^2 = BH \\cdot BC.$$' },
          { draw: [['poly', ['H', 'A', 'C'], { c: 'g' }], ['ang', 'C', 'A', 'H', '\u03b3']], say: 'Tương tự $\\triangle HAC \\sim \\triangle ABC$ (chung góc $C$, cùng có một góc vuông) nên $\\dfrac{CH}{CA} = \\dfrac{CA}{CB}$, tức là\n\n$$AC^2 = CH \\cdot BC.$$' },
          { draw: [['ang', 'A', 'H', 'C', '\u03b2'], ['ang', 'A', 'B', 'H', '\u03b3']], say: 'Ta có $\\widehat{BAH} = \\widehat{C}$ và $\\widehat{HAC} = \\widehat{B}$ (cùng phụ với góc còn lại) nên $\\triangle HBA \\sim \\triangle HAC$.\n\nSuy ra $\\dfrac{HB}{HA} = \\dfrac{HA}{HC}$, tức là\n\n$$AH^2 = BH \\cdot HC.$$', why: 'hai góc cùng phụ với một góc thì bằng nhau' }
        ] },

      { id: 'tiep-tuyen-cat-tuyen', ten: 'Tiếp tuyến và cát tuyến: MA² = MB·MC', dang: 'Tiếp tuyến', muc: 3,
        de: 'Từ $M$ ngoài $(O)$ kẻ tiếp tuyến $MA$ và cát tuyến $MBC$ ($B$ nằm giữa $M$ và $C$). Chứng minh $MA^2 = MB \\cdot MC$.',
        pts: [['O', [0, 0]], ['X', [3, 0]], ['M', [-7, 0]], ['Q', [0, 1.2]], ['A', 'tan', 'M', 'O', 'X', 0], ['B', 'cl', 'O', 'X', 'M', 'Q', 0], ['C', 'cl', 'O', 'X', 'M', 'Q', 1]],
        lab: { O: [0, -1] },
        steps: [
          { show: ['O', 'M'], draw: [['circ', 'O', 'X']], say: 'Vẽ đường tròn $(O)$ và điểm $M$ nằm ngoài đường tròn.' },
          { show: ['A'], draw: [['seg', 'M', 'A'], ['seg', 'O', 'A', { d: 1 }], ['rt', 'A', 'O', 'M']], say: 'Kẻ tiếp tuyến $MA$ ($A$ là tiếp điểm).' },
          { show: ['B', 'C'], draw: [['seg', 'M', 'C']], say: 'Kẻ cát tuyến $MBC$ cắt đường tròn tại $B$ và $C$.' },
          { draw: [['seg', 'A', 'B'], ['seg', 'A', 'C']], say: 'Nối $AB$ và $AC$ để tạo hai tam giác $MAB$ và $MCA$.' },
          { draw: [['poly', ['M', 'A', 'B'], { c: 'o' }], ['poly', ['M', 'C', 'A'], { c: 'a' }], ['ang', 'M', 'A', 'C', '\u03b8'], ['ang', 'A', 'M', 'B', '\u03b1'], ['ang', 'C', 'A', 'B', '\u03b1']],
            say: 'Xét $\\triangle MAB$ và $\\triangle MCA$: có $\\widehat{M}$ chung và $\\widehat{MAB} = \\widehat{MCA}$ (góc tạo bởi tia tiếp tuyến và dây cung bằng góc nội tiếp cùng chắn cung $AB$).', why: 'góc tạo bởi tiếp tuyến và dây cung bằng góc nội tiếp cùng chắn cung đó' },
          { say: 'Vậy $\\triangle MAB \\sim \\triangle MCA$ (g.g), suy ra $\\dfrac{MA}{MC} = \\dfrac{MB}{MA}$.\n\n**Kết luận:** $MA^2 = MB \\cdot MC$.' }
        ] },

      { id: 'duong-kinh-day', ten: 'Đường kính vuông góc với dây', dang: 'Đường tròn', muc: 1,
        de: 'Cho đường tròn $(O; R)$ và dây $AB$ không đi qua $O$. Kẻ $OH \\perp AB$ tại $H$. Chứng minh $HA = HB$ và $OH^2 = R^2 - HA^2$.',
        pts: [['O', [0, 0]], ['X', [4, 0]], ['A', 'rot', 'O', 'X', 125], ['B', 'rot', 'O', 'X', 35], ['H', 'foot', 'O', 'A', 'B']],
        lab: { O: [0, -1], H: [0, 1] },
        steps: [
          { show: ['O'], draw: [['circ', 'O', 'X']], say: 'Vẽ đường tròn $(O; R)$.' },
          { show: ['A', 'B'], draw: [['seg', 'A', 'B']], say: 'Lấy dây $AB$ không đi qua tâm $O$.' },
          { show: ['H'], draw: [['seg', 'O', 'H'], ['rt', 'H', 'O', 'B']], say: 'Kẻ $OH \\perp AB$ tại $H$.' },
          { draw: [['seg', 'O', 'A'], ['seg', 'O', 'B'], ['tick', 'O', 'A', 1], ['tick', 'O', 'B', 1]], say: 'Nối $OA$, $OB$: $OA = OB = R$ nên $\\triangle OAB$ cân tại $O$.' },
          { draw: [['tick', 'H', 'A', 2], ['tick', 'H', 'B', 2]], say: 'Trong tam giác cân, đường cao $OH$ cũng là đường trung tuyến, nên $HA = HB$.\n\n**Kết luận:** đường kính (hay đường thẳng qua tâm) vuông góc với dây thì đi qua trung điểm của dây.', why: 'trong tam giác cân, đường cao ứng với đáy cũng là trung tuyến' },
          { draw: [['poly', ['O', 'H', 'A'], { c: 'g' }]], say: 'Trong $\\triangle OHA$ vuông tại $H$: $OA^2 = OH^2 + HA^2$, suy ra\n\n$$OH^2 = R^2 - HA^2.$$', why: 'định lí Pythagore' }
        ] },

      { id: 'ta-let-dong-dang', ten: 'Đường thẳng song song và tam giác đồng dạng', dang: 'Tam giác đồng dạng', muc: 1,
        de: 'Cho $\\triangle ABC$, $D \\in AB$, $E \\in AC$ sao cho $DE \\parallel BC$. Chứng minh $\\dfrac{AD}{AB} = \\dfrac{AE}{AC} = \\dfrac{DE}{BC}$.',
        pts: [['B', [0, 0]], ['C', [8, 0]], ['A', [3, 5.5]], ['D', 'lin', 'A', 'B', 0.4], ['E', 'lin', 'A', 'C', 0.4]],
        lab: { D: [-1, 0], E: [1, 0] },
        steps: [
          { show: ['A', 'B', 'C'], draw: [['seg', 'A', 'B'], ['seg', 'B', 'C'], ['seg', 'C', 'A']], say: 'Vẽ tam giác $ABC$.' },
          { show: ['D', 'E'], draw: [['seg', 'D', 'E'], ['par', 'D', 'E', 1], ['par', 'B', 'C', 1]], say: 'Lấy $D$ trên $AB$, $E$ trên $AC$ sao cho $DE \\parallel BC$.' },
          { draw: [['poly', ['A', 'D', 'E'], { c: 'o' }], ['ang', 'D', 'A', 'E', '\u03b1'], ['ang', 'B', 'A', 'C', '\u03b1']], say: 'Xét $\\triangle ADE$ và $\\triangle ABC$: chung góc $A$.' },
          { draw: [['ang', 'D', 'E', 'A', '\u03b2'], ['ang', 'B', 'C', 'A', '\u03b2']], say: 'Vì $DE \\parallel BC$ nên $\\widehat{ADE} = \\widehat{ABC}$ (hai góc đồng vị). Hai tam giác có hai cặp góc bằng nhau.', why: 'hai đường thẳng song song tạo hai góc đồng vị bằng nhau' },
          { draw: [['poly', ['A', 'B', 'C'], { c: 'a' }]], say: 'Suy ra $\\triangle ADE \\sim \\triangle ABC$ (g.g).' },
          { say: 'Các cạnh tương ứng tỉ lệ:\n\n$$\\dfrac{AD}{AB} = \\dfrac{AE}{AC} = \\dfrac{DE}{BC}.$$', why: 'tam giác đồng dạng có các cạnh tương ứng tỉ lệ' }
        ] },

      { id: 'tiep-tuyen-day-cung', ten: 'Góc giữa tiếp tuyến và dây cung', dang: 'Tiếp tuyến', muc: 3,
        de: 'Cho đường tròn $(O)$, tiếp tuyến $Ax$ và dây $AB$. $C$ là điểm trên cung lớn $AB$. Chứng minh $\\widehat{xAB} = \\widehat{ACB}$.',
        pts: [['O', [0, 0]], ['X', [4, 0]], ['A', 'rot', 'O', 'X', 250], ['B', 'rot', 'O', 'X', 340], ['C', 'rot', 'O', 'X', 100], ['T', 'rot', 'A', 'O', -90]],
        lab: { O: [-1, 0.2], T: [1, -0.3] },
        steps: [
          { show: ['O', 'A'], draw: [['circ', 'O', 'X'], ['seg', 'O', 'A', { d: 1 }]], say: 'Vẽ đường tròn $(O)$ và điểm $A$ trên đường tròn.' },
          { show: ['T'], draw: [['seg', 'A', 'T'], ['rt', 'A', 'O', 'T']], say: 'Vẽ tiếp tuyến $Ax$ tại $A$ (vuông góc với bán kính $OA$). Điểm $T$ nằm trên tia $Ax$.' },
          { show: ['B'], draw: [['seg', 'A', 'B'], ['ang', 'A', 'T', 'B', '\u03b1']], say: 'Vẽ dây $AB$. Góc cần xét là góc tạo bởi tia tiếp tuyến $Ax$ và dây cung $AB$.' },
          { show: ['C'], draw: [['seg', 'C', 'A'], ['seg', 'C', 'B'], ['arc', 'O', 'A', 'B', { c: 'o' }]], say: 'Lấy $C$ trên cung lớn $AB$. Cung nhỏ $AB$ (màu cam) bị chắn bởi cả hai góc cần so sánh.' },
          { draw: [['ang', 'C', 'A', 'B', '\u03b1'], ['seg', 'O', 'B', { d: 1 }], ['ang', 'O', 'A', 'B', '2\u03b1']], say: 'Góc nội tiếp $\\widehat{ACB}$ bằng nửa số đo cung $AB$, tức bằng nửa góc ở tâm $\\widehat{AOB}$.', why: 'góc nội tiếp bằng nửa số đo cung bị chắn' },
          { say: 'Góc giữa tiếp tuyến và dây cung cũng bằng nửa số đo cung $AB$.\n\n**Kết luận:** $\\widehat{xAB} = \\widehat{ACB}$ — góc tạo bởi tia tiếp tuyến và dây cung bằng góc nội tiếp cùng chắn một cung.' }
        ] }
    ];

    return { LESSONS: LESSONS, mount: mount, thumb: thumb, check: check, build: build };
  })();

  // ---------- trang: danh sách + từng bài ----------
  var HH_MUC = { 1: 'Cơ bản', 2: 'Vận dụng', 3: 'Nâng cao' };
  async function viewHinhList() {
    V.innerHTML = '<div class="page-head"><h1>Hình học từng bước</h1></div>' + olTabs('hinh-hoc') +
      '<p class="muted lead">Chọn một bài, kéo điểm màu cam và ghim số đo để so sánh. Mở <b>Lời giải từng bước</b> để xem cách chứng minh trên chính hình vừa kéo.</p>' +
      '<div class="hh-grid">' + HH.LESSONS.map(function (L) {
        var th = ''; try { th = HH.thumb(L); } catch (e) { th = ''; }
        return '<a class="card hh-card" href="#/on-luyen/hinh-hoc/' + h(L.id) + '"><div class="hh-th">' + th + '</div>' +
          '<div class="hh-ci"><b>' + h(L.ten) + '</b><span><i class="hh-lv hh-lv' + L.muc + '">' + HH_MUC[L.muc] + '</i> ' + h(L.dang) + ' · ' + L.steps.length + ' bước</span></div></a>';
      }).join('') + '</div>';
  }
  async function viewHinh(id) {
    var i = HH.LESSONS.findIndex(function (x) { return x.id === id; });
    if (i < 0) { go('#/on-luyen/hinh-hoc'); return; }
    var L = HH.LESSONS[i], pv = HH.LESSONS[i - 1], nx = HH.LESSONS[i + 1];
    V.innerHTML = '<div class="page-head"><h1>' + h(L.ten) + '</h1></div>' + olTabs('hinh-hoc') +
      '<div class="crumbs"><a href="#/on-luyen/hinh-hoc">Hình học từng bước</a> / <span>' + h(L.dang) + '</span></div>' +
      '<section class="card hh-de"><h3>Đề bài</h3><div class="statement">' + R.block(L.de) + '</div></section>' +
      '<section class="card hh-wrap" id="hh-box"></section>' +
      '<div class="card pager">' + (pv ? '<a class="btn" href="#/on-luyen/hinh-hoc/' + h(pv.id) + '">← ' + h(pv.ten) + '</a>' : '<span></span>') +
        (nx ? '<a class="btn" href="#/on-luyen/hinh-hoc/' + h(nx.id) + '">' + h(nx.ten) + ' →</a>' : '<a class="btn" href="#/on-luyen/hinh-hoc">Tất cả bài</a>') + '</div>';
    try { HH.mount($('#hh-box'), L, {dynamic:true}); } catch (e) { $('#hh-box').innerHTML = '<p class="warn-box">Không dựng được hình: ' + h(e.message) + '</p>'; }
  }
  window.On10Hinh = HH;
  ROUTES.splice(1, 0,
    [/^#\/on-luyen\/hinh-hoc$/, viewHinhList, 'Hình học từng bước'],
    [/^#\/on-luyen\/hinh-hoc\/([a-z0-9-]+)$/, viewHinh, 'Hình học từng bước']);

  // ======================================================================
  // THÁCH ĐẤU 1–1  (#/on-luyen/thach-dau, #/thach-dau, #/thach-dau/<mã>)
  // Hai bạn làm cùng 15 câu (10 phút/người, làm lúc nào cũng được trong 72 giờ).
  // Máy chủ chấm, đúng nhiều hơn thắng; bằng nhau thì ai nhanh hơn thắng.
  // Câu đã làm tính vào bài nộp (và thi đua tuần như bài luyện tập thường).
  // ======================================================================
  var TD = { open: false, q: '', dang: '', ban: null, busy: false };
  var TD_LIM = 10 * 60 * 1000;

  // @34 Thách đấu và giải đấu lớp
  // viewTdList mở danh sách lời mời. viewTdMatch hiển thị một trận, tdBegin bắt đầu tính giờ,
  // giữ nháp theo mã trận và gửi đáp án qua DB.td.nop.
  function tdOk() { return DB.mode === 'supabase' && DB.td; }
  function tdNorm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  function tdTime(ms) { var s = Math.max(0, Math.round(ms / 1000)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }
  function tdAgo(t) {
    var d = Date.now() - Date.parse(t), m = Math.round(d / 60000);
    return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.round(m / 60) + ' giờ trước' : Math.round(m / 1440) + ' ngày trước';
  }
  function tdLeft(t) {
    var d = Date.parse(t) - Date.now(); if (d <= 0) return 'hết hạn';
    var hrs = Math.floor(d / 3600000); return hrs >= 24 ? 'còn ' + Math.floor(hrs / 24) + ' ngày' : hrs >= 1 ? 'còn ' + hrs + ' giờ' : 'còn ' + Math.max(1, Math.round(d / 60000)) + ' phút';
  }
  function tdStatus(m) {
    var t = m.toi, o = m.doi_kq;
    if (m.trang_thai === 'xong') return m.thang === 'toi' ? { k: 'win', t: 'Bạn thắng' } : m.thang === 'doi' ? { k: 'lose', t: 'Bạn thua' } : { k: 'draw', t: 'Hòa' };
    if (m.trang_thai === 'tu_choi') return { k: 'off', t: m.toi_moi ? 'Bị từ chối' : 'Đã từ chối' };
    if (m.trang_thai === 'het_han') return { k: 'off', t: 'Hết hạn' };
    if (t && t.da_nop) return { k: 'wait', t: 'Chờ đối thủ' };
    if (t && t.bat_dau) return { k: 'play', t: 'Đang làm dở' };
    return m.toi_moi ? { k: 'go', t: 'Đến lượt bạn làm' } : { k: 'inv', t: 'Lời thách đấu' };
  }
  function tdCard(m) {
    var s = tdStatus(m), t = m.toi, o = m.doi_kq, done = m.trang_thai === 'xong';
    var score = done ? '<span class="td-score"><b>' + (t ? t.so_dung : 0) + '</b>–<b>' + (o ? o.so_dung : 0) + '</b></span>' : '';
    var act = '';
    if (m.trang_thai === 'cho' || m.trang_thai === 'dang') {
      if (!(t && t.da_nop)) act = '<a class="btn btn-primary btn-sm" href="#/thach-dau/' + h(m.id) + '">' + (t && t.bat_dau ? 'Làm tiếp' : m.toi_moi ? 'Làm bài' : 'Nhận lời') + '</a>' +
        (!m.toi_moi && !(t && t.bat_dau) ? '<button type="button" class="btn btn-sm" data-td-no="' + h(m.id) + '">Từ chối</button>' : '');
      else act = '<a class="btn btn-sm" href="#/thach-dau/' + h(m.id) + '">Xem</a>';
    } else if (done) act = '<a class="btn btn-sm" href="#/thach-dau/' + h(m.id) + '">Xem kết quả</a>';
    return '<div class="td-card td-' + s.k + '">' +
      '<span class="td-av" aria-hidden="true">' + h((m.doi.ho_ten || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</span>' +
      '<span class="td-who"><b>' + (m.toi_moi ? 'Bạn thách ' : '') + h(m.doi.ho_ten) + (m.toi_moi ? '' : ' thách bạn') + '</b>' +
        '<small>' + (m.doi.lop ? 'Lớp ' + h(m.doi.lop) + ' · ' : '') + (m.chu_de ? h(m.chu_de) + ' · ' : '') + m.so_cau + ' câu · ' + tdAgo(m.tao_luc) +
        (m.trang_thai === 'cho' || m.trang_thai === 'dang' ? ' · ' + tdLeft(m.han) : '') + '</small></span>' +
      score + '<span class="td-chip td-c-' + s.k + '">' + s.t + '</span><span class="td-act">' + act + '</span></div>';
  }

  async function viewTdList() {
    var me = await olMe();
    if (!me) { olNeedLogin('Thách đấu'); return; }
    if (!tdOk()) { V.innerHTML = '<div class="page-head"><h1>Thách đấu</h1></div>' + olTabs('thach-dau') + '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">⚔️</div><p>Thách đấu chỉ có khi web đã nối máy chủ.</p></div>'; return; }
    if (me.staff) { V.innerHTML = '<div class="page-head"><h1>Thách đấu</h1></div>' + olTabs('thach-dau') + '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">⚔️</div><p>Thách đấu dành cho học sinh. Thầy cô có thể xem bảng thắng nhiều nhất trong tuần ở trang học sinh.</p></div>'; return; }
    V.innerHTML = '<div class="page-head"><h1>Thách đấu 1–1</h1></div>' + olTabs('thach-dau') + hocSpin('Đang tải…');
    var d, bang = [];
    try { d = await DB.td.ds(); } catch (e) { V.innerHTML = '<div class="page-head"><h1>Thách đấu 1–1</h1></div>' + olTabs('thach-dau') + hocErr(e); return; }
    try { bang = await DB.td.bang(0); } catch (e) { bang = []; }
    var ds = d.ds || [];
    var mine = ds.filter(function (m) { return (m.trang_thai === 'cho' || m.trang_thai === 'dang') && !(m.toi && m.toi.da_nop) && (m.toi_moi || (m.toi && m.toi.bat_dau) || true); });
    var inv = mine.filter(function (m) { return !m.toi_moi && !(m.toi && m.toi.bat_dau); });
    var todo = mine.filter(function (m) { return inv.indexOf(m) < 0; });
    var wait = ds.filter(function (m) { return (m.trang_thai === 'cho' || m.trang_thai === 'dang') && m.toi && m.toi.da_nop; });
    var fin = ds.filter(function (m) { return m.trang_thai !== 'cho' && m.trang_thai !== 'dang'; }).slice(0, 12);
    function sec(tt, arr, em) { return arr.length ? '<section class="card td-sec"><h2>' + tt + ' <span class="muted">' + arr.length + '</span></h2><div class="td-list">' + arr.map(tdCard).join('') + '</div></section>' : (em || ''); }

    V.innerHTML =
      '<div class="page-head"><h1>Thách đấu 1–1</h1><button type="button" class="btn btn-primary push" id="td-new">⚔️ Thách đấu bạn mới</button></div>' + olTabs('thach-dau') +
      '<p class="muted lead">Hai bạn làm cùng 15 câu, mỗi người 10 phút, làm lúc nào cũng được trong 72 giờ. Đúng nhiều hơn thì thắng; bằng nhau thì ai nhanh hơn thắng. Câu đã làm vẫn tính vào bài nộp và thi đua tuần.</p>' +
      '<div class="td-stats">' +
        '<div><b>' + d.thang + '</b><span>Thắng</span></div><div><b>' + d.thua + '</b><span>Thua</span></div><div><b>' + d.hoa + '</b><span>Hòa</span></div>' +
        '<div class="td-fire"><b>' + (d.chuoi ? '🔥 ' : '') + d.chuoi + '</b><span>Chuỗi thắng</span></div></div>' +
      '<section class="card td-new" id="td-panel" hidden></section>' +
      sec('Lời thách đấu dành cho bạn', inv) + sec('Đến lượt bạn làm', todo) + sec('Chờ đối thủ', wait) + sec('Đã kết thúc', fin,
        ds.length ? '' : '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">⚔️</div><p>Bạn chưa có trận nào. Bấm <b>Thách đấu bạn mới</b> để rủ một bạn cùng làm 15 câu nhé!</p></div>') +
      '<section class="card td-top"><h2>🏆 Thắng nhiều nhất tuần này</h2>' + (bang.length ? '<ol>' + bang.map(function (x, i) {
        return '<li><span class="td-rk">' + (i + 1) + '</span><b>' + h(x.ho_ten) + '</b><small>' + (x.lop ? 'Lớp ' + h(x.lop) : '') + '</small><span class="td-w">' + x.thang + ' thắng / ' + x.tran + ' trận</span></li>';
      }).join('') + '</ol>' : '<p class="muted">Tuần này chưa có trận nào kết thúc. Bạn có thể là người đầu tiên!</p>') + '</section>';

    $$('[data-td-no]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Từ chối lời thách đấu này?')) return;
        try { await DB.td.tuChoi(b.getAttribute('data-td-no')); toast('Đã từ chối.', 'ok'); viewTdList(); } catch (e) { toast(e.message, 'err'); }
      };
    });
    $('#td-new').onclick = async function () { TD.open = !TD.open; await tdPanel(); };
    if (TD.open) tdPanel();
  }

  async function tdPanel() {
    var box = $('#td-panel'); if (!box) return;
    box.hidden = !TD.open; if (!TD.open) return;
    if (!TD.ban) { box.innerHTML = hocSpin('Đang tìm bạn cùng trường…'); try { TD.ban = await DB.td.ban(); } catch (e) { box.innerHTML = hocErr(e); return; } }
    var ps = await olProblems(), dangs = {};
    ps.forEach(function (p) { if (p.loai !== 'tu_luan' && p.dang) dangs[p.dang] = (dangs[p.dang] || 0) + 1; });
    var ks = Object.keys(dangs).filter(function (k) { return dangs[k] >= 15; }).sort();
    box.innerHTML = '<h2>Chọn đối thủ</h2>' +
      '<div class="td-row"><label class="grow"><span class="lbl">Tìm bạn theo tên</span><input class="input" id="td-q" placeholder="Gõ tên bạn…" autocomplete="off" value="' + h(TD.q) + '"></label>' +
      '<label><span class="lbl">Chủ đề</span><select class="input" id="td-dang"><option value="">Tất cả chủ đề</option>' +
        ks.map(function (k) { return '<option' + (TD.dang === k ? ' selected' : '') + '>' + h(k) + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="td-res" class="td-res"></div>';
    function draw() {
      var q = tdNorm(TD.q), arr = (TD.ban || []).filter(function (x) { return !q || tdNorm(x.ho_ten).indexOf(q) >= 0; }).slice(0, 12);
      $('#td-res').innerHTML = arr.length ? arr.map(function (x) {
        return '<div class="td-pick"><span class="td-av" aria-hidden="true">' + h((x.ho_ten || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</span>' +
          '<span class="td-who"><b>' + h(x.ho_ten) + '</b><small>' + (x.lop ? 'Lớp ' + h(x.lop) : 'Chưa vào lớp') + (x.cung_lop ? ' · cùng lớp' : '') + '</small></span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-td-go="' + h(x.id) + '">Thách đấu</button></div>';
      }).join('') : '<p class="muted">' + ((TD.ban || []).length ? 'Không thấy bạn nào tên như vậy.' : 'Chưa có bạn nào khác trong trường để thách đấu.') + '</p>';
      $$('[data-td-go]').forEach(function (b) {
        b.onclick = async function () {
          if (TD.busy) return; TD.busy = true; b.disabled = true;
          try { var r = await DB.td.moi(b.getAttribute('data-td-go'), TD.dang); TD.open = false; toast('Đã gửi lời thách đấu! Bạn có thể làm bài ngay.', 'ok'); go('#/thach-dau/' + r.id); }
          catch (e) { toast(e.message, 'err'); b.disabled = false; } finally { TD.busy = false; }
        };
      });
    }
    $('#td-q').oninput = function () { TD.q = this.value; draw(); };
    $('#td-dang').onchange = function () { TD.dang = this.value; };
    draw();
  }

  // ---------- một trận ----------
  var TDP = null;       // trận đang làm: {id, ids, probs, ans, deadline, timer}
  function tdStop() { if (TDP && TDP.timer) clearInterval(TDP.timer); TDP = null; }
  window.addEventListener('hashchange', function () { if (TDP && !/^#\/thach-dau\//.test(location.hash)) tdStop(); });

  async function viewTdMatch(id) {
    tdStop();
    var me = await olMe();
    if (!me) { NEXT = location.hash; olNeedLogin('Thách đấu'); return; }
    if (!tdOk() || me.staff) { go('#/on-luyen/thach-dau'); return; }
    V.innerHTML = '<div class="page-head"><h1>Thách đấu</h1></div>' + hocSpin('Đang tải trận đấu…');
    var m;
    try { m = await DB.td.ct(id); } catch (e) { V.innerHTML = '<div class="page-head"><h1>Thách đấu</h1></div><div class="card">' + h(e.message) + ' <a href="#/on-luyen/thach-dau">← Về danh sách</a></div>'; return; }
    var s = tdStatus({ trang_thai: m.trang_thai, toi_moi: m.toi_moi, toi: m.toi, thang: m.thang });
    var head = '<div class="crumbs"><a href="#/on-luyen/thach-dau">Thách đấu</a> / <span>' + h(m.doi.ho_ten) + '</span></div>' +
      '<div class="td-vs"><div class="td-side"><span class="td-av big">' + h((me.name || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</span><b>Bạn</b></div>' +
      '<div class="td-x">VS</div>' +
      '<div class="td-side"><span class="td-av big alt">' + h((m.doi.ho_ten || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</span><b>' + h(m.doi.ho_ten) + '</b><small>' + (m.doi.lop ? 'Lớp ' + h(m.doi.lop) : '') + '</small></div></div>';

    // ---- đã kết thúc ----
    if (m.trang_thai === 'xong') {
      var ps = {}; try { (await olProblems()).forEach(function (p) { ps[p.id] = p; }); } catch (e) { /* */ }
      var my = (m.toi && m.toi.ket_qua) || {}, op = (m.doi_kq && m.doi_kq.ket_qua) || {};
      var banner = m.thang === 'toi' ? '<div class="td-banner win">🏆 Bạn thắng!</div>' : m.thang === 'doi' ? '<div class="td-banner lose">Lần này bạn thua — thách lại để gỡ nhé!</div>' : '<div class="td-banner draw">🤝 Hòa nhau!</div>';
      V.innerHTML = head + banner +
        '<div class="td-final"><div><b>' + m.toi.so_dung + '</b><span>câu đúng · ' + tdTime(m.toi.tong_ms) + '</span></div><i>–</i><div><b>' + m.doi_kq.so_dung + '</b><span>câu đúng · ' + tdTime(m.doi_kq.tong_ms) + '</span></div></div>' +
        '<section class="card"><h2>Từng câu</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>Câu</th><th>Bạn</th><th>' + h(m.doi.ho_ten) + '</th><th></th></tr></thead><tbody>' +
        m.bai_ids.map(function (pid, i) {
          function mk(v) { return v === 'AC' ? '<span class="verdict v-ac">Đúng</span>' : '<span class="verdict v-wa">Sai</span>'; }
          return '<tr><td>' + (i + 1) + '. <span class="mono">' + h(pid) + '</span>' + (ps[pid] ? ' · ' + R.inline(ps[pid].tieu_de) : '') + '</td><td>' + mk(my[pid]) + '</td><td>' + mk(op[pid]) + '</td>' +
            '<td><a href="#/bai/' + h(pid) + '">Xem bài</a></td></tr>';
        }).join('') + '</tbody></table></div></section>' +
        '<div class="actions"><button type="button" class="btn btn-primary" id="td-again">⚔️ Thách lại ' + h(m.doi.ho_ten.split(/\s+/).pop()) + '</button><a class="btn" href="#/on-luyen/thach-dau">Về danh sách</a></div>';
      $('#td-again').onclick = async function () { try { var r = await DB.td.moi(m.doi.id, m.chu_de); toast('Đã gửi lời thách đấu mới!', 'ok'); go('#/thach-dau/' + r.id); } catch (e) { toast(e.message, 'err'); } };
      return;
    }
    if (m.trang_thai === 'tu_choi' || m.trang_thai === 'het_han') {
      V.innerHTML = head + '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">' + (m.trang_thai === 'tu_choi' ? '🚫' : '⌛') + '</div><p>' + (m.trang_thai === 'tu_choi' ? 'Lời thách đấu này đã bị từ chối.' : 'Trận này đã hết hạn.') + '</p><a class="btn btn-primary" href="#/on-luyen/thach-dau">Về danh sách</a></div>';
      return;
    }
    // ---- bạn đã nộp, chờ đối thủ ----
    if (m.toi && m.toi.da_nop) {
      var od = m.doi_kq;
      V.innerHTML = head + '<section class="card td-wait"><h2>Bạn đã nộp bài</h2><div class="td-final small"><div><b>' + m.toi.so_dung + '/' + m.bai_ids.length + '</b><span>câu đúng · ' + tdTime(m.toi.tong_ms) + '</span></div></div>' +
        '<p>' + (od && od.dang_lam ? h(m.doi.ho_ten) + ' đang làm bài…' : od && od.da_nop ? 'Đang chốt kết quả…' : h(m.doi.ho_ten) + ' chưa bắt đầu. Kết quả sẽ có thông báo khi bạn ấy nộp bài (' + tdLeft(m.han) + ').') + '</p>' +
        '<a class="btn" href="#/on-luyen/thach-dau">Về danh sách</a></section>';
      return;
    }
    // ---- chưa làm / đang làm dở ----
    var started = m.toi && m.toi.bat_dau;
    if (!started) {
      V.innerHTML = head + '<section class="card td-ready"><h2>' + (m.toi_moi ? 'Sẵn sàng chưa?' : h(m.doi.ho_ten) + ' thách bạn một trận!') + '</h2>' +
        '<ul class="td-rules"><li><b>' + m.bai_ids.length + ' câu</b>' + (m.chu_de ? ' về <b>' + h(m.chu_de) + '</b>' : ' nhiều chủ đề') + '</li><li><b>10 phút</b> tính từ lúc bấm Bắt đầu, không dừng được</li>' +
        '<li>Đúng nhiều hơn thì thắng; bằng nhau thì ai nhanh hơn thắng</li><li>Hạn nhận và làm bài: <b>' + tdLeft(m.han) + '</b></li></ul>' +
        '<div class="actions"><button type="button" class="btn btn-primary" id="td-start">' + (m.toi_moi ? 'Bắt đầu làm bài' : 'Nhận lời & bắt đầu') + '</button>' +
        (!m.toi_moi ? '<button type="button" class="btn" id="td-no">Từ chối</button>' : '') + '<a class="btn" href="#/on-luyen/thach-dau">Để sau</a></div></section>';
      $('#td-start').onclick = function () { tdBegin(id, m, me); };
      if ($('#td-no')) $('#td-no').onclick = async function () { if (!confirm('Từ chối lời thách đấu này?')) return; try { await DB.td.tuChoi(id); go('#/on-luyen/thach-dau'); } catch (e) { toast(e.message, 'err'); } };
      return;
    }
    tdBegin(id, m, me);
  }

  async function tdBegin(id, m, me) {
    V.innerHTML = '<div class="page-head"><h1>Thách đấu</h1></div>' + hocSpin('Đang chuẩn bị đề…');
    var r;
    try { r = await DB.td.batDau(id); } catch (e) { toast(e.message, 'err'); viewTdMatch(id); return; }
    var probs = [];
    try { for (var i = 0; i < r.bai_ids.length; i++) { var p = await DB.getProblem(r.bai_ids[i]); if (p) probs.push(p); } } catch (e) { /* */ }
    if (probs.length < r.bai_ids.length) { V.innerHTML = '<div class="card">Không tải được đề. <a href="#/thach-dau/' + h(id) + '">Thử lại</a></div>'; return; }
    var key = 'on10.td.' + id, draft = {};
    try { draft = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { draft = {}; }
    TDP = { id: id, probs: probs, deadline: Date.now() + r.con_ms, timer: null, sent: false };
    V.innerHTML =
      '<div class="td-bar"><span class="td-vsn">⚔️ ' + h((me.name || 'Bạn').split(/\s+/).pop()) + ' <i>vs</i> ' + h(m.doi.ho_ten.split(/\s+/).pop()) + '</span>' +
        '<span class="td-clock" id="td-clock" aria-live="off">--:--</span><span class="td-prog" id="td-prog"></span></div>' +
      probs.map(function (p, i) {
        var box;
        if (p.loai === 'dung_sai') box = TF.controls(p, draft[p.id] != null ? draft[p.id] : '');
        else if (p.loai === 'trac_nghiem') box = '<div class="opts">' + p.lua_chon.map(function (o, k) {
          return '<button type="button" class="opt' + (draft[p.id] === k ? ' on' : '') + '" data-k="' + k + '"><span class="key">' + 'ABCD'[k] + '</span><span class="opt-body">' + R.inline(o) + '</span></button>';
        }).join('') + '</div>';
        else box = '<label class="lbl">Đáp số của bạn</label><input class="input mono td-in" autocomplete="off" spellcheck="false" placeholder="VD: 3 · -1; 2 · 2sqrt(3) · 3/4" value="' + h(draft[p.id] || '') + '">';
        return '<article class="card td-q" data-pid="' + h(p.id) + '"><div class="td-qh"><b>Câu ' + (i + 1) + '</b><span class="chip chip-loai">' + LOAI[p.loai] + '</span>' + khoChip(p.do_kho) + '</div>' +
          '<div class="statement">' + R.block(p.de) + '</div><div class="td-box">' + box + '</div></article>';
      }).join('') +
      '<div class="actions td-end"><button type="button" class="btn btn-primary" id="td-submit">Nộp bài</button><span class="muted small">Nộp càng sớm càng có lợi khi hòa điểm.</span></div>';

    function read() {
      var a = {}, got = 0;
      $$('.td-q').forEach(function (art) {
        var p = probs.filter(function (x) { return x.id === art.getAttribute('data-pid'); })[0], v = null;
        if (p.loai === 'trac_nghiem') { var on = art.querySelector('.opt.on'); if (on) v = +on.getAttribute('data-k'); }
        else if (p.loai === 'dung_sai') { var tv = TF.value(art); if (/[DS]/.test(tv)) v = tv; }
        else { var t = art.querySelector('.td-in').value; if (t.trim()) v = t; }
        if (v !== null) { a[p.id] = v; if (p.loai !== 'dung_sai' || TF.complete(v)) got++; }
      });
      return { a: a, got: got };
    }
    function save() { var x = read(); try { localStorage.setItem(key, JSON.stringify(x.a)); } catch (e) { /* */ } $('#td-prog').textContent = x.got + '/' + probs.length + ' câu'; }
    $$('.td-q').forEach(function (art) {
      art.querySelectorAll('.opt').forEach(function (b) { b.onclick = function () { art.querySelectorAll('.opt').forEach(function (o) { o.classList.remove('on'); }); b.classList.add('on'); save(); }; });
      art.querySelectorAll('[data-tf]').forEach(function (e) { e.onchange = save; });
      var inp = art.querySelector('.td-in'); if (inp) inp.addEventListener('input', save);
    });
    save();

    async function send(auto) {
      if (!TDP || TDP.sent) return; var x = read();
      if (!auto && x.got < probs.length && !confirm('Còn ' + (probs.length - x.got) + ' câu chưa trả lời. Vẫn nộp bài?')) return;
      TDP.sent = true; clearInterval(TDP.timer); $('#td-submit').disabled = true;
      var ans = {};
      probs.forEach(function (p) {
        var v = x.a[p.id]; if (v === undefined) return;
        if (p.loai === 'trac_nghiem') ans[p.id] = { raw: v };
        else if (p.loai === 'dung_sai') { if (TF.complete(v)) ans[p.id] = { raw: TF.normalize(v) }; }
        else { var c = Checker.prepare(v); ans[p.id] = { raw: c.raw, vals: c.vals, text: c.text }; }
      });
      try { await DB.td.nop(id, ans); try { localStorage.removeItem(key); } catch (e) { /* */ } toast(auto ? 'Hết giờ — đã tự nộp bài.' : 'Đã nộp bài!', 'ok'); tdStop(); viewTdMatch(id); }
      catch (e) { TDP.sent = false; $('#td-submit').disabled = false; toast(e.message, 'err'); if (/Hết giờ|đã nộp/.test(e.message)) { tdStop(); viewTdMatch(id); } }
    }
    $('#td-submit').onclick = function () { send(false); };
    function tick() {
      var left = TDP ? TDP.deadline - Date.now() : 0, c = $('#td-clock'); if (!c) return;
      c.textContent = tdTime(left); c.classList.toggle('low', left < 60000);
      if (left <= 0) send(true);
    }
    tick(); TDP.timer = setInterval(tick, 500);
  }

  // ---------- đăng ký tab / lối tắt / thông báo ----------
  NOTIF_LABEL.thach_dau = 'Thách đấu';
  ROUTES.splice(1, 0,
    [/^#\/on-luyen\/thach-dau$/, viewTdList, 'Thách đấu'],
    [/^#\/thach-dau$/, viewTdList, 'Thách đấu'],
    [/^#\/thach-dau\/([0-9a-f-]{36})$/, viewTdMatch, 'Thách đấu']);

  // ======================================================================
  // GIẢI ĐẤU LỚP – loại trực tiếp  (#/on-luyen/giai-dau, #/giai-dau, #/giai-dau/<mã>)
  // Giáo viên tạo giải cho lớp → học sinh đăng ký → bắt đầu: bốc thăm cặp, mỗi trận là một thách đấu 15 câu.
  // Người thắng đi tiếp tới chung kết; hòa thì ai đúng nhiều hơn rồi ai nhanh hơn thắng.
  // ======================================================================
  var GD = { open: false, busy: false };
  function gdOk() { return DB.mode === 'supabase' && DB.gd; }
  function gdTT(t) { return t === 'dang_ky' ? 'Đang đăng ký' : t === 'dang_dau' ? 'Đang thi đấu' : t === 'xong' ? 'Đã kết thúc' : 'Đã huỷ'; }
  function gdHead(title, extra) { return '<div class="page-head"><h1>' + title + '</h1>' + (extra || '') + '</div>' + olTabs('giai-dau'); }
  // viewGdList liệt kê và tạo giải qua DB.gd. viewGdDetail dựng các vòng đấu và hiển thị từng cặp.
  async function viewGdList() {
    var me = await olMe();
    if (!me) { olNeedLogin('Giải đấu'); return; }
    if (!gdOk()) { V.innerHTML = gdHead('Giải đấu') + '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">🏆</div><p>Giải đấu chỉ có khi web đã nối máy chủ.</p></div>'; return; }
    V.innerHTML = gdHead('Giải đấu lớp') + hocSpin('Đang tải…');
    var d;
    try { d = await DB.gd.ds(); } catch (e) { V.innerHTML = gdHead('Giải đấu lớp') + hocErr(e); return; }
    var classes = [];
    if (d.quan_ly && GD.open) { try { classes = (await DB.listClasses()).filter(function (c) { return c.quanLy !== false; }); } catch (e) { classes = []; } }
    V.innerHTML = gdHead('Giải đấu lớp', d.quan_ly ? '<button type="button" class="btn btn-primary push" id="gd-new">🏆 Tạo giải mới</button>' : '') +
      '<div class="gd-hero"><div><h2>Đấu loại trực tiếp</h2><p>Mỗi trận là một thách đấu 15 câu, 10 phút. Thắng để đi tiếp tới chung kết – nhà vô địch nhận thông báo toàn lớp.</p></div></div>' +
      (d.quan_ly && GD.open ? '<form class="gd-form" id="gd-form"><b>Tạo giải đấu</b><div class="row"><input class="input" id="gd-ten" maxlength="60" placeholder="Tên giải, ví dụ: Giải Toán 9C1 – Tuần 3" required>' +
        '<select class="input" id="gd-lop"><option value="">Cả trường</option>' + classes.map(function (c) { return '<option value="' + h(c.id) + '">' + h(c.ten) + '</option>'; }).join('') + '</select></div>' +
        '<div class="row"><button class="btn btn-primary" type="submit">Tạo giải &amp; báo học sinh</button><button class="btn" type="button" id="gd-cancel">Đóng</button></div></form>' : '') +
      (d.ds.length ? '<div class="gd-list">' + d.ds.map(function (g) {
        return '<a class="gd-card" href="#/giai-dau/' + h(g.id) + '"><span class="gd-ic" aria-hidden="true">' + (g.trang_thai === 'xong' ? '🏆' : '⚔️') + '</span>' +
          '<span class="gd-m"><b>' + h(g.ten) + '</b><span>' + (g.lop ? 'Lớp ' + h(g.lop) : 'Cả trường') + ' · ' + g.so_nguoi + ' người' + (g.trang_thai === 'dang_dau' ? ' · vòng ' + g.vong_hien + '/' + g.so_vong : '') + (g.vo_dich ? ' · 🥇 ' + h(g.vo_dich) : '') + '</span></span>' +
          (g.da_dk ? '<span class="gd-tag">Đã đăng ký</span>' : '') + '<span class="gd-tag ' + g.trang_thai + '">' + gdTT(g.trang_thai) + '</span></a>';
      }).join('') + '</div>' : '<div class="card ol-empty"><div class="ol-big" aria-hidden="true">🏆</div><p>' + (d.quan_ly ? 'Chưa có giải nào. Bấm “Tạo giải mới” để mở giải cho lớp.' : 'Chưa có giải đấu nào. Khi thầy cô mở giải, bạn sẽ nhận được thông báo.') + '</p></div>');
    if ($('#gd-new')) $('#gd-new').onclick = function () { GD.open = !GD.open; viewGdList(); };
    if ($('#gd-cancel')) $('#gd-cancel').onclick = function () { GD.open = false; viewGdList(); };
    if ($('#gd-form')) $('#gd-form').onsubmit = async function (e) {
      e.preventDefault(); if (GD.busy) return; GD.busy = true;
      try { var r = await DB.gd.tao($('#gd-ten').value, $('#gd-lop').value || null); GD.open = false; toast('Đã tạo giải và báo cho học sinh!', 'ok'); go('#/giai-dau/' + r.id); }
      catch (x) { toast(x.message, 'err'); } finally { GD.busy = false; }
    };
  }
  function gdMatch(t, toi) {
    var A = t.a, B = t.b, done = !!t.thang, mine = (A && A.id === toi) || (B && B.id === toi);
    function row(P, kq) {
      if (!P) return '<div class="gd-p l"><span>— (được miễn)</span></div>';
      var cls = done ? (t.thang === P.id ? 'w' : 'l') : '';
      return '<div class="gd-p ' + cls + '"><span>' + (P.id === toi ? '⭐ ' : '') + h(P.ho_ten) + (done && t.thang === P.id ? ' 🏅' : '') + '</span><i>' + (kq && kq.nop ? kq.so_dung : t.td_id ? '…' : '') + '</i></div>';
    }
    var st = t.bye ? 'Được miễn vòng' : done ? 'Đã xong' : t.td_id ? 'Đang thi đấu' : 'Chờ vòng trước';
    var link = t.td_id && mine && !done ? '<a href="#/thach-dau/' + h(t.td_id) + '">Vào làm bài →</a>' : t.td_id && done && mine ? '<a href="#/thach-dau/' + h(t.td_id) + '">Xem</a>' : '';
    return '<div class="gd-m2' + (mine ? ' me' : '') + '">' + row(A, t.kq_a) + row(B, t.kq_b) + '<div class="gd-s"><span>' + st + '</span>' + link + '</div></div>';
  }
  async function viewGdDetail(m) {
    var id = m[1], me = await olMe();
    if (!me) { olNeedLogin('Giải đấu'); return; }
    if (!gdOk()) { go('#/on-luyen/giai-dau'); return; }
    V.innerHTML = gdHead('Giải đấu') + hocSpin('Đang tải…');
    var d;
    try { d = await DB.gd.ct(id); } catch (e) { V.innerHTML = gdHead('Giải đấu') + '<div class="card">' + h(e.message) + ' <a href="#/on-luyen/giai-dau">Về danh sách</a></div>'; return; }
    var g = d.gd, rounds = {};
    d.tran.forEach(function (t) { (rounds[t.vong] = rounds[t.vong] || []).push(t); });
    var RN = function (v) { return v === g.so_vong ? 'Chung kết' : v === g.so_vong - 1 ? 'Bán kết' : v === g.so_vong - 2 ? 'Tứ kết' : 'Vòng ' + v; };
    var act = '';
    if (g.trang_thai === 'dang_ky') {
      if (d.la_hs) act += d.da_dk ? '<button type="button" class="btn" id="gd-roi">Rút đăng ký</button>' : '<button type="button" class="btn btn-primary" id="gd-dk">✋ Đăng ký tham gia</button>';
      if (d.quan_ly) act += '<button type="button" class="btn btn-primary" id="gd-bd"' + (d.ds.length < 2 ? ' disabled' : '') + '>▶ Bắt đầu giải (' + d.ds.length + ' người)</button>';
    }
    if (d.quan_ly && (g.trang_thai === 'dang_ky' || g.trang_thai === 'dang_dau')) act += '<button type="button" class="btn" id="gd-huy">Huỷ giải</button>';
    V.innerHTML = gdHead(h(g.ten), '<a href="#/on-luyen/giai-dau">Về danh sách</a>') +
      '<p class="muted">' + (g.lop ? 'Lớp ' + h(g.lop) : 'Cả trường') + ' · ' + gdTT(g.trang_thai) + (g.trang_thai === 'dang_dau' ? ' · vòng ' + g.vong_hien + '/' + g.so_vong : '') + ' · do ' + h(g.nguoi_tao) + ' tạo</p>' +
      (g.vo_dich ? '<div class="gd-champ"><span>🏆</span><em class="muted">Nhà vô địch</em><b>' + h(g.vo_dich.ho_ten) + (g.vo_dich.id === d.toi ? ' – là bạn!' : '') + '</b></div>' : '') +
      (act ? '<div class="actions" style="margin:12px 0">' + act + '</div>' : '') +
      (d.tran.length ? '<div class="gd-bracket">' + Object.keys(rounds).sort(function (a, b) { return a - b; }).map(function (v) {
        return '<div class="gd-round"><h4>' + RN(+v) + '</h4>' + rounds[v].map(function (t) { return gdMatch(t, d.toi); }).join('') + '</div>';
      }).join('') + '</div><p class="muted small">Mỗi trận là một thách đấu 15 câu (10 phút/người, làm trong 72 giờ). Hòa thì ai đúng nhiều hơn, rồi ai nhanh hơn thắng; quá hạn thì người đã nộp bài đi tiếp.</p>' : '') +
      '<h3 style="margin-top:18px">Người đăng ký (' + d.ds.length + ')</h3>' + (d.ds.length ? '<div class="gd-pl">' + d.ds.map(function (p) { return '<span class="' + (p.id === d.toi ? 'me' : '') + '">' + h(p.ho_ten) + (p.lop ? ' · ' + h(p.lop) : '') + '</span>'; }).join('') + '</div>' : '<p class="muted">Chưa có ai đăng ký.</p>');
    async function run(fn, msg, again) { if (GD.busy) return; GD.busy = true; try { await fn(); if (msg) toast(msg, 'ok'); } catch (e) { toast(e.message, 'err'); } GD.busy = false; viewGdDetail(m); }
    if ($('#gd-dk')) $('#gd-dk').onclick = function () { run(function () { return DB.gd.dk(id); }, 'Đã đăng ký! Chờ thầy cô bắt đầu giải.'); };
    if ($('#gd-roi')) $('#gd-roi').onclick = function () { run(function () { return DB.gd.roi(id); }, 'Đã rút đăng ký.'); };
    if ($('#gd-bd')) $('#gd-bd').onclick = function () { if (!confirm('Bắt đầu giải với ' + d.ds.length + ' người? Sau đó không đăng ký thêm được.')) return; run(function () { return DB.gd.batDau(id); }, 'Đã bốc thăm! Học sinh nhận thông báo trận đầu.'); };
    if ($('#gd-huy')) $('#gd-huy').onclick = function () { if (!confirm('Huỷ giải đấu này?')) return; run(function () { return DB.gd.huy(id); }, 'Đã huỷ giải.'); };
  }
  NOTIF_LABEL.giai_dau = 'Giải đấu';
  ROUTES.splice(1, 0,
    [/^#\/on-luyen\/giai-dau$/, viewGdList, 'Giải đấu'],
    [/^#\/giai-dau$/, viewGdList, 'Giải đấu'],
    [/^#\/on-luyen\/giai-dau\/([0-9a-f-]{36})$/, viewGdDetail, 'Giải đấu'],
    [/^#\/giai-dau\/([0-9a-f-]{36})$/, viewGdDetail, 'Giải đấu']);

  // ======================================================================
  // LÀM BÀI KHI MẤT MẠNG: service worker + thanh báo + dòng "dùng offline" ở chân trang
  // (dữ liệu bài lưu ở trình duyệt học sinh; bài làm lúc mất mạng xếp hàng rồi tự nộp)
  // ======================================================================
  H2_ICO.swords = '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4"/><path d="M7 17l-3 3"/><path d="M3 19l2 2"/>';
  H2_ICO.tri = '<path d="M12 3 2.5 20h19z"/><path d="M12 3v17"/><path d="M12 14h3"/>';
  // @35 Ngoại tuyến, báo lỗi và hoạt động
  // Khối này hiển thị trạng thái mạng và đăng ký sw.js để trình duyệt lưu tài nguyên web.
  // Phần giữ dữ liệu học sinh và gửi lại bài luyện nằm trong var OFF ở js/store-supabase.js.
  (function () {
    var bar = document.createElement('div');
    bar.className = 'off-bar'; bar.id = 'off-bar'; bar.hidden = true; bar.setAttribute('role', 'status');
    document.body.appendChild(bar);
    var hideT = null;
    function off() { return !!(DB.offline && (DB.offline.active() || navigator.onLine === false) && DB.offline.ready()); }
    function pend() { try { return DB.offline ? DB.offline.pending() : 0; } catch (e) { return 0; } }
    function paint() {
      if (hideT) return;
      if (off()) {
        bar.className = 'off-bar';
        bar.innerHTML = '<span aria-hidden="true">📴</span><span><b>Đang mất mạng.</b> Bạn vẫn làm bài tập được' + (pend() ? ' · <b>' + pend() + ' bài</b> chờ nộp' : '') + '. Có mạng lại, web tự nộp và chấm.</span>';
        bar.hidden = false;
      } else bar.hidden = true;
    }
    function flash(html, cls, ms) {
      bar.className = 'off-bar ' + (cls || ''); bar.innerHTML = html; bar.hidden = false;
      clearTimeout(hideT); hideT = setTimeout(function () { hideT = null; paint(); }, ms || 6000);
    }
    window.addEventListener('on10:offline', paint);
    window.addEventListener('on10:queued', paint);
    window.addEventListener('offline', function () { setTimeout(paint, 50); });
    window.addEventListener('online', function () { if (pend()) flash('<span aria-hidden="true">📶</span><span><b>Đã có mạng.</b> Đang nộp ' + pend() + ' bài làm lúc mất mạng…</span>', 'ok', 4000); else paint(); });
    window.addEventListener('on10:flushed', function (e) {
      var d = e.detail || {};
      flash('<span aria-hidden="true">✅</span><span><b>Đã nộp ' + d.ok + ' bài</b> làm lúc mất mạng: ' + d.ac + ' đúng, ' + d.wa + ' sai' + (d.bad ? ' · ' + d.bad + ' bài không nộp được' : '') + (d.left ? ' · còn ' + d.left + ' bài chờ' : '') + '.</span>', 'ok', 7000);
      try { drawHeader(); } catch (x) { /* */ }
    });

    // dòng chân trang
    function hm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    var foot = document.querySelector('footer.foot'), span = document.createElement('span');
    span.className = 'off-foot'; if (foot) foot.appendChild(span);
    function paintFoot() {
      if (!DB.offline || !DB.offline.ready()) { span.innerHTML = ''; return; }
      span.innerHTML = '📶 Dùng được khi mất mạng · đã lưu ' + DB.offline.count() + ' bài' + (DB.offline.savedAt() ? ' (' + hm(DB.offline.savedAt()) + ')' : '') + ' <button type="button" id="off-ref">Cập nhật</button>';
      var b = span.querySelector('#off-ref');
      b.onclick = async function () {
        if (navigator.onLine === false) { toast('Đang mất mạng nên chưa cập nhật được.', 'err'); return; }
        b.disabled = true; b.textContent = 'Đang tải…';
        try { await DB.offline.refresh(); await precacheFonts(); toast('Đã lưu bài mới nhất để làm khi mất mạng.', 'ok'); } catch (e) { toast(e.message, 'err'); }
        paintFoot();
      };
    }
    window.addEventListener('on10:snap', paintFoot);
    window.addEventListener('hashchange', function () { setTimeout(paintFoot, 400); });
    setTimeout(paintFoot, 2500);

    // service worker + lưu sẵn font (KaTeX, Google) để công thức hiện đúng khi mất mạng
    async function precacheFonts() {
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
      var css = Array.prototype.map.call(document.querySelectorAll('link[rel=stylesheet][href^="https://"]'), function (l) { return l.href; }), urls = css.slice();
      for (var i = 0; i < css.length; i++) {
        try {
          var t = await (await fetch(css[i], { mode: 'cors' })).text(), base = css[i];
          (t.match(/url\(([^)]+)\)/g) || []).forEach(function (m) {
            var u = m.slice(4, -1).replace(/^['"]|['"]$/g, ''); if (/^data:/.test(u)) return;
            try { urls.push(new URL(u, base).href); } catch (e) { /* */ }
          });
        } catch (e) { /* */ }
      }
      urls = urls.filter(function (u) { return /\.woff2?($|\?)|\.css($|\?)/.test(u) || /fonts\.googleapis\.com/.test(u); });
      navigator.serviceWorker.controller.postMessage({ t: 'precache', urls: urls });
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      // Mạng chậm nên lỡ mở bản lưu cũ, bản mới về sau: tự làm mới nếu vừa mở và chưa nhập gì
      var swT0 = Date.now(), swTyped = false;
      document.addEventListener('input', function () { swTyped = true; }, true);
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (!e.data || e.data.t !== 'updated') return;
        if (!swTyped && Date.now() - swT0 < 30000 && !sessionStorage.getItem('on10-sw-rl')) {
          sessionStorage.setItem('on10-sw-rl', '1'); location.reload();
        }
      });
      setTimeout(function () { sessionStorage.removeItem('on10-sw-rl'); }, 60000);
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; })
          .then(function () { setTimeout(function () { if (navigator.onLine !== false) precacheFonts(); }, 4000); }).catch(function () { /* */ });
      });
    }
  })();

  // ======================================================================
  // Báo lỗi bài + thống kê hoạt động
  // ======================================================================
  var BL_LOAI = { de: 'Đề bài sai/thiếu', dap_an: 'Đáp án sai', loi_giai: 'Lời giải sai', hien_thi: 'Công thức/hình bị lỗi hiển thị', khac: 'Lỗi khác' };
  // baoLoiMount gắn biểu mẫu báo lỗi vào bài. viewReports cho giáo viên xử lý phản hồi,
  // viewActivity hiển thị số liệu do DB.activityStats trả về.
  function baoLoiMount(box, pid, me) {
    if (!box || !me || DB.mode !== 'supabase' || typeof DB.sendReport !== 'function') return;
    box.innerHTML = '<button type="button" class="bl-open">⚠️ Báo lỗi bài này</button>';
    box.querySelector('.bl-open').onclick = function () {
      box.innerHTML = '<div class="bl-form"><label class="lbl" for="bl-loai">Bài này bị lỗi gì?</label>' +
        '<select id="bl-loai" class="input">' + Object.keys(BL_LOAI).map(function (k) { return '<option value="' + k + '">' + BL_LOAI[k] + '</option>'; }).join('') + '</select>' +
        '<label class="lbl" for="bl-nd">Mô tả thêm <span class="muted">(không bắt buộc)</span></label>' +
        '<textarea id="bl-nd" class="input" rows="3" maxlength="500" placeholder="VD: câu b đáp án phải là 5, không phải 4"></textarea>' +
        '<div class="bl-act"><button type="button" class="btn btn-primary btn-sm" id="bl-send">Gửi báo lỗi</button> <button type="button" class="btn btn-sm" id="bl-cancel">Huỷ</button></div></div>';
      $('#bl-cancel').onclick = function () { baoLoiMount(box, pid, me); };
      $('#bl-send').onclick = async function () {
        var b = this; b.disabled = true;
        try { await DB.sendReport(pid, $('#bl-loai').value, $('#bl-nd').value); box.innerHTML = '<div class="bl-ok">✓ Đã gửi. Cảm ơn bạn, thầy cô sẽ kiểm tra sớm.</div>'; }
        catch (e) { b.disabled = false; toast(vnErrMsg(e), 'err'); }
      };
    };
  }
  function vnErrMsg(e) { return (e && (e.message || e.error_description)) ? String(e.message || e.error_description).replace(/^.*?:\s*/, '') : 'Có lỗi, thử lại nhé.'; }

  async function viewReports() {
    var me = await DB.me();
    if (!me || !me.staff) { V.innerHTML = '<h1>Trang dành cho giáo viên</h1><a href="#/">Về trang chủ</a>'; return; }
    var tt = (/[?&]tt=(\w+)/.exec(location.hash) || [])[1] === 'xong' ? 'da_xu_ly' : 'moi';
    var list = [];
    try { list = await DB.listReports(tt); } catch (e) { V.innerHTML = teacherHead('bl', 'Báo lỗi') + '<div class="card card-pad">' + h(vnErrMsg(e)) + '</div>'; return; }
    V.innerHTML = teacherHead('bl', 'Học sinh báo lỗi đề/đáp án') +
      '<div class="card"><div class="bl-tabs"><a href="#/giao-vien/bao-loi"' + (tt === 'moi' ? ' class="on"' : '') + '>Chưa xử lý</a><a href="#/giao-vien/bao-loi?tt=xong"' + (tt !== 'moi' ? ' class="on"' : '') + '>Đã xử lý</a></div>' +
      (list.length ? '<div class="bl-list">' + list.map(function (r) {
        return '<div class="bl-row2"><div class="bl-main"><b><a href="#/bai/' + h(r.bai_id) + '">' + h(r.bai_id) + '</a> · ' + h(r.tieu_de || '') + '</b>' +
          '<span class="chip">' + h(BL_LOAI[r.loai] || r.loai) + '</span><p>' + (r.noi_dung ? h(r.noi_dung) : '<i class="muted">(không mô tả)</i>') + '</p>' +
          '<small class="muted">' + h(r.ten || 'Học sinh') + ' · ' + fmtTime(r.at) + '</small></div>' +
          '<div class="bl-btns"><a class="btn btn-sm" href="#/soan/' + h(r.bai_id) + '">Sửa bài</a> ' +
          '<button type="button" class="btn btn-sm btn-primary" data-id="' + r.id + '" data-tt="' + (tt === 'moi' ? 'da_xu_ly' : 'moi') + '">' + (tt === 'moi' ? '✓ Đã xử lý' : 'Mở lại') + '</button></div></div>';
      }).join('') + '</div>' : '<p class="card-pad muted">' + (tt === 'moi' ? 'Chưa có báo lỗi nào cần xử lý. 🎉' : 'Chưa có báo lỗi nào đã xử lý.') + '</p>') + '</div>';
    $$('.bl-btns button').forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        try { await DB.resolveReport(+b.getAttribute('data-id'), b.getAttribute('data-tt')); viewReports(); } catch (e) { b.disabled = false; toast(vnErrMsg(e), 'err'); }
      };
    });
  }

  async function viewActivity() {
    var me = await DB.me();
    if (!me || !me.staff) { V.innerHTML = '<h1>Trang dành cho giáo viên</h1><a href="#/">Về trang chủ</a>'; return; }
    var d;
    try { d = await DB.activityStats(14); } catch (e) { V.innerHTML = teacherHead('hd', 'Hoạt động') + '<div class="card card-pad">' + h(vnErrMsg(e)) + '</div>'; return; }
    var days = d.ngay || [], max = Math.max.apply(null, days.map(function (x) { return x.hs; }).concat([1]));
    function kpi(k, v, n) { return '<div class="hd-kpi"><span>' + k + '</span><b>' + v + '</b><small>' + n + '</small></div>'; }
    V.innerHTML = teacherHead('hd', 'Học sinh hoạt động mỗi ngày') +
      '<div class="hd-kpis">' + kpi('Học sinh', d.hs_tong, 'tổng số tài khoản') + kpi('Luyện hôm nay', d.hs_hom_nay, 'học sinh có nộp bài') +
        kpi('Luyện 7 ngày qua', d.hs_7n, 'học sinh (' + (d.hs_tong ? Math.round(100 * d.hs_7n / d.hs_tong) : 0) + '%)') + kpi('Lượt nộp 7 ngày', d.nop_7n, 'bài đã nộp') + '</div>' +
      '<div class="card card-pad"><h2>14 ngày gần nhất</h2><p class="muted small">Cột = số học sinh có nộp bài trong ngày.</p>' +
      '<div class="hd-bars" role="img" aria-label="Số học sinh hoạt động mỗi ngày">' + days.map(function (x) {
        var dt = x.d.slice(8, 10) + '/' + x.d.slice(5, 7);
        return '<div class="hd-col" title="' + dt + ': ' + x.hs + ' học sinh, ' + x.nop + ' lượt nộp"><em>' + x.hs + '</em><i style="height:' + Math.max(3, Math.round(100 * x.hs / max)) + '%"></i><span>' + dt + '</span></div>';
      }).join('') + '</div></div>' +
      (d.loi_moi ? '<div class="card card-pad"><a href="#/giao-vien/bao-loi">⚠️ Có ' + d.loi_moi + ' báo lỗi chưa xử lý →</a></div>' : '');
  }
  ROUTES.splice(1, 0, [/^#\/giao-vien\/bao-loi(\?.*)?$/, viewReports, 'Báo lỗi'], [/^#\/giao-vien\/hoat-dong$/, viewActivity, 'Hoạt động']);

  // Mở trang đầu tiên sau khi đã thêm các tuyến phụ và gắn xong các hàm xử lý của ứng dụng.
  route();
})();