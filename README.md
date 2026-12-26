# Emberleaf: The Hollow Crown

An original 16-bit, top-down action-adventure in the spirit of the SNES classics — playable in any modern web browser, solo or in optional drop-in/drop-out co-op for up to four adventurers.

**Play now:** <https://jimbravo.github.io/emberleaf-chronicles/>

Wake six sleeping beacons, cross seven regions, sail to five hidden islands, fish, forge, dye, and climb the Crown of Cinders to end the Hollow King's reign. No ROMs, no Nintendo assets: every pixel, note and line of dialogue is generated in code.

---

## Highlights

- **A large, hand-shaped overworld (224 × 160 tiles, 7 regions)** — Emberfall Vale, Mistwood, Sunreach Coast, Highwind Cliffs, Frostpeak, Ashen Marsh and Sunken Dunes — with 7 towns, 12 dungeons (8 story + 4 optional), 6 beacons, 5 boat-only islands, 25 treasure chests, 14 fairy springs, 14 wayfarer camps, 13 fishing spots, 13 inscribed ruins, 3 boat docks, signposts, quest boards and 39 townsfolk to talk to. Roads, trails and landmarks are generated deterministically and every town, dungeon, beacon, dock, chest and NPC is reachable on foot from Emberfall.
- **Zelda-style combat and progression** — sword, bow and boomerang with three attack styles, dodge-free hit-and-run combat, 12 monster families, elite variants, 12 patterned bosses with two phases, heart drops, destructible feeling pressure via knockback and stun.
- **Optional 1–4 player online co-op** — host a room at any time to get a 5-character **game code**; friends join from the title screen or the in-game menu with that code (or an invite link), and can leave and rejoin whenever they like while the host stays. You can also start a session from the title with **Host Co-op**.
  - The host runs the shared world (enemies, drops, bosses, dungeons, chests, beacons and the clock). Guests keep their own hero, gear, coins, quests and story progress, and bring them into every room they join.
  - **Text chat** with `T`; messages show in the corner and in the chat box.
  - **Optional voice chat** (browser microphone, WebRTC) from the Co-op Party panel. It needs HTTPS (or localhost) and microphone permission. Text chat always works even when voice does not.
- **Deep town services** — every town has:
  - **Wayfarer's Rest (Inn):** sleep one night (+8 in-game hours) or take a long retreat (+72 hours) to restock dungeons and refill hearts.
  - **Trail Outfitters:** basic gear for sale.
  - **Ember Forge (Smith):** upgrade the sword, bow and boomerang to level 10 with coins (plus Ember Ore from level 3 upward), and reforge any gear up to +3.
  - **Mirror & Thread (Tailor):** change gender presentation, hair style, skin tone, hair color and outfit color for free; dye any gear piece for 15 coins.
  - **Curio & Trade:** potions/tonics/elixirs, regional specials (including the Gale Boomerang and Ember Ore), rare gear, selling spare gear and materials, and a **Buy Back** tab that keeps your last 20 sales.
  - **Elder Hall** and a **Quest Board** with 9 side quests per town.
- **63 side quests** — hunts, gathering, fishing, deliveries, exploration, island-hopping, sleeping, dyeing, dungeon trials and upgrade trials (which award Heart Containers).
- **10-act main story** with escalating dungeons, weapon and gear rewards, beacons to light and an ending you can keep playing after.
- **Re-runnable dungeons** — a cleared dungeon restocks after 3 in-game days (72 in-game hours). The dungeon journal on the map shows each timer, and sleeping at an inn speeds time along. Each run rolls fresh room layouts and loot; epic boss gear is a first-clear reward per run, while coins and ore keep dropping.
- **Boating and fishing** — launch a boat from any dock, sail the coasts and outer sea, land on island shores, and fish from the boat with `F` or from marked fishing ripples on foot with `E`. A small timing mini-game reels in regional fish (plus the rare Moon Koi and the occasional old boot).
- **Full character customization** — hero, heroine or wayfarer styling; six hair styles; six skin tones; eight hair colors; ten outfit colors; plus head gear, body gear and charms that visibly change your hero and are dyed at the tailor. Everyone starts with a Traveler's Tunic.
- **Procedural pixel art and music** — everything is drawn on a 480×270 canvas and synthesised with the Web Audio API: no image or audio files. Music shifts between title, overworld, town, dungeon, boss, and victory themes.
- **Autosave** in the browser (localStorage), a Continue button, safe respawn at Emberfall when you fall (you lose a small slice of coins, never gear or quests).

