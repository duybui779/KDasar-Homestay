/* K' Dasar Homestay — PWA Service Worker (v4)
 * Lưu ý an toàn dữ liệu:
 * - TUYỆT ĐỐI không cache Firebase Auth / Firestore / Google APIs để tránh lệch dữ liệu realtime.
 * - HTML chính dùng chiến lược Network-First: có mạng luôn lấy bản mới, mất mạng dùng cache dự phòng đúng trang (app.html vs index.html).
 * - Tài nguyên tĩnh nội bộ (manifest, logo, icon) dùng Cache-First kèm làm mới nền.
 */
const CACHE_NAME = 'kdasar-pwa-v8';
const APP_SHELL = [
  './',
  './index.html',
  './manifest-public.json',
  './logo-kdasar.png',
  './favicon.ico',
  './favicon-48x48.png',
  './icon-192.png',
  './icon-512.png',
  './kdasar-hero.jpg',
  './kdasar-gate.jpg',
  './kdasar-bbq.jpg',
  './kdasar-villa.jpg',
  './kdasar-room-1bed.jpg',
  './kdasar-room-2bed.jpg',
  './kdasar-room-vip.jpg',
  './kdasar-dining.jpg',
  './kdasar-kitchen.jpg',
  './kdasar-room-view.jpg'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'firebase.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'firebasestorage.googleapis.com',
  'www.googleapis.com',
  'www.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Bỏ qua toàn bộ request Firebase / Auth / Firestore / non-http(s)
  if (!url.protocol.startsWith('http')) return;
  if (BYPASS_HOSTS.some((h) => url.hostname.endsWith(h))) return;

  // HTML / điều hướng: Network-First để cập nhật bản mới ngay khi có mạng
  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isNav) {
    const isInternalApp = /(?:^|\/)app\.html$/i.test(url.pathname);
    const offlineFallback = isInternalApp ? './app.html' : './index.html';
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match(offlineFallback) || caches.match('./index.html')))
    );
    return;
  }

  // Tài nguyên tĩnh cùng origin: Cache-First + cập nhật nền
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
  }
});
