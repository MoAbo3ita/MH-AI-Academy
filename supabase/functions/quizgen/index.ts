// دالة quizgen: بتولّد أسئلة امتحان لدرس من المنهج (جدول curriculum) بنظام المستر، بـ Google Gemini.
// أربع أدوار، كل دور طلب لوحده بتعليماته: makePlan يقسم الدرس لأفكار ← writeExam يكتب ← reviewExam يصلّح ← solveExam يحل من غير ما يشوف الإجابات.
// للأدمن بس. مابتحفظش حاجة: بترجّع الأسئلة، ولوحة التحكم هي اللي بتحفظها.
// Secrets: GEMINI_API_KEY (نفس مفتاح الشات بوت). اختياري: QUIZ_MODEL.
const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const DB = env("SUPABASE_URL");
const SERVICE = env("SUPABASE_SERVICE_ROLE_KEY");
const ANON = env("SUPABASE_ANON_KEY");
const MODEL = env("QUIZ_MODEL", "gemini-3.5-flash-lite");
const GEMINI = env("GEMINI_URL", "https://generativelanguage.googleapis.com");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export const MCQ_TYPES = ["mcq_concept", "mcq_code_output", "mcq_application", "mcq_compare", "mcq_error", "mcq_judgment", "mcq_calculation", "true_false"];
export const WRITTEN_TYPES = ["short_definition", "short_list", "short_function", "code_output_written"];
const LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"];

// نظام المستر (من ملف AI-question-generator-reference)
const PREP3 = `إنت بتكتب أسئلة امتحان لمنهج "الكمبيوتر وتكنولوجيا المعلومات" من مذكرة م. محمد هاني.
## القواعد
1. اكتب الأسئلة بالعربية الفصحى البسيطة، والأكواد والمصطلحات البرمجية بالإنجليزية كما هي في بايثون.
2. التزم بمحتوى المذكرة اللي تحت فقط ولا تضف معلومات من خارج المنهج.
3. ركّز على الأهم: التعريفات، الخطوات، الفروق، الدوال، أخطاء الكود، والأمثلة المذكورة في الدرس.
4. سؤال الاختيار من متعدد (ما عدا صح وخطأ) له 4 اختيارات بالضبط (أ، ب، ج، د) وإجابة واحدة صحيحة فقط. اكتب نص الاختيار من غير الحرف.
5. الاختيارات الخاطئة تكون مقنعة ومن نفس المجال، وليست سخيفة أو واضحة الخطأ.
6. وزّع مكان الإجابة الصحيحة بين أ و ب و ج و د ولا تجعلها في نفس المكان دائمًا.
7. أي سؤال فيه كود: كود Python صحيح قابل للتشغيل (إلا في سؤال اكتشاف الخطأ)، والإجابة = ناتج التشغيل الفعلي. نفّذ الكود في دماغك سطر سطر قبل ما تكتب الإجابة.
8. لا تكرر نفس الفكرة بأرقام مختلفة.
9. نوّع بين المستويات: تذكر، فهم، تطبيق.
10. كل سؤال له شرح مبسط بالعامية المصرية الخفيفة في سطر أو سطرين يوضح ليه الإجابة دي صح (من غير ما تذكر حرف الاختيار).
11. في الأسئلة المقالية: الإجابة النموذجية مختصرة ومطابقة لنص المذكرة.
12. الكود يتكتب في حقل code لوحده (مش جوه نص السؤال)، كل أمر في سطر بمسافاته البادئة، وممنوع الفاصلة المنقوطة (;) أو كتابة الدالة كلها في سطر واحد، والأسئلة اللي مفيهاش كود سيب code فاضي.
13. في المذكرة ممكن تلاقي حروف عربي متقطعة بمسافات (زي "التف كير")؛ اقراها صح واكتبها صح.
## الأنواع
- mcq_concept: اختيار – مفهوم أو تعريف.
- mcq_code_output: اختيار – ناتج كود Python قصير (2–7 أسطر).
- mcq_application: اختيار – موقف من الحياة أو برنامج والطالب يحدد المهارة/النوع/الإجراء.
- mcq_compare: اختيار – الفرق بين مفهومين.
- mcq_error: اختيار – كود به خطأ والمطلوب سببه.
- mcq_judgment: اختيار – عبارة بين «» والطالب يحكم صح/خطأ مع السبب.
- mcq_calculation: اختيار – تعويض في معادلة من المنهج.
- true_false: صح أو خطأ – عبارة من المنهج، options = ["صح", "خطأ"] بالظبط، والإجابة أ (صح) أو ب (خطأ). نوّع بين عبارات صح وعبارات غلط، والشرح يوضح التصحيح لو العبارة غلط.
- short_definition: مقالي – عرّف.
- short_list: مقالي – اذكر خطوات/عناصر.
- short_function: مقالي – وظيفة دالة/كلمة مفتاحية/رمز.
- code_output_written: كود – الطالب يكتب الناتج بنفسه (answer_text = الناتج بالظبط زي ما بايثون بيطبعه).
## أمثلة معتمدة (قلّد الأسلوب والمستوى)
- mcq_concept: "ما المصطلح الذي يعبر عن التركيز على المعلومات المهمة واستبعاد التفاصيل غير الضرورية؟" [الخوارزمية، تحليل المشكلة، التجريد، التعرف على الأنماط] الإجابة ج. الشرح: "التجريد معناه نركّز على المهم ونسيب التفاصيل اللي مش هتفرق في الحل."
- mcq_code_output: "ما النتيجة المتوقعة للكود التالي؟" code: total = 0 / for i in range(1, 4): total += i / print(total) — [3، 6، 10، 4] الإجابة ب. الشرح: "range(1, 4) بتطلع 1 و 2 و 3، والمجموع 6."
- mcq_error: "ما الخطأ في الكود التالي؟" code: def add(a, b): return a + b / result = add(5) — الإجابة: نقص معامل.
- mcq_judgment: "«التفكير الحاسوبي مهارة تقتصر على مبرمجي الكمبيوتر فقط»." الإجابة: خطأ، هي أسلوب منظم نستخدمه في حل مشكلاتنا اليومية.
- short_list: "اذكر خطوات حل المشكلة." answer_text: "1) فهم المشكلة 2) تحديد المدخلات والمخرجات 3) وضع خطوات الحل 4) تحويل الحل إلى كود 5) اختبار الحل."
- code_output_written: code: names = ["Ahmed", "Ali"] / names.append("Sara") / print(names) — answer_text: "['Ahmed', 'Ali', 'Sara']".`;

