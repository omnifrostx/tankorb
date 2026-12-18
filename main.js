// main.js - rendering (Three.js), input, sound hookup and HUD. All game rules live in logic.js.
import * as THREE from 'three';
import * as L from './logic.js';
import * as Snd from './audio.js';
import * as Menu from './menu.js';
import * as Acc from './accounts.js';
import * as Net from './net.js';
import { serverUrl, SERVER_URL } from './server-config.js';
import { ITEMS, cleanInventory, rollChest } from './items.js';
import { createBag } from './bag.js';

const { CFG, CLASSES, G, tanks, bullets, loaded, player, UPGRADES, UPGRADE_NAMES, MAX_UPG, ABS_MAX_UPG } = L;
const TESTING_MODE = new URLSearchParams(location.search).get('mode') === 'testing';
const hasPanelAccess = () => TESTING_MODE || Acc.can('panel');

// ---- shards: owned by the server. Earned and spent only in FFA Online; Bot Server just gets your stat caps. ----
L.G.noShards = true;               // this browser only simulates Bot Server
let serverCaps = null;             // the signed-in player's caps, as last told by the server
function applyServerCaps() {
  if (Net.state.online) return;
  player.shards = 0;
  for (const k of UPGRADES) player.caps[k] = (Acc.state.user && serverCaps && serverCaps[k]) || MAX_UPG;
}
const INVENTORY_KEY = 'tankorbInventory:';
let inventoryOwner = 'guest';
let inventory = cleanInventory(null);
let bag = null;   // the Bag screen (bag.js), created below
function saveInventory() {
  try { localStorage.setItem(INVENTORY_KEY + inventoryOwner, JSON.stringify(inventory)); } catch (e) {}
  updateInventoryUI();
}
function updateInventoryUI() { if (bag) bag.refresh(); }
// the Open button in the Bag: online the server rolls the prize; offline we roll it here
function openChestFromBag() {
  if (Net.state.online) { if (serverInventory && serverInventory.chest > 0) Net.openChest(); return; }
  if (Acc.state.user) return;                     // account chests are opened by the server, in FFA Online
  if (inventory.chest <= 0) return;
  const item = rollChest();
  inventory.chest--; inventory[item]++; player.inventory = inventory; saveInventory();
  L.addPopup(`You opened a CHEST and found ${ITEMS[item].name}!`);
}
// Bot Server items live ONLY in this browser (localStorage). They are never sent to Firebase or to the online server.
function loadInventory(owner) {
  inventoryOwner = owner;
  {
    try { inventory = cleanInventory(JSON.parse(localStorage.getItem(INVENTORY_KEY + owner) || (owner !== 'guest' ? localStorage.getItem(INVENTORY_KEY + 'guest') : '{}') || '{}')); }
    catch (e) { inventory = cleanInventory(null); }
    if (owner !== 'guest' && Object.values(inventory).some((n) => n > 0)) saveInventory();
  }
  player.inventory = currentInventory();
  if (bag) bag.sync();
}
// signed in: always the server's copy. Guests have none on the server, so they keep the browser one.
function currentInventory() {
  if (Acc.state.user) return serverInventory || cleanInventory(null);
  return Net.state.online && serverInventory ? serverInventory : inventory;
}
let fetchSeq = 0;
async function fetchServerInventory(tries = 0) {
  if (!Acc.state.user || Net.state.online) return;
  const seq = ++fetchSeq, uid = Acc.state.user.uid;
  const stale = () => seq !== fetchSeq || Net.state.online || !Acc.state.user || Acc.state.user.uid !== uid;
  try {
    const token = await Acc.getIdToken();
    const res = await fetch(serverUrl().replace(/^ws/, 'http').replace(/\/?$/, '/') + 'inventory', { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) throw new Error('status ' + res.status);
    const data = await res.json();
    if (stale()) return;
    serverInventory = cleanInventory(data.inventory); player.inventory = serverInventory;
    serverCaps = data.wallet ? data.wallet.c : null; applyServerCaps();
    if (bag) bag.sync();
  } catch (e) {
    console.warn('Could not get your inventory:', e.message);
    if (tries < 5 && !stale()) setTimeout(() => { if (!stale()) fetchServerInventory(tries + 1); }, 10000);   // the server may still be waking up
  }
}
// Online, the inventory belongs to the server: it is shown from what the server sends and is never saved or sent back.
// (The offline `inventory` above is only for Bot Server and is stored in this browser.)
let serverInventory = null;
Net.hooks.onReward = (data) => {
  if (!Net.state.online || !data || typeof data !== 'object' || !data.inventory) return;
  serverInventory = cleanInventory(data.inventory); player.inventory = serverInventory;
  if (bag) bag.refresh();
};
loadInventory('guest');
let boardLevel = 0, boardT = 0;

const ARENA = CFG.ARENA;
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// The Bag (inventory screen). Layout and styling live in bag.js.
bag = createBag({
  getInventory: currentInventory,
  getName: () => { try { return Menu.playerName() || (Acc.state.profile && Acc.state.profile.username) || 'Guest'; } catch (e) { return 'Guest'; } },
  drawIcon: (cv, key, item) => drawItemIcon(cv, key, item),
  onOpenChest: openChestFromBag,
  canOpen: () => Net.state.online || !Acc.state.user,
});



// Touch devices (phones / tablets) get on-screen sticks and touch camera controls. This flips automatically
// if the player starts using a mouse (or a finger) instead, so laptops with touchscreens work both ways.
let touchMode = window.matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touchMode);

// Admin panel + the STORM tank depend on the account's staff role (see PERMS in accounts.js).
let adminOpen = false;

// ---------------------------------------------------------------------------
// Saved settings
// ---------------------------------------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('spheresiege.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('spheresiege.' + k, String(v)); } catch (e) { /* private mode */ } },
};
L.setRender(Number(store.get('render', touchMode ? Math.min(CFG.RENDER_DEFAULT, 90) : CFG.RENDER_DEFAULT)));   // phones start with a shorter view
let sens = Number(store.get('sens', 22)) / 100;     // degrees of camera turn per pixel of mouse movement
let sfxVol = Number(store.get('sfx', 70)), musicVol = Number(store.get('music', 30));
Snd.setVolumes(sfxVol / 100, musicVol / 100);

L.initWorld();                                      // builds the walls, shapes and bots (walls are needed below)

// ---------------------------------------------------------------------------
// Three.js scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
const applyPixelRatio = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchMode ? 1.5 : 2));   // phones: cheaper pixels
applyPixelRatio();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
scene.fog = new THREE.Fog(0xffffff, 100, 200);
const camera = new THREE.PerspectiveCamera(45, 1, 1, 500);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));   // iOS reports the old size at first
resize();

// (Three.js r155+ lights are physically scaled, so these look high but give roughly 1.0 total on top faces.
//  If the world looks too dark or washed out, tweak these two numbers.)
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7496, 1.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(40, 90, 30);
scene.add(sun);

// ground with a grid texture (one cell = 4 world units). One texture per theme.
function gridTexture(fill, line, repeat = ARENA / 2) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = line; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Light (default): white floor + white fog.  Dark: dark floor + the dark navy fog.
const THEMES = {
  light: { sky: 0xffffff, fill: '#cfd2da', line: '#b3b7c3', void: 0xe9ecf3, wallFill: '#aab3d1', wallLine: '#8b95b8' },
  dark:  { sky: 0x14182a, fill: '#272d4b', line: '#1b2140', void: 0x0d1122, wallFill: '#434f82', wallLine: '#2d3868' },
};
const groundTex = {
  light: gridTexture(THEMES.light.fill, THEMES.light.line),
  dark: gridTexture(THEMES.dark.fill, THEMES.dark.line),
};
// walls use the same grid pattern as the floor (one square = 4 world units) in a bluer, theme-dependent colour
const wallTex = {
  light: gridTexture(THEMES.light.wallFill, THEMES.light.wallLine, 1),
  dark: gridTexture(THEMES.dark.wallFill, THEMES.dark.wallLine, 1),
};
let theme = store.get('theme', 'light') === 'dark' ? 'dark' : 'light';
const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2, ARENA * 2).rotateX(-Math.PI / 2),
  new THREE.MeshLambertMaterial({ map: groundTex[theme] }));
scene.add(ground);
const voidPlane = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 8, ARENA * 8).rotateX(-Math.PI / 2),
  new THREE.MeshLambertMaterial({ color: THEMES[theme].void }));
voidPlane.position.y = -.2;
scene.add(voidPlane);

// walls: a box per wall rectangle from the simulation, plus a thick wall all around the arena edge.
// The box UVs are scaled so the grid squares stay 4 world units big, exactly like the floor.
const WALL_H = 7;
const wallMat = new THREE.MeshLambertMaterial({ map: wallTex[theme] });
function wallBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];            // +x -x +y -y +z -z (4 vertices each)
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * faces[f][0] / 4, uv.getY(i) * faces[f][1] / 4);
  }
  uv.needsUpdate = true;
  return g;
}
const EDGE = 6;
const wallGroup = new THREE.Group();
scene.add(wallGroup);
function buildWalls() {                           // (re)build the wall meshes from L.walls: at start, and whenever the world changes
  for (const m of wallGroup.children) m.geometry.dispose();
  while (wallGroup.children.length) wallGroup.remove(wallGroup.children[0]);
  for (const [x, z, sx, sz] of [[0, ARENA + EDGE / 2, ARENA * 2 + EDGE * 2, EDGE], [0, -ARENA - EDGE / 2, ARENA * 2 + EDGE * 2, EDGE],
                                [ARENA + EDGE / 2, 0, EDGE, ARENA * 2 + EDGE * 2], [-ARENA - EDGE / 2, 0, EDGE, ARENA * 2 + EDGE * 2]]) {
    const m = new THREE.Mesh(wallBox(sx, WALL_H, sz), wallMat);
    m.position.set(x, WALL_H / 2, z);
    wallGroup.add(m);
  }
  L.walls.forEach((w, i) => {
    const e = (i % 9) * .004;                     // tiny size differences stop overlapping walls from z-fighting at the corners
    const m = new THREE.Mesh(wallBox(w.hw * 2 + e, WALL_H + e, w.hd * 2 + e), wallMat);
    m.position.set(w.x, (WALL_H + e) / 2, w.z);
    m.rotation.y = -w.rot;                        // simulation angle is measured x -> z, three.js rotates the other way
    wallGroup.add(m);
  });
}
buildWalls();

function applyTheme(name) {
  theme = name;
  const t = THEMES[name];
  scene.background.set(t.sky);
  scene.fog.color.set(t.sky);
  ground.material.map = groundTex[name];
  ground.material.needsUpdate = true;
  voidPlane.material.color.set(t.void);
  wallMat.map = wallTex[name];
  wallMat.needsUpdate = true;
  store.set('theme', name);
  syncThemeUI();
}

// ---------------------------------------------------------------------------
// Shapes: one InstancedMesh pair per shape kind (outline + body)
// ---------------------------------------------------------------------------
const SHAPE_CAP = CFG.NUM_SHAPES + CFG.CENTER_SHAPES + 300;
const shapeMeshes = L.SHAPE_SPECS.map((sp) => {
  const gBody = new THREE.CylinderGeometry(.5, .5, 1.1, sp.sides).translate(0, .55, 0);
  const gRim = new THREE.CylinderGeometry(.5, .5, .9, sp.sides).translate(0, .45, 0);
  if (sp.sides === 4) { gBody.rotateY(Math.PI / 4); gRim.rotateY(Math.PI / 4); }
  const [h, s, v] = sp.hsv;
  const cMain = L.hsv(h, s, v), cRim = L.hsv(h, s, v * .6);
  const main = new THREE.InstancedMesh(gBody, new THREE.MeshLambertMaterial({ color: cMain, emissive: sp.glow ? cMain : 0x000000, emissiveIntensity: .35 }), SHAPE_CAP);
  const outline = new THREE.InstancedMesh(gRim, new THREE.MeshLambertMaterial({ color: cRim }), SHAPE_CAP);
  for (const m of [main, outline]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  return { main, outline, r: sp.r, gBody, gRim, cMain, cRim, pool: [], made: 0 };
});
// FFA chest: a gold crate exactly 2x the width of the yellow omega cube (L.CHEST_SIZE), with a glowing outline, a pulsing
// light on the ground and a tall beam of light so it can be spotted from far away. It is only drawn while the server has one.
const CHEST_S = L.CHEST_SIZE, CHEST_H = CHEST_S * .46;
const chestGroup = new THREE.Group();
const chestMats = [];
const chestPart = (w, h, d, color, x, y, z, glow = .08) => {
  const m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
  chestMats.push([m, glow]);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); chestGroup.add(mesh); return mesh;
};
chestPart(CHEST_S, CHEST_H * .62, CHEST_S, 0xc98a1c, 0, CHEST_H * .31, 0);                                        // wooden body
chestPart(CHEST_S * 1.04, CHEST_H * .38, CHEST_S * 1.04, 0xffc84a, 0, CHEST_H * .62 + CHEST_H * .19, 0, .12);      // lid
for (const sx of [-1, 1]) chestPart(CHEST_S * .12, CHEST_H * 1.02, CHEST_S * 1.07, 0xffe28a, sx * CHEST_S * .3, CHEST_H * .51, 0, .14);   // gold straps
chestPart(CHEST_S * .17, CHEST_H * .36, CHEST_S * .06, 0xfff3b0, 0, CHEST_H * .66, CHEST_S * .54, .2);            // lock plate
const chestOutline = new THREE.Mesh(new THREE.BoxGeometry(CHEST_S * 1.1, CHEST_H * 1.12, CHEST_S * 1.1),
  new THREE.MeshBasicMaterial({ color: 0xffd34d, side: THREE.BackSide, transparent: true, opacity: .9 }));
chestOutline.position.y = CHEST_H * .5; chestGroup.add(chestOutline);                                              // glowing rim
const glowTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,90,.55)'); gr.addColorStop(.5, 'rgba(255,180,40,.25)'); gr.addColorStop(1, 'rgba(255,170,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();
const chestHalo = new THREE.Mesh(new THREE.PlaneGeometry(CHEST_S * 2.6, CHEST_S * 2.6),
  new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
chestHalo.rotation.x = -Math.PI / 2; chestHalo.position.y = .12; chestGroup.add(chestHalo);
const chestBeamMat = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const chestBeam = new THREE.Mesh(new THREE.CylinderGeometry(CHEST_S * .09, CHEST_S * .2, 160, 20, 1, true), chestBeamMat);
chestBeam.position.y = 80; chestGroup.add(chestBeam);
chestGroup.visible = false; scene.add(chestGroup);
function updateChest(ch, t) {
  chestGroup.visible = !!ch;
  if (!ch) return;
  const pulse = .5 + .5 * Math.sin(t * .004);
  chestGroup.position.set(ch.x, 0, ch.z);
  chestGroup.rotation.y = 0;                                   // stays square to the map: the server hit box is an unrotated square
  for (const [m, base] of chestMats) m.emissiveIntensity = base + pulse * .12;
  chestOutline.material.opacity = .55 + pulse * .4;
  chestHalo.scale.setScalar(.92 + pulse * .16); chestHalo.material.opacity = .45 + pulse * .35;
  chestBeamMat.opacity = .09 + pulse * .08;
}

const dummy = new THREE.Object3D();
const shapeCounts = new Array(shapeMeshes.length).fill(0);

function syncShapes() {
  shapeCounts.fill(0);
  for (const s of loaded) {
    const m = shapeMeshes[s.k];
    const i = shapeCounts[s.k];
    if (i >= SHAPE_CAP) continue;
    shapeCounts[s.k]++;
    const d = 2 * m.r;
    dummy.position.set(s.x, 0, s.z);
    dummy.rotation.set(0, s.rot, 0);
    dummy.scale.set(d, 1, d);
    dummy.updateMatrix();
    m.main.setMatrixAt(i, dummy.matrix);
    dummy.scale.set(d * 1.12, 1, d * 1.12);
    dummy.updateMatrix();
    m.outline.setMatrixAt(i, dummy.matrix);
  }
  for (let k = 0; k < shapeMeshes.length; k++) {
    const m = shapeMeshes[k];
    m.main.count = m.outline.count = shapeCounts[k];
    m.main.instanceMatrix.needsUpdate = true;
    m.outline.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Bullets: a single InstancedMesh, only bullets near the player are drawn
// ---------------------------------------------------------------------------
const bulletMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 10, 8),
  new THREE.MeshLambertMaterial({ color: 0xffffff }), CFG.MAX_BULLETS);
bulletMesh.frustumCulled = false;
bulletMesh.count = 0;
bulletMesh.setColorAt(0, new THREE.Color(0xffffff));   // allocates instanceColor
scene.add(bulletMesh);
const tmpColor = new THREE.Color();
// Fire and ice bullets are drawn separately: unlit and glowing, and fire shifts yellow -> red and swells as it burns out
const fxMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 10, 8),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending }), CFG.MAX_BULLETS);
fxMesh.frustumCulled = false;
fxMesh.count = 0;
fxMesh.setColorAt(0, new THREE.Color(0xffffff));
scene.add(fxMesh);
const FIRE_A = new THREE.Color(0xfff07a), FIRE_B = new THREE.Color(0xff3a00), ICE_A = new THREE.Color(0xe9fbff), ICE_B = new THREE.Color(0x7fd3ff);

