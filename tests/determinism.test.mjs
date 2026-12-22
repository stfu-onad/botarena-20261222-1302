// Run: node tests/determinism.test.mjs  (exit 0 = all pass)
import assert from 'node:assert';
import { referenceBots, botById, makeTaktikBot } from '../game/src/bot-strategies.js';
import { createDuelLog, exportDuelLogJson, importDuelLogJson, runRoundRobinLeague, compareBotVersions } from '../game/src/duel-engine.js';

let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('same seed + same bots = byte-identical log and hash', () => {
  const a = createDuelLog(botById('taktik'), botById('zufall-fix'), 'arena-42');
  const b = createDuelLog(botById('taktik'), botById('zufall-fix'), 'arena-42');
  assert.equal(exportDuelLogJson(a), exportDuelLogJson(b));
  assert.equal(a.hash, b.hash);
  console.log('   seed arena-42 hash', a.hash, 'totals', a.totals);
});
ok('different seed = different orders', () => {
  const a = createDuelLog(botById('sprint'), botById('marge'), 'arena-42');
  const b = createDuelLog(botById('sprint'), botById('marge'), 'arena-43');
  assert.notDeepEqual(a.orders, b.orders);
});
ok('rules: 30 orders, size 1-5, ceiling 8-28, bids valid, capacity/score accounting', () => {
  for (const x of referenceBots) for (const y of referenceBots) {
    const log = createDuelLog(x, y, 'rules-check');
    assert.equal(log.orders.length, 30);
    for (const o of log.orders) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); }
    assert.deepEqual(log.legs[0].steps.map(s => s.order), log.legs[1].steps.map(s => s.order)); // identical sequence
    assert.equal(log.legs[0].seatBotIds.A, log.legs[1].seatBotIds.B); // seats swapped
    for (const leg of log.legs) {
      assert.equal(leg.steps.length, 30);
      for (const s of leg.steps) {
        for (const seat of ['A', 'B']) if (s.bids[seat] !== null) {
          assert.ok(Number.isInteger(s.bids[seat]) && s.bids[seat] > s.cost && s.bids[seat] <= s.order.ceiling);
          assert.ok(s.capacityBefore[seat] >= s.order.size);
        }
        if (s.bids.A !== null && s.bids.B !== null) assert.equal(s.winnerSeat, s.bids.A <= s.bids.B ? 'A' : 'B');
        if (s.winnerSeat) {
          assert.equal(s.profit, s.bids[s.winnerSeat] - s.cost);
          assert.equal(s.capacityAfter[s.winnerSeat], s.capacityBefore[s.winnerSeat] - s.order.size);
          assert.equal(s.scoreAfter[s.winnerSeat], s.scoreBefore[s.winnerSeat] + s.profit);
        } else assert.equal(s.profit, 0);
        assert.ok(s.capacityAfter.A >= 0 && s.capacityAfter.B >= 0);
      }
    }
  }
});
ok('export/import round-trip, tampered log refused', () => {
  const log = createDuelLog(botById('sniper'), botById('ausdauer'), 'export-1');
  assert.equal(importDuelLogJson(exportDuelLogJson(log)).hash, log.hash);
  const bad = JSON.parse(exportDuelLogJson(log)); bad.totals.sniper += 5;
  assert.throws(() => importDuelLogJson(JSON.stringify(bad)), /hash mismatch/);
});
ok('leaderboard: 6 bots, 30 ordered-pair duels, points add up', () => {
  const { rows, duels } = runRoundRobinLeague(referenceBots, 'league-7');
  assert.equal(duels.length, 30); assert.equal(rows.length, 6);
  for (const r of rows) { assert.equal(r.played, 10); assert.equal(r.wins + r.draws + r.losses, 10); assert.equal(r.points, r.wins * 3 + r.draws); }
  console.log('   league:', rows.map(r => `${r.bot.name} ${r.points}pts`).join(', '));
});
ok('version comparison: identical params = zero changed orders', () => {
  const p = { aggression: 0.5, reserve: 0.35, minMarginPerUnit: 0.6 };
  const same = compareBotVersions({ id: 'taktik-x', name: 'X', bid: makeTaktikBot(p) },
    { id: 'taktik-y', name: 'Y', bid: makeTaktikBot(p) }, [botById('sprint')], ['cmp-1']);
  assert.equal(same.changedOrders.length, 0); assert.equal(same.totalX, same.totalY);
  const diff = compareBotVersions({ id: 'taktik-x', name: 'X', bid: makeTaktikBot({ aggression: 0.35, reserve: 0.5, minMarginPerUnit: 0.9 }) },
    { id: 'taktik-y', name: 'Y', bid: makeTaktikBot({ aggression: 0.75, reserve: 0.25, minMarginPerUnit: 0.3 }) },
    [botById('sprint'), botById('marge'), botById('zufall-fix')], ['cmp-1', 'cmp-2', 'cmp-3']);
  console.log(`   X ${diff.totalX} vs Y ${diff.totalY}, ${diff.changedOrders.length} changed orders`);
});
console.log(`\n${n} tests passed`);
