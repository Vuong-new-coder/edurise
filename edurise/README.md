# EduRise – Quản lý học sinh thông minh

Cấu trúc quản lý: **Trường → Phân hiệu → Khối → Lớp → Tổ → Thành viên**. Chạy trên Supabase (cơ sở dữ liệu, đăng nhập, phân quyền) và Vercel (web tĩnh). Hướng dẫn cài đặt: xem `SETUP.md`.

| File | Việc nó làm |
|---|---|
| index.html | Khung trang và thứ tự nạp các file |
| css/style.css | Màu sắc, bố cục, chế độ sáng và tối |
| js/config.js | Tên app, địa chỉ Supabase (sửa ở đây). Tên trường và danh sách lớp lấy từ Supabase |
| js/data.js | Môn học, hàm chuyển lớp, dữ liệu mẫu khi chưa có Supabase |
| js/roles.js | Các vai trò, menu và quyền của từng vai trò |
| js/logic.js | Công thức tính điểm, nguy cơ, huy hiệu, tick, bản tin, tổ của học sinh |
| js/views.js | Các màn hình dùng chung |
| js/admin.js | Ma trận phân quyền, nhật ký phiên làm việc |
| js/classroom.js | Ban cán sự lớp, chuyển tổ |
| js/campus.js | Phạm vi xem lớp theo vai trò, màn hình tổ, màn hình toàn trường |
| js/org.js | Cơ cấu trường: tạo phân hiệu, khối, lớp (Admin, Hiệu trưởng) |
| js/auth.js | Đăng nhập, đăng ký, duyệt, tài khoản, nạp cơ cấu và lưu dữ liệu lớp bằng Supabase |
| js/app.js, js/fx.js, js/landing.js | Vẽ giao diện, hiệu ứng, trang giới thiệu |
| supabase/schema.sql | **Một file SQL duy nhất** cho cài mới và nâng cấp (thay schema.sql cũ, update_gvcn.sql, 01_leaders_readonly.sql) |

## Phạm vi quyền (kiểm tra ở máy chủ bằng RLS)

| Vai trò | Thấy | Ghi |
|---|---|---|
| Admin hệ thống | Mọi trường | Mọi thứ, tạo trường |
| Hiệu trưởng | Trường của mình | Chỉ cơ cấu (phân hiệu, lớp) và tài khoản; không sửa điểm, điểm danh |
| Hiệu phó | Trường của mình, hoặc một phân hiệu nếu Admin gắn phân hiệu | Chỉ tài khoản; không sửa điểm |
| GV chủ nhiệm | Lớp chủ nhiệm và các lớp được phân công dạy | Lớp chủ nhiệm, điểm môn mình dạy |
| GV bộ môn | Các lớp được phân công | Điểm môn mình dạy |
| Học sinh, Phụ huynh | Lớp của mình | Không |

Tên lớp không trùng trong cùng một trường, nhưng hai trường có thể cùng có lớp "9A1".

Muốn thêm vai trò: sửa `js/roles.js` (giao diện) và các hàm `can_*` trong `supabase/schema.sql` (quyền thật). Muốn đổi công thức điểm: sửa `js/logic.js`.
