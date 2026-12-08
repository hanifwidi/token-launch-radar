# Token Radar — pre-token protocols ranked by implied value

[![bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

What would a token be worth if it launched today? This radar prices 178 pre-token
protocols from the market's own numbers: each protocol's implied value is its TVL times
the median market-cap-to-TVL ratio of its category's live tokens — no protocol name is
ever special-cased — and every row carries a six-step farm plan with costs and times.
It reads a sealed DefiLlama snapshot (758 protocols, 2026-11-14); the board covers all
40 watchlist protocols plus 138 early ones below the $50M floor.

## The model — `radar-peer-1`

No protocol name is ever special-cased. Every implied value follows from the snapshot's
own figures:

1. **Peer multiple** — for a protocol's category, the median market-cap-to-TVL ratio of
   that category's live-token protocols in this snapshot (at least 3 peers), clamped to
   0.05–1.00. Thin categories fall back to the global median (×0.21).
2. **Base** — TVL × peer multiple.
3. **Growth** — × (1 + clamped 7-day TVL change ÷ 100 × 0.5).
4. **Maturity** — × (0.6 + age ÷ 1095 × 0.4).
5. **Breadth** — × (1 + up to 10 extra chains × 0.01).

Implied value = base × growth × maturity × breadth. The board covers all 40 watchlist
protocols plus 138 early ones below the $50M floor.

## The dashboard

A static page (`dashboard/`, no network, no framework) that renders the board from
`data.js`: sortable columns (rank, protocol, category, chains, TVL, 7-day change, age,
implied value, peer multiple), filters (search, category, chain, minimum implied value,
watchlist-only), a detail view for every protocol (value breakdown, six-step farm plan
with costs and times, same-category live peers), a live-token view, the peer-multiple
table (written into the page source by main.ts, so the dossier text carries the full
14-category table with counts and multiples, not only what the runtime renders),
and a model sandbox that re-ranks the board live. The model view also shows a
worked example for the #1 protocol, computed from the snapshot: TVL × peer multiple =
base × growth × maturity × breadth = implied value. The board page itself carries a
model strip with the same formula and worked example, so the first screen states how
every value is scored; the count line names any active filter (e.g. "filtered by
Category: RWA"). The four screenshots are the board, the detail view of #6 Bittensor
dTAO (Dexs, priced from its own category's 11 live peers), the RWA filter
(15 rows, $301M), and the model view scrolled to its peer-multiple card (the complete 14-category peer table with the global ×0.21 median
over 128 live-token protocols). Chain names use their current form in the text a reader sees:
DefiLlama's snapshot still calls BNB Chain "Binance".

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

`main.ts` (Node 22, standard library only) writes `out/board.json`, `out/data.js`,
`out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Running it twice writes
byte-identical output.

## Files

- `main.ts` — entrypoint: reads the snapshot, writes the board and the dossier.
- `lib/model.ts` — the peer-multiple model, the farm plans, the gate checks.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`.
- `screenshots/` — 1-board, 2-detail, 3-filtered, 4-model, real renders of this dashboard.
