// Skinavi Kern: Kartendaten -> Wegenetz -> Wegsuche. Ohne Oberfläche, läuft auch in Node.
'use strict';
const LAT0 = 47.4, LON0 = 12.66, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540;
const xy = (la, lo) => [(lo - LON0) * KX, (LAT0 - la) * KY];           // Meter, y nach Süden
const ll = p => [LAT0 - p[1] / KY, LON0 + p[0] / KX];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const bear = (a, b) => (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI + 360) % 360;
const turnOf = (a, b) => (b - a + 540) % 360 - 180;                    // -180..180, rechts positiv
const norm = s => (s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
const hm = s => { const [a, b] = s.split(':'); return a * 60 + +b };          // "08:30" -> Minuten
const mh = m => { m = Math.round(m); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(((m % 60) + 60) % 60).padStart(2, '0') };
const km = m => m < 995 ? (m < 1 ? 0 : Math.max(10, Math.round(m / 10) * 10)) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
const dur = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') };

// ---------- Daten entpacken ----------
function decode(json) {
  const line = g => { let y = 0, x = 0, z = 0; return g.split(' ').map(s => { const q = s.split(','); y += +q[0]; x += +q[1]; z += +q[2]; const p = xy(y / 1e5, x / 1e5); return [p[0], p[1], z] }) };
  const len = p => { let s = 0; for (let i = 1; i < p.length; i++)s += dist(p[i - 1], p[i]); return s };
  const lifts = json.lifts.map((l, i) => { const p = line(l.g); return { ...l, g: undefined, i, t: 'l', p, len: len(p), lo: p[0][2], hi: p.at(-1)[2] } });
  for (const l of lifts) if (l.teil) l.voll = lifts.find(x => x.id == l.id && !x.teil).i;
  const pistes = json.pistes.map((s, i) => { const p = line(s.g); return { ...s, g: undefined, i, t: 'p', p, len: len(p), key: pkey(s, p[0]) } });
  const pois = json.pois.map((o, i) => ({ ...o, i, p: xy(o.la, o.lo) }));
  // gleiche Nummer zusammenfassen: eine Piste kann aus vielen Abschnitten bestehen
  const runs = new Map();
  for (const s of pistes) {
    if (!s.key || s.area || s.con && !s.ref) continue; const r = runs.get(s.key);
    if (r) { r.len += s.len; r.d = Math.max(r.d, s.off ? s.d : Math.min(s.d, r.off ? r.d : s.d)); r.parts.push(s); r.hi = Math.max(r.hi, s.p[0][2]); r.lo = Math.min(r.lo, s.p.at(-1)[2]) }
    else runs.set(s.key, { key: s.key, ref: s.ref, name: s.name, d: s.d, off: s.off, reg: s.reg, len: s.len, parts: [s], hi: s.p[0][2], lo: s.p.at(-1)[2] });
  }
  return { lifts, pistes, pois, runs, off: json.off || {}, stand: json.stand, standK: json.standK || json.stand, standI: json.standI || json.stand };
}
// Schlüssel der Bewertungen, unverändert aus der ersten Fassung: Nummer oder Name, Z für die Schmittenhöhe, K für Kitzsteinhorn und Maiskogel, I für Ischgl und Samnaun.
// kx steht dort, wo sich zwei Pisten eine Nummer teilen, etwa Piste 7a und Skiroute 7a
function pkey(s, p0) { if (!s.ref && !s.name) return ''; if (s.reg == 'K' || s.reg == 'I') return norm(s.kx || s.ref || s.name) + s.reg; const z = p0[0] > 3000 && p0[1] > 4400; return norm(s.ref || s.name) + (z ? 'Z' : '') }

// Kitzsteinhorn und Maiskogel liegen südlich von allem anderen und sind mit dem Rest weder durch Lift noch Piste verbunden.
// Ischgl und Samnaun (I) liegen rund 180 km weiter westlich, dorthin führt auch kein Skibus
const regOf = p => p[0] < -1e5 ? 'I' : p[1] > 12500 ? 'K' : 'S';
// Hängen zwei Orte über Lifte, Pisten und Skibusse zusammen?
const netzOf = p => p[0] < -1e5 ? 'I' : 'S';
// Letzte Fahrt: bergab (h[2]) fahren manche Bahnen länger als bergauf (h[1])
const endH = (h, k) => k == 'd' && h[2] || h[1];

class Heap {
  constructor() { this.k = []; this.v = [] }
  get size() { return this.k.length }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const j = i - 1 >> 1; if (K[j] <= k) break; K[i] = K[j]; V[i] = V[j]; i = j } K[i] = k; V[i] = v }
  pop() { const K = this.k, V = this.v, rk = K[0], rv = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (k <= K[c]) break; K[i] = K[c]; V[i] = V[c]; i = c } K[i] = k; V[i] = v } return [rk, rv] }
}

