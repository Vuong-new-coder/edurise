-- =====================================================================
-- EduRise: MỘT file SQL duy nhất cho cả cài mới lẫn nâng cấp.
-- Chạy toàn bộ trong Supabase > SQL Editor > New query > Run. Chạy lại nhiều lần vẫn an toàn.
-- File này thay thế schema.sql cũ, update_gvcn.sql và 01_leaders_readonly.sql (không chạy các file cũ nữa).
--
-- Mô hình: Trường -> Phân hiệu -> Khối -> Lớp -> (Tổ -> Thành viên nằm trong dữ liệu lớp, trường "sq" của từng học sinh)
-- Quyền xem/ghi đi theo cây này và được kiểm tra ở máy chủ (RLS), không chỉ ở giao diện.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- 1. Cơ cấu tổ chức ----------
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null,
  created_at timestamptz not null default now()
);
create table if not exists public.campuses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  unique (school_id, name)
);
create table if not exists public.grades (            -- khối
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id) on delete cascade,
  level int not null check (level between 1 and 12),
  unique (campus_id, level)
);
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  campus_id uuid not null references public.campuses(id) on delete cascade,
  grade_id uuid not null references public.grades(id) on delete cascade,
  name text not null check (name ~ '^[0-9A-Za-z]{1,8}$'),
  unique (school_id, name)                              -- tên lớp không trùng trong cùng một trường
);

-- ---------- 2. Hồ sơ và dữ liệu lớp ----------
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
alter table public.profiles add column if not exists school_id uuid references public.schools(id) on delete set null;
alter table public.profiles add column if not exists campus_id uuid references public.campuses(id) on delete set null; -- học sinh/GVCN: phân hiệu của lớp; Hiệu trưởng/Hiệu phó: nếu có thì chỉ quản lý phân hiệu này
alter table public.profiles add column if not exists class_id  uuid references public.classes(id)  on delete set null;
alter table public.profiles add column if not exists requested text; -- giáo viên/cán bộ tự đăng ký: chức vụ, môn, lớp đề nghị (chỉ để Admin tham khảo)
create index if not exists profiles_school_idx on public.profiles(school_id);
create index if not exists profiles_class_idx on public.profiles(class_id);

create table if not exists public.class_data (
  class_id uuid primary key references public.classes(id) on delete cascade,
  class text,                                            -- cột cũ (tên lớp), không dùng nữa
  data jsonb not null default '[]'::jsonb,
  rev bigint not null default 0,                         -- số phiên bản, chống hai người ghi đè nhau
  updated_at timestamptz not null default now()
);
-- Nâng cấp từ bản cũ (khóa chính là tên lớp)
alter table public.class_data add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.class_data add column if not exists rev bigint not null default 0;

alter table public.schools  enable row level security;
alter table public.campuses enable row level security;
alter table public.grades   enable row level security;
alter table public.classes  enable row level security;
alter table public.profiles enable row level security;
alter table public.class_data enable row level security;

drop policy if exists p_sel on public.profiles;
drop policy if exists c_sel on public.class_data;
drop policy if exists c_ins on public.class_data;
drop policy if exists c_upd on public.class_data;

