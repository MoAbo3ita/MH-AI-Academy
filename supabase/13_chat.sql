-- =====================================================================
-- 13_chat.sql — عدّاد الشات بوت (حماية من الاستهلاك الزيادة)
-- كل رسالة للبوت بتعدّي على public.chat_take: حد لكل زائر في اليوم + حد كلي للموقع في اليوم.
-- الدالة دي بتتنادى من دالة chat (Edge Function) بس، بمفتاح service_role — الزوار ماعندهمش صلاحية عليها.
-- آمن للتشغيل أكتر من مرة.
-- =====================================================================
create schema if not exists private;

create table if not exists private.chat_usage (
  day  date not null default (now() at time zone 'Africa/Cairo')::date,
  who  text not null check (char_length(who) <= 100),   -- عنوان الزائر (IP) أو '*' للعدّاد الكلي
  n    integer not null default 0,
  primary key (day, who)
);
alter table private.chat_usage enable row level security;   -- مفيش سياسات = محدش يوصله غير chat_take

create or replace function public.chat_take(p_who text, p_per_visitor int, p_per_day int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Africa/Cairo')::date; v_all int; v_me int;
begin
  insert into private.chat_usage (day, who, n) values (v_day, '*', 1)
    on conflict (day, who) do update set n = private.chat_usage.n + 1 returning n into v_all;
  insert into private.chat_usage (day, who, n) values (v_day, left(coalesce(p_who, '?'), 100), 1)
    on conflict (day, who) do update set n = private.chat_usage.n + 1 returning n into v_me;
  -- نظافة: نمسح أيام أقدم من أسبوع
  delete from private.chat_usage where day < v_day - 7;
  return v_all <= p_per_day and v_me <= p_per_visitor;
end $$;

revoke all on function public.chat_take(text, int, int) from public, anon, authenticated;
grant execute on function public.chat_take(text, int, int) to service_role;
