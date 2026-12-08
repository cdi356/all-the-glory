# ALL THE GLORY: roadmap

The working plan after 2.0. Keep it current: move items when they ship, add new ones as they come up, and start each work session by reading this file.

Last reviewed: 2026-12-08, against commit `7e0973a` (2.0).

## Where things stand

- 2.0 is on `main`; `dist/all-the-glory.html` matches a fresh build of `src/`
- The scripted test (`G.test.fresh(i)` / `G.test.run(i)`) passes all 30 story missions with no errors in the browser console
- Not covered by any automated check: the five secret storylines, dates, side activities (arena, races, taxi, vigilante, stunt jumps), the gunsmith, hideout decorating, Wi-Fi co-op, and long free-roam sessions

## 1. Needs attention

Problems and risks in what has already shipped. Do these first.

| # | Item | Why |
|---|------|-----|
| A1 | **Title menu overflows at 1280x720**: "Controls" sits on top of the footer line and the list runs to the bottom edge | Visible on the first screen anyone sees. Laptops at 720p or with 150% scaling are common |
| A2 | **Saves can be lost**: they live only in the browser's local storage for that file path. Moving or renaming the HTML, switching browsers or clearing site data wipes them, and there is no export or import | Hours of progress can disappear without warning |
| A3 | **No save version number**: old saves are upgraded by filling in missing top-level keys (`fix()` in `src/sys/progress.js`) | Fine so far, but any change to the shape of existing data (nested fields, renames) will break old saves without anyone noticing |
| A4 | **Wi-Fi co-op has no reconnect**: a dropped connection means swapping codes again | Common on Wi-Fi; LAN co-op has the same gap |
| A5 | **Wi-Fi co-op over the internet uses STUN only (no relay)** | It fails on many home and mobile networks; the README warns about this, but players will still hit it |
| A6 | **Wi-Fi co-op has never been tested automatically**: `tools/lantest.js` covers LAN only | New 2.0 network code with no regression check |
| A7 | **Test the 2.0 content**: secret storylines, the gunsmith, hideout themes and furniture, new districts, city life events | Added in one large commit; none of it is in the scripted test |
| A8 | **Real-hardware check**: frame rate on Ultra in the new districts and with Heavy traffic and Crowded pedestrians, and a 30-minute free-roam session to look for memory growth | Only tested headless so far |

## 2. Planned

Nothing written down survives from before this file. Add items here when you decide to do them (move them up from section 3).

## 3. Suggested

Ideas, roughly in order of value for effort. Not committed to.

### Quick wins (2.1)

- **Save export and import** (a file or a copy-and-paste code) in the Load menu. Fixes most of A2
- **Settings**: field of view, subtitle size and background, camera shake on or off, controller stick sensitivity, and an option to hide HUD parts
- **Key rebinding** for keyboard and controller (currently fixed)
- **Accessibility**: colorblind-friendly colors for map markers, wanted stars and hacking UI
- **Version number in the corner of the title screen**, so co-op players can tell they are on the same build (there is already a build hash internally)
- **Bump `package.json` to 2.0.0** to match the release

### Gameplay

- **Mission replay** from a menu once a mission is finished, with a best time and medal
- **Heist planning missions**: pick the approach (quiet, loud, hacked), crew loadout and getaway car before a big score
- **More for the dating partners after the finale**: they currently show up in the finale and the epilogue; give each a post-game job
- **Post-credits content**: new jobs that use the new districts, recurring bank-run events, a "Goldman's revenge" arc
- **Properties that do things**: the three buyable safehouses get the same customization as the laundromat
- **Rival crew** that competes for jobs and robberies in free roam
- **Achievements** with a screen that shows progress

### Co-op

- **Reconnect** for LAN and Wi-Fi (rejoin the same slot and keep your character)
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

- 2.0: four new districts, gunsmith, new cars, city life, hideout customization, secret storylines, Wi-Fi co-op, Ultra graphics
- 1.0: open-world heist game with 30 missions, split-screen and LAN co-op
