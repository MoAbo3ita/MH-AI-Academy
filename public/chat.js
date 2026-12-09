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

  const btn = mk('button', 'mh-chat-btn', '💬');
  btn.id = 'mhChatBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'اسأل مساعد MH'); btn.setAttribute('aria-expanded', 'false');
  const box = mk('section', 'mh-chat'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'مساعد MH');
  const head = mk('header', 'mh-chat-head');
  head.append(mk('strong', null, '🤖 مساعد MH'), mk('span', 'mh-chat-note', 'بيرد من معلومات الموقع'));
  const close = mk('button', 'mh-chat-x', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'إغلاق');
  head.append(close);
  const log = mk('div', 'mh-chat-log'); log.setAttribute('aria-live', 'polite');
  const form = mk('form', 'mh-chat-form');
  const input = mk('textarea'); input.rows = 1; input.maxLength = 600; input.placeholder = 'اكتب سؤالك… (مثلًا: الاشتراك بكام؟)'; input.setAttribute('aria-label', 'سؤالك');
  const send = mk('button', 'mh-chat-send', 'إرسال'); send.type = 'submit';
  form.append(input, send);
  box.append(head, log, form);
  document.body.append(btn, box);

  const bubble = (role, text) => { log.append(mk('p', 'mh-msg mh-' + role, text)); log.scrollTop = log.scrollHeight; };
  const render = () => {
    log.textContent = '';
    bubble('assistant', 'أهلًا! 👋 أنا مساعد MH. اسألني عن الحصص أو الأسعار أو الاشتراك.');
    msgs.forEach((m) => bubble(m.role, m.content));
  };
  const toggle = (open) => {
    box.hidden = !open; btn.setAttribute('aria-expanded', String(open));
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
    const wait = mk('p', 'mh-msg mh-assistant mh-typing', 'بيكتب…'); log.append(wait); log.scrollTop = log.scrollHeight;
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
    sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20)));
    send.disabled = false; input.focus();
  });
})();
