// logic.js - the whole game simulation. No rendering in here, so it can be tested without a browser.
// Coordinates: x/z is the ground plane, y is up. A tank "aim" angle `a` points along (sin a, cos a).

const TESTING_MODE = new URLSearchParams(globalThis.location?.search || '').get('mode') === 'testing';

export const CFG = {
  ARENA: 500,          // half-size of the square map (map is 1000 x 1000)
  CELL: 30,            // chunk-grid cell size
  NUM_SHAPES: 2560,    // shapes scattered over the whole map
  CENTER_SHAPES: 55,   // extra high-value shapes kept alive inside the middle courtyard
  CENTER_HALF: 60,     // the courtyard's four L-shaped walls sit at (+-60, +-60)
  NUM_BOTS: 14,
  MAX_BOTS: 80,
  MAX_BULLETS: 2000,
  MAX_LEVEL: 900,
  POINT_LEVELS: 75,    // you earn an upgrade point on every level up to this level
  SPIN_SPEED: 4.2,     // radians per second when Spin is on (clockwise)
  COMBAT_TIME: 15,     // seconds after shooting / being hit by a tank before you can Reset
  RENDER_DEFAULT: 190,
  RENDER_MIN: 90,
  RENDER_MAX: 400,
};
const { ARENA, CELL } = CFG;
const MAX_SHAPE_R = 5.6;   // radius of the biggest shape (used for grid look-ups)

export const UPGRADES = ['health', 'damage', 'bspeed', 'reload', 'move', 'bhealth'];
export const UPGRADE_NAMES = ['Health', 'Damage', 'Bullet Speed', 'Reload', 'Move Speed', 'Bullet Health'];
// Melee tanks (no barrels) use two of the stats differently, so those rows are renamed for them.
// Railguns read Bullet Speed as beam range, Reload as charge speed and Bullet Health as beam power.
export const UPGRADE_NAMES_KIND = {
  gun: UPGRADE_NAMES,
  melee: ['Health', 'Body Damage', 'Bullet Speed', 'Reload', 'Move Speed', 'Health Regen'],
  rail: ['Health', 'Damage', 'Beam Range', 'Charge Speed', 'Move Speed', 'Beam Power'],
  spiker: UPGRADE_NAMES,
  flame: ['Health', 'Damage', 'Flame Range', 'Charge Rate', 'Move Speed', 'Total Heat'],
  freezer: ['Health', 'Damage', 'Freeze Range', 'Charge Rate', 'Move Speed', 'Total Cold'],
};
export const upgradeName = (i, kind) => (UPGRADE_NAMES_KIND[kind] || UPGRADE_NAMES)[i];
export const MAX_UPG = 12;          // every stat can be upgraded this far for free
export const SLOW_F = .5;            // speed multiplier while slowed (Freezer bullets)
export const ABS_MAX_UPG = 19;      // with shards, each stat's cap can be raised one level at a time up to this
// ---- GLOBAL stat tuning (change these to rebalance every tank at once) ----
export const STAT_GAIN = .85;       // global nerf: every upgrade level gives this share of what it used to
export const SOFT_SLOPE = .15;      // levels above MAX_UPG only count this much (so 13-19 are worth very little next to 1-12)
// What an upgrade level is worth in the stat formulas. 1..12 count fully; each level past 12 adds only SOFT_SLOPE of one.
// Past ABS_MAX_UPG nobody gets there with shards: only admins using "bypass the limit" (and bots they spawn), so those count in full.
export const statEff = (n) => (n <= MAX_UPG ? n : n <= ABS_MAX_UPG ? MAX_UPG + (n - MAX_UPG) * SOFT_SLOPE : MAX_UPG + (ABS_MAX_UPG - MAX_UPG) * SOFT_SLOPE + (n - ABS_MAX_UPG)) * STAT_GAIN;
// ---- HEALTH: every tank has HP.BASE health with 0 Health upgrades (times its class `hp` in tanks-config.js, 1 for everyone but the railguns) ----
// Health upgrades add up to MAX_BONUS x the base at a full 19 (statEff curve, so 1-12 give almost all of it): 200 -> ~700.
// DMG_MULT multiplies all damage dealt to TANKS (shapes are unaffected). 1 = damage numbers exactly as written in tanks-config.js, so
// fights are longer now that tanks have 200 health instead of 60. Set it to 200 / 60 to get the old fight length back.
export const HP = { BASE: 200, MAX_BONUS: 2.5, DMG_MULT: 1 };
// ---- shards: the currency that raises a stat's cap ----
export const CAP_COSTS = [20, 35, 60, 100, 160, 250, 400];     // shards to raise a stat's cap 12->13, 13->14, ... 18->19
export const capCost = (cap) => (cap >= MAX_UPG && cap < ABS_MAX_UPG ? CAP_COSTS[cap - MAX_UPG] : 0);
export const shardsForTank = (victimLevel) => Math.max(1, Math.round(victimLevel / 6));          // killing a tank
export const shardsForShape = (k) => (k >= 3 ? k - 2 : 0);                                       // only the big shapes drop any
// Railgun energy bar tuning (Charge Speed reads as upg.reload, Beam Power as upg.bhealth)
export const RAIL = {
  COST_START: 1 / 2,    // share of the bar one shot costs with no upgrades
  COST_MAX: 1 / 3.5,      // ...and with Charge Speed maxed: the bar holds 3 shots at best
  BULLET_DRAIN: .6,     // share of a bullet's health that comes off the beam when it crosses it (the bullet itself loses the beam's full power)
  SPIKE_DRAIN: 1.5,       // a spike takes its full bullet health off the beam (and, with no crowd discount, a spike wall stops a beam dead)
  WALL_DECAY: .55,       // a crowd of bullets (Ultra and other spray tanks): the 2nd bullet the beam crosses only takes this share of its health off the beam, the 3rd this squared, ... so a wall can slow a beam but not stop it forever
  PEN_MULT: 1.2,        // beam power vs bullets: Beam Power x this is what the beam has to burn through enemy bullets (see fireBeam)
  WIND_START: 1.8,      // seconds you must hold fire to charge up EVERY shot (even the first), with no upgrades
  WIND_MAX: 0.8,         // ...and with Charge Speed maxed
  CD_START: 1.5,        // seconds after a shot before the next charge-up can start
  CD_MAX: 0.8,           // ...and with Charge Speed maxed (so about one shot every 1.5 s at best)
  REGEN_BASE: .12,      // bar refilled per second (1 = whole bar), starting the moment it is drained: no waiting...
  REGEN_MAX: .30,       // ...and this fast with Charge Speed maxed
  BEAM_HALF: 1.25,      // half-width of the beam's hit area (thicker than before)
};

// Spikes (Spiker tanks): pointed spikes that are fired out FAST, spin, brake hard and then stay until you hit your limit (the oldest one goes first).
// All spikes use one fixed slide distance; DRAG controls how quickly they slow down, not how far they travel.
export const SPIKE = { LIMIT: 50, DRAG: 4.2, REACH: 11.5, DAMAGE_MULT: .5, SPIN: 40, SIZE: .72, MEGA_SIZE: 1.4 };

// Flame / Freezer heat bar (see recalc): a full bar is HEAT.SECONDS of nonstop fire, and Total Heat upgrades add PER_TOTAL seconds each.
export const HEAT = {
  SECONDS: 6, PER_TOTAL: .45,        // a fresh Flame / Freezer holds a lot of heat (6 s of fire); Total Heat upgrades add to it
  BREAK_LIMIT: 30,                   // the breath wipes out bullets up to this much bullet health per frame (x (1 + level/100))
  BREAK_COST: .003,                  // ...and every point of bullet health it breaks costs this share of the bar
  REGEN_BASE: .12, REGEN_PER: .03,   // bar refilled per second once you stop firing; each Charge Rate upgrade adds REGEN_PER
  RESUME: .25,                       // after running dry you must refill this much before you can fire again
};

// XP needed to go from level L to L+1. The sum for levels 1..299 is about 11.9 million.
export const xpNeed = (L) => Math.round(30 + 1.3125 * L * L);

// ---------------------------------------------------------------------------
// Tank classes. `lvl` = the level you need to become this class.
// barrels: [sideways offset, angle in degrees]. Multipliers apply on top of upgrades.
// recoil is a push (units/second) per volley: tiny for most, huge for shotguns.
// pen = starting bullet health multiplier (who wins when bullets clash). Inside a family, MORE BARRELS = MORE
//       bullet health (octo beats penta). Shotguns have the highest of all. Damage does NOT depend on pen.
// spread = random wobble for single-bullet guns; for pellet guns it is the half-angle of an even fan.
// ---------------------------------------------------------------------------
import { buildTree, DESIGNS } from './tree.js';
import { TANK_CONFIG } from './tanks-config.js';

function mk(name, barrels, lvl, nxt, desc, o = {}) {
  return Object.assign({
    name, barrels, lvl, nxt, desc, admin: false,
    bw: .68, bl: 1.75, alt: false, spread: 0, pellets: 1, reload: 1, dmg: 1, bspeed: 1,
    bsize: 1, pen: 1, hp: 1, speed: 1, body: 1, gamma: 0, recoil: .35, spikes: 0, size: 1, life: 2.2,
    rail: false, beamMult: 0, meleeResist: 1, beamWide: 1,     // rail = charge-and-fire beam tank; meleeResist = beam damage taken by melee tanks; beamWide = beam thickness
    heat: '',                                     // 'fire' | 'ice': a heat bar instead of ammo (Flame / Freezer tanks)
    spike: false, spikeVariant: 'spike', toss: 0, spikeMax: 0,           // spike tanks: shoot triangle spikes that STAY (toss = how far they slide out, spikeMax = how many you can have out)
    range: 0, cone: 0,                            // flame / freezer breath: how far it reaches and its half-angle (radians)
    beamPct: 0,                                   // railgun: share of the target's MAX health each beam also takes
    fx: 0, burn: 0,                               // fx: how bullets look (1 fire, 2 ice)  burn: seconds a hit sets the target on fire
    home: 0, slow: 0, frag: null,                  // home: bullets steer at enemies (rad/s)  slow: seconds their hits slow a tank  frag: { n, sub } bullets burst into fragments
    from: [], tags: [], fam: '',
  }, o);
}
const fan = (n, total) => Array.from({ length: n }, (_, i) => [0, -total / 2 + i * total / (n - 1)]);
const ring = (n) => Array.from({ length: n }, (_, i) => [0, i * 360 / n]);
const row = (n, gap) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * gap, 0]);

const TREE_CLASSES = buildTree(mk, { fan, ring, row });
export const CLASSES = {
  ...TREE_CLASSES,
  STORM: mk('STORM', [[0, 0]], 1, [], 'the ultimate admin',
    { bw: 1.5, bl: 1.35, pellets: 6, spread: .0085, reload: .14, dmg: .9, bspeed: 2.4, gamma: 10, bsize: 3.15, pen: 4.1, recoil: 32, life: 2.8, size: 1.2, hp: .75, admin: true }),
};
CLASSES.basic.nxt.push('STORM');            // staff only (hidden from everyone else)
// tanks-config.js holds the final numbers of every tank (edit them there); they replace whatever tree.js worked out for that tank
for (const [k, o] of Object.entries(TANK_CONFIG)) if (CLASSES[k]) Object.assign(CLASSES[k], o);
for (const [k, o] of Object.entries(DESIGNS)) if (CLASSES[k]) Object.assign(CLASSES[k], o);   // editor designs (tree.js) win
// tanks made with the editor's "Create new": a copy of another tank, offered next to it when evolving
for (const [k, o] of Object.entries(DESIGNS)) {
  const base = o.newTank && CLASSES[o.newTank.from];
  if (!base || CLASSES[k]) continue;
  const { mythic, secret, admin, ...copy } = base;
  CLASSES[k] = { ...copy, ...o, name: o.newTank.name, nxt: [] };
  let parents = Object.values(CLASSES).filter((c) => c.nxt && c.nxt.includes(o.newTank.from));
  if (!parents.length) { parents = [base]; CLASSES[k].lvl = base.lvl + 10; }
  for (const p of parents) p.nxt = [...p.nxt, k];
}
// every cannon has a type: 'tri' = spike shooter, anything else = normal bullet cannon. Spike tanks (Spiker, Ultraspiker...) are made of spike shooters.
for (const c of Object.values(CLASSES)) c.barrels = (c.barrels || []).map((b) => { const x = [...b]; if (!x[5]) x[5] = c.spike ? 'tri' : 'n'; return x; });
// The whole tree lives in tree.js. Energy-bar railgun notes: every shot costs part of the bar (1/2 with no upgrades, down to 1/3 at max
// Charge Speed) and fires a hitscan beam that pierces everything in a line. Beam range comes from Bullet Speed, Beam Power sets how well
// the beam punches through tanks with lots of Bullet Health (and how fast the bar refills). Glass cannon: very low health, and its beam
// only does a third of the damage to melee tanks (the ones with Body Damage).

