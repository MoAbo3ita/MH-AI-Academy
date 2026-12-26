/* MH AI Academy — الفيديو: التعرف على مصدر الرابط وتشغيله (صفحة الحصص + نموذج الحصة في لوحة التحكم) */
(function () {
  'use strict';
  const M = window.MH; if (!M) return;
  const { h } = M;

  /* ---------- نقبل فقط مصادر معروفة ونبني الرابط بأنفسنا ---------- */
  const url = (input) => { try { return new URL(input); } catch (e) { return null; } };
  const ID11 = /^[\w-]{11}$/, DRIVE_ID = /^[\w-]{20,}$/;
  function youtubeId(input) {
    if (ID11.test(input)) return input;
    const u = url(input); if (!u) return null;
    if (u.hostname === 'youtu.be') { const id = u.pathname.slice(1).split('/')[0]; return ID11.test(id) ? id : null; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) return null;
    const v = u.searchParams.get('v'); if (v && ID11.test(v)) return v;
    const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/); return m ? m[2] : null;
  }
  function driveId(input) {
    if (DRIVE_ID.test(input)) return input;
    const u = url(input); if (!u || !['drive.google.com', 'docs.google.com'].includes(u.hostname)) return null;
    const m = u.pathname.match(/\/file\/d\/([\w-]{20,})/); if (m) return m[1];
    const id = u.searchParams.get('id'); return id && DRIVE_ID.test(id) ? id : null;
  }
  const only = (re) => (input) => (re.test(input) ? input : null);
  // كل مصدر: اسمه في لوحة التحكم · شكل رابطه · ref بيطلّع المعرّف (أو null لو غلط) · embed رابط التشغيل
  const SOURCES = {
    youtube: { label: 'يوتيوب (غير مدرج)', match: /youtu\.?be/, ref: youtubeId, embed: (id) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&fs=0` },
    drive: { label: 'Google Drive (لازم الملف يكون متاح لأي حد معاه الرابط)', match: /(drive|docs)\.google\.com/, ref: driveId, embed: (id) => `https://drive.google.com/file/d/${id}/preview` },
    vimeo: { label: 'Vimeo', match: /vimeo\.com/, ref: (input) => { const m = input.match(/^(\d{6,12})$|vimeo\.com\/(?:video\/)?(\d{6,12})/); return m ? m[1] || m[2] : null; }, embed: (id) => `https://player.vimeo.com/video/${id}?dnt=1` },
    bunny: { label: 'Bunny Stream', match: /mediadelivery\.net/, ref: only(/^https:\/\/iframe\.mediadelivery\.net\/embed\/[\w\-/]+(\?[^\s]*)?$/), embed: (link) => link },
    url: { label: 'رابط ملف فيديو مباشر (mp4)', match: /\.(mp4|webm|m3u8)(\?|$)/i, ref: only(/^https:\/\/[^\s]+\.(mp4|webm|m3u8)(\?[^\s]*)?$/i) }
  };
  const normalizeVideo = (provider, input) => (SOURCES[provider] ? SOURCES[provider].ref(String(input || '').trim()) : null);
  const detectProvider = (input) => Object.keys(SOURCES).find((k) => SOURCES[k].match.test(input)) || null;

  // المشغّل مع علامة مائية متحركة باسم الطالب ورقمه (تقلل مشاركة الحصص)
  function buildPlayer(media, profile) {
    const wrap = h('div', { class: 'pf-player' });
    const ref = normalizeVideo(media.provider, media.video_ref);
    if (!ref) return h('p', { class: 'pf-empty', text: 'رابط الفيديو غير صالح. بلّغ الأدمن.' });
    const inner = media.provider === 'url'
      ? h('video', { src: ref, controls: true, controlslist: 'nodownload nofullscreen', disablepictureinpicture: true, playsinline: true, preload: 'metadata' })
      : h('iframe', { src: SOURCES[media.provider].embed(ref), title: 'الحصة', allow: 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-presentation' });
    const wm = h('div', { class: 'pf-wm', 'aria-hidden': 'true', text: `${(profile && profile.full_name) || ''} • ${(profile && profile.phone) || ''}` });
    const fs = h('button', { class: 'pf-fs', type: 'button', onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else if (wrap.requestFullscreen) wrap.requestFullscreen(); } }, '⛶ ملء الشاشة');
    wrap.append(inner, wm, fs);
    return wrap;
  }

  Object.assign(M, { VIDEO_SOURCES: Object.entries(SOURCES).map(([k, s]) => [k, s.label]), normalizeVideo, detectProvider, buildPlayer });
})();