// نظام أولى ثانوي (من بنك أسئلة المستر المعدل). امتحان المنصة الرسمي اختيار من متعدد، فالاختيارات هي الأهم.
const SEC1 = `إنت بتكتب أسئلة امتحان لمنهج "البرمجة والذكاء الاصطناعي" للصف الأول الثانوي من مذكرة وبنك أسئلة م. محمد هاني.
## القواعد
1. اكتب الأسئلة بالعربية الفصحى البسيطة، والمصطلح الأجنبي بين قوسين بعد العربي زي المذكرة، مثل: الاستمرارية (Persistence).
2. التزم بمحتوى الدرس اللي تحت فقط ولا تضف معلومات من خارج المنهج.
3. تحت هتلاقي "أسئلة من بنك المستر" على نفس الدرس: اتعلم منها الأسلوب والمستوى، لكن اكتب أسئلة جديدة ولا تنسخ أي سؤال منها بنصه.
4. ممنوع أي سؤال أو اختيار (حتى لو اختيار غلط) من الموضوعات الملغية حتى لو جت سيرتها: التشفير بالمفاتيح، التوقيع الرقمي، دالة التجزئة (Hash)، الشهادة الرقمية، SSL، التناظري والرقمي، رقمنة الصوت، الفيديو والضغط. (ترميز الأحرف Encoding/Decoding مش ملغي.)
5. سؤال الاختيار من متعدد (ما عدا صح وخطأ) له 4 اختيارات بالضبط (أ، ب، ج، د) وإجابة واحدة صحيحة فقط. اكتب نص الاختيار من غير الحرف.
6. الاختيارات الخاطئة تكون مصطلحات من نفس الدرس أو الوحدة، أو ناتج غلطة مشهورة في الحساب، وليست سخيفة أو واضحة الخطأ.
7. وزّع مكان الإجابة الصحيحة بين أ و ب و ج و د ولا تجعلها في نفس المكان دائمًا.
8. أي حساب (تحويل بين الأنظمة، جمع وطرح ثنائي، مكملات، حجم صورة، جدول صواب، دائرة جمع): احسبه خطوة خطوة وراجعه بالعكس قبل ما تكتب الإجابة. اكتب نظام كل رقم في السؤال (ثنائي / عشري / سادس عشر).
9. لا تكرر نفس الفكرة بأرقام مختلفة، ونوّع بين المستويات: تذكر، فهم، تطبيق.
10. كل سؤال له شرح مبسط بالعامية المصرية الخفيفة في سطر أو سطرين يوضح ليه الإجابة دي صح (من غير ما تذكر حرف الاختيار)، ولو فيه حساب يوضح خطواته.
11. في الأسئلة المقالية: الإجابة النموذجية مختصرة ومطابقة لمحتوى الدرس.
12. المنهج ده مفيهوش بايثون، والعملي (JavaScript) خلص امتحانه: ما تكتبش أسئلة كود خالص، وسيب code فاضي.
13. السؤال نص بس: ما تقولش "في الشكل التالي" أو "الصورة"، ووصف الدائرة المنطقية بالكلام أو بمعادلة مثل X = NOT (A AND B).
14. المترادفات دي معناها واحد، فماينفعش واحد منهم يبقى اختيار غلط قدام التاني: التوافر = التوافرية، المتمم = المكمل، جدول الصواب = جدول الحقيقة، أخذ العينات = المعاينة، التقدير الرقمي = التكميم، تمثيل البيانات بصريًا = التصور (Visualization)، التلصص = التجسس المباشر، الذاكرة الثانوية = التخزين الثانوي.
15. ما تسألش عن عدد بتات ASCII، ولا عن تاريخ بداية مدة حماية العلامة التجارية (تسجيل ولا تقديم).
## الأنواع
- mcq_concept: اختيار – مفهوم أو تعريف أو مثال على مفهوم.
- mcq_application: اختيار – موقف من الحياة والطالب يحدد المفهوم أو التهديد أو الإجراء المناسب.
- mcq_compare: اختيار – الفرق بين مفهومين (أولية/ثانوية، RAM/التخزين، SSD/HDD، RGB/CMY…).
- mcq_error: اختيار – تصرف أو خطوة حل فيها غلط والمطلوب تحديده.
- mcq_judgment: اختيار – عبارة بين «» والطالب يحكم صح/خطأ مع السبب.
- mcq_calculation: اختيار – تحويل أو عملية ثنائية أو حجم بيانات أو خرج بوابة منطقية.
- mcq_code_output: اختيار – ناتج كود، بس لو الدرس فيه كود.
- true_false: صح أو خطأ مع التصحيح – options = ["صح", "خطأ"] بالظبط، والإجابة أ (صح) أو ب (خطأ). اعمل نصهم تقريبًا صح ونصهم غلط (الغلط بتبديل مصطلحين من نفس الدرس أو رقم غلط)، ولو غلط ابدأ الشرح بـ "التصحيح: …".
- short_definition: مقالي – "اكتب المصطلح العلمي: …" والإجابة هي المصطلح بالعربي والإنجليزي.
- short_list: مقالي – اذكر أنواع/أمثلة/خطوات.
- short_function: مقالي – علّل، أو قارن، أو اشرح موقف (أسئلة التفكير العليا).
- code_output_written: الطالب يكتب ناتج حساب بنفسه، بيتصحح أوتوماتيك: answer_text = الناتج لوحده من غير كلام ولا وحدات ولا رقم الأساس (مثال: 11001)، والسؤال يحدد الشكل المطلوب وعدد الخانات. بس في الدروس اللي فيها أرقام أو دوائر منطقية.
## أمثلة معتمدة (قلّد الأسلوب والمستوى)
- mcq_concept: "يُقصد بخاصية الاستمرارية (Persistence) للمعلومات:" [سهولة نسخها وإرسالها لآخرين، صعوبة اختفائها تمامًا بعد إنشائها، سرعة انتقالها عبر الإنترنت، قابليتها للتحليل لاتخاذ القرارات] الإجابة ب.
- mcq_application: "أي من الأمثلة التالية يُعد معلومات أولية:" [إحصائية قُرئت في كتاب، نتائج استبيان قمت بتجميعه بنفسك، خبر على فيسبوك، مقال منشور على الإنترنت] الإجابة ب.
- mcq_calculation: "كم عدد الحالات المختلفة التي يمكن تمثيلها باستخدام 6 bits؟" [12، 32، 64، 128] الإجابة ج. الشرح: "عدد الاحتمالات = 2 أس عدد البتات، يعني 2 أس 6 = 64."
- true_false: "زيادة دقة الصورة (Resolution) لا تؤثر على حجم الملف." الإجابة ب. الشرح: "التصحيح: زيادة الدقة بتزود حجم الملف، لأن عدد البكسلات بيزيد."
- short_definition: "اكتب المصطلح العلمي: أصغر عنصر في الصورة المعروضة على الشاشة." answer_text: "البكسل (Pixel)".
- code_output_written: "حوّل العدد الثنائي 1101 إلى النظام العشري. اكتب الناتج فقط." answer_text: "13".`;
// قواعد الصفين: المعلومة من المذكرة، والصياغة بنظام ملفات المستر
const QUALITY = `
## المصدر: المنهج بس
- السؤال والإجابة والاختيارات الغلط والشرح كلهم من المذكرة اللي تحت. أي مصطلح أو اسم أو رقم معلومة مش مكتوب فيها ممنوع، حتى لو صح.
- source: انسخ من المذكرة بالحرف الجملة اللي بتثبت الإجابة. مفيش جملة تثبتها = ما تكتبش السؤال. (في الحساب والكود: جملة القاعدة أو المثال.)
- الاختيارات الغلط: مصطلحات أو تعريفات أو أمثلة تانية من المذكرة نفسها، من نفس نوع الإجابة وقريبة منها في الطول. في الحساب والكود: ناتج غلطة مشهورة. ممنوع "كل ما سبق" و"لا شيء مما سبق"، وممنوع اختيار باين إنه غلط أو إجابة أطول من الباقي بشكل واضح.
## منع التكرار
- point: اسم الفكرة اللي السؤال بيختبرها في كلمتين أو تلاتة (زي "تعريف الدودة"، "الفرق بين الفيروس والدودة"). قبل ما تكتب، قسّم المذكرة كلها لأفكار ووزّع الأسئلة عليها من أولها لآخرها: كل سؤال فكرة مختلفة.
- نفس المصطلح ما يبقاش إجابة لسؤالين، والمقارنة بين نفس الاتنين تيجي مرة واحدة بس في الامتحان كله (اختيار أو مقالي أو صح وخطأ).
- لو أفكار الدرس قليلة: اسأل عن مثال أو سبب أو استخدام أو خطوة مكتوبة في المذكرة، مش عن نفس التعريف بكلام تاني.
- مفيش سؤال بيكشف إجابة سؤال تاني، ولا سؤال ينفع له إجابتين.
## الصياغة (نظام ملفات المستر)
- المذكرة فيها كلام بالعامية: خد منها المعلومة، واكتب السؤال والاختيارات والإجابة بالفصحى (مثلًا "بيلزق في الملفات" تبقى "يلتصق بالملفات"). العامية في الشرح بس.
- كل سؤال ليه شرح، حتى المقالي. وكل اختيار من متعدد ليه 4 اختيارات، حتى mcq_judgment (صح مع سبب، وخطأ مع سبب).
- سؤال قصير ومباشر، جملة واحدة، بالفصحى البسيطة، زي الأمثلة المعتمدة بالظبط. ممنوع الحشو زي "أي من الأمثلة التالية يعد تطبيقًا مباشرًا لمبدأ" أو "النتيجة الرياضية البرمجية" أو "احكم على العبارة التالية".
- صيغ معتمدة: "… يُسمى:"، "يُقصد بـ …:"، "أي مما يلي يُعد مثالًا على …؟"، "ما المصطلح الذي يعبر عن …؟"، "ما الفرق بين … و …؟"، "علّل: …"، "قارن بين … و … من حيث …"، "اذكر …"، "عرّف …".
- أي سؤال ناتج كود نصه: "ما النتيجة المتوقعة للكود التالي؟"، واكتشاف الخطأ: "ما الخطأ في الكود التالي؟". وسؤال mcq_judgment هو العبارة نفسها بين «» بس.
- الإجابة ما تكونش مكتوبة في نص السؤال، والسؤال ما يبقاش بديهي (زي "ما أول خطوة عند استدعاء الدالة؟" وإجابته "استدعاء الدالة").
- عبارة الصح والخطأ جملة خبرية واحدة فيها معلومة واحدة.
- code_output_written بيتصحح بالحرف: السؤال يحدد الشكل بالظبط (مثلًا: "اكتب الناتج في 4 خانات").
- الشرح يقول السبب نفسه، مش يعيد الإجابة. ومن غير أخطاء إملائية.`;
const REVIEW = `إنت مراجع امتحانات دقيق جدًا. هتاخد امتحان مكتوب على المذكرة اللي تحت، وترجّعه كله بعد التصليح بنفس شكل JSON.
لكل سؤال: حلّه بنفسك من الأول من غير ما تبص على الإجابة المكتوبة (الحساب والكود خطوة خطوة)، وبعدين قارن. صلّح أي إجابة أو شرح غلط، وأي حاجة مخالفة للقواعد اللي تحت. السؤال المكرر أو الضعيف أو صياغته مش بنظام المستر أو اللي من بره المذكرة شيله واكتب مكانه سؤال أحسن من نفس النوع على فكرة لسه ما اتسألتش. السؤال السليم سيبه زي ما هو. حافظ على نفس عدد كل نوع.

`;
const PLAN = `إنت مخطط امتحانات. شغلك التخطيط بس: ما تكتبش أسئلة. اقرا المذكرة اللي تحت من أولها لآخرها وطلّع منها قائمة الأفكار اللي ينفع يتسأل عنها.
- كل فكرة معلومة واحدة مختلفة: تعريف، خطوة، سبب، استخدام، فرق، قاعدة، مثال، خطأ شائع، كود أو حساب.
- غطّي كل أجزاء المذكرة بالترتيب، والأهم فالأهم.
- المصطلح الواحد ييجي تعريفه مرة واحدة بس. ممنوع تعيد نفس الفكرة بكلام تاني عشان تكمّل العدد: لو الدرس صغير، القائمة القصيرة هي الصح.
- point: اسم الفكرة في كلمتين لأربع كلمات يوضح المطلوب منها (زي "وظيفة append"، "الفرق بين النص والقائمة").
- source: الجملة اللي فيها الفكرة، منسوخة بالحرف من المذكرة.`;
const SOLVE = `إنت طالب متفوق بتحل امتحان على المذكرة اللي تحت. الإجابات المكتوبة مش معاك. حل كل سؤال من الأول بنفسك، والحساب والكود خطوة خطوة.
- n: رقم السؤال.
- answer: في الاختيار وصح وخطأ حرف الإجابة بس (أ أو ب أو ج أو د). في السؤال اللي من غير اختيارات: الناتج نفسه بس، زي ما بيتطبع.
- لو مفيش اختيار صح، أو فيه أكتر من اختيار صح، أو السؤال ناقص: answer = "؟".`;
const isSec1 = (grade: string) => /الأول الثانوي/.test(grade);

