# Long Track Racing

A single-player stock-car racing roguelike for the browser. You are the crew
chief of the cream-and-red **No. 07** in a 500-lap Saturday-night race against
12 AI rivals on a floodlit, banked short oval. Cars drive themselves; you set
the pace and decide when to pit, pick free Crew Cards, and spend the Flags you
earn on parts, relics and crew upgrades. Every race starts from a stock car.

Vanilla HTML/CSS/JS, Canvas 2D, no build step, no backend, no external assets.

## Run it

```sh
cd long-track-racing
python3 -m http.server 8000
# open http://localhost:8000/        (or http://localhost:8000/?seed=12345)
```

Any static file server works (`npx serve`, etc.). The page needs to be served
over http(s); opening `index.html` from the file system also works in most
browsers because there are no module imports or fetches.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/style.css` | Screens, HUD, timing tower, pit stall modal, results |
| `js/config.js` | **Balance configuration** — every tunable number (car stats, pace modes, tire model, pit service times, caution odds, Flag payouts, shop prices, relic effects, AI personalities, playback speeds) |
| `js/sim.js` | Deterministic, DOM-free race simulation (runs in the browser and in Node) |
| `js/render.js` | 640×360 pixel-art renderer: track generated per pixel, pre-rotated car sprites |
| `js/ui.js` | UI controller: playback loop, HUD, tower, caution decision, pit shop, results |
| `tools/verify.js` | Headless verification of the race rules over full seeded races |
| `tools/balance.js` | Balance sweep of the scripted builds across seeds, with config overrides |
| `tools/ui-check.js` | Playwright run of a full race through the real UI + desktop/mobile layout checks |
| `tools/bots.js` | Scripted crew-chief bots (baseline, SHORT PIT, LONG RUN, TRACK POSITION, …) |

## How the race works

* **Track.** 785 m banked oval: two 160 m straights, two 74 m-radius turns,
  three racing lanes. Top speed matters on the straights, corner speed (grip)
  in the turns, acceleration on corner exits, pit exits and restarts. Higher
  grooves cover slightly more ground in the turns. Drafting needs a car ahead
  in the same lane within 30 m (more top speed, less fuel); following within
  14 m in a turn costs a little grip.
* **Simulation.** Fixed 1/30 s step. Pause, 1×, 4× and fast-forward (32×) all
  call the same `race.step()`, so every lap and line crossing is simulated at
  every speed. Seeded RNG for rival setups, the caution schedule and shop
  inventory: the same seed + the same decisions = the same race.
* **Flags.** Each lap number keeps its own crossing order. The 1st car to
  complete lap N earns 4 Flags, 2nd–3rd 3, 4th–8th 2, 9th–13th 1. Simultaneous
  crossings are ordered by interpolated crossing time. A crossing on pit road
  counts; driving through pit lane never awards anything by itself. Awards go
  to your **bank** at the line and move to **spendable** once, when you reach
  your stall.
* **Pit stops are automatic.** Call PIT THIS LAP (cancel any time before the
  commit line). The car drives to its stall, the crew fills the tank to its
  current capacity and fits four tires, and the car is released and merges on
  its own. `stop = 13 s transit + max(min service, (1 s + max(11 s tires,
  tank ÷ 2 gal/s)) × Pit Crew Drills − Quick Service cards)`. The quote depends
  on the tank size, not the fuel left, so a stock stop is always **25.0 s**
  entry to exit. The Flag shop opens at the stall when you can afford
  something (or from the PIT button while you are serviced); it pauses the
  race, and crew upgrades bought there apply from the next stop. The same
  service rules apply to every rival.
* **Crew Cards (free).** Pick one of three cards at your own lap 25, 50, 75 …
  and after every regular pit stop (shown after the merge, so the stop's time
  is already charged). A milestone reached on pit road joins the pit-stop
  offer. The race pauses while you choose; if you were fast-forwarding it
  resumes at 1×. Cards: Straight-Line Speed, Corner Grip, Fuel Saver,
  Long-Wear Tires, Quick Service (−1 s crew service, 4 s floor) and the rarer
  Crew Rhythm (card interval −1 lap, down to 20; counted from the last
  milestone, unaffected by pit-stop offers). Stat cards stack for the race.
  Per-card effects live in `cards.effects` in `js/config.js`.
* **Cautions.** Seeded (about 4–7 per race). The field slows to pace speed and
  closes up; you get a pit-or-stay-out decision. A stop under yellow loses
  less track position. Hot Exit armed under yellow starts at the green.
  Running out of fuel calls a wrecker that tows you to pit road (big time loss).
* **Finish.** When the leader completes lap 500 the checkered flag waves and
  every other car is classified the next time it crosses the line, by laps
  completed then crossing order.

## Controls

* Pace: **PUSH** / **BAL** / **SAVE** (keys `1` `2` `3`)
* **PIT THIS LAP** (`P`) — queue/cancel; locked once you pass the yellow commit
  line on the apron in turn 4.
* Playback: pause (`Space`), 1×, 4× (`4`), fast-forward (`F`). Fast-forward
  drops to 1× for a caution, low fuel, a queued pit stop approaching pit road,
  running dry, and is unavailable for the last 10 laps.

## Verification

```sh
node tools/verify.js [seed]          # ~2 minutes: 43 rule checks over ~20 full races
node tools/balance.js --seeds 3      # build comparison; add --set car.gripCliffK=0.001 etc.
python3 -m http.server 8000 &        # then, with Playwright available:
node tools/ui-check.js http://localhost:8000 ./shots
```
