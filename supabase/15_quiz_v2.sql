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
drop function if exists public.lesson_quiz(uuid);
create function public.lesson_quiz(p_lesson uuid)
returns table (id uuid, question text, options text[], kind text, qtype text, code text)
language sql stable security definer set search_path = public
as $$
  select q.id, q.question, q.options, q.kind, q.qtype, q.code from public.quiz_questions q
   where q.lesson_id = p_lesson and public.has_access('lesson', p_lesson)
   order by q.sort_order, q.created_at;
$$;
revoke all on function public.lesson_quiz(uuid) from public, anon;
grant execute on function public.lesson_quiz(uuid) to authenticated;

-- 4) التصحيح على السيرفر. p_answers = {"<id>": رقم الاختيار | "نص الإجابة"}
--    الاختيار بيتصحح. "اكتب الناتج" بيتصحح بمقارنة الناتج (من غير مسافات وبتجاهل نوع التنصيص).
--    المقالي (عرّف/اذكر/وظيفة) مابيتحسبش في الدرجة: الطالب بيقارن إجابته بالنموذجية.
create or replace function private.quiz_norm(t text) returns text language sql immutable as $$
  select lower(replace(regexp_replace(coalesce(t, ''), '\s+', '', 'g'), '"', ''''));
$$;

create or replace function public.submit_quiz(p_lesson uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_total int; v_score int; v_results jsonb;
begin
  if auth.uid() is null or not public.has_access('lesson', p_lesson) then raise exception 'غير مسموح'; end if;
  if jsonb_typeof(coalesce(p_answers, 'null')) <> 'object' then raise exception 'إجابات غير صالحة'; end if;
  if not exists (select 1 from public.quiz_questions where lesson_id = p_lesson) then raise exception 'الحصة دي مفيهاش اختبار'; end if;

  with g as (
    select q.*, p_answers->>q.id::text as given,
           (q.kind = 'mcq' or q.qtype = 'code_output_written') as graded
      from public.quiz_questions q where q.lesson_id = p_lesson
  ), r as (
    select g.*,
           case when g.kind = 'mcq' then (case when g.given ~ '^\d{1,2}$' then g.given::int end) end as chosen,
           case when g.kind = 'mcq' then (g.given ~ '^\d{1,2}$' and g.given::int = g.correct)
                when g.qtype = 'code_output_written' then (g.given is not null and private.quiz_norm(g.given) = private.quiz_norm(g.answer_text))
           end as ok
      from g
  )
  select count(*) filter (where graded)::int,
         count(*) filter (where ok)::int,
         coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'kind', kind, 'graded', graded, 'ok', ok, 'correct', correct, 'chosen', chosen,
           'given', case when kind = 'written' then left(coalesce(given, ''), 500) end,
           'answer_text', answer_text, 'explanation', explanation) order by sort_order, created_at), '[]')
    into v_total, v_score, v_results from r;

  insert into public.quiz_attempts (user_id, lesson_id, score, total, answers) values (auth.uid(), p_lesson, v_score, v_total, p_answers);
  return jsonb_build_object('score', v_score, 'total', v_total, 'results', v_results);
end;
$$;
revoke all on function public.submit_quiz(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated;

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
