-- =====================================================================
-- MH AI Academy — الخطوة 7: تشديد الصلاحيات (Security hardening)
--   • دوال الأدمن (قبول/منح/إلغاء اشتراك) متاحة للمسجّلين بس، مش للزائر (anon)
--     (وهي أصلًا بتفحص is_admin() جوّاها؛ ده طبقة حماية تانية)
--   • دوال التريجرز مالهاش داعي يناديها أي مستخدم من الـ API
-- شغّله بعد 01..06. آمن لإعادة التشغيل.
-- =====================================================================

revoke execute on function public.review_subscription(uuid, text, text, integer) from public, anon;
revoke execute on function public.grant_subscription(uuid, integer)             from public, anon;
revoke execute on function public.revoke_subscription(uuid)                      from public, anon;
revoke execute on function public.revoke_subscription(uuid, text)                from public, anon;
grant  execute on function public.review_subscription(uuid, text, text, integer) to authenticated;
grant  execute on function public.grant_subscription(uuid, integer)             to authenticated;
grant  execute on function public.revoke_subscription(uuid)                      to authenticated;
grant  execute on function public.revoke_subscription(uuid, text)                to authenticated;

-- دوال التريجرز: بتشتغل تلقائيًا عند الإدخال/التحديث ومش محتاجة صلاحية تنفيذ للمستخدم
revoke execute on function public.handle_new_user()             from public, anon, authenticated;
revoke execute on function public.protect_profile_role()        from public, anon, authenticated;
revoke execute on function public.orders_before_insert()        from public, anon, authenticated;
revoke execute on function public.orders_before_update()        from public, anon, authenticated;
revoke execute on function public.subscriptions_before_insert() from public, anon, authenticated;
