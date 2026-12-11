# Token Launch Radar

![make.fun bounty](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/rank.svg)
![reward](https://make.fun/badge/token-radar-01/hanifwidi/token-launch-radar/reward.svg)

Entry for the [Token Launch Radar bounty on make.fun](https://make.fun/bounty/token-radar-01).

A decision-evidence dashboard over the sealed DefiLlama snapshot (14 November 2026):
198 pre-token protocols ranked by implied screening value (robust peer conditional proxy ×
recorded token-marker propensity), with 128-resample rank stability, same-category peer
support, conserved farm-economics thresholds, documented workflow cards, and a 3-candidate
workbench comparing baseline, 1% principal stress and adverse pool/crowd scenarios.

Honest labels throughout: propensity is marker prevalence, not a launch probability;
MODEL FARM/MARGINAL/SKIP is scenario arithmetic with route readiness (UNVERIFIED) shown
separately; nothing executes a transaction.

## Run

```
MAKEFUN_INPUT_DIR=<dir with snapshot.json> MAKEFUN_OUTPUT_DIR=<out> node main.ts
```

Writes `board.json`, `dashboard/`, `screenshots/` and `dossier.json` to the output dir.
Open `dashboard/index.html` offline. Gate: `node check.mjs <snapshot.json>`.

Status: Round 9 build, not yet submitted.