// ---------- Netz ----------
// Kanten: k = 'p' Piste, 'l' Lift hoch, 'd' Lift hinunter, 'w' zu Fuß oder rutschen
function build(data) {
  const N = [], E = [], R = [], key = new Map(), grid = new Map(), S = 50;
  const node = (x, y, z) => { const k = Math.round(x * 2) + ',' + Math.round(y * 2); let i = key.get(k); if (i === undefined) { i = N.push([x, y, z]) - 1; E.push([]); R.push([]); key.set(k, i); const g = Math.floor(x / S) * 100003 + Math.floor(y / S); const c = grid.get(g); c ? c.push(i) : grid.set(g, [i]) } return i };
  const near = (p, r) => { const o = [], a0 = Math.floor((p[0] - r) / S), a1 = Math.floor((p[0] + r) / S), b0 = Math.floor((p[1] - r) / S), b1 = Math.floor((p[1] + r) / S); for (let a = a0; a <= a1; a++)for (let b = b0; b <= b1; b++) { const c = grid.get(a * 100003 + b); if (c) for (const i of c) { const q = dist(p, N[i]); if (q <= r) o.push([q, i]) } } return o.sort((x, y) => x[0] - y[0]) };
  const edge = (from, to, e) => { e.from = from; e.to = to; E[from].push(e); R[to].push(e) };
  // Laufzeit auf der Piste in Sekunden: gemütlich mit Pausen, auf flachen Stücken langsamer
  const ski = (L, dz, d) => { const g = -dz / (L || 1); const v = g < -.02 ? .7 : g < .03 ? 1.8 : g < .07 ? 4 : d >= 3 ? 5 : d == 2 ? 6.2 : 6.5; return L / v };
  const walk = (L, dz) => L / 1.05 + Math.max(0, dz) * 5 + Math.max(0, -dz) * .8;
  const own = new Map();                                             // Knoten -> Abschnitte
  for (const s of data.pistes) {
    if (s.area) continue; const n = [];
    s.p.forEach((q, i) => { if (i) { const o = s.p[i - 1], m = Math.ceil(dist(o, q) / 26); for (let k = 1; k < m; k++)n.push(node(o[0] + (q[0] - o[0]) * k / m, o[1] + (q[1] - o[1]) * k / m, o[2] + (q[2] - o[2]) * k / m)) } n.push(node(...q)) });
    s.n = n; for (const i of n) { const o = own.get(i); o ? o.push(s) : own.set(i, [s]) }
    for (let i = 1; i < n.length; i++) {
      const a = n[i - 1], b = n[i]; if (a == b) continue; const L = dist(N[a], N[b]), dz = N[b][2] - N[a][2];
      edge(a, b, { k: 'p', s, L, dz, t: ski(L, dz, s.d) });
      const flat = Math.abs(dz) / L < .05; if (s.con || s.two || flat) edge(b, a, { k: s.con || s.two ? 'p' : 'w', s: s.con || s.two ? s : null, L, dz: -dz, t: s.con || s.two ? ski(L, -dz, s.d) : walk(L, -dz) * 1.2 });
    }
  }
  for (const l of data.lifts) {
    l.a = node(...l.p[0]); l.b = node(...l.p.at(-1)); const t = l.min * 60;
    edge(l.a, l.b, { k: 'l', s: l, L: l.len, dz: l.hi - l.lo, t });
    if (l.both) edge(l.b, l.a, { k: 'd', s: l, L: l.len, dz: l.lo - l.hi, t });
  }
  const has = (i, j) => E[i].some(e => e.to == j);
  const link = (i, j, L) => { if (i == j || has(i, j)) return; const dz = N[j][2] - N[i][2]; edge(i, j, { k: 'w', L, dz, t: walk(L, dz) }) };
  // Pisten, die sich kreuzen oder nebeneinander liegen, ohne gemeinsamen Punkt
  for (const [i, ss] of own) {
    let best = new Map(); for (const [q, j] of near(N[i], 24)) { if (j == i) continue; const o = own.get(j); if (!o || o.some(x => ss.includes(x))) continue; const id = o[0]; if (!best.has(id)) best.set(id, [q, j]) }
    for (const [q, j] of best.values()) if (N[j][2] <= N[i][2] + 2.5) link(i, j, q);
  }
  // Pistenende und Pistenanfang an die Umgebung anschließen
  const fan = (i, r, cap, both, up) => { const seen = new Set(); let c = 0; for (const [q, j] of near(N[i], r)) { if (j == i || c >= cap) continue; const o = own.get(j)?.[0] || j; if (seen.has(o) || own.get(i)?.includes(o)) continue; seen.add(o); c++; const dz = N[j][2] - N[i][2]; if (dz < up) link(i, j, q); if (both && -dz < up) link(j, i, q) } };
  for (const s of data.pistes) if (s.n) { fan(s.n.at(-1), 85, 8, false, 6); fan(s.n[0], 60, 6, true, 6) }
  for (const l of data.lifts) { fan(l.a, 200, 14, true, 16); fan(l.b, 200, 14, true, 16) }
  // Stationen untereinander, auch zu Fuß durch den Ort
  const st = [...new Set(data.lifts.flatMap(l => [l.a, l.b]))];
  const imOrt = i => N[i][2] < (regOf(N[i]) == 'I' ? 1400 : 1160);
  for (const i of st) for (const j of st) { if (i == j) continue; const q = dist(N[i], N[j]), dz = Math.abs(N[i][2] - N[j][2]); if (q < 260 && dz < 30 || q < 900 && dz < 45 && imOrt(i) && imOrt(j)) link(i, j, q * 1.2) }
  // Skibus im Glemmtal, nur wenn es anders nicht geht: Viehhofen bis Lengau, 8:30 bis 17:00, alle 10 bis 30 Minuten
  const halt = Object.fromEntries(Object.entries(HALT).map(([k, h]) => { const a = node(...xy(h.la, h.lo), h.z); fan(a, 200, 14, true, 16); return [k, { ...h, a, t: 'h' }] })), by = r => data.lifts.find(l => l.ref == r) || halt[r], bus = { t: 'b', i: 'bus', ref: '', name: 'Skibus', hours: [510, 1010] }, stop = ['ZX1', 'I1', 'A1', 'H1', 'G1', 'D1', 'A10', 'B1', 'C1'].map(by).filter(Boolean);
  for (const a of stop) for (const b of stop) { if (a == b || 'ZX1I1'.includes(a.ref) && 'ZX1I1'.includes(b.ref)) continue; const L = dist(N[a.a], N[b.a]) * 1.25; if (L > 700) edge(a.a, b.a, { k: 'b', s: bus, L, dz: N[b.a][2] - N[a.a][2], t: L / 7.5 + 60, to2: b }) }
  // Busse mit Fahrplan, sie verbinden die Skigebiete
  for (const z of LINIEN) { const s = { t: 'b', i: 'b' + z.ref, ref: z.ref, name: z.name, alle: z.alle, gratis: z.gratis, teuer: z.teuer || 0 }; for (const [ab, frei, h] of z.fahrt) for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
    const [ra, ma, fa = 0] = h[i], [rb, mb, fb = 0, bis] = h[j], a = by(ra), b = by(rb); if (!a || !b) continue; const zeit = t => takt(t).filter(x => !bis || x <= hm(bis)).map(x => x + ma);
    edge(a.a, b.a, { k: 'b', s, L: dist(N[a.a], N[b.a]) * 1.25, dz: N[b.a][2] - N[a.a][2], t: (mb - ma + fb) * 60, to2: b, zt: zeit(ab), zf: zeit(frei || ab), fuss: fa, fussZu: fb }) } }
  // Ischgl und Samnaun: Manche Talabfahrten enden mitten im Ort, von dort geht es zu Fuß zur nächsten Station oder Haltestelle
  const orte = [...st, ...Object.values(halt).map(h => h.a)];
  for (const s of data.pistes) if (s.n && s.reg == 'I') {
    const e = s.n.at(-1), a = s.n[0]; if (!E[e].some(x => x.s != s)) orte.map(j => [dist(N[e], N[j]), j]).filter(x => x[0] < 900 && Math.abs(N[x[1]][2] - N[e][2]) < 80).sort((x, y) => x[0] - y[0]).slice(0, 2).forEach(([q, j]) => link(e, j, q * 1.25));
    if (!R[a].some(x => x.s != s)) near(N[a], 250).filter(x => !s.n.includes(x[1])).slice(0, 2).forEach(([q, j]) => link(j, a, q * 1.25));
  }
  const free = N.push([0, 0, 0]) - 1; E.push([]); R.push([]);        // Platz für den eigenen Standort abseits der Pisten
  return { N, E, R, near, own, lifts: data.lifts, bus, free };
}

