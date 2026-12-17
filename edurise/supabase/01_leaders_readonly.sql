-- ĐỢT 1, mục 2: Hiệu trưởng và Hiệu phó chỉ xem, không ghi được dữ liệu lớp (ở máy chủ, không chỉ ở giao diện).
-- Chạy một lần trong Supabase > SQL Editor > New query > Run.
-- Duyệt đăng ký vẫn hoạt động vì đi qua hàm approve_student (có kiểm tra quyền riêng).

create or replace function public.can_edit_class(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select
    m.role = 'Quản trị viên (Admin)'
    or (m.role = 'GV chủ nhiệm' and m.class = c)
    or (m.role in ('GV bộ môn','GV chủ nhiệm') and c = any(coalesce(m.classes, '{}'::text[])))
  from public.me() m), false) $$;

grant execute on function public.can_edit_class(text) to authenticated;

-- Kiểm tra: kết quả phải có đúng 1 dòng, definition chứa 'Quản trị viên (Admin)' và KHÔNG chứa 'is_leader'
select proname, prosrc not like '%is_leader%' as da_bo_lanh_dao
from pg_proc where proname = 'can_edit_class';
