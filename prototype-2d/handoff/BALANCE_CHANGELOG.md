# Forge & Fire — balance changelog (2D prototype, v1)

Three kinds of numbers live in `balance.json`. Every leaf is tagged in `fieldStatus` and in the browser UI (`C` / `P` / `prov`).

## 1. Your confirmed mechanics — kept exactly, in both presets

| Area | Rule as implemented |
|---|---|
| Map | 1,000 du between default Nexus spots. Platforms 400 × 400 (your *proposed* first pass, tagged `P`). Two platforms joined by one bridge. |
| Nexus | 1,000 HP, 0 armor, 0 magic resist. Destroying it ends the match. 15-minute target. |
| Stone / straw | Rock holds 10 stone and yields 2 per strike. Straw bundle yields 5. |
| Construction | 1 strike per second (the opening test value). Cost charged once at placement. Range and ownership checked. Progress persists across movement and hammer switches. Incomplete towers never fire. Build/repair strikes deal 0 damage. |
| Archer Tower | 50 stone. Operational on the 30th valid strike, never on the 29th. Health Hammer strike +1 HP, Attack Hammer strike +1 attack, each +1 progress. 15/15 gives +15/+15. |
| Rat Hut | 30 straw, no hammer. One rat every 10 s after completion, marching immediately. |
| Giant Rat upgrade *(changed 2 Dec)* | **75 straw**, one purchase covers **every** Rat Hut the side owns (including huts built later). Spawn slots 5, 10, 15… of each hut are Giant Rats. |
| Barracks *(confirmed 2 Dec)* | Spawn interval **7 s**. |
| Siege *(added 2 Dec)* | Rat King: **Firework Stand → Bomb Rat**, 15 s spawn, 50 damage, dies with its bomb, faster than a rat. Lancelot: **Siege Workshop → Battering Ram**, 10 s spawn, 10 damage every 5 s to towers and buildings, super slow. Both use the siege role (towers/production first, then walls, then the Nexus). Purpose: give Health Hammer tower HP a job. |
| Units | Rat 50 HP, 10 du/s. Giant Rat 150 HP, 5 attack, +1 per two nearby rats. Swordsman 50 HP, 7 du/s, 3 damage, 2 armor, Shield → 5 armor. |
| Champions | Rat King 20 du/s, Lancelot 16 du/s. Both carry Health and Attack hammers. They gather, build and repair, and deal zero combat damage. |
| Roles | Normal units march to the Nexus, pass enemy troops and ignore towers and production. Hostile units target units. Siege units target tower/production, then walls, then the Nexus. |
| Walls | Wood first, stone later. Troops route around walls when they can, and normal troops breach only when every route is blocked. |
| Timeout | Higher remaining Nexus HP wins and equal HP draws (your *provisional* rule, editable, and logged as `decidedBy`). |

## 2. Temporary defaults (provisional) — chosen so the game runs

These are tagged `prov` everywhere. The rationale for each is in `balance.json → fieldStatus` and in the editor tab “Provisional test settings”.

- **Tower:** 200 HP, 10 attack, 120 du range, 1.0 s interval, 30 × 30 footprint.
- **Rat:** 4 attack, 8 du range, 1.0 s interval, 0 armor.
- **Giant Rat:** 10 du/s (so packs stay together), 1 armor, 10 du range, 1.0 s interval, 60 du pack radius.
- **Swordsman:** 10 du range, 1.0 s interval. The damage floor is 1. Shield **applies to already-spawned swordsmen** (`applyToExisting: true`, toggle in the editor).
- **Rat Hut:** “requires no hammer” is modelled as a **timed 15 s self-build**.
- **Barracks:** 40 straw, timed 25 s build (spawn interval is now confirmed at 7 s).
- **Walls:** Wood wall costs 10 **wood**, takes 5 strikes and has 100 HP. Stone wall costs 20 stone, takes 10 strikes, has 300 HP and 1 armor, and unlocks at 4:00. Wood is an added resource, with 6 trees per platform and 2 per strike out of 10. Both platforms get identical mirrored nodes, so both factions can obtain it.
- **Upgrades:** Shield costs 40 stone. Both Shield and Giant Rat take 30 s of research.
- **Bomb Rat:** 14 du/s, 20 HP (one tower shot kills it), 0 armor, 6 du range.
- **Battering Ram:** 4 du/s (about 250 s Nexus to Nexus), 200 HP, 3 armor, 8 du range.
- **Firework Stand / Siege Workshop:** 30 stone + 20 straw each, 20 s timed build, 150 / 200 HP.
- **Champions:** 200 HP, 0 armor, 15 s respawn. Towers shoot champions only when no troop is in range.
- **Repair:** 10 HP per strike for 1 stone. The Nexus is not repairable.
- **Economy:** 8 rocks, 10 straw bundles and 6 trees per platform. Rocks and trees respawn after 90 s, straw after 60 s. You may only gather on your own platform.
- **Other match rules:** 25 du interact range, 60 du bridge, 10 du path grid. Friendly walls act as gates for their owner. Buildings (not walls) may never seal off ground.