// ---------- Busse zwischen den Gebieten ----------
// Haltestellen, an denen kein Lift steht. In Laret enden die Pisten 60 und 61
const HALT = { Laret: { la: 46.9593, lo: 10.39747, z: 1712, name: 'Samnaun Laret' } };
/* Fahrpläne Winter 2026/27 (Salzburg Verkehr, schmitten.at, kitzsteinhorn.at), gelesen am 1.1.2027.
   fahrt: [Abfahrten an der ersten Haltestelle, Abfahrten an Wochenenden und Feiertagen oder null, Haltestellen].
   Haltestelle: [Lift, Minuten ab der ersten, Fußweg zum Lift in Minuten, letzte Abfahrt der ersten Haltestelle mit diesem Halt].
   In Zell hält der Bus am Postplatz, von dort sind es einige Minuten zu Fuß bis zum cityXpress. */
const LINIEN = [
  { ref: '660', name: 'Bus 660', alle: 'alle 15 Minuten, mittags alle 30', gratis: 'mit Skipass gratis', fahrt: [
    ['7:50-11:20/15 11:50-14:20/30 14:35-17:20/15 18:20-20:20/60', null, [['Z4', 0, 5], ['Z1', 9], ['KMK', 21], ['KGJ1', 34, 0, '16:35']]],
    ['8:08-11:08/15 11:38-14:08/30 14:23-17:08/15 17:38', null, [['KGJ1', 0], ['KMK', 14], ['Z1', 25], ['Z4', 35, 5]]], ['18:54', '18:54-20:54/60', [['KMK', 0], ['Z4', 21, 5]]]] },
  { ref: '680', name: 'Bus 680', alle: 'etwa jede Stunde', gratis: 'gratis mit dem Guest Mobility Ticket deiner Unterkunft', teuer: 4000, fahrt: [
    ['8:22 8:52 9:52 10:52 11:22 12:22 13:22 13:52 14:22 14:52 15:22 15:52 16:22 17:22 18:22 19:22', '8:22-19:22/60', [['Z4', 0, 5], ['ZX1', 21], ['I1', 27], ['A1', 36]]],
    ['8:53 9:23 9:53 10:23 10:53 11:28 12:28 13:53 14:23 15:23 15:53 16:23 16:53 17:23 18:23 19:23', '9:23 10:23 11:28 12:28 13:23-19:23/60', [['A1', 0], ['I1', 5], ['ZX1', 11], ['Z4', 32, 5]]]] },
  { ref: '', name: 'Skibus', alle: 'alle 10 Minuten, mittags alle 20', gratis: 'mit Skipass gratis', fahrt: [
    ['8:51-11:31/10 11:51-14:51/20 15:01-16:51/10', null, [['ZX1', 0], ['I1', 9]]], ['9:00-11:20/10 11:40-14:40/20 14:50-17:00/10', null, [['I1', 0], ['ZX1', 8]]]] },
  { ref: '71', name: 'Bus 71', alle: 'alle 15 Minuten, mittags alle 30', gratis: 'mit Skipass gratis', fahrt: [
    ['8:21-10:51/15 11:26 11:51 12:26 12:51 13:21-14:21/30 14:36-16:51/15', null, [['Z4', 0], ['Z7', 5]]], ['8:40-10:40/15 11:10-14:10/30 14:25-17:10/15', null, [['Z7', 0], ['Z4', 4]]]] },
  { ref: 'D', name: 'Dorfbus', alle: 'alle 20 Minuten', gratis: 'gratis', fahrt: [['8:30-17:10/20', null, [['KMK', 0], ['KL1', 12]]], ['8:42-17:22/20', null, [['KL1', 0], ['KMK', 4]]]] },
  // Samnaun, gelesen am 2.1.2027 (Schweizer Fahrplan, gültig 19.12.2026 bis 2.4.2027, samnaun.ch). Täglich gleich
  { ref: '952', name: 'Skibus Samnaun', alle: 'alle 15 Minuten, früh alle 30', gratis: 'mit Skipass gratis', fahrt: [
    ['8:00 8:30-17:00/15', null, [['Laret', 0], ['YL1', 7]]], ['8:07-9:37/30 10:22-12:07/15 12:37-17:07/15', null, [['YL1', 0], ['YP2', 7, 1]]], ['8:00-9:30/30 10:15-12:00/15 12:30-17:00/15', null, [['Laret', 0], ['YP2', 14, 1]]],
    ['8:15-10:15/30 10:30-12:00/15 12:30-13:45/15 14:15-15:00/15 15:30-16:45/15', null, [['YP2', 0, 1], ['YL1', 7], ['Laret', 11]]], ['7:52 8:22-16:52/15', null, [['YL1', 0], ['Laret', 4]]]] }
];
// "8:08-9:08/15 11:38" -> alle Abfahrten in Minuten
const takt = s => s.split(' ').flatMap(x => { const [v, n] = x.split('/'), [a, b] = v.split('-').map(hm); return b ? Array.from({ length: Math.floor((b - a) / n) + 1 }, (_, i) => a + i * n) : [a] });
// Wochenende oder Feiertag in Salzburg im Winter. Am 24. und 31.12. gilt der Samstagsfahrplan
const feiertag = d => d.getDay() % 6 == 0 || ['12-8', '12-24', '12-25', '12-26', '12-31', '1-1', '1-6'].includes(d.getMonth() + 1 + '-' + d.getDate()) || d.toLocaleDateString('sv') == '2027-03-29';
// Nächste Abfahrt einer Busverbindung ab der Minute t, samt Fußweg zur Haltestelle. undefined, wenn heute keiner mehr fährt
const abfahrt = (e, t, o = {}) => (o.frei ? e.zf : e.zt).find(x => x >= t + e.fuss + 1);

