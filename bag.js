// bag.js - the Bag (inventory) screen: a tab on the left, a grid of item cards, a detail panel for the selected card,
// and a search bar with your name at the bottom. Pure DOM, no game rules in here.
//
//   const bag = createBag({ getInventory, getName, drawIcon, onOpenChest });
//   bag.toggle() / bag.open() / bag.close() / bag.isOpen()
//   bag.refresh()   call after the inventory changed (new items get a NEW badge and are selected)
//   bag.sync()      call after the inventory was swapped (e.g. logging in) so that does not count as "new"
import { ITEMS, RARITIES } from './items.js';

const SVG = {
  crate: '<svg viewBox="0 0 64 64"><path d="M32 6 58 19 32 32 6 19Z" fill="#ffb15a" stroke="#6b3305" stroke-width="3" stroke-linejoin="round"/><path d="M6 19 32 32V60L6 47Z" fill="#e8741a" stroke="#6b3305" stroke-width="3" stroke-linejoin="round"/><path d="M58 19 32 32V60L58 47Z" fill="#c45a0e" stroke="#6b3305" stroke-width="3" stroke-linejoin="round"/></svg>',
  tank: '<svg viewBox="0 0 64 64"><rect x="26" y="4" width="12" height="28" rx="3" fill="#8cc4ff" stroke="#14315a" stroke-width="3"/><circle cx="32" cy="38" r="19" fill="#ee2d26" stroke="#5a070c" stroke-width="3"/><ellipse cx="25" cy="30" rx="7" ry="4.5" fill="#fff" opacity=".35"/></svg>',
  chest: '<svg viewBox="0 0 64 64"><rect x="6" y="30" width="52" height="27" rx="4" fill="#d28a1e" stroke="#5a3408" stroke-width="3"/><path d="M6 31C6 9 58 9 58 31Z" fill="#f7b733" stroke="#5a3408" stroke-width="3" stroke-linejoin="round"/><rect x="14" y="17" width="7" height="40" fill="#ffe27a" stroke="#5a3408" stroke-width="2.5"/><rect x="43" y="17" width="7" height="40" fill="#ffe27a" stroke="#5a3408" stroke-width="2.5"/><rect x="27" y="27" width="10" height="13" rx="3" fill="#fff3b0" stroke="#5a3408" stroke-width="2.5"/><circle cx="32" cy="32.5" r="2" fill="#5a3408"/><rect x="31" y="33" width="2" height="4" fill="#5a3408"/></svg>',
  close: '<svg viewBox="0 0 40 40"><path d="M9 9 31 31M31 9 9 31" stroke="#fff" stroke-width="8" stroke-linecap="round"/></svg>',
  search: '<svg viewBox="0 0 40 40"><circle cx="17" cy="17" r="9" fill="none" stroke="#7fc4ff" stroke-width="5"/><path d="M24 24 33 33" stroke="#7fc4ff" stroke-width="6" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.8l1.4-6.8L2.2 9.3l6.9-.8z" fill="#ff3b3b" stroke="#6b0a0a" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#ffb81f" stroke="#a15a00" stroke-width="2"/><circle cx="12" cy="12" r="7" fill="none" stroke="#ffe27a" stroke-width="1.6"/><text x="12" y="15" text-anchor="middle" font-family="Fredoka,Arial,sans-serif" font-weight="700" font-size="7" fill="#8a4a00">RAP</text></svg>',
};

