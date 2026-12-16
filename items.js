// items.js - everything a player can own in their bag. Shared by the client (bag UI), the server (chest rolls)
// and accounts.js (saving), so there is ONE place to add an item or change a drop chance.
//
//   key     must match the tank key in tree.js for tank items (owning it unlocks that evolution forever)
//   rarity  one of RARITIES below
//   rap     "recent average price" - the value shown in the bag. Placeholder numbers: tune freely.
//   weight  chance to come out of a chest, relative to the other weights (chest items only; 0 = never drops)

export const RARITIES = {
  epic:      { label: 'Epic',      rank: 1, color: '#b45cff' },
  legendary: { label: 'Legendary', rank: 2, color: '#ffb52e' },
  mythic:    { label: 'Mythic',    rank: 3, color: '#ff3b3b' },
  secret:    { label: 'Secret',    rank: 4, color: '#ff2a2a' },
};

export const ITEMS = {
  chest:         { name: 'Chest',          kind: 'chest', rarity: 'legendary', rap: 8500,   weight: 0 },
  super:         { name: 'Super',          kind: 'tank',  rarity: 'mythic',    rap: 42350,  weight: 45 },
  ultraspiker:   { name: 'Ultraspiker',    kind: 'tank',  rarity: 'mythic',    rap: 58720,  weight: 40 },
  tripleRailgun: { name: 'Triple Railgun', kind: 'tank',  rarity: 'secret',    rap: 116603, weight: 15 },
};

export const ITEM_KEYS = Object.keys(ITEMS);
export const MAX_STACK = 99999;

// a clean { key: count } object with every known item present (unknown keys dropped, counts clamped)
export function cleanInventory(v) {
  const out = {};
  for (const k of ITEM_KEYS) out[k] = Math.max(0, Math.min(MAX_STACK, Math.floor(Number(v && v[k]) || 0)));
  return out;
}

// pick what a chest gives. `rng` returns 0..1 (the server uses Math.random).
export function rollChest(rng = Math.random) {
  const drops = ITEM_KEYS.filter((k) => ITEMS[k].weight > 0);
  let total = 0;
  for (const k of drops) total += ITEMS[k].weight;
  let r = rng() * total;
  for (const k of drops) { r -= ITEMS[k].weight; if (r < 0) return k; }
  return drops[drops.length - 1];
}
