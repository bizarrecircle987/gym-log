/* 지하 헬스장에서도 열리게 앱 파일을 통째로 담아 둬요. 운동 기록은 여기 담지 않아요.
   파일을 고친 뒤에는 `node tools/stamp.js`로 VERSION과 FILES를 새로 써 주세요. */
const VERSION = '855a3152a18b';
const FILES = ["./","css/app.css","fonts/anton.woff2","fonts/black-han-sans.woff2","fonts/noto-sans-kr-500.woff2","fonts/noto-sans-kr-800.woff2","icons/cast.webp","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","js/app.js","js/art.js","js/bar.js","js/body3d.js","js/boot.js","js/calc.js","js/data.js","js/listen.js","js/parser.js","js/stats.js","js/timer.js","manifest.webmanifest","vendor/three.min.js"];
const PRE = 'gym:' + self.registration.scope + ':', NAME = PRE + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// 새 버전은 화면에서 '바꾸기'를 눌렀을 때만 켜요 (적던 글을 잃지 않게)
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PRE) && n !== NAME).map(n => caches.delete(n))))));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  const home = q.mode === 'navigate' && [self.registration.scope, self.registration.scope + 'index.html'].includes(u.origin + u.pathname);
  e.respondWith(caches.open(NAME).then(c => c.match(home ? './' : q, { ignoreSearch: true })).then(r => r || fetch(q)));
});