// ---------- Kosten ----------
/* o = { lvl: 1..3, pace: Faktor, wait: Sekunden Anstehen, shut(kante): true = gesperrt, open(lift): [auf, zu] Minuten oder null,
         pref: Set Pistenschlüssel, treu: eine Piste, die ganz gefahren werden soll, avoid: Set, rate: {}, t0: Startzeit in Minuten, buf: Puffer in Minuten } */
const secs = (e, o) => e.k == 'b' ? e.t + 600 : e.k == 'l' || e.k == 'd' ? e.t + (o.wait ?? 180) : e.k == 'p' ? e.t * (o.pace || 1) : e.t;
function cost(e, o) {
  const t = secs(e, o); if (e.k == 'b') return t * 2 + 2400 + (e.s.teuer || 0); if (e.k == 'w') return t * 1.7 + 4; if (e.k == 'l') return t + 60; if (e.k == 'd') return t * 1.6 + 420;
  const d = e.s.d, lvl = o.lvl || 2; let c = t; if (d == 4) c = t * 40 + 200; else if (d > lvl + 1) c = t * 40 + 300; else if (d > lvl) c = t * 9 + e.L * .6; if (o.treu) return e.s.key == o.treu ? t * .15 : c * 3 + e.L * .3;
  if (o.pref?.has(e.s.key)) c *= .45; if (o.avoid?.has(e.s.key)) c *= 2.2; const r = o.rate?.[e.s.key]; if (r) c *= 1 + (3 - r) * .09; return c;
}
const SWAP = 40;                                                     // Sekunden, die ein Pistenwechsel in der Suche kostet
// Startknoten: Umgebung des Standorts. Steht man auf einer Piste, zählt fast nur sie. Weiter oben liegende Punkte kosten Aufstieg.
function starts(g, p, r = 260) {
  let a = g.near(p, r); if (!a.length) return []; const on = a[0][0] < 40, z = on ? g.N[a[0][1]][2] : p[2] ?? g.N[a[0][1]][2];
  if (!on || r > 300) { const seen = new Map(); a = a.filter(([, i]) => { const s = g.own.get(i)?.[0] || i, c = seen.get(s) || 0; seen.set(s, c + 1); return c < 4 }) } a = a.slice(0, on && r <= 300 ? 60 : 160); return a.map(([q, i]) => [(on ? q < 12 ? q * .4 : q < 45 ? q * 2 - 19 : q * 6 - 200 : q * 1.4) + Math.max(0, g.N[i][2] - z - 3) * 7, i, q]);
}
/* Wegsuche. from: [x,y,z?] oder {n: knoten}; goal: Knoten, Map(Knoten -> Zusatzkosten) oder Set.
   Liefert { edges, start, time, cost, end } oder null. */
