'use strict';
// Live game view: batting, pitching, fielding, home run derby.
const ZW = 38, ZH = 42; // half strike zone, in game pixels
const GV = { on: false, paused: false, st: '', parts: [], rate: 1 };
const $ = s => document.querySelector(s);
let cv, g2;

function gvResize() {
  if (!cv) return; const b = cv.parentElement, vw = b.clientWidth, vh = b.clientHeight, d = Math.min(window.devicePixelRatio || 1, 4), k = Math.max(1, Math.round(vh * d / 240));
  cv.width = Math.max(200, Math.floor(vw * d / k)); cv.height = Math.max(150, Math.floor(vh * d / k)); g2 = cv.getContext('2d'); g2.imageSmoothingEnabled = false;
  GV.W = cv.width; GV.H = cv.height; GV.css = vw / cv.width; GV.cx = GV.W >> 1; GV.cy = Math.round(GV.H * 0.6);
  const cs = getComputedStyle(document.documentElement), px = n => parseFloat(cs.getPropertyValue(n)) || 0, pr = $('#safe'); const s = pr ? getComputedStyle(pr) : null; GV.sl = s ? parseFloat(s.paddingLeft) / GV.css : 0; GV.sr = s ? parseFloat(s.paddingRight) / GV.css : 0;
}
function gvStart(m, onEnd, derby) {
  Object.assign(GV, { on: true, paused: false, m, onEnd, derby, parts: [], msg: null, fb: null, f: null, play: null, aim: { x: 0, y: 12 }, ptype: null, last: null, shake: 0, flash: 0, ff: 1, tutN: 0, lastPitch: null, over: false, t: 0, half: null });
  $('#gamebox').classList.add('on'); cv = $('#cv'); gvResize(); const T = m.t.map(i => G.teams[i]), h = T[1];
  const mine = h.id === G.user, fill = derby ? 0.95 : clamp(mine ? 0.3 + G.fans * 0.006 + (m.rival ? 0.25 : 0) + (m.kind !== 'reg' ? 0.3 : 0) : 0.55 + (m.rival ? 0.35 : 0) + (m.kind !== 'reg' ? 0.3 : 0), 0.2, 0.97);
  GV.park = { id: h.id + '-' + G.day + m.kind, fill, night: (G.day + h.id) % 3 !== 0 || m.kind !== 'reg', c1: h.c1, c2: h.c2 }; SND.base = 0.025 + fill * 0.05; crowdLevel(SND.base); music(false);
  if (derby) { GV.st = 'ready'; GV.t = 0; } else { banner(m.inn === 1 && !m.half && !m.log.length ? 'PLAY BALL!' : halfName(m), 1.2, T[m.half].name + ' batting'); }
  GV.lastT = performance.now(); if (!GV.raf) GV.raf = requestAnimationFrame(frame); hud();
}
function gvStop() { GV.on = false; GV.st = ''; $('#gamebox').classList.remove('on'); crowdLevel(0, 0.2); hud(); }
const halfName = m => (m.half ? 'BOTTOM ' : 'TOP ') + m.inn + (m.inn > INNINGS ? ' - EXTRAS' : '');
function banner(t, d, sub) { GV.st = 'banner'; GV.t = 0; GV.bd = d; GV.bt = t; GV.bs = sub; hud(); }
function say(t, col = '#fff6e0', d = 0.9, sub) { GV.msg = { t, col, d, a: 0, sub }; }
const D_ = () => DIFFS[G.diff], userBats = () => GV.derby || GV.m.half === GV.m.user;

function frame(now) {
  GV.raf = null; if (!GV.on) return; GV.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - GV.lastT) / 1000) * GV.rate; GV.lastT = now; if (!GV.paused) { try { update(dt, now); } catch (e) { console.error(e); GV.err = String(e && e.stack || e); recover(); } } if (GV.on) draw(now);
}
function recover() { const m = GV.m; GV.play = null; GV.f = null; m.steal = 0; if (m.over && !GV.derby) return finish(); GV.st = 'ready'; GV.t = 0; hud(); }

// ---------- update ----------
function update(dt, now) {
  GV.t += dt; const m = GV.m; if (GV.msg && (GV.msg.a += dt) > GV.msg.d) GV.msg = null; GV.shake = Math.max(0, GV.shake - dt * 14); GV.flash = Math.max(0, GV.flash - dt * 5);
  GV.parts = GV.parts.filter(p => { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; return p.l > 0; });
  switch (GV.st) {
    case 'banner': if (GV.t > GV.bd) toReady(); break;
    case 'ready': if (GV.t > (userBats() ? 0.5 : 0.15)) { if (userBats()) windup(aiPitch()); else { GV.st = 'aim'; GV.t = 0; hud(); } } break;
    case 'aim': GV.needle = needlePos(now); break;
    case 'wind': if (GV.t >= GV.wd) release(now); break;
    case 'fly': fly(now); break;
    case 'stop': if (GV.t > GV.sd) { const r = GV.swing; if (r.foul) foul(r); else startPlay(r); } break;
    case 'res': if (GV.t > GV.rd) afterPitch(); break;
    case 'play': updPlay(dt, now); break;
  }
}
function toReady() { GV.st = 'ready'; GV.t = 0; GV.fb = null; GV.f = null; GV.play = null; GV.swing = null; GV.ff = 1; GV.sw = 0; const m = GV.m; if (!userBats()) { const a = pitcher(m).arr; if (!a.includes(GV.ptype)) GV.ptype = a[0]; } hud(); }
function result(d) { GV.st = 'res'; GV.t = 0; GV.rd = d; hud(); }

// ---------- pitches ----------
function mkPitch(type, x, y, p, extra = {}) {
  const m = GV.m, P = PITCHES[type], D = D_(), side = p.hand === 'L' ? -1 : 1, e = GV.derby ? 1 : energy(m, p.id), mov = eff(m, p, 'mov'), k = D.brk * (0.72 + mov * 0.0055) * (extra.crisp || 1);
  const tired = (1 - e) * (1 - e); let dur = D.fl * P.s * (1 - (eff(m, p, 'vel') - 58) * 0.0042) * (1 + tired * 0.1);
  if (userBats()) { const f = fxOf(m, batter(m).id); if (f.up) dur *= 1.17; if (f.crash) dur *= 0.94; if (tut('bat')) dur *= 1.3; } else dur = clamp(dur * 0.82, 520, 900);
  return { type, x, y, bx: P.bx * side * k, by: P.by * k, late: 1 + (P.late - 1) * D.late * (0.8 + mov * 0.004), dur, rx: GV.cx + (side > 0 ? -4 : 4), ry: 47, ...extra };
}
function pitchAt(f, u) { const c = clamp(u, 0, 1), e = Math.pow(c, f.late), mx = f.x - f.bx * (1 - e), my = f.y - f.by * (1 - e), s = 1 / (1 + 4.6 * (1 - c)), s0 = 1 / 5.6, k = (s - s0) / (1 - s0); return { mx, my, x: lerp(f.rx, GV.cx + mx, k), y: lerp(f.ry, GV.cy + my, k) - Math.sin(c * Math.PI) * 5, r: lerp(1.3, 5.6, k), k }; }
function aiPitch() {
  const m = GV.m, D = D_(), p = pitcher(m), R = (a, b) => a + Math.random() * (b - a);
  if (GV.derby) return mkPitch('FB', R(-0.62, 0.62) * ZW, R(-0.55, 0.6) * ZH, p);
  const arr = p.arr, type = m.strikes === 2 && Math.random() < 0.55 ? arr[1 + Math.floor(Math.random() * (arr.length - 1))] : pick(arr), e = energy(m, p.id);
  let z = D.zone + (eff(m, p, 'ctl') - 58) * 0.002 - (1 - e) * 0.12 + (m.balls === 3 ? 0.14 : 0) - (m.strikes === 2 && m.balls < 2 ? 0.14 : 0); if (tut('bat')) z = 0.95; let x, y; const s = [0.72, 0.8, 0.86, 0.9][G.diff];
  if (Math.random() < z) { x = R(-s, s) * ZW; y = R(-s, s) * ZH; } else { const k = R(1.24, 1.62), a = Math.random(); if (a < 0.45) { y = k * ZH; x = R(-1, 1) * ZW; } else if (a < 0.85) { x = (Math.random() < 0.5 ? -1 : 1) * k * ZW * 1.08; y = R(-0.8, 1) * ZH; } else { y = -k * ZH * 0.96; x = R(-0.9, 0.9) * ZW; } }
  return mkPitch(type, x, y, p);
}
function windup(f) { GV.f = f; GV.wasBat = userBats(); GV.fb = null; GV.st = 'wind'; GV.t = 0; GV.wd = userBats() ? 0.52 : 0.4; GV.sw = 0; if (GV.derby) GV.wd = 0.45; hud(); }
function release(now) { GV.st = 'fly'; GV.t = 0; GV.f.t0 = now; GV.f.arr = now + GV.f.dur; GV.f.tap = null; GV.swing = null; if (!GV.derby) GV.m.ps[pitcher(GV.m).id].n++; sfx.throw_(); if (!userBats()) GV.f.ai = aiSwing(GV.f); hud(); }

