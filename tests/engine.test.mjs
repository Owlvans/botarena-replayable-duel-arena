// BotArena engine tests: rules fidelity, determinism, replay, leaderboard,
// version comparison and duel-log export/import. Run: node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { createOrders, runDuel, flatLog, validateBid, hashDuelLog } from '../game/src/duel-engine.js';
import { REFERENCE_BOTS, botById } from '../game/src/reference-bots.js';
import { replayFromSeed, explainOrder, runningTotalsAt } from '../game/src/replay.js';
import { roundRobinLeaderboard } from '../game/src/leaderboard.js';
import { compareBotVersions, changedOrders } from '../game/src/version-compare.js';
import { exportDuelLogJson, importDuelLogJson } from '../game/src/duel-log-export-import.js';

let checks = 0;
function ok(condition, message) { assert.ok(condition, message); checks++; }

// Orders: exactly 30, size 1..5, ceiling 8..28, cost 3/unit.
for (const seed of [1, 19, 42, 'arena', 20261222]) {
  const orders = createOrders(seed);
  assert.equal(orders.length, 30); checks++;
  for (const order of orders) {
    ok(order.size >= 1 && order.size <= 5, 'size in 1..5');
    ok(order.ceiling >= 8 && order.ceiling <= 28, 'ceiling in 8..28');
    assert.equal(order.cost, order.size * 3); checks++;
  }
}

// Bid validity: above cost, not above ceiling, enough capacity, whole number.
const order = { size: 3, ceiling: 15, cost: 9 };
ok(!validateBid(9, order, 24).valid, 'bid at cost is invalid');
ok(validateBid(10, order, 24).valid, 'bid above cost is valid');
ok(validateBid(15, order, 24).valid, 'bid at ceiling is valid');
ok(!validateBid(16, order, 24).valid, 'bid above ceiling is invalid');
ok(!validateBid(12, order, 2).valid, 'bid without capacity is invalid');
ok(!validateBid(12.5, order, 24).valid, 'fractional bid is invalid');
ok(!validateBid(null, order, 24).valid, 'pass is not a valid bid');

// Full duel invariants across every pair of reference bots and many seeds.
for (const botA of REFERENCE_BOTS) {
  for (const botB of REFERENCE_BOTS) {
    if (botA === botB) continue;
    for (const seed of [3, 19, 42, 1001]) {
      const duel = runDuel(botA, botB, seed);
      const steps = flatLog(duel);
      assert.equal(steps.length, 60); checks++;
      // Determinism: same seed + same bots = identical log and hash.
      const again = runDuel(botA, botB, seed);
      assert.equal(JSON.stringify(again), JSON.stringify(duel)); checks++;
      assert.equal(hashDuelLog(duel), duel.hash); checks++;
      for (const playing of duel.playings) {
        ok(playing.capacityLeft[botA.id] >= 0 && playing.capacityLeft[botB.id] >= 0, 'capacity never negative');
      }
      for (const entry of steps) {
        const valid = entry.bids.filter((b) => b.valid);
        if (valid.length === 0) assert.equal(entry.winnerBotId, null);
        else {
          const lowest = Math.min(...valid.map((b) => b.bid));
          const winnerBid = entry.bids.find((b) => b.botId === entry.winnerBotId);
          assert.equal(winnerBid.bid, lowest); checks++;
          assert.equal(entry.profit, winnerBid.bid - entry.cost); checks++;
          if (valid.length === 2 && valid[0].bid === valid[1].bid) {
            assert.equal(entry.winnerBotId, duel.playings[entry.playing - 1].seatPriorityBotId); checks++;
          }
        }
      }
      const totalA = duel.playings[0].score[botA.id] + duel.playings[1].score[botA.id];
      assert.equal(duel.totals[botA.id], totalA); checks++;
    }
  }
}

// Seats swap: playing 1 priority is bot A, playing 2 priority is bot B, capacity resets.
const duel19 = runDuel(botById('taktik'), botById('geduld'), 19);
assert.equal(duel19.playings[0].seatPriorityBotId, 'taktik'); checks++;
assert.equal(duel19.playings[1].seatPriorityBotId, 'geduld'); checks++;
assert.deepEqual(duel19.totals, { taktik: 77, geduld: 76 }); checks++;
assert.equal(duel19.hash, '185d0d6a5522'); checks++;
assert.deepEqual(runningTotalsAt(duel19, 59), duel19.totals); checks++;

// Replay from seed reproduces the duel and explains an order.
const replay = replayFromSeed('taktik', 'geduld', '19');
ok(replay.hashVerified, 'replay hash verifies');
assert.equal(replay.steps.length, 60); checks++;
ok(explainOrder(replay.steps[25], replay.duel).join(' ').includes('seat priority'), 'tie order explained');

// Leaderboard: 6 bots, 15 pairs, both seat orders, 12 seeds = 360 duels.
const league = roundRobinLeaderboard();
assert.equal(league.duels, 360); checks++;
for (const row of league.rows) {
  assert.equal(row.played, 120); checks++;
  assert.equal(row.wins + row.draws + row.losses, row.played); checks++;
  assert.equal(row.points, row.wins * 3 + row.draws); checks++;
  ok(row.averageScore > 0, 'average score positive');
}
ok(league.rows[0].points >= league.rows.at(-1).points, 'table sorted by points');
console.log('leaderboard:', league.rows.map((r) => `${r.bot.name} ${r.points}pts avg ${r.averageScore.toFixed(1)}`).join(' | '));

// Version comparison: Taktik v2 beats v1 on identical opponents and seeds.
const comparison = compareBotVersions('taktik-v1', 'taktik', ['sprint', 'marge', 'geduld']);
assert.equal(comparison.perOpponent.length, 3); checks++;
ok(comparison.totals.difference > 0, `v2 outscores v1 (diff ${comparison.totals.difference})`);
console.log('compare v1->v2:', comparison.perOpponent.map((r) => `${r.opponent.name} ${r.xScore}->${r.yScore}`).join(' | '),
  'total diff', comparison.totals.difference);
const changed = changedOrders('taktik-v1', 'taktik', 'geduld', 1001);
ok(changed.changed.length > 0, 'some orders changed result between versions');
console.log('changed orders vs Geduld seed 1001:', changed.changed.length, '/ 60');

// Export/import round-trip, and a tampered log fails verification.
const exported = exportDuelLogJson(duel19);
const imported = importDuelLogJson(exported);
ok(imported.ok, 'exported log imports and verifies');
assert.equal(imported.hash, duel19.hash); checks++;
const tampered = JSON.parse(exported);
tampered.totals.taktik += 10;
ok(!importDuelLogJson(JSON.stringify(tampered)).ok, 'tampered totals rejected');
ok(!importDuelLogJson('not json').ok, 'garbage rejected');
ok(!importDuelLogJson('{"format":"other"}').ok, 'wrong format rejected');

console.log(`ALL ${checks} CHECKS PASS`);