export function hsv(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return (Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255);
}

// The bigger shapes are rarer and pay out far more XP.
export const SHAPE_SPECS = [
  { kind: 'square',   sides: 4, hp: 22,   xp: 45,    hsv: [48, .75, .95],  r: 1.0,  touch: 4 },
  { kind: 'triangle', sides: 3, hp: 48,   xp: 100,   hsv: [355, .65, .95], r: 1.15, touch: 10 },
  { kind: 'pentagon', sides: 5, hp: 170,  xp: 300,   hsv: [225, .60, .95], r: 1.9,  touch: 18 },
  { kind: 'hexagon',  sides: 6, hp: 800,  xp: 1400,  hsv: [150, .55, .90], r: 2.7,  touch: 30 },
  { kind: 'alpha',    sides: 7, hp: 4000, xp: 10000, hsv: [275, .50, .95], r: 4.2,  touch: 60 },
  // the jackpot: only spawns in the middle courtyard, glows yellow, and pays more XP than anything else
  { kind: 'omega',    sides: 8, hp: 15000, xp: 50000, hsv: [52, .92, 1],     r: 5.4,  touch: 100, glow: true },
];
// The FFA chest is a crate TWICE the size of the yellow omega cube (its full width is 2 x the omega's width, 2 x 2 x r).
// The server uses this for hitting it and for where it may spawn; main.js uses it to build the model.
const FOOD_DMG = .4, MELEE_FOOD = .04;   // share of a shape's touch damage taken: everyone, melee tanks
const MELEE_HIT = 1.5, BODY_HIT = .6;    // contact damage between tanks, per second of overlap
export const CHEST_SIZE = 2 * 2 * SHAPE_SPECS.find((sp) => sp.kind === 'omega').r;
export const CHEST_HP = 5 * SHAPE_SPECS.find((sp) => sp.kind === 'omega').hp;   // 5x the omega's health
export const BOT_NAMES = ['Axiom', 'Blitz', 'Cobalt', 'Dune', 'Echo', 'Flux', 'Gizmo', 'Havoc',
  'Ion', 'Jinx', 'Kilo', 'Lumen', 'Moxie', 'Nova', 'Orbit', 'Pixel'];
// { body, cap } - coloured body with a contrasting centre cap, like Roblox Tank Game
// Tanks that only players can evolve into. Normal bots skip them; an admin can still spawn a bot as one.
const BOT_BANNED = new Set(['super', 'hyper', 'ultraspiker']);
export const CLASS_KEYS = Object.keys(CLASSES);   // the network protocol sends classes as indexes into this list
export const PLAYER_STYLE = { body: [2, .86, .95], cap: [212, .68, .80] };
export const BOT_STYLES = [
  { body: [20, .55, .95], cap: [210, .80, .85] }, { body: [120, .50, .85], cap: [300, .60, .80] },
  { body: [280, .45, .95], cap: [50, .85, .95] }, { body: [350, .50, .95], cap: [180, .70, .80] },
  { body: [50, .60, .95], cap: [250, .70, .80] }, { body: [170, .50, .90], cap: [10, .80, .90] },
];

// ---------------------------------------------------------------------------
// Global state
// ---------------------------------------------------------------------------
export const G = {
  t: 0, auto: false, render: CFG.RENDER_DEFAULT,
  popups: [],            // { msg, expires }
  respawns: [],          // { when, kind: 'bot' | 'shape' | 'center' }
  slow: 99,
};
export const tanks = [];
export const humans = [];            // SERVER ONLY: the tanks of connected players (single player leaves this empty and uses `player`)
export const bullets = [];
export const loaded = new Set();   // shapes close enough to the player to be drawn
export const events = [];          // things that happened this frame (pops, shots, hits...). The renderer drains it.
export const walls = [];           // oriented rectangles { x, z, hw, hd, rot, c, s }
const grid = new Map();            // cell key -> ShapeData[]
const wallCells = new Map();       // cell key -> walls touching that cell
const deadShapes = [];
let shapeSeq = 0, bulletSeq = 0;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cellKey = (i, j) => i * 1024 + j;

function emit(e) { if (events.length < 400) events.push(e); }
// is (x, z) close enough to a human to matter? (on the server: any connected player, otherwise just you)
function nearPlayer(x, z, extra = 4) {
  const r = G.render + extra, r2 = r * r;
  if (humans.length) {
    for (const h of humans) { if (h.dead) continue; const dx = x - h.px, dz = z - h.pz; if (dx * dx + dz * dz < r2) return true; }
    return false;
  }
  const dx = x - player.px, dz = z - player.pz;
  return dx * dx + dz * dz < r2;
}

export function addPopup(msg) {
  G.popups.unshift({ msg, expires: G.t + 3 });
  G.popups.length = Math.min(G.popups.length, 2);
}
// a popup for one tank: shown directly in single player, sent to that player's client on the server
function popupFor(t, msg) {
  if (t === player) addPopup(msg);
  else if (t.isPlayer) emit({ t: 'popup', to: t.id, msg });
}

// ---------------------------------------------------------------------------
// Walls: oriented rectangles (so L, > and U shapes are just several of them).
// Tanks and shapes slide along them; bullets pop on them.
// ---------------------------------------------------------------------------
function addWallRect(x, z, hw, hd, rot) {
  const w = { x, z, hw, hd, rot, c: Math.cos(rot), s: Math.sin(rot) };
  walls.push(w);
  const ex = Math.abs(w.c) * hw + Math.abs(w.s) * hd + 7, ez = Math.abs(w.s) * hw + Math.abs(w.c) * hd + 7;
  const i0 = Math.floor((x - ex + ARENA) / CELL), i1 = Math.floor((x + ex + ARENA) / CELL);
  const j0 = Math.floor((z - ez + ARENA) / CELL), j1 = Math.floor((z + ez + ARENA) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = cellKey(i, j);
    let l = wallCells.get(k);
    if (!l) { l = []; wallCells.set(k, l); }
    l.push(w);
  }
}
// a wall along the segment (x1,z1)->(x2,z2); extA / extB lengthen the ends so corners join cleanly
function addSeg(x1, z1, x2, z2, thick, extA = 0, extB = 0) {
  let dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1) return;
  dx /= len; dz /= len;
  const a = -extA, b = len + extB, mid = (a + b) / 2;
  addWallRect(x1 + dx * mid, z1 + dz * mid, (b - a) / 2, thick / 2, Math.atan2(dz, dx));
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function genWalls() {
  const C = CFG.CENTER_HALF, T = 8, arm = 44;
  // four big L-shaped walls around the middle courtyard, leaving a gap in the middle of each side
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addSeg(sx * C, sz * C, sx * (C - arm), sz * C, T, T / 2, 0);
    addSeg(sx * C, sz * C, sx * C, sz * (C - arm), T, T / 2, 0);
  }
  // scattered rectangles, L shapes, > shapes and U shapes (same layout every time)
  const rnd = mulberry32(20240607);
  const placed = [{ x: 0, z: 0, r: C + 100 }];
  const lim = ARENA - 25;
  let made = 0;
  for (let tries = 0; tries < 1200 && made < 32; tries++) {
    const x = (rnd() * 2 - 1) * lim, z = (rnd() * 2 - 1) * lim, ph = rnd() * Math.PI * 2;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue;
    const kind = ['rect', 'L', 'chevron', 'U', 'rect', 'L', 'chevron'][Math.floor(rnd() * 7)];
    const T2 = 7 + rnd() * 2, segs = [];
    const dir = (a) => [Math.cos(a), Math.sin(a)];
    if (kind === 'rect') {
      const len = 40 + rnd() * 50, [dx, dz] = dir(ph);
      segs.push([x - dx * len / 2, z - dz * len / 2, x + dx * len / 2, z + dz * len / 2, 0, 0]);
    } else if (kind === 'L') {
      const a = 35 + rnd() * 35, b = 35 + rnd() * 35, [ax, az] = dir(ph), [bx, bz] = dir(ph + Math.PI / 2);
      segs.push([x, z, x + ax * a, z + az * a, T2 / 2, 0], [x, z, x + bx * b, z + bz * b, T2 / 2, 0]);
    } else if (kind === 'chevron') {            // a ">" : two arms meeting at a point
      const len = 30 + rnd() * 25, ang = .6 + rnd() * .35;
      for (const sg of [-1, 1]) { const [dx, dz] = dir(ph + Math.PI + sg * ang); segs.push([x, z, x + dx * len, z + dz * len, T2 / 2, 0]); }
    } else {                                    // a "U"
      const w = 36 + rnd() * 20, d = 24 + rnd() * 18, [ux, uz] = dir(ph), [vx, vz] = dir(ph + Math.PI / 2);
      const x1 = x - ux * w / 2, z1 = z - uz * w / 2, x2 = x + ux * w / 2, z2 = z + uz * w / 2;
      segs.push([x1, z1, x2, z2, T2 / 2, T2 / 2], [x1, z1, x1 + vx * d, z1 + vz * d, 0, 0], [x2, z2, x2 + vx * d, z2 + vz * d, 0, 0]);
    }
    if (segs.some((s) => Math.abs(s[0]) > lim || Math.abs(s[1]) > lim || Math.abs(s[2]) > lim || Math.abs(s[3]) > lim)) continue;
    for (const s of segs) addSeg(s[0], s[1], s[2], s[3], T2, s[4], s[5]);
    placed.push({ x, z, r: 80 });
    made++;
  }
}

