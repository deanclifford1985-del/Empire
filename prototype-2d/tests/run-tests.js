#!/usr/bin/env node
/* Forge & Fire — rules verification. Run: node tests/run-tests.js
 * Uses the same src/*.js files the browser loads. Writes tests/test-results.json. */
'use strict';
const path = require('path');
const fs = require('fs');
const SRC = path.join(__dirname, '..', 'src');
for (const f of ['data.js', 'path.js', 'sim.js', 'ai.js', 'report.js']) require(path.join(SRC, f));
const FF = globalThis.FF;

const results = [];
let current = null;
function test(name, fn) {
  current = { name, checks: [], ok: true };
  try { fn(); } catch (e) { current.ok = false; current.checks.push({ ok: false, msg: 'EXCEPTION ' + (e.stack || e) }); }
  results.push(current);
  console.log((current.ok ? 'PASS ' : 'FAIL ') + name);
  if (!current.ok) for (const c of current.checks) if (!c.ok) console.log('    ✗ ' + c.msg);
}
function check(cond, msg) { current.checks.push({ ok: !!cond, msg }); if (!cond) current.ok = false; }
function eq(a, b, msg) { check(a === b, msg + ' (expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a) + ')'); }

const RICH = { stone: 1000, straw: 1000, wood: 1000 };
function cfgNoResources() {
  const c = FF.makeBaseline();
  for (const r of FF.ENUMS.resources) c.match.resources[r].nodesPerPlatform = 0;
  return c;
}
function setup(o) {
  o = o || {};
  const sim = FF.createSim(o.cfg || cfgNoResources(), {
    seed: o.seed || 1, mode: o.mode || 'sandbox', fx: false,
    sides: {
      L: { champion: o.L || 'rat_king', controller: 'human', startResources: o.res === undefined ? RICH : o.res },
      R: { champion: o.R || 'lancelot', controller: 'idle', startResources: RICH }
    }
  });
  sim.command('L', { type: 'placeNexus' }); sim.command('R', { type: 'placeNexus' });
  return sim;
}
const champ = (sim, s) => sim.byId.get(sim.sides[s || 'L'].championId);
const nexus = (sim, s) => sim.byId.get(sim.sides[s].nexusId);
function run(sim, ticks, each) { for (let i = 0; i < ticks && !sim.result; i++) { sim.tick(); if (each) each(i); } }
function until(sim, pred, max) { let n = 0; while (!pred() && n < (max || 100000) && !sim.result) { sim.tick(); n++; } return n; }
function bigNexus(sim, s) { const n = nexus(sim, s); sim.command(s, { type: 'sbSetStat', id: n.id, stat: 'maxHp', value: 1e9 }); sim.command(s, { type: 'sbSetStat', id: n.id, stat: 'hp', value: 1e9 }); }

// ------------------------------------------------------------------ construction
test('Archer Tower: 50 stone debited once at placement; strikes cost nothing', () => {
  const sim = setup({ res: { stone: 120, straw: 0, wood: 0 } });
  const r = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  check(r.ok, 'tower placed');
  eq(sim.sides.L.res.stone, 70, 'stone after placement');
  sim.command('L', { type: 'work', targetId: r.id });
  until(sim, () => sim.byId.get(r.id).complete, 5000);
  check(sim.byId.get(r.id).complete, 'tower completed');
  eq(sim.sides.L.res.stone, 70, 'stone unchanged after 30 strikes');
  eq(sim.sides.L.stats.spent.stone, 50, 'spent stone recorded once');
  const r2 = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 300 });
  check(r2.ok, 'second tower placed with 70 stone');
  const r3 = sim.command('L', { type: 'place', building: 'archer_tower', x: 120, y: 300 });
  eq(r3.reason, 'insufficient_resources', 'third tower rejected with 20 stone');
  eq(sim.sides.L.res.stone, 20, 'rejected placement did not debit');
});

test('Archer Tower: 29 strikes do not activate (and it cannot fire); the 30th activates', () => {
  const sim = setup();
  const r = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  const t = sim.byId.get(r.id);
  sim.command('L', { type: 'work', targetId: r.id });
  until(sim, () => t.progress === 29, 5000);
  eq(t.progress, 29, 'progress reached 29');
  check(!t.complete, 'not operational at 29 strikes');
  const u = sim.command('R', { type: 'sbSpawn', unit: 'rat', x: 320, y: 130 });
  const rat = sim.byId.get(u.id);
  check(Math.hypot(rat.x - t.x, rat.y - t.y) < sim.towerRange(t), 'enemy rat inside tower range');
  run(sim, 10);
  eq(rat.hp, 50, 'incomplete tower did not fire');
  eq(sim.sides.L.stats.towerShots, 0, 'no tower shots recorded');
  until(sim, () => t.complete, 100);
  eq(t.progress, 30, 'activated exactly at strike 30');
  check(t.complete, 'tower operational');
  run(sim, 3);
  check(rat.hp < 50 || rat.removed, 'completed tower fires');
});

