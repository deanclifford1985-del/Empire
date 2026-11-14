# Warcraft III competitive gameplay mechanics (TFT / Reforged 1v1) — skill ceiling, balance, ladder, viewership

Researcher note on source access (applies to every section): Liquipedia, Esports Charts (escharts.com), Streams Charts, and Wowpedia all refused fetches (403/402). Several archived classic.battle.net strategy pages returned 404. Where a figure comes only from a search-result snippet rather than a page I read in full, it is marked **[SNIPPET ONLY]**. Anything in a "Gaps" list is NOT sourced and must not be stated as fact.

## Heroes: experience, levels, items, tavern heroes, town portals, cost of losing a hero

### Takeaway
The hero system is a second, non-economic resource race: XP thresholds are steep, creeps stop giving XP at level 5, and enemy hero kills are worth 100–800 XP each, so the route to the level-6 ultimate runs through fighting the opponent rather than farming. Hero death is doubly punishing (opponent gains XP; you pay gold and up to ~110 seconds of revive time), and the single free Town Portal scroll is the main insurance against it.

### Cited Findings
- Maximum of 3 heroes; the first is free (costs 5 food) and comes with a free Town Portal scroll and a skill point; the second requires tier 2 (Keep-equivalent) and the third tier 3; additional heroes cost resources and do not come with a scroll. Heroes carry up to 6 items; max hero level is 10 — [Blizzard classic Battle.net, Hero basics](https://classic.battle.net/war3/basics/heroes.shtml)
- Cumulative XP needed per level: L2 200, L3 500, L4 900, L5 1,400, L6 2,000, L7 2,700, L8 3,500, L9 4,400, L10 5,400 — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- XP for killing an enemy hero, by victim level: 100 / 120 / 160 / 220 / 300 / 400 / 500 / 600 / 700 / 800 for levels 1–10 — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- XP for killing a normal unit by unit level 1–10: 25, 40, 60, 85, 115, 150, 190, 235, 285, 340 (formula F(1)=25, F(x)=F(x-1)+5x+5). Summoned units give 50% — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml); [Warcraft Wiki, Hero unit](https://warcraft.wiki.gg/wiki/Hero_unit)
- Creep XP is scaled down by hero level and cut off entirely at level 5: 80% at hero level 1, 70% at level 2, then 62% / 55% at levels 3 / 4 and 0% at level 5+ per Blizzard's page — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml); the Warcraft Wiki instead gives 60% / 50% for levels 3 / 4 — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Hero_unit). (Conflict unresolved; both agree on 80/70 and the hard 0% at level 5.) Blizzard's worked example: a level-4 hero killing a level-7 creep gets 55% of 190 = 104 XP.
- "Heroes above level 5 gain XP only from units controlled by other players" — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml). The creep-XP reduction exists only in The Frozen Throne, not Reign of Chaos — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Hero_unit)
- Solo-hero bonus: a player with only one hero (dead heroes count) gets +15% XP at tier 2 and +30% at tier 3, on all XP — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- XP is split evenly between nearby heroes; towers and attacking buildings grant XP to heroes — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- Each hero has three regular skills (each upgradable twice) and one ultimate unlocked at level 6 — [Corerunner, "Warcraft III Review", Felix Roth, 5 Aug 2026](https://www.corerunner.net/p/warcraft-iii-review)
- Revival: gold cost = original cost x (0.40 + 0.10 x (level-1)), capped; Altar maximum 550 gold / 0 lumber; revival time = original time x level x 0.65, capped (page states a 110-second cap); Altar revive returns the hero with full HP and 100 mana. Tavern revive is instant but far more expensive (max 1,105 gold and 260 lumber) and returns the hero at 50% HP and 0 mana — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml); instant tavern revive confirmed by [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Hero_unit)
- Attributes: HP = 100 + 25 x Strength; mana = 15 x Intelligence; armor = -2 + 0.3 x Agility; each Agility point shortens attack cooldown by 2%; +1 damage per primary-attribute point — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- Heroes are spell-resistant: spell damage against heroes is reduced by 30%, and many disables last a shorter time on heroes than on units — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml); patch 1.15 (2004) changed this from 25% to 30% — [Warcraft Wiki, armor and attack types](https://warcraft.wiki.gg/wiki/Warcraft_III_armor_and_attack_types)
- The Tavern (neutral building, Frozen Throne) sells neutral heroes to any race; patch 1.15 raised neutral hero lumber cost from 100 to 135 — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Hero_unit)
- Town Portal scroll: 5-second channel during which the hero "cannot be attacked or stunned" and which cannot be aborted; teleports hero and nearby troops to a chosen friendly town hall; shop stock maximum 2. History: activation delay 0 -> 3 s in patch 1.07 (2003), then 3 -> 5 s in patch 1.10 (TFT) — [Warcraft Wiki, Scroll of Town Portal (Warcraft III)](https://warcraft.wiki.gg/wiki/Scroll_of_Town_Portal_(Warcraft_III))
- Town Portal price: 350 gold per [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review); the Warcraft Wiki page extraction returned "162 gold" — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Scroll_of_Town_Portal_(Warcraft_III)). Conflict; 350 matches the long-standing melee shop price, and 162 may be a mis-read field. Treat price as 350 with a caveat.
- Only heroes can use items, so an army group without a hero cannot portal home — [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review)
- Items: categories are Permanent, Charged, Consumed/Power-up, Artifact and purchasable; each item has a level. Examples of power-ups dropped by creeps: Tome of Experience (level 2, +100 XP), Tome of Strength/Agility/Intelligence (+1), Manual of Health (+50 HP), Rune of Healing (250 HP area heal), Rune of Lesser Resurrection (revives 1 unit) — [Blizzard classic Battle.net, Hero items/power-ups](https://classic.battle.net/war3/basics/heroitemspowerups.shtml)
- Creep drops are defined per camp by item level and class (e.g. "level-4 permanent", "level-6 charged"), with the specific item rolled randomly within that class; Blizzard map patches tuned these camp by camp — e.g. a Twisted Meadows level-4 drop changed from charged to permanent, a Tirisfal Glades drop lowered from level 7 to level 5, another drop narrowed from "any level-6" to "charged level-6" — Blizzard patch notes mirrored at [Scribd](https://www.scribd.com/document/29174922/Patch) and [WorthPlaying](https://www.worthplaying.com/article/2010/1/22/patch/71767-warcraft-3-roc-tft-v124d-update-patches-available-now/) **[SNIPPET ONLY]**
- A 2026 community statement on patch 2.0.4 raised concern about "Tavern Hero dominance" in the current meta (fan post, not official) — [Blizzard forums, Statement on Patch 2.0.4](https://us.forums.blizzard.com/en/warcraft3/t/statement-on-warcraft-iii-reforged-patch-204/37681) **[SNIPPET ONLY]**

### Inferences
- Because 1,400 XP (level 5) is reachable from creeps but the remaining 600 XP to level 6 must come from enemy units/heroes, the design forces interaction exactly at the point where ultimates become available. A single kill of a level-5 enemy hero (300 XP) is half that gap.
- Hero kills are a compounding swing: killing a level-3 hero gives 160 XP (40% of the 400 XP needed to go from level 3 to 4), while the victim pays roughly 40–60% of hero cost plus revive time, during which their army has no hero abilities, no item use and no Town Portal.
- The solo-hero XP bonus (+15%/+30%) is a built-in trade-off between one high-level hero and a three-hero lineup — a strategy axis absent in StarCraft.
- Randomised drops within a fixed level/class band add controlled variance: both players know the tier of reward a camp gives, not the exact item.

### Gaps
- Hero choice per race and per matchup (e.g. which first heroes are standard in each matchup in 2026) — no fetchable source; Liquipedia blocked. Not stated here to avoid relying on memory.
- Exact XP sharing radius, and full item drop tables by level class — not found on accessible pages.
- Whether Reforged-era patches changed the creep XP percentages (which could explain the 62/55 vs 60/50 conflict) — unverified.

## Micro: time-to-kill, unit saving, focus fire, surround, dispel, APM

### Takeaway
WC3's small, expensive armies (typically 6–24 units under a 100-food cap) and durable units make each unit individually worth saving, so skill is expressed in fight micro rather than production volume. I could not source hard APM figures for named top players.

### Cited Findings
- Players typically command "somewhere between 6 and 24 army units"; supply cap is 100 versus 200 in StarCraft, with high per-unit supply costs — [Corerunner review, Aug 2026](https://www.corerunner.net/p/warcraft-iii-review)
- "In StarCraft, being good at micro was a nice bonus, while being good at macro was a prerequisite. In Warcraft III, the macro part is simple, so we can put all of our focus on the micro." — [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review)
- Grubby (c. 2015 interview): "WarCraft III has more limited options in terms of timings and army compositions than StarCraft II ... but has more options in terms of item and shop choices, hero choices, and fighting micro decisions. However over the whole it's easier to execute than StarCraft II (perhaps everything except in-combat micro, this is difficult to quantify in WC3)." — [GosuGamers, Grubby interview](https://gosugamers.net/heroesofthestorm/features/38504-grubby-interview-i-try-to-have-the-most-positive-effect-on-the-entire-game-outcome)
- Community framing that SC micro "isn't as much about 'saving units' as it was in Warcraft 3", and that heroes "with their multiple abilities and large number of hitpoints, are perfect for microing" — forum/blog opinion via [Blizzard forums, "What does WC3 do better than SC?"](https://us.forums.blizzard.com/en/warcraft3/t/what-does-wc3-do-better-than-sc/7346) and [TL.net blog](https://tl.net/blogs/316508-hmmm-warcraft-iii) **[SNIPPET ONLY; opinion]**
- Creeps of level 7+ "prioritize injured units and Heroes", i.e. even the neutral AI punishes failure to pull back wounded units — [Warcraft Wiki, Creep](https://warcraft.wiki.gg/wiki/Creep)
- Runes that drop from creeps create micro decisions mid-fight: Rune of Healing heals 250 HP in an area; Rune of Lesser Resurrection revives one dead unit — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroitemspowerups.shtml)
- Dispel matters because summons are XP liabilities as well as damage: summoned units yield 50% of normal kill XP to the enemy, and the Rune of Dispel Magic deals 250 damage to summoned units — [Blizzard classic Battle.net heroes](https://classic.battle.net/war3/basics/heroes.shtml); [items page](https://classic.battle.net/war3/basics/heroitemspowerups.shtml)
- Puppey (Dota 2 pro, ex-WC3) is quoted saying "I'm still not good at micro in comparison to Grubby, I'm not close" — headline from [EscoreNews](https://escorenews.com/en/dota-2/news/49396-puppey-i-m-still-not-good-at-micro-in-comparison-to-grubby-i-m-not-close) **[SNIPPET ONLY]**
- There is no standard definition of "effective" APM; APM is usually reported unfiltered — [Wikipedia, Actions per minute](https://en.wikipedia.org/wiki/Actions_per_minute) **[SNIPPET ONLY]**

### Inferences
- Unit-saving has a double payoff unique to WC3: a unit pulled back at low HP denies the enemy hero XP (25–340 per unit depending on level) as well as preserving the gold, and under upkeep the replacement cost is effectively higher than the sticker price.
- Because heroes take only 50% damage from Pierce, Magic and Siege attacks (see armor table below) and 70% from spells, killing a hero requires deliberate tools — surrounds, stuns, slows, nukes — rather than incidental army damage, which is why hero kills are discrete "plays".

### Gaps
- Typical APM of Moon, Happy, Lyn, 120, Fortitude vs average ladder players: no reliable source found. Search returned only general APM definitions. Do not cite numbers.
- Specific mechanics pages for surround/body-block, Staff of Preservation/Staff of Teleportation saves, Orc burrows, Human militia (call to arms), Night Elf moon wells: the archived Blizzard "advanced basics" pages returned 404 and Liquipedia was blocked. These mechanics exist but I have no fetched source with numbers.
- No sourced unit HP / time-to-kill comparison table between WC3 and StarCraft.

## Macro and strategy: creeping, expansions, tech, armor/attack table, map features, day/night

### Takeaway
Macro is deliberately light (five workers per mine, usually zero or one expansion), so strategic depth sits in creep routing, tech timing, and the attack-type/armor-type matrix, which makes army composition a rock-paper-scissors layer with multipliers ranging from 35% to 200%.

### Cited Findings
- Attack type vs armor type damage multipliers (The Frozen Throne table, as presented as current) — [Warcraft Wiki, Warcraft III armor and attack types](https://warcraft.wiki.gg/wiki/Warcraft_III_armor_and_attack_types):

| Attack \ Armor | Heavy | Medium | Light | Unarmored | Fortified | Hero |
|---|---|---|---|---|---|---|
| Normal | 100% | 150% | 100% | 100% | 70% | 100% |
| Piercing | 90% | 75% | 200% | 150% | 35% | 50% |
| Magic | 200% | 75% | 125% | 100% | 35% | 50% |
| Siege | 100% | 50% | 100% | 150% | 150% | 50% |
| Hero | 100% | 100% | 100% | 100% | 50% | 100% |
| Chaos | 100% | 100% | 100% | 100% | 100% | 100% |

- Spells do 70% damage to Hero armor; Divine armor takes 5% from everything except Chaos — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Warcraft_III_armor_and_attack_types)
- The matrix was itself a balance lever: patch 1.06 (June 2003) added the Hero and Magic attack types and the Unarmored armor type (heroes had used Normal, casters Pierce/Light). The Reign of Chaos table differed markedly (e.g. Pierce 150% vs Heavy) — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Warcraft_III_armor_and_attack_types). A search snippet of a "Reforged-era" guide lists Normal vs Fortified as 35% rather than 70% — [RankedBoost weakness chart](https://rankedboost.com/warcraft-3/weakness-chart/) **[SNIPPET ONLY; conflicts with wiki; low-quality aggregator]**
- Economy: five workers per gold mine is optimal; four to eight on lumber. Expansions matter less than in StarCraft — "players often don't expand, and if they do, usually only once" — [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review)
- Creeping: heroes can only reach level 5 from neutral creeps; "creep routes matter because creeps differ in strength and item drops"; the early game is more active than StarCraft's because of it — [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review)
- Creep behaviour: levels run 1–10; most creeps sleep at night and "do not automatically acquire targets while asleep" (wake when attacked); exceptions that never sleep include golems, sea elementals, adult dragons, bandits and most undead/demonic creeps; acquisition range commonly 200 or 500; creeps leash back to camp; a whole camp joins when one member is attacked; level 6+ creeps have hero-style magic resistance; level 7+ deal Chaos damage, target injured units and heroes, and flee towers below 60% health — [Warcraft Wiki, Creep](https://warcraft.wiki.gg/wiki/Creep)
- Since patch 1.03 (Oct 2002) creeps above level 6 deal Chaos damage (full damage to all armor types) — [Warcraft Wiki](https://warcraft.wiki.gg/wiki/Warcraft_III_armor_and_attack_types)
- Day/night interacts with race design: Night Elf heroes have 0.5 base HP regeneration but only regenerate at night; Undead heroes have 2.0 base regeneration but only on blight; Human/Orc/most neutral heroes 0.25 at all times — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)
- Neutral map features are part of the map's strategic identity: Mercenary Camp stock depends on the map tileset; map patches changed which creeps guard Goblin Merchants (e.g. two ranged creeps swapped for two melee) — [Warcraft Wiki, Creep](https://warcraft.wiki.gg/wiki/Creep); patch notes via [Scribd mirror](https://www.scribd.com/document/29174922/Patch) **[second item SNIPPET ONLY]**
- Buildings with attacks (towers) grant XP to nearby heroes when they kill, but kills by Night Elf Ancients grant none — [Blizzard classic Battle.net](https://classic.battle.net/war3/basics/heroes.shtml)

### Inferences
- The armor table explains several standing composition rules: Piercing (ranged T1 units) is 200% vs Light (air/casters' escorts) but only 35% vs Fortified and 50% vs heroes; Magic is 200% vs Heavy, making casters/magic-damage air the answer to heavy melee; Siege at 150% vs Fortified is the only efficient building killer besides Chaos. Fortified taking 35% from Pierce and Magic is what makes tower-based defence (and tower rushes) viable against T1 ranged armies.
- Creep sleep at night lets a player with good clock awareness creep or path through camps more cheaply, and lets units pass camps unseen — a timing layer with no StarCraft analogue.
- Day/night regeneration rules push Night Elf to fight and creep on a clock and Undead to fight near blight, giving races positional/temporal identities in addition to unit rosters.

### Gaps
- Exact day/night cycle length, Shadowmeld rules (Night Elf units invisible at night when stationary), tech-tier build times, standard creep routes, tower-rush timings, gold-mine starting amounts, Goblin Merchant/Laboratory/Marketplace inventories: no accessible sourced page (404s/403s). Not asserted here.
- Armor value damage-reduction formula not found on the accessed pages.
- Whether any 2018–2026 patch altered the attack/armor matrix (the RankedBoost 35% figure hints at inconsistency) — unverified.

## Race balance, matchups, patches and map pool

### Takeaway
On W3Champions' aggregate ladder data every cross-race matchup sits within about one percentage point of 50%, so imbalance today is a top-level/perception issue more than a ladder-wide one. Blizzard resumed balance patching in 2018 after a seven-year gap and has shipped roughly two to three patches a year in the 2.0 era (latest found: 2.0.4, 26 Jan 2026).

### Cited Findings
- W3Champions aggregate 1v1 matchup win rates ("All maps / all MMR" block of the public stats API, fetched 14 Nov 2026; the block carries no season label, and game counts in the hundreds of thousands to a million suggest a multi-season cumulative total) — [W3Champions stats API](https://website-backend.w3champions.com/api/w3c-stats/map-race-wins):

| Matchup | Win rate of first race | Games |
|---|---|---|
| Human vs Orc | 49.84% | 470,227 |
| Human vs Undead | 49.56% | 469,188 |
| Human vs Night Elf | 49.58% | 437,199 |
| Orc vs Undead | 50.63% | 1,090,019 |
| Orc vs Night Elf | 49.61% | 1,044,076 |
| Undead vs Night Elf | 49.17% | 1,030,156 |
| Human vs Random | 50.73% | 352,250 |
| Orc vs Random | 49.39% | 821,533 |
| Undead vs Random | 50.97% | 818,221 |
| Random vs Night Elf | 50.31% | 772,330 |

- Mirror-match volumes in the same dataset: Human 221,568; Orc 1,035,198; Undead 1,050,826; Night Elf 927,334 — implying Human is played markedly less than the other three races on W3Champions — [W3Champions stats API](https://website-backend.w3champions.com/api/w3c-stats/map-race-wins)
- A March 2025 r/warcraft3 thread reading the same W3Champions page reported Human matchups as the most even (none more than ~1% from 50%), Orc with the largest spread, and Undead and Night Elf each with one matchup more than 1% off, both against Orc — [Reddit mirror](https://redlib.hyperreal.coffee/r/warcraft3/comments/1jbeqda/which_races_have_overall_the_most_balanced) **[SNIPPET ONLY]**
- Patch 1.29 (February 2018) was "the first balance patch in over 7 years", followed by more balance changes in March 2018 — [Inven Global, 16 May 2018](https://www.invenglobal.com/articles/5041/warcraft-3-marches-on-with-its-slow-but-steady-resurgence)
- 2.0-era cadence: 2.0.0 on 13 Nov 2024; 2.0.2 on 15 Apr 2025 ("balancing and bug fixes"); 2.0.3 on 17 Jul 2025 (a further 2.0.3 build on 15 Sep 2025); 2.0.4 on 26 Jan 2026 — dates from Liquipedia/Hive Workshop listings via search **[SNIPPET ONLY]**; patch pages: [Blizzard forums 2.0.4 notes](https://us.forums.blizzard.com/en/warcraft3/t/warcraft-iii-reforged-patch-notes-version-204/36567), [Hive Workshop 2.0.3](https://www.hiveworkshop.com/threads/warcraft-iii-reforged-patch-notes-version-2-0-3.361721/), [Warcraft Wiki 2.0.0](https://warcraft.wiki.gg/wiki/Warcraft_III/Patch_2.0.0)
- Example 2.0.4 balance items: Dark Ranger Life Drain tether range reduced from 800 to 700 at all levels; Master Training times for casters reduced across all races (the latter from a community statement) — [Blizzard forums 2.0.4 notes](https://us.forums.blizzard.com/en/warcraft3/t/warcraft-iii-reforged-patch-notes-version-204/36567); [community statement](https://us.forums.blizzard.com/en/warcraft3/t/statement-on-warcraft-iii-reforged-patch-204/37681) **[SNIPPET ONLY]**
- Patches go through multi-week public PTR builds first (e.g. "Version 2.0.3 PTR Notes Week 3", "2.0.4 PTR Build 23348 / 23430") — [Blizzard forums](https://us.forums.blizzard.com/en/warcraft3/t/version-203-ptr-notes-week-3/36490) **[SNIPPET ONLY]**
- Patch 2.0.0's own notes contained no numerical race balance changes and no 1v1 map-pool changes — it was a graphics/ladder/UI patch — [Blizzard news, Patch 2.0.0 notes](https://news.blizzard.com/en-us/article/24167122/warcraft-iii-reforged-patch-notes-patch-2-0-0)
- Maps are balanced like units: Blizzard patches edit individual creep camps and drops (item level, charged vs permanent class, camp composition) — [patch note mirrors](https://www.scribd.com/document/29174922/Patch) **[SNIPPET ONLY]**. W3Champions keeps its own per-mode map pools and veto settings in its matchmaking service, independent of Blizzard's — [W3Champions developer wiki](https://w3champions.atlassian.net/wiki/spaces/AV/pages/34635777/Stack+FAQ)

### Inferences
- Aggregate ladder win rates near 50% do not disprove pro-level imbalance: W3Champions rates players per race and matches by MMR percentile, which pushes every population toward 50%. Claims about specific lopsided matchups (e.g. Undead vs Orc, Human vs Undead) would need top-MMR or tournament-only data, which I could not fetch.
- The largest deviations in the aggregate data are Undead vs Night Elf (UD 49.17%) and Orc vs Undead (Orc 50.63%) — the direction is consistent with the commonly voiced "Orc favoured over Undead" complaint, but the size (<1 pt) is small.
- Human's mirror count being roughly one-fifth of the others' indicates a much lower pick rate, itself a signal of perceived difficulty/weakness on ladder.

### Gaps
- Win rates filtered to top MMR / pro tournaments and per-patch (2025–2026) win rates: the API response is ~8.8 MB and only the first block was readable; per-season and per-MMR breakdowns exist there but were not extracted.
- Authoritative full list of patches 1.29–2.0.4 with dates and content: Wowpedia returned 402, Liquipedia 403. Dates above are snippet-level.
- Any patch after 2.0.4 (Feb–Nov 2026): none found, but absence of evidence only.
- Current competitive map pool and who curates it (Blizzard vs W3Champions vs tournament organisers): not sourced.
- Named "well-known imbalances" with dated evidence: none sourced beyond the Reddit thread.

## Ladder: W3Champions vs Blizzard ranked

### Takeaway
W3Champions is a community-run ladder with a modified Glicko-2 rating, percentile-based matchmaking and a separate "RP" ranking score; Blizzard's built-in ranked (added in 1.33, reworked in 2.0) ranks by seasonal XP with MMR only as tie-breaker. W3Champions was running about 2,200 1v1 games per day in mid-November 2026.

### Cited Findings
- W3Champions rating is "based on the Glicko2 rating system, with modifications for Warcraft 3"; the exact method is kept secret; new players see large swings that shrink after roughly 10 games (rating deviation) — [W3Champions developer wiki, Stack FAQ](https://w3champions.atlassian.net/wiki/spaces/AV/pages/34635777/Stack+FAQ)
- Matchmaking, rating calculation and ranking are three separate services. Players are matched by percentile in the MMR distribution, not raw MMR; search tightness loosens with queue time and in low-activity periods; regional ping caps can prevent a match — [W3Champions developer wiki](https://w3champions.atlassian.net/wiki/spaces/AV/pages/34635777/Stack+FAQ)
- Ranking Points (RP): since Season 13 (October 2022) RP runs from about 1 to about 65 for the #1 player, computed from MMR plus games played with diminishing returns per game and an early-season bonus to encourage activity — [W3Champions developer wiki](https://w3champions.atlassian.net/wiki/spaces/AV/pages/34635777/Stack+FAQ)
- League structure as of W3Champions Season 6 (May 2021): Grandmaster = top 50 players, Master = ranks 51–150, Adept (new, between Diamond and Master) = top 5%, plus a new league below Bronze — [W3Champions Season 6 notes (Google Doc)](https://docs.google.com/document/d/1ZTY2aUIMm6yPBC10gTQBdvjwOhv5jYRxE3pEevJk8dQ/export?format=pdf) **[SNIPPET ONLY; 2021, may be outdated]**
- W3Champions activity, daily games from the public API: 2,204 1v1 games on 13 Nov 2026 (1,644 on the partial day 14 Nov); 205 4v4 games on 13 Nov; 3,325 games in the "undefined/all" bucket on 13 Nov — [W3Champions stats API, games per day](https://website-backend.w3champions.com/api/w3c-stats/games-per-day)
- Blizzard ranked play arrived with patch 1.33 (2022), over two years after Reforged's launch, with separate MMR per race including Random — [Shacknews](https://www.shacknews.com/article/130949/warcraft-3-reforged-133-ptr-patch-notes-adds-ranked-play-after-2-years); [Blizzard developer update](https://news.blizzard.com/en-gb/article/23482833/warcraft-iii-reforged-developer-update-ranked-play) **[SNIPPET ONLY]**
- Patch 2.0.0 ranked changes: XP and leveling added; leaderboard ranked by XP with MMR as tie-breaker; MMR band reduced from 0–10,000 to 0–7,000; MMR no longer resets each season for ranked players; level/XP reset fully each season; arranged teams no longer matched against random teams in 3v3/4v4 — [Blizzard news, Patch 2.0.0 notes](https://news.blizzard.com/en-us/article/24167122/warcraft-iii-reforged-patch-notes-patch-2-0-0)
- Patch 2.0.4 unlocked matchmaking in 3v3 and 4v4 for arranged and random teams — [Blizzard forums 2.0.4 notes](https://us.forums.blizzard.com/en/warcraft3/t/warcraft-iii-reforged-patch-notes-version-204/36567) **[SNIPPET ONLY]**
- Community view: most 2.0 ladder features "were already available in the fan-made ladder and matchmaking system W3Champions" — [VGChartz, "Warcraft III: Rebroken – A Look at Patch 2.0"](https://www.vgchartz.com/article/463108/warcraft-iii-rebroken-a-look-at-patch-20/) **[SNIPPET ONLY]**; a fan wiki states Blizzard publishes no ladder API or web ladder so quoted ratings are W3Champions ratings, and that Europe is the strongest region and America the thinnest — [Guild Order wiki](https://guildorder.com/games/warcraft3/wiki/ladder-gateways-seasons-and-leagues) **[SNIPPET ONLY; informal source]**
- Historical scale for comparison: Battle.net had "between 70,000 and 100,000" concurrent users in the Frozen Throne era — [Wikipedia, Warcraft III in esports](https://en.wikipedia.org/wiki/Warcraft_III_in_esports)

### Inferences
- ~2,200 1v1 games/day implies on the order of a few thousand daily active 1v1 players on W3Champions (each game has two players; many play several games) — a small but stable population. This is a derived estimate, not a published figure.
- Blizzard's XP-first leaderboard rewards volume of play, whereas W3Champions' MMR/percentile approach rewards skill; that design difference explains why competitive players quote W3Champions ratings.

### Gaps
- Unique active players per season on W3Champions, and current (2026) league thresholds/number of leagues: not found.
- Any player-count figure for Blizzard's own ranked ladder: none published that I could find.
- Chinese ladder platforms (NetEase) population: not sourced.

## Scene economy and viewership

### Takeaway
The audience is overwhelmingly Chinese and poorly measured by Western trackers: the one hard Chinese figure found is a 1.42 million peak for the 2017 Gold Championship Series summer final (with a caveat about inflated platform numbers), versus Western Twitch peaks in the tens of thousands. I found no reliable sourced data on Chinese streamer salaries or sponsorship values.

### Cited Findings
- Gold Championship Series 2017 Summer Final (China): peak 1,416,594 viewers, average concurrent 575,284; the article cautions that China has a history of inflated viewership figures — [Inven Global, 16 May 2018](https://www.invenglobal.com/articles/5041/warcraft-3-marches-on-with-its-slow-but-steady-resurgence)
- Blizzard's Warcraft 3 Invitational (Feb 2018, for patch 1.29): 22,478 peak on the English Twitch stream — then a WC3 Twitch record — and 50,740 including the Chinese stream, during Happy vs Lyn — [Inven Global](https://www.invenglobal.com/articles/5041/warcraft-3-marches-on-with-its-slow-but-steady-resurgence)
- WC3 Twitch watch time grew from about 300k hours/month in 2015 to 3M hours in July 2018 — [warcraft3.info, "WC3 Reforged: Streamers at a Turning Point", 14 Nov 2018](https://warcraft3.info/articles/221/wc3-reforged-streamers-at-a-turning-point)
- In 2018 the "big four" Western channels (Grubby, Back2Warcraft, ToD and one more) each exceeded 95,000 watched hours over three months, with Grubby leading in hours and average viewers; mid-tier streamers averaged ~50–130 viewers (e.g. Hi2Chaco 128, MaDFroG 107, iNSUPERABLE 106) — [warcraft3.info](https://warcraft3.info/articles/221/wc3-reforged-streamers-at-a-turning-point)
- Back2Warcraft (casters Neo and Remodemo) was described in 2018 as semi-professional, with schedules dictated by tournaments "mostly located in China", forcing off-peak broadcast hours for Western viewers — [warcraft3.info](https://warcraft3.info/articles/221/wc3-reforged-streamers-at-a-turning-point). In May 2018 it streamed fully casted pro matches six days in a row — [Inven Global](https://www.invenglobal.com/articles/5041/warcraft-3-marches-on-with-its-slow-but-steady-resurgence)
- Back2Warcraft Twitch channel: about 140K followers, ~664 average viewers over 30 days, audience primarily German — [Streams Charts channel page](https://streamscharts.com/channels/back2warcraft) **[SNIPPET ONLY; date of snapshot unknown]**
- Streams Charts lists an overall Twitch peak for the Warcraft III category of 17,215 viewers (undated) — [Streams Charts](https://streamscharts.com/games/warcraft-iii/statistics) **[SNIPPET ONLY]**
- Esports Charts reportedly lists an all-time WC3 peak of 84,769 viewers (attributed to 2025) and names "OnlyFangs Invitational" as the most-viewed Warcraft event with WGL Winter 2019 second — [Esports Charts War3 page](https://escharts.com/games/war3); [tournament list](https://escharts.com/tournaments/war3) **[SNIPPET ONLY; page returned 403, figure not verified, and the event–figure pairing is my reading of two separate snippets]**. Esports Charts excludes Chinese-only platforms (Huya, Douyu, Bilibili) from its counts, so its WC3 numbers systematically understate the main audience — methodology note via search **[SNIPPET ONLY]**
- A "Warcraft 3 Streamer Invitational" was held 18 Apr 2025 with a $10,000 prize pool — [Esports Earnings](https://www.esportsearnings.com/tournaments/72375-warcraft-3-streamer-invitational) **[SNIPPET ONLY]**
- Historical economy: about 3,000,000 copies sold in China; 500,000 Chinese players entered WCG 2006 qualifiers; by the end of the 2000s "almost all tournaments and players were Chinese"; Moon reportedly earned a US$9,000 monthly salary and over US$200,000 in prizes; team Meet Your Makers reportedly paid players US$300,000 annually; top Korean televised leagues were "often considered on the same level as world championships" — [Wikipedia, Warcraft III in esports](https://en.wikipedia.org/wiki/Warcraft_III_in_esports) (article flagged as needing update since 2015)
- Grubby is described in German press as "bigger than ever on Twitch" at 38 thanks to World of Warcraft (Hardcore) content — i.e. his audience now extends well beyond WC3 — [Mein-MMO](https://mein-mmo.de/grubby-wow-hc-warcraft-3/) **[SNIPPET ONLY]**

### Inferences
- There is roughly a 25–60x gap between the best-documented Chinese peak (1.4M, 2017, likely inflated) and Western peaks (22k–85k). Any viewership figure from Esports Charts or Streams Charts is a Western-platform floor, not a total.
- The most-watched "Warcraft" event on Western trackers apparently being a streamer/creator invitational (OnlyFangs) rather than a pro championship suggests personality-driven content now out-draws pure competition in the West.

### Gaps
- Peak viewership for WGL, DreamHack "Warcraft III Champions" finals, Warcraft Gold League on Douyu/Huya, and any 2024–2026 Chinese event: not obtainable (Esports Charts 403; no Chinese-language sources fetched).
- Chinese streaming contracts, salaries, sponsorship for Sky, Infi, TH000, Fly100%, 120: no reliable source found. Do not cite figures.
- Korean AfreecaTV/SOOP league details (names, prize pools, viewers): no source found.
- Grubby's current average viewership and share of WC3 vs other games: not sourced.

## What top players and casters say makes WC3 uniquely skill-testing vs StarCraft

### Takeaway
The only directly sourced top-player statement is Grubby's: WC3 has fewer timing/composition options than StarCraft II but more item, shop, hero and fight-micro decisions, and is easier to execute overall except for in-combat micro. I found no fetchable quotes from Moon, ToD, Neo/Remodemo or Day[9].

### Cited Findings
- Grubby: "WarCraft III has more limited options in terms of timings and army compositions than StarCraft II is, but has more options in terms of item and shop choices, hero choices, and fighting micro decisions. However over the whole it's easier to execute than StarCraft II (perhaps everything except in-combat micro, this is difficult to quantify in WC3)." — [GosuGamers interview, c. 2015](https://gosugamers.net/heroesofthestorm/features/38504-grubby-interview-i-try-to-have-the-most-positive-effect-on-the-entire-game-outcome)
- Grubby (older interview) on the which-is-harder debate: "I've found that the disagreements mostly spawn from different ways to measure skill." — [GosuGamers, "Massive Grubby interview"](https://www.gosugamers.net/warcraft3/news/3211-massive-grubby-interview) **[SNIPPET ONLY]**
- Grubby on moving to SC2: mindset, tournament experience, practice methods and confidence carried over, but some WC3 habits actively hindered his SC2 play — [GosuGamers](https://www.gosugamers.net/news/16175-grubby-about-crossing-over-to-starcraft-2-in-interview) **[SNIPPET ONLY]**
- A GosuGamers feature on SC2's Heart of the Swarm argued that no amount of stutter-stepping compares to "micro intensive situations in BW or Warcraft 3" — [GosuGamers](https://www.gosugamers.net/starcraft2/features/37197-heart-of-the-swarm-a-step-in-the-right-direction) **[SNIPPET ONLY; writer opinion]**
- Reviewer framing (2026): StarCraft makes macro the prerequisite and micro the bonus; WC3 inverts it, and its early game is more active because creeping starts immediately — [Corerunner review](https://www.corerunner.net/p/warcraft-iii-review)
- Forum view that WC3 has no hard counters that "kill the enemy force in under 3 seconds" as in SC2, and that its defensive tools force players to "weigh risk/benefit more carefully when committing to assaults" — [Blizzard forums](https://us.forums.blizzard.com/en/warcraft3/t/what-does-wc3-do-better-than-sc/7346); [Top Tier Tactics](https://www.toptiertactics.com/1821/what-blizzard-should-have-learned-from-warcraft-3-part-1/) **[SNIPPET ONLY; community opinion]**

### Inferences
- Grubby's own assessment is notably balanced — he does not claim WC3 is harder overall, only that its distinctive difficulty is concentrated in fight micro and decision breadth (items, shops, heroes). A report should avoid overstating "WC3 is more skill-testing" and instead say it tests a different skill mix.

### Gaps
- Direct quotes from Moon, ToD, Neo, Remodemo and Day[9] on WC3 vs StarCraft: none found in accessible text sources (likely exist mainly in video/podcast form).
- Games-press retrospectives (PC Gamer, Eurogamer, RPS, Red Bull, ESPN) with mechanics-level commentary: not retrieved in this pass.
