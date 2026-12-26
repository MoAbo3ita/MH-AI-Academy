/* لوحة التحكم — طلبات الدفع وطلبات الاشتراك */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h, $, toast, openModal, fmtDate, methodName } = window.MH;
  const { btn, badge, kv, card, chips, waLink } = A;

  const STATUS = { pending: 'معلّق ⏳', approved: 'مقبول ✓', rejected: 'مرفوض' };
  const FILTERS = [['pending', 'معلّقة'], ['approved', 'مقبولة'], ['rejected', 'مرفوضة'], ['all', 'الكل']];
  const filter = { orders: 'pending', subs: 'pending' };

  A.refreshCounts = () => Promise.all([['orders', '#pendingCount'], ['subscriptions', '#pendingSubs']].map(async ([table, badgeSel]) => {
    const { count } = await sb.from(table).select('id', { count: 'exact', head: true }).eq('status', 'pending');
    $(badgeSel).textContent = count || 0; $(badgeSel).hidden = !count;
  }));
  const fetchRequests = (rpc, status) => sb.rpc(rpc, { p_status: status, p_limit: 300 });
  let early = fetchRequests('admin_orders', 'pending');   // أول قايمة طلبات بتتحمّل قبل ما نفتح التبويب

  async function showReceipt(path) {
    const { data, error } = await sb.storage.from('receipts').createSignedUrl(path, 300);
    if (error) return A.fail(error);
    openModal({ title: 'إيصال الدفع', wide: true, body: h('img', { class: 'pf-receipt', src: data.signedUrl, alt: 'إيصال الدفع' }) });
  }
  // سبب الرفض، أو null لو الأدمن لغى
  const askReject = () => { const r = prompt('سبب الرفض (يظهر للطالب):', ''); return r === null ? null : r.trim(); };

  const requestCard = (o, { kind, title, info, amount, months, extra, canApprove, canReject, approveLabel, review }) => {
    const p = o.student || {};
    return card([badge(STATUS[o.status], o.status), badge(methodName(o.method), 'off'), badge(kind)], title, [info,
      kv('تليفون الطالب', waLink(p.phone)), kv('ولي الأمر', waLink(p.parent_phone)), kv(amount, `${o.amount_egp} ج`),
      o.coupon_code ? kv('كود خصم', `${o.coupon_code} (−${o.discount_egp} ج)`) : null, months, kv('حوّل من رقم', o.sender_phone), kv('رقم العملية', o.transaction_ref || '—'),
      kv('التاريخ', fmtDate(o.created_at)), extra, o.admin_note ? kv('ملاحظة', o.admin_note) : null],
    [o.receipt_path ? btn('🖼 الإيصال', () => showReceipt(o.receipt_path)) : null,
      canApprove ? btn(approveLabel, () => review(o, 'approved'), 'ok sm') : null,
      canReject ? btn('✕ رفض', () => review(o, 'rejected'), 'danger sm') : null], 'pf-order');
  };
  async function renderRequests(page, key, request, errorText, emptyText, toCard) {
    page.toolbar.append(...chips(FILTERS, filter[key], (k) => { filter[key] = k; }));
    page.loading();
    const { data, error } = await request;
    if (error) return page.failed(error, errorText);
    A.refreshCounts();
    if (!data.length) return page.empty(emptyText);
    page.cards(data.map(toCard));
  }

  /* ---------- حصص وملفات ---------- */
  const ITEM = { lesson: 'حصة', pdf: 'ملف', bundle: 'باقة' };
  function itemTitle(o) {
    const it = (o.item_type === 'pdf' ? A.pdfs : A.lessons).find((x) => x.id === o.item_id);
    if (!it) return '(محذوف)';
    return o.item_type === 'bundle' ? `📦 ${it.title} + ${(A.pdfs.find((p) => p.id === it.pdf_id) || { title: 'ملف' }).title}` : it.title;
  }
  async function reviewOrder(o, status) {
    let note = '';
    if (status === 'rejected') { note = askReject(); if (note === null) return; }
    else if (!confirm(`تأكد إنك راجعت التحويل في تطبيقك قبل القبول.\nقبول الطلب (${o.amount_egp} ج)؟`)) return;
    A.run(sb.from('orders').update({ status, admin_note: note }).eq('id', o.id), status === 'approved' ? 'تم قبول الطلب وتفعيل المحتوى ✅' : 'تم رفض الطلب');
  }
  A.tabs.orders = (page) => {
    const request = filter.orders === 'pending' && early ? early : fetchRequests('admin_orders', filter.orders); early = null;
    return renderRequests(page, 'orders', request, 'تعذّر تحميل الطلبات.', 'لا توجد طلبات في هذه القائمة.', (o) => requestCard(o, {
      kind: ITEM[o.item_type], title: itemTitle(o), info: [kv('الطالب', (o.student || {}).full_name || '—'), kv('الصف', (o.student || {}).grade || '—')], amount: 'المبلغ المطلوب',
      canApprove: o.status !== 'approved', canReject: o.status !== 'rejected', approveLabel: '✓ قبول', review: reviewOrder }));
  };

  /* ---------- الاشتراكات ---------- */
  async function reviewSub(s, status) {
    let note = '', months = null;
    if (status === 'rejected') { note = askReject(); if (note === null) return; }
    else {
      const m = prompt(`تأكد إنك راجعت التحويل (${s.amount_egp} ج) في تطبيقك.\nالاشتراك هيفتح محتوى «${s.grade}» بس.\nعدد شهور الاشتراك اللي هتتفعّل:`, String(s.months));
      if (m === null) return; months = parseInt(m, 10);
      if (!(months >= 1 && months <= 12)) return toast('عدد الشهور لازم بين 1 و 12', 'err');
    }
    A.run(sb.rpc('review_subscription', { p_id: s.id, p_status: status, p_note: note, p_months: months }), status === 'approved' ? 'تم تفعيل الاشتراك ✅' : 'تم رفض الطلب');
  }
  A.tabs.subs = (page) => renderRequests(page, 'subs', fetchRequests('admin_subscriptions', filter.subs), 'تعذّر تحميل طلبات الاشتراك.', 'لا توجد طلبات اشتراك في هذه القائمة.', (s) => {
    const p = s.student || {}, pending = s.status === 'pending';
    return requestCard(s, { kind: 'اشتراك', title: p.full_name || '—', info: [kv('الخطة', (A.plans.find((x) => x.id === s.plan_id) || {}).name || '—'), kv('الصف', s.grade)], amount: 'المبلغ',
      months: kv('الشهور', s.months), extra: p.subscribed_until ? kv('اشتراكه الحالي حتى', fmtDate(p.subscribed_until)) : null,
      canApprove: pending, canReject: pending, approveLabel: '✓ قبول وتفعيل', review: reviewSub });
  });
})();
