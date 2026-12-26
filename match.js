'use strict';
// Headless match engine. State `m` is plain JSON so it can be autosaved mid-game.
// side 0 = away (bats in top), 1 = home.
const PL = id => G.players[id];
const blankBat = () => ({ g: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, r: 0, bb: 0, so: 0, sb: 0 });
const blankPit = () => ({ g: 0, o: 0, ph: 0, er: 0, pbb: 0, k: 0, w: 0, l: 0, sv: 0 });
const isP = p => p.pos === 'SP' || p.pos === 'RP';
const blankSt = p => isP(p) ? blankPit() : blankBat();

function newMatch(home, away, opt = {}) {
  const T = [G.teams[away], G.teams[home]];
  T.forEach(t => fixLineup(t));
  const m = { t: [away, home], inn: 1, half: 0, outs: 0, balls: 0, strikes: 0, bases: [0, 0, 0], score: [0, 0], line: [[], []], hits: [0, 0], errs: [0, 0],
    bi: [0, 0], lu: T.map(t => t.lineup.map(s => ({ ...s }))), pit: T.map(t => startPitcher(t)), used: [[], []], ps: {}, fx: {}, tilt: {}, box: {}, over: false,
    wp: 0, lp: 0, log: [], kind: opt.kind || 'reg', user: T.findIndex(t => t.id === G.user), rival: !!opt.rival, last: '', big: 0 };
  m.st = m.pit.slice();
  T.forEach((t, s) => { m.lu[s].forEach(x => box(m, x.id)); useP(m, m.pit[s]);
    if (opt.kind !== 'derby') m.lu[s].forEach(x => { if (PL(x.id).crash) { m.fx[x.id] = { ud: -9 }; PL(x.id).crash = 0; } }); });
  m.line[0][0] = 0;
  return m;
}
function box(m, id) { return m.box[id] || (m.box[id] = blankSt(PL(id))); }
function useP(m, id) { const p = PL(id); if (!m.ps[id]) m.ps[id] = { n: 0, cap: Math.round(15 + p.sta * 0.42), e0: 1 - (p.fat || 0) * 0.65, run: 0 }; box(m, id); }
const energy = (m, id) => { const s = m.ps[id]; const p = PL(id); return clamp((s ? s.e0 - s.n / s.cap : 1 - (p.fat || 0) * 0.65), 0, 1); };
const batSide = m => m.half, fldSide = m => 1 - m.half;
const batter = m => PL(m.lu[m.half][m.bi[m.half]].id);
const pitcher = m => PL(m.pit[1 - m.half]);

// --- consumable + tilt state for a player in this match ---
function fxOf(m, id) {
  const f = m.fx[id] || {}; const r = { vs: f.vs || 0, wob: Math.max(0, (f.vs || 0) - 1), pen: !!f.pen, up: false, crash: false };
  if (f.ud !== undefined) { const d = m.inn - f.ud; if (f.ud < 0) r.crash = m.inn <= 1; else if (d < 2) r.up = true; else r.crash = true; }
  return r;
}
function pressure(m, id) {
  let x = 0.08 + (m.rival ? 0.32 : 0) + (m.kind === 'po' ? 0.28 : m.kind === 'final' ? 0.42 : 0);
  if (m.inn >= INNINGS && Math.abs(m.score[0] - m.score[1]) <= 2) x += 0.22;
  if (m.bases[1] || m.bases[2]) x += 0.08;
  const p = PL(id), f = fxOf(m, id), t = teamOf(m, id);
  let k = 1 - p.cmp / 135; if (t === G.user && G.coaches && G.coaches.men) k *= 1 - G.coaches.men.lvl * 0.05;
  if (f.vs === 1) k *= 0.3; if (f.vs >= 2) k = 0;
  return clamp(x * k * 1.5, 0, 1);
}
const teamOf = (m, id) => m.t[m.lu[0].some(s => s.id === id) || m.ps[id] && G.teams[m.t[0]].roster.includes(id) ? 0 : 1];
// effective rating in a match
function eff(m, p, s) {
  let v = p[s] + (p.form || 0) * 2.4 + (p.mor - 55) * 0.07;
  if (s === 'sta') return p.sta;
  const f = fxOf(m, p.id), t = f.pen ? 0 : (m.tilt[p.id] || 0);
  v -= t * 4; if (f.pen && (s === 'pow' || s === 'ctl' || s === 'con' && 0)) v -= 12;
  if (f.crash) v -= 9;
  const mine = p.tm === G.user;
  if (mine && G.coaches) { const c = G.coaches; if (c.hit && (s === 'con' || s === 'pow')) v += c.hit.lvl; if (c.pit && (s === 'ctl' || s === 'mov')) v += c.pit.lvl; if (c.fld && (s === 'fld' || s === 'spd')) v += c.fld.lvl; }
  return clamp(v, 15, 115);
}
function fielderAt(m, side, pos) { if (pos === 'P') return PL(m.pit[side]); const s = m.lu[side].find(x => x.pos === pos); return s ? PL(s.id) : PL(m.lu[side][0].id); }
function fldRating(m, side, pos) {
  const p = fielderAt(m, side, pos); if (pos === 'P') return 55;
  return eff(m, p, 'fld') - posPenalty(p, pos);
}

