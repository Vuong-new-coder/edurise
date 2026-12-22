-- ÔN VĂN 10 · PHẦN 1: đăng nhập, admin, lớp, giáo viên, học sinh
-- Dán TOÀN BỘ vào Supabase → SQL Editor → Run. Chỉ dùng cho project chưa có bảng của web này.
begin;

do $$ begin
  if to_regclass('public.nguoi_dung') is not null then
    raise exception 'Project này đã có bảng nguoi_dung. Dừng lại để không ghi đè dữ liệu.';
  end if;
end $$;

create extension if not exists pgcrypto with schema extensions;
create schema if not exists noibo;

-- ========== BẢNG ==========
create table public.to_chuc (
  id uuid primary key default gen_random_uuid(),
  ten text not null, khau_hieu text, logo text, mau text);
create table public.co_so (
  id uuid primary key default gen_random_uuid(),
  to_chuc_id uuid not null references public.to_chuc on delete cascade,
  ten text not null, created_at timestamptz not null default now());
create table public.lop (
  id uuid primary key default gen_random_uuid(),
  to_chuc_id uuid not null references public.to_chuc on delete cascade,
  ten text not null, nien_khoa text,
  co_so_id uuid references public.co_so on delete set null,
  created_at timestamptz not null default now());
create table public.nguoi_dung (
  id uuid primary key references auth.users on delete cascade,
  to_chuc_id uuid not null references public.to_chuc on delete cascade,
  ho_ten text not null,
  ten_dang_nhap text not null unique,
  vai_tro text not null check (vai_tro in ('admin','gv','hs')),
  lop_id uuid references public.lop on delete set null,
  trang_thai text not null default 'hoat_dong' check (trang_thai in ('hoat_dong','cho_duyet','khoa')),
  truong_nhap text, lop_nhap text,
  created_at timestamptz not null default now());
create table public.gv_lop (
  gv_id uuid references public.nguoi_dung on delete cascade,
  lop_id uuid references public.lop on delete cascade,
  primary key (gv_id, lop_id));
create table noibo.email_khoi_phuc (
  user_id uuid primary key references auth.users on delete cascade, email text not null);

-- Các bảng dưới đây web cần đọc khi đăng nhập; chức năng của chúng làm ở phần sau
create table public.bai (
  id text primary key, to_chuc_id uuid references public.to_chuc on delete cascade,
  tieu_de text, dang text, do_kho int, loai text, de text, lua_chon jsonb, goi_y text,
  created_at timestamptz not null default now());
create table public.bai_nop (
  id bigint generated always as identity primary key,
  user_id uuid references public.nguoi_dung on delete cascade,
  bai_id text references public.bai on delete cascade,
  ket_qua text, at timestamptz not null default now());
create table public.xem_loi_giai (
  user_id uuid references public.nguoi_dung on delete cascade,
  bai_id text references public.bai on delete cascade,
  at timestamptz not null default now(), primary key (user_id, bai_id));
create table public.cuoc_thi (
  id text primary key, to_chuc_id uuid references public.to_chuc on delete cascade,
  ten text, phut int, pids jsonb, lop_ids jsonb, bat_dau timestamptz, ket_thuc timestamptz,
  cong_khai boolean not null default false,
  created_by uuid references public.nguoi_dung on delete set null,
  created_at timestamptz not null default now());
create table public.bai_thi (
  id uuid primary key default gen_random_uuid(),
  cuoc_thi_id text references public.cuoc_thi on delete cascade,
  user_id uuid references public.nguoi_dung on delete cascade,
  started_at timestamptz, ends_at timestamptz, pids jsonb, submitted_at timestamptz,
  score numeric, total numeric, secs int, auto boolean);
create table public.thong_bao (
  id bigint generated always as identity primary key,
  user_id uuid references public.nguoi_dung on delete cascade,
  loai text, noi_dung text, lien_ket text, doi_tuong text,
  da_doc boolean not null default false, created_at timestamptz not null default now());
