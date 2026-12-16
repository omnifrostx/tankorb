// server.js - the authoritative multiplayer server for Tank Orb ("FFA Online").
//
//   node server.js            (needs Node 18 or newer, nothing to install)
//
// It runs the SAME simulation as the single-player game (logic.js) but for everybody at once. Players only send
// their controls; the server decides what happens, so editing the page in a browser cannot give anyone XP, tanks,
// admin powers or god mode. Signed-in players prove who they are with their Firebase login token, and the server
// looks up their username, blue check and staff role itself.
//
// It also serves the game files (index.html and friends), so one service can host the whole game.
//
//   env:  PORT (8080)   BOTS (8)   MAX_PLAYERS (24)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from './logic.js';
import { PROTOCOL, TICK_HZ, SNAP_EVERY, VIEW, fingerprint } from './protocol.js';
import { permsOf } from './perms.js';
import { FIREBASE_CONFIG } from './firebase-config.js';
import { ITEMS, cleanInventory, rollChest } from './items.js';

const PORT = Number(process.env.PORT) || 8080;
const BOTS = Math.max(0, Number(process.env.BOTS ?? 8));
const MAX_PLAYERS = Math.max(1, Number(process.env.MAX_PLAYERS) || 24);
const ROOT = path.dirname(fileURLToPath(import.meta.url));

const DT = 1 / TICK_HZ;
const FP = fingerprint();
const MAX_MSG = 16 * 1024;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------------------
// minimal WebSocket server (RFC 6455): text frames, ping / pong, close, fragmentation
// ---------------------------------------------------------------------------
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(op, payload) {
  const n = payload.length;
  let head;
  if (n < 126) { head = Buffer.alloc(2); head[1] = n; }
  else if (n < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  head[0] = 0x80 | op;
  return Buffer.concat([head, payload]);
}

class Conn {
  constructor(sock) {
    this.sock = sock; this.buf = Buffer.alloc(0); this.frag = []; this.fragLen = 0; this.fragOp = 0;
    this.open = true; this.msgs = 0; this.msgWindow = Date.now();
    this.onText = () => {}; this.onClose = () => {};
    sock.setNoDelay(true);
    sock.on('data', (d) => this.data(d));
    sock.on('close', () => this.closed());
    sock.on('error', () => this.closed());
  }
  send(text) {
    if (!this.open) return false;
    if (this.sock.writableLength > 512 * 1024) return false;             // a slow connection: drop this message instead of piling up memory
    this.sock.write(frame(0x1, Buffer.from(text)));
    return true;
  }
  close(code = 1000, reason = '') {
    if (!this.open) return;
    const r = Buffer.from(reason).subarray(0, 100);
    const p = Buffer.alloc(2 + r.length); p.writeUInt16BE(code, 0); r.copy(p, 2);
    try { this.sock.write(frame(0x8, p)); this.sock.end(); } catch (e) { /* already gone */ }
    this.closed();
  }
  closed() { if (!this.open) return; this.open = false; try { this.sock.destroy(); } catch (e) { /* ignore */ } this.onClose(); }
  data(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    while (this.open && this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = !!(b0 & 0x80), op = b0 & 0x0f, masked = !!(b1 & 0x80);
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_MSG)) return this.close(1009, 'too big');
        len = Number(big); off = 10;
      }
      if (!masked) return this.close(1002, 'unmasked');                  // browsers always mask
      if (len > MAX_MSG) return this.close(1009, 'too big');
      if (this.buf.length < off + 4 + len) return;                        // wait for the rest of the frame
      const mask = this.buf.subarray(off, off + 4);
      const body = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) return this.close(1000);
      if (op === 0x9) { if (this.open) this.sock.write(frame(0xA, body)); continue; }
      if (op === 0xA) continue;
      if (op === 0x1 || op === 0x2) { this.fragOp = op; this.frag = [body]; this.fragLen = len; }
      else if (op === 0x0) { this.frag.push(body); this.fragLen += len; if (this.fragLen > MAX_MSG) return this.close(1009, 'too big'); }
      else return this.close(1002, 'bad opcode');
      if (!fin) continue;
      const msg = Buffer.concat(this.frag); this.frag = []; this.fragLen = 0;
      const now = Date.now();                                             // at most ~100 messages a second per connection
      if (now - this.msgWindow > 1000) { this.msgWindow = now; this.msgs = 0; }
      if (++this.msgs > 200) return this.close(1008, 'too many messages');
      if (this.fragOp === 0x1) this.onText(msg.toString('utf8'));
    }
  }
}