const SCHEMA = {
  type: "OBJECT",
  properties: {
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: [...MCQ_TYPES, ...WRITTEN_TYPES] },
          level: { type: "STRING", enum: ["تذكر", "فهم", "تطبيق"] },
          point: { type: "STRING", description: "الفكرة اللي السؤال بيختبرها، في كلمتين أو تلاتة" },
          source: { type: "STRING", description: "الجملة اللي بتثبت الإجابة، منسوخة بالحرف من المذكرة" },
          question: { type: "STRING" },
          code: { type: "STRING" },
          options: { type: "ARRAY", items: { type: "STRING" } },
          answer: { type: "STRING", description: "حرف الإجابة الصحيحة أ/ب/ج/د لأسئلة الاختيار، وفاضي للمقالي" },
          answer_text: { type: "STRING", description: "الإجابة النموذجية للمقالي والكود المكتوب، وفاضي للاختيار" },
          explanation: { type: "STRING" },
        },
        required: ["type", "level", "point", "source", "question", "answer", "answer_text", "explanation"],
      },
    },
  },
  required: ["questions"],
};

const STR = { type: "STRING" };
const list = (name: string, properties: Record<string, unknown>) => ({
  type: "OBJECT", required: [name],
  properties: { [name]: { type: "ARRAY", items: { type: "OBJECT", properties, required: Object.keys(properties) } } },
});
const PLAN_SCHEMA = list("points", { point: STR, source: STR });
const SOLVE_SCHEMA = list("answers", { n: { type: "INTEGER" }, answer: STR });

