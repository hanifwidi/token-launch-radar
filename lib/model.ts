// Token Radar Round 7 model. One definition per number.
//
// Value model: plain OLS of ln(market cap) on ln(TVL / $50M) over every
// snapshot protocol with a positive market cap (the traded-peer population).
// The single log parameterization is used by the evaluator, the detail
// derivation and the sandbox, so they cannot disagree. The prediction is a
// conditional MEDIAN launch value (exp of the log prediction); no smearing
// factor is applied or claimed, because the peer residuals are heavy-tailed
// and a Duan factor would be dominated by a handful of outliers.
//
// Odds model: logistic regression for the cross-sectional target "a token
// symbol is present in the snapshot", fitted on protocols with a known
// listing date and evaluated out-of-fold on exactly that target. For a
// no-symbol protocol the fitted value is a tokenization-propensity score,
// NOT a forecast that it will launch by any date. Implied value =
// conditional median x propensity, a ranking index in dollars.
//
// A pre-specified 7-day growth term was tested against the value baseline
// by leave-one-out loss and is kept only if it helps (see growthTest).

export interface Protocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export const FLOOR = 50_000_000;

// Categories whose TVL is not a user-farmable pre-token opportunity
// (exchange balances, bridge escrow, chain infrastructure, payment rails).
// Watchlist members are always ranked regardless of category.
export const STRUCTURAL = new Set([
  'CEX', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Chain', 'Payments',
]);

// Farm assumptions. Every entry is an ASSUMPTION or a user preference,
// never a fitted parameter; the dashboard labels them as such.
export const ASSUMPTIONS = {
  poolShare: 0.03, // assumed share of implied value paid to farmers
  walletBase: 1500, // assumed competing wallets at the $50M floor
  walletExponent: 0.5, // assumed wallet growth with sqrt(TVL ratio)
  seasonDays: 180,
  tbill: 0.045, // opportunity cost of locked capital
  swapFeeBps: 10, // entry swap fee assumption
  hurdlePerHour: 25, // user preference: minimum net $ per active hour
};

// Assumed per-transaction gas (USD) by chain; default for unlisted chains.
export const GAS: Record<string, number> = {
  Ethereum: 14, Bitcoin: 6, Tron: 1.2, Solana: 0.05, Base: 0.08,
  Arbitrum: 0.25, Optimism: 0.08, Polygon: 0.05, Binance: 0.35,
  Avalanche: 0.3, Monad: 0.05, Hyperliquid: 0.1, 'Hyperliquid L1': 0.1,
  Ink: 0.08, Plume: 0.08, 'Plume Mainnet': 0.08, Sui: 0.05, Ripple: 0.05,
  Flare: 0.05, Stellar: 0.02, Algorand: 0.02, Mezo: 0.08, Noble: 0.05,
  Bittensor: 0.1, BSquared: 0.1, Katana: 0.08, Starknet: 0.1, Sei: 0.05,
  Berachain: 0.08, Pharos: 0.05, TAC: 0.08, Corn: 0.08, 'Robinhood Chain': 0.08,
  'World Chain': 0.08, 'zkSync Era': 0.08, Linea: 0.08, Scroll: 0.08,
  Mantle: 0.08, Sonic: 0.05, XRPL: 0.05, 'XRPL EVM': 0.08, Babylon: 0.1,
  'Babylon Genesis': 0.1, CORE: 0.08, Arc: 0.08, Stable: 0.08, Morph: 0.08,
  Unichain: 0.08, Tempo: 0.08, 'XRPL EVM Chain': 0.08,
};
export const GAS_DEFAULT = 0.5;

