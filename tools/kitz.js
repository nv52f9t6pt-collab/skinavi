// Hängt Kitzsteinhorn, Maiskogel und Lechnerberg (Region K) an data/ski.json an. Die vorhandenen Lifte, Pisten und Orte bleiben unverändert,
// auch ihre Reihenfolge, weil das Handy Lifte über ihre Nummer in der Liste merkt.
// Aufruf: node tools/kitz.js <ways.json> <pois.json> <hoehen.json> <feed.json>   (Overpass, Overpass, Höhen je Weg, Live-Karte)
const fs = require('fs'), path = require('path'), [ways, orte, hoehen, feed] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const ZIEL = path.join(__dirname, '../data/ski.json'), J = JSON.parse(fs.readFileSync(ZIEL, 'utf8'));
const KX = 111320 * Math.cos(47.4 * Math.PI / 180) / 1e5, KY = 1.1054, d2 = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);
const arr = x => Array.isArray(x) ? x : Object.values(x || {}), lang = G => G.reduce((s, p, i) => i ? s + d2(G[i - 1], p) : 0, 0);
for (const k of ['lifts', 'pistes', 'pois']) J[k] = J[k].filter(x => x.reg != 'K');
// OSM-Weg: [Kennung, Name wie am Lift, Kurzname fürs Schild, Art, fährt auch hinunter, Nummer in der Live-Karte]
const LIFTE = {
  15503046: ['KGJ1', 'Gletscherjet 1', 'GJ 1', 'gondel', 1, 97488], 14498552: ['KPB', 'Panoramabahn', 'Panorama', 'gondel', 1, 97432], 14498567: ['KGJ2', 'Gletscherjet 2', 'GJ 2', 'gondel', 1, 97434], 14805170: ['KLW', 'Langwiedbahn', 'Langwied', 'sessel', 0, 97433],
  382642033: ['KGJ3', 'Gletscherjet 3', 'GJ 3', 'gondel', 1, 97486], 382642034: ['KGJ4', 'Gletscherjet 4', 'GJ 4', 'gondel', 1, 97487], 23231644: ['KGB', 'Gipfelbahn', 'Gipfel', 'gondel', 1, 97621], 49438343: ['KGS', 'Gletschershuttle', 'Shuttle', 'gondel', 1, 97435],
  14498553: ['KKR', 'Kristallbahn', 'Kristall', 'sessel', 0, 97439], 14498563: ['KSB', 'Schmiedingerbahn', 'Schmied.', 'sessel', 0, 97491], 14498555: ['KSK1', 'Sonnenkarbahn 1', 'Sonne 1', 'sessel', 0, 97436], 104907176: ['KSK2', 'Sonnenkarbahn 2', 'Sonne 2', 'sessel', 0, 97437],
  463028521: ['KKL1', 'Kitzlift 1', 'Kitz 1', 'schlepp', 0, 97442], 463028520: ['KKL2', 'Kitzlift 2', 'Kitz 2', 'schlepp', 0, 97443], 463028522: ['KML', 'Maurerlift', 'Maurer', 'schlepp', 0, 97444], 49438345: ['KMK1', 'Magnetköpfllift', 'Magnet', 'schlepp', 0, 97440], 431615939: ['KSH', 'Schneehasenlift', 'Hase', 'schlepp', 0, 97441],
  673539308: ['KMK', 'MK Maiskogelbahn', 'MK', 'gondel', 1, 97496], 673539309: ['K3K', '3K K-onnection', '3K', 'gondel', 1, 97499], 14804031: ['KAB', 'Almbahn', 'Almbahn', 'sessel', 0, 97446], 462979775: ['KM1', 'Maisilift 1', 'Maisi 1', 'schlepp', 0, 97445], 1300051635: ['KM2', 'Maisilift 2', 'Maisi 2', 'schlepp', 0, 97445],
  462979776: ['KL1', 'Lechnerberglift 1', 'Lechner 1', 'schlepp', 0, 97447], 462979777: ['KL2', 'Lechnerberglift 2', 'Lechner 2', 'schlepp', 0, 97447]
};
const thin = P => { const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; let m = 0, mi = -1; const A = P[a], B = P[b], x = (B[1] - A[1]) * KX, y = (B[0] - A[0]) * KY, L = x * x + y * y; for (let i = a + 1; i < b; i++) { const px = (P[i][1] - A[1]) * KX, py = (P[i][0] - A[0]) * KY, t = L ? Math.max(0, Math.min(1, (px * x + py * y) / L)) : 0; const e = Math.max(Math.hypot(px - t * x, py - t * y) / 1.5, Math.abs(P[i][2] - A[2] - t * (B[2] - A[2])) / 2); if (e > m) { m = e; mi = i } } if (m > 1) { keep[mi] = 1; st.push([a, mi], [mi, b]) } } return P.filter((_, i) => keep[i]) };
const enc = P => { let a = 0, b = 0, c = 0; return P.map(p => { const y = Math.round(p[0]), x = Math.round(p[1]), z = Math.round(p[2]), s = [y - a, x - b, z - c].join(); a = y; b = x; c = z; return s }).join(' ') };
// Amtliche Farbe je Pistennummer aus der Live-Karte
const OFF = new Map(); for (const s of arr(feed.slopes)) { const m = String(s.popup?.title).match(/^(\d+[a-z]?)\s+(.+)/); if (m) OFF.set(m[1], [{ easy: 1, medium: 2, difficult: 3 }[s.popup.difficulty], m[2]]) }
const D = { novice: 1, easy: 1, intermediate: 2, advanced: 3, expert: 3 }, lifts = [], pistes = [], log = [], NAME = {};
for (const e of ways.elements) { const t = e.tags, r = t['piste:ref'] || t.ref, n = t['piste:name'] || t.name; if (t['piste:type'] && r && n) NAME[r] = n }
for (const e of ways.elements) {
  const t = e.tags, R = hoehen.w[e.id], L = LIFTE[e.id]; if (!R) continue;
  if (L) {
    let G = R; if (G[0][2] > G.at(-1)[2]) G = [...G].reverse(); const len = lang(G), du = String(t['aerialway:duration'] || '').replace(',', '.'), m = du.includes(':') ? +du.split(':')[0] + +du.split(':')[1] / 60 : +du, v = L[3] == 'gondel' ? 6 : L[3] == 'sessel' ? 5 : 2.6, ok = m && len / m / 60 < 11 && len / m / 60 > 1.5;
    if (!ok) log.push('Fahrzeit geschätzt: ' + L[1]);
    lifts.push({ id: e.id, ref: L[0], name: L[1], sh: L[2], kind: L[3], reg: 'K', both: L[4], min: +(ok ? m : len / v / 60 + .5).toFixed(1), seats: parseInt(t['aerialway:occupancy']) || 0, warm: t['aerialway:heating'] == 'yes' ? 1 : 0, haube: t['aerialway:bubble'] == 'yes' ? 1 : 0, im: String(L[5]), g: enc([G[0], ...G.slice(1, -1).filter((_, i) => i % 6 == 5), G.at(-1)]) }); continue;
  }
  if (!t['piste:type']) continue; const con = t['piste:type'] == 'connection'; let ref = (t['piste:ref'] || t.ref || '').split(/[,;\/]/)[0].trim();
  // Freeride-Routen X1 bis X5 bleiben draußen: ungesichertes Gelände, dorthin darf die App nicht führen. Ice Arena ist eine Schneespielfläche
  if (t['piste:difficulty'] == 'freeride' || t['piste:grooming'] == 'backcountry' || /Ice Arena/.test(t.name || '')) { log.push('ausgelassen: ' + (ref || '') + ' ' + (t.name || '')); continue }
  const o = OFF.get(ref), P = R, area = t.area == 'yes' || P.length > 3 && d2(P[0], P.at(-1)) < 1, d = con ? 1 : o?.[0] || D[t['piste:difficulty']] || 2; if (o && D[t['piste:difficulty']] != o[0]) log.push(`Farbe ${ref}: OSM ${t['piste:difficulty']}, amtlich ${o[0]}`);
  let G = P; const dz = G.at(-1)[2] - G[0][2], len = lang(G), rev = !area && !con && dz > 12 && dz / len > .03; if (rev) { G = [...G].reverse(); log.push('gedreht: ' + ref + ' ' + e.id) }
  pistes.push({ id: e.id, ref, name: t['piste:name'] || t.name || o?.[1] || '', d, reg: 'K', con: con ? 1 : 0, area: area ? 1 : 0, off: o ? 1 : 0, two: t['piste:oneway'] == 'no' || t.oneway == 'no' ? 1 : 0, rev: rev ? 1 : 0, g: enc(thin(G)) });
}
// Hütten: Name in OSM -> [Name am Haus, Nummer in der Live-Karte]
const HUT = { 'Alpincenter': ['Alpincenter', 97510], 'Gletschermühle': ['Gletschermühle', 97511], 'Gipfelrestaurant': ['Gipfel Restaurant', 97512], 'Krefelder Hütte': ['Krefelder Hütte', 97513], 'Häuslalm': ['Häuslalm', 97514], 'Kitz900m': ['kitz900m', 97515], 'Gasthaus & Jausenstation Stangerbauer': ['Berggasthof Stangerbauer', 97516], 'Maiskogelalm': ['Maiskogel Alm Ranch', 97517], 'Jausenstation Unteraigen': ['Jausenstation Unteraigen', 97518], 'Saulochalm': ['Sauloch Alm', 97519], 'Glocknerblick': ['Glocknerblick', 97520], 'Maisi Alm': ['Maisi Alm', 97523], 'Eisbär Bar': ['Eisbär Bar', 97524] };
const pts = [...lifts, ...pistes].flatMap(o => { let y = 0, x = 0; return o.g.split(' ').map(s => { const q = s.split(','); y += +q[0]; x += +q[1]; return [y, x] }) }), nah = (p, r) => pts.some(b => d2(b, p) < r), pois = [], da = new Set();
const alt = (k, p) => J.pois.some(o => o.k == k && d2([o.la * 1e5, o.lo * 1e5], p) < 60);
for (const e of orte.elements) {
  const t = e.tags, c = e.center || e, p = [c.lat * 1e5, c.lon * 1e5], z = hoehen.p[e.type + e.id], n = t.name || '', B = { la: +c.lat.toFixed(5), lo: +c.lon.toFixed(5), z, reg: 'K' }, tel = t.phone || t['contact:phone'], web = t.website || t['contact:website'], h = HUT[n];
  const add = (k, n, x = {}) => { if (!alt(k, p)) pois.push({ k, n, ...B, ...x }) };
  if (h) { if (da.has(n)) continue; da.add(n); add('hut', h[0], { im: String(h[1]), ...(tel ? { tel } : {}), ...(web ? { web } : {}) }) }
  else if (t.amenity == 'toilets') { if (nah(p, 250)) add('wc', 'WC') }
  else if (t.amenity == 'parking') { if (/^P\d$/.test(n) && c.lat < 47.24 && nah(p, 700)) add('park', 'Parkplatz Kitzsteinhorn ' + n) }
  else if (t.natural == 'peak') { const H = Math.round(+t.ele || z); if (n && H > 1500) add('peak', n, { z: H }) }
  else if (t.place == 'village' || t.place == 'town') add('ort', n);
  else if (t.emergency == 'mountain_rescue') add('hilfe', 'Bergrettung ' + (/Kaprun/.test(n) ? 'Kaprun' : 'Maiskogel'));
  else if (t.emergency == 'defibrillator') { if (nah(p, 400)) add('hilfe', 'Defibrillator') }
  else if (t.tourism == 'viewpoint') { if (n && n != 'Ort' && nah(p, 200)) add('blick', n) }
}
for (const n in HUT) if (!da.has(n)) log.push('Hütte fehlt: ' + n); for (const id in LIFTE) if (!lifts.some(l => l.id == id)) log.push('Lift fehlt: ' + LIFTE[id][1]); for (const r of OFF.keys()) if (!pistes.some(p => p.ref == r && !p.area)) log.push('Piste fehlt: ' + r);
J.lifts.push(...lifts); J.pistes.push(...pistes); J.pois.push(...pois); J.standK = process.env.STAND || new Date().toISOString().slice(0, 10); fs.writeFileSync(ZIEL, JSON.stringify(J));
console.log(log.join('\n')); console.log(lifts.length, 'Lifte', pistes.length, 'Pisten', JSON.stringify(pois.reduce((o, p) => (o[p.k] = (o[p.k] || 0) + 1, o), {}))); console.log(lifts.map(l => { const q = l.g.split(' ').map(s => s.split(',').map(Number)); return `${l.name} ${l.min}min ${q[0][2]}-${q.reduce((a, b) => a + b[2], 0)} ${l.seats}` }).join('; '));
