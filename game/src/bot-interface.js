// Bot interface: a bot is a JavaScript function that receives the visible state
// and returns one hidden integer bid, or null to pass. Nothing else is visible.
export const BOT_INTERFACE = {
  name: 'bid(visibleState) -> integer bid | null (pass)',
  visibleState: [
    ['orderIndex', '1..30, which delivery order this is'],
    ['ordersLeft', 'orders remaining including this one'],
    ['order.size', 'capacity units the order needs, 1..5'],
    ['order.ceiling', 'price ceiling in points, 8..28'],
    ['order.cost', 'your cost: 3 points per capacity unit'],
    ['ownCapacity', 'your remaining capacity (starts at 24 each playing)'],
    ['playing', '1 or 2: the same orders are replayed with seats swapped'],
  ],
  validBid: 'A bid counts only if cost < bid <= ceiling and ownCapacity >= order.size.',
  example: `export const myBot = {
  id: 'my-bot', name: 'MyBot', tagline: 'Bids cost + 2 when it can.',
  createBot({ seed, playing, seat }) {
    return function bid(state) {
      const { order, ownCapacity } = state;
      if (ownCapacity < order.size) return null; // pass
      const bid = order.cost + 2;
      return bid <= order.ceiling ? bid : null;
    };
  },
};`,
};

export function defineBot({ id, name, tagline, strategy, createBot }) {
  if (!id || !name || typeof createBot !== 'function') {
    throw new Error('A bot needs id, name and createBot({seed, playing, seat}) returning bid(state).');
  }
  return { id, name, tagline, strategy, createBot };
}

// Clamp a wanted margin into a legal bid, or pass when no legal bid earns it.
export function bidForMargin(state, margin) {
  const { order, ownCapacity } = state;
  if (ownCapacity < order.size) return null;
  const bid = order.cost + Math.max(1, Math.round(margin));
  return bid <= order.ceiling ? bid : null;
}
