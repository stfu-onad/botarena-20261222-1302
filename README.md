# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/stfu-onad/botarena-20261222-1302/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/stfu-onad/botarena-20261222-1302/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry for the [make.fun bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b): **Build BotArena: a replayable duel arena for autonomous bots**.

## Open the app

No build step, no network requests, no sign-in. Serve the static files and open in desktop Chrome:

```sh
node serve.ts        # then http://localhost:8080
# or: python3 -m http.server --directory game
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**; each needs **1–5 capacity units** and pays at most **8–28 points** (the ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the size, the ceiling and their own remaining capacity, then submit one hidden integer bid or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and the bot has capacity to carry the order.
- The **lowest valid bid wins**; on equal bids the fixed seat priority decides — **seat A wins ties** (shown on every bot card).
- The winner spends the capacity and earns **bid − cost**. An order with no valid bid goes to nobody.
- The same order sequence is played **twice with the seats swapped**; higher total wins, equal totals draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step forward/back (←/→, space) through all 60 orders with both bids, winner, capacity and running score visible.
2. **Replay** — open any finished duel from its seed alone, step through every order with a plain-language "why" for each result, plus the full order table. Seed and duel-log hash are shown large.
3. **Leaderboard** — round-robin of all six built-in bots (every ordered pair, both seat orders): W/D/L, league points (3 per win, 1 per draw), average score.
4. **Version comparison** — tune Taktik X vs Taktik Y (aggression, capacity reserve, min margin/unit) against the same three opponents on the same seeds; see the score difference and every order whose result changed.
5. **Developer** — the bot interface, how to add a bot, and JSON export/import of a full duel log (import recomputes the hash and refuses tampered logs).

Built-in deterministic bots: **Sprint** (cost+1 volume), **Marge** (near-ceiling margin), **Taktik** (adapts to capacity/orders left), **Zufall-fix** (seeded pseudo-random), **Sniper** (rich orders only), **Ausdauer** (capacity rationing).

## Determinism

Same seed + same two bots = byte-identical duel log, always. The replay screen shows the seed and a short hash of the log; `node tests/determinism.test.mjs` proves it (identical logs/hashes, rules accounting for every bot pair, export/import round-trip, leaderboard and version-comparison invariants).

## Bot interface / add a bot

A bot is a pure JavaScript function in `game/src/bot-strategies.js`:

```js
export function myBot(visibleState) {
  const { order, cost, ownCapacity, ordersLeft, seed, leg, orderIndex } = visibleState;
  if (ownCapacity < order.size) return null; // pass
  return cost + 2;                           // sealed integer bid
}
// then register it in referenceBots:
// { id: 'my-bot', name: 'MyBot', tagline: '…', color: '#ffffff', bid: myBot }
```

A bot never sees the rival's bid or capacity. No `Math.random()`, no clock — derive pseudo-randomness from `seed + leg + orderIndex` like Zufall-fix, or replays will not match.

## Layout

- `game/` — the app (`index.html`, `styles.css`, `src/duel-engine.js`, `src/bot-strategies.js`, `src/arena-app.js`), plain static files
- `main.ts` — hands `game/`, `screenshots/` and `dossier.json` to `/output` (kit requirement)
- `screenshots/` — real captures of the running app (arena, replay, leaderboard, version comparison)
- `tests/determinism.test.mjs` — determinism + rules proof

MIT licensed. No real money, tokens, wallets, payments, sign-in, tracking, external fonts or scripts anywhere in the app.