// الموديل ساعات بيزود مسافة أول كل سطر بعد الأول، وده بيكسر كود بايثون
export function fixIndent(code: string): string {
  const [first, ...rest] = code.split("\n").map((l) => l.trimEnd());
  const shifted = rest.length > 0 && !/^\s/.test(first) && rest.every((l) => !l || l.startsWith(" ")) && rest.some((l) => /^ \S/.test(l));
  return [first, ...(shifted ? rest.map((l) => l.slice(1)) : rest)].join("\n");
}
// بنحوّل رد Gemini لصفوف جاهزة لجدول quiz_questions، ونرمي أي سؤال شكله غلط
export const dropped: string[] = [];   // للسجل: أنواع الأسئلة اللي اترمت
export function toRows(raw: unknown): any[] {
  const list = (raw as any)?.questions;
  if (!Array.isArray(list)) return [];
  const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const out: any[] = [];
  dropped.length = 0;
  for (const q of list) {
    const type = s(q?.type, 40), question = s(q?.question, 1000), explanation = s(q?.explanation, 1500);
    const base = { qtype: type, level: s(q?.level, 20), question, code: fixIndent(s(q?.code, 3000)), explanation, point: s(q?.point, 200), source: s(q?.source, 600) };
    if (question.length < 2) continue;
    if (/;|^\s*def .*:[ \t]*\S/m.test(base.code)) { dropped.push(type + ":code"); continue; }   // كود متلخبط في سطر واحد: ناتجه بيبقى غير الإجابة
    if (MCQ_TYPES.includes(type)) {
      const options = Array.isArray(q.options) ? q.options.map((o: unknown) => s(o, 500).replace(/^(هـ|[أبجدو])[\)\-.:]\s*/, "")).filter(Boolean) : [];
      const ans = s(q.answer, 500).replace(/^(هـ|[أبجدو])[\)\-.:]\s+.*/, "$1");
      let correct = LETTERS.indexOf(ans) >= 0 ? LETTERS.indexOf(ans) : LETTERS.indexOf(ans.charAt(0));
      if (ans.length > 1 && options.includes(ans)) correct = options.indexOf(ans);   // الإجابة جت بنص الاختيار مش بحرفه
      if (type === "true_false") { // اختياراته ثابتة؛ الإجابة ممكن تيجي أ/ب أو صح/خطأ
        const a = s(q.answer || q.answer_text, 20).replace(/[.\s]/g, "").toLowerCase();
        const tfc = ["أ", "صح", "صحيح", "true"].includes(a) || a.startsWith("أ") ? 0 : ["ب", "خطأ", "خطا", "غلط", "false"].includes(a) || a.startsWith("ب") || a.startsWith("خط") ? 1 : -1;
        if (tfc < 0) { dropped.push(type); continue; }
        out.push({ ...base, kind: "mcq", options: ["صح", "خطأ"], correct: tfc, answer_text: "" });
        continue;
      }
      if (options.length < 2 || options.length > 6 || correct < 0 || correct >= options.length || new Set(options.map((o: string) => o.replace(/\s+/g, " "))).size < options.length) { dropped.push(type); continue; }
      // الموديل بيميل لـ ب و ج، فبنلخبط المكان هنا (إلا لو اختيار بيتكلم عن اللي قبله)
      if (!options.some((o: string) => /ما سبق|مما سبق|(^|\s)[أبجد] و ?[أبجد](\s|$)/.test(o))) {
        const right = options[correct];
        for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
        correct = options.indexOf(right);
      }
      out.push({ ...base, kind: "mcq", options, correct, answer_text: "" });
    } else if (WRITTEN_TYPES.includes(type)) {
      const answer_text = s(q.answer_text || q.answer, 1500);
      if (!answer_text) { dropped.push(type); continue; }
      out.push({ ...base, kind: "written", options: null, correct: null, answer_text });
    } else dropped.push(type || "?");
  }
  return out;
}