test('Archer Tower: 15 Health + 15 Attack strikes add +15 HP and +15 attack over base', () => {
  const sim = setup();
  const r = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  const t = sim.byId.get(r.id), base = sim.defs.buildings.get('archer_tower');
  sim.command('L', { type: 'hammer', tool: 'health_hammer' });
  sim.command('L', { type: 'work', targetId: r.id });
  until(sim, () => t.progress === 15, 5000);
  sim.command('L', { type: 'hammer', tool: 'attack_hammer' });
  until(sim, () => t.complete, 5000);
  eq(t.toolStrikes.health_hammer, 15, 'health strikes');
  eq(t.toolStrikes.attack_hammer, 15, 'attack strikes');
  eq(t.maxHp, base.hp + 15, 'max HP = base + 15');
  eq(t.hp, base.hp + 15, 'current HP = base + 15');
  eq(sim.towerAttack(t), base.weapon.attack + 15, 'attack = base + 15');
});

test('Construction: one strike per second (30 strikes span 29.0 s)', () => {
  const sim = setup();
  const r = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  const t = sim.byId.get(r.id); const ticks = [];
  sim.command('L', { type: 'work', targetId: r.id });
  let last = 0;
  until(sim, () => { if (t.progress !== last) { ticks.push(sim.tickCount); last = t.progress; } return t.complete; }, 5000);
  eq(ticks.length, 30, '30 strike ticks recorded');
  eq((ticks[29] - ticks[0]) / sim.tps, 29, 'seconds between first and 30th strike');
  check(ticks.every((v, i) => i === 0 || v - ticks[i - 1] === sim.tps), 'every gap is exactly 1 s');
});

test('Construction: range and ownership validated; strikes only land in range', () => {
  const sim = setup();
  const own = sim.command('L', { type: 'place', building: 'archer_tower', x: 330, y: 330 });
  const t = sim.byId.get(own.id), c = champ(sim);
  let bad = 0;
  sim.command('L', { type: 'work', targetId: own.id });
  let last = 0;
  until(sim, () => {
    if (t.progress !== last) { last = t.progress; if (FF.distToRect(t.rect, c.x, c.y) > sim.m.interactRange + 1e-9) bad++; }
    return t.complete;
  }, 5000);
  eq(bad, 0, 'no strike counted from outside interact range');
  const far = sim.command('L', { type: 'place', building: 'archer_tower', x: 1200, y: 100 });
  eq(far.reason, 'outside_own_platform', 'cannot place on enemy platform');
  const bridge = sim.command('L', { type: 'place', building: 'archer_tower', x: 700, y: 200 });
  eq(bridge.reason, 'outside_own_platform', 'cannot place on the bridge');
  const enemy = sim.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1100, y: 300 });
  const w = sim.command('L', { type: 'work', targetId: enemy.id });
  eq(w.reason, 'not_owner', 'cannot strike an enemy site');
});

test('Construction: progress persists across movement and hammer switches', () => {
  const sim = setup();
  const r = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  const t = sim.byId.get(r.id);
  sim.command('L', { type: 'hammer', tool: 'health_hammer' });
  sim.command('L', { type: 'work', targetId: r.id });
  until(sim, () => t.progress === 10, 5000);
  sim.command('L', { type: 'moveDir', dx: -1, dy: 1 }); run(sim, 80);
  sim.command('L', { type: 'moveDir', dx: 0, dy: 0 });
  eq(t.progress, 10, 'progress kept while away');
  check(FF.distToRect(t.rect, champ(sim).x, champ(sim).y) > sim.m.interactRange, 'champion actually left range');
  sim.command('L', { type: 'hammer', tool: 'attack_hammer' });
  sim.command('L', { type: 'work', targetId: r.id });
  until(sim, () => t.complete, 5000);
  eq(t.toolStrikes.health_hammer, 10, '10 health strikes kept');
  eq(t.toolStrikes.attack_hammer, 20, '20 attack strikes added');
  eq(t.bonusHp, 10, '+10 HP'); eq(t.bonusAttack, 20, '+20 attack');
});

test('Construction and repair strikes deal zero damage; repair restores HP for its cost', () => {
  const sim = setup();
  const r = sim.command('L', { type: 'sbPlace', building: 'archer_tower', x: 300, y: 200, complete: true });
  const t = sim.byId.get(r.id);
  sim.command('L', { type: 'sbSetStat', id: t.id, stat: 'hp', value: 155 });
  const stone0 = sim.sides.L.res.stone;
  sim.command('L', { type: 'work', targetId: t.id });
  until(sim, () => t.hp >= t.maxHp, 5000);
  eq(t.hp, 200, 'repaired to max (capped)');
  eq(sim.sides.L.stats.strikes.repair, 5, '5 repair strikes (+10,+10,+10,+10,+5)');
  eq(stone0 - sim.sides.L.res.stone, 5, '1 stone per repair strike');
  const all = sim.sides.L.stats, dmg = all.unitDamage.nexus + all.unitDamage.structures + all.unitDamage.walls + all.unitDamage.units + all.towerDamage;
  eq(dmg, 0, 'no damage recorded from building/repairing');
  const nx = nexus(sim, 'L'); sim.command('L', { type: 'sbSetStat', id: nx.id, stat: 'hp', value: 900 });
  eq(sim.command('L', { type: 'work', targetId: nx.id }).reason, 'nothing_to_repair', 'Nexus not repairable by default (provisional)');
});

