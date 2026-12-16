// net.js - the client side of FFA Online.
//
// In online mode the browser does NOT simulate the game. The server does, and sends 20 snapshots a second.
// This file copies each snapshot into the same containers the renderer already draws from (L.tanks, L.bullets,
// L.loaded, L.events and your own L.player), so the rest of the game code barely needs to know it is online.
//
//  - other tanks and bullets are drawn ~110 ms in the past, smoothly interpolated between snapshots
//  - your own tank moves instantly (client-side prediction with the same movement code as the server) and is
//    gently pulled back if the server disagrees
//  - shapes drift and spin locally between the occasional updates the server sends
import * as L from './logic.js';
import { PROTOCOL, INPUT_HZ, TICK_HZ, SNAP_EVERY, fingerprint } from './protocol.js';

const { G, tanks, bullets, loaded, player, CLASS_KEYS, UPGRADES } = L;

const INTERP_MS = 110;
const DEFAULT_STYLE = { body: [0, 0, .7], cap: [0, 0, .5] };

export const state = {
  online: false, ready: false, id: 0, rtt: 0, view: 150, role: '', perms: {},
  lb: [], players: 0, targets: [], error: '', clean: true, chest: null,     // clean: false once this run has used the admin panel (it no longer counts for the global leaderboard)
};
export const hooks = { onDisconnect: null, onReward: null };

let ws = null, soloId = null, savedRender = null;
let myKey = '', srv = null, lastSend = 0, lastShoot = false, pingT = 0, lastView = 0, lastIn = null;
const remote = new Map();        // tank id -> mirror Tank
const bmap = new Map();          // bullet id -> bullet
const bstatic = new Map();       // bullet id -> { hex, y } (sent once)
const smap = new Map();          // shape id -> shape

// ---- a short history of (time, x, z, angle) so things can be drawn between two snapshots ----
const SNAP_MS = 1000 * SNAP_EVERY / TICK_HZ;        // the server sends a snapshot this often (50 ms)
class Track {
  constructor() { this.s = []; }
  push(at, x, z, a) { this.s.push({ at, x, z, a }); if (this.s.length > 8) this.s.shift(); }
  sample(rt, out, cap = 120) {
    const s = this.s, n = s.length;
    if (!n) return false;
    if (rt <= s[0].at || n === 1) { out.x = s[0].x; out.z = s[0].z; out.a = s[0].a; return true; }
    for (let i = n - 1; i > 0; i--) {
      if (s[i - 1].at <= rt) {
        const p = s[i - 1], q = s[i];
        if (rt <= q.at) {
          const f = (rt - p.at) / Math.max(1, q.at - p.at);
          out.x = p.x + (q.x - p.x) * f; out.z = p.z + (q.z - p.z) * f;
          let d = q.a - p.a; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
          out.a = p.a + d * f;
          return true;
        }
        // Snapshot is late: coast a little, then hold. Packets can arrive in a burst (two snapshots a few ms apart), which would make
        // the speed estimate 10-50x too big and fling everything far away for a frame, so the gap is never taken as less than the real send interval.
        const dt = Math.max(SNAP_MS, q.at - p.at), t = Math.min(rt - q.at, cap);
        out.x = q.x + (q.x - p.x) / dt * t; out.z = q.z + (q.z - p.z) / dt * t; out.a = q.a;
        return true;
      }
    }
    return false;
  }
}
const tmp = { x: 0, z: 0, a: 0 };

// ---------------------------------------------------------------------------
// connecting
// ---------------------------------------------------------------------------
export function isOnline() { return state.online; }
export function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

