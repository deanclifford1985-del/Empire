/* Forge & Fire — engine-neutral balance.json builder (schema, rules, scenarios).
 * Shared by the browser export button and tools/export-balance.js. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  const UNITS = {
    distance: 'du (design units). Map, ranges, radii, footprints and speeds use du.',
    speed: 'du/s', time: 's (seconds)', hp: 'hit points', damage: 'hit points per hit', armor: 'flat damage reduction per hit',
    cost: 'integer resource amounts {stone, straw, wood}', interval: 's between attacks / strikes / spawns', count: 'integer'
  };

  const DESIGN_UNIT_CONVERSION = {
    status: 'PROPOSED — not confirmed by design. Pick one before importing distances into Unreal.',
    proposal: '1 du = 10 Unreal units (10 cm).',
    consequences: [
      'Nexus distance 1000 du = 100 m; platform 400 du = 40 m; bridge 600 du long × 60 du wide = 60 m × 6 m.',
      'Rat King 20 du/s = 2.0 m/s (brisk walk); Lancelot 16 du/s = 1.6 m/s; rat 10 du/s = 1.0 m/s; swordsman 7 du/s = 0.7 m/s.',
      'Archer Tower range 120 du = 12 m; interact range 25 du = 2.5 m.',
      'If champions feel slow in third-person 3D, scale speeds with the map (keep crossing *times*, which is what balance tested), not speeds alone.'
    ],
    alternative: '1 du = 1 Unreal unit (1 cm) keeps numbers literal but makes the 3D map 10 m across — too small for an open world.'
  };

  const RULES = [
    { id: 'tick', rule: 'Simulation runs at a fixed tick (match.tickRate, default 20/s). All times convert to whole ticks (round(seconds × tickRate)). Pause stops every timer.' },
    { id: 'damage', rule: 'damage = max(match.armorDamageFloor, attack − armor) when attack > 0; zero-attack hits (construction, repair) deal no damage. Damage from all sources in a tick is queued and applied simultaneously.' },
    { id: 'nexus', rule: 'One Nexus per side, placed instantly once at match start inside its own platform (inset by match.nexusPlacementMargin). Destroying it ends the match. Both destroyed on the same tick = draw.' },
    { id: 'timeout', rule: 'At match.timeLimit: "higher_nexus_hp" → higher remaining Nexus HP wins, equal HP draws; "draw" → always a draw. The result records decidedBy.' },
    { id: 'gather', rule: 'A champion strike on a resource node within match.interactRange of its edge yields yieldPerStrike (capped by what the node holds). Nodes respawn full after respawnSeconds (0 = never). Champions may only gather on their own platform (match.gatherOwnPlatformOnly).' },
    { id: 'cost', rule: 'Structure cost is charged exactly once, at placement. Invalid placement charges nothing.' },
    { id: 'placement', rule: 'Footprint must lie inside the owner\'s platform, not overlap structures, resource nodes or units, and (for non-wall structures) must not create any sealed pocket of walkable ground — walls are breakable, buildings are not.' },
    { id: 'construction', rule: 'hammer_strikes: one strike per match.strikeInterval (× build_strike_interval_mult) from within interactRange of the footprint, own structures only, requires a hammer; each strike +1 progress plus the hammer\'s strikeBonus (Health Hammer +1 max HP, Attack Hammer +1 attack). strikes: same without bonuses, any or no tool. timed: completes after seconds with no champion. instant: complete on placement. Progress lives on the structure, so it persists across champion movement and hammer switches.' },
    { id: 'incomplete', rule: 'Incomplete structures never fire or spawn.' },
    { id: 'repair', rule: 'A strike on an own complete, damaged, repairable structure pays match.repair.cost and restores amountPerStrike HP (capped at max HP). Nexus repair only if match.repair.nexusRepairable.' },
    { id: 'production', rule: 'A complete production building spawns its unit every spawnInterval seconds (first spawn one full interval after completion). Units spawn at the free cell next to the building nearest the enemy and march immediately.' },
    { id: 'periodic_replace', rule: 'Upgrade effect: spawn slot N of a covered building (counted per building from its first spawn) is replaced by effect.unit when N % every == 0 → slots 5, 10, 15. Scope "player" covers every building of upgrade.building the side owns, including ones built later (Giant Rat); scope "building" covers only the researching building.' },
    { id: 'self_destruct', rule: 'Unit bonus: the unit\'s first hit lands (attack − armor, floor applies) and the unit dies on that same tick (Bomb Rat). Counted as a detonation, not a tower kill.' },
    { id: 'unit_armor_set', rule: 'Upgrade effect: units of effect.unit spawned after completion get armor = value; if applyToExisting, living units are changed when research completes.' },
    { id: 'pack_attack', rule: 'Unit bonus: +amount attack per perAllies allied allyUnit units within radius du (centre to centre, self excluded), counted at each attack.' },
    { id: 'role_normal', rule: 'Normal units march to the enemy Nexus along the shortest route, pass enemy troops, and ignore towers and production buildings. They attack only the Nexus — and an enemy wall when no open route to the Nexus exists (breach mode; walls cost match.wallBreachCellCost cells of path, so they breach the cheapest point).' },
    { id: 'role_hostile', rule: 'Hostile units attack the nearest enemy unit or champion within match.hostileAggroRadius (ties → lowest id), otherwise march like normal units.' },
    { id: 'role_siege', rule: 'Siege units attack the nearest enemy tower or production building within match.siegeDetectRadius, then the nearest enemy wall, then march to the Nexus (ties → lowest id).' },
    { id: 'walls', rule: 'Walls block enemy movement. Friendly walls act as gates for their owner\'s troops and champion (provisional).' },
    { id: 'tower_targeting', rule: 'Towers keep their current target while valid; otherwise pick the nearest enemy troop in range (centre distance − radius ≤ range, ties → lowest id); champions only if no troop is in range and match.towersTargetChampions.' },
    { id: 'champions', rule: 'Champions gather, build and repair. They deal zero combat damage. If killed (towers / hostile test units) they respawn at their Nexus after match.championRespawnSeconds.' },
    { id: 'symmetry', rule: 'Every placement snap and tie-break is side-relative, so identical inputs on mirrored sides give mirrored results (verified by test).' }
  ];

  const SCENARIOS = [
    { id: 'S01', name: 'Tower cost debited once', setup: '120 stone; place Archer Tower; strike to completion; try two more towers.', expected: 'Stone 70 after placement and after 30 strikes; second tower OK (20 left); third rejected insufficient_resources with no debit.' },
    { id: 'S02', name: '29 vs 30 strikes', setup: 'Build tower; stop at 29 strikes with an enemy rat in range.', expected: 'Not operational and fires 0 shots at 29; operational exactly at strike 30 and starts firing.' },
    { id: 'S03', name: '15/15 split', setup: '15 Health Hammer strikes then 15 Attack Hammer strikes.', expected: 'max HP = base + 15, attack = base + 15.' },
    { id: 'S04', name: 'Strike cadence', setup: '30 strikes at strikeInterval 1.0 s.', expected: 'Exactly 1.0 s between strikes; strike 1 → strike 30 spans 29.0 s.' },
    { id: 'S05', name: 'Progress persistence', setup: '10 Health strikes, walk away, switch to Attack Hammer, return and finish.', expected: 'Progress 10 kept; final +10 HP / +20 attack.' },
    { id: 'S06', name: 'Pause', setup: 'Pause with a timed build, a marching unit, a spawn timer and a research timer active; tick 500×; then single-step.', expected: 'No state change while paused; single-step advances exactly one tick.' },
    { id: 'S07', name: 'Rat Hut cadence', setup: 'Champion with no hammers places Rat Hut.', expected: 'Completes after 15 s with no strikes; spawns at +10, +20, +30, +40 s after completion; rats march immediately.' },
    { id: 'S08', name: 'Giant Rat slots', setup: 'Upgraded Rat Hut runs 16 spawns.', expected: 'Slots 5, 10, 15 are Giant Rats; all others regular rats.' },
    { id: 'S09', name: 'Pack bonus', setup: 'Giant Rat with 0–4 allied rats within 60 du, one rat at 80 du, one enemy rat adjacent.', expected: 'Attack 5, 5, 6, 6, 7; far rat and enemy rat not counted.' },
    { id: 'S10', name: 'Shield', setup: 'Swordsman alive, Shield researched; then tower hits a shielded swordsman.', expected: 'Armor 2 → 5 (existing too with applyToExisting:true; stays 2 with false); tower 10 attack deals 5.' },
    { id: 'S11', name: 'Alternative path', setup: 'Enemy wall line with a gap.', expected: 'Route stays open; troops go around; 0 wall damage.' },
    { id: 'S12', name: 'Blocked path', setup: 'Enemy walls seal the bridge mouth.', expected: 'Route status blocked_breach; troops breach the same wall on every rerun, then reach the Nexus.' },
    { id: 'S13', name: 'Sealing with buildings', setup: 'Two towers across the bridge mouth.', expected: 'Second tower rejected would_seal_route.' },
    { id: 'S14', name: 'Nexus elimination', setup: '30 rats at the enemy Nexus.', expected: 'Match ends nexus_destroyed with the attacker as winner; no further ticks.' },
    { id: 'S15', name: 'Timeout', setup: '20 s time limit with equal / unequal Nexus HP and with timeoutRule draw.', expected: 'timeout_equal_nexus_hp_draw; timeout_higher_nexus_hp; timeout_draw_rule. Undamaged Nexuses raise a stall flag.' },
    { id: 'S16', name: 'Roles', setup: 'Opposing rats meet; rat passes an enemy hut; hostile test unit meets a rat; siege test unit near tower + wall.', expected: 'Rats pass unharmed; hut untouched; hostile attacks the rat; siege hits tower, then wall, then Nexus.' },
    { id: 'S17', name: 'Mirror symmetry', setup: 'Mirror match with identical AI random streams.', expected: 'Identical first-event timings, spawns and Nexus HP for both sides; draw.' },
    { id: 'S19', name: 'Side-wide Giant Rat', setup: 'Research Giant Rat (75 straw) at one hut, then build a second hut.', expected: 'Straw −75, no stone; slots 5, 10, 15 are Giant Rats at both huts; a second purchase is rejected.' },
    { id: 'S20', name: 'Bomb Rat', setup: 'Bomb Rat reaches a tower that cannot shoot; then 4 bombs vs a base tower and vs a +15 HP tower.', expected: '50 damage, bomber dies with the bomb (counted as a detonation); 4 bombs kill 200 HP, not 215 HP.' },
    { id: 'S21', name: 'Battering Ram and siege cadence', setup: 'Ram at an enemy tower; Firework Stand and Siege Workshop complete.', expected: 'Ram hits for 10 every 5.0 s and survives; Bomb Rats every 15 s, Rams every 10 s; each champion can only build its own siege building.' },
    { id: 'S18', name: 'Custom roster round trip', setup: 'Add champion + building + unit from templates; export JSON; import; play.', expected: 'Imports cleanly; custom unit spawns in a full match. Invalid imports (missing ref, negative HP, unknown passive, no schema, duplicate id, bad JSON) rejected, roster untouched.' }
  ];

  const SCHEMA = {
    match: {
      tickRate: 'ticks/s (simulation detail; not a balance value)', platformWidth: 'du', platformHeight: 'du', nexusDistance: 'du between default Nexus spots',
      bridgeWidth: 'du', pathCellSize: 'du (2D pathing grid; see Unreal handoff)', timeLimit: 's', timeoutRule: 'enum ' + FF.ENUMS.timeoutRules.join('|'),
      armorDamageFloor: 'hp', strikeInterval: 's', interactRange: 'du from footprint/node edge', startingResources: 'cost',
      resources: '{stone|straw|wood: {nodesPerPlatform: count, amountPerNode, yieldPerStrike, respawnSeconds: s (0=never), radius: du}}',
      gatherOwnPlatformOnly: 'bool', resourceMinNexusDistance: 'du', nexusPlacementMargin: 'du', repair: '{amountPerStrike: hp, cost, nexusRepairable: bool}',
      championRespawnSeconds: 's', towersTargetChampions: 'bool', hostileAggroRadius: 'du', siegeDetectRadius: 'du', wallBreachCellCost: 'path cells', commonBuildings: 'building ids every champion can build'
    },
    champion: { id: 'stable id [a-z][a-z0-9_]', name: 'text', moveSpeed: 'du/s', hp: 'hp', armor: 'hp', radius: 'du', starterTools: 'tool ids ' + FF.ENUMS.tools.join('|'), productionBuildings: 'building ids (category production)', unlockableUnits: 'unit ids', passives: '[{kind, value}] kind ∈ ' + Object.keys(FF.ENUMS.passives).join('|') },
    unit: { id: 'stable id', hp: 'hp', moveSpeed: 'du/s', armor: 'hp', attack: 'hp/hit', range: 'du edge to edge', attackInterval: 's', role: FF.ENUMS.roles.join('|'), radius: 'du (collision/footprint; 2D units may overlap)', bonuses: '[{kind ∈ ' + Object.keys(FF.ENUMS.bonuses).join('|') + ', ...}]', sandboxOnly: 'bool' },
    building: { id: 'stable id', category: FF.ENUMS.buildingCategories.join('|'), cost: 'cost', construction: '{method ∈ ' + FF.ENUMS.constructionMethods.join('|') + ', strikes: count, seconds: s}', strikeBonuses: '{toolId: {stat ∈ maxHp|attack, amount}}', hp: 'hp', armor: 'hp', magicResist: 'hp (unused: all damage is physical)', footprint: '{w, h} du', weapon: '{attack: hp, range: du from centre, interval: s} | null', produces: 'unit id', spawnInterval: 's', upgrades: 'upgrade ids', unlockAtSeconds: 's into match', repairable: 'bool' },
    upgrade: { id: 'stable id', building: 'building id that researches it', cost: 'cost', seconds: 's (timed research)', scope: FF.ENUMS.upgradeScopes.join('|'), effect: '{kind ∈ ' + FF.ENUMS.upgradeEffects.join('|') + ', unit, every | value | stat+amount, applyToExisting}' },
    references: [
      'champion.productionBuildings → buildings[].id with category production',
      'champion.unlockableUnits → units[].id', 'building.produces → units[].id', 'building.upgrades → upgrades[].id whose upgrade.building is this building',
      'upgrade.effect.unit → units[].id', 'unit.bonuses[pack_attack].allyUnit → units[].id', 'match.commonBuildings → buildings[].id', 'exactly one building with id "nexus"'
    ]
  };

  function statusTable(cfg) {
    return FF.listLeaves(cfg).map(l => {
      const st = FF.fieldStatus(l.path.replace(/\.(\d+)(\.|$)/g, '$2'));
      const key = Object.keys(FF.RATIONALE).filter(k => l.path === k || l.path.indexOf(k + '.') === 0).sort((a, b) => b.length - a.length)[0];
      return { path: l.path, value: l.value, status: st, rationale: key ? FF.RATIONALE[key] : '' };
    });
  }

  function buildBalanceExport(extra) {
    extra = extra || {};
    const baseline = FF.makePreset('baseline'), test = FF.makePreset('test');
    const strip = (c) => { const o = FF.clone(c); return o; };
    return {
      kind: 'forge_fire_balance', schemaVersion: FF.SCHEMA_VERSION,
      generatedBy: 'Forge & Fire 2D prototype (prototype-2d/)', generatedAt: extra.generatedAt || new Date().toISOString(),
      units: UNITS, designUnitConversion: DESIGN_UNIT_CONVERSION,
      presets: { baseline: strip(baseline), test: strip(test) },
      presetHashes: { baseline: FF.configHash(baseline), test: FF.configHash(test) },
      testPresetChanges: FF.TEST_PRESET_OVERRIDES.map(o => ({ path: o.path, from: o.from, to: o.value, why: o.why, source: 'AI-vs-AI sweep (tools/batch.js) — confirm by human playtest' })),
      fieldStatus: { legend: { confirmed: 'from the design brief', proposed: 'brief\'s suggested first pass', provisional: 'temporary default picked to make the game run' }, baseline: statusTable(baseline) },
      supportedKinds: { passives: FF.ENUMS.passives, bonuses: FF.ENUMS.bonuses, upgradeEffects: FF.ENUMS.upgradeEffects, roles: FF.ENUMS.roles, constructionMethods: FF.ENUMS.constructionMethods, tools: FF.ENUMS.tools, resources: FF.ENUMS.resources },
      schema: SCHEMA, rules: RULES, scenarios: SCENARIOS,
      templates: FF.TEMPLATES,
      notInGameplayData: 'Colors, screen sizes, camera, zoom and input bindings are presentation-only (src/render.js, src/ui.js) and deliberately excluded.',
      aiObservations: extra.aiObservations || null
    };
  }

  Object.assign(FF, { HANDOFF_UNITS: UNITS, DESIGN_UNIT_CONVERSION, RULES, SCENARIOS, SCHEMA_DOC: SCHEMA, buildBalanceExport, statusTable });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
