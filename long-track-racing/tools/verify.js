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

const { BOTS, runRace, pickCard, DEFAULT_CARDS } = require('./bots.js');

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
console.log('\n3. Pit-every-lap probe (laps 60–99)');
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
const stock = bp.stops.filter((s) => !s.towed);
check('every stop refills to capacity and fits four tires', bp.stops.every((s) => s.plan.tires === 4 && Math.abs(s.arrival.fuel + s.plan.fuelAdd - bp.st.cap) < 1e-9));
const fuels = stock.map((s) => s.arrival.fuel), wears = stock.map((s) => s.arrival.wear);
check('stock stop = 25.000 s entry→exit whatever the arrival condition', stock.length > 0 && stock.every((s) => Math.abs(s.total - 25) < 1e-6),
  'arrival fuel ' + Math.min(...fuels).toFixed(1) + '–' + Math.max(...fuels).toFixed(1) + ' gal, tire wear ' + Math.min(...wears).toFixed(0) + '–' + Math.max(...wears).toFixed(0));
const farmArr = runRace(SEED, 'farm').race.player.stops.filter((s) => s.lap > 61 && s.lap < 100);
check('back-to-back stops with a nearly full tank and fresh tires still take 25.000 s', farmArr.length > 20 && farmArr.every((s) => Math.abs(s.total - 25) < 1e-6),
  farmArr.length + ' stops, arrival fuel ≥ ' + Math.min(...farmArr.map((s) => s.arrival.fuel)).toFixed(1) + ' gal');
check('stop time quoted at the stall matches the applied stop time', bp.stops.every((s, i) => Math.abs(s.total - base.log.stallPreview[i].preview) < 1e-6 && Math.abs(s.total - base.log.stallPreview[i].quote) < 1e-6));
// no player input at all at the stall: no shop hook, only card picks
const hands = Sim.createRace(cfg, { seed: SEED, hooks: { playerCard: (r, c, o) => o.cards[0] } });
hands.player.pitReq = true; let handsBlocked = false;
while (!hands.player.stops.length && hands.t < 200) { hands.step(); if (hands.blocked) { handsBlocked = true; break; } }
check('car drives in, is serviced and leaves with no player input', !handsBlocked && hands.player.stops.length === 1 && hands.player.mode === 'track',
  'stop ' + (hands.player.stops[0] && hands.player.stops[0].total.toFixed(3)) + ' s');
const drills = runRace(SEED, 'baseline', { setup(r) { r.player.levels.crewDrills = 2; r._recomputeStats(r.player); } });
const ds = drills.race.player.stops;
const expDrill = cfg.pit.transitTime + 12 * Math.pow(1 - cfg.items.find((i) => i.id === 'crewDrills').value, 2);
check('Pit Crew Drills L2 cuts only the service portion', ds.length && ds.every((s) => Math.abs(s.total - expDrill) < 1e-6 && Math.abs(s.transit - cfg.pit.transitTime) < 1e-9),
  'stop ' + (ds[0] && ds[0].total.toFixed(3)) + ' s (transit ' + cfg.pit.transitTime + ' s unchanged)');
check('Drills preview matches applied time', drills.race.player.stops.every((s, i) => Math.abs(s.total - drills.log.stallPreview[i].preview) < 1e-6));
const aiStock = B.cars.filter((c) => !c.isPlayer).flatMap((c) => c.stops);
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
  const race = Sim.createRace(cfg, { seed: SEED, hooks: { playerCard: (r, c, o) => pickCard(DEFAULT_CARDS, o), playerDecision: (r, c) => { if (BOTS.baseline.pit(r, c, r.phase === 'caution')) c.pitReq = true; } } });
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

// 9. Crew Cards ------------------------------------------------------------
console.log('\n9. Crew Cards');
// a) a last-place car still gets a free pick at lap 25
const slow = runRace(SEED, 'baseline', {
  noShop: true,
  setup(r) { r.player.mult.top = 0.9; r.player.mult.corner = 0.9; r._recomputeStats(r.player); },
  pickCard(r, c, offer) { if (!r._firstOffer) r._firstOffer = { lap: offer.lap, sources: offer.sources, pos: c.pos, spend: c.spendable, before: Object.assign({}, c.st) }; return pickCard(DEFAULT_CARDS, offer); }
});
const fo1 = slow.race._firstOffer;
check('last-place player is offered a free Crew Card at lap 25', fo1 && fo1.lap === 25 && fo1.sources.join() === 'Lap 25 milestone' && fo1.pos === 13,
  fo1 && ('lap ' + fo1.lap + ', running P' + fo1.pos + ', ' + fo1.spend + ' spendable Flags'));
