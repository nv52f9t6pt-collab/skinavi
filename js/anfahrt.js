// Skinavi Anfahrt: mit dem Auto oder mit Bus und Bahn bis zur passenden Talstation, ab dort auf Ski
'use strict';
/* Straßen: OSRM auf dem Server von FOSSGIS. Erlaubt ist höchstens eine Anfrage pro Sekunde, mit Nennung
   und Link zum Fehlermelden. Gefragt wird nur, wenn jemand eine Anfahrt öffnet, fertige Strecken bleiben gespeichert. */
const OSRM = 'https://routing.openstreetmap.de/routed-car/', punkt5 = p => { const [a, b] = ll(p); return b.toFixed(4) + ',' + a.toFixed(4) };
let osrmT = 0, osrmQ = Promise.resolve();
const osrm = pfad => osrmQ = osrmQ.catch(() => { }).then(async () => {
  const w = osrmT + 1100 - Date.now(), c = new AbortController(); if (w > 0) await new Promise(y => setTimeout(y, w)); osrmT = Date.now(); const t = setTimeout(() => c.abort(), 15000);
  try { const r = await fetch(OSRM + pfad, { signal: c.signal, referrerPolicy: 'origin', credentials: 'omit' }); if (!r.ok) throw Error('HTTP ' + r.status); const j = await r.json(); if (j.code != 'Ok') throw Error(j.code); return j } finally { clearTimeout(t) }
});
// Streckenzug aus der Antwort, Format „polyline“ mit fünf Nachkommastellen
function linie(s) { const o = []; let i = 0, a = 0, b = 0; const z = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5 } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1 }; while (i < s.length) { a += z(); b += z(); o.push(xy(a / 1e5, b / 1e5)) } return o }
// Strecke über mehrere Punkte: { pts, m, s }. Gespeicherte Strecken gelten 30 Tage, ohne Netz auch länger
async function strasse(P) {
  const key = P.map(punkt5).join(';'), L = get('strassen', {}), h = L[key], aus = x => ({ pts: linie(x.g), m: x.m, s: x.s }); if (h && (Date.now() - h.t < 2592e6 || !navigator.onLine)) return aus(h);
  let weit = 0; for (let i = 1; i < P.length; i++) weit += dist(P[i - 1], P[i]);
  try { const r = (await osrm(`route/v1/driving/${key}?overview=${weit > 4e4 ? 'simplified' : 'full'}&geometries=polyline`)).routes[0], x = { g: r.geometry, m: Math.round(r.distance), s: Math.round(r.duration), t: Date.now() }, N = get('strassen', {}); N[key] = x; for (const k of Object.keys(N).sort((a, b) => N[a].t - N[b].t).slice(0, -30)) delete N[k]; set('strassen', N); return aus(x) } catch (e) { if (h) return aus(h); throw e }
}
// Fahrzeiten von einem Punkt zu mehreren Zielen in Sekunden
const fahrzeiten = async (a, Z) => (await osrm(`table/v1/driving/${[a, ...Z].map(punkt5).join(';')}?sources=0&annotations=duration`)).durations[0].slice(1);