-- ---------- 3. Chuyển dữ liệu cũ (chỉ có tác dụng khi nâng cấp) ----------
do $$
declare s uuid; c uuid; g uuid; nm text; lv int; fresh boolean := false;
begin
  if not exists (select 1 from public.schools) then
    insert into public.schools(name, code) values ('Trường THCS Trường Vinh 3', 'TV3');
    fresh := true;
  end if;
  select id into s from public.schools order by created_at, id limit 1;
  select id into c from public.campuses where school_id = s order by name limit 1;
  if c is null then insert into public.campuses(school_id, name) values (s, 'Cơ sở chính') returning id into c; end if;

  -- trường mới tạo: có sẵn các lớp 9A1 đến 9I1 như bản cũ
  if fresh then
    for nm in select unnest(array['9A1','9B1','9C1','9D1','9E1','9F1','9G1','9H1','9I1']) loop
      insert into public.grades(campus_id, level) values (c, 9) on conflict (campus_id, level) do nothing;
      insert into public.classes(school_id, campus_id, grade_id, name)
        select s, c, id, nm from public.grades where campus_id = c and level = 9 on conflict do nothing;
    end loop;
  end if;

  -- mọi tên lớp đang có trong dữ liệu cũ đều phải có dòng trong bảng classes
  for nm in
    select distinct x from (
      select class as x from public.class_data where class is not null
      union select class from public.profiles where nullif(class, '') is not null) t
    where x ~ '^[0-9A-Za-z]{1,8}$'
  loop
    lv := coalesce(nullif(substring(nm from '^[0-9]+'), '')::int, 9);
    if lv not between 1 and 12 then lv := 9; end if;
    insert into public.grades(campus_id, level) values (c, lv) on conflict (campus_id, level) do nothing;
    select id into g from public.grades where campus_id = c and level = lv;
    insert into public.classes(school_id, campus_id, grade_id, name) values (s, c, g, nm) on conflict (school_id, name) do nothing;
  end loop;

  update public.profiles set school_id = s where school_id is null and role <> 'Quản trị viên (Admin)';
  update public.profiles p set class_id = k.id
    from public.classes k where p.class_id is null and nullif(p.class, '') is not null and k.school_id = p.school_id and k.name = p.class;
  update public.profiles p set campus_id = k.campus_id
    from public.classes k where p.class_id = k.id and p.role in ('Học sinh','Phụ huynh','GV chủ nhiệm') and p.campus_id is null;
  update public.class_data d set class_id = k.id
    from public.classes k where d.class_id is null and k.school_id = s and k.name = d.class;

  -- đổi khóa chính của class_data từ tên lớp sang class_id
  if exists (select 1 from information_schema.key_column_usage k
             join information_schema.table_constraints t using (constraint_name, table_schema, table_name)
             where k.table_schema = 'public' and k.table_name = 'class_data' and k.column_name = 'class' and t.constraint_type = 'PRIMARY KEY') then
    delete from public.class_data where class_id is null;  -- dòng không khớp lớp nào (tên lớp sai định dạng)
    alter table public.class_data drop constraint class_data_pkey;
    alter table public.class_data alter column class drop not null;
    alter table public.class_data alter column class_id set not null;
    alter table public.class_data add primary key (class_id);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'class_data_is_array') then
    alter table public.class_data add constraint class_data_is_array check (jsonb_typeof(data) = 'array');
  end if;
end $$;

-- ---------- 4. Hàm trợ giúp (kiểm tra quyền theo cây tổ chức) ----------
drop function if exists public.can_see_class(text);
drop function if exists public.can_edit_class(text);
drop function if exists public.is_leader();
drop function if exists public.make_staff(text, text, text, text, text, text[]);

create or replace function public.me() returns public.profiles
language sql stable security definer set search_path = public as $$
  select * from profiles where id = auth.uid() and status = 'approved' and not locked $$;

-- Lãnh đạo (Hiệu trưởng, Hiệu phó) thấy trường của mình; nếu gắn phân hiệu thì chỉ thấy phân hiệu đó. Admin thấy tất cả.
create or replace function public.leader_scope(sch uuid, cmp uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.role = 'Quản trị viên (Admin)'
    or (m.role in ('Hiệu trưởng','Hiệu phó') and m.school_id = sch and (m.campus_id is null or m.campus_id = cmp))
  from public.me() m), false) $$;

-- Được tạo/xóa phân hiệu, khối, lớp: Admin, hoặc Hiệu trưởng cấp trường (không gắn phân hiệu)
create or replace function public.can_org(sch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.role = 'Quản trị viên (Admin)'
    or (m.role = 'Hiệu trưởng' and m.school_id = sch and m.campus_id is null)
  from public.me() m), false) $$;

create or replace function public.can_see_class(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.role = 'Quản trị viên (Admin)' or exists (
    select 1 from public.classes k where k.id = c and (
      (m.role in ('Hiệu trưởng','Hiệu phó') and k.school_id = m.school_id and (m.campus_id is null or m.campus_id = k.campus_id))
      or (m.role in ('GV chủ nhiệm','Học sinh','Phụ huynh') and m.class_id = k.id)
      or (m.role in ('GV chủ nhiệm','GV bộ môn') and k.school_id = m.school_id and k.name = any(coalesce(m.classes, '{}'::text[])))))
  from public.me() m), false) $$;

