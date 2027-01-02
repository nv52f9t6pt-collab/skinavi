// Skinavi Karte: MapLibre, Pisten, Lifte, Weg, Spur. Fällt die Bibliothek aus, läuft der Rest der App weiter.
'use strict';
const COL = ['#8a93a0', '#0a63c9', '#d8142c', '#15171b', '#d97706'];            // Verbindung, blau, rot, schwarz, Skiroute
const lo = p => { const [a, b] = ll(p); return [+b.toFixed(6), +a.toFixed(6)] };
const fc = f => ({ type: 'FeatureCollection', features: f }), feat = (g, c, p = {}) => ({ type: 'Feature', geometry: { type: g, coordinates: c }, properties: p });
const BM = 'https://mapsneu.wien.gv.at/basemap/';
const GA = 'https://wmts.geo.admin.ch/1.0.0/';
// Winterkarte und Relief von basemap.at reichen über die Grenze bis Samnaun. Beim Luftbild hört basemap.at an der Grenze auf, swisstopo beginnt dort: 'grenze://' legt beide übereinander
// Bei einer Fahrt von Gebiet zu Gebiet ist mehr zu sehen als die Skigebiete
const WEIT = [9.4, 46.3, 14, 48.2];
const TILES = { winter: BM + 'bmapoberflaeche/grau/google3857/{z}/{y}/{x}.jpeg', luft: BM + 'bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', luftI: GA + 'ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg', relief: BM + 'bmapgelaende/grau/google3857/{z}/{y}/{x}.jpeg', dem: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png' };
const kachelUrl = (t, z, x, y) => TILES[t].replace('{z}', z).replace('{y}', y).replace('{x}', x);
// Außerhalb ihres Landes liefern beide Dienste Weiß oder ein Bild von einem Pixel. Weiß wird deshalb durchsichtig
async function grenzKachel({ url }, ab) {
  const [z, x, y] = url.match(/\d+/g), [a, b] = await Promise.all(['luft', 'luftI'].map(async t => { try { const r = await fetch(kachelUrl(t, z, x, y), { signal: ab?.signal }); const i = r.ok && await createImageBitmap(await r.blob()); return i && i.width > 16 ? i : null } catch (e) { return null } }));
  if (!a && !b) throw new Error('keine Kachel'); if (!a || !b) return { data: a || b };
  const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 256; q.drawImage(a, 0, 0, 256, 256); const d = q.getImageData(0, 0, 256, 256), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i] > 250 && p[i + 1] > 250 && p[i + 2] > 250) p[i + 3] = 0;
  q.putImageData(d, 0, 0); q.globalCompositeOperation = 'destination-over'; q.drawImage(b, 0, 0, 256, 256); return { data: await createImageBitmap(c) };
}
const GRENZE = [[9.75, 46.6], [13.5, 47.8]];
class Karte {
  constructor(el, data, h) {
    this.h = h; this.data = data; this.follow = true; this.ok = false; if (!globalThis.maplibregl) return; const [w, s, e, n] = this.bounds();
    const ras = (u, max, b = [10.1, 46.87, 13.05, 47.6]) => ({ type: 'raster', tiles: [u], tileSize: 256, maxzoom: max, bounds: b }); maplibregl.addProtocol('grenze', grenzKachel);
    const m = this.m = new maplibregl.Map({
      container: el, attributionControl: false, minZoom: 8.8, maxZoom: 18, maxBounds: GRENZE, bounds: [[w, s], [e, n]], fitBoundsOptions: { padding: innerWidth < 760 ? { top: 74, bottom: 136, left: 12, right: 12 } : { top: 30, bottom: 30, left: 460, right: 30 } }, dragRotate: true, pitchWithRotate: false, maxPitch: 65, fadeDuration: 120, localIdeographFontFamily: false,
      style: { version: 8, sources: { winter: ras(TILES.winter, 17, WEIT), luft: ras(TILES.luft, 18, [10.5, 47, 13.05, 47.6]), relief: ras(TILES.relief, 17, WEIT), luftI: ras('grenze://{z}/{x}/{y}', 18, [10.1, 46.87, 10.5, 47.07]) }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e4eaf0' } },
        { id: 'winter', type: 'raster', source: 'winter', paint: { 'raster-brightness-min': ['interpolate', ['linear'], ['zoom'], 10, .64, 12.5, .47, 15, .42], 'raster-contrast': .2, 'raster-fade-duration': 150 } }, { id: 'kuehl', type: 'background', paint: { 'background-color': '#8fc0ff', 'background-opacity': .1 } },
        { id: 'relief', type: 'raster', source: 'relief', layout: { visibility: 'none' }, paint: { 'raster-brightness-min': .25 } }, { id: 'luft', type: 'raster', source: 'luft', layout: { visibility: 'none' }, paint: { 'raster-saturation': -.15 } },
        { id: 'luftI', type: 'raster', source: 'luftI', layout: { visibility: 'none' }, paint: { 'raster-saturation': -.15 } }] }
    });
    // Im 3D-Gelände die Höhe während der Fahrt festhalten, sonst gerät die Kamera unter den Berg
    const ease = m.easeTo.bind(m); m.easeTo = (o, e) => { if (o.center && this.weit(o.center)) o = { ...o, duration: 0 }; return ease(m.getTerrain() ? { ...o, freezeElevation: true } : o, e) };
    m.touchZoomRotate.enableRotation(); m.on('error', () => { }); m.on('styleimagemissing', e => this.icon(e.id));
    m.on('load', () => { this.layers(); this.ok = true; h.ready() }); const man = e => { if (!e.originalEvent) return; h.hand(); if (this.follow) { this.follow = false; h.moved() } }; m.on('dragstart', man); m.on('zoomstart', e => { if (e.originalEvent) { this.zoomed = Date.now(); h.hand() } }); m.on('rotatestart', man);
    m.on('click', e => this.click(e)); m.on('contextmenu', e => h.hold(xy(e.lngLat.lat, e.lngLat.lng))); let tm; m.on('touchstart', e => { clearTimeout(tm); if (e.points.length == 1) tm = setTimeout(() => h.hold(xy(e.lngLat.lat, e.lngLat.lng)), 650) }); for (const x of ['touchmove', 'touchend', 'touchcancel', 'dragstart']) m.on(x, () => clearTimeout(tm)); m.on('rotate', () => h.turned(m.getBearing()));
  }
  bounds() { return [12.539, 47.347, 12.761, 47.467] }
  // Schilder wie an der Piste: runde Scheibe mit Nummer, Lifte als dunkles Schild
  icon(id) {
    const m = this.m, [k, a, t] = id.split('~'), R = 3, c = document.createElement('canvas'), x = c.getContext('2d'); if (m.hasImage(id)) return; const F = 'system-ui,-apple-system,sans-serif';
    const size = (w, h) => { c.width = w * R; c.height = h * R; x.scale(R, R); x.textAlign = 'center'; x.textBaseline = 'middle' };
    if (k == 'p') { const w = Math.max(20, 9 + t.length * 7); size(w + 4, 24); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(0, 0, w + 4, 24, 12); x.fill(); x.fillStyle = COL[a]; x.beginPath(); x.roundRect(2, 2, w, 20, 10); x.fill(); x.fillStyle = '#fff'; x.font = '700 11.5px ' + F; x.fillText(t, w / 2 + 2, 12.6) }
    else if (k == 'l') { const w = Math.max(22, 10 + t.length * 7.4); size(w + 4, 22); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(0, 0, w + 4, 22, 6); x.fill(); x.fillStyle = a == 0 ? '#9a4a4a' : '#22262d'; x.beginPath(); x.roundRect(2, 2, w, 18, 4.5); x.fill(); x.fillStyle = '#fff'; x.font = '700 11px ' + F; x.fillText(t, w / 2 + 2, 11.5); if (a == 0) { x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(5, 18); x.lineTo(w - 1, 4); x.stroke() } }
    else if (k == 'pfeil') { size(12, 12); x.strokeStyle = a; x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(4, 2.5); x.lineTo(8.5, 6); x.lineTo(4, 9.5); x.stroke() }
    else if (k == 'poi') { const f = { hut: '#a4520c', park: '#2563a8', wc: '#4b5563', hilfe: '#c81e1e', cam: '#5b21b6', auto: '#0b5d43', treff: '#be185d', ziel: '#0b5d43', ort: '#1673ff', bus: '#d9480f', zug: '#3b3f8f' }[a] || '#444', S = a == 'ziel' || a == 'auto' || a == 'treff' ? 34 : 24; size(S, S); x.fillStyle = '#fff'; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.fill(); x.fillStyle = t == '0' ? '#8b8f96' : f; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, 7); x.fill(); x.save(); x.translate(S / 2 - 8 * S / 24, S / 2 - 8 * S / 24); x.scale(S / 24 * 16 / 24, S / 24 * 16 / 24); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round'; const P = new Path2D(ICON[a] || ''); x.stroke(P); x.restore() }
    else if (k == 'peak') { size(12, 11); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(6, 0); x.lineTo(12, 11); x.lineTo(0, 11); x.fill(); x.fillStyle = '#3a4350'; x.beginPath(); x.moveTo(6, 2.6); x.lineTo(9.9, 9.8); x.lineTo(2.1, 9.8); x.fill() } else size(1, 1);
    m.addImage(id, x.getImageData(0, 0, c.width, c.height), { pixelRatio: R });
  }
  layers() {
    const m = this.m, z = (...a) => ['interpolate', ['exponential', 1.6], ['zoom'], ...a], src = (id, d) => m.addSource(id, { type: 'geojson', data: d || fc([]), tolerance: .2 }), add = (id, type, source, paint, o = {}) => m.addLayer({ id, type, source, paint, layout: o.layout || {}, ...(o.filter ? { filter: o.filter } : {}), ...(o.min ? { minzoom: o.min } : {}) });
    for (const s of ['area', 'piste', 'lift', 'liftp', 'poi', 'cams', 'fern', 'route', 'gone', 'track', 'mark', 'treff', 'sel', 'strasse']) src(s); const col = ['match', ['get', 'd'], 1, COL[1], 2, COL[2], 3, COL[3], 4, COL[4], COL[0]], rnd = { 'line-cap': 'round', 'line-join': 'round' };
    add('area', 'fill', 'area', { 'fill-color': col, 'fill-opacity': .16 });
    add('piste-rand', 'line', 'piste', { 'line-color': '#fff', 'line-width': z(10, 3, 13, 5, 16, 13), 'line-opacity': .9 }, { layout: rnd, filter: ['!=', ['get', 'z'], 1] });
    add('piste', 'line', 'piste', { 'line-color': col, 'line-width': z(10, 1.8, 13, 3.1, 16, 7.5) }, { layout: rnd, filter: ['all', ['!=', ['get', 'z'], 1], ['!=', ['get', 'd'], 4]] });
    add('piste-route', 'line', 'piste', { 'line-color': COL[4], 'line-width': z(10, .9, 13, 2, 16, 5), 'line-dasharray': [2, 1.6] }, { filter: ['all', ['!=', ['get', 'z'], 1], ['==', ['get', 'd'], 4]] });
    add('piste-zu', 'line', 'piste', { 'line-color': '#7a828c', 'line-width': z(10, .8, 13, 2.2, 16, 6), 'line-dasharray': [.8, 1.8] }, { filter: ['==', ['get', 'z'], 1] });
    add('sel', 'line', 'sel', { 'line-color': '#ffc21a', 'line-width': z(10, 4, 13, 9, 16, 20), 'line-opacity': .75 }, { layout: rnd });
    add('track-rand', 'line', 'track', { 'line-color': '#fff', 'line-width': z(10, 2.6, 14, 5.5) }, { layout: rnd }); add('track', 'line', 'track', { 'line-color': ['case', ['==', ['get', 'l'], 1], '#8c6bd1', '#6d28d9'], 'line-width': z(10, 1.4, 14, 3) }, { layout: rnd });
    // Anfahrt: Auto blau, Bus orange, Bahn dunkel. Gestrichelt ist, was nur angedeutet ist
    const art = ['match', ['get', 'k'], 'auto', '#1673ff', 'bus', '#d9480f', 'bahn', '#3b3f8f', '#4b5563']; add('strasse-rand', 'line', 'strasse', { 'line-color': '#fff', 'line-width': z(7, 5, 11, 7, 16, 15) }, { layout: rnd });
    add('strasse', 'line', 'strasse', { 'line-color': art, 'line-width': z(7, 3.2, 11, 4.6, 16, 10) }, { layout: rnd, filter: ['==', ['get', 'g'], 0] }); add('strasse-g', 'line', 'strasse', { 'line-color': art, 'line-width': z(7, 3.2, 11, 4, 16, 7), 'line-dasharray': [1.6, 1.3] }, { filter: ['==', ['get', 'g'], 1] });
    add('fern', 'line', 'fern', { 'line-color': '#12805a', 'line-width': z(10, 2.4, 13, 4.6, 16, 10), 'line-opacity': .42 }, { layout: rnd });
    add('gone', 'line', 'gone', { 'line-color': '#7fa598', 'line-width': z(10, 3, 13, 6, 16, 14), 'line-opacity': .7 }, { layout: rnd });
    add('route-rand', 'line', 'route', { 'line-color': '#04382a', 'line-width': z(10, 5, 13, 10, 16, 23) }, { layout: rnd }); add('route', 'line', 'route', { 'line-color': '#19d884', 'line-width': z(10, 3, 13, 6.6, 16, 16.5) }, { layout: rnd });
    add('lift-rand', 'line', 'lift', { 'line-color': '#fff', 'line-width': z(10, 2, 13, 4, 16, 6.5), 'line-opacity': .85 }); add('lift', 'line', 'lift', { 'line-color': '#22262d', 'line-width': z(10, .9, 13, 1.9, 16, 3) }, { filter: ['!=', ['get', 'z'], 1] }); add('lift-zu', 'line', 'lift', { 'line-color': '#b04a4a', 'line-width': z(10, .9, 13, 1.7, 16, 3), 'line-dasharray': [2, 2] }, { filter: ['==', ['get', 'z'], 1] });
    add('piste-pfeil', 'symbol', 'piste', {}, { min: 13.6, filter: ['==', ['get', 'two'], 0], layout: { 'symbol-placement': 'line', 'symbol-spacing': 95, 'icon-image': 'pfeil~#fff', 'icon-size': z(13, .5, 16, 1), 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    add('route-pfeil', 'symbol', 'route', {}, { min: 11.5, layout: { 'symbol-placement': 'line', 'symbol-spacing': 60, 'icon-image': 'pfeil~#04382a', 'icon-size': z(12, .7, 16, 1.7), 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    const txt = { 'text-color': '#1b222b', 'text-halo-color': '#fff', 'text-halo-width': 1.8 }, T = (f, s, o) => ({ 'text-field': f, 'text-size': s, 'text-font': ['Open Sans Bold'], ...o });
    add('gipfel', 'symbol', 'poi', txt, { min: 11.6, filter: ['==', ['get', 'k'], 'peak'], layout: { 'icon-image': 'peak~~', ...T(['get', 'n'], 11, { 'text-anchor': 'top', 'text-offset': [0, .6], 'text-optional': true }) } });
    add('ort', 'symbol', 'poi', { ...txt, 'text-halo-width': 2.2 }, { filter: ['==', ['get', 'k'], 'ort'], layout: T(['get', 'n'], z(10, 12, 14, 17), {}) });
    add('piste-nr', 'symbol', 'piste', {}, { min: 12.2, filter: ['!=', ['get', 'ref'], ''], layout: { 'symbol-placement': 'line', 'symbol-spacing': 240, 'icon-image': ['concat', 'p~', ['to-string', ['get', 'd']], '~', ['get', 'ref']], 'icon-rotation-alignment': 'viewport', 'icon-size': z(12, .72, 15, 1), 'icon-padding': 1 } });
    add('poi', 'symbol', 'poi', txt, { min: 13.2, filter: ['in', ['get', 'k'], ['literal', ['hut', 'park', 'wc', 'hilfe']]], layout: { 'icon-image': ['concat', 'poi~', ['get', 'k'], '~', ['to-string', ['get', 'st']]], 'icon-size': z(13, .72, 16, 1), ...T(['case', ['==', ['get', 'k'], 'hut'], ['get', 'n'], ''], 11, { 'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true }) } });
    add('lift-nr', 'symbol', 'liftp', {}, { min: 10.8, layout: { 'icon-image': ['concat', 'l~', ['to-string', ['get', 'o']], '~', ['get', 'ref']], 'icon-size': z(11, .7, 14, 1), 'icon-padding': 0, 'symbol-sort-key': ['get', 'q'] } });
    // Kameras: aus der Ferne nur, wo Platz ist, näher dran immer. Stehen zwei an einer Stelle, rücken sie nebeneinander
    const cam = (id, o, L) => add(id, 'symbol', 'cams', {}, { ...o, layout: { 'icon-image': 'poi~cam~1', 'icon-size': z(10, .8, 13, 1.1, 16, 1.35), 'icon-offset': ['match', ['get', 'q'], 1, ['literal', [26, 0]], 2, ['literal', [-26, 0]], ['literal', [0, 0]]], ...L } }); cam('cam-fern', {}, { 'icon-padding': 0 }); m.setLayerZoomRange('cam-fern', 0, 12); cam('cam', { min: 12 }, { 'icon-allow-overlap': true });
    add('zeig', 'symbol', 'poi', { ...txt, 'text-halo-width': 2.2 }, { filter: ['==', ['get', 'i'], -1], layout: { 'icon-image': ['concat', 'poi~', ['get', 'k'], '~', ['to-string', ['get', 'st']]], 'icon-allow-overlap': true, 'icon-ignore-placement': true, ...T(['get', 'n'], 12.5, { 'text-anchor': 'top', 'text-offset': [0, 1.3], 'text-optional': true }) } });
    add('mark', 'symbol', 'mark', { ...txt, 'text-halo-width': 2 }, { layout: { 'icon-image': ['concat', 'poi~', ['get', 'k'], '~1'], 'icon-allow-overlap': true, ...T(['get', 'n'], 12, { 'text-anchor': 'top', 'text-offset': [0, 1.5], 'text-optional': true }) } });
    m.getSource('area').setData(fc(this.data.pistes.filter(s => s.area && s.p.length > 3).map(s => feat('Polygon', [[...s.p.map(lo), lo(s.p[0])]], { d: s.d }))));
    m.getSource('poi').setData(fc(this.data.pois.map(o => feat('Point', lo(o.p), { k: o.k, n: o.k == 'peak' && o.z ? `${o.n}\n${o.z} m` : o.n || '', st: 1, i: o.i })))); this.status(() => null, () => null, () => null);
  }
  // Sperren und Betrieb einfärben: 1 offen, 0 zu, null unbekannt
  status(lift, run, hut) {
    if (!this.m?.getSource('piste')) return; const m = this.m; m.getSource('piste').setData(fc(this.data.pistes.filter(s => !s.area).map(s => feat('LineString', s.p.map(lo), { i: s.i, d: s.con && !s.ref ? 0 : s.d, ref: s.ref || '', z: run(s) === 0 ? 1 : 0, two: s.two || s.con ? 1 : 0 }))));
    const L = this.data.lifts.filter(l => !l.teil); m.getSource('lift').setData(fc(L.map(l => feat('LineString', l.p.map(lo), { i: l.i, z: lift(l) === 0 ? 1 : 0 })))); m.getSource('liftp').setData(fc(L.filter(l => l.ref && !/^ZX?/.test(l.ref) || l.len > 900).map(l => { const p = at(l.p, l.len * .5); const q = onMid(l); return feat('Point', lo(q), { i: l.i, ref: l.sh || (/^Z/.test(l.ref) ? l.name.slice(0, 12) : l.ref), o: lift(l) === 0 ? 0 : 1, q: -l.len }) })));
    m.getSource('poi').setData(fc(this.data.pois.map(o => feat('Point', lo(o.p), { k: o.k, n: o.k == 'peak' && o.z ? `${o.n}\n${o.z} m` : o.n || '', st: o.k == 'hut' && hut(o) === 0 ? 0 : 1, i: o.i }))));
    this.kameras();
  }
  layer(n) { if (!this.ok) return; for (const k of ['winter', 'relief', 'luft', 'luftI']) this.m.setLayoutProperty(k, 'visibility', k.replace('I', '') == n ? 'visible' : 'none'); this.m.setLayoutProperty('kuehl', 'visibility', n == 'winter' ? 'visible' : 'none') }
  drei(on) { if (!this.ok) return; const m = this.m; try { if (on) { if (!m.getSource('dem')) m.addSource('dem', { type: 'raster-dem', tiles: [TILES.dem], tileSize: 256, maxzoom: 14, encoding: 'terrarium', bounds: [10.1, 46.85, 13.05, 47.6] }); m.setTerrain({ source: 'dem', exaggeration: 1.25 }); m.easeTo({ pitch: 60, duration: 700 }) } else { m.setTerrain(null); m.easeTo({ pitch: 0, duration: 500 }) } this.d3 = on } catch (e) { } }
  route(r, prog = 0) { if (!this.ok) return; const S = (n, p) => this.m.getSource(n).setData(p.length > 1 ? feat('LineString', p.map(lo)) : fc([])); if (!r) { S('route', []); S('gone', []); S('fern', []); this.fe = null; return } let k = 1; while (k < r.cum.length - 1 && r.cum[k] < prog) k++; const a = r.pts[k - 1], b = r.pts[k], f = Math.max(0, Math.min(1, (prog - r.cum[k - 1]) / ((r.cum[k] - r.cum[k - 1]) || 1))), c = b ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] : a; S('gone', prog > 5 ? [...r.pts.slice(0, k), c] : []); 
    // Kräftig nur bis zum übernächsten Lift, der Rest der Runde blass. So bleibt klar, welcher Ast jetzt dran ist
    let e = r.pts.length; if (r.leg) { let j = r.leg[k - 1], n = 0; for (; j < r.legs.length; j++) if ('ld'.includes(r.legs[j].k) && n++) break; if (j < r.legs.length) e = Math.max(k + 1, r.leg.indexOf(j) + 1) } S('route', [c, ...r.pts.slice(k, e)]); if (this.fe != e || this.fr != r) { this.fe = e; this.fr = r; S('fern', r.pts.slice(e - 1)) } }
  track(t) { if (!this.ok) return; const f = []; let c = null, L = -1; for (const q of t) { const l = q[4] ? 1 : 0; if (!c || l != L || q[3] - c.t > 900 || dist(q, c.p.at(-1)) > 900) { const n = { p: c && l != L && q[3] - c.t < 900 ? [c.p.at(-1)] : [], l }; f.push(n); c = n; L = l } c.p.push(q); c.t = q[3] } this.m.getSource('track').setData(fc(f.filter(x => x.p.length > 1).map(x => feat('LineString', x.p.map(lo), { l: x.l })))) }
  marks(a) { if (this.ok) this.m.getSource('mark').setData(fc(a.map(x => feat('Point', lo(x.p), { k: x.k, n: x.n || '' })))) }
  // Hütten oder WCs in jeder Zoomstufe groß zeigen, den gewählten Ort (Nummer i) noch größer
  zeig(k, i) {
    if (k !== undefined) this.zk = k; if (i !== undefined) this.zi = i; if (!this.ok) return; const m = this.m, a = this.zk || '-', b = this.zi ?? -1, an = ['any', ['==', ['get', 'k'], a], ['==', ['get', 'i'], b]];
    m.setFilter('zeig', an); m.setFilter('poi', ['all', ['in', ['get', 'k'], ['literal', ['hut', 'park', 'wc', 'hilfe']]], ['!', an]]); const w = (x, y) => ['case', ['==', ['get', 'i'], b], x, y];
    m.setLayoutProperty('zeig', 'icon-size', ['interpolate', ['linear'], ['zoom'], 10, w(1.4, .72), 13, w(1.75, 1.15)]); m.setLayoutProperty('zeig', 'symbol-sort-key', w(0, 1)); m.setLayoutProperty('zeig', 'text-offset', w(['literal', [0, 1.9]], ['literal', [0, 1.3]]));
  }
  // Anfahrt auf der Straße: [{ k: auto|bus|bahn|fuss, pts, g: 1 = nur angedeutet }]. Lange Strecken brauchen mehr Abstand als das Skigebiet
  strasse(a) {
    if (!this.m) return; const lang = !!a?.some(x => x.pts.length > 1 && dist(x.pts[0], x.pts.at(-1)) > 15000); if (this.ok) this.m.getSource('strasse').setData(fc((a || []).filter(x => x.pts.length > 1).map(x => feat('LineString', x.pts.map(lo), { k: x.k, g: x.g ? 1 : 0 }))));
    if (lang == !!this.lang) return; this.lang = lang; const m = this.m;
    // Für die lange Strecke die Grenzen der Karte öffnen, danach zurück zum alten Ausschnitt, sonst steht man mitten in Tirol
    if (lang) { this.vorher = { center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing() }; m.setMaxBounds(null); m.setMinZoom(4) } else { m.jumpTo(this.vorher); m.setMaxBounds(GRENZE); m.setMinZoom(8.8) }
  }
  kameras() { if (this.ok || this.m?.getSource('cams')) this.m.getSource('cams').setData(fc(this.h.cams().map(c => feat('Point', lo(c.p), { id: c.id, q: c.q })))) }
  select(lines) { if (this.ok) this.m.getSource('sel').setData(fc((lines || []).map(p => feat('LineString', p.map(lo))))) }
  // Eigener Standort mit Blickrichtung
  puck(p, hd, acc) { if (!this.m) return; if (!this.pk) { const e = document.createElement('div'); e.className = 'puck'; e.innerHTML = '<svg viewBox="-40 -40 80 80" width="80" height="80"><defs><radialGradient id="kg"><stop offset="0" stop-color="#1673ff" stop-opacity=".55"/><stop offset="1" stop-color="#1673ff" stop-opacity="0"/></radialGradient></defs><path class="keg" d="M0 0L-19 -36A41 41 0 0 1 19 -36Z" fill="url(#kg)"/><circle r="13" fill="#fff"/><circle r="9.5" fill="#1673ff"/><path class="spitz" d="M0 -6L4.6 4.4L0 2L-4.6 4.4Z" fill="#fff"/></svg>'; this.pk = new maplibregl.Marker({ element: e, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(lo(p)).addTo(this.m) } this.pk.setLngLat(lo(p)); this.pk.getElement().classList.toggle('blind', hd == null); if (hd != null) this.pk.setRotation(hd) }
  // Kamera: fährt mit, dreht beim Navigieren in Fahrtrichtung
  // Zwischen Saalbach und Ischgl springen statt fliegen
  weit(c) { const a = this.m.getCenter(), b = maplibregl.LngLat.convert(c); return Math.abs(a.lng - b.lng) > .6 }
  cam(p, o = {}) { if (!this.m || !this.follow || Date.now() - (this.zoomed || 0) < 2500 && !o.force) return; const c = { center: lo(p), duration: o.fast ? 0 : 950, easing: t => t, offset: [0, ((o.top || 0) - (o.bottom || 0)) / 2] }; if (o.bear != null) c.bearing = o.bear; if (o.zoom && Date.now() - (this.zoomed || 0) > 25000) c.zoom = o.zoom; if (this.d3) c.pitch = 58; else if (o.pitch != null) c.pitch = o.pitch; this.m.easeTo(c) }
  fit(pts, pad = 60, o = {}) { if (!this.m || !pts.length) return; const b = new maplibregl.LngLatBounds(); for (const p of pts) b.extend(lo(p)); this.follow = false; this.m.fitBounds(b, { padding: typeof pad == 'number' ? pad : { left: 40, right: 40, ...pad }, maxZoom: 16, bearing: 0, pitch: this.d3 ? 40 : 0, linear: !!this.d3, duration: 700, ...o, ...(this.weit(b.getCenter()) ? { duration: 0 } : {}) }) }
  click(e) {
    const m = this.m, b = r => [[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], q = (l, r) => m.queryRenderedFeatures(b(r), { layers: l.filter(x => m.getLayer(x)) })[0]; const c = q(['cam', 'cam-fern'], 12); if (c) return this.h.tap('cam', c.properties.id); let f = q(['zeig'], 16) || q(['poi', 'lift-nr'], 14); if (f) return this.h.tap(f.source == 'poi' ? 'poi' : 'lift', f.properties.i);
    f = q(['piste-nr'], 12) || q(['lift', 'lift-zu'], 8) || q(['piste', 'piste-zu', 'piste-route'], 14); if (f) return this.h.tap(f.source == 'lift' ? 'lift' : 'piste', f.properties.i); this.h.tap(null);
  }
}
const onMid = l => { const m = l.len * .5; let s = 0; for (let i = 1; i < l.p.length; i++) { const d = dist(l.p[i - 1], l.p[i]); if (s + d >= m) { const f = (m - s) / d, a = l.p[i - 1], b = l.p[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] } s += d } return l.p[0] };
// Alle Kacheln, die man auf den Pisten braucht. z bis 14 flächig, darüber nur entlang von Pisten und Liften. netz: 'S' Saalbach bis Kaprun, 'I' Ischgl und Samnaun
function tileList(data, layer = 'winter', zMax = 17, netz = 'S') {
  const S = new Set(), T = (la, lon, z) => { const n = 2 ** z, r = la * Math.PI / 180; return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n)] };
  for (let z = 9; z <= 13; z++) for (const [n, w, s, e] of netz == 'I' ? [[47.03, 10.2, 46.91, 10.45]] : [[47.46, 12.5, 47.29, 12.83], [47.285, 12.66, 47.185, 12.775]]) { const [x0, y0] = T(n, w, z), [x1, y1] = T(s, e, z); for (let x = x0; x <= x1; x++)for (let y = y0; y <= y1; y++)S.add(z + '/' + y + '/' + x) }
  for (let z = 14; z <= zMax; z++) for (const w of [...data.pistes, ...data.lifts]) { if ((w.reg == 'I') != (netz == 'I') || w.reg == 'Z' && z > 15 || (w.reg == 'K' || w.reg == 'I') && z > 16) continue; for (let i = 0; i < w.p.length; i++) { const [la, lon] = ll(w.p[i]), [x, y] = T(la, lon, z), e = z < 16 ? 1 : 0; for (let a = -e; a <= e; a++)for (let b = -e; b <= e; b++)S.add(z + '/' + (y + b) + '/' + (x + a)) } }
  return [...S].flatMap(k => { const [z, y, x] = k.split('/'); return (layer == 'luft' && netz == 'I' ? ['luft', 'luftI'] : [layer]).map(t => kachelUrl(t, z, x, y)) });
}
