/* Forge & Fire — exports: summary CSV, replayable match config, roster import/export.
 * Pure functions; the UI only wires these to download buttons. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  const CSV_COLUMNS = [
    'match_id', 'mode', 'preset', 'config_hash', 'sandbox_modified', 'sandbox_override_count', 'seed',
    'L_champion', 'L_controller', 'L_strategy', 'R_champion', 'R_controller', 'R_strategy',
    'winner_side', 'winner_faction', 'decided_by', 'elapsed_s', 'L_nexus_hp', 'R_nexus_hp', 'first_contact_s'
  ];
  const SIDE_COLS = [
    ['first_tower_s', s => s.firsts.tower], ['first_production_s', s => s.firsts.production], ['first_spawn_s', s => s.firsts.spawn],
    ['first_bridge_crossing_s', s => s.firsts.bridgeCrossing], ['first_nexus_damage_s', s => s.firsts.nexusDamage], ['first_contact_s', s => s.firsts.contact],
    ['spent_stone', s => s.stats.spent.stone], ['spent_straw', s => s.stats.spent.straw], ['spent_wood', s => s.stats.spent.wood],
    ['spent_structures', s => s.stats.spentBy.structures], ['spent_upgrades', s => s.stats.spentBy.upgrades], ['spent_repair', s => s.stats.spentBy.repair],
    ['gathered_stone', s => s.stats.gathered.stone], ['gathered_straw', s => s.stats.gathered.straw], ['gathered_wood', s => s.stats.gathered.wood],
    ['towers_built', s => sumCat(s, 'tower')], ['production_built', s => sumCat(s, 'production')], ['walls_built', s => sumCat(s, 'wall')],
    ['units_spawned', s => sumObj(s.stats.unitsSpawned)], ['units_lost', s => sumObj(s.stats.unitsLost)], ['units_alive', s => sumObj(s.unitsAlive)],
    ['units_spawned_by_type', s => objStr(s.stats.unitsSpawned)],
    ['unit_dmg_nexus', s => s.stats.unitDamage.nexus], ['unit_dmg_structures', s => s.stats.unitDamage.structures],
    ['unit_dmg_walls', s => s.stats.unitDamage.walls], ['unit_dmg_units', s => s.stats.unitDamage.units],
    ['tower_dmg', s => s.stats.towerDamage], ['tower_shots', s => s.stats.towerShots], ['tower_kills', s => s.stats.towerKills],
    ['build_strikes', s => s.stats.strikes.build], ['gather_strikes', s => s.stats.strikes.gather], ['repair_strikes', s => s.stats.strikes.repair],
    ['upgrades', s => (s.upgrades || []).join('|')]
  ];
  let BUILDING_CAT = {};
  function sumObj(o) { let t = 0; for (const k in o) t += o[k]; return t; }
  function objStr(o) { return Object.keys(o).sort().map(k => k + ':' + o[k]).join('|'); }
  function sumCat(s, cat) { let t = 0; for (const k in s.stats.built) if (BUILDING_CAT[k] === cat) t += s.stats.built[k]; return t; }

  function csvHeader() {
    const cols = CSV_COLUMNS.slice();
    for (const k of ['L', 'R']) for (const [n] of SIDE_COLS) cols.push(k + '_' + n);
    cols.push('stall_flags');
    return cols;
  }
  function csvEscape(v) {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function summaryRow(summary, cfg, matchId) {
    BUILDING_CAT = {}; for (const b of cfg.buildings) BUILDING_CAT[b.id] = b.category;
    const r = summary.result || {};
    const row = [
      matchId || '', summary.mode, summary.preset, summary.configHash, summary.sandboxModified ? 'yes' : 'no', summary.sandboxOverrides.length, summary.seed,
      summary.L.champion, summary.L.controller, summary.L.strategy, summary.R.champion, summary.R.controller, summary.R.strategy,
      r.winner || (summary.result ? 'draw' : 'unfinished'), r.winnerFaction || '', r.decidedBy || '', r.elapsed != null ? r.elapsed : summary.time,
      round(summary.L.nexusHp), round(summary.R.nexusHp), summary.firstContact
    ];
    for (const k of ['L', 'R']) for (const [, f] of SIDE_COLS) { const v = f(summary[k]); row.push(typeof v === 'number' ? round(v) : v); }
    row.push((r.stalls || []).join('|'));
    return row;
  }
  function round(v) { return typeof v === 'number' ? Math.round(v * 100) / 100 : v; }
  function toCsv(rows) { return rows.map(r => r.map(csvEscape).join(',')).join('\n') + '\n'; }
  function summariesToCsv(items, cfg) { // items: [{summary, matchId}]
    return toCsv([csvHeader()].concat(items.map(it => summaryRow(it.summary, it.cfg || cfg, it.matchId))));
  }

  // Replayable match configuration: exact config + seed + sides + recorded human/sandbox commands.
  function matchConfigExport(sim, extra) {
    const sides = {};
    for (const k of ['L', 'R']) { const S = sim.sides[k]; sides[k] = { champion: S.champion, controller: S.controller, strategy: S.strategy, startResources: S.startResources }; }
    const humanCmds = sim.commands.filter(c => sim.sides[c.side].controller !== 'ai');
    return Object.assign({
      kind: 'forge_fire_match_config', schemaVersion: FF.SCHEMA_VERSION,
      exportedNote: 'Replay: load in the browser (Results → Load match config) or FF.runHeadless(config, {seed, sides, mode, replayCommands}).',
      mode: sim.mode, seed: sim.seedInput, preset: sim.cfg.meta && sim.cfg.meta.preset, configHash: FF.configHash(sim.cfg),
      sandboxModified: sim.mode === 'sandbox' || sim.sandboxOverrides.length > 0,
      sandboxOverrides: FF.clone(sim.sandboxOverrides),
      sides, config: FF.clone(sim.cfg), commands: FF.clone(humanCmds),
      result: FF.clone(sim.result), summary: sim.summary(), log: sim.log.slice()
    }, extra || {});
  }

  // Roster/balance import. Never mutates the caller's config; returns {ok, config, errors, warnings}.
  function parseRosterImport(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, errors: ['JSON parse error: ' + e.message] }; }
    if (obj && obj.kind === 'forge_fire_match_config' && obj.config) obj = obj.config;
    if (obj && obj.kind === 'forge_fire_balance' && obj.presets) obj = obj.presets.test || obj.presets.baseline;
    if (!obj || typeof obj !== 'object') return { ok: false, errors: ['Not a JSON object'] };
    if (obj.schemaVersion == null) return { ok: false, errors: ['Missing schemaVersion'] };
    obj = FF.migrate(obj);
    // Fill optional keys that older exports may lack, but never invent required data.
    if (!obj.meta) obj.meta = { preset: 'imported', name: 'Imported', notes: '' };
    const v = FF.validateConfig(obj);
    if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
    return { ok: true, config: obj, errors: [], warnings: v.warnings };
  }
  function rosterExport(cfg) {
    const out = FF.clone(cfg);
    out.kind = 'forge_fire_roster';
    out.exportedAt = new Date().toISOString();
    return out;
  }

  Object.assign(FF, { csvHeader, summaryRow, toCsv, summariesToCsv, matchConfigExport, parseRosterImport, rosterExport });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
