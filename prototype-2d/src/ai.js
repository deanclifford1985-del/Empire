/* Forge & Fire — basic AI. Reads sim state and issues the same commands a
 * human can (placeNexus, place, work, hammer, upgrade, moveTo). No cheats:
 * every command goes through sim.command validation. Data-driven so custom
 * champions from the editor work without code changes. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  const STRATEGIES = {
    balanced: { opening: ['P', 'T', 'P', 'U'], loop: ['T', 'P'], split: { health_hammer: 15, attack_hammer: 15 }, repairBelow: 0.6 },
    rush: { opening: ['P', 'P', 'P', 'U'], loop: ['P', 'P', 'T'], split: { health_hammer: 0, attack_hammer: 30 }, repairBelow: 0.4 },
    turtle: { opening: ['T', 'P', 'T', 'U'], loop: ['T', 'P', 'T'], split: { health_hammer: 15, attack_hammer: 15 }, repairBelow: 0.8 }
  };

  // opts.sameStream: both sides draw identical random numbers (symmetry tests only).
  function createAI(sim, side, strategyName, opts) {
    opts = opts || {};
    const strat = STRATEGIES[strategyName] || STRATEGIES.balanced;
    const rng = FF.makeRng((sim.seed ^ (opts.sameStream ? 0x1234567 : side === 'L' ? 0x1234567 : 0x7654321)) >>> 0);
    const S = sim.sides[side];
    const champDef = sim.defs.champions.get(S.champion);
    const prodIds = champDef.productionBuildings.slice();
    const upgradeIds = [];
    for (const b of prodIds) for (const g of sim.defs.buildings.get(b).upgrades) upgradeIds.push(g);
    const ai = { side, strategy: strategyName, stepIndex: 0, delay: 0, placedCount: 0, lastNote: '', idleTicks: 0 };
    const towerId = sim.m.commonBuildings.find(b => sim.defs.buildings.get(b).category === 'tower') || null;
    let prodRot = 0, upgRot = 0;
    const jitter = { x: rng.range(-15, 15), y: rng.range(-25, 25) };

    function stepAt(i) {
      const o = strat.opening;
      if (i < o.length) return o[i];
      return strat.loop[(i - o.length) % strat.loop.length];
    }
    function resolveStep(code) {
      if (code === 'P') { if (!prodIds.length) return null; const id = prodIds[prodRot % prodIds.length]; return { type: 'build', building: id, code }; }
      if (code === 'T') return towerId ? { type: 'build', building: towerId, code } : null;
      if (code === 'U') { if (!upgradeIds.length) return null; return { type: 'upgrade', upgrade: upgradeIds[upgRot % upgradeIds.length], code }; }
      return null;
    }
    const mine = (pred) => sim.ents.filter(e => e.kind === 'structure' && e.side === side && pred(e));
    function deficit(cost) {
      let best = null, bd = 0;
      for (const r of FF.ENUMS.resources) { const d = (cost[r] || 0) - (S.res[r] || 0); if (d > bd) { bd = d; best = r; } }
      return best;
    }
    function gather(res) {
      const c = sim.byId.get(S.championId);
      let best = null, bd = Infinity;
      for (const e of sim.ents) {
        if (e.kind !== 'resource' || e.res !== res || e.amount <= 0) continue;
        if (sim.m.gatherOwnPlatformOnly && e.platform !== side) continue;
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d < bd || (d === bd && e.id < best.id)) { bd = d; best = e; }
      }
      if (!best) return false;
      return sim.command(side, { type: 'work', targetId: best.id }).ok;
    }
    function gatherFor(cost) {
      const r = deficit(cost);
      if (!r) return true;
      if (gather(r)) return true;
      // Needed node type is depleted: stockpile anything else useful meanwhile.
      for (const o of FF.ENUMS.resources) if (o !== r && gather(o)) return true;
      return false;
    }
    function findSlot(buildingId) {
      const def = sim.defs.buildings.get(buildingId);
      const nx = sim.byId.get(S.nexusId), f = side === 'L' ? 1 : -1;
      const P = sim.geom.platforms[side];
      let tx, ty;
      if (def.category === 'tower') { tx = nx.x + f * (80 + jitter.x); ty = nx.y + jitter.y * 0.5; }
      else { tx = nx.x - f * (95 + jitter.x); ty = nx.y + jitter.y; }
      const cands = [];
      // Candidate grid and tie-breaks are expressed in side-relative coordinates
      // (fx = distance from own back edge) so left and right AIs behave as mirror images.
      for (let k = 20; k <= (P.x1 - P.x0) - 20; k += 20) for (let y = P.y0 + 20; y <= P.y1 - 20; y += 20) {
        const x = side === 'L' ? P.x0 + k : P.x1 - k;
        cands.push({ x, y, fx: k, s: Math.round(Math.hypot(x - tx, y - ty) * 1000) / 1000 });
      }
      cands.sort((a, b) => a.s - b.s || a.fx - b.fx || a.y - b.y);
      const others = mine(() => true).map(e => e.rect).concat(sim.ents.filter(e => e.kind === 'structure' && e.side !== side).map(e => e.rect));
      let fallback = null;
      for (const p of cands) {
        const v = sim.validatePlacement(side, buildingId, p.x, p.y, false);
        if (!v.ok) continue;
        const g = 12, r = v.rect, grown = { x0: r.x0 - g, y0: r.y0 - g, x1: r.x1 + g, y1: r.y1 + g };
        if (!others.some(o => FF.rectsOverlap(o, grown))) return p;
        if (!fallback) fallback = p;
      }
      return fallback;
    }
    function workTarget() { const c = sim.byId.get(S.championId); return c && c.work ? sim.byId.get(c.work.targetId) : null; }

    ai.update = function () {
      if (sim.result) return;
      if (!S.nexusId) { sim.command(side, { type: 'placeNexus' }); return; }
      if (sim.phase !== 'running') return;
      const c = sim.byId.get(S.championId);
      if (!c || c.dead) return;
      // Hammer choice for an in-progress hammer-built structure (e.g. 15/15 split).
      const wt = workTarget();
      if (wt && wt.kind === 'structure' && !wt.complete) {
        const d = sim.defs.buildings.get(wt.def);
        if (d.construction.method === 'hammer_strikes') {
          const want = (wt.toolStrikes.health_hammer || 0) < strat.split.health_hammer ? 'health_hammer' : 'attack_hammer';
          const owned = champDef.starterTools.indexOf(want) >= 0 ? want : champDef.starterTools[0];
          if (owned && c.hammer !== owned) sim.command(side, { type: 'hammer', tool: owned });
        }
      }
      if (c.work || c.path) { ai.idleTicks = 0; return; }
      if (ai.delay > 0) { ai.delay--; return; }
      ai.delay = rng.int(0, 8);
      decide(c);
    };

    function decide(c) {
      // 1. Finish any of our strike-built sites.
      const site = mine(e => !e.complete && ['strikes', 'hammer_strikes'].indexOf(sim.defs.buildings.get(e.def).construction.method) >= 0)
        .sort((a, b) => a.id - b.id)[0];
      if (site) { if (sim.command(side, { type: 'work', targetId: site.id }).ok) return; }
      // 2. Repair damaged structures.
      const hurt = mine(e => e.complete && e.cat !== 'nexus' && sim.defs.buildings.get(e.def).repairable && e.hp < e.maxHp * strat.repairBelow)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id)[0];
      if (hurt && sim.command(side, { type: 'work', targetId: hurt.id }).ok) return;
      // 3. Build order.
      for (let guard = 0; guard < 6; guard++) {
        const step = resolveStep(stepAt(ai.stepIndex));
        if (!step) { ai.stepIndex++; continue; }
        if (step.type === 'build') {
          const def = sim.defs.buildings.get(step.building);
          if ((def.unlockAtSeconds || 0) > sim.time()) { ai.stepIndex++; continue; }
          const affordable = FF.ENUMS.resources.every(r => (S.res[r] || 0) >= (def.cost[r] || 0));
          if (!affordable) { if (!gatherFor(def.cost)) ai.delay = 20; return; }
          const slot = findSlot(step.building);
          if (!slot) { ai.lastNote = 'no slot for ' + step.building; ai.stepIndex++; continue; }
          const r = sim.command(side, { type: 'place', building: step.building, x: slot.x, y: slot.y, rot: false });
          if (!r.ok) { ai.lastNote = 'place failed: ' + r.reason; ai.stepIndex++; continue; }
          ai.stepIndex++; ai.placedCount++;
          if (step.code === 'P') prodRot++;
          const m = def.construction.method;
          if (m === 'strikes' || m === 'hammer_strikes') sim.command(side, { type: 'work', targetId: r.id });
          return;
        }
        if (step.type === 'upgrade') {
          const g = sim.defs.upgrades.get(step.upgrade);
          const host = mine(e => e.def === g.building && e.complete && !e.research &&
            (g.scope === 'building' ? !e.upgradesDone[g.id] : !(S.upgrades[g.id] || S.researching[g.id]))).sort((a, b) => a.id - b.id)[0];
          const anyHost = mine(e => e.def === g.building).length > 0;
          const done = g.scope === 'player' && (S.upgrades[g.id] || S.researching[g.id]);
          if (done || !anyHost) { ai.stepIndex++; upgRot++; continue; }
          if (!host) { // host still building: gather meanwhile
            if (!gatherFor(g.cost)) ai.delay = 20; return;
          }
          const affordable = FF.ENUMS.resources.every(r => (S.res[r] || 0) >= (g.cost[r] || 0));
          if (!affordable) { if (!gatherFor(g.cost)) ai.delay = 20; return; }
          const r = sim.command(side, { type: 'upgrade', structureId: host.id, upgradeId: g.id });
          ai.stepIndex++; upgRot++;
          if (!r.ok) ai.lastNote = 'upgrade failed: ' + r.reason;
          return;
        }
      }
      ai.idleTicks++;
    }
    return ai;
  }

  // Run a full headless match (no rendering). Human sides are not allowed here.
  function runHeadless(cfg, opts) {
    const sim = FF.createSim(cfg, Object.assign({}, opts, { fx: false }));
    const ais = {};
    for (const k of ['L', 'R']) {
      const so = sim.sides[k];
      if (so.controller === 'ai') ais[k] = createAI(sim, k, so.strategy, { sameStream: opts.sameStream });
    }
    sim.autoPlaceIdle();
    const replay = opts.replayCommands ? opts.replayCommands.slice() : null;
    let guard = 0;
    const maxTicks = sim.T(sim.m.timeLimit) + 10;
    while (!sim.result && guard++ < maxTicks + 5) {
      if (replay) while (replay.length && replay[0].tick === sim.tickCount) { const c = replay.shift(); if (!ais[c.side]) sim.command(c.side, c.cmd); }
      for (const k of ['L', 'R']) if (ais[k]) ais[k].update();
      if (sim.phase === 'placement') { if (guard > 3) break; continue; }
      sim.tick();
    }
    return sim;
  }

  Object.assign(FF, { createAI, runHeadless, AI_STRATEGIES: STRATEGIES });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