// Category action binding: the concrete rewarded action a farmer takes.
// The protocol name and cheapest chain are bound per row at plan time.
export const ACTIONS: Record<string, string> = {
  'Risk Curators': 'Deposit into a {name} curated vault on {chain}; keep the vault shares',
  'Onchain Capital Allocator': 'Deposit into a {name} allocation vault on {chain}; hold the receipt token',
  Lending: 'Supply collateral on {name} ({chain}) and keep the position open',
  Dexs: 'Provide liquidity to a {name} pool on {chain}; keep the LP position',
  RWA: 'Buy/hold a {name} tokenized-asset position on {chain}',
  Yield: 'Deposit into a {name} yield vault on {chain}; hold the vault token',
  'Yield Aggregator': 'Deposit into a {name} strategy vault on {chain}',
  Restaking: 'Restake through {name} on {chain}; keep the restaked position',
  'Liquid Staking': 'Stake through {name} on {chain}; hold the liquid staking token',
  'Basis Trading': 'Deposit into a {name} basis-trade vault on {chain}',
  CDP: 'Mint/hold {name} stablecoin position on {chain}',
  'CDP Manager': 'Open a {name} managed CDP position on {chain}',
  Derivatives: 'Open and keep a {name} derivatives position on {chain}',
  Insurance: 'Provide cover capital to {name} on {chain}',
  CeDeFi: 'Deposit into a {name} CeDeFi earn product on {chain}',
  'Governance Incentives': 'Deposit and vote through {name} on {chain}',
  'Stablecoin Wrapper': 'Wrap stablecoins through {name} on {chain}; hold the wrapped token',
  'Staking Pool': 'Stake in a {name} pool on {chain}',
  'Collateral Markets': 'Supply collateral to {name} markets on {chain}',
  Farm: 'Stake LP tokens in {name} on {chain}',
  'Prediction Market': 'Provide liquidity / trade on {name} ({chain})',
  'OTC Marketplace': 'Settle an OTC trade through {name} on {chain}',
  'Restaked BTC': 'Restake BTC through {name} on {chain}',
  Chain: 'Bridge in and use {name} natively; keep activity on-chain',
  Payments: 'Route payments through {name}; keep the channel funded',
};
export const ACTION_DEFAULT = 'Deposit into {name} on {chain}; keep the position open';

const DAY = 86_400_000;
export const ageDays = (p: Protocol, asOf: string): number | null =>
  p.listed_at === null ? null : Math.round((Date.parse(asOf) - Date.parse(p.listed_at)) / DAY);
export const logTvl = (tvl: number): number => Math.log(tvl / FLOOR);
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[Math.floor(s.length / 2)]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const quantile = (xs: number[], q: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)));
  return s[i]!;
};

// ---------- value model: OLS with optional pre-specified growth term ----------

interface OlsFit { alpha: number; beta: number; gamma: number; n: number }

function design(p: Protocol, growth: boolean): number[] {
  const row = [1, logTvl(p.tvl_usd)];
  if (growth) row.push(Math.asinh((p.change_7d ?? 0) / 10));
  return row;
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    const d = M[c]![c]!;
    for (let j = c; j <= n; j++) M[c]![j]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]!;
      for (let j = c; j <= n; j++) M[r]![j]! -= f * M[c]![j]!;
    }
  }
  return M.map((row) => row[n]!);
}

function ols(rows: Protocol[], growth: boolean): OlsFit {
  const X = rows.map((p) => design(p, growth));
  const y = rows.map((p) => Math.log(p.mcap_usd!));
  const k = X[0]!.length;
  const XtX = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const Xty = Array.from({ length: k }, (_, i) => X.reduce((s, r, t) => s + r[i]! * y[t]!, 0));
  const coef = solve(XtX, Xty);
  return { alpha: coef[0]!, beta: coef[1]!, gamma: growth ? coef[2]! : 0, n: rows.length };
}

const predictLog = (fit: OlsFit, p: Protocol, growth: boolean): number =>
  fit.alpha + fit.beta * logTvl(p.tvl_usd) + (growth ? fit.gamma * Math.asinh((p.change_7d ?? 0) / 10) : 0);

export interface ValueRecord {
  slug: string; fold: string; y: number; pred: number; base: number; growthPred: number;
}

