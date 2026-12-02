/* Forge & Fire — balance data, presets, field status and validation.
 * Gameplay definitions only: design units (du), seconds, HP, costs.
 * No colors, pixels or browser coordinates live here (see render.js for presentation).
 * Loads in the browser as a classic script and in Node via require(). */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  const SCHEMA_VERSION = 1;

  // Kinds the simulation actually implements. The editor only offers these.
  const ENUMS = {
    roles: ['normal', 'hostile', 'siege'],
    buildingCategories: ['nexus', 'tower', 'production', 'wall'],
    constructionMethods: ['hammer_strikes', 'strikes', 'timed', 'instant'],
    tools: ['health_hammer', 'attack_hammer'],
    resources: ['stone', 'straw', 'wood'],
    timeoutRules: ['higher_nexus_hp', 'draw'],
    upgradeScopes: ['building', 'player'],
    upgradeEffects: ['periodic_replace', 'unit_armor_set', 'unit_stat_add'],
    unitStats: ['hp', 'moveSpeed', 'armor', 'attack', 'range', 'attackInterval'],
    strikeBonusStats: ['maxHp', 'attack'],
    // Champion passives the sim supports (sim.js applies each one explicitly).
    passives: {
      build_strike_interval_mult: 'Multiplies the interval between construction/repair strikes (<1 = faster building).',
      timed_build_mult: 'Multiplies the build time of timed buildings (<1 = faster).',
      tower_range_add: 'Adds du of range to this side\'s towers.',
      tower_attack_add: 'Adds flat attack to this side\'s towers.',
      spawn_interval_mult: 'Multiplies spawn intervals of this side\'s production buildings (>1 = slower waves).',
      unit_hp_mult: 'Multiplies HP of units this side produces.',
      unit_speed_mult: 'Multiplies move speed of units this side produces.',
      gather_yield_add: 'Adds resources per harvest strike (capped by what the node holds).'
    },
    // Unit bonuses the sim supports.
    bonuses: {
      pack_attack: '+amount attack per `perAllies` allied `allyUnit` units within `radius` du (counted at each attack).',
      self_destruct: 'The unit dies with its first hit (bomb carrier): attack lands once, then the unit is removed.',
      structure_attack_add: '+amount attack when hitting structures (walls, towers, production, Nexus).'
    }
  };

  const RES0 = () => ({ stone: 0, straw: 0, wood: 0 });

  // ---------------------------------------------------------------- baseline
  // "baseline" keeps the confirmed source mechanics intact and fills gaps with
  // provisional values (see FIELD_STATUS / RATIONALE below).
  const BASELINE = {
    schemaVersion: SCHEMA_VERSION,
    meta: { preset: 'baseline', name: 'Baseline (source mechanics + provisional fill)', notes: '' },
    match: {
      tickRate: 20,
      platformWidth: 400,
      platformHeight: 400,
      nexusDistance: 1000,
      bridgeWidth: 60,
      pathCellSize: 10,
      timeLimit: 900,
      timeoutRule: 'higher_nexus_hp',
      armorDamageFloor: 1,
      strikeInterval: 1.0,
      interactRange: 25,
      startingResources: RES0(),
      resources: {
        stone: { nodesPerPlatform: 8, amountPerNode: 10, yieldPerStrike: 2, respawnSeconds: 90, radius: 10 },
        straw: { nodesPerPlatform: 10, amountPerNode: 5, yieldPerStrike: 5, respawnSeconds: 60, radius: 7 },
        wood: { nodesPerPlatform: 6, amountPerNode: 10, yieldPerStrike: 2, respawnSeconds: 90, radius: 9 }
      },
      gatherOwnPlatformOnly: true,
      resourceMinNexusDistance: 70,
      nexusPlacementMargin: 40,
      repair: { amountPerStrike: 10, cost: { stone: 1, straw: 0, wood: 0 }, nexusRepairable: false },
      championRespawnSeconds: 15,
      towersTargetChampions: true,
      hostileAggroRadius: 80,
      siegeDetectRadius: 140,
      wallBreachCellCost: 30,
      commonBuildings: ['archer_tower', 'wood_wall', 'stone_wall']
    },
    champions: [
      {
        id: 'rat_king', name: 'Rat King', moveSpeed: 20, hp: 200, armor: 0, radius: 8,
        starterTools: ['health_hammer', 'attack_hammer'],
        productionBuildings: ['rat_hut', 'firework_stand'], unlockableUnits: ['giant_rat'],
        passives: [], custom: false, experimental: false, note: ''
      },
      {
        id: 'lancelot', name: 'Lancelot', moveSpeed: 16, hp: 200, armor: 0, radius: 8,
        starterTools: ['health_hammer', 'attack_hammer'],
        productionBuildings: ['barracks', 'siege_workshop'], unlockableUnits: [],
        passives: [], custom: false, experimental: false, note: ''
      },
      {
        id: 'x_forgewarden', name: 'Forgewarden (EXPERIMENTAL)', moveSpeed: 18, hp: 200, armor: 0, radius: 8,
        starterTools: ['health_hammer', 'attack_hammer'],
        productionBuildings: ['x_golem_forge'], unlockableUnits: [],
        passives: [
          { kind: 'build_strike_interval_mult', value: 0.75 },
          { kind: 'tower_range_add', value: 30 }
        ],
        custom: true, experimental: true,
        note: 'Tradeoff: towers finish ~25% faster and reach +30 du further, so its base should hold; ' +
          'golem waves are slow (5 du/s, ~200 s to cross) and sparse (1 per 25 s), so it must out-defend ' +
          'rather than out-push and risks timeout draws.'
      }
    ],
    units: [
      { id: 'rat', name: 'Rat', hp: 50, moveSpeed: 10, armor: 0, attack: 4, range: 8, attackInterval: 1.0, role: 'normal', radius: 5, bonuses: [], custom: false, sandboxOnly: false, experimental: false },
      { id: 'giant_rat', name: 'Giant Rat', hp: 150, moveSpeed: 10, armor: 1, attack: 5, range: 10, attackInterval: 1.0, role: 'normal', radius: 9,
        bonuses: [{ kind: 'pack_attack', allyUnit: 'rat', perAllies: 2, amount: 1, radius: 60 }], custom: false, sandboxOnly: false, experimental: false },
      { id: 'swordsman', name: 'Swordsman', hp: 50, moveSpeed: 7, armor: 2, attack: 3, range: 10, attackInterval: 1.0, role: 'normal', radius: 6, bonuses: [], custom: false, sandboxOnly: false, experimental: false },
      { id: 'bomb_rat', name: 'Bomb Rat', hp: 20, moveSpeed: 14, armor: 0, attack: 50, range: 6, attackInterval: 1.0, role: 'siege', radius: 4,
        bonuses: [{ kind: 'self_destruct' }], custom: false, sandboxOnly: false, experimental: false },
      { id: 'battering_ram', name: 'Battering Ram', hp: 200, moveSpeed: 4, armor: 3, attack: 10, range: 8, attackInterval: 5.0, role: 'siege', radius: 10,
        bonuses: [], custom: false, sandboxOnly: false, experimental: false },
      { id: 'test_hostile', name: 'Test Hostile (sandbox)', hp: 60, moveSpeed: 12, armor: 0, attack: 6, range: 10, attackInterval: 1.0, role: 'hostile', radius: 6, bonuses: [], custom: false, sandboxOnly: true, experimental: false },
      { id: 'test_siege', name: 'Test Siege (sandbox)', hp: 120, moveSpeed: 6, armor: 2, attack: 8, range: 12, attackInterval: 1.5, role: 'siege', radius: 8, bonuses: [], custom: false, sandboxOnly: true, experimental: false },
      { id: 'x_stone_golem', name: 'Stone Golem (EXPERIMENTAL)', hp: 140, moveSpeed: 5, armor: 3, attack: 6, range: 10, attackInterval: 1.5, role: 'normal', radius: 10,
        bonuses: [{ kind: 'structure_attack_add', amount: 2 }], custom: true, sandboxOnly: false, experimental: true }
    ],
    buildings: [
      { id: 'nexus', name: 'Nexus', category: 'nexus', cost: RES0(), construction: { method: 'instant', strikes: 0, seconds: 0 },
        strikeBonuses: {}, hp: 1000, armor: 0, magicResist: 0, footprint: { w: 60, h: 60 }, weapon: null,
        produces: null, spawnInterval: 0, upgrades: [], unlockAtSeconds: 0, repairable: false, custom: false },
      { id: 'archer_tower', name: 'Archer Tower', category: 'tower', cost: { stone: 50, straw: 0, wood: 0 },
        construction: { method: 'hammer_strikes', strikes: 30, seconds: 0 },
        strikeBonuses: { health_hammer: { stat: 'maxHp', amount: 1 }, attack_hammer: { stat: 'attack', amount: 1 } },
        hp: 200, armor: 0, magicResist: 0, footprint: { w: 30, h: 30 },
        weapon: { attack: 10, range: 120, interval: 1.0 },
        produces: null, spawnInterval: 0, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'rat_hut', name: 'Rat Hut', category: 'production', cost: { stone: 0, straw: 30, wood: 0 },
        construction: { method: 'timed', strikes: 0, seconds: 15 }, strikeBonuses: {},
        hp: 150, armor: 0, magicResist: 0, footprint: { w: 40, h: 40 }, weapon: null,
        produces: 'rat', spawnInterval: 10, upgrades: ['giant_rat_upgrade'], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'barracks', name: 'Barracks', category: 'production', cost: { stone: 0, straw: 40, wood: 0 },
        construction: { method: 'timed', strikes: 0, seconds: 25 }, strikeBonuses: {},
        hp: 250, armor: 0, magicResist: 0, footprint: { w: 50, h: 50 }, weapon: null,
        produces: 'swordsman', spawnInterval: 7, upgrades: ['shield_upgrade'], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'firework_stand', name: 'Firework Stand', category: 'production', cost: { stone: 30, straw: 20, wood: 0 },
        construction: { method: 'timed', strikes: 0, seconds: 20 }, strikeBonuses: {},
        hp: 150, armor: 0, magicResist: 0, footprint: { w: 40, h: 40 }, weapon: null,
        produces: 'bomb_rat', spawnInterval: 15, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'siege_workshop', name: 'Siege Workshop', category: 'production', cost: { stone: 30, straw: 20, wood: 0 },
        construction: { method: 'timed', strikes: 0, seconds: 20 }, strikeBonuses: {},
        hp: 200, armor: 0, magicResist: 0, footprint: { w: 50, h: 50 }, weapon: null,
        produces: 'battering_ram', spawnInterval: 10, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'wood_wall', name: 'Wood Wall', category: 'wall', cost: { stone: 0, straw: 0, wood: 10 },
        construction: { method: 'strikes', strikes: 5, seconds: 0 }, strikeBonuses: {},
        hp: 100, armor: 0, magicResist: 0, footprint: { w: 40, h: 10 }, weapon: null,
        produces: null, spawnInterval: 0, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: false },
      { id: 'stone_wall', name: 'Stone Wall', category: 'wall', cost: { stone: 20, straw: 0, wood: 0 },
        construction: { method: 'strikes', strikes: 10, seconds: 0 }, strikeBonuses: {},
        hp: 300, armor: 1, magicResist: 0, footprint: { w: 40, h: 10 }, weapon: null,
        produces: null, spawnInterval: 0, upgrades: [], unlockAtSeconds: 240, repairable: true, custom: false },
      { id: 'x_golem_forge', name: 'Golem Forge (EXPERIMENTAL)', category: 'production', cost: { stone: 40, straw: 0, wood: 0 },
        construction: { method: 'timed', strikes: 0, seconds: 30 }, strikeBonuses: {},
        hp: 300, armor: 0, magicResist: 0, footprint: { w: 50, h: 50 }, weapon: null,
        produces: 'x_stone_golem', spawnInterval: 25, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: true, experimental: true }
    ],
    upgrades: [
      { id: 'giant_rat_upgrade', name: 'Giant Rat', building: 'rat_hut', cost: { stone: 0, straw: 75, wood: 0 }, seconds: 30, scope: 'player',
        effect: { kind: 'periodic_replace', every: 5, unit: 'giant_rat' }, custom: false },
      { id: 'shield_upgrade', name: 'Shield', building: 'barracks', cost: { stone: 40, straw: 0, wood: 0 }, seconds: 30, scope: 'player',
        effect: { kind: 'unit_armor_set', unit: 'swordsman', value: 5, applyToExisting: true }, custom: false }
    ]
  };

  // ------------------------------------------------------------ field status
  // confirmed = from the design brief; proposed = brief's suggested first pass;
  // everything else under a starter entry is provisional (a temporary default).
  const CONFIRMED = [
    'match.nexusDistance', 'match.timeLimit', 'match.strikeInterval',
    'match.resources.stone.amountPerNode', 'match.resources.stone.yieldPerStrike',
    'match.resources.straw.amountPerNode', 'match.resources.straw.yieldPerStrike',
    'buildings.nexus.hp', 'buildings.nexus.armor', 'buildings.nexus.magicResist',
    'buildings.archer_tower.cost.stone', 'buildings.archer_tower.construction.method', 'buildings.archer_tower.construction.strikes',
    'buildings.archer_tower.strikeBonuses',
    'buildings.rat_hut.cost.straw', 'buildings.rat_hut.produces', 'buildings.rat_hut.spawnInterval', 'buildings.rat_hut.upgrades',
    'buildings.barracks.produces', 'buildings.barracks.upgrades',
    'champions.rat_king.moveSpeed', 'champions.rat_king.starterTools', 'champions.rat_king.productionBuildings', 'champions.rat_king.unlockableUnits',
    'champions.lancelot.moveSpeed', 'champions.lancelot.starterTools', 'champions.lancelot.productionBuildings',
    'units.rat.hp', 'units.rat.moveSpeed', 'units.rat.role',
    'units.giant_rat.hp', 'units.giant_rat.attack', 'units.giant_rat.bonuses.kind', 'units.giant_rat.bonuses.perAllies', 'units.giant_rat.bonuses.amount', 'units.giant_rat.bonuses.allyUnit',
    'units.giant_rat.role',
    'units.swordsman.hp', 'units.swordsman.moveSpeed', 'units.swordsman.attack', 'units.swordsman.armor', 'units.swordsman.role',
    'upgrades.giant_rat_upgrade.effect', 'upgrades.giant_rat_upgrade.cost', 'upgrades.giant_rat_upgrade.scope', 'upgrades.shield_upgrade.effect.value',
    'units.bomb_rat.attack', 'units.bomb_rat.role', 'units.bomb_rat.bonuses',
    'units.battering_ram.attack', 'units.battering_ram.attackInterval', 'units.battering_ram.role',
    'buildings.firework_stand.produces', 'buildings.firework_stand.spawnInterval',
    'buildings.siege_workshop.produces', 'buildings.siege_workshop.spawnInterval',
    'buildings.barracks.spawnInterval', 'upgrades.shield_upgrade.effect.unit',
    'upgrades.shield_upgrade.effect.kind'
  ];
  const PROPOSED = ['match.platformWidth', 'match.platformHeight'];

  const RATIONALE = {
    'match.timeoutRule': 'Brief: provisional timeout — higher remaining Nexus HP wins, equal HP draws.',
    'match.bridgeWidth': '60 du = room for ~5 rats abreast; wide enough that one wall segment (40 du) cannot seal it.',
    'match.pathCellSize': '10 du grid: fine enough for 40×10 walls, coarse enough to path 1400×400 instantly.',
    'match.armorDamageFloor': 'Floor of 1 so armored units can always be worn down (no invulnerability at armor ≥ attack).',
    'match.interactRange': '25 du strike/gather reach from a footprint edge — about 3 champion radii.',
    'match.resources': 'Stone 8×10 = 80 (one tower + upgrade), straw 10×5 = 50 (one production building plus change), respawning so 15-minute matches stay economic. Wood is an added resource for the wood wall; both platforms get mirrored identical nodes.',
    'match.repair': '10 HP for 1 stone per strike: repairing a 200 HP tower from half costs 10 stone, about a fifth of a new tower.',
    'match.championRespawnSeconds': 'Champions deal no damage and only hostile test units / towers can hit them; a short respawn avoids dead time.',
    'match.towersTargetChampions': 'Towers prefer troops; champions only if no troop is in range, so builders entering an enemy base are punished.',
    'match.hostileAggroRadius': 'Sandbox hostile test unit acquires enemy units within 80 du.',
    'match.siegeDetectRadius': 'Sandbox siege test unit diverts to towers/production within 140 du, then walls, then the Nexus.',
    'match.wallBreachCellCost': 'When no open route exists, a wall cell costs as much as 30 open cells, so troops breach the thinnest point.',
    'buildings.archer_tower.hp': '200 HP base: only siege/test units hit towers in the starter roster, so this mainly matters for sandbox tests.',
    'buildings.archer_tower.weapon': '10 dmg/1 s, 120 du: kills a 50 HP rat in 5 shots, i.e. one tower roughly cancels two Rat Huts at the Nexus. 15/15 split → 25 dmg (2 shots).',
    'buildings.rat_hut.construction': 'Rat Hut "requires no hammer": modelled as timed self-construction (15 s) after paying.',
    'buildings.barracks.cost': '40 straw: swordsmen are tankier than rats so the building costs a third more.',
    'buildings.barracks.construction': '25 s timed: "construction time" is the brief\'s wording, so timed like the Rat Hut but longer.',
    'buildings.wood_wall': 'Wood first (10 wood, 5 strikes, 100 HP); stone later (unlocks at 240 s, 20 stone, 10 strikes, 300 HP, 1 armor).',
    'units.rat.attack': '4 dmg/1 s, range 8, 0 armor: an unanswered hut drops a Nexus in ~170 s after it completes.',
    'units.giant_rat': 'Speed 10 (same as rats, so packs stay together), armor 1, range 10, 1 s, pack radius 60 du.',
    'units.swordsman': 'Range 10, 1 s interval. Shield applies to already-spawned swordsmen (applyToExisting: true) — editable.',
    'champions.hp': 'Champions: 200 HP, 0 armor. They never deal damage.',
    'upgrades': 'Shield: 40 stone, 30 s timed research. Giant Rat: 75 straw (confirmed), side-wide across every Rat Hut (confirmed); 30 s research is provisional.',
    'units.bomb_rat': 'Confirmed: 50 damage, dies with its bomb, faster than a rat, 15 s spawn. Provisional: 14 du/s, 20 HP (one tower shot kills it — Health Hammer HP lets a tower survive one more bomb), 6 du range.',
    'units.battering_ram': 'Confirmed: 10 damage every 5 s, super slow, 10 s spawn. Provisional: 4 du/s (~250 s Nexus to Nexus), 200 HP, 3 armor so it can survive long enough to reach towers.',
    'buildings.firework_stand': 'Provisional: 30 stone + 20 straw, 20 s timed build, 150 HP, 40×40 — siege costs stone so it competes with towers.',
    'buildings.siege_workshop': 'Provisional: 30 stone + 20 straw, 20 s timed build, 200 HP, 50×50 — mirrors the Firework Stand.'
  };

  // ----------------------------------------------------------- "test" preset
  // Chosen playtest preset = baseline + overrides that earned a change in AI/human
  // playtesting. Each override carries its reason (see BALANCE_CHANGELOG.md).
  const TEST_PRESET_OVERRIDES = [
    { path: 'buildings.archer_tower.weapon.attack', value: 4, from: 10,
      why: 'AI sweep: with base 10 + the confirmed +15 attack-hammer bonus, 0 of 12 AI matches damaged a Nexus. Base attack matters little once hammers add +15, so it drops to 4 and the hammer split carries tower identity.' },
    { path: 'buildings.archer_tower.weapon.interval', value: 3.0, from: 1.0,
      why: 'AI sweep: firing interval was the lever that ended stalls (interval 3 s → 17/20 matches decided by Nexus destruction, avg ~8 min). A 15/15 tower now deals 19 every 3 s (~6.3 DPS).' },
    { path: 'buildings.barracks.cost.straw', value: 30, from: 40,
      why: 'Lancelot lost every cross-faction AI match; Barracks matched to Rat Hut cost (30 straw).' },
    { path: 'buildings.barracks.construction.seconds', value: 15, from: 25,
      why: 'Lancelot opened ~25 s behind Rat King; build time matched to Rat Hut (15 s).' },
    { path: 'units.swordsman.attackInterval', value: 0.75, from: 1.0,
      why: 'Swordsman attack 3 is confirmed; a 0.75 s interval gives 4 DPS vs the rat\'s 4 so Nexus pressure per surviving unit is equal.' }
  ];

  // ------------------------------------------------------------- utilities
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }

  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    const keys = Object.keys(v).sort();
    return '{' + keys.filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }

  function hashString(s) { // FNV-1a 32-bit
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function configHash(cfg) {
    const c = clone(cfg); delete c.meta; return hashString(stableStringify(c));
  }

  function getPath(obj, path) {
    const parts = path.split('.');
    let o = obj;
    for (const p of parts) { if (o == null) return undefined; o = o[p]; }
    return o;
  }

  // path addressing: "units.rat.hp" -> entry with id rat in units[] array
  function resolveEntryPath(cfg, path) {
    const parts = path.split('.');
    const cat = parts[0];
    if (Array.isArray(cfg[cat])) {
      const e = cfg[cat].find(x => x.id === parts[1]);
      return { obj: e, rest: parts.slice(2) };
    }
    return { obj: cfg[cat], rest: parts.slice(1) };
  }
  function getByEntryPath(cfg, path) {
    const r = resolveEntryPath(cfg, path); let o = r.obj;
    for (const p of r.rest) { if (o == null) return undefined; o = o[p]; }
    return o;
  }
  function setByEntryPath(cfg, path, value) {
    const r = resolveEntryPath(cfg, path); let o = r.obj;
    if (!o) throw new Error('No entry for ' + path);
    for (let i = 0; i < r.rest.length - 1; i++) { if (o[r.rest[i]] == null) o[r.rest[i]] = {}; o = o[r.rest[i]]; }
    o[r.rest[r.rest.length - 1]] = value;
  }

  function fieldStatus(path) {
    for (const c of CONFIRMED) if (path === c || path.startsWith(c + '.')) return 'confirmed';
    for (const c of PROPOSED) if (path === c || path.startsWith(c + '.')) return 'proposed';
    return 'provisional';
  }

  function makeBaseline() { return clone(BASELINE); }

  function makePreset(name) {
    const cfg = makeBaseline();
    if (name === 'test') {
      cfg.meta = { preset: 'test', name: 'Test preset (baseline + playtest changes)', notes: '' };
      for (const o of TEST_PRESET_OVERRIDES) setByEntryPath(cfg, o.path, clone(o.value));
    }
    return cfg;
  }

  // Leaves of a config with their status, for balance.json and UI labels.
  function listLeaves(cfg) {
    const out = [];
    function walk(v, path) {
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        for (const k of Object.keys(v)) walk(v[k], path ? path + '.' + k : k);
      } else if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] && 'id' in v[0]) {
        for (const e of v) walk(Object.assign({}, e, { id: undefined }), path + '.' + e.id);
      } else if (Array.isArray(v) && v.length && typeof v[0] === 'object') {
        v.forEach((e) => walk(e, path));
      } else if (v !== undefined) {
        out.push({ path, value: v });
      }
    }
    for (const cat of ['match', 'champions', 'units', 'buildings', 'upgrades']) walk(cfg[cat], cat);
    return out;
  }

  // ------------------------------------------------------------- validation
  const ID_RE = /^[a-z][a-z0-9_]{1,40}$/;

  function validateConfig(cfg) {
    const errors = [];
    const warn = [];
    const E = (path, msg) => errors.push(path + ': ' + msg);
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const num = (path, v, min, max, opts) => {
      opts = opts || {};
      if (typeof v !== 'number' || !isFinite(v)) { E(path, 'must be a number'); return; }
      if (min !== undefined && (opts.exclusiveMin ? v <= min : v < min)) E(path, 'must be ' + (opts.exclusiveMin ? '> ' : '≥ ') + min);
      if (max !== undefined && v > max) E(path, 'must be ≤ ' + max);
      if (opts.int && !Number.isInteger(v)) E(path, 'must be a whole number');
    };
    const cost = (path, c) => {
      if (!isObj(c)) { E(path, 'must be an object {stone, straw, wood}'); return; }
      for (const k of Object.keys(c)) if (ENUMS.resources.indexOf(k) < 0) E(path + '.' + k, 'unknown resource');
      for (const r of ENUMS.resources) num(path + '.' + r, c[r] || 0, 0, 100000, { int: true });
    };

    if (!isObj(cfg)) return { ok: false, errors: ['config: not an object'], warnings: [] };
    if (cfg.schemaVersion !== SCHEMA_VERSION) E('schemaVersion', 'expected ' + SCHEMA_VERSION + ', got ' + cfg.schemaVersion);
    for (const cat of ['champions', 'units', 'buildings', 'upgrades']) if (!Array.isArray(cfg[cat])) E(cat, 'must be an array');
    if (!isObj(cfg.match)) E('match', 'missing');
    if (errors.length) return { ok: false, errors, warnings: warn };

    const ids = new Map();
    for (const cat of ['champions', 'units', 'buildings', 'upgrades']) {
      cfg[cat].forEach((e, i) => {
        const p = cat + '[' + i + ']';
        if (!isObj(e)) { E(p, 'must be an object'); return; }
        if (typeof e.id !== 'string' || !ID_RE.test(e.id)) E(p + '.id', 'must be lowercase letters/digits/underscore, start with a letter (got ' + JSON.stringify(e.id) + ')');
        else if (ids.has(e.id)) E(p + '.id', 'duplicate id "' + e.id + '" (also in ' + ids.get(e.id) + ')');
        else ids.set(e.id, cat);
        if (typeof e.name !== 'string' || !e.name.trim()) E(p + '.name', 'required');
      });
    }
    const byId = (cat) => new Map(cfg[cat].filter(isObj).map(e => [e.id, e]));
    const U = byId('units'), B = byId('buildings'), G = byId('upgrades');

    // match
    const m = cfg.match;
    num('match.tickRate', m.tickRate, 5, 120, { int: true });
    num('match.platformWidth', m.platformWidth, 100, 5000);
    num('match.platformHeight', m.platformHeight, 100, 5000);
    num('match.nexusDistance', m.nexusDistance, 100, 20000);
    if (typeof m.nexusDistance === 'number' && typeof m.platformWidth === 'number' && m.nexusDistance < m.platformWidth + 40)
      E('match.nexusDistance', 'must be at least platformWidth + 40 so the bridge has length');
    num('match.bridgeWidth', m.bridgeWidth, 10, m.platformHeight || 400);
    num('match.pathCellSize', m.pathCellSize, 5, 50);
    num('match.timeLimit', m.timeLimit, 10, 36000);
    if (ENUMS.timeoutRules.indexOf(m.timeoutRule) < 0) E('match.timeoutRule', 'must be one of ' + ENUMS.timeoutRules.join(', '));
    num('match.armorDamageFloor', m.armorDamageFloor, 0, 1000);
    num('match.strikeInterval', m.strikeInterval, 0.05, 60, { exclusiveMin: false });
    num('match.interactRange', m.interactRange, 1, 500);
    cost('match.startingResources', m.startingResources);
    if (!isObj(m.resources)) E('match.resources', 'missing');
    else for (const r of ENUMS.resources) {
      const rr = m.resources[r]; const p = 'match.resources.' + r;
      if (!isObj(rr)) { E(p, 'missing'); continue; }
      num(p + '.nodesPerPlatform', rr.nodesPerPlatform, 0, 200, { int: true });
      num(p + '.amountPerNode', rr.amountPerNode, 1, 100000, { int: true });
      num(p + '.yieldPerStrike', rr.yieldPerStrike, 1, 100000, { int: true });
      num(p + '.respawnSeconds', rr.respawnSeconds, 0, 100000);
      num(p + '.radius', rr.radius, 1, 100);
    }
    num('match.resourceMinNexusDistance', m.resourceMinNexusDistance, 0, 5000);
    num('match.nexusPlacementMargin', m.nexusPlacementMargin, 0, 1000);
    if (!isObj(m.repair)) E('match.repair', 'missing');
    else { num('match.repair.amountPerStrike', m.repair.amountPerStrike, 0, 100000); cost('match.repair.cost', m.repair.cost); }
    num('match.championRespawnSeconds', m.championRespawnSeconds, 0, 3600);
    num('match.hostileAggroRadius', m.hostileAggroRadius, 0, 5000);
    num('match.siegeDetectRadius', m.siegeDetectRadius, 0, 5000);
    num('match.wallBreachCellCost', m.wallBreachCellCost, 1, 100000);
    if (!Array.isArray(m.commonBuildings)) E('match.commonBuildings', 'must be an array');
    else m.commonBuildings.forEach((b, i) => { if (!B.has(b)) E('match.commonBuildings[' + i + ']', 'unknown building "' + b + '"'); });

    // champions
    cfg.champions.forEach((c, i) => {
      if (!isObj(c)) return;
      const p = 'champions.' + (c.id || i);
      num(p + '.moveSpeed', c.moveSpeed, 0, 1000, { exclusiveMin: true });
      num(p + '.hp', c.hp, 1, 1e6);
      num(p + '.armor', c.armor, 0, 1e4);
      num(p + '.radius', c.radius, 1, 100);
      if (!Array.isArray(c.starterTools)) E(p + '.starterTools', 'must be an array');
      else c.starterTools.forEach(t => { if (ENUMS.tools.indexOf(t) < 0) E(p + '.starterTools', 'unknown tool "' + t + '"'); });
      if (!Array.isArray(c.productionBuildings)) E(p + '.productionBuildings', 'must be an array');
      else c.productionBuildings.forEach(b => {
        if (!B.has(b)) E(p + '.productionBuildings', 'missing building "' + b + '"');
        else if (B.get(b).category !== 'production') E(p + '.productionBuildings', '"' + b + '" is not a production building');
      });
      if (!Array.isArray(c.unlockableUnits)) E(p + '.unlockableUnits', 'must be an array');
      else c.unlockableUnits.forEach(u => { if (!U.has(u)) E(p + '.unlockableUnits', 'missing unit "' + u + '"'); });
      if (!Array.isArray(c.passives)) E(p + '.passives', 'must be an array');
      else c.passives.forEach((ps, j) => {
        if (!isObj(ps) || !(ps.kind in ENUMS.passives)) E(p + '.passives[' + j + ']', 'unsupported passive "' + (ps && ps.kind) + '"');
        else num(p + '.passives[' + j + '].value', ps.value, -1e4, 1e4);
        if (isObj(ps) && /_mult$/.test(ps.kind) && !(ps.value > 0)) E(p + '.passives[' + j + '].value', 'multiplier must be > 0');
      });
    });

    // units
    cfg.units.forEach((u, i) => {
      if (!isObj(u)) return;
      const p = 'units.' + (u.id || i);
      num(p + '.hp', u.hp, 1, 1e6);
      num(p + '.moveSpeed', u.moveSpeed, 0, 1000);
      num(p + '.armor', u.armor, 0, 1e4);
      num(p + '.attack', u.attack, 0, 1e5);
      num(p + '.range', u.range, 0, 2000);
      num(p + '.attackInterval', u.attackInterval, 0.05, 600);
      num(p + '.radius', u.radius, 1, 100);
      if (ENUMS.roles.indexOf(u.role) < 0) E(p + '.role', 'must be one of ' + ENUMS.roles.join(', '));
      if (!Array.isArray(u.bonuses)) E(p + '.bonuses', 'must be an array');
      else u.bonuses.forEach((b, j) => {
        const bp = p + '.bonuses[' + j + ']';
        if (!isObj(b) || !(b.kind in ENUMS.bonuses)) { E(bp, 'unsupported bonus "' + (b && b.kind) + '"'); return; }
        if (b.kind !== 'self_destruct') num(bp + '.amount', b.amount, -1e4, 1e4);
        if (b.kind === 'pack_attack') {
          if (!U.has(b.allyUnit)) E(bp + '.allyUnit', 'missing unit "' + b.allyUnit + '"');
          num(bp + '.perAllies', b.perAllies, 1, 1000, { int: true });
          num(bp + '.radius', b.radius, 1, 5000);
        }
      });
    });

    // buildings
    let nexusCount = 0;
    cfg.buildings.forEach((b, i) => {
      if (!isObj(b)) return;
      const p = 'buildings.' + (b.id || i);
      if (ENUMS.buildingCategories.indexOf(b.category) < 0) E(p + '.category', 'must be one of ' + ENUMS.buildingCategories.join(', '));
      if (b.category === 'nexus') { nexusCount++; if (b.id !== 'nexus') E(p + '.id', 'the nexus building must have id "nexus"'); }
      cost(p + '.cost', b.cost);
      if (!isObj(b.construction) || ENUMS.constructionMethods.indexOf(b.construction.method) < 0) E(p + '.construction.method', 'must be one of ' + ENUMS.constructionMethods.join(', '));
      else {
        if (b.construction.method === 'hammer_strikes' || b.construction.method === 'strikes') num(p + '.construction.strikes', b.construction.strikes, 1, 100000, { int: true });
        if (b.construction.method === 'timed') num(p + '.construction.seconds', b.construction.seconds, 0, 100000);
      }
      if (b.strikeBonuses != null && !isObj(b.strikeBonuses)) E(p + '.strikeBonuses', 'must be an object keyed by tool');
      else for (const t of Object.keys(b.strikeBonuses || {})) {
        if (ENUMS.tools.indexOf(t) < 0) E(p + '.strikeBonuses.' + t, 'unknown tool');
        const sb = b.strikeBonuses[t];
        if (!isObj(sb) || ENUMS.strikeBonusStats.indexOf(sb.stat) < 0) E(p + '.strikeBonuses.' + t + '.stat', 'must be one of ' + ENUMS.strikeBonusStats.join(', '));
        else num(p + '.strikeBonuses.' + t + '.amount', sb.amount, -1e4, 1e4);
      }
      num(p + '.hp', b.hp, 1, 1e7);
      num(p + '.armor', b.armor, 0, 1e4);
      num(p + '.magicResist', b.magicResist || 0, 0, 1e4);
      if (!isObj(b.footprint)) E(p + '.footprint', 'must be {w, h}');
      else { num(p + '.footprint.w', b.footprint.w, 5, m.platformWidth || 400); num(p + '.footprint.h', b.footprint.h, 5, m.platformHeight || 400); }
      if (b.category === 'tower') {
        if (!isObj(b.weapon)) E(p + '.weapon', 'towers need a weapon {attack, range, interval}');
        else { num(p + '.weapon.attack', b.weapon.attack, 0, 1e5); num(p + '.weapon.range', b.weapon.range, 1, 5000); num(p + '.weapon.interval', b.weapon.interval, 0.05, 600); }
      }
      if (b.category === 'production') {
        if (!U.has(b.produces)) E(p + '.produces', 'missing unit "' + b.produces + '"');
        num(p + '.spawnInterval', b.spawnInterval, 0.1, 100000);
      }
      if (!Array.isArray(b.upgrades)) E(p + '.upgrades', 'must be an array');
      else b.upgrades.forEach(g => {
        if (!G.has(g)) E(p + '.upgrades', 'missing upgrade "' + g + '"');
        else if (G.get(g).building !== b.id) E(p + '.upgrades', 'upgrade "' + g + '" belongs to "' + G.get(g).building + '"');
      });
      num(p + '.unlockAtSeconds', b.unlockAtSeconds || 0, 0, 1e6);
    });
    if (nexusCount !== 1) E('buildings', 'exactly one building with category "nexus" is required (found ' + nexusCount + ')');

    // upgrades
    cfg.upgrades.forEach((g, i) => {
      if (!isObj(g)) return;
      const p = 'upgrades.' + (g.id || i);
      if (!B.has(g.building)) E(p + '.building', 'missing building "' + g.building + '"');
      cost(p + '.cost', g.cost);
      num(p + '.seconds', g.seconds, 0, 1e6);
      if (ENUMS.upgradeScopes.indexOf(g.scope) < 0) E(p + '.scope', 'must be one of ' + ENUMS.upgradeScopes.join(', '));
      const ef = g.effect;
      if (!isObj(ef) || ENUMS.upgradeEffects.indexOf(ef.kind) < 0) { E(p + '.effect.kind', 'must be one of ' + ENUMS.upgradeEffects.join(', ')); return; }
      if (!U.has(ef.unit)) E(p + '.effect.unit', 'missing unit "' + ef.unit + '"');
      if (ef.kind === 'periodic_replace') {
        num(p + '.effect.every', ef.every, 1, 1000, { int: true });
      }
      if (ef.kind === 'unit_armor_set') num(p + '.effect.value', ef.value, 0, 1e4);
      if (ef.kind === 'unit_stat_add') {
        if (ENUMS.unitStats.indexOf(ef.stat) < 0) E(p + '.effect.stat', 'must be one of ' + ENUMS.unitStats.join(', '));
        num(p + '.effect.amount', ef.amount, -1e5, 1e5);
      }
    });

    // unused-but-referenced sanity warnings
    cfg.units.forEach(u => {
      if (!isObj(u)) return;
      const produced = cfg.buildings.some(b => b.produces === u.id) || cfg.upgrades.some(g => g.effect && g.effect.unit === u.id);
      if (!produced && !u.sandboxOnly) warn.push('units.' + u.id + ': not produced by any building (sandbox spawn only)');
    });
    return { ok: errors.length === 0, errors, warnings: warn };
  }

  // Empty templates for the editor ("New" button) and the handoff template file.
  const TEMPLATES = {
    champion: { id: 'new_champion', name: 'New Champion', moveSpeed: 18, hp: 200, armor: 0, radius: 8, starterTools: ['health_hammer', 'attack_hammer'], productionBuildings: [], unlockableUnits: [], passives: [], custom: true, experimental: true, note: '' },
    unit: { id: 'new_unit', name: 'New Unit', hp: 50, moveSpeed: 10, armor: 0, attack: 3, range: 10, attackInterval: 1.0, role: 'normal', radius: 6, bonuses: [], custom: true, sandboxOnly: false, experimental: true },
    building: { id: 'new_building', name: 'New Building', category: 'production', cost: { stone: 0, straw: 30, wood: 0 }, construction: { method: 'timed', strikes: 0, seconds: 20 }, strikeBonuses: {}, hp: 150, armor: 0, magicResist: 0, footprint: { w: 40, h: 40 }, weapon: null, produces: 'rat', spawnInterval: 10, upgrades: [], unlockAtSeconds: 0, repairable: true, custom: true, experimental: true },
    upgrade: { id: 'new_upgrade', name: 'New Upgrade', building: 'rat_hut', cost: { stone: 20, straw: 0, wood: 0 }, seconds: 20, scope: 'player', effect: { kind: 'unit_stat_add', unit: 'rat', stat: 'hp', amount: 10, applyToExisting: false }, custom: true }
  };

  function migrate(cfg) {
    // Single schema version so far; hook kept for future versions.
    return cfg;
  }

  Object.assign(FF, {
    SCHEMA_VERSION, ENUMS, BASELINE, CONFIRMED, PROPOSED, RATIONALE, TEST_PRESET_OVERRIDES, TEMPLATES,
    clone, stableStringify, hashString, configHash, getPath, getByEntryPath, setByEntryPath,
    fieldStatus, makeBaseline, makePreset, listLeaves, validateConfig, migrate
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
