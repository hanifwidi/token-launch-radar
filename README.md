# Token Radar — radar-ev-3

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Which pre-token protocol is worth farming — ranked by implied launch value, with the
odds it ever launches and the farm plan that pays for itself.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Reads the sealed snapshot, scores every pre-token protocol, writes `board.json`,
`data.js`, `dashboard/` (3 files), `screenshots/` (4 images) and `dossier.json` to
the output directory. Deterministic: two runs produce byte-identical output.
Completes in well under the 120-second sandbox limit.

## The model (radar-ev-3)

**Value — Plain OLS size curve.** `log(market cap) = α + β·log(TVL)`, fitted on the
92 priced comparables (live-token protocols with a positive market cap, not set
aside). α = 9.1133, β = 0.3940. The launch value is `exp(α + β·log TVL) × φ`,
where φ = 1.4662 is Duan smearing winsorised to ±q75. Bands are conformal
nonconformity quantiles of |residuals| (Type-6): q75 = 1.1643 (P25–P75),
q90 = 2.3269 (P10–P90). No Category EB offset — plain OLS beats it on held-out
miss (×3.27 vs ×3.63 LOO, ×2.08 vs ×2.20 walk-forward).

**Token odds — scale-coupled Day-0 + cubic Weibull cure.** For each protocol:

- `π = σ(b0 + b_cat·z_cat + b_TVL·ln(TVL/$50M))` — ever has a token.
- `w0 = ½σ(c0 + b_TVL·ln(TVL/$50M))` — Day-0 launch mass, capped at 0.5.
- `G = 1 − (1−w0)·exp(−h1·age³)` — cubic Weibull arrival, age in years (days/365,
  capped at 3.5).
- `odds = π(1−G)/(1−πG)` — posterior probability it is still pre-token *and*
  will launch.

`z_cat` is centred: `logit(p_shrunk) − logit(p_global)` with κ=12 shrinkage on
the category's token rate. Fitted coefficients (full precision): c0 = 1.171459,
h1 = 0.086540, b0 = 1.595260, b_cat = 1.587001, b_TVL = 0.284402.

**Implied value.** `launch_value_usd = max(1, floor(exp(μ)·φ + 0.5))`, then
`implied_value_usd = max(1, floor(launch_value_usd × odds + 0.5))`. The launch
value is rounded to whole dollars *first*, then multiplied by the unrounded odds.
Rows rank by (−implied, −launch, slug).

## Coverage

198 ranked rows: 40 watchlist, 20 off-list (pre-token, TVL ≥ $50M, not on the
watchlist), 138 early (pre-token, TVL < $50M). Ledger: 758 = 198 ranked +
416 live-token set aside + 144 excluded (bridges, staked/wrapped products,
exchanges, versioned pools). Total implied value $1,439,201,262.
Checksum `282c256b` is the 32-bit FNV-1a hash of the ranked rows
(`rank:slug:implied:launch:verdict`, one line each).

## Farm economics

Pool share 6% of implied value · wallets `1250·(TVL/$10M)^0.55` · season 180 days ·
T-bill 4.5% APR · hurdle $25/hour. Gas: Ethereum $14.00/tx, Solana $0.03/tx,
L2s $0.35/tx, everything else $2.00/tx. Ticket $250 / $150 / $100 / $50 by TVL
tier. Hold 60 / 45 / 30 days by age; weeks = hold ÷ 7; transactions = 3 + weeks;
active hours = (40 + 10·weeks) / 60. Verdict: SKIP if net ≤ 0, FARM if
net/hour ≥ $25, else MARGINAL. Result: 11 FARM / 110 MARGINAL / 77 SKIP.

## Held-out validation

Every quantity is refit from scratch inside each training fold.

- **Value, leave-one-out (n=92):** miss ×3.27, log-RMSE 1.967, P25–P75 in range
  50.00% (46/92), P10–P90 in range 80.43% (74/92).
- **Value, walk-forward (n=42, dated only, K=28):** miss ×2.08, log-RMSE 2.041,
  P25–P75 52.38% (22/42), P10–P90 69.05% (29/42).
- **Odds, leave-one-out (n=442):** Brier 0.1892, AUC 0.781.
- **Odds, walk-forward (n=230, from 2024-12-20):** Brier 0.2155, AUC 0.648.

The odds folds use 20-iteration damped Fisher scoring from
`[0.4, −2.3, 1.3, 0, 0]` with priors `[0.4, 0.4, 0.3, 2.0, 2.0]`, refitting
legacy age, base rate and category counts on the training fold only.

## Files

- `main.ts` — entrypoint: reads the snapshot, validates, writes the board,
  data.js, dashboard, screenshots and dossier.
- `lib/model.ts` — the whole model: value curve, odds, farm economics, checksum,
  board, validation, dashboard data.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — 1-board, 2-detail, 3-filtered (FARM), 4-model.
- `vendor/makefun-board.ts` — make.fun's dossier library (vendored, unchanged).
