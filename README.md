# Token Radar — `radar-ev-4`

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An expected-value board for token-launch hunting. The board ranks 198
protocols that currently have no token (a record, not proof) by launch value
× token odds, and gives each row a concrete farm plan with costs and time.

## Data

- 758 DefiLlama protocols (`snapshot.json`, 2026-11-14, $50M floor).
- Board: 198 rows — 40 watchlist + 20 off-list ≥$50M + 138 early <$50M.
- Live-token comps: 416 (92 priced comps fit the size curve).
- Set aside: 144 (CEX, staking, bridges, pools, wrappers).
- Checksums: total protocols = ranked + live + set aside = 758.

## Model

- **Launch value (n=92 priced comps).** OLS `μ = α + β·ln(TVL)`,
  β_TVL = 0.394000, conformal P25–P75, Duan φ = 1.466204.
  Walk-forward miss ×2.08, LOO miss ×3.27.
- **Token odds (n=442).** Scale-coupled Day-0 plus cubic Weibull cure
  (k=3); LOO Brier 0.1892 (AUC 0.781), WF Brier 0.2155 (AUC 0.648).
- **Farm P&L.** Cheapest-chain routing, dilution exponent γ = β_TVL =
  0.394000 (fitted, not 0.550), $25/hr hurdle, 4.5% T-bill, 6% pool share.
- **Verdicts:** 38 FARM / 119 MARGINAL / 41 SKIP; total board EV
  $1,440,068,816; checksum `8287f6cb`.

## Validation

- `node --experimental-strip-types main.ts --input input/snapshot.json --output /tmp/radar-out`
  writes `board.json`, `data.js`, `dashboard/`, `screenshots/`,
  `dossier.json`.
- Every board row recomputes in the dashboard to exactly $0, and all 1,188
  farm steps reconcile dollar-for-dollar. Dossier text: 65,437 / 65,536
  bytes (uncut), 0 rows truncated.
