// tanks-config.js - the NUMBERS for every tank. Edit a value here to rebalance that one tank; nothing else needs touching.
// (tree.js decides WHO evolves from whom and how the barrels look; this file decides how strong each tank is.)
//
//   bvis      (optional) bullet LOOKS this many times bigger; hit size and damage are unchanged
//   reload    time between shots (bigger = slower)          dmg      damage of each bullet
//   bspeed    bullet speed                                  bsize    bullet size
//   pen       bullet health: punches through / wins clashes life     seconds a bullet flies (range = speed x life)
//   spread    random aiming error                           pellets  bullets per barrel per shot (shotguns)
//   recoil    how hard shooting pushes you back             hp       health multiplier: 1 = 200 health with 0 Health upgrades (railguns 0.7). Levels do NOT give health
//   speed     movement speed multiplier                     size     body size multiplier
//   body      ramming (contact) damage multiplier           bw, bl   barrel width / length (looks only)
//   spikes    number of body spikes (looks only)
//   spiker tanks: dmg = how hard ONE spike hits whatever touches it, pen = spike health (who wins when a spike meets a bullet; damage does not depend on it)
//   wave tanks (Super): wave = { arcs: how many arcs per shot, base: bullets in the first arc, step: extra bullets per later arc, span: half-angle of the arcs in radians, gap: seconds between arcs }
//   spikes tanks: toss (how far a spike slides out at 0 Bullet Speed; each Bullet Speed upgrade adds a bit), spikeMax (how many you can have out)
//   specials: beamMult / beamPen (beam penetration multiplier, default 1) / beamWide / meleeResist / beamPct (railguns; beamPct = share of the target's MAX health each beam also takes), slow (seconds a hit slows),
//             burn (seconds a hit burns), home (bullet steering), range + cone (Flame / Freezer: how far the breath reaches and its half-angle in radians;
//             their dmg and reload numbers set how hard it burns, and the Flame Range upgrade stretches range)
//
// A tank that has no entry here (for example one you add in tree.js) just uses the numbers tree.js works out for it.
// Server and players should use the same copy of this file.
export const TANK_CONFIG = {
  basic: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0.5, hp: 1, speed: 1, size: 1, body: 1, bw: 0.68, bl: 1.75 },   // Default, level 0
  double: { reload: 0.62, dmg: 0.9, bspeed: 1, bsize: 0.9, pen: 0.726, life: 2.1, spread: 0.02, pellets: 1, recoil: 0.3, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.7 },   // Double, level 15
  side: { reload: 0.85, dmg: 0.9, bspeed: 1, bsize: 0.878, pen: 1.07, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Side, level 15
  apex: { reload: 0.978, dmg: 1.465, bspeed: 1, bsize: 0.878, pen: 1.464, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Apex, level 30
  doubleSide: { reload: 0.993, dmg: 1.131, bspeed: 1, bsize: 0.868, pen: 1.181, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Double Side, level 30
  fourway: { reload: 0.993, dmg: 1.267, bspeed: 1, bsize: 0.868, pen: 1.323, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Fourway, level 30
  triway: { reload: 0.978, dmg: 1.308, bspeed: 1, bsize: 0.878, pen: 1.307, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Triway, level 30
  eightway: { reload: 1.05, dmg: 1.084, bspeed: 1, bsize: 0.824, pen: 1.318, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.056, body: 1, bw: 0.55, bl: 1.6 },   // Eightway, level 42
  fiveway: { reload: 1.007, dmg: 1.184, bspeed: 1, bsize: 0.857, pen: 1.274, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // Fiveway, level 42
  guardian: { reload: 0.978, dmg: 1.262, bspeed: 1, bsize: 0.878, pen: 1.245, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Guardian, level 42
  triDouble: { reload: 0.993, dmg: 1.222, bspeed: 1, bsize: 0.868, pen: 1.26, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // TriDouble, level 42
  triple: { reload: 0.978, dmg: 1.262, bspeed: 1, bsize: 0.878, pen: 1.245, life: 2, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Triple, level 42
  fourDouble: { reload: 1.007, dmg: 1.316, bspeed: 1, bsize: 0.857, pen: 1.394, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // FourDouble, level 60
  orbitronJr: { reload: 0.978, dmg: 1.402, bspeed: 1, bsize: 0.878, pen: 1.362, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron Jr, level 60
  rocket: { reload: 0.85, dmg: 3.011, bspeed: 1.15, bsize: 1.35, pen: 2.108, life: 2.1, spread: 0.03, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.6 },   // Rocket, level 60
  scatter: { reload: 1.036, dmg: 1.24, bspeed: 1, bsize: 0.835, pen: 1.426, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.048, body: 1, bw: 0.55, bl: 1.6 },   // Scatter, level 60
  grapeshot: { reload: 1.064, dmg: 1.302, bspeed: 1, bsize: 0.814, pen: 1.597, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.064, body: 1, bw: 0.55, bl: 1.6 },   // Shower (was Grapeshot), level 80
  orbitron: { reload: 1.021, dmg: 1.418, bspeed: 1, bsize: 0.846, pen: 1.544, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.04, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron, level 80
  phoenix: { reload: 1, dmg: 2.575, bspeed: 1, bsize: 1.2, pen: 2.694, life: 2.1, spread: 0.03, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Phoenix, level 80
  quad: { reload: 0.993, dmg: 1.508, bspeed: 1, bsize: 0.868, pen: 1.509, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Quad, level 80
  twelveway: { reload: 1.107, dmg: 1.203, bspeed: 1, bsize: 0.781, pen: 1.649, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.088, body: 1, bw: 0.55, bl: 1.6 },   // Twelveway, level 80
  dualPhoenix: { reload: 1.007, dmg: 1.725, bspeed: 1, bsize: 1.1, pen: 2.08, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // Dual Phoenix, level 110
  sideOrbitron: { reload: 1.036, dmg: 0.826, bspeed: 1, bsize: 0.835, pen: 1.018, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.048, body: 1, bw: 0.55, bl: 1.6 },   // Side Orbitron, level 110
  orbitronSr: { reload: 1.05, dmg: 1.562, bspeed: 1, bsize: 0.824, pen: 2.053, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.056, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron Sr, level 130
  orchestra: { reload: 1.107, dmg: 1.504, bspeed: 1, bsize: 0.781, pen: 2.007, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.088, body: 1, bw: 0.55, bl: 1.6 },   // Orchestra, level 130
  ultra: { reload: 1.164, dmg: 1.366, bspeed: 1, bsize: 0.738, pen: 2.093, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 0.8, size: 1.12, body: 1, bw: 0.55, bl: 1.6 },   // ULTRA, level 130
  prime: { reload: 1.107, dmg: 2.4, bspeed: 1, bsize: 0.781, pen: 3.033, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.3, body: 1, bw: 0.55, bl: 1.6 },   // Prime, level 200
  hyper: { reload: 1.778, dmg: 3.5, bspeed: 1, bsize: 1.7, bvis: 1.9, pen: 2.8, life: 1.8, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 0.8, size: 1.4, body: 1, bw: 0.55, bl: 1.6 },   // Hyper, level 300
  railgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 0.7, speed: 0.95, size: 1.05, body: 0.5, bw: 0.55, bl: 2.7, beamMult: 20, meleeResist: 0.35, beamPct: 0.18 },   // Railgun, level 110
  doubleRailgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 0.7, speed: 0.95, size: 1.1, body: 0.5, bw: 0.6, bl: 2.7, beamMult: 14, meleeResist: 0.35, beamPct: 0.11 },   // Double Railgun, level 130
  tripleRailgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 0.7, speed: 0.95, size: 1.2, body: 0.5, bw: 0.6, bl: 2.7, beamMult: 9.5, beamPen: 2, meleeResist: 0.55, beamPct: 0.075 },   // Triple Railgun, level 200
  freezer: { reload: 0.7, dmg: 3.819, bspeed: 1, bsize: 0.95, pen: 0.88, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.7, bl: 1.6, slow: 1.2, range: 10, cone: 0.26 },   // Freezer, level 15
  doubleFreezer: { reload: 0.5, dmg: 2.695, bspeed: 1, bsize: 0.95, pen: 0.96, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.7, bl: 1.6, slow: 1.2, range: 10.5, cone: 0.24 },   // Double Freezer, level 30
  tripleFreezer: { reload: 0.721, dmg: 3.767, bspeed: 1, bsize: 0.927, pen: 1.147, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.7, bl: 1.6, slow: 1.4, range: 11, cone: 0.22 },   // Triple Freezer, level 60
  megaFreezer: { reload: 1, dmg: 5.105, bspeed: 1, bsize: 1.7, pen: 2.147, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.6, slow: 2.2, range: 14, cone: 0.38 },   // Mega Freezer, level 80
  flame: { reload: 0.06, dmg: 2.227, bspeed: 0.75, bsize: 1.25, pen: 0.44, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.2, burn: 1.2, range: 9, cone: 0.3 },   // Flame, level 15
  doubleFlame: { reload: 0.05, dmg: 2.199, bspeed: 0.75, bsize: 1.25, pen: 0.48, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.2, burn: 1.2, range: 9.5, cone: 0.28 },   // Double Flame, level 30
  tripleFlame: { reload: 0.09, dmg: 2.132, bspeed: 0.75, bsize: 1.22, pen: 0.573, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.2, burn: 1.2, range: 10, cone: 0.24 },   // Triple Flame, level 60
  megaFlame: { reload: 0.08, dmg: 2.083, bspeed: 0.75, bsize: 2, pen: 0.613, life: 0.6, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1, speed: 1, size: 1, body: 1, bw: 1.2, bl: 1.2, burn: 1.2, range: 13, cone: 0.4 },   // Mega Flame, level 80
  flareback: { reload: 0.09, dmg: 2.008, bspeed: 0.75, bsize: 2, pen: 0.702, life: 0.65, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1, speed: 1, size: 1.008, body: 1, bw: 1.2, bl: 1.2, burn: 1.2, range: 13, cone: 0.38 },   // Flareback, level 110
  STORM: { reload: 0.14, dmg: 0.9, bspeed: 2.4, bsize: 3.15, pen: 4.1, life: 2.8, spread: 0.009, pellets: 6, recoil: 32, hp: 1, speed: 1, size: 1.2, body: 1, bw: 1.5, bl: 1.35 },   // STORM, level 1
  spiker: { reload: 1, dmg: 7.928, bspeed: 1, bsize: 1.3, pen: 4, life: 1, spread: 0.05, pellets: 1, recoil: 0.1, hp: 1, speed: 1.1, size: 1, body: 2.5, bw: 0.6, bl: 1.3, spikes: 6, toss: 7, spikeMax: 50 },   // Spiker, level 30
  doubleSpiker: { reload: 0.7, dmg: 8.177, bspeed: 1, bsize: 1.3, pen: 4, life: 1, spread: 0.05, pellets: 1, recoil: 0.1, hp: 1, speed: 1.1, size: 1, body: 3, bw: 0.6, bl: 1.3, spikes: 7, toss: 7.5, spikeMax: 50 },   // Double Spiker, level 42
  triSpiker: { reload: 1, dmg: 7.632, bspeed: 1, bsize: 1.25, pen: 4, life: 1, spread: 0.05, pellets: 1, recoil: 0.1, hp: 1, speed: 1.1, size: 1.016, body: 3, bw: 0.6, bl: 1.3, spikes: 7, toss: 7.5, spikeMax: 50 },   // Tri-Spiker, level 42
  allspiker: { reload: 1, dmg: 8.249, bspeed: 1, bsize: 1.25, pen: 4, life: 1, spread: 0.05, pellets: 1, recoil: 0, hp: 1, speed: 1.1, size: 1.024, body: 4, bw: 0.6, bl: 1.3, spikes: 8, toss: 8.5, spikeMax: 50 },   // Allspiker, level 60
  megaSpiker: { reload: 1.3, dmg: 13.404, bspeed: 1, bsize: 2, pen: 6, life: 1, spread: 0.04, pellets: 1, recoil: 0.1, hp: 1, speed: 1.1, size: 1, body: 5, bw: 0.9, bl: 1.3, spikes: 10, toss: 9, spikeMax: 50 },   // Mega Spiker, level 60
  ultraspiker: { reload: 1.95, dmg: 3.108, bspeed: 1.8, bsize: 1.4, pen: 3.8, life: 1, spread: 0.05, pellets: 1, recoil: 0, hp: 1, speed: 0.8, size: 1.4, body: 5, bw: 0.6, bl: 1.3, spikes: 12, toss: 11, spikeMax: 80 },   // Ultraspiker, level 200

  // ---- tanks that are NOT in the game right now (they sit on the SHELF in tree.js). Their numbers wait here, ready for when you move them back. ----
  seeker: { reload: 0.8, dmg: 1.375, bspeed: 1.5, bsize: 0.9, pen: 1.08, life: 2.8, spread: 0.01, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1, body: 1, bw: 0.55, bl: 1.6 },   // Seeker, level 30
  tracker: { reload: 0.8, dmg: 1.62, bspeed: 1.6, bsize: 0.9, pen: 1.216, life: 3, spread: 0.01, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1, body: 1, bw: 0.55, bl: 1.6 },   // Tracker, level 42
  burst: { reload: 0.75, dmg: 1, bspeed: 1.6, bsize: 0.878, pen: 1.492, life: 2.8, spread: 0.02, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Burst, level 80
  hunter: { reload: 0.7, dmg: 2.333, bspeed: 1.8, bsize: 0.9, pen: 1.457, life: 3.2, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1, body: 1, bw: 0.55, bl: 1.6 },   // Hunter, level 80
  lancer: { reload: 1.1, dmg: 4.6, bspeed: 2.1, bsize: 0.9, pen: 2.253, life: 3.6, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1, body: 1, bw: 0.55, bl: 2.7 },   // Lancer, level 110
  surge: { reload: 0.7, dmg: 1.146, bspeed: 1.8, bsize: 0.857, pen: 1.858, life: 3, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // Surge, level 130
  dion: { reload: 0.4, dmg: 0.937, bspeed: 1, bsize: 0.7, pen: 1.12, life: 2.1, spread: 0.09, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.04, body: 1, bw: 0.55, bl: 1.6 },   // Dion, level 130
  hybrid: { reload: 1.021, dmg: 1.277, bspeed: 1, bsize: 0.846, pen: 1.41, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.04, body: 2, bw: 0.55, bl: 1.6, spikes: 6 },   // Hybrid, level 60
  powerhouse: { reload: 0.964, dmg: 1.449, bspeed: 1, bsize: 0.889, pen: 1.346, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.008, body: 2.5, bw: 0.55, bl: 1.6, spikes: 6 },   // Powerhouse, level 60
  trilord: { reload: 0.978, dmg: 1.333, bspeed: 1, bsize: 0.878, pen: 1.492, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 2.5, bw: 0.55, bl: 1.6, spikes: 5 },   // Trilord, level 80
  fortress: { reload: 0.978, dmg: 1.791, bspeed: 1, bsize: 0.878, pen: 1.686, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.2, body: 3.5, bw: 0.55, bl: 1.6, spikes: 8 },   // Fortress, level 110
  gladiator: { reload: 0.6, dmg: 1.725, bspeed: 1, bsize: 0.9, pen: 1.647, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1, body: 3, bw: 0.55, bl: 1.6, spikes: 6 },   // Gladiator, level 110
  tundra: { reload: 0.978, dmg: 1.791, bspeed: 1, bsize: 0.878, pen: 1.686, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.016, body: 3, bw: 0.55, bl: 1.6, spikes: 6 },   // Tundra, level 110
  castle: { reload: 0.993, dmg: 1.885, bspeed: 1, bsize: 0.868, pen: 1.837, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.3, body: 4, bw: 0.55, bl: 1.6, spikes: 8 },   // Castle, level 130
  comet: { reload: 0.9, dmg: 3.333, bspeed: 1.4, bsize: 1.2, pen: 1.773, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1.3, size: 1, body: 3, bw: 0.55, bl: 1.6, spikes: 6 },   // Comet, level 130
  emperor: { reload: 0.993, dmg: 1.885, bspeed: 1, bsize: 0.868, pen: 1.837, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.024, body: 4.5, bw: 0.55, bl: 1.6, spikes: 8 },   // Emperor, level 130
  godfather: { reload: 1.007, dmg: 1.827, bspeed: 1, bsize: 0.857, pen: 1.858, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 4, bw: 0.55, bl: 1.6, spikes: 6 },   // Godfather, level 130
  hiTundra: { reload: 1.007, dmg: 1.827, bspeed: 1, bsize: 0.857, pen: 1.858, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1, size: 1.032, body: 3.5, bw: 0.55, bl: 1.6, spikes: 6 },   // Hi-Tundra, level 130
  overload: { reload: 1.05, dmg: 1.673, bspeed: 1, bsize: 0.824, pen: 1.922, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.056, body: 4, bw: 0.55, bl: 1.6, spikes: 8 },   // Overload, level 130
  hover: { reload: 0.964, dmg: 1.852, bspeed: 1, bsize: 0.889, pen: 1.666, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1, speed: 1.5, size: 1.008, body: 3, bw: 0.55, bl: 1.6, spikes: 6 },   // Hover, level 110
  epsilon: { reload: 1.078, dmg: 1.584, bspeed: 1, bsize: 0.803, pen: 1.965, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.3, body: 5, bw: 0.55, bl: 1.6, spikes: 10 },   // Epsilon, level 130
  scout: { reload: 1.755, dmg: 1.625, bspeed: 1.53, bsize: 0.75, pen: 1.265, life: 2.7, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.5, bl: 2.5 },   // Scout, level 15
  hitman: { reload: 1.89, dmg: 2.125, bspeed: 1.71, bsize: 0.75, pen: 1.38, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.5, bl: 2.7 },   // Hitman, level 30
  ace: { reload: 2.025, dmg: 2.639, bspeed: 1.89, bsize: 0.75, pen: 1.472, life: 3.24, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.55, bl: 2.9 },   // Ace, level 42
  shadow: { reload: 1.35, dmg: 1.836, bspeed: 1.71, bsize: 0.75, pen: 1.472, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 1.1, size: 1, body: 1, bw: 0.4, bl: 2.6 },   // Shadow, level 42
  intruder: { reload: 1.215, dmg: 2.267, bspeed: 1.89, bsize: 0.75, pen: 1.763, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 1.15, size: 1, body: 1, bw: 0.4, bl: 2.8 },   // Intruder, level 80
  mammoth: { reload: 2.97, dmg: 5.95, bspeed: 1.89, bsize: 1.3, pen: 3.067, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.9, bl: 2.8 },   // Mammoth, level 80
  watcher: { reload: 2.16, dmg: 3.967, bspeed: 2.16, bsize: 0.75, pen: 1.763, life: 3.6, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.5, bl: 3.2 },   // Watcher, level 80
  agent: { reload: 1.89, dmg: 5.213, bspeed: 2.34, bsize: 0.75, pen: 1.993, life: 3.96, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.45, bl: 3.4 },   // Agent, level 110
  elite: { reload: 0.81, dmg: 2.769, bspeed: 2.07, bsize: 0.75, pen: 1.993, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.65, bl: 2.6 },   // Elite, level 110
  helix: { reload: 1.215, dmg: 3.91, bspeed: 2.16, bsize: 0.75, pen: 1.993, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.5, bl: 2.8 },   // Helix, level 110
  hypershot: { reload: 2.295, dmg: 5.865, bspeed: 2.52, bsize: 0.9, pen: 1.993, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.75, bl: 3.3 },   // Hypershot, level 110
  suppressor: { reload: 0.608, dmg: 2.444, bspeed: 2.25, bsize: 0.75, pen: 1.993, life: 3.06, spread: 0.02, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 0.65, bl: 2.4 },   // Suppressor, level 110
  compensator: { reload: 0.675, dmg: 2.833, bspeed: 2.34, bsize: 0.732, pen: 2.198, life: 3.06, spread: 0.02, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1.016, body: 1, bw: 0.55, bl: 2.7 },   // Compensator, level 130
  doomshot: { reload: 2.7, dmg: 8.854, bspeed: 2.7, bsize: 1.2, pen: 3.733, life: 3.06, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 1.0, bl: 3.5 },   // Doomshot, level 130
  gamma: { reload: 3.51, dmg: 11.475, bspeed: 2.88, bsize: 1.4, pen: 4.8, life: 4.5, spread: 0, pellets: 1, recoil: 0.7, hp: 1, speed: 0.93, size: 1, body: 1, bw: 1.1, bl: 3.8 },   // Gamma, level 150
  spammer: { reload: 0.3, dmg: 0.473, bspeed: 1.05, bsize: 0.7, pen: 0.55, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.95, bl: 1.3 },   // Spammer, level 15
  thunder: { reload: 0.24, dmg: 0.5, bspeed: 1.05, bsize: 0.7, pen: 0.6, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.3 },   // Thunder, level 30
  blaster: { reload: 0.26, dmg: 0.675, bspeed: 1.05, bsize: 0.7, pen: 0.64, life: 2.2, spread: 0.09, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 1.1, bl: 1.3 },   // Blaster, level 42
  gunner: { reload: 0.2, dmg: 0.567, bspeed: 1.05, bsize: 0.7, pen: 0.64, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.3 },   // Gunner, level 42
  storm: { reload: 0.309, dmg: 0.53, bspeed: 1.05, bsize: 0.683, pen: 0.655, life: 2.2, spread: 0.12, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.3 },   // Storm, level 42
  harpy: { reload: 0.22, dmg: 0.589, bspeed: 1.05, bsize: 0.683, pen: 0.717, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.3 },   // Harpy, level 60
  hiGunner: { reload: 0.16, dmg: 0.7, bspeed: 1.05, bsize: 0.7, pen: 0.767, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.3 },   // Hi-Gunner, level 80
  hyperstorm: { reload: 0.2, dmg: 0.614, bspeed: 1.05, bsize: 0.666, pen: 0.803, life: 2.2, spread: 0.1, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.9, bl: 1.3 },   // Hyperstorm, level 80
  atomic: { reload: 0.3, dmg: 1.533, bspeed: 1.05, bsize: 1.3, pen: 0.867, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 1.4, bl: 1.3 },   // Atomic, level 110
  multiplier: { reload: 0.28, dmg: 0.729, bspeed: 1.05, bsize: 0.675, pen: 0.898, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.9, bl: 1.3 },   // Multiplier, level 110
  siren: { reload: 0.2, dmg: 0.706, bspeed: 1.05, bsize: 0.666, pen: 0.908, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.9, bl: 1.3 },   // Siren, level 110
  cyborg: { reload: 0.1, dmg: 0.875, bspeed: 1.05, bsize: 0.7, pen: 0.933, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.3 },   // Cyborg, level 130
  hydrastorm: { reload: 0.22, dmg: 0.703, bspeed: 1.05, bsize: 0.641, pen: 1.012, life: 2.2, spread: 0.07, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.056, body: 1, bw: 0.9, bl: 1.3 },   // Hydrastorm, level 130
  volt: { reload: 0.15, dmg: 0.818, bspeed: 1.05, bsize: 0.683, pen: 0.956, life: 2.2, spread: 0.1, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.3 },   // Volt, level 130
  super: { reload: 1.7, dmg: 0.6, bspeed: 1, bsize: 0.7, pen: 0.7, life: 2.1, spread: 0, pellets: 1, recoil: 0.15, hp: 1, speed: 1, size: 1.25, body: 1, bw: 0.5, bl: 0.9, wave: { arcs: 5, base: 5, step: 2, span: 0.85, gap: 0.11 } },   // Super, level 200
  gatler: { reload: 0.14, dmg: 0.63, bspeed: 1.1, bsize: 0.62, pen: 0.77, life: 1.8, spread: 0.06, pellets: 1, recoil: 0.1, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.8 },   // Gatler, level 60
  minigun: { reload: 0.12, dmg: 0.7, bspeed: 1.1, bsize: 0.62, pen: 0.843, life: 1.8, spread: 0.06, pellets: 1, recoil: 0.1, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.8 },   // Minigun, level 80
  chaingun: { reload: 0.07, dmg: 0.875, bspeed: 1.1, bsize: 0.62, pen: 1.027, life: 1.8, spread: 0.06, pellets: 1, recoil: 0.1, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.8 },   // Chaingun, level 130
  machinegun: { reload: 0.09, dmg: 0.875, bspeed: 1.1, bsize: 0.62, pen: 1.027, life: 1.8, spread: 0.06, pellets: 1, recoil: 0.1, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.8 },   // Machinegun, level 130
  rotary: { reload: 0.06, dmg: 0.875, bspeed: 1.1, bsize: 0.62, pen: 1.027, life: 1.8, spread: 0.06, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.8 },   // Rotary, level 130
  blastLord: { reload: 0.6, dmg: 0.625, bspeed: 0.85, bsize: 1, pen: 1.68, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Blast Lord, level 30
  twinblast: { reload: 0.45, dmg: 0.675, bspeed: 0.85, bsize: 1, pen: 1.792, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Twinblast, level 42
  triblast: { reload: 0.8, dmg: 0.75, bspeed: 0.85, bsize: 1, pen: 2.007, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.4 },   // Triblast, level 60
  fourblast: { reload: 0.8, dmg: 0.833, bspeed: 0.85, bsize: 1, pen: 2.224, life: 0.9, spread: 0.02, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.024, body: 1, bw: 0.9, bl: 1.4 },   // Fourblast, level 80
  thunderblast: { reload: 0.35, dmg: 0.958, bspeed: 0.85, bsize: 1, pen: 2.427, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Thunderblast, level 110
  stormblast: { reload: 0.6, dmg: 1.042, bspeed: 0.85, bsize: 1, pen: 2.739, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1.032, body: 1, bw: 0.9, bl: 1.4 },   // Stormblast, level 130
  whiplash: { reload: 0.2, dmg: 0.818, bspeed: 1.05, bsize: 0.683, pen: 0.956, life: 2.2, spread: 0.07, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1.016, body: 3.5, bw: 0.9, bl: 1.3, spikes: 6 },   // Whiplash, level 130
  leopard: { reload: 0.22, dmg: 0.804, bspeed: 1.05, bsize: 0.658, pen: 1.06, life: 2.2, spread: 0.07, pellets: 1, recoil: 0, hp: 1, speed: 1, size: 1.04, body: 4.5, bw: 0.9, bl: 1.3, spikes: 8 },   // Leopard, level 150
  turtle: { reload: 0.3, dmg: 0.855, bspeed: 1.05, bsize: 0.675, pen: 1.036, life: 2.2, spread: 0.07, pellets: 1, recoil: 0, hp: 1, speed: 0.8, size: 1.3, body: 5, bw: 0.9, bl: 1.3, spikes: 10 },   // Turtle, level 150
  grinder: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.15, size: 1, body: 4, bw: 0.68, bl: 1.75, spikes: 6 },   // Grinder, level 15
  shredder: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.2, size: 1.1, body: 5.5, bw: 0.68, bl: 1.75, spikes: 8 },   // Shredder, level 30
  fuse: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.5, size: 1, body: 6, bw: 0.68, bl: 1.75, spikes: 8 },   // Fuse, level 42
  sharp: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.1, size: 1.15, body: 7, bw: 0.68, bl: 1.75, spikes: 10 },   // Sharp, level 42
  athena: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.3, size: 1.15, body: 8, bw: 0.68, bl: 1.75, spikes: 10 },   // Athena, level 60
  ares: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.4, size: 1.2, body: 10, bw: 0.68, bl: 1.75, spikes: 12 },   // Ares, level 80
  apollo: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.5, size: 1.25, body: 12, bw: 0.68, bl: 1.75, spikes: 12 },   // Apollo, level 110
  megaShredder: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 0.95, size: 1.45, body: 12, bw: 0.68, bl: 1.75, spikes: 14 },   // Mega Shredder, level 110
  shuriken: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 2.1, size: 1, body: 9, bw: 0.68, bl: 1.75, spikes: 4 },   // Shuriken, level 110
  turbine: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.9, size: 1, body: 10, bw: 0.68, bl: 1.75, spikes: 16 },   // Turbine, level 110
  artemis: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.9, size: 1.3, body: 14, bw: 0.68, bl: 1.75, spikes: 14 },   // Artemis, level 130
  blizzard: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.4, size: 1.2, body: 9, bw: 0.68, bl: 1.75, spikes: 12 },   // Blizzard, level 110
  plower: { reload: 0.9, dmg: 1.333, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.1, size: 1, body: 5, bw: 0.68, bl: 1.75, spikes: 8 },   // Plower, level 80
  dozer: { reload: 0.8, dmg: 1.875, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0, hp: 1, speed: 1.2, size: 1.35, body: 8, bw: 0.68, bl: 1.75, spikes: 10 },   // Dozer, level 130
  corrupted: { reload: 0.914, dmg: 0.979, bspeed: 1, bsize: 0.752, pen: 1.286, life: 1.8, spread: 0.03, pellets: 1, recoil: 0, hp: 1, speed: 1.1, size: 1.2, body: 6, bw: 0.45, bl: 1.4, spikes: 10 },   // Corrupted, level 110
  rangespiker: { reload: 1.1, dmg: 2.333, bspeed: 1.8, bsize: 0.8, pen: 1.073, life: 3, spread: 0.03, pellets: 1, recoil: 0.15, hp: 1, speed: 1.1, size: 1, body: 3, bw: 0.45, bl: 2, spikes: 6 },   // Rangespiker, level 80
  striker: { reload: 1, dmg: 3.833, bspeed: 2.2, bsize: 0.8, pen: 1.213, life: 3.4, spread: 0.03, pellets: 1, recoil: 0.15, hp: 1, speed: 1.1, size: 1, body: 4, bw: 0.45, bl: 2.2, spikes: 8 },   // Striker, level 110
  overseer: { reload: 0.8, dmg: 1.2, bspeed: 0.5, bsize: 1.5, pen: 2.24, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Overseer, level 60
  battleship: { reload: 0.55, dmg: 1.333, bspeed: 0.5, bsize: 1.3, pen: 2.453, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Battleship, level 80
  overbearer: { reload: 1.2, dmg: 3.333, bspeed: 0.5, bsize: 2, pen: 3.067, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Overbearer, level 80
  overlord: { reload: 0.5, dmg: 1.333, bspeed: 0.5, bsize: 1.5, pen: 2.453, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Overlord, level 80
  overczar: { reload: 0.3, dmg: 1.667, bspeed: 0.5, bsize: 1.3, pen: 2.987, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Overczar, level 130
  overwhelmer: { reload: 0.9, dmg: 6.25, bspeed: 0.5, bsize: 2.4, pen: 4.853, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Overwhelmer, level 130
  warship: { reload: 0.35, dmg: 1.667, bspeed: 0.5, bsize: 1.3, pen: 2.987, life: 7, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 3 },   // Warship, level 130
  overgunner: { reload: 0.4, dmg: 1.333, bspeed: 0.9, bsize: 1.1, pen: 2.453, life: 4, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 1.5 },   // Overgunner, level 80
  overwarden: { reload: 0.3, dmg: 1.533, bspeed: 0.9, bsize: 1.1, pen: 2.773, life: 4, spread: 0.05, pellets: 1, recoil: 0.2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.3, home: 1.5 },   // Overwarden, level 110
  birdshot: { reload: 1.6, dmg: 0.625, bspeed: 1.25, bsize: 0.8, pen: 2.4, life: 1.2, spread: 0.2, pellets: 4, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1, bl: 1.2 },   // Birdshot, level 30
  buckshot: { reload: 2, dmg: 0.688, bspeed: 1.15, bsize: 0.8, pen: 2.4, life: 1, spread: 0.3, pellets: 5, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1, bl: 1.2 },   // Buckshot, level 30
  doubleBirdshot: { reload: 1.2, dmg: 0.75, bspeed: 1.25, bsize: 0.8, pen: 2.8, life: 1.2, spread: 0.2, pellets: 4, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1, bl: 1.2 },   // Double Birdshot, level 60
  doubleBuckshot: { reload: 1.6, dmg: 0.825, bspeed: 1.15, bsize: 0.8, pen: 2.8, life: 1, spread: 0.32, pellets: 6, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1, bl: 1.2 },   // Double Buckshot, level 60
  flockshot: { reload: 2.2, dmg: 0.985, bspeed: 1.25, bsize: 0.781, pen: 3.55, life: 1.2, spread: 0.2, pellets: 4, recoil: 30, hp: 1, speed: 1, size: 1.016, body: 1, bw: 1, bl: 1.2 },   // Flockshot, level 110
  megashot: { reload: 3, dmg: 1.054, bspeed: 1.15, bsize: 0.9, pen: 3.467, life: 1, spread: 0.35, pellets: 12, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1.3, bl: 1.2 },   // Megashot, level 110
  blunderbuss: { reload: 3.2, dmg: 1.25, bspeed: 1.15, bsize: 1, pen: 3.733, life: 1, spread: 0.45, pellets: 16, recoil: 30, hp: 1, speed: 1, size: 1, body: 1, bw: 1.5, bl: 1.2 },   // Blunderbuss, level 130
  snowflake: { reload: 3.5, dmg: 1.053, bspeed: 1.15, bsize: 0.752, pen: 4.24, life: 1, spread: 0.22, pellets: 5, recoil: 12, hp: 1, speed: 1, size: 1.04, body: 1, bw: 1, bl: 1.2 },   // Snowflake, level 150
  eater: { reload: 1.6, dmg: 2.5, bspeed: 0.7, bsize: 2, pen: 2.64, life: 2.6, spread: 0, pellets: 1, recoil: 6, hp: 1, speed: 0.85, size: 1, body: 1, bw: 1.2, bl: 1.3 },   // Eater, level 30
  devourer: { reload: 2, dmg: 4.05, bspeed: 0.7, bsize: 2.6, pen: 3.84, life: 2.6, spread: 0, pellets: 1, recoil: 6, hp: 1, speed: 0.85, size: 1, body: 1, bw: 1.4, bl: 1.3 },   // Devourer, level 42
  breaker: { reload: 1.3, dmg: 1.35, bspeed: 0.85, bsize: 1.6, pen: 1.96, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Breaker, level 60
  cluster: { reload: 1.3, dmg: 1.5, bspeed: 0.85, bsize: 1.7, pen: 2.147, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Cluster, level 80
  fracture: { reload: 0.9, dmg: 1.725, bspeed: 0.85, bsize: 1.5, pen: 2.427, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Fracture, level 110
  delta: { reload: 1.1, dmg: 1.893, bspeed: 0.85, bsize: 1.5, pen: 2.867, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.4 },   // Delta, level 150
  omega: { reload: 1.6, dmg: 3.6, bspeed: 0.85, bsize: 2.4, pen: 2.8, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Omega, level 150
  recursive: { reload: 1.4, dmg: 2.025, bspeed: 0.85, bsize: 1.8, pen: 2.8, life: 0.9, spread: 0.02, pellets: 1, recoil: 2, hp: 1, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.4 },   // Recursive, level 150
};
