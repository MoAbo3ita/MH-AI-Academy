-- =====================================================================
-- 12_business.sql — المرحلة 3: أكواد خصم + تنبيه تعدد الأجهزة + لوحة إحصائيات
-- آمن للتشغيل أكتر من مرة. شغّله بعد 11_learning.sql.
-- (العلامة المائية في الواجهة بس، ومش محتاجة قاعدة بيانات)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) أكواد الخصم. السيرفر هو اللي بيحسب السعر بعد الخصم، والطالب بيبعت الكود بس.
-- ---------------------------------------------------------------------
create table if not exists public.coupons (
  code       text primary key check (code ~ '^[A-Z0-9_-]{3,30}$'),
  kind       text not null check (kind in ('percent','amount')),
  value      integer not null check (value > 0),
  applies_to text not null default 'all' check (applies_to in ('all','lesson','pdf','bundle','subscription')),
  expires_at timestamptz,
  max_uses   integer check (max_uses is null or max_uses > 0),
  is_active  boolean not null default true,
  note       text not null default '',
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);
alter table public.coupons enable row level security;
drop policy if exists "coupons_admin" on public.coupons;
create policy "coupons_admin" on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.coupons from anon, authenticated;
grant select, insert, update, delete on public.coupons to authenticated;   -- الأدمن بس بحكم السياسة

alter table public.orders        add column if not exists coupon_code  text;
alter table public.orders        add column if not exists discount_egp integer not null default 0;
alter table public.subscriptions add column if not exists coupon_code  text;
alter table public.subscriptions add column if not exists discount_egp integer not null default 0;

-- عدد مرات الاستخدام = الطلبات اللي مش مرفوضة (لو الطلب اترفض الكود بيرجع متاح)
create or replace function private.coupon_uses(p_code text)
returns integer language sql stable security definer set search_path = public as $$
  select ((select count(*) from public.orders where coupon_code = p_code and status <> 'rejected')
        + (select count(*) from public.subscriptions where coupon_code = p_code and status <> 'rejected'))::int;
$$;
revoke all on function private.coupon_uses(text) from public, anon, authenticated;

-- بيرجع الخصم بالجنيه، أو بيرمي خطأ بسبب واضح. p_lock = يقفل صف الكود (وقت الشراء الفعلي)
create or replace function private.coupon_discount(p_code text, p_target text, p_price integer, p_lock boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare c public.coupons;
begin
  if p_lock then select * into c from public.coupons where code = p_code for update;
  else select * into c from public.coupons where code = p_code; end if;
  if not found or not c.is_active then raise exception 'كود الخصم غير صحيح'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'كود الخصم منتهي'; end if;
  if c.applies_to <> 'all' and c.applies_to <> p_target then raise exception 'كود الخصم ده مش للنوع ده من المحتوى'; end if;
  if c.max_uses is not null and private.coupon_uses(p_code) >= c.max_uses then raise exception 'كود الخصم خلص عدد مرات استخدامه'; end if;
  return least(p_price, case when c.kind = 'percent' then (p_price * c.value) / 100 else c.value end);
end; $$;
revoke all on function private.coupon_discount(text, text, integer, boolean) from public, anon, authenticated;

-- تريجر بيشتغل بعد تريجر السعر (الترتيب أبجدي: orders_before_insert ثم zz_coupon)
create or replace function private.apply_coupon()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare v_target text; v_disc integer;
begin
  new.coupon_code := nullif(upper(trim(coalesce(new.coupon_code, ''))), '');
  new.discount_egp := 0;
  if new.coupon_code is null then return new; end if;
  v_target := case when TG_TABLE_NAME = 'subscriptions' then 'subscription' else new.item_type end;
  v_disc := private.coupon_discount(new.coupon_code, v_target, new.amount_egp, true);
  new.discount_egp := v_disc;
  new.amount_egp := new.amount_egp - v_disc;
  return new;
end; $$;
revoke all on function private.apply_coupon() from public, anon, authenticated;
drop trigger if exists zz_coupon on public.orders;
create trigger zz_coupon before insert on public.orders for each row execute function private.apply_coupon();
drop trigger if exists zz_coupon on public.subscriptions;
create trigger zz_coupon before insert on public.subscriptions for each row execute function private.apply_coupon();

-- معاينة السعر للطالب قبل ما يبعت (نفس حساب السيرفر)
create or replace function public.check_coupon(p_code text, p_target text, p_price integer)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v integer;
begin
  if auth.uid() is null then raise exception 'غير مسموح'; end if;
  if p_target not in ('lesson','pdf','bundle','subscription') or p_price is null or p_price < 0 then raise exception 'بيانات غير صالحة'; end if;
  v := private.coupon_discount(upper(trim(p_code)), p_target, p_price, false);
  return jsonb_build_object('discount', v, 'final', p_price - v);
end; $$;
revoke all on function public.check_coupon(text, text, integer) from public, anon;
grant execute on function public.check_coupon(text, text, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 2) تعدد الأجهزة: تنبيه للأدمن بس (مفيش منع)
-- ---------------------------------------------------------------------
create table if not exists public.user_devices (
  user_id    uuid not null references auth.users(id) on delete cascade,
  device_id  text not null check (device_id ~ '^[A-Za-z0-9-]{8,64}$'),
  user_agent text not null default '',
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (user_id, device_id)
);
alter table public.user_devices enable row level security;
drop policy if exists "user_devices_admin" on public.user_devices;
create policy "user_devices_admin" on public.user_devices for select to authenticated using (public.is_admin());
revoke all on public.user_devices from anon, authenticated;
grant select on public.user_devices to authenticated;

create or replace function public.touch_device(p_device text, p_ua text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_device !~ '^[A-Za-z0-9-]{8,64}$' then return; end if;
  insert into public.user_devices (user_id, device_id, user_agent) values (auth.uid(), p_device, left(coalesce(p_ua, ''), 200))
  on conflict (user_id, device_id) do update set last_seen = now(), user_agent = excluded.user_agent;
end; $$;
revoke all on function public.touch_device(text, text) from public, anon;
grant execute on function public.touch_device(text, text) to authenticated;

-- الطلاب اللي حسابهم اتفتح من أكتر من جهازين في آخر 7 أيام
create or replace function private.multi_device_students()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'phone', p.phone, 'devices', d.n) order by d.n desc), '[]')
    from (select user_id, count(*)::int n from public.user_devices where last_seen > now() - interval '7 days' group by user_id having count(*) > 2) d
    join public.profiles p on p.id = d.user_id where p.role = 'student';
