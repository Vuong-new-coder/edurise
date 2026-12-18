-- Hàm cho Admin gán số phân hiệu. Nếu số đã có phân hiệu khác dùng thì hai phân hiệu hoán đổi số cho nhau.
create or replace function public.set_campus_no(p_campus uuid, p_no int) returns boolean
language plpgsql security definer set search_path = public as $$
declare sid uuid; other uuid; old int;
begin
  if (auth.jwt() ->> 'email') is distinct from 'admin@users.edurise.app' then
    raise exception 'Chỉ Admin được đổi số phân hiệu';
  end if;
  if p_no < 1 or p_no > 99 then raise exception 'Số phân hiệu từ 1 đến 99'; end if;
  select school_id, no into sid, old from public.campuses where id = p_campus;
  if not found then raise exception 'Không thấy phân hiệu'; end if;
  select id into other from public.campuses where school_id = sid and no = p_no and id <> p_campus;
  if other is not null then
    update public.campuses set no = -1 where id = p_campus;
    update public.campuses set no = old where id = other;
  end if;
  update public.campuses set no = p_no where id = p_campus;
  return true;
end $$;
grant execute on function public.set_campus_no(uuid, int) to authenticated;