// ---------- Talstation zum Ziel ----------
// Nächster Parkplatz an der Talstation, sonst die Talstation selbst
const parkBei = T => data.pois.filter(o => o.k == 'park' && o.n && !/^Bus/.test(o.n)).map(o => [dist(o.p, T.l.p[0]), o]).filter(x => x[0] < 420).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
/* Talstationen, von denen man auf Ski zum Ziel kommt: [{ T, ski (Sekunden), r }]. Steht das Ziel selbst im Tal, nur diese */
function talZuZiel(goal) {
  const s = goal.stops[0], zp = s.p || s.lift?.p[0] || g.N[s.goal instanceof Map ? [...s.goal.keys()][0] : s.goal], netz = zielNetz(goal), A = talOrte(data).filter(T => netzOf(T.l.p[0]) == netz).map(T => [dist(T.l.p[0], zp), T]).sort((a, b) => a[0] - b[0]);
  if (A[0][0] < 350) return [{ T: A[0][1], ski: 0, da: 1 }]; const o = planOpts(goal, { t0: 540, buf: 0 }), zu = e => e.k == 'b' || o.shut?.(e), out = [];
  for (const [, T] of A.slice(0, 9)) { const r = plan(g, { n: T.l.a }, goal.stops.slice(0, 1), { ...o, shut: zu }); if (r && r.fail == null) out.push({ T, ski: r.time }) }
  if (!out.length) for (const [, T] of A.slice(0, 9)) { const r = plan(g, { n: T.l.a }, goal.stops.slice(0, 1), { ...o, shut: e => e.k == 'b', open: null }); if (r && r.fail == null) out.push({ T, ski: r.time, zu: 1 }) }
  return out;
}
// Steht jemand oben am Berg, beginnt die Autofahrt beim Auto
const amBergOben = p => { const T = talVon(data, p); if (!T || !inArea(p)) return false; const z = p[2] ?? g.near(p, 700).map(x => g.N[x[1]][2])[0]; return z > T.l.p[0][2] + 130 };
// Startpunkt auf der Straße: { p, name, gps }. ab = null heißt ausdrücklich: mein Standort
function startStrasse(ab, mit) {
  const ort = s => { const L = s.typ == 'lift' && data.lifts[s.i], T = L && talOrte(data).find(t => t.l == L); if (T) return { p: L.p[0], name: T.ort }; const o = startOrt(s, null); if (o) return { p: o.from.n === undefined ? o.from : g.N[o.from.n], name: o.name }; if (s.typ == 'auto' && car) return { p: homeP(), name: 'Auto' }; if (s.typ == 'poi') return { p: data.pois[s.i].p, name: data.pois[s.i].n }; return s.p ? { p: s.p, name: s.n || 'Punkt auf der Karte' } : null };
  if (ab) return ort(ab); if (pos) return mit == 'auto' && car && ab === undefined && netzOf(car) == netzOf(pos) && amBergOben(pos) ? { p: homeP(), name: 'Auto' } : { p: pos, name: 'Mein Standort', gps: 1 }; if (ab === null) return null; const m = get('startA', null); return m ? ort(m) : car ? { p: homeP(), name: 'Auto' } : null;
}

// ---------- Busse und Bahn ----------
/* Haltestellen ohne Lift. Die Bahnhöfe liegen ungefähr, die Bahnlinie ist auf der Karte nur angedeutet */
const BAHNHOF = { POST: ['Zell am See Postplatz', 47.32332, 12.796], ZELL: ['Zell am See Bahnhof', 47.3217, 12.7969], STJ: ['St. Johann in Tirol', 47.5204, 12.4225], KIT: ['Kitzbühel', 47.4539, 12.3908], WOE: ['Wörgl Hauptbahnhof', 47.4914, 12.0606], IBK: ['Innsbruck Hauptbahnhof', 47.2633, 11.4011], LAN: ['Landeck-Zams Bahnhof', 47.1475, 10.5765] };
const GLEIS = { 'ZELL-STJ': [[47.4262, 12.8285], [47.4405, 12.745], [47.4699, 12.6236], [47.4773, 12.5435]], 'KIT-WOE': [[47.446, 12.315], [47.4487, 12.25], [47.4495, 12.159]], 'WOE-IBK': [[47.3886, 11.7787], [47.283, 11.51]], 'IBK-LAN': [[47.2956, 11.0741], [47.2391, 10.854], [47.2063, 10.737]] };
/* Bahn nach den Fahrplanbildern 201 und 400 der ÖBB (gültig ab 13.12.2026), Bus 260 nach dem Aushang des Paznauntaler
   Verkehrsunternehmens (26.11.2026 bis 2.5.2027), gelesen am 2.1.2027. Nur Fahrten, die täglich verkehren.
   Aufbau wie LINIEN, dazu als viertes Feld der letzte Gültigkeitstag: Ab 8.2.2027 fahren die Railjets auf geänderten Zeiten */