const firstPick = slow.race.player.cardLog[0];
check('the pick costs 0 Flags and changes the car', fo1 && slow.log.offers[0].spendable === fo1.spend && firstPick && slow.race.player.spendable >= 0 && (slow.race.player.st.corner > fo1.before.corner || slow.race.player.st.top > fo1.before.top || slow.race.player.st.burn < fo1.before.burn || slow.race.player.st.wear < fo1.before.wear),
  firstPick && ('picked ' + firstPick.id + ' from ' + firstPick.offered.join('/')));
// b) every regular pit stop gives its own offer, at the merge; scheduled offers every 25 laps
const offers = base.log.offers;
const pitOffers = offers.filter((o) => o.sources.indexOf('Pit stop') >= 0);
const regular = bp.stops.filter((s) => !s.towed && (!bp.finishT || s.tOut < bp.finishT));
check('each regular pit stop produces one Crew Card offer after the merge', pitOffers.length === regular.length && pitOffers.every((o, i) => Math.abs(o.t - regular[i].tOut) < cfg.race.dt + 1e-9),
  pitOffers.length + ' pit offers for ' + regular.length + ' stops');
const sched = offers.flatMap((o) => o.sources.filter((x) => x.startsWith('Lap')).map((x) => +x.split(' ')[1]));
const expSched = []; for (let l = 25; l < cfg.race.laps; l += 25) expSched.push(l);
check('scheduled offers on the player\'s own laps 25, 50, … (none after the finish)', JSON.stringify(sched) === JSON.stringify(expSched.filter((l) => l <= bp.laps - (bp.laps >= cfg.race.laps ? 1 : 0))),
  sched.length + ' scheduled: ' + sched.slice(0, 4).join(', ') + ' … ' + sched[sched.length - 1]);
