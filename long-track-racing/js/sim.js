/*
 * Long Track Racing — race simulation.
 *
 * Pure, deterministic and DOM-free. Every playback speed calls race.step()
 * with the same fixed dt, so 1x, 4x and fast-forward produce identical races.
 * Runs in the browser (window.LTRSim) and in Node (require) for balance tests.
 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.LTRSim = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- utils
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed() {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < arguments.length; i++) {
      const s = String(arguments[i]);
      for (let j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619); }
      h ^= 0x2f; h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- track
  // s = distance along lane 0 measured from the scoring line (middle of the
  // bottom straight), increasing counter-clockwise on screen.
  function makeTrack(tc) {
    const S = tc.straight, R = tc.radius, half = S / 2, arc = Math.PI * R;
    const L = 2 * S + 2 * arc;
    const t1s = half, t1e = half + arc, t3s = half + arc + S, t3e = half + 2 * arc + S;
    function isTurn(s) { return (s >= t1s && s < t1e) || (s >= t3s && s < t3e); }
    function distToNextTurn(s) {
      if (isTurn(s)) return 0;
      if (s < t1s) return t1s - s;
      if (s < t3s) return t3s - s;
      return L - s + t1s;
    }
    // Position of a point at progress s with lateral offset off (meters, + = outward)
    function pos(s, off) {
      s = mod(s, L);
      const r = R + off;
      if (s < t1s) return { x: s, y: r, hx: 1, hy: 0 };
      if (s < t1e) { const p = (s - t1s) / R; return { x: half + r * Math.sin(p), y: r * Math.cos(p), hx: Math.cos(p), hy: -Math.sin(p) }; }
      if (s < t3s) { const u = s - t1e; return { x: half - u, y: -r, hx: -1, hy: 0 }; }
      if (s < t3e) { const p = (s - t3s) / R; return { x: -half - r * Math.sin(p), y: -r * Math.cos(p), hx: -Math.cos(p), hy: Math.sin(p) }; }
      const u = s - t3e; return { x: -half + u, y: r, hx: 1, hy: 0 };
    }
    // Inverse: world point -> {s, off}
    function locate(x, y) {
      if (Math.abs(x) <= half) {
        if (y >= 0) return { s: x >= 0 ? x : L + x, off: y - R };
        return { s: t1e + (half - x), off: -y - R };
      }
      if (x > half) { const dx = x - half; const p = Math.atan2(dx, y); return { s: t1s + p * R, off: Math.hypot(dx, y) - R }; }
      const dx = x + half; const p = Math.atan2(-dx, -y); return { s: t3s + p * R, off: Math.hypot(dx, y) - R };
    }
    function turnName(s) { s = mod(s, L); if (s >= t1s && s < t1s + arc / 2) return 1; if (s >= t1s && s < t1e) return 2; if (s >= t3s && s < t3s + arc / 2) return 3; if (s >= t3s && s < t3e) return 4; return s < t1s || s >= t3e ? 'the frontstretch' : 'the backstretch'; }
    return { L, S, R, half, arc, t1s, t1e, t3s, t3e, isTurn, distToNextTurn, pos, locate, turnName };
  }

  const PACES = ['PUSH', 'BALANCED', 'SAVE'];

  // ---------------------------------------------------------------- race
  class Race {
    constructor(cfg, opts) {
      opts = opts || {};
      this.cfg = cfg;
      this.seed = (opts.seed >>> 0) || 1;
      this.hooks = opts.hooks || {};
      this.dt = cfg.race.dt;
      this.track = makeTrack(cfg.track);
      this.L = this.track.L;
      const tc = cfg.track, L = this.L;
      const D = (L - tc.pitIn) + tc.pitOut;
      this.pit = {
        sIn: tc.pitIn, sOut: tc.pitOut, D,
        sCommit: tc.pitIn - tc.pitCommitBefore,
        sDecide: tc.pitIn - tc.pitDecideBefore,
        transit: cfg.pit.transitTime,
        vMerge: 2 * D / cfg.pit.transitTime
      };
      this.items = {};
      cfg.items.forEach((it) => { this.items[it.id] = it; });
      this.t = 0; this.steps = 0;
      this.phase = 'start';
      this.caution = null; this.cautionCount = 0; this.cautionIdx = 0;
      this.checkered = null; this.done = false; this.blocked = null;
      this.leaderLaps = -1; this.greenT = null;
      this.lapOrder = [];
      this.events = [];
      this.classified = [];
      this.closingWarned = false;
      this.order = [];
      this.lineLeader = null;
      this._buildCautions();
      this._buildCars();
      this._updateOrder();
      for (const c of this.cars) { c.world = this._world(c); c.prevWorld = c.world; }
    }

    // ------------------------------------------------------------ setup
    _buildCautions() {
      const c = this.cfg.caution, rng = mulberry32(hashSeed(this.seed, 'caution'));
      this.cautionSchedule = [];
      let last = -1e9;
      for (let lap = c.firstLap; lap <= c.lastLap; lap++) {
        if (lap - last < c.minGreenLaps) continue;
        if (rng() < c.perLapChance) {
          this.cautionSchedule.push({
            lap: lap + rng(),
            laps: c.minLaps + Math.floor(rng() * (c.maxLaps - c.minLaps + 1)),
            kind: rng() < c.spinChance ? 'spin' : 'debris',
            pick: rng(),
            turn: 1 + Math.floor(rng() * 4)
          });
          last = lap;
        }
      }
    }

    _makeCar(id, def, isPlayer, profileId, mult) {
      const levels = {};
      this.cfg.items.forEach((it) => { levels[it.id] = 0; });
      const c = {
        id, isPlayer, num: def.num, name: def.name, short: def.short,
        colors: { body: def.body, stripe: def.stripe, roof: def.roof, num: def.numColor },
        profileId, profile: profileId ? this.cfg.ai.profiles[profileId] : null, mult,
        levels, purchases: [], st: null,
        prog: 0, v: 0, lane: 0, lat: 0, mode: 'track', pace: 'BALANCED',
        fuel: 0, wear: 0, laps: -1, pos: 0, grid: 0, stall: 0,
        pitReq: false, pitCommitted: false, pit: null,
        stuck: 0, laneCd: 0, spin: 0, oof: false, braking: false, draft: 0,
        finished: false, finishPos: null, finishT: null, finishSeq: 0,
        lapStartT: null, lastLap: null, lapTimes: [], crossT: {},
        flagsEarned: 0, banked: 0, spendable: 0, flagsSpent: 0, lapsFirst: 0, lastCross: null, lastTransfer: 0,
        pitStops: 0, pitRoadTime: 0, stops: [], stintLaps: 0, cautionPitId: -1,
        hotExitEnd: -1, hotExitPending: false, freshRubber: 0, lowFuelWarned: false,
        towLoss: 0, oofCount: 0, offers: null, world: null, prevWorld: null,
        // Crew Cards (only the player is offered them)
        cards: { speed: 0, traction: 0, fuel: 0, durability: 0, pitCrew: 0, rhythm: 0 },
        cardInterval: this.cfg.cards.interval, cardMilestone: 0, nextCardLap: this.cfg.cards.interval,
        cardPending: null, cardOffers: 0, cardLog: []
      };
      this._recomputeStats(c);
      c.fuel = c.st.cap;
      return c;
    }

    _buildCars() {
      const cfg = this.cfg, rng = mulberry32(hashSeed(this.seed, 'cars'));
      const one = { top: 1, corner: 1, accel: 1, burn: 1, wear: 1 };
      const player = this._makeCar(0, cfg.player, true, null, one);
      const rivals = cfg.rivals.slice(0, cfg.race.rivals).map((r, i) => {
        const sp = cfg.ai.statSpread, b = cfg.ai.statBias, m = {};
        for (const k of ['top', 'corner', 'accel', 'burn', 'wear']) m[k] = 1 + (b[k] || 0) + (rng() * 2 - 1) * sp[k];
        return this._makeCar(i + 1, r, false, r.profile, m);
      });
      const ranked = rivals.map((c) => ({ c, k: (c.mult.corner - 1) * 0.6 + (c.mult.top - 1) * 0.4 + (rng() - 0.5) * 0.008 }))
        .sort((a, b) => b.k - a.k).map((o) => o.c);
      const gs = cfg.race.playerGridSlot;
      const slot = gs[0] + Math.floor(rng() * (gs[1] - gs[0] + 1));
      ranked.splice(slot - 1, 0, player);
      ranked.forEach((c, i) => {
        c.grid = i + 1; c.stall = i;
        c.lane = i % 2; c.lat = c.lane;
        c.prog = -(30 + Math.floor(i / 2) * cfg.race.gridSpacing);
        c.v = cfg.race.startPaceSpeed;
      });
      this.cars = [player].concat(rivals);
      this.player = player;
    }

    _recomputeStats(c) {
      const b = this.cfg.car, m = c.mult, lv = c.levels, it = this.items;
      const cd = c.cards, ce = this.cfg.cards.effects;
      c.st = {
        top: b.topSpeed * m.top * (1 + it.straightGear.value * lv.straightGear + ce.speed * cd.speed),
        corner: b.cornerSpeed * m.corner * (1 + it.cornering.value * lv.cornering + ce.traction * cd.traction),
        accel: b.accel * m.accel * (1 + it.shortGear.value * lv.shortGear),
        brake: b.brake,
        cap: b.fuelCapacity + it.fuelCell.value * lv.fuelCell,
        burn: b.fuelPerLap * m.burn * Math.pow(1 - it.fuelMap.value, lv.fuelMap) * Math.pow(1 - ce.fuel, cd.fuel),
        wear: b.tireWearPerLap * m.wear * Math.pow(1 - it.endurance.value.wear, lv.endurance) * Math.pow(1 - ce.durability.wear, cd.durability),
        cliff: b.tireCliff + it.endurance.value.cliff * lv.endurance + ce.durability.cliff * cd.durability,
        crewMul: Math.pow(1 - it.crewDrills.value, lv.crewDrills),
        crewSave: ce.pitCrew * cd.pitCrew
      };
      c.relics = {};
      this.cfg.items.forEach((x) => { if (x.kind === 'relic' && lv[x.id] > 0) c.relics[x.id] = true; });
    }

    stallD(i) {
      const x = 66 - this.cfg.track.stallSpacing * i;
      return (this.L - this.pit.sIn) + x;
    }

    // ------------------------------------------------------------ car model
    grip(c, wear) {
      const b = this.cfg.car, w = wear == null ? c.wear : wear;
      const g = 1 - b.gripLinear * w - b.gripCliffK * Math.pow(Math.max(0, w - c.st.cliff), b.gripCliffExp);
      return Math.max(b.minGrip, g);
    }

    hotExitLeft(c) { return Math.max(0, c.hotExitEnd - this.t); }

    _dyn(c) {
      const pm = this.cfg.pace[c.pace], g = this.grip(c), it = this.items;
      let top = c.st.top * pm.top, corner = c.st.corner * pm.corner * g, accel = c.st.accel * pm.accel * (0.7 + 0.3 * g);
      if (c.hotExitEnd > this.t) { top *= 1 + it.hotExit.value.top; accel *= 1 + it.hotExit.value.accel; }
      if (c.relics.freshRubber && c.freshRubber > 0 && this.phase === 'green') accel *= 1 + it.freshRubber.value.accel;
      if (c.relics.cleanAir && c.pos === 1) corner *= 1 + it.cleanAir.value;
      return { top, corner, accel, brake: c.st.brake, grip: g };
    }

    burnPerLap(c, pace) { return c.st.burn * this.cfg.pace[pace || c.pace].fuel; }
    fuelRange(c, pace) { return c.fuel / this.burnPerLap(c, pace); }

    lapsToGo(c) {
      if (this.checkered) return c.finished ? 0 : 1;
      const leader = this.order[0] || c;
      let n = this.cfg.race.laps - Math.max(this.leaderLaps, 0);
      if (c !== leader && mod(c.prog, this.L) > mod(leader.prog, this.L)) n += 1;
      return Math.max(0, n);
    }

    // Every stop is a full tank (to current capacity) and four tires. Crew time is
    // quoted from the tank size, not the fuel on arrival, so a stock stop is always
    // 13 s transit + 12 s service = 25 s whatever the car's condition.
    serviceTime(c, st) {
      st = st || c.st;
      const p = this.cfg.pit;
      const stock = p.setupTime + Math.max(p.tireTime[4], st.cap / p.fuelRate);
      return Math.max(p.minService, stock * st.crewMul - st.crewSave);
    }

    serviceBreakdown(c) {
      const p = this.cfg.pit;
      const fuelTime = c.st.cap / p.fuelRate, tireTime = p.tireTime[4];
      const stock = p.setupTime + Math.max(tireTime, fuelTime);
      const service = this.serviceTime(c);
      const pt = c.pit;
      const Tin = pt ? pt.Tin : p.transitTime * this.stallD(c.stall) / this.pit.D;
      const Tout = p.transitTime - Tin;
      return { tireTime, fuelTime, stockService: stock, service, crewSaving: stock - service,
        entrySpent: Tin, exitTransit: Tout, transit: p.transitTime, total: Tin + service + Tout };
    }

    // ------------------------------------------------------------ events
    _event(type, text, extra) {
      const e = Object.assign({ t: this.t, type, text, lap: this.leaderLaps }, extra || {});
      this.events.push(e);
      if (this.hooks.onEvent) this.hooks.onEvent(this, e);
      return e;
    }

    // ------------------------------------------------------------ order
    _orderKey(c) {
      if (c.finished) return c.laps * this.L + (this.L - 1) - c.finishSeq * 0.001;
      return c.prog;
    }
    _updateOrder() {
      const o = this.cars.slice().sort((a, b) => (this._orderKey(b) - this._orderKey(a)) || (a.id - b.id));
      o.forEach((c, i) => { c.pos = i + 1; });
      this.order = o;
    }

    _isGhost(c) { return c.finished || c.spin > 0 || c.oof || c.mode !== 'track' || c.lat < -0.6; }

    // ------------------------------------------------------------ cautions
    _checkCautionStart() {
      if (this.phase !== 'green' || this.checkered || this.cautionIdx >= this.cautionSchedule.length) return;
      const sc = this.cautionSchedule[this.cautionIdx];
      const leader = this.order[0];
      if (leader.prog / this.L < sc.lap) return;
      this.cautionIdx++;
      this.cautionCount++;
      let reason = 'Debris in turn ' + sc.turn;
      if (sc.kind === 'spin') {
        const pool = this.cars.filter((c) => !c.isPlayer && !this._isGhost(c));
        if (pool.length) {
          const v = pool[Math.floor(sc.pick * pool.length)];
          v.spin = 3.0; v.wear += 6; v.lane = 0;
          reason = '#' + v.num + ' ' + v.short + ' spins in ' + (typeof this.track.turnName(v.prog) === 'number' ? 'turn ' + this.track.turnName(v.prog) : this.track.turnName(v.prog));
        }
      }
      this.phase = 'caution';
      this.caution = { id: this.cautionCount, lapsLeft: sc.laps, laps: sc.laps, reason, startT: this.t, startLap: this.leaderLaps };
      this._event('caution', 'CAUTION — ' + reason + '. ' + sc.laps + ' laps under yellow.', { interrupt: true, decision: true });
      for (const c of this.cars) {
        if (c.isPlayer || c.mode !== 'track' || c.finished) continue;
        if (mod(c.prog, this.L) < this.pit.sCommit) this._aiDecide(c, true);
      }
    }

    _goGreen(t) {
      this.phase = 'green';
      this.caution = null;
      const dur = this.items.hotExit.value.duration;
      for (const c of this.cars) {
        if (c.hotExitPending) { c.hotExitPending = false; c.hotExitEnd = t + dur; if (c.isPlayer) this._event('hotExit', 'Hot Exit active — ' + dur + ' s boost on the restart', { carId: c.id }); }
      }
      this._event('green', 'GREEN FLAG — restart!', {});
    }

    // ------------------------------------------------------------ AI
    _aiPace(c) {
      const prof = c.profile, toGo = this.lapsToGo(c);
      let pace = c.stintLaps < prof.earlyLaps ? prof.early : prof.late;
      const range = (p) => c.fuel / this.burnPerLap(c, p);
      if (toGo <= this.cfg.ai.finalPushLaps && range('PUSH') >= toGo + 0.5) pace = 'PUSH';
      else if (range(pace) < toGo + 0.5 && range('SAVE') >= toGo + 0.5 && toGo < 50) pace = 'SAVE';
      c.pace = pace;
    }

    _aiDecide(c, caution) {
      if (c.finished || c.pitReq || c.mode !== 'track' || c.oof) return;
      const toGo = this.lapsToGo(c);
      if (toGo <= 0) return;
      const prof = c.profile;
      const range = this.fuelRange(c);
      const fuelOK = range >= toGo + 0.4;
      let pit = false;
      if (!fuelOK && range < 1.8) pit = true;
      else if (caution) {
        if (c.cautionPitId === this.cautionCount) pit = false;
        else if (fuelOK && toGo < 30 && c.wear < 45) pit = false;
        else if (prof.stayOut && range > 8 && c.wear < prof.tireLimit - 6) pit = false;
        else if (c.wear > prof.cautionWear || (!fuelOK && range < 40)) pit = true;
      } else if (c.wear > prof.tireLimit && toGo > 18 && !(fuelOK && c.wear < prof.tireLimit + 10)) pit = true;
      if (pit) c.pitReq = true;
    }

    _onDecisionPoint(c) {
      if (c.isPlayer) {
        if (this.hooks.playerDecision) this.hooks.playerDecision(this, c);
        if (c.pitReq && !c.finished) this._event('pitApproach', 'Pit stop queued — heading for pit road', { interrupt: true, carId: c.id });
      } else {
        this._aiDecide(c, this.phase === 'caution');
      }
    }

    // ------------------------------------------------------------ public controls
    setPace(mode) { if (PACES.indexOf(mode) >= 0) this.player.pace = mode; }
    pitState(c) {
      c = c || this.player;
      if (c.mode === 'pit') return 'inPit';
      if (c.mode === 'tow') return 'tow';
      if (c.pitCommitted) return 'committed';
      if (c.pitReq) return 'queued';
      return 'none';
    }
    queuePit(on) {
      const c = this.player;
      if (c.finished || c.mode !== 'track' || this.checkered) return this.pitState(c);
      if (on) c.pitReq = true;
      else if (!c.pitCommitted) c.pitReq = false;
      return this.pitState(c);
    }

    // ------------------------------------------------------------ crew cards
    cardDef(id) { return this.cfg.cards.pool.find((x) => x.id === id); }

    _cardPool(c) {
      const k = this.cfg.cards;
      return k.pool.filter((x) => !(x.id === 'rhythm' && c.cardInterval <= k.minInterval));
    }

    _drawCards(c) {
      const rng = mulberry32(hashSeed(this.seed, 'cards', c.cardOffers));
      const bag = this._cardPool(c).slice(), picks = [];
      while (picks.length < this.cfg.cards.perOffer && bag.length) {
        const total = bag.reduce((a, x) => a + x.weight, 0);
        let r = rng() * total, k = 0;
        while (k < bag.length - 1 && r >= bag[k].weight) { r -= bag[k].weight; k++; }
        picks.push(bag.splice(k, 1)[0].id);
      }
      return picks;
    }

    _queueCard(c, kind, lap) {
      if (!c.isPlayer || c.finished) return;
      const pd = c.cardPending || (c.cardPending = { scheduled: [], pit: false });
      if (kind === 'pit') pd.pit = true; else pd.scheduled.push(lap);
    }

    // Called at the end of each step: offer pending cards once the car is back on track.
    _maybeOfferCards() {
      const c = this.player, pd = c.cardPending;
      if (!pd) return;
      if (c.finished) { c.cardPending = null; return; }
      if (c.mode !== 'track') return; // on pit road or being towed: hold until the merge
      c.cardPending = null;
      c.cardOffers++;
      const sources = pd.scheduled.map((l) => 'Lap ' + l + ' milestone');
      if (pd.pit) sources.push('Pit stop');
      const offer = { n: c.cardOffers, cards: this._drawCards(c), sources, scheduled: pd.scheduled.slice(), pit: pd.pit, lap: c.laps, t: this.t };
      if (this.hooks.playerCard) { this.pickCard(this.hooks.playerCard(this, c, offer), offer); return; }
      this.cardOffer = offer;
      this.blocked = { type: 'card', car: c, offer };
      this._event('cardOffer', 'Crew Card — pick one (' + sources.join(' + ') + ')', { carId: c.id, interrupt: true });
    }

    pickCard(id, offer) {
      offer = offer || this.cardOffer;
      const c = this.player;
      if (!offer || offer.cards.indexOf(id) < 0) return { ok: false, reason: 'Not in this offer' };
      c.cards[id]++;
      if (id === 'rhythm') {
        c.cardInterval = Math.max(this.cfg.cards.minInterval, c.cardInterval - 1);
        c.nextCardLap = c.cardMilestone + c.cardInterval;
      }
      this._recomputeStats(c);
      c.cardLog.push({ lap: c.laps, id, sources: offer.sources, offered: offer.cards.slice() });
      if (this.blocked && this.blocked.type === 'card') this.blocked = null;
      this.cardOffer = null;
      this._event('cardPick', 'Crew Card: ' + this.cardDef(id).name, { carId: c.id });
      return { ok: true };
    }

    describeCard(c, id) {
      const d = this.cardDef(id), ce = this.cfg.cards.effects, b = this.cfg.car, st = c.st, lines = [];
      const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), mph = (x) => (x * 2.23694).toFixed(1);
      switch (id) {
        case 'speed': {
          const n = st.top + b.topSpeed * c.mult.top * ce.speed;
          lines.push('Top speed ' + f2(st.top) + ' → ' + f2(n) + ' m/s (' + mph(st.top) + ' → ' + mph(n) + ' mph)');
          lines.push('Speed cards owned: ' + c.cards.speed + ' → ' + (c.cards.speed + 1));
          break;
        }
        case 'traction': {
          const n = st.corner + b.cornerSpeed * c.mult.corner * ce.traction;
          lines.push('Corner speed ' + f2(st.corner) + ' → ' + f2(n) + ' m/s');
          lines.push('Traction cards owned: ' + c.cards.traction + ' → ' + (c.cards.traction + 1));
          break;
        }
        case 'fuel': {
          const nb = st.burn * (1 - ce.fuel);
          lines.push('Burn ' + st.burn.toFixed(3) + ' → ' + nb.toFixed(3) + ' gal/lap @BALANCED');
          lines.push('Full-tank range ' + f1(st.cap / st.burn) + ' → ' + f1(st.cap / nb) + ' laps');
          lines.push('Fuel on board now lasts ' + f1(c.fuel / st.burn) + ' → ' + f1(c.fuel / nb) + ' laps');
          break;
        }
        case 'durability': {
          const nw = st.wear * (1 - ce.durability.wear), nc = st.cliff + ce.durability.cliff;
          lines.push('Tire wear ' + f2(st.wear) + ' → ' + f2(nw) + ' per lap');
          lines.push('Grip loss starts ≈ lap ' + Math.round(st.cliff / st.wear) + ' → ' + Math.round(nc / nw) + ' of a BALANCED stint');
          break;
        }
        case 'pitCrew': {
          const nx = Object.assign({}, st, { crewSave: st.crewSave + ce.pitCrew });
          const a = this.serviceTime(c), n = this.serviceTime(c, nx), tr = this.cfg.pit.transitTime;
          lines.push('Crew service ' + f2(a) + ' → ' + f2(n) + ' s (−' + f2(a - n) + ' s)');
          lines.push('Next stop ' + f2(tr + a) + ' → ' + f2(tr + n) + ' s entry to exit' + (n <= this.cfg.pit.minService + 1e-9 ? ' (' + f1(this.cfg.pit.minService) + ' s minimum)' : ''));
          break;
        }
        case 'rhythm': {
          const ni = Math.max(this.cfg.cards.minInterval, c.cardInterval - 1);
          lines.push('Card interval ' + c.cardInterval + ' → ' + ni + ' laps');
          lines.push('Next scheduled card: lap ' + c.nextCardLap + ' → ' + (c.cardMilestone + ni));
          break;
        }
      }
      return { id, name: d.name, stat: d.stat, blurb: d.blurb, rare: d.weight < 1, lines };
    }

    // ------------------------------------------------------------ shop
    itemPrice(c, id) { const it = this.items[id], lv = c.levels[id]; return lv < it.prices.length ? it.prices[lv] : null; }

    _genOffers(c, stopIdx) {
      const cfg = this.cfg, rng = mulberry32(hashSeed(this.seed, 'shop', stopIdx));
      const pool = cfg.items.filter((it) => c.levels[it.id] < it.prices.length);
      const picks = [];
      const bag = pool.slice();
      while (picks.length < cfg.shop.offersPerStop && bag.length) {
        const w = bag.map((it) => (it.kind === 'relic' ? 0.8 : 1));
        let r = rng() * w.reduce((a, b) => a + b, 0), k = 0;
        while (k < bag.length - 1 && r >= w[k]) { r -= w[k]; k++; }
        picks.push(bag.splice(k, 1)[0]);
      }
      if (stopIdx === 1 && picks.length && !picks.some((it) => this.itemPrice(c, it.id) <= cfg.shop.entryLevelMax)) {
        const cand = pool.filter((it) => picks.indexOf(it) < 0 && this.itemPrice(c, it.id) <= cfg.shop.entryLevelMax);
        if (cand.length) picks[picks.length - 1] = cand[Math.floor(rng() * cand.length)];
      }
      return picks.map((it) => ({ id: it.id, level: c.levels[it.id] + 1, price: this.itemPrice(c, it.id), sold: false }));
    }

    purchase(id, c) {
      c = c || this.player;
      const offer = c.offers && c.offers.find((o) => o.id === id && !o.sold);
      if (!offer || c.mode !== 'pit') return { ok: false, reason: 'Not offered at this stop' };
      if (c.spendable < offer.price) return { ok: false, reason: 'Not enough Flags' };
      c.spendable -= offer.price;
      c.flagsSpent += offer.price;
      c.levels[id]++;
      offer.sold = true;
      c.purchases.push({ lap: c.laps, id, level: c.levels[id], price: offer.price });
      this._recomputeStats(c);
      this._event('purchase', 'Installed ' + this.items[id].name + (this.items[id].kind === 'relic' ? '' : ' L' + c.levels[id]) + ' (−' + offer.price + ' Flags)', { carId: c.id });
      return { ok: true, charged: offer.price };
    }

    describeItem(c, id) {
      const it = this.items[id], lv = c.levels[id], v = it.value, st = c.st, b = this.cfg.car;
      const lines = [];
      const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), pct = (x) => (x * 100).toFixed(x * 100 % 1 ? 1 : 0) + '%';
      const mph = (x) => Math.round(x * 2.23694);
      switch (id) {
        case 'fuelCell': {
          const nc = st.cap + v;
          lines.push('Tank ' + f1(st.cap) + ' → ' + f1(nc) + ' gal');
          lines.push('Full-tank range @BALANCED ' + f1(st.cap / st.burn) + ' → ' + f1(nc / st.burn) + ' laps');
          lines.push('Fueling ' + f1(st.cap / this.cfg.pit.fuelRate) + ' → ' + f1(nc / this.cfg.pit.fuelRate) + ' s per stop (service is the longer of fuel and tires)');
          break;
        }
        case 'fuelMap': {
          const nb = st.burn * (1 - v);
          lines.push('Burn ' + st.burn.toFixed(3) + ' → ' + nb.toFixed(3) + ' gal/lap (−' + pct(v) + ')');
          lines.push('Full-tank range @BALANCED ' + f1(st.cap / st.burn) + ' → ' + f1(st.cap / nb) + ' laps');
          break;
        }
        case 'straightGear': {
          const n = b.topSpeed * c.mult.top * (1 + v * (lv + 1));
          lines.push('Top speed ' + f1(st.top) + ' → ' + f1(n) + ' m/s (' + mph(st.top) + ' → ' + mph(n) + ' mph)');
          lines.push('+' + pct(v) + ' of base top speed per level');
          break;
        }
        case 'shortGear': {
          const n = b.accel * c.mult.accel * (1 + v * (lv + 1));
          lines.push('Acceleration ' + f2(st.accel) + ' → ' + f2(n) + ' m/s² (+' + pct(v) + ' of base)');
          lines.push('Helps corner exits, pit exits and restarts');
          break;
        }
        case 'cornering': {
          const n = b.cornerSpeed * c.mult.corner * (1 + v * (lv + 1));
          lines.push('Corner speed ' + f2(st.corner) + ' → ' + f2(n) + ' m/s (+' + pct(v) + ' of base)');
          break;
        }
        case 'endurance': {
          const nw = st.wear * (1 - v.wear);
          lines.push('Tire wear ' + f2(st.wear) + ' → ' + f2(nw) + ' per lap (−' + pct(v.wear) + ')');
          lines.push('Grip falloff starts at wear ' + st.cliff + ' → ' + (st.cliff + v.cliff) + ' (≈ lap ' + Math.round(st.cliff / st.wear) + ' → ' + Math.round((st.cliff + v.cliff) / nw) + ' of a BALANCED stint)');
          break;
        }
        case 'crewDrills': {
          const a = this.serviceTime(c), n = this.serviceTime(c, Object.assign({}, st, { crewMul: st.crewMul * (1 - v) }));
          lines.push('Crew service −' + pct(v) + ': ' + f2(a) + ' → ' + f2(n) + ' s per stop (saves ' + f2(a - n) + ' s)');
          lines.push('Applies from your next stop; pit-lane transit stays ' + f1(this.cfg.pit.transitTime) + ' s');
          break;
        }
        case 'draftSpecialist':
          lines.push('−' + pct(v) + ' fuel burn at full draft (≤ ' + this.cfg.draft.range + ' m behind, same lane), scaled by distance');
          lines.push('Stacks with the normal −' + pct(this.cfg.draft.fuelSave) + ' draft saving');
          break;
        case 'cleanAir':
          lines.push('+' + pct(v) + ' corner speed while you lead the race');
          break;
        case 'freshRubber':
          lines.push('+' + pct(v.accel) + ' acceleration for ' + v.laps + ' green-flag laps after taking four tires');
          break;
        case 'hotExit':
          lines.push('+' + pct(v.top) + ' top speed and +' + pct(v.accel) + ' acceleration for ' + v.duration + ' s after merging from pit road');
          lines.push('Under caution the boost starts at the green flag. Does not stack.');
          break;
      }
      return { id, name: it.name, kind: it.kind, level: lv + 1, maxLevel: it.prices.length, price: this.itemPrice(c, id), blurb: it.blurb, lines };
    }

    // ------------------------------------------------------------ step
    step() {
      if (this.done || this.blocked) return false;
      const dt = this.dt, t0 = this.t, L = this.L;
      this._updateOrder();
      this._checkCautionStart();
      const cars = this.cars;
      for (const c of cars) { c._s = mod(c.prog, L); c._v = c.v; c._lat = c.lat; c.prevWorld = c.world; }
      const traffic = cars.filter((c) => !this._isGhost(c));
      this.lineLeader = null;
      for (const c of traffic) if (!this.lineLeader || c.prog > this.lineLeader.prog) this.lineLeader = c;
      const crossings = [];
      for (const c of cars) {
        if (c.mode === 'track' || c.mode === 'tow') this._updateTrackCar(c, traffic, t0, dt, crossings);
        else if (c.mode === 'pit') this._updatePitCar(c, t0, dt, crossings);
      }
      this._resolveOverlaps(traffic);
      crossings.sort((a, b) => (a.t - b.t) || (a.car.id - b.car.id));
      for (const x of crossings) this._onCross(x.car, x.lap, x.t);
      for (const c of cars) c.laneCd = Math.max(0, c.laneCd - dt);
      this.t = t0 + dt;
      this.steps++;
      for (const c of cars) c.world = this._world(c);
      this._playerWarnings();
      this._maybeOfferCards();
      this._checkDone();
      return true;
    }

    _nearestAhead(c, list, anyLane) {
      let best = null, bg = Infinity;
      for (const o of list) {
        if (o === c) continue;
        if (!anyLane && Math.abs(o._lat - c._lat) > 0.8) continue;
        const g = mod(o._s - c._s, this.L);
        if (g > 0 && g < bg) { bg = g; best = o; }
      }
      return best ? { car: best, gap: bg } : null;
    }

    _laneClear(c, lane, list, back, ahead) {
      const L = this.L;
      for (const o of list) {
        if (o === c) continue;
        if (Math.abs(o._lat - lane) < 0.85 || o.lane === lane) {
          let rel = mod(o._s - c._s, L); if (rel > L / 2) rel -= L;
          if (rel > -back && rel < ahead) return false;
        }
      }
      return true;
    }

    _laneBetter(c, lane, list, blocker) {
      let best = null, bg = Infinity;
      for (const o of list) {
        if (o === c || Math.abs(o._lat - lane) > 0.8) continue;
        const g = mod(o._s - c._s, this.L);
        if (g > 0 && g < bg) { bg = g; best = o; }
      }
      if (!best || bg > 40) return true;
      return best._v > blocker.car._v + 0.3;
    }

    _updateTrackCar(c, traffic, t0, dt, crossings) {
      const cfg = this.cfg, tr = this.track, L = this.L, s = c._s;
      const inTurn = tr.isTurn(s);
      const d = this._dyn(c);
      let target, top = d.top, latTarget = c.lane, decel = d.brake;
      c.draft = 0;
      if (c.mode === 'tow') {
        target = cfg.tow.speed; latTarget = -1.3;
      } else if (c.finished) {
        target = 20; latTarget = -1.3;
      } else if (c.spin > 0) {
        c.spin = Math.max(0, c.spin - dt); target = 0; decel = 25; latTarget = -1.1;
        if (c.spin === 0) { c.lane = 0; }
      } else if (c.oof) {
        target = 0; decel = cfg.tow.coastDecel; latTarget = -1.3;
      } else {
        let limit = inTurn ? d.corner : Math.sqrt(d.corner * d.corner + 2 * d.brake * tr.distToNextTurn(s));
        if (this.phase === 'green') {
          const a = this._nearestAhead(c, traffic, false);
          if (a && a.gap < cfg.draft.range) {
            c.draft = 1 - a.gap / cfg.draft.range;
            top *= 1 + cfg.draft.topBonus * c.draft;
            if (inTurn && a.gap < cfg.draft.dirtyAirRange) limit *= 1 - cfg.draft.dirtyAirGrip * (1 - a.gap / cfg.draft.dirtyAirRange);
          }
          const free = limit;
          if (a && a.gap < cfg.traffic.lookAhead) {
            const cap = a.car._v + (a.gap - cfg.traffic.followGap) * cfg.traffic.closeGain;
            if (cap < limit) limit = Math.max(0, cap);
          }
          if (a && a.gap < 20 && limit < free - 0.3) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * 0.5);
          if (c.laneCd <= 0 && Math.abs(c.lat - c.lane) < 0.05) {
            const lw = cfg.lanes;
            if (c.stuck > 0.6 && a) {
              for (const nl of [c.lane - 1, c.lane + 1]) {
                if (nl < 0 || nl >= cfg.track.lanes) continue;
                if (this._laneClear(c, nl, traffic, lw.passWindowBehind, lw.passWindowAhead) && this._laneBetter(c, nl, traffic, a)) {
                  c.lane = nl; c.laneCd = lw.cooldown; c.stuck = 0; break;
                }
              }
            } else if (c.lane > 0 && this._laneClear(c, c.lane - 1, traffic, 14, 24)) {
              c.lane -= 1; c.laneCd = lw.cooldown;
            }
          }
          target = limit;
        } else if (this.phase === 'caution') {
          const cc = cfg.caution;
          const a = this._nearestAhead(c, traffic, true);
          if (c === this.lineLeader) {
            target = cc.paceSpeed;
            if (a && a.gap < cc.followGap * 2) target = Math.min(target, a.car._v + (a.gap - cc.followGap) * 0.5);
          } else {
            target = a ? clamp(a.car._v + (a.gap - cc.followGap) * 0.6, 0, cc.catchUpSpeed) : cc.paceSpeed;
          }
          target = Math.min(Math.max(0, target), limit);
          if (c.lane > 0 && c.laneCd <= 0 && this._laneClear(c, c.lane - 1, traffic, 8, 12)) { c.lane -= 1; c.laneCd = 1.0; }
          latTarget = c.lane;
        } else { // rolling start formation
          const a = this._nearestAhead(c, traffic, false);
          target = (!a || a.gap > 60) ? cfg.race.startPaceSpeed : clamp(a.car._v + (a.gap - cfg.race.gridSpacing) * 0.6, 0, 34);
          target = Math.min(target, limit);
        }
        latTarget = c.lane;
      }
      // integrate speed
      const v0 = c.v;
      if (c.v > target) { c.v = Math.max(target, c.v - decel * dt); }
      else {
        const acc = d.accel * (1 - (c.v / top) * (c.v / top));
        c.v = acc > 0 ? Math.min(target, c.v + acc * dt) : c.v + acc * dt * 0.5;
      }
      c.braking = c.v < v0 - 0.05;
      if (c.oof && c.v <= 0.3 && c.mode === 'track') {
        c.mode = 'tow'; c.v = 0; c.pitReq = true; c.pitCommitted = true; c.towStart = t0;
        this._event('tow', '#' + c.num + ' ' + c.short + ' is out of fuel — wrecker towing to pit road', { carId: c.id, interrupt: c.isPlayer });
      }
      // lateral
      const lr = cfg.lanes.changeRate * dt;
      c.lat += clamp(latTarget - c.lat, -lr, lr);
      // progress
      let lf = 1;
      if (inTurn && c.lat > 0) {
        const cp = cfg.lanes.cornerProgress, i = Math.min(cp.length - 2, Math.floor(c.lat)), u = Math.min(1, c.lat - i);
        lf = cp[i] + (cp[i + 1] - cp[i]) * u;
      }
      const ds = c.v * dt * lf;
      // consumption
      if (c.mode === 'track' && !c.finished && !c.oof && c.spin <= 0) {
        const pm = cfg.pace[c.pace], slow = this.phase !== 'green';
        let burn = c.st.burn * pm.fuel * (slow ? cfg.caution.fuelMul : 1);
        if (c.draft > 0) burn *= 1 - cfg.draft.fuelSave * c.draft - (c.relics.draftSpecialist ? this.items.draftSpecialist.value * c.draft : 0);
        c.fuel -= burn * ds / L;
        c.wear += c.st.wear * pm.wear * (slow ? cfg.caution.wearMul : 1) * ds / L;
        if (c.fuel <= 0) {
          c.fuel = 0; c.oof = true; c.oofCount++;
          this._event('oof', '#' + c.num + ' ' + c.short + ' has run out of fuel!', { carId: c.id, interrupt: c.isPlayer });
        }
      }
      const oldProg = c.prog;
      const s1 = s + ds;
      const crosses = (X) => (s < X && s1 >= X) || (s < X + L && s1 >= X + L);
      const P = this.pit;
      if (!c.finished) {
        if (c.mode === 'track' && crosses(P.sDecide)) this._onDecisionPoint(c);
        if (c.pitReq && !c.pitCommitted && crosses(P.sCommit)) {
          c.pitCommitted = true;
          if (c.isPlayer) this._event('pitCommit', 'Committed to pit road', { carId: c.id, interrupt: true });
        }
        if (c.pitCommitted && crosses(P.sIn)) {
          const over = mod(s1 - P.sIn, L);
          const tIn = t0 + dt * (ds - over) / Math.max(ds, 1e-9);
          this._enterPit(c, oldProg + ds - over, tIn);
          this._updatePitCar(c, t0, dt, crossings, oldProg);
          return;
        }
      }
      c.prog = oldProg + ds;
      this._checkCross(c, oldProg, t0, dt, crossings);
    }

    _checkCross(c, oldProg, t0, dt, crossings) {
      const k = Math.floor(c.prog / this.L);
      if (k > c.laps) {
        const lineProg = k * this.L;
        const frac = clamp((lineProg - oldProg) / Math.max(c.prog - oldProg, 1e-9), 0, 1);
        crossings.push({ car: c, lap: k, t: t0 + frac * dt });
      }
    }

    _enterPit(c, baseProg, tIn) {
      const P = this.pit, dStall = this.stallD(c.stall);
      c.mode = 'pit';
      c.pit = { state: 'entry', tIn, baseProg, d: 0, dStall, Tin: P.transit * dStall / P.D, Tout: P.transit * (P.D - dStall) / P.D,
        underCaution: this.phase === 'caution', lap: c.laps + 1, posAtEntry: c.pos };
      c.offers = null;
      if (c.isPlayer) this._event('pitEnter', 'On pit road', { carId: c.id });
    }

    _updatePitCar(c, t0, dt, crossings, oldProgIn) {
      const p = c.pit, t1 = t0 + dt, P = this.pit;
      const oldProg = oldProgIn != null ? oldProgIn : c.prog;
      c.braking = false;
      if (p.state === 'entry') {
        const tau = t1 - p.tIn;
        if (tau >= p.Tin) { p.d = p.dStall; c.v = 0; p.state = 'stall'; p.tArrive = p.tIn + p.Tin; c.braking = true; this._arriveStall(c); }
        else { const u = tau / p.Tin; p.d = p.dStall * (1 - (1 - u) * (1 - u)); c.v = 2 * p.dStall / p.Tin * (1 - u); c.braking = true; }
      }
      if (p.state === 'service' && t1 >= p.tServiceEnd) p.state = 'exit';
      if (p.state === 'exit') {
        const tau = t1 - p.tServiceEnd;
        if (tau >= p.Tout) {
          const tm = p.tServiceEnd + p.Tout;
          c.prog = p.baseProg + P.D + (t1 - tm) * P.vMerge;
          this._merge(c, tm);
          this._checkCross(c, oldProg, t0, dt, crossings);
          return;
        }
        const u = tau / p.Tout;
        p.d = p.dStall + (P.D - p.dStall) * u * u;
        c.v = 2 * (P.D - p.dStall) / p.Tout * u;
      }
      c.prog = p.baseProg + p.d;
      this._checkCross(c, oldProg, t0, dt, crossings);
    }

    _arriveStall(c) {
      c.pitStops++;
      if (c.banked > 0) {
        c.lastTransfer = c.banked;
        c.spendable += c.banked;
        if (c.isPlayer) this._event('transfer', c.banked + ' banked Flags transferred to spendable', { carId: c.id });
        c.banked = 0;
      } else c.lastTransfer = 0;
      this._startService(c);
      if (c.isPlayer) {
        c.offers = this._genOffers(c, c.pitStops);
        if (this.hooks.playerPit) this.hooks.playerPit(this, c); // headless bots shop here
        this._event('pitStall', 'In the stall — full tank + four tires, ' + c.pit.service.toFixed(2) + ' s service', { carId: c.id, interrupt: true });
      }
    }

    _startService(c) {
      const p = c.pit;
      const plan = { tires: 4, fuelAdd: Math.max(0, c.st.cap - c.fuel) };
      const service = this.serviceTime(c); // locked now: shop purchases apply from the next stop
      p.arrival = { fuel: c.fuel, wear: c.wear };
      p.plan = plan; p.service = service; p.tServiceEnd = p.tArrive + service; p.state = 'service';
      p.predictedTotal = p.Tin + service + p.Tout;
      c.fuel = c.st.cap;
      c.wear = 0; if (c.relics.freshRubber) c.freshRubber = this.items.freshRubber.value.laps;
      c.lowFuelWarned = false; c.stintLaps = 0; c.oof = false;
      if (p.underCaution || this.phase === 'caution') c.cautionPitId = this.cautionCount;
      c.offers = c.isPlayer ? c.offers : null;
    }

    _merge(c, tm) {
      const p = c.pit;
      const total = tm - p.tIn;
      c.pitRoadTime += total;
      const towed = c.towStart != null;
      if (towed) { c.towLoss += p.tIn - c.towStart; c.towStart = null; }
      c.stops.push({ lap: p.lap, tIn: p.tIn, tOut: tm, total, service: p.service, predicted: p.predictedTotal, plan: p.plan,
        underCaution: p.underCaution, towed, transit: p.Tin + p.Tout, posAtEntry: p.posAtEntry, arrival: p.arrival });
      c.mode = 'track'; c.lane = 0; c.lat = 0; c.v = this.pit.vMerge;
      c.pit = null; c.pitReq = false; c.pitCommitted = false; c.offers = null;
      if (c.relics.hotExit && !c.finished) {
        if (this.phase === 'green') {
          c.hotExitEnd = tm + this.items.hotExit.value.duration;
          if (c.isPlayer) this._event('hotExit', 'Hot Exit active — ' + this.items.hotExit.value.duration + ' s boost', { carId: c.id });
        } else { c.hotExitPending = true; if (c.isPlayer) this._event('hotExitPending', 'Hot Exit armed — boost starts at the green flag', { carId: c.id }); }
      }
      if (c.isPlayer) this._event('pitExit', 'Back on track (' + total.toFixed(1) + ' s on pit road)', { carId: c.id });
      if (c.isPlayer && !towed) this._queueCard(c, 'pit');
    }

    _resolveOverlaps(traffic) {
      const g0 = this.cfg.traffic.minGap, L = this.L;
      for (let it = 0; it < 2; it++) {
        for (const a of traffic) {
          if (a.mode !== 'track') continue;
          for (const b of traffic) {
            if (a === b || b.mode !== 'track' || Math.abs(a.lat - b.lat) > 0.75) continue;
            const gap = mod(a.prog - b.prog, L);
            if (gap < g0) { b.prog -= (g0 - gap); if (b.v > a.v) b.v = a.v; }
          }
        }
      }
    }

    _onCross(c, lap, t) {
      const cfg = this.cfg;
      c.laps = lap;
      c.crossT[lap] = t;
      if (lap > this.leaderLaps) {
        this.leaderLaps = lap;
        if (this.phase === 'caution' && lap > 0) {
          this.caution.lapsLeft--;
          if (this.caution.lapsLeft === 1) this._event('oneToGo', 'One lap to green', {});
          if (this.caution.lapsLeft <= 0) this._goGreen(t);
        }
        if (!this.closingWarned && lap >= cfg.race.laps - cfg.playback.closingLaps && lap < cfg.race.laps) {
          this.closingWarned = true;
          this._event('closing', 'Closing laps — ' + (cfg.race.laps - lap) + ' to go', { interrupt: true });
        }
      }
      if (lap <= 0) {
        c.lapStartT = t;
        if (this.phase === 'start') { this.phase = 'green'; this.greenT = t; this._event('green', 'GREEN FLAG — the race is on!', {}); }
        return;
      }
      c.lastLap = t - c.lapStartT;
      c.lapStartT = t;
      c.lapTimes.push({ lap, time: c.lastLap, green: this.phase === 'green' });
      c.stintLaps++;
      if (c.freshRubber > 0 && this.phase === 'green') c.freshRubber--;
      // Per-lap Flags: rank among the cars that complete this exact lap number.
      const list = this.lapOrder[lap] || (this.lapOrder[lap] = []);
      if (list.indexOf(c.id) < 0) {
        list.push(c.id);
        const pos = list.length, award = cfg.flags.payouts[pos - 1] || 0;
        c.flagsEarned += award; c.banked += award;
        if (pos === 1) c.lapsFirst++;
        c.lastCross = { lap, pos, award, t };
      }
      if (!this.checkered && lap >= cfg.race.laps) {
        this.checkered = { t, carId: c.id };
        this._event('checkered', 'CHECKERED FLAG — #' + c.num + ' ' + c.short + ' wins!', { carId: c.id });
      }
      if (this.checkered && !c.finished) this._classify(c, t);
      if (c.isPlayer && !c.finished && lap >= c.nextCardLap) {
        this._queueCard(c, 'scheduled', c.nextCardLap);
        c.cardMilestone = c.nextCardLap;
        c.nextCardLap = c.cardMilestone + c.cardInterval;
      }
      if (c.finished) { /* classified: no pace changes */ }
      else if (!c.isPlayer) this._aiPace(c);
      else if (this.hooks.playerLap) this.hooks.playerLap(this, c);
    }

    _classify(c, t) {
      c.finished = true; c.finishT = t; c.pitReq = false; c.pitCommitted = false;
      this.classified.push(c); c.finishSeq = this.classified.length;
      if (c.isPlayer) this._event('playerFinish', 'You take the checkered flag after ' + c.laps + ' laps', { carId: c.id });
    }

    _playerWarnings() {
      const c = this.player, cfg = this.cfg;
      if (c.finished || c.mode !== 'track' || c.oof || this.checkered) return;
      const range = this.fuelRange(c), toGo = this.lapsToGo(c);
      if (!c.lowFuelWarned && !c.pitReq && range < cfg.playback.lowFuelLaps && range < toGo) {
        c.lowFuelWarned = true;
        this._event('lowFuel', 'LOW FUEL — about ' + range.toFixed(1) + ' laps left at ' + c.pace, { interrupt: true, carId: c.id });
      }
    }

    _checkDone() {
      if (!this.checkered || this.done) return;
      const all = this.cars.every((c) => c.finished);
      if (!all && this.t - this.checkered.t < this.cfg.race.finishTimeout) return;
      for (const c of this.cars) if (!c.finished) { c.finished = true; c.finishT = Infinity; this.classified.push(c); c.finishSeq = this.classified.length; }
      const fin = this.cars.slice().sort((a, b) => (b.laps - a.laps) || (a.finishT - b.finishT) || (a.id - b.id));
      fin.forEach((c, i) => { c.finishPos = i + 1; });
      this.finalOrder = fin;
      this.done = true;
      this._updateOrder();
      this._event('done', 'Race complete', {});
    }

    // ------------------------------------------------------------ views
    gapInfo(c, ref) {
      if (c === ref) return { leader: true };
      const lapsDiff = (this._orderKey(ref) - this._orderKey(c)) / this.L;
      if (c.finished && ref.finished) {
        const ld = ref.laps - c.laps;
        if (ld > 0) return { laps: ld };
        return { time: c.finishT - ref.finishT };
      }
      if (lapsDiff >= 1) return { laps: Math.floor(lapsDiff) };
      const k = Math.min(c.laps, ref.laps);
      if (k >= 0 && c.crossT[k] != null && ref.crossT[k] != null) return { time: Math.max(0, c.crossT[k] - ref.crossT[k]) };
      return { time: null };
    }

    standings() {
      const o = this.done ? this.finalOrder : this.order;
      const leader = o[0];
      return o.map((c, i) => ({
        car: c, pos: i + 1,
        gap: this.gapInfo(c, leader),
        interval: i > 0 ? this.gapInfo(c, o[i - 1]) : { leader: true },
        status: c.finished && this.checkered ? 'FIN' : c.mode === 'pit' ? 'PIT' : c.mode === 'tow' ? 'TOW' : c.oof ? 'OOF' : c.spin > 0 ? 'SPIN' : ''
      }));
    }

    pitLateral(c) {
      const p = c.pit, P = this.pit, tc = this.cfg.track, r = tc.pitRamp, po = tc.pitLaneOffset, so = tc.stallOffset;
      let off;
      if (p.d < r) off = po * smooth(p.d / r);
      else if (p.d > P.D - r) off = po * smooth((P.D - p.d) / r);
      else off = po;
      let k = 0;
      if (p.state === 'entry') k = 1 - (p.Tin - (this.t - p.tIn)) / 1.4;
      else if (p.state === 'stall' || p.state === 'service') k = 1;
      else if (p.state === 'exit') k = 1 - (this.t - p.tServiceEnd) / 1.4;
      return off + (so - po) * smooth(k);
    }

    _world(c) {
      const L = this.L, tr = this.track;
      if (c.mode === 'pit') {
        const s = mod(this.pit.sIn + c.pit.d, L), w = tr.pos(s, this.pitLateral(c));
        return { x: w.x, y: w.y, a: Math.atan2(w.hy, w.hx) };
      }
      const s = mod(c.prog, L), w = tr.pos(s, c.lat * this.cfg.track.laneSpacing);
      let a = Math.atan2(w.hy, w.hx);
      if (c.spin > 0) a += (3 - c.spin) * 4.2;
      return { x: w.x, y: w.y, a };
    }

    paceCarWorld() {
      if (this.phase !== 'caution' && this.phase !== 'start') return null;
      const lead = this.phase === 'start' ? this.order[0] : this.lineLeader;
      if (!lead) return null;
      const s = mod(lead.prog, this.L) + 24, w = this.track.pos(s, 0);
      return { x: w.x, y: w.y, a: Math.atan2(w.hy, w.hx) };
    }

    summary(c) {
      c = c || this.player;
      const green = c.lapTimes.filter((x) => x.green).map((x) => x.time);
      const best = green.length ? Math.min.apply(null, green) : null;
      const avg = green.length ? green.reduce((a, b) => a + b, 0) / green.length : null;
      const stints = [];
      let prev = 0;
      for (const s of c.stops) { stints.push(s.lap - prev); prev = s.lap; }
      stints.push(c.laps - prev);
      const parts = [], relics = [];
      this.cfg.items.forEach((it) => {
        const lv = c.levels[it.id];
        if (!lv) return;
        if (it.kind === 'relic') relics.push(it.name); else parts.push(it.name + (it.prices.length > 1 ? ' L' + lv : ''));
      });
      return {
        finishPos: c.finishPos, laps: c.laps, raceTime: c.finishT != null && isFinite(c.finishT) ? c.finishT - this.greenT : null,
        stops: c.stops.length, pitRoadTime: c.pitRoadTime, cautionStops: c.stops.filter((s) => s.underCaution).length,
        lapsFirst: c.lapsFirst, flagsEarned: c.flagsEarned, flagsSpent: c.flagsSpent, flagsUnspent: c.spendable + c.banked,
        bestLap: best, avgGreenLap: avg, stints, parts, relics, purchases: c.purchases.slice(), towLoss: c.towLoss, oofCount: c.oofCount,
        grid: c.grid, cautions: this.cautionCount, cards: Object.assign({}, c.cards), cardLog: c.cardLog.slice(), cardInterval: c.cardInterval
      };
    }
  }

  function createRace(cfg, opts) { return new Race(cfg, opts); }

  return { createRace, makeTrack, mulberry32, hashSeed, PACES, mod, clamp };
});
