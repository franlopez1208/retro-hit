'use strict';
let G = null; // the saved franchise
const SAVE_KEY = 'retrohit.save.v1';
let saveFailed = false;
let noSave = false;
function save() { if (!G || noSave) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); saveFailed = false; } catch (e) { saveFailed = true; } }
function load() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
const UT = () => G.teams[G.user];

// ---------- players ----------
function ovr(p) { return Math.round(isP(p) ? p.vel * 0.31 + p.ctl * 0.31 + p.mov * 0.31 + p.sta * 0.07 : p.con * 0.32 + p.pow * 0.29 + p.spd * 0.15 + p.fld * 0.24); }
const stars = v => clamp(Math.round((v - 40) / 5) / 2, 0.5, 5);
const marketSal = p => { const o = ovr(p); return Math.round((0.6 + Math.pow(Math.max(0, o - 47), 2) * 0.0172) * (p.age > 33 ? 0.8 : 1) * 10) / 10; };
function newPlayer(pos, o, age, id) {
  const pit = pos === 'SP' || pos === 'RP', r = (m, s) => Math.round(clamp(gauss(m, s), 20, 99));
  const p = { id: id || G.nextId++, fn: pick(FIRST), ln: pick(LAST), num: ri(1, 99), pos, age, hand: chance(pit ? 0.28 : 0.38) ? 'L' : 'R', cmp: r(55, 14), look: ri(0, 1e6), mor: ri(55, 75), form: 0, inj: 0, sus: 0, use: 0, tm: -1, since: 0, st: null, car: null, hist: [], aw: [] };
  if (pit) { p.vel = r(o, 8); p.ctl = r(o, 8); p.mov = r(o, 8); p.sta = pos === 'SP' ? ri(62, 92) : ri(22, 50); const k = shuffle(['SI', 'CT', 'SL', 'CH', 'CB']); p.arr = ['FB', k[0]]; if (pos === 'SP' || o > 58) p.arr.push(k[1]); p.fat = 0; }
  else {
    const B = { C: [-2, 0, -12, 7], '1B': [2, 9, -10, -3], '2B': [3, -6, 5, 4], '3B': [0, 5, -4, 2], SS: [0, -5, 7, 7], LF: [2, 4, 1, -3], CF: [0, -4, 11, 6], RF: [0, 6, 0, 0] }[pos];
    p.con = r(o + B[0], 7); p.pow = r(o + B[1], 8); p.spd = r(o + B[2], 8); p.fld = r(o + B[3], 7);
  }
  bump(p, o - ovr(p)); const y = clamp((27 - age) / 8, 0, 1);
  p.pot = Math.round(clamp(Math.max(ovr(p), ovr(p) + y * gauss(15, 8)), 30, 97));
  p.st = blankSt(p); p.car = blankSt(p); return p;
}
const KEYS = p => isP(p) ? ['vel', 'ctl', 'mov'] : ['con', 'pow', 'spd', 'fld'];
function bump(p, d) { KEYS(p).forEach(k => p[k] = Math.round(clamp(p[k] + d, 20, 99))); }
function contract(p, yrs, disc = 1) { p.sal = Math.max(0.6, Math.round(marketSal(p) * disc * 10) / 10); p.yrs = yrs; }
function fakePast(p) { // veterans arrive with a believable past
  const n = Math.max(0, p.age - ri(21, 23)); p.st = blankSt(p);
  for (let i = 0; i < n; i++) { const f = clamp((ovr(p) - 38) / 26, 0.2, 1.6);
    if (isP(p)) { const o = p.pos === 'SP' ? ri(34, 45) : ri(12, 20); p.car.g += p.pos === 'SP' ? 5 : 6; p.car.o += o; p.car.k += Math.round(o * 0.32 * f); p.car.er += Math.round(o / 9 * 1.6 / f); p.car.pbb += ri(4, 9); p.car.ph += Math.round(o * 0.33); p.car.w += p.pos === 'SP' ? ri(1, Math.round(2 + 1.5 * f)) : ri(0, 1); p.car.l += ri(0, 2); }
    else { const ab = ri(28, 38), h = Math.round(ab * (0.17 + 0.09 * f) + gauss(0, 1.5)); p.car.g += 15; p.car.ab += ab; p.car.h += h; p.car.d += ri(1, 3); p.car.hr += Math.max(0, Math.round((p.pow - 40) / 16 * f + gauss(0, 1))); p.car.rbi += ri(3, 9); p.car.r += ri(3, 8); p.car.bb += ri(2, 5); p.car.so += ri(5, 11); p.car.sb += ri(0, p.spd > 65 ? 4 : 1); } }
}
function rosterFor(tid, base) {
  const ids = [], add = (pos, o, age) => { const p = newPlayer(pos, Math.round(o), age); p.tm = tid; contract(p, ri(1, 4)); fakePast(p); G.players[p.id] = p; ids.push(p.id); };
  const off = shuffle([9, 6, 4, 2, 0, -1, -3, -5]); POS_F.forEach((pos, i) => add(pos, base + 2 + off[i], ri(21, 34)));
  add(pick(['1B', 'LF', 'RF']), base + 2, ri(23, 35)); ['C', '2B', 'SS', 'CF'].forEach(pos => add(pos, base - 9 + ri(-3, 3), ri(20, 33)));
  [6, 1, -4].forEach(d => add('SP', base + 1 + d, ri(21, 35))); [4, 0, -3, -7].forEach(d => add('RP', base + d, ri(21, 36)));
  return ids;
}

