// Skinavi Navigator: Standort -> Lift/Piste erkennen, Weg verfolgen, ansagen, neu rechnen. Ohne Oberfläche.
'use strict';
if (typeof require != 'undefined') Object.assign(globalThis, require('./core.js'));

/* h (Verbindung zur App):
   now()          Uhrzeit in Minuten seit Mitternacht
   opts()         Optionen der Wegsuche (lvl, wait, pace, open, shut, rate)
   say(text, art) Ansage. art: 'weg' | 'jetzt' | 'info' | 'warn'
   on(name, wert) Ereignisse: route, lift, top, ziel, neu, abfahrt, piste, hinweis */
class Nav {
  constructor(data, g, h) { this.data = data; this.g = g; this.h = h; this.cand = new Map(); this.reset(); this.goal = null; this.route = null; this.desc = this.fresh() }
  reset() { this.pos = null; this.prev = null; this.hp = null; this.lift = null; this.ski = null; this.hd = null; this.v = 0; this.off = 0; this.offFrom = null; this.cand.clear(); this.luecke = null; this.zweifel = null; this.t = 0 }
  fresh() { return { keys: new Map(), m: 0, down: 0, max: 0, t0: null, t1: null, zTop: null } }

  // ---------- Ziel ----------
  /* goal: { name, stops:[{lift,pref}|{goal,name,p}], kind:'lift'|'ort'|'auto'|'runde', lvl? } */
  setGoal(goal, at = 0) { this.goal = goal; this.at = Math.max(0, Math.min(at, goal.stops.length - 1)); this.done = false; this.gesagt = new Set(); const r = this.replan('start'); if (!r) { this.goal = null; this.route = null } return r }
  clear() { this.goal = null; this.route = null; this.done = false; this.h.on('route', null) }
  opts(t0) { const o = this.h.opts(); return { ...o, lvl: Math.max(o.lvl || 2, this.goal?.lvl || 0), t0: t0 ?? this.h.now() } }
  // Weg ab hier zu den restlichen Zielen. why: 'start' | 'ab' (abgekommen) | 'lift' (anderer Lift) | 'sperre'
  replan(why) {
    // Im fahrenden Bus gibt es keinen neuen Weg von der Straße aus
    if (!this.goal || this.bus && why == 'sperre') return null; this.bus = null; const g = this.g, stops = this.goal.stops.slice(this.at), t0 = this.h.now(); let from, lead = 0, pre = [];
    if (this.lift) { const l = this.lift; from = { n: l.dir > 0 ? l.l.b : l.l.a }; lead = l.l.min * 60 * (1 - l.f); pre = [this.g.E[l.dir > 0 ? l.l.a : l.l.b].find(e => e.s == l.l)];
      const s = stops[0]; if (s?.lift == l.l) { this.at++; stops.shift(); if (!stops.length) stops.push({ goal: from.n, name: s.lift.name, p: g.N[from.n] }), this.at-- } }
    else if (!this.pos) return null; else from = this.pos;
    const r = planRest(g, from, stops, { ...this.opts(t0 + lead / 60), pref0: this.at ? this.goal.stops[this.at - 1]?.pref : null });
    if (!r) return null; r.hinweis = this.hinweis(r);
    if (pre.length) { r.edges = [...pre, ...r.edges]; r.time += lead; r.marks = r.marks.map(x => x + 1); r.start = pre[0].from }
    else approach(g, this.pos, r);
    this.setRoute(r, why); return this.route;
  }
  // Was am Weg anders ist als geplant. Jede Sache nur einmal sagen
  hinweis(r) {
    const G = this.gesagt ||= new Set(), neu = k => !G.has(k) && G.add(k), o = [], a = (r.aus || []).filter(l => neu('a' + l.i)), h = r.late && this.h.opts().open?.(r.late), zu = h ? `, ${label(r.late)} fährt nur bis ${mh(h[1])}` : '';
    if (a.length) o.push(`${a.map(label).join(' und ')} ${a.length > 1 ? 'stehen' : 'steht'}. Der Weg führt daran vorbei.`);
    const w = (r.weg || []).filter(l => neu('w' + l.i)); if ((r.kurz || r.late && w.length) && neu('kurz')) o.push(r.late || !r.aus?.length ? `Die ganze Runde klappt heute nicht mehr${zu}. Ich kürze ab.` : 'Die Runde wird dadurch kürzer.'); else if (w.length && !r.late) o.push(`${[...new Set(w.map(label))].slice(0, 3).join(', ')}${w.length > 1 ? ' fallen' : ' fällt'} deshalb weg.`); if (r.fail != null && neu('fail')) o.push(`Der Weg endet heute vorher${zu}.`); return o.join(' ');
  }
  setRoute(r, why) {
    const g = this.g; this.zweifel = null; this.teil = null; r.legs = legs(g, r); let m = 0; r.t0 = this.h.now();
    // Durchgehende Linie mit Strecke, Etappe und Fahrzeit je Punkt
    r.pts = []; r.cum = []; r.leg = []; r.sec = []; let s = 0; const o = this.opts();
    r.legs.forEach((l, i) => { l.m0 = m; const line = l.k == 'l' || l.k == 'd' ? (l.k == 'l' ? l.s.p : [...l.s.p].reverse()) : l.pts; const L = line.reduce((a, p, j) => a + (j ? dist(p, line[j - 1]) : 0), 0) || 1, T = l.e.reduce((a, e) => a + (e.ab != null ? Math.max(0, (e.ab - r.t0) * 60 - s) + e.t : secs(e, o)), 0); let c = 0; line.forEach((p, j) => { if (j) c += dist(p, line[j - 1]); r.pts.push(p); r.cum.push(m + c); r.leg.push(i); r.sec.push(s + T * c / L) }); m += L; s += T; l.m1 = m; l.T = T; l.said = 0 });
    r.len = m; r.sum = s; r.lift = r.legs.filter(l => l.k == 'l').length; r.down = r.legs.reduce((a, l) => a + (l.k == 'p' ? Math.max(0, -l.dz) : 0), 0);
    r.end = r.pts.at(-1);
    // Etappenende je Ziel: letzte Etappe, die noch zu diesem Ziel gehört
    let c = 0; const ends = []; r.legs.forEach((l, i) => { c += l.e.length; ends.push(c) }); r.stopLeg = r.marks.map(k => { const i = ends.findIndex(x => x >= k); return i < 0 ? r.legs.length - 1 : i });
    r.at0 = this.at; this.route = r; this.li = 0; this.prog = 0; this.off = 0; this.offFrom = null; this.done = false;
    this.bus = null; if (this.lift && r.legs[0]?.s == this.lift.l) this.prog = r.legs[0].m1 * this.lift.f;
    this.h.on('route', r, why);
    const f = r.legs[0]; if (!f) { this.arrive(); return }
    const x = r.hinweis ? ' ' + r.hinweis : ''; if (x) this.h.on('hinweis', r.hinweis);
    if (why == 'start') { if (!this.lift) this.h.say(this.first(f) + x, 'weg'); else if (x) this.h.say(r.hinweis, 'info') }
    else if (why == 'ab') { this.h.on('neu', r); if (!this.lift) this.h.say('Neuer Weg. ' + this.first(f) + x, 'jetzt') }
    else if (why == 'sperre') this.h.say((x ? r.hinweis : 'Der Weg wurde wegen einer Sperre angepasst.') + ' ' + this.first(f), 'info'); else if (x) this.h.say(r.hinweis, 'info');
    f.said = 3;
  }
  first(f) { const r = this.route, n = r.legs[1]; if (f.k == 'l' || f.k == 'd') return `Einsteigen in ${label(f.s)}.`; if (f.k == 'b') return say(f) + '.' + this.busZeit(f); if (f.k == 'w') return `${up(spoken(f.L))} zu Fuß${n ? ', dann ' + this.act(1) : ''}.`; if (f.id == 'p~') return `Fahr ${spoken(f.L)}${n && n.k != 'w' ? ' in Richtung ' + legName(n) : ' geradeaus'}.`; return `Folge ${legName(f)} für ${spoken(f.L)}.` }

