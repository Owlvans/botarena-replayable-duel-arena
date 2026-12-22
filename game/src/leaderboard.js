// Leaderboard: round-robin of all built-in bots. Every pair meets in both
// seat orders on the same seeds; 3 league points per win, 1 per draw.
import { runDuel } from './duel-engine.js';
import { REFERENCE_BOTS } from './reference-bots.js';

export const LEADERBOARD_SEEDS = [11, 19, 42, 77, 101, 223, 555, 909, 1234, 2026, 31415, 271828];

export function roundRobinLeaderboard(bots = REFERENCE_BOTS, seeds = LEADERBOARD_SEEDS) {
  const table = new Map(bots.map((bot) => [bot.id, {
    bot, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  let duels = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // Both seat orders: A first, then B first, on the identical order sequence.
        for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const duel = runDuel(first, second, seed);
          duels++;
          for (const bot of [first, second]) {
            const row = table.get(bot.id);
            const rival = bot === first ? second : first;
            row.played++;
            row.scoreFor += duel.totals[bot.id];
            row.scoreAgainst += duel.totals[rival.id];
            if (duel.winnerBotId === bot.id) { row.wins++; row.points += 3; }
            else if (duel.winnerBotId === null) { row.draws++; row.points += 1; }
            else row.losses++;
          }
        }
      }
    }
  }
  const rows = [...table.values()]
    .map((row) => ({ ...row, averageScore: row.scoreFor / row.played }))
    .sort((a, b) => b.points - a.points || b.averageScore - a.averageScore);
  return { rows, duels, pairs: (bots.length * (bots.length - 1)) / 2, seeds: seeds.length };
}
