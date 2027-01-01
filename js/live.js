// Skinavi Live-Daten: Lifte und Pisten (offizielle Live-Karte), Wetter (Open-Meteo), Lawinen (Warndienste). Jede Quelle darf ausfallen.
'use strict';
if (typeof require != 'undefined') Object.assign(globalThis, require('./core.js'));
const LIVE_URL = 'https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data';
const LIVE_K = 'https://winter.intermaps.com/kitzsteinhorn/data';
const LAW_URL = { S: 'https://static.at-05.lawinen-warnung.eu/bulletins/latest/AT-05_de_CAAMLv6.json', T: 'https://static.avalanche.report/bulletins/latest/EUREGIO_de_CAAMLv6.json' };
const arr = x => Array.isArray(x) ? x : Object.values(x || {});
const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// reg 'K': Kitzsteinhorn. Dort haben Lifte keine Nummern, es zählt die Kennung der Live-Karte, und die Pistennummer steht vorn im Namen
function parseLive(j, reg = 'S') {
  const r = { stand: String(j.lastUpdate || ''), lifts: {}, runs: {}, huts: {}, extra: [], cams: [], n: { l: [0, 0], p: [0, 0], h: [0, 0] } }, st = s => s == 'open' ? 1 : s == 'closed' ? 0 : null;
  const warn = o => arr(o.popup?.['warning-messages']).map(w => clean(typeof w == 'string' ? w : w?.text || w?.message || w?.title || '')).filter(Boolean);
  for (const l of arr(j.lifts)) {
    const t = clean(l.popup?.title), ref = reg == 'K' ? String(l.id).replace(/^\D+/, '') : (t.match(/^([A-L]\d{1,2}b?)\b/) || [])[1] || (/zellamsee/i.test(t) ? /\bII\b|2/.test(t) ? 'ZX2' : 'ZX1' : norm(t)), d = clean(l.searchdesc || l.popup?.searchdesc), m = d.match(/(\d{1,2}[:.]\d\d)\s*(?:Uhr)?\s*[-–]\s*(\d{1,2}[:.]\d\d)/), last = d.match(/Letzte Bergfahrt:?\s*(\d{1,2}[:.]\d\d)/i), f = x => hm(x.replace('.', ':'));
    const o = { st: st(l.status), name: t, h: m ? [f(m[1]), last ? f(last[1]) : f(m[2])] : null, warn: warn(l), cap: +l.popup?.['additional-info']?.capacity || 0 }; r.lifts[ref] = o; if (o.st != null) { r.n.l[1]++; r.n.l[0] += o.st }
  }
  for (const s of arr(j.slopes)) {
    const t = reg == 'K' ? (clean(s.popup?.title).match(/^\d+[a-z]?(?=\s|$)/) || [''])[0] : String(s.number ?? s.popup?.title ?? '').trim(), k = norm(t.replace(/^0+(?=\d)/, '')); if (!k) continue; const x = st(s.status), o = r.runs[k] ||= { st: null, name: t, d: { easy: 1, medium: 2, difficult: 3 }[s.popup?.difficulty] || (/Skiroute/i.test(s.subtitle) ? 4 : 0), warn: [] };
    if (x != null) o.st = o.st == null ? x : Math.max(o.st, x); o.warn.push(...warn(s)); if (x != null) { r.n.p[1]++; r.n.p[0] += x }
  }
  const P = k => arr(j.pois?.[k]);
  for (const p of P('202')) { const o = r.huts[p.id] = { st: st(p.status), name: clean(p.popup?.title), text: clean(p.searchdesc), img: p.popup?.info?.img || '' }; if (o.st != null) { r.n.h[1]++; r.n.h[0] += o.st } }
  for (const [k, art] of [['394', 'Snowpark'], ...(reg == 'K' ? [['362', 'Snowpark'], ['203', 'Halfpipe']] : []), ['363', 'Funslope'], ['385', 'Rennstrecke'], ['1107', 'SkiMovie']]) for (const p of P(k)) r.extra.push({ art, st: st(p.status), name: clean(p.popup?.title), text: clean(p.searchdesc) });
  for (const k of ['2807', '2809', '2820', '2816']) for (const p of P(k)) { const u = p.popup?.info?.img; if (u && /^https:\/\//.test(u) && !u.includes('livestream.saalbach')) r.cams.push({ id: String(p.id), name: clean(p.popup?.title).replace(/ Livestream$/, ''), img: u }) }
  r.betrieb = r.n.l[0] > 0; return r;
}
// Stand der Live-Karte als Zeitpunkt. Zählt der Stand der Quelle, nicht wann das Handy sie geladen hat
const standMs = l => { const t = Date.parse(l.stand); return isNaN(t) ? l.t : Math.min(t, l.t + 6e5) };
// Webcam -> Ort auf der Karte: Lift und Ende der Bahn (1 = Berg)
const CAMPOS = { 95959: ['B1', 0], 96051: ['H2', 1], 96315: ['A2', 1], 96540: ['I2', 1], 96603: ['B2', 1], 103435: ['L5', 1], 104308: ['E2', 1], 104399: ['F1', 0], 104544: ['F2', 1], 104718: ['F1', 1], 95953: ['D1', 0], 96267: ['A1', 0], 96318: ['A4', 1], 98005: ['ZX1', 0], 95723: ['L2', 1], 95724: ['L1', 1], 95725: ['L1', 0], 97739: ['KGJ2', 1], 97740: ['KMK', 1], 97741: ['KGB', 1], 97742: ['KGJ1', 1], 97743: ['KAB', 1], 97744: ['KSK1', 1] };
const CAMS0K = [['97741', 'Kitzsteinhorn Gipfel 3.029 m', 5235], ['97739', 'Alpincenter', 5237], ['97744', 'Sonnenkar', 5234], ['97742', 'Langwied', 5238], ['97743', 'Maiskogel', 5239], ['97740', 'Bergstation Maiskogelbahn', 5391]].map(c => ({ id: c[0], name: c[1], img: `https://wtvthmb.feratel.com/thumbnails/${c[2]}.jpeg?t=38&dcsdesign=intermaps&design=v5` }));
const CAMS0 = [['96315', 'Schattberg Ostgipfel', 'https://live-image.panomax.com/cams/1306/schattberg_480.jpg'], ['96318', 'Schattberg Westgipfel', 'https://www.saalbach.com/var/tmp/webcams/2121/1440-1080.jpg'], ['96603', 'Zwölferkogel', 'https://live-image.panomax.com/cams/1304/zwoelferkogel_480.jpg'], ['96051', 'Kohlmais', 'https://live-image.panomax.com/cams/1970/mobile_800x600.jpg'], ['96540', 'Wildenkarkogel', 'https://live-image.panomax.com/cams/1305/mobile_800x600.jpg'], ['103435', 'Großer Asitz', 'https://live-image.panomax.com/cams/3884/mobile_800x600.jpg'], ['95724', 'Asitz Mitte', 'https://portal.live-panorama.com/webcam_leogang_mittelstation_hd.jpg'], ['95725', 'Asitz Tal', 'https://portal.live-panorama.com/webcam_leogang_talstation_hd.jpg'], ['104308', 'Bergstation Reckmoos', 'https://live-image.panomax.com/cams/5843/preview_og.jpg'], ['104544', 'Lärchfilzkogel', 'https://live-image.panomax.com/cams/1302/laerchfilzkogel_480.jpg'], ['96267', 'Saalbach', 'https://www.saalbach.com/var/tmp/webcams/1290/1440-1080.jpg'], ['95953', 'Hinterglemm', 'https://www.saalbach.com/var/tmp/webcams/2120/1440-1080.jpg']].map(c => ({ id: c[0], name: c[1], img: c[2] }));

// ---------- Wetter ----------
const WO = [{ n: 'Tal', la: 47.391, lo: 12.638, z: 1003 }, { n: 'Berg', la: 47.3697, lo: 12.6224, z: 2020 }, { n: 'Kaprun', la: 47.2714, lo: 12.7574, z: 786 }, { n: 'Alpincenter', la: 47.2083, lo: 12.6895, z: 2450 }];
const WX_URL = 'https://api.open-meteo.com/v1/forecast?latitude=' + WO.map(p => p.la) + '&longitude=' + WO.map(p => p.lo) + '&elevation=' + WO.map(p => p.z) + '&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code,snow_depth,visibility,is_day&hourly=temperature_2m,snowfall,visibility,wind_gusts_10m,weather_code,freezing_level_height,precipitation&daily=sunrise,sunset,snowfall_sum,weather_code,temperature_2m_min,temperature_2m_max,wind_gusts_10m_max&past_days=1&forecast_days=4&timezone=Europe%2FVienna';
const WC = c => c == 0 ? ['sun', 'Klar'] : c == 1 ? ['sun', 'Meist sonnig'] : c == 2 ? ['part', 'Teils bewölkt'] : c == 3 ? ['cloud', 'Bedeckt'] : c <= 48 ? ['fog', 'Nebel'] : c <= 57 ? ['rain', 'Niesel'] : c <= 67 ? ['rain', 'Regen'] : c <= 77 ? ['snow', c <= 71 ? 'Leichter Schneefall' : c <= 73 ? 'Schneefall' : 'Starker Schneefall'] : c <= 82 ? ['rain', 'Schauer'] : c <= 86 ? ['snow', 'Schneeschauer'] : ['storm', 'Gewitter'];
function parseWx(j) {
  const a = (Array.isArray(j) ? j : [j]).map(o => { const h = o.hourly, now = o.current.time.slice(0, 13); let i = h.time.findIndex(t => t.slice(0, 13) == now); if (i < 0) i = 0; const d = o.daily, k = Math.max(0, d.time.indexOf(o.current.time.slice(0, 10)));
    return { now: o.current, neu24: h.snowfall.slice(Math.max(0, i - 24), i).reduce((s, x) => s + (x || 0), 0), hours: h.time.slice(i, i + 24).map((t, q) => ({ t: t.slice(11, 16), T: h.temperature_2m[i + q], s: h.snowfall[i + q], v: h.visibility?.[i + q], g: h.wind_gusts_10m[i + q], c: h.weather_code[i + q], f: h.freezing_level_height?.[i + q] })), days: d.time.slice(k).map((t, q) => ({ t, s: d.snowfall_sum[k + q], c: d.weather_code[k + q], lo: d.temperature_2m_min[k + q], hi: d.temperature_2m_max[k + q], g: d.wind_gusts_10m_max[k + q], up: d.sunrise[k + q].slice(11), down: d.sunset[k + q].slice(11) })) } });
  const [tal, berg] = [a[0], a[1] || a[0]], warn = [], soon = berg.hours.slice(0, 8), g = Math.max(...soon.map(x => x.g || 0)), v = Math.min(...soon.map(x => x.v ?? 1e5));
  if (g >= 60) warn.push(`Böen bis ${Math.round(g)} km/h am Berg. Obere Lifte können stehen bleiben.`); if (v < 300) warn.push('Schlechte Sicht oder Nebel am Berg erwartet.'); if ((berg.now.apparent_temperature ?? 0) <= -18) warn.push(`Gefühlt ${Math.round(berg.now.apparent_temperature)} Grad am Berg. Gesicht und Hände schützen.`); const s = soon.reduce((q, x) => q + (x.s || 0), 0); if (s >= 8) warn.push(`Rund ${Math.round(s)} cm Neuschnee in den nächsten 8 Stunden.`);
  return { tal, berg, warn, ...(a.length > 3 ? { k: parseWx(j.slice(2)) } : {}) };
}
// ---------- Lawinen ----------
const REG = [['S', 'AT-05-14', 'Saalbach und Hinterglemm'], ['S', 'AT-05-18', 'Leogang'], ['T', 'AT-07-18', 'Fieberbrunn'], ['S', 'AT-05-10', 'Kitzsteinhorn (Glocknergruppe Nord)']], LAWK = 'AT-05-10', STUFE = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 }, SNAME = ['', 'gering', 'mäßig', 'erheblich', 'groß', 'sehr groß'];
const PROB = { new_snow: 'Neuschnee', wind_slab: 'Triebschnee', persistent_weak_layers: 'Altschnee', wet_snow: 'Nassschnee', gliding_snow: 'Gleitschnee', no_distinct_avalanche_problem: 'kein ausgeprägtes Problem', favourable_situation: 'günstige Situation' };
function parseLaw(j, land) {
  return REG.filter(r => r[0] == land).map(([l, id, name]) => { const b = (j.bulletins || []).find(b => (b.regions || []).some(r => r.regionID == id)); if (!b) return { id, name, stufe: 0 };
    const rat = (b.dangerRatings || []).map(d => ({ s: STUFE[d.mainValue] || 0, ab: d.elevation?.lowerBound, bis: d.elevation?.upperBound })); const el = (x) => x.ab ? `ab ${x.ab == 'treeline' ? 'Waldgrenze' : x.ab + ' m'}` : x.bis ? `bis ${x.bis == 'treeline' ? 'Waldgrenze' : x.bis + ' m'}` : '';
    return { id, name, stufe: Math.max(0, ...rat.map(x => x.s)), text: rat.map(x => `${x.s} ${SNAME[x.s]}${el(x) ? ' ' + el(x) : ''}`).join(', '), prob: [...new Set((b.avalancheProblems || []).map(p => PROB[p.problemType]).filter(Boolean))], kurz: clean(b.avalancheActivity?.highlights), von: b.validTime?.startTime, bis: b.validTime?.endTime } });
}
async function getJson(u, ms = 15000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, cache: 'no-cache', referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json() } finally { clearTimeout(t) } }
if (typeof module != 'undefined') module.exports = { standMs, parseLive, parseWx, parseLaw, CAMPOS, CAMS0, CAMS0K, LIVE_K, LAWK, WC, SNAME, WX_URL, LIVE_URL, LAW_URL, REG };