  // ---------- Neuer Standort ----------
  // Liefert false, wenn der Standort zu ungenau oder unmöglich ist und nicht verwendet wurde
  fix(f) {
    if (f.acc > 150) return false; const p = [f.x, f.y, f.z ?? null], t = f.t, a = this.prev; let dt = a ? (t - a.t) / 1000 : 0; if (a && dt <= 0) return false;
    const d = a ? dist(p, a.p) : 0; if (a && dt < 90 && d / dt > 45) { if (++this.bad < 4) return false } this.bad = 0;
    // Länger kein Standort, etwa weil das Handy gesperrt in der Tasche war: merken, wo und wie hoch man vorher war
    const weg = this.t ? (t - this.t) / 1000 : 0; if (a && weg > 40) { const G = this.luecke, z = this.boden(a.p); this.luecke = G ? { ...G, dt: G.dt + weg, n: 0 } : { p: a.p, z, dt: weg, n: 0 }; const z1 = this.boden(p); if (!this.lift && z != null && z1 != null && z1 - z > 35) { const run = this.desc; run.t1 = this.t; if (run.m > 150) this.h.on('abfahrt', run); this.desc = this.fresh() } }
    const v = f.v ?? (a && dt < 30 ? d / dt : 0); this.v = this.v * .4 + v * .6; this.pos = p; this.acc = f.acc ?? 10; this.t = t;
    // Ohne Kompasswert vom Handy: Richtung aus den letzten rund 14 gefahrenen Metern
    if (!this.hp || t - this.hp.t > 25000) this.hp = { p, t }; const hd = dist(p, this.hp.p); if (f.hd != null && v > 1.3) { this.hd = f.hd; this.hp = { p, t } } else if (hd > 14) { this.hd = bear(this.hp.p, p); this.hp = { p, t } }
    this.detectLift(p, t, d, dt); this.detectPiste(p, d); this.stats(p, t, d, dt, v); this.follow(p, t);
    if (!a || d > 3 || dt > 8) this.prev = { p, t }; else this.prev = { p: a.p, t: a.t }; return true;
  }
  boden(p) { const a = this.g.near(p, 60)[0]; return a ? this.g.N[a[1]][2] : p[2] ?? null }
  // Kleinster Abstand zum Weg zwischen Etappe a und b (ohne b), frühestens ab Strecke m0: [Abstand, Strecke]
  zumWeg(p, a, b, m0 = 0) { const r = this.route; let o = [1e9, 0]; for (let k = 1; k < r.pts.length; k++) { if (r.leg[k] < a || r.cum[k] < m0) continue; if (r.leg[k] >= b) break; const q = seg(p, r.pts[k - 1], r.pts[k]); if (q[0] < o[0]) o = [q[0], r.cum[k - 1] + (r.cum[k] - r.cum[k - 1]) * q[1]] } return o }
  zeitBei(m) { const r = this.route; let k = 1; while (k < r.cum.length - 1 && r.cum[k] < m) k++; const f = (m - r.cum[k - 1]) / ((r.cum[k] - r.cum[k - 1]) || 1); return r.sec[k - 1] + (r.sec[k] - r.sec[k - 1]) * Math.max(0, Math.min(1, f)) }
  // Nächste Etappe des Ziels, wenn der Weg bis einschließlich i gefahren ist
  atNach(i) { const r = this.route; let a = this.at; r.stopLeg.forEach((k, j) => { if (k <= i) a = Math.max(a, r.at0 + j + 1) }); return Math.min(a, this.goal.stops.length - 1) }
  /* Nach einer Lücke: Ist man inzwischen mit einem der nächsten Lifte gefahren? Entscheidend sind Ort, Höhe und Zeit.
     Liefert true, wenn für diesen Standort alles erledigt ist. */
  holAuf(p, t) {
    const G = this.luecke, r = this.route; if (!G || this.lift) return false; if (++G.n > 12) { this.luecke = null; return false } if (this.acc > 70 && G.n < 4) return true;
    const L = []; for (let i = this.li; i < r.legs.length && L.length < 7; i++) if ('ld'.includes(r.legs[i].k)) L.push(i); if (!L.length) { this.luecke = null; return false }
    const g = this.g, o = this.opts(), wait = o.wait ?? 180, tol = Math.max(45, Math.min(90, this.acc * 1.6 + 20)), jetzt = this.zeitBei(this.prog), z = this.boden(p), plus = z != null && G.z != null ? z - G.z : 0, hoch = plus > 35;
    const vor = Math.min(dist(p, r.pts[r.leg.indexOf(L[0])]), L[0] > this.li ? this.zumWeg(p, this.li, L[0], this.prog - 120)[0] : 1e9), brauch = L.map((i, j) => r.sec[r.leg.lastIndexOf(i)] - jetzt - wait * (j + 1)); let best = null, seil = null;
    L.forEach((i, j) => {
      if (G.dt < brauch[j] * .55) return; const l = r.legs[i], P = l.k == 'l' ? l.s.p : [...l.s.p].reverse(), top = P.at(-1), e = dist(p, top); let nx = i + 1; while (nx < r.legs.length && !'ld'.includes(r.legs[nx].k)) nx++;
      let [d, m] = nx > i + 1 ? this.zumWeg(p, i + 1, nx) : [1e9, l.m1]; if (e < 130 && (z == null || Math.abs(z - top[2]) < 45) && e * .3 < d) { d = e * .3; m = l.m1 }
      if (d <= tol && (!best || d + j * 10 < best.x)) best = { x: d + j * 10, d, m, i }; const q = onLine(p, P); if (!seil && q[0] < 35 && q[1] > 80 && q[1] < l.s.len - 60 && (G.z == null || q[2] - G.z > 35)) seil = { l, s: q[1], q: q[0], i };
    });
    if (seil && vor > tol && (!best || seil.q < best.d - 5)) { this.luecke = null; this.enter(seil.l.s, seil.l.k == 'l' ? 1 : -1, seil.s, t); return true }
    if (best && (hoch || vor > tol)) {
      this.luecke = null; this.off = 0; this.offFrom = null; const s = r.legs[best.i].s; this.h.on('top', { lift: s, dir: 1, top: 1 }); this.goLeg(best.i); if (best.i + 1 >= r.legs.length) { this.passed(best.i); this.arrive(); return true }
      this.goLeg(best.i + 1); this.prog = best.m; const l = r.legs[this.li], rest = l.m1 - this.prog; l.said = 3; this.h.say('ldb'.includes(l.k) ? `Weiter ${l.k == 'b' ? up2(mitBus(l.s)) : 'mit ' + label(l.s)}.` : l.k == 'w' ? 'Weiter auf dem Weg.' : `Weiter auf ${legName(l)}, noch ${spoken(rest)}.`, 'jetzt'); return true;
    }
    // Oben, aber auf einer anderen Piste als geplant: Welcher Etappenlift führt von oben auf Ski hierher?
    if (hoch && !best && G.n >= 2) for (let j = 0; j < L.length; j++) { if (G.dt < brauch[j] * .55 || L[j] + 1 >= r.legs.length) break; const l = r.legs[L[j]], T = tree(g, l.k == 'l' ? l.s.b : l.s.a, { ...o, nolift: true, max: 1800 }); if (g.near(p, 60).some(([, n]) => T.D[n] < Infinity)) { const a = this.atNach(L[j]); if (a == this.at) break; this.luecke = null; this.at = a; this.replan('ab'); return true } }
    // Nicht zu entscheiden: fragen statt raten
    if ((best || G.n >= 6) && G.dt > brauch[0]) { const i = best ? best.i : L[0], a = this.atNach(i); this.luecke = null; if (a > this.at) this.zweifel = { at: a, lift: r.legs[i].s, t }; return false }
    if (vor <= tol) { if (G.n > 3) this.luecke = null; return false } return G.n < 6;
  }
  // Antwort auf „Schon mit A1 gefahren?“
  antwort(ja) { const z = this.zweifel; this.zweifel = null; if (z && ja) { this.at = Math.max(this.at, z.at); this.lastRe = this.t; this.replan('ab') } }

