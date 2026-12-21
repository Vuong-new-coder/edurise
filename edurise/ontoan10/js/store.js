/* ===================== js/store.js ===================== */
// @06 Dữ liệu cục bộ và phân quyền
// DB cung cấp các hàm đọc và ghi cho giao diện. Khối này tạo bản cục bộ và các phép tính dùng chung.
// Khi REMOTE bật, js/store-supabase.js thay một số phương thức trên cùng đối tượng DB.
var DB = (function () {
  var KEY = 'on10.oj.v1', UKEY = 'on10.oj.user';
  var data = null;
  // Có cấu hình Supabase (js/config.js) → dữ liệu lấy từ máy chủ, xem js/store-supabase.js.
  // Các hàm tính toán bên dưới dùng chung cho cả hai chế độ.
  var REMOTE = !!(window.ON10_CONFIG && window.ON10_CONFIG.supabaseUrl && window.ON10_CONFIG.supabaseAnonKey);
  var remoteMe = null;
  function emptyData() {
    return { version: 1, problems: [], users: [], subs: [], viewed: {}, attempts: [], contests: [], classes: [], org: null, gvLop: [], notifs: [], profiles: {}, posts: [] };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // load ưu tiên dữ liệu trong bộ nhớ. Ở chế độ máy chủ, fetchAll nạp dữ liệu qua I.setData.
  function load() {
    if (data) return data;
    if (REMOTE) return (data = emptyData());
    try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { data = null; }
    if (!data || !Array.isArray(data.problems)) {
      data = { version: 1, problems: clone(window.SEED_PROBLEMS || []), users: [], subs: [], viewed: {} };
      data.problems.forEach(function (p) { p.createdAt = Date.now(); });
      save();
    }
    data.users = data.users || [];
    data.subs = data.subs || [];
    data.viewed = data.viewed || {};
    data.attempts = data.attempts || [];
    data.classes = data.classes || [];
    data.org = data.org || null;
    data.gvLop = data.gvLop || [];
    data.notifs = data.notifs || [];
    data.profiles = data.profiles || {};
    data.posts = data.posts || [];
    var changed = false;
    // Giáo viên đầu tiên (người thiết lập) là admin
    if (!data.users.some(function (u) { return u.role === 'admin'; })) {
      var first = data.users.find(function (u) { return u.role === 'gv'; });
      if (first) { first.role = 'admin'; changed = true; }
    }
    // Tài khoản cũ (chỉ có tên) → học sinh chưa xếp lớp, cấp tên đăng nhập + mật khẩu
    data.users.forEach(function (u) {
      if (!u.role) { u.role = 'hs'; changed = true; }
      if (u.lopId === undefined) { u.lopId = null; changed = true; }
      if (!u.username) { u.username = makeUsername(u.name); changed = true; }
      if (!u.pass) { u.pass = makePass(); changed = true; }
    });
    if (!data.contests) {
      var have = {};
      data.problems.forEach(function (p) { have[p.id] = 1; });
      data.contests = (window.SEED_CONTESTS || []).map(clone).map(function (c) {
        c.pids = c.pids.filter(function (id) { return have[id]; });
        c.createdAt = Date.now();
        return c;
      }).filter(function (c) { return c.pids.length; });
      changed = true;
    }
    if (!data.oldMigrated) { migrateOld(); data.oldMigrated = true; changed = true; }
    if (changed) save();
    return data;
  }

  // Chuyển các cuộc thi giáo viên đã soạn ở bản demo cũ (khoá on10.cuocthi.v1) sang ngân hàng bài mới
  function migrateOld() {
    var old;
    try { old = JSON.parse(localStorage.getItem('on10.cuocthi.v1')); } catch (e) { return; }
    if (!old || !Array.isArray(old.contests)) return;
    old.contests.forEach(function (c) {
      if (!c || !Array.isArray(c.questions) || !c.questions.length) return;
      if (c.name === 'Thi thử Toán vào 10 – Tuần 4') return;   // đề mẫu cũ – đã có trong bộ bài mới
      var pids = [];
      c.questions.forEach(function (q) {
        if (!q) return;
        var p = clean({ loai: 'trac_nghiem', de: q.text, lua_chon: q.opts, dap_an: q.answer, dang: 'Chưa phân loại', do_kho: 2 });
        if (validate(p).length) return;
        p.id = nextId();
        p.createdAt = Date.now();
        data.problems.push(p);
        pids.push(p.id);
      });
      if (pids.length) {
        data.contests.push({ id: nextCid(), ten: String(c.name || 'Cuộc thi').slice(0, 120), phut: Math.min(180, Math.max(1, parseInt(c.minutes, 10) || 10)), pids: pids, createdAt: c.createdAt || Date.now() });
      }
    });
  }
  function nextCid() {
    var max = 0;
    (data.contests || []).forEach(function (c) {
      var n = parseInt(String(c.id).replace(/\D/g, ''), 10);
      if (n > max) max = n;
    });
    return 'C' + String(max + 1).padStart(3, '0');
  }
  function save() {
    if (REMOTE) return;
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { throw new Error('Không lưu được vào trình duyệt (bộ nhớ đầy hoặc bị chặn).'); }
  }
  function meId() { if (REMOTE) return remoteMe; try { return localStorage.getItem(UKEY); } catch (e) { return null; } }
  function meUser() { var id = meId(); return load().users.find(function (u) { return u.id === id; }) || null; }
  function active(u) { return !u.status || u.status === 'hoat_dong'; }
  // Nhóm hàm này xác định vai trò và lớp được quản lý. Với Supabase, máy chủ còn kiểm tra quyền truy cập.
  function isStaffRole(u) { return !!u && (u.role === 'gv' || u.role === 'admin'); }
  function isGV(u) { return isStaffRole(u) && active(u); }          // giáo viên hoặc admin
  function isAdmin(u) { return !!u && u.role === 'admin' && active(u); }
  // Lớp do người này quản lý (admin: mọi lớp)
  function managedLops(u) {
    if (isAdmin(u)) return data.classes.map(function (l) { return l.id; });
    if (!isGV(u)) return [];
    return data.gvLop.filter(function (g) { return g.gvId === u.id; }).map(function (g) { return g.lopId; });
  }
  function manages(u, lopId) { return isAdmin(u) || (!!lopId && managedLops(u).indexOf(lopId) >= 0); }
  function needAdmin() {
    var u = meUser();
    if (!isAdmin(u)) throw new Error('Chỉ admin mới làm được việc này.');
    return u;
  }
  // Giả lập phân quyền phía máy chủ (RLS): việc của giáo viên phải kiểm tra ở lớp dữ liệu
  function needGV() {
    var u = meUser();
    if (!isGV(u)) throw new Error('Chỉ tài khoản giáo viên mới làm được việc này.');
    return u;
  }
  function findL(id) { return data.classes.find(function (l) { return l.id === id; }) || null; }
  function lopTen(id) { var l = id ? findL(id) : null; return l ? l.ten : null; }
  function pub(u) {
    return { id: u.id, name: u.name, username: u.username, role: u.role, status: u.status || 'hoat_dong', lopId: u.lopId || null, lopTen: lopTen(u.lopId),
             orgTen: data.org ? data.org.ten : null, staff: isGV(u), admin: isAdmin(u), quanLy: managedLops(u),
             unread: data.notifs.filter(function (n) { return !n.daDoc && notifFor(n, u); }).length, decor: decor(u) };
  }
  // Tên đăng nhập: tên + chữ cái đầu họ, đệm. "Nguyễn Minh An" → "an.nm"
  function makeUsername(name) {
    var w = R.plain(name).replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    var base = !w.length ? 'hs' : w.length === 1 ? w[0] : w[w.length - 1] + '.' + w.slice(0, -1).map(function (x) { return x[0]; }).join('');
    base = base.slice(0, 24);
    var name2 = base, k = 2;
    var taken = function (n) { return (data.users || []).some(function (u) { return u.username === n; }); };
    while (taken(name2)) name2 = base + (k++);
    return name2;
  }
  function makePass() { return String(Math.floor(100000 + Math.random() * 900000)); }
  function cleanName(n) { return String(n || '').trim().replace(/\s+/g, ' '); }
  // Cuộc thi giao cho lớp nào: lopIds = null → mọi lớp; mảng → chỉ các lớp đó
  // Học sinh chỉ thấy cuộc thi giao cho lớp mình (hoặc giao cho mọi lớp); chưa đăng nhập: chỉ cuộc thi mọi lớp
  // canSee xét cuộc thi có mở cho lớp của người dùng hay không. editable và needOwner xét quyền chỉnh sửa.
  function canSee(c, u) {
    if (!c.lopIds) return true;
    if (!u) return false;
    if (isGV(u)) return true;
    return !!u.lopId && c.lopIds.indexOf(u.lopId) >= 0;
  }
  function inLop(u, lopId) {
    if (!u || u.role !== 'hs' || !active(u)) return false;   // chờ duyệt / bị khoá: không tính vào xếp hạng, thống kê
    if (!lopId) return true;
    if (lopId === 'none') return !u.lopId;
    return u.lopId === lopId;
  }
  // Học sinh: câu "chỉ dùng trong đề" không bao giờ hiện ở luyện tập; câu thuộc cuộc thi chưa đóng bị khóa tạm.
  function protectedProblem(id) {
    if (isGV(meUser())) return false;
    var p = findP(id);
    return !!(p && p.rieng) || data.contests.some(function (c) { return c.ketThuc && Date.now() < c.ketThuc && c.pids.indexOf(id) >= 0; });
  }
  function editable(item) { if (item && item.foreignOrg) return false; return isAdmin(meUser()) || !!(item && item.createdBy && item.createdBy === meId()); }
  function needOwner(item) { if (item && !editable(item)) throw new Error('Chỉ người tạo hoặc quản trị viên được sửa, xóa đề này.'); }
  function findP(id) { return load().problems.find(function (p) { return p.id === id; }) || null; }

  // Tab khác thay đổi dữ liệu → đọc lại
  window.addEventListener('storage', function (e) {
    if (REMOTE) return;
    if (e.key === KEY || e.key === UKEY) { data = null; if (api.onChange) api.onChange(); }
  });

  function statsFor(pid) {
    var subs = data.subs.filter(function (s) { return s.pid === pid; });
    var ac = subs.filter(function (s) { return s.verdict === 'AC'; });
    var solvers = {};
    ac.forEach(function (s) { solvers[s.userId] = 1; });
    return {
      nopCount: subs.length, acCount: ac.length, solvedBy: Object.keys(solvers).length,
      rate: subs.length ? Math.round(ac.length / subs.length * 100) : null
    };
  }
  function myStatus(userId) {
    var m = {};
    if (!userId) return m;
    data.subs.forEach(function (s) {
      if (s.userId !== userId) return;
      if (s.verdict === 'AC') m[s.pid] = 'ac';
      else if (!m[s.pid]) m[s.pid] = 'tried';
    });
    return m;
  }

  function autoTitle(de) {
    var first = String(de || '').replace(/\$\$[\s\S]*?\$\$/g, ' ').split('\n')
      .map(function (l) { return l.trim(); }).filter(Boolean)[0] || 'Bài không tên';
    if (first.length <= 70) return first;
    var cut = first.slice(0, 70);
    if ((cut.match(/\$/g) || []).length % 2) cut = cut.slice(0, cut.lastIndexOf('$'));
    return cut.replace(/\s+\S*$/, '') + '…';
  }

  // clean chuẩn hóa dữ liệu theo loại câu. validate kiểm tra bài đã đủ điều kiện lưu chưa.
  function clean(p) {
    var q = {
      id: p.id || null,
      tieu_de: String(p.tieu_de || '').trim(),
      dang: String(p.dang || '').trim(),
      do_kho: parseInt(p.do_kho, 10) || 2,
      loai: p.loai,
      de: String(p.de || '').trim(),
      goi_y: String(p.goi_y || '').trim(),
      loi_giai: String(p.loi_giai || '').trim()
    };
    if (q.loai === 'dung_sai') {
      q.lua_chon = (p.lua_chon || []).map(function (x) { return String(x || '').trim(); });
      q.dap_an = TF.normalize(p.dap_an);
    } else if (q.loai === 'trac_nghiem') {
      q.lua_chon = (p.lua_chon || []).map(function (o) { return String(o == null ? '' : o).trim(); });
      q.dap_an = (p.dap_an === null || p.dap_an === undefined || p.dap_an === '') ? null : +p.dap_an;
    } else {
      q.dap_an = String(p.dap_an == null ? '' : p.dap_an).trim();
    }
    if (!q.tieu_de) q.tieu_de = autoTitle(q.de);
    // Bộ đề / riêng đề thi: chỉ ghi khi giao diện gửi lên (sửa bài cũ không làm mất)
    if (p.bo_de !== undefined) q.bo_de = String(p.bo_de || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (p.rieng !== undefined) q.rieng = !!p.rieng;
    // Câu thuộc cuộc thi (nhập từ Word khi tổ chức thi): không vào ngân hàng, luôn ẩn với học sinh
    if (p.thuoc_thi !== undefined) { q.thuoc_thi = !!p.thuoc_thi; if (q.thuoc_thi) q.rieng = true; }
    return q;
  }

  function validate(p) {
    var e = [];
    if (!p.de) e.push('Đề bài trống');
    if (!p.dang) e.push('Chưa nhập dạng bài');
    if ([1, 2, 3].indexOf(p.do_kho) < 0) e.push('Độ khó phải là 1, 2 hoặc 3');
    if (p.loai === 'trac_nghiem') {
      if (!Array.isArray(p.lua_chon) || p.lua_chon.length !== 4 || p.lua_chon.some(function (o) { return !o; })) e.push('Cần đủ 4 phương án A–D');
      if ([0, 1, 2, 3].indexOf(p.dap_an) < 0) e.push('Chưa chọn đáp án đúng');
    } else if (p.loai === 'dung_sai') {
      if (!Array.isArray(p.lua_chon) || p.lua_chon.length !== 4 || p.lua_chon.some(function (x) { return !x; })) e.push('Cần đủ 4 ý a–d');
      if (!TF.complete(p.dap_an)) e.push('Cần đủ 4 đáp án Đúng/Sai');
    } else if (p.loai === 'dien_so') {
      var c = Checker.validateSpec(p.dap_an);
      if (c) e.push(c);
    } else if (p.loai === 'tu_luan') {
      if (!p.loi_giai) e.push('Bài tự luận cần có Lời giải / hướng dẫn chấm để AI chấm điểm');
    } else e.push('Loại bài không hợp lệ');
    return e;
  }

  function nextId() {
    var max = 0;
    data.problems.forEach(function (p) {
      var n = parseInt(String(p.id).replace(/\D/g, ''), 10);
      if (n > max) max = n;
    });
    return 'T' + String(max + 1).padStart(3, '0');
  }

  // api được trả về dưới tên DB. Ví dụ, listProblems bên dưới chính là hàm viewList gọi.
  var api = {
    mode: 'local',
    onChange: null,
    validate: function (p) { return validate(clean(p)); },

    // ---- Tài khoản: giáo viên cấp cho học sinh, đăng nhập bằng tên đăng nhập + mật khẩu ----
    me: async function () { load(); var u = meUser(); return u ? pub(u) : null; },
    org: async function () { load(); return { ten: data.org ? data.org.ten : null, hasTeacher: data.users.some(isGV) }; },
    login: async function (username, pass) {
      load();
      var un = String(username || '').trim().toLowerCase();
      if (!un || !String(pass || '').trim()) throw new Error('Nhập tên đăng nhập và mật khẩu.');
      var u = data.users.find(function (x) { return x.username === un; });
      if (!u || u.pass !== String(pass).trim()) throw new Error('Sai tên đăng nhập hoặc mật khẩu.');
      localStorage.setItem(UKEY, u.id);
      return pub(u);
    },
    logout: async function () { try { localStorage.removeItem(UKEY); } catch (e) {} },
    // Lần đầu dùng: tạo tổ chức + tài khoản giáo viên (+ lớp đầu tiên)
    setup: async function (o) {
      load();
      if (data.users.some(isGV)) throw new Error('Đã có tài khoản giáo viên. Hãy đăng nhập.');
      var org = cleanName(o.org), name = cleanName(o.name), un = String(o.username || '').trim().toLowerCase(), pw = String(o.pass || '');
      if (!org) throw new Error('Nhập tên trường / trung tâm.');
      if (!name) throw new Error('Nhập họ tên giáo viên.');
      if (!/^[a-z0-9._]{3,24}$/.test(un)) throw new Error('Tên đăng nhập 3–24 ký tự: chữ thường không dấu, số, dấu chấm.');
      if (data.users.some(function (u) { return u.username === un; })) throw new Error('Tên đăng nhập đã có người dùng.');
      if (pw.length < 6) throw new Error('Mật khẩu ít nhất 6 ký tự.');
      data.org = { id: 'ORG1', ten: org.slice(0, 80), createdAt: Date.now() };
      var u = { id: uid(), name: name.slice(0, 40), username: un, pass: pw, role: 'admin', lopId: null, createdAt: Date.now() };
      data.users.push(u);
      var lop = cleanName(o.lop);
      if (lop) data.classes.push({ id: nextLid(), ten: lop.slice(0, 40), nienKhoa: cleanName(o.nienKhoa).slice(0, 20), createdAt: Date.now() });
      save();
      localStorage.setItem(UKEY, u.id);
      return pub(u);
    },
    changePassword: async function (oldPw, newPw) {
      load();
      var u = meUser();
      if (!u) throw new Error('Cần đăng nhập.');
      if (u.pass !== String(oldPw || '')) throw new Error('Mật khẩu hiện tại không đúng.');
      if (String(newPw || '').length < 6) throw new Error('Mật khẩu mới ít nhất 6 ký tự.');
      u.pass = String(newPw); save();
    },

    // ---- Bài tập ----
    listProblems: async function () {
      load();
      var st = myStatus(meId());
      return data.problems.filter(function (p) { return !protectedProblem(p.id); }).map(function (p) {
        return {
          id: p.id, tieu_de: p.tieu_de, dang: p.dang, do_kho: p.do_kho, loai: p.loai, canEdit: editable(p),
          bo_de: p.bo_de || '', rieng: !!p.rieng, thuoc_thi: !!p.thuoc_thi, mine: !!(p.createdBy && p.createdBy === meId()), createdAt: p.createdAt || 0,
          searchText: R.plain(p.id + ' ' + p.tieu_de + ' ' + p.de + ' ' + p.dang + ' ' + (p.bo_de || '')),
          status: st[p.id] || null, stats: statsFor(p.id)
        };
      });
    },
    // Góc nhìn học sinh: không kèm đáp án; lời giải chỉ mở khi đã giải hoặc chọn xem
    getProblem: async function (id) {
      load();
      var p = findP(id);
      if (!p) return null;
      if (protectedProblem(id)) throw new Error('Câu này đang dùng trong cuộc thi. Luyện tập mở lại sau giờ đóng.');
      var me = meId();
      var solved = data.subs.some(function (s) { return s.userId === me && s.pid === id && s.verdict === 'AC'; });
      var viewed = !!(me && data.viewed[me + '|' + id]);
      var ids = data.problems.map(function (x) { return x.id; });
      var k = ids.indexOf(id);
      var out = {
        id: p.id, tieu_de: p.tieu_de, dang: p.dang, do_kho: p.do_kho, loai: p.loai, canEdit: editable(p), de: p.de,
        lua_chon: (p.loai === 'trac_nghiem' || p.loai === 'dung_sai') && p.lua_chon ? p.lua_chon.slice() : null,
        goi_y: p.goi_y, solved: solved, viewed: viewed, stats: statsFor(id),
        prev: ids[k - 1] || null, next: ids[k + 1] || null
      };
      if (solved || viewed || isGV(meUser())) {   // giáo viên luôn xem được đáp án
        out.loi_giai = p.loi_giai;
        out.dap_an_hien = p.loai === 'dung_sai' ? TF.format(p.dap_an) : p.loai === 'trac_nghiem'
          ? 'ABCD'[p.dap_an] + '. ' + p.lua_chon[p.dap_an]
          : p.loai === 'tu_luan' ? (p.dap_an ? String(p.dap_an) : 'Bài tự luận – xem lời giải bên dưới')
          : String(p.dap_an).split('|')[0].trim();
        out.dap_an_tn = p.loai === 'trac_nghiem' ? p.dap_an : null;
      }
      return out;
    },
    // Góc nhìn giáo viên (soạn bài)
    getProblemFull: async function (id) { load(); needGV(); var p = findP(id); needOwner(p); return p ? clone(p) : null; },
    tags: async function () {
      load();
      var set = {};
      (window.DANG_MAC_DINH || []).concat(data.problems.map(function (p) { return p.dang; }))
        .forEach(function (t) { if (t) set[t] = 1; });
      return Object.keys(set);
    },

    saveProblem: async function (p) {
      load(); needGV();
      var q = clean(p);
      var errs = validate(q);
      if (errs.length) throw new Error(errs.join(' · '));
      var old = q.id ? findP(q.id) : null;
      needOwner(old);
      q.createdBy = old ? old.createdBy : meId();
      if (old) {
        q.createdAt = old.createdAt;
        if (q.bo_de === undefined && old.bo_de) q.bo_de = old.bo_de;
        if (q.rieng === undefined && old.rieng) q.rieng = true;
        if (q.thuoc_thi === undefined && old.thuoc_thi) { q.thuoc_thi = true; q.rieng = true; }
        data.problems[data.problems.indexOf(old)] = q;
      } else {
        q.id = nextId();
        q.createdBy = meId();
        q.createdAt = Date.now();
        data.problems.push(q);
      }
      save();
      return q.id;
    },
    // Thêm nhiều bài: kiểm tra hết rồi mới lưu (lỗi một bài → không lưu bài nào)
    addProblems: async function (list) {
      load(); needGV();
      var qs = list.map(function (p) { var c = clean(p); c.id = null; return c; });
      qs.forEach(function (q, i) {
        var e = validate(q);
        if (e.length) throw new Error('Bài thứ ' + (i + 1) + ': ' + e.join(' · '));
      });
      var ids = qs.map(function (q) {
        q.id = nextId();
        q.createdBy = meId();
        q.createdAt = Date.now();
        data.problems.push(q);
        return q.id;
      });
      save();
      return ids;
    },
    deleteProblem: async function (id) {
      load(); needGV(); needOwner(findP(id));
      data.problems = data.problems.filter(function (p) { return p.id !== id; });
      data.subs = data.subs.filter(function (s) { return s.pid !== id; });
      Object.keys(data.viewed).forEach(function (k) { if (k.split('|')[1] === id) delete data.viewed[k]; });
      save();
    },
    exportData: async function () {
      load(); needGV();
      return { app: 'on10-oj', version: 1, exportedAt: new Date().toISOString(), problems: clone(data.problems) };
    },

    // ---- Nộp bài ----
    // Nộp bài luyện tại máy. Sau khi chấm theo loại câu, ghi kết quả vào subs để xem lịch sử và xếp hạng.
    submit: async function (pid, answer) {
      load();
      var u = meUser();
      if (!u) throw new Error('Cần đăng nhập để nộp bài.');
      if (protectedProblem(pid)) throw new Error('Câu này đang dùng trong cuộc thi. Hãy đợi giờ đóng.');
      var p = findP(pid);
      if (!p) throw new Error('Không tìm thấy bài.');
      var r, shown;
      if (p.loai === 'dung_sai') {
        if (!TF.complete(answer)) return {verdict:'PE',msg:'Chọn Đúng hoặc Sai cho đủ 4 ý.'};
        r = {verdict:TF.normalize(answer) === p.dap_an ? 'AC':'WA'}; shown = TF.format(answer);
      } else if (p.loai === 'trac_nghiem') {
        if ([0, 1, 2, 3].indexOf(answer) < 0) return { verdict: 'PE', msg: 'Hãy chọn một phương án.' };
        r = { verdict: answer === p.dap_an ? 'AC' : 'WA' };
        shown = 'ABCD'[answer];
      } else {
        r = Checker.check(answer, p.dap_an);
        if (r.verdict === 'PE') return r;          // lỗi định dạng: không tính lượt
        shown = String(answer).trim().slice(0, 200);
      }
      data.subs.push({ id: uid(), userId: u.id, pid: pid, answer: shown, verdict: r.verdict, at: Date.now() });
      save();
      return r;
    },
    viewSolution: async function (pid) {
      load();
      var u = meUser();
      if (!u) throw new Error('Cần đăng nhập.');
      if (protectedProblem(pid)) throw new Error('Lời giải mở lại sau giờ đóng cuộc thi.');
      if (!data.viewed[u.id + '|' + pid]) { data.viewed[u.id + '|' + pid] = Date.now(); save(); }
    },
    submissions: async function (opts) {
      load();
      opts = opts || {};
      var me = meId(), names = {}, titles = {};
      data.users.forEach(function (u) { names[u.id] = u.name; });
      data.problems.forEach(function (p) { titles[p.id] = p.tieu_de; });
      return data.subs
        .filter(function (s) { return (!opts.pid || s.pid === opts.pid) && (!opts.mine || s.userId === me); })
        .slice().reverse().slice(0, opts.limit || 300)
        .map(function (s) {
          return Object.assign({}, s, { userName: names[s.userId] || '?', title: titles[s.pid] || '(bài đã xoá)', isMe: s.userId === me });
        });
    },

    ranking: async function (lopId) { load(); return rankRows(lopId); }
  };

  // Xếp hạng luyện tập: số bài giải (không tính bài đã xem lời giải trước khi giải),
  // bằng nhau thì ít lần sai hơn, rồi ai đạt mốc đó sớm hơn.
  function rankRows(lopId) {
      var me = meId(), by = {};
      data.subs.forEach(function (s) {
        var u = by[s.userId] || (by[s.userId] = {});
        var pr = u[s.pid] || (u[s.pid] = { wa: 0, ac: null });
        if (pr.ac) return;
        if (s.verdict === 'AC') pr.ac = s.at; else pr.wa++;
      });
      var rows = data.users.filter(function (u) { return by[u.id] && inLop(u, lopId); }).map(function (u) {
        var solved = 0, wa = 0, last = 0, tried = 0;
        Object.keys(by[u.id]).forEach(function (pid) {
          var pr = by[u.id][pid], v = data.viewed[u.id + '|' + pid];
          tried++;
          if (pr.ac && (!v || pr.ac < v)) { solved++; wa += pr.wa; last = Math.max(last, pr.ac); }
        });
        return { userId: u.id, name: u.name, lopTen: lopTen(u.lopId), solved: solved, wa: wa, last: last, tried: tried, isMe: u.id === me, decor: decor(u) };
      });
      rows.sort(function (a, b) { return b.solved - a.solved || a.wa - b.wa || a.last - b.last; });
      return rows;
  }

  // ======================================================================
  // Cuộc thi – đề lấy câu từ ngân hàng bài
  // ======================================================================
  // @07 Lượt thi, thống kê, lớp và hồ sơ
  // cid là mã cuộc thi, aid là mã một lượt làm bài. Trong bản cục bộ, startAttempt mở hoặc tiếp tục lượt,
  // saveAnswer lưu từng câu và finalize tổng kết điểm.
  function findC(id) { return (load().contests || []).find(function (c) { return c.id === id; }) || null; }
  function findA(id) { return load().attempts.find(function (a) { return a.id === id; }) || null; }
  function activeAttempt(cid, userId) {
    return data.attempts.find(function (a) { return a.cid === cid && a.userId === userId && !a.submittedAt; }) || null;
  }
  function isBlank(v) { return v === undefined || v === null || String(v).trim() === ''; }
  function grade(p, ans) {
    if (isBlank(ans)) return 'BL';
    if (p.loai === 'dung_sai') return TF.complete(ans) && TF.normalize(ans) === p.dap_an ? 'AC' : 'WA';
    if (p.loai === 'trac_nghiem') return +ans === p.dap_an ? 'AC' : 'WA';
    return Checker.check(ans, p.dap_an).verdict === 'AC' ? 'AC' : 'WA';
  }
  function answerText(p, ans) {
    if (isBlank(ans)) return '';
    return p && p.loai === 'dung_sai' ? TF.format(ans) : p && p.loai === 'trac_nghiem' ? 'ABCD'[+ans] + '. ' + p.lua_chon[+ans] : String(ans);
  }
  function keyText(p) {
    if (!p) return '';
    return p.loai === 'dung_sai' ? TF.format(p.dap_an) : p.loai === 'trac_nghiem' ? 'ABCD'[p.dap_an] + '. ' + p.lua_chon[p.dap_an] : String(p.dap_an).split('|')[0].trim();
  }
  function finalize(a, auto) {
    a.details = a.pids.map(function (pid) {
      var p = (a.snapshot || []).find(function (q) { return q.id === pid; }) || findP(pid), ans = a.answers[pid];
      return { pid: pid, answer: isBlank(ans) ? null : ans, verdict: p ? grade(p, ans) : 'WA' };
    });
    a.score = a.details.filter(function (d) { return d.verdict === 'AC'; }).length;
    a.total = a.details.length;
    var end = Math.min(Date.now(), a.endsAt);
    a.secs = Math.max(0, Math.round((end - a.startedAt) / 1000));
    a.submittedAt = end;
    a.auto = !!auto;
  }
  // Đóng các bài quá giờ mà chưa bấm nộp
  function sweep() {
    if (REMOTE) return;     // máy chủ tự đóng bài quá giờ (RPC dong_bai_qua_han)
    var n = 0;
    data.attempts.forEach(function (a) { if (!a.submittedAt && Date.now() > a.endsAt + 30000) { finalize(a, true); n++; } });
    if (n) save();
  }
  // Mỗi người lấy lần tốt nhất: nhiều câu đúng hơn, rồi ít thời gian hơn, rồi nộp sớm hơn
  function contestRows(cid, lopId) {
    var me = meId(), best = {}, tries = {}, users = {};
    data.users.forEach(function (u) { users[u.id] = u; });
    data.attempts.forEach(function (a) {
      if (a.cid !== cid || !a.submittedAt || !inLop(users[a.userId], lopId)) return;
      tries[a.userId] = (tries[a.userId] || 0) + 1;
      var b = best[a.userId];
      if (!b || a.score > b.score || (a.score === b.score && (a.secs < b.secs || (a.secs === b.secs && a.submittedAt < b.submittedAt)))) best[a.userId] = a;
    });
    return Object.keys(best).map(function (uid2) {
      var a = best[uid2];
      return { userId: uid2, name: users[uid2].name, lopTen: lopTen(users[uid2].lopId), score: a.score, total: a.total, secs: a.secs, at: a.submittedAt, tries: tries[uid2], attemptId: a.id, isMe: uid2 === me };
    }).sort(function (x, y) { return y.score - x.score || x.secs - y.secs || x.at - y.at; });
  }
  function fmtGio(t) {
    var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ' ngày ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  // Trạng thái theo giờ mở/đóng: 'sap' | 'dang' | 'xong'
  function contestState(c, now) {
    now = now || Date.now();
    if (c.batDau && now < c.batDau) return 'sap';
    if (c.ketThuc && now >= c.ketThuc) return 'xong';
    return 'dang';
  }
  function contestSummary(c) {
    var me = meId(), rk = contestRows(c.id);
    var k = rk.findIndex(function (r) { return r.isMe; });
    return {
      id: c.id, ten: c.ten, phut: c.phut, canEdit: editable(c), soCau: c.pids.length, soNguoi: rk.length,
      batDau: c.batDau || null, ketThuc: c.ketThuc || null, trangThai: contestState(c),
      lop: (c.congKhai ? "🌐 Công khai" : "🔒 Nội bộ · " + lopLabel(c)), congKhai: !!c.congKhai,
      leader: rk[0] ? { name: rk[0].name, score: rk[0].score, total: rk[0].total, secs: rk[0].secs } : null,
      mine: k >= 0 ? { hang: k + 1, score: rk[k].score, total: rk[k].total } : null,
      dangLam: !!(me && activeAttempt(c.id, me))
    };
  }

  function lopLabel(c) {
    if (!c.lopIds) return 'Mọi lớp';
    var names = c.lopIds.map(lopTen).filter(Boolean);
    return names.length ? 'Lớp ' + names.join(', ') : 'Chưa giao lớp nào';
  }
  function visibleContests() {
    var u = meUser();
    return data.contests.filter(function (c) { return canSee(c, u); });
  }

  api.listContests = async function () {
    load(); sweep();
    return visibleContests().slice().reverse().map(contestSummary);
  };
  api.getContest = async function (cid) {
    load(); sweep();
    var c = findC(cid);
    return c && canSee(c, meUser()) ? contestSummary(c) : null;
  };
  api.getContestFull = async function (cid) { load(); needGV(); var c = findC(cid); needOwner(c); return c ? clone(c) : null; };
  api.saveContest = async function (c) {
    load(); needGV();
    var lopIds = c.lopIds === null || c.lopIds === undefined ? null
      : c.lopIds.filter(function (id, i, arr) { return findL(id) && arr.indexOf(id) === i; });
    if (lopIds && !lopIds.length) throw new Error('Chọn ít nhất một lớp được thi (hoặc chọn “Mọi lớp”).');
    var ten = String(c.ten || '').trim().replace(/\s+/g, ' ');
    var phut = parseInt(c.phut, 10);
    var pids = (c.pids || []).filter(function (id, i, arr) { return findP(id) && arr.indexOf(id) === i; });
    if (!ten) throw new Error('Hãy nhập tên cuộc thi.');
    if (ten.length > 120) throw new Error('Tên cuộc thi tối đa 120 ký tự.');
    if (!(phut >= 1 && phut <= 180)) throw new Error('Thời gian làm bài từ 1 đến 180 phút.');
    if (!pids.length) throw new Error('Chọn ít nhất 1 câu cho đề thi.');
    var gio = checkTimes(c.batDau, c.ketThuc);
    var old = c.id ? findC(c.id) : null;
    needOwner(old);
    if (!isAdmin(meUser()) && (!lopIds || lopIds.some(function (id) { return !manages(meUser(), id); }))) throw new Error('Chỉ giao cho lớp mình phụ trách.');
    if (old) {
      var oldPids = old.pids.slice();
      old.ten = ten; old.phut = phut; old.pids = pids; old.lopIds = lopIds; old.batDau = gio.batDau; old.ketThuc = gio.ketThuc;
      // Dời giờ kết thúc sớm hơn: bài đang làm cũng dừng theo
      if (gio.ketThuc) data.attempts.forEach(function (a) {
        if (a.cid === old.id && !a.submittedAt && a.endsAt > gio.ketThuc) a.endsAt = Math.max(a.startedAt, gio.ketThuc);
      });
      notifyContest(old); sweepContestOwned(oldPids); save(); return old.id;
    }
    var nc = { id: nextCid(), createdBy: meId(), ten: ten, phut: phut, pids: pids, lopIds: lopIds, batDau: gio.batDau, ketThuc: gio.ketThuc, createdAt: Date.now() };
    data.contests.push(nc);
    notifyContest(nc);
    sweepContestOwned([]);
    save();
    return nc.id;
  };
  // Giống máy chủ: xoá câu "thuộc cuộc thi" không còn đề nào dùng (vừa bỏ khỏi đề, hoặc nhập mà không lưu sau 1 ngày)
  function unused(id) { return !data.contests.some(function (x) { return x.pids.indexOf(id) >= 0; }); }
  function sweepContestOwned(justRemoved) {
    var day = Date.now() - 864e5, gone = data.problems.filter(function (p) {
      return p.thuoc_thi && editable(p) && unused(p.id) && (justRemoved.indexOf(p.id) >= 0 || (p.createdAt || 0) < day);
    }).map(function (p) { return p.id; });
    if (!gone.length) return 0;
    data.problems = data.problems.filter(function (p) { return gone.indexOf(p.id) < 0; });
    data.subs = data.subs.filter(function (x) { return gone.indexOf(x.pid) < 0; });
    return gone.length;
  }
  api.moveToBank = async function (ids) {
    load(); needGV();
    var ps = ownedProblems(ids).filter(function (p) { return p.thuoc_thi; });
    ps.forEach(function (p) { p.thuoc_thi = false; });
    save(); return ps.length;
  };
  // Giống máy chủ: mỗi học sinh được giao nhận 1 thông báo cho mỗi cuộc thi
  function vnTime(t) { var d = new Date(t + 7 * 3600e3); var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ' ' + p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1); }
  function notifyContest(c) {
    if (c.ketThuc && c.ketThuc <= Date.now()) return;
    var link = '#/cuoc-thi/' + c.id, now = Date.now();
    var text = 'Cuộc thi mới: ' + c.ten + ' · ' + c.phut + ' phút' + (c.batDau && c.batDau > now ? ' · mở lúc ' + vnTime(c.batDau) : '') + (c.ketThuc ? ' · đóng lúc ' + vnTime(c.ketThuc) : '');
    data.users.forEach(function (u) {
      if (u.role !== 'hs' || (u.status || 'hoat_dong') !== 'hoat_dong' || (c.lopIds && c.lopIds.indexOf(u.lopId) < 0)) return;
      if (data.notifs.some(function (n) { return n.to === u.id && n.loai === 'cuoc_thi' && n.lienKet === link; })) return;
      data.notifs.push({ id: now + Math.random(), to: u.id, loai: 'cuoc_thi', noiDung: text, lienKet: link, daDoc: false, at: now });
    });
  }
  function notifFor(n, u) { return n.to ? n.to === u.id : isGV(u); }
  function checkTimes(bd, kt) {
    bd = bd ? +bd : null; kt = kt ? +kt : null;
    if ((bd !== null && isNaN(bd)) || (kt !== null && isNaN(kt))) throw new Error('Giờ bắt đầu / kết thúc không hợp lệ.');
    if (bd && kt && kt <= bd) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    return { batDau: bd, ketThuc: kt };
  }
  // opts.xoaRieng: xoá luôn các câu "chỉ dùng trong đề" của mình mà không cuộc thi nào khác dùng. Trả số câu đã xoá.
  api.deleteContest = async function (cid, opts) {
    load(); needGV();
    var c = findC(cid);
    needOwner(c);
    data.contests = data.contests.filter(function (x) { return x.id !== cid; });
    data.attempts = data.attempts.filter(function (a) { return a.cid !== cid; });
    var gone = [], xoa = !!(opts && opts.xoaRieng);
    if (c) {
      // Câu thuộc cuộc thi luôn xoá theo; câu "riêng đề thi" của ngân hàng chỉ xoá khi được chọn
      gone = c.pids.filter(function (id) {
        var p = findP(id);
        return p && (p.thuoc_thi || (xoa && p.rieng)) && editable(p) && unused(id);
      });
      data.problems = data.problems.filter(function (p) { return gone.indexOf(p.id) < 0; });
      data.subs = data.subs.filter(function (x) { return gone.indexOf(x.pid) < 0; });
    }
    save();
    return gone.length;
  };
  // Câu "riêng đề thi" (trong ngân hàng) chỉ dùng ở cuộc thi này – để hỏi trước khi xoá. Không tính câu thuộc cuộc thi.
  api.privateOnlyIn = async function (cid) {
    load();
    var c = findC(cid);
    if (!c) return [];
    return c.pids.filter(function (id) {
      var p = findP(id);
      return p && p.rieng && !p.thuoc_thi && editable(p) && !data.contests.some(function (x) { return x.id !== cid && x.pids.indexOf(id) >= 0; });
    });
  };
  function ownedProblems(ids) {
    return (ids || []).map(findP).filter(Boolean).filter(function (p) { needOwner(p); return true; });
  }
  api.setPrivate = async function (ids, rieng) {
    load(); needGV();
    var ps = ownedProblems(ids);
    ps.forEach(function (p) { p.rieng = !!rieng; });
    save(); return ps.length;
  };
  api.renameSet = async function (ids, ten) {
    load(); needGV();
    var ps = ownedProblems(ids), name = String(ten || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    ps.forEach(function (p) { p.bo_de = name; });
    save(); return ps.length;
  };
  // Bắt đầu hoặc làm tiếp (tải lại trang không mất bài). Trả đề KHÔNG kèm đáp án.
  api.startAttempt = async function (cid) {
    load(); sweep();
    var u = meUser();
    if (!u) throw new Error('Cần đăng nhập để thi.');
    var c = findC(cid);
    if (!c) throw new Error('Không tìm thấy cuộc thi.');
    if (!canSee(c, u)) throw new Error('Cuộc thi này không giao cho lớp của bạn.');
    var a = activeAttempt(cid, u.id);
    if (a && Date.now() > a.endsAt) { finalize(a, true); a = null; save(); }
    if (!a) {
      var now = Date.now(), hs = !isGV(u), st = contestState(c, now);
      // Giáo viên làm thử lúc nào cũng được; học sinh chỉ trong khung giờ
      if (hs && st === 'sap') throw new Error('Cuộc thi chưa bắt đầu – mở lúc ' + fmtGio(c.batDau) + '.');
      if (hs && st === 'xong') throw new Error('Cuộc thi đã kết thúc.');
      var end = now + c.phut * 60000;
      if (hs && c.ketThuc) end = Math.min(end, c.ketThuc);
      a = { id: uid(), cid: cid, userId: u.id, startedAt: now, endsAt: end, pids: c.pids.filter(function (id) { return findP(id); }), answers: {}, submittedAt: null };
      a.snapshot = a.pids.map(findP).filter(Boolean).map(clone);
      data.attempts.push(a);
    }
    save();
    return {
      id: a.id, cid: cid, ten: c.ten, endsAt: a.endsAt, answers: clone(a.answers),
      problems: (a.snapshot || a.pids.map(findP).filter(Boolean)).map(function (p) {
        return { id: p.id, tieu_de: p.tieu_de, de: p.de, loai: p.loai, lua_chon: (p.loai === 'trac_nghiem' || p.loai === 'dung_sai') && p.lua_chon ? p.lua_chon.slice() : null };
      })
    };
  };
  api.saveAnswer = async function (aid, pid, ans) {
    load();
    var a = findA(aid);
    if (!a || a.userId !== meId()) throw new Error('Không tìm thấy bài làm.');
    if (a.submittedAt) throw new Error('Bài đã nộp.');
    if (Date.now() > a.endsAt + 30000) throw new Error('Đã hết giờ.');
    var q = (a.snapshot || []).find(function (x) { return x.id === pid; }) || findP(pid);
    if (q && q.loai === 'dung_sai' && !isBlank(ans) && !/^[DS?]{4}$/.test(ans)) throw new Error('Câu trả lời Đúng/Sai không hợp lệ.');
    if (isBlank(ans)) delete a.answers[pid]; else a.answers[pid] = ans;
    save();
  };
  api.finishAttempt = async function (aid, auto) {
    load();
    var a = findA(aid);
    if (!a || a.userId !== meId()) throw new Error('Không tìm thấy bài làm.');
    if (!a.submittedAt) { finalize(a, auto || Date.now() > a.endsAt); save(); }
    return a.id;
  };
  api.getResult = async function (aid) {
    load();
    var a = findA(aid);
    if (!a || !a.submittedAt) return null;
    if (a.userId !== meId() && !isGV(meUser())) return null;   // chỉ chủ bài và giáo viên xem
    var c = findC(a.cid), rk = contestRows(a.cid);
    var k = rk.findIndex(function (r) { return r.userId === a.userId; });
    var owner = data.users.find(function (u) { return u.id === a.userId; });
    // Học sinh chỉ xem đáp án, lời giải khi cuộc thi đã kết thúc
    var an = !isGV(meUser()) && (!!(c && c.ketThuc && Date.now() < c.ketThuc) || a.pids.some(protectedProblem));
    return {
      id: a.id, cid: a.cid, ten: c ? c.ten : '(cuộc thi đã xoá)', name: owner ? owner.name : '?', isMe: a.userId === meId(),
      anDapAn: an, ketThuc: c ? c.ketThuc || null : null,
      score: a.score, total: a.total, secs: a.secs, auto: a.auto, at: a.submittedAt,
      rank: k + 1, of: rk.length, best: k >= 0 && rk[k].attemptId !== a.id ? rk[k] : null,
      details: a.details.map(function (d) {
        var p = (a.snapshot || []).find(function (q) { return q.id === d.pid; }) || findP(d.pid);
        return {
          pid: d.pid, verdict: d.verdict, tieu_de: p ? p.tieu_de : '(bài đã xoá)', de: p ? p.de + (p.loai === 'dung_sai' ? '\n' + p.lua_chon.map(function (s,i) { return 'abcd'[i] + ') ' + s; }).join('\n') : '') : '',
          answer: answerText(p, d.answer), key: an ? '' : keyText(p), loi_giai: p && !an ? p.loi_giai : ''
        };
      })
    };
  };
  api.myAttempts = async function (cid) {
    load();
    var me = meId();
    return data.attempts.filter(function (a) { return a.cid === cid && a.userId === me && a.submittedAt; })
      .sort(function (x, y) { return y.submittedAt - x.submittedAt; })
      .map(function (a) { return { id: a.id, score: a.score, total: a.total, secs: a.secs, at: a.submittedAt, auto: a.auto }; });
  };
  api.contestRanking = async function (cid, lopId) {
    load(); sweep();
    return contestRows(cid, lopId).map(function (r) { r.decor = decorId(r.userId); return r; });
  };

  // ======================================================================
  // Trang chủ – phân tích của người đang đăng nhập
  // ======================================================================
  // dashboard đếm riêng số bài đã giải và số lượt nộp. Một bài có thể được nộp nhiều lần.
  api.dashboard = async function () {
    load(); sweep();
    var me = meId(), st = myStatus(me), dangs = {};
    data.problems.forEach(function (p) {
      var d = dangs[p.dang] || (dangs[p.dang] = { dang: p.dang, total: 0, solved: 0, tried: 0, nop: 0, ac: 0 });
      d.total++;
      if (st[p.id] === 'ac') d.solved++; else if (st[p.id] === 'tried') d.tried++;
    });
    var mine = data.subs.filter(function (s) { return s.userId === me; });
    mine.forEach(function (s) {
      var p = findP(s.pid);
      if (!p) return;
      dangs[p.dang].nop++;
      if (s.verdict === 'AC') dangs[p.dang].ac++;
    });
    // Hai chỉ số tách bạch:
    //  - pct (độ phủ): đã giải bao nhiêu % số bài của dạng → thanh tiến độ
    //  - thanhThao (độ thành thạo): làm tốt đến đâu trên các bài ĐÃ làm → nhãn Vững/Khá/Yếu
    //    = tỉ lệ đúng ở lần trả lời đầu của từng bài chưa xem lời giải trước đó.
    var list = Object.keys(dangs).map(function (k) {
      var d = dangs[k];
      d.pct = Math.round(d.solved / d.total * 100);
      d.lamRoi = d.solved + d.tried;
      d.started = d.lamRoi > 0;
      var first = {};
      mine.slice().sort(function (a,b) { return a.at-b.at; }).forEach(function (x) {
        var p = findP(x.pid); if (!p || p.dang !== d.dang || first[x.pid]) return;
        first[x.pid] = x;
      });
      var independent = Object.keys(first).map(function (id) { return first[id]; }).filter(function (x) {
        var viewed = data.viewed[me + '|' + x.pid]; return !viewed || viewed > x.at;
      });
      d.evidence = independent.length;
      d.thanhThao = independent.length ? Math.round(independent.filter(function (x) { return x.verdict === 'AC'; }).length / independent.length * 100) : null;
      d.duDuLieu = d.evidence >= 3;   // làm ít quá thì chưa kết luận
      d.level = !d.started ? 'none' : !d.duDuLieu ? 'new' : d.thanhThao >= 75 ? 'good' : d.thanhThao >= 50 ? 'mid' : 'weak';
      return d;
    }).sort(function (a, b) { return a.dang.localeCompare(b.dang, 'vi'); });

    // Dạng cần luyện: chỉ dạng YẾU thật sự (độ thành thạo dưới 50%), còn bài chưa giải – thấp nhất trước
    var cand = list.filter(function (d) { return d.level === 'weak' && d.solved < d.total; })
      .sort(function (a, b) { return a.thanhThao - b.thanhThao || b.tried - a.tried; });
    var weakest = cand[0] || null;
    var pool = data.problems.filter(function (p) { return !protectedProblem(p.id) && st[p.id] !== 'ac' && (!weakest || p.dang === weakest.dang); });
    if (!pool.length) pool = data.problems.filter(function (p) { return !protectedProblem(p.id) && st[p.id] !== 'ac'; });
    var goiY = pool.slice().sort(function (a, b) {
      return (st[b.id] === 'tried') - (st[a.id] === 'tried') || a.do_kho - b.do_kho;
    }).slice(0, 4).map(function (p) { return { id: p.id, tieu_de: p.tieu_de, dang: p.dang, do_kho: p.do_kho, status: st[p.id] || null, reason: weakest ? 'Ưu tiên dạng cần luyện dựa trên lần trả lời đầu tiên ở ít nhất 3 bài.' : st[p.id] === 'tried' ? 'Bài em chưa giải đúng; thử lại trước khi mở lời giải.' : 'Bài mới để bổ sung bằng chứng về dạng này; ưu tiên mức dễ trước.' }; });

    var meU = meUser();
    var rk = rankRows(meU && meU.lopId ? meU.lopId : undefined), k = rk.findIndex(function (r) { return r.isMe; });
    var ac = mine.filter(function (s) { return s.verdict === 'AC'; }).length;
    var titles = {};
    data.problems.forEach(function (p) { titles[p.id] = p.tieu_de; });
    return {
      total: data.problems.length,
      solved: Object.keys(st).filter(function (id) { return st[id] === 'ac'; }).length,
      nop: mine.length, ac: ac, rate: mine.length ? Math.round(ac / mine.length * 100) : null,
      hang: k >= 0 ? k + 1 : null, soNguoi: rk.length,
      dangs: list, weakest: weakest, goiY: goiY,
      recent: mine.slice(-6).reverse().map(function (s) { return { pid: s.pid, title: titles[s.pid] || '(bài đã xoá)', verdict: s.verdict, at: s.at }; }),
      contests: visibleContests().slice().reverse().slice(0, 4).map(contestSummary)
    };
  };

  // ======================================================================
  // Thống kê lớp (trang Giáo viên)
  // ======================================================================
  // Ngưỡng "làm kém" dùng chung cho thống kê: chỉ những gì có tỉ lệ đúng DƯỚI 50% mới bị coi là kém
  var KEM = 50;
  function kemRate(ac, nop) { return nop > 0 && ac / nop * 100 < KEM; }
  // classStats tổng hợp kết quả theo lớp cho viewStats và trang chủ giáo viên.
  api.classStats = async function (lopId) {
    load(); sweep(); needGV();
    var pd = {}, byUser = {}, byProb = {};
    var hs = data.users.filter(function (u) { return inLop(u, lopId) && manages(meUser(),u.lopId); });
    var hsSet = {};
    hs.forEach(function (u) { hsSet[u.id] = 1; });
    var subs = data.subs.filter(function (s) { return hsSet[s.userId]; });
    data.problems.forEach(function (p) {
      pd[p.id] = p;
      byProb[p.id] = { nop: 0, ac: 0 };
    });
    var dangs = {};
    data.problems.forEach(function (p) {
      dangs[p.dang] = dangs[p.dang] || { dang: p.dang, soBai: 0, nop: 0, ac: 0, users: {} };
      dangs[p.dang].soBai++;
    });
    subs.forEach(function (s) {
      var p = pd[s.pid];
      if (!p) return;
      var ok = s.verdict === 'AC';
      var d = dangs[p.dang];
      d.nop++; if (ok) d.ac++; d.users[s.userId] = 1;
      byProb[s.pid].nop++; if (ok) byProb[s.pid].ac++;
      var u = byUser[s.userId] || (byUser[s.userId] = { nop: 0, ac: 0, solved: {}, dang: {}, last: 0 });
      u.nop++; if (ok) { u.ac++; u.solved[s.pid] = 1; }
      u.last = Math.max(u.last, s.at);
      var ud = u.dang[p.dang] || (u.dang[p.dang] = { nop: 0, ac: 0 });
      ud.nop++; if (ok) ud.ac++;
    });
    var students = hs.map(function (usr) {
      var u = byUser[usr.id] || { nop: 0, ac: 0, solved: {}, dang: {}, last: 0 };
      // Chỉ gọi là "yếu" khi thật sự dưới ngưỡng, không phải cứ thấp nhất là yếu
      var weak = Object.keys(u.dang)
        .filter(function (k) { return kemRate(u.dang[k].ac, u.dang[k].nop); })
        .map(function (k) { return { dang: k, rate: Math.round(u.dang[k].ac / u.dang[k].nop * 100) }; })
        .sort(function (a, b) { return a.rate - b.rate; });
      return {
        name: usr.name, lopTen: lopTen(usr.lopId), solved: Object.keys(u.solved).length, nop: u.nop,
        rate: u.nop ? Math.round(u.ac / u.nop * 100) : null,
        weak: weak.length ? weak[0].dang : null, weakRate: weak.length ? weak[0].rate : null, weakMore: Math.max(0, weak.length - 1), last: u.last
      };
    }).sort(function (a, b) { return b.solved - a.solved || a.name.localeCompare(b.name, 'vi'); });
    return {
      soHs: hs.length, soBai: data.problems.length, nop: subs.length,
      rate: subs.length ? Math.round(subs.filter(function (s) { return s.verdict === 'AC'; }).length / subs.length * 100) : null,
      dangs: Object.keys(dangs).map(function (k) {
        var d = dangs[k];
        var rate = d.nop ? Math.round(d.ac / d.nop * 100) : null;
        return { dang: k, soBai: d.soBai, nop: d.nop, soHs: Object.keys(d.users).length, rate: rate,
                 kem: kemRate(d.ac, d.nop) };
      }).sort(function (a, b) { return (a.rate === null) - (b.rate === null) || a.rate - b.rate; }),
      nguong: { kem: KEM },
      students: students,
      hardest: Object.keys(byProb).filter(function (id) { return kemRate(byProb[id].ac, byProb[id].nop); }).map(function (id) {
        return { id: id, tieu_de: pd[id].tieu_de, nop: byProb[id].nop, rate: Math.round(byProb[id].ac / byProb[id].nop * 100) };
      }).sort(function (a, b) { return a.rate - b.rate || b.nop - a.nop; }),
      contests: data.contests.map(function (c) {
        var rk = contestRows(c.id, lopId);
        var avg = rk.length ? rk.reduce(function (s, r) { return s + r.score / r.total * 10; }, 0) / rk.length : null;
        return { id: c.id, ten: c.ten, soNguoi: rk.length, tb: avg === null ? null : Math.round(avg * 10) / 10 };
      })
    };
  };

  // ======================================================================
  // Phân tích một cuộc thi (trang Giáo viên): phổ điểm, độ khó – độ phân biệt từng câu,
  // độ tin cậy của đề (KR-20), mức nắm vững theo dạng bài, nhóm học sinh cần hỗ trợ.
  // opts.lop: lọc theo lớp; opts.lan: 'dau' (lần thi đầu – mặc định) | 'tot' (lần tốt nhất)
  // ======================================================================
  function normAns(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' ').replace(/,/g, '.'); }
  function xepLoai(d) { return d >= 8 ? 'gioi' : d >= 6.5 ? 'kha' : d >= 5 ? 'tb' : d >= 3.5 ? 'yeu' : 'kem'; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  // analyzeContest xử lý dữ liệu từng lượt thi. Xem viewAnalysis để biết cách hiển thị chỉ số và xuất CSV.
  function analyzeContest(cid, opts) {
    opts = opts || {};
    var c = findC(cid);
    if (!c) return null;
    var lop = opts.lop || undefined, lan = opts.lan === 'tot' ? 'tot' : 'dau';
    var users = {};
    data.users.forEach(function (u) { users[u.id] = u; });
    // Học sinh được giao: thuộc các lớp của cuộc thi (hoặc mọi lớp), đang hoạt động, đúng bộ lọc lớp
    var giao = data.users.filter(function (u) { return inLop(u, lop) && (!c.lopIds || c.lopIds.indexOf(u.lopId) >= 0); });
    // Gom các lần thi đã nộp theo học sinh
    var by = {};
    data.attempts.forEach(function (a) {
      if (a.cid !== cid || !a.submittedAt || !a.details || !inLop(users[a.userId], lop)) return;
      (by[a.userId] = by[a.userId] || []).push(a);
    });
    var pids = c.pids.slice();
    Object.keys(by).forEach(function (u) { by[u].forEach(function (a) { a.details.forEach(function (d) { if (pids.indexOf(d.pid) < 0) pids.push(d.pid); }); }); });
    var rows = Object.keys(by).map(function (uid2) {
      var list = by[uid2].sort(function (x, y) { return x.submittedAt - y.submittedAt; });
      var first = list[0], best = list[0];
      list.forEach(function (a) { if (a.score > best.score || (a.score === best.score && a.secs < best.secs)) best = a; });
      var a = lan === 'tot' ? best : first, u = users[uid2], v = {};
      a.details.forEach(function (d) { v[d.pid] = d; });
      var diem = a.total ? a.score / a.total * 10 : 0;
      return {
        userId: uid2, name: u.name, lopId: u.lopId, lopTen: lopTen(u.lopId), score: a.score, total: a.total, diem: r2(diem),
        loai: xepLoai(diem), secs: a.secs, tries: list.length, attemptId: a.id, auto: !!a.auto,
        diemDau: first.total ? r2(first.score / first.total * 10) : 0, diemTot: best.total ? r2(best.score / best.total * 10) : 0,
        v: pids.map(function (pid) { return v[pid] ? v[pid].verdict : null; }),
        ans: pids.map(function (pid) { return v[pid] ? v[pid].answer : null; })
      };
    }).sort(function (x, y) { return y.diem - x.diem || x.secs - y.secs || x.name.localeCompare(y.name, 'vi'); });
    var n = rows.length, k = pids.length;
    var diems = rows.map(function (r) { return r.diem; });
    var mean = n ? diems.reduce(function (s, x) { return s + x; }, 0) / n : null;
    var sorted = diems.slice().sort(function (a, b) { return a - b; });
    var median = n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : null;
    var sd = n ? Math.sqrt(diems.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / n) : null;
    // Nhóm cao / nhóm thấp: 27% số bài theo tổng điểm (tối thiểu 1 người), chỉ tính khi có ≥ 5 bài
    var g = n >= 5 ? Math.max(1, Math.round(n * 0.27)) : 0;
    var hi = rows.slice(0, g), lo = g ? rows.slice(n - g) : [];
    var sumPQ = 0;
    var cau = pids.map(function (pid, i) {
      var p = findP(pid), tn = p && p.loai === 'trac_nghiem';
      var lam = rows.filter(function (r) { return r.v[i] !== null; });
      var ac = lam.filter(function (r) { return r.v[i] === 'AC'; }).length;
      var bl = lam.filter(function (r) { return r.v[i] === 'BL'; }).length;
      var m = lam.length, pr = m ? ac / m : null;
      if (m) sumPQ += pr * (1 - pr);
      var D = null;
      if (g && m === n) {
        var acHi = hi.filter(function (r) { return r.v[i] === 'AC'; }).length, acLo = lo.filter(function (r) { return r.v[i] === 'AC'; }).length;
        D = r2((acHi - acLo) / g);
      }
      // Phương án / đáp số sai hay gặp
      var dem = {}, mau = {};
      lam.forEach(function (r) {
        if (r.v[i] !== 'WA') return;
        var key = tn ? String(+r.ans[i]) : normAns(r.ans[i]);
        dem[key] = (dem[key] || 0) + 1;
        if (!mau[key]) mau[key] = tn ? 'ABCD'[+r.ans[i]] + '. ' + (p.lua_chon[+r.ans[i]] || '') : String(r.ans[i]).trim();
      });
      var sai = Object.keys(dem).map(function (x) { return { text: mau[x], so: dem[x], tile: Math.round(dem[x] / m * 100) }; })
        .sort(function (a, b) { return b.so - a.so; });
      var phuongAn = null;
      if (tn) {
        phuongAn = [0, 1, 2, 3].map(function (o) {
          var so = lam.filter(function (r) { return r.v[i] !== 'BL' && +r.ans[i] === o; }).length;
          return { nhan: 'ABCD'[o], text: p.lua_chon[o], so: so, tile: m ? Math.round(so / m * 100) : 0, dung: o === p.dap_an };
        });
      }
      var rate = pr === null ? null : Math.round(pr * 100);
      var notes = [];
      if (D !== null && D < 0) notes.push({ muc: 'bad', text: 'Nhóm giỏi làm sai nhiều hơn nhóm yếu – nên xem lại đề hoặc đáp án.' });
      else if (D !== null && D < 0.2 && rate > 10 && rate < 90) notes.push({ muc: 'mid', text: 'Phân biệt kém: học sinh giỏi và yếu làm đúng gần như nhau.' });
      if (sai.length && sai[0].tile >= 30) notes.push({ muc: 'bad', text: sai[0].tile + '% học sinh cùng trả lời "' + sai[0].text + '" – có thể cùng một chỗ hiểu nhầm.' });
      if (m && bl / m >= 0.3) notes.push({ muc: 'mid', text: Math.round(bl / m * 100) + '% bỏ trống – học sinh chưa biết cách bắt đầu.' });
      return {
        stt: i + 1, pid: pid, tieu_de: p ? p.tieu_de : '(bài đã xoá)', de: p ? p.de : '', dang: p ? p.dang || 'Chưa phân loại' : 'Chưa phân loại',
        do_kho: p ? p.do_kho : null, loai: p ? p.loai : null, key: keyText(p),
        lam: m, ac: ac, wa: m - ac - bl, bl: bl, rate: rate,
        mucKho: rate === null ? null : rate >= 70 ? 'de' : rate >= 30 ? 'vua' : 'kho',
        D: D, mucD: D === null ? null : (rate >= 90 || rate <= 10) ? 'cuc' : D >= 0.4 ? 'tot' : D >= 0.3 ? 'kha' : D >= 0.2 ? 'tam' : 'kem',
        sai: sai.slice(0, 3), phuongAn: phuongAn, notes: notes
      };
    });
    // Độ tin cậy KR-20 (dùng số câu đúng làm tổng điểm)
    var kr20 = null;
    if (n >= 5 && k >= 2 && rows.every(function (r) { return r.v.every(function (x) { return x !== null; }); })) {
      var sc = rows.map(function (r) { return r.score; }), ms2 = sc.reduce(function (s, x) { return s + x; }, 0) / n;
      var vr = sc.reduce(function (s, x) { return s + (x - ms2) * (x - ms2); }, 0) / n;
      if (vr > 0) kr20 = r2(k / (k - 1) * (1 - sumPQ / vr));
    }
    // Theo dạng bài
    var dg = {};
    cau.forEach(function (q, i) {
      var d = dg[q.dang] || (dg[q.dang] = { dang: q.dang, cau: [], idx: [] });
      d.cau.push(q.stt); d.idx.push(i);
    });
    var dangs = Object.keys(dg).map(function (key) {
      var d = dg[key], lamTong = 0, acTong = 0, chuaNam = [];
      rows.forEach(function (r) {
        var l = 0, a = 0;
        d.idx.forEach(function (i) { if (r.v[i] !== null) { l++; if (r.v[i] === 'AC') a++; } });
        lamTong += l; acTong += a;
        if (l && a / l < 0.5) chuaNam.push(r.name);
      });
      var rate = lamTong ? Math.round(acTong / lamTong * 100) : null;
      return { dang: key, cau: d.cau, rate: rate, muc: rate === null ? null : rate < 50 ? 'day_lai' : rate < 75 ? 'on_them' : 'vung',
               soChuaNam: chuaNam.length, chuaNam: chuaNam };
    }).sort(function (a, b) { return (a.rate === null) - (b.rate === null) || a.rate - b.rate; });
    // Dạng yếu của từng học sinh (đúng < 50% số câu thuộc dạng đó)
    rows.forEach(function (r) {
      r.yeu = dangs.filter(function (d) { return d.chuaNam.indexOf(r.name) >= 0; }).map(function (d) { return d.dang; });
    });
    var dem = { gioi: 0, kha: 0, tb: 0, yeu: 0, kem: 0 };
    rows.forEach(function (r) { dem[r.loai]++; });
    // Phổ điểm theo số câu đúng
    var maxTotal = rows.reduce(function (m2, r) { return Math.max(m2, r.total); }, k);
    var pho = [];
    for (var s = 0; s <= maxTotal; s++) pho.push({ score: s, total: maxTotal, so: 0 });
    rows.forEach(function (r) { var j = r.total === maxTotal ? r.score : Math.round(r.score / (r.total || 1) * maxTotal); pho[j].so++; });
    var thi = {};
    rows.forEach(function (r) { thi[r.userId] = 1; });
    var chuaThi = giao.filter(function (u) { return !thi[u.id]; }).map(function (u) { return { name: u.name, lopTen: lopTen(u.lopId) }; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); });
    // So sánh các lớp (khi xem toàn bộ)
    var lopMap = {};
    giao.forEach(function (u) { (lopMap[u.lopId || ''] = lopMap[u.lopId || ''] || { giao: 0, ds: [] }).giao++; });
    rows.forEach(function (r) { (lopMap[r.lopId || ''] = lopMap[r.lopId || ''] || { giao: 0, ds: [] }).ds.push(r.diem); });
    var cacLop = Object.keys(lopMap).map(function (id) {
      var L = lopMap[id], m3 = L.ds.length;
      return { lopId: id || null, ten: id ? lopTen(id) || '?' : 'Chưa xếp lớp', giao: Math.max(L.giao, m3), thi: m3,
               tb: m3 ? r1(L.ds.reduce(function (s, x) { return s + x; }, 0) / m3) : null,
               dat: m3 ? Math.round(L.ds.filter(function (x) { return x >= 5; }).length / m3 * 100) : null };
    }).sort(function (a, b) { return a.ten.localeCompare(b.ten, 'vi', { numeric: true }); });
    var soDauTot = rows.filter(function (r) { return r.tries > 1; });
    return {
      id: c.id, ten: c.ten, phut: c.phut, lopIds: c.lopIds || null, lan: lan, lop: lop || '',
      batDau: c.batDau || null, ketThuc: c.ketThuc || null,
      soGiao: Math.max(giao.length, n), soThi: n, soCau: k,
      tb: mean === null ? null : r2(mean), trungVi: median === null ? null : r2(median), doLech: sd === null ? null : r2(sd),
      cao: n ? sorted[n - 1] : null, thap: n ? sorted[0] : null,
      dat: n ? Math.round(rows.filter(function (r) { return r.diem >= 5; }).length / n * 100) : null,
      tgTb: n ? Math.round(rows.reduce(function (s2, r) { return s2 + r.secs; }, 0) / n) : null,
      kr20: kr20, nhom: g, xepLoai: dem, pho: pho,
      thiLai: soDauTot.length ? { so: soDauTot.length,
        dau: r2(soDauTot.reduce(function (s2, r) { return s2 + r.diemDau; }, 0) / soDauTot.length),
        tot: r2(soDauTot.reduce(function (s2, r) { return s2 + r.diemTot; }, 0) / soDauTot.length) } : null,
      cau: cau, dangs: dangs, hocSinh: rows, chuaThi: chuaThi, cacLop: cacLop
    };
  }
  api.contestAnalysis = async function (cid, opts) { load(); sweep(); needGV(); return analyzeContest(cid, opts); };

  // ======================================================================
  // Tổ chức – lớp – học sinh (trang Giáo viên)
  // ======================================================================
  function nextLid() {
    var max = 0;
    data.classes.forEach(function (l) { var n = parseInt(String(l.id).replace(/\D/g, ''), 10); if (n > max) max = n; });
    return 'L' + String(max + 1).padStart(2, '0');
  }
  function solvedCount(userId) {
    var s = {};
    data.subs.forEach(function (x) { if (x.userId === userId && x.verdict === 'AC') s[x.pid] = 1; });
    return Object.keys(s).length;
  }

  // ---------- tổ chức (tên, khẩu hiệu, logo, màu) và các cơ sở ----------
  var ORG_MAU = ['', 'xanh', 'do', 'luc', 'tim', 'cam', 'ngoc', 'hong'];
  function coSoList() { return data.coSo || (data.coSo = []); }
  function checkOrg(o) {
    var ten = cleanName(o.ten), kh = cleanName(o.khauHieu);
    if (ten.length < 2) throw new Error('Tên tổ chức cần ít nhất 2 ký tự.');
    if (ten.length > 80) throw new Error('Tên tổ chức tối đa 80 ký tự.');
    if (kh.length > 140) throw new Error('Khẩu hiệu tối đa 140 ký tự.');
    if (ORG_MAU.indexOf(o.mau || '') < 0) throw new Error('Màu chủ đạo không hợp lệ.');
    var logo = String(o.logo || '');
    if (logo.length > 300) throw new Error('Logo không hợp lệ.');
    return { ten: ten, khauHieu: kh, logo: logo, mau: o.mau || '' };
  }
  function checkCoSo(ten, id) {
    ten = cleanName(ten);
    if (!ten) throw new Error('Nhập tên cơ sở.');
    if (ten.length > 60) throw new Error('Tên cơ sở tối đa 60 ký tự.');
    if (coSoList().some(function (x) { return x.id !== id && R.plain(x.ten) === R.plain(ten); })) throw new Error('Đã có cơ sở tên "' + ten + '".');
    return ten;
  }
  // Tổ chức chứa các cơ sở. setClassCoSo gắn lớp với cơ sở, listClasses cấp danh sách cho viewClasses.
  api.orgInfo = async function () {
    load();
    var o = data.org || {};
    var cs = coSoList().map(function (c) {
      var ids = data.classes.filter(function (l) { return l.coSoId === c.id; }).map(function (l) { return l.id; });
      return { id: c.id, ten: c.ten, soLop: ids.length, soHs: data.users.filter(function (u) { return u.role === 'hs' && ids.indexOf(u.lopId) >= 0 && active(u); }).length };
    }).sort(function (a, b) { return a.ten.localeCompare(b.ten, 'vi', { numeric: true }); });
    return { id: o.id || null, ten: o.ten || '', khauHieu: o.khauHieu || '', logo: o.logo || '', mau: o.mau || '', coSo: cs, ready: data.coSoReady !== false };
  };
  api.saveOrg = async function (o) {
    load(); needGV();
    var q = checkOrg(o);
    data.org = Object.assign(data.org || { id: 'ORG1', createdAt: Date.now() }, q);
    save();
  };
  api.saveCoSo = async function (c) {
    load(); needGV();
    var ten = checkCoSo(c.ten, c.id), old = c.id ? coSoList().find(function (x) { return x.id === c.id; }) : null;
    if (c.id && !old) throw new Error('Không tìm thấy cơ sở.');
    if (old) { old.ten = ten; save(); return old.id; }
    var n = { id: 'CS' + uid(), ten: ten, createdAt: Date.now() };
    coSoList().push(n); save();
    return n.id;
  };
  // Xoá cơ sở: các lớp của cơ sở đó chuyển về "chưa thuộc cơ sở", không mất dữ liệu
  api.deleteCoSo = async function (id) {
    load(); needGV();
    data.coSo = coSoList().filter(function (x) { return x.id !== id; });
    data.classes.forEach(function (l) { if (l.coSoId === id) l.coSoId = null; });
    save();
  };
  api.setClassCoSo = async function (lopId, coSoId) {
    load(); needGV();
    if (!manages(meUser(), lopId)) throw new Error('Bạn không quản lý lớp này.');
    var l = findL(lopId);
    if (!l) throw new Error('Không tìm thấy lớp.');
    if (coSoId && !coSoList().some(function (x) { return x.id === coSoId; })) throw new Error('Cơ sở không còn.');
    l.coSoId = coSoId || null;
    save();
  };

  // Ai cũng xem được tên lớp (để lọc bảng xếp hạng); số liệu chi tiết chỉ giáo viên
  api.listClasses = async function () {
    load();
    var me = meUser(), gv = isGV(me);
    var list = data.classes.map(function (l) {
      var cs = l.coSoId ? (data.coSo || []).find(function (c) { return c.id === l.coSoId; }) : null;
      var o = { id: l.id, ten: l.ten, nienKhoa: l.nienKhoa || '', coSoId: cs ? cs.id : null, coSoTen: cs ? cs.ten : null };
      if (gv) {
        var hs = data.users.filter(function (u) { return u.role === 'hs' && u.lopId === l.id; });
        o.soHs = hs.filter(active).length;
        o.soCho = hs.filter(function (u) { return u.status === 'cho_duyet'; }).length;
        o.quanLy = manages(me, l.id);
        o.gv = data.gvLop.filter(function (g) { return g.lopId === l.id; }).map(function (g) {
          var t = data.users.find(function (u) { return u.id === g.gvId; });
          return t ? t.name : null;
        }).filter(Boolean);
      }
      return o;
    }).sort(function (a, b) { return a.ten.localeCompare(b.ten, 'vi', { numeric: true }); });
    return list;
  };
  api.unassignedCount = async function () {
    load(); needGV();
    if (!isAdmin(meUser())) return 0;
    return data.users.filter(function (u) { return u.role === 'hs' && !u.lopId; }).length;
  };
  api.getClass = async function (id) {
    load(); needGV();
    var l = findL(id);
    return l ? clone(l) : null;
  };
  api.saveClass = async function (l) {
    load(); needAdmin();
    var ten = cleanName(l.ten), nk = cleanName(l.nienKhoa);
    if (!ten) throw new Error('Nhập tên lớp.');
    if (ten.length > 40) throw new Error('Tên lớp tối đa 40 ký tự.');
    if (data.classes.some(function (x) { return x.id !== l.id && R.plain(x.ten) === R.plain(ten); })) throw new Error('Đã có lớp tên "' + ten + '".');
    var old = l.id ? findL(l.id) : null;
    if (old) { old.ten = ten; old.nienKhoa = nk.slice(0, 20); save(); return old.id; }
    var nl = { id: nextLid(), ten: ten, nienKhoa: nk.slice(0, 20), createdAt: Date.now() };
    data.classes.push(nl);
    save();
    return nl.id;
  };
  // Xoá lớp: học sinh chuyển về "Chưa xếp lớp", không mất bài làm
  api.deleteClass = async function (id) {
    load(); needAdmin();
    data.classes = data.classes.filter(function (l) { return l.id !== id; });
    data.users.forEach(function (u) { if (u.lopId === id) u.lopId = null; });
    data.contests.forEach(function (c) { if (c.lopIds) c.lopIds = c.lopIds.filter(function (x) { return x !== id; }); });
    save();
  };
  // lopId: id lớp · 'none' = chưa xếp lớp · rỗng = tất cả
  // Nhóm thao tác trên học sinh của lớp, từ tạo tài khoản đến sửa, đặt lại mật khẩu và duyệt.
  api.listStudents = async function (lopId) {
    load(); needGV();
    return data.users.filter(function (u) {
      if (u.role !== 'hs' || !manages(meUser(),u.lopId)) return false;
      return !lopId ? true : lopId === 'none' ? !u.lopId : u.lopId === lopId;
    }).map(function (u) {
      var last = 0;
      data.subs.forEach(function (s) { if (s.userId === u.id && s.at > last) last = s.at; });
      return { id: u.id, name: u.name, username: u.username, pass: u.pass, lopId: u.lopId, lopTen: lopTen(u.lopId), status: u.status || 'hoat_dong',
               solved: solvedCount(u.id), last: last, createdAt: u.createdAt, truongNhap: u.truongNhap || '', lopNhap: u.lopNhap || '' };
    }).sort(function (a, b) {
      var la = a.name.split(' ').pop(), lb = b.name.split(' ').pop();
      return la.localeCompare(lb, 'vi') || a.name.localeCompare(b.name, 'vi');   // xếp theo tên như sổ điểm
    });
  };
  // Thêm nhiều học sinh một lúc (mỗi dòng một tên) – trả về tài khoản đã cấp
  api.addStudents = async function (lopId, names) {
    load(); needGV(); if (!manages(meUser(), lopId || null)) throw new Error("Bạn không quản lý lớp này.");
    if (lopId && !findL(lopId)) throw new Error('Không tìm thấy lớp.');
    var list = names.map(cleanName).filter(Boolean);
    if (!list.length) throw new Error('Nhập ít nhất một tên học sinh.');
    var bad = list.filter(function (n) { return n.length > 40; });
    if (bad.length) throw new Error('Tên quá dài (tối đa 40 ký tự): ' + bad[0]);
    if (list.length > 200) throw new Error('Mỗi lần thêm tối đa 200 học sinh.');
    var out = list.map(function (n) {
      var u = { id: uid(), name: n, username: makeUsername(n), pass: makePass(), role: 'hs', lopId: lopId || null, createdAt: Date.now() };
      data.users.push(u);
      return { name: u.name, username: u.username, pass: u.pass };
    });
    save();
    return out;
  };
  api.updateStudent = async function (id, patch) {
    load(); needManage(id);
    if (patch.lopId !== undefined && !manages(meUser(), patch.lopId)) throw new Error('Không quản lý lớp đích.');
    var u = data.users.find(function (x) { return x.id === id && x.role === 'hs'; });
    if (!u) throw new Error('Không tìm thấy học sinh.');
    if (patch.name !== undefined) {
      var n = cleanName(patch.name);
      if (!n || n.length > 40) throw new Error('Họ tên 1–40 ký tự.');
      u.name = n;
    }
    if (patch.lopId !== undefined) {
      if (patch.lopId && !findL(patch.lopId)) throw new Error('Không tìm thấy lớp.');
      u.lopId = patch.lopId || null;
    }
    save();
  };
  api.resetPassword = async function (id) {
    load(); needManage(id);
    var u = data.users.find(function (x) { return x.id === id && x.role === 'hs'; });
    if (!u) throw new Error('Không tìm thấy học sinh.');
    u.pass = makePass(); save();
    return u.pass;
  };
  api.deleteStudent = async function (id) {
    load(); needManage(id);
    var u = data.users.find(function (x) { return x.id === id && x.role === 'hs'; });
    if (!u) throw new Error('Không tìm thấy học sinh.');
    data.users = data.users.filter(function (x) { return x.id !== id; });
    data.subs = data.subs.filter(function (s) { return s.userId !== id; });
    data.attempts = data.attempts.filter(function (a) { return a.userId !== id; });
    Object.keys(data.viewed).forEach(function (k) { if (k.split('|')[0] === id) delete data.viewed[k]; });
    delete data.profiles[id];
    data.posts = data.posts.filter(function (p) { return p.userId !== id; });
    data.posts.forEach(function (p) { if (p.likes) p.likes = p.likes.filter(function (x) { return x !== id; }); });
    save();
  };

  // ---- Duyệt / khoá tài khoản, giáo viên, thông báo ----
  function needManage(id) {
    needGV();
    var me = meUser(), u = data.users.find(function (x) { return x.id === id; });
    if (!u) throw new Error('Không tìm thấy tài khoản.');
    if (u.id === me.id) throw new Error('Không thao tác trên chính tài khoản của mình.');
    if (u.role === 'hs' && !manages(me, u.lopId)) throw new Error('Bạn không quản lý lớp của học sinh này.');
    if (u.role === 'gv' && !isAdmin(me)) throw new Error('Chỉ admin mới quản lý tài khoản giáo viên.');
    if (u.role === 'admin') throw new Error('Không thể thao tác trên tài khoản admin.');
    return u;
  }
  api.approveStudent = async function (id) { load(); var u = needManage(id); u.status = 'hoat_dong';
    data.notifs.push({ id: Date.now() + Math.random(), to: u.id, loai: 'kich_hoat', noiDung: 'Tài khoản của em đã được kích hoạt. Chúc em luyện tập tốt!', lienKet: '#/', daDoc: false, at: Date.now() });
    save(); };
  api.setLocked = async function (id, locked) { load(); var u = needManage(id); u.status = locked ? 'khoa' : 'hoat_dong'; save(); };
  api.listTeachers = async function () {
    load(); needAdmin();
    return data.users.filter(isStaffRole).map(function (u) {
      return { id: u.id, name: u.name, username: u.username, role: u.role, status: u.status || 'hoat_dong',
               lopIds: data.gvLop.filter(function (g) { return g.gvId === u.id; }).map(function (g) { return g.lopId; }) };
    }).sort(function (a, b) { return (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || a.name.localeCompare(b.name, 'vi'); });
  };
  api.notifications = async function () {
    load();
    var me = meUser(); if (!me) return [];
    return data.notifs.filter(function (n) { return notifFor(n, me); }).sort(function (a, b) { return b.at - a.at; });
  };
  function serverOnly() { return Promise.reject(new Error('Chức năng này cần nối máy chủ (Supabase).')); }
  api.addTeacher = serverOnly;
  api.assignClasses = serverOnly;
  api.register = serverOnly;
  api.signupClasses = async function () { return []; };
  api.markRead = async function (id) {
    load(); var me = meUser(); if (!me) return;
    data.notifs.forEach(function (n) { if (notifFor(n, me) && (id == null || n.id === id)) n.daDoc = true; });
    save();
  };

  // ======================================================================
  // Hồ sơ cá nhân – màu tên, tick, huy hiệu, ảnh và bài đăng
  // ======================================================================
  // Màu tên: 'can' = cần tick nào mới dùng được (giáo viên dùng được hết)
  var MAU_TEN = [
    { id: '', can: null }, { id: 'navy', can: null }, { id: 'ruou', can: null }, { id: 'reu', can: null },
    { id: 'cham', can: null }, { id: 'dong', can: null }, { id: 'man', can: null },
    { id: 'hoang_hon', can: 'xanh' }, { id: 'vang_kim', can: 'vang' }
  ];
  // Tiêu chí tick của học sinh (sửa số ở đây để đổi mức)
  var TICK = {
    xanh: { solved: 10, acc: 50 },
    vang: { solved: 25, acc: 60, diem: 8 }
  };
  var BADGES = [
    { id: 'khoi_dau',   ten: 'Khởi đầu',   moTa: 'Giải đúng bài đầu tiên',                  k: 'solved',   can: 1 },
    { id: 'cham_chi',   ten: 'Chăm chỉ',   moTa: 'Giải đúng 10 bài',                        k: 'solved',   can: 10 },
    { id: 'ben_bi',     ten: 'Bền bỉ',     moTa: 'Luyện tập 7 ngày liên tiếp',              k: 'bestStreak', can: 7 },
    { id: 'chinh_xac',  ten: 'Chính xác',  moTa: 'Đúng ngay lần nộp đầu ở 10 bài',          k: 'firstTry', can: 10 },
    { id: 'chinh_phuc', ten: 'Chinh phục', moTa: 'Giải 5 bài mức Khó',                      k: 'hard',     can: 5 },
    { id: 'da_nang',    ten: 'Đa năng',    moTa: 'Giải bài ở 4 dạng toán khác nhau',        k: 'dangs',    can: 4 },
    { id: 'diem_10',    ten: 'Điểm 10',    moTa: 'Đạt điểm tuyệt đối trong một cuộc thi',   k: 'perfect',  can: 1 },
    { id: 'thu_khoa',   ten: 'Thủ khoa',   moTa: 'Đứng hạng 1 một cuộc thi (từ 3 người thi)', k: 'top1',   can: 1 }
  ];
  var POST_MAX = 2000, MEDIA_MAX = 4, BIO_MAX = 200;

  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayNum(t) { var d = new Date(t); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000); }

  // Thống kê của mọi người, tính một lần mỗi khi dữ liệu đổi
  var SM = { d: null, key: '', all: null };
  // allStats tổng hợp hoạt động để tính thành tích. profileOf ghép thông tin hiển thị trên hồ sơ.
  function allStats() {
    load();
    var key = data.subs.length + '|' + data.attempts.length + '|' + Object.keys(data.viewed).length + '|' + data.contests.length + '|' + data.problems.length + '|' + data.users.length;
    if (SM.d === data && SM.key === key) return SM.all;
    var P = {};
    data.problems.forEach(function (p) { P[p.id] = p; });
    var by = {};
    data.subs.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (s) {
      var u = by[s.userId] || (by[s.userId] = {});
      var pr = u[s.pid] || (u[s.pid] = { n: 0, ac: null, first: null });
      if (pr.first === null) pr.first = s.verdict;
      if (pr.ac) return;
      pr.n++;
      if (s.verdict === 'AC') pr.ac = s.at;
    });
    // Thủ khoa: hạng 1 cuộc thi có từ 3 người thi
    var top1 = {};
    data.contests.forEach(function (c) {
      var rk = contestRows(c.id);
      if (rk.length >= 3) top1[rk[0].userId] = (top1[rk[0].userId] || 0) + 1;
    });
    var ct = {};
    data.attempts.forEach(function (a) {
      if (!a.submittedAt || !a.total) return;
      var m = ct[a.userId] || (ct[a.userId] = {});
      var d = a.score / a.total * 10;
      if (m[a.cid] === undefined || d > m[a.cid]) m[a.cid] = d;
    });
    var out = {};
    data.users.forEach(function (u) {
      var s = { solved: 0, tried: 0, nop: 0, firstTry: 0, hard: 0, dangs: 0, streak: 0, bestStreak: 0,
                contests: 0, bestDiem: null, perfect: 0, top1: top1[u.id] || 0, acc: null, days: 0 };
      var pm = by[u.id] || {}, dset = {}, days = {};
      Object.keys(pm).forEach(function (pid) {
        var pr = pm[pid], v = data.viewed[u.id + '|' + pid], p = P[pid];
        s.tried++; s.nop += pr.n;
        if (pr.ac && (!v || pr.ac < v)) {
          s.solved++;
          if (pr.first === 'AC') s.firstTry++;
          if (p && +p.do_kho === 3) s.hard++;
          if (p && p.dang) dset[p.dang] = 1;
          days[dayNum(pr.ac)] = 1;
        }
      });
      s.dangs = Object.keys(dset).length;
      s.acc = s.nop ? Math.round(s.solved / s.nop * 100) : null;
      var ds = Object.keys(days).map(Number).sort(function (a, b) { return a - b; });
      s.days = ds.length;
      var run = 0;
      ds.forEach(function (d, i) { run = i && d === ds[i - 1] + 1 ? run + 1 : 1; if (run > s.bestStreak) s.bestStreak = run; });
      var today = dayNum(Date.now());
      if (ds.length && ds[ds.length - 1] >= today - 1) s.streak = run;
      var m = ct[u.id] || {};
      Object.keys(m).forEach(function (cid) {
        s.contests++;
        if (s.bestDiem === null || m[cid] > s.bestDiem) s.bestDiem = m[cid];
        if (m[cid] >= 10 - 1e-9) s.perfect++;
      });
      if (s.bestDiem !== null) s.bestDiem = Math.round(s.bestDiem * 100) / 100;
      out[u.id] = s;
    });
    SM = { d: data, key: key, all: out };
    return out;
  }
  function tickOf(u, s) {
    if (!u) return null;
    if (isStaffRole(u)) return 'gv';
    if (!s) return null;
    var V = TICK.vang, X = TICK.xanh;
    if (s.solved >= V.solved && (s.acc || 0) >= V.acc && (s.bestDiem || 0) >= V.diem) return 'vang';
    if (s.solved >= X.solved && (s.acc || 0) >= X.acc) return 'xanh';
    return null;
  }
  function tickRank(t) { return t === 'gv' ? 3 : t === 'vang' ? 2 : t === 'xanh' ? 1 : 0; }
  function mauDung(m, tick) {      // màu được phép dùng với tick hiện có
    var x = MAU_TEN.find(function (c) { return c.id === m; });
    if (!x) return '';
    if (x.can && tickRank(tick) < tickRank(x.can)) return '';
    return x.id;
  }
  function hoSo(id) { return (data.profiles && data.profiles[id]) || {}; }
  // Phần "trang trí" tên ở mọi nơi: màu, tick, ảnh đại diện
  function decor(u) {
    if (!u) return { mau: '', tick: null, avatar: '' };
    var s = allStats()[u.id], t = tickOf(u, s), ho = hoSo(u.id);
    return { mau: mauDung(ho.mau || '', t), tick: t, avatar: ho.avatar || '' };
  }
  function decorId(id) { return decor(data.users.find(function (u) { return u.id === id; })); }

  function canDelPost(me, post) {
    if (!me || !post) return false;
    if (post.userId === me.id) return true;
    if (isAdmin(me)) return true;
    var owner = data.users.find(function (u) { return u.id === post.userId; });
    return !!owner && owner.role === 'hs' && isGV(me) && manages(me, owner.lopId);
  }

  // ---------- Danh hiệu: mở khoá theo thành tích, trưng bày tối đa 3 ở hồ sơ ----------
  var DH_TIER = { dong: 'Thường', bac: 'Hiếm', vang: 'Sử thi', kc: 'Huyền thoại', than: 'Thần thoại' };
  var DH_SHOW = 3;
  // [id, tên, biểu tượng, bậc, cách lấy, số liệu, mốc, điều kiện thêm]
  var DH = [
    ['moi', 'Người mới tập chơi', '🐣', 'dong', 'Giải đúng bài đầu tiên', 'solved', 1],
    ['tap_su', 'Tập sự', '📘', 'dong', 'Giải đúng 10 bài', 'solved', 10],
    ['hoc_tro', 'Học trò chăm chỉ', '✏️', 'dong', 'Giải đúng 25 bài', 'solved', 25],
    ['chien_binh', 'Chiến binh Toán học', '⚔️', 'bac', 'Giải đúng 50 bài', 'solved', 50],
    ['tho_san', 'Thợ săn bài tập', '🏹', 'bac', 'Giải đúng 100 bài', 'solved', 100],
    ['cao_thu', 'Cao thủ', '🥋', 'vang', 'Giải đúng 250 bài', 'solved', 250],
    ['dai_cao_thu', 'Đại cao thủ', '🐉', 'vang', 'Giải đúng 500 bài', 'solved', 500],
    ['bac_thay', 'Bậc thầy', '🎓', 'kc', 'Giải đúng 1.000 bài', 'solved', 1000],
    ['tong_su', 'Tông sư', '🏯', 'kc', 'Giải đúng 2.000 bài', 'solved', 2000],
    ['chuyen_gia', 'Chuyên gia', '🧠', 'than', 'Giải đúng hơn 5.000 bài', 'solved', 5000],
    ['bi_mat', 'Kẻ giải mã bí mật', '🗝️', 'kc', 'Tự mình tìm ra từ khoá bí mật của hệ thống', 'egg', 1],
    ['fexivity', 'Fexivity', '⚡', 'than', 'Danh hiệu riêng của chủ hệ thống – không thể đạt được bằng cách luyện tập', 'owner', 1],
    ['huyen_thoai', 'Huyền thoại Ôn Toán 10', '👑', 'than', 'Giải đúng 10.000 bài', 'solved', 10000],
    ['thu_sai', 'Không ngại thử sai', '🔁', 'dong', 'Nộp bài 50 lần', 'nop', 50],
    ['co_may', 'Cỗ máy nộp bài', '⚙️', 'bac', 'Nộp bài 500 lần', 'nop', 500],
    ['ban_phim', 'Bàn phím bốc khói', '♨️', 'vang', 'Nộp bài 3.000 lần', 'nop', 3000],
    ['vo_tan', 'Năng lượng vô tận', '⚡', 'kc', 'Nộp bài 10.000 lần', 'nop', 10000],
    ['mat_than', 'Mắt thần', '👁️', 'dong', 'Đúng ngay lần nộp đầu ở 10 bài', 'firstTry', 10],
    ['mot_phat', 'Một phát ăn ngay', '🎯', 'bac', 'Đúng ngay lần nộp đầu ở 50 bài', 'firstTry', 50],
    ['bach_phat', 'Bách phát bách trúng', '🏆', 'vang', 'Đúng ngay lần nộp đầu ở 200 bài', 'firstTry', 200],
    ['than_xa', 'Thần xạ thủ', '🌠', 'kc', 'Đúng ngay lần nộp đầu ở 1.000 bài', 'firstTry', 1000],
    ['bat_bai', 'Bất bại', '💎', 'than', 'Đúng ngay lần nộp đầu ở 3.000 bài', 'firstTry', 3000],
    ['chuan', 'Chuẩn xác', '📐', 'bac', 'Tỉ lệ nộp đúng từ 80% khi đã giải ít nhất 50 bài', 'acc', 80, 50],
    ['hoan_hao', 'Hoàn hảo', '✨', 'kc', 'Tỉ lệ nộp đúng từ 95% khi đã giải ít nhất 300 bài', 'acc', 95, 300],
    ['dam', 'Dám đối đầu', '🛡️', 'dong', 'Giải đúng 1 bài mức Khó', 'hard', 1],
    ['chinh_phuc', 'Kẻ chinh phục', '🗡️', 'bac', 'Giải đúng 10 bài mức Khó', 'hard', 10],
    ['pha_dao', 'Phá đảo bài khó', '💥', 'vang', 'Giải đúng 50 bài mức Khó', 'hard', 50],
    ['ac_mong', 'Ác mộng của đề thi', '😈', 'kc', 'Giải đúng 200 bài mức Khó', 'hard', 200],
    ['vo_doi', 'Vô đối', '🌋', 'than', 'Giải đúng 1.000 bài mức Khó', 'hard', 1000],
    ['nen_mong', 'Nền móng vững chắc', '🧱', 'bac', 'Giải đúng 100 bài mức Dễ', 'easy', 100],
    ['trung_kien', 'Trung kiên', '🪨', 'vang', 'Giải đúng 300 bài mức Trung bình', 'medium', 300],
    ['da_tai', 'Đa tài', '🎨', 'dong', 'Giải đúng bài ở 3 dạng toán', 'dangs', 3],
    ['toan_nang', 'Toàn năng', '🌈', 'vang', 'Giải đúng bài ở 8 dạng toán', 'dangs', 8],
    ['bach_khoa', 'Bách khoa toàn thư', '📚', 'kc', 'Giải đúng bài ở 15 dạng toán', 'dangs', 15],
    ['nhom_lua', 'Nhóm lửa', '🕯️', 'dong', 'Luyện tập 3 ngày liên tiếp', 'bestStreak', 3],
    ['ngon_lua', 'Ngọn lửa bền bỉ', '🔥', 'bac', 'Luyện tập 7 ngày liên tiếp', 'bestStreak', 7],
    ['khong_nghi', 'Không ngày nghỉ', '📅', 'vang', 'Luyện tập 30 ngày liên tiếp', 'bestStreak', 30],
    ['ky_luat', 'Kỷ luật thép', '🦾', 'kc', 'Luyện tập 100 ngày liên tiếp', 'bestStreak', 100],
    ['mot_nam', 'Một năm không nghỉ', '☀️', 'than', 'Luyện tập 365 ngày liên tiếp', 'bestStreak', 365],
    ['quen', 'Gương mặt quen thuộc', '😊', 'bac', 'Có bài giải đúng trong 30 ngày khác nhau', 'days', 30],
    ['cu_dan', 'Cư dân Ôn Toán 10', '🏠', 'vang', 'Có bài giải đúng trong 100 ngày khác nhau', 'days', 100],
    ['gac_den', 'Người gác đền', '🗿', 'kc', 'Có bài giải đúng trong 300 ngày khác nhau', 'days', 300],
    ['cu_dem', 'Cú đêm', '🦉', 'bac', 'Giải đúng 20 bài trong khoảng 22 giờ – 5 giờ sáng', 'night', 20],
    ['chim_som', 'Chim sớm', '🐦', 'bac', 'Giải đúng 20 bài trong khoảng 5 – 7 giờ sáng', 'morning', 20],
    ['cuoi_tuan', 'Chiến binh cuối tuần', '🎮', 'vang', 'Giải đúng 100 bài vào thứ Bảy, Chủ nhật', 'weekend', 100],
    ['khong_bo', 'Không bỏ cuộc', '💪', 'bac', 'Giải đúng một bài sau ít nhất 5 lần nộp sai', 'comeback', 1],
    ['li_don', 'Lì đòn', '🪖', 'vang', 'Giải đúng 10 bài, mỗi bài sau ít nhất 5 lần nộp sai', 'comeback', 10],
    ['bat_khuat', 'Bất khuất', '🦁', 'kc', 'Giải đúng 50 bài, mỗi bài sau ít nhất 5 lần nộp sai', 'comeback', 50],
    ['lan_dau', 'Lần đầu vào phòng thi', '🚪', 'dong', 'Tham gia 1 cuộc thi', 'contests', 1],
    ['si_tu', 'Sĩ tử', '📝', 'bac', 'Tham gia 10 cuộc thi', 'contests', 10],
    ['lao_lang', 'Lão làng phòng thi', '🧓', 'vang', 'Tham gia 50 cuộc thi', 'contests', 50],
    ['diem10', 'Điểm 10 tròn trĩnh', '💯', 'bac', 'Đạt điểm tuyệt đối trong 1 cuộc thi', 'perfect', 1],
    ['ngu_ho', 'Ngũ hổ điểm 10', '🐯', 'vang', 'Đạt điểm tuyệt đối trong 5 cuộc thi', 'perfect', 5],
    ['vua10', 'Vua điểm 10', '🤴', 'kc', 'Đạt điểm tuyệt đối trong 20 cuộc thi', 'perfect', 20],
    ['thu_khoa', 'Thủ khoa', '🥇', 'vang', 'Đứng hạng 1 một cuộc thi có từ 3 người thi', 'top1', 1],
    ['ba_chu', 'Bá chủ phòng thi', '🏰', 'kc', 'Đứng hạng 1 trong 5 cuộc thi (mỗi cuộc từ 3 người thi)', 'top1', 5],
    ['bat_kha', 'Bất khả chiến bại', '⚜️', 'than', 'Đứng hạng 1 trong 20 cuộc thi (mỗi cuộc từ 3 người thi)', 'top1', 20],
    ['so1', 'Số 1 của lớp', '🌟', 'vang', 'Đang đứng hạng 1 bảng xếp hạng lớp (lớp từ 5 bạn)', 'rank1', 1],
    ['ke_chuyen', 'Người kể chuyện', '💬', 'dong', 'Đăng 1 bài trên hồ sơ', 'posts', 1],
    ['nha_van', 'Nhà văn', '🖋️', 'bac', 'Đăng 30 bài trên hồ sơ', 'posts', 30],
    ['duoc_yeu', 'Được yêu mến', '❤️', 'bac', 'Nhận 50 lượt thích', 'likes', 50],
    ['ngoi_sao', 'Ngôi sao', '⭐', 'vang', 'Nhận 500 lượt thích', 'likes', 500],
    ['than_tuong', 'Thần tượng', '🎤', 'kc', 'Nhận 3.000 lượt thích', 'likes', 3000],
    ['ky_cuu', 'Thành viên kỳ cựu', '🎖️', 'vang', 'Gắn bó với Ôn Toán 10 tròn 1 năm', 'ageDays', 365],
    ['lao_thanh', 'Lão thành', '🏛️', 'kc', 'Gắn bó với Ôn Toán 10 1.000 ngày', 'ageDays', 1000],
    ['song', 'Huyền thoại sống', '🐲', 'than', 'Cùng lúc: giải 1.000 bài, tỉ lệ đúng từ 90%, chuỗi 100 ngày và 10 lần thủ khoa', 'legend', 4],
    ['truyen_lua', 'Người truyền lửa', '🔦', 'vang', 'Dành cho thầy cô dạy trên Ôn Toán 10', 'staff', 1],
    ['kien_tao', 'Người kiến tạo', '🏗️', 'kc', 'Dành cho admin dựng nên trường trên Ôn Toán 10', 'admin', 1]
  ];
  var DH_IDS = DH.map(function (d) { return d[0]; });
  // Số liệu thêm cho danh hiệu (giờ học, kiên trì, bài dễ/trung bình, bài đăng, lượt thích…)
  function dhExtra(u, s, rank) {
    var P = {}, x = { night: 0, morning: 0, weekend: 0, comeback: 0, easy: 0, medium: 0, posts: 0, likes: 0, ageDays: 0, rank1: 0, staff: 0, admin: 0, owner: 0 };
    data.problems.forEach(function (p) { P[p.id] = p; });
    var per = {};
    data.subs.filter(function (q) { return q.userId === u.id; }).sort(function (a, b) { return a.at - b.at; }).forEach(function (q) {
      var r = per[q.pid] || (per[q.pid] = { wa: 0, done: false });
      if (r.done) return;
      if (q.verdict !== 'AC') { r.wa++; return; }
      r.done = true;
      var v = data.viewed[u.id + '|' + q.pid];
      if (v && v <= q.at) return;                  // đã xem lời giải trước khi giải: không tính
      var d = new Date(q.at), hr = d.getHours(), p = P[q.pid];
      if (hr >= 22 || hr < 5) x.night++;
      if (hr >= 5 && hr < 7) x.morning++;
      if (d.getDay() === 0 || d.getDay() === 6) x.weekend++;
      if (r.wa >= 5) x.comeback++;
      if (p && +p.do_kho === 1) x.easy++;
      if (p && +p.do_kho === 2) x.medium++;
    });
    (data.posts || []).forEach(function (p) { if (p.userId === u.id) { x.posts++; x.likes += (p.likes || []).length; } });
    if (u.createdAt > 1.5e12) x.ageDays = Math.floor((Date.now() - u.createdAt) / 86400000);
    if (rank && rank.hang === 1 && rank.of >= 5) x.rank1 = 1;
    x.staff = isStaffRole(u) ? 1 : 0;
    x.admin = u.role === 'admin' ? 1 : 0;
    x.owner = u.username === 'adminn' ? 1 : 0;
    x.egg = (hoSo(u.id).egg || []).indexOf('fexivity') >= 0 ? 1 : 0;
    x.legend = (s.solved >= 1000 ? 1 : 0) + ((s.acc || 0) >= 90 && s.solved >= 1000 ? 1 : 0) + (s.bestStreak >= 100 ? 1 : 0) + (s.top1 >= 10 ? 1 : 0);
    return x;
  }
  function dhList(u, s, rank) {
    var x = dhExtra(u, s, rank);
    return DH.map(function (d) {
      var cur, co;
      if (d[5] === 'acc') { cur = s.solved >= d[7] ? (s.acc || 0) : 0; co = s.solved >= d[7] && (s.acc || 0) >= d[6]; }
      else { cur = d[5] in x ? x[d[5]] : (s[d[5]] || 0); co = cur >= d[6]; }
      return { id: d[0], ten: d[1], ic: d[2], bac: d[3], bacTen: DH_TIER[d[3]], cach: d[4], cur: Math.min(cur, d[6]), can: d[6], co: co, an: d[5] === 'egg', donVi: d[5] === 'acc' ? '%' : '' };
    });
  }
  function checkTitles(ids) {
    var out = [];
    (ids || []).forEach(function (id) { id = String(id); if (DH_IDS.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id); });
    if (out.length > DH_SHOW) throw new Error('Chỉ trưng bày tối đa ' + DH_SHOW + ' danh hiệu.');
    return out;
  }
  api.moKhoa = async function (ma) {
    load();
    var me = meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    if (String(ma || '').trim().toLowerCase() !== 'fexivity') return false;
    data.profiles = data.profiles || {};
    var pr = data.profiles[me.id] || {}, e = (pr.egg || []).slice();
    if (e.indexOf('fexivity') < 0) e.push('fexivity');
    data.profiles[me.id] = Object.assign({}, pr, { egg: e });
    save();
    return true;
  };
  api.saveTitles = async function (ids) {
    load();
    var me = meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    var q = checkTitles(ids);
    data.profiles = data.profiles || {};
    data.profiles[me.id] = Object.assign({}, data.profiles[me.id] || {}, { dh: q });
    save();
  };

  function profileOf(id) {
    load();
    var me = meUser();
    var u = data.users.find(function (x) { return x.id === id; });
    if (!u) return null;
    var st = allStats(), s = st[u.id], tick = tickOf(u, s), ho = hoSo(u.id);
    var staff = isStaffRole(u);
    var rank = null;
    if (!staff && active(u)) {
      var rk = rankRows(u.lopId || undefined), k = rk.findIndex(function (r) { return r.userId === u.id; });
      rank = { hang: k >= 0 ? k + 1 : null, of: rk.length, lopTen: lopTen(u.lopId) };
    }
    // Tiến độ tới tick tiếp theo
    var next = null;
    if (!staff) {
      if (tick !== 'vang') {
        var T = tick === 'xanh' ? TICK.vang : TICK.xanh;
        next = { tick: tick === 'xanh' ? 'vang' : 'xanh', items: [
          { ten: 'Bài đã giải', cur: s.solved, can: T.solved, ok: s.solved >= T.solved },
          { ten: 'Tỉ lệ nộp đúng', cur: s.acc || 0, can: T.acc, donVi: '%', ok: (s.acc || 0) >= T.acc }
        ] };
        if (T.diem) next.items.push({ ten: 'Điểm cao nhất một cuộc thi', cur: s.bestDiem || 0, can: T.diem, ok: (s.bestDiem || 0) >= T.diem });
      }
    }
    var dangCount = {};
    var P = {};
    data.problems.forEach(function (p) { P[p.id] = p; });
    data.subs.forEach(function (x) {
      if (x.userId !== u.id || x.verdict !== 'AC') return;
      var p = P[x.pid]; if (!p || !p.dang) return;
      (dangCount[p.dang] = dangCount[p.dang] || {})[p.id] = 1;
    });
    var dangTop = Object.keys(dangCount).map(function (d) { return { dang: d, so: Object.keys(dangCount[d]).length }; })
      .sort(function (a, b) { return b.so - a.so || a.dang.localeCompare(b.dang, 'vi'); }).slice(0, 5);
    var names = {};
    data.users.forEach(function (x) { names[x.id] = x.name; });
    var posts = (data.posts || []).filter(function (p) { return p.userId === u.id; })
      .sort(function (a, b) { return b.at - a.at; }).map(function (p) {
        var likes = p.likes || [];
        return { id: p.id, text: p.text, media: (p.media || []).slice(), at: p.at, likes: likes.length,
                 liked: !!me && likes.indexOf(me.id) >= 0, likers: likes.map(function (x) { return names[x]; }).filter(Boolean),
                 mine: !!me && p.userId === me.id, canDel: canDelPost(me, p) };
      });
    return {
      user: { id: u.id, name: u.name, username: u.username, role: u.role, staff: staff, admin: u.role === 'admin', lopTen: lopTen(u.lopId), createdAt: u.createdAt, status: u.status || 'hoat_dong' },
      isMe: !!me && me.id === u.id,
      ho: { mau: mauDung(ho.mau || '', tick), mauChon: ho.mau || '', bio: ho.bio || '', avatar: ho.avatar || '', cover: ho.cover || '', dh: (ho.dh || []).slice() },
      stats: s, tick: tick, next: next, rank: rank, dangTop: dangTop, danhHieu: dhList(u, s, rank),
      badges: BADGES.map(function (b) { var cur = s[b.k] || 0; return { id: b.id, ten: b.ten, moTa: b.moTa, co: cur >= b.can, cur: Math.min(cur, b.can), can: b.can }; }),
      mauList: MAU_TEN.map(function (c) { return { id: c.id, can: c.can, mo: !c.can || tickRank(tick) >= tickRank(c.can) }; }),
      tickRule: TICK,
      posts: posts, postsErr: data.postsErr || ''
    };
  }

  function checkProfile(o) {
    var bio = String(o.bio || '').trim();
    if (bio.length > BIO_MAX) throw new Error('Giới thiệu tối đa ' + BIO_MAX + ' ký tự.');
    if (!MAU_TEN.some(function (c) { return c.id === (o.mau || ''); })) throw new Error('Màu tên không hợp lệ.');
    return { mau: o.mau || '', bio: bio, avatar: o.avatar || '', cover: o.cover || '' };
  }
  function checkPost(o) {
    var text = String(o.text || '').trim(), media = (o.media || []).slice(0, MEDIA_MAX + 1);
    if (text.length > POST_MAX) throw new Error('Bài đăng tối đa ' + POST_MAX + ' ký tự.');
    if (media.length > MEDIA_MAX) throw new Error('Mỗi bài đăng tối đa ' + MEDIA_MAX + ' ảnh/video.');
    if (!text && !media.length) throw new Error('Viết vài dòng hoặc chọn ảnh/video để đăng.');
    media = media.map(function (m) { return { path: String(m.path), kind: m.kind === 'video' ? 'video' : 'anh', w: m.w | 0, h: m.h | 0 }; });
    return { text: text, media: media };
  }

  // Ảnh/video ở chế độ chạy thử: lưu trong IndexedDB của trình duyệt
  var IDBP = null, URLS = {};
  // Ảnh và video cục bộ dùng IndexedDB. Khi nối Supabase, xem DB.uploadMedia và DB.mediaUrls.
  function idb() {
    if (!IDBP) IDBP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('Trình duyệt không hỗ trợ lưu ảnh.')); return; }
      var r = indexedDB.open('on10-media', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('Không mở được kho ảnh của trình duyệt.')); };
    });
    return IDBP;
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('f', mode), st = tx.objectStore('f'), r = fn(st);
        tx.oncomplete = function () { res(r && r.result); };
        tx.onerror = tx.onabort = function () { rej(tx.error || new Error('Không lưu được ảnh (bộ nhớ trình duyệt đầy?).')); };
      });
    });
  }

  api.profile = async function (id) {
    load();
    if (!meUser()) throw new Error('Cần đăng nhập để xem hồ sơ.');
    return profileOf(id || meId());
  };
  api.setName = async function (name) {
    load();
    var me = meUser(); if (!me) throw new Error('Cần đăng nhập.');
    var n = String(name || '').trim().replace(/\s+/g, ' ');
    if (n.length < 2 || n.length > 50) throw new Error('Tên phải từ 2 đến 50 ký tự.');
    if (!/^[A-Za-zÀ-ỹ][A-Za-zÀ-ỹ .'-]*$/.test(n)) throw new Error('Tên chỉ gồm chữ cái và dấu cách, không có số hay ký hiệu.');
    me.name = n; save();
  };
  api.saveProfile = async function (o) {
    load();
    var me = meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    data.profiles[me.id] = Object.assign(checkProfile(o), { dh: (hoSo(me.id).dh || []).slice() });
    save();
  };
  api.createPost = async function (o) {
    load();
    var me = meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    var p = checkPost(o);
    data.posts.push({ id: uid(), userId: me.id, text: p.text, media: p.media, at: Date.now(), likes: [] });
    save();
  };
  api.deletePost = async function (id) {
    load();
    var me = meUser(), p = data.posts.find(function (x) { return x.id === id; });
    if (!p) throw new Error('Bài đăng không còn.');
    if (!canDelPost(me, p)) throw new Error('Bạn không có quyền xoá bài đăng này.');
    data.posts = data.posts.filter(function (x) { return x.id !== id; });
    save();
    if (p.userId === me.id) api.removeMedia(p.media.map(function (m) { return m.path; })).catch(function () {});
  };
  api.likePost = async function (id, on) {
    load();
    var me = meUser(), p = data.posts.find(function (x) { return x.id === id; });
    if (!me) throw new Error('Cần đăng nhập.');
    if (!p) throw new Error('Bài đăng không còn.');
    p.likes = (p.likes || []).filter(function (x) { return x !== me.id; });
    if (on) p.likes.push(me.id);
    save();
  };
  api.kiemDuyetAnh = async function () { return { ok: true, an_toan: true }; };
  api.uploadMedia = async function (blob, ext) {
    var me = meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    var path = 'local/' + me.id + '/' + uid() + '.' + ext;
    await idbDo('readwrite', function (st) { return st.put(blob, path); });
    return path;
  };
  api.mediaUrls = async function (paths) {
    var out = {};
    for (var i = 0; i < paths.length; i++) {
      var k = paths[i];
      if (!URLS[k]) {
        var b = await idbDo('readonly', function (st) { return st.get(k); }).catch(function () { return null; });
        if (b) URLS[k] = URL.createObjectURL(b);
      }
      if (URLS[k]) out[k] = URLS[k];
    }
    return out;
  };
  api.removeMedia = async function (paths) {
    paths = (paths || []).filter(Boolean);
    if (!paths.length) return;
    await idbDo('readwrite', function (st) { paths.forEach(function (k) { st.delete(k); }); return null; });
  };

  // Cho js/store-supabase.js dùng lại các hàm tính toán
  api._internal = {
    remote: REMOTE,
    setData: function (d) { data = d; },
    getData: function () { return load(); },
    setMe: function (id) { remoteMe = id; },
    clean: clean, validate: validate, pub: pub, makeUsername: makeUsername,
    contestRows: contestRows, analyzeContest: analyzeContest, contestState: contestState, findP: findP, findC: findC, canSee: canSee, isGV: isGV, isAdmin: isAdmin, meUser: meUser,
    emptyData: emptyData, clone: clone, profileOf: profileOf, checkProfile: checkProfile, checkPost: checkPost, checkOrg: checkOrg, checkCoSo: checkCoSo, checkTitles: checkTitles
  };
  return api;
})();