// BotArena bot interface: a bot is a pure function bid(visibleState) -> integer bid | null (pass).
// visibleState = { seed, leg, orderIndex, ordersLeft, order:{size,ceiling}, cost,
//                  ownCapacity, ownScore, seat }  — a bot never sees the rival's bid or capacity.
// Every reference bot below is deterministic: same visible state, same bid, always.

export function hashStringToSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededUnitInterval(key) { // deterministic pseudo-random in [0,1) from a string key
  let h = hashStringToSeed(key);
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const clampBid = (bid, s) => (bid > s.cost && bid <= s.order.ceiling && s.ownCapacity >= s.order.size) ? Math.round(bid) : null;

// Sprint bids one point above cost: wins almost every order it can carry, profit 1 per order.
export function sprintBot(s) { return clampBid(s.cost + 1, s); }
// Marge bids near the ceiling: few wins, but each win pays a fat margin.
export function margeBot(s) { return clampBid(Math.max(s.cost + 2, Math.floor(s.order.ceiling * 0.86)), s); }
// Sniper only enters when the ceiling leaves at least 2 points of margin per capacity unit.
export function sniperBot(s) {
  if (s.order.ceiling - s.cost < 2 * s.order.size) return null;
  return clampBid(s.cost + Math.ceil(s.order.size * 1.6), s);
}
// Ausdauer rations capacity: skips big low-margin orders early, spends freely near the end.
export function ausdauerBot(s) {
  const marginPerUnit = (s.order.ceiling - s.cost) / s.order.size;
  const pressure = s.ordersLeft <= 6 ? 0 : (s.ownCapacity / Math.max(1, s.ordersLeft));
  if (marginPerUnit < 1.2 && pressure < 1.4) return null;
  return clampBid(s.cost + Math.max(1, Math.round(s.order.size * (pressure < 1 ? 1.8 : 0.8))), s);
}
// Zufall-fix is seeded pseudo-random: its "randomness" is a hash of seed+leg+order, so replays match.
export function zufallFixBot(s) {
  const r = seededUnitInterval(`${s.seed}|zufall|${s.leg}|${s.orderIndex}`);
  if (r < 0.15) return null;
  return clampBid(s.cost + 1 + Math.floor(r * Math.max(1, s.order.ceiling - s.cost - 1)), s);
}
// Taktik adapts to scarcity: capacity per remaining order sets how cheap it dares to bid.
// makeTaktikBot(params) is the versioned bot the comparison screen tunes.
export function makeTaktikBot(params = {}) {
  const p = { aggression: 0.55, reserve: 0.35, minMarginPerUnit: 0.6, ...params };
  return function taktikBot(s) {
    const scarcity = s.ownCapacity / Math.max(1, s.ordersLeft); // units available per order left
    if (scarcity < p.reserve && (s.order.ceiling - s.cost) / s.order.size < p.minMarginPerUnit + 1) return null;
    const headroom = s.order.ceiling - s.cost;
    if (headroom / s.order.size < p.minMarginPerUnit) return null;
    const cheapness = Math.min(1, Math.max(0, scarcity / 1.6)) * p.aggression;
    return clampBid(s.cost + Math.max(1, Math.round(headroom * (1 - cheapness))), s);
  };
}
export const taktikBot = makeTaktikBot();

export const referenceBots = [
  { id: 'sprint', name: 'Sprint', tagline: 'Bids cost+1, wins volume', color: '#ffb020', bid: sprintBot },
  { id: 'marge', name: 'Marge', tagline: 'Bids near the ceiling, fat margins', color: '#ff5d8f', bid: margeBot },
  { id: 'taktik', name: 'Taktik', tagline: 'Adapts to capacity and orders left', color: '#37d99a', bid: taktikBot },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random, replay-safe', color: '#9b8cff', bid: zufallFixBot },
  { id: 'sniper', name: 'Sniper', tagline: 'Only rich orders, mid bids', color: '#4cc3ff', bid: sniperBot },
  { id: 'ausdauer', name: 'Ausdauer', tagline: 'Rations capacity to the end', color: '#ff8a5c', bid: ausdauerBot },
];
export const botById = (id) => referenceBots.find((b) => b.id === id) || referenceBots[0];
