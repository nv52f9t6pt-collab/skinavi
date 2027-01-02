// Skinavi Planer: Umkehrzeit und Runden nach Zeit. Ohne Oberfläche.
'use strict';
if (typeof require != 'undefined') Object.assign(globalThis, require('./core.js'));

// Knoten rund um ein Ziel (Hütte, Auto, Treffpunkt) mit dem Fußweg als Zusatzkosten in Sekunden
function goalNear(g, p, r = 420) {
  let a = g.near(p, r); if (!a.length) a = g.near(p, 1200); if (!a.length) return null; const m = new Map(); const lim = Math.max(60, a[0][0] + 45);
  for (const [q, i] of a) { if (q > lim) break; const up = p[2] == null ? 0 : p[2] - g.N[i][2]; if (up > 25 && q > 40) continue; m.set(i, q / 1.05 + Math.max(0, up) * 6) } if (!m.size) for (const [q, i] of a.slice(0, 6)) m.set(i, q / .8); return m;
}
/* Umkehrzeit: späteste Uhrzeit, zu der man hier Richtung Ziel losfahren muss.
   home: Map aus goalNear. Zählt nur Lifte und Pisten. Führt von einem Ort auf Ski gar nichts zum Ziel, etwa aus einem anderen Skigebiet, zählen die Busse mit.
   buf = Minuten Reserve vor jedem Liftschluss */
class Home {
  constructor(g, home, o, end = 17 * 60) { this.g = g; this.o = o; this.L = latest(g, home, end, { ...o, shut: e => e.k == 'b' || o.shut?.(e) }); this.B = latest(g, home, 19 * 60, { ...o, ski: end }) }
  // Standort -> Minuten seit Mitternacht oder null, wenn es nicht (mehr) geht
  at(p) { const f = L => { let best = -Infinity; for (const r of [320, 800]) { for (const [c, i] of starts(this.g, p, r)) { const x = L[i] - c / 60; if (x > best) best = x } if (best > -Infinity) break } return best }; const a = f(this.L), x = a > -Infinity ? a : f(this.B); return x == -Infinity ? null : x }
  node(i) { const x = this.L[i] > -Infinity ? this.L[i] : this.B[i]; return x == -Infinity ? null : x }
  // Braucht der Rückweg von hier einen Bus?
  bus(i) { return this.L[i] == -Infinity && this.B[i] > -Infinity }
}

// Orte im Tal mit Straße und Bus: Talstation, Ort, Tal (G Glemmtal, L Leogang, F Fieberbrunn, K Kaprun, P Paznaun, N Samnaun)
const TAL = [['A1', 'Saalbach', 'G'], ['H1', 'Saalbach', 'G'], ['B3', 'Hinterglemm', 'G'], ['D1', 'Hinterglemm', 'G'], ['C1', 'Hinterglemm', 'G'], ['I1', 'Vorderglemm', 'G'], ['ZX1', 'Viehhofen', 'G'], ['L1', 'Leogang', 'L'], ['F1', 'Fieberbrunn', 'F'], ['KGJ1', 'Kaprun, Talstation Kitzsteinhorn', 'K'], ['KMK', 'Kaprun', 'K'], ['Z1', 'Schüttdorf', 'Z'], ['Z4', 'Zell am See', 'Z'], ['Z7', 'Zell am See, Talstation Schmittenhöhebahn', 'Z'], ['YA1', 'Ischgl', 'P'], ['YA2', 'Ischgl', 'P'], ['YA3', 'Ischgl', 'P'], ['YL1', 'Samnaun, Ravaisch', 'N']];
const talOrte = data => TAL.map(([r, ort, tal]) => ({ l: liftBy(data, r), ort, tal })).filter(x => x.l);
// In welchem Tal liegt ein Punkt? Nächste Talstation
const talVon = (data, p) => talOrte(data).filter(x => regOf(x.l.p[0]) == regOf(p)).map(x => [dist(x.l.p[0], p), x]).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
/* Kein Weg mehr zum Auto: der beste Weg in einen Ort, möglichst im selben Tal wie das Auto. Liefert { l, ort, tal, r } oder null */
function insTal(g, data, from, autoP, o) {
  const a = talOrte(data), z = autoP && talVon(data, autoP)?.tal;
  for (const T of z ? [a.filter(x => x.tal == z), a.filter(x => x.tal != z)] : [a]) { const m = new Map(T.map(x => [x.l.a, 0])), r = m.size && plan(g, from, [{ goal: m, name: 'Tal' }], { ...o, shut: e => e.k == 'b' || o.shut?.(e) }); if (r && r.fail == null) return { ...T.find(x => x.l.a == r.end), r } } return null;
}

