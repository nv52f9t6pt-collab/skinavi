// Baut data/ski.json aus OpenStreetMap-Auszug, Höhenpunkten und der amtlichen Lift- und Pistenliste.
// Läuft unverändert im Browser und in Node: buildSki(wege, hoehen, orte, amtlich) -> Text
function buildSki(waysText, elevText, poiText, imsText) {
  const KX = 111320 * Math.cos(47.4 * Math.PI / 180) / 1e5, KY = 1.1054; // Meter je 1e-5 Grad
  const d2 = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);
  const norm = s => (s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  const EL = new Map(), PE = new Map();
  for (const l of elevText.split('\n')) {
    const i = l.indexOf(':'); if (i < 0) continue; const k = l.slice(0, i), v = l.slice(i + 1);
    if (k[0] == 'p') { PE.set(k.slice(1), +v); continue }
    let a = 0; EL.set(k, v.split(' ').map(x => a += parseInt(x, 36)));
  }
  const ims = imsText.split('\n').filter(Boolean).map(l => JSON.parse(l));
  // amtliche Pisten: Nummer -> Stufe (1 blau, 2 rot, 3 schwarz, 4 Skiroute)
  const OFF = new Map();
  for (const s of ims) if (s.k == 'S') { const r = norm(s.t).replace(/^0/, ''); if (!/^\d+[a-z]?$/.test(r)) continue; OFF.set(r, [/Skirout/.test(s.n) ? 4 : { easy: 1, medium: 2, difficult: 3 }[s.diff] || 2, s.len || 0, /Talabfahrt/.test(s.n) ? 1 : 0]) }
  const D = { novice: 1, easy: 1, intermediate: 2, advanced: 3, expert: 3, freeride: 4, extreme: 4 };
  const LREF = { 'Reiterkogelbahn II': 'D1b', '12er Express': 'B3', 'Bergfriedlift': 'A10', 'Mitteregglift': 'A12', 'Wieshoflift': 'A11', 'Oberschwarzachlift I': 'A7', 'Funparklift': 'A8', 'Übungslift Asitz': 'L9', 'Schanteilift': 'L12', 'Übungslift Kreuzkapelle': 'H6', 'Babylift Viehhofen': 'I6', 'Babylift Vorderglemm': 'I5', 'zellamseeXpress I': 'ZX1', 'zellamseeXpress II': 'ZX2' };
  const LNAME = { D1: 'Reiterkogelbahn I', D1b: 'Reiterkogelbahn II', B1: '12er Kogel I', B2: '12er Kogel II', B4: '12er Nord', A1: 'Schattberg X-press I', A2: 'Schattberg X-press II', H5: 'Magic 6er', ZX1: 'zellamseeXpress I', ZX2: 'zellamseeXpress II' };
  const lifts = [], pistes = [];
  // Linie ausdünnen: Punkte weglassen, die weniger als 1,5 m Lage und 2 m Höhe ausmachen
  const thin = P => {
    const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); if (b - a < 2) continue; let m = 0, mi = -1; const A = P[a], B = P[b], x = (B[1] - A[1]) * KX, y = (B[0] - A[0]) * KY, L = x * x + y * y;
      for (let i = a + 1; i < b; i++) { const px = (P[i][1] - A[1]) * KX, py = (P[i][0] - A[0]) * KY, t = L ? Math.max(0, Math.min(1, (px * x + py * y) / L)) : 0; const e = Math.max(Math.hypot(px - t * x, py - t * y) / 1.5, Math.abs(P[i][2] - A[2] - t * (B[2] - A[2])) / 2); if (e > m) { m = e; mi = i } }
      if (m > 1) { keep[mi] = 1; st.push([a, mi], [mi, b]) }
    }
    return P.filter((_, i) => keep[i]);
  };
  const enc = P => { let a = 0, b = 0, c = 0; return P.map(p => { const y = Math.round(p[0]), x = Math.round(p[1]), z = Math.round(p[2]), s = [y - a, x - b, z - c].join(); a = y; b = x; c = z; return s }).join(' ') };
  for (const line of waysText.split('\n')) {
    if (!line.startsWith('W|')) continue;
    const id = line.split('|')[1], T = JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('|'))), z = EL.get(id); if (!z) continue;
    const g = line.slice(line.lastIndexOf('|') + 1).split(' ').map(Number), P = []; { let y = 0, x = 0; for (let i = 0; i < g.length; i += 2) { y += g[i]; x += g[i + 1]; P.push([y, x]) } }
    const R = []; for (let i = 0; i < P.length; i++) { if (i) { const a = P[i - 1], b = P[i], m = Math.ceil(d2(a, b) / 35); for (let k = 1; k < m; k++)R.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]) } R.push(P[i]) }
    if (R.length != z.length) throw Error('Höhen passen nicht zu Weg ' + id); R.forEach((p, i) => p[2] = z[i]);
    const la = R[0][0] / 1e5, lo = R[0][1] / 1e5;
    if (la > 47.4745 || la > 47.466 && lo > 12.58 || lo > 12.785 && la > 47.40) continue; // Hochfilzen, Buchensteinwand, Biberg
    const reg = lo > 12.6998 && la < 47.3602 || /^zellamsee/.test(T.name || '') ? 'Z' : 'S', aw = T.aerialway;
    if (aw) {
      if (/magic|rope_tow/.test(aw) && !LREF[T.name]) continue;
      if (!T.name && !T.ref) continue;
      let G = R; let ref = (LREF[T.name] || T.ref || '').replace(/\s/g, ''); if (reg == 'Z' && /^\d+$/.test(ref)) ref = 'Z' + ref;
      if (G[0][2] > G.at(-1)[2] + 10) G = [...G].reverse(); if (ref == 'E1') G = [...G].reverse(); // Einstieg oben an der Lärchfilzhochalm
      const du = String(T['aerialway:duration'] || '').replace(',', '.'), m = du.includes(':') ? +du.split(':')[0] + +du.split(':')[1] / 60 : +du;
      const off = ims.find(x => x.k == 'L' && (x.t.split(' ')[0] == ref || ref == 'ZX1' && /Sektion I$/.test(x.t) || ref == 'ZX2' && /Sektion II$/.test(x.t)));
      const len = G.reduce((s, p, i) => i ? s + d2(G[i - 1], p) : 0, 0), both = /gondola|cable/.test(aw);
      const v = both ? 6 : /chair/.test(aw) ? 5 : 2.6; let mins = m && len / m / 60 < 8 && len / m / 60 > 1.5 ? m : len / v / 60 + .5;
      lifts.push({ id: +id, ref, name: LNAME[ref] || T.name || ref, kind: both ? 'gondel' : /chair/.test(aw) ? 'sessel' : 'schlepp', reg, both: both ? 1 : 0, min: +mins.toFixed(1), seats: +T['aerialway:occupancy'] || 0, warm: T['aerialway:heating'] == 'yes' ? 1 : 0, haube: T['aerialway:bubble'] == 'yes' ? 1 : 0, im: off ? off.id : '', g: enc([G[0], ...G.slice(1, -1).filter((_, i) => i % 6 == 5), G.at(-1)]) });
      continue;
    }
    const con = T['piste:type'] == 'connection'; let ref = (T['piste:ref'] || T.ref || '').split(/[,;\/]/)[0].trim(); const name = T['piste:name'] || (T.name && !/^\d+[a-z]?$/.test(T.name) ? T.name : '');
    let d = con ? 1 : D[T['piste:difficulty']] || 2; const o = reg == 'S' && OFF.get(norm(ref)); if (o) d = o[0]; if (/skiroute/i.test(name) || /^(zum wallegghof|eibing)$/i.test(name)) d = 4;
    const area = T.area == 'yes' || P.length > 3 && d2(P[0], P.at(-1)) < 1;
    let G = R; const dz = G.at(-1)[2] - G[0][2], len = G.reduce((s, p, i) => i ? s + d2(G[i - 1], p) : 0, 0), warn = !area && !con && dz > 12 && dz / len > .03; if (warn) G = [...G].reverse();
    pistes.push({ id: +id, ref, name, d, reg, con: con ? 1 : 0, area: area ? 1 : 0, off: o ? 1 : 0, two: T['piste:oneway'] == 'no' || T.oneway == 'no' ? 1 : 0, rev: warn ? 1 : 0, g: enc(thin(G)) });
  }
  // Orte
  const pois = [], raw = poiText.split('\n').filter(l => l.startsWith('P|')).map(l => { const p = l.split('|'), [la, lo] = p[2].split(' '); return { k: p[1], la: +la, lo: +lo, z: PE.get(la + ',' + lo) || 0, t: JSON.parse(l.slice(l.indexOf('{'))) } });
  const FOOD = /^(restaurant|alpine_hut|cafe|bar|pub|biergarten|fast_food|wilderness_hut)$/, food = raw.filter(p => FOOD.test(p.k) && p.t.name), used = new Set();
  const top = r => { const l = lifts.find(x => x.ref == r), a = l.g.split(' ').map(s => s.split(',').map(Number)); let y = 0, x = 0, z = 0; for (const q of a) { y += q[0]; x += q[1]; z += q[2] } return [y / 1e5, x / 1e5, z] };
  const base = r => { const q = lifts.find(x => x.ref == r).g.split(' ')[0].split(',').map(Number); return [q[0] / 1e5, q[1] / 1e5, q[2]] };
  const BY = { '12er Treff': top('B2'), 'B3': base('L1'), 'Hüttengaudi': base('L1'), 'Montana Royal Alpin Club': top('H2'), 'Forsthofalm': [47.43486, 12.70266, 1050] };
  // Name in der Live-Karte -> Name in OpenStreetMap, wenn beide verschieden sind
  const ALIAS = { 'Genuss Hoch 12': 'Bigfoot', 'Walleggalm': 'Wallegalm GmbH', '1350 - Die Alm über Saalbach': 'Die Alm 1350', 'Pulvermacher Almhütte': 'Pulvermacherscherm' }, KURZ = { '1350 - Die Alm über Saalbach': 'Die Alm 1350' };
  for (const x of ims) {
    if (x.k != 'P' || x.c != '202') continue; const a = norm(ALIAS[x.t] || x.t), a2 = a.replace(/(restaurant|barrestaurant|hutte|alm)$/, '');
    let m = food.filter(p => norm(p.t.name) == a); if (!m.length) m = food.filter(p => a2.length > 4 && (norm(p.t.name).includes(a2) || a.includes(norm(p.t.name))) && !/verleih/i.test(p.t.name));
    const p = m[0], c = p ? [p.la, p.lo, p.z] : BY[x.t]; if (!c) continue; m.forEach(q => used.add(q));
    pois.push({ k: 'hut', n: KURZ[x.t] || x.t, la: +c[0].toFixed(5), lo: +c[1].toFixed(5), z: Math.round(c[2]), im: x.id, ...(p && (p.t.phone || p.t['contact:phone']) ? { tel: p.t.phone || p.t['contact:phone'] } : {}), ...(p && (p.t.website || p.t['contact:website']) ? { web: p.t.website || p.t['contact:website'] } : {}), ...(p ? {} : { ca: 1 }) });
  }
  const pts = [...lifts, ...pistes].flatMap(o => { let y = 0, x = 0; return o.g.split(' ').map(s => { const q = s.split(','); y += +q[0]; x += +q[1]; return [y, x] }) });
  const close = (p, r) => { const q = [p.la * 1e5, p.lo * 1e5]; return pts.some(b => Math.abs(b[0] - q[0]) * KY < r && d2(b, q) < r) };
  const seen = pois.map(p => [p.la * 1e5, p.lo * 1e5]);
  for (const p of raw) {
    if (p.la > 47.4745 || p.la > 47.466 && p.lo > 12.58) continue; const n = p.t.name || '', c = { la: p.la, lo: p.lo, z: p.z }, ex = p.t.phone || p.t['contact:phone'] ? { tel: p.t.phone || p.t['contact:phone'] } : {};
    if (FOOD.test(p.k)) { if (used.has(p) || !n || p.z < 1020 && p.k != 'alpine_hut' || !close(p, 130) || seen.some(s => d2(s, [p.la * 1e5, p.lo * 1e5]) < 60)) continue; seen.push([p.la * 1e5, p.lo * 1e5]); pois.push({ k: 'hut', n, ...c, ...ex }) }
    else if (p.k == 'toilets') { if (close(p, 250)) pois.push({ k: 'wc', n: n || 'WC', ...c }) }
    else if (p.k == 'peak') { if (n && (p.z > 1500 || +p.t.ele > 1500)) pois.push({ k: 'peak', n, ...c, z: Math.round(+p.t.ele || p.z) }) }
    else if (p.k == 'village' || p.k == 'town') pois.push({ k: 'ort', n, ...c });
    else if (p.k == 'parking') { if (n && close(p, 260) && !/hotel|alpenpark|hof$|parken|jufa|resort/i.test(n)) pois.push({ k: 'park', n: /^P\d/.test(n) ? 'Parkplatz ' + n : n, ...c }) }
    else if (p.k == 'mountain_rescue') pois.push({ k: 'hilfe', n: 'Bergrettung ' + (n == 'Bergrettung' ? 'Saalbach' : n), ...c });
    else if (p.k == 'ambulance_station' || p.k == 'clinic' || p.k == 'doctors' && /Dr\.|Doctors/.test(n) && p.lo < 12.70) pois.push({ k: 'hilfe', n, ...c, ...ex });
    else if (p.k == 'defibrillator') pois.push({ k: 'hilfe', n: 'Defibrillator', ...c });
    else if (p.k == 'viewpoint') { if (n && close(p, 200)) pois.push({ k: 'blick', n, ...c }) }
  }
  const off = {}; for (const [k, v] of OFF) off[k] = v;
  return JSON.stringify({ v: 1, stand: '2026-12-27', lifts, pistes, pois, off });
}
if (typeof module != 'undefined') module.exports = { buildSki };
