/* Cấu hình 11 vai trò: menu, quyền sửa, mô tả */
let role = "GV chủ nhiệm",
  tab = "home",
  selStu = 0;
const R = {
  "Quản trị viên (Admin)": {
    e: "ga",
    d: "Quyền cao nhất: quản lý tài khoản, phân quyền, nhật ký; xem và sửa điểm, điểm danh của mọi lớp; cảnh báo sớm và bản tin phụ huynh.",
    t: [
      ["users", "Tài khoản"],
      ["perm", "Phân quyền"],
      ["school", "Toàn trường"],
      ["grades", "Sổ điểm"],
      ["att", "Điểm danh"],
      ["risk", "Cảnh báo sớm"],
      ["par", "Bản tin PH"],
      ["log", "Nhật ký"],
    ],
  },
  "Hiệu trưởng": {
    e: "",
    d: "Xem toàn trường, điểm và cảnh báo của mọi lớp. Chỉ xem, không sửa.",
    t: [
      ["school", "Toàn trường"],
      ["grades", "Sổ điểm"],
      ["risk", "Cảnh báo sớm"],
      ["rank", "Thi đua"],
      ["perm", "Quyền hạn"],
    ],
  },
  "Hiệu phó": {
    e: "",
    d: "Giám sát chuyên môn và nề nếp. Chỉ xem, không sửa.",
    t: [
      ["school", "Toàn trường"],
      ["grades", "Sổ điểm"],
      ["att", "Điểm danh"],
      ["risk", "Cảnh báo sớm"],
      ["perm", "Quyền hạn"],
    ],
  },
  "GV chủ nhiệm": {
    e: "ga",
    d: "Quản lý lớp chủ nhiệm: điểm danh, cảnh báo, liên lạc phụ huynh. Nếu có dạy môn nào thì nhập điểm môn đó.",
    t: [
      ["home", "Tổng quan"],
      ["grades", "Sổ điểm"],
      ["att", "Điểm danh"],
      ["risk", "Cảnh báo sớm"],
      ["squad", "Tổ học tập"],
      ["duty", "Cán bộ lớp"],
      ["par", "Bản tin PH"],
      ["rank", "Thi đua"],
    ],
  },
  "GV bộ môn": {
    e: "g",
    d: "Nhập và sửa điểm môn mình dạy. Chỉ xem điểm danh.",
    t: [
      ["grades", "Sổ điểm"],
      ["home", "Tổng quan"],
      ["risk", "Cảnh báo sớm"],
    ],
  },
  "Lớp trưởng": {
    e: "a",
    d: "Điểm danh hằng ngày, báo cáo sĩ số, điều hành các tổ.",
    t: [
      ["att", "Điểm danh"],
      ["duty", "Cán bộ lớp"],
      ["squad", "Tổ học tập"],
      ["rank", "Thi đua"],
    ],
  },
  "Lớp phó": {
    e: "a",
    d: "Hỗ trợ lớp trưởng điểm danh và báo cáo học tập hoặc lao động.",
    t: [
      ["att", "Điểm danh"],
      ["duty", "Cán bộ lớp"],
      ["rank", "Thi đua"],
    ],
  },
  "Cán bộ lớp": {
    e: "",
    d: "Bí thư, thủ quỹ và các cán bộ khác: gửi báo cáo phần việc của mình.",
    t: [
      ["duty", "Cán bộ lớp"],
      ["rank", "Thi đua"],
    ],
  },
  "Tổ trưởng": {
    e: "",
    d: "Theo dõi các thành viên trong tổ và nhắc nhở tổ.",
    t: [
      ["squad", "Tổ học tập"],
      ["rank", "Thi đua"],
    ],
  },
  "Học sinh": {
    e: "",
    d: "Chỉ xem dữ liệu của chính mình.",
    t: [
      ["me", "Hồ sơ của tôi"],
      ["goal", "Mục tiêu điểm"],
      ["rank", "Thi đua"],
    ],
  },
  "Phụ huynh": {
    e: "",
    d: "Chỉ xem dữ liệu của con và nhắn giáo viên chủ nhiệm.",
    t: [
      ["par", "Bản tin tuần"],
      ["me", "Kết quả con"],
    ],
  },
};
