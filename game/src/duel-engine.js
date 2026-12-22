// BotArena duel engine — sealed-bid delivery orders, exactly as the brief lays out:
// 30 orders (size 1-5, ceiling 8-28), 24 capacity per bot per leg, cost 3 per unit,
// a valid bid is an integer above cost and at most the ceiling with capacity to carry it,
// lowest valid bid wins, seat A wins ties (fixed seat priority, shown in the UI),
// the winner spends the capacity and earns bid minus cost, and the same order sequence
// is played twice with the seats swapped. Pure and deterministic: seed + bots = same log.
import { hashStringToSeed } from './bot-strategies.js';

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed: on equal valid bids, the bot in seat A wins the order

export function mulberry32(seedNumber) {
  let a = seedNumber >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateOrderSequence(seed) {
  const rng = mulberry32(hashStringToSeed(`botarena|orders|${seed}`));
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i, size: 1 + Math.floor(rng() * 5), ceiling: 8 + Math.floor(rng() * 21),
  }));
}
export function explainOrderOutcome(step) {
  const { order, bids, winnerSeat } = step;
  const cost = order.size * COST_PER_UNIT;
  const valid = ['A', 'B'].filter((seat) => bids[seat] !== null);
  if (!valid.length) return `No valid bid (cost ${cost}, ceiling ${order.ceiling}) — order goes to nobody.`;
  if (valid.length === 1) return `Only seat ${valid[0]} bid validly (${bids[valid[0]]}); the other passed or could not carry it.`;
  if (bids.A === bids.B) return `Equal bids at ${bids.A} — fixed seat priority gives the order to seat ${SEAT_PRIORITY}.`;
  const loser = winnerSeat === 'A' ? 'B' : 'A';
  return `Seat ${winnerSeat} underbid seat ${loser} ${bids[winnerSeat]} vs ${bids[loser]} and earns ${bids[winnerSeat] - cost}.`;
}
function playLeg(seed, leg, orders, seatBots) {
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const steps = orders.map((order, i) => {
    const cost = order.size * COST_PER_UNIT;
    const bids = {};
    for (const seat of ['A', 'B']) {
      const raw = seatBots[seat].bid({
        seed, leg, orderIndex: i, ordersLeft: ORDERS_PER_DUEL - i, order, cost,
        ownCapacity: capacity[seat], ownScore: score[seat], seat,
      });
      bids[seat] = (Number.isInteger(raw) && raw > cost && raw <= order.ceiling && capacity[seat] >= order.size) ? raw : null;
    }
    let winnerSeat = null;
    if (bids.A !== null && bids.B !== null) winnerSeat = bids.A <= bids.B ? 'A' : 'B'; // seat A priority on ties
    else if (bids.A !== null) winnerSeat = 'A';
    else if (bids.B !== null) winnerSeat = 'B';
    const before = { capacity: { ...capacity }, score: { ...score } };
    let profit = 0;
    if (winnerSeat) {
      profit = bids[winnerSeat] - cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const step = {
      leg, orderIndex: i, order, cost, bids, winnerSeat,
      winnerBotId: winnerSeat ? seatBots[winnerSeat].id : null, profit,
      capacityBefore: before.capacity, scoreBefore: before.score,
      capacityAfter: { ...capacity }, scoreAfter: { ...score },
    };
    step.why = explainOrderOutcome(step);
    return step;
  });
  return { leg, seatBotIds: { A: seatBots.A.id, B: seatBots.B.id }, steps, legScore: { ...score } };
}
// createDuelLog(botX, botY, seed): leg 1 seats X in A, leg 2 swaps the seats on identical orders.
export function createDuelLog(botX, botY, seed) {
  const cleanSeed = String(seed ?? 'arena-42');
  const orders = generateOrderSequence(cleanSeed);
  const legs = [
    playLeg(cleanSeed, 1, orders, { A: botX, B: botY }),
    playLeg(cleanSeed, 2, orders, { A: botY, B: botX }),
  ];
  const totals = {
    [botX.id]: legs[0].legScore.A + legs[1].legScore.B,
    [botY.id]: legs[0].legScore.B + legs[1].legScore.A,
  };
  const winnerBotId = totals[botX.id] === totals[botY.id] ? null
    : (totals[botX.id] > totals[botY.id] ? botX.id : botY.id);
  const log = {
    format: 'botarena-duel-log/v1', seed: cleanSeed,
    bots: [{ id: botX.id, name: botX.name }, { id: botY.id, name: botY.name }],
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, seatPriority: SEAT_PRIORITY },
    orders, legs, totals, winnerBotId,
  };
  log.hash = hashDuelLog(log);
  return log;
}
export function hashDuelLog(log) { // short stable hash of everything that decides the duel
  const core = JSON.stringify([log.seed, log.bots.map((b) => b.id), log.orders,
    log.legs.map((l) => l.steps.map((s) => [s.bids.A, s.bids.B, s.winnerSeat])), log.totals]);
  let h1 = 0xdeadbeef ^ 0, h2 = 0x41c6ce57 ^ 0;
  for (let i = 0; i < core.length; i++) {
    const ch = core.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }
export function importDuelLogJson(text) { // validates shape and recomputes the hash before trusting a log
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/v1' || !Array.isArray(log.legs) || log.legs.length !== 2
      || log.legs.some((l) => !Array.isArray(l.steps) || l.steps.length !== ORDERS_PER_DUEL)) {
    throw new Error('Not a botarena-duel-log/v1 log with 2 legs of 30 orders.');
  }
  const recomputed = hashDuelLog(log);
  if (log.hash && log.hash !== recomputed) throw new Error(`Log hash mismatch: file says ${log.hash}, recomputed ${recomputed}.`);
  log.hash = recomputed;
  return log;
}
export function runRoundRobinLeague(bots, baseSeed) { // every ordered pair duels; 3 pts win, 1 draw
  const table = new Map(bots.map((b) => [b.id, { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0 }]));
  const duels = [];
  for (const x of bots) for (const y of bots) {
    if (x.id === y.id) continue;
    const log = createDuelLog(x, y, `${baseSeed}-${x.id}-vs-${y.id}`);
    duels.push(log);
    for (const b of [x, y]) { const row = table.get(b.id); row.played++; row.scoreFor += log.totals[b.id]; }
    if (!log.winnerBotId) for (const b of [x, y]) { const r = table.get(b.id); r.draws++; r.points += 1; }
    else {
      const w = table.get(log.winnerBotId); w.wins++; w.points += 3;
      table.get(log.winnerBotId === x.id ? y.id : x.id).losses++;
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, avgScore: r.scoreFor / r.played }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { rows, duels };
}
export function compareBotVersions(versionX, versionY, opponents, seeds) {
  // Same three opponents, same seeds: only the version under test changes, so every
  // changed order in the list is caused by the parameter change, nothing else.
  const runs = opponents.map((opp) => seeds.map((seed) => ({
    opponent: opp, seed,
    x: createDuelLog(versionX, opp, seed), y: createDuelLog(versionY, opp, seed),
  }))).flat();
  const changedOrders = [];
  for (const run of runs) {
    for (let leg = 0; leg < 2; leg++) for (let i = 0; i < ORDERS_PER_DUEL; i++) {
      const sx = run.x.legs[leg].steps[i], sy = run.y.legs[leg].steps[i];
      const xWon = sx.winnerBotId === versionX.id, yWon = sy.winnerBotId === versionY.id;
      if (xWon !== yWon || (xWon && sx.profit !== sy.profit)) {
        changedOrders.push({ opponent: run.opponent.name, seed: run.seed, leg: leg + 1, orderIndex: i,
          size: sx.order.size, ceiling: sx.order.ceiling,
          x: xWon ? `won +${sx.profit}` : 'lost/passed', y: yWon ? `won +${sy.profit}` : 'lost/passed' });
      }
    }
  }
  const tally = (key, id) => runs.reduce((acc, r) => acc + r[key].totals[id], 0);
  return { runs, changedOrders, totalX: tally('x', versionX.id), totalY: tally('y', versionY.id) };
}
