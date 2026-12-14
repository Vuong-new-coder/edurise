-- EduRise: chạy toàn bộ file này một lần trong Supabase > SQL Editor > New query > Run
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  role text not null default 'Học sinh',
  class text, sub text, classes text[],
  dob date, phone text, sid int,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  locked boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.class_data (
  class text primary key,
  data jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.class_data enable row level security;

-- ---------- Hàm trợ giúp ----------
create or replace function public.me() returns public.profiles
language sql stable security definer set search_path = public as $$
  select * from profiles where id = auth.uid() and status = 'approved' and not locked $$;

create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('Quản trị viên (Admin)','Hiệu trưởng','Hiệu phó') from public.me()), false) $$;

create or replace function public.can_see_class(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_leader() or coalesce((select
    (m.role in ('GV chủ nhiệm','Học sinh','Phụ huynh') and m.class = c)
    or (m.role = 'GV bộ môn' and c = any(m.classes)) from public.me() m), false) $$;

create or replace function public.can_edit_class(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_leader() or coalesce((select
    (m.role = 'GV chủ nhiệm' and m.class = c)
    or (m.role = 'GV bộ môn' and c = any(m.classes)) from public.me() m), false) $$;

create or replace function public.can_manage(t public.profiles) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case
    when t.id = m.id then false
    when m.role = 'Quản trị viên (Admin)' then true
    when m.role in ('Hiệu trưởng','Hiệu phó') then t.role in ('GV chủ nhiệm','GV bộ môn','Học sinh','Phụ huynh')
    when m.role = 'GV chủ nhiệm' then t.role in ('Học sinh','Phụ huynh') and t.class = m.class
    else false end from public.me() m), false) $$;

-- ---------- Quyền đọc/ghi ----------
drop policy if exists p_sel on public.profiles;
create policy p_sel on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_leader()
  or role not in ('Học sinh','Phụ huynh')
  or exists (select 1 from public.me() m where m.role = 'GV chủ nhiệm' and m.class = profiles.class));
-- Không có policy insert/update/delete cho profiles: chỉ đi qua trigger và các hàm bên dưới.

drop policy if exists c_sel on public.class_data;
drop policy if exists c_ins on public.class_data;
drop policy if exists c_upd on public.class_data;
create policy c_sel on public.class_data for select to authenticated using (public.can_see_class(class));
create policy c_ins on public.class_data for insert to authenticated with check (public.can_edit_class(class));
create policy c_upd on public.class_data for update to authenticated
  using (public.can_edit_class(class)) with check (public.can_edit_class(class));

-- ---------- Tự tạo hồ sơ khi có người đăng ký ----------
-- Luôn tạo ở vai trò Học sinh/Phụ huynh, trạng thái chờ duyệt. Không tin vai trò do client gửi.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
        u text := lower(coalesce(nullif(m->>'username',''), split_part(new.email,'@',1)));
begin
  if u !~ '^[a-z0-9._-]{3,23}$' then raise exception 'Tên đăng nhập không hợp lệ'; end if;
  insert into profiles(id, username, name, role, class, dob, phone, status)
  values (new.id, u,
    left(coalesce(nullif(regexp_replace(coalesce(m->>'name',''), '[<>&"''`]', '', 'g'), ''), u), 60),
    case when u like 'ph-%' then 'Phụ huynh' else 'Học sinh' end,
    left(regexp_replace(coalesce(m->>'class',''), '[^0-9A-Za-z]', '', 'g'), 6),
    case when m->>'dob' ~ '^\d{4}-\d{2}-\d{2}$' then (m->>'dob')::date end,
    left(regexp_replace(coalesce(m->>'phone',''), '[^0-9]', '', 'g'), 11),
    'pending');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Các thao tác quản lý (kiểm tra quyền ở máy chủ) ----------
