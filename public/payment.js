/* MH AI Academy — نموذج الدفع (إنستا باي / WE Pay): واحد لشراء الحصص والملفات وللاشتراك */
(function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { sb, h, btn, field, phoneInput, makeForm, must, friendlyError, PHONE_RE } = M;

  // خانة كود الخصم: «تطبيق» بيعرض السعر الجديد من السيرفر، والسيرفر بيحسب السعر النهائي تاني وقت الطلب
  function couponField(target, getPrice) {
    const input = h('input', { class: 'form-input', type: 'text', maxlength: '30', dir: 'ltr', placeholder: 'لو معاك كود (مثال: OFF20)', style: 'text-transform:uppercase' });
    const out = h('small', { role: 'status' });
    const apply = btn('تطبيق', async () => {
      const code = input.value.trim(); if (!code) { out.textContent = ''; return; }
      apply.disabled = true;
      const { data, error } = await sb.rpc('check_coupon', { p_code: code, p_target: target, p_price: getPrice() });
      apply.disabled = false;
      out.style.color = error ? '#f87171' : '#4ade80';
      out.textContent = error ? friendlyError(error) : `✅ الخصم ${data.discount} ج — المطلوب تحويله: ${data.final} جنيه`;
    });
    input.addEventListener('input', () => { out.textContent = ''; });
    const el = h('div', { class: 'pf-field' }, h('label', { text: 'كود خصم' }), h('div', { style: 'display:flex;gap:.5rem' }, input, apply), out);
    return { el, code: () => input.value.trim().toUpperCase() || null, reset: () => { out.textContent = ''; } };
  }

  /* opts: target نوع الكود (lesson/pdf/bundle/subscription) · price() · senderPhone · settings · userId
     intro عناصر قبل خانة الكود · submitLabel · check() فحص إضافي بيرمي خطأ · save(payment) يرجّع نتيجة الإضافة · duplicate رسالة الطلب المكرر · done() */
  M.paymentForm = (opts) => {
    const numbers = { instapay: opts.settings.instapay_number || '01555109204', wepay: opts.settings.wepay_number || '01559160083' };
    let method = 'instapay';
    const choice = (key) => h('label', {}, h('input', { type: 'radio', name: 'method', value: key, checked: key === method, onchange: () => { method = key; } }), M.methodName(key), h('span', { class: 'pf-num', text: numbers[key] }));
    const sender = phoneInput(opts.senderPhone);
    const ref = h('input', { class: 'form-input', type: 'text', maxlength: '60', dir: 'ltr', placeholder: 'اختياري لو رفعت صورة الإيصال' });
    const file = h('input', { class: 'form-input', type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    const coupon = couponField(opts.target, opts.price);
    const form = makeForm([opts.intro, coupon.el,
      h('div', { class: 'pf-pay' }, choice('instapay'), choice('wepay')),
      h('div', { style: 'margin-bottom:1rem' }, btn('نسخ رقم الدفع', () => M.copyText(numbers[method], 'تم نسخ الرقم'))),
      field('رقم الموبايل اللي حوّلت منه', sender), field('رقم العملية (اختياري)', ref),
      field('صورة الإيصال', file, 'صورة (JPG/PNG/WEBP) حتى 5MB. لازم ترفع الصورة أو تكتب رقم العملية.')], opts.submitLabel, async (status) => {
      const f = file.files[0], txn = ref.value.trim();
      if (opts.check) opts.check();
      if (!PHONE_RE.test(sender.value)) throw new Error('رقم الموبايل اللي حوّلت منه غير صحيح.');
      if (!f && !txn) throw new Error('ارفع صورة الإيصال أو اكتب رقم العملية.');
      if (f) M.checkFile(f, ['image/jpeg', 'image/png', 'image/webp'], 5);
      status('جارٍ الإرسال…');
      const receipt = f ? await M.uploadOwn('receipts', opts.userId, f) : null;
      const r = await opts.save({ method, sender_phone: sender.value, transaction_ref: txn, receipt_path: receipt, ...(coupon.code() ? { coupon_code: coupon.code() } : {}) });
      if (r.error && receipt) await sb.storage.from('receipts').remove([receipt]);
      if (r.error && r.error.code === '23505' && opts.duplicate) throw new Error(opts.duplicate);
      must(r);
      await opts.done();
    });
    form.append(h('p', { class: 'pf-sub pf-refund' }, 'بإرسال الطلب أنت موافق إن بعد فتح الحصة أو تفعيل الاشتراك مفيش استرداد. ', M.legalLink('refund', 'التفاصيل والاستثناءات')));
    return { form, resetCoupon: coupon.reset };
  };
})();
