/* لوحة التحكم — الطلاب وتقاريرهم، التسجيلات العامة، والواجبات */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h, toast, openModal, friendlyError, must, fmtDate, openLater, openFile, isSubscribed, gradeOptions, LETTERS } = window.MH;
  const { btn, badge, kv, card, section, tile, waLink, search, matches, table, chips, inp, area, field, formModal } = A;

  /* ---------- الطلاب ---------- */
  const askMonths = () => {
    const m = parseInt(prompt('عدد شهور الاشتراك اللي هتضيفها:', '1'), 10);
    if (!Number.isFinite(m)) return null;
    if (m < 1 || m > 12) { toast('عدد الشهور بين 1 و 12', 'err'); return null; }
    return m;
  };
  function grant(p) { const m = askMonths(); if (m) A.run(sb.rpc('grant_subscription', { p_user: p.id, p_months: m }), 'تم تمديد الاشتراك ✅'); }
  function revoke(p) {
    const why = prompt(`سبب إلغاء اشتراك "${p.full_name}" (هيوصله على الإيميل):`, '');
    if (why !== null) A.run(sb.rpc('revoke_subscription', { p_user: p.id, p_reason: why.trim() }), 'تم إلغاء الاشتراك وإبلاغ الطالب');
  }
  // الحساب الأول، وبعده صور الإيصالات وملفات الواجبات (كل طالب ليه فولدر باسم حسابه)
  async function removeStudent(p) {
    if (prompt(`حذف حساب "${p.full_name}" نهائيًا؟ كل بياناته (اشتراكاته، امتحاناته، مشاهداته، ملفاته) هتتمسح ومش هترجع، ويقدر يعمل حساب جديد.\nاكتب "حذف" للتأكيد:`, '') !== 'حذف') return;
    const { error } = await sb.rpc('admin_delete_student', { p_user: p.id });
    if (error) return A.fail(error);
    try {
      for (const bucket of ['receipts', 'homework']) {
        const files = must(await sb.storage.from(bucket).list(p.id, { limit: 1000 }));
        if (files.length) must(await sb.storage.from(bucket).remove(files.map((f) => `${p.id}/${f.name}`)));
      }
      toast('تم حذف الحساب نهائيًا');
    } catch (e) { toast('الحساب اتحذف، بس في ملفات ليه ما اتمسحتش: ' + friendlyError(e), 'err'); }
    A.render();
  }
  A.tabs.students = async (page) => {
    page.loading();
    const [{ data, error }, progress] = await Promise.all([sb.from('profiles').select('*').eq('role', 'student').order('created_at', { ascending: false }).limit(2000), sb.rpc('student_progress')]);
    if (error) return page.failed(error, 'تعذّر تحميل الطلاب.');
    const seen = Object.fromEntries((progress.data || []).map((r) => [r.user_id, r]));
    const q = search('بحث بالاسم أو الرقم…'), tbody = h('tbody');
    page.toolbar.append(q, badge(`${data.length} طالب`));
    if (!data.length) return page.empty('لا يوجد طلاب بحسابات بعد (التسجيل العام في تبويب "التسجيلات").');
    const line = (p) => {
      const active = isSubscribed(p), s = seen[p.id];
      return h('tr', {}, h('td', { text: p.full_name || '—' }), h('td', {}, waLink(p.phone)), h('td', {}, waLink(p.parent_phone)), h('td', { text: p.grade || '—' }),
        h('td', {}, active ? badge('حتى ' + new Date(p.subscribed_until).toLocaleDateString('ar-EG-u-nu-latn'), 'ok') : badge('غير مشترك', 'off')),
        h('td', {}, s ? badge(`شاهد ${s.watched} من ${s.total} حصة`) : badge('—', 'off')),
        h('td', {}, h('div', { class: 'pf-actions', style: 'padding:0;margin:0' },
          btn('📊 التقرير', () => studentReport(p)), p.parent_phone ? btn('📲 تقرير ولي الأمر', () => parentReport(p)) : null, btn('＋ اشتراك', () => grant(p)),
          active ? btn('إلغاء', () => revoke(p), 'danger sm') : null, btn('🗑 حذف الحساب', () => removeStudent(p), 'danger sm'))));
    };
    const draw = () => { const text = q.value.trim().toLowerCase(); tbody.replaceChildren(...data.filter((p) => matches(text, p.full_name, p.phone, p.parent_phone)).map(line)); };
    q.addEventListener('input', draw); draw();
    page.content.replaceChildren(table(['الاسم', 'الموبايل', 'ولي الأمر', 'الصف', 'الاشتراك', 'الحصص المشاهَدة', 'إجراءات'], tbody, 'min-width:860px'));
  };

  /* ---------- تقرير طالب: الحصص اللي اتفرج عليها + الامتحانات وغلطاته ---------- */
  const plain = (t) => String(t || '').replace(/\s+/g, '').replace(/"/g, "'").toLowerCase();   // نفس private.quiz_norm في قاعدة البيانات
  function mistake(q, given) {   // null لو صح، أو مقالي (مش بيتصحح)
    const none = given == null ? 'ما جاوبش' : null;
    if (q.kind === 'mcq') return Number(given) === q.correct && !none ? null : { q: q.question, got: none || `${LETTERS[given] || '?'}) ${q.options[given] || ''}`, right: `${LETTERS[q.correct]}) ${q.options[q.correct]}` };
    if (q.qtype !== 'code_output_written' || plain(given) === plain(q.answer_text)) return null;
    return { q: q.question, got: none || String(given), right: q.answer_text };
  }
  async function studentReport(p) {
    const body = h('div', {}, h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    openModal({ title: '📊 ' + (p.full_name || 'طالب'), body, wide: true });
    const [{ data: views }, { data: attempts, error }] = await Promise.all([
      sb.from('lesson_views').select('lesson_id,views,last_viewed_at').eq('user_id', p.id),
      sb.from('quiz_attempts').select('lesson_id,score,total,answers,created_at').eq('user_id', p.id).order('created_at', { ascending: false })]);
    if (error) return body.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
    const mine = A.lessons.filter((l) => l.is_published && (l.grade === 'all' || l.grade === p.grade));
    const seen = new Set((views || []).map((v) => v.lesson_id));
    const latest = {}; attempts.forEach((a) => { latest[a.lesson_id] = latest[a.lesson_id] || { ...a, tries: 0 }; latest[a.lesson_id].tries++; });
    const exams = Object.values(latest);
    const { data: questions } = exams.length ? await sb.from('quiz_questions').select('id,lesson_id,question,kind,qtype,options,correct,answer_text,sort_order').in('lesson_id', Object.keys(latest)).order('sort_order') : { data: [] };
    const examView = (a) => {
      const wrong = (questions || []).filter((q) => q.lesson_id === a.lesson_id).map((q) => mistake(q, (a.answers || {})[q.id])).filter(Boolean);
      const title = (A.lessons.find((l) => l.id === a.lesson_id) || {}).title || 'حصة محذوفة';
      return h('details', { style: 'margin-bottom:.6rem' }, h('summary', { style: 'cursor:pointer;font-weight:800', text: `${title} — ${a.score} من ${a.total} (${a.tries} محاولة، ${fmtDate(a.created_at)})` }),
        wrong.length ? h('ul', { style: 'margin:.4rem 1.2rem' }, wrong.map((x) => h('li', { style: 'margin-bottom:.4rem' }, h('div', { text: x.q }), h('small', { style: 'color:#f87171', text: 'جاوب: ' + x.got }), h('br'), h('small', { style: 'color:#4ade80', text: 'الصح: ' + x.right }))))
          : h('p', { class: 'pf-sub', text: 'مفيش غلطات في الأسئلة اللي بتتصحح 👏' }));
    };
    const average = exams.length ? Math.round(100 * exams.reduce((s, a) => s + (a.total ? a.score / a.total : 0), 0) / exams.length) + '%' : '—';
    body.replaceChildren(
      h('div', { class: 'pf-stats' }, tile('الحصص اللي اتفرج عليها', `${mine.filter((l) => seen.has(l.id)).length} من ${mine.length}`), tile('امتحانات حلها', exams.length), tile('متوسط الدرجات', average)),
      section('📝 الامتحانات (آخر محاولة)', exams.length ? exams.map(examView) : h('p', { class: 'pf-empty', text: 'لسه ما حلش أي امتحان.' })),
      section('🎬 الحصص', h('ul', { style: 'margin:0 1.2rem' }, mine.map((l) => h('li', { style: seen.has(l.id) ? '' : 'opacity:.6', text: (seen.has(l.id) ? '✅ ' : '⬜ ') + l.title })))));
  }

  /* ---------- تقرير ولي الأمر (رسالة واتساب جاهزة) ---------- */
  const parentReport = (p) => openLater(async () => {
    const r = must(await sb.rpc('student_report', { p_user: p.id }));
    const lines = [`السلام عليكم، ده تقرير متابعة ${r.name} من MH AI Academy:`, `📺 الحصص: شاف ${r.watched} من ${r.total} حصة`];
    if (r.quizzes.length) lines.push('📝 الاختبارات:', ...r.quizzes.map((q) => `• ${q.lesson}: ${q.score} من ${q.total}`));
    if (r.homework.length) lines.push('📥 الواجبات:', ...r.homework.map((x) => `• ${x.lesson}: ${x.status === 'graded' ? x.score + ' / 100' : 'اتسلّم ومستني التصحيح'}`));
    if (r.homework_missing) lines.push(`⚠️ في ${r.homework_missing} واجب لسه ما اتسلّمش`);
    return 'https://wa.me/2' + r.parent_phone + '?text=' + encodeURIComponent(lines.join('\n'));
  });

  /* ---------- التسجيلات (الصفحة العامة) ---------- */
  function exportCsv(rows) {
    const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', phone = (p) => cell('="' + p + '"');   // ‎="…"‎ يحافظ على الصفر في Excel
    const lines = [['الاسم', 'رقم الطالب', 'رقم ولي الأمر', 'الصف', 'تاريخ التسجيل'].map(cell), ...rows.map((r) => [cell(r.full_name), phone(r.phone), phone(r.parent_phone), cell(r.grade), cell(fmtDate(r.created_at))])];
    const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })), download: 'registrations.csv' });
    document.body.append(a); a.click(); a.remove();
  }
  A.tabs.registrations = async (page) => {
    page.loading();
    const { data, error } = await sb.from('registrations').select('*').order('created_at', { ascending: false }).limit(3000);
    if (error) return page.failed(error, 'تعذّر تحميل التسجيلات.');
    const q = search('بحث بالاسم أو الرقم…'), tbody = h('tbody'), count = badge('');
    const grade = h('select', { class: 'form-input', 'aria-label': 'الصف' }, gradeOptions(A.gradeNames(), 'كل الصفوف'));
    let shown = data;
    page.toolbar.append(q, grade, count, h('span', { class: 'pf-spacer' }), btn('⬇ تصدير CSV', () => exportCsv(shown)));
    const line = (r) => h('tr', {}, h('td', { text: r.full_name }), h('td', {}, waLink(r.phone)), h('td', {}, waLink(r.parent_phone)), h('td', { text: r.grade }), h('td', { text: fmtDate(r.created_at) }),
      h('td', {}, btn('حذف', () => A.confirmRun(`حذف تسجيل "${r.full_name}"؟`, () => sb.from('registrations').delete().eq('id', r.id)), 'danger sm')));
    const draw = () => {
      const text = q.value.trim().toLowerCase();
      shown = data.filter((r) => (!grade.value || r.grade === grade.value) && matches(text, r.full_name, r.phone, r.parent_phone));
      count.textContent = `${shown.length} من ${data.length}`; tbody.replaceChildren(...shown.map(line));
    };
    q.addEventListener('input', draw); grade.addEventListener('change', draw); draw();
    if (!data.length) return page.empty('لا توجد تسجيلات بعد.');
    page.content.replaceChildren(table(['الاسم', 'رقم الطالب', 'ولي الأمر', 'الصف', 'التاريخ', ''], tbody));
  };

  /* ---------- الواجبات ---------- */
  let hwFilter = 'submitted';
  A.tabs.homework = async (page) => {
    page.toolbar.append(...chips([['submitted', 'مستني تصحيح'], ['graded', 'متصحح'], ['all', 'الكل']], hwFilter, (k) => { hwFilter = k; }));
    page.loading();
    let query = sb.from('submissions').select('*').order('created_at', { ascending: false }).limit(300);
    if (hwFilter !== 'all') query = query.eq('status', hwFilter);
    const { data, error } = await query;
    if (error) return page.failed(error, 'تعذّر تحميل الواجبات.');
    if (!data.length) return page.empty('مفيش واجبات في القايمة دي.');
    const { data: owners } = await sb.from('profiles').select('*').in('id', [...new Set(data.map((x) => x.user_id))]);
    page.cards(data.map((s) => {
      const p = (owners || []).find((x) => x.id === s.user_id) || {}, graded = s.status === 'graded';
      return card([badge(graded ? `متصحح ${s.score}/100` : 'مستني تصحيح ⏳', graded ? 'approved' : 'pending')], (A.lessons.find((x) => x.id === s.lesson_id) || {}).title || '(حصة محذوفة)',
        [kv('الطالب', p.full_name || '—'), kv('الصف', p.grade || '—'), kv('التسليم', fmtDate(s.created_at)), s.note ? kv('ملاحظة الطالب', s.note) : null, s.feedback ? kv('ملاحظتك', s.feedback) : null],
        [btn('📄 فتح الملف', () => openFile('homework', s.file_path)), btn(graded ? 'تعديل الدرجة' : '✓ صحّح', () => scoreForm(s, p), 'ok sm')], 'pf-order');
    }));
  };
  function scoreForm(s, p) {
    const score = inp({ type: 'number', min: '0', max: '100', value: s.score != null ? s.score : '' }), feedback = area(s.feedback, { maxlength: '1000' });
    formModal({ title: 'تصحيح واجب: ' + (p.full_name || ''), kids: [field('الدرجة (من 100)', score), field('ملاحظة للطالب (اختياري)', feedback)], label: 'حفظ وإبلاغ الطالب', done: 'تم التصحيح ✅ ووصل للطالب إيميل', after: A.render,
      save: async () => {
        const n = parseInt(score.value, 10); if (!(n >= 0 && n <= 100)) throw new Error('الدرجة لازم من 0 لـ 100.');
        must(await sb.rpc('grade_homework', { p_id: s.id, p_score: n, p_feedback: feedback.value.trim() }));
      } });
  }
})();
