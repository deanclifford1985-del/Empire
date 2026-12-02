#!/usr/bin/env node
/*
 * Balance sweep: run the scripted builds over several seeds and print finish,
 * stops and race time. Optional overrides are applied to a copy of the config:
 *   node tools/balance.js --seeds 3 --set car.gripCliffK=0.001 --set pit.tireTime.4=10
 */
'use strict';
const { runRace, cfg } = require('./bots.js');
const args = process.argv.slice(2);
let seeds = 3, builds = ['baseline', 'shortPit', 'longRun', 'trackPosition'];
const C = JSON.parse(JSON.stringify(cfg));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--seeds') seeds = +args[++i];
  else if (args[i] === '--builds') builds = args[++i].split(',');
  else if (args[i] === '--set') {
    const [k, v] = args[++i].split('='); const path = k.split('.'); let o = C;
    while (path.length > 1) o = o[path.shift()];
    o[path[0]] = JSON.parse(v);
  }
}
const agg = {};
for (let s = 1; s <= seeds; s++) {
  const seed = 1000 + s * 7919;
  const line = [];
  for (const b of builds) {
    const r = runRace(seed, b, null, C).race, m = r.summary();
    (agg[b] = agg[b] || []).push(m);
    line.push(b + ' P' + m.finishPos + '/' + m.stops + 'st/' + m.laps + 'L');
  }
  console.log('seed ' + seed + ': ' + line.join('  '));
}
for (const b of builds) {
  const a = agg[b], avg = (f) => (a.reduce((x, m) => x + f(m), 0) / a.length);
  console.log(b.padEnd(14) + ' avg finish ' + avg((m) => m.finishPos).toFixed(1) + ' · stops ' + avg((m) => m.stops).toFixed(1) + ' · laps ' + avg((m) => m.laps).toFixed(1) + ' · flags ' + avg((m) => m.flagsEarned).toFixed(0));
}
