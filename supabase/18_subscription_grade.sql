-- 18: الاشتراك بيفتح صف الطالب بس (+ محتوى «كل الصفوف»). المجاني والمشتري بيفضل مفتوح زي ما هو.
-- 1) هل الطالب مشترك في الصف ده؟
create or replace function private.subscribed_to(p_grade text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and subscribed_until > now() and (p_grade = 'all' or p_grade = grade));
$$;

-- 2) محتوى المشتركين لازم يكون من صف الطالب
create or replace function public.has_access(p_type text, p_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (
    public.is_admin()
    or case p_type
      when 'lesson' then exists (
        select 1 from public.lessons l
        where l.id = p_id and l.is_published
          and (l.is_free
               or (l.for_subscribers and private.subscribed_to(l.grade))
               or exists (select 1 from public.orders o
                          where o.user_id = auth.uid() and o.status = 'approved'
                            and o.item_type in ('lesson','bundle') and o.item_id = p_id))
      )
      when 'pdf' then exists (
        select 1 from public.pdf_files f
        where f.id = p_id and f.is_published
          and (f.is_free
               or (f.for_subscribers and private.subscribed_to(f.grade))
               or exists (select 1 from public.orders o
                          where o.user_id = auth.uid() and o.item_type = 'pdf'
                            and o.item_id = p_id and o.status = 'approved')
               or exists (select 1 from public.orders o join public.lessons l on l.id = o.item_id
                          where o.user_id = auth.uid() and o.item_type = 'bundle'
                            and o.status = 'approved' and l.pdf_id = p_id))
      )
      else false
    end
  );
$$;

-- دوال قديمة مابقتش مستخدمة
drop function if exists public.is_subscribed();
drop function if exists public.revoke_subscription(uuid);

-- 3) الطالب مايقدرش يغيّر صفه وهو مشترك (وإلا هيفتح صف ما دفعش فيه)
create or replace function public.protect_profile_role()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'غير مسموح بتغيير الدور';
    end if;
    if new.subscribed_until is distinct from old.subscribed_until then
      raise exception 'غير مسموح بتغيير الاشتراك';
    end if;
    if new.grade is distinct from old.grade and old.grade is not null and old.subscribed_until > now() then
      raise exception 'مينفعش تغيّر صفك والاشتراك شغال. تواصل مع الإدارة.';
    end if;
  end if;
  return new;
end;
$$;

-- 4) الموافقة على الاشتراك بتحط الطالب على الصف اللي دفع فيه
create or replace function public.review_subscription(p_id uuid, p_status text, p_note text default '', p_months integer default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare s public.subscriptions%rowtype; m integer;
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  if p_status not in ('approved','rejected') then raise exception 'حالة غير صحيحة'; end if;
  select * into s from public.subscriptions where id = p_id for update;
  if not found then raise exception 'الطلب غير موجود'; end if;
  if s.status <> 'pending' then raise exception 'تمت مراجعة هذا الطلب من قبل'; end if;
  m := coalesce(p_months, s.months);
  if m < 1 or m > 12 then raise exception 'عدد الشهور غير صحيح'; end if;
  update public.subscriptions
     set status = p_status, admin_note = coalesce(p_note, ''), months = m, reviewed_at = now(), reviewed_by = auth.uid()
   where id = p_id;
  if p_status = 'approved' then
    update public.profiles
       set subscribed_until = greatest(coalesce(subscribed_until, now()), now()) + make_interval(months => m),
           grade = s.grade
     where id = s.user_id;
  end if;
end;
$$;

-- فحص بعد التشغيل (قراءة بس): مشتركين حاليين من غير صف. لو طلع حد، حدّد صفه.
select full_name, phone, subscribed_until from public.profiles
 where role = 'student' and subscribed_until > now() and grade is null;
