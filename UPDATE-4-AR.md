# التحديث 4 — إصلاح فشل تسجيل الطلاب + إيميل إجباري + سجل الإشعارات

## المشكلة
طلاب جدد بيطلع لهم «حدث خطأ غير متوقع» وهم بيعملوا حساب. ده بيحصل لأي خطأ إنجليزي مش مترجم في الموقع. أرجح سبب: **إرسال رسالة التأكيد من Supabase نفسه**. الخدمة الافتراضية فيه بتبعت بس لعناوين فريق المشروع، فأي طالب إيميله بره الفريق بيفشل. ونفس السبب بيخلي رسائل Supabase (تأكيد/استعادة كلمة المرور) ما توصلش للطلاب.
> ده **أرجح سبب مش مؤكد**. المؤكد من سجلات Supabase (الخطوة 1 تحت).

## اللي اتصلح في الكود
- رسائل خطأ واضحة بدل «خطأ غير متوقع» لأخطاء التسجيل/إرسال الإيميل.
- **الإيميل إجباري** في إنشاء الحساب وفي صفحة التسجيل العام (من الموقع ومن السيرفر).
- أي مشكلة في نظام الإشعارات **ما بتوقّفش** إنشاء حساب أو تسجيل أو طلب أو قبول أبدًا.
- **سجل إشعارات** `private.mail_log`: بيبيّن كل إيميل اتبعت ولا فشل ولماذا.

## الخطوات (بالترتيب)

### 1) اعرف السبب بالظبط (دقيقتين)
Supabase ← **Logs** (أو Authentication ← Logs) ← **Auth** ← ابحث عن وقت محاولة التسجيل الفاشلة. هتلاقي الخطأ الحقيقي (مثلًا: `Email address not authorized` أو `Error sending confirmation email` أو `Database error saving new user`). ابعتلي نصه.

### 2) فتح التسجيل فورًا (حل سريع)
Supabase ← **Authentication** ← **Sign In / Providers** ← **Email** ← أوقف **Confirm email** ← Save.
الطالب بيدخل فورًا من غير ما يحتاج رسالة تأكيد. (لاحظ: مفيش تأكد إن الإيميل صحيح.)

### 3) الحل الدائم: SMTP خاص (يخلي كل رسائل Supabase توصل)
1. Gmail ← حسابك ← **Security** ← فعّل **2-Step Verification** ← **App passwords** ← اعمل كلمة تطبيق (16 حرف) وانسخها.
2. Supabase ← **Authentication** ← **Emails** (أو Project Settings ← Authentication) ← **SMTP Settings** ← فعّل **Custom SMTP**:
   - Host: `smtp.gmail.com` — Port: `465`
   - Username: إيميل Gmail كامل — Password: كلمة التطبيق (**مش** باسوورد حسابك)
   - Sender email: نفس الإيميل — Sender name: `MH AI Academy`
3. احفظ. بعدها لو عايز تأكيد الإيميل، فعّل **Confirm email** تاني.
> كلمة التطبيق سرية: متبعتهاش لأي حد ولا تحطها في الكود.

### 4) SQL (Supabase ← SQL Editor ← New query ← Run، لكل ملف لوحده)
1. `08_grades_and_admin_speed.sql` (لو لسه ما اتشغّلش)
2. `09_signup_safe_and_mail_log.sql`
النتيجة: `Success. No rows returned`.

### 5) ارفع الموقع
فك `MH-public-latest.zip` وارفع محتواه فوق فولدر `public` في الريبو (لازم فولدر `vendor` كمان). وبعدين `Ctrl+Shift+R`.

### 6) جرّب
- سجّل حساب طالب جديد بإيميل حقيقي ليك. لازم يتعمل، ويوصلك ترحيب.
- افتح صفحة التسجيل العام: الإيميل لازم يبقى «(إجباري)» وبدونه ما يتسجلش.

### 7) لو إيميلات الطالب لسه ما بتوصلش (بعد خطوة 4)
```sql
select created_at, event, student_email, request_id, error from private.mail_log order by id desc limit 20;
select id, status_code, error_msg, timed_out, created from net._http_response order by created desc limit 20;
```
- `error` فيه كلام: السبب مكتوب (مثلًا «الإعدادات ناقصة: mail_webhook_url أو mail_secret» → شغّل سطرين private.config).
- مفيش صفوف في `mail_log` بعد تسجيل جديد: السكربت بتاع التريجر ما اتفعّلش (ملف 05 أو 09).
- `status_code` 302 أو 200 طبيعي (جوجل بيحوّل). 401/403/404/500 أو `timed_out = true`: مشكلة في رابط السكربت.
- وفي Apps Script ← **عمليات التنفيذ**: لازم يظهر `doPost` لكل حدث. `unauthorized` = كلمة السر مش متطابقة بين Supabase والسكربت.

## ملاحظات
- الطلاب اللي فشل تسجيلهم: خليهم يعيدوا بعد الإصلاح. لو ظهر لهم «مسجّل بالفعل»: Supabase ← Authentication ← Users ← ابحث بإيميلهم، وامسح الحساب (أو أكّده يدويًا) وخليهم يسجلوا من جديد.
- للتراجع عن شرط الإيميل في التسجيل العام: `drop trigger registrations_require_email on public.registrations;`
