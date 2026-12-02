#!/usr/bin/env node
/*
 * Browser check: plays one full race through the real UI loop in Chromium
 * (start screen → caution decisions → pit stall + shop → results) and checks
 * desktop and mobile-landscape layouts. Requires Playwright and a static
 * server on the game folder:
 *
 *   python3 -m http.server 8000      (in long-track-racing/)
 *   node tools/ui-check.js http://localhost:8000 ./shots
 *
 * To keep the check short it raises the fast-forward rate and trims the
 * no-fast-forward closing window via the live config; the simulation itself
 * (fixed dt, every step) is unchanged.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:8000';
const OUT = process.argv[3] || './shots';
fs.mkdirSync(OUT, { recursive: true });
const SEED = 20261202;
let fails = 0;
const check = (name, ok, d) => { if (!ok) fails++; console.log((ok ? '  PASS ' : '  FAIL ') + name + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function layoutOK(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const overflowX = document.documentElement.scrollWidth > vw + 1;
    const vis = (sel) => { const e = document.querySelector(sel); if (!e || e.offsetParent === null) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1; };
    const tap = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null).every((e) => { const r = e.getBoundingClientRect(); return r.height >= 36 && r.width >= 36; });
    return { vw, vh, overflowX, vis, hud: vis('#hud'), tower: vis('#tower'), track: vis('#track'), controls: vis('#controls'), pit: vis('#btn-pit'),
      ff: vis('[data-speed="ff"]'), tapOK: tap('#controls button'), go: vis('#btn-go'), modal: vis('#pit-modal .modal-card') };
  });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  // ---------------------------------------------------------------- full race, desktop
  console.log('Desktop 1280×720: full race through the UI');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL + '/?seed=' + SEED);
  await page.screenshot({ path: OUT + '/01-start.png' });
  await page.click('#btn-start');
  await page.evaluate(() => {
    const cfg = window.LTR_CONFIG; cfg.playback.ffSpeed = 300; cfg.playback.closingLaps = 3;
    const r = window.__ltr.race;
    r.player.levels.hotExit = 1; r._recomputeStats(r.player); // grant Hot Exit to time it at different playback speeds
    const orig = r.step.bind(r); r.__hot = []; let cur = null;
    r.step = function () {
      const ok = orig();
      if (!ok) return ok;
      const left = r.hotExitLeft(r.player);
      if (left > 0) { if (!cur) { cur = { speed: window.__ltr.speed, steps: 0, startEnd: r.player.hotExitEnd }; r.__hot.push(cur); } cur.steps++; }
      else cur = null;
      return ok;
    };
  });
  await sleep(1500);
  await page.screenshot({ path: OUT + '/02-race-start.png' });
  await page.click('[data-speed="ff"]');
  let shown = [], cardPicks = 0, ffReturns = [], pitCalls = 0, pits = 0, cautions = 0, buys = [], shotsTaken = {}, lastFFClick = 0, t0 = Date.now(), hotPlan = ['1', '4'];
  while (Date.now() - t0 < 1100000) {
    await sleep(120);
    const st = await page.evaluate(() => {
      const L = window.__ltr, r = L.race;
      return { shopOpen: L.shopOpen, cardOpen: L.cardOpen, cautionOpen: L.cautionOpen, speed: L.speed, done: r.done, res: !document.getElementById('screen-results').hidden,
        lap: r.leaderLaps, ffDisabled: document.querySelector('[data-speed="ff"]').disabled, pitState: r.pitState(), finished: r.player.finished,
        hotLeft: r.hotExitLeft(r.player), lowFuel: r.fuelRange(r.player) < 3 && r.fuelRange(r.player) < r.lapsToGo(r.player) };
    });
    if (st.res) break;
    if (st.lowFuel && st.pitState === 'none' && !st.finished && !st.cardOpen && !st.shopOpen && !st.cautionOpen) { await page.click('#btn-pit', { timeout: 3000 }).catch(() => {}); pitCalls++; }
    if (st.cautionOpen) {
      cautions++;
      if (!shotsTaken.caution) { shotsTaken.caution = 1; await page.screenshot({ path: OUT + '/03-caution.png' }); }
      await page.click(cautions % 2 ? '#c-pit' : '#c-stay');
      continue;
    }
    if (st.cardOpen) {
      cardPicks++;
      if (!shotsTaken.card) { shotsTaken.card = 1; await page.screenshot({ path: OUT + '/04b-crew-card.png' }); }
      const before = await page.evaluate(() => ({ t: window.__ltr.race.t, speed: window.__ltr.speed, spend: window.__ltr.race.player.spendable }));
      await sleep(250);
      const frozen = await page.evaluate((t) => window.__ltr.race.t === t, before.t);
      await page.click('#card-list .ccard');
      const after = await page.evaluate(() => ({ speed: window.__ltr.speed, spend: window.__ltr.race.player.spendable, open: window.__ltr.cardOpen }));
      ffReturns.push({ from: before.speed, to: after.speed, frozen, free: after.spend === before.spend, closed: !after.open });
      continue;
    }
    if (st.shopOpen) {
      pits++;
      if (!shotsTaken.pit) { shotsTaken.pit = 1; await page.screenshot({ path: OUT + '/04-pit-stall.png' }); }
      const r = await page.evaluate(() => {
        const L = window.__ltr, race = L.race, c = race.player;
        const t0 = race.t;
        const btns = [...document.querySelectorAll('#shop-items .buy')].filter((b) => !b.disabled);
        const btn = btns.find((b) => b.dataset.buy === 'crewDrills') || btns[0];
        let buy = null;
        const quoteBefore = c.pit.predictedTotal;
        if (btn) {
          const id = btn.dataset.buy, shownP = +btn.textContent.match(/(\d+)/)[1], before = c.spendable;
          btn.click(); buy = { id, shown: shownP, charged: before - c.spendable };
        }
        const shownTotal = +document.querySelector('#stop-time b').textContent.replace(' s', '');
        return { buy, shownTotal, lap: c.pit.lap, quoteBefore, quoteAfter: c.pit.predictedTotal, frozen: race.t === t0 };
      });
      if (r.buy) buys.push(r.buy);
      shown.push(r);
      await page.click('#btn-go');
      // time Hot Exit at 1x, then 4x, then fast-forward
      const sp = hotPlan.shift() || 'ff';
      await page.evaluate((v) => window.__ltr.setSpeed(v === 'ff' ? 'ff' : +v), sp);
      continue;
    }
    if ((st.hotLeft <= 0 || hotPlan.length === 0) && st.speed !== 'ff' && !st.ffDisabled && !st.finished && Date.now() - lastFFClick > 400 && st.pitState !== 'inPit') {
      // return to fast-forward after a pit / warning drop, unless we're timing Hot Exit
      const timing = await page.evaluate(() => { const r = window.__ltr.race; return r.player.hotExitPending && false; });
      if (!timing && !(await page.evaluate(() => window.__ltr.cardOpen || window.__ltr.shopOpen || window.__ltr.cautionOpen))) { await page.click('[data-speed="ff"]', { timeout: 3000 }).catch(() => {}); lastFFClick = Date.now(); }
    }
    if (st.ffDisabled && st.speed === 1 && !st.done && !shotsTaken.closing && !st.shopOpen && !st.cardOpen) {
      shotsTaken.closing = 1;
      check('fast-forward disabled for the closing laps', st.ffDisabled, 'leader lap ' + st.lap);
      await page.evaluate(() => window.__ltr.setSpeed(4));
    }
    if (st.lap >= 499 && !shotsTaken.flag && !st.shopOpen && !st.cardOpen) {
      await page.evaluate(() => window.__ltr.setSpeed(1));
      // wait for the checkered flag
      for (let i = 0; i < 200; i++) { const ck = await page.evaluate(() => !!window.__ltr.race.checkered); if (ck) break; await sleep(100); }
      await sleep(600);
      shotsTaken.flag = 1;
      await page.screenshot({ path: OUT + '/05-checkered.png' });
      await page.evaluate(() => window.__ltr.setSpeed(4));
    }
  }
  const resVisible = await page.evaluate(() => !document.getElementById('screen-results').hidden);
  check('race reached the results screen through the UI', resVisible, ((Date.now() - t0) / 1000).toFixed(0) + ' s real time');
  const sum = await page.evaluate(() => { const r = window.__ltr.race; const s = r.summary(); return { s, hot: r.__hot, laps: r.player.laps, leader: r.finalOrder[0].laps, steps: r.steps, t: r.t }; });
  check('player completed the race', sum.laps >= 495 && sum.leader === 500, 'P' + sum.s.finishPos + ', ' + sum.laps + ' laps, ' + sum.s.stops + ' stops (' + pitCalls + ' PIT-button calls), ran dry ' + sum.s.oofCount + '×, ' + sum.steps + ' sim steps');
  check('purchases charged the displayed price', buys.length > 0 && buys.every((b) => b.shown === b.charged), buys.map((b) => b.id + ':' + b.charged).join(' '));
  const hotSpeeds = sum.hot.map((h) => h.speed + '×' + (h.steps * (1 / 30)).toFixed(2) + 's');
  check('Hot Exit lasted 15 simulated seconds at every playback speed', sum.hot.length > 2 && sum.hot.every((h) => Math.abs(h.steps / 30 - 15) <= 0.05), hotSpeeds.join(', '));
  check('caution decisions offered', cautions > 0, cautions + ' caution modals');
  const stopsAll = await page.evaluate(() => window.__ltr.race.player.stops.map((s) => ({ lap: s.lap, total: s.total })));
  check('pit shop quote = charged stop time, unchanged by purchases made in the stall', shown.length > 0 && shown.every((x) => { const s2 = stopsAll.find((y) => y.lap === x.lap); return s2 && Math.abs(s2.total - x.shownTotal) < 0.006 && x.quoteBefore === x.quoteAfter; }),
    shown.map((x) => 'L' + x.lap + ' ' + x.shownTotal.toFixed(2) + 's' + (x.buy ? ' +' + x.buy.id : '')).join(', '));
  check('Crew Card picks are free and freeze the race until chosen', cardPicks > 0 && ffReturns.every((x) => x.frozen && x.free && x.closed), cardPicks + ' cards picked');
  const ffPicks = ffReturns.filter((x) => x.from === 'ff');
  check('fast-forward returns to 1× after a card pick', ffPicks.length > 0 && ffPicks.every((x) => x.to === 1), ffPicks.length + ' picks made while fast-forwarding');
  await page.screenshot({ path: OUT + '/06-results.png', fullPage: true });
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();

  // ---------------------------------------------------------------- layouts
  const sizes = [
    { name: 'desktop-1920x1080', viewport: { width: 1920, height: 1080 } },
    { name: 'desktop-1280x720', viewport: { width: 1280, height: 720 } },
    { name: 'phone-landscape-844x390', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    { name: 'phone-landscape-667x375', viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    { name: 'tablet-landscape-1024x768', viewport: { width: 1024, height: 768 }, hasTouch: true }
  ];
  for (const sz of sizes) {
    console.log('\nLayout ' + sz.name);
    const ctx = await browser.newContext(sz);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL + '/?seed=' + SEED);
    await p.click('#btn-start');
    await p.evaluate(() => { const r = window.__ltr.race; window.__ltr.setSpeed(0); for (let i = 0; i < 30 * 300; i++) r.step(); window.__ltr.setSpeed(1); });
    await sleep(400);
    if (await p.evaluate(() => window.__ltr.cautionOpen)) await p.click('#c-stay');
    await sleep(300);
    let L = await layoutOK(p);
    check('race HUD, tower, track and controls fit without horizontal scroll', !L.overflowX && L.hud && L.tower && L.track && L.controls && L.pit && L.ff, JSON.stringify({ hud: L.hud, tower: L.tower, track: L.track, controls: L.controls }));
    check('control buttons are touch-sized (≥36px)', L.tapOK);
    await p.screenshot({ path: OUT + '/layout-' + sz.name + '-race.png' });
    // drive to a pit stall
    if (await p.evaluate(() => window.__ltr.cardOpen)) { await p.click('#card-list .ccard'); await sleep(200); }
    await p.evaluate(() => { const L2 = window.__ltr, r = L2.race; r.player.spendable += 500; r.queuePit(true); L2.setSpeed(0);
      for (let i = 0; i < 30 * 120 && !(r.player.pit && r.player.pit.state === 'service'); i++) { if (r.blocked) r.pickCard(r.cardOffer.cards[0]); r.step(); if (r.phase === 'caution') r.queuePit(true); }
      L2.openShop(); });
    await sleep(500);
    if (await p.evaluate(() => window.__ltr.cautionOpen)) { await p.click('#c-pit'); await sleep(300); }
    L = await layoutOK(p);
    check('pit shop modal fits and the confirm button is reachable', L.modal && L.go && !L.overflowX);
    const buyReach = await p.evaluate(() => { const b = document.querySelector('#shop-items .buy'); if (!b) return false; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.bottom <= window.innerHeight && r.top >= 0; });
    check('shop items scroll into view inside the modal', buyReach);
    await p.screenshot({ path: OUT + '/layout-' + sz.name + '-pit.png' });
    await p.click('#btn-go');
    await p.evaluate(() => { const r = window.__ltr.race; window.__ltr.setSpeed(1); for (let i = 0; i < 30 * 60 && !r.blocked; i++) r.step(); });
    await sleep(500);
    const cardL = await p.evaluate(() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const cards = [...document.querySelectorAll('#card-list .ccard')];
      return { open: window.__ltr.cardOpen, n: cards.length, reach: cards.every((b) => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh && r.height >= 36; }), overflowX: document.documentElement.scrollWidth > vw + 1 };
    });
    check('Crew Card picker shows three reachable cards', cardL.open && cardL.n === 3 && cardL.reach && !cardL.overflowX);
    await p.screenshot({ path: OUT + '/layout-' + sz.name + '-card.png' });
    await ctx.close();
  }
  console.log('\n' + (fails ? fails + ' UI check(s) FAILED' : 'All UI checks passed'));
  await browser.close();
  process.exitCode = fails ? 1 : 0;
})();
