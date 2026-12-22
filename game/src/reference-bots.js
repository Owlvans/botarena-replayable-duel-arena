// Reference bots shipped with BotArena: Sprint, Marge, Taktik, Zufall-fix,
// plus two Taktik versions (v1 fixed margin, v2 adaptive) for version comparison.
// Every bot is deterministic: same seed, same bids, same duel log.
import { defineBot, bidForMargin } from './bot-interface.js';
import { seededRandom } from './duel-engine.js';

export const sprintBot = defineBot({
  id: 'sprint', name: 'Sprint', tagline: 'Bids cost + 1. Wins volume, burns capacity early.',
  strategy: 'volume',
  createBot() {
    return function sprintBid(state) {
      return bidForMargin(state, 1);
    };
  },
});

export const margeBot = defineBot({
  id: 'marge', name: 'Marge', tagline: 'Holds out for about 2.2 points of margin per unit.',
  strategy: 'margin',
  createBot() {
    return function margeBid(state) {
      const { order, ordersLeft, ownCapacity } = state;
      const lateAndRich = ordersLeft <= 6 && ownCapacity >= order.size * 2;
      const marginPerUnit = lateAndRich ? 1.1 : 2.2;
      return bidForMargin(state, Math.ceil(order.size * marginPerUnit));
    };
  },
});

// Taktik v1: the old version. One fixed margin, blind to capacity and time.
export const taktikV1Bot = defineBot({
  id: 'taktik-v1', name: 'Taktik v1', tagline: 'Old version: fixed margin of 2 per unit, always.',
  strategy: 'fixed margin',
  createBot() {
    return function taktikV1Bid(state) {
      return bidForMargin(state, state.order.size * 2);
    };
  },
});

// Taktik v2: adapts margin to remaining capacity, orders left and ceiling headroom.
// Capacity is the scarce resource (24 units for ~90 units of demand), so it spends
// units only where margin per unit is high, then dumps leftover capacity late.
export const taktikBot = defineBot({
  id: 'taktik', name: 'Taktik v2', tagline: 'Adapts to capacity left, orders left and ceiling headroom.',
  strategy: 'adaptive',
  createBot() {
    return function taktikBid(state) {
      const { order, ordersLeft, ownCapacity } = state;
      if (ownCapacity < order.size) return null;
      const headroomPerUnit = (order.ceiling - order.cost) / order.size;
      const capacityPerOrderLeft = ownCapacity / ordersLeft;
      // Thin orders waste scarce capacity: pass unless late or capacity-rich.
      const thinLimit = ordersLeft <= 5 || capacityPerOrderLeft > 1.6 ? 0.7 : 1.55;
      if (headroomPerUnit < thinLimit) return null;
      let marginPerUnit;
      if (ordersLeft <= 4) marginPerUnit = 1.2; // spend it or lose it
      else if (capacityPerOrderLeft > 1.5) marginPerUnit = 1.6; // rich: buy volume
      else if (capacityPerOrderLeft > 0.9) marginPerUnit = 1.9;
      else marginPerUnit = 2.05; // scarce: hold out near v1's fixed 2.0, shade under it
      marginPerUnit = Math.min(marginPerUnit, headroomPerUnit);
      return bidForMargin(state, Math.max(1, Math.round(order.size * marginPerUnit)));
    };
  },
});

export const zufallFixBot = defineBot({
  id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bids. Same seed, same chaos.',
  strategy: 'seeded random',
  createBot({ seed, playing, seat }) {
    const rng = seededRandom(`zufall:${seed}:${playing}:${seat}`);
    return function zufallFixBid(state) {
      const { order, ownCapacity } = state;
      if (ownCapacity < order.size) return null;
      if (rng() < 0.14) return null;
      const maxMargin = order.ceiling - order.cost;
      if (maxMargin < 1) return null;
      return order.cost + 1 + Math.floor(rng() * maxMargin);
    };
  },
});

// A patient sniper: passes almost everything, strikes only on rich ceilings.
export const geduldBot = defineBot({
  id: 'geduld', name: 'Geduld', tagline: 'Passes thin orders, snipes rich ceilings late.',
  strategy: 'sniper',
  createBot() {
    return function geduldBid(state) {
      const { order, ordersLeft, ownCapacity } = state;
      const headroomPerUnit = (order.ceiling - order.cost) / order.size;
      const threshold = ordersLeft <= 8 ? 1.2 : 2.1;
      if (headroomPerUnit < threshold) return null;
      if (ownCapacity < order.size) return null;
      return bidForMargin(state, Math.max(1, Math.round(order.size * 1.6)));
    };
  },
});

export const REFERENCE_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, geduldBot, taktikV1Bot];

export function botById(id) {
  return REFERENCE_BOTS.find((b) => b.id === id) || REFERENCE_BOTS[0];
}
