// tanks-config.js - the NUMBERS for every tank. Edit a value here to rebalance that one tank; nothing else needs touching.
// (tree.js decides WHO evolves from whom and how the barrels look; this file decides how strong each tank is.)
//
//   reload    time between shots (bigger = slower)          dmg      damage of each bullet
//   bspeed    bullet speed                                  bsize    bullet size
//   pen       bullet health: punches through / wins clashes life     seconds a bullet flies (range = speed x life)
//   spread    random aiming error                           pellets  bullets per barrel per shot (shotguns)
//   recoil    how hard shooting pushes you back             hp       health multiplier (levels do NOT give health)
//   speed     movement speed multiplier                     size     body size multiplier
//   body      ramming (contact) damage multiplier           bw, bl   barrel width / length (looks only)
//   spikes    number of body spikes (looks only)
//   specials: beamMult / beamWide / meleeResist (railguns), slow (seconds a hit slows), burn (seconds a hit burns), home (bullet steering)
//
// A tank that has no entry here (for example one you add in tree.js) just uses the numbers tree.js works out for it.
// Server and players should use the same copy of this file.
export const TANK_CONFIG = {
  basic: { reload: 1, dmg: 1, bspeed: 1, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 0.5, hp: 1, speed: 1, size: 1, body: 1, bw: 0.68, bl: 1.75 },   // Default, level 0
  double: { reload: 0.62, dmg: 0.9, bspeed: 1, bsize: 0.9, pen: 0.726, life: 2.1, spread: 0.02, pellets: 1, recoil: 0.3, hp: 1.25, speed: 1, size: 1, body: 1, bw: 0.5, bl: 1.7 },   // Double, level 15
  side: { reload: 0.85, dmg: 0.9, bspeed: 1, bsize: 0.878, pen: 1.07, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.288, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Side, level 15
  apex: { reload: 0.978, dmg: 1.168, bspeed: 1, bsize: 0.878, pen: 1.167, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.545, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Apex, level 30
  doubleSide: { reload: 0.993, dmg: 1.131, bspeed: 1, bsize: 0.868, pen: 1.181, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.568, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Double Side, level 30
  fourway: { reload: 0.993, dmg: 1.131, bspeed: 1, bsize: 0.868, pen: 1.181, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1.568, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Fourway, level 30
  triway: { reload: 0.978, dmg: 1.168, bspeed: 1, bsize: 0.878, pen: 1.167, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.545, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Triway, level 30
  eightway: { reload: 1.05, dmg: 1.084, bspeed: 1, bsize: 0.824, pen: 1.318, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1.878, speed: 1, size: 1.056, body: 1, bw: 0.55, bl: 1.6 },   // Eightway, level 42
  fiveway: { reload: 1.007, dmg: 1.184, bspeed: 1, bsize: 0.857, pen: 1.274, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.802, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // Fiveway, level 42
  guardian: { reload: 0.978, dmg: 1.262, bspeed: 1, bsize: 0.878, pen: 1.245, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.751, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Guardian, level 42
  triDouble: { reload: 0.993, dmg: 1.222, bspeed: 1, bsize: 0.868, pen: 1.26, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.776, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // TriDouble, level 42
  triple: { reload: 0.978, dmg: 1.262, bspeed: 1, bsize: 0.878, pen: 1.245, life: 2, spread: 0.03, pellets: 1, recoil: 0.25, hp: 1.751, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Triple, level 42
  fourDouble: { reload: 1.007, dmg: 1.316, bspeed: 1, bsize: 0.857, pen: 1.394, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 2.12, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // FourDouble, level 60
  orbitronJr: { reload: 0.978, dmg: 1.402, bspeed: 1, bsize: 0.878, pen: 1.362, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 2.06, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron Jr, level 60
  rocket: { reload: 0.85, dmg: 2.4, bspeed: 1.15, bsize: 1.35, pen: 1.68, life: 2.1, spread: 0.03, pellets: 1, recoil: 2, hp: 2, speed: 1, size: 1, body: 1, bw: 0.8, bl: 1.6 },   // Rocket, level 60
  scatter: { reload: 1.036, dmg: 1.24, bspeed: 1, bsize: 0.835, pen: 1.426, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 2.18, speed: 1, size: 1.048, body: 1, bw: 0.55, bl: 1.6 },   // Scatter, level 60
  grapeshot: { reload: 1.064, dmg: 1.302, bspeed: 1, bsize: 0.814, pen: 1.597, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 2.613, speed: 1, size: 1.064, body: 1, bw: 0.55, bl: 1.6 },   // Grapeshot, level 80
  orbitron: { reload: 1.021, dmg: 1.418, bspeed: 1, bsize: 0.846, pen: 1.544, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 2.508, speed: 1, size: 1.04, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron, level 80
  phoenix: { reload: 1, dmg: 1.833, bspeed: 1, bsize: 1.2, pen: 1.917, life: 2.1, spread: 0.03, pellets: 1, recoil: 2, hp: 2.403, speed: 1, size: 1.016, body: 1, bw: 0.55, bl: 1.6 },   // Phoenix, level 80
  quad: { reload: 0.993, dmg: 1.508, bspeed: 1, bsize: 0.868, pen: 1.509, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 2.438, speed: 1, size: 1.024, body: 1, bw: 0.55, bl: 1.6 },   // Quad, level 80
  twelveway: { reload: 1.107, dmg: 1.203, bspeed: 1, bsize: 0.781, pen: 1.649, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 2.718, speed: 1, size: 1.088, body: 1, bw: 0.55, bl: 1.6 },   // Twelveway, level 80
  dualPhoenix: { reload: 1.007, dmg: 1.725, bspeed: 1, bsize: 1.1, pen: 2.08, life: 2.1, spread: 0.03, pellets: 1, recoil: 0.25, hp: 3.003, speed: 1, size: 1.032, body: 1, bw: 0.55, bl: 1.6 },   // Dual Phoenix, level 110
  sideOrbitron: { reload: 1.036, dmg: 0.826, bspeed: 1, bsize: 0.835, pen: 1.018, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 1.09, speed: 1, size: 1.048, body: 1, bw: 0.55, bl: 1.6 },   // Side Orbitron, level 110
  orbitronSr: { reload: 1.05, dmg: 1.562, bspeed: 1, bsize: 0.824, pen: 2.053, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 4.433, speed: 1, size: 1.056, body: 1, bw: 0.55, bl: 1.6 },   // Orbitron Sr, level 130
  orchestra: { reload: 1.107, dmg: 1.504, bspeed: 1, bsize: 0.781, pen: 2.007, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 3.689, speed: 1, size: 1.088, body: 1, bw: 0.55, bl: 1.6 },   // Orchestra, level 130
  ultra: { reload: 1.164, dmg: 1.366, bspeed: 1, bsize: 0.738, pen: 2.093, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 3.879, speed: 1, size: 1.12, body: 1, bw: 0.55, bl: 1.6 },   // ULTRA, level 130
  prime: { reload: 1.107, dmg: 2.4, bspeed: 1, bsize: 0.781, pen: 3.033, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 7.8, speed: 1, size: 1.3, body: 1, bw: 0.55, bl: 1.6 },   // Prime, level 200
  hyper: { reload: 1.278, dmg: 3.5, bspeed: 1, bsize: 0.652, pen: 4.2, life: 2.1, spread: 0.03, pellets: 1, recoil: 0, hp: 13.2, speed: 1, size: 1.4, body: 1, bw: 0.55, bl: 1.6 },   // Hyper, level 300
  railgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 1.417, speed: 0.95, size: 1.05, body: 0.5, bw: 0.55, bl: 2.7, beamMult: 8.5, meleeResist: 0.35 },   // Railgun, level 110
  doubleRailgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 1.742, speed: 0.95, size: 1.1, body: 0.5, bw: 0.6, bl: 2.7, beamMult: 6.5, meleeResist: 0.35 },   // Double Railgun, level 130
  tripleRailgun: { reload: 1, dmg: 1, bspeed: 1.2, bsize: 1, pen: 1.8, life: 2.2, spread: 0, pellets: 1, recoil: 22, hp: 2.6, speed: 0.95, size: 1.2, body: 0.5, bw: 0.6, bl: 2.7, beamMult: 4.5, meleeResist: 0.35 },   // Triple Railgun, level 200
  freezer: { reload: 0.7, dmg: 1.238, bspeed: 1, bsize: 0.95, pen: 0.88, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1.25, speed: 1, size: 1, body: 1, bw: 0.7, bl: 1.6, slow: 1.2 },   // Freezer, level 15
  doubleFreezer: { reload: 0.5, dmg: 1.375, bspeed: 1, bsize: 0.95, pen: 0.96, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 1.5, speed: 1, size: 1, body: 1, bw: 0.7, bl: 1.6, slow: 1.2 },   // Double Freezer, level 30
  tripleFreezer: { reload: 0.721, dmg: 1.542, bspeed: 1, bsize: 0.927, pen: 1.147, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 2.06, speed: 1, size: 1.016, body: 1, bw: 0.7, bl: 1.6, slow: 1.4 },   // Triple Freezer, level 60
  megaFreezer: { reload: 1, dmg: 3.667, bspeed: 1, bsize: 1.7, pen: 2.147, life: 2, spread: 0.03, pellets: 1, recoil: 0.2, hp: 2.333, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.6, slow: 2.2 },   // Mega Freezer, level 80
  flame: { reload: 0.06, dmg: 0.45, bspeed: 0.75, bsize: 1.25, pen: 0.44, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1.25, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.2, burn: 1.2 },   // Flame, level 15
  doubleFlame: { reload: 0.05, dmg: 0.5, bspeed: 0.75, bsize: 1.25, pen: 0.48, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 1.5, speed: 1, size: 1, body: 1, bw: 0.9, bl: 1.2, burn: 1.2 },   // Double Flame, level 30
  tripleFlame: { reload: 0.09, dmg: 0.561, bspeed: 0.75, bsize: 1.22, pen: 0.573, life: 0.5, spread: 0.2, pellets: 1, recoil: 0.05, hp: 2.06, speed: 1, size: 1.016, body: 1, bw: 0.9, bl: 1.2, burn: 1.2 },   // Triple Flame, level 60
  megaFlame: { reload: 0.08, dmg: 1, bspeed: 0.75, bsize: 2, pen: 0.613, life: 0.6, spread: 0.2, pellets: 1, recoil: 0.05, hp: 2.333, speed: 1, size: 1, body: 1, bw: 1.2, bl: 1.2, burn: 1.2 },   // Mega Flame, level 80
  flareback: { reload: 0.09, dmg: 1.246, bspeed: 0.75, bsize: 2, pen: 0.702, life: 0.65, spread: 0.2, pellets: 1, recoil: 0.05, hp: 3.683, speed: 1, size: 1.008, body: 1, bw: 1.2, bl: 1.2, burn: 1.2 },   // Flareback, level 110
  STORM: { reload: 0.14, dmg: 0.9, bspeed: 2.4, bsize: 3.15, pen: 4.1, life: 2.8, spread: 0.009, pellets: 6, recoil: 32, hp: 0.75, speed: 1, size: 1.2, body: 1, bw: 1.5, bl: 1.35 },   // STORM, level 1
};