-- Ghi dữ liệu lớp: Admin, GVCN của lớp, giáo viên được phân công dạy lớp. Hiệu trưởng và Hiệu phó chỉ xem.
create or replace function public.can_edit_class(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.role = 'Quản trị viên (Admin)' or exists (
    select 1 from public.classes k where k.id = c and (
      (m.role = 'GV chủ nhiệm' and m.class_id = k.id)
      or (m.role in ('GV chủ nhiệm','GV bộ môn') and k.school_id = m.school_id and k.name = any(coalesce(m.classes, '{}'::text[])))))
  from public.me() m), false) $$;

create or replace function public.can_manage(t public.profiles) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case
    when t.id = m.id then false
    when m.role = 'Quản trị viên (Admin)' then true
    when m.role in ('Hiệu trưởng','Hiệu phó') then
      t.school_id = m.school_id
      and (m.campus_id is null or t.campus_id = m.campus_id or t.role = 'GV bộ môn')
      and t.role in ('GV chủ nhiệm','GV bộ môn','Học sinh','Phụ huynh')
    when m.role = 'GV chủ nhiệm' then t.role in ('Học sinh','Phụ huynh') and t.class_id = m.class_id
    else false end from public.me() m), false) $$;

-- Đồng bộ school_id, campus_id, class (tên lớp) từ class_id mỗi khi ghi hồ sơ
create or replace function public.sync_profile_class() returns trigger
language plpgsql security definer set search_path = public as $$
declare k public.classes;
begin
  if new.class_id is null and nullif(new.class, '') is not null and new.school_id is not null then
    select * into k from classes where school_id = new.school_id and name = new.class;
    if found then new.class_id := k.id; end if;
  end if;
  if new.class_id is not null then
    select * into k from classes where id = new.class_id;
    new.class := k.name;
    new.school_id := k.school_id;
    if new.role in ('Học sinh','Phụ huynh','GV chủ nhiệm') then new.campus_id := k.campus_id; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_sync_class on public.profiles;
create trigger profiles_sync_class before insert or update on public.profiles
  for each row execute function public.sync_profile_class();

create or replace function public.bump_rev() returns trigger
language plpgsql as $$ begin new.rev := old.rev + 1; new.updated_at := now(); return new; end $$;
drop trigger if exists class_data_rev on public.class_data;
create trigger class_data_rev before update on public.class_data
  for each row execute function public.bump_rev();

-- ---------- 5. Quyền đọc/ghi ----------
-- Cơ cấu tổ chức: ai cũng đọc được (cần để chọn trường và lớp lúc đăng ký). Không ai ghi trực tiếp, chỉ qua các hàm bên dưới.
drop policy if exists org_sel on public.schools;
drop policy if exists org_sel on public.campuses;
drop policy if exists org_sel on public.grades;
drop policy if exists org_sel on public.classes;
create policy org_sel on public.schools  for select to anon, authenticated using (true);
create policy org_sel on public.campuses for select to anon, authenticated using (true);
create policy org_sel on public.grades   for select to anon, authenticated using (true);
create policy org_sel on public.classes  for select to anon, authenticated using (true);

create policy p_sel on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from public.me() m where
        m.role = 'Quản trị viên (Admin)'
     or (m.school_id is not null and m.school_id = profiles.school_id and (
           profiles.role not in ('Học sinh','Phụ huynh')
        or (m.role in ('Hiệu trưởng','Hiệu phó') and (m.campus_id is null or m.campus_id = profiles.campus_id))
        or (m.role = 'GV chủ nhiệm' and m.class_id = profiles.class_id)))));
-- Không có policy insert/update/delete cho profiles: chỉ đi qua trigger và các hàm bên dưới.

create policy c_sel on public.class_data for select to authenticated using (public.can_see_class(class_id));
create policy c_ins on public.class_data for insert to authenticated with check (public.can_edit_class(class_id));
create policy c_upd on public.class_data for update to authenticated
  using (public.can_edit_class(class_id)) with check (public.can_edit_class(class_id));

-- ---------- 6. Tự tạo hồ sơ khi có người đăng ký ----------
-- Luôn tạo ở vai trò Học sinh/Phụ huynh, trạng thái chờ duyệt. Không tin vai trò do client gửi.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
        u text := lower(coalesce(nullif(m->>'username',''), split_part(new.email,'@',1)));
        sch uuid; k public.classes;
        cn text := left(regexp_replace(coalesce(m->>'class',''), '[^0-9A-Za-z]', '', 'g'), 8);
