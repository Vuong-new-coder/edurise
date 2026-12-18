/* CẤU HÌNH: đổi tên ứng dụng, trường, lớp ở đây, các nơi khác tự cập nhật */
const CFG = {
  appA: "Edu", // phần đầu của tên ứng dụng
  appB: "Rise", // phần sau, hiện màu vàng
  school: "EduRise", // tên trường đang xem (tự cập nhật từ Supabase)
  schoolId: "", // id trường đang xem (tự cập nhật)
  term: "HK1 2026–2027",
  demo: false, // hiện nút điền nhanh tài khoản demo ở màn hình đăng nhập (đặt false khi nộp chính thức)
  home: "", // lớp mặc định (tự cập nhật: lớp đầu tiên của trường)
  cls: "", // lớp đang xem (tự cập nhật)
  gvcn: "", // giáo viên chủ nhiệm lớp đang xem (tự cập nhật)
  // Email thật của bạn, dùng làm gốc cho email nội bộ của tài khoản (ví dụ "ten.ban@gmail.com"). Bắt buộc điền.
  mailBase: "HVCP012@gmail.com",
  // Supabase: dán URL và khóa "anon public" của dự án vào đây (xem SETUP.md)
  sbUrl: "https://fqudotycznsfcjymgemr.supabase.co",
  sbKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxdWRvdHljem5zZmNqeW1nZW1yIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzA5NTQsImV4cCI6MjExMjgwNjk1NH0.w_1Jc_8q7uRL6__2u0nTpzAA6mk5szfZyOVb3lsfE1k",
};
