// A tiny, made-up idle game for the playtest team's example: lemonade stands on three streets.
// Pure and seeded: create(seed) makes a state, step(S, dt) moves time, the other functions are the player's moves.
// A street's stand sells lemonade to a queue; squeezing needs lemons, which are bought in crates. Reaching level
// OPEN_AT opens the next street; the game is finished when the last stand reaches it.

export const STREETS = ['Harbor Road', 'Market Square', 'Hill Park'];
export const OPEN_AT = 4;
export const MAX_QUEUE = 5;
const PATIENCE = 20;
export const DRY_WAIT = 15;

const rngOf = seed => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

export function create(seed, snap){
  const S = {seed, t: 0, coins: 10, lemons: 6, cups: 0, open: 1, finished: false,
    stands: STREETS.map(() => ({lvl: 1, helper: false})), queue: [], tip: 0, dry: 0,
    stats: {served: 0, lost: 0, upgrades: 0}, ...(snap ? structuredClone(snap) : {})};
  S.rng = rngOf(seed * 31 + Math.round(S.t));
  return S;
}

export const snapshot = S => { const {rng, ...rest} = S; void rng; return structuredClone(rest); };
export const upgradeCost = (S, i) => 8 * S.stands[i].lvl * (i + 1);
export const helperCost = i => 25 * (i + 1);
const valid = (S, i) => Number.isInteger(i) && i >= 0 && i < S.open;

export function step(S, dt){
  S.t += dt;
  // a customer arrives now and then, faster on busier streets; they leave when they have waited too long
  if (S.rng() < dt * (.25 + .1 * S.open) && S.queue.length < MAX_QUEUE){
    S.queue.push({wait: 0, street: Math.floor(S.rng() * S.open)});
  }
  for (const c of S.queue) c.wait += dt;
  const before = S.queue.length;
  S.queue = S.queue.filter(c => c.wait < PATIENCE);
  S.stats.lost += before - S.queue.length;
  // the team's first finding: a player out of lemons and cups with under 4 coins was stuck for good, and one
  // who never buys crates stalled too. Now the grocer drops a free crate after DRY_WAIT seconds with nothing to sell.
  S.dry = !S.lemons && !S.cups ? S.dry + dt : 0;
  if (S.dry >= DRY_WAIT){ S.lemons += 3; S.dry = 0; }
  if (!S.tip && S.rng() < dt / 60) S.tip = 8;
  if (S.tip) S.tip = Math.max(0, S.tip - dt);
  // a hired helper squeezes and serves on their own street, slowly
  S.stands.forEach((st, i) => { if (st.helper && i < S.open && S.rng() < dt * .15){ squeeze(S, i); serve(S, 0); } });
}

export function squeeze(S, i){
  if (!valid(S, i) || S.lemons < 1) return false;
  S.lemons -= 1; S.cups += 2; return true;
}
export function serve(S, q){
  if (!Number.isInteger(q) || !S.queue[q] || S.cups < 1) return false;
  const c = S.queue.splice(q, 1)[0];
  S.cups -= 1; S.coins += 2 + S.stands[c.street].lvl; S.stats.served++; return true;
}
export function buyLemons(S){
  if (S.coins < 4) return false;
  S.coins -= 4; S.lemons += 6; return true;
}
export function upgrade(S, i){
  if (!valid(S, i) || S.stands[i].lvl >= OPEN_AT + 2 || S.coins < upgradeCost(S, i)) return false;
  S.coins -= upgradeCost(S, i); S.stands[i].lvl++; S.stats.upgrades++;
  const top = S.open - 1;
  if (i === top && S.stands[i].lvl >= OPEN_AT){ if (S.open < STREETS.length) S.open++; else S.finished = true; }
  return true;
}
export function hire(S, i){
  if (!valid(S, i) || S.stands[i].helper || S.coins < helperCost(i)) return false;
  S.coins -= helperCost(i); S.stands[i].helper = true; return true;
}
export function catchTip(S){
  if (!S.tip) return false;
  S.tip = 0; S.coins += 6; return true;
}

// what the screen says is stopping the player
export function blocked(S){
  const out = [];
  if (S.queue.length && !S.cups && !S.lemons) out.push({kind: 'lemons'});
  if (S.queue.length >= MAX_QUEUE) out.push({kind: 'queue'});
  return out;
}