const TICKET = 'Ticket bei der ÖBB kaufen', BAHN_BIS = '2027-02-07', FERN = [
  // Skibus im Glemmtal: Postbus-Aushang 19.12.2026 bis 29.3.2027, gelesen am 2.1.2027. Ab 15.3. fällt ein Teil weg, deshalb endet er hier am 14.3.
  { ref: '', name: 'Skibus Glemmtal', alle: 'alle 10 bis 20 Minuten', gratis: 'mit Skipass gratis', fahrt: [
    ['7:41 8:11-8:41/10', null, [['ZX1', 0], ['I1', 9], ['A1', 19], ['B3', 30], ['C1', 34]], '2027-03-14'], ['9:00 9:10-16:10/20 16:20-16:40/10', null, [['I1', 0], ['A1', 10], ['B3', 21], ['C1', 25]], '2027-03-14'], ['17:00', null, [['I1', 0], ['A1', 8]], '2027-03-14'], ['17:00', null, [['I1', 0], ['B3', 19]], '2027-03-14'],
    ['8:10 8:20 9:15-9:45/15 9:50 9:55 10:10 10:30 10:35 10:55 11:35 12:15 13:35 14:10 14:15 14:45 14:55 15:10 15:15 15:30 15:35 15:55 16:10', null, [['A1', 0], ['B3', 11], ['C1', 15]], '2027-03-14'],
    ['8:55 9:00-9:30/15 9:35 9:40 9:55 10:15 10:20 10:40 11:10 11:20 12:00 13:20 13:55 14:00 14:30 14:40 14:55 15:15 15:20 15:40 15:55', null, [['C1', 0], ['B3', 5], ['A1', 13]], '2027-03-14'],
    ['8:25-8:45/10 9:05-10:25/20 10:35 10:45-15:25/20 15:35 15:45 16:05-16:25/10', null, [['C1', 0], ['B3', 5], ['A1', 15], ['I1', 23]], '2027-03-14'], ['16:35-17:05/10', null, [['C1', 0], ['B3', 5], ['A1', 15], ['I1', 23], ['ZX1', 31]], '2027-03-14']] },
  { ref: 'IR', name: 'InterRegio', zug: 1, alle: 'jede Stunde', gratis: TICKET, fahrt: [['7:45-12:45/60 14:45-21:45/60', null, [['ZELL', 0], ['STJ', 42], ['KIT', 48], ['WOE', 84]]], ['7:51-11:51/60 13:51-20:51/60', null, [['WOE', 0], ['KIT', 33], ['STJ', 42], ['ZELL', 83]]]] },
  { ref: 'S8', name: 'S-Bahn S8', zug: 1, alle: 'jede Stunde', gratis: TICKET, fahrt: [['7:03-22:03/60', null, [['ZELL', 0], ['STJ', 46], ['KIT', 54], ['WOE', 95]]], ['5:22-22:22/60', null, [['WOE', 0], ['KIT', 37], ['STJ', 47], ['ZELL', 95]]]] },
  { ref: 'EC', name: 'EuroCity', zug: 1, alle: 'einmal am Tag ohne Umsteigen', gratis: TICKET, fahrt: [['13:50', null, [['ZELL', 0], ['STJ', 39], ['KIT', 47], ['WOE', 80], ['IBK', 117], ['LAN', 161]]], ['11:27', null, [['LAN', 0], ['IBK', 54], ['WOE', 83], ['KIT', 113], ['STJ', 124], ['ZELL', 162]]]] },
  { ref: 'RJ', name: 'Railjet', zug: 1, alle: 'etwa jede Stunde', gratis: TICKET, fahrt: [['7:19 9:19-14:19/60 16:19-19:19/60', null, [['WOE', 0], ['IBK', 27], ['LAN', 72]], BAHN_BIS], ['8:15 20:15', null, [['WOE', 0], ['IBK', 31], ['LAN', 76]], BAHN_BIS], ['7:27-10:27/60 12:27-18:27/60', null, [['LAN', 0], ['IBK', 50], ['WOE', 74]], BAHN_BIS]] },
  { ref: '260', name: 'Bus 260', alle: 'alle 30 Minuten', gratis: 'mit Skipass und Skiausrüstung gratis', fahrt: [['6:25', null, [['LAN', 0], ['YA2', 38, 4], ['YA1', 43, 1]]], ['6:55', null, [['LAN', 0], ['YA2', 49, 4], ['YA1', 54, 1]]], ['7:40', null, [['LAN', 0], ['YA2', 43, 4], ['YA1', 49, 1]]], ['8:10-19:40/30', null, [['LAN', 0], ['YA2', 52, 4], ['YA1', 57, 1]]],
    ['6:28', null, [['YA1', 0, 1], ['YA2', 5, 4], ['LAN', 49]]], ['7:15', null, [['YA1', 0, 1], ['YA2', 5, 4], ['LAN', 53]]], ['7:55-19:55/30', null, [['YA1', 0, 1], ['YA2', 6, 4], ['LAN', 56]]]] }];