// ---------------------------------------------------------------------------
// Flame / frost breath: a stream of glowing particles shot out of every barrel of a tank that is breathing (t.wind > 0).
// The damage itself is a cone worked out by the game (see breathe() in logic.js); this is only the picture of it.
// ---------------------------------------------------------------------------
const BREATH_MAX = 1100;
const breathMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending });
const flameMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 8, 6), breathMat, BREATH_MAX);
const iceMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.5), breathMat, BREATH_MAX);
for (const m of [flameMesh, iceMesh]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(0xffffff)); scene.add(m); }
const breath = [];                                   // live particles
function spawnBreath(t, dt) {
  const c = CLASSES[t.cls], ice = t.heat === 'ice', sf = t.sizeF, m = t.muzzleLen * sf;
  t.bacc = (t.bacc || 0) + dt * (ice ? 70 : 120);
  const n = Math.floor(t.bacc); t.bacc -= n;
  const bars = t.barrels.length ? t.barrels : [[0, 0]];
  for (let i = 0; i < n; i++) for (const b of bars) {
    if (breath.length >= BREATH_MAX) return;
    const aim = t.aim + b[1] * Math.PI / 180, sx = Math.sin(aim), cz = Math.cos(aim);
    const a = aim + (Math.random() * 2 - 1) * Math.max(.05, c.cone) * .9;
    const life = (ice ? .55 : .38) * (.75 + Math.random() * .5);
    const sp = Math.max(4, t.breathRange) / life * (.7 + Math.random() * .4);
    breath.push({
      x: t.px + sx * m + cz * b[0] * sf, y: .9 + Math.random() * .2, z: t.pz + cz * m - sx * b[0] * sf,
      vx: Math.sin(a) * sp + t.vx * .3, vy: ice ? .4 : 1.6, vz: Math.cos(a) * sp + t.vz * .3,
      age: 0, life, s0: (.5 + Math.random() * .4) * sf, s1: (ice ? 1.5 : 2.6) * sf * (.8 + Math.random() * .5), ice, spin: Math.random() * 6, spinV: (Math.random() - .5) * 8,
    });
  }
}
function updateBreath(dt) {
  for (const t of tanks) if (t.heat && t.wind > .5 && !t.dead) spawnBreath(t, dt);
  let nf = 0, ni = 0;
  for (let i = breath.length - 1; i >= 0; i--) {
    const p = breath[i];
    p.age += dt;
    if (p.age >= p.life) { breath[i] = breath[breath.length - 1]; breath.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= 1 - .6 * dt; p.vz *= 1 - .6 * dt;
    const f = p.age / p.life, fade = 1 - f * f;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.spin + p.age * p.spinV, p.spin, 0);
    dummy.scale.setScalar(p.s0 + (p.s1 - p.s0) * f);
    dummy.updateMatrix();
    if (p.ice) {
      tmpColor.setRGB((.55 + .4 * (1 - f)) * fade, (.8 + .15 * (1 - f)) * fade, 1 * fade);
      iceMesh.setMatrixAt(ni, dummy.matrix); iceMesh.setColorAt(ni, tmpColor); ni++;
    } else {
      // white-yellow at the nozzle, orange in the middle, deep red as it dies out
      tmpColor.setRGB(1 * fade, (f < .35 ? .95 - f * 1.3 : .5 - (f - .35) * .7) * fade, (f < .2 ? .45 - f * 2 : .05) * fade);
      flameMesh.setMatrixAt(nf, dummy.matrix); flameMesh.setColorAt(nf, tmpColor); nf++;
    }
  }
  flameMesh.count = nf; iceMesh.count = ni;
  for (const m of [flameMesh, iceMesh]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

// Spiker projectiles use a Diep.io-style triangular XP polygon: a broad, flat
// triangular footprint with real thickness. The darker base forms a visible rim.
const spikeBodyGeometry = new THREE.CylinderGeometry(.60, .60, .34, 3).translate(0, .34, 0);
const spikeRimGeometry = new THREE.CylinderGeometry(.66, .66, .42, 3).translate(0, .21, 0);
const spikeMesh = new THREE.InstancedMesh(
  spikeBodyGeometry,
  new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  CFG.MAX_BULLETS
);
const spikeRimMesh = new THREE.InstancedMesh(
  spikeRimGeometry,
  new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  CFG.MAX_BULLETS
);
for (const mesh of [spikeMesh, spikeRimMesh]) {
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.setColorAt(0, new THREE.Color(0xffffff));      // colour is set per spike (team)
  scene.add(mesh);
}

const sqBody = new THREE.BoxGeometry(1.0, .34, 1.0).translate(0, .34, 0), sqRim = new THREE.BoxGeometry(1.14, .42, 1.14).translate(0, .21, 0);
const squareMesh = new THREE.InstancedMesh(sqBody, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), CFG.MAX_BULLETS);
const squareRimMesh = new THREE.InstancedMesh(sqRim, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), CFG.MAX_BULLETS);
for (const mesh of [squareMesh, squareRimMesh]) { mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, new THREE.Color(0xffffff)); scene.add(mesh); }