// ---------------------------------------------------------------------------
// who is this player? (Firebase login token -> username, blue check, staff role)
// ---------------------------------------------------------------------------
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;
const firebaseReady = !!(FIREBASE_CONFIG.projectId && !/^PASTE/i.test(FIREBASE_CONFIG.projectId));

async function fsGet(docPath, token) {
  const res = await fetch(`${FS_BASE}/${docPath}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(7000),
  });
  let body = null;
  try { body = await res.json(); } catch (e) { /* 404s may have no useful body */ }
  return { status: res.status, fields: (body && body.fields) || {} };
}

// ---------------------------------------------------------------------------
// Inventories are owned by the SERVER. They live in Firestore collection `inventories/{uid}`, which the rules lock
// against every client (read and write), and the server reads / writes it with a service account.
//   env FIREBASE_SERVICE_ACCOUNT       the service-account JSON (as text)   or
//   env FIREBASE_SERVICE_ACCOUNT_FILE  path to that JSON file
// Without it, nothing is persisted: signed-in players start empty and keep what they win only until they leave.
// The client's own idea of its inventory is never read.
// ---------------------------------------------------------------------------
let SA = null;
try {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || (process.env.FIREBASE_SERVICE_ACCOUNT_FILE ? fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8') : '');
  if (raw) SA = JSON.parse(raw);
} catch (e) { console.error('Bad service account:', e.message); }
const invPersistent = !!(SA && SA.client_email && SA.private_key && firebaseReady);
let saToken = { v: '', exp: 0 };
if (!invPersistent) console.warn('WARNING: inventories are NOT being saved. Set FIREBASE_SERVICE_ACCOUNT (the service-account JSON) and restart.');
async function saAccessToken() {
  if (saToken.v && saToken.exp > Date.now() + 60000) return saToken.v;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({ iss: SA.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 });
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(SA.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${sig}`, signal: AbortSignal.timeout(7000),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('service account login failed');
  saToken = { v: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return saToken.v;
}
const safeUid = (uid) => /^[A-Za-z0-9_-]{6,128}$/.test(uid);
async function loadInventory(uid) {            // throws if it cannot be read, so we never overwrite a real inventory with an empty one
  const r = await fsGet(`inventories/${encodeURIComponent(uid)}`, await saAccessToken());
  if (r.status === 404) return cleanInventory(null);
  if (r.status !== 200) throw new Error('inventory read failed ' + r.status);
  const o = {}; for (const k of Object.keys(r.fields)) o[k] = Number(r.fields[k].integerValue);
  return cleanInventory(o);
}
const invChains = new Map();
function saveInventoryFor(uid, inv) {          // writes are queued per player so they land in order
  if (!invPersistent || !uid) return;
  const clean = cleanInventory(inv), keys = Object.keys(clean);
  const job = async () => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(`${FS_BASE}/inventories/${encodeURIComponent(uid)}?${keys.map((k) => 'updateMask.fieldPaths=' + k).join('&')}`, {
          method: 'PATCH', headers: { Authorization: `Bearer ${await saAccessToken()}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: Object.fromEntries(keys.map((k) => [k, { integerValue: String(clean[k]) }])) }), signal: AbortSignal.timeout(7000),
        });
        if (res.ok) return;
        throw new Error('status ' + res.status);
      } catch (e) { log(`inventory save for ${uid} failed (try ${attempt}): ${e.message}`); await new Promise((r) => setTimeout(r, 1500 * attempt)); }
    }
  };
  invChains.set(uid, (invChains.get(uid) || Promise.resolve()).then(job));
}
// the signed-in player's own inventory, so the Bag can show it on the main menu (read only)
async function serveInventory(req, res) {
  const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
  const reply = (code, body) => { res.writeHead(code, head); res.end(body ? JSON.stringify(body) : undefined); };
  if (req.method === 'OPTIONS') return reply(204);
  if (!invPersistent) return reply(503, { error: 'saving-off' });
  let uid;
  try {
    uid = (await verifyLogin(String(req.headers.authorization || '').replace(/^Bearer /, ''))).uid;
    if (!safeUid(uid)) throw new Error('odd uid');
  } catch (e) { return reply(401, { error: 'login' }); }
  try {
    await invChains.get(uid);                       // let a save that is still running finish first
    reply(200, { inventory: await loadInventory(uid), wallet: await loadWallet(uid) });
  } catch (e) { log('inventory fetch failed:', e.message); reply(502, { error: 'read' }); }
}
// Shards and stat caps are server-owned too: `serverWallets/{uid}`, which no Firestore rule opens to players.
async function readDoc(docPath) {             // null = no such document; throws if it cannot be read
  const r = await fsGet(docPath, await saAccessToken());
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error('wallet read failed ' + r.status);
  return r.fields;
}
const toNum = (v) => Math.floor(Number(v && (v.integerValue ?? v.doubleValue))) || 0;
function cleanWallet(s, caps) {
  const c = {};
  for (const k of L.UPGRADES) c[k] = Math.max(L.MAX_UPG, Math.min(L.ABS_MAX_UPG, Math.floor(Number(caps && caps[k])) || L.MAX_UPG));
  return { s: Math.max(0, Math.min(1e7, Math.floor(Number(s)) || 0)), c };
}
async function loadWallet(uid) {
  await invChains.get(uid);                     // let a save that is still running finish first
  let f = await readDoc(`serverWallets/${encodeURIComponent(uid)}`);
  if (!f) f = await readDoc(`wallets/${encodeURIComponent(uid)}`);     // first time only: carry over the old wallet
  const old = (f && f.caps && f.caps.mapValue && f.caps.mapValue.fields) || {};
  const caps = {}; for (const k of L.UPGRADES) caps[k] = toNum(old[k]);
  return cleanWallet(toNum(f && f.shards), caps);
}
function persistWallet(c) {
  if (!invPersistent || !c || !c.uid || !c.walletLoaded || !c.tank) return;
  const w = cleanWallet(c.tank.shards, c.tank.caps), snap = JSON.stringify(w), uid = c.uid;
  if (snap === c.walletSaved) return;
  c.walletSaved = snap;
  const fields = { shards: { integerValue: String(w.s) }, caps: { mapValue: { fields: Object.fromEntries(L.UPGRADES.map((k) => [k, { integerValue: String(w.c[k]) }])) } } };
  const job = async () => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(`${FS_BASE}/serverWallets/${encodeURIComponent(uid)}`, {
          method: 'PATCH', headers: { Authorization: `Bearer ${await saAccessToken()}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields }), signal: AbortSignal.timeout(7000),
        });
        if (res.ok) return;
        throw new Error('status ' + res.status);
      } catch (e) { log(`wallet save for ${uid} failed (try ${attempt}): ${e.message}`); await new Promise((r) => setTimeout(r, 1500 * attempt)); }
    }
  };
  invChains.set(uid, (invChains.get(uid) || Promise.resolve()).then(job));
}
const persistConn = (c) => { if (c && c.uid && c.invLoaded && c.tank) saveInventoryFor(c.uid, c.tank.inventory); };

