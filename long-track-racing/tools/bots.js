/*
 * Long Track Racing — scripted crew-chief bots used by the verification and
 * balance tools. Each bot drives the real simulation through the same public
 * hooks the UI uses (pit calls, pace, shop purchases, Crew Card picks). Pit
 * service itself is automatic: full tank + four tires on every stop.
 */
'use strict';
const path = require('path');
const cfg = require(path.join(__dirname, '..', 'js', 'config.js'));
const Sim = require(path.join(__dirname, '..', 'js', 'sim.js'));

// ---------------------------------------------------------------- bots
const DEFAULT_CARDS = ['traction', 'speed', 'durability', 'fuel', 'pitCrew', 'rhythm'];
function pickCard(prefs, offer) {
  for (const id of prefs) if (offer.cards.indexOf(id) >= 0) return id;
  return offer.cards[0];
}
function buyFrom(r, c, prefs) {
  for (const id of prefs) {
    const o = c.offers && c.offers.find((x) => x.id === id && !x.sold);
    if (o && c.spendable >= o.price) {
      const before = c.spendable, shown = r.describeItem(c, id).price;
      const res = r.purchase(id);
      r._ledger = r._ledger || [];
      r._ledger.push({ id, shown, charged: before - c.spendable, ok: res.ok });
    }
  }
}
const BOTS = {
  // routine service, never buys anything
  baseline: {
    buy: [], pace: () => 'BALANCED',
    pit(r, c, caution) {
      const toGo = r.lapsToGo(c), range = r.fuelRange(c), fuelOK = range >= toGo + 0.4;
      if (!fuelOK && range < 2.2) return true;
      if (caution) return !(fuelOK && toGo < 30) && c.wear > 15 && c.cautionPitId !== r.cautionCount;
      return c.wear > 46 && toGo > 18 && !fuelOK;
    },
  },
  // fuel-only stops: used for the controlled fuel-build comparison
  fuelOnly: {
    buy: [], pace: () => 'BALANCED',
    pit(r, c) { const toGo = r.lapsToGo(c), range = r.fuelRange(c); return range < toGo + 0.4 && range < 2.2; },
  },
  fuelBuild: {
    buy: ['fuelCell', 'fuelMap'], pace: () => 'BALANCED',
    pit(r, c) { const toGo = r.lapsToGo(c), range = r.fuelRange(c); return range < toGo + 0.4 && range < 2.2; },
  },
  // SHORT PIT: fresh rubber early and often, cheap stops via crew + Hot Exit
  shortPit: {
    buy: ['crewDrills', 'hotExit', 'freshRubber', 'shortGear', 'cornering', 'straightGear', 'endurance'], pace: () => 'PUSH',
    pit(r, c, caution) {
      const toGo = r.lapsToGo(c), range = r.fuelRange(c), fuelOK = range >= toGo + 0.4;
      if (!fuelOK && range < 2.2) return true;
      if (caution) return c.wear > 8 && toGo > 12 && c.cautionPitId !== r.cautionCount;
      return c.wear > c.st.cliff - 1 && toGo > 15;
    },
    cards: ['pitCrew', 'traction', 'speed', 'durability', 'rhythm', 'fuel']
  },
  // LONG RUN: stretch every tank, skip a stop
  longRun: {
    buy: ['fuelCell', 'fuelMap', 'endurance', 'draftSpecialist', 'crewDrills'],
    pace(r, c) {
      const toGo = r.lapsToGo(c), range = (p) => c.fuel / r.burnPerLap(c, p);
      if (toGo < 12 && range('PUSH') > toGo + 0.5) return 'PUSH';
      return 'BALANCED';
    },
    pit(r, c, caution) {
      const toGo = r.lapsToGo(c), range = r.fuelRange(c), fuelOK = range >= toGo + 0.4;
      if (!fuelOK && range < 2.0) return true;
      if (caution) return !fuelOK && range < c.st.cap / r.burnPerLap(c) * 0.45 && c.cautionPitId !== r.cautionCount;
      return c.wear > c.st.cliff + 22 && toGo > 25;
    },
  },
  // TRACK POSITION: raw speed, pit when the field is slow, cross the line first
  trackPosition: {
    buy: ['cornering', 'straightGear', 'cleanAir', 'shortGear', 'hotExit', 'fuelMap'],
    pace(r, c) {
      const toGo = r.lapsToGo(c), range = (p) => c.fuel / r.burnPerLap(c, p);
      if (range('PUSH') >= Math.min(toGo, 60) * 0 + 3 || range('PUSH') >= toGo + 0.5) return 'PUSH';
      return 'BALANCED';
    },
    pit(r, c, caution) {
      const toGo = r.lapsToGo(c), range = r.fuelRange(c), fuelOK = range >= toGo + 0.4;
      if (!fuelOK && range < 2.2) return true;
      if (caution) return (c.wear > 12 || !fuelOK) && toGo > 8 && c.cautionPitId !== r.cautionCount;
      return c.wear > 50 && toGo > 25 && !fuelOK;
    },
  },
  // repeatedly pits every single lap for a stretch, taking nothing: the Flag-farming probe
  farm: {
    buy: [], pace: () => 'BALANCED',
    pit(r, c) { return c.laps >= 60 && c.laps < 100; }
  }
};

