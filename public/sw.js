/* Service Worker — MH AI Academy
   القاعدة: النت الأول دايمًا (network-first)، والنسخة المحفوظة بتستخدم بس لما النت يقطع.
   كده أي تحديث على الموقع بيوصل للطالب علطول، ومفيش نسخة قديمة تفضل لازقة.
   طلبات Supabase (بيانات وفيديوهات وملفات) عمرها ما بتتحفظ هنا. */
const CACHE = 'mh-v1';
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/assets/app/icon-192.png', '/style.css', '/platform.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map(async (u) => {
    const res = await fetch(u, { cache: 'reload' }); if (!res.ok) throw new Error(u + ' ' + res.status);
    // Cloudflare بيحوّل ‎/offline.html لـ ‎/offline، والمتصفح بيرفض يعرض صفحة محفوظة جاية من تحويل، فبنحفظ نسخة نضيفة
    return c.put(u, new Response(await res.blob(), { headers: { 'Content-Type': res.headers.get('Content-Type') } }));
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/_vercel/')) return;   // التحليلات مابتتخزنش   // Supabase وأي موقع تاني: المتصفح يتعامل عادي
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic' && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(async (c) => { await c.delete(req, { ignoreSearch: true }); await c.put(req, copy); })); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match(url.pathname.replace(/(index)?\.html$/, ''))) || (req.mode === 'navigate' ? caches.match(OFFLINE) : Response.error())));
});