create table public.ho_so (
  user_id uuid primary key references public.nguoi_dung on delete cascade,
  mau_ten text, gioi_thieu text, anh_dai_dien text, anh_bia text, danh_hieu text, mo_khoa text);

-- ========== HÀM NỘI BỘ ==========
create function noibo.email(p_un text) returns text language sql immutable as
$$ select lower(trim(p_un)) || '@on10.example.com' $$;

create function noibo.org() returns uuid language sql stable security definer set search_path = '' as
$$ select to_chuc_id from public.nguoi_dung where id = auth.uid() and trang_thai = 'hoat_dong' $$;

create function noibo.vai() returns text language sql stable security definer set search_path = '' as
$$ select vai_tro from public.nguoi_dung where id = auth.uid() and trang_thai = 'hoat_dong' $$;

-- Người đang đăng nhập có quản lý lớp này không
create function noibo.quan_ly_lop(p_lop uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lop l where l.id = p_lop and l.to_chuc_id = noibo.org()
     and (noibo.vai() = 'admin' or (noibo.vai() = 'gv' and exists
       (select 1 from public.gv_lop g where g.gv_id = auth.uid() and g.lop_id = l.id)))) $$;

-- Có được sửa/khoá/xoá tài khoản này không (không ai thao tác được lên admin)
create function noibo.can_quan_ly(p_id uuid) returns void language plpgsql security definer set search_path = '' as
$$
declare u public.nguoi_dung;
begin
  select * into u from public.nguoi_dung where id = p_id and to_chuc_id = noibo.org();
  if found and u.vai_tro <> 'admin' then
    if noibo.vai() = 'admin' then return; end if;
    if noibo.vai() = 'gv' and u.vai_tro = 'hs' and (u.lop_id is null or noibo.quan_ly_lop(u.lop_id)) then return; end if;
  end if;
  raise exception 'Không có quyền thao tác trên tài khoản này.';
end $$;

create function noibo.mk_ngau_nhien() returns text language sql volatile set search_path = '' as
$$ select encode(extensions.gen_random_bytes(5), 'hex') $$;

create function noibo.tao_tai_khoan(p_un text, p_mk text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_id uuid := gen_random_uuid(); v_email text := noibo.email(p_un);
begin
  if lower(trim(p_un)) !~ '^[a-z0-9._]{3,24}$' then
    raise exception 'Tên đăng nhập 3–24 ký tự: chữ thường không dấu, số, dấu chấm.'; end if;
  if length(coalesce(p_mk, '')) < 6 then raise exception 'Mật khẩu ít nhất 6 ký tự.'; end if;
  if exists (select 1 from auth.users where email = v_email) then
    raise exception 'Tên đăng nhập đã có người dùng.'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_mk, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now());
  return v_id;
end $$;

-- Tên đăng nhập chưa ai dùng, dựa trên gốc: an, an2, an3…
create function noibo.ten_moi(p_goc text) returns text language plpgsql security definer set search_path = '' as
$$
declare g text := left(regexp_replace(lower(coalesce(p_goc, '')), '[^a-z0-9._]', '', 'g'), 18); t text; i int := 1;
begin
  if length(g) < 3 then g := g || 'hs0'; end if;
  t := g;
  while exists (select 1 from auth.users where email = noibo.email(t)) loop
    i := i + 1; t := g || i;
  end loop;
  return t;
end $$;

-- ========== HÀM WEB GỌI ==========
create function public.trang_thai() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object(
     'ten', (select ten from public.to_chuc limit 1),
     'has_teacher', exists (select 1 from public.nguoi_dung where vai_tro in ('admin','gv'))) $$;

create function public.toi() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('trang_thai', u.trang_thai, 'lop_ten', l.ten)
   from public.nguoi_dung u left join public.lop l on l.id = u.lop_id where u.id = auth.uid() $$;

