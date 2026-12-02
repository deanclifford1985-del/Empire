/*
 * Long Track Racing — balance configuration.
 *
 * Every tunable number in the game lives here: car stats, pace modes, tire
 * model, pit service times, caution odds, Flag payouts, shop prices and relic
 * effects. The simulation reads this object and nothing else, so you can
 * edit values here and replay the same seed to compare balance changes.
 *
 * Units: distance in meters, speed in m/s, time in simulated seconds,
 * fuel in gallons.
 */
(function (root, factory) {
  const cfg = factory();
  if (typeof module === 'object' && module.exports) module.exports = cfg;
  else root.LTR_CONFIG = cfg;
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    race: {
      laps: 500,
      rivals: 12,
      dt: 1 / 30,              // fixed simulation step, identical at every playback speed
      finishTimeout: 240,      // seconds after the checkered flag before stragglers are classified
      gridSpacing: 13,         // meters between grid rows
      startPaceSpeed: 26,
      playerGridSlot: [6, 10]  // player starts somewhere in this grid range (seeded)
    },

    track: {
      straight: 160,           // length of each straightaway (lane 0 line)
      radius: 74,              // radius of lane 0 through the turns
      lanes: 3,
      laneSpacing: 5.5,
      pitIn: 660,              // s (meters past the line) where pit road begins, in turn 4
      pitOut: 125,             // s where pit road rejoins the track, in turn 1
      pitCommitBefore: 50,     // once a car passes pitIn - this, a queued stop is committed
      pitDecideBefore: 90,     // AI and pit-approach checks happen at pitIn - this
      pitLaneOffset: -13,      // lateral offset of pit road from lane 0 (negative = infield)
      stallOffset: -21,
      pitRamp: 32,
      stallSpacing: 11
    },

    // Starter car. Rivals are built from these numbers with small seeded spreads.
    car: {
      topSpeed: 62.0,
      accel: 9.0,
      cornerSpeed: 44.0,
      brake: 14.0,
      fuelCapacity: 22.0,
      fuelPerLap: 0.44,        // ~50 green laps per tank in BALANCED without drafting
      tireWearPerLap: 1.0,     // wear units per BALANCED green lap
      tireCliff: 35,           // wear at which grip falloff becomes noticeable
      gripLinear: 0.00025,
      gripCliffK: 0.0006,
      gripCliffExp: 1.5,
      minGrip: 0.82
    },

    pace: {
      PUSH:     { top: 1.012, corner: 1.010, accel: 1.04, fuel: 1.15, wear: 1.30 },
      BALANCED: { top: 1.000, corner: 1.000, accel: 1.00, fuel: 1.00, wear: 1.00 },
      SAVE:     { top: 0.985, corner: 0.988, accel: 0.95, fuel: 0.85, wear: 0.80 }
    },

    lanes: {
      cornerProgress: [1.0, 0.988, 0.976], // higher grooves cover a little more ground in the turns
      changeRate: 1.6,                     // lanes per second of lateral movement
      cooldown: 1.4,
      passWindowBehind: 10,
      passWindowAhead: 15
    },

    traffic: { minGap: 6.5, followGap: 8, lookAhead: 26, closeGain: 0.7 },

    draft: { range: 30, topBonus: 0.03, fuelSave: 0.08, dirtyAirRange: 14, dirtyAirGrip: 0.01 },

    // Pit stops are automatic: every stop fills the tank to current capacity and fits four tires.
    // total = transit (fixed) + max(minService, crewMul * (setup + max(tireTime[4], capacity / fuelRate)) - Quick Service seconds)
    // Stock car: 13 + (1 + max(11, 22 / 2)) = 25.0 s regardless of fuel and tire condition on arrival.
    pit: {
      transitTime: 13.0,
      setupTime: 1.0,
      tireTime: { 4: 11.0 },          // four tires; every stop fits four
      fuelRate: 2.0,               // gallons per second; a full 22 gal stock fill takes 11 s
      minService: 4.0,             // crew service never drops below this, whatever the upgrades
      speedLimitMph: 43
    },

    caution: {
      firstLap: 20,
      lastLap: 488,
      minGreenLaps: 25,
      perLapChance: 0.016,
      minLaps: 4,
      maxLaps: 6,
      paceSpeed: 24,
      catchUpSpeed: 40,
      followGap: 12,
      fuelMul: 0.35,
      wearMul: 0.2,
      spinChance: 0.5
    },

    tow: { speed: 9, coastDecel: 3 },

    flags: {
      // Flags paid for crossing position on each individual lap number (1st..13th)
      payouts: [4, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1]
    },

    shop: { offersPerStop: 4, entryLevelMax: 100 },

    // Crew Cards: free picks of one card from three. Offered every `interval` laps the
    // player completes (from lap `interval`) and after every regular pit stop, at the merge.
    cards: {
      interval: 25,
      minInterval: 20,          // Crew Rhythm leaves the pool once the interval reaches this
      perOffer: 3,
      // effect of ONE card (stat point); cards stack for the current race
      effects: {
        speed: 0.001,           // +0.1% of base top speed
        traction: 0.001,        // +0.1% of base corner speed
        fuel: 0.012,            // -1.2% fuel burn (multiplicative)
        durability: { wear: 0.025, cliff: 1 }, // -2.5% tire wear, grip loss starts 1 wear later
        pitCrew: 1.0            // -1.0 s of crew service per stop
      },
      pool: [
        { id: 'speed',      name: 'Straight-Line Speed', stat: '+1 Speed',           weight: 1,    blurb: 'Raises top speed.' },
        { id: 'traction',   name: 'Corner Grip',         stat: '+1 Traction',        weight: 1,    blurb: 'Improves grip and corner speed.' },
        { id: 'fuel',       name: 'Fuel Saver',          stat: '+1 Fuel Efficiency', weight: 1,    blurb: 'Burns less fuel; longer range.' },
        { id: 'durability', name: 'Long-Wear Tires',     stat: '+1 Durability',      weight: 1,    blurb: 'Slower tire wear; grip lasts longer.' },
        { id: 'pitCrew',    name: 'Quick Service',       stat: '+1 Pit Crew',        weight: 1,    blurb: 'Saves crew service time on future stops.' },
        { id: 'rhythm',     name: 'Crew Rhythm',         stat: 'Rare',               weight: 0.35, blurb: 'Crew Cards come one lap sooner.' }
      ]
    },

    // Shop items. kind: part | crew | relic. prices[i] is the cost of level i+1.
    items: [
      { id: 'fuelCell', name: 'Larger Fuel Cell', kind: 'part', icon: 'fuel', prices: [95, 150, 215], value: 3.0,
        blurb: 'More fuel capacity. Filling the extra fuel adds service time.' },
      { id: 'fuelMap', name: 'Efficient Fuel Map', kind: 'part', icon: 'map', prices: [90, 145, 205], value: 0.06,
        blurb: 'Burns less fuel every lap.' },
      { id: 'straightGear', name: 'Straight-Line Gearing', kind: 'part', icon: 'gear', prices: [100, 155, 220], value: 0.010,
        blurb: 'Higher top speed on the straights.' },
      { id: 'shortGear', name: 'Short Gearing', kind: 'part', icon: 'gear2', prices: [80, 130, 190], value: 0.06,
        blurb: 'Better acceleration off the corners and on restarts.' },
      { id: 'cornering', name: 'Cornering Setup', kind: 'part', icon: 'turn', prices: [100, 160, 225], value: 0.008,
        blurb: 'More grip and speed through the turns.' },
      { id: 'endurance', name: 'Endurance Compound', kind: 'part', icon: 'tire', prices: [85, 135, 195], value: { wear: 0.12, cliff: 6 },
        blurb: 'Slower tire wear; grip holds longer into a stint.' },
      { id: 'crewDrills', name: 'Pit Crew Drills', kind: 'crew', icon: 'crew', prices: [75, 125, 185], value: 0.12,
        blurb: 'Faster service. Pit-lane transit time is unchanged.' },
      { id: 'draftSpecialist', name: 'Draft Specialist', kind: 'relic', icon: 'draft', prices: [120], value: 0.12,
        blurb: 'Burns less fuel while following a nearby car in the same lane.' },
      { id: 'cleanAir', name: 'Clean Air', kind: 'relic', icon: 'air', prices: [130], value: 0.015,
        blurb: 'Extra corner grip while leading the race.' },
      { id: 'freshRubber', name: 'Fresh Rubber', kind: 'relic', icon: 'rubber', prices: [110], value: { laps: 10, accel: 0.12 },
        blurb: 'Corner-exit acceleration for the first green-flag laps after four tires.' },
      { id: 'hotExit', name: 'Hot Exit', kind: 'relic', icon: 'fire', prices: [120], value: { top: 0.05, accel: 0.10, duration: 15 },
        blurb: 'Speed and acceleration boost after merging off pit road. Waits for green under caution.' }
    ],

    // Rival personalities. AI uses exactly the same car physics, fuel, tire and pit rules.
    ai: {
      statSpread: { top: 0.008, corner: 0.008, accel: 0.04, burn: 0.03, wear: 0.06 },
      statBias: { top: 0.014, corner: 0.014, accel: 0, burn: 0, wear: 0 }, // keeps a stock car with routine Crew Cards midpack
      profiles: {
        pusher:   { label: 'Pushes early',            early: 'PUSH',     earlyLaps: 25,  late: 'BALANCED', tireLimit: 44, cautionWear: 14, stayOut: false },
        saver:    { label: 'Saves fuel',              early: 'SAVE',     earlyLaps: 999, late: 'SAVE',     tireLimit: 52, cautionWear: 18, stayOut: false },
        shortpit: { label: 'Short-pits for tires',    early: 'PUSH',     earlyLaps: 999, late: 'PUSH',     tireLimit: 34, cautionWear: 10, stayOut: false },
        stayout:  { label: 'Stays out under caution', early: 'BALANCED', earlyLaps: 999, late: 'BALANCED', tireLimit: 48, cautionWear: 32, stayOut: true },
        balanced: { label: 'Balanced',                early: 'BALANCED', earlyLaps: 999, late: 'BALANCED', tireLimit: 45, cautionWear: 15, stayOut: false }
      },
      finalPushLaps: 15
    },

    playback: {
      speeds: [0, 1, 4],
      ffSpeed: 32,
      closingLaps: 10,       // fast-forward is unavailable once the leader has this many laps to go
      lowFuelLaps: 4         // warn (and drop out of fast-forward) when estimated range falls below this
    },

    player: { num: '07', name: 'You', short: 'YOU', body: '#efe3c4', stripe: '#c81e2b', roof: '#efe3c4', numColor: '#c81e2b' },

    rivals: [
      { num: '3',  name: 'Buck Hollister',   short: 'HOLLISTER', body: '#1c1c22', stripe: '#c0c4cc', roof: '#1c1c22', numColor: '#ffffff', profile: 'pusher' },
      { num: '11', name: 'Tomi Okafor',      short: 'OKAFOR',    body: '#1f5fd6', stripe: '#f4c400', roof: '#1f5fd6', numColor: '#f4c400', profile: 'shortpit' },
      { num: '14', name: 'Jonna Lindqvist',  short: 'LINDQVIST', body: '#e0532a', stripe: '#1a1a1a', roof: '#e0532a', numColor: '#ffffff', profile: 'saver' },
      { num: '22', name: 'Mateo Reyes',      short: 'REYES',     body: '#f3d40c', stripe: '#d4252b', roof: '#f3d40c', numColor: '#1a1a1a', profile: 'stayout' },
      { num: '24', name: 'Cal Pruitt',       short: 'PRUITT',    body: '#6b2cb9', stripe: '#4ad2e8', roof: '#6b2cb9', numColor: '#ffffff', profile: 'pusher' },
      { num: '31', name: 'Sadie Albright',   short: 'ALBRIGHT',  body: '#2ea64e', stripe: '#f4f4f4', roof: '#2ea64e', numColor: '#ffffff', profile: 'balanced' },
      { num: '42', name: 'Kip Mercer',       short: 'MERCER',    body: '#d42a6e', stripe: '#ffd2e3', roof: '#d42a6e', numColor: '#ffffff', profile: 'shortpit' },
      { num: '48', name: 'Rin Tanaka',       short: 'TANAKA',    body: '#f2f2f2', stripe: '#2050c8', roof: '#f2f2f2', numColor: '#2050c8', profile: 'saver' },
      { num: '55', name: 'Wade Dobbs',       short: 'DOBBS',     body: '#0f8f8f', stripe: '#ff7a2a', roof: '#0f8f8f', numColor: '#ffffff', profile: 'stayout' },
      { num: '66', name: 'Lia Castellano',   short: 'CASTELLANO',body: '#8a1c1c', stripe: '#e8c070', roof: '#8a1c1c', numColor: '#e8c070', profile: 'pusher' },
      { num: '88', name: 'Amos Quill',       short: 'QUILL',     body: '#3a8de0', stripe: '#13306a', roof: '#3a8de0', numColor: '#ffffff', profile: 'shortpit' },
      { num: '99', name: 'Hank Brannigan',   short: 'BRANNIGAN', body: '#ff9f1c', stripe: '#2b2b2b', roof: '#ff9f1c', numColor: '#2b2b2b', profile: 'balanced' }
    ]
  };
});
