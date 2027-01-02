// Hängt die Silvretta Arena Ischgl/Samnaun (Region I) an data/ski.json an. Die vorhandenen Lifte, Pisten und Orte bleiben unverändert,
// auch ihre Reihenfolge, weil das Handy Lifte über ihre Nummer in der Liste merkt.
// Aufruf: node tools/ischgl.js <ways.json> <pois.json> <hoehen.json> <bergfex.json>   (Overpass, Overpass, Höhen je Weg, Listen vom bergfex-Schneebericht)
// Nummern, Namen und Farben kommen von bergfex, Lage und Verlauf von OpenStreetMap. Liftkürzel beginnen mit Y, weil A1, B1 und so weiter in Saalbach schon vergeben sind.
const fs = require('fs'), path = require('path'), [ways, orte, hoehen, bf] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const ZIEL = path.join(__dirname, '../data/ski.json'), J = JSON.parse(fs.readFileSync(ZIEL, 'utf8'));
const KX = 111320 * Math.cos(47 * Math.PI / 180) / 1e5, KY = 1.1054, d2 = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX), lang = G => G.reduce((s, p, i) => i ? s + d2(G[i - 1], p) : 0, 0);
for (const k of ['lifts', 'pistes', 'pois']) J[k] = J[k].filter(x => x.reg != 'I');
const W = new Map(ways.elements.map(e => [e.id, e])), log = [], strich = s => s.replace(/\s+[-–]\s+/g, ' – ').replace(/\s+/g, ' ').trim();
// Nummer bei bergfex: [OSM-Wege vom Tal zum Berg, Nummer in der Live-Karte, Art, falls nicht Gondel, Sessel oder Schlepplift]
const LIFTE = {
  A1: [[22995030, 1547810965], 32800], A2: [[142587945], 32801], A3: [[1547810647, 22995063], 32802], B1: [[22995191], 32805], B2: [[22995115], 32807], B3: [[22995110], 32808], B4: [[32345117], 32809], B5: [[142587944], 32810], B6: [[142602715], 32811], B7: [[142602716], 32812], B8: [[22995188], 32813], B9: [[337696666], 32814], B10: [[142602713], 32806],
  C1: [[1453169988], 32816], C2: [[1595913518], 32817], C3: [[1453169986], 32818], C4: [[31909729], 32819], C5: [[83705826], 32820], D1: [[22995077], 32822], D2: [[22995076], 32823], E1: [[22995122], 32826], E2: [[29132347], 32827], E3: [[22995123], 32828], E4: [[32317428], 32829], E5: [[245326282], 32830], F1: [[32346046], 32836], F2: [[306691770], 32837], G1: [[142605511], 32846], G2: [[32320200], 32847],
  L1: [[22995144], 34464], L2: [[26385251], 32858], M1: [[22995180], 32861], M2: [[22995179], 32862], N1: [[22995155], 32864], N2: [[22995175], 32865], N3: [[32595247], 32866], N4: [[22995164], 32867], N5: [[136937642], 32868], N6: [[22995152], 32869], O1: [[22995103], 32873], O2: [[29408062], 32874], O4: [[22995104], 32875], P1: [[142587943], 32878], P2: [[142587941], 32879], P3: [[1582514768], 32880]
};
// Silvretta- und Fimbabahn halten auf halber Höhe. Dort steigt man nach den Pisten 1 und 3 wieder ein
const MITTE = { A1: 1, A3: 1 };
const thin = P => { const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; let m = 0, mi = -1; const A = P[a], B = P[b], x = (B[1] - A[1]) * KX, y = (B[0] - A[0]) * KY, L = x * x + y * y; for (let i = a + 1; i < b; i++) { const px = (P[i][1] - A[1]) * KX, py = (P[i][0] - A[0]) * KY, t = L ? Math.max(0, Math.min(1, (px * x + py * y) / L)) : 0; const e = Math.max(Math.hypot(px - t * x, py - t * y) / 1.5, Math.abs(P[i][2] - A[2] - t * (B[2] - A[2])) / 2); if (e > m) { m = e; mi = i } } if (m > 1) { keep[mi] = 1; st.push([a, mi], [mi, b]) } } return P.filter((_, i) => keep[i]) };
const enc = P => { let a = 0, b = 0, c = 0; return P.map(p => { const y = Math.round(p[0]), x = Math.round(p[1]), z = Math.round(p[2]), s = [y - a, x - b, z - c].join(); a = y; b = x; c = z; return s }).join(' ') };
const lifts = [], pistes = [], pois = [];
for (const l of bf.lifte) {
  const L = LIFTE[l.k]; if (!L) { log.push('Lift ohne Verlauf: ' + l.k + ' ' + l.n); continue }
  const T = L[0].map(id => { let G = hoehen.w[id]; if (!G) throw Error('Lift fehlt: ' + l.k); return G[0][2] > G.at(-1)[2] && l.k != 'G2' ? [...G].reverse() : G }), t = W.get(L[0][0]).tags;
  const kind = /Pendel/.test(l.art) ? /cable_car/.test(t.aerialway) ? 'pendel' : 'gondel' : /Sessel/.test(l.art) ? 'sessel' : /Zauber/.test(l.art) ? 'band' : 'schlepp', v = { pendel: 7, gondel: 6, sessel: 5, schlepp: 2.6, band: .7 }[kind], both = /pendel|gondel/.test(kind) ? 1 : 0;
  const name = { L1: 'Doppelstöckige Pendelbahn', L2: 'Luftseilbahn Ravaisch', N3: 'Milolift' }[l.k] || l.n, du = String(t['aerialway:duration'] || '').replace(',', '.'), mi = du.includes(':') ? +du.split(':')[0] + +du.split(':')[1] / 60 : +du;
  const mk = (ref, name, G, min, x = {}) => lifts.push({ id: L[0].at(-1), ref, name, sh: l.k, kind, reg: 'I', both, min: +min.toFixed(1), seats: parseInt(t['aerialway:occupancy']) || parseInt(l.art) || 0, warm: t['aerialway:heating'] == 'yes' ? 1 : 0, haube: t['aerialway:bubble'] == 'yes' ? 1 : 0, im: String(L[1]), ...x, g: enc([G[0], ...G.slice(1, -1).filter((_, i) => i % 6 == 5), G.at(-1)]) });
  const G = T.flatMap((g, i) => i ? g.slice(1) : g), len = lang(G), s = len / mi / 60, ok = mi && s < 13 && s > 1.5, min = ok ? mi : len / v / 60 + .5; if (!ok) log.push(`Fahrzeit geschätzt: ${l.k} ${name} ${min.toFixed(1)} min` + (mi ? ` (OSM ${mi})` : ''));
  if (T.length > 1) log.push(`${l.k}: Fuge der Sektionen ${Math.round(d2(T[0].at(-1), T[1][0]))} m`); mk('Y' + l.k, name, G, min); if (MITTE[l.k]) mk('Y' + l.k + 'm', name + ' ab Mittelstation', T[1], min * lang(T[1]) / len, { teil: 1 });
}
// ---------- Pisten ----------
const FARBE = { leicht: 1, mittel: 2, schwer: 3, Skiroute: 4 }, B = new Map(); for (const p of bf.pisten) { if (!p.k) continue; const k = (p.art == 'Skiroute' ? 'r' : '') + p.k; (B.get(k) || B.set(k, []).get(k)).push(p) }
const NAMEN = { 1: 'Idalp – Ischgl', '40c': 'Gampenalp', 72: 'Greitspitze – Piste 72a', '1a': 'Talabfahrt vom Pardatschgrat' };
// OSM-Weg, dessen Nummer fehlt oder nicht stimmt
const REF = { 30962244: '72a', 32346889: '20', 32347351: '23', 1382956340: '80', 1382956342: '41', 259193846: '42', 681251367: '42', 777171491: 'Mathon', 480236698: 'Musella' };
const TEIL = { 275729068: '13eleven', 275729069: '13eleven', 32346675: '34unten' };
const D = { novice: 1, easy: 1, intermediate: 2, advanced: 3, expert: 3 };
for (const e of ways.elements) {
  const t = e.tags || {}, R = hoehen.w[e.id]; if (!R || !/downhill|connection/.test(t['piste:type'] || '')) continue;
  const area = t.area == 'yes' || R.length > 3 && d2(R[0], R.at(-1)) < 1, route = /freeride/.test(t['piste:difficulty'] || '') || t['piste:grooming'] == 'backcountry'; let ref = REF[e.id] || (t['piste:ref'] || t.ref || '').split(/[,;\/]/)[0].trim(), n = t['piste:name'] || t.name || '';
  if (/Rennstrecke/.test(n) || area && route || route && !ref) { log.push(`ausgelassen: ${e.id} ${n || 'Skiroute ohne Nummer'}`); continue }
  const P = !ref ? null : route ? B.get('r' + ref) : B.get(ref) || bf.pisten.filter(p => !p.k && p.n.includes(ref)).map(p => ({ ...p, n: 'Übungspisten ' + ref })).slice(0, 1), kx = TEIL[e.id] || (route ? 'skiroute' + ref : ''), con = t['piste:type'] == 'connection' || /^(Dorfstrasse|Südstrasse|Verbindung)$/.test(n); if (ref && !P?.length) log.push('nicht bei bergfex: ' + ref + ' ' + e.id + ' ' + (t['piste:difficulty'] || ''));
  const b = P && (TEIL[e.id] == '13eleven' ? P.find(p => p.art == 'schwer') : TEIL[e.id] == '34unten' ? P.find(p => p.art == 'mittel') : P[0]), d = con && !ref ? 1 : b ? FARBE[b.art] : D[t['piste:difficulty']] || 2; if (/^Übung/.test(b?.n || '')) { ref = ''; n = b.n } else if (b) n = NAMEN[ref] || strich(b.n); else if (/^\d|^Verbindung$|strasse$/.test(n)) n = '';
  if (b && D[t['piste:difficulty']] && D[t['piste:difficulty']] != d && !route) log.push(`Farbe ${ref}: OSM ${t['piste:difficulty']}, bergfex ${b.art}`);
  let G = R; const dz = G.at(-1)[2] - G[0][2], len = lang(G), two = t['piste:oneway'] == 'no' || t.oneway == 'no', rev = !area && !con && !two && dz > 12 && dz / len > .03; if (rev) { G = [...G].reverse(); log.push('gedreht: ' + ref + ' ' + e.id + ' ' + Math.round(dz) + ' m') }
  pistes.push({ id: e.id, ref, name: n, d, reg: 'I', con: con ? 1 : 0, area: area ? 1 : 0, off: b ? 1 : 0, two: two ? 1 : 0, rev: rev ? 1 : 0, ...(kx ? { kx } : {}), g: enc(thin(G)) });
}
for (const [k, p] of B) if (/^r?\d/.test(k) && !pistes.some(s => s.ref == k.replace('r', '') && (s.d == 4) == (k[0] == 'r'))) log.push('Piste ohne Verlauf: ' + p[0].art + ' ' + k.replace('r', '') + ' ' + p[0].n);
// ---------- Orte ----------
// Hütten: Name in OSM -> [Name in der App, Nummer in der Live-Karte]
const HUT = { 'Sattel': ['Alp Trida Sattel', 32799], 'Alp Trida': ['Alp Trida', 32804], 'Skihaus Alp Trida': ['Skihaus Alp Trida', 32815], 'Alp Bella': ['Alp Bella', 32821], 'Salaas': ['Salaas', 32825], 'Idalp-Panorama': ['Idalp Panorama', 32835], 'Alpenhaus': ['Alpenhaus', 32845], 'Pardorama': ['Pardorama', 32849], 'Höllboden': ['Höllboden', 32851], 'Vider Alp': ['Vider Alp', 32854], 'Schwarzwand': ['Schwarzwand', 32855], 'Paznauner Thaya': ['Paznauner Thaya', 32856], 'Berghotel Bodenalpe': ['Bodenalpe', 32860], 'Ischgl Slope Food': ['Ischgl Slope Food', 32863], 'Bergrestaurant Gampenalpe': ['Gampenalpe', 32872] };
const pts = [...lifts, ...pistes].flatMap(o => { let y = 0, x = 0; return o.g.split(' ').map(s => { const q = s.split(','); y += +q[0]; x += +q[1]; return [y, x] }) }), nah = (p, r) => pts.some(b => d2(b, p) < r), da = new Set();
for (const e of orte.elements) {
  const t = e.tags, c = e.center || e, p = [c.lat * 1e5, c.lon * 1e5], z = hoehen.p[e.type + e.id], n = t.name || '', add = (k, n, x = {}) => pois.push({ k, n, la: +c.lat.toFixed(5), lo: +c.lon.toFixed(5), z, reg: 'I', ...x }), tel = t.phone || t['contact:phone'], web = t.website || t['contact:website'], h = HUT[n];
  if (h && /restaurant|fast_food|cafe|bar/.test(t.amenity || '') && z > 1800) { if (da.has(n)) continue; da.add(n); add('hut', h[0], { im: String(h[1]), ...(tel ? { tel: tel.split(';')[0].trim() } : {}), ...(web ? { web } : {}) }) }
  else if (t.amenity == 'toilets') { if (nah(p, 250)) add('wc', 'WC') }
  else if (t.amenity == 'parking') { if (n && !/private|no/.test(t.access || '') && nah(p, 900)) add('park', n) }
  else if (t.natural == 'peak') { const H = Math.round(+t.ele || z); if (n && H > 2100 && nah(p, 1800)) add('peak', n, { z: H }) }
  else if (t.place == 'village' || /^(Laret|Ravaisch)$/.test(n) && t.place) add('ort', n == 'Samnaun' ? 'Samnaun Dorf' : n);
  else if (t.emergency == 'mountain_rescue') add('hilfe', /Ischgl/.test(n) ? 'Bergrettung Ischgl' : 'Pistenrettung Idalp');
  else if (t.emergency == 'defibrillator') { if (t.access != 'no' && nah(p, 400)) add('hilfe', 'Defibrillator') }
  else if (t.tourism == 'viewpoint') { if (n && nah(p, 200)) add('blick', n) }
}
for (const n in HUT) if (!da.has(n)) log.push('Hütte fehlt: ' + n);
J.lifts.push(...lifts); J.pistes.push(...pistes); J.pois.push(...pois); J.standI = process.env.STAND || new Date().toISOString().slice(0, 10); fs.writeFileSync(ZIEL, JSON.stringify(J));
console.log(log.join('\n')); console.log(lifts.length, 'Lifte', pistes.length, 'Pisten', JSON.stringify(pois.reduce((o, p) => (o[p.k] = (o[p.k] || 0) + 1, o), {})));
console.log(lifts.map(l => { const q = l.g.split(' ').map(s => s.split(',').map(Number)); return `${l.sh} ${l.name} ${l.kind} ${l.min}min ${q[0][2]}-${q.reduce((a, b) => a + b[2], 0)} ${l.seats}` }).join('; '));
