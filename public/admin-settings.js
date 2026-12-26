/* لوحة التحكم — الإعدادات، الصفوف، الخطط، وأكواد الخصم */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h, must, makeForm, phoneInput, planPrice, fmtDate, gradeLabel, PHONE_RE } = window.MH;
  const { btn, badge, kv, card, row, inp, num, area, select, checkbox, checkRow, field, section, formModal, toggle, number } = A;
  const note = (text) => h('span', { class: 'pf-sub', style: 'margin:0', text });

  /* ---------- الإعدادات (وفيها التحكم في حالة التسجيل) ---------- */
  const MODES = [
    ['registration', '📝 تسجيل عادي', 'نموذج بسيط (الاسم، رقم الطالب، رقم ولي الأمر، الصف) وبعده يظهر جروب الواتساب. مناسب لأول السنة.'],
    ['subscription', '⭐ اشتراك', 'التسجيل العادي يتقفل، وتظهر صفحة اشتراك مدفوعة (إنستا باي / WE Pay) للطلاب بحسابات. مناسب لباقي السنة.'],
    ['closed', '⛔ مقفول', 'لا تسجيل ولا اشتراك. بتظهر رسالة القفل اللي تكتبها تحت.']];
  A.tabs.settings = (page) => {
    const S = A.settings, para = (text) => h('p', { class: 'pf-sub', style: 'margin:0', text });
    let mode = S.registration_mode || 'registration';
    const current = h('strong', { text: MODES.find((m) => m[0] === mode)[1] });
    const modeBox = h('div', { class: 'pf-pay' }, MODES.map(([k, title, desc]) => h('label', { style: 'align-items:flex-start' },
      h('input', { type: 'radio', name: 'mode', value: k, checked: k === mode, onchange: () => { mode = k; } }), h('span', {}, h('strong', { text: title }), h('br'), h('small', { style: 'color:var(--text-secondary);font-weight:600', text: desc })))));
    const closedMsg = area(S.registration_closed_message, { maxlength: '300' });
    const wa = phoneInput((S.contact_whatsapp || '').replace(/^20/, '0')), phone = phoneInput(S.contact_phone), insta = phoneInput(S.instapay_number), we = phoneInput(S.wepay_number);
    const price = inp({ type: 'number', min: '0', value: S.default_lesson_price || '' });
    const form = makeForm([
      section('حالة صفحة التسجيل', h('p', { class: 'pf-sub', style: 'margin-bottom:1rem' }, 'الحالة الحالية: ', current), modeBox, field('رسالة القفل (تظهر لما التسجيل يكون مقفول)', closedMsg)),
      section('أرقام التواصل (تتطبق على كل لينكات الواتساب والاتصال في الموقع)', row(field('رقم الواتساب', wa), field('رقم الاتصال', phone)), para('أسعار الاشتراك والخطط بتتعدل من تبويب «الخطط».')),
      section('جروبات الواتساب (تظهر بعد التسجيل)', para('لينك جروب كل صف بيتحدد من تبويب «🎓 الصفوف» (وتقدر تضيف أي صف جديد هناك).')),
      section('الدفع والأسعار', row(field('رقم إنستا باي', insta), field('رقم WE Pay', we)), field('السعر الافتراضي للحصة الجديدة (جنيه)', price)), h('br')], 'حفظ الإعدادات', async (status) => {
      if (!PHONE_RE.test(insta.value) || !PHONE_RE.test(we.value)) throw new Error('أرقام الدفع لازم تكون 11 رقم صحيح.');
      if (!PHONE_RE.test(wa.value)) throw new Error('رقم الواتساب لازم يكون رقم موبايل مصري صحيح (11 رقم).');
      if (!PHONE_RE.test(phone.value)) throw new Error('رقم الاتصال لازم يكون 11 رقم صحيح.');
      if (mode === 'closed' && !closedMsg.value.trim()) throw new Error('اكتب رسالة القفل.');
      const values = { registration_mode: mode, registration_closed_message: closedMsg.value.trim(), contact_whatsapp: '2' + wa.value, contact_phone: phone.value, instapay_number: insta.value, wepay_number: we.value, default_lesson_price: String(number(price.value, 85)) };
      must(await sb.from('settings').upsert(Object.entries(values).map(([key, value]) => ({ key, value })), { onConflict: 'key' }));
      Object.assign(A.settings, values); current.textContent = MODES.find((m) => m[0] === mode)[1];
      status('تم الحفظ ✅ — التغيير ظاهر للطلاب فورًا.', 'ok');
    }, false);
    form.style.maxWidth = '640px';
    page.content.replaceChildren(form);
  };

  /* ---------- الصفوف (أي صف في أي مرحلة) ---------- */
  const WA_GROUP_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+(\?[^\s]*)?$/;
  A.tabs.grades = (page) => {
    page.toolbar.append(btn('＋ صف جديد', () => gradeForm(), ''));
    if (!A.grades.length) return page.empty('لا توجد صفوف. اضغط «صف جديد».');
    page.cards(A.grades.map((g) => card([badge(g.is_active ? 'ظاهر للطلاب' : 'مخفي', g.is_active ? 'ok' : 'off'), badge(g.whatsapp_group ? 'جروب واتساب ✓' : 'بدون جروب')], g.name, null,
      [btn('تعديل', () => gradeForm(g)), toggle('grades', g, 'is_active', ['إخفاء', 'إظهار'], A.refresh), btn('حذف', () => A.confirmRun(`حذف الصف "${g.name}"؟`, () => sb.rpc('delete_grade', { p_name: g.name }), A.refresh), 'danger sm')])));
  };
  function gradeForm(it) {
    const name = inp({ maxlength: '60', placeholder: 'مثال: الصف الثالث الإعدادي', value: it ? it.name : '', disabled: !!it });
    const link = inp({ dir: 'ltr', placeholder: 'https://chat.whatsapp.com/…', value: it ? it.whatsapp_group : '' });
    const sort = num({ min: '0', value: it ? it.sort_order : (A.grades.length + 1) * 10 });
    formModal({ title: it ? 'تعديل الصف' : 'صف جديد', label: it ? 'حفظ' : 'إضافة',
      kids: [field('اسم الصف', name, it ? 'الاسم مش بيتغيّر بعد الإضافة (اخفِ الصف وأضف صف جديد لو عايز اسم تاني).' : 'اكتب اسم الصف كامل في أي مرحلة (ابتدائي / إعدادي / ثانوي / غيره).'),
        field('لينك جروب الواتساب (اختياري)', link, 'بيظهر للطالب بعد التسجيل.'), field('الترتيب', sort, 'الأصغر يظهر أولًا.')],
      save: async () => {
        const n = name.value.trim().replace(/\s+/g, ' '), l = link.value.trim();
        if (!it && (n.length < 2 || n.length > 60)) throw new Error('اسم الصف لازم يكون من 2 لـ 60 حرف.');
        if (!it && A.grades.some((g) => g.name === n)) throw new Error('الصف ده موجود بالفعل.');
        if (l && !WA_GROUP_RE.test(l)) throw new Error('رابط جروب الواتساب غير صحيح (لازم يبدأ بـ https://chat.whatsapp.com/).');
        const data = { whatsapp_group: l, sort_order: number(sort.value, 100) };
        must(await (it ? sb.from('grades').update(data).eq('id', it.id) : sb.from('grades').insert({ name: n, ...data })));
      } });
  }

  /* ---------- الخطط ---------- */
  A.tabs.plans = (page) => {
    page.toolbar.append(btn('＋ خطة جديدة', () => planForm(), ''), note('خطط «اشتراك» الطالب بيشتريها من صفحة الاشتراك. خطط «عرض فقط» بتظهر في صفحة الأسعار بزر تواصل.'));
    if (!A.plans.length) return page.empty('لا توجد خطط. اضغط «خطة جديدة».');
    page.cards(A.plans.map((p) => card([badge(p.is_active ? 'ظاهرة' : 'مخفية', p.is_active ? 'ok' : 'off'), p.kind === 'subscription' ? badge('⭐ اشتراك', 'lock') : badge('عرض فقط'), badge(gradeLabel(p.grade))], p.name,
      [h('p', { style: 'font-weight:900;color:var(--color-accent);font-size:1.15rem', text: planPrice(p) }), p.details ? h('p', { style: 'white-space:pre-line', text: p.details }) : null],
      [toggle('plans', p, 'is_active', ['إخفاء', 'إظهار'], A.refresh), btn('تعديل', () => planForm(p)),
        btn('حذف', () => A.confirmRun(`حذف خطة "${p.name}"؟ طلبات الاشتراك القديمة هتفضل محفوظة.`, () => sb.from('plans').delete().eq('id', p.id), A.refresh), 'danger sm')])));
  };
  function planForm(it) {
    const name = inp({ maxlength: '80', value: it ? it.name : '' });
    const grade = select([['all', 'كل الصفوف'], ...A.gradeNames().map((g) => [g, g])], it ? it.grade : 'all');
    const kind = select([['subscription', '⭐ اشتراك (الطالب بيشتريه من صفحة الاشتراك)'], ['info', 'عرض فقط (زر تواصل)']], it ? it.kind : 'subscription');
    const price = num({ min: '0', value: it ? it.price_egp : 150 }), months = num({ min: '1', max: '12', value: it ? it.months : 1 });
    const details = area(it && it.details, { maxlength: '1500', style: 'min-height:120px' });
    const cta = inp({ maxlength: '60', value: it ? it.cta_label : '' }), sort = num({ value: it ? it.sort_order : A.plans.length + 1 }), active = checkbox(it ? it.is_active : true);
    formModal({ title: it ? 'تعديل خطة' : 'خطة جديدة', wide: true,
      kids: [field('اسم الخطة', name), row(field('الصف', grade), field('النوع', kind)), row(field('السعر (جنيه)', price), field('المدة بالشهور', months)),
        field('التفاصيل (سطر لكل نقطة)', details, 'اكتب «العنوان: القيمة» وهتظهر كصف في الكارت، مثال: طريقة الحصص: أونلاين. أي سطر من غير «:» بيظهر كنقطة.'),
        row(field('نص الزر (اختياري)', cta), field('الترتيب', sort)), checkRow(active, 'ظاهرة للطلاب')],
      save: async () => {
        const data = { name: name.value.trim(), grade: grade.value, kind: kind.value, price_egp: parseInt(price.value, 10), months: parseInt(months.value, 10), details: details.value.trim(), cta_label: cta.value.trim(), sort_order: number(sort.value, 0), is_active: active.checked };
        if (data.name.length < 2) throw new Error('اكتب اسم الخطة.');
        if (!(data.price_egp >= 0)) throw new Error('اكتب سعرًا صحيحًا.');
        if (!(data.months >= 1 && data.months <= 12)) throw new Error('المدة من 1 إلى 12 شهر.');
        must(await (it ? sb.from('plans').update(data).eq('id', it.id) : sb.from('plans').insert(data)));
      } });
  }

  /* ---------- أكواد الخصم ---------- */
  const TARGETS = [['all', 'كل حاجة'], ['lesson', 'الحصص'], ['pdf', 'الملفات'], ['bundle', 'الباقات'], ['subscription', 'الاشتراكات']];
  A.tabs.coupons = async (page) => {
    page.toolbar.append(btn('＋ كود جديد', () => couponForm(), ''), note('السيرفر هو اللي بيحسب السعر بعد الخصم. الطلب المرفوض بيرجّع مرة الاستخدام.'));
    page.loading();
    const [{ data, error }, stats] = await Promise.all([sb.from('coupons').select('*').order('created_at', { ascending: false }), sb.rpc('admin_stats')]);
    if (error) return page.failed(error, 'تعذّر تحميل الأكواد.');
    if (!data.length) return page.empty('مفيش أكواد خصم لسه.');
    page.cards(data.map((c) => {
      const used = ((stats.data || {}).coupons || []).find((x) => x.code === c.code) || { uses: 0, discount: 0 };
      const state = !c.is_active ? 'موقوف' : c.expires_at && new Date(c.expires_at) < new Date() ? 'منتهي' : 'شغال';
      return card([badge(state, state === 'شغال' ? 'ok' : 'off'), badge(TARGETS.find((t) => t[0] === c.applies_to)[1])], h('h3', { dir: 'ltr', style: 'text-align:right', text: c.code }),
        [kv('الخصم', c.kind === 'percent' ? `${c.value}%` : `${c.value} ج`), kv('الاستخدام', c.max_uses ? `${used.uses} من ${c.max_uses}` : `${used.uses} (مفتوح)`),
          kv('إجمالي الخصم المقبول', `${used.discount} ج`), kv('ينتهي', c.expires_at ? fmtDate(c.expires_at) : 'مفيش'), c.note ? kv('ملاحظة', c.note) : null],
        [btn(c.is_active ? 'إيقاف' : 'تشغيل', () => A.run(sb.from('coupons').update({ is_active: !c.is_active }).eq('code', c.code))), btn('تعديل', () => couponForm(c)),
          btn('حذف', () => A.confirmRun(`حذف الكود ${c.code}؟ الطلبات القديمة هتفضل زي ما هي.`, () => sb.from('coupons').delete().eq('code', c.code)), 'danger sm')]);
    }));
  };
  function couponForm(it) {
    const code = inp({ maxlength: '30', dir: 'ltr', placeholder: 'مثال: RAMADAN20', value: it ? it.code : '', disabled: !!it, style: 'text-transform:uppercase' });
    const kind = select([['percent', 'نسبة %'], ['amount', 'مبلغ ثابت (جنيه)']], it ? it.kind : 'percent'), target = select(TARGETS, it ? it.applies_to : 'all');
    const value = num({ min: '1', value: it ? it.value : 10 }), max = num({ min: '1', placeholder: 'فاضي = مفتوح', value: (it && it.max_uses) || '' });
    const until = inp({ type: 'date', value: it && it.expires_at ? it.expires_at.slice(0, 10) : '' }), memo = inp({ maxlength: '200', value: it ? it.note : '' });
    formModal({ title: it ? 'تعديل كود' : 'كود خصم جديد', after: A.render,
      kids: [field('الكود', code, 'حروف إنجليزي وأرقام و - أو _ (من 3 لـ 30).'), row(field('النوع', kind), field('القيمة', value)), row(field('على إيه', target), field('أقصى عدد استخدام', max)), row(field('آخر يوم (اختياري)', until), field('ملاحظة لنفسك', memo))],
      save: async () => {
        const c = code.value.trim().toUpperCase(), v = parseInt(value.value, 10), uses = max.value ? parseInt(max.value, 10) : null, percent = kind.value === 'percent';
        if (!it && !/^[A-Z0-9_-]{3,30}$/.test(c)) throw new Error('الكود لازم حروف إنجليزي وأرقام (من 3 لـ 30) من غير مسافات.');
        if (!(v > 0) || (percent && v > 100)) throw new Error(percent ? 'النسبة من 1 لـ 100.' : 'المبلغ لازم أكبر من صفر.');
        if (uses !== null && !(uses > 0)) throw new Error('أقصى عدد استخدام لازم رقم أكبر من صفر.');
        const data = { kind: kind.value, value: v, applies_to: target.value, max_uses: uses, expires_at: until.value ? new Date(until.value + 'T23:59:59').toISOString() : null, note: memo.value.trim() };
        const r = await (it ? sb.from('coupons').update(data).eq('code', it.code) : sb.from('coupons').insert({ code: c, ...data }));
        if (r.error && /duplicate/i.test(r.error.message || '')) throw new Error('الكود ده موجود قبل كده.');
        must(r);
      } });
  }
})();
