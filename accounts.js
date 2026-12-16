// accounts.js - optional login / sign-up on top of Firebase Auth + Firestore.
// The Firebase SDK is loaded lazily, so if it is blocked, offline or not configured the game still runs (as guest).
import { FIREBASE_CONFIG } from './firebase-config.js';
import { PERMS } from './perms.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const USERNAME_RE = /^[A-Za-z0-9_]{3,14}$/;

// Everything the UI needs. Listen with onChange().
//   ready: we know whether someone is signed in   enabled: Firebase is configured and loaded
//   user: Firebase user | null                    profile: { username, bestScore, bestLevel, totalKills, gamesPlayed } | null
//   profile.verified: has the blue check
//   needsUsername: signed in but has no profile yet (e.g. sign-up was interrupted)
export const state = { ready: false, enabled: false, user: null, profile: null, needsUsername: false, staff: null,
  wallet: null, inventory: {}, walletLoaded: false, walletOk: false, boardBest: 0 };   // wallet: { s: shards, c: caps } from Firestore (null = this account has none yet)   // staff: null | { role }

const listeners = new Set();
const emit = () => { for (const f of listeners) { try { f(state); } catch (e) { console.error(e); } } };
export function onChange(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }

let fb = null, signingUp = false, runKills = 0, chain = Promise.resolve();
const appErr = (code) => Object.assign(new Error(code), { code });
const configured = () => !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && !/^PASTE/i.test(FIREBASE_CONFIG.apiKey) && FIREBASE_CONFIG.projectId && !/^PASTE/i.test(FIREBASE_CONFIG.projectId));
const need = () => { if (!fb) throw appErr('app/disabled'); };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const normalize = (d) => ({ username: String(d.username || '?'), bestScore: num(d.bestScore), bestLevel: num(d.bestLevel, 1), totalKills: num(d.totalKills), gamesPlayed: num(d.gamesPlayed), verified: d.verified === true });

