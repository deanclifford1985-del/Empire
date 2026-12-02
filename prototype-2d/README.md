# Forge & Fire — 2D balance prototype

A playable top-down HTML/Canvas prototype for testing the economy, construction, unit combat and champion identities before the Unreal build. It has no dependencies, no build step and works offline.

**Open `prototype-2d/index.html` in Chrome, Edge or Firefox** by double-clicking it; it runs from `file://`.

![gameplay](tests/screenshots/gameplay.png)

## Modes

| Tab | What it does |
|---|---|
| **Solo skirmish** | You play Rat King, Lancelot or any custom champion on the left or right against a basic AI that obeys the same rules, using a reproducible seed. Restart, pause, single-tick step and 1×/2×/4× speed are on the top bar. |
| **Sandbox** | Each side is human, AI or idle. You can start with resources, place any building (complete or as a site), spawn any unit (including the hostile and siege test units), add resources, delete things, force-complete builds and live-edit stats of whatever you select. Every override is logged and flagged as `sandbox_modified` in CSV and JSON exports. |
| **AI vs AI** | Runs headless batches over a seed range with mirrored and side-swapped matchups (plus custom `champA:champB` pairs) using the same simulation. You get aggregate tables and CSV/JSON downloads, and **Watch** replays any match. |
| **Balance & roster editor** | Edit match, champion, unit, building and upgrade settings, or create new entries from a template or a clone, then save or delete them. Reset restores the original roster, and you can load the baseline or test preset. Everything is validated before it is saved, saved settings persist in this browser, and JSON import/export is versioned (`schemaVersion: 1`). The **Provisional test settings** page lists every non-confirmed value with its rationale. |
| **Results & exports** | Session summary CSV, replayable match config (seed + exact config + recorded human inputs) and `balance.json`. You can also load a match config to replay it. |

## Controls (keyboard + mouse, Windows)

| Input | Action |
|---|---|
| **WASD** | Move your champion |
| **Right-click** | Gather a node, build or repair your structure, or walk to a point |
| **E / Space** | Work on the hovered target, otherwise the nearest thing in reach |
| **1 / 2 / Q** | Health Hammer (+1 HP per tower strike) / Attack Hammer (+1 ATK) / toggle |
| **3–9** | Choose a building, then left-click to place. **Shift+click** keeps placing, **R** rotates walls and **Esc** cancels |
| **U** | Upgrade the selected or first eligible building |
| **Left-click** | Inspect |
| **Enter** | Default Nexus spot at match start |
| **P** | Pause |
| **.** | Advance one tick |
| **[ / ]** | Change speed |
| **Shift+R** | Quick restart with the same settings and seed |
| **O / G** | Show routes / show ranges |
| **F** | Camera follow |
| **Wheel** | Zoom |
| **Middle-drag / arrow keys** | Pan |

## Layout

```
index.html          page shell + CSS
src/data.js         roster, match settings, baseline/test presets, field status, validation   (rules data)
src/path.js         seeded RNG, geometry, grid, flow fields, A*                               (rules)
src/sim.js          deterministic fixed-tick simulation; all actions are validated commands   (rules)
src/ai.js           data-driven AI using the same commands; headless runner                   (AI)
src/report.js       CSV, replayable match config, roster import/export
src/handoff.js      engine-neutral balance.json builder (schema, rules, scenarios)
src/render.js       Canvas 2D drawing only
src/ui.js           DOM, input, HUD, editor, batches
tests/run-tests.js      rules verification (node)        tests/browser-check.js  Playwright run of the real page
tools/batch.js          AI-vs-AI seeds → handoff/ai-results   tools/export-balance.js → handoff/balance.json
handoff/            balance.json, BALANCE_CHANGELOG.md, UNREAL_HANDOFF.md, empty_template.json, ai-results/
```

Rules, AI and data never touch the DOM or Canvas. Node loads the same files the browser does.

Commands:

- `node tests/run-tests.js`
- `node tests/browser-check.js` (needs Playwright + Chromium)
- `node tools/batch.js 12`
- `node tools/export-balance.js`

## Presets

- **baseline** keeps your confirmed mechanics and fills the gaps with provisional values.
- **test** is baseline plus six provisional changes that the AI sweeps earned. In particular, the tower interval goes from 1 s to 3 s, because baseline stalls in 72 of 72 AI matches.

The active config starts as **test**. See `handoff/BALANCE_CHANGELOG.md`.

## Suggested human playtest (about 45 min)

1. **Skirmish, seed 1, test preset, Rat King left vs Lancelot AI (balanced).**
   - Open with straw → Rat Hut → stone → a 15/15 tower → Giant Rat upgrade.
   - Note when your first tower completes and when you first damage the Nexus, then compare with the AI averages (first contact about 2:20, Nexus damage about 4:30).
2. **Same seed with Shift+R:** try an all-Attack-Hammer tower and a second hut instead of the upgrade. Does the hammer split feel like a real decision?
3. **Lancelot on the right vs Rat King AI**, to check side swap and the Lancelot identity. Does Shield matter? Is the 7 s Barracks interval too strong by hand? The AI result is knife-edge.
4. **Sandbox:** wall off your own bridge mouth, then the enemy's, with route overlay **O** on. Watch the breach. Then spawn a test siege unit near a tower and a wall.
5. **Baseline preset, one skirmish:** confirm the tower dominance you feel by hand matches the AI stall.
6. **Editor:**
   - Clone Lancelot, give it `spawn_interval_mult 0.8`, save and play one match.
   - Export, edit the JSON to break a reference, and import it to confirm it is rejected.
7. Download the session CSV from Results and send it back with your notes.