$$;
revoke all on function private.multi_device_students() from public, anon, authenticated;

-- التقرير اليومي بقى فيه قايمة تعدد الأجهزة
create or replace function private.send_daily_report()
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v jsonb;
begin
  v := private.daily_report_data();
  begin v := v || jsonb_build_object('multi_device', private.multi_device_students());
  exception when others then raise warning 'multi_device skipped: %', sqlerrm; end;
  perform private.notify('daily_report', jsonb_build_object('report', v));
  return v;
end; $$;
revoke all on function private.send_daily_report() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) لوحة الإحصائيات (للأدمن)
-- ---------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  return jsonb_build_object(
    'revenue_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'orders', o, 'subscriptions', s) order by m), '[]')
        from (select m,
                (select coalesce(sum(amount_egp), 0) from public.orders where status = 'approved' and date_trunc('month', coalesce(reviewed_at, created_at)) = m)::int o,
                (select coalesce(sum(amount_egp), 0) from public.subscriptions where status = 'approved' and date_trunc('month', coalesce(reviewed_at, created_at)) = m)::int s
              from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m) x),
    'signups_by_week', (
      select coalesce(jsonb_agg(jsonb_build_object('week', to_char(w, 'MM-DD'), 'accounts', a, 'registrations', r) order by w), '[]')
        from (select w,
                (select count(*) from public.profiles where role = 'student' and date_trunc('week', created_at) = w)::int a,
                (select count(*) from public.registrations where date_trunc('week', created_at) = w)::int r
              from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w) y),
    'top_lessons', (
      select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'sales', t.n) order by t.n desc), '[]')
        from (select l.title, count(*)::int n from public.orders o join public.lessons l on l.id = o.item_id
               where o.status = 'approved' and o.item_type in ('lesson','bundle') group by l.title order by n desc limit 5) t),
    'active_subscribers', (select count(*) from public.profiles where role = 'student' and subscribed_until > now()),
    'total_students', (select count(*) from public.profiles where role = 'student'),
    'pending_orders', (select count(*) from public.orders where status = 'pending') + (select count(*) from public.subscriptions where status = 'pending'),
    'coupons', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'uses', private.coupon_uses(code),
                  'discount', (select coalesce(sum(discount_egp), 0) from public.orders where coupon_code = c.code and status = 'approved')
                            + (select coalesce(sum(discount_egp), 0) from public.subscriptions where coupon_code = c.code and status = 'approved'))
                  order by created_at desc), '[]') from public.coupons c),
    'multi_device', private.multi_device_students());
end; $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------
-- التحقق بعد التشغيل:
--   select public.admin_stats();   -- (من حساب الأدمن في الموقع)
--   select tgname from pg_trigger where tgname = 'zz_coupon';   -- صفّين
-- =====================================================================