const haltOrt = r => { const B = BAHNHOF[r]; if (B) return { p: xy(B[1], B[2]), name: B[0] }; const H = HALT[r]; if (H) return { p: xy(H.la, H.lo), name: H.name }; const l = liftBy(data, r); return { p: l.p[0], name: label(l), l } };
const gleis = (a, b) => (GLEIS[a + '-' + b] || [...(GLEIS[b + '-' + a] || [])].reverse()).map(q => xy(...q));
const mitLinie = l => l.zug ? l.name : l.name + (l.ref || l.name != 'Skibus' ? '' : ' Viehhofen');
/* Früheste Ankunft an allen Haltestellen. von: Punkt, t0: Minuten seit Mitternacht, tag: Datum.
   In Zell zählt der Postplatz als eigene Haltestelle, sonst kostet das Umsteigen dort den Fußweg zum cityXpress und zurück.
   Gesucht wird nach Uhrzeit, jedes Einsteigen zählt wie vier Minuten, damit unnötige Umstiege wegfallen */
function busPlan(von, t0, tag) {
  const O1 = new Map(), frei = feiertag(tag), heute = tag.toLocaleDateString('sv'), linien = [...LINIEN, ...FERN].map(L => ({ L, fahrt: L.fahrt.filter(f => !f[3] || f[3] >= heute).map(([a, b, H]) => [a, b, H.map(e => e[0] == 'Z4' && e[2] ? ['POST', e[1], 0, e[3]] : e)]) })); for (const { fahrt } of linien) for (const [, , H] of fahrt) for (const [r] of H) if (!O1.has(r)) O1.set(r, haltOrt(r));
  const B = new Map(), h = new Heap(), fertig = new Set(), zu = (r, t, k, weg) => { const a = B.get(r); if (!fertig.has(r) && (!a || t + k * 4 < a.t + a.k * 4)) { B.set(r, { t, k, weg }); h.push(t + k * 4, r) } }, fuss = (a, b) => dist(a, b) * 1.3 / 70;
  for (const [r, o] of O1) { const f = fuss(von, o.p); if (f < 32) zu(r, t0 + f, 0, { k: 'w', min: f, von: null, nach: r }) }
  while (h.size) {
    const [, r] = h.pop(); if (fertig.has(r)) continue; fertig.add(r); const x = B.get(r), p = O1.get(r).p; for (const [q, o] of O1) { const f = fuss(p, o.p); if (q != r && f < 20) zu(q, x.t + f, x.k, { k: 'w', min: f, von: r, nach: q }) }
    for (const { L, fahrt } of linien) for (const [fa, fe, H] of fahrt) {
      const i = H.findIndex(e => e[0] == r); if (i < 0 || i == H.length - 1) continue; const Z = takt(frei && fe || fa), weg = H[i][2] || 0, um = x.weg?.k == 'b' ? L.zug ? 4 : 3 : 1;
      for (let j = i + 1; j < H.length; j++) { const a = Z.find(z => z + H[i][1] >= x.t + weg + um && [H[i], H[j]].every(e => !e[3] || z <= hm(e[3]))); if (a != null) zu(H[j][0], a + H[j][1] + (H[j][2] || 0), x.k + 1, { k: 'b', s: L, von: r, nach: H[j][0], ab: a + H[i][1], an: a + H[j][1], halte: H.slice(i, j + 1).map(e => e[0]), fuss: weg }) }
    }
  }
  return { zeit: r => B.get(r), ort: r => O1.get(r), weg(r) { const o = []; for (let q = r; q != null;) { const w = B.get(q).weg; o.unshift(w); q = w.von } return o.filter(w => w.k == 'b' || w.min > 1.5) } };
}
// Beste Verbindung: früh am Ziel, Ski ab der Talstation eingerechnet
function busWahl(von, K, t0, tag) {
  const wahl = (K, t0) => {
    const P = busPlan(von, t0, tag), A = []; for (const k of K) { const x = P.zeit(k.T.l.ref), f = dist(von, k.T.l.p[0]) * 1.3 / 70, W = x && P.weg(k.T.l.ref); if (x) A.push({ ...k, t: x.t, k: x.k, W, ende: Math.max(x.t, k.da ? 0 : 510) + k.ski / 60 + x.k * 3 }); else if (f < 32) A.push({ ...k, t: t0 + f, k: 0, W: [{ k: 'w', min: f, von: null, nach: k.T.l.ref }], ende: t0 + f + k.ski / 60 }) }
    return A.length ? { P, ...A.sort((a, b) => a.ende - b.ende)[0] } : null;
  };
  let V = wahl(K, t0); if (!V) return null;
  // Fährt später noch etwas, das gleich früh ankommt, lieber das: weniger Warten beim Umsteigen
  for (let n = 0; n < 15 && V.k; n++) { const b = V.W.find(w => w.k == 'b'), s = wahl([V], losgehen(V.W) + 1); if (!s || s.k > V.k || s.t > V.t || losgehen(s.W) <= losgehen(V.W) || !b) break; V = s }
  return V;
}
// Uhrzeit, zu der man loslaufen muss: erste Abfahrt minus Fußweg
const losgehen = W => { const b = W.find(w => w.k == 'b'); return b ? b.ab - (W[0].k == 'w' ? W[0].min + 1 : 0) - (b.fuss || 0) : 0 };