// --- hitting: turns a tap into a batted ball. dt ms (- early), dx/dy px from ball (dy + = under it) ---
function sweetR(m, p, D) { const pr = pressure(m, p.id), f = fxOf(m, p.id); return (7.5 + eff(m, p, 'con') * 0.125) * D.r * (1 - 0.2 * pr) * (f.crash ? 0.9 : 1); }
function resolveSwing(dt, dx, dy, R, win, pow, hand) {
  const d = Math.hypot(dx, dy), an = d / (R * 1.55), tn = dt / win;
  if (Math.abs(tn) > 1 || an > 1 || an * an + tn * tn > 1.02) return { whiff: true, why: Math.abs(tn) > an ? (tn < 0 ? 'EARLY' : 'LATE') : 'MISSED' };
  const qt = 1 - Math.pow(Math.max(0, Math.abs(tn) - 0.1) / 0.9, 1.15), qa = 1 - Math.pow(Math.max(0, an - 0.08) / 0.92, 1.1);
  const q = clamp(qt * qa, 0, 1), side = hand === 'L' ? -1 : 1; // early = pull
  const spray = tn * side * 74 + gauss(0, 5 + (1 - q) * 13);
  const la = 21 + (dy / R) * 26 + gauss(0, 3 + (1 - q) * 9);
  const ev = 51 + q * (47 + pow * 0.27) + gauss(0, 2.5) - Math.max(0, Math.abs(la - 22) - 18) * 0.35;
  const label = q > 0.86 ? 'PERFECT!' : q > 0.62 ? 'SOLID!' : Math.abs(tn) > an ? (tn < 0 ? 'EARLY' : 'LATE') : dy > 0 ? 'UNDER IT' : 'ON TOP';
  const foul = Math.abs(spray) > 45 || (q < 0.22 && chance(0.75)) || la > 68;
  return { q, ev, la, spray, foul, label };
}

// --- geometry (feet). x + = right field ---
const BASES = [[0, 0], [63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]];
const SPOTS = { P: [0, 58], C: [0, -5], '1B': [72, 84], '2B': [36, 138], SS: [-36, 138], '3B': [-72, 84], LF: [-138, 238], CF: [0, 292], RF: [138, 238] };
function fence(park, spray) { const a = clamp(spray, -45, 45) / 45, s = a < 0 ? park[0] : park[2]; return lerp(park[1], s, Math.pow(Math.abs(a), 1.6)); }
const carry = (ev, la) => { const v = ev * 1.467; return Math.max(0, v * v / 32.2 * Math.sin(2 * la * Math.PI / 180) * 0.71 * (1 - Math.max(0, ev - 95) * 0.0055)); };
const hangT = (ev, la) => 2 * ev * 1.467 * Math.sin(la * Math.PI / 180) / 32.2 * 0.93;