export function valueModel(peers: Protocol[]) {
  const baseFit = ols(peers, false);
  const growthFit = ols(peers, true);
  // Leave-one-out records: refit without each peer; baseline = LOO median log mcap.
  const records: ValueRecord[] = peers.map((p, i) => {
    const rest = peers.filter((_, j) => j !== i);
    return {
      slug: p.slug, fold: 'loo',
      y: Math.log(p.mcap_usd!),
      pred: predictLog(ols(rest, false), p, false),
      base: median(rest.map((q) => Math.log(q.mcap_usd!))),
      growthPred: predictLog(ols(rest, true), p, true),
    };
  });
  const rmse = (f: (r: ValueRecord) => number) =>
    Math.sqrt(records.reduce((s, r) => s + (r.y - f(r)) ** 2, 0) / records.length);
  const mae = (f: (r: ValueRecord) => number) =>
    records.reduce((s, r) => s + Math.abs(r.y - f(r)), 0) / records.length;
  const looRmse = rmse((r) => r.pred);
  const growthLooRmse = rmse((r) => r.growthPred);
  const keepGrowth = growthLooRmse < looRmse;
  const fit = keepGrowth ? growthFit : baseFit;
  const resid = records.map((r) => r.y - (keepGrowth ? r.growthPred : r.pred));
  return {
    fit, keepGrowth, records,
    metrics: {
      n: peers.length,
      looRmse, looMae: mae((r) => r.pred),
      baselineRmse: rmse((r) => r.base), baselineMae: mae((r) => r.base),
      medianFoldError: median(records.map((r) => Math.exp(Math.abs(r.y - r.pred)))),
      growthLooRmse, growthCoef: growthFit.gamma,
      interval80: [quantile(resid, 0.1), quantile(resid, 0.9)] as [number, number],
      coverage80: resid.filter((r) => r >= quantile(resid, 0.1) && r <= quantile(resid, 0.9)).length / resid.length,
    },
  };
}

// Structured derivation: the exact inputs the detail view renders, so the
// displayed formula and the evaluator are the same computation.
export function derivation(fit: OlsFit, growth: boolean, p: Protocol, betaOverride?: number, pivot?: number) {
  const beta = betaOverride ?? fit.beta;
  const pv = pivot ?? FLOOR;
  // Slope changes pivot at pv: value at pv stays at the baseline prediction.
  const alphaAtPivot = fit.alpha + fit.beta * Math.log(pv / FLOOR);
  const x = Math.log(p.tvl_usd / pv);
  const g = growth ? fit.gamma * Math.asinh((p.change_7d ?? 0) / 10) : 0;
  const logPred = alphaAtPivot + beta * x + g;
  return { alphaAtPivot, beta, pivot: pv, x, growthTerm: g, logPred, conditional: Math.exp(logPred) };
}

// ---------- odds model: logistic token-symbol prevalence ----------

interface OddsFit { coef: number[]; catLogit: Map<string, number>; baseRate: number; medianAge: number }

function oddsFeatures(p: Protocol, asOf: string, fit: OddsFit): number[] {
  const age = ageDays(p, asOf) ?? fit.medianAge;
  return [1, logTvl(p.tvl_usd), Math.log1p(age / 365), fit.catLogit.get(p.category) ?? 0];
}

function fitOdds(rows: Protocol[], asOf: string): OddsFit {
  const baseRate = rows.filter((p) => p.symbol).length / rows.length;
  const cnt = new Map<string, number>();
  const pos = new Map<string, number>();
  for (const p of rows) {
    cnt.set(p.category, (cnt.get(p.category) ?? 0) + 1);
    if (p.symbol) pos.set(p.category, (pos.get(p.category) ?? 0) + 1);
  }
  // Category rate shrunk toward the base rate (10 pseudo-observations),
  // computed from the training rows only, so folds stay honest.
  const catLogit = new Map<string, number>();
  for (const [cat, n] of cnt) {
    const rate = ((pos.get(cat) ?? 0) + 10 * baseRate) / (n + 10);
    catLogit.set(cat, Math.log(rate / (1 - rate)));
  }
  const medianAge = median(rows.map((p) => ageDays(p, asOf)!));
  const fit: OddsFit = { coef: [0, 0, 0, 0], catLogit, baseRate, medianAge };
  const X = rows.map((p) => oddsFeatures(p, asOf, fit));
  const y = rows.map((p) => (p.symbol ? 1 : 0));
  let coef = [0, 0, 0, 0];
  for (let iter = 0; iter < 100; iter++) {
    const grad = [0, 0, 0, 0];
    const hess = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    X.forEach((row, t) => {
      const z = row.reduce((s, v, j) => s + v * coef[j]!, 0);
      const pr = 1 / (1 + Math.exp(-z));
      row.forEach((v, j) => {
        grad[j]! += v * (y[t]! - pr);
        row.forEach((w, k) => { hess[j]![k]! += v * w * pr * (1 - pr); });
      });
    });
    for (let j = 1; j < 4; j++) { grad[j]! -= coef[j]!; hess[j]![j]! += 1; } // ridge 1.0
    const step = solve(hess, grad);
    coef = coef.map((c, j) => c + step[j]!);
    if (Math.max(...step.map(Math.abs)) < 1e-12) break;
  }
  fit.coef = coef;
  return fit;
}

