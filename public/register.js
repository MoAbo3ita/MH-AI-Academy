/* صفحة التسجيل — المحتوى يتغيّر حسب "حالة التسجيل" اللي بيحددها الأدمن:
   registration → نموذج تسجيل عادي | subscription → صفحة اشتراك مدفوع | closed → رسالة قفل */
(async function () {
  'use strict';
  const M = window.MH;
  const root = document.getElementById('registerRoot');
  if (!M || !root) return;
  const { sb, h, toast, field, must, phoneInput, gradeOptions, makeForm, paymentForm, planPrice, PHONE_RE, GRADES, GRADE_INFO, fmtDate, getUser, getProfile, CFG } = M;
  let S = {}; // الإعدادات العامة
  const WA = () => ((S.contact_whatsapp || CFG.WHATSAPP).replace(/\D/g, ''));
  let PLANS = []; // خطط الاشتراك (من لوحة الأدمن)
  const groupLink = (g) => (GRADE_INFO[g] || {}).whatsapp_group || '';
  const view = (...n) => root.replaceChildren(...n);
  const card = (...k) => h('div', { class: 'glass-card reg-card' }, ...k);
  const heading = (a, accent, desc) => h('div', { class: 'section-head' },
    h('h1', { class: 'section-title' }, a + ' ', h('span', { class: 'gradient-text', text: accent })), desc ? h('p', { class: 'section-desc', text: desc }) : null);
  const waBtn = (text, msg) => h('a', { class: 'btn btn-whatsapp btn-glow', target: '_blank', rel: 'noopener noreferrer', href: `https://wa.me/${WA()}?text=${encodeURIComponent(msg || 'السلام عليكم')}` },
    h('img', { src: 'assets/icons/whatsapp.svg', alt: '', width: '20', height: '20' }), text);

  async function load() {
    const [settings, plans] = await Promise.all([M.loadSettings(),
      sb.from('plans').select('*').eq('kind', 'subscription').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      M.loadGrades()]);
    S = settings; PLANS = plans.data || [];
  }

  /* ---------- 1) التسجيل مقفول ---------- */
  function renderClosed() {
    view(heading('التسجيل', 'مقفول حاليًا'), card(
      h('p', { class: 'reg-lead', text: S.registration_closed_message || 'التسجيل مقفول حاليًا.' }),
      h('div', { class: 'pf-actions', style: 'justify-content:center' }, waBtn('اسأل عن موعد فتح التسجيل', 'السلام عليكم، عايز أعرف موعد فتح التسجيل في MH AI Academy'),
        h('a', { class: 'pf-btn ghost', href: 'index.html' }, 'الرئيسية'))));
  }

  /* ---------- 2) التسجيل العادي ---------- */
  const ACCOUNT = {   // حالة حساب الطالب بعد التسجيل: [الزرار، الصفحة، الرسالة]
    in: ['ادخل على الحصص', 'lessons.html', '✅ اتعملك حساب على المنصة، وتقدر تدخل بالإيميل وكلمة المرور دول في أي وقت.'],
    confirm: ['تسجيل الدخول', 'login.html', '📧 اتعملك حساب على المنصة. افتح الإيميل وأكّد حسابك، وبعدها سجّل دخول بالإيميل وكلمة المرور.'],
    exists: ['تسجيل الدخول', 'login.html', 'الإيميل ده عنده حساب على المنصة من قبل. سجّل دخول بيه.']
  };
  function renderSuccess(grade, already, acct, email) {
    const link = groupLink(grade), [label, href, note] = ACCOUNT[acct];
    view(card(
      h('div', { class: 'reg-ok', 'aria-hidden': 'true' }, '✓'),
      h('h2', { class: 'reg-title', text: already ? 'أنت مسجّل بالفعل' : 'تم تسجيل بياناتك بنجاح' }),
      h('p', { class: 'reg-lead', text: already ? 'بياناتك عندنا من قبل. يمكنك الانضمام إلى جروب الواتساب الخاص بصفك.' : 'شكرًا لتسجيلك في MH AI Academy. انضم الآن إلى جروب الواتساب الخاص بصفك لتصلك مواعيد الحصص والواجبات.' }),
      already && acct === 'exists' ? null : M.mailNote(email),   // مسجّل وعنده حساب من قبل: مفيش رسالة جديدة
      h('div', { class: 'pf-actions', style: 'justify-content:center' },
        link ? h('a', { class: 'btn btn-whatsapp btn-glow', href: link, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src: 'assets/icons/whatsapp.svg', alt: '', width: '20', height: '20' }), 'انضم لجروب ' + grade) : waBtn('تواصل معنا'),
        h('a', { class: 'pf-btn', href }, label),
        h('a', { class: 'pf-btn ghost', href: 'index.html' }, 'الرئيسية')),
      h('p', { class: 'reg-lead', text: note })));
    scrollTo(0, 0);   // على الموبايل الصفحة بتبقى نازلة عند الزرار، فالنتيجة ما كانتش بتبان
  }

  function renderRegistration() {
    const name = h('input', { class: 'form-input', type: 'text', autocomplete: 'name', maxlength: '100', placeholder: 'اكتب اسمك الثلاثي' });
    const phone = phoneInput(), parent = phoneInput();
    phone.autocomplete = 'tel'; parent.autocomplete = 'off';
    const grade = h('select', { class: 'form-input' }, gradeOptions(GRADES, 'اختر الصف الدراسي'));
    const email = h('input', { class: 'form-input', type: 'email', dir: 'ltr', maxlength: '120', autocomplete: 'email', placeholder: 'example@gmail.com' });
    const pass = h('input', { class: 'form-input', type: 'password', dir: 'ltr', minlength: '8', maxlength: '72', autocomplete: 'new-password', placeholder: '8 حروف أو أرقام على الأقل' });
    const consent = M.consentBoxes();
    const hp = h('input', { type: 'text', tabindex: '-1', autocomplete: 'off', name: 'website', id: 'website' });
    const form = makeForm([
      field('الاسم بالكامل', name), field('رقم هاتف الطالب', phone), field('رقم ولي الأمر (إجباري)', parent, 'لازم رقم صحيح من 11 رقم — هنتواصل معاه بخصوص متابعة مستواك.'),
      field('الصف الدراسي', grade), field('الإيميل (إجباري)', email, 'هيوصلك عليه تأكيد التسجيل وأي تحديثات.'), field('كلمة المرور (إجباري)', pass, 'هتدخل بيها على المنصة بالإيميل ده عشان تتفرج على الحصص.'),
      h('div', { class: 'hp-field', 'aria-hidden': 'true' }, h('label', { for: 'website', text: 'اترك هذا الحقل فارغًا' }), hp), consent.el], 'سجّل الآن', async (status) => {
      if (hp.value) return; // Honeypot
      const v = { full_name: name.value.trim(), phone: phone.value, parent_phone: parent.value, grade: grade.value, email: M.cleanEmail(email.value), password: pass.value };
      M.checkSignup(v); consent.check();
      status('جارٍ التسجيل…');
      // الطالب بيتعمله حساب كمان، عشان يظهر في «الطلاب» والأدمن يقدر يديله اشتراك
      const su = await M.signUp(v);
      const exists = su.error && /already|registered|exists/i.test(su.error.message || '');
      if (!exists) must(su);
      const acct = exists ? 'exists' : su.data && su.data.session ? 'in' : 'confirm';
      const { password, ...row } = v;   // كلمة المرور للحساب بس، ما بتتخزنش مع التسجيل
      const { error } = await sb.from('registrations').insert(row);
      if (!error || error.code === '23505') return renderSuccess(v.grade, !!error, acct, v.email);   // 23505: نفس الرقم والصف مسجّل قبل كده
      if (error.code !== '42501') throw error;
      toast('التسجيل اتغيّر حاليًا. جارٍ تحديث الصفحة…', 'err'); await init();   // الأدمن قفل التسجيل أثناء ما كان الطالب بيملأ النموذج
    });
    view(heading('سجّل', 'الآن', 'املأ البيانات التالية، وبعد نجاح التسجيل هيظهر لك جروب الواتساب الخاص بصفك.'), card(form));
  }

  /* ---------- 3) الاشتراك (مدفوع) ---------- */
  function planList() {
    if (!PLANS.length) return h('p', { class: 'reg-lead', text: 'لا توجد خطط اشتراك متاحة حاليًا. تواصل معنا.' });
    return h('div', { class: 'reg-plans' }, PLANS.map((p) => h('div', { class: 'reg-plan' }, h('strong', { text: p.name }), h('span', { class: 'reg-price', text: planPrice(p) }))));
  }
  async function renderSubscription() {
    const user = await getUser();
    if (!user) {
      return view(heading('الاشتراك في', 'المنصة', 'سجّل دخول أو أنشئ حسابك أولًا، وبعدها اختر خطتك وادفع بإنستا باي أو WE Pay.'), card(
        planList(), h('p', { class: 'reg-lead', text: 'الاشتراك الساري بيفتح لك المحتوى المخصص للمشتركين (حصص وملفات) طوال مدة الاشتراك.' }),
        h('div', { class: 'pf-actions', style: 'justify-content:center' },
          h('a', { class: 'pf-btn', href: 'login.html?next=register.html' }, 'تسجيل الدخول'),
          h('a', { class: 'pf-btn ghost', href: 'login.html?tab=signup&next=register.html' }, 'إنشاء حساب جديد'))));
    }
    const [profile, subs] = await Promise.all([getProfile(user), sb.from('subscriptions').select('*').eq('user_id', user.id).order('created_at', { ascending: false })]);
    const latest = (subs.data || [])[0];
    const active = M.isSubscribed(profile);
    const pending = latest && latest.status === 'pending';

    const status = [];
    if (active) status.push(h('div', { class: 'pf-note ok-note' }, '✅ اشتراكك ساري حتى ', h('strong', { text: fmtDate(profile.subscribed_until) }), ' ',
      h('a', { href: 'lessons.html', class: 'pf-link', text: 'افتح الحصص والملفات' }), groupLink(profile.grade) ? [' · ', h('a', { href: groupLink(profile.grade), target: '_blank', rel: 'noopener noreferrer', class: 'pf-link', text: 'جروب الواتساب' })] : null));
    if (pending) status.push(h('div', { class: 'pf-note' }, '⏳ طلب الاشتراك الأخير قيد المراجعة. هنفعّله أول ما نراجع الدفع.'));
    if (latest && latest.status === 'rejected' && !pending) status.push(h('div', { class: 'pf-note err-note' }, '❌ تم رفض طلبك السابق' + (latest.admin_note ? ': ' + latest.admin_note : '') + '. تقدر تحاول مرة تانية.'));

    if (pending) return view(heading('الاشتراك في', 'المنصة'), card(...status, h('div', { class: 'pf-actions', style: 'justify-content:center' }, waBtn('تواصل معنا'), h('a', { class: 'pf-btn ghost', href: 'lessons.html' }, 'الحصص'))));

    let planId = null;
    const grade = h('select', { class: 'form-input' }, gradeOptions(GRADES));
    grade.value = profile.grade || GRADES[0];
    const planBox = h('div', { class: 'pf-pay', id: 'planBox' });
    const amount = h('strong', { text: '—' });
    const drawPlans = () => {
      const list = PLANS.filter((p) => p.grade === 'all' || p.grade === grade.value);
      planId = list[0] ? list[0].id : null; amount.textContent = list[0] ? planPrice(list[0]) : '—';
      if (!list.length) return planBox.replaceChildren(h('p', { class: 'pf-sub', text: 'لا توجد خطط متاحة لهذا الصف حاليًا. تواصل معنا.' }));
      planBox.replaceChildren(...list.map((p, i) => h('label', {}, h('input', { type: 'radio', name: 'plan', value: p.id, checked: i === 0, onchange: () => { planId = p.id; amount.textContent = planPrice(p); } }),
        h('span', {}, p.name, p.details ? [h('br'), h('small', { style: 'color:var(--text-secondary);font-weight:600', text: p.details.split(/\r?\n/)[0] })] : null), h('span', { class: 'pf-num', text: planPrice(p) }))));
    };
    grade.addEventListener('change', drawPlans); drawPlans();
    const parent = phoneInput(profile.parent_phone);
    const { form, resetCoupon } = paymentForm({ target: 'subscription', price: () => (PLANS.find((p) => p.id === planId) || {}).price_egp || 0, senderPhone: profile.phone, settings: S, userId: user.id,
      submitLabel: 'إرسال طلب الاشتراك', duplicate: 'عندك طلب اشتراك قيد المراجعة بالفعل.',
      intro: [field('الصف', grade, active ? 'الاشتراك بيفتح محتوى الصف ده بس. لو اخترت صف غير صفّك الحالي، حسابك هيتنقل للصف الجديد بعد الموافقة.' : 'الاشتراك بيفتح محتوى الصف ده بس.'),
        h('div', { class: 'pf-field' }, h('label', { text: 'اختر الخطة' }), planBox),
        h('div', { class: 'pf-note' }, 'قيمة الخطة المختارة: ', amount, '. حوّل المبلغ على أحد الأرقام ثم ارفع صورة الإيصال، وهنفعّل اشتراكك بعد مراجعة الدفع.'),
        field('رقم ولي الأمر (إجباري)', parent)],
      check: () => {
        if (!planId) throw new Error('اختر خطة اشتراك.');
        if (!parent.value) throw new Error('رقم ولي الأمر إجباري.');
        if (!PHONE_RE.test(parent.value)) throw new Error('رقم ولي الأمر غير صحيح.');
      },
      save: async (payment) => {   // الصف نفسه بيتغيّر لما الأدمن يوافق (في قاعدة البيانات)
        if (parent.value !== profile.parent_phone) { const r = await sb.from('profiles').update({ parent_phone: parent.value }).eq('id', user.id); if (r.error) return r; }
        return sb.from('subscriptions').insert({ plan_id: planId, grade: grade.value, ...payment });
      },
      done: async () => { toast('تم إرسال طلب الاشتراك ✅'); await renderSubscription(); } });
    planBox.addEventListener('change', resetCoupon); grade.addEventListener('change', resetCoupon);
    view(heading('الاشتراك في', 'المنصة', active ? 'تقدر تجدّد أو تمدّد اشتراكك من هنا.' : 'اختر خطتك وادفع لتفعيل اشتراكك.'), card(...status, form));
  }

  /* ---------- التشغيل ---------- */
  async function init() {
    view(h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    try { await load(); }
    catch (e) {
      return view(card(h('p', { class: 'reg-lead', text: 'تعذّر تحميل صفحة التسجيل. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.' }),
        h('div', { class: 'pf-actions', style: 'justify-content:center' }, M.btn('إعادة المحاولة', init, ''), waBtn('تواصل معنا'))));
    }
    const mode = S.registration_mode || 'registration';
    if (mode === 'subscription') return renderSubscription();
    if (mode === 'closed') return renderClosed();
    return renderRegistration();
  }
  await init();
})();
