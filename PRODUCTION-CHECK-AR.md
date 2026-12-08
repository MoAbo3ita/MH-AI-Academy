# فحص الجاهزية للإنتاج — MH AI Academy
(تاريخ الفحص: 23/11/2026) — ✅ اتفحص وسليم | ⚠️ محتاج منك | ❌ كان فيه مشكلة واتصلحت

| # | البند | النتيجة | التفاصيل |
|---|---|---|---|
| 01 | ENV VARS | ✅ | `config.js` فيه `SUPABASE_URL` ومفتاح **anon** بس (اتفك وطلع `role: anon` ومن مشروع `ikqgcciuiavelvztgkpg`). المفاتيح السرية في Script properties في Apps Script، مش في الكود. |
| 02 | SECRETS | ✅ ⚠️ | مفيش `service_role` ولا `sb_secret` في الملفات ولا في تاريخ git (12 commit اتفحصوا). ⚠️ لازم: تغيّر `WEBHOOK_SECRET` لكلمة قوية، تحذف مفتاح `sb_secret_9Wux…` القديم من Supabase، وتتأكد إن باسوورد الأدمن المؤقت اتغيّر. ⚠️ فولدر `tests/` فيه باسوورد تجريبي للسيرفر الوهمي، **متنزلوش على GitHub**. |
| 03 | DEBUG MODE | ✅ | صفر `console.log` / `debugger` / روابط localhost / ملفات اختبار جوه `public/`. |
| 04 | MIGRATIONS | ✅ | 01→07 اشتغلوا على قاعدة جديدة من الصفر، وبعدين اتعادوا مرتين من غير أي خطأ (idempotent). |
| 05 | SECURITY | ❌→✅ | كل الجداول عليها RLS، والـ schema `private` مقفول، والـ buckets خاصة، والدوال `SECURITY DEFINER` كلها بـ search_path ثابت. **المشكلة:** دوال الأدمن (`grant/review/revoke_subscription`) كانت قابلة للتنفيذ من الزائر. اتقفلت بملف `07_hardening.sql`. |
| 06 | VALIDATION | ✅ | 30 اختبار نجحوا: الطالب مينفعش يرقّي نفسه أدمن أو يفعّل اشتراكه أو يقبل طلبه أو يغيّر السعر، والزائر مايقراش بيانات، ورقم موبايل/اسم/صف/إيميل غلط بيترفض من السيرفر. |
| 07 | HTTPS | ✅ ⚠️ | صفر روابط `http://` في الموقع، وSupabase وGoogle Apps Script HTTPS دايمًا. ⚠️ ما قدرتش أفتح موقعك الحقيقي: اتأكد من القفل 🔒 في المتصفح. |
| 08 | LOGGING | ⚠️ | الإيميلات: Apps Script ← **عمليات التنفيذ** بتسجل كل إيميل وخطأ. وSupabase ← **Logs**. أخطاء الإرسال من الداتابيز: `select * from net._http_response order by created desc limit 20;` |
| 09 | MONITORING | ⚠️ | مفيش مراقبة تلقائية. اقتراحات: UptimeRobot (مجاني) على رابط الموقع، وفي Apps Script ← **المشغّلات** ← إشعار فشل. حد Gmail ≈ 100 إيميل/يوم. |
| 10 | ROLLBACK | ✅ ⚠️ | الكود: git (ارجع لأي commit). قاعدة البيانات: `99_rollback_05_06_07.sql` (اتجرّب ذهابًا وإيابًا، والبيانات سليمة). ⚠️ الخطة المجانية فيها «No backups»: صدّر الجداول CSV بنفسك (Table Editor ← Export). |

## ملفات جديدة
- `supabase/07_hardening.sql` — شغّله بعد 06 (SQL Editor ← New query ← Run).
- `supabase/99_rollback_05_06_07.sql` — **متشغّلوش** غير لو عايز تتراجع.

## اللي مفروض تعمله
1. شغّل `07_hardening.sql`.
2. غيّر `WEBHOOK_SECRET` (في Apps Script وفي `private.config`).
3. احذف مفتاح `sb_secret_9Wux…` القديم.
4. صدّر الجداول CSV كنسخة احتياطية.
5. UptimeRobot على موقعك.
