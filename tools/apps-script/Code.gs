//=====================================================
// MH AI Academy — Mail Relay (Google Apps Script)  v10 (رسايل الطالب بالتصميم المعدني: صورة متحركة من public/assets/mail)
// Owner: Mohamed Hany
// قاعدة البيانات (Supabase) تبعت "حدث" لهنا، والسكربت يبعت الإيميلات.
// الإعدادات السرية في: Project Settings ← Script properties (مش في الكود):
//   WEBHOOK_SECRET = نفس mail_secret اللي في Supabase
//   SUPABASE_URL   = https://ikqgcciuiavelvztgkpg.supabase.co
//   SERVICE_KEY    = مفتاح Secret (sb_secret_...) — لإرفاق ملفات الـ PDF بالإيميل
//   ADMIN_EMAIL    = (اختياري) الافتراضي midoaboeita235@gmail.com
//=====================================================

const DEFAULT_ADMIN = "midoaboeita235@gmail.com";
const BRAND = "MH AI Academy";
const MAIL_IMAGES = "https://mh-ai-academy.vercel.app/assets/mail/";
const MAX_ATTACH_BYTES = 20 * 1024 * 1024;
const METHOD = { instapay: "إنستا باي", wepay: "WE Pay" };

function prop_(k, d) { return PropertiesService.getScriptProperties().getProperty(k) || d || ""; }
function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return json_({ status: "success", message: "MH AI Academy Mail API Running v10" }); }

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents || "{}");
    if (!prop_("WEBHOOK_SECRET") || d.secret !== prop_("WEBHOOK_SECRET")) throw new Error("unauthorized");
    const h = HANDLERS[d.event];
    if (!h) throw new Error("unknown event: " + d.event);
    h(d);
    return json_({ status: "success" });
  } catch (err) {
    console.error(err);
    return json_({ status: "error", message: String(err) });
  }
}