function syncBullets() {
  const r2 = (G.render + 4) * (G.render + 4), now = performance.now();
  let n = 0, m = 0, sp = 0, sqn = 0;
  for (const b of bullets) {
    const dx = b.x - player.px, dz = b.z - player.pz;
    if (dx * dx + dz * dz > r2) continue;
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    if (b.fx === 4) {                                  // a square: slides out and spins like a spike, but blocky
      const age = b.born !== undefined ? (now - b.born) / 1000 : (b.age || 0);
      dummy.position.y = .02;
      dummy.rotation.set(0, (b.rot || 0) + L.SPIKE.SPIN * (1 - Math.exp(-L.SPIKE.DRAG * age)) / L.SPIKE.DRAG, 0);
      dummy.scale.setScalar(b.size);
      dummy.updateMatrix();
      tmpColor.set((isMine(b) ? BLUE : RED).shot);
      squareMesh.setMatrixAt(sqn, dummy.matrix); squareMesh.setColorAt(sqn, tmpColor);
      squareRimMesh.setMatrixAt(sqn, dummy.matrix); squareRimMesh.setColorAt(sqn, tmpColor.multiplyScalar(.6));
      sqn++;
      continue;
    }
    if (b.fx === 3) {                                  // a spike
      const age = b.born !== undefined ? (now - b.born) / 1000 : (b.age || 0);          // online spikes are timed here, offline ones count their own age
      const spin = L.SPIKE.SPIN * (1 - Math.exp(-L.SPIKE.DRAG * age)) / L.SPIKE.DRAG;     // spins hard at launch and settles as the spike brakes
      dummy.position.y = .02;
      dummy.rotation.set(0, (b.rot || 0) + spin, 0);
      // Same solid triangular XP-polygon silhouette, with noticeable thickness.
      dummy.scale.setScalar(b.size);
      dummy.updateMatrix();
      spikeMesh.setMatrixAt(sp, dummy.matrix);
      tmpColor.set((isMine(b) ? BLUE : RED).shot);
      spikeMesh.setColorAt(sp, tmpColor);
      spikeRimMesh.setColorAt(sp, tmpColor.multiplyScalar(.6));
      dummy.scale.setScalar(b.size);
      dummy.updateMatrix();
      spikeRimMesh.setMatrixAt(sp, dummy.matrix);
      sp++;
      continue;
    }
    if (b.fx) {
      // how far through its life this bullet is (0 new .. 1 gone): offline bullets count their life down, online ones are timed here
      const f = b.born !== undefined ? Math.min(1, (now - b.born) / 1000 / Math.max(.1, b.life0 || .5)) : 1 - b.life / Math.max(.1, b.life0 || 1);
      if (b.fx === 1) {
        dummy.scale.setScalar(b.size * (.55 + f * 1.1) * (1 + .18 * Math.sin(now * .05 + b.id * 7)));
        tmpColor.copy(FIRE_A).lerp(FIRE_B, Math.min(1, f * 1.2));
      } else {
        dummy.scale.setScalar(b.size * (1 + .08 * Math.sin(now * .02 + b.id)));
        tmpColor.copy(ICE_A).lerp(ICE_B, .5 + .5 * Math.sin(now * .01 + b.id * 3));
      }
      dummy.updateMatrix();
      fxMesh.setMatrixAt(m, dummy.matrix);
      fxMesh.setColorAt(m, tmpColor);
      m++;
      continue;
    }
    dummy.scale.setScalar(b.size * (b.vs || 1));
    dummy.updateMatrix();
    bulletMesh.setMatrixAt(n, dummy.matrix);
    tmpColor.set((isMine(b) ? BLUE : RED).shot);
    bulletMesh.setColorAt(n, tmpColor);
    n++;
  }
  bulletMesh.count = n;
  bulletMesh.instanceMatrix.needsUpdate = true;
  bulletMesh.instanceColor.needsUpdate = true;
  fxMesh.count = m;
  fxMesh.instanceMatrix.needsUpdate = true;
  fxMesh.instanceColor.needsUpdate = true;
  spikeMesh.count = spikeRimMesh.count = sp;
  spikeMesh.instanceMatrix.needsUpdate = true;
  spikeMesh.instanceColor.needsUpdate = spikeRimMesh.instanceColor.needsUpdate = true;
  spikeRimMesh.instanceMatrix.needsUpdate = true;
  squareMesh.count = squareRimMesh.count = sqn;
  squareMesh.instanceMatrix.needsUpdate = squareRimMesh.instanceMatrix.needsUpdate = true;
  squareMesh.instanceColor.needsUpdate = squareRimMesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Pop effects (like Roblox Tank Game): the thing swells a little, turns see-through and vanishes
// ---------------------------------------------------------------------------
const fxActive = [];
const easeOut = (t) => 1 - (1 - t) * (1 - t) * (1 - t);
const fadeMat = (hex) => new THREE.MeshLambertMaterial({ color: hex, transparent: true, depthWrite: false });

function spawnShapePop(e) {
  const sm = shapeMeshes[e.k];
  let fx = sm.pool.pop();
  if (!fx) {
    if (sm.made >= 28) return;
    sm.made++;
    const g = new THREE.Group();
    const mBody = fadeMat(sm.cMain), mRim = fadeMat(sm.cRim);
    const body = new THREE.Mesh(sm.gBody, mBody), rim = new THREE.Mesh(sm.gRim, mRim);
    const d = 2 * sm.r;
    body.scale.set(d, 1, d);
    rim.scale.set(d * 1.12, 1, d * 1.12);
    g.add(rim, body);
    scene.add(g);
    fx = { kind: 'shape', g, mats: [mBody, mRim], sm, age: 0, dur: .26 };
  }
  fx.age = 0;
  fx.g.position.set(e.x, 0, e.z);
  fx.g.rotation.y = e.rot;
  fx.g.scale.setScalar(1);
  fx.g.visible = true;
  fx.mats[0].opacity = fx.mats[1].opacity = 1;
  fxActive.push(fx);
}

const bulletPopGeo = new THREE.SphereGeometry(.5, 10, 8);
const spikePopGeo = new THREE.CylinderGeometry(.60, .60, .42, 3).translate(0, .21, 0);
const bulletPopPool = [], spikePopPool = []; let bulletPopMade = 0, spikePopMade = 0;
function spawnBulletPop(e) {
  const spike = !!e.spike, pool = spike ? spikePopPool : bulletPopPool;
  let fx = pool.pop();
  if (!fx) {
    if (spike ? spikePopMade >= 150 : bulletPopMade >= 150) return;
    if (spike) spikePopMade++; else bulletPopMade++;
    const mat = fadeMat(0xffffff);
    const mesh = new THREE.Mesh(spike ? spikePopGeo : bulletPopGeo, mat);
    scene.add(mesh);
    fx = { kind: spike ? 'spikeBullet' : 'bullet', mesh, mat, age: 0, dur: .17, size: 1 };
  }
  fx.age = 0; fx.size = e.size;
  fx.mat.color.set((e.src === player.id ? BLUE : RED).shot);
  fx.mat.opacity = .9;
  fx.mesh.position.set(e.x, spike ? .02 : e.y, e.z);
  fx.mesh.rotation.set(0, 0, 0);
  fx.mesh.scale.setScalar(e.size);
  fx.mesh.visible = true;
  fxActive.push(fx);
}

const tankPopGeo = new THREE.CylinderGeometry(1, 1, .9, 28).translate(0, .45, 0);
const tankPopPool = []; let tankPopMade = 0;
function spawnTankPop(e) {
  let fx = tankPopPool.pop();
  if (!fx) {
    if (tankPopMade >= 12) return;
    tankPopMade++;
    const mat = fadeMat(0xffffff);
    const mesh = new THREE.Mesh(tankPopGeo, mat);
    scene.add(mesh);
    fx = { kind: 'tank', mesh, mat, age: 0, dur: .5, r: 1 };
  }
  fx.age = 0; fx.r = e.r;
  fx.mat.color.set((e.src === player.id ? BLUE : RED).dome);
  fx.mat.opacity = .85;
  fx.mesh.position.set(e.x, 0, e.z);
  fx.mesh.scale.set(e.r, 1, e.r);
  fx.mesh.visible = true;
  fxActive.push(fx);
}

// Railgun beam: a bright core inside a wider glow, shrinking and fading in under half a second
const beamGeo = new THREE.CylinderGeometry(.5, .5, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5);   // 1 long, starts at z = 0
const beamPool = [];
function spawnBeam(e) {
  let fx = beamPool.pop();
  if (!fx) {
    const g = new THREE.Group();
    const mk = (hex) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const outerMat = mk(0xffffff), innerMat = mk(0xffffff);
    const outer = new THREE.Mesh(beamGeo, outerMat), inner = new THREE.Mesh(beamGeo, innerMat);
    g.add(outer, inner);
    scene.add(g);
    fx = { kind: 'beam', g, outer, inner, outerMat, innerMat, age: 0, dur: .45 };
  }
  fx.age = 0;
  fx.wk = (e.w || 1.25) / 1.25;                       // beams can be thicker or thinner (Double / Triple Railgun)
  fx.outerMat.color.set((e.src === player.id ? BLUE : RED).shot);
  fx.g.position.set(e.x, 1, e.z);
  fx.g.rotation.y = e.aim;
  fx.g.scale.set(1, 1, Math.max(1, e.len));
  fx.g.visible = true;
  fxActive.push(fx);
}

function updateFx(dt) {
  for (let i = fxActive.length - 1; i >= 0; i--) {
    const fx = fxActive[i];
    fx.age += dt;
    const t = fx.age / fx.dur;
    if (t >= 1) {
      if (fx.kind === 'shape') { fx.g.visible = false; fx.sm.pool.push(fx); }
      else if (fx.kind === 'beam') { fx.g.visible = false; beamPool.push(fx); }
      else if (fx.kind === 'bullet') { fx.mesh.visible = false; bulletPopPool.push(fx); }
      else if (fx.kind === 'spikeBullet') { fx.mesh.visible = false; spikePopPool.push(fx); }
      else { fx.mesh.visible = false; tankPopPool.push(fx); }
      fxActive.splice(i, 1);
      continue;
    }
    const e = easeOut(t);
    if (fx.kind === 'shape') {
      fx.g.scale.setScalar(1 + .55 * e);
      fx.mats[0].opacity = fx.mats[1].opacity = 1 - t;
    } else if (fx.kind === 'beam') {
      const k = 1 - t;
      fx.outer.scale.set((.35 + 2.6 * k * k) * fx.wk, (.35 + 2.6 * k * k) * fx.wk, 1);
      fx.inner.scale.set((.12 + .9 * k) * fx.wk, (.12 + .9 * k) * fx.wk, 1);
      fx.outerMat.opacity = k * .6;
      fx.innerMat.opacity = Math.min(1, k * 1.6);
    } else if (fx.kind === 'bullet' || fx.kind === 'spikeBullet') {
      fx.mesh.scale.setScalar(fx.size * (1 + 1.3 * e));
      fx.mat.opacity = (1 - t) * .9;
    } else {
      const s = fx.r * (1 + .8 * e);
      fx.mesh.scale.set(s, 1 + .5 * e, s);
      fx.mat.opacity = (1 - t) * .85;
    }
  }
}

const railFx = new Map();      // tank id -> { t0, dur }: a railgun that just fired and is charging up for its next shot
// Turn this frame's simulation events into pops and sounds.
function handleEvents() {
  for (const e of L.events) {
    const dist = e.x === undefined ? 0 : Math.hypot(e.x - player.px, e.z - player.pz);
    const near = Math.pow(Math.max(0, 1 - dist / (G.render * .85)), 1.5);
    const mine = e.src === player.id;
    const vol = mine ? 1 : near * .8;
    switch (e.t) {
      case 'shapePop': spawnShapePop(e); Snd.shapePop(Math.min(e.k, 4), vol); break;      // (audio.js only knows the first five shape sizes)
      case 'bulletPop': spawnBulletPop(e); Snd.bulletPop(vol); break;
      case 'tankPop': spawnTankPop(e); Snd.tankPop(vol); break;
      case 'hit': Snd.hit(vol); break;
      case 'shot': Snd.shot(e.heavy, e.rapid, mine ? 1 : vol * .08); break;      // other tanks' guns are very quiet
      case 'beam': {
        spawnBeam(e); Snd.beam(mine ? 1 : vol * .8);
        const bt = tanks.find((t) => t.id === e.src);                                   // start this tank's charge-up whine (it fills while the shot cools down)
        railFx.set(e.src, { t0: performance.now(), dur: Math.max(.3, (bt && bt.railCooldown) || 1.5) * 1000, x: e.x, z: e.z });
        break;
      }
      case 'clash': Snd.clash(vol * .6); break;
      case 'levelUp': Snd.levelUp(); break;
      case 'evolve': Snd.evolve(); break;
      case 'reset': Snd.reset(); break;
      default: break;
    }
  }
  L.events.length = 0;
}

// ---------------------------------------------------------------------------
// Tanks (Roblox Tank Game look: round coloured body, scalloped rim, raised contrasting cap)
// ---------------------------------------------------------------------------
const matCache = new Map();
const mat = (hex) => {
  let m = matCache.get(hex);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: hex }); matCache.set(hex, m); }
  return m;
};
const spikeMatCache = new Map();
const spikeMat = (v) => {                       // flat-shaded grey metal so every face of a spike catches the light differently
  let m = spikeMatCache.get(v);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: L.hsv(220, .08, v), flatShading: true }); spikeMatCache.set(v, m); }
  return m;
};
const geoCache = new Map();
const geo = (key, make) => {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
};
function addCyl(parent, r, h, seg, hex, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo(`c${r}|${h}|${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg)), mat(hex));
  m.position.set(x, y + h / 2, z);
  parent.add(m);
  return m;
}

// ---- melee (Grinder path) look: a dome on a hex plate, with blades around it. Everything around the dome spins. ----
//   hex = radius of the hex plate (0 = none)   blades = how many   len = blade reach   w = blade width at the root   sweep = how far the tip curves   spin = turn speed
const MELEE_LOOK = {
  grinder:      { hex: 1.5, blades: 0 },
  shredder:     { hex: 1.5, blades: 4, len: 1.7, w: .42, sweep: .25 },
  fuse:         { hex: 0,   blades: 3, len: 1.9, w: .46, sweep: .35, spin: 3.2 },
  sharp:        { hex: 1.5, blades: 5, len: 1.8, w: .4,  sweep: .25 },
  athena:       { hex: 0,   blades: 6, len: 1.9, w: .4,  sweep: .3,  spin: 3.2 },
  ares:         { hex: 0,   blades: 6, len: 2,   w: .46, sweep: .2 },
  apollo:       { hex: 0,   blades: 7, len: 2.1, w: .44, sweep: .3,  spin: 3.6 },
  megaShredder: { hex: 1.6, blades: 7, len: 1.9, w: .62, sweep: .15, spin: 1.8 },
  shuriken:     { hex: 0,   blades: 4, len: 2.1, w: .75, sweep: .55, spin: 5 },
  turbine:      { hex: 0,   blades: 6, len: 2.3, w: .36, sweep: .5,  spin: 4.5 },
  artemis:      { hex: 0,   blades: 8, len: 2.3, w: .4,  sweep: .35, spin: 4 },
};
const meleeLook = (key, c) => ({ hex: 0, blades: Math.min(8, c.spikes || 0), len: 1.9, w: .4, sweep: .3, spin: 2.4, ...(MELEE_LOOK[key] || {}) });
const BLADE_R0 = .55;                         // blades start under the dome

// team colours: YOU are blue (tank and bullets), everyone else is red. Only this screen decides it.
const BLUE = { tube: '#79b4f2', band: '#3f78c9', rim: '#b9dcff', bore: '#0d1a36', edge: '#23528f', base: '#3f78c9', notch: '#2d66b8', dome: '#2f86f5', shot: '#2f86f5' };
const RED = { tube: '#f28a84', band: '#c93f3f', rim: '#ffc4bd', bore: '#360d0d', edge: '#8f2323', base: '#c93f3f', notch: '#b82d2d', dome: '#e8231c', shot: '#f0352d' };
const DARK = { tube: '#1c1724', band: '#e236d8', rim: '#3a3046', bore: '#05030a' };
const cannonLook = (key, c, team) => c.rail ? DARK : key === 'mammoth' ? { ...team, band: '#8d96a3' } : team;
const isMine = (b) => !!b.own || b.owner === player;
const hexNum = (h) => parseInt(h.slice(1), 16);

const DEFAULT_BODY = [['outline', 1.175, .35, null], ['platform', 1.02, .55, null], ['notches', .27, .5, null, 12, .98], ['dome', .86, .85, null]];

function buildTankView(t) {
  const g = new THREE.Group();
  const team = t === player ? BLUE : RED;
  const base = new THREE.Group();            // the normal gun-tank body (hidden on melee tanks, which get a dome instead)
  g.add(base);
  // the main body is a list of parts the editor can change: [type, size, height, colour or null, count, ring distance]
  for (const [type, size, h, color, count = 12, dist = .98] of CLASSES[t.cls]?.bodyParts || DEFAULT_BODY) {
    if (type === 'outline') addCyl(base, size, h, 32, hexNum(color || team.edge));
    else if (type === 'platform') addCyl(base, size, h, 32, hexNum(color || team.base));
    else if (type === 'notches') for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2; addCyl(base, size, h, 10, hexNum(color || team.notch), Math.cos(a) * dist, 0, Math.sin(a) * dist); }
    else if (type === 'dome') {
      const top = new THREE.Mesh(geo('bodyDome', () => new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), mat(hexNum(color || team.dome)));
      top.scale.set(size, h, size); top.position.y = .25; base.add(top);
    }
  }
  const dome = new THREE.Group();            // melee body: a smooth dome in the tank's colour
  const domeMesh = new THREE.Mesh(geo('meleeDome', () => new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2)), mat(hexNum(team.dome)));
  domeMesh.scale.set(.98, .78, .98); domeMesh.position.y = .3;
  const domeRim = new THREE.Mesh(geo('meleeDomeRim', () => new THREE.CylinderGeometry(1.04, 1.1, .3, 36)), mat(hexNum(team.edge)));
  domeRim.position.y = .15;
  dome.add(domeRim, domeMesh); dome.visible = false;
  g.add(dome);
  const pivot = new THREE.Group();           // barrels rotate with this
  pivot.position.y = .55;
  g.add(pivot);
  const spikes = new THREE.Group();          // rammer spikes spin with this
  spikes.position.y = .45;
  g.add(spikes);
  const shield = new THREE.Group();
  const shieldMat = new THREE.MeshBasicMaterial({ color: 0x55caff, transparent: true, opacity: .2, wireframe: true, depthWrite: false });
  const shieldShell = new THREE.Mesh(geo('spawnShieldShell', () => new THREE.SphereGeometry(1.48, 24, 16)), shieldMat);
  shieldShell.scale.y = .62;
  const shieldRing = new THREE.Mesh(geo('spawnShieldRing', () => new THREE.TorusGeometry(1.28, .07, 8, 48).rotateX(Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x55caff, transparent: true, opacity: .75, depthWrite: false }));
  shieldRing.position.y = .12;
  shield.add(shieldShell, shieldRing);
  shield.visible = false;
  g.add(shield);

  // Billboard countdown above the tank while its spawn protection is active.
  const shieldCanvas = document.createElement('canvas');
  shieldCanvas.width = 256; shieldCanvas.height = 80;
  const shieldCtx = shieldCanvas.getContext('2d');
  const shieldTexture = new THREE.CanvasTexture(shieldCanvas);
  shieldTexture.colorSpace = THREE.SRGBColorSpace;
  const shieldLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: shieldTexture, transparent: true, depthWrite: false }));
  shieldLabel.scale.set(2.5, .78, 1);
  shieldLabel.position.set(0, 2.55, 0);
  shieldLabel.visible = false;
  g.add(shieldLabel);
  scene.add(g);
  return { g, base, dome, pivot, spikes, shield, shieldMat, shieldRing, shieldLabel, shieldCtx, shieldTexture, shieldSecond: -1, ver: -1, spin: 0 };
}

const plateOf = (a) => Array.isArray(a) ? [a[0] || 0, a[1] || 44, a[2] || 1.15, a[3] || 1.55, a[4] || null] : [a, 44, 1.15, 1.55, null];
const blockOf = (b) => [b[0] || 'box', b[1] || 0, b[2] || 0, b[3] || 1, b[4] || 1, b[5] || 0, b[6] || null, b[7] || .3];
function blockShape(type) {                       // every shape fits in a 1 x 1 square; the front is +y
  const s = new THREE.Shape(), poly = (pts) => pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)), ring = (n, f) => poly(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, r = f(i); return [Math.sin(a) * r, Math.cos(a) * r]; }));
  if (type === 'disc') s.absarc(0, 0, .5, 0, Math.PI * 2, false);
  else if (type === 'ring') { s.absarc(0, 0, .5, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, .3, 0, Math.PI * 2, true); s.holes.push(h); }
  else if (type === 'half') { s.absarc(0, -.25, .5, 0, Math.PI, false); }
  else if (type === 'tri') poly([[-.5, -.5], [.5, -.5], [0, .5]]);
  else if (type === 'diamond') poly([[0, -.5], [.5, 0], [0, .5], [-.5, 0]]);
  else if (type === 'hex') ring(6, () => .5);
  else if (type === 'star') ring(10, (i) => (i % 2 ? .22 : .5));
  else if (type === 'gear') ring(32, (i) => (i % 4 < 2 ? .5 : .4));
  else poly([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]);
  return s;
}

function buildBarrels(v, t) {
  while (v.pivot.children.length) v.pivot.remove(v.pivot.children[0]);
  while (v.spikes.children.length) v.spikes.remove(v.spikes.children[0]);
  v.orbs = []; v.lasers = [];
  const c = CLASSES[t.cls];
  const team = t === player ? BLUE : RED;
  const w = c.bw, ln = c.bl;
  const mega = c.spikeVariant === 'mega';
  for (const bd of c.barrels) {
    const off = bd[0], ang = bd[1], ww = w * (bd[3] || 1);                   // a barrel can be thicker than the class default (4th number)
    const arm = new THREE.Group();
    arm.rotation.y = ang * Math.PI / 180;
    if (mega) continue;                          // Ultraspiker: its cannons are part of the ring below
    const col = bd[5] === 'n' && c.rail ? team : cannonLook(t.cls, c, team), r = ww / 2, end = .35 + ln;
    const tube = (key, rad, len, z, hex) => {
      const m = new THREE.Mesh(geo(`${key}${rad}|${len}`, () => new THREE.CylinderGeometry(rad, rad, len, 16).rotateX(Math.PI / 2)), mat(hexNum(hex)));
      m.position.set(off, 0, z + (bd[4] || 0));
      arm.add(m);
    };
    if (bd[5] === 'sq') {                         // square shooter: a chunky light-blue block with a big black square opening
      const wide = ww * 2.1, L1 = ln * .3, L2 = Math.max(.4, ln * .7);
      const put = (key, make, hex, z) => { const m = new THREE.Mesh(geo(key, make), mat(hexNum(hex))); m.position.set(off, 0, z + (bd[4] || 0)); arm.add(m); };
      put(`sqNeck${ww}|${L1}`, () => new THREE.BoxGeometry(ww * .9, ww * .9, L1), team.band, .35 + L1 / 2);
      put(`sqBlock${wide}|${L2}`, () => new THREE.BoxGeometry(wide, wide, L2), team.tube, .35 + L1 + L2 / 2);
      put(`sqFrame${wide}`, () => new THREE.BoxGeometry(wide * 1.06, wide * 1.06, .1), team.rim, .35 + L1 + L2 + .02);
      put(`sqHole${wide}`, () => new THREE.BoxGeometry(wide * .74, wide * .74, .06), team.bore, .35 + L1 + L2 + .08);
      v.pivot.add(arm); continue;
    }
    if (bd[5] === 'tri') {                        // spike shooter: thin neck like a normal cannon, flaring into a wide square end
      const L1 = ln * .45, L2 = ln * .35, L3 = Math.max(.18, ln * .2), wide = ww * 1.9;
      const put = (key, make, hex, z) => { const m = new THREE.Mesh(geo(key, make), mat(hexNum(hex))); m.position.set(off, 0, z + (bd[4] || 0)); arm.add(m); };
      put(`spkNeck${ww}|${L1}`, () => new THREE.BoxGeometry(ww * .9, ww * .9, L1), team.notch, .35 + L1 / 2);
      put(`spkFlare${ww}|${L2}`, () => new THREE.CylinderGeometry(wide / Math.SQRT2, ww * .9 / Math.SQRT2, L2, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), team.notch, .35 + L1 + L2 / 2);
      put(`spkEnd${ww}|${L3}`, () => new THREE.BoxGeometry(wide, wide, L3), team.edge, .35 + L1 + L2 + L3 / 2);
      put(`spkHole${ww}`, () => new THREE.BoxGeometry(wide * .62, wide * .62, .04), team.bore, .35 + L1 + L2 + L3 + .02);
      v.pivot.add(arm); continue;
    }
    tube('tube', r * 1.12, ln, .35 + ln / 2, col.tube);
    if (c.rail || t.cls === 'mammoth') tube('band', r * 1.22, .16, .35 + ln * .55, col.band);   // only the special ones are striped
    tube('rim', r * 1.12, .05, end + .02, col.rim);
    tube('bore', r * .72, .02, end + .05, col.bore);
    v.pivot.add(arm);
  }
  if (mega) {                                     // thick blue ring of stubby cannons, pale top ring, jagged red centre
    const flat = (key, make, hex, y) => { const m = new THREE.Mesh(geo(key, make), mat(hex)); m.position.y = y; v.pivot.add(m); };
    flat('usRing', () => new THREE.CylinderGeometry(1.55, 1.65, .6, 32), hexNum(team.base), -.1);
    flat('usTop', () => new THREE.CylinderGeometry(1.22, 1.32, .2, 32), hexNum(team.rim), .28);
    flat('usWell', () => new THREE.CylinderGeometry(1, 1, .1, 32), hexNum(team.edge), .36);
    const splat = geo('usSplat', () => {
      const sh = new THREE.Shape();
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, rr = i % 2 ? .66 : (i % 4 ? .95 : 1.14); sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      return new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: false }).rotateX(-Math.PI / 2);
    });
    flat('usSplat', () => splat, hexNum(team.dome), .4);
    const hub = new THREE.Mesh(geo('usHub', () => new THREE.SphereGeometry(.62, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), mat(hexNum(team.dome)));
    hub.scale.y = .6; hub.position.y = .45; v.pivot.add(hub);
    for (const bd of c.barrels) {
      const arm = new THREE.Group();
      arm.rotation.y = bd[1] * Math.PI / 180;
      const block = new THREE.Mesh(geo('usBlock', () => new THREE.BoxGeometry(.5, .5, .5)), mat(hexNum(team.notch)));
      const hole = new THREE.Mesh(geo('usHole', () => new THREE.BoxGeometry(.32, .3, .04)), mat(hexNum(team.bore)));
      block.position.z = 1.66; hole.position.z = 1.92;
      arm.add(block, hole); v.pivot.add(arm);
    }
  }
  if (c.rail) {                                  // railgun: every barrel gets its own glowing orb and thin aiming laser (Double / Triple Railgun fire one beam per barrel)
    const tipZ = .35 + ln;
    for (const bd of c.barrels) {
      const off = bd[0], ang = bd[1];
      const arm = new THREE.Group();
      arm.rotation.y = ang * Math.PI / 180;
      const orb = new THREE.Mesh(geo('orb', () => new THREE.SphereGeometry(.5, 14, 10)),
        new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: .8, depthWrite: false }));
      orb.position.set(off, 0, tipZ + .15);
      orb.userData.k = bd[3] || 1;
      const laser = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xff5a4f, transparent: true, opacity: 0, depthWrite: false }));
      laser.position.set(off, 0, tipZ);
      arm.add(orb, laser);
      v.pivot.add(arm);
      v.orbs.push(orb); v.lasers.push(laser);
    }
  }
  // armour plates: [degrees from the front, width°, inner radius, outer radius, colour or null]  (a plain number is the old default plate)
  for (const a of c.armor || []) {
    const [deg, span, rin, rout, color] = plateOf(a), mid = 90 - deg;
    const plate = geo(`armor${deg}|${span}|${rin}|${rout}`, () => {
      const a0 = (mid - span / 2) * Math.PI / 180, a1 = (mid + span / 2) * Math.PI / 180, sh = new THREE.Shape();
      sh.absarc(0, 0, rout, a0, a1, false);
      sh.absarc(0, 0, rin, a1, a0, true);
      return new THREE.ExtrudeGeometry(sh, { depth: .42, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, .05, 0);
    });
    v.pivot.add(new THREE.Mesh(plate, mat(hexNum(color || team.edge))));
  }
  // free blocks: [shape, x, z, width, length, turn°, colour or null, height]
  (c.blocks || []).forEach((b, i) => {
    const [shape, x, z, sx, sz, turn, color, h] = blockOf(b);
    const g = geo(`block_${shape}`, () => new THREE.ExtrudeGeometry(blockShape(shape), { depth: 1, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 1, 0));
    const m = new THREE.Mesh(g, mat(hexNum(color || team.base)));
    m.position.set(x, -.45 + i * .012, z); m.rotation.y = turn * Math.PI / 180; m.scale.set(sx, h, sz);
    v.pivot.add(m);
  });
  // Melee tanks (no barrels): dome body, plus a hex plate and curved blades that spin around it.
  const melee = c.barrels.length === 0;
  v.base.visible = !melee && !mega;
  v.dome.visible = melee;
  v.spinSpeed = 2.4;
  if (melee) {
    const lk = meleeLook(t.cls, c);
    v.spinSpeed = lk.spin;
    const steel = hexNum(team.base), steelDark = hexNum(team.edge);
    if (lk.hex > 0) {                           // beveled hex plate: dark outer ring, lighter top
      const h1 = new THREE.Mesh(geo(`hexA${lk.hex}`, () => new THREE.CylinderGeometry(lk.hex, lk.hex, .22, 6)), mat(steelDark));
      h1.position.y = -.05;
      const h2 = new THREE.Mesh(geo(`hexB${lk.hex}`, () => new THREE.CylinderGeometry(lk.hex * .86, lk.hex * .9, .3, 6)), mat(steel));
      h2.position.y = .0;
      v.spikes.add(h1, h2);
    }
    if (lk.blades > 0) {
      const key = `blade${lk.len}|${lk.w}|${lk.sweep}`;
      const bladeGeo = geo(key, () => {         // flat curved blade, root wide, tip pointed and swept sideways
        const sh = new THREE.Shape(), r0 = BLADE_R0, e = lk.len, w = lk.w, sw = lk.sweep;
        sh.moveTo(r0, w / 2);
        sh.quadraticCurveTo(r0 + (e - r0) * .55, w * .5 + sw * .35, e, sw);
        sh.quadraticCurveTo(r0 + (e - r0) * .5, -w * .55 + sw * .05, r0, -w / 2);
        sh.closePath();
        return new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: false }).rotateX(-Math.PI / 2);
      });
      for (let i = 0; i < lk.blades; i++) {
        const arm = new THREE.Group();
        arm.rotation.y = (i / lk.blades) * Math.PI * 2;
        const edge = new THREE.Mesh(bladeGeo, mat(steelDark));      // slightly bigger dark copy underneath = outline
        edge.scale.set(1.04, 1, 1.28); edge.position.y = -.07;
        const blade = new THREE.Mesh(bladeGeo, mat(steel));
        blade.position.y = -.03;
        arm.add(edge, blade);
        v.spikes.add(arm);
      }
    }
  }
}

const views = new Map();
function syncTanks(dt) {
  const current = new Set(tanks);
  for (const [t, v] of views) if (!current.has(t)) { scene.remove(v.g); views.delete(t); }
  for (const t of tanks) {
    let v = views.get(t);
    if (!v) { v = buildTankView(t); views.set(t, v); }
    if (v.ver !== t.clsVer) { buildBarrels(v, t); v.ver = t.clsVer; }
    v.g.visible = t.shown;
    if (!t.shown) continue;
    v.g.position.set(t.px, 0, t.pz);
    v.g.scale.setScalar(t.sizeF);
    v.pivot.rotation.y = t.aim;
    const shieldRemaining = Math.max(0, t.shieldUntil - G.t);
    const protectedNow = shieldRemaining > 0;
    v.shield.visible = protectedNow;
    v.shieldLabel.visible = protectedNow;
    if (protectedNow) {
      const pulse = .5 + .5 * Math.sin(performance.now() * .006);
      v.shieldMat.opacity = .13 + pulse * .12;
      v.shieldRing.material.opacity = .5 + pulse * .35;
      v.shieldRing.scale.setScalar(1 + pulse * .035);
      const seconds = Math.ceil(shieldRemaining);
      if (seconds !== v.shieldSecond) {
        v.shieldSecond = seconds;
        const ctx = v.shieldCtx;
        ctx.clearRect(0, 0, 256, 80);
        ctx.fillStyle = 'rgba(5, 42, 76, 0.82)';
        ctx.beginPath(); ctx.roundRect(8, 8, 240, 64, 18); ctx.fill();
        ctx.strokeStyle = '#65d5ff'; ctx.lineWidth = 5; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`SHIELD ${seconds}s`, 128, 41);
        v.shieldTexture.needsUpdate = true;
      }
    } else {
      v.shieldSecond = -1;
    }
    if (v.orbs && v.orbs.length) {
      const wd = t.wind || 0, ready = !!t.railReady;       // the orb swells while you charge up (hold fire); the lasers show while a shot is ready or charging
      for (const orb of v.orbs) {
        orb.visible = wd > .02 || ready;
        if (orb.visible) {
          orb.scale.setScalar((.2 + wd * 1.0) * orb.userData.k * (1 + .12 * Math.sin(performance.now() * .04 * (1 + 3 * wd))));
          orb.material.opacity = .35 + .65 * wd;
          orb.material.color.setHex(wd > .9 ? 0xffffff : 0x9ff3ff);
        }
      }
      for (const laser of v.lasers) {
        laser.visible = (ready || wd > 0) && t.beamLen > 1;
        if (laser.visible) {                       // the group is scaled by the tank size, so undo that for the laser
          const w = (.14 + .22 * wd) / t.sizeF;
          laser.scale.set(w, w, (t.beamLen - 1.5) / t.sizeF);
          laser.material.opacity = .22 + .55 * wd;
        }
      }
    }
    if (v.spikes.children.length) { v.spin += dt * (v.spinSpeed || 2.4); v.spikes.rotation.y = v.spin; }
  }
}

// ---------------------------------------------------------------------------
// Name + level tags above every tank (HTML elements moved to the tank's screen position)
// ---------------------------------------------------------------------------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tagBox = $('tags');
const tagMap = new Map();
const tagV = new THREE.Vector3();
function syncTags() {
  const current = new Set(tanks);
  for (const [t, tg] of tagMap) if (!current.has(t)) { tg.el.remove(); tagMap.delete(t); }
  const W = window.innerWidth, H = window.innerHeight;
  for (const t of tanks) {
    let tg = tagMap.get(t);
    if (!tg) {
      const el = document.createElement('div');
      el.className = 'tag' + (t === player ? ' me' : '');
      tagBox.appendChild(el);
      tg = { el, key: '', vis: true };
      tagMap.set(t, tg);
    }
    const key = t.label + '|' + t.level + '|' + (t.verified ? 1 : 0);
    if (tg.key !== key) { tg.key = key; tg.el.innerHTML = `<span class="nm">${esc(t.label)}${t.verified ? Menu.VERIFIED : ''}</span><span class="lv">Lv ${t.level}</span>`; }
    let vis = t.shown;
    if (vis) {
      tagV.set(t.px, 1.2 * t.sizeF + .9, t.pz).project(camera);
      vis = tagV.z < 1 && Math.abs(tagV.x) < 1.1 && Math.abs(tagV.y) < 1.1;
      if (vis) tg.el.style.transform = `translate(${((tagV.x * .5 + .5) * W).toFixed(1)}px, ${((-tagV.y * .5 + .5) * H).toFixed(1)}px) translate(-50%, -100%)`;
    }
    if (vis !== tg.vis) { tg.vis = vis; tg.el.style.display = vis ? '' : 'none'; }
  }
}

// ---------------------------------------------------------------------------
// Health bars: pooled sprites, only for damaged things you can see
// ---------------------------------------------------------------------------
const barPool = [];
function getBar(i) {
  if (!barPool[i]) {
    const opts = { fog: false, depthTest: false, depthWrite: false, transparent: true };
    const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x12141f, ...opts }));
    const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x5ee27a, ...opts }));
    bg.center.set(0, .5); fg.center.set(0, .5);
    bg.renderOrder = 10; fg.renderOrder = 11;
    scene.add(bg, fg);
    barPool[i] = { bg, fg };
  }
  return barPool[i];
}
let barsUsed = 0;
function placeBar(i, x, z, back, width, pct, fwd, right) {
  const b = getBar(i);
  const px = x - fwd.x * back - right.x * width / 2, pz = z - fwd.z * back - right.z * width / 2;
  b.bg.position.set(px, .4, pz);
  b.fg.position.set(px, .4, pz);
  b.bg.scale.set(width + .16, .42, 1);
  b.fg.scale.set(Math.max(.01, width * pct), .3, 1);
  b.bg.visible = b.fg.visible = true;
}
function syncBars(fwd, right) {
  let i = 0;
  for (const t of tanks) {
    if (t.shown && t.hp < t.maxHp) placeBar(i++, t.px, t.pz, t.radius + .9, 2.8 * t.sizeF, Math.max(0, t.hp / t.maxHp), fwd, right);
  }
  for (const s of loaded) {
    if (s.hp < s.maxHp) placeBar(i++, s.x, s.z, s.radius + .6, s.radius * 2, Math.max(0, s.hp / s.maxHp), fwd, right);
  }
  for (let j = i; j < barsUsed; j++) barPool[j].bg.visible = barPool[j].fg.visible = false;
  barsUsed = i;
}

// ---------------------------------------------------------------------------
// Camera (orbit around the player). yaw 0 looks toward -z.
// ---------------------------------------------------------------------------
const cam = { yaw: 0, pitch: 59, dist: 49.4 };
let lastFar = 0;
function updateCamera() {
  const zoom = 1 + (player.sizeF - 1) * .7;                 // zoom out as your tank grows
  const dist = cam.dist * zoom;
  const y = cam.yaw * Math.PI / 180, p = cam.pitch * Math.PI / 180;
  const lx = Math.sin(y) * Math.cos(p), ly = -Math.sin(p), lz = -Math.cos(y) * Math.cos(p);
  // a tank design can move where the camera is centred: camAt = [sideways, forward] as seen on screen
  const [ax, az] = CLASSES[player.cls]?.camAt || [0, 0], hl = Math.hypot(lx, lz) || 1, fx = lx / hl, fz = lz / hl;
  const tx = player.px + fx * az + fz * ax, tz = player.pz + fz * az - fx * ax;
  camera.position.set(tx - lx * dist, -ly * dist, tz - lz * dist);
  camera.lookAt(tx, 0, tz);
  const want = dist + G.render + 25;
  if (Math.abs(want - lastFar) > 3) {
    lastFar = want;
    camera.far = want;
    camera.updateProjectionMatrix();
    scene.fog.near = dist + G.render * .55;
    scene.fog.far = dist + G.render;
  }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const keys = {};
const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
let shooting = false, rmb = false, shiftLock = false, spin = false, flip = false;
let phase = 'menu';                       // 'menu' | 'playing' | 'dead'
let settingsOpen = false;
let evoOpen = false;
const canvas = $('c');
const cache = new Map();

// browsers only allow sound after a click or key press
const unlockAudio = () => Snd.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('touchend', unlockAudio);      // iOS only counts touchend / click as a gesture for audio
window.addEventListener('click', unlockAudio);
window.addEventListener('keydown', unlockAudio);

// Mouse buttons use mousedown / mouseup because those fire for EVERY button. (Pointer events only report
// the first button, which made left-click act like camera control while right-click was held.)
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (touchMode) return;                            // ignore the fake mouse events browsers send after a tap
  if (e.button === 0) shooting = true;
  else if (e.button === 2) rmb = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) shooting = false;
  else if (e.button === 2) rmb = false;
});
window.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (e.buttons !== undefined) {                    // re-sync in case a button release happened outside the window
    if (!(e.buttons & 1)) shooting = false;
    if (!(e.buttons & 2)) rmb = false;
  }
  if (settingsOpen || phase === 'menu') return;
  // The camera turns ONLY with the right button (or shift lock), so left-click can keep shooting.
  // Like Roblox: dragging down moves the camera up, dragging right turns the view right.
  if (rmb || shiftLock) {
    cam.yaw += (e.movementX || 0) * sens;
    cam.pitch = clamp(cam.pitch + (e.movementY || 0) * sens, 20, 85);
  }
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 4, 20, 110);
}, { passive: false });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; shooting = false; rmb = false; });

// Shift lock: the cursor is hidden (pointer lock), the camera follows the mouse, and the tank
// shoots where the crosshair points - like Roblox.
function setShiftLock(on, quiet = false) {
  if (on === shiftLock) return;
  if (on) {
    if (phase !== 'playing' || settingsOpen) return;
    shiftLock = true;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { shiftLock = false; });
    } catch (err) { shiftLock = false; }
  } else {
    shiftLock = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  if (!quiet) Snd.toggle(shiftLock);
}
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) shiftLock = false; });
document.addEventListener('pointerlockerror', () => { shiftLock = false; });

// ---------------------------------------------------------------------------
// Touch controls: left stick moves, right stick aims AND shoots, drag the empty view to turn the camera, pinch to zoom
// ---------------------------------------------------------------------------
const touch = { mv: { x: 0, y: 0, id: null }, aim: { x: 0, y: 0, id: null }, angle: 0 };   // stick x/y are -1..1, y is down
let upgOpen = false;
const upgBox = $('upgBox');

function resetTouchAim() { touch.angle = Math.atan2(Math.sin(cam.yaw * Math.PI / 180), -Math.cos(cam.yaw * Math.PI / 180)); }

function bindStick(el, st) {
  const knob = el.querySelector('.knob'), base = el.querySelector('.base');
  let cx = 0, cy = 0, R = 50;
  const drag = (e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    st.x = dx / R; st.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const end = (e) => {
    if (e.pointerId !== st.id) return;
    st.id = null; st.x = 0; st.y = 0;
    knob.style.transform = '';
    el.classList.remove('active');
  };
  el.addEventListener('pointerdown', (e) => {
    if (!touchMode || st.id !== null) return;
    e.preventDefault();
    st.id = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const r = base.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width / 2 - 6;
    el.classList.add('active');
    drag(e);
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) drag(e); });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
bindStick($('stickMove'), touch.mv);
bindStick($('stickAim'), touch.aim);

// camera: one finger on empty space turns it, two fingers pinch-zoom
const camPtrs = new Map();
let pinch = null;
const spanOf = () => { const [a, b] = [...camPtrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || !touchMode) return;
  camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (camPtrs.size === 2) pinch = { span: Math.max(10, spanOf()), dist: cam.dist };
});
canvas.addEventListener('pointermove', (e) => {
  const p = camPtrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (settingsOpen || phase === 'menu') return;
  if (camPtrs.size >= 2 && pinch) cam.dist = clamp(pinch.dist * pinch.span / Math.max(10, spanOf()), 20, 110);
  else if (camPtrs.size === 1) { cam.yaw += dx * sens * 1.3; cam.pitch = clamp(cam.pitch + dy * sens * 1.3, 20, 85); }
});
const camEnd = (e) => { camPtrs.delete(e.pointerId); if (camPtrs.size < 2) pinch = null; };
canvas.addEventListener('pointerup', camEnd);
canvas.addEventListener('pointercancel', camEnd);

function setUpgOpen(open, quiet = false) {
  if (open === upgOpen) return;
  upgOpen = open;
  upgBox.classList.toggle('open', open);
  if (open && evoOpen) setEvoOpen(false, true);
  if (!quiet) Snd.toggle(open);
}

function setTouchMode(on) {
  if (on === touchMode) return;
  touchMode = on;
  document.body.classList.toggle('touch', on);
  if (on) setShiftLock(false, true);
  else { touch.mv.id = touch.aim.id = null; touch.mv.x = touch.mv.y = touch.aim.x = touch.aim.y = 0; setUpgOpen(false, true); }
  applyPixelRatio();
  resize();
  cache.delete('evoKey');
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') setTouchMode(true);
  else if (e.pointerType === 'mouse') setTouchMode(false);
}, true);
document.addEventListener('gesturestart', (e) => e.preventDefault());                          // iOS Safari page pinch-zoom
window.addEventListener('contextmenu', (e) => { if (touchMode) e.preventDefault(); });          // long-press menu

function toggleAuto() { if (phase !== 'playing') return; G.auto = !G.auto; Snd.toggle(G.auto); }
function toggleSpin() { if (phase !== 'playing') return; spin = !spin; Snd.toggle(spin); }
function toggleFlip() { if (phase !== 'playing') return; flip = !flip; Snd.toggle(flip); }
function toggleMap() { const hidden = $('mapWrap').classList.toggle('hidden'); Snd.toggle(!hidden); }
function toggleMute() { const m = Snd.toggleMute(); if (!m) Snd.click(); }
function setEvoOpen(open, quiet = false) {
  if (open === evoOpen) return;
  evoOpen = open;
  if (open && upgOpen) setUpgOpen(false, true);
  $('evoPanel').classList.toggle('hidden', !open);
  cache.delete('evoKey');
  if (!quiet) Snd.toggle(open);
}
function pickEvolution(c) {
  if (phase !== 'playing' || player.dead || !player.evolveOptions().includes(c)) return;
  if (Net.state.online) Net.evolve(c);            // the server does it; its answer arrives with the next snapshot
  else { player.evolve(c); if (!Acc.state.user) { inventory = cleanInventory(player.inventory); saveInventory(); } cache.delete('evoKey'); }
}
// spend an upgrade point (online it is applied right away here too; the server's next snapshot corrects it if it disagrees)
function doUpgrade(k) {
  if (player.dead || !player.upgrade(k)) return;
  if (Net.state.online) Net.upgrade(k);
  Snd.upgrade();
}

// MAX button: every point into one stat, up to the cap you have unlocked
function doUpgradeMax(k) {
  if (player.dead || !player.maxUpgrade(k)) return;
  if (Net.state.online) Net.upgradeMax(k);
  Snd.upgrade();
}

let connecting = false, awaitSpawn = false, awaitT = 0;
let hurtHp = 0, hurtMax = 0;      // last frame's health, for the damage sound
function startGame(name, mode) {
  if (mode === 'online' && !TESTING_MODE) return void startOnline(name);
  L.spawnPlayer(name);
  applyServerCaps();
  syncIdentity();
  Acc.beginRun();
  phase = 'playing';
  $('menu').classList.add('hidden');
  $('dead').classList.add('hidden');
  cam.yaw = 0;
  resetTouchAim();
  Snd.spawn();
}
// FFA Online: connect, copy the server's world, and play in it
async function startOnline(name) {
  if (connecting) return;
  connecting = true;
  Menu.setBusy(true, 'Connecting…');
  const wake = setTimeout(() => Menu.setBusy(true, 'Connecting… the server may be waking up'), 6000);   // free hosts sleep when idle
  try {
    const token = await Acc.getIdToken();                          // signed-in players prove who they are; guests just send a name
    await Net.connect(serverUrl(), { name, token });
  } catch (err) {
    clearTimeout(wake);
    const hint = !SERVER_URL && /github\.io$/.test(location.hostname) ? ' This page is on GitHub Pages: set SERVER_URL in server-config.js.' : '';
    Menu.toast(err.message + hint);
    Menu.setBusy(false); connecting = false;
    return;
  }
  clearTimeout(wake);
  Menu.setBusy(false); connecting = false;
  buildWalls();
  cache.delete('upg'); cache.delete('evoKey');
  Acc.beginRun();
  awaitSpawn = false;
  phase = 'playing';
  Menu.showMain();
  $('menu').classList.add('hidden');
  $('dead').classList.add('hidden');
  cam.yaw = 0;
  resetTouchAim();
  Snd.spawn();
}
// back to the offline world (used when leaving a server or when the connection drops)
function leaveOnline() {
  if (Acc.state.user) serverCaps = { ...player.caps };
  Net.leave();
  player.inventory = currentInventory(); if (bag) bag.sync();
  applyServerCaps();
  fetchServerInventory();
  L.initWorld();
  buildWalls();
  awaitSpawn = false;
  cache.delete('upg'); cache.delete('evoKey');
  L.G.slow = 99;
}
Net.hooks.onDisconnect = (msg) => {
  Menu.toast(msg);
  if (phase === 'playing' || phase === 'dead') { leaveOnline(); toMenu(); }
};
function respawn() {
  if (Net.state.online) {
    Net.respawn(); awaitSpawn = true; awaitT = performance.now();     // wait for the server to put us back in the world
  } else {
    L.spawnPlayer(Menu.playerName());
    syncIdentity();
  }
  Acc.beginRun();
  phase = 'playing';
  resetTouchAim();
  $('dead').classList.add('hidden');
  Snd.spawn();
}
function toMenu() {
  if (Net.state.online) leaveOnline();
  Menu.showMain();
  phase = 'menu';
  $('dead').classList.add('hidden');
  $('menu').classList.remove('hidden');
}
function toggleSettings(open) {
  settingsOpen = open === undefined ? !settingsOpen : open;
  if (settingsOpen) { setShiftLock(false, true); rmb = false; shooting = false; }
  $('settings').classList.toggle('hidden', !settingsOpen);
  if (settingsOpen) Snd.open(); else Snd.close();
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { if (bag && bag.isOpen()) bag.close(); else if (adminOpen) setAdminOpen(false); else if (!Menu.closeTopModal()) toggleSettings(); return; }
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;    // typing in a box (name, admin panel, settings)
  if (settingsOpen || Menu.modalOpen()) return;
  if (e.code === 'KeyB' && !e.repeat) { bag.toggle(); return; }
  if (bag && bag.isOpen()) return;                                        // the Bag is open: no game keys
  if (e.code === 'Space') e.preventDefault();
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Tab' && phase !== 'menu') { e.preventDefault(); if (!e.repeat) $('boardBox').classList.toggle('away'); return; }
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyT') { applyTheme(theme === 'dark' ? 'light' : 'dark'); Snd.toggle(theme === 'dark'); }
  if (e.code === 'KeyZ') toggleMap();
  if (e.code === 'KeyM') toggleMute();
  if (phase === 'playing' && !player.dead) {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') setShiftLock(!shiftLock);
    else if (e.key.length === 1 && e.key >= '1' && e.key <= '6') doUpgrade(UPGRADES[Number(e.key) - 1]);
    else if (e.key === '7' || e.key === '8' || e.key === '9') { if (evoOpen) { const o = player.evolveOptions(), i = Number(e.key) - 7; if (i < o.length) pickEvolution(o[i]); } }
    else if (e.code === 'KeyQ') setEvoOpen(!evoOpen);
    else if (e.code === 'KeyE') toggleAuto();
    else if (e.code === 'KeyR') toggleSpin();
    else if (e.code === 'KeyF') toggleFlip();
  }
  if (phase === 'dead' && (e.code === 'KeyR' || e.code === 'Enter')) respawn();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

$('respawnBtn').addEventListener('click', respawn);
$('menuBtn').addEventListener('click', toMenu);
// the lobby, sign-in pop-ups and account saving live in menu.js / accounts.js
Menu.init({ onPlay: startGame, onSettings: () => toggleSettings(true), isTouch: () => touchMode });

// every button gets a click sound and a soft hover tick (the square tool buttons make toggle sounds instead)
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (b && !b.classList.contains('tool')) Snd.click();
}, true);
let lastHover = null;
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;            // no hover ticks on touchscreens
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (b && b !== lastHover && !b.disabled) Snd.hover();
  lastHover = b;
});

// ---------------------------------------------------------------------------
// Settings panel + tool buttons
// ---------------------------------------------------------------------------
const rdRange = $('rdRange'), rdNum = $('rdNum'), sensRange = $('sensRange');
const sfxRange = $('sfxRange'), musicRange = $('musicRange');
function syncSettingsUI() {
  rdRange.value = rdNum.value = G.render;
  $('rdOut').textContent = `${G.render} units`;
  sensRange.value = Math.round(sens * 100);
  $('sensOut').textContent = `${Math.round(sens * 100)}`;
  sfxRange.value = sfxVol; $('sfxOut').textContent = `${Math.round(sfxVol)}%`;
  musicRange.value = musicVol; $('musicOut').textContent = `${Math.round(musicVol)}%`;
}
function applyRender(v) { L.setRender(Number(v)); store.set('render', G.render); syncSettingsUI(); }
rdRange.addEventListener('input', () => applyRender(rdRange.value));
rdNum.addEventListener('change', () => applyRender(rdNum.value));
sensRange.addEventListener('input', () => { sens = Number(sensRange.value) / 100; store.set('sens', sensRange.value); syncSettingsUI(); });
sfxRange.addEventListener('input', () => { sfxVol = Number(sfxRange.value); store.set('sfx', sfxVol); Snd.setVolumes(sfxVol / 100, musicVol / 100); syncSettingsUI(); });
sfxRange.addEventListener('change', () => Snd.shapePop(1, 1));      // preview
musicRange.addEventListener('input', () => { musicVol = Number(musicRange.value); store.set('music', musicVol); Snd.setVolumes(sfxVol / 100, musicVol / 100); syncSettingsUI(); });
$('closeSettings').addEventListener('click', () => toggleSettings(false));
syncSettingsUI();

const themeBtns = [...document.querySelectorAll('[data-set-theme]')];
function syncThemeUI() {
  themeBtns.forEach((b) => {
    const on = b.dataset.setTheme === theme;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}
themeBtns.forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.setTheme)));
applyTheme(theme);

// the four square buttons (bottom-right) + the evolve button (next to the level bar)
const toolLock = $('toolLock'), toolAuto = $('toolAuto'), toolRot = $('toolRot'), toolFlip = $('toolFlip'), evoBtn = $('evoBtn');
toolLock.addEventListener('click', () => { setShiftLock(!shiftLock); toolLock.blur(); });
toolAuto.addEventListener('click', () => { toggleAuto(); toolAuto.blur(); });
toolRot.addEventListener('click', () => { toggleSpin(); toolRot.blur(); });
toolFlip.addEventListener('click', () => { toggleFlip(); toolFlip.blur(); });
evoBtn.addEventListener('click', () => { if (phase === 'playing') setEvoOpen(!evoOpen); evoBtn.blur(); });
const toolUpg = $('toolUpg'), toolSettings = $('toolSettings');
toolUpg.addEventListener('click', () => { if (phase === 'playing') setUpgOpen(!upgOpen); toolUpg.blur(); });
toolSettings.addEventListener('click', () => { toggleSettings(true); toolSettings.blur(); });
$('upgMin').addEventListener('click', (e) => { const min = upgBox.classList.toggle('min'); e.currentTarget.textContent = min ? '+' : '\u2212'; e.currentTarget.blur(); });
$('upgClose').addEventListener('click', () => setUpgOpen(false, true));
$('evoClose').addEventListener('click', () => setEvoOpen(false));
const fsBtn = $('fsBtn');
if (!document.documentElement.requestFullscreen) $('fsRow').remove();      // iPhone Safari has no fullscreen API
else fsBtn.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      try { await screen.orientation.lock('landscape'); } catch (err) { /* not supported everywhere */ }
    }
  } catch (err) { /* refused */ }
});

// reset: keep your level, get every upgrade point back, return to the basic tank (only out of combat)
$('resetBtn').addEventListener('click', () => {
  if (phase === 'playing') {
    if (Net.state.online) { if (player.canReset()) Net.reset(); }
    else if (player.resetBuild()) { cache.delete('upg'); cache.delete('evoKey'); }
  }
  $('resetBtn').blur();
});

// ---------------------------------------------------------------------------
// Admin panel (staff accounts only)
// ---------------------------------------------------------------------------
// every click / change / key inside the panel is dropped unless the signed-in account may use it
for (const t of ['click', 'change', 'keydown']) $('adminBox').addEventListener(t, (e) => { if (!hasPanelAccess()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
function setAdminOpen(open) {
  adminOpen = !!open && hasPanelAccess();
  $('adminBox').classList.toggle('hidden', !adminOpen);
}
const toolAdmin = $('toolAdmin');
toolAdmin.addEventListener('click', () => { setAdminOpen(!adminOpen); toolAdmin.blur(); });
$('adminClose').addEventListener('click', () => setAdminOpen(false));
// the verified check lives on the player tank so the leaderboard and name tag can show it
function syncIdentity() { if (!Net.state.online) player.verified = !!(Acc.state.profile && Acc.state.profile.verified); }
let lastStorm = false;
Acc.onChange(() => {
  const owner = Acc.state.user ? Acc.state.user.uid : 'guest';
  if (Acc.state.ready && owner !== inventoryOwner) { serverInventory = null; serverCaps = null; fetchSeq++; loadInventory(owner); applyServerCaps(); fetchServerInventory(); }
  const panel = hasPanelAccess(), storm = Acc.can('storm');
  const god = Acc.can('god');                                 // god mode is owner-only
  if (!Net.state.online) {                                    // offline these flags are ours; online the server decides them
    player.staffTanks = storm;
    player.bypassCap = Acc.can('uncapped') ? 9999 : 100;      // admins can go to 100 points per stat, the owner has no limit
    if (!god && !TESTING_MODE) player.god = false;
    if (TESTING_MODE) { player.god = true; player.bypass = true; player.bypassCap = 100; }
  }
  $('admGodRow').classList.toggle('hidden', !god);
  $('admBypassTxt').textContent = Acc.can('uncapped') ? 'Bypass the per-stat limit' : 'Bypass the per-stat limit (up to 100)';
  if (!god) $('admGod').checked = false;
  document.body.classList.toggle('staff', panel);
  if (!panel) {                                   // signed out / not staff: close the panel and switch the cheats off
    setAdminOpen(false);
    if (!Net.state.online) player.bypass = player.god = false;
    $('admBypass').checked = false; $('admGod').checked = false;
    cache.delete('upg');
  }
  if (storm !== lastStorm) { lastStorm = storm; cache.delete('evoKey'); }
  syncIdentity();
});
if (TESTING_MODE) {
  player.god = true; player.bypass = true; player.bypassCap = 100;
  document.body.classList.add('staff');
  setAdminOpen(true);
}
const admSel = $('admBotClass');
{
  const o = document.createElement('option');
  o.value = 'random'; o.textContent = 'Random (normal bot)';
  admSel.appendChild(o);
  Object.entries(CLASSES).sort((a, b) => a[1].lvl - b[1].lvl || a[1].name.localeCompare(b[1].name)).forEach(([k, c]) => {
    const op = document.createElement('option');
    op.value = k; op.textContent = `${c.name}  (Lv ${c.lvl})`;
    admSel.appendChild(op);
  });
}
// who the XP / levels go to: you, every bot, or one specific tank (later: other players)
const admTarget = $('admTarget');
let admKey = '', admLast = 0;
function refreshAdmin(force = false) {
  const now = performance.now();
  if (!force && now - admLast < 300) return;
  admLast = now;
  if (Net.state.online) Net.admin('targets');                                   // the server answers with the list of tanks
  const list = Net.state.online ? Net.state.targets.slice() : L.adminTargets();
  const key = list.map((t) => t.id + ':' + t.label + ':' + (t.human ? 1 : 0)).join('|');
  if (key !== admKey && (force || document.activeElement !== admTarget)) {     // don't rebuild while the list is open
    admKey = key;
    const prev = admTarget.value || 'self';
    admTarget.innerHTML = '';
    const add = (v, text) => { const o = document.createElement('option'); o.value = v; o.textContent = text; admTarget.appendChild(o); };
    add('self', 'You');
    add('bots', 'All bots');
    const seen = new Map();
    for (const t of list) seen.set(t.label, (seen.get(t.label) || 0) + 1);
    for (const t of list.sort((a, b) => a.label.localeCompare(b.label))) add(String(t.id), (seen.get(t.label) > 1 ? `${t.label} #${t.id}` : t.label) + (t.human ? ' (player)' : ''));
    admTarget.value = [...admTarget.options].some((o) => o.value === prev) ? prev : 'self';
  }
  setText('admTargetInfo', adminInfoText(admTarget.value, list));
}
function adminInfoText(target, list) {
  if (!Net.state.online) return L.adminInfo(target);
  if (target === 'self') return player.dead ? 'You are not alive.' : `Lv ${player.level} · ${CLASSES[player.cls].name}`;
  if (target === 'bots') { const n = list.filter((t) => !t.human).length; return `${n} bot${n === 1 ? '' : 's'}`; }
  const t = list.find((x) => String(x.id) === target);
  return t ? `Lv ${t.level} · ${CLASSES[t.cls].name}` : 'Not found (it may have died).';
}
// admin actions: online they are requests to the server (which checks your role); offline they run here
const admDo = (op, o, local) => { if (Net.state.online) { Net.admin(op, o); return true; } return local(); };
admTarget.addEventListener('change', () => { refreshAdmin(true); admTarget.blur(); });
toolAdmin.addEventListener('click', () => { if (adminOpen) refreshAdmin(true); });
$('admXpBtn').addEventListener('click', () => { if (admDo('xp', { n: $('admXp').value, target: admTarget.value }, () => L.adminGiveXp($('admXp').value, admTarget.value))) Snd.upgrade(); });
$('admLvlBtn').addEventListener('click', () => { if (admDo('lvl', { n: $('admLvl').value, target: admTarget.value }, () => L.adminGiveLevels($('admLvl').value, admTarget.value))) Snd.upgrade(); });
$('admLvlMax').addEventListener('click', () => { if (admDo('lvl', { n: 1000, target: admTarget.value }, () => L.adminGiveLevels(1000, admTarget.value))) Snd.upgrade(); });
$('admPtsBtn').addEventListener('click', () => { if (admDo('pts', { n: $('admPts').value }, () => L.adminGivePoints($('admPts').value))) Snd.upgrade(); });
$('admBypass').addEventListener('change', () => { const on = $('admBypass').checked; if (Net.state.online) Net.admin('bypass', { on }); else player.bypass = on; cache.delete('upg'); });
$('admGod').addEventListener('change', () => { const on = $('admGod').checked && Acc.can('god'); if (Net.state.online) Net.admin('god', { on }); else player.god = on; });
const botStats = () => Object.fromEntries(L.UPGRADES.map((k, i) => [k, $('admBu' + i).value]));      // '' = not set
$('admCopyStats').addEventListener('click', () => { L.UPGRADES.forEach((k, i) => { $('admBu' + i).value = player.upg[k]; }); });      // fill the bot stat boxes with your own build
$('admSpawn').addEventListener('click', () => {
  const stats = botStats();
  if (admDo('spawn', { count: $('admBotCount').value, xp: $('admBotXp').value, cls: admSel.value, stats }, () => L.adminSpawnBots($('admBotCount').value, $('admBotXp').value, admSel.value, undefined, stats))) Snd.upgrade();
});
$('admClear').addEventListener('click', () => { admDo('clear', {}, () => L.adminClearBots()); });
$('admSpawnChest').addEventListener('click', () => {
  if (Net.state.online) Net.admin('chest');
  else L.addPopup('Spawn Chest is only available in an online server.');
});
for (const [inp, btn] of [['admXp', 'admXpBtn'], ['admLvl', 'admLvlBtn'], ['admPts', 'admPtsBtn'], ['admBotCount', 'admSpawn'], ['admBotXp', 'admSpawn'], ...[0, 1, 2, 3, 4, 5].map((i) => ['admBu' + i, 'admSpawn'])]) {
  $(inp).addEventListener('keydown', (e) => { if (e.key === 'Enter') $(btn).click(); });
}

