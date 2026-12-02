/* Forge & Fire — deterministic match simulation (rules only, no rendering).
 * Fixed tick (match.tickRate per second). Every player/AI/sandbox action is a
 * command validated here, so humans and AI follow identical rules. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});
  const OTHER = { L: 'R', R: 'L' };

  function createSim(cfgIn, opts) {
    opts = opts || {};
    const cfg = FF.clone(cfgIn);
    const v = FF.validateConfig(cfg);
    if (!v.ok) throw new Error('Invalid config: ' + v.errors.slice(0, 5).join('; '));
    const m = cfg.match;
    const tps = m.tickRate, dt = 1 / tps;
    const T = (sec) => Math.max(0, Math.round(sec * tps));
    const defs = {
      champions: new Map(cfg.champions.map(e => [e.id, e])),
      units: new Map(cfg.units.map(e => [e.id, e])),
      buildings: new Map(cfg.buildings.map(e => [e.id, e])),
      upgrades: new Map(cfg.upgrades.map(e => [e.id, e]))
    };
    const geom = FF.makeGeometry(m);
    const grid = new FF.Grid(geom, m.pathCellSize);
    const seed = FF.seedFrom(opts.seed == null ? 1 : opts.seed);
    const worldRng = FF.makeRng(seed);

    const sim = {
      cfg, m, defs, geom, grid, tps, dt, T, seed, seedInput: opts.seed == null ? 1 : opts.seed,
      mode: opts.mode || 'skirmish', label: opts.label || '',
      tickCount: 0, phase: 'placement', paused: false,
      ents: [], byId: new Map(), nextId: 1,
      sides: {}, fields: null, fieldsDirty: true,
      log: [], fx: [], fxEnabled: !!opts.fx, commands: [], sandboxOverrides: [],
      result: null, damageQueue: [], counters: { strikes: 0, ticksAdvanced: 0 },
      firstContact: null
    };
    sim.time = () => sim.tickCount / tps;

    // ---------------------------------------------------------- sides
    for (const key of ['L', 'R']) {
      const so = (opts.sides && opts.sides[key]) || {};
      const champId = so.champion || (key === 'L' ? 'rat_king' : 'lancelot');
      const champ = defs.champions.get(champId);
      if (!champ) throw new Error('Unknown champion ' + champId);
      const start = FF.clone(so.startResources || m.startingResources);
      for (const r of FF.ENUMS.resources) start[r] = start[r] || 0;
      const passives = {};
      for (const p of champ.passives) {
        if (/_mult$/.test(p.kind)) passives[p.kind] = (passives[p.kind] || 1) * p.value;
        else passives[p.kind] = (passives[p.kind] || 0) + p.value;
      }
      sim.sides[key] = {
        key, enemy: OTHER[key], champion: champId, faction: champ.name,
        controller: so.controller || 'ai', strategy: so.strategy || 'balanced',
        res: start, startResources: FF.clone(start),
        nexusId: 0, championId: 0, passives,
        upgrades: {}, researching: {},
        stats: {
          spent: { stone: 0, straw: 0, wood: 0 }, spentBy: { structures: 0, upgrades: 0, repair: 0 },
          gathered: { stone: 0, straw: 0, wood: 0 },
          built: {}, placed: {}, unitsSpawned: {}, unitsLost: {}, kills: 0,
          unitDamage: { nexus: 0, structures: 0, walls: 0, units: 0 }, towerDamage: 0, towerShots: 0, towerKills: 0,
          strikes: { build: 0, gather: 0, repair: 0 }, stuckUnitTicks: 0, detonations: 0
        },
        firsts: { tower: null, production: null, spawn: null, bridgeCrossing: null, nexusDamage: null, contact: null },
        nexusMilestone: 10
      };
    }
    const passive = (side, kind, dflt) => { const v = sim.sides[side].passives[kind]; return v === undefined ? dflt : v; };

    // ---------------------------------------------------------- helpers
    function log(side, type, text, data) {
      sim.log.push({ t: +(sim.time().toFixed(2)), tick: sim.tickCount, side: side || '', type, text, data: data || null });
    }
    function fx(e) { if (sim.fxEnabled) { e.tick = sim.tickCount; sim.fx.push(e); } }
    function add(e) { e.id = sim.nextId++; sim.ents.push(e); sim.byId.set(e.id, e); return e; }
    function remove(e) {
      e.removed = true; sim.byId.delete(e.id);
      const i = sim.ents.indexOf(e); if (i >= 0) sim.ents.splice(i, 1);
    }
    const structures = () => sim.ents.filter(e => e.kind === 'structure');
    function canAfford(side, cost) { const r = sim.sides[side].res; return FF.ENUMS.resources.every(k => (r[k] || 0) >= (cost[k] || 0)); }
    function pay(side, cost, bucket) {
      const s = sim.sides[side];
      for (const k of FF.ENUMS.resources) { const c = cost[k] || 0; s.res[k] -= c; s.stats.spent[k] += c; s.stats.spentBy[bucket] += c; }
    }
    function costStr(c) { return FF.ENUMS.resources.filter(k => c[k]).map(k => c[k] + ' ' + k).join(' + ') || 'free'; }
    // Snap footprints to the path grid. The x snap is done in side-relative
    // coordinates so identical inputs on mirrored sides give mirrored rects.
    function rectFor(def, x, y, rot, side) {
      let w = def.footprint.w, h = def.footprint.h; if (rot) { const t = w; w = h; h = t; }
      const cs = m.pathCellSize;
      let x0;
      if (side === 'R') { const xm = geom.worldW - x; const x0m = Math.round((xm - w / 2) / cs) * cs; x0 = geom.worldW - x0m - w; }
      else x0 = Math.round((x - w / 2) / cs) * cs;
      const y0 = Math.round((y - h / 2) / cs) * cs;
      return { x0, y0, x1: x0 + w, y1: y0 + h, w, h };
    }
    function refreshOccupancy() { grid.setOccupancy(structures()); sim.fieldsDirty = true; }

    function recomputeFields() {
      sim.fields = {};
      for (const target of ['L', 'R']) {
        const nx = sim.byId.get(sim.sides[target].nexusId);
        if (!nx) { sim.fields[target] = null; continue; }
        const marcher = OTHER[target];
        const openMode = FF.modeFor(marcher, false), breachMode = FF.modeFor(marcher, true);
        const goalsOpen = [], goalsBreach = [];
        const nCells = new Set(grid.cellsInRect(nx.rect));
        for (const ci of nCells) for (const [dc, dr] of FF.DIRS) {
          const c = ci % grid.cols + dc, r = Math.floor(ci / grid.cols) + dr;
          if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
          const ni = r * grid.cols + c; if (nCells.has(ni)) continue;
          if (FF.passable(grid, ni, openMode)) goalsOpen.push(ni);
          if (FF.passable(grid, ni, breachMode)) goalsBreach.push(ni);
        }
        sim.fields[target] = {
          openMode, breachMode,
          open: FF.flowField(grid, goalsOpen, openMode, m.wallBreachCellCost),
          breach: FF.flowField(grid, goalsBreach, breachMode, m.wallBreachCellCost)
        };
      }
      sim.fieldsDirty = false;
    }
    sim.routeStatus = function (target) { // for UI/tests: is the target nexus reachable without breaching?
      if (sim.fieldsDirty || !sim.fields) recomputeFields();
      const f = sim.fields[target]; if (!f) return 'no_nexus';
      const b = geom.bridge, i = grid.idx((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      if (f.open[i] < FF.INF) return 'open';
      if (f.breach[i] < FF.INF) return 'blocked_breach';
      return 'sealed';
    };
    sim.getFields = function () { if (sim.fieldsDirty || !sim.fields) recomputeFields(); return sim.fields; };

    // ---------------------------------------------------------- resources
    function layoutResources() {
      const W = geom.W, H = geom.H;
      const zones = [
        { x0: 0.06 * W, x1: 0.94 * W, y0: 0.05 * H, y1: 0.2 * H },
        { x0: 0.06 * W, x1: 0.94 * W, y0: 0.8 * H, y1: 0.95 * H },
        { x0: 0.04 * W, x1: 0.13 * W, y0: 0.27 * H, y1: 0.73 * H }
      ];
      const placed = [];
      const nd = geom.nexusDefault.L;
      for (const res of FF.ENUMS.resources) {
        const rc = m.resources[res];
        for (let k = 0; k < rc.nodesPerPlatform; k++) {
          let pos = null;
          for (let attempt = 0; attempt < 400 && !pos; attempt++) {
            const z = zones[worldRng.int(0, zones.length - 1)];
            const x = worldRng.range(z.x0, z.x1), y = worldRng.range(z.y0, z.y1);
            if (Math.hypot(x - nd.x, y - nd.y) < m.resourceMinNexusDistance) continue;
            if (y > geom.bridge.y0 - 20 && y < geom.bridge.y1 + 20 && x > W - 60) continue; // keep bridge mouth clear
            if (placed.some(p => Math.hypot(p.x - x, p.y - y) < p.r + rc.radius + 12)) continue;
            pos = { x, y };
          }
          if (!pos) { log('', 'warn', 'Could not place ' + res + ' node ' + (k + 1)); continue; }
          placed.push({ res, x: Math.round(pos.x), y: Math.round(pos.y), r: rc.radius });
        }
      }
      // Mirror onto the right platform so both sides get identical supply.
      for (const p of placed) {
        add({ kind: 'resource', res: p.res, x: p.x, y: p.y, r: p.r, amount: m.resources[p.res].amountPerNode, max: m.resources[p.res].amountPerNode, platform: 'L', respawnTicks: 0 });
      }
      for (const p of placed) {
        add({ kind: 'resource', res: p.res, x: geom.worldW - p.x, y: p.y, r: p.r, amount: m.resources[p.res].amountPerNode, max: m.resources[p.res].amountPerNode, platform: 'R', respawnTicks: 0 });
      }
    }
    layoutResources();

    // ---------------------------------------------------------- structures
    function makeStructure(side, def, rect, rot) {
      const s = add({
        kind: 'structure', side, def: def.id, cat: def.category, isWall: def.category === 'wall', rot: !!rot,
        rect, x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2,
        hp: def.hp, maxHp: def.hp, armor: def.armor, complete: false, progress: 0, required: 0,
        toolStrikes: {}, bonusAttack: 0, bonusHp: 0, spawnTimer: 0, spawnCount: 0, upgradesDone: {}, research: null,
        weaponCd: 0, targetId: 0, placedAt: sim.time(), completedAt: null
      });
      const c = def.construction;
      if (c.method === 'instant') s.required = 0;
      else if (c.method === 'timed') s.required = T(c.seconds * passive(side, 'timed_build_mult', 1));
      else s.required = c.strikes;
      return s;
    }
    function completeStructure(s) {
      const def = defs.buildings.get(s.def), side = sim.sides[s.side];
      s.complete = true; s.completedAt = sim.time(); s.completedTick = sim.tickCount;
      side.stats.built[s.def] = (side.stats.built[s.def] || 0) + 1;
      if (s.cat === 'production') {
        s.spawnTimer = T(def.spawnInterval * passive(s.side, 'spawn_interval_mult', 1));
        if (side.firsts.production == null) side.firsts.production = sim.time();
      }
      if (s.cat === 'tower' && side.firsts.tower == null) side.firsts.tower = sim.time();
      if (s.cat !== 'nexus') {
        const tb = s.cat === 'tower' ? ' (HP ' + s.maxHp + ', ATK ' + towerAttack(s) + ', +' + (s.bonusHp) + ' HP / +' + s.bonusAttack + ' ATK)' : '';
        log(s.side, 'complete', def.name + ' #' + s.id + ' complete' + tb);
      }
    }

    // Validation shared by players, AI and sandbox. Returns {ok, reason, rect}.
    function validatePlacement(side, def, x, y, rot, flags) {
      flags = flags || {};
      const S = sim.sides[side];
      if (def.category === 'nexus') {
        if (S.nexusId) return { ok: false, reason: 'nexus_already_placed' };
      } else {
        if (!S.nexusId) return { ok: false, reason: 'nexus_not_placed' };
        if (!flags.sandbox) {
          const ch = defs.champions.get(S.champion);
          const allowed = ch.productionBuildings.indexOf(def.id) >= 0 || m.commonBuildings.indexOf(def.id) >= 0;
          if (!allowed) return { ok: false, reason: 'not_available_to_champion' };
          if ((def.unlockAtSeconds || 0) > sim.time()) return { ok: false, reason: 'locked_until_' + def.unlockAtSeconds + 's' };
        }
      }
      const rect = rectFor(def, x, y, rot, side);
      let area = geom.platforms[side];
      if (def.category === 'nexus') { const g = m.nexusPlacementMargin; area = { x0: area.x0 + g, y0: area.y0 + g, x1: area.x1 - g, y1: area.y1 - g }; }
      if (!FF.rectInside(area, rect)) return { ok: false, reason: 'outside_own_platform', rect };
      for (const e of sim.ents) {
        if (e.kind === 'structure' && FF.rectsOverlap(e.rect, rect)) return { ok: false, reason: 'overlaps_structure', rect };
        if (e.kind === 'resource' && FF.distToRect(rect, e.x, e.y) < e.r) return { ok: false, reason: 'overlaps_resource', rect };
        if ((e.kind === 'unit' || (e.kind === 'champion' && !e.dead)) && FF.distToRect(rect, e.x, e.y) < e.r) return { ok: false, reason: 'occupied_by_unit', rect };
      }
      if (!flags.free && !canAfford(side, def.cost)) return { ok: false, reason: 'insufficient_resources', rect };
      if (def.category !== 'wall' && def.category !== 'nexus') {
        // Non-wall structures may never seal a pocket of the map (walls are breakable, buildings are not).
        const cells = grid.cellsInRect(rect);
        const saved = cells.map(i => grid.occ[i]);
        for (const i of cells) grid.occ[i] = -1;
        let total = 0;
        for (let i = 0; i < grid.n; i++) if (FF.passable(grid, i, FF.MODE_ALL_WALLS)) total++;
        const b = geom.bridge;
        const fl = FF.floodCount(grid, grid.idx((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), FF.MODE_ALL_WALLS);
        cells.forEach((i, k) => { grid.occ[i] = saved[k]; });
        if (fl.count !== total) return { ok: false, reason: 'would_seal_route', rect };
      }
      return { ok: true, rect };
    }
    sim.validatePlacement = (side, buildingId, x, y, rot, flags) => {
      const def = defs.buildings.get(buildingId); if (!def) return { ok: false, reason: 'unknown_building' };
      return validatePlacement(side, def, x, y, rot, flags);
    };

    function placeStructure(side, buildingId, x, y, rot, flags) {
      flags = flags || {};
      const def = defs.buildings.get(buildingId);
      if (!def) return { ok: false, reason: 'unknown_building' };
      const v = validatePlacement(side, def, x, y, rot, flags);
      if (!v.ok) return v;
      if (!flags.free) pay(side, def.cost, 'structures');
      const s = makeStructure(side, def, v.rect, rot);
      const S = sim.sides[side];
      S.stats.placed[def.id] = (S.stats.placed[def.id] || 0) + 1;
      if (def.category === 'nexus') S.nexusId = s.id;
      refreshOccupancy();
      if (def.construction.method === 'instant' || flags.complete) {
        if (flags.complete && def.construction.method !== 'instant') s.progress = s.required;
        completeStructure(s);
      }
      if (def.category !== 'nexus') log(side, 'place', def.name + ' #' + s.id + ' placed at (' + Math.round(s.x) + ', ' + Math.round(s.y) + ')' + (flags.free ? '' : ' for ' + costStr(def.cost)));
      return { ok: true, id: s.id };
    }

    // ---------------------------------------------------------- champions / units
    function spawnChampion(side) {
      const S = sim.sides[side], def = defs.champions.get(S.champion), nx = sim.byId.get(S.nexusId);
      const p = freeSpotNear(nx, side, sim.byId.get(S.nexusId).x + (side === 'L' ? 1 : -1) * 100);
      const c = add({
        kind: 'champion', side, def: def.id, x: p.x, y: p.y, r: def.radius, hp: def.hp, maxHp: def.hp, armor: def.armor,
        speed: def.moveSpeed, hammer: def.starterTools[0] || null, work: null, path: null, moveDir: null,
        strikeCd: 0, dead: false, respawnTicks: 0, lastStrike: null
      });
      S.championId = c.id;
      return c;
    }
    // Nearest free cell adjacent to a structure, preferring the side facing towardX.
    function freeSpotNear(s, side, towardX) {
      const mode = FF.modeFor(side, false);
      const r = s.rect, cs = grid.cs, cands = [];
      for (let k = 1; k <= 6 && !cands.length; k++) {
        const rr = { x0: r.x0 - k * cs, y0: r.y0 - k * cs, x1: r.x1 + k * cs, y1: r.y1 + k * cs };
        for (const i of grid.cellsInRect(rr)) {
          if (!FF.passable(grid, i, mode)) continue;
          const x = grid.cx(i), y = grid.cy(i);
          if (FF.inRect(r, x, y)) continue;
          cands.push({ i, x, y, rel: FF.relIndex(grid, i, side === 'R'), score: Math.abs(x - towardX) + Math.abs(y - s.y) * 0.5 });
        }
      }
      cands.sort((a, b) => a.score - b.score || a.rel - b.rel);
      return cands[0] || { x: s.x, y: s.y };
    }

    function unitStats(side, unitDef, fromBuilding) {
      const st = {
        hp: unitDef.hp * passive(side, 'unit_hp_mult', 1), moveSpeed: unitDef.moveSpeed * passive(side, 'unit_speed_mult', 1),
        armor: unitDef.armor, attack: unitDef.attack, range: unitDef.range, attackInterval: unitDef.attackInterval
      };
      const applyEffect = (g) => {
        const ef = g.effect; if (ef.unit !== unitDef.id) return;
        if (ef.kind === 'unit_armor_set') st.armor = ef.value;
        if (ef.kind === 'unit_stat_add') st[ef.stat] += ef.amount;
      };
      for (const gid of Object.keys(sim.sides[side].upgrades)) applyEffect(defs.upgrades.get(gid));
      if (fromBuilding) for (const gid of Object.keys(fromBuilding.upgradesDone)) {
        const g = defs.upgrades.get(gid); if (g.effect.kind !== 'periodic_replace') applyEffect(g);
      }
      return st;
    }
    function createUnit(side, unitId, x, y, fromBuilding) {
      const d = defs.units.get(unitId);
      const st = unitStats(side, d, fromBuilding);
      const u = add({
        kind: 'unit', side, def: d.id, role: d.role, x, y, r: d.radius,
        hp: st.hp, maxHp: st.hp, armor: st.armor, attack: st.attack, range: st.range,
        intervalTicks: Math.max(1, T(st.attackInterval)), speed: st.moveSpeed, cd: 0, targetId: 0,
        fromBuilding: fromBuilding ? fromBuilding.id : 0, crossed: false, bornTick: sim.tickCount, stuck: false, breaching: false
      });
      const S = sim.sides[side];
      S.stats.unitsSpawned[d.id] = (S.stats.unitsSpawned[d.id] || 0) + 1;
      return u;
    }
    sim.createUnitForTest = createUnit;

    function spawnFrom(s) {
      const def = defs.buildings.get(s.def), S = sim.sides[s.side];
      s.spawnCount += 1;
      let unitId = def.produces;
      // periodic_replace: building-scoped upgrades live on the hut; player-scoped ones cover
      // every building of the upgrade's building type. Slots count per building.
      const replaceUps = Object.keys(s.upgradesDone).map(id => defs.upgrades.get(id))
        .concat(Object.keys(S.upgrades).map(id => defs.upgrades.get(id)).filter(g => g.building === s.def));
      for (const g of replaceUps) {
        if (g.effect.kind === 'periodic_replace' && s.spawnCount % g.effect.every === 0) unitId = g.effect.unit;
      }
      const enemyNx = sim.byId.get(sim.sides[S.enemy].nexusId);
      const p = freeSpotNear(s, s.side, enemyNx ? enemyNx.x : geom.worldW / 2);
      const u = createUnit(s.side, unitId, p.x, p.y, s);
      u.spawnSlot = s.spawnCount;
      if (S.firsts.spawn == null) { S.firsts.spawn = sim.time(); log(s.side, 'first', 'First spawn: ' + defs.units.get(unitId).name); }
      if (unitId !== def.produces) log(s.side, 'spawn', defs.units.get(unitId).name + ' spawned from ' + def.name + ' #' + s.id + ' (slot ' + s.spawnCount + ')');
      fx({ type: 'spawn', x: p.x, y: p.y, side: s.side });
      return u;
    }

    // ---------------------------------------------------------- combat helpers
    function towerAttack(s) { const d = defs.buildings.get(s.def); return (d.weapon ? d.weapon.attack : 0) + s.bonusAttack + passive(s.side, 'tower_attack_add', 0); }
    function towerRange(s) { const d = defs.buildings.get(s.def); return (d.weapon ? d.weapon.range : 0) + passive(s.side, 'tower_range_add', 0); }
    sim.towerAttack = towerAttack; sim.towerRange = towerRange;
    function damageAfterArmor(atk, armor) { if (atk <= 0) return 0; return Math.max(m.armorDamageFloor, atk - armor); }
    function packCount(u, b) {
      let n = 0;
      for (const e of sim.ents) if (e.kind === 'unit' && e !== u && e.side === u.side && e.def === b.allyUnit && e.hp > 0 && Math.hypot(e.x - u.x, e.y - u.y) <= b.radius) n++;
      return n;
    }
    function unitAttackValue(u, target) {
      let a = u.attack;
      const d = defs.units.get(u.def);
      for (const b of d.bonuses) {
        if (b.kind === 'pack_attack') a += Math.floor(packCount(u, b) / b.perAllies) * b.amount;
        if (b.kind === 'structure_attack_add' && target && target.kind === 'structure') a += b.amount;
      }
      return a;
    }
    sim.unitAttackValue = unitAttackValue;
    function inRangeOf(u, t, range) {
      if (t.kind === 'structure') return FF.distToRect(t.rect, u.x, u.y) - u.r <= range;
      return Math.hypot(t.x - u.x, t.y - u.y) - u.r - (t.r || 0) <= range;
    }
    function queueDamage(src, target, atk, kind) { sim.damageQueue.push({ src, target, atk, kind }); }
    function noteContact(side) {
      const S = sim.sides[side];
      if (S.firsts.contact == null) S.firsts.contact = sim.time();
      if (sim.firstContact == null) { sim.firstContact = sim.time(); log(side, 'first', 'First contact'); }
    }

    // ---------------------------------------------------------- movement
    function stepToward(e, tx, ty, step) {
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
      if (d <= step) { e.x = tx; e.y = ty; return true; }
      e.x += dx / d * step; e.y += dy / d * step; return false;
    }
    function tryStraight(e, tx, ty, step, mode) {
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
      if (d < 1e-9) return true;
      const s = Math.min(step, d), nx = e.x + dx / d * s, ny = e.y + dy / d * s;
      if (grid.free(nx, ny, mode)) { e.x = nx; e.y = ny; return true; }
      if (grid.free(nx, e.y, mode)) { e.x = nx; return true; }
      if (grid.free(e.x, ny, mode)) { e.y = ny; return true; }
      return false;
    }
    function checkCrossing(u) {
      if (u.crossed) return;
      const S = sim.sides[u.side];
      const crossed = u.side === 'L' ? u.x >= geom.platforms.R.x0 : u.x <= geom.platforms.L.x1;
      if (crossed) {
        u.crossed = true;
        if (S.firsts.bridgeCrossing == null) { S.firsts.bridgeCrossing = sim.time(); log(u.side, 'first', 'First bridge crossing (' + defs.units.get(u.def).name + ')'); }
      }
    }

    // March along the flow field to the enemy Nexus; breach enemy walls only if no open route exists.
    function march(u) {
      const S = sim.sides[u.side];
      const nx = sim.byId.get(sim.sides[S.enemy].nexusId);
      if (!nx) return;
      if (inRangeOf(u, nx, u.range)) { u.breaching = false; return attack(u, nx); }
      const F = sim.fields[S.enemy]; if (!F) return;
      const step = u.speed * dt;
      const i = grid.idx(u.x, u.y);
      if (i >= 0 && F.open[i] < FF.INF) {
        u.stuck = false; u.breaching = false;
        const n = FF.nextCell(grid, F.open, i, F.openMode);
        if (n < 0) { const p = FF.closestOnRect(nx.rect, u.x, u.y); tryStraight(u, p.x, p.y, step, F.openMode); }
        else stepToward(u, grid.cx(n), grid.cy(n), step);
        return;
      }
      if (i >= 0 && F.breach[i] < FF.INF) {
        u.stuck = false; u.breaching = true;
        const n = FF.nextCell(grid, F.breach, i, F.breachMode);
        if (n < 0) { const p = FF.closestOnRect(nx.rect, u.x, u.y); tryStraight(u, p.x, p.y, step, F.breachMode); return; }
        if (FF.isEnemyWall(grid, n, F.breachMode)) {
          const w = sim.byId.get(grid.occ[n]);
          if (w && inRangeOf(u, w, u.range)) return attack(u, w);
          if (w) { const p = FF.closestOnRect(w.rect, u.x, u.y); tryStraight(u, p.x, p.y, step, F.openMode); }
          return;
        }
        stepToward(u, grid.cx(n), grid.cy(n), step);
        return;
      }
      u.stuck = true; S.stats.stuckUnitTicks++;
    }
    function attack(u, t) {
      if (u.cd > 0) return;
      const atk = unitAttackValue(u, t);
      queueDamage(u, t, atk, 'unit');
      u.cd = u.intervalTicks;
      if (defs.units.get(u.def).bonuses.some(b => b.kind === 'self_destruct')) {
        // The bomb goes off with its carrier: the unit dies on the same tick its damage lands.
        u.hp = 0; u.detonated = true;
        sim.sides[u.side].stats.detonations = (sim.sides[u.side].stats.detonations || 0) + 1;
        fx({ type: 'death', x: u.x, y: u.y, side: u.side, r: 18 });
      }
    }
    function acquireHostile(u) {
      const S = sim.sides[u.side];
      const cur = u.targetId && sim.byId.get(u.targetId);
      if (cur && cur.hp > 0 && !cur.dead && Math.hypot(cur.x - u.x, cur.y - u.y) <= m.hostileAggroRadius * 1.5) return cur;
      let best = null, bd = Infinity;
      for (const e of sim.ents) {
        if ((e.kind !== 'unit' && e.kind !== 'champion') || e.side !== S.enemy || e.hp <= 0 || e.dead) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y);
        if (d <= m.hostileAggroRadius && (d < bd || (d === bd && e.id < best.id))) { bd = d; best = e; }
      }
      u.targetId = best ? best.id : 0; return best;
    }
    function acquireSiege(u) {
      const S = sim.sides[u.side];
      const cur = u.targetId && sim.byId.get(u.targetId);
      if (cur && cur.hp > 0 && cur.kind === 'structure' && cur.cat !== 'nexus') return cur;
      let best = null, bd = Infinity;
      for (const pass of [['tower', 'production'], ['wall']]) {
        for (const e of sim.ents) {
          if (e.kind !== 'structure' || e.side !== S.enemy || pass.indexOf(e.cat) < 0) continue;
          const d = FF.distToRect(e.rect, u.x, u.y);
          if (d <= m.siegeDetectRadius && (d < bd || (d === bd && e.id < best.id))) { bd = d; best = e; }
        }
        if (best) break;
      }
      u.targetId = best ? best.id : 0; return best;
    }
    function updateUnit(u) {
      if (u.cd > 0) u.cd--;
      let target = null;
      if (u.role === 'hostile') target = acquireHostile(u);
      else if (u.role === 'siege') target = acquireSiege(u);
      if (target) {
        if (inRangeOf(u, target, u.range)) attack(u, target);
        else {
          const mode = FF.modeFor(u.side, false);
          const p = target.kind === 'structure' ? FF.closestOnRect(target.rect, u.x, u.y) : target;
          if (!tryStraight(u, p.x, p.y, u.speed * dt, mode)) march(u);
        }
      } else march(u);
      checkCrossing(u);
    }

    function updateTower(s) {
      if (s.weaponCd > 0) s.weaponCd--;
      const range = towerRange(s), enemy = sim.sides[s.side].enemy;
      const inR = (e) => Math.hypot(e.x - s.x, e.y - s.y) - (e.r || 0) <= range;
      let t = s.targetId && sim.byId.get(s.targetId);
      if (!t || t.hp <= 0 || t.dead || t.side !== enemy || !inR(t) || (t.kind === 'champion' && anyTroopInRange())) t = null;
      function anyTroopInRange() { return sim.ents.some(e => e.kind === 'unit' && e.side === enemy && e.hp > 0 && inR(e)); }
      if (!t) {
        let best = null, bd = Infinity;
        for (const e of sim.ents) {
          if (e.kind !== 'unit' || e.side !== enemy || e.hp <= 0) continue;
          const d = Math.hypot(e.x - s.x, e.y - s.y);
          if (inR(e) && (d < bd || (d === bd && e.id < best.id))) { bd = d; best = e; }
        }
        if (!best && m.towersTargetChampions) {
          for (const e of sim.ents) if (e.kind === 'champion' && e.side === enemy && !e.dead && inR(e)) { best = e; break; }
        }
        t = best;
      }
      s.targetId = t ? t.id : 0;
      if (t && s.weaponCd === 0) {
        queueDamage(s, t, towerAttack(s), 'tower');
        s.weaponCd = Math.max(1, T(defs.buildings.get(s.def).weapon.interval));
        sim.sides[s.side].stats.towerShots++;
        fx({ type: 'shot', x0: s.x, y0: s.y, x1: t.x, y1: t.y, side: s.side });
      }
    }

    function applyDamage() {
      const q = sim.damageQueue; sim.damageQueue = [];
      for (const d of q) {
        const t = d.target; if (t.removed || t.dead) continue;
        const armor = t.armor || 0;
        const dmg = Math.min(damageAfterArmor(d.atk, armor), Math.max(0, t.hp));
        if (dmg <= 0) continue;
        t.hp -= dmg;
        const S = sim.sides[d.src.side];
        noteContact(d.src.side);
        if (d.kind === 'tower') S.stats.towerDamage += dmg;
        else {
          const bucket = t.kind === 'structure' ? (t.cat === 'nexus' ? 'nexus' : t.isWall ? 'walls' : 'structures') : 'units';
          S.stats.unitDamage[bucket] += dmg;
        }
        fx({ type: 'hit', x: t.x, y: t.y, amount: dmg, side: d.src.side, src: d.kind });
        if (t.kind === 'structure' && t.cat === 'nexus') {
          if (S.firsts.nexusDamage == null) { S.firsts.nexusDamage = sim.time(); log(d.src.side, 'first', 'First Nexus damage dealt'); }
          const TS = sim.sides[t.side];
          const pct = Math.ceil(t.hp / t.maxHp * 100);
          while (TS.nexusMilestone > 0 && pct <= 100 - TS.nexusMilestone) { log(t.side, 'nexus', 'Nexus at ' + Math.max(0, Math.round(t.hp)) + ' HP'); TS.nexusMilestone += 10; if (TS.nexusMilestone > 100) break; }
        }
        if (t.hp <= 0) { t.killedBy = d.src.side; t.killedByKind = d.kind; }
      }
    }
    function reapDead() {
      let structChanged = false;
      for (const e of sim.ents.slice()) {
        if (e.kind === 'unit' && e.hp <= 0) {
          const S = sim.sides[e.side]; S.stats.unitsLost[e.def] = (S.stats.unitsLost[e.def] || 0) + 1;
          if (e.killedBy) { const K = sim.sides[e.killedBy]; K.stats.kills++; if (e.killedByKind === 'tower') K.stats.towerKills++; }
          fx({ type: 'death', x: e.x, y: e.y, side: e.side, r: e.r });
          remove(e);
        } else if (e.kind === 'champion' && !e.dead && e.hp <= 0) {
          e.dead = true; e.work = null; e.path = null; e.moveDir = null; e.respawnTicks = T(m.championRespawnSeconds);
          log(e.side, 'champion', defs.champions.get(e.def).name + ' was defeated; respawn in ' + m.championRespawnSeconds + ' s');
        } else if (e.kind === 'structure' && e.hp <= 0 && e.cat !== 'nexus') {
          log(e.side, 'destroyed', defs.buildings.get(e.def).name + ' #' + e.id + ' destroyed');
          if (e.research) { delete sim.sides[e.side].researching[e.research.id]; log(e.side, 'upgrade', 'Research ' + e.research.id + ' lost'); }
          fx({ type: 'death', x: e.x, y: e.y, side: e.side, r: 20 });
          remove(e); structChanged = true;
        }
      }
      if (structChanged) refreshOccupancy();
    }

    // ---------------------------------------------------------- champion actions
    function champMode(c) { return FF.modeFor(c.side, false); }
    function targetDist(c, t) {
      if (t.kind === 'resource') return Math.hypot(t.x - c.x, t.y - c.y) - t.r;
      return FF.distToRect(t.rect, c.x, c.y);
    }
    function planPath(c, goalFn, hx, hy) {
      const mode = champMode(c);
      let start = grid.idx(c.x, c.y);
      if (!FF.passable(grid, start, mode)) { // nudge out of a blocked cell
        for (const [dc, dr] of FF.DIRS) { const ni = start + dr * grid.cols + dc; if (FF.passable(grid, ni, mode)) { start = ni; break; } }
      }
      const p = FF.astar(grid, start, goalFn, hx, hy, mode);
      if (!p) return null;
      return p.slice(1).map(i => ({ x: grid.cx(i), y: grid.cy(i), i }));
    }
    function pathToTarget(c, t) {
      const reach = m.interactRange - 2;
      const goal = (i) => {
        const x = grid.cx(i), y = grid.cy(i);
        return t.kind === 'resource' ? Math.hypot(t.x - x, t.y - y) - t.r <= reach : FF.distToRect(t.rect, x, y) <= reach;
      };
      return planPath(c, goal, t.x, t.y);
    }
    function followPath(c) {
      let step = c.speed * dt; const mode = champMode(c);
      while (c.path && c.path.length && step > 0) {
        const wp = c.path[0];
        if (!FF.passable(grid, wp.i, mode)) { c.path = null; c.needsRepath = true; return; }
        const d = Math.hypot(wp.x - c.x, wp.y - c.y);
        if (d <= step) { c.x = wp.x; c.y = wp.y; step -= d; c.path.shift(); }
        else { c.x += (wp.x - c.x) / d * step; c.y += (wp.y - c.y) / d * step; step = 0; }
      }
      if (c.path && !c.path.length) {
        if (c.dest) { tryStraight(c, c.dest.x, c.dest.y, step + 0.001, mode); }
        c.path = null;
      }
    }
    function clearWork(c, reason) {
      if (c.work && reason) c.lastWorkEnd = { tick: sim.tickCount, reason };
      c.work = null;
    }
    function strike(c, t) {
      const S = sim.sides[c.side];
      const buildCd = Math.max(1, T(m.strikeInterval * passive(c.side, 'build_strike_interval_mult', 1)));
      if (t.kind === 'resource') {
        if (m.gatherOwnPlatformOnly && t.platform !== c.side) { clearWork(c, 'not_your_resource'); return; }
        if (t.amount <= 0) { clearWork(c, 'depleted'); return; }
        const rc = m.resources[t.res];
        const amt = Math.min(t.amount, rc.yieldPerStrike + passive(c.side, 'gather_yield_add', 0));
        t.amount -= amt; S.res[t.res] += amt; S.stats.gathered[t.res] += amt; S.stats.strikes.gather++;
        c.strikeCd = Math.max(1, T(m.strikeInterval)); sim.counters.strikes++;
        c.lastStrike = { tick: sim.tickCount, kind: 'gather', target: t.id, amount: amt };
        fx({ type: 'strike', x: t.x, y: t.y, side: c.side, text: '+' + amt + ' ' + t.res });
        if (t.amount <= 0) { t.respawnTicks = rc.respawnSeconds > 0 ? T(rc.respawnSeconds) : -1; clearWork(c, 'depleted'); }
        return;
      }
      if (t.kind !== 'structure') { clearWork(c, 'invalid_target'); return; }
      if (t.side !== c.side) { clearWork(c, 'not_owner'); return; }
      const def = defs.buildings.get(t.def);
      if (!t.complete) {
        const method = def.construction.method;
        if (method !== 'strikes' && method !== 'hammer_strikes') { clearWork(c, 'not_strike_built'); return; }
        const champ = defs.champions.get(S.champion);
        if (method === 'hammer_strikes' && (!c.hammer || champ.starterTools.indexOf(c.hammer) < 0)) { clearWork(c, 'needs_hammer'); return; }
        t.progress += 1; S.stats.strikes.build++; sim.counters.strikes++;
        if (c.hammer) t.toolStrikes[c.hammer] = (t.toolStrikes[c.hammer] || 0) + 1;
        const bonus = method === 'hammer_strikes' && c.hammer && def.strikeBonuses && def.strikeBonuses[c.hammer];
        if (bonus) {
          if (bonus.stat === 'maxHp') { t.maxHp += bonus.amount; t.hp += bonus.amount; t.bonusHp += bonus.amount; }
          else if (bonus.stat === 'attack') t.bonusAttack += bonus.amount;
        }
        c.strikeCd = buildCd;
        c.lastStrike = { tick: sim.tickCount, kind: 'build', target: t.id, tool: c.hammer };
        fx({ type: 'strike', x: t.x, y: t.y, side: c.side, text: t.progress + '/' + t.required });
        if (t.progress >= t.required) { completeStructure(t); clearWork(c, 'complete'); }
        return;
      }
      // repair
      const repairable = def.repairable && (t.cat !== 'nexus' || m.repair.nexusRepairable);
      if (!repairable) { clearWork(c, 'not_repairable'); return; }
      if (t.hp >= t.maxHp) { clearWork(c, 'full_hp'); return; }
      if (!canAfford(c.side, m.repair.cost)) { clearWork(c, 'cannot_afford_repair'); return; }
      pay(c.side, m.repair.cost, 'repair');
      const before = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + m.repair.amountPerStrike);
      S.stats.strikes.repair++; sim.counters.strikes++;
      c.strikeCd = buildCd;
      c.lastStrike = { tick: sim.tickCount, kind: 'repair', target: t.id, amount: t.hp - before };
      fx({ type: 'strike', x: t.x, y: t.y, side: c.side, text: '+' + (t.hp - before) + ' HP' });
      if (t.hp >= t.maxHp) clearWork(c, 'full_hp');
    }
    function updateChampion(c) {
      if (c.dead) {
        if (--c.respawnTicks <= 0) {
          const nx = sim.byId.get(sim.sides[c.side].nexusId);
          const p = freeSpotNear(nx, c.side, nx.x); c.x = p.x; c.y = p.y; c.hp = c.maxHp; c.dead = false;
          log(c.side, 'champion', defs.champions.get(c.def).name + ' respawned');
        }
        return;
      }
      if (c.strikeCd > 0) c.strikeCd--;
      const mode = champMode(c);
      if (c.moveDir) {
        const step = c.speed * dt;
        tryStraight(c, c.x + c.moveDir.x * step * 4, c.y + c.moveDir.y * step * 4, step, mode);
        return;
      }
      if (c.work) {
        const t = sim.byId.get(c.work.targetId);
        if (!t) { clearWork(c, 'target_gone'); return; }
        if (targetDist(c, t) <= m.interactRange) {
          c.path = null;
          if (c.strikeCd === 0) strike(c, t);
          return;
        }
        if (!c.path || c.needsRepath) {
          c.needsRepath = false; c.dest = null;
          c.path = pathToTarget(c, t);
          if (!c.path) { clearWork(c, 'unreachable'); return; }
        }
        followPath(c);
        return;
      }
      if (c.path || c.needsRepath) {
        if (c.needsRepath && c.dest) { c.needsRepath = false; c.path = planPathTo(c, c.dest.x, c.dest.y); }
        followPath(c);
      }
    }
    function planPathTo(c, x, y) {
      const gi = grid.idx(x, y), mode = champMode(c);
      let goal;
      if (FF.passable(grid, gi, mode)) goal = (i) => i === gi;
      else goal = (i) => Math.hypot(grid.cx(i) - x, grid.cy(i) - y) <= grid.cs * 3;
      return planPath(c, goal, x, y);
    }

    // ---------------------------------------------------------- commands
    function champOf(side) { return sim.byId.get(sim.sides[side].championId); }
    function sandboxOnly() { return sim.mode === 'sandbox'; }
    function noteOverride(side, cmd, text) {
      sim.sandboxOverrides.push({ t: +sim.time().toFixed(2), tick: sim.tickCount, side, cmd: FF.clone(cmd), text });
      log(side, 'sandbox', 'SANDBOX OVERRIDE: ' + text);
    }
    function applyCommand(side, cmd) {
      if (sim.result) return { ok: false, reason: 'match_over' };
      const S = sim.sides[side]; if (!S) return { ok: false, reason: 'bad_side' };
      const c = champOf(side);
      switch (cmd.type) {
        case 'placeNexus': {
          if (S.nexusId) return { ok: false, reason: 'nexus_already_placed' };
          const p = cmd.x == null ? geom.nexusDefault[side] : cmd;
          const r = placeStructure(side, 'nexus', p.x, p.y, false, { free: true });
          if (!r.ok) return r;
          const nx = sim.byId.get(r.id);
          log(side, 'nexus', 'Nexus placed at (' + Math.round(nx.x) + ', ' + Math.round(nx.y) + ')');
          spawnChampion(side);
          if (sim.sides.L.nexusId && sim.sides.R.nexusId && sim.phase === 'placement') {
            sim.phase = 'running';
            const a = sim.byId.get(sim.sides.L.nexusId), b = sim.byId.get(sim.sides.R.nexusId);
            sim.nexusDistanceActual = Math.round(Math.hypot(a.x - b.x, a.y - b.y));
            log('', 'start', 'Match start. Nexus distance ' + sim.nexusDistanceActual + ' du');
          }
          return r;
        }
        case 'place': {
          if (sim.phase !== 'running') return { ok: false, reason: 'not_running' };
          return placeStructure(side, cmd.building, cmd.x, cmd.y, !!cmd.rot);
        }
        case 'moveTo': {
          if (!c || c.dead) return { ok: false, reason: 'no_champion' };
          clearWork(c, 'new_order'); c.moveDir = null; c.dest = { x: cmd.x, y: cmd.y };
          c.path = planPathTo(c, cmd.x, cmd.y);
          if (!c.path) { c.dest = null; return { ok: false, reason: 'unreachable' }; }
          return { ok: true };
        }
        case 'moveDir': {
          if (!c || c.dead) return { ok: false, reason: 'no_champion' };
          const len = Math.hypot(cmd.dx || 0, cmd.dy || 0);
          if (len < 1e-6) { c.moveDir = null; return { ok: true }; }
          c.moveDir = { x: cmd.dx / len, y: cmd.dy / len }; clearWork(c, 'manual_move'); c.path = null; c.dest = null;
          return { ok: true };
        }
        case 'stop': { if (c) { clearWork(c, 'stop'); c.path = null; c.moveDir = null; c.dest = null; } return { ok: true }; }
        case 'hammer': {
          const champ = defs.champions.get(S.champion);
          if (champ.starterTools.indexOf(cmd.tool) < 0) return { ok: false, reason: 'tool_not_owned' };
          if (c) c.hammer = cmd.tool; return { ok: true };
        }
        case 'work': {
          if (!c || c.dead) return { ok: false, reason: 'no_champion' };
          const t = sim.byId.get(cmd.targetId);
          if (!t) return { ok: false, reason: 'no_target' };
          if (t.kind === 'resource') {
            if (m.gatherOwnPlatformOnly && t.platform !== side) return { ok: false, reason: 'not_your_resource' };
            if (t.amount <= 0) return { ok: false, reason: 'depleted' };
          } else if (t.kind === 'structure') {
            if (t.side !== side) return { ok: false, reason: 'not_owner' };
            const def = defs.buildings.get(t.def);
            if (!t.complete && ['strikes', 'hammer_strikes'].indexOf(def.construction.method) < 0) return { ok: false, reason: 'builds_itself' };
            if (t.complete && (t.hp >= t.maxHp || !def.repairable || (t.cat === 'nexus' && !m.repair.nexusRepairable))) return { ok: false, reason: 'nothing_to_repair' };
          } else return { ok: false, reason: 'invalid_target' };
          c.moveDir = null; c.path = null; c.dest = null; c.work = { targetId: t.id }; c.needsRepath = false;
          return { ok: true };
        }
        case 'upgrade': {
          const s = sim.byId.get(cmd.structureId), g = defs.upgrades.get(cmd.upgradeId);
          if (!s || s.kind !== 'structure' || s.side !== side) return { ok: false, reason: 'not_owner' };
          if (!g || defs.buildings.get(s.def).upgrades.indexOf(g.id) < 0) return { ok: false, reason: 'upgrade_not_available' };
          if (!s.complete) return { ok: false, reason: 'building_incomplete' };
          if (s.research) return { ok: false, reason: 'already_researching' };
          if (g.scope === 'building' && s.upgradesDone[g.id]) return { ok: false, reason: 'already_upgraded' };
          if (g.scope === 'player' && (S.upgrades[g.id] || S.researching[g.id])) return { ok: false, reason: 'already_upgraded' };
          if (!canAfford(side, g.cost)) return { ok: false, reason: 'insufficient_resources' };
          pay(side, g.cost, 'upgrades');
          s.research = { id: g.id, ticksLeft: T(g.seconds), total: T(g.seconds) };
          if (g.scope === 'player') S.researching[g.id] = true;
          log(side, 'upgrade', g.name + ' research started at ' + defs.buildings.get(s.def).name + ' #' + s.id + ' (' + costStr(g.cost) + ', ' + g.seconds + ' s)');
          if (s.research.ticksLeft === 0) finishResearch(s);
          return { ok: true };
        }
        // ---- sandbox only (labelled in all exports)
        case 'sbSpawn': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          if (!defs.units.has(cmd.unit)) return { ok: false, reason: 'unknown_unit' };
          if (!grid.walkable(cmd.x, cmd.y)) return { ok: false, reason: 'not_walkable' };
          const u = createUnit(side, cmd.unit, cmd.x, cmd.y, null);
          noteOverride(side, cmd, 'spawned ' + cmd.unit + ' at (' + Math.round(cmd.x) + ', ' + Math.round(cmd.y) + ')');
          return { ok: true, id: u.id };
        }
        case 'sbPlace': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          const r = placeStructure(side, cmd.building, cmd.x, cmd.y, !!cmd.rot, { free: !cmd.pay, complete: !!cmd.complete, sandbox: true });
          if (r.ok) noteOverride(side, cmd, 'placed ' + cmd.building + (cmd.complete ? ' (complete)' : ' (site)') + (cmd.pay ? '' : ' free'));
          return r;
        }
        case 'sbResources': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          for (const k of FF.ENUMS.resources) S.res[k] = Math.max(0, (S.res[k] || 0) + (cmd[k] || 0));
          noteOverride(side, cmd, 'resources ' + FF.ENUMS.resources.map(k => k + (cmd[k] >= 0 ? '+' : '') + (cmd[k] || 0)).join(' '));
          return { ok: true };
        }
        case 'sbDelete': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          const e = sim.byId.get(cmd.id);
          if (!e || e.kind === 'champion' || (e.kind === 'structure' && e.cat === 'nexus')) return { ok: false, reason: 'cannot_delete' };
          remove(e); if (e.kind === 'structure') refreshOccupancy();
          noteOverride(side, cmd, 'deleted ' + e.kind + ' #' + e.id + ' (' + (e.def || e.res) + ')');
          return { ok: true };
        }
        case 'sbSetStat': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          const e = sim.byId.get(cmd.id);
          const allowed = ['hp', 'maxHp', 'armor', 'attack', 'range', 'speed', 'bonusAttack'];
          if (!e || allowed.indexOf(cmd.stat) < 0 || typeof cmd.value !== 'number' || !isFinite(cmd.value)) return { ok: false, reason: 'bad_stat' };
          e[cmd.stat] = cmd.value;
          noteOverride(side, cmd, 'set ' + (e.def || e.kind) + ' #' + e.id + ' ' + cmd.stat + ' = ' + cmd.value);
          return { ok: true };
        }
        case 'sbComplete': {
          if (!sandboxOnly()) return { ok: false, reason: 'sandbox_only' };
          const e = sim.byId.get(cmd.id);
          if (!e || e.kind !== 'structure' || e.complete) return { ok: false, reason: 'bad_target' };
          e.progress = e.required; completeStructure(e);
          noteOverride(side, cmd, 'force-completed ' + e.def + ' #' + e.id);
          return { ok: true };
        }
        default: return { ok: false, reason: 'unknown_command' };
      }
    }
    sim.command = function (side, cmd) {
      const r = applyCommand(side, cmd);
      if (r.ok) sim.commands.push({ tick: sim.tickCount, side, cmd: FF.clone(cmd) });
      return r;
    };

    function finishResearch(s) {
      const g = defs.upgrades.get(s.research.id), S = sim.sides[s.side];
      s.research = null;
      if (g.scope === 'building') s.upgradesDone[g.id] = true;
      else { S.upgrades[g.id] = true; delete S.researching[g.id]; }
      let changed = 0;
      if (g.effect.applyToExisting && g.effect.kind !== 'periodic_replace') {
        for (const u of sim.ents) {
          if (u.kind !== 'unit' || u.side !== s.side || u.def !== g.effect.unit) continue;
          if (g.scope === 'building' && u.fromBuilding !== s.id) continue;
          if (g.effect.kind === 'unit_armor_set') u.armor = g.effect.value;
          if (g.effect.kind === 'unit_stat_add') {
            const key = g.effect.stat === 'moveSpeed' ? 'speed' : g.effect.stat === 'attackInterval' ? null : g.effect.stat;
            if (key === 'hp') { u.maxHp += g.effect.amount; u.hp += g.effect.amount; }
            else if (key) u[key] += g.effect.amount;
          }
          changed++;
        }
      }
      log(s.side, 'upgrade', g.name + ' upgrade complete' + (g.effect.applyToExisting ? ' (applied to ' + changed + ' existing units)' : ''));
    }

    // ---------------------------------------------------------- tick
    sim.tick = function (force) {
      if (sim.result || sim.phase !== 'running') return false;
      if (sim.paused && !force) return false;
      sim.tickCount++; sim.counters.ticksAdvanced++;
      // 1. timers
      for (const e of sim.ents.slice()) {
        if (e.kind === 'resource' && e.amount <= 0 && e.respawnTicks > 0) {
          if (--e.respawnTicks === 0) e.amount = e.max;
        } else if (e.kind === 'structure') {
          if (!e.complete && defs.buildings.get(e.def).construction.method === 'timed') {
            e.progress++; if (e.progress >= e.required) completeStructure(e);
          }
          if (e.research && --e.research.ticksLeft <= 0) finishResearch(e);
        }
      }
      // 2. champions
      for (const e of sim.ents) if (e.kind === 'champion') updateChampion(e);
      // 3. production
      for (const e of sim.ents.slice()) {
        if (e.kind === 'structure' && e.complete && e.cat === 'production' && e.completedTick !== sim.tickCount) {
          if (--e.spawnTimer <= 0) { spawnFrom(e); e.spawnTimer = Math.max(1, T(defs.buildings.get(e.def).spawnInterval * passive(e.side, 'spawn_interval_mult', 1))); }
        }
      }
      // 4. routes
      if (sim.fieldsDirty || !sim.fields) recomputeFields();
      // 5. units then towers (damage is queued and applied simultaneously)
      for (const e of sim.ents) if (e.kind === 'unit' && e.hp > 0) updateUnit(e);
      for (const e of sim.ents) if (e.kind === 'structure' && e.cat === 'tower' && e.complete) updateTower(e);
      applyDamage();
      reapDead();
      checkEnd();
      return true;
    };
    sim.step = () => sim.tick(true);

    function checkEnd() {
      const nL = sim.byId.get(sim.sides.L.nexusId), nR = sim.byId.get(sim.sides.R.nexusId);
      const dL = nL.hp <= 0, dR = nR.hp <= 0;
      let res = null;
      if (dL && dR) res = { winner: null, decidedBy: 'simultaneous_nexus_destruction_draw' };
      else if (dL) res = { winner: 'R', decidedBy: 'nexus_destroyed' };
      else if (dR) res = { winner: 'L', decidedBy: 'nexus_destroyed' };
      else if (sim.tickCount >= T(m.timeLimit)) {
        if (m.timeoutRule === 'draw') res = { winner: null, decidedBy: 'timeout_draw_rule' };
        else if (nL.hp > nR.hp) res = { winner: 'L', decidedBy: 'timeout_higher_nexus_hp' };
        else if (nR.hp > nL.hp) res = { winner: 'R', decidedBy: 'timeout_higher_nexus_hp' };
        else res = { winner: null, decidedBy: 'timeout_equal_nexus_hp_draw' };
      }
      if (!res) return;
      res.elapsed = +sim.time().toFixed(2);
      res.nexusHp = { L: Math.max(0, nL.hp), R: Math.max(0, nR.hp) };
      res.winnerFaction = res.winner ? sim.sides[res.winner].faction : 'draw';
      sim.result = res; sim.phase = 'over';
      res.stalls = stallFlags();
      log(res.winner || '', 'end', 'Match over: ' + (res.winner ? res.winner + ' (' + res.winnerFaction + ') wins' : 'draw') + ' — ' + res.decidedBy + ' at ' + res.elapsed + ' s');
      for (const f of res.stalls) log('', 'stall', 'STALL FLAG: ' + f);
    }
    function stallFlags() {
      const f = [], L = sim.sides.L, R = sim.sides.R;
      const nL = sim.byId.get(L.nexusId), nR = sim.byId.get(R.nexusId);
      if (sim.result.decidedBy.indexOf('timeout') === 0 && nL.hp >= nL.maxHp && nR.hp >= nR.maxHp) f.push('both_nexuses_undamaged_until_timeout');
      for (const S of [L, R]) {
        if (S.firsts.spawn == null) f.push(S.key + '_never_spawned_a_unit');
        if (S.firsts.bridgeCrossing == null) f.push(S.key + '_never_crossed_bridge');
        if (S.firsts.nexusDamage == null) f.push(S.key + '_never_damaged_enemy_nexus');
        if (S.stats.stuckUnitTicks > 0) f.push(S.key + '_had_stuck_units');
      }
      const lastNexusDmg = sim.log.filter(e => e.type === 'nexus').map(e => e.t).pop();
      if (sim.result.decidedBy.indexOf('timeout') === 0 && lastNexusDmg != null && sim.time() - lastNexusDmg > 300) f.push('no_nexus_milestone_in_last_300s');
      return f;
    }

    // ---------------------------------------------------------- summary
    sim.summary = function () {
      const sideSum = (k) => {
        const S = sim.sides[k]; const nx = sim.byId.get(S.nexusId);
        const alive = {}; for (const e of sim.ents) if (e.kind === 'unit' && e.side === k) alive[e.def] = (alive[e.def] || 0) + 1;
        return {
          side: k, champion: S.champion, faction: S.faction, controller: S.controller, strategy: S.strategy,
          nexusHp: nx ? Math.max(0, nx.hp) : null, nexusPos: nx ? { x: nx.x, y: nx.y } : null,
          resourcesLeft: FF.clone(S.res), startResources: FF.clone(S.startResources),
          firsts: FF.clone(S.firsts), stats: FF.clone(S.stats), unitsAlive: alive,
          upgrades: Object.keys(S.upgrades).concat(sim.ents.filter(e => e.kind === 'structure' && e.side === k).flatMap(e => Object.keys(e.upgradesDone).map(g => g + '@' + e.def + '#' + e.id)))
        };
      };
      return {
        seed: sim.seedInput, mode: sim.mode, preset: cfg.meta && cfg.meta.preset, configHash: FF.configHash(cfg),
        sandboxModified: sim.sandboxOverrides.length > 0 || sim.mode === 'sandbox',
        sandboxOverrides: FF.clone(sim.sandboxOverrides),
        tick: sim.tickCount, time: +sim.time().toFixed(2), phase: sim.phase,
        result: FF.clone(sim.result), firstContact: sim.firstContact, nexusDistanceActual: sim.nexusDistanceActual,
        L: sideSum('L'), R: sideSum('R')
      };
    };

    // Auto-place Nexus for non-human sides that will not get a controller.
    sim.autoPlaceIdle = function () {
      for (const k of ['L', 'R']) if (sim.sides[k].controller === 'idle' && !sim.sides[k].nexusId) sim.command(k, { type: 'placeNexus' });
    };
    return sim;
  }

  Object.assign(FF, { createSim, OTHER });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
