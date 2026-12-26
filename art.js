'use strict';
// All art is drawn from code: original sprites, logos, portraits, stadiums.
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const shade = (c, k) => '#' + hex(c).map(v => Math.round(clamp(k < 0 ? v * (1 + k) : v + (255 - v) * k, 0, 255)).toString(16).padStart(2, '0')).join('');
const lum = c => { const [r, g, b] = hex(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
const ink = c => lum(c) > 0.55 ? '#1b1a2e' : '#fff6e0';

// ---------- bitmap text ----------
function textW(s, k = 1) { let w = 0; for (const c of String(s)) w += ((FONT[c] ? FONT[c][0] : 3) + 1) * k; return w - k; }
function text(g, s, x, y, col = '#fff6e0', k = 1, al = 0, sh) {
  s = String(s); x = Math.round(x - (al === 1 ? textW(s, k) / 2 : al === 2 ? textW(s, k) : 0)); y = Math.round(y);
  if (sh) { text(g, s, x + k, y + k, sh, k); } g.fillStyle = col;
  for (const c of s) { const f = FONT[c]; if (f) { for (let r = 0; r < 8; r++) for (let i = 0; i < f[0]; i++) if (f[r + 1] >> (f[0] - 1 - i) & 1) g.fillRect(x + i * k, y + r * k, k, k); x += (f[0] + 1) * k; } else x += 4 * k; }
}
function textOut(g, s, x, y, col, k, al, out = '#1b1a2e') { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [1, 2], [-1, 2]]) text(g, s, x + a * Math.ceil(k / 2), y + b * Math.ceil(k / 2), out, k, al); text(g, s, x, y, col, k, al); }

// ---------- raster primitives (no smoothing) ----------
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function disc(g, c, x, y, rx, ry = rx) { g.fillStyle = c; for (let j = -Math.ceil(ry); j <= ry; j++) { const t = 1 - (j * j) / ((ry + 0.3) * (ry + 0.3)); if (t <= 0) continue; const w = Math.round(rx * Math.sqrt(t)); g.fillRect(Math.round(x - w), Math.round(y + j), w * 2 + 1, 1); } }
function ring(g, c, x, y, r, dash = 0, ph = 0) { g.fillStyle = c; const n = Math.max(12, Math.ceil(r * 7)); for (let i = 0; i < n; i++) { if (dash && Math.floor((i / n * 24 + ph)) % 2) continue; const a = i / n * 6.2832; g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); } }
function limb(g, c, x0, y0, x1, y1, w0, w1 = w0) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) + 1; for (let i = 0; i <= n; i++) { const t = i / n, w = lerp(w0, w1, t); disc(g, c, lerp(x0, x1, t), lerp(y0, y1, t), w / 2); } }
function poly(g, c, pts) { g.fillStyle = c; const ys = pts.map(p => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) g.fillRect(Math.round(xs[i]), y, Math.max(1, Math.round(xs[i + 1]) - Math.round(xs[i]) + 1), 1); } }
function outline(c, col = '#1b1a2e') { const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data, w = c.width, h = c.height, [r, gg, b] = hex(col), src = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) src[i] = a[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (src[i]) continue; if ((x && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y && src[i - w]) || (y < h - 1 && src[i + w])) { a[i * 4] = r; a[i * 4 + 1] = gg; a[i * 4 + 2] = b; a[i * 4 + 3] = 255; } } g.putImageData(d, 0, 0); return c; }
function flip(c) { const o = mk(c.width, c.height), g = o.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return o; }
const cache = new Map(); const memo = (k, f) => { let v = cache.get(k); if (!v) { if (cache.size > 900) cache.clear(); v = f(); cache.set(k, v); } return v; };

