/* لوحة التحكم — التشغيل. التبويبات نفسها في ملفات admin-*.js */
(async function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { $$, requireUser, renderHeader } = window.MH;
  $$('#tabs .pf-tab').forEach((t) => t.addEventListener('click', () => { A.tab = t.dataset.tab; A.render(); }));
  const [ctx] = await Promise.all([requireUser({ admin: true }), A.loadCatalog()]);   // مع بعض: أسرع
  if (!ctx) return;
  renderHeader({ active: 'admin', profile: ctx.profile });
  A.refreshCounts(); A.render();
})();