// Steht man weiter weg oder an einem Rest ohne Anschluss, wird der Umkreis größer
function find(g, from, goal, o = {}) { return from.n !== undefined ? search(g, from, goal, o) : search(g, from, goal, o) || search(g, from, goal, { ...o, reach: 800 }) }
function search(g, from, goal, o) {
  const goals = goal instanceof Map ? goal : new Map((goal instanceof Set ? [...goal] : [goal]).map(i => [i, 0]));
  const n = g.N.length, D = new Float64Array(n).fill(Infinity), T = new Float64Array(n), B = new Array(n), K = new Array(n), W = new Map(), h = new Heap(), done = new Uint8Array(n);
  const st = from.n !== undefined ? [[0, from.n, 0]] : starts(g, from, o.reach || 260); if (!st.length) return null;
  const t0 = o.t0 ?? 0; for (const [c, i, q] of st) if (c < D[i]) { D[i] = c; T[i] = q / 1.2; h.push(c, i) }
  let best = null, bc = Infinity;
  while (h.size) {
    const [c, i] = h.pop(); if (c > D[i] || done[i]) continue; done[i] = 1; if (c >= bc) break;
    if (goals.has(i)) { const x = c + goals.get(i); if (x < bc) { bc = x; best = i } }
    for (const e of g.E[i]) {
      if (done[e.to] || o.shut?.(e)) continue; let w = 0, bus = null;
      if (e.zt) { if (o.open) { const now = t0 + T[i] / 60; bus = abfahrt(e, now, o); if (bus === undefined) continue; w = (bus - now) * 60 - 600 } }   // echte Wartezeit statt der pauschalen zehn Minuten
      else if (o.open && (e.k == 'l' || e.k == 'd' || e.k == 'b')) { const h2 = e.s.hours || o.open(e.s), now = t0 + T[i] / 60; if (h2) { if (now + (o.wait ?? 180) / 60 > endH(h2, e.k) - (o.buf ?? 0)) continue; if (now < h2[0]) w = (h2[0] - now) * 60 } }
      const key = e.k == 'p' ? e.s.key || K[i] : e.k == 'w' ? K[i] : ''; if (e.k == 'p' && K[i] && key != K[i]) w += SWAP;   // jeder Pistenwechsel ist eine Ansage: lieber auf einer Piste bleiben
      const x = c + cost(e, o) + w; if (x < D[e.to]) { D[e.to] = x; T[e.to] = T[i] + secs(e, o) + (e.k == 'p' && K[i] && key != K[i] ? w - SWAP : w); B[e.to] = e; K[e.to] = key; if (bus != null) W.set(e.to, bus); h.push(x, e.to) }
    }
  }
  if (best == null) return null; const edges = []; let i = best; while (B[i]) { const e = B[i]; edges.unshift(e.zt && W.has(i) ? { ...e, ab: W.get(i) } : e); i = e.from }
  return { edges, start: i, end: best, time: T[best], cost: bc };
}
// Ein Lift, der zwei Berge fast eben verbindet, darf von beiden Seiten genommen werden (Reckmoos Nord I)
const quer = l => l.both && Math.abs(l.hi - l.lo) < 90 && l.len > 300;
/* Ganze Runde als ein Weg. stops: [{lift, pref}] oder [{goal: Map|Knoten, name, treu}]. Liefert { edges, start, time, marks: [Kantenindex am Ende jeder Etappe] }.
   Etappenlifte, die stehen, werden übersprungen (aus), ebenso solche, die nicht oder zu spät erreichbar sind (weg).
   late = erster Lift, der vorher schließt, fail = Etappe, ab der es nicht weitergeht */