const CSS = `
.bag-btn{position:fixed;top:12px;right:14px;z-index:12;display:flex;align-items:center;gap:7px;padding:5px 14px 5px 8px;border-radius:12px;border:3px solid #0b4f86;background:linear-gradient(#37c6ff,#1590e6);color:#fff;font:700 18px Fredoka,Arial,sans-serif;cursor:pointer;-webkit-text-stroke:3px #0b3a63;paint-order:stroke fill;box-shadow:0 3px 0 #0b3a63,0 6px 14px #0005;transition:transform .12s}
.bag-btn:hover{transform:translateY(-1px)}.bag-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #0b3a63}
.bag-btn svg{width:28px;height:28px;flex:none}
.bag-btn .bag-dot{position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#ff3b3b;border:2px solid #fff;color:#fff;font:700 12px/16px Fredoka,Arial,sans-serif;text-align:center;-webkit-text-stroke:0;display:none;animation:bagPulse 1.1s infinite}
.bag-btn.has-new .bag-dot{display:block}
@keyframes bagPulse{50%{transform:scale(1.18)}}
.bag-root{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;font-family:Fredoka,Arial,sans-serif;pointer-events:auto}
.bag-root.open{display:flex}
.bag-backdrop{position:absolute;inset:0;background:rgba(8,14,36,.55);backdrop-filter:blur(3px)}
.bag-window{position:relative;width:min(760px,96vw);max-height:94vh;display:flex;flex-direction:column;align-items:center;padding-top:30px;animation:bagIn .16s ease-out}
@keyframes bagIn{from{transform:scale(.94);opacity:0}}
.bag-title{position:absolute;top:0;left:-6px;z-index:3;display:flex;align-items:center;gap:8px;padding:6px 26px 6px 12px;border-radius:14px 14px 0 0;border:4px solid #14609c;border-bottom:0;background:linear-gradient(#41d0ff,#1a9be8);color:#fff;font:700 30px Fredoka,Arial,sans-serif;-webkit-text-stroke:5px #0c3b66;paint-order:stroke fill}
.bag-title svg{width:42px;height:42px;margin-top:-6px}
.bag-x{position:absolute;top:-6px;right:-14px;z-index:4;width:64px;height:58px;padding:8px;border-radius:12px;border:4px solid #5c0f12;background:linear-gradient(#ff5b52,#d1262a);cursor:pointer;box-shadow:0 4px 0 #5c0f12,0 8px 14px #0006}
.bag-x:hover{filter:brightness(1.12)}.bag-x:active{transform:translateY(2px)}
.bag-x svg{width:100%;height:100%}
.bag-panel{position:relative;width:100%;min-height:0;flex:1;display:flex;border-radius:14px;border:4px solid #fff;outline:4px solid #17426b;background-color:#d6edfb;background-image:conic-gradient(#c3e3f6 25%,transparent 0 50%,#c3e3f6 0 75%,transparent 0);background-size:44px 44px;box-shadow:0 10px 40px #0008;padding:44px 12px 14px 16px}
.bag-side{position:absolute;left:-58px;top:70px;display:flex;flex-direction:column;gap:10px;z-index:2}
.bag-tabbtn{position:relative;width:62px;height:62px;padding:8px 10px 8px 8px;border-radius:14px 0 0 14px;border:4px solid #17426b;border-right:0;background:#8ccdf0;cursor:pointer;transition:transform .12s,background .12s;transform:translateX(8px)}
.bag-tabbtn svg{width:100%;height:100%}
.bag-tabbtn.on{background:#ffffff;transform:translateX(0)}
.bag-tabbtn:hover{filter:brightness(1.08)}
.bag-tabbtn .bag-badge{position:absolute;top:-8px;left:-8px;min-width:22px;height:22px;padding:0 5px;border-radius:11px;background:#ff3b3b;border:2px solid #fff;color:#fff;font:700 13px/18px Fredoka,Arial,sans-serif;text-align:center}
.bag-inner{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;border-radius:12px;border:4px solid #17426b;background:linear-gradient(#4aa6e0,#3a93cf);padding:10px 12px 12px;overflow:hidden}
.bag-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;flex:none}
.bag-head svg{width:36px;height:36px}
.bag-head h2{margin:0;font:700 28px Fredoka,Arial,sans-serif;color:#fff;-webkit-text-stroke:5px #123a63;paint-order:stroke fill}
.bag-grid{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;align-content:start;padding:2px 4px 6px 2px;scrollbar-width:thin;scrollbar-color:#9ad6ff #2b6f9f}
.bag-card{position:relative;aspect-ratio:1;border-radius:14px;border:3px solid;overflow:hidden;cursor:pointer;padding:0;font-family:inherit;transition:transform .1s,filter .1s}
.bag-card:hover{transform:translateY(-2px);filter:brightness(1.1)}
.bag-card.sel{outline:4px solid #fff;outline-offset:1px;filter:brightness(1.18)}
.bag-card::after{content:"";position:absolute;top:0;right:0;width:36px;height:36px;background:linear-gradient(225deg,var(--rc) 50%,transparent 50%)}
.bag-card.r-epic{background:linear-gradient(#eaf6ff,#b9dcf3);border-color:#1b4f7c;--rc:#b45cff}
.bag-card.r-legendary{background:linear-gradient(#fff1c2,#f2b53a);border-color:#7a4a08;--rc:#ff8f1f}
.bag-card.r-mythic{background:radial-gradient(circle at 50% 42%,#a31822,#4d0a10 85%);border-color:#2a0509;--rc:#ff3b3b}
.bag-card.r-secret{background:radial-gradient(circle at 50% 42%,#7d2a2e,#2f0d12 88%);border-color:#2a0509;--rc:#ff2a2a}
.bag-card .bag-ico{position:absolute;left:10%;right:10%;top:12%;bottom:26%;display:flex;align-items:center;justify-content:center}
.bag-card .bag-ico canvas,.bag-card .bag-ico svg{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 3px 2px #0005)}
.bag-card .bag-n,.bag-card .bag-name{position:absolute;z-index:1;color:#fff;font-weight:700;-webkit-text-stroke:4px #1a2238;paint-order:stroke fill;pointer-events:none}
.bag-card .bag-n{top:5px;left:9px;font-size:17px}
.bag-card .bag-name{left:3px;right:3px;bottom:5px;text-align:center;font-size:15px;line-height:1}
.bag-card.r-epic .bag-n,.bag-card.r-epic .bag-name,.bag-card.r-legendary .bag-n,.bag-card.r-legendary .bag-name{-webkit-text-stroke-color:#14315a}
.bag-card.new{animation:bagNew .5s ease-out}
.bag-card.new .bag-ribbon{display:block}
.bag-ribbon{display:none;position:absolute;z-index:2;top:20px;left:-26px;width:100px;transform:rotate(-38deg);background:#3ed15a;border-top:2px solid #14602a;border-bottom:2px solid #14602a;color:#fff;text-align:center;font:700 12px/16px Fredoka,Arial,sans-serif;-webkit-text-stroke:3px #14602a;paint-order:stroke fill}
@keyframes bagNew{0%{transform:scale(.5);opacity:0}60%{transform:scale(1.12)}}
.bag-detail{grid-column:4/span 2;grid-row:1;border-radius:12px;border:3px solid #1b4f7c;overflow:hidden;background:#3e8cc4;color:#fff;align-self:start;display:flex;flex-direction:column}
.bag-dtop{display:flex;align-items:stretch;background:linear-gradient(#37c6ff,#1590e6);border-bottom:3px solid #1b4f7c}
.bag-dthumb{flex:none;width:64px;background:#fff;display:flex;align-items:center;justify-content:center;border-right:3px solid #1b4f7c;padding:6px}
.bag-dthumb canvas,.bag-dthumb svg{width:100%;height:100%;object-fit:contain}
.bag-dtitle{flex:1;min-width:0;padding:6px 8px}
.bag-dtitle b{display:block;font:700 18px/1.1 Fredoka,Arial,sans-serif;-webkit-text-stroke:4px #0c3b66;paint-order:stroke fill}
.bag-rap{display:flex;align-items:center;gap:3px;margin-top:3px;font:700 17px Fredoka,Arial,sans-serif;color:#ffd02e;-webkit-text-stroke:4px #6b3d00;paint-order:stroke fill}
.bag-rap svg{width:22px;height:22px;flex:none}
.bag-drow{padding:6px 10px;font:700 16px Fredoka,Arial,sans-serif;display:flex;align-items:center;gap:6px;-webkit-text-stroke:4px #123a63;paint-order:stroke fill}
.bag-drow.tot{background:#2c6a9c;border-top:3px solid #1b4f7c}
.bag-drow svg{width:18px;height:18px;margin:0 -2px 0 0}
.bag-drow .bag-rv{color:var(--rc)}
.bag-drow .bag-rap{margin:0;font-size:16px}
.bag-open{margin:8px 10px 10px;padding:7px 0;border-radius:11px;border:3px solid #14602a;background:linear-gradient(#5fe27a,#27b44a);color:#fff;font:700 20px Fredoka,Arial,sans-serif;-webkit-text-stroke:4px #14602a;paint-order:stroke fill;cursor:pointer;box-shadow:0 3px 0 #14602a}
.bag-open:hover{filter:brightness(1.1)}.bag-open:active{transform:translateY(2px);box-shadow:0 1px 0 #14602a}
.bag-open:disabled{filter:grayscale(1) brightness(.8);cursor:default}
.bag-empty{grid-column:1/-1;grid-row:2;padding:30px 10px;text-align:center;color:#fff;font:700 18px Fredoka,Arial,sans-serif;-webkit-text-stroke:4px #123a63;paint-order:stroke fill}
.bag-search{position:relative;z-index:3;margin-top:-6px;width:min(330px,80%);display:flex;align-items:center;gap:8px;padding:5px 10px 5px 6px;border-radius:14px;border:4px solid #17426b;background:linear-gradient(#3b8fd0,#2c78b3);box-shadow:0 4px 0 #0e2c4a,0 8px 14px #0006}
.bag-avatar{flex:none;width:44px;height:44px;border-radius:9px;background:#e9f5ff;border:3px solid #17426b;display:flex;align-items:center;justify-content:center;overflow:hidden}
.bag-avatar canvas{width:100%;height:100%}
.bag-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#fff;font:700 22px Fredoka,Arial,sans-serif;-webkit-text-stroke:4px #123a63;paint-order:stroke fill}
.bag-search input::placeholder{color:#fff;opacity:1}
.bag-search svg{flex:none;width:30px;height:30px}
@media (max-width:900px){
  .bag-panel{padding-left:12px}.bag-side{left:auto;right:6px;top:-26px;flex-direction:row;gap:6px}
  .bag-tabbtn{width:46px;height:46px;border-radius:12px 12px 0 0;border:3px solid #17426b;border-bottom:0;transform:none}
  .bag-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .bag-detail{grid-column:1/-1}
  .bag-title{font-size:24px}
}
`;

