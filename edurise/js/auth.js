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
  if (u.indexOf("@") > 0) return sb.auth.signInWithPassword({ email: u, password: p }); // email thật
  const { data: em } = await sb.rpc("login_email", { p_username: u }); // tên đăng nhập -> email (cần chạy schema.sql mới)
  if (em) return sb.auth.signInWithPassword({ email: em, password: p });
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
// Kiểm tra tên đăng nhập lúc đăng ký: trả về chuỗi lỗi, hoặc "" nếu hợp lệ và còn trống
async function userCheck(u) {
  if (!/^[a-z0-9._-]{3,20}$/.test(u)) return "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -";
  if (u.indexOf("ph-") == 0) return 'Tên đăng nhập không được bắt đầu bằng "ph-"';
  const { data, error } = await sb.rpc("username_taken", { p_username: u });
  if (error) return "Chưa kiểm tra được tên đăng nhập. Hãy chạy schema.sql mới trong Supabase rồi thử lại.";
  return data ? "Tên đăng nhập đã có người dùng, hãy chọn tên khác" : "";
}
const STUDENT_ROLES = ["Học sinh", "Phụ huynh"];
const isStaffRole = (r) => !STUDENT_ROLES.includes(r);

if (!CFG.sbUrl || !CFG.sbKey || !window.supabase) {
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">Chưa cấu hình Supabase</h1><p class="mut">Mở <b>js/config.js</b>, điền <b>sbUrl</b> và <b>sbKey</b>. Xem hướng dẫn trong SETUP.md.</p></div>';
  document.body.classList.add("login");
  throw new Error("Thiếu cấu hình Supabase");
}
// Đọc phần #... của đường link trong email TRƯỚC khi Supabase xử lý và xóa nó
const HASH0 = location.hash;
let recovering = /type=recovery/.test(HASH0), // vừa bấm link "đặt lại mật khẩu" trong email
  forgotMode = false,
  staffMode = false, // đang ở màn hình giáo viên/cán bộ tự đăng ký
  staffLast = null;
const SITE = location.origin + location.pathname; // địa chỉ web, dùng làm nơi link trong email quay về
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
const sb = supabase.createClient(CFG.sbUrl, CFG.sbKey);
sb.auth.onAuthStateChange((ev) => {
  if (ev === "PASSWORD_RECOVERY") { recovering = true; if (!U) render(); }
});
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
  to: 0, // tổ của học sinh: tính từ dữ liệu lớp trong startSession
  sch: p.school_id,
  cm: p.campus_id, // phân hiệu: lãnh đạo gắn phân hiệu thì chỉ quản lý phân hiệu đó
  st: p.status,
  lock: p.locked,
  req: p.requested ? clean(p.requested) : "",
  d: p.dob,
  t: Date.parse(p.created_at),
});
const WAITROLE = "Chờ phân quyền"; // vai trò tạm của giáo viên/cán bộ mới tự đăng ký, chưa có quyền gì
const STAFF = () => PROF.filter((a) => isStaffRole(a.r) && a.r != WAITROLE);
const PENDSTAFF = () => PROF.filter((a) => a.r == WAITROLE && a.st == "pending");
const PUPILS = () => PROF.filter((a) => a.r == "Học sinh");
// ---------- Cơ cấu tổ chức: Trường -> Phân hiệu -> Khối -> Lớp (bảng schools, campuses, grades, classes) ----------
let ORG = { schools: [], campuses: [], classes: [] };
const setSchoolLabel = () => {
  CFG.school = ORG.schools.length == 1 ? ORG.schools[0].name : CFG.appA + CFG.appB;
};
async function loadOrg() {
  const q = (t, c) => sb.from(t).select(c).order("name");
  const [s, c, k] = await Promise.all([q("schools", "id,name,code"), q("campuses", "id,school_id,name"), q("classes", "id,school_id,campus_id,name,grades(level)")]);
  ORG = {
    schools: (s.data || []).map((x) => ({ ...x, name: clean(x.name) })),
    campuses: (c.data || []).map((x) => ({ ...x, name: clean(x.name) })),
    classes: (k.data || []).map((x) => ({ ...x, name: clean(x.name), level: x.grades ? x.grades.level : 0 })),
  };
  setSchoolLabel();
}
// Chọn trường đang làm việc: nạp danh sách lớp (CLASSES) của trường đó
function useSchool(id) {
  const s = ORG.schools.find((x) => x.id == id) || ORG.schools[0];
  CFG.schoolId = s ? s.id : "";
  if (s) CFG.school = s.name;
  CLASSES.length = 0;
  ORG.classes
    .filter((k) => k.school_id == CFG.schoolId)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .forEach((k) => {
      const cp = ORG.campuses.find((x) => x.id == k.campus_id);
      CLASSES.push([k.name, "", k.id, cp ? cp.name : "", k.level, k.campus_id]);
    });
  CFG.home = CLASSES.length ? CLASSES[0][0] : "";
  V.ucl = CFG.home;
}
const cmName = (id) => (ORG.campuses.find((c) => c.id == id) || { name: "?" }).name;
const classNames = (sid) => ORG.classes.filter((k) => k.school_id == sid).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map((k) => k.name);
window.pickSchool = async (id) => {
  await flush();
  useSchool(id);
  await loadDir();
  await loadData();
  loadClass(CFG.home);
  selStu = 0;
  tab = R[role].t[0][0];
  render();
};