// Works out what the batted ball does. `close` = a 50/50 play a quick tap can win.
function planPlay(m, b) {
  const fs = fldSide(m), park = G.teams[m.t[1]].park, bat = batter(m), a = b.spray * Math.PI / 180, dir = [Math.sin(a), Math.cos(a)];
  const spd = 24.5 + eff(m, bat, 'spd') * 0.055, F = fence(park, b.spray);
  const plan = { ev: b.ev, la: b.la, spray: b.spray, q: b.q, dir, runner: bat.id, spd, close: null };
  const fsp = r => 19.3 + r * 0.075;
  let D = carry(b.ev, b.la), T = hangT(b.ev, b.la);
  if (b.la >= 7 && D > 60) { // airborne
    plan.air = true; plan.hang = T; plan.dist = D;
    // wall height: must clear 9 ft
    const apexOk = D > F + 7;
    if (apexOk) { plan.res = 'HR'; plan.dist = Math.round(D); plan.land = [dir[0] * D, dir[1] * D]; plan.tField = T; plan.pos = 'CF'; return plan; }
    const L = Math.min(D, F - 3); plan.land = [dir[0] * L, dir[1] * L]; plan.wall = D > F - 3;
    let best = null;
    for (const pos in SPOTS) {
      const s = SPOTS[pos], r = fldRating(m, fs, pos), gap = Math.hypot(s[0] - plan.land[0], s[1] - plan.land[1]);
      const slack = T - 0.52 - Math.max(0, gap - 5) / fsp(r);
      if (!best || slack > best.slack) best = { pos, slack, r, gap };
    }
    // liner snagged by an infielder on its path
    if (b.la < 16) for (const pos of ['1B', '2B', 'SS', '3B', 'P']) {
      const s = SPOTS[pos], along = s[0] * dir[0] + s[1] * dir[1], perp = Math.abs(s[0] * dir[1] - s[1] * dir[0]);
      const u = along / D, h = 3 + D * Math.tan(b.la * Math.PI / 180) * u * (1 - u) * 1.05;
      if (u < 1 && h < 9 && perp < 6.5) { best = { pos, slack: perp < 3.5 ? 0.6 : 0, r: fldRating(m, fs, pos) }; plan.land = [dir[0] * along, dir[1] * along]; plan.hang = T = along / (b.ev * 1.35); plan.snag = true; break; }
    }
    plan.pos = best.pos; plan.tField = T; plan.at = plan.land;
    if (best.slack > 0.12) { plan.res = 'FLYOUT'; if (chance(0.012 + (60 - best.r) * 0.0004)) plan.res = 'ERR'; }
    else if (best.slack > -0.16) { plan.close = 'DIVE'; plan.p = clamp(0.36 + (best.r - 55) * 0.008 + best.slack, 0.1, 0.85); plan.res = null; }
    else plan.res = 'HIT';
    if (plan.res !== 'FLYOUT') setupHit(plan, m, best);
    return plan;
  }
  // ground ball
  const v0 = clamp(b.ev, 40, 120) * 1.467 * 0.72; plan.air = false; plan.v0 = v0;
  const tAt = d => { const k = 0.0021; return (Math.exp(k * d) - 1) / (k * v0); };
  let best = null;
  for (const pos of ['P', '1B', '2B', 'SS', '3B', 'C']) {
    const s = SPOTS[pos], r = fldRating(m, fs, pos), along = Math.max(12, s[0] * dir[0] + s[1] * dir[1]), perp = Math.abs(s[0] * dir[1] - s[1] * dir[0]);
    const slack = tAt(along) - 0.45 - Math.max(0, perp - 4.5) / fsp(r);
    if (slack > -0.14 && (!best || along < best.along)) best = { pos, slack, r, along };
  }
  if (best) {
    plan.pos = best.pos; plan.at = [dir[0] * best.along, dir[1] * best.along]; plan.land = plan.at; plan.dist = best.along; plan.tField = tAt(best.along);
    const thr = Math.hypot(plan.at[0] - 63.6, plan.at[1] - 63.6) / 118 + 0.72 + (60 - best.r) * 0.004, run = 90 / spd + 0.32;
    plan.margin = run - plan.tField - thr;
    if (chance(0.02 + (62 - best.r) * 0.0008)) { plan.res = 'ERR'; setupHit(plan, m, best); return plan; }
    if (best.slack < -0.03) { plan.close = 'DIVE'; plan.p = clamp(0.4 + (best.r - 55) * 0.008, 0.12, 0.8); plan.res = null; setupHit(plan, m, best, true); }
    else if (Math.abs(plan.margin) < 0.13) { plan.close = 'THROW'; plan.p = clamp(0.5 + plan.margin * 1.6 + (best.r - 55) * 0.006, 0.1, 0.9); plan.res = null; plan.bases = 1; plan.infield = true; plan.tPick = plan.tField; }
    else { plan.res = plan.margin > 0 ? 'GROUNDOUT' : 'HIT'; plan.bases = 1; plan.infield = true; plan.tPick = plan.tField; }
    return plan;
  }
  plan.res = 'HIT'; plan.dist = Math.min(F - 4, 150 + (b.ev - 60) * 2.6); plan.land = [dir[0] * 150, dir[1] * 150];
  setupHit(plan, m, null, true); return plan;
}
function setupHit(plan, m, best, ground) {
  const fs = fldSide(m), park = G.teams[m.t[1]].park, F = fence(park, plan.spray);
  const L = ground ? 150 : Math.hypot(plan.land[0], plan.land[1]), T0 = ground ? 150 / (plan.v0 * 0.86) : plan.hang;
  const roll = ground ? clamp((plan.ev - 55) * 2.4, 25, 130) : clamp(plan.ev * 0.95 - plan.la * 1.0, 8, 85);
  const R = Math.min(F - 3, L + roll); const p1 = [plan.dir[0] * R, plan.dir[1] * R];
  let bp = null; for (const pos of ['LF', 'CF', 'RF']) { const s = SPOTS[pos], r = fldRating(m, fs, pos);
    // meet the ball somewhere along its roll
    for (let k = 0; k <= 4; k++) { const q = lerp(L, R, k / 4), x = plan.dir[0] * q, y = plan.dir[1] * q; const t = Math.max(0.35 + Math.max(0, Math.hypot(s[0] - x, s[1] - y) - 3) / (22.5 + r * 0.07), T0 + (q - L) / 60);
      if (!bp || t < bp.t) bp = { pos, t, x, y, r }; } }
  if (Math.hypot(plan.land[0], plan.land[1]) < 125 && !ground) bp = { pos: best.pos, t: plan.hang + 0.8, x: plan.land[0], y: plan.land[1], r: best.r };
  plan.hitPos = bp.pos; plan.pick = [bp.x, bp.y]; plan.tPick = bp.t + 0.25; plan.arm = bp.r;
  let b = 1; const t2 = 180 / plan.spd + 0.75, t3 = 270 / plan.spd + 1.2;
  if (throwT(plan, 2) > t2 - 0.25) b = 2; if (b === 2 && throwT(plan, 3) > t3 + 0.1) b = 3;
  plan.bases = b;
}
const throwT = (plan, base) => { const b = BASES[base], a = plan.pick || plan.at; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); return plan.tPick + d / 112 + 0.75 + (d > 190 ? 0.45 : 0) - ((plan.arm || 55) - 55) * 0.004; };