// ---------------------------------------------------------------------------
// HUD (only touches the DOM when something changed)
// ---------------------------------------------------------------------------
function setText(id, s) { if (cache.get(id) !== s) { cache.set(id, s); $(id).textContent = s; } }
function setHTML(id, s) { if (cache.get(id) !== s) { cache.set(id, s); $(id).innerHTML = s; } }
function setClass(id, cls, on) { const k = id + '.' + cls; if (cache.get(k) !== on) { cache.set(k, on); $(id).classList.toggle(cls, on); } }
function fmt(n) {
  n = Math.floor(n);
  if (n < 1000) return String(n);
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 2 : 1).replace(/\.?0+$/, '') + 'k';
  return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
}

// upgrade rows are built once
const UPG_TIPS = {
  health: 'More maximum health.',
  damage: 'A small boost to bullet damage.',
  bspeed: 'Faster bullets.',
  reload: 'Shoot faster.',
  move: 'Move faster.',
  bhealth: 'Bullet health: the BIG one. Stronger bullets win clashes with enemy bullets AND hit much harder.',
};
// melee tanks (no guns) read the same two stats differently
const UPG_TIPS_MELEE = {
  damage: 'Body damage: how hard your body hits shapes and other tanks.',
  bhealth: 'Health regen: the more you put in, the faster you heal (and healing starts sooner).',
};
// railguns: Bullet Speed = beam range, Reload = charge speed, Bullet Health = beam power
const UPG_TIPS_RAIL = {
  bspeed: 'Beam range: how far the beam reaches.',
  reload: 'Charge speed: a shorter charge-up before each shot (1.0 s down to 0.7 s), cheaper shots (1/2 of the bar down to 1/3), a shorter wait after a shot, and a faster-refilling bar.',
  bhealth: 'Beam power: burns through enemy bullets (they shield what is behind them) and tanks with high Bullet Health.',
};
const UPG_TIPS_FLAME = {
  bspeed: 'Flame range: how far the fire reaches.',
  reload: 'Charge rate: how fast you fire AND how fast the heat bar refills once you stop.',
  bhealth: 'Total heat: a bigger bar, so you can keep firing for longer before running dry. (Breaking enemy bullets with the flame also drains the bar.)',
};
const UPG_TIPS_FREEZER = {
  bspeed: 'Freeze range: how far the ice reaches.',
  reload: 'Charge rate: how fast you fire AND how fast the bar refills once you stop.',
  bhealth: 'Total cold: a bigger bar, so you can keep firing for longer before running dry.',
};
const UPG_TIPS_KIND = { melee: UPG_TIPS_MELEE, rail: UPG_TIPS_RAIL, flame: UPG_TIPS_FLAME, freezer: UPG_TIPS_FREEZER };
const upgList = $('upgList');
const upgRows = UPGRADES.map((k, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.title = UPG_TIPS[k];
  const kb = document.createElement('span'); kb.className = 'k'; kb.textContent = String(i + 1);
  const nm = document.createElement('span'); nm.textContent = UPGRADE_NAMES[i];   // renamed per tank in updateHUD
  const pipBox = document.createElement('span'); pipBox.className = 'pips';
  const pips = [];
  for (let n = 0; n < ABS_MAX_UPG; n++) { const pe = document.createElement('i'); pe.className = n >= MAX_UPG ? 'pip x' : 'pip'; pipBox.appendChild(pe); pips.push(pe); }
  const cnt = document.createElement('span'); cnt.className = 'cnt'; pipBox.appendChild(cnt);
  b.appendChild(kb); b.appendChild(nm); b.appendChild(pipBox);
  b.addEventListener('click', () => { if (phase === 'playing') doUpgrade(k); b.blur(); });
  const mx = document.createElement('button');
  mx.type = 'button'; mx.className = 'maxBtn'; mx.textContent = 'MAX';
  mx.title = 'Put all your upgrade points into this stat, up to the limit you have unlocked.';
  mx.addEventListener('click', () => { if (phase === 'playing') doUpgradeMax(k); mx.blur(); });
  const wrap = document.createElement('div'); wrap.className = 'upgRow';
  wrap.appendChild(b); wrap.appendChild(mx);
  upgList.appendChild(wrap);
  return { b, mx, nm, pips, cnt, k };
});

