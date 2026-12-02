/* Forge & Fire — browser UI: modes, input, HUD, sandbox tools, AI-vs-AI runner,
 * balance/roster editor and exports. All gameplay goes through FF.createSim
 * commands, exactly like the headless tests and AI batches. */
(function () {
  'use strict';
  const FF = window.FF;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtT = (t) => t == null ? '—' : (Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'));
  const LS_KEY = 'forgefire.activeConfig.v1';
  const LS_UI = 'forgefire.ui.v1';

  // ------------------------------------------------------------ persistence
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function loadConfig() {
    const raw = lsGet(LS_KEY);
    if (raw) {
      const r = FF.parseRosterImport(raw);
      if (r.ok) return r.config;
      console.warn('Stored config invalid, using test preset', r.errors);
    }
    return FF.makePreset('test');
  }
  function saveConfig() { lsSet(LS_KEY, JSON.stringify(state.config)); }
  const uiPrefs = (() => { try { return JSON.parse(lsGet(LS_UI) || '{}'); } catch (e) { return {}; } })();
  function savePrefs() { lsSet(LS_UI, JSON.stringify(uiPrefs)); }

  const state = {
    config: loadConfig(), view: 'play', game: null, results: [], matchCounter: 0,
    setup: Object.assign({
      play: { you: 'rat_king', side: 'L', ai: 'lancelot', strategy: 'balanced', seed: '1', source: 'active' },
      sandbox: { Lc: 'rat_king', Lctl: 'human', Lstrat: 'balanced', Rc: 'lancelot', Rctl: 'idle', Rstrat: 'balanced', seed: '1', source: 'active', rich: true }
    }, uiPrefs.setup || {}),
    lastMatchExport: null
  };

  function configFor(source) {
    if (source === 'baseline') return FF.makePreset('baseline');
    if (source === 'test') return FF.makePreset('test');
    return FF.clone(state.config);
  }
  function champOptions(sel, includeAll) {
    return state.config.champions.map(c => '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + (c.experimental ? ' ⚗' : '') + '</option>').join('') + (includeAll ? '' : '');
  }
  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(label) + '</option>'; }

  // ------------------------------------------------------------ tabs
  function setView(v) {
    state.view = v;
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    const gameView = v === 'play' || v === 'sandbox';
    $('#view-game').classList.toggle('active', gameView);
    for (const id of ['aivai', 'editor', 'results', 'help']) $('#view-' + id).classList.toggle('active', v === id);
    if (gameView) { renderSetup(); if (!state.game || state.game.mode !== (v === 'play' ? 'skirmish' : 'sandbox')) startMatch(); }
    if (v === 'aivai') renderAivai();
    if (v === 'editor') renderEditor();
    if (v === 'results') renderResults();
    if (v === 'help') renderHelp();
  }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view); });

  // ------------------------------------------------------------ setup bar
  function renderSetup() {
    const el = $('#setup');
    const cfgName = (src) => src === 'active' ? 'Active config (' + esc(state.config.meta.name) + ', ' + FF.configHash(state.config) + ')' : src === 'baseline' ? 'Baseline preset' : 'Test preset';
    const srcSel = (v) => '<select data-k="source">' + ['active', 'test', 'baseline'].map(s => opt(s, s === 'active' ? 'Active config (editor)' : s === 'test' ? 'Test preset' : 'Baseline preset', v)).join('') + '</select>';
    if (state.view === 'play') {
      const s = state.setup.play;
      el.innerHTML =
        '<span class="grp"><b>Solo skirmish</b></span>' +
        '<label>You <select data-k="you">' + champOptions(s.you) + '</select></label>' +
        '<label>Side <select data-k="side">' + opt('L', 'Left', s.side) + opt('R', 'Right', s.side) + '</select></label>' +
        '<label>AI <select data-k="ai">' + champOptions(s.ai) + '</select></label>' +
        '<label>AI strategy <select data-k="strategy">' + Object.keys(FF.AI_STRATEGIES).map(k => opt(k, k, s.strategy)).join('') + '</select></label>' +
        '<label>Seed <input data-k="seed" value="' + esc(s.seed) + '" size="8"></label><button data-act="newseed">🎲</button>' +
        '<label>Config ' + srcSel(s.source) + '</label>' +
        '<button data-act="start" class="on">Start new match</button>' +
        '<span class="muted" title="Exact config hash used by this match">' + cfgName(s.source) + '</span>';
    } else {
      const s = state.setup.sandbox;
      const ctl = (k) => '<select data-k="' + k + '">' + ['human', 'ai', 'idle'].map(c => opt(c, c, s[k])).join('') + '</select>';
      const st = (k) => '<select data-k="' + k + '">' + Object.keys(FF.AI_STRATEGIES).map(c => opt(c, c, s[k])).join('') + '</select>';
      el.innerHTML =
        '<span class="grp"><b>Sandbox</b><span class="pill sandbox">overrides labelled in exports</span></span>' +
        '<span class="grp">Left <select data-k="Lc">' + champOptions(s.Lc) + '</select>' + ctl('Lctl') + st('Lstrat') + '</span>' +
        '<span class="grp">Right <select data-k="Rc">' + champOptions(s.Rc) + '</select>' + ctl('Rctl') + st('Rstrat') + '</span>' +
        '<label><input type="checkbox" data-k="rich"' + (s.rich ? ' checked' : '') + '> start with 500 of each resource</label>' +
        '<label>Seed <input data-k="seed" value="' + esc(s.seed) + '" size="8"></label><button data-act="newseed">🎲</button>' +
        '<label>Config ' + srcSel(s.source) + '</label>' +
        '<button data-act="start" class="on">Start sandbox</button>';
    }
  }
  $('#setup').addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k) return;
    const s = state.view === 'play' ? state.setup.play : state.setup.sandbox;
    s[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    uiPrefs.setup = state.setup; savePrefs();
    if (k === 'source') renderSetup();
  });
  $('#setup').addEventListener('click', e => {
    const a = e.target.dataset.act; if (!a) return;
    const s = state.view === 'play' ? state.setup.play : state.setup.sandbox;
    if (a === 'newseed') { s.seed = String(Math.floor(Math.random() * 1e6)); renderSetup(); }
    if (a === 'start') startMatch();
  });

  // ------------------------------------------------------------ match lifecycle
  const renderer = new FF.Renderer($('#cv'));
  function buildMatchOptions() {
    if (state.view === 'play') {
      const s = state.setup.play, you = s.side, other = you === 'L' ? 'R' : 'L';
      const sides = {}; sides[you] = { champion: s.you, controller: 'human', strategy: 'human' }; sides[other] = { champion: s.ai, controller: 'ai', strategy: s.strategy };
      return { mode: 'skirmish', seed: s.seed, sides, source: s.source, humanSide: you };
    }
    const s = state.setup.sandbox;
    const rich = s.rich ? { stone: 500, straw: 500, wood: 500 } : undefined;
    const sides = {
      L: { champion: s.Lc, controller: s.Lctl, strategy: s.Lctl === 'ai' ? s.Lstrat : s.Lctl, startResources: rich },
      R: { champion: s.Rc, controller: s.Rctl, strategy: s.Rctl === 'ai' ? s.Rstrat : s.Rctl, startResources: rich }
    };
    const humanSide = s.Lctl === 'human' ? 'L' : s.Rctl === 'human' ? 'R' : null;
    return { mode: 'sandbox', seed: s.seed, sides, source: s.source, humanSide };
  }
  function startMatch(override) {
    const o = override || buildMatchOptions();
    const cfg = o.config ? FF.clone(o.config) : configFor(o.source);
    let sim;
    try { sim = FF.createSim(cfg, { seed: o.seed, mode: o.mode, sides: o.sides, fx: true }); }
    catch (err) { toast('Cannot start: ' + err.message); return; }
    const ais = {};
    for (const k of ['L', 'R']) if (sim.sides[k].controller === 'ai') ais[k] = FF.createAI(sim, k, sim.sides[k].strategy);
    sim.autoPlaceIdle();
    state.matchCounter++;
    state.game = {
      sim, ais, mode: o.mode, opts: o, humanSide: o.humanSide, toolSide: o.humanSide || 'L', speed: 1, acc: 0,
      keys: {}, lastDir: { dx: 0, dy: 0 }, placing: null, rot: false, selectedId: 0, follow: true, mouse: { x: 0, y: 0, sx: 0, sy: 0 },
      logIndex: 0, matchId: o.mode + '-' + o.seed + '-' + sim.sides.L.champion + '-vs-' + sim.sides.R.champion + '-#' + state.matchCounter,
      replay: o.replayCommands ? o.replayCommands.slice() : null, recorded: false, sbTool: null, ended: false
    };
    $('#logpane').innerHTML = ''; $('#endcard').style.display = 'none';
    renderer.floaters = [];
    const hs = state.game.humanSide;
    if (hs) { const nd = sim.geom.nexusDefault[hs]; renderer.cam.x = nd.x; renderer.cam.y = nd.y; renderer.cam.zoom = 1.6; }
    else renderer.fitWorld(sim);
    applyReplayAt0();
    $$('#speedbox [data-speed]').forEach(b => b.classList.toggle('on', b.dataset.speed === '1'));
    renderLeft(); renderRight(); updateTop();
    $('#modebadge').innerHTML = (o.mode === 'sandbox' ? '<span class="pill sandbox">SANDBOX</span>' : '') + (o.replayCommands ? '<span class="pill exp">REPLAY</span>' : '') +
      ' <span class="muted">seed ' + esc(o.seed) + ' · ' + esc(sim.cfg.meta.preset) + ' · ' + FF.configHash(sim.cfg) + '</span>';
    banner(hs && !sim.sides[hs].nexusId ? 'Place your Nexus: click inside your platform, or press Enter for the default spot.' : '');
  }
  function applyReplayAt0() {
    const g = state.game; if (!g || !g.replay) return;
    while (g.replay.length && g.replay[0].tick === g.sim.tickCount) { const c = g.replay.shift(); if (!g.ais[c.side]) g.sim.command(c.side, c.cmd); }
  }
  function stepOnce(force) {
    const g = state.game, sim = g.sim;
    if (g.replay) applyReplayAt0();
    for (const k of ['L', 'R']) if (g.ais[k]) g.ais[k].update();
    return force ? sim.step() : sim.tick();
  }

  // ------------------------------------------------------------ main loop
  let lastTs = 0, hudTimer = 0;
  function frame(ts) {
    const dtReal = Math.min(0.1, (ts - (lastTs || ts)) / 1000); lastTs = ts;
    const g = state.game;
    if (g && (state.view === 'play' || state.view === 'sandbox')) {
      const sim = g.sim;
      if (sim.phase === 'placement') { for (const k of ['L', 'R']) if (g.ais[k]) g.ais[k].update(); applyReplayAt0(); if (sim.phase === 'running') banner(''); }
      if (sim.phase === 'running' && !sim.paused && !sim.result) {
        g.acc += dtReal * g.speed;
        let n = 0;
        while (g.acc >= sim.dt && n < 400 && !sim.result) { stepOnce(false); g.acc -= sim.dt; n++; }
      } else g.acc = 0;
      // camera follow
      const hs = g.humanSide, c = hs && sim.byId.get(sim.sides[hs].championId);
      if (g.follow && c && !c.dead) { renderer.cam.x += (c.x - renderer.cam.x) * 0.15; renderer.cam.y += (c.y - renderer.cam.y) * 0.15; }
      updatePreview();
      renderer.draw(sim, { placing: g.placing, preview: g.preview, nexusPreview: g.nexusPreview, selectedId: g.selectedId });
      hudTimer += dtReal;
      if (hudTimer > 0.1) { hudTimer = 0; updateTop(); renderLeft(); renderRight(); renderTouchBar(); appendLog(); }
      if (sim.result && !g.ended) onEnd();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ------------------------------------------------------------ input
  const cv = $('#cv');
  function issue(cmd, side) {
    const g = state.game; if (!g) return { ok: false };
    side = side || g.humanSide;
    if (!side) { toast('No human-controlled side (sandbox: set a side to "human")'); return { ok: false }; }
    const r = g.sim.command(side, cmd);
    if (!r.ok && r.reason) toast(cmd.type + ': ' + r.reason.replace(/_/g, ' '));
    return r;
  }
  function inGameView() { return state.view === 'play' || state.view === 'sandbox'; }
  function typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
  function buildables(g) {
    const S = g.sim.sides[g.humanSide || g.toolSide], ch = g.sim.defs.champions.get(S.champion), m = g.sim.m;
    const towers = m.commonBuildings.filter(b => g.sim.defs.buildings.get(b).category === 'tower');
    const walls = m.commonBuildings.filter(b => g.sim.defs.buildings.get(b).category === 'wall');
    const others = m.commonBuildings.filter(b => towers.indexOf(b) < 0 && walls.indexOf(b) < 0);
    return towers.concat(ch.productionBuildings, others, walls);
  }
  function sendDir() {
    const g = state.game; if (!g || !g.humanSide) return;
    const k = g.keys;
    const dx = (k.d ? 1 : 0) - (k.a ? 1 : 0), dy = (k.s ? 1 : 0) - (k.w ? 1 : 0);
    if (dx !== g.lastDir.dx || dy !== g.lastDir.dy) { g.lastDir = { dx, dy }; g.sim.command(g.humanSide, { type: 'moveDir', dx, dy }); if (dx || dy) g.follow = true; }
  }
  // Buttons must not keep keyboard focus in the game view, or Enter/Space would re-click them.
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && inGameView()) b.blur(); });
  window.addEventListener('keydown', e => {
    if (!inGameView() || typing(e) || !state.game) return;
    if (e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.blur(); }
    const g = state.game, sim = g.sim, key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].indexOf(key) >= 0) { g.keys[key] = true; sendDir(); e.preventDefault(); return; }
    if (key === 'enter' && g.humanSide && !sim.sides[g.humanSide].nexusId) { issue({ type: 'placeNexus' }); return; }
    if (key === 'p') { togglePause(); return; }
    if (key === '.') { stepTick(); return; }
    if (key === 'r' && e.shiftKey) { restartSame(); return; }
    if (key === 'r') { g.rot = !g.rot; return; }
    if (key === 'escape') { g.placing = null; g.sbTool = null; g.selectedId = 0; renderLeft(); return; }
    if (key === '1') { issue({ type: 'hammer', tool: 'health_hammer' }); return; }
    if (key === '2') { issue({ type: 'hammer', tool: 'attack_hammer' }); return; }
    if (key === 'q') { const c = sim.byId.get(sim.sides[g.humanSide] && sim.sides[g.humanSide].championId); if (c) issue({ type: 'hammer', tool: c.hammer === 'health_hammer' ? 'attack_hammer' : 'health_hammer' }); return; }
    if (/^[3-9]$/.test(key) && g.humanSide) { const b = buildables(g)[+key - 3]; if (b) { g.placing = b; g.sbTool = null; } return; }
    if (key === 'e' || key === ' ') { workNearest(); e.preventDefault(); return; }
    if (key === 'u') { upgradeHotkey(); return; }
    if (key === 'o') { renderer.show.routes = !renderer.show.routes; renderLeft(); return; }
    if (key === 'g') { renderer.show.ranges = !renderer.show.ranges; renderLeft(); return; }
    if (key === 'f') { g.follow = !g.follow; return; }
    if (key === '[') { setSpeed(Math.max(1, g.speed / 2)); return; }
    if (key === ']') { setSpeed(Math.min(4, g.speed * 2)); return; }
    if (key.indexOf('arrow') === 0) { g.follow = false; const d = 40 / renderer.cam.zoom; if (key === 'arrowleft') renderer.cam.x -= d; if (key === 'arrowright') renderer.cam.x += d; if (key === 'arrowup') renderer.cam.y -= d; if (key === 'arrowdown') renderer.cam.y += d; e.preventDefault(); }
  });
  window.addEventListener('keyup', e => {
    if (!state.game) return; const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].indexOf(key) >= 0) { state.game.keys[key] = false; sendDir(); }
  });
  window.addEventListener('blur', () => { if (state.game) { state.game.keys = {}; sendDir(); } });

  function mouseWorld(e) { const r = cv.getBoundingClientRect(); return renderer.toWorld(e.clientX - r.left, e.clientY - r.top); }
  cv.addEventListener('mousemove', e => { if (!state.game) return; const p = mouseWorld(e); state.game.mouse = p;
    if (state.game.drag) { const d = state.game.drag; renderer.cam.x = d.cx - (e.clientX - d.x) / renderer.cam.zoom; renderer.cam.y = d.cy - (e.clientY - d.y) / renderer.cam.zoom; } });
  cv.addEventListener('mousedown', e => {
    const g = state.game; if (!g) return;
    if (e.button === 1) { g.drag = { x: e.clientX, y: e.clientY, cx: renderer.cam.x, cy: renderer.cam.y }; g.follow = false; e.preventDefault(); }
  });
  window.addEventListener('mouseup', () => { if (state.game) state.game.drag = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const g = state.game; if (!g) return;
    const before = mouseWorld(e);
    renderer.cam.zoom = Math.max(0.3, Math.min(8, renderer.cam.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    const after = mouseWorld(e);
    renderer.cam.x += before.x - after.x; renderer.cam.y += before.y - after.y;
  }, { passive: false });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault(); const g = state.game; if (!g || !g.humanSide) return;
    if (g.placing || g.sbTool) { g.placing = null; g.sbTool = null; return; }
    const p = mouseWorld(e), t = pick(g.sim, p.x, p.y);
    if (t && (t.kind === 'resource' || (t.kind === 'structure' && t.side === g.humanSide))) { if (issue({ type: 'work', targetId: t.id }).ok) return; }
    issue({ type: 'moveTo', x: p.x, y: p.y });
  });
  // Touch / pen: tap acts, one-finger drag pans (moves the ghost while placing), pinch zooms.
  const touches = new Map(); let gesture = null, suppressClick = false, lastPointer = 'mouse';
  const isPlacingNow = (g) => !!(g.placing || (g.sbTool && g.sbTool.type === 'place') || (g.humanSide && !g.sim.sides[g.humanSide].nexusId));
  cv.addEventListener('pointerdown', e => {
    lastPointer = e.pointerType;
    if (e.pointerType === 'mouse' || !state.game) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = state.game;
    if (touches.size === 1) {
      gesture = { type: 'one', sx: e.clientX, sy: e.clientY, cx: renderer.cam.x, cy: renderer.cam.y, moved: false };
      g.mouse = mouseWorld(e);
    } else if (touches.size === 2) {
      const [a, b] = Array.from(touches.values());
      const r = cv.getBoundingClientRect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: renderer.cam.zoom, anchor: renderer.toWorld(mx, my) };
      g.follow = false;
    }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || !touches.has(e.pointerId) || !state.game) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = state.game;
    if (gesture && gesture.type === 'pinch' && touches.size >= 2) {
      const [a, b] = Array.from(touches.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      renderer.cam.zoom = Math.max(0.3, Math.min(8, gesture.z0 * d / gesture.d0));
      const r = cv.getBoundingClientRect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      const now = renderer.toWorld(mx, my);
      renderer.cam.x += gesture.anchor.x - now.x; renderer.cam.y += gesture.anchor.y - now.y;
    } else if (gesture && gesture.type === 'one') {
      const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
      if (!gesture.moved && Math.hypot(dx, dy) > 10) gesture.moved = true;
      if (!gesture.moved) return;
      if (isPlacingNow(g)) { g.mouse = mouseWorld(e); }
      else { g.follow = false; renderer.cam.x = gesture.cx - dx / renderer.cam.zoom; renderer.cam.y = gesture.cy - dy / renderer.cam.zoom; }
    }
  });
  function endTouch(e) {
    if (!touches.has(e.pointerId)) return;
    touches.delete(e.pointerId);
    if (gesture && (gesture.moved || gesture.type === 'pinch')) suppressClick = true;
    if (touches.size === 0) gesture = null;
    else if (gesture && gesture.type === 'pinch') gesture = { type: 'one', sx: 0, sy: 0, cx: 0, cy: 0, moved: true, dead: true };
  }
  cv.addEventListener('pointerup', endTouch);
  cv.addEventListener('pointercancel', endTouch);
  cv.addEventListener('click', e => {
    const g = state.game; if (!g) return; const sim = g.sim, p = mouseWorld(e);
    if (suppressClick) { suppressClick = false; return; }
    if (lastPointer !== 'mouse') g.mouse = p;
    if (g.humanSide && !sim.sides[g.humanSide].nexusId) { issue({ type: 'placeNexus', x: p.x, y: p.y }); if (sim.sides[g.humanSide].nexusId) banner(''); return; }
    if (g.sbTool) {
      const t = g.sbTool;
      if (t.type === 'spawn') issue({ type: 'sbSpawn', unit: t.unit, x: p.x, y: p.y }, g.toolSide);
      if (t.type === 'place') issue({ type: 'sbPlace', building: t.building, x: p.x, y: p.y, rot: g.rot, complete: t.complete }, g.toolSide);
      if (!e.shiftKey && t.type === 'place') g.sbTool = null;
      return;
    }
    if (g.placing) {
      const r = issue({ type: 'place', building: g.placing, x: p.x, y: p.y, rot: g.rot });
      if (r.ok) { const d = sim.defs.buildings.get(g.placing); const mth = d.construction.method;
        if (mth === 'strikes' || mth === 'hammer_strikes') issue({ type: 'work', targetId: r.id });
        if (!e.shiftKey) g.placing = null; }
      return;
    }
    const t = pick(sim, p.x, p.y); g.selectedId = t ? t.id : 0; renderRight();
    // On touch there is no right-click: a tap also gives the champion the obvious order.
    if (lastPointer !== 'mouse' && g.humanSide) {
      if (t && (t.kind === 'resource' || (t.kind === 'structure' && t.side === g.humanSide))) { if (g.sim.command(g.humanSide, { type: 'work', targetId: t.id }).ok) return; }
      if (!t || t.kind === 'resource' || t.kind === 'structure') issue({ type: 'moveTo', x: p.x, y: p.y });
    }
  });

  // On-screen action bar (phones/tablets, also usable with a mouse)
  function renderTouchBar() {
    const g = state.game, el = $('#touchbar'); if (!g || !el) return;
    const sim = g.sim, hs = g.humanSide;
    let h = '';
    if (hs && !sim.sides[hs].nexusId) h += '<button data-t="nexus" class="on">Place Nexus at default</button>';
    else if (g.placing || (g.sbTool && g.sbTool.type === 'place')) {
      h += '<button data-t="placehere" class="on">Place here</button><button data-t="rotate">Rotate</button><button data-t="cancel">Cancel</button>';
    } else if (g.sbTool) h += '<button data-t="cancel">Stop spawning</button>';
    else if (hs) {
      const c = sim.byId.get(sim.sides[hs].championId);
      if (g.buildMenu) {
        h += buildables(g).map(b => { const d = sim.defs.buildings.get(b); const ok = (d.unlockAtSeconds || 0) <= sim.time();
          return '<button data-t="pick" data-b="' + b + '"' + (ok ? '' : ' disabled') + '>' + esc(d.name) + ' · ' + costHtml(d.cost) + '</button>'; }).join('') + '<button data-t="build" class="on">Close</button>';
        if (el.dataset.html !== h) { el.innerHTML = h; el.dataset.html = h; }
        return;
      }
      h += '<button data-t="build">Build</button><button data-t="work">Work</button><button data-t="hammer">' + (c && c.hammer === 'attack_hammer' ? 'Hammer: ATK' : 'Hammer: HP') + '</button><button data-t="upgrade">Upgrade</button><button data-t="stop">Stop</button>';
    }
    h += '<button data-t="fit">Fit</button><button data-t="follow" class="' + (g.follow ? 'on' : '') + '">Follow</button>';
    if (el.dataset.html !== h) { el.innerHTML = h; el.dataset.html = h; }
  }
  $('#touchbar').addEventListener('click', e => {
    const g = state.game; const b = e.target.closest('button'); if (!g || !b) return;
    const sim = g.sim, t = b.dataset.t, p = g.mouse;
    if (t === 'nexus') { issue({ type: 'placeNexus' }); banner(''); }
    if (t === 'placehere') {
      if (g.sbTool) { issue({ type: 'sbPlace', building: g.sbTool.building, x: p.x, y: p.y, rot: g.rot, complete: g.sbTool.complete }, g.toolSide); }
      else { const r = issue({ type: 'place', building: g.placing, x: p.x, y: p.y, rot: g.rot });
        if (r.ok) { const m = sim.defs.buildings.get(g.placing).construction.method; if (m === 'strikes' || m === 'hammer_strikes') issue({ type: 'work', targetId: r.id }); g.placing = null; } }
    }
    if (t === 'build') g.buildMenu = !g.buildMenu;
    if (t === 'pick') { g.buildMenu = false; g.placing = b.dataset.b; g.sbTool = null;
      const c = sim.byId.get(sim.sides[g.humanSide].championId); g.mouse = c ? { x: c.x + (g.humanSide === 'L' ? 50 : -50), y: c.y } : { x: renderer.cam.x, y: renderer.cam.y };
      toast('Drag to move the outline, then tap “Place here” (or tap the map).'); }
    if (t === 'rotate') g.rot = !g.rot;
    if (t === 'cancel') { g.placing = null; g.sbTool = null; }
    if (t === 'work') workNearest();
    if (t === 'hammer') { const c = sim.byId.get(sim.sides[g.humanSide].championId); if (c) issue({ type: 'hammer', tool: c.hammer === 'health_hammer' ? 'attack_hammer' : 'health_hammer' }); }
    if (t === 'upgrade') upgradeHotkey();
    if (t === 'stop') issue({ type: 'stop' });
    if (t === 'fit') { g.follow = false; renderer.fitWorld(sim); }
    if (t === 'follow') g.follow = !g.follow;
    renderTouchBar();
  });
  function pick(sim, x, y) {
    const prio = { champion: 0, unit: 1, structure: 2, resource: 3 };
    let best = null, bk = Infinity;
    for (const e of sim.ents) {
      let d;
      if (e.kind === 'structure') d = FF.inRect(e.rect, x, y) ? 0 : Infinity;
      else if (e.kind === 'champion' && e.dead) continue;
      else d = Math.hypot(e.x - x, e.y - y) - (e.r || 6) - 4 / renderer.cam.zoom;
      if (d > 0) continue;
      const k = prio[e.kind] * 1000 + d;
      if (k < bk) { bk = k; best = e; }
    }
    return best;
  }
  function workNearest() {
    const g = state.game, sim = g.sim; if (!g.humanSide) return;
    const c = sim.byId.get(sim.sides[g.humanSide].championId); if (!c || c.dead) return;
    const hov = pick(sim, g.mouse.x, g.mouse.y);
    if (hov && (hov.kind === 'resource' || (hov.kind === 'structure' && hov.side === g.humanSide))) { if (sim.command(g.humanSide, { type: 'work', targetId: hov.id }).ok) return; }
    const reach = sim.m.interactRange + 20;
    const cands = sim.ents.filter(e => {
      if (e.kind === 'structure' && e.side === g.humanSide) { const d = sim.defs.buildings.get(e.def); return (!e.complete && ['strikes', 'hammer_strikes'].indexOf(d.construction.method) >= 0) || (e.complete && e.hp < e.maxHp && d.repairable && e.cat !== 'nexus'); }
      return e.kind === 'resource' && e.amount > 0 && e.platform === g.humanSide;
    }).map(e => ({ e, d: e.kind === 'resource' ? Math.hypot(e.x - c.x, e.y - c.y) - e.r : FF.distToRect(e.rect, c.x, c.y), p: e.kind === 'structure' ? 0 : 1 }))
      .filter(o => o.d <= reach).sort((a, b) => a.p - b.p || a.d - b.d);
    if (!cands.length) { toast('Nothing to build, repair or gather in reach — right-click a target'); return; }
    issue({ type: 'work', targetId: cands[0].e.id });
  }
  function availableUpgrades(g) {
    const sim = g.sim, side = g.humanSide || g.toolSide, S = sim.sides[side], out = [];
    for (const e of sim.ents) {
      if (e.kind !== 'structure' || e.side !== side || !e.complete) continue;
      for (const gid of sim.defs.buildings.get(e.def).upgrades) {
        const up = sim.defs.upgrades.get(gid);
        const done = up.scope === 'building' ? e.upgradesDone[gid] : (S.upgrades[gid] || S.researching[gid]);
        if (!done && !e.research) out.push({ s: e, up });
      }
    }
    return out;
  }
  function upgradeHotkey() {
    const g = state.game; const list = availableUpgrades(g);
    const sel = list.find(o => o.s.id === g.selectedId) || list[0];
    if (!sel) { toast('No upgrade available (needs a completed production building)'); return; }
    issue({ type: 'upgrade', structureId: sel.s.id, upgradeId: sel.up.id });
  }
  function updatePreview() {
    const g = state.game, sim = g.sim; g.preview = null; g.nexusPreview = null;
    const p = g.mouse;
    if (g.humanSide && !sim.sides[g.humanSide].nexusId) {
      const v = sim.validatePlacement(g.humanSide, 'nexus', p.x, p.y, false);
      g.nexusPreview = { rect: v.rect, ok: v.ok, reason: v.reason || '', name: 'Nexus' };
      return;
    }
    const bid = g.placing || (g.sbTool && g.sbTool.type === 'place' && g.sbTool.building);
    if (!bid) return;
    const side = g.placing ? g.humanSide : g.toolSide;
    const v = sim.validatePlacement(side, bid, p.x, p.y, g.rot, g.sbTool ? { sandbox: true, free: true } : null);
    const d = sim.defs.buildings.get(bid);
    let range = 0; if (d.weapon) range = d.weapon.range + (sim.sides[side].passives.tower_range_add || 0);
    g.preview = { rect: v.rect, ok: v.ok, reason: v.reason || '', name: d.name, range };
  }

  // ------------------------------------------------------------ controls
  function togglePause() { const g = state.game; if (!g) return; g.sim.paused = !g.sim.paused; updateTop(); }
  function stepTick() { const g = state.game; if (!g) return; if (!g.sim.paused) g.sim.paused = true; if (g.sim.phase === 'running') stepOnce(true); updateTop(); renderLeft(); renderRight(); appendLog(); }
  function setSpeed(s) { const g = state.game; if (!g) return; g.speed = s; $$('#speedbox [data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === s)); }
  function restartSame() { const g = state.game; if (!g) return; const o = FF.clone(g.opts); if (g.opts.config) o.config = g.opts.config; if (!o.config) o.config = g.sim.cfg; startMatch(o); }
  $('#speedbox').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.speed) setSpeed(+b.dataset.speed);
    if (b.dataset.act === 'pause') togglePause();
    if (b.dataset.act === 'step') stepTick();
    if (b.dataset.act === 'restart') restartSame();
  });

  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 2200); }
  function banner(msg) { const b = $('#banner'); b.textContent = msg; b.style.display = msg ? 'block' : 'none'; }

  // ------------------------------------------------------------ HUD
  function updateTop() {
    const g = state.game; if (!g) return; const sim = g.sim;
    if (g.humanSide && sim.sides[g.humanSide].nexusId && $('#banner').style.display === 'block' && /Nexus/.test($('#banner').textContent)) banner('');
    const t = sim.time(), lim = sim.m.timeLimit;
    $('#clock').textContent = fmtT(t) + ' / ' + fmtT(lim) + (sim.paused ? ' ⏸' : '');
    for (const k of ['L', 'R']) {
      const el = $('#nex' + k), nx = sim.byId.get(sim.sides[k].nexusId), S = sim.sides[k];
      $('.n', el).textContent = (k === 'L' ? '◀ ' : '') + S.faction.replace(/ \(.*\)/, '') + ' (' + (k === 'L' ? 'left' : 'right') + (g.humanSide === k ? ', you' : '') + ')' + (k === 'R' ? ' ▶' : '');
      $('.v', el).textContent = nx ? Math.max(0, Math.round(nx.hp)) + ' / ' + nx.maxHp : 'not placed';
      const f = $('.fill', el); f.style.width = (nx ? Math.max(0, nx.hp / nx.maxHp * 100) : 0) + '%'; f.style.background = FF.sideColor(sim, k);
    }
    $('[data-act=pause]', $('#speedbox')).classList.toggle('on', sim.paused);
    $('#status').textContent = (g.mode === 'sandbox' ? 'Sandbox' : 'Skirmish') + ' · tick ' + sim.tickCount + ' · ' + sim.ents.filter(e => e.kind === 'unit').length + ' units';
  }
  function statusPill(path) { const st = FF.fieldStatus(path); return '<span class="pill ' + st + '" title="' + st + ' value">' + (st === 'confirmed' ? 'C' : st === 'proposed' ? 'P' : 'prov') + '</span>'; }
  function costHtml(c) { return FF.ENUMS.resources.filter(k => c[k]).map(k => c[k] + ' ' + k).join(' + ') || 'free'; }

  function renderLeft() {
    const g = state.game, el = $('#left'); if (!g) { el.innerHTML = ''; return; }
    const sim = g.sim, side = g.humanSide || g.toolSide, S = sim.sides[side], c = sim.byId.get(S.championId);
    const ch = sim.defs.champions.get(S.champion);
    let h = '<h2>' + esc(ch.name) + ' <span class="muted">(' + (side === 'L' ? 'left' : 'right') + (g.humanSide ? ', you' : ', viewing') + ')</span></h2>';
    h += '<div class="res">' + FF.ENUMS.resources.map(r => '<div>' + r + '<b>' + Math.floor(S.res[r]) + '</b></div>').join('') + '</div>';
    if (c) {
      const wt = c.work && sim.byId.get(c.work.targetId);
      h += '<h3>Champion</h3><div class="kv"><div>State</div><div>' + (c.dead ? 'defeated — respawn ' + Math.ceil(c.respawnTicks / sim.tps) + ' s' : wt ? (wt.kind === 'resource' ? 'gathering ' + wt.res : (wt.complete ? 'repairing ' : 'building ') + esc(sim.defs.buildings.get(wt.def).name)) : c.path ? 'moving' : c.moveDir ? 'moving (WASD)' : 'idle') + '</div>' +
        '<div>Speed</div><div>' + ch.moveSpeed + ' du/s' + statusPill('champions.' + ch.id + '.moveSpeed') + '</div>' +
        '<div>HP</div><div>' + Math.round(c.hp) + ' / ' + c.maxHp + '</div>' +
        (ch.passives.length ? '<div>Passives</div><div>' + ch.passives.map(p => esc(p.kind) + ' ' + p.value).join('<br>') + '</div>' : '') + '</div>';
      if (g.humanSide) {
        h += '<h3>Hammer</h3><div class="row">' + FF.ENUMS.tools.map((t, i) => '<button data-hammer="' + t + '" class="' + (c.hammer === t ? 'on' : '') + '"' + (ch.starterTools.indexOf(t) < 0 ? ' disabled' : '') + '><span class="key">' + (i + 1) + '</span>' + (t === 'health_hammer' ? 'Health +1 HP' : 'Attack +1 ATK') + '</button>').join('') + '</div>';
        h += '<h3>Build</h3><div class="btnlist">' + buildables(g).map((b, i) => {
          const d = sim.defs.buildings.get(b), locked = (d.unlockAtSeconds || 0) > sim.time();
          const afford = FF.ENUMS.resources.every(r => S.res[r] >= (d.cost[r] || 0));
          const how = d.construction.method === 'timed' ? d.construction.seconds + ' s timed' : d.construction.method === 'instant' ? 'instant' : d.construction.strikes + ' strikes' + (d.construction.method === 'hammer_strikes' ? ' (hammer)' : '');
          return '<button data-build="' + b + '" class="' + (g.placing === b ? 'on' : '') + '"' + (locked ? ' disabled' : '') + '><span class="key">' + (i + 3) + '</span>' + esc(d.name) + ' <span class="' + (afford ? 'muted' : 'bad') + '">' + costHtml(d.cost) + '</span><br><span class="muted">' + how + (locked ? ' · unlocks at ' + fmtT(d.unlockAtSeconds) : '') + '</span></button>';
        }).join('') + '</div><div class="muted">R rotates walls · Shift+click keeps placing · Esc cancels</div>';
      }
      const ups = availableUpgrades(g);
      const researching = sim.ents.filter(e => e.kind === 'structure' && e.side === side && e.research);
      if (ups.length || researching.length) {
        h += '<h3>Upgrades</h3><div class="btnlist">' + ups.map(o => '<button data-upgrade="' + o.up.id + '" data-sid="' + o.s.id + '"' + (g.humanSide ? '' : ' disabled') + '><span class="key">U</span>' + esc(o.up.name) + ' @ ' + esc(sim.defs.buildings.get(o.s.def).name) + ' #' + o.s.id + '<br><span class="muted">' + costHtml(o.up.cost) + ', ' + o.up.seconds + ' s</span></button>').join('') +
          researching.map(s => '<div class="muted">Researching ' + esc(sim.defs.upgrades.get(s.research.id).name) + ': ' + Math.ceil(s.research.ticksLeft / sim.tps) + ' s</div>').join('') + '</div>';
      }
    }
    h += '<h3>Overlays</h3><div class="row"><button data-ov="routes" class="' + (renderer.show.routes ? 'on' : '') + '"><span class="key">O</span>Routes</button><button data-ov="ranges" class="' + (renderer.show.ranges ? 'on' : '') + '"><span class="key">G</span>Ranges</button><button data-ov="grid" class="' + (renderer.show.grid ? 'on' : '') + '">Grid</button><button data-ov="fit">Fit map</button></div>';
    if (g.mode === 'sandbox') h += sandboxPanel(g);
    if (el.dataset.html !== h) { el.innerHTML = h; el.dataset.html = h; }
  }
  function sandboxPanel(g) {
    const sim = g.sim;
    let h = '<h3>Sandbox tools <span class="pill sandbox">' + sim.sandboxOverrides.length + ' overrides</span></h3>';
    h += '<div class="row">Act for <button data-tside="L" class="' + (g.toolSide === 'L' ? 'on' : '') + '">Left</button><button data-tside="R" class="' + (g.toolSide === 'R' ? 'on' : '') + '">Right</button></div>';
    h += '<div class="row"><select id="sbUnit">' + sim.cfg.units.map(u => opt(u.id, u.name + ' (' + u.role + ')', g.sbUnit)).join('') + '</select><button data-sb="spawn" class="' + (g.sbTool && g.sbTool.type === 'spawn' ? 'on' : '') + '">Spawn on click</button></div>';
    h += '<div class="row"><select id="sbBuilding">' + sim.cfg.buildings.filter(b => b.category !== 'nexus').map(b => opt(b.id, b.name, g.sbBuilding)).join('') + '</select><label><input type="checkbox" id="sbComplete"' + (g.sbComplete !== false ? ' checked' : '') + '>complete</label><button data-sb="place" class="' + (g.sbTool && g.sbTool.type === 'place' ? 'on' : '') + '">Place on click</button></div>';
    h += '<div class="row"><button data-sb="res">+100 stone/straw/wood</button></div>';
    h += '<div class="muted">Change roster stats in the Balance editor (applies on restart); change a selected entity live from the inspect panel.</div>';
    return h;
  }
  $('#left').addEventListener('change', e => {
    const g = state.game; if (!g) return;
    if (e.target.id === 'sbUnit') { g.sbUnit = e.target.value; if (g.sbTool && g.sbTool.type === 'spawn') g.sbTool.unit = g.sbUnit; }
    if (e.target.id === 'sbBuilding') { g.sbBuilding = e.target.value; if (g.sbTool && g.sbTool.type === 'place') g.sbTool.building = g.sbBuilding; }
    if (e.target.id === 'sbComplete') { g.sbComplete = e.target.checked; if (g.sbTool) g.sbTool.complete = g.sbComplete; }
  });
  $('#left').addEventListener('click', e => {
    const g = state.game; if (!g) return; const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hammer) issue({ type: 'hammer', tool: b.dataset.hammer });
    if (b.dataset.build) { g.placing = g.placing === b.dataset.build ? null : b.dataset.build; g.sbTool = null;
      if (lastPointer !== 'mouse' && g.placing) { const c = g.sim.byId.get(g.sim.sides[g.humanSide].championId); g.mouse = c ? { x: c.x + (g.humanSide === 'L' ? 50 : -50), y: c.y } : { x: renderer.cam.x, y: renderer.cam.y }; toast('Drag to move the outline, then tap “Place here” (or tap the map).'); } }
    if (b.dataset.upgrade) issue({ type: 'upgrade', structureId: +b.dataset.sid, upgradeId: b.dataset.upgrade });
    if (b.dataset.ov) { if (b.dataset.ov === 'fit') { g.follow = false; renderer.fitWorld(g.sim); } else renderer.show[b.dataset.ov] = !renderer.show[b.dataset.ov]; }
    if (b.dataset.tside) g.toolSide = b.dataset.tside;
    if (b.dataset.sb === 'spawn') { g.sbUnit = $('#sbUnit').value; g.sbTool = g.sbTool && g.sbTool.type === 'spawn' ? null : { type: 'spawn', unit: g.sbUnit }; g.placing = null; }
    if (b.dataset.sb === 'place') { g.sbBuilding = $('#sbBuilding').value; g.sbComplete = $('#sbComplete').checked; g.sbTool = g.sbTool && g.sbTool.type === 'place' ? null : { type: 'place', building: g.sbBuilding, complete: g.sbComplete }; g.placing = null; }
    if (b.dataset.sb === 'res') issue({ type: 'sbResources', stone: 100, straw: 100, wood: 100 }, g.toolSide);
    renderLeft();
  });

  function renderRight() {
    const g = state.game, el = $('#right'); if (!g) return;
    const sim = g.sim, e = g.selectedId && sim.byId.get(g.selectedId);
    let h = '<h2>Inspect</h2>';
    if (!e) {
      h += '<div class="muted">Left-click a unit, building, champion or resource.</div>';
      h += '<h3>Match</h3><div class="kv"><div>Seed</div><div>' + esc(sim.seedInput) + '</div><div>Preset</div><div>' + esc(sim.cfg.meta.preset) + '</div><div>Config hash</div><div>' + FF.configHash(sim.cfg) + '</div>' +
        '<div>Nexus distance</div><div>' + (sim.nexusDistanceActual || '—') + ' du</div><div>First contact</div><div>' + fmtT(sim.firstContact) + '</div>' +
        '<div>Routes</div><div>to L: ' + sim.routeStatus('L') + '<br>to R: ' + sim.routeStatus('R') + '</div></div>';
      for (const k of ['L', 'R']) {
        const S = sim.sides[k], f = S.firsts;
        h += '<h3>' + (k === 'L' ? 'Left' : 'Right') + ' — ' + esc(S.faction) + ' <span class="muted">' + esc(S.controller) + (S.controller === 'ai' ? ' · ' + esc(S.strategy) : '') + '</span></h3><div class="kv">' +
          '<div>First tower</div><div>' + fmtT(f.tower) + '</div><div>First production</div><div>' + fmtT(f.production) + '</div><div>First spawn</div><div>' + fmtT(f.spawn) + '</div>' +
          '<div>First crossing</div><div>' + fmtT(f.bridgeCrossing) + '</div><div>First Nexus dmg</div><div>' + fmtT(f.nexusDamage) + '</div>' +
          '<div>Units out / lost</div><div>' + sumO(S.stats.unitsSpawned) + ' / ' + sumO(S.stats.unitsLost) + '</div>' +
          '<div>Unit dmg (Nexus)</div><div>' + Math.round(S.stats.unitDamage.nexus) + '</div><div>Tower dmg</div><div>' + Math.round(S.stats.towerDamage) + '</div>' +
          '<div>Spent</div><div>' + costHtml(S.stats.spent) + '</div></div>';
      }
    } else h += inspectHtml(sim, e, g.mode === 'sandbox');
    if (el.dataset.html !== h && !(el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) { el.innerHTML = h; el.dataset.html = h; }
  }
  function sumO(o) { let t = 0; for (const k in o) t += o[k]; return t; }
  function inspectHtml(sim, e, sandbox) {
    const row = (k, v, path) => '<div>' + k + '</div><div>' + v + (path ? statusPill(path) : '') + '</div>';
    let h = '';
    if (e.kind === 'unit') {
      const d = sim.defs.units.get(e.def), P = 'units.' + d.id + '.';
      const atkNow = sim.unitAttackValue(e, null);
      const st = e.stuck ? 'stuck' : e.breaching ? 'breaching wall' : e.targetId ? 'engaging #' + e.targetId : 'marching';
      h += '<h3>' + esc(d.name) + ' #' + e.id + ' <span class="muted">' + (e.side === 'L' ? 'left' : 'right') + '</span></h3><div class="kv">' +
        row('Role', d.role, P + 'role') + row('HP', Math.round(e.hp) + ' / ' + e.maxHp, P + 'hp') + row('Armor', e.armor + (e.armor !== d.armor ? ' (upgraded from ' + d.armor + ')' : ''), P + 'armor') +
        row('Attack', atkNow + (atkNow !== e.attack ? ' (' + e.attack + ' base + pack)' : ''), P + 'attack') + row('Range', e.range + ' du', P + 'range') + row('Interval', (e.intervalTicks / sim.tps).toFixed(2) + ' s', P + 'attackInterval') +
        row('Speed', +e.speed.toFixed(2) + ' du/s', P + 'moveSpeed') + row('Radius', e.r + ' du', P + 'radius') + row('State', st) + (e.spawnSlot ? row('Spawn slot', e.spawnSlot) : '') + row('Crossed bridge', e.crossed ? 'yes' : 'no') + '</div>';
      if (d.bonuses.length) h += '<div class="muted">Bonuses: ' + esc(JSON.stringify(d.bonuses)) + '</div>';
    } else if (e.kind === 'champion') {
      const d = sim.defs.champions.get(e.def);
      h += '<h3>' + esc(d.name) + '</h3><div class="kv">' + row('HP', Math.round(e.hp) + ' / ' + e.maxHp, 'champions.' + d.id + '.hp') + row('Speed', d.moveSpeed + ' du/s', 'champions.' + d.id + '.moveSpeed') +
        row('Hammer', e.hammer || '—') + row('Tools', d.starterTools.join(', ') || 'none') + row('Production', d.productionBuildings.join(', ')) + row('Damage dealt', '0 (champions never attack)') + '</div>';
    } else if (e.kind === 'structure') {
      const d = sim.defs.buildings.get(e.def), P = 'buildings.' + d.id + '.';
      h += '<h3>' + esc(d.name) + ' #' + e.id + ' <span class="muted">' + (e.side === 'L' ? 'left' : 'right') + '</span></h3><div class="kv">' +
        row('Category', d.category) + row('HP', Math.round(e.hp) + ' / ' + e.maxHp + (e.bonusHp ? ' (+' + e.bonusHp + ' Health Hammer)' : ''), P + 'hp') + row('Armor', e.armor, P + 'armor') +
        row('Status', e.complete ? 'operational' : 'under construction') +
        (!e.complete ? row('Progress', d.construction.method === 'timed' ? ((e.progress / sim.tps).toFixed(1) + ' / ' + (e.required / sim.tps).toFixed(1) + ' s') : e.progress + ' / ' + e.required + ' strikes', P + 'construction') : '') +
        (Object.keys(e.toolStrikes).length ? row('Strikes by hammer', Object.keys(e.toolStrikes).map(k => k.replace('_hammer', '') + ' ' + e.toolStrikes[k]).join(', ')) : '');
      if (d.weapon) h += row('Attack', sim.towerAttack(e) + ' (' + d.weapon.attack + ' base + ' + e.bonusAttack + ' hammer' + (sim.sides[e.side].passives.tower_attack_add ? ' + passive' : '') + ')', P + 'weapon.attack') +
        row('Range', sim.towerRange(e) + ' du', P + 'weapon.range') + row('Interval', d.weapon.interval + ' s', P + 'weapon.interval') + row('Target', e.targetId ? '#' + e.targetId : '—') + row('Fires', e.complete ? 'yes' : 'no (incomplete)');
      if (d.category === 'production') {
        h += row('Produces', d.produces, P + 'produces') + row('Interval', (sim.T(d.spawnInterval * (sim.sides[e.side].passives.spawn_interval_mult || 1)) / sim.tps) + ' s', P + 'spawnInterval') +
          row('Next spawn', e.complete ? (e.spawnTimer / sim.tps).toFixed(1) + ' s' : '—') + row('Spawned', e.spawnCount);
        for (const gid of Object.keys(e.upgradesDone).concat(Object.keys(sim.sides[e.side].upgrades).filter(id => sim.defs.upgrades.get(id).building === e.def))) { const up = sim.defs.upgrades.get(gid); if (up.effect.kind === 'periodic_replace') { const every = up.effect.every, next = Math.ceil((e.spawnCount + 1) / every) * every; h += row('Next ' + up.effect.unit, 'slot ' + next); } }
        h += row('Upgrades', d.upgrades.map(u => u + (e.upgradesDone[u] || sim.sides[e.side].upgrades[u] ? ' ✓' : '')).join(', ') || '—');
        if (e.research) h += row('Researching', e.research.id + ' ' + Math.ceil(e.research.ticksLeft / sim.tps) + ' s');
      }
      h += '</div>';
    } else if (e.kind === 'resource') {
      const rc = sim.m.resources[e.res];
      h += '<h3>' + e.res + ' node #' + e.id + '</h3><div class="kv">' + row('Amount', e.amount + ' / ' + e.max, 'match.resources.' + e.res + '.amountPerNode') + row('Per strike', rc.yieldPerStrike, 'match.resources.' + e.res + '.yieldPerStrike') +
        row('Platform', e.platform === 'L' ? 'left' : 'right') + row('Respawn', e.amount > 0 ? rc.respawnSeconds + ' s after empty' : Math.ceil(e.respawnTicks / sim.tps) + ' s', 'match.resources.' + e.res + '.respawnSeconds') + '</div>';
    }
    if (sandbox && e.kind !== 'resource') {
      const fields = e.kind === 'structure' ? ['hp', 'maxHp', 'armor', 'bonusAttack'] : ['hp', 'maxHp', 'armor', 'attack', 'range', 'speed'];
      h += '<h3>Live edit <span class="pill sandbox">sandbox override</span></h3><div class="kv">' + fields.map(f => '<div>' + f + '</div><div><input type="number" step="any" data-stat="' + f + '" value="' + (+(+e[f]).toFixed(2)) + '"><button data-setstat="' + f + '">set</button></div>').join('') + '</div>' +
        '<div class="row">' + (e.kind !== 'champion' && e.cat !== 'nexus' ? '<button data-sbdel="' + e.id + '">Delete</button>' : '') + (e.kind === 'structure' && !e.complete ? '<button data-sbcomplete="' + e.id + '">Force complete</button>' : '') + '</div>';
    }
    return h;
  }
  $('#right').addEventListener('click', e => {
    const g = state.game; if (!g) return; const b = e.target.closest('button'); if (!b) return;
    const ent = g.sim.byId.get(g.selectedId); if (!ent) return;
    const side = ent.side || g.toolSide;
    if (b.dataset.setstat) { const v = parseFloat($('input[data-stat="' + b.dataset.setstat + '"]', $('#right')).value); issue({ type: 'sbSetStat', id: ent.id, stat: b.dataset.setstat, value: v }, side); }
    if (b.dataset.sbdel) { issue({ type: 'sbDelete', id: ent.id }, side); g.selectedId = 0; }
    if (b.dataset.sbcomplete) issue({ type: 'sbComplete', id: ent.id }, side);
    $('#right').dataset.html = ''; renderRight();
  });

  function appendLog() {
    const g = state.game, sim = g.sim, el = $('#logpane');
    if (g.logIndex >= sim.log.length) return;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 5;
    const frag = document.createDocumentFragment();
    for (; g.logIndex < sim.log.length; g.logIndex++) {
      const l = sim.log[g.logIndex], d = document.createElement('div');
      d.className = (l.side || '') + ' ' + l.type;
      d.textContent = '[' + fmtT(l.t) + '] ' + (l.side ? l.side + ' ' : '') + l.text;
      frag.appendChild(d);
    }
    el.appendChild(frag);
    if (atBottom) el.scrollTop = el.scrollHeight;
  }

  function onEnd() {
    const g = state.game, sim = g.sim; g.ended = true; appendLog();
    const sum = sim.summary();
    state.results.push({ matchId: g.matchId, summary: sum, cfg: sim.cfg });
    state.lastMatchExport = FF.matchConfigExport(sim, { matchId: g.matchId });
    const r = sim.result;
    const who = r.winner ? (r.winner === g.humanSide ? 'You win' : (g.humanSide ? 'You lose' : sim.sides[r.winner].faction + ' wins')) : 'Draw';
    const f = (k) => sim.sides[k].firsts;
    $('#endcardInner').innerHTML = '<h2>' + esc(who) + ' — ' + esc(r.decidedBy.replace(/_/g, ' ')) + ' at ' + fmtT(r.elapsed) + '</h2>' +
      '<table><tr><th></th><th>Left: ' + esc(sim.sides.L.faction) + '</th><th>Right: ' + esc(sim.sides.R.faction) + '</th></tr>' +
      [['Nexus HP', k => Math.round(r.nexusHp[k])], ['First tower', k => fmtT(f(k).tower)], ['First production', k => fmtT(f(k).production)], ['First spawn', k => fmtT(f(k).spawn)],
        ['First bridge crossing', k => fmtT(f(k).bridgeCrossing)], ['First Nexus damage', k => fmtT(f(k).nexusDamage)], ['Units spawned', k => sumO(sum[k].stats.unitsSpawned)],
        ['Unit damage to Nexus', k => Math.round(sum[k].stats.unitDamage.nexus)], ['Tower damage', k => Math.round(sum[k].stats.towerDamage)], ['Spent', k => costHtml(sum[k].stats.spent)]]
        .map(([n, fn]) => '<tr><td>' + n + '</td><td>' + fn('L') + '</td><td>' + fn('R') + '</td></tr>').join('') + '</table>' +
      (r.stalls.length ? '<p class="bad">Stall flags: ' + esc(r.stalls.join(', ')) + '</p>' : '') +
      (sum.sandboxModified ? '<p><span class="pill sandbox">sandbox overrides: ' + sum.sandboxOverrides.length + '</span></p>' : '') +
      '<div class="row"><button data-end="csv">Download summary CSV</button><button data-end="cfg">Download replayable match config</button><button data-end="restart">Restart (same seed)</button><button data-end="close">Close</button></div>';
    $('#endcard').style.display = 'flex';
  }
  $('#endcard').addEventListener('click', e => {
    const a = e.target.dataset.end; if (!a) return;
    const g = state.game;
    if (a === 'csv') download(g.matchId + '-summary.csv', FF.summariesToCsv([state.results[state.results.length - 1]], g.sim.cfg), 'text/csv');
    if (a === 'cfg') download(g.matchId + '-match-config.json', JSON.stringify(state.lastMatchExport, null, 2), 'application/json');
    if (a === 'restart') restartSame();
    if (a === 'close') $('#endcard').style.display = 'none';
  });

  function download(name, text, type) {
    if (location.protocol !== 'file:') { showExport(name, text, type); return; }
    saveFile(name, text, type);
  }
  function saveFile(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function showExport(name, text, type) {
    const m = $('#exportModal');
    $('#exportName').textContent = name + ' (' + Math.ceil(text.length / 1024) + ' KB)';
    $('#exportText').value = text; m.hidden = false;
    m.dataset.name = name; m.dataset.type = type || '';
    $('#exportStatus').textContent = '';
  }
  $('#exportModal').addEventListener('click', e => {
    const a = e.target.dataset && e.target.dataset.x; if (!a) return;
    const m = $('#exportModal'), t = $('#exportText');
    if (a === 'close') m.hidden = true;
    if (a === 'save') saveFile(m.dataset.name, t.value, m.dataset.type);
    if (a === 'copy') {
      const done = () => { $('#exportStatus').textContent = 'Copied to clipboard.'; };
      const fallback = () => { t.focus(); t.select(); $('#exportStatus').textContent = 'Text selected — copy it with your device’s Copy.'; };
      try { navigator.clipboard.writeText(t.value).then(done, fallback); } catch (err) { fallback(); }
    }
  });

  // ------------------------------------------------------------ AI vs AI
  const av = { running: false, rows: [], cancel: false };
  function renderAivai() {
    const el = $('#aivai');
    const s = uiPrefs.aivai || { seeds: '1-10', source: 'active', mus: ['rk-rk', 'la-la', 'rk-la', 'la-rk'], Ls: 'balanced', Rs: 'balanced', custom: '' };
    uiPrefs.aivai = s;
    const mus = [['rk-rk', 'Rat King vs Rat King (mirror)'], ['la-la', 'Lancelot vs Lancelot (mirror)'], ['rk-la', 'Rat King (L) vs Lancelot (R)'], ['la-rk', 'Lancelot (L) vs Rat King (R) — side swap'],
      ['fw-rk', 'Forgewarden ⚗ (L) vs Rat King (R)'], ['rk-fw', 'Rat King (L) vs Forgewarden ⚗ (R)']];
    let h = '<h2>AI vs AI — headless, same rules, fixed seeds</h2><p class="muted">Matches run without rendering. Each AI issues the same validated commands a player can. Results are AI observations, not human balance verdicts.</p>' +
      '<div class="row">Seeds <input id="avSeeds" value="' + esc(s.seeds) + '" size="14" title="e.g. 1-10 or 3,7,11"> Config <select id="avSource">' + ['active', 'test', 'baseline'].map(x => opt(x, x === 'active' ? 'Active config (editor)' : x + ' preset', s.source)).join('') + '</select>' +
      ' Left strategy <select id="avLs">' + Object.keys(FF.AI_STRATEGIES).map(k => opt(k, k, s.Ls)).join('') + '</select> Right strategy <select id="avRs">' + Object.keys(FF.AI_STRATEGIES).map(k => opt(k, k, s.Rs)).join('') + '</select></div>' +
      '<div class="row">' + mus.map(([k, n]) => '<label><input type="checkbox" class="avmu" value="' + k + '"' + (s.mus.indexOf(k) >= 0 ? ' checked' : '') + '> ' + n + '</label>').join('') + '</div>' +
      '<div class="row">Custom pairs <input id="avCustom" value="' + esc(s.custom) + '" size="40" placeholder="champA:champB, champC:champA"> <span class="muted">ids: ' + state.config.champions.map(c => c.id).join(', ') + '</span></div>' +
      '<div class="row"><button id="avRun" class="on"' + (av.running ? ' disabled' : '') + '>Run batch</button><button id="avStop"' + (av.running ? '' : ' disabled') + '>Stop</button><div class="progress"><div id="avProg"></div></div><span id="avProgTxt" class="muted"></span>' +
      '<button id="avCsv"' + (av.rows.length ? '' : ' disabled') + '>Download CSV</button><button id="avJson"' + (av.rows.length ? '' : ' disabled') + '>Download JSON</button></div>' +
      '<div id="avAgg"></div><div class="bigtable" id="avTable"></div>';
    el.innerHTML = h;
    renderAvResults();
  }
  function parseSeeds(t) {
    const out = [];
    for (const part of String(t).split(',')) { const m = part.trim().match(/^(\d+)\s*-\s*(\d+)$/); if (m) { for (let i = +m[1]; i <= +m[2] && out.length < 500; i++) out.push(String(i)); } else if (part.trim()) out.push(part.trim()); }
    return out;
  }
  $('#aivai').addEventListener('click', e => {
    if (e.target.id === 'avRun') runBatch();
    if (e.target.id === 'avStop') av.cancel = true;
    if (e.target.id === 'avCsv') download('ai-vs-ai-summary.csv', FF.summariesToCsv(av.rows.map(r => ({ summary: r.summary, matchId: r.matchId, cfg: r.cfg }))), 'text/csv');
    if (e.target.id === 'avJson') download('ai-vs-ai-results.json', JSON.stringify({ kind: 'forge_fire_ai_batch', aggregate: aggregate(av.rows), matches: av.rows.map(r => ({ matchId: r.matchId, summary: r.summary, configHash: FF.configHash(r.cfg) })), config: av.rows[0] && av.rows[0].cfg }, null, 2), 'application/json');
    const w = e.target.dataset.watch;
    if (w != null) startWatch(av.rows[+w]);
  });
  function startWatch(r) {
    state.view = 'sandbox'; $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === 'sandbox'));
    $('#view-game').classList.add('active'); for (const id of ['aivai', 'editor', 'results', 'help']) $('#view-' + id).classList.remove('active');
    const sides = { L: { champion: r.summary.L.champion, controller: 'ai', strategy: r.summary.L.strategy }, R: { champion: r.summary.R.champion, controller: 'ai', strategy: r.summary.R.strategy } };
    renderSetup();
    startMatch({ mode: 'aivai', seed: r.summary.seed, sides, config: r.cfg, humanSide: null });
    setSpeed(4);
  }
  function runBatch() {
    const s = uiPrefs.aivai;
    s.seeds = $('#avSeeds').value; s.source = $('#avSource').value; s.Ls = $('#avLs').value; s.Rs = $('#avRs').value; s.custom = $('#avCustom').value;
    s.mus = $$('.avmu').filter(x => x.checked).map(x => x.value); savePrefs();
    const map = { rk: 'rat_king', la: 'lancelot', fw: 'x_forgewarden' };
    const pairs = s.mus.map(k => k.split('-').map(x => map[x]));
    for (const p of s.custom.split(',')) { const m = p.trim().split(':'); if (m.length === 2 && m[0] && m[1]) pairs.push([m[0].trim(), m[1].trim()]); }
    const seeds = parseSeeds(s.seeds);
    const cfg = configFor(s.source);
    const ids = new Set(cfg.champions.map(c => c.id));
    const bad = pairs.flat().filter(id => !ids.has(id));
    if (bad.length) { toastAv('Unknown champion id(s): ' + bad.join(', ')); return; }
    const jobs = [];
    for (const seed of seeds) for (const [a, b] of pairs) jobs.push({ seed, a, b });
    av.rows = []; av.running = true; av.cancel = false; renderAivai();
    let i = 0;
    const next = () => {
      if (av.cancel || i >= jobs.length) { av.running = false; renderAivai(); return; }
      const j = jobs[i++];
      const sim = FF.runHeadless(cfg, { seed: j.seed, mode: 'aivai', sides: { L: { champion: j.a, strategy: s.Ls }, R: { champion: j.b, strategy: s.Rs } } });
      const sum = sim.summary();
      av.rows.push({ matchId: 'aivai-' + j.seed + '-' + j.a + '-vs-' + j.b, summary: sum, cfg });
      state.results.push({ matchId: 'aivai-' + j.seed + '-' + j.a + '-vs-' + j.b, summary: sum, cfg });
      $('#avProg').style.width = (i / jobs.length * 100) + '%'; $('#avProgTxt').textContent = i + ' / ' + jobs.length;
      renderAvResults();
      setTimeout(next, 0);
    };
    setTimeout(next, 30);
  }
  function toastAv(m) { $('#avAgg').innerHTML = '<div class="errors">' + esc(m) + '</div>'; }
  function aggregate(rows) {
    const a = { matches: rows.length, decisive: 0, draws: 0, byFaction: {}, bySide: { L: 0, R: 0 }, decidedBy: {}, stalls: {}, firstContactAvg: null, firstNexusDamageAvg: {}, elapsedAvg: 0 };
    let fc = 0, fcn = 0;
    for (const r of rows) {
      const s = r.summary, res = s.result;
      a.decidedBy[res.decidedBy] = (a.decidedBy[res.decidedBy] || 0) + 1;
      if (res.winner) { a.bySide[res.winner]++; const f = s[res.winner].champion; a.byFaction[f] = a.byFaction[f] || { wins: 0, games: 0 }; a.byFaction[f].wins++; } else a.draws++;
      for (const k of ['L', 'R']) { const f = s[k].champion; a.byFaction[f] = a.byFaction[f] || { wins: 0, games: 0 }; a.byFaction[f].games++; }
      if (res.decidedBy === 'nexus_destroyed') a.decisive++;
      for (const st of res.stalls) a.stalls[st] = (a.stalls[st] || 0) + 1;
      if (s.firstContact != null) { fc += s.firstContact; fcn++; }
      a.elapsedAvg += res.elapsed / rows.length;
    }
    a.firstContactAvg = fcn ? +(fc / fcn).toFixed(1) : null; a.elapsedAvg = +a.elapsedAvg.toFixed(1);
    return a;
  }
  function renderAvResults() {
    if (!$('#avTable')) return;
    const rows = av.rows;
    if (!rows.length) { $('#avTable').innerHTML = ''; return; }
    const a = aggregate(rows);
    $('#avAgg').innerHTML = '<h3>Aggregate (' + a.matches + ' matches)</h3><div class="kv"><div>Decided by Nexus destruction</div><div>' + a.decisive + '</div><div>Draws</div><div>' + a.draws + '</div>' +
      '<div>Wins by side</div><div>left ' + a.bySide.L + ' · right ' + a.bySide.R + '</div><div>Wins by faction (wins/games)</div><div>' + Object.keys(a.byFaction).map(f => f + ' ' + a.byFaction[f].wins + '/' + a.byFaction[f].games).join(' · ') + '</div>' +
      '<div>Decided by</div><div>' + Object.keys(a.decidedBy).map(k => k + ': ' + a.decidedBy[k]).join(' · ') + '</div><div>Avg first contact</div><div>' + fmtT(a.firstContactAvg) + '</div><div>Avg length</div><div>' + fmtT(a.elapsedAvg) + '</div>' +
      '<div>Stall flags</div><div>' + (Object.keys(a.stalls).map(k => k + ': ' + a.stalls[k]).join('<br>') || 'none') + '</div></div>';
    $('#avTable').innerHTML = '<table><tr><th>#</th><th>Seed</th><th>Left</th><th>Right</th><th>Winner</th><th>Decided by</th><th>Time</th><th>Nexus L/R</th><th>First contact</th><th>First Nexus dmg L/R</th><th>Stalls</th><th></th></tr>' +
      rows.map((r, i) => { const s = r.summary, res = s.result; return '<tr><td>' + (i + 1) + '</td><td>' + esc(s.seed) + '</td><td>' + esc(s.L.champion) + '</td><td>' + esc(s.R.champion) + '</td><td>' + (res.winner ? res.winner + ' ' + esc(s[res.winner].champion) : 'draw') + '</td><td>' + esc(res.decidedBy) + '</td><td>' + fmtT(res.elapsed) + '</td><td>' + Math.round(s.L.nexusHp) + ' / ' + Math.round(s.R.nexusHp) + '</td><td>' + fmtT(s.firstContact) + '</td><td>' + fmtT(s.L.firsts.nexusDamage) + ' / ' + fmtT(s.R.firsts.nexusDamage) + '</td><td class="bad">' + esc(res.stalls.join(' ')) + '</td><td><button data-watch="' + i + '">Watch</button></td></tr>'; }).join('') + '</table>';
  }

  // ------------------------------------------------------------ editor
  const ed = { cat: 'champions', id: null, draft: null, msg: '' };
  const CATS = [['match', 'Match settings'], ['champions', 'Champions'], ['units', 'Units'], ['buildings', 'Buildings'], ['upgrades', 'Upgrades'], ['provisional', 'Provisional test settings'], ['io', 'Import / export / presets']];
  const F = {
    champions: [['id', 'text'], ['name', 'text'], ['moveSpeed', 'num', 'du/s'], ['hp', 'num'], ['armor', 'num'], ['radius', 'num', 'du'],
      ['starterTools', 'multi', () => FF.ENUMS.tools], ['productionBuildings', 'multi', () => state.config.buildings.filter(b => b.category === 'production').map(b => b.id)],
      ['unlockableUnits', 'multi', () => state.config.units.map(u => u.id)], ['passives', 'passives'], ['experimental', 'bool'], ['note', 'textarea']],
    units: [['id', 'text'], ['name', 'text'], ['hp', 'num'], ['moveSpeed', 'num', 'du/s'], ['armor', 'num'], ['attack', 'num'], ['range', 'num', 'du'], ['attackInterval', 'num', 's'],
      ['role', 'select', () => FF.ENUMS.roles], ['radius', 'num', 'du (collision/footprint)'], ['bonuses', 'json', 'supported: ' + Object.keys(FF.ENUMS.bonuses).join(', ')], ['sandboxOnly', 'bool'], ['experimental', 'bool']],
    buildings: [['id', 'text'], ['name', 'text'], ['category', 'select', () => FF.ENUMS.buildingCategories], ['cost.stone', 'num'], ['cost.straw', 'num'], ['cost.wood', 'num'],
      ['construction.method', 'select', () => FF.ENUMS.constructionMethods], ['construction.strikes', 'num', 'strikes (strike methods)'], ['construction.seconds', 'num', 's (timed)'],
      ['strikeBonuses', 'json', 'e.g. {"health_hammer":{"stat":"maxHp","amount":1}}'], ['hp', 'num'], ['armor', 'num'], ['magicResist', 'num'], ['footprint.w', 'num', 'du'], ['footprint.h', 'num', 'du'],
      ['weapon', 'json', 'towers: {"attack":10,"range":120,"interval":1} or null'], ['produces', 'select', () => [''].concat(state.config.units.map(u => u.id))], ['spawnInterval', 'num', 's'],
      ['upgrades', 'multi', () => state.config.upgrades.map(u => u.id)], ['unlockAtSeconds', 'num', 's'], ['repairable', 'bool'], ['experimental', 'bool']],
    upgrades: [['id', 'text'], ['name', 'text'], ['building', 'select', () => state.config.buildings.map(b => b.id)], ['cost.stone', 'num'], ['cost.straw', 'num'], ['cost.wood', 'num'], ['seconds', 'num', 's'],
      ['scope', 'select', () => FF.ENUMS.upgradeScopes], ['effect', 'json', 'kinds: ' + FF.ENUMS.upgradeEffects.join(', ')]],
    match: [['platformWidth', 'num', 'du'], ['platformHeight', 'num', 'du'], ['nexusDistance', 'num', 'du'], ['bridgeWidth', 'num', 'du'], ['timeLimit', 'num', 's'], ['timeoutRule', 'select', () => FF.ENUMS.timeoutRules],
      ['armorDamageFloor', 'num'], ['strikeInterval', 'num', 's'], ['interactRange', 'num', 'du'], ['startingResources.stone', 'num'], ['startingResources.straw', 'num'], ['startingResources.wood', 'num'],
      ['resources.stone.nodesPerPlatform', 'num'], ['resources.stone.amountPerNode', 'num'], ['resources.stone.yieldPerStrike', 'num'], ['resources.stone.respawnSeconds', 'num', 's (0 = never)'],
      ['resources.straw.nodesPerPlatform', 'num'], ['resources.straw.amountPerNode', 'num'], ['resources.straw.yieldPerStrike', 'num'], ['resources.straw.respawnSeconds', 'num', 's'],
      ['resources.wood.nodesPerPlatform', 'num'], ['resources.wood.amountPerNode', 'num'], ['resources.wood.yieldPerStrike', 'num'], ['resources.wood.respawnSeconds', 'num', 's'],
      ['resourceMinNexusDistance', 'num', 'du'], ['gatherOwnPlatformOnly', 'bool'], ['nexusPlacementMargin', 'num', 'du'], ['repair.amountPerStrike', 'num', 'hp'], ['repair.cost.stone', 'num'], ['repair.cost.straw', 'num'], ['repair.cost.wood', 'num'], ['repair.nexusRepairable', 'bool'],
      ['championRespawnSeconds', 'num', 's'], ['towersTargetChampions', 'bool'], ['hostileAggroRadius', 'num', 'du'], ['siegeDetectRadius', 'num', 'du'], ['wallBreachCellCost', 'num', 'cells'],
      ['commonBuildings', 'multi', () => state.config.buildings.filter(b => b.category !== 'nexus' && b.category !== 'production').map(b => b.id)], ['pathCellSize', 'num', 'du (sim grid)'], ['tickRate', 'num', 'ticks/s (sim)']]
  };
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  const setP = (o, p, v) => { const ks = p.split('.'); let x = o; for (let i = 0; i < ks.length - 1; i++) { if (x[ks[i]] == null || typeof x[ks[i]] !== 'object') x[ks[i]] = {}; x = x[ks[i]]; } x[ks[ks.length - 1]] = v; };
  function baselineEntry(cat, id) { const b = FF.makeBaseline(); return cat === 'match' ? b.match : (b[cat] || []).find(e => e.id === id); }

  function renderEditor() {
    $('#edCats').innerHTML = '<h2>Editor</h2>' + CATS.map(([k, n]) => '<button data-cat="' + k + '" class="' + (ed.cat === k ? 'on' : '') + '">' + n + '</button>').join('') +
      '<p class="muted">Active config: <b>' + esc(state.config.meta.name) + '</b><br>hash ' + FF.configHash(state.config) + '<br>Saved in this browser. Changes apply to the next match you start.</p>' +
      '<p><span class="pill confirmed">C</span> confirmed · <span class="pill proposed">P</span> proposed · <span class="pill provisional">prov</span> provisional</p>';
    renderEdList(); renderEdForm();
  }
  function renderEdList() {
    const el = $('#edList');
    if (ed.cat === 'match' || ed.cat === 'provisional' || ed.cat === 'io') { el.innerHTML = '<p class="muted">' + (ed.cat === 'match' ? 'Match-wide settings.' : '') + '</p>'; return; }
    const list = state.config[ed.cat];
    el.innerHTML = '<h3>' + ed.cat + '</h3>' + list.map(e => '<button data-id="' + esc(e.id) + '" class="' + (ed.id === e.id ? 'on' : '') + '">' + esc(e.name) + '<br><span class="muted">' + esc(e.id) + (e.custom ? ' · custom' : ' · starter') + (e.experimental ? ' · ⚗' : '') + (e.sandboxOnly ? ' · sandbox' : '') + '</span></button>').join('') +
      '<hr><button data-act="new">+ New from empty template</button>' + (ed.id ? '<button data-act="clone">Clone selected</button>' : '');
  }
  function fieldHtml(path, type, extra, val, base, statusPath) {
    const id = 'f_' + path.replace(/\./g, '_');
    let input;
    if (type === 'text') input = '<input id="' + id + '" data-path="' + path + '" data-type="text" value="' + esc(val) + '"' + (path === 'id' && ed.draft && !ed.isNew ? ' disabled title="Stable IDs cannot be renamed; clone to make a new entry"' : '') + '>';
    else if (type === 'num') input = '<input type="number" step="any" id="' + id + '" data-path="' + path + '" data-type="num" value="' + (val == null ? '' : val) + '">' + (extra ? ' <span class="muted">' + esc(extra) + '</span>' : '');
    else if (type === 'bool') input = '<input type="checkbox" id="' + id + '" data-path="' + path + '" data-type="bool"' + (val ? ' checked' : '') + '>';
    else if (type === 'select') input = '<select id="' + id + '" data-path="' + path + '" data-type="select">' + extra().map(o => opt(o, o || '(none)', val == null ? '' : val)).join('') + '</select>';
    else if (type === 'multi') input = extra().map(o => '<label style="margin-right:8px"><input type="checkbox" data-path="' + path + '" data-type="multi" value="' + esc(o) + '"' + ((val || []).indexOf(o) >= 0 ? ' checked' : '') + '> ' + esc(o) + '</label>').join('');
    else if (type === 'json') input = '<textarea rows="3" data-path="' + path + '" data-type="json">' + esc(JSON.stringify(val)) + '</textarea>' + (extra ? '<div class="muted">' + esc(extra) + '</div>' : '');
    else if (type === 'textarea') input = '<textarea rows="3" data-path="' + path + '" data-type="text">' + esc(val) + '</textarea>';
    else if (type === 'passives') {
      input = '<div>' + (val || []).map((p, i) => '<div class="row"><select data-path="passives.' + i + '.kind" data-type="pkind">' + Object.keys(FF.ENUMS.passives).map(k => opt(k, k, p.kind)).join('') + '</select><input type="number" step="any" data-path="passives.' + i + '.value" data-type="pval" value="' + p.value + '"><button data-act="delpassive" data-i="' + i + '">✕</button></div>').join('') +
        '<button data-act="addpassive">+ passive</button><div class="muted">Supported passives only: ' + Object.keys(FF.ENUMS.passives).map(k => '<b>' + k + '</b> — ' + esc(FF.ENUMS.passives[k])).join('<br>') + '</div></div>';
    }
    const changed = base !== undefined && JSON.stringify(base) !== JSON.stringify(val);
    const baseTxt = base === undefined ? '' : '<span class="base">baseline: ' + esc(JSON.stringify(base)) + '</span>';
    return '<div class="frow' + (changed ? ' changed' : '') + '"><label for="' + id + '">' + esc(path) + (statusPath ? statusPill(statusPath) : '') + '</label><div>' + input + baseTxt + '</div></div>';
  }
  function renderEdForm() {
    const el = $('#edForm');
    let h = '';
    if (ed.cat === 'provisional') { el.innerHTML = provisionalHtml(); return; }
    if (ed.cat === 'io') { el.innerHTML = ioHtml(); return; }
    if (ed.cat === 'match') {
      if (!ed.draft || ed.draftCat !== 'match') { ed.draft = FF.clone(state.config.match); ed.draftCat = 'match'; ed.isNew = false; }
      const base = FF.makeBaseline().match;
      h += '<h2>Match settings</h2>' + F.match.map(([p, t, x]) => fieldHtml(p, t, x, getP(ed.draft, p), getP(base, p), 'match.' + p)).join('');
    } else {
      if (!ed.id && !ed.isNew) { el.innerHTML = '<p class="muted">Select an entry, or create one from the empty template.</p>'; return; }
      if (!ed.draft || ed.draftCat !== ed.cat) { el.innerHTML = ''; return; }
      const base = ed.isNew ? undefined : baselineEntry(ed.cat, ed.draft.id);
      const entry = ed.draft;
      h += '<h2>' + esc(entry.name) + ' <span class="muted">' + esc(ed.cat.slice(0, -1)) + '</span>' + (entry.custom ? ' <span class="pill exp">custom</span>' : '') + (entry.experimental ? ' <span class="pill exp">experimental</span>' : '') + '</h2>';
      if (entry.note) h += '<div class="note">' + esc(entry.note) + '</div>';
      h += F[ed.cat].map(([p, t, x]) => fieldHtml(p, t, x, getP(entry, p), base ? getP(base, p) : undefined, ed.cat + '.' + entry.id + '.' + p.split('.')[0] + (p.indexOf('.') > 0 ? '.' + p.split('.').slice(1).join('.') : ''))).join('');
    }
    h += '<div class="row"><button data-act="save" class="on">Save</button><button data-act="revert">Revert</button>' +
      (ed.cat !== 'match' && ed.draft && (ed.draft.custom || ed.isNew) ? '<button data-act="delete">Delete custom entry</button>' : '') + '</div>';
    if (ed.msg) h += ed.msg;
    el.innerHTML = h;
  }
  function readForm() {
    const d = ed.draft; const errs = [];
    for (const inp of $$('#edForm [data-path]')) {
      const p = inp.dataset.path, t = inp.dataset.type;
      if (t === 'text') setP(d, p, inp.value);
      else if (t === 'num') setP(d, p, inp.value === '' ? NaN : Number(inp.value));
      else if (t === 'bool') setP(d, p, inp.checked);
      else if (t === 'select') setP(d, p, inp.value === '' ? null : inp.value);
      else if (t === 'json') { try { setP(d, p, JSON.parse(inp.value)); } catch (e) { errs.push(p + ': invalid JSON (' + e.message + ')'); } }
      else if (t === 'pkind') setP(d, p, inp.value);
      else if (t === 'pval') setP(d, p, Number(inp.value));
    }
    const multis = {};
    for (const inp of $$('#edForm [data-type=multi]')) { multis[inp.dataset.path] = multis[inp.dataset.path] || []; if (inp.checked) multis[inp.dataset.path].push(inp.value); }
    for (const p in multis) setP(d, p, multis[p]);
    return errs;
  }
  function trySave() {
    const errs = readForm();
    if (errs.length) { ed.msg = '<div class="errors">' + esc(errs.join('\n')) + '</div>'; renderEdForm(); return; }
    const cand = FF.clone(state.config);
    if (ed.cat === 'match') cand.match = FF.clone(ed.draft);
    else {
      const list = cand[ed.cat];
      if (ed.isNew) { if (list.some(e => e.id === ed.draft.id)) { ed.msg = '<div class="errors">id "' + esc(ed.draft.id) + '" already exists — choose a new stable id</div>'; renderEdForm(); return; } list.push(FF.clone(ed.draft)); }
      else { const i = list.findIndex(e => e.id === ed.id); list[i] = FF.clone(ed.draft); }
    }
    cand.meta = Object.assign({}, cand.meta, { name: (state.config.meta.preset || 'custom') + ' (edited)', preset: 'custom', basedOn: state.config.meta.basedOn || state.config.meta.preset });
    const v = FF.validateConfig(cand);
    if (!v.ok) { ed.msg = '<div class="errors">Not saved — fix these first:\n' + esc(v.errors.join('\n')) + '</div>'; renderEdForm(); return; }
    state.config = cand; saveConfig();
    if (ed.cat !== 'match') { ed.id = ed.draft.id; ed.isNew = false; }
    ed.msg = '<div class="okbox">Saved. ' + (v.warnings.length ? 'Warnings: ' + esc(v.warnings.join('; ')) : '') + ' New matches use it.</div>';
    renderEditor();
  }
  // In-page two-step confirmation (browser confirm() dialogs are blocked in embedded viewers).
  let armedKey = null, armedAt = 0;
  function armed(key, msg) {
    const now = Date.now();
    if (armedKey === key && now - armedAt < 8000) { armedKey = null; return true; }
    armedKey = key; armedAt = now;
    ed.msg = '<div class="note">' + esc(msg) + '</div>'; renderEdForm();
    return false;
  }
  function trashEntry() {
    const cand = FF.clone(state.config);
    cand[ed.cat] = cand[ed.cat].filter(e => e.id !== ed.draft.id);
    const v = FF.validateConfig(cand);
    if (!v.ok) { ed.msg = '<div class="errors">Cannot delete — other entries reference it:\n' + esc(v.errors.join('\n')) + '</div>'; renderEdForm(); return; }
    if (!armed('delete-' + ed.draft.id, 'Tap “Delete custom entry” again to delete "' + ed.draft.id + '".')) return;
    state.config = cand; saveConfig(); ed.id = null; ed.draft = null; ed.isNew = false; ed.msg = '<div class="okbox">Deleted.</div>'; renderEditor();
  }
  $('#edCats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !b.dataset.cat) return; ed.cat = b.dataset.cat; ed.id = null; ed.draft = null; ed.isNew = false; ed.msg = ''; ed.draftCat = null; renderEditor(); });
  $('#edList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) { ed.id = b.dataset.id; ed.isNew = false; ed.draft = FF.clone(state.config[ed.cat].find(x => x.id === ed.id)); ed.draftCat = ed.cat; ed.msg = ''; }
    if (b.dataset.act === 'new') { const t = FF.clone(FF.TEMPLATES[ed.cat.slice(0, -1)]); t.id = uniqueId(t.id); ed.draft = t; ed.isNew = true; ed.id = null; ed.draftCat = ed.cat; ed.msg = '<div class="note">New entry from the empty template. Give it a stable id, then Save.</div>'; }
    if (b.dataset.act === 'clone' && ed.id) { const t = FF.clone(state.config[ed.cat].find(x => x.id === ed.id)); t.id = uniqueId(t.id + '_copy'); t.name += ' (copy)'; t.custom = true; t.experimental = true; ed.draft = t; ed.isNew = true; ed.id = null; ed.draftCat = ed.cat; ed.msg = '<div class="note">Clone — edit and Save.</div>'; }
    renderEdList(); renderEdForm();
  });
  function uniqueId(base) { base = base.replace(/[^a-z0-9_]/g, '_'); let id = base, i = 2; const all = new Set(['champions', 'units', 'buildings', 'upgrades'].flatMap(c => state.config[c].map(e => e.id))); while (all.has(id)) id = base + '_' + i++; return id; }
  $('#edForm').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'save') trySave();
    if (a === 'revert') { ed.draft = null; ed.draftCat = null; if (ed.cat !== 'match' && ed.id) { ed.draft = FF.clone(state.config[ed.cat].find(x => x.id === ed.id)); ed.draftCat = ed.cat; } ed.msg = ''; renderEdForm(); }
    if (a === 'delete') { if (ed.isNew) { ed.draft = null; ed.isNew = false; renderEditor(); } else trashEntry(); }
    if (a === 'addpassive') { readForm(); ed.draft.passives.push({ kind: Object.keys(FF.ENUMS.passives)[0], value: 1 }); renderEdForm(); }
    if (a === 'delpassive') { readForm(); ed.draft.passives.splice(+b.dataset.i, 1); renderEdForm(); }
    if (a === 'preset') { if (armed('preset-' + b.dataset.p, 'Tap the button again to replace the active config with the ' + b.dataset.p + ' preset. Custom entries are kept only if you exported them.')) { state.config = FF.makePreset(b.dataset.p); saveConfig(); ed.msg = ''; renderEditor(); } }
    if (a === 'reset') { if (armed('reset', 'Tap “Reset to original roster” again to confirm. Your custom entries will be removed.')) { state.config = FF.makePreset('baseline'); saveConfig(); renderEditor(); } }
    if (a === 'export') download('forge-fire-roster.json', JSON.stringify(FF.rosterExport(state.config), null, 2), 'application/json');
    if (a === 'template') download('forge-fire-empty-template.json', JSON.stringify({ kind: 'forge_fire_template', schemaVersion: FF.SCHEMA_VERSION, note: 'Copy an entry into champions/units/buildings/upgrades of a roster export, give it a unique stable id, then import.', templates: FF.TEMPLATES, supportedPassives: FF.ENUMS.passives, supportedBonuses: FF.ENUMS.bonuses }, null, 2), 'application/json');
    if (a === 'balance') download('balance.json', JSON.stringify(FF.buildBalanceExport(), null, 2), 'application/json');
    if (a === 'importText') doImport($('#importText').value);
  });
  $('#edForm').addEventListener('change', e => {
    if (e.target.id === 'importFile' && e.target.files[0]) { const fr = new FileReader(); fr.onload = () => doImport(fr.result); fr.readAsText(e.target.files[0]); e.target.value = ''; }
  });
  function doImport(text) {
    const r = FF.parseRosterImport(text);
    if (!r.ok) { ed.msg = '<div class="errors">Import rejected — current roster left unchanged.\n' + esc(r.errors.join('\n')) + '</div>'; renderEdForm(); return; }
    delete r.config.kind; delete r.config.exportedAt;
    state.config = r.config; saveConfig();
    ed.msg = '<div class="okbox">Imported "' + esc(r.config.meta.name) + '" (' + r.config.champions.length + ' champions, ' + r.config.units.length + ' units, ' + r.config.buildings.length + ' buildings).' + (r.warnings.length ? ' Warnings: ' + esc(r.warnings.join('; ')) : '') + '</div>';
    renderEditor();
  }
  function ioHtml() {
    return '<h2>Import / export / presets</h2>' +
      '<h3>Presets</h3><div class="row"><button data-act="preset" data-p="baseline">Load baseline preset</button><button data-act="preset" data-p="test">Load test preset</button><button data-act="reset">Reset to original roster</button></div>' +
      '<p class="muted">Baseline keeps the confirmed mechanics with provisional fill-ins. Test = baseline + the changes listed under “Provisional test settings”.</p>' +
      '<h3>Export</h3><div class="row"><button data-act="export">Download roster JSON (schema v' + FF.SCHEMA_VERSION + ')</button><button data-act="template">Download empty template</button><button data-act="balance">Download engine-neutral balance.json</button></div>' +
      '<h3>Import</h3><p class="muted">Accepts a roster export, a match config export or balance.json. Everything is validated first; an invalid file leaves the current roster untouched.</p>' +
      '<div class="row"><input type="file" id="importFile" accept=".json,application/json"></div>' +
      '<textarea id="importText" rows="6" placeholder="…or paste JSON here"></textarea><div class="row"><button data-act="importText">Import pasted JSON</button></div>' + (ed.msg || '');
  }
  function provisionalHtml() {
    const rows = FF.statusTable(state.config).filter(r => r.status !== 'confirmed');
    return '<h2>Provisional test settings</h2><p>Values the brief left open, picked so the game runs. They are labelled <span class="pill provisional">prov</span> in the UI, CSV/JSON exports and balance.json. Confirmed mechanics are shown for comparison in each entry’s form.</p>' +
      '<h3>Test preset changes (earned in AI playtesting — confirm by hand)</h3><table><tr><th>Field</th><th>Baseline</th><th>Test</th><th>Why</th></tr>' +
      FF.TEST_PRESET_OVERRIDES.map(o => '<tr><td>' + esc(o.path) + '</td><td>' + esc(o.from) + '</td><td>' + esc(o.value) + '</td><td>' + esc(o.why) + '</td></tr>').join('') + '</table>' +
      '<h3>Rationale</h3><table>' + Object.keys(FF.RATIONALE).map(k => '<tr><td>' + esc(k) + '</td><td>' + esc(FF.RATIONALE[k]) + '</td></tr>').join('') + '</table>' +
      '<h3>All non-confirmed values in the active config</h3><div class="bigtable"><table><tr><th>Path</th><th>Value</th><th>Status</th></tr>' +
      rows.map(r => '<tr><td>' + esc(r.path) + '</td><td>' + esc(JSON.stringify(r.value)) + '</td><td><span class="pill ' + r.status + '">' + r.status + '</span></td></tr>').join('') + '</table></div>';
  }

  // ------------------------------------------------------------ results
  function renderResults() {
    const el = $('#results');
    let h = '<h2>Results &amp; exports</h2><div class="row"><button id="rsCsv"' + (state.results.length ? '' : ' disabled') + '>Download session summary CSV (' + state.results.length + ' matches)</button>' +
      '<button id="rsCfg"' + (state.lastMatchExport ? '' : ' disabled') + '>Download last replayable match config</button><button id="rsBal">Download balance.json</button>' +
      '<label>Load match config <input type="file" id="rsLoad" accept=".json"></label></div><div id="rsMsg"></div>';
    h += '<div class="bigtable"><table><tr><th>Match</th><th>Mode</th><th>Preset</th><th>Seed</th><th>Left</th><th>Right</th><th>Winner</th><th>Decided by</th><th>Time</th><th>Sandbox</th><th>Stalls</th></tr>' +
      state.results.slice().reverse().map(r => { const s = r.summary, res = s.result || {}; return '<tr><td>' + esc(r.matchId) + '</td><td>' + esc(s.mode) + '</td><td>' + esc(s.preset) + '</td><td>' + esc(s.seed) + '</td><td>' + esc(s.L.champion) + ' (' + esc(s.L.controller) + ')</td><td>' + esc(s.R.champion) + ' (' + esc(s.R.controller) + ')</td><td>' + (res.winner || 'draw') + '</td><td>' + esc(res.decidedBy) + '</td><td>' + fmtT(res.elapsed) + '</td><td>' + (s.sandboxModified ? '<span class="pill sandbox">yes</span>' : 'no') + '</td><td class="bad">' + esc((res.stalls || []).join(' ')) + '</td></tr>'; }).join('') + '</table></div>';
    el.innerHTML = h;
  }
  $('#results').addEventListener('click', e => {
    if (e.target.id === 'rsCsv') download('forge-fire-session-summary.csv', FF.summariesToCsv(state.results.map(r => ({ summary: r.summary, matchId: r.matchId, cfg: r.cfg }))), 'text/csv');
    if (e.target.id === 'rsCfg') download((state.lastMatchExport.matchId || 'match') + '-config.json', JSON.stringify(state.lastMatchExport, null, 2), 'application/json');
    if (e.target.id === 'rsBal') download('balance.json', JSON.stringify(FF.buildBalanceExport(), null, 2), 'application/json');
  });
  $('#results').addEventListener('change', e => {
    if (e.target.id !== 'rsLoad' || !e.target.files[0]) return;
    const fr = new FileReader();
    fr.onload = () => {
      let o; try { o = JSON.parse(fr.result); } catch (err) { $('#rsMsg').innerHTML = '<div class="errors">' + esc(err.message) + '</div>'; return; }
      if (!o || o.kind !== 'forge_fire_match_config') { $('#rsMsg').innerHTML = '<div class="errors">Not a match config export.</div>'; return; }
      const v = FF.validateConfig(o.config); if (!v.ok) { $('#rsMsg').innerHTML = '<div class="errors">' + esc(v.errors.join('\n')) + '</div>'; return; }
      const sides = {}; let humanSide = null;
      for (const k of ['L', 'R']) { sides[k] = FF.clone(o.sides[k]); if (sides[k].controller === 'human') { sides[k].controller = 'replay'; } }
      state.view = o.mode === 'skirmish' ? 'play' : 'sandbox';
      $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
      $('#view-game').classList.add('active'); for (const id of ['aivai', 'editor', 'results', 'help']) $('#view-' + id).classList.remove('active');
      startMatch({ mode: o.mode, seed: o.seed, sides, config: o.config, humanSide, replayCommands: o.commands });
    };
    fr.readAsText(e.target.files[0]); e.target.value = '';
  });

  // ------------------------------------------------------------ help
  function renderHelp() {
    $('#help').innerHTML = '<h2>Controls</h2><table>' + [
      ['W A S D', 'Move your champion'], ['Right-click', 'Gather a resource / build or repair your structure / walk to point'], ['E or Space', 'Work on the hovered target, else the nearest build site, damaged building or resource in reach'],
      ['1 / 2 / Q', 'Health Hammer (+1 HP per tower strike) / Attack Hammer (+1 ATK) / toggle'], ['3 … 9', 'Choose a building to place (see left panel); left-click to place, Shift+click to keep placing, R rotates walls, Esc cancels'],
      ['U', 'Start the selected building’s upgrade (or the first available)'], ['Left-click', 'Inspect a unit, building, champion or resource'], ['Enter', 'Place your Nexus at the default spot (match start)'],
      ['P', 'Pause / resume'], ['.', 'Advance one tick (pauses first)'], ['[ / ]', 'Speed 1× / 2× / 4×'], ['Shift+R', 'Quick restart: same settings, same seed'],
      ['O / G', 'Show routes / attack and interact ranges'], ['F', 'Camera follow on/off'], ['Mouse wheel', 'Zoom (around cursor)'], ['Middle-drag / arrow keys', 'Pan the camera']
    ].map(([k, v]) => '<tr><td><kbd>' + esc(k) + '</kbd></td><td>' + esc(v) + '</td></tr>').join('') + '</table>' +
      '<h2>Reading the map</h2><ul><li>Stars are champions (letter = hammer). Circles are rats (white dot = Giant Rat), squares are swordsmen (light plate = Shield), small circles with a black bomb are Bomb Rats, long bars with a wooden ram are Battering Rams, triangles/diamonds are sandbox hostile/siege test units.</li>' +
      '<li>Fill colour = faction; white ring = left side, black ring = right side. In mirror matches the right side is a darker shade.</li>' +
      '<li>Build sites are translucent with a progress ring (strikes x/30 or seconds left). Production buildings show the next-spawn countdown; ★ = upgraded.</li>' +
      '<li>Towers show +HP/+ATK from hammer strikes. Yellow lines are tower shots; red numbers are unit damage, yellow numbers tower damage.</li>' +
      '<li>⚒ over a unit = it is breaching a wall because no open route exists. Route overlay (O) shows each side’s flow field and the main path.</li></ul>' +
      '<h2>Rules in this build</h2><ul>' + FF.RULES.map(r => '<li><b>' + esc(r.id) + '</b>: ' + esc(r.rule) + '</li>').join('') + '</ul>';
  }

  $('#setupToggle').addEventListener('click', () => document.body.classList.toggle('setup-open'));
  // ------------------------------------------------------------ boot
  window.addEventListener('resize', () => renderer.resize());
  window.FFUI = { state, startMatch, setView, stepOnce, issue, renderer }; // exposed for automated browser checks
  setView('play');
})();