## Controls

| Action | Keys |
| --- | --- |
| Move | `W A S D` or Arrow keys |
| Sword | `J` or `Z` |
| Bow (once found) | `K` or `X` |
| Boomerang (once found) | `R` |
| Interact / talk / enter / sail ashore | `E` or `Enter` |
| Quick potion | `Q` |
| Fish from a boat (or beside a ripple) | `F` |
| Inventory / Map / Journal / Hero | `I` / `M` / `L` / `C` |
| Co-op chat | `T`, type, `Enter`; `Esc` to close |
| Pause menu / close panel | `Esc` |

### Touch controls (phones and tablets)

On a touch device an on-screen control layer turns on by itself when play starts, and stays off on desktop browsers. `?touch=1` or `?touch=0` in the URL forces it on or off (handy for testing on a computer).

- **Move:** the direction pad in the bottom-left corner. It follows your finger in eight directions.
- **Actions (bottom-right):** `J` Swing (attack), `E` Talk (interact), `K` Bow, `R` Boomerang, `Q` Potion, `F` Fish. Hold Swing to keep attacking. Each button shows the same key letter that the prompts mention, so "Press E to talk" matches the `E` button.
- **Menus (bottom-centre):** Bag, Map, Quests, Hero, Chat and Menu. On a narrow screen in portrait these fold into one `☰ Menu` button; the pause menu holds the same six entries.
- **No overlap with the HUD:** on touch devices the keyboard-only HUD rows (bottom-left weapon slots and bottom-right key buttons) are hidden, the action prompt moves up, and the chat log moves to the top. The pad and buttons then sit in the free bottom corners. The controls hide while a menu, dialogue, fishing game, creator or chat box is open, and come back when it closes.
- Menus, shops, dialogue, the fishing bar, the title screen and the character creator use normal buttons and scrollable panels, so they work by tapping and dragging.
- A keyboard is still needed on desktop. Gamepads are not supported.


## Co-op quick start

1. **Host:** from the title screen choose **Host Co-op** (creates a new host hero) or press `Esc` → **Co-op Party** → **Host a Session** to open your current save. Share the 5-character room code or invite link.
2. **Guest:** choose **Join With Code** on the title screen, enter the code, and create (or bring your saved) hero.
3. **Play:** drop in and out as you like. **Co-op Party → End Session** (host) or **Leave Session** (guest) returns you to solo play. The host leaving ends the session for everyone; guests can rejoin the same code while the host stays.
4. **Chat:** press `T`. For voice, open **Co-op Party** and choose **Turn Voice On**.

Signaling uses the public PeerJS cloud broker; gameplay traffic is direct WebRTC between browsers. No account is needed. If the public broker is unreachable (some strict networks), hosting will report a timeout — solo play is unaffected.

## Content size and playtime — honest estimates

The game was built to a 16–20 hour base-game target, with side content designed to stretch far beyond that. What is verified and what is estimated:

