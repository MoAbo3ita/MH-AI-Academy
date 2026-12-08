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

-- 2) إرسال الحدث + تسجيله. بيرجّع من غير ما يرمي خطأ أبدًا.
create or replace function private.notify(p_event text, p_payload jsonb)
returns void
language plpgsql security definer set search_path = public, private, extensions
as $$
declare v_url text; v_secret text; v_site text; v_req bigint;
begin
  select value into v_url    from private.config where key = 'mail_webhook_url';
  select value into v_secret from private.config where key = 'mail_secret';
  select value into v_site   from private.config where key = 'site_url';
  if coalesce(v_url,'') = '' or coalesce(v_secret,'') = '' then
    insert into private.mail_log (event, student_email, error) values (p_event, p_payload->'student'->>'email', 'الإعدادات ناقصة: mail_webhook_url أو mail_secret');
    return;
  end if;
  v_req := net.http_post(
    url := v_url,
    body := p_payload || jsonb_build_object('event', p_event, 'secret', v_secret, 'site_url', coalesce(v_site,'')),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 8000);
  insert into private.mail_log (event, student_email, request_id) values (p_event, p_payload->'student'->>'email', v_req);
exception when others then
  begin
    insert into private.mail_log (event, student_email, error) values (p_event, p_payload->'student'->>'email', sqlerrm);
  exception when others then null;
  end;
  raise warning 'notify failed: %', sqlerrm;
end;
$$;
revoke all on function private.notify(text, jsonb) from public, anon, authenticated;

-- 3) تريجرز الإشعارات: كلها محمية بـ exception (الإشعار مايوقّفش العملية الأصلية)
create or replace function private.on_registration()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  perform private.notify('registration', jsonb_build_object('registration',
    jsonb_build_object('name', new.full_name, 'phone', new.phone, 'parent_phone', new.parent_phone, 'grade', new.grade, 'email', coalesce(new.email, ''))));
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_signup()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  if new.role = 'student' then
    perform private.notify('signup', jsonb_build_object('student', private.student_json(new.id)));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_order_insert()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  if new.status = 'pending' then
    perform private.notify('order_new', jsonb_build_object(
      'student', private.student_json(new.user_id),
      'order', jsonb_build_object('id', new.id, 'type', new.item_type, 'amount', new.amount_egp, 'method', new.method,
                                  'sender_phone', new.sender_phone, 'txn', new.transaction_ref, 'has_receipt', coalesce(new.receipt_path,'') <> ''),
      'items', private.order_items(new.item_type, new.item_id)));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_order_update()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    perform private.notify(case when new.status = 'approved' then 'order_approved' else 'order_rejected' end, jsonb_build_object(
      'student', private.student_json(new.user_id),
      'order', jsonb_build_object('id', new.id, 'type', new.item_type, 'amount', new.amount_egp, 'note', new.admin_note),
      'items', private.order_items(new.item_type, new.item_id)));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_sub_insert()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  if new.status = 'pending' then
    perform private.notify('sub_new', jsonb_build_object('student', private.student_json(new.user_id), 'subscription', private.sub_info(new)));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_sub_update()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  begin
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform private.notify('sub_rejected', jsonb_build_object('student', private.student_json(new.user_id), 'subscription', private.sub_info(new)));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

create or replace function private.on_subscribed_until()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare s public.subscriptions%rowtype; v_kind text;
begin
  begin
  if new.subscribed_until is not null and (old.subscribed_until is null or new.subscribed_until > old.subscribed_until) then
    select * into s from public.subscriptions
     where user_id = new.id and status = 'approved' and reviewed_at >= now() - interval '10 seconds'
     order by reviewed_at desc limit 1;
    v_kind := case when s.id is not null then 'approved'
                   when old.subscribed_until is not null and old.subscribed_until > now() then 'extended'
                   else 'granted' end;
    perform private.notify('sub_approved', jsonb_build_object(
      'student', private.student_json(new.id), 'until', new.subscribed_until, 'previous_until', old.subscribed_until, 'kind', v_kind,
      'subscription', case when s.id is not null then private.sub_info(s) else null end));
  end if;
  exception when others then
    raise warning 'notify skipped (%): %', TG_NAME, sqlerrm;   -- الإشعار عمره ما يوقّف العملية الأصلية
  end;
  return new;
end; $$;

-- 4) متابعة الانتهاء: كل طالب لوحده محمي (غلطة في طالب مايوقّفش الباقي) + تنضيف السجل القديم
create or replace function private.run_expiry_checks()
returns integer
language plpgsql security definer set search_path = public, private
as $$
declare r record; n integer := 0;
begin
  delete from private.mail_log where created_at < now() - interval '90 days';
  for r in select id, subscribed_until from public.profiles
            where role = 'student' and subscribed_until is not null and subscribed_until > now()
              and (subscribed_until at time zone 'Africa/Cairo')::date - (now() at time zone 'Africa/Cairo')::date <= 3
              and expiry_warned_for is distinct from subscribed_until
  loop
    begin
      update public.profiles set expiry_warned_for = r.subscribed_until where id = r.id;
      perform private.notify('sub_expiring', jsonb_build_object('student', private.student_json(r.id), 'until', r.subscribed_until,
        'days_left', (r.subscribed_until at time zone 'Africa/Cairo')::date - (now() at time zone 'Africa/Cairo')::date));
      n := n + 1;
    exception when others then raise warning 'expiring skipped: %', sqlerrm;
    end;
  end loop;
  for r in select id, subscribed_until from public.profiles
            where role = 'student' and subscribed_until is not null
              and subscribed_until <= now() and subscribed_until > now() - interval '7 days'
              and expiry_notified_for is distinct from subscribed_until
  loop
    begin
      update public.profiles set expiry_notified_for = r.subscribed_until where id = r.id;
      perform private.notify('sub_expired', jsonb_build_object('student', private.student_json(r.id), 'until', r.subscribed_until));
      n := n + 1;
    exception when others then raise warning 'expired skipped: %', sqlerrm;
    end;
  end loop;
  return n;
end;
$$;
revoke all on function private.run_expiry_checks() from public, anon, authenticated;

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