test('Pause: paused time cannot advance construction, movement, spawning or research; step advances one tick', () => {
  const sim = setup();
  sim.command('L', { type: 'sbPlace', building: 'rat_hut', x: 100, y: 300, complete: true });
  const hut2 = sim.command('L', { type: 'place', building: 'rat_hut', x: 100, y: 100 });
  const tw = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 200 });
  sim.command('L', { type: 'work', targetId: tw.id });
  run(sim, 260); // a rat has spawned and is marching; tower partially built
  const hutE = sim.ents.find(e => e.def === 'rat_hut' && e.complete);
  sim.command('L', { type: 'upgrade', structureId: hutE.id, upgradeId: 'giant_rat_upgrade' });
  const snap = () => JSON.stringify(sim.ents.map(e => [e.id, e.x, e.y, e.hp, e.progress, e.spawnTimer, e.research && e.research.ticksLeft, e.strikeCd])) + sim.tickCount;
  const before = snap();
  check(sim.ents.some(e => e.kind === 'unit'), 'a unit exists to test movement');
  sim.paused = true;
  for (let i = 0; i < 500; i++) sim.tick();
  eq(snap(), before, 'state identical after 500 paused ticks');
  eq(sim.counters.ticksAdvanced, 260, 'no ticks advanced while paused');
  sim.step();
  eq(sim.tickCount, 261, 'single-step advanced exactly one tick');
  check(snap() !== before, 'single-step changed state');
  void hut2;
});

// ------------------------------------------------------------------ production
test('Rat Hut: requires no hammer, completes on its own, spawns every 10.0 s and units march at once', () => {
  const cfg = cfgNoResources();
  cfg.champions.find(c => c.id === 'rat_king').starterTools = [];
  const sim = setup({ cfg });
  const r = sim.command('L', { type: 'place', building: 'rat_hut', x: 100, y: 300 });
  check(r.ok, 'hut placed by champion with no hammers');
  eq(sim.sides.L.res.straw, 970, '30 straw debited');
  const hut = sim.byId.get(r.id);
  until(sim, () => hut.complete, 2000);
  eq(sim.tickCount, 15 * sim.tps, 'completed after 15 s timed build (no strikes)');
  const t0 = sim.tickCount, spawns = [];
  until(sim, () => { const n = sim.sides.L.stats.unitsSpawned.rat || 0; if (n > spawns.length) spawns.push(sim.tickCount); return spawns.length >= 4; }, 5000);
  eq(spawns.map(t => (t - t0) / sim.tps).join(','), '10,20,30,40', 'spawn times after completion (s)');
  const rat = sim.ents.find(e => e.kind === 'unit');
  const x0 = rat.x; run(sim, 20);
  check(rat.x > x0, 'spawned rat immediately marches toward the enemy');
  const tw = sim.command('L', { type: 'place', building: 'archer_tower', x: 300, y: 300 });
  sim.command('L', { type: 'work', targetId: tw.id }); run(sim, 200);
  eq(sim.byId.get(tw.id).progress, 0, 'tower cannot be built without a hammer');
  eq(champ(sim).lastWorkEnd && champ(sim).lastWorkEnd.reason, 'needs_hammer', 'reason recorded');
});

test('Giant Rat: one 75-straw upgrade covers every Rat Hut (built before or after); slots 5, 10, 15 are Giant Rats', () => {
  const sim = setup();
  bigNexus(sim, 'R');
  const r = sim.command('L', { type: 'sbPlace', building: 'rat_hut', x: 100, y: 300, complete: true });
  const g = sim.command('L', { type: 'upgrade', structureId: r.id, upgradeId: 'giant_rat_upgrade' });
  check(g.ok, 'upgrade started');
  eq(sim.sides.L.res.straw, 925, '75 straw debited for upgrade');
  eq(sim.sides.L.res.stone, 1000, 'no stone charged');
  run(sim, 600); // research completes (30 s)
  check(sim.sides.L.upgrades.giant_rat_upgrade, 'upgrade is side-wide');
  const r2 = sim.command('L', { type: 'sbPlace', building: 'rat_hut', x: 100, y: 100, complete: true });
  const slots = { [r.id]: [], [r2.id]: [] };
  until(sim, () => {
    for (const e of sim.ents) if (e.kind === 'unit' && e.side === 'L' && e.spawnSlot && slots[e.fromBuilding] && !slots[e.fromBuilding][e.spawnSlot]) slots[e.fromBuilding][e.spawnSlot] = e.def;
    return slots[r2.id].length > 16;
  }, 30000);
  for (const [id, name] of [[r.id, 'first hut'], [r2.id, 'hut built after the upgrade']]) {
    const giants = slots[id].map((d, i) => d === 'giant_rat' ? i : null).filter(x => x !== null);
    eq(giants.filter(i => i <= 16).join(','), '5,10,15', name + ' giant slots');
  }
  eq(sim.command('L', { type: 'upgrade', structureId: r2.id, upgradeId: 'giant_rat_upgrade' }).reason, 'already_upgraded', 'cannot buy it twice');
});

