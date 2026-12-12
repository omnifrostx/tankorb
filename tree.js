// tree.js - the full tank tree (Tank Game! update 3.1): 153 tanks, who evolves from whom, and what each one is like.
//
// Each tank is ONE line in TREE below:  [key, name, level, evolves-from, family, barrels, tweaks]
//   * evolves-from: the tank(s) you must be to become this one. "Into" lists are worked out from these.
//   * family: sets the base feel (see FAM). More barrels automatically means weaker bullets / slower volleys but a tougher body.
//   * barrels: [sideways offset, angle in degrees] like in logic.js
//   * tweaks: anything that overrides the family + barrel-count defaults (see mk() in logic.js for the list of fields).
// The numbers are a first balance pass, written by feel. Tune them freely: every tank is in one place.
//
// Mechanics that exist: single bullets, pellets (shotguns), spikes + body damage, the energy-bar railgun, and three new ones:
//   slow  - bullets that slow what they hit (Freezers)       home - bullets that steer at enemies (stand-in for Drones)
//   frag  - bullets that burst into fragments (Clusters)
// Abilities from the original (Cloak, Ambush, Binoculars, Sentry, Sniper/Hunter modes) are kept as `tags` but do nothing yet.

// ============================================================================================================
//  EASY EDITING  (this is the only file you need to touch to change the tank tree)
// ============================================================================================================
//  REMOVE a tank   - add its key to DISABLED just below, or move its line from TREE down to SHELF. Nothing breaks: tanks that
//                    evolved from it now evolve from ITS parents instead, so the tree stays connected.
//  TURN ON a tank  - the SHELF holds 113 finished tanks that are switched off (several still need work). Move a line from SHELF up into TREE.
//  ADD a tank      - add a line to MY_TANKS at the bottom of this file (a template is there). Give it a new key,
//                    a name, the level it unlocks at, which tank(s) it evolves from, a family and some barrels.
//                    It shows up as an evolution choice of those tanks automatically.
//  CHANGE a tank   - edit its line: level, parents, barrels or tweaks.
//  Server and players must all use the SAME tree.js (the server refuses players whose copy differs, so refresh after changing it).
export const DISABLED = [
  // 'scatter',        <- example: removes Scatter; Grapeshot would then evolve from Fiveway
];

// Tanks marked  quest: true  below are the ones that are earned through quests in the original game.
// While this is false they are NOT obtainable by players (staff can still use them). Set it to true to let everyone evolve into them.
export const QUEST_TANKS_OBTAINABLE = false;

// Tier bonus (applied to every tank by its unlock level): health x (1 + level/HP), bullet damage x (1 + level/DMG), bullet health x (1 + level/PEN).
// Smaller numbers = bigger bonus for the late tanks. Hyper (level 300) gets x6 health and x3.5 damage with the defaults below.
export const TIER = { HP: 60, DMG: 120, PEN: 150 };

