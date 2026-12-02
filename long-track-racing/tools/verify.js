#!/usr/bin/env node
/*
 * Long Track Racing — headless verification and balance harness.
 * Runs complete seeded 500-lap races through the real simulation (js/sim.js)
 * with scripted crew-chief bots and checks the rules from the design brief.
 *
 *   node tools/verify.js [seed]
 */
'use strict';
const path = require('path');
const cfg = require(path.join(__dirname, '..', 'js', 'config.js'));
const Sim = require(path.join(__dirname, '..', 'js', 'sim.js'));

const SEED = +process.argv[2] || 20261202;
let failures = 0, checks = 0;
function check(name, ok, detail) {
  checks++;
  if (!ok) failures++;
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (detail ? ' — ' + detail : ''));
}
const clone = (o) => JSON.parse(JSON.stringify(o));

const { BOTS, runRace } = require('./bots.js');

function fingerprint(race) {
  return race.finalOrder.map((c) => c.id + ':' + c.laps + ':' + c.finishT.toFixed(6) + ':' + c.flagsEarned).join('|');
}

// ======================================================================
console.log('Long Track Racing verification · seed ' + SEED + '\n');

// 1. Baseline full race --------------------------------------------------
console.log('1. Baseline car, routine service, full 500-lap race');
const t0 = Date.now();
const base = runRace(SEED, 'baseline');
const B = base.race, bp = B.player, bs = B.summary();
console.log('   simulated ' + B.t.toFixed(0) + ' s (' + base.steps + ' steps) in ' + (Date.now() - t0) + ' ms; ' + B.cautionCount + ' cautions');
check('race reaches the checkered flag at lap ' + cfg.race.laps, B.checkered && B.cars[B.checkered.carId].laps === cfg.race.laps);
check('all 13 cars classified', B.finalOrder.length === 13 && B.finalOrder.every((c) => c.finished && isFinite(c.finishT)));
check('baseline player finishes without running dry', bp.oofCount === 0 && bp.finished, 'P' + bs.finishPos + ', ' + bs.laps + ' laps, ' + bs.stops + ' stops');
const fuelStints = bs.stints.slice(0, -1);
check('baseline stints sit near the ~50-lap fuel window', fuelStints.every((x) => x >= 20 && x <= 54), 'stints ' + bs.stints.join(','));

// 2. Lap scoring ---------------------------------------------------------
console.log('\n2. Per-lap crossing order and Flags');
let dup = 0, unordered = 0, interleave = 0, maxLen = 0;
for (let k = 1; k <= cfg.race.laps; k++) {
  const list = B.lapOrder[k] || [];
  maxLen = Math.max(maxLen, list.length);
  if (new Set(list).size !== list.length) dup++;
  for (let i = 1; i < list.length; i++) if (B.cars[list[i]].crossT[k] < B.cars[list[i - 1]].crossT[k]) unordered++;
  // lapped crossings: a car completing lap k after another car already completed lap k+1
  const next = B.lapOrder[k + 1];
  if (next && next.length) {
    const firstNext = B.cars[next[0]].crossT[k + 1];
    for (const id of list) if (B.cars[id].crossT[k] > firstNext) interleave++;
  }
}
check('each lap list has no duplicate cars and at most 13 entries', dup === 0 && maxLen <= 13);
check('each lap list is ordered by interpolated crossing time', unordered === 0);
check('lapped cars ranked in their own lap\'s order (interleaved crossings seen: ' + interleave + ')', interleave > 0);
let tallyOK = true;
for (const c of B.cars) {
  let sum = 0, count = 0;
  for (let k = 1; k <= c.laps; k++) { const i = (B.lapOrder[k] || []).indexOf(c.id); if (i >= 0) { sum += cfg.flags.payouts[i] || 0; count++; } }
  if (sum !== c.flagsEarned || count !== Math.max(0, c.laps)) tallyOK = false;
}
check('every car was paid exactly once per completed lap (Flags = Σ payouts)', tallyOK);
const leaderStops = [];
for (const c of B.cars) for (const s of c.stops) if (s.posAtEntry === 1) leaderStops.push({ c, s });
const stayOut = leaderStops.filter(({ c, s }) => { const l = B.lapOrder[s.lap] || []; return l[0] !== undefined && l[0] !== c.id; });
const ex = stayOut[0];
check('when the leader pits, a car that stays out takes first-place Flags for that lap', stayOut.length > 0,
  ex ? 'e.g. lap ' + ex.s.lap + ': leader #' + ex.c.num + ' pitted, #' + B.cars[B.lapOrder[ex.s.lap][0]].num + ' crossed first for ' + cfg.flags.payouts[0] + ' Flags (' + stayOut.length + ' cases)' : '');
const transfers = B.events.filter((e) => e.type === 'transfer').length;
check('player spendable = earned − banked − spent (transfer once per stall arrival)', bp.spendable === bp.flagsEarned - bp.banked - bp.flagsSpent, transfers + ' transfers');

