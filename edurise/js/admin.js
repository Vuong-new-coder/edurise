/* Quản trị: tài khoản, ma trận phân quyền, toàn trường, nhật ký */
const ACC = [
  ["Admin hệ thống", "Quản trị viên (Admin)", false],
  ["Nguyễn Văn Hùng", "Hiệu trưởng", false],
  ["Trần Thị Lan", "Hiệu phó", false],
  [CFG.gvcn, "GV chủ nhiệm", false],
  ["Phan Minh Tuấn", "GV bộ môn", false],
  [stuName(4, 4), "Lớp trưởng", false],
  [stuName(4, 5), "Lớp phó", false],
  [stuName(4, 6), "Cán bộ lớp", false],
  [stuName(4, 0), "Tổ trưởng", false],
  [stuName(4, 1), "Tổ trưởng", false],
  [stuName(4, 2), "Tổ trưởng", false],
  [stuName(4, 3), "Tổ trưởng", false],
  ["Phụ huynh em " + stuName(4, 0).split(" ").pop(), "Phụ huynh", false],
];
const can = (f) => R[role].e.includes(f),
  has = (r, t) => R[r].t.some((x) => x[0] == t);
V.logs = [
  "08:02 GV chủ nhiệm " + CFG.gvcn + " đăng nhập",
  "07:55 Lớp trưởng điểm danh lớp " + CFG.cls,
  "Hôm qua: GV bộ môn nhập điểm 15 phút môn Toán",
];
V.reps = [];
window.chRole = (i, v) => {
  ACC[i][1] = v;
  V.logs.unshift("Admin đổi vai trò " + ACC[i][0] + " thành " + v);
  toast("Đã đổi vai trò");
};
window.lock = (i) => {
  ACC[i][2] = !ACC[i][2];
  V.logs.unshift(
    "Admin " + (ACC[i][2] ? "khóa" : "mở khóa") + " tài khoản " + ACC[i][0],
  );
  render();
};
window.addAcc = () => {
  const n = document.getElementById("an").value.trim().replace(/</g, "&lt;");
  if (!n) return toast("Nhập họ tên trước");
  ACC.push([n, document.getElementById("ar").value, false]);
  V.logs.unshift("Admin tạo tài khoản " + n);
  render();
};
window.addRep = () => {
  const t = document.getElementById("rt").value.trim().replace(/</g, "&lt;");
  if (!t) return toast("Nhập nội dung báo cáo");
  V.reps.unshift(role + ": " + t);
  render();
  toast("Đã gửi báo cáo");
};
V.users = () =>
  '<h2>Quản lý tài khoản</h2><div class="row"><input id="an" placeholder="Họ và tên"><select id="ar">' +
  Object.keys(R)
    .map((r) => "<option>" + r + "</option>")
    .join("") +
  '</select><button class="btn" onclick="addAcc()">Tạo tài khoản</button></div><div class="card wrap"><table><tr><th>Họ tên</th><th>Vai trò</th><th>Trạng thái</th><th></th></tr>' +
  ACC.map(
    (a, i) =>
      "<tr><td>" +
      a[0] +
      '</td><td><select onchange="chRole(' +
      i +
      ',this.value)">' +
      Object.keys(R)
        .map(
          (r) =>
            "<option" + (r == a[1] ? " selected" : "") + ">" + r + "</option>",
        )
        .join("") +
      '</select></td><td><span class="tag ' +
      (a[2] ? "t-b" : "t-ok") +
      '">' +
      (a[2] ? "Đã khóa" : "Hoạt động") +
      '</span></td><td><button class="btn alt" onclick="lock(' +
      i +
      ')">' +
      (a[2] ? "Mở khóa" : "Khóa") +
      "</button></td></tr>",
  ).join("") +
  "</table></div>";
V.perm = () => {
  const F = [
    ["Xem điểm", (r) => has(r, "grades") || has(r, "me")],
    ["Sửa điểm", (r) => R[r].e.includes("g")],
    ["Xem điểm danh", (r) => has(r, "att")],
    ["Sửa điểm danh", (r) => R[r].e.includes("a")],
    ["Cảnh báo sớm", (r) => has(r, "risk")],
    ["Toàn trường", (r) => has(r, "school")],
    ["Quản lý tài khoản", (r) => has(r, "users")],
    ["Bản tin PH", (r) => has(r, "par")],
  ];
  return (
    '<h2>Ma trận phân quyền</h2><div class="card wrap"><table><tr><th>Vai trò</th>' +
    F.map((f) => "<th>" + f[0] + "</th>").join("") +
    "</tr>" +
    Object.keys(R)
      .map(
        (r) =>
          "<tr><td><b>" +
          r +
          "</b></td>" +
          F.map(
            (f) =>
              "<td>" +
              (f[1](r)
                ? '<span class="tag t-ok">Có</span>'
                : '<span class="mut">–</span>') +
              "</td>",
          ).join("") +
          "</tr>",
      )
      .join("") +
    "</table></div>"
  );
};
V.school = () => {
  const C = [
    [
      CFG.cls,
      CFG.gvcn,
      D.length,
      D.map(gpa).reduce((a, b) => a + b, 0) / D.length,
      100 - (D.reduce((a, s) => a + absN(s), 0) / (D.length * DAYS)) * 100,
      D.filter((s) => risk(s).score >= 50).length,
    ],
    ["10A2", "Ngô Văn Dũng", 41, 7.1, 97, 2],
    ["10A3", "Vũ Thị Mai", 40, 6.8, 95, 4],
    ["11A1", "Trần Văn Khoa", 39, 7.4, 98, 1],
    ["11A2", "Đinh Thị Nga", 42, 6.9, 94, 5],
    ["12A1", "Hồ Sỹ Long", 38, 7.6, 99, 1],
  ];
  const tot = C.reduce((a, c) => a + c[2], 0);
  return (
    '<h2>Toàn trường</h2><div class="grid"><div class="card"><div class="mut">Số lớp</div><div class="big">' +
    C.length +
    '</div></div><div class="card"><div class="mut">Tổng học sinh</div><div class="big">' +
    tot +
    '</div></div><div class="card"><div class="mut">Học sinh nguy cơ cao</div><div class="big" style="color:var(--r)">' +
    C.reduce((a, c) => a + c[5], 0) +
    '</div></div></div><div class="card wrap" style="margin-top:12px"><table><tr><th>Lớp</th><th>GVCN</th><th>Sĩ số</th><th>Điểm TB</th><th>Chuyên cần</th><th>Nguy cơ cao</th></tr>' +
    C.map(
      (c) =>
        "<tr><td><b>" +
        c[0] +
        "</b></td><td>" +
        c[1] +
        "</td><td>" +
        c[2] +
        "</td><td>" +
        c[3].toFixed(2) +
        "</td><td>" +
        c[4].toFixed(0) +
        '%</td><td><span class="tag ' +
        (c[5] >= 4 ? "t-b" : c[5] >= 2 ? "t-w" : "t-ok") +
        '">' +
        c[5] +
        "</span></td></tr>",
    ).join("") +
    '</table></div><p class="mut">Lớp ' +
    CFG.cls +
    " là dữ liệu thật trong hệ thống, các lớp còn lại là số liệu mẫu.</p>"
  );
};
V.log = () =>
  '<h2>Nhật ký hệ thống</h2><div class="card">' +
  V.logs.map((l) => '<div class="msg">' + l + "</div>").join("") +
  "</div>";
