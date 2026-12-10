# Token Radar — expected-value pre-token protocol radar & validation

[![bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

What is each pre-token protocol's expected launch value, and which ones actually clear gas and capital costs per hour farmed? `radar-ev-3` scores all **198** rankable pre-token protocols in the sealed DefiLlama snapshot (`2026-11-14`, **758** protocols total: `198` ranked = `40` watchlist + `20` off-list ≥$50M + `138` early <$50M, `416` live-token, `144` set-aside wrappers/bridges/staking/CEX). No protocol name is ever special-cased, and every coefficient, conformal band, probability, and validation table is fitted deterministically from `snapshot.json`.

## Model & validation — `radar-ev-3`

1. **Conditional launch value & conformal bands (`If It Launches` + `P25–P75`)** — fitted by plain OLS on the **92** priced eligible live-token comparables: sublinear log-log size curve (`slope β = 0.394 ± 0.113`, `B = 400` deterministic bootstrap resamples). Prediction intervals use finite-sample conformal nonconformity quantiles `μ ± Q₅₀(|r|)` and `μ ± Q₈₀(|r|)`, hitting **`50.0%` (`46/92`) LOO / `52.4%` (`22/42`) walk-forward** on `P25–P75` (and **`80.4%` LOO** on `P10–P90`). Expected launch value uses Conformal-IQR Winsorized Duan smearing (`φ = 1.466 ± 0.107`), cutting out-of-sample median miss from `×4.74` (Round 4) to **`×2.08`** on walk-forward (`×3.27` vs `×5.61` on LOO).
2. **Token launch odds (scale-coupled Day-0 + cubic Weibull `k = 3` cure-survival)** — fitted on all **442** eligible peers (`244` live-token, `198` pre-token): combines structural token propensity `π(X) = σ(b₀ + b_cat·z_cat + b_TVL·ln(TVL/$50M))` with scale-coupled Day-0 TGE readiness `w₀(TVL) = 0.5·σ(c₀ + b_TVL·ln(TVL/$50M))` and cubic Weibull post-listing hazard `G(a,TVL) = 1 − (1 − w₀)·exp(−h₁·min(a,3.5)³)`. Bayes conditioning gives remaining launch odds `[π·(1−G)] / [1−π·G]` (`LOO Brier 0.1892`, `LOO AUC 0.781` vs `0.2484` null; `WF Brier 0.2155`, **`WF AUC 0.648`**).
3. **Implied EV & farm verdicts** — `Implied EV = round(If It Launches × Token Odds)` (total board EV **`$1.44B`**, bringing Steakhouse Financial from `$511M` to **`$27.58M`**). Every row carries a reconciled farm P&L (`11 FARM` ≥ `$25/hr` net of chain gas and `4.5% APR` T-bill capital cost, `110 MARGINAL` `$0–$25/hr`, `77 SKIP` ≤ `$0`) and a six-step farm plan.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

`main.ts` (Node 22, standard library only) writes byte-identical `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/`, and uncut `out/dossier.json`.