// ---- shard shop: raise one stat's cap by 1 (12 -> 19) ----
const capRows = UPGRADES.map((k) => {
  const b = document.createElement('button'); b.type = 'button';
  const a = document.createElement('span'), c = document.createElement('span'); c.className = 'cost';
  b.appendChild(a); b.appendChild(c);
  b.addEventListener('click', () => {
    if (phase === 'playing') { if (Net.state.online) Net.buyCap(k); }
    b.blur();
  });
  $('capList').appendChild(b);
  return { b, a, c, k };
});

// ---- tank pictures for the evolve cards: a top-down drawing built from the class data ----
const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');
// Mythic tanks (flag `mythic` in tree.js) get a glossy red frame, a red dome and a blue scalloped ring with a cup for every barrel.
function drawMythicIcon(cv, c, bare) {
  const ctx = cv.getContext('2d'), W = cv.width, cx = W / 2, cy = W / 2, S = W / 2 / 2.75;
  ctx.clearRect(0, 0, W, W);
  const frame = (inset) => { ctx.beginPath(); ctx.roundRect(inset, inset, W - inset * 2, W - inset * 2, W * .16); };
  if (!bare) {
  frame(W * .02);                                                      // red frame: dark outline, bright rim, deep red glow inside
    const bg = ctx.createRadialGradient(cx, cy, W * .08, cx, cy, W * .72);
    bg.addColorStop(0, '#e32b2b'); bg.addColorStop(.6, '#a3121a'); bg.addColorStop(1, '#5a070c');
    ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = W * .05; ctx.strokeStyle = '#2a0408'; ctx.stroke();
    frame(W * .05); ctx.lineWidth = W * .025; ctx.strokeStyle = '#ff5a4d'; ctx.stroke();
  }
  const R = 1.62 * S, n = c.barrels.length, a0 = c.barrels.map((b) => b[1] * Math.PI / 180);
  const circ = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  if (c.crescent) {                                                     // Super: tight cannons, armour plates, normal round body
    for (const b of c.barrels) {
      const x = cx + b[0] * S, y = cy - ((b[4] || 0) + 1.15) * S, w = c.bw * 1.12 * S;
      ctx.fillStyle = BLUE.tube; ctx.fillRect(x - w / 2, y, w, ((b[4] || 0) + 1.15) * S);
      ctx.lineWidth = Math.max(1, .04 * S); ctx.strokeStyle = BLUE.band; ctx.strokeRect(x - w / 2, y, w, ((b[4] || 0) + 1.15) * S);
      ctx.fillStyle = BLUE.bore; ctx.fillRect(x - w * .36, y, w * .72, .12 * S);
    }
    ctx.lineWidth = .4 * S; ctx.strokeStyle = BLUE.edge;
    for (const a of c.armor || []) { const [deg, span, rin, rout] = plateOf(a); ctx.lineWidth = (rout - rin) * S; ctx.beginPath(); ctx.arc(cx, cy, (rin + rout) / 2 * S, (deg - 90 - span / 2) * Math.PI / 180, (deg - 90 + span / 2) * Math.PI / 180); ctx.stroke(); }
    circ(cx, cy, 1.175 * S, BLUE.edge); circ(cx, cy, 1.02 * S, BLUE.base);
    const shine = ctx.createRadialGradient(cx - .3 * S, cy - .35 * S, .08 * S, cx, cy, .9 * S);
    shine.addColorStop(0, '#a8d4ff'); shine.addColorStop(.45, BLUE.dome); shine.addColorStop(1, '#0e2f6e');
    circ(cx, cy, .86 * S, shine);
    return;
  }
  if (c.spikeVariant === 'mega') {                                      // Ultraspiker
    circ(cx, cy, 1.75 * S, '#23528f'); circ(cx, cy, 1.65 * S, '#3f78c9');
    for (const a of a0) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.fillStyle = '#2d66b8'; ctx.fillRect(-.27 * S, -1.92 * S, .54 * S, .55 * S);
      ctx.fillStyle = '#0d1a36'; ctx.fillRect(-.17 * S, -1.92 * S, .34 * S, .2 * S);
      ctx.restore();
    }
    circ(cx, cy, 1.32 * S, '#b9dcff'); circ(cx, cy, 1.05 * S, '#23528f');
    ctx.beginPath();
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, rr = (i % 2 ? .66 : (i % 4 ? .95 : 1.14)) * S; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = BLUE.dome; ctx.fill();
    circ(cx, cy, .55 * S, '#6fb0ff');
    return;
  }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; circ(cx + Math.sin(a) * R * .98, cy - Math.cos(a) * R * .98, .3 * S, '#3f78c9'); }   // scalloped rim
  const ringG = ctx.createRadialGradient(cx - .5 * S, cy - .6 * S, .3 * S, cx, cy, R * 1.05);
  ringG.addColorStop(0, '#8cc4ff'); ringG.addColorStop(1, '#2d66b8');
  circ(cx, cy, R, ringG);
  const cup = Math.min(.36, Math.PI * 1.05 * 1.62 / Math.max(n, 1) * .46);       // barrel cups sit on the rim, pointing the way each barrel points
  for (const a of a0) {
    const x = cx + Math.sin(a) * R * .97, y = cy - Math.cos(a) * R * .97;
    circ(x, y, cup * S, '#2d66b8'); circ(x, y, cup * .82 * S, '#7fb4f3'); circ(x, y, cup * .6 * S, '#0d1a36');
  }
  circ(cx, cy + .06 * S, 1.2 * S, 'rgba(10,25,60,.55)');                // soft shadow under the dome
  const dome = ctx.createRadialGradient(cx - .42 * S, cy - .5 * S, .1 * S, cx, cy, 1.18 * S);
  dome.addColorStop(0, '#a8d4ff'); dome.addColorStop(.3, '#2f86f5'); dome.addColorStop(.8, '#1c5cc0'); dome.addColorStop(1, '#0e2f6e');
  circ(cx, cy, 1.1 * S, dome);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(cx - .38 * S, cy - .48 * S, .34 * S, .2 * S, -.6, 0, Math.PI * 2); ctx.fill();   // gloss
}
// Bag pictures: no frame (the card is the frame). Secret items are drawn as a black silhouette with a magenta glow.
function drawItemIcon(cv, key, item) {
  if (!item || item.rarity !== 'secret') return drawTankIcon(cv, key, true);
  const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height;
  drawTankIcon(tmp, key, true);
  const t = tmp.getContext('2d'); t.globalCompositeOperation = 'source-atop'; t.fillStyle = 'rgba(12,6,20,.86)'; t.fillRect(0, 0, tmp.width, tmp.height);
  const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
  c.shadowColor = '#ff2bd6'; c.shadowBlur = cv.width * .07;
  c.drawImage(tmp, 0, 0); c.drawImage(tmp, 0, 0);
}
function drawTankIcon(cv, key, bare) {
  if (CLASSES[key] && CLASSES[key].mythic) return drawMythicIcon(cv, CLASSES[key], bare);
  const ctx = cv.getContext('2d');
  const c = CLASSES[key], st = L.PLAYER_STYLE;
  const W = cv.width, cx = W / 2, cy = W / 2, S = W / 2 / Math.max(2.75, c.barrels.length ? c.bl + .6 : 0);   // long cannons are drawn smaller so they fit
  const body = (k) => hexCss(L.hsv(212, .82, Math.min(1, .95 * k)));
  const cap = (k) => hexCss(L.hsv(st.cap[0], st.cap[1], st.cap[2] * k));
  const disc = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  ctx.clearRect(0, 0, W, W);
  if (c.barrels.length === 0) {                                       // melee: hex plate + curved blades, then the dome on top
    const lk = meleeLook(key, c), steel = '#3b5b94', steelDark = '#1d3160';
    ctx.save(); ctx.translate(cx, cy);
    for (let i = 0; i < lk.blades; i++) {
      ctx.save(); ctx.rotate(-Math.PI / 2 + (i / lk.blades) * Math.PI * 2);
      const r0 = BLADE_R0 * S, e = lk.len * S, w = lk.w * S, sw = lk.sweep * S;
      const path = () => { ctx.beginPath(); ctx.moveTo(r0, w / 2); ctx.quadraticCurveTo(r0 + (e - r0) * .55, w * .5 + sw * .35, e, sw); ctx.quadraticCurveTo(r0 + (e - r0) * .5, -w * .55 + sw * .05, r0, -w / 2); ctx.closePath(); };
      path(); ctx.fillStyle = steel; ctx.fill(); ctx.lineWidth = Math.max(1, .09 * S); ctx.strokeStyle = steelDark; ctx.stroke();
      ctx.restore();
    }
    if (lk.hex > 0) {
      const hexPath = (r) => { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r * S, Math.sin(a) * r * S); } ctx.closePath(); };
      hexPath(lk.hex); ctx.fillStyle = steelDark; ctx.fill();
      hexPath(lk.hex * .86); ctx.fillStyle = steel; ctx.fill();
    }
    ctx.restore();
    disc(cx, cy, 1.04 * S, body(.5));
    const gr = ctx.createRadialGradient(cx - .3 * S, cy - .3 * S, .1 * S, cx, cy, .98 * S);
    gr.addColorStop(0, body(1.25)); gr.addColorStop(1, body(.85));
    disc(cx, cy, .98 * S, gr);
  }
  for (const bd of c.barrels) {                                       // barrels point up
    const off = bd[0], ang = bd[1];
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang * Math.PI / 180);
    const w = c.bw * (bd[3] || 1) * S, l = c.bl * S, y0 = -(.35 * S + l);
    const col = cannonLook(key, c, BLUE), x = off * S;
    const box = (wide, y, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x - wide / 2, y, wide, h); };
    box(w * 1.12, y0, l, col.tube);
    if (c.rail || key === 'mammoth') box(w * 1.22, y0 + l * .45, .16 * S, col.band);
    box(w * 1.12, y0, .12 * S, col.rim);
    box(w * .8, y0 - .03 * S, .1 * S, col.bore);
    ctx.restore();
  }
  ctx.lineWidth = .4 * S; ctx.strokeStyle = BLUE.edge;
  for (const a of c.armor || []) { const [deg, span, rin, rout] = plateOf(a); ctx.lineWidth = (rout - rin) * S; ctx.beginPath(); ctx.arc(cx, cy, (rin + rout) / 2 * S, (deg - 90 - span / 2) * Math.PI / 180, (deg - 90 + span / 2) * Math.PI / 180); ctx.stroke(); }
  disc(cx, cy, 1.175 * S, '#23528f');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; disc(cx + Math.cos(a) * .98 * S, cy + Math.sin(a) * .98 * S, .27 * S, '#2d66b8'); }
  disc(cx, cy, 1.02 * S, '#3f78c9');
  const shine = ctx.createRadialGradient(cx - .3 * S, cy - .35 * S, .08 * S, cx, cy, .9 * S);
  shine.addColorStop(0, "#a8d4ff"); shine.addColorStop(.45, body(1)); shine.addColorStop(1, body(.55));
  disc(cx, cy, .86 * S, shine);
}

