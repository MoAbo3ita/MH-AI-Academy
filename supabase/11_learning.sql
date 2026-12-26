-- =====================================================================
-- 11_learning.sql — المرحلة 2: اختبار لكل حصة + واجبات + تقرير ولي الأمر + شهادة إتمام
-- آمن للتشغيل أكتر من مرة. شغّله بعد 10_ops_report.sql.
-- =====================================================================
set check_function_bodies = off;   -- الدوال هنا بآخر شكل ليها، وبعضها بيستخدم جداول من ملفات بعد كده

-- ---------------------------------------------------------------------
-- 1) أسئلة الاختبار (اختيار من متعدد). الجدول للأدمن بس: الإجابة الصح عمرها ما بتوصل للطالب.
-- ---------------------------------------------------------------------
create table if not exists public.quiz_questions (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  question   text not null check (length(trim(question)) between 2 and 1000),
  options    text[] not null check (array_length(options, 1) between 2 and 6),
  correct    integer not null check (correct >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (correct < array_length(options, 1))
);
create index if not exists quiz_questions_lesson_idx on public.quiz_questions(lesson_id, sort_order);
alter table public.quiz_questions enable row level security;
drop policy if exists "quiz_questions_admin" on public.quiz_questions;
create policy "quiz_questions_admin" on public.quiz_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.quiz_questions from anon, authenticated;
grant select, insert, update, delete on public.quiz_questions to authenticated;

create table if not exists public.quiz_attempts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  score      integer not null,
  total      integer not null,
  answers    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists quiz_attempts_user_idx on public.quiz_attempts(user_id, lesson_id);
alter table public.quiz_attempts enable row level security;
drop policy if exists "quiz_attempts_select" on public.quiz_attempts;
create policy "quiz_attempts_select" on public.quiz_attempts for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.quiz_attempts from anon, authenticated;
grant select on public.quiz_attempts to authenticated;   -- الإضافة من submit_quiz بس

-- أسئلة الحصة للطالب (من غير الإجابة الصح) — لازم يكون له وصول للحصة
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

-- ---------------------------------------------------------------------
-- 2) الواجبات: نص الواجب في الحصة نفسها، والطالب يرفع ملف واحد (يقدر يبدّله لحد ما يتصحح)
-- ---------------------------------------------------------------------
alter table public.lessons add column if not exists homework text;   -- null = الحصة مالهاش واجب

