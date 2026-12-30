/* MH AI Academy — الكود المشترك لصفحات المنصة (الدخول · الحصص · التسجيل · لوحة التحكم) */
(function () {
  'use strict';
  const CFG = window.MH_CONFIG || {};

  if (!window.supabase || !CFG.SUPABASE_URL || !CFG.SUPABASE_KEY) {
    document.addEventListener('DOMContentLoaded', () => {
      document.body.textContent = 'تعذّر تحميل المنصة. تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.';
      document.body.style.cssText = 'padding:3rem;text-align:center;color:#fff;font-weight:700';
    });
    return;
  }
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);

  const { $, $$, h } = window.MH_DOM;
  const GRADES = ['الصف الأول الثانوي', 'الصف الثاني الثانوي'];   // افتراضي لحد ما قايمة الصفوف تتحمّل
  const GRADE_INFO = {};                                              // اسم الصف ← { whatsapp_group }
  const applyGrades = (rows) => { GRADES.length = 0; rows.forEach((r) => { GRADES.push(r.name); GRADE_INFO[r.name] = { whatsapp_group: r.whatsapp_group || '' }; }); };
  try { const c = JSON.parse(localStorage.getItem('mh_grades') || 'null'); if (Array.isArray(c) && c.length) applyGrades(c); } catch (e) { /* تجاهل */ }
  // الصفوف الظاهرة من جدول grades (لو الجدول مش موجود بنفضل على الافتراضي)
  async function loadGrades() {
    try {
      const { data, error } = await sb.from('grades').select('name,whatsapp_group').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
      if (!error && data && data.length) { applyGrades(data); try { localStorage.setItem('mh_grades', JSON.stringify(data)); } catch (e) { /* تجاهل */ } }
    } catch (e) { /* تجاهل */ }
    return GRADES;
  }
  const PHONE_RE = /^01[0125][0-9]{8}$/;
  // كيبورد الموبايل (خصوصًا العربي) ممكن يحط علامات اتجاه/مسافات مخفية في الإيميل؛ trim() مش بيشيلها و Supabase بيرفض الإيميل
  const cleanEmail = (v) => String(v || '').normalize('NFKC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').toLowerCase();
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const fmtDate = (s) => { try { return new Date(s).toLocaleString('ar-EG-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const gradeLabel = (g) => (g === 'all' || !g ? 'كل الصفوف' : g);

  function toast(msg, type = 'ok') {
    let box = $('.pf-toasts');
    if (!box) { box = h('div', { class: 'pf-toasts', 'aria-live': 'polite' }); document.body.append(box); }
    const t = h('div', { class: 'pf-toast ' + type, text: msg });
    box.append(t);
    setTimeout(() => t.remove(), 4200);
  }

  function friendlyError(err) {
    const m = String((err && (err.message || err.error_description)) || err || '');
    const code = err && err.code;
    if (/Invalid login credentials/i.test(m)) return 'الإيميل أو كلمة المرور غير صحيحة.';
    // أخطاء إنشاء الحساب/إرسال الإيميل من Supabase (كانت بتظهر كخطأ عام)
    if (/not authorized|email_address_not_authorized/i.test(m)) return 'تعذّر إرسال رسالة التأكيد لهذا الإيميل حاليًا. تواصل مع الإدارة.';
    if (/Error sending (confirmation|recovery|magic link|invite|email)|sending .*email/i.test(m)) return 'تعذّر إرسال رسالة التأكيد الآن. حاول بعد قليل أو تواصل مع الإدارة.';
    if (/Database error saving new user/i.test(m)) return 'تعذّر إنشاء الحساب. راجع بياناتك أو تواصل مع الإدارة.';
    if (/signups? (not allowed|disabled)|signup_disabled/i.test(m)) return 'إنشاء الحسابات متوقف حاليًا. تواصل مع الإدارة.';
    if (/already registered|already been registered/i.test(m)) return 'هذا الإيميل مسجّل بالفعل. سجّل دخول بدلًا من ذلك.';
    if (/Unable to validate email address|email_address_invalid|Email address ".*" is invalid/i.test(m)) return 'الإيميل غير صحيح أو غير مقبول. اكتبه بشكل صحيح (مثال: name@gmail.com) أو جرّب إيميل تاني.';
    if (/Signup requires a valid password/i.test(m)) return 'اكتب كلمة مرور صحيحة (8 أحرف على الأقل).';
    if (/Password should be at least|weak_password|Password is known to be weak|weak password/i.test(m)) return 'كلمة المرور ضعيفة أو قصيرة. استخدم 8 أحرف على الأقل (حروف وأرقام).';
    if (code === 'validation_failed') return 'بيانات التسجيل غير صالحة. راجع الإيميل وكلمة المرور وحاول مرة تانية.';
    if (/rate limit|too many|security purposes/i.test(m)) return 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.';
    if (/Email not confirmed/i.test(m)) return 'لازم تأكد الإيميل أولًا من الرسالة اللي وصلتك.';
    if (code === '23505' || /duplicate key/i.test(m)) return 'عندك طلب لهذا العنصر بالفعل.';
    if (code === '23514' || /violates check constraint/i.test(m)) return 'تأكد من صحة البيانات المدخلة.';
    if (/row-level security|permission denied/i.test(m)) return 'ليس لديك صلاحية لهذه العملية.';
    if (/Failed to fetch|NetworkError|network|Load failed/i.test(m)) return 'مشكلة في الاتصال بالإنترنت. حاول مرة أخرى.';
    if (/[\u0600-\u06FF]/.test(m)) return m; // رسائل عربية صادرة من قاعدة البيانات
    try { console.error('[MH] unmapped error:', m, code || ''); } catch (e) { /* تجاهل */ }
    // نضيف كود الخطأ الفني بين قوسين عشان لو الطالب صوّر الشاشة نعرف السبب الحقيقي
    const hint = String(code || m).replace(/\s+/g, ' ').trim().slice(0, 70);
    return 'حدث خطأ غير متوقع. حاول مرة أخرى.' + (hint ? ` (${hint})` : '');
  }

  function openModal({ title, body, wide, onClose }) {
    const prevFocus = document.activeElement;
    const overlay = h('div', { class: 'pf-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'نافذة' });
    const box = h('div', { class: 'pf-modal' + (wide ? ' wide' : '') },
      h('button', { class: 'pf-x', type: 'button', 'aria-label': 'إغلاق', onclick: () => close() }, '✕'),
      title ? h('h3', { class: 'pf-modal-title', text: title }) : null, body);
    overlay.append(box);
    function onKey(e) { if (e.key === 'Escape' && [...document.querySelectorAll('.pf-overlay')].pop() === overlay) close(); }   // النافذة اللي فوق بس
    function close() {
      overlay.remove(); document.removeEventListener('keydown', onKey);
      if (!$('.pf-overlay')) document.body.classList.remove('pf-lock');
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      if (onClose) onClose();
    }
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    document.body.classList.add('pf-lock');
    document.body.append(overlay);
    const first = $('input,select,textarea,button:not(.pf-x)', box); if (first) first.focus();
    return { close, box };
  }

  /* ---------- عناصر جاهزة ---------- */
  const btn = (label, onclick, kind = 'ghost sm') => h('button', { class: ('pf-btn ' + kind).trim(), type: 'button', onclick }, label);
  const badge = (text, kind = 'info') => h('span', { class: 'pf-badge ' + kind }, text);
  const kv = (a, b) => h('div', { class: 'pf-kv' }, h('span', {}, a), b && b.nodeType ? b : h('span', {}, String(b)));

  /* ---------- النماذج والملفات ---------- */
  const say = (el, text, type) => { el.textContent = text || ''; el.className = 'pf-msg' + (type ? ' ' + type : ''); };
  // زر العين: يظهر كلمة المرور اللي مكتوبة في الخانة أو يخفيها
  function withEye(input) {
    const img = h('img', { alt: '', width: '22', height: '22' });
    const eye = h('button', { class: 'pf-eye', type: 'button', onclick: () => set(input.type === 'password') }, img);
    const set = (shown) => {
      input.type = shown ? 'text' : 'password'; img.src = `assets/icons/eye${shown ? '-off' : ''}.svg`;
      eye.title = shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'; eye.setAttribute('aria-label', eye.title);
    };
    const box = h('div', { class: 'pf-pass' }); input.replaceWith(box); box.append(input, eye); set(false);
    return box;
  }
  const field = (label, input, hint) => h('div', { class: 'pf-field' }, h('label', { text: label }), input.type === 'password' ? withEye(input) : input, hint ? h('small', { text: hint }) : null);
  const must = (r) => { if (r.error) throw r.error; return r.data; };   // نتيجة Supabase: البيانات، أو خطأ يوصل للـ catch
  const digitsOnly = (input) => { input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 11); }); return input; };
  const phoneInput = (value) => digitsOnly(h('input', { class: 'form-input', type: 'tel', inputmode: 'numeric', maxlength: '11', dir: 'ltr', placeholder: '01xxxxxxxxx', value: value || '' }));
  const gradeOptions = (names, first) => [first ? h('option', { value: '' }, first) : null, ...names.map((g) => h('option', { value: g }, g))];
  // نموذج بزرار حفظ ورسالة: onSubmit يرمي Error برسالة عربي لو البيانات ناقصة، والزرار بيتقفل لحد ما يخلص
  function makeForm(kids, label, onSubmit, wideBtn = true) {
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: wideBtn ? 'width:100%' : null }, label);
    const form = h('form', { novalidate: true }, kids, btn, msg);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); if (btn.disabled) return;
      btn.disabled = true; say(msg);
      try { await onSubmit((text, type) => say(msg, text, type)); } catch (err) { say(msg, friendlyError(err), 'err'); }
      btn.disabled = false;
    });
    return form;
  }
  const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  function checkFile(file, types, maxMb) {
    if (!types.includes(file.type)) throw new Error(types.length === 1 ? 'الملف لازم يكون PDF.' : types.includes('application/pdf') ? 'الملف لازم يكون PDF أو صورة.' : 'الإيصال لازم يكون صورة JPG أو PNG أو WEBP.');
    if (file.size > maxMb * 1024 * 1024) throw new Error(`حجم الملف أكبر من ${maxMb}MB.`);
  }
  async function upload(bucket, path, file) { must(await sb.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })); return path; }
  const uploadOwn = (bucket, userId, file) => upload(bucket, `${userId}/${uuid()}.${EXT[file.type]}`, file);   // فولدر الطالب نفسه
  // نفتح التبويب فورًا (قبل الانتظار) عشان المتصفح ما يحظرهوش، وبعدين نوديه على الرابط
  async function openLater(getUrl) {
    const win = window.open('', '_blank');
    try { const url = await getUrl(); if (win) { win.opener = null; win.location.href = url; } else location.href = url; }
    catch (e) { if (win) win.close(); toast(friendlyError(e), 'err'); }
  }
  const openFile = (bucket, path) => openLater(async () => must(await sb.storage.from(bucket).createSignedUrl(path, 120)).signedUrl);
  async function copyText(text, done) { try { await navigator.clipboard.writeText(text); toast(done); } catch (e) { toast(text); } }
  const planPrice = (p) => (p.price_egp === 0 ? 'مجانًا' : `${p.price_egp} جنيه` + (p.months === 1 ? ' / شهر' : ` / ${p.months} شهور`));
  const methodName = (m) => (m === 'instapay' ? 'إنستا باي' : 'WE Pay');
  const isSubscribed = (p) => !!(p.subscribed_until && new Date(p.subscribed_until) > new Date());

  /* ---------- قواعد الحساب (إنشاء الحساب + التسجيل العام + تغيير كلمة المرور) ---------- */
  function checkPassword(p) { if (p.length < 8) throw new Error('كلمة المرور لازم 8 أحرف على الأقل.'); }
  // بعد التسجيل: الرسالة ساعات بتنزل في السبام، والطالب لازم يعلّم إنها مش سبام عشان الجاي يوصله
  const mailNote = (email) => h('div', { class: 'pf-note' }, h('strong', { text: '📧 بص على إيميلك' }), h('br'),
    'بعتنالك رسالة من MH AI Academy على ', h('bdi', { dir: 'ltr', style: 'overflow-wrap:anywhere', text: email }), '. لو مش في الوارد، افتح السبام (Spam)، وادخل على الرسالة واضغط «ليست رسالة غير مرغوب فيها» (Not spam)، عشان رسايلنا الجاية توصلك في الوارد.');
  // موافقات التسجيل: إجبارية، وتاريخها بيتحفظ مع الحساب (consent_at)
  function consentBoxes() {
    const { legalLink } = window.MH;   // من legal.js
    const box = (...text) => { const input = h('input', { type: 'checkbox', required: true }); return { input, el: h('label', { class: 'pf-consent' }, input, h('span', {}, ...text)) }; };
    const guardian = box('ولي أمري عارف وموافق على تسجيلي، وعلى استخدام بياناتي وبياناته في المتابعة والتواصل.');
    const terms = box('قرأت ووافقت على ', legalLink('terms'), ' و', legalLink('privacy'), ' و', legalLink('refund'), '.');
    return { el: h('div', {}, guardian.el, terms.el), check() {
      if (!guardian.input.checked) throw new Error('لازم ولي الأمر يكون موافق على التسجيل. علّم على موافقته.');
      if (!terms.input.checked) throw new Error('لازم توافق على الشروط وسياسة الخصوصية.');
    } };
  }
  function checkSignup(v) {
    const phoneHint = ' غير صحيح (11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015).';
    if (v.full_name.length < 3) throw new Error('اكتب اسمك بالكامل (3 أحرف على الأقل).');
    if (!PHONE_RE.test(v.phone)) throw new Error('رقم موبايل الطالب' + phoneHint);
    if (!v.parent_phone) throw new Error('رقم ولي الأمر إجباري.');
    if (!PHONE_RE.test(v.parent_phone)) throw new Error('رقم ولي الأمر' + phoneHint);
    if (!v.grade) throw new Error('اختر الصف الدراسي.');
    if (!v.email) throw new Error('الإيميل إجباري.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) throw new Error('الإيميل غير صحيح.');
    checkPassword(v.password);
  }
  const signUp = ({ email, password, full_name, phone, parent_phone, grade }) => sb.auth.signUp({ email, password, options: { data: { full_name, phone, parent_phone, grade, consent_at: new Date().toISOString(), guardian_consent: true } } });

  /* ---------- الجلسة والصلاحيات ---------- */
  async function getUser() { const { data } = await sb.auth.getSession(); return data && data.session ? data.session.user : null; }
  async function getProfile(user) {
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error) throw error;
    return data || { id: user.id, full_name: '', phone: '', grade: null, role: 'student' };
  }
  async function requireUser(opts) {
    const admin = opts && opts.admin;
    const user = await getUser();
    if (!user) {
      const page = (location.pathname.split('/').pop() || 'lessons.html').replace(/^$/, 'lessons.html');
      location.replace('login.html?next=' + encodeURIComponent(page.endsWith('.html') ? page : page + '.html'));
      return null;
    }
    let profile;
    try { profile = await getProfile(user); }
    catch (e) { toast(friendlyError(e), 'err'); profile = { id: user.id, full_name: '', phone: '', role: 'student' }; }
    if (admin && profile.role !== 'admin') { location.replace('lessons.html'); return null; }
    return { user, profile };
  }
  async function loadSettings() { return Object.fromEntries(must(await sb.from('settings').select('key,value')).map((r) => [r.key, r.value])); }

  /* ---------- الهيدر + تغيير كلمة المرور ---------- */
  function passwordModal() {
    const p1 = h('input', { class: 'form-input', type: 'password', autocomplete: 'new-password', minlength: '8', required: true, placeholder: '8 أحرف على الأقل' });
    const p2 = h('input', { class: 'form-input', type: 'password', autocomplete: 'new-password', required: true, placeholder: 'أعد كتابتها' });
    const m = openModal({ title: 'تغيير كلمة المرور', body: makeForm([field('كلمة المرور الجديدة', p1), field('تأكيد كلمة المرور', p2)], 'حفظ كلمة المرور', async () => {
      checkPassword(p1.value);
      if (p1.value !== p2.value) throw new Error('كلمتا المرور غير متطابقتين.');
      must(await sb.auth.updateUser({ password: p1.value }));
      toast('تم تغيير كلمة المرور ✅'); m.close();
    }) });
  }
  function renderHeader({ active, profile }) {
    const host = $('#platformHeader'); if (!host) return;
    const link = (href, label, key) => h('a', { href, class: active === key ? 'active' : '' }, label);
    host.replaceChildren(h('header', { class: 'pf-header' }, h('div', { class: 'pf-wrap' },
      h('a', { class: 'pf-brand', href: 'index.html', 'aria-label': 'MH AI Academy' }, h('img', { src: 'assets/logo.svg', alt: 'MH AI Academy', width: '150', height: '38' })),
      h('nav', { class: 'pf-nav', 'aria-label': 'التنقل' },
        link('index.html', 'الرئيسية', 'home'), link('lessons.html', 'الحصص والملفات', 'lessons'), link('register.html', 'التسجيل / الاشتراك', 'register'),
        profile && profile.role === 'admin' ? link('admin.html', 'لوحة التحكم', 'admin') : null),
      h('div', { class: 'pf-user' },
        h('span', { class: 'pf-name', text: (profile && profile.full_name) || '' }),
        btn('كلمة المرور', passwordModal), btn('خروج', async () => { await sb.auth.signOut(); location.replace('login.html'); })))));
  }

  // معرّف ثابت للجهاز ده (لتنبيه الأدمن لو الحساب اتفتح من أجهزة كتير — مفيش منع)
  function touchDevice() {
    try {
      let id = localStorage.getItem('mh_device'); if (!id) { id = uuid(); localStorage.setItem('mh_device', id); }
      if (sessionStorage.getItem('mh_device_sent')) return; sessionStorage.setItem('mh_device_sent', '1');
      sb.rpc('touch_device', { p_device: id, p_ua: navigator.userAgent.slice(0, 200) }).then(() => {}, () => {});
    } catch (e) { /* التخزين مقفول: مش مهم */ }
  }

  window.MH = { sb, CFG, $, $$, h, toast, openModal, friendlyError, getUser, getProfile, requireUser, touchDevice, loadSettings, renderHeader,
    btn, badge, kv, say, field, withEye, must, digitsOnly, phoneInput, gradeOptions, makeForm, checkFile, upload, uploadOwn, openLater, openFile, copyText, planPrice, methodName, isSubscribed, checkPassword, checkSignup, consentBoxes, mailNote, signUp,
    GRADES, GRADE_INFO, loadGrades, PHONE_RE, cleanEmail, uuid, fmtDate, gradeLabel, LETTERS: ['أ', 'ب', 'ج', 'د', 'هـ', 'و'] };
})();
