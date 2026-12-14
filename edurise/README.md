# EduRise – Quản lý học sinh thông minh

Bản chạy thật với Supabase: xem SETUP.md. Thư mục `supabase/` chứa schema.sql.

| File | Việc nó làm |
|---|---|
| index.html | Khung trang và thứ tự nạp các file |
| css/style.css | Màu sắc, bố cục, chế độ sáng và tối |
| js/config.js | Tên app, trường, lớp (sửa ở đây)
| js/data.js | Dữ liệu mẫu, lưu vào trình duyệt |
| js/roles.js | 11 vai trò và quyền của từng vai trò |
| js/logic.js | Công thức tính điểm, nguy cơ, huy hiệu, bản tin |
| js/views.js | Các màn hình dùng chung |
| js/admin.js | Tài khoản, phân quyền, toàn trường, nhật ký |
| js/classroom.js | Tổ học tập và ban cán sự lớp |
| js/campus.js | Phạm vi xem lớp và tổ theo vai trò, màn hình toàn trường |
| js/auth.js | Đăng nhập, đăng ký, duyệt, tài khoản và lưu dữ liệu bằng Supabase |
| js/app.js | Vẽ giao diện và gắn sự kiện |

Muốn thêm vai trò: sửa `js/roles.js`. Muốn đổi công thức điểm: sửa `js/logic.js`.

Danh sách lớp: 9A1 đến 9I1 và 8A1 đến 8I1 (18 lớp), sửa ở đầu `js/data.js`.
