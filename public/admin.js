(async function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { sb, h, $, $$, toast, openModal, friendlyError, requireUser, renderHeader, loadSettings, normalizeVideo, detectProvider, PHONE_RE, uuid, GRADES, fmtDate, gradeLabel, CFG } = M;

  const ctxP = requireUser({ admin: true });   // البروفايل بيتحمّل بالتوازي مع باقي البيانات (أسرع)

  const content = $('#content'), toolbar = $('#toolbar');
  let tab = 'orders', orderFilter = 'pending', subFilter = 'pending';
  let settings = {}, lessons = [], pdfs = [], plans = [], allGrades = [];
  const pre = { orders: null };   // تحميل مبكر لأول قايمة طلبات

  const numberOr = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
  const loading = () => content.replaceChildren(h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
  const empty = (t) => content.replaceChildren(h('p', { class: 'pf-empty', text: t }));
  const fail = (e) => toast(friendlyError(e), 'err');
  const field = (label, input, hint) => h('div', { class: 'pf-field' }, h('label', { text: label }), input, hint ? h('small', { text: hint }) : null);
  const kv = (a, b) => h('div', { class: 'pf-kv' }, h('span', {}, a), h('span', {}, String(b)));
  const waLink = (phone) => phone ? h('a', { href: 'https://wa.me/2' + phone, target: '_blank', rel: 'noopener noreferrer', class: 'pf-link', text: phone, dir: 'ltr' }) : h('span', {}, '—');
  const chips = (list, current, set) => list.map(([k, label]) => h('button', { class: 'pf-btn sm ' + (current === k ? '' : 'ghost'), type: 'button', onclick: () => set(k) }, label));

  async function loadCatalog() {
    const [l, p, s, pl, gr] = await Promise.all([
      sb.from('lessons').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
      sb.from('pdf_files').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
      loadSettings(),
      sb.from('plans').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      sb.from('grades').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true })
    ]);
    if (l.error || p.error) fail(l.error || p.error);
    lessons = l.data || []; pdfs = p.data || []; settings = s || {}; plans = (pl && pl.data) || []; allGrades = (gr && !gr.error && gr.data) || [];
  }
  const gradeNames = () => (allGrades.length ? allGrades.map((g) => g.name) : GRADES);
  async function refreshCounts() {
    const [o, s] = await Promise.all([
      sb.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      sb.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'pending')
    ]);
    [['#pendingCount', o.count], ['#pendingSubs', s.count]].forEach(([sel, n]) => { const b = $(sel); b.textContent = n || 0; b.hidden = !n; });
  }
  async function profilesFor(ids) {
    const { data } = await sb.from('profiles').select('*').in('id', [...new Set(ids)]);
    return Object.fromEntries((data || []).map((p) => [p.id, p]));
  }
  // الطلبات/الاشتراكات + بيانات الطالب في طلب واحد (دالة 08). لو لسه ما اتشغّلتش بنرجع للطريقة القديمة.
  async function listWithStudents(kind, status, early) {
    const r = early ? await early : await sb.rpc(kind === 'orders' ? 'admin_orders' : 'admin_subscriptions', { p_status: status, p_limit: 300 });
    if (!r.error && Array.isArray(r.data)) return { rows: r.data, P: Object.fromEntries(r.data.map((x) => [x.user_id, x.student || {}])), error: null };
    let q = sb.from(kind).select('*').order('created_at', { ascending: false }).limit(300);
    if (status !== 'all') q = q.eq('status', status);
    const { data, error } = await q;
    if (error) return { rows: [], P: {}, error };
    return { rows: data, P: await profilesFor(data.map((x) => x.user_id)), error: null };
  }
  async function showReceipt(path) {
    const { data, error } = await sb.storage.from('receipts').createSignedUrl(path, 300);
    if (error || !data) return fail(error || 'تعذّر فتح الإيصال');
    openModal({ title: 'إيصال الدفع', wide: true, body: h('img', { class: 'pf-receipt', src: data.signedUrl, alt: 'إيصال الدفع' }) });
  }

  /* =============== طلبات الدفع (حصص/ملفات) =============== */
  async function renderOrders() {
    toolbar.replaceChildren(...chips([['pending', 'معلّقة'], ['approved', 'مقبولة'], ['rejected', 'مرفوضة'], ['all', 'الكل']], orderFilter, (k) => { orderFilter = k; render(); }));
    loading();
    const early = orderFilter === 'pending' ? pre.orders : null; pre.orders = null;
    const { rows: orders, P, error } = await listWithStudents('orders', orderFilter, early);
    if (error) { fail(error); return empty('تعذّر تحميل الطلبات.'); }
    refreshCounts();
    if (!orders.length) return empty('لا توجد طلبات في هذه القائمة.');
    const itemTitle = (o) => {
      if (o.item_type === 'bundle') { const l = lessons.find((x) => x.id === o.item_id); const f = l && pdfs.find((p) => p.id === l.pdf_id); return l ? '📦 ' + l.title + ' + ' + (f ? f.title : 'ملف') : '(محذوف)'; }
      const it = (o.item_type === 'lesson' ? lessons : pdfs).find((x) => x.id === o.item_id); return it ? it.title : '(محذوف)'; };
    const st = { pending: 'معلّق ⏳', approved: 'مقبول ✓', rejected: 'مرفوض' };
    content.replaceChildren(h('div', { class: 'pf-grid' }, orders.map((o) => {
      const p = P[o.user_id] || {};
      return h('article', { class: 'pf-card glass-card pf-order' },
        h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + o.status }, st[o.status]), h('span', { class: 'pf-badge off' }, o.method === 'instapay' ? 'إنستا باي' : 'WE Pay'), h('span', { class: 'pf-badge info' }, o.item_type === 'lesson' ? 'حصة' : o.item_type === 'bundle' ? 'باقة' : 'ملف')),
        h('h3', { text: itemTitle(o) }), kv('الطالب', p.full_name || '—'), kv('الصف', p.grade || '—'),
        h('div', { class: 'pf-kv' }, h('span', {}, 'تليفون الطالب'), waLink(p.phone)), h('div', { class: 'pf-kv' }, h('span', {}, 'ولي الأمر'), waLink(p.parent_phone)),
        kv('المبلغ المطلوب', `${o.amount_egp} ج`), o.coupon_code ? kv('كود خصم', `${o.coupon_code} (−${o.discount_egp} ج)`) : null, kv('حوّل من رقم', o.sender_phone), kv('رقم العملية', o.transaction_ref || '—'), kv('التاريخ', fmtDate(o.created_at)), o.admin_note ? kv('ملاحظة', o.admin_note) : null,
        h('div', { class: 'pf-actions' },
          o.receipt_path ? h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => showReceipt(o.receipt_path) }, '🖼 الإيصال') : null,
          o.status !== 'approved' ? h('button', { class: 'pf-btn ok sm', type: 'button', onclick: () => reviewOrder(o, 'approved') }, '✓ قبول') : null,
          o.status !== 'rejected' ? h('button', { class: 'pf-btn danger sm', type: 'button', onclick: () => reviewOrder(o, 'rejected') }, '✕ رفض') : null));
    })));
  }
  async function reviewOrder(o, status) {
    let note = '';
    if (status === 'approved') { if (!confirm(`تأكد إنك راجعت التحويل في تطبيقك قبل القبول.\nقبول الطلب (${o.amount_egp} ج)؟`)) return; }
    else { const r = prompt('سبب الرفض (يظهر للطالب):', ''); if (r === null) return; note = r.trim(); }
    const { error } = await sb.from('orders').update({ status, admin_note: note }).eq('id', o.id);
    if (error) return fail(error);
    toast(status === 'approved' ? 'تم قبول الطلب وتفعيل المحتوى ✅' : 'تم رفض الطلب'); render();
  }

  /* =============== طلبات الاشتراك =============== */
  async function renderSubs() {
    toolbar.replaceChildren(...chips([['pending', 'معلّقة'], ['approved', 'مقبولة'], ['rejected', 'مرفوضة'], ['all', 'الكل']], subFilter, (k) => { subFilter = k; render(); }));
    loading();
    const { rows: subs, P, error } = await listWithStudents('subscriptions', subFilter, null);
    if (error) { fail(error); return empty('تعذّر تحميل طلبات الاشتراك. تأكد إنك شغّلت ملف 03_registration_control.sql.'); }
    refreshCounts();
    if (!subs.length) return empty('لا توجد طلبات اشتراك في هذه القائمة.');
    const st = { pending: 'معلّق ⏳', approved: 'مقبول ✓', rejected: 'مرفوض' };
    content.replaceChildren(h('div', { class: 'pf-grid' }, subs.map((s) => {
      const p = P[s.user_id] || {};
      return h('article', { class: 'pf-card glass-card pf-order' },
        h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + s.status }, st[s.status]), h('span', { class: 'pf-badge off' }, s.method === 'instapay' ? 'إنستا باي' : 'WE Pay'), h('span', { class: 'pf-badge info' }, 'اشتراك')),
        h('h3', { text: p.full_name || '—' }), kv('الخطة', (plans.find((x) => x.id === s.plan_id) || {}).name || '—'), kv('الصف', s.grade),
        h('div', { class: 'pf-kv' }, h('span', {}, 'تليفون الطالب'), waLink(p.phone)), h('div', { class: 'pf-kv' }, h('span', {}, 'ولي الأمر'), waLink(p.parent_phone)),
        kv('المبلغ', `${s.amount_egp} ج`), s.coupon_code ? kv('كود خصم', `${s.coupon_code} (−${s.discount_egp} ج)`) : null, kv('الشهور', s.months), kv('حوّل من رقم', s.sender_phone), kv('رقم العملية', s.transaction_ref || '—'), kv('التاريخ', fmtDate(s.created_at)),
        p.subscribed_until ? kv('اشتراكه الحالي حتى', fmtDate(p.subscribed_until)) : null, s.admin_note ? kv('ملاحظة', s.admin_note) : null,
        h('div', { class: 'pf-actions' },
          s.receipt_path ? h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => showReceipt(s.receipt_path) }, '🖼 الإيصال') : null,
          s.status === 'pending' ? h('button', { class: 'pf-btn ok sm', type: 'button', onclick: () => reviewSub(s, 'approved') }, '✓ قبول وتفعيل') : null,
          s.status === 'pending' ? h('button', { class: 'pf-btn danger sm', type: 'button', onclick: () => reviewSub(s, 'rejected') }, '✕ رفض') : null));
    })));
  }
  async function reviewSub(s, status) {
    let note = '', months = null;
    if (status === 'approved') {
      const m = prompt(`تأكد إنك راجعت التحويل (${s.amount_egp} ج) في تطبيقك.\nعدد شهور الاشتراك اللي هتتفعّل:`, String(s.months));
      if (m === null) return; months = parseInt(m, 10);
      if (!Number.isFinite(months) || months < 1 || months > 12) return toast('عدد الشهور لازم بين 1 و 12', 'err');
    } else { const r = prompt('سبب الرفض (يظهر للطالب):', ''); if (r === null) return; note = r.trim(); }
    const { error } = await sb.rpc('review_subscription', { p_id: s.id, p_status: status, p_note: note, p_months: months });
    if (error) return fail(error);
    toast(status === 'approved' ? 'تم تفعيل الاشتراك ✅' : 'تم رفض الطلب'); render();
  }

  /* =============== التسجيلات (الصفحة العامة) =============== */
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function exportCsv(rows) {
    const phone = (p) => csvCell('="' + p + '"'); // يحافظ على الصفر في Excel
    const lines = [['الاسم', 'رقم الطالب', 'رقم ولي الأمر', 'الصف', 'تاريخ التسجيل'].map(csvCell).join(',')]
      .concat(rows.map((r) => [csvCell(r.full_name), phone(r.phone), phone(r.parent_phone), csvCell(r.grade), csvCell(fmtDate(r.created_at))].join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'registrations.csv' }); document.body.append(a); a.click(); a.remove();
  }
  async function renderRegistrations() {
    toolbar.replaceChildren(); loading();
    const { data, error } = await sb.from('registrations').select('*').order('created_at', { ascending: false }).limit(3000);
    if (error) { fail(error); return empty('تعذّر تحميل التسجيلات. تأكد إنك شغّلت ملف 03_registration_control.sql.'); }
    const search = h('input', { class: 'form-input', type: 'search', placeholder: 'بحث بالاسم أو الرقم…', 'aria-label': 'بحث' });
    const gsel = h('select', { class: 'form-input', 'aria-label': 'الصف' }, h('option', { value: '' }, 'كل الصفوف'), ...gradeNames().map((g) => h('option', { value: g }, g)));
    let view = data;
    toolbar.replaceChildren(search, gsel, h('span', { class: 'pf-badge info', id: 'regCount' }), h('span', { class: 'pf-spacer' }),
      h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => exportCsv(view) }, '⬇ تصدير CSV'));
    const tbody = h('tbody');
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      view = data.filter((r) => (!gsel.value || r.grade === gsel.value) && (!q || r.full_name.toLowerCase().includes(q) || r.phone.includes(q) || r.parent_phone.includes(q)));
      $('#regCount').textContent = `${view.length} من ${data.length}`;
      tbody.replaceChildren(...view.map((r) => h('tr', {}, h('td', { text: r.full_name }), h('td', {}, waLink(r.phone)), h('td', {}, waLink(r.parent_phone)), h('td', { text: r.grade }), h('td', { text: fmtDate(r.created_at) }),
        h('td', {}, h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm(`حذف تسجيل "${r.full_name}"؟`)) return; const d = await sb.from('registrations').delete().eq('id', r.id); if (d.error) return fail(d.error); toast('تم الحذف'); render(); } }, 'حذف')))));
    };
    search.addEventListener('input', draw); gsel.addEventListener('change', draw); draw();
    content.replaceChildren(data.length ? h('div', { class: 'pf-table-wrap' }, h('table', { class: 'pf-table' }, h('thead', {}, h('tr', {}, ...['الاسم', 'رقم الطالب', 'ولي الأمر', 'الصف', 'التاريخ', ''].map((t) => h('th', { text: t })))), tbody)) : h('p', { class: 'pf-empty', text: 'لا توجد تسجيلات بعد.' }));
  }

  /* =============== الحصص والملفات =============== */
  const accessOf = (it) => (it.is_free ? 'free' : it.for_subscribers ? (it.allow_purchase === false ? 'subscribers' : 'both') : 'paid');
  function itemCard(type, it) {
    const table = type === 'lesson' ? 'lessons' : 'pdf_files';
    const patch = async (obj) => { const { error } = await sb.from(table).update(obj).eq('id', it.id); if (error) return fail(error); await loadCatalog(); render(); };
    const a = accessOf(it);
    return h('article', { class: 'pf-card glass-card' },
      h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (it.is_published ? 'ok' : 'off') }, it.is_published ? 'منشور' : 'مخفي'),
        h('span', { class: 'pf-badge ' + (a === 'free' ? 'free' : 'lock') }, a === 'free' ? 'مجاني' : a === 'subscribers' ? '⭐ للمشتركين فقط' : a === 'both' ? `⭐ مشتركين + شراء ${it.price_egp} ج` : `مدفوع ${it.price_egp} ج`), h('span', { class: 'pf-badge info' }, gradeLabel(it.grade)),
        type === 'lesson' && it.pdf_id ? h('span', { class: 'pf-badge ok' }, `📎 ملف ${(pdfs.find((p) => p.id === it.pdf_id) || {}).price_egp ?? ''} ج`) : null,
        type === 'lesson' && it.pdf_id && it.bundle_price_egp != null ? h('span', { class: 'pf-badge ok' }, `📦 باقة ${it.bundle_price_egp} ج`) : null,
        type === 'lesson' && it.homework ? h('span', { class: 'pf-badge info' }, '📥 فيها واجب') : null),
      h('h3', { text: it.title }), it.description ? h('p', { text: it.description }) : null,
      h('div', { class: 'pf-actions' },
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => patch({ is_published: !it.is_published }) }, it.is_published ? 'إخفاء' : 'نشر'),
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => type === 'lesson' ? lessonForm(it) : pdfForm(it) }, 'تعديل'),
        type === 'lesson' ? h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => quizEditor(it) }, '📝 الاختبار') : null,
        h('button', { class: 'pf-btn danger sm', type: 'button', onclick: () => removeItem(type, it) }, 'حذف')));
  }
  async function removeItem(type, it) {
    if (!confirm(`حذف "${it.title}" نهائيًا؟ لا يمكن التراجع.`)) return;
    if (type === 'pdf') await sb.storage.from('pdfs').remove([it.file_path]);
    if (type === 'lesson' && it.pdf_id) { const own = pdfs.find((p) => p.id === it.pdf_id && p.lesson_only); if (own) await sb.storage.from('pdfs').remove([own.file_path]); }
    const { error } = await sb.from(type === 'lesson' ? 'lessons' : 'pdf_files').delete().eq('id', it.id);
    if (error) return fail(error);
    toast('تم الحذف'); await loadCatalog(); render();
  }
  const basicFields = (it) => {
    const f = {
      title: h('input', { class: 'form-input', type: 'text', maxlength: '140', value: it ? it.title : '' }),
      desc: h('textarea', { class: 'form-input', maxlength: '600' }, it ? it.description : ''),
      // كل حصة/ملف على صف واحد؛ «كل الصفوف» بتفضل بس للحاجات القديمة اللي معمولة كده
      grade: h('select', { class: 'form-input' }, it && it.grade === 'all' ? h('option', { value: 'all' }, 'كل الصفوف') : null, ...gradeNames().map((g) => h('option', { value: g }, g))),
      access: h('select', { class: 'form-input' }, h('option', { value: 'paid' }, 'مدفوع (شراء فردي فقط)'), h('option', { value: 'both' }, '⭐ شراء فردي + مفتوح للمشتركين'), h('option', { value: 'subscribers' }, '⭐ للمشتركين فقط (بدون شراء فردي)'), h('option', { value: 'free' }, 'مجاني لكل الطلاب المسجّلين')),
      pub: h('input', { type: 'checkbox' }),
      price: h('input', { class: 'form-input', type: 'number', min: '0', step: '1', value: it ? it.price_egp : numberOr(settings.default_lesson_price, 85) }),
      sort: h('input', { class: 'form-input', type: 'number', step: '1', value: it ? it.sort_order : 0 })
    };
    f.grade.value = it ? it.grade : gradeNames()[0]; f.access.value = it ? accessOf(it) : 'paid'; f.pub.checked = it ? it.is_published : true;
    const sync = () => { f.price.disabled = !['paid', 'both'].includes(f.access.value); }; f.access.addEventListener('change', sync); sync();
    return f;
  };
  const rowFrom = (f, title) => ({ title, description: f.desc.value.trim(), grade: f.grade.value, is_free: f.access.value === 'free', for_subscribers: ['subscribers', 'both'].includes(f.access.value), allow_purchase: ['paid', 'both', 'free'].includes(f.access.value),
    price_egp: numberOr(f.price.value, 85), is_published: f.pub.checked, sort_order: numberOr(f.sort.value, 0) || 0 });
  const accessHint = 'مدفوع: يشتريها الطالب بسعرها. شراء فردي + مشتركين: يقدر يشتريها أي طالب لوحدها، وتفتح تلقائيًا لأي مشترك اشتراكه ساري. للمشتركين فقط: ما تتباعش لوحدها. مجاني: تفتح لكل الطلاب المسجّلين.';

  function renderLessons() {
    toolbar.replaceChildren(h('button', { class: 'pf-btn', type: 'button', onclick: () => lessonForm() }, '＋ حصة جديدة'));
    if (!lessons.length) return empty('لسه ما أضفتش أي حصة.');
    content.replaceChildren(h('div', { class: 'pf-grid' }, lessons.map((l) => itemCard('lesson', l))));
  }
  function lessonForm(it) {
    const f = basicFields(it);
    f.dur = h('input', { class: 'form-input', type: 'number', min: '0', value: it && it.duration_minutes ? it.duration_minutes : '' });
    f.prov = h('select', { class: 'form-input' }, ...[['youtube', 'يوتيوب (غير مدرج)'], ['drive', 'Google Drive (لازم الملف يكون متاح لأي حد معاه الرابط)'], ['vimeo', 'Vimeo'], ['bunny', 'Bunny Stream'], ['url', 'رابط ملف فيديو مباشر (mp4)']].map(([v, l]) => h('option', { value: v }, l)));
    f.video = h('input', { class: 'form-input', type: 'text', dir: 'ltr', placeholder: 'الصق رابط الفيديو هنا' });
    const own = it && it.pdf_id ? pdfs.find((p) => p.id === it.pdf_id && p.lesson_only) : null;   // ملف الحصة الحالي (لو اترفع معاها)
    f.file = h('input', { class: 'form-input', type: 'file', accept: 'application/pdf' });
    f.filePrice = h('input', { class: 'form-input', type: 'number', min: '0', step: '1', value: own ? own.price_egp : 40 });
    f.pdf = h('select', { class: 'form-input' }, h('option', { value: '' }, own ? 'الإبقاء على ملف الحصة الحالي' : 'بدون ملف جاهز'), ...(own ? [h('option', { value: '__none' }, 'حذف ملف الحصة')] : []),
      ...pdfs.filter((p) => !p.lesson_only).map((p) => h('option', { value: p.id }, 'من قسم الملفات: ' + p.title)));
    f.pdf.value = it && it.pdf_id && !own ? it.pdf_id : '';
    f.bundle = h('input', { class: 'form-input', type: 'number', min: '0', step: '1', placeholder: 'مثال: 100', value: it && it.bundle_price_egp != null ? it.bundle_price_egp : '' });
    const hasFile = () => f.file.files.length > 0 || (f.pdf.value !== '__none' && (f.pdf.value !== '' || !!own || !!(it && it.pdf_id)));
    const syncB = () => { f.bundle.disabled = !hasFile() || !['paid', 'both'].includes(f.access.value); f.filePrice.disabled = !(f.file.files.length > 0 || (own && f.pdf.value === '')); };
    f.file.addEventListener('change', syncB); f.pdf.addEventListener('change', syncB); f.access.addEventListener('change', syncB); syncB();
    f.hw = h('textarea', { class: 'form-input', maxlength: '2000', placeholder: 'مثال: حل تمارين صفحة 12 وارفع صورة الحل' }, it && it.homework ? it.homework : '');
    f.video.addEventListener('input', () => { const d = detectProvider(f.video.value); if (d) f.prov.value = d; });
    f.curr = h('select', { class: 'form-input' }, h('option', { value: '' }, 'بدون (هكتب الأسئلة بإيدي)'));
    const currField = field('📚 درس المنهج', f.curr, 'لو اخترت درس، أول ما تحفظ الحصة هيتعمل امتحان 20 سؤال تلقائي من المذكرة بنظامك، وتقدر تراجعه وتعدّله.');
    currField.hidden = true;
    let autoDesc = '';   // آخر وصف اتكتب من المنهج في الفورم ده
    f.curr.addEventListener('change', async () => {
      const id = f.curr.value;
      if (!id) return;
      f.desc.value = ''; f.desc.placeholder = '✨ بكتب الوصف من المنهج…';
      const { ok, d } = await quizgen({ curriculum_id: id, mode: 'desc' }).catch(() => ({}));
      f.desc.placeholder = '';
      if (f.curr.value !== id) return;   // غيّر الاختيار وهو مستني
      if (ok && d.description) f.desc.value = autoDesc = d.description;
      else toast('ماقدرتش أكتب الوصف دلوقتي، اكتبه بإيدك أو اختار الدرس تاني.');
    });
    loadCurr().then((list) => { if (!list.length) return; list.forEach((c) => f.curr.append(h('option', { value: c.id }, `${c.grade} — الوحدة ${c.unit}: ${c.title}`))); f.curr.value = (it && it.curriculum_id) || ''; currField.hidden = false; });
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
    const form = h('form', { novalidate: true },
      field('عنوان الحصة', f.title), field('الوصف (اختياري)', f.desc), h('div', { class: 'pf-row' }, field('الصف', f.grade), field('المدة بالدقائق', f.dur)),
      h('div', { class: 'pf-row' }, field('مصدر الفيديو', f.prov), field('رابط/معرّف الفيديو', f.video, it ? 'اتركه فارغًا للإبقاء على الفيديو الحالي' : null)),
      field('نوع الإتاحة', f.access, accessHint), h('div', { class: 'pf-row' }, field('السعر (جنيه)', f.price), field('الترتيب', f.sort, 'الأصغر يظهر أولًا')),
      h('div', { class: 'pf-note', style: 'margin:.6rem 0' }, '📎 ملف الحصة: ارفع الـ PDF مع الحصة وحدد سعره. بيتباع من جوه الحصة بس (مش بيظهر في قسم «الملفات»). الطالب يختار: الحصة / الملف / الاتنين.'),
      h('div', { class: 'pf-row' }, field(own ? 'استبدال ملف الحصة (اختياري)' : 'ملف PDF للحصة (اختياري)', f.file, 'حتى 50MB'), field('سعر الملف (جنيه)', f.filePrice, 'بيتباع لوحده بالسعر ده')),
      h('div', { class: 'pf-row' }, field('أو اربط ملف جاهز من قسم الملفات', f.pdf), field('سعر الباقة (حصة + ملف)', f.bundle, 'اتركه فارغًا لو مفيش باقة. لازم يكون في ملف.')),
      field('📥 الواجب (اختياري)', f.hw, 'لو كتبت واجب، الطالب هيقدر يرفع ملف الحل (PDF أو صورة) من جوه الحصة، وانت تصححه من تبويب «الواجبات».'),
      currField,
      h('label', { class: 'pf-check' }, f.pub, 'منشورة (ظاهرة للطلاب)'), h('br'), btn, msg);
    if (it) sb.from('lesson_media').select('*').eq('lesson_id', it.id).maybeSingle().then(({ data }) => { if (data) f.prov.value = data.provider; });
    const m = openModal({ title: it ? 'تعديل حصة' : 'حصة جديدة', body: form, wide: true });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const title = f.title.value.trim(); if (title.length < 3) return (msg.textContent = 'اكتب عنوانًا للحصة.');
      const raw = f.video.value.trim(); let ref = null;
      if (raw || !it) { ref = normalizeVideo(f.prov.value, raw); if (!ref) return (msg.textContent = /\/folders\//.test(raw) ? 'ده لينك فولدر 📁 — افتح الفولدر، اضغط كليك يمين على الفيديو نفسه ← مشاركة ← نسخ الرابط، والصقه هنا.' : 'رابط الفيديو غير صالح لهذا المصدر. تأكد من اللينك أو اختر المصدر الصحيح.'); }
      const file = f.file.files[0];
      if (file && file.type !== 'application/pdf') return (msg.textContent = 'ملف الحصة لازم يكون PDF.');
      if (file && file.size > 50 * 1024 * 1024) return (msg.textContent = 'حجم الملف أكبر من 50MB.');
      const keepOwn = !!own && f.pdf.value === '';
      if ((file || keepOwn) && !(parseInt(f.filePrice.value, 10) >= 0)) return (msg.textContent = 'اكتب سعر الملف.');
      const hasB = hasFile() && f.bundle.value !== '' && !f.bundle.disabled;
      const row = { ...rowFrom(f, title), duration_minutes: f.dur.value ? numberOr(f.dur.value, null) : null, bundle_price_egp: hasB ? numberOr(f.bundle.value, null) : null };
      if (f.hw.value.trim() || (it && it.homework)) row.homework = f.hw.value.trim() || null;   // بنبعته بس لو فيه واجب (عشان الحفظ يشتغل حتى قبل تشغيل ملف 11)
      if (!currField.hidden) row.curriculum_id = f.curr.value || null;
      const newCurr = row.curriculum_id && row.curriculum_id !== (it && it.curriculum_id);
      const needDesc = row.curriculum_id && (!autoDesc || row.description !== autoDesc);   // الوصف دايمًا من المنهج، حتى لو مكتوب بإيده
      btn.disabled = true; msg.className = 'pf-msg'; msg.textContent = file ? 'جارٍ رفع الملف…' : 'جارٍ الحفظ…';
      let newPath = null, newPdfId = null, oldOwnPath = null;
      try {
        // ملف الحصة: صف في pdf_files بعلامة lesson_only (مخفي من قسم الملفات)
        const pdfRow = { title: title + ' — ملف الحصة', description: '', grade: f.grade.value, is_free: false, for_subscribers: ['subscribers', 'both'].includes(f.access.value),
          allow_purchase: ['paid', 'both', 'free'].includes(f.access.value), price_egp: numberOr(f.filePrice.value, 40), is_published: f.pub.checked, sort_order: row.sort_order, lesson_only: true };
        if (file) {
          newPath = `${uuid()}.pdf`; const up = await sb.storage.from('pdfs').upload(newPath, file, { contentType: 'application/pdf', upsert: false }); if (up.error) throw up.error;
          if (own) { const r = await sb.from('pdf_files').update({ ...pdfRow, file_path: newPath }).eq('id', own.id); if (r.error) throw r.error; oldOwnPath = own.file_path; row.pdf_id = own.id; }
          else { const r = await sb.from('pdf_files').insert({ ...pdfRow, file_path: newPath }).select().single(); if (r.error) throw r.error; newPdfId = r.data.id; row.pdf_id = newPdfId; }
        } else if (keepOwn) {
          const r = await sb.from('pdf_files').update(pdfRow).eq('id', own.id); if (r.error) throw r.error; row.pdf_id = own.id;
        } else if (f.pdf.value === '__none') { row.pdf_id = null; row.bundle_price_egp = null; }
        else if (f.pdf.value) { row.pdf_id = f.pdf.value; }
        else { row.pdf_id = it && it.pdf_id ? it.pdf_id : null; if (!row.pdf_id) row.bundle_price_egp = null; }
        let id = it && it.id;
        if (it) { const r = await sb.from('lessons').update(row).eq('id', id); if (r.error) throw r.error; }
        else { const r = await sb.from('lessons').insert(row).select().single(); if (r.error) throw r.error; id = r.data.id; }
        // لو الأدمن حذف ملف الحصة أو بدّله بملف من القسم: امسح القديم
        if (own && (f.pdf.value === '__none' || f.pdf.value)) { await sb.from('pdf_files').delete().eq('id', own.id); await sb.storage.from('pdfs').remove([own.file_path]); }
        if (oldOwnPath) await sb.storage.from('pdfs').remove([oldOwnPath]);
        if (ref) {
          const mm = await sb.from('lesson_media').upsert({ lesson_id: id, provider: f.prov.value, video_ref: ref }, { onConflict: 'lesson_id' });
          if (mm.error) { if (!it) await sb.from('lessons').delete().eq('id', id); throw mm.error; }
        } else if (it) { await sb.from('lesson_media').update({ provider: f.prov.value }).eq('lesson_id', id); }
        m.close(); toast('تم الحفظ ✅'); await loadCatalog(); render();
        if (needDesc) descFromCurriculum(id, row.curriculum_id);
        if (newCurr) autoQuiz({ ...row, id });
      } catch (err) {
        if (newPdfId) await sb.from('pdf_files').delete().eq('id', newPdfId);
        if (newPath) await sb.storage.from('pdfs').remove([newPath]);
        msg.className = 'pf-msg err'; msg.textContent = friendlyError(err); btn.disabled = false; }
    });
  }
  function renderPdfs() {
    toolbar.replaceChildren(h('button', { class: 'pf-btn', type: 'button', onclick: () => pdfForm() }, '＋ رفع ملف PDF'));
    const lib = pdfs.filter((p) => !p.lesson_only);   // ملفات الحصص بتظهر جوه الحصة بس
    if (!lib.length) return empty('لسه ما رفعتش أي ملف.');
    content.replaceChildren(h('div', { class: 'pf-grid' }, lib.map((p) => itemCard('pdf', p))));
  }
  function pdfForm(it) {
    const f = basicFields(it);
    f.file = h('input', { class: 'form-input', type: 'file', accept: 'application/pdf' });
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
    const form = h('form', { novalidate: true },
      field('عنوان الملف', f.title), field('الوصف (اختياري)', f.desc), field(it ? 'استبدال الملف (اختياري)' : 'ملف PDF', f.file, 'حتى 50MB'),
      h('div', { class: 'pf-row' }, field('الصف', f.grade), field('الترتيب', f.sort)), field('نوع الإتاحة', f.access, accessHint), field('السعر (جنيه)', f.price),
      h('label', { class: 'pf-check' }, f.pub, 'منشور (ظاهر للطلاب)'), h('br'), btn, msg);
    const m = openModal({ title: it ? 'تعديل ملف' : 'رفع ملف PDF', body: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const title = f.title.value.trim(); if (title.length < 3) return (msg.textContent = 'اكتب عنوانًا للملف.');
      const file = f.file.files[0];
      if (!it && !file) return (msg.textContent = 'اختر ملف PDF.');
      if (file && file.type !== 'application/pdf') return (msg.textContent = 'الملف لازم يكون PDF.');
      if (file && file.size > 50 * 1024 * 1024) return (msg.textContent = 'حجم الملف أكبر من 50MB.');
      const row = rowFrom(f, title);
      btn.disabled = true; msg.className = 'pf-msg'; msg.textContent = file ? 'جارٍ رفع الملف…' : 'جارٍ الحفظ…';
      let newPath = null;
      try {
        if (file) { newPath = `${uuid()}.pdf`; const up = await sb.storage.from('pdfs').upload(newPath, file, { contentType: 'application/pdf', upsert: false }); if (up.error) throw up.error; row.file_path = newPath; }
        if (it) { const r = await sb.from('pdf_files').update(row).eq('id', it.id); if (r.error) throw r.error; if (newPath) await sb.storage.from('pdfs').remove([it.file_path]); }
        else { const r = await sb.from('pdf_files').insert(row); if (r.error) throw r.error; }
        m.close(); toast('تم الحفظ ✅'); await loadCatalog(); render();
      } catch (err) { if (newPath) await sb.storage.from('pdfs').remove([newPath]); msg.className = 'pf-msg err'; msg.textContent = friendlyError(err); btn.disabled = false; }
    });
  }

  /* =============== اختبار الحصة (اختيار + مكتوب + شرح) — والتوليد التلقائي من المنهج =============== */
  const QTYPES = { mcq_concept: 'اختيار – مفهوم', mcq_code_output: 'اختيار – ناتج كود', mcq_application: 'اختيار – موقف تطبيقي', mcq_compare: 'اختيار – مقارنة',
    mcq_error: 'اختيار – اكتشاف الخطأ', mcq_judgment: 'اختيار – الحكم على عبارة', mcq_calculation: 'اختيار – حساب', true_false: 'صح أو خطأ',
    short_definition: 'مقالي – عرّف', short_list: 'مقالي – اذكر', short_function: 'مقالي – وظيفة', code_output_written: 'كود – اكتب الناتج' };
  const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
  let currCache = null;
  const loadCurr = async () => {
    if (currCache) return currCache;
    const { data, error } = await sb.from('curriculum').select('id,grade,unit,title,sort_order').order('sort_order').order('created_at');
    return (currCache = error ? [] : data || []);   // قبل تشغيل ملف 15 الجدول مش موجود: نخفي الخيار
  };
  async function quizgen(body) {
    const { data } = await sb.auth.getSession();
    const r = await fetch(CFG.SUPABASE_URL + '/functions/v1/quizgen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.SUPABASE_KEY, Authorization: 'Bearer ' + (data && data.session ? data.session.access_token : CFG.SUPABASE_KEY) },
      body: JSON.stringify(body),
    });
    return { ok: r.ok, d: await r.json().catch(() => ({})) };
  }
  async function genQuestions(curriculumId, count) {
    const { ok, d } = await quizgen({ curriculum_id: curriculumId, count });
    if (!ok || !Array.isArray(d.questions)) throw new Error({ busy: 'الذكاء الاصطناعي عليه ضغط دلوقتي، جرّب كمان دقيقة.', forbidden: 'لازم تكون داخل بحساب الأدمن.', not_configured: 'مفتاح Gemini مش متظبط.' }[d.error] || 'ماقدرتش أعمل الأسئلة، جرّب تاني.');
    return d.questions;
  }
  const saveQuestions = (lessonId, qs, start) => sb.from('quiz_questions').insert(qs.map((q, i) => ({ lesson_id: lessonId, question: q.question, kind: q.kind, qtype: q.qtype, level: q.level || '',
    code: q.code || '', options: q.kind === 'mcq' ? q.options : null, correct: q.kind === 'mcq' ? q.correct : null, answer_text: q.answer_text || '', explanation: q.explanation || '', sort_order: (start + i + 1) * 10 })));
  async function descFromCurriculum(lessonId, curriculumId) {
    const { ok, d } = await quizgen({ curriculum_id: curriculumId, mode: 'desc' }).catch(() => ({}));
    const r = ok && d.description ? await sb.from('lessons').update({ description: d.description }).eq('id', lessonId) : { error: true };
    if (r.error) return toast('ماقدرتش أكتب وصف الحصة من المنهج، جرّب تاني.', 'err');
    toast('✍️ اتكتب وصف الحصة من المنهج'); await loadCatalog(); render();
  }
  // بعد حفظ حصة مربوطة بدرس من المنهج: لو مفيهاش أسئلة، نعمل الامتحان لوحده
  async function autoQuiz(lesson) {
    const { count } = await sb.from('quiz_questions').select('id', { count: 'exact', head: true }).eq('lesson_id', lesson.id);
    if (count) return;
    toast('⏳ بعمل امتحان الحصة من المذكرة… (حوالي دقيقة)');
    try {
      const qs = await genQuestions(lesson.curriculum_id, 20);
      const r = await saveQuestions(lesson.id, qs, 0); if (r.error) throw r.error;
      toast(`✅ اتعمل ${qs.length} سؤال لـ «${lesson.title}». راجعهم.`); quizEditor(lesson);
    } catch (e) { toast(e.message || friendlyError(e), 'err'); }
  }
  const qView = (q, extra) => h('div', { class: 'glass-card', style: 'padding:1rem;margin-bottom:.8rem' },
    h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge info', text: QTYPES[q.qtype] || (q.kind === 'written' ? 'مكتوب' : 'اختيار') }), q.level ? h('span', { class: 'pf-badge', text: q.level }) : null),
    h('strong', { style: 'display:block;margin-top:.4rem', text: q.question }),
    q.code ? h('pre', { class: 'pf-code', dir: 'ltr', text: q.code }) : null,
    q.kind === 'written' ? h('p', { style: 'color:#4ade80;font-weight:700;margin:.4rem 0', text: 'الإجابة النموذجية: ' + q.answer_text })
      : h('ol', { style: 'margin:.5rem 1.5rem;list-style:none' }, (q.options || []).map((o, k) => h('li', { style: k === q.correct ? 'color:#4ade80;font-weight:800' : '', text: `${LETTERS[k]}) ${o}` + (k === q.correct ? ' ✓' : '') }))),
    q.explanation ? h('p', { class: 'pf-sub', style: 'margin:.2rem 0', text: '💡 ' + q.explanation }) : null, extra || null);

  async function quizEditor(lesson) {
    const list = h('div', {}, h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    const m = openModal({ title: '📝 اختبار: ' + lesson.title, body: h('div', {}, h('p', { class: 'pf-sub', text: 'الاختبار اختياري للطالب. الاختيار و«اكتب الناتج» بيتصححوا على السيرفر، والمقالي الطالب بيقارنه بالإجابة النموذجية. الإجابات والشرح بيظهروا للطالب بعد ما يسلّم بس.' }), list), wide: true });
    const draw = async () => {
      const { data, error } = await sb.from('quiz_questions').select('*').eq('lesson_id', lesson.id).order('sort_order').order('created_at');
      if (error) return list.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
      list.replaceChildren(
        h('div', { class: 'pf-actions', style: 'margin:0 0 .8rem' },
          h('button', { class: 'pf-btn', type: 'button', onclick: () => genModal(data.length) }, '✨ ولّد أسئلة تلقائي'),
          h('button', { class: 'pf-btn ghost', type: 'button', onclick: () => qForm(null, data.length) }, '＋ سؤال بإيدي'),
          data.length ? h('button', { class: 'pf-btn danger', type: 'button', onclick: async () => { if (!confirm(`حذف كل الأسئلة (${data.length})؟`)) return; const r = await sb.from('quiz_questions').delete().eq('lesson_id', lesson.id); if (r.error) return fail(r.error); draw(); } }, 'حذف الكل') : null),
        ...data.map((q) => qView(q, h('div', { class: 'pf-actions' },
          h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => qForm(q) }, 'تعديل'),
          h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm('حذف السؤال؟')) return; const r = await sb.from('quiz_questions').delete().eq('id', q.id); if (r.error) return fail(r.error); draw(); } }, 'حذف')))),
        data.length ? null : h('p', { class: 'pf-empty', text: 'مفيش أسئلة لسه. الحصة من غير اختبار.' }));
    };
    const genModal = async (count) => {
      const curr = await loadCurr();
      if (!curr.length) return toast('مفيش منهج متسجل لسه. ابعت المذكرة للمطوّر يضيفها.', 'err');
      const sel = h('select', { class: 'form-input' }, curr.map((c) => h('option', { value: c.id }, `${c.grade} — الوحدة ${c.unit}: ${c.title}`)));
      if (lesson.curriculum_id) sel.value = lesson.curriculum_id;
      const n = h('input', { class: 'form-input', type: 'number', min: '5', max: '30', value: '20' });
      const msg = h('p', { class: 'pf-msg', role: 'alert' }), out = h('div'), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, '✨ ولّد');
      const form = h('form', { novalidate: true }, field('من درس', sel), field('عدد الأسئلة', n, 'نظامك لكل 20 سؤال: 8 اختيار من متعدد + 5 صح أو خطأ + 7 مقالي/كود مكتوب.'), btn, msg);
      const gm = openModal({ title: '✨ توليد أسئلة من المذكرة', body: h('div', {}, form, out), wide: true });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); btn.disabled = true; out.replaceChildren(); msg.className = 'pf-msg'; msg.textContent = '⏳ بيقرا الدرس ويكتب الأسئلة… (حوالي دقيقة)';
        descFromCurriculum(lesson.id, sel.value);   // الوصف بيتكتب من نفس الدرس وهو بيولّد الأسئلة
        try {
          const qs = await genQuestions(sel.value, parseInt(n.value, 10) || 20);
          msg.textContent = `اتعمل ${qs.length} سؤال. شيل علامة ✓ من أي سؤال مش عاجبك، وبعدين احفظ.`;
          const checks = qs.map(() => { const c = h('input', { type: 'checkbox' }); c.checked = true; return c; });
          const save = h('button', { class: 'pf-btn', type: 'button', style: 'width:100%' }, 'حفظ المختار');
          save.onclick = async () => {
            const pick = qs.filter((_, i) => checks[i].checked); if (!pick.length) return toast('اختار سؤال واحد على الأقل', 'err');
            save.disabled = true; const r = await saveQuestions(lesson.id, pick, count); if (r.error) { save.disabled = false; return fail(r.error); }
            gm.close(); toast(`تم حفظ ${pick.length} سؤال ✅`); draw();
          };
          out.replaceChildren(...qs.map((q, i) => qView(q, h('label', { class: 'pf-check' }, checks[i], 'ضيف السؤال ده'))), save);
        } catch (err) { msg.className = 'pf-msg err'; msg.textContent = err.message; }
        btn.disabled = false;
      });
    };
    const qForm = (q, count) => {
      const kind = h('select', { class: 'form-input' }, h('option', { value: 'mcq' }, 'اختيار من متعدد'), h('option', { value: 'written' }, 'مكتوب (مقالي / اكتب الناتج)'));
      const qtype = h('select', { class: 'form-input' }, Object.entries(QTYPES).map(([v, l]) => h('option', { value: v }, l)));
      const question = h('textarea', { class: 'form-input', maxlength: '1000', style: 'min-height:70px' }, q ? q.question : '');
      const code = h('textarea', { class: 'form-input', maxlength: '3000', dir: 'ltr', style: 'min-height:70px;font-family:monospace', placeholder: 'اختياري' }, q ? q.code : '');
      const opts = h('textarea', { class: 'form-input', style: 'min-height:110px', placeholder: 'اختيار في كل سطر (من 2 لـ 6)' }, q && q.options ? q.options.join('\n') : '');
      const correct = h('input', { class: 'form-input', type: 'number', min: '1', max: '6', value: q && q.correct != null ? q.correct + 1 : 1 });
      const answer = h('textarea', { class: 'form-input', maxlength: '1500', style: 'min-height:60px' }, q ? q.answer_text : '');
      const expl = h('textarea', { class: 'form-input', maxlength: '1500', style: 'min-height:60px', placeholder: 'بيظهر للطالب بعد ما يسلّم' }, q ? q.explanation : '');
      kind.value = q ? q.kind : 'mcq'; qtype.value = q ? q.qtype : 'mcq_concept';
      const mcqBox = h('div', {}, field('الاختيارات', opts, 'كل اختيار في سطر لوحده.'), field('رقم الإجابة الصح', correct, '1 = أول سطر'));
      const wBox = h('div', {}, field('الإجابة النموذجية', answer, 'في «اكتب الناتج» الطالب لازم يكتب الناتج ده بالظبط (المسافات مش فارقة).'));
      const sync = () => { mcqBox.hidden = kind.value !== 'mcq'; wBox.hidden = kind.value === 'mcq'; };
      kind.addEventListener('change', sync); sync();
      const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
      const form = h('form', { novalidate: true }, h('div', { class: 'pf-row' }, field('الشكل', kind), field('النوع', qtype)), field('السؤال', question), field('كود (اختياري)', code), mcqBox, wBox, field('💡 الشرح', expl), btn, msg);
      const fm = openModal({ title: q ? 'تعديل سؤال' : 'سؤال جديد', body: form, wide: true });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); msg.className = 'pf-msg err';
        if (question.value.trim().length < 2) return (msg.textContent = 'اكتب السؤال.');
        const row = { lesson_id: lesson.id, question: question.value.trim(), kind: kind.value, qtype: qtype.value, code: code.value.replace(/\s+$/, ''), explanation: expl.value.trim() };
        if (kind.value === 'mcq') {
          const options = opts.value.split('\n').map((x) => x.trim()).filter(Boolean), c = parseInt(correct.value, 10) - 1;
          if (options.length < 2 || options.length > 6) return (msg.textContent = 'الاختيارات لازم من 2 لـ 6.');
          if (!(c >= 0 && c < options.length)) return (msg.textContent = `رقم الإجابة الصح لازم من 1 لـ ${options.length}.`);
          Object.assign(row, { options, correct: c, answer_text: '' });
        } else {
          if (!answer.value.trim()) return (msg.textContent = 'اكتب الإجابة النموذجية.');
          Object.assign(row, { options: null, correct: null, answer_text: answer.value.trim() });
        }
        btn.disabled = true;
        const r = q ? await sb.from('quiz_questions').update(row).eq('id', q.id) : await sb.from('quiz_questions').insert({ ...row, sort_order: (count + 1) * 10 });
        if (r.error) { btn.disabled = false; msg.textContent = friendlyError(r.error); return; }
        fm.close(); draw();
      });
    };
    draw();
    return m;
  }

  /* =============== الواجبات =============== */
  let hwFilter = 'submitted';
  async function renderHomework() {
    toolbar.replaceChildren(...chips([['submitted', 'مستني تصحيح'], ['graded', 'متصحح'], ['all', 'الكل']], hwFilter, (k) => { hwFilter = k; render(); }));
    loading();
    let q = sb.from('submissions').select('*').order('created_at', { ascending: false }).limit(300);
    if (hwFilter !== 'all') q = q.eq('status', hwFilter);
    const { data, error } = await q;
    if (error) { fail(error); return empty('تعذّر تحميل الواجبات. تأكد إنك شغّلت ملف 11_learning.sql.'); }
    if (!data.length) return empty('مفيش واجبات في القايمة دي.');
    const P = await profilesFor(data.map((x) => x.user_id));
    content.replaceChildren(h('div', { class: 'pf-grid' }, data.map((s) => {
      const p = P[s.user_id] || {}, l = lessons.find((x) => x.id === s.lesson_id) || {};
      return h('article', { class: 'pf-card glass-card pf-order' },
        h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (s.status === 'graded' ? 'approved' : 'pending') }, s.status === 'graded' ? `متصحح ${s.score}/100` : 'مستني تصحيح ⏳')),
        h('h3', { text: l.title || '(حصة محذوفة)' }), kv('الطالب', p.full_name || '—'), kv('الصف', p.grade || '—'), kv('التسليم', fmtDate(s.created_at)),
        s.note ? kv('ملاحظة الطالب', s.note) : null, s.feedback ? kv('ملاحظتك', s.feedback) : null,
        h('div', { class: 'pf-actions' },
          h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: async () => {
            const win = window.open('', '_blank');
            const r = await sb.storage.from('homework').createSignedUrl(s.file_path, 300);
            if (r.error || !r.data) { if (win) win.close(); return fail(r.error || 'تعذّر فتح الملف'); }
            if (win) { win.opener = null; win.location.href = r.data.signedUrl; } else location.href = r.data.signedUrl; } }, '📄 فتح الملف'),
          h('button', { class: 'pf-btn ok sm', type: 'button', onclick: () => gradeForm2(s, p) }, s.status === 'graded' ? 'تعديل الدرجة' : '✓ صحّح')));
    })));
  }
  function gradeForm2(s, p) {
    const score = h('input', { class: 'form-input', type: 'number', min: '0', max: '100', value: s.score != null ? s.score : '' });
    const fb = h('textarea', { class: 'form-input', maxlength: '1000' }, s.feedback || '');
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ وإبلاغ الطالب');
    const form = h('form', { novalidate: true }, field('الدرجة (من 100)', score), field('ملاحظة للطالب (اختياري)', fb), btn, msg);
    const m = openModal({ title: 'تصحيح واجب: ' + (p.full_name || ''), body: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const n = parseInt(score.value, 10); if (!(n >= 0 && n <= 100)) return (msg.textContent = 'الدرجة لازم من 0 لـ 100.');
      btn.disabled = true;
      const r = await sb.rpc('grade_homework', { p_id: s.id, p_score: n, p_feedback: fb.value.trim() });
      if (r.error) { btn.disabled = false; msg.textContent = friendlyError(r.error); return; }
      m.close(); toast('تم التصحيح ✅ ووصل للطالب إيميل'); render();
    });
  }

  /* =============== تقرير ولي الأمر (رسالة واتساب جاهزة) =============== */
  async function parentReport(p) {
    if (!p.parent_phone) return toast('مفيش رقم ولي أمر للطالب ده', 'err');
    const win = window.open('', '_blank');   // نفتحها فورًا عشان المتصفح ما يحظرهاش بعد الانتظار
    const { data: r, error } = await sb.rpc('student_report', { p_user: p.id });
    if (error) { if (win) win.close(); return fail(error); }
    const lines = [`السلام عليكم، ده تقرير متابعة ${r.name} من MH AI Academy:`, `📺 الحصص: شاف ${r.watched} من ${r.total} حصة`];
    if (r.quizzes.length) lines.push('📝 الاختبارات:', ...r.quizzes.map((q) => `• ${q.lesson}: ${q.score} من ${q.total}`));
    if (r.homework.length) lines.push('📥 الواجبات:', ...r.homework.map((x) => `• ${x.lesson}: ${x.status === 'graded' ? x.score + ' / 100' : 'اتسلّم ومستني التصحيح'}`));
    if (r.homework_missing) lines.push(`⚠️ في ${r.homework_missing} واجب لسه ما اتسلّمش`);
    const url = 'https://wa.me/2' + r.parent_phone + '?text=' + encodeURIComponent(lines.join('\n'));
    if (win) { win.opener = null; win.location.href = url; } else location.href = url;
  }

  /* =============== أكواد الخصم =============== */
  const TARGETS = [['all', 'كل حاجة'], ['lesson', 'الحصص'], ['pdf', 'الملفات'], ['bundle', 'الباقات'], ['subscription', 'الاشتراكات']];
  async function renderCoupons() {
    toolbar.replaceChildren(h('button', { class: 'pf-btn', type: 'button', onclick: () => couponForm() }, '＋ كود جديد'),
      h('span', { class: 'pf-sub', style: 'margin:0', text: 'السيرفر هو اللي بيحسب السعر بعد الخصم. الطلب المرفوض بيرجّع مرة الاستخدام.' }));
    loading();
    const [{ data, error }, st] = await Promise.all([sb.from('coupons').select('*').order('created_at', { ascending: false }), sb.rpc('admin_stats')]);
    if (error) { fail(error); return empty('تعذّر تحميل الأكواد. تأكد إنك شغّلت ملف 12_business.sql.'); }
    if (!data.length) return empty('مفيش أكواد خصم لسه.');
    const use = Object.fromEntries(((st.data && st.data.coupons) || []).map((c) => [c.code, c]));
    content.replaceChildren(h('div', { class: 'pf-grid' }, data.map((c) => {
      const expired = c.expires_at && new Date(c.expires_at) < new Date(), u = use[c.code] || { uses: 0, discount: 0 };
      return h('article', { class: 'pf-card glass-card' },
        h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (c.is_active && !expired ? 'ok' : 'off') }, !c.is_active ? 'موقوف' : expired ? 'منتهي' : 'شغال'),
          h('span', { class: 'pf-badge info' }, (TARGETS.find((t) => t[0] === c.applies_to) || [])[1])),
        h('h3', { dir: 'ltr', style: 'text-align:right', text: c.code }),
        kv('الخصم', c.kind === 'percent' ? `${c.value}%` : `${c.value} ج`), kv('الاستخدام', c.max_uses ? `${u.uses} من ${c.max_uses}` : `${u.uses} (مفتوح)`),
        kv('إجمالي الخصم المقبول', `${u.discount} ج`), kv('ينتهي', c.expires_at ? fmtDate(c.expires_at) : 'مفيش'), c.note ? kv('ملاحظة', c.note) : null,
        h('div', { class: 'pf-actions' },
          h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: async () => { const r = await sb.from('coupons').update({ is_active: !c.is_active }).eq('code', c.code); if (r.error) return fail(r.error); render(); } }, c.is_active ? 'إيقاف' : 'تشغيل'),
          h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => couponForm(c) }, 'تعديل'),
          h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm(`حذف الكود ${c.code}؟ الطلبات القديمة هتفضل زي ما هي.`)) return; const r = await sb.from('coupons').delete().eq('code', c.code); if (r.error) return fail(r.error); toast('تم الحذف'); render(); } }, 'حذف')));
    })));
  }
  function couponForm(it) {
    const code = h('input', { class: 'form-input', type: 'text', maxlength: '30', dir: 'ltr', placeholder: 'مثال: RAMADAN20', value: it ? it.code : '', disabled: !!it, style: 'text-transform:uppercase' });
    const kind = h('select', { class: 'form-input' }, h('option', { value: 'percent' }, 'نسبة %'), h('option', { value: 'amount' }, 'مبلغ ثابت (جنيه)'));
    const value = h('input', { class: 'form-input', type: 'number', min: '1', step: '1', value: it ? it.value : 10 });
    const target = h('select', { class: 'form-input' }, ...TARGETS.map(([v, l]) => h('option', { value: v }, l)));
    const max = h('input', { class: 'form-input', type: 'number', min: '1', step: '1', placeholder: 'فاضي = مفتوح', value: it && it.max_uses ? it.max_uses : '' });
    const exp = h('input', { class: 'form-input', type: 'date', value: it && it.expires_at ? it.expires_at.slice(0, 10) : '' });
    const note = h('input', { class: 'form-input', type: 'text', maxlength: '200', value: it ? it.note : '' });
    kind.value = it ? it.kind : 'percent'; target.value = it ? it.applies_to : 'all';
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
    const form = h('form', { novalidate: true }, field('الكود', code, 'حروف إنجليزي وأرقام و - أو _ (من 3 لـ 30).'), h('div', { class: 'pf-row' }, field('النوع', kind), field('القيمة', value)),
      h('div', { class: 'pf-row' }, field('على إيه', target), field('أقصى عدد استخدام', max)), h('div', { class: 'pf-row' }, field('آخر يوم (اختياري)', exp), field('ملاحظة لنفسك', note)), btn, msg);
    const m = openModal({ title: it ? 'تعديل كود' : 'كود خصم جديد', body: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const c = code.value.trim().toUpperCase(), v = parseInt(value.value, 10), mx = max.value ? parseInt(max.value, 10) : null;
      if (!it && !/^[A-Z0-9_-]{3,30}$/.test(c)) return (msg.textContent = 'الكود لازم حروف إنجليزي وأرقام (من 3 لـ 30) من غير مسافات.');
      if (!(v > 0) || (kind.value === 'percent' && v > 100)) return (msg.textContent = kind.value === 'percent' ? 'النسبة من 1 لـ 100.' : 'المبلغ لازم أكبر من صفر.');
      if (mx !== null && !(mx > 0)) return (msg.textContent = 'أقصى عدد استخدام لازم رقم أكبر من صفر.');
      const row = { kind: kind.value, value: v, applies_to: target.value, max_uses: mx, expires_at: exp.value ? new Date(exp.value + 'T23:59:59').toISOString() : null, note: note.value.trim() };
      btn.disabled = true;
      const r = it ? await sb.from('coupons').update(row).eq('code', it.code) : await sb.from('coupons').insert({ code: c, ...row });
      if (r.error) { btn.disabled = false; msg.textContent = /duplicate/i.test(r.error.message || '') ? 'الكود ده موجود قبل كده.' : friendlyError(r.error); return; }
      m.close(); toast('تم الحفظ ✅'); render();
    });
  }

  /* =============== أسئلة الشات بوت ماعرفش يجاوبها =============== */
  async function renderGaps() {
    toolbar.replaceChildren(h('span', { class: 'pf-sub', style: 'margin:0', text: 'أسئلة سألها الزوار والبوت قال إنه مش متأكد. ضيف الإجابة للأسئلة الشائعة والبوت هيعرفها خلال 10 دقايق. بتتمسح لوحدها بعد 30 يوم.' }));
    loading();
    const { data, error } = await sb.from('chat_gaps').select('*').order('n', { ascending: false }).order('last_at', { ascending: false }).limit(200);
    if (error) { fail(error); return empty('تعذّر تحميل الأسئلة. تأكد إنك شغّلت ملف 14_chat_gaps.sql.'); }
    if (!data.length) return empty('مفيش أسئلة البوت ماعرفش يجاوبها ✅');
    const drop = (g) => sb.from('chat_gaps').delete().eq('id', g.id);
    content.replaceChildren(h('div', { class: 'pf-grid' }, data.map((g) => h('article', { class: 'pf-card glass-card' },
      h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge info' }, g.n > 1 ? `اتسأل ${g.n} مرات` : 'مرة واحدة')),
      h('h3', { text: g.question }), kv('آخر مرة', fmtDate(g.last_at)),
      h('div', { class: 'pf-actions' },
        h('button', { class: 'pf-btn sm', type: 'button', onclick: () => gapAnswer(g, drop) }, '➕ أضف للأسئلة الشائعة'),
        h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { const r = await drop(g); if (r.error) return fail(r.error); toast('اتمسح'); render(); } }, 'تجاهل'))))));
  }
  function gapAnswer(g, drop) {
    const title = h('textarea', { class: 'form-input', maxlength: '300', style: 'min-height:70px' }, g.question.slice(0, 300));
    const body = h('textarea', { class: 'form-input', maxlength: '3000', style: 'min-height:120px', placeholder: 'اكتب الإجابة زي ما عاوز الطلاب يشوفوها' });
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ في الأسئلة الشائعة');
    const form = h('form', { novalidate: true }, field('السؤال (عدّله لو حابب)', title), field('الإجابة', body), btn, msg);
    const m = openModal({ title: 'إجابة سؤال للبوت', body: form, wide: true });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      if (!title.value.trim() || !body.value.trim()) return (msg.textContent = 'اكتب السؤال والإجابة.');
      btn.disabled = true;
      const r = await sb.from('site_items').insert({ collection: 'faq', title: title.value.trim(), body: body.value.trim(), sort_order: 1000, is_visible: true });
      if (r.error) { msg.textContent = friendlyError(r.error); btn.disabled = false; return; }
      await drop(g); m.close(); toast('اتضافت للأسئلة الشائعة ✅'); render();
    });
  }

  /* =============== الإحصائيات (رسومات بسيطة من غير مكتبات) =============== */
  const bars = (rows, label, parts) => {
    const max = Math.max(1, ...rows.map((r) => parts.reduce((s, [k]) => s + (r[k] || 0), 0)));
    return h('div', { class: 'pf-bars' }, rows.map((r) => h('div', { class: 'pf-bar-row' },
      h('span', { class: 'pf-bar-label', text: label(r) }),
      h('div', { class: 'pf-bar-track' }, parts.map(([k, color]) => h('div', { class: 'pf-bar', style: `width:${(100 * (r[k] || 0)) / max}%;background:${color}`, title: String(r[k] || 0) }))),
      h('span', { class: 'pf-bar-num', text: String(parts.reduce((s, [k]) => s + (r[k] || 0), 0)) }))));
  };
  const legend = (items) => h('p', { class: 'pf-sub', style: 'margin:.3rem 0 .8rem' }, items.map(([t, c]) => h('span', { style: 'margin-inline-end:1rem' }, h('span', { style: `display:inline-block;width:10px;height:10px;border-radius:2px;background:${c};margin-inline-end:.3rem` }), t)));
  async function renderStats() {
    toolbar.replaceChildren(); loading();
    const { data: s, error } = await sb.rpc('admin_stats');
    if (error) { fail(error); return empty('تعذّر تحميل الإحصائيات. تأكد إنك شغّلت ملف 12_business.sql.'); }
    const month = (m) => new Date(m.month + '-01').toLocaleDateString('ar-EG-u-nu-latn', { month: 'short', year: '2-digit' });
    const thisMonth = s.revenue_by_month[s.revenue_by_month.length - 1] || {};
    const tile = (t, v) => h('div', { class: 'glass-card pf-stat' }, h('small', { text: t }), h('strong', { text: String(v) }));
    const sec = (t, ...k) => h('section', { class: 'glass-card', style: 'padding:1.2rem;margin-top:1rem' }, h('h3', { style: 'font-weight:900;margin-bottom:.6rem', text: t }), ...k);
    content.replaceChildren(
      h('div', { class: 'pf-stats' }, tile('دخل الشهر ده', `${(thisMonth.orders || 0) + (thisMonth.subscriptions || 0)} ج`), tile('مشتركين ساريين', s.active_subscribers), tile('كل الطلاب', s.total_students), tile('طلبات مستنية', s.pending_orders)),
      sec('💰 الدخل آخر 6 شهور (المقبول بس)', legend([['حصص وملفات', '#60a5fa'], ['اشتراكات', '#facc15']]), bars(s.revenue_by_month, month, [['orders', '#60a5fa'], ['subscriptions', '#facc15']])),
      sec('📈 التسجيلات آخر 8 أسابيع', legend([['حسابات جديدة', '#4ade80'], ['تسجيل من الصفحة العامة', '#c084fc']]), bars(s.signups_by_week, (r) => r.week, [['accounts', '#4ade80'], ['registrations', '#c084fc']])),
      sec('🏆 أكتر الحصص مبيعًا', s.top_lessons.length ? bars(s.top_lessons, (r) => r.title, [['sales', '#60a5fa']]) : h('p', { class: 'pf-empty', text: 'مفيش مبيعات لسه.' })),
      sec('📱 حسابات اتفتحت من أكتر من جهازين (آخر 7 أيام)', h('p', { class: 'pf-sub', text: 'تنبيه بس، مفيش منع. ممكن يكون الطالب غيّر موبايله، أو الحساب متشارك.' }),
        s.multi_device.length ? h('ul', { style: 'margin:0 1.2rem' }, s.multi_device.map((x) => h('li', { text: `${x.name} (${x.phone}) — ${x.devices} أجهزة` }))) : h('p', { class: 'pf-empty', text: 'مفيش حاجة مريبة ✅' })));
  }

  /* =============== تقرير طالب: الحصص اللي اتفرج عليها + الامتحانات وغلطاته =============== */
  async function studentReport(p) {
    const body = h('div', {}, h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    openModal({ title: '📊 ' + (p.full_name || 'طالب'), body, wide: true });
    const [{ data: views }, { data: atts, error }] = await Promise.all([
      sb.from('lesson_views').select('lesson_id,views,last_viewed_at').eq('user_id', p.id),
      sb.from('quiz_attempts').select('lesson_id,score,total,answers,created_at').eq('user_id', p.id).order('created_at', { ascending: false })]);
    if (error) return body.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
    const mine = lessons.filter((l) => l.is_published && (l.grade === 'all' || l.grade === p.grade));
    const title = (id) => (lessons.find((l) => l.id === id) || {}).title || 'حصة محذوفة';
    const seen = new Set((views || []).map((v) => v.lesson_id));
    const latest = {}; (atts || []).forEach((a) => { if (!latest[a.lesson_id]) latest[a.lesson_id] = { ...a, tries: 0 }; latest[a.lesson_id].tries++; });
    const ids = Object.keys(latest);
    const { data: qs } = ids.length ? await sb.from('quiz_questions').select('id,lesson_id,question,kind,qtype,options,correct,answer_text,sort_order').in('lesson_id', ids) : { data: [] };
    const L = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
    const wrongOf = (a) => (qs || []).filter((q) => q.lesson_id === a.lesson_id).sort((x, y) => x.sort_order - y.sort_order).map((q) => {
      const g = a.answers ? a.answers[q.id] : undefined;
      if (q.kind === 'mcq') return Number(g) === q.correct ? null : { q: q.question, got: g == null ? 'ما جاوبش' : `${L[g] || '?'}) ${(q.options || [])[g] || ''}`, right: `${L[q.correct]}) ${q.options[q.correct]}` };
      if (q.qtype !== 'code_output_written') return null;   // المقالي مش بيتصحح
      const norm = (t) => String(t || '').replace(/\s+/g, '').replace(/"/g, "'").toLowerCase();
      return norm(g) === norm(q.answer_text) ? null : { q: q.question, got: g == null ? 'ما جاوبش' : String(g), right: q.answer_text };
    }).filter(Boolean);
    const sec = (t, ...k) => h('section', { class: 'glass-card', style: 'padding:1rem;margin-bottom:.8rem' }, h('h3', { style: 'font-weight:900;margin-bottom:.5rem', text: t }), ...k);
    body.replaceChildren(
      h('div', { class: 'pf-stats' },
        h('div', { class: 'glass-card pf-stat' }, h('small', { text: 'الحصص اللي اتفرج عليها' }), h('strong', { text: `${mine.filter((l) => seen.has(l.id)).length} من ${mine.length}` })),
        h('div', { class: 'glass-card pf-stat' }, h('small', { text: 'امتحانات حلها' }), h('strong', { text: String(ids.length) })),
        h('div', { class: 'glass-card pf-stat' }, h('small', { text: 'متوسط الدرجات' }), h('strong', { text: ids.length ? Math.round(100 * ids.reduce((s, k) => s + (latest[k].total ? latest[k].score / latest[k].total : 0), 0) / ids.length) + '%' : '—' }))),
      sec('📝 الامتحانات (آخر محاولة)', ids.length ? h('div', {}, ids.map((k) => { const a = latest[k], w = wrongOf(a);
        return h('details', { style: 'margin-bottom:.6rem' }, h('summary', { style: 'cursor:pointer;font-weight:800', text: `${title(k)} — ${a.score} من ${a.total} (${a.tries} محاولة، ${fmtDate(a.created_at)})` }),
          w.length ? h('ul', { style: 'margin:.4rem 1.2rem' }, w.map((x) => h('li', { style: 'margin-bottom:.4rem' }, h('div', { text: x.q }), h('small', { style: 'color:#f87171', text: 'جاوب: ' + x.got }), h('br'), h('small', { style: 'color:#4ade80', text: 'الصح: ' + x.right }))))
            : h('p', { class: 'pf-sub', text: 'مفيش غلطات في الأسئلة اللي بتتصحح 👏' })); })) : h('p', { class: 'pf-empty', text: 'لسه ما حلش أي امتحان.' })),
      sec('🎬 الحصص', h('ul', { style: 'margin:0 1.2rem' }, mine.map((l) => h('li', { style: seen.has(l.id) ? '' : 'opacity:.6', text: (seen.has(l.id) ? '✅ ' : '⬜ ') + l.title })))));
  }

  /* =============== الطلاب =============== */
  async function renderStudents() {
    toolbar.replaceChildren(); loading();
    const [pr, prog] = await Promise.all([sb.from('profiles').select('*').eq('role', 'student').order('created_at', { ascending: false }).limit(2000), sb.rpc('student_progress')]);
    const { data, error } = pr;
    if (error) { fail(error); return empty('تعذّر تحميل الطلاب.'); }
    const progress = {}; ((prog && prog.data) || []).forEach((r) => { progress[r.user_id] = r; });
    const search = h('input', { class: 'form-input', type: 'search', placeholder: 'بحث بالاسم أو الرقم…', 'aria-label': 'بحث' });
    toolbar.replaceChildren(search, h('span', { class: 'pf-badge info', text: `${data.length} طالب` }));
    const tbody = h('tbody');
    const subRpc = async (fn, args, ok) => { const r = await sb.rpc(fn, args); if (r.error) return fail(r.error); toast(ok); render(); };
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      tbody.replaceChildren(...data.filter((p) => !q || (p.full_name || '').toLowerCase().includes(q) || (p.phone || '').includes(q) || (p.parent_phone || '').includes(q)).map((p) => {
        const active = p.subscribed_until && new Date(p.subscribed_until) > new Date();
        return h('tr', {}, h('td', { text: p.full_name || '—' }), h('td', {}, waLink(p.phone)), h('td', {}, waLink(p.parent_phone)), h('td', { text: p.grade || '—' }),
          h('td', {}, active ? h('span', { class: 'pf-badge ok', text: 'حتى ' + new Date(p.subscribed_until).toLocaleDateString('ar-EG-u-nu-latn') }) : h('span', { class: 'pf-badge off', text: 'غير مشترك' })),
          h('td', {}, progress[p.id] ? h('span', { class: 'pf-badge info', text: `شاهد ${progress[p.id].watched} من ${progress[p.id].total} حصة` }) : h('span', { class: 'pf-badge off', text: '—' })),
          h('td', {}, h('div', { class: 'pf-actions', style: 'padding:0;margin:0' },
            h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => studentReport(p) }, '📊 التقرير'),
            p.parent_phone ? h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => parentReport(p) }, '📲 تقرير ولي الأمر') : null,
            h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => { const m = parseInt(prompt('عدد شهور الاشتراك اللي هتضيفها:', '1'), 10); if (!Number.isFinite(m)) return; if (m < 1 || m > 12) return toast('عدد الشهور بين 1 و 12', 'err'); subRpc('grant_subscription', { p_user: p.id, p_months: m }, 'تم تمديد الاشتراك ✅'); } }, '＋ اشتراك'),
            active ? h('button', { class: 'pf-btn danger sm', type: 'button', onclick: () => { const why = prompt(`سبب إلغاء اشتراك "${p.full_name}" (هيوصله على الإيميل):`, ''); if (why === null) return; subRpc('revoke_subscription', { p_user: p.id, p_reason: why.trim() }, 'تم إلغاء الاشتراك وإبلاغ الطالب'); } }, 'إلغاء') : null,
            h('button', { class: 'pf-btn danger sm', type: 'button', onclick: () => { if (prompt(`حذف حساب "${p.full_name}" نهائيًا؟ كل بياناته (اشتراكاته، امتحاناته، مشاهداته) هتتمسح ومش هترجع، ويقدر يعمل حساب جديد.\nاكتب "حذف" للتأكيد:`, '') !== 'حذف') return; subRpc('admin_delete_student', { p_user: p.id }, 'تم حذف الحساب نهائيًا'); } }, '🗑 حذف الحساب'))));
      }));
    };
    search.addEventListener('input', draw); draw();
    content.replaceChildren(data.length ? h('div', { class: 'pf-table-wrap' }, h('table', { class: 'pf-table', style: 'min-width:860px' }, h('thead', {}, h('tr', {}, ...['الاسم', 'الموبايل', 'ولي الأمر', 'الصف', 'الاشتراك', 'الحصص المشاهَدة', 'إجراءات'].map((t) => h('th', { text: t })))), tbody)) : h('p', { class: 'pf-empty', text: 'لا يوجد طلاب بحسابات بعد (التسجيل العام في تبويب "التسجيلات").' }));
  }

  /* =============== الإعدادات (وفيها التحكم في حالة التسجيل) =============== */
  const MODES = [
    ['registration', '📝 تسجيل عادي', 'نموذج بسيط (الاسم، رقم الطالب، رقم ولي الأمر، الصف) وبعده يظهر جروب الواتساب. مناسب لأول السنة.'],
    ['subscription', '⭐ اشتراك', 'التسجيل العادي يتقفل، وتظهر صفحة اشتراك مدفوعة (إنستا باي / WE Pay) للطلاب بحسابات. مناسب لباقي السنة.'],
    ['closed', '⛔ مقفول', 'لا تسجيل ولا اشتراك. بتظهر رسالة القفل اللي تكتبها تحت.']];
  function renderSettings() {
    toolbar.replaceChildren();
    let mode = settings.registration_mode || 'registration';
    const modeBox = h('div', { class: 'pf-pay' }, MODES.map(([k, t, d]) => h('label', { style: 'align-items:flex-start' },
      h('input', { type: 'radio', name: 'mode', value: k, checked: k === mode, onchange: () => { mode = k; } }), h('span', {}, h('strong', { text: t }), h('br'), h('small', { style: 'color:var(--text-secondary);font-weight:600', text: d })))));
    const inp = (k, type = 'text', extra = {}) => h('input', { class: 'form-input', type, dir: type === 'text' && extra.ltr ? 'ltr' : null, value: settings[k] || '', ...extra });
    const closedMsg = h('textarea', { class: 'form-input', maxlength: '300' }, settings.registration_closed_message || '');
    const wa = h('input', { class: 'form-input', type: 'tel', dir: 'ltr', maxlength: '12', value: settings.contact_whatsapp ? String(settings.contact_whatsapp).replace(/^20/, '0') : '' });
    const ph = inp('contact_phone', 'tel', { maxlength: '11', dir: 'ltr' });
    const g1 = inp('group_link_g1', 'text', { ltr: true, placeholder: 'https://chat.whatsapp.com/…' }), g2 = inp('group_link_g2', 'text', { ltr: true, placeholder: 'https://chat.whatsapp.com/…' });
    const insta = inp('instapay_number', 'tel', { maxlength: '11', dir: 'ltr' }), we = inp('wepay_number', 'tel', { maxlength: '11', dir: 'ltr' }), dprice = inp('default_lesson_price', 'number', { min: '0' });
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit' }, 'حفظ الإعدادات');
    const WA_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+(\?[^\s]*)?$/;
    const sec = (title, ...kids) => h('div', { class: 'glass-card', style: 'padding:1.4rem;margin-bottom:1.1rem' }, h('h3', { style: 'margin-bottom:1rem;font-weight:900', text: title }), ...kids);
    const form = h('form', { style: 'max-width:640px', novalidate: true },
      sec('حالة صفحة التسجيل', h('p', { class: 'pf-sub', style: 'margin-bottom:1rem' }, 'الحالة الحالية: ', h('strong', { text: (MODES.find((m) => m[0] === (settings.registration_mode || 'registration')) || MODES[0])[1] })), modeBox, field('رسالة القفل (تظهر لما التسجيل يكون مقفول)', closedMsg)),
      sec('أرقام التواصل (تتطبق على كل لينكات الواتساب والاتصال في الموقع)', h('div', { class: 'pf-row' }, field('رقم الواتساب', wa), field('رقم الاتصال', ph)), h('p', { class: 'pf-sub', style: 'margin:0', text: 'أسعار الاشتراك والخطط بتتعدل من تبويب «الخطط».' })),
      sec('جروبات الواتساب (تظهر بعد التسجيل)', h('p', { class: 'pf-sub', style: 'margin:0', text: 'لينك جروب كل صف بقى بيتحدد من تبويب «🎓 الصفوف» (وتقدر تضيف أي صف جديد هناك).' })),
      sec('الدفع والأسعار', h('div', { class: 'pf-row' }, field('رقم إنستا باي', insta), field('رقم WE Pay', we)), field('السعر الافتراضي للحصة الجديدة (جنيه)', dprice)),
      btn, msg);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      if (!PHONE_RE.test(insta.value.trim()) || !PHONE_RE.test(we.value.trim())) return (msg.textContent = 'أرقام الدفع لازم تكون 11 رقم صحيح.');
      const waNum = (wa.value || '').replace(/\D/g, '').replace(/^0/, '20'); // 01xxxxxxxxx → 201xxxxxxxxx
      if (!/^201[0125]\d{8}$/.test(waNum)) return (msg.textContent = 'رقم الواتساب لازم يكون رقم موبايل مصري صحيح (11 رقم).');
      if (!PHONE_RE.test(ph.value.trim())) return (msg.textContent = 'رقم الاتصال لازم يكون 11 رقم صحيح.');
      for (const g of [g1, g2]) if (g.value.trim() && !WA_RE.test(g.value.trim())) return (msg.textContent = 'رابط جروب الواتساب غير صحيح (لازم يبدأ بـ https://chat.whatsapp.com/).');
      if (mode === 'closed' && !closedMsg.value.trim()) return (msg.textContent = 'اكتب رسالة القفل.');
      btn.disabled = true;
      const rows = [['registration_mode', mode], ['registration_closed_message', closedMsg.value.trim()], ['contact_whatsapp', waNum], ['contact_phone', ph.value.trim()],
        ['group_link_g1', g1.value.trim()], ['group_link_g2', g2.value.trim()], ['instapay_number', insta.value.trim()], ['wepay_number', we.value.trim()], ['default_lesson_price', String(numberOr(dprice.value, 85))]].map(([key, value]) => ({ key, value }));
      const { error } = await sb.from('settings').upsert(rows, { onConflict: 'key' });
      btn.disabled = false;
      if (error) { msg.textContent = friendlyError(error); return; }
      msg.className = 'pf-msg ok'; msg.textContent = 'تم الحفظ ✅ — التغيير ظاهر للطلاب فورًا.'; await loadCatalog(); renderSettings();
      const m2 = $('.pf-msg', content); if (m2) { m2.className = 'pf-msg ok'; m2.textContent = 'تم الحفظ ✅ — التغيير ظاهر للطلاب فورًا.'; }
    });
    content.replaceChildren(form);
  }

  /* =============== الصفوف (أي صف في أي مرحلة) =============== */
  const WA_GROUP_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+(\?[^\s]*)?$/;
  function gradeForm(it) {
    const name = h('input', { class: 'form-input', type: 'text', maxlength: '60', placeholder: 'مثال: الصف الثالث الإعدادي', value: it ? it.name : '', disabled: !!it });
    const link = h('input', { class: 'form-input', type: 'text', dir: 'ltr', placeholder: 'https://chat.whatsapp.com/…', value: it ? it.whatsapp_group : '' });
    const sort = h('input', { class: 'form-input', type: 'number', min: '0', step: '1', value: it ? it.sort_order : (allGrades.length + 1) * 10 });
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit' }, it ? 'حفظ' : 'إضافة');
    const form = h('form', { novalidate: true },
      field('اسم الصف', name, it ? 'الاسم مش بيتغيّر بعد الإضافة (اخفِ الصف وأضف صف جديد لو عايز اسم تاني).' : 'اكتب اسم الصف كامل في أي مرحلة (ابتدائي / إعدادي / ثانوي / غيره).'),
      field('لينك جروب الواتساب (اختياري)', link, 'بيظهر للطالب بعد التسجيل.'), field('الترتيب', sort, 'الأصغر يظهر أولًا.'), btn, msg);
    const m = openModal({ title: it ? 'تعديل الصف' : 'صف جديد', body: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const n = name.value.trim().replace(/\s+/g, ' ');
      if (!it && (n.length < 2 || n.length > 60)) return (msg.textContent = 'اسم الصف لازم يكون من 2 لـ 60 حرف.');
      if (!it && allGrades.some((g) => g.name === n)) return (msg.textContent = 'الصف ده موجود بالفعل.');
      const l = link.value.trim(); if (l && !WA_GROUP_RE.test(l)) return (msg.textContent = 'رابط جروب الواتساب غير صحيح (لازم يبدأ بـ https://chat.whatsapp.com/).');
      btn.disabled = true;
      const row = { whatsapp_group: l, sort_order: numberOr(sort.value, 100) };
      const r = it ? await sb.from('grades').update(row).eq('id', it.id) : await sb.from('grades').insert({ name: n, ...row });
      if (r.error) { btn.disabled = false; msg.textContent = friendlyError(r.error); return; }
      m.close(); toast('تم الحفظ ✅'); await loadCatalog(); render();
    });
  }
  function renderGrades() {
    toolbar.replaceChildren(h('button', { class: 'pf-btn', type: 'button', onclick: () => gradeForm() }, '＋ صف جديد'));
    if (!allGrades.length) return empty('قايمة الصفوف لسه ما اتفعّلتش. شغّل ملف 08_grades_and_admin_speed.sql في Supabase.');
    content.replaceChildren(h('div', { class: 'pf-grid' }, allGrades.map((g) => h('article', { class: 'pf-card glass-card' },
      h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (g.is_active ? 'ok' : 'off') }, g.is_active ? 'ظاهر للطلاب' : 'مخفي'), h('span', { class: 'pf-badge info' }, g.whatsapp_group ? 'جروب واتساب ✓' : 'بدون جروب')),
      h('h3', { text: g.name }),
      h('div', { class: 'pf-actions' },
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => gradeForm(g) }, 'تعديل'),
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: async () => { const r = await sb.from('grades').update({ is_active: !g.is_active }).eq('id', g.id); if (r.error) return fail(r.error); await loadCatalog(); render(); } }, g.is_active ? 'إخفاء' : 'إظهار'),
        h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm(`حذف الصف "${g.name}"؟`)) return; const r = await sb.rpc('delete_grade', { p_name: g.name }); if (r.error) return toast(r.error.message || friendlyError(r.error), 'err'); toast('تم الحذف'); await loadCatalog(); render(); } }, 'حذف'))))));
  }

  /* =============== الخطط =============== */
  const planTxt = (p) => (p.price_egp === 0 ? 'مجانًا' : `${p.price_egp} جنيه` + (p.months === 1 ? ' / شهر' : ` / ${p.months} شهور`));
  function renderPlans() {
    toolbar.replaceChildren(h('button', { class: 'pf-btn', type: 'button', onclick: () => planForm() }, '＋ خطة جديدة'),
      h('span', { class: 'pf-sub', style: 'margin:0', text: 'خطط «اشتراك» الطالب بيشتريها من صفحة الاشتراك. خطط «عرض فقط» بتظهر في صفحة الأسعار بزر تواصل.' }));
    if (!plans.length) return empty('لا توجد خطط. اضغط «خطة جديدة».');
    content.replaceChildren(h('div', { class: 'pf-grid' }, plans.map((p) => h('article', { class: 'pf-card glass-card' },
      h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (p.is_active ? 'ok' : 'off') }, p.is_active ? 'ظاهرة' : 'مخفية'),
        h('span', { class: 'pf-badge ' + (p.kind === 'subscription' ? 'lock' : 'info') }, p.kind === 'subscription' ? '⭐ اشتراك' : 'عرض فقط'), h('span', { class: 'pf-badge info' }, gradeLabel(p.grade))),
      h('h3', { text: p.name }), h('p', { style: 'font-weight:900;color:var(--color-accent);font-size:1.15rem', text: planTxt(p) }),
      p.details ? h('p', { style: 'white-space:pre-line', text: p.details }) : null,
      h('div', { class: 'pf-actions' },
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: async () => { const r = await sb.from('plans').update({ is_active: !p.is_active }).eq('id', p.id); if (r.error) return fail(r.error); await loadCatalog(); render(); } }, p.is_active ? 'إخفاء' : 'إظهار'),
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => planForm(p) }, 'تعديل'),
        h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm(`حذف خطة "${p.name}"؟ طلبات الاشتراك القديمة هتفضل محفوظة.`)) return; const r = await sb.from('plans').delete().eq('id', p.id); if (r.error) return fail(r.error); toast('تم الحذف'); await loadCatalog(); render(); } }, 'حذف'))))));
  }
  function planForm(it) {
    const f = {
      name: h('input', { class: 'form-input', type: 'text', maxlength: '80', value: it ? it.name : '' }),
      grade: h('select', { class: 'form-input' }, h('option', { value: 'all' }, 'كل الصفوف'), ...gradeNames().map((g) => h('option', { value: g }, g))),
      kind: h('select', { class: 'form-input' }, h('option', { value: 'subscription' }, '⭐ اشتراك (الطالب بيشتريه من صفحة الاشتراك)'), h('option', { value: 'info' }, 'عرض فقط (زر تواصل)')),
      price: h('input', { class: 'form-input', type: 'number', min: '0', step: '1', value: it ? it.price_egp : 150 }),
      months: h('input', { class: 'form-input', type: 'number', min: '1', max: '12', step: '1', value: it ? it.months : 1 }),
      details: h('textarea', { class: 'form-input', maxlength: '1500', style: 'min-height:120px' }, it ? it.details : ''),
      cta: h('input', { class: 'form-input', type: 'text', maxlength: '60', value: it ? it.cta_label : '' }),
      sort: h('input', { class: 'form-input', type: 'number', step: '1', value: it ? it.sort_order : plans.length + 1 }),
      active: h('input', { type: 'checkbox' })
    };
    f.grade.value = it ? it.grade : 'all'; f.kind.value = it ? it.kind : 'subscription'; f.active.checked = it ? it.is_active : true;
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
    const form = h('form', { novalidate: true }, field('اسم الخطة', f.name), h('div', { class: 'pf-row' }, field('الصف', f.grade), field('النوع', f.kind)),
      h('div', { class: 'pf-row' }, field('السعر (جنيه)', f.price), field('المدة بالشهور', f.months)),
      field('التفاصيل (سطر لكل نقطة)', f.details, 'اكتب «العنوان: القيمة» وهتظهر كصف في الكارت، مثال: طريقة الحصص: أونلاين. أي سطر من غير «:» بيظهر كنقطة.'),
      h('div', { class: 'pf-row' }, field('نص الزر (اختياري)', f.cta), field('الترتيب', f.sort)), h('label', { class: 'pf-check' }, f.active, 'ظاهرة للطلاب'), h('br'), btn, msg);
    const m = openModal({ title: it ? 'تعديل خطة' : 'خطة جديدة', body: form, wide: true });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      const name = f.name.value.trim(); if (name.length < 2) return (msg.textContent = 'اكتب اسم الخطة.');
      const price = parseInt(f.price.value, 10), months = parseInt(f.months.value, 10);
      if (!(price >= 0)) return (msg.textContent = 'اكتب سعرًا صحيحًا.'); if (!(months >= 1 && months <= 12)) return (msg.textContent = 'المدة من 1 إلى 12 شهر.');
      const row = { name, grade: f.grade.value, kind: f.kind.value, price_egp: price, months, details: f.details.value.trim(), cta_label: f.cta.value.trim(), sort_order: numberOr(f.sort.value, 0) || 0, is_active: f.active.checked };
      btn.disabled = true;
      const r = it ? await sb.from('plans').update(row).eq('id', it.id) : await sb.from('plans').insert(row);
      if (r.error) { msg.textContent = friendlyError(r.error); btn.disabled = false; return; }
      m.close(); toast('تم الحفظ ✅'); await loadCatalog(); render();
    });
  }

  /* =============== المحتوى (نصوص + قوائم) =============== */
  const PAGES = [['site', 'الهيدر والفوتر (كل الصفحات)', 'index.html'], ['index', 'الرئيسية', 'index.html'], ['features', 'المميزات', 'features.html'], ['curriculum', 'المنهج', 'curriculum.html'],
    ['notebooks', 'المذكرات', 'notebooks.html'], ['pricing', 'الأسعار', 'pricing.html'], ['faq', 'الأسئلة الشائعة', 'faq.html'], ['register', 'التسجيل', 'register.html']];
  let contentView = 'texts', contentPage = 'index';
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  async function fetchPage(file) { const r = await fetch(file + '?_=' + Date.now()); if (!r.ok) throw new Error('page'); return new DOMParser().parseFromString(await r.text(), 'text/html'); }

  function renderContent() {
    const views = [['texts', '✏️ نصوص الصفحات'], ['faq', '❓ الأسئلة الشائعة'], ['curriculum_g1', '🧭 منهج الصف الأول'], ['curriculum_g2', '🧭 منهج الصف الثاني']];
    const bar = chips(views, contentView, (k) => { contentView = k; render(); });
    if (contentView === 'texts') return renderTexts(bar);
    return renderItems(contentView, bar);
  }
  async function renderTexts(bar) {
    toolbar.replaceChildren(...bar); loading();
    const pageSel = h('select', { class: 'form-input', 'aria-label': 'الصفحة' }, PAGES.map(([k, l]) => h('option', { value: k }, l))); pageSel.value = contentPage;
    pageSel.addEventListener('change', () => { contentPage = pageSel.value; render(); });
    let doc, ov;
    try { [doc, ov] = await Promise.all([fetchPage(PAGES.find((p) => p[0] === contentPage)[2]), sb.from('site_content').select('key,value')]); } catch (e) { return empty('تعذّر تحميل الصفحة.'); }
    if (ov.error) { fail(ov.error); return empty('تعذّر تحميل التعديلات. تأكد إنك شغّلت ملف 04_cms_plans_drive.sql.'); }
    const OV = Object.fromEntries((ov.data || []).map((r) => [r.key, r.value]));
    const root = contentPage === 'site' ? Array.from(doc.querySelectorAll('header [data-k], footer [data-k]')) : Array.from(doc.querySelectorAll('main [data-k]'));
    const seen = new Set(), rows = [];
    root.forEach((el) => {
      const key = el.getAttribute('data-k'); if (seen.has(key)) return; seen.add(key);
      const sec = el.closest('section'); const secTitle = sec ? norm((sec.querySelector('h1,h2') || {}).textContent) : (el.closest('footer') ? 'الفوتر' : el.closest('header') ? 'الهيدر' : 'عام');
      rows.push({ key, def: norm(el.textContent), group: secTitle || 'عام', inline: el.tagName === 'SPAN' && el.parentElement && el.parentElement.tagName !== 'BODY', block: el.tagName === 'SPAN' ? el.parentElement : el });
    });
    const search = h('input', { class: 'form-input', type: 'search', placeholder: 'بحث في النصوص…', 'aria-label': 'بحث' });
    const saveBtn = h('button', { class: 'pf-btn', type: 'button' }, '💾 حفظ التعديلات');
    toolbar.replaceChildren(...bar, h('span', { class: 'pf-spacer', style: 'flex-basis:100%;height:0' }), pageSel, search, h('span', { class: 'pf-spacer' }), saveBtn);
    const inputs = [];
    let lastGroup = null, groupBlock = null, groupBox = null; const nodes = [];
    const rowsMeta = rows;
    rows.forEach((r) => {
      if (r.group !== lastGroup) { nodes.push(h('h3', { style: 'margin:1.4rem 0 .6rem;color:var(--color-accent);font-weight:900', text: r.group })); lastGroup = r.group; groupBlock = null; groupBox = null; }
      const long = r.def.length > 70;
      const input = h(long ? 'textarea' : 'input', long ? { class: 'form-input', rows: '3' } : { class: 'form-input', type: 'text' }, long ? (OV[r.key] != null ? OV[r.key] : r.def) : null);
      if (!long) input.value = OV[r.key] != null ? OV[r.key] : r.def;
      const reset = h('button', { class: 'pf-btn ghost sm', type: 'button', title: 'رجّع النص الأصلي', onclick: () => { input.value = r.def; } }, '↩ الأصلي');
      const wrap = h('div', { class: 'pf-field', 'data-search': (r.def + ' ' + (OV[r.key] || '')).toLowerCase() }, input,
        h('div', { class: 'pf-hint-row' }, h('small', {}, 'الأصلي: ' + (r.def.length > 70 ? r.def.slice(0, 70) + '…' : r.def)), reset));
      inputs.push({ r, input, wrap });
      if (r.inline) {   // أجزاء من نفس العنوان/الجملة: نجمعها في مربع واحد
        if (groupBox && r.block === groupBlock) groupBox.append(wrap);
        else { groupBlock = r.block; groupBox = h('div', { class: 'pf-fieldgroup' }, h('span', { class: 'pf-hint', text: 'أجزاء من نفس العنوان/الجملة — عدّل كل جزء لوحده:' }), wrap); nodes.push(groupBox); }
      } else { groupBlock = null; groupBox = null; nodes.push(wrap); }
    });
    search.addEventListener('input', () => { const q = search.value.trim().toLowerCase(); inputs.forEach(({ wrap }) => { wrap.style.display = !q || wrap.getAttribute('data-search').includes(q) ? '' : 'none'; }); });
    saveBtn.addEventListener('click', async () => {
      const up = [], del = [];
      inputs.forEach(({ r, input }) => { const v = input.value.trim(); if (!v || norm(v) === r.def) { if (r.key in OV) del.push(r.key); } else if (OV[r.key] !== v) up.push({ key: r.key, value: v, updated_at: new Date().toISOString() }); });
      if (!up.length && !del.length) return toast('مفيش تغييرات للحفظ');
      saveBtn.disabled = true;
      if (up.length) { const r = await sb.from('site_content').upsert(up, { onConflict: 'key' }); if (r.error) { saveBtn.disabled = false; return fail(r.error); } }
      for (const k of del) { const r = await sb.from('site_content').delete().eq('key', k); if (r.error) { saveBtn.disabled = false; return fail(r.error); } }
      saveBtn.disabled = false; toast(`تم الحفظ ✅ (${up.length} تعديل، ${del.length} رجوع للأصلي) — ظاهر في الموقع فورًا`); render();
    });
    content.replaceChildren(h('div', { class: 'pf-note' }, 'عدّل أي نص وبعدين «حفظ التعديلات». النص بيتطبق على الموقع فورًا لكل الزوار. (نص عادي بدون HTML)'), ...nodes);
  }
  async function renderItems(coll, bar) {
    toolbar.replaceChildren(...bar); loading();
    const { data, error } = await sb.from('site_items').select('*').eq('collection', coll).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (error) { fail(error); return empty('تعذّر تحميل القائمة. تأكد إنك شغّلت ملف 04_cms_plans_drive.sql.'); }
    const isFaq = coll === 'faq';
    toolbar.replaceChildren(...bar, h('span', { class: 'pf-spacer' }), h('button', { class: 'pf-btn', type: 'button', onclick: () => itemForm(coll, null, data.length) }, '＋ إضافة'));
    if (!data.length) return content.replaceChildren(h('div', { class: 'pf-empty' }, h('p', { text: 'القائمة فاضية، والموقع بيعرض المحتوى الافتراضي. تقدر تستورده هنا وتعدّل عليه وتضيف وتحذف.' }), h('br'), h('button', { class: 'pf-btn', type: 'button', onclick: () => importDefaults(coll) }, '⬇ استيراد المحتوى الحالي')));
    content.replaceChildren(h('div', { class: 'pf-grid' }, data.map((it) => h('article', { class: 'pf-card glass-card' },
      h('div', { class: 'pf-meta' }, h('span', { class: 'pf-badge ' + (it.is_visible ? 'ok' : 'off') }, it.is_visible ? 'ظاهر' : 'مخفي'), h('span', { class: 'pf-badge info' }, 'ترتيب ' + it.sort_order)),
      h('h3', { text: it.title }), isFaq && it.body ? h('p', { text: it.body }) : null,
      h('div', { class: 'pf-actions' },
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: async () => { const r = await sb.from('site_items').update({ is_visible: !it.is_visible }).eq('id', it.id); if (r.error) return fail(r.error); render(); } }, it.is_visible ? 'إخفاء' : 'إظهار'),
        h('button', { class: 'pf-btn ghost sm', type: 'button', onclick: () => itemForm(coll, it, data.length) }, 'تعديل'),
        h('button', { class: 'pf-btn danger sm', type: 'button', onclick: async () => { if (!confirm('حذف العنصر؟')) return; const r = await sb.from('site_items').delete().eq('id', it.id); if (r.error) return fail(r.error); toast('تم الحذف'); render(); } }, 'حذف'))))));
  }
  function itemForm(coll, it, count) {
    const isFaq = coll === 'faq';
    const title = h('textarea', { class: 'form-input', maxlength: '300', style: 'min-height:70px' }, it ? it.title : '');
    const body = h('textarea', { class: 'form-input', maxlength: '3000', style: 'min-height:120px' }, it ? it.body : '');
    const sort = h('input', { class: 'form-input', type: 'number', step: '1', value: it ? it.sort_order : (count + 1) * 10 });
    const vis = h('input', { type: 'checkbox' }); vis.checked = it ? it.is_visible : true;
    const msg = h('p', { class: 'pf-msg', role: 'alert' }), btn = h('button', { class: 'pf-btn', type: 'submit', style: 'width:100%' }, 'حفظ');
    const form = h('form', { novalidate: true }, field(isFaq ? 'السؤال' : 'النص', title), isFaq ? field('الإجابة', body) : null, field('الترتيب', sort, 'الأصغر يظهر أولًا'), h('label', { class: 'pf-check' }, vis, 'ظاهر في الموقع'), h('br'), btn, msg);
    const m = openModal({ title: it ? 'تعديل' : 'إضافة', body: form, wide: true });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.className = 'pf-msg err';
      if (!title.value.trim()) return (msg.textContent = 'اكتب النص.'); if (isFaq && !body.value.trim()) return (msg.textContent = 'اكتب الإجابة.');
      const row = { collection: coll, title: title.value.trim(), body: isFaq ? body.value.trim() : '', sort_order: parseInt(sort.value, 10) || 0, is_visible: vis.checked };
      btn.disabled = true;
      const r = it ? await sb.from('site_items').update(row).eq('id', it.id) : await sb.from('site_items').insert(row);
      if (r.error) { msg.textContent = friendlyError(r.error); btn.disabled = false; return; }
      m.close(); toast('تم الحفظ ✅'); render();
    });
  }
  async function importDefaults(coll) {
    try {
      let items = [];
      if (coll === 'faq') { const d = await fetchPage('faq.html'); items = Array.from(d.querySelectorAll('.faq-item')).map((x) => ({ title: norm((x.querySelector('summary') || {}).textContent), body: norm((x.querySelector('p') || {}).textContent) })); }
      else { const d = await fetchPage('curriculum.html'); items = Array.from(d.querySelectorAll(`[data-cms-list="${coll}"] li`)).map((x) => ({ title: norm(x.textContent), body: '' })); }
      items = items.filter((x) => x.title);
      if (!items.length) return toast('ما لقيتش محتوى افتراضي للاستيراد', 'err');
      const r = await sb.from('site_items').insert(items.map((x, i) => ({ collection: coll, title: x.title, body: x.body, sort_order: (i + 1) * 10, is_visible: true })));
      if (r.error) return fail(r.error);
      toast(`تم استيراد ${items.length} عنصر ✅`); render();
    } catch (e) { fail(e); }
  }

  /* =============== التنقل =============== */
  function render() {
    $$('#tabs .pf-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    ({ orders: renderOrders, subs: renderSubs, registrations: renderRegistrations, lessons: renderLessons, pdfs: renderPdfs, plans: renderPlans, grades: renderGrades, content: renderContent, students: renderStudents, homework: renderHomework, coupons: renderCoupons, gaps: renderGaps, stats: renderStats, settings: renderSettings })[tab]();
  }
  $$('#tabs .pf-tab').forEach((t) => t.addEventListener('click', () => { tab = t.dataset.tab; render(); }));
  const catP = loadCatalog();                                                     // بالتوازي مع تحميل البروفايل
  pre.orders = sb.rpc('admin_orders', { p_status: 'pending', p_limit: 300 });     // أول قايمة طلبات جاهزة قبل ما نفتح التبويب
  const ctx = await ctxP; if (!ctx) return;
  renderHeader({ active: 'admin', profile: ctx.profile });
  await catP; refreshCounts(); render();
})();
