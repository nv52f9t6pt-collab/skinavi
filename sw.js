// Skinavi offline: App und Pistendaten sofort aus dem Speicher, neue Fassung im Hintergrund. Kacheln bleiben über Updates hinweg.
const C = 'skinavi-8a', KARTE = 'karte-skinavi', ML = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl';
const F = ['./', 'style.css', 'js/core.js', 'js/data.js', 'js/huts.js', 'js/menu.js', 'js/nav.js', 'js/plan.js', 'js/live.js', 'js/map.js', 'js/ui.js', 'js/app.js', 'js/anfahrt.js', 'js/kameras.js', 'js/pages.js', 'data/ski.json', 'manifest.webmanifest', 'icon.svg', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(async c => { await c.addAll(F.map(u => new Request(u, { cache: 'reload' }))); const alt = (await caches.keys()).some(k => k.startsWith('skinavi-') && k != C);
  // Kartenbibliothek: bei schlechtem Netz die Kopie der alten Fassung übernehmen. Fehlt beides, bleibt die alte Fassung aktiv
  await Promise.all([ML + '.js', ML + '.css'].map(async u => { try { await c.add(new Request(u, { mode: 'cors' })) } catch (f) { const h = await caches.match(u); if (h) await c.put(u, h); else if (alt) { await caches.delete(C); throw f } } }));
}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('skinavi-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const kachel = u => u.hostname == 'mapsneu.wien.gv.at' || u.hostname == 'wmts.geo.admin.ch' || u.hostname == 's3.amazonaws.com' && u.pathname.startsWith('/elevation-tiles-prod/');
let n = 0; async function knapp() { if (++n % 200) return; const c = await caches.open(KARTE), k = await c.keys(); if (k.length > 12000) await Promise.all(k.slice(0, k.length - 11000).map(x => c.delete(x))) }
// Kein Netz und Kachel fehlt: passenden Ausschnitt aus einer gröberen gespeicherten Kachel vergrößern
async function ersatz(c, url) {
  // basemap.at zählt Zeile vor Spalte, swisstopo Spalte vor Zeile
  const m = url.match(/^(.*\/(google)?3857\/)(\d+)\/(\d+)\/(\d+)\.(jpeg|png)$/); if (!m) return null; const z = +m[3], g = m[2], [y, x] = g ? [+m[4], +m[5]] : [+m[5], +m[4]];
  for (let n = 1; n < 6 && z - n > 8; n++) { const h = await c.match(`${m[1]}${z - n}/${g ? `${y >> n}/${x >> n}` : `${x >> n}/${y >> n}`}.${m[6]}`); if (!h) continue; const b = await createImageBitmap(await h.blob()), k = 2 ** n, s = b.width / k, q = new OffscreenCanvas(256, 256); q.getContext('2d').drawImage(b, (x % k) * s, (y % k) * s, s, s, 0, 0, 256, 256); return new Response(await q.convertToBlob({ type: 'image/jpeg', quality: .8 }), { headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*' } }) }
  return null;
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method != 'GET') return;
  if (kachel(u)) return e.respondWith(caches.open(KARTE).then(async c => {
    const h = await c.match(r.url); if (h) return h; const p = fetch(r); p.then(x => x.ok && c.put(r.url, x.clone()).then(knapp)).catch(() => { });
    const x = await Promise.race([p.catch(() => null), new Promise(y => setTimeout(y, 5000))]); if (x) return x; return await ersatz(c, r.url).catch(() => null) || p;
  }));
  if (u.href.startsWith(ML)) return e.respondWith(caches.open(C).then(async c => { const h = await c.match(u.href); if (h) return h; const x = await fetch(r); if (x.ok) e.waitUntil(c.put(u.href, x.clone())); return x }));
  if (u.origin != location.origin) return;
  // Eigene Dateien: gespeicherte Fassung sofort. Eine neue Fassung kommt als Ganzes über einen neuen Speichernamen.
  e.respondWith(caches.open(C).then(async c => { const h = await c.match(r, { ignoreSearch: true }) || (r.mode == 'navigate' ? await c.match('./') : null); if (h) return h; const x = await fetch(r); return x }));
});