function fly(now) {
  const f = GV.f, m = GV.m;
  if (userBats()) {
    const win = D_().win * (GV.derby ? 1.1 : 1);
    if (f.tap) { if (now >= f.arr) { const r = GV.swing; if (r.whiff) return strike(r.why); contact(r); } }
    else if (now > f.arr + win + 30) take();
  } else {
    const a = f.ai; if (a.swing && !GV.sw && now > f.arr - 60) GV.sw = now;
    if (now >= f.arr) { if (!a.swing) return take(); if (a.whiff) return strike('MISS'); GV.swing = a; contact(a); }
  }
}
function swingAt(px, py, ts) {
  const f = GV.f, m = GV.m, D = D_(), b = batter(m), fx = fxOf(m, b.id), pr = pressure(m, b.id); let dt = ts - f.arr - 22 - (SET.lat || 0), dx = px - GV.cx - f.x, dy = py - GV.cy - f.y;
  if (fx.wob) { dt += gauss(0, 16 * fx.wob); dx += gauss(0, 3 * fx.wob); dy += gauss(0, 3 * fx.wob); }
  const R = GV.derby ? sweetR(m, b, D) * 1.1 : sweetR(m, b, D), win = D.win * (GV.derby ? 1.1 : 1) * (1 - pr * 0.12);
  GV.swing = resolveSwing(dt, dx, dy, R, win, eff(m, b, 'pow'), b.hand); f.tap = { x: px, y: py, dt }; GV.sw = performance.now(); GV.fb = { x: px, y: py, bx: GV.cx + f.x, by: GV.cy + f.y, dt, win, r: GV.swing, R }; sfx.whiff();
  if (GV.swing.whiff && performance.now() >= f.arr) { /* resolves next frame */ }
}
function contact(r) { GV.st = 'stop'; GV.t = 0; const q = r.foul ? Math.min(0.4, r.q) : r.q; GV.sd = 0.05 + q * q * 0.13; GV.shake = 1 + q * 4; GV.flash = q > 0.8 ? 1 : 0.25; if (r.foul) sfx.foul(); else sfx.bat(q); const f = GV.f, x = GV.cx + f.x, y = GV.cy + f.y; for (let i = 0; i < 6 + q * 16; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 150 * (0.4 + q); GV.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.15 + Math.random() * 0.3, c: pick(['#fff', '#ffe14d', '#ff9a3c']), s: q > 0.6 ? 2 : 1 }); } if (userBats() && !r.foul && r.label) say(r.label, r.q > 0.86 ? '#ffe14d' : r.q > 0.62 ? '#8be36b' : '#ffd9a0', 0.8); }
function foul(r) { const m = GV.m; if (GV.derby) { derbyOut('FOUL'); return; } if (m.strikes < 2) m.strikes++; m.steal = 0; say('FOUL', '#ffd9a0', 0.55, userBats() ? (Math.abs(r.spray) > 45 ? (GV.fb.dt < 0 ? 'Swung early' : 'Swung late') : 'Got a piece') : ''); GV.foulBall = 1; result(0.55); }
function take() { const f = GV.f, m = GV.m, inz = Math.abs(f.x) <= ZW + 3 && Math.abs(f.y) <= ZH + 3; sfx.mitt(); if (GV.derby) { say('TAKE', '#cfd8e6', 0.4); return result(0.4); } if (inz) return strike('LOOKING'); m.balls++; if (m.balls >= 4) { const t = walk(m); say('BALL FOUR', userBats() ? '#8be36b' : '#ff7a5c', 1, m.last); if (userBats()) sfx.ok(); GV.pa = 1; m.steal = 0; return result(0.9); } sfx.ball(); say('BALL', '#8fd0ff', 0.45); afterMiss(0.42); }
function strike(why) {
  const m = GV.m; sfx.mitt(); if (GV.derby) return derbyOut(why === 'MISSED' ? 'MISS' : why); m.strikes++; const s = { EARLY: 'Too early', LATE: 'Too late', MISSED: 'Missed the spot', LOOKING: 'Looking', MISS: 'Swing and a miss' }[why];
  if (m.strikes >= 3) { const st = m.steal && stealOdds(m); m.steal = 0; commit(m, 'K', holdMoves(m), {}); GV.pa = 1; sfx.k(); if (!GV.wasBat) cheer(0.25, 0.6); say('STRIKEOUT!', '#ff7a5c', 1, s); return result(0.95); }
  sfx.strike(); say('STRIKE ' + m.strikes, '#ff9a7a', 0.55, s); afterMiss(0.5);
}
function afterMiss(d) { const m = GV.m; if (m.steal) { const o = stealOdds(m); if (o) { const ok = Math.random() < o.p, ended = doSteal(m, o, ok); say(ok ? 'SAFE!' : 'CAUGHT STEALING', ok ? '#8be36b' : '#ff7a5c', 1.1, m.last); ok ? sfx.hit() : sfx.out(); if (ended || m.over) GV.pa = 1; return result(1.1); } m.steal = 0; }
  if (!userBats()) { const o = stealOdds(m); if (o && o.p > 0.62 && Math.random() < 0.09) { const ok = Math.random() < o.p, ended = doSteal(m, o, ok); say(ok ? 'STOLEN BASE' : 'GOT HIM!', ok ? '#ff9a7a' : '#8be36b', 1.1, m.last); if (ended) GV.pa = 1; return result(1.1); } } result(d); }
function afterPitch() {
  const m = GV.m; if (GV.derby) return derbyNext(); if (m.over) return finish();
  if (GV.pa) { GV.pa = 0; tutDone(); if (m.newHalf) { m.newHalf = false; GV.lastPitch = null; save(); sfx.charge(); return banner(halfName(m), 1.25, G.teams[m.t[m.half]].name + ' batting' + (m.inn > INNINGS ? '. Runner on second' : '')); } const who = m.pit[1 - m.half]; if (aiPen(m)) { say('PITCHING CHANGE', '#ffe14d', 1, short(pitcher(m)) + ' in'); GV.lastPitch = null; } save(); }
  toReady();
}
function finish() { if (GV.over) return; GV.over = true; const m = GV.m, w = (m.score[m.user] > m.score[1 - m.user]); w ? sfx.win() : sfx.lose(); if (w) cheer(0.5, 2); GV.st = 'end'; hud(); const f = GV.onEnd; setTimeout(() => { gvStop(); f(m); }, 900); say(w ? 'WE WIN!' : 'FINAL', w ? '#ffe14d' : '#cfd8e6', 2); }

