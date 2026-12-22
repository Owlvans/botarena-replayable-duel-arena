// BotArena duel engine: 30 sealed-bid delivery orders, played twice with seats swapped.
// Rules fidelity: cost 3/unit, 24 capacity each playing, lowest valid bid wins,
// equal bids go to the fixed seat priority, winner earns bid minus cost.
export const ORDERS_PER_PLAYING = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function hashSeed(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed) {
  let state = hashSeed(seed) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Exactly 30 orders: size 1..5 units, price ceiling 8..28 points.
// Ceilings track size (a 5-unit order can pay more than a 1-unit order),
// with enough spread that some orders are barely worth taking.
export function createOrders(seed) {
  const rng = seededRandom(`orders:${seed}`);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
    const roll = rng();
    const size = roll < 0.14 ? 1 : roll < 0.38 ? 2 : roll < 0.64 ? 3 : roll < 0.86 ? 4 : 5;
    const unitCeiling = 3.25 + rng() * 1.95;
    const ceiling = Math.min(28, Math.max(8, Math.round(size * unitCeiling + rng() * 2)));
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not a whole number' };
  if (capacityLeft < order.size) return { valid: false, reason: `needs ${order.size} capacity, only ${capacityLeft} left` };
  if (bid <= order.cost) return { valid: false, reason: `bid ${bid} is not above cost ${order.cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: 'valid bid' };
}

// One playing of the 30 orders. seatPriorityBotId wins equal bids in this playing.
// Bots only ever see the visible state: order size, ceiling, cost, own capacity, orders left.
export function runPlaying({ orders, botA, botB, seed, playing, seatPriorityBotId }) {
  const seats = [
    { bot: botA, capacity: START_CAPACITY, score: 0, won: 0 },
    { bot: botB, capacity: START_CAPACITY, score: 0, won: 0 },
  ];
  const bidders = seats.map((seat, i) =>
    seat.bot.createBot({ seed, playing, seat: i === 0 ? 'A' : 'B' }));
  const log = [];
  for (const order of orders) {
    const bids = seats.map((seat, i) => {
      const visibleState = {
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_PLAYING - order.index + 1,
        order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
        ownCapacity: seat.capacity,
        playing,
      };
      let bid = null;
      try { bid = bidders[i](visibleState); } catch { bid = null; }
      const check = validateBid(bid, order, seat.capacity);
      return { botId: seat.bot.id, bid: bid ?? null, valid: check.valid, reason: check.reason };
    });
    const valid = bids.filter((b) => b.valid);
    let winner = null;
    let why;
    if (valid.length === 0) {
      why = 'No valid bid, so the order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      why = `Only ${nameOf(seats, winner.botId)} bid validly, so it takes the order.`;
    } else if (valid[0].bid === valid[1].bid) {
      winner = valid.find((b) => b.botId === seatPriorityBotId) || valid[0];
      why = `Equal bids at ${valid[0].bid}: fixed seat priority gives it to ${nameOf(seats, winner.botId)}.`;
    } else {
      winner = valid[0].bid < valid[1].bid ? valid[0] : valid[1];
      const loser = valid.find((b) => b !== winner);
      why = `Lowest valid bid wins: ${winner.bid} beats ${loser.bid}.`;
    }
    let profit = 0;
    if (winner) {
      const seat = seats.find((s) => s.bot.id === winner.botId);
      profit = winner.bid - order.cost;
      seat.capacity -= order.size;
      seat.score += profit;
      seat.won += 1;
    }
    log.push({
      playing,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids,
      winnerBotId: winner ? winner.botId : null,
      profit,
      why,
      capacityAfter: { [botA.id]: seats[0].capacity, [botB.id]: seats[1].capacity },
      scoreAfter: { [botA.id]: seats[0].score, [botB.id]: seats[1].score },
    });
  }
  return {
    playing,
    seatPriorityBotId,
    score: { [botA.id]: seats[0].score, [botB.id]: seats[1].score },
    capacityLeft: { [botA.id]: seats[0].capacity, [botB.id]: seats[1].capacity },
    ordersWon: { [botA.id]: seats[0].won, [botB.id]: seats[1].won },
    log,
  };
}

function nameOf(seats, botId) {
  const seat = seats.find((s) => s.bot.id === botId);
  return seat ? seat.bot.name : botId;
}

// A full duel: the same 30 orders twice, seats swapped, capacity reset to 24.
// Playing 1 gives seat priority to bot A, playing 2 to bot B. Higher total wins.
export function runDuel(botA, botB, seed) {
  const orders = createOrders(seed);
  const first = runPlaying({ orders, botA, botB, seed, playing: 1, seatPriorityBotId: botA.id });
  const second = runPlaying({ orders, botA: botB, botB: botA, seed, playing: 2, seatPriorityBotId: botB.id });
  const totals = {
    [botA.id]: first.score[botA.id] + second.score[botA.id],
    [botB.id]: first.score[botB.id] + second.score[botB.id],
  };
  const winnerBotId = totals[botA.id] === totals[botB.id]
    ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const duel = {
    format: 'botarena-duel/1',
    seed: String(seed),
    botA: botA.id,
    botB: botB.id,
    orders,
    playings: [first, second],
    totals,
    winnerBotId,
    result: winnerBotId ? `${winnerBotId} wins` : 'draw',
  };
  duel.hash = hashDuelLog(duel);
  return duel;
}

// Short stable hash of the whole duel log: same seed + same bots, same hash, always.
export function hashDuelLog(duel) {
  const canonical = JSON.stringify({
    seed: duel.seed, botA: duel.botA, botB: duel.botB, orders: duel.orders,
    log: duel.playings.map((p) => p.log.map((e) => [
      e.playing, e.orderIndex, e.bids.map((b) => b.bid), e.winnerBotId, e.profit,
    ])),
    totals: duel.totals,
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 + c, 31) ^ (h2 >>> 13);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

export function flatLog(duel) {
  return duel.playings.flatMap((p) => p.log);
}
