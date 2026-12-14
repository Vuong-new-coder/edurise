/* Đăng ký tài khoản học sinh.
   Học sinh tự đăng ký -> trạng thái "Chờ duyệt" -> GV chủ nhiệm (hoặc Hiệu trưởng, Hiệu phó, Admin) duyệt.
   Khi duyệt, học sinh được thêm vào danh sách lớp và đăng nhập được. Phụ huynh dùng ph-<tên đăng nhập>.
   Bản demo: dữ liệu lưu trên trình duyệt, hệ thống thật cần máy chủ. */
let REG = [];
try {
  REG = JSON.parse(localStorage.getItem("edurise_reg1")) || [];
} catch (e) {}
const saveReg = () => {
  try {
    localStorage.setItem("edurise_reg1", JSON.stringify(REG));
  } catch (e) {}
};
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
let regMode = false;

// Tìm tài khoản đã đăng ký (học sinh hoặc phụ huynh), dùng trong findUser
function regUser(u) {
  const par = u.indexOf("ph-") == 0,
    r = REG.find((x) => x.u == (par ? u.slice(3) : u));
  if (!r) return null;
  return {
    u,
    c: r.c,
    sid: r.sid,
    to: r.sid != null ? r.sid % 4 : 0,
    n: (par ? "Phụ huynh em " : "") + r.n,
    r: par ? "Phụ huynh" : "Học sinh",
    st: r.st,
  };
}
const regMsg = (st) =>
  st == "pending"
    ? "Tài khoản đang chờ giáo viên chủ nhiệm duyệt."
    : st == "rejected"
      ? "Đăng ký chưa được duyệt. Liên hệ giáo viên chủ nhiệm."
      : "";