// ---------- CPU hitters ----------
function aiSwing(f) {
  const m = GV.m, D = D_(), b = batter(m), p = pitcher(m), ed = Math.max(Math.abs(f.x) / ZW, Math.abs(f.y) / ZH), inz = ed <= 1.07, e = energy(m, p.id), stuff = (eff(m, p, 'vel') + eff(m, p, 'mov')) / 2 - (1 - e) * (1 - e) * 16, con = eff(m, b, 'con') + D.ai - pressure(m, b.id) * 6, L = GV.lastPitch;
  const same = L && L.type === f.type && Math.hypot(L.x - f.x, L.y - f.y) < 17 ? 1 : 0, chg = L ? Math.abs(PITCHES[L.type].s - PITCHES[f.type].s) * 0.3 : 0; GV.lastPitch = { type: f.type, x: f.x, y: f.y };
  const sp = inz ? 0.62 + m.strikes * 0.1 + (1 - ed) * 0.15 : Math.max(0.04, 0.4 - (ed - 1) * 0.6 + (Math.abs(f.bx) + Math.abs(f.by)) * 0.003 + m.strikes * 0.07 - (b.cmp - 55) * 0.002 - D.ai * 0.006); if (Math.random() > sp) return { swing: false };
  const wh = clamp(0.165 - G.diff * 0.01 + (stuff - con) * 0.004 + Math.max(0, ed - 0.6) * 0.24 + (inz ? 0 : 0.16) + chg - same * 0.1 - (m.strikes === 2 ? 0.03 : 0), 0.04, 0.8); if (Math.random() < wh) return { swing: true, whiff: true };
  if (Math.random() < 0.34) return { swing: true, foul: true, q: 0.3, spray: 60 };
  const q = clamp(gauss([0.65, 0.715, 0.735, 0.76][G.diff] + (con - stuff) * 0.003 - Math.max(0, ed - 0.45) * 0.3 + same * 0.1 - chg * 0.6, 0.19), 0.02, 1);
  return { swing: true, q, ev: 50 + q * (45 + eff(m, b, 'pow') * 0.27) + gauss(0, 2), la: gauss(14 - f.y * 0.08, 14), spray: clamp(gauss((b.hand === 'L' ? 1 : -1) * 6, 21), -44, 44) };
}

// ---------- user pitching ----------
function needlePos(now) { const m = GV.m, p = pitcher(m), e = energy(m, p.id), f = fxOf(m, p.id); let sp = D_().needle * (1 + pressure(m, p.id) * 0.4 + (1 - e) * 0.35) * (f.up ? 0.75 : f.crash ? 1.25 : 1) * (tut('pit') ? 0.7 : 1); const t = now / 1000 * sp * 1.05 + (f.wob ? Math.sin(now / 170) * 0.12 * f.wob : 0); const x = (t % 2 + 2) % 2; return (x < 1 ? x : 2 - x) * 2 - 1; }
function sway(now, id) { const f = fxOf(GV.m, id), pr = pressure(GV.m, id), a = f.wob * 5, b = Math.max(0, pr - 0.15) * 3.2; return { x: Math.sin(now / 260) * a + Math.sin(now / 47) * b, y: Math.cos(now / 330) * a + Math.cos(now / 59) * b }; }
function userThrow(ts) { const m = GV.m, p = pitcher(m), n = Math.abs(needlePos(ts)), ctl = eff(m, p, 'ctl'), e = energy(m, p.id), perfect = n < 0.16, s = sway(ts, p.id); const rad = (perfect ? 0 : (n - 0.1) * 40 * (1.45 - ctl / 100)) + (1 - ctl / 100) * 5 * Math.random() + (1 - e) * (1 - e) * 13 * Math.random(), a = Math.random() * 6.28;
  const f = mkPitch(GV.ptype, clamp(GV.aim.x + s.x + Math.cos(a) * rad, -72, 72), clamp(GV.aim.y + s.y + Math.sin(a) * rad, -70, 66), p, { crisp: perfect ? 1.2 : 0.95 }); GV.acc = perfect ? 'PERFECT!' : n < 0.45 ? 'GOOD' : 'WILD'; say(GV.acc, perfect ? '#ffe14d' : n < 0.45 ? '#8be36b' : '#ff7a5c', 0.5); perfect ? sfx.ok() : sfx.tap(); if (perfect) f.x = GV.aim.x + s.x + (f.x - GV.aim.x - s.x) * 0.5; windup(f); }

// ---------- pointer ----------
function toPx(ev) { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * GV.W, (ev.clientY - r.top) / r.height * GV.H]; }
function onDown(ev) {
  ev.preventDefault(); sndInit(); if (!GV.on || GV.paused) return; const [x, y] = toPx(ev), now = performance.now(), ts = ev.timeStamp && Math.abs(ev.timeStamp - now) < 400 ? ev.timeStamp : now;
  if (GV.st === 'fly' && userBats() && !GV.f.tap) return swingAt(x, y, ts);
  if (GV.st === 'aim') { GV.drag = { x, y, ax: GV.aim.x, ay: GV.aim.y, ts, moved: false, id: ev.pointerId }; try { cv.setPointerCapture(ev.pointerId); } catch (e) { } return; }
  if (GV.st === 'play') { const P = GV.play; if (P.prompt && !P.prompt.hit) { P.prompt.hit = now - P.prompt.t0; sfx.tap(); } else if (!P.prompt && P.tt > 0.5) GV.ff = 2.6; return; }
  if (GV.st === 'banner' && GV.t > 0.25) toReady(); else if (GV.st === 'res' && GV.t > 0.2) GV.t = GV.rd + 1;
}
function onMove(ev) { const d = GV.drag; if (!d || GV.st !== 'aim') return; const [x, y] = toPx(ev); if (!d.moved && Math.hypot(x - d.x, y - d.y) < 5) return; if (!d.moved) { d.moved = true; } GV.aim.x = clamp(d.ax + (x - d.x), -66, 66); GV.aim.y = clamp(d.ay + (y - d.y), -62, 60); }
function onUp() { const d = GV.drag; GV.drag = null; if (d && GV.st === 'aim' && !d.moved && !GV.paused) userThrow(d.ts); }

