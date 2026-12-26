/* MH AI Academy — أدوات بناء العناصر لكل الصفحات. النص دايمًا textContent (منع حقن HTML). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  let fieldN = 0;
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    if (props && props.class === 'pf-field') {   // قارئ الشاشة والضغط على الاسم: كل label مربوط بخانته
      const l = e.querySelector(':scope > label'), c = e.querySelector('input,select,textarea');
      if (l && c && !l.contains(c)) l.htmlFor = c.id = c.id || 'pf-f' + (++fieldN);
    }
    return e;
  }
  window.MH_DOM = { $, $$, h };
})();