// ---------- logos: x = team accent, o = white, k = dark, d = accent shade. 7-wide rows are mirrored ----------
const ICON = {
  gecko: ['...xx..', '..xxxx.', '..xkxx.', '..xxxxx', 'x..xxxx', 'xx..xxx', '.xxxxxx', '....xxd', '....xxd', '.xxxxxx', 'xx..xxx', 'x...xxx', '.....xx', '......x'],
  scorpion: ['.xx....', 'xxx..xx', 'xx..xxx', 'xx..x..', '.xx....', '..xxxxx', '....xkx', 'x.xxxxx', '.x..xxd', 'x.xxxxx', '.x...xd', 'x..xxxx', '.....xd', '......x'],
  wave: ['..............', '.....xxxxx....', '...xxxxxxxx...', '..xxxoo..xxx..', '..xxo.....xx..', '.xxx......xx..', '.xxx.....xx...', 'xxxx..........', 'xxxxx.......xx', 'xxxxxxx..xxxxx', 'xxoxxxxxxxxoxx', 'dxxoxxxxxxoxxd', '.ddxxooooxxdd.', '...dddddddd...'],
  pick: ['....xxxxxx....', '..xxxxxxxxxx..', '.xxd..kk..dxx.', 'xxd...kk...dxx', 'xd....oo....dx', 'x.....oo.....x', '......oo......', '......oo......', '......oo......', '......oo......', '......oo......', '......oo......', '.....koo......', '.....kkk......'],
  twister: ['xxxxxxxxxxxxx.', '.xxxxxxxxxxxxx', '..dddddddddd..', '.xxxxxxxxxx...', '..xxxxxxxxx...', '...ddddddd....', '..xxxxxxx.....', '...xxxxxx.....', '....dddd......', '...xxxxx......', '....xxxx......', '.....dd.......', '.....xxx......', '......x.......'],
  hammer: ['..xxxxxxxx....', '.xxxxxxxxxxx..', '.xxxxxxxxxxxx.', '.xddddddddxxx.', '..dddddddd.dx.', '.....oo.......', '.....oo.......', '.....oo.......', '.....oo.......', '.....oo.......', '.....oo.......', '.....oo.......', '.....kk.......', '.....kk.......'],
  owl: ['x......', 'xxx...x', 'xxxxxxx', 'xxoooxx', 'xookkox', 'xookkox', 'xxoooxk', '.xxxxkk', '.xxxxxk', '.xxdxxd', '.xxxdxx', '..xxxxd', '..xxxxx', '...kk..'],
  cactus: ['.....xx', '....xxx', '....xxd', 'xx..xxx', 'xx..xdx', 'xx..xxx', 'xxx.xxd', '.xxxxxx', '..xxxdx', '....xxx', '....xxd', '....xdx', '....xxx', '..ddddd'],
  kraken: ['....xxx', '...xxxx', '..xxxxx', '..xxxxx', '..xkkxx', '..xokxx', '..xxxxx', '...xxxx', '.x.xxxx', 'xx.xx.x', 'x..x..x', 'x.xx.xx', 'xxx..x.', '....xx.'],
  flame: ['......x.......', '......xx......', '.....xxx......', '....xxxxx..x..', '...xxxxxx.xx..', '.x.xxxxxxxxx..', '.xxxxxxxxxxxx.', '.xxxxxoxxxxxx.', 'xxxxxooxxxxxx.', 'xxxxxoooxxxxx.', 'xxxxooooxxxx..', '.xxxoooooxxx..', '..xxxoooxxx...', '....xxxxx.....'],
  anchor: ['.....xx', '....xxx', '....xx.', '....xxx', '.....xx', '..xxxxx', '..xxxxx', '.....xx', '.....xx', 'x....xx', 'xx...xx', 'xxx..xx', '.xxxxxx', '...xxxx'],
  heron: ['....xxxx......', '...xxkxxkkkkk.', '...xxxxx......', '....xxx.......', '.....xxx......', '......xxx.....', '.....xxxxxx...', '....xxxxxxxxx.', '....xxdddxxxxx', '.....xxxxxxx..', '......xxxx....', '......k..k....', '......k..k....', '.....kk.kk....'],
  yeti: ['...xxxx', '..xxxxx', '.xxxxxx', '.xxdddd', 'xxddddd', 'xxdkkdd', 'xxdkodd', 'xxddddd', 'xxddddk', 'xxxdkkk', '.xxdoko', '.xxxkkk', '..xxxxx', '...xx.x'],
  wolf: ['xx.....', 'xxx....', 'xxxx..x', 'xdxxxxx', 'xxxxxxx', '.xxxxxx', '.xkkxxx', '.xxokxx', '..xxxxx', '..xxooo', '...xooo', '...xook', '....ook', '.....oo'],
  rocket: ['......x', '.....xx', '....xxx', '....xxx', '....xoo', '....xok', '....xoo', '....xxx', '...xxxx', '..xxxxx', '..xx.xx', '.....kk', '....ooo', '.....oo'],
  bolt: ['......xxxxxx..', '.....xxxxxx...', '....xxxxxx....', '....xxxxx.....', '...xxxxx......', '...xxxxxxxxx..', '..xxxxxxxxx...', '..ddddxxxx....', '.....xxxx.....', '.....xxx......', '....xxx.......', '....xx........', '...xx.........', '...x..........'],
  bee: ['..k....', '...k...', '....kkk', '.oo.kkk', 'oooo.kk', 'ooooxxx', '.oookkk', '..ooxxx', '....kkk', '....xxx', '....kkk', '.....xx', '......k', '......k'],
  gear: ['....x.x', '..x.xxx', '.xxxxxx', '..xxxxx', '.xxxxkk', 'xxxxkkk', '.xxkkkk', 'xxxkkkk', '.xxxkkk', '..xxxkk', '.xxxxxx', '..xxxxx', '..x.xxx', '....x.x'],
  fish: ['..............', '.......xx.....', '......xxxx....', 'x...xxxxxxx...', 'xx.xxxxxxxxx..', 'xxxxxxxxxkoxx.', '.xxxxdxxxxxxxx', '.xxxdxxxxxxkk.', 'xxxxxdxxxxxxk.', 'xx.xxxxxxxx.k.', 'x...xxxxxx.k..', '......dd......', '.......dd.....', '..............'],
  moose: ['x.x....', 'x.x.x..', 'xxxxx..', '.xxxxx.', '..xxxxd', '....ddd', '..ddddd', '....dkd', '....ddd', '....ddd', '...dddd', '...dkdd', '...dddd', '....ddd'],
  crown: ['.......', 'x.....o', 'xx....x', 'xx...xx', 'xxx..xx', 'xxxx.xx', 'xxxxxxx', 'xxxxxxx', 'xxxxxxo', 'xxoxxoo', 'xxxxxxo', 'xxxxxxx', 'ddddddd', 'ddddddd'],
  ghost: ['....xxx', '..xxxxx', '.xxxxxx', '.xxxxxx', '.xkkkxx', '.xkkkxx', '.xxkkxx', '.xxxxxk', '.xxxxxk', '.xxxxxx', '.xxxxxx', '.xxxxxx', '.xx.xxx', '.x...xx'],
  fox: ['x......', 'xx.....', 'xkx...x', 'xkxxxxx', 'xxxxxxx', 'xxxxxxx', 'xxkkxxx', 'oxxkxxx', 'ooxxxxx', '.oooxxx', '..oooxx', '...ooxx', '....ook', '.....ok'],
  crab: ['.xx....', 'xx.x...', 'xx.xx..', 'xxxx..k', '.xx...x', '..x.xxx', '..xxxxx', '...xxxx', 'xxxxxdx', '...xxxx', '.xxxxxd', 'x...xxx', '..xx...', '.x.....'],
  cassette: ['..............', 'xxxxxxxxxxxxxx', 'xoooooooooooox', 'xokkokokkkokox', 'xooooooooooook'.slice(0, 13) + 'x', 'xxxxxxxxxxxxxx', 'xxkkkkkkkkkkxx', 'xkookkkkkkookx', 'xkokkkddkkkokx', 'xkookkkkkkookx', 'xxkkkkkkkkkkxx', 'xxxxxxxxxxxxxx', 'xxxdddddddxxxx', '..............'],
  star: ['......x', '......x', '.....xx', '.....xx', 'xxxxxxx', '.xxxxxx', '..xxxxx', '...xxxx', '...xxxx', '..xxxxx', '..xxxxx', '.xxxx..', '.xx....', '.......'],
  bats: ['xx..........xx', 'xxx........xxx', 'xxxx......xxxx', '.xxxx....xxxx.', '..xxxx..xxxx..', '...xxxoooxx...', '....xookoo....', '....ookook....', '....xookoo....', '...xx.ooxxx...', '..xx.....xx...', '.xx.......xx..', 'dd.........dd.', 'd...........d.'],
  skull: ['...oooo', '..ooooo', '.oooooo', '.oooooo', '.okkkoo', '.okkkoo', '.okkooo', '..oooko', '...oooo', '....oko', '....oko', 'xx.....', '.xxxx..', '...xxxx'],
  joystick: ['.....xx', '....xxx', '....xox', '....xxx', '.....xx', '......o', '......o', '......o', '.....oo', '..kkkkk', '.kkkkkk', 'kkxkkkk', 'kkkkkkk', 'ddddddd'],
  diamond: ['.......', '......o', '.....xx', '....xxx', '...xxxx', '..xxxx.', '.xxxx..', 'oxxxk..', '.xxxx..', '..xxxx.', '...xxxx', '....xxx', '.....xx', '......o']
};
function icon(key, c2, k = 1, base) { return memo('ic' + key + c2 + k + base, () => { const rows = ICON[key] || ICON.star, c = mk(16 * k, 16 * k), g = c.getContext('2d'); let ac = c2; const col = { x: ac, o: '#fffdf2', k: '#1b1a2e', d: shade(ac, -0.32) };
  rows.forEach((r, y) => { const s = r.length <= 7 ? r + [...r].reverse().join('') : r; [...s].forEach((ch, x) => { if (col[ch]) { g.fillStyle = col[ch]; g.fillRect((x + 1) * k, (y + 1) * k, k, k); } }); }); return outline(c, lum(base || '#000000') < 0.13 ? '#3a3a55' : '#1b1a2e'); }); }