function plan(g, from, stops, o = {}) {
  const edges = [], marks = [], aus = [], weg = [], letzte = stops.length - 1; let late = null, time = 0, start = null, t0 = o.t0 ?? 0, pref = o.pref0 || null;
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i]; if (s.lift && o.shut) { const e = [...g.E[s.lift.a], ...g.E[s.lift.b]].find(e => e.s == s.lift); if (!e || o.shut(e)) { aus.push(s.lift); marks.push(edges.length); pref = s.pref || pref; continue } }
    const goal = s.lift ? new Map(quer(s.lift) ? [[s.lift.a, 0], [s.lift.b, 0]] : [[s.lift.a, 0]]) : s.goal;
    const r = find(g, from, goal, { ...o, t0, pref: pref || o.pref, treu: s.treu }); if (!r) { if (s.lift && i < letzte) { weg.push(s.lift); marks.push(edges.length); continue } return edges.length ? { edges, start, time, marks, aus, weg, late, fail: i } : null }
    const h = s.lift && o.open?.(s.lift); if (h && t0 + (r.time + (o.wait ?? 180)) / 60 > h[1]) { late ||= s.lift; if (i < letzte) { weg.push(s.lift); marks.push(edges.length); continue } return edges.length ? { edges, start, time, marks, aus, weg, late, fail: i } : null }
    if (start == null) start = r.start; edges.push(...r.edges); time += r.time; t0 += r.time / 60; let at = r.end;
    if (s.lift) { const e = g.E[at].find(e => e.s == s.lift && (e.k == 'l' || e.k == 'd')); const w = h && t0 < h[0] ? (h[0] - t0) * 60 : 0; edges.push(e); const x = secs(e, o) + w; time += x; t0 += x / 60; at = e.to }
    marks.push(edges.length); pref = s.pref; from = { n: at };
  }
  if (start == null) return null; return { edges, start, time, marks, aus, weg, late, end: from.n };
}
/* Wie plan(), aber ohne Sackgasse: Reicht der Tag nicht mehr für alle Lifte, fallen die letzten Etappen vor dem Ziel weg.
   kurz = Zahl der dafür gestrichenen Etappen */
function planRest(g, from, stops, o = {}) {
  const r = plan(g, from, stops, o), n = stops.length, end = stops[n - 1]; if (r && r.fail == null || n < 2 || end.lift) return r;
  let lo = 0, hi = r ? r.fail : 0, best = null; for (let i = 0; i < n - 1; i++) if (!stops[i].lift) lo = i + 1;
  while (lo <= hi) { const k = (lo + hi) >> 1, q = plan(g, from, [...stops.slice(0, k), end], o); if (q && q.fail == null) { best = { k, q }; lo = k + 1 } else hi = k - 1 }
  if (!best || best.k >= n - 1) return r; const { k, q } = best, m = q.marks, v = k ? m[k - 1] : 0; q.marks = [...m.slice(0, k), ...Array(n - 1 - k).fill(v), m[k]]; q.kurz = n - 1 - k; q.late ||= r?.late; q.aus = [...new Set([...r?.aus || [], ...q.aus])]; return q;
}
// Der längste zusammenhängende Zug einer Piste, Abschnitte in Fahrtrichtung
function zug(parts) {
  let best = [], bl = -1; for (const s of parts) { const o = [s], left = new Set(parts); left.delete(s); let c = s, L = s.len; for (;;) { const e = c.p.at(-1), n = [...left].map(x => [dist(x.p[0], e), x]).filter(x => x[0] < 60).sort((a, b) => a[0] - b[0] || b[1].len - a[1].len)[0]?.[1]; if (!n) break; left.delete(n); o.push(c = n); L += n.len } if (L > bl) { bl = L; best = o } } return best;
}
// Steht man abseits, beginnt der Weg mit einem Stück bis zum Netz
function approach(g, p, r) {
  const q = g.N[r.start], L = dist(p, q); if (L < 32) return r; g.N[g.free] = [p[0], p[1], p[2] ?? q[2]]; const dz = p[2] == null ? 0 : q[2] - p[2];
  r.edges = [{ k: 'w', L, dz, t: L / 1.05 + Math.max(0, dz) * 5, from: g.free, to: r.start }, ...r.edges]; r.marks = r.marks?.map(x => x + 1); r.time += L / 1.05; r.start = g.free; return r;
}
// Alle Wege von einem Knoten aus, für die Rundenplanung
function tree(g, from, o = {}) {
  const n = g.N.length, D = new Float64Array(n).fill(Infinity), T = new Float64Array(n), B = new Array(n), h = new Heap(); D[from] = 0; h.push(0, from);
  while (h.size) { const [c, i] = h.pop(); if (c > D[i]) continue; if (o.max && T[i] > o.max) continue; for (const e of g.E[i]) { if (o.nolift && e.k != 'p' && e.k != 'w' || o.shut?.(e)) continue; const x = c + cost(e, o); if (x < D[e.to]) { D[e.to] = x; T[e.to] = T[i] + secs(e, o); B[e.to] = e; h.push(x, e.to) } } }
  return { D, T, path: i => { if (D[i] == Infinity) return null; const p = []; while (B[i]) { p.unshift(B[i]); i = B[i].from } return p } };
}
/* Späteste Abfahrtszeit je Knoten (Minuten), damit das Ziel bis `end` erreicht wird und jeder Lift noch läuft.
   o.ski: nach dieser Minute fährt man nicht mehr Ski, nur noch Bus. Rechnet vom Ziel rückwärts. -Infinity heißt: von dort kommt man heute nicht mehr hin. */
