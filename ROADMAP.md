# ALL THE GLORY: roadmap

The working plan. Keep it current: move items when they ship, add new ones as they come up, and start each work session by reading this file.

Last reviewed: 2026-12-08, against `claude/admiring-clarke-0kw6ka` at `0d7e383`.

## Where things stand

- **One game again.** `v2-big-update` (desktop app, room-code LAN, desert, forest, Fort Fortis, workbench, ~50 cars, armor, questlines) is the base, with all of 2.0 merged in (bigger city, city life, hideout decor, secret storylines, gunsmith, internet co-op). Merge decisions:
  - **Map**: 2.0's 17 x 17 city kept; v2's northern mainland moved 440 m north so the causeway meets the new city edge. World radius 2400 -> 2900. The Foundry's district letter is now K (F is Fort Fortis)
  - **Guns**: the 3D workbench fits sights, grips, magazines, stocks and finishes; the gunsmith keeps barrels, muzzles, underbarrels and ammo. 2.0 weapons are Street or Pro tier by price; the five storyline weapons are never loot
  - **Cars**: both rosters together, 2.0 cars get rarities automatically
  - **Co-op**: room-code LAN is the main one; the code-swap mode stays as **Internet co-op**
- **Multiplayer is LAN only**: the Multiplayer tab (inventory, I) lists everyone on the Wi-Fi and their party, with Invite / Ask to join and Join / Accept. Room codes, Internet co-op and split-screen are gone from the menus (their code is still in the repo, unused)
- **Launcher** (same as HERDFALL's) opens before the game: Stable = `main`, Latest = `dev`, plus pull requests and a local folder in developer mode
- **Checked**: all 30 story missions, all 15 secret-storyline jobs and 4 of 5 questlines pass the scripted test ("Pink Tie" sticks in the test on the original v2 too). The desktop app runs: launcher, then Play opens the game
- **Branches**: the merge and launcher are only on `claude/admiring-clarke-0kw6ka`. `main` and `dev` are still the old 2.0, so Stable and Latest download 2.0 until the work is merged

## Next up

1. **Merge the work into `dev`** (then `main` once it has been played), so the launcher's Stable and Latest get the merged game
2. **Build the `.exe` on Windows** (`npm run exe`) and play it: the moved north, the new districts, both gun screens, co-op on two computers
3. **Old 2.0 saves**: sight, magazine or stock parts from the gunsmith keep their effect and can stack with workbench attachments. Move them over to the workbench on load
4. **Re-check the items below** against the merged game

## 1. Needs attention

Problems and risks found in 2.0 before the merge. Recheck each one in the merged game.

| # | Item | Why |
|---|------|-----|
| A1 | **Title menu overflows at 1280x720**: "Controls" sits on top of the footer line and the list runs to the bottom edge | Visible on the first screen anyone sees. Laptops at 720p or with 150% scaling are common |
| A2 | **Saves can be lost**: they live only in local storage (in the desktop app, its data folder; in a browser, that browser), with no export or import | Hours of progress can disappear without warning |
| A3 | **No save version number**: old saves are upgraded by filling in missing top-level keys (`fix()` in `src/sys/progress.js`) | Fine so far, but any change to the shape of existing data (nested fields, renames) will break old saves without anyone noticing |
| A4 | **Co-op has no reconnect**: a dropped connection means swapping codes again | Common on Wi-Fi. `v2-big-update` lets players rejoin mid-game with the room code, which may be enough if that becomes the only co-op |
| A5 | **Wi-Fi co-op over the internet uses STUN only (no relay)** | It fails on many home and mobile networks; the README warns about this, but players will still hit it |
| A6 | **Wi-Fi co-op has never been tested automatically**: `tools/lantest.js` covers LAN only | New 2.0 network code with no regression check |
| A7 | **Test the 2.0 content**: secret storylines, the gunsmith, hideout themes and furniture, new districts, city life events | Added in one large commit; none of it is in the scripted test |
| A8 | **Real-hardware check**: frame rate on Ultra in the new districts and with Heavy traffic and Crowded pedestrians, and a 30-minute free-roam session to look for memory growth | Only tested headless so far |

## 2. Planned

Nothing yet beyond *Next up*. Move items up from section 3 when you decide to do them.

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
- Launcher (HERDFALL-style) and the merge of 2.0 with v2 (2026-12-08, not on `main` yet)
- Version 2 (`v2-big-update`): desktop app, room-code LAN and new netcode, desert, forest, military base, park and skyscrapers, gun tiers and workbench, about 50 cars and garage, armor and wardrobe, questlines
- 1.0: open-world heist game with 30 missions, split-screen and LAN co-op
