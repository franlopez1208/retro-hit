// Headless: node tests/sim.js [seasons] -- simulates franchises and checks invariants
const fs = require('fs'), vm = require('vm'), path = require('path');
const store = {}; const ctx = { console, Math, JSON, Date, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } } }; vm.createContext(ctx);
const root = path.join(__dirname, '..');
vm.runInContext(['data.js', 'match.js', 'league.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8').replace("'use strict';", '')).join('\n') + '\n' + fs.readFileSync(path.join(__dirname, 'checks.js'), 'utf8') + `\nrunAll(${+process.argv[2] || 12});`, ctx, { filename: 'bundle.js' });
if (store['retrohit.save.v1']) console.log('save size KB', Math.round(store['retrohit.save.v1'].length / 1024));
