// Version comparison: bot version X and version Y face the same three opponents
// on the same seeds. Shows the score difference and every order whose result changed.
import { runDuel, flatLog } from './duel-engine.js';
import { botById } from './reference-bots.js';

export const COMPARE_SEEDS = Array.from({ length: 20 }, (_, i) => 1001 + i);

export function compareBotVersions(versionXId, versionYId, opponentIds, seeds = COMPARE_SEEDS) {
  const versionX = botById(versionXId);
  const versionY = botById(versionYId);
  const perOpponent = opponentIds.map((opponentId) => {
    const opponent = botById(opponentId);
    let xScore = 0; let yScore = 0; let xWins = 0; let yWins = 0; let draws = 0;
    for (const seed of seeds) {
      const duelX = runDuel(versionX, opponent, seed);
      const duelY = runDuel(versionY, opponent, seed);
      xScore += duelX.totals[versionX.id];
      yScore += duelY.totals[versionY.id];
      if (duelX.winnerBotId === versionX.id) xWins++;
      if (duelY.winnerBotId === versionY.id) yWins++;
      if (duelX.winnerBotId === null) draws++;
    }
    return {
      opponent, xScore, yScore, difference: yScore - xScore,
      xWins, yWins, draws, duels: seeds.length,
    };
  });
  const totals = perOpponent.reduce((acc, row) => ({
    xScore: acc.xScore + row.xScore,
    yScore: acc.yScore + row.yScore,
    difference: acc.difference + row.difference,
    xWins: acc.xWins + row.xWins,
    yWins: acc.yWins + row.yWins,
  }), { xScore: 0, yScore: 0, difference: 0, xWins: 0, yWins: 0 });
  return { versionX, versionY, perOpponent, totals, seeds };
}

// Orders where swapping version X for version Y changed who took the order
// (or the profit), in one named duel: same opponent, same seed, order by order.
export function changedOrders(versionXId, versionYId, opponentId, seed) {
  const duelX = runDuel(botById(versionXId), botById(opponentId), seed);
  const duelY = runDuel(botById(versionYId), botById(opponentId), seed);
  const logX = flatLog(duelX);
  const logY = flatLog(duelY);
  const changed = [];
  for (let i = 0; i < logX.length; i++) {
    const x = logX[i];
    const y = logY[i];
    const xTook = x.winnerBotId === versionXId;
    const yTook = y.winnerBotId === versionYId;
    if (xTook !== yTook || (xTook && yTook && x.profit !== y.profit)) {
      changed.push({
        playing: x.playing, orderIndex: x.orderIndex, size: x.size, ceiling: x.ceiling,
        xBid: x.bids.find((b) => b.botId === versionXId)?.bid ?? null,
        yBid: y.bids.find((b) => b.botId === versionYId)?.bid ?? null,
        opponentBid: x.bids.find((b) => b.botId === opponentId)?.bid ?? null,
        xResult: xTook ? `won +${x.profit}` : 'lost',
        yResult: yTook ? `won +${y.profit}` : 'lost',
      });
    }
  }
  return { duelX, duelY, changed };
}
