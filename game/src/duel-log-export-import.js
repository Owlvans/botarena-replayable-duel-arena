// Duel log export and import: the full duel as JSON, verified by recomputing
// it from seed + bots and comparing the hash. A tampered log does not verify.
import { runDuel, hashDuelLog } from './duel-engine.js';
import { botById, REFERENCE_BOTS } from './reference-bots.js';

export function exportDuelLogJson(duel) {
  return JSON.stringify(duel, null, 2);
}

export function importDuelLogJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: 'Not valid JSON.' }; }
  if (parsed.format !== 'botarena-duel/1') {
    return { ok: false, error: 'Not a botarena-duel/1 log.' };
  }
  const known = REFERENCE_BOTS.map((b) => b.id);
  if (!known.includes(parsed.botA) || !known.includes(parsed.botB)) {
    return { ok: false, error: `Unknown bot in log: ${parsed.botA} vs ${parsed.botB}.` };
  }
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== 30) {
    return { ok: false, error: 'Log must hold exactly 30 orders.' };
  }
  const recomputed = runDuel(botById(parsed.botA), botById(parsed.botB), parsed.seed);
  const hashMatches = parsed.hash === recomputed.hash && hashDuelLog(parsed) === parsed.hash;
  if (!hashMatches) {
    return {
      ok: false,
      error: `Hash mismatch: log says ${parsed.hash}, seed ${parsed.seed} recomputes to ${recomputed.hash}.`,
      duel: recomputed,
    };
  }
  return { ok: true, duel: recomputed, hash: recomputed.hash };
}