function latest(g, goal, end, o = {}) {
  const goals = goal instanceof Map ? goal : new Map([[goal, 0]]), n = g.N.length, L = new Float64Array(n).fill(-Infinity), h = new Heap();
  for (const [i, x] of goals) { L[i] = end - x / 60; h.push(-L[i], i) }
  while (h.size) {
    const [k, i] = h.pop(); if (-k < L[i]) continue;
    for (const e of g.R[i]) {
      if (o.shut?.(e)) continue; if (e.k == 'p' && (e.s.d == 4 || e.s.d > (o.lvl || 2))) continue;
      let t = (o.ski && e.k != 'b' && e.k != 'w' ? Math.min(L[i], o.ski) : L[i]) - secs(e, o) / 60;
      if (e.zt) { const z = o.frei ? e.zf : e.zt, a = z.findLast(x => x <= L[i] - e.t / 60); if (a == null) continue; t = a - e.fuss - 1 - (a == z.at(-1) ? o.buf ?? 0 : 0) }
      else if (e.k == 'l' || e.k == 'd' || e.k == 'b') { const w = e.s.hours || o.open?.(e.s); if (w) t = Math.min(t, endH(w, e.k) - (o.buf ?? 0) - (o.wait ?? 180) / 60) }
      if (t > L[e.from]) { L[e.from] = t; h.push(-t, e.from) }
    }
  }
  return L;
}