// Resolves when the server has accepted you AND the first snapshot has arrived (you are in the world).
export function connect(url, { name, token, wallet, inventory }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const w = new WebSocket(url);
    ws = w;
    const fail = (msg) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      try { w.close(); } catch (e) { /* ignore */ }
      if (ws === w) ws = null;
      reject(new Error(msg));
    };
    const timer = setTimeout(() => fail('Connection timed out. Is the game server running?'), 60000);   // free hosts can take ~50 s to wake up
    w.onopen = () => w.send(JSON.stringify({ t: 'hello', v: PROTOCOL, fp: fingerprint(), name, token: token || undefined, wallet, inventory }));
    w.onerror = () => fail("Couldn't reach the game server.");
    w.onclose = (ev) => {
      if (!settled) return fail("Couldn't reach the game server.");
      if (ws === w && state.online) {
        state.online = false;
        const why = ev && ev.reason === 'timeout' ? 'You were disconnected for being inactive.' : ev && ev.reason === 'restart' ? 'The server is restarting. Try again in a moment.' : 'Disconnected from the server.';
        if (hooks.onDisconnect) hooks.onDisconnect(state.error || why);
      }
    };
    w.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      switch (m.t) {
        case 'welcome': enter(m); break;
        case 's':
          applySnapshot(m);
          if (!settled) { settled = true; clearTimeout(timer); state.ready = true; resolve(); }
          break;
        case 'err': if (!settled) fail(m.msg); else state.error = m.msg; break;
        case 'pong': { const r = performance.now() - m.c; state.rtt = state.rtt ? state.rtt * .7 + r * .3 : r; break; }
        case 'targets': state.targets = m.list; break;
        default: break;
      }
    };
  });
}

function enter(m) {
  soloId = player.id; savedRender = G.render;
  L.clearWorld();
  L.setWalls(m.walls);
  for (const mp of [remote, bmap, bstatic, smap]) mp.clear();
  player.id = m.id; player.label = m.label; player.verified = !!m.verified; player.isPlayer = true;
  player.dead = true;                                   // alive as soon as the first snapshot says so
  Object.assign(state, { online: true, ready: false, chest: null, id: m.id, view: m.view, role: m.role || '', perms: m.perms || {}, error: '', targets: [], lb: [], clean: true });
  myKey = ''; srv = null; lastSend = 0; pingT = 0; lastView = 0; lastIn = null;
}

// Go back to the offline world. The caller rebuilds its own world (L.initWorld) afterwards.
export function leave() {
  if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* ignore */ } ws = null; }
  const was = state.online || state.ready;
  state.online = false; state.ready = false; state.chest = null;
  for (const mp of [remote, bmap, bstatic, smap]) mp.clear();
  if (was) {
    L.clearWorld();
    if (soloId !== null) player.id = soloId;
    if (savedRender !== null) G.render = savedRender;
    player.god = player.bypass = player.staffTanks = false;
  }
}

// ---------------------------------------------------------------------------
// applying a snapshot
// ---------------------------------------------------------------------------
function mirrorTank(id, label, style, verified, human) {
  const t = new L.Tank(0, 0, style || DEFAULT_STYLE, label || '?', false);
  t.id = id; t.verified = !!verified; t.human = !!human; t.track = new Track(); t.ck = ''; t.fresh = true;
  remote.set(id, t);
  tanks.push(t);
  return t;
}

