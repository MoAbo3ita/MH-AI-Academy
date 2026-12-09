-- =====================================================================
-- 14_chat_gaps.sql — أسئلة الشات بوت ماعرفش يجاوبها
-- دالة chat بتسجّل نص السؤال بس (من غير أي بيانات عن الزائر) لما البوت يقول "مش متأكد".
-- الأدمن بيشوفها في لوحة التحكم ويضيف إجابتها للأسئلة الشائعة أو يمسحها. بتتمسح لوحدها بعد 30 يوم.
-- آمن للتشغيل أكتر من مرة.
-- =====================================================================
create table if not exists public.chat_gaps (
  id       bigint generated always as identity primary key,
  question text not null check (char_length(question) between 1 and 600),
  n        integer not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now()
);
create unique index if not exists chat_gaps_q on public.chat_gaps (lower(question));
alter table public.chat_gaps enable row level security;
revoke all on public.chat_gaps from anon, authenticated;
grant select, delete on public.chat_gaps to authenticated;   -- والسياسات تحت بتقصرها على الأدمن
drop policy if exists "chat_gaps_admin_read" on public.chat_gaps;
create policy "chat_gaps_admin_read" on public.chat_gaps for select to authenticated using (public.is_admin());
drop policy if exists "chat_gaps_admin_delete" on public.chat_gaps;
create policy "chat_gaps_admin_delete" on public.chat_gaps for delete to authenticated using (public.is_admin());

create or replace function public.chat_gap(p_q text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := left(btrim(regexp_replace(coalesce(p_q, ''), '\s+', ' ', 'g')), 600);
begin
  if v = '' then return; end if;
  insert into public.chat_gaps (question) values (v)
    on conflict (lower(question)) do update set n = public.chat_gaps.n + 1, last_at = now();
  delete from public.chat_gaps where last_at < now() - interval '30 days';
end $$;

revoke all on function public.chat_gap(text) from public, anon, authenticated;
grant execute on function public.chat_gap(text) to service_role;