// ---------- new franchise ----------
function newFranchise(o) {
  G = { v: 1, year: 1, phase: 'season', day: 0, teams: [], players: {}, fa: [], nextId: 1, user: USER_SLOT, diff: o.diff, cash: 8, fans: 40, rep: 60, heat: 0,
    coaches: { hit: null, pit: null, fld: null, men: null }, cands: [], stad: { seats: 0, food: 0, board: 0, gym: 0, med: 0 }, items: { vs: 1, ud: 1, pen: 1 },
    news: [], hist: [], rec: {}, hof: [], retired: [], sched: [], res: [], po: null, match: null, tut: {}, derby: 0, tradesLeft: 1 };
  TEAM_DEFS.forEach((d, i) => { const t = { id: i, city: d[0], name: d[1], ab: d[2], c1: d[3], c2: d[4], logo: d[5], lg: i < 12 ? 0 : 1, div: Math.floor(i % 12 / 4), roster: [], farm: [], lineup: [], rot: [], rotIx: 0, w: 0, l: 0, rs: 0, ra: 0, str: 0, titles: 0, park: [ri(318, 345), ri(388, 412), ri(318, 345)] };
    if (i === USER_SLOT) Object.assign(t, { city: o.city, name: o.name, ab: o.ab, c1: o.c1, c2: o.c2, logo: o.logo, park: [330, 400, 330] });
    G.teams.push(t); });
  G.teams.forEach(t => { t.roster = rosterFor(t.id, 60); for (let k = 0; k < 3; k++) t.farm.push(newProspect(t.id).id); });
  // level the field: every club starts at the same overall
  G.teams.forEach(t => { const d = 60.5 - sum(t.roster, i => ovr(PL(i))) / t.roster.length; t.roster.forEach(i => { bump(PL(i), Math.round(d)); contract(PL(i), PL(i).yrs); PL(i).pot = Math.max(PL(i).pot, ovr(PL(i))); }); autoLineup(t); autoRot(t); });
  G.rival = pick([0, 1, 2]); // always a division foe
  for (let i = 0; i < 26; i++) addFA(ri(42, 60));
  seedRecords(); makeSchedule(); refreshCoaches(); news('Welcome to the league, ' + UT().city + '! Rival: ' + G.teams[G.rival].city + ' ' + G.teams[G.rival].name + '.');
  save();
}
function newProspect(tid) { const p = newPlayer(pick([...POS_F, 'SP', 'SP', 'RP']), Math.round(gauss(46, 4)), ri(18, 22)); p.pot = Math.round(clamp(gauss(66, 9), ovr(p) + 3, 96)); p.tm = tid; p.sal = 0.6; p.yrs = 3; p.farm = 1; G.players[p.id] = p; return p; }
function addFA(o) { const p = newPlayer(pick([...POS_F, 'SP', 'SP', 'RP', 'RP']), o, ri(23, 36)); fakePast(p); contract(p, 1); G.players[p.id] = p; G.fa.push(p.id); return p; }
function news(s) { G.news.unshift(s); if (G.news.length > 30) G.news.pop(); }
const payroll = t => Math.round(sum(t.roster, i => PL(i).sal) * 10) / 10;
const teamOvr = t => { const h = t.lineup.map(s => PL(s.id)).filter(Boolean), r = t.rot.map(PL).filter(Boolean), b = t.roster.map(PL).filter(p => p.pos === 'RP'); return Math.round((sum(h, ovr) / (h.length || 1)) * 0.6 + (sum(r, ovr) / (r.length || 1)) * 0.28 + (sum(b, ovr) / (b.length || 1)) * 0.12); };
const tname = t => t.city + ' ' + t.name;

// ---------- lineups ----------
const OK = p => p && !p.inj && !p.sus;
function posPenalty(p, pos) { if (pos === 'DH' || p.pos === pos) return 0; if (isP(p)) return 35; if (pos === 'C') return 28; if (p.pos === 'C') return 14; const inf = x => ['1B', '2B', '3B', 'SS'].includes(x), a = inf(p.pos), b = inf(pos); return a === b ? (pos === '1B' ? 3 : 7) : (pos === '1B' || pos === 'LF' ? 9 : 14); }
const fitScore = (p, pos) => ovr(p) - posPenalty(p, pos) * 0.45 + (p.form || 0);
function autoLineup(t) {
  const pool = t.roster.map(PL).filter(p => !isP(p) && OK(p)); while (pool.length < 9) { const rest = t.roster.map(PL).filter(p => !pool.includes(p)), x = rest.find(OK) || rest[0]; if (!x) break; pool.push(x); }
  const slots = [...POS_F, 'DH'], asg = [], free = new Set(pool);
  ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B', 'DH'].forEach(pos => { const b = [...free].sort(by(p => fitScore(p, pos)))[0]; if (b) { free.delete(b); asg.push({ id: b.id, pos }); } });
  for (let r = 0; r < 3; r++) for (const a of asg) for (const b of asg) if (a !== b && fitScore(PL(a.id), b.pos) + fitScore(PL(b.id), a.pos) > fitScore(PL(a.id), a.pos) + fitScore(PL(b.id), b.pos) + 0.01) [a.id, b.id] = [b.id, a.id];
  for (const a of asg) for (const f of [...free]) if (fitScore(f, a.pos) > fitScore(PL(a.id), a.pos)) { free.add(PL(a.id)); free.delete(f); a.id = f.id; }
  const v = asg.map(s => ({ s, p: PL(s.id) })), g = k => p => p[k] || 0, order = [];
  const take = f => { const x = v.filter(q => !order.includes(q)).sort(by(q => f(q.p)))[0]; if (x) order.push(x); };
  take(p => g('con')(p) + g('spd')(p)); take(p => g('con')(p) * 1.5 + g('spd')(p) * 0.4); take(p => g('con')(p) + g('pow')(p)); take(p => g('pow')(p) * 1.4 + g('con')(p)); take(p => g('pow')(p) + g('con')(p)); while (order.length < v.length) take(p => g('con')(p) + g('pow')(p) * 0.8);
  t.lineup = order.map(q => q.s);
}
function fixLineup(t) {
  const bad = t.lineup.length !== 9 || new Set(t.lineup.map(s => s.id)).size !== 9 || new Set(t.lineup.map(s => s.pos)).size !== 9;
  if (bad || (t.id !== G.user && chance(0.3))) return autoLineup(t);
  t.lineup.forEach(s => { if (!t.roster.includes(s.id) || !OK(PL(s.id))) { const old = PL(s.id), used = t.lineup.map(x => x.id), c = t.roster.map(PL).filter(p => !isP(p) && OK(p) && !used.includes(p.id)).sort(by(p => fitScore(p, s.pos)))[0]; if (c) { if (t.id === G.user) news(short(c) + ' starts for ' + (old ? short(old) : 'an open spot') + '.'); s.id = c.id; } } });
  if (t.lineup.some(s => !t.roster.includes(s.id) || !OK(PL(s.id)))) autoLineup(t);
}
function autoRot(t) { t.rot = t.roster.map(PL).filter(p => p.pos === 'SP').sort(by(ovr)).slice(0, 3).map(p => p.id); let ps = t.roster.map(PL).filter(p => isP(p) && !t.rot.includes(p.id)).sort(by(p => ovr(p) + p.sta * 0.3)); while (t.rot.length < 3 && ps.length) t.rot.push(ps.shift().id); }
function startPitcher(t) {
  if (t.rot.length < 3 || t.rot.some(i => !t.roster.includes(i))) autoRot(t);
  for (let k = 0; k < 3; k++) { const id = t.rot[(t.rotIx + k) % 3]; if (OK(PL(id)) && (PL(id).fat || 0) < 0.45) return id; }
  const c = t.roster.map(PL).filter(p => isP(p) && OK(p)).sort(by(p => p.sta * 0.5 + ovr(p) - (p.fat || 0) * 60))[0]; return c ? c.id : t.rot[0];
}