function logo(t, k = 1) { return memo('lg' + t.logo + t.c1 + t.c2 + k, () => { const c = mk(24 * k, 24 * k), g = c.getContext('2d'), s = (['shield', 'disc', 'dia'])[(t.logo.length + t.logo.charCodeAt(1)) % 3], q = (col, i) => { g.fillStyle = col; for (let y = i; y < 24 - i; y++) { let w; if (s === 'disc') w = Math.sqrt(Math.max(0, (12 - i) ** 2 - (y - 11.5) ** 2)); else if (s === 'shield') w = y < 15 ? 11 - i : (11 - i) * Math.sqrt(Math.max(0, 1 - ((y - 14) / (10 - i)) ** 2)); else w = Math.min(11.5 - i, (y < 12 ? y : 23 - y) * 1.0 + 6 - i); w = Math.round(w); if (w > 0) g.fillRect((12 - w) * k, y * k, w * 2 * k, k); } };
  q('#1b1a2e', 0); q(t.c2, 1); q(t.c1, 2); g.drawImage(icon(t.logo, Math.abs(lum(t.c1) - lum(t.c2)) < 0.12 ? shade(t.c2, 0.5) : t.c2, k, t.c1), 4 * k, 4 * k); return c; }); }

// ---------- people ----------
const SKIN = ['#f6cfa5', '#eab98a', '#d39a68', '#b47a4a', '#8a5a34', '#61402a'], HAIR = ['#2a1d1a', '#4a2c18', '#7a4a22', '#b98236', '#d8c07a', '#a33d1c', '#8b8b94'];
const lk = p => { const s = p.look; return { skin: SKIN[s % 6], hair: HAIR[p.age > 36 ? 6 : Math.floor(s / 7) % 6], beard: Math.floor(s / 50) % 5, eye: Math.floor(s / 300) % 3, black: Math.floor(s / 900) % 3 === 0, brow: Math.floor(s / 2700) % 2, hs: Math.floor(s / 5400) % 3 }; };
function face(p, t, k = 2) { const c1 = t ? t.c1 : '#5a5a6a', c2 = t ? t.c2 : '#cfcfd8'; return memo('f' + p.look + (p.age > 36) + c1 + c2 + k, () => { const c = mk(26, 26), g = c.getContext('2d'), L = lk(p), d = shade(L.skin, -0.18);
  R(g, c1, 4, 21, 18, 5); R(g, shade(c1, -0.25), 4, 24, 18, 2); R(g, c2, 11, 21, 4, 5); R(g, d, 10, 19, 6, 3); // body + neck
  R(g, L.skin, 7, 8, 12, 12); R(g, L.skin, 6, 11, 14, 5); R(g, d, 7, 18, 12, 2); R(g, L.hair, 6, 8, 1, L.hs * 2 + 3); R(g, L.hair, 19, 8, 1, L.hs * 2 + 3); if (L.hs === 2) { R(g, L.hair, 5, 9, 1, 8); R(g, L.hair, 20, 9, 1, 8); }
  R(g, c1, 6, 3, 14, 6); R(g, c1, 8, 2, 10, 1); R(g, shade(c1, 0.2), 8, 3, 5, 2); R(g, c2, 11, 4, 4, 3); R(g, shade(c1, -0.35), 5, 9, 16, 2); // cap
  const e = '#1b1a2e'; R(g, '#fff', 9, 12, 3, 2); R(g, '#fff', 14, 12, 3, 2); R(g, e, 10 + L.eye % 2, 12, 1, 2); R(g, e, 15 + L.eye % 2, 12, 1, 2); if (L.brow) { R(g, L.hair, 9, 11, 3, 1); R(g, L.hair, 14, 11, 3, 1); } if (L.black) { R(g, e, 9, 14, 3, 1); R(g, e, 14, 14, 3, 1); }
  R(g, d, 12, 14, 2, 2); R(g, '#8c3b32', 11, 17, 4, 1); if (L.beard === 1) R(g, L.hair, 10, 16, 6, 1); if (L.beard === 2) { R(g, L.hair, 7, 16, 2, 4); R(g, L.hair, 17, 16, 2, 4); R(g, L.hair, 8, 18, 10, 2); R(g, L.hair, 10, 16, 6, 1); } if (L.beard === 3) R(g, L.hair, 11, 18, 4, 2);
  outline(c); const o = mk(26 * k, 26 * k), q = o.getContext('2d'); q.imageSmoothingEnabled = false; q.drawImage(c, 0, 0, 26 * k, 26 * k); return o; }); }

