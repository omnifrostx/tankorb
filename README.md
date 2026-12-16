# TankOrb

## Controls
| Action | Key |
|---|---|
| Move | W A S D |
| Shoot | Hold left-click, or Space |
| Camera | **Hold right-click** and drag (you can keep shooting with left-click) |
| Shift lock (hides the cursor, camera follows the mouse, tank shoots at the crosshair) | Shift |
| Auto fire | E |
| Spin tank clockwise | R |
| Face backwards (barrels point away from the cursor; with a shotgun the knockback launches you forward) | F |
| Evolve menu (open / close) | Q |
| Pick an evolution (menu open) | 7 / 8 / 9, or click the card |
| Upgrades | 1-6 (or click) |
| Zoom | Mouse wheel |
| Map | Z |
| Light / dark theme | T |
| Mute all sound | M |
| Settings (render distance, camera speed, sound, theme) | Esc |

## How things work
- **Evolving is optional.** When you reach a level that unlocks a new tank, the evolve menu opens by itself. Press Q to close it;
  a red badge on the evolve button (next to your level bar) shows how many evolutions you can still take. The menu always shows the
  next 1-3 tanks with a picture, the level you need, and a yellow bar for how close you are.
- **Reset** (green button, top-left): keep your level, get every upgrade point back unspent, go back to the basic tank. Only works out of combat.
  Hitting another tank, or being hit by one, starts a 15-second combat timer (shown bottom-left, with the crossed swords). Each hit restarts it.
- **Bullet Health** (upgrade 6) decides who wins when bullets collide, and bullets hit for (their current health) x a damage factor, so it multiplies
  damage. The Damage stat and levels only add a little. Inside a tank family, more barrels = more starting bullet health (octo beats penta);
  shotguns start with the most. A bullet that survived a clash is weakened and hits softer.
- **Map**: 860 x 860 with walls (rectangles, L, > and U shapes). Four big L walls surround the middle courtyard, which is full of pentagons, hexagons and alphas.
  Bullets pop on walls; tanks and shapes slide along them.
- **XP**: square 45, triangle 100, pentagon 300, hexagon 1,400, alpha 10,000. Level 200 takes about 3.5 million XP in total. Evolution levels:
  15, 30, 45, 60, 75, 90, 100, 110, and ULTRA at 130.
- **Chest & Bag** (FFA Online): every 5 minutes a gold chest spawns somewhere clear of walls. It is a square crate **2x as wide as the yellow omega cube** with
  75,000 HP (5x the omega), glows, has a light beam, and shows as a pulsing gold square on the minimap for everyone. Whoever lands the last hit gets a Chest.
  Press **B** (or the Bag button) to open the Bag: the Tanks tab lists what you own with rarity and value, the Chests tab has the Open button.
  The server rolls the prize. Edit `items.js` to add items, change rarity / value (`rap`) or change drop chances (`weight`).
  **Inventories are server-owned.** The server ignores whatever inventory a client claims. Signed-in players' items live in Firestore `inventories/{uid}`
  (locked to all clients in `firestore.rules`) and are read and written by `server.js` with a service account: set env `FIREBASE_SERVICE_ACCOUNT` (the JSON text)
  or `FIREBASE_SERVICE_ACCOUNT_FILE` (a path), and publish the new rules. Without it, accounts and guests start empty and keep prizes only for that session.
  Bot Server items are a separate, browser-only sandbox (localStorage); they are never saved to Firebase or used online.
  Chest size and HP: `CHEST_SIZE` / `CHEST_HP` in `logic.js`.
- **Admin panel** (top-right, under the leaderboard): give any amount of XP or upgrade points, bypass the per-stat limit, spawn bots with
  any XP and any tank, remove spawned bots, god mode. It is open to everyone for now; set `ADMIN_ENABLED` in `main.js` (and the checks in the
  `admin...` functions in `logic.js`) when you add accounts.

## Tuning
- Map size, wall layout, shape counts, combat time: `CFG` at the top of `logic.js`.
- Tank stats (`pen` = starting bullet health, `spread`, `bsize`, `recoil`, unlock `lvl`): the `CLASSES` table in `logic.js`.
- XP curve: `xpNeed` in `logic.js`. Shape XP: `SHAPE_SPECS`.

## Notes
- Browsers only play sound after a click or key press, so the music starts when the player first clicks or types.
- Three.js is loaded from the jsDelivr CDN (see the `importmap` in index.html). To self-host, download
  `three.module.js` into the repo and change that one URL.
- Settings (name, theme, render distance, camera speed, volumes) are saved in each player's browser.
- Single-player against bots. Real multiplayer would need a server (e.g. Node + WebSockets).