function touchesWall(x, z, r) {
  const l = wallCells.get(cellKey(Math.floor((x + ARENA) / CELL), Math.floor((z + ARENA) / CELL)));
  if (!l) return false;
  for (const w of l) {
    const dx = x - w.x, dz = z - w.z;
    const lu = dx * w.c + dz * w.s, lv = -dx * w.s + dz * w.c;
    const ex = lu - clamp(lu, -w.hw, w.hw), ev = lv - clamp(lv, -w.hd, w.hd);
    if (ex * ex + ev * ev < r * r) return true;
  }
  return false;
}
// Push a circle out of any walls it overlaps. Result goes in `wres` (position + the last contact normal).
const wres = { x: 0, z: 0, nx: 0, nz: 0, hit: false };
function resolveCircle(x, z, r) {
  wres.x = x; wres.z = z; wres.hit = false; wres.nx = 0; wres.nz = 0;
  const l = wallCells.get(cellKey(Math.floor((x + ARENA) / CELL), Math.floor((z + ARENA) / CELL)));
  if (!l) return wres;
  for (let pass = 0; pass < 2; pass++) {
    let any = false;
    for (const w of l) {
      const dx = wres.x - w.x, dz = wres.z - w.z;
      const lu = dx * w.c + dz * w.s, lv = -dx * w.s + dz * w.c;
      const ex = lu - clamp(lu, -w.hw, w.hw), ev = lv - clamp(lv, -w.hd, w.hd);
      const d2 = ex * ex + ev * ev;
      if (d2 >= r * r) continue;
      let nu, nv, pen;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); nu = ex / d; nv = ev / d; pen = r - d; }
      else {                                       // centre is inside the wall: leave through the nearest face
        const pu = w.hw - Math.abs(lu), pv = w.hd - Math.abs(lv);
        if (pu < pv) { nu = lu < 0 ? -1 : 1; nv = 0; pen = pu + r; } else { nu = 0; nv = lv < 0 ? -1 : 1; pen = pv + r; }
      }
      const nx = nu * w.c - nv * w.s, nz = nu * w.s + nv * w.c;
      wres.x += nx * pen; wres.z += nz * pen; wres.nx = nx; wres.nz = nz;
      wres.hit = true; any = true;
    }
    if (!any) break;
  }
  return wres;
}
// a random spot (inside the given box) that is not inside a wall
export function freePos(cx, cz, rx, rz, pad) {
  for (let i = 0; i < 60; i++) {
    const x = cx + rand(-rx, rx), z = cz + rand(-rz, rz);
    if (Math.abs(x) < ARENA - 8 && Math.abs(z) < ARENA - 8 && !touchesWall(x, z, pad)) return { x, z };
  }
  return { x: clamp(cx, -ARENA + 10, ARENA - 10), z: clamp(cz, -ARENA + 10, ARENA - 10) };
}

// ---------------------------------------------------------------------------
// Shapes: plain data in a chunk grid. The renderer only draws the `loaded` ones.
// ---------------------------------------------------------------------------
function gridAdd(s) {
  s.ci = Math.floor((s.x + ARENA) / CELL);
  s.cj = Math.floor((s.z + ARENA) / CELL);
  const k = cellKey(s.ci, s.cj);
  let l = grid.get(k);
  if (!l) { l = []; grid.set(k, l); }
  l.push(s);
}
function gridRemove(s) {
  const l = grid.get(cellKey(s.ci, s.cj));
  if (l) { const i = l.indexOf(s); if (i >= 0) l.splice(i, 1); }
}
function gridMoveIfNeeded(s) {
  const ci = Math.floor((s.x + ARENA) / CELL), cj = Math.floor((s.z + ARENA) / CELL);
  if (ci !== s.ci || cj !== s.cj) { gridRemove(s); gridAdd(s); }
}
// All shapes whose cell touches the square of half-size m around (x, z). Fills and returns `out`.
function shapesNear(x, z, m, out) {
  out.length = 0;
  const i0 = Math.floor((x - m + ARENA) / CELL), i1 = Math.floor((x + m + ARENA) / CELL);
  const j0 = Math.floor((z - m + ARENA) / CELL), j1 = Math.floor((z + m + ARENA) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const l = grid.get(cellKey(i, j));
    if (l) for (let n = 0; n < l.length; n++) out.push(l[n]);
  }
  return out;
}
const nearBot = [], nearTank = [], nearBullet = [], nearSpawn = [];

function pickWeighted(w) {
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { if ((r -= w[i]) <= 0) return i; }
  return 0;
}
function chooseSpec(x, z) {
  const d = Math.hypot(x, z);
  // weights: square, triangle, pentagon, hexagon, alpha
  return pickWeighted(d < ARENA * .3 ? [40, 28, 22, 9, 1] : d < ARENA * .6 ? [60, 28, 9, 3, 0] : [68, 26, 6, 0, 0]);
}
const CENTER_WEIGHTS = [8, 12, 34, 26, 8, 12];       // the courtyard is full of the good stuff (the last one is the yellow omega)

// center = true: a high-value shape inside the middle courtyard
function newShape(center = false) {
  const C = CFG.CENTER_HALF - 10;
  let x = 0, z = 0, k = 0, sp = SHAPE_SPECS[0];
  for (let tries = 0; tries < 40; tries++) {
    if (center) { x = rand(-C, C); z = rand(-C, C); k = pickWeighted(CENTER_WEIGHTS); }
    else { x = rand(-ARENA + 6, ARENA - 6); z = rand(-ARENA + 6, ARENA - 6); k = chooseSpec(x, z); }
    sp = SHAPE_SPECS[k];
    if (touchesWall(x, z, sp.r + 1.5)) continue;
    if (center) {                                      // don't stack the big ones on top of each other
      let clear = true;
      for (const o of shapesNear(x, z, sp.r + MAX_SHAPE_R + 2, nearSpawn)) {
        if (!o.dead && Math.hypot(o.x - x, o.z - z) < sp.r + o.radius + 1.5) { clear = false; break; }
      }
      if (!clear) continue;
    }
    break;
  }
  const a = rand(0, Math.PI * 2), v = rand(.3, 1.2);
  const s = {
    id: ++shapeSeq, k, kind: sp.kind, hp: sp.hp, maxHp: sp.hp, xpVal: sp.xp, touch: sp.touch, radius: sp.r * .95,
    x, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, spin: rand(-.7, .7), rot: rand(0, 6.28),
    dead: false, loaded: false, center, ci: 0, cj: 0,
  };
  gridAdd(s);
  return s;
}

function hurtShape(s, amt, attacker) {
  if (s.dead) return;
  s.hp -= amt;
  if (s.hp <= 0) {
    s.dead = true;
    deadShapes.push(s);
    if (nearPlayer(s.x, s.z)) emit({ t: 'shapePop', k: s.k, x: s.x, z: s.z, rot: s.rot });
    if (attacker && !attacker.dead) {
      attacker.gainXp(s.xpVal, s.kind[0].toUpperCase() + s.kind.slice(1));
      if (attacker.isPlayer && !G.noShards) attacker.shards += shardsForShape(s.k);
    }
  }
}
function fixShapeAgainstWalls(s) {
  const wr = resolveCircle(s.x, s.z, s.radius);
  if (!wr.hit) return;
  s.x = wr.x; s.z = wr.z;
  const vn = s.vx * wr.nx + s.vz * wr.nz;
  if (vn < 0) { s.vx -= 1.8 * vn * wr.nx; s.vz -= 1.8 * vn * wr.nz; }
  gridMoveIfNeeded(s);
}

