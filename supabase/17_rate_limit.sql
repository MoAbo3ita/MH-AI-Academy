-- 17: حد للتسجيل العام، عشان محدش يغرق التسجيلات أو يبعت إيميلات تأكيد كتير من الفورم.
-- في اليوم: 30 تسجيل لكل عنوان IP (سنترات وشبكات الموبايل بتشارك نفس العنوان) و3 لكل إيميل. الأدمن من غير حد.
-- بيستخدم نفس عدّاد الشات (private.chat_usage) اللي بينضف نفسه كل أسبوع. آمن للتشغيل أكتر من مرة.
create or replace function private.limit_registration()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Africa/Cairo')::date;
  v_hdr json := nullif(current_setting('request.headers', true), '')::json;
  v_ip  text := coalesce(v_hdr->>'cf-connecting-ip', trim(split_part(v_hdr->>'x-forwarded-for', ',', 1)));
  v_n   int;
begin
  if public.is_admin() then return new; end if;
  if v_ip <> '' then
    insert into private.chat_usage (day, who, n) values (v_day, left('reg:' || v_ip, 100), 1)
      on conflict (day, who) do update set n = private.chat_usage.n + 1 returning n into v_n;
    if v_n > 30 then raise exception 'too many registrations'; end if;
  end if;
  insert into private.chat_usage (day, who, n) values (v_day, 'regmail:' || md5(lower(trim(new.email))), 1)
    on conflict (day, who) do update set n = private.chat_usage.n + 1 returning n into v_n;
  if v_n > 3 then raise exception 'too many registrations'; end if;
  return new;
end $$;
revoke all on function private.limit_registration() from public, anon, authenticated;
drop trigger if exists zz_limit_registration on public.registrations;   -- zz: بعد التأكد إن الإيميل موجود
create trigger zz_limit_registration before insert on public.registrations for each row execute function private.limit_registration();
