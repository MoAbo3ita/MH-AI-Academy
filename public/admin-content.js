/* لوحة التحكم — محتوى الموقع (نصوص + قوائم) وأسئلة البوت */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h, toast, must, fmtDate } = window.MH;
  const { btn, badge, kv, card, num, area, select, checkbox, checkRow, field, search, chips, formModal, toggle } = A;

  const PAGES = [['site', 'الهيدر والفوتر (كل الصفحات)'], ['index', 'الرئيسية'], ['features', 'المميزات'], ['curriculum', 'المنهج'], ['notebooks', 'المذكرات'], ['pricing', 'الأسعار'], ['faq', 'الأسئلة الشائعة'], ['register', 'التسجيل']];
  const VIEWS = [['texts', '✏️ نصوص الصفحات'], ['faq', '❓ الأسئلة الشائعة'], ['curriculum_g1', '🧭 منهج الصف الأول'], ['curriculum_g2', '🧭 منهج الصف الثاني']];
  let view = 'texts', current = 'index';
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
  async function fetchPage(name) {
    if (name === 'site') return parse(window.MH_LAYOUT.top + window.MH_LAYOUT.bottom);   // الهيدر والفوتر من layout.js
    const r = await fetch(`${name}.html?_=${Date.now()}`); if (!r.ok) throw new Error('تعذّر تحميل الصفحة.');
    return parse(await r.text());
  }
  A.tabs.content = (page) => {
    page.toolbar.append(...chips(VIEWS, view, (k) => { view = k; }));
    page.loading();
    return view === 'texts' ? renderTexts(page) : renderList(page, view);
  };

  /* ---------- النصوص ---------- */
  function readTexts(doc) {
    const seen = new Set();
    return Array.from(doc.querySelectorAll('[data-k]')).filter((el) => el.closest('main, header, footer') && !seen.has(el.dataset.k) && seen.add(el.dataset.k)).map((el) => {
      const sec = el.closest('section'), span = el.tagName === 'SPAN';
      return { key: el.dataset.k, original: clean(el.textContent), inline: span, block: span ? el.parentElement : el,
        group: (sec ? clean((sec.querySelector('h1,h2') || {}).textContent) : el.closest('footer') ? 'الفوتر' : el.closest('header') ? 'الهيدر' : '') || 'عام' };
    });
  }
  async function renderTexts(page) {
    let texts, saved;
    try {
      const [doc, overrides] = await Promise.all([fetchPage(current), sb.from('site_content').select('key,value')]);
      texts = readTexts(doc); saved = Object.fromEntries(must(overrides).map((r) => [r.key, r.value]));
    } catch (e) { return page.failed(e, 'تعذّر تحميل النصوص.'); }

    const pageSel = select(PAGES, current); pageSel.setAttribute('aria-label', 'الصفحة'); pageSel.addEventListener('change', () => { current = pageSel.value; A.render(); });
    const q = search('بحث في النصوص…'), saveBtn = btn('💾 حفظ التعديلات', () => save(), '');
    page.toolbar.append(h('span', { class: 'pf-spacer', style: 'flex-basis:100%;height:0' }), pageSel, q, h('span', { class: 'pf-spacer' }), saveBtn);

    const inputs = [], nodes = []; let last = {}, box = null;
    texts.forEach((t) => {
      if (t.group !== last.group) { nodes.push(h('h3', { style: 'margin:1.4rem 0 .6rem;color:var(--color-accent);font-weight:900', text: t.group })); box = null; }
      const long = t.original.length > 70, input = long ? area('', { rows: '3' }) : A.inp();
      input.value = saved[t.key] != null ? saved[t.key] : t.original;
      const reset = h('button', { class: 'pf-btn ghost sm', type: 'button', title: 'رجّع النص الأصلي', onclick: () => { input.value = t.original; } }, '↩ الأصلي');
      const wrap = h('div', { class: 'pf-field' }, input, h('div', { class: 'pf-hint-row' }, h('small', {}, 'الأصلي: ' + (long ? t.original.slice(0, 70) + '…' : t.original)), reset));
      inputs.push({ t, input, wrap, text: (t.original + ' ' + (saved[t.key] || '')).toLowerCase() });
      if (!t.inline) { box = null; nodes.push(wrap); }
      else {   // أجزاء من نفس العنوان/الجملة: نجمعها في مربع واحد
        if (!box || t.block !== last.block) { box = h('div', { class: 'pf-fieldgroup' }, h('span', { class: 'pf-hint', text: 'أجزاء من نفس العنوان/الجملة — عدّل كل جزء لوحده:' })); nodes.push(box); }
        box.append(wrap);
      }
      last = t;
    });
    q.addEventListener('input', () => { const text = q.value.trim().toLowerCase(); inputs.forEach((x) => { x.wrap.style.display = x.text.includes(text) ? '' : 'none'; }); });

    async function save() {
      const up = [], del = [];
      inputs.forEach(({ t, input }) => {
        const v = input.value.trim();
        if (!v || clean(v) === t.original) { if (t.key in saved) del.push(t.key); } else if (saved[t.key] !== v) up.push({ key: t.key, value: v, updated_at: new Date().toISOString() });
      });
      if (!up.length && !del.length) return toast('مفيش تغييرات للحفظ');
      saveBtn.disabled = true;
      try {
        if (up.length) must(await sb.from('site_content').upsert(up, { onConflict: 'key' }));
        if (del.length) must(await sb.from('site_content').delete().in('key', del));
        toast(`تم الحفظ ✅ (${up.length} تعديل، ${del.length} رجوع للأصلي) — ظاهر في الموقع فورًا`); A.render();
      } catch (e) { saveBtn.disabled = false; A.fail(e); }
    }
    page.content.replaceChildren(h('div', { class: 'pf-note' }, 'عدّل أي نص وبعدين «حفظ التعديلات». النص بيتطبق على الموقع فورًا لكل الزوار. (نص عادي بدون HTML)'), ...nodes);
  }

  /* ---------- القوائم (الأسئلة الشائعة والمنهج) ---------- */
  async function renderList(page, coll) {
    const { data, error } = await sb.from('site_items').select('*').eq('collection', coll).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (error) return page.failed(error, 'تعذّر تحميل القائمة.');
    page.toolbar.append(h('span', { class: 'pf-spacer' }), btn('＋ إضافة', () => itemForm(coll, null, data.length), ''));
    if (!data.length) return page.content.replaceChildren(h('div', { class: 'pf-empty' }, h('p', { text: 'القائمة فاضية، والموقع بيعرض المحتوى الافتراضي. تقدر تستورده هنا وتعدّل عليه وتضيف وتحذف.' }), h('br'), btn('⬇ استيراد المحتوى الحالي', () => importDefaults(coll), '')));
    page.cards(data.map((it) => card([badge(it.is_visible ? 'ظاهر' : 'مخفي', it.is_visible ? 'ok' : 'off'), badge('ترتيب ' + it.sort_order)], it.title, it.body ? h('p', { text: it.body }) : null,
      [toggle('site_items', it, 'is_visible', ['إخفاء', 'إظهار']), btn('تعديل', () => itemForm(coll, it)), btn('حذف', () => A.confirmRun('حذف العنصر؟', () => sb.from('site_items').delete().eq('id', it.id)), 'danger sm')])));
  }
  function itemForm(coll, it, count) {
    const isFaq = coll === 'faq';
    const title = area(it && it.title, { maxlength: '300', style: 'min-height:70px' }), body = area(it && it.body, { maxlength: '3000', style: 'min-height:120px' });
    const sort = num({ value: it ? it.sort_order : (count + 1) * 10 }), visible = checkbox(it ? it.is_visible : true);
    formModal({ title: it ? 'تعديل' : 'إضافة', wide: true, after: A.render,
      kids: [field(isFaq ? 'السؤال' : 'النص', title), isFaq ? field('الإجابة', body) : null, field('الترتيب', sort, 'الأصغر يظهر أولًا'), checkRow(visible, 'ظاهر في الموقع')],
      save: async () => {
        const data = { collection: coll, title: title.value.trim(), body: body.value.trim(), sort_order: parseInt(sort.value, 10) || 0, is_visible: visible.checked };
        if (!data.title) throw new Error('اكتب النص.'); if (isFaq && !data.body) throw new Error('اكتب الإجابة.');
        must(await (it ? sb.from('site_items').update(data).eq('id', it.id) : sb.from('site_items').insert(data)));
      } });
  }
  async function importDefaults(coll) {
    try {
      const doc = await fetchPage(coll === 'faq' ? 'faq' : 'curriculum');
      const items = coll === 'faq' ? Array.from(doc.querySelectorAll('.faq-item'), (x) => ({ title: clean(x.querySelector('summary').textContent), body: clean(x.querySelector('p').textContent) }))
        : Array.from(doc.querySelectorAll(`[data-cms-list="${coll}"] li`), (x) => ({ title: clean(x.textContent), body: '' }));
      if (!items.length) return toast('ما لقيتش محتوى افتراضي للاستيراد', 'err');
      A.run(sb.from('site_items').insert(items.map((x, i) => ({ collection: coll, ...x, sort_order: (i + 1) * 10, is_visible: true }))), `تم استيراد ${items.length} عنصر ✅`);
    } catch (e) { A.fail(e); }
  }

  /* ---------- أسئلة الشات بوت ماعرفش يجاوبها ---------- */
  A.tabs.gaps = async (page) => {
    page.toolbar.append(h('span', { class: 'pf-sub', style: 'margin:0', text: 'أسئلة سألها الزوار والبوت قال إنه مش متأكد. ضيف الإجابة للأسئلة الشائعة والبوت هيعرفها خلال 10 دقايق. بتتمسح لوحدها بعد 30 يوم.' }));
    page.loading();
    const { data, error } = await sb.from('chat_gaps').select('*').order('n', { ascending: false }).order('last_at', { ascending: false }).limit(200);
    if (error) return page.failed(error, 'تعذّر تحميل الأسئلة.');
    if (!data.length) return page.empty('مفيش أسئلة البوت ماعرفش يجاوبها ✅');
    page.cards(data.map((g) => card([badge(g.n > 1 ? `اتسأل ${g.n} مرات` : 'مرة واحدة')], g.question, kv('آخر مرة', fmtDate(g.last_at)),
      [btn('➕ أضف للأسئلة الشائعة', () => answerForm(g), 'sm'), btn('تجاهل', () => A.run(dropGap(g), 'اتمسح'), 'danger sm')])));
  };
  const dropGap = (g) => sb.from('chat_gaps').delete().eq('id', g.id);
  function answerForm(g) {
    const title = area(g.question.slice(0, 300), { maxlength: '300', style: 'min-height:70px' }), body = area('', { maxlength: '3000', style: 'min-height:120px', placeholder: 'اكتب الإجابة زي ما عاوز الطلاب يشوفوها' });
    formModal({ title: 'إجابة سؤال للبوت', wide: true, kids: [field('السؤال (عدّله لو حابب)', title), field('الإجابة', body)], label: 'حفظ في الأسئلة الشائعة', done: 'اتضافت للأسئلة الشائعة ✅', after: A.render,
      save: async () => {
        if (!title.value.trim() || !body.value.trim()) throw new Error('اكتب السؤال والإجابة.');
        must(await sb.from('site_items').insert({ collection: 'faq', title: title.value.trim(), body: body.value.trim(), sort_order: 1000, is_visible: true }));
        await dropGap(g);
      } });
  }
})();
