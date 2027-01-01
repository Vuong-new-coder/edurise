-- Thêm số phân hiệu (no). Chạy lại nhiều lần vẫn an toàn.
alter table public.campuses add column if not exists no int;

-- Gán số cho phân hiệu đã có (theo tên)
update public.campuses c set no = s.rn
from (
  select id, row_number() over (partition by school_id order by name) rn
  from public.campuses
) s
where c.id = s.id and c.no is null;

-- Phân hiệu mới tự nhận số kế tiếp trong trường
create or replace function public.campus_set_no() returns trigger
language plpgsql as $$
begin
  if new.no is null then
    select coalesce(max(no), 0) + 1 into new.no
    from public.campuses where school_id = new.school_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_campus_no on public.campuses;
create trigger trg_campus_no before insert on public.campuses
for each row execute function public.campus_set_no();

create unique index if not exists campuses_school_no_uq on public.campuses (school_id, no);

-- Xem phân hiệu nào còn lớp trước khi xóa phân hiệu chính mặc định
select c.id, c.name, c.no, (select count(*) from public.classes k where k.campus_id = c.id) as so_lop
from public.campuses c order by c.school_id, c.no;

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