  // Sitzt man in einem Lift? Fortschritt entlang der Seillinie, bergauf schneller als jeder zu Fuß
  detectLift(p, t, d, dt) {
    const tol = Math.min(60, 26 + this.acc * .8), want = this.next('ld');
    if (this.lift) {
      const L = this.lift, l = L.l, q = onLine(p, l.p), s = L.dir > 0 ? q[1] : l.len - q[1];
      if (q[0] < tol + 15) { L.miss = 0; if (s > L.s) { L.s = s; L.tm = t } L.f = Math.min(1, s / l.len); L.z = q[2] } else if (++L.miss > 3) return this.leave(false);
      const end = L.dir > 0 ? l.p.at(-1) : l.p[0], e = dist(p, end); if (s > l.len - 25 || e < 45 && (s > l.len - 70)) L.near = 1;
      if (L.near && (e > 55 || s < L.s - 25 || t - L.tm > 25000 || s > l.len - 8)) return this.leave(true);
      if (L.s - s > 80) return this.leave(false); return;
    }
    const good = [], follow = this.route && !this.done && !this.off && this.gap < 28 && ['p', 'w'].includes(this.route.legs[this.li]?.k);
    for (const l of this.data.lifts) {
      const b = l.box ||= box(l.p, 90); if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) { this.cand.delete(l.i); continue }
      const q = onLine(p, l.p); if (q[0] > tol) { this.cand.delete(l.i); continue }
      let c = this.cand.get(l.i); if (!c || t - c.h.at(-1)[0] > 45000) this.cand.set(l.i, c = { h: [] }); const h = c.h; h.push([t, q[1], q[2], p[2], q[0]]);
      // Nur das letzte Stück mit gleichmäßiger Fahrt zählt, Anstehen und Umdrehen fallen vorn weg
      const n = h.length; if (n < 3) continue; const back = h.find(x => t - x[0] < 9000) || h[n - 2], dir = Math.sign(q[1] - back[1]) || 1;
      while (h.length > 2 && ((h[1][1] - h[0][1]) * dir < .4 * (h[1][0] - h[0][0]) / 1000 || t - h[0][0] > 240000)) h.shift();
      let far = -1e9; for (const x of h) { far = Math.max(far, x[1] * dir); if (far - x[1] * dir > 14) { c.h = [h.at(-1)]; break } } if (c.h.length < 3) { c.run = 0; continue }
      const o = c.h[0], run = c.run = Math.abs(q[1] - o[1]), T = (t - o[0]) / 1000; c.q = c.h.reduce((m, x) => m + x[4], 0) / c.h.length; if (T < 8) continue;
      const sp = run / T, nom = l.len / (l.min * 60); if (sp < Math.min(1.2, nom * .55) || sp > Math.max(3, nom * 1.9)) continue;
      const exp = want && want.s == l && (want.k == 'l') == (dir > 0), rise = q[2] - o[2], g = rise / (run || 1); let need;
      if (dir > 0) { need = g > .12 ? 50 : g > .06 ? 90 : 170;
        if (o[3] != null && p[2] != null) { const dz = p[2] - o[3]; if (rise > 14 && dz < rise * .35 - 3) { if (!exp) continue; need *= 1.6 } if (rise > 8 && dz > rise * .65) need *= .8 } }
      else if (!l.both) continue; else need = exp ? 80 : 300;
      if (exp) need *= .8; else { if (follow) need = Math.max(need * 2.5, 260); if (dir < 0 && (c.q > 14 || follow)) continue }
      good.push({ l, dir, s: q[1], run, need, q: c.q, exp });
    }
    // Liegen zwei Seilbahnen nebeneinander, gewinnt die erwartete, sonst die nähere
    good.sort((x, y) => (y.exp ? 1 : 0) - (x.exp ? 1 : 0) || x.q - y.q); const e = good.find(x => x.run > x.need); if (!e) return;
    if (!e.exp && want && this.cand.has(want.s.i)) { const c = this.cand.get(want.s.i); if (c.run > 15 && c.q < e.q + 14 && e.run < 420) return }
    if (!e.exp && good[0] != e && e.run < 300) return; this.enter(e.l, e.dir, e.dir > 0 ? e.s : e.l.len - e.s, t);
  }
  enter(l, dir, s, t) {
    this.luecke = null; this.zweifel = null; this.lift = { l, dir, s, f: s / l.len, tm: t, t0: t, miss: 0, near: 0 }; this.cand.clear(); this.ski = null; const run = this.desc; run.t1 = t; if (run.m > 150) this.h.on('abfahrt', run); this.desc = this.fresh();
    this.off = 0; this.offFrom = null; const r = this.route;
    if (r) { let i = -1; for (let k = this.li; k < Math.min(r.legs.length, this.li + 9); k++) if (r.legs[k].s == l && r.legs[k].k == (dir > 0 ? 'l' : 'd')) { i = k; break }
      if (i >= 0) { this.goLeg(i); this.prog = r.legs[i].m0 + s; r.legs[i].said = 3 } else if (this.goal) { this.h.on('lift', this.lift); const n = this.replan('lift'); if (n) this.h.say(`Du sitzt in ${label(l)}. Ich habe den Weg ab der Bergstation neu berechnet.`, 'info'); return } }
    this.h.on('lift', this.lift);
  }
  leave(top) {
    const L = this.lift; this.lift = null; this.cand.clear(); this.h.on('top', { lift: L.l, dir: L.dir, top }); const r = this.route; if (!r) return;
    const i = r.legs.findIndex((l, k) => k >= this.li && l.s == L.l); if (i >= 0) { this.passed(i); if (i + 1 < r.legs.length) { this.goLeg(i + 1); this.prog = r.legs[i + 1].m0; if (top) this.announceTop(r.legs[i + 1]) } else if (top) this.arrive() }
  }
  announceTop(l) {
    if (this.done) return; l.said = 3; if (l.k == 'l' || l.k == 'd') { this.h.say(`Weiter mit ${label(l.s)}.`, 'jetzt'); return }
    const L = this.route.legs[this.li - 1]; let how = ''; if (L && L.pts.length > 1 && l.L > 40) { const p = L.k == 'd' ? [...L.s.p].reverse() : L.s?.p || L.pts, a = bear(p.at(-2), p.at(-1)), b = bear(l.pts[0], at(l.pts, 60)), w = turnOf(a, b); how = Math.abs(w) > 140 ? 'Nach dem Ausstieg wenden, dann ' : w > 35 ? 'Nach dem Ausstieg rechts, dann ' : w < -35 ? 'Nach dem Ausstieg links, dann ' : 'Nach dem Ausstieg geradeaus, dann ' }
    this.h.say(l.k == 'w' ? `Angekommen. ${spoken(l.L)} weiter${this.route.legs[this.li + 1] ? ' bis ' + legName(this.route.legs[this.li + 1]) : ''}.` : up(`${how}${legName(l)}${l.s.d >= 2 ? ', ' + DNAME[l.s.d] : ''}, ${spoken(l.L)}.`), 'jetzt');
  }
  next(k) { const r = this.route; if (!r) return null; for (let i = this.li; i < Math.min(this.li + 3, r.legs.length); i++) if (k.includes(r.legs[i].k)) return r.legs[i]; return null }

  // Auf welcher Piste? Nähe, Fahrtrichtung und Trägheit
  detectPiste(p, d) {
    if (this.lift) { this.ski = null; return } let best = null, bv = 1e9; const seen = new Set();
    for (const [q, i] of this.g.near(p, 55)) for (const s of this.g.own.get(i) || []) { if (seen.has(s)) continue; seen.add(s); const o = onLine(p, s.p); if (o[0] > 42) continue; const k = o[3], w = this.hd != null && this.v > 2 ? Math.abs(turnOf(this.hd, bear(s.p[k - 1], s.p[k]))) : 0; const x = o[0] + (w > 100 ? 25 : w > 60 ? 10 : 0) - (this.ski?.s == s ? 14 : this.ski && this.ski.s.key && this.ski.s.key == s.key ? 11 : 0) - (this.onRoute(s) ? 8 : 0) + (s.key ? 0 : 5); if (x < bv) { bv = x; best = { s, q: o[0], z: o[2] } } }
    const was = this.ski?.s.key; this.ski = best; if (best && best.s.key != was) this.h.on('piste', best.s);
    if (best?.s.key && d > 0 && d < 200) { const k = this.desc.keys; k.set(best.s.key, (k.get(best.s.key) || 0) + d) }
  }
  onRoute(s) { const r = this.route; if (!r) return false; for (let i = this.li; i < Math.min(this.li + 2, r.legs.length); i++) if (r.legs[i].k == 'p' && r.legs[i].e.some(e => e.s == s)) return true; return false }

  stats(p, t, d, dt, v) {
    if (this.lift || this.bus?.f) return; const D = this.desc; D.t0 ??= t; if (dt > 0 && dt < 60 && d > Math.min(4, this.acc * .3)) D.m += d; const z = p[2] ?? this.ski?.z; if (z != null) { if (D.zl == null || z > D.zl + 8) D.zl = z; else if (z < D.zl - 5) { D.down += D.zl - z; D.zl = z } } if (this.acc < 25 && v < 42) D.max = Math.max(D.max, v);
  }

  // ---------- Dem Weg folgen ----------
  goLeg(i) { while (this.li < i) this.passed(this.li++), 0; }
  passed(i) { const r = this.route; r.stopLeg.forEach((k, j) => { if (k == i && this.at <= r.at0 + j) { this.at = Math.min(r.at0 + j + 1, this.goal.stops.length - 1); if (r.at0 + j + 1 < this.goal.stops.length) this.h.on('etappe', r.at0 + j + 1) } }) }
  follow(p, t) {
    const r = this.route; if (!r || this.done) { this.luecke = null; return } if (this.zweifel && t - this.zweifel.t > 240000) this.zweifel = null; const b0 = r.legs[this.li], tief = b0.k == 'b' && !this.amBerg(p, b0); if (this.luecke && !tief && this.holAuf(p, t)) return; const l = r.legs[this.li];
    if (!this.lift && l.k == 'b' && this.imBus(p, l)) return;
    if (this.lift) { if (l.s == this.lift.l) this.prog = l.m0 + (l.m1 - l.m0) * this.lift.f; return this.voice(t) }
    // Beste Stelle auf dem Weg: von kurz hinter mir bis zum nächsten Lift
    let stop = this.li; while (stop < r.legs.length - 1 && r.legs[stop].k != 'l' && r.legs[stop].k != 'd' && r.legs[stop].k != 'b') stop++;
    const lim = r.legs[stop], hiM = lim.k == 'p' || lim.k == 'w' ? lim.m1 : lim.m0 + 30, a = this.prog - 70, b = Math.min(hiM, this.prog + 650); let best = null, bv = 1e9;
    for (let i = 1; i < r.pts.length && r.cum[i - 1] <= b; i++) { if (r.cum[i] < a || r.leg[i] > stop) continue; const q = seg(p, r.pts[i - 1], r.pts[i]), m = r.cum[i - 1] + (r.cum[i] - r.cum[i - 1]) * q[1]; const x = q[0] + Math.max(0, Math.abs(m - this.prog) - 60) * .06 + (r.leg[i] == stop && lim.k != 'p' && lim.k != 'w' ? 12 : 0); if (x < bv) { bv = x; best = [q[0], m, r.leg[i]] } }
    const tol = Math.max(45, Math.min(90, this.acc * 1.6 + 20)); this.gap = best ? best[0] : 1e9;
    if (best && best[0] <= tol) { this.off = 0; this.offFrom = null; this.prog = Math.max(this.prog - 40, best[1]); if (best[2] > this.li && !(r.legs[best[2]].k == 'l' || r.legs[best[2]].k == 'd' || r.legs[best[2]].k == 'b')) this.goLeg(best[2]) }
    else { if (!this.off) { this.off = t; this.offFrom = p } const w = (t - this.off) / 1000, mv = dist(p, this.offFrom);
      // Erst neu rechnen, wenn es kein GPS-Sprung ist. Ganz am Lift oder am Ziel nicht.
      const nl = r.legs[stop], base = nl.k == 'l' || nl.k == 'd' || nl.k == 'b' ? dist(p, r.pts[r.leg.indexOf(stop)]) : dist(p, r.end);
      const w8 = this.next('ld'), c8 = w8 && this.cand.get(w8.s.i);
      if (base > 160 && !(c8?.run > 25) && (w > 5 && mv > 30 || w > 12 && mv > 15 || w > 40 || this.gap > 200 && w > 3) && t - (this.lastRe || 0) > 9000) { this.lastRe = t; const R = this.replan('ab'); if (!R) this.h.on('kein', null); return } }
    if (lim.k == 'b' && this.li < stop && lim.m0 - this.prog < 130 && dist(p, lim.pts[0]) < 90) { this.goLeg(stop); this.prog = lim.m0; lim.said = 3; this.h.say(`${this.act(stop)}.${this.busZeit(lim)}`.replace(/^./, c => c.toUpperCase()), 'jetzt'); return }
    const end = r.legs.at(-1); if (this.li == r.legs.length - 1 && (end.k == 'p' || end.k == 'w')) { const m = r.len - this.prog; if (m < 35 || dist(p, r.end) < 45) return this.arrive() }
    if (end.k == 'b' && this.li >= r.legs.length - 2 && dist(p, r.end) < 150) { this.goLeg(r.legs.length - 1); return this.arrive() }
    this.voice(t);
  }
  // Abfahrtszeit zum Vorlesen
  busZeit(l) { const e = l.e[0], a = e.zt && abfahrt(e, this.h.now(), this.opts()); return !e.zt ? '' : a === undefined ? ' Heute fährt kein Bus mehr.' : ` Abfahrt um ${mh(a)} Uhr.` }
  // Deutlich über beiden Haltestellen? GPS-Höhe und Gelände müssen es beide sagen
  amBerg(p, l) { return Math.min(this.boden(p) ?? 0, p[2] ?? 1e9) > Math.max(l.pts[0][2], l.pts.at(-1)[2]) + 120 }
  /* An der Haltestelle und im Bus: Die Straße liegt neben dem Weg, deshalb nicht neu rechnen. Erst beim Aussteigen geht es weiter.
     Liefert false, wenn jemand nicht mitfährt, sondern wieder oben auf der Piste ist */
  imBus(p, l) {
    const r = this.route, i = this.li, a = l.pts[0], z = l.pts.at(-1), D = dist(a, z), va = dist(p, a), ve = dist(p, z), B = this.bus ||= { f: 0 }; B.hoch = this.amBerg(p, l) && va > 300 ? (B.hoch || 0) + 1 : 0; if (B.hoch > 3 || ve > D + 2500) { this.bus = null; return false }
    this.off = 0; this.offFrom = null; if (va > 350) B.f = Math.max(B.f, 1 - ve / (D + 1)); this.prog = l.m0 + (l.m1 - l.m0) * Math.max(0, Math.min(1, B.f)); const n = r.legs[i + 1];
    if (B.f && ve < 900 && D > 2000 && !B.said) { B.said = 1; this.h.say(`Gleich aussteigen, Haltestelle ${label(l.e[0].to2)}.`, 'jetzt') }
    if (ve > (l.e[0].fussZu ? 420 : 200)) return true; this.bus = null; if (!n) { this.goLeg(i); this.arrive(); return true }
    this.passed(i); this.li = i + 1; this.prog = n.m0; n.said = 3; this.h.say(n.k == 'l' || n.k == 'd' ? `Aussteigen. Weiter mit ${label(n.s)}.` : n.k == 'b' ? `Umsteigen. ${say(n)}.${this.busZeit(n)}` : `Aussteigen. ${this.first(n)}`, 'jetzt'); return true;
  }
  // Ansagen: vorwarnen, dann genau an der Stelle
  voice(t) {
    const r = this.route, i = this.li, l = r.legs[i], n = r.legs[i + 1]; if (this.lift || 'ldb'.includes(l.k)) return;
    const D = l.m1 - this.prog, v = Math.max(3, this.v), end = !n; const pre = Math.min(320, Math.max(150, v * 16)), now = Math.min(110, Math.max(45, v * 5.5));
    if (!n) { if (D < pre && l.said2 != 1 && this.goal) { l.said2 = 1; this.h.say(`Noch ${spoken(D)} bis ${this.goal.kind == 'runde' ? 'zum Ende der Runde' : this.goal.name}.`, 'weg') } return }
    const act = this.act(i + 1);
    if (n.said < 1 && D < pre && D > now * 1.35 && l.m1 - l.m0 > 120) { n.said = 1; this.h.say(`In ${inM(D)} ${act}.`, 'weg') }
    else if (n.said < 2 && D <= now) { n.said = 2; let s = n.k == 'l' || n.k == 'd' || n.k == 'b' ? `Gleich ${act}.` : `Jetzt ${act}.`; const n2 = r.legs[i + 2]; if (n2 && n.L < 160 && (n.k == 'p' || n.k == 'w')) { s = s.slice(0, -1) + `, danach ${this.act(i + 2)}.`; n2.said = 1 } this.h.say(s, 'jetzt') }
  }
  act(i) { const n = this.route.legs[i]; if (n.k == 'l') return `Talstation ${label(n.s)}`; if (n.k == 'd') return `${label(n.s)}, hinunterfahren`; if (n.k == 'b') return `${n.s.name} in Richtung ${label(n.e[0].to2)}`; if (n.k == 'w') { const a = this.route.legs[i + 1]; return `${spoken(n.L)} zu Fuß${a ? ' zu ' + legName(a) : ''}` } const w = dirWord(n), z = this.route.legs[i + 1]; if (n.id == 'p~' && z && z.k != 'w') return `${w == 'geradeaus' ? 'geradeaus weiter' : w} in Richtung ${legName(z)}`; const hard = n.s.d > (this.h.opts().lvl || 2) ? `. Achtung, ${DNAME[n.s.d]}` : ''; return `${w == 'geradeaus' ? 'geradeaus weiter' : w} auf ${legName(n)}${hard}` }
  arrive() {
    if (this.done) return; this.done = true; const r = this.route, f = r?.fail != null; this.teil = f ? { late: r.late || null } : null; this.h.on('ziel', this.goal);
    this.h.say(f ? `Hier endet der Weg für heute.${r.late ? ' ' + label(r.late) + ' fährt nicht mehr.' : ''}` : r?.kurz ? 'Du bist am Ende der abgekürzten Runde.' : this.goal?.kind == 'runde' ? 'Geschafft, das war die ganze Runde.' : `Ziel erreicht: ${this.goal?.name || ''}.`, 'jetzt');
  }

  // ---------- Auskunft für die Anzeige ----------
  status() {
    const r = this.route; if (!r) return null; const i = this.li, l = r.legs[i]; const gone = this.zeitBei(this.prog);
    // Solange man auf den Bus wartet, zählt die nächste Abfahrt
    const B = l.k == 'b' && l.e[0].zt && !this.bus?.f ? abfahrt(l.e[0], this.h.now() - l.e[0].fuss, this.opts()) : null, rest = B == null ? Math.max(0, r.sum - gone) : (B - this.h.now()) * 60 + l.e[0].t + Math.max(0, r.sum - this.zeitBei(l.m1));
    return { ab: B, leg: l, i, next: r.legs[i + 1] || null, after: r.legs[i + 2] || null, left: Math.max(0, l.m1 - this.prog), rest: Math.max(0, r.len - this.prog), secs: rest, eta: this.h.now() + rest / 60, done: this.done, off: this.off ? 1 : 0 };
  }
}
const at = (p, m) => { let s = 0; for (let i = 1; i < p.length; i++) { s += dist(p[i - 1], p[i]); if (s >= m) return p[i] } return p.at(-1) };
const seg = (p, a, c) => { const x = c[0] - a[0], y = c[1] - a[1], L = x * x + y * y, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / L)) : 0; return [Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y), t] };
const box = (p, m) => { const x = p.map(q => q[0]), y = p.map(q => q[1]); return [Math.min(...x) - m, Math.min(...y) - m, Math.max(...x) + m, Math.max(...y) + m] };
const legName = l => l.k == 'l' || l.k == 'd' || l.k == 'b' ? label(l.s) : l.k == 'w' ? 'den Übergang' : l.id == 'p~' ? 'die Verbindung' : label(l.s);
// Entfernung zum Vorlesen: glatte Werte
const up = s => s[0].toUpperCase() + s.slice(1), up2 = s => s[0].toLowerCase() + s.slice(1);
const num = m => m < 975 ? Math.max(1, Math.round(m / 50)) * 50 : (m / 1000).toFixed(1).replace('.0', '').replace('.', ',');
const spoken = m => num(m) == '1' ? 'einen Kilometer' : num(m) + (m < 975 ? ' Meter' : ' Kilometer');            // "für 150 Meter"
const inM = m => num(m) == '1' ? 'einem Kilometer' : num(m) + (m < 975 ? ' Metern' : ' Kilometern');               // "In 150 Metern"