const myClasses = () =>
  !U
    ? []
    : isAll(U.r)
      ? CLASSES.filter((c) => !U.cm || c[5] == U.cm).map((c) => c[0])
      : U.r == "GV chủ nhiệm"
        ? [U.c].concat((U.cs || []).filter((x) => x != U.c))
        : U.cs || [U.c || CFG.home];
const regMsg = (st) =>
  st == "pending"
    ? "Tài khoản đang chờ giáo viên chủ nhiệm duyệt."
    : "Đăng ký chưa được duyệt. Liên hệ giáo viên chủ nhiệm.";

async function loadDir() {
  const { data } = await sb.from("profiles").select("*").order("created_at");
  // Admin thấy mọi trường: chỉ hiện hồ sơ của trường đang chọn
  PROF = (data || []).filter((p) => p.role == "Quản trị viên (Admin)" || !CFG.schoolId || p.school_id == CFG.schoolId).map(toUser);
  CLASSES.forEach((c) => (c[1] = ""));
  STAFF()
    .filter((a) => a.r == "GV chủ nhiệm")
    .forEach((a) => {
      const x = CLASSES.find((c) => c[0] == a.c);
      if (x) x[1] = a.n;
    });
}
// Dữ liệu lớp: STORE và SYNCED khóa theo tên lớp (không trùng trong một trường), REV là số phiên bản trên máy chủ
const SYNCED = {},
  REV = {};
async function loadData() {
  STORE = {};
  Object.keys(SYNCED).forEach((k) => delete SYNCED[k]);
  Object.keys(REV).forEach((k) => delete REV[k]);
  const ids = CLASSES.map((c) => c[2]);
  if (!ids.length) return;
  const { data, error } = await sb.from("class_data").select("class_id,data,rev").in("class_id", ids);
  if (error) toast("Không tải được dữ liệu lớp: " + error.message);
  const nm = Object.fromEntries(CLASSES.map((c) => [c[2], c[0]]));
  (data || []).forEach((r) => {
    const c = nm[r.class_id];
    if (!c) return;
    // Làm sạch từng học sinh: giữ đúng kiểu dữ liệu, bỏ ký tự nguy hiểm, thêm môn còn thiếu
    STORE[c] = (Array.isArray(r.data) ? r.data : []).filter((st) => st && typeof st == "object");
    STORE[c].forEach(sanitizeStudent);
    SYNCED[c] = JSON.stringify(STORE[c]);
    REV[c] = r.rev;
  });
}
// Ghi dữ liệu lớp lên Supabase (gộp các lần lưu liên tiếp, và xếp hàng để hai lần ghi không chồng nhau).
// Mỗi lần ghi kèm số phiên bản: nếu người khác vừa sửa lớp này thì không ghi đè mà tải lại dữ liệu mới.
let saveTimer = 0,
  chain = Promise.resolve();
