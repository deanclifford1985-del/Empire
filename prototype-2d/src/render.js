/* Forge & Fire — Canvas 2D renderer. Presentation only: reads sim state, never
 * changes it. Colors and screen-space sizes live here, not in balance data. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  const FACTION_COLORS = { rat_king: ['#7fc241', '#4e8a1c'], lancelot: ['#4f8fe6', '#2b5fa8'], x_forgewarden: ['#ec8a3c', '#b55a17'] };
  const SIDE_RING = { L: '#f4f1e8', R: '#1b1b1b' };
  function hashHue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function sideColor(sim, side) {
    const S = sim.sides[side], O = sim.sides[S.enemy];
    const pal = FACTION_COLORS[S.champion] || ['hsl(' + hashHue(S.champion) + ',60%,58%)', 'hsl(' + hashHue(S.champion) + ',55%,38%)'];
    return (S.champion === O.champion && side === 'R') ? pal[1] : pal[0];
  }

  function Renderer(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.cam = { x: 200, y: 200, zoom: 1.6 };
    this.show = { routes: false, ranges: false, grid: false };
    this.floaters = [];
    this.lastFxTick = -1;
  }
  Renderer.prototype.resize = function () {
    const r = this.cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.dpr = dpr;
  };
  Renderer.prototype.toScreen = function (x, y) {
    const z = this.cam.zoom * this.dpr;
    return [(x - this.cam.x) * z + this.cv.width / 2, (y - this.cam.y) * z + this.cv.height / 2];
  };
  Renderer.prototype.toWorld = function (sx, sy) { // sx, sy in CSS pixels relative to canvas
    const z = this.cam.zoom;
    const r = this.cv.getBoundingClientRect();
    return { x: (sx - r.width / 2) / z + this.cam.x, y: (sy - r.height / 2) / z + this.cam.y };
  };
  Renderer.prototype.fitWorld = function (sim) {
    const r = this.cv.getBoundingClientRect();
    this.cam.zoom = Math.min(r.width / (sim.geom.worldW + 40), r.height / (sim.geom.worldH + 40));
    this.cam.x = sim.geom.worldW / 2; this.cam.y = sim.geom.worldH / 2;
  };

  Renderer.prototype.draw = function (sim, ui) {
    this.resize();
    const ctx = this.ctx, z = this.cam.zoom * this.dpr, self = this;
    const g = sim.geom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1a1512'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(z, 0, 0, z, this.cv.width / 2 - this.cam.x * z, this.cv.height / 2 - this.cam.y * z);
    const px = 1 / z; // one screen pixel in world units

    // canyon floor texture
    ctx.fillStyle = '#231b16';
    for (let x = -200; x < g.worldW + 200; x += 80) for (let y = -200; y < g.worldH + 200; y += 80) {
      if (((x / 80 + y / 80) & 1) === 0) ctx.fillRect(x, y, 80, 80);
    }
    // platforms & bridge
    for (const k of ['L', 'R']) {
      const p = g.platforms[k];
      ctx.fillStyle = '#5b5040'; ctx.fillRect(p.x0 - 6, p.y0 - 6, p.x1 - p.x0 + 12, p.y1 - p.y0 + 12);
      ctx.fillStyle = '#8c7a5c'; ctx.fillRect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
      ctx.strokeStyle = sideColor(sim, k); ctx.lineWidth = 3 * px; ctx.globalAlpha = 0.5;
      ctx.strokeRect(p.x0 + 2, p.y0 + 2, p.x1 - p.x0 - 4, p.y1 - p.y0 - 4); ctx.globalAlpha = 1;
    }
    const b = g.bridge;
    ctx.fillStyle = '#6e5436'; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.strokeStyle = '#4b3923'; ctx.lineWidth = 1 * px;
    for (let x = b.x0; x < b.x1; x += 12) { ctx.beginPath(); ctx.moveTo(x, b.y0); ctx.lineTo(x, b.y1); ctx.stroke(); }
    ctx.fillStyle = '#3a2c1c'; ctx.fillRect(b.x0, b.y0 - 3, b.x1 - b.x0, 3); ctx.fillRect(b.x0, b.y1, b.x1 - b.x0, 3);

    if (this.show.grid || (ui && ui.placing)) {
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = px;
      const cs = sim.grid.cs;
      ctx.beginPath();
      for (let x = 0; x <= g.worldW; x += cs) { ctx.moveTo(x, 0); ctx.lineTo(x, g.worldH); }
      for (let y = 0; y <= g.worldH; y += cs) { ctx.moveTo(0, y); ctx.lineTo(g.worldW, y); }
      ctx.stroke();
    }
    if (this.show.routes) this.drawRoutes(sim, px);

    // resources
    for (const e of sim.ents) if (e.kind === 'resource') {
      const empty = e.amount <= 0;
      ctx.globalAlpha = empty ? 0.25 : 1;
      if (e.res === 'stone') { ctx.fillStyle = '#9a9a9a'; poly(ctx, e.x, e.y, e.r, 6, 0.3); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = px * 1.5; ctx.stroke(); }
      else if (e.res === 'straw') { ctx.fillStyle = '#e3c45a'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r * 0.7, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#a5862a'; ctx.lineWidth = px; ctx.stroke(); }
      else { ctx.fillStyle = '#3f7a3a'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#6b4a2a'; ctx.fillRect(e.x - 1.5, e.y + e.r * 0.4, 3, e.r * 0.6); }
      ctx.globalAlpha = 1;
      if (empty && e.respawnTicks > 0 && z > 1.2) label(ctx, e.x, e.y + 3, Math.ceil(e.respawnTicks / sim.tps) + 's', 8 * px, '#ddd');
      else if (!empty && z > 2.2) label(ctx, e.x, e.y + e.r + 7 * px, String(e.amount), 8 * px, '#f3ead2');
    }

    // structures
    for (const e of sim.ents) if (e.kind === 'structure') this.drawStructure(sim, e, px, ui);
    // units & champions
    for (const e of sim.ents) if (e.kind === 'unit') this.drawUnit(sim, e, px);
    for (const e of sim.ents) if (e.kind === 'champion') this.drawChampion(sim, e, px, ui);

    // ranges
    if (this.show.ranges) {
      ctx.lineWidth = px;
      for (const e of sim.ents) {
        if (e.kind === 'structure' && e.cat === 'tower') { circle(ctx, e.x, e.y, sim.towerRange(e), sideColor(sim, e.side), 0.45, [6 * px, 4 * px], px); }
        if (e.kind === 'unit') { circle(ctx, e.x, e.y, e.r + e.range, '#ffffff', 0.25, null, px); }
        if (e.kind === 'champion' && !e.dead) { circle(ctx, e.x, e.y, sim.m.interactRange, '#ffe08a', 0.4, [3 * px, 3 * px], px); }
      }
    }
    // selection highlight
    const sel = ui && ui.selectedId && sim.byId.get(ui.selectedId);
    if (sel) {
      ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 2 * px; ctx.setLineDash([4 * px, 3 * px]);
      if (sel.kind === 'structure') ctx.strokeRect(sel.rect.x0 - 3, sel.rect.y0 - 3, sel.rect.x1 - sel.rect.x0 + 6, sel.rect.y1 - sel.rect.y0 + 6);
      else { ctx.beginPath(); ctx.arc(sel.x, sel.y, (sel.r || 8) + 4, 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]);
      if (sel.kind === 'structure' && sel.cat === 'tower') circle(ctx, sel.x, sel.y, sim.towerRange(sel), '#ffe66d', 0.7, [6 * px, 4 * px], px);
      if (sel.kind === 'unit') circle(ctx, sel.x, sel.y, sel.r + sel.range, '#ffe66d', 0.6, null, px);
    }

    this.drawFx(sim, px);
    if (ui && ui.preview) this.drawPreview(sim, ui.preview, px);
    if (ui && ui.nexusPreview) this.drawPreview(sim, ui.nexusPreview, px);
  };

  Renderer.prototype.drawRoutes = function (sim, px) {
    const ctx = this.ctx, F = sim.getFields(), grid = sim.grid;
    for (const target of ['L', 'R']) {
      const f = F[target]; if (!f) continue;
      const col = sideColor(sim, FF.OTHER[target]);
      const status = sim.routeStatus(target);
      const field = status === 'open' ? f.open : f.breach, mode = status === 'open' ? f.openMode : f.breachMode;
      ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.2 * px;
      for (let r = 0; r < grid.rows; r += 2) for (let c = (r / 2) % 2; c < grid.cols; c += 3) {
        const i = r * grid.cols + c; if (field[i] >= FF.INF) continue;
        const n = FF.nextCell(grid, field, i, mode); if (n < 0) continue;
        const x = grid.cx(i), y = grid.cy(i), dx = grid.cx(n) - x, dy = grid.cy(n) - y;
        arrow(ctx, x, y, x + dx * 0.8, y + dy * 0.8, 3);
      }
      ctx.globalAlpha = 1;
      // trace the main route from the bridge centre
      const b = sim.geom.bridge;
      let i = grid.idx(target === 'R' ? b.x0 + 5 : b.x1 - 5, (b.y0 + b.y1) / 2);
      ctx.strokeStyle = col; ctx.lineWidth = 3 * px; ctx.setLineDash([8 * px, 5 * px]); ctx.beginPath(); ctx.moveTo(grid.cx(i), grid.cy(i));
      for (let k = 0; k < 600 && i >= 0; k++) { const n = FF.nextCell(grid, field, i, mode); if (n < 0) break; i = n; ctx.lineTo(grid.cx(i), grid.cy(i)); }
      ctx.stroke(); ctx.setLineDash([]);
      if (status !== 'open') { const nx = sim.byId.get(sim.sides[target].nexusId); label(this.ctx, nx.x, nx.y - 48, status === 'sealed' ? 'ROUTE SEALED' : 'ROUTE BLOCKED → BREACH', 9 * px, '#ff6b6b'); }
    }
  };

  Renderer.prototype.drawStructure = function (sim, e, px) {
    const ctx = this.ctx, d = sim.defs.buildings.get(e.def), col = sideColor(sim, e.side), r = e.rect;
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    ctx.globalAlpha = e.complete ? 1 : 0.55;
    if (e.cat === 'nexus') {
      ctx.fillStyle = '#2d2a33'; poly(ctx, e.x, e.y, w * 0.62, 6, 0); ctx.fill();
      ctx.fillStyle = col; poly(ctx, e.x, e.y, w * 0.5, 6, 0); ctx.fill();
      ctx.fillStyle = '#fff6d0'; poly(ctx, e.x, e.y, w * 0.2, 4, Math.PI / 4); ctx.fill();
      ctx.strokeStyle = SIDE_RING[e.side]; ctx.lineWidth = 2 * px; poly(ctx, e.x, e.y, w * 0.62, 6, 0); ctx.stroke();
    } else if (e.cat === 'tower') {
      ctx.fillStyle = '#5a5248'; ctx.fillRect(r.x0, r.y0, w, h);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, e.y, w * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = SIDE_RING[e.side]; ctx.lineWidth = 1.5 * px; ctx.stroke();
      ctx.fillStyle = '#222'; ctx.fillRect(e.x - 2, e.y - w * 0.36, 4, w * 0.25);
    } else if (e.cat === 'production') {
      ctx.fillStyle = '#6d5a43'; ctx.fillRect(r.x0, r.y0, w, h);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(r.x0 - 2, r.y0 + h * 0.45); ctx.lineTo(e.x, r.y0 - 4); ctx.lineTo(r.x1 + 2, r.y0 + h * 0.45); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = SIDE_RING[e.side]; ctx.lineWidth = 1.5 * px; ctx.strokeRect(r.x0, r.y0, w, h);
      ctx.fillStyle = '#2a1f14'; ctx.fillRect(e.x - w * 0.12, r.y1 - h * 0.35, w * 0.24, h * 0.35);
    } else { // wall
      ctx.fillStyle = e.def.indexOf('stone') >= 0 ? '#8d8d92' : '#8a5a2b'; ctx.fillRect(r.x0, r.y0, w, h);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5 * px; ctx.strokeRect(r.x0, r.y0, w, h);
    }
    ctx.globalAlpha = 1;
    if (!e.complete) {
      // construction progress ring + text
      const p = e.required ? e.progress / e.required : 1;
      ctx.strokeStyle = '#222'; ctx.lineWidth = 4 * px; ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(w, h) * 0.45 + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(w, h) * 0.45 + 4, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
      const txt = d.construction.method === 'timed' ? Math.ceil((e.required - e.progress) / sim.tps) + 's' : e.progress + '/' + e.required;
      label(ctx, e.x, e.y + 3 * px, txt, 10 * px, '#fff');
    } else if (e.cat === 'production') {
      const total = Math.max(1, sim.T(d.spawnInterval * ((sim.sides[e.side].passives.spawn_interval_mult) || 1)));
      const p = 1 - e.spawnTimer / total;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3 * px; ctx.beginPath(); ctx.arc(e.x, e.y + 2, w * 0.18, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
      label(ctx, e.x, r.y1 + 9 * px, (e.spawnTimer / sim.tps).toFixed(1) + 's', 8 * px, '#fff');
      if (e.research) { const rp = 1 - e.research.ticksLeft / Math.max(1, e.research.total); bar(ctx, r.x0, r.y0 - 12 * px, w, 3 * px, rp, '#c77dff'); }
      if (Object.keys(e.upgradesDone).length) label(ctx, r.x1 - 3, r.y0 + 6, '★', 9 * px, '#ffe066');
    }
    if (e.cat === 'tower' && (e.bonusHp || e.bonusAttack)) label(ctx, e.x, r.y1 + 9 * px, '+' + e.bonusHp + 'HP +' + e.bonusAttack + 'ATK', 7 * px, '#ffe9a8');
    if (e.hp < e.maxHp || e.cat === 'nexus') bar(ctx, r.x0, r.y0 - 7 * px, w, 3.5 * px, e.hp / e.maxHp, e.hp / e.maxHp > 0.5 ? '#6ee06e' : e.hp / e.maxHp > 0.25 ? '#ffd166' : '#ff5c5c');
  };

  Renderer.prototype.drawUnit = function (sim, e, px) {
    const ctx = this.ctx, col = sideColor(sim, e.side);
    // tiny deterministic visual offset so stacked units stay readable (render-only)
    const ox = ((e.id * 37) % 7 - 3) * 0.6, oy = ((e.id * 53) % 7 - 3) * 0.6;
    const x = e.x + ox, y = e.y + oy, r = e.r;
    ctx.fillStyle = col; ctx.strokeStyle = SIDE_RING[e.side]; ctx.lineWidth = 1.2 * px;
    if (e.def === 'bomb_rat') { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + r * 0.6, y - r * 0.6, r * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.fillRect(x + r * 0.9, y - r * 1.6, 1.2, 1.2);
      if (e.hp < e.maxHp) bar(ctx, x - r, y - r - 3.5 * px, r * 2, 2 * px, e.hp / e.maxHp, '#6ee06e'); return; }
    if (e.def === 'battering_ram') { const f = e.side === 'L' ? 1 : -1; ctx.beginPath(); ctx.rect(x - r * 1.3, y - r * 0.6, r * 2.6, r * 1.2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6b4a2a'; ctx.fillRect(f > 0 ? x + r * 0.6 : x - r * 1.9, y - r * 0.25, r * 1.3, r * 0.5);
      if (e.hp < e.maxHp) bar(ctx, x - r, y - r - 3.5 * px, r * 2, 2 * px, e.hp / e.maxHp, '#6ee06e'); return; }
    if (e.role === 'hostile') { poly(ctx, x, y, r * 1.2, 3, -Math.PI / 2); }
    else if (e.role === 'siege') { poly(ctx, x, y, r * 1.2, 4, 0); }
    else if (e.def === 'swordsman' || e.def.indexOf('golem') >= 0) { ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); }
    else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fill(); ctx.stroke();
    if (e.def === 'giant_rat') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, Math.PI * 2); ctx.fill(); }
    if (e.def === 'swordsman' && e.armor >= 5) { ctx.fillStyle = '#d9e4ff'; ctx.fillRect(x - r * 0.5, y - r * 0.6, r, r * 1.2); }
    if (e.breaching) label(ctx, x, y - r - 4 * px, '⚒', 8 * px, '#ff8f8f');
    if (e.hp < e.maxHp) bar(ctx, x - r, y - r - 3.5 * px, r * 2, 2 * px, e.hp / e.maxHp, '#6ee06e');
  };

  Renderer.prototype.drawChampion = function (sim, e, px) {
    const ctx = this.ctx, col = sideColor(sim, e.side), d = sim.defs.champions.get(e.def);
    if (e.dead) { label(ctx, e.x, e.y, '✝ ' + Math.ceil(e.respawnTicks / sim.tps) + 's', 9 * px, '#ccc'); return; }
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * px;
    star(ctx, e.x, e.y, e.r * 1.35, e.r * 0.6, 5); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = SIDE_RING[e.side]; ctx.lineWidth = 1 * px; ctx.stroke();
    const hm = e.hammer === 'health_hammer' ? 'H' : e.hammer === 'attack_hammer' ? 'A' : '-';
    label(ctx, e.x, e.y - e.r - 7 * px, d.name.replace(/ \(.*\)/, '') + ' [' + hm + ']', 8 * px, '#fff');
    if (e.work) { const t = sim.byId.get(e.work.targetId); if (t) { ctx.strokeStyle = 'rgba(255,224,138,0.6)'; ctx.setLineDash([3 * px, 3 * px]); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.setLineDash([]); } }
    if (e.path && e.path.length) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = px; ctx.beginPath(); ctx.moveTo(e.x, e.y); for (const p of e.path) ctx.lineTo(p.x, p.y); ctx.stroke(); }
    if (e.hp < e.maxHp) bar(ctx, e.x - 10, e.y + e.r + 3 * px, 20, 2.5 * px, e.hp / e.maxHp, '#6ee06e');
  };

  Renderer.prototype.drawFx = function (sim, px) {
    const ctx = this.ctx, now = sim.tickCount;
    // ingest new fx
    if (sim.fx.length) {
      for (const f of sim.fx) {
        if (f.type === 'hit') this.floaters.push({ x: f.x + (Math.random() * 8 - 4), y: f.y - 6, text: '-' + Math.round(f.amount), color: f.src === 'tower' ? '#ffd166' : '#ff6b6b', born: now, life: 20 });
        else if (f.type === 'strike') this.floaters.push({ x: f.x, y: f.y - 14, text: f.text, color: '#bdf7b7', born: now, life: 24 });
        else this.floaters.push(Object.assign({ born: now, life: f.type === 'shot' ? 4 : 12 }, f));
      }
      sim.fx.length = 0;
    }
    this.floaters = this.floaters.filter(f => now - f.born <= f.life && now >= f.born);
    for (const f of this.floaters) {
      const a = 1 - (now - f.born) / (f.life + 1);
      ctx.globalAlpha = Math.max(0, a);
      if (f.type === 'shot') { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.stroke(); }
      else if (f.type === 'death') { ctx.strokeStyle = '#ff9f80'; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.arc(f.x, f.y, (f.r || 6) + (now - f.born) * 0.8, 0, Math.PI * 2); ctx.stroke(); }
      else if (f.type === 'spawn') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = px; ctx.beginPath(); ctx.arc(f.x, f.y, 4 + (now - f.born), 0, Math.PI * 2); ctx.stroke(); }
      else if (f.text) label(ctx, f.x, f.y - (now - f.born) * 0.6, f.text, 8 * px, f.color);
    }
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawPreview = function (sim, pv, px) {
    const ctx = this.ctx;
    if (!pv.rect) return;
    const r = pv.rect;
    ctx.fillStyle = pv.ok ? 'rgba(110,224,110,0.35)' : 'rgba(255,92,92,0.35)';
    ctx.strokeStyle = pv.ok ? '#6ee06e' : '#ff5c5c'; ctx.lineWidth = 2 * px;
    ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); ctx.strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    if (pv.range) circle(ctx, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, pv.range, pv.ok ? '#6ee06e' : '#ff5c5c', 0.6, [6 * px, 4 * px], px);
    label(ctx, (r.x0 + r.x1) / 2, r.y0 - 8 * px, pv.ok ? pv.name : pv.name + ' — ' + pv.reason.replace(/_/g, ' '), 9 * px, pv.ok ? '#d6ffd6' : '#ffd6d6');
  };

  // ------------------------------------------------------------ primitives
  function poly(ctx, x, y, r, n, rot) { ctx.beginPath(); for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); }
  function star(ctx, x, y, R, r, n) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r : R; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); }
  function circle(ctx, x, y, r, color, alpha, dash, px) { ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = 1.5 * px; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  function bar(ctx, x, y, w, h, p, color) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x, y, w, h); ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, p)), h); }
  function label(ctx, x, y, text, size, color) {
    ctx.font = '600 ' + size + 'px system-ui, Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.28; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function arrow(ctx, x0, y0, x1, y1, hs) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.lineTo(x1 - Math.cos(a - 0.5) * hs, y1 - Math.sin(a - 0.5) * hs); ctx.moveTo(x1, y1); ctx.lineTo(x1 - Math.cos(a + 0.5) * hs, y1 - Math.sin(a + 0.5) * hs); ctx.stroke();
  }

  Object.assign(FF, { Renderer, sideColor, FACTION_COLORS });
})(typeof window !== 'undefined' ? window : globalThis);
