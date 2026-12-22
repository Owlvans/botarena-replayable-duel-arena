# botarena-replayable-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/owlvans/botarena-replayable-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/owlvans/botarena-replayable-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a replayable sealed-bid duel arena for autonomous bots. Watch a duel
order by order, replay a loss move by move from its seed, run a round-robin
leaderboard of the built-in bots, and compare two versions of your bot on identical
opponents and seeds. Seed 19, Taktik v2 vs Geduld, ends 77–76 (log hash `185d0d6a5522`).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no dependencies, no network requests: `game/` is plain static files
(`index.html`, `styles.css`, ES modules under `game/src/`). Any static HTTP server
works the same way. Tests: `node tests/engine.test.mjs` (9,332 checks).

## The duel

- Exactly **30 delivery orders**, each needing **1–5 capacity units** with a price
  **ceiling of 8–28 points**. Each bot starts with **24 capacity units**.
- On every order both bots see the order size, the ceiling and their own remaining
  capacity, and hand in one hidden integer bid, or pass.
- A bid is valid only **above cost (3 points per unit)**, **not above the ceiling**,
  and with enough capacity left. The **lowest valid bid wins**; equal bids go to the
  **fixed seat priority** (shown on screen). No valid bid: the order goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same 30 orders are played **twice with seats swapped** (capacity reset to 24).
  Higher total score wins the duel; equal totals are a draw.
- **Deterministic:** same seed + same two bots = exactly the same duel log, verified
  by the short log hash shown on the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step forward
   and back through all 60 orders with both bids, the winner, capacity left and
   running score visible.
2. **Replay** — open any finished duel from its seed and step through every order,
   with why each order was won or lost, plus the seed and duel-log hash.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders,
   12 seeds = 360 duels): wins, draws, losses, league points (3/1) and average score.
4. **Compare versions** — version X vs version Y against the same three opponents on
   the same 20 seeds: score difference and the orders where the result changed.
   Taktik v2 outscores Taktik v1 by 473 points over 60 duels.
5. **Developer** — the bot interface, how to add a bot, and JSON export/import of a
   full duel log (import recomputes the duel and verifies its hash).

Built-in bots: **Sprint** (cost + 1 volume), **Marge** (margin), **Taktik v2**
(adapts to capacity and orders left), **Zufall-fix** (seeded pseudo-random),
**Geduld** (patient sniper) and **Taktik v1** (the old fixed-margin version).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns a bid or
pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', tagline: 'Bids cost + 2 when it can.',
  createBot({ seed, playing, seat }) {
    return function bid(state) {
      const { order, ownCapacity } = state;
      if (ownCapacity < order.size) return null; // pass
      const bid = order.cost + 2;
      return bid <= order.ceiling ? bid : null;
    };
  },
};
```

`state` holds `orderIndex` (1–30), `ordersLeft`, `order` (`size`, `ceiling`,
`cost`), `ownCapacity` and `playing` (1 or 2). Nothing else is visible to a bot.

### Add a bot

1. Add your bot object to `game/src/reference-bots.js` with a new `id`.
2. Add it to the `REFERENCE_BOTS` list. It appears in every picker, the
   leaderboard and version comparisons automatically.
3. Keep it deterministic: seed any randomness from `{seed, playing, seat}`
   (see Zufall-fix), never `Math.random()`.

## Layout

- `game/index.html`, `game/styles.css` — the app shell and styling
- `game/src/duel-engine.js` — orders, bid validation, duel runner, log hash
- `game/src/bot-interface.js` — the bot contract and example
- `game/src/reference-bots.js` — the six built-in bots
- `game/src/replay.js` — replay from seed, order explanations
- `game/src/leaderboard.js` — round-robin league table
- `game/src/version-compare.js` — X vs Y on identical tasks, changed orders
- `game/src/duel-log-export-import.js` — JSON export/import with hash verification
- `game/src/app.js` — screen wiring
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `tests/engine.test.mjs` — rules, determinism and screen-logic tests

---

<sub>Entered on [make.fun](https://make.fun/?ref=kh59vrea&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