// ---------- schedule ----------
function makeSchedule() {
  G.sched = []; const days = [];
  for (let c = 0; c < 3; c++) for (const rr of [[[0, 1], [2, 3]], [[2, 0], [3, 1]], [[0, 3], [1, 2]]]) { const d = []; for (let g = 0; g < 6; g++) rr.forEach(([a, b]) => d.push(c % 2 ? [g * 4 + b, g * 4 + a] : [g * 4 + a, g * 4 + b])); days.push(d); }
  const met = new Set(); const pairUp = (A, B, same) => { for (let t = 0; t < 400; t++) { const d = []; let ok = true; const a = shuffle(A.slice()), b = same ? null : shuffle(B.slice());
    for (let i = 0; i < (same ? a.length / 2 : a.length); i++) { const x = same ? a[i * 2] : a[i], y = same ? a[i * 2 + 1] : b[i]; if ((same && Math.floor(x / 4) === Math.floor(y / 4)) || met.has(Math.min(x, y) + '-' + Math.max(x, y))) { ok = false; break; } d.push(chance(0.5) ? [x, y] : [y, x]); }
    if (ok || t > 390) { d.forEach(([x, y]) => met.add(Math.min(x, y) + '-' + Math.max(x, y))); if (d.length === (same ? a.length / 2 : a.length)) return d; } } const a = same ? A : [...A], r = []; if (same) for (let i = 0; i < 4; i++) { r.push([A[i], A[i + 4]]); } if (same) { r.length = 0; for (let i = 0; i < 6; i++) r.push([A[i], A[11 - i]]); return r; } return a.map((x, i) => [x, B[i]]); };
  const L0 = [...Array(12).keys()], L1 = L0.map(i => i + 12);
  for (let k = 0; k < 4; k++) days.push([...pairUp(L0, null, 1), ...pairUp(L1, null, 1)]); for (let k = 0; k < 2; k++) days.push(pairUp(L0, L1));
  // mix it up, but finish the year with the rival
  const isRiv = d => d.some(([a, b]) => (a === G.user && b === G.rival) || (b === G.user && a === G.rival)); shuffle(days); const i = days.findIndex(isRiv); if (i >= 0) days.push(days.splice(i, 1)[0]);
  // balance the user's home dates
  let h = 0; days.forEach(d => { const g = d.find(x => x.includes(G.user)); if (g[0] === G.user) { if (h >= 8) g.reverse(); else h++; } }); days.forEach(d => { const g = d.find(x => x.includes(G.user)); if (h < 7 && g[1] === G.user) { g.reverse(); h++; } });
  G.sched = days; G.res = [];
}
function nextGame() { // {home, away, kind} or null
  if (G.phase === 'season') { const g = G.sched[G.day] && G.sched[G.day].find(x => x.includes(G.user)); return g ? { home: g[0], away: g[1], kind: 'reg' } : null; }
  if (G.phase === 'playoffs') { const s = userSeries(); if (!s) return null; const n = s.w[0] + s.w[1], hi = [0, 2, 4].includes(n); return { home: hi ? s.a : s.b, away: hi ? s.b : s.a, kind: G.po.round === 2 ? 'final' : 'po', ser: s }; }
  return null;
}
const userSeries = () => G.po && G.po.ser.find(s => (s.a === G.user || s.b === G.user) && !s.done);

// ---------- running a day ----------
function startUserMatch() { const g = nextGame(); if (!g) return null; G.match = newMatch(g.home, g.away, { kind: g.kind, rival: [g.home, g.away].includes(G.rival) }); save(); return G.match; }
function applyMatch(m, forUser) {
  const H = G.teams[m.t[1]], A = G.teams[m.t[0]], hw = m.score[1] > m.score[0]; const last = [m.pit[0], m.pit[1]];
  if (m.kind === 'reg') { [[A, 0], [H, 1]].forEach(([t, s]) => { const w = (s === 1) === hw; t.rs += m.score[s]; t.ra += m.score[1 - s]; if (w) { t.w++; t.str = t.str > 0 ? t.str + 1 : 1; } else { t.l++; t.str = t.str < 0 ? t.str - 1 : -1; } }); }
  if (m.wp) box(m, m.wp).w = 1; if (m.lp) box(m, m.lp).l = 1; const ws = hw ? 1 : 0; if (last[ws] !== m.wp && Math.abs(m.score[0] - m.score[1]) <= 3) box(m, last[ws]).sv = 1;
  [[A, 0], [H, 1]].forEach(([t, s]) => { t.rotIx = (t.rotIx + 1) % 3; const won = (s === 1) === hw;
    t.roster.map(PL).forEach(p => { if (isP(p)) p.fat = Math.max(0, (p.fat || 0) - (p.pos === 'SP' ? 0.36 : 0.5)); if (p.inj && --p.inj === 0 && t.id === G.user) news(short(p) + ' is healthy again.'); if (p.sus && --p.sus === 0 && t.id === G.user) news(short(p) + ' is back from suspension.');
      p.use = Math.max(0, (p.use || 0) - 0.34); const b = m.box[p.id]; let mo = won ? 1.2 : -1.1;
      if (b) { b.g = 1; if (m.kind === 'reg') for (const k in b) p.st[k] = (p.st[k] || 0) + b[k];
        const perf = isP(p) ? (b.o ? (b.o * 0.28 + b.k * 0.35 - b.er * 1.1 - b.ph * 0.2) * 0.6 : 0) : (b.h * 0.7 + b.hr * 0.8 + b.bb * 0.3 - (b.ab - b.h) * 0.28);
        p.form = clamp((p.form || 0) * 0.74 + clamp(perf, -1.6, 2) * 0.62 + gauss(0, 0.25), -3, 3); mo += clamp(perf, -1, 1.5) * 0.8;
        const med = t.id === G.user ? 1 - G.stad.med * 0.12 : 1; if (chance(0.008 * med * (p.age > 32 ? 1.6 : 1) * (isP(p) && m.ps[p.id] && energy(m, p.id) < 0.1 ? 3 : 1))) { p.inj = Math.max(1, Math.round(ri(1, 7) * med)); if (t.id === G.user) news(short(p) + ' is hurt: out ' + p.inj + ' game' + (p.inj > 1 ? 's' : '') + '.'); }
      } else { mo -= ovr(p) > 63 && !isP(p) ? 1.4 : 0.2; p.form = (p.form || 0) * 0.85; }
      if (isP(p) && m.ps[p.id]) p.fat = clamp((p.fat || 0) + m.ps[p.id].n / m.ps[p.id].cap * 0.75, 0, 1);
      if (t.id === G.user && G.coaches.men) mo += G.coaches.men.lvl * 0.15; p.mor = clamp(p.mor + mo + (60 - p.mor) * 0.03, 0, 100); }); });
  for (const id in m.fx) { const f = m.fx[id], p = PL(id); if (f.ud !== undefined && f.ud > 0 && m.inn - f.ud < 2) p.crash = 1; }
  if (forUser) return userGameMoney(m, hw);
}
function userGameMoney(m, hw) {
  const home = m.t[1] === G.user, us = home ? 1 : 0, won = (us === 1) === hw, out = { won, lines: [] }, S = G.stad;
  let att = 0, gate = 0; if (home) { const cap = 14000 + S.seats * 6500, fill = clamp(0.28 + G.fans * 0.0062 + (m.rival ? 0.25 : 0) + (m.kind !== 'reg' ? 0.3 : 0) + clamp(UT().str, -4, 6) * 0.015, 0.15, 1); att = Math.round(cap * fill); gate = att * (52 + S.food * 9) / 1e6 * (m.kind !== 'reg' ? 1.5 : 1); out.lines.push(['Gate (' + att.toLocaleString('en-US') + ' fans)', gate]); }
  const tv = 0.45 + G.fans * 0.006; out.lines.push(['TV money', tv]); let b = 0; if (won) { b = m.rival ? 0.8 : 0.4; out.lines.push([m.rival ? 'Rival win bonus' : 'Win bonus', b]); }
  const cash = Math.round((gate + tv + b) * 10) / 10; G.cash = r1(G.cash + cash); out.cash = cash; out.att = att;
  const f0 = G.fans; G.fans = clamp(G.fans + (won ? 1.5 + S.board * 0.25 : -1.5) * (m.rival ? 1.8 : 1) + (m.kind !== 'reg' && won ? 2 : 0), 0, 100); out.fans = G.fans - f0; if (won) G.rep = clamp(G.rep + 0.5, 0, 100);
  if (m.rival) { UT().roster.map(PL).forEach(p => p.mor = clamp(p.mor + (won ? 3 : -3), 0, 100)); news(won ? 'We took down the ' + G.teams[G.rival].name + '! The city is buzzing.' : 'Lost to the ' + G.teams[G.rival].name + '. That one stings.'); }
  // conduct review
  for (const id in m.fx) { const p = PL(id); if (p.tm === G.user && p.risk && chance(p.risk)) { p.sus = ri(1, 3); p.mor = clamp(p.mor - 8, 0, 100); G.rep = clamp(G.rep - 5, 0, 100); G.fans = clamp(G.fans - 2, 0, 100); const s = short(p) + ' suspended ' + p.sus + ' game' + (p.sus > 1 ? 's' : '') + ' by the league office.'; news(s); (out.sus = out.sus || []).push(s); } p.risk = 0; }
  G.heat = Math.max(0, (G.heat || 0) - 0.8);
  gameRecs(m, us); return out;
}
const r1 = v => Math.round(v * 10) / 10;
function finishUserMatch() { // applies the user's result, sims the rest of the day
  const m = G.match, out = applyMatch(m, true); const res = { h: m.t[1], a: m.t[0], hs: m.score[1], as: m.score[0] }; G.match = null; out.day = [res];
  if (G.phase === 'season') simRest(res); else poRecord(res); aiInSeason(); save(); return out;
}
function simGame(h, a, kind = 'reg') { const m = newMatch(h, a, { kind }); simMatch(m); applyMatch(m, false); return { h, a, hs: m.score[1], as: m.score[0] }; }
function simRest(userRes) {
  const r = []; G.sched[G.day].forEach(([h, a]) => { if (userRes && h === userRes.h && a === userRes.a) r.push(userRes); else r.push(simGame(h, a)); });
  G.res[G.day] = r; G.day++; if (G.day % 5 === 0) refreshCoaches(); if (G.day === DEADLINE) news('The trade deadline has passed.'); if (G.day >= SEASON_GAMES) startPlayoffs();
}
function simUserGame() { startUserMatch(); simMatch(G.match); const m = G.match, sc = m.score.slice(), t = m.t.slice(); const o = finishUserMatch(); o.score = sc; o.t = t; o.m = m; return o; }
function aiInSeason() { if (G.phase === 'season') G.teams.forEach(t => { if (t.id !== G.user && t.roster.map(PL).filter(p => !isP(p) && OK(p)).length < 9) aiFill(t); }); }