-- Tạo admin đầu tiên. Chỉ chạy được khi chưa có tài khoản giáo viên.
create function public.thiet_lap(p_to_chuc text, p_lop text, p_nien_khoa text, p_ho_ten text, p_ten_dn text, p_mk text)
returns void language plpgsql security definer set search_path = '' as
$$
declare v_org uuid; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('on10_thiet_lap'));
  if exists (select 1 from public.nguoi_dung where vai_tro in ('admin','gv')) then
    raise exception 'Đã có tài khoản giáo viên. Hãy đăng nhập.'; end if;
  if coalesce(trim(p_to_chuc), '') = '' or coalesce(trim(p_ho_ten), '') = '' then
    raise exception 'Nhập tên trường và họ tên.'; end if;
  insert into public.to_chuc (ten) values (left(trim(p_to_chuc), 80)) returning id into v_org;
  v_id := noibo.tao_tai_khoan(p_ten_dn, p_mk);
  insert into public.nguoi_dung (id, to_chuc_id, ho_ten, ten_dang_nhap, vai_tro)
    values (v_id, v_org, left(trim(p_ho_ten), 40), lower(trim(p_ten_dn)), 'admin');
  if coalesce(trim(p_lop), '') <> '' then
    insert into public.lop (to_chuc_id, ten, nien_khoa) values (v_org, left(trim(p_lop), 40), left(p_nien_khoa, 20));
  end if;
end $$;

create function public.luu_lop(p_id uuid, p_ten text, p_nien_khoa text) returns uuid
language plpgsql security definer set search_path = '' as
$$
declare v_id uuid := p_id;
begin
  if noibo.vai() is null or noibo.vai() = 'hs' then raise exception 'Không có quyền.'; end if;
  if coalesce(trim(p_ten), '') = '' then raise exception 'Nhập tên lớp.'; end if;
  if v_id is null then
    insert into public.lop (to_chuc_id, ten, nien_khoa) values (noibo.org(), left(p_ten, 40), left(p_nien_khoa, 20)) returning id into v_id;
    if noibo.vai() = 'gv' then insert into public.gv_lop values (auth.uid(), v_id); end if;
  else
    if not noibo.quan_ly_lop(v_id) then raise exception 'Không quản lý lớp này.'; end if;
    update public.lop set ten = left(p_ten, 40), nien_khoa = left(p_nien_khoa, 20) where id = v_id;
  end if;
  return v_id;
end $$;

create function public.xoa_lop(p_id uuid) returns void language plpgsql security definer set search_path = '' as
$$ begin
  if not noibo.quan_ly_lop(p_id) then raise exception 'Không quản lý lớp này.'; end if;
  delete from public.lop where id = p_id;
end $$;

create function public.them_hoc_sinh(p_lop uuid, p_ds jsonb) returns jsonb
language plpgsql security definer set search_path = '' as
$$
declare x jsonb; v_un text; v_mk text; v_id uuid; v_ten text; ra jsonb := '[]';
begin
  if not coalesce((p_lop is null and noibo.vai() = 'admin') or noibo.quan_ly_lop(p_lop), false) then
    raise exception 'Không có quyền thêm học sinh vào lớp này.'; end if;
  if jsonb_array_length(p_ds) > 200 then raise exception 'Mỗi lần thêm tối đa 200 học sinh.'; end if;
  for x in select * from jsonb_array_elements(p_ds) loop
    v_ten := left(trim(x->>'ho_ten'), 40);
    v_un := noibo.ten_moi(x->>'goc'); v_mk := noibo.mk_ngau_nhien();
    v_id := noibo.tao_tai_khoan(v_un, v_mk);
    insert into public.nguoi_dung (id, to_chuc_id, ho_ten, ten_dang_nhap, vai_tro, lop_id)
      values (v_id, noibo.org(), v_ten, v_un, 'hs', p_lop);
    ra := ra || jsonb_build_object('name', v_ten, 'username', v_un, 'pass', v_mk);
  end loop;
  return ra;
end $$;