test('Bomb Rat: siege bomb carrier deals 50 to a tower and dies with the bomb; Health Hammer HP survives one more bomb', () => {
  const sim = setup();
  const tower = sim.byId.get(sim.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1060, y: 280, complete: true }).id);
  sim.command('R', { type: 'sbSetStat', id: tower.id, stat: 'bonusAttack', value: -1000 }); // tower can't shoot back
  const b = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'bomb_rat', x: 1010, y: 200 }).id);
  eq(b.speed, 14, 'bomb rat 14 du/s (faster than the 10 du/s rat; provisional value)');
  until(sim, () => tower.hp < tower.maxHp, 2000);
  eq(tower.maxHp - tower.hp, 50, 'one bomb = 50 damage');
  check(b.removed, 'the bomber died with its bomb');
  eq(sim.sides.L.stats.detonations, 1, 'detonation counted');
  eq(sim.sides.L.stats.unitsLost.bomb_rat, 1, 'counted as a unit lost');
  const four = (bonusHp) => {
    const s2 = setup(); const t = s2.byId.get(s2.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1060, y: 280, complete: true }).id);
    s2.command('R', { type: 'sbSetStat', id: t.id, stat: 'bonusAttack', value: -1000 });
    if (bonusHp) { s2.command('R', { type: 'sbSetStat', id: t.id, stat: 'maxHp', value: t.maxHp + bonusHp }); s2.command('R', { type: 'sbSetStat', id: t.id, stat: 'hp', value: t.hp + bonusHp }); }
    for (let i = 0; i < 4; i++) s2.command('L', { type: 'sbSpawn', unit: 'bomb_rat', x: 1000 + i * 3, y: 200 });
    until(s2, () => s2.sides.L.stats.detonations >= 4 || t.removed, 3000);
    return t.removed;
  };
  check(four(0), '4 bombs destroy a base 200 HP tower');
  check(!four(15), '4 bombs do not destroy a tower with +15 Health Hammer HP');
});

test('Battering Ram: siege unit hits towers and buildings for 10 every 5 s', () => {
  const sim = setup({ L: 'lancelot', R: 'rat_king' });
  const tower = sim.byId.get(sim.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1060, y: 280, complete: true }).id);
  sim.command('R', { type: 'sbSetStat', id: tower.id, stat: 'bonusAttack', value: -1000 });
  const ram = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'battering_ram', x: 1015, y: 230 }).id);
  eq(ram.speed, 4, 'ram 4 du/s (provisional "super slow")');
  const hits = [];
  until(sim, () => { if (tower.hp < tower.maxHp - hits.length * 10) hits.push(sim.tickCount); return hits.length >= 3; }, 6000);
  eq(tower.maxHp - tower.hp, 30, 'three hits = 30 damage (10 each)');
  eq(hits.map((t, i) => i ? (t - hits[i - 1]) / sim.tps : 0).slice(1).join(','), '5,5', 'one hit every 5 s');
  check(!ram.removed, 'the ram survives hitting');
});

test('Siege production: Firework Stand spawns a Bomb Rat every 15 s, Siege Workshop a Ram every 10 s', () => {
  for (const [champ, bid, unit, every] of [['rat_king', 'firework_stand', 'bomb_rat', 15], ['lancelot', 'siege_workshop', 'battering_ram', 10]]) {
    const sim = setup({ L: champ });
    const r = sim.command('L', { type: 'place', building: bid, x: 100, y: 300 });
    check(r.ok, champ + ' can build ' + bid);
    const b = sim.byId.get(r.id); until(sim, () => b.complete, 2000);
    const t0 = sim.tickCount, spawns = [];
    until(sim, () => { const n = sim.sides.L.stats.unitsSpawned[unit] || 0; if (n > spawns.length) spawns.push(sim.tickCount); return spawns.length >= 3; }, 5000);
    eq(spawns.map(t => (t - t0) / sim.tps).join(','), [every, every * 2, every * 3].join(','), bid + ' spawn times (s)');
    const other = champ === 'rat_king' ? 'siege_workshop' : 'firework_stand';
    eq(sim.command('L', { type: 'place', building: other, x: 100, y: 100 }).reason, 'not_available_to_champion', champ + ' cannot build ' + other);
  }
});

test('Giant Rat: +1 attack per two nearby regular rats (4 rats → +2)', () => {
  const sim = setup();
  const gid = sim.command('L', { type: 'sbSpawn', unit: 'giant_rat', x: 600, y: 200 }).id;
  const gnt = sim.byId.get(gid);
  eq(sim.unitAttackValue(gnt, null), 5, 'base 5 with no rats');
  const pts = [[620, 200], [580, 200], [600, 185], [600, 215]];
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: pts[0][0], y: pts[0][1] });
  eq(sim.unitAttackValue(gnt, null), 5, '1 rat → +0');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: pts[1][0], y: pts[1][1] });
  eq(sim.unitAttackValue(gnt, null), 6, '2 rats → +1');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: pts[2][0], y: pts[2][1] });
  eq(sim.unitAttackValue(gnt, null), 6, '3 rats → +1');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: pts[3][0], y: pts[3][1] });
  eq(sim.unitAttackValue(gnt, null), 7, '4 rats → +2 (attack 7)');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 680, y: 200 });
  eq(sim.unitAttackValue(gnt, null), 7, 'rat 80 du away (outside 60 du pack radius) not counted');
  sim.command('R', { type: 'sbSpawn', unit: 'rat', x: 605, y: 205 });
  eq(sim.unitAttackValue(gnt, null), 7, 'enemy rats not counted');
});

