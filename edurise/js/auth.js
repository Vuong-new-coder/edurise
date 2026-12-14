/* Đăng nhập, đăng ký, quản lý tài khoản và lưu dữ liệu bằng Supabase.
   - Tài khoản đăng nhập bằng "tên đăng nhập", bên trong là email dạng ten@users.edurise.app.
   - Quyền truy cập được kiểm tra ở máy chủ (Row Level Security trong supabase/schema.sql). */
const DEFPW = "123456";
const MAIL = "@users.edurise.app";
const pad2 = (n) => String(n).padStart(2, "0");
const clean = (s) => String(s).replace(/[<>&"'`]/g, "").replace(/\s+/g, " ").trim();
const opt = (a, sel) =>
  a.map((x) => "<option" + (x == sel ? " selected" : "") + ">" + x + "</option>").join("");
const quote = (u) => "\\'" + u + "\\'";
const STUDENT_ROLES = ["Học sinh", "Phụ huynh"];
const isStaffRole = (r) => !STUDENT_ROLES.includes(r);

if (!CFG.sbUrl || !CFG.sbKey || !window.supabase) {
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">Chưa cấu hình Supabase</h1><p class="mut">Mở <b>js/config.js</b>, điền <b>sbUrl</b> và <b>sbKey</b>. Xem hướng dẫn trong SETUP.md.</p></div>';
  document.body.classList.add("login");
  throw new Error("Thiếu cấu hình Supabase");
}
const sb = supabase.createClient(CFG.sbUrl, CFG.sbKey);
// Máy khách phụ, không lưu phiên: dùng để Admin tạo tài khoản mới mà không bị đăng xuất
const sb2 = supabase.createClient(CFG.sbUrl, CFG.sbKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const rpc = async (fn, args) => {
  const { error } = await sb.rpc(fn, args);
  if (error) {
    toast(error.message);
    return false;
  }
  return true;
};

// ---------- Dữ liệu ----------
let PROF = [], // tất cả hồ sơ mà người đang đăng nhập được phép thấy
  U = null,
  fails = 0,
  until = 0,
  regMode = false;
const toUser = (p) => ({
  u: p.username,
  n: (p.role == "Phụ huynh" ? "Phụ huynh em " : "") + p.name,
  r: p.role,
  c: p.class || undefined,
  sub: p.sub || undefined,
  cs: p.classes || undefined,
  sid: p.sid,
  to: p.sid != null ? p.sid % 4 : 0,
  st: p.status,
  lock: p.locked,
  d: p.dob,
  ph: p.phone,
  t: Date.parse(p.created_at),
});
const STAFF = () => PROF.filter((a) => isStaffRole(a.r));
const PUPILS = () => PROF.filter((a) => a.r == "Học sinh");
const myClasses = () =>
  !U ? [] : isAll(U.r) ? CLASSES.map((c) => c[0]) : U.cs || [U.c || CFG.home];
const regMsg = (st) =>
  st == "pending"
    ? "Tài khoản đang chờ giáo viên chủ nhiệm duyệt."
    : "Đăng ký chưa được duyệt. Liên hệ giáo viên chủ nhiệm.";

async function loadDir() {
  const { data } = await sb.from("profiles").select("*").order("created_at");
  PROF = (data || []).map(toUser);
  STAFF()
    .filter((a) => a.r == "GV chủ nhiệm")
    .forEach((a) => {
      const x = CLASSES.find((c) => c[0] == a.c);
      if (x) x[1] = a.n;
    });
}
const SYNCED = {};
async function loadData() {
  const { data } = await sb.from("class_data").select("class,data");
  STORE = {};
  Object.keys(SYNCED).forEach((k) => delete SYNCED[k]);
  (data || []).forEach((r) => {
    STORE[r.class] = r.data;
    SYNCED[r.class] = JSON.stringify(r.data);
  });
}
// Ghi dữ liệu lớp lên Supabase (gộp các lần lưu liên tiếp)
let saveTimer = 0;
async function flush() {
  if (!U || !isStaffRole(U.r)) return;
  for (const c of Object.keys(STORE)) {
    const s = JSON.stringify(STORE[c]);
    if (s == SYNCED[c] || !myClasses().includes(c)) continue;
    if (SYNCED[c] === undefined && s == "[]") continue;
    const { error } = await sb.from("class_data").upsert({ class: c, data: STORE[c], updated_at: new Date().toISOString() });
    if (error) toast("Chưa lưu được lớp " + c + ": " + error.message);
    else SYNCED[c] = s;
  }
}
save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 600);
};
window.addEventListener("pagehide", () => flush());

// ---------- Phiên đăng nhập ----------
async function enter(uid) {
  const { data: p, error } = await sb.from("profiles").select("*").eq("id", uid).single();
  if (error || !p) return "Không tải được hồ sơ. Thử lại.";
  if (p.locked) return "Tài khoản đã bị khóa. Liên hệ nhà trường.";
  if (p.status != "approved") return regMsg(p.status);
  await loadDir();
  await loadData();
  startSession(toUser(p));
  return "";
}
async function tryLogin(u, p) {
  if (Date.now() < until) return "Nhập sai nhiều lần. Thử lại sau 30 giây.";
  u = (u || "").trim().toLowerCase();
  if (!u || !p) return "Nhập tên đăng nhập và mật khẩu";
  const { data, error } = await sb.auth.signInWithPassword({ email: u + MAIL, password: p });
  if (error) {
    if (++fails >= 5) {
      until = Date.now() + 30000;
      fails = 0;
    }
    return /invalid/i.test(error.message) ? "Sai tên đăng nhập hoặc mật khẩu" : "Lỗi: " + error.message;
  }
  const err = await enter(data.user.id);
  if (err) {
    await sb.auth.signOut();
    return err;
  }
  fails = 0;
  return "";
}
function startSession(a) {
  U = a;
  role = a.r;
  myTo = a.to != null ? a.to : 0;
  selStu = a.sid != null ? a.sid : 0;
  loadClass(isAll(role) ? CFG.home : myClasses()[0]);
  tab = R[role].t[0][0];
  V.logs.unshift(a.n + " đăng nhập (" + a.r + ")");
}
window.logout = async () => {
  await flush();
  await sb.auth.signOut();
  U = null;
  PROF = [];
  STORE = {};
  render();
};
async function boot() {
  const { data } = await sb.auth.getSession();
  if (data.session && (await enter(data.session.user.id))) await sb.auth.signOut();
  render();
}

// ---------- Màn hình đăng nhập ----------
window.doLogin = async () => {
  const b = document.getElementById("lb"),
    e = document.getElementById("lerr");
  b.disabled = true;
  e.textContent = "";
  const err = await tryLogin(document.getElementById("lu").value, document.getElementById("lp").value);
  b.disabled = false;
  if (err) e.textContent = err;
  else render();
};
function loginScreen() {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng nhập";
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + "</div>" +
    '<label>Tên đăng nhập<input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false"></label>' +
    '<label>Mật khẩu<input id="lp" type="password" autocomplete="current-password"></label>' +
    '<div id="lerr" class="lerr" role="alert"></div><button class="btn" id="lb" style="width:100%">Đăng nhập</button>' +
    '<button class="btn alt" style="width:100%;margin-top:8px" onclick="regOpen()">Đăng ký tài khoản học sinh</button>' +
    '<p class="mut" style="margin:12px 0 0">Học sinh mới tự đăng ký, giáo viên chủ nhiệm sẽ duyệt. Tài khoản giáo viên do Hiệu trưởng, Hiệu phó hoặc Admin tạo.</p></div>';
  document.getElementById("lb").onclick = doLogin;
  ["lu", "lp"].forEach((id) => (document.getElementById(id).onkeydown = (e) => { if (e.key == "Enter") doLogin(); }));
}

// ---------- Đăng ký học sinh ----------
function regScreen(done) {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng ký học sinh";
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + " · Đăng ký học sinh</div>" +
    (done
      ? '<div class="card" style="margin-top:12px"><b>Đã gửi đăng ký</b><p class="mut">Tên đăng nhập: <b>' + done +
        "</b>. Giáo viên chủ nhiệm sẽ duyệt tài khoản. Sau khi được duyệt, em đăng nhập bằng tên đăng nhập và mật khẩu vừa tạo. Phụ huynh dùng tên đăng nhập <b>ph-" + done +
        '</b> với cùng mật khẩu đó.</p></div><button class="btn" style="width:100%" onclick="regBack()">Về màn hình đăng nhập</button>'
      : '<label>Họ và tên<input id="rn" autocomplete="name"></label><label>Lớp<select id="rc">' + opt(CLASSES.map((c) => c[0]), CFG.home) + "</select></label>" +
        '<label>Ngày sinh<input id="rd" type="date"></label><label>Số điện thoại phụ huynh<input id="rp" type="tel" inputmode="numeric" autocomplete="tel"></label>' +
        '<label>Tên đăng nhập<input id="ru" autocapitalize="none" spellcheck="false" placeholder="viết thường, không dấu"></label>' +
        '<label>Mật khẩu<input id="r1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
        '<label>Nhập lại mật khẩu<input id="r2" type="password" autocomplete="new-password"></label>' +
        '<div id="rerr" class="lerr" role="alert"></div><button class="btn" id="rb" style="width:100%" onclick="doReg()">Gửi đăng ký</button>' +
        '<p class="mut" style="margin:12px 0 0">Đã có tài khoản? <a href="#" onclick="regBack();return false">Đăng nhập</a></p>') +
    "</div>";
}
window.regOpen = () => { regMode = true; render(); };
window.regBack = () => { regMode = false; render(); };
window.doReg = async () => {
  const g = (id) => document.getElementById(id).value.trim(),
    e = document.getElementById("rerr"),
    n = clean(g("rn")), c = g("rc"), d = g("rd"),
    ph = g("rp").replace(/[\s.]/g, ""), u = g("ru").toLowerCase(),
    p = document.getElementById("r1").value;
  if (n.length < 5 || n.split(" ").length < 2) return (e.textContent = "Nhập đầy đủ họ và tên");
  if (!d || d > new Date().toISOString().slice(0, 10) || d < "2005-01-01") return (e.textContent = "Ngày sinh chưa hợp lệ");
  if (!/^0\d{9}$/.test(ph)) return (e.textContent = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0");
  if (!/^[a-z0-9._-]{3,20}$/.test(u) || u.indexOf("ph-") == 0)
    return (e.textContent = "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (p != document.getElementById("r2").value) return (e.textContent = "Hai lần nhập mật khẩu chưa giống nhau");
  const b = document.getElementById("rb");
  b.disabled = true;
  e.textContent = "";
  const mk = (user) => sb.auth.signUp({ email: user + MAIL, password: p, options: { data: { username: user, name: n, class: c, dob: d, phone: ph } } });
  let r = await mk(u);
  if (r.error) {
    b.disabled = false;
    return (e.textContent = /already|registered/i.test(r.error.message) ? "Tên đăng nhập đã có người dùng" : "Không đăng ký được: " + r.error.message);
  }
  await sb.auth.signOut();
  await mk("ph-" + u);
  await sb.auth.signOut();
  regScreen(u);
};

// ---------- Gắn vào hàm vẽ giao diện ----------
const baseRender = render;
render = function () {
  if (!U) return regMode ? regScreen() : loginScreen();
  document.body.classList.remove("login");
  if (U.r == "GV bộ môn") V.sub = U.sub;
  baseRender();
  const box = document.getElementById("roles");
  box.style.background = "none";
  box.innerHTML =
    '<span style="color:#fff;font-size:13px;text-align:right"><b>' + U.n + '</b><br><span style="opacity:.75">' + U.r +
    '</span></span><button class="btn alt" style="color:#fff;border-color:#6b55c4;margin-left:10px" onclick="logout()">Đăng xuất</button>';
  const gs = document.getElementById("gs");
  if (gs && U.r == "GV bộ môn") { gs.value = U.sub; gs.disabled = true; }
};

// ---------- Menu ----------
["Hiệu trưởng", "Hiệu phó"].forEach((r) => R[r].t.push(["users", "Tài khoản"]));
["Lớp trưởng", "Lớp phó", "Cán bộ lớp", "Tổ trưởng"].forEach((r) => R[r].t.push(["me", "Hồ sơ của tôi"]));
["Hiệu trưởng", "Hiệu phó", "Quản trị viên (Admin)", "GV chủ nhiệm"].forEach((r) => R[r].t.push(["reg", "Duyệt đăng ký"]));
["GV chủ nhiệm"].forEach((r) => R[r].t.push(["users", "Tài khoản học sinh"]));
Object.keys(R).forEach((r) => R[r].t.push(["acct", "Mật khẩu của tôi"]));

// ---------- Tài khoản của tôi ----------
V.acct = () =>
  '<h2>Tài khoản của tôi</h2><div class="card"><b>' + U.n + '</b><div class="mut">Tên đăng nhập: ' + U.u + " · Vai trò: " + U.r +
  (U.c ? " · Lớp " + U.c : "") + (U.sub ? " · Môn " + U.sub + " · Các lớp: " + (U.cs || []).join(", ") : "") + "</div></div>" +
  '<div class="card" style="margin-top:12px"><b>Đổi mật khẩu</b><div class="row" style="margin-top:8px">' +
  '<input id="pw0" type="password" placeholder="Mật khẩu hiện tại" autocomplete="current-password"><input id="pw1" type="password" placeholder="Mật khẩu mới, từ 6 ký tự" autocomplete="new-password">' +
  '<input id="pw2" type="password" placeholder="Nhập lại mật khẩu mới" autocomplete="new-password"><button class="btn" onclick="changePw()">Lưu mật khẩu</button></div>' +
  '<div id="perr" class="lerr" role="alert"></div></div>';
window.changePw = async () => {
  const o = pw0.value, n = pw1.value, m = pw2.value, e = document.getElementById("perr");
  if (n.length < 6) return (e.textContent = "Mật khẩu mới cần từ 6 ký tự");
  if (n != m) return (e.textContent = "Hai lần nhập mật khẩu mới chưa giống nhau");
  const ck = await sb.auth.signInWithPassword({ email: U.u + MAIL, password: o });
  if (ck.error) return (e.textContent = "Mật khẩu hiện tại chưa đúng");
  const up = await sb.auth.updateUser({ password: n });
  if (up.error) return (e.textContent = up.error.message);
  render();
  toast("Đã đổi mật khẩu");
};

// ---------- Quản lý tài khoản ----------
V.ucl = CFG.home;
const isAdm = () => role == "Quản trị viên (Admin)";
const canManage = (a) =>
  a.u == U.u ? false : isAdm() ? true : isAll(role) ? a.r != "Hiệu trưởng" && a.r != "Hiệu phó" && a.r != "Quản trị viên (Admin)" : role == "GV chủ nhiệm" ? a.c == U.c && STUDENT_ROLES.includes(a.r) : false;
const acts = (a) =>
  '<button class="btn alt" onclick="resetPw(' + quote(a.u) + ')">Đặt lại MK</button> <button class="btn alt" onclick="lockU(' + quote(a.u) + ')">' + (a.lock ? "Mở khóa" : "Khóa") + "</button>" +
  (isStaffRole(a.r) ? ' <button class="btn alt" onclick="delStaff(' + quote(a.u) + ')">' + (V.delAsk == a.u ? "Xác nhận xóa" : "Xóa") + "</button>" : "");
V.users = () => {
  const cl = CLASSES.map((c) => c[0]);
  if (!isAll(role)) V.ucl = U.c;
  const stuRows = PUPILS().filter((s) => s.c == V.ucl);
  const staffPart = isAll(role)
    ? '<h2>Tài khoản giáo viên và lãnh đạo</h2><p class="mut">Giáo viên không tự đăng ký. Tài khoản do ' + (isAdm() ? "Admin" : "Hiệu trưởng, Hiệu phó hoặc Admin") + " tạo.</p>" +
      '<div class="card"><b>Tạo tài khoản mới</b><div class="grid" style="margin-top:8px"><label>Họ và tên<input id="an"></label><label>Tên đăng nhập<input id="au" placeholder="viết thường, không dấu" autocapitalize="none"></label>' +
      '<label>Mật khẩu ban đầu<input id="ap" value="' + DEFPW + '"></label><label>Vai trò<select id="ar">' +
      opt(isAdm() ? ["Hiệu trưởng", "Hiệu phó", "GV chủ nhiệm", "GV bộ môn"] : ["GV chủ nhiệm", "GV bộ môn"]) + "</select></label>" +
      '<label>Lớp chủ nhiệm (chỉ GVCN)<select id="ac">' + opt(cl) + '</select></label><label>Môn dạy (chỉ GV bộ môn)<select id="as">' + opt(SUBS) + "</select></label>" +
      '<label>Các lớp dạy (chỉ GV bộ môn)<select id="acs" multiple size="4">' + opt(cl) + "</select></label></div>" +
      '<div class="row" style="margin-top:8px"><button class="btn" id="ab" onclick="addStaff()">Tạo tài khoản</button><span id="aerr" class="lerr" role="alert"></span></div></div>' +
      '<div class="card wrap" style="margin-top:12px"><table><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Phụ trách</th><th>Trạng thái</th><th></th></tr>' +
      STAFF().map((a) => "<tr><td>" + a.n + "</td><td>" + a.u + "</td><td>" + a.r + "</td><td>" + (a.r == "GV chủ nhiệm" ? "Lớp " + a.c : a.r == "GV bộ môn" ? a.sub + ": " + (a.cs || []).join(", ") : "–") +
        '</td><td><span class="tag ' + (a.lock ? "t-b" : "t-ok") + '">' + (a.lock ? "Đã khóa" : "Hoạt động") + "</span></td><td>" + (canManage(a) ? acts(a) : '<span class="mut">Không có quyền</span>') + "</td></tr>").join("") + "</table></div>"
    : "";
  return (
    staffPart + '<h2 style="margin-top:22px">Tài khoản học sinh và phụ huynh</h2>' +
    (isAll(role) ? '<div class="row"><label>Lớp <select onchange="setUcl(this.value)">' + opt(cl, V.ucl) + "</select></label></div>" : '<p class="mut">Lớp ' + U.c + "</p>") +
    '<div class="card wrap"><table><tr><th>Học sinh</th><th>Tên đăng nhập HS</th><th>Tên đăng nhập PH</th><th>Trạng thái</th><th></th></tr>' +
    (stuRows.length
      ? stuRows.map((s) => {
          const ph = PROF.find((x) => x.u == "ph-" + s.u);
          return "<tr><td>" + s.n + "</td><td>" + s.u + "</td><td>ph-" + s.u + '</td><td><span class="tag ' + (s.lock ? "t-b" : s.st == "approved" ? "t-ok" : "t-w") + '">' +
            (s.lock ? "Đã khóa" : s.st == "approved" ? "Hoạt động" : s.st == "pending" ? "Chờ duyệt" : "Từ chối") + "</span></td><td>" +
            (canManage(s) ? acts(s) + (ph ? ' <button class="btn alt" onclick="resetPw(' + quote(ph.u) + ')">Đặt lại MK PH</button>' : "") : "") + "</td></tr>";
        }).join("")
      : '<tr><td colspan="5" class="mut">Lớp chưa có học sinh đăng ký.</td></tr>') +
    "</table></div>"
  );
};
const refresh = async () => { await flush(); await loadDir(); await loadData(); loadClass(CFG.cls); render(); };
window.setUcl = (c) => { V.ucl = c; render(); };
window.resetPw = async (u) => { if (await rpc("reset_password", { p_username: u, p_pw: DEFPW })) { V.logs.unshift(U.n + " đặt lại mật khẩu " + u); toast("Đã đặt lại mật khẩu về " + DEFPW); } };
window.lockU = async (u) => {
  const a = PROF.find((x) => x.u == u);
  if (!a || a.u == U.u) return toast("Không thể tự khóa tài khoản của mình");
  if (await rpc("set_locked", { p_username: u, p_locked: !a.lock })) { V.logs.unshift(U.n + (a.lock ? " mở khóa " : " khóa ") + u); await refresh(); }
};
window.delStaff = async (u) => {
  if (V.delAsk != u) { V.delAsk = u; render(); return toast("Bấm lần nữa để xác nhận xóa"); }
  V.delAsk = null;
  if (await rpc("delete_account", { p_username: u })) { V.logs.unshift(U.n + " xóa tài khoản " + u); await refresh(); toast("Đã xóa tài khoản"); } else render();
};
window.addStaff = async () => {
  const g = (id) => document.getElementById(id), e = g("aerr");
  const n = clean(g("an").value), u = g("au").value.trim().toLowerCase(), p = g("ap").value, r = g("ar").value;
  if (!n) return (e.textContent = "Nhập họ và tên");
  if (!/^[a-z0-9._-]{3,20}$/.test(u) || u.indexOf("ph-") == 0) return (e.textContent = "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  const cs = Array.from(g("acs").selectedOptions).map((o) => o.value);
  if (r == "GV bộ môn" && !cs.length) return (e.textContent = "Chọn ít nhất một lớp mà giáo viên dạy");
  g("ab").disabled = true;
  e.textContent = "";
  const s = await sb2.auth.signUp({ email: u + MAIL, password: p, options: { data: { username: u, name: n } } });
  if (s.error) { g("ab").disabled = false; return (e.textContent = /already|registered/i.test(s.error.message) ? "Tên đăng nhập đã tồn tại" : s.error.message); }
  const ok = await rpc("make_staff", { p_username: u, p_name: n, p_role: r, p_class: g("ac").value, p_sub: g("as").value, p_classes: cs });
  if (ok) { V.logs.unshift(U.n + " tạo tài khoản " + u + " (" + r + ")"); await refresh(); toast("Đã tạo tài khoản " + u); }
  else g("ab").disabled = false;
};

// ---------- Duyệt đăng ký ----------
V.reg = () => {
  const L = PUPILS().filter((r) => (isAll(role) ? true : r.c == U.c)).sort((a, b) => (a.st == "pending" ? 0 : 1) - (b.st == "pending" ? 0 : 1) || b.t - a.t),
    np = L.filter((r) => r.st == "pending").length;
  return (
    '<h2>Duyệt đăng ký học sinh</h2><p class="mut">' + (isAll(role) ? "Tất cả các lớp" : "Lớp " + U.c) + " · " + np + " đăng ký đang chờ duyệt. Khi duyệt, học sinh được thêm vào danh sách lớp.</p>" +
    (L.length
      ? '<div class="card wrap"><table><tr><th>Họ tên</th><th>Lớp</th><th>Ngày sinh</th><th>SĐT phụ huynh</th><th>Tên đăng nhập</th><th>Trạng thái</th><th></th></tr>' +
        L.map((r) => "<tr><td>" + r.n + "</td><td>" + r.c + "</td><td>" + (r.d ? r.d.split("-").reverse().join("/") : "") + "</td><td>" + (r.ph || "") + "</td><td>" + r.u +
          '</td><td><span class="tag ' + (r.st == "approved" ? "t-ok" : r.st == "pending" ? "t-w" : "t-b") + '">' + (r.st == "approved" ? "Đã duyệt" : r.st == "pending" ? "Chờ duyệt" : "Từ chối") + "</span></td><td>" +
          (r.st == "pending" ? '<button class="btn" onclick="regOk(' + quote(r.u) + ')">Duyệt</button> <button class="btn alt" onclick="regNo(' + quote(r.u) + ')">Từ chối</button>' : "") + "</td></tr>").join("") + "</table></div>"
      : '<div class="card mut">Chưa có đăng ký nào.</div>')
  );
};
window.regOk = async (u) => {
  const r = PROF.find((x) => x.u == u);
  if (!r) return;
  const st = { ab: Array(DAYS).fill(0), sc: Object.fromEntries(SUBS.map((s) => [s, { tx: ["", "", ""], gk: "", ck: "" }])) };
  if (await rpc("approve_student", { p_username: u, p_student: st })) {
    V.logs.unshift(U.n + " duyệt đăng ký học sinh " + r.n + " (" + r.c + ")");
    await refresh();
    toast("Đã duyệt " + r.n + " vào lớp " + r.c);
  }
};
window.regNo = async (u) => {
  const r = PROF.find((x) => x.u == u);
  if (r && (await rpc("reject_student", { p_username: u }))) { V.logs.unshift(U.n + " từ chối đăng ký " + r.n); await refresh(); toast("Đã từ chối đăng ký"); }
};

// ---------- Vào ứng dụng ----------
boot();