// 3. Repeated short stops cannot farm Flags
console.log('\n3. Pit-every-lap probe (laps 60–99, no service)');
const farm = runRace(SEED, 'farm').race, fp = farm.player;
const farmStops = fp.stops.filter((s) => s.lap > 60 && s.lap <= 101);
let farmFlags = 0, baseFlags = 0;
for (let k = 61; k <= 100; k++) {
  const i = (farm.lapOrder[k] || []).indexOf(fp.id); farmFlags += i >= 0 ? cfg.flags.payouts[i] : 0;
  const j = (B.lapOrder[k] || []).indexOf(bp.id); baseFlags += j >= 0 ? cfg.flags.payouts[j] : 0;
}
let farmTally = 0;
for (let k = 1; k <= fp.laps; k++) { const i = (farm.lapOrder[k] || []).indexOf(fp.id); if (i >= 0) farmTally += cfg.flags.payouts[i]; }
check('stops made: ' + farmStops.length + '; Flags still only come from lap crossings', farmTally === fp.flagsEarned && farmStops.length >= 30);
check('farming earns no more than racing over the same laps', farmFlags <= baseFlags, 'farm ' + farmFlags + ' vs racing ' + baseFlags + ' Flags on laps 61–100');

// 4. Pit stop timing -----------------------------------------------------
console.log('\n4. Pit stop timing');
const stock = bp.stops.filter((s) => s.plan.tires === 4 && s.plan.fuelAdd > 0 && !s.towed);
check('stock full-fuel + four-tire stop = 25.000 s entry→exit', stock.length > 0 && stock.every((s) => Math.abs(s.total - 25) < 1e-6),
  stock.map((s) => s.total.toFixed(3)).slice(0, 4).join(', ') + ' …');
check('service preview at the stall matches the applied stop time', bp.stops.every((s, i) => Math.abs(s.total - base.log.stallPreview[i].preview) < 1e-6));
const drills = runRace(SEED, 'baseline', { setup(r) { r.player.levels.crewDrills = 2; r._recomputeStats(r.player); } });
const ds = drills.race.player.stops.filter((s) => s.plan.tires === 4 && s.plan.fuelAdd > 0);
const expDrill = cfg.pit.transitTime + 12 * Math.pow(1 - cfg.items.find((i) => i.id === 'crewDrills').value, 2);
check('Pit Crew Drills L2 cuts only the service portion', ds.length && ds.every((s) => Math.abs(s.total - expDrill) < 1e-6 && Math.abs(s.transit - cfg.pit.transitTime) < 1e-9),
  'stop ' + (ds[0] && ds[0].total.toFixed(3)) + ' s (transit ' + cfg.pit.transitTime + ' s unchanged)');
check('Drills preview matches applied time', drills.race.player.stops.every((s, i) => Math.abs(s.total - drills.log.stallPreview[i].preview) < 1e-6));
const aiStock = B.cars.filter((c) => !c.isPlayer).flatMap((c) => c.stops).filter((s) => s.plan.tires === 4 && s.plan.fuelAdd > 0 && s.plan.fuelAdd <= 22);
check('AI stops use the same 25 s service rules', aiStock.length > 20 && aiStock.every((s) => Math.abs(s.total - 25) < 1e-6), aiStock.length + ' AI full stops');

// 5. Hot Exit -----------------------------------------------------------
console.log('\n5. Hot Exit');
const hot = runRace(SEED, 'baseline', {
  setup(r) { r.player.levels.hotExit = 1; r._recomputeStats(r.player); r._hotSteps = 0; r._greens = []; },
  perStep(r) { if (r.hotExitLeft(r.player) > 0) r._hotSteps++; if (r.events.length && r.events[r.events.length - 1].type === 'green' && r._greens[r._greens.length - 1] !== r.events[r.events.length - 1].t) r._greens.push(r.events[r.events.length - 1].t); }
});
const H = hot.race;
const hpe = H.events.filter((e) => e.carId === 0 && e.type === 'hotExit');
const hpp = H.events.filter((e) => e.carId === 0 && e.type === 'hotExitPending');
const hstops = H.player.stops;
const greenStops = hstops.filter((s) => !s.underCaution);
const yellowStops = hstops.filter((s) => s.underCaution);
check('Hot Exit triggers once per merge (' + hstops.length + ' stops, ' + hpe.length + ' activations, ' + hpp.length + ' armed under yellow)', hpe.length === hstops.length && hpp.length === yellowStops.length);
const greenEvents = H.events.filter((e) => e.type === 'green');
let pendOK = yellowStops.length > 0;
for (const s of yellowStops) {
  const g = greenEvents.find((e) => e.t >= s.tOut);
  const ev = H.events.find((e) => e.type === 'hotExit' && e.carId === 0 && e.t >= s.tOut);
  if (!g || !ev || ev.t < g.t - 1e-9) pendOK = false;
}
check('under caution the boost waits for the green flag', pendOK, yellowStops.length + ' yellow-flag exits');
const expectSteps = hstops.length * cfg.items.find((i) => i.id === 'hotExit').value.duration / cfg.race.dt;
check('boost lasts 15 simulated seconds per stop', Math.abs(H._hotSteps - expectSteps) <= hstops.length * 1.01,
  H._hotSteps + ' boosted steps vs ' + expectSteps.toFixed(0) + ' expected (' + hstops.length + ' × 15 s ÷ dt)');

