-- =====================================================================
-- MH AI Academy — الخطوة 8
--   • الصفوف بقت قابلة للإضافة من لوحة التحكم (أي صف في أي مرحلة تعليمية)
--   • دوال للأدمن بتجيب الطلبات/الاشتراكات مع بيانات الطالب في طلب واحد (أسرع)
-- شغّله بعد 01..07. آمن لإعادة التشغيل.
-- =====================================================================

-- 1) جدول الصفوف
create table if not exists public.grades (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique check (char_length(trim(name)) between 2 and 60),
  whatsapp_group text not null default '' check (char_length(whatsapp_group) <= 300),
  sort_order     integer not null default 100,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);
alter table public.grades enable row level security;
drop policy if exists "grades_select" on public.grades;
create policy "grades_select" on public.grades for select to anon, authenticated using (true);
drop policy if exists "grades_admin_write" on public.grades;
create policy "grades_admin_write" on public.grades for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.grades from anon, authenticated;
grant select on public.grades to anon, authenticated;
grant insert, update, delete on public.grades to authenticated;

-- الصفين الحاليين (ومعاهم لينكات جروبات الواتساب الموجودة في الإعدادات)
insert into public.grades (name, whatsapp_group, sort_order)
select 'الصف الأول الثانوي', coalesce((select value from public.settings where key = 'group_link_g1'), ''), 10
on conflict (name) do nothing;
insert into public.grades (name, whatsapp_group, sort_order)
select 'الصف الثاني الثانوي', coalesce((select value from public.settings where key = 'group_link_g2'), ''), 20
on conflict (name) do nothing;

-- 2) شيل القيود الثابتة (الصفين بس) من الجداول، واستبدلها بفحص على جدول الصفوف
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
      from pg_constraint c
     where c.contype = 'c'
       and c.conrelid in ('public.profiles'::regclass, 'public.lessons'::regclass, 'public.pdf_files'::regclass,
                          'public.plans'::regclass, 'public.registrations'::regclass, 'public.subscriptions'::regclass)
       and pg_get_constraintdef(c.oid) like '%الصف%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

create or replace function private.check_grade()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.grade is null then return new; end if;
  if new.grade = 'all' and tg_table_name in ('lessons', 'pdf_files', 'plans') then return new; end if;
  if tg_op = 'UPDATE' and new.grade is not distinct from old.grade then return new; end if;   -- ما نوقّفش تعديل صفوف قديمة
  if tg_table_name in ('lessons', 'pdf_files', 'plans') then
    -- المحتوى: أي صف موجود (حتى المخفي)
    if not exists (select 1 from public.grades g where g.name = new.grade) then raise exception 'الصف غير موجود'; end if;
  else
    -- التسجيل/الاشتراك/حساب الطالب: الصف لازم يكون ظاهر
    if not exists (select 1 from public.grades g where g.name = new.grade and g.is_active) then raise exception 'الصف غير متاح'; end if;
  end if;
  return new;
end; $$;
revoke all on function private.check_grade() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'lessons', 'pdf_files', 'plans', 'registrations', 'subscriptions'] loop
    execute format('drop trigger if exists check_grade on public.%I', t);
    execute format('create trigger check_grade before insert or update of grade on public.%I for each row execute function private.check_grade()', t);
  end loop;
end $$;

-- 3) التسجيل التلقائي للطالب: يقبل أي صف ظاهر (مش الصفين بس)
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_grade  text := nullif(new.raw_user_meta_data->>'grade', '');
  v_parent text := coalesce(trim(new.raw_user_meta_data->>'parent_phone'), '');
begin
  insert into public.profiles (id, full_name, phone, parent_phone, grade)
  values (
    new.id,
    coalesce(trim(new.raw_user_meta_data->>'full_name'), ''),
    coalesce(trim(new.raw_user_meta_data->>'phone'), ''),
    case when v_parent ~ '^01[0125][0-9]{8}$' then v_parent else '' end,
    case when exists (select 1 from public.grades g where g.name = v_grade and g.is_active) then v_grade else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 4) حذف صف: بس لو مش مستخدم (غير كده اخفيه)
create or replace function public.delete_grade(p_name text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  if exists (select 1 from public.profiles where grade = p_name)
     or exists (select 1 from public.lessons where grade = p_name)
     or exists (select 1 from public.pdf_files where grade = p_name)
     or exists (select 1 from public.plans where grade = p_name)
     or exists (select 1 from public.registrations where grade = p_name)
     or exists (select 1 from public.subscriptions where grade = p_name) then
    raise exception 'الصف مستخدم في بيانات موجودة، اخفِه بدل الحذف';
  end if;
  delete from public.grades where name = p_name;
end;
$$;
revoke all on function public.delete_grade(text) from public, anon;
grant execute on function public.delete_grade(text) to authenticated;

-- 5) سرعة لوحة التحكم: الطلبات/الاشتراكات + بيانات الطالب في طلب واحد
create or replace function public.admin_orders(p_status text default 'all', p_limit integer default 300)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.ts desc) from (
      select o.created_at as ts,
             to_jsonb(o) || jsonb_build_object('student', jsonb_build_object(
               'full_name', coalesce(p.full_name, ''), 'phone', coalesce(p.phone, ''),
               'parent_phone', coalesce(p.parent_phone, ''), 'grade', p.grade)) as j
        from public.orders o left join public.profiles p on p.id = o.user_id
       where p_status is null or p_status = 'all' or o.status = p_status
       order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 300), 1000))
    ) x), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_orders(text, integer) from public, anon;
grant execute on function public.admin_orders(text, integer) to authenticated;

create or replace function public.admin_subscriptions(p_status text default 'all', p_limit integer default 300)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.ts desc) from (
      select s.created_at as ts,
             to_jsonb(s) || jsonb_build_object('student', jsonb_build_object(
               'full_name', coalesce(p.full_name, ''), 'phone', coalesce(p.phone, ''),
               'parent_phone', coalesce(p.parent_phone, ''), 'grade', p.grade,
               'subscribed_until', p.subscribed_until)) as j
        from public.subscriptions s left join public.profiles p on p.id = s.user_id
       where p_status is null or p_status = 'all' or s.status = p_status
       order by s.created_at desc limit greatest(1, least(coalesce(p_limit, 300), 1000))
    ) x), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_subscriptions(text, integer) from public, anon;
grant execute on function public.admin_subscriptions(text, integer) to authenticated;