// ---------- standings + playoffs ----------
const pct = t => t.w + t.l ? t.w / (t.w + t.l) : 0;
const rank = a => a.slice().sort((x, y) => pct(y) - pct(x) || (y.rs - y.ra) - (x.rs - x.ra) || x.id - y.id);
const divTeams = (l, d) => rank(G.teams.filter(t => t.lg === l && t.div === d));
function seeds(l) { const w = rank([0, 1, 2].map(d => divTeams(l, d)[0])), wc = rank(G.teams.filter(t => t.lg === l && !w.includes(t)))[0]; return [...w, wc]; }
const mkSer = (a, b, need, lg) => ({ a: a.id !== undefined ? a.id : a, b: b.id !== undefined ? b.id : b, w: [0, 0], need, lg, done: false });
function startPlayoffs() {
  G.phase = 'playoffs'; const s0 = seeds(0), s1 = seeds(1); G.po = { round: 0, seeds: [s0.map(t => t.id), s1.map(t => t.id)], ser: [mkSer(s0[0], s0[3], 2, 0), mkSer(s0[1], s0[2], 2, 0), mkSer(s1[0], s1[3], 2, 1), mkSer(s1[1], s1[2], 2, 1)], old: [] };
  const inn = [...s0, ...s1].some(t => t.id === G.user); news(inn ? 'We are in the playoffs!' : 'Season over. We missed the playoffs.'); if (inn) { G.fans = clamp(G.fans + 4, 0, 100); G.cash = r1(G.cash + 2); }
}
const PO_NAMES = ['Division Series', 'League Final', 'Retro Series'];
function serRecord(s, r) { const w = r.hs > r.as ? r.h : r.a; s.w[w === s.a ? 0 : 1]++; if (Math.max(...s.w) >= s.need) s.done = true; }
const winner = s => s.w[0] > s.w[1] ? s.a : s.b;
function poRecord(r) { const us = G.po.ser.find(s => [s.a, s.b].includes(r.h) && [s.a, s.b].includes(r.a)); serRecord(us, r); G.po.ser.forEach(s => { if (s !== us && !s.done) simSer(s, 1); }); if (us.done) { const won = winner(us) === G.user; news((won ? 'We win the ' : 'We are out of the ') + PO_NAMES[G.po.round] + '.'); if (won) G.cash = r1(G.cash + 2 + G.po.round * 2); poAdvance(); } }
function simSer(s, n = 9) { while (!s.done && n-- > 0) { const k = s.w[0] + s.w[1], hi = k % 2 === 0; serRecord(s, simGame(hi ? s.a : s.b, hi ? s.b : s.a, G.po.round === 2 ? 'final' : 'po')); } }
function poAdvance() {
  G.po.ser.forEach(s => simSer(s)); const P = G.po; P.old.push(...P.ser.map(s => ({ ...s, rd: P.round })));
  if (P.round === 2) return champion(winner(P.ser[0]));
  const w = P.ser.map(winner); P.round++; const better = (a, b) => rank([G.teams[a], G.teams[b]]);
  if (P.round === 1) P.ser = [mkSer(...better(w[0], w[1]), 2, 0), mkSer(...better(w[2], w[3]), 2, 1)]; else P.ser = [mkSer(...better(w[0], w[1]), 3, 2)];
}
function simPlayoffs() { let n = 0; while (G.phase === 'playoffs' && !userSeries() && n++ < 6) poAdvance(); save(); }
function champion(id) { const t = G.teams[id]; t.titles++; G.po.champ = id; news(tname(t) + ' win the Retro Series!'); t.roster.forEach(i => PL(i).aw.push('Champion Y' + G.year)); if (id === G.user) { G.cash = r1(G.cash + 10); G.fans = clamp(G.fans + 12, 0, 100); G.rep = clamp(G.rep + 8, 0, 100); } endSeason(); }

