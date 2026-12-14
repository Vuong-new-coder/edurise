/* Dữ liệu mẫu: 18 lớp (9A1 đến 9I1, 8A1 đến 8I1), mỗi lớp 12 học sinh chia thành 4 tổ */
const SUBS = ["Toán", "Ngữ văn", "Tiếng Anh", "KHTN", "Lịch sử và Địa lí"];
const DAYS = 20;
// [tên lớp, giáo viên chủ nhiệm]
const CLASSES = [
  ["9A1", "Nguyễn Thị Lan"],
  ["9B1", "Trần Văn Hải"],
  ["9C1", "Lê Thị Hoa"],
  ["9D1", "Phạm Quốc Việt"],
  ["9E1", "Đỗ Thị Mai"],
  ["9F1", "Ngô Văn Dũng"],
  ["9G1", "Vũ Thị Hương"],
  ["9H1", "Hồ Sỹ Long"],
  ["9I1", "Bùi Thị Nga"],
  ["8A1", "Đặng Văn Thành"],
  ["8B1", "Hoàng Thị Yến"],
  ["8C1", "Lương Văn Tâm"],
  ["8D1", "Phan Thị Hạnh"],
  ["8E1", "Đinh Văn Khoa"],
  ["8F1", "Cao Thị Thu"],
  ["8G1", "Trịnh Văn Phúc"],
  ["8H1", "Mai Thị Loan"],
  ["8I1", "Tạ Văn Bình"],
];
const HO = [
  "Nguyễn",
  "Trần",
  "Lê",
  "Phạm",
  "Hoàng",
  "Đặng",
  "Vũ",
  "Bùi",
  "Đỗ",
  "Ngô",
  "Phan",
  "Lương",
];
const DEM = [
  "Minh",
  "Quốc",
  "Thu",
  "Đức",
  "Khánh",
  "Gia",
  "Ngọc",
  "Thảo",
  "Hải",
  "Mai",
  "Tuấn",
  "Bảo",
];
const TEN = [
  "Anh",
  "Bảo",
  "Hà",
  "Huy",
  "Linh",
  "Minh",
  "Nam",
  "Nhi",
  "Phong",
  "Quyên",
  "Sơn",
  "Trân",
];
const stuName = (ci, i) =>
  HO[(i + ci) % 12] +
  " " +
  DEM[(i * 5 + ci) % 12] +
  " " +
  TEN[(i * 7 + ci * 3) % 12];

let seed = 7;
const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const q = (v) => Math.round(Math.min(10, Math.max(0, v)) * 2) / 2;

// Sinh dữ liệu 12 học sinh cho lớp thứ ci. Tổ của học sinh = id % 4
function gen(ci) {
  seed = 7 + ci * 131;
  return Array.from({ length: 12 }, (_, i) => {
    const weak = i % 5 == 3 ? 1 : 0;
    const lvl = 3 + rnd() * 5.5 - weak * 1.5;
    const sc = {};
    SUBS.forEach((s) => {
      const b = lvl + (rnd() - 0.5) * 2;
      sc[s] = {
        tx: [
          q(b + (rnd() - 0.5) * 2),
          q(b + (rnd() - 0.5) * 2),
          q(b + (rnd() - 0.5) * 2 - weak),
        ],
        gk: q(b + (rnd() - 0.5)),
        ck: "",
      };
    });
    const ab = [];
    for (let d = 0; d < DAYS; d++) {
      const r = rnd();
      ab.push(r < (weak ? 0.25 : 0.05) ? 2 : r < 0.1 ? 1 : 0);
    }
    return {
      id: i,
      name: stuName(ci, i),
      sc,
      ab,
      xp: Math.round(120 + lvl * 60 + rnd() * 80),
    };
  });
}

// Có Supabase thì lớp mới bắt đầu trống, không có thì dùng dữ liệu mẫu
const initClass = (ci) => (CFG.sbUrl ? [] : gen(ci));
// Lưu trên trình duyệt, mỗi lớp một bộ dữ liệu
let STORE = {},
  D;
try {
  STORE = JSON.parse(localStorage.getItem("edurise3")) || {};
} catch (e) {
  STORE = {};
}
let save = () => {
  try {
    localStorage.setItem("edurise3", JSON.stringify(STORE));
  } catch (e) {}
};
// Chuyển sang xem một lớp: D trỏ tới dữ liệu lớp đó
function loadClass(c) {
  const ci = CLASSES.findIndex((x) => x[0] == c);
  if (!STORE[c]) STORE[c] = initClass(ci);
  D = STORE[c];
  CFG.cls = c;
  CFG.gvcn = CLASSES[ci][1];
}
loadClass(CFG.home);