check('no card offered after the player finished', offers.every((o) => o.lap < bp.laps || !bp.finished) && !bp.cardPending, 'last offer lap ' + offers[offers.length - 1].lap + ' of ' + bp.laps);
check('three distinct cards per offer, all free', offers.every((o) => o.cards.length === 3 && new Set(o.cards).size === 3), offers.length + ' offers');
// c) Crew Rhythm: take it at lap 25 -> next scheduled at 49; a pit at lap 40 keeps it at 49;
//    pitting on the lap that completes the next milestone merges both into one offer
BOTS.rhythmProbe = {
  buy: [], pace: () => 'BALANCED',
  pit(r, c) {
    const toGo = r.lapsToGo(c), range = r.fuelRange(c);
    if (range < 2.2 && range < toGo + 0.4) return true;
    if (c.laps === 39 && c.stops.length === 0) return true;          // completes lap 40 on pit road
    if (c.laps === 72 && c.stops.length === 1) return true;          // lap 73 milestone falls on pit road
    return false;
  }
};
const rp = runRace(SEED, 'rhythmProbe', {
  noShop: true,
  pickCard(r, c, offer) {
    if (offer.lap === 25 && offer.cards.indexOf('rhythm') < 0) offer.cards[0] = 'rhythm'; // force the rare card for the probe
    if (offer.cards.indexOf('rhythm') >= 0 && offer.lap < 30) return 'rhythm';
    return pickCard(['traction', 'speed', 'durability', 'fuel', 'pitCrew'], offer);
  }
});
const ro = rp.log.offers.map((o) => 'L' + o.lap + '[' + o.sources.join('+') + ']');
const o25 = rp.log.offers[0], o40 = rp.log.offers[1], o49 = rp.log.offers[2], o73 = rp.log.offers[3];
check('Crew Rhythm at lap 25 moves the next scheduled offer to lap 49', o25.lap === 25 && rp.race.player.cardLog[0].id === 'rhythm' && o49 && o49.sources.join() === 'Lap 49 milestone' && o49.lap === 49, ro.slice(0, 3).join(' '));
check('a pit stop at lap 40 gives its own offer and leaves the lap-49 clock alone', o40 && o40.sources.join() === 'Pit stop' && o40.lap >= 40 && o40.lap < 42);
check('a milestone that comes due on pit road is combined with the pit-stop offer at exit', o73 && o73.sources.join() === 'Lap 73 milestone,Pit stop', ro[3]);
// d) rarity and the minimum interval
const rr = Sim.createRace(cfg, { seed: SEED });
let rh = 0, sp = 0;
for (let k = 0; k < 600; k++) { rr.player.cardOffers = k; const d = rr._drawCards(rr.player); if (d.indexOf('rhythm') >= 0) rh++; if (d.indexOf('speed') >= 0) sp++; }
rr.player.cardInterval = cfg.cards.minInterval;
let rhMin = 0; for (let k = 0; k < 300; k++) { rr.player.cardOffers = k; if (rr._drawCards(rr.player).indexOf('rhythm') >= 0) rhMin++; }
check('Crew Rhythm is rarer than stat cards and leaves the pool at the ' + cfg.cards.minInterval + '-lap minimum', rh < sp * 0.7 && rhMin === 0, 'rhythm in ' + rh + '/600 offers vs speed ' + sp + '/600; at minimum: ' + rhMin);
// e) the card pick pauses simulated time (and so cannot use up Hot Exit)
const pr = Sim.createRace(cfg, { seed: SEED });
pr.player.levels.hotExit = 1; pr._recomputeStats(pr.player); pr.player.pitReq = true;
while (!pr.blocked && pr.t < 400) pr.step();
const tB = pr.t, hB = pr.hotExitLeft(pr.player), stepped = pr.step();
check('a pit-stop card offer appears after release and freezes time until picked', pr.blocked && pr.blocked.type === 'card' && pr.player.stops.length === 1 && !stepped && pr.t === tB,
  'offer at t=' + tB.toFixed(2) + ', stop already charged ' + pr.player.stops[0].total.toFixed(3) + ' s, Hot Exit ' + hB.toFixed(2) + ' s left');
pr.pickCard(pr.cardOffer.cards[0]); pr.step();
check('picking resumes the race with Hot Exit intact', !pr.blocked && Math.abs(pr.hotExitLeft(pr.player) - (hB - cfg.race.dt)) < 1e-9);

// 10. Free cards vs pit-road time ---------------------------------------------
console.log('\n10. Routine stops vs pitting for Crew Cards (no shop purchases, 25 s stops)');
console.log('   build        finish  laps  stops  cards  pit-road  race time   flags   avg green lap');
const cmp = [];
for (const name of ['baseline', 'cardFarm18', 'cardFarm12', 'cardFarm8']) {
  const r = runRace(SEED, name, { noShop: true }).race, s2 = r.summary();
  const nCards = Object.values(s2.cards).reduce((a, b) => a + b, 0);
  cmp.push({ name, s: s2, nCards });
  console.log('   ' + name.padEnd(12) + ('P' + s2.finishPos).padStart(7) + String(s2.laps).padStart(6) + String(s2.stops).padStart(7) + String(nCards).padStart(7) +
    (s2.pitRoadTime.toFixed(0) + 's').padStart(10) + fmtT(s2.raceTime).padStart(11) + String(s2.flagsEarned).padStart(8) + s2.avgGreenLap.toFixed(3).padStart(14));
}
check('extra stops for cards do not beat routine stops', cmp.slice(1).every((x) => x.s.finishPos >= cmp[0].s.finishPos && x.s.laps <= cmp[0].s.laps),
  'routine P' + cmp[0].s.finishPos + ' with ' + cmp[0].nCards + ' cards vs ' + cmp.slice(1).map((x) => x.name + ' P' + x.s.finishPos + ' (' + x.nCards + ' cards)').join(', '));

console.log('\n' + (checks - failures) + '/' + checks + ' checks passed' + (failures ? ' — ' + failures + ' FAILED' : ''));
process.exitCode = failures ? 1 : 0;
