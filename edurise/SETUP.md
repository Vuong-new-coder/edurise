# Cài đặt EduRise

## 1. Supabase (làm một lần)

1. Tạo dự án trên supabase.com. Vào Project Settings > API, chép **Project URL** và khóa **anon public** dán vào `js/config.js` (`sbUrl`, `sbKey`). **Không bao giờ** dán khóa `service_role` vào đây.
2. Authentication > Providers > Email: **tắt "Confirm email"** (nếu không, đăng ký sẽ bị giới hạn gửi thư).
3. Điền `mailBase` trong `js/config.js` bằng email thật của bạn (ví dụ `ten.ban@gmail.com`). Tài khoản học sinh được tạo dạng `ten.ban+tendangnhap@gmail.com`, thư vẫn về hộp thư của bạn.
4. Authentication > Users > Add user > Create new user: email `admin@users.edurise.app`, đặt mật khẩu, tích **Auto Confirm User**.
5. SQL Editor > New query: dán toàn bộ `supabase/schema.sql` (bản mới đã gồm cả `user_email`, `reject_staff` và vai trò "Chờ phân quyền") > Run. File này **chạy lại bao nhiêu lần cũng an toàn**, và dùng được cả khi bạn đã chạy các file SQL cũ (dữ liệu hiện có được chuyển sang mô hình mới: tên lớp cũ thành các dòng trong bảng `classes`, `class_data` đổi khóa sang `class_id`). Sau khi chạy, bảng kết quả cuối phải có dòng `admin | Quản trị viên (Admin) | approved`.
6. **Không chạy** `update_gvcn.sql` và `01_leaders_readonly.sql` nữa, `schema.sql` mới đã gộp cả hai và sửa lỗi thứ tự chạy (chạy sai thứ tự từng làm Hiệu trưởng ghi được dữ liệu lớp).

## 2. Email và gửi thư (bắt buộc để quên mật khẩu hoạt động)

1. Authentication > URL Configuration: **Site URL** = `https://edurise-mu.vercel.app`; thêm `https://edurise-mu.vercel.app/**` vào **Redirect URLs**.
2. Authentication > SMTP Settings: bật **Custom SMTP** (Resend, Brevo hoặc Gmail app password). Email mặc định của Supabase gửi rất ít thư và thường chỉ tới thành viên dự án, học sinh sẽ không nhận được thư.
3. (Tùy chọn) Authentication > Email Templates: dịch mẫu "Reset Password" sang tiếng Việt.

## 3. Dùng lần đầu

1. Đăng nhập bằng tài khoản `admin`.
2. Tab **Cơ cấu trường**: tạo trường (nếu cần thêm), phân hiệu, rồi các lớp theo khối.
3. Hiệu trưởng, Hiệu phó, GV chủ nhiệm, GV bộ môn **tự đăng ký** ở nút "Đăng ký giáo viên / cán bộ" bằng email thật. Admin vào tab **Duyệt nhân sự**, chọn vai trò, phân hiệu, lớp chủ nhiệm, môn và lớp dạy rồi bấm Phân quyền.
4. Học sinh tự đăng ký bằng email thật (kèm email phụ huynh nếu có), GV chủ nhiệm duyệt ở tab "Duyệt đăng ký". Phụ huynh đăng nhập bằng email phụ huynh, cùng mật khẩu học sinh đặt lúc đăng ký.
5. Quên mật khẩu: bấm "Quên mật khẩu?" ở màn hình đăng nhập và nhập email. Admin/GVCN cũng có nút "Đặt MK mới" (mật khẩu ngẫu nhiên) và "Gửi link qua email" ở tab Tài khoản.
6. `mailBase` trong `config.js` chỉ còn dùng cho tài khoản cũ tạo trước đây. Đừng đổi nó nếu còn tài khoản cũ.

## 4. Vercel

Dự án là web tĩnh, không cần bước build. Import repo vào Vercel, Framework Preset = Other, để trống Build Command và Output Directory. Mỗi lần đẩy code lên GitHub, Vercel tự triển khai.

## 5. Kiểm tra trước khi cho người dùng thật vào

- `js/config.js` chỉ chứa khóa `anon`.
- `CFG.demo` là `false`.
- Đăng nhập thử bằng một tài khoản học sinh và xác nhận chỉ thấy lớp của mình; đăng nhập Hiệu trưởng và xác nhận không sửa được điểm.