function jwtPayload(tok) {
  try { return JSON.parse(Buffer.from(String(tok).split('.')[1], 'base64url').toString('utf8')); } catch (e) { return null; }
}

// Returns { uid, username, verified, role }. Firestore itself rejects forged or expired tokens (the staff rule
// requires a signed-in user), so a 200 / 404 answer proves the token is real.
async function verifyLogin(token) {
  const p = jwtPayload(token);
  if (!p || !p.sub || p.aud !== FIREBASE_CONFIG.projectId || !(p.exp * 1000 > Date.now())) throw new Error('bad token');
  const u = await fsGet(`users/${p.sub}`, token);
  if (u.status !== 200 || !u.fields.username) throw new Error('no profile');
  const username = u.fields.username.stringValue;
  const lower = String(username).toLowerCase();
  const s = await fsGet(`staff/${lower}`, token);
  if (s.status !== 200 && s.status !== 404) throw new Error('token rejected');
  const role = s.status === 200 && s.fields.role ? String(s.fields.role.stringValue || '').trim().toLowerCase() : '';
  return { uid: p.sub, username, verified: u.fields.verified ? u.fields.verified.booleanValue === true : false, role };
}

async function nameIsRegistered(name) {        // guests may not wear a registered player's name (it could be someone verified)
  if (!firebaseReady) return false;
  try { return (await fsGet(`usernames/${name.toLowerCase()}`, null)).status === 200; } catch (e) { return false; }
}