/* Probefahrt: fährt einen Weg nach und liefert Standorte wie ein Handy, mit Rauschen. Für Tests und zum Ausprobieren auf dem Sofa. */
class Sim {
  constructor(g, edges, o = {}) { this.o = o; this.t = o.t0 || 0; this.line = []; for (const e of edges) { const k = e.k, p = k == 'l' ? e.s.p : k == 'd' ? [...e.s.p].reverse() : [g.N[e.from], g.N[e.to]]; const v = k == 'l' || k == 'd' ? e.s.len / (e.s.min * 60) : k == 'b' ? 20 : k == 'w' ? 1.3 : (e.L / e.t) * (o.fast || 1.5); if ('ldb'.includes(k)) this.line.push({ p: p[0], wait: o.wait ?? 40 }); for (const q of p) this.line.push({ p: q, v }) } this.i = 0; this.p = this.line[0].p; this.r = o.seed || 7; this.nx = this.ny = 0 }
  rnd() { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647 - .5 }
  step(dt = 1) { let left = dt; this.t += dt * 1000; const L = this.line; let v = 0; while (left > 0 && this.i < L.length) { const q = L[this.i]; if (q.wait > 0) { const w = Math.min(left, q.wait); q.wait -= w; left -= w; if (q.wait <= 0) this.i++; continue } const d = dist(this.p, q.p); v = q.v || 5; if (d < v * left) { left -= d / v; this.p = q.p; this.i++ } else { const f = v * left / d; this.p = [this.p[0] + (q.p[0] - this.p[0]) * f, this.p[1] + (q.p[1] - this.p[1]) * f, this.p[2] + (q.p[2] - this.p[2]) * f]; left = 0 } }
    const n = this.o.noise ?? 6; this.nx = this.nx * .85 + this.rnd() * n; this.ny = this.ny * .85 + this.rnd() * n; return this.i >= L.length ? null : { x: this.p[0] + this.nx, y: this.p[1] + this.ny, z: this.o.noz ? null : this.p[2] + this.rnd() * 6, acc: 5 + n * .8, v: null, hd: null, t: this.t } }
}
if (typeof module != 'undefined') module.exports = { Nav, Sim, spoken };