export async function init() {
  if (fb) return;
  if (!configured()) { state.ready = true; emit(); return; }
  try {
    const [appM, authM, fsM] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const app = appM.initializeApp(FIREBASE_CONFIG);
    fb = { authM, fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
    state.enabled = true;
    authM.onAuthStateChanged(fb.auth, onAuth);        // fires once at start (restores a saved login), then on every sign in / out
  } catch (err) {
    console.warn('Accounts unavailable, playing as guest only:', err);
    fb = null; state.enabled = false; state.ready = true; emit();
  }
}

async function onAuth(user) {
  if (signingUp) return;                              // signUp() sets the state itself once the username is claimed
  state.user = user; state.profile = null; state.needsUsername = false; state.staff = null; state.ready = true;
  state.wallet = null; state.inventory = {}; state.walletLoaded = false; state.walletOk = false; state.boardBest = 0;
  emit();
  if (user) await loadProfile(user, 0);
}

async function loadProfile(user, tries) {
  const { doc, getDoc } = fb.fsM;
  try {
    const snap = await getDoc(doc(fb.db, 'users', user.uid));
    if (!state.user || state.user.uid !== user.uid) return;       // signed out / switched meanwhile
    if (snap.exists()) state.profile = normalize(snap.data()); else state.needsUsername = true;
    emit();
    if (state.profile) { await loadStaff(user); loadWallet(user); loadBoardBest(user); }
  } catch (err) {
    if (tries < 5 && state.user && state.user.uid === user.uid) setTimeout(() => loadProfile(user, tries + 1), 3000);
  }
}

// What each staff role may do lives in perms.js (shared with the game server).
export const can = (perm) => !!(state.staff && (PERMS[state.staff.role] || {})[perm]);

// Staff list: Firestore collection "staff", document ID = the player's username in lowercase, field  role  =
// "owner" | "admin" | "tester". The owner manages admins and testers from the Owner panel. Players can only read their own entry.
async function loadStaff(user) {
  const { doc, getDoc } = fb.fsM;
  try {
    const snap = await getDoc(doc(fb.db, 'staff', state.profile.username.toLowerCase()));
    if (!state.user || state.user.uid !== user.uid) return;
    state.staff = snap.exists() ? { role: String(snap.data().role || '').trim().toLowerCase() } : null;
  } catch (err) { state.staff = null; }
  emit();
}

// ---- wallet: shards + unlocked stat caps, one per account, shared by Bot Server and FFA Online ----
// Firestore collection "wallets", document ID = the player's uid (only that player may read or write it; see firestore-rules-additions.txt).
async function loadWallet(user) {
  const { doc, getDoc } = fb.fsM;
  let w = null, ok = false;
  try {
    const snap = await getDoc(doc(fb.db, 'wallets', user.uid));
    ok = true;
    if (snap.exists()) { w = { s: num(snap.data().shards), c: snap.data().caps || {} }; state.inventory = cleanInventory(snap.data().inventory); } else state.inventory = {}; 
  } catch (err) { console.warn('Could not load the shard wallet (are the Firestore rules published?):', err); }
  if (!state.user || state.user.uid !== user.uid) return;
  state.wallet = w; state.walletOk = ok; state.walletLoaded = true;
  emit();
}
function cleanInventory(v) { const out = {}; for (const k of ['chest', 'super', 'ultraspiker', 'tripleRailgun']) out[k] = Math.max(0, Math.min(99999, Math.floor(num(v && v[k])))); return out; }
let walletChain = Promise.resolve();
export function saveWallet(w) {                          // w = { s, c }
  if (!fb || !state.user || !state.walletOk) return;
  const { doc, setDoc, serverTimestamp } = fb.fsM, uid = state.user.uid;
  walletChain = walletChain.then(() => setDoc(doc(fb.db, 'wallets', uid), { shards: w.s, caps: w.c, updatedAt: serverTimestamp() }, { merge: true })).catch((e) => console.warn('Could not save shards:', e));
}

export function saveInventory(inventory) {
  if (!fb || !state.user || !state.walletOk) return;
  const { doc, setDoc, serverTimestamp } = fb.fsM, uid = state.user.uid;
  const clean = cleanInventory(inventory);
  walletChain = walletChain.then(() => setDoc(doc(fb.db, 'wallets', uid), { inventory: clean, updatedAt: serverTimestamp() }, { merge: true }))
    .catch((e) => console.warn('Could not save inventory:', e));
}

// ---- global leaderboard: highest level reached in FFA Online (never from Bot Server, never after using the admin panel) ----
// Firestore collection "leaderboard", document ID = username in lowercase.
async function loadBoardBest(user) {
  const { doc, getDoc } = fb.fsM;
  try {
    const snap = await getDoc(doc(fb.db, 'leaderboard', state.profile.username.toLowerCase()));
    if (state.user && state.user.uid === user.uid) state.boardBest = snap.exists() ? num(snap.data().level) : 0;
  } catch (err) { /* leaderboard rules not published yet */ }
}
export async function reportLevel(level) {
  if (!fb || !state.user || !state.profile || !(level > state.boardBest)) return;
  const prev = state.boardBest;
  state.boardBest = level;
  const { doc, setDoc, serverTimestamp } = fb.fsM;
  try {
    // rank sorts by level, and for the same level whoever got there first stays on top
    await setDoc(doc(fb.db, 'leaderboard', state.profile.username.toLowerCase()), {
      username: state.profile.username, uid: state.user.uid, level, rank: level * 2e9 + (2e9 - Math.floor(Date.now() / 1000)),
      verified: state.profile.verified === true, updatedAt: serverTimestamp(),
    });
  } catch (err) { state.boardBest = prev; console.warn('Could not update the leaderboard:', err); }
}
export async function fetchBoard() {
  need();
  const { collection, getDocs, query, orderBy, limit } = fb.fsM;
  const snap = await getDocs(query(collection(fb.db, 'leaderboard'), orderBy('rank', 'desc'), limit(10)));
  return snap.docs.map((d) => ({ username: String(d.data().username || d.id), level: num(d.data().level), verified: d.data().verified === true }));
}

// Reserve the username and create the profile in one transaction, so two people can never get the same name.
async function claim(user, username) {
  const { doc, runTransaction, serverTimestamp } = fb.fsM;
  const lower = username.toLowerCase();
  const nameRef = doc(fb.db, 'usernames', lower), userRef = doc(fb.db, 'users', user.uid);
  await runTransaction(fb.db, async (tx) => {
    if ((await tx.get(nameRef)).exists()) throw appErr('app/username-taken');
    tx.set(nameRef, { uid: user.uid });
    tx.set(userRef, { username, usernameLower: lower, bestScore: 0, bestLevel: 1, totalKills: 0, gamesPlayed: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  return normalize({ username });
}

export async function signUp(username, email, password) {
  need();
  if (!USERNAME_RE.test(username)) throw appErr('app/bad-username');
  const { doc, getDoc } = fb.fsM;
  if ((await getDoc(doc(fb.db, 'usernames', username.toLowerCase()))).exists()) throw appErr('app/username-taken');
  signingUp = true;
  try {
    const cred = await fb.authM.createUserWithEmailAndPassword(fb.auth, email, password);
    try {
      state.profile = await claim(cred.user, username);
      state.user = cred.user; state.needsUsername = false; state.staff = null;
    } catch (err) {                                   // somebody grabbed the name a moment ago: undo the account
      try { await fb.authM.deleteUser(cred.user); }
      catch (e) { state.user = cred.user; state.profile = null; state.needsUsername = true; }
      throw err;
    }
  } finally { signingUp = false; emit(); }
}

export async function claimUsername(username) {            // for a signed-in account that has no username yet
  need();
  if (!state.user) throw appErr('app/not-signed-in');
  if (!USERNAME_RE.test(username)) throw appErr('app/bad-username');
  state.profile = await claim(state.user, username);
  state.needsUsername = false;
  emit();
}

// a fresh Firebase ID token: the game server uses it to check who you are (and your staff role) before you join
export async function getIdToken() {
  if (!fb || !state.user) return null;
  try { return await state.user.getIdToken(); } catch (e) { return null; }
}

export async function logIn(email, password) { need(); await fb.authM.signInWithEmailAndPassword(fb.auth, email, password); }
export async function logOut() { need(); await fb.authM.signOut(fb.auth); }
export async function resetPassword(email) { need(); await fb.authM.sendPasswordResetEmail(fb.auth, email); }

// ---- owner tools (the Firestore rules only allow these for the owner) ----
export const owner = {
  async find(name) {
    need();
    if (!can('owner')) throw appErr('app/not-owner');
    const lower = String(name).trim().toLowerCase();
    if (!USERNAME_RE.test(lower)) throw appErr('app/bad-username');
    const { doc, getDoc } = fb.fsM;
    const n = await getDoc(doc(fb.db, 'usernames', lower));
    if (!n.exists()) throw appErr('app/no-such-user');
    const uid = n.data().uid;
    const [u, s] = await Promise.all([getDoc(doc(fb.db, 'users', uid)), getDoc(doc(fb.db, 'staff', lower))]);
    if (!u.exists()) throw appErr('app/no-such-user');
    return { uid, lower, username: String(u.data().username), verified: u.data().verified === true, role: s.exists() ? String(s.data().role || '').trim().toLowerCase() : '' };
  },
  // cur = what find() returned, next = { role: '' | 'tester' | 'admin', verified: bool }
  async save(cur, next) {
    need();
    if (!can('owner')) throw appErr('app/not-owner');
    const { doc, setDoc, deleteDoc, updateDoc, serverTimestamp } = fb.fsM;
    if (cur.role !== 'owner' && next.role !== cur.role) {
      if (next.role) await setDoc(doc(fb.db, 'staff', cur.lower), { role: next.role, updatedAt: serverTimestamp() });
      else await deleteDoc(doc(fb.db, 'staff', cur.lower));
    }
    if (!!next.verified !== !!cur.verified) {
      await updateDoc(doc(fb.db, 'users', cur.uid), { verified: !!next.verified });
      if (state.user && cur.uid === state.user.uid && state.profile) { state.profile.verified = !!next.verified; emit(); }
    }
  },
  async listStaff() {
    need();
    const { collection, getDocs } = fb.fsM;
    const snap = await getDocs(collection(fb.db, 'staff'));
    return snap.docs.map((d) => ({ name: d.id, role: String(d.data().role || '') })).sort((x, y) => x.name.localeCompare(y.name));
  },
  async listVerified() {
    need();
    const { collection, getDocs, query, where, limit } = fb.fsM;
    const snap = await getDocs(query(collection(fb.db, 'users'), where('verified', '==', true), limit(100)));
    return snap.docs.map((d) => ({ name: String(d.data().usernameLower || ''), username: String(d.data().username || '') })).sort((x, y) => x.name.localeCompare(y.name));
  },
};

// ---- saving progress ----
export function beginRun() { runKills = 0; }

// Returns 'saved' | 'pending' (queued, will sync when online) | 'skipped' (guest) | 'error'.
// Calls are queued one after another so the cached profile never races itself.
export function saveProgress(run, finished = false) {
  const job = chain.then(() => doSave(run, finished));
  chain = job.catch(() => {});
  return job.catch((err) => { console.warn('Could not save progress:', err); return 'error'; });
}
async function doSave({ score, kills, level }, finished) {
  if (!fb || !state.user || !state.profile) return 'skipped';
  const p = state.profile;
  const addKills = Math.max(0, Math.floor(kills) - runKills);
  const bestScore = Math.max(p.bestScore, Math.floor(score) || 0);
  const bestLevel = Math.max(p.bestLevel, Math.floor(level) || 1);
  if (!finished && addKills === 0 && bestScore === p.bestScore && bestLevel === p.bestLevel) return 'saved';
  const { doc, updateDoc, increment, serverTimestamp } = fb.fsM;
  const write = updateDoc(doc(fb.db, 'users', state.user.uid), {
    bestScore, bestLevel, totalKills: increment(addKills), gamesPlayed: increment(finished ? 1 : 0), updatedAt: serverTimestamp(),
  });
  write.catch(() => {});
  // Offline, Firestore keeps the write queued and the promise just waits, so stop waiting after 8 s.
  const result = await Promise.race([write.then(() => 'saved'), new Promise((r) => setTimeout(() => r('pending'), 8000))]);
  runKills += addKills;
  p.bestScore = bestScore; p.bestLevel = bestLevel; p.totalKills += addKills; if (finished) p.gamesPlayed += 1;
  emit();
  return result;
}

export function friendlyError(err) {
  const c = (err && err.code) || '';
  switch (c) {
    case 'app/disabled': return 'Accounts are not set up on this copy of the game yet.';
    case 'app/username-taken': return 'That username is taken. Try another one.';
    case 'app/bad-username': return 'Username: 3 to 14 letters, numbers or _ only.';
    case 'app/no-such-user': return 'No player with that username.';
    case 'app/not-owner': return 'Only the owner can do that.';
    case 'auth/email-already-in-use': return 'That email already has an account. Try logging in.';
    case 'auth/invalid-email': return 'That email address does not look right.';
    case 'auth/weak-password': return 'Password needs at least 6 characters.';
    case 'auth/missing-password': return 'Enter your password.';
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': case 'auth/invalid-login-credentials':
      return 'Wrong email or password.';
    case 'auth/too-many-requests': return 'Too many tries. Wait a minute and try again.';
    case 'auth/network-request-failed': return 'Network problem. Check your connection.';
    case 'auth/operation-not-allowed': return 'Email sign-in is not switched on in Firebase yet.';
    case 'permission-denied': return 'The database refused that. Check that firestore.rules are published.';
    default: return 'Something went wrong. Please try again.';
  }
}
