# ALL THE GLORY: roadmap

The working plan after the two version 2s. Keep it current: move items when they ship, add new ones as they come up, and start each work session by reading this file.

Last reviewed: 2026-12-08, against `main` at `7e0973a` (2.0) and `v2-big-update` at `600e8f4`.

## Where things stand

There are **two separate version 2s**. Both were built from 1.0 on the same day, and neither contains the other's work:

| | `main`: "ALL THE GLORY 2.0" | branch `v2-big-update`: "Version 2" |
|---|---|---|
| How you play | One HTML file in Chrome or Edge | Windows desktop app (`.exe`, Electron); the HTML still builds |
| World | City grown to 17 x 17 blocks, 12 districts (Silicon Shoals, Lantern Quarter, The Foundry, Greenway Hills) | 13 x 13 city plus big central park, two enterable skyscrapers, the Velvet Ledger club, and outside the city: Dry Margin desert, Halfmoon Ridge forest and bridge, Fort Fortis base |
| Guns | Gunsmith with 8 part slots and 10 finishes; 70+ weapons | Three gun tiers with tier-based loot; workbench with live 3D attachments |
| Cars | 43 vehicles (VTOLs, superbikes, bus, hypercars) | About 50 real-inspired cars in five rarities; live 3D garage with visible mods |
| Co-op | Wi-Fi co-op by swapping codes (WebRTC); LAN needs a Node server | LAN with 4-character room codes built into the app; better netcode (delta snapshots, reliable events, prediction, survives minimizing) |
| Other | City life events, hideout decorating, five secret storylines, Ultra graphics | Body armor, wardrobe, reworked wanted stars, questlines (Bigfoot, the armory, legendary cars), eight secrets; split-screen off by default |

Checked 2026-12-08:
- Both build, and both pass the scripted test (`G.test.fresh(i)` / `G.test.run(i)`) on all 30 story missions with no errors in the browser console
- A test merge of `v2-big-update` into `main` conflicts in 14 files, including the core ones (`city.js`, `citydata.js`, `flow.js`, `sim.js`, `combat.js`, `menus.js`, `hud.js`, `vehicle.js`, `vehmodels.js`, `main.js`)
- Not covered by any automated check on either branch: side storylines, dates, side activities, the gun and car customization screens, co-op, and long free-roam sessions

## Goal 1: one game again

Everything else waits on this, because any work done on one branch has to be redone on the other. Decisions first, then the merge:

1. **Which base**: merge `v2-big-update` into `main`, or the other way round. Recommended: start from `v2-big-update` (its netcode, desktop app and outer world are the larger, harder-to-redo pieces) and bring 2.0's systems across one at a time
2. **Guns**: one system, not two. Likely the v2 tiers and live workbench, with 2.0's extra part slots (muzzle, barrel, underbarrel, ammo) and finishes folded in
3. **Cars**: combine the two rosters into one list with rarities, keep the 2.0 specials (VTOLs, bus, superbikes), and use the v2 garage for all of them
4. **Co-op**: keep v2's room-code LAN and netcode. Decide whether 2.0's copy-the-code Wi-Fi co-op stays as the internet option, since room codes only work on the same network
5. **World**: check that 2.0's four extra districts (which grow the city to 17 x 17) don't overlap where v2 put the desert, forest, base and park, and move things if they do
6. **How it ships**: the `.exe` only, or the `.exe` plus the single HTML file
7. After the merge: rerun the 30-mission test, play each district and outer area, and test co-op on two real computers

## 1. Needs attention

Problems and risks in what has already been built. Checked on `main` (2.0) unless it says otherwise; recheck each one after the merge.