// ---------------------------------------------------------------------------
// Tanks
// ---------------------------------------------------------------------------
let tankSeq = 0;
export class Tank {
  constructor(x, z, style, label, isPlayer = false) {
    this.id = ++tankSeq;                  // unique, so the admin panel can pick a specific tank
    this.charge = 0; this.railHold = false; this.beamLen = 0; this.barInit = false; this.railReady = false; this.wind = 0; this.overheated = false; this.heat = ''; this.heatHold = false;     // railgun state (charge = energy bar, 0..1)
    this.px = x; this.pz = z;
    this.style = style; this.label = label; this.isPlayer = isPlayer;
    this.shown = true;
    this.bulletHex = hsv(style.body[0], Math.min(1, style.body[1] + .25), style.body[2] * .95);
    this.bodyHex = hsv(style.body[0], style.body[1], style.body[2]);
    this.target = null; this.wander = null; this.think = 0;
    this.threat = null; this.threatT = 0;                    // whoever last hit this bot: it fights back for a few seconds
    this.strafe = Math.random() < .5 ? -1 : 1;
    this.lx = x; this.lz = z; this.stuckT = .7; this.stuck = 0;       // bots use these to get unstuck from walls
    this.fixedClass = false; this.admin = false;                       // admin-spawned bots keep the class they were given
    this.combatUntil = -1;
    // per-tank permissions (set by main.js in single player, by the server online)
    this.god = false; this.bypass = false; this.bypassCap = 100; this.staffTanks = false; this.verified = false;
    this.slowT = 0;                                    // slowed until this time (G.t)
    this.burnT = 0; this.burnDps = 0; this.burnSrc = null;   // on fire until burnT
    this.shards = 0;                                   // currency: kept through death and resets
    this.caps = { health: MAX_UPG, damage: MAX_UPG, bspeed: MAX_UPG, reload: MAX_UPG, move: MAX_UPG, bhealth: MAX_UPG };   // per-stat upgrade cap (raised with shards)
    this.inp = null;                                   // server: this player's latest input
    this.initStats();
  }
  initStats() {
    this.cls = 'basic'; this.clsVer = 0; this.bi = 0;
    this.level = 1; this.xp = 0; this.totalXp = 0; this.points = 0; this.pointsTotal = 0; this.kills = 0;
    this.upg = { health: 0, damage: 0, bspeed: 0, reload: 0, move: 0, bhealth: 0 };
    this.vx = 0; this.vz = 0; this.aim = 0; this.cool = 0; this.lastHit = -99; this.combatUntil = -1;
    this.dead = false; this.killedBy = ''; this.slowT = 0; this.burnT = 0; this.burnDps = 0; this.burnSrc = null; this.shieldUntil = 0;
    this.recalc();
    this.hp = this.maxHp;
  }
  recalc() {
    const ru = this.upg, c = CLASSES[this.cls], lv = this.level;
    const u = { health: statEff(ru.health), damage: statEff(ru.damage), bspeed: statEff(ru.bspeed), reload: statEff(ru.reload), move: statEff(ru.move), bhealth: statEff(ru.bhealth) };   // global nerf + slow scaling past 12
    this.sizeF = (1 + 1.2 * (1 - Math.exp(-(Math.min(lv, 60) - 1) / 70))) * c.size;      // grows, then levels off
    this.radius = 1.15 * this.sizeF;
    this.maxHp = HP.BASE * (1 + HP.MAX_BONUS * u.health / statEff(ABS_MAX_UPG)) * c.hp;   // 200 at 0 Health, ~700 at 19; only the Health stat and the class decide this: levels do NOT add health
    // Bullet health drives BOTH clashes and damage: a bullet deals (its current health) x dmgPerBh.
    // Upgrading Bullet Health therefore multiplies damage; the Damage stat and levels only scale it gently.
    const bhFactor = (6 + 3 * (c.heat ? 0 : u.bhealth)) / 6;      // (heat tanks spend that stat on Total Heat instead)
    this.bh = 6 * c.pen * bhFactor;
    this.dmgPerBh = (5 + .8 * u.damage) * c.dmg / (6 * c.pen) * (c.spike ? SPIKE.DAMAGE_MULT : 1);
    this.bspeed = (24 + 3 * u.bspeed) * c.bspeed;
    this.reload = Math.max(.045, .55 * Math.pow(.88, u.reload) * c.reload);
    this.speed = Math.max(8, 13.5 + .9 * u.move) * c.speed;       // levels do NOT slow you down
    // A tank with more than one cannon type (normal / spike / square) gives each type its own stats: the tank's own, plus anything in its `cannons` config.
    const types = [...new Set(c.barrels.map((b) => b[5] || 'n'))];
    this.mixed = types.length > 1 && !c.rail && !c.heat ? types : null;
    this.ts = {};
    if (!this.mixed) this.coolT = null;
    else for (const type of types) {
      const cfg = { ...c, ...(c.cannons && c.cannons[type]) }, shape = type === 'tri' || type === 'sq';
      this.ts[type] = { cfg, typed: true, bspeed: (24 + 3 * u.bspeed) * cfg.bspeed, bh: 6 * cfg.pen * bhFactor,
        dmgPerBh: (5 + .8 * u.damage) * cfg.dmg / (6 * cfg.pen) * (shape ? SPIKE.DAMAGE_MULT : 1), reload: Math.max(.045, .55 * Math.pow(.88, u.reload) * cfg.reload) };
    }
    // Melee tanks (no barrels): the Damage stat becomes Body Damage and the Bullet Health stat becomes Health Regen.
    this.melee = c.barrels.length === 0;
    this.bodyDmg = 10 * c.body * (this.melee ? (1 + .16 * u.damage) : 1);
    const rg = this.melee ? u.bhealth : 0;                         // regen points (only melee tanks can spend them)
    this.regen = Math.min(.4, .01 + .008 * rg);                    // share of max health healed per second (was a flat 3%)
    this.regenDelay = Math.max(1.5, 6 - .25 * rg);                 // seconds without damage before healing starts (was 5)
    this.rail = !!c.rail;
    this.heat = c.heat || '';
    this.kind = this.melee ? 'melee' : this.rail ? 'rail' : c.spike ? 'spiker' : this.heat === 'fire' ? 'flame' : this.heat === 'ice' ? 'freezer' : 'gun';
    this.heatBreak = HEAT.BREAK_LIMIT * (1 + c.lvl / 100);  // decides how the upgrade rows are named
    // Flame / Freezer: the bar is how long you can fire. Total Heat (Cold) = seconds of nonstop fire from a full bar; Charge Rate = fire rate AND how fast the bar refills.
    this.breathRange = (c.range || 0) * (1 + .06 * u.bspeed);                       // Flame Range / Freeze Range upgrades
    this.heatSeconds = (HEAT.SECONDS + HEAT.PER_TOTAL * u.bhealth) * (c.heatMult || 1);
    this.heatRegen = HEAT.REGEN_BASE + HEAT.REGEN_PER * u.reload;
    // Railgun: Charge Speed (reload stat) = cheaper shots, a shorter charge-up, a shorter wait between shots, and a faster-refilling bar.
    const cs = Math.min(1, u.reload / MAX_UPG);
    this.railCost = RAIL.COST_START + (RAIL.COST_MAX - RAIL.COST_START) * cs;       // share of the bar per shot (1/2 -> 1/3)
    this.railWind = RAIL.WIND_START + (RAIL.WIND_MAX - RAIL.WIND_START) * cs;       // seconds of holding fire before the beam goes (1.0 -> 0.7)
    this.railCooldown = RAIL.CD_START + (RAIL.CD_MAX - RAIL.CD_START) * cs;         // seconds after a shot before the next charge-up (1.5 -> 0.8)
    this.railRegen = RAIL.REGEN_BASE + (RAIL.REGEN_MAX - RAIL.REGEN_BASE) * cs;     // bar refilled per second, always, from the moment it is drained
    this.beamPower = 6 * bhFactor;                                                  // compared with the target's bullet health to punch through
    this.beamRange = Math.min(900, this.bspeed * 3);               // bullet speed = beam range
    if (!this.rail) { this.railHold = false; this.beamLen = 0; this.railReady = false; this.wind = 0; }
    if (!this.rail && !this.heat) { this.charge = 0; this.barInit = false; this.overheated = false; }
    else if (!this.barInit) { this.barInit = true; this.charge = 1; }          // a fresh railgun / flamethrower starts with a full bar
    if (this.hp > this.maxHp) this.hp = this.maxHp;                            // never more health than the max
    this.barrels = c.barrels;
    this.muzzleLen = .35 + c.bl;
  }
  need() { return xpNeed(this.level); }
  // every evolution this tank can see (admin-only tanks like STORM are hidden unless this tank has staffTanks)
  evolveChoices() {
    const requiredItem = { super: 'super', ultraspiker: 'ultraspiker', tripleRailgun: 'tripleRailgun' };
    return CLASSES[this.cls].nxt.filter((n) => {
      if ((CLASSES[n].admin || CLASSES[n].locked) && !(this.isPlayer && this.staffTanks)) return false;
      const item = requiredItem[n];
      return !item || (Number(this.inventory && this.inventory[item]) || 0) > 0;
    });   // staff-only and quest-locked tanks can't be evolved into
  }
  evolveOptions() {
    return this.evolveChoices().filter((n) => CLASSES[n].lvl <= this.level);
  }
  canEvolve() { return this.evolveOptions().length > 0; }
  nextEvolveLevel() {
    const l = this.evolveChoices().map((n) => CLASSES[n].lvl);
    return l.length ? Math.min(...l) : null;
  }
  evolve(cls) {
    const requiredItem = { super: 'super', ultraspiker: 'ultraspiker', tripleRailgun: 'tripleRailgun' }[cls];
    // These are permanent unlocks: owning one allows this evolution forever. Never consume it.
    if (requiredItem && (!this.inventory || !(this.inventory[requiredItem] > 0))) return false;
    const ratio = this.hp / this.maxHp;
    this.cls = cls; this.clsVer++;
    this.recalc();
    this.hp = this.maxHp * Math.min(1, Math.max(ratio, .6));
    if (this.isPlayer) emit({ t: 'evolve', to: this.id });
    return true;
  }
  combatLeft() { return Math.max(0, this.combatUntil - G.t); }
  canReset() { return !this.dead && this.combatLeft() <= 0; }
  // Reset: keep your level, get ALL upgrade points back unspent, and go back to the basic tank.
  resetBuild() {
    if (!this.canReset()) return false;
    this.cls = 'basic'; this.clsVer++; this.bi = 0;
    this.upg = { health: 0, damage: 0, bspeed: 0, reload: 0, move: 0, bhealth: 0 };
    this.points = this.pointsTotal;
    this.recalc();
    this.hp = Math.min(this.maxHp, Math.max(this.hp, this.maxHp * .6));
    if (this.isPlayer) emit({ t: 'reset', to: this.id });
    return true;
  }
  gainXp(amt, reason = '') {
    this.xp += amt; this.totalXp += amt;
    while (this.level < CFG.MAX_LEVEL && this.xp >= this.need()) {
      this.xp -= this.need(); this.level++;
      if (this.level <= CFG.POINT_LEVELS) { this.points++; this.pointsTotal++; }
      this.recalc();
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .25);
      if (this.isPlayer) { popupFor(this, `LEVEL UP!  Level ${this.level}`); emit({ t: 'levelUp', to: this.id }); }
      else if (this.fixedStats) this.points = 0;                       // admin-built bot: its upgrades are exactly what the panel asked for
      else {
        while (this.points > 0) {
          const open = UPGRADES.filter((k) => this.upg[k] < MAX_UPG);
          if (!open.length) { this.points = 0; break; }
          this.upgrade(pick(open));
        }
      }
    }
    if (!this.isPlayer && !this.fixedClass) {                          // bots never evolve into the player-only tanks (admin-spawned bots can still be given one)
      for (;;) {
        const opts = this.evolveOptions().filter((n) => !BOT_BANNED.has(n));
        if (!opts.length) break;
        this.evolve(pick(opts));
      }
    }
  }
  upgrade(key) {
    const cap = this.bypass ? this.bypassCap : this.caps[key];            // admin can lift the cap; everyone else needs shards to go past 12
    if (this.points > 0 && this.upg[key] < cap) {
      this.upg[key]++; this.points--;
      this.recalc();
      if (key === 'health') this.hp += 18;
      return true;
    }
    return false;
  }
  // put every point you have into one stat, up to its cap (what is unlocked for you) or until you run out of points
  maxUpgrade(key) {
    let n = 0;
    while (this.upgrade(key)) n++;
    return n;
  }
  // spend shards to raise one stat's cap by 1 (12 -> 19)
  buyCap(key) {
    if (this.dead || !(key in this.caps)) return false;
    const cost = capCost(this.caps[key]);
    if (!cost || this.shards < cost) return false;
    this.shards -= cost; this.caps[key]++;
    return true;
  }
  // keep at most spikeMax spikes out: the oldest ones disappear first
  trackSpike(c, nb) {
    const list = this.spikeList || (this.spikeList = []);
    list.push(nb);
    const max = c.spikeMax || SPIKE.LIMIT;
    if (list.length > max) {
      const live = list.filter((s) => !s.dead);
      while (live.length > max) live.shift().dead = true;
      this.spikeList = live;
    }
  }
  shoot() {
    if (CLASSES[this.cls].rail) { if (!this.dead && this.cool <= 0) this.railHold = true; return; }   // railgun: holding fire charges (railTick)
    if (this.heat) {                                                   // Flame / Freezer: needs heat in the bar; run dry and you must let it refill a bit
      if (this.dead) return;
      if (this.overheated || this.charge <= 0) { this.overheated = true; return; }
      this.heatHold = true;                                            // holding fire = breathing flame / frost (see heatTick): no bullets at all
      return;
    }
    if (this.mixed) {                                                  // different cannon types, each with its own reload and stats
      if (this.dead || !this.barrels.length) return;
      const cd = this.coolT || (this.coolT = {});
      for (const type of this.mixed) {
        if ((cd[type] || 0) > 0) continue;
        const st = this.ts[type];
        cd[type] = st.reload;
        const list = this.barrels.filter((b) => b[5] === type);
        if (CLASSES[this.cls].alt) { cd[type] = st.reload * ALT_CYCLE; this.altSequence(st.cfg, st, list, cd[type]); }
        else this.volley(st.cfg, st, list);
      }
      return;
    }
    if (this.cool > 0 || this.dead || !this.barrels.length) return;
    const c = CLASSES[this.cls];
    this.cool = this.reload;
    if (c.wave) {                                                      // Super: queue a wave of arcs (waveTick fires them one after another)
      const q = this.waveQ || (this.waveQ = []);
      for (let k = 0; k < c.wave.arcs; k++) q.push({ aim: this.aim, k, wait: k * c.wave.gap });
      return;
    }
    if (c.alt) {                                                       // barrels fire one after another, spread over a slightly longer cycle than a normal volley
      this.cool = this.reload * ALT_CYCLE;
      this.altSequence(c, this, this.barrels, this.cool);
      return;
    }
    const fired = this.barrels;
    this.volley(c, this, fired);
  }

  // alt tanks: the first barrel fires now, the rest follow evenly until the cycle ends
  altSequence(c, st, list, cycle) {
    if (!list.length) return;
    const gap = cycle / list.length, q = this.altQ || (this.altQ = []);
    this.volley(c, st, [list[0]]);
    for (let k = 1; k < list.length; k++) q.push({ wait: k * gap, c, st, b: list[k] });
  }

  // one volley from some of the barrels. c = the stats for these barrels, st = bullet speed / health / damage / reload for them
  volley(c, st, fired) {
    const sf = this.sizeF, size = (.55 * sf + .25) * c.bsize, len = this.muzzleLen * sf;
    const recoil = c.recoil * (this.isPlayer ? 1 : .35);
    for (const [off, ang, , , fwd = 0, type] of fired) {
      const sq = type === 'sq', spiky = type === 'tri' || sq;   // each cannon decides: spike shooter / square shooter = slow-stopping shapes, normal cannon = bullet
      const base = this.aim + ang * Math.PI / 180;
      const sb = Math.sin(base), cb = Math.cos(base);
      const reach0 = len + fwd * sf, mx = this.px + sb * reach0 + cb * off * sf, mz = this.pz + cb * reach0 - sb * off * sf;
      for (let n = 0; n < c.pellets; n++) {
        if (bullets.length >= CFG.MAX_BULLETS) break;
        // Every spike uses the same fixed travel distance, regardless of tank or Bullet Speed upgrades.
        const reach = SPIKE.REACH;
        // One size value per spike variant drives both its rendered size and collision radius.
        const spikeScale = spiky ? (c.spikeVariant === 'mega' ? SPIKE.MEGA_SIZE : SPIKE.SIZE) * sf : size;
        const bsz = spiky ? spikeScale * (sq ? 1.4 : 1) : size;       // squares are physically bigger
        let a, sp = spiky ? reach * SPIKE.DRAG : st.bspeed;
        if (c.pellets > 1) {                       // shotgun: an even fan centred on the barrel, only a hair of jitter
          a = base + (n / (c.pellets - 1) * 2 - 1) * c.spread + rand(-.015, .015);
          if (!spiky) sp *= rand(.95, 1.05);
        } else a = base + rand(-c.spread, c.spread);
        const nb = {
          id: ++bulletSeq, owner: this, x: mx, y: .6 * sf, z: mz, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp,
          bh: st.bh * (sq ? 1.5 : 1), dpb: st.dmgPerBh * (spiky && !c.spike && !st.typed ? SPIKE.DAMAGE_MULT : 1), size: bsz, r: bsz / 2, life: spiky ? Infinity : c.life,
          // Gamma grows the hit radius over time. It changes area only, never bullet damage.
          gamma: c.gamma, gammaMaxR: c.gamma > 0 ? 39 : bsz / 2,
          gammaGrow: c.gamma > 0 ? (c.gamma * 6 / c.bspeed) : 0,
          gammaStartR: bsz / 2, gammaElapsed: 0,
          gammaDuration: c.gamma > 0 ? Math.max(0, (54 - size / 2) / Math.max(c.gamma * 6 / c.bspeed, .0001)) : 0,
          dead: false, hex: this.bulletHex, i: 0, home: c.home, slow: c.slow, frag: c.frag, fx: sq ? 4 : spiky ? 3 : c.fx, burn: c.burn, life0: spiky ? 0 : c.life,
          spike: !!spiky, drag: SPIKE.DRAG, rot: spiky ? rand(0, Math.PI * 2) : a, age: 0, vs: c.bvis || 1,
        };
        bullets.push(nb);
        if (nb.spike) this.trackSpike(c, nb);
      }
      this.vx -= sb * recoil; this.vz -= cb * recoil;
    }
    if (this.isPlayer || nearPlayer(this.px, this.pz)) {
      emit({ t: 'shot', x: this.px, z: this.pz, src: this.id, heavy: c.pellets > 1, rapid: st.reload < .14 });
    }
  }
}

