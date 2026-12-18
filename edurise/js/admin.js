/* Quản trị: ma trận phân quyền, nhật ký. (Tài khoản: auth.js. Toàn trường: campus.js. Cơ cấu trường: org.js) */
const can = (f) => R[role].e.includes(f),
  has = (r, t) => R[r].t.some((x) => x[0] == t);
V.logs = []; // nhật ký của phiên làm việc hiện tại (chưa lưu lên máy chủ)
V.reps = [];
window.addRep = () => {
  const t = document.getElementById("rt").value.trim().replace(/</g, "&lt;");
  if (!t) return toast("Nhập nội dung báo cáo");
  V.reps.unshift(role + ": " + t);
  render();
  toast("Đã gửi báo cáo");
};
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
V.log = () =>
  '<h2>Nhật ký hệ thống</h2><p class="mut">Các thao tác trong phiên làm việc này. Nhật ký chưa được lưu lên máy chủ nên sẽ mất khi tải lại trang.</p><div class="card">' +
  (V.logs.map((l) => '<div class="msg">' + l + "</div>").join("") || '<div class="mut">Chưa có thao tác nào.</div>') +
  "</div>";