// ---- فحص بالكود: التكرار، والكلام اللي مش من المنهج ----
const norm = (t: string) => t.toLowerCase().normalize("NFKC").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
const words = (t: string) => norm(t).match(/[a-z]{2,}|[\u0621-\u064A]{3,}/g) ?? [];
const stem = (w: string) => { const x = w.replace(/^(وال|بال|كال|فال|لل|ال|ل(?=.{4}))/, ""); return x.length >= 3 ? x : w; };
// نسبة كلام النص الموجود في المذكرة (من غير مسافات، لأن حروف المذكرة ساعات متقطعة)
const inMemo = (t: string, memo: string) => { const w = words(t); return w.length ? w.filter((x) => memo.includes(stem(x))).length / w.length : 1; };
const same = (a: string, b: string) => {
  const x = new Set(words(a).map(stem)), y = new Set(words(b).map(stem));
  let both = 0; for (const w of x) if (y.has(w)) both++;
  return x.size > 0 && both / Math.max(1, new Set([...x, ...y]).size) >= 0.6;
};
// السؤال مع إجابته من غير كلام الصيغة الثابتة: لو معظم كلام واحد جوه التاني يبقوا نفس المعلومة
const FILLER = new Set("اكتب المصطلح العلمي التاليه التالي ماذا تعني يعني تسمي يسمي يقصد المقصود الذي التي علي هذه تستخدم يستخدم وظيفه الكلمه المفتاحيه لغه بايثون python برنامج عرف اذكر صحيحه خاطئه".split(" ").map((w) => stem(norm(w))));
const fact = (q: any, answer: string) => new Set(words(q.question + " " + answer).map(stem).filter((w) => !FILLER.has(w)));
const within = (a: Set<string>, b: Set<string>) => { let both = 0; for (const w of a) if (b.has(w)) both++; const n = Math.min(a.size, b.size); return n >= 2 && both / n >= 0.75; };
const SLANG = /(^|[\s(«])(بي(?!ن([\s:،.]|$)|ان|ئ|ت|ع|كسل)[\u0621-\u064A]{3,}|بتست[\u0621-\u064A]+|[بو]تطلع|اللي|من غير(?= (?!ال))|عشان|مش|لوحده|لوحدها|فلوس)(?=$|[\s،.:)»؟])/;
// بيرجّع سبب المشكلة في كل سؤال، أو "" لو سليم
export function flaws(rows: any[], body: string): string[] {
  const memo = norm(body).replace(/\s+/g, "");
  const seen: any[] = [];
  return rows.map((q) => {
    const calc = /code|calculation/.test(q.qtype) || !!q.code;
    const answer = /true_false|judgment/.test(q.qtype) ? "" : q.kind === "mcq" ? q.options[q.correct] : q.answer_text;
    const term = answer.replace(/\([^)]*\)/g, "");   // المصطلح من غير الإنجليزي اللي بين قوسين
    const foreign = calc ? undefined : (q.options ?? []).find((o: string) => (norm(o).match(/[a-z]{3,}/g) ?? []).some((w) => !memo.includes(w)));
    const f = fact(q, answer);
    const twin = seen.find((p) => (!calc && !p.calc && within(f, p.f)) || (q.point && same(p.point, q.point)) || (!q.code && !p.code && same(p.question, q.question)) || (!calc && !p.calc && words(term).length > 0 && same(p.term, term)));
    if (twin) return `مكرر مع: ${twin.question}`;
    if (SLANG.test([q.question, ...(q.options ?? []), calc ? "" : q.answer_text].join(" "))) return "صياغة عامية، اكتبها بالفصحى";
    const asked = words(q.question).map(stem), inQuestion = (o: string) => { const w = words(o).map(stem).filter((x) => !FILLER.has(x)); return w.length > 1 && w.every((x) => asked.includes(x)); };
    if (!calc && q.kind === "mcq" && answer && inQuestion(answer) && q.options.filter(inQuestion).length === 1) return "الإجابة مكتوبة في السؤال";
    if (!q.explanation) return "من غير شرح";
    if (q.kind === "mcq" && q.qtype !== "true_false" && q.options.length !== 4) return "الاختيارات مش 4";
    if (foreign) return `اختيار مش من المنهج: ${foreign}`;
    if (!q.source || inMemo(q.source, memo) < 0.8) return "الجملة اللي بتثبته مش في المذكرة";
    seen.push({ ...q, term, calc, f });
    return "";
  });
}
// السليم الأول (حتى لو توزيع الأنواع اتغير سؤال أو اتنين)، والمشكوك فيه بس لحد floor، والمكرر عمره ما بيدخل
export function pick(rows: any[], body: string, want: { tf: number; written: number; mcq: number }, floor = want.tf + want.written + want.mcq): any[] {
  const bad = flaws(rows, body);
  const kind = (q: any) => (q.qtype === "true_false" ? "tf" : q.kind) as keyof typeof want;
  const total = want.tf + want.written + want.mcq, left = { ...want }, chosen = new Set<number>();
  for (const clean of [true, false]) for (const inShare of [true, false]) rows.forEach((q, i) => {
    if (chosen.size < (clean ? total : floor) && !chosen.has(i) && !bad[i] === clean && !bad[i].startsWith("مكرر") && (!inShare || left[kind(q)] > 0)) { left[kind(q)]--; chosen.add(i); }
  });
  return rows.filter((_, i) => chosen.has(i));
}