function hurtTank(t, amt, attacker, rawAmt = 0) {          // amt is scaled by HP.DMG_MULT; rawAmt (a share of max health) is not
  if (t.dead) return;
  // Spawn protection is mutual: protected tanks cannot hurt other tanks, and cannot be hurt.
  if (t.shieldUntil > G.t || (attacker && attacker.shieldUntil > G.t)) return false;
  // Fighting another tank starts a human's reset cooldown only when damage can actually happen.
  if (attacker && attacker !== t) {
    if (!t.isPlayer && attacker.px !== undefined && !attacker.dead) { t.threat = attacker; t.threatT = G.t + 6; }   // bots remember who hit them
    if (t.isPlayer) t.combatUntil = G.t + CFG.COMBAT_TIME;
    if (attacker.isPlayer) attacker.combatUntil = G.t + CFG.COMBAT_TIME;
  }
  if (t.god) return false;
  t.hp -= amt * HP.DMG_MULT + rawAmt; t.lastHit = G.t;
  if (t.hp <= 0) killTank(t, attacker);
  return true;
}

export function killTank(t, killer) {
  if (t.dead) return;
  t.dead = true;
  if (t.altQ) t.altQ.length = 0;
  if (t.spikeList) { for (const s of t.spikeList) s.dead = true; t.spikeList = []; }
  t.killedBy = killer ? killer.label : 'a shape';
  if (t.isPlayer || nearPlayer(t.px, t.pz)) emit({ t: 'tankPop', x: t.px, z: t.pz, r: t.radius, hex: t.bodyHex, src: t.id });
  if (killer && !killer.dead) {
    killer.gainXp(25 + t.totalXp * .5);
    killer.kills++;
    if (killer.isPlayer && G.noShards) popupFor(killer, `KILL! ${t.label}`);
    else if (killer.isPlayer) { const sh = shardsForTank(t.level); killer.shards += sh; popupFor(killer, `KILL! ${t.label}  +${sh} shard${sh === 1 ? '' : 's'}`); }
  }
  const i = tanks.indexOf(t);
  if (i >= 0) tanks.splice(i, 1);
  if (!t.isPlayer && !t.admin) G.respawns.push({ when: G.t + 5, kind: 'bot' });
}

function spawnBot(x, z) {
  if (x === undefined) { const p = freePos(0, 0, ARENA - 6, ARENA - 6, 6); x = p.x; z = p.z; }
  const b = new Tank(x, z, pick(BOT_STYLES), pick(BOT_NAMES));
  const r = Math.random();                                  // most bots are low level, a few are veterans
  b.gainXp(r < .6 ? rand(0, 1500) : r < .9 ? rand(1500, 20000) : rand(20000, 150000));
  tanks.push(b);
  return b;
}

export const player = new Tank(0, 0, PLAYER_STYLE, 'You', true);
player.dead = true;               // alive only after the player presses Play

export function spawnPlayer(name) {
  player.initStats();
  if (name) player.label = name;
  const p = freePos(0, 0, 150, 150, 6);
  player.px = p.x; player.pz = p.z;
  player.shieldUntil = G.t + 20;
  player.shown = true;
  if (!tanks.includes(player)) tanks.push(player);
  G.slow = 99;
}

// ---- server-side players ----
export function createHuman(name, style) {
  const t = new Tank(0, 0, style, name, true);
  t.dead = true;
  t.inp = { moveX: 0, moveZ: 0, aim: null, spin: false, shooting: false };
  humans.push(t);
  return t;
}
export function spawnHuman(t) {                       // first spawn and every respawn
  t.initStats();
  const p = freePos(0, 0, 150, 150, 6);
  t.px = p.x; t.pz = p.z; t.shieldUntil = G.t + 20; t.shown = true;
  t.inp.moveX = t.inp.moveZ = 0; t.inp.shooting = false; t.inp.spin = false;
  if (!tanks.includes(t)) tanks.push(t);
  G.slow = 99;
}
export function removeHuman(t) {
  const i = humans.indexOf(t); if (i >= 0) humans.splice(i, 1);
  const j = tanks.indexOf(t); if (j >= 0) tanks.splice(j, 1);
  t.dead = true;
  if (t.spikeList) { for (const s of t.spikeList) s.dead = true; t.spikeList = []; }
}
export const NO_INPUT = { moveX: 0, moveZ: 0, aim: null, spin: false, shooting: false };

// ---- world reset (the client swaps between its own offline world and a server's world) ----
export function clearWorld() {
  tanks.length = 0; bullets.length = 0; loaded.clear(); grid.clear(); wallCells.clear(); walls.length = 0;
  deadShapes.length = 0; events.length = 0; humans.length = 0; G.respawns = []; G.popups = [];
  player.dead = true;
}
export const exportWalls = () => walls.map((w) => [w.x, w.z, w.hw, w.hd, w.rot]);
export function setWalls(list) { for (const w of list) addWallRect(w[0], w[1], w[2], w[3], w[4]); }
// a client that mirrors a server only needs time to pass (popups, hit flashes); the server does the simulating
export function clientTick(dt) { G.t += dt; G.popups = G.popups.filter((p) => p.expires > G.t); }

export function initWorld() {
  genWalls();
  if (TESTING_MODE) return; // Testing arena starts empty; add only the bots being compared.
  for (let i = 0; i < CFG.NUM_BOTS; i++) {
    if (i < 3) { const a = rand(0, 6.28), d = rand(50, 90), p = freePos(Math.cos(a) * d, Math.sin(a) * d, 6, 6, 6); spawnBot(p.x, p.z); }
    else spawnBot();
  }
  for (let i = 0; i < CFG.NUM_SHAPES; i++) newShape(false);
  for (let i = 0; i < CFG.CENTER_SHAPES; i++) newShape(true);
}

export function setRender(n) {
  G.render = clamp(Math.round(n) || CFG.RENDER_DEFAULT, CFG.RENDER_MIN, CFG.RENDER_MAX);
  G.slow = 99;
}

// ---------------------------------------------------------------------------
// Admin tools (open to everyone for now - add an account check here later)
// ---------------------------------------------------------------------------
// Who an admin action applies to: 'self', 'bots' (every non-player tank) or a tank id. Today the other tanks are bots;
// when multiplayer exists, other players' tanks will simply show up here too.
function adminResolve(target, self = player) {
  if (target === 'bots') return tanks.filter((t) => !t.isPlayer && !t.dead);
  if (!target || target === 'self') return self.dead ? [] : [self];
  const t = tanks.find((x) => String(x.id) === String(target) && !x.dead);
  return t ? [t] : [];
}
export function adminTargets(self = player) {
  return tanks.filter((t) => t !== self && !t.dead).map((t) => ({ id: t.id, label: t.label, level: t.level, cls: t.cls, human: t.isPlayer }));
}
export function adminInfo(target, self = player) {
  const list = adminResolve(target, self);
  if (!list.length) return target === 'self' || !target ? 'You are not alive.' : 'Not found (it may have died).';
  if (target === 'bots') return `${list.length} bot${list.length === 1 ? '' : 's'}`;
  return `Lv ${list[0].level} · ${CLASSES[list[0].cls].name}`;
}
export function adminGiveXp(n, target = 'self', self = player) {
  n = Number(n);
  if (!(n > 0)) return false;
  const list = adminResolve(target, self);
  for (const t of list) t.gainXp(Math.min(n, 1e10), 'Admin');
  return list.length > 0;
}
// raise the target(s) by n levels (stops at the max level). Bots spend their points and evolve on their own.
export function adminGiveLevels(n, target = 'self', self = player) {
  n = Math.min(1000, Math.floor(Number(n)));
  if (!(n > 0)) return false;
  let changed = 0;
  for (const t of adminResolve(target, self)) {
    let need = -t.xp;
    for (let k = 0; k < n && t.level + k < CFG.MAX_LEVEL; k++) need += xpNeed(t.level + k);
    if (need > 0) { t.gainXp(need, 'Admin'); changed++; }
  }
  return changed > 0;
}
export function adminGivePoints(n, self = player) {
  n = Math.floor(Number(n));
  if (!(n > 0) || self.dead) return false;
  self.points += Math.min(n, 100000); self.pointsTotal += Math.min(n, 100000);
  return true;
}
// spawn `count` bots near the player with `xp` XP; cls = a class key, or 'random' for normal bot behaviour
// stats (optional): { health, damage, bspeed, reload, move, bhealth }. Fill in any of them and the bot gets exactly those upgrade
// levels (blank ones count as 0) instead of spending its points at random. Capped at MAX_UPG, or at the admin's bypass cap.
export function adminSpawnBots(count, xp, cls, self = player, stats = null) {
  count = clamp(Math.floor(Number(count)) || 1, 1, 30);
  xp = clamp(Number(xp) || 0, 0, 1e10);
  const cap = self.bypass ? self.bypassCap : MAX_UPG;
  let want = null;
  if (stats && typeof stats === 'object') {
    for (const k of UPGRADES) {
      const raw = stats[k], v = raw === '' || raw === null || raw === undefined ? NaN : Number(raw);
      if (Number.isFinite(v)) { want = want || {}; want[k] = clamp(Math.floor(v), 0, cap); }
    }
    if (want) for (const k of UPGRADES) if (want[k] === undefined) want[k] = 0;
  }
  let made = 0;
  for (let i = 0; i < count && tanks.length < CFG.MAX_BOTS; i++) {
    const a = rand(0, Math.PI * 2), d = rand(35, 80);
    const p = freePos(self.px + Math.cos(a) * d, self.pz + Math.sin(a) * d, 8, 8, 6);
    const b = new Tank(p.x, p.z, pick(BOT_STYLES), pick(BOT_NAMES));
    b.admin = true;                                         // admin bots don't respawn when killed
    if (cls && cls !== 'random' && CLASSES[cls]) b.fixedClass = true;
    b.gainXp(xp);
    if (b.fixedClass) { b.cls = cls; b.clsVer++; b.recalc(); b.hp = b.maxHp; }
    if (want) { b.fixedStats = true; b.upg = { ...want }; b.points = 0; b.recalc(); b.hp = b.maxHp; }
    tanks.push(b);
    made++;
  }
  return made;
}
export function adminClearBots() {
  let n = 0;
  for (const t of tanks.slice()) if (t.admin) { t.dead = true; tanks.splice(tanks.indexOf(t), 1); n++; }
  return n;
}