async function conflict(c) {
  toast("Lớp " + c + " vừa được người khác cập nhật. Đã tải lại dữ liệu mới, hãy nhập lại thay đổi vừa rồi.");
  await loadData();
  loadClass(CFG.cls);
  render();
}
async function doFlush() {
  if (!U || !isStaffRole(U.r)) return;
  for (const c of Object.keys(STORE)) {
    const s = JSON.stringify(STORE[c]),
      cl = CLASSES.find((x) => x[0] == c);
    if (!cl || s == SYNCED[c] || !myClasses().includes(c)) continue;
    if (SYNCED[c] === undefined && s == "[]") continue;
    if (REV[c] === undefined) {
      const { error } = await sb.from("class_data").insert({ class_id: cl[2], data: STORE[c] });
      if (!error) {
        SYNCED[c] = s;
        REV[c] = 0;
      } else if (error.code == "23505") await conflict(c); // lớp vừa có người tạo dữ liệu
      else toast("Chưa lưu được lớp " + c + ": " + error.message);
    } else {
      const { data, error } = await sb.from("class_data").update({ data: STORE[c] }).eq("class_id", cl[2]).eq("rev", REV[c]).select("rev");
      if (error) toast("Chưa lưu được lớp " + c + ": " + error.message);
      else if (!data || !data.length) await conflict(c);
      else {
        SYNCED[c] = s;
        REV[c] = data[0].rev;
      }
    }
  }
}
const flush = () => (chain = chain.then(doFlush).catch((e) => console.error(e)));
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
  if (p.status != "approved")
    return p.role == WAITROLE
      ? p.status == "pending" ? "Tài khoản đang chờ Admin phân quyền. Bạn đăng nhập được sau khi được duyệt." : "Đăng ký chưa được duyệt. Liên hệ quản trị viên."
      : regMsg(p.status);
  useSchool(p.school_id || CFG.schoolId);
  await loadDir();
  await loadData();
  startSession(toUser(p));
  return "";
}
async function tryLogin(u, p) {
  if (Date.now() < until) return "Nhập sai nhiều lần. Thử lại sau 30 giây.";
  u = (u || "").trim().toLowerCase();
  if (!u || !p) return "Nhập tên đăng nhập (hoặc email) và mật khẩu";
  const { data, error } = await signIn(u, p);
  if (error) {
    if (++fails >= 5) {
      until = Date.now() + 30000;
      fails = 0;
    }
    return /not confirmed/i.test(error.message) ? "Email chưa được xác nhận. Hãy mở thư xác nhận trong hộp thư của bạn." : /invalid/i.test(error.message) ? "Sai email, tên đăng nhập hoặc mật khẩu" : "Lỗi: " + error.message;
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
  V.sub = a.subs && a.subs.length ? a.subs[0] : SUBS[0];
  loadClass(myClasses()[0]);
  selStu = a.sid != null ? a.sid : 0;
  const me = a.sid != null ? D.find((s) => s.id == a.sid) : null;
  myTo = me ? sqOf(me) : 0; // tổ thật của học sinh
  tab = R[role].t[0][0];
  V.logs.unshift(a.n + " đăng nhập (" + a.r + ")");
}
window.logout = async () => {
  await flush();
  await sb.auth.signOut();
  U = null;
  PROF = [];
  STORE = {};
  Object.keys(SYNCED).forEach((k) => delete SYNCED[k]);
  Object.keys(REV).forEach((k) => delete REV[k]);
  CLASSES.length = 0;
  CFG.schoolId = "";
  loadClass("");
  setSchoolLabel();
  landMode = true;
  regMode = false;
  render();
};
async function boot() {
  try {
    await loadOrg();
    const { data } = await sb.auth.getSession();
    if (/error_code=otp_expired|error=access_denied/.test(HASH0)) {
      forgotMode = true;
      V.note = "Liên kết trong email đã hết hạn hoặc đã dùng rồi. Hãy yêu cầu thư mới.";
    }
    if (!recovering && data.session) {
      const msg = await enter(data.session.user.id);
      if (msg) {
        await sb.auth.signOut();
        if (/type=signup/.test(HASH0)) { landMode = false; V.note = "Email đã được xác nhận. " + msg; }
      }
    }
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
  let err = "";
  try {
    err = await tryLogin(document.getElementById("lu").value, document.getElementById("lp").value);
  } catch (ex) {
    console.error(ex);
    err = "Lỗi khi vào hệ thống: " + (ex.message || ex);
  }
  b.disabled = false;
  if (err) e.textContent = err;
  else render();
};
function loginScreen() {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng nhập";
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLand();return false">Quay lại trang giới thiệu</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + "</div>" +
    (V.note ? '<div class="msg" style="margin-top:12px">' + V.note + "</div>" : "") +
    '<label>Tên đăng nhập hoặc email<input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email"></label>' +
    '<label>Mật khẩu<input id="lp" type="password" autocomplete="current-password"></label>' +
    '<div id="lerr" class="lerr" role="alert"></div><button class="btn" id="lb" style="width:100%">Đăng nhập</button>' +
    '<p class="mut" style="margin:10px 0 0"><a href="#" onclick="goForgot();return false">Quên mật khẩu?</a></p>' +
    '<button class="btn alt" style="width:100%;margin-top:8px" onclick="regOpen()">Đăng ký tài khoản học sinh</button>' +
    '<button class="btn alt" style="width:100%;margin-top:8px" onclick="goStaffReg()">Đăng ký giáo viên / cán bộ</button>' +
    '<p class="mut" style="margin:12px 0 0">Học sinh tự đăng ký, giáo viên chủ nhiệm duyệt. Giáo viên và cán bộ tự đăng ký, quản trị viên sẽ phân quyền.</p></div>';
  document.getElementById("lb").onclick = doLogin;
  ["lu", "lp"].forEach((id) => (document.getElementById(id).onkeydown = (e) => { if (e.key == "Enter") doLogin(); }));
}

// ---------- Quên mật khẩu (qua email) ----------
window.goForgot = () => { staffMode = false; landMode = false; regMode = false; forgotMode = true; render(); };
function forgotScreen() {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Quên mật khẩu";
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLogin();return false">Quay lại đăng nhập</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">Quên mật khẩu</div>' +
    (V.note ? '<div class="msg" style="margin-top:12px">' + V.note + "</div>" : "") +
    '<p class="mut">Nhập email đã dùng để đăng ký. Hệ thống gửi một liên kết để bạn tự đặt mật khẩu mới.</p>' +
    '<label>Email<input id="fe" type="email" autocomplete="email" autocapitalize="none" spellcheck="false"></label>' +
    '<div id="ferr" class="lerr" role="alert"></div><div id="fok" class="msg" style="display:none"></div>' +
    '<button class="btn" id="fb" style="width:100%">Gửi liên kết đặt lại</button>' +
    '<p class="mut" style="margin:12px 0 0">Không có email, hoặc là giáo viên? Nhờ giáo viên chủ nhiệm hoặc Admin đặt lại mật khẩu giúp.</p></div>';
  V.note = "";
  document.getElementById("fb").onclick = doForgot;
  document.getElementById("fe").onkeydown = (e) => { if (e.key == "Enter") doForgot(); };
}
window.doForgot = async () => {
  const e = document.getElementById("ferr"), ok = document.getElementById("fok"), b = document.getElementById("fb"),
    em = document.getElementById("fe").value.trim().toLowerCase();
  e.textContent = "";
  if (!emailOk(em)) return (e.textContent = "Nhập email hợp lệ");
  b.disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: SITE });
  b.disabled = false;
  if (error && /rate|seconds|too many/i.test(error.message)) return (e.textContent = "Bạn vừa yêu cầu gần đây. Chờ vài phút rồi thử lại.");
  if (error) return (e.textContent = "Không gửi được thư: " + error.message);
  // Luôn báo giống nhau dù email có tồn tại hay không, để người lạ không dò được email nào đã đăng ký
  ok.style.display = "block";
  ok.textContent = "Nếu email này đã đăng ký, thư hướng dẫn sẽ đến trong vài phút. Nhớ xem cả mục Thư rác. Liên kết có hiệu lực trong 1 giờ.";
};
// Màn hình đặt mật khẩu mới (hiện sau khi bấm liên kết trong email)
function recoverScreen() {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đặt mật khẩu mới";
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">Đặt mật khẩu mới</div>' +
    '<label>Mật khẩu mới<input id="n1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
    '<label>Nhập lại mật khẩu mới<input id="n2" type="password" autocomplete="new-password"></label>' +
    '<div id="nerr" class="lerr" role="alert"></div><button class="btn" id="nb" style="width:100%">Lưu mật khẩu</button></div>';
  document.getElementById("nb").onclick = doRecover;
  document.getElementById("n2").onkeydown = (e) => { if (e.key == "Enter") doRecover(); };
}
window.doRecover = async () => {
  const e = document.getElementById("nerr"), n = document.getElementById("n1").value, m = document.getElementById("n2").value;
  if (n.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (n != m) return (e.textContent = "Hai lần nhập chưa giống nhau");
  document.getElementById("nb").disabled = true;
  const up = await sb.auth.updateUser({ password: n });
  if (up.error) {
    document.getElementById("nb").disabled = false;
    return (e.textContent = /session|missing/i.test(up.error.message) ? "Liên kết đã hết hạn. Hãy yêu cầu thư mới ở mục Quên mật khẩu." : up.error.message);
  }
  await sb.auth.signOut();
  recovering = false;
  forgotMode = false;
  landMode = false;
  history.replaceState(null, "", location.pathname);
  V.note = "Đã đặt mật khẩu mới. Hãy đăng nhập.";
  render();
};

// ---------- Đăng ký học sinh ----------
let regSch = "", regLast = null;
window.regSchool = (id) => {
  regSch = id;
  document.getElementById("rc").innerHTML = opt(classNames(id), "");
};
function regScreen(done) {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng ký học sinh";
  if (!ORG.schools.some((x) => x.id == regSch)) regSch = ORG.schools.length ? ORG.schools[0].id : "";
  const cn = classNames(regSch),
    one = ORG.schools.length == 1;
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLand();return false">Quay lại trang giới thiệu</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + " · Đăng ký học sinh</div>" +
    (done
      ? '<div class="card" style="margin-top:12px"><b>Đã gửi đăng ký</b><p class="mut">Em đăng nhập bằng tên đăng nhập <b>' + done +
        "</b> (hoặc email <b>" + regLast.em + "</b>) và mật khẩu vừa tạo. " + (regLast.need ? "Hãy mở thư xác nhận gửi đến email này trước. " : "") + "Giáo viên chủ nhiệm sẽ duyệt tài khoản, sau khi được duyệt mới đăng nhập được. " +
        (regLast.pe ? (regLast.perr ? "Chưa tạo được tài khoản phụ huynh (" + regLast.perr + "), nhờ giáo viên chủ nhiệm hỗ trợ." : "Phụ huynh đăng nhập bằng tên đăng nhập <b>ph-" + done + "</b> (hoặc email <b>" + regLast.pe + "</b>) với cùng mật khẩu đó.") : "Em chưa khai email phụ huynh nên chưa có tài khoản phụ huynh.") +
        '</p></div><button class="btn" style="width:100%" onclick="regBack()">Về màn hình đăng nhập</button>'
      : !ORG.schools.length
        ? '<div class="card" style="margin-top:12px"><p class="mut">Hệ thống chưa có trường nào. Liên hệ quản trị viên.</p></div>'
        : '<label>Họ và tên<input id="rn" autocomplete="name"></label>' +
          (one ? "" : '<label>Trường<select id="rsch" onchange="regSchool(this.value)">' + ORG.schools.map((x) => '<option value="' + x.id + '"' + (x.id == regSch ? " selected" : "") + ">" + x.name + "</option>").join("") + "</select></label>") +
          '<label>Lớp<select id="rc">' + opt(cn, "") + "</select></label>" +
          '<label>Ngày sinh (ngày / tháng / năm)<div style="display:grid;grid-template-columns:1fr 1fr 1.3fr;gap:8px">' + dobSel() + "</div></label>" +
          '<label>Tên đăng nhập<input id="ru" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="Viết thường, không dấu, ví dụ minhanh9a"></label>' +
          '<label>Email của em (dùng để lấy lại mật khẩu)<input id="re" type="email" autocomplete="email" autocapitalize="none" spellcheck="false"></label>' +
          '<label>Email của phụ huynh (không bắt buộc)<input id="rpe" type="email" autocapitalize="none" spellcheck="false"></label>' +
          '<label>Mật khẩu<input id="r1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
          '<label>Nhập lại mật khẩu<input id="r2" type="password" autocomplete="new-password"></label>' +
          '<div id="rerr" class="lerr" role="alert"></div><button class="btn" id="rb" style="width:100%" onclick="doReg()">Gửi đăng ký</button>' +
          '<p class="mut" style="margin:12px 0 0">Đã có tài khoản? <a href="#" onclick="regBack();return false">Đăng nhập</a> · Là giáo viên/cán bộ? <a href="#" onclick="goStaffReg();return false">Đăng ký tại đây</a></p>') +
    "</div>";
}
window.regOpen = () => { staffMode = false; landMode = false; forgotMode = false; regMode = true; render(); window.scrollTo(0, 0); };
window.regBack = () => { staffMode = false; landMode = false; forgotMode = false; regMode = false; render(); };
window.goLogin = () => { staffMode = false; landMode = false; forgotMode = false; regMode = false; render(); window.scrollTo(0, 0); };
window.goLand = () => { staffMode = false; landMode = true; forgotMode = false; regMode = false; render(); window.scrollTo(0, 0); };
window.doReg = async () => {
  const g = (id) => document.getElementById(id).value.trim(),
    e = document.getElementById("rerr"),
    n = clean(g("rn")), c = (document.getElementById("rc") || {}).value || "", d = dobVal(),
    u = g("ru").toLowerCase(), em = g("re").toLowerCase(), pe = g("rpe").toLowerCase(),
    p = document.getElementById("r1").value;
  if (n.length < 5 || n.split(" ").length < 2) return (e.textContent = "Nhập đầy đủ họ và tên");
  if (!c) return (e.textContent = "Trường này chưa có lớp để đăng ký. Liên hệ nhà trường.");
  if (!d || d > new Date().toISOString().slice(0, 10) || d < "2005-01-01") return (e.textContent = "Chọn đầy đủ ngày, tháng, năm sinh hợp lệ");
  const ue = await userCheck(u);
  if (ue) return (e.textContent = ue);
  if (!emailOk(em)) return (e.textContent = "Email của em chưa hợp lệ");
  if (pe && !emailOk(pe)) return (e.textContent = "Email phụ huynh chưa hợp lệ");
  if (pe && pe == em) return (e.textContent = "Email phụ huynh phải khác email của em");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (p != document.getElementById("r2").value) return (e.textContent = "Hai lần nhập mật khẩu chưa giống nhau");
  const b = document.getElementById("rb");
  b.disabled = true;
  e.textContent = "";
  const mk = (email, user) => sb.auth.signUp({ email, password: p, options: { emailRedirectTo: SITE, data: { username: user, name: n, class: c, school: regSch, dob: d } } });
  const r = await mk(em, u); // tên đăng nhập do học sinh tự chọn (đã kiểm tra còn trống ở trên)
  const dup = r.data && r.data.user && r.data.user.identities && !r.data.user.identities.length; // email đã có tài khoản
  if (r.error || dup) {
    b.disabled = false;
    return (e.textContent = dup || /already|registered/i.test(r.error.message) ? "Email này đã đăng ký. Nếu quên mật khẩu, dùng mục Quên mật khẩu." : /database|duplicate|unique/i.test(r.error.message) ? "Không tạo được tài khoản: tên đăng nhập có thể vừa bị người khác dùng. Hãy chọn tên khác." : mailErr(r.error.message));
  }
  const need = !r.data.session; // chưa có phiên nghĩa là Supabase đang yêu cầu xác nhận email
  await sb.auth.signOut();
  let perr = "";
  if (pe) {
    const q = await mk(pe, "ph-" + u);
    if (q.error) perr = /already|registered/i.test(q.error.message) ? "email này đã có tài khoản" : q.error.message;
    await sb.auth.signOut();
  }
  regLast = { em, pe, perr, need };
  regScreen(u);
};

// ---------- Giáo viên, cán bộ tự đăng ký (Admin phân quyền sau) ----------
window.goStaffReg = () => { landMode = false; forgotMode = false; regMode = false; staffMode = true; staffLast = null; render(); window.scrollTo(0, 0); };
function staffRegScreen() {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng ký giáo viên";
  if (!ORG.schools.some((x) => x.id == regSch)) regSch = ORG.schools.length ? ORG.schools[0].id : "";
  const one = ORG.schools.length == 1;
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><a href="#" class="lp-back" onclick="goLand();return false">Quay lại trang giới thiệu</a><h1 class="lt">' + CFG.appA + "<i>" + CFG.appB + '</i></h1><div class="mut">' + CFG.school + " · Đăng ký giáo viên / cán bộ</div>" +
    (staffLast
      ? '<div class="card" style="margin-top:12px"><b>Đã gửi đăng ký</b><p class="mut">Hãy đăng nhập bằng tên đăng nhập <b>' + staffLast.u + "</b> (hoặc email <b>" + staffLast.em + "</b>) và mật khẩu vừa tạo. " +
        (staffLast.need ? "Mở thư xác nhận gửi đến email này trước. " : "") +
        'Quản trị viên sẽ kiểm tra và cấp vai trò (Hiệu trưởng, Hiệu phó, GV chủ nhiệm hoặc GV bộ môn). Trước khi được duyệt, bạn chưa đăng nhập vào hệ thống được.</p></div><button class="btn" style="width:100%" onclick="regBack()">Về màn hình đăng nhập</button>'
      : !ORG.schools.length
        ? '<div class="card" style="margin-top:12px"><p class="mut">Hệ thống chưa có trường nào. Liên hệ quản trị viên.</p></div>'
        : '<label>Họ và tên<input id="sn" autocomplete="name"></label>' +
          (one ? "" : '<label>Trường<select id="ssch" onchange="regSch=this.value">' + ORG.schools.map((x) => '<option value="' + x.id + '"' + (x.id == regSch ? " selected" : "") + ">" + x.name + "</option>").join("") + "</select></label>") +
          '<label>Tên đăng nhập<input id="su" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="Viết thường, không dấu, ví dụ nguyenvana"></label>' +
          '<label>Email (dùng để lấy lại mật khẩu)<input id="se" type="email" autocomplete="email" autocapitalize="none" spellcheck="false"></label>' +
          '<label>Chức vụ, môn, lớp đề nghị (không bắt buộc)<input id="sq" maxlength="120" placeholder="Ví dụ: GV Toán, chủ nhiệm 9A1"></label>' +
          '<label>Mật khẩu<input id="s1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
          '<label>Nhập lại mật khẩu<input id="s2" type="password" autocomplete="new-password"></label>' +
          '<div id="serr" class="lerr" role="alert"></div><button class="btn" id="sb" style="width:100%" onclick="doStaffReg()">Gửi đăng ký</button>' +
          '<p class="mut" style="margin:12px 0 0">Mục đề nghị chỉ để quản trị viên tham khảo. Vai trò do quản trị viên quyết định.</p>') +
    "</div>";
}
window.doStaffReg = async () => {
  const g = (id) => document.getElementById(id).value.trim(), e = document.getElementById("serr"),
    n = clean(g("sn")), u = g("su").toLowerCase(), em = g("se").toLowerCase(), rq = clean(g("sq")).slice(0, 120), p = document.getElementById("s1").value;
  if (n.length < 5 || n.split(" ").length < 2) return (e.textContent = "Nhập đầy đủ họ và tên");
  if (!regSch) return (e.textContent = "Chưa có trường để đăng ký");
  const ue = await userCheck(u);
  if (ue) return (e.textContent = ue);
  if (!emailOk(em)) return (e.textContent = "Email chưa hợp lệ");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (p != document.getElementById("s2").value) return (e.textContent = "Hai lần nhập mật khẩu chưa giống nhau");
  const b = document.getElementById("sb");
  b.disabled = true;
  e.textContent = "";
  const r = await sb.auth.signUp({ email: em, password: p, options: { emailRedirectTo: SITE, data: { username: u, name: n, school: regSch, kind: "staff", request: rq } } });
  const dup = r.data && r.data.user && r.data.user.identities && !r.data.user.identities.length;
  if (r.error || dup) {
    b.disabled = false;
    return (e.textContent = dup || /already|registered/i.test(r.error.message) ? "Email này đã đăng ký. Nếu quên mật khẩu, dùng mục Quên mật khẩu." : /database|duplicate|unique/i.test(r.error.message) ? "Không tạo được tài khoản: tên đăng nhập có thể vừa bị người khác dùng. Hãy chọn tên khác." : mailErr(r.error.message));
  }
  const need = !r.data.session;
  await sb.auth.signOut();
  staffLast = { em, u, need };
  staffRegScreen();
};

// ---------- Admin duyệt và phân quyền nhân sự ----------
["Quản trị viên (Admin)", "Hiệu trưởng", "Hiệu phó"].forEach((r) => R[r].t.push(["staff", "Duyệt nhân sự"]));
V.staff = () => {
  const L = PENDSTAFF().filter((a) => a.sch == CFG.schoolId).sort((a, b) => b.t - a.t),
    cl = CLASSES.map((c) => c[0]),
    roles = isAdm() ? ["Hiệu trưởng", "Hiệu phó", "GV chủ nhiệm", "GV bộ môn"] : ["GV chủ nhiệm", "GV bộ môn"];
  return (
    "<h2>Duyệt nhân sự: " + CFG.school + "</h2>" +
    '<p class="mut">Giáo viên và cán bộ tự đăng ký. Chọn vai trò cho từng người rồi bấm Phân quyền. ' + L.length + " người đang chờ." +
    (isAdm() && ORG.schools.length > 1 ? " Người đăng ký ở trường khác hiện ở danh sách của trường đó (đổi trường ở góc trên)." : "") + "</p>" +
    (L.length
      ? L.map((a, i) =>
          '<div class="card" style="margin-top:12px"><b>' + a.n + '</b> <span class="mut">Đăng ký ' + new Date(a.t).toLocaleDateString("vi-VN") +
          (a.req ? " · Đề nghị: " + a.req : "") + '</span><div class="grid" style="margin-top:8px;align-items:start">' +
          '<label>Vai trò<select id="sr' + i + '">' + opt(roles) + "</select></label>" +
          (isAdm() ? '<label>Phân hiệu (chỉ Hiệu trưởng, Hiệu phó)<select id="sm' + i + '"><option value="">Cả trường</option>' + ORG.campuses.filter((c) => c.school_id == CFG.schoolId).map((c) => '<option value="' + c.id + '">' + c.name + "</option>").join("") + "</select></label>" : "") +
          '<label>Lớp chủ nhiệm (chỉ GVCN)<select id="sc' + i + '">' + opt(cl) + "</select></label>" +
          '<div class="fld"><span>Môn dạy (GV bộ môn bắt buộc)</span>' + msHtml("ss" + i, SUBS, "Không dạy môn nào") + "</div>" +
          '<div class="fld"><span>Các lớp dạy (nếu có dạy môn)</span>' + msHtml("sk" + i, cl, "Chưa chọn lớp") + "</div></div>" +
          '<div class="row" style="margin-top:8px"><button class="btn" onclick="staffOk(' + quote(a.u) + "," + i + ')">Phân quyền</button> <button class="btn alt" onclick="staffNo(' + quote(a.u) + ')">Từ chối</button><span id="se' + i + '" class="lerr" role="alert"></span></div></div>',
        ).join("")
      : '<div class="card mut" style="margin-top:12px">Chưa có ai chờ phân quyền.</div>')
  );
};
window.staffOk = async (u, i) => {
  const g = (id) => document.getElementById(id), e = g("se" + i), a = PROF.find((x) => x.u == u), r = g("sr" + i).value;
  if (!a) return;
  const subs = ["GV chủ nhiệm", "GV bộ môn"].includes(r) ? msVal("ss" + i) : [];
  let cs = msVal("sk" + i);
  e.textContent = "";
  if (r == "GV chủ nhiệm" && !g("sc" + i).value) return (e.textContent = "Trường chưa có lớp để làm chủ nhiệm");
  if (r == "GV bộ môn" && !subs.length) return (e.textContent = "Giáo viên bộ môn cần chọn ít nhất một môn dạy");
  if (subs.length && !cs.length) {
    if (r == "GV bộ môn") return (e.textContent = "Chọn ít nhất một lớp mà giáo viên dạy");
    cs = [g("sc" + i).value];
  }
  if (!confirm("Cấp vai trò " + r + " cho " + a.n + "?")) return;
  const ok = await rpc("make_staff", { p_username: u, p_name: a.n, p_role: r, p_class: g("sc" + i).value, p_sub: subs.join(","), p_classes: subs.length ? cs : [], p_school: CFG.schoolId, p_campus: g("sm" + i) && g("sm" + i).value ? g("sm" + i).value : null });
  if (ok) { V.logs.unshift(U.n + " cấp vai trò " + r + " cho " + a.n); await refresh(); toast("Đã phân quyền " + r + " cho " + a.n); }
};
window.staffNo = async (u) => {
  const a = PROF.find((x) => x.u == u);
  if (!a || !confirm("Từ chối đăng ký của " + a.n + "?")) return;
  if (await rpc("reject_staff", { p_username: u })) { V.logs.unshift(U.n + " từ chối đăng ký nhân sự " + a.n); await refresh(); toast("Đã từ chối"); }
};

// ---------- Gắn vào hàm vẽ giao diện ----------
const baseRender = render;
render = function () {
  document.body.classList.remove("land");
  if (!U) return recovering ? recoverScreen() : forgotMode ? forgotScreen() : staffMode ? staffRegScreen() : landMode ? landScreen() : regMode ? regScreen() : loginScreen();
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
  const sw =
    U.r == "Quản trị viên (Admin)" && ORG.schools.length > 1
      ? '<select aria-label="Chọn trường" onchange="pickSchool(this.value)" style="background:rgba(0,0,0,.25);color:#fff;border-color:rgba(255,255,255,.45);max-width:190px;margin-right:10px">' +
        ORG.schools.map((x) => '<option value="' + x.id + '"' + (x.id == CFG.schoolId ? " selected" : "") + ">" + x.name + "</option>").join("") + "</select>"
      : "";
  box.innerHTML =
    sw + '<span style="color:#fff;font-size:13px;text-align:right"><b>' + U.n + '</b><br><span style="opacity:.75">' + U.r +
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
  const cu = (await sb.auth.getUser()).data.user,
    ck = await sb.auth.signInWithPassword({ email: cu ? cu.email : mailOf(U.u), password: o });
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
// Xóa tài khoản học sinh: chỉ Admin và Hiệu trưởng (máy chủ kiểm tra lại trong hàm delete_student)
const canDelStudent = (a) => !!U && a.r == "Học sinh" && ["Quản trị viên (Admin)", "Hiệu trưởng"].includes(U.r) && canManage(a);
const delStuBtn = (a) => (canDelStudent(a) ? ' <button class="btn alt" onclick="delStudent(' + quote(a.u) + ')">Xóa</button>' : "");
const acts = (a) =>
  '<button class="btn alt" onclick="resetPw(' + quote(a.u) + ')">Đặt MK mới</button> <button class="btn alt" onclick="mailReset(' + quote(a.u) + ')">Gửi link qua email</button> <button class="btn alt" onclick="lockU(' + quote(a.u) + ')">' + (a.lock ? "Mở khóa" : "Khóa") + "</button>" +
  (a.r == "GV chủ nhiệm" || a.r == "GV bộ môn" ? ' <button class="btn alt" onclick="setTeach(' + quote(a.u) + ')">Phân công dạy</button>' : "") +
  (isStaffRole(a.r) ? ' <button class="btn alt" onclick="delStaff(' + quote(a.u) + ')">' + (V.delAsk == a.u ? "Xác nhận xóa" : "Xóa") + "</button>" : "");
V.users = () => {
  const cl = myClasses();
  if (!isAll(role)) V.ucl = U.c;
  else if (!cl.includes(V.ucl)) V.ucl = cl[0] || "";
  const stuRows = PUPILS().filter((s) => s.c == V.ucl);
  const staffPart = isAll(role)
    ? '<h2>Tài khoản giáo viên và lãnh đạo</h2><p class="mut">Giáo viên và cán bộ tự đăng ký ở màn hình đăng nhập, sau đó được cấp vai trò ở tab "Duyệt nhân sự" (' + PENDSTAFF().length + " người đang chờ).</p>" +
      '<div class="card wrap" style="margin-top:12px"><table><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Phụ trách</th><th>Trạng thái</th><th></th></tr>' +
      STAFF().map((a) => "<tr><td>" + a.n + "</td><td>" + a.u + "</td><td>" + a.r + "</td><td>" + (a.r == "GV chủ nhiệm" ? "Chủ nhiệm " + a.c + (a.sub ? " · dạy " + a.sub + " ở " + (a.cs || []).join(", ") : " · không dạy môn") : a.r == "GV bộ môn" ? a.sub + ": " + (a.cs || []).join(", ") : a.r == "Hiệu trưởng" || a.r == "Hiệu phó" ? (a.cm ? "Phân hiệu " + cmName(a.cm) : "Cả trường") : "–") +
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
            (canManage(s) ? acts(s) + delStuBtn(s) + (ph ? ' <button class="btn alt" onclick="resetPw(' + quote(ph.u) + ')">Đặt MK mới PH</button> <button class="btn alt" onclick="mailReset(' + quote(ph.u) + ')">Link PH</button>' : "") : "") + "</td></tr>";
        }).join("")
      : '<tr><td colspan="5" class="mut">Lớp chưa có học sinh đăng ký.</td></tr>') +
    "</table></div>"
  );
};
const refresh = async () => { await flush(); await loadDir(); await loadData(); loadClass(CFG.cls); render(); };
// Sau khi đổi cơ cấu (thêm hoặc xóa phân hiệu, lớp): tải lại cây tổ chức
const refreshOrg = async () => { await flush(); await loadOrg(); useSchool(CFG.schoolId); await loadDir(); await loadData(); loadClass(CFG.cls || CFG.home); render(); };
window.setUcl = (c) => { V.ucl = c; render(); };
// Mật khẩu không thể xem lại (Supabase chỉ lưu bản băm), nên Admin chỉ có thể đặt mật khẩu mới.
// Mỗi lần đặt là một mật khẩu ngẫu nhiên khác nhau, không dùng chung "123456" nữa.
const genPw = () => {
  const ch = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", a = new Uint32Array(10);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => ch[x % ch.length]).join("");
};
window.resetPw = async (u) => {
  const a = PROF.find((x) => x.u == u);
  if (!confirm("Đặt mật khẩu mới cho " + (a ? a.n : u) + "? Mật khẩu cũ sẽ không dùng được nữa.")) return;
  const pw = genPw();
  if (await rpc("reset_password", { p_username: u, p_pw: pw })) {
    V.logs.unshift(U.n + " đặt mật khẩu mới cho " + u);
    prompt("Mật khẩu mới của " + u + " (chỉ hiện một lần). Sao chép và gửi riêng cho người dùng, nhắc họ đổi ở mục Mật khẩu của tôi:", pw);
  }
};
// Gửi email chứa liên kết để chính người đó tự đặt mật khẩu (Admin không biết mật khẩu)
window.mailReset = async (u) => {
  const { data: em, error } = await sb.rpc("user_email", { p_username: u });
  if (error || !em) return toast(error ? error.message : "Không tìm thấy email");
  if (!confirm("Gửi liên kết đặt lại mật khẩu tới " + em + "?")) return;
  const r = await sb2.auth.resetPasswordForEmail(em, { redirectTo: SITE });
  if (r.error) return toast(/rate|seconds/i.test(r.error.message) ? "Vừa gửi gần đây, chờ vài phút rồi thử lại" : r.error.message);
  V.logs.unshift(U.n + " gửi link đặt lại mật khẩu cho " + u);
  toast("Đã gửi thư tới " + em);
};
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
window.delStudent = async (u) => {
  const a = PROF.find((x) => x.u == u);
  if (!a || !canDelStudent(a)) return toast("Chỉ Admin và Hiệu trưởng được xóa tài khoản học sinh");
  const ph = PROF.some((x) => x.u == "ph-" + u);
  if (!confirm("XÓA tài khoản học sinh " + a.n + " (lớp " + (a.c || "?") + ")?\n\n- Em bị xóa khỏi danh sách lớp, mất toàn bộ điểm, điểm danh và chức vụ của em." + (ph ? "\n- Tài khoản phụ huynh ph-" + u + " cũng bị xóa." : "") + "\n- Không khôi phục được. Nếu chỉ muốn tạm ngừng, hãy dùng nút Khóa.")) return;
  await flush(); // lưu thay đổi đang chờ của lớp trước khi máy chủ đánh số lại học sinh
  if (await rpc("delete_student", { p_username: u })) {
    V.logs.unshift(U.n + " xóa tài khoản học sinh " + a.n + " (" + a.c + ")");
    await refresh();
    toast("Đã xóa tài khoản " + a.n);
  }
};
window.addStaff = async () => {
  const g = (id) => document.getElementById(id), e = g("aerr");
  const n = clean(g("an").value), u = g("au").value.trim().toLowerCase(), p = g("ap").value, r = g("ar").value;
  if (!n) return (e.textContent = "Nhập họ và tên");
  if (!/^[a-z0-9._-]{3,20}$/.test(u) || u.indexOf("ph-") == 0) return (e.textContent = "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (!CFG.schoolId) return (e.textContent = "Chưa có trường. Tạo trường ở tab Cơ cấu trường.");
  if (r == "GV chủ nhiệm" && !g("ac").value) return (e.textContent = "Trường chưa có lớp để làm chủ nhiệm");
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
  const ok = await rpc("make_staff", { p_username: u, p_name: n, p_role: r, p_class: g("ac").value, p_sub: subs.join(","), p_classes: subs.length ? cs : [], p_school: CFG.schoolId, p_campus: g("acm") && g("acm").value ? g("acm").value : null });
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
    if (!CLASSES.length)
      return '<h2>Trường chưa có lớp</h2><div class="card"><p class="mut">Admin hoặc Hiệu trưởng tạo phân hiệu và lớp ở tab "Cơ cấu trường".</p></div>';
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
          (r.st == "pending" ? '<button class="btn" onclick="regOk(' + quote(r.u) + ')">Duyệt</button> <button class="btn alt" onclick="regNo(' + quote(r.u) + ')">Từ chối</button>' : "") + delStuBtn(r) + "</td></tr>").join("") + "</table></div>"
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
