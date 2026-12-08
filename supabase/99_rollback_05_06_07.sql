-- =====================================================================
-- MH AI Academy — تراجع عن التحديثات 05 و06 و07 (Rollback)
-- ⚠️ خد نسخة احتياطية الأول (شوف الشرح في الأسفل).
-- بيمسح: الإيميلات التلقائية، الباقات، عدّاد المشاهدة، التنبيهات، وإعدادات الإيميل (private.config).
-- مش بيمسح: الطلبات والطلاب والحصص نفسها.
-- بعد ما تشغّله: شغّل 03_registration_control.sql ثم 04_cms_plans_drive.sql مرة تانية
--   (ده بيرجّع دوال has_access و orders_before_insert لنسختها الأصلية).
-- ملاحظات:
--   • أي طلب «باقة» اتشرى قبل التراجع هيفضل موجود، لكن الصلاحية بتاعته هتقفل بعد التراجع.
--   • ملفات الحصص (lesson_only) هتفضل في جدول pdf_files وهتظهر في قسم «الملفات».
-- =====================================================================

-- 1) إيقاف الجدولة
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'mh-expiry-checks';
exception when others then null; end $$;

-- 2) التريجرز
drop trigger if exists notify_registration     on public.registrations;
drop trigger if exists notify_signup           on public.profiles;
drop trigger if exists notify_order_insert     on public.orders;
drop trigger if exists notify_order_update     on public.orders;
drop trigger if exists notify_sub_insert       on public.subscriptions;
drop trigger if exists notify_sub_update       on public.subscriptions;
drop trigger if exists notify_subscribed_until on public.profiles;
drop trigger if exists lessons_sync_file       on public.lessons;
drop trigger if exists lessons_drop_file       on public.lessons;

-- 3) الدوال الجديدة + schema الإيميلات (فيه جدول الإعدادات السرية)
drop function if exists public.mark_lesson_viewed(uuid);
drop function if exists public.student_progress();
drop function if exists public.revoke_subscription(uuid, text);
drop schema if exists private cascade;

-- 4) الجداول والأعمدة
drop table if exists public.lesson_views;
alter table public.profiles      drop column if exists expiry_warned_for;
alter table public.profiles      drop column if exists expiry_notified_for;
alter table public.registrations drop column if exists email;
alter table public.pdf_files     drop column if exists lesson_only;
alter table public.lessons       drop column if exists bundle_price_egp;
alter table public.lessons       drop column if exists pdf_id;

-- 5) نوع الطلب يرجع (حصة / ملف) — NOT VALID عشان أي طلبات «باقة» قديمة ما توقّفش العملية
alter table public.orders drop constraint if exists orders_item_type_check;
alter table public.orders add constraint orders_item_type_check check (item_type in ('lesson','pdf')) not valid;

-- 6) صلاحيات الدوال: رجّع revoke_subscription(uuid) و غيرها لوضعها الافتراضي (التحديث 07 كان بيشددها)
grant execute on function public.review_subscription(uuid, text, text, integer) to anon, authenticated;
grant execute on function public.grant_subscription(uuid, integer)             to anon, authenticated;
grant execute on function public.revoke_subscription(uuid)                      to anon, authenticated;

-- الخطوة الجاية: شغّل 03 ثم 04 تاني (بيرجّعوا has_access و orders_before_insert الأصليين).
--
-- نسخة احتياطية قبل أي تراجع: Supabase (الخطة المجانية مفيهاش Backups تلقائية):
--   Table Editor ← افتح كل جدول (profiles, orders, subscriptions, lessons, pdf_files, registrations, plans, settings)
--   ← زرار Export ← Export as CSV. احتفظ بالملفات.
