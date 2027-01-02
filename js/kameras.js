// Kameras auf der Karte: ein Tipp zeigt Bild, Wetter am Standort und was dort offen ist
'use strict';
/* Schmittenhöhe: Die Kameras stehen in keiner Live-Karte. Namen und Nummern von schmitten.at, gelesen am 2.1.2027.
   Der Betreiber live-panorama.com legt zu jedem Livestream ein Standbild schmittenN.jpg ab */
const keb = (n, id, name) => ({ id: 'z' + n, name, img: `https://portal.live-panorama.com/schmitten${n}.jpg`, film: `https://portal.live-panorama.com/?id=${id}&html5=true&responsive=true&autoplay=true` });
const CAMS0Z = [ferI(5298, 'Schmittenhöhe'), keb(10, 62, 'Elisabethkapelle'), keb(13, 65, 'Glocknerwiese'), keb(11, 63, 'Hochmais'), ferI(5295, 'Bergstation zellamseeXpress'), keb(12, 64, 'Bergstation areitXpress'), keb(7, 59, 'Sonnkogel'), keb(15, 67, 'Ebenberg')];
// Dritter Wert: Der Standort ist nur ungefähr bekannt, deshalb „nahe“ statt Berg- oder Talstation
Object.assign(CAMPOS, { i5298: ['Z7', 1], z10: ['Z17', 1, 1], z13: ['Z13', 1, 1], z11: ['Z22', 1, 1], i5295: ['ZX2', 1], z12: ['Z1', 1], z7: ['Z9', 1, 1], z15: ['Z26', 1, 1] });
const camOrt = c => { const o = CAMPOS[c.id], l = o && liftBy(data, o[0]); return l ? { l, p: o[1] ? l.p.at(-1) : l.p[0], text: (o[2] ? 'nahe ' : o[1] ? 'Bergstation ' : 'Talstation ') + label(l) } : null };
// Alle Kameras mit Ort. Nennt die Live-Karte eine neuere Bildadresse, gilt die
const alleCams = () => [...new Map([...CAMS0, ...CAMS0K, ...CAMS0I, ...CAMS0Z, ...['S', 'K', 'I'].flatMap(r => lv(r)?.cams || [])].map(c => [c.id, c])).values()].map(c => ({ ...c, o: camOrt(c) })).filter(c => c.o);
const camsFuerKarte = () => { if (O.cams === 0) return []; const A = []; for (const c of alleCams()) A.push({ id: c.id, p: c.o.p, q: A.filter(x => dist(x.p, c.o.p) < 90).length }); return A };
// Kameras, die an diesen Punkten stehen: für das Blatt einer Piste
const camsNah = (P, r = 260) => { const c = alleCams().map(c => [Math.min(...P.map(p => dist(p, c.o.p))), c]).filter(x => x[0] < r).sort((a, b) => a[0] - b[0]).slice(0, 2).map(x => x[1]); return c.length ? el('div.cams', c.map(x => camEl(x, () => camBlatt(x.id)))) : null };

// ---------- Wetter genau am Standort ----------
const WX_ORT = {}; // Kamera -> { t, w }, bleibt auf dem Handy, damit unterwegs ohne Netz der letzte Stand da ist
async function wxOrt(c) {
  const alt = WX_ORT[c.id] || get('wxo', {})[c.id]; if (alt && Date.now() - alt.t < 15 * 6e4) return alt; const [la, lon] = ll(c.o.p), z = Math.round(c.o.p[2]);
  try { const u = WX_URL.replace(/latitude=[^&]*&longitude=[^&]*&elevation=[^&]*/, `latitude=${la.toFixed(4)}&longitude=${lon.toFixed(4)}&elevation=${z}`), w = parseWx(await getJson(u)), x = WX_ORT[c.id] = { t: Date.now(), w: { now: w.berg.now, neu24: w.berg.neu24, hours: w.berg.hours.slice(0, 12) } }; set('wxo', Object.fromEntries(Object.entries({ ...get('wxo', {}), [c.id]: x }).sort((a, b) => b[1].t - a[1].t).slice(0, 12))); return x } catch (e) { return alt && Date.now() - alt.t < 6 * 36e5 ? alt : null }
}
const sicht = v => v == null ? '–' : v >= 2e4 ? 'über 20 km' : v >= 1e3 ? Math.round(v / 1e3) + ' km' : Math.round(v / 50) * 50 + ' m';
function wxTeil(x, z, ort) {
  const n = x.w.now, [i, t] = WC(n.weather_code), T = v => Math.round(v) + '°', h = x.w.hours.filter(h => h.T != null);
  return [el('div.camwx', icon(n.is_day === 0 && ['sun', 'part'].includes(i) ? 'nacht' : i, 38, 1.7), el('b', T(n.temperature_2m)), el('span', el('b', t), el('small', `gefühlt ${T(n.apparent_temperature)}, Wind ${Math.round(n.wind_speed_10m)} km/h`))),
    el('div.kvs', kv(Math.round(n.wind_gusts_10m) + ' km/h', 'Böen', n.wind_gusts_10m >= 55 ? 'gelb' : ''), kv(sicht(n.visibility), 'Sicht', n.visibility < 300 ? 'gelb' : ''), kv((x.w.neu24 >= 1 ? Math.round(x.w.neu24) : x.w.neu24 >= .1 ? '<1' : '0') + ' cm', 'neu in 24 h')),
    h.length > 1 ? el('div.stunden', h.map(h => el('div', el('small', h.t.slice(0, 2) + ' Uhr'), icon(WC(h.c)[0], 24, 1.8), el('b', T(h.T)), el('small', h.s >= .1 ? h.s.toFixed(1).replace('.', ',') + ' cm' : ''), el('small' + (h.g >= 55 ? '.gelbt' : ''), Math.round(h.g) + ' km/h')))) : null,
    el('p.leise', `Wetter ${ort ? `am Standort auf ${z} m` : 'am Berg im Gebiet, nicht genau am Standort'}, ${vor(x.t)}. Quelle: Open-Meteo.`)];
}