// Batter seen from behind the plate. Drawn as a right-handed hitter (stands left of plate), flipped for lefties.
const BPOSE = {
  set: { hip: [46, 92], sh: [44, 60], hd: [52, 34], kb: [34, 114], kf: [60, 113], fb: [30, 140], ff: [66, 140], hn: [30, 50], bt: [14, 4] },
  set2: { hip: [46, 93], sh: [44, 61], hd: [52, 35], kb: [34, 115], kf: [60, 114], fb: [30, 140], ff: [66, 140], hn: [29, 51], bt: [18, 4] },
  load: { hip: [43, 92], sh: [41, 60], hd: [50, 35], kb: [33, 115], kf: [62, 106], fb: [30, 140], ff: [66, 130], hn: [23, 51], bt: [6, 8] },
  s1: { hip: [49, 92], sh: [48, 61], hd: [54, 36], kb: [38, 114], kf: [66, 114], fb: [32, 140], ff: [74, 140], hn: [48, 74], bt: [10, 68] },
  s2: { hip: [52, 92], sh: [52, 61], hd: [55, 37], kb: [42, 114], kf: [68, 113], fb: [34, 138], ff: [76, 140], hn: [78, 76], bt: [126, 80] },
  s3: { hip: [53, 91], sh: [53, 60], hd: [56, 36], kb: [44, 113], kf: [68, 114], fb: [36, 137], ff: [76, 140], hn: [84, 56], bt: [116, 24] },
  s4: { hip: [53, 91], sh: [53, 60], hd: [57, 35], kb: [45, 113], kf: [67, 114], fb: [38, 137], ff: [75, 140], hn: [60, 44], bt: [20, 30] },
  out: { hip: [48, 92], sh: [50, 64], hd: [54, 42], kb: [38, 115], kf: [60, 115], fb: [34, 140], ff: [66, 140], hn: [66, 88], bt: [86, 126] }
};
function batterSprite(pose, t, p, home) { const L = lk(p), key = 'b' + pose + t.c1 + t.c2 + L.skin + home + p.num + p.hand; return memo(key, () => {
  const c = mk(134, 148), g = c.getContext('2d'), P = BPOSE[pose], J = home ? '#f4efe0' : t.c1, Jd = shade(J, -0.17), pan = home ? '#f4efe0' : '#c9ccd4', pd = shade(pan, -0.2), sl = home ? t.c1 : t.c2, sk = L.skin, sd = shade(sk, -0.2), sh = '#23222f';
  const bat = () => { const [x, y] = P.hn, [u, v] = P.bt; limb(g, '#7a4a24', x, y, lerp(x, u, 0.3), lerp(y, v, 0.3), 3, 3); limb(g, '#d99a52', lerp(x, u, 0.3), lerp(y, v, 0.3), u, v, 4, 7); limb(g, '#f0c27c', lerp(x, u, 0.5) - 1, lerp(y, v, 0.5) - 1, u - 1, v - 1, 1, 2); };
  const leg = (h, k, f, a) => { limb(g, a ? pd : pan, h[0], h[1], k[0], k[1], 17, 13); limb(g, a ? pd : pan, k[0], k[1], lerp(k[0], f[0], 0.45), lerp(k[1], f[1], 0.45), 13, 11); limb(g, a ? shade(t.c1, -0.2) : t.c1, lerp(k[0], f[0], 0.5), lerp(k[1], f[1], 0.5), f[0], f[1] - 3, 9, 8); limb(g, sh, f[0] - 1, f[1] + 1, f[0] + 9, f[1] + 1, 7, 6); };
  const arm = (dx, a) => { const s = [P.sh[0] + dx, P.sh[1] + 1], h = P.hn, e = [(s[0] + h[0]) / 2 + (h[0] < s[0] ? 3 : 0), (s[1] + h[1]) / 2 + 9]; limb(g, a ? shade(sl, -0.2) : sl, s[0], s[1], e[0], e[1], 12, 10); limb(g, a ? sd : sk, e[0], e[1], h[0], h[1], 8, 7); disc(g, a ? shade(t.c2, -0.3) : t.c2, h[0], h[1], 5); };
  if (pose !== 's4' && pose !== 'set' && pose !== 'set2' && pose !== 'load') { /* bat in front */ } else bat();
  leg([P.hip[0] + 5, P.hip[1]], P.kf, P.ff, 1); arm(9, 1); leg([P.hip[0] - 4, P.hip[1]], P.kb, P.fb, 0);
  limb(g, Jd, P.sh[0] + 3, P.sh[1] + 2, P.hip[0] + 3, P.hip[1] - 4, 30, 24); limb(g, J, P.sh[0], P.sh[1] + 2, P.hip[0], P.hip[1] - 4, 30, 23); limb(g, sh, P.hip[0] - 9, P.hip[1] - 1, P.hip[0] + 11, P.hip[1] - 1, 3); // torso + belt
  { const n = String(p.num), col = home ? t.c1 : t.c2, w = textW(n, 2), x = Math.round(P.sh[0] - w / 2 - 2), y = P.sh[1] + 13; if (p.hand === 'L') { const q = mk(w + 2, 18), h = q.getContext('2d'); text(h, n, 0, 0, col, 2); g.drawImage(flip(q), x - 2, y); } else text(g, n, x, y, col, 2); }
  limb(g, sd, P.sh[0] + 2, P.sh[1] - 12, P.hd[0], P.hd[1] + 8, 10);
  disc(g, sk, P.hd[0] + 3, P.hd[1] + 4, 13, 13); R(g, sd, P.hd[0] + 4, P.hd[1] + 12, 9, 3); // face
  disc(g, t.c1, P.hd[0] - 1, P.hd[1] - 2, 16, 14); poly(g, sk, [[P.hd[0] + 6, P.hd[1] + 2], [P.hd[0] + 17, P.hd[1] + 2], [P.hd[0] + 15, P.hd[1] + 13], [P.hd[0] + 6, P.hd[1] + 13]]); R(g, shade(t.c1, -0.3), P.hd[0] + 6, P.hd[1] - 1, 18, 4); disc(g, shade(t.c1, -0.25), P.hd[0] - 1, P.hd[1] + 6, 6, 8); disc(g, shade(t.c1, 0.3), P.hd[0] - 5, P.hd[1] - 9, 5, 3); R(g, sh, P.hd[0] + 12, P.hd[1] + 5, 3, 3);
  arm(-6, 0); if (['s1', 's2', 's3', 'out'].includes(pose)) { bat(); disc(g, t.c2, P.hn[0], P.hn[1], 5); }
  outline(c); return p.hand === 'L' ? flip(c) : c; }); }

