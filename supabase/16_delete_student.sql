-- 16: حذف حساب طالب نهائيًا من لوحة الأدمن (كأنه ما سجلش قبل كدا، ويقدر يعمل حساب جديد بنفس الإيميل)
-- كل بيانات الطالب (البروفايل، الطلبات، الاشتراكات، المشاهدات، الامتحانات، الواجبات...) بتتمسح لوحدها
-- لأن جداولها مربوطة بـ auth.users بـ on delete cascade. فورم "التسجيلات" العام منفصل ومش بيتلمس.
create or replace function public.admin_delete_student(p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'غير مسموح'; end if;
  if p_user = auth.uid() then raise exception 'مينفعش تحذف حسابك'; end if;
  if not exists (select 1 from public.profiles where id = p_user and role = 'student') then
    raise exception 'ده مش حساب طالب';
  end if;
  delete from auth.users where id = p_user;
end;
$$;
revoke execute on function public.admin_delete_student(uuid) from public, anon;
grant execute on function public.admin_delete_student(uuid) to authenticated;
