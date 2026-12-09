/* إعدادات الاتصال بـ Supabase.
   ⚠️ هذه المفاتيح "عامة" ومصمّمة لتظهر في المتصفح — الحماية الفعلية من سياسات RLS في قاعدة البيانات.
   ❌ ممنوع منعًا باتًا وضع مفتاح service_role أو sb_secret هنا. */
window.MH_CONFIG = {
  SUPABASE_URL: 'https://ikqgcciuiavelvztgkpg.supabase.co',
  // مفتاح anon (legacy JWT): يعمل مع كل إصدارات المكتبة. البديل الأحدث: sb_publishable_hnOYcvtOjtOKcNbSDaiV4g_Yu44Tarl
  SUPABASE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcWdjY2l1aWF2ZWx2enRna3BnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTEyODIsImV4cCI6MjEwODE2NzI4Mn0.IM5BG8yqgzuYAMQN2nvlZ6sFMCViHI6UwrVIytHcYWM',
  WHATSAPP: '201555109204',
  // فعّلها (true) فقط بعد ما تعمل Custom SMTP في Supabase وتضيف {{ .Token }} لقالب Reset Password (الدليل: PLATFORM-README-AR.md)
  OTP_RESET: false,
  // الشات بوت (مساعد MH): فعّلها (true) بعد ما تضيف ANTHROPIC_API_KEY في Supabase ← Edge Functions ← Secrets
  CHAT_BOT: false
};

// تطبيق الموبايل (PWA): تسجيل الـ Service Worker في كل الصفحات
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