// 5 صح أو خطأ + 7 مقالي + 8 اختيار لكل 20 (توزيع المستر)
const split = (n: number) => { const tf = Math.round(n / 4), written = Math.round(n * 0.35); return { tf, written, mcq: n - tf - written }; };

// خطة المخطط بعد التنضيف: من غير أفكار مكررة ولا أفكار مش من المذكرة
export function cleanPlan(raw: unknown, body: string): { point: string; source: string }[] {
  const memo = norm(body).replace(/\s+/g, ""), out: { point: string; source: string }[] = [];
  for (const p of Array.isArray((raw as any)?.points) ? (raw as any).points : []) {
    const point = String(p?.point ?? "").trim().slice(0, 120), source = String(p?.source ?? "").trim().slice(0, 400);
    if (point && source && inMemo(source, memo) >= 0.8 && !out.some((o) => same(o.point, point))) out.push({ point, source });
  }
  return out;
}

// الأسئلة اللي ليها إجابة واحدة تتقارن أوتوماتيك
const solvable = (q: any) => q.kind === "mcq" || q.qtype === "code_output_written";
export const examSheet = (rows: any[]) => rows.map((q, i) => (solvable(q)
  ? `${i + 1}. ${q.question}${q.code ? "\n" + q.code : ""}${(q.options ?? []).map((o: string, k: number) => `\n${LETTERS[k]}) ${o}`).join("")}` : "")).filter(Boolean).join("\n\n");