const PPOSE = {
  set: { fl: [22, 57], fr: [34, 57], kl: [23, 48], kr: [33, 48], hl: [28, 31], hr: [30, 31] }, lift: { fl: [24, 57], fr: [37, 45], kl: [24, 48], kr: [39, 38], hl: [30, 27], hr: [31, 28] },
  cock: { fl: [21, 56], fr: [42, 54], kl: [23, 48], kr: [38, 46], hl: [10, 22], hr: [42, 30] }, thr: { fl: [18, 53], fr: [40, 58], kl: [22, 48], kr: [38, 48], hl: [16, 10], hr: [38, 36] }, rel: { fl: [16, 51], fr: [38, 59], kl: [21, 48], kr: [37, 49], hl: [24, 8], hr: [36, 38] }, fol: { fl: [14, 50], fr: [37, 59], kl: [20, 48], kr: [36, 50], hl: [36, 44], hr: [38, 36] }
};
function pitcherSprite(pose, t, p, home) { const L = lk(p); return memo('p' + pose + t.c1 + t.c2 + L.skin + L.hair + home + p.hand, () => { const c = mk(58, 62), g = c.getContext('2d'), P = PPOSE[pose], J = home ? '#f4efe0' : t.c1, pan = home ? '#f4efe0' : '#c9ccd4', sl = home ? t.c1 : t.c2, y = pose === 'fol' ? 3 : pose === 'rel' ? 1 : 0;
  const leg = (k, f, h, a) => { limb(g, a ? shade(pan, -0.18) : pan, h, 38 + y, k[0], k[1], 8, 7); limb(g, t.c1, k[0], k[1], f[0], f[1] - 2, 5, 5); R(g, '#23222f', f[0] - 3, f[1] - 2, 6, 3); }, arm = (s, h, sk) => { const e = [(s[0] + h[0]) / 2, (s[1] + h[1]) / 2 + 2]; limb(g, sl, s[0], s[1], e[0], e[1], 6, 5); limb(g, sk, e[0], e[1], h[0], h[1], 4, 4); };
  leg(P.kl, P.fl, 26, 1); leg(P.kr, P.fr, 31, 0); limb(g, J, 28, 25 + y, 28, 35 + y, 16, 13); R(g, sl, 27, 20 + y, 3, 6); R(g, '#23222f', 22, 38 + y, 13, 2);
  arm([35, 24 + y], P.hr, L.skin); disc(g, '#8a4f28', P.hr[0], P.hr[1], 4); disc(g, L.skin, 28, 13 + y, 7, 7); R(g, t.c1, 21, 5 + y, 15, 6); R(g, shade(t.c1, -0.35), 20, 10 + y, 17, 2); R(g, t.c2, 27, 6 + y, 3, 3); R(g, '#1b1a2e', 25, 14 + y, 2, 2); R(g, '#1b1a2e', 30, 14 + y, 2, 2);
  arm([21, 24 + y], P.hl, L.skin); if (pose === 'cock' || pose === 'thr' || pose === 'rel') disc(g, '#fff', P.hl[0], P.hl[1] - 2, 2); outline(c); return p.hand === 'L' ? flip(c) : c; }); }
