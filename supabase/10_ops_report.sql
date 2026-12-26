-- =====================================================================
-- MH AI Academy — الخطوة 10: تقرير يومي للأدمن + فحص صحة التسجيل + نسخة احتياطية للمستخدمين
--   • كل يوم 07:15 UTC (حوالي 9:15 الصبح بالقاهرة) بيوصلك إيميل فيه حالة المنصة.
--   • التقرير بيجرّب «تسجيل طالب» جوه قاعدة البيانات ويتراجع عنه (زي اختبار 6.4)،
--     فلو التسجيل اتكسر تاني (زي مشكلة جدول grades) هتعرف تاني يوم الصبح.
--   • دالة public.backup_users() لسكربت النسخة الاحتياطية بس (مفتاح السيرفر).
-- شغّله بعد 01..09. آمن لإعادة التشغيل.
-- =====================================================================
set check_function_bodies = off;   -- الدوال هنا بآخر شكل ليها، وبعضها بيستخدم جداول من ملفات بعد كده

-- 1) فحص صحة التسجيل: بيعمل مستخدم وهمي ويتراجع عنه دايمًا (مفيش حاجة بتتحفظ ولا إيميل بيتبعت)
create or replace function private.signup_health()
returns jsonb
language plpgsql security definer set search_path = public, private
as $$
declare v_id uuid := gen_random_uuid(); v_grade text; v_ok boolean := false; v_err text;
begin
  begin
    select name into v_grade from public.grades where is_active order by sort_order limit 1;   -- جوه البلوك: لو الجدول اختفى ده نفسه عطل لازم يتبلّغ
    insert into auth.users (id, email, raw_user_meta_data)
    values (v_id, 'healthcheck-' || v_id || '@example.invalid',
      jsonb_build_object('full_name', 'فحص تلقائي', 'phone', '01000000000', 'parent_phone', '01100000000', 'grade', v_grade));
    if not exists (select 1 from public.profiles where id = v_id) then
      raise exception 'mh_health_no_profile';
    end if;
    raise exception 'mh_health_ok';   -- بيلغي كل اللي فوق (subtransaction)
  exception when others then
    if sqlerrm = 'mh_health_ok' then v_ok := true;
    elsif sqlerrm = 'mh_health_no_profile' then v_err := 'الحساب اتعمل بس البروفايل ما اتعملش (handle_new_user)';
    else v_err := sqlerrm;
    end if;
  end;
  return jsonb_build_object('ok', v_ok, 'error', v_err);
end;
$$;
revoke all on function private.signup_health() from public, anon, authenticated;

-- 2) بيانات التقرير (آخر 24 ساعة)
create or replace function private.daily_report_data()
returns jsonb
language plpgsql security definer set search_path = public, private
as $$
declare
  v_since timestamptz := now() - interval '24 hours';
  v_http jsonb := '{"checked": false}'::jsonb;
  v_n int; v_bad int;
begin
  -- ردود سكربت الإيميل (جدول pg_net). مش موجود محليًا، فبنقراه بشكل ديناميكي.
  if to_regclass('net._http_response') is not null then
    execute $q$
      select count(*)::int,
             count(*) filter (where timed_out or coalesce(status_code, 0) not in (200, 302) or content like '%"status":"error"%')::int
        from net._http_response where created >= $1 $q$
      into v_n, v_bad using v_since;
    v_http := jsonb_build_object('checked', true, 'total', v_n, 'failed', v_bad);
  end if;

  return jsonb_build_object(
    'generated_at', now(),
    'signup_health', private.signup_health(),
    'new_students', (select count(*) from public.profiles where role = 'student' and created_at >= v_since),
    'new_student_names', (select coalesce(jsonb_agg(full_name order by created_at desc), '[]'::jsonb)
                            from (select full_name, created_at from public.profiles
                                   where role = 'student' and created_at >= v_since order by created_at desc limit 15) x),
    'new_registrations', (select count(*) from public.registrations where created_at >= v_since),
    'pending_orders', (select count(*) from public.orders where status = 'pending'),
    'pending_subscriptions', (select count(*) from public.subscriptions where status = 'pending'),
    'expiring_3_days', (select count(*) from public.profiles
                         where role = 'student' and subscribed_until > now() and subscribed_until <= now() + interval '3 days'),
    'active_subscribers', (select count(*) from public.profiles where role = 'student' and subscribed_until > now()),
    'total_students', (select count(*) from public.profiles where role = 'student'),
    'mail_events', (select count(*) from private.mail_log where created_at >= v_since and event <> 'daily_report'),
    'mail_errors', (select count(*) from private.mail_log where created_at >= v_since and error is not null),
    'mail_error_samples', (select coalesce(jsonb_agg(event || ': ' || left(error, 120)), '[]'::jsonb)
                             from (select event, error from private.mail_log
                                    where created_at >= v_since and error is not null order by id desc limit 5) x),
    'webhook', v_http
  );
end;
$$;
revoke all on function private.daily_report_data() from public, anon, authenticated;

-- التقرير اليومي بقى فيه قايمة تعدد الأجهزة
create or replace function private.send_daily_report()
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v jsonb;
begin
  v := private.daily_report_data();
  begin v := v || jsonb_build_object('multi_device', private.multi_device_students());
  exception when others then raise warning 'multi_device skipped: %', sqlerrm; end;
  perform private.notify('daily_report', jsonb_build_object('report', v));
  return v;
end; $$;
revoke all on function private.send_daily_report() from public, anon, authenticated;

-- 4) قايمة المستخدمين (الإيميلات) للنسخة الاحتياطية: لمفتاح السيرفر بس
create or replace function public.backup_users()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public
as $$ select u.id, u.email::text, u.created_at, u.last_sign_in_at from auth.users u order by u.created_at $$;
revoke all on function public.backup_users() from public, anon, authenticated;
grant execute on function public.backup_users() to service_role;

-- 5) الجدولة اليومية (بعد فحص الانتهاء بربع ساعة)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'mh-daily-report';
  perform cron.schedule('mh-daily-report', '15 7 * * *', 'select private.send_daily_report()');
exception when others then
  raise warning 'pg_cron مش متاح: فعّله من Database ← Extensions ثم أعد تشغيل الملف (%).', sqlerrm;
end $$;