// Final outcome -> runner moves. Returns {moves, opt} ; opt = optional extra base {id, to, p}
function makeMoves(m, plan, out) {
  const B = m.bases, bat = batter(m), mv = []; const sp = id => 24.5 + eff(m, PL(id), 'spd') * 0.055; let opt = null;
  const add = (id, from, to, o) => mv.push({ id, from, to, out: !!o });
  if (out === 'HR') { [3, 2, 1].forEach(b => B[b - 1] && add(B[b - 1], b, 4)); add(bat.id, 0, 4); return { moves: mv, opt }; }
  if (out === 'FLYOUT') {
    [3, 2, 1].forEach(b => B[b - 1] && add(B[b - 1], b, b)); add(bat.id, 0, 0, true);
    if (m.outs < 2 && B[2] && !plan.snag) { const p = clamp((plan.dist - 165) / 105 + (sp(B[2]) - 27.5) * 0.08, 0, 1); if (p > 0.93) mv[0].to = 4; else if (p > 0.2) opt = { id: B[2], from: 3, to: 4, p, tag: 1 }; }
    return { moves: mv, opt };
  }
  if (out === 'GROUNDOUT') {
    const f1 = B[0], f2 = f1 && B[1], f3 = f2 && B[2], dp = f1 && m.outs < 2 && plan.pos !== 'C' && chance(clamp(0.38 + (plan.margin || 0.3) * 0.5 - (plan.spd - 27.5) * 0.06, 0.1, 0.8));
    const fc = f1 && !dp && m.outs < 2 && chance(0.4);
    if (B[2]) add(B[2], 3, f3 || (m.outs < 2 && chance(0.55)) ? 4 : 3);
    if (B[1]) add(B[1], 2, f2 || (!B[2] || mv[0].to === 4) && chance(0.6) ? 3 : 2);
    if (B[0]) add(B[0], 1, 2, dp || fc);
    add(bat.id, 0, 1, !fc);
    return { moves: mv, opt, dp };
  }
  const n = out === 'ERR' ? 1 : plan.bases || 1;
  let ahead = 5;
  [3, 2, 1].forEach(b => { const id = B[b - 1]; if (!id) return; let to = Math.min(4, b + n);
    if (plan.infield && !forced(B, b)) to = b;
    if (out === 'HIT' && !plan.infield && to < 4 && to + 1 < ahead) {
      const t = (to + 1 - b) * 90 / sp(id) + 0.2 - (m.steal === id ? 0.7 : 0) - (m.outs === 2 ? 0.4 : 0), g = throwT(plan, to + 1) - t, p = clamp(0.5 + g * 0.42, 0, 1);
      if (p > 0.88) to++; else if (p > 0.18 && !opt) opt = { id, from: b, to: to + 1, p };
    }
    add(id, b, to); if (to < 4) ahead = to; });
  add(bat.id, 0, n);
  if (out === 'HIT' && !opt && n < 3 && !plan.infield && n + 1 < ahead) { const t = (n + 1) * 90 / plan.spd + 0.3 + n * 0.45, p = clamp(0.5 + (throwT(plan, n + 1) - t) * 0.42, 0, 1); if (p > 0.18) opt = { id: bat.id, from: 0, to: n + 1, p, batter: 1 }; }
  return { moves: mv, opt };
}
const forced = (B, b) => { for (let i = 1; i <= b; i++) if (!B[i - 1]) return false; return true; };
function applyOpt(r, ok) { const v = r.moves.find(x => x.id === r.opt.id); v.to = r.opt.to; v.out = !ok; v.extra = 1; }