// ---------------------------------------------------------------------------
// Tank Index (main menu): look up any tank, see what it evolved from and what it can become. Click a tank to jump to it.
// ---------------------------------------------------------------------------
const idxHist = [];
let idxKey = 'basic';
const idxVisible = (k) => !!CLASSES[k] && (!CLASSES[k].admin || hasPanelAccess());        // staff-only tanks stay hidden from everyone else
const idxFrom = (k) => (CLASSES[k].from || []).filter(idxVisible);
const idxInto = (k) => CLASSES[k].nxt.filter(idxVisible);
function idxSpecial(c) {
  const out = [];
  if (c.crescent) out.push('fires curved rows of bullets straight ahead');
  if (c.spike) out.push(`fires sharp spikes that shoot out fast, spin, and then stay on the field (up to ${c.spikeMax || 50})`);
  if (c.rail) out.push(c.barrels.length > 1 ? `railgun: ${c.barrels.length} beams per shot, charges up before firing` : 'railgun beam, charges up before firing');
  if (c.heat) out.push(c.heat === 'fire' ? 'breathes a cone of flame (burns, breaks bullets), heat bar: runs dry, refills when you stop' : 'breathes a cone of frost (slows, breaks bullets), heat bar: runs dry, refills when you stop');
  if (c.home > 0) out.push('shots steer at enemies (drone stand-in)');
  if (c.slow > 0) out.push('slows what it hits');
  if (c.frag) out.push('bullets burst into fragments');
  if (c.pellets > 1) out.push(`${c.pellets} pellets per shot`);
  if (c.barrels.length === 0) { const lk = meleeLook(Object.keys(CLASSES).find((k) => CLASSES[k] === c) || '', c); out.push(lk.blades ? `${lk.blades} spinning blades` : 'spinning hex plate'); }
  else if (c.spikes > 0) out.push(`${c.spikes} spikes`);
  return out;
}
// the list on the left (rebuilt each time the Index opens, so staff-only tanks only show for staff)
function idxBuildList() {
  const box = $('idxList');
  box.innerHTML = '';
  const keys = Object.keys(CLASSES).filter(idxVisible).sort((a, b) => CLASSES[a].lvl - CLASSES[b].lvl || CLASSES[a].name.localeCompare(CLASSES[b].name));
  for (const k of keys) {
    const c = CLASSES[k], b = document.createElement('button');
    b.type = 'button'; b.className = 'idx-item' + (c.locked ? ' locked' : ''); b.dataset.key = k;
    b.dataset.q = (c.name + ' ' + (c.desc || '')).toLowerCase();
    const cv = document.createElement('canvas'); cv.width = cv.height = 40; drawTankIcon(cv, k);
    const nm = document.createElement('span'); nm.textContent = c.name;
    b.append(nm, cv);
    b.addEventListener('click', () => idxShow(k));
    box.appendChild(b);
  }
}
function idxFilter() {
  const q = $('idxSearch').value.trim().toLowerCase();
  for (const b of $('idxList').children) b.hidden = !!q && !b.dataset.q.includes(q);
}
// the tree on the right: the chosen tank in the middle, what it evolved from BELOW it, what it can become ABOVE it (rows = levels)
const IDX = { W: 88, H: 78, ROW: 124, PAD: 22, LBL: 130 };
function idxShow(key, push = true) {
  if (!idxVisible(key)) key = 'basic';
  if (push && key !== idxKey) idxHist.push(idxKey);
  idxKey = key;
  const c = CLASSES[key], stage = $('idxStage'), wrap = $('idxWrap');
  stage.innerHTML = '';
  // rows: children (above), the tank itself, parents (below); highest level at the top
  const rowsMap = new Map();
  const add = (role, k) => { const id = role + CLASSES[k].lvl; if (!rowsMap.has(id)) rowsMap.set(id, { role, lvl: CLASSES[k].lvl, keys: [] }); rowsMap.get(id).keys.push(k); };
  const kids = idxInto(key), pars = idxFrom(key);
  kids.forEach((k) => add('c', k)); add('s', key); pars.forEach((k) => add('p', k));
  const order = { c: 0, s: 1, p: 2 };
  const rows = [...rowsMap.values()].sort((a, b) => b.lvl - a.lvl || order[a.role] - order[b.role]);
  rows.forEach((r) => r.keys.sort((a, b) => CLASSES[a].name.localeCompare(CLASSES[b].name)));
  const widest = Math.max(...rows.map((r) => r.keys.length));
  const W = Math.max(wrap.clientWidth || 600, widest * IDX.W + IDX.LBL + IDX.PAD * 2);
  const mid = (W - IDX.LBL) / 2, Hh = IDX.PAD * 2 + rows.length * IDX.ROW;
  stage.style.width = W + 'px'; stage.style.height = Hh + 'px';
  const pos = new Map(), svgNS = 'http://www.w3.org/2000/svg';
  rows.forEach((r, i) => {
    const top = IDX.PAD + i * IDX.ROW;
    if (i % 2 === 0) { const band = document.createElement('div'); band.className = 'idx-band'; band.style.top = (top - 14) + 'px'; band.style.height = IDX.ROW + 'px'; stage.appendChild(band); }
    const lr = document.createElement('div'); lr.className = 'idx-lblrow'; lr.style.top = (top + IDX.H - 6) + 'px'; lr.style.width = W + 'px';
    const lbl = document.createElement('div'); lbl.className = 'idx-lvl'; lbl.textContent = `Level ${r.lvl}`;
    lr.appendChild(lbl); stage.appendChild(lr);
    const start = mid - (r.keys.length * IDX.W) / 2;
    r.keys.forEach((k, j) => pos.set(k, { x: start + j * IDX.W + IDX.W / 2, y: top, role: r.role }));
  });
  // connecting lines first, so the cards sit on top of them
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', W); svg.setAttribute('height', Hh);
  const me = pos.get(key);
  const line = (pts) => {
    for (const [w, col] of [[7, '#5f6f8c'], [3.5, '#ffffff']]) {
      const pl = document.createElementNS(svgNS, 'polyline');
      pl.setAttribute('points', pts.map((p) => p.join(',')).join(' ')); pl.setAttribute('fill', 'none');
      pl.setAttribute('stroke', col); pl.setAttribute('stroke-width', w); pl.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(pl);
    }
  };
  for (const k of kids) { const u = pos.get(k), bus = u.y + IDX.H + 20; line([[u.x, u.y + IDX.H], [u.x, bus], [me.x, bus], [me.x, me.y]]); }
  for (const k of pars) { const l = pos.get(k), bus = me.y + IDX.H + 20; line([[me.x, me.y + IDX.H], [me.x, bus], [l.x, bus], [l.x, l.y]]); }
  stage.appendChild(svg);
  for (const [k, p] of pos) {
    const ck = CLASSES[k], b = document.createElement('button');
    b.type = 'button'; b.className = 'idx-node' + (k === key ? ' sel' : '') + (ck.locked ? ' locked' : '');
    b.style.left = (p.x - IDX.W / 2 + 2) + 'px'; b.style.top = p.y + 'px'; b.style.width = (IDX.W - 4) + 'px';
    b.title = ck.locked ? `${ck.name} (quest tank: not obtainable right now)` : ck.name;
    const nm = document.createElement('em'); nm.textContent = ck.name;
    const box = document.createElement('i'), cv = document.createElement('canvas'); cv.width = cv.height = 52; drawTankIcon(cv, k);
    box.appendChild(cv); b.append(nm, box);
    b.addEventListener('click', () => { if (k !== idxKey) idxShow(k); });
    stage.appendChild(b);
  }
  const tag = document.createElement('div'); tag.className = 'idx-tag'; tag.textContent = 'class ' + (c.desc || '');
  tag.style.left = Math.max(4, me.x - IDX.W / 2 - 96) + 'px'; tag.style.top = (me.y + IDX.H / 2 + 8) + 'px'; stage.appendChild(tag);
  // info line
  const bits = [`Level ${c.lvl}`, c.barrels.length ? `${c.barrels.length} barrel${c.barrels.length === 1 ? '' : 's'}` : 'no gun (body damage)', ...idxSpecial(c)];
  const info = $('idxInfo');
  info.innerHTML = '';
  const nameEl = document.createElement('b'); nameEl.textContent = c.name;
  info.append(nameEl, document.createElement('br'), document.createTextNode(bits.join(' \u00b7 ')));
  if (c.locked) info.append(document.createElement('br'), document.createTextNode('Quest tank: not obtainable right now.'));
  if (c.tags && c.tags.length) info.append(document.createElement('br'), document.createTextNode(`Original ability: ${c.tags.join(', ')} (not in this game yet)`));
  if (!kids.length) info.append(document.createElement('br'), document.createTextNode('Final form: nothing beyond this.'));
  $('idxBack').disabled = !idxHist.length;
  for (const b of $('idxList').children) {
    const on = b.dataset.key === key;
    b.classList.toggle('sel', on);
    if (on) b.scrollIntoView({ block: 'nearest' });
  }
  wrap.scrollTo({ top: Math.max(0, me.y + IDX.H / 2 - wrap.clientHeight / 2), left: Math.max(0, me.x - wrap.clientWidth / 2) });
}
function openIndex() {
  $('indexModal').classList.remove('hidden');
  $('idxSearch').value = '';
  idxBuildList();
  idxShow(idxVisible(idxKey) ? idxKey : 'basic', false);
}
// (wired through on() so an index.html from an older version can never crash the whole game: the Index just would not open)
const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
on('navIndex', 'click', openIndex);
on('idxSearch', 'input', idxFilter);
on('idxSearch', 'keydown', (e) => {
  if (e.key === 'Enter') { const first = [...$('idxList').children].find((b) => !b.hidden); if (first) first.click(); }
  if (e.key !== 'Escape') e.stopPropagation();                         // typing here must never reach the game's controls (Esc still closes the window)
});
on('idxBack', 'click', () => { if (idxHist.length) idxShow(idxHist.pop(), false); });