const RELX = { R: -6, L: 6 };

// ---------- small field sprites ----------
const SM = {
  stand: ['..CCCC.....', '.CCCCCCC...', '..SSKSK....', '..SSSSS....', '..JJJJJ....', '.JJJJJJJ...', '.LJJJJJLG..', '.S.JJJ.SG..', '..PPPPP....', '..PP.PP....', '..HH.HH....', '..KK.KK....'],
  r1: ['...CCCC....', '..CCCCCCC..', '...SSKSK...', '...SSSSS...', '..JJJJJ....', '.LJJJJJLS..', 'S.JJJJJ....', '...PPPPP...', '..PPPPPPP..', '.HH....HH..', 'KH.....KK..', '...........'],
  r2: ['...CCCC....', '..CCCCCCC..', '...SSKSK...', '...SSSSS...', '..JJJJJ....', '..LJJJJ....', '..SJJJL....', '...PPPS....', '...PPPP....', '...HHPP....', '..KK.HH....', '.....KK....'],
  thr: ['...CCCC.S..', '..CCCCCCLL.', '...SSKSKL..', '...SSSSJ...', '..JJJJJJ...', '.LJJJJJ....', 'GG.JJJJ....', 'GG.PPPPP...', '..PPP.PPP..', '..HH...HH..', '.KK....KK..', '...........'],
  dive: ['...........', '...........', '...........', '...........', '...........', '.......CCC.', '......CCCCC', '.JJJJJJSSKS', 'PPJJJJJSLLG', 'PPPJJJ..SSG', 'HH..PP.....', 'KK..HK.....']
};
function small(k, t, sk, home, helmet) { return memo('s' + k + t.c1 + t.c2 + sk + home, () => { const c = mk(13, 14), g = c.getContext('2d'), J = home ? '#f4efe0' : t.c1, m = { C: t.c1, S: sk, K: '#1b1a2e', J, L: home ? t.c1 : t.c2, P: home ? '#f4efe0' : '#c9ccd4', H: t.c1, G: '#8a4f28' }; SM[k].forEach((r, y) => [...r].forEach((ch, x) => { if (m[ch]) { g.fillStyle = m[ch]; g.fillRect(x + 1, y + 1, 1, 1); } })); return outline(c); }); }

