/* MH AI Academy — حركة بعد ما الصفحة تفتح: حلقة حوالين الشخصية، وإضاءة وميل الكروت مع الماوس. الشكل في motion.css */
(function () {
  'use strict';
  const { $, $$, h } = window.MH_DOM, wrap = $('.mascot-wrap'), hero = $('.hero-visual');
  if (wrap) {
    const orbit = h('div', { class: 'mh-orbit', 'aria-hidden': 'true' }, h('span', { class: 'mh-ring' }), $$('.chip', wrap));
    $$('.chip', orbit).forEach((c, i, a) => c.style.setProperty('--turn', i / a.length)); wrap.append(orbit);
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light = (e) => {
    if (hero && !still && e.pointerType === 'mouse') { hero.style.setProperty('--mx', (e.clientX / innerWidth - .5) * 2); hero.style.setProperty('--my', (e.clientY / innerHeight - .5) * 2); }
    const c = e.target.closest && e.target.closest('.glass-card'); if (!c) return;
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, s = c.style;
    s.setProperty('--gx', x * 100 + '%'); s.setProperty('--gy', y * 100 + '%');
    if (!still) { s.setProperty('--ax', .5 - y); s.setProperty('--ay', x - .5 || .01); s.setProperty('--ad', Math.hypot(x - .5, y - .5) * 20 + 'deg'); }
  };
  addEventListener('pointermove', light, { passive: true }); addEventListener('pointerdown', light, { passive: true });
})();
