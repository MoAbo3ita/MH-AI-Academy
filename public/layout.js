/* MH AI Academy — الهيدر والفوتر لكل الصفحات العامة (مكان واحد للتعديل).
   كل صفحة بتناديه مرتين: data-part="top" قبل <main> و data-part="bottom" بعده. */
(function () {
  'use strict';
  const NAV = [   // [مفتاح النص في لوحة التحكم، الصفحة، الاسم]
    ['site.b986d8fb', 'index.html', 'الرئيسية'], ['site.ec15ec94', 'features.html', 'المميزات'],
    ['site.9b97c5f1', 'curriculum.html', 'المنهج'], ['site.10451678', 'notebooks.html', 'المذكرات'],
    ['site.d3d45211', 'pricing.html', 'الأسعار'], ['site.e735224a', 'faq.html', 'الأسئلة'],
    ['site.26ddedc8', 'register.html', 'التسجيل'], ['site.ea1d1a55', 'lessons.html', 'الحصص']
  ];
  const FOOTER = [
    ['site.b986d8fb.1', 'index.html', 'الرئيسية'], ['site.ec15ec94.1', 'features.html', 'المميزات'],
    ['site.9b97c5f1.1', 'curriculum.html', 'المنهج'], ['site.10451678.1', 'notebooks.html', 'المذكرات'],
    ['site.d9055063', 'pricing.html', 'الأسعار والمواعيد'], ['site.90b224ff', 'faq.html', 'الأسئلة الشائعة'],
    ['site.26ddedc8.1', 'register.html', 'التسجيل'], ['site.ba34e4de', 'lessons.html', 'الحصص المسجلة'],
    ['site.8c6117b6', 'login.html', 'تسجيل الدخول']
  ];
  const me = document.currentScript, page = me.dataset.page;
  const links = (list, cls, here) => list.map(([k, href, label]) =>
    `<li><a ${href === here ? 'aria-current="page" ' : ''}class="${cls}${href === here ? ' active' : ''}" data-k="${k}" href="${href}">${label}</a></li>`).join('');

  const parts = {
    top: `<a class="skip-link" href="#main">تخطَّ إلى المحتوى الرئيسي</a>
<div aria-hidden="true" class="bg">
<div class="bg-gradient"></div><div class="orb orb-1"></div><div class="orb orb-2"></div><div class="orb orb-3"></div>
<div class="particles"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
</div>
<header class="site-header" id="siteHeader">
<nav aria-label="التنقل الرئيسي" class="nav container">
<a aria-label="MH AI Academy — الرئيسية" class="nav-logo" href="index.html"><img alt="MH AI Academy" height="44" src="assets/logo.svg" width="105"/></a>
<button aria-controls="navLinks" aria-expanded="false" aria-label="فتح القائمة" class="nav-toggle" id="navToggle" type="button"><span></span><span></span><span></span></button>
<ul class="nav-links" id="navLinks">${links(NAV, 'nav-link', page)}</ul>
</nav>
</header>`,
    bottom: `<footer class="site-footer">
<div class="container footer-grid">
<div class="footer-brand">
<img alt="MH AI Academy" height="44" loading="lazy" src="assets/logo.svg" width="105"/>
<p data-k="site.2df34916">منصة تعليمية متخصصة في البرمجة والذكاء الاصطناعي لطلاب الثانوية العامة — نظام البكالوريا.</p>
</div>
<div aria-labelledby="footerQuickLinksTitle" class="footer-links">
<h4 data-k="site.6e58cd38" id="footerQuickLinksTitle">روابط سريعة</h4>
<ul>${links(FOOTER, 'footer-link')}</ul>
</div>
<div class="footer-contact">
<a class="footer-link" href="tel:+201559160083"><img alt="" height="20" loading="lazy" src="assets/icons/phone.svg" width="20"/><span class="num">01559160083</span></a>
<a class="footer-link" href="https://wa.me/201555109204" rel="noopener noreferrer" target="_blank"><img alt="" height="20" loading="lazy" src="assets/icons/whatsapp.svg" width="20"/><span class="num">01555109204</span></a>
</div>
</div>
<div class="container footer-bottom"><p>© ${new Date().getFullYear()} <span class="brand" data-k="site.93b1e41d">Mohamed Hany</span><span data-k="site.4f169ca5">. All Rights Reserved.</span></p></div>
</footer>
<a aria-label="تواصل عبر واتساب" class="whatsapp-float" href="https://wa.me/201555109204" rel="noopener noreferrer" target="_blank">
<img alt="" height="30" src="assets/icons/whatsapp.svg" width="30"/><span class="float-tooltip" role="tooltip">تواصل عبر واتساب</span>
</a>
<button aria-label="العودة إلى الأعلى" class="back-to-top" id="backToTop" type="button">
<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" viewbox="0 0 24 24"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>
</button>`
  };
  if (me.dataset.part) me.insertAdjacentHTML('beforebegin', parts[me.dataset.part]);
  if (me.dataset.part === 'bottom' && window.MH_INTRO) window.MH_INTRO.start();   // نبدأ البناء من غير ما نستنى باقي السكربتات
  window.MH_LAYOUT = parts;   // محرر النصوص في لوحة التحكم بيقرا منها
})();