// ---------- stadium: behind-the-plate view ----------
const CROWD = ['#e8c39a', '#c98f5e', '#8a5a34', '#f4efe0', '#d8d8e0', '#e2533a', '#3aa0e0', '#f2d43d', '#4d9e3a'];
function crowd(g, x, y, w, h, fill, cols, seed, f) { let s = seed * 9973 + 7; const nx = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; R(g, '#2b2a45', x, y, w, h); for (let j = 0; j < h; j += 5) { R(g, '#3a3960', x, y + j + 4, w, 1); for (let i = 0; i < w; i += 5) { const a = nx(), b = nx(), d = nx(), up = nx(); if (a > fill) continue; const o = up > 0.62 ? f : 0, c = cols[Math.floor(b * cols.length)]; R(g, CROWD[Math.floor(d * 3)], x + i + 1, y + j - o, 2, 2); R(g, c, x + i, y + j + 2 - o, 4, 3); if (up > 0.9 && f) R(g, CROWD[Math.floor(d * 3)], x + i + (b > 0.5 ? 4 : -1), y + j - 2, 1, 3); } } }
function skyline(g, W, h, night) { const sky = night ? ['#141437', '#1d1c4a', '#2c2660', '#473074', '#6d3f7e'] : ['#3f8fd6', '#5aa6e4', '#7dbdec', '#a5d4f2', '#cfe8f4']; sky.forEach((c, i) => { R(g, c, 0, h * i / 5, W, h / 5 + 1); if (i) for (let x = 0; x < W; x += 2) R(g, sky[i - 1], x + i % 2, h * i / 5, 1, 1); });
  if (night) for (let i = 0; i < 40; i++) R(g, '#fff6e0', (i * 97) % W, (i * 53) % (h * 0.6), 1, 1); let x = 0, i = 0; while (x < W) { const w = 14 + (i * 7) % 17, H = 8 + (i * 13) % 20; R(g, night ? '#241f48' : '#7fa9c9', x, h - H, w, H); for (let y = h - H + 3; y < h - 2; y += 4) for (let q = x + 2; q < x + w - 2; q += 4) if ((q * y + i) % 3 === 0) R(g, night ? '#f2c25a' : '#a9cbe0', q, y, 2, 2); x += w + 1; i++; } }
function batBG(W, H, o, f) { return memo(['bb', W, H, o.id, o.fill, o.night, o.c1, o.c2, f].join('|'), () => { const c = mk(W, H), g = c.getContext('2d'), cx = W >> 1, hz = 62;
  skyline(g, W, 26, o.night); const cols = [o.c1, o.c1, o.c2, '#f4efe0', '#d8d8e0', '#e2a03a']; crowd(g, 0, 20, W, 28, o.fill, cols, 3, f);
  [[W * 0.1], [W * 0.9]].forEach(([x]) => { R(g, '#4c4b66', x - 1, 2, 3, 20); R(g, '#33324d', x - 13, 0, 27, 8); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) R(g, o.night ? '#fffbd0' : '#d9dde6', x - 11 + i * 5, 1 + j * 3, 3, 2); });
  // wall + ads
  R(g, shade(o.c1, -0.35), 0, 46, W, 16); R(g, shade(o.c1, -0.1), 0, 46, W, 2); R(g, '#f2d43d', 0, 45, W, 1); ['FIZZ KING', 'RETRO HIT', 'PIXEL TACOS', 'BIG AL TIRES'].forEach((s, i) => { const x = W * (0.13 + i * 0.247); if (Math.abs(x - cx) < 26) return; const w = textW(s) + 8; R(g, i % 2 ? '#f4efe0' : '#f2b63d', x - w / 2, 49, w, 11); text(g, s, x, 51, '#1b1a2e', 1, 1); });
  // grass with mow stripes (perspective bands)
  let y = hz, i = 0; while (y < H) { const h = 3 + i * 1.7; R(g, i % 2 ? '#3f9a45' : '#4bab4d', 0, y, W, h + 1); y += h; i++; } R(g, '#b9793f', 0, hz, W, 3); // warning track
  // infield dirt
  poly(g, '#c98a4b', [[cx - W * 0.62, 118], [cx - 64, 84], [cx + 64, 84], [cx + W * 0.62, 118], [cx + W * 0.62, 146], [cx - W * 0.62, 146]]); poly(g, '#46a34a', [[cx - 128, 146], [cx - 30, 92], [cx + 30, 92], [cx + 128, 146], [cx + 160, 170], [cx - 160, 170]]); poly(g, '#4bab4d', [[cx - 90, 132], [cx - 44, 106], [cx + 44, 106], [cx + 90, 132]]);
  R(g, '#fff', cx - 4, 85, 8, 3); disc(g, '#b9793f', cx, 101, 34, 8); disc(g, '#d99a5a', cx, 99, 28, 6); R(g, '#fff', cx - 5, 98, 10, 2); // mound
  disc(g, '#b9793f', cx, H + 14, 190, 62); disc(g, '#c98a4b', cx, H + 16, 180, 60); for (let k = 0; k < 90; k++) R(g, k % 2 ? '#b9793f' : '#d99a5a', cx - 170 + (k * 73) % 340, H - 40 + (k * 31) % 40, 2, 1);
  limb(g, '#fff6e0', cx - 26, H - 20, cx - W * 0.6, 106, 2, 1); limb(g, '#fff6e0', cx + 26, H - 20, cx + W * 0.6, 106, 2, 1);
  poly(g, '#fff', [[cx - 24, H - 22], [cx + 24, H - 22], [cx + 28, H - 13], [cx, H - 4], [cx - 28, H - 13]]); poly(g, '#dcdce6', [[cx - 28, H - 13], [cx + 28, H - 13], [cx, H - 3]]);
  return c; }); }