function applySnapshot(m) {
  const at = performance.now();
  const me = m.me;

  // --- you ---
  const cls = CLASS_KEYS[me.cls] || 'basic';
  const key = cls + ':' + me.lv + ':' + me.up.join(',');
  if (player.cls !== cls) { player.cls = cls; player.clsVer++; }
  player.level = me.lv; player.xp = me.xp; player.totalXp = me.tx; player.points = me.pt; player.pointsTotal = me.pp;
  UPGRADES.forEach((k, i) => { player.upg[k] = me.up[i]; });
  if (key !== myKey) { myKey = key; player.recalc(); }
  player.hp = me.hp; player.kills = me.kl; player.combatUntil = G.t + me.cb; player.shieldUntil = G.t + (me.shd || 0);
  state.clean = me.cl !== 0;
  player.slowT = G.t + (me.sl || 0);
  player.shards = me.sd || 0; UPGRADES.forEach((k, i) => { player.caps[k] = me.cp[i]; });
  player.bypass = !!me.by; player.bypassCap = me.cap; player.god = !!me.god; player.staffTanks = !!me.st;
  const wasDead = player.dead;
  player.dead = !!me.d; player.killedBy = me.kb || '';
  if (player.dead) { const i = tanks.indexOf(player); if (i >= 0) tanks.splice(i, 1); srv = null; }
  else if (!tanks.includes(player)) tanks.push(player);

  // --- tanks ---
  if (m.tn) for (const [id, label, style, verified, human] of m.tn) {
    const old = remote.get(id);
    if (old) { old.label = label; old.verified = !!verified; } else if (id !== state.id) mirrorTank(id, label, style, verified, human);
  }
  const seen = new Set();
  for (const r of m.tk) {
    const [id, x, z, aim, hp, maxHp, level, ci, charge, beamLen, vx, vz, wind, oh, shieldLeft] = r;
    if (id === state.id) {
      srv = { at, x, z, vx, vz };
      if (wasDead && !player.dead) { player.px = x; player.pz = z; player.vx = vx; player.vz = vz; player.aim = aim; }
      player.charge = charge; player.beamLen = beamLen; player.railReady = beamLen > 0; player.wind = wind || 0; player.overheated = !!oh;
      continue;
    }
    seen.add(id);
    let t = remote.get(id) || mirrorTank(id);
    const ck = ci + ':' + level;
    if (ck !== t.ck) {
      t.ck = ck; t.cls = CLASS_KEYS[ci] || 'basic'; t.clsVer++; t.level = level; t.recalc();
    }
    if (hp < t.hp) t.lastHit = G.t;
    t.maxHp = maxHp; t.hp = hp; t.shieldUntil = G.t + (shieldLeft || 0); t.charge = charge; t.beamLen = beamLen; t.railReady = beamLen > 0; t.wind = wind || 0; t.overheated = !!oh; t.vx = vx; t.vz = vz;
    t.shown = true; t.dead = false;
    if (t.fresh) { t.fresh = false; t.px = x; t.pz = z; t.aim = aim; }
    t.track.push(at, x, z, aim);
  }
  for (const [id, t] of remote) {
    if (seen.has(id)) continue;
    remote.delete(id);
    const i = tanks.indexOf(t); if (i >= 0) tanks.splice(i, 1);
  }

  // --- bullets ---
  if (m.bn) for (const [id, hex, y, own, fx, l0, rot, vs] of m.bn) bstatic.set(id, { hex, y, own: own === state.id, fx: fx || 0, l0: l0 || 0, rot: rot || 0, vs: vs || 1 });
  const seenB = new Set();
  for (let i = 0; i < m.bl.length; i += 4) {
    const id = m.bl[i], x = m.bl[i + 1], z = m.bl[i + 2], r = m.bl[i + 3];
    let b = bmap.get(id);
    if (!b) {
      const st = bstatic.get(id) || { hex: 0xffffff, y: .6 };
      b = { id, x, z, y: st.y, r, size: r * 2, hex: st.hex, vx: 0, vz: 0, dead: false, track: new Track(), endAt: 0, own: !!st.own, fx: st.fx || 0, life0: st.l0 || 0, rot: st.rot || 0, vs: st.vs || 1, born: at };
      bmap.set(id, b); bullets.push(b);
    }
    b.r = r; b.size = r * 2; b.endAt = 0;
    b.track.push(at, x, z, 0);
    seenB.add(id);
  }
  for (const [id, b] of bmap) if (!seenB.has(id) && !b.endAt) b.endAt = at;       // stays until the interpolation catches up

  // --- shapes ---
  if (m.sh) for (const [id, k, x, z, rot, vx, vz, spin, hp] of m.sh) {
    let s = smap.get(id);
    if (!s) {
      const sp = L.SHAPE_SPECS[k];
      s = { id, k, kind: sp.kind, radius: sp.r * .95, x, z, rot, vx, vz, spin, dead: false, hp: hp === undefined ? sp.hp : hp, maxHp: sp.hp };
      smap.set(id, s); loaded.add(s);
    } else { s.x = x; s.z = z; s.rot = rot; s.vx = vx; s.vz = vz; s.spin = spin; if (hp !== undefined) s.hp = hp; }
  }
  state.chest = m.ch ? { id: m.ch[0], x: m.ch[1], z: m.ch[2], hp: m.ch[3], maxHp: m.ch[4] } : null;
  if (m.shx) for (const id of m.shx) { const s = smap.get(id); if (s) { loaded.delete(s); smap.delete(id); } }

  // --- things that happened, board, admin info ---
  if (m.ev) for (const e of m.ev) { if (e.t === 'popup') L.addPopup(e.msg); else if (e.t === 'inventory') { if (hooks.onReward) hooks.onReward({ inventory: e.inventory }); } else if (e.t === 'chestReward') { L.addPopup('A CHEST was added to your inventory!'); } else L.events.push(e); }
  if (m.lb) { state.lb = m.lb; state.players = m.on; }
}

