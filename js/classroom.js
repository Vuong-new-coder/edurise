/* Lớp học: các tổ học tập và ban cán sự lớp */
V.squad = () =>
  '<h2>Các tổ học tập</h2><div class="grid">' +
  [0, 1, 2, 3]
    .map((t) => {
      const m = D.filter((s) => s.id % 4 == t),
        a = m.reduce((x, s) => x + gpa(s), 0) / m.length,
        ab = m.reduce((x, s) => x + absN(s), 0);
      return (
        '<div class="card"><b>Tổ ' +
        (t + 1) +
        '</b> <span class="mut">Tổ trưởng: ' +
        m[0].name +
        '</span><div class="big">' +
        a.toFixed(2) +
        '</div><div class="mut">Điểm TB tổ · vắng không phép: ' +
        ab +
        "</div>" +
        m
          .map(
            (s) =>
              "<div>" +
              s.name +
              ' <span class="mut">' +
              gpa(s).toFixed(1) +
              "</span></div>",
          )
          .join("") +
        '<div class="row" style="margin-top:8px"><button class="btn alt" onclick="toast(\'Đã nhắc nhở Tổ ' +
        (t + 1) +
        "')\">Nhắc nhở tổ</button></div></div>"
      );
    })
    .join("") +
  "</div>";
V.duty = () => {
  const P = [
    ["Lớp trưởng", 4, "Điều hành lớp, báo cáo sĩ số hằng ngày"],
    ["Lớp phó học tập", 5, "Theo dõi bài tập, kiểm tra bài cũ"],
    ["Lớp phó lao động", 6, "Phân công trực nhật, vệ sinh"],
    ["Bí thư", 7, "Phong trào đoàn, hoạt động ngoại khóa"],
    ["Thủ quỹ", 8, "Quản lý quỹ lớp"],
  ];
  return (
    '<h2>Ban cán sự lớp</h2><div class="card">' +
    P.map(
      (p) =>
        '<div class="rank"><b style="width:140px">' +
        p[0] +
        '</b><span style="flex:1">' +
        (D[p[1]] ? D[p[1]].name : "Chưa phân công") +
        '<div class="mut">' +
        p[2] +
        "</div></span></div>",
    ).join("") +
    '</div><div class="card" style="margin-top:12px"><b>Báo cáo trong ngày</b><div class="row" style="margin-top:8px"><input id="rt" placeholder="Ví dụ: Sĩ số 12/12, tổ 2 trực nhật xong" style="flex:1;min-width:220px"><button class="btn" onclick="addRep()">Gửi báo cáo</button></div>' +
    (V.reps.map((r) => '<div class="msg">' + r + "</div>").join("") ||
      '<div class="mut">Chưa có báo cáo hôm nay.</div>') +
    "</div>"
  );
};