create or replace function public.approve_student(p_username text, p_student jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; n int;
begin
  select * into p from profiles where username = p_username and role = 'Học sinh';
  if not found then raise exception 'Không tìm thấy học sinh'; end if;
  if not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  if p.status <> 'pending' then return; end if;
  insert into class_data(class, data) values (p.class, '[]') on conflict (class) do nothing;
  select jsonb_array_length(data) into n from class_data where class = p.class for update;
  if n >= 50 then raise exception 'Lớp đã đủ 50 học sinh'; end if;
  update class_data set data = data || jsonb_build_array(
      (p_student - 'id' - 'name' - 'xp') || jsonb_build_object('id', n, 'name', p.name, 'xp', 0)),
    updated_at = now() where class = p.class;
  update profiles set status = 'approved', sid = n where username in (p.username, 'ph-' || p.username);
end $$;

create or replace function public.reject_student(p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from profiles where username = p_username and role = 'Học sinh';
  if not found or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  update profiles set status = 'rejected' where username in (p.username, 'ph-' || p.username) and status = 'pending';
end $$;

create or replace function public.set_locked(p_username text, p_locked boolean) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from profiles where username = p_username;
  if not found or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  update profiles set locked = p_locked where id = p.id;
end $$;

create or replace function public.reset_password(p_username text, p_pw text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if length(coalesce(p_pw,'')) < 6 then raise exception 'Mật khẩu cần từ 6 ký tự'; end if;
  select * into p from profiles where username = p_username;
  if not found or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pw, extensions.gen_salt('bf')), updated_at = now()
  where id = p.id;
end $$;

create or replace function public.delete_account(p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from profiles where username = p_username;
  if not found or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  if p.role in ('Học sinh','Phụ huynh') then raise exception 'Học sinh và phụ huynh: hãy khóa tài khoản thay vì xóa'; end if;
  delete from auth.users where id = p.id;
end $$;

-- Biến tài khoản vừa đăng ký thành tài khoản giáo viên/lãnh đạo (Admin dùng; Hiệu trưởng, Hiệu phó chỉ tạo giáo viên)
create or replace function public.make_staff(p_username text, p_name text, p_role text, p_class text, p_sub text, p_classes text[]) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; m public.profiles;
begin
  select * into m from public.me();
  select * into p from profiles where username = p_username;
  if not found or p.role <> 'Học sinh' or p.status <> 'pending' then raise exception 'Tài khoản không hợp lệ'; end if;
  if not coalesce(m.role = 'Quản trị viên (Admin)' and p_role in ('Hiệu trưởng','Hiệu phó','GV chủ nhiệm','GV bộ môn')
       or m.role in ('Hiệu trưởng','Hiệu phó') and p_role in ('GV chủ nhiệm','GV bộ môn'), false) then
    raise exception 'Không có quyền tạo vai trò này';
  end if;
  update profiles set
    name = left(regexp_replace(p_name, '[<>&"''`]', '', 'g'), 60), role = p_role,
    class = case when p_role = 'GV chủ nhiệm' then left(regexp_replace(p_class,'[^0-9A-Za-z]','','g'), 6) end,
    sub = case when p_role = 'GV bộ môn' then left(regexp_replace(p_sub,'[<>&"''`]','','g'), 40) end,
    classes = case when p_role = 'GV bộ môn' then p_classes end,
    status = 'approved', sid = null
  where id = p.id;
end $$;

revoke execute on function public.approve_student, public.reject_student, public.set_locked,
  public.reset_password, public.delete_account, public.make_staff from public, anon;
grant execute on function public.approve_student, public.reject_student, public.set_locked,
  public.reset_password, public.delete_account, public.make_staff to authenticated;

-- ---------- Tạo Admin đầu tiên ----------
-- 1) Supabase > Authentication > Users > Add user > Create new user:
--      Email: admin@users.edurise.app   Password: (mật khẩu của bạn)   Tích "Auto Confirm User"
-- 2) Chạy lệnh dưới đây (bỏ dấu -- ở đầu dòng):
-- update public.profiles set role = 'Quản trị viên (Admin)', name = 'Admin hệ thống', status = 'approved' where username = 'admin';













insert into public.profiles (id, username, name, role, status)
select id, 'admin', 'Admin hệ thống', 'Quản trị viên (Admin)', 'approved'
from auth.users where email = 'admin@users.edurise.app'
on conflict (id) do update
set role = 'Quản trị viên (Admin)', status = 'approved', name = 'Admin hệ thống';

select username, role, status from public.profiles;