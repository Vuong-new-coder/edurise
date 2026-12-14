-- Chạy file này một lần trong SQL Editor nếu bạn đã chạy schema.sql trước đó (cập nhật: GV chủ nhiệm có thể dạy môn)

create or replace function public.can_see_class(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_leader() or coalesce((select
    (m.role in ('GV chủ nhiệm','Học sinh','Phụ huynh') and m.class = c)
    or (m.role in ('GV bộ môn','GV chủ nhiệm') and c = any(m.classes)) from public.me() m), false) $$;

create or replace function public.can_edit_class(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_leader() or coalesce((select
    (m.role = 'GV chủ nhiệm' and m.class = c)
    or (m.role in ('GV bộ môn','GV chủ nhiệm') and c = any(m.classes)) from public.me() m), false) $$;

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
  if p_role = 'GV bộ môn' and coalesce(p_sub,'') = '' then raise exception 'Giáo viên bộ môn cần có môn dạy'; end if;
  update profiles set
    name = left(regexp_replace(p_name, '[<>&"''`]', '', 'g'), 60), role = p_role,
    class = case when p_role = 'GV chủ nhiệm' then left(regexp_replace(p_class,'[^0-9A-Za-z]','','g'), 6) end,
    sub = case when p_role in ('GV chủ nhiệm','GV bộ môn') then nullif(left(regexp_replace(coalesce(p_sub,''),'[<>&"''`]','','g'), 120), '') end,
    classes = case when p_role in ('GV chủ nhiệm','GV bộ môn') and nullif(p_sub,'') is not null then p_classes end,
    status = 'approved', sid = null
  where id = p.id;
end $$;

-- Phân công môn dạy: giáo viên chủ nhiệm có thể dạy hoặc không dạy môn nào
create or replace function public.set_teaching(p_username text, p_sub text, p_classes text[]) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from profiles where username = p_username;
  if not found or p.role not in ('GV chủ nhiệm','GV bộ môn') or not public.can_manage(p) then raise exception 'Không có quyền'; end if;
  if p.role = 'GV bộ môn' and coalesce(p_sub,'') = '' then raise exception 'Giáo viên bộ môn cần có môn dạy'; end if;
  update profiles set
    sub = nullif(left(regexp_replace(coalesce(p_sub,''),'[<>&"''`]','','g'), 120), ''),
    classes = case when nullif(p_sub,'') is not null then p_classes end
  where id = p.id;
end $$;
revoke execute on function public.set_teaching from public, anon;
grant execute on function public.set_teaching to authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.class_data to authenticated;
grant execute on all functions in schema public to authenticated;
