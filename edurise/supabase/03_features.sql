-- Chạy SAU schema.sql (nếu chạy lại schema.sql thì chạy lại file này).
create or replace function public.my_role() returns text language sql stable security definer set search_path=public as
$$ select role from me() $$;

create table if not exists user_prefs(uid uuid primary key default auth.uid(), data jsonb not null);
create table if not exists logs(id bigserial primary key, body text, created_at timestamptz default now());
create table if not exists messages(id bigserial primary key, student text not null, sender uuid default auth.uid(), who text, body text check(length(body)<=500), created_at timestamptz default now());
create table if not exists grade_requests(id bigserial primary key, class_id uuid references classes(id) on delete cascade, sid int, student text, sub text, k text, old text, val text, reason text not null, who text, requester uuid default auth.uid(), status text default 'pending', created_at timestamptz default now());
alter table user_prefs enable row level security; alter table logs enable row level security;
alter table messages enable row level security; alter table grade_requests enable row level security;
grant select,insert,update on user_prefs to authenticated;
grant select,insert on logs,messages,grade_requests to authenticated;
grant usage on all sequences in schema public to authenticated;

drop policy if exists x on user_prefs; create policy x on user_prefs using(uid=auth.uid()) with check(uid=auth.uid());
-- Nhật ký và tin nhắn: chỉ giữ 7 ngày
drop policy if exists i on logs; create policy i on logs for insert with check(my_role() is not null);
drop policy if exists s on logs; create policy s on logs for select using(my_role()='Quản trị viên (Admin)' and created_at>now()-interval '7 days');
create or replace function public.can_chat(st text) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from me() m join profiles p on p.username=st where m.role='Quản trị viên (Admin)' or m.username='ph-'||st or (m.role='GV chủ nhiệm' and m.class_id=p.class_id)) $$;
drop policy if exists s on messages; create policy s on messages for select using(can_chat(student) and created_at>now()-interval '7 days');
drop policy if exists i on messages; create policy i on messages for insert with check(can_chat(student) and sender=auth.uid());
create or replace function public.purge_old() returns trigger language plpgsql security definer set search_path=public as
$$ begin delete from logs where created_at<now()-interval '7 days'; delete from messages where created_at<now()-interval '7 days'; return null; end $$;
drop trigger if exists t on logs; create trigger t after insert on logs execute function purge_old();
drop trigger if exists t on messages; create trigger t after insert on messages execute function purge_old();

-- Sửa điểm phải được Admin duyệt
drop policy if exists s on grade_requests; create policy s on grade_requests for select using(my_role()='Quản trị viên (Admin)' or requester=auth.uid());
drop policy if exists i on grade_requests; create policy i on grade_requests for insert with check(can_edit_class(class_id) and requester=auth.uid() and status='pending');
create or replace function public.guard_scores() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(current_setting('app.approved',true),'')='1' or coalesce(my_role(),'') not in ('GV chủ nhiệm','GV bộ môn','Hiệu trưởng','Hiệu phó')
     or jsonb_array_length(new.data)<jsonb_array_length(old.data) then return new; end if;
  if exists(
    select 1 from jsonb_array_elements(old.data) o
    cross join lateral jsonb_each(coalesce(o->'sc','{}')) s
    cross join lateral (values (array['gk']),(array['ck']),(array['tx','0']),(array['tx','1']),(array['tx','2'])) p(path)
    left join lateral (select n from jsonb_array_elements(new.data) n where n->>'id'=o->>'id' limit 1) x on true
    where coalesce(s.value#>>p.path,'')<>'' and (x.n#>>(array['sc',s.key]||p.path)) is distinct from (s.value#>>p.path)
  ) then raise exception 'Sửa điểm đã có cần Admin duyệt'; end if;
  return new;
end $$;
drop trigger if exists guard_scores on class_data; create trigger guard_scores before update on class_data for each row execute function guard_scores();
create or replace function public.decide_grade(p_id bigint, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
declare r grade_requests; i int;
begin
  if coalesce(my_role(),'')<>'Quản trị viên (Admin)' then raise exception 'Chỉ Admin được duyệt'; end if;
  select * into r from grade_requests where id=p_id and status='pending' for update;
  if not found then return; end if;
  if p_ok then
    select (ord-1)::int into i from class_data d, jsonb_array_elements(d.data) with ordinality e(v,ord) where d.class_id=r.class_id and (v->>'id')::int=r.sid and v->>'name'=r.student;
    if i is null then raise exception 'Không còn học sinh này'; end if;
    perform set_config('app.approved','1',true);
    update class_data set data=jsonb_set(data, array[i::text,'sc',r.sub]||case when r.k like 'tx%' then array['tx',right(r.k,1)] else array[r.k] end, to_jsonb(r.val)) where class_id=r.class_id;
  end if;
  update grade_requests set status=case when p_ok then 'approved' else 'rejected' end where id=p_id;
end $$;

-- Xóa trường (chỉ khi chưa có tài khoản và học sinh)
create or replace function public.delete_school(p_school uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if coalesce(my_role(),'')<>'Quản trị viên (Admin)' then raise exception 'Chỉ Admin được xóa trường'; end if;
  if exists(select 1 from profiles where school_id=p_school) or exists(select 1 from class_data d join classes k on k.id=d.class_id where k.school_id=p_school and jsonb_array_length(d.data)>0)
  then raise exception 'Trường còn tài khoản hoặc học sinh, không xóa được'; end if;
  delete from classes where school_id=p_school; delete from schools where id=p_school;
end $$;

-- Phân công dạy và chủ nhiệm (Hiệu trưởng, Hiệu phó cũng được dạy)
create or replace function public.assign_staff(p_user text, p_sub text, p_classes text[], p_home text) returns void language plpgsql security definer set search_path=public as $$
declare m profiles; p profiles; k classes;
begin
  select * into m from me(); select * into p from profiles where username=p_user;
  if m.id is null or p.id is null or m.role not in ('Quản trị viên (Admin)','Hiệu trưởng','Hiệu phó')
     or (m.role<>'Quản trị viên (Admin)' and p.school_id is distinct from m.school_id)
     or p.role not in ('Hiệu trưởng','Hiệu phó','GV chủ nhiệm','GV bộ môn') then raise exception 'Không có quyền'; end if;
  if p.role like 'GV%' then
    if coalesce(p_home,'')<>'' then
      select * into k from classes where school_id=p.school_id and name=p_home;
      if not found then raise exception 'Lớp không tồn tại'; end if;
    end if;
    update profiles set role=case when k.id is null then 'GV bộ môn' else 'GV chủ nhiệm' end, class_id=k.id, class=k.name where id=p.id;
  end if;
  update profiles set sub=nullif(p_sub,''), classes=p_classes where id=p.id;
end $$;
create or replace function public.can_edit_class(c uuid) returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select m.role='Quản trị viên (Admin)' or exists(select 1 from classes k where k.id=c and ((m.role='GV chủ nhiệm' and m.class_id=k.id) or (m.school_id=k.school_id and k.name=any(coalesce(m.classes,'{}'))))) from me() m),false) $$;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function username_taken(text), login_email(text) to anon;
