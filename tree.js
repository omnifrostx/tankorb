// tree.js - the full tank tree (Tank Game! update 3.1): who evolves from whom, what kind of tank each one is, and how its barrels look.
//
// Each tank is ONE line in TREE below:  [key, name, level, evolves-from, family, barrels, flags]
//   * evolves-from: the tank(s) you must be to become this one. "Into" lists are worked out from these.
//   * family: the type of tank (sets its label and behaviour: see FAM). Types: sh shooter, sn sniper, sp spammer, gt gatler, me melee (no barrels),
//             sk spiker, dr drone, sg shotgun, hv heavy, cl cluster, fr freezer, fl flame, rl railgun.
//   * barrels: [sideways offset, angle in degrees] like in logic.js. A railgun barrel can also carry [offset, angle, beamHalfWidth, thickness].
//   * flags: mythic:true (top-rarity tank: gets the red mythic card / icon; meant to come from chests), alt:true (barrels fire in turns), admin:true (staff only), quest:true (locked while QUEST_TANKS_OBTAINABLE is false),
//            frag:{ n } (bullets burst into n fragments), tags:[...] (original abilities, kept for reference).
//
// NO NUMBERS HERE. How strong each tank is (reload, damage, health, speed, ...) lives in tanks-config.js, one line per tank.
//
// Mechanics that exist: single bullets, pellets (shotguns), spikes + body damage, the charge-up railgun, heat-bar Flame/Freezer, slowing and
// burning hits, steering bullets (stand-in for Drones) and bullets that burst into fragments (Clusters).
// Abilities from the original (Cloak, Ambush, Binoculars, Sentry, Sniper/Hunter modes) are kept as `tags` but do nothing yet.

// ============================================================================================================
//  EASY EDITING  (this file is the SHAPE of the tree; tanks-config.js is the numbers)
// ============================================================================================================
//  REMOVE a tank   - add its key to DISABLED just below, or move its line from TREE down to SHELF. Nothing breaks: tanks that
//                    evolved from it now evolve from ITS parents instead, so the tree stays connected.
//  TURN ON a tank  - the SHELF holds 113 finished tanks that are switched off (several still need work). Move a line from SHELF up into TREE.
//  ADD a tank      - add a line to MY_TANKS at the bottom of this file (a template is there). Give it a new key,
//                    a name, the level it unlocks at, which tank(s) it evolves from, a family and some barrels.
//                    It shows up as an evolution choice of those tanks automatically. Then give it numbers: copy any tank's line in
//                    tanks-config.js, rename it to your key and edit it. (Until you do, it plays like a plain Default.)
//  CHANGE a tank   - structure (level, parents, barrels, type) here; strength in tanks-config.js.
//  Server and players must all use the SAME tree.js and tanks-config.js (the server refuses players whose tree differs, so refresh after changing it).
export const DISABLED = [
  // 'scatter',        <- example: removes Scatter; Shower would then evolve from Fiveway
];

// Tanks marked  quest: true  below are the ones that are earned through quests in the original game.
// While this is false they are NOT obtainable by players (staff can still use them). Set it to true to let everyone evolve into them.
export const QUEST_TANKS_OBTAINABLE = false;

// cannons side by side on a curve, all pointing forward: muzzles sit further back towards the edges
const crescent = (n) => Array.from({ length: n }, (_, i) => {
  const a = (i / (n - 1) * 2 - 1) * 55 * Math.PI / 180;
  return [1.6 * Math.sin(a), 0, 0, 1, 1.75 * Math.cos(a) - 1.15];        // muzzles sit on a circle; 1.15 = .35 + barrel length (bl)
});