// ---------- Màn hình đăng ký ----------
function regScreen(done) {
  document.body.classList.add("login");
  document.title = CFG.appA + CFG.appB + " – Đăng ký học sinh";
  const cl = CLASSES.map((c) => c[0]);
  document.getElementById("app").innerHTML =
    '<div class="loginbox card"><h1 class="lt">' +
    CFG.appA +
    "<i>" +
    CFG.appB +
    '</i></h1><div class="mut">' +
    CFG.school +
    " · Đăng ký học sinh</div>" +
    (done
      ? '<div class="card" style="margin-top:12px"><b>Đã gửi đăng ký</b><p class="mut">Tên đăng nhập: <b>' +
        done +
        "</b>. Giáo viên chủ nhiệm sẽ duyệt tài khoản. Sau khi được duyệt, em đăng nhập bằng tên đăng nhập và mật khẩu vừa tạo. Phụ huynh dùng tên đăng nhập <b>ph-" +
        done +
        "</b> với mật khẩu " +
        DEFPW +
        '.</p></div><button class="btn" style="width:100%" onclick="regBack()">Về màn hình đăng nhập</button>'
      : '<label>Họ và tên<input id="rn" autocomplete="name"></label>' +
        '<label>Lớp<select id="rc">' +
        opt(cl, CFG.home) +
        "</select></label>" +
        '<label>Ngày sinh<input id="rd" type="date"></label>' +
        '<label>Số điện thoại phụ huynh<input id="rp" type="tel" inputmode="numeric" autocomplete="tel"></label>' +
        '<label>Tên đăng nhập<input id="ru" autocapitalize="none" spellcheck="false" placeholder="viết thường, không dấu"></label>' +
        '<label>Mật khẩu<input id="r1" type="password" autocomplete="new-password" placeholder="Từ 6 ký tự"></label>' +
        '<label>Nhập lại mật khẩu<input id="r2" type="password" autocomplete="new-password"></label>' +
        '<div id="rerr" class="lerr" role="alert"></div><button class="btn" style="width:100%" onclick="doReg()">Gửi đăng ký</button>' +
        '<p class="mut" style="margin:12px 0 0">Đã có tài khoản? <a href="#" onclick="regBack();return false">Đăng nhập</a></p>') +
    "</div>";
}
window.regOpen = () => {
  regMode = true;
  render();
};
window.regBack = () => {
  regMode = false;
  render();
};
window.doReg = () => {
  const g = (id) => document.getElementById(id).value.trim(),
    e = document.getElementById("rerr");
  const n = esc(g("rn").replace(/\s+/g, " ")),
    c = g("rc"),
    d = g("rd"),
    ph = g("rp").replace(/[\s.]/g, ""),
    u = g("ru").toLowerCase(),
    p = document.getElementById("r1").value;
  if (n.length < 5 || n.split(" ").length < 2)
    return (e.textContent = "Nhập đầy đủ họ và tên");
  if (!d || d > new Date().toISOString().slice(0, 10) || d < "2005-01-01")
    return (e.textContent = "Ngày sinh chưa hợp lệ");
  if (!/^0\d{9}$/.test(ph))
    return (e.textContent = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0");
  if (!/^[a-z0-9._-]{3,20}$/.test(u))
    return (e.textContent =
      "Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số, dấu . _ -");
  if (findUser(u) || findUser("ph-" + u) || u.indexOf("ph-") == 0)
    return (e.textContent = "Tên đăng nhập đã có người dùng");
  if (p.length < 6) return (e.textContent = "Mật khẩu cần từ 6 ký tự");
  if (p != document.getElementById("r2").value)
    return (e.textContent = "Hai lần nhập mật khẩu chưa giống nhau");
  if (
    REG.some(
      (x) => x.c == c && x.n.toLowerCase() == n.toLowerCase() && x.d == d,
    )
  )
    return (e.textContent = "Học sinh này đã đăng ký rồi");
  REG.push({ u, n, c, d, ph, st: "pending", t: Date.now() });
  PWS[u] = hp(u, p);
  saveReg();
  saveAcc();
  regScreen(u);
};

// ---------- Duyệt đăng ký (GVCN, Hiệu trưởng, Hiệu phó, Admin) ----------
const regScope = () =>
  REG.filter((r) => (isAll(role) ? true : r.c == U.c)).sort(
    (a, b) => (a.st == "pending" ? 0 : 1) - (b.st == "pending" ? 0 : 1) || b.t - a.t,
  );
V.reg = () => {
  const L = regScope(),
    np = L.filter((r) => r.st == "pending").length;
  return (
    "<h2>Duyệt đăng ký học sinh</h2><p class=\"mut\">" +
    (isAll(role) ? "Tất cả các lớp" : "Lớp " + U.c) +
    " · " +
    np +
    " đăng ký đang chờ duyệt. Khi duyệt, học sinh được thêm vào danh sách lớp.</p>" +
    (L.length
      ? '<div class="card wrap"><table><tr><th>Họ tên</th><th>Lớp</th><th>Ngày sinh</th><th>SĐT phụ huynh</th><th>Tên đăng nhập</th><th>Trạng thái</th><th></th></tr>' +
        L.map(
          (r) =>
            "<tr><td>" +
            r.n +
            "</td><td>" +
            r.c +
            "</td><td>" +
            r.d.split("-").reverse().join("/") +
            "</td><td>" +
            r.ph +
            "</td><td>" +
            r.u +
            '</td><td><span class="tag ' +
            (r.st == "approved" ? "t-ok" : r.st == "pending" ? "t-w" : "t-b") +
            '">' +
            (r.st == "approved"
              ? "Đã duyệt"
              : r.st == "pending"
                ? "Chờ duyệt"
                : "Từ chối") +
            "</span></td><td>" +
            (r.st == "pending"
              ? '<button class="btn" onclick="regOk(' +
                quote(r.u) +
                ')">Duyệt</button> <button class="btn alt" onclick="regNo(' +
                quote(r.u) +
                ')">Từ chối</button>'
              : "") +
            "</td></tr>",
        ).join("") +
        "</table></div>"
      : '<div class="card mut">Chưa có đăng ký nào.</div>')
  );
};
window.regOk = (u) => {
  const r = REG.find((x) => x.u == u);
  if (!r || r.st != "pending") return;
  const prev = CFG.cls;
  loadClass(r.c);
  if (D.length >= 50) {
    loadClass(prev);
    return toast("Lớp " + r.c + " đã đủ 50 học sinh");
  }
  r.sid = D.length;
  D.push({
    id: r.sid,
    name: r.n,
    sc: Object.fromEntries(
      SUBS.map((s) => [s, { tx: ["", "", ""], gk: "", ck: "" }]),
    ),
    ab: Array(DAYS).fill(0),
    xp: 0,
  });
  save();
  loadClass(prev);
  r.st = "approved";
  saveReg();
  V.logs.unshift(U.n + " duyệt đăng ký học sinh " + r.n + " (" + r.c + ")");
  render();
  toast("Đã duyệt " + r.n + " vào lớp " + r.c);
};
window.regNo = (u) => {
  const r = REG.find((x) => x.u == u);
  if (!r || r.st != "pending") return;
  r.st = "rejected";
  saveReg();
  V.logs.unshift(U.n + " từ chối đăng ký " + r.n + " (" + r.c + ")");
  render();
  toast("Đã từ chối đăng ký");
};
["Hiệu trưởng", "Hiệu phó", "Quản trị viên (Admin)", "GV chủ nhiệm"].forEach(
  (r) => R[r] && R[r].t.push(["reg", "Duyệt đăng ký"]),
);