// ---------------------------------------------------------------------------
// Bot AI
// ---------------------------------------------------------------------------
// is the straight line between two points free of walls? (bots use this so they don't shoot through walls)
function lineClear(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, n = Math.ceil(Math.hypot(dx, dz) / 3);
  for (let i = 1; i < n; i++) if (touchesWall(x1 + dx * i / n, z1 + dz * i / n, .6)) return false;
  return true;
}
const cand = [];
// How far a bot notices (and starts fighting) another tank. Snipers see the furthest and open fire from far away.
function botNotice(b) {
  const c = CLASSES[b.cls];
  if (c.fam === 'sn') return Math.min(150, Math.max(100, b.bspeed * (c.life || 2) * .85));
  if (b.rail) return 110;
  if (b.heat) return 70;
  return 95;
}
// Spammers and tanks that shoot all the way round (Prime, Hyper, Ultraspiker, ...) never stop shooting, fight or no fight.
const alwaysFireCache = new Map();
function botAlwaysFires(cls) {
  let r = alwaysFireCache.get(cls);
  if (r === undefined) {
    const c = CLASSES[cls];
    r = false;
    if (c && !c.rail && c.barrels && c.barrels.length) {
      if (c.fam === 'sp' || c.fam === 'gt') r = true;
      else if (c.barrels.length >= 4) {                          // biggest empty angle between neighbouring barrels
        const a = c.barrels.map((b) => ((b[1] % 360) + 360) % 360).sort((p, q) => p - q);
        let gap = 0;
        for (let i = 0; i < a.length; i++) gap = Math.max(gap, (i + 1 < a.length ? a[i + 1] : a[0] + 360) - a[i]);
        r = gap <= 100;
      }
    }
    alwaysFireCache.set(cls, r);
  }
  return r;
}
function botThink(b, dt, out) {
  b.think -= dt;
  const tpos = (o) => (o instanceof Tank ? [o.px, o.pz] : [o.x, o.z]);
  if (b.think <= 0) {
    b.think = rand(.25, .6);
    cand.length = 0;
    const notice = botNotice(b), pref = CLASSES[b.cls].fam === 'sn' ? .55 : .75;   // snipers go for tanks over shapes
    for (const o of tanks) {
      if (o === b || o.dead || (TESTING_MODE && o.isPlayer)) continue;
      const dist = Math.hypot(o.px - b.px, o.pz - b.pz);
      if (dist < notice) cand.push({ o, d: dist * pref });         // slightly prefer fights
    }
    for (const s of shapesNear(b.px, b.pz, 40, nearBot)) {
      if (s.dead) continue;
      const d = Math.hypot(s.x - b.px, s.z - b.pz) - s.radius * .5;
      if (d < 40) cand.push({ o: s, d });
    }
    cand.sort((p, q) => p.d - q.d);
    let best = null, bestD = 1e9;
    for (let i = 0; i < cand.length && i < 6; i++) {               // nearest target with a clear line of sight
      const o = cand[i].o, [ox, oz] = tpos(o);
      if (lineClear(b.px, b.pz, ox, oz)) { best = o; bestD = cand[i].d; break; }
    }
    // Stay on a fight: keep the current target while it is alive and in range (no flip-flopping, so the gun never stops mid-fight),
    // and hit back at whoever just hurt us, even through a wall or from far away.
    const cur = b.target;
    let keep = null;
    if (b.threat && !b.threat.dead && G.t < b.threatT && Math.hypot(b.threat.px - b.px, b.threat.pz - b.pz) < 160) keep = b.threat;
    else if (cur && !cur.dead) {
      const [cx, cz] = tpos(cur), cd = Math.hypot(cx - b.px, cz - b.pz);
      if (cd < notice * 1.2 && (cd * pref <= bestD * 1.6 + 6 || !best) && (lineClear(b.px, b.pz, cx, cz) || cur instanceof Tank)) keep = cur;
    }
    b.target = keep || best;
    if (Math.random() < .3) b.strafe *= -1;
    if (!b.target && (Math.random() < .5 || !b.wander)) {
      const lim = ARENA - 10;
      b.wander = { x: clamp(b.px + rand(-150, 150), -lim, lim), z: clamp(b.pz + rand(-150, 150), -lim, lim) };
    }
  }
  out.x = 0; out.z = 0;
  const tg = b.target;
  if (tg && !tg.dead) {
    const [tx, tz] = tpos(tg);
    const dx = tx - b.px, dz = tz - b.pz, d = Math.hypot(dx, dz) || .001;
    b.aim = Math.atan2(dx, dz) + Math.sin(G.t * 3 + b.level) * .05;
    if (!b.barrels.length) { out.x = dx / d; out.z = dz / d; }      // rammers just charge
    else {
      // how far this tank's shots reach decides how close it wants to be (flamethrowers must get close, snipers stay back)
      const sniper = CLASSES[b.cls].fam === 'sn';
      let reach = b.rail ? 70 : CLASSES[b.cls].spike ? 30 : b.heat ? Math.max(4, b.breathRange * .9) : Math.max(10, b.bspeed * (CLASSES[b.cls].life || 2) * .9);
      if (sniper) reach = botNotice(b);                            // snipers fire from as far as they can see you
      // snipers hold a long distance: walk up to it, and back off when you get closer
      const far = sniper ? reach * .72 : b.rail ? 38 : Math.min(16, reach * .6);
      const near = sniper ? reach * .45 : b.rail ? 24 : b.heat ? Math.min(3, reach * .25) : Math.min(7, reach * .25);
      if (d > far) { out.x = dx / d; out.z = dz / d; }
      else if (d < near) { out.x = -dx / d; out.z = -dz / d; }
      else { out.x = (dz / d) * b.strafe; out.z = (-dx / d) * b.strafe; }
      if (d < reach) b.shoot();                                     // keep firing whenever the target is in reach
    }
  } else if (b.wander) {
    const dx = b.wander.x - b.px, dz = b.wander.z - b.pz, d = Math.hypot(dx, dz);
    if (d > 2) { out.x = dx / d; out.z = dz / d; }
  }
  if (botAlwaysFires(b.cls)) {                                     // spammers / full-circle tanks: keep firing, in a fight or not
    if (!(tg && !tg.dead)) b.aim += 1.5 * dt;                      // nobody to aim at: sweep round so the shots cover everything
    b.shoot();
  }
}

// ---------------------------------------------------------------------------
// Chunk loading: decide which shapes / tanks are close enough to be drawn
// ---------------------------------------------------------------------------
function refreshLoaded() {
  const fs = humans.length ? humans.filter((h) => !h.dead) : [player];        // who the world is simulated around
  const R = G.render, r2 = R * R, u2 = (R + 12) * (R + 12);
  for (const s of loaded) {
    let keep = false;
    for (const f of fs) { const dx = s.x - f.px, dz = s.z - f.pz; if (dx * dx + dz * dz <= u2) { keep = true; break; } }
    if (!keep) { loaded.delete(s); s.loaded = false; }
  }
  for (const f of fs) {
    const px = f.px, pz = f.pz;
    const i0 = Math.floor((px - R + ARENA) / CELL), i1 = Math.floor((px + R + ARENA) / CELL);
    const j0 = Math.floor((pz - R + ARENA) / CELL), j1 = Math.floor((pz + R + ARENA) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = grid.get(cellKey(i, j));
      if (!l) continue;
      for (const s of l) {
        if (s.loaded || s.dead) continue;
        const dx = s.x - px, dz = s.z - pz;
        if (dx * dx + dz * dz < r2) { loaded.add(s); s.loaded = true; }
      }
    }
  }
  for (const t of tanks) {
    if (t === player || t.isPlayer) { t.shown = true; continue; }
    t.shown = false;
    for (const f of fs) { const dx = t.px - f.px, dz = t.pz - f.pz; if (dx * dx + dz * dz < u2) { t.shown = true; break; } }
  }
}

// ---------------------------------------------------------------------------
// Bullet clashes: bullets from different tanks collide instead of passing through each other.
// Each bullet loses health equal to the other bullet's health, so the one with more bullet health
// survives (with what is left) and the other pops. Equal health = both pop. A weakened bullet also hits softer.
// ---------------------------------------------------------------------------
const BCELL = 8;
function clashBullets(dt) {
  if (bullets.length < 2) return;
  const cells = new Map();
  for (let n = 0; n < bullets.length; n++) {
    const b = bullets[n];
    b.i = n;
    if (b.dead) continue;
    const k = Math.floor(b.x / BCELL) * 8192 + Math.floor(b.z / BCELL);
    const l = cells.get(k);
    if (l) l.push(b); else cells.set(k, [b]);
  }
  for (const b of bullets) {
    if (b.dead) continue;
    const ci = Math.floor(b.x / BCELL), cj = Math.floor(b.z / BCELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = cells.get(i * 8192 + j);
      if (!l) continue;
      for (const o of l) {
        if (o.i <= b.i || o.owner === b.owner || o.dead || b.dead) continue;
        // closest approach during this frame (bullets are fast, so test the path, not just the end point)
        const vx = b.vx - o.vx, vz = b.vz - o.vz;
        const p0x = b.x - o.x - vx * dt, p0z = b.z - o.z - vz * dt;
        const vv = vx * vx + vz * vz;
        const t = vv > 1e-6 ? clamp(-(p0x * vx + p0z * vz) / vv, 0, dt) : 0;
        const cx = p0x + vx * t, cz = p0z + vz * t, m = b.r + o.r + .15;
        if (cx * cx + cz * cz < m * m) {
          const hb = b.bh, ho = o.bh;
          b.bh -= ho; o.bh -= hb;
          if (b.bh <= 0) b.dead = true;
          if (o.bh <= 0) o.dead = true;
          if (nearPlayer(b.x, b.z)) emit({ t: 'clash', x: b.x, z: b.z });
        }
      }
    }
  }
}

// Homing bullets (the stand-in for drones): every so often pick the nearest enemy tank in range, then turn towards it.
function steerBullet(b, dt, list) {
  b.tt = (b.tt || 0) - dt;
  if (b.tt <= 0 || !b.tgt || b.tgt.dead) {
    b.tt = .2; b.tgt = null;
    let bd = 50 * 50;
    for (const t of list) {
      if (t === b.owner || t.dead) continue;
      const dx = t.px - b.x, dz = t.pz - b.z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; b.tgt = t; }
    }
  }
  const t = b.tgt, sp = Math.hypot(b.vx, b.vz);
  if (!t || sp < 1e-3) return;
  const cur = Math.atan2(b.vx, b.vz), want = Math.atan2(t.px - b.x, t.pz - b.z);
  let d = want - cur; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  const a = cur + clamp(d, -b.home * dt, b.home * dt);
  b.vx = Math.sin(a) * sp; b.vz = Math.cos(a) * sp;
}
// Cluster bullets burst into fragments when they run out of range or hit something (a fragment can carry its own burst: `sub`).
function burst(b) {
  const f = b.frag; b.frag = null;
  if (!f) return;
  const sp = Math.hypot(b.vx, b.vz) * .6 + 10;
  for (let i = 0; i < f.n; i++) {
    if (bullets.length >= CFG.MAX_BULLETS) break;
    const a = (i / f.n) * Math.PI * 2 + rand(0, .5), r = Math.max(.12, b.r * .45);
    bullets.push({
      id: ++bulletSeq, owner: b.owner, x: b.x, y: b.y, z: b.z, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp,
      bh: b.bh * .4, dpb: b.dpb, size: r * 2, r, life: .5, gamma: 0, gammaMaxR: r, gammaGrow: 0, gammaStartR: r, gammaElapsed: 0, gammaDuration: 0,
      dead: false, hex: b.hex, i: 0, home: 0, slow: 0, frag: f.sub || null, fx: 0, burn: 0, life0: .5,
    });
  }
}