// ---------- Wegbeschreibung ----------
const DNAME = ['', 'blau', 'rot', 'schwarz', 'Skiroute'];
// Nummer am Lift: In Ischgl steht intern ein Y davor, weil es A1, B1 und so weiter auch in Saalbach gibt
const nr = l => l.reg == 'I' ? l.sh : l.ref;
const piste = s => (s.d == 4 ? 'Skiroute ' : 'Piste ') + s.ref;
const label = s => { if (!s) return ''; if (s.t == 'b' || s.t == 'h') return s.name; if (s.t == 'l') return s.ref && !/^[ZK]/.test(s.ref) ? nr(s) + ' ' + s.name : s.name; return s.ref ? piste(s) : s.name || 'Verbindung' };
function legs(g, r) {
  if (!r) return []; let o = [];
  for (const e of r.edges) {
    const id = e.k == 'b' ? 'b' + e.to : e.k == 'w' ? 'w' : e.k == 'p' ? 'p' + (e.s.ref ? e.s.key : e.s.con || !e.s.name ? '~' : e.s.key) : e.k + e.s.i; const l = o.at(-1);
    if (l && l.id == id && (e.k == 'p' || e.k == 'w')) { l.L += e.L; l.t += e.t; l.dz += e.dz; l.e.push(e); l.pts.push(g.N[e.to]) }
    else o.push({ id, k: e.k, s: e.s, L: e.L, t: e.t, dz: e.dz, e: [e], pts: [g.N[e.from], g.N[e.to]] });
  }
  // Schnipsel einsammeln: kurze Übergänge und kurze namenlose Stücke gehören zum Nachbarn
  const join = (a, b) => { a.L += b.L; a.t += b.t; a.dz += b.dz; a.e.push(...b.e); a.pts.push(...b.pts.slice(1)) };
  for (let pass = 0; pass < 3; pass++) {
    const q = []; for (let i = 0; i < o.length; i++) {
      const l = o[i], v = q.at(-1), n = o[i + 1];
      const small = l.k == 'w' && l.L < 45 || l.k == 'p' && (l.id == 'p~' && l.L < 160 || l.L < 45);
      if (v && v.id == l.id && (l.k == 'p' || l.k == 'w')) { join(v, l); continue }
      if (small && v && v.k == 'p' && (!n || n.k == 'p' || n.k == 'w')) { join(v, l); continue }
      if (small && n && n.k == 'p') { const m = { ...n, L: l.L + n.L, t: l.t + n.t, dz: l.dz + n.dz, e: [...l.e, ...n.e], pts: [...l.pts, ...n.pts.slice(1)] }; o[i + 1] = m; continue }
      if (small && l.k == 'w' && (v || n) && l.L < 30) { if (v && (v.k == 'p' || v.k == 'w')) { join(v, l); continue } }
      q.push(l);
    } o = q;
  }
  const at = (p, m) => { let s = 0; for (let i = 1; i < p.length; i++) { s += dist(p[i - 1], p[i]); if (s >= m) return p[i] } return p.at(-1) };
  let done = 0;
  o.forEach((l, i) => {
    const v = o[i - 1]; l.from = done; done += l.L; l.turn = 0; l.steep = 0;
    if (l.k == 'p') { for (let a = 0, b = 0, L = 0, z = 0; b < l.e.length; b++) { L += l.e[b].L; z += l.e[b].dz; while (L - l.e[a].L > 90) { L -= l.e[a].L; z -= l.e[a].dz; a++ } if (L > 60) l.steep = Math.max(l.steep, -z / L * 100) } }
    if (v && (v.k == 'p' || v.k == 'w') && (l.k == 'p' || l.k == 'w')) {
      const back = [...v.pts].reverse(), a = bear(at(back, 45), v.pts.at(-1)), b = bear(l.pts[0], at(l.pts, 55)); l.turn = turnOf(a, b);
      // Gabelung: führt die bisherige Piste daneben weiter, sagt die App "halten" statt nichts
      const n = l.e[0].from; let alt = null; for (const [, j] of g.near(g.N[n], 30)) for (const e of g.E[j]) if (e.k == 'p' && e.s != l.s && e.s.key != l.s?.key && !l.pts.includes(g.N[e.to])) { let k = e.to, s = e.L; for (let c = 0; c < 6 && s < 60; c++) { const f = g.E[k].find(x => x.k == 'p' && x.s == e.s && x.to != e.from); if (!f) break; s += f.L; k = f.to } if (s > 30) { const w = turnOf(b, bear(g.N[n], g.N[k])); if (Math.abs(w) > 18 && Math.abs(w) < 130 && (alt == null || Math.abs(w) < Math.abs(alt))) alt = w } }
      l.fork = alt == null ? 0 : alt > 0 ? -1 : 1;                       // -1 links halten, 1 rechts halten
    }
  });
  return o;
}
function dirWord(l) { const t = l.turn; if (t > 130 || t < -130) return 'scharf ' + (t > 0 ? 'rechts' : 'links'); if (t > 32) return 'rechts'; if (t < -32) return 'links'; if (l.fork) return l.fork < 0 ? 'links halten' : 'rechts halten'; return 'geradeaus' }
const mitBus = s => /^Bus/.test(s.name) ? 'Mit ' + s.name : 'Mit dem ' + s.name;
// Text einer Etappe: gesprochen (say) und kurz (short)
function say(l) {
  if (l.k == 'w') return `${km(l.L)} zum Anschluss`; if (l.k == 'l') return `Mit ${label(l.s)} hochfahren`; if (l.k == 'd') return `Mit ${label(l.s)} hinunterfahren`; if (l.k == 'b') return `${mitBus(l.s)} zu ${label(l.e[0].to2)}`;
  const w = dirWord(l), b = l.id == 'p~' ? 'die Verbindung' : label(l.s) + (l.s.ref ? '' : ''); return `${w[0].toUpperCase() + w.slice(1)} auf ${b}, ${km(l.L)}`;
}
// Liftnummer -> Lift
const liftBy = (data, ref) => data.lifts.find(l => l.ref.toLowerCase() == String(ref).toLowerCase()) || null;
const runName = r => (r.ref ? piste(r) : r.name) + ({ I: parseInt(r.ref) >= 60 || /Laret|Compatsch|Musella/.test(r.name) ? ' (Samnaun)' : ' (Ischgl)', Z: ' (Schmitten)', K: parseInt(r.ref) >= 30 ? ' (Kaprun)' : ' (Kitzsteinhorn)' }[r.reg] || '');
// Projektion eines Punktes auf eine Linie: [Abstand, Strecke bis dort, Höhe, Segment]
function onLine(p, w) { let b = [1e9, 0, 0, 0], s = 0; for (let i = 1; i < w.length; i++) { const a = w[i - 1], c = w[i], x = c[0] - a[0], y = c[1] - a[1], L = Math.hypot(x, y), t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (L * L))) : 0, q = Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); if (q < b[0]) b = [q, s + t * L, (a[2] ?? 0) + t * ((c[2] ?? 0) - (a[2] ?? 0)), i]; s += L } return b }

if (typeof module != 'undefined') module.exports = { HALT, nr, piste, netzOf, LINIEN, takt, feiertag, abfahrt, mitBus, LAT0, LON0, KX, KY, xy, ll, dist, bear, turnOf, norm, hm, mh, km, dur, decode, pkey, regOf, endH, build, find, plan, planRest, zug, quer, starts, approach, tree, latest, legs, say, dirWord, label, liftBy, runName, onLine, secs, cost, Heap, DNAME };
