/* Phạm vi dữ liệu: ai thấy lớp nào, tổ nào.
   - Giáo viên, học sinh, phụ huynh, cán bộ lớp: chỉ thấy lớp của mình.
   - Hiệu trưởng, Hiệu phó, Admin: thấy tất cả các lớp và chọn lớp để xem.
   - Tổ trưởng: quản lý 1 trong 4 tổ của lớp. */
const ALLCLS = ["Hiệu trưởng", "Hiệu phó", "Quản trị viên (Admin)"];
const isAll = (r) => ALLCLS.includes(r);
let myTo = 0;
const CLSTABS = ["home", "grades", "att", "risk", "rank", "squad", "duty"];
const homeTab = ["home", "Tổng quan lớp"];
R["Hiệu trưởng"].t.splice(1, 0, homeTab);
R["Hiệu phó"].t.splice(1, 0, homeTab);
R["Quản trị viên (Admin)"].t.splice(3, 0, homeTab);
R["Tổ trưởng"] = {
  e: "a",
  d: "Quản lý 1 trong 4 tổ của lớp: điểm danh và nhắc nhở thành viên tổ mình.",
  t: [
    ["squad", "Tổ của tôi"],
    ["att", "Điểm danh tổ"],
    ["rank", "Thi đua"],
  ],
};
const canMark = (i) =>
  can("a") &&
  (role != "Tổ trưởng" || sqOf(D[i]) == myTo) &&
  (role != "GV chủ nhiệm" || !U || CFG.cls == U.c);
const markMsg = () =>
  role == "GV chủ nhiệm"
    ? "Giáo viên chủ nhiệm chỉ điểm danh lớp chủ nhiệm của mình"
    : role == "Tổ trưởng"
    ? "Tổ trưởng chỉ điểm danh thành viên tổ mình"
    : "Vai trò này chỉ được xem điểm danh";

function paintBrand() {
  document.title = CFG.appA + CFG.appB + " – Quản lý học sinh";
  document.getElementById("brand").innerHTML =
    CFG.appA +
    "<i>" +
    CFG.appB +
    "</i><small>" +
    CFG.school +
    " · " +
    (isAll(role)
      ? "Toàn trường, " + CLASSES.length + " lớp"
      : "Lớp " + CFG.cls) +
    " · " +
    CFG.term +
    "</small>";
}
window.pickCls = (c) => {
  loadClass(c);
  selStu = 0;
  render();
};
window.pickTo = (t) => {
  myTo = t;
  render();
};
window.openCls = (c) => {
  loadClass(c);
  selStu = 0;
  tab = "home";
  render();
};

const clsBar = () =>
  '<div class="row"><label>Lớp <select onchange="pickCls(this.value)">' +
  CLASSES.filter((c) => myClasses().includes(c[0]))
    .map(
      (c) =>
        "<option" +
        (c[0] == CFG.cls ? " selected" : "") +
        ">" +
        c[0] +
        "</option>",
    )
    .join("") +
  '</select></label><span class="mut">GVCN: ' +
  (CFG.gvcn || "chưa phân công") +
  "</span></div>";
const toBar = () =>
  '<div class="row"><label>Bạn là tổ trưởng tổ <select onchange="pickTo(+this.value)">' +
  [0, 1, 2, 3]
    .map(
      (t) =>
        '<option value="' +
        t +
        '"' +
        (t == myTo ? " selected" : "") +
        ">" +
        (t + 1) +
        " – " +
        D[t].name +
        "</option>",
    )
    .join("") +
  "</select></label></div>";

// Màn hình 4 tổ trong 1 lớp, mỗi tổ có 1 tổ trưởng (★)
V.squad = () =>
  "<h2>Bốn tổ học tập lớp " +
  CFG.cls +
  '</h2><div class="grid">' +
  [0, 1, 2, 3]
    .map((t) => {
      const m = D.filter((s) => sqOf(s) == t);
      if (!m.length)
        return '<div class="card"><b>Tổ ' + (t + 1) + '</b><div class="mut">Chưa có thành viên</div></div>';
      const a = m.reduce((x, s) => x + gpa(s), 0) / m.length,
        ab = m.reduce((x, s) => x + absN(s), 0),
        mine = role == "Tổ trưởng" && t == myTo;
      return (
        '<div class="card" style="' +
        (mine ? "border:2px solid var(--y)" : "") +
        '"><b>Tổ ' +
        (t + 1) +
        "</b>" +
        (mine ? ' <span class="tag t-w">Tổ của bạn</span>' : "") +
        '<div class="mut">Tổ trưởng: ' +
        leaderOf(t, m).name +
        '</div><div class="big">' +
        a.toFixed(2) +
        '</div><div class="mut">Điểm TB tổ · vắng không phép: ' +
        ab +
        "</div>" +
        m
          .map(
            (s) =>
              "<div>" +
              (s === leaderOf(t, m) ? "★ " : "") +
              s.name +
              ' <span class="mut">' +
              gpa(s).toFixed(1) +
              "</span>" +
              (canAssign()
                ? ' <select aria-label="Chuyển tổ ' + s.name + '" onchange="setSquad(' + s.id + ',+this.value)">' +
                  [0, 1, 2, 3].map((k) => '<option value="' + k + '"' + (k == t ? " selected" : "") + ">Tổ " + (k + 1) + "</option>").join("") +
                  "</select>"
                : "") +
              "</div>",
          )
          .join("") +
        '<div class="row" style="margin-top:8px"><button class="btn alt" onclick="toast(\'Đã nhắc nhở Tổ ' +
        (t + 1) +
        "')\">Nhắc nhở tổ</button></div></div>"
      );
    })
    .join("") +
  "</div>";

