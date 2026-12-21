# FFXIV Overlays

Two overlays for [ACT](https://advancedcombattracker.com/) with [OverlayPlugin](https://github.com/OverlayPlugin/OverlayPlugin). They sit alongside your usual DPS meter.

| Overlay | Address |
|---|---|
| **DPS Coach** | `https://cschnepf.github.io/ffxiv-overlays/dps-coach/` |
| **Gear Quartermaster** | `https://cschnepf.github.io/ffxiv-overlays/gear-quartermaster/` |

## DPS Coach

Live feedback while you fight:

- **GCD uptime** for the current pull: how much of the time your global cooldown was rolling. Blue is under 85%, yellow is 85–95%, red is above 95%.
- **Positionals:** how many of your rear and flank attacks landed from the right side.

To ignore the first few seconds of each pull, add `?grace=3` (any number of seconds) to the address.

## Gear Quartermaster

Compares the gear you're wearing with the best available at your level:

- Your damage as a percentage of best in slot, and how much melds could add
- Which upgrades are worth getting, biggest first, and where: craft, market board, dungeon or vendor. Upgrades under 1% are hidden and totaled.
- Your stats next to the best set's stats

**Monk only for now, level 50 and up.** The percentages are estimates from stat formulas, not simulated rotations.

The game doesn't tell overlays exactly what you're wearing. The overlay reads your stats when you change gear or jobs, and learns individual pieces as you equip them. If it shows nothing yet, swap one piece of gear or your job.

## Install

1. In ACT, open **Plugins → OverlayPlugin.dll** and add a new overlay.
2. Choose the **Custom** preset and the **MiniParse** type.
3. Paste one of the addresses above into **URL**.
4. For Gear Quartermaster, turn off **click-through** so its buttons work.

## Before you use it

Square Enix's terms prohibit third-party tools, ACT and its overlays included. Use them at your own risk, and don't bring up parses in game.

These overlays only read what ACT already provides. They don't touch the game client, and they don't upload your data. Settings and your last-read gear are saved in the overlay's own browser storage.

## Development

Needs Node 24.

```bash
npm ci
npm test
npm run typecheck
npm run build
```

After a build, point OverlayPlugin at `dps-coach/index.html` or `gear-quartermaster/index.html` on your disk.

| Folder | Contents |
|---|---|
| `dps-coach/`, `gear-quartermaster/` | One overlay each |
| `packages/core/` | Log parsing used by the overlays |
| `scripts/` | Rebuild the bundled game data |
| `tools/probe/` | Debug page showing what OverlayPlugin sends |

## Credits

Item data comes from [XIVAPI](https://v2.xivapi.com/) and item sources from [Garland Tools](https://www.garlandtools.org/).

The code is under the [MIT License](LICENSE). The license doesn't cover game data, which belongs to Square Enix. FINAL FANTASY XIV © SQUARE ENIX. This is a fan project, not affiliated with Square Enix.