test('Swordsman: Shield raises armor 2 → 5 (existing units too, per provisional rule) and reduces tower damage', () => {
  const sim = setup({ L: 'lancelot', R: 'rat_king' });
  bigNexus(sim, 'R');
  const b = sim.command('L', { type: 'sbPlace', building: 'barracks', x: 100, y: 300, complete: true });
  const early = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'swordsman', x: 150, y: 100 }).id);
  eq(early.armor, 2, 'base armor 2');
  sim.command('L', { type: 'upgrade', structureId: b.id, upgradeId: 'shield_upgrade' });
  until(sim, () => sim.sides.L.upgrades.shield_upgrade, 2000);
  eq(early.armor, 5, 'already-spawned swordsman upgraded (applyToExisting: true)');
  const late = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'swordsman', x: 600, y: 200 }).id);
  eq(late.armor, 5, 'new swordsman armor 5');
  const tower = sim.byId.get(sim.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1060, y: 120, complete: true }).id);
  const s2 = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'swordsman', x: 1040, y: 200 }).id);
  until(sim, () => s2.hp < 50, 200);
  eq(50 - s2.hp, 5, 'tower 10 attack vs armor 5 → 5 damage');
  void tower;

  const cfg = cfgNoResources();
  cfg.upgrades.find(u => u.id === 'shield_upgrade').effect.applyToExisting = false;
  const sim2 = setup({ cfg, L: 'lancelot', R: 'rat_king' });
  const b2 = sim2.command('L', { type: 'sbPlace', building: 'barracks', x: 100, y: 300, complete: true });
  const old = sim2.byId.get(sim2.command('L', { type: 'sbSpawn', unit: 'swordsman', x: 150, y: 100 }).id);
  sim2.command('L', { type: 'upgrade', structureId: b2.id, upgradeId: 'shield_upgrade' });
  until(sim2, () => sim2.sides.L.upgrades.shield_upgrade, 2000);
  eq(old.armor, 2, 'with applyToExisting:false, existing swordsman keeps armor 2');
  run(sim2, 300);
  const nu = sim2.ents.filter(e => e.kind === 'unit' && e.def === 'swordsman' && e.id > old.id && e.bornTick > 600).pop();
  check(nu && nu.armor === 5, 'swordsman spawned after research has armor 5');
});

// ------------------------------------------------------------------ roles & routing
test('Roles: normal troops pass enemy troops and ignore towers/production; hostile hits units; siege hits tower → wall → Nexus', () => {
  const sim = setup();
  const a = sim.byId.get(sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 600, y: 200 }).id);
  const b = sim.byId.get(sim.command('R', { type: 'sbSpawn', unit: 'rat', x: 640, y: 200 }).id);
  run(sim, 200);
  eq(a.hp + b.hp, 100, 'opposing normal rats passed each other unharmed');
  const hut = sim.byId.get(sim.command('R', { type: 'sbPlace', building: 'rat_hut', x: 1080, y: 150, complete: true }).id);
  run(sim, 1500);
  eq(hut.hp, hut.maxHp, 'normal rat ignored production building on its path');
  check(sim.sides.L.stats.unitDamage.nexus > 0, 'normal rat reached and damaged the Nexus');

  const s2 = setup();
  const prey = s2.byId.get(s2.command('R', { type: 'sbSpawn', unit: 'rat', x: 700, y: 200 }).id);
  s2.command('L', { type: 'sbSpawn', unit: 'test_hostile', x: 660, y: 200 });
  run(s2, 60);
  check(prey.hp < 50 || prey.removed, 'hostile test unit attacked an enemy unit');

  const s3 = setup();
  bigNexus(s3, 'R');
  const tower = s3.byId.get(s3.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1060, y: 280, complete: true }).id);
  s3.command('R', { type: 'sbSetStat', id: tower.id, stat: 'attack', value: 0 });
  s3.command('R', { type: 'sbSetStat', id: tower.id, stat: 'bonusAttack', value: -1000 });
  const wall = s3.byId.get(s3.command('R', { type: 'sbPlace', building: 'wood_wall', x: 1060, y: 120, complete: true }).id);
  const sg = s3.byId.get(s3.command('L', { type: 'sbSpawn', unit: 'test_siege', x: 1010, y: 200 }).id);
  s3.command('L', { type: 'sbSetStat', id: sg.id, stat: 'hp', value: 1e6 });
  until(s3, () => tower.hp < tower.maxHp || wall.hp < wall.maxHp, 2000);
  check(tower.hp < tower.maxHp && wall.hp === wall.maxHp, 'siege hit the tower first');
  until(s3, () => tower.removed, 5000);
  until(s3, () => wall.hp < wall.maxHp || s3.sides.L.stats.unitDamage.nexus > 0, 4000);
  check(wall.hp < wall.maxHp && s3.sides.L.stats.unitDamage.nexus === 0, 'then the wall (before the Nexus)');
  until(s3, () => wall.removed, 5000);
  until(s3, () => s3.sides.L.stats.unitDamage.nexus > 0, 4000);
  check(s3.sides.L.stats.unitDamage.nexus > 0, 'then the Nexus');
});