const propensity = (fit: OddsFit, p: Protocol, asOf: string): number => {
  const z = oddsFeatures(p, asOf, fit).reduce((s, v, j) => s + v * fit.coef[j]!, 0);
  return 1 / (1 + Math.exp(-z));
};

export interface OddsRecord { slug: string; fold: number; y: number; pred: number; base: number }

export function oddsModel(rows: Protocol[], asOf: string) {
  const fit = fitOdds(rows, asOf);
  // Deterministic 5-fold split by slug order; every learned transform
  // (category rate, median age, coefficients) is refit inside each fold.
  const ordered = [...rows].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const records: OddsRecord[] = [];
  for (let f = 0; f < 5; f++) {
    const train = ordered.filter((_, i) => i % 5 !== f);
    const test = ordered.filter((_, i) => i % 5 === f);
    const foldFit = fitOdds(train, asOf);
    for (const p of test) {
      records.push({
        slug: p.slug, fold: f, y: p.symbol ? 1 : 0,
        pred: propensity(foldFit, p, asOf), base: foldFit.baseRate,
      });
    }
  }
  const brier = (f: (r: OddsRecord) => number) =>
    records.reduce((s, r) => s + (f(r) - r.y) ** 2, 0) / records.length;
  const pos = records.filter((r) => r.y === 1);
  const neg = records.filter((r) => r.y === 0);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a.pred > b.pred ? 1 : a.pred === b.pred ? 0.5 : 0;
  return {
    fit, records,
    metrics: {
      n: rows.length, positives: pos.length,
      auc: wins / (pos.length * neg.length),
      brier: brier((r) => r.pred), baselineBrier: brier((r) => r.base),
    },
  };
}

// ---------- farm plan: costs built from real transactions ----------