// ---------------------------------------------------------------------------
// the world
// ---------------------------------------------------------------------------
L.CFG.NUM_BOTS = BOTS;
L.setRender(VIEW);
L.initWorld();
const WALLS = L.exportWalls();
log(`world ready: ${L.walls.length} walls, ${L.tanks.length} bots, arena ${L.CFG.ARENA}`);

const conns = new Set();          // every open websocket
const players = new Set();        // the ones that finished joining
let tick = 0, lbCache = [];
const CHEST_INTERVAL = 5 * 60 * 1000;
const CHEST_HP = L.CHEST_HP;          // 5x the 15,000 HP yellow omega cube = 75,000
const CHEST_HALF = L.CHEST_SIZE / 2;  // the chest is a square crate 2x as wide as the omega cube
let chest = null, chestSeq = 0, nextChestAt = Date.now() + CHEST_INTERVAL;

const cleanName = (s) => String(s || '').replace(/[^\w .\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
const randomStyle = () => { const h = Math.floor(Math.random() * 360); return { body: [h, .5, .95], cap: [(h + 180) % 360, .8, .9] }; };

function uniqueLabel(base, except) {
  const taken = new Set([...players].filter((p) => p !== except).map((p) => p.tank.label.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; i < 100; i++) { const s = `${base.slice(0, 11)} ${i}`; if (!taken.has(s.toLowerCase())) return s; }
  return `${base.slice(0, 8)} ${Math.floor(Math.random() * 900 + 100)}`;
}

async function hello(c, m) {
  if (c.helloDone) return;
  c.helloDone = true;
  if (m.v !== PROTOCOL || m.fp !== FP) { c.send(JSON.stringify({ t: 'err', code: 'version', msg: 'The game was updated. Refresh the page to play online.' })); return c.close(1000, 'version'); }
  if (players.size >= MAX_PLAYERS) { c.send(JSON.stringify({ t: 'err', code: 'full', msg: 'The server is full. Try again in a minute.' })); return c.close(1000, 'full'); }
  let id = { uid: '', username: '', verified: false, role: '' };
  try {
    if (m.token) {
      id = await verifyLogin(m.token);
    } else {
      const want = cleanName(m.name);
      if (want && await nameIsRegistered(want)) {
        c.send(JSON.stringify({ t: 'err', code: 'name', msg: 'That name belongs to a registered player. Pick another name or sign in.' }));
        return c.close(1000, 'name');
      }
    }
  } catch (e) {
    log('login check failed:', e.message);
    c.send(JSON.stringify({ t: 'err', code: 'auth', msg: 'Could not verify your login. Sign in again, or play as a guest.' }));
    return c.close(1000, 'auth');
  }
  if (!c.open) return;
  if (id.uid) for (const p of players) if (p.uid === id.uid) {                 // same account in a second tab: the old one is dropped
    p.send(JSON.stringify({ t: 'err', code: 'dup', msg: 'You joined from somewhere else.' }));
    p.close(1000, 'dup');
  }
  const label = uniqueLabel(id.username || cleanName(m.name) || 'Guest' + (1000 + Math.floor(Math.random() * 9000)));
  const tank = L.createHuman(label, randomStyle());
  const perms = permsOf(id.role);
  tank.verified = !!id.verified;
  tank.staffTanks = !!perms.storm;
  tank.bypassCap = perms.uncapped ? 9999 : 100;
  tank.inventory = cleanInventory(null);          // NEVER taken from the client
  let invLoaded = false, wallet = null;
  if (id.uid && invPersistent) {
    try { if (!safeUid(id.uid)) throw new Error('odd uid'); tank.inventory = await loadInventory(id.uid); invLoaded = true; wallet = await loadWallet(id.uid); }
    catch (e) {
      log('inventory load failed:', e.message);
      c.send(JSON.stringify({ t: 'err', code: 'inv', msg: 'Could not load your inventory. Try again in a moment.' }));
      return c.close(1000, 'inv');
    }
  }
  if (!c.open) return;
  L.spawnHuman(tank);
  if (wallet) { tank.shards = wallet.s; Object.assign(tank.caps, wallet.c); }     // NEVER taken from the client
  c.walletLoaded = !!wallet; c.walletSaved = '';
  c.tank = tank; c.invLoaded = invLoaded; c.uid = id.uid; c.role = id.role; c.perms = perms; c.label = label;
  c.known = { tanks: new Set(), bullets: new Set(), shapes: new Map() };
  c.view = VIEW;                                   // how far this player can see; they report their render distance with a 'view' message
  c.inT = Date.now(); c.evq = []; c.wasDead = false; c.diedAt = 0; c.adminT = 0; c.adminN = 0; c.respawnAt = 0; c.tainted = false;
  players.add(c);
  sendInventory(c);                                // the server's inventory is the only one the client ever sees
  if (id.uid && !invPersistent) c.evq.push({ t: 'popup', msg: 'Inventory saving is off on this server. New items will be lost when you leave.' });
  log(`+ ${label}${id.uid ? ' (account' + (id.role ? ', ' + id.role : '') + ')' : ' (guest)'}  players: ${players.size}`);
  c.send(JSON.stringify({
    t: 'welcome', id: tank.id, label, verified: tank.verified, role: id.role, perms, walls: WALLS, arena: L.CFG.ARENA,
    view: VIEW, maxView: L.CFG.RENDER_MAX, tickHz: TICK_HZ, snapEvery: SNAP_EVERY,
  }));
}

function sendInventory(c) { c.evq.push({ t: 'inventory', inventory: cleanInventory(c.tank && c.tank.inventory) }); }
const num = (v, lo, hi, d = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const targetOf = (v) => (v === 'self' || v === 'bots' ? v : /^\d{1,9}$/.test(String(v)) ? String(v) : 'self');

function onMessage(c, text) {
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'hello') return void hello(c, m);
  if (m.t === 'ping') return void c.send(JSON.stringify({ t: 'pong', c: m.c }));
  if (!c.tank) return;
  const t = c.tank;
  c.seen = Date.now();
  switch (m.t) {
    case 'in': {                                   // controls: a direction (at most length 1), where to aim, whether to shoot
      let mx = num(m.mx, -1, 1), mz = num(m.mz, -1, 1);
      const n = Math.hypot(mx, mz); if (n > 1) { mx /= n; mz /= n; }
      t.inp.moveX = mx; t.inp.moveZ = mz;
      t.inp.aim = m.aim === null || m.aim === undefined ? null : num(m.aim, -1000, 1000, 0);
      t.inp.spin = !!m.sp; t.inp.shooting = !!m.sh;
      if (!t.dead && !t.inp.spin && t.inp.aim !== null) t.aim = t.inp.aim;   // aim takes effect at once, so a shot fired this tick leaves along the barrel the player sees
      c.inT = Date.now();
      break;
    }
    case 'view': c.view = num(m.r, L.CFG.RENDER_MIN, L.CFG.RENDER_MAX, VIEW); break;
    case 'up': if (!t.dead && L.UPGRADES.includes(m.k)) t.upgrade(m.k); break;
    case 'upmax': if (!t.dead && L.UPGRADES.includes(m.k)) t.maxUpgrade(m.k); break;       // MAX button: all points into one stat
    case 'cap': if (L.UPGRADES.includes(m.k) && t.buyCap(m.k)) persistWallet(c); break;                // spend shards to raise a stat's cap
    case 'evo': if (!t.dead && typeof m.c === 'string' && t.evolveOptions().includes(m.c) && t.evolve(m.c)) sendInventory(c); break;
    case 'openChest':
      if (!t.dead && t.inventory && t.inventory.chest > 0) {
        t.inventory = cleanInventory(t.inventory);
        const item = rollChest();                                   // the SERVER rolls the prize, never the client
        t.inventory.chest--; t.inventory[item]++;
        sendInventory(c);
        persistConn(c);
        c.evq.push({ t: 'popup', msg: `You opened a CHEST and found ${ITEMS[item].name}!` });
        log(`${c.label} opened a chest: ${item}`);
      }
      break;
    case 'reset': if (!t.dead) t.resetBuild(); break;
    case 'respawn': if (t.dead && Date.now() - c.diedAt > 700) { L.spawnHuman(t); c.wasDead = false; } break;
    case 'admin': adminOp(c, m); break;
    case 'test': if (process.env.SPHERE_TEST === '1' && m.op === 'kill') L.killTank(t, null); break;   // only for automated tests (off unless SPHERE_TEST=1)
    default: break;
  }
}

// admin panel actions: only for staff, checked here (never trusting the browser)
function adminOp(c, m) {
  if (!c.perms.panel) return;
  c.tainted = true;                                  // using the admin panel at all keeps this run off the global leaderboard
  const now = Date.now();
  if (now - c.adminT < 1000) { if (++c.adminN > 15) return; } else { c.adminT = now; c.adminN = 0; }
  const t = c.tank, tg = targetOf(m.target);
  switch (m.op) {
    case 'targets': c.send(JSON.stringify({ t: 'targets', list: L.adminTargets(t) })); return;
    case 'xp': L.adminGiveXp(m.n, tg, t); break;
    case 'lvl': L.adminGiveLevels(m.n, tg, t); break;
    case 'pts': L.adminGivePoints(m.n, t); break;
    case 'bypass': t.bypass = !!m.on; break;
    case 'god': if (c.perms.god) t.god = !!m.on; break;
    case 'spawn': L.adminSpawnBots(m.count, m.xp, String(m.cls || 'random'), t, m.stats); break;
    case 'chest':
      if (spawnChest(true)) c.evq.push({ t: 'popup', msg: 'An admin spawned a chest on the map!' });
      else c.evq.push({ t: 'popup', msg: 'A chest is already on the map.' });
      break;
    case 'clear': L.adminClearBots(); break;
    default: return;
  }
  log(`admin ${c.label}: ${m.op} ${m.target || ''} ${m.n ?? m.on ?? ''}`);
}

function drop(c) {
  conns.delete(c);
  if (c.tank) {
    persistWallet(c);
    players.delete(c);
    L.removeHuman(c.tank);
    log(`- ${c.label}  players: ${players.size}`);
    c.tank = null;
  }
}

// Chests are server-owned. Their position, health, and reward are never chosen by a client.
function spawnChest(force = false) {
  if (chest || (!force && Date.now() < nextChestAt)) return false;
  // anywhere on the map that is clear of walls (the crate is big, so keep a whole crate-and-a-bit of room around it)
  const room = L.CHEST_SIZE * .8, lim = L.CFG.ARENA - room - 10;
  let p = null;
  for (let i = 0; i < 80 && !p; i++) {            // L.freePos only looks at one wall cell, so double-check against every wall
    const q = L.freePos(0, 0, lim, lim, room);
    if (!L.walls.some((w) => { const dx = q.x - w.x, dz = q.z - w.z, lu = dx * w.c + dz * w.s, lv = -dx * w.s + dz * w.c;
      return Math.hypot(lu - Math.max(-w.hw, Math.min(w.hw, lu)), lv - Math.max(-w.hd, Math.min(w.hd, lv))) < room; })) p = q;
  }
  if (!p) p = { x: 0, z: 0 };
  chest = { id: ++chestSeq, x: p.x, z: p.z, hp: CHEST_HP, maxHp: CHEST_HP };
  log(`chest ${chest.id} spawned at ${Math.round(p.x)}, ${Math.round(p.z)}${force ? ' (admin)' : ''}`);
  for (const c of players) c.evq.push({ t: 'popup', msg: 'A CHEST appeared on the map! Check your minimap.' });
  return true;
}
function damageChest() {
  if (!chest) return;
  // Bullets that survived the normal simulation can damage the chest. The server removes
  // each hit bullet and calculates damage from its actual server-side stats.
  for (let i = L.bullets.length - 1; i >= 0 && chest; i--) {
    const b = L.bullets[i];
    if (!b || b.dead || !b.owner || b.owner.dead) continue;
    const shooter = [...players].find((p) => p.tank === b.owner);
    if (!shooter) continue; // only real FFA players can claim chests
    // the crate is a square: distance from the bullet to the nearest point of the box
    const ex = Math.max(Math.abs(b.x - chest.x) - CHEST_HALF, 0), ez = Math.max(Math.abs(b.z - chest.z) - CHEST_HALF, 0);
    if (ex * ex + ez * ez > (b.r || 0) ** 2) continue;
    const damage = Math.max(1, Number(b.bh) * Number(b.dpb));
    chest.hp = Math.max(0, chest.hp - (Number.isFinite(damage) ? damage : 1));
    L.bullets.splice(i, 1);
    if (chest.hp <= 0) {
      const owner = b.owner;
      const winner = shooter;
      if (winner) { owner.inventory = cleanInventory(owner.inventory); owner.inventory.chest++; sendInventory(winner); persistConn(winner); winner.evq.push({ t: 'chestReward', item: 'chest', id: chest.id }); }
      log(`chest ${chest.id} claimed by ${owner.label}: CHEST`);
      chest = null; nextChestAt = Date.now() + CHEST_INTERVAL;
    }
  }
}

// ---------------------------------------------------------------------------
// snapshots: what one player gets to see (everything within VIEW units), sent 20 times a second
// ---------------------------------------------------------------------------
const CLS_INDEX = Object.fromEntries(L.CLASS_KEYS.map((k, i) => [k, i]));

function snapshot(c) {
  const me = c.tank, px = me.px, pz = me.pz, known = c.known, now = performance.now(), R2 = c.view * c.view;

  const tk = [], tn = [], seenT = new Set();
  for (const t of L.tanks) {
    if (t.dead) continue;
    const dx = t.px - px, dz = t.pz - pz;
    if (t !== me && dx * dx + dz * dz > R2) continue;
    seenT.add(t.id);
    tk.push([t.id, r2(t.px), r2(t.pz), r2(t.aim), Math.round(t.hp), Math.round(t.maxHp), t.level, CLS_INDEX[t.cls], r2(t.charge), Math.round(t.beamLen), r1(t.vx), r1(t.vz), r2(t.wind), t.overheated ? 1 : 0, r1(Math.max(0, t.shieldUntil - L.G.t))]);
    if (!known.tanks.has(t.id)) { known.tanks.add(t.id); tn.push([t.id, t.label, t.style, t.verified ? 1 : 0, t.isPlayer ? 1 : 0]); }
  }
  for (const id of known.tanks) if (!seenT.has(id)) known.tanks.delete(id);

  const bl = [], bn = [], seenB = new Set();
  for (const b of L.bullets) {
    const dx = b.x - px, dz = b.z - pz;
    if (dx * dx + dz * dz > R2) continue;
    seenB.add(b.id);
    bl.push(b.id, r1(b.x), r1(b.z), r2(b.r));
    if (!known.bullets.has(b.id)) { known.bullets.add(b.id); bn.push([b.id, b.hex, r2(b.y), b.owner ? b.owner.id : 0, b.fx || 0, r2(b.life0 || 0), r2(b.rot || 0), b.vs && b.vs !== 1 ? r2(b.vs) : 0]); }
  }
  for (const id of known.bullets) if (!seenB.has(id)) known.bullets.delete(id);

  // shapes: sent when they first come into view, again while they are drifting, and once more when they stop
  const sh = [], shx = [], seenS = new Set();
  for (const s of L.loaded) {
    const dx = s.x - px, dz = s.z - pz;
    if (dx * dx + dz * dz > R2) continue;
    seenS.add(s.id);
    const rec = known.shapes.get(s.id), moving = Math.abs(s.vx) + Math.abs(s.vz) > .05;
    const hp = Math.max(0, Math.ceil(s.hp));
    if (!rec || rec.hp !== hp || (moving && now - rec.at > 500) || (!moving && rec.moving)) {      // (also re-sent whenever its health changes, for the health bar)
      sh.push([s.id, s.k, r2(s.x), r2(s.z), r2(s.rot), r2(s.vx), r2(s.vz), r2(s.spin), hp]);
      known.shapes.set(s.id, { at: now, moving, hp });
    }
  }
  for (const id of known.shapes.keys()) if (!seenS.has(id)) { shx.push(id); known.shapes.delete(id); }

  const msg = {
    t: 's', n: tick, gt: r2(L.G.t),
    me: {
      hp: Math.round(me.hp), lv: me.level, xp: Math.round(me.xp), tx: Math.round(me.totalXp), pt: me.points, pp: me.pointsTotal,
      up: L.UPGRADES.map((k) => me.upg[k]), cls: CLS_INDEX[me.cls], kl: me.kills, cb: r1(me.combatLeft()),
      cl: c.tainted ? 0 : 1, sl: r1(Math.max(0, me.slowT - L.G.t)), sd: me.shards, cp: L.UPGRADES.map((k) => me.caps[k]),
      d: me.dead ? 1 : 0, kb: me.killedBy, shd: r1(Math.max(0, me.shieldUntil - L.G.t)), by: me.bypass ? 1 : 0, cap: me.bypassCap, god: me.god ? 1 : 0, st: me.staffTanks ? 1 : 0,
    },
    tk, bl,
  };
  if (chest) msg.ch = [chest.id, r2(chest.x), r2(chest.z), Math.ceil(chest.hp), chest.maxHp];
  if (tn.length) msg.tn = tn;
  if (bn.length) msg.bn = bn;
  if (sh.length) msg.sh = sh;
  if (shx.length) msg.shx = shx;
  if (c.evq.length) { msg.ev = c.evq; c.evq = []; }
  if (tick % (TICK_HZ / 2) === 0) { msg.lb = lbCache; msg.on = players.size; }
  c.send(JSON.stringify(msg));
}

function step() {
  L.update(DT, L.NO_INPUT);
  spawnChest();
  damageChest();
  tick++;
  const evs = L.events;
  if (evs.length) {
    for (const c of players) {
      for (const e of evs) {
        if (c.evq.length > 80) break;
        if (e.to !== undefined) { if (e.to === c.tank.id) c.evq.push(e); }
        else if (typeof e.x === 'number') {
          const dx = e.x - c.tank.px, dz = e.z - c.tank.pz;
          if (dx * dx + dz * dz < (c.view + 20) * (c.view + 20)) c.evq.push(e);
        }
      }
    }
    evs.length = 0;
  }
  const now = Date.now();
  let want = VIEW;                                          // the world is simulated as far out as the farthest-seeing player needs
  for (const c of players) if (c.view > want) want = c.view;
  if (want !== L.G.render) L.setRender(want);
  for (const c of players) {
    if (c.tank.dead && !c.wasDead) { c.wasDead = true; c.diedAt = now; }
    if (now - c.inT > 1000) { const i = c.tank.inp; i.moveX = i.moveZ = 0; i.shooting = false; i.spin = false; }   // tab went quiet: stand still, stop shooting
  }
  if (tick % (TICK_HZ / 2) === 0) {
    lbCache = L.tanks.filter((t) => !t.dead).sort((a, b) => b.totalXp - a.totalXp).slice(0, 8)
      .map((t) => [t.label, t.level, Math.round(t.totalXp), t.verified ? 1 : 0, t.id]);
  }
  if (tick % SNAP_EVERY === 0) for (const c of players) snapshot(c);
}

let acc = 0, lastT = performance.now();
setInterval(() => {
  const now = performance.now();
  acc += (now - lastT) / 1000; lastT = now;
  if (!players.size) { acc = 0; return; }                 // nobody here: the world sleeps
  let n = 0;
  while (acc >= DT && n < 4) { step(); acc -= DT; n++; }
  if (acc > DT * 4) acc = 0;                              // we fell far behind: skip ahead instead of spiralling
}, 8);

setInterval(() => { for (const c of players) persistWallet(c); }, 5000);     // shards earned while playing

setInterval(() => {                                       // drop connections that went silent
  const now = Date.now();
  for (const c of conns) if (c.tank ? now - c.seen > 45000 : now - c.born > 20000) c.close(1001, 'timeout');
}, 5000);

// ---------------------------------------------------------------------------
// HTTP: the websocket door, a health check, and the game's own files
// ---------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const HIDDEN = new Set(['server.js']);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/inventory') return void serveInventory(req, res);
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return void res.end(JSON.stringify({ ok: true, players: players.size, tanks: L.tanks.length, tick, inventorySaving: invPersistent }));
  }
  let rel = decodeURIComponent(url.pathname);
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (rel === '/' && host === 'tankorb-testing.duckdns.org') rel = '/testing.html';
  else if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ''));
  const ext = path.extname(file).toLowerCase();
  if (!file.startsWith(ROOT) || !MIME[ext] || HIDDEN.has(path.basename(file)) || path.basename(file).startsWith('.')) { res.writeHead(404); return void res.end('Not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return void res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { sock.destroy(); return; }
  sock.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + GUID).digest('base64')}`, '', ''].join('\r\n'));
  const c = new Conn(sock);
  c.born = Date.now(); c.seen = c.born;
  conns.add(c);
  c.onText = (text) => onMessage(c, text);
  c.onClose = () => drop(c);
});

server.listen(PORT, () => log(`Tank Orb server on port ${PORT}  (bots ${BOTS}, max players ${MAX_PLAYERS})`));
process.on('SIGTERM', () => { log('shutting down'); for (const c of conns) c.close(1001, 'restart'); server.close();
  Promise.race([Promise.all(invChains.values()), new Promise((r) => setTimeout(r, 8000))]).then(() => setTimeout(() => process.exit(0), 300)); });   // finish saving first
