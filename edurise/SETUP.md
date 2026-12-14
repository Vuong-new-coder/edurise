# Đưa EduRise lên mạng với Supabase (khoảng 15 phút)

## 1. Tạo dự án Supabase
1. Vào supabase.com, đăng nhập, bấm **New project**, đặt tên và mật khẩu database, chọn vùng gần Việt Nam (Singapore).
2. Vào **Authentication > Providers > Email**: **tắt "Confirm email"** (bắt buộc, vì tài khoản dùng tên đăng nhập, không có email thật). Giữ bật "Allow new users to sign up".
3. Vào **SQL Editor > New query**, dán toàn bộ file `supabase/schema.sql`, bấm **Run**.

## 2. Tạo Admin đầu tiên
1. **Authentication > Users > Add user > Create new user**. Email: `admin@users.edurise.app`, nhập mật khẩu, tích **Auto Confirm User**.
2. Quay lại SQL Editor chạy:
   `update public.profiles set role = 'Quản trị viên (Admin)', name = 'Admin hệ thống', status = 'approved' where username = 'admin';`

## 3. Nối ứng dụng với Supabase
Vào **Project Settings > API**, copy **Project URL** và khóa **anon public**, dán vào `js/config.js`:
```
sbUrl: "https://xxxx.supabase.co",
sbKey: "eyJ...",
```
Khóa anon public được phép nằm trong code. **Không bao giờ dán khóa service_role** vào đây.

## 4. Đưa lên mạng (chọn một cách)
- **Netlify Drop**: vào app.netlify.com/drop, kéo thả cả thư mục `edurise-supabase`. Có link công khai ngay.
- **Vercel / GitHub Pages / Cloudflare Pages**: đưa thư mục lên, không cần lệnh build.

## 5. Dùng thử
1. Đăng nhập `admin`, vào tab Tài khoản, tạo GV chủ nhiệm cho từng lớp (hoặc cho lớp cần dùng).
2. Học sinh bấm "Đăng ký tài khoản học sinh", GVCN vào "Duyệt đăng ký" để duyệt.
3. Phụ huynh đăng nhập bằng `ph-<tên đăng nhập của em>` và cùng mật khẩu.

## Giới hạn cần biết
- Học sinh và phụ huynh đọc được dữ liệu cả lớp qua API (giao diện chỉ hiển thị phần của em). Nếu dùng với dữ liệu thật của trẻ em, cần tách mỗi học sinh một bản ghi riêng.
- Dữ liệu mỗi lớp lưu thành một khối. Hai giáo viên cùng sửa một lớp một lúc thì lần lưu sau ghi đè lần trước.
- Phải có sự đồng ý của nhà trường và phụ huynh trước khi nhập dữ liệu thật.