// ---------- ball in play ----------
function startPlay(r) {
  const m = GV.m, plan = planPlay(m, { ev: Math.max(35, r.ev), la: r.la, spray: clamp(r.spray, -44.5, 44.5), q: r.q }); GV.f0 = GV.f; const ub = userBats();
  const P = GV.play = { plan, tt: 0, rn: [], fl: {}, out: null, mv: null, prompt: null, dec: 0, thr: null, done: 0, trail: [], ub }; GV.st = 'play'; GV.t = 0; GV.ff = 1;
  const fs = fldSide(m); for (const pos in SPOTS) { const p = fielderAt(m, fs, pos); P.fl[pos] = { x: SPOTS[pos][0], y: SPOTS[pos][1], p, a: 'stand' }; }
  if (!GV.derby) { P.rn.push({ id: batter(m).id, p: 0, from: 0, b: 1 }); m.bases.forEach((id, i) => id && P.rn.push({ id, p: i + 1, from: i + 1 })); }
  P.tD = plan.res === 'HR' ? plan.hang * 0.86 : plan.res === 'HIT' ? (plan.air ? plan.hang : Math.min(1.1, plan.tPick * 0.5)) : plan.tField;
  P.end = plan.pick && plan.res !== 'FLYOUT' && plan.res !== 'GROUNDOUT' ? plan.pick : plan.at || plan.land;
  if (plan.res === 'HR') { const F = plan.dist; P.fence = plan.hang * (fence(G.teams[m.t[1]].park, plan.spray) / F); }
  if (r.q > 0.6 || plan.res === 'HR') cheer(plan.res === 'HR' ? 0.35 : 0.2, 1.2); hud();
}
function ballAt(P, t) {
  const L = P.plan, d = L.dir, lr = Math.hypot(L.land[0], L.land[1]);
  if (P.thr && t > P.thr.t0) { const T = P.thr, u = clamp((t - T.t0) / (T.t1 - T.t0), 0, 1); return [lerp(T.a[0], T.b[0], u), lerp(T.a[1], T.b[1], u), 5 + Math.sin(u * Math.PI) * T.h]; }
  if (P.held) { const f = P.fl[P.held]; return [f.x + 3, f.y, 5]; }
  if (L.air && t < L.hang) { const u = t / L.hang, h = L.snag ? 6 : L.hang * L.hang * 4.1; return [d[0] * lr * u, d[1] * lr * u, 3 * (1 - u) + 4 * h * u * (1 - u) + (L.snag ? u * 5 : L.wall ? u * 7 : 0)]; }
  const pk = L.pick && (P.out === 'HIT' || P.out === 'ERR' || L.res === 'HIT' || L.res === 'ERR') ? L.pick : null;
  if (L.air) { if (!pk) return [L.land[0], L.land[1], 2]; const T = Math.max(0.2, L.tPick - L.hang), u = clamp((t - L.hang) / T, 0, 1), k = 1 - Math.pow(1 - u, 1.7); return [lerp(L.land[0], pk[0], k), lerp(L.land[1], pk[1], k), Math.abs(Math.sin(u * 8)) * 9 * (1 - u)]; }
  if (!pk || (P.out === null && L.close)) { const u = clamp(t / L.tField, 0, 1.4), e = lr * (1 - Math.pow(1 - Math.min(u, 1) * 0.55, 1.35)) / (1 - Math.pow(0.45, 1.35)); return [d[0] * e, d[1] * e, Math.abs(Math.sin(u * 11)) * 5 * (1 - u * 0.6)]; }
  const R = Math.hypot(pk[0], pk[1]), t0 = P.passT || 0, r0 = P.passR || 0, u = clamp((t - t0) / Math.max(0.2, L.tPick - t0), 0, 1), k = 1 - Math.pow(1 - u, 1.45), q = lerp(r0, R, k); return [d[0] * q, d[1] * q, Math.abs(Math.sin(u * 14)) * 5 * (1 - u)];
}
function updPlay(dt, now) {
  const P = GV.play, m = GV.m, L = P.plan; let sp = 1.75 * GV.ff;
  if (P.prompt) { sp = 0.32; const lim = D_().tap; if (!P.prompt.hit && now - P.prompt.t0 > lim) P.prompt.hit = 99999; if (P.prompt.hit) { const q = P.prompt.hit / lim; P.succ = q <= 1 ? Math.random() < (q < 0.6 ? 0.97 : 0.86) : Math.random() < L.p * 0.3; P.prompt = null; GV.ff = 1.5; P.asked = 1; if (q <= 1) say('QUICK!', '#ffe14d', 0.5); else say('TOO SLOW', '#ff7a5c', 0.6); } }
  P.tt += dt * sp; const t = P.tt;
  const b = P.b = ballAt(P, t); if (!P.held && !P.thr) { P.trail.push([b[0], b[1], b[2]]); if (P.trail.length > (L.res === 'HR' ? 26 : 9)) P.trail.shift(); }
  // fielders
  const tgtPos = P.out === 'HIT' || L.res === 'HIT' || L.res === 'ERR' && L.air ? L.hitPos || L.pos : L.pos;
  if (L.res !== 'HR' && !P.held) { const f = P.fl[tgtPos], goal = P.out === 'HIT' || L.res === 'HIT' ? P.end : L.at || P.end, T = Math.max(0.1, (P.out === 'HIT' || L.res === 'HIT' ? L.tPick : L.tField) - t), k = Math.min(1, dt * sp / T); if (t > 0.25) { f.x += (goal[0] - f.x) * k; f.y += (goal[1] - f.y) * k; f.a = 'run'; f.d = goal[0] < f.x ? -1 : 1; } if (P.out === 'HIT' && L.pos !== tgtPos && L.close === 'DIVE') P.fl[L.pos].a = 'dive'; }
  if (L.res === 'HR' && t < L.hang) { const f = P.fl[Math.abs(L.spray) < 16 ? 'CF' : L.spray < 0 ? 'LF' : 'RF'], F = fence(G.teams[m.t[1]].park, L.spray) - 9; f.x += (L.dir[0] * F - f.x) * dt * sp * 0.8; f.y += (L.dir[1] * F - f.y) * dt * sp * 0.8; f.a = 'run'; }
  const c1 = P.fl['1B']; if (!L.air && L.pos !== '1B' && L.res !== 'HR') { c1.x += (62 - c1.x) * Math.min(1, dt * sp * 1.6); c1.y += (66 - c1.y) * Math.min(1, dt * sp * 1.6); }
  // quick-tap moment on close plays when the user is fielding
  if (L.close && !P.ub && !P.asked && !P.prompt && P.out === null && t > P.tD - 0.5) { P.prompt = { t0: now, hit: 0 }; sfx.alert(); }
  // runners before the decision
  if (P.out === null) P.rn.forEach(r => { const id = PL(r.id), v = (24.5 + eff(m, id, 'spd') * 0.055) / 90, cap = r.b ? 0.97 : r.from + (L.air ? 0.25 : 0.55); r.p = Math.min(cap, r.p + v * dt * sp); });
  if (P.out === null && !P.prompt && t >= P.tD) decide(P, now);
  if (P.out && P.out !== 'HR' && !GV.derby) {
    const o = P.mv.opt; if (o && P.ub && !P.sent && t < P.optT) { if (!P.optOn) { P.optOn = 1; hud(); sfx.alert(); } } else if (P.optOn && P.optOn !== 2) { P.optOn = 2; hud(); }
    let all = true; const quick = 1.18; P.rn.forEach(r => { if (r.gone) return; const v = (24.5 + eff(m, PL(r.id), 'spd') * 0.055) / 90 * quick, s = dt * sp * v; if (Math.abs(r.to - r.p) <= s) { r.p = r.to; if (r.out && !r.fly) { r.gone = 1; puff(r.to); sfx.out(); if (r.extra) say('OUT!', '#ff7a5c', 0.9); } } else { r.p += Math.sign(r.to - r.p) * s; all = false; } });
    if (P.optOn === 1) all = false; if (P.out !== 'FLYOUT' && t < (L.tPick || L.tField) + 0.3) all = false; if (!P.held && !P.thr && t >= (P.out === 'HIT' || P.out === 'ERR' ? L.tPick : L.tField)) grab(P, tgtPos, t); if (P.thr && t < P.thr.t1) all = false;
    if (all) { P.done += dt; if (P.done > 0.22 / GV.ff) endPlay(P); }
  }
  if (P.out === 'HR') { if (!P.boom && t >= P.fence) { P.boom = 1; cheer(0.75, 2.6); sfx.hr(); say('HOME RUN!', '#ffe14d', 2.2, Math.round(L.dist) + ' ft'); GV.shake = 4; } if (P.boom && Math.random() < dt * 5) firework(); P.rn.forEach(r => r.p = Math.min(4, r.p + dt * sp * 0.34)); if (t > Math.max(P.fence, L.hang) + (GV.derby ? 0.9 : 2.1)) endPlay(P); }
  if (GV.derby && P.out && P.out !== 'HR') { if (!P.held && t >= L.tField) P.held = tgtPos; if (t > P.tD + 0.5) endPlay(P); }
}
function puff(base) { const b = BASES[base] || BASES[1], s = F2S(b[0], b[1]); for (let i = 0; i < 10; i++) GV.parts.push({ x: s[0], y: s[1], vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 30, l: 0.4, c: '#e8c79a', s: 2 }); }
function firework() { const x = GV.W * (0.15 + Math.random() * 0.7), y = 18 + Math.random() * 46, c = pick(['#ffe14d', '#ff5a3c', '#5ec8ff', '#8be36b', '#ff8fc0']); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, v = 40 + Math.random() * 30; GV.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, l: 0.8, c, s: 2 }); } sfx.firework(); }
function decide(P, now) {
  const L = P.plan, m = GV.m; let out = L.res; if (!out) { const s = P.ub ? Math.random() < L.p : !!P.succ; out = s ? (L.air ? 'FLYOUT' : 'GROUNDOUT') : 'HIT'; if (L.close === 'DIVE') { P.fl[L.pos].a = 'dive'; if (s) say(P.ub ? 'ROBBED!' : 'WHAT A PLAY!', P.ub ? '#ff7a5c' : '#ffe14d', 1); else { P.passT = P.tt; P.passR = Math.hypot(L.at[0], L.at[1]); if (L.pick && !L.air) P.end = L.pick; } } else if (!s) say('SAFE!', P.ub ? '#8be36b' : '#ff7a5c', 0.9); }
  P.out = out; if (GV.derby) return; P.mv = makeMoves(m, L, out); const o = P.mv.opt; if (o) { if (!P.ub) { if (o.p > 0.66) { applyOpt(P.mv, Math.random() < o.p); P.sent = 1; } P.mv.opt = P.sent ? o : null; } P.optT = Math.max((L.tPick || L.tField) + 0.35, P.tt + 1.5); }
  sync(P); if (out === 'HIT') sfx.hit(); if (out === 'ERR') { say('ERROR!', P.ub ? '#8be36b' : '#ff7a5c', 0.9); sfx.bad(); } if (out === 'FLYOUT') { sfx.mitt(); if (L.close !== 'DIVE') P.fl[L.pos].a = 'stand'; }
}
function sync(P) { P.rn.forEach(r => { const v = P.mv.moves.find(x => x.id === r.id); if (!v) { r.gone = 1; return; } r.to = v.to; r.out = v.out; r.extra = v.extra; if (r.b && P.out === 'FLYOUT') { r.fly = 1; r.gone = 1; } }); }
function sendRunner() { const P = GV.play; if (!P || !P.mv || !P.mv.opt || P.sent || P.optOn !== 1) return; P.sent = 1; P.optOn = 2; sfx.ok(); applyOpt(P.mv, Math.random() < P.mv.opt.p); sync(P); P.reThrow = 1; if (P.thr || P.held) { P.thr = null; const w = P.held || P.plan.hitPos || P.plan.pos; P.held = null; grab(P, w, P.tt); } hud(); }
function grab(P, pos, t) { // ball picked up: hold or throw
  const f = P.fl[pos]; P.held = pos; if (f.a !== 'dive') f.a = 'thr'; const outs = P.mv.moves.filter(v => v.out), x = P.mv.moves.find(v => v.extra), tgt = x ? x.to : P.out === 'FLYOUT' ? 0 : outs.length ? outs[0].to : P.out === 'HIT' && P.plan.infield ? 1 : P.out === 'HIT' ? Math.min(4, (P.plan.bases || 1) + 1) : 0;
  if (!tgt) return; const b = BASES[tgt], d = Math.hypot(f.x - b[0], f.y - b[1]); if (d < 9) return; P.held = null; sfx.throw_(); P.thr = { a: [f.x, f.y], b, t0: t + 0.25, t1: t + 0.3 + d / 125, h: d * 0.09 }; if (P.thr.t0 > t) { P.thr.t0 = t; }
}
function endPlay(P) {
  const m = GV.m, L = P.plan; if (L.res === 'HR' && P.ub) { const n = short(batter(m)); if (!m.long || L.dist > m.long.d) m.long = { d: Math.round(L.dist), n, side: m.half }; }
  if (GV.derby) { if (P.out === 'HR') { GV.derby.hr++; GV.derby.best = Math.max(GV.derby.best, Math.round(L.dist)); say(GV.derby.hr + ' HOMERS', '#ffe14d', 0.7); GV.play = null; return result(0.5); } GV.play = null; return derbyOut('IN PLAY'); }
  const outsBefore = m.outs, r = commit(m, P.out, P.mv.moves, L); GV.play = null; GV.f = null; GV.pa = 1; m.steal = 0; const good = P.ub === (r.runs > 0 || !['FLYOUT', 'GROUNDOUT'].includes(P.out)); say(P.out === 'HIT' ? ['', 'SINGLE', 'DOUBLE!', 'TRIPLE!'][L.bases || 1] : P.out === 'HR' ? 'HOME RUN!' : P.out === 'ERR' ? 'ERROR' : r.outs > 1 ? 'DOUBLE PLAY' : r.outs ? 'OUT' : 'PLAY', good ? '#8be36b' : '#ff9a7a', 1, m.last); if (r.runs) cheer(0.35, 1); GV.fb = null; result(0.85);
}