// --- commit a finished plate appearance ---
function lead(m) { return Math.sign(m.score[0] - m.score[1]); }
function addRun(m, id, pid) {
  const s = m.half, before = lead(m); m.score[s]++; m.line[s][m.inn - 1]++; if (m.box[id] && !isP(PL(id))) m.box[id].r++; box(m, pid).er++; m.ps[pid].run++;
  if (lead(m) !== before && lead(m) !== 0) { m.wp = m.pit[s]; m.lp = pid; }
}
function commit(m, out, moves, plan) {
  const bat = batter(m), pit = pitcher(m), bb = box(m, bat.id), pb = box(m, pit.id), s = m.half; let runs = 0, outs = 0; const o0 = m.outs, name = short(bat);
  const nb = [0, 0, 0]; const batOutEarly = out === 'GROUNDOUT' || out === 'FLYOUT';
  moves.forEach(v => { if (v.out) outs++; });
  const third = o0 + outs >= 3;
  moves.forEach(v => { if (v.out) return; if (v.to >= 4) { if (!(third && batOutEarly && !(moves.some(x => x.extra)))) { addRun(m, v.id, pit.id); runs++; } } else if (v.to > 0) nb[v.to - 1] = v.id; });
  m.bases = nb; m.outs = Math.min(3, o0 + outs); pb.o += m.outs - o0;
  if (out === 'BB') { bb.bb++; pb.pbb++; } else if (!(out === 'FLYOUT' && runs)) bb.ab++;
  let txt = '';
  if (out === 'HIT' || out === 'HR') {
    const b = out === 'HR' ? 4 : plan.bases || 1; bb.h++; pb.ph++; m.hits[s]++; if (b === 2) bb.d++; if (b === 3) bb.t++; if (b === 4) bb.hr++;
    txt = name + ['', ' singles', ' doubles', ' triples', runs === 4 ? ' hits a GRAND SLAM' : ' homers'][b]; if (out === 'HR' && plan.dist) txt += ' ' + Math.round(plan.dist) + ' ft'; tiltAdd(m, pit.id, b === 4 ? 1 : 0);
    tiltAdd(m, bat.id, -1);
  } else if (out === 'BB') txt = name + ' walks';
  else if (out === 'K') { bb.so++; pb.k++; tiltAdd(m, bat.id, 1); tiltAdd(m, pit.id, -0.5); txt = name + ' strikes out'; }
  else if (out === 'ERR') { m.errs[1 - s]++; const f = fielderAt(m, 1 - s, plan.pos || 'SS'); tiltAdd(m, f.id, 1); tiltAdd(m, pit.id, 0.5); txt = 'Error by ' + short(f); }
  else if (out === 'GROUNDOUT') txt = name + (outs > 1 ? ' hits into a double play' : ' grounds out');
  else if (out === 'FLYOUT') txt = name + (runs ? ' hits a sac fly' : ' flies out');
  if (runs && out !== 'ERR') bb.rbi += runs;
  if (runs) txt += ', ' + runs + (runs > 1 ? ' runs score' : ' run scores');
  m.last = txt; m.log.push(txt); if (m.log.length > 60) m.log.shift();
  if (runs >= 2 || out === 'HR') m.big = m.half;
  m.bi[s] = (m.bi[s] + 1) % 9; m.balls = m.strikes = 0; m.steal = 0;
  afterOuts(m); return { runs, outs, txt };
}
function tiltAdd(m, id, d) { if (fxOf(m, id).pen && d > 0) return; const c = PL(id).cmp; m.tilt[id] = clamp((m.tilt[id] || 0) + (d > 0 ? d * (1.4 - c / 110) : d), 0, 3); }
function afterOuts(m) {
  if (m.half === 1 && m.inn >= INNINGS && m.score[1] > m.score[0]) return endMatch(m);
  if (m.outs < 3) return;
  m.outs = 0; m.balls = m.strikes = 0; m.bases = [0, 0, 0]; m.steal = 0;
  if (m.half === 0) { if (m.inn >= INNINGS && m.score[1] > m.score[0]) return endMatch(m); m.half = 1; m.line[1][m.inn - 1] = 0; }
  else { if (m.inn >= INNINGS && m.score[0] !== m.score[1]) return endMatch(m); m.half = 0; m.inn++; m.line[0][m.inn - 1] = 0; }
  if (m.inn > INNINGS) m.bases[1] = m.lu[m.half][(m.bi[m.half] + 8) % 9].id;
  m.newHalf = true; aiPen(m);
}
function endMatch(m) { m.over = true; m.outs = 0; }
function setPitcher(m, side, id) { m.used[side].push(m.pit[side]); m.pit[side] = id; useP(m, id); }
function penList(m, side) { return G.teams[m.t[side]].roster.map(PL).filter(p => isP(p) && !p.inj && !p.sus && p.id !== m.pit[side] && !m.used[side].includes(p.id) && (p.pos === 'RP' || (p.fat || 0) < 0.15)); }
function aiPen(m, force) { // AI bullpen (also covers user's team when skipping)
  const side = 1 - m.half; if (side === m.user && !force) return false;
  const e = energy(m, m.pit[side]), st = m.ps[m.pit[side]];
  if (e < 0.22 || (st.run >= 4 && e < 0.7)) { const c = penList(m, side).filter(p => p.pos === 'RP' && energy(m, p.id) > 0.35).sort(by(p => ovr(p) + energy(m, p.id) * 12)); if (c[0]) { setPitcher(m, side, c[0].id); return true; } }
  return false;
}
function stealOdds(m) { // lead stealable runner
  const B = m.bases; let id = 0, to = 0; if (B[1] && !B[2]) { id = B[1]; to = 3; } else if (B[0] && !B[1]) { id = B[0]; to = 2; } else return null;
  const c = fldRating(m, fldSide(m), 'C'); return { id, to, p: clamp(0.62 + (eff(m, PL(id), 'spd') - 58) * 0.011 - (c - 58) * 0.007 - (to === 3 ? 0.12 : 0), 0.12, 0.95) };
}
function doSteal(m, o, ok) {
  m.bases[o.to - 2] = 0; m.steal = 0; const r = PL(o.id);
  if (ok) { m.bases[o.to - 1] = o.id; if (!isP(r)) box(m, o.id).sb++; m.last = short(r) + ' steals ' + (o.to === 2 ? '2nd' : '3rd'); }
  else { m.outs++; box(m, m.pit[1 - m.half]).o++; m.last = short(r) + ' caught stealing'; }
  m.log.push(m.last); if (!ok) { const h = m.half, i = m.inn; afterOuts(m); return h !== m.half || i !== m.inn; } return false;
}

