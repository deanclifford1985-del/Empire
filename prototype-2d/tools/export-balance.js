#!/usr/bin/env node
/* Writes handoff/balance.json (engine-neutral) and handoff/empty_template.json.
 * Includes AI batch aggregates from handoff/ai-results/*.json when present. */
'use strict';
const path = require('path'), fs = require('fs');
for (const f of ['data', 'path', 'sim', 'ai', 'report', 'handoff']) require(path.join(__dirname, '..', 'src', f + '.js'));
const FF = globalThis.FF;
const H = path.join(__dirname, '..', 'handoff');
const obs = {};
for (const p of ['baseline', 'test']) {
  const f = path.join(H, 'ai-results', p + '.json');
  if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); obs[p] = { configHash: j.configHash, seeds: j.seeds, strategy: j.strategy, aggregate: j.aggregate }; }
}
const out = FF.buildBalanceExport({ aiObservations: Object.keys(obs).length ? obs : null });
fs.writeFileSync(path.join(H, 'balance.json'), JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(H, 'empty_template.json'), JSON.stringify({ kind: 'forge_fire_template', schemaVersion: FF.SCHEMA_VERSION,
  note: 'Copy an entry into champions/units/buildings/upgrades of a roster export, give it a unique stable id, then import in the editor.',
  templates: FF.TEMPLATES, supportedPassives: FF.ENUMS.passives, supportedBonuses: FF.ENUMS.bonuses, supportedUpgradeEffects: FF.ENUMS.upgradeEffects }, null, 2));
console.log('wrote handoff/balance.json (' + Math.round(fs.statSync(path.join(H, 'balance.json')).size / 1024) + ' KB) and handoff/empty_template.json');
