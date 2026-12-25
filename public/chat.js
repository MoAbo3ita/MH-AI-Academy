/* MH AI Academy — نافذة "مساعد MH" (الشات بوت). بتكلم دالة chat على Supabase.
   بتشتغل بس لما MH_CONFIG.CHAT_BOT = true. المحادثة بتتحفظ في الجلسة بس (sessionStorage). */
(function () {
  'use strict';
  const C = window.MH_CONFIG;
  if (!C || !C.CHAT_BOT || !C.SUPABASE_URL || document.getElementById('mhChatBtn')) return;
  const KEY = 'mh_chat', URL = C.SUPABASE_URL + '/functions/v1/chat';
  const ERR = {
    limit: 'وصلت لحد الرسايل النهارده 🙏 كمّل مع المستر على واتساب.',
    busy: 'المساعد عليه ضغط دلوقتي، جرّب كمان دقيقة.',
    not_configured: 'المساعد مش متاح دلوقتي. كلّمنا على واتساب.',
  };
  let msgs = [];
  try { msgs = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (_) {}
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // الكركتر: روبوت صغير بألوان الموقع. الحالات: عادي / بيفكر (is-thinking) / فرحان (is-happy)
  const buddy = (id) => {
    const w = mk('span', 'mh-buddy'); w.setAttribute('aria-hidden', 'true');
    w.innerHTML = `<svg viewBox="0 0 64 64" width="100%" height="100%">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00C2FF"/><stop offset="1" stop-color="#6D5DF6"/></linearGradient></defs>
      <line x1="32" y1="11" x2="32" y2="5" stroke="url(#${id})" stroke-width="2.5" stroke-linecap="round"/>
      <circle class="mh-b-ant" cx="32" cy="4.5" r="3.2" fill="#00C2FF"/>
      <rect x="4" y="25" width="6" height="13" rx="3" fill="url(#${id})"/><rect x="54" y="25" width="6" height="13" rx="3" fill="url(#${id})"/>
      <rect x="8" y="10" width="48" height="42" rx="15" fill="url(#${id})"/>
      <rect x="13.5" y="16" width="37" height="28" rx="10" fill="#0B1220"/>
      <g class="mh-b-eyes" fill="#7FE6FF"><ellipse cx="24.5" cy="28.5" rx="3.6" ry="4.6"/><ellipse cx="39.5" cy="28.5" rx="3.6" ry="4.6"/></g>
      <g class="mh-b-happy" fill="none" stroke="#7FE6FF" stroke-width="2.6" stroke-linecap="round"><path d="M20.5 30q4-6 8 0"/><path d="M35.5 30q4-6 8 0"/></g>
      <circle cx="18.5" cy="36" r="2.4" fill="#FF7AB6" opacity=".55"/><circle cx="45.5" cy="36" r="2.4" fill="#FF7AB6" opacity=".55"/>
      <path class="mh-b-mouth" d="M28 37q4 3.5 8 0" fill="none" stroke="#7FE6FF" stroke-width="2.2" stroke-linecap="round"/>
      <g class="mh-b-dots" fill="#7FE6FF"><circle cx="25" cy="38" r="1.6"/><circle cx="32" cy="38" r="1.6"/><circle cx="39" cy="38" r="1.6"/></g>
      <rect x="22" y="52" width="20" height="9" rx="4.5" fill="url(#${id})" opacity=".85"/>
    </svg>`;
    return w;
  };
  const mood = (m) => document.querySelectorAll('.mh-buddy').forEach((b) => { b.classList.toggle('is-thinking', m === 'think'); b.classList.toggle('is-happy', m === 'happy'); });

  const btn = mk('button', 'mh-chat-btn'); btn.append(buddy('mhBuddyG1'));
  btn.id = 'mhChatBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'اسأل مساعد MH'); btn.setAttribute('aria-expanded', 'false');
  const box = mk('section', 'mh-chat'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'مساعد MH');
  const head = mk('header', 'mh-chat-head');
  const title = mk('strong', 'mh-chat-title'); title.append(buddy('mhBuddyG2'), document.createTextNode('مساعد MH'));
  head.append(title, mk('span', 'mh-chat-note', 'بيرد من معلومات الموقع'));
  const close = mk('button', 'mh-chat-x', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'إغلاق');
  head.append(close);
  const log = mk('div', 'mh-chat-log'); log.setAttribute('aria-live', 'polite');
  const form = mk('form', 'mh-chat-form');
  const input = mk('textarea'); input.rows = 1; input.maxLength = 600; input.placeholder = 'اكتب سؤالك… (مثلًا: الاشتراك بكام؟)'; input.setAttribute('aria-label', 'سؤالك');
  const send = mk('button', 'mh-chat-send', 'إرسال'); send.type = 'submit';
  form.append(input, send);
  box.append(head, log, form);
  document.body.append(btn, box);

  // فقاعة ترحيب مرة واحدة في الجلسة
  let hello = null;
  if (!sessionStorage.getItem(KEY + '_hi') && !msgs.length) {
    hello = mk('div', 'mh-chat-hello');
    const hx = mk('button', 'mh-chat-hello-x', '✕'); hx.type = 'button'; hx.setAttribute('aria-label', 'إخفاء');
    hello.append(mk('span', null, 'محتاج مساعدة؟ اسألني 👋'), hx);
    hello.hidden = true; document.body.append(hello);
    const hide = () => { if (hello) { hello.remove(); hello = null; sessionStorage.setItem(KEY + '_hi', '1'); } };
    hx.addEventListener('click', hide);
    hello.firstChild.addEventListener('click', () => { hide(); toggle(true); });
    setTimeout(() => {
      if (!hello || !box.hidden) return;
      hello.hidden = false;
      const r = hello.getBoundingClientRect();
      hello.hidden = [...document.querySelectorAll('main a, main button, main input, main select, main p, main dt, main dd, main li, main label, main small, main img')].some((x) => {   // ماتغطيش حاجة الطالب بيقراها أو بيضغطها
        const b = x.getBoundingClientRect(); return b.width && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
      });
      window.addEventListener('scroll', hide, { once: true, passive: true });
    }, 3500);
    setTimeout(hide, 15000);
  }

  const bubble = (role, text) => { log.append(mk('p', 'mh-msg mh-' + role, text)); log.scrollTop = log.scrollHeight; };
  const render = () => {
    log.textContent = '';
    bubble('assistant', 'أهلًا! 👋 أنا مساعد MH. اسألني عن الحصص أو الأسعار أو الاشتراك.');
    msgs.forEach((m) => bubble(m.role, m.content));
  };
  const toggle = (open) => {
    box.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open && hello) { hello.remove(); hello = null; sessionStorage.setItem(KEY + '_hi', '1'); }
    if (open) { if (!log.childElementCount) render(); input.focus(); } else btn.focus();
  };
  btn.addEventListener('click', () => toggle(box.hidden));
  close.addEventListener('click', () => toggle(false));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || send.disabled) return;
    msgs.push({ role: 'user', content: q }); bubble('user', q);
    input.value = ''; send.disabled = true;
    const wait = mk('p', 'mh-msg mh-assistant mh-typing', 'بيفكّر…'); log.append(wait); log.scrollTop = log.scrollHeight;
    mood('think');
    let text;
    try {
      const r = await fetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: C.SUPABASE_KEY, Authorization: 'Bearer ' + C.SUPABASE_KEY },
        body: JSON.stringify({ messages: msgs.slice(-10) }),
      });
      const d = await r.json().catch(() => ({}));
      text = d.text || ERR[d.error] || 'حصلت مشكلة، جرّب تاني.';
      if (d.text) msgs.push({ role: 'assistant', content: d.text }); else msgs.pop();   // الرسالة اللي فشلت ماتتحسبش في التاريخ
    } catch (_) { text = 'مفيش اتصال بالإنترنت، جرّب تاني.'; msgs.pop(); }
    wait.remove(); bubble('assistant', text);
    mood(msgs.length && msgs[msgs.length - 1].role === 'assistant' ? 'happy' : ''); setTimeout(() => mood(''), 2500);
    sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20)));
    send.disabled = false; input.focus();
  });
})();