// ---------- derby ----------
function derbyOut(why) { const d = GV.derby; d.outs++; sfx.out(); say('OUT ' + d.outs, '#ff9a7a', 0.6, why); GV.play = null; result(0.55); }
function derbyNext() { const d = GV.derby; if (d.outs >= d.max) { if (GV.over) return; GV.over = true; GV.st = 'end'; hud(); sfx.win(); const f = GV.onEnd; say('TIME!', '#ffe14d', 1.5); setTimeout(() => { gvStop(); f(d); }, 900); return; } toReady(); }

// ---------- tutorial ----------
const tut = k => G && G.tut && !GV.derby && (G.tut[k] || 0) < 2 && (k === 'bat') === userBats();
function tutDone() { if (!G.tut) return; const k = GV.wasBat ? 'bat' : 'pit'; G.tut[k] = (G.tut[k] || 0) + 1; }

// ---------- DOM buttons over the canvas ----------
function hud() {
  const el = $('#gbtn'); if (!GV.on) { el.innerHTML = ''; return; } const m = GV.m, st = GV.st; let L = '', R = '';
  const idle = ['ready', 'res', 'aim', 'banner', 'wind'].includes(st);
  if (!GV.derby && userBats()) { const o = !m.over && stealOdds(m); if (o && ['ready', 'wind', 'res'].includes(st)) R += `<button class="gb ${m.steal ? 'lit' : ''}" data-g="steal">${m.steal ? 'GOING!' : 'STEAL ' + Math.round(o.p * 100) + '%'}</button>`; const P = GV.play; if (st === 'play' && P.optOn === 1) { const q = P.mv.opt; R += `<button class="gb send" data-g="send">${q.tag ? 'TAG UP' : 'GO FOR ' + ['', '1ST', '2ND', '3RD', 'HOME'][q.to]}<br><b>${Math.round(q.p * 100)}%</b></button>`; } }
  if (!GV.derby && !userBats() && !m.over && ['aim', 'ready', 'wind', 'fly', 'res'].includes(st)) { L = pitcher(m).arr.map(k => `<button class="gp ${k === GV.ptype ? 'sel' : ''}" style="--c:${PITCHES[k].c}" data-g="p" data-k="${k}"><i></i>${PITCHES[k].n}</button>`).join(''); if (energy(m, pitcher(m).id) < 0.3 && penList(m, m.user).length) L += '<button class="gb lit" data-g="pen">TIRED! BULLPEN</button>'; }
  const top = GV.st === 'end' ? '' : `<button class="gt" data-g="pause">MENU</button>${GV.derby ? '' : '<button class="gt" data-g="skip">SKIP ►</button>'}`;
  const h = `<div class="gl">${L}</div><div class="gr">${R}</div><div class="gtop">${top}</div>`; if (el._h !== h) { el.innerHTML = el._h = h; }
}
function gAct(a, k) {
  const m = GV.m; if (GV.paused) return; if (a === 'p') { GV.ptype = k; sfx.tap(); hud(); } if (a === 'steal') { m.steal = m.steal ? 0 : stealOdds(m).id; sfx.ok(); hud(); } if (a === 'send') sendRunner();
  if (a === 'pause') { sfx.tap(); gPause(); } if (a === 'skip') { sfx.tap(); gSkip(); } if (a === 'pen') { sfx.tap(); gPause('pen'); }
}
function gvPause(on) { if (on) { GV.paused = true; if (['fly', 'wind', 'stop'].includes(GV.st)) { GV.st = 'ready'; GV.f = null; GV.fb = null; GV.sw = 0; } GV.drag = null; } else { GV.paused = false; GV.lastT = performance.now(); if (GV.st === 'ready' || GV.st === 'aim') toReady(); } hud(); }
function gvSkip(kind) { const m = GV.m; GV.play = null; GV.f = null; GV.fb = null; m.steal = 0; m.balls = m.strikes = 0; const h = m.half, n = m.log.length; if (kind === 'pa') simPA(m); else if (kind === 'half') simHalf(m); else simMatch(m); GV.pa = 0; GV.paused = false; GV.lastT = performance.now(); if (m.over) return finish(); if (m.newHalf || m.half !== h) { m.newHalf = false; GV.lastPitch = null; save(); return banner(halfName(m), 1.2, G.teams[m.t[m.half]].name + ' batting'); } save(); say(m.last, '#fff6e0', 1.1); result(0.8); }

