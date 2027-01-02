/*
 * sw.js — ホーム画面に追加したあと、通信がなくても開けるようにする。
 * VERSION は配るファイルの中身から決まる。ファイルを変えたら書き換える（node --test が正しい値を教える）。
 * 変わったときは新しい一式をまとめて保存し、画面を離れたときに切り替える。古い版と混ざることはない。
 */
const VERSION = '3f1062e3f129';
const FILES = ['./', 'index.html', 'style.css', 'skin.js', 'logic.js', 'ledger.js', 'book.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png', 'icons/apple-touch-icon.png'];
const PREFIX = 'chain-roulette-', CACHE = PREFIX + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// 画面を閉じたとき（裏に回ったとき）に、app.js が新しい版への切り替えを頼む
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