const STYLES = { genuss: { name: 'Gemütlich', d: [0, 1.15, 1, .15, 0], steep: 0 }, sport: { name: 'Sportlich', d: [0, .55, 1.2, 1.3, 0], steep: 1 }, neu: { name: 'Neue Pisten', d: [0, 1, 1.1, .7, 0], neu: 1 }, best: { name: 'Lieblingspisten', d: [0, 1, 1, .8, 0], best: 1 } };
class Planner {
  constructor(data, g, o) { this.data = data; this.g = g; this.o = o; this.P = new Map(); this.lifts = data.lifts.filter(l => o.reg == 'I' ? l.reg == 'I' && l.len > 550 && !l.teil && !/^Y([GP]\d|B5|N5|O2)$/.test(l.ref) && !o.shut?.({ k: 'l', s: l }) : o.reg == 'K' ? l.reg == 'K' && l.len > 550 && !/^(KGB|KGS|KL\d)$/.test(l.ref) && !o.shut?.({ k: 'l', s: l }) : l.reg == 'Z' ? l.len > 550 && l.ref != 'Z26' && !o.shut?.({ k: 'l', s: l }) : l.reg == 'S' && l.ref && (l.len > 550 || /^(B3|G3|E1|G2)$/.test(l.ref)) && !/^(A7|A8|A11|A12|F6|F7|F3|F4|L8|L10|D4)$/.test(l.ref) && !o.shut?.({ k: 'l', s: l })) }
  // Abfahrten von einem Knoten zu allen Talstationen, nur auf Ski
  from(n) {
    let r = this.P.get(n); if (r) return r; const g = this.g, T = tree(g, n, { ...this.o, nolift: true, max: 40 * 60 }); r = [];
    for (const l of this.lifts) for (const [a, b, k] of quer(l) ? [[l.a, l.b, 'l'], [l.b, l.a, 'd']] : [[l.a, l.b, 'l']]) { if (T.D[a] == Infinity || a == n && false) continue; const path = T.path(a); let walk = 0, m = 0, black = 0; const keys = new Map(); let dz = 0;
      for (const e of path) { if (e.k == 'w') walk += e.L; else { m += e.L; if (e.dz < 0) dz -= e.dz; if (e.s.d > (this.o.lvl || 2)) black += e.L; const key = e.s.key || '~'; const o = keys.get(key) || { L: 0, d: e.s.d, s: e.s }; o.L += e.L; keys.set(key, o) } }
      if (walk > 380 || black > 60) continue; r.push({ l, a, b, k, t: T.T[a] / 60, m, dz, keys, walk }) }
    this.P.set(n, r); return r;
  }
  /* start: Knoten oder Standort, end: Map Ziel, t0: jetzt (Minuten), t1: spätestens zurück */
  run(from, end, t0, t1, style, x = {}) {
    const g = this.g, o = this.o, S = STYLES[style], L = latest(g, end, t1, { ...o, shut: e => e.k == 'b' || o.shut?.(e) }), rate = x.rate || {}, ride = x.ride || {};
    let n0 = from.n, lead = 0; if (n0 === undefined) { let s = null; for (const r of [400, 800]) { s = starts(g, from, r).sort((a, b) => a[0] - b[0]).find(x => this.from(x[1]).length); if (s) break } if (!s) return null; n0 = s[1]; lead = s[2] / 60 }
    const val = (k, v) => { let w = S.d[v.d] ?? 1; if (v.d > (o.lvl || 2)) w *= .1; const r = rate[k]; if (r) w *= [0, .1, .4, 1, 1.45, 1.9][r]; else if (S.best) w *= .55; if (S.neu) w *= ride[k] ? .3 : 1.5; if (k == '~') w *= .4; return w };
    let beam = [{ n: n0, t: t0 + lead, sc: 0, seq: [], used: new Map(), rides: new Map() }], best = null; const fin = b => b.sc * (b.t - t0 > 0 ? 1 : 0);
    for (let depth = 0; depth < 40 && beam.length; depth++) {
      const next = []; for (const b of beam) for (const r of this.from(b.n)) {
        const h = o.open?.(r.l); let t = b.t + r.t; if (h && t < h[0]) t = h[0]; if (h && t + (o.wait ?? 180) / 60 > h[1] - (o.buf ?? 0)) continue; t += r.l.min + (o.wait ?? 180) / 60; if (t > L[r.b]) continue;
        const again = b.rides.get(r.l.i) || 0; if (again >= 3) continue; let s = 0; for (const [k, v] of r.keys) { const u = b.used.get(k) || 0; s += v.L * val(k, v) * (u > v.L * .6 ? .22 : 1) } if (S.steep) s += r.dz * 2.2; s -= r.walk * 2.5; s *= again ? .7 : 1; s += Math.min(350, r.l.len * .1) + (r.l.kind == 'gondel' || r.l.kind == 'pendel' || r.l.warm ? S == STYLES.genuss ? 160 : 40 : 0);
        const used = new Map(b.used); for (const [k, v] of r.keys) used.set(k, (used.get(k) || 0) + v.L); const rides = new Map(b.rides); rides.set(r.l.i, again + 1); next.push({ n: r.b, t, sc: b.sc + s, seq: [...b.seq, r], used, rides });
      }
      // Je Bergstation die besten Varianten behalten, damit die Suche breit bleibt
      next.sort((a, b) => b.sc / Math.max(20, b.t - t0) - a.sc / Math.max(20, a.t - t0)); const per = new Map(); beam = []; for (const b of next) { const c = per.get(b.n) || 0; if (c >= 4) continue; per.set(b.n, c + 1); beam.push(b); if (beam.length >= 90) break }
      for (const b of beam) if (!best || b.sc > best.sc) best = b;
    }
    if (!best) return null; const stops = best.seq.map((r, i) => ({ lift: r.l, pref: best.seq[i + 1] ? new Set([...best.seq[i + 1].keys].filter(([k, v]) => k != '~' && v.L > 120).map(x => x[0])) : null })); return { stops, score: best.sc, t: best.t };
  }
}
if (typeof module != 'undefined') module.exports = { talOrte, insTal, talVon, goalNear, Home, Planner, STYLES };