- **Verified by automated tests:** world connectivity, dungeon room generation, economy/forging rules, quest tracking, clock/dungeon-reset rules, save round-trips, a 59-check browser end-to-end run (solo flow, menus, shops, dungeon, fishing, boating, two-browser co-op including join, sync, chat, dungeon follow, leave/rejoin and host migration back to solo), and a 37-check touch-control run (on-screen controls appear only on touch devices, stay inside the game view, do not overlap the HUD, and drive movement, attack, talk, menus and maps by touch).
- **Estimated, not playtested to completion:** a first-time main story run is estimated at roughly **14–20 hours** (10 acts, 8 story dungeons of 6–15 rooms with bosses, six beacons spread across the map, gold/ore costs for late weapon levels). The **63 side quests** and optional dungeons are estimated to add **25–45+ hours** for completionists. These are design estimates from content counts and tuning, not the result of a full human playthrough; balance may be adjusted by editing the data tables in `src/data/`.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev       # http://127.0.0.1:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
npm test          # Vitest unit tests (world, dungeons, economy, quests, time, save)
npm run build && npm run test:e2e   # Playwright browser smoke test (co-op) plus the touch-control test
npm run test:touch                  # touch controls only (phone, portrait phone and tablet emulation)
```

The end-to-end test uses a locally installed Chrome or Edge (override with `CHROME_PATH`), starts its own preview server on a random port, and writes screenshots to the OS temp folder (`emberleaf-shots`). Two-browser co-op in that test needs outbound access to the PeerJS cloud broker.

## Project layout

```
index.html                 HUD, modals, title screen, layers
src/main.js                Boot: fonts, styles, Game
src/style.css              Core UI, HUD, title, dialogue, fishing, creator
src/style-menus.css        Modal menus, shops, journal, map, co-op, help, ending
src/core/                  Deterministic RNG/noise and small utilities
src/data/                  Items/gear/weapons, world tables, quests, dialogue generators
src/game/world.js          Deterministic overworld generator + collision helpers
src/game/dungeon.js        Deterministic dungeon room generator (30×17 rooms)
src/game/time.js           Clock (1 real second = 2.5 in-game minutes) + dungeon reset rules
src/game/inventory.js      Profile, equipment, shops, buyback, forging, dyeing, appearance
src/game/combat.js         Enemies, bosses, projectiles, drops, co-op snapshots
src/game/network.js        PeerJS host/join, mesh lanes for voice, voice calls
src/game/audio.js          Procedural Web Audio music and sound effects
src/game/render.js         Canvas pixel-art renderer, hero/NPC/enemy/boss/boat drawing, world map
src/game/ui.js             Modal plumbing, HUD, chat, dialogue, fishing overlay, creator
src/game/menus.js          Pause, inventory, hero, journal, map, shops, board, inn, co-op, help, ending
src/game/engine.js         Game class core: loop, input, movement, camera, rendering, HUD
src/game/engine-play.js    Interactions, shops, quests, loot, rest, fishing, death, menus
src/game/engine-net.js     Hosting/joining, snapshots, client requests, reward resolution
tests/unit/                Vitest suites
src/game/touch.js          On-screen touch controls (touch devices only)
tests/e2e/smoke.mjs        Playwright end-to-end smoke test
tests/e2e/touch.mjs        Playwright touch-control test (phone, portrait, tablet)
.github/workflows/deploy.yml  Builds, tests and deploys to GitHub Pages on push to main
```

## Technical notes and limitations

- **Saving** is per browser via `localStorage` (`emberleaf.save.v1`, `emberleaf.settings.v1`); there are no accounts or cloud saves. Guests joining a room bring the hero saved in their own browser.
- **Co-op trust model:** the host is authoritative for enemies, drops, world flags and scene changes. Basic range and cooldown checks are applied to guest requests, which is suitable for play with friends but is not an anti-cheat design.
- **Room codes** map to a fixed PeerJS peer ID (`emberleaf-v1-<CODE>`); a taken code is retried automatically. Room signaling depends on the public PeerJS broker.
- **Voice chat** is optional and browser-dependent; echo cancellation and mute are handled with standard WebRTC controls. It was exercised only with Chrome's fake media devices in automated tests — real microphones have not been verified.
- **Balance, story length and pacing** are tuned from content tables and automated checks, not from a full human playthrough. See the playtime section above.
- **Browsers:** current Chrome, Edge and Firefox are the target. A keyboard is needed on desktop; phones and tablets use the on-screen controls. Touch was tested with Chrome's phone and tablet emulation (landscape phone, portrait phone, tablet), not on physical devices.
- Original setting, characters, names, art and audio. Not affiliated with or derived from Nintendo assets.

## License

MIT — see [LICENSE](LICENSE).
