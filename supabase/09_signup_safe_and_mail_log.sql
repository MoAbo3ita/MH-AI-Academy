-- =====================================================================
-- MH AI Academy — الخطوة 9: تسجيل آمن + سجل إشعارات + إيميل إجباري
--   • أي مشكلة في الإشعارات (إيميل/ويب هوك) عمرها ما توقّف إنشاء حساب أو تسجيل أو طلب أو قبول
--   • سجل لكل إشعار: private.mail_log (بتشوف منه الإيميل اتبعت ولا فشل ولماذا)
--   • الإيميل إجباري في صفحة التسجيل العام (من السيرفر كمان)
-- شغّله بعد 01..08. آمن لإعادة التشغيل.
-- =====================================================================

-- 1) سجل الإشعارات
create table if not exists private.mail_log (
  id            bigserial primary key,
  created_at    timestamptz not null default now(),
  event         text not null,
  student_email text,
  request_id    bigint,      -- رقم طلب pg_net (تقدر تطابقه مع net._http_response)
  error         text
);
create index if not exists mail_log_created_idx on private.mail_log (created_at desc);
revoke all on private.mail_log from public, anon, authenticated;

-- 5) الإيميل إجباري في التسجيل العام (للتسجيلات الجديدة بس؛ القديمة سليمة)
create or replace function private.require_registration_email()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.email is null or btrim(new.email) = '' then raise exception 'الإيميل إجباري'; end if;
  new.email := lower(btrim(new.email));
  return new;
end; $$;
revoke all on function private.require_registration_email() from public, anon, authenticated;
drop trigger if exists registrations_require_email on public.registrations;
create trigger registrations_require_email before insert on public.registrations for each row execute function private.require_registration_email();
