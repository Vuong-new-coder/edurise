/* Lớp học: ban cán sự lớp và tổ trưởng.
   Giáo viên chủ nhiệm chọn học sinh cho từng chức vụ. Chức vụ lưu ở từng học sinh (st.duty), mỗi em giữ tối đa một chức vụ.
   Màn hình các tổ học tập (V.squad) nằm trong campus.js. */

// [tên chức vụ, nhiệm vụ, tổ (chỉ với tổ trưởng: 0 đến 3)]
const DUTIES = [
  ["Lớp trưởng", "Điều hành lớp, báo cáo sĩ số hằng ngày"],
  ["Lớp phó học tập", "Theo dõi bài tập, kiểm tra bài cũ"],
  ["Lớp phó lao động", "Phân công trực nhật, vệ sinh"],
  ["Bí thư", "Phong trào đoàn, hoạt động ngoại khóa"],
  ["Thủ quỹ", "Quản lý quỹ lớp"],
  ["Tổ trưởng tổ 1", "Quản lý tổ 1: theo dõi và nhắc nhở thành viên", 0],
  ["Tổ trưởng tổ 2", "Quản lý tổ 2: theo dõi và nhắc nhở thành viên", 1],
  ["Tổ trưởng tổ 3", "Quản lý tổ 3: theo dõi và nhắc nhở thành viên", 2],
  ["Tổ trưởng tổ 4", "Quản lý tổ 4: theo dõi và nhắc nhở thành viên", 3],
];
const canAssign = () =>
  role == "Quản trị viên (Admin)" || (role == "GV chủ nhiệm" && !!U && CFG.cls == U.c);

// Chuyển học sinh sang tổ khác (GVCN hoặc Admin). Nếu em đang là tổ trưởng thì thôi chức tổ trưởng.
window.setSquad = (i, t) => {
  if (!canAssign()) return toast("Chỉ giáo viên chủ nhiệm của lớp này được chuyển tổ");
  const st = D[+i];
  if (!st || ![0, 1, 2, 3].includes(+t)) return;
  st.sq = +t;
  if (/^Tổ trưởng tổ /.test(st.duty || "")) delete st.duty;
  save();
  render();
  toast("Đã chuyển " + st.name + " sang tổ " + (+t + 1));
};

// Em đang làm tổ trưởng của tổ t. Chưa phân công thì tạm lấy em đầu tiên của tổ.
window.leaderOf = (t, members) => members.find((s) => s.duty === "Tổ trưởng tổ " + (t + 1)) || members[0];

window.setDuty = (i, v) => {
  if (!canAssign()) return toast("Chỉ giáo viên chủ nhiệm của lớp này được phân công");
  const d = DUTIES[i],
    key = d[0];
  if (v !== "" && d[2] !== undefined && D[+v] && sqOf(D[+v]) !== d[2])
    return toast("Em này không thuộc tổ " + (d[2] + 1));
  D.forEach((s) => {
    if (s.duty == key) delete s.duty; // bỏ người đang giữ chức vụ này
  });
  if (v !== "" && D[+v]) D[+v].duty = key; // em được chọn chuyển sang chức vụ mới
  save();
  render();
  toast(v === "" ? "Đã bỏ phân công " + key : "Đã phân công " + key);
};

// Chỉ giữ chức vụ hợp lệ khi tải dữ liệu từ máy chủ (an toàn nếu logic.js chưa có hàm làm sạch)
if (typeof sanitizeStudent === "function") {
  const baseSanitize = sanitizeStudent;
  sanitizeStudent = function (st, i) {
    baseSanitize(st, i);
    if (st.duty && !DUTIES.some((d) => d[0] === st.duty)) delete st.duty;
    return st;
  };
}

// Báo cáo trong ngày (lưu tạm trong phiên). Khai báo lại ở đây phòng khi admin.js không có.
if (!V.reps) V.reps = [];
if (!window.addRep)
  window.addRep = () => {
    const t = document.getElementById("rt").value.trim().replace(/[<>&"'`]/g, "");
    if (!t) return toast("Nhập nội dung báo cáo");
    V.reps.unshift(role + ": " + t);
    render();
    toast("Đã gửi báo cáo");
  };

V.duty = () => {
  const as = canAssign(),
    row = (p, i) => {
      const h = D.find((s) => s.duty == p[0]),
        pool = D.filter((s) => p[2] === undefined || sqOf(s) === p[2]);
      return (
        '<div class="rank"><b style="width:140px">' + p[0] + '</b><span style="flex:1">' +
        (as
          ? '<select aria-label="' + p[0] + '" onchange="setDuty(' + i + ',this.value)"><option value="">Chưa phân công</option>' +
            pool.map((s) => '<option value="' + s.id + '"' + (h && h.id == s.id ? " selected" : "") + ">" + s.name + "</option>").join("") +
            "</select>"
          : h
            ? h.name + tick(h)
            : p[2] !== undefined && pool[0]
              ? "Chưa phân công (tạm: " + pool[0].name + ")"
              : "Chưa phân công") +
        '<div class="mut">' + p[1] + "</div></span></div>"
      );
    },
    cab = DUTIES.map((p, i) => [p, i]);
  return (
    "<h2>Ban cán sự lớp</h2>" +
    (as ? '<p class="mut">Chọn học sinh cho từng chức vụ. Mỗi chức vụ có một em, mỗi em giữ một chức vụ. Tổ trưởng chỉ chọn trong thành viên của tổ đó.</p>' : "") +
    '<div class="card">' +
    cab.filter(([p]) => p[2] === undefined).map(([p, i]) => row(p, i)).join("") +
    '<div class="mut" style="margin:14px 0 2px"><b>Tổ trưởng</b></div>' +
    cab.filter(([p]) => p[2] !== undefined).map(([p, i]) => row(p, i)).join("") +
    '</div><div class="card" style="margin-top:12px"><b>Báo cáo trong ngày</b><div class="row" style="margin-top:8px"><input id="rt" placeholder="Ví dụ: Sĩ số 12/12, tổ 2 trực nhật xong" style="flex:1;min-width:220px"><button class="btn" onclick="addRep()">Gửi báo cáo</button></div>' +
    (V.reps.map((r) => '<div class="msg">' + r + "</div>").join("") ||
      '<div class="mut">Chưa có báo cáo hôm nay.</div>') +
    "</div>"
  );
};