// ---------------------------------------------------------------------------
// every frame
// ---------------------------------------------------------------------------
// inp = { moveX, moveZ, aim, spin, shooting } exactly like the offline game's input
export function tick(dt, inp) {
  const now = performance.now();
  L.clientTick(dt);
  if (G.render !== lastView) { lastView = G.render; send({ t: 'view', r: G.render }); }       // tell the server how far you can see

  // --- your tank: move right away, ease towards where the server says you are ---
  if (!player.dead) {
    if (inp.spin) player.aim -= L.CFG.SPIN_SPEED * dt;
    else if (inp.aim !== null && inp.aim !== undefined) player.aim = inp.aim;
    L.stepMove(player, inp.moveX, inp.moveZ, dt);
    if (srv) {
      const age = (now - srv.at) / 1000 + state.rtt / 2000;            // how old the server's news is by now
      const ex = srv.x + srv.vx * age, ez = srv.z + srv.vz * age;
      const dx = ex - player.px, dz = ez - player.pz;
      if (Math.hypot(dx, dz) > 30) { player.px = ex; player.pz = ez; player.vx = srv.vx; player.vz = srv.vz; }
      else {
        const k = 1 - Math.exp(-dt * 5);
        player.px += dx * k; player.pz += dz * k;
        player.vx += (srv.vx - player.vx) * Math.min(1, dt * 2); player.vz += (srv.vz - player.vz) * Math.min(1, dt * 2);
      }
    }
  }

  // --- everyone else, a little in the past ---
  const rt = now - INTERP_MS;
  const rtOwn = now + Math.min(state.rtt / 2, 120);                      // your own bullets are not delayed: they are drawn where the server has them by now
  for (const t of remote.values()) {
    if (t.track.sample(rt, tmp)) { t.px = tmp.x; t.pz = tmp.z; t.aim = tmp.a; }
  }
  let w = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    const brt = b.own ? rtOwn : rt;
    if (b.endAt && brt >= b.endAt) { bmap.delete(b.id); bstatic.delete(b.id); continue; }
    // Spikes brake sharply every server tick. Linear snapshot extrapolation
    // ignores that drag and can fling their visuals far beyond the real server
    // position (especially for the owning client, which normally extrapolates 260ms).
    // Interpolate spikes only; hold their last authoritative position until the
    // next snapshot instead of guessing their velocity.
    const extrapolationCap = b.fx === 3 ? 0 : (b.own ? 260 : 120);
    if (b.track.sample(brt, tmp, extrapolationCap)) { b.x = tmp.x; b.z = tmp.z; }
    bullets[w++] = b;
  }
  bullets.length = w;
  for (const s of smap.values()) {                                      // shapes: drift and spin between the server's updates
    s.x += s.vx * dt; s.z += s.vz * dt; s.rot += s.spin * dt;
    const f = 1 - .15 * dt; s.vx *= f; s.vz *= f;
  }

  // --- tell the server what you are doing: at once when something changes (up to INPUT_HZ), and 5 times a second when nothing does ---
  const shooting = !!inp.shooting;
  const r2 = (v) => Math.round(v * 100) / 100;
  const cur = { mx: r2(inp.moveX), mz: r2(inp.moveZ), aim: inp.aim === null || inp.aim === undefined ? null : r2(inp.aim), sp: inp.spin ? 1 : 0, sh: shooting ? 1 : 0 };
  const changed = !lastIn || cur.mx !== lastIn.mx || cur.mz !== lastIn.mz || cur.aim !== lastIn.aim || cur.sp !== lastIn.sp || cur.sh !== lastIn.sh;
  if ((changed && now - lastSend >= 1000 / INPUT_HZ - 2) || shooting !== lastShoot || now - lastSend >= 200) {
    lastSend = now; lastShoot = shooting; lastIn = cur;
    send({ t: 'in', ...cur });                                          // the current aim always goes along with a shot
  }
  if (now - pingT > 2000) { pingT = now; send({ t: 'ping', c: now }); }
}

// ---- things you ask the server to do ----
export const upgrade = (k) => send({ t: 'up', k });
export const upgradeMax = (k) => send({ t: 'upmax', k });
export const evolve = (c) => send({ t: 'evo', c });
export const openChest = () => send({ t: 'openChest' });
export const buyCap = (k) => send({ t: 'cap', k });
export const reset = () => send({ t: 'reset' });
export const respawn = () => send({ t: 'respawn' });
export const admin = (op, o = {}) => send({ t: 'admin', op, ...o });
