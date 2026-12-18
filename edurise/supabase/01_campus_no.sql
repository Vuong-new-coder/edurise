-- Thêm số phân hiệu (no). Chạy lại nhiều lần vẫn an toàn.
alter table public.campuses add column if not exists no int;

-- Gán số cho phân hiệu đã có (theo thứ tự tạo; nếu bảng không có created_at thì đổi sang cột khác, ví dụ name)
update public.campuses c set no = s.rn
from (
  select id, row_number() over (partition by school_id order by created_at) rn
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