// ---------- stats ----------
const F = { avg: s => s.ab ? s.h / s.ab : 0, obp: s => s.ab + s.bb ? (s.h + s.bb) / (s.ab + s.bb) : 0, slg: s => s.ab ? (s.h + s.d + 2 * s.t + 3 * s.hr) / s.ab : 0, ops: s => F.obp(s) + F.slg(s), era: s => s.o ? s.er * 27 / s.o : s.er ? 99 : 0, ip: s => Math.floor(s.o / 3) + '.' + s.o % 3 };
const f3 = v => v.toFixed(3).replace(/^0/, ''), f2 = v => v.toFixed(2);
const CATS = { hr: ['Home runs', 'b', s => s.hr], avg: ['Average', 'b', F.avg, f3], rbi: ['RBI', 'b', s => s.rbi], h: ['Hits', 'b', s => s.h], sb: ['Steals', 'b', s => s.sb], ops: ['OPS', 'b', F.ops, f3], k: ['Strikeouts', 'p', s => s.k], era: ['ERA', 'p', F.era, f2, 1], w: ['Wins', 'p', s => s.w], sv: ['Saves', 'p', s => s.sv] };
const active = () => { const a = []; G.teams.forEach(t => t.roster.forEach(i => a.push(PL(i)))); return a; };
function leaders(cat, n = 5, pool) { const c = CATS[cat], gp = Math.max(1, Math.min(G.day, 15)); return (pool || active()).filter(p => isP(p) === (c[1] === 'p') && (cat === 'avg' || cat === 'ops' ? p.st.ab >= gp * 1.5 : cat === 'era' ? p.st.o >= gp * 1.6 : c[2](p.st) > 0)).sort(by(p => c[2](p.st), c[4] ? 1 : -1)).slice(0, n); }
const fmt = (cat, s) => CATS[cat][3] ? CATS[cat][3](CATS[cat][2](s)) : CATS[cat][2](s);
const batVal = s => s.h * 0.5 + s.d * 0.4 + s.t * 0.8 + s.hr * 1.5 + s.bb * 0.35 + s.rbi * 0.25 + s.r * 0.2 + s.sb * 0.25 - (s.ab - s.h) * 0.12;
const pitVal = s => s.o * 0.24 + s.k * 0.18 - s.er * 0.85 - s.pbb * 0.15 + s.w * 0.7 + s.sv * 0.6;
const val = p => isP(p) ? pitVal(p.st) : batVal(p.st);

// ---------- records ----------
const SREC = { hr: 'HR', avg: 'AVG', rbi: 'RBI', h: 'Hits', sb: 'SB', k: 'K', era: 'ERA', w: 'Wins' }, CREC = { hr: 'HR', h: 'Hits', rbi: 'RBI', sb: 'SB', k: 'K', w: 'Wins' };
function seedRecords() { const nm = () => pick(FIRST)[0] + '. ' + pick(LAST), s = { hr: 9, avg: 0.462, rbi: 19, h: 23, sb: 9, k: 25, era: 0.75, w: 5 }, c = { hr: 78, h: 236, rbi: 170, sb: 60, k: 235, w: 41 };
  G.rec = { s: {}, c: {}, g: {} }; for (const k in s) G.rec.s[k] = { v: s[k], n: nm(), y: 'old' }; for (const k in c) G.rec.c[k] = { v: c[k], n: nm(), y: 'old' }; }
function gameRecs(m, us) { const g = G.rec.g, set = (k, v, n) => { if (v && (!g[k] || v > g[k].v)) g[k] = { v, n, y: 'Y' + G.year }; }; set('Most runs', m.score[us], 'Team'); set('Biggest win', m.score[us] - m.score[1 - us], 'Team'); if (m.long && m.long.side === us) set('Longest homer (ft)', m.long.d, m.long.n);
  for (const id in m.box) { const p = PL(id), b = m.box[id]; if (p.tm !== G.user) continue; if (isP(p)) set('Strikeouts, game', b.k, short(p)); else { set('Homers, game', b.hr, short(p)); set('RBI, game', b.rbi, short(p)); set('Hits, game', b.h, short(p)); } } }