// ---------- stadium: high field view (feet -> px) ----------
const FX = 0.86, FY = 0.52, FPAD = 74;
function fieldBG(W, H, o, f, park) { return memo(['fb', W, H, o.id, o.fill, o.night, f].join('|'), () => { const TH = H + FPAD, c = mk(W, TH), g = c.getContext('2d'), cx = W / 2, by = TH - 26, X = x => cx + x * FX, Y = y => by - y * FY; const cols = [o.c1, o.c1, o.c2, '#f4efe0', '#d8d8e0', '#e2a03a'];
  crowd(g, 0, 0, W, TH, o.fill, cols, 5, f); skyline(g, W, 22, o.night);
  const pts = (off, a0 = -45, a1 = 45) => { const r = []; for (let a = a0; a <= a1; a += 1.5) { const d = fence(park, a) + off, q = a * Math.PI / 180; r.push([X(Math.sin(q) * d), Y(Math.cos(q) * d)]); } return r; };
  const outer = pts(0), foulL = [[X(-300), Y(170)], [X(-120), Y(-14)], [X(-60), TH + 6], [X(60), TH + 6], [X(120), Y(-14)], [X(300), Y(170)]];
  // wall face
  poly(g, shade(o.c1, -0.45), [...outer.map(p => [p[0], p[1] - 9]), [X(300), Y(170) - 9], ...foulL.slice().reverse(), [X(-300), Y(170) - 9]]);
  for (const p of outer) R(g, '#f2d43d', p[0] - 3, p[1] - 10, 7, 1);
  poly(g, '#b9793f', [...outer, ...foulL.slice().reverse()]); poly(g, '#419b46', [...pts(-13), [X(275), Y(168)], [X(112), Y(-4)], [X(50), TH + 4], [X(-50), TH + 4], [X(-112), Y(-4)], [X(-275), Y(168)]]);
  for (let k = 0; k < 7; k += 2) { const a = pts(-14 - k * 30), b = pts(-14 - (k + 1) * 30).reverse(); poly(g, '#4aa94d', [...a, ...b]); }
  // infield
  const arc = []; for (let a = -48; a <= 48; a += 3) { const q = a * Math.PI / 180; arc.push([X(Math.sin(q) * 158 * 1.02), Y(58 + Math.cos(q) * 98 * 1.0)]); } poly(g, '#c98a4b', [...arc, [X(72), Y(58)], [X(0), Y(-14)], [X(-72), Y(58)]]);
  poly(g, '#4aa94d', [[X(0), Y(14)], [X(52), Y(64)], [X(0), Y(114)], [X(-52), Y(64)]]); disc(g, '#c98a4b', X(0), Y(0), 21, 12); disc(g, '#c98a4b', X(0), Y(60), 9, 5); R(g, '#fff', X(0) - 2, Y(60), 4, 1);
  for (const s of [-1, 1]) { const d = fence(park, 45 * s) * 0.7071; for (let t = 0; t <= 1; t += 0.002) R(g, '#fff6e0', X(s * d * t), Y(d * t), 1, 1); R(g, '#f2d43d', X(s * d), Y(d) - 26, 2, 27); }
  [[63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]].forEach(b => { R(g, '#1b1a2e', X(b[0]) - 3, Y(b[1]) - 2, 7, 4); R(g, '#fff', X(b[0]) - 2, Y(b[1]) - 2, 5, 3); });
  text(g, park[1], X(0), Y(park[1]) - 9, '#fff6e0', 1, 1); text(g, park[0], X(-park[0] * 0.6), Y(park[0] * 0.8) - 9, '#fff6e0', 1, 1); text(g, park[2], X(park[2] * 0.6), Y(park[2] * 0.8) - 9, '#fff6e0', 1, 1); return c; }); }

// ---------- title scene ----------
function titleArt(cv, t) { const g = cv.getContext('2d'), W = cv.width, H = cv.height, tm = { c1: '#d8432f', c2: '#f2c230' }, o = { id: 't', fill: 0.92, night: 1, c1: '#2a2f6b', c2: '#f2b63d' }; g.drawImage(batBG(W, H, o, Math.floor(t * 2.5) % 2), 0, 0);
  const cyc = t % 3.4, ps = cyc < 1.6 ? (Math.floor(t * 2) % 2 ? 'set' : 'set2') : cyc < 1.85 ? 'load' : cyc < 1.93 ? 's1' : cyc < 2.05 ? 's2' : cyc < 2.2 ? 's3' : cyc < 3 ? 's4' : 'set'; const pp = { look: 3, age: 25, num: 7, hand: 'R' }; const bx = Math.round(W * 0.2 - 50); g.drawImage(batterSprite(ps, tm, pp, 1), bx, H - 150); return cyc; }
function bigLogo(g, x, y, k) { const w = textW('RETRO', k), w2 = textW('HIT', k * 1.0 | 0); for (const [s, yy, col, hi] of [['RETRO', y, '#f2c230', '#fff1b0'], ['HIT', y + 9 * k, '#ff5a3c', '#ffb09a']]) { textOut(g, s, x, yy + k * 0.5, '#7a1f2a', k, 1); textOut(g, s, x, yy, col, k, 1); const c = mk(textW(s, k), Math.ceil(k * 2.4)), q = c.getContext('2d'); text(q, s, 0, 0, hi, k); g.drawImage(c, Math.round(x - textW(s, k) / 2), yy); } }