create function public.sua_hoc_sinh(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as
$$
declare v_lop uuid := nullif(p->>'lop_id', '')::uuid;
begin
  perform noibo.can_quan_ly(p_id);
  if p ? 'lop_id' then
    if not coalesce((v_lop is null) or noibo.quan_ly_lop(v_lop), false) then raise exception 'Không quản lý lớp đích.'; end if;
    update public.nguoi_dung set lop_id = v_lop where id = p_id and vai_tro = 'hs';
  end if;
  if coalesce(trim(p->>'ho_ten'), '') <> '' then
    update public.nguoi_dung set ho_ten = left(trim(p->>'ho_ten'), 40) where id = p_id;
  end if;
end $$;

create function public.xoa_hoc_sinh(p_id uuid) returns void language plpgsql security definer set search_path = '' as
$$ begin
  perform noibo.can_quan_ly(p_id);
  delete from auth.users where id = p_id;
end $$;

create function public.dat_lai_mk(p_id uuid) returns text language plpgsql security definer set search_path = '' as
$$
declare v_mk text := noibo.mk_ngau_nhien();
begin
  perform noibo.can_quan_ly(p_id);
  update auth.users set encrypted_password = extensions.crypt(v_mk, extensions.gen_salt('bf')), updated_at = now() where id = p_id;
  delete from auth.sessions where user_id = p_id;
  return v_mk;
end $$;

create function public.khoa_tai_khoan(p_id uuid, p_khoa boolean) returns void
language plpgsql security definer set search_path = '' as
$$ begin
  perform noibo.can_quan_ly(p_id);
  update public.nguoi_dung set trang_thai = case when p_khoa then 'khoa' else 'hoat_dong' end where id = p_id;
  if p_khoa then delete from auth.sessions where user_id = p_id; end if;
end $$;

create function public.duyet_hoc_sinh(p_id uuid) returns void language plpgsql security definer set search_path = '' as
$$ begin
  perform noibo.can_quan_ly(p_id);
  update public.nguoi_dung set trang_thai = 'hoat_dong' where id = p_id;
end $$;

create function public.phan_lop_gv(p_gv uuid, p_lop_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as
$$ begin
  if noibo.vai() is distinct from 'admin' then raise exception 'Chỉ admin được phân lớp.'; end if;
  if not exists (select 1 from public.nguoi_dung where id = p_gv and vai_tro = 'gv' and to_chuc_id = noibo.org()) then
    raise exception 'Không tìm thấy giáo viên.'; end if;
  delete from public.gv_lop where gv_id = p_gv;
  insert into public.gv_lop (gv_id, lop_id)
    select p_gv, id from public.lop where to_chuc_id = noibo.org() and id = any(p_lop_ids);
end $$;

create function public.them_giao_vien(p_ho_ten text, p_goc text, p_lop_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as
$$
declare v_un text; v_mk text := noibo.mk_ngau_nhien(); v_id uuid;
begin
  if noibo.vai() is distinct from 'admin' then raise exception 'Chỉ admin được thêm giáo viên.'; end if;
  v_un := noibo.ten_moi(p_goc);
  v_id := noibo.tao_tai_khoan(v_un, v_mk);
  insert into public.nguoi_dung (id, to_chuc_id, ho_ten, ten_dang_nhap, vai_tro)
    values (v_id, noibo.org(), left(trim(p_ho_ten), 40), v_un, 'gv');
  perform public.phan_lop_gv(v_id, p_lop_ids);
  return jsonb_build_object('name', left(trim(p_ho_ten), 40), 'username', v_un, 'pass', v_mk);
end $$;

create function public.ds_lop_dang_ky() returns jsonb language sql stable set search_path = '' as
$$ select '[]'::jsonb $$;

-- Học sinh tự đăng ký: dùng được ngay, chưa thuộc lớp nào cho đến khi giáo viên xếp lớp
create function public.dang_ky_tu_nhap(p_ho_ten text, p_ten_dn text, p_mk text, p_truong text, p_lop text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as
$$
declare v_org uuid; v_id uuid;
begin
  select id into v_org from public.to_chuc limit 1;
  if v_org is null then raise exception 'Web chưa được thiết lập.'; end if;
  if coalesce(trim(p_ho_ten), '') = '' then raise exception 'Nhập họ và tên.'; end if;
  v_id := noibo.tao_tai_khoan(p_ten_dn, p_mk);
  insert into public.nguoi_dung (id, to_chuc_id, ho_ten, ten_dang_nhap, vai_tro, truong_nhap, lop_nhap)
    values (v_id, v_org, left(trim(p_ho_ten), 40), lower(trim(p_ten_dn)), 'hs', left(p_truong, 80), left(p_lop, 40));
  insert into noibo.email_khoi_phuc values (v_id, lower(trim(p_email)));
  return jsonb_build_object('lop', left(p_lop, 40));
end $$;

create function public.doc_thong_bao(p_id bigint) returns void language sql security definer set search_path = '' as
$$ update public.thong_bao set da_doc = true where user_id = auth.uid() and (p_id is null or id = p_id) $$;

-- Tạm thời trả rỗng, sẽ thay ở phần bài tập và cuộc thi
create function public.gv_bai() returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create function public.gv_bai_nop() returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create function public.bai_nop_cua_toi() returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create function public.dong_bai_qua_han() returns void language sql as $$ select $$;

-- ========== PHÂN QUYỀN: chỉ đọc theo RLS, mọi thao tác ghi đi qua hàm ==========
do $$
declare t text;
begin
  foreach t in array array['to_chuc','co_so','lop','nguoi_dung','gv_lop','bai','bai_nop','xem_loi_giai','cuoc_thi','bai_thi','thong_bao','ho_so'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy xem on public.to_chuc for select to authenticated using (id = noibo.org());
create policy xem on public.co_so for select to authenticated using (to_chuc_id = noibo.org());
create policy xem on public.lop for select to authenticated using (to_chuc_id = noibo.org());
create policy xem on public.nguoi_dung for select to authenticated
  using (id = auth.uid() or (to_chuc_id = noibo.org() and noibo.vai() in ('admin','gv')));
create policy xem on public.gv_lop for select to authenticated
  using (gv_id = auth.uid() or (noibo.vai() = 'admin' and noibo.quan_ly_lop(lop_id)));
create policy xem on public.bai for select to authenticated using (to_chuc_id = noibo.org());
create policy xem on public.bai_nop for select to authenticated using (user_id = auth.uid());
create policy xem on public.xem_loi_giai for select to authenticated using (user_id = auth.uid());
create policy xem on public.cuoc_thi for select to authenticated using (to_chuc_id = noibo.org());
create policy xem on public.bai_thi for select to authenticated using (user_id = auth.uid());
create policy xem on public.thong_bao for select to authenticated using (user_id = auth.uid());
create policy xem on public.ho_so for select to authenticated
  using (user_id in (select id from public.nguoi_dung));

revoke all on schema noibo from public;
revoke execute on all functions in schema noibo from public;
grant usage on schema noibo to authenticated;
grant execute on function noibo.org(), noibo.vai(), noibo.quan_ly_lop(uuid) to authenticated;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'trang_thai','toi','thiet_lap','luu_lop','xoa_lop','them_hoc_sinh','sua_hoc_sinh','xoa_hoc_sinh','dat_lai_mk',
    'khoa_tai_khoan','duyet_hoc_sinh','phan_lop_gv','them_giao_vien','ds_lop_dang_ky','dang_ky_tu_nhap',
    'doc_thong_bao','gv_bai','gv_bai_nop','bai_nop_cua_toi','dong_bai_qua_han'])
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function public.trang_thai(), public.thiet_lap(text,text,text,text,text,text),
  public.ds_lop_dang_ky(), public.dang_ky_tu_nhap(text,text,text,text,text,text) to anon;

notify pgrst, 'reload schema';
commit;