## 3. Values that earned a change in playtesting → **test preset**

Source: an AI-vs-AI sweep (`tools/batch.js`, plus parameter sweeps during development). **No human playtest has happened yet.** Treat these as hypotheses to confirm by hand.

| Field | Baseline → Test | Evidence |
|---|---|---|
| `archer_tower.weapon.interval` | 1.0 → **3.0 s** | Baseline: 72/72 AI matches were stalls, with both Nexuses at 1000 HP at 15:00. The firing interval was the only lever that ended stalls in the sweep (attack and range alone did not). |
| `archer_tower.weapon.attack` | 10 → **4** | Once the confirmed +15 hammer bonus applies, base attack barely matters. A 15/15 tower now does 19 per 3 s. |
| `barracks.cost.straw` | 40 → **30** | With towers fixed, Lancelot lost 10/10 cross-faction matches. Cost now matches the Rat Hut. |
| `barracks.construction.seconds` | 25 → **15** | Lancelot opened about 25 s behind. |
| `swordsman.attackInterval` | 1.0 → **0.75 s** | This matches the rat's 4 DPS at the Nexus (attack 3 stays confirmed). |

(The 7 s Barracks interval started here as a test change and is now your confirmed baseline value.)

**Result before siege (first build, for the record):**

- **Baseline:** 0/72 decided. Every match hit the timeout with both Nexuses undamaged.
- **Test:** 67/72 decided by Nexus destruction.
  - Rat King vs Lancelot across both side arrangements: Lancelot 14, Rat King 10.
  - Average first contact is 2:21 and first Nexus damage is about 4:06–4:43. Matches last about 5:30–6:00, except the Rat King mirror at 10:47.
- **Side bias:** Rules are proven mirror-symmetric by test. The remaining left/right spread (Rat King mirror 3–9) comes from the AI's per-side random delays plus the snowball dynamics, so do not read it as a map advantage.

## After the 2 Dec design changes (siege + side-wide Giant Rat + 7 s Barracks)

Same batch, test preset (`handoff/ai-results/summary.md`):

- **Lancelot now wins 21/24 cross-faction AI matches** (was 14/24). All 72 test-preset matches end by Nexus destruction.
- Baseline still stalls 72/72. The 3 s tower interval remains the stall fix.
- **Why, per match on average:**
  - Rat King builds only 1.3 Rat Huts. The 75-straw Giant Rat competes with huts for the same 50-straw-per-platform supply, and the AI splits production evenly between huts and Firework Stands.
  - Bomb Rats: 13 spawned, 6 detonated, 300 structure damage, but **0 towers destroyed**. One 19-attack shot kills a 20 HP bomber, and spread-out 50-damage hits don't finish 215 HP towers.
  - Battering Rams: 18 spawned, only 40 total damage. At 4 du/s they spend about 4 minutes under tower fire.
  - Swordsman output is unchanged by siege, and swordsmen did 989 of Lancelot's Nexus damage.
- **Bottom line:** siege rarely threatens towers yet, so Health Hammer HP still almost never matters in AI play.
- **Levers to try next (all provisional):** Bomb Rat HP or speed, Ram HP or speed, and siege building cost. The AI's even production split is a bot choice, not a rule.

## Experimental pair: Forgewarden + Stone Golem

The pair is built entirely in the data format.

- **Expected tradeoff, written before testing:** faster, longer-range towers against slow, sparse golem waves, so it should defend well but might time out.
- **AI observation:** it **lost all 24 test-preset matches and never damaged a Nexus.** Golems at 5 du/s are shot down crossing the bridge.

This supports the “slower but tougher waves need more HP or a faster cadence” reading. It also shows the editor round trip works, which is what the pair was for.

## Design-unit conversion

Not decided. Proposal: **1 du = 10 Unreal units (10 cm)**. See `UNREAL_HANDOFF.md`.