// --- fast simulation of one plate appearance ---
function simPA(m) {
  aiPen(m, true);
  const b = batter(m), p = pitcher(m), D = DIFFS[G.diff], e = energy(m, p.id), us = m.user;
  const adj = us < 0 ? 0 : (m.half === us ? -1 : 1) * D.ai * 0.35;
  const con = eff(m, b, 'con') + adj - pressure(m, b.id) * 7, pow = eff(m, b, 'pow') + adj, tired = (1 - e) * (1 - e) * 16;
  const vel = eff(m, p, 'vel') - tired, ctl = eff(m, p, 'ctl') - tired - pressure(m, p.id) * 7, mov = eff(m, p, 'mov') - tired, stuff = (vel + mov) / 2;
  m.ps[p.id].n += ri(2, 5);
  const so = stealOdds(m); if (so && so.p > 0.68 && chance(0.16)) { if (doSteal(m, so, chance(so.p)) || m.over) return; }
  const bb = clamp(0.085 + (58 - ctl) * 0.0017, 0.02, 0.2), k = clamp(0.205 + (stuff - con) * 0.0034, 0.05, 0.45), hr = clamp(0.042 * (1 + (pow - 58) * 0.032 - (stuff - 58) * 0.014), 0.004, 0.13);
  let x = rnd();
  if (x < bb) return walk(m); x -= bb;
  if (x < k) return commit(m, 'K', holdMoves(m), {});
  x -= k; if (x < hr) { const pl = { dist: Math.round(clamp(gauss(392 + (pow - 55) * 0.7, 20), 335, 500)) }; return commit(m, 'HR', makeMoves(m, pl, 'HR').moves, pl); }
  const d = teamDef(m, fldSide(m)), hit = clamp(0.315 + (con - 58) * 0.0016 + (eff(m, b, 'spd') - 58) * 0.0007 - (d - 58) * 0.002 - (stuff - 58) * 0.0012, 0.18, 0.46);
  const ang = gauss(0, 20) * Math.PI / 180, plan = { spd: 24.5 + eff(m, b, 'spd') * 0.055, spray: 0, dir: [Math.sin(ang), Math.cos(ang)], margin: 0.35, pos: 'SS', arm: d };
  let out;
  if (rnd() < hit) { out = 'HIT'; const y = rnd(); plan.bases = y < 0.025 + (plan.spd - 27.5) * 0.012 ? 3 : y < 0.24 + (pow - 58) * 0.002 ? 2 : 1; plan.dist = [0, 200, 300, 350][plan.bases]; plan.pick = [plan.dir[0] * plan.dist, plan.dir[1] * plan.dist]; plan.tPick = [0, 3, 5, 6.5][plan.bases] + rnd(); }
  else if (chance(0.03 + (58 - d) * 0.0007)) out = 'ERR'; else if (chance(0.5)) out = 'GROUNDOUT'; else { out = 'FLYOUT'; plan.dist = gauss(220, 70); }
  const r = makeMoves(m, plan, out); if (r.opt && r.opt.p > 0.7) applyOpt(r, chance(r.opt.p));
  return commit(m, out, r.moves, plan);
}
const teamDef = (m, s) => sum(POS_F, q => fldRating(m, s, q)) / 8;
const holdMoves = m => [...[3, 2, 1].filter(b => m.bases[b - 1]).map(b => ({ id: m.bases[b - 1], from: b, to: b })), { id: batter(m).id, from: 0, to: 0, out: true }];
function walk(m) {
  const B = m.bases, mv = []; [3, 2, 1].forEach(b => { if (B[b - 1]) mv.push({ id: B[b - 1], from: b, to: forced(B, b) ? b + 1 : b }); }); mv.push({ id: batter(m).id, from: 0, to: 1 });
  return commit(m, 'BB', mv, {});
}
function simHalf(m) { const h = m.half, i = m.inn; let n = 0; while (!m.over && m.half === h && m.inn === i && n++ < 200) simPA(m); }
function simMatch(m) { let n = 0; while (!m.over && n++ < 3000) simPA(m); return m; }
function short(p) { return p.fn[0] + '. ' + p.ln; }

// --- consumables ---
function useItem(m, id, k) {
  const p = PL(id), f = m.fx[id] || (m.fx[id] = {}); G.items[k]--;
  if (k === 'vs') f.vs = (f.vs || 0) + 1; if (k === 'ud') f.ud = m.inn; if (k === 'pen') { f.pen = 1; m.tilt[id] = 0; }
  p.use = (p.use || 0) + 1; G.heat = (G.heat || 0) + 1; G.rep = clamp(G.rep - 0.5, 0, 100);
  let w = ''; const over = p.use > 2.2 || G.heat > 6;
  if (over) { p.mor = clamp(p.mor - 7, 0, 100); G.fans = clamp(G.fans - 1.5, 0, 100); G.rep = clamp(G.rep - 3, 0, 100); w = 'Overdoing it! Morale, fans and reputation drop.'; }
  p.risk = clamp((p.use - 2) * 0.16 + Math.max(0, G.heat - 6) * 0.03, 0, 0.75);
  return w;
}