export function buildTree(mk, H) {
  const { fan, ring, row } = H;
  const groups = (k, per, gap) => ring(k).flatMap(([, a]) => Array.from({ length: per }, (_, i) => [(i - (per - 1) / 2) * gap, a]));
  const rear = [0, 180];

  // ---- family defaults (before barrel-count scaling) ----
  const FAM = {
    sh: { label: 'Shooter', bw: .55, bl: 1.6, reload: .95, dmg: 1.0, bsize: .9, pen: .95, recoil: .25, spread: .03, life: 2.1 },
    sn: { label: 'Sniper', bw: .5, bl: 2.5, reload: 1.5, dmg: 2.0, bspeed: 2.0, bsize: .75, pen: 1.15, recoil: .7, life: 3.4, hp: .85, speed: .93, spread: 0 },
    sp: { label: 'Spammer', bw: .9, bl: 1.3, reload: .3, dmg: .42, bspeed: 1.05, bsize: .7, pen: .5, recoil: .2, spread: .07 },
    gt: { label: 'Spammer (Gatler)', bw: .5, bl: 1.8, alt: true, reload: .14, dmg: .42, bspeed: 1.1, bsize: .62, pen: .55, recoil: .1, spread: .06, life: 1.8 },
    me: { label: 'Melee', hp: 1.4, speed: 1.2, body: 4.5, recoil: 0 },
    sk: { label: 'Spiker', bw: .45, bl: 1.4, reload: .85, dmg: .6, bsize: .8, pen: .7, spread: .03, life: 1.8, hp: 1.25, speed: 1.1, body: 2.5, spikes: 6, recoil: .15 },
    dr: { label: 'Drone', bw: .8, bl: 1.3, bspeed: .5, life: 7, bsize: 1.5, dmg: .8, pen: 1.6, reload: .8, home: 3, recoil: .2, spread: .05 },
    sg: { label: 'Shotgun', bw: 1.0, bl: 1.2, pellets: 5, spread: .26, reload: 2.2, dmg: .55, bspeed: 1.15, bsize: .8, pen: 2.0, recoil: 30, life: 1.0 },
    hv: { label: 'Heavy', bw: 1.2, bl: 1.3, bspeed: .7, life: 2.6, bsize: 2.0, dmg: 2.0, pen: 2.2, reload: 1.6, hp: 1.3, speed: .85, recoil: 6 },
    cl: { label: 'Cluster', bw: .9, bl: 1.4, bspeed: .85, life: .9, bsize: 1.4, dmg: .9, pen: 1.4, reload: 1.3, recoil: 2, spread: .02 },
    fr: { label: 'Freezer', bw: .7, bl: 1.6, reload: .7, dmg: 1.1, bsize: .95, pen: .8, bspeed: 1.0, slow: 1.2, fx: 2, heat: 'ice', recoil: .2, spread: .03, life: 2.0 },      // fx 2 = glowing ice shots
    fl: { label: 'Flame', bw: .9, bl: 1.2, reload: .06, dmg: .4, bspeed: .75, bsize: 1.25, pen: .4, life: .5, spread: .2, recoil: .05, fx: 1, burn: 1.2, heat: 'fire' },   // fx 1 = fire shots that set targets alight
    rl: { label: 'Railgun', bw: .55, bl: 2.7, rail: true, beamMult: 20, meleeResist: .35, bspeed: 1.2, hp: .5, speed: .95, body: .5, size: 1.05, recoil: 22 },
  };
  const ALT = { barrels: [[-.5, 0], [.5, 0]] };

  const TREE = [

    // ------------------------------------------------------------------ Shooter
    ['basic', 'Default', 0, [], 'sh', [[0, 0]], { reload: 1, dmg: 1, bsize: 1, pen: 1, recoil: .5, spread: 0, bw: .68, bl: 1.75, life: 2.2 }],
    ['double', 'Double', 15, ['basic'], 'sh', ALT.barrels, { alt: true, spread: .02, reload: .62, dmg: .8, bsize: .9, pen: .66, recoil: .3, bw: .5, bl: 1.7 }],
    ['side', 'Side', 15, ['basic'], 'sh', [[0, 0], [0, 90], [0, -90]], { reload: .85, dmg: .8 }],
    ['apex', 'Apex', 30, ['side'], 'sh', [[0, 0], [0, 140], [0, -140]], {}],
    ['doubleSide', 'Double Side', 30, ['double', 'side'], 'sh', [[-.5, 0], [.5, 0], [0, 90], [0, -90]], {}],
    ['fourway', 'Fourway', 30, ['side'], 'sh', ring(4), { recoil: 0 }],
    ['triway', 'Triway', 30, ['double'], 'sh', fan(3, 56), {}],
    ['eightway', 'Eightway', 42, ['fourway'], 'sh', ring(8), { recoil: 0 }],
    ['fiveway', 'Fiveway', 42, ['triway'], 'sh', fan(5, 100), {}],
    ['guardian', 'Guardian', 42, ['apex'], 'sh', [[-.4, 0], [.4, 0], rear], {}],
    ['triDouble', 'TriDouble', 42, ['doubleSide'], 'sh', [...row(3, .55), rear], {}],
    ['triple', 'Triple', 42, ['triway'], 'sh', fan(3, 44), { life: 2.0 }],
    ['fourDouble', 'FourDouble', 60, ['triDouble'], 'sh', [...row(4, .5), rear], {}],
    ['orbitronJr', 'Orbitron Jr', 60, ['apex'], 'sh', [[0, 0], [0, 120], [0, -120]], {}],
    ['rocket', 'Rocket', 60, ['guardian'], 'sh', [[0, 0]], { reload: .85, dmg: 1.6, bsize: 1.35, bspeed: 1.15, pen: 1.2, bw: .8, recoil: 2 }],
    ['scatter', 'Scatter', 60, ['fiveway'], 'sh', fan(7, 120), {}],
    ['grapeshot', 'Grapeshot', 80, ['scatter'], 'sh', fan(9, 150), {}],
    ['orbitron', 'Orbitron', 80, ['orbitronJr'], 'sh', ring(6), { recoil: 0 }],
    ['phoenix', 'Phoenix', 80, ['rocket'], 'sh', [[0, 0], [0, 24], [0, -24]], { reload: 1, dmg: 1.1, bsize: 1.2, pen: 1.25, recoil: 2 }],
    ['quad', 'Quad', 80, ['triple'], 'sh', ring(4), { recoil: 0 }],
    ['twelveway', 'Twelveway', 80, ['eightway'], 'sh', ring(12), { recoil: 0 }],
    ['dualPhoenix', 'Dual Phoenix', 110, ['phoenix'], 'sh', [[-.7, 0], [-.7, 24], [.7, 0], [.7, -24], rear], { dmg: .9, bsize: 1.1, pen: 1.2 }],
    ['sideOrbitron', 'Side Orbitron', 110, ['orbitron'], 'sh', ring(7), { recoil: 0, admin: true }],     // unreachable in 3.1, so staff-only here too
    ['orbitronSr', 'Orbitron Sr', 130, ['orbitron', 'sideOrbitron'], 'sh', ring(8), { recoil: 0, dmg: .75, pen: 1.1, hp: 1.4 }],
    ['orchestra', 'Orchestra', 130, ['quad'], 'sh', groups(4, 3, .5), { recoil: 0 }],
    ['ultra', 'ULTRA', 130, ['twelveway'], 'sh', ring(16), { recoil: 0 }],
    ['prime', 'Prime', 200, ['orbitronSr'], 'sh', ring(12), { recoil: 0, dmg: .9, pen: 1.3, hp: 1.8, size: 1.3 }],
    ['hyper', 'Hyper', 300, ['ultra'], 'sh', ring(24), { recoil: 0, dmg: 1.0, pen: 1.4, hp: 2.2, size: 1.4 }],

    // ------------------------------------------------------------------ Railgun
    ['railgun', 'Railgun', 110, ['basic'], 'rl', [[0, 0]], {}],
    ['doubleRailgun', 'Double Railgun', 130, ['railgun'], 'rl', [[-.5, 0, .75], [.5, 0, .75]], { beamMult: 14, bw: .6, hp: .55, size: 1.1 }],      // laid out like the Double tank; one beam per barrel: [offset, angle, beam half-width] (the beams overlap, so there are no gaps)
    ['tripleRailgun', 'Triple Railgun', 200, ['doubleRailgun'], 'rl', [[-.75, 0, .8], [0, 0, .9, 1.5], [.75, 0, .8]], { beamMult: 9.5, bw: .6, hp: .6, size: 1.2 }],      // three barrels packed tight, thick middle one (4th number = thickness); the beams overlap into one wide beam

    // ------------------------------------------------------------------ Freezer
    ['freezer', 'Freezer', 15, ['basic'], 'fr', [[0, 0]], {}],
    ['doubleFreezer', 'Double Freezer', 30, ['freezer'], 'fr', ALT.barrels, { alt: true, reload: .5 }],
    ['tripleFreezer', 'Triple Freezer', 60, ['doubleFreezer'], 'fr', fan(3, 36), { slow: 1.4 }],
    ['megaFreezer', 'Mega Freezer', 80, ['tripleFreezer'], 'fr', [[0, 0]], { bsize: 1.7, dmg: 2.2, reload: 1.0, slow: 2.2, pen: 1.4, bw: .9 }],

    // ------------------------------------------------------------------ Flame
    ['flame', 'Flame', 15, ['basic'], 'fl', [[0, 0]], {}],
    ['doubleFlame', 'Double Flame', 30, ['flame'], 'fl', ALT.barrels, { alt: true, reload: .05 }],
    ['tripleFlame', 'Triple Flame', 60, ['doubleFlame'], 'fl', fan(3, 30), { reload: .09 }],
    ['megaFlame', 'Mega Flame', 80, ['tripleFlame'], 'fl', [[0, 0]], { bsize: 2, dmg: .6, reload: .08, life: .6, bw: 1.2 }],
    ['flareback', 'Flareback', 110, ['megaFlame'], 'fl', [[0, 0], rear], { bsize: 2, dmg: .65, reload: .09, life: .65, bw: 1.2, hp: 1.3 }],
  ];

  // ------------------------------------------------------------------ SHELF: tanks that are turned OFF
  // These are finished lines that are not in the game right now (several still need work). To turn one on, MOVE its line up into TREE
  // (its parents must be in TREE too). They are plain data here and have no effect on the game.
  // eslint-disable-next-line no-unused-vars
  const SHELF = [

    // ------------------------------------------------------------------ Shooter + Sniper
    ['seeker', 'Seeker', 30, ['scout'], 'sh', [[0, 0]], { bspeed: 1.5, life: 2.8, dmg: 1.1, reload: .8, pen: .9, spread: .01 }],
    ['tracker', 'Tracker', 42, ['seeker'], 'sh', [[0, 0]], { bspeed: 1.6, life: 3.0, dmg: 1.2, reload: .8, pen: .95, spread: .01, tags: ['Binoculars'] }],
    ['burst', 'Burst', 80, ['tracker'], 'sh', row(3, .3), { reload: .75, dmg: .6, bspeed: 1.6, spread: .02, life: 2.8 }],
    ['hunter', 'Hunter', 80, ['tracker'], 'sh', [[-.35, 0], [.35, 0]], { alt: true, reload: .7, dmg: 1.4, bspeed: 1.8, life: 3.2, tags: ['Binoculars'] }],
    ['lancer', 'Lancer', 110, ['hunter'], 'sh', [[0, 0]], { bl: 2.7, reload: 1.1, dmg: 2.4, bspeed: 2.1, life: 3.6, pen: 1.3, tags: ['Binoculars'], quest: true }],
    ['surge', 'Surge', 130, ['burst'], 'sh', row(5, .3), { reload: .7, dmg: .55, bspeed: 1.8, life: 3.0, quest: true }],

    // ------------------------------------------------------------------ Shooter + Spammer
    ['dion', 'Dion', 130, ['quad'], 'sh', ring(6), { reload: .4, dmg: .45, bsize: .7, spread: .09, pen: .6, recoil: 0 }],

    // ------------------------------------------------------------------ Shooter + Spiker (a gun AND spikes)
    ['hybrid', 'Hybrid', 60, ['triSpiker', 'eightway'], 'sh', ring(6), { spikes: 6, body: 2, hp: 1.2, recoil: 0 }],
    ['powerhouse', 'Powerhouse', 60, ['doubleSpiker'], 'sh', [[0, 0], rear], { spikes: 6, body: 2.5, hp: 1.3 }],
    ['trilord', 'Trilord', 80, ['triple'], 'sh', fan(3, 50), { spikes: 5, body: 2.5, hp: 1.3, dmg: .8 }],
    ['fortress', 'Fortress', 110, ['megaSpiker'], 'sh', [[0, 0], [0, 120], [0, -120]], { spikes: 8, body: 3.5, hp: 1.8, size: 1.2 }],
    ['gladiator', 'Gladiator', 110, ['powerhouse'], 'sh', ALT.barrels, { alt: true, reload: .6, dmg: .9, spikes: 6, body: 3, hp: 1.5 }],
    ['tundra', 'Tundra', 110, ['powerhouse'], 'sh', fan(3, 40), { spikes: 6, body: 3, hp: 1.5 }],
    ['castle', 'Castle', 130, ['fortress'], 'sh', [[0, 0], [0, 90], [0, -90], rear], { spikes: 8, body: 4, hp: 2.2, size: 1.3, quest: true }],
    ['comet', 'Comet', 130, ['plower'], 'sh', [[0, 0]], { bspeed: 1.4, dmg: 1.6, reload: .9, bsize: 1.2, spikes: 6, body: 3, speed: 1.3, hp: 1.3, quest: true }],
    ['emperor', 'Emperor', 130, ['gladiator'], 'sh', [...row(3, .5), rear], { spikes: 8, body: 4.5, hp: 2, quest: true }],
    ['godfather', 'Godfather', 130, ['trilord'], 'sh', fan(5, 90), { spikes: 6, body: 4, hp: 1.8 }],
    ['hiTundra', 'Hi-Tundra', 130, ['tundra'], 'sh', fan(5, 70), { spikes: 6, body: 3.5, hp: 1.7, quest: true }],
    ['overload', 'Overload', 130, ['trilord'], 'sh', ring(8), { spikes: 8, body: 4, hp: 1.8, recoil: 0 }],
    ['hover', 'Hover', 110, ['orbitron'], 'sh', [[0, 0], rear], { spikes: 6, body: 3, speed: 1.5, hp: 1.2 }],
    ['epsilon', 'Epsilon', 130, ['grapeshot'], 'sh', ring(10), { spikes: 10, body: 5, hp: 2.2, size: 1.3, recoil: 0 }],

    // ------------------------------------------------------------------ Sniper
    ['scout', 'Scout', 15, ['basic'], 'sn', [[0, 0]], { dmg: 1.7, reload: 1.3, bspeed: 1.7, life: 3.0 }],
    ['hitman', 'Hitman', 30, ['scout'], 'sn', [[0, 0]], { dmg: 2.0, reload: 1.4, bspeed: 1.9 }],
    ['ace', 'Ace', 42, ['hitman'], 'sn', [[0, 0]], { dmg: 2.3, reload: 1.5, bspeed: 2.1, life: 3.6, tags: ['Binoculars'] }],
    ['shadow', 'Shadow', 42, ['hitman'], 'sn', [[0, 0]], { dmg: 1.6, reload: 1.0, bspeed: 1.9, speed: 1.1, tags: ['Cloak'] }],
    ['intruder', 'Intruder', 80, ['shadow'], 'sn', [[0, 0]], { dmg: 1.6, reload: .9, bspeed: 2.1, speed: 1.15, tags: ['Cloak'] }],
    ['mammoth', 'Mammoth', 80, ['ace', 'shadow'], 'sn', [[0, 0]], { bl: 2.8, bw: .8, dmg: 4.2, reload: 2.2, bsize: 1.3, pen: 2, bspeed: 2.1 }],
    ['watcher', 'Watcher', 80, ['ace'], 'sn', [[0, 0]], { dmg: 2.8, reload: 1.6, bspeed: 2.4, life: 4.0, tags: ['Binoculars'] }],
    ['agent', 'Agent', 110, ['watcher'], 'sn', [[0, 0]], { dmg: 3.2, reload: 1.4, bspeed: 2.6, life: 4.4, tags: ['Binoculars'], quest: true }],
    ['elite', 'Elite', 110, ['intruder'], 'sn', [[0, 0]], { dmg: 1.7, reload: .6, bspeed: 2.3, tags: ['Hunter'], quest: true }],
    ['helix', 'Helix', 110, ['watcher', 'intruder'], 'sn', ALT.barrels, { alt: true, dmg: 2.4, reload: .9, bspeed: 2.4 }],
    ['hypershot', 'Hypershot', 110, ['watcher', 'intruder'], 'sn', [[0, 0]], { dmg: 3.6, reload: 1.7, bspeed: 2.8, bsize: .9, quest: true }],
    ['suppressor', 'Suppressor', 110, ['watcher', 'intruder'], 'sn', [[0, 0]], { dmg: 1.5, reload: .45, bspeed: 2.5, spread: .02, tags: ['Sniper'] }],
    ['compensator', 'Compensator', 130, ['suppressor'], 'sn', [[0, 0], [0, 6], [0, -6]], { dmg: 1.6, reload: .5, bspeed: 2.6, spread: .02, tags: ['Sentry', 'Sniper'], quest: true }],
    ['doomshot', 'Doomshot', 130, ['hypershot'], 'sn', [[0, 0]], { dmg: 5, reload: 2.0, bspeed: 3, bsize: 1.2, pen: 2, quest: true }],
    ['gamma', 'Gamma', 150, ['watcher', 'intruder'], 'sn', [[0, 0]], { dmg: 6, reload: 2.6, bspeed: 3.2, bsize: 1.4, pen: 2.4, life: 5 }],

    // ------------------------------------------------------------------ Spammer
    ['spammer', 'Spammer', 15, ['basic'], 'sp', [[0, 0]], { bw: .95 }],
    ['thunder', 'Thunder', 30, ['spammer'], 'sp', ALT.barrels, { alt: true, reload: .24, dmg: .4 }],
    ['blaster', 'Blaster', 42, ['spammer'], 'sp', [[0, 0]], { reload: .26, dmg: .5, bw: 1.1, spread: .09 }],
    ['gunner', 'Gunner', 42, ['thunder'], 'sp', row(3, .5), { alt: true, reload: .2 }],
    ['storm', 'Storm', 42, ['thunder'], 'sp', [[0, 0], [0, 10], [0, -10]], { spread: .12 }],
    ['harpy', 'Harpy', 60, ['blaster'], 'sp', [[0, 0], [0, 16], [0, -16]], { reload: .22 }],
    ['hiGunner', 'Hi-Gunner', 80, ['gunner'], 'sp', row(4, .45), { alt: true, reload: .16 }],
    ['hyperstorm', 'Hyperstorm', 80, ['storm'], 'sp', fan(5, 40), { reload: .2, spread: .1 }],
    ['atomic', 'Atomic', 110, ['blaster'], 'sp', [[0, 0]], { bw: 1.4, bsize: 1.3, dmg: .8, reload: .3 }],
    ['multiplier', 'Multiplier', 110, ['blaster'], 'sp', [[0, 0], [0, 90], [0, -90], rear], { reload: .28 }],
    ['siren', 'Siren', 110, ['harpy'], 'sp', fan(5, 60), { reload: .2 }],
    ['cyborg', 'Cyborg', 130, ['hiGunner'], 'sp', row(6, .4), { alt: true, reload: .1 }],
    ['hydrastorm', 'Hydrastorm', 130, ['hyperstorm'], 'sp', ring(8), { reload: .22, recoil: 0, quest: true }],
    ['volt', 'Volt', 130, ['dualPhoenix'], 'sp', [[-.6, 0], [.6, 0], [0, 0]], { reload: .15, spread: .1 }],
    ['super', 'Super', 200, ['grapeshot'], 'sp', ring(12), { reload: .2, recoil: 0, hp: 1.6, size: 1.25 }],

    // ------------------------------------------------------------------ Spammer + Gatler
    ['gatler', 'Gatler', 60, ['gunner'], 'gt', row(4, .4), { quest: true }],
    ['minigun', 'Minigun', 80, ['gatler'], 'gt', row(5, .35), { reload: .12, quest: true }],
    ['chaingun', 'Chaingun', 130, ['minigun'], 'gt', row(7, .3), { reload: .07, quest: true }],
    ['machinegun', 'Machinegun', 130, ['minigun'], 'gt', [...row(5, .35), rear], { reload: .09, quest: true }],
    ['rotary', 'Rotary', 130, ['minigun'], 'gt', ring(6), { reload: .06, recoil: 0, quest: true }],

    // ------------------------------------------------------------------ Spammer + Cluster
    ['blastLord', 'Blast Lord', 30, ['basic'], 'cl', [[0, 0]], { reload: .6, dmg: .5, bsize: 1, frag: { n: 4 } }],
    ['twinblast', 'Twinblast', 42, ['blastLord'], 'cl', ALT.barrels, { alt: true, reload: .45, dmg: .5, bsize: 1, frag: { n: 5 } }],
    ['triblast', 'Triblast', 60, ['twinblast'], 'cl', fan(3, 36), { reload: .8, dmg: .5, bsize: 1, frag: { n: 5 } }],
    ['fourblast', 'Fourblast', 80, ['triblast'], 'cl', ring(4), { reload: .8, dmg: .5, bsize: 1, frag: { n: 6 }, recoil: 0 }],
    ['thunderblast', 'Thunderblast', 110, ['fourblast'], 'cl', row(3, .55), { alt: true, reload: .35, dmg: .5, bsize: 1, frag: { n: 6 } }],
    ['stormblast', 'Stormblast', 130, ['thunderblast'], 'cl', fan(5, 60), { reload: .6, dmg: .5, bsize: 1, frag: { n: 7 } }],

    // ------------------------------------------------------------------ Spammer + Spiker
    ['whiplash', 'Whiplash', 130, ['tundra'], 'sp', fan(3, 30), { reload: .2, spikes: 6, body: 3.5, hp: 1.6 }],
    ['leopard', 'Leopard', 150, ['dion'], 'sp', ring(6), { reload: .22, spikes: 8, body: 4.5, hp: 1.9, recoil: 0 }],
    ['turtle', 'Turtle', 150, ['dion'], 'sp', ring(4), { reload: .3, spikes: 10, body: 5, hp: 3.2, speed: .8, size: 1.3, recoil: 0 }],

    // ------------------------------------------------------------------ Melee
    ['grinder', 'Grinder', 15, ['basic'], 'me', [], { hp: 1.3, speed: 1.15, body: 4, spikes: 6 }],
    ['shredder', 'Shredder', 30, ['grinder'], 'me', [], { hp: 1.6, speed: 1.2, body: 5.5, spikes: 8, size: 1.1 }],
    ['fuse', 'Fuse', 42, ['shredder'], 'me', [], { hp: 1.5, speed: 1.5, body: 6, spikes: 8, tags: ['Cloak'] }],
    ['sharp', 'Sharp', 42, ['shredder'], 'me', [], { hp: 2.0, speed: 1.1, body: 7, spikes: 10, size: 1.15 }],
    ['athena', 'Athena', 60, ['sharp', 'fuse'], 'me', [], { hp: 2.2, speed: 1.3, body: 8, spikes: 10, size: 1.15 }],
    ['ares', 'Ares', 80, ['athena'], 'me', [], { hp: 2.6, speed: 1.4, body: 10, spikes: 12, size: 1.2, quest: true }],
    ['apollo', 'Apollo', 110, ['ares'], 'me', [], { hp: 3.0, speed: 1.5, body: 12, spikes: 12, size: 1.25 }],
    ['megaShredder', 'Mega Shredder', 110, ['sharp'], 'me', [], { hp: 3.5, speed: .95, body: 12, spikes: 14, size: 1.45 }],
    ['shuriken', 'Shuriken', 110, ['fuse'], 'me', [], { hp: 2.2, speed: 2.1, body: 9, spikes: 4, tags: ['Ambush', 'Cloak'] }],
    ['turbine', 'Turbine', 110, ['sharp', 'fuse'], 'me', [], { hp: 2.6, speed: 1.9, body: 10, spikes: 16 }],
    ['artemis', 'Artemis', 130, ['apollo', 'athena'], 'me', [], { hp: 3.5, speed: 1.9, body: 14, spikes: 14, size: 1.3 }],
    ['blizzard', 'Blizzard', 110, ['megaFreezer'], 'me', [], { hp: 2.5, speed: 1.4, body: 9, spikes: 12, size: 1.2 }],
    ['plower', 'Plower', 80, ['rocket', 'sharp', 'fuse'], 'me', [[0, 0]], { dmg: .8, reload: .9, spikes: 8, body: 5, hp: 1.8, speed: 1.1 }],
    ['dozer', 'Dozer', 130, ['plower'], 'me', [[0, 0], rear], { dmg: .9, reload: .8, spikes: 10, body: 8, hp: 2.8, size: 1.35, quest: true }],

    // ------------------------------------------------------------------ Spiker
    ['spiker', 'Spiker', 30, ['scout'], 'sk', [[0, 0]], { reload: .9 }],
    ['doubleSpiker', 'Double Spiker', 42, ['spiker'], 'sk', ALT.barrels, { alt: true, reload: .6, spikes: 7, body: 3 }],
    ['triSpiker', 'Tri-Spiker', 42, ['spiker'], 'sk', fan(3, 40), { spikes: 7, body: 3 }],
    ['allspiker', 'Allspiker', 60, ['triSpiker'], 'sk', ring(4), { spikes: 8, body: 4, hp: 1.5, recoil: 0 }],
    ['megaSpiker', 'Mega Spiker', 60, ['doubleSpiker'], 'sk', [[0, 0]], { spikes: 10, body: 5, hp: 1.8, dmg: .8, reload: 1 }],
    ['ultraspiker', 'Ultraspiker', 200, ['allspiker'], 'sk', ring(8), { spikes: 12, body: 8, hp: 3, size: 1.4, recoil: 0 }],
    ['corrupted', 'Corrupted', 110, ['hybrid'], 'sk', ring(6), { spikes: 10, body: 6, hp: 2.2, size: 1.2, recoil: 0 }],
    ['rangespiker', 'Rangespiker', 80, ['ace', 'shadow', 'spiker'], 'sk', [[0, 0]], { bl: 2.0, bspeed: 1.8, dmg: 1.4, life: 3, reload: 1.1, spikes: 6, body: 3 }],
    ['striker', 'Striker', 110, ['rangespiker'], 'sk', [[0, 0]], { bl: 2.2, bspeed: 2.2, dmg: 2, life: 3.4, reload: 1, spikes: 8, body: 4, hp: 1.5 }],

    // ------------------------------------------------------------------ Drone (stand-in: slow bullets that steer at enemies)
    ['overseer', 'Overseer', 60, ['spiker'], 'dr', ALT.barrels, { alt: true }],
    ['battleship', 'Battleship', 80, ['overseer'], 'dr', row(4, .5), { alt: true, reload: .55, bsize: 1.3 }],
    ['overbearer', 'Overbearer', 80, ['overseer'], 'dr', [[0, 0]], { bsize: 2.0, dmg: 2, reload: 1.2, pen: 2 }],
    ['overlord', 'Overlord', 80, ['overseer'], 'dr', ring(4), { alt: true, reload: .5 }],
    ['overczar', 'Overczar', 130, ['overlord'], 'dr', ring(8), { alt: true, reload: .3, bsize: 1.3 }],
    ['overwhelmer', 'Overwhelmer', 130, ['overbearer'], 'dr', ALT.barrels, { alt: true, bsize: 2.4, dmg: 3, reload: .9, pen: 2.6 }],
    ['warship', 'Warship', 130, ['battleship'], 'dr', row(6, .45), { alt: true, reload: .35, bsize: 1.3 }],
    ['overgunner', 'Overgunner', 80, ['overseer', 'gunner'], 'dr', ALT.barrels, { alt: true, reload: .4, home: 1.5, bspeed: .9, life: 4, bsize: 1.1 }],
    ['overwarden', 'Overwarden', 110, ['overgunner'], 'dr', ring(4), { alt: true, reload: .3, home: 1.5, bspeed: .9, life: 4, bsize: 1.1 }],

    // ------------------------------------------------------------------ Shotgun
    ['birdshot', 'Birdshot', 30, ['scout'], 'sg', [[0, 0]], { pellets: 4, spread: .2, reload: 1.6, dmg: .5, bspeed: 1.25, life: 1.2 }],
    ['buckshot', 'Buckshot', 30, ['scout'], 'sg', [[0, 0]], { pellets: 5, spread: .3, reload: 2.0 }],
    ['doubleBirdshot', 'Double Birdshot', 60, ['birdshot'], 'sg', ALT.barrels, { alt: true, pellets: 4, spread: .2, reload: 1.2, dmg: .5, bspeed: 1.25, life: 1.2 }],
    ['doubleBuckshot', 'Double Buckshot', 60, ['buckshot'], 'sg', ALT.barrels, { alt: true, pellets: 6, spread: .32, reload: 1.6 }],
    ['flockshot', 'Flockshot', 110, ['doubleBirdshot'], 'sg', fan(3, 60), { pellets: 4, spread: .2, reload: 2.2, bspeed: 1.25, life: 1.2 }],
    ['megashot', 'Megashot', 110, ['doubleBuckshot'], 'sg', [[0, 0]], { pellets: 12, spread: .35, reload: 3.0, bw: 1.3, bsize: .9 }],
    ['blunderbuss', 'Blunderbuss', 130, ['megashot', 'flockshot'], 'sg', [[0, 0]], { pellets: 16, spread: .45, reload: 3.2, bw: 1.5, bsize: 1.0, dmg: .6, quest: true }],
    ['snowflake', 'Snowflake', 150, ['megashot', 'flockshot', 'buckshot'], 'sg', ring(6), { pellets: 5, spread: .22, reload: 3.5, recoil: 12 }],

    // ------------------------------------------------------------------ Heavy
    ['eater', 'Eater', 30, ['spammer'], 'hv', [[0, 0]], {}],
    ['devourer', 'Devourer', 42, ['eater'], 'hv', [[0, 0]], { bsize: 2.6, dmg: 3, reload: 2, pen: 3, hp: 1.6, bw: 1.4 }],

    // ------------------------------------------------------------------ Cluster
    ['breaker', 'Breaker', 60, ['devourer'], 'cl', [[0, 0]], { bsize: 1.6, frag: { n: 6 }, hp: 1.3 }],
    ['cluster', 'Cluster', 80, ['breaker'], 'cl', [[0, 0]], { bsize: 1.7, frag: { n: 8 }, hp: 1.3, quest: true }],
    ['fracture', 'Fracture', 110, ['cluster'], 'cl', ALT.barrels, { alt: true, reload: .9, bsize: 1.5, frag: { n: 9 }, hp: 1.4, quest: true }],
    ['delta', 'Delta', 150, ['fracture', 'breaker'], 'cl', [[0, 0], [0, 25], [0, -25]], { bsize: 1.5, frag: { n: 9 }, hp: 1.5, reload: 1.1 }],
    ['omega', 'Omega', 150, ['fracture', 'breaker'], 'cl', [[0, 0]], { bsize: 2.4, dmg: 1.6, frag: { n: 16 }, hp: 1.6, reload: 1.6 }],
    ['recursive', 'Recursive', 150, ['fracture', 'breaker'], 'cl', [[0, 0]], { bsize: 1.8, frag: { n: 6, sub: { n: 5 } }, hp: 1.5, reload: 1.4 }],
  ];

  // ------------------------------------------------------------------ YOUR OWN TANKS: add lines here
  // Template (copy, uncomment, edit):
  //   ['myTank', 'My Tank', 60, ['triple'], 'sh', fan(3, 30), { dmg: .9, reload: .7, hp: 1.2 }],
  //   key      name       level  parents    family barrels       tweaks (all optional)
  // families: sh shooter, sn sniper, sp spammer, gt gatler, me melee (barrels []), sk spiker, dr drone, sg shotgun,
  //           hv heavy, cl cluster, fr freezer, fl flame, rl railgun
  // barrel helpers: [[0,0]] one barrel | row(3, .5) three side by side | fan(5, 80) five spread over 80 degrees |
  //                 ring(6) six around the tank | [[0,0],[0,180]] front + back | add {alt:true} to fire the barrels in turns
  // tweaks you can set: reload dmg bspeed bsize pen life spread pellets recoil hp speed size body spikes bw bl
  //                     slow home frag:{n} beamMult admin:true (staff only) quest:true (locked while QUEST_TANKS_OBTAINABLE is false)
  const MY_TANKS = [
  ];

  // ---- build the class table ----
  const out = {};
  const off = new Set(DISABLED);
  if (off.has('basic')) throw new Error("tree.js: 'basic' (Default) cannot be disabled");
  const ALL = [...TREE, ...MY_TANKS].filter((r) => r[0] === 'basic' || !off.has(r[0]));
  const raw = new Map([...TREE, ...MY_TANKS].map((r) => [r[0], r]));
  // parents of a tank after removals: a removed parent is replaced by ITS parents; unknown parents are ignored; no parents left -> Default
  const parentsOf = (key, seen = new Set()) => {
    const r = raw.get(key), res = [];
    for (const p of r[3]) {
      if (!raw.has(p) || seen.has(p)) continue;
      if (off.has(p)) { seen.add(p); res.push(...parentsOf(p, seen)); } else res.push(p);
    }
    return [...new Set(res)];
  };
  for (const [key, name, lvl, from0, fam, barrels, tw] of ALL) {
    let from = key === 'basic' ? [] : parentsOf(key);
    if (key !== 'basic' && !from.length) { from = ['basic']; console.warn(`tree.js: ${name} lost all its parents, so it now evolves from Default`); }
    const f = FAM[fam];
    if (!f) throw new Error('unknown family ' + fam + ' for ' + key);
    const base = { ...f };
    delete base.label;
    // more barrels firing together = weaker, slower volleys but a tougher, bigger body (same idea as the old Quad/Hexa/Octo line)
    const alt = tw.alt || base.alt;
    const vol = alt || f.rail ? 0 : Math.max(0, barrels.length - 1);
    if (vol) {
      if (base.dmg !== undefined) base.dmg /= 1 + .035 * vol;
      if (base.reload !== undefined) base.reload *= 1 + .015 * vol;
      if (base.pen !== undefined) base.pen = Math.min(base.pen * 1.25, base.pen * (1 + .012 * vol));
      base.hp = (base.hp || 1) * Math.min(1.5, 1 + .015 * vol);
      base.size = (base.size || 1) * Math.min(1.25, 1 + .008 * vol);
      if (base.bsize !== undefined) base.bsize *= Math.max(.7, 1 - .012 * vol);
    }
    const { tags, quest, ...rest } = tw;
    const o = { ...base, ...rest, quest: !!quest, locked: !!quest && !QUEST_TANKS_OBTAINABLE };
    // Higher tiers are tougher and hit harder (levels themselves give no health, so the TIER of the tank does): the later in the tree, the bigger the bonus.
    if (!o.admin) {
      o.hp = (o.hp === undefined ? 1 : o.hp) * (1 + lvl / TIER.HP);
      if (o.dmg !== undefined) o.dmg *= 1 + lvl / TIER.DMG;
      if (o.pen !== undefined) o.pen *= 1 + lvl / TIER.PEN;
    }
    const c = mk(name, barrels, lvl, [], f.label, o);
    c.from = from; c.fam = fam; c.tags = tags || [];
    out[key] = c;
  }
  for (const [key, c] of Object.entries(out)) {
    for (const p of c.from) {
      if (!out[p]) throw new Error(`${key} evolves from unknown tank ${p}`);
      out[p].nxt.push(key);
    }
  }
  for (const c of Object.values(out)) c.nxt.sort((a, b) => out[a].lvl - out[b].lvl || out[a].name.localeCompare(out[b].name));
  return out;
}
