# Retro Hit

A retro pixel-art baseball franchise game for iPhone. Plain HTML, CSS and JavaScript: no build step, no server, no paid services.

- Play: host the files anywhere static (GitHub Pages, branch `main`, folder `/`), open on a phone in landscape, Add to Home Screen.
- Saves live on the device. Settings has a backup and restore.
- After changing any file, bump `V` in `sw.js` so installed copies update.

| File | What it does |
| --- | --- |
| `data.js` | Names, teams, pitches, difficulty numbers |
| `match.js` | Rules engine: hitting, ball flight, runners, fast sim |
| `league.js` | Season, playoffs, trades, draft, contracts, aging, records |
| `game.js` | Live batting, pitching, fielding, derby |
| `art.js`, `audio.js`, `font.js` | All art, sound and lettering, made in code |
| `ui.js`, `style.css` | Menus |

Tests: `node tests/sim.js 12` (36 simulated seasons). With the folder served locally and Playwright installed: `tests/ui.js`, `tests/balance.js`, `tests/play.js`.
