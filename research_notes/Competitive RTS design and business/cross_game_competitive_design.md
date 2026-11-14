# Cross-game competitive RTS design and business models (AoE II, StarCraft BW/SC2, Warcraft III)

Research date: 14 Nov 2026. Scope: comparative/theoretical layer only. Source-quality note: several pages (PC Gamer features, the Reddit survey thread) could not be opened in full; where a finding comes from a search-result summary rather than a fully read page, it is marked "(snippet)". Third-party Steam sales trackers are estimates, not publisher figures.

## 1. What designers and analysts identify as the pillars of competitive RTS depth

### Takeaway
Practitioner sources converge on a short list: a small, legible unit set whose counter-relationships shift with tech/upgrades; preserved mechanical skill (micro, macro, multitasking) as a deliberate skill axis; uncertainty from hidden information; and a snowballing economy that makes early decisions matter. Academic work (SkillCraft, AlphaStar) confirms that speed of the look-then-act loop, not raw strategy knowledge alone, separates skill tiers, and that which skill matters changes as players improve.

### Cited Findings
**Browder, GDC 2011 "The Game Design of StarCraft II: Designing an E-Sport" (secondhand press coverage; slides/transcript not retrieved)**
- Browder framed SC2 as inventing a new sport ("basketball 2") and said the esport goal affected everything from UI to unit choices to single-player mission design — [Game Informer](https://gameinformer.com/b/news/archive/2011/03/04/creating-starcraft-ii-was-like-creating-a-new-sport.aspx); [PC Gamer](https://www.pcgamer.com/blizzard-say-making-starcraft-2-was-like-inventing-basketball-2)
- Unit count was deliberately capped at about 12-15 unit types per race (~45 total), far fewer than e.g. Supreme Commander: "Too many units causes confusion"; he compared it to football, where spectators know what each piece can do — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Visual clarity was a hard constraint ("the artists hate me"); units had to be big but only "as big as we dare"; the Ultralisk was shrunk because at full scale it would hide ~20 Zerglings — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Skill preservation: micro, macro, flanking and terrain tactics were kept intact, where (he said) other RTS games had tried to "scrub out" those skills — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Depth from a small set: counters shift with upgrades (Marines beat Banelings until tech changes the matchup). Early aggression was kept on purpose: "By delaying the rush, you're just delaying when the fun begins" — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Costs he acknowledged: many multiplayer units cut (some moved to campaign), only three races, less content than competitors, schedule slip from a hoped-for 2008 ship date — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Watchability was described as being as important as playability, and uncertainty in the gameplay as what makes matches fun to watch (snippet) — [GosuGamers](https://www.gosugamers.net/news/14810-dustin-browder-talks-esports-and-hots-at-gdc-2011)

**Sirlin on snowballing vs comebacks**
- Sirlin defines "slippery slope" (positive feedback) as "falling behind causes you to fall even further behind" and names StarCraft as a severe case because economy growth is "nearly exponential": "Losing units pushes you closer to loss AND makes it harder to fight back" — [Sirlin, "Slippery Slope and Perpetual Comeback"](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback)
- He notes chess also has slippery slope (players resign before checkmate), that fighting games such as Street Fighter are roughly "slippery slope neutral", and that limited/temporary slippery slope is good because without it a game "can feel like a series of disconnected decisions" — [Sirlin](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback)
- His preference: avoid permanent slippery slope; "perpetual comeback" (negative feedback) keeps matches close so "small early mistakes are not crippling", but mis-tuned catch-up (Mario Kart extremes) is its own failure — [Sirlin](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback)

**Mechanics / attention as a resource (academic)**
- SkillCraft (Thompson, Blair, Chen, Henrey 2013, PLoS ONE): telemetry from 3,360 SC2 players across 7 leagues (Bronze 167, Silver 347, Gold 553, Platinum 811, Diamond 806, Masters 621, Professional 55) — [PMC3776738](https://pmc.ncbi.nlm.nih.gov/articles/PMC3776738)
- Sample means: APM 117.05 (SD 51.95); action latency (screen fixation to first action) 719.94 ms (SD 217.3); 18.4 perception-action cycles (PACs) per minute, 5.27 actions per PAC; PACs cover ~87% of game time; Bronze players take about five seconds per PAC, professionals about half that — [PMC3776738](https://pmc.ncbi.nlm.nih.gov/articles/PMC3776738)
- Which variable predicts skill changes by tier: action latency is the top or near-top predictor from Silver through Masters; between Diamond and Professional, APM beat action latency in all 25 runs with hotkey assignment/selects 2nd and 3rd; "workers trained" matters only in low leagues. 12 variables predicted expertise in at least one classifier, only 6 in all five — [PMC3776738](https://pmc.ncbi.nlm.nih.gov/articles/PMC3776738)
- Follow-up (Thompson et al. 2017): 996,163 action sequences from 3,317 players; first action in a group is delayed relative to the rest, consistent with motor chunking (snippet) — [ArcaBC record](https://dc.arcabc.ca/dc-faculty-research-scholarship/using-video-game-telemetry-data-research-motor-chunking-action)
- AlphaStar (Nature 2019): reached Grandmaster with all three races, above 99.8% of ranked Battle.net players, under a camera interface and capped action rate; DeepMind cites the enormous action space and imperfect information as why earlier RL approaches failed — [DeepMind](https://deepmind.google/blog/alphastar-grandmaster-level-in-starcraft-ii-using-multi-agent-reinforcement-learning/)
- The January 2019 AlphaStar version averaged 280 APM with caps of 600 APM/5 s, 400/15 s, 300/60 s, and viewers still saw bursts of 900-1,500 APM, which is why the Nature version tightened limits — [Alex Irpan](https://www.alexirpan.com/2019/02/22/alphastar)
- Wayward Strategy (Callum McCole) argues APM should be read as a resource to allocate rather than a flaw, and that esports status is a result of skill depth plus engaging moment-to-moment play, not a design target that ruins games — [Wayward Strategy](https://waywardstrategy.com/2018/12/14/esports-has-not-ruined-rts/)

### Inferences
- Browder (keep rushes, keep mechanics) and Sirlin (permanent snowballing is a defect) pull in opposite directions; the three reference games resolve it differently (see Q2). Defender's advantage, scouting and high-ground/positional rules are the usual tools that let a snowballing economy coexist with viable comebacks, but I did not retrieve a designer source stating this directly.
- SkillCraft implies "easy to learn, hard to master" is literally stratified: novices improve by learning economy basics, mid-tier by tightening the perception-action loop, top-tier by raw speed and hotkey use. A game that automates one layer removes the skill gradient for that tier.
- AlphaStar needing APM caps to be a fair comparison is indirect evidence that mechanical execution is a real, separable component of SC2 skill.

### Gaps
- No primary source retrieved for the rush/boom/turtle (aggression/expansion/defence) triangle, defender's advantage, or map-design theory; these are standard community concepts but uncited here.
- Browder's talk itself (GDC Vault) was not read; all points are from 2011 press write-ups.
- No Day[9] or Artosis material was retrieved.
- The often-quoted AlphaStar action-space figure (~10^26) could not be verified in this session.

## 2. How the three games differ on these axes; direct comparisons

### Takeaway
Sourced direct comparisons are thin and mostly community-level: StarCraft is described as macro-first with micro as a bonus, Warcraft III as the reverse (hero and unit micro, with creeping/upkeep/expansion acting as its "macro"), and Age of Empires as the economy-management heavyweight with four resources. Grubby, who competed in WC3, SC2 and AoE IV, put the trade-off as WC3 offering more hero/item/fight-micro decisions and SC2 more timing and army-composition decisions.

### Cited Findings
- Grubby (2011 interview, on crossing to SC2): WC3 offers more options in item and shop choices, hero choices and fighting micro decisions than SC2, but fewer timing and army-composition options (snippet) — [GosuGamers](https://www.gosugamers.net/news/16175-grubby-about-crossing-over-to-starcraft-2-in-interview)
- Community characterisation on Team Liquid: "SC2 is a game that's like 90% macro and 10% micro. WC3 is the exact reverse"; the same thread argues creep routes, build order, base building, expansion and upkeep collectively are WC3's macro (forum opinion, not a designer) — [TL.net "WC3: A different look at macro"](https://tl.net/forum/games/152431-wc3-a-different-look-at-macro?view=all)
- Review framing: in StarCraft good micro "was a nice bonus" while good macro "was a prerequisite"; Warcraft III lets a player field up to three heroes (snippet) — [Core Runner, Warcraft III review](https://corerunner.substack.com/p/warcraft-iii-review)
- A Blizzard-forum comparison calls AoE2/AoE4 the "macro kingpin" because of four resource types to manage (forum opinion) — [Blizzard forums](https://us.forums.blizzard.com/en/sc2/t/played-most-of-the-popular-rts-games-heres-my-take/30455)
- SC2's design brief explicitly limited each of three races to 12-15 units for spectator clarity — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Sirlin singles out StarCraft's near-exponential mineral economy as a strong snowball mechanic — [Sirlin](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback)
- Frost Giant's research for Stormgate found most surveyed players did not want heroes in 1v1 but liked them in co-op and campaign (snippet, via wiki) — [Stormgate wiki](https://stormgate.fandom.com/wiki/Stormgate)
- AoE II keeps adding civilizations as paid content: The Last Chieftains (17 Feb 2026) added Mapuche, Muisca and Tupi; The Viking Sagas (autumn 2026) adds Danes, Saxons and Varangians — [ageofempires.com](https://www.ageofempires.com/news/celebrating-age-in-2026-where-were-at-and-where-were-going/); [GameWatcher](https://www.gamewatcher.com/age-of-empires-ii-definitive-edition-the-last-chieftains-release-date-three-south-american-civilizations)

### Inferences
- Comparison grid (my synthesis; the mechanical descriptions are common knowledge of the games and were not individually sourced in this session):

| Axis | AoE II | StarCraft (BW / SC2) | Warcraft III |
|---|---|---|---|
| Faction model | Many civs on a shared tech tree with bonuses and unique units; monetizable by adding civs | Three fully asymmetric races; small fixed roster | Four asymmetric races plus heroes with items/levels |
| Dominant skill | Economy management over four resources, long build-up, map adaptation | Macro cycle plus multitasking; BW adds interface-imposed mechanics | Hero and small-army micro, creeping routes |
| Snowball control | Slow age-ups, castles/walls, long games | Strong economic snowball (Sirlin); defender's advantage via terrain/static defence | Upkeep taxes large armies; creeps give alternative XP/gold; hero levels snowball instead |
| Maps | Randomly generated per map type, scouting is discovery | Fixed, curated ladder/tournament map pool | Fixed maps with neutral creep camps and shops |
| Spectator legibility | Familiar historical units, slow build then large battles | Deliberately engineered clarity and unit count | Few units, hero-centred fights, readable health bars |

- Sirlin's "perpetual comeback" lens fits WC3's upkeep and creeps (catch-up levers) better than StarCraft; StarCraft instead leans on Browder's "uncertainty" and early-aggression pillars.
- AoE II's symmetric-tree-plus-bonuses model is what makes a steady civ-DLC business possible without the balance cost of adding a fourth fully asymmetric race.

### Gaps
- No retrievable designer-authored side-by-side of all three franchises; no T90, Artosis or Day[9] comparison found.
- No sourced figures for average game length or APM by title in this session.

## 3. What makes an RTS a good spectator esport, and what infrastructure sustains it

### Takeaway
Blizzard treated watchability (clarity, few units, visible uncertainty) as a design requirement equal to playability. Sustained scenes rely on third-party organisers, crowdfunding and publisher prize support; by 2026 AoE II's sponsor-led events draw audiences around 110k peak, while SC2 lost its Esports World Cup slot, and lifetime prize money remains heavily skewed to SC2.

### Cited Findings
- Browder: the game must be entertaining enough that people would travel to watch; clarity and limited unit count were chosen for the audience — [Kotaku](https://kotaku.com/the-sacrifices-of-starcraft-ii-made-in-the-name-of-spor-5777029)
- Lifetime prize money (Esports Earnings, undated snapshots): StarCraft II about $43.45M across 7,535 tournaments (comparison pages show $42.75M) — [Esports Earnings SC2](https://www.esportsearnings.com/games/151-starcraft-ii); StarCraft: Brood War $7.56M across 542 tournaments — [Esports Earnings BW](https://www.esportsearnings.com/games/2); Warcraft III $6.31M across 1,552 tournaments — [Esports Earnings WC3](https://esportsearnings.com/games/158-warcraft-iii)
- Red Bull Wololo: Londinium (1-6 April 2026) peaked at 109,748 viewers, the most-watched AoE II event after Wololo: Legacy's 113,600 in 2022 (Esports Charts data); an AoE IV match there reached 66,705 — [PCGamesN](https://www.pcgamesn.com/age-of-empires-ii-definitive-edition/wololo-londinium-viewer-stats-record)
- Esports World Cup 2026 dropped StarCraft II (and Rennsport) for Fortnite and Trackmania, both of which out-performed the replaced titles in hours watched; EWC 2026 totalled 237M+ hours watched across 25 tournaments, up 29.5% — [GamesBeat](https://gamesbeat.com/esports-world-cup-viewership-jumps-37-in-2026/)
- Scale comparison: the LoL Worlds 2024 final peaked at about 6.9M viewers, the esports record (snippet) — [Streams Charts](https://streamscharts.com/news/what-are-biggest-changes-esports-viewership-heading-2026)
- Crowdfunded prize pools: SC2's 2017 War Chest sent 25% of sales to esports; the first $200,000 raised the WCS Global Finals pool from $500,000 to $700,000, with overflow going to production — [TweakTown](https://www.tweaktown.com/news/58464/cosmetic-microtransactions-fund-starcraft-ii-tourneys/index.html); [StarCraft Wiki](https://starcraft.fandom.com/wiki/War_Chest)
- Later War Chests funded IEM Katowice 2018 and from BlizzCon 2019 added a free tier — [StarCraft Wiki](https://starcraft.fandom.com/wiki/War_Chest)
- A "strategy games in esports" market report puts RTS at 79.6% of that segment in 2024 (paid report, methodology unknown) — [Market.us](https://market.us/report/strategy-games-in-esports-market/)
- Fragility of infrastructure: Stormgate lost online multiplayer at the end of April 2026 after its server provider Hathora was acquired by Fireworks AI and exited gaming, ending its esports scene — [PC Gamer](https://www.pcgamer.com/games/rts/stormgate-the-starcraft-like-rts-that-launched-last-summer-is-losing-online-multiplayer-support-because-its-server-partner-was-bought-by-an-ai-company); [Esports.net](https://www.esports.net/news/stormgate-servers-going-offline-esports/)

### Inferences
- The War Chest target ($200k, roughly a third of the pool) is two orders of magnitude below Dota 2 compendium funding; RTS crowdfunding works as a supplement, not a foundation.
- AoE II's top events are sponsor/brand-led (Red Bull) and its peak audience now rivals or exceeds what SC2 gets without an EWC slot, despite a ~7x gap in lifetime prize money. Audience and prize money are decoupled.
- SC2's EWC removal illustrates the risk of a scene dependent on one large external funder after the publisher withdrew.

### Gaps
- No Esports Earnings total for AoE II and no 2025-26 peak-viewer figures for SC2 or WC3 were retrieved, so a like-for-like viewership table is not possible.
- No sourced material on observer tools, replays, Elo/MMR ladder design or map-pool governance was retrieved; these are widely discussed but uncited here.

## 4. Competitive depth vs accessibility and the genre's commercial trajectory

### Takeaway
Analysts treat the RTS decline as multi-causal (budgets, free-to-play competition, no console fit, weak team play, delayed gratification, competition from legacy titles) rather than simply "MOBAs" or "esports". Studio research and Blizzard's own positioning indicate modes are highly segmented and that co-op/campaign audiences are large, but I found no verifiable published percentage for the share who never play ladder.

### Cited Findings
- Wayward Strategy lists causes of decline: shrinking budgets, free-to-play competition, lack of console compatibility, MOBAs taking share, stagnating CPU clock speed, engine limits, lack of engaging team experiences, delayed gratification, lack of player feedback, and competition with legacy titles; it calls the decline a "complex, multivariate problem" and rejects esports/MOBA-ification as the primary cause — [Wayward Strategy](https://waywardstrategy.com/2018/12/14/esports-has-not-ruined-rts/)
- The same piece recommends team, co-op and vs-AI modes as the relief valve for 1v1 pressure, and notes SC2 co-op is a good on-ramp — [Wayward Strategy](https://waywardstrategy.com/2018/12/14/esports-has-not-ruined-rts/)
- Frost Giant's 2020 community survey drew 3,396 responses (self-described as biased toward engaged Reddit users); a majority said they personally preferred a 1v1-focused RTS while a meaningful minority favoured a move toward teams (snippet) — [r/FrostGiant survey results](https://lr.in.psf.lt/r/FrostGiant/comments/jl1jif/results_a_short_rts_survey); [r/FrostGiant "Our thoughts on teams"](https://lr.in.psf.lt/r/FrostGiant/comments/nxn6lh/our_thoughts_on_teams)
- Frost Giant on onboarding: player data shows game modes are "highly segmented", with the majority of players sticking to their preferred mode (snippet) — [r/FrostGiant "Our thoughts on onboarding"](https://lr.in.psf.lt/r/FrostGiant/comments/mbjw3c/our_thoughts_on_onboarding)
- Blizzard's own F2P press release called co-op "highly popular"; the lead co-op designer positioned it as the casual counterpart to ladder — [Activision Blizzard IR](https://investor.activisionblizzard.com/node/22691); [TL.net interview with David Sum](https://tl.net/forum/starcraft-2/528581-interview-with-david-sum-lead-co-op-designer)
- A claim that a developer said in November 2019 that co-op was SC2's most played mode appears only secondhand — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/StarcraftIICoOpMode)
- A developer-forum argument: learning curve alone cannot explain the decline since Dota/LoL are also hard; the difference is that MOBAs deliver strong team roles and synergy that RTS team games do not (forum opinion) — [GameDev.net](https://gamedev.net/forums/topic/665213-why-are-rts-games-becoming-unpopular/5208524/)
- Ironclad's director called RTS "very niche"/"a dying market" when moving to MOBA development (snippet) — [PC Gamer](https://pcgamer.com/ironclad-rts-genre)
- PC Gamer's feature quotes Brad Wardell calling the MOBA a "natural response" to hardware limits on RTS evolution, and another designer saying RTS demands more mental investment and long-term planning than MOBAs (snippet) — [PC Gamer](https://www.pcgamer.com/the-decline-evolution-and-future-of-the-rts)
- Battle Aces, a deliberately simplified, short-match RTS from ex-Blizzard staff at Tencent-backed Uncapped Games, was cancelled in May 2025 because "the returns from early testing were not strong enough to support continued development" — [Gematsu](https://www.gematsu.com/2025/05/battle-aces-canceled)

### Inferences
- The engaged community that answers surveys asks for 1v1, while behavioural data shows segmented, largely non-ladder play. Designing only for the vocal segment (Stormgate's initial positioning) or stripping depth for accessibility (Battle Aces) both failed commercially in 2024-25; the durable titles (AoE II DE, SC2) serve campaign, co-op/team and ladder audiences in one client.
- 1v1 puts sole responsibility for a loss on the player; MOBAs diffuse it across a team. This "ladder anxiety" mechanism is widely asserted but I found only blog-level sourcing.

### Gaps
- No verifiable statistic for the share of players who only play campaign/co-op/custom games. Figures in the 70-80%+ range circulate in interviews with Blizzard and Frost Giant staff, but none was retrieved from a primary source in this session; treat any such number as unconfirmed.
- The Frost Giant survey's mode-by-mode percentages could not be read (page returned 503).
- No sourced data on ladder participation rates for AoE II DE or WC3.

## 5. Monetization models and how they performed; newer RTS results; market size

### Takeaway
The model with the clearest ongoing success in 2026 is AoE II DE's: premium base game, frequent paid civ/campaign DLC, multi-platform reach (Steam, Game Pass, Xbox, PS5, macOS) inside a franchise claiming 75 million players. Free-to-play has worked only as a late-life conversion of an already-funded hit (SC2 in 2017); as a launch model for new RTS it failed (Stormgate) or never shipped (Battle Aces), while mid-priced premium launches (Tempest Rising, ZeroSpace) produced modest but real sales.

### Cited Findings
**Age of Empires (premium + DLC + subscription + multi-platform)**
- Microsoft states 75 million players across the Age games (mid-2026); the December 2025 roundup said more than 70 million — [ageofempires.com (2026)](https://www.ageofempires.com/news/celebrating-age-in-2026-where-were-at-and-where-were-going/); [ageofempires.com (Dec 2025)](https://www.ageofempires.com/news/whats-coming-in-2026-for-age-of-empires-and-age-of-mythology/)
- AoE II DE DLC cadence: two expansions in 2025 (The Three Kingdoms; Chronicles: Alexander the Great), The Last Chieftains on 17 Feb 2026 on PC, Xbox and PS5 simultaneously, The Viking Sagas in autumn 2026; macOS release in May 2026 via Feral Interactive — [ageofempires.com](https://www.ageofempires.com/news/celebrating-age-in-2026-where-were-at-and-where-were-going/); [GameWatcher](https://www.gamewatcher.com/age-of-empires-ii-definitive-edition-the-last-chieftains-release-date-three-south-american-civilizations)
- Steam concurrency, June 2026: AoE II DE averaged 17,838 with a 28,167 peak; AoE IV averaged 10,261 with a 21,113 peak; the retired 2013 AoE II HD still averaged 2,419 — [Steambase AoE II DE](https://steambase.io/apps/813780); [Steambase AoE IV](https://steambase.io/apps/1466860); [Steambase AoE II HD](https://steambase.io/apps/221380)
- AoE IV: launch peak of about 74,000 concurrent on Steam — [KitGuru](https://www.kitguru.net/gaming/matthew-wilson/age-of-empires-4-launches-to-74000-concurrent-players-on-steam-alone/); lifetime sales of over 4 million reported in June 2025 from a former team member's post (weak, unofficial source) — [rutab.net](https://rutab.net/b/video-games/2025/06/23/age-of-empires-iv-pobila-rekordy-prodazh-bolee-4-millionov-kopiy.html)
- Free-trial retreat: AoE III DE's free-to-play trial is being retired in 2026 and replaced by a discounted bundle including two civ DLCs — [ageofempires.com](https://www.ageofempires.com/news/celebrating-age-in-2026-where-were-at-and-where-were-going/)
- Game Pass is used as a cross-promotion channel (subscriber reward packs for Age of Empires Mobile PC Edition) — [ageofempires.com](https://www.ageofempires.com/news/celebrating-age-in-2026-where-were-at-and-where-were-going/)

**StarCraft II (premium trilogy, then free-to-play + cosmetics/commanders/War Chest)**
- SC2 went free-to-play on 14 Nov 2017: Wings of Liberty campaign, ranked multiplayer and every co-op commander (free up to a level cap) became free; later campaigns, commanders and cosmetics remained paid — [Activision Blizzard IR](https://investor.activisionblizzard.com/node/22691)
- War Chest (battle-pass-style cosmetic bundle, from July 2017): 25% of revenue to esports, $200,000 goal reached for BlizzCon 2017 — [TweakTown](https://www.tweaktown.com/news/58464/cosmetic-microtransactions-fund-starcraft-ii-tourneys/index.html); [GameRevolution](https://www.gamerevolution.com/?p=343051)
- Grubby, on Warcraft III's stewardship: the game "deserves to be run by a team and leadership that appreciates and recognizes that some income is still income" (headline quote) — [Inven Global](https://www.invenglobal.com/datalab/articles/16968/grubby-wc3-deserves-to-be-run-by-a-team-and-leadership-that-appreciates-and-recognizes-that-some-income-is-still-income)

**New-generation RTS results**
- Stormgate (Frost Giant, free-to-play): raised over $35M in investment and crowdfunding per GamesRadar, including a $2.4M Kickstarter; another outlet cites $40M — [GamesRadar](https://gamesradar.com/games/real-time-strategy/new-rts-from-starcraft-2-vets-raised-over-dollar35-million-in-crowdfunding-and-investment-but-its-mixed-early-access-reviews-suggest-it-needs-a-bit-more-time-in-the-oven); [ixbt.games](https://ixbt.games/en/news/2025/08/26/40-mln-dollarov-na-stormgate-uleteli-v-trubu-proval-naslednicy-starcraft-i-gotoviashhiesia-sokrashheniia.amp.html)
- Stormgate by September 2025: 49% positive Steam reviews overall, 39% recent, 89 average players that month; CEO Tim Morten said the game "launched into Early Access undercooked", that Frost Giant "overhyped and underdelivered", that a launch is a "binary outcome that rarely changes", and that he would have limited early access to campaign and 1v1 — [PCGamesN](https://www.pcgamesn.com/stormgate/potential-recovery)
- Stormgate's early-access peak was reported at nearly 5,000 concurrent (snippet) — [Gamepressure](https://www.gamepressure.com/newsroom/stormgates-poor-start-gamers-are-disappointed-with-the-rts-from-v/zb711b); online modes shut at end of April 2026 with an offline patch — [The FPS Review](https://www.thefpsreview.com/2026/04/03/stormgate-is-shutting-down-its-online-modes-at-the-end-of-april/)
- Battle Aces (free-to-play, Tencent/Uncapped): cancelled 23-24 May 2025 before launch on weak beta engagement — [Gematsu](https://www.gematsu.com/2025/05/battle-aces-canceled); [Wikipedia](https://en.wikipedia.org/wiki/Battle_Aces)
- Tempest Rising (premium, $39.99, 24 Apr 2025): about 88% positive across ~10,600 Steam reviews; third-party sales estimates diverge widely, from ~238K copies / $5.7M gross to ~550K copies / $16.2M gross; SteamSpy owner band 500K-1M. No official figure found — [Raijin](https://raijin.gg/app/1486920/Tempest_Rising); [GameRevenueData](https://gamerevenuedata.pages.dev/games/tempest-rising); [SteamSpy](https://steamspy.com/dev/Slipgate+Ironworks%E2%84%A2)
- ZeroSpace (premium early access, $35.99, 20 Jul 2026; crowdfunded): 250,000 wishlists before launch; reviews dipped to 66% on day one over UI and recovered to about 77-81%; an estimated 34.7K copies sold by 5 Sep 2026 and an all-time peak of 1,384 concurrent (estimate) — [Game Developer press release](https://www.gamedeveloper.com/press-release/zerospace-hits-250-000-wishlists-ahead-of-july-20-early-access-launch); [Game Developer press release](https://www.gamedeveloper.com/press-release/zerospace-launches-in-early-access-on-steam); [Raijin](https://raijin.gg/app/1605850/ZeroSpace)

**Market size (paid-report estimates, inconsistent scope)**
- Online strategy games: $21.44B in 2025, projected $36.74B by 2031, with real-time strategy at 58.10% of revenue (definition clearly includes mobile/4X-style titles) — [Mordor Intelligence](https://www.mordorintelligence.com/industry-reports/online-strategy-games)
- "RTS gaming market" estimates: $9.9B in 2025 rising to $17.8B by 2032 — [MarketResearch.com/VPA](https://www.marketresearch.com/VPA-Research-v4245/Real-time-Strategy-RTS-Gaming-40862007); $10.87B in 2025 rising to $15B by 2035 at 3.2% CAGR — [WiseGuy Reports](https://www.wiseguyreports.com/reports/real-time-strategy-gaming-market)
- Narrow "multiplayer online RTS" segment: $1.055B in 2024 — [MarketResearch.com/Bosson](https://www.marketresearch.com/Bosson-Research-v4252/Global-Multiplayer-Online-Real-time-41612654)
- Strategy genre (mobile-weighted) earned $10.6B globally in H1 2025 — [PocketGamer.biz](https://www.pocketgamer.biz/strategy-games-surge-as-rpg-revenue-tumbles-h1-2025s-top-genres-revealed)

### Inferences
- Model scorecard (my synthesis from the findings above):

| Model | Example | Outcome as of Nov 2026 |
|---|---|---|
| Premium + steady paid DLC, multi-platform, in subscription | AoE II DE | Strongest: highest sustained RTS concurrency among the reference games on Steam, three-plus paid releases across 2025-26, record-level event viewership |
| Premium trilogy then F2P conversion with cosmetics, co-op commanders, War Chest | SC2 | Worked as life-extension of a funded hit; content pipeline later stopped and esports support eroded (EWC drop) |
| F2P from launch, VC + crowdfunded | Stormgate | Failed: under 100 average players a year after early access; servers offline April 2026 |
| F2P simplified RTS, publisher-funded | Battle Aces | Cancelled pre-launch |
| Mid-price premium, campaign-led | Tempest Rising | Modest success by estimates (roughly a quarter to half a million copies) |
| Crowdfunded premium early access, co-op-led | ZeroSpace | Small: tens of thousands of copies in first weeks (estimate) |
| Crowdfunded prize pools | SC2 War Chest | Supplementary: $200k added to a $500k pool |

- F2P needs a large, retained population to monetize cosmetics; a 1v1-centred RTS has a small payer base and high content cost per faction. Paid civs/campaigns monetize the much larger non-ladder audience directly, which is why AoE's model scales and Stormgate's did not.
- Headline "RTS market" figures of $10-21B are dominated by mobile strategy titles and are not a guide to the PC competitive-RTS niche; Tempest Rising's estimated $6-16M gross is a more realistic order of magnitude for a successful new PC RTS.
- AoE III DE retiring its free trial in 2026 suggests Microsoft found premium-plus-bundle outperformed a free entry tier even inside this franchise.

### Gaps
- No official revenue or unit sales for AoE II DE DLC, SC2 post-F2P, War Chests beyond the 2017 goal, or WC3 Reforged; no official Tempest Rising sales.
- No data retrieved on SC2 player growth after going free-to-play, on Game Pass's share of AoE players, or on remaster performance (StarCraft: Remastered, WC3 Reforged, AoE DE launch sales).
- Stormgate's total funding is reported inconsistently ($35M+ vs $40M) and its revenue was never disclosed.
- Whether Tencent or the studio made the Battle Aces call is unconfirmed.
