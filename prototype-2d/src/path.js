/* Forge & Fire — seeded RNG, map geometry, grid, flow fields and A*.
 * Pure rules code: no DOM, no Canvas. */
(function (root) {
  'use strict';
  const FF = (root.FF = root.FF || {});

  // ---------------------------------------------------------------- RNG
  // mulberry32: small, fast, deterministic across browsers and Node.
  function makeRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    const rng = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
    rng.range = (lo, hi) => lo + rng() * (hi - lo);
    return rng;
  }
  function seedFrom(str) { // string/number -> uint32
    const s = String(str);
    if (/^\d+$/.test(s)) return (Number(s) >>> 0);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }

  // ------------------------------------------------------------ geometry
  // Left platform [0,W]x[0,H]; right platform [D, D+W]x[0,H]; bridge joins them
  // along the centre line. Default Nexus spots are platform centres, D apart.
  function makeGeometry(m) {
    const W = m.platformWidth, H = m.platformHeight, D = m.nexusDistance, bw = m.bridgeWidth;
    const g = {
      W, H, D, worldW: D + W, worldH: H,
      platforms: {
        L: { x0: 0, y0: 0, x1: W, y1: H },
        R: { x0: D, y0: 0, x1: D + W, y1: H }
      },
      bridge: { x0: W, y0: H / 2 - bw / 2, x1: D, y1: H / 2 + bw / 2 },
      nexusDefault: { L: { x: W / 2, y: H / 2 }, R: { x: D + W / 2, y: H / 2 } }
    };
    g.bridgeLength = D - W;
    return g;
  }
  function inRect(r, x, y) { return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }
  function rectInside(outer, r) { return r.x0 >= outer.x0 && r.x1 <= outer.x1 && r.y0 >= outer.y0 && r.y1 <= outer.y1; }
  function rectsOverlap(a, b) { return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; }
  function distToRect(r, x, y) {
    const dx = Math.max(r.x0 - x, 0, x - r.x1), dy = Math.max(r.y0 - y, 0, y - r.y1);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function closestOnRect(r, x, y) { return { x: Math.min(Math.max(x, r.x0), r.x1), y: Math.min(Math.max(y, r.y0), r.y1) }; }

  // ---------------------------------------------------------------- grid
  const INF = 1e9;
  const DIRS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [-1, 1, 14], [1, -1, 14], [-1, -1, 14]];

  function Grid(geom, cs) {
    this.geom = geom; this.cs = cs;
    this.cols = Math.ceil(geom.worldW / cs); this.rows = Math.ceil(geom.worldH / cs);
    const n = this.n = this.cols * this.rows;
    this.terrain = new Uint8Array(n);   // 1 walkable
    this.region = new Int8Array(n);     // 0=L platform 1=R platform 2=bridge -1 chasm
    this.occ = new Int32Array(n);       // structure id occupying the cell (0 = none)
    this.wallSide = new Uint8Array(n);  // 1/2 if occupant is a wall owned by L/R
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const i = r * this.cols + c, x = (c + 0.5) * cs, y = (r + 0.5) * cs;
      let reg = -1;
      if (inRect(geom.platforms.L, x, y)) reg = 0;
      else if (inRect(geom.platforms.R, x, y)) reg = 1;
      else if (inRect(geom.bridge, x, y)) reg = 2;
      this.region[i] = reg; this.terrain[i] = reg >= 0 ? 1 : 0;
    }
  }
  Grid.prototype.idx = function (x, y) {
    const c = Math.floor(x / this.cs), r = Math.floor(y / this.cs);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  };
  Grid.prototype.cx = function (i) { return ((i % this.cols) + 0.5) * this.cs; };
  Grid.prototype.cy = function (i) { return (Math.floor(i / this.cols) + 0.5) * this.cs; };
  Grid.prototype.walkable = function (x, y) { const i = this.idx(x, y); return i >= 0 && this.terrain[i] === 1; };
  Grid.prototype.free = function (x, y, mode) { return passable(this, this.idx(x, y), mode || 0); };
  // Cells whose centres lie inside rect r.
  Grid.prototype.cellsInRect = function (r) {
    const out = [], cs = this.cs;
    const c0 = Math.max(0, Math.ceil(r.x0 / cs - 0.5)), c1 = Math.min(this.cols - 1, Math.floor(r.x1 / cs - 0.5));
    const r0 = Math.max(0, Math.ceil(r.y0 / cs - 0.5)), r1 = Math.min(this.rows - 1, Math.floor(r.y1 / cs - 0.5));
    for (let rr = r0; rr <= r1; rr++) for (let c = c0; c <= c1; c++) {
      const x = (c + 0.5) * cs, y = (rr + 0.5) * cs;
      if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) out.push(rr * this.cols + c);
    }
    return out;
  };
  Grid.prototype.setOccupancy = function (structures) {
    this.occ.fill(0); this.wallSide.fill(0);
    for (const s of structures) {
      for (const i of this.cellsInRect(s.rect)) { this.occ[i] = s.id; if (s.isWall) this.wallSide[i] = s.side === 'L' ? 1 : 2; }
    }
  };

  // Passability mode (integer): bits 0-1 = friendly side code (1=L, 2=R; friendly walls act as gates),
  // bit 2 = breach (non-friendly walls passable at extra cost). Non-wall structures always block.
  function modeFor(friendly, breach) { return (friendly === 'L' ? 1 : friendly === 'R' ? 2 : 0) | (breach ? 4 : 0); }
  const MODE_ALL_WALLS = 4; // every wall passable (used for "no sealed pocket" validation)
  function passable(grid, i, mode) {
    if (i < 0 || grid.terrain[i] !== 1) return false;
    if (grid.occ[i] === 0) return true;
    const ws = grid.wallSide[i]; if (!ws) return false;
    if ((mode & 3) === ws) return true;
    return (mode & 4) !== 0;
  }
  function isEnemyWall(grid, i, mode) { const ws = grid.wallSide[i]; return ws !== 0 && (mode & 3) !== ws; }

  // Minimal binary heap keyed by numeric priority.
  function Heap() { this.k = []; this.v = []; }
  Heap.prototype.push = function (key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] < k[i] || (k[p] === k[i] && v[p] <= v[i])) break;
      [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; }
  };
  Heap.prototype.pop = function () {
    const k = this.k, v = this.v; const top = v[0], tk = k[0]; const lk = k.pop(), lv = v.pop();
    if (k.length) { k[0] = lk; v[0] = lv; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < k.length && (k[l] < k[m] || (k[l] === k[m] && v[l] < v[m]))) m = l;
        if (r < k.length && (k[r] < k[m] || (k[r] === k[m] && v[r] < v[m]))) m = r;
        if (m === i) break; [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m; } }
    this.lastKey = tk; return top;
  };
  Heap.prototype.size = function () { return this.k.length; };

  function canStep(grid, i, dc, dr, mode) {
    const c = i % grid.cols, r = (i - c) / grid.cols, nc = c + dc, nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) return -1;
    const ni = nr * grid.cols + nc;
    if (!passable(grid, ni, mode)) return -1;
    if (dc !== 0 && dr !== 0) { // no corner cutting
      if (!passable(grid, r * grid.cols + nc, mode) || !passable(grid, nr * grid.cols + c, mode)) return -1;
    }
    return ni;
  }

  // Dijkstra distance field from goal cells. Integer costs (10 orth / 14 diag).
  function flowField(grid, goals, mode, wallCellCost) {
    const dist = new Int32Array(grid.n).fill(INF);
    const h = new Heap();
    for (const g of goals) if (passable(grid, g, mode)) { dist[g] = 0; h.push(0, g); }
    const wallExtra = Math.round((wallCellCost || 30) * 10);
    while (h.size()) {
      const i = h.pop(); const d = h.lastKey;
      if (d > dist[i]) continue;
      for (const [dc, dr, cost] of DIRS) {
        const ni = canStep(grid, i, dc, dr, mode); if (ni < 0) continue;
        // moving from ni -> i; cost of entering i is what a unit pays. Use symmetric cost on wall endpoints.
        const nd = d + cost + (isEnemyWall(grid, ni, mode) ? wallExtra : 0);
        if (nd < dist[ni]) { dist[ni] = nd; h.push(nd, ni); }
      }
    }
    return dist;
  }
  // Best next cell following a field (deterministic tie-break by DIRS order).
  function nextCell(grid, field, i, mode) {
    let best = -1, bd = field[i];
    for (const [dc, dr] of DIRS) {
      const ni = canStep(grid, i, dc, dr, mode); if (ni < 0) continue;
      if (field[ni] < bd) { bd = field[ni]; best = ni; }
    }
    return best;
  }

  // A* for champions. goalFn(i) -> true when cell satisfies; h(i) heuristic.
  // Side-relative cell rank used for tie-breaks so mirrored sides make mirrored choices.
  function relIndex(grid, i, mirrored) { if (!mirrored) return i; const c = i % grid.cols; return i - c + (grid.cols - 1 - c); }
  function astar(grid, startIdx, goalFn, hx, hy, mode, maxNodes) {
    if (startIdx < 0) return null;
    maxNodes = maxNodes || grid.n;
    const mirrored = (mode & 3) === 2;
    const g = new Int32Array(grid.n).fill(INF), came = new Int32Array(grid.n).fill(-1);
    const h = new Heap(); const cs = grid.cs;
    const heur = (i) => Math.round(Math.hypot(grid.cx(i) - hx, grid.cy(i) - hy) / cs * 10) + relIndex(grid, i, mirrored) / (grid.n + 1);
    g[startIdx] = 0; h.push(heur(startIdx), startIdx);
    let expanded = 0;
    const closed = new Uint8Array(grid.n);
    while (h.size()) {
      const i = h.pop();
      if (closed[i]) continue; closed[i] = 1;
      if (goalFn(i)) {
        const path = []; let c = i; while (c !== -1) { path.push(c); c = came[c]; } path.reverse(); return path;
      }
      if (++expanded > maxNodes) break;
      for (const [dc, dr, cost] of DIRS) {
        const ni = canStep(grid, i, dc, dr, mode); if (ni < 0) continue;
        const ng = g[i] + cost;
        if (ng < g[ni]) { g[ni] = ng; came[ni] = i; h.push(ng + heur(ni), ni); }
      }
    }
    return null;
  }

  // Connected component flood (for "no sealed pockets" placement validation).
  function floodCount(grid, start, mode) {
    if (!passable(grid, start, mode)) return { count: 0, seen: new Uint8Array(grid.n) };
    const seen = new Uint8Array(grid.n); const q = [start]; seen[start] = 1; let count = 0;
    while (q.length) {
      const i = q.pop(); count++;
      for (let d = 0; d < 4; d++) {
        const [dc, dr] = DIRS[d]; const ni = canStep(grid, i, dc, dr, mode);
        if (ni >= 0 && !seen[ni]) { seen[ni] = 1; q.push(ni); }
      }
    }
    return { count, seen };
  }

  Object.assign(FF, {
    makeRng, seedFrom, makeGeometry, inRect, rectInside, rectsOverlap, distToRect, closestOnRect,
    Grid, INF, DIRS, relIndex, modeFor, MODE_ALL_WALLS, passable, isEnemyWall, flowField, nextCell, astar, floodCount
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = FF;
})(typeof window !== 'undefined' ? window : globalThis);