// 6. Determinism across playback chunking ----------------------------------
console.log('\n6. Determinism (playback speeds share one simulation)');
function chunked(chunk) {
  const r = runRace(SEED, 'baseline', { setup(rr) { rr._chunk = chunk; } }).race;
  return fingerprint(r);
}
const fpA = fingerprint(B), fpB = chunked(1);
check('same seed → identical race (replay)', fpA === fpB);
// chunking by 1×/4×/32× frames: emulate the UI loop that calls step() k times per frame
function framed(k) {
  const race = Sim.createRace(cfg, { seed: SEED, hooks: { playerPit: (r, c) => BOTS.baseline.plan(r, c), playerDecision: (r, c) => { if (BOTS.baseline.pit(r, c, r.phase === 'caution')) c.pitReq = true; } } });
  while (!race.done) { for (let i = 0; i < k && !race.done; i++) race.step(); }
  return fingerprint(race);
}
const f1 = framed(2), f4 = framed(8), fff = framed(64);
check('2/8/64 steps-per-frame give identical races', f1 === f4 && f4 === fff);

// 7. Shop, purchases and build comparison ----------------------------------
console.log('\n7. Shop and purchases');
let firstShopOK = true;
for (let s = 1; s <= 40; s++) {
  const r = Sim.createRace(cfg, { seed: s * 7919 });
  const offers = r._genOffers(r.player, 1);
  if (!offers.some((o) => o.price <= cfg.shop.entryLevelMax)) firstShopOK = false;
}
check('first shop always has an entry-level item (≤ ' + cfg.shop.entryLevelMax + ' Flags) across 40 seeds', firstShopOK);
const fb = runRace(SEED, 'fuelBuild'), fo = runRace(SEED, 'fuelOnly');
const ledger = (fb.race._ledger || []);
check('purchases charge exactly the displayed price', ledger.length > 0 && ledger.every((l) => l.ok && l.charged === l.shown),
  ledger.map((l) => l.id + ' ' + l.charged).join(', '));
const fbS = fb.race.summary(), foS = fo.race.summary();
check('fuel build reduces stop count vs identical fuel-only strategy', fbS.stops < foS.stops,
  'fuel build ' + fbS.stops + ' stops (cap ' + fb.race.player.st.cap.toFixed(1) + ' gal, ' + fb.race.player.st.burn.toFixed(3) + ' gal/lap) vs stock ' + foS.stops + ' stops');
// a speed part changes behavior: equal strategy, cornering + straight gearing granted
const fast = runRace(SEED, 'baseline', { setup(r) { r.player.levels.cornering = 2; r.player.levels.straightGear = 2; r._recomputeStats(r.player); } });
const fS = fast.race.summary();
check('speed parts change car behavior (avg green lap)', fS.avgGreenLap < bs.avgGreenLap, fS.avgGreenLap.toFixed(3) + ' s vs ' + bs.avgGreenLap.toFixed(3) + ' s stock');

// 8. Three builds on one seed ---------------------------------------------
console.log('\n8. Build comparison on seed ' + SEED);
const fmtT = (x) => x == null ? '—' : Math.floor(x / 3600) + ':' + String(Math.floor(x % 3600 / 60)).padStart(2, '0') + ':' + (x % 60).toFixed(1).padStart(4, '0');
const rows = [['baseline', bs, B]];
for (const name of ['shortPit', 'longRun', 'trackPosition']) {
  const r = runRace(SEED, name).race;
  rows.push([name, r.summary(), r]);
}
console.log('   build           finish  laps  stops  yellow  pit-road  race time   1st  flags  spent  parts/relics');
for (const [name, s] of rows) {
  console.log('   ' + name.padEnd(15) + ('P' + s.finishPos).padStart(6) + String(s.laps).padStart(6) + String(s.stops).padStart(7) + String(s.cautionStops).padStart(8) +
    (s.pitRoadTime.toFixed(0) + 's').padStart(10) + fmtT(s.raceTime).padStart(11) + String(s.lapsFirst).padStart(6) + String(s.flagsEarned).padStart(7) + String(s.flagsSpent).padStart(7) + '  ' + s.parts.concat(s.relics).join(', '));
}
check('all three builds complete the race', rows.slice(1).every(([, s]) => s.finishPos && s.laps >= 495));

console.log('\n' + (checks - failures) + '/' + checks + ' checks passed' + (failures ? ' — ' + failures + ' FAILED' : ''));
process.exitCode = failures ? 1 : 0;