// ---------- drawing ----------
const F2S = (x, y, z = 0) => [GV.W / 2 + x * FX, GV.H - 26 - y * FY - z * 0.62 + (GV.cam || 0)];
function draw(now) {
  const g = g2, W = GV.W, H = GV.H; if (!g) return; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
  if (GV.shake > 0.2) g.translate(Math.round((Math.random() - 0.5) * GV.shake * 2), Math.round((Math.random() - 0.5) * GV.shake * 2));
  if (GV.st === 'play') drawField(g, now); else drawPlate(g, now);
  GV.parts.forEach(p => R(g, p.c, p.x, p.y, p.s || 1, p.s || 1)); g.setTransform(1, 0, 0, 1, 0, 0);
  if (GV.flash > 0.05) { g.globalAlpha = GV.flash * 0.45; R(g, '#fff', 0, 0, W, H); g.globalAlpha = 1; }
  if (GV.derby) derbyHud(g); else score(g); if (GV.msg) { const M = GV.msg, k = M.a < 0.07 ? 2 : 3, w = textW(M.t, k); const kk = w > W * 0.62 ? 2 : k; const y = GV.st === 'play' ? 26 : 62; const al = M.d - M.a < 0.12 ? 0.5 : 1; g.globalAlpha = al; textOut(g, M.t, W / 2, y, M.col, kk, 1); if (M.sub) textOut(g, M.sub, W / 2, y + 10 * kk, '#fff6e0', 1, 1); g.globalAlpha = 1; }
  if (GV.st === 'banner') { const u = Math.min(1, GV.t * 6), h = 58 * u; R(g, '#1b1a2e', 0, H / 2 - h / 2, W, h); R(g, '#f2b63d', 0, H / 2 - h / 2, W, 2); R(g, '#f2b63d', 0, H / 2 + h / 2 - 2, W, 2); if (u === 1) { text(g, GV.bt, W / 2, H / 2 - 20, '#ffe14d', 3, 1, '#7a1f2a'); text(g, GV.bs || '', W / 2, H / 2 + 12, '#fff6e0', 1, 1); } }
}
function teamOfSide(s) { return G.teams[GV.m.t[s]]; }
function drawPlate(g, now) {
  const m = GV.m, W = GV.W, H = GV.H, cx = GV.cx, cy = GV.cy, ub = userBats(), f = GV.f, bs = m.half, exc = GV.msg && GV.msg.d > 0.8 ? 1 : Math.floor(now / 460) % 2; g.drawImage(batBG(W, H, GV.park, exc ? Math.floor(now / 230) % 2 : 0), 0, 0);
  const b = batter(m), p = pitcher(m), bt = teamOfSide(bs), pt = teamOfSide(1 - bs);
  // pitcher
  let ps = 'set'; if (GV.st === 'wind') { const u = GV.t / GV.wd; ps = u < 0.45 ? 'lift' : u < 0.75 ? 'cock' : u < 0.92 ? 'thr' : 'rel'; } else if (GV.st === 'fly') ps = GV.t < 0.05 ? 'rel' : 'fol'; g.drawImage(pitcherSprite(ps, pt, p, bs === 0), cx - 28, 41);
  const L = b.hand === 'L', bx = L ? cx - 4 : cx - 130, by = H - 157; let bp = 'set'; const sw = GV.sw ? now - GV.sw : -1;
  if (sw >= 0) bp = sw < 45 ? 's1' : sw < 125 ? 's2' : sw < 210 ? 's3' : 's4'; else if (GV.st === 'wind' && GV.t > GV.wd * 0.55 || GV.st === 'fly' && now < f.arr + 80) bp = 'load'; else bp = Math.floor(now / 380) % 2 ? 'set' : 'set2'; if (GV.st === 'res' && GV.msg && GV.msg.t === 'STRIKEOUT!') bp = 'out';
  const Rr = ub ? sweetR(m, b, D_()) * (GV.derby ? 1.1 : 1) : 0;
  // strike zone
  const zc = 'rgba(255,246,224,'; g.fillStyle = zc + '0.10)'; g.fillRect(cx - ZW, cy - ZH, ZW * 2, ZH * 2);
  g.drawImage(batterSprite(bp, bt, b, bs === 1), bx, by);
  g.fillStyle = zc + '0.85)'; for (const [x, y, w, h] of [[cx - ZW, cy - ZH, ZW * 2, 1], [cx - ZW, cy + ZH, ZW * 2 + 1, 1], [cx - ZW, cy - ZH, 1, ZH * 2], [cx + ZW, cy - ZH, 1, ZH * 2]]) g.fillRect(x, y, w, h); g.fillStyle = zc + '0.28)'; for (const k of [-1, 1]) { g.fillRect(cx + Math.round(k * ZW / 3), cy - ZH, 1, ZH * 2); g.fillRect(cx - ZW, cy + Math.round(k * ZH / 3), ZW * 2, 1); }
  if (f && (GV.st === 'fly' || GV.st === 'stop')) {
    const u = (now - f.t0) / f.dur, q = pitchAt(f, GV.st === 'stop' ? 1 : u), D = D_(), s = ub ? sway(now, b.id) : { x: 0, y: 0 };
    if (ub && !f.tap && u >= D.show && u < 1.12) { const x = cx + q.mx + s.x, y = cy + q.my + s.y, near = Math.abs(now - f.arr) < D.win * 0.5; ring(g, near ? '#8be36b' : '#ffe14d', x, y, Rr); ring(g, near ? '#8be36b' : '#ff9a3c', x, y, Rr - 1); R(g, '#ffe14d', x - 1, y - 3, 2, 6); R(g, '#ffe14d', x - 3, y - 1, 6, 2); if (u >= D.ring && u < 1) { const r = Rr + (1 - u) * 46; ring(g, near ? '#8be36b' : '#fff', x, y, r, G.diff > 1 ? 1 : 0, now / 60); if (G.diff < 2) ring(g, 'rgba(255,255,255,.5)', x, y, r + 1); } }
    for (let i = 3; i > 0; i--) { const v = pitchAt(f, Math.min(1, u) - i * 0.035); if (u - i * 0.035 > 0 && GV.st === 'fly') { g.globalAlpha = 0.28 - i * 0.06; disc(g, '#fff', v.x, v.y, v.r * 0.85); g.globalAlpha = 1; } }
    if (!ub) { ring(g, PITCHES[f.type].c, cx + f.x, cy + f.y, 5); }
    disc(g, '#1b1a2e', q.x, q.y, q.r + 1); disc(g, '#fffdf2', q.x, q.y, q.r); if (q.r > 2.6) { const a = now / 45; R(g, '#d8432f', q.x + Math.cos(a) * q.r * 0.5, q.y + Math.sin(a) * q.r * 0.5, 2, 1); R(g, '#d8432f', q.x - Math.cos(a) * q.r * 0.5, q.y - Math.sin(a) * q.r * 0.5, 2, 1); }
  }
  if (GV.st === 'res' && f && GV.play === null && !GV.derby) { disc(g, '#1b1a2e', cx + f.x, cy + f.y, 5); disc(g, '#fffdf2', cx + f.x, cy + f.y, 4); }
  if (GV.fb && ['stop', 'res', 'fly'].includes(GV.st)) { const q = GV.fb, c = q.r.whiff ? '#ff7a5c' : q.r.q > 0.62 ? '#8be36b' : '#ffd23f'; for (let i = -4; i <= 4; i++) { R(g, c, q.x + i, q.y + i, 2, 1); R(g, c, q.x + i, q.y - i, 2, 1); } if (GV.st !== 'fly') { const w = 76, y = cy + ZH + 7; R(g, '#1b1a2e', cx - w / 2 - 1, y - 1, w + 2, 7); R(g, '#7a3a32', cx - w / 2, y, w, 5); R(g, '#c99a2e', cx - w * 0.3, y, w * 0.6, 5); R(g, '#4d9e3a', cx - w * 0.12, y, w * 0.24, 5); const t = clamp(q.dt / q.win, -1, 1) * w / 2; R(g, '#fff', cx + t - 1, y - 2, 3, 9); textOut(g, 'EARLY', cx - w / 2 - 4, y - 1, '#cfd8e6', 1, 2); textOut(g, 'LATE', cx + w / 2 + 5, y - 1, '#cfd8e6', 1); } }
  // user pitching
  if (!ub && (GV.st === 'aim' || GV.st === 'ready')) { const s = sway(now, p.id), x = cx + GV.aim.x + s.x, y = cy + GV.aim.y + s.y, P = PITCHES[GV.ptype] || PITCHES.FB, sd = p.hand === 'L' ? -1 : 1, k = D_().brk * (0.72 + eff(m, p, 'mov') * 0.0055); const c = P.c; const ex = x - P.bx * sd * k, ey = y - P.by * k; for (let i = 0; i < 8; i++) { const u = i / 8; R(g, c, lerp(ex, x, u), lerp(ey, y, u * u), 2, 2); } ring(g, '#1b1a2e', x, y, 9); ring(g, c, x, y, 8); ring(g, c, x, y, 7); R(g, '#fff', x - 1, y - 1, 3, 3);
    const w = 110, my = cy + ZH + 9; R(g, '#1b1a2e', cx - w / 2 - 2, my - 2, w + 4, 13); R(g, '#a63c2c', cx - w / 2, my, w, 9); R(g, '#d9a52e', cx - w * 0.225, my, w * 0.45, 9); R(g, '#4d9e3a', cx - w * 0.08, my, w * 0.16, 9); const n = GV.st === 'aim' ? needlePos(now) : 0; R(g, '#1b1a2e', cx + n * w / 2 - 2, my - 4, 5, 17); R(g, '#fff', cx + n * w / 2 - 1, my - 3, 3, 15); }
  // players strip
  if (!GV.derby) { const y = H - 13, sl = GV.sl + 4, s = b.st.ab ? f3(F.avg(b.st)) : 'NEW', bx2 = m.box[b.id] || { h: 0, ab: 0 }; const fb = fxOf(m, b.id), fp = fxOf(m, p.id), tg = (q, id) => (q.vs ? ' VS×' + q.vs : '') + (q.up ? ' UPPER' : '') + (q.crash ? ' CRASH' : '') + (q.pen ? ' PEN' : '') + ((m.tilt[id] || 0) >= 1 && !q.pen ? ' TILTED' : ''); const a = `${m.bi[bs] + 1}. ${short(b)} ${s}  ${bx2.h || 0}-${bx2.ab || 0}`, w = textW(a) + 10 + (b.form > 1.1 || b.form < -1.1 ? 10 : 0); R(g, '#1b1a2e', sl - 2, y - 3, w, 13); R(g, bt.c1, sl - 2, y - 3, 2, 13); text(g, a, sl + 3, y, '#fff6e0'); if (Math.abs(b.form) > 1.1) heat(g, sl + w - 10, y, b.form); const t1 = tg(fb, b.id); if (t1) textOut(g, t1.trim(), sl, y - 13, '#ff8fc0'); const e = energy(m, p.id), pa = short(p) + '  ' + m.ps[p.id].n + 'P', pw = textW(pa) + 36, x = W - GV.sr - 4 - pw; R(g, '#1b1a2e', x, y - 3, pw, 13); R(g, pt.c1, x + pw - 2, y - 3, 2, 13); text(g, pa, x + 4, y, '#fff6e0'); R(g, '#3a3960', x + pw - 28, y + 1, 22, 5); R(g, e > 0.5 ? '#8be36b' : e > 0.25 ? '#ffd23f' : '#ff5a3c', x + pw - 28, y + 1, 22 * e, 5); const t2 = tg(fp, p.id); if (t2) textOut(g, t2.trim(), x + pw, y - 13, '#ff8fc0', 1, 2);
    const pr = pressure(m, ub ? b.id : p.id); if (pr > 0.16) { textOut(g, 'PRESSURE', W - GV.sr - 58, 50, '#ff9a7a', 1); R(g, '#1b1a2e', W - GV.sr - 59, 60, 52, 6); R(g, pr > 0.5 ? '#ff5a3c' : '#ffb03b', W - GV.sr - 58, 61, 50 * pr, 4); } }
  const tip = tut('bat') && ['ready', 'wind', 'fly'].includes(GV.st) ? (GV.m.balls + GV.m.strikes) % 2 ? 'MARKER OUTSIDE THE BOX? LET IT GO' : 'TAP THE MARKER WHEN THE WHITE RING CLOSES' : tut('pit') && ['aim', 'ready'].includes(GV.st) ? 'DRAG TO AIM. TAP WHEN THE NEEDLE IS GREEN' : ''; if (tip) { const w = textW(tip) + 14, y = H - 30; R(g, '#ffe14d', cx - w / 2, y, w, 12); text(g, tip, cx, y + 3, '#1b1a2e', 1, 1); }
}
function heat(g, x, y, f) { if (f > 0) { R(g, '#ff5a3c', x + 1, y + 1, 5, 6); R(g, '#ff5a3c', x + 2, y - 1, 2, 2); R(g, '#ffe14d', x + 2, y + 3, 3, 3); } else { R(g, '#8fd0ff', x + 3, y, 1, 7); R(g, '#8fd0ff', x, y + 3, 7, 1); R(g, '#8fd0ff', x + 1, y + 1, 1, 1); R(g, '#8fd0ff', x + 5, y + 1, 1, 1); R(g, '#8fd0ff', x + 1, y + 5, 1, 1); R(g, '#8fd0ff', x + 5, y + 5, 1, 1); } }
function drawField(g, now) {
  const m = GV.m, P = GV.play, W = GV.W, H = GV.H, L = P.plan, b = P.b || [0, 0, 3], home = m.half === 0, ft = teamOfSide(1 - m.half), bt = teamOfSide(m.half); let want = 0; const s0 = H - 26 - b[1] * FY - b[2] * 0.62; if (s0 < 44) want = Math.min(FPAD, 44 - s0); GV.cam = lerp(GV.cam || 0, want, 0.14); if (P.tt < 0.03) GV.cam = 0;
  g.drawImage(fieldBG(W, H, GV.park, Math.floor(now / 220) % 2, G.teams[m.t[1]].park), 0, Math.round(GV.cam - FPAD));
  const ents = []; for (const k in P.fl) { const f = P.fl[k]; ents.push({ y: f.y, d: () => { const s = F2S(f.x, f.y), fr = f.a === 'run' ? (Math.floor(now / 85) % 2 ? 'r1' : 'r2') : f.a; let im = small(fr === 'r1' || fr === 'r2' ? fr : f.a === 'dive' ? 'dive' : f.a === 'thr' ? 'thr' : 'stand', ft, lk(f.p).skin, home); if (f.d < 0 || (f.a === 'dive' && L.at && L.at[0] < f.x)) im = memo('fl' + fr + ft.c1 + ft.c2 + lk(f.p).skin + home, () => flip(im)); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(Math.round(s[0]) - 4, Math.round(s[1]) - 1, 9, 2); g.drawImage(im, Math.round(s[0]) - 6, Math.round(s[1]) - 13); } }); }
  P.rn.forEach(r => { if (r.gone) return; const i = Math.min(3, Math.floor(r.p)), u = r.p - i, a = BASES[i], c = BASES[i + 1], x = lerp(a[0], c[0], u), y = lerp(a[1], c[1], u); if (r.p >= 4 && r.to === 4 || r.p >= 4) return; const mv = r.to === undefined || Math.abs((r.to || 0) - r.p) > 0.02; ents.push({ y: y - 0.5, d: () => { const s = F2S(x, y), fr = mv ? (Math.floor(now / 75) % 2 ? 'r1' : 'r2') : 'stand'; let im = small(fr, bt, lk(PL(r.id)).skin, !home); if (c[0] < a[0]) im = memo('fl' + fr + bt.c1 + bt.c2 + lk(PL(r.id)).skin + !home, () => flip(im)); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(Math.round(s[0]) - 4, Math.round(s[1]) - 1, 9, 2); g.drawImage(im, Math.round(s[0]) - 6, Math.round(s[1]) - 13); } }); });
  ents.sort((a, c) => c.y - a.y).forEach(e => e.d());
  const sh = F2S(b[0], b[1]); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(Math.round(sh[0]) - 2, Math.round(sh[1]), 4, 2); if (L.air && P.out === null && L.res !== 'HR' && !L.snag) { const q = F2S(L.land[0], L.land[1]), u = clamp(P.tt / L.hang, 0, 1); ring(g, '#fff6e0', q[0], q[1], 3 + (1 - u) * 9, 1, now / 80); }
  P.trail.forEach((t, i) => { const s = F2S(t[0], t[1], t[2]); g.globalAlpha = i / P.trail.length * 0.6; const k = L.res === 'HR' ? 2 : 1; R(g, L.res === 'HR' ? '#ffb03b' : '#fff', s[0] - 1, s[1] - 1, k + 1, k + 1); }); g.globalAlpha = 1; const s = F2S(b[0], b[1], b[2]), r = 2 + Math.min(2, b[2] / 60); if (!(L.res === 'HR' && P.tt > L.hang)) { disc(g, '#1b1a2e', s[0], s[1], r + 1); disc(g, '#fffdf2', s[0], s[1], r); }
  if (P.prompt) { const f = P.fl[L.pos], q = L.close === 'THROW' ? F2S(63.6, 63.6) : F2S(f.x, f.y, 6), u = clamp((now - P.prompt.t0) / D_().tap, 0, 1); g.globalAlpha = 0.35; R(g, '#1b1a2e', 0, 0, W, H); g.globalAlpha = 1; ring(g, '#ffe14d', q[0], q[1], 12 + (1 - u) * 34); ring(g, '#ff5a3c', q[0], q[1], 13 + (1 - u) * 34); ring(g, '#fff', q[0], q[1], 12); if (Math.floor(now / 90) % 2) textOut(g, 'TAP!', W / 2, H * 0.36, '#ffe14d', 5, 1); }
}
function score(g) {
  const m = GV.m, x = Math.round(GV.sl) + 4, y = 4, w = 126; R(g, '#1b1a2e', x, y, w, 37); R(g, '#f2b63d', x, y, w, 1); R(g, '#f2b63d', x, y + 36, w, 1); [0, 1].forEach(s => { const t = teamOfSide(s), yy = y + 2 + s * 12; R(g, t.c1, x + 1, yy, 46, 11); R(g, t.c2, x + 1, yy, 3, 11); text(g, t.ab, x + 8, yy + 2, ink(t.c1)); R(g, '#0f0e1c', x + 31, yy, 16, 11); text(g, m.score[s], x + 39, yy + 2, '#fff', 1, 1); if (m.half === s) R(g, '#ffe14d', x + 27, yy + 4, 3, 3); });
  text(g, (m.half ? '▼' : '▲') + m.inn, x + 52, y + 5, '#ffe14d'); const bx = x + 96, by = y + 12; [[7, 0, 0], [0, -7, 1], [-7, 0, 2]].forEach(([a, b, i]) => { const c = m.bases[i] ? '#ffe14d' : '#3a3960'; for (let k = -4; k <= 4; k++) R(g, c, bx + a - (4 - Math.abs(k)), by + b + k, (4 - Math.abs(k)) * 2 + 1, 1); }); [0, 1].forEach(i => R(g, i < m.outs ? '#ff5a3c' : '#3a3960', x + 53 + i * 6, y + 17, 4, 4));
  text(g, 'B', x + 4, y + 27, '#8fd0ff'); for (let i = 0; i < 3; i++) R(g, i < m.balls ? '#8fd0ff' : '#3a3960', x + 12 + i * 6, y + 28, 4, 5); text(g, 'S', x + 37, y + 27, '#ffb03b'); for (let i = 0; i < 2; i++) R(g, i < m.strikes ? '#ffb03b' : '#3a3960', x + 45 + i * 6, y + 28, 4, 5); text(g, m.outs + (m.outs === 1 ? ' OUT' : ' OUTS'), x + 64, y + 27, '#ff9a7a');
}
function derbyHud(g) { const d = GV.derby, x = Math.round(GV.sl) + 4; R(g, '#1b1a2e', x, 4, 124, 56); R(g, '#f2b63d', x, 4, 124, 1); text(g, 'HOME RUNS', x + 5, 8, '#cfd8e6'); text(g, d.hr, x + 5, 19, '#ffe14d', 3); text(g, 'OUTS ' + d.outs + '/' + d.max, x + 58, 19, '#ff9a7a'); text(g, 'BEST ' + d.best + ' FT', x + 48, 32, '#8be36b'); const lead = d.cpu; text(g, 'BEAT ' + lead[0].n + ': ' + lead[0].hr, x + 5, 47, '#fff6e0'); }