//-----------------------------------------------------
// التصميم: هيدر بلون العلامة + كارت + شريط حالة ملوّن + زرار
//-----------------------------------------------------
const TONE = {
  success: { c: "#16a34a", bg: "#ecfdf5", icon: "✅" },
  info:    { c: "#0b3fd1", bg: "#eff6ff", icon: "ℹ️" },
  warn:    { c: "#d97706", bg: "#fffbeb", icon: "⏳" },
  danger:  { c: "#dc2626", bg: "#fef2f2", icon: "⚠️" }
};
function layout_(tone, title, intro, bodyHtml, buttons) {
  const t = TONE[tone] || TONE.info;
  const btns = (buttons || []).map(function (b) {
    return "<a href='" + esc_(b.href) + "' style='display:inline-block;margin:6px 4px;background:" + (b.color || t.c) + ";color:#ffffff;padding:13px 26px;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px'>" + esc_(b.label) + "</a>";
  }).join("");
  return "<!doctype html><html dir='rtl' lang='ar'><body style='margin:0;padding:0;background:#eef2f7'>" +
    "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#eef2f7;padding:24px 10px'><tr><td align='center'>" +
    "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Cairo,Tahoma,Arial,sans-serif;color:#0f172a;box-shadow:0 6px 24px rgba(15,23,42,.10)'>" +
    // الهيدر
    "<tr><td style='background:#0b1b3f;background-image:linear-gradient(135deg,#0b1b3f 0%,#1d3a9e 60%,#6d5df6 100%);padding:26px 28px;text-align:right'>" +
      "<div style='font-size:13px;color:#9db4ff;letter-spacing:.5px'>MH AI ACADEMY</div>" +
      "<div style='font-size:22px;font-weight:800;color:#ffffff;margin-top:4px'>أكاديمية MH للذكاء الاصطناعي</div></td></tr>" +
    // شريط الحالة
    "<tr><td style='background:" + t.bg + ";border-bottom:3px solid " + t.c + ";padding:18px 28px;text-align:right'>" +
      "<span style='font-size:26px;vertical-align:middle'>" + t.icon + "</span> " +
      "<span style='font-size:20px;font-weight:800;color:" + t.c + ";vertical-align:middle'>" + esc_(title) + "</span></td></tr>" +
    // المحتوى
    "<tr><td style='padding:26px 28px;font-size:16px;line-height:1.95;text-align:right'>" +
      (intro ? "<p style='margin:0 0 16px'>" + intro + "</p>" : "") + bodyHtml +
      (btns ? "<div style='text-align:center;margin:26px 0 6px'>" + btns + "</div>" : "") + "</td></tr>" +
    // الفوتر
    "<tr><td style='background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:12.5px;color:#64748b'>" +
      "MH AI Academy — إعداد المهندس / محمد هاني<br>لو محتاج مساعدة ردّ على الرسالة دي مباشرة.</td></tr>" +
    "</table></td></tr></table></body></html>";
}
// قالب الطالب: كارت أبيض هادي من غير هيدر غامق ولا رموز، مختلف عن القالب اللي Gmail علّم عليه سبام
function student_(image, title, intro, bodyHtml, buttons) {
  const btns = (buttons || []).map(function (b) {
    return "<p style='margin:28px 0 0'><a href='" + esc_(b.href) + "' style='display:block;text-align:center;background:#eef1f7;color:#0b0e16;padding:15px;border-radius:10px;text-decoration:none;font-size:16px;font-weight:bold'>" + esc_(b.label) + "</a></p>";
  }).join("");
  return "<div dir='rtl' style='background:#08090f;font-family:Segoe UI,Tahoma,Arial,sans-serif'>" +
    "<div style='max-width:480px;margin:0 auto;background:#08090f;color:#b4bccb;font-size:16px;line-height:1.9;text-align:right'>" +
    "<img src='" + MAIL_IMAGES + image + ".gif' width='480' alt='" + BRAND + "' style='display:block;width:100%;height:auto;border:0;color:#eef1f7;text-align:center'>" +
    "<div style='padding:14px 28px 36px'>" +
    "<h2 style='margin:0 0 8px;font-size:26px;line-height:1.5;font-weight:600;color:#eef1f7'>" + esc_(title) + "</h2>" +
    "<p style='margin:0 0 12px'>" + intro + "</p>" + bodyHtml.replace("📎 ", "") + btns +
    "<p style='margin:30px 0 0;font-size:13px;line-height:1.8;color:#8b95a9'>م. محمد هاني<br>لو عندك سؤال، ردّ على الرسالة دي وهرد عليك.</p></div></div></div>";
}
// نفس rows_ و note_ و big_ على الخلفية الغامقة لرسايل الطالب
function sRows_(pairs) {
  const td = "padding:13px 0;border-top:1px solid #1d2230;vertical-align:top;";
  return "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:16px 0'>" + pairs.filter(function (p) { return p && p[1]; }).map(function (p) {
    return "<tr><td style='" + td + "width:34%;color:#8b95a9;font-size:14px'>" + esc_(p[0]) + "</td><td style='" + td + "color:#eef1f7;font-weight:600'>" + esc_(p[1]) + "</td></tr>";
  }).join("") + "</table>";
}
const SOFT = { success: "#8fd6a8", warn: "#f0c674", danger: "#ff9aa8" };
function sNote_(label, text, tone) {
  return "<div style='background:#12151f;border-radius:10px;padding:14px 18px;margin:16px 0'><strong style='color:" + SOFT[tone] + "'>" + esc_(label) + "</strong><br>" + esc_(text) + "</div>";
}
function sBig_(label, value) {
  return "<div style='margin:18px 0'><div style='color:#8b95a9;font-size:14px'>" + esc_(label) + "</div><div style='font-size:32px;line-height:1.4;font-weight:600;color:#eef1f7'><span dir='ltr'>" + esc_(value) + "</span></div></div>";
}
// جدول تفاصيل منسّق
function rows_(pairs) {
  const tr = pairs.filter(function (p) { return p && p[1] !== undefined && p[1] !== null && p[1] !== ""; }).map(function (p, i) {
    return "<tr style='background:" + (i % 2 ? "#f8fafc" : "#ffffff") + "'><td style='padding:10px 14px;color:#475569;width:38%;border-bottom:1px solid #e2e8f0'>" + esc_(p[0]) +
      "</td><td style='padding:10px 14px;font-weight:700;border-bottom:1px solid #e2e8f0'>" + esc_(p[1]) + "</td></tr>";
  }).join("");
  return "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;overflow:hidden;margin:12px 0'>" + tr + "</table>";
}
function note_(label, text, tone) {
  const t = TONE[tone] || TONE.info;
  return "<div style='background:" + t.bg + ";border-right:4px solid " + t.c + ";padding:12px 16px;border-radius:8px;margin:14px 0'><strong style='color:" + t.c + "'>" + esc_(label) + "</strong><br>" + esc_(text) + "</div>";
}
function big_(label, value, tone) {
  const t = TONE[tone] || TONE.info;
  return "<div style='text-align:center;background:" + t.bg + ";border:1px dashed " + t.c + ";border-radius:12px;padding:16px;margin:16px 0'><div style='color:#475569;font-size:14px'>" + esc_(label) + "</div><div style='font-size:26px;font-weight:800;color:" + t.c + "'>" + esc_(value) + "</div></div>";
}

