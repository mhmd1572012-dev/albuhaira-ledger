/* يجعل البرنامج قابلاً للتثبيت كتطبيق. الشبكة أولاً دائماً حتى تصل التحديثات فوراً،
   والنسخة المحفوظة من صفحات البرنامج للحظات انقطاع الاتصال فقط. لا يمس بيانات السحابة ولا الصفحات الأخرى. */
const NAME = 'bahira-app-1', FILES = ['', 'index.html', 'app.html', 'cloud.js', 'manifest.webmanifest'];
const base = new URL('./', self.location).pathname;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bahira-app-') && k !== NAME).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), f = u.pathname.slice(base.length);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(base) || !(FILES.includes(f) || f.startsWith('icons/'))) return;
  const key = base + (f || 'index.html');
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(k => k.put(key, c)).catch(() => {})); }
    return r;
  }, err => caches.match(key).then(r => { if (r) return r; throw err; })));
});
