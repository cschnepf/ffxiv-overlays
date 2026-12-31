# FFXIV Overlays

Two overlays for [ACT](https://advancedcombattracker.com/) with [OverlayPlugin](https://github.com/OverlayPlugin/OverlayPlugin). They sit alongside your usual DPS meter.

| Overlay | Address |
|---|---|
| **DPS Coach** | `https://cschnepf.github.io/ffxiv-overlays/dps-coach/` |
| **Gear Quartermaster** | `https://cschnepf.github.io/ffxiv-overlays/gear-quartermaster/` |

## DPS Coach

![DPS Coach at 72%, 91% and 97% uptime, with the thermometer going from cold blue to hot red](docs/dps-coach.png)

Live feedback while you fight:

- **GCD uptime** for the current pull: how much of the time your global cooldown was rolling. The thermometer starts at 50%, with marks at 85% and 95%. Blue is under 85%, amber is 85–95%, red is above 95%.
- **Best run:** the first time you beat a boss, your uptime through that fight is saved for the job you were on. Next time, the purple marker shows where your best run was at the same moment, so you can race it. Runs where you died, or didn't beat the boss, aren't saved. Best runs stay in the overlay's own storage on your PC.
- **Positionals:** how many of your rear and flank attacks landed from the right side.
- **Rotation:** what to work on, in orange: a buff or damage-over-time effect you let drop, cooldowns you left unused ("Onslaught 3 of 12" means 12 were possible), and your longest pause. It only lists what needs work, so a clean pull shows nothing. It doesn't judge the order you press things in.

Only combat jobs are scored. On a crafter or gatherer it says "combat jobs only".

To ignore the first few seconds of each pull, add `?grace=3` (any number of seconds) to the address.

## Gear Quartermaster

![Gear Quartermaster for a level 56 Monk: the upgrades list on the left, stats next to the best set's stats on the right](docs/gear-quartermaster.png)

Compares the gear you're wearing with the best available at your level:

- Your damage as a percentage of best in slot, and how much melds could add (click ▾ to see which materia go in which piece)
- Which upgrades are worth getting, biggest first, and where: craft, market board, dungeon or vendor. Click ✕ to ignore a piece until that job levels up, and the next best one takes its place. The score still compares you with the best set, ignored pieces included, and you can show them again.
- Not going to farm the best piece? Click ▾ on it to see up to three next best ones that still beat what you wear, with where to get each. No ▾ means nothing else does.
- Your stats next to the best set's stats

Works for every combat job except the limited ones (Blue Mage and Beastmaster), from level 50. Healers are scored on damage. The percentages are estimates from stat formulas, not simulated rotations. A `~` means the overlay has no stats for the piece you're wearing in that slot, so the gain is estimated from your total stats.

Crafters and gatherers are covered from level 1. The overlay shows what each piece adds in craftsmanship, control and CP, or gathering, perception and GP. The percentage counts the three stats equally, and melds aren't counted. The game never logs these stats, so gains need the [Gear Sets plugin](#gear-sets-plugin-optional) and a saved gear set. Without them you still get the list of best gear and where to get it.

The game doesn't tell overlays exactly what you're wearing. On its own, the overlay reads your stats when you change gear or jobs, and learns individual pieces as you equip them. If it shows nothing yet, swap one piece of gear or your job. For exact gear, add the [Gear Sets plugin](#gear-sets-plugin-optional).

## Install

1. In ACT, open **Plugins → OverlayPlugin.dll** and add a new overlay.
2. Choose the **Custom** preset and the **MiniParse** type.
3. Paste one of the addresses above into **URL**.
4. For Gear Quartermaster, turn off **click-through** so its buttons work.

## Gear Sets plugin (optional)

A small ACT plugin that tells Gear Quartermaster which pieces you wear, from the gear sets you saved in game. Without it, the overlay can suggest a piece you already have.

There's no download yet, so you build it yourself. You need Windows, ACT with OverlayPlugin installed, and the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) or newer.

1. Run `dotnet build act-plugin/src -c Release`.
2. In ACT, open **Plugins → Plugin Listing**, browse to `act-plugin/src/bin/Release/GearSetsPlugin.dll` and click **Add/Enable Plugin**.
3. Make sure it's listed below OverlayPlugin, then restart ACT.

Save your gear set in game after changing gear. If the saved set doesn't fit your stats, the overlay says so and goes back to estimating.

If ACT or OverlayPlugin is somewhere unusual, add `-p:ActFolder="..."` or `-p:OverlayPluginLibs="..."` to the build.

## Before you use it

Square Enix's terms prohibit third-party tools, ACT and its overlays included. Use them at your own risk, and don't bring up parses in game.

The overlays only read what ACT already provides. The optional plugin also reads one file, the `GEARSET.DAT` the game saves in your Documents folder, and never writes to it. Nothing here touches the game client or uploads your character, stats or gear. Gear Quartermaster does download item data from XIVAPI and Garland Tools, so those sites see your IP address and which job's gear and which items it looked up. Settings and your last-read gear are saved in the overlay's own browser storage.

## How it works

ACT reads the game's network traffic and writes it out as log lines. OverlayPlugin runs a small Chromium browser inside ACT, opens each overlay as a web page, and passes it those lines. There is no server of ours: GitHub Pages serves the page, and everything else happens on your PC.

### Gear Quartermaster

1. **What you're wearing.** The game logs your total stats when you change gear or jobs, and names a piece when you equip it by hand. The overlay combines the two. The log doesn't name the pieces of a gear set, so it keeps what it knew only if the stats still add up. With the plugin, it takes the pieces from your saved set, adds anything you swapped by hand since, and uses the result only if it adds up to your stats. Crafter and gatherer sets can't be checked that way, so those are used as saved. The plugin sends item, job and set numbers, never your character or set names.
2. **What's available.** The first time you play a job, it downloads that job's gear from XIVAPI, which takes a few seconds. That covers what you'd wear from character level 50 up (from level 1 on crafters and gatherers), and it only suggests pieces your level can equip. It looks up where to get the pieces it shows on Garland Tools.
3. **What's best.** For each slot it picks the piece that gives the most damage with the rest of the set, and repeats until nothing changes. Damage comes from the community's stat formulas.

Downloads are saved on your PC in the overlay's browser storage (IndexedDB), one list per job you play. When the overlay loads, gear lists older than a day and sources older than a week are downloaded again.

| If XIVAPI is | You see |
|---|---|
| Slow | A loading message. Gear you change meanwhile is applied once the list arrives. |
| Down, with a saved list | Your results, with a note saying how old the list is. It tries again the next time the overlay loads. |
| Down, with nothing saved | An error with a countdown. It retries by itself, waiting longer each time, up to 5 minutes. |

If only Garland Tools is down, the comparison still works without the full source details.

New gear appears once XIVAPI has it. A level cap increase also needs new numbers in `gear-quartermaster/src/formulas.ts` and a run of `node scripts/build-game-data.ts`; until then the overlay says it has no data for the new levels.

For DPS Coach, a patch that changes jobs needs `node scripts/build-gcd-actions.ts`, then `node scripts/check-rotation-table.ts`, which lists every cooldown in `dps-coach/src/rotation-table.ts` that no longer matches the game.

## Development

Needs Node 24, and the .NET 8 SDK for the plugin's tests.

```bash
npm ci
npm test
npm run typecheck
npm run build
dotnet test act-plugin/test
```

After a build, point OverlayPlugin at `dps-coach/index.html` or `gear-quartermaster/index.html` on your disk.

| Folder | Contents |
|---|---|
| `dps-coach/`, `gear-quartermaster/` | One overlay each |
| `act-plugin/` | The Gear Sets plugin. The tests run anywhere; building the plugin needs ACT |
| `packages/core/` | Log parsing used by the overlays |
| `scripts/` | Rebuild the small game tables the overlays bundle: jobs, levels, materia, cooldowns and positionals |
| `tools/probe/` | Debug page showing what OverlayPlugin sends |

## Credits

Item data comes from [XIVAPI](https://v2.xivapi.com/) and item sources from [Garland Tools](https://www.garlandtools.org/).

The code is under the [MIT License](LICENSE). The license doesn't cover game data, which belongs to Square Enix. FINAL FANTASY XIV © SQUARE ENIX. This is a fan project, not affiliated with Square Enix.
