'use strict';
// ---------- helpers ----------
let rnd = Math.random;
function seedRng(s) { rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const gauss = (m = 0, s = 1) => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return m + (u - 3) * 1.414 * s; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const by = (f, d = -1) => (a, b) => (f(a) - f(b)) * d;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- fictional people ----------
const FIRST = 'Ace Alvin Amos Arlo Augie Beau Benny Boone Brick Buck Calvin Cedric Chet Cruz Dante Darnell Deke Desmond Dex Diego Dusty Eamon Eli Emeka Enzo Ezra Felix Finn Flip Gus Hank Hideo Hugo Ignacio Ike Isko Ivan Jax Jiro Jonah Judd Kai Kenji Kofi Lamar Leo Lonnie Luca Malik Marco Mateo Milo Moses Nico Obi Omar Otis Paco Percy Quinn Rafa Ramon Reggie Remy Rocco Rufus Sanjay Santi Silas Sonny Tavo Teddy Theo Tito Tobias Tomas Ty Uri Vance Vic Wade Walt Wes Xander Yuki Zane Zeke'.split(' ');
const LAST = 'Abernoth Adeyo Alcazar Amaro Applegarth Arakida Baptisto Barkwell Beaumarche Bixford Blackmoor Bonadero Brindle Bristlewood Buckhalter Cabrillon Calloway Carvalho Castellane Chukwu Clutterbuck Coldiron Copperfield Cordoza Crabshaw Dangerfeld Delacort Dimsdale Dovetail Drummock Dunleavey Eberstark Escarra Eversole Fairbairn Farnsworth Fujimaro Galindez Garrow Gibraltar Goodspeed Grimaldi Hackenbush Halvorsen Haverstraw Hightower Holloway Honeycutt Ibekwe Inagawa Ironside Jankowicz Jellison Jimenero Kapoorian Kettleman Kilgannon Kincannon Kowalczyn Larkspur Lightfoot Lindqvist Lombardez Lumberg Maddox Magpie Marchetti Marmaduke McGillan McTavern Mendolla Merriweather Moonglow Morikawa Mudd Nakamoro Nightingale Nwosu Oakenfold Ojeda-Cruz Okonjo Ollerton Osterberg Pacheko Peppercorn Pickering Ponderosa Quackenbush Quillfeather Quintanar Rainwater Redfern Ricochet Rosalez Rumbaugh Salvatierra Sasakawa Shackelton Silverthorn Skylark Slaughterbeck Snodgrass Sotorrio Starkweather Stonebreaker Sugarman Swiftwater Takemura Thackeray Thistlewood Thunderburk Tremonti Trujano Tumbleson Turnbuckle Umberland Underhill Valdorado Vanderhoof Velazco Villafuerte Wackerman Waddlesworth Wainscott Westbrook-Li Whippoorwill Wolfgram Wozniacki Yamashiro Yarborough Youngblood Zabriskie Zamboni-Ruiz Zapatero Zeigler'.split(' ');

// ---------- league (24 original clubs) ----------
const LEAGUES = ['Sunset', 'Moonlight'], DIVS = ['West', 'Central', 'East'];
const TEAM_DEFS = [ // city, name, abbr, primary, secondary, logo
  ['Neon Bay', 'Geckos', 'NEO', '#1f9e6e', '#ff7bd1', 'gecko'], ['Red Mesa', 'Scorpions', 'RMS', '#8e2430', '#f0a63c', 'scorpion'],
  ['Palmera', 'Waves', 'PAL', '#1565a8', '#8fe3f0', 'wave'], ['Goldcrest', 'Diggers', 'GLD', '#3b3b4a', '#f2c230', 'pick'],
  ['Prairie Falls', 'Twisters', 'PRF', '#4d5d74', '#c6e05a', 'twister'], ['Ironvale', 'Hammers', 'IRN', '#2c2f38', '#d8502f', 'hammer'],
  ['Millbrook', 'Owls', 'MBK', '#5a3b1e', '#f0d9a0', 'owl'], ['Dusty Forks', 'Cacti', 'DFK', '#b5562a', '#7fc36a', 'cactus'],
  ['Port Coral', 'Krakens', 'PCK', '#123c69', '#ff6f61', 'kraken'], ['Cape Ember', 'Flares', 'CEF', '#c43a16', '#ffd23f', 'flame'],
  ['Stormhaven', 'Anchors', 'STH', '#1c2951', '#cfd8e6', 'anchor'], ['Lakemoor', 'Herons', 'LKM', '#2b7a78', '#e8f1f2', 'heron'],
  ['Frostford', 'Yetis', 'FRO', '#3d7fc4', '#eaf6ff', 'yeti'], ['Silver Pines', 'Howlers', 'SVP', '#2f4538', '#b9c4cc', 'wolf'],
  ['Summit City', 'Rockets', 'SMT', '#7a2aa8', '#ffb52e', 'rocket'], ['Blackrock', 'Bolts', 'BLK', '#1a1a22', '#ffe14d', 'bolt'],
  ['Cedar Hollow', 'Stingers', 'CDH', '#d99a00', '#2a2118', 'bee'], ['Steel Harbor', 'Gears', 'SHG', '#55606e', '#ff8b3d', 'gear'],
  ['Big River', 'Catfish', 'BRC', '#1d5c4f', '#f5b971', 'fish'], ['Maple Ridge', 'Moose', 'MPR', '#7b1e1e', '#e9d8a6', 'moose'],
  ['Old Town', 'Crowns', 'OLD', '#432371', '#f6d55c', 'crown'], ['Gallows Hill', 'Ghosts', 'GAL', '#25323f', '#b5f2d8', 'ghost'],
  ['Brickton', 'Foxes', 'BRK', '#a63c1c', '#fff1dc', 'fox'], ['Pier City', 'Crabs', 'PIE', '#0f5e78', '#ff5a3c', 'crab']];
const USER_SLOT = 3;
const COLORS = ['#c8322b', '#e2602a', '#e9a41c', '#f2d43d', '#4d9e3a', '#1c6e4a', '#1f9e9e', '#3aa0e0', '#2352a8', '#1b2452', '#6b32a8', '#c23a86', '#ff8fc0', '#7a4a24', '#23242e', '#7d8794', '#cfd8e6', '#f7f1df'];
const LOGO_KEYS = ['cassette', 'star', 'bats', 'skull', 'joystick', 'diamond'];

// ---------- pitches: speed factor, break px (x flips by hand), lateness ----------
const PITCHES = {
  FB: { n: 'Fastball', s: 1.00, bx: 0, by: -5, late: 1.2, c: '#ff6a4d' },
  SI: { n: 'Sinker', s: 1.05, bx: -11, by: 14, late: 2.0, c: '#ffb03b' },
  CT: { n: 'Cutter', s: 1.06, bx: 15, by: 3, late: 2.8, c: '#ffe14d' },
  SL: { n: 'Slider', s: 1.16, bx: 25, by: 9, late: 2.4, c: '#6fe07a' },
  CH: { n: 'Changeup', s: 1.32, bx: -7, by: 14, late: 1.6, c: '#5ec8ff' },
  CB: { n: 'Curve', s: 1.38, bx: 9, by: 33, late: 1.7, c: '#c59bff' }
};

// ---------- difficulty ----------
const DIFFS = [
  { n: 'Rookie', d: 'Slow pitches, big sweet spot', fl: 1330, win: 170, r: 1.28, show: 0.02, brk: 0.55, late: 0.7, ring: 0, ai: -9, zone: 0.70, tap: 850, needle: 0.75, trade: 0.92 },
  { n: 'Pro', d: 'A fair fight', fl: 1100, win: 118, r: 1.04, show: 0.08, brk: 0.8, late: 0.9, ring: 0, ai: -2, zone: 0.66, tap: 680, needle: 0.95, trade: 1.0 },
  { n: 'All-Star', d: 'Faster, later break', fl: 930, win: 102, r: 0.96, show: 0.18, brk: 1.0, late: 1.15, ring: 0.2, ai: 4, zone: 0.63, tap: 560, needle: 1.15, trade: 1.07 },
  { n: 'Legend', d: 'Nasty stuff. No mercy.', fl: 800, win: 88, r: 0.86, show: 0.28, brk: 1.2, late: 1.4, ring: 0.45, ai: 10, zone: 0.60, tap: 470, needle: 1.35, trade: 1.15 }
];

const ITEMS = {
  vs: { n: 'Vodka Soda', cost: 0.3, up: 'Steadier under pressure', dn: 'Stacking 2+ makes timing and aim wobble' },
  ud: { n: 'Upper Decker', cost: 0.5, up: 'Pitches look slower for 2 innings', dn: 'Then a crash. Can spill into next game' },
  pen: { n: 'Penjamin', cost: 0.4, up: 'Errors and strikeouts never tilt them', dn: '-12 power and control all game' }
};
const COACH = { hit: ['Hitting Coach', 'Contact and power growth'], pit: ['Pitching Coach', 'Control and pitch growth'], fld: ['Field Coach', 'Better gloves and baserunning'], men: ['Mental Coach', 'Morale, calm under pressure'] };
const STAD = { seats: ['Seats', 'More fans in the park'], food: ['Food Court', 'More money per fan'], board: ['Big Scoreboard', 'Fans grow faster'], gym: ['Training Center', 'Faster player growth'], med: ['Medical Bay', 'Fewer, shorter injuries'] };
const STAD_COST = [3, 6, 10, 15, 22];
const POS_F = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SEASON_GAMES = 15, CAP = 100, DEADLINE = 11, INNINGS = 3;
