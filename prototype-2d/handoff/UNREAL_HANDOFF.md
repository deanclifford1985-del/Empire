# Unreal handoff — Forge & Fire (for Fable, Thursday)

## Files to import

| File | Use |
|---|---|
| `handoff/balance.json` | The single source of numbers. Use `presets.test` for the first 3D build and keep `presets.baseline` for A/B. Also holds `rules` (precise behaviour), `scenarios` (S01–S21 acceptance tests with expected outcomes), `schema` (units and references), `fieldStatus` (confirmed/proposed/provisional per value) and `testPresetChanges`. |
| `handoff/BALANCE_CHANGELOG.md` | Which numbers are yours, which are temporary and which changed in testing, with the reasons. |
| `handoff/ai-results/*.csv/json` | Raw AI-vs-AI results to compare the 3D build against. |
| `handoff/empty_template.json` | Templates for new champions, units, buildings and upgrades. |

Use the `units` block. Distances, ranges, radii and footprints are **du**, speeds are **du/s**, times are **seconds**, and costs are integer stone/straw/wood. Colors, camera, zoom and key bindings are deliberately **not** in the file.

**Conversion (not yet confirmed):** 1 du = 10 uu (10 cm). That gives a 100 m Nexus-to-Nexus distance, 40 m platforms, a 60 × 6 m bridge and a Rat King at 2 m/s. Lock this before importing distances. If 3D movement feels slow, scale the map and speeds together so crossing *times* stay the same, because times are what the 2D test actually balanced.

## Import directly (data-driven)

- **Costs and HP:** all costs, HP, armor, attack, attack intervals, spawn intervals, strike counts, hammer bonuses and research times.
- **Construction:** each building has a `construction.method` (`hammer_strikes`, `strikes`, `timed` or `instant`), and the strike cadence is `match.strikeInterval`.
- **Upgrades:** effects as data — `periodic_replace` (every-N spawn slot), `unit_armor_set` (with `applyToExisting`) and `unit_stat_add`.
- **Passives and bonuses:** passives are a closed list in `supportedKinds.passives`, so implement exactly those. The unit bonuses are `pack_attack` and `structure_attack_add`.
- **Damage:** `max(armorDamageFloor, attack − armor)` with simultaneous application.

## Still experimental or provisional

Every `fieldStatus` row marked `provisional`, especially:

- tower base stats (the test preset has a 3 s interval)
- Barracks cost and build time (the 7 s spawn is confirmed)
- Bomb Rat HP/speed/range, Battering Ram HP/speed/armor, Firework Stand and Siege Workshop cost/build/HP
- the Rat Hut as a timed build
- wall costs and HP, and wood as a resource
- the stone-wall unlock at 4:00
- champion HP and respawn
- repair cost
- whether Shield applies to existing swordsmen
- the timeout rule
- friendly walls acting as gates.

With siege added, Lancelot wins 21/24 AI cross matches, and siege almost never destroys a tower yet (see the changelog). The Forgewarden/Stone Golem pair is experimental and currently loses every AI match.

## Where the 2D test can mislead the 3D build

- **Terrain:** the 2D canyon is flat with hard edges, and the only route is one perfectly straight bridge. Slopes, height advantage, line of sight, cliffs and narrow 3D chokepoints will all change tower coverage and crossing time.
  - Tower range is a 2D circle from the tower centre with no LOS check. In 3D, decide whether range is spherical, whether height adds range, and whether terrain blocks shots.
- **Pathing:** troops follow a 10 du grid flow field (8-directional, no corner cutting), and **units do not collide with each other**. They stack at the Nexus and in single file on the bridge.
  - Unreal navmesh with RVO or crowd avoidance will spread units out. Expect slower effective throughput on the 60 du bridge, different pile-ups at the Nexus, and different tower overkill.
  - The wall-breach rule (“breach only when no open route exists; pick the cheapest point”) must be reimplemented on navmesh, for example with a path query with walls excluded and then a fallback query with walls as high-cost areas.
- **Placement:** footprints snap to a 10 du grid, and validation rejects overlap, resource nodes, units and any building that seals off ground.
  - On uneven 3D terrain you also need slope and height checks, and a camera-relative placement preview. Mouse precision will differ.
  - The “cannot seal” check is a grid flood fill. On navmesh, use a connectivity query.
- **Camera and control:** 2D uses a top-down follow camera with WASD, right-click orders and a 25 du strike reach.
  - In third person, champions at 2 m/s will feel slower, and strike reach and facing will matter. The 1 strike/s cadence was tested as a timer, not as an animation.
  - Decide whether a strike needs facing or animation contact. Either way, keep the cadence data-driven.
- **Scale perception:** a 40 m platform may feel small in an open world. If you enlarge it, keep travel and crossing *times* (first contact about 2:20, first Nexus damage about 4:00–4:40 in the test preset) as the balance targets rather than raw distances.
- **AI:** the batch AI is a fixed build-order bot. Its results show stalls and asymmetries, not optimal play. Re-run the same seeds (`node tools/batch.js 12`) after any number change and compare with `ai-results`.

## Acceptance checks to port

Implement `scenarios` S01–S21 in `balance.json` as automated tests in Unreal. They mirror `prototype-2d/tests/run-tests.js`, which passes 29/29 in the 2D build.