function wallLine(sim, side, x, yFrom, yTo) { // vertical 10x40 segments
  const ids = [];
  for (let y = yFrom; y < yTo; y += 40) {
    const r = sim.command(side, { type: 'sbPlace', building: 'wood_wall', x: x, y: y + 20, rot: true, complete: true });
    if (!r.ok) throw new Error('wall place failed ' + r.reason + ' at ' + y);
    ids.push(r.id);
  }
  return ids;
}
test('Routing: troops take an alternative path around walls and never break them', () => {
  const sim = setup();
  bigNexus(sim, 'R');
  const walls = wallLine(sim, 'R', 1085, 0, 360); // gap at y 360-400
  eq(sim.routeStatus('R'), 'open', 'route still open via gap');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 950, y: 200 });
  until(sim, () => sim.sides.L.stats.unitDamage.nexus > 0, 6000);
  check(sim.sides.L.stats.unitDamage.nexus > 0, 'rat reached the Nexus by going around');
  eq(sim.sides.L.stats.unitDamage.walls, 0, 'no wall damage while an open route exists');
  check(walls.every(id => sim.byId.get(id).hp === 100), 'all walls intact');
});

test('Routing: a completely blocked route makes normal troops breach a wall, then continue', () => {
  const sim = setup();
  bigNexus(sim, 'R');
  const ids = wallLine(sim, 'R', 1005, 160, 240);
  eq(sim.routeStatus('R'), 'blocked_breach', 'route blocked → breach mode');
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 900, y: 200 });
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 880, y: 210 });
  until(sim, () => ids.some(id => !sim.byId.get(id)), 6000);
  check(ids.some(id => !sim.byId.get(id)), 'a blocking wall was destroyed');
  eq(sim.routeStatus('R'), 'open', 'route open after breach');
  until(sim, () => sim.sides.L.stats.unitDamage.nexus > 0, 3000);
  check(sim.sides.L.stats.unitDamage.nexus > 0, 'troops continued to the Nexus');
  // Determinism of the breach choice
  const again = setup(); bigNexus(again, 'R'); const ids2 = wallLine(again, 'R', 1005, 160, 240);
  again.command('L', { type: 'sbSpawn', unit: 'rat', x: 900, y: 200 }); again.command('L', { type: 'sbSpawn', unit: 'rat', x: 880, y: 210 });
  until(again, () => ids2.some(id => !again.byId.get(id)), 6000);
  eq(ids2.findIndex(id => !again.byId.get(id)), ids.findIndex(id => !sim.byId.get(id)), 'same wall breached on rerun');
});

test('Routing: friendly walls act as gates; buildings may not seal the route', () => {
  const sim = setup();
  bigNexus(sim, 'R');
  wallLine(sim, 'L', 395, 160, 240); // L walls its own bridge mouth
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 300, y: 200 });
  until(sim, () => sim.sides.L.stats.unitDamage.nexus > 0, 6000);
  eq(sim.sides.L.stats.unitDamage.walls, 0, 'own troops pass own walls without breaking them');
  check(sim.sides.L.stats.unitDamage.nexus > 0, 'own troops still reached the enemy Nexus');
  const s2 = setup();
  const a = s2.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1015, y: 185, complete: true });
  check(a.ok, 'first tower at bridge mouth allowed');
  const b = s2.command('R', { type: 'sbPlace', building: 'archer_tower', x: 1015, y: 215, complete: true });
  eq(b.reason, 'would_seal_route', 'second tower sealing the bridge rejected');
});

// ------------------------------------------------------------------ match end
test('Nexus elimination ends the match with the decision recorded', () => {
  const sim = setup();
  for (let i = 0; i < 30; i++) sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 1120 + (i % 3) * 8, y: 180 + Math.floor(i / 3) * 5 });
  until(sim, () => sim.result, 3000);
  check(sim.result, 'match ended');
  eq(sim.result.winner, 'L', 'L wins'); eq(sim.result.decidedBy, 'nexus_destroyed', 'decided by');
  eq(nexus(sim, 'R').hp <= 0, true, 'R Nexus at 0');
  check(sim.log.some(e => e.type === 'end' && /nexus_destroyed/.test(e.text)), 'end log records how it was decided');
  check(!sim.tick(), 'no further ticks after the end');
});

test('Timeout: higher Nexus HP wins, equal HP draws, editable draw rule; stall flagged', () => {
  const c1 = cfgNoResources(); c1.match.timeLimit = 20;
  const a = setup({ cfg: c1 }); run(a, 1000);
  eq(a.result && a.result.decidedBy, 'timeout_equal_nexus_hp_draw', 'equal HP → draw');
  eq(a.result.elapsed, 20, 'ended at the time limit');
  check(a.result.stalls.indexOf('both_nexuses_undamaged_until_timeout') >= 0, 'stall flag for undamaged Nexuses');
  const b = setup({ cfg: c1 }); b.command('R', { type: 'sbSetStat', id: nexus(b, 'R').id, stat: 'hp', value: 900 }); run(b, 1000);
  eq(b.result.winner, 'L', 'higher remaining Nexus HP wins'); eq(b.result.decidedBy, 'timeout_higher_nexus_hp', 'decided by');
  const c2 = cfgNoResources(); c2.match.timeLimit = 20; c2.match.timeoutRule = 'draw';
  const d = setup({ cfg: c2 }); d.command('R', { type: 'sbSetStat', id: nexus(d, 'R').id, stat: 'hp', value: 900 }); run(d, 1000);
  eq(d.result.decidedBy, 'timeout_draw_rule', 'draw rule overrides HP');
});