// ---------- Blatt einer Kamera ----------
function camBlatt(id) {
  const A = alleCams(), c = A.find(c => c.id == id); if (!c) return; const { l, p, text } = c.o, z = Math.round(p[2]), R = rg(l), pano = camUrl(c, 1).includes('recent_hd');
  const im = el('img', { src: camUrl(c), alt: 'Webcam ' + c.name, referrerpolicy: 'no-referrer' }), bild = el('figure.cambild', { onclick: () => camGross(c) }, im, el('figcaption', icon('voll', 16), pano ? 'Rundumblick' : 'Groß ansehen')); im.onerror = () => bild.classList.add('leer');
  const wetterBox = el('div.camw', el('p.leise', 'Wetter wird geladen.')), nah = (q, r) => { let m = 1e9; for (const x of q) m = Math.min(m, dist(x, p)); return m < r ? m : 0 };
  const lifte = data.lifts.filter(x => x.ref && !x.teil).map(x => [nah([x.p[0], x.p.at(-1)], 260), x]).filter(x => x[0] || x[1] == l).sort((a, b) => (b[1] == l) - (a[1] == l) || a[0] - b[0]).slice(0, 4).map(x => x[1]);
  const pisten = [...data.runs.values()].filter(r => (r.ref || r.name) && r.len > 200).map(r => [nah(r.parts.flatMap(s => s.p), 200), r]).filter(x => x[0]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x[1]);
  const huetten = data.pois.filter(o => o.k == 'hut' && o.n).map(o => [nah([o.p], 420), o]).filter(x => x[0]).sort((a, b) => a[0] - b[0]).slice(0, 3);
  const law = lawine(R == 'Z' ? 'S' : R)?.r?.[0], andere = A.filter(x => x != c).map(x => [dist(x.o.p, p), x]).filter(x => x[0] < 9000).sort((a, b) => a[0] - b[0]).slice(0, 4).map(x => x[1]);
  const meta = [text, z + ' m', pos && inArea(pos) && netzOf(pos) == netzOf(p) && km(dist(p, pos)) + ' Luftlinie'].filter(Boolean).join(', ');
  if (tab != 'karte') show('karte');
  Blatt.open([el('div.kopf', el('span.rund.cam', icon('cam', 24)), el('div', el('h2', c.name), el('small', meta))), bild, wetterBox,
    el('div.knopfzeile', btn('pfeil', 'Hinfahren', () => preview(CAMPOS[c.id][1] ? { typ: 'punkt', p: [Math.round(p[0]), Math.round(p[1])], n: c.name } : { typ: 'lift', i: l.i }), 'haupt'), c.film && el('a.btn', { href: c.film, target: '_blank', rel: 'noopener' }, icon('play', 20), 'Live-Video')),
    lifte.length || pisten.length ? el('h3', 'An dieser Stelle') : null, el('div.liste', lifte.map(x => { const h = openH(x); return el('button.zeile', { onclick: () => card('lift', x.i) }, sign(x), el('span', el('b', x.name), el('small', `${mh(h[0])} bis ${mh(h[1])}`)), liftStatus(x)) }), pisten.map(r => el('button.zeile', { onclick: () => card('run', r.key) }, sign({ ...r, t: 'p' }), el('span', el('b', runName(r)), el('small', `${DNAME[r.d]}, ${km(r.len)}, ${Math.round(r.hi - r.lo)} m bergab`)), runStatus(r))), huetten.map(([d, o]) => el('button.zeile', { onclick: () => card('poi', o.i) }, el('span.rund.hut', icon('hut', 18)), el('span', el('b', o.n), el('small', `${km(d)} entfernt`)), hutStatus(o)))),
    R == 'Z' ? el('p.leise', 'Für die Schmittenhöhe gibt es keine Live-Daten zu Liften und Pisten.') : null,
    law?.stufe ? el('p.leise', `Lawinengefahr abseits der Pisten: Stufe ${law.stufe}, ${SNAME[law.stufe]} (${law.name}).`) : null,
    andere.length ? [el('h3', 'Kameras in der Nähe'), el('div.cams', andere.map(x => camEl(x, () => camBlatt(x.id))))] : null,
    el('p.leise', `Bild der offiziellen Webcam, Quelle ${camHost(c)}. Nachts bleibt es dunkel.`)], { halb: 1, onclose: () => karte.marks(marks()) });
  karte.select(null); karte.marks([...marks(), { k: 'cam', p, n: c.name }]); karte.follow = false; const r = rand(); if (karte.m) karte.m.easeTo({ center: lo(p), zoom: Math.max(karte.m.getZoom(), 13.6), offset: [0, (r.top - r.bottom) / 2], duration: 500 }); knoepfe();
  const zeig = (x, ort) => wetterBox.replaceChildren(...wxTeil(x, z, ort).filter(Boolean)), G = wxVon(R), sofort = WX_ORT[c.id] || get('wxo', {})[c.id];
  if (sofort && Date.now() - sofort.t < 6 * 36e5) zeig(sofort, 1); wxOrt(c).then(x => { if (!wetterBox.isConnected) return; if (x) zeig(x, 1); else if (G?.berg && Date.now() - wx.t < 6 * 36e5) zeig({ t: wx.t, w: { ...G.berg, hours: G.berg.hours.slice(0, 12) } }, 0); else wetterBox.replaceChildren(el('p.leise', 'Das Wetter ist gerade nicht erreichbar.')) });
}