// ---------- end of season ----------
function endSeason() {
  const all = active(), R = { year: G.year, champ: G.po.champ, awards: [], retired: [], hof: [], recs: [], exp: [], up: [] };
  const give = (p, a) => { if (p) { p.aw.push(a + ' Y' + G.year); R.awards.push({ a, id: p.id, n: short(p), t: p.tm, l: isP(p) ? statLineP(p.st) : statLineB(p.st) }); } };
  const bat = all.filter(p => !isP(p)).sort(by(val)), pit = all.filter(isP).sort(by(val));
  give(bat[0], 'MVP'); give(pit[0], 'Best Pitcher'); give(all.filter(p => p.rook === G.year).sort(by(val))[0], 'Rookie of Year'); give(leaders('hr', 1)[0], 'HR King'); give(leaders('avg', 1)[0], 'Batting Champ'); give(all.filter(p => !isP(p) && p.pos !== 'DH').sort(by(p => p.fld + (p.st.g || 0)))[0], 'Gold Glove');
  for (const k in SREC) { const p = leaders(k, 1)[0]; if (!p) continue; const v = CATS[k][2](p.st), r = G.rec.s[k]; if (k === 'era' ? v < r.v : v > r.v) { G.rec.s[k] = { v, n: short(p), y: 'Y' + G.year, t: G.teams[p.tm].ab }; R.recs.push('Season ' + SREC[k] + ' record: ' + short(p) + ', ' + fmt(k, p.st)); } }
  all.forEach(p => { const s = p.st; if (s.g) { p.hist.push([G.year, G.teams[p.tm].ab, isP(p) ? [s.g, s.w, s.l, s.sv, s.o, s.k, s.er] : [s.g, s.ab, s.h, s.hr, s.rbi, s.sb]]); if (p.hist.length > 12) p.hist.shift(); } for (const k in s) p.car[k] = (p.car[k] || 0) + s[k]; });
  for (const k in CREC) { const p = all.filter(q => isP(q) === (CATS[k][1] === 'p')).sort(by(q => CATS[k][2](q.car)))[0], v = CATS[k][2](p.car); if (v > G.rec.c[k].v) { const was = G.rec.c[k].n === short(p); G.rec.c[k] = { v, n: short(p), y: 'Y' + G.year, t: G.teams[p.tm].ab }; if (!was) R.recs.push('Career ' + CREC[k] + ' record: ' + short(p) + ', ' + v); } }
  const u = UT(); const P = G.po, inP = P.seeds.flat().includes(G.user); let fin = 'Missed playoffs'; if (inP) { const l = P.old.filter(s => s.a === G.user || s.b === G.user).pop(); fin = P.champ === G.user ? 'CHAMPIONS' : 'Lost ' + PO_NAMES[l.rd]; } R.fin = fin; R.w = u.w; R.l = u.l;
  G.hist.push({ y: G.year, w: u.w, l: u.l, fin, champ: G.teams[P.champ].ab, mvp: bat[0] ? short(bat[0]) + ' ' + G.teams[bat[0].tm].ab : '' });
  // retirements, aging
  G.teams.forEach(t => { [...t.roster, ...t.farm].map(PL).forEach(p => { p.age++; p.inj = p.sus = p.fat = p.use = 0; p.crash = 0; p.form = 0; p.risk = 0;
      const o = ovr(p); if (p.age >= 34 && !p.farm && chance(clamp((p.age - 34) * 0.13 + (56 - o) * 0.025 + 0.08, 0.02, 0.95)) || p.age > 41) { retire(p, t, R); return; }
      const b = ovr(p); develop(p, t.id === G.user); if (t.id === G.user) { const d = ovr(p) - b; if (d) R.up.push({ id: p.id, d }); } }); });
  G.fa.map(PL).forEach(p => { p.age++; if (p.age > 34 && chance(0.5)) { hofCheck(p, R); drop(p); } else develop(p); });
  // expiring deals
  G.teams.forEach(t => t.roster.slice().forEach(i => { const p = PL(i); p.yrs--; if (p.yrs > 0) return; if (t.id === G.user) R.exp.push(i); else if (chance(ovr(p) > 58 ? 0.62 : 0.35) && payroll(t) < CAP - 8) contract(p, ri(1, 4)); else toFA(p, t); }));
  G.recap = R; G.heat = 0; G.phase = 'recap';
}
const statLineB = s => f3(F.avg(s)) + ', ' + s.hr + ' HR, ' + s.rbi + ' RBI', statLineP = s => s.w + '-' + s.l + ', ' + f2(F.era(s)) + ' ERA, ' + s.k + ' K';
function develop(p, mine) {
  const o = ovr(p), gym = mine ? G.stad.gym * 0.35 : 0.5, c = mine ? (isP(p) ? G.coaches.pit : G.coaches.hit) : { lvl: 1.5 }, b = gym + (c ? c.lvl * 0.3 : 0); let d;
  if (p.age <= 26) d = clamp((p.pot - o) * 0.24 + gauss(b * 0.6, 1.7), -2, 9); else if (p.age <= 30) d = clamp((p.pot - o) * 0.15 + gauss(b * 0.35, 1.5), -3, 5); else if (p.age <= 33) d = gauss(-1.7 + b * 0.25, 1.5); else d = gauss(-3 + b * 0.25, 1.7);
  if (p.age <= 30 && ovr(p) + d > p.pot + 2) d = Math.max(0, p.pot + 2 - o);
  KEYS(p).forEach(k => p[k] = Math.round(clamp(p[k] + d + gauss(k === 'spd' && p.age > 30 ? -1 : 0, 0.8), 20, 99))); p.cmp = Math.round(clamp(p.cmp + gauss(0.7, 1.2), 20, 99)); if (p.age > 27) p.pot = Math.max(ovr(p), Math.min(p.pot, ovr(p) + 3));
}
function drop(p) { G.teams.forEach(t => { t.roster = t.roster.filter(i => i !== p.id); t.farm = t.farm.filter(i => i !== p.id); }); G.fa = G.fa.filter(i => i !== p.id); delete G.players[p.id]; }
function hofScore(p) { const c = p.car, aw = p.aw.filter(a => !/Champion/.test(a)).length * 9 + p.aw.filter(a => /Champion/.test(a)).length * 4; return Math.round((isP(p) ? c.k * 0.2 + c.w * 1.1 + c.sv * 1.2 : c.h * 0.17 + c.hr * 0.62 + c.rbi * 0.08 + c.sb * 0.2) + aw); }
function hofCheck(p, R) { const s = hofScore(p); if (s >= 72) { const e = { n: p.fn + ' ' + p.ln, pos: p.pos, look: p.look, y: G.year, t: p.tm >= 0 ? G.teams[p.tm].ab : '--', c1: p.tm >= 0 ? G.teams[p.tm].c1 : '#555', l: isP(p) ? p.car.w + ' W, ' + p.car.k + ' K, ' + f2(F.era(p.car)) + ' ERA' : p.car.h + ' H, ' + p.car.hr + ' HR, ' + f3(F.avg(p.car)), mine: p.tm === G.user, s }; G.hof.unshift(e); if (G.hof.length > 60) G.hof.pop(); R.hof.push(e); } return s; }
function retire(p, t, R) { const s = hofCheck(p, R); if (t.id === G.user) R.retired.push({ n: p.fn + ' ' + p.ln, num: p.num, pos: p.pos, age: p.age, look: p.look, s, yrs: G.year - (p.since || 0), l: isP(p) ? p.car.w + ' W, ' + p.car.k + ' K' : p.car.h + ' H, ' + p.car.hr + ' HR', ok: s >= 45 || p.aw.length >= 2 }); drop(p); }
function retireNumber(i) { const r = G.recap.retired[i]; if (r && r.ok && !r.done && !G.retired.some(x => x.num === r.num)) { r.done = 1; G.retired.push({ num: r.num, n: r.n, y: G.year }); UT().roster.map(PL).concat(UT().farm.map(PL)).forEach(p => { if (p.num === r.num) p.num = freeNum(); }); G.fans = clamp(G.fans + 3, 0, 100); news('Number ' + r.num + ' is retired for ' + r.n + '.'); save(); return true; } return false; }
const freeNum = () => { let n; do n = ri(1, 99); while (G.retired.some(r => r.num === n)); return n; };
function toFA(p, t) { t.roster = t.roster.filter(i => i !== p.id); t.farm = t.farm.filter(i => i !== p.id); t.lineup = t.lineup.filter(s => s.id !== p.id); t.rot = t.rot.filter(i => i !== p.id); p.tm = -1; p.farm = 0; p.yrs = 0; if (!G.fa.includes(p.id)) G.fa.push(p.id); }

