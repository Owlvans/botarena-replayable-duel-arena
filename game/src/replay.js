// Replay: reopen any finished duel from its seed and step order by order.
// The replay is recomputed by the engine, then checked against the log hash.
import { runDuel, flatLog, hashDuelLog } from './duel-engine.js';
import { botById } from './reference-bots.js';

export function replayFromSeed(botAId, botBId, seed) {
  const duel = runDuel(botById(botAId), botById(botBId), seed);
  return {
    duel,
    steps: flatLog(duel),
    seed: duel.seed,
    hash: duel.hash,
    hashVerified: hashDuelLog(duel) === duel.hash,
  };
}

// Why this order was won or lost, in plain words, from the log entry itself.
export function explainOrder(entry, duel) {
  const name = (id) => botById(id).name;
  const lines = [entry.why];
  for (const bid of entry.bids) {
    if (bid.bid === null) lines.push(`${name(bid.botId)} passed: no bid handed in.`);
    else if (!bid.valid) lines.push(`${name(bid.botId)} bid ${bid.bid}, invalid: ${bid.reason}.`);
    else lines.push(`${name(bid.botId)} bid ${bid.bid} (cost ${entry.cost}, ceiling ${entry.ceiling}).`);
  }
  if (entry.winnerBotId) {
    lines.push(
      `${name(entry.winnerBotId)} spends ${entry.size} capacity and earns ` +
      `${entry.bids.find((b) => b.botId === entry.winnerBotId).bid} - ${entry.cost} = ${entry.profit} points.`);
  } else {
    lines.push('Nobody spends capacity and nobody scores on this order.');
  }
  lines.push(
    `Seat priority in playing ${entry.playing}: ` +
    `${name(duel.playings[entry.playing - 1].seatPriorityBotId)} (seats swap for playing 2).`);
  return lines;
}

export function runningTotalsAt(duel, stepIndex) {
  const steps = flatLog(duel);
  const entry = steps[Math.max(0, Math.min(stepIndex, steps.length - 1))];
  const totals = { [duel.botA]: 0, [duel.botB]: 0 };
  if (entry.playing === 2) {
    totals[duel.botA] += duel.playings[0].score[duel.botA];
    totals[duel.botB] += duel.playings[0].score[duel.botB];
  }
  totals[duel.botA] += entry.scoreAfter[duel.botA];
  totals[duel.botB] += entry.scoreAfter[duel.botB];
  return totals;
}