function renderEvoPanel() {
  if (!evoOpen) return;
  const p = player;
  const ready = p.evolveOptions();
  const key = p.cls + '|' + p.level + '|' + ready.join(',') + '|' + touchMode;
  if (cache.get('evoKey') === key) return;
  cache.set('evoKey', key);
  const box = $('evoCards');
  box.innerHTML = '';
  const cur = CLASSES[p.cls], nxt = p.evolveChoices();       // admin-only tanks (STORM) are left out for everyone else
  setText('evoNote', nxt.length ? '' : 'This is the final form of this branch.');
  nxt.forEach((c) => {
    const cl = CLASSES[c];
    const isReady = p.level >= cl.lvl;
    const frac = clamp((p.level - cur.lvl) / Math.max(1, cl.lvl - cur.lvl), 0, 1);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'evo-card ' + (isReady ? 'ready' : 'locked') + (cl.mythic ? ' mythic' : '');
    card.title = cl.desc;
    const cv = document.createElement('canvas'); cv.width = cv.height = 96;
    drawTankIcon(cv, c);
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = cl.name;
    const req = document.createElement('div'); req.className = 'req';
    const lv = document.createElement('span'); lv.textContent = `Lv ${cl.lvl}`;
    const bar = document.createElement('div'); bar.className = 'bar';
    const fill = document.createElement('i'); fill.style.width = (frac * 100).toFixed(0) + '%';
    bar.appendChild(fill); req.appendChild(lv); req.appendChild(bar);
    if (cl.mythic) { const ry = document.createElement('div'); ry.className = 'rarity'; ry.textContent = 'MYTHIC'; card.appendChild(ry); }
    card.appendChild(cv); card.appendChild(nm); card.appendChild(req);
    if (isReady) {
      const go = document.createElement('div'); go.className = 'go';
      go.textContent = touchMode ? 'Tap to evolve' : `Click or press ${7 + ready.indexOf(c)}`;
      card.appendChild(go);
      card.addEventListener('click', () => { pickEvolution(c); card.blur(); });
    }
    box.appendChild(card);
  });
}