// ---------- contracts ----------
function askPrice(p, resign) { let k = 1.06 - (G.rep - 50) * 0.002; if (resign) k += (58 - p.mor) * 0.006; const o = ovr(p); return Math.max(0.6, r1(marketSal(p) * clamp(k, 0.85, 1.4) * (p.age < 26 && p.pot > o + 6 ? 1.12 : 1))); }
const refuses = p => p.mor < 22 || G.rep < 12;
function extend(p, yrs) { const s = askPrice(p, true); if (payroll(UT()) - p.sal + s > CAP) return 'Over the salary cap'; if (refuses(p)) return 'Refuses to talk'; p.sal = s; p.yrs = yrs + (G.phase === 'season' || G.phase === 'playoffs' ? 1 : 0); p.mor = clamp(p.mor + 8, 0, 100); if (G.recap && G.phase === 'resign') G.recap.exp = G.recap.exp.filter(i => i !== p.id); save(); return ''; }
const ROSTER_MAX = 24, FARM_MAX = 8;
function signFA(id, yrs) { const p = PL(id), u = UT(), s = askPrice(p), fee = r1(s * 0.1); if (u.roster.length >= ROSTER_MAX) return 'Roster is full (' + ROSTER_MAX + ')'; if (payroll(u) + s > CAP) return 'Over the salary cap'; if (G.cash < fee) return 'Not enough cash for the bonus'; if (refuses(p)) return 'Does not want to play here'; G.cash = r1(G.cash - fee); G.fa = G.fa.filter(i => i !== id); p.sal = s; p.yrs = yrs; joinTeam(p, u); p.mor = 65; news('Signed ' + short(p) + ' (' + p.pos + ', ' + ovr(p) + ').'); save(); return ''; }
function joinTeam(p, t) { p.tm = t.id; p.farm = 0; p.since = G.year; if (!t.roster.includes(p.id)) t.roster.push(p.id); if (t.id === G.user && G.retired.some(r => r.num === p.num)) p.num = freeNum(); }
function release(id) { const p = PL(id), u = UT(); if (!p.farm) { const why = needCheck(u.roster.filter(i => i !== id)); if (why && G.phase !== 'fa' && G.phase !== 'resign') return why; const c = Math.min(G.cash, r1(p.sal * 0.3)); G.cash = r1(G.cash - c); } toFA(p, u); fixLineup(u); save(); return ''; }
function needCheck(ids) { const a = ids.map(PL); const h = a.filter(p => !isP(p)).length, s = a.filter(p => p.pos === 'SP').length, r = a.filter(p => p.pos === 'RP').length; if (h < 10) return 'Need at least 10 hitters'; if (!a.some(p => p.pos === 'C')) return 'Need a catcher'; if (s < 3) return 'Need 3 starters'; if (r < 2) return 'Need 2 relievers'; return ''; }
function callUp(id) { const u = UT(), p = PL(id); if (u.roster.length >= ROSTER_MAX) return 'Roster is full (' + ROSTER_MAX + ')'; if (payroll(u) + 0.7 > CAP) return 'Over the salary cap'; u.farm = u.farm.filter(i => i !== id); joinTeam(p, u); p.sal = 0.7; p.yrs = 3; p.rook = G.year; news(short(p) + ' called up from the farm.'); save(); return ''; }

// ---------- trades ----------
function tradeVal(p) { const o = ovr(p), y = clamp((29 - p.age) / 9, 0, 1), e = o + Math.max(0, p.pot - o) * y * 0.62, age = p.age > 31 ? 1 - (p.age - 31) * 0.1 : 1; let v = Math.pow(Math.max(0, e - 42), 2) * 0.1 * Math.max(0.25, age); if (!p.farm) v += clamp((marketSal(p) - p.sal) * Math.min(3, p.yrs) * 0.45, -14, 14); if (p.inj) v *= 0.8; return Math.max(0.5, v); }
function tradeCheck(tid, give, get) {
  const t = G.teams[tid], u = UT(), D = DIFFS[G.diff]; if (G.phase === 'season' && G.day >= DEADLINE || G.phase === 'playoffs') return { ok: false, why: 'Trade deadline has passed' };
  if (!give.length && !get.length) return { ok: false, why: 'Pick players on both sides', r: 0 };
  const best = a => a.map(i => tradeVal(PL(i))).sort((x, y) => y - x).reduce((s, v, i) => s + v * [1, 0.7, 0.5, 0.35][Math.min(3, i)], 0);
  const gv = best(give), rv = best(get) * D.trade * (tid === G.rival ? 1.25 : 1) * 1.04, r = rv ? gv / rv : 9;
  const ur = u.roster.filter(i => !give.includes(i)).concat(get.filter(i => !PL(i).farm)), tr = t.roster.filter(i => !get.includes(i)).concat(give.filter(i => !PL(i).farm));
  const pay = sum(ur, i => PL(i).sal), pay2 = sum(tr, i => PL(i).sal); if (!give.length || !get.length) return { ok: false, why: 'Pick players on both sides', r: gv && !rv ? 1 : 0 };
  if (ur.length > ROSTER_MAX) return { ok: false, why: 'Your roster would be too big', r }; const n = needCheck(ur); if (n) return { ok: false, why: n, r }; if (pay > CAP && pay > payroll(u)) return { ok: false, why: 'You would be over the cap', r };
  if (pay2 > CAP + 8 && pay2 > payroll(t)) return { ok: false, why: 'They cannot fit the salary', r }; if (u.farm.filter(i => !give.includes(i)).length + get.filter(i => PL(i).farm).length > FARM_MAX) return { ok: false, why: 'Your farm is full', r };
  return { ok: r >= 1, r, why: r >= 1 ? 'They like it' : r > 0.85 ? 'Close. Add a little more' : r > 0.55 ? 'Not enough for them' : 'No chance' };
}
function doTrade(tid, give, get) { const c = tradeCheck(tid, give, get); if (!c.ok) return c.why; const t = G.teams[tid], u = UT(); const mv = (ids, a, b) => ids.forEach(i => { const p = PL(i), f = p.farm; a.roster = a.roster.filter(x => x !== i); a.farm = a.farm.filter(x => x !== i); if (f) { b.farm.push(i); p.tm = b.id; } else joinTeam(p, b); }); news('Trade: ' + give.map(i => short(PL(i))).join(', ') + ' to ' + t.ab + ' for ' + get.map(i => short(PL(i))).join(', ') + '.'); mv(give, u, t); mv(get, t, u); aiFill(t); fixLineup(u); if (u.rot.some(i => !u.roster.includes(i))) autoRot(u); save(); return ''; }
function aiFill(t) { // keep CPU clubs legal and sensible
  t.farm.slice().map(PL).sort(by(ovr)).forEach(p => { const same = t.roster.map(PL).filter(q => q.pos === p.pos).sort(by(ovr, 1))[0]; if (ovr(p) >= 57 || (p.age > 23 && ovr(p) > 52) || (same && ovr(p) > ovr(same) + 1)) { t.farm = t.farm.filter(i => i !== p.id); joinTeam(p, t); p.sal = 0.7; p.yrs = 3; p.rook = G.year; } });
  const cnt = f => t.roster.map(PL).filter(f).length;
  const get = (pos, f) => { const room = CAP - 4 - payroll(t); const c = G.fa.map(PL).filter(p => f(p) && !p.sus && marketSal(p) <= Math.max(1, room)).sort(by(p => ovr(p) - (p.age > 33 ? 4 : 0) + rnd() * 4))[0]; let p = c && ovr(c) >= 46 ? c : null; if (p) G.fa = G.fa.filter(i => i !== p.id); else { p = newPlayer(pos, ri(46, 53), ri(22, 27)); G.players[p.id] = p; } contract(p, ri(1, 3)); joinTeam(p, t); };
  POS_F.forEach(pos => { if (!cnt(p => p.pos === pos)) get(pos, p => p.pos === pos); }); let n = 0;
  while (cnt(p => p.pos === 'SP') < 3 && n++ < 9) get('SP', p => p.pos === 'SP'); while (cnt(p => p.pos === 'RP') < 4 && n++ < 18) get('RP', p => p.pos === 'RP'); while (cnt(p => !isP(p)) < 13 && n++ < 40) get(pick(POS_F), p => !isP(p));
  const cut = (f, k) => { while (cnt(f) > k) { const w = t.roster.map(PL).filter(p => f(p) && (isP(p) || cnt(q => q.pos === p.pos) > 1)).sort(by(p => ovr(p) + (p.age < 25 ? 5 : 0), 1))[0]; if (!w) break; toFA(w, t); } }; cut(p => !isP(p), 14); cut(p => p.pos === 'SP', 4); cut(p => p.pos === 'RP', 5);
  while (t.farm.length > 5) { const w = t.farm.map(PL).sort(by(p => p.pot, 1))[0]; drop(w); } autoLineup(t); autoRot(t);
}