// ---- YOUR DESIGNS from the Tank Orb Editor: paste each copied line between the braces. One line per tank. ----
export const DESIGNS = {       // looks: one line per tank (cannon width/length, body size, spikes, and any custom cannons)
  basic: { bw: 0.68, bl: 1.75, size: 1 },
  double: { bw: 0.5, bl: 1.7, size: 1 },
  side: { bw: 0.55, bl: 1.6, size: 1.016 },
  apex: { bw: 0.55, bl: 1.6, size: 1.016 },
  doubleSide: { bw: 0.55, bl: 1.6, size: 1.024 },
  fourway: { bw: 0.55, bl: 1.6, size: 1.024 },
  triway: { bw: 0.55, bl: 1.6, size: 1.016 },
  eightway: { bw: 0.55, bl: 1.6, size: 1.056 },
  fiveway: { bw: 0.55, bl: 1.6, size: 1.032 },
  guardian: { bw: 0.55, bl: 1.6, size: 1.016 },
  triDouble: { bw: 0.55, bl: 1.6, size: 1.024 },
  triple: { bw: 0.55, bl: 1.6, size: 1.016 },
  fourDouble: { bw: 0.55, bl: 1.6, size: 1.032 },
  orbitronJr: { bw: 0.55, bl: 1.6, size: 1.016 },
  rocket: { bw: 0.8, bl: 1.6, size: 1 },
  scatter: { bw: 0.55, bl: 1.6, size: 1.048 },
  grapeshot: { bw: 0.55, bl: 1.6, size: 1.064 },
  orbitron: { bw: 0.55, bl: 1.6, size: 1.04 },
  phoenix: { bw: 0.55, bl: 1.6, size: 1.016 },
  quad: { bw: 0.55, bl: 1.6, size: 1.024 },
  twelveway: { bw: 0.55, bl: 1.6, size: 1.088 },
  dualPhoenix: { bw: 0.55, bl: 1.6, size: 1.032 },
  sideOrbitron: { bw: 0.55, bl: 1.6, size: 1.048 },
  orbitronSr: { bw: 0.55, bl: 1.6, size: 1.056 },
  orchestra: { bw: 0.55, bl: 1.6, size: 1.088 },
  ultra: { bw: 0.55, bl: 1.6, size: 1.12 },
  prime: { bw: 0.55, bl: 1.6, size: 1.3 },
  hyper: { bw: 0.55, bl: 1.6, size: 1.4 },
  railgun: { bw: 0.55, bl: 2.7, size: 1.05 },
  doubleRailgun: { bw: 0.6, bl: 2.7, size: 1.1 },
  tripleRailgun: { bw: 0.6, bl: 2.7, size: 1.2 },
  freezer: { bw: 0.7, bl: 1.6, size: 1 },
  doubleFreezer: { bw: 0.7, bl: 1.6, size: 1 },
  tripleFreezer: { bw: 0.7, bl: 1.6, size: 1.016 },
  megaFreezer: { bw: 0.9, bl: 1.6, size: 1 },
  flame: { bw: 0.9, bl: 1.2, size: 1 },
  doubleFlame: { bw: 0.9, bl: 1.2, size: 1 },
  tripleFlame: { bw: 0.9, bl: 1.2, size: 1.016 },
  megaFlame: { bw: 1.2, bl: 1.2, size: 1 },
  flareback: { bw: 1.2, bl: 1.2, size: 1.008 },
  STORM: { bw: 1.5, bl: 1.35, size: 1.2 },
  spiker: { bw: 0.6, bl: 1.3, size: 1, spikes: 6 },
  doubleSpiker: { bw: 0.6, bl: 1.3, size: 1, spikes: 7 },
  triSpiker: { bw: 0.6, bl: 1.3, size: 1.016, spikes: 7 },
  allspiker: { bw: 0.6, bl: 1.3, size: 1.024, spikes: 8 },
  megaSpiker: { bw: 0.9, bl: 1.3, size: 1, spikes: 10 },
  ultraspiker: { bw: 0.6, bl: 1.3, size: 1.4, spikes: 12 },
  scout: { bw: 0.5, bl: 2.5, size: 1 },
  hitman: { bw: 0.5, bl: 2.7, size: 1 },
  ace: { bw: 0.55, bl: 2.9, size: 1 },
  shadow: { bw: 0.4, bl: 2.6, size: 1 },
  intruder: { bw: 0.4, bl: 2.8, size: 1 },
  mammoth: { bw: 0.9, bl: 2.8, size: 1 },
  watcher: { bw: 0.5, bl: 3.2, size: 1 },
  agent: { bw: 0.45, bl: 3.4, size: 1 },
  elite: { bw: 0.65, bl: 2.6, size: 1 },
  helix: { bw: 0.5, bl: 2.8, size: 1 },
  hypershot: { bw: 0.75, bl: 3.3, size: 1 },
  suppressor: { bw: 0.65, bl: 2.4, size: 1 },
  compensator: { bw: 0.55, bl: 2.7, size: 1.016 },
  doomshot: { bw: 1, bl: 3.5, size: 1 },
  gamma: { bw: 1.1, bl: 3.8, size: 1 },
  super: { bw: 0.27, bl: 0.8, size: 1.25 },
  grinder: { bw: 0.68, bl: 1.75, size: 1, spikes: 6 },
  shredder: { bw: 0.68, bl: 1.75, size: 1.1, spikes: 8 },
  fuse: { bw: 0.68, bl: 1.75, size: 1, spikes: 8 },
  sharp: { bw: 0.68, bl: 1.75, size: 1.15, spikes: 10 },
  athena: { bw: 0.68, bl: 1.75, size: 1.15, spikes: 10 },
  ares: { bw: 0.68, bl: 1.75, size: 1.2, spikes: 12 },
  apollo: { bw: 0.68, bl: 1.75, size: 1.25, spikes: 12 },
  megaShredder: { bw: 0.68, bl: 1.75, size: 1.45, spikes: 14 },
  shuriken: { bw: 0.68, bl: 1.75, size: 1, spikes: 4 },
  turbine: { bw: 0.68, bl: 1.75, size: 1, spikes: 16 },
  artemis: { bw: 0.68, bl: 1.75, size: 1.3, spikes: 14 },
  supreme: {bw:0.55,bl:1.6,size:1.4,barrels:[[0,-5,0,1,0,"n"],[0,35,0,1,0,"n"],[0,85,0,1,0,"n"],[0,125,0,1,0,"n"],[0,175,0,1,0,"n"],[0,-145,0,1,0,"n"],[0,-95,0,1,0,"n"],[0,-55,0,1,0,"n"],[0,150,0,0.7,-0.1,"sq"],[0,-30,0,0.7,-0.05,"sq"],[0,15,0,0.8,0.1,"tri"],[0.05,-75,0,0.8,0.1,"tri"],[0,60,0,0.7,-0.1,"sq"],[0,-120,0,0.7,-0.1,"sq"],[0,105,0,0.8,0.1,"tri"],[0,-165,0,0.8,0.1,"tri"]],armor:[],blocks:[["ring",0,0,1.7,1.7,75,"#666a70",0.95]],newTank:{name:"Supreme",from:"hyper"}},
};