// نسخة نص عادي من الرسالة: الرسالة اللي فيها HTML بس بتتشك فيها فلاتر السبام
function text_(html) {
  return html.replace(/<a [^>]*href='([^']*)'[^>]*>(.*?)<\/a>/g, "\n$2: $1\n").replace(/<br>|<\/(p|div|tr|h2)>/g, "\n").replace(/<\/td>/g, " ").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
function send_(to, subject, html, attachments) {
  if (!to) return;
  const admin = prop_("ADMIN_EMAIL", DEFAULT_ADMIN), body = text_(html);
  const o = { htmlBody: html, name: BRAND, replyTo: admin };
  if (attachments && attachments.length) o.attachments = attachments;
  if (to === admin) return MailApp.sendEmail(to, subject, body, o);
  // الطالب من GmailApp: رسايل MailApp الآلية كانت بتنزل سبام. GmailApp بيبوّظ الإيموجي فبنكتبه كود HTML
  o.htmlBody = html.replace(/[\u{10000}-\u{10FFFF}]/gu, function (c) { return "&#" + c.codePointAt(0) + ";"; });
  GmailApp.sendEmail(to, subject, body, o);
}
function toAdmin_(subject, html) { send_(prop_("ADMIN_EMAIL", DEFAULT_ADMIN), subject, html); }
function wa_(phone) { return "https://wa.me/2" + String(phone || "").replace(/\D/g, ""); }
function adminLink_(d) { return (d.site_url || "") + "/admin.html"; }
function lessonsLink_(d) { return (d.site_url || "") + "/lessons.html"; }
function fmtDate_(iso) { return Utilities.formatDate(new Date(iso), "Africa/Cairo", "dd/MM/yyyy"); }
function itemsText_(items) { return (items || []).map(function (i) { return (i.kind === "lesson" ? "حصة: " : "ملف: ") + i.title; }).join(" + "); }
function studentRows_(s) { return [["الطالب", s.name], ["الصف", s.grade], ["رقم الطالب", s.phone], ["رقم ولي الأمر", s.parent_phone], ["الإيميل", s.email]]; }

