/* Trang giới thiệu: màn hình đầu tiên khi chưa đăng nhập. Hai nút Đăng nhập và Đăng ký ở góc trên bên phải. */
const lpIc = (d) =>
  '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
function landScreen() {
  document.body.classList.add("login", "land");
  document.title = CFG.appA + CFG.appB + " – Giới thiệu";
  const feats = [
    ["M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z", "Sổ điểm tự tính", "Nhập điểm, điểm trung bình môn tính ngay theo hệ số 1, 2, 3."],
    ["M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11", "Điểm danh một chạm", "Có mặt, vắng có phép, vắng không phép. Xem và ghi theo từng tháng."],
    ["M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01", "Cảnh báo sớm", "Chấm nguy cơ từ điểm số, xu hướng điểm và chuyên cần, kèm việc nên làm."],
    ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", "Bản tin cho phụ huynh", "Tóm tắt tình hình của con mỗi tuần, sao chép gửi được ngay."],
  ];
  const who = [
    ["Giáo viên", "Giáo viên chủ nhiệm điểm danh, duyệt học sinh mới và theo dõi cảnh báo. Giáo viên bộ môn nhập điểm môn mình dạy."],
    ["Học sinh", "Xem điểm của mình, điểm cuối kỳ cần đạt để đạt mục tiêu, bảng thi đua và tick xác nhận."],
    ["Phụ huynh", "Xem kết quả của con, đọc bản tin tuần và nhắn giáo viên chủ nhiệm."],
    ["Ban giám hiệu", "Nhìn toàn trường theo từng lớp: sĩ số, điểm trung bình, chuyên cần, học sinh nguy cơ cao."],
  ];
  const btns = '<button class="btn lp-in" onclick="goLogin()">Đăng nhập</button><button class="btn lp-up" onclick="regOpen()">Đăng ký</button>';
  document.getElementById("app").innerHTML =
    '<div class="lp"><div class="lp-bar"><div class="lp-logo">' + CFG.appA + "<i>" + CFG.appB + '</i></div><div class="lp-act">' + btns + "</div></div>" +
    '<section class="lp-hero lp-wrap"><div><h1>Quản lý học sinh, điểm số và chuyên cần trong một hệ thống.</h1>' +
    "<p>" + CFG.appA + CFG.appB + " giúp nhà trường quản lý hồ sơ học sinh, sổ điểm, điểm danh và liên lạc với phụ huynh tại một nơi.</p>" +
    '<div class="mut">' + CFG.school + " · " + CFG.term + "</div></div>" +
    '<div class="lp-demo" role="img" aria-label="Ví dụ minh họa hồ sơ học sinh và cảnh báo sớm">' +
    '<div class="card lp-st"><div class="lp-n">Nguyễn Minh Anh ' + tickSvg(3) + '</div><div class="mut">Ví dụ minh họa · không phải dữ liệu thật</div>' +
    '<div class="lp-stats"><div><b>8.6</b><span>Điểm TB</span></div><div><b>0</b><span>Vắng không phép</span></div><div><b>1</b><span>Thi đua</span></div></div>' +
    [["Toán", 9], ["Ngữ văn", 8.2], ["Tiếng Anh", 8.8]].map((m) => '<div class="rank"><span style="width:84px">' + m[0] + '</span><div class="bar"><i style="width:' + m[1] * 10 + '%;background:var(--g)"></i></div><b>' + m[1].toFixed(1) + "</b></div>").join("") + "</div>" +
    '<div class="card lp-warn"><span class="tag t-b">Nguy cơ cao</span> <b>Lê Quốc Hải</b><div class="mut">Điểm giảm 1.2 so với đầu kỳ. Gợi ý: gặp phụ huynh trong tuần này.</div></div></div></section>' +
    '<section class="lp-feats lp-wrap">' + feats.map((f) => "<div>" + lpIc(f[0]) + "<b>" + f[1] + "</b><span>" + f[2] + "</span></div>").join("") + "</section>" +
    '<section class="lp-wrap lp-sec"><h2>Mỗi người thấy đúng phần của mình</h2><div class="lp-who">' + who.map((w) => "<div><h3>" + w[0] + "</h3><p>" + w[1] + "</p></div>").join("") + "</div></section>" +
    '<section class="lp-wrap lp-sec"><h2>Em chăm chỉ được ghi nhận</h2><p class="mut lp-lead">Tick hiện cạnh tên em trong sổ điểm, điểm danh và bảng thi đua.</p>' + tickLegend() + "</section>" +
    '<section class="lp-wrap lp-end"><h2>Bắt đầu với lớp của bạn</h2><p class="mut">Học sinh tự đăng ký, giáo viên chủ nhiệm duyệt. Giáo viên và cán bộ cũng tự đăng ký, quản trị viên phân quyền.</p><div class="lp-act">' + btns + "</div></section>" +
    '<footer class="lp-wrap lp-foot mut">' + CFG.school + " · " + CFG.term + "</footer></div>";
}
