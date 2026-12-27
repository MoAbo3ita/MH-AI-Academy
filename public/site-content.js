/* MH AI Academy — يطبّق تعديلات لوحة الأدمن على الصفحات العامة (نصوص، أسئلة، منهج، خطط، أرقام التواصل).
   خفيف عمدًا: بدون مكتبة Supabase، مجرد fetch على الـ REST API. لو فشل أي طلب، الصفحة تفضل بمحتواها الافتراضي. */
(function () {
  'use strict';
  const C = window.MH_CONFIG;
  if (!C || !C.SUPABASE_URL || !C.SUPABASE_KEY) return;
  const { $$, h } = window.MH_DOM;
  const CACHE = 'mh_cms_v1';
  // المفتاح العام في الرابط مش في header: كده المتصفح بيبعت طلب واحد بدل اتنين (من غير preflight)
  const get = (path) => Promise.race([
    fetch(`${C.SUPABASE_URL}/rest/v1/${path}&apikey=${C.SUPABASE_KEY}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    new Promise((_, rej) => setTimeout(() => rej('timeout'), 6000))]);
  const waUrl = (num, msg) => `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;

  /* ---------- نصوص ---------- */
  function applyTexts(map) {
    $$('[data-k]').forEach((el) => { const v = map[el.getAttribute('data-k')]; if (typeof v === 'string' && v !== el.textContent) el.textContent = v; });
  }

  /* ---------- أرقام التواصل ---------- */
  function applyContact(s) {
    const wa = (s.contact_whatsapp || '').replace(/\D/g, ''), ph = (s.contact_phone || '').replace(/\D/g, '');
    if (/^2?01[0125]\d{8}$/.test(wa)) {
      const intl = wa.startsWith('2') ? wa : '2' + wa;
      $$('a[href*="wa.me/"]').forEach((a) => { a.href = a.href.replace(/wa\.me\/\d+/, 'wa.me/' + intl); const n = a.querySelector('.num'); if (n) n.textContent = intl.slice(1); });
    }
    if (/^01[0125]\d{8}$/.test(ph)) $$('a[href^="tel:"]').forEach((a) => { a.href = 'tel:+2' + ph; const n = a.querySelector('.num'); if (n) n.textContent = ph; });
  }

  /* ---------- القوائم ---------- */
  const checkItem = (text) => h('li', {}, h('img', { src: 'assets/icons/check.svg', alt: '', width: '20', height: '20' }), h('span', { text }));
  function planCard(p, s) {
    const rows = [['السعر', p.price_egp === 0 ? 'مجانًا' : p.months === 1 ? `${p.price_egp} جنيه شهريًا` : `${p.price_egp} جنيه لكل ${p.months} شهور`]], bullets = [];
    String(p.details || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line) => {   // «العنوان: القيمة» صف، وغيرها نقطة
      const i = line.search(/[:：]/); if (i > 0 && i < line.length - 1) rows.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); else bullets.push(line);
    });
    const cta = p.kind === 'subscription' && s.registration_mode === 'subscription'
      ? h('a', { class: 'btn btn-glow btn-block btn-primary', href: 'register.html', text: p.cta_label || 'اشترك الآن' })
      : h('a', { class: 'btn btn-glow btn-block btn-whatsapp', href: waUrl((s.contact_whatsapp || C.WHATSAPP).replace(/\D/g, ''), `السلام عليكم، عايز أستفسر عن خطة: ${p.name}`), target: '_blank', rel: 'noopener noreferrer', text: p.cta_label || 'تواصل معنا للاتفاق' });
    return h('article', { class: 'glass-card price-card visible' },
      h('span', { class: 'hero-badge' }, h('span', { class: 'dot' }), ' ' + p.name),
      h('dl', { class: 'info-list' }, rows.map(([t, d]) => h('div', {}, h('dt', { text: t }), h('dd', { text: d })))),
      bullets.length ? h('ul', { class: 'check-list' }, bullets.map(checkItem)) : null, cta);
  }
  const lists = {
    faq: (r) => h('details', { class: 'faq-item glass-card visible' }, h('summary', { text: r.title }), h('p', { text: r.body })),
    curriculum: (r) => checkItem(r.title),
    plans: planCard
  };

  /* ---------- التشغيل ---------- */
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { /* ignore */ }
  if (cached) { applyTexts(cached.content || {}); applyContact(cached.settings || {}); }

  const boxes = $$('[data-cms-list]');
  Promise.allSettled([get('site_content?select=key,value'), get('settings?select=key,value')]).then(async ([c, s]) => {
    const content = {}, settings = {};
    if (c.status === 'fulfilled') c.value.forEach((r) => { content[r.key] = r.value; });
    if (s.status === 'fulfilled') s.value.forEach((r) => { settings[r.key] = r.value; });
    if (c.status === 'fulfilled') applyTexts(content);
    if (s.status === 'fulfilled') applyContact(settings);
    if (c.status === 'fulfilled' && s.status === 'fulfilled') { try { localStorage.setItem(CACHE, JSON.stringify({ content, settings, at: Date.now() })); } catch (e) { /* private mode */ } }
    for (const box of boxes) {
      const name = box.getAttribute('data-cms-list');
      try {
        if (name === 'plans') {
          const [all, grades] = await Promise.all([get('plans?select=*&is_active=eq.true&order=sort_order.asc,created_at.asc'), get('grades?select=name&is_active=eq.true').catch(() => null)]);
          const shown = grades ? new Set(grades.map((g) => g.name)) : null;   // الصف المخفي: أسعاره مابتظهرش
          const rows = shown ? all.filter((r) => r.grade === 'all' || shown.has(r.grade)) : all;
          if (rows.length) box.replaceChildren(...rows.map((p) => lists.plans(p, settings)));
        } else {
          const rows = await get(`site_items?select=title,body&collection=eq.${encodeURIComponent(name)}&is_visible=eq.true&order=sort_order.asc,created_at.asc`);
          if (rows.length) box.replaceChildren(...rows.map(lists[name.startsWith('curriculum') ? 'curriculum' : name]));
        }
      } catch (e) { /* نفضل على المحتوى الافتراضي */ }
    }
  });
})();
