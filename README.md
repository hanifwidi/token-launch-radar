# Token Launch Radar — radar-ev-4, Option B

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A pre-token protocol radar. It ranks the 198 pre-token protocols in the
2026-11-14 snapshot by implied value — launch value × token odds — and gives
each one a concrete six-step farm plan with costs and minutes that reconcile
to the cent and the minute with its P&L card.

## What it does

- **Board (198 rows).** Every ranked protocol, sortable and filterable, with
  TVL, 7-day change, cheapest chain, implied value, launch value, odds,
  verdict and net/hour. Click a row for the EV derivation, the reconciled
  farm P&L, the six farm steps and sector comparables.
- **Ledger (758 rows).** The whole snapshot: 198 ranked + 416 live-token
  (a token already trades) + 144 set aside by the house rule.
- **Live comps (92 rows).** The priced comps behind the value-model
  validation, plotted on a log-log scatter against the size curve.
- **Model & validation.** The fitted coefficients, Evidence Tables 1–3,
  the category table, two diagnostic charts and a five-slider sensitivity
  sandbox that re-prices the whole board live.

## The model, in plain words

**Launch value** follows a plain OLS log-log size curve: a protocol's
launch value grows with its TVL, `log(launch) = α + β·log(TVL)`, with
α = 9.113259830729653 and β = 0.3940000280039388. A Duan smearing factor
φ = 1.4662044279343767 corrects the log bias, and conformal bands
(q75 = ±1.1643279019171002, q90 = ±2.3269400274808465) show the range.

**Token odds** are a scale-coupled Day-0 plus cubic Weibull mixture-cure
model. A protocol may launch on day zero, or it may launch later with a
hazard that rises with the cube of its age; the two are mixed by a
launch-logit that depends on the protocol's category and size. The
posterior odds are what remains after conditioning on the fact that it
has not launched yet.

**Implied value** is launch value × posterior odds. **Farm economics**
price a concrete plan: the cheapest chain to farm on, a capital ticket by
TVL, a hold period by age, gas, the 4.5% T-bill opportunity cost, and a
6% airdrop pool share split across the wallets that would share it. A
protocol is FARM when the plan nets more than $25/hour, MARGINAL when it
nets something but less than that, SKIP when it nets nothing.

## Headline numbers

- Total board EV **$1,440,068,816**; conditional launch value $2,738,525,425.
- Verdicts **38 FARM / 119 MARGINAL / 41 SKIP**; board checksum `8287f6cb`.
- Top 5: Veda $35,541,864 · USDD $35,481,103 · Sentora Curator $30,417,076 ·
  Bittensor dTAO $28,800,044 · Steakhouse Financial $27,608,056.
- Validation: LOO Brier 0.1892 / AUC 0.781; WF Brier 0.2155 / AUC 0.648;
  WF miss ×2.08, LOO miss ×3.27; log-RMSE 1.967 / 2.041.
- Dilution exponent is the fitted β_TVL = 0.394000, never a hand-picked 0.55.

## Rebuild

```
node main.ts ./snapshot.json ./output
```

Reads `snapshot.json`, writes `board.json` and `dashboard/data.js`, copies
the dashboard into `output/dashboard/`, injects the eight static evidence
fragments into `index.html`, and builds `dossier.json` (text 65,376 bytes,
uncut) once the four screenshots are in `screenshots/`. Run
`node self-test.mjs` for the 39-check verification suite.
