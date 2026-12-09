(async function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { sb, h, $, requireUser, renderHeader, friendlyError, fmtDate } = M;
  const content = $('#content');
  const code = new URLSearchParams(location.search).get('code');

  const card = (c, verified) => h('div', {},
    h('section', { class: 'cert glass-card' },
      h('img', { src: 'assets/logo.svg', alt: 'MH AI Academy' }),
      h('h2', {}, 'شهادة ', h('span', { class: 'gradient-text', text: 'إتمام' })),
      h('p', { text: 'تشهد MH AI Academy بأن الطالب/ة' }),
      h('p', { class: 'name gradient-text', text: c.name }),
      h('p', { text: `أتمّ/ت بنجاح جميع حصص ${c.grade} واجتاز/ت اختباراتها.` }),
      h('div', { class: 'meta' }, h('span', { text: 'التاريخ: ' + fmtDate(c.issued_at) }), h('span', { dir: 'ltr', text: 'Code: ' + c.code }))),
    verified ? h('p', { class: 'pf-msg ok', style: 'text-align:center', text: '✅ الشهادة دي سليمة ومسجّلة عندنا.' }) : h('div', { class: 'pf-actions no-print', style: 'justify-content:center' },
      h('button', { class: 'pf-btn', type: 'button', onclick: () => print() }, '🖨 اطبع / احفظ PDF'),
      h('button', { class: 'pf-btn ghost', type: 'button', onclick: async () => { const u = `${location.origin}${location.pathname}?code=${c.code}`; try { await navigator.clipboard.writeText(u); M.toast('تم نسخ رابط التحقق'); } catch (e) { M.toast(u); } } }, '🔗 نسخ رابط التحقق')));

  if (code) {   // التحقق: متاح لأي حد من غير تسجيل دخول
    const { data, error } = await sb.rpc('verify_certificate', { p_code: code });
    if (error) return content.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
    return content.replaceChildren(data ? card({ ...data, code: code.toUpperCase() }, true) : h('p', { class: 'pf-empty', text: '❌ مفيش شهادة بالكود ده.' }));
  }

  const ctx = await requireUser(); if (!ctx) return;
  renderHeader({ active: 'lessons', profile: ctx.profile });
  const { data, error } = await sb.rpc('my_certificate');
  if (error) return content.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
  if (!data.ok) return content.replaceChildren(h('div', { class: 'pf-empty' },
    h('p', { text: `لسه الشهادة مش جاهزة. شاهدت ${data.watched} من ${data.total} حصة` + (data.quizzes_left ? `، وفاضل ${data.quizzes_left} اختبار محتاج تنجح فيه (50% أو أكتر).` : '.') }),
    h('a', { class: 'pf-btn', href: 'lessons.html', text: 'كمّل الحصص' })));
  content.replaceChildren(card(data, false));
})();
