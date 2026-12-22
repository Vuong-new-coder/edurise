/* ===================== js/store-supabase.js ===================== */
// Chế độ máy chủ: dữ liệu ở Supabase (bật khi js/config.js có URL + anon key).
//
// Cách làm: tải "ảnh chụp" dữ liệu mà người đang đăng nhập được phép xem (RLS lo việc lọc),
// rồi dùng lại nguyên các hàm tính toán trong store.js (xếp hạng, thống kê, trang chủ…).
// @08 Supabase và hàng đợi khi mất mạng
// Các thao tác như nộp bài gọi hàm từ xa (RPC). Mã xử lý phía máy chủ nằm ngoài tệp này.
(function () {
  var I = DB._internal;
  if (!I.remote) return;
  var C = window.ON10_CONFIG;
  DB.mode = 'supabase';

  if (!window.supabase || !window.supabase.createClient) {
    var broken = function () { return Promise.reject(new Error('Không tải được thư viện Supabase – kiểm tra kết nối mạng rồi tải lại trang.')); };
    Object.keys(DB).forEach(function (k) { if (typeof DB[k] === 'function' && k !== 'validate') DB[k] = broken; });
    return;
  }

  var sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'onvan10.sb.auth' }
  });
  var DOMAIN = '@on10.example.com';     // phải khớp noibo.email() trong db/supabase.sql
  var TTL = 15000;                      // dữ liệu cũ hơn 15 giây thì tải lại
  var uid = null, dirty = true, stamp = 0, inflight = null, ORG = null;
  var SOL = {};                         // lời giải học sinh đã được mở: pid → {loi_giai, dap_an}

  // ---------- làm bài khi mất mạng (chỉ học sinh) ----------
  // Mỗi lần tải dữ liệu xong thì lưu một bản vào trình duyệt; mất mạng thì dùng bản đó.
  // Bài làm khi mất mạng xếp hàng ở máy, có mạng lại thì tự nộp thật và chấm.
  var OFF = (function () {
    var KS = 'onvan10.off.snap.v1', KQ = 'onvan10.off.q.v1', KU = 'onvan10.off.uid', o = { active: false, savedAt: 0, flushing: false, lastSave: 0 };
    function jget(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
    function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function fire(n, d) { try { window.dispatchEvent(new CustomEvent(n, { detail: d })); } catch (e) { /* */ } }
    o.isNet = function (e) { var m = (e && e.message) || String(e || ''); return /Không kết nối được máy chủ|Failed to fetch|NetworkError|Load failed|network|fetch/i.test(m); };
    o.on = function (f) { f = !!f; if (o.active !== f) { o.active = f; fire('on10:offline', f); } };
    o.cachedUid = function () { try { return localStorage.getItem(KU) || ''; } catch (e) { return ''; } };
    o.hasSnap = function () { var s0 = jget(KS, null); return !!(s0 && s0.uid && s0.uid === uid); };
    o.queue = function () { return jget(KQ, []); };
    o.pending = function () { return o.queue().filter(function (x) { return x.uid === uid; }).length; };
    o.save = function (force) {
      if (!uid || (!force && Date.now() - o.lastSave < 60000)) return;
      var d = I.getData(), me = d.users && d.users.find(function (u) { return u.id === uid; });
      if (!me || me.role !== 'hs') return;
      o.lastSave = Date.now(); o.savedAt = o.lastSave;
      if (jset(KS, { uid: uid, at: o.savedAt, data: d })) { try { localStorage.setItem(KU, uid); } catch (e) { /* */ } }
      fire('on10:snap', o.savedAt);
    };
    o.load = function () {
      var s0 = jget(KS, null);
      if (!s0 || !s0.data || s0.uid !== uid) return false;
      I.setData(s0.data); o.savedAt = s0.at || 0; return true;
    };
    o.guard = function (p) {          // mạng yếu: quá 9 giây coi như mất mạng (chỉ khi đã có bản lưu)
      if (!o.hasSnap()) return p;
      return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('Không kết nối được máy chủ – kiểm tra mạng.')); }, 9000); })]);
    };
    o.clear = function () { try { localStorage.removeItem(KS); localStorage.removeItem(KU); } catch (e) { /* */ } o.savedAt = 0; o.on(false); };
    // Hàng đợi giữ câu trả lời mới nhất cho từng cặp tài khoản và bài luyện. flush chỉ gửi bài của tài khoản hiện tại.
    o.enqueue = function (pid, ans, p) {
      var q = o.queue().filter(function (x) { return !(x.uid === uid && x.pid === pid); });
      q.push({ pid: pid, ans: ans, uid: uid, at: Date.now() });
      jset(KQ, q.slice(-200)); o.on(true); fire('on10:queued', q.length);
      return { verdict: 'PE', queued: true, msg: 'Đang mất mạng – bài làm đã lưu trên máy và sẽ tự nộp khi có mạng. Bạn cứ làm tiếp các bài khác.' };
    };
    o.flush = async function () {
      if (o.flushing || !uid || navigator.onLine === false) return;
      var all = o.queue(), q = all.filter(function (x) { return x.uid === uid; }), other = all.filter(function (x) { return x.uid !== uid; });
      if (!q.length) return;
      o.flushing = true; var ok = 0, ac = 0, wa = 0, bad = 0, rest = [];
      try {
        for (var i = 0; i < q.length; i++) {
          try {
            var r = await rpc('nop_bai', { p_bai: q[i].pid, p_ans: q[i].ans });
            if (r && (r.verdict === 'AC' || r.verdict === 'WA')) { ok++; if (r.verdict === 'AC') ac++; else wa++; } else bad++;
          } catch (e) { if (o.isNet(e)) { rest = q.slice(i); break; } bad++; }
        }
      } finally { jset(KQ, other.concat(rest)); o.flushing = false; }
      if (ok || bad) { changed(); fire('on10:flushed', { ok: ok, ac: ac, wa: wa, bad: bad, left: rest.length }); }
    };
    return o;
  })();

  function vnErr(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    if ((e && e.code === 'PGRST202') || /Could not find the function|column .* does not exist|relation .* does not exist/i.test(m)) {
      m = 'Máy chủ chưa cập nhật CSDL bản mới – cần chạy lại file db/supabase.sql trong Supabase → SQL Editor. (' + m + ')';
    }
    else if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) m = 'Không kết nối được máy chủ – kiểm tra mạng.';
    else if (/JWT expired|invalid JWT|refresh token/i.test(m)) m = 'Phiên đăng nhập hết hạn – hãy đăng nhập lại.';
    else if (/permission denied/i.test(m)) m = 'Không có quyền thực hiện việc này.';
    return new Error(m);
  }
  // rpc gọi hàm trong cơ sở dữ liệu theo tên. Tìm nop_bai để lần từ nút nộp tới yêu cầu gửi đi.
  async function rpc(name, args) {
    var r = await sb.rpc(name, args || {});
    if (r.error) throw vnErr(r.error);
    return r.data;
  }
  // Supabase trả tối đa 1000 dòng mỗi lần → tải theo trang
  async function all(table, cols, order) {
    var out = [], from = 0, step = 1000;
    for (;;) {
      var q = sb.from(table).select(cols);
      if (order) q = q.order(order);
      var r = await q.range(from, from + step - 1);
      if (r.error) throw vnErr(r.error);
      out = out.concat(r.data);
      if (r.data.length < step) return out;
      from += step;
    }
  }
  function ms(t) { return t ? Date.parse(t) : null; }
  function statusMsg(t) {
    if (t.trang_thai === 'cho_duyet') return 'Tài khoản ' + (t.lop_ten ? 'đăng ký vào lớp ' + t.lop_ten + ' ' : '') + 'đang chờ giáo viên duyệt. Hãy quay lại sau khi thầy cô kích hoạt.';
    if (t.trang_thai === 'khoa') return 'Tài khoản đã bị khoá. Liên hệ giáo viên chủ nhiệm.';
    return '';
  }
  function cleanName(n) { return String(n || '').trim().replace(/\s+/g, ' '); }

  // ready khôi phục phiên khi mở trang. onAuthStateChange cập nhật mã người dùng khi phiên thay đổi.
  var ready = sb.auth.getSession().then(function (r) {
    uid = r.data && r.data.session ? r.data.session.user.id : null;
    // Mất mạng lúc mở web: phiên hết hạn không làm mới được → dùng tài khoản đã lưu ở máy
    if (!uid && OFF.cachedUid() && (navigator.onLine === false || (r.error && OFF.isNet(r.error)))) { uid = OFF.cachedUid(); OFF.on(true); }
    I.setMe(uid);
  }).catch(function (e) {
    uid = null;
    if (OFF.cachedUid() && (navigator.onLine === false || OFF.isNet(e))) { uid = OFF.cachedUid(); OFF.on(true); }
    I.setMe(uid);
  });
  sb.auth.onAuthStateChange(function (ev, session) {
    var id = session ? session.user.id : null;
    if (!id && OFF.active && ev !== 'SIGNED_OUT') return;      // đang dùng bản lưu, đừng đăng xuất khi chỉ vì mất mạng
    if (id !== uid) { uid = id; I.setMe(uid); dirty = true; }
  });

  // ---------- tải ảnh chụp dữ liệu ----------
  async function fetchAll() {
    if (!uid) { I.setData(I.emptyData()); return; }
    // Tài khoản chờ duyệt / bị khoá (có thể vừa bị khoá khi đang dùng) → đăng xuất, báo lý do
    var toi = await OFF.guard(rpc('toi'));
    if (!toi || toi.trang_thai !== 'hoat_dong') {
      DB.authMsg = !toi ? '' : statusMsg(toi);
      try { await sb.auth.signOut(); } catch (e) {}
      uid = null; I.setMe(null); I.setData(I.emptyData());
      return;
    }
    try { await rpc('dong_bai_qua_han'); } catch (e) { /* không chặn việc tải */ }
    var users = await all('nguoi_dung', 'id,ho_ten,ten_dang_nhap,vai_tro,lop_id,trang_thai,created_at,truong_nhap,lop_nhap', 'created_at')
      .catch(function () { return all('nguoi_dung', 'id,ho_ten,ten_dang_nhap,vai_tro,lop_id,trang_thai,created_at', 'created_at'); });
    var me = users.find(function (u) { return u.id === uid; });
    if (!me) { I.setData(I.emptyData()); return; }
    var gv = me.vai_tro === 'gv' || me.vai_tro === 'admin';
    var res = await Promise.all([
      gv ? rpc('gv_bai') : all('bai', 'id,tieu_de,dang,do_kho,loai,de,lua_chon,goi_y,created_at', 'id'),
      all('lop', 'id,ten,nien_khoa,co_so_id,created_at', 'created_at').catch(function () { return all('lop', 'id,ten,nien_khoa,created_at', 'created_at'); }),
      all('to_chuc', 'id,ten,khau_hieu,logo,mau').catch(function () { return all('to_chuc', 'id,ten'); }),
      all('bai_nop', 'id,user_id,bai_id,ket_qua,at', 'id'),
      // CSDL cũ chưa có gv_bai_nop → tạm dùng câu trả lời của chính mình
      gv ? rpc('gv_bai_nop').catch(function () { return rpc('bai_nop_cua_toi'); }) : rpc('bai_nop_cua_toi'),
      all('xem_loi_giai', 'user_id,bai_id,at'),
      // CSDL cũ chưa có cột giờ mở/đóng → vẫn tải được
      all('cuoc_thi', 'id,ten,phut,pids,lop_ids,bat_dau,ket_thuc,created_at,created_by,to_chuc_id,cong_khai', 'created_at')
        .catch(function () { return all('cuoc_thi', 'id,ten,phut,pids,lop_ids,created_at', 'created_at'); }),
      all('bai_thi', 'id,cuoc_thi_id,user_id,started_at,ends_at,pids,submitted_at,score,total,secs,auto', 'started_at'),
      all('gv_lop', 'gv_id,lop_id'),
      // RLS chỉ trả thông báo của chính mình (giáo viên lẫn học sinh)
      all('thong_bao', 'id,loai,noi_dung,lien_ket,doi_tuong,da_doc,created_at', 'created_at').catch(function () { return []; }),
      // CSDL chưa có bảng hồ sơ → vẫn chạy, chỉ thiếu màu tên / ảnh đại diện
      all('ho_so', 'user_id,mau_ten,gioi_thieu,anh_dai_dien,anh_bia,danh_hieu,mo_khoa').catch(function () { return all('ho_so', 'user_id,mau_ten,gioi_thieu,anh_dai_dien,anh_bia,danh_hieu'); }).catch(function () { return all('ho_so', 'user_id,mau_ten,gioi_thieu,anh_dai_dien,anh_bia'); }).catch(function () { return []; }),
      // CSDL chưa chạy on10-to-chuc.sql → chưa có cơ sở
      all('co_so', 'id,ten,created_at', 'created_at').catch(function () { return null; })
    ]);
    var profiles = {};
    res[10].forEach(function (x) { profiles[x.user_id] = { mau: x.mau_ten || '', bio: x.gioi_thieu || '', avatar: x.anh_dai_dien || '', cover: x.anh_bia || '', egg: x.mo_khoa ? String(x.mo_khoa).split(',').filter(Boolean) : [], dh: x.danh_hieu ? String(x.danh_hieu).split(',').filter(Boolean) : [] }; });
    var mine = {};
    (res[4] || []).forEach(function (x) { mine[x.id] = x.tra_loi; });
    var viewed = {};
    res[5].forEach(function (v) { viewed[v.user_id + '|' + v.bai_id] = ms(v.at); });
    I.setData({
      version: 1,
      org: res[2][0] ? { id: res[2][0].id, ten: res[2][0].ten, khauHieu: res[2][0].khau_hieu || '', logo: res[2][0].logo || '', mau: res[2][0].mau || '' } : null,
      coSo: (res[11] || []).map(function (c) { return { id: String(c.id), ten: c.ten, createdAt: ms(c.created_at) }; }),
      coSoReady: res[11] !== null,
      users: users.map(function (u) {
        return { id: u.id, name: u.ho_ten, username: u.ten_dang_nhap, role: u.vai_tro, lopId: u.lop_id, status: u.trang_thai, createdAt: ms(u.created_at), truongNhap: u.truong_nhap || '', lopNhap: u.lop_nhap || '' };
      }),
      gvLop: res[8].map(function (g) { return { gvId: g.gv_id, lopId: g.lop_id }; }),
      notifs: res[9].map(function (n) {
        return { id: n.id, to: uid, loai: n.loai, noiDung: n.noi_dung, lienKet: n.lien_ket, doiTuong: n.doi_tuong, daDoc: n.da_doc, at: ms(n.created_at) };
      }),
      classes: res[1].map(function (l) { return { id: l.id, ten: l.ten, nienKhoa: l.nien_khoa, coSoId: l.co_so_id ? String(l.co_so_id) : null, createdAt: ms(l.created_at) }; }),
      problems: (res[0] || []).slice().sort(function (a, b) { return a.id.localeCompare(b.id, 'en', { numeric: true }); }).map(function (p) {
        var q = { id: p.id, tieu_de: p.tieu_de, dang: p.dang, do_kho: p.do_kho, loai: p.loai, de: p.de,
                  lua_chon: p.lua_chon, goi_y: p.goi_y || '', createdAt: ms(p.created_at), createdBy: p.created_by || null,
                  bo_de: p.bo_de || '', rieng: !!p.rieng, thuoc_thi: !!p.thuoc_thi };
        var s = gv ? p : null;
        if (s) { q.dap_an = p.loai === 'trac_nghiem' ? +s.dap_an : s.dap_an; q.loi_giai = s.loi_giai || ''; }
        return q;
      }),
      subs: res[3].map(function (s) {
        return { id: s.id, userId: s.user_id, pid: s.bai_id, answer: mine[s.id] !== undefined ? mine[s.id] : '—', verdict: s.ket_qua, at: ms(s.at) };
      }),
      viewed: viewed,
      profiles: profiles,
      posts: [],
      contests: res[6].map(function (c) {
        return { id: c.id, congKhai: !!c.cong_khai, foreignOrg: !!c.to_chuc_id && !res[2].some(function(o){return o.id === c.to_chuc_id;}), ten: c.ten, phut: c.phut, pids: c.pids, lopIds: c.lop_ids, createdBy: c.created_by || null,
                 batDau: c.bat_dau ? ms(c.bat_dau) : null, ketThuc: c.ket_thuc ? ms(c.ket_thuc) : null, createdAt: ms(c.created_at) };
      }),
      attempts: res[7].map(function (a) {
        return { id: a.id, cid: a.cuoc_thi_id, userId: a.user_id, startedAt: ms(a.started_at), endsAt: ms(a.ends_at), pids: a.pids,
                 answers: {}, submittedAt: ms(a.submitted_at), score: a.score, total: a.total, secs: a.secs, auto: a.auto, details: null };
      })
    });
  }
  // Các lần đọc gần nhau dùng lại dữ liệu trong thời hạn TTL. inflight giúp nhiều nơi chờ chung một lần tải.
  // changed đánh dấu dữ liệu đã cũ sau khi ghi. Khi lỗi mạng, OFF.load thử lấy bản lưu của người đang đăng nhập.
  async function sync(force) {
    await ready;
    if (!force && !dirty && Date.now() - stamp < TTL) return;
    if (inflight) return inflight;
    dirty = false;
    inflight = fetchAll().then(function () { stamp = Date.now(); OFF.on(false); OFF.save(); }, function (e) {
      if (uid && OFF.isNet(e) && OFF.load()) { OFF.on(true); stamp = Date.now(); dirty = false; return; }   // dùng bản đã lưu, thử lại sau 15 giây
      dirty = true; throw e;
    }).finally(function () { inflight = null; });
    return inflight;
  }
  function changed() { dirty = true; }

  // Các hàm chỉ đọc: tải dữ liệu (nếu cũ) rồi dùng lại hàm tính toán của store.js
  ['me', 'listProblems', 'tags', 'submissions', 'ranking', 'listContests', 'getContest', 'contestRanking', 'myAttempts',
   'dashboard', 'classStats', 'listClasses', 'unassignedCount', 'getClass', 'listStudents', 'getProblemFull', 'exportData',
   'listTeachers', 'notifications', 'privateOnlyIn', 'orgInfo'
  ].forEach(function (k) {
    var f = DB[k];
    DB[k] = async function () { await sync(); return f.apply(DB, arguments); };
  });

  var localContestRanking = DB.contestRanking;
  DB.contestRanking = async function(cid, lopId) {
    var c = await DB.getContest(cid);
    if (c && c.congKhai) return await rpc('xep_hang_cong_khai', {p_cid:cid});
    return localContestRanking(cid, lopId);
  };
  // ---------- tài khoản ----------
  DB.org = async function () {
    if (!ORG) {
      try { ORG = await rpc('trang_thai'); }
      catch (e) { return { ten: null, hasTeacher: true, error: e.message }; }   // mất mạng: không chặn cả trang
    }
    return { ten: ORG.ten, hasTeacher: !!ORG.has_teacher };
  };
  DB.login = async function (username, pass) {
    var un = String(username || '').trim().toLowerCase();
    if (!un || !String(pass || '').trim()) throw new Error('Nhập tên đăng nhập và mật khẩu.');
    var r = await sb.auth.signInWithPassword({ email: un + DOMAIN, password: String(pass).trim() });
    if (r.error) throw /invalid login|invalid_credentials/i.test(r.error.message + ' ' + (r.error.code || '')) ? new Error('Sai tên đăng nhập hoặc mật khẩu.') : vnErr(r.error);
    uid = r.data.user.id; I.setMe(uid); SOL = {};
    var t = await rpc('toi');
    if (t && t.trang_thai !== 'hoat_dong') {
      await sb.auth.signOut(); uid = null; I.setMe(null);
      throw new Error(statusMsg(t));
    }
    DB.authMsg = '';
    await sync(true);
    var me = await DB.me();
    if (!me) { await sb.auth.signOut(); uid = null; I.setMe(null); throw new Error('Tài khoản chưa được gắn với trường nào.'); }
    return me;
  };
  DB.logout = async function () {
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    uid = null; I.setMe(null); SOL = {}; I.setData(I.emptyData()); dirty = true; OFF.clear();
  };
  DB.setup = async function (o) {
    await rpc('thiet_lap', { p_to_chuc: o.org, p_lop: o.lop || '', p_nien_khoa: o.nienKhoa || '', p_ho_ten: o.name, p_ten_dn: o.username, p_mk: o.pass });
    ORG = null;
    var me = await DB.login(o.username, o.pass);
    if (o.mau && window.SEED_PROBLEMS && window.SEED_PROBLEMS.length) {
      var ids = await DB.addProblems(window.SEED_PROBLEMS);
      var map = {};
      window.SEED_PROBLEMS.forEach(function (p, i) { map[p.id] = ids[i]; });
      for (var c of (window.SEED_CONTESTS || [])) {
        var pids = c.pids.map(function (x) { return map[x]; }).filter(Boolean);
        if (pids.length) await DB.saveContest({ ten: c.ten, phut: c.phut, pids: pids, lopIds: null });
      }
    }
    return me;
  };
  DB.changePassword = async function (oldPw, newPw) {
    await sync();
    var me = I.meUser();
    if (!me) throw new Error('Cần đăng nhập.');
    if (String(newPw || '').length < 6) throw new Error('Mật khẩu mới ít nhất 6 ký tự.');
    var chk = await sb.auth.signInWithPassword({ email: me.username + DOMAIN, password: String(oldPw || '') });
    if (chk.error) throw new Error('Mật khẩu hiện tại không đúng.');
    var r = await sb.auth.updateUser({ password: String(newPw) });
    if (r.error) throw vnErr(r.error);
  };

  // ---------- bài tập ----------
  var baseGetProblem = DB.getProblem;
  DB.getProblem = async function (id) {
    await sync();
    var d = I.getData(), p = I.findP(id);
    if (!p) return null;
    if (p.dap_an === undefined && uid) {
      var solved = d.subs.some(function (s) { return s.userId === uid && s.pid === id && s.verdict === 'AC'; });
      if (solved || d.viewed[uid + '|' + id]) {
        var s = null;
        try { s = await rpc('loi_giai', { p_bai: id }); } catch (e) { if (!OFF.isNet(e)) throw e; }
        if (s) { SOL[id] = s; p.dap_an = p.loai === 'trac_nghiem' ? +s.dap_an : s.dap_an; p.loi_giai = s.loi_giai || ''; }
      }
    }
    return baseGetProblem(id);
  };
  // Bài luyện trực tuyến gửi đáp án tới nop_bai. Khi lỗi mạng, câu chấm tự động có thể được xếp hàng trong OFF.
  DB.submit = async function (pid, answer) {
    await sync();
    if (!uid) throw new Error('Cần đăng nhập để nộp bài.');
    var p = I.findP(pid);
    if (!p) throw new Error('Không tìm thấy bài.');
    var ans, perr = '';
    if (p.loai === 'dung_sai') {
      if (!TF.complete(answer)) return {verdict:'PE',msg:'Chọn đủ 4 ý Đúng/Sai.'};
      ans = {raw:TF.normalize(answer)};
    } else if (p.loai === 'trac_nghiem') {
      if ([0, 1, 2, 3].indexOf(answer) < 0) return { verdict: 'PE', msg: 'Hãy chọn một phương án.' };
      ans = { raw: answer };
    } else {
      var x = Checker.prepare(answer);
      ans = { raw: x.raw, vals: x.vals, text: x.text };
      perr = x.perr;
    }
    var r;
    try { r = await rpc('nop_bai', { p_bai: pid, p_ans: ans }); }
    catch (e) { if (OFF.isNet(e) && p.loai !== 'tu_luan') return OFF.enqueue(pid, ans, p); throw e; }
    if (r.verdict === 'PE') {
      if (perr && /đọc được/.test(r.msg)) r.msg = 'Chưa đọc được đáp số: ' + perr + '.';
      return r;
    }
    changed();
    return r;
  };
  DB.viewSolution = async function (pid) {
    if (!uid) throw new Error('Cần đăng nhập.');
    await rpc('xem_loi_giai', { p_bai: pid });
    changed();
  };
  function toServer(p) {
    var q = I.clean(p);
    var e = I.validate(q);
    if (e.length) throw new Error(e.join(' · '));
    if (q.loai === 'dien_so') q.dap_an_chuan = Checker.compile(q.dap_an);
    return q;
  }
  DB.saveProblem = async function (p) {
    var id = await rpc('luu_bai', { p: toServer(p) });
    changed();
    return id;
  };
  // Phiên bản CSDL mà giao diện này cần (db/supabase.sql → on10_version)
  var SCHEMA = '20261130-2', CONTEST_OWNED = '20261207-2', dbVersion = null;
  async function needSchema(min) {
    min = min || SCHEMA;
    if (dbVersion === null || dbVersion < min) { try { dbVersion = String(await rpc('on10_version') || ''); } catch (e) { dbVersion = ''; } }
    if (!(dbVersion >= min)) { var v = dbVersion; dbVersion = null; throw new Error('Quản trị viên cần cập nhật Supabase bằng db/supabase.sql trước (bản ' + min + (v ? ', đang là ' + v : '') + ').'); }
  }
  DB.addProblems = async function (list) {
    if (list.some(function (p) { return p.thuoc_thi; })) await needSchema(CONTEST_OWNED);
    else if (list.some(function (p) { return p.rieng || p.bo_de; })) await needSchema();
    var qs = list.map(function (p, i) {
      try { var q = toServer(p); q.id = null; return q; }
      catch (e) { throw new Error('Bài thứ ' + (i + 1) + ': ' + e.message); }
    });
    var ids = await rpc('them_nhieu_bai', { ps: qs });
    changed();
    return ids;
  };
  DB.deleteProblem = async function (id) { await rpc('xoa_bai', { p_id: id }); changed(); };

  // ---------- cuộc thi ----------
  DB.saveContest = async function (c) {
    var ten = cleanName(c.ten), phut = parseInt(c.phut, 10);
    if (!ten) throw new Error('Hãy nhập tên cuộc thi.');
    if (ten.length > 120) throw new Error('Tên cuộc thi tối đa 120 ký tự.');
    if (!(phut >= 1 && phut <= 180)) throw new Error('Thời gian làm bài từ 1 đến 180 phút.');
    if (!(c.pids || []).length) throw new Error('Chọn ít nhất 1 câu cho đề thi.');
    var bd = c.batDau ? +c.batDau : null, kt = c.ketThuc ? +c.ketThuc : null;
    if (bd && kt && kt <= bd) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    var id = await rpc('luu_cuoc_thi', { p: { id: c.id || null, ten: ten, phut: phut, pids: c.pids, cong_khai: !!c.congKhai, lop_ids: c.congKhai || c.lopIds === undefined ? null : c.lopIds,
      bat_dau: bd ? new Date(bd).toISOString() : null, ket_thuc: kt ? new Date(kt).toISOString() : null } });
    changed();
    return id;
  };
  DB.deleteContest = async function (cid, opts) {
    var xoa = !!(opts && opts.xoaRieng);
    if (xoa) await needSchema();
    var n = await rpc('xoa_cuoc_thi', { p_id: cid, p_xoa_rieng: xoa });
    changed();
    return n || 0;
  };
  DB.moveToBank = async function (ids) { await needSchema(CONTEST_OWNED); var n = await rpc('dua_vao_kho', { p_ids: ids }); changed(); return n; };
  DB.setPrivate = async function (ids, rieng) { await needSchema(); var n = await rpc('dat_rieng', { p_ids: ids, p_rieng: !!rieng }); changed(); return n; };
  DB.renameSet = async function (ids, ten) { await needSchema(); var n = await rpc('dat_bo_de', { p_ids: ids, p_ten: ten }); changed(); return n; };

  // startAttempt tính độ lệch đồng hồ, saveAnswer lưu từng câu, finishAttempt kết thúc lượt.
  // Xem viewTake để theo dõi đồng hồ và bản nháp trên trình duyệt.
  var attemptTypes = {};
  DB.startAttempt = async function (cid) {
    await sync();
    if (!uid) throw new Error('Cần đăng nhập để thi.');
    await needSchema();
    var r = await rpc('bat_dau_thi', { p_cid: cid });
    changed();
    if (r && r.closed) throw new Error('Cuộc thi đã kết thúc.');
    (r.problems || []).forEach(function (p) { attemptTypes[r.id+'|'+p.id] = p.loai; });
    var skew = Date.now() - ms(r.now);             // lệch giờ máy học sinh so với máy chủ
    var c = I.findC(cid), answers = {};
    Object.keys(r.answers || {}).forEach(function (k) { var v = r.answers[k]; if (v && v.raw !== undefined) answers[k] = v.raw; });
    return {
      id: r.id, cid: cid, ten: c ? c.ten : 'Cuộc thi', endsAt: ms(r.ends_at) + skew, answers: answers,
      problems: (r.problems || (r.pids || []).map(I.findP).filter(Boolean)).map(function (p) {
        return { id: p.id, tieu_de: p.tieu_de, de: p.de, loai: p.loai, lua_chon: (p.loai === 'trac_nghiem' || p.loai === 'dung_sai') && p.lua_chon ? p.lua_chon.slice() : null };
      })
    };
  };
  DB.saveAnswer = async function (aid, pid, ans) {
    var p = I.findP(pid), val = null;
    if (!(ans === undefined || ans === null || String(ans).trim() === '')) {
      var kind = attemptTypes[aid+'|'+pid] || (p && p.loai);
      if (kind === 'dung_sai' || kind === 'tu_luan') val = {raw:String(ans)};
      else if (kind === 'trac_nghiem') val = { raw: +ans };
      else { var x = Checker.prepare(ans); val = { raw: x.raw, vals: x.vals, text: x.text }; }
    }
    await rpc('luu_tra_loi', { p_aid: aid, p_pid: pid, p_val: val });
  };
  DB.finishAttempt = async function (aid, auto) {
    await rpc('nop_bai_thi', { p_aid: aid, p_auto: !!auto });
    changed();
    return aid;
  };
  DB.getResult = async function (aid) {
    await sync();
    var r = await rpc('ket_qua_thi', { p_aid: aid });
    if (!r) return null;
    var d = I.getData(), c = I.findC(r.cid), rk = I.contestRows(r.cid);
    var k = rk.findIndex(function (x) { return x.userId === r.user_id; });
    var owner = d.users.find(function (u) { return u.id === r.user_id; });
    return {
      id: r.id, cid: r.cid, ten: c ? c.ten : '(cuộc thi đã xoá)', name: owner ? owner.name : '?', isMe: r.user_id === uid,
      anDapAn: !!r.an_dap_an, ketThuc: r.ket_thuc ? ms(r.ket_thuc) : null,
      score: r.score, total: r.total, secs: r.secs, auto: r.auto, at: ms(r.submitted_at),
      rank: k + 1, of: rk.length, best: k >= 0 && rk[k].attemptId !== r.id ? rk[k] : null,
      details: (r.details || []).map(function (x) {
        var p = x.question || I.findP(x.pid), tn = p && p.loai === 'trac_nghiem';
        var a = x.answer ? x.answer.raw : null;
        var blank = a === null || a === undefined || String(a).trim() === '';
        return {
          pid: x.pid, verdict: x.verdict, tieu_de: p ? p.tieu_de : '(bài đã xoá)', de: p ? p.de + (p.loai === 'dung_sai' ? '\n'+p.lua_chon.map(function (t,i) { return 'abcd'[i]+') '+t; }).join('\n') : '') : '',
          answer: p && p.loai === 'tu_luan' ? (x.diem !== undefined && x.diem !== null ? 'Bài tự luận · ' + String(Math.round(x.diem * 100) / 100).replace('.', ',') + '/10' : blank ? '' : 'Bài tự luận (chưa có điểm)') : blank ? '' : p && p.loai === 'dung_sai' ? TF.format(a) : tn ? 'ABCD'[+a] + '. ' + p.lua_chon[+a] : String(a),
          tlId: x.tl_id || null,
          key: x.dap_an == null || !p ? '' : p.loai === 'dung_sai' ? TF.format(x.dap_an) : tn ? 'ABCD'[+x.dap_an] + '. ' + p.lua_chon[+x.dap_an] : String(x.dap_an).split('|')[0].trim(),
          loi_giai: x.loi_giai || ''
        };
      })
    };
  };

  // ---------- lớp & học sinh ----------
  DB.saveClass = async function (l) {
    var id = await rpc('luu_lop', { p_id: l.id || null, p_ten: cleanName(l.ten), p_nien_khoa: cleanName(l.nienKhoa) });
    changed();
    return id;
  };
  DB.deleteClass = async function (id) { await rpc('xoa_lop', { p_id: id }); changed(); };
  DB.addStudents = async function (lopId, names) {
    await sync();
    var list = names.map(cleanName).filter(Boolean);
    if (!list.length) throw new Error('Nhập ít nhất một tên học sinh.');
    if (list.length > 200) throw new Error('Mỗi lần thêm tối đa 200 học sinh.');
    var bad = list.filter(function (n) { return n.length > 40; });
    if (bad.length) throw new Error('Tên quá dài (tối đa 40 ký tự): ' + bad[0]);
    var out = await rpc('them_hoc_sinh', {
      p_lop: lopId || null,
      p_ds: list.map(function (n) { return { ho_ten: n, goc: I.makeUsername(n).replace(/\d+$/, '') || 'hs' }; })
    });
    changed();
    return out;
  };
  DB.updateStudent = async function (id, patch) {
    var p = {};
    if (patch.name !== undefined) p.ho_ten = cleanName(patch.name);
    if (patch.lopId !== undefined) p.lop_id = patch.lopId || null;
    await rpc('sua_hoc_sinh', { p_id: id, p: p });
    changed();
  };
  DB.resetPassword = async function (id) { var pw = await rpc('dat_lai_mk', { p_id: id }); return pw; };

  // ---------- đăng ký, duyệt, khoá, giáo viên, thông báo ----------
  DB.signupClasses = async function () { return await rpc('ds_lop_dang_ky'); };
  // Chủ hệ thống: xem, đổi tên, xoá các tổ chức (trường / trung tâm)
  DB.listOrgs = async function () { return await rpc('ds_to_chuc'); };
  DB.createOrg = async function (o) {
    var ten = cleanName(o.ten), name = cleanName(o.name), un = String(o.username || '').trim().toLowerCase();
    if (!ten || !name) throw new Error('Nhập tên tổ chức và họ tên admin.');
    if (!/^[a-z0-9._]{3,24}$/.test(un)) throw new Error('Tên đăng nhập không hợp lệ.');
    if (String(o.pass || '').length < 8 || o.pass !== o.pass.trim()) throw new Error('Mật khẩu ít nhất 8 ký tự, không có khoảng trắng ở hai đầu.');
    var r = await rpc('tao_to_chuc_va_admin', { p_ten: ten, p_ho_ten: name, p_ten_dn: un, p_mk: o.pass });
    ORG = null; changed(); return r;
  };
  DB.renameOrg = async function (id, ten) { await rpc('sua_to_chuc', { p_id: id, p_ten: ten }); ORG = null; changed(); };
  DB.verifyOrg = async function (id) { await rpc('xac_minh_to_chuc', { p_id: id }); changed(); };
  DB.deleteOrg = async function (id, xacNhan) { await rpc('xoa_to_chuc', { p_id: id, p_xac_nhan: xacNhan }); changed(); };
  DB.register = async function (o) {
    var un = String(o.username || '').trim().toLowerCase();
    if (!cleanName(o.name)) throw new Error('Nhập họ và tên.');
    var tr = String(o.truong || '').replace(/\s+/g, ' ').trim(), lp = String(o.lop || '').replace(/\s+/g, ' ').trim();
    if (!tr) throw new Error('Nhập tên trường / trung tâm của bạn.');
    if (!lp) throw new Error('Nhập lớp của bạn, ví dụ 9A1.');
    if (!/^[a-z0-9._]{3,24}$/.test(un)) throw new Error('Tên đăng nhập 3–24 ký tự: chữ thường không dấu, số, dấu chấm.');
    if (String(o.pass || '').length < 6) throw new Error('Mật khẩu ít nhất 6 ký tự.');
    if (o.pass !== o.pass2) throw new Error('Hai lần nhập mật khẩu không khớp.');
    var em = String(o.email || '').trim().toLowerCase();
    if (!em) throw new Error('Nhập Gmail của bạn – dùng để lấy lại mật khẩu khi quên.');
    if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(em)) throw new Error('Gmail không hợp lệ – ví dụ: ten.cua.ban@gmail.com');
    return (await rpc('dang_ky_tu_nhap', { p_ho_ten: cleanName(o.name), p_ten_dn: un, p_mk: o.pass, p_truong: tr, p_lop: lp, p_email: em })) || {};
  };
  DB.approveStudent = async function (id) { await rpc('duyet_hoc_sinh', { p_id: id }); changed(); };
  DB.setLocked = async function (id, locked) { await rpc('khoa_tai_khoan', { p_id: id, p_khoa: !!locked }); changed(); };
  DB.addTeacher = async function (name, lopIds) {
    await sync();
    var n = cleanName(name);
    if (!n) throw new Error('Nhập họ tên giáo viên.');
    var r = await rpc('them_giao_vien', { p_ho_ten: n, p_goc: I.makeUsername(n).replace(/\d+$/, '') || 'gv', p_lop_ids: lopIds || [] });
    changed();
    return r;
  };
  DB.assignClasses = async function (gvId, lopIds) { await rpc('phan_lop_gv', { p_gv: gvId, p_lop_ids: lopIds || [] }); changed(); };
  DB.markRead = async function (id) { await rpc('doc_thong_bao', { p_id: id == null ? null : id }); changed(); };
  DB.deleteStudent = async function (id) { await rpc('xoa_hoc_sinh', { p_id: id }); changed(); };

  // ---------- hồ sơ cá nhân: ảnh/video ở Storage (bucket riêng tư "ho-so"), bài đăng qua RPC ----------
  var BUCKET = 'ho-so', SIGNED = {};          // path → { url, exp }
  function store() { return sb.storage.from(BUCKET); }
  function rand() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  DB.profile = async function (id) {
    await sync();
    if (!uid) throw new Error('Cần đăng nhập để xem hồ sơ.');
    id = id || uid;
    var d = I.getData();
    d.postsErr = '';
    var r = await sb.from('bai_dang').select('id,user_id,noi_dung,media,created_at').eq('user_id', id)
      .order('created_at', { ascending: false }).limit(60);
    if (r.error) { d.postsErr = vnErr(r.error).message; d.posts = []; }
    else {
      var ids = r.data.map(function (p) { return p.id; }), likes = {};
      if (ids.length) {
        var t = await sb.from('thich').select('bai_dang_id,user_id').in('bai_dang_id', ids);
        if (!t.error) t.data.forEach(function (x) { (likes[x.bai_dang_id] = likes[x.bai_dang_id] || []).push(x.user_id); });
      }
      d.posts = r.data.map(function (p) {
        return { id: p.id, userId: p.user_id, text: p.noi_dung, media: p.media || [], at: ms(p.created_at), likes: likes[p.id] || [] };
      });
    }
    return I.profileOf(id);
  };
  // ---------- tổ chức & cơ sở (cần chạy Supabase_cap_nhat_On10.sql một lần) ----------
  function orgRpc(name, args) {
    return rpc(name, args).catch(function (e) {
      if (/Could not find the function|schema cache|on10-to-chuc|db\/supabase\.sql/i.test(e.message)) throw new Error('Máy chủ chưa có phần “Tổ chức & cơ sở”. Mở Supabase → SQL Editor, chạy file Supabase_cap_nhat_On10.sql một lần, đợi khoảng 1 phút rồi tải lại trang.');
      throw e;
    });
  }
  DB.saveOrg = async function (o) {
    var q = I.checkOrg(o);
    await orgRpc('luu_to_chuc', { p: { ten: q.ten, khau_hieu: q.khauHieu, logo: q.logo, mau: q.mau } });
    ORG = null; changed();
  };
  DB.saveCoSo = async function (c) {
    await sync();
    var ten = I.checkCoSo(c.ten, c.id);
    var id = await orgRpc('luu_co_so', { p_id: c.id || null, p_ten: ten });
    changed();
    return String(id);
  };
  DB.deleteCoSo = async function (id) { await orgRpc('xoa_co_so', { p_id: String(id) }); changed(); };
  DB.setClassCoSo = async function (lopId, coSoId) { await orgRpc('gan_co_so', { p_lop: String(lopId), p_co_so: coSoId ? String(coSoId) : null }); changed(); };
  // ---- Nhận diện đề bằng AI: gọi hàm máy chủ "nhan-dien-bai" (khoá AI chỉ nằm trên máy chủ) ----
  // Lấy phiên đăng nhập còn hạn (tự làm mới nếu sắp hết hạn – VD máy vừa ngủ dậy, để tab lâu)
  // @09 Kết nối các dịch vụ AI
  // freshToken lấy thông tin xác thực. aiRecognize đọc đề giáo viên, scanNotebook đọc trang vở,
  // aiHoc chọn tác vụ học tập theo che_do.
  async function freshToken(force) {
    var s = null;
    try {
      if (!force) { var g = await sb.auth.getSession(); s = g && g.data && g.data.session; }
      if (force || !s || (s.expires_at && s.expires_at * 1000 < Date.now() + 120000)) {
        var rf = await sb.auth.refreshSession(); s = (rf && rf.data && rf.data.session) || s;
      }
    } catch (e) { /* dùng phiên hiện có */ }
    return s && s.access_token;
  }
  DB.aiRecognize = async function (payload) {
    var r, tok = await freshToken(false);
    for (var lan = 0; lan < 2; lan++) {
      try { r = await sb.functions.invoke('nhan-dien-bai', { body: payload, headers: tok ? { Authorization: 'Bearer ' + tok } : undefined }); }
      catch (e) { throw vnErr(e); }
      var st0 = r.error && r.error.context && r.error.context.status;
      if (lan === 0 && (st0 === 401 || st0 === 403)) {
        var msg0 = '';
        try { var j0 = await r.error.context.clone().json(); msg0 = (j0 && j0.error) || ''; } catch (e3) { /* bỏ qua */ }
        if (!msg0 || /hết hạn|Cần đăng nhập/i.test(msg0)) { tok = await freshToken(true); if (tok) continue; }
      }
      break;
    }
    if (!r.error) return r.data;
    var ctx = r.error.context, st = ctx && ctx.status, msg = '';
    try { if (ctx && typeof ctx.json === 'function') { var j = await ctx.json(); msg = (j && j.error) || ''; } } catch (e2) { /* không phải JSON */ }
    if (!msg && st === 404) msg = 'Máy chủ chưa cài hàm nhận diện “nhan-dien-bai”. Xem file HUONG_DAN_AI.md để cài (khoảng 5 phút).';
    if (!msg && /Failed to send|fetch|network/i.test(r.error.message || '')) msg = 'Không gọi được máy chủ nhận diện – kiểm tra mạng, hoặc hàm “nhan-dien-bai” chưa được cài.';
    if (!msg && (st === 546 || st === 504)) msg = 'Máy chủ xử lý quá lâu – hãy gửi ít trang hơn mỗi lần (2–3 ảnh).';
    throw new Error(msg || r.error.message || 'Nhận diện không thành công.');
  };
  // smooth-action trả về chữ đọc từ ảnh để học sinh đối chiếu trong reviewNotebook.
  DB.scanNotebook = async function (photo) {
    const tok=await freshToken(false);
    if(!tok)throw Error('Vui lòng đăng nhập lại.');
    const r=await sb.functions.invoke('smooth-action',{headers:{Authorization:'Bearer '+tok},body:{anh:photo.split(',')[1]}});
    if(r.error){
      let msg='';
      try{msg=(await r.error.context.json()).error}catch{}
      throw Error(msg||'Chưa kết nối được hàm smooth-action trên Supabase.');
    }
    if(typeof r.data?.text!=='string'||!r.data.text.trim())throw Error('Ảnh không có chữ rõ.');
    return r.data.text;
  };
  // Phiên đã bị thu hồi (đăng xuất ở nơi khác, hết hạn làm mới) → đưa về trang đăng nhập thay vì kẹt lỗi
  function phienChet() {
    try { sb.auth.signOut({ scope: 'local' }); } catch (e) { /* */ }
    uid = null; I.setMe(null); I.setData(I.emptyData()); dirty = true;
    setTimeout(function () { location.hash = '#/dang-nhap'; }, 1200);
  }
  // tro-ly-hoc nhận nhiều chế độ. Tìm cham_tu_luan để xem dữ liệu dùng cho bước chấm tự luận.
  DB.aiHoc = async function (payload) {
    var r, tok = await freshToken(false);
    for (var lan = 0; lan < 2; lan++) {
      try { r = await sb.functions.invoke('tro-ly-hoc', { body: payload, headers: tok ? { Authorization: 'Bearer ' + tok } : undefined }); }
      catch (e) { throw vnErr(e); }
      var st0 = r.error && r.error.context && r.error.context.status;
      if (lan === 0 && st0 === 403) {
        var m0 = ''; try { var j0 = await r.error.context.clone().json(); m0 = (j0 && j0.error) || ''; } catch (e3) { /* */ }
        if (/hết hạn|Cần đăng nhập/i.test(m0)) { tok = await freshToken(true); if (tok) continue; }
      }
      break;
    }
    if (!r.error) return r.data;
    var ctx = r.error.context, st = ctx && ctx.status, msg = '';
    try { if (ctx && typeof ctx.json === 'function') { var j = await ctx.json(); msg = (j && j.error) || ''; } } catch (e2) { /* */ }
    if (!msg && st === 404) msg = 'Máy chủ chưa cài trợ lý AI “tro-ly-hoc”.';
    if (!msg && /Failed to send|fetch|network/i.test(r.error.message || '')) msg = 'Không gọi được trợ lý AI – kiểm tra mạng.';
    if (/Phiên đăng nhập hết hạn/.test(msg)) { phienChet(); msg += ' Đang đưa bạn về trang đăng nhập…'; }
    throw new Error(msg || 'Trợ lý AI chưa trả lời được – thử lại sau.');
  };
  // AI kiểm duyệt ảnh đại diện / ảnh bìa (không tốn lượt AI hằng ngày)
  DB.kiemDuyetAnh = function (path) { return DB.aiHoc({ che_do: 'kiem_duyet_anh', path: path }); };
  DB.sendReport = async function (pid, loai, nd) { await rpc('gui_bao_loi', { p_bai: pid, p_loai: loai, p_nd: nd || '' }); };
  DB.listReports = async function (tt) { return (await rpc('ds_bao_loi', { p_tt: tt || 'moi' })) || []; };
  DB.resolveReport = async function (id, tt) { await rpc('xu_ly_bao_loi', { p_id: id, p_tt: tt }); };
  DB.activityStats = async function (n) { return await rpc('thong_ke_hoat_dong', { p_ngay: n || 14 }); };

  // Quên mật khẩu qua Gmail + Gmail của tài khoản
  async function qmk(payload) {
    var r;
    try { r = await sb.functions.invoke('quen-mat-khau', { body: payload }); } catch (e) { throw vnErr(e); }
    if (!r.error) return r.data;
    var ctx = r.error.context, st = ctx && ctx.status, msg = '';
    try { if (ctx && typeof ctx.json === 'function') { var j = await ctx.json(); msg = (j && j.error) || ''; } } catch (e2) { /* */ }
    if (!msg && st === 404) msg = 'Máy chủ chưa cài chức năng quên mật khẩu – hãy nhờ thầy cô đặt lại.';
    if (!msg && /Failed to send|fetch|network/i.test(r.error.message || '')) msg = 'Không kết nối được máy chủ – kiểm tra mạng.';
    throw new Error(msg || 'Chưa làm được – thử lại sau.');
  }
  DB.forgot = function (dinhDanh) { return qmk({ hanh_dong: 'gui', dinh_danh: String(dinhDanh || '').trim() }); };
  DB.resetCheck = function (ma) { return qmk({ hanh_dong: 'kiem_tra', ma: ma }); };
  DB.resetDo = function (ma, mk) { return qmk({ hanh_dong: 'dat', ma: ma, mk: mk }); };
  DB.myGmail = async function () { if (!uid) return {}; return (await rpc('gmail_cua_toi')) || {}; };
  DB.setGmail = async function (email) { return await rpc('cap_nhat_gmail', { p_email: String(email || '').trim() }); };
  DB.needGmail = async function () {
    if (!uid) return false;
    var t = await rpc('toi');
    return !!t && t.trang_thai === 'hoat_dong' && t.co_gmail === false;
  };
  DB.diagnoses = async function (userId) {
    var q = sb.from('chan_doan').select('id,user_id,bai_id,nguon,loai_loi,tom_tat,created_at').order('created_at', { ascending: false }).limit(800);
    if (userId) q = q.eq('user_id', userId);
    var r = await q;
    if (r.error) { if (/does not exist|relation|schema cache/i.test(r.error.message || '')) return []; throw vnErr(r.error); }
    return r.data || [];
  };
  // Khảo sát · lý thuyết · thi đua tuần
  // Bài tự luận: AI chấm ảnh / bảng vẽ, giáo viên chấm lại
  DB.chamTuLuan = async function (pid, imgs, nguon, baiThiId, vanBan) {
    var r = await DB.aiHoc({ che_do: 'cham_tu_luan', bai_id: pid, nguon: nguon, bai_thi_id: baiThiId || undefined, van_ban: vanBan || undefined,
      anh_ds: imgs.map(function (u) { var m = /^data:([^;]+);base64,(.*)$/.exec(u); return { media_type: m ? m[1] : 'image/jpeg', data: m ? m[2] : u }; }) });
    if (!baiThiId) changed();
    return r;
  };
  DB.myTuLuan = async function (pid) {
    if (!uid) return [];
    var q = sb.from('bai_tu_luan').select('id,bai_id,bai_thi_id,nguon,diem,diem_gv,nhan_xet_gv,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(200);
    if (pid) q = q.eq('bai_id', pid);
    var r = await q;
    if (r.error) { if (/does not exist|schema cache/i.test(r.error.message || '')) return []; throw vnErr(r.error); }
    return r.data || [];
  };
  DB.getTuLuan = async function (id) {
    var r = await sb.from('bai_tu_luan').select('*').eq('id', id).maybeSingle();
    if (r.error) throw vnErr(r.error);
    return r.data;
  };
  DB.listTuLuan = async function (pid) { return (await rpc('ds_tu_luan', { p_bai: pid || null })) || []; };
  DB.regradeTuLuan = async function (id, diem, nx) { await rpc('cham_lai_tu_luan', { p_id: id, p_diem: diem, p_nhan_xet: nx || '' }); changed(); };
  DB.gsLog = async function (ctx, loai, giay) { await rpc('ghi_giam_sat', { p_ngu_canh: ctx, p_loai: loai, p_so_giay: giay || 0 }); };
  DB.gsList = async function (ctx) { return (await rpc('ds_giam_sat', { p_ngu_canh: ctx })) || []; };
  DB.sendSurvey = async function (tl, yk) { await rpc('gui_khao_sat', { p_tra_loi: tl, p_y_kien: yk || '' }); };
  DB.mySurvey = async function () {
    if (!uid) return null;
    var r = await sb.from('khao_sat').select('tra_loi,y_kien,updated_at').eq('user_id', uid).maybeSingle();
    if (r.error) { if (/does not exist|schema cache/i.test(r.error.message || '')) return null; throw vnErr(r.error); }
    return r.data;
  };
  DB.surveyResults = async function () { return (await rpc('ket_qua_khao_sat')) || []; };
  DB.theory = async function () {
    var r = await sb.from('ly_thuyet').select('dang,noi_dung,video,updated_at');
    if (r.error) { if (/does not exist|schema cache/i.test(r.error.message || '')) return []; throw vnErr(r.error); }
    return r.data || [];
  };
  DB.saveTheory = async function (dang, nd, video) { await rpc('luu_ly_thuyet', { p_dang: dang, p_noi_dung: nd || '', p_video: video || '' }); };
  DB.league = async function (tuan) { return await rpc('bang_dua_tuan', { p_tuan: tuan || 0 }); };
  // Thách đấu 1–1 (máy chủ chấm)
  DB.td = {
    ban: function () { return rpc('thach_dau_ban'); },
    ds: function () { return rpc('thach_dau_ds'); },
    ct: function (id) { return rpc('thach_dau_ct', { p_id: id }); },
    moi: async function (doi, dang) { var r = await rpc('thach_dau_moi', { p_doi: doi, p_dang: dang || '' }); changed(); return r; },
    tuChoi: async function (id) { await rpc('thach_dau_tu_choi', { p_id: id }); changed(); },
    batDau: async function (id) { var r = await rpc('thach_dau_bat_dau', { p_id: id }); changed(); return r; },
    nop: async function (id, ans) { var r = await rpc('thach_dau_nop', { p_id: id, p_ans: ans }); changed(); return r; },
    bang: function (t) { return rpc('thach_dau_bang', { p_tuan: t || 0 }); }
  };
  // Giải đấu lớp (loại trực tiếp, máy chủ xếp cặp)
  DB.gd = {
    ds: function () { return rpc('giai_dau_ds'); },
    ct: function (id) { return rpc('giai_dau_ct', { p_id: id }); },
    tao: async function (ten, lop) { var r = await rpc('giai_dau_tao', { p_ten: ten, p_lop: lop || null, p_chu_de: '' }); changed(); return r; },
    dk: async function (id) { await rpc('giai_dau_dk', { p_id: id }); changed(); },
    roi: async function (id) { await rpc('giai_dau_roi', { p_id: id }); changed(); },
    batDau: async function (id) { await rpc('giai_dau_bat_dau', { p_id: id }); changed(); },
    huy: async function (id) { await rpc('giai_dau_huy', { p_id: id }); changed(); }
  };
  // Làm bài khi mất mạng
  DB.offline = {
    active: function () { return OFF.active; },
    pending: function () { return OFF.pending(); },
    savedAt: function () { return OFF.savedAt; },
    count: function () { try { return (I.getData().problems || []).length; } catch (e) { return 0; } },
    ready: function () { return OFF.hasSnap(); },
    refresh: async function () { await sync(true); OFF.save(true); return OFF.savedAt; },
    flush: function () { return OFF.flush(); }
  };
  window.addEventListener('online', function () { dirty = true; OFF.flush().then(function () { return sync(true); }).catch(function () { /* */ }); });
  window.addEventListener('offline', function () { if (uid && OFF.hasSnap()) OFF.on(true); });
  setInterval(function () { if (OFF.pending() && navigator.onLine !== false) OFF.flush(); }, 25000);
  ready.then(function () { if (uid && !OFF.active) OFF.flush(); });
  DB.setName = async function (name) { await rpc('doi_ten_hien_thi', { p_ho_ten: name }); changed(); };
  DB.saveProfile = async function (o) {
    var q = I.checkProfile(o);
    await rpc('luu_ho_so', { p: { mau: q.mau, gioi_thieu: q.bio, anh_dai_dien: q.avatar, anh_bia: q.cover } });
    changed();
  };
  DB.moKhoa = async function (ma) { var r = await rpc('mo_khoa_bi_mat', { p_ma: ma }); if (r) changed(); return !!r; };
  DB.saveTitles = async function (ids) {
    var q = I.checkTitles(ids);
    await orgRpc('luu_danh_hieu', { p_ids: q.join(',') });
    changed();
  };
  DB.uploadMedia = async function (blob, ext) {
    await sync();
    var org = I.getData().org;
    if (!uid || !org || !org.id) throw new Error('Cần đăng nhập.');
    var path = org.id + '/' + uid + '/' + rand() + '.' + ext;
    var r = await store().upload(path, blob, { contentType: blob.type || undefined, upsert: false, cacheControl: '31536000' });
    if (r.error) {
      var m = r.error.message || '';
      if (/bucket not found/i.test(m)) throw new Error('Máy chủ chưa có kho ảnh – cần chạy lại file db/supabase.sql trong Supabase → SQL Editor.');
      if (/exceeded|too large|maximum allowed size/i.test(m)) throw new Error('Tệp quá lớn (tối đa 50 MB).');
      if (/mime|type/i.test(m)) throw new Error('Định dạng tệp không được hỗ trợ.');
      throw vnErr(r.error);
    }
    return path;
  };
  DB.mediaUrls = async function (paths) {
    var out = {}, need = [], now = Date.now();
    paths.forEach(function (p) {
      var c = SIGNED[p];
      if (c && c.exp > now + 60000) out[p] = c.url; else if (need.indexOf(p) < 0) need.push(p);
    });
    for (var i = 0; i < need.length; i += 100) {
      var r = await store().createSignedUrls(need.slice(i, i + 100), 3600);
      if (r.error) continue;
      r.data.forEach(function (x) {
        if (x.signedUrl && x.path) { SIGNED[x.path] = { url: x.signedUrl, exp: now + 3600000 }; out[x.path] = x.signedUrl; }
      });
    }
    return out;
  };
  DB.removeMedia = async function (paths) {
    paths = (paths || []).filter(function (p) { return p && uid && p.split('/')[1] === uid; });
    if (paths.length) await store().remove(paths);
  };
  DB.createPost = async function (o) {
    var q = I.checkPost(o);
    await rpc('dang_bai', { p_noi_dung: q.text, p_media: q.media });
  };
  DB.deletePost = async function (id) {
    var media = await rpc('xoa_bai_dang', { p_id: id });
    DB.removeMedia((media || []).map(function (m) { return m.path; })).catch(function () {});
  };
  DB.likePost = async function (id, on) { await rpc('thich_bai', { p_id: id, p_thich: !!on }); };

  // Phân tích cuộc thi: cần chi tiết từng câu của mọi bài đã nộp (chỉ giáo viên lấy được, qua RPC)
  DB.contestAnalysis = async function (cid, opts) {
    await sync();
    var rows = await rpc('gv_chi_tiet_thi', { p_cid: cid });
    var det = {};
    (rows || []).forEach(function (r) {
      det[r.id] = (r.details || []).map(function (x) {
        var a = x.answer && x.answer.raw !== undefined ? x.answer.raw : null;
        return { pid: x.pid, verdict: x.verdict, answer: a };
      });
    });
    I.getData().attempts.forEach(function (a) { if (a.cid === cid && det[a.id]) a.details = det[a.id]; });
    return I.analyzeContest(cid, opts);
  };
})();