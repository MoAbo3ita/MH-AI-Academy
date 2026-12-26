/* لوحة التحكم — الحصص والملفات */
(function () {
  'use strict';
  const A = window.MH_ADMIN; if (!A) return;
  const { sb, must, uuid, checkFile, upload, gradeLabel, normalizeVideo, detectProvider, toast, h } = window.MH;
  const { btn, badge, card, row, inp, num, area, select, checkbox, checkRow, field, formModal, number } = A;

  const PDF = ['application/pdf'];
  const removeFile = (path) => sb.storage.from('pdfs').remove([path]);
  const uploadPdf = (file) => upload('pdfs', `${uuid()}.pdf`, file);
  const ownFile = (lesson) => (lesson && lesson.pdf_id ? A.pdfs.find((p) => p.id === lesson.pdf_id && p.lesson_only) : null);   // ملف اترفع مع الحصة نفسها

  /* ---------- نوع الإتاحة ---------- */
  const ACCESS = [['paid', 'مدفوع (شراء فردي فقط)'], ['both', '⭐ شراء فردي + مفتوح للمشتركين'], ['subscribers', '⭐ للمشتركين فقط (بدون شراء فردي)'], ['free', 'مجاني لكل الطلاب المسجّلين']];
  const ACCESS_HINT = 'مدفوع: يشتريها الطالب بسعرها. شراء فردي + مشتركين: يقدر يشتريها أي طالب لوحدها، وتفتح تلقائيًا لأي مشترك في نفس الصف اشتراكه ساري. للمشتركين فقط: ما تتباعش لوحدها. مجاني: تفتح لكل الطلاب المسجّلين.';
  const accessOf = (it) => (it.is_free ? 'free' : it.for_subscribers ? (it.allow_purchase === false ? 'subscribers' : 'both') : 'paid');
  const accessFlags = (a) => ({ is_free: a === 'free', for_subscribers: a === 'subscribers' || a === 'both', allow_purchase: a !== 'subscribers' });
  const accessText = (it) => ({ free: 'مجاني', subscribers: '⭐ للمشتركين فقط', both: `⭐ مشتركين + شراء ${it.price_egp} ج`, paid: `مدفوع ${it.price_egp} ج` })[accessOf(it)];
  const sellable = (f) => ['paid', 'both'].includes(f.access.value);

  /* ---------- الكروت ---------- */
  const TYPES = { lesson: { table: 'lessons', form: (it) => lessonForm(it) }, pdf: { table: 'pdf_files', form: (it) => pdfForm(it) } };
  function itemCard(type, it) {
    const file = type === 'lesson' && A.pdfs.find((p) => p.id === it.pdf_id);
    return card([badge(it.is_published ? 'منشور' : 'مخفي', it.is_published ? 'ok' : 'off'), badge(accessText(it), it.is_free ? 'free' : 'lock'), badge(gradeLabel(it.grade)),
      file ? badge(`📎 ملف ${file.price_egp} ج`, 'ok') : null, file && it.bundle_price_egp != null ? badge(`📦 باقة ${it.bundle_price_egp} ج`, 'ok') : null, it.homework ? badge('📥 فيها واجب') : null],
    it.title, it.description ? h('p', { text: it.description }) : null,
    [A.toggle(TYPES[type].table, it, 'is_published', ['إخفاء', 'نشر'], A.refresh), btn('تعديل', () => TYPES[type].form(it)),
      type === 'lesson' ? btn('📝 الاختبار', () => A.quizEditor(it)) : null, btn('حذف', () => removeItem(type, it), 'danger sm')]);
  }
  async function removeItem(type, it) {
    if (!confirm(`حذف "${it.title}" نهائيًا؟ لا يمكن التراجع.`)) return;
    const file = type === 'pdf' ? it : ownFile(it);
    const { error } = await sb.from(TYPES[type].table).delete().eq('id', it.id);   // السطر الأول: لو فشل، الملف يفضل سليم
    if (error) return A.fail(error);
    if (file) { const r = await removeFile(file.file_path); if (r.error) A.fail(r.error); }
    toast('تم الحذف'); await A.refresh();
  }
  const renderItems = (page, type, list, addLabel, emptyText) => {
    page.toolbar.append(btn(addLabel, () => TYPES[type].form(), ''));
    if (!list.length) return page.empty(emptyText);
    page.cards(list.map((it) => itemCard(type, it)));
  };
  A.tabs.lessons = (page) => renderItems(page, 'lesson', A.lessons, '＋ حصة جديدة', 'لسه ما أضفتش أي حصة.');
  A.tabs.pdfs = (page) => renderItems(page, 'pdf', A.pdfs.filter((p) => !p.lesson_only), '＋ رفع ملف PDF', 'لسه ما رفعتش أي ملف.');   // ملفات الحصص بتظهر جوه الحصة بس

  /* ---------- الخانات المشتركة بين الحصة والملف ---------- */
  function basicFields(it) {
    const f = {
      title: inp({ maxlength: '140', value: it ? it.title : '' }),
      desc: area(it && it.description, { maxlength: '600' }),
      // كل حصة/ملف على صف واحد؛ «كل الصفوف» بتفضل بس للحاجات القديمة اللي معمولة كده
      grade: select([it && it.grade === 'all' ? ['all', 'كل الصفوف'] : null, ...A.gradeNames().map((g) => [g, g])], it ? it.grade : A.gradeNames()[0]),
      access: select(ACCESS, it ? accessOf(it) : 'paid'),
      pub: checkbox(it ? it.is_published : true),
      price: num({ min: '0', value: it ? it.price_egp : number(A.settings.default_lesson_price, 85) }),
      sort: num({ value: it ? it.sort_order : 0 })
    };
    const sync = () => { f.price.disabled = !sellable(f); }; f.access.addEventListener('change', sync); sync();
    f.row = (shortTitle) => {
      const title = f.title.value.trim(); if (title.length < 3) throw new Error(shortTitle);
      return { title, description: f.desc.value.trim(), grade: f.grade.value, ...accessFlags(f.access.value), price_egp: number(f.price.value, 85), is_published: f.pub.checked, sort_order: number(f.sort.value, 0) };
    };
    return f;
  }

  /* ---------- نموذج الملف ---------- */
  function pdfForm(it) {
    const f = basicFields(it), fileInput = inp({ type: 'file', accept: PDF[0] });
    formModal({ title: it ? 'تعديل ملف' : 'رفع ملف PDF',
      kids: [field('عنوان الملف', f.title), field('الوصف (اختياري)', f.desc), field(it ? 'استبدال الملف (اختياري)' : 'ملف PDF', fileInput, 'حتى 50MB'),
        row(field('الصف', f.grade), field('الترتيب', f.sort)), field('نوع الإتاحة', f.access, ACCESS_HINT), field('السعر (جنيه)', f.price), checkRow(f.pub, 'منشور (ظاهر للطلاب)')],
      save: async (status) => {
        const data = f.row('اكتب عنوانًا للملف.'), file = fileInput.files[0];
        if (!it && !file) throw new Error('اختر ملف PDF.');
        if (file) { checkFile(file, PDF, 50); status('جارٍ رفع الملف…'); data.file_path = await uploadPdf(file); }
        const r = await (it ? sb.from('pdf_files').update(data).eq('id', it.id) : sb.from('pdf_files').insert(data));
        if (r.error && file) await removeFile(data.file_path);
        must(r);
        if (it && file) await removeFile(it.file_path);
      } });
  }

  /* ---------- نموذج الحصة ---------- */
  const PROVIDERS = [['youtube', 'يوتيوب (غير مدرج)'], ['drive', 'Google Drive (لازم الملف يكون متاح لأي حد معاه الرابط)'], ['vimeo', 'Vimeo'], ['bunny', 'Bunny Stream'], ['url', 'رابط ملف فيديو مباشر (mp4)']];
  const NO_FILE = '__none';
  function readVideo(provider, raw) {
    const ref = normalizeVideo(provider, raw);
    if (!ref) throw new Error(/\/folders\//.test(raw) ? 'ده لينك فولدر 📁 — افتح الفولدر، اضغط كليك يمين على الفيديو نفسه ← مشاركة ← نسخ الرابط، والصقه هنا.' : 'رابط الفيديو غير صالح لهذا المصدر. تأكد من اللينك أو اختر المصدر الصحيح.');
    return ref;
  }
  // خطوات الحفظ بتترجع بالعكس لو خطوة فشلت. لو الرجوع نفسه فشل بنقف، عشان ما نمسحش ملف لسه مستخدم
  async function withUndo(work) {
    const undo = [];
    try { return await work((fn) => undo.push(fn)); }
    catch (err) { for (const fn of undo.reverse()) { const r = await fn(); if (r && r.error) break; } throw err; }
  }
  // تعديل صف موجود، والرجوع بيرجّع نفس الخانات لقيمها القديمة
  async function updateRow(table, old, data, onUndo) {
    const before = Object.fromEntries(Object.keys(data).map((k) => [k, old[k] === undefined ? null : old[k]]));
    must(await sb.from(table).update(data).eq('id', old.id));
    onUndo(() => sb.from(table).update(before).eq('id', old.id));
    return old.id;
  }
  async function insertRow(table, data, onUndo) {
    const { id } = must(await sb.from(table).insert(data).select().single());
    onUndo(() => sb.from(table).delete().eq('id', id));
    return id;
  }

  function lessonForm(it) {
    const f = basicFields(it), own = ownFile(it);
    f.dur = inp({ type: 'number', min: '0', value: (it && it.duration_minutes) || '' });
    f.prov = select(PROVIDERS);
    f.video = inp({ dir: 'ltr', placeholder: 'الصق رابط الفيديو هنا' });
    f.video.addEventListener('input', () => { const d = detectProvider(f.video.value); if (d) f.prov.value = d; });
    if (it) sb.from('lesson_media').select('*').eq('lesson_id', it.id).maybeSingle().then(({ data }) => { if (data) f.prov.value = data.provider; });
    f.hw = area(it && it.homework, { maxlength: '2000', placeholder: 'مثال: حل تمارين صفحة 12 وارفع صورة الحل' });

    // ملف الحصة: مرفوع معاها، أو مربوط من قسم الملفات
    f.file = inp({ type: 'file', accept: PDF[0] });
    f.filePrice = num({ min: '0', value: own ? own.price_egp : 40 });
    f.pdf = select([['', own ? 'الإبقاء على ملف الحصة الحالي' : 'بدون ملف جاهز'], own ? [NO_FILE, 'حذف ملف الحصة'] : null, ...A.pdfs.filter((p) => !p.lesson_only).map((p) => [p.id, 'من قسم الملفات: ' + p.title])], it && it.pdf_id && !own ? it.pdf_id : '');
    f.bundle = num({ min: '0', placeholder: 'مثال: 100', value: it && it.bundle_price_egp != null ? it.bundle_price_egp : '' });
    const keepOwn = () => !!own && f.pdf.value === '';
    const hasFile = () => f.file.files.length > 0 || keepOwn() || (f.pdf.value !== '' && f.pdf.value !== NO_FILE);
    const sync = () => { f.bundle.disabled = !hasFile() || !sellable(f); f.filePrice.disabled = !(f.file.files.length || keepOwn()); };
    [f.file, f.pdf, f.access].forEach((x) => x.addEventListener('change', sync)); sync();

    // درس المنهج: بيكتب الوصف فورًا، والامتحان بعد الحفظ
    f.curr = select([['', 'بدون (هكتب الأسئلة بإيدي)']]);
    const currField = field('📚 درس المنهج', f.curr, 'لو اخترت درس، أول ما تحفظ الحصة هيتعمل امتحان 20 سؤال تلقائي من المذكرة بنظامك، وتقدر تراجعه وتعدّله.');
    currField.hidden = true;
    let autoDesc = '';   // آخر وصف اتكتب من المنهج في الفورم ده
    f.curr.addEventListener('change', async () => {
      const id = f.curr.value; if (!id) return;
      f.desc.value = ''; f.desc.placeholder = '✨ بكتب الوصف من المنهج…';
      const text = await A.describe(id);
      f.desc.placeholder = '';
      if (f.curr.value !== id) return;   // غيّر الاختيار وهو مستني
      if (text) f.desc.value = autoDesc = text; else toast('ماقدرتش أكتب الوصف دلوقتي، اكتبه بإيدك أو اختار الدرس تاني.');
    });
    A.loadCurriculum().then((list) => { if (!list.length) return; f.curr.append(...A.curriculumOptions(list)); f.curr.value = (it && it.curriculum_id) || ''; currField.hidden = false; });

    let saved = null;
    async function save(status) {
      const data = f.row('اكتب عنوانًا للحصة.');
      const raw = f.video.value.trim(), video = raw || !it ? readVideo(f.prov.value, raw) : null;
      const file = f.file.files[0]; if (file) checkFile(file, PDF, 50);
      if ((file || keepOwn()) && !(parseInt(f.filePrice.value, 10) >= 0)) throw new Error('اكتب سعر الملف.');
      data.duration_minutes = f.dur.value ? number(f.dur.value, null) : null;
      data.bundle_price_egp = f.bundle.value !== '' && !f.bundle.disabled ? number(f.bundle.value, null) : null;
      data.homework = f.hw.value.trim() || null;
      if (!currField.hidden) data.curriculum_id = f.curr.value || null;
      status(file ? 'جارٍ رفع الملف…' : 'جارٍ الحفظ…');

      const id = await withUndo(async (onUndo) => {
        const ownRow = { title: data.title + ' — ملف الحصة', description: '', grade: data.grade, for_subscribers: data.for_subscribers, allow_purchase: data.allow_purchase, is_free: false,
          price_egp: number(f.filePrice.value, 40), is_published: data.is_published, sort_order: data.sort_order, lesson_only: true };   // lesson_only: مخفي من قسم الملفات
        if (file) { const path = await uploadPdf(file); ownRow.file_path = path; onUndo(() => removeFile(path)); }
        if (own && (file || keepOwn())) data.pdf_id = await updateRow('pdf_files', own, ownRow, onUndo);
        else if (file) data.pdf_id = await insertRow('pdf_files', ownRow, onUndo);
        else data.pdf_id = f.pdf.value === NO_FILE ? null : f.pdf.value || null;
        const lessonId = it ? await updateRow('lessons', it, data, onUndo) : await insertRow('lessons', data, onUndo);
        must(video ? await sb.from('lesson_media').upsert({ lesson_id: lessonId, provider: f.prov.value, video_ref: video }, { onConflict: 'lesson_id' })
          : await sb.from('lesson_media').update({ provider: f.prov.value }).eq('lesson_id', lessonId));
        return lessonId;
      });
      // كل حاجة اتحفظت: دلوقتي بس نمسح ملف الحصة القديم لو اتبدّل أو اتشال
      if (own && data.pdf_id !== own.id) { const r = await sb.from('pdf_files').delete().eq('id', own.id); if (!r.error) await removeFile(own.file_path); }
      else if (own && file) await removeFile(own.file_path);
      saved = { ...data, id };
    }
    async function after() {
      await A.refresh();
      const curr = saved.curriculum_id; if (!curr) return;
      if (!autoDesc || saved.description !== autoDesc) A.saveDescription(saved.id, curr);   // الوصف دايمًا من المنهج، حتى لو مكتوب بإيده
      if (curr !== (it && it.curriculum_id)) A.autoQuiz(saved);
    }
    formModal({ title: it ? 'تعديل حصة' : 'حصة جديدة', wide: true, save, after, kids: [
      field('عنوان الحصة', f.title), field('الوصف (اختياري)', f.desc), row(field('الصف', f.grade), field('المدة بالدقائق', f.dur)),
      row(field('مصدر الفيديو', f.prov), field('رابط/معرّف الفيديو', f.video, it ? 'اتركه فارغًا للإبقاء على الفيديو الحالي' : null)),
      field('نوع الإتاحة', f.access, ACCESS_HINT), row(field('السعر (جنيه)', f.price), field('الترتيب', f.sort, 'الأصغر يظهر أولًا')),
      h('div', { class: 'pf-note', style: 'margin:.6rem 0' }, '📎 ملف الحصة: ارفع الـ PDF مع الحصة وحدد سعره. بيتباع من جوه الحصة بس (مش بيظهر في قسم «الملفات»). الطالب يختار: الحصة / الملف / الاتنين.'),
      row(field(own ? 'استبدال ملف الحصة (اختياري)' : 'ملف PDF للحصة (اختياري)', f.file, 'حتى 50MB'), field('سعر الملف (جنيه)', f.filePrice, 'بيتباع لوحده بالسعر ده')),
      row(field('أو اربط ملف جاهز من قسم الملفات', f.pdf), field('سعر الباقة (حصة + ملف)', f.bundle, 'اتركه فارغًا لو مفيش باقة. لازم يكون في ملف.')),
      field('📥 الواجب (اختياري)', f.hw, 'لو كتبت واجب، الطالب هيقدر يرفع ملف الحل (PDF أو صورة) من جوه الحصة، وانت تصححه من تبويب «الواجبات».'),
      currField, checkRow(f.pub, 'منشورة (ظاهرة للطلاب)')] });
  }
})();