// ---------- Ansicht ----------
const WEGE = [['', 'Ski'], ['auto', 'Auto'], ['bus', 'Bus und Bahn']];
// Umschalter über jeder Vorschau. Der Start gilt nur für die eigene Art: Auf Ski kann er mitten am Berg liegen, auf der Straße nicht
const wegArt = (sp, x = {}) => chips(WEGE.filter(w => w[0] != 'auto' || sp.typ != 'auto'), x.mit || '', v => { if (v != (x.mit || '')) preview(sp, { mehr: x.mehr, mit: v, ...(v && x.mit ? { ab: x.ab } : {}) }) }, 'art');
const inKarten = (z, art, von) => { const [a, b] = ll(z), s = von && ll(von); return { apple: `https://maps.apple.com/?${s ? `saddr=${s[0].toFixed(5)},${s[1].toFixed(5)}&` : ''}daddr=${a.toFixed(5)},${b.toFixed(5)}&dirflg=${art == 'auto' ? 'd' : 'r'}`, google: `https://www.google.com/maps/dir/?api=1${s ? `&origin=${s[0].toFixed(5)},${s[1].toFixed(5)}` : ''}&destination=${a.toFixed(5)},${b.toFixed(5)}&travelmode=${art == 'auto' ? 'driving' : 'transit'}` } };
const quelleStr = () => el('p.leise.klein', 'Strecke: Routendienst von FOSSGIS, © OpenStreetMap-Mitwirkende. Start und Ziel gehen dafür an routing.openstreetmap.de. ', el('a', { href: 'https://www.openstreetmap.org/fixthemap', target: '_blank', rel: 'noopener' }, 'Fehler auf der Karte melden'));
const uhr = t => (t >= 1440 ? 'morgen ' : '') + mh(t % 1440);
let anfahrtN = 0;
function anfahrt(sp, x) {
  const goal = makeGoal(sp), mit = x.mit; if (!goal) return toast('Dafür finde ich keinen Punkt an den Pisten.'); const S = startStrasse(x.ab, mit); if (!S) return startWahl(sp, x);
  const n = ++anfahrtN, da = () => n == anfahrtN && Blatt.da, kopf = [el('h2', goal.kind == 'tal' ? goal.name : 'Zu ' + goal.name.replace(/^Talstation /, '')), wegArt(sp, x)];
  const start = el('button.zeile.ab', { onclick: () => startWahl(sp, x) }, el('span.rund.' + (S.name == 'Auto' ? 'auto' : S.gps ? 'ort' : 'treff'), icon(S.name == 'Auto' ? 'auto' : 'ort', 18)), el('span', el('small', 'Start'), el('b', S.name)), el('em', 'ändern'));
  const auf = (...k) => { Blatt.open([kopf, ...k], { halb: 1, onclose: () => { if (n == anfahrtN) anfahrtN++; karte.strasse(null); if (!nav.goal) { karte.route(null); karte.marks(marks()) } else redraw() } }) };
  show('karte'); karte.route(null); karte.strasse(null); auf(start, el('div.ort', el('i.dreh'), el('div', el('b', mit == 'auto' ? 'Strecke wird berechnet' : 'Verbindung wird gesucht')))); const meins = anfahrtN;
  // Erst das Blatt zeigen, dann rechnen. Ein Öffnen schließt das vorige Blatt und zählt dabei weiter
  const neu = (...k) => { anfahrtN = -1; auf(...k); anfahrtN = meins };
  setTimeout(async () => { if (meins != anfahrtN) return; const K = talZuZiel(goal); if (!K.length) return neu(start, el('p.warn', 'Zu diesem Ziel finde ich keine Talstation, von der aus es auf Ski weitergeht.')); (mit == 'auto' ? autoBlatt : busBlatt)({ sp, x, goal, S, K, start, neu, aktuell: () => meins == anfahrtN && Blatt.da }) }, 60);
}
// Der Teil auf Ski ab der Talstation: Liste, Linie auf der Karte und Knopf zur normalen Vorschau
function skiTeil(sp, goal, k) {
  const weiter = { typ: 'lift', i: k.T.l.i }; if (k.da && goal.kind != 'runde' && goal.kind != 'piste') return { pts: [], kids: null, t: 0 }; const o = planOpts(goal, { t0: 540 }), r = planRest(g, { n: k.T.l.a }, goal.stops, { ...o, shut: e => e.k == 'b' || o.shut?.(e) }) || null;
  const knopf = btn('pfeil', 'Ski ab Talstation', () => preview(sp, { ab: weiter, mit: '' })); if (!r || r.fail != null || !r.edges.length) return { pts: [], kids: goal.kind == 'runde' || goal.kind == 'piste' ? el('div.knopfzeile', knopf) : null, t: k.ski };
  const s = summary(r), pts = s.legs.flatMap(l => l.k == 'l' ? l.s.p : l.k == 'd' ? [...l.s.p].reverse() : l.pts); let cum = 0; return { pts, R: { pts, cum: pts.map((p, i) => i ? cum += dist(p, pts[i - 1]) : 0) }, t: r.time, kids: [el('h3', 'Dann auf Ski'), el('p.leise', `Ab der Talstation ${label(k.T.l)} noch etwa ${dur(r.time)}.`), legList(s.legs.slice(0, 6)), s.legs.length > 6 ? el('p.leise', `Und ${s.legs.length - 6} weitere Abschnitte.`) : null, el('div.knopfzeile', knopf)] };
}
async function autoBlatt({ sp, x, goal, S, K, start, neu, aktuell }) {
  let k = K[0], R = null, weg = ''; const ziel = k => { const P = parkBei(k.T); return P ? { p: P.p, n: P.n } : { p: k.T.l.p[0], n: 'Talstation ' + label(k.T.l) } };
  // Ohne Antwort vom Routendienst: Luftlinie grob in Fahrzeit umgerechnet, nur um die Talstation auszusuchen
  const grob = k => dist(S.p, k.T.l.p[0]) * 1.6 / 13, wahl = f => K.map((k, i) => [f(k, i) + 300 + k.ski, k]).sort((a, b) => a[0] - b[0])[0][1];
  try { if (K.length > 1) { const N = K.length > 1 && await fahrzeiten(S.p, K.map(k => ziel(k).p)).catch(() => null); if (!aktuell()) return; k = wahl((k, i) => N?.[i] ?? grob(k)) } R = await strasse([S.p, ziel(k).p]) } catch (e) { weg = navigator.onLine ? 'Der Routendienst antwortet gerade nicht.' : 'Ohne Netz kann die App die Straßen nicht berechnen.' }
  if (!aktuell()) return; const Z = ziel(k), A = inKarten(Z.p, 'auto', S.gps ? null : S.p), ski = skiTeil(sp, goal, k), an = real() + (R ? R.s / 60 : 0), fern = R && netzOf(S.p) != netzOf(Z.p), schonDa = dist(S.p, Z.p) < 250;
  neu(R && el('div.kvs', kv(dur(R.s), 'Fahrzeit'), kv(km(R.m), 'Strecke'), kv(uhr(an), 'Ankunft')), start,
    el('div.zeile', el('span.rund.park', icon('park', 18)), el('span', el('small', 'Parken'), el('b', Z.n), el('small', `${k.T.ort}, ${label(k.T.l)}`))),
    schonDa ? el('p.leise', 'Du bist schon an der Talstation.') : null, weg && el('p.warn', weg + ' Die Navigation in der Karten-App geht trotzdem.'),
    el('div.knopfzeile', link2('pfeil', "Los geht's", A.apple, 'haupt'), link2('karte', 'Google Maps', A.google)),
    R && el('p.leise', 'Die Navigation mit Ansagen übernimmt die Karten-App. Die Fahrzeit rechnet ohne Stau und Schnee.' + (fern ? ' Auf A12 und S16 brauchst du eine Vignette.' : '')),
    el('div.knopfzeile', btn('auto', 'Parkplatz als Auto merken', () => setCar(Z.p), 'flach')), ski.kids, R && quelleStr());
  karte.strasse([{ k: 'auto', pts: R ? R.pts : [S.p, Z.p], g: R ? 0 : 1 }]); if (ski.R) karte.route(ski.R); karte.marks([{ k: S.name == 'Auto' ? 'auto' : 'ort', p: S.p, n: S.gps ? '' : S.name }, { k: 'park', p: Z.p, n: Z.n }, ...(ski.pts.length ? [{ k: 'ziel', p: ski.pts.at(-1), n: '' }] : [])]); karte.fit([S.p, Z.p, ...(R ? R.pts : []), ...ski.pts], rand());
}
const verkehrLinks = (S, T) => { const A = inKarten(T.l.p[0], 'bus', S.gps ? null : S.p); return el('div.knopfzeile', link2('bus', 'Live-Fahrplan', A.google, 'haupt'), link2('karte', 'Apple Karten', A.apple)) };
async function busBlatt({ sp, x, goal, S, K, start, neu, aktuell }) {
  const neueBahn = [], such = (t, tag) => { const V = busWahl(S.p, K, t, tag); if (V && V.W.some(w => w.s?.zug) && tag.toLocaleDateString('sv') > BAHN_BIS) { neueBahn.push(1); return null } return V };   // danach sind nicht alle Züge bekannt
  const jetzt = real(), morgen = () => such(420, new Date(Date.now() + 864e5)), heute = x.wann == 'morgen' ? null : such(jetzt, new Date()), V = heute || morgen(), mg = !heute && !!V, wann = chips([['', 'Jetzt'], ['morgen', 'Morgen früh']], x.wann || '', v => preview(sp, { ...x, wann: v }), 'art');
  const k = V || K.slice().sort((a, b) => a.ski - b.ski)[0], ski = skiTeil(sp, goal, k), Z = k.T;
  if (!V) { neu(start, el('p.warn', (neueBahn.length ? 'Seit 8. Februar gelten neue Zugzeiten, die kennt die App noch nicht.' : 'Für diese Strecke ist in der App kein Fahrplan hinterlegt.') + ` Der Live-Fahrplan zeigt dir die Verbindung nach ${Z.ort}.`), verkehrLinks(S, Z), ski.kids); karte.strasse([{ k: 'bahn', pts: [S.p, Z.l.p[0]], g: 1 }]); if (ski.R) karte.route(ski.R); karte.marks([{ k: 'ort', p: S.p, n: S.gps ? '' : S.name }, { k: 'ziel', p: Z.l.p[0], n: Z.ort }]); return karte.fit([S.p, Z.l.p[0], ...ski.pts], rand()) }
  const W = V.W, f = W.filter(w => w.k == 'b'), ab = losgehen(W), name = r => V.P.ort(r).name;
  const zeile = w => w.k == 'w' ? el('div.zeile', el('i.sch.d0', icon('fuss', 15)), el('span', el('b', `${Math.max(1, Math.round(w.min))} min zu Fuß`), el('small', 'zu ' + name(w.nach)))) : el('div.zeile', el('i.sch.lift', icon(w.s.zug ? 'zug' : 'bus', 16)), el('span', el('b', `${mitLinie(w.s)} zu ${name(w.nach)}`), el('small', `${name(w.von)} ab ${mh(w.ab)}, an ${mh(w.an)}${w.fuss > 2 ? `. Haltestelle ${w.fuss} min zu Fuß` : ''}`)));
  const info = [...new Map(f.map(w => [w.s.name + w.s.ref, w.s])).values()];
  neu(f.length ? el('div.kvs', kv(mh(ab), 'losgehen'), kv(uhr(f.at(-1).an), 'Ankunft'), f.length == 1 ? kv('direkt', 'ohne Umstieg') : kv(f.length - 1, f.length == 2 ? 'Umstieg' : 'Umstiege')) : null, start, wann, mg && x.wann != 'morgen' ? el('p.warn', 'Heute fährt dorthin nichts mehr. Das ist die erste gute Verbindung morgen.') : null, f.length ? null : el('p.leise', `Dafür brauchst du keinen Bus. Die Talstation ${label(Z.l)} liegt zu Fuß erreichbar.`), el('div.liste', W.map(zeile)), verkehrLinks(S, Z),
    info.map(b => el('p.leise', `${b.name}: fährt ${b.alle}, ${b.gratis}.`)), f.length ? el('p.leise', 'Die Zeiten stammen aus dem Winterfahrplan 2026/27. Verspätungen siehst du nur im Live-Fahrplan.') : null, ski.kids, f.some(w => !w.s.zug) ? quelleStr() : null);
  const P = W.map(w => ({ k: w.k == 'w' ? 'fuss' : w.s.zug ? 'bahn' : 'bus', pts: w.k == 'w' ? [w.von ? V.P.ort(w.von).p : S.p, V.P.ort(w.nach).p] : w.halte.flatMap((r, i) => [...(i ? gleis(w.halte[i - 1], r) : []), V.P.ort(r).p]), g: 1, w })); const alle = () => P.flatMap(p => p.pts);
  karte.strasse(P); if (ski.R) karte.route(ski.R); karte.marks([{ k: 'ort', p: S.p, n: S.gps ? '' : S.name }, ...f.map(w => ({ k: w.s.zug ? 'zug' : 'bus', p: V.P.ort(w.von).p, n: `${w.s.name} ${mh(w.ab)}` })), { k: 'ziel', p: ski.pts.at(-1) || Z.l.p[0], n: '' }]); karte.fit([...alle(), ...ski.pts], rand());
  // Busse fahren auf der Straße: den echten Verlauf nachladen, bis dahin gerade Linien
  for (const p of P) if (p.k == 'bus') { try { const r = await strasse(p.pts); if (!aktuell()) return; p.pts = r.pts; p.g = 0; karte.strasse(P) } catch (e) { return } }
}