// Aggressive frequent-stop builds: pit every `every` laps under green (and at every
// caution) to collect a pit-stop Crew Card each time. Quick Service first to cheapen stops.
function cardFarm(every, cards) {
  return {
    buy: [], pace: () => 'BALANCED', cards: cards || ['pitCrew', 'traction', 'speed', 'durability', 'fuel', 'rhythm'],
    pit(r, c, caution) {
      const toGo = r.lapsToGo(c), range = r.fuelRange(c), fuelOK = range >= toGo + 0.4;
      if (!fuelOK && range < 2.2) return true;
      if (toGo <= 6) return false;
      if (caution) return c.cautionPitId !== r.cautionCount;
      return c.stintLaps >= every - 1;
    }
  };
}
for (const n of [4, 8, 12, 18]) BOTS['cardFarm' + n] = cardFarm(n);
BOTS.cardFarm8speed = cardFarm(8, ['traction', 'speed', 'pitCrew', 'durability', 'fuel', 'rhythm']);

function runRace(seed, botName, extra, config) {
  const C = config || cfg;
  const bot = BOTS[botName];
  extra = extra || {};
  const log = { stallPreview: [], hot: [], cautionDecisions: 0, offers: [] };
  const race = Sim.createRace(C, {
    seed,
    hooks: {
      playerDecision(r, c) { if (!c.pitReq && bot.pit(r, c, r.phase === 'caution')) c.pitReq = true; },
      playerLap(r, c) { c.pace = bot.pace(r, c); },
      playerPit(r, c) {
        // quote is locked at arrival, before any shopping
        log.stallPreview.push({ lap: c.laps, preview: c.pit.predictedTotal, quote: r.serviceBreakdown(c).total });
        if (extra.atStall) extra.atStall(r, c);
        buyFrom(r, c, extra.noShop ? [] : bot.buy);
      },
      playerCard(r, c, offer) {
        log.offers.push({ lap: c.laps, sources: offer.sources.slice(), cards: offer.cards.slice(), spendable: c.spendable, t: r.t });
        return extra.pickCard ? extra.pickCard(r, c, offer) : pickCard(bot.cards || DEFAULT_CARDS, offer);
      },
      onEvent(r, e) {
        if (e.type === 'caution') {
          const c = r.player; log.cautionDecisions++;
          if (!c.finished && c.mode === 'track' && !c.pitReq && bot.pit(r, c, true)) c.pitReq = true;
        }
      }
    }
  });
  race.player.pace = bot.pace(race, race.player);
  if (extra.setup) extra.setup(race);
  let n = 0;
  while (!race.done && n < 3e6) {
    race.step(); n++;
    if (extra.perStep) extra.perStep(race);
    if (race.blocked) throw new Error('unexpected block');
  }
  return { race, log, steps: n };
}

module.exports = { BOTS, runRace, buyFrom, pickCard, DEFAULT_CARDS, cfg, Sim };
