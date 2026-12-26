-- =====================================================================
-- 15_quiz_v2.sql — امتحانات بنظام المستر: اختيار من متعدد + أسئلة مكتوبة + شرح لكل سؤال
--   + جدول المنهج (نص الدروس اللي توليد الأسئلة بيشتغل منه — للأدمن بس)
--   + الصف الثالث الإعدادي (مخفي لحد ما المستر يظهره من تبويب الصفوف)
-- آمن للتشغيل أكتر من مرة. الأسئلة القديمة بتفضل شغالة (بتبقى kind = 'mcq').
-- =====================================================================

-- 1) الصف الثالث الإعدادي (مخفي)
insert into public.grades (name, sort_order, is_active)
values ('الصف الثالث الإعدادي', 5, false)
on conflict (name) do nothing;

-- 2) أنواع الأسئلة
alter table public.quiz_questions add column if not exists kind        text not null default 'mcq';
alter table public.quiz_questions add column if not exists qtype       text not null default 'mcq_concept';
alter table public.quiz_questions add column if not exists level       text not null default '';
alter table public.quiz_questions add column if not exists code        text not null default '';
alter table public.quiz_questions add column if not exists answer_text text not null default '';
alter table public.quiz_questions add column if not exists explanation text not null default '';
alter table public.quiz_questions alter column options drop not null;
alter table public.quiz_questions alter column correct drop not null;

-- نشيل قيود الشكل القديمة (اختيارات إجبارية) ونحط قيد واحد بيفرّق بين الاختيار والمكتوب
do $$ declare r record; begin
  for r in select conname from pg_constraint where conrelid = 'public.quiz_questions'::regclass and contype = 'c'
  loop execute format('alter table public.quiz_questions drop constraint %I', r.conname); end loop;
end $$;
alter table public.quiz_questions add constraint quiz_questions_shape check (
  length(trim(question)) between 2 and 1000
  and kind in ('mcq', 'written')
  and char_length(qtype) <= 40 and char_length(level) <= 20
  and char_length(code) <= 3000 and char_length(answer_text) <= 1500 and char_length(explanation) <= 1500
  and (
    (kind = 'mcq' and coalesce(array_length(options, 1), 0) between 2 and 6 and correct is not null and correct >= 0 and correct < array_length(options, 1))
    or (kind = 'written' and length(trim(answer_text)) > 0)
  )
);

-- 3) أسئلة الحصة للطالب (من غير الإجابات ولا الشرح)

-- 4) التصحيح على السيرفر. p_answers = {"<id>": رقم الاختيار | "نص الإجابة"}
--    الاختيار بيتصحح. "اكتب الناتج" بيتصحح بمقارنة الناتج (من غير مسافات وبتجاهل نوع التنصيص).
--    المقالي (عرّف/اذكر/وظيفة) مابيتحسبش في الدرجة: الطالب بيقارن إجابته بالنموذجية.
create or replace function private.quiz_norm(t text) returns text language sql immutable as $$
  select lower(replace(regexp_replace(coalesce(t, ''), '\s+', '', 'g'), '"', ''''));
$$;

-- 5) المنهج: نص كل درس (من مذكرة المستر) — توليد الأسئلة بيقرأ منه. للأدمن بس.
create table if not exists public.curriculum (
  id         uuid primary key default gen_random_uuid(),
  grade      text not null check (char_length(grade) between 2 and 60),
  unit       integer not null default 1,
  title      text not null check (char_length(trim(title)) between 2 and 200),
  body       text not null check (char_length(body) between 50 and 60000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.curriculum enable row level security;
drop policy if exists "curriculum_admin" on public.curriculum;
create policy "curriculum_admin" on public.curriculum for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.curriculum from anon, authenticated;
grant select, insert, update, delete on public.curriculum to authenticated;

-- 6) ربط الحصة بدرس من المنهج (عشان الامتحان يتعمل لوحده من المذكرة)
alter table public.lessons add column if not exists curriculum_id uuid references public.curriculum(id) on delete set null;