export function buildTree(mk, H) {
  const { fan, ring, row } = H;
  const groups = (k, per, gap) => ring(k).flatMap(([, a]) => Array.from({ length: per }, (_, i) => [(i - (per - 1) / 2) * gap, a]));
  const rear = [0, 180];

  // ---- families: a label and the behaviour flags a type of tank always has (the NUMBERS are in tanks-config.js) ----
  //   alt = barrels fire in turns   rail = charge-up beam   heat = breathes a cone of 'fire' / 'ice' on a heat bar (no bullets)   fx = how shots look (unused by the breath)
  const FAM = {
    sh: { label: 'Shooter' },
    sn: { label: 'Sniper' },
    sp: { label: 'Spammer' },
    gt: { label: 'Spammer (Gatler)', alt: true },
    me: { label: 'Melee' },
    sk: { label: 'Spiker', spike: true },
    dr: { label: 'Drone' },
    sg: { label: 'Shotgun' },
    hv: { label: 'Heavy' },
    cl: { label: 'Cluster' },
    fr: { label: 'Freezer', heat: 'ice', fx: 2 },
    fl: { label: 'Flame', heat: 'fire', fx: 1 },
    rl: { label: 'Railgun', rail: true },
  };
  const ALT = { barrels: [[-.5, 0], [.5, 0]] };

  const TREE = [

    // ------------------------------------------------------------------ Shooter
    ['basic', 'Default', 0, [], 'sh', [[0, 0]], {}],
    ['double', 'Double', 15, ['basic'], 'sh', ALT.barrels, { alt: true }],
    ['side', 'Side', 15, ['basic'], 'sh', [[0, 0], [0, 90], [0, -90]], {}],
    ['apex', 'Apex', 30, ['side'], 'sh', [[0, 0], [0, 140], [0, -140]], {}],
    ['doubleSide', 'Double Side', 30, ['double', 'side'], 'sh', [[-.5, 0], [.5, 0], [0, 90], [0, -90]], {}],
    ['fourway', 'Fourway', 30, ['side'], 'sh', ring(4), {}],
    ['triway', 'Triway', 30, ['double'], 'sh', fan(3, 56), {}],
    ['eightway', 'Eightway', 42, ['fourway'], 'sh', ring(8), {}],
    ['fiveway', 'Fiveway', 42, ['triway'], 'sh', fan(5, 100), {}],
    ['guardian', 'Guardian', 42, ['apex'], 'sh', [[-.4, 0], [.4, 0], rear], {}],
    ['triDouble', 'TriDouble', 42, ['doubleSide'], 'sh', [...row(3, .55), rear], {}],
    ['triple', 'Triple', 42, ['triway'], 'sh', fan(3, 44), {}],
    ['fourDouble', 'FourDouble', 60, ['triDouble'], 'sh', [...row(4, .5), rear], {}],
    ['orbitronJr', 'Orbitron Jr', 60, ['apex'], 'sh', [[0, 0], [0, 120], [0, -120]], {}],
    ['rocket', 'Rocket', 60, ['guardian'], 'sh', [[0, 0]], {}],
    ['scatter', 'Scatter', 60, ['fiveway'], 'sh', fan(7, 120), {}],
    ['grapeshot', 'Shower', 80, ['scatter'], 'sh', fan(9, 150), {}],
    ['orbitron', 'Orbitron', 80, ['orbitronJr'], 'sh', ring(6), {}],
    ['phoenix', 'Phoenix', 80, ['rocket'], 'sh', [[0, 0], [0, 24], [0, -24]], {}],
    ['quad', 'Quad', 80, ['triple'], 'sh', ring(4), {}],
    ['twelveway', 'Twelveway', 80, ['eightway'], 'sh', ring(12), {}],
    ['dualPhoenix', 'Dual Phoenix', 110, ['phoenix'], 'sh', [[-.7, 0], [-.7, 24], [.7, 0], [.7, -24], rear], {}],
    ['sideOrbitron', 'Side Orbitron', 110, ['orbitron'], 'sh', ring(7), { admin: true }],  // unreachable in 3.1, so staff-only here too
    ['orbitronSr', 'Orbitron Sr', 130, ['orbitron', 'sideOrbitron'], 'sh', ring(8), {}],
    ['orchestra', 'Orchestra', 130, ['quad'], 'sh', groups(4, 3, .5), {}],
    ['ultra', 'ULTRA', 130, ['twelveway'], 'sh', ring(16), {}],
    ['prime', 'Prime', 200, ['orbitronSr'], 'sh', ring(12), {}],
    ['hyper', 'Hyper', 300, ['ultra'], 'sh', ring(24), { alt: true }],   // fires ONE big ball at a time, cycling through its 24 cannons

    // ------------------------------------------------------------------ Spammer: Super (a crescent of cannons firing straight ahead, so each volley is a curved row)
    ['super', 'Super', 200, ['grapeshot'], 'sp', crescent(10), { mythic: true, crescent: true, armor: [90, 135, 180, 225, 270] }],

    // ------------------------------------------------------------------ Spiker (shoots slow triangle spikes that stay on the field)
    ['spiker', 'Spiker', 30, ['basic'], 'sk', [[0, 0]], {}],
    ['doubleSpiker', 'Double Spiker', 42, ['spiker'], 'sk', ALT.barrels, { alt: true }],
    ['triSpiker', 'Tri-Spiker', 42, ['spiker'], 'sk', fan(3, 40), {}],
    ['allspiker', 'Allspiker', 60, ['triSpiker'], 'sk', ring(4), { spikeVariant: 'spike' }],
    ['megaSpiker', 'Mega Spiker', 60, ['doubleSpiker'], 'sk', [[0, 0]], {}],
    ['ultraspiker', 'Ultraspiker', 200, ['allspiker'], 'sk', ring(16), { spikeVariant: 'mega', mythic: true }],

    // ------------------------------------------------------------------ Melee (Grinder path: no barrels, spinning blades, body damage)
    ['grinder', 'Grinder', 15, ['basic'], 'me', [], {}],
    ['shredder', 'Shredder', 30, ['grinder'], 'me', [], {}],
    ['fuse', 'Fuse', 42, ['shredder'], 'me', [], { tags: ['Cloak'] }],
    ['sharp', 'Sharp', 42, ['shredder'], 'me', [], {}],
    ['athena', 'Athena', 60, ['sharp', 'fuse'], 'me', [], {}],
    ['ares', 'Ares', 80, ['athena'], 'me', [], {}],
    ['apollo', 'Apollo', 110, ['ares'], 'me', [], {}],
    ['megaShredder', 'Mega Shredder', 110, ['sharp'], 'me', [], {}],
    ['shuriken', 'Shuriken', 110, ['fuse'], 'me', [], { tags: ['Ambush', 'Cloak'] }],
    ['turbine', 'Turbine', 110, ['sharp', 'fuse'], 'me', [], {}],
    ['artemis', 'Artemis', 130, ['apollo', 'athena'], 'me', [], {}],

    // ------------------------------------------------------------------ Railgun
    ['railgun', 'Railgun', 110, ['basic'], 'rl', [[0, 0]], {}],
    ['doubleRailgun', 'Double Railgun', 130, ['railgun'], 'rl', [[-.5, 0, .75], [.5, 0, .75]], {}],  // laid out like the Double tank; one beam per barrel: [offset, angle, beam half-width] (the beams overlap, so there are no gaps)
    ['tripleRailgun', 'Triple Railgun', 200, ['doubleRailgun'], 'rl', [[-.75, 0, .8], [0, 0, .9, 1.5], [.75, 0, .8]], {}],  // three barrels packed tight, thick middle one (4th number = thickness); the beams overlap into one wide beam

    // ------------------------------------------------------------------ Freezer
    ['freezer', 'Freezer', 15, ['basic'], 'fr', [[0, 0]], {}],
    ['doubleFreezer', 'Double Freezer', 30, ['freezer'], 'fr', ALT.barrels, { alt: true }],
    ['tripleFreezer', 'Triple Freezer', 60, ['doubleFreezer'], 'fr', fan(3, 36), {}],
    ['megaFreezer', 'Mega Freezer', 80, ['tripleFreezer'], 'fr', [[0, 0]], {}],

    // ------------------------------------------------------------------ Flame
    ['flame', 'Flame', 15, ['basic'], 'fl', [[0, 0]], {}],
    ['doubleFlame', 'Double Flame', 30, ['flame'], 'fl', ALT.barrels, { alt: true }],
    ['tripleFlame', 'Triple Flame', 60, ['doubleFlame'], 'fl', fan(3, 30), {}],
    ['megaFlame', 'Mega Flame', 80, ['tripleFlame'], 'fl', [[0, 0]], {}],
    ['flareback', 'Flareback', 110, ['megaFlame'], 'fl', [[0, 0], rear], {}],

    // ------------------------------------------------------------------ Sniper
    // Every sniper has a long barrel; what sets them apart is the barrel's length/width (tanks-config.js: bw, bl) and the barrel layout here.
    // A barrel written [offset, angle, 0, 0.6] is drawn 0.6x as thick as the tank's normal barrel (looks only).
    ['scout', 'Scout', 15, ['basic'], 'sn', [[0, 0]], {}],
    ['hitman', 'Hitman', 30, ['scout'], 'sn', [[0, 0]], {}],
    ['ace', 'Ace', 42, ['hitman'], 'sn', [[0, 0]], { tags: ['Binoculars'] }],
    ['shadow', 'Shadow', 42, ['hitman'], 'sn', [[0, 0]], { tags: ['Cloak'] }],
    ['intruder', 'Intruder', 80, ['shadow'], 'sn', [[0, 0]], { tags: ['Cloak'] }],
    ['mammoth', 'Mammoth', 80, ['ace', 'shadow'], 'sn', [[0, 0]], {}],
    ['watcher', 'Watcher', 80, ['ace'], 'sn', [[0, 0]], { tags: ['Binoculars'] }],
    ['agent', 'Agent', 110, ['watcher'], 'sn', [[0, 0]], { tags: ['Binoculars'], quest: true }],
    ['elite', 'Elite', 110, ['intruder'], 'sn', [[0, 0]], { tags: ['Hunter'], quest: true }],
    ['helix', 'Helix', 110, ['watcher', 'intruder'], 'sn', [[-.45, 0, 0, .8], [.45, 0, 0, .8]], { alt: true }],
    ['hypershot', 'Hypershot', 110, ['watcher', 'intruder'], 'sn', [[0, 0]], { quest: true }],
    ['suppressor', 'Suppressor', 110, ['watcher', 'intruder'], 'sn', [[0, 0]], { tags: ['Sniper'] }],
    ['compensator', 'Compensator', 130, ['suppressor'], 'sn', [[0, 0], [-.6, 0, 0, .6], [.6, 0, 0, .6]], { tags: ['Sentry', 'Sniper'], quest: true }],
    ['doomshot', 'Doomshot', 130, ['hypershot'], 'sn', [[0, 0]], { quest: true }],
    ['gamma', 'Gamma', 150, ['watcher', 'intruder'], 'sn', [[0, 0]], {}],
  ];

  // ------------------------------------------------------------------ SHELF: tanks that are turned OFF
  // These are finished lines that are not in the game right now (several still need work). To turn one on, MOVE its line up into TREE
  // (its parents must be in TREE too). They are plain data here and have no effect on the game.
  // eslint-disable-next-line no-unused-vars
  const SHELF = [

    // ------------------------------------------------------------------ Shooter + Sniper
    ['seeker', 'Seeker', 30, ['scout'], 'sh', [[0, 0]], {}],
    ['tracker', 'Tracker', 42, ['seeker'], 'sh', [[0, 0]], { tags: ['Binoculars'] }],
    ['burst', 'Burst', 80, ['tracker'], 'sh', row(3, .3), {}],
    ['hunter', 'Hunter', 80, ['tracker'], 'sh', [[-.35, 0], [.35, 0]], { alt: true, tags: ['Binoculars'] }],
    ['lancer', 'Lancer', 110, ['hunter'], 'sh', [[0, 0]], { tags: ['Binoculars'], quest: true }],
    ['surge', 'Surge', 130, ['burst'], 'sh', row(5, .3), { quest: true }],

    // ------------------------------------------------------------------ Shooter + Spammer
    ['dion', 'Dion', 130, ['quad'], 'sh', ring(6), {}],

    // ------------------------------------------------------------------ Shooter + Spiker (a gun AND spikes)
    ['hybrid', 'Hybrid', 60, ['triSpiker', 'eightway'], 'sh', ring(6), {}],
    ['powerhouse', 'Powerhouse', 60, ['doubleSpiker'], 'sh', [[0, 0], rear], {}],
    ['trilord', 'Trilord', 80, ['triple'], 'sh', fan(3, 50), {}],
    ['fortress', 'Fortress', 110, ['megaSpiker'], 'sh', [[0, 0], [0, 120], [0, -120]], {}],
    ['gladiator', 'Gladiator', 110, ['powerhouse'], 'sh', ALT.barrels, { alt: true }],
    ['tundra', 'Tundra', 110, ['powerhouse'], 'sh', fan(3, 40), {}],
    ['castle', 'Castle', 130, ['fortress'], 'sh', [[0, 0], [0, 90], [0, -90], rear], { quest: true }],
    ['comet', 'Comet', 130, ['plower'], 'sh', [[0, 0]], { quest: true }],
    ['emperor', 'Emperor', 130, ['gladiator'], 'sh', [...row(3, .5), rear], { quest: true }],
    ['godfather', 'Godfather', 130, ['trilord'], 'sh', fan(5, 90), {}],
    ['hiTundra', 'Hi-Tundra', 130, ['tundra'], 'sh', fan(5, 70), { quest: true }],
    ['overload', 'Overload', 130, ['trilord'], 'sh', ring(8), {}],
    ['hover', 'Hover', 110, ['orbitron'], 'sh', [[0, 0], rear], {}],
    ['epsilon', 'Epsilon', 130, ['grapeshot'], 'sh', ring(10), {}],

    // ------------------------------------------------------------------ Spammer
    ['spammer', 'Spammer', 15, ['basic'], 'sp', [[0, 0]], {}],
    ['thunder', 'Thunder', 30, ['spammer'], 'sp', ALT.barrels, { alt: true }],
    ['blaster', 'Blaster', 42, ['spammer'], 'sp', [[0, 0]], {}],
    ['gunner', 'Gunner', 42, ['thunder'], 'sp', row(3, .5), { alt: true }],
    ['storm', 'Storm', 42, ['thunder'], 'sp', [[0, 0], [0, 10], [0, -10]], {}],
    ['harpy', 'Harpy', 60, ['blaster'], 'sp', [[0, 0], [0, 16], [0, -16]], {}],
    ['hiGunner', 'Hi-Gunner', 80, ['gunner'], 'sp', row(4, .45), { alt: true }],
    ['hyperstorm', 'Hyperstorm', 80, ['storm'], 'sp', fan(5, 40), {}],
    ['atomic', 'Atomic', 110, ['blaster'], 'sp', [[0, 0]], {}],
    ['multiplier', 'Multiplier', 110, ['blaster'], 'sp', [[0, 0], [0, 90], [0, -90], rear], {}],
    ['siren', 'Siren', 110, ['harpy'], 'sp', fan(5, 60), {}],
    ['cyborg', 'Cyborg', 130, ['hiGunner'], 'sp', row(6, .4), { alt: true }],
    ['hydrastorm', 'Hydrastorm', 130, ['hyperstorm'], 'sp', ring(8), { quest: true }],
    ['volt', 'Volt', 130, ['dualPhoenix'], 'sp', [[-.6, 0], [.6, 0], [0, 0]], {}],

    // ------------------------------------------------------------------ Spammer + Gatler
    ['gatler', 'Gatler', 60, ['gunner'], 'gt', row(4, .4), { quest: true }],
    ['minigun', 'Minigun', 80, ['gatler'], 'gt', row(5, .35), { quest: true }],
    ['chaingun', 'Chaingun', 130, ['minigun'], 'gt', row(7, .3), { quest: true }],
    ['machinegun', 'Machinegun', 130, ['minigun'], 'gt', [...row(5, .35), rear], { quest: true }],
    ['rotary', 'Rotary', 130, ['minigun'], 'gt', ring(6), { quest: true }],

    // ------------------------------------------------------------------ Spammer + Cluster
    ['blastLord', 'Blast Lord', 30, ['basic'], 'cl', [[0, 0]], { frag: { n: 4 } }],
    ['twinblast', 'Twinblast', 42, ['blastLord'], 'cl', ALT.barrels, { alt: true, frag: { n: 5 } }],
    ['triblast', 'Triblast', 60, ['twinblast'], 'cl', fan(3, 36), { frag: { n: 5 } }],
    ['fourblast', 'Fourblast', 80, ['triblast'], 'cl', ring(4), { frag: { n: 6 } }],
    ['thunderblast', 'Thunderblast', 110, ['fourblast'], 'cl', row(3, .55), { alt: true, frag: { n: 6 } }],
    ['stormblast', 'Stormblast', 130, ['thunderblast'], 'cl', fan(5, 60), { frag: { n: 7 } }],

    // ------------------------------------------------------------------ Spammer + Spiker
    ['whiplash', 'Whiplash', 130, ['tundra'], 'sp', fan(3, 30), {}],
    ['leopard', 'Leopard', 150, ['dion'], 'sp', ring(6), {}],
    ['turtle', 'Turtle', 150, ['dion'], 'sp', ring(4), {}],

    // ------------------------------------------------------------------ Melee
    ['blizzard', 'Blizzard', 110, ['megaFreezer'], 'me', [], {}],
    ['plower', 'Plower', 80, ['rocket', 'sharp', 'fuse'], 'me', [[0, 0]], {}],
    ['dozer', 'Dozer', 130, ['plower'], 'me', [[0, 0], rear], { quest: true }],

    // ------------------------------------------------------------------ Spiker
    ['corrupted', 'Corrupted', 110, ['hybrid'], 'sk', ring(6), {}],
    ['rangespiker', 'Rangespiker', 80, ['ace', 'shadow', 'spiker'], 'sk', [[0, 0]], {}],
    ['striker', 'Striker', 110, ['rangespiker'], 'sk', [[0, 0]], {}],

    // ------------------------------------------------------------------ Drone (stand-in: slow bullets that steer at enemies)
    ['overseer', 'Overseer', 60, ['spiker'], 'dr', ALT.barrels, { alt: true }],
    ['battleship', 'Battleship', 80, ['overseer'], 'dr', row(4, .5), { alt: true }],
    ['overbearer', 'Overbearer', 80, ['overseer'], 'dr', [[0, 0]], {}],
    ['overlord', 'Overlord', 80, ['overseer'], 'dr', ring(4), { alt: true }],
    ['overczar', 'Overczar', 130, ['overlord'], 'dr', ring(8), { alt: true }],
    ['overwhelmer', 'Overwhelmer', 130, ['overbearer'], 'dr', ALT.barrels, { alt: true }],
    ['warship', 'Warship', 130, ['battleship'], 'dr', row(6, .45), { alt: true }],
    ['overgunner', 'Overgunner', 80, ['overseer', 'gunner'], 'dr', ALT.barrels, { alt: true }],
    ['overwarden', 'Overwarden', 110, ['overgunner'], 'dr', ring(4), { alt: true }],

    // ------------------------------------------------------------------ Shotgun
    ['birdshot', 'Birdshot', 30, ['scout'], 'sg', [[0, 0]], {}],
    ['buckshot', 'Buckshot', 30, ['scout'], 'sg', [[0, 0]], {}],
    ['doubleBirdshot', 'Double Birdshot', 60, ['birdshot'], 'sg', ALT.barrels, { alt: true }],
    ['doubleBuckshot', 'Double Buckshot', 60, ['buckshot'], 'sg', ALT.barrels, { alt: true }],
    ['flockshot', 'Flockshot', 110, ['doubleBirdshot'], 'sg', fan(3, 60), {}],
    ['megashot', 'Megashot', 110, ['doubleBuckshot'], 'sg', [[0, 0]], {}],
    ['blunderbuss', 'Blunderbuss', 130, ['megashot', 'flockshot'], 'sg', [[0, 0]], { quest: true }],
    ['snowflake', 'Snowflake', 150, ['megashot', 'flockshot', 'buckshot'], 'sg', ring(6), {}],

    // ------------------------------------------------------------------ Heavy
    ['eater', 'Eater', 30, ['spammer'], 'hv', [[0, 0]], {}],
    ['devourer', 'Devourer', 42, ['eater'], 'hv', [[0, 0]], {}],

    // ------------------------------------------------------------------ Cluster
    ['breaker', 'Breaker', 60, ['devourer'], 'cl', [[0, 0]], { frag: { n: 6 } }],
    ['cluster', 'Cluster', 80, ['breaker'], 'cl', [[0, 0]], { frag: { n: 8 }, quest: true }],
    ['fracture', 'Fracture', 110, ['cluster'], 'cl', ALT.barrels, { alt: true, frag: { n: 9 }, quest: true }],
    ['delta', 'Delta', 150, ['fracture', 'breaker'], 'cl', [[0, 0], [0, 25], [0, -25]], { frag: { n: 9 } }],
    ['omega', 'Omega', 150, ['fracture', 'breaker'], 'cl', [[0, 0]], { frag: { n: 16 } }],
    ['recursive', 'Recursive', 150, ['fracture', 'breaker'], 'cl', [[0, 0]], { frag: { n: 6, sub: { n: 5 } } }],
  ];

  // ------------------------------------------------------------------ YOUR OWN TANKS: add lines here
  // Template (copy, uncomment, edit):
  //   ['myTank', 'My Tank', 60, ['triple'], 'sh', fan(3, 30), {}],
  //   key      name       level  parents    family barrels       flags (all optional)
  // families: sh shooter, sn sniper, sp spammer, gt gatler, me melee (barrels []), sk spiker, dr drone, sg shotgun,
  //           hv heavy, cl cluster, fr freezer, fl flame, rl railgun
  // barrel helpers: [[0,0]] one barrel | row(3, .5) three side by side | fan(5, 80) five spread over 80 degrees |
  //                 ring(6) six around the tank | [[0,0],[0,180]] front + back | add {alt:true} to fire the barrels in turns
  // then add  myTank: { reload: 1, dmg: 1, hp: 1, speed: 1, ... },  to tanks-config.js (copy another tank's line).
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
    const { label, ...flags } = f;
    const { tags, quest, ...rest } = tw;
    const c = mk(name, barrels, lvl, [], label, { ...flags, ...rest, quest: !!quest, locked: !!quest && !QUEST_TANKS_OBTAINABLE });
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