begin
  if u !~ '^[a-z0-9._-]{3,23}$' then raise exception 'Tên đăng nhập không hợp lệ'; end if;
  begin sch := nullif(m->>'school','')::uuid; exception when others then sch := null; end;
  if sch is null and (select count(*) from schools) = 1 then select id into sch from schools; end if;
  if cn <> '' then
    select * into k from classes where school_id = sch and name = cn;
    if not found then raise exception 'Lớp không tồn tại'; end if;
  end if;
  if m->>'kind' = 'staff' and sch is null then raise exception 'Hãy chọn trường'; end if;
  insert into profiles(id, username, name, role, school_id, class_id, dob, phone, status, requested)
  values (new.id, u,
    left(coalesce(nullif(regexp_replace(coalesce(m->>'name',''), '[<>&"''`]', '', 'g'), ''), u), 60),
    -- 'Chờ phân quyền' là vai trò tạm, chưa có quyền gì: giáo viên/cán bộ tự đăng ký, Admin gán vai trò thật bằng make_staff
    case when u like 'ph-%' then 'Phụ huynh' when m->>'kind' = 'staff' then 'Chờ phân quyền' else 'Học sinh' end,
    sch, k.id,
    case when m->>'dob' ~ '^\d{4}-\d{2}-\d{2}$' then (m->>'dob')::date end,
    left(regexp_replace(coalesce(m->>'phone',''), '[^0-9]', '', 'g'), 11),
    'pending',
    case when m->>'kind' = 'staff' then nullif(left(regexp_replace(coalesce(m->>'request',''), '[<>&"''`]', '', 'g'), 120), '') end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 7. Quản lý học sinh và tài khoản (kiểm tra quyền ở máy chủ) ----------
create or replace function public.approve_student(p_username text, p_student jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; n int;
begin
  select * into p from profiles where username = p_username and role = 'Học sinh';
  if not found then raise exception 'Không tìm thấy học sinh'; end if;
  if not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  if p.status <> 'pending' then return; end if;
  if p.class_id is null then raise exception 'Học sinh chưa có lớp hợp lệ'; end if;
  insert into class_data(class_id, data) values (p.class_id, '[]') on conflict (class_id) do nothing;
  select jsonb_array_length(data) into n from class_data where class_id = p.class_id for update;
  if n >= 50 then raise exception 'Lớp đã đủ 50 học sinh'; end if;
  -- sq = tổ của học sinh (0 đến 3), chia lần lượt vào 4 tổ; GVCN có thể chuyển tổ sau
  update class_data set data = data || jsonb_build_array(
      (p_student - 'id' - 'name' - 'xp' - 'sq' - 'duty')
      || jsonb_build_object('id', n, 'name', p.name, 'xp', 0, 'sq', n % 4))
    where class_id = p.class_id;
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

-- Biến tài khoản vừa đăng ký thành giáo viên/lãnh đạo.
-- Admin chọn trường (p_school). Hiệu trưởng, Hiệu phó tạo trong trường của mình, chỉ tạo giáo viên.
-- Hiệu trưởng hoặc Hiệu phó gắn p_campus thì chỉ quản lý phân hiệu đó (do Admin đặt).
create or replace function public.make_staff(p_username text, p_name text, p_role text, p_class text, p_sub text,
  p_classes text[], p_school uuid default null, p_campus uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; m public.profiles; sch uuid; k public.classes; cl text[] := coalesce(p_classes, '{}'); cmp uuid;
begin
  select * into m from public.me();
  select * into p from profiles where username = p_username;
  if not found or p.role not in ('Học sinh','Chờ phân quyền') or p.status <> 'pending' then raise exception 'Tài khoản không hợp lệ'; end if;
  if not coalesce(m.role = 'Quản trị viên (Admin)' and p_role in ('Hiệu trưởng','Hiệu phó','GV chủ nhiệm','GV bộ môn')
       or m.role in ('Hiệu trưởng','Hiệu phó') and p_role in ('GV chủ nhiệm','GV bộ môn'), false) then
    raise exception 'Không có quyền tạo vai trò này';
  end if;
  sch := case when m.role = 'Quản trị viên (Admin)' then p_school else m.school_id end;
  if sch is null or not exists (select 1 from schools where id = sch) then raise exception 'Hãy chọn trường'; end if;
  if p.role = 'Chờ phân quyền' and m.role <> 'Quản trị viên (Admin)' and p.school_id is distinct from sch then
    raise exception 'Tài khoản đăng ký ở trường khác';
  end if;
  if p_role = 'GV bộ môn' and coalesce(p_sub,'') = '' then raise exception 'Giáo viên bộ môn cần có môn dạy'; end if;
  if p_role = 'GV chủ nhiệm' then
    select * into k from classes where school_id = sch and name = upper(regexp_replace(coalesce(p_class,''), '[^0-9A-Za-z]', '', 'g'));
    if not found then raise exception 'Lớp chủ nhiệm không tồn tại trong trường này'; end if;
    if m.role in ('Hiệu trưởng','Hiệu phó') and m.campus_id is not null and k.campus_id <> m.campus_id then
      raise exception 'Lớp này ngoài phân hiệu của bạn';
    end if;
  end if;
  if nullif(p_sub,'') is not null and (select count(*) from classes where school_id = sch and name = any(cl)) <> cardinality(cl) then
    raise exception 'Có lớp dạy không tồn tại trong trường này';
  end if;
  if p_role in ('Hiệu trưởng','Hiệu phó') and p_campus is not null then
    if m.role <> 'Quản trị viên (Admin)' or not exists (select 1 from campuses where id = p_campus and school_id = sch) then
      raise exception 'Phân hiệu không hợp lệ';
    end if;
    cmp := p_campus;
  end if;
  update profiles set
    name = left(regexp_replace(p_name, '[<>&"''`]', '', 'g'), 60), role = p_role, school_id = sch,
    class_id = case when p_role = 'GV chủ nhiệm' then k.id end,
    class = case when p_role = 'GV chủ nhiệm' then k.name end,
    campus_id = case when p_role = 'GV chủ nhiệm' then k.campus_id else cmp end,
    sub = case when p_role in ('GV chủ nhiệm','GV bộ môn') then nullif(left(regexp_replace(coalesce(p_sub,''),'[<>&"''`]','','g'), 120), '') end,
    classes = case when p_role in ('GV chủ nhiệm','GV bộ môn') and nullif(p_sub,'') is not null then cl end,
    status = 'approved', sid = null
  where id = p.id;
end $$;

-- Phân công môn dạy: giáo viên chủ nhiệm có thể dạy hoặc không dạy môn nào
create or replace function public.set_teaching(p_username text, p_sub text, p_classes text[]) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; cl text[] := coalesce(p_classes, '{}');
begin
  select * into p from profiles where username = p_username;
  if not found or p.role not in ('GV chủ nhiệm','GV bộ môn') or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  if p.role = 'GV bộ môn' and coalesce(p_sub,'') = '' then raise exception 'Giáo viên bộ môn cần có môn dạy'; end if;
  if nullif(p_sub,'') is not null and (select count(*) from classes where school_id = p.school_id and name = any(cl)) <> cardinality(cl) then
    raise exception 'Có lớp dạy không tồn tại trong trường này';
  end if;
  update profiles set
    sub = nullif(left(regexp_replace(coalesce(p_sub,''),'[<>&"''`]','','g'), 120), ''),
    classes = case when nullif(p_sub,'') is not null then cl else null end
  where id = p.id;
end $$;

-- Từ chối giáo viên/cán bộ tự đăng ký (Admin, hoặc Hiệu trưởng/Hiệu phó cùng trường)
create or replace function public.reject_staff(p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; m public.profiles;
begin
  select * into m from public.me();
  select * into p from profiles where username = p_username and role = 'Chờ phân quyền' and status = 'pending';
  if not found then raise exception 'Không tìm thấy đăng ký'; end if;
  if not coalesce(m.role = 'Quản trị viên (Admin)' or (m.role in ('Hiệu trưởng','Hiệu phó') and m.school_id = p.school_id), false) then
    raise exception 'Không có quyền';
  end if;
  update profiles set status = 'rejected' where id = p.id;
end $$;

-- Email đăng nhập của một tài khoản, để gửi link đặt lại mật khẩu. Chỉ người có quyền quản lý tài khoản đó mới xem được.
create or replace function public.user_email(p_username text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare m public.profiles; t public.profiles; e text;
begin
  select * into m from public.me();
  select * into t from profiles where username = p_username;
  if m.id is null or t.id is null then raise exception 'Không tìm thấy tài khoản'; end if;
  if m.id = t.id then raise exception 'Hãy dùng mục Quên mật khẩu hoặc Mật khẩu của tôi'; end if;
  if public.can_manage(t)
     or (t.role = 'Chờ phân quyền' and m.role in ('Hiệu trưởng','Hiệu phó') and m.school_id = t.school_id) then
    select email into e from auth.users where id = t.id;
    return e;
  end if;
  raise exception 'Không có quyền';
end $$;

-- ---------- 8. Quản lý cơ cấu: trường, phân hiệu, khối, lớp ----------
create or replace function public.create_school(p_name text, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid; n text := btrim(left(regexp_replace(coalesce(p_name,''), '[<>&"''`]', '', 'g'), 80));
        c text := upper(regexp_replace(coalesce(p_code,''), '[^0-9A-Za-z]', '', 'g'));
begin
  if not coalesce((select role = 'Quản trị viên (Admin)' from public.me()), false) then raise exception 'Chỉ Admin được tạo trường'; end if;
  if n = '' then raise exception 'Nhập tên trường'; end if;
  if length(c) < 2 or length(c) > 12 then raise exception 'Mã trường gồm 2 đến 12 chữ cái hoặc số'; end if;
  if exists (select 1 from schools where code = c) then raise exception 'Mã trường đã tồn tại'; end if;
  insert into schools(name, code) values (n, c) returning id into s;
  insert into campuses(school_id, name) values (s, 'Cơ sở chính');
  return s;
end $$;

create or replace function public.create_campus(p_school uuid, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c uuid; n text := btrim(left(regexp_replace(coalesce(p_name,''), '[<>&"''`]', '', 'g'), 80));
begin
  if not public.can_org(p_school) then raise exception 'Không có quyền'; end if;
  if n = '' then raise exception 'Nhập tên phân hiệu'; end if;
  if exists (select 1 from campuses where school_id = p_school and lower(name) = lower(n)) then raise exception 'Phân hiệu đã tồn tại'; end if;
  insert into campuses(school_id, name) values (p_school, n) returning id into c;
  return c;
end $$;

create or replace function public.create_class(p_campus uuid, p_level int, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cp public.campuses; g uuid; k uuid; n text := upper(regexp_replace(coalesce(p_name,''), '[^0-9A-Za-z]', '', 'g'));
begin
  select * into cp from campuses where id = p_campus;
  if not found or not public.can_org(cp.school_id) then raise exception 'Không có quyền'; end if;
  if p_level is null or p_level not between 1 and 12 then raise exception 'Khối không hợp lệ'; end if;
  if n = '' or length(n) > 8 then raise exception 'Tên lớp gồm 1 đến 8 chữ cái hoặc số, ví dụ 9A1'; end if;
  if exists (select 1 from classes where school_id = cp.school_id and name = n) then raise exception 'Trường đã có lớp %', n; end if;
  insert into grades(campus_id, level) values (cp.id, p_level) on conflict (campus_id, level) do nothing;
  select id into g from grades where campus_id = cp.id and level = p_level;
  insert into classes(school_id, campus_id, grade_id, name) values (cp.school_id, cp.id, g, n) returning id into k;
  return k;
end $$;

create or replace function public.delete_class(p_class uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k public.classes;
begin
  select * into k from classes where id = p_class;
  if not found or not public.can_org(k.school_id) then raise exception 'Không có quyền'; end if;
  if exists (select 1 from profiles where class_id = k.id)
     or exists (select 1 from class_data where class_id = k.id and jsonb_array_length(data) > 0)
     or exists (select 1 from profiles where school_id = k.school_id and k.name = any(coalesce(classes, '{}'::text[]))) then
    raise exception 'Lớp đang có học sinh hoặc giáo viên, không xóa được';
  end if;
  delete from classes where id = k.id;
  delete from grades g where g.id = k.grade_id and not exists (select 1 from classes c where c.grade_id = g.id);
end $$;

create or replace function public.delete_campus(p_campus uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cp public.campuses;
begin
  select * into cp from campuses where id = p_campus;
  if not found or not public.can_org(cp.school_id) then raise exception 'Không có quyền'; end if;
  if exists (select 1 from classes where campus_id = cp.id) then raise exception 'Phân hiệu còn lớp, hãy xóa lớp trước'; end if;
  if (select count(*) from campuses where school_id = cp.school_id) <= 1 then raise exception 'Trường cần ít nhất một phân hiệu'; end if;
  delete from campuses where id = cp.id;
end $$;

-- ---------- 8b. Tên đăng nhập, xóa tài khoản học sinh ----------
-- Khách (chưa đăng nhập) cần hai hàm này: kiểm tra tên đăng nhập còn trống lúc đăng ký, và đổi tên đăng nhập thành email lúc đăng nhập.
create or replace function public.username_taken(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where username in (lower(p_username), 'ph-' || lower(p_username), regexp_replace(lower(p_username), '^ph-', ''))) $$;

create or replace function public.login_email(p_username text) returns text
language sql stable security definer set search_path = public, auth as $$
  select u.email::text from profiles p join auth.users u on u.id = p.id where p.username = lower(trim(p_username)) $$;

-- Xóa hẳn tài khoản học sinh (kèm tài khoản phụ huynh ph-<tên đăng nhập>) và bỏ em khỏi danh sách lớp.
-- Chỉ Admin hoặc Hiệu trưởng (trong phạm vi quản lý của mình). Không khôi phục được.
-- Mã học sinh trong lớp (id) trùng với số thứ tự trong danh sách, nên sau khi xóa phải đánh số lại cho các em phía sau.
create or replace function public.delete_student(p_username text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare m public.profiles; t public.profiles; cid uuid;
begin
  select * into m from public.me();
  select * into t from profiles where username = lower(p_username) and role = 'Học sinh';
  if not found then raise exception 'Không tìm thấy học sinh'; end if;
  if m.id is null or m.role not in ('Quản trị viên (Admin)','Hiệu trưởng') or not public.can_manage(t) then
    raise exception 'Chỉ Admin và Hiệu trưởng được xóa tài khoản học sinh';
  end if;
  cid := t.class_id;
  if t.sid is not null and cid is not null then
    perform 1 from class_data where class_id = cid for update;
    update class_data set data = coalesce((
        select jsonb_agg(jsonb_set(x.elem, '{id}', to_jsonb((x.rn - 1)::int)) order by x.ord)
        from (select e.elem, e.ord, row_number() over (order by e.ord) as rn
              from jsonb_array_elements(class_data.data) with ordinality as e(elem, ord)
              where (e.elem->>'id')::int is distinct from t.sid) x
      ), '[]'::jsonb)
    where class_id = cid;
  end if;
  delete from auth.users where id in (select id from profiles where username in (t.username, 'ph-' || t.username));
  if t.sid is not null and cid is not null then
    update profiles set sid = sid - 1
    where class_id = cid and role in ('Học sinh','Phụ huynh') and sid > t.sid;
  end if;
end $$;

-- ---------- 9. Phân quyền thực thi ----------
grant usage on schema public to anon, authenticated;
grant select on public.schools, public.campuses, public.grades, public.classes to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.class_data to authenticated;
-- Chỉ người đã đăng nhập mới gọi được các hàm; khách (anon) không gọi được hàm nào
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.username_taken(text), public.login_email(text) to anon;

-- ---------- 10. Tạo Admin đầu tiên ----------
-- 1) Supabase > Authentication > Users > Add user > Create new user:
--      Email: admin@users.edurise.app   Password: (mật khẩu của bạn)   Tích "Auto Confirm User"
-- 2) Chạy lại file này (hoặc chỉ đoạn dưới đây). Admin không thuộc trường nào, thấy mọi trường.
insert into public.profiles (id, username, name, role, status)
select id, 'admin', 'Admin hệ thống', 'Quản trị viên (Admin)', 'approved'
from auth.users where email = 'admin@users.edurise.app'
on conflict (id) do update
set role = 'Quản trị viên (Admin)', status = 'approved', name = 'Admin hệ thống', school_id = null, campus_id = null, class_id = null;

select username, role, status, school_id from public.profiles order by created_at;