create table if not exists public.submissions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  file_path  text not null,
  note       text not null default '' check (length(note) <= 500),
  status     text not null default 'submitted' check (status in ('submitted','graded')),
  score      integer check (score is null or score between 0 and 100),
  feedback   text not null default '' check (length(feedback) <= 1000),
  created_at timestamptz not null default now(),
  graded_at  timestamptz,
  unique (user_id, lesson_id)
);
alter table public.submissions enable row level security;
drop policy if exists "submissions_select" on public.submissions;
create policy "submissions_select" on public.submissions for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.submissions from anon, authenticated;
grant select on public.submissions to authenticated;   -- الكتابة من الدوال بس

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('homework', 'homework', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- الطالب يرفع ويقرأ ويمسح جوه فولدر باسم حسابه بس، والأدمن يقرأ ويمسح الكل
drop policy if exists "homework_insert_own" on storage.objects;
create policy "homework_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'homework' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "homework_read" on storage.objects;
create policy "homework_read" on storage.objects for select to authenticated
  using (bucket_id = 'homework' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "homework_delete" on storage.objects;
create policy "homework_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'homework' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- تسليم/استبدال الواجب. بترجع مسار الملف القديم (لو موجود) عشان الواجهة تمسحه.
create or replace function public.submit_homework(p_lesson uuid, p_path text, p_note text default '')
returns text
language plpgsql security definer set search_path = public
as $$
declare v_old public.submissions; v_had boolean;
begin
  if auth.uid() is null or not public.has_access('lesson', p_lesson) then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from public.lessons where id = p_lesson and coalesce(trim(homework), '') <> '') then raise exception 'الحصة دي مالهاش واجب'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> auth.uid()::text or p_path like '%..%' then raise exception 'مسار الملف غير صالح'; end if;
  select * into v_old from public.submissions where user_id = auth.uid() and lesson_id = p_lesson;
  v_had := found;
  if v_had and v_old.status = 'graded' then raise exception 'الواجب اتصحح خلاص ومينفعش يتبدّل'; end if;
  insert into public.submissions (user_id, lesson_id, file_path, note) values (auth.uid(), p_lesson, p_path, left(coalesce(trim(p_note), ''), 500))
  on conflict (user_id, lesson_id) do update set file_path = excluded.file_path, note = excluded.note, created_at = now();
  return case when v_had and v_old.file_path <> p_path then v_old.file_path end;
end;
$$;
revoke all on function public.submit_homework(uuid, text, text) from public, anon;
grant execute on function public.submit_homework(uuid, text, text) to authenticated;

-- الأدمن يصحح (الدرجة من 100) + إيميل للطالب
create or replace function public.grade_homework(p_id uuid, p_score integer, p_feedback text default '')
returns void
language plpgsql security definer set search_path = public, private
as $$
declare s public.submissions;
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  if p_score is null or p_score < 0 or p_score > 100 then raise exception 'الدرجة لازم من 0 لـ 100'; end if;
  update public.submissions set status = 'graded', score = p_score, feedback = left(coalesce(trim(p_feedback), ''), 1000), graded_at = now()
   where id = p_id returning * into s;
  if not found then raise exception 'الواجب مش موجود'; end if;
  begin
    perform private.notify('homework_graded', jsonb_build_object(
      'student', private.student_json(s.user_id),
      'homework', jsonb_build_object('lesson', (select title from public.lessons where id = s.lesson_id), 'score', s.score, 'feedback', s.feedback)));
  exception when others then raise warning 'notify skipped (homework_graded): %', sqlerrm;
  end;
end;
$$;
revoke all on function public.grade_homework(uuid, integer, text) from public, anon;
grant execute on function public.grade_homework(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) تقرير ولي الأمر (للأدمن): الحصص + الاختبارات + الواجبات لطالب واحد
-- ---------------------------------------------------------------------
create or replace function public.student_report(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  select * into p from public.profiles where id = p_user;
  if not found then raise exception 'الطالب مش موجود'; end if;
  return jsonb_build_object(
    'name', p.full_name, 'grade', p.grade, 'parent_phone', p.parent_phone,
    'watched', (select count(*) from public.lesson_views v join public.lessons l on l.id = v.lesson_id where v.user_id = p_user and l.is_published),
    'total', (select count(*) from public.lessons l where l.is_published and (l.grade = 'all' or l.grade = p.grade)),
    'quizzes', coalesce((select jsonb_agg(jsonb_build_object('lesson', l.title, 'score', b.score, 'total', b.total) order by l.sort_order)
                 from (select distinct on (lesson_id) lesson_id, score, total from public.quiz_attempts
                        where user_id = p_user order by lesson_id, score::numeric / total desc, created_at desc) b
                 join public.lessons l on l.id = b.lesson_id), '[]'),
    'homework', coalesce((select jsonb_agg(jsonb_build_object('lesson', l.title, 'status', s.status, 'score', s.score) order by l.sort_order)
                 from public.submissions s join public.lessons l on l.id = s.lesson_id where s.user_id = p_user), '[]'),
    'homework_missing', (select count(*) from public.lessons l join public.lesson_views v on v.lesson_id = l.id and v.user_id = p_user
                          where l.is_published and coalesce(trim(l.homework), '') <> ''
                            and not exists (select 1 from public.submissions s where s.user_id = p_user and s.lesson_id = l.id)));
end;
$$;
revoke all on function public.student_report(uuid) from public, anon;
grant execute on function public.student_report(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4) شهادة الإتمام: كل حصص صفّه المنشورة اتشافت + نجح (50% أو أكتر) في كل اختبار موجود
-- ---------------------------------------------------------------------
create table if not exists public.certificates (
  code      text primary key,
  user_id   uuid not null references auth.users(id) on delete cascade,
  grade     text not null,
  full_name text not null,
  issued_at timestamptz not null default now(),
  unique (user_id, grade)
);
alter table public.certificates enable row level security;
drop policy if exists "certificates_select" on public.certificates;
create policy "certificates_select" on public.certificates for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.certificates from anon, authenticated;
grant select on public.certificates to authenticated;

-- {ok:true, code, name, grade, issued_at} أو {ok:false, watched, total, quizzes_left}
create or replace function public.my_certificate()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare p public.profiles; v_total int; v_watched int; v_quiz_left int; c public.certificates;
begin
  if auth.uid() is null then raise exception 'غير مسموح'; end if;
  select * into p from public.profiles where id = auth.uid();
  if p.grade is null then return jsonb_build_object('ok', false, 'watched', 0, 'total', 0, 'quizzes_left', 0); end if;
  select count(*)::int,
         count(*) filter (where exists (select 1 from public.lesson_views v where v.user_id = p.id and v.lesson_id = l.id))::int,
         count(*) filter (where exists (select 1 from public.quiz_questions q where q.lesson_id = l.id)
                            and not exists (select 1 from public.quiz_attempts a where a.user_id = p.id and a.lesson_id = l.id and a.score * 2 >= a.total))::int
    into v_total, v_watched, v_quiz_left
    from public.lessons l where l.is_published and (l.grade = 'all' or l.grade = p.grade);
  select * into c from public.certificates where user_id = p.id and grade = p.grade;
  if not found then
    if v_total = 0 or v_watched < v_total or v_quiz_left > 0 then
      return jsonb_build_object('ok', false, 'watched', v_watched, 'total', v_total, 'quizzes_left', v_quiz_left);
    end if;
    insert into public.certificates (code, user_id, grade, full_name)
    values (upper(substr(md5(gen_random_uuid()::text), 1, 10)), p.id, p.grade, p.full_name) returning * into c;
  end if;
  return jsonb_build_object('ok', true, 'code', c.code, 'name', c.full_name, 'grade', c.grade, 'issued_at', c.issued_at);
end;
$$;
revoke all on function public.my_certificate() from public, anon;
grant execute on function public.my_certificate() to authenticated;

-- التحقق من الشهادة بالكود (متاح لأي حد، حتى من غير حساب)
create or replace function public.verify_certificate(p_code text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('ok', true, 'name', full_name, 'grade', grade, 'issued_at', issued_at)
    from public.certificates where code = upper(trim(p_code));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- التحقق بعد التشغيل:
--   select count(*) from public.quiz_questions;                 -- 0 في الأول
--   select id, public, file_size_limit from storage.buckets where id = 'homework';
-- =====================================================================