// Màn hình toàn trường: danh sách tất cả các lớp (Hiệu trưởng, Hiệu phó, Admin)
V.school = () => {
  const mine = myClasses();
  const L = CLASSES.filter((c) => mine.includes(c[0])).map(([c, g, , cp, lv]) => {
    const ci = CLASSES.findIndex((x) => x[0] == c);
    if (!STORE[c]) STORE[c] = initClass(ci);
    const d = STORE[c];
    return {
      c,
      g: g || "Chưa phân công",
      cp,
      lv,
      n: d.length,
      av: d.length ? d.reduce((a, s) => a + gpa(s), 0) / d.length : 0,
      att: d.length ? attRate(d) : 100,
      rk: d.filter((s) => risk(s).score >= 50).length,
    };
  }).sort((a, b) => (a.cp || "").localeCompare(b.cp || "") || a.lv - b.lv || a.c.localeCompare(b.c));
  const tot = L.reduce((a, c) => a + c.n, 0),
    avg = tot ? L.reduce((a, c) => a + c.av * c.n, 0) / tot : 0;
  if (!L.length)
    return '<h2>Toàn trường</h2><div class="card mut">Trường chưa có lớp nào. Vào tab "Cơ cấu trường" để tạo phân hiệu và lớp.</div>';
  return (
    "<h2>" + CFG.school + ": " + L.length +
    ' lớp</h2><div class="grid">' +
    '<div class="card"><div class="mut">Tổng học sinh</div><div class="big">' + tot + "</div></div>" +
    '<div class="card"><div class="mut">Điểm TB</div><div class="big">' + avg.toFixed(2) + "</div></div>" +
    '<div class="card"><div class="mut">Học sinh nguy cơ cao</div><div class="big" style="color:var(--r)">' +
    L.reduce((a, c) => a + c.rk, 0) + "</div></div></div>" +
    '<div class="card wrap" style="margin-top:12px"><table><tr><th>Phân hiệu</th><th>Khối</th><th>Lớp</th><th>GVCN</th><th>Sĩ số</th><th>Điểm TB</th><th>Chuyên cần tháng này</th><th>Nguy cơ cao</th><th></th></tr>' +
    L.map(
      (c) =>
        "<tr><td>" + c.cp + "</td><td>" + c.lv + "</td><td><b>" + c.c + "</b></td><td>" + c.g + "</td><td>" + c.n + "</td><td>" +
        c.av.toFixed(2) + "</td><td>" + c.att.toFixed(0) + '%</td><td><span class="tag ' +
        (c.rk >= 3 ? "t-b" : c.rk >= 1 ? "t-w" : "t-ok") + '">' + c.rk +
        '</span></td><td><button class="btn alt" onclick="openCls(\'' + c.c + "')\">Xem lớp</button></td></tr>",
    ).join("") +
    "</table></div>"
  );
};

// Gắn thanh chọn lớp (cho lãnh đạo) và chọn tổ (cho tổ trưởng) vào các màn hình theo lớp
Object.keys(V).forEach((k) => {
  const f = V[k];
  if (typeof f != "function" || !CLSTABS.includes(k)) return;
  V[k] = function () {
    let pre = "";
    if (myClasses().length > 1) pre += clsBar();
    if (role == "Tổ trưởng" && ["squad", "att", "rank"].includes(k))
      pre += toBar();
    if (role == "Tổ trưởng" && k == "att") {
      const keep = D;
      D = D.filter((s) => sqOf(s) == myTo); // chỉ hiện thành viên tổ mình
      try {
        return pre + f();
      } finally {
        D = keep;
      }
    }
    return pre + f();
  };
});
