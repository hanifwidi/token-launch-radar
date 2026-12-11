# Token Radar — Round 7

![make.fun](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)
![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)

Competition: [Token Radar on make.fun](https://make.fun/bounty/token-radar-01)

A radar for pre-token DeFi protocols: every ranked protocol gets a conditional
median launch value, a tokenization-propensity score, an implied value
(conditional × propensity), and a concrete farm plan with transaction-level
costs and time. Built from the frozen kit snapshot only; no live data.

## Reproduce

```sh
node main.ts            # build dashboard/data.js, output/board.json, output/dossier.json
node main.ts --check    # gate only: verifier + mutation tests + metric recompute
```

`main.ts` takes an optional snapshot path; by default it reads the kit input
snapshot (`../makefun-token-radar-kit-new/token-radar-01-kit/input/snapshot.json`).
Open `dashboard/index.html` in a browser to view the board. Screenshots:
`1-board.png` (board + validation cover), `2-detail.png` (detail derivation +
farm plan), `3-filtered.png` (FARM filter active).

## Data and populations

Snapshot: DefiLlama protocols as of 2026-11-14, 758 protocols, 40 watchlist
IDs, $50M TVL floor. Ledger: 77 ranked (no token symbol in snapshot, TVL at
or above floor, farmable category; all 40 watchlist members included
regardless of category) + 416 live-token (symbol present) + 265 set aside
(55 structural/exchange-issued — CEX, bridges, chain/payment infrastructure,
exchange-issued staking wrappers — and 210 below floor). Counts sum to 758
and are verified in code.

## Models

**Value (fitted).** Plain OLS of ln(market cap) on ln(TVL/$50M) over the 128
traded peers with positive market cap. One log parameterization is used by
the evaluator, the detail derivation and the sandbox. The prediction is a
conditional median; no smearing factor is claimed (peer residuals are
heavy-tailed). The 80% band uses leave-one-out residual quantiles.
A pre-specified growth term, asinh(change_7d/10), was tested against the
baseline by leave-one-out log-RMSE and rejected (it made LOO loss worse), so
7-day change is displayed but does not move value. Per-observation LOO
records (slug, outcome, prediction, baseline, growth prediction) are in
`output/board.json`; dashboard metrics are computed from those records.

**Propensity (fitted, cross-sectional).** Logistic regression (ridge 1.0)
for the target "token symbol present in snapshot" on the 645 protocols with
known listing dates. Features: ln(TVL/$50M), ln(1 + age/365), and the
category token rate shrunk toward the base rate with 10 pseudo-observations.
Evaluation is a deterministic 5-fold split by slug order with every learned
transform (category rate, median age imputation, coefficients) refit inside
each fold; AUC and Brier are computed from the per-observation records in
`output/board.json`. For a no-symbol protocol the fitted value is a
tokenization-propensity score — it is **not** a forecast that the protocol
launches by any date, and implied value is a ranking index in dollars, not
a promised airdrop. Missing listing dates use the training median age,
labelled in the detail view; they are never silently treated as maximum age.

**Farm economics (assumptions, labelled).** Pool share (3% of implied),
competing wallets (1500 × sqrt(TVL/$50M)), per-chain gas, 10 bps swap fee,
4.5% capital opportunity cost, capital ticket by TVL tier, hold days by age,
and the $25/active-hour hurdle are assumptions or user preferences, never
fitted parameters. Each plan binds the category's concrete rewarded action
to the protocol name and its cheapest chain, and builds costs transaction by
transaction: bridge/swap, approve + enter, monthly periodic action, claim,
exit, plus opportunity cost. No step cost is negative and none is a split of
a total. FARM requires net > 0 and net/active-hour ≥ $25 under the base
scenario; sensitivity to pool share is shown in the detail view.

## Consistency guarantees (gate)

`node main.ts --check` verifies: unique slugs; all 40 watchlist IDs present;
ledger sums to 758; ranking by implied value; implied = conditional ×
propensity per row; every farm step cost ≥ 0 and step costs sum to the plan
total; net = gross − cost; detail derivation equals evaluator for every row;
validation metrics recompute from records. Mutation tests (change one EV,
delete one watchlist row, break the ranking) must each be detected. The
dashboard checkstrip renders the same verifier's actual results in the
browser. Board, detail and sandbox share one state; the slope slider pivots
at $250M TVL and reset returns to baseline.

## Limits

One snapshot: no time-based holdout is possible, and the age split is never
called one. Value errors are large (median LOO fold error ≈ ×3.4); the band
is wide because peer market caps are. Propensity is cross-sectional
prevalence, not launch timing. Farm rewards depend entirely on the labelled
pool/wallet assumptions.

## License

MIT.
