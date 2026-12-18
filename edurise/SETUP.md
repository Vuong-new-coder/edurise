# Cài đặt EduRise

## 1. Supabase (làm một lần)

1. Tạo dự án trên supabase.com. Vào Project Settings > API, chép **Project URL** và khóa **anon public** dán vào `js/config.js` (`sbUrl`, `sbKey`). **Không bao giờ** dán khóa `service_role` vào đây.
2. Authentication > Providers > Email: **tắt "Confirm email"** (nếu không, đăng ký sẽ bị giới hạn gửi thư).
3. Điền `mailBase` trong `js/config.js` bằng email thật của bạn (ví dụ `ten.ban@gmail.com`). Tài khoản học sinh được tạo dạng `ten.ban+tendangnhap@gmail.com`, thư vẫn về hộp thư của bạn.
4. Authentication > Users > Add user > Create new user: email `admin@users.edurise.app`, đặt mật khẩu, tích **Auto Confirm User**.
5. SQL Editor > New query: dán toàn bộ `supabase/schema.sql` > Run. File này **chạy lại bao nhiêu lần cũng an toàn**, và dùng được cả khi bạn đã chạy các file SQL cũ (dữ liệu hiện có được chuyển sang mô hình mới: tên lớp cũ thành các dòng trong bảng `classes`, `class_data` đổi khóa sang `class_id`). Sau khi chạy, bảng kết quả cuối phải có dòng `admin | Quản trị viên (Admin) | approved`.
6. **Không chạy** `update_gvcn.sql` và `01_leaders_readonly.sql` nữa, `schema.sql` mới đã gộp cả hai và sửa lỗi thứ tự chạy (chạy sai thứ tự từng làm Hiệu trưởng ghi được dữ liệu lớp).

## 2. Dùng lần đầu

1. Đăng nhập bằng tài khoản `admin`.
2. Tab **Cơ cấu trường**: tạo trường (nếu cần thêm), phân hiệu, rồi các lớp theo khối.
3. Tab **Tài khoản**: tạo Hiệu trưởng, Hiệu phó (có thể gắn một phân hiệu), GV chủ nhiệm, GV bộ môn. Mật khẩu ban đầu mặc định `123456`, nhắc giáo viên đổi ở tab "Mật khẩu của tôi".
4. Học sinh tự đăng ký (chọn trường và lớp), GV chủ nhiệm duyệt ở tab "Duyệt đăng ký". Phụ huynh dùng `ph-<tên đăng nhập của con>`.

## 3. Vercel

Dự án là web tĩnh, không cần bước build. Import repo vào Vercel, Framework Preset = Other, để trống Build Command và Output Directory. Mỗi lần đẩy code lên GitHub, Vercel tự triển khai.

## 4. Kiểm tra trước khi cho người dùng thật vào

- `js/config.js` chỉ chứa khóa `anon`.
- `CFG.demo` là `false`.
- Đăng nhập thử bằng một tài khoản học sinh và xác nhận chỉ thấy lớp của mình; đăng nhập Hiệu trưởng và xác nhận không sửa được điểm.