// أرقام الأسئلة اللي حل الطالب طلع فيها غير الإجابة المكتوبة. السؤال اللي ما اتحلش بيتساب
export function disagree(rows: any[], raw: unknown): number[] {
  const flat = (t: string) => norm(t).replace(/[\s"'`]/g, "");
  const answers = Array.isArray((raw as any)?.answers) ? (raw as any).answers : [];
  return rows.map((q, i) => {
    const a = String(answers.find((x: any) => Number(x?.n) === i + 1)?.answer ?? "").trim();
    if (!a || !solvable(q)) return -1;
    if (q.kind === "written") return flat(a) === flat(q.answer_text) ? -1 : i;
    const at = q.options.indexOf(a);
    return (at >= 0 ? at : LETTERS.indexOf(a.charAt(0))) === q.correct ? -1 : i;
  }).filter((i) => i >= 0);
}

async function callGemini(payload: string, budget = 110_000): Promise<Response | null> {
  let r: Response | null = null;
  const end = Date.now() + budget;   // الوقت للمحاولات كلها، مش لكل واحدة
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((ok) => setTimeout(ok, 2000 * attempt));
    if (end - Date.now() < 5000) break;
    try {
      r = await fetch(`${GEMINI}/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
        signal: AbortSignal.timeout(end - Date.now()),
        body: payload,
      });
    } catch (e) {
      console.error("quizgen fetch", e);
      r = null;
    }
    if (r && r.status !== 500 && r.status !== 503) break;
  }
  return r;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "method" }, 405);

  // الأدمن بس: بنسأل قاعدة البيانات is_admin() بتوكن المستخدم نفسه
  const auth = req.headers.get("authorization") ?? "";
  const admin = await fetch(`${DB}/rest/v1/rpc/is_admin`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: auth, "Content-Type": "application/json" },
    body: "{}",
  }).then((r) => (r.ok ? r.json() : false)).catch(() => false);
  if (admin !== true) return reply({ error: "forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  const id = String(body?.curriculum_id ?? "");
  const count = Math.min(30, Math.max(5, Math.round(Number(body?.count) || 20)));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "bad_request" }, 400);
  const rows = await fetch(`${DB}/rest/v1/curriculum?id=eq.${id}&select=title,unit,grade,body`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  const lesson = rows[0];
  if (!lesson) return reply({ error: "not_found" }, 404);

  if (body?.mode === "desc") {
    const r = await callGemini(JSON.stringify({
      systemInstruction: { parts: [{ text: "# المذكرة (الدرس)\n" + lesson.body }] },
      contents: [{ role: "user", parts: [{ text: `اكتب وصف قصير لحصة "${lesson.title}" يظهر للطالب تحت اسم الحصة: جملتين بالعامية المصرية بأسلوب المذكرة، يقول الطالب هيتعلم إيه فيها، من غير إيموجي، وأقل من 250 حرف.` }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: { type: "OBJECT", properties: { description: { type: "STRING" } }, required: ["description"] }, maxOutputTokens: 1000, thinkingConfig: { thinkingLevel: "LOW" } },
    }));
    if (!r || [429, 500, 503].includes(r.status)) return reply({ error: "busy" }, 429);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return reply({ error: r.status === 401 || r.status === 403 ? "not_configured" : "failed" }, 502);
    let desc = "";
    try { desc = String(JSON.parse((d.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("")).description ?? "").trim(); } catch { /* رد مقطوع */ }
    if (!desc) return reply({ error: "empty" }, 502);
    return reply({ description: desc.slice(0, 600), title: lesson.title });
  }

  const sec1 = isSec1(lesson.grade);
  const old = await fetch(`${DB}/rest/v1/quiz_questions?select=question,lessons!inner(curriculum_id)&lessons.curriculum_id=eq.${id}&limit=60`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  const avoid = old.length ? "\n\nالأسئلة دي محفوظة على نفس الدرس، ما تكررش فكرتها:\n" + old.map((q: any) => "- " + String(q.question).slice(0, 200)).join("\n") : "";
  const text = `درس "${lesson.title}" (الوحدة ${lesson.unit} — ${lesson.grade})`, memo = "\n\n# المذكرة (الدرس)\n" + lesson.body;
  const started = Date.now(), left = (until: number) => until - (Date.now() - started);   // الدالة آخرها 150 ثانية
  const step = async (name: string, system: string, user: string, schema: unknown, thinkingLevel: string, budget: number) => {
    const r = budget < 8000 ? null : await callGemini(JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, maxOutputTokens: 40000, thinkingConfig: { thinkingLevel } },
    }), budget);
    const d = await r?.json().catch(() => null);
    let out: any = null;
    try { out = JSON.parse((d?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("")); } catch { /* رد مقطوع */ }
    console.log("quizgen", name, r?.status ?? "no answer", d?.error?.message ?? d?.candidates?.[0]?.finishReason ?? "", Math.round((Date.now() - started) / 1000) + "s");
    return { status: r?.status ?? 503, out: r?.ok ? out : null };
  };

  // 1) المخطط: عدد الأسئلة على قد أفكار الدرس (لو فشل بنكمل من غير خطة)
  const planned = await step("plan", PLAN + memo, `طلّع أفكار ${text}. الدرس الكبير يطلع منه ${count + 7} فكرة (ده الحد الأقصى)، والصغير أقل. عدّي على كل فقرة ومثال وكود وجدول في المذكرة قبل ما تقفل القائمة.` + avoid, PLAN_SCHEMA, "MEDIUM", 25_000);
  const points = cleanPlan(planned.out, lesson.body);
  const hasPlan = points.length >= 5, floor = Math.min(count, Math.max(5, Math.round(count * 0.75)));
  const all = hasPlan ? Math.min(count + 7, Math.max(floor, points.length)) : count + 7;   // زيادة عشان نستبعد الضعيف
  const want = split(Math.min(count, all)), more = split(all), codeMin = Math.max(1, Math.round(all / 5));

  // 2) الكاتب
  const ask = `اكتب ${all} سؤال بالظبط على ${text}:
${more.mcq} سؤال اختيار من متعدد (نوّع بين أنواع mcq_*) + ${more.tf} سؤال صح أو خطأ (true_false) + ${more.written} سؤال مقالي/كود مكتوب (short_* و code_output_written)، ${sec1
    ? `ومنهم ${codeMin} أسئلة حساب على الأقل (mcq_calculation أو code_output_written) لو الدرس فيه أرقام أو دوائر منطقية. لو مفيهوش، ما تستخدمش النوعين دول.`
    : `ومنهم ${codeMin} أسئلة كود على الأقل لو الدرس فيه برمجة.`}` + avoid
    + (hasPlan ? "\n\n# خطة الامتحان\nسؤال واحد لكل فكرة، وانسخ اسم الفكرة في point:\n" + points.map((p, i) => `${i + 1}. ${p.point} ← ${p.source}`).join("\n") : "");
  const rules = (sec1 ? SEC1 : PREP3) + QUALITY + memo;
  const draft = await step("write", rules, ask, SCHEMA, "MEDIUM", left(95_000));
  if ([429, 500, 503].includes(draft.status)) return reply({ error: "busy" }, 429);
  if (draft.status >= 400) return reply({ error: draft.status === 401 || draft.status === 403 ? "not_configured" : "failed" }, 502);
  let questions = toRows(draft.out);
  console.log("quizgen points", points.length, "asked", all, "kept", questions.length, "dropped", dropped.join(","));
  if (!questions.length) return reply({ error: "empty" }, 502);

  // 3) المراجع: بيصلّح، ولو فشل بنكمل بنسخة الكاتب
  const notes = flaws(questions, lesson.body).map((f, i) => (f ? `- ${questions[i].question} ← ${f}` : "")).filter(Boolean).join("\n");
  const fixed = toRows((await step("review", REVIEW + rules, ask + "\n\n# الامتحان المطلوب مراجعته\n" + JSON.stringify(draft.out) + (notes ? "\n\n# مشاكل لقاها الفحص الآلي، لازم تتصلّح\n" + notes : ""), SCHEMA, "MEDIUM", left(125_000))).out);
  const reviewed = fixed.length >= Math.min(want.tf + want.written + want.mcq, questions.length);
  if (reviewed) questions = fixed;

  // 4) اللي بيحل: أي سؤال حله طلع مختلف بيتشال
  const solved = (await step("solve", SOLVE + memo, "# الامتحان\n" + examSheet(questions), SOLVE_SCHEMA, "MEDIUM", left(143_000))).out;
  const checked = Array.isArray(solved?.answers) && solved.answers.length > 0;
  const wrong = disagree(questions, solved);
  if (wrong.length) console.log("quizgen disagree", wrong.map((i) => questions[i].question).join(" ; "));
  questions = pick(questions.filter((_, i) => !wrong.includes(i)), lesson.body, want, Math.min(floor, want.tf + want.written + want.mcq));
  console.log("quizgen final", questions.length, "reviewed", reviewed, "checked", checked, "flaws", flaws(questions, lesson.body).filter(Boolean).join(" ; "));
  if (!questions.length) return reply({ error: "empty" }, 502);
  questions = questions.map(({ point: _p, source: _s, ...q }) => q);   // للفحص بس، مش بيتحفظوا
  return reply({ questions, reviewed, checked, title: lesson.title });
});
