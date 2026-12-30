(async function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { sb, $, $$, cleanEmail, must } = M;
  const drawGrades = () => { const gs = $('#suGrade'), cur = gs.value; gs.replaceChildren(...M.gradeOptions(M.GRADES, 'اختر الصف')); gs.value = M.GRADES.includes(cur) ? cur : ''; };
  drawGrades(); M.loadGrades().then(drawGrades);

  const NEXT_ALLOWED = ['lessons.html', 'admin.html', 'index.html', 'register.html'];
  const nextPage = () => {
    const n = new URLSearchParams(location.search).get('next');
    return NEXT_ALLOWED.includes(n) ? n : 'lessons.html'; // قائمة مسموحة فقط: يمنع التحويل لمواقع خارجية
  };
  $$('input[type=password]').forEach(M.withEye);
  const OTP = M.CFG.OTP_RESET;
  const forms = { login: $('#loginForm'), signup: $('#signupForm'), forgot: $('#forgotForm'), otp: $('#otpForm'), recovery: $('#recoveryForm') };
  const msg = $('#msg');
  const say = (text, type) => M.say(msg, text, type);
  function show(name) {
    Object.entries(forms).forEach(([k, f]) => { f.hidden = k !== name; });
    $('#authTabs').hidden = ['forgot', 'otp', 'recovery'].includes(name);
    $$('#authTabs .pf-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    say('');
  }
  // تشغيل نموذج: الزرار بيتقفل لحد ما يخلص، وأي خطأ بيظهر تحت النموذج
  const onSubmit = (name, fn) => forms[name].addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('button[type=submit]', forms[name]); btn.disabled = true;
    try { await fn(); } catch (err) { say(M.friendlyError(err), 'err'); }
    btn.disabled = false;
  });
  const passwordChanged = () => { say('تم تغيير كلمة المرور ✅', 'ok'); setTimeout(() => location.replace(nextPage()), 700); };

  $$('#authTabs .pf-tab').forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));
  const consent = M.consentBoxes(); $('button[type=submit]', forms.signup).before(consent.el);
  M.digitsOnly($('#suPhone')); M.digitsOnly($('#suParent'));
  $('#toForgot').addEventListener('click', () => show('forgot'));
  $('#backLogin').addEventListener('click', () => show('login'));
  if (!OTP) $('#otpLinkWrap').hidden = true;   // خيار الكود بيشتغل بس بعد ما الأدمن يفعّل SMTP مخصص
  $('#toOtp').addEventListener('click', () => { const e = cleanEmail($('#fgEmail').value); show('otp'); if (e) $('#otpEmail').value = e; });
  $('#backForgot').addEventListener('click', () => show('forgot'));
  if (new URLSearchParams(location.search).get('tab') === 'signup') show('signup');

  // استعادة كلمة المرور: الرابط اللي بيوصل بالإيميل بيرجع للصفحة دي (أو بيرجع بخطأ)
  const hashP = new URLSearchParams(location.hash.replace(/^#/, '')), queryP = new URLSearchParams(location.search);
  const urlErrCode = hashP.get('error_code') || queryP.get('error_code') || hashP.get('error') || queryP.get('error');
  const isRecovery = hashP.get('type') === 'recovery' || /type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') show('recovery'); });
  if (urlErrCode) {            // الرابط منتهي أو اتفتح قبل كده (برامج الإيميل ساعات بتفتحه تلقائيًا)
    show('forgot');
    say(/otp_expired|expired/i.test(urlErrCode + (hashP.get('error_description') || '')) ? 'الرابط منتهي أو اتفتح قبل كده. اطلب رابط جديد' + (OTP ? '، أو استخدم «عندي كود من الإيميل».' : '.') : 'تعذّر فتح الرابط. اطلب رابط جديد' + (OTP ? ' أو استخدم الكود.' : '.'), 'err');
    history.replaceState(null, '', location.pathname);
  } else if (queryP.get('code')) {   // مسار PKCE: الرابط بيرجع بـ ?code=
    const { error } = await sb.auth.exchangeCodeForSession(queryP.get('code'));
    if (error) { show('forgot'); say('الرابط غير صالح أو منتهي. اطلب رابط جديد' + (OTP ? ' أو استخدم الكود.' : '.'), 'err'); } else show('recovery');
    history.replaceState(null, '', location.pathname);
  } else if (isRecovery) show('recovery');
  else { const { data } = await sb.auth.getSession(); if (data.session) { location.replace(nextPage()); return; } }

  onSubmit('login', async () => {
    const email = cleanEmail($('#loginEmail').value), password = $('#loginPass').value;
    if (!email || !password) throw new Error('اكتب الإيميل وكلمة المرور.');
    must(await sb.auth.signInWithPassword({ email, password }));
    say('تم الدخول ✅', 'ok'); location.replace(nextPage());
  });

  onSubmit('signup', async () => {
    const v = { full_name: $('#suName').value.trim(), phone: $('#suPhone').value, parent_phone: $('#suParent').value, grade: $('#suGrade').value, email: cleanEmail($('#suEmail').value), password: $('#suPass').value };
    M.checkSignup(v); consent.check();
    const data = must(await M.signUp(v));
    $('#authTabs').remove();
    forms.signup.replaceChildren(M.mailNote(v.email), M.h('a', { class: 'pf-btn', style: 'width:100%', href: data.session ? nextPage() : 'login.html' }, data.session ? 'كمّل' : 'تسجيل الدخول'));
    say(data.session ? 'تم إنشاء الحساب ✅' : 'تم إنشاء الحساب. افتح الإيميل وأكّد حسابك ثم سجّل دخول.', 'ok');
  });

  onSubmit('forgot', async () => {
    const email = cleanEmail($('#fgEmail').value);
    if (!email) throw new Error('اكتب الإيميل.');
    // دايمًا نرجّع على /login.html بالظبط (مش مسار الصفحة الحالي) عشان يطابق Redirect URLs في Supabase
    must(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/login.html' }));
    $('#otpEmail').value = email;
    say('لو الإيميل مسجّل عندنا هيوصلك رابط خلال دقائق (شوف الـ Spam)' + (OTP ? '. لو الرابط ما فتحش اضغط «عندي كود من الإيميل».' : '. افتح الرابط من نفس الجهاز، وطلب رابط جديد لو انتهى.'), 'ok');
  });

  onSubmit('otp', async () => {
    const email = cleanEmail($('#otpEmail').value), token = $('#otpCode').value.replace(/\s/g, ''), password = $('#otpPass').value;
    if (!email) throw new Error('اكتب الإيميل.');
    if (!/^\d{6,10}$/.test(token)) throw new Error('الكود أرقام فقط (6 إلى 10 أرقام).');
    M.checkPassword(password);
    const { error } = await sb.auth.verifyOtp({ email, token, type: 'recovery' });
    if (error) throw /expired|invalid/i.test(error.message) ? new Error('الكود غلط أو منتهي. اطلب كود جديد.') : error;
    must(await sb.auth.updateUser({ password })); passwordChanged();
  });

  onSubmit('recovery', async () => {
    const password = $('#rcPass').value;
    M.checkPassword(password);
    must(await sb.auth.updateUser({ password })); passwordChanged();
  });
})();