// ---------- offseason ----------
function toResign() { G.phase = 'resign'; save(); }
function toDraft() { G.recap.exp.forEach(i => { if (PL(i)) toFA(PL(i), UT()); }); G.recap.exp = []; const cls = []; for (let i = 0; i < 84; i++) { const p = newProspect(-1); if (i < 5) p.pot = ri(82, 95); p.sc = Math.round(clamp(p.pot + gauss(0, 5 - (G.coaches.pit || G.coaches.hit ? 1.5 : 0)), 40, 97)); cls.push(p.id); }
  const o = G.teams.slice().sort((a, b) => pct(a) - pct(b) || (a.rs - a.ra) - (b.rs - b.ra)).map(t => t.id); G.draft = { cls, order: [...o, ...o, ...o], ix: 0, log: [] }; G.phase = 'draft'; draftRun(); save(); }
function draftPick(id) { const D = G.draft, tid = D.order[D.ix], t = G.teams[tid], p = PL(id); D.cls = D.cls.filter(i => i !== id); p.tm = tid; t.farm.push(id); D.log.unshift({ n: D.ix + 1, t: tid, id }); D.ix++; if (tid === G.user) news('Drafted ' + short(p) + ' (' + p.pos + ').'); }
function draftRun() { const D = G.draft; while (D.ix < D.order.length && D.order[D.ix] !== G.user) draftPick(D.cls.map(PL).sort(by(p => p.sc + ovr(p) * 0.4 + rnd() * 6))[0].id); }
function toFAphase() { G.draft.cls.forEach(i => { delete G.players[i]; }); G.draft = null; const u = UT(); for (let i = 0; i < 14; i++) addFA(ri(46, 66)); G.phase = 'fa'; save(); }
function newSeason() {
  const u = UT(), hurt = needCheck(u.roster); if (hurt) return hurt; if (u.farm.length > FARM_MAX) return 'Farm is over ' + FARM_MAX + '. Release or call up a prospect'; if (payroll(u) > CAP) return 'Over the salary cap. Trade or release someone'; if (u.roster.length > ROSTER_MAX) return 'Roster is over ' + ROSTER_MAX;
  shuffle(G.teams.slice()).forEach(t => { if (t.id !== G.user) aiFill(t); }); G.fa.map(PL).sort(by(ovr)).slice(30).forEach(drop); while (G.fa.length < 18) addFA(ri(42, 58));
  for (const id in G.players) { const p = PL(id); p.st = blankSt(p); p.fat = 0; p.mor = clamp(p.mor + (62 - p.mor) * 0.35, 0, 100); } G.teams.forEach(t => { t.w = t.l = t.rs = t.ra = t.str = 0; t.rotIx = 0; });
  G.year++; G.day = 0; G.phase = 'season'; G.po = null; G.recap = null; G.derby = 0; for (const k in G.coaches) { const c = G.coaches[k]; if (c && --c.yrs <= 0) { news(c.n + ' has left the staff.'); G.coaches[k] = null; } } refreshCoaches(); fixLineup(u); autoRotIfBad(u); makeSchedule(); G.fans = clamp(G.fans + (45 - G.fans) * 0.15, 0, 100); news('Year ' + G.year + ' begins!'); save(); return '';
}
function autoFix() { // always gets the user to a legal roster, whatever state the club is in
  const u = UT(); let n = 0;
  while (n++ < 80) { const a = u.roster.map(PL), w = needCheck(u.roster), full = u.roster.length >= ROSTER_MAX;
    if (w && !full) { const pos = /catcher/.test(w) ? 'C' : /starters/.test(w) ? 'SP' : /reliev/.test(w) ? 'RP' : pick(POS_F); let c = G.fa.map(PL).filter(p => p.pos === pos && marketSal(p) <= 1 && !p.sus).sort(by(ovr))[0]; if (c) G.fa = G.fa.filter(i => i !== c.id); else { c = newPlayer(pos, ri(45, 50), ri(23, 29)); G.players[c.id] = c; } contract(c, 1); joinTeam(c, u); continue; }
    if (w || payroll(u) > CAP || u.roster.length > ROSTER_MAX) { const ok = a.filter(p => !needCheck(u.roster.filter(i => i !== p.id)) || w); const c = ok.sort(by(p => payroll(u) > CAP ? tradeVal(p) - p.sal * 3 : tradeVal(p), 1)).find(p => !w || a.filter(q => q.pos === p.pos).length > (p.pos === 'SP' ? 3 : p.pos === 'RP' ? 2 : 1)) || ok[0] || a.sort(by(p => p.sal))[0]; toFA(c, u); continue; }
    if (u.farm.length > FARM_MAX) { toFA(u.farm.map(PL).sort(by(p => p.pot, 1))[0], u); continue; } break; }
  autoLineup(u); autoRotIfBad(u); save();
}
function autoRotIfBad(t) { if (t.rot.length < 3 || t.rot.some(i => !t.roster.includes(i))) autoRot(t); }

// ---------- club ----------
function refreshCoaches() { G.cands = Object.keys(COACH).flatMap(k => [0, 1].map(() => { const lvl = clamp(ri(1, 3) + (chance(G.rep / 220) ? 1 : 0) + (chance(G.rep / 400) ? 1 : 0), 1, 5); return { k, n: pick(FIRST) + ' ' + pick(LAST), lvl, cost: r1(lvl * 1.6 + lvl * lvl * 0.25), look: ri(0, 1e6), yrs: 3 }; })); }
function hire(i) { const c = G.cands[i]; if (!c) return ''; if (G.cash < c.cost) return 'Not enough cash'; G.cash = r1(G.cash - c.cost); G.coaches[c.k] = c; G.cands.splice(i, 1); news('Hired ' + c.n + ' as ' + COACH[c.k][0] + '.'); save(); return ''; }
function upgrade(k) { const l = G.stad[k]; if (l >= 5) return 'Maxed out'; if (G.cash < STAD_COST[l]) return 'Not enough cash'; G.cash = r1(G.cash - STAD_COST[l]); G.stad[k]++; G.fans = clamp(G.fans + 1, 0, 100); news(STAD[k][0] + ' upgraded to level ' + G.stad[k] + '.'); save(); return ''; }
function buyItem(k) { if (G.cash < ITEMS[k].cost) return 'Not enough cash'; if (G.items[k] >= 9) return 'Stash is full'; G.cash = r1(G.cash - ITEMS[k].cost); G.items[k]++; save(); return ''; }
