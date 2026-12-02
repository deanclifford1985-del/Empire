/*
 * Long Track Racing — Canvas 2D pixel renderer.
 * Draws at a fixed low internal resolution (640x360); CSS scales it up with
 * nearest-neighbor. All track art is generated per pixel at startup, so no
 * external assets are needed and edges stay crisp. Cars are pre-rotated
 * pixel sprites drawn at integer coordinates.
 */
(function (root) {
  'use strict';
  const W = 640, H = 360, K = 1.75, OX = 320, OY = 168;
  const toPx = (x, y) => [OX + x * K, OY + y * K];

  // 3x5 digits for roof numbers
  const DIG = {
    '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'],
    '2': ['###', '..#', '###', '#..', '###'], '3': ['###', '..#', '.##', '..#', '###'],
    '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
    '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '..#', '.#.', '.#.'],
    '8': ['###', '#.#', '###', '#.#', '###'], '9': ['###', '#.#', '###', '..#', '###']
  };
  // 5x7 display font for the logo and infield lettering
  const FONT = {
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
    G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.###.'],
    I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
    K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
  };

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const shade = (c, f) => [Math.min(255, c[0] * f) | 0, Math.min(255, c[1] * f) | 0, Math.min(255, c[2] * f) | 0];
  const css = (c) => 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function drawText(ctx, text, x, y, scale, color, shear) {
    ctx.fillStyle = color;
    let cx = x;
    for (const ch of text) {
      const g = FONT[ch] || FONT[' '];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
        if (g[r][c] === '#') ctx.fillRect(cx + c * scale + Math.floor((6 - r) * (shear || 0)), y + r * scale, scale, scale);
      }
      cx += 6 * scale;
    }
  }

  // ---------------------------------------------------------------- background
  function buildBackground(race) {
    const cfg = race.cfg, tr = race.track, P = race.pit, tc = cfg.track, L = tr.L;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H), px = img.data;
    const lights = [[-150, -80], [150, -80], [-150, 82], [150, 82], [0, -95], [0, 100]].map(([x, y]) => ({ x, y }));
    const inPitZone = (s) => s >= P.sIn || s <= P.sOut;
    const pitWallZone = (s) => (s >= P.sIn + 45) || (s <= P.sOut - 45);
    const asphalt = [44, 45, 51];
    for (let py = 0; py < H; py++) {
      for (let pxl = 0; pxl < W; pxl++) {
        const x = (pxl + 0.5 - OX) / K, y = (py + 0.5 - OY) / K;
        const loc = tr.locate(x, y), off = loc.off, s = loc.s;
        const n = hash2(pxl, py);
        let col;
        const onStraightBottom = Math.abs(x) <= tr.half && y > 0;
        if (off > 18.5) {
          // outside the track: grandstand along the frontstretch, dark grass elsewhere
          if (y > tr.R + 21 && Math.abs(x) < 150) {
            const row = Math.floor((y - tr.R - 21) * K / 3);
            if ((py % 3) === 0) col = [58, 58, 70];
            else { const r = hash2(Math.floor(pxl), row * 7 + py); col = r < 0.35 ? [70, 70, 84] : r < 0.55 ? [200, 60, 60] : r < 0.7 ? [230, 220, 200] : r < 0.82 ? [60, 110, 200] : r < 0.9 ? [240, 200, 60] : [90, 160, 90]; }
          } else if (y < -(tr.R + 22)) {
            col = n < 0.08 ? [70, 72, 80] : [34, 36, 42]; // parking lot beyond the backstretch
            if ((pxl % 9) === 0) col = [60, 62, 68];
          } else {
            const tree = hash2(Math.floor(pxl / 6), Math.floor(py / 6));
            col = tree < 0.25 ? [22, 52, 30] : ((Math.floor(x / 8) & 1) ? [34, 78, 42] : [38, 86, 46]);
          }
        } else if (off > 17) col = (pxl + py) % 2 ? [92, 96, 104] : [60, 64, 72]; // catch fence
        else if (off > 15) col = off > 16.4 ? [168, 168, 162] : [222, 222, 214]; // outside wall
        else if (off >= -2.6) {
          // racing surface
          col = asphalt.slice();
          const g0 = Math.abs(off - 0.2), g1 = Math.abs(off - 5.5), g2 = Math.abs(off - 11);
          if (g0 < 1.4) col = [31, 32, 37];
          else if (g1 < 1.2) col = [37, 38, 43];
          else if (g2 < 1.0) col = [40, 41, 46];
          if (off < -2.0) col = [196, 196, 188]; // inside white line
          if (off > 14.2) col = [36, 37, 42];
          const v = (n - 0.5) * 8; col = [col[0] + v, col[1] + v, col[2] + v];
          // start / finish checkers
          if (Math.abs(x) < 0.7 && y > 0) col = ((pxl + py) & 1) ? [240, 240, 236] : [20, 20, 22];
        } else if (off >= -6.5) {
          col = [70, 71, 77];
          if (tr.isTurn(s) && off > -4.3) col = (Math.floor(s / 3) & 1) ? [206, 38, 46] : [236, 236, 230];
          if (Math.abs(s - P.sCommit) < 0.8 && off > -6) col = [235, 200, 40]; // pit commit line
          if (inPitZone(s) && !pitWallZone(s) && off < -5.8) col = [52, 53, 59];
        } else if (inPitZone(s) && off >= -17.2) {
          if (pitWallZone(s) && off >= -9.6) col = off > -7.3 ? [176, 176, 166] : [128, 128, 120]; // pit wall
          else {
            col = [52, 53, 59];
            if (Math.abs(off + 13.3) < 0.35 && (Math.floor(s / 2) & 1)) col = [96, 96, 92];
            if (Math.abs(x) < 0.5 && y > 0 && off < -9.6) col = [230, 230, 224]; // scoring line on pit road
            const v = (n - 0.5) * 6; col = [col[0] + v, col[1] + v, col[2] + v];
          }
        } else if (onStraightBottom && off >= -25.6 && Math.abs(x) < 72.5) {
          // pit stalls
          col = [62, 64, 70];
          const rel = x - 66, k = rel / tc.stallSpacing, f = k - Math.round(k);
          if (Math.abs(f * tc.stallSpacing) > 4.9) col = [52, 53, 59];
          if (Math.abs(Math.abs(f * tc.stallSpacing) - 4.7) < 0.35 || off < -25.1) col = [214, 214, 206];
        } else if (onStraightBottom && off >= -30 && Math.abs(x) < 74) {
          col = (n < 0.5) ? [104, 104, 98] : [98, 98, 92]; // crew area
        } else {
          // infield grass with mowing stripes
          col = (Math.floor((x + y * 0.3) / 7) & 1) ? [44, 100, 52] : [50, 112, 58];
          if (n < 0.04) col = [36, 84, 44];
        }
        // floodlight lighting with ordered dither
        let b = 0.38;
        for (const l of lights) { const dx = x - l.x, dy = y - l.y; b += 0.34 * Math.exp(-(dx * dx + dy * dy) / (2 * 115 * 115)); }
        b = Math.min(1.08, b);
        const th = BAYER[(py & 3) * 4 + (pxl & 3)] / 16;
        const q = Math.floor(b * 10 + th) / 10;
        const i = (py * W + pxl) * 4;
        px[i] = Math.max(0, Math.min(255, col[0] * q)); px[i + 1] = Math.max(0, Math.min(255, col[1] * q)); px[i + 2] = Math.max(0, Math.min(255, col[2] * q)); px[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // infield lettering
    ctx.globalAlpha = 0.28;
    drawText(ctx, 'LONG TRACK', OX - 60, OY - 30, 2, '#d8f0c8', 1);
    ctx.globalAlpha = 1;
    // tire stacks & stall signs per stall
    race.cars.forEach((c) => {
      const d = race.stallD(c.stall), s = (P.sIn + d) % L;
      const w = tr.pos(s, -27.6), [x, y] = toPx(w.x, w.y);
      const bx = Math.round(x), by = Math.round(y);
      ctx.fillStyle = '#141416'; ctx.fillRect(bx - 7, by - 1, 3, 3); ctx.fillRect(bx - 7, by - 3, 3, 2);
      ctx.fillStyle = '#2a2a2e'; ctx.fillRect(bx - 6, by - 2, 1, 1); ctx.fillRect(bx - 6, by, 1, 1);
      ctx.fillStyle = '#141416'; ctx.fillRect(bx + 5, by - 1, 3, 3);
      ctx.fillStyle = c.colors.body; ctx.fillRect(bx - 2, by + 2, 4, 2);
      ctx.fillStyle = c.colors.stripe; ctx.fillRect(bx - 2, by + 4, 4, 1);
    });
    // light towers
    [[-150, -80], [150, -80], [-150, 82], [150, 82]].forEach(([wx, wy]) => {
      const [x, y] = toPx(wx, wy), bx = Math.round(x), by = Math.round(y);
      ctx.fillStyle = 'rgba(255,250,210,0.10)'; ctx.fillRect(bx - 9, by - 7, 18, 12);
      ctx.fillStyle = '#5a5e66'; ctx.fillRect(bx, by - 2, 1, 10);
      ctx.fillStyle = '#2a2c32'; ctx.fillRect(bx - 4, by - 5, 9, 4);
      ctx.fillStyle = '#fffbe0'; for (let k = 0; k < 4; k++) ctx.fillRect(bx - 3 + k * 2, by - 4, 1, 2);
    });
    // flag stand
    const [fx, fy] = toPx(0, tr.R + 17.6);
    ctx.fillStyle = '#3c3f46'; ctx.fillRect(Math.round(fx) - 4, Math.round(fy), 9, 5);
    ctx.fillStyle = '#c8c8c0'; ctx.fillRect(Math.round(fx) - 4, Math.round(fy), 9, 1);
    return cv;
  }

  // ---------------------------------------------------------------- car sprites
  function baseSprite(colors, braking, kind) {
    const w = 14, h = 8, grid = [];
    const body = hex(colors.body), stripe = hex(colors.stripe), roof = hex(colors.roof || colors.body);
    const dark = [18, 18, 20], glass = [36, 52, 68], edge = shade(body, 0.62);
    for (let y = 0; y < h; y++) { grid.push([]); for (let x = 0; x < w; x++) grid[y].push(null); }
    for (let y = 1; y < 7; y++) for (let x = 0; x < 14; x++) {
      if ((x === 0 || x === 13) && (y === 1 || y === 6)) continue;
      let c = body;
      if (y === 1 || y === 6 || x === 0 || x === 13) c = edge;
      if ((y === 2 || y === 5) && x > 0 && x < 13) c = stripe;
      if (x >= 5 && x <= 9 && y >= 2 && y <= 5) c = roof;
      if ((x === 4 || x === 10) && y >= 2 && y <= 5) c = glass;
      grid[y][x] = c;
    }
    for (const x of [2, 3, 10, 11]) { grid[0][x] = dark; grid[7][x] = dark; }
    grid[2][0] = grid[5][0] = braking ? [255, 40, 40] : [110, 20, 24];
    grid[2][13] = grid[5][13] = [250, 236, 170];
    if (kind === 'pace') { grid[3][7] = grid[4][7] = [255, 190, 0]; grid[3][6] = grid[4][8] = [255, 120, 0]; }
    if (kind === 'tow') { for (let y = 1; y < 7; y++) { grid[y][2] = [70, 70, 70]; grid[y][3] = [70, 70, 70]; } grid[3][8] = grid[4][8] = [255, 160, 0]; }
    return grid;
  }
  function rotateSprites(grid, n) {
    const out = [], S = 18, h = grid.length, w = grid[0].length;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const dx = i + 0.5 - S / 2, dy = j + 0.5 - S / 2;
        const sx = Math.floor(dx * ca + dy * sa + w / 2), sy = Math.floor(-dx * sa + dy * ca + h / 2);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const c = grid[sy][sx]; if (!c) continue;
        const o = (j * S + i) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      out.push(cv);
    }
    return out;
  }

  // ---------------------------------------------------------------- renderer
  function create(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const N = 48;
    let race = null, bg = null, sprites = {}, special = {};
    function setRace(r) {
      race = r;
      bg = buildBackground(r);
      sprites = {};
      r.cars.forEach((c) => { sprites[c.id] = [rotateSprites(baseSprite(c.colors, false), N), rotateSprites(baseSprite(c.colors, true), N)]; });
      special.pace = rotateSprites(baseSprite({ body: '#f4f4f0', stripe: '#e0b000', roof: '#f4f4f0' }, false, 'pace'), N);
      special.tow = rotateSprites(baseSprite({ body: '#f0c020', stripe: '#303030', roof: '#f0c020' }, false, 'tow'), N);
    }
    const angIdx = (a) => ((Math.round(a / (Math.PI * 2) * N) % N) + N) % N;
    function lerpWorld(c, alpha) {
      const a = c.prevWorld || c.world, b = c.world;
      if (!a || Math.hypot(b.x - a.x, b.y - a.y) > 25) return b;
      let da = b.a - a.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, a: a.a + da * alpha };
    }
    function drawDigits(str, cx, cy, color) {
      const wpx = str.length * 4 - 1, x0 = Math.round(cx - wpx / 2), y0 = Math.round(cy - 2.5);
      ctx.fillStyle = 'rgba(10,10,12,0.85)';
      ctx.fillRect(x0 - 1, y0 - 1, wpx + 2, 7);
      ctx.fillStyle = color;
      for (let k = 0; k < str.length; k++) {
        const g = DIG[str[k]]; if (!g) continue;
        for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r][q] === '#') ctx.fillRect(x0 + k * 4 + q, y0 + r, 1, 1);
      }
    }
    function person(x, y, shirt) {
      ctx.fillStyle = '#e8c4a0'; ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = shirt; ctx.fillRect(x, y + 1, 1, 2);
    }
    function drawCrew(c, now) {
      const tr = race.track, P = race.pit, L = tr.L;
      const s = (P.sIn + race.stallD(c.stall)) % L;
      const wall = tr.pos(s, -27), box = tr.pos(s, race.cfg.track.stallOffset);
      const [wx, wy] = toPx(wall.x, wall.y), [bx, by] = toPx(box.x, box.y);
      const shirt = c.colors.stripe === '#1a1a1a' || c.colors.stripe === '#2b2b2b' ? c.colors.body : c.colors.stripe;
      const p = c.pit;
      if (p && (p.state === 'service' || p.state === 'stall')) {
        const el = p.state === 'service' ? race.t - p.tArrive : 0;
        const dur = p.state === 'service' ? p.service : 1;
        const spots = [[-6, -6], [6, -6], [-6, 4], [6, 4], [-9, 0]];
        const n = p.state === 'service' ? (p.plan.tires === 4 ? 5 : p.plan.tires === 2 ? 3 : 2) : 5;
        for (let k = 0; k < n; k++) {
          let [ox, oy] = spots[k];
          if (p.state === 'service' && k < 4 && p.plan.tires === 4 && el / dur > 0.5) oy = oy < 0 ? 4 : -6; // swap sides halfway
          const bob = p.state === 'service' ? Math.round(Math.sin(now * 14 + k * 1.7)) : 0;
          const run = p.state === 'service' ? Math.min(1, el / 1.0) : 1;
          const x = Math.round(wx + (bx + ox - wx) * run), y = Math.round(wy + 2 + (by + oy - wy - 2) * run) + bob;
          person(x, y, shirt);
        }
        if (p.state === 'service' && p.plan.fuelAdd > 0 && el < p.plan.fuelAdd / race.cfg.pit.fuelRate * race.cars[0].st.crewMul + 1) {
          ctx.fillStyle = '#d8c040'; ctx.fillRect(Math.round(bx - 10), Math.round(by - 1), 2, 2);
        }
      } else {
        person(Math.round(wx - 2), Math.round(wy + 1), shirt);
        person(Math.round(wx + 2), Math.round(wy + 1), shirt);
      }
    }
    function drawFlag(now) {
      const tr = race.track, [fx0, fy0] = toPx(0, tr.R + 17.6), fx = Math.round(fx0), fy = Math.round(fy0);
      let kind = race.phase === 'caution' ? 'yellow' : race.phase === 'start' ? 'none' : 'green';
      if (race.checkered) kind = 'checkered';
      else if (race.leaderLaps === race.cfg.race.laps - 1 && race.phase === 'green') kind = 'white';
      if (kind === 'none') return;
      const big = kind === 'checkered';
      const fw = big ? 22 : 9, fh = big ? 13 : 6;
      ctx.fillStyle = '#d0d0d0'; ctx.fillRect(fx, fy - fh - 6, 1, fh + 6);
      for (let i = 0; i < fw; i++) {
        const wave = Math.round(Math.sin(now * 9 - i * 0.6) * (big ? 1.6 : 0.8));
        for (let j = 0; j < fh; j++) {
          let col;
          if (kind === 'checkered') col = ((Math.floor(i / 3) + Math.floor(j / 3)) & 1) ? '#f4f4f0' : '#111114';
          else col = kind === 'yellow' ? '#ffd21a' : kind === 'white' ? '#f4f4f0' : '#22c04a';
          ctx.fillStyle = col; ctx.fillRect(fx + 1 + i, fy - fh - 6 + j + wave, 1, 1);
        }
      }
    }
    function draw(alpha, now) {
      if (!race) return;
      ctx.drawImage(bg, 0, 0);
      const P = race.pit;
      for (const c of race.cars) drawCrew(c, now);
      const items = race.cars.map((c) => ({ c, w: lerpWorld(c, alpha) }));
      items.sort((a, b) => a.w.y - b.w.y);
      // pace car / tow trucks
      const pc = race.paceCarWorld();
      if (pc) { const [x, y] = toPx(pc.x, pc.y); const sp = special.pace[angIdx(pc.a)]; ctx.drawImage(sp, Math.round(x) - 9, Math.round(y) - 9);
        if (Math.floor(now * 6) & 1) { ctx.fillStyle = '#ffb000'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); } }
      for (const { c, w } of items) {
        if (c.mode === 'tow') {
          const tw = race.track.pos(((c.prog % race.L) + race.L) % race.L + 9, -1.3 * race.cfg.track.laneSpacing);
          const [x, y] = toPx(tw.x, tw.y); ctx.drawImage(special.tow[angIdx(Math.atan2(tw.hy, tw.hx))], Math.round(x) - 9, Math.round(y) - 9);
          if (Math.floor(now * 5) & 1) { ctx.fillStyle = '#ff9a00'; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 1); }
        }
      }
      for (const { c, w } of items) {
        const [x, y] = toPx(w.x, w.y);
        const set = sprites[c.id][c.braking || (c.mode === 'pit' && c.pit && c.pit.state === 'entry') ? 1 : 0];
        ctx.drawImage(set[angIdx(w.a)], Math.round(x) - 9, Math.round(y) - 9);
        if (c.spin > 0) {
          ctx.fillStyle = 'rgba(200,200,200,0.55)';
          for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(x + Math.sin(now * 7 + k * 2) * 6), Math.round(y + Math.cos(now * 5 + k) * 5), 3, 3);
        }
      }
      for (const { c, w } of items) {
        const [x, y] = toPx(w.x, w.y);
        drawDigits(c.num, x, y, c.colors.num);
      }
      // player marker
      const me = items.find((o) => o.c.isPlayer);
      if (me) {
        const [x, y] = toPx(me.w.x, me.w.y), bob = Math.round(Math.sin(now * 5) * 1);
        const mx = Math.round(x), my = Math.round(y) - 12 + bob;
        ctx.fillStyle = '#101010'; ctx.fillRect(mx - 4, my - 1, 9, 2); ctx.fillRect(mx - 3, my + 1, 7, 2); ctx.fillRect(mx - 1, my + 3, 3, 2);
        ctx.fillStyle = '#ffe14a'; ctx.fillRect(mx - 3, my, 7, 1); ctx.fillRect(mx - 2, my + 1, 5, 1); ctx.fillRect(mx - 1, my + 2, 3, 1); ctx.fillRect(mx, my + 3, 1, 1);
      }
      drawFlag(now);
      // caution tint on the wall lights
      if (race.phase === 'caution' && (Math.floor(now * 2) & 1)) {
        ctx.fillStyle = 'rgba(255,210,30,0.85)';
        [[-150, -80], [150, -80], [-150, 82], [150, 82]].forEach(([wx, wy]) => { const [x, y] = toPx(wx, wy); ctx.fillRect(Math.round(x) - 1, Math.round(y) + 8, 3, 2); });
      }
    }
    return { setRace, draw, W, H };
  }

  function drawLogo(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // shadow, then face; the 5x7 face is original lettering for this game
    drawText(ctx, 'LONG TRACK', 6, 4, 2, '#5a0d12', 1);
    drawText(ctx, 'LONG TRACK', 4, 2, 2, '#efe3c4', 1);
    drawText(ctx, 'RACING', 30, 22, 2, '#5a0d12', 1);
    drawText(ctx, 'RACING', 28, 20, 2, '#e0303c', 1);
    ctx.fillStyle = '#e0303c'; ctx.fillRect(4, 36, 120, 1);
    for (let i = 0; i < 20; i++) { ctx.fillStyle = (i & 1) ? '#efe3c4' : '#111114'; ctx.fillRect(4 + i * 6, 38, 6, 2); }
  }

  root.LTRRender = { create, drawLogo, W, H, toPx, K, OX, OY };
})(typeof self !== 'undefined' ? self : this);