// تنزيل PDF من التخزين الخاص (بمفتاح السيرفر المحفوظ في Script properties)
function fetchPdf_(path, title) {
  const base = prop_("SUPABASE_URL"), key = prop_("SERVICE_KEY");
  if (!base || !key) return null;
  const url = base + "/storage/v1/object/pdfs/" + String(path).split("/").map(encodeURIComponent).join("/");
  // مفتاح Secret الجديد (sb_secret_...) يتبعت في apikey بس. المفتاح القديم (JWT) يتبعت في الاتنين.
  const headers = key.indexOf("sb_") === 0 ? { apikey: key } : { Authorization: "Bearer " + key, apikey: key };
  const r = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { console.error("pdf fetch failed", r.getResponseCode(), path); return null; }
  const blob = r.getBlob();
  if (blob.getBytes().length > MAX_ATTACH_BYTES) return null;
  return blob.setName(String(title || "file").replace(/[\\/:*?"<>|]/g, " ") + ".pdf");
}

//-----------------------------------------------------
// الأحداث
//-----------------------------------------------------
const HANDLERS = {

  // تسجيل من الصفحة العامة → إيميل للأدمن + ترحيب للطالب لو كتب إيميل
  registration: function (d) {
    const r = d.registration;
    toAdmin_("📩 تسجيل طالب جديد - " + r.name, layout_("info", "تسجيل طالب جديد", "وصل تسجيل جديد من صفحة التسجيل:",
      rows_([["الاسم", r.name], ["الصف", r.grade], ["رقم الطالب", r.phone], ["رقم ولي الأمر", r.parent_phone], ["الإيميل", r.email]]),
      [{ label: "واتساب الطالب", href: wa_(r.phone), color: "#25D366" }, { label: "واتساب ولي الأمر", href: wa_(r.parent_phone), color: "#128C7E" }]));
    if (r.email) send_(r.email, "بياناتك وصلت الأكاديمية", student_("logo", "بياناتك وصلت",
      "إزيك يا <strong>" + esc_(r.name) + "</strong>، سجّلنا بياناتك في <strong>" + esc_(r.grade) + "</strong>.",
      "<p>هكلمك على واتساب أحدد معاك المواعيد وأضيفك لجروب الصف.</p>",
      [{ label: "صفحة الأكاديمية", href: (d.site_url || "") + "/index.html" }]));
  },

  // حساب جديد → ترحيب للطالب + إشعار للأدمن
  signup: function (d) {
    const s = d.student;
    send_(s.email, "حسابك في الأكاديمية جاهز", student_("hero", "حسابك جاهز",
      "إزيك يا <strong>" + esc_(s.name) + "</strong>، حسابك في الأكاديمية اتفتح.",
      "<p>ادخل بالإيميل ده وكلمة المرور اللي اخترتها، وهتلاقي حصص صفك وملفاته.</p>",
      [{ label: "افتح حصصي", href: lessonsLink_(d) }]));
    toAdmin_("👤 حساب طالب جديد - " + s.name, layout_("info", "حساب طالب جديد", "طالب جديد أنشأ حساب على المنصة:",
      rows_(studentRows_(s)), [{ label: "واتساب الطالب", href: wa_(s.phone), color: "#25D366" }]));
  },

  // طلب شراء جديد → للأدمن
  order_new: function (d) {
    const s = d.student, o = d.order;
    toAdmin_("🧾 طلب دفع جديد (" + o.amount + " ج) - " + s.name, layout_("warn", "طلب دفع جديد ينتظر مراجعتك", "راجع التحويل في تطبيقك وبعدين اقبل أو ارفض من لوحة الأدمن:",
      big_("المبلغ", o.amount + " جنيه", "warn") +
      rows_([["المطلوب", itemsText_(d.items)], ["طريقة الدفع", METHOD[o.method] || o.method], ["حوّل من رقم", o.sender_phone], ["رقم العملية", o.txn], ["إيصال مرفوع", o.has_receipt ? "نعم" : "لا"]].concat(studentRows_(s))),
      [{ label: "فتح لوحة الأدمن", href: adminLink_(d) }, { label: "واتساب الطالب", href: wa_(s.phone), color: "#25D366" }]));
  },

  // الأدمن قبل الطلب → للطالب (+ الملف مرفق)
  order_approved: function (d) {
    const s = d.student, items = d.items || [];
    const files = items.filter(function (i) { return i.kind === "pdf" && i.path; });
    const atts = [];
    files.forEach(function (f) { const b = fetchPdf_(f.path, f.title); if (b) atts.push(b); });
    const missing = files.length > atts.length;
    const hasLesson = items.some(function (i) { return i.kind === "lesson"; });
    send_(s.email, "تم تفعيل طلبك - " + BRAND, student_("logo", "تم قبول طلبك وتفعيله",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، دفعك اتراجع واتفعّل اللي طلبته:",
      sRows_(items.map(function (i) { return [i.kind === "lesson" ? "حصة" : "ملف", i.title]; })) +
      (atts.length ? sNote_("📎 الملف مرفق", "الملف مرفق مع الرسالة دي، وبرضه متاح لك دايمًا من حسابك.", "success") : "") +
      (missing ? sNote_("ملحوظة", "تعذّر إرفاق الملف بالإيميل، لكنه متاح لك من صفحة الحصص في حسابك.", "warn") : "") +
      "<p>" + (hasLesson ? "تقدر تشاهد الحصة من حسابك دلوقتي." : "تقدر تفتح الملف من حسابك أي وقت.") + "</p>",
      [{ label: "الحصص والملفات", href: lessonsLink_(d) }]), atts);
  },

  order_rejected: function (d) {
    const s = d.student;
    send_(s.email, "بخصوص طلبك - " + BRAND, student_("logo", "مقدرناش نقبل طلبك",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، للأسف طلبك لـ <strong>" + esc_(itemsText_(d.items)) + "</strong> اترفض.",
      (d.order.note ? sNote_("السبب", d.order.note, "danger") : "") + "<p>تقدر تعيد المحاولة بعد المراجعة، أو تكلمنا على واتساب لو محتاج مساعدة.</p>",
      [{ label: "الحصص والملفات", href: lessonsLink_(d) }]));
  },

  // الأدمن صحّح الواجب → للطالب
  homework_graded: function (d) {
    const s = d.student, w = d.homework;
    send_(s.email, "واجبك اتصحح - " + BRAND, student_("logo", "واجبك اتصحح",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، المدرس صحّح واجب حصة <strong>" + esc_(w.lesson) + "</strong>.",
      sBig_("درجتك", w.score + " / 100") + (w.feedback ? sNote_("ملاحظة المدرس", w.feedback, "success") : ""),
      [{ label: "الحصص والملفات", href: lessonsLink_(d) }]));
  },

  // طلب اشتراك جديد → للأدمن
  sub_new: function (d) {
    const s = d.student, b = d.subscription;
    toAdmin_("⭐ طلب اشتراك جديد (" + b.amount + " ج) - " + s.name, layout_("warn", "طلب اشتراك جديد ينتظر مراجعتك", "راجع التحويل في تطبيقك وبعدين اقبل أو ارفض من لوحة الأدمن:",
      big_("المبلغ", b.amount + " جنيه", "warn") +
      rows_([["الخطة", b.plan], ["المدة", b.months + " شهر"], ["طريقة الدفع", METHOD[b.method] || b.method], ["حوّل من رقم", b.sender_phone], ["رقم العملية", b.txn], ["إيصال مرفوع", b.has_receipt ? "نعم" : "لا"]].concat(studentRows_(s))),
      [{ label: "فتح لوحة الأدمن", href: adminLink_(d) }, { label: "واتساب الطالب", href: wa_(s.phone), color: "#25D366" }]));
  },

  // اشتراك اتفعّل: قبول طلب | إضافة يدوية | تمديد
  sub_approved: function (d) {
    const s = d.student, b = d.subscription, kind = d.kind || (b ? "approved" : "granted");
    const title = kind === "extended" ? "تم تمديد اشتراكك" : kind === "granted" ? "تم تفعيل اشتراكك" : "تمت الموافقة على اشتراكك";
    const intro = kind === "approved"
      ? "أهلًا <strong>" + esc_(s.name) + "</strong>، دفعك اتراجع وتمت الموافقة على اشتراكك" + (b && b.months ? " للمدة اللي اخترتها: <strong>" + esc_(b.months) + " شهر</strong>" : "") + "."
      : kind === "extended"
        ? "أهلًا <strong>" + esc_(s.name) + "</strong>، تم تمديد اشتراكك من طرف الإدارة."
        : "أهلًا <strong>" + esc_(s.name) + "</strong>، تم تفعيل اشتراكك من طرف الإدارة.";
    send_(s.email, title + " - " + BRAND, student_("card", title, intro,
      sBig_("اشتراكك ساري حتى", fmtDate_(d.until)) +
      sRows_([["الخطة", b && b.plan], ["المدة", b && b.months ? b.months + " شهر" : ""], d.previous_until && kind === "extended" ? ["كان ينتهي في", fmtDate_(d.previous_until)] : null]) +
      "<p>تقدر دلوقتي تفتح كل المحتوى المخصص للمشتركين (حصص وملفات) طوال المدة.</p>",
      [{ label: "ادخل على الحصص", href: lessonsLink_(d) }]));
  },

  sub_rejected: function (d) {
    const s = d.student;
    send_(s.email, "بخصوص طلب اشتراكك - " + BRAND, student_("logo", "مقدرناش نقبل طلب الاشتراك",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، للأسف طلب اشتراكك اترفض.",
      (d.subscription.note ? sNote_("السبب", d.subscription.note, "danger") : "") + "<p>تقدر تعيد المحاولة أو تكلمنا على واتساب.</p>",
      [{ label: "صفحة الاشتراك", href: (d.site_url || "") + "/register.html" }]));
  },

  // الأدمن لغى الاشتراك بسبب
  sub_cancelled: function (d) {
    const s = d.student;
    send_(s.email, "بخصوص اشتراكك - " + BRAND, student_("logo", "تم إيقاف اشتراكك",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، تم إيقاف اشتراكك من طرف الإدارة.",
      (d.reason ? sNote_("السبب", d.reason, "danger") : "") + "<p>لو عندك أي استفسار أو شايف إن ده حصل بالغلط، كلمنا على واتساب أو ردّ على الرسالة دي.</p>",
      [{ label: "تواصل معنا", href: wa_(prop_("ADMIN_PHONE", "01555109204")), color: "#25D366" }]));
    toAdmin_("🚫 تم إلغاء اشتراك " + s.name, layout_("info", "تم إلغاء اشتراك طالب", "تم الإلغاء بنجاح وتم إبلاغ الطالب.",
      rows_([["السبب", d.reason || "—"], ["كان ينتهي في", d.was_until ? fmtDate_(d.was_until) : ""]].concat(studentRows_(s)))));
  },

  // قبل الانتهاء بـ 3 أيام → للأدمن وللطالب
  sub_expiring: function (d) {
    const s = d.student, days = d.days_left;
    const when = days <= 0 ? "النهاردة" : days === 1 ? "بكرة" : "بعد " + days + " أيام";
    send_(s.email, "اشتراكك هينتهي " + when + " - " + BRAND, student_("logo", "اشتراكك قرّب يخلص",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، اشتراكك هينتهي <strong>" + when + "</strong>.",
      sBig_("تاريخ الانتهاء", fmtDate_(d.until)) + "<p>جدّد اشتراكك قبل ما يخلص عشان تفضل مفتوحة لك كل الحصص والملفات من غير انقطاع.</p>",
      [{ label: "جدّد اشتراكك", href: (d.site_url || "") + "/register.html" }]));
    toAdmin_("⏳ اشتراك " + s.name + " هينتهي " + when, layout_("warn", "اشتراك قرّب ينتهي", "اشتراك الطالب ده هينتهي " + when + ":",
      big_("تاريخ الانتهاء", fmtDate_(d.until), "warn") + rows_(studentRows_(s)),
      [{ label: "واتساب الطالب", href: wa_(s.phone), color: "#25D366" }, { label: "فتح لوحة الأدمن", href: adminLink_(d) }]));
  },

  // يوم الانتهاء → للأدمن وللطالب
  sub_expired: function (d) {
    const s = d.student;
    send_(s.email, "انتهى اشتراكك - " + BRAND, student_("logo", "انتهى اشتراكك",
      "أهلًا <strong>" + esc_(s.name) + "</strong>، اشتراكك انتهى بتاريخ <strong>" + esc_(fmtDate_(d.until)) + "</strong>.",
      "<p>المحتوى المخصص للمشتركين اتقفل لحد ما تجدّد. تقدر تجدّد في أي وقت وتكمل من مكانك.</p>",
      [{ label: "جدّد اشتراكك", href: (d.site_url || "") + "/register.html" }]));
    toAdmin_("🔚 انتهى اشتراك " + s.name, layout_("danger", "انتهى اشتراك طالب", "اشتراك الطالب ده انتهى النهاردة:",
      big_("تاريخ الانتهاء", fmtDate_(d.until), "danger") + rows_(studentRows_(s)),
      [{ label: "واتساب الطالب", href: wa_(s.phone), color: "#25D366" }, { label: "فتح لوحة الأدمن", href: adminLink_(d) }]));
  },

  // تقرير يومي للأدمن (من pg_cron كل يوم الصبح)
  daily_report: function (d) {
    const r = d.report || {}, h = r.signup_health || {}, w = r.webhook || {};
    const quota = MailApp.getRemainingDailyQuota();   // إيميلات فاضلة النهاردة (حد Gmail)
    const problems = [];
    if (h.ok === false) problems.push("🔴 التسجيل واقف! أي طالب بيحاول يعمل حساب هيفشل. السبب: " + (h.error || "غير معروف"));
    if (r.mail_errors > 0) problems.push("الإشعارات: " + r.mail_errors + " إيميل فشل يتبعت في آخر 24 ساعة.");
    if (w.checked && w.failed > 0) problems.push("سكربت الإيميل رد بخطأ " + w.failed + " مرة من " + w.total + " (ممكن كلمة السر مختلفة أو السكربت محتاج نشر جديد).");
    if (quota < 20) problems.push("فاضل " + quota + " إيميل بس من حد Gmail النهاردة.");
    const tone = h.ok === false ? "danger" : problems.length ? "warn" : "success";
    const title = h.ok === false ? "تنبيه: التسجيل واقف" : problems.length ? "تقرير اليوم: فيه حاجات محتاجة نظرة" : "تقرير اليوم: كل حاجة تمام";
    const names = (r.new_student_names || []).join("، ");
    const body =
      (problems.length ? problems.map(function (p) { return note_("مشكلة", p, h.ok === false ? "danger" : "warn"); }).join("") : note_("الحالة", "التسجيل شغّال، والإشعارات بتتبعت من غير أخطاء.", "success")) +
      rows_([
        ["حسابات جديدة (24 ساعة)", String(r.new_students || 0)],
        ["أسماء الجدد", names],
        ["تسجيلات من الصفحة العامة", String(r.new_registrations || 0)],
        ["طلبات دفع مستنية مراجعتك", String(r.pending_orders || 0)],
        ["طلبات اشتراك مستنية", String(r.pending_subscriptions || 0)],
        ["اشتراكات هتخلص خلال 3 أيام", String(r.expiring_3_days || 0)],
        ["مشتركين ساريين / كل الطلاب", (r.active_subscribers || 0) + " / " + (r.total_students || 0)],
        ["إشعارات اتبعتت (24 ساعة)", String(r.mail_events || 0)],
        ["إيميلات فاضلة النهاردة (حد Gmail)", String(quota)]
      ]) +
      ((r.mail_error_samples || []).length ? note_("آخر أخطاء الإيميل", r.mail_error_samples.join(" | "), "warn") : "") +
      ((r.multi_device || []).length ? note_("📱 حسابات اتفتحت من أكتر من جهازين (آخر 7 أيام) — تنبيه بس", r.multi_device.map(function (x) { return x.name + " (" + x.phone + "): " + x.devices + " أجهزة"; }).join(" | "), "info") : "");
    toAdmin_((tone === "danger" ? "🔴 " : tone === "warn" ? "🟠 " : "🟢 ") + title + " - " + BRAND,
      layout_(tone, title, "ملخص آخر 24 ساعة على المنصة:", body, [{ label: "فتح لوحة الأدمن", href: adminLink_(d) }]));
  }
};

//-----------------------------------------------------
// نسخة احتياطية أسبوعية على Google Drive
// شغّل installBackupTrigger مرة واحدة من المحرر (هيطلب إذن Drive)، وبعدها بتشتغل لوحدها كل جمعة.
//-----------------------------------------------------
const BACKUP_FOLDER = "MH-Backups";
const BACKUP_KEEP = 8;   // آخر 8 نسخ (شهرين)
const BACKUP_TABLES = ["profiles", "orders", "subscriptions", "lessons", "lesson_media", "pdf_files", "plans", "registrations",
  "grades", "settings", "site_content", "site_items", "lesson_views"];

function sbGet_(path) {
  const base = prop_("SUPABASE_URL"), key = prop_("SERVICE_KEY");
  const headers = key.indexOf("sb_") === 0 ? { apikey: key } : { Authorization: "Bearer " + key, apikey: key };
  const r = UrlFetchApp.fetch(base + path, { headers: headers, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error(path + " → " + r.getResponseCode() + " " + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
// كل الصفوف (Supabase بيرجّع 1000 صف بالكتير في المرة)
function sbAll_(table) {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const page = sbGet_("/rest/v1/" + table + "?select=*&limit=1000&offset=" + off);
    out.push.apply(out, page);
    if (page.length < 1000) return out;
  }
}
function toCsv_(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = function (v) {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  // BOM عشان Excel يفتح العربي صح
  return "﻿" + [cols.join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return cell(r[c]); }).join(","); })).join("\r\n");
}

function weeklyBackup() {
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const root = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const stamp = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM-dd_HHmm");
  const folder = root.createFolder(stamp);
  const summary = [], errors = [];
  BACKUP_TABLES.concat(["auth_users"]).forEach(function (t) {
    try {
      const rows = t === "auth_users" ? sbGet_("/rest/v1/rpc/backup_users") : sbAll_(t);
      folder.createFile(t + ".csv", toCsv_(rows), MimeType.CSV);
      summary.push([t, rows.length + " صف"]);
    } catch (e) { errors.push(t + ": " + e.message); }
  });
  // امسح النسخ الأقدم من آخر BACKUP_KEEP (بتروح سلة Drive)
  const all = [];
  const subs = root.getFolders();
  while (subs.hasNext()) all.push(subs.next());
  all.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  all.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  toAdmin_((errors.length ? "🟠 " : "💾 ") + "النسخة الاحتياطية الأسبوعية - " + BRAND,
    layout_(errors.length ? "warn" : "success", errors.length ? "النسخة الاحتياطية خلصت بأخطاء" : "تم حفظ النسخة الاحتياطية",
      "اتحفظت نسخة من بيانات المنصة في Google Drive ← فولدر <strong>" + BACKUP_FOLDER + "/" + esc_(stamp) + "</strong>.",
      rows_(summary) + (errors.length ? note_("جداول ما اتحفظتش", errors.join(" | "), "danger") : ""),
      [{ label: "فتح الفولدر", href: folder.getUrl() }]));
}

function installBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "weeklyBackup") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("weeklyBackup").timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(6).inTimezone("Africa/Cairo").create();
}

// اختبار سريع من داخل المحرر: شغّل testAdminMail وتأكد إن وصلك إيميل
function testAdminMail() {
  HANDLERS.registration({ site_url: "https://mh-ai-academy.vercel.app", registration: { name: "طالب تجريبي", phone: "01012345678", parent_phone: "01112345678", grade: "الصف الأول الثانوي", email: "" } });
}
// اختبار شكل إيميلات الطالب: بيبعتها لإيميل الأدمن (غيّر الإيميل لو عايز)
function testStudentMails() {
  const me = prop_("ADMIN_EMAIL", DEFAULT_ADMIN);
  const st = { name: "أحمد محمد", email: me, phone: "01012345678", parent_phone: "01112345678", grade: "الصف الأول الثانوي" };
  const base = { site_url: "https://mh-ai-academy.vercel.app", student: st };
  const until = new Date(Date.now() + 30 * 86400000).toISOString();
  HANDLERS.sub_approved(Object.assign({ until: until, kind: "approved", subscription: { months: 3, plan: "خطة الصف الأول" } }, base));
  HANDLERS.sub_approved(Object.assign({ until: until, kind: "extended", previous_until: new Date().toISOString() }, base));
  HANDLERS.sub_rejected(Object.assign({ subscription: { note: "رقم العملية غير صحيح" } }, base));
  HANDLERS.sub_cancelled(Object.assign({ reason: "تأخر في السداد", was_until: until }, base));
  HANDLERS.sub_expiring(Object.assign({ until: until, days_left: 3 }, base));
  HANDLERS.sub_expired(Object.assign({ until: until }, base));
}