// ------------------------------------------------------------------ economy
test('Gathering: a rock yields 2 stone per strike (5 strikes), a straw bundle yields 5 at once', () => {
  const sim = setup({ cfg: FF.makeBaseline(), res: { stone: 0, straw: 0, wood: 0 } });
  const c = champ(sim);
  const rock = sim.ents.filter(e => e.kind === 'resource' && e.res === 'stone' && e.platform === 'L').sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  sim.command('L', { type: 'work', targetId: rock.id });
  const gains = []; let last = 0;
  until(sim, () => { if (sim.sides.L.res.stone !== last) { gains.push(sim.sides.L.res.stone - last); last = sim.sides.L.res.stone; } return rock.amount === 0; }, 5000);
  eq(gains.join(','), '2,2,2,2,2', 'stone per strike');
  check(!champ(sim).work, 'work ends when the rock is empty');
  const straw = sim.ents.find(e => e.kind === 'resource' && e.res === 'straw' && e.platform === 'L');
  sim.command('L', { type: 'work', targetId: straw.id });
  until(sim, () => straw.amount === 0, 5000);
  eq(sim.sides.L.res.straw, 5, 'bundle yields 5 straw');
  const enemyNode = sim.ents.find(e => e.kind === 'resource' && e.platform === 'R');
  eq(sim.command('L', { type: 'work', targetId: enemyNode.id }).reason, 'not_your_resource', 'cannot gather on enemy platform (provisional)');
  const R = sim.ents.filter(e => e.kind === 'resource' && e.platform === 'R').length, L = sim.ents.filter(e => e.kind === 'resource' && e.platform === 'L').length;
  eq(R, L, 'both platforms have the same node count (stone/straw/wood available to both factions)');
});

// ------------------------------------------------------------------ determinism, sides, replay
function strip(s) { const c = JSON.parse(JSON.stringify(s)); return c; }
test('Determinism: same seed + config → identical match; different seed → different map', () => {
  const cfg = FF.makeBaseline();
  const o = { seed: 42, sides: { L: { champion: 'rat_king' }, R: { champion: 'lancelot' } } };
  const a = FF.runHeadless(cfg, o).summary(), b = FF.runHeadless(cfg, o).summary();
  eq(JSON.stringify(strip(a)), JSON.stringify(strip(b)), 'identical summaries');
  const s1 = FF.createSim(cfg, { seed: 1 }), s2 = FF.createSim(cfg, { seed: 2 });
  const pos = (s) => s.ents.filter(e => e.kind === 'resource').map(e => e.x + ',' + e.y).join(';');
  check(pos(s1) !== pos(s2), 'resource layout differs by seed');
  const left = s1.ents.filter(e => e.kind === 'resource' && e.platform === 'L').map(e => e.res + (s1.geom.worldW - e.x) + ',' + e.y).sort().join(';');
  const right = s1.ents.filter(e => e.kind === 'resource' && e.platform === 'R').map(e => e.res + e.x + ',' + e.y).sort().join(';');
  eq(left, right, 'resource layout mirrored between sides');
});

test('Side symmetry: a mirror match with identical AI random streams is an exact mirror (no side bias in rules)', () => {
  const cfg = FF.makeBaseline();
  for (const ch of ['rat_king', 'lancelot']) {
    const s = FF.runHeadless(cfg, { seed: 2, sameStream: true, sides: { L: { champion: ch }, R: { champion: ch } } }).summary();
    eq(JSON.stringify(s.L.firsts), JSON.stringify(s.R.firsts), ch + ' first-event timings identical on both sides');
    eq(s.L.nexusHp, s.R.nexusHp, ch + ' Nexus HP identical');
    eq(JSON.stringify(s.L.stats.unitsSpawned), JSON.stringify(s.R.stats.unitsSpawned), ch + ' spawns identical');
    check(s.result.winner === null, ch + ' result is a draw');
  }
});

test('Each champion plays on each map side (AI, all three starter + experimental champions)', () => {
  const cfg = FF.makeBaseline();
  for (const [a, b] of [['rat_king', 'lancelot'], ['lancelot', 'rat_king'], ['x_forgewarden', 'rat_king'], ['rat_king', 'x_forgewarden']]) {
    const s = FF.runHeadless(cfg, { seed: 5, sides: { L: { champion: a }, R: { champion: b } } }).summary();
    for (const k of ['L', 'R']) {
      check(s[k].firsts.production != null && s[k].firsts.tower != null && s[k].firsts.spawn != null, a + ' vs ' + b + ' side ' + k + ' (' + s[k].champion + ') built tower, production and spawned');
    }
    check(s.result, a + ' vs ' + b + ' finished');
  }
});

