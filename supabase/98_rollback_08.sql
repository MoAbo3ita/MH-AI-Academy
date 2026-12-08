-- =====================================================================
-- MH AI Academy — تراجع عن التحديث 08 (الصفوف المفتوحة + دوال السرعة)
-- ⚠️ خد نسخة احتياطية الأول (Table Editor ← Export as CSV).
-- لو هتتراجع عن 05/06/07 كمان: شغّل ده الأول، وبعدين 99_rollback_05_06_07.sql.
-- بعد التشغيل: شغّل 03_registration_control.sql تاني (بيرجّع handle_new_user الأصلي).
-- ملاحظة: أي بيانات اتسجلت بصف جديد (غير الصفين الأصليين) هتفضل موجودة،
--         بس القيود الجديدة بتتحط NOT VALID عشان ما توقّفش العملية.
-- =====================================================================

-- 1) فحص الصف الديناميكي
do $$
declare t text;
begin
  foreach t in array array['profiles', 'lessons', 'pdf_files', 'plans', 'registrations', 'subscriptions'] loop
    execute format('drop trigger if exists check_grade on public.%I', t);
  end loop;
end $$;
drop function if exists private.check_grade();

-- 2) الدوال
drop function if exists public.admin_orders(text, integer);
drop function if exists public.admin_subscriptions(text, integer);
drop function if exists public.delete_grade(text);

-- 3) القيود الأصلية (الصفين بس) — NOT VALID عشان البيانات اللي بصفوف جديدة ما توقّفش التراجع
alter table public.profiles      add constraint profiles_grade_check      check (grade is null or grade in ('الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;
alter table public.lessons       add constraint lessons_grade_check       check (grade in ('all','الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;
alter table public.pdf_files     add constraint pdf_files_grade_check     check (grade in ('all','الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;
alter table public.plans         add constraint plans_grade_check         check (grade in ('all','الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;
alter table public.registrations add constraint registrations_grade_check check (grade in ('الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;
alter table public.subscriptions add constraint subscriptions_grade_check check (grade in ('الصف الأول الثانوي','الصف الثاني الثانوي')) not valid;

-- 4) جدول الصفوف (لينكات الجروبات الأصلية لسه في جدول settings)
drop table if exists public.grades;

-- الخطوة الجاية: شغّل 03_registration_control.sql تاني.
