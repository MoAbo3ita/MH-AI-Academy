/* لوحة التحكم — الأساس: البيانات المشتركة وأدوات بناء الكروت والنماذج. كل تبويب في ملف admin-*.js وبيسجّل نفسه في A.tabs */
(function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { sb, h, $, $$, toast, openModal, friendlyError, field } = M;

  const A = window.MH_ADMIN = { settings: {}, lessons: [], pdfs: [], plans: [], grades: [], tab: 'orders', tabs: {} };

  /* ---------- البيانات ---------- */
  const fail = (e) => { toast(friendlyError(e), 'err'); };
  A.loadCatalog = async () => {
    const list = (table, newestFirst) => sb.from(table).select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: !newestFirst });
    const [lessons, pdfs, settings, plans, grades] = await Promise.all([list('lessons', true), list('pdf_files', true), M.loadSettings().catch((e) => { fail(e); return {}; }), list('plans'), list('grades')]);
    const err = lessons.error || pdfs.error || plans.error || grades.error; if (err) fail(err);
    Object.assign(A, { lessons: lessons.data || [], pdfs: pdfs.data || [], settings, plans: plans.data || [], grades: grades.data || [] });
  };
  A.gradeNames = () => (A.grades.length ? A.grades.map((g) => g.name) : M.GRADES);
  A.number = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };

  /* ---------- العرض ---------- */
  // كل عرض بياخد حاويات جديدة: لو الأدمن فتح تبويب تاني قبل ما الأول يخلص تحميل، القديم ما يكتبش فوق الجديد
  A.render = () => {
    $$('#tabs .pf-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === A.tab));
    const page = { toolbar: h('div', { class: 'pf-toolbar', id: 'toolbar' }), content: h('div', { id: 'content' }) };
    page.empty = (text) => page.content.replaceChildren(h('p', { class: 'pf-empty', text }));
    page.loading = () => page.content.replaceChildren(h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    page.failed = (error, text) => { fail(error); page.empty(text); };
    page.cards = (cards) => page.content.replaceChildren(h('div', { class: 'pf-grid' }, cards));
    $('#toolbar').replaceWith(page.toolbar); $('#content').replaceWith(page.content);
    A.tabs[A.tab](page);
  };
  A.refresh = async () => { await A.loadCatalog(); A.render(); };
  // عملية على قاعدة البيانات وبعدها تحديث الشاشة
  A.run = async (query, done, after = A.render) => { const r = await query; if (r.error) return fail(r.error); if (done) toast(done); await after(); };
  A.confirmRun = (question, query, after) => { if (confirm(question)) A.run(query(), 'تم الحذف', after); };

  /* ---------- عناصر ---------- */
  const btn = (label, onclick, kind = 'ghost sm') => h('button', { class: ('pf-btn ' + kind).trim(), type: 'button', onclick }, label);
  const badge = (text, kind = 'info') => h('span', { class: 'pf-badge ' + kind }, text);
  const row = (...kids) => h('div', { class: 'pf-row' }, kids);
  const inp = (attrs) => h('input', { class: 'form-input', type: 'text', ...attrs });
  const num = (attrs) => inp({ type: 'number', step: '1', ...attrs });
  const area = (value, attrs) => h('textarea', { class: 'form-input', ...attrs }, value || '');
  const select = (options, value) => { const s = h('select', { class: 'form-input' }, options.filter(Boolean).map(([v, l]) => h('option', { value: v }, l))); if (value != null) s.value = value; return s; };
  const checkbox = (checked) => { const c = h('input', { type: 'checkbox' }); c.checked = checked; return c; };
  const checkRow = (box, label) => [h('label', { class: 'pf-check' }, box, label), h('br')];
  const kv = (a, b) => h('div', { class: 'pf-kv' }, h('span', {}, a), b && b.nodeType ? b : h('span', {}, String(b)));
  const card = (badges, title, body, actions, cls = '') => h('article', { class: ('pf-card glass-card ' + cls).trim() },
    h('div', { class: 'pf-meta' }, badges), title && title.nodeType ? title : h('h3', { text: title }), body, h('div', { class: 'pf-actions' }, actions));
  const section = (title, ...kids) => h('section', { class: 'glass-card', style: 'padding:1.2rem;margin-top:1rem' }, h('h3', { style: 'font-weight:900;margin-bottom:.6rem', text: title }), kids);
  const tile = (title, value) => h('div', { class: 'glass-card pf-stat' }, h('small', { text: title }), h('strong', { text: String(value) }));
  const chips = (list, current, set) => list.map(([k, label]) => btn(label, () => { set(k); A.render(); }, 'sm' + (current === k ? '' : ' ghost')));
  const waLink = (phone) => (phone ? h('a', { href: 'https://wa.me/2' + phone, target: '_blank', rel: 'noopener noreferrer', class: 'pf-link', text: phone, dir: 'ltr' }) : h('span', {}, '—'));
  const search = (placeholder) => inp({ type: 'search', placeholder, 'aria-label': 'بحث' });
  const matches = (q, ...values) => !q || values.some((v) => (v || '').toLowerCase().includes(q));
  const table = (heads, tbody, style) => h('div', { class: 'pf-table-wrap' }, h('table', { class: 'pf-table', style }, h('thead', {}, h('tr', {}, heads.map((t) => h('th', { text: t })))), tbody));
  const toggle = (tableName, it, key, [off, on], after) => btn(it[key] ? off : on, () => A.run(sb.from(tableName).update({ [key]: !it[key] }).eq('id', it.id), '', after));

  // نموذج في نافذة: save يرمي Error لو في مشكلة، وبعد النجاح النافذة بتتقفل والشاشة بتتحدّث
  function formModal({ title, kids, save, label = 'حفظ', done = 'تم الحفظ ✅', after = A.refresh, wide }) {
    const m = openModal({ title, wide, body: M.makeForm(kids, label, async (status) => { await save(status); m.close(); toast(done); await after(); }) });
  }

  Object.assign(A, { fail, btn, badge, row, inp, num, area, select, checkbox, checkRow, kv, card, section, tile, chips, waLink, search, matches, table, toggle, formModal, field });
})();