test('Replay: recorded human commands reproduce the match exactly', () => {
  const cfg = FF.makeBaseline();
  const opts = { seed: 9, mode: 'skirmish', sides: { L: { champion: 'rat_king', controller: 'human' }, R: { champion: 'lancelot', controller: 'ai' } } };
  const sim = FF.createSim(cfg, opts);
  const bot = FF.createAI(sim, 'L', 'rush'); // scripted stand-in for a human, issuing ordinary commands
  const ai = FF.createAI(sim, 'R', 'balanced');
  let n = 0;
  while (!sim.result && n++ < 20000) { bot.update(); ai.update(); if (sim.phase === 'running') sim.tick(); }
  const exp = FF.matchConfigExport(sim);
  check(exp.commands.length > 10, 'human commands recorded (' + exp.commands.length + ')');
  const json = JSON.parse(JSON.stringify(exp));
  const re = FF.runHeadless(json.config, { seed: json.seed, mode: json.mode, sides: json.sides, replayCommands: json.commands });
  eq(JSON.stringify(re.summary().result), JSON.stringify(sim.summary().result), 'same result');
  eq(JSON.stringify(re.summary().L.stats), JSON.stringify(sim.summary().L.stats), 'same L stats');
  eq(re.tickCount, sim.tickCount, 'same length');
});

// ------------------------------------------------------------------ editor data
test('Editor data: custom champion + unit + building export, re-import and play a match', () => {
  const cfg = FF.makeBaseline();
  const u = FF.clone(FF.TEMPLATES.unit); Object.assign(u, { id: 'qa_brute', name: 'QA Brute', hp: 90, moveSpeed: 8, attack: 5 });
  const b = FF.clone(FF.TEMPLATES.building); Object.assign(b, { id: 'qa_den', name: 'QA Den', produces: 'qa_brute', spawnInterval: 14 });
  const c = FF.clone(FF.TEMPLATES.champion); Object.assign(c, { id: 'qa_chief', name: 'QA Chief', productionBuildings: ['qa_den'], passives: [{ kind: 'spawn_interval_mult', value: 0.9 }] });
  cfg.units.push(u); cfg.buildings.push(b); cfg.champions.push(c);
  check(FF.validateConfig(cfg).ok, 'custom roster validates');
  const text = JSON.stringify(FF.rosterExport(cfg));
  const imp = FF.parseRosterImport(text);
  check(imp.ok, 'export re-imports');
  const s = FF.runHeadless(imp.config, { seed: 3, sides: { L: { champion: 'qa_chief' }, R: { champion: 'rat_king' } } }).summary();
  check((s.L.stats.unitsSpawned.qa_brute || 0) > 0, 'custom unit spawned in a match (' + (s.L.stats.unitsSpawned.qa_brute || 0) + ')');
});

test('Editor data: invalid imports are rejected and never touch the current roster', () => {
  const current = FF.makeBaseline(); const before = JSON.stringify(current);
  const bad1 = FF.clone(current); bad1.champions[0].productionBuildings = ['missing_building'];
  const bad2 = FF.clone(current); bad2.units[0].hp = -5;
  const bad3 = FF.clone(current); bad3.champions[0].passives = [{ kind: 'laser_eyes', value: 1 }];
  const bad4 = FF.clone(current); delete bad4.schemaVersion;
  const bad5 = FF.clone(current); bad5.units.push(FF.clone(bad5.units[0]));
  const cases = [['missing reference', JSON.stringify(bad1), /missing building/], ['negative HP', JSON.stringify(bad2), /hp: must be/],
    ['unsupported passive', JSON.stringify(bad3), /unsupported passive/], ['no schema', JSON.stringify(bad4), /schemaVersion/],
    ['duplicate id', JSON.stringify(bad5), /duplicate id/], ['not JSON', '{oops', /JSON parse error/]];
  for (const [name, text, re] of cases) {
    const r = FF.parseRosterImport(text);
    check(!r.ok && r.errors.some(e => re.test(e)), name + ' rejected (' + (r.errors || [])[0] + ')');
  }
  eq(JSON.stringify(current), before, 'current roster unchanged');
});

test('Sandbox overrides are labelled in summary, CSV and match export', () => {
  const sim = setup();
  sim.command('L', { type: 'sbSpawn', unit: 'rat', x: 300, y: 200 });
  const sum = sim.summary();
  check(sum.sandboxModified && sum.sandboxOverrides.length >= 1, 'summary flags sandbox overrides');
  const csv = FF.summariesToCsv([{ summary: sum, matchId: 't' }], sim.cfg);
  const [h, row] = csv.trim().split('\n');
  const cols = h.split(','), vals = row.split(',');
  eq(vals[cols.indexOf('sandbox_modified')], 'yes', 'CSV sandbox_modified');
  check(FF.matchConfigExport(sim).sandboxModified === true, 'match export flags sandbox');
  const sk = FF.createSim(FF.makeBaseline(), { seed: 1, mode: 'skirmish' });
  eq(sk.command('L', { type: 'sbSpawn', unit: 'rat', x: 300, y: 200 }).reason, 'sandbox_only', 'sandbox commands refused outside sandbox');
});

// ------------------------------------------------------------------ write
const pass = results.filter(r => r.ok).length;
console.log('\n' + pass + '/' + results.length + ' tests passed');
fs.writeFileSync(path.join(__dirname, 'test-results.json'), JSON.stringify({ ranAt: new Date().toISOString(), node: process.version, passed: pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
