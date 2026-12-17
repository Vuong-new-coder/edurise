/* Đăng nhập, đăng ký, quản lý tài khoản và lưu dữ liệu bằng Supabase.
   - Tài khoản đăng nhập bằng "tên đăng nhập", bên trong là email dạng tên+tendangnhap@gmail.com (đặt ở mailBase trong config.js).
   - Quyền truy cập được kiểm tra ở máy chủ (Row Level Security trong supabase/schema.sql). */
const DEFPW = "123456";
const MAIL_OLD = "@users.edurise.app"; // kiểu cũ, chỉ còn để tài khoản đã tạo trước đó (ví dụ admin) vẫn đăng nhập được
// Email bên trong cho mỗi tên đăng nhập. Supabase từ chối tên miền không tồn tại, nên dùng email thật của bạn
// với dấu +: mailBase "abc@gmail.com" + tên đăng nhập "hvcp" -> "abc+hvcp@gmail.com" (thư vẫn về hộp thư abc@gmail.com).
const mailOf = (u) => {
  const b = String(CFG.mailBase || "").trim().toLowerCase(),
    i = b.indexOf("@");
  return i > 0 ? b.slice(0, i) + "+" + u + b.slice(i) : u + MAIL_OLD;
};
async function signIn(u, p) {
  let r = await sb.auth.signInWithPassword({ email: mailOf(u), password: p });
  if (r.error && CFG.mailBase) r = await sb.auth.signInWithPassword({ email: u + MAIL_OLD, password: p });
  return r;
}
const mailErr = (m) => (/rate limit/i.test(m) ? "Supabase đang giới hạn gửi email. Hãy tắt Confirm email trong Supabase (Authentication > Providers > Email) rồi thử lại." : /is invalid/i.test(m) ? "Email đăng nhập bị Supabase từ chối. Hãy điền mailBase (email thật của bạn) trong config.js." : "Không đăng ký được: " + m);
const pad2 = (n) => String(n).padStart(2, "0");
const clean = (s) => String(s).replace(/[<>&"'`]/g, "").replace(/\s+/g, " ").trim();
const opt = (a, sel) =>
  a.map((x) => "<option" + (x == sel ? " selected" : "") + ">" + x + "</option>").join("");
// Ngày sinh: 3 ô chọn ngày / tháng / năm, luôn hiển thị theo thứ tự dd/mm/yyyy (ô nhập ngày của trình duyệt phụ thuộc cài đặt ngôn ngữ nên không dùng)
const dobSel = () => {
  const mk = (id, ph, a) =>
      '<select id="' + id + '" aria-label="' + ph + ' sinh" style="width:100%"><option value="">' + ph + "</option>" + a.map((x) => '<option value="' + x + '">' + x + "</option>").join("") + "</select>",
    yr = new Date().getFullYear(),
    ys = Array.from({ length: yr - 9 - 2005 + 1 }, (_, i) => yr - 9 - i);
  return mk("rdd", "Ngày", Array.from({ length: 31 }, (_, i) => i + 1)) + mk("rdm", "Tháng", Array.from({ length: 12 }, (_, i) => i + 1)) + mk("rdy", "Năm", ys);
};
const dobVal = () => {
  const v = (id) => +document.getElementById(id).value,
    dd = v("rdd"), mm = v("rdm"), yy = v("rdy");
  if (!dd || !mm || !yy) return "";
  const t = new Date(yy, mm - 1, dd);
  return t.getFullYear() == yy && t.getMonth() == mm - 1 && t.getDate() == dd ? yy + "-" + pad2(mm) + "-" + pad2(dd) : "";
};
const quote = (u) => "'" + u + "'"; // tên đăng nhập chỉ gồm a-z, 0-9, . _ - nên đặt trong dấu nháy đơn là an toàn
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
  regMode = false,
  landMode = true; // true: đang ở trang giới thiệu
const toUser = (p) => ({
  u: p.username,
  n: (p.role == "Phụ huynh" ? "Phụ huynh em " : "") + clean(p.name),
  r: p.role,
  c: p.class ? clean(p.class) : undefined,
  sub: p.sub ? p.sub.split(",").map(clean).join(", ") : undefined,
  subs: p.sub ? p.sub.split(",").map(clean) : [],
  cs: p.classes ? p.classes.map(clean) : undefined,
  sid: p.sid,
  to: p.sid != null ? p.sid % 4 : 0,
  st: p.status,
  lock: p.locked,
  d: p.dob,
  t: Date.parse(p.created_at),
});
const STAFF = () => PROF.filter((a) => isStaffRole(a.r));
const PUPILS = () => PROF.filter((a) => a.r == "Học sinh");
const myClasses = () =>
  !U
    ? []
    : isAll(U.r)
      ? CLASSES.map((c) => c[0])
      : U.r == "GV chủ nhiệm"
        ? [U.c].concat((U.cs || []).filter((x) => x != U.c))
        : U.cs || [U.c || CFG.home];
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
  // Chuyển điểm danh kiểu cũ (20 ngày) sang theo tháng, trong bộ nhớ (lưu lên Supabase ở lần sửa kế tiếp)
  Object.keys(STORE).forEach((c) => {
    // Làm sạch từng học sinh: giữ đúng kiểu dữ liệu, bỏ ký tự nguy hiểm, thêm môn còn thiếu
    STORE[c] = Array.isArray(STORE[c]) ? STORE[c].filter((st) => st && typeof st == "object") : [];
    STORE[c].forEach(sanitizeStudent);
    SYNCED[c] = JSON.stringify(STORE[c]);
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
  const { data, error } = await signIn(u, p);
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
  V.sub = a.subs && a.subs.length ? a.subs[0] : SUBS[0];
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
  landMode = true;
  regMode = false;
  render();
};
async function boot() {
  try {
    const { data } = await sb.auth.getSession();
    if (data.session && (await enter(data.session.user.id))) await sb.auth.signOut();
  } catch (e) {
    // Lỗi khi khôi phục phiên đăng nhập: đăng xuất để về trang giới thiệu, không để màn hình trắng
    console.error(e);
    U = null;
    try { await sb.auth.signOut(); } catch (e2) {}
  }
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
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLand();return false">Quay lại trang giới thiệu</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + "</div>" +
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
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLand();return false">Quay lại trang giới thiệu</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + " · Đăng ký học sinh</div>" +
    (done
      ? '<div class="card" style="margin-top:12px"><b>Đã gửi đăng ký</b><p class="mut">Tên đăng nhập: <b>' + done +
        "</b>. Giáo viên chủ nhiệm sẽ duyệt tài khoản. Sau khi được duyệt, em đăng nhập bằng tên đăng nhập và mật khẩu vừa tạo. Phụ huynh dùng tên đăng nhập <b>ph-" + done +
        '</b> với cùng mật khẩu đó.</p></div><button class="btn" style="width:100%" onclick="regBack()">Về màn hình đăng nhập</button>'
      : '<label>Họ và tên<input id="rn" autocomplete="name"></label><label>Lớp<select id="rc">' + opt(CLASSES.map((c) => c[0]), CFG.home) + "</select></label>" +
        '<label>Ngày sinh (ngày / tháng / năm)<div style="display:grid;grid-template-columns:1fr 1fr 1.3fr;gap:8px">' + dobSel() + "</div></label>" +
        '<label>Tên đăng nhập<input id="ru" autocapitalize="none" spellcheck="false" placeholder="viết thường, không dấu"></label>' +
        '<label>Mật khẩu<input id="r1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
        '<label>Nhập lại mật khẩu<input id="r2" type="password" autocomplete="new-password"></label>' +
        '<div id="rerr" class="lerr" role="alert"></div><button class="btn" id="rb" style="width:100%" onclick="doReg()">Gửi đăng ký</button>' +
        '<p class="mut" style="margin:12px 0 0">Đã có tài khoản? <a href="#" onclick="regBack();return false">Đăng nhập</a></p>') +
    "</div>";
}
window.regOpen = () => { landMode = false; regMode = true; render(); window.scrollTo(0, 0); };
window.regBack = () => { landMode = false; regMode = false; render(); };
window.goLogin = () => { landMode = false; regMode = false; render(); window.scrollTo(0, 0); };
window.goLand = () => { landMode = true; regMode = false; render(); window.scrollTo(0, 0); };
window.doReg = async () => {
  const g = (id) => document.getElementById(id).value.trim(),
    e = document.getElementById("rerr"),
    n = clean(g("rn")), c = g("rc"), d = dobVal(),
    u = g("ru").toLowerCase(),
    p = document.getElementById("r1").value;
  if (n.length < 5 || n.split(" ").length < 2) return (e.textContent = "Nhập đầy đủ họ và tên");
  if (!d || d > new Date().toISOString().slice(0, 10) || d < "2005-01-01") return (e.textContent = "Chọn đầy đủ ngày, tháng, năm sinh hợp lệ");
  if (!/^[a-z0-9._-]{3,20}$/.test(u) || u.indexOf("ph-") == 0)
    return (e.textContent = "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (p != document.getElementById("r2").value) return (e.textContent = "Hai lần nhập mật khẩu chưa giống nhau");
  const b = document.getElementById("rb");
  b.disabled = true;
  e.textContent = "";
  const mk = (user) => sb.auth.signUp({ email: mailOf(user), password: p, options: { data: { username: user, name: n, class: c, dob: d } } });
  let r = await mk(u);
  if (r.error) {
    b.disabled = false;
    return (e.textContent = /already|registered/i.test(r.error.message) ? "Tên đăng nhập đã có người dùng" : mailErr(r.error.message));
  }
  await sb.auth.signOut();
  await mk("ph-" + u);
  await sb.auth.signOut();
  regScreen(u);
};

// ---------- Gắn vào hàm vẽ giao diện ----------
const baseRender = render;
render = function () {
  document.body.classList.remove("land");
  if (!U) return landMode ? landScreen() : regMode ? regScreen() : loginScreen();
  document.body.classList.remove("login");
  if (U.r == "GV bộ môn" && !U.subs.includes(V.sub)) V.sub = U.subs[0] || SUBS[0];
  try {
    baseRender();
  } catch (err) {
    // Lỗi khi vẽ một màn hình: báo rõ thay vì để giao diện nửa cũ nửa mới
    console.error(err);
    document.getElementById("app").innerHTML =
      '<div class="card"><b>Không mở được màn hình này</b><p class="mut">Có lỗi khi hiển thị dữ liệu. Hãy tải lại trang. Nếu vẫn lỗi, báo cho quản trị viên.</p></div>';
  }
  const box = document.getElementById("roles");
  box.style.background = "none";
  box.innerHTML =
    '<span style="color:#fff;font-size:13px;text-align:right"><b>' + U.n + '</b><br><span style="opacity:.75">' + U.r +
    '</span></span><button class="btn alt" style="color:#fff;border-color:rgba(255,255,255,.45);margin-left:10px" onclick="logout()">Đăng xuất</button>';
  const gs = document.getElementById("gs");
  if (gs && U.r == "GV bộ môn") Array.from(gs.options || []).forEach((o) => { if (!U.subs.includes(o.value)) o.remove(); });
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
  (U.r == "GV chủ nhiệm" ? " · Chủ nhiệm lớp " + U.c : "") + (U.r == "Học sinh" || U.r == "Phụ huynh" ? " · Lớp " + U.c : "") + (U.sub ? " · Dạy môn " + U.sub + " ở lớp " + (U.cs || []).join(", ") : U.r == "GV chủ nhiệm" ? " · Không dạy môn nào" : "") + "</div></div>" +
  '<div class="card" style="margin-top:12px"><b>Đổi mật khẩu</b><div class="row" style="margin-top:8px">' +
  '<input id="pw0" type="password" placeholder="Mật khẩu hiện tại" autocomplete="current-password"><input id="pw1" type="password" placeholder="Mật khẩu mới, từ 6 ký tự" autocomplete="new-password">' +
  '<input id="pw2" type="password" placeholder="Nhập lại mật khẩu mới" autocomplete="new-password"><button class="btn" onclick="changePw()">Lưu mật khẩu</button></div>' +
  '<div id="perr" class="lerr" role="alert"></div></div>';
window.changePw = async () => {
  const o = pw0.value, n = pw1.value, m = pw2.value, e = document.getElementById("perr");
  if (n.length < 6) return (e.textContent = "Mật khẩu mới cần từ 6 ký tự");
  if (n != m) return (e.textContent = "Hai lần nhập mật khẩu mới chưa giống nhau");
  const ck = await signIn(U.u, o);
  if (ck.error) return (e.textContent = "Mật khẩu hiện tại chưa đúng");
  const up = await sb.auth.updateUser({ password: n });
  if (up.error) return (e.textContent = up.error.message);
  render();
  toast("Đã đổi mật khẩu");
};

// ---------- Ô chọn nhiều (môn dạy, lớp dạy): có mũi tên như ô chọn lớp, bấm để mở danh sách rồi tích chọn ----------
const msHtml = (id, items, ph) =>
  '<details class="ms" id="' + id + '" data-ph="' + ph + '"><summary><span class="mt">' + ph + '</span></summary><div class="msp">' +
  items.map((x) => '<label><input type="checkbox" value="' + x + '"><span>' + x + "</span></label>").join("") + "</div></details>";
const msVal = (id) => Array.from(document.querySelectorAll("#" + id + " input:checked")).map((i) => i.value);
document.addEventListener("change", (e) => {
  const d = e.target.closest && e.target.closest(".ms");
  if (!d) return;
  const v = msVal(d.id), t = d.querySelector(".mt");
  t.textContent = v.length ? v.join(", ") : d.dataset.ph;
  t.classList.toggle("on", v.length > 0);
});
document.addEventListener("click", (e) => {
  document.querySelectorAll(".ms[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); });
});
document.addEventListener("keydown", (e) => {
  if (e.key == "Escape") document.querySelectorAll(".ms[open]").forEach((d) => d.removeAttribute("open"));
});

// ---------- Quản lý tài khoản ----------
V.ucl = CFG.home;
const isAdm = () => role == "Quản trị viên (Admin)";
const canManage = (a) =>
  a.u == U.u ? false : isAdm() ? true : isAll(role) ? a.r != "Hiệu trưởng" && a.r != "Hiệu phó" && a.r != "Quản trị viên (Admin)" : role == "GV chủ nhiệm" ? a.c == U.c && STUDENT_ROLES.includes(a.r) : false;
const acts = (a) =>
  '<button class="btn alt" onclick="resetPw(' + quote(a.u) + ')">Đặt lại MK</button> <button class="btn alt" onclick="lockU(' + quote(a.u) + ')">' + (a.lock ? "Mở khóa" : "Khóa") + "</button>" +
  (a.r == "GV chủ nhiệm" || a.r == "GV bộ môn" ? ' <button class="btn alt" onclick="setTeach(' + quote(a.u) + ')">Phân công dạy</button>' : "") +
  (isStaffRole(a.r) ? ' <button class="btn alt" onclick="delStaff(' + quote(a.u) + ')">' + (V.delAsk == a.u ? "Xác nhận xóa" : "Xóa") + "</button>" : "");
V.users = () => {
  const cl = CLASSES.map((c) => c[0]);
  if (!isAll(role)) V.ucl = U.c;
  const stuRows = PUPILS().filter((s) => s.c == V.ucl);
  const staffPart = isAll(role)
    ? '<h2>Tài khoản giáo viên và lãnh đạo</h2><p class="mut">Giáo viên không tự đăng ký. Tài khoản do ' + (isAdm() ? "Admin" : "Hiệu trưởng, Hiệu phó hoặc Admin") + " tạo.</p>" +
      '<div class="card"><b>Tạo tài khoản mới</b><div class="grid" style="margin-top:8px;align-items:start"><label>Họ và tên<input id="an"></label><label>Tên đăng nhập<input id="au" placeholder="viết thường, không dấu" autocapitalize="none"></label>' +
      '<label>Mật khẩu ban đầu<input id="ap" value="' + DEFPW + '"></label><label>Vai trò<select id="ar">' +
      opt(isAdm() ? ["Hiệu trưởng", "Hiệu phó", "GV chủ nhiệm", "GV bộ môn"] : ["GV chủ nhiệm", "GV bộ môn"]) + "</select></label>" +
      '<label>Lớp chủ nhiệm (chỉ GVCN)<select id="ac">' + opt(cl) + '</select></label><div class="fld"><span>Môn dạy (GV bộ môn bắt buộc)</span>' + msHtml("as", SUBS, "Không dạy môn nào") + "</div>" +
      '<div class="fld"><span>Các lớp dạy (nếu có dạy môn)</span>' + msHtml("acs", cl, "Chưa chọn lớp") + "</div></div>" +
      '<div class="row" style="margin-top:8px"><button class="btn" id="ab" onclick="addStaff()">Tạo tài khoản</button><span id="aerr" class="lerr" role="alert"></span></div></div>' +
      '<div class="card wrap" style="margin-top:12px"><table><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Phụ trách</th><th>Trạng thái</th><th></th></tr>' +
      STAFF().map((a) => "<tr><td>" + a.n + "</td><td>" + a.u + "</td><td>" + a.r + "</td><td>" + (a.r == "GV chủ nhiệm" ? "Chủ nhiệm " + a.c + (a.sub ? " · dạy " + a.sub + " ở " + (a.cs || []).join(", ") : " · không dạy môn") : a.r == "GV bộ môn" ? a.sub + ": " + (a.cs || []).join(", ") : "–") +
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
  const subs = ["GV chủ nhiệm", "GV bộ môn"].includes(r) ? msVal("as") : [];
  let cs = msVal("acs");
  if (r == "GV bộ môn" && !subs.length) return (e.textContent = "Giáo viên bộ môn cần chọn ít nhất một môn dạy");
  if (subs.length && !cs.length) {
    if (r == "GV bộ môn") return (e.textContent = "Chọn ít nhất một lớp mà giáo viên dạy");
    cs = [g("ac").value];
  }
  g("ab").disabled = true;
  e.textContent = "";
  const s = await sb2.auth.signUp({ email: mailOf(u), password: p, options: { data: { username: u, name: n } } });
  if (s.error) { g("ab").disabled = false; return (e.textContent = /already|registered/i.test(s.error.message) ? "Tên đăng nhập đã tồn tại" : s.error.message); }
  const ok = await rpc("make_staff", { p_username: u, p_name: n, p_role: r, p_class: g("ac").value, p_sub: subs.join(","), p_classes: subs.length ? cs : [] });
  if (ok) { V.logs.unshift(U.n + " tạo tài khoản " + u + " (" + r + ")"); await refresh(); toast("Đã tạo tài khoản " + u); }
  else g("ab").disabled = false;
};

window.setTeach = async (u) => {
  const a = PROF.find((x) => x.u == u);
  if (!a) return;
  const s = prompt("Môn dạy của " + a.n + ", cách nhau bằng dấu phẩy.\nCác môn: " + SUBS.join(", ") + "\nĐể trống nếu không dạy môn nào.", (a.subs || []).join(", "));
  if (s === null) return;
  const subs = s.split(",").map((x) => x.trim()).filter(Boolean),
    bad = subs.find((x) => !SUBS.includes(x));
  if (bad) return toast("Không có môn: " + bad);
  let cls = [];
  if (subs.length) {
    const c = prompt("Các lớp " + a.n + " dạy, cách nhau bằng dấu phẩy. Ví dụ: 9A1, 9B1", (a.cs || [a.c]).filter(Boolean).join(", "));
    if (c === null) return;
    cls = c.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
    const bc = cls.find((x) => !CLASSES.some((y) => y[0] == x));
    if (bc) return toast("Không có lớp " + bc);
    if (!cls.length) return toast("Nhập ít nhất một lớp");
  }
  if (await rpc("set_teaching", { p_username: u, p_sub: subs.join(","), p_classes: cls })) {
    V.logs.unshift(U.n + " phân công dạy cho " + a.n);
    await refresh();
    toast("Đã cập nhật phân công dạy");
  }
};

// Quyền nhập điểm: chỉ môn mình dạy, ở lớp mình dạy
window.canGrade = () =>
  !!U && (U.r == "Quản trị viên (Admin)" || (["GV chủ nhiệm", "GV bộ môn"].includes(U.r) && (U.subs || []).includes(V.sub) && (U.cs || []).includes(CFG.cls)));
const gradesBase = V.grades;
V.grades = function () {
  let n = "";
  if (U && ["GV chủ nhiệm", "GV bộ môn"].includes(U.r) && !canGrade())
    n = '<div class="msg">' + (!(U.subs || []).length ? "Bạn không dạy môn nào nên chỉ xem sổ điểm." : "Môn này bạn chỉ xem. Bạn nhập điểm môn " + U.sub + " ở lớp " + (U.cs || []).join(", ") + ".") + "</div>";
  return n + gradesBase();
};

// Lớp chưa có học sinh: hiện hướng dẫn thay vì lỗi
["home", "squad", "duty", "par", "rank", "me", "goal"].forEach((k) => {
  const f = V[k];
  V[k] = function () {
    if (D.length) return f();
    return (
      (myClasses().length > 1 && CLSTABS.includes(k) ? clsBar() : "") +
      '<h2>Lớp ' + CFG.cls + ' chưa có học sinh</h2><div class="card"><p class="mut">Học sinh bấm "Đăng ký tài khoản học sinh" ở màn hình đăng nhập, giáo viên chủ nhiệm duyệt ở tab "Duyệt đăng ký". Sau khi được duyệt, học sinh xuất hiện ở đây.</p></div>'
    );
  };
});

// ---------- Duyệt đăng ký ----------
V.reg = () => {
  const L = PUPILS().filter((r) => (isAll(role) ? true : r.c == U.c)).sort((a, b) => (a.st == "pending" ? 0 : 1) - (b.st == "pending" ? 0 : 1) || b.t - a.t),
    np = L.filter((r) => r.st == "pending").length;
  return (
    '<h2>Duyệt đăng ký học sinh</h2><p class="mut">' + (isAll(role) ? "Tất cả các lớp" : "Lớp " + U.c) + " · " + np + " đăng ký đang chờ duyệt. Khi duyệt, học sinh được thêm vào danh sách lớp.</p>" +
    (L.length
      ? '<div class="card wrap"><table><tr><th>Họ tên</th><th>Lớp</th><th>Ngày sinh</th><th>Tên đăng nhập</th><th>Trạng thái</th><th></th></tr>' +
        L.map((r) => "<tr><td>" + r.n + "</td><td>" + r.c + "</td><td>" + (r.d ? r.d.split("-").reverse().join("/") : "") + "</td><td>" + r.u +
          '</td><td><span class="tag ' + (r.st == "approved" ? "t-ok" : r.st == "pending" ? "t-w" : "t-b") + '">' + (r.st == "approved" ? "Đã duyệt" : r.st == "pending" ? "Chờ duyệt" : "Từ chối") + "</span></td><td>" +
          (r.st == "pending" ? '<button class="btn" onclick="regOk(' + quote(r.u) + ')">Duyệt</button> <button class="btn alt" onclick="regNo(' + quote(r.u) + ')">Từ chối</button>' : "") + "</td></tr>").join("") + "</table></div>"
      : '<div class="card mut">Chưa có đăng ký nào.</div>')
  );
};
window.regOk = async (u) => {
  const r = PROF.find((x) => x.u == u);
  if (!r) return;
  const st = { att: {}, sc: Object.fromEntries(SUBS.map((s) => [s, { tx: ["", "", ""], gk: "", ck: "" }])) };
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