const TABS = [
  { id: 'tanks',  label: 'Tanks',  svg: SVG.tank,  kind: 'tank' },
  { id: 'chests', label: 'Chests', svg: SVG.chest, kind: 'chest' },
];
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function createBag({ getInventory, getName, drawIcon, onOpenChest, canOpen }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);

  // ---- the button that opens it ----
  const btn = document.createElement('button');
  btn.id = 'inventoryBtn'; btn.className = 'bag-btn interactive'; btn.type = 'button'; btn.title = 'Bag (B)';
  btn.innerHTML = SVG.crate + '<span>Bag</span><span class="bag-dot"></span>';
  document.body.appendChild(btn);

  // ---- the window ----
  const root = document.createElement('div'); root.className = 'bag-root'; root.id = 'bagRoot';
  root.innerHTML = `
    <div class="bag-backdrop"></div>
    <div class="bag-window">
      <div class="bag-title">${SVG.crate}<span>Bag</span></div>
      <button class="bag-x" type="button" aria-label="Close">${SVG.close}</button>
      <div class="bag-panel">
        <div class="bag-side"></div>
        <div class="bag-inner">
          <div class="bag-head"><span class="bag-hicon"></span><h2></h2></div>
          <div class="bag-grid"></div>
        </div>
      </div>
      <label class="bag-search"><span class="bag-avatar"></span><input type="text" maxlength="24" spellcheck="false" autocomplete="off">${SVG.search}</label>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const side = $('.bag-side'), grid = $('.bag-grid'), input = $('.bag-search input');

  const tabBtns = {};
  for (const t of TABS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bag-tabbtn'; b.title = t.label; b.innerHTML = t.svg;
    b.addEventListener('click', () => { tab = t.id; sel = null; render(); });
    side.appendChild(b); tabBtns[t.id] = b;
  }
  const avatarCv = document.createElement('canvas'); avatarCv.width = avatarCv.height = 64;
  $('.bag-avatar').appendChild(avatarCv);
  let avatarDrawn = false;

  let tab = 'tanks', sel = null, last = null;
  const fresh = new Set();

  const sorted = (kind) => Object.keys(ITEMS)
    .filter((k) => ITEMS[k].kind === kind)
    .sort((a, b) => RARITIES[ITEMS[b].rarity].rank - RARITIES[ITEMS[a].rarity].rank || ITEMS[b].rap - ITEMS[a].rap);

  function iconFor(k) {
    const holder = document.createElement('span'); holder.className = 'bag-ico';
    if (ITEMS[k].kind === 'chest') holder.innerHTML = SVG.chest;
    else { const cv = document.createElement('canvas'); cv.width = cv.height = 160; drawIcon(cv, k, ITEMS[k]); holder.appendChild(cv); }
    return holder;
  }

  function render() {
    const inv = getInventory() || {};
    const name = (getName && getName()) || 'Guest';
    input.placeholder = name;
    if (!avatarDrawn) { try { drawIcon(avatarCv, 'basic', { rarity: 'epic', kind: 'tank' }); avatarDrawn = true; } catch (e) {} }
    for (const t of TABS) {
      tabBtns[t.id].classList.toggle('on', t.id === tab);
      const old = tabBtns[t.id].querySelector('.bag-badge'); if (old) old.remove();
      const n = t.id === 'chests' ? (inv.chest || 0) : 0;
      if (n > 0) { const bd = document.createElement('span'); bd.className = 'bag-badge'; bd.textContent = n > 99 ? '99+' : n; tabBtns[t.id].appendChild(bd); }
    }
    const cur = TABS.find((t) => t.id === tab);
    $('.bag-hicon').innerHTML = cur.svg; $('.bag-head h2').textContent = cur.label;

    const q = input.value.trim().toLowerCase();
    const keys = sorted(cur.kind).filter((k) => (inv[k] || 0) > 0 && (!q || ITEMS[k].name.toLowerCase().includes(q) || RARITIES[ITEMS[k].rarity].label.toLowerCase().includes(q)));
    if (!keys.includes(sel)) sel = keys[0] || null;

    grid.textContent = '';
    if (sel) grid.appendChild(detail(sel, inv[sel] || 0));
    for (const k of keys) {
      const it = ITEMS[k];
      const card = document.createElement('button'); card.type = 'button';
      card.className = `bag-card r-${it.rarity}${k === sel ? ' sel' : ''}${fresh.has(k) ? ' new' : ''}`;
      card.appendChild(iconFor(k));
      const n = document.createElement('span'); n.className = 'bag-n'; n.textContent = 'x' + fmtCount(inv[k]);
      const nm = document.createElement('span'); nm.className = 'bag-name'; nm.textContent = it.name;
      const rb = document.createElement('span'); rb.className = 'bag-ribbon'; rb.textContent = 'NEW';
      card.append(n, nm, rb);
      card.addEventListener('click', () => { sel = k; fresh.delete(k); render(); });
      grid.appendChild(card);
    }
    if (!keys.length) {
      const e = document.createElement('div'); e.className = 'bag-empty';
      e.textContent = q ? 'Nothing matches your search.' : cur.kind === 'chest' ? 'No chests yet. Smash one on the map to get it!' : 'No tanks yet. Open a chest to find one!';
      grid.appendChild(e);
    }
    updateButton(inv);
  }
  const fmtCount = (n) => (n >= 10000 ? Math.floor(n / 1000) + 'k' : String(n));

  function detail(k, count) {
    const it = ITEMS[k], r = RARITIES[it.rarity];
    const d = document.createElement('div'); d.className = 'bag-detail'; d.style.setProperty('--rc', r.color);
    const top = document.createElement('div'); top.className = 'bag-dtop';
    const th = document.createElement('div'); th.className = 'bag-dthumb';
    if (it.kind === 'chest') th.innerHTML = SVG.chest; else { const cv = document.createElement('canvas'); cv.width = cv.height = 96; drawIcon(cv, k, it); th.appendChild(cv); }
    const tt = document.createElement('div'); tt.className = 'bag-dtitle';
    tt.innerHTML = `<b></b><div class="bag-rap">${SVG.coin}<span>${fmt(it.rap)}</span></div>`;
    tt.querySelector('b').textContent = `${it.name} [x${fmt(count)}]`;
    top.append(th, tt);
    const rr = document.createElement('div'); rr.className = 'bag-drow';
    rr.innerHTML = `<span>Rarity:</span>${it.rarity === 'mythic' || it.rarity === 'secret' ? SVG.star : ''}<span class="bag-rv">${r.label}</span>`;
    const tr = document.createElement('div'); tr.className = 'bag-drow tot';
    tr.innerHTML = `<span>Total:</span><span class="bag-rap">${SVG.coin}<span>${fmt(it.rap * count)}</span></span>`;
    d.append(top, rr, tr);
    if (it.kind === 'chest') {
      const ob = document.createElement('button'); ob.type = 'button'; ob.className = 'bag-open'; ob.textContent = 'Open';
      const allowed = !canOpen || canOpen();
      if (!allowed) ob.textContent = 'Join FFA to open';
      ob.disabled = count < 1 || !allowed;
      ob.addEventListener('click', () => { if (onOpenChest) onOpenChest(); });
      d.appendChild(ob);
    }
    return d;
  }

  function updateButton(inv) {
    btn.classList.toggle('has-new', fresh.size > 0 && !isOpen());
    btn.querySelector('.bag-dot').textContent = fresh.size ? '!' : '';
  }

  const isOpen = () => root.classList.contains('open');
  function open() { root.classList.add('open'); input.value = ''; render(); }
  function close() { root.classList.remove('open'); fresh.clear(); input.blur(); updateButton(); }
  function toggle() { if (isOpen()) close(); else open(); }

  // what changed since last time: anything that went up is NEW (jump to it)
  function snapshot(inv) { const o = {}; for (const k of Object.keys(ITEMS)) o[k] = Number(inv && inv[k]) || 0; return o; }
  function refresh() {
    const inv = getInventory() || {}, now = snapshot(inv);
    if (last) {
      let jump = null;
      for (const k of Object.keys(ITEMS)) if (now[k] > last[k] && ITEMS[k].kind !== 'chest') { fresh.add(k); jump = k; }
      if (jump && isOpen()) { tab = ITEMS[jump].kind === 'chest' ? 'chests' : 'tanks'; sel = jump; input.value = ''; }
    }
    last = now;
    if (isOpen()) render(); else updateButton();   // nothing to draw while the Bag is closed
  }
  function sync() { last = snapshot(getInventory()); fresh.clear(); if (isOpen()) render(); else updateButton(); }

  btn.addEventListener('click', toggle);
  $('.bag-x').addEventListener('click', close);
  $('.bag-backdrop').addEventListener('click', close);
  input.addEventListener('input', render);
  for (const ev of ['keydown', 'keyup', 'keypress']) input.addEventListener(ev, (e) => e.stopPropagation());   // typing here must not drive the tank
  for (const ev of ['pointerdown', 'mousedown', 'wheel', 'contextmenu']) root.addEventListener(ev, (e) => e.stopPropagation());

  last = snapshot(getInventory());
  return { toggle, open, close, isOpen, refresh, sync, button: btn };
}