// ---------------------------------------------------------------------------
// Main update. inp = { moveX, moveZ, aim (radians | null), spin (bool), shooting (bool) }
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Railgun: hold fire to charge, then a hitscan beam pierces every shape and tank along a line
// ---------------------------------------------------------------------------
const nearBeam = [], beamSeen = new Set();
// how far the beam travels from the muzzle (walls stop it)
// Where one beam starts and which way it points. Each barrel of a railgun fires its own beam (Double / Triple Railgun).
// A barrel is [offset, angle] or [offset, angle, beamHalfWidth, thickness]: with a beam half-width its beam scales with the tank like the
// barrel does, so barrels placed (half-width + neighbour's half-width) apart fire beams that TOUCH and act as one wide beam.
function beamOrigin(t, b) {
  const off = b[0], ang = b[1], aim = t.aim + ang * Math.PI / 180, sx = Math.sin(aim), cz = Math.cos(aim), m = t.muzzleLen * t.sizeF, sf = t.sizeF;
  return { aim, sx, cz, x0: t.px + sx * m + cz * off * sf, z0: t.pz + cz * m - sx * off * sf, half: b.length > 2 ? b[2] * sf : RAIL.BEAM_HALF, k: b[3] || 1 };
}
function beamReach(t, o) {
  if (!o) o = beamOrigin(t, t.barrels[0] || [0, 0]);
  const len = t.beamRange;
  for (let d = 2; d <= len; d += 2) if (touchesWall(o.x0 + o.sx * d, o.z0 + o.cz * d, .35)) return Math.max(0, d - 2);
  return len;
}
// Wave tanks (Super): each arc is a fan of bullets; later arcs are wider and hold more bullets, and they leave one after another, so the shot ripples outward.
const ALT_CYCLE = 1.5;     // alt tanks: all barrels fire one by one over 1.5x the reload (a normal tank fires them all at once every 1x)
function altTick(t, dt) {
  const q = t.altQ;
  if (!q || !q.length) return;
  if (t.dead) { q.length = 0; return; }
  for (const a of q) a.wait -= dt;
  while (q.length && q[0].wait <= 0) { const a = q.shift(); t.volley(a.c, a.st, [a.b]); }
}
function waveTick(t, dt) {
  const q = t.waveQ;
  if (!q || !q.length) return;
  const c = CLASSES[t.cls], w = c.wave;
  if (!w || t.dead) { q.length = 0; return; }
  for (const a of q) a.wait -= dt;
  while (q.length && q[0].wait <= 0) fireArc(t, c, w, q.shift());
}
function fireArc(t, c, w, arc) {
  const sf = t.sizeF, size = (.55 * sf + .25) * c.bsize, len = t.muzzleLen * sf;
  const sb = Math.sin(arc.aim), cb = Math.cos(arc.aim);
  const mx = t.px + sb * len, mz = t.pz + cb * len;
  const N = w.base + arc.k * w.step;
  for (let n = 0; n < N; n++) {
    if (bullets.length >= CFG.MAX_BULLETS) break;
    const a = arc.aim + (N > 1 ? (n / (N - 1) * 2 - 1) * w.span : 0);
    bullets.push({
      id: ++bulletSeq, owner: t, x: mx, y: .6 * sf, z: mz, vx: Math.sin(a) * t.bspeed, vz: Math.cos(a) * t.bspeed,
      bh: t.bh, dpb: t.dmgPerBh, size, r: size / 2, life: c.life,
      gamma: 0, gammaMaxR: size / 2, gammaGrow: 0, gammaStartR: size / 2, gammaElapsed: 0, gammaDuration: 0,
      dead: false, hex: t.bulletHex, i: 0, home: c.home, slow: c.slow, frag: c.frag, fx: c.fx, burn: c.burn, life0: c.life,
      spike: false, drag: SPIKE.DRAG, rot: a, age: 0,
    });
  }
  const rc = c.recoil * (t.isPlayer ? 1 : .35);
  t.vx -= sb * rc; t.vz -= cb * rc;
  if (t.isPlayer || nearPlayer(t.px, t.pz)) emit({ t: 'shot', x: t.px, z: t.pz, src: t.id, heavy: false, rapid: false });
}

function railTick(t, dt) {
  t.charge = Math.min(1, t.charge + t.railRegen * dt);                  // the bar refills ALL the time, from the moment anything is drained
  const ready = t.cool <= 0 && t.charge >= t.railCost - 1e-6;
  if (t.railHold && ready) {
    t.wind = Math.min(1, t.wind + dt / t.railWind);                     // hold fire to charge up: every shot, even the first one
    if (t.wind >= 1) {
      fireBeam(t);
      t.charge = Math.max(0, t.charge - t.railCost);
      t.cool = t.railCooldown;                                          // Charge Speed also sets how soon the next charge-up can start
      t.wind = 0;
    }
  } else t.wind = Math.max(0, t.wind - 3 * dt);                         // let go early and the charge-up drains away
  t.railHold = false;
  t.railReady = ready;
  t.beamLen = (ready || t.wind > 0) ? beamReach(t) : 0;                 // the renderer draws the thin aiming laser with this
}
// Flame / Freezer: holding fire breathes a cone of fire / frost (no bullets). The bar burns down while you breathe and refills the moment you stop.
function heatTick(t, dt) {
  const firing = t.heatHold && !t.overheated && t.charge > 0;
  t.wind = firing ? 1 : 0;                                                   // (sent to clients so they draw the flame)
  if (firing) { t.charge = Math.max(0, t.charge - dt / t.heatSeconds); breathe(t, dt); }
  else t.charge = Math.min(1, t.charge + t.heatRegen * dt);
  t.heatHold = false;
  if (t.charge <= 0) t.overheated = true;
  else if (t.overheated && t.charge >= HEAT.RESUME) t.overheated = false;
}
// Everything inside the cone in front of ANY barrel takes damage every frame (once, however many cones it stands in: more barrels = wider
// coverage, not more damage). Flame also sets targets alight, frost slows them.
function breathe(t, dt) {
  const c = CLASSES[t.cls], bars = t.barrels.length ? t.barrels : [[0, 0]];
  const dps = t.bh * t.dmgPerBh / Math.max(.045, t.reload);                  // same damage maths as a stream of bullets used to be
  const dmg = dps * dt, range = t.breathRange, cone = c.cone;
  t.breathSnd = (t.breathSnd || 0) - dt;
  if (t.breathSnd <= 0) { t.breathSnd = .2; emit({ t: 'shot', x: t.px, z: t.pz, src: t.id, heavy: false, rapid: true }); }
  const origins = bars.map((b) => beamOrigin(t, b));
  // is the point (x, z) with radius r inside the cone of one of the barrels?  (returns that barrel's origin)
  const inCone = (x, z, r) => {
    for (const o of origins) {
      const dx = x - o.x0, dz = z - o.z0, d = Math.hypot(dx, dz);
      if (d > range + r) continue;
      let da = Math.atan2(dx, dz) - o.aim; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2;
      if (Math.abs(da) <= cone + Math.atan2(r, Math.max(d, .5))) return o;
    }
    return null;
  };
  for (const v of tanks) {
    if (v === t || v.dead) continue;
    const o = inCone(v.px, v.pz, v.radius);
    if (!o || !lineClear(o.x0, o.z0, v.px, v.pz)) continue;                  // walls stop it
    hurtTank(v, dmg, t);
    if (t.shieldUntil <= G.t && v.shieldUntil <= G.t) {
      if (c.burn) { v.burnT = Math.max(v.burnT, G.t + c.burn); v.burnSrc = t; v.burnDps = Math.max(v.burnDps, dps * .3); }
      if (c.slow) v.slowT = Math.max(v.slowT, G.t + c.slow);
    }
  }
  for (const s of loaded) {
    if (s.dead || !inCone(s.x, s.z, s.radius)) continue;
    hurtShape(s, dmg, t);
  }
  // the breath also BREAKS enemy bullets (and spikes) inside the cone, but every point of bullet health it burns through costs some of the bar
  for (const b of bullets) {
    if (b.dead || b.owner === t || !inCone(b.x, b.z, b.r)) continue;
    const take = Math.min(b.bh, t.heatBreak);
    b.bh -= take;
    if (b.bh <= 0) { b.dead = true; if (nearPlayer(b.x, b.z)) emit({ t: 'clash', x: b.x, z: b.z }); }
    t.charge = Math.max(0, t.charge - take * HEAT.BREAK_COST);
  }
}
function fireBeam(t) {
  const c = CLASSES[t.cls];
  for (const b of (t.barrels.length ? t.barrels : [[0, 0]])) fireOneBeam(t, c, beamOrigin(t, b));
  const sx = Math.sin(t.aim), cz = Math.cos(t.aim), kick = c.recoil * (t.isPlayer ? 1 : .35);
  t.vx -= sx * kick; t.vz -= cz * kick;
  emit({ t: 'shot', x: t.px, z: t.pz, src: t.id, heavy: true, rapid: false });
}
function fireOneBeam(t, c, o) {
  const { sx, cz, x0, z0 } = o, kk = o.k, len = beamReach(t, o);
  const dmg = 6 * c.pen * t.dmgPerBh * (1 + .04 * statEff(t.upg.bhealth)) * c.beamMult * o.k,        // o.k: a thicker barrel's beam hits harder
     half = o.half * (c.beamWide || 1);   // flat base damage (Beam Power only adds a little); the rest of Beam Power is penetration
  // Everything the beam can touch, nearest first. Enemy BULLETS shield what is behind them: the beam has "power" (Beam Power),
  // each bullet it crosses takes that much off the beam AND the beam takes the bullet's health off its power (like a bullet clash).
  // A weakened beam hits softer; at 0 it stops dead. So a high-Bullet-Health tank hides behind its own bullets, but you can aim through
  // gaps, or keep shooting the same spot until the bullets there are used up.
  const hits = [];
  beamSeen.clear();
  for (let d = 0; d <= len + 10; d += 10) {
    const k = Math.min(d, len);
    for (const s of shapesNear(x0 + sx * k, z0 + cz * k, 10 + MAX_SHAPE_R, nearBeam)) beamSeen.add(s);
  }
  for (const s of beamSeen) {
    if (s.dead) continue;
    const rx = s.x - x0, rz = s.z - z0, along = rx * sx + rz * cz;
    if (along < -s.radius || along > len + s.radius) continue;
    if (Math.abs(rx * cz - rz * sx) <= s.radius + half) hits.push({ a: along, s });
  }
  for (const b of bullets) {
    if (b.dead || b.owner === t) continue;
    const rx = b.x - x0, rz = b.z - z0, along = rx * sx + rz * cz;
    if (along < 0 || along > len) continue;
    if (Math.abs(rx * cz - rz * sx) <= b.r + half) hits.push({ a: along, b });
  }
  for (const o of tanks) {
    if (o === t || o.dead) continue;
    const rx = o.px - x0, rz = o.pz - z0, along = rx * sx + rz * cz;
    if (along < -o.radius || along > len + o.radius) continue;
    if (Math.abs(rx * cz - rz * sx) <= o.radius + half) hits.push({ a: along, o });
  }
  hits.sort((p, q) => p.a - q.a);
  const W0 = Math.max(1, t.beamPower * RAIL.PEN_MULT * (c.beamPen || 1));
  let W = W0, endLen = len, crossed = 0;
  for (const h of hits) {
    if (W <= 0) break;
    if (h.b) {
      const b = h.b;
      if (b.dead) continue;
      const w = W;
      W -= b.bh * RAIL.BULLET_DRAIN * (b.spike ? RAIL.SPIKE_DRAIN / (c.beamPen || 1) : Math.pow(RAIL.WALL_DECAY, crossed++)); b.bh -= w;      // spikes are very tough, so they stop beams           // a bullet takes BULLET_DRAIN of its health off the beam, and each extra bullet in a crowd takes less (WALL_DECAY)
      if (b.bh <= 0) b.dead = true;
      if (nearPlayer(b.x, b.z)) emit({ t: 'clash', x: b.x, z: b.z });
      if (W <= 0) endLen = Math.max(0, h.a);                           // the beam ends at the bullet that stopped it
      continue;
    }
    const k = W / W0;                                                  // how much of its strength the beam still has
    if (h.s) { if (!h.s.dead) hurtShape(h.s, dmg * k, t); continue; }
    const o = h.o;
    if (o.dead || t.shieldUntil > G.t || o.shieldUntil > G.t) continue;
    // melee tanks shrug the beam off; everyone else resists in proportion to their Bullet Health vs our Beam Power
    const pen = o.melee ? c.meleeResist : Math.min(1.2, Math.max(.5, Math.pow((t.beamPower * (c.beamPen || 1)) / Math.max(1, o.bh), .6)));
    // on top of the flat damage, every beam also takes a share of the target's MAX health (beamPct), so a railgun stays dangerous against the huge late-tree tanks
    const pct = (c.beamPct || 0) * kk * (1 + .03 * statEff(t.upg.bhealth)) * o.maxHp * (o.melee ? c.meleeResist : 1);
    hurtTank(o, dmg * pen * k, t, pct * k);
    o.vx += sx * .8 * k; o.vz += cz * .8 * k;
    emit({ t: 'hit', x: o.px, z: o.pz, src: o.id });
  }
  emit({ t: 'beam', x: x0, z: z0, aim: o.aim, len: endLen, w: half, hex: t.bulletHex, src: t.id });
}

