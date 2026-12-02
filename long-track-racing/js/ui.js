/*
 * Long Track Racing — UI controller: screens, HUD, timing tower, playback,
 * caution decisions and the pit stall / shop. All game rules live in sim.js;
 * this file only reads race state and calls the race's public controls.
 */
(function () {
  'use strict';
  const cfg = window.LTR_CONFIG, Sim = window.LTRSim, R = window.LTRRender;
  const $ = (id) => document.getElementById(id);
  const fmt = (x, d) => (x == null || !isFinite(x) ? '–' : x.toFixed(d == null ? 1 : d));
  const MPH = 2.23694;
  const AB = { PUSH: 'PUSH', BALANCED: 'BAL', SAVE: 'SAVE' };

  let race = null, renderer = null;
  let speed = 1;            // 0 | 1 | 4 | 'ff'
  let resumeSpeed = 1;
  let acc = 0, lastT = performance.now();
  let eventIdx = 0, towerTab = 'live';
  let hudAt = 0, towerAt = 0;
  let shopOpen = false, cardOpen = false, cautionOpen = false, resultsTimer = null;
  let seedValue = 0;

  // ------------------------------------------------------------ screens
  function show(id) {
    ['screen-start', 'screen-race', 'screen-results'].forEach((s) => { $(s).hidden = s !== id; });
    if (id === 'screen-race') requestAnimationFrame(fitCanvas);
  }

  function randomSeed() { return (Math.floor(Math.random() * 900000) + 100000); }

  function startRace(seed) {
    seedValue = seed >>> 0;
    race = Sim.createRace(cfg, { seed: seedValue });
    if (!renderer) renderer = R.create($('track'));
    renderer.setRace(race);
    eventIdx = 0; acc = 0; shopOpen = false; cardOpen = false; cautionOpen = false;
    clearTimeout(resultsTimer); resultsTimer = null;
    $('pit-modal').hidden = true; $('caution-modal').hidden = true; $('card-modal').hidden = true;
    $('toasts').innerHTML = '';
    setSpeed(1);
    setPaceButtons();
    show('screen-race');
    try { history.replaceState(null, '', '?seed=' + seedValue); } catch (e) { /* file:// */ }
    toast('Rolling start — field takes the green at the line. Seed ' + seedValue, '');
    updateHud(true); updateTower(true);
  }

  // ------------------------------------------------------------ playback
  function ffAllowed() { return race && !race.checkered && race.leaderLaps < cfg.race.laps - cfg.playback.closingLaps; }
  function effSpeed() { return speed === 'ff' ? cfg.playback.ffSpeed : speed; }
  function setSpeed(s) {
    if (s === 'ff' && !ffAllowed()) s = 4;
    speed = s;
    if (s !== 0) resumeSpeed = s;
    document.querySelectorAll('#controls [data-speed]').forEach((b) => {
      b.setAttribute('aria-checked', String(String(s) === b.dataset.speed));
      if (b.dataset.speed === 'ff') b.disabled = !ffAllowed();
    });
  }
  function dropFF() { if (speed === 'ff') { setSpeed(1); return true; } return false; }

  function frame(now) {
    const rdt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    if (race && !$('screen-race').hidden) {
      if (!race.blocked && !race.done && speed !== 0 && !shopOpen && !cardOpen && !cautionOpen) {
        acc += rdt * effSpeed();
        let n = 0;
        while (acc >= race.dt && n < 4000) {
          race.step(); acc -= race.dt; n++;
          if (processEvents()) { acc = Math.min(acc, race.dt); break; }
          if (race.blocked || race.done) { acc = 0; break; }
        }
      } else processEvents();
      renderer.draw(Math.min(1, acc / race.dt), now / 1000);
      if (now - hudAt > 90) { updateHud(); hudAt = now; }
      if (now - towerAt > 250) { updateTower(); towerAt = now; }
      if (race.blocked && race.blocked.type === 'card' && !cardOpen && !cautionOpen) openCards();
      if (shopOpen && !canShop()) closeShop();
      if (race.done && !resultsTimer) resultsTimer = setTimeout(showResults, 2600);
    }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ events
  function processEvents() {
    let brk = false;
    while (eventIdx < race.events.length) {
      const e = race.events[eventIdx++];
      const mine = e.carId === race.player.id;
      switch (e.type) {
        case 'caution':
          banner('CAUTION', 'caution'); toast(e.text, 'caution');
          if (!race.player.finished) { openCaution(e); brk = true; }
          break;
        case 'green': banner('GREEN FLAG', 'green'); toast(e.text, 'green'); break;
        case 'oneToGo': toast('One lap to green — restart next time by', 'caution'); break;
        case 'checkered': banner('CHECKERED FLAG', 'checkered'); toast(e.text, 'green'); setSpeed(speed === 0 ? 0 : 1); break;
        case 'closing': toast(e.text + ' — fast-forward off', 'warn'); if (dropFF()) brk = true; setSpeed(speed); break;
        case 'lowFuel': toast(e.text, 'warn'); if (dropFF()) brk = true; break;
        case 'pitApproach': case 'pitCommit': if (mine) { toast(e.text, ''); if (dropFF()) brk = true; } break;
        case 'pitExit': case 'hotExit': case 'hotExitPending': case 'purchase': if (mine) toast(e.text, e.type === 'purchase' ? 'money' : ''); break;
        case 'transfer': if (mine) toast(e.text, 'money'); break;
        case 'pitStall':
          if (mine) {
            const c = race.player;
            if ((c.offers || []).some((o) => !o.sold && o.price <= c.spendable)) { openShop(); brk = true; }
            else toast('Full tank + four tires · ' + c.pit.service.toFixed(1) + ' s service · nothing affordable in the shop (' + c.spendable + ' Flags)', '');
          }
          break;
        case 'cardOffer': brk = true; break;
        case 'cardPick': if (mine) toast(e.text, 'money'); break;
        case 'oof': case 'tow': toast(e.text, 'warn'); if (mine && dropFF()) brk = true; break;
        case 'playerFinish': toast(e.text, 'green'); break;
        default: break;
      }
    }
    return brk;
  }

  let bannerTimer = null;
  function banner(text, cls) {
    const b = $('banner');
    b.textContent = text; b.className = 'show ' + cls;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.className = cls; }, cls === 'checkered' ? 6000 : 2200);
  }
  function toast(text, cls) {
    const box = $('toasts');
    const d = document.createElement('div');
    d.className = 'toast ' + (cls || '');
    d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { d.classList.add('fade'); setTimeout(() => d.remove(), 450); }, 3800);
  }

  // ------------------------------------------------------------ HUD
  function flagState() {
    if (!race) return ['START', ''];
    if (race.checkered) return ['CHECKERED', 'checkered'];
    if (race.phase === 'start') return ['ROLLING START', ''];
    if (race.phase === 'caution') return ['CAUTION · ' + race.caution.lapsLeft + ' TO GO', 'caution'];
    if (race.leaderLaps === cfg.race.laps - 1) return ['WHITE FLAG', 'white'];
    return ['GREEN', 'green'];
  }
  function gapText(g) {
    if (!g) return '–';
    if (g.leader) return 'LEADER';
    if (g.laps) return '-' + g.laps + (g.laps === 1 ? ' LAP' : ' LAPS');
    if (g.time == null) return '–';
    return '+' + g.time.toFixed(g.time < 10 ? 2 : 1);
  }
  function setText(id, txt) { const el = $(id); if (el.textContent !== txt) el.textContent = txt; }

  function updateHud(force) {
    if (!race) return;
    const c = race.player, laps = cfg.race.laps;
    setText('h-lap', Math.min(laps, Math.max(0, race.leaderLaps + 1)) + '/' + laps);
    const [ft, fc] = flagState();
    const pill = $('h-flag'); setText('h-flag', ft); pill.className = 'pill ' + fc;
    const order = race.done ? race.finalOrder : race.order;
    const idx = order.indexOf(c);
    setText('h-pos', 'P' + (idx + 1) + '/' + order.length);
    const ahead = order[idx - 1], behind = order[idx + 1];
    let gs = '';
    if (ahead) gs += '▲#' + ahead.num + ' ' + gapText(race.gapInfo(c, ahead));
    if (behind) gs += (gs ? '  ' : '') + '▼#' + behind.num + ' ' + gapText(race.gapInfo(behind, c)).replace('+', '−');
    setText('h-gaps', gs);
    // last lap & trend
    setText('h-last', c.lastLap ? c.lastLap.toFixed(2) + 's' : '–');
    const g = c.lapTimes.filter((x) => x.green).slice(-4);
    let trend = '';
    if (race.phase !== 'green') trend = 'under yellow';
    else if (g.length >= 2) {
      const lastT = g[g.length - 1].time, prev = g.slice(0, -1).reduce((a, b) => a + b.time, 0) / (g.length - 1);
      const d = lastT - prev;
      trend = (d < -0.02 ? '▲ ' : d > 0.02 ? '▼ ' : '● ') + (d > 0 ? '+' : '') + d.toFixed(2) + ' vs avg';
    }
    const te = $('h-trend'); setText('h-trend', trend); te.className = 'sub ' + (trend.startsWith('▲') ? 'up' : trend.startsWith('▼') ? 'down' : '');
    // speed + hot exit
    setText('h-speed', Math.round(c.v * MPH) + ' mph');
    const hot = $('h-hot'), hl = race.hotExitLeft(c);
    if (hl > 0) { hot.hidden = false; hot.className = 'hot'; setText('h-hot', 'HOT EXIT ' + hl.toFixed(1) + 's'); }
    else if (c.hotExitPending) { hot.hidden = false; hot.className = 'hot pending'; setText('h-hot', 'HOT EXIT @GREEN'); }
    else hot.hidden = true;
    // tires
    const grip = race.grip(c), cliff = c.st.cliff, scale = cliff + 25;
    setText('h-tires', (grip * 100).toFixed(1) + '% grip · ' + c.stintLaps + 'L');
    const tb = $('h-tirebar'), w = Math.max(0, 1 - c.wear / scale);
    tb.style.width = (w * 100).toFixed(1) + '%';
    tb.className = c.wear > cliff + 10 ? 'bad' : c.wear > cliff ? 'warn' : '';
    $('h-tirecliff').style.left = ((1 - cliff / scale) * 100).toFixed(1) + '%';
    // fuel
    const range = race.fuelRange(c);
    setText('h-fuel', c.fuel.toFixed(1) + ' gal · ' + range.toFixed(1) + ' laps @' + AB[c.pace]);
    const toGo = race.lapsToGo(c);
    let fs = '';
    if (!race.checkered && toGo > 0) {
      const oneTank = c.st.cap / race.burnPerLap(c, 'SAVE') >= toGo;
      if (oneTank) {
        const need = toGo * race.burnPerLap(c);
        const spare = c.fuel - need;
        fs = 'To lap ' + laps + ' @' + AB[c.pace] + ': ' + need.toFixed(1) + ' gal ' + (spare >= 0 ? '✓ +' + (spare / race.burnPerLap(c)).toFixed(1) + 'L spare' : '✗ short ' + (-spare).toFixed(1) + ' gal');
      } else fs = toGo + ' laps to go · tank ' + (c.st.cap / race.burnPerLap(c)).toFixed(0) + 'L';
    }
    setText('h-fuelsub', fs);
    // flags
    setText('h-bank', String(c.banked)); setText('h-spend', String(c.spendable));
    setText('h-cross', (c.lastCross ? 'L' + c.lastCross.lap + ' P' + c.lastCross.pos + ' +' + c.lastCross.award : 'Earn by crossing order') + (c.finished ? '' : ' · card @L' + c.nextCardLap));
    // pit button
    const btn = $('btn-pit'), st = race.pitState(c);
    let label = 'PIT THIS LAP', cls = 'pit', dis = false;
    if (c.finished) { label = 'FINISHED'; dis = true; }
    else if (race.checkered && st === 'none') { label = 'CHECKERED — TAKE IT HOME'; dis = true; }
    else if (st === 'queued') { label = 'PIT QUEUED · tap to cancel'; cls += ' queued'; }
    else if (st === 'committed') { label = 'COMMITTED TO PIT ROAD'; cls += ' committed'; dis = true; }
    else if (st === 'inPit' && canShop()) { label = 'OPEN PIT SHOP · service ' + Math.max(0, c.pit.tServiceEnd - race.t).toFixed(1) + 's'; cls += ' committed'; }
    else if (st === 'inPit') { label = 'ON PIT ROAD · AUTO SERVICE'; cls += ' committed'; dis = true; }
    else if (st === 'tow') { label = 'TOWING TO PITS'; dis = true; }
    if (btn.textContent !== label) btn.textContent = label;
    btn.className = cls; btn.disabled = dis;
    btn.setAttribute('aria-pressed', String(st === 'queued' || st === 'committed'));
    if (force) setPaceButtons();
    const ffb = document.querySelector('#controls [data-speed="ff"]');
    if (ffb) ffb.disabled = !ffAllowed();
    if (speed === 'ff' && !ffAllowed()) setSpeed(1);
  }

  function setPaceButtons() {
    document.querySelectorAll('#controls [data-pace]').forEach((b) => b.setAttribute('aria-checked', String(race && race.player.pace === b.dataset.pace)));
  }

  // ------------------------------------------------------------ tower
  function chip(c) {
    return '<span class="n" style="background:' + c.colors.body + ';color:' + c.colors.num + '">' + c.num + '</span>';
  }
  function updateTower(force) {
    if (!race) return;
    const list = $('tower-list');
    let html = '';
    if (towerTab === 'live') {
      setText('tower-title', race.done ? 'FINAL CLASSIFICATION' : 'RUNNING ORDER · GAP TO LEADER');
      for (const r of race.standings()) {
        const c = r.car;
        let tag = '';
        if (r.status === 'PIT') tag = '<span class="tag pit">PIT</span>';
        else if (r.status === 'FIN') tag = '<span class="tag fin">FIN</span>';
        else if (r.status === 'TOW') tag = '<span class="tag tow">TOW</span>';
        else if (r.status === 'OOF') tag = '<span class="tag oof">OOF</span>';
        else if (r.status === 'SPIN') tag = '<span class="tag spin">SPIN</span>';
        let gap = gapText(r.gap);
        if (r.gap.laps) gap = '<span class="tag down">' + gap.replace(' LAPS', 'L').replace(' LAP', 'L') + '</span>';
        html += '<li class="' + (c.isPlayer ? 'me' : '') + '"><span class="p">' + r.pos + '</span>' + chip(c) +
          '<span class="nm">' + c.short + '</span><span class="g">' + gap + tag + '</span></li>';
      }
    } else {
      const k = Math.max(1, race.leaderLaps);
      const lo = race.lapOrder[k] || [];
      setText('tower-title', 'LAP ' + k + ' · CROSSING ORDER · FLAGS');
      lo.forEach((id, i) => {
        const c = race.cars[id];
        html += '<li class="' + (c.isPlayer ? 'me' : '') + '"><span class="p">' + (i + 1) + '</span>' + chip(c) +
          '<span class="nm">' + c.short + '</span><span class="g">+' + (cfg.flags.payouts[i] || 0) + ' ⚑</span></li>';
      });
      race.cars.filter((c) => lo.indexOf(c.id) < 0).forEach((c) => {
        html += '<li class="' + (c.isPlayer ? 'me' : '') + '"><span class="p">·</span>' + chip(c) + '<span class="nm">' + c.short + '</span><span class="g muted">' + (c.laps < k ? 'L' + Math.max(0, c.laps) : '') + '</span></li>';
      });
    }
    if (list.innerHTML !== html) list.innerHTML = html;
  }

  // ------------------------------------------------------------ caution modal
  function openCaution(e) {
    const c = race.player;
    cautionOpen = true;
    $('caution-modal').hidden = false;
    $('caution-text').textContent = race.caution ? race.caution.reason + '. ' + race.caution.laps + ' laps under yellow; pit road is open.' : e.text;
    const st = race.pitState(c);
    const range = race.fuelRange(c), toGo = race.lapsToGo(c);
    const greenLoss = cfg.pit.transitTime + race.serviceTime(c) - race.pit.D / 50;
    const yellowLoss = cfg.pit.transitTime + race.serviceTime(c) - race.pit.D / cfg.caution.paceSpeed;
    const pass = Sim.mod(c.prog, race.L) >= race.pit.sCommit;
    $('caution-info').innerHTML =
      'You: P' + c.pos + ' · fuel ' + c.fuel.toFixed(1) + ' gal (' + range.toFixed(1) + ' laps) · tires ' + c.stintLaps + ' laps, grip ' + (race.grip(c) * 100).toFixed(1) + '%<br>' +
      'Laps to go: ' + toGo + (range >= toGo ? ' — fuel is enough to finish' : '') + '<br>' +
      'Track position lost to a full stop: ≈' + yellowLoss.toFixed(0) + ' s under yellow vs ≈' + greenLoss.toFixed(0) + ' s under green' +
      (pass && st === 'none' ? '<br><b>Already past the commit line — you would pit at the next entry.</b>' : '');
    const pitB = $('c-pit'), stayB = $('c-stay');
    pitB.disabled = !(st === 'none' || st === 'queued') || c.finished;
    stayB.disabled = st === 'committed' || st === 'inPit';
    pitB.textContent = st === 'queued' ? 'KEEP PIT CALL' : 'PIT UNDER CAUTION';
    stayB.textContent = st === 'committed' || st === 'inPit' ? 'ALREADY PITTING' : 'STAY OUT';
    if (st === 'committed' || st === 'inPit' || st === 'tow') { stayB.disabled = false; stayB.textContent = 'CONTINUE'; }
    setTimeout(() => pitB.disabled ? stayB.focus() : pitB.focus(), 0);
  }
  function closeCaution(pit) {
    const st = race.pitState();
    if (st === 'none' || st === 'queued') race.queuePit(pit);
    cautionOpen = false;
    $('caution-modal').hidden = true;
    if (pit) toast('Pit call in — pitting under caution', '');
    updateHud();
  }

  // ------------------------------------------------------------ pit shop (service is automatic)
  function canShop() {
    const c = race && race.player;
    return !!(c && c.mode === 'pit' && c.pit && (c.pit.state === 'service' || c.pit.state === 'stall') && c.offers && c.offers.length);
  }
  function openShop() {
    if (!canShop()) return;
    shopOpen = true;
    $('pit-modal').hidden = false;
    renderShop();
    setTimeout(() => $('btn-go').focus(), 0);
  }
  function closeShop() {
    shopOpen = false;
    $('pit-modal').hidden = true;
    updateHud(true);
  }

  function renderShop() {
    const c = race.player, p = c.pit;
    if (!p) { closeShop(); return; }
    $('pit-sub').textContent = 'Stop ' + c.pitStops + ' · lap ' + (c.laps + 1) + ' · running P' + c.pos + (race.phase === 'caution' ? ' · under caution' : ' · green flag');
    $('pit-spend').textContent = c.spendable;
    $('pit-transfer').textContent = c.lastTransfer ? '+' + c.lastTransfer + ' banked Flags transferred on arrival' : 'No banked Flags this stop';
    const a = p.arrival || { fuel: c.fuel, wear: 0 };
    const doneIn = Math.max(0, p.tServiceEnd - race.t);
    $('svc-summary').innerHTML =
      'Fuel: arrived with ' + a.fuel.toFixed(1) + ' gal → <b>full ' + c.st.cap.toFixed(1) + ' gal</b> (' + (c.st.cap / race.burnPerLap(c)).toFixed(1) + ' laps @' + AB[c.pace] + ')<br>' +
      'Tires: wear ' + a.wear.toFixed(0) + ' → <b>four new tires</b>, grip 100%<br>' +
      'Crew service <b>' + p.service.toFixed(2) + ' s</b>' + (p.service < 12 - 1e-9 ? ' <span class="save">(−' + (12 - p.service).toFixed(2) + ' s from crew upgrades and Quick Service)</span>' : '') +
      '<br>' + (p.state === 'service' ? 'Car released in ' + doneIn.toFixed(1) + ' s of race time' : '') +
      '<br><span class="muted">Shopping pauses the race. Crew upgrades bought now apply from your next stop.</span>';
    $('stop-time').innerHTML = 'Entry ' + p.Tin.toFixed(2) + ' s + service ' + p.service.toFixed(2) + ' s + exit ' + p.Tout.toFixed(2) + ' s = <b>' + p.predictedTotal.toFixed(2) + ' s</b> entry → exit · Crew Card at the merge';
    const offers = c.offers || [];
    $('shop-items').innerHTML = offers.length ? offers.map((o) => {
      const d = race.describeItem(c, o.id), it = race.items[o.id];
      const lvl = it.kind === 'relic' ? 'Relic' : (it.kind === 'crew' ? 'Crew' : 'Part') + ' · L' + o.level + '/' + d.maxLevel;
      const afford = c.spendable >= o.price;
      return '<div class="item ' + it.kind + (o.sold ? ' sold' : '') + '"><div class="top"><span class="nm">' + it.name + '</span><span class="kind">' + lvl + '</span></div>' +
        '<div class="muted" style="font-size:.74rem">' + it.blurb + '</div>' +
        (o.sold ? '<ul><li>Installed</li></ul>' : '<ul>' + d.lines.map((l) => '<li>' + l + '</li>').join('') + '</ul>') +
        '<button type="button" class="buy" data-buy="' + o.id + '" ' + (o.sold || !afford ? 'disabled' : '') + '>' +
        (o.sold ? 'INSTALLED' : 'BUY · ' + o.price + ' ⚑' + (afford ? '' : ' (need ' + (o.price - c.spendable) + ')')) + '</button></div>';
    }).join('') : '<p class="muted">No offers.</p>';
    $('build').innerHTML = buildHtml(c);
  }

  function buildHtml(c) {
    const parts = [];
    cfg.items.forEach((it) => {
      const lv = c.levels[it.id];
      if (lv) parts.push('<span class="' + it.kind + '">' + it.name + (it.kind === 'relic' ? '' : ' L' + lv) + '</span>');
    });
    cfg.cards.pool.forEach((k) => { const n = c.cards[k.id]; if (n) parts.push('<span class="card">' + k.name + ' ×' + n + '</span>'); });
    return parts.length ? parts.join('') : '<span>Stock car — no upgrades yet</span>';
  }

  // ------------------------------------------------------------ crew cards
  function openCards() {
    const offer = race.cardOffer;
    if (!offer) return;
    cardOpen = true;
    const c = race.player;
    $('card-sub').textContent = offer.sources.join(' + ') + ' · free pick · next scheduled card at lap ' + c.nextCardLap;
    $('card-list').innerHTML = offer.cards.map((id, k) => {
      const d = race.describeCard(c, id);
      return '<button type="button" class="ccard' + (d.rare ? ' rare' : '') + '" data-card="' + id + '">' +
        '<span class="cstat">' + d.stat + '</span><span class="cname">' + d.name + '</span><span class="cblurb">' + d.blurb + '</span>' +
        '<ul>' + d.lines.map((l) => '<li>' + l + '</li>').join('') + '</ul><span class="ckey">' + (k + 1) + '</span></button>';
    }).join('');
    $('card-modal').hidden = false;
    setTimeout(() => { const b = document.querySelector('#card-list .ccard'); if (b) b.focus(); }, 0);
  }
  function chooseCard(id) {
    if (!race.cardOffer) return;
    const r = race.pickCard(id);
    if (!r.ok) { toast(r.reason, 'warn'); return; }
    cardOpen = false;
    $('card-modal').hidden = true;
    if (speed === 'ff') setSpeed(1); // let the player watch the car get back up to speed
    updateHud(true);
  }

  // ------------------------------------------------------------ results
  function showResults() {
    const c = race.player, s = race.summary(c), fo = race.finalOrder;
    const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    $('res-title').textContent = 'You finished ' + ord(s.finishPos);
    $('res-sub').textContent = 'Seed ' + race.seed + ' · ' + cfg.race.laps + ' laps · ' + s.cautions + ' cautions · winner #' + fo[0].num + ' ' + fo[0].name;
    const t = (x) => x == null ? '–' : Math.floor(x / 3600) + ':' + String(Math.floor(x % 3600 / 60)).padStart(2, '0') + ':' + (x % 60).toFixed(1).padStart(4, '0');
    const stats = [
      ['FINISH', 'P' + s.finishPos + ' / ' + fo.length], ['LAPS', s.laps], ['RACE TIME', t(s.raceTime)], ['PIT STOPS', s.stops + ' (' + s.cautionStops + ' yellow)'],
      ['PIT ROAD TIME', s.pitRoadTime.toFixed(1) + ' s'], ['LAPS CROSSED 1ST', s.lapsFirst], ['FLAGS EARNED', s.flagsEarned], ['FLAGS SPENT', s.flagsSpent],
      ['BEST LAP', s.bestLap ? s.bestLap.toFixed(3) + ' s' : '–'], ['AVG GREEN LAP', s.avgGreenLap ? s.avgGreenLap.toFixed(3) + ' s' : '–'], ['GRID', 'P' + s.grid]
    ];
    $('res-stats').innerHTML = stats.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('');
    $('res-build').innerHTML = buildHtml(c);
    // insights
    const ins = [];
    const avgStint = s.stints.length ? (s.stints.reduce((a, b) => a + b, 0) / s.stints.length) : 0;
    ins.push('You ran ' + s.stints.length + ' stints averaging ' + avgStint.toFixed(1) + ' laps and spent ' + s.pitRoadTime.toFixed(0) + ' s on pit road (' + s.cautionStops + ' of ' + s.stops + ' stops under yellow, where the field is slower and a stop costs less track position).');
    const winner = fo[0], ws = race.summary(winner);
    if (winner !== c) ins.push('The winner #' + winner.num + ' (' + (winner.profile ? winner.profile.label.toLowerCase() : '') + ') made ' + ws.stops + ' stops, spent ' + ws.pitRoadTime.toFixed(0) + ' s on pit road and averaged ' + (ws.avgGreenLap || 0).toFixed(3) + ' s on green laps vs your ' + (s.avgGreenLap || 0).toFixed(3) + ' s.');
    ins.push('Flags: crossed first on ' + s.lapsFirst + ' laps; ' + s.flagsEarned + ' earned, ' + s.flagsSpent + ' spent, ' + s.flagsUnspent + ' left unspent.');
    if (s.purchases.length) ins.push('Purchases: ' + s.purchases.map((p) => race.items[p.id].name + ' (lap ' + p.lap + ', ' + p.price + ')').join('; ') + '.');
    const nCards = Object.values(s.cards).reduce((a, b) => a + b, 0);
    if (nCards) ins.push('Crew Cards: ' + nCards + ' free picks (' + cfg.cards.pool.filter((k) => s.cards[k.id]).map((k) => k.name + ' ×' + s.cards[k.id]).join(', ') + '); final card interval ' + s.cardInterval + ' laps.');
    if (s.oofCount) ins.push('You ran out of fuel ' + s.oofCount + ' time(s); the tow cost about ' + s.towLoss.toFixed(0) + ' s before pit entry.');
    $('res-insights').innerHTML = ins.map((x) => '<li>' + x + '</li>').join('');
    // stops table
    $('res-stops').innerHTML = '<tr><th>#</th><th>LAP</th><th>FLAG</th><th>ARRIVED</th><th>ADDED</th><th>SERVICE</th><th>TOTAL</th></tr>' +
      c.stops.map((p, i) => '<tr><td>' + (i + 1) + '</td><td>' + p.lap + '</td><td>' + (p.underCaution ? 'Yellow' : 'Green') + (p.towed ? ' (tow)' : '') + '</td><td>' + (p.arrival ? p.arrival.fuel.toFixed(1) + ' gal, wear ' + p.arrival.wear.toFixed(0) : '–') + '</td><td>+' + p.plan.fuelAdd.toFixed(1) + ' gal, 4 tires</td><td>' + p.service.toFixed(2) + ' s</td><td>' + p.total.toFixed(2) + ' s</td></tr>').join('');
    $('res-standings').innerHTML = '<tr><th>POS</th><th>CAR</th><th>DRIVER</th><th>LAPS</th><th>STOPS</th><th>1ST</th><th>FLAGS</th></tr>' +
      fo.map((x) => '<tr class="' + (x.isPlayer ? 'me' : '') + '"><td>' + x.finishPos + '</td><td>' + chip(x).replace('class="n"', 'class="n" style="display:inline-block;min-width:26px;text-align:center;border-radius:3px;font-family:var(--mono);font-weight:900;font-size:.7rem;padding:0 3px;') + '</td><td>' + x.name + (x.profile ? ' <span class="muted">· ' + x.profile.label + '</span>' : '') + '</td><td>' + x.laps + '</td><td>' + x.stops.length + '</td><td>' + x.lapsFirst + '</td><td>' + x.flagsEarned + '</td></tr>').join('');
    show('screen-results');
  }

  // ------------------------------------------------------------ layout
  function fitCanvas() {
    const st = $('stage'), cv = $('track');
    const w = st.clientWidth, h = st.clientHeight;
    if (!w || !h) return;
    let sc = Math.min(w / 640, h / 360);
    if (sc >= 2) sc = Math.max(2, Math.floor(sc * 4) / 4);
    cv.style.width = Math.floor(640 * sc) + 'px';
    cv.style.height = Math.floor(360 * sc) + 'px';
  }

  // ------------------------------------------------------------ wiring
  function init() {
    R.drawLogo($('logo'));
    const qs = new URLSearchParams(location.search);
    $('seed').value = qs.get('seed') || randomSeed();
    $('seed-rand').onclick = () => { $('seed').value = randomSeed(); };
    $('btn-start').onclick = () => startRace(parseInt($('seed').value, 10) || randomSeed());
    $('btn-again').onclick = () => startRace(seedValue);
    $('btn-new').onclick = () => { $('seed').value = randomSeed(); show('screen-start'); };
    document.querySelectorAll('#controls [data-pace]').forEach((b) => { b.onclick = () => { race.setPace(b.dataset.pace); setPaceButtons(); }; });
    document.querySelectorAll('#controls [data-speed]').forEach((b) => { b.onclick = () => setSpeed(b.dataset.speed === 'ff' ? 'ff' : +b.dataset.speed); });
    $('btn-pit').onclick = () => { const st = race.pitState(); if (st === 'inPit') { openShop(); return; } race.queuePit(st === 'none'); updateHud(); };
    $('c-pit').onclick = () => closeCaution(true);
    $('c-stay').onclick = () => closeCaution(race.pitState() === 'committed' || race.pitState() === 'inPit');
    $('tab-live').onclick = () => { towerTab = 'live'; $('tab-live').setAttribute('aria-selected', 'true'); $('tab-lap').setAttribute('aria-selected', 'false'); updateTower(true); };
    $('tab-lap').onclick = () => { towerTab = 'lap'; $('tab-lap').setAttribute('aria-selected', 'true'); $('tab-live').setAttribute('aria-selected', 'false'); updateTower(true); };
    $('card-list').onclick = (e) => { const b = e.target.closest('[data-card]'); if (b) chooseCard(b.dataset.card); };
    $('shop-items').onclick = (e) => {
      const b = e.target.closest('[data-buy]'); if (!b) return;
      const r = race.purchase(b.dataset.buy);
      if (!r.ok) toast(r.reason, 'warn');
      renderShop();
    };
    $('btn-go').onclick = closeShop;
    window.addEventListener('keydown', (e) => {
      if (!race || $('screen-race').hidden || e.target.tagName === 'INPUT') return;
      if (cardOpen) { const n = +e.key; if (n >= 1 && n <= 3 && race.cardOffer && race.cardOffer.cards[n - 1]) chooseCard(race.cardOffer.cards[n - 1]); return; }
      if (shopOpen) { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); closeShop(); } return; }
      if (cautionOpen) { if (e.key === 'p' || e.key === 'P') closeCaution(true); else if (e.key === 'Escape' || e.key === 's' || e.key === 'S') closeCaution(false); return; }
      const k = e.key.toLowerCase();
      if (k === '1') race.setPace('PUSH'); else if (k === '2') race.setPace('BALANCED'); else if (k === '3') race.setPace('SAVE');
      else if (k === 'p') { race.queuePit(race.pitState() === 'none'); }
      else if (k === ' ') { e.preventDefault(); setSpeed(speed === 0 ? resumeSpeed || 1 : 0); }
      else if (k === 'f') setSpeed(speed === 'ff' ? 1 : 'ff');
      else if (k === '4') setSpeed(4);
      else return;
      setPaceButtons(); updateHud();
    });
    window.addEventListener('resize', fitCanvas);
    if (window.ResizeObserver) new ResizeObserver(fitCanvas).observe($('stage'));
    requestAnimationFrame(frame);
    // debug / test handle
    window.__ltr = {
      get race() { return race; }, startRace, setSpeed, get speed() { return speed; }, closeCaution, closeShop, openShop, chooseCard,
      get shopOpen() { return shopOpen; }, get cardOpen() { return cardOpen; }, get cautionOpen() { return cautionOpen; }
    };
  }

  init();
})();
