/* لوحة التحكم — الإحصائيات (رسومات بسيطة من غير مكتبات) */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h } = window.MH;
  const { section, tile } = A;

  const empty = (text) => h('p', { class: 'pf-empty', text });
  // series: [المفتاح، اللون، الاسم في الدليل]
  function bars(rows, label, series) {
    const total = (r) => series.reduce((s, [k]) => s + (r[k] || 0), 0), max = Math.max(1, ...rows.map(total));
    return h('div', { class: 'pf-bars' }, rows.map((r) => h('div', { class: 'pf-bar-row' },
      h('span', { class: 'pf-bar-label', text: label(r) }),
      h('div', { class: 'pf-bar-track' }, series.map(([k, color]) => h('div', { class: 'pf-bar', style: `width:${(100 * (r[k] || 0)) / max}%;background:${color}`, title: String(r[k] || 0) }))),
      h('span', { class: 'pf-bar-num', text: String(total(r)) }))));
  }
  const legend = (series) => h('p', { class: 'pf-sub', style: 'margin:.3rem 0 .8rem' }, series.map(([, c, t]) => h('span', { style: 'margin-inline-end:1rem' }, h('span', { style: `display:inline-block;width:10px;height:10px;border-radius:2px;background:${c};margin-inline-end:.3rem` }), t)));

  A.tabs.stats = async (page) => {
    page.loading();
    const { data: s, error } = await sb.rpc('admin_stats');
    if (error) return page.failed(error, 'تعذّر تحميل الإحصائيات.');
    const month = (m) => new Date(m.month + '-01').toLocaleDateString('ar-EG-u-nu-latn', { month: 'short', year: '2-digit' });
    const now = s.revenue_by_month[s.revenue_by_month.length - 1] || {};
    const income = [['orders', '#60a5fa', 'حصص وملفات'], ['subscriptions', '#facc15', 'اشتراكات']], signups = [['accounts', '#4ade80', 'حسابات جديدة'], ['registrations', '#c084fc', 'تسجيل من الصفحة العامة']];
    page.content.replaceChildren(
      h('div', { class: 'pf-stats' }, tile('دخل الشهر ده', `${(now.orders || 0) + (now.subscriptions || 0)} ج`), tile('مشتركين ساريين', s.active_subscribers), tile('كل الطلاب', s.total_students), tile('طلبات مستنية', s.pending_orders)),
      section('💰 الدخل آخر 6 شهور (المقبول بس)', legend(income), bars(s.revenue_by_month, month, income)),
      section('📈 التسجيلات آخر 8 أسابيع', legend(signups), bars(s.signups_by_week, (r) => r.week, signups)),
      section('🏆 أكتر الحصص مبيعًا', s.top_lessons.length ? bars(s.top_lessons, (r) => r.title, [['sales', '#60a5fa']]) : empty('مفيش مبيعات لسه.')),
      section('📱 حسابات اتفتحت من أكتر من جهازين (آخر 7 أيام)', h('p', { class: 'pf-sub', text: 'تنبيه بس، مفيش منع. ممكن يكون الطالب غيّر موبايله، أو الحساب متشارك.' }),
        s.multi_device.length ? h('ul', { style: 'margin:0 1.2rem' }, s.multi_device.map((x) => h('li', { text: `${x.name} (${x.phone}) — ${x.devices} أجهزة` }))) : empty('مفيش حاجة مريبة ✅')));
  };
})();