| # | Item | Why |
|---|------|-----|
| A1 | **Title menu overflows at 1280x720**: "Controls" sits on top of the footer line and the list runs to the bottom edge | Visible on the first screen anyone sees. Laptops at 720p or with 150% scaling are common |
| A2 | **Saves can be lost**: they live only in the browser's local storage for that file path. Moving or renaming the HTML, switching browsers or clearing site data wipes them, and there is no export or import | Hours of progress can disappear without warning |
| A3 | **No save version number**: old saves are upgraded by filling in missing top-level keys (`fix()` in `src/sys/progress.js`) | Fine so far, but any change to the shape of existing data (nested fields, renames) will break old saves without anyone noticing |
| A4 | **Wi-Fi co-op has no reconnect**: a dropped connection means swapping codes again | Common on Wi-Fi. `v2-big-update` lets players rejoin mid-game with the room code, which may be enough if that becomes the only co-op |
| A5 | **Wi-Fi co-op over the internet uses STUN only (no relay)** | It fails on many home and mobile networks; the README warns about this, but players will still hit it |
| A6 | **Wi-Fi co-op has never been tested automatically**: `tools/lantest.js` covers LAN only | New 2.0 network code with no regression check |
| A7 | **Test the 2.0 content**: secret storylines, the gunsmith, hideout themes and furniture, new districts, city life events | Added in one large commit; none of it is in the scripted test |
| A8 | **Real-hardware check**: frame rate on Ultra in the new districts and with Heavy traffic and Crowded pedestrians, and a 30-minute free-roam session to look for memory growth | Only tested headless so far |

## 2. Planned

Goal 1 above. Add more items here when you decide to do them (move them up from section 3).

## 3. Suggested

Ideas, roughly in order of value for effort. Not committed to.

### Quick wins (2.1)

- **Save export and import** (a file or a copy-and-paste code) in the Load menu. Fixes most of A2
- **Settings**: field of view, subtitle size and background, camera shake on or off, controller stick sensitivity, and an option to hide HUD parts
- **Key rebinding** for keyboard and controller (currently fixed)
- **Accessibility**: colorblind-friendly colors for map markers, wanted stars and hacking UI
- **Version number in the corner of the title screen**, so co-op players can tell they are on the same build (there is already a build hash internally)

### Gameplay

- **Mission replay** from a menu once a mission is finished, with a best time and medal
- **Heist planning missions**: pick the approach (quiet, loud, hacked), crew loadout and getaway car before a big score
- **More for the dating partners after the finale**: they currently show up in the finale and the epilogue; give each a post-game job
- **Post-credits content**: new jobs that use the new districts, recurring bank-run events, a "Goldman's revenge" arc
- **Properties that do things**: the three buyable safehouses get the same customization as the laundromat
- **Use the outer world more**: side jobs, races and stunt jumps in the desert, forest and around Fort Fortis
- **Rival crew** that competes for jobs and robberies in free roam
- **Achievements** with a screen that shows progress

### Co-op

- **Reconnect** that puts you back in your own slot with your character (`v2-big-update` already allows joining mid-game)
- **Co-op-only content**: two-player heists that need one person hacking while another drives
- **Wi-Fi co-op for three players** (check that `invite()` works more than once, as LAN does)
- **Optional relay** for internet play when direct connection fails (would need a hosted TURN server; decide whether that is worth running)

### Tech and tooling

- **Run the scripted test in CI** (GitHub Actions with headless Chromium) so every push checks all 30 missions
- **Extend `G.test`** to cover secret storylines, dates and side activities
- **A Wi-Fi co-op test** like `tools/lantest.js`
- **Performance budget**: log frame time per district on a fixed camera path, so changes that slow the game down are caught

## 4. Open questions

- Is the game for you and friends only, or do you want to share it publicly (itch.io, a web link)? Sharing raises the priority of A1, A2, A5, accessibility and a public page
- Is a 3.0 a new city or more depth in Saint Vesper?
- Is touch or mobile play wanted at all? (Nothing supports it today)

## Done

Move items here with the version they shipped in.

- 2.0 (`main`): four new districts, gunsmith, new cars, city life, hideout customization, secret storylines, Wi-Fi co-op, Ultra graphics
- Version 2 (`v2-big-update`, not merged): desktop app, room-code LAN and new netcode, desert, forest, military base, park and skyscrapers, gun tiers and workbench, about 50 cars and garage, armor and wardrobe, questlines
- 1.0: open-world heist game with 30 missions, split-screen and LAN co-op