function updateHUD() {
  const p = player;
  const maxed = p.level >= CFG.MAX_LEVEL;
  setText('levelText', `Level ${p.level}  –  ${CLASSES[p.cls].name}`);
  const frac = maxed ? 1 : Math.min(1, p.xp / p.need());
  const pct = (frac * 100).toFixed(1) + '%';
  if (cache.get('xpw') !== pct) { cache.set('xpw', pct); $('xpFill').style.width = pct; }
  setText('xpText', maxed ? 'MAX LEVEL' : `${fmt(p.xp)} / ${fmt(p.need())} XP`);
  setHTML('popups', L.G.popups.map((q) => `<div>${esc(q.msg)}</div>`).join(''));
  setHTML('stats', `Score <b>${fmt(p.totalXp)}</b> &nbsp; Kills <b>${p.kills}</b>${G.auto ? ' <span class="dim">· auto-fire</span>' : ''}`);
  const nl = p.nextEvolveLevel();
  setText('evoHint', !p.dead && nl !== null && !p.canEvolve() ? `Next evolution: level ${nl}` : '');

  const hpPct = Math.max(0, p.hp / p.maxHp);
  const hw = (hpPct * 100).toFixed(1) + '%';
  if (cache.get('hpw') !== hw) { cache.set('hpw', hw); $('hpFill').style.width = hw; $('hpFill').classList.toggle('low', hpPct < .3); }
  const showCharge = phase === 'playing' && !p.dead && (p.rail || !!p.heat);   // railgun / flame / freezer: bar above the health bar
  setClass('chargeWrap', 'hidden', !showCharge);
  if (showCharge) {
    const cw = (p.charge * 100).toFixed(0) + '%';
    if (cache.get('chw') !== cw) { cache.set('chw', cw); $('chargeFill').style.width = cw; }
    setClass('chargeWrap', 'full', !!p.rail && !!p.railReady);
    setClass('chargeWrap', 'fire', p.heat === 'fire'); setClass('chargeWrap', 'ice', p.heat === 'ice'); setClass('chargeWrap', 'over', !!p.heat && !!p.overheated);
    const tk = p.rail ? p.railCost.toFixed(3) : '0';                       // divider lines (railgun only) show how much one shot costs
    if (cache.get('chc') !== tk) {
      cache.set('chc', tk);
      const pc = p.railCost * 100;
      $('chargeTicks').style.backgroundImage = p.rail ? `repeating-linear-gradient(90deg, transparent 0, transparent calc(${pc}% - 2px), rgba(0,0,0,.65) calc(${pc}% - 2px), rgba(0,0,0,.65) ${pc}%)` : 'none';
    }
  }
  if (adminOpen) refreshAdmin();
  setText('hpText', `${Math.max(0, Math.ceil(p.hp))} / ${Math.ceil(p.maxHp)}`);

  // leaderboard shows levels (not XP) with a thin yellow progress bar under each
  let rows;
  if (Net.state.online) {                       // the server sends the top of the whole server; the bar shows the share of the leader's score
    const lb = Net.state.lb.slice(0, 6), best = Math.max(1, ...lb.map((r) => r[2]));
    rows = lb.map((r) => ({ label: r[0], level: r[1], verified: !!r[3], f: Math.round(r[2] / best * 100), me: r[4] === Net.state.id }));
  } else {
    rows = tanks.slice().sort((a, b) => b.totalXp - a.totalXp).slice(0, 6).map((t) => ({
      label: t.label, level: t.level, verified: t.verified, me: t === p, f: t.level >= CFG.MAX_LEVEL ? 100 : Math.round((t.xp / t.need()) * 100),
    }));
  }
  setHTML('board', rows.map((t) => `<div class="lb${t.me ? ' me' : ''}"><div class="lbrow"><span class="nm">${esc(t.label)}${t.verified ? Menu.VERIFIED : ''}</span><span class="lv">Lv ${t.level}</span></div><div class="lbbar"><i style="width:${t.f}%"></i></div></div>`).join(''));

  // upgrades (+ a red badge on the panel when you have points to spend)
  $('shardBox').style.display = Net.state.online ? '' : 'none';     // shards are FFA Online only
  const capOf = (k) => (p.bypass ? p.bypassCap : p.caps[k]);
  const key = p.points + '|' + UPGRADES.map((k) => p.upg[k]).join(',') + '|' + (p.bypass ? p.bypassCap : 0) + '|' + UPGRADES.map((k) => p.caps[k]).join(',') + '|' + p.shards + '|' + p.kind;
  if (cache.get('upg') !== key) {
    cache.set('upg', key);
    setText('shardHead', `Shards: ${p.shards}`);
    setText('upgHead', `Upgrade points: ${p.points}`);
    $('upgBox').classList.toggle('idle', p.points === 0);
    setText('upgBadge', p.points > 99 ? '99+' : String(p.points));
    $('upgBadge').classList.toggle('hidden', p.points === 0);
    setText('upgBadge2', p.points > 99 ? '99+' : String(p.points));
    $('upgBadge2').classList.toggle('hidden', p.points === 0);
    UPGRADES.forEach((k, i) => {
      const r = upgRows[i], v = p.upg[k];
      r.nm.textContent = L.upgradeName(i, p.kind);
      r.b.title = (UPG_TIPS_KIND[p.kind] && UPG_TIPS_KIND[p.kind][k]) || UPG_TIPS[k];
      const cap = capOf(k);
      r.b.disabled = r.mx.disabled = p.points === 0 || v >= cap;
      r.pips.forEach((el, n) => { el.classList.toggle('on', n < v); el.style.display = n >= MAX_UPG && n >= Math.max(cap, v) ? 'none' : ''; });   // pips past 12 show once unlocked
      r.cnt.textContent = v > MAX_UPG ? String(v) : '';
      const cr = capRows[i], cost = L.capCost(p.caps[k]);
      cr.b.style.display = p.bypass || !cost ? 'none' : '';
      cr.a.textContent = `${L.upgradeName(i, p.kind)}: cap ${p.caps[k]} \u2192 ${p.caps[k] + 1}`;
      cr.c.textContent = `${cost} shards`;
      cr.b.disabled = p.shards < cost;
    });
  }

  // global leaderboard: only FFA Online, only while this run has not touched the admin panel
  if (Net.state.online && Net.state.clean && phase === 'playing' && Acc.state.profile && p.level > boardLevel && performance.now() - boardT > 4000) {
    boardLevel = p.level; boardT = performance.now();
    Acc.reportLevel(p.level);
  }
  if (!Net.state.online) boardLevel = 0;

  // evolve button badge + auto-open when a new evolution unlocks
  const ready = phase === 'playing' && !p.dead ? p.evolveOptions() : [];
  const readyKey = p.cls + ':' + ready.join(',');
  if (cache.get('readyKey') !== readyKey) {
    const first = cache.get('readyKey') === undefined;
    cache.set('readyKey', readyKey);
    if (ready.length > 0 && !first) { if (!evoOpen) Snd.ding(); setEvoOpen(true, true); }     // "you can evolve now!"
  }
  setText('evoBadge', String(ready.length));
  setClass('evoBadge', 'hidden', evoOpen || ready.length === 0);
  setClass('evoBtn', 'on', evoOpen);
  renderEvoPanel();

  // combat timer + reset button
  const left = phase === 'playing' && !p.dead ? p.combatLeft() : 0;
  setText('combatText', left > 0 ? `In combat: ${Math.ceil(left)}s` : 'Out of combat');
  setClass('combat', 'hot', left > 0);
  const canReset = phase === 'playing' && p.canReset();
  if (cache.get('canReset') !== canReset) { cache.set('canReset', canReset); $('resetBtn').disabled = !canReset; }
}

function setOn(el, on) {
  const k = el.id + ':on';
  if (cache.get(k) !== on) { cache.set(k, on); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); }
}
function updateTools() {
  setOn(toolLock, shiftLock);
  setOn(toolAuto, G.auto);
  setOn(toolRot, spin);
  setOn(toolFlip, flip);
  setOn(toolUpg, upgOpen);
  setOn(toolAdmin, adminOpen);
}
const crosshair = $('crosshair'), crossV = new THREE.Vector3();
function placeCrosshair(fwd) {                  // drawn where the barrel points (22 units ahead, or behind when flipped)
  const on = shiftLock && phase === 'playing';
  if (cache.get('cross') !== on) { cache.set('cross', on); crosshair.classList.toggle('hidden', !on); }
  if (!on) return;
  const d = flip ? -22 : 22;
  crossV.set(player.px + fwd.x * d, 0, player.pz + fwd.z * d).project(camera);
  crosshair.style.left = ((crossV.x * .5 + .5) * window.innerWidth) + 'px';
  crosshair.style.top = ((-crossV.y * .5 + .5) * window.innerHeight) + 'px';
}

// minimap (north is up the screen when the camera yaw is 0)
const mapCtx = $('map').getContext('2d');
function drawMap() {
  if ($('mapWrap').classList.contains('hidden')) return;
  const S = 200, k = S / (ARENA * 2);
  const mx = (x) => (x + ARENA) * k;
  mapCtx.fillStyle = '#10152b'; mapCtx.fillRect(0, 0, S, S);
  const vr = G.render * 2 * k;                                    // your render distance
  mapCtx.fillStyle = 'rgba(143,216,255,.16)';
  mapCtx.fillRect(mx(player.px) - vr / 2, mx(player.pz) - vr / 2, vr, vr);
  mapCtx.fillStyle = '#8a9bd6';                                   // walls
  for (const w of L.walls) {
    const ux = w.c * w.hw, uz = w.s * w.hw, vx = -w.s * w.hd, vz = w.c * w.hd;
    mapCtx.beginPath();
    mapCtx.moveTo(mx(w.x + ux + vx), mx(w.z + uz + vz));
    mapCtx.lineTo(mx(w.x + ux - vx), mx(w.z + uz - vz));
    mapCtx.lineTo(mx(w.x - ux - vx), mx(w.z - uz - vz));
    mapCtx.lineTo(mx(w.x - ux + vx), mx(w.z - uz + vz));
    mapCtx.closePath(); mapCtx.fill();
  }
  const mch = Net.state.online ? Net.state.chest : null;          // the chest: a pulsing gold square, visible from anywhere
  if (mch) {
    const sz = 8 + 3 * Math.sin(performance.now() * .006);
    mapCtx.fillStyle = '#ffc933'; mapCtx.strokeStyle = '#fff'; mapCtx.lineWidth = 2;
    mapCtx.fillRect(mx(mch.x) - sz / 2, mx(mch.z) - sz / 2, sz, sz); mapCtx.strokeRect(mx(mch.x) - sz / 2, mx(mch.z) - sz / 2, sz, sz);
  }
  mapCtx.fillStyle = '#ff5a4f';
  for (const t of tanks) if (t !== player) { mapCtx.beginPath(); mapCtx.arc(mx(t.px), mx(t.pz), 2.5, 0, 7); mapCtx.fill(); }
  if (!player.dead) {
    mapCtx.fillStyle = '#8fd8ff'; mapCtx.strokeStyle = '#fff'; mapCtx.lineWidth = 2;
    mapCtx.beginPath(); mapCtx.arc(mx(player.px), mx(player.pz), 4, 0, 7); mapCtx.fill(); mapCtx.stroke();
  }
  setText('mapInfo', `${Math.round(player.px)}, ${Math.round(player.pz)}`);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
function aimAngle() {
  ndc.set((mouse.x / window.innerWidth) * 2 - 1, -(mouse.y / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(groundPlane, hit) ? Math.atan2(hit.x - player.px, hit.z - player.pz) : null;
}

const runStats = () => ({ score: player.totalXp, kills: player.kills, level: player.level });
// signed-in players: save progress every 30 s while playing and whenever the tab is hidden / closed
let saveT = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'playing') Acc.saveProgress(runStats()); });
window.addEventListener('pagehide', () => { if (phase === 'playing') Acc.saveProgress(runStats()); });

let last = performance.now(), frames = 0, fpsT = 0, mapT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;

  const y = cam.yaw * Math.PI / 180;
  const fwd = { x: Math.sin(y), z: -Math.cos(y) }, right = { x: Math.cos(y), z: Math.sin(y) };
  let mx = 0, mz = 0;
  if (phase === 'playing' && !settingsOpen) {
    let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let analog = false;                                   // the touch stick gives partial speed when pushed only part way
    if (touch.mv.id !== null && Math.hypot(touch.mv.x, touch.mv.y) > .12) { f = -touch.mv.y; r = touch.mv.x; analog = true; }
    mx = fwd.x * f + right.x * r; mz = fwd.z * f + right.z * r;
    const n = Math.hypot(mx, mz);
    if (n > (analog ? 1 : 0)) { mx /= n; mz /= n; }
  }
  // where the cursor (or shift-lock crosshair) points; "face backwards" turns the barrels the other way
  let base = null;
  if (phase === 'playing') {
    if (touchMode) {                                      // aim stick: up = away from the camera; the last direction is kept when you let go
      const a = touch.aim;
      if (a.id !== null && Math.hypot(a.x, a.y) > .2) touch.angle = Math.atan2(right.x * a.x - fwd.x * a.y, right.z * a.x - fwd.z * a.y);
      base = touch.angle;
    } else base = shiftLock ? Math.atan2(fwd.x, fwd.z) : aimAngle();
  }
  const inp = {
    moveX: mx, moveZ: mz,
    aim: base === null ? null : base + (flip ? Math.PI : 0),
    spin: phase === 'playing' && !settingsOpen && spin,
    shooting: phase === 'playing' && !settingsOpen && (shooting || keys.Space || touch.aim.id !== null || (Net.state.online && G.auto)),
  };
  if (Net.state.online) Net.tick(dt, inp); else L.update(dt, inp);
  handleEvents();
  {                                                                  // railgun charge-up whine: starts with every shot and rises until the next one is ready
    let lvl = 0, vol = 0;
    const now = performance.now();
    for (const [id, f] of railFx) {
      const t = tanks.find((x) => x.id === id);
      const k = (now - f.t0) / f.dur;
      if (!t || t.dead || k >= 1 || !(phase === 'playing' || phase === 'dead')) { railFx.delete(id); continue; }
      const d = Math.hypot(t.px - player.px, t.pz - player.pz);
      const v = t === player ? 1 : Math.pow(Math.max(0, 1 - d / (G.render * .85)), 1.5) * .6;
      if (v * k > vol * lvl) { lvl = k; vol = v; }
    }
    Snd.chargeHum(lvl, vol);
  }

  if (awaitSpawn) {                                                  // online respawn: ask again until the server has put us back
    if (!player.dead) awaitSpawn = false;
    else if (now - awaitT > 900) { awaitT = now; Net.respawn(); }
  }
  // took damage since the last frame? (works offline and online; a changed max health is not damage)
  if (phase === 'playing' && !player.dead && player.maxHp === hurtMax && hurtHp - player.hp >= .5) Snd.hurt((hurtHp - player.hp) / player.maxHp);
  hurtHp = player.hp; hurtMax = player.maxHp;
  if (phase === 'playing' && player.dead && !awaitSpawn) {
    phase = 'dead';
    setShiftLock(false, true);
    setEvoOpen(false, true);
    setUpgOpen(false, true);
    Snd.death();
    $('deadText').textContent = `Killed by ${player.killedBy}  ·  Level ${player.level}  ·  Score ${fmt(player.totalXp)}`;
    $('dead').classList.remove('hidden');
    Menu.runEnded(runStats());
  }
  if (phase === 'menu') cam.yaw += dt * 4;          // slow fly-around behind the title screen

  updateCamera();
  camera.updateMatrixWorld();
  placeCrosshair(fwd);
  syncShapes();
  updateChest(Net.state.online ? Net.state.chest : null, now);
  syncBullets();
  updateBreath(dt);
  syncTanks(dt);
  updateFx(dt);
  syncBars(fwd, right);
  syncTags();
  renderer.render(scene, camera);

  updateHUD();
  updateTools();
  mapT += dt;
  saveT += dt;
  if (saveT > 30) { saveT = 0; if (phase === 'playing') Acc.saveProgress(runStats()); }
  if (mapT > .15) { mapT = 0; drawMap(); }
  frames++; fpsT += dt;
  if (fpsT >= .5) { setText('fps', `${Math.round(frames / fpsT)} FPS` + (Net.state.online ? ` · ${Math.round(Net.state.rtt)} ms · ${Net.state.players} online` : '')); frames = 0; fpsT = 0; }
}

L.G.slow = 99;
requestAnimationFrame(frame);
