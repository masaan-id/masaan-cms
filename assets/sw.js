/* Masaan — service worker file publik dinamis.
   Hanya mencegat GET /sitemap.xml, /feed.xml, /robots.txt di origin ini.
   Isi terbaru ditulis dashboard ke IndexedDB (cmsMasaanFiles) setiap data
   berubah, jadi artikel baru langsung muncul di URL itu di browser yang
   sudah pernah membuka situs/dashboard ini. Bila belum ada isi tersimpan,
   permintaan diteruskan ke file statis bawaan.
   Catatan jujur: mesin pencari & perangkat lain tidak menjalankan service
   worker ini — mereka melihat file statis sampai backend produksi
   (Workers + D1 + R2) membuat sitemap/feed server-side. */
const FILES = {
  '/sitemap.xml': 'application/xml; charset=utf-8',
  '/feed.xml': 'application/rss+xml; charset=utf-8',
  '/robots.txt': 'text/plain; charset=utf-8'
};
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
function readFile(path) {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open('cmsMasaanFiles', 1); } catch (_) { resolve(null); return; }
    req.onupgradeneeded = () => { try { req.result.createObjectStore('files'); } catch (_) {} };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction('files', 'readonly');
        const get = tx.objectStore('files').get(path);
        get.onsuccess = () => resolve(typeof get.result === 'string' && get.result ? get.result : null);
        get.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    };
  });
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  let url;
  try { url = new URL(e.request.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  const type = FILES[url.pathname];
  if (!type) return; /* selain 3 file publik ini: lewat biasa, tidak dicegat */
  e.respondWith((async () => {
    const body = await readFile(url.pathname);
    if (body) {
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-CMS-File': 'dinamis' }
      });
    }
    /* Belum ada isi dinamis (dashboard belum dibuka di browser ini):
       sajikan versi dasar dengan link ABSOLUT mengikuti origin ini,
       bukan link relatif file statis. Isi artikel/sitemap lengkap
       menyusul sesudah dashboard menulis versi dinamisnya. */
    const origin = self.location.origin;
    let fallback = null;
    if (url.pathname === '/feed.xml') {
      fallback = '<?xml version="1.0" encoding="UTF-8"?>\n'
        + '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
        + '<atom:link href="' + origin + '/feed.xml" rel="self" type="application/rss+xml"/>'
        + '<title>Artikel Terbaru</title><link>' + origin + '/artikel</link>'
        + '<description>Artikel terbaru</description><language>id</language>'
        + '</channel></rss>';
    } else if (url.pathname === '/robots.txt') {
      fallback = 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /login/\n'
        + 'Sitemap: ' + origin + '/sitemap.xml\n';
    } else if (url.pathname === '/sitemap.xml') {
      fallback = '<?xml version="1.0" encoding="UTF-8"?>\n'
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + '  <url><loc>' + origin + '/</loc></url>\n</urlset>';
    }
    if (fallback) {
      return new Response(fallback, {
        status: 200,
        headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-CMS-File': 'dasar-absolut' }
      });
    }
    return fetch(e.request);
  })());
});
