/* لوحة التحكم — اختبار الحصة (اختيار + مكتوب + شرح) والتوليد التلقائي من المنهج */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, h, toast, openModal, friendlyError, must, makeForm, CFG, LETTERS } = window.MH;
  const { btn, badge, row, inp, area, select, checkbox, field, formModal } = A;

  const QTYPES = { mcq_concept: 'اختيار – مفهوم', mcq_code_output: 'اختيار – ناتج كود', mcq_application: 'اختيار – موقف تطبيقي', mcq_compare: 'اختيار – مقارنة',
    mcq_error: 'اختيار – اكتشاف الخطأ', mcq_judgment: 'اختيار – الحكم على عبارة', mcq_calculation: 'اختيار – حساب', true_false: 'صح أو خطأ',
    short_definition: 'مقالي – عرّف', short_list: 'مقالي – اذكر', short_function: 'مقالي – وظيفة', code_output_written: 'كود – اكتب الناتج' };

  /* ---------- المنهج والتوليد ---------- */
  let curriculum = null;
  A.loadCurriculum = async () => {
    if (!curriculum) { const { data } = await sb.from('curriculum').select('id,grade,unit,title,sort_order').order('sort_order').order('created_at'); curriculum = data; }
    return curriculum || [];
  };
  A.curriculumOptions = (list) => list.map((c) => h('option', { value: c.id }, `${c.grade} — الوحدة ${c.unit}: ${c.title}`));

  async function quizgen(body) {
    const { data } = await sb.auth.getSession();
    const r = await fetch(CFG.SUPABASE_URL + '/functions/v1/quizgen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.SUPABASE_KEY, Authorization: 'Bearer ' + (data && data.session ? data.session.access_token : CFG.SUPABASE_KEY) },
      body: JSON.stringify(body)
    });
    return { ok: r.ok, d: await r.json().catch(() => ({})) };
  }
  const GEN_ERRORS = { busy: 'الذكاء الاصطناعي عليه ضغط دلوقتي، جرّب كمان دقيقة.', forbidden: 'لازم تكون داخل بحساب الأدمن.', not_configured: 'مفتاح Gemini مش متظبط.' };
  async function generate(curriculumId, count) {
    const { ok, d } = await quizgen({ curriculum_id: curriculumId, count });
    if (!ok || !Array.isArray(d.questions)) throw new Error(GEN_ERRORS[d.error] || 'ماقدرتش أعمل الأسئلة، جرّب تاني.');
    if (d.reviewed === false || d.checked === false) toast('الأسئلة اتعملت، بس مراجعتها ما كملتش بسبب الضغط. راجعها بعينك أو جرّب تاني بعد دقيقة.', 'err');
    return d.questions;
  }
  // وصف الحصة من المنهج، أو نص فاضي لو التوليد فشل
  A.describe = async (curriculumId) => { const { ok, d } = await quizgen({ curriculum_id: curriculumId, mode: 'desc' }).catch(() => ({})); return (ok && d.description) || ''; };
  A.saveDescription = async (lessonId, curriculumId) => {
    const description = await A.describe(curriculumId);
    const r = description ? await sb.from('lessons').update({ description }).eq('id', lessonId) : { error: true };
    if (r.error) return toast('ماقدرتش أكتب وصف الحصة من المنهج، جرّب تاني.', 'err');
    toast('✍️ اتكتب وصف الحصة من المنهج'); await A.refresh();
  };
  const saveQuestions = async (lessonId, qs, start) => must(await sb.from('quiz_questions').insert(qs.map((q, i) => {
    const mcq = q.kind === 'mcq';
    return { lesson_id: lessonId, question: q.question, kind: q.kind, qtype: q.qtype, level: q.level || '', code: q.code || '', options: mcq ? q.options : null, correct: mcq ? q.correct : null,
      answer_text: q.answer_text || '', explanation: q.explanation || '', sort_order: (start + i + 1) * 10 };
  })));
  // بعد حفظ حصة مربوطة بدرس من المنهج: لو مفيهاش أسئلة، نعمل الامتحان لوحده
  A.autoQuiz = async (lesson) => {
    const { count } = await sb.from('quiz_questions').select('id', { count: 'exact', head: true }).eq('lesson_id', lesson.id);
    if (count) return;
    toast('⏳ بعمل امتحان الحصة من المذكرة… (حوالي دقيقة)');
    try {
      const qs = await generate(lesson.curriculum_id, 20);
      await saveQuestions(lesson.id, qs, 0);
      toast(`✅ اتعمل ${qs.length} سؤال لـ «${lesson.title}». راجعهم.`); A.quizEditor(lesson);
    } catch (e) { A.fail(e); }
  };

  /* ---------- محرر الأسئلة ---------- */
  const questionView = (q, extra) => h('div', { class: 'glass-card', style: 'padding:1rem;margin-bottom:.8rem' },
    h('div', { class: 'pf-meta' }, badge(QTYPES[q.qtype] || (q.kind === 'written' ? 'مكتوب' : 'اختيار')), q.level ? badge(q.level, '') : null),
    h('strong', { style: 'display:block;margin-top:.4rem', text: q.question }),
    q.code ? h('pre', { class: 'pf-code', dir: 'ltr', text: q.code }) : null,
    q.kind === 'written' ? h('p', { style: 'color:#4ade80;font-weight:700;margin:.4rem 0', text: 'الإجابة النموذجية: ' + q.answer_text })
      : h('ol', { style: 'margin:.5rem 1.5rem;list-style:none' }, (q.options || []).map((o, k) => h('li', { style: k === q.correct ? 'color:#4ade80;font-weight:800' : '', text: `${LETTERS[k]}) ${o}` + (k === q.correct ? ' ✓' : '') }))),
    q.explanation ? h('p', { class: 'pf-sub', style: 'margin:.2rem 0', text: '💡 ' + q.explanation }) : null, extra);

  A.quizEditor = (lesson) => {
    const list = h('div', {}, h('p', { class: 'pf-loading', text: 'جارٍ التحميل…' }));
    openModal({ title: '📝 اختبار: ' + lesson.title, wide: true, body: h('div', {}, h('p', { class: 'pf-sub', text: 'الاختبار اختياري للطالب. الاختيار و«اكتب الناتج» بيتصححوا على السيرفر، والمقالي الطالب بيقارنه بالإجابة النموذجية. الإجابات والشرح بيظهروا للطالب بعد ما يسلّم بس.' }), list) });
    const remove = (question, column, value) => A.confirmRun(question, () => sb.from('quiz_questions').delete().eq(column, value), draw);
    async function draw() {
      const { data, error } = await sb.from('quiz_questions').select('*').eq('lesson_id', lesson.id).order('sort_order').order('created_at');
      if (error) return list.replaceChildren(h('p', { class: 'pf-empty', text: friendlyError(error) }));
      list.replaceChildren(
        h('div', { class: 'pf-actions', style: 'margin:0 0 .8rem' },
          btn('✨ ولّد أسئلة تلقائي', () => generateModal(lesson, data.length, draw), ''), btn('＋ سؤال بإيدي', () => questionForm(lesson, null, data.length, draw), 'ghost'),
          data.length ? btn('حذف الكل', () => remove(`حذف كل الأسئلة (${data.length})؟`, 'lesson_id', lesson.id), 'danger') : null),
        ...data.map((q) => questionView(q, h('div', { class: 'pf-actions' }, btn('تعديل', () => questionForm(lesson, q, data.length, draw)), btn('حذف', () => remove('حذف السؤال؟', 'id', q.id), 'danger sm')))),
        ...(data.length ? [] : [h('p', { class: 'pf-empty', text: 'مفيش أسئلة لسه. الحصة من غير اختبار.' })]));
    }
    draw();
  };

  async function generateModal(lesson, count, redraw) {
    const list = await A.loadCurriculum();
    if (!list.length) return toast('مفيش منهج متسجل لسه. ابعت المذكرة للمطوّر يضيفها.', 'err');
    const from = h('select', { class: 'form-input' }, A.curriculumOptions(list)); if (lesson.curriculum_id) from.value = lesson.curriculum_id;
    const n = inp({ type: 'number', min: '5', max: '30', value: '20' }), out = h('div');
    const form = makeForm([field('من درس', from), field('عدد الأسئلة', n, 'نظامك لكل 20 سؤال: 8 اختيار من متعدد + 5 صح أو خطأ + 7 مقالي/كود مكتوب.')], '✨ ولّد', async (status) => {
      out.replaceChildren(); status('⏳ بيقرا الدرس ويكتب الأسئلة… (حوالي دقيقة)');
      A.saveDescription(lesson.id, from.value);   // الوصف بيتكتب من نفس الدرس وهو بيولّد الأسئلة
      const qs = await generate(from.value, parseInt(n.value, 10) || 20);
      status(`اتعمل ${qs.length} سؤال. شيل علامة ✓ من أي سؤال مش عاجبك، وبعدين احفظ.`);
      const checks = qs.map(() => checkbox(true));
      const save = btn('حفظ المختار', async () => {
        const pick = qs.filter((_, i) => checks[i].checked); if (!pick.length) return toast('اختار سؤال واحد على الأقل', 'err');
        save.disabled = true;
        try { await saveQuestions(lesson.id, pick, count); } catch (e) { save.disabled = false; return A.fail(e); }
        m.close(); toast(`تم حفظ ${pick.length} سؤال ✅`); redraw();
      }, '');
      save.style.width = '100%';
      out.replaceChildren(...qs.map((q, i) => questionView(q, h('label', { class: 'pf-check' }, checks[i], 'ضيف السؤال ده'))), save);
    });
    const m = openModal({ title: '✨ توليد أسئلة من المذكرة', wide: true, body: h('div', {}, form, out) });
  }

  function questionForm(lesson, q, count, redraw) {
    const kind = select([['mcq', 'اختيار من متعدد'], ['written', 'مكتوب (مقالي / اكتب الناتج)']], q ? q.kind : 'mcq');
    const qtype = select(Object.entries(QTYPES), q ? q.qtype : 'mcq_concept');
    const question = area(q && q.question, { maxlength: '1000', style: 'min-height:70px' });
    const code = area(q && q.code, { maxlength: '3000', dir: 'ltr', style: 'min-height:70px;font-family:monospace', placeholder: 'اختياري' });
    const opts = area(q && q.options && q.options.join('\n'), { style: 'min-height:110px', placeholder: 'اختيار في كل سطر (من 2 لـ 6)' });
    const correct = inp({ type: 'number', min: '1', max: '6', value: q && q.correct != null ? q.correct + 1 : 1 });
    const answer = area(q && q.answer_text, { maxlength: '1500', style: 'min-height:60px' });
    const expl = area(q && q.explanation, { maxlength: '1500', style: 'min-height:60px', placeholder: 'بيظهر للطالب بعد ما يسلّم' });
    const mcqBox = h('div', {}, field('الاختيارات', opts, 'كل اختيار في سطر لوحده.'), field('رقم الإجابة الصح', correct, '1 = أول سطر'));
    const writtenBox = h('div', {}, field('الإجابة النموذجية', answer, 'في «اكتب الناتج» الطالب لازم يكتب الناتج ده بالظبط (المسافات مش فارقة).'));
    const sync = () => { mcqBox.hidden = kind.value !== 'mcq'; writtenBox.hidden = kind.value === 'mcq'; };
    kind.addEventListener('change', sync); sync();
    formModal({ title: q ? 'تعديل سؤال' : 'سؤال جديد', wide: true, after: redraw,
      kids: [row(field('الشكل', kind), field('النوع', qtype)), field('السؤال', question), field('كود (اختياري)', code), mcqBox, writtenBox, field('💡 الشرح', expl)],
      save: async () => {
        if (question.value.trim().length < 2) throw new Error('اكتب السؤال.');
        const data = { lesson_id: lesson.id, question: question.value.trim(), kind: kind.value, qtype: qtype.value, code: code.value.replace(/\s+$/, ''), explanation: expl.value.trim(), options: null, correct: null, answer_text: '' };
        if (kind.value === 'mcq') {
          data.options = opts.value.split('\n').map((x) => x.trim()).filter(Boolean); data.correct = parseInt(correct.value, 10) - 1;
          if (data.options.length < 2 || data.options.length > 6) throw new Error('الاختيارات لازم من 2 لـ 6.');
          if (!(data.correct >= 0 && data.correct < data.options.length)) throw new Error(`رقم الإجابة الصح لازم من 1 لـ ${data.options.length}.`);
        } else {
          data.answer_text = answer.value.trim(); if (!data.answer_text) throw new Error('اكتب الإجابة النموذجية.');
        }
        must(await (q ? sb.from('quiz_questions').update(data).eq('id', q.id) : sb.from('quiz_questions').insert({ ...data, sort_order: (count + 1) * 10 })));
      } });
  }
})();
