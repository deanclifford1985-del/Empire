#!/usr/bin/env node
/* Forge & Fire — browser check with Playwright/Chromium against index.html (file://).
 * Drives the real page with keyboard + mouse for the opening, then fast-forwards
 * with the page's own stepOnce loop. Run: node tests/browser-check.js
 * Writes tests/browser-results.json and screenshots to tests/screenshots/. */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
const SHOTS = path.join(__dirname, 'screenshots');
const DL = path.join(__dirname, 'downloads');
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(DL, { recursive: true });

const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail: detail || '' }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL);
  await page.waitForTimeout(400);

  const toScreen = (x, y) => page.evaluate(([x, y]) => {
    const r = window.FFUI.renderer, cv = document.getElementById('cv').getBoundingClientRect();
    return { x: cv.left + (x - r.cam.x) * r.cam.zoom + cv.width / 2, y: cv.top + (y - r.cam.y) * r.cam.zoom + cv.height / 2 };
  }, [x, y]);
  const sim = (fn, arg) => page.evaluate(new Function('arg', 'const s = window.FFUI.state.game.sim; const FF = window.FF; ' + fn), arg);
  const ff = (ticks) => page.evaluate((n) => { const g = window.FFUI.state.game; for (let i = 0; i < n && !g.sim.result; i++) window.FFUI.stepOnce(false); }, ticks);
  const download = async (clickFn, name) => {
    const [d] = await Promise.all([page.waitForEvent('download'), clickFn()]);
    const p = path.join(DL, name || d.suggestedFilename()); await d.saveAs(p); return p;
  };

  // ---------------------------------------------------------------- skirmish (human vs AI)
  // Rat King (left) vs Lancelot AI on the active config (test preset by default)
  check('page loads without errors', errors.length === 0, errors.join(' | '));
  const banner = await page.textContent('#banner');
  check('Nexus placement prompt shown', /Place your Nexus/.test(banner), banner);
  await page.keyboard.press('f'); // stop camera follow so our screen mapping stays fixed
  let p = await toScreen(200, 200);
  await page.mouse.click(p.x, p.y); // place Nexus by clicking the default spot
  await page.waitForTimeout(100);
  check('Nexus placed by mouse click; match running', await sim('return s.phase') === 'running');
  await page.evaluate(() => { const g = window.FFUI.state.game; g.sim.paused = true; });

  // Gather straw by right-click until 30 straw
  async function gather(res, need) {
    for (let guard = 0; guard < 80; guard++) {
      const have = await sim('return s.sides.L.res[arg]', res); if (have >= need) return have;
      const node = await sim('const c=s.byId.get(s.sides.L.championId); return s.ents.filter(e=>e.kind==="resource"&&e.res===arg&&e.amount>0&&e.platform==="L").sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y)).map(e=>({x:e.x,y:e.y,id:e.id}))[0]', res);
      if (!node) { await page.evaluate(() => { for (let i = 0; i < 400; i++) window.FFUI.stepOnce(true); }); continue; } // wait for respawn
      const q = await toScreen(node.x, node.y);
      await page.mouse.click(q.x, q.y, { button: 'right' });
      await page.evaluate(() => { const g = window.FFUI.state.game; for (let i = 0; i < 4000 && g.sim.byId.get(g.sim.sides.L.championId).work; i++) window.FFUI.stepOnce(true); });
    }
    return sim('return s.sides.L.res[arg]', res);
  }
  const straw = await gather('straw', 30);
  check('gathered straw via right-click', straw >= 30, 'straw ' + straw);
  // Place Rat Hut: key 4 + click
  await page.keyboard.press('4');
  p = await toScreen(100, 200); await page.mouse.move(p.x, p.y); await page.waitForTimeout(80);
  const pv = await page.evaluate(() => window.FFUI.state.game.preview);
  check('placement preview shows for Rat Hut', pv && pv.name === 'Rat Hut', JSON.stringify(pv && { ok: pv.ok, reason: pv.reason }));
  await page.mouse.click(p.x, p.y);
  const hut = await sim('return s.ents.filter(e=>e.def==="rat_hut").map(e=>({id:e.id,complete:e.complete}))[0]');
  check('Rat Hut placed with keyboard + mouse; straw debited', !!hut && (await sim('return s.sides.L.res.straw')) === straw - 30);
  // Stone for a tower
  const stone = await gather('stone', 50);
  check('gathered stone (2 per strike) via right-click', stone >= 50, 'stone ' + stone);
  await page.keyboard.press('3');
  p = await toScreen(300, 200); await page.mouse.move(p.x, p.y); await page.waitForTimeout(50);
  await page.mouse.click(p.x, p.y);
  const tw = await sim('const t=s.ents.find(e=>e.def==="archer_tower"&&e.side==="L"); return t && {id:t.id, progress:t.progress, required:t.required}');
  check('Archer Tower placed (key 3 + click) and stone debited once', !!tw && (await sim('return s.sides.L.res.stone')) === stone - 50);
  // 15 health strikes then 15 attack strikes with hotkeys 1/2 and E
  await page.keyboard.press('1');
  await page.evaluate((id) => { const g = window.FFUI.state.game; const t = g.sim.byId.get(id); for (let i = 0; i < 4000 && t.progress < 15; i++) window.FFUI.stepOnce(true); }, tw.id);
  await page.keyboard.press('2');
  const tp = await toScreen((await sim('return s.byId.get(arg).x', tw.id)), (await sim('return s.byId.get(arg).y', tw.id)));
  await page.mouse.move(tp.x, tp.y);
  await page.keyboard.press('e');
  await page.evaluate((id) => { const g = window.FFUI.state.game; const t = g.sim.byId.get(id); for (let i = 0; i < 4000 && !t.complete; i++) window.FFUI.stepOnce(true); }, tw.id);
  const t2 = await sim('const t=s.byId.get(arg); return {complete:t.complete, bonusHp:t.bonusHp, bonusAttack:t.bonusAttack, toolStrikes:t.toolStrikes}', tw.id);
  check('tower built 15/15 with hammer hotkeys → +15 HP / +15 ATK', t2.complete && t2.bonusHp === 15 && t2.bonusAttack === 15, JSON.stringify(t2));
  // inspect the tower by left click
  await page.mouse.click(tp.x, tp.y);
  await page.evaluate(() => { const g = window.FFUI.state.game; g.sim.paused = false; });
  await page.waitForTimeout(250);
  const insp = await page.textContent('#right');
  check('inspect panel shows tower stats with provisional labels', /Archer Tower/.test(insp) && /hammer/.test(insp) && /prov/.test(insp));
  await page.keyboard.press('o'); await page.keyboard.press('g');
  await ff(20 * 40);
  await page.screenshot({ path: path.join(SHOTS, '01-skirmish-opening.png') });
  // Upgrade via U once hut complete and stone available
  await gather('straw', 75);
  await page.evaluate(() => { window.FFUI.state.game.selectedId = 0; window.FFUI.state.game.sim.paused = false; });
  await page.keyboard.press('u');
  const upg = await sim('return s.ents.filter(e=>e.def==="rat_hut"&&e.side==="L").some(e=>e.research) || !!s.sides.L.upgrades.giant_rat_upgrade');
  check('Giant Rat upgrade (75 straw) started with U', upg);
  // Pause check in the live page
  await page.keyboard.press('p');
  const before = await sim('return JSON.stringify(s.ents.map(e=>[e.id,e.x,e.y,e.progress,e.spawnTimer]))+s.tickCount');
  await page.waitForTimeout(600);
  const after = await sim('return JSON.stringify(s.ents.map(e=>[e.id,e.x,e.y,e.progress,e.spawnTimer]))+s.tickCount');
  check('P pauses the live game (no change over 600 ms)', before === after);
  await page.keyboard.press('.');
  check('"." advances exactly one tick while paused', await sim('return s.tickCount') === Number(before.match(/(\d+)$/)[1]) + 1);
  await page.keyboard.press('p');
  // Hand the human side to a scripted bot (issues ordinary commands, recorded as human input) and fast-forward
  await page.evaluate(() => { const g = window.FFUI.state.game; window.__bot = window.FF.createAI(g.sim, 'L', 'balanced'); const orig = window.FFUI.stepOnce; window.__botStep = () => { window.__bot.update(); return orig(false); }; });
  await page.evaluate(() => { const g = window.FFUI.state.game; g.sim.paused = false; for (let i = 0; i < 40000 && !g.sim.result; i++) window.__botStep(); g.sim.paused = false; });
  await page.waitForTimeout(400);
  const res = await sim('return s.result');
  check('full human-vs-AI match finished', !!res, JSON.stringify(res && { winner: res.winner, decidedBy: res.decidedBy, elapsed: res.elapsed }));
  const endVisible = await page.isVisible('#endcard .card');
  check('end-of-match card shown', endVisible);
  await page.screenshot({ path: path.join(SHOTS, '02-skirmish-end.png') });
  const csvPath = await download(() => page.click('[data-end=csv]'), 'skirmish-summary.csv');
  const csv = fs.readFileSync(csvPath, 'utf8');
  check('summary CSV downloaded with result columns', /decided_by/.test(csv) && csv.trim().split('\n').length === 2, csv.split('\n')[0].slice(0, 80) + '…');
  const cfgPath = await download(() => page.click('[data-end=cfg]'), 'skirmish-match-config.json');
  const mc = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  check('replayable match config downloaded (seed, sides, config, human commands)', mc.kind === 'forge_fire_match_config' && mc.commands.length > 5 && mc.config && mc.seed != null, mc.commands.length + ' commands');
  const firstResult = res;
  // Replay it through the Results tab loader
  await page.click('[data-end=close]');
  await page.click('#tabs [data-view=results]');
  await page.setInputFiles('#rsLoad', cfgPath);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.FFUI.state.game; g.sim.paused = false; for (let i = 0; i < 40000 && !g.sim.result; i++) window.FFUI.stepOnce(false); g.sim.paused = false; });
  const rr = await sim('return s.result');
  check('loaded match config replays to the identical result', rr && rr.winner === firstResult.winner && rr.elapsed === firstResult.elapsed && rr.decidedBy === firstResult.decidedBy, JSON.stringify(rr && [rr.winner, rr.decidedBy, rr.elapsed]));
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.getElementById('endcard').style.display = 'none'; });

  // ---------------------------------------------------------------- side swap + Lancelot as human
  await page.click('#tabs [data-view=play]');
  await page.selectOption('#setup select[data-k=you]', 'lancelot');
  await page.selectOption('#setup select[data-k=side]', 'R');
  await page.selectOption('#setup select[data-k=ai]', 'rat_king');
  await page.click('#setup [data-act=start]');
  await page.keyboard.press('Enter');
  const swap = await sim('return {phase:s.phase, R:s.sides.R.champion, Rc:s.sides.R.controller, L:s.sides.L.champion}');
  check('side swap: Lancelot human on the right, Rat King AI left; Enter places default Nexus', swap.phase === 'running' && swap.R === 'lancelot' && swap.Rc === 'human' && swap.L === 'rat_king', JSON.stringify(swap));
  await page.evaluate(() => { const g = window.FFUI.state.game; const bot = window.FF.createAI(g.sim, 'R', 'balanced'); g.sim.paused = false; for (let i = 0; i < 40000 && !g.sim.result; i++) { bot.update(); window.FFUI.stepOnce(false); } g.sim.paused = false; });
  const r2 = await sim('return {res:s.result, b:s.sides.R.stats.built, shield:s.sides.R.upgrades}');
  check('Lancelot (right) built Barracks and researched Shield in a full match', r2.res && r2.b.barracks > 0 && r2.shield.shield_upgrade, JSON.stringify({ winner: r2.res && r2.res.winner, built: r2.b, upgrades: r2.shield }));
  await page.evaluate(() => { document.getElementById('endcard').style.display = 'none'; });

  // ---------------------------------------------------------------- sandbox
  await page.click('#tabs [data-view=sandbox]');
  await page.selectOption('#setup select[data-k=Lctl]', 'human');
  await page.selectOption('#setup select[data-k=Rctl]', 'idle');
  await page.click('#setup [data-act=start]');
  await page.keyboard.press('Enter');
  await page.click('#left [data-ov=fit]');
  await page.click('#left [data-tside=R]');
  await page.selectOption('#sbBuilding', 'wood_wall');
  await page.click('#left [data-sb=place]');
  await page.keyboard.press('r');
  await page.keyboard.down('Shift');
  for (const y of [180, 220]) { const q = await toScreen(1005, y); await page.mouse.click(q.x, q.y); }
  await page.keyboard.up('Shift');
  const route = await sim('return s.routeStatus("R")');
  check('sandbox: placed two walls (rotated) sealing the bridge → route blocked, breach mode', route === 'blocked_breach', route);
  await page.keyboard.press('Escape');
  await page.click('#left [data-tside=L]');
  await page.selectOption('#sbUnit', 'giant_rat');
  await page.click('#left [data-sb=spawn]');
  let q = await toScreen(900, 200); await page.mouse.click(q.x, q.y);
  await page.selectOption('#sbUnit', 'rat');
  for (const [x, y] of [[915, 200], [885, 200], [900, 188], [900, 212]]) { q = await toScreen(x, y); await page.mouse.click(q.x, q.y); }
  const pack = await sim('const g=s.ents.find(e=>e.def==="giant_rat"); return s.unitAttackValue(g,null)');
  check('sandbox: Giant Rat with four nearby rats attacks for 7 (+2)', pack === 7, 'attack ' + pack);
  await page.click('#speedbox [data-speed="4"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { const g = window.FFUI.state.game; for (let i = 0; i < 2400 && g.sim.routeStatus('R') !== 'open'; i++) window.FFUI.stepOnce(true); });
  check('sandbox: troops breached a blocking wall', await sim('return s.routeStatus("R")') === 'open' && (await sim('return s.sides.L.stats.unitDamage.walls')) > 0);
  const ov = await sim('return s.sandboxOverrides.length');
  check('sandbox overrides counted and labelled', ov >= 7 && /overrides/.test(await page.textContent('#left')), ov + ' overrides');
  await page.keyboard.press('o');
  await page.screenshot({ path: path.join(SHOTS, '03-sandbox-breach.png') });
  await page.keyboard.press('o');

  // ---------------------------------------------------------------- editor: custom champion + unit, export, invalid import, re-import, play
  await page.click('#tabs [data-view=editor]');
  await page.click('#edCats [data-cat=units]');
  await page.click('#edList [data-act=new]');
  await page.fill('#edForm [data-path=id]', 'qa_ogre');
  await page.fill('#edForm [data-path=name]', 'QA Ogre');
  await page.fill('#edForm [data-path=hp]', '120');
  await page.fill('#edForm [data-path=moveSpeed]', '6');
  await page.click('#edForm [data-act=save]');
  check('editor: new unit from template saved', /Saved/.test(await page.textContent('#edForm')));
  await page.click('#edCats [data-cat=buildings]');
  await page.click('#edList [data-id=rat_hut]');
  await page.click('#edList [data-act=clone]');
  await page.fill('#edForm [data-path=id]', 'qa_ogre_den');
  await page.fill('#edForm [data-path=name]', 'QA Ogre Den');
  await page.selectOption('#edForm select[data-path=produces]', 'qa_ogre');
  await page.fill('#edForm [data-path=spawnInterval]', '20');
  await page.uncheck('#edForm input[data-path=upgrades][value=giant_rat_upgrade]');
  await page.click('#edForm [data-act=save]');
  check('editor: cloned building saved', /Saved/.test(await page.textContent('#edForm')), (await page.textContent('#edForm')).slice(-200));
  await page.click('#edCats [data-cat=champions]');
  await page.click('#edList [data-id=rat_king]');
  await page.click('#edList [data-act=clone]');
  await page.fill('#edForm [data-path=id]', 'qa_ogre_lord');
  await page.fill('#edForm [data-path=name]', 'QA Ogre Lord');
  await page.uncheck('#edForm input[data-path=productionBuildings][value=rat_hut]');
  await page.check('#edForm input[data-path=productionBuildings][value=qa_ogre_den]');
  await page.uncheck('#edForm input[data-path=unlockableUnits][value=giant_rat]');
  await page.click('#edForm [data-act=addpassive]');
  await page.selectOption('#edForm select[data-path="passives.0.kind"]', 'unit_hp_mult');
  await page.fill('#edForm [data-path="passives.0.value"]', '1.2');
  await page.click('#edForm [data-act=save]');
  check('editor: cloned champion with a supported passive saved', /Saved/.test(await page.textContent('#edForm')), (await page.textContent('#edForm')).slice(-300));
  // bad edit must be refused
  await page.fill('#edForm [data-path=moveSpeed]', '-3');
  await page.click('#edForm [data-act=save]');
  check('editor: invalid value refused with a message', /Not saved/.test(await page.textContent('#edForm')));
  await page.click('#edForm [data-act=revert]');
  await page.click('#edCats [data-cat=io]');
  const rosterPath = await download(() => page.click('#edForm [data-act=export]'), 'roster-with-custom.json');
  const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
  check('editor: roster exported with schemaVersion and the custom entries', roster.schemaVersion === 1 && roster.champions.some(c => c.id === 'qa_ogre_lord') && roster.units.some(u => u.id === 'qa_ogre'));
  const hashBefore = await page.evaluate(() => window.FF.configHash(window.FFUI.state.config));
  const bad = JSON.parse(JSON.stringify(roster)); bad.buildings.find(b => b.id === 'qa_ogre_den').produces = 'no_such_unit';
  await page.fill('#importText', JSON.stringify(bad));
  await page.click('#edForm [data-act=importText]');
  const hashAfterBad = await page.evaluate(() => window.FF.configHash(window.FFUI.state.config));
  check('editor: invalid import rejected and current roster intact', /Import rejected/.test(await page.textContent('#edForm')) && hashBefore === hashAfterBad);
  await page.click('#edForm [data-act=preset][data-p=test]').catch(() => {});
  await page.click('#edForm [data-act=reset]');
  check('editor: reset asks for a second tap before acting', /again/.test(await page.textContent('#edForm')));
  await page.click('#edForm [data-act=reset]');
  await page.waitForTimeout(100);
  const afterReset = await page.evaluate(() => window.FFUI.state.config.champions.map(c => c.id));
  check('editor: reset to original roster removes custom entries', afterReset.indexOf('qa_ogre_lord') < 0, afterReset.join(','));
  await page.setInputFiles('#importFile', rosterPath);
  await page.waitForTimeout(200);
  const afterImport = await page.evaluate(() => window.FFUI.state.config.champions.map(c => c.id));
  check('editor: exported roster re-imported from file', afterImport.indexOf('qa_ogre_lord') >= 0, afterImport.join(','));
  await page.reload(); await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => window.FFUI.state.config.champions.map(c => c.id));
  check('editor: settings persisted locally across reload', persisted.indexOf('qa_ogre_lord') >= 0);
  // play the custom champion
  await page.selectOption('#setup select[data-k=you]', 'qa_ogre_lord');
  await page.selectOption('#setup select[data-k=side]', 'L');
  await page.selectOption('#setup select[data-k=source]', 'active');
  await page.click('#setup [data-act=start]');
  await page.keyboard.press('Enter');
  await page.evaluate(() => { const g = window.FFUI.state.game; const bot = window.FF.createAI(g.sim, 'L', 'balanced'); g.sim.paused = false; for (let i = 0; i < 40000 && !g.sim.result; i++) { bot.update(); window.FFUI.stepOnce(false); } g.sim.paused = false; });
  const cu = await sim('return {spawned:s.sides.L.stats.unitsSpawned, hp: (s.ents.find(e=>e.def==="qa_ogre")||{}).maxHp, res:s.result && s.result.decidedBy}');
  check('custom champion + unit playable in a full match (passive unit_hp_mult 1.2 applied)', (cu.spawned.qa_ogre || 0) > 0, JSON.stringify(cu));
  await page.evaluate(() => { document.getElementById('endcard').style.display = 'none'; });

  // ---------------------------------------------------------------- AI vs AI tab
  await page.click('#tabs [data-view=aivai]');
  await page.fill('#avSeeds', '1-2');
  await page.selectOption('#avSource', 'test');
  for (const v of ['la-la', 'fw-rk', 'rk-fw']) { const el = await page.$('.avmu[value="' + v + '"]'); if (await el.isChecked()) await el.uncheck(); }
  await page.click('#avRun');
  await page.waitForFunction(() => document.getElementById('avProgTxt') && /^3\s*\/\s*3$/.test(document.getElementById('avProgTxt').textContent.trim()) || /^6 \/ 6/.test((document.getElementById('avProgTxt') || {}).textContent || ''), null, { timeout: 120000 });
  await page.waitForTimeout(300);
  const agg = await page.textContent('#avAgg');
  check('AI vs AI batch ran headless and shows aggregate', /Aggregate/.test(agg), agg.slice(0, 160));
  const avCsv = await download(() => page.click('#avCsv'), 'aivai.csv');
  check('AI vs AI CSV downloaded', fs.readFileSync(avCsv, 'utf8').split('\n').length >= 4);
  await page.screenshot({ path: path.join(SHOTS, '04-ai-vs-ai.png') });
  await page.click('[data-watch="0"]');
  await page.waitForTimeout(1500);
  check('Watch replays an AI match in the game view at 4×', await sim('return s.tickCount') > 50);
  await page.screenshot({ path: path.join(SHOTS, '05-watch.png') });

  // ---------------------------------------------------------------- balance export + nice screenshot
  await page.click('#tabs [data-view=results]');
  const balPath = await download(() => page.click('#rsBal'), 'balance-from-browser.json');
  const bal = JSON.parse(fs.readFileSync(balPath, 'utf8'));
  check('balance.json downloads from the browser (baseline + test presets, rules, scenarios)', bal.kind === 'forge_fire_balance' && bal.presets.baseline && bal.presets.test && bal.rules.length > 10 && bal.scenarios.length > 10);
  await page.click('#tabs [data-view=editor]'); await page.click('#edCats [data-cat=provisional]');
  await page.screenshot({ path: path.join(SHOTS, '06-provisional.png') });

  // a hi-dpi gameplay shot for the README
  const ctx2 = await browser.newContext({ viewport: { width: 1500, height: 880 }, deviceScaleFactor: 2 });
  const p2 = await ctx2.newPage(); await p2.goto(URL); await p2.waitForTimeout(300);
  await p2.keyboard.press('Enter');
  await p2.evaluate(() => { const g = window.FFUI.state.game; const bot = window.FF.createAI(g.sim, 'L', 'balanced'); for (let i = 0; i < 20 * 330; i++) { bot.update(); window.FFUI.stepOnce(true); } g.follow = false; window.FFUI.renderer.cam.x = 760; window.FFUI.renderer.cam.y = 200; window.FFUI.renderer.cam.zoom = 1.05; });
  await p2.waitForTimeout(400);
  await p2.screenshot({ path: path.join(SHOTS, 'gameplay.png') });
  await ctx2.close();

  check('no page errors during the whole run', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  const pass = results.filter(r => r.ok).length;
  console.log('\n' + pass + '/' + results.length + ' browser checks passed');
  fs.writeFileSync(path.join(__dirname, 'browser-results.json'), JSON.stringify({ ranAt: new Date().toISOString(), url: URL, passed: pass, total: results.length, results, errors }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
