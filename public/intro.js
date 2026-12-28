/* MH AI Academy — بناء الصفحة قدام الزائر. من غير مكتبات.
   crew = أسهم بترسم كل جزء وبتكتبه حرف حرف، وبتكمّل مع النزول لآخر الفوتر (كل الصفحات).
   dots = ذرات بتكوّن اللوجو الأول (الرئيسية، مرة في الزيارة).
   الملف في <head> عشان يخفي الصفحة قبل أول رسمة. لو وقع لأي سبب، motion.css بيظهرها لوحده. */
(function () {
  'use strict';
  const root = document.documentElement, $$ = (s, r = document) => [...r.querySelectorAll(s)], now = () => performance.now();
  const net = navigator.connection || {}, home = /\/(index(\.html)?)?$/.test(location.pathname);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || net.saveData || document.hidden) return;
  const lite = (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 4;
  root.classList.add('mh-wait'); if (lite) root.classList.add('mh-lite');

  const OUT = 'cubic-bezier(.16,1,.3,1)', IO = 'cubic-bezier(.65,0,.35,1)';
  const CREW = [['م. محمد', '#00C2FF'], ['Data', '#FBBF24'], ['HTML', '#FF8A5C'], ['CSS', '#8E7DFF'], ['JavaScript', '#F7E05A'], ['AI', '#4ADE80']];
  const TARGETS = [ // [العنصر، طريقة الظهور] بترتيب البناء. صفحة جديدة؟ ضيف عناصرها هنا
    ['.nav-logo, .pf-brand', 'wipe'], ['.hero-title, .section-title, .pf-title', 'type'], ['.hero .hero-badge', 'wipe'], ['.nav-links, .pf-nav', 'wipe'], ['.nav-toggle, .pf-user', 'pop'],
    ['.mascot', 'fly'], ['.hero-subtitle, .section-desc, .pf-sub', 'type'], ['.hero-actions .btn', 'pop'], ['.whatsapp-float', 'pop'], ['.pf-main .pf-tabs, .pf-toolbar', 'wipe'],
    ['.explore-card, .feature-card, .curr-card, .price-card, .nb-card, .faq-item, .reg-card, .pf-auth-card, .pf-card, .pf-empty', 'rise'],
    ['.section-cta .btn', 'pop'], ['.faq-more', 'type'], ['.footer-brand, .footer-links, .footer-contact, .footer-bottom', 'wipe']];
  const SHOW = { // [الحركة، المدة، easing]
    type: null,
    wipe: [{ clipPath: ['inset(-10% -4% -10% 104%)', 'inset(-10% -4% -10% -4%)'] }, 320, IO],
    pop: [{ opacity: [0, 1, 1], scale: [.5, 1.07, 1] }, 420, OUT],
    fly: [{ opacity: [0, 1, 1], translate: ['-46vw 34vh', '0 -14px', '0 0'], scale: [.35, 1.03, 1], rotate: ['0 1 .2 -70deg', '0 1 .2 6deg', '0 1 .2 0deg'] }, 900, OUT],
    rise: [{ opacity: [0, 1, 1], translate: ['0 70px', '0 -6px', '0 0'], scale: [.84, 1.015, 1], rotate: ['1 0 0 -50deg', '1 0 0 4deg', '1 0 0 0deg'] }, 620, OUT]
  };
  const TEXT = 'h2, h3, h4, p, summary, li, dt, dd, label';
  const collect = (r) => {
    const all = TARGETS.flatMap(([q, how]) => [...(r.matches && r.matches(q) ? [r] : []), ...$$(q, r)].map((el) => ({ el, how })))
      .filter((j) => j.el.getClientRects().length && (j.el.getBoundingClientRect().bottom + scrollY > 0));   // قايمة الموبايل المقفولة فوق الشاشة: مابتتبنيش
    const set = new Set(all.map((j) => j.el));
    return all.filter((j) => { for (let p = j.el.parentElement; p; p = p.parentElement) if (set.has(p)) return false; return true; });
  };

  let started = false;
  function start() {
    if (started) return; started = true;
    let first = false;
    if (home && !location.hash) try { first = !sessionStorage.getItem('mh_logo'); sessionStorage.setItem('mh_logo', '1'); } catch (e) { /* وضع خاص */ }
    Promise.race([document.fonts ? document.fonts.ready : 0, new Promise((r) => setTimeout(r, 400))]).then(() => { try { play(first); } catch (e) { root.classList.remove('mh-wait', 'mh-orbit-off'); $$('[data-b]').forEach((x) => x.removeAttribute('data-b')); } });
  }
  window.MH_INTRO = { start };
  document.addEventListener('DOMContentLoaded', start);

  function play(withLogo) {
    const stage = document.createElement('div'), w0 = innerWidth, jobs = [], cleanups = []; let alive = true, skip = null;
    stage.className = 'mh-stage'; stage.setAttribute('aria-hidden', 'true'); stage.style.height = document.body.offsetHeight + 'px'; document.body.append(stage);
    const show = (el) => el.removeAttribute('data-b');
    const add = (r) => { const js = collect(r); js.forEach((j) => j.el.setAttribute('data-b', '')); jobs.push(...js); return js; };
    // نهاية واحدة لكل الحالات: كل حاجة تظهر ومفيش أثر يفضل
    const end = () => { if (!alive) return; alive = false; cleanups.forEach((f) => f()); $$('[data-b]').forEach(show); root.classList.remove('mh-orbit-off'); stage.remove(); if (skip) skip.remove(); };
    const on = (t, f) => { addEventListener(t, f); cleanups.push(() => removeEventListener(t, f)); };
    on('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Tab') end(); });
    on('focusin', (e) => { if (e.target.closest('input, select, textarea, [data-b]')) end(); });   // الطالب بدأ يكتب: مانعطلوش
    on('resize', () => { if (innerWidth !== w0) end(); });   // تغيير الطول بس = شريط عنوان الموبايل
    add(document.body); root.classList.add('mh-built', 'mh-orbit-off'); root.classList.remove('mh-wait');
    const x = { stage, jobs, add, show, end, cleanups, live: () => alive, opened: () => { root.classList.remove('mh-orbit-off'); if (skip) skip.remove(); } };
    if (!withLogo) return crew(x);
    skip = Object.assign(document.createElement('button'), { className: 'mh-skip', type: 'button', textContent: 'تخطّي', onclick: end }); document.body.append(skip);
    logo(x, () => crew(x)).catch(end);
  }

  /* ---------- كتابة حرف حرف ---------- */
  // القص بيتحرك بحدود الحروف نفسها، فالحروف العربي بتفضل متوصّلة والنص مابيتغيّرش (قارئ الشاشة وجوجل شايفينه كامل)
  function typing(el) {
    const o = el.getBoundingClientRect(), ltr = getComputedStyle(el).direction === 'ltr', lines = [], rg = document.createRange(), tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (tw.nextNode()) for (let i = 0, t = tw.currentNode; i < t.length; i++) {
      if (!t.data[i].trim()) continue; rg.setStart(t, i); rg.setEnd(t, i + 1); const r = rg.getBoundingClientRect(); if (!r.width) continue;
      const mid = (r.top + r.bottom) / 2; let l = lines.find((q) => mid > q.t && mid < q.b); if (!l) lines.push(l = { t: r.top, b: r.bottom, x: [] });
      l.x.push(ltr ? r.right : r.left); n++;
    }
    if (!n) return null;
    lines.sort((a, b) => a.t - b.t); const L = -40, R = o.width + 40, T = -30, step = Math.ceil(n / 70), clip = [], caret = [];
    lines.forEach((l, i) => {
      const t = i ? (lines[i - 1].b + l.t) / 2 - o.top : T, b = i < lines.length - 1 ? (l.b + lines[i + 1].t) / 2 - o.top : o.height + 30, xs = l.x.sort((a, c) => (ltr ? a - c : c - a)).map((v) => v - o.left);
      [ltr ? xs[0] - 12 : xs[0] + 12, ...xs.filter((_, k) => k % step === step - 1), xs[xs.length - 1]].forEach((v, k, a) => {
        const x = k === a.length - 1 ? (ltr ? R : L) : v, [s, e] = ltr ? [L, R] : [R, L];
        clip.push(`polygon(${[[e, T], [s, T], [s, b], [x, b], [x, t], [e, t]].map((p) => p.map((c) => c.toFixed(1) + 'px').join(' ')).join(',')})`);
        caret.push([v, l.t - o.top, l.b - l.t]);
      });
    });
    return { clip, caret, ms: Math.max(200, Math.min(620, n * 26)) };
  }

  /* ---------- الأسهم ---------- */
  function crew({ stage, jobs, add, show, end, cleanups, live, opened }) {
    const n = innerWidth < 700 ? 4 : 6, anims = new Set(), t0 = now();
    const anim = (el, kf, o) => { const a = el.animate(kf, o); anims.add(a); return a; };
    const later = (f, t) => setTimeout(() => live() && f(), t - now());
    const edge = (i) => { const a = i / n * 6.283 + .5; return [innerWidth * (.5 + Math.cos(a) * .56), scrollY + innerHeight * (.5 + Math.sin(a) * .56)]; };
    const cur = CREW.slice(0, n).map(([name, c], i) => {
      const e = document.createElement('div'); e.className = 'mh-cur'; e.style.setProperty('--c', c);
      e.innerHTML = `<svg width="24" height="26" viewBox="0 0 24 26"><path d="M3 2l18 9.500-8 2.300-3.600 8z" fill="${c}" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg><b>${name}</b>`;
      stage.append(e); return { e, c, i, t: 0, p: null, bye: 0 };
    });
    const at = ([a, b]) => `translate3d(${a}px,${b}px,0)`;
    const move = (k, to, t, d) => { anim(k.e, { transform: [at(k.p), at(to)], opacity: [1, 1] }, { delay: t - now(), duration: d, easing: IO, fill: 'forwards' }); k.p = to; };
    const leave = (k) => { const to = edge(k.i); anim(k.e, { transform: [at(k.p), at(to)], opacity: [1, 0] }, { duration: 500, easing: IO, fill: 'forwards' }); k.p = null; };
    const frames = (list, f) => list.map((v, i) => Object.assign(f(v), { offset: i / (list.length - 1), easing: 'steps(1, end)' }));
    function write(el, ty, color) {
      if (!ty) return; anim(el, frames(ty.clip, (c) => ({ clipPath: c })), { duration: ty.ms });
      if (!color) return; const r = el.getBoundingClientRect(), c = document.createElement('i'); c.className = 'mh-caret'; c.style.background = color; stage.append(c);
      anim(c, frames(ty.caret, ([a, b, h]) => ({ transform: `translate(${r.left + a - 3}px,${r.top + scrollY + b}px)`, height: h + 'px' })), { duration: ty.ms }).onfinish = () => c.remove();
    }
    function build({ el, how }, speed) {
      const k = cur.reduce((m, c) => (c.t < m.t ? c : m)), t = Math.max(now(), k.t), r = el.getBoundingClientRect(), fixed = !!el.closest('.site-header, .pf-header, .whatsapp-float'), pad = 5;
      const b = [r.left - pad, r.top - pad, r.width + pad * 2, r.height + pad * 2], y = b[1] + scrollY, go = 300 * speed, draw = (how === 'fly' ? 460 : 280) * speed, kf = SHOW[how];
      if (!k.p) k.p = edge(k.i); clearTimeout(k.bye);
      move(k, [b[0] + b[2], y], t, go); move(k, [b[0], y + b[3]], t + go, draw); k.t = t + go + draw;
      const box = document.createElement('div'); box.className = 'mh-box'; box.style.cssText = `--c:${k.c};position:${fixed ? 'fixed' : 'absolute'};left:${b[0]}px;top:${fixed ? b[1] : y}px;width:${b[2]}px;height:${b[3]}px`; stage.append(box);
      anim(box, { clipPath: ['inset(-4px -4px 104% 104%)', 'inset(-4px)'] }, { delay: t + go - now(), duration: draw, easing: IO, fill: 'both' });
      anim(box, { opacity: [1, 0] }, { delay: k.t + 120 - now(), duration: 220, fill: 'forwards' }).onfinish = () => box.remove();
      later(() => {
        if (!el.isConnected) return;
        const texts = how === 'type' ? [[el, typing(el)]] : how === 'rise' || el.closest('.site-footer') ? $$(TEXT, el).filter((q) => q.getClientRects().length && !q.querySelector(TEXT)).slice(0, 12).map((q) => [q, typing(q)]) : [];   // القياس قبل الحركة
        show(el); if (kf) anim(el, kf[0], { duration: kf[1], easing: kf[2] });
        texts.forEach(([q, ty]) => write(q, ty, how === 'type' && k.c));
      }, t + go + (how === 'fly' ? 0 : 60));
      k.bye = later(() => k.p && leave(k), k.t + 380); return k.t;
    }

    const wait = new Set(); let first = true;
    const settled = () => { for (const el of wait) if (!el.isConnected) wait.delete(el); if (!wait.size && (now() - t0 > 6000 || !document.querySelector('.pf-loading'))) later(end, Math.max(now(), ...cur.map((k) => k.t)) + 1100); };
    // كل عنصر بيتبني لما يدخل الشاشة، فالنزول بيكمّل البناء
    const io = new IntersectionObserver((es) => {
      const seen = es.filter((e) => e.isIntersecting && wait.has(e.target)).map((e) => jobs.find((j) => j.el === e.target)).sort((a, b) => jobs.indexOf(a) - jobs.indexOf(b));
      if (!seen.length) return;
      const speed = Math.min(1, 1500 / (Math.ceil(seen.length / n) * 580));   // مهما زادت العناصر، الشاشة بتخلص في نفس الوقت
      const T = Math.max(...seen.map((j) => { io.unobserve(j.el); wait.delete(j.el); return build(j, speed); }));
      if (first) { first = false; later(opened, T); }
      settled();
    }, { threshold: .05 });
    const watch = (js) => js.forEach((j) => { wait.add(j.el); io.observe(j.el); });
    watch(jobs);
    // محتوى جه من قاعدة البيانات بعد الفتح: نبنيه بدل «جارٍ التحميل»، ومن غير ما نعيد بناء حاجة ظهرت
    const mo = new MutationObserver((ms) => {
      if (now() - t0 > 6000) return mo.disconnect();
      for (const m of ms) {
        if (stage.contains(m.target) || !m.addedNodes.length) continue;
        const gone = [...m.removedNodes].filter((q) => q.nodeType === 1), fresh = [...m.addedNodes].filter((q) => q.nodeType === 1);
        const all = m.target.id === 'platformHeader' || gone.some((q) => q.matches('.pf-loading'));
        fresh.forEach((q, i) => { if (q.isConnected && (all || (gone.length && (gone[i] || gone[gone.length - 1]).matches('[data-b]')))) watch(add(q)); });
      }
      stage.style.height = document.body.offsetHeight + 'px'; settled();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const late = setTimeout(() => { mo.disconnect(); settled(); }, 6100);
    cleanups.push(() => { io.disconnect(); mo.disconnect(); clearTimeout(late); cur.forEach((k) => clearTimeout(k.bye)); anims.forEach((a) => a.cancel()); });
  }

  /* ---------- ذرات اللوجو ---------- */
  async function logo({ stage, cleanups, live }, next) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, lite ? 1 : 2), w = Math.min(W * .84, 640), h = w * 72 / 172;
    const L = Object.assign(new Image(), { src: 'assets/logo.svg', className: 'mh-logo', alt: '' }); await L.decode(); if (!live()) return;
    L.style.cssText = `width:${w}px;height:${h}px;left:${(W - w) / 2}px;top:${(H - h) / 2}px`;
    const S = 688, SH = 288, off = document.createElement('canvas'); off.width = S; off.height = SH; const o = off.getContext('2d', { willReadFrequently: true }); o.drawImage(L, 0, 0, S, SH);
    const d = o.getImageData(0, 0, S, SH).data, pts = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 140) pts.push(i);   // نقط اللوجو الحقيقي بألوانه
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px'; g.scale(dpr, dpr); g.globalCompositeOperation = 'lighter'; stage.append(cv, L);
    const N = (W < 700 ? 1000 : 2400) / (lite ? 2 : 1);
    const P = Array.from({ length: N }, (_, n) => { const i = pts[(n + Math.random()) / N * pts.length | 0], q = i >> 2, a = Math.random() * 6.283, r = Math.max(W, H) * (.5 + Math.random() * .6); return { x: ((q % S) / S - .5) * w, y: ((q / S | 0) / SH - .5) * h, sx: Math.cos(a) * r, sy: Math.sin(a) * r, sz: (Math.random() - .5) * 900, d: Math.random() * .3, c: `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`, k: 1 + Math.random() }; });
    const cl = (t) => Math.max(0, Math.min(1, t)), e3 = (t) => 1 - Math.pow(1 - t, 3), T1 = 1200, HOLD = 2150, T3 = 2750, begin = now(), dot = w / 430; let out = false;
    const a = L.animate([{ opacity: 0, transform: 'scale(1)', offset: 0 }, { opacity: 0, transform: 'scale(1)', offset: .34 }, { opacity: 1, transform: 'scale(1)', offset: .46 }, { opacity: 1, transform: 'scale(1.04)', offset: HOLD / T3 }, { opacity: 0, transform: 'scale(1.7)', offset: 1 }], { duration: T3, fill: 'both' });
    cleanups.push(() => a.cancel());
    (function frame() {
      if (!live()) return; const t = now() - begin, ry = (1 - e3(cl(t / T1))) * 2.2, cy = Math.cos(ry), sy = Math.sin(ry), bu = cl((t - HOLD) / (T3 - HOLD)), be = bu * bu * 4; g.clearRect(0, 0, W, H);
      if (t < T1 + 250 || t > HOLD) for (const p of P) {   // اللوجو ثابت بينهم: مفيش داعي نرسم الذرات
        const f = e3(cl((t / T1 - p.d) / (1 - p.d))), X = (p.sx * (1 - f) + p.x * f) * (1 + be), Y = (p.sy * (1 - f) + p.y * f) * (1 + be), Z = p.sz * (1 - f) - be * 60 * p.k, m = 900 / (900 - X * sy + Z * cy);
        if (m <= 0 || m > 6) continue;
        g.globalAlpha = (1 - bu) * (.4 + .6 * f); g.fillStyle = p.c; const z = p.k * dot * 1.25 * m; g.fillRect(W / 2 + (X * cy + Z * sy) * m, H / 2 + Y * m, z, z);
      }
      if (!out && t > HOLD + 100) { out = true; next(); }
      if (bu < 1) requestAnimationFrame(frame); else { cv.remove(); L.remove(); }
    })();
  }
})();
