/* ===================== js/config.js ===================== */
// Cấu hình máy chủ. Để trống → chạy thử, dữ liệu lưu trong trình duyệt.
// Điền URL + anon key của project Supabase → dùng CSDL thật (chạy db/supabase.sql trước).
// Anon key là khoá công khai, được phép để trong mã nguồn; quyền truy cập do RLS trên máy chủ quyết định.
// KHÔNG BAO GIỜ dán service_role key vào đây.
window.ON10_CONFIG = {
  supabaseUrl: 'https://jbsfirahhnqfvfhibcfe.supabase.co',
  supabaseAnonKey: 'sb_publishable_rJB-H3bUBlxhEa0f1JGuaw_vHtqtoft'
};