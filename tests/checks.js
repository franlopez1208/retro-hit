function assert(c, m) { if (!c) throw new Error('CHECK FAILED: ' + m); }
function checkState(tag) {
  const seen = new Set(); G.teams.forEach(t => { [...t.roster, ...t.farm].forEach(i => { assert(G.players[i], tag + ' missing player on ' + t.ab); assert(!seen.has(i), tag + ' dup player ' + i); seen.add(i); assert(PL(i).tm === t.id, tag + ' tm mismatch ' + t.ab); }); });
  G.fa.forEach(i => { assert(G.players[i], 'fa missing'); assert(!seen.has(i), 'fa dup'); seen.add(i); });
  Object.values(G.players).forEach(p => KEYS(p).concat('mor', 'form', 'cmp', 'pot').forEach(k => assert(Number.isFinite(p[k]), tag + ' NaN ' + k)));
  assert(Number.isFinite(G.cash) && G.cash >= 0, tag + ' cash ' + G.cash); assert(Number.isFinite(G.fans), 'fans');
}
function sample(label) {
  const a = active(), b = a.filter(p => !isP(p)).map(p => p.st), S = k => sum(b, s => s[k]); const pt = a.filter(isP).map(p => p.st);
  const all = G.teams.map(teamOvr); console.log(label, 'AVG', f3(S('h') / S('ab')), 'HR/G', (S('hr') / 180).toFixed(2), 'K/G', (S('so') / 180).toFixed(2), 'BB/G', (S('bb') / 180).toFixed(2), 'R/G', (sum(G.teams, t => t.rs) / 180).toFixed(2), 'SB/G', (S('sb') / 180).toFixed(2), 'ERA', (sum(pt, s => s.er) * 27 / sum(pt, s => s.o)).toFixed(2), 'OVR', Math.min(...all), Math.round(sum(all) / 24), Math.max(...all), 'maxHR', Math.max(...b.map(s => s.hr)), 'pay', Math.round(sum(G.teams, payroll) / 24), 'user', UT().w + '-' + UT().l, 'ovr', teamOvr(UT()), 'cash', G.cash, 'fans', Math.round(G.fans));
}
function runAll(n) {
  for (let s = 1; s <= 3; s++) { seedRng(s * 77); newFranchise({ city: 'Test', name: 'Bots', ab: 'TST', c1: '#111111', c2: '#eeeeee', logo: 'star', diff: s });
    G.teams.forEach(t => { const c = G.sched.filter(d => d.flat().includes(t.id)).length; assert(c === 15, 'sched ' + t.ab + c); }); G.sched.forEach(d => assert(new Set(d.flat()).size === 24, 'sched dup'));
    for (let y = 0; y < n; y++) {
      while (G.phase === 'season') { if (chance(0.3)) { const id = pick(UT().lineup).id; for (const k in ITEMS) buyItem(k); startUserMatch(); while (!G.match.over) { if (chance(0.05)) { const k = pick(Object.keys(ITEMS)); if (G.items[k]) useItem(G.match, id, k); } simPA(G.match); } finishUserMatch(); } else simUserGame(); checkState('day' + G.day); }
      if (y % 3 === 0) sample('Y' + G.year); while (G.phase === 'playoffs') { if (userSeries()) simUserGame(); else simPlayoffs(); } checkState('po'); assert(G.phase === 'recap', 'recap');
      G.recap.retired.forEach((r, i) => retireNumber(i)); toResign(); G.recap.exp.slice().sort(by(i => ovr(PL(i)))).forEach(i => extend(PL(i), ri(1, 4))); toDraft(); let k = 0; while (G.draft.ix < G.draft.order.length) { assert(G.draft.order[G.draft.ix] === G.user, 'draft turn'); draftPick(G.draft.cls[0]); draftRun(); assert(k++ < 5, 'draft loop'); } toFAphase(); checkState('fa');
      UT().farm.slice().map(PL).sort(by(ovr)).forEach(p => { if (ovr(p) > 54 && UT().roster.length < 22) callUp(p.id); }); let e = newSeason(); if (e) { autoFix(); e = newSeason(); }
      assert(!e, 'newSeason stuck: ' + e); checkState('new'); for (const k in STAD) if (G.cash > 25) upgrade(k); if (G.cash > 10) hire(0);
    }
    console.log('  titles', UT().titles, 'HOF', G.hof.length, 'retired#', G.retired.length, 'players', Object.keys(G.players).length);
  }
  // swing feel model: a decent human on each difficulty
  G.diff = 1; for (let d = 0; d < 4; d++) { const D = DIFFS[d], c = { whiff: 0, foul: 0, HR: 0, HIT: 0, out: 0, xb: 0 }; let N = 6000; for (let i = 0; i < N; i++) { const m = i % 50 ? sample.m : (sample.m = newMatch(3, 5)); const b = batter(m), R = sweetR(m, b, D); const r = resolveSwing(gauss(0, 52), gauss(0, 7.5), gauss(0, 7.5), R, D.win, b.pow, b.hand); if (r.whiff) c.whiff++; else if (r.foul) c.foul++; else { const p = planPlay(m, r); const o = p.res || (chance(p.p) ? 'OUT' : 'HIT'); if (o === 'HR') c.HR++; else if (o === 'HIT' || o === 'ERR') { c.HIT++; if (p.bases > 1) c.xb++; } else c.out++; } m.bi[0] = (m.bi[0] + 1) % 9; } const ip = c.HR + c.HIT + c.out; console.log(D.n, 'R', sweetR(sample.m, batter(sample.m), D).toFixed(1), 'whiff%', (c.whiff / N * 100).toFixed(0), 'foul%', (c.foul / N * 100).toFixed(0), 'BABIP+HR', ((c.HR + c.HIT) / ip).toFixed(3), 'HR/BIP', (c.HR / ip).toFixed(3), 'XB', (c.xb / ip).toFixed(3)); }
  console.log('ALL CHECKS PASSED');
}