export interface FarmStep { label: string; txs: number; cost: number; minutes: number }
export interface FarmPlan {
  chain: string; action: string; capital: number; holdDays: number;
  wallets: number; gross: number; steps: FarmStep[];
  totalCost: number; net: number; activeHours: number; netPerHour: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

export function cheapestChain(p: Protocol): string {
  return [...p.chains].sort((a, b) => (GAS[a] ?? GAS_DEFAULT) - (GAS[b] ?? GAS_DEFAULT))[0] ?? 'Ethereum';
}

export function farmPlan(p: Protocol, implied: number, asOf: string, poolShare = ASSUMPTIONS.poolShare): FarmPlan {
  const chain = cheapestChain(p);
  const gas = GAS[chain] ?? GAS_DEFAULT;
  const capital = p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
  const age = ageDays(p, asOf);
  const holdDays = age === null ? 45 : age < 180 ? 60 : age < 365 ? 45 : 30;
  const wallets = Math.max(100, Math.round(ASSUMPTIONS.walletBase * (p.tvl_usd / FLOOR) ** ASSUMPTIONS.walletExponent));
  const gross = poolShare * implied / wallets
    * Math.sqrt(capital / 100) * Math.min(1, holdDays / ASSUMPTIONS.seasonDays);
  const action = (ACTIONS[p.category] ?? ACTION_DEFAULT)
    .replace('{name}', p.name).replace('{chain}', chain);
  const months = Math.max(1, Math.round(holdDays / 30));
  // Each step is a real transaction set with its own gas/fee; no step cost
  // is a split of a total, and claim/exit are explicit positive costs.
  const steps: FarmStep[] = [
    { label: `Bridge/swap into position asset on ${chain}`, txs: 1, cost: gas + capital * ASSUMPTIONS.swapFeeBps / 10_000, minutes: 10 },
    { label: `Approve + enter: ${action}`, txs: 2, cost: 2 * gas, minutes: 10 },
    { label: `Periodic rewarded action x${months} (monthly)`, txs: months, cost: months * gas, minutes: 5 * months },
    { label: 'Claim reward (when distributed)', txs: 1, cost: gas, minutes: 5 },
    { label: 'Exit: withdraw + swap back', txs: 2, cost: 2 * gas + capital * ASSUMPTIONS.swapFeeBps / 10_000, minutes: 10 },
    { label: `Opportunity cost: $${capital} locked ${holdDays}d at ${(ASSUMPTIONS.tbill * 100).toFixed(1)}%`, txs: 0, cost: capital * ASSUMPTIONS.tbill * holdDays / 365, minutes: 0 },
  ];
  const totalCost = steps.reduce((s, x) => s + x.cost, 0);
  const activeHours = steps.reduce((s, x) => s + x.minutes, 0) / 60;
  const net = gross - totalCost;
  const netPerHour = net / activeHours;
  const verdict = net > 0 && netPerHour >= ASSUMPTIONS.hurdlePerHour ? 'FARM'
    : net > 0 ? 'MARGINAL' : 'SKIP';
  return { chain, action, capital, holdDays, wallets, gross, steps, totalCost, net, activeHours, netPerHour, verdict };
}

// ---------- board assembly ----------

export interface Row {
  slug: string; name: string; category: string; chains: string[];
  tvl: number; change7d: number | null; ageDays: number | null; watch: boolean;
  conditional: number; band80: [number, number]; propensity: number; implied: number;
  derivation: ReturnType<typeof derivation>; farm: FarmPlan;
}

export function buildBoard(snap: Snapshot) {
  const watch = new Set(snap.watchlist);
  const peers = snap.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
  const oddsRows = snap.protocols.filter((p) => p.listed_at !== null);
  const value = valueModel(peers);
  const odds = oddsModel(oddsRows, snap.as_of);
  const [lo, hi] = value.metrics.interval80;

  const ledger = { ranked: 0, liveToken: 0, setAside: 0, structural: 0, belowFloor: 0 };
  const rows: Row[] = [];
  for (const p of snap.protocols) {
    if (p.symbol) { ledger.liveToken++; continue; }
    const isWatch = watch.has(p.slug);
    if (p.tvl_usd < snap.floor_usd && !isWatch) { ledger.setAside++; ledger.belowFloor++; continue; }
    // Exchange-issued staking wrappers are exchange products, not farmable
    // pre-token protocols, whatever their category label says.
    const exchangeIssued = /^(binance|coinbase|bybit|okx|kraken)-/.test(p.slug);
    if ((STRUCTURAL.has(p.category) || exchangeIssued) && !isWatch) { ledger.setAside++; ledger.structural++; continue; }
    ledger.ranked++;
    const d = derivation(value.fit, value.keepGrowth, p);
    const prop = propensity(odds.fit, p, snap.as_of);
    const implied = d.conditional * prop;
    rows.push({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl: p.tvl_usd, change7d: p.change_7d, ageDays: ageDays(p, snap.as_of),
      watch: isWatch, conditional: d.conditional,
      band80: [d.conditional * Math.exp(lo), d.conditional * Math.exp(hi)],
      propensity: prop, implied, derivation: d,
      farm: farmPlan(p, implied, snap.as_of),
    });
  }
  rows.sort((a, b) => b.implied - a.implied);
  return { rows, ledger, value, odds, peers: peers.length, oddsN: oddsRows.length };
}
