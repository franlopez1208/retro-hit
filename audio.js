'use strict';
// Everything is synthesized: 8-bit blips, bat cracks, crowd noise, organ and a menu tune.
const SND = { ctx: null, on: true, music: true, crowdG: null, tune: null };
function sndInit() {
  if (SND.ctx) { if (SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try {
    const c = SND.ctx = new A(), m = SND.out = c.createGain(); m.gain.value = SND.on ? 0.8 : 0; const comp = c.createDynamicsCompressor(); m.connect(comp); comp.connect(c.destination);
    const n = SND.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = n; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.6; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 1500; const g = SND.crowdG = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(f2); f2.connect(g); g.connect(m); s.start(); c.resume().catch(() => {});
  } catch (e) { SND.ctx = null; }
}
function setMute(on) { SND.on = on; if (SND.ctx) SND.out.gain.setTargetAtTime(on ? 0.8 : 0, SND.ctx.currentTime, 0.02); }
const live = () => SND.ctx && SND.on && SND.ctx.state === 'running';
function tone(f, d = 0.08, o = {}) { if (!live()) return; const c = SND.ctx, t = c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(); s.type = o.w || 'square'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + d); const v = o.v || 0.09; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(g); g.connect(SND.out); s.start(t); s.stop(t + d + 0.02); }
function hiss(d, f, v, type = 'bandpass', q = 1, at = 0) { if (!live()) return; const c = SND.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = SND.noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(b); b.connect(g); g.connect(SND.out); s.start(t, Math.random()); s.stop(t + d + 0.02); }
const sfx = {
  tap() { tone(660, 0.045, { v: 0.05 }); }, ok() { tone(523, 0.06); tone(784, 0.09, { at: 0.06 }); }, bad() { tone(196, 0.1); tone(147, 0.16, { at: 0.09 }); }, cash() { [988, 1319].forEach((f, i) => tone(f, 0.1, { at: i * 0.07, v: 0.06 })); },
  bat(q) { hiss(0.05, 2600, 0.5 + q * 0.5, 'highpass', 0.7); hiss(0.12, 900 + q * 500, 0.7 * q + 0.25, 'bandpass', 1.4); tone(230 + q * 260, 0.09, { w: 'triangle', v: 0.25 + q * 0.3, to: 90 }); if (q > 0.8) { tone(1500, 0.05, { v: 0.09, to: 500 }); hiss(0.35, 300, 0.4, 'lowpass', 0.7); } },
  foul() { hiss(0.05, 3200, 0.35, 'highpass'); tone(700, 0.05, { w: 'triangle', v: 0.16, to: 300 }); }, whiff() { hiss(0.16, 1100, 0.3, 'bandpass', 2.5); }, mitt() { hiss(0.07, 420, 0.8, 'lowpass', 1); tone(120, 0.07, { w: 'triangle', v: 0.3, to: 60 }); }, throw_() { hiss(0.09, 1700, 0.12, 'bandpass', 2); },
  strike() { tone(330, 0.09, { v: 0.08 }); tone(247, 0.12, { at: 0.08, v: 0.08 }); }, ball() { tone(392, 0.06, { v: 0.05 }); }, k() { [440, 349, 262].forEach((f, i) => tone(f, 0.11, { at: i * 0.1 })); }, out() { tone(262, 0.08); tone(196, 0.14, { at: 0.08 }); },
  hit() { [523, 659, 784].forEach((f, i) => tone(f, 0.08, { at: i * 0.06 })); }, alert() { tone(1047, 0.06, { v: 0.12 }); tone(1319, 0.06, { at: 0.07, v: 0.12 }); }, item() { [300, 500, 420, 700].forEach((f, i) => tone(f, 0.07, { at: i * 0.05, w: 'sawtooth', v: 0.05 })); },
  hr() { [523, 523, 523, 698, 880, 784, 880, 1047].forEach((f, i) => tone(f, i === 7 ? 0.4 : 0.11, { at: 0.1 + i * 0.12, v: 0.09 })); [262, 349, 440].forEach((f, i) => tone(f, 0.24, { at: 0.1 + i * 0.36, w: 'triangle', v: 0.16 })); }, firework() { tone(400, 0.25, { to: 1600, v: 0.03 }); hiss(0.6, 700, 0.35, 'lowpass', 1, 0.25); },
  win() { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i > 5 ? 0.5 : 0.13, { at: i * 0.13, v: 0.1 })); }, lose() { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.22, { at: i * 0.2, v: 0.08 })); }, charge() { [392, 523, 659, 784, 0, 659, 784].forEach((f, i) => f && tone(f, i > 5 ? 0.35 : 0.1, { at: i * 0.115, v: 0.05, w: 'square' })); }
};
function crowdLevel(v, tc = 0.6) { if (SND.ctx && SND.crowdG) SND.crowdG.gain.setTargetAtTime(v, SND.ctx.currentTime, tc); }
function cheer(v = 0.5, d = 1.2) { if (!live()) return; const c = SND.ctx, g = SND.crowdG.gain, base = SND.base || 0.05; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(v, c.currentTime, 0.08); g.setTargetAtTime(base, c.currentTime + d, 0.7); }
const TUNE = { b: 'C C G G A A F G C C G G F F G G'.split(' '), m: 'E5 . G5 . C6 . B5 G5 A5 . . G5 E5 . . . F5 . A5 . C6 . A5 F5 G5 . . E5 D5 . . . E5 . G5 . C6 . D6 E6 D6 . C6 A5 G5 . . . F5 . A5 G5 F5 . E5 D5 C5 . E5 . C5 . . .'.split(' ') };
const NOTE = n => { const k = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n[0]]; return 440 * Math.pow(2, (k - 9 + (+(n[1] || 3) - 4) * 12) / 12); };
function music(on) { clearInterval(SND.tune); SND.tune = null; if (!on || !SND.music) return; let i = 0; SND.tune = setInterval(() => { if (!live()) return; const n = TUNE.m[i % 64]; if (n !== '.') tone(NOTE(n), 0.15, { v: 0.028 }); if (i % 2 === 0) { const b = TUNE.b[Math.floor(i / 4) % 16]; tone(NOTE(b + (i % 4 ? '3' : '2')), 0.13, { w: 'triangle', v: 0.07 }); } if (i % 4 === 2) hiss(0.03, 6000, 0.03, 'highpass'); i++; }, 135); }