const botMove = { x: 0, z: 0 };

// accelerate towards the wanted direction, stay inside the arena and slide along walls.
// The server uses this for everybody; clients also use it to predict their own tank.
export function stepMove(t, mx, mz, dt) {
  const f = Math.min(1, 5 * dt), sp = t.speed * (t.slowT > G.t ? SLOW_F : 1);
  t.vx += (mx * sp - t.vx) * f;
  t.vz += (mz * sp - t.vz) * f;
  const lim = ARENA - t.radius;
  t.px = clamp(t.px + t.vx * dt, -lim, lim);
  t.pz = clamp(t.pz + t.vz * dt, -lim, lim);
  const wr = resolveCircle(t.px, t.pz, t.radius);
  if (wr.hit) {
    t.px = wr.x; t.pz = wr.z;
    const vn = t.vx * wr.nx + t.vz * wr.nz;
    if (vn < 0) { t.vx -= vn * wr.nx; t.vz -= vn * wr.nz; }
  }
}

export function update(dt, inp) {
  G.t += dt;

  if (G.respawns.length) {
    const keep = [];
    for (const r of G.respawns) {
      if (r.when <= G.t) { if (r.kind === 'bot') spawnBot(); else newShape(r.kind === 'center'); } else keep.push(r);
    }
    G.respawns = keep;
  }

  // tank control + physics
  for (const t of tanks.slice()) {
    if (t.dead) continue;
    t.cool -= dt;
    if (t.coolT) { let m = Infinity; for (const k in t.coolT) { t.coolT[k] -= dt; m = Math.min(m, t.coolT[k]); } t.cool = Math.max(0, m); }
    let mx, mz;
    if (t.isPlayer) {
      const ci = t === player ? inp : t.inp;                          // online, every player carries their own latest input
      mx = ci.moveX; mz = ci.moveZ;
      if (ci.spin) t.aim -= CFG.SPIN_SPEED * dt;                      // clockwise as seen from above
      else if (ci.aim !== null && ci.aim !== undefined) t.aim = ci.aim;
      if (ci.shooting || (t === player && G.auto)) t.shoot();
    } else { botThink(t, dt, botMove); mx = botMove.x; mz = botMove.z; }
    if (t.rail) railTick(t, dt); else if (t.heat) heatTick(t, dt);
    if (t.waveQ && t.waveQ.length) waveTick(t, dt);
    if (t.altQ && t.altQ.length) altTick(t, dt);
    stepMove(t, mx, mz, dt);
    if (!t.isPlayer) {                                               // bots that stop making progress pick a new destination
      t.stuckT -= dt;
      if (t.stuckT <= 0) {
        t.stuckT = .7;
        const moved = Math.hypot(t.px - t.lx, t.pz - t.lz);
        t.lx = t.px; t.lz = t.pz;
        if (Math.abs(mx) + Math.abs(mz) > .1 && moved < 2) {
          if (++t.stuck >= 2) {
            t.stuck = 0; t.target = null; t.think = 1.2; t.strafe *= -1;
            const L2 = ARENA - 10;
            t.wander = { x: clamp(t.px + rand(-120, 120), -L2, L2), z: clamp(t.pz + rand(-120, 120), -L2, L2) };
          }
        } else t.stuck = 0;
      }
    }
    if (t.hp < t.maxHp && G.t - t.lastHit > t.regenDelay) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * t.regen * dt);   // slow regen
  }

  // loaded shapes drift and spin (unloaded shapes stay frozen)
  for (const s of loaded) {
    s.x += s.vx * dt; s.z += s.vz * dt;
    const lim = ARENA - s.radius;
    if (Math.abs(s.x) > lim) { s.vx *= -1; s.x = clamp(s.x, -lim, lim); }
    if (Math.abs(s.z) > lim) { s.vz *= -1; s.z = clamp(s.z, -lim, lim); }
    const f = 1 - .15 * dt;
    s.vx *= f; s.vz *= f;
    s.rot += s.spin * dt;
    gridMoveIfNeeded(s);
    fixShapeAgainstWalls(s);
  }

  // tank / shape collisions
  for (const t of tanks.slice()) {
    if (t.dead) continue;
    for (const s of shapesNear(t.px, t.pz, t.radius + MAX_SHAPE_R, nearTank)) {
      if (s.dead) continue;
      const dx = t.px - s.x, dz = t.pz - s.z, m = t.radius + s.radius;
      if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
      const d = Math.hypot(dx, dz) || .001;
      if (d < m) {
        // Shapes are soft: tanks drive straight through them (no pushing either way). Overlapping still grinds the shape and the shape still nips back.
        hurtShape(s, t.bodyDmg * dt, t);
        hurtTank(t, s.touch * dt * (t.melee ? MELEE_FOOD : FOOD_DMG), null);
        if (t.dead) break;
      }
    }
  }
  // tank / tank collisions
  const ts = tanks.slice();
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    const a = ts[i], b = ts[j];
    if (a.dead || b.dead) continue;
    const dx = a.px - b.px, dz = a.pz - b.pz, m = a.radius + b.radius;
    if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
    const d = Math.hypot(dx, dz) || .001;
    if (d < m) {
      // tanks drive straight through each other (no pushing), so a melee can sit on its target
      hurtTank(a, b.bodyDmg * dt * (b.melee ? MELEE_HIT : BODY_HIT), b);
      hurtTank(b, a.bodyDmg * dt * (a.melee ? MELEE_HIT : BODY_HIT), a);
    }
  }

  // collisions may have shoved tanks into walls: push them back out
  for (const t of tanks) {
    const wr = resolveCircle(t.px, t.pz, t.radius);
    if (wr.hit) { t.px = wr.x; t.pz = wr.z; }
  }

  // bullets
  const liveTanks = tanks.filter((t) => !t.dead);
  for (const b of bullets) {
    if (b.home > 0) steerBullet(b, dt, liveTanks);
    if (b.spike) { b.age += dt; const f = Math.exp(-b.drag * dt); b.vx *= f; b.vz *= f; if (b.owner.dead) { b.dead = true; continue; } }
    b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    if (b.life <= 0 || Math.abs(b.x) > ARENA || Math.abs(b.z) > ARENA) { b.dead = true; if (b.life <= 0 && b.frag) burst(b); continue; }
    if (b.gamma > 0) {
      // Ease in, grow fastest through the middle, then ease out to the same size cap.
      b.gammaElapsed += dt;
      const progress = b.gammaDuration > 0 ? Math.min(1, b.gammaElapsed / b.gammaDuration) : 1;
      const curve = progress * progress * (3 - 2 * progress); // smoothstep S-curve
      b.r = b.gammaStartR + (b.gammaMaxR - b.gammaStartR) * curve;
      b.size = b.r * 2;
      if (progress >= 1) { b.dead = true; continue; } // pop as soon as max size is reached
    }
    const r = b.r;
    if (touchesWall(b.x, b.z, r)) { b.dead = true; continue; }       // walls stop bullets
    const dmg = b.bh * b.dpb;                                        // damage = current bullet health x damage-per-health
    let hit = false;
    for (const s of shapesNear(b.x, b.z, r + MAX_SHAPE_R, nearBullet)) {
      if (s.dead) continue;
      const m = s.radius + r, dx = s.x - b.x, dz = s.z - b.z;
      if (dx * dx + dz * dz < m * m) {
        const shapeHp = s.hp;
        hurtShape(s, dmg, b.owner);
        // If this bullet destroys the food, it can pass through by spending the
        // equivalent amount of bullet health. Otherwise the impact stops it.
        if (dmg >= shapeHp && b.dpb > 0) {
          b.bh -= shapeHp / b.dpb;
          if (b.bh <= 0) hit = true;
        } else hit = true;
        break;
      }
    }
    if (!hit) {
      for (const t of liveTanks) {
        if (t === b.owner || t.dead) continue;
        const m = t.radius + r, dx = t.px - b.x, dz = t.pz - b.z;
        if (Math.abs(dx) < m && Math.abs(dz) < m && dx * dx + dz * dz < m * m) {
          hurtTank(t, dmg, b.owner);
          if (b.owner.shieldUntil <= G.t && t.shieldUntil <= G.t) {
            if (b.slow) t.slowT = Math.max(t.slowT, G.t + b.slow);
            if (b.burn) { t.burnT = Math.max(t.burnT, G.t + b.burn); t.burnSrc = b.owner; t.burnDps = Math.max(t.burnDps, dmg * 1.2); }
          }   // fire keeps hurting for a moment (does not stack)
          const n = Math.hypot(b.vx, b.vz) || 1;
          t.vx += (b.vx / n) * .5; t.vz += (b.vz / n) * .5;           // small nudge only
          if (nearPlayer(t.px, t.pz)) emit({ t: 'hit', x: t.px, z: t.pz, src: t.id });
          hit = true; break;
        }
      }
    }
    if (hit) { b.dead = true; if (b.frag) burst(b); }
  }
  clashBullets(dt);
  for (const t of tanks) if (t.burnT > G.t && !t.dead) hurtTank(t, t.burnDps * dt, t.burnSrc);
  let w = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b.dead) bullets[w++] = b;
    else if (nearPlayer(b.x, b.z)) emit({ t: 'bulletPop', src: b.owner ? b.owner.id : 0, x: b.x, y: b.y, z: b.z, size: b.size * (b.vs || 1), hex: b.hex, spike: !!b.spike });
  }
  bullets.length = w;

  // remove destroyed shapes, queue respawns (middle-courtyard shapes respawn in the courtyard)
  if (deadShapes.length) {
    for (const s of deadShapes) {
      gridRemove(s); loaded.delete(s); s.loaded = false;
      G.respawns.push({ when: G.t + rand(4, 9), kind: s.center ? 'center' : 'shape' });
    }
    deadShapes.length = 0;
  }

  // slow tasks
  G.slow += dt;
  if (G.slow >= .15) { G.slow = 0; refreshLoaded(); }
  G.popups = G.popups.filter((p) => p.expires > G.t);
}
