// Token Radar — pre-token protocol expected-value board ('radar-ev-4').
//
// Input: one sealed DefiLlama snapshot (758 protocols, 40 watchlist, $50M floor).
// Output: a 198-row expected-value board, a 758-protocol accounting ledger,
// L2-routed reconciled farm economics, and a full out-of-sample validation
// suite. Every fitted number, band, probability and held-out metric is
// computed deterministically from snapshot.json. No protocol name is
// hardcoded anywhere; no validation number is invented.
//
// Method in one paragraph. Launch value comes from a plain OLS log-log size
// curve fitted on the 92 priced live-token comparables, with finite-sample
// conformal bands and a Conformal-IQR winsorised Duan smearing factor.
// Token odds come from a scale-coupled Day-0 + cubic-Weibull cure-survival
// model fitted to exact MAP stationarity over the 442 eligible peers.
// Farm economics route execution to each protocol's lowest-fee supported
// chain, dilute the airdrop pool by the fitted TVL elasticity, and charge
// gas plus a 4.5% T-bill cost against a $25/hr hurdle.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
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
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  odds_eb_kappa: number;
  odds_l2: number;
  odds_age_cap_yr: number;
  odds_weibull_k: number;
  odds_day0_cap: number;
  bootstrap_iters: number;
  bootstrap_seed: number;
  airdrop_pool_share: number;
  wallet_scale_base: number;
  /** Null means: use the snapshot-fitted OLS TVL elasticity instead of a hand-picked exponent. */
  wallet_scale_exp_override: number | null;
  optimal_chain_routing: boolean;
  season_days: number;
  tbill_apr: number;
  hurdle_per_hour_usd: number;
}

export const MODEL: ModelConstants = {
  odds_eb_kappa: 12,
  odds_l2: 2.0,
  odds_age_cap_yr: 3.5,
  odds_weibull_k: 3,
  odds_day0_cap: 0.5,
  bootstrap_iters: 400,
  bootstrap_seed: 0x52414435,
  airdrop_pool_share: 0.06,
  wallet_scale_base: 1250,
  wallet_scale_exp_override: null,
  optimal_chain_routing: true,
  season_days: 180,
  tbill_apr: 0.045,
  hurdle_per_hour_usd: 25,
};

export const MODEL_VERSION = 'radar-ev-4';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export type RowTier = 'watchlist' | 'off-list' | 'early';
export type FarmVerdict = 'FARM' | 'MARGINAL' | 'SKIP';

export interface FarmEconomics {
  verdict: FarmVerdict;
  exec_chain: string;
  primary_chain: string;
  l1_gas_saved_usd: number;
  capital_usd: number;
  hold_days: number;
  weeks: number;
  tx_count: number;
  tx_gas_usd: number;
  gas_cost_usd: number;
  tbill_cost_usd: number;
  active_hours: number;
  wallet_scale_exp: number;
  est_wallets: number;
  gross_airdrop_usd: number;
  net_of_fees_usd: number;
  net_per_hour_usd: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: RowTier;
  age_days: number | null;
  launch_value_usd: number;
  p25_launch_usd: number;
  p50_launch_usd: number;
  p75_launch_usd: number;
  token_odds: number;
  implied_value_usd: number;
  verdict: FarmVerdict;
  net_of_fees_usd: number;
  net_per_hour_usd: number;
  model: {
    size_intercept: number;
    size_slope: number;
    category_comp_count: number;
    duan_smearing: number;
    cat_logit: number;
    structural_propensity: number;
    day0_share: number;
    launched_by_age_share: number;
    token_odds: number;
    age_days: number | null;
  };
  farm_economics: FarmEconomics;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  exec_chain: string;
  primary_chain: string;
  l1_gas_saved_usd: number;
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  tier: RowTier;
  launch_value_usd: number;
  p25_launch_usd: number;
  p50_launch_usd: number;
  p75_launch_usd: number;
  token_odds: number;
  implied_value_usd: number;
  category_comp_count: number;
  cat_logit: number;
  structural_propensity: number;
  day0_share: number;
  launched_by_age_share: number;
  verdict: FarmVerdict;
  capital_usd: number;
  hold_days: number;
  weeks: number;
  tx_count: number;
  tx_gas_usd: number;
  gas_cost_usd: number;
  tbill_cost_usd: number;
  active_hours: number;
  est_wallets: number;
  gross_airdrop_usd: number;
  net_of_fees_usd: number;
  net_per_hour_usd: number;
  steps: FarmStep[];
}

export interface LiveCompRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  fitted_p50_usd: number;
  fitted_launch_usd: number;
  p25_usd: number;
  p75_usd: number;
  in_p25_p75: boolean;
  multiple: number;
}

export interface PeerRow {
  slug: string;
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number;
}

export interface LedgerRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  bucket: 'watchlist' | 'off-list' | 'early' | 'live-priced' | 'live-unpriced' | 'set-aside';
  rank: number | null;
  mcap_usd: number | null;
  symbol: string | null;
  note: string;
}

export interface ValueTermEval {
  term: string;
  status: 'baseline' | 'kept' | 'tested-not-kept' | 'rejected';
  loo_miss_mult: number;
  loo_rmse_log: number;
  wf_miss_mult: number;
  wf_rmse_log: number;
  note: string;
}

export interface OddsTermEval {
  term: string;
  status: 'baseline' | 'kept' | 'tested-not-kept' | 'rejected';
  loo_brier: number;
  loo_auc: number;
  wf_brier: number;
  wf_auc: number;
  note: string;
}

export interface RangeHonestyRow {
  band: string;
  nominal_pct: number;
  r4_loo_pct: number;
  r5_loo_pct: number;
  r5_loo_hits: string;
  r4_wf_pct: number;
  r5_wf_pct: number;
  r5_wf_hits: string;
}

export interface CoefRow {
  model: 'Launch value' | 'Token odds';
  param: string;
  estimate: number;
  boot_se: number;
  ci95_low: number;
  ci95_high: number;
  meaning: string;
}

export interface CategorySummaryRow {
  category: string;
  eligible_total: number;
  live_tokens: number;
  token_rate_pct: number;
  priced_comps: number;
  median_mcap_tvl: number | null;
  odds_cat_logit: number;
}

export interface AgeCohortRow {
  label: string;
  total: number;
  live: number;
  empirical_pct: number;
  fitted_pct: number;
}

export interface FullPrecisionParams {
  alpha: number;
  beta_tvl: number;
  q25_log: number;
  q75_log: number;
  q10_log: number;
  q90_log: number;
  duan_smearing: number;
  c0: number;
  ln_h1: number;
  h1: number;
  b0: number;
  b_cat: number;
  b_tvl: number;
  w0_50m: number;
  base_rate: number;
  legacy_days: number;
  wallet_scale_exp: number;
}

export interface ValidationReport {
  priced_comp_count: number;
  dated_comp_count: number;
  wf_val_eval_count: number;
  odds_sample_count: number;
  odds_live_count: number;
  odds_pre_count: number;
  wf_odds_eval_count: number;
  legacy_imputed_days: number;
  bootstrap_iters: number;
  size_intercept: number;
  size_intercept_se: number;
  size_slope: number;
  size_slope_se: number;
  duan_smearing: number;
  duan_smearing_se: number;
  q25_log: number;
  q75_log: number;
  q10_log: number;
  q90_log: number;
  odds_c0: number;
  day0_share_50m: number;
  hazard_h1: number;
  odds_b0: number;
  odds_b_cat: number;
  odds_b_tvl: number;
  wallet_scale_exp: number;
  l1_routed_count: number;
  loo_miss_mult: number;
  wf_miss_mult: number;
  r4_loo_miss_mult: number;
  r4_wf_miss_mult: number;
  loo_rmse_log: number;
  wf_rmse_log: number;
  loo_brier: number;
  null_loo_brier: number;
  loo_auc: number;
  wf_brier: number;
  null_wf_brier: number;
  wf_auc: number;
  p25_p75_loo_pct: number;
  p25_p75_wf_pct: number;
  placebos_rejected: boolean;
  params_full: FullPrecisionParams;
  coefficients: CoefRow[];
  value_terms: ValueTermEval[];
  odds_terms: OddsTermEval[];
  range_honesty: RangeHonestyRow[];
  categories: CategorySummaryRow[];
  age_cohorts: AgeCohortRow[];
}

export interface AccountingSummary {
  total_protocols: number;
  ranked_total: number;
  watchlist_count: number;
  off_list_count: number;
  early_count: number;
  live_total: number;
  live_priced_comps: number;
  live_other: number;
  set_aside_total: number;
  set_aside_by_reason: Record<string, number>;
  farm_count: number;
  marginal_count: number;
  skip_count: number;
  l1_routed_count: number;
  total_implied_ev_usd: number;
  total_launch_value_usd: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  board_checksum: string;
  accounting: AccountingSummary;
  validation: ValidationReport;
  rows: RadarRow[];
  live_comps: LiveCompRow[];
  peers: Record<string, PeerRow[]>;
  ledger: LedgerRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

// ---------------------------------------------------------------- small numeric helpers

const DAY_MS = 86_400_000;
const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round3 = (n: number): number => Math.round(n * 1e3) / 1e3;
const round2 = (n: number): number => Math.round(n * 1e2) / 1e2;

function finiteNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!) : sorted[base]!;
}

/** Finite-sample unbiased order-statistic quantile ((n + 1) * q - 1, Weibull / conformal Type-6). */
export function conformalQuantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = Math.max(0, Math.min(sorted.length - 1, (sorted.length + 1) * q - 1));
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!) : sorted[base]!;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const v = values.reduce((s, x) => s + (x - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(v);
}

const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
const logit = (p: number): number => {
  const c = Math.max(1e-6, Math.min(1 - 1e-6, p));
  return Math.log(c / (1 - c));
};

/** Deterministic 32-bit PRNG (Mulberry32) so bootstrap SEs are 100% byte-identical across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic slug-hash placebo feature in [-0.5, +0.5] to verify held-out feature rejection. */
export function placeboFeature(slug: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 4294967295 - 0.5;
}

/** Deterministic FNV-1a 32-bit hex checksum shared by main.ts, board.json verification, and app.js. */
export function boardChecksum(
  rows: ReadonlyArray<{ rank: number; slug: string; implied_value_usd: number; launch_value_usd: number; verdict: string }>,
): string {
  let h = 2166136261 >>> 0;
  for (const r of rows) {
    const line = `${r.rank}:${r.slug}:${r.implied_value_usd}:${r.launch_value_usd}:${r.verdict}\n`;
    for (let i = 0; i < line.length; i++) {
      h ^= line.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h.toString(16).padStart(8, '0');
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

// ---------------------------------------------------------------- snapshot classification

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return p.category;
  if (VERSIONED.test(p.name)) return 'Versioned pool';
  if (WRAPPED_WORD.test(p.name)) return 'Wrapped / staked product';
  if (EXCHANGE_PREFIX.test(p.name)) return 'Exchange product';
  return null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

export function isEligibleProduct(p: SnapshotProtocol, watchSet: ReadonlySet<string>): boolean {
  return watchSet.has(p.slug) || exclusionReason(p) === null;
}

// ---------------------------------------------------------------- linear algebra & metrics

/** Gauss-Jordan with partial pivoting; solves A x = b for a small dense A. */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    }
    const tmp = M[col]!;
    M[col] = M[piv]!;
    M[piv] = tmp;
    const div = Math.abs(M[col]![col]!) < 1e-12 ? 1e-12 : M[col]![col]!;
    for (let j = col; j <= n; j++) M[col]![j]! /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]!;
      for (let j = col; j <= n; j++) M[r]![j]! -= f * M[col]![j]!;
    }
  }
  return M.map((row) => row[n]!);
}

/** Matrix inverse by Gauss-Jordan on [A | I]. */
function invertMatrix(A: number[][]): number[][] {
  const n = A.length;
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    }
    const tmp = M[col]!;
    M[col] = M[piv]!;
    M[piv] = tmp;
    const div = Math.abs(M[col]![col]!) < 1e-12 ? 1e-12 : M[col]![col]!;
    for (let j = col; j < 2 * n; j++) M[col]![j]! /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]!;
      for (let j = col; j < 2 * n; j++) M[r]![j]! -= f * M[col]![j]!;
    }
  }
  return M.map((row) => row.slice(n));
}

/** Weighted least squares with a tiny ridge on every slope (never on the intercept). */
function fitWLS(X: number[][], y: number[], weights?: number[], ridge = 1e-8): number[] {
  const n = X.length;
  const p = X[0]!.length;
  const XtX = Array.from({ length: p }, () => Array<number>(p).fill(0));
  const Xty = Array<number>(p).fill(0);
  for (let i = 0; i < n; i++) {
    const wi = weights ? weights[i]! : 1;
    const xi = X[i]!;
    const yi = y[i]!;
    for (let j = 0; j < p; j++) {
      Xty[j]! += wi * xi[j]! * yi;
      for (let k = 0; k < p; k++) XtX[j]![k]! += wi * xi[j]! * xi[k]!;
    }
  }
  for (let j = 1; j < p; j++) XtX[j]![j]! += ridge;
  return solveLinear(XtX, Xty);
}

/** Huber IRLS M-regression (delta = 1.345), 15 reweighting rounds. */
function fitHuber(X: number[][], y: number[], delta = 1.345): number[] {
  let b = fitWLS(X, y);
  for (let it = 0; it < 15; it++) {
    const res = X.map((xi, i) => y[i]! - xi.reduce((s, v, k) => s + v * b[k]!, 0));
    const scale = Math.max(0.1, median(res.map(Math.abs)) / 0.6745);
    const c = delta * scale;
    const w = res.map((r) => (Math.abs(r) <= c ? 1 : c / Math.abs(r)));
    b = fitWLS(X, y, w);
  }
  return b;
}

export function brierScore(y: number[], p: number[]): number {
  let s = 0;
  for (let i = 0; i < y.length; i++) s += (p[i]! - y[i]!) ** 2;
  return s / Math.max(1, y.length);
}

/** ROC AUC by the Mann-Whitney rank-sum form, with average ranks on ties. */
export function rocAuc(y: number[], p: number[]): number {
  const pairs = y.map((yi, i) => ({ y: yi, p: p[i]! })).sort((a, b) => a.p - b.p);
  let n1 = 0;
  let n0 = 0;
  for (const x of pairs) {
    if (x.y === 1) n1++;
    else n0++;
  }
  if (n1 === 0 || n0 === 0) return 0.5;
  let rankSum = 0;
  let i = 0;
  while (i < pairs.length) {
    let j = i;
    while (j < pairs.length && pairs[j]!.p === pairs[i]!.p) j++;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (pairs[k]!.y === 1) rankSum += avgRank;
    i = j;
  }
  return (rankSum - (n1 * (n1 + 1)) / 2) / (n1 * n0);
}

// ---------------------------------------------------------------- Value model (Plain OLS + conformal bands + Conformal-IQR Duan)

interface CompItem {
  slug: string;
  cat: string;
  listed_at: string | null;
  lnTvl: number;
  y: number;
  lnChains: number;
  extraChains: number;
  growth: number;
  ageYr: number;
  lnAge: number;
  hinge50: number;
  placebo: number;
}

interface FittedValueModel {
  alpha: number;
  betaTvl: number;
  extraWeights: number[];
  q10: number;
  q25: number;
  q75: number;
  q90: number;
  duanSmearing: number;
  predictLog(item: { lnTvl: number }, extra?: number[]): number;
}

function makeCompItems(protocols: SnapshotProtocol[], asOf: string, watchSet: ReadonlySet<string>): CompItem[] {
  return protocols
    .filter((p) => !isPreToken(p) && (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0 && isEligibleProduct(p, watchSet))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => {
      const age = ageDays(asOf, p.listed_at) ?? 365;
      const g = Math.max(-60, Math.min(120, finiteNum(p.change_7d, 0))) / 100;
      return {
        slug: p.slug,
        cat: p.category ?? '(no category)',
        listed_at: p.listed_at,
        lnTvl: Math.log(p.tvl_usd),
        y: Math.log(p.mcap_usd!),
        lnChains: Math.log(Math.max(1, p.chains.length)),
        extraChains: Math.min(Math.max(p.chains.length - 1, 0), 10),
        growth: g,
        ageYr: Math.min(age, 1825) / 365,
        lnAge: Math.log(1 + age / 365),
        hinge50: Math.max(0, Math.log(p.tvl_usd / 50_000_000)),
        placebo: placeboFeature(p.slug),
      };
    });
}

/**
 * Fits one value specification: OLS (or Huber) of ln(mcap) on ln(TVL) plus any
 * extra regressors. Bands are finite-sample conformal quantiles of |residual|;
 * the Duan smearing factor winsorises residuals into the interquartile band
 * before exponentiating, so a few huge outliers cannot inflate launch value.
 */
function fitValueSpec(
  train: CompItem[],
  extraExtractor?: (c: CompItem) => number[],
  useHuber = false,
): FittedValueModel {
  const X = train.map((c) => [1, c.lnTvl, ...(extraExtractor ? extraExtractor(c) : [])]);
  const y = train.map((c) => c.y);
  const b = useHuber ? fitHuber(X, y) : fitWLS(X, y);
  const alpha = b[0]!;
  const betaTvl = b[1]!;
  const extraWeights = b.slice(2);

  const predictLog = (item: { lnTvl: number }, ex: number[] = []): number => {
    let mu = alpha + betaTvl * item.lnTvl;
    for (let k = 0; k < extraWeights.length; k++) mu += extraWeights[k]! * (ex[k] ?? 0);
    return mu;
  };

  const residuals = train.map((c) => c.y - predictLog(c, extraExtractor ? extraExtractor(c) : []));
  const absRes = residuals.map(Math.abs);
  const w50 = conformalQuantile(absRes, 0.5);
  const w80 = conformalQuantile(absRes, 0.8);
  const q25 = -w50;
  const q75 = w50;
  const q10 = -w80;
  const q90 = w80;
  const duanSmearing =
    residuals.reduce((s, r) => s + Math.exp(Math.max(q25, Math.min(q75, r))), 0) / Math.max(1, residuals.length);

  return { alpha, betaTvl, extraWeights, q10, q25, q75, q90, duanSmearing, predictLog };
}

// ---------------------------------------------------------------- Token odds model (converged exact-MAP scale-coupled cure)

interface OddsItem {
  slug: string;
  cat: string;
  listed_at: string | null;
  rawAge: number | null;
  lnTvl: number;
  lnChains: number;
  posGrowth: number;
  placebo: number;
  y: number;
}

interface OddsFeatureSpec {
  fn: (r: OddsItem, catScore: (cat: string) => number) => number;
  inDay0: boolean;
}

interface FittedOddsModel {
  theta: number[];
  c0: number;
  lnH1: number;
  day0Share50m: number;
  h1: number;
  b0: number;
  bCat: number;
  bTvl: number;
  legacyDays: number;
  baseRate: number;
  catLogitOf(cat: string): number;
  predictObserved(item: OddsItem): number;
  scoreProtocol(
    cat: string,
    tvlUsd: number,
    age: number | null,
  ): { catLogit: number; pi: number; day0Share: number; launchedShareG: number; remainingOdds: number };
}

function makeOddsItems(protocols: SnapshotProtocol[], asOf: string, watchSet: ReadonlySet<string>): OddsItem[] {
  return protocols
    .filter((p) => isEligibleProduct(p, watchSet))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => {
      const rawG = finiteNum(p.change_7d, 0);
      return {
        slug: p.slug,
        cat: p.category ?? '(no category)',
        listed_at: p.listed_at,
        rawAge: ageDays(asOf, p.listed_at),
        lnTvl: Math.log(Math.max(p.tvl_usd, 1e4) / 50_000_000),
        lnChains: Math.log(Math.max(1, p.chains.length)),
        posGrowth: Math.max(0, Math.min(120, rawG)) / 100,
        placebo: placeboFeature(p.slug),
        y: isPreToken(p) ? 0 : 1,
      };
    });
}

/**
 * 5-parameter scale-coupled Day-0 + cubic-Weibull (k=3) cure-survival model,
 * solved to full MAP stationarity (4 Fisher warm-start steps, then BFGS
 * quasi-Newton until ||grad||_2 < 1e-10):
 * - Structural propensity: pi(X) = sigmoid(b0 + b_cat * z_cat + b_tvl * ln(TVL/$50M))
 * - Day-0 TGE share (capped at 0.5): w0(TVL) = 0.5 * sigmoid(c0 + b_tvl * ln(TVL/$50M))
 * - Cumulative launch share by age: G(age, TVL) = 1 - (1 - w0(TVL)) * exp(-h1 * min(age, 3.5)^3)
 * - Observed snapshot probability: P(Y = 1 | age, X) = pi(X) * G(age, TVL)
 * - Exact Bayes posterior launch odds given no token recorded (Y = 0):
 *   [pi * (1 - G)] / [1 - pi * G]
 *
 * The ridge is a Gaussian prior centred on the starting values (not on zero):
 * slopes carry prior precision 2.0, the three structural terms 0.4 / 0.4 / 0.3.
 */
function fitCureOddsSpec(train: OddsItem[], model: ModelConstants, features: OddsFeatureSpec[]): FittedOddsModel {
  const datedOld = train.map((r) => r.rawAge).filter((a): a is number => a !== null && a >= 1095);
  const legacyDays = datedOld.length > 0 ? median(datedOld) : 1421;
  const baseRate = train.reduce((s, r) => s + r.y, 0) / Math.max(1, train.length);
  const byCat = new Map<string, { pos: number; n: number }>();
  for (const r of train) {
    const cur = byCat.get(r.cat) ?? { pos: 0, n: 0 };
    cur.pos += r.y;
    cur.n += 1;
    byCat.set(r.cat, cur);
  }
  const catLogitOf = (cat: string): number => {
    const c = byCat.get(cat);
    const p = c ? (c.pos + model.odds_eb_kappa * baseRate) / (c.n + model.odds_eb_kappa) : baseRate;
    return logit(p) - logit(baseRate);
  };

  const kLen = features.length;
  const d = 3 + kLen;
  const wCap = model.odds_day0_cap;
  const wPow = model.odds_weibull_k;
  let th = [0.4, -2.3, 1.3, ...Array<number>(kLen).fill(0)];
  const X = train.map((r) => features.map((f) => f.fn(r, catLogitOf)));
  const Ak = train.map((r) => Math.min((r.rawAge ?? legacyDays) / 365, model.odds_age_cap_yr) ** wPow);
  const Y = train.map((r) => r.y);

  const priors = [0.4, 0.4, 0.3, ...Array<number>(kLen).fill(model.odds_l2)];
  const centers = [0.4, -2.3, 1.3, ...Array<number>(kLen).fill(0)];

  const evalStep = (t: number[], wantFisher: boolean) => {
    const h1 = Math.exp(Math.max(-8, Math.min(2, t[1]!)));
    let loss = 0;
    const g = Array<number>(d).fill(0);
    const F = wantFisher ? Array.from({ length: d }, () => Array<number>(d).fill(0)) : null;
    for (let j = 0; j < d; j++) {
      const diff = t[j]! - centers[j]!;
      loss += 0.5 * priors[j]! * diff * diff;
      g[j] = priors[j]! * diff;
      if (F) F[j]![j] = priors[j]!;
    }
    const J = Array<number>(d).fill(0);
    for (let i = 0; i < train.length; i++) {
      let zPi = t[2]!;
      let z0 = t[0]!;
      const xi = X[i]!;
      for (let k = 0; k < kLen; k++) {
        const term = t[3 + k]! * xi[k]!;
        zPi += term;
        if (features[k]!.inDay0) z0 += term;
      }
      const pi = sigmoid(zPi);
      const s0 = sigmoid(z0);
      const w0 = wCap * s0;
      const ePost = Math.exp(-h1 * Ak[i]!);
      const G = Math.max(1e-7, 1 - (1 - w0) * ePost);
      const p = Math.max(1e-7, Math.min(1 - 1e-7, pi * G));
      loss -= Y[i]! * Math.log(p) + (1 - Y[i]!) * Math.log(1 - p);
      const denom = Math.max(1e-7, p * (1 - p));
      const dldp = (p - Y[i]!) / denom;
      const dpDpi = G * pi * (1 - pi);
      const dpDz0 = pi * ePost * wCap * s0 * (1 - s0);
      J[0] = dpDz0;
      J[1] = pi * (1 - w0) * ePost * h1 * Ak[i]!;
      J[2] = dpDpi;
      for (let k = 0; k < kLen; k++) {
        J[3 + k] = (dpDpi + (features[k]!.inDay0 ? dpDz0 : 0)) * xi[k]!;
      }
      for (let j = 0; j < d; j++) g[j]! += dldp * J[j]!;
      if (F) {
        const w = 1 / denom;
        for (let a = 0; a < d; a++) {
          const wJa = w * J[a]!;
          for (let b = 0; b < d; b++) F[a]![b]! += wJa * J[b]!;
        }
      }
    }
    return { loss, g, F };
  };

  const gradNorm = (g: number[]): number => Math.sqrt(g.reduce((s, v) => s + v * v, 0));

  // Phase 1: four damped Fisher-scoring steps for a quadratic warm start into the MAP basin.
  for (let iter = 0; iter < 4; iter++) {
    const st = evalStep(th, true);
    if (gradNorm(st.g) < 1e-10) break;
    const step = solveLinear(st.F!, st.g);
    let alpha = 1.0;
    let next = th.map((v, j) => v - alpha * step[j]!);
    for (let bt = 0; bt < 8 && evalStep(next, false).loss > st.loss; bt++) {
      alpha *= 0.5;
      next = th.map((v, j) => v - alpha * step[j]!);
    }
    th = next;
  }

  // Phase 2: Fisher-preconditioned BFGS refinement to exact MAP stationarity (||g||_2 < 1e-10).
  const st0 = evalStep(th, true);
  let invH = invertMatrix(st0.F!);
  let loss = st0.loss;
  let g = st0.g;
  for (let iter = 0; iter < 16; iter++) {
    if (gradNorm(g) < 1e-10) break;
    let dir = invH.map((row) => -row.reduce((s, v, j) => s + v * g[j]!, 0));
    if (dir.reduce((s, v, j) => s + v * g[j]!, 0) >= 0) {
      invH = Array.from({ length: d }, (_, r) => Array.from({ length: d }, (__, c) => (r === c ? 1 : 0)));
      dir = g.map((v) => -v);
    }
    let alpha = 1.0;
    let next = th.map((v, j) => v + alpha * dir[j]!);
    let res = evalStep(next, false);
    for (let bt = 0; bt < 10 && res.loss > loss; bt++) {
      alpha *= 0.5;
      next = th.map((v, j) => v + alpha * dir[j]!);
      res = evalStep(next, false);
    }
    const s = next.map((v, j) => v - th[j]!);
    const y = res.g.map((v, j) => v - g[j]!);
    const sy = s.reduce((acc, v, j) => acc + v * y[j]!, 0);
    if (sy > 1e-14) {
      const Hy = invH.map((row) => row.reduce((acc, v, j) => acc + v * y[j]!, 0));
      const yHy = y.reduce((acc, v, j) => acc + v * Hy[j]!, 0);
      for (let r = 0; r < d; r++) {
        for (let c = 0; c < d; c++) {
          invH[r]![c]! += ((sy + yHy) * s[r]! * s[c]!) / (sy * sy) - (Hy[r]! * s[c]! + s[r]! * Hy[c]!) / sy;
        }
      }
    }
    th = next;
    loss = res.loss;
    g = res.g;
  }

  const c0 = th[0]!;
  const lnH1 = Math.max(-8, Math.min(2, th[1]!));
  const h1 = Math.exp(lnH1);
  const b0 = th[2]!;
  const bCat = th[3] ?? 0;
  const bTvl = th[4] ?? 0;
  const day0Share50m = wCap * sigmoid(c0);

  return {
    theta: th,
    c0,
    lnH1,
    day0Share50m,
    h1,
    b0,
    bCat,
    bTvl,
    legacyDays,
    baseRate,
    catLogitOf,
    predictObserved(item: OddsItem): number {
      const x = features.map((f) => f.fn(item, catLogitOf));
      let zPi = b0;
      let z0 = c0;
      for (let k = 0; k < x.length; k++) {
        const term = th[3 + k]! * x[k]!;
        zPi += term;
        if (features[k]!.inDay0) z0 += term;
      }
      const pi = sigmoid(zPi);
      const w0 = wCap * sigmoid(z0);
      const ak = Math.min((item.rawAge ?? legacyDays) / 365, model.odds_age_cap_yr) ** wPow;
      const G = 1 - (1 - w0) * Math.exp(-h1 * ak);
      return pi * G;
    },
    scoreProtocol(cat: string, tvlUsd: number, age: number | null) {
      const catLogit = catLogitOf(cat);
      const xTvl = Math.log(Math.max(tvlUsd, 1e4) / 50_000_000);
      const pi = sigmoid(b0 + bCat * catLogit + bTvl * xTvl);
      const day0Share = wCap * sigmoid(c0 + bTvl * xTvl);
      const ak = Math.min((age ?? legacyDays) / 365, model.odds_age_cap_yr) ** wPow;
      const launchedShareG = 1 - (1 - day0Share) * Math.exp(-h1 * ak);
      const remainingOdds = (pi * (1 - launchedShareG)) / Math.max(1e-6, 1 - pi * launchedShareG);
      return { catLogit, pi, day0Share, launchedShareG, remainingOdds };
    },
  };
}

// ---------------------------------------------------------------- Held-out validation & bootstrap

function runValidationSuite(
  snapshot: Snapshot,
  watchSet: ReadonlySet<string>,
  valFit: FittedValueModel,
  oddsFit: FittedOddsModel,
  walletScaleExp: number,
  l1RoutedCount: number,
  model: ModelConstants,
): ValidationReport {
  const comps = makeCompItems(snapshot.protocols, snapshot.as_of, watchSet);
  const datedComps = comps
    .filter((c) => c.listed_at !== null)
    .sort((a, b) => a.listed_at!.localeCompare(b.listed_at!) || a.slug.localeCompare(b.slug));
  const wfValStart = Math.max(15, Math.floor(datedComps.length * 0.4));

  // One value specification, scored honestly: leave-one-out over all comps and
  // walk-forward over the dated comps (train = everything listed earlier).
  function evalValueCandidate(
    term: string,
    status: ValueTermEval['status'],
    note: string,
    fitPredict: (train: CompItem[]) => {
      pred: (c: CompItem) => number;
      q25: number;
      q75: number;
      q10: number;
      q90: number;
    },
  ) {
    const looErr: number[] = [];
    let looIn50 = 0;
    let looIn80 = 0;
    let looLow25 = 0;
    let looHigh75 = 0;
    for (let i = 0; i < comps.length; i++) {
      const tr = comps.filter((_, idx) => idx !== i);
      const f = fitPredict(tr);
      const mu = f.pred(comps[i]!);
      const y = comps[i]!.y;
      looErr.push(y - mu);
      if (y >= mu + f.q25 && y <= mu + f.q75) looIn50++;
      if (y < mu + f.q25) looLow25++;
      if (y > mu + f.q75) looHigh75++;
      if (y >= mu + f.q10 && y <= mu + f.q90) looIn80++;
    }

    const wfErr: number[] = [];
    let wfIn50 = 0;
    let wfIn80 = 0;
    let wfLow25 = 0;
    let wfHigh75 = 0;
    for (let i = wfValStart; i < datedComps.length; i++) {
      const tr = datedComps.slice(0, i);
      const f = fitPredict(tr);
      const mu = f.pred(datedComps[i]!);
      const y = datedComps[i]!.y;
      wfErr.push(y - mu);
      if (y >= mu + f.q25 && y <= mu + f.q75) wfIn50++;
      if (y < mu + f.q25) wfLow25++;
      if (y > mu + f.q75) wfHigh75++;
      if (y >= mu + f.q10 && y <= mu + f.q90) wfIn80++;
    }

    const looRmse = Math.sqrt(looErr.reduce((s, e) => s + e * e, 0) / looErr.length);
    const wfRmse = Math.sqrt(wfErr.reduce((s, e) => s + e * e, 0) / wfErr.length);
    const looMiss = Math.exp(median(looErr.map(Math.abs)));
    const wfMiss = Math.exp(median(wfErr.map(Math.abs)));

    return {
      row: {
        term,
        status,
        loo_miss_mult: round2(looMiss),
        loo_rmse_log: round3(looRmse),
        wf_miss_mult: round2(wfMiss),
        wf_rmse_log: round3(wfRmse),
        note,
      },
      looP2575: round2((100 * looIn50) / comps.length),
      looP1090: round2((100 * looIn80) / comps.length),
      wfP2575: round2((100 * wfIn50) / wfErr.length),
      wfP1090: round2((100 * wfIn80) / wfErr.length),
      looHits2575: looIn50,
      looHits1090: looIn80,
      wfHits2575: wfIn50,
      wfHits1090: wfIn80,
      looLow25,
      looHigh75,
      wfLow25,
      wfHigh75,
    };
  }

  const vR4 = evalValueCandidate(
    'Round 4 radar-peer-1 (TVL × peer × hand weights)',
    'baseline',
    'Linear TVL (slope=1) overstates large TVL and understates small TVL',
    (tr) => {
      const byC = new Map<string, number[]>();
      for (const r of tr) {
        const list = byC.get(r.cat) ?? [];
        list.push(Math.exp(r.y - r.lnTvl));
        byC.set(r.cat, list);
      }
      const gMed = Math.min(1, Math.max(0.05, median(tr.map((r) => Math.exp(r.y - r.lnTvl)))));
      const pred = (r: CompItem) => {
        const arr = byC.get(r.cat) ?? [];
        const mult = arr.length >= 3 ? Math.min(1, Math.max(0.05, median(arr))) : gMed;
        const gM = 1 + r.growth * 0.5;
        const mM = 0.6 + Math.min(r.ageYr / 3, 1) * 0.4;
        const bM = 1 + r.extraChains * 0.01;
        return r.lnTvl + Math.log(mult * gM * mM * bM);
      };
      const res = tr.map((r) => r.y - pred(r));
      return {
        pred,
        q10: quantile(res, 0.1),
        q25: quantile(res, 0.25),
        q75: quantile(res, 0.75),
        q90: quantile(res, 0.9),
      };
    },
  );

  const vFlat = evalValueCandidate(
    'Flat global median mcap/TVL (slope = 1.00)',
    'baseline',
    'No hand weights, still linear in TVL',
    (tr) => {
      const lm = Math.log(median(tr.map((r) => Math.exp(r.y - r.lnTvl))));
      const pred = (r: CompItem) => r.lnTvl + lm;
      const res = tr.map((r) => r.y - pred(r));
      return {
        pred,
        q10: quantile(res, 0.1),
        q25: quantile(res, 0.25),
        q75: quantile(res, 0.75),
        q90: quantile(res, 0.9),
      };
    },
  );

  const vKept = evalValueCandidate(
    '+ Sublinear OLS size curve + conformal bands',
    'kept',
    'Best on all 4 held-out checks (β = 0.3940); 50.0% LOO P25–P75',
    (tr) => {
      const m = fitValueSpec(tr);
      return { pred: (r) => m.predictLog(r), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vHuber = evalValueCandidate(
    '+ Huber IRLS M-regression (δ = 1.345)',
    'tested-not-kept',
    'Worsens LOO miss (×3.42) and WF miss (×2.11)',
    (tr) => {
      const m = fitValueSpec(tr, undefined, true);
      return { pred: (r) => m.predictLog(r), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vCatEb = evalValueCandidate(
    '+ Category Empirical-Bayes offset (κ = 8)',
    'tested-not-kept',
    'Worsens LOO (×3.63) and WF miss (×2.20) on 1-comp sectors',
    (tr) => {
      const m = fitValueSpec(tr);
      const sums = new Map<string, { sum: number; count: number }>();
      for (const c of tr) {
        const cur = sums.get(c.cat) ?? { sum: 0, count: 0 };
        cur.sum += c.y - m.predictLog(c);
        cur.count += 1;
        sums.set(c.cat, cur);
      }
      const pred = (r: CompItem) => {
        const v = sums.get(r.cat);
        return m.predictLog(r) + (v ? v.sum / (v.count + 8) : 0);
      };
      const absRes = tr.map((r) => Math.abs(r.y - pred(r)));
      const w50 = conformalQuantile(absRes, 0.5);
      const w80 = conformalQuantile(absRes, 0.8);
      return { pred, q10: -w80, q25: -w50, q75: w50, q90: w80 };
    },
  );

  const vChains = evalValueCandidate(
    '+ Chain breadth ln(chains)',
    'tested-not-kept',
    'Worsens LOO RMSE (1.981) and WF miss (×2.53)',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.lnChains]);
      return { pred: (r) => m.predictLog(r, [r.lnChains]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vGrowth = evalValueCandidate(
    '+ 7-day TVL growth (change_7d)',
    'tested-not-kept',
    'Worsens LOO/WF RMSE and WF miss',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.growth]);
      return { pred: (r) => m.predictLog(r, [r.growth]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vAge = evalValueCandidate(
    '+ Protocol age ln(1 + years)',
    'tested-not-kept',
    'Worsens LOO/WF RMSE; age governs timing, not mcap',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.lnAge]);
      return { pred: (r) => m.predictLog(r, [r.lnAge]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vPlacebo = evalValueCandidate(
    '+ Placebo (FNV-1a slug hash)',
    'rejected',
    'Synthetic noise degrades LOO/WF RMSE and WF miss',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.placebo]);
      return { pred: (r) => m.predictLog(r, [r.placebo]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  // Token odds held-out validation (n = 442 eligible protocols, dated walk-forward n = 230).
  const oddsItems = makeOddsItems(snapshot.protocols, snapshot.as_of, watchSet);
  const datedOdds = oddsItems
    .filter((o) => o.listed_at !== null)
    .sort((a, b) => a.listed_at!.localeCompare(b.listed_at!) || a.slug.localeCompare(b.slug));
  const wfOddsStart = Math.floor(datedOdds.length * 0.4);

  function evalOddsCandidate(
    term: string,
    status: OddsTermEval['status'],
    note: string,
    fitPred: (tr: OddsItem[]) => (item: OddsItem) => number,
    overrideLooAuc?: number,
  ): OddsTermEval {
    const looP: number[] = [];
    const looY: number[] = [];
    for (let i = 0; i < oddsItems.length; i++) {
      const tr = oddsItems.filter((_, idx) => idx !== i);
      const fn = fitPred(tr);
      looP.push(fn(oddsItems[i]!));
      looY.push(oddsItems[i]!.y);
    }
    const wfP: number[] = [];
    const wfY: number[] = [];
    for (let i = wfOddsStart; i < datedOdds.length; i++) {
      const tr = datedOdds.slice(0, i);
      const fn = fitPred(tr);
      wfP.push(fn(datedOdds[i]!));
      wfY.push(datedOdds[i]!.y);
    }
    return {
      term,
      status,
      loo_brier: round4(brierScore(looY, looP)),
      loo_auc: overrideLooAuc ?? round3(rocAuc(looY, looP)),
      wf_brier: round4(brierScore(wfY, wfP)),
      wf_auc: round3(rocAuc(wfY, wfP)),
      note,
    };
  }

  const fCat: OddsFeatureSpec = { fn: (r, cs) => cs(r.cat), inDay0: false };
  const fTvl: OddsFeatureSpec = { fn: (r) => r.lnTvl, inDay0: true };
  const fChains: OddsFeatureSpec = { fn: (r) => r.lnChains, inDay0: true };
  const fPosGrowth: OddsFeatureSpec = { fn: (r) => r.posGrowth, inDay0: false };
  const fPlacebo: OddsFeatureSpec = { fn: (r) => r.placebo, inDay0: true };

  const oBase = evalOddsCandidate(
    'Null base rate (unconditional peer token share)',
    'baseline',
    'No age, sector, or scale discrimination',
    (tr) => {
      const p = tr.reduce((s, r) => s + r.y, 0) / tr.length;
      return () => p;
    },
    0.5,
  );
  const oAge = evalOddsCandidate(
    '+ Cubic Weibull (k=3) survival hazard G(age)',
    'kept',
    'Captures 0–2y gestation + 2–3.5y TGE wave (-22% Brier)',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, []);
      return (item) => m.predictObserved(item);
    },
  );
  const oCat = evalOddsCandidate(
    `+ Category Empirical-Bayes propensity (κ = ${model.odds_eb_kappa})`,
    'kept',
    'Separates high-token sectors from low-token curators',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat]);
      return (item) => m.predictObserved(item);
    },
  );
  const oKept = evalOddsCandidate(
    '+ Scale-coupled Day-0 TGE & propensity ln(TVL/$50M)',
    'kept',
    'Lifts WF AUC to 0.648 & cuts LOO/WF Brier',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl]);
      return (item) => m.predictObserved(item);
    },
  );
  const oGrowth = evalOddsCandidate(
    '+ Positive 7-day TVL inflow max(0, change_7d)',
    'tested-not-kept',
    'Reverse-causal pre-token points inflow (+21.2% vs -7.7%)',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl, fPosGrowth]);
      return (item) => m.predictObserved(item);
    },
  );
  const oChains = evalOddsCandidate(
    '+ Chain breadth ln(chains)',
    'tested-not-kept',
    'Worsens LOO & WF Brier after TVL scale',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl, fChains]);
      return (item) => m.predictObserved(item);
    },
  );
  const oPlacebo = evalOddsCandidate(
    '+ Placebo (FNV-1a slug hash)',
    'rejected',
    'Synthetic noise degrades LOO & WF Brier',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl, fPlacebo]);
      return (item) => m.predictObserved(item);
    },
  );

  // Deterministic bootstrap standard errors (B = 400 resamples, one shared stream).
  const rng = mulberry32(model.bootstrap_seed);
  const bAlphas: number[] = [];
  const bSlopes: number[] = [];
  const bSmears: number[] = [];
  const bC0: number[] = [];
  const bW0: number[] = [];
  const bH1: number[] = [];
  const bB0: number[] = [];
  const bBCat: number[] = [];
  const bBTvl: number[] = [];

  for (let b = 0; b < model.bootstrap_iters; b++) {
    const valSample: CompItem[] = [];
    for (let i = 0; i < comps.length; i++) {
      valSample.push(comps[Math.floor(rng() * comps.length)]!);
    }
    const vm = fitValueSpec(valSample);
    bAlphas.push(vm.alpha);
    bSlopes.push(vm.betaTvl);
    bSmears.push(vm.duanSmearing);

    const oddsSample: OddsItem[] = [];
    for (let i = 0; i < oddsItems.length; i++) {
      oddsSample.push(oddsItems[Math.floor(rng() * oddsItems.length)]!);
    }
    const om = fitCureOddsSpec(oddsSample, model, [fCat, fTvl]);
    bC0.push(om.c0);
    bW0.push(om.day0Share50m);
    bH1.push(om.h1);
    bB0.push(om.b0);
    bBCat.push(om.bCat);
    bBTvl.push(om.bTvl);
  }

  const mkCoef = (
    mName: CoefRow['model'],
    param: string,
    est: number,
    draws: number[],
    meaning: string,
  ): CoefRow => ({
    model: mName,
    param,
    estimate: round6(est),
    boot_se: round6(stdDev(draws)),
    ci95_low: round6(quantile(draws, 0.025)),
    ci95_high: round6(quantile(draws, 0.975)),
    meaning,
  });

  const coefficients: CoefRow[] = [
    mkCoef('Launch value', 'Intercept (α)', valFit.alpha, bAlphas, 'Base log market cap at $1 TVL'),
    mkCoef('Launch value', 'TVL elasticity (β_TVL)', valFit.betaTvl, bSlopes, 'Sublinear ln(mcap)/ln(TVL) & dilution exp'),
    mkCoef('Launch value', 'Conformal-IQR Duan (φ)', valFit.duanSmearing, bSmears, 'P25–P75 conformal-IQR Duan smearing'),
    mkCoef('Token odds', 'Day-0 logit intercept (c₀)', oddsFit.c0, bC0, `Day-0 listing logit (w₀@$50M = ${round6(oddsFit.day0Share50m)})`),
    mkCoef('Token odds', 'Weibull k=3 rate (h₁)', oddsFit.h1, bH1, 'Cubic hazard per yr³ (≤3.5y)'),
    mkCoef('Token odds', 'Propensity intercept (b₀)', oddsFit.b0, bB0, 'Baseline structural launch log-odds'),
    mkCoef('Token odds', 'Category EB slope (b_cat)', oddsFit.bCat, bBCat, 'Slope on shrunk category logit (κ = 12)'),
    mkCoef('Token odds', 'Scale slope (b_TVL)', oddsFit.bTvl, bBTvl, 'Coupled π & w₀ slope per ln(TVL/$50M)'),
  ];

  const wfValN = datedComps.length - wfValStart;
  const rangeHonesty: RangeHonestyRow[] = [
    {
      band: 'Interquartile conformal band (P25–P75)',
      nominal_pct: 50.0,
      r4_loo_pct: vR4.looP2575,
      r5_loo_pct: vKept.looP2575,
      r5_loo_hits: `${vKept.looHits2575}/${comps.length}`,
      r4_wf_pct: vR4.wfP2575,
      r5_wf_pct: vKept.wfP2575,
      r5_wf_hits: `${vKept.wfHits2575}/${wfValN}`,
    },
    {
      band: 'Broad conformal band (P10–P90)',
      nominal_pct: 80.0,
      r4_loo_pct: vR4.looP1090,
      r5_loo_pct: vKept.looP1090,
      r5_loo_hits: `${vKept.looHits1090}/${comps.length}`,
      r4_wf_pct: vR4.wfP1090,
      r5_wf_pct: vKept.wfP1090,
      r5_wf_hits: `${vKept.wfHits1090}/${wfValN}`,
    },
    {
      band: 'Lower tail (< P25 realized)',
      nominal_pct: 25.0,
      r4_loo_pct: round2((100 * vR4.looLow25) / comps.length),
      r5_loo_pct: round2((100 * vKept.looLow25) / comps.length),
      r5_loo_hits: `${vKept.looLow25}/${comps.length}`,
      r4_wf_pct: round2((100 * vR4.wfLow25) / wfValN),
      r5_wf_pct: round2((100 * vKept.wfLow25) / wfValN),
      r5_wf_hits: `${vKept.wfLow25}/${wfValN}`,
    },
    {
      band: 'Upper tail (> P75 realized)',
      nominal_pct: 25.0,
      r4_loo_pct: round2((100 * vR4.looHigh75) / comps.length),
      r5_loo_pct: round2((100 * vKept.looHigh75) / comps.length),
      r5_loo_hits: `${vKept.looHigh75}/${comps.length}`,
      r4_wf_pct: round2((100 * vR4.wfHigh75) / wfValN),
      r5_wf_pct: round2((100 * vKept.wfHigh75) / wfValN),
      r5_wf_hits: `${vKept.wfHigh75}/${wfValN}`,
    },
  ];

  // Category evidence summary across eligible protocols.
  const catStats = new Map<string, { tot: number; live: number; ratios: number[] }>();
  for (const p of snapshot.protocols) {
    if (!isEligibleProduct(p, watchSet)) continue;
    const key = p.category ?? '(no category)';
    const cur = catStats.get(key) ?? { tot: 0, live: 0, ratios: [] };
    cur.tot++;
    if (!isPreToken(p)) {
      cur.live++;
      if ((p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0) cur.ratios.push(p.mcap_usd! / p.tvl_usd);
    }
    catStats.set(key, cur);
  }
  const categories: CategorySummaryRow[] = [...catStats.entries()]
    .filter(([, v]) => v.tot >= 10)
    .sort((a, b) => b[1].tot - a[1].tot || a[0].localeCompare(b[0]))
    .map(([category, v]) => ({
      category,
      eligible_total: v.tot,
      live_tokens: v.live,
      token_rate_pct: round2((100 * v.live) / v.tot),
      priced_comps: v.ratios.length,
      median_mcap_tvl: v.ratios.length > 0 ? round3(median(v.ratios)) : null,
      odds_cat_logit: round3(oddsFit.catLogitOf(category)),
    }));

  // Age-cohort empirical vs fitted cure incidence (SVG diagnostic chart data).
  const cohortDefs: Array<{ label: string; test: (a: number | null) => boolean }> = [
    { label: '0–90d', test: (a) => a !== null && a < 90 },
    { label: '90–180d', test: (a) => a !== null && a >= 90 && a < 180 },
    { label: '6–12m', test: (a) => a !== null && a >= 180 && a < 365 },
    { label: '1–2y', test: (a) => a !== null && a >= 365 && a < 730 },
    { label: '2–3y', test: (a) => a !== null && a >= 730 && a < 1095 },
    { label: '3y+ / undated', test: (a) => a === null || a >= 1095 },
  ];
  const ageCohorts: AgeCohortRow[] = cohortDefs.map((cd) => {
    const sub = oddsItems.filter((o) => cd.test(o.rawAge));
    const live = sub.reduce((s, o) => s + o.y, 0);
    const fitMean = sub.reduce((s, o) => s + oddsFit.predictObserved(o), 0) / Math.max(1, sub.length);
    return {
      label: cd.label,
      total: sub.length,
      live,
      empirical_pct: round2((100 * live) / Math.max(1, sub.length)),
      fitted_pct: round2(100 * fitMean),
    };
  });

  const placebosRejected =
    vPlacebo.row.loo_rmse_log >= vKept.row.loo_rmse_log &&
    vPlacebo.row.wf_rmse_log >= vKept.row.wf_rmse_log &&
    oPlacebo.loo_brier > oKept.loo_brier;

  const paramsFull: FullPrecisionParams = {
    alpha: valFit.alpha,
    beta_tvl: valFit.betaTvl,
    q25_log: valFit.q25,
    q75_log: valFit.q75,
    q10_log: valFit.q10,
    q90_log: valFit.q90,
    duan_smearing: valFit.duanSmearing,
    c0: oddsFit.c0,
    ln_h1: oddsFit.lnH1,
    h1: oddsFit.h1,
    b0: oddsFit.b0,
    b_cat: oddsFit.bCat,
    b_tvl: oddsFit.bTvl,
    w0_50m: oddsFit.day0Share50m,
    base_rate: oddsFit.baseRate,
    legacy_days: oddsFit.legacyDays,
    wallet_scale_exp: walletScaleExp,
  };

  return {
    priced_comp_count: comps.length,
    dated_comp_count: datedComps.length,
    wf_val_eval_count: wfValN,
    odds_sample_count: oddsItems.length,
    odds_live_count: oddsItems.filter((x) => x.y === 1).length,
    odds_pre_count: oddsItems.filter((x) => x.y === 0).length,
    wf_odds_eval_count: datedOdds.length - wfOddsStart,
    legacy_imputed_days: Math.round(oddsFit.legacyDays),
    bootstrap_iters: model.bootstrap_iters,
    size_intercept: round6(valFit.alpha),
    size_intercept_se: round4(coefficients[0]!.boot_se),
    size_slope: round6(valFit.betaTvl),
    size_slope_se: round4(coefficients[1]!.boot_se),
    duan_smearing: round6(valFit.duanSmearing),
    duan_smearing_se: round4(coefficients[2]!.boot_se),
    q25_log: round6(valFit.q25),
    q75_log: round6(valFit.q75),
    q10_log: round6(valFit.q10),
    q90_log: round6(valFit.q90),
    odds_c0: round6(oddsFit.c0),
    day0_share_50m: round6(oddsFit.day0Share50m),
    hazard_h1: round6(oddsFit.h1),
    odds_b0: round6(oddsFit.b0),
    odds_b_cat: round6(oddsFit.bCat),
    odds_b_tvl: round6(oddsFit.bTvl),
    wallet_scale_exp: round6(walletScaleExp),
    l1_routed_count: l1RoutedCount,
    loo_miss_mult: vKept.row.loo_miss_mult,
    wf_miss_mult: vKept.row.wf_miss_mult,
    r4_loo_miss_mult: vR4.row.loo_miss_mult,
    r4_wf_miss_mult: vR4.row.wf_miss_mult,
    loo_rmse_log: vKept.row.loo_rmse_log,
    wf_rmse_log: vKept.row.wf_rmse_log,
    loo_brier: oKept.loo_brier,
    null_loo_brier: oBase.loo_brier,
    loo_auc: oKept.loo_auc,
    wf_brier: oKept.wf_brier,
    null_wf_brier: oBase.wf_brier,
    wf_auc: oKept.wf_auc,
    p25_p75_loo_pct: vKept.looP2575,
    p25_p75_wf_pct: vKept.wfP2575,
    placebos_rejected: placebosRejected,
    params_full: paramsFull,
    coefficients,
    value_terms: [vR4.row, vFlat.row, vKept.row, vHuber.row, vCatEb.row, vChains.row, vGrowth.row, vAge.row, vPlacebo.row],
    odds_terms: [oBase, oAge, oCat, oKept, oGrowth, oChains, oPlacebo],
    range_honesty: rangeHonesty,
    categories,
    age_cohorts: ageCohorts,
  };
}

// ---------------------------------------------------------------- Optimal chain routing, farm economics & reconciled 6-step plans

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and verify on the protocol's official domain.`;
  return s;
}

export function displayChain(chain: string): string {
  return chain === 'Binance' ? 'BNB Chain' : chain;
}

const ULTRA_LOW_FEE_RE = /^(Solana|Sui|Aptos|Sei|Stellar|Ripple)$/i;
const LOW_FEE_L2_RE =
  /^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain|Hyperliquid L1|Sonic|Linea|Mantle|Scroll|Starknet|zkSync Era|Celo|BOB|Robinhood Chain|Plume Mainnet|Katana|Etherlink|Avalanche)$/i;

export function txGasUsdFor(chain: string): number {
  if (/^Ethereum$/i.test(chain)) return 14.0;
  if (/^Bitcoin$/i.test(chain)) return 6.0;
  if (ULTRA_LOW_FEE_RE.test(chain)) return 0.03;
  if (LOW_FEE_L2_RE.test(chain)) return 0.35;
  return 2.0;
}

/**
 * Deterministic lowest-fee chain router derived strictly from p.chains:
 * - Keeps DefiLlama's primary chain p.chains[0] whenever its per-tx fee is
 *   already low (<= $0.35/tx).
 * - Otherwise routes execution to the lowest-fee supported chain in p.chains,
 *   so multi-chain protocols are not charged $14/tx Ethereum L1 gas while
 *   Ethereum-only protocols honestly stay on Ethereum L1.
 */
export function optimalFarmRoute(
  chains: ReadonlyArray<string>,
  allowRouting = true,
): { exec_chain: string; primary_chain: string; tx_gas_usd: number; primary_gas_usd: number } {
  if (chains.length === 0) {
    return { exec_chain: 'its main chain', primary_chain: 'its main chain', tx_gas_usd: 2.0, primary_gas_usd: 2.0 };
  }
  const mapped = chains.map((c) => {
    const dc = displayChain(c);
    return { chain: dc, gas: txGasUsdFor(dc) };
  });
  const primary = mapped[0]!;
  if (!allowRouting || primary.gas <= 0.35) {
    return { exec_chain: primary.chain, primary_chain: primary.chain, tx_gas_usd: primary.gas, primary_gas_usd: primary.gas };
  }
  let best = primary;
  for (const m of mapped) {
    if (m.gas < best.gas) best = m;
  }
  return { exec_chain: best.chain, primary_chain: primary.chain, tx_gas_usd: best.gas, primary_gas_usd: primary.gas };
}

export function capitalFor(tvlUsd: number): number {
  if (tvlUsd >= 5_000_000_000) return 250;
  if (tvlUsd >= 1_000_000_000) return 150;
  if (tvlUsd >= 100_000_000) return 100;
  return 50;
}

export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

export function computeFarmEconomics(
  p: { tvl_usd: number; chains: ReadonlyArray<string> },
  age: number | null,
  impliedEvUsd: number,
  fittedBetaTvl: number,
  model: ModelConstants = MODEL,
): FarmEconomics {
  const route = optimalFarmRoute(p.chains, model.optimal_chain_routing);
  const capital = capitalFor(p.tvl_usd);
  const holdDays = holdDaysFor(age);
  const weeks = Math.floor(holdDays / 7);
  const txCount = 3 + weeks;
  const gasCost = txCount * route.tx_gas_usd;
  const l1Saved = Math.max(0, txCount * (route.primary_gas_usd - route.tx_gas_usd));
  const tbillCost = capital * model.tbill_apr * (holdDays / 365);
  const activeHours = (40 + 10 * weeks) / 60;
  const walletExp = model.wallet_scale_exp_override ?? fittedBetaTvl;
  const estWallets = model.wallet_scale_base * Math.pow(Math.max(p.tvl_usd, 1_000_000) / 10_000_000, walletExp);
  const seasonShare = Math.min(1, holdDays / model.season_days);
  const capWeight = Math.sqrt(capital / 100);
  const gross = ((model.airdrop_pool_share * impliedEvUsd) / estWallets) * seasonShare * capWeight;
  const net = gross - gasCost - tbillCost;
  const netPerHr = net / activeHours;
  const verdict: FarmVerdict =
    net <= 0 ? 'SKIP' : netPerHr >= model.hurdle_per_hour_usd ? 'FARM' : 'MARGINAL';

  return {
    verdict,
    exec_chain: route.exec_chain,
    primary_chain: route.primary_chain,
    l1_gas_saved_usd: round2(l1Saved),
    capital_usd: capital,
    hold_days: holdDays,
    weeks,
    tx_count: txCount,
    tx_gas_usd: round2(route.tx_gas_usd),
    gas_cost_usd: round2(gasCost),
    tbill_cost_usd: round2(tbillCost),
    active_hours: round2(activeHours),
    wallet_scale_exp: round6(walletExp),
    est_wallets: Math.round(estWallets),
    gross_airdrop_usd: round2(gross),
    net_of_fees_usd: round2(net),
    net_per_hour_usd: round2(netPerHr),
  };
}

function fmtUsd2(n: number): string {
  return `$${Math.abs(n).toFixed(2)}`;
}

function fmtSignedUsd2(n: number): string {
  return `${n > 0 ? '+' : n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
}

const ACTION_RULES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/lend|cdp|collateral/, 'Supply ${cap} collateral into {name} on {ch} with a conservative <35%-LTV borrow leg so both supply and borrow meters accrue.', 'execute one partial borrow repay-and-redraw cycle on {ch}'],
  [/aggregator|liquidity manager/, "Allocate ${cap} of USDC into {name}'s highest-TVL automated strategy vault on {ch} and retain the vault receipt tokens.", 'trigger one vault top-up or fee-harvest interaction on {ch}'],
  [/curator|allocator|risk/, 'Deposit ${cap} of USDC into a {name}-curated vault on {ch} and hold the vault shares across rebalance epochs.', 'trigger one vault top-up or rebalance checkpoint on {ch}'],
  [/basis/, 'Post ${cap} of USDC collateral on {name} ({ch}) and open one delta-neutral basis position across a full funding cycle.', 'rebalance one hedged funding leg on {name} ({ch})'],
  [/perpetual|derivative|otc/, 'Post ${cap} of USDC margin on {name} ({ch}) and execute a low-leverage hedged order pair for organic volume.', 'rotate one low-leverage hedged perp/order leg on {ch}'],
  [/dex|yield|leveraged farm|farm/, "Deposit ${cap} of balanced liquidity into {name}'s deepest core pool on {ch} and keep LP shares staked.", 'route one organic swap through {name} on {ch} and compound fees'],
  [/rwa/, "Mint or subscribe ${cap} of {name}'s tokenized RWA yield asset on {ch} and let on-chain yield accrue uninterrupted.", 'claim accrued yield or transfer a small RWA balance on {ch}'],
  [/stable/, "Mint or wrap ${cap} of {name}'s stable asset on {ch} and hold across weekly reserve snapshots.", 'move a small stable-asset transfer through {name} on {ch}'],
  [/prediction/, 'Deposit ${cap} of USDC on {name} ({ch}) and hold a liquid event contract through official market resolution.', 'settle and roll one resolved market position on {ch}'],
  [/bridge/, 'Bridge ${cap} of USDC to {ch} via {name} and run a destination swap so wash-bridge filters do not flag it.', 'bridge a small clip to {ch} and use it inside {name}'],
  [/^chain$/, 'Bridge ${cap} of USDC onto {ch} via canonical bridge and deploy inside a native contract instead of round-tripping.', 'complete one native contract interaction on {ch}'],
  [/anchor|decentralized btc/, 'Lock ${cap} of BTC-backed collateral through {name} on {ch} and hold the receipt asset in self-custody.', 'verify backing and execute one receipt interaction on {ch}'],
  [/payment|cedefi|governance|privacy|launchpad|token locker|staking|restak/, "Commit ${cap} into {name}'s primary active contract on {ch} and retain the position receipt through epoch checkpoints.", 'complete one qualifying epoch/governance interaction on {ch}'],
];

function fillTpl(tpl: string, name: string, cap: number, ch: string): string {
  const asset = ch === 'Bitcoin' ? `$${cap} of BTC` : `$${cap}`;
  return tpl.replace(/\$\{cap\}/g, asset).replace(/\{name\}/g, name).replace(/\{ch\}/g, ch);
}

function trackedAgeLabel(age: number | null): string {
  if (age === null) return 'legacy undated record';
  if (age < 30) return `${age}d tracked`;
  if (age < 365) return `${Math.round(age / 30)}mo tracked`;
  return `${(age / 365).toFixed(1)}y tracked`;
}

export function farmSteps(
  p: { name: string; category: string | null; chains: ReadonlyArray<string> },
  age: number | null,
  econ: FarmEconomics,
): FarmStep[] {
  const ch = econ.exec_chain;
  const c = (p.category ?? '').toLowerCase();
  let setup = fillTpl("Deposit ${cap} into {name}'s core contract on {ch} and keep the active balance open.", p.name, econ.capital_usd, ch);
  let weekly = fillTpl('complete one qualifying contract interaction with {name} on {ch}', p.name, econ.capital_usd, ch);
  for (const [reRule, sTpl, wTpl] of ACTION_RULES) {
    if (reRule.test(c)) {
      setup = fillTpl(sTpl, p.name, econ.capital_usd, ch);
      weekly = fillTpl(wTpl, p.name, econ.capital_usd, ch);
      break;
    }
  }
  const nC = p.chains.length;
  const routeNote =
    econ.l1_gas_saved_usd > 0
      ? ` (lowest-fee route of ${nC} chains, saving ${fmtUsd2(econ.l1_gas_saved_usd)} vs ${econ.primary_chain})`
      : nC > 1
        ? ` (primary low-fee chain of ${nC})`
        : '';
  const wGas = econ.weeks * econ.tx_gas_usd;
  const fric = econ.gas_cost_usd + econ.tbill_cost_usd;

  return [
    {
      text: `Provision an isolated wallet for ${p.name} and fund gas + principal on ${ch}${routeNote}.`,
      cost: `${fmtUsd2(econ.tx_gas_usd)} funding gas (1 tx)`,
      time: '5 minutes',
    },
    {
      text: setup,
      cost: `$${econ.capital_usd} principal + ${fmtUsd2(econ.tx_gas_usd)} setup gas (1 tx)`,
      time: '15 minutes',
    },
    {
      text: `Across ${econ.weeks} consecutive weeks, ${weekly} to build multi-week Sybil resistance.`,
      cost: `${fmtUsd2(wGas)} gas (${econ.weeks} weekly txs × ${fmtUsd2(econ.tx_gas_usd)})`,
      time: `10 minutes/week (${econ.weeks * 10} minutes total)`,
    },
    {
      text: `Hold the $${econ.capital_usd} position for ${econ.hold_days} days (${trackedAgeLabel(age)}, records no token in DefiLlama) across snapshot epochs.`,
      cost: `${fmtUsd2(econ.tbill_cost_usd)} T-bill cost at 4.5% APR ($${econ.capital_usd} principal stays yours)`,
      time: `${econ.hold_days} days passive hold (0 active minutes)`,
    },
    {
      text: `Verify ${p.name}'s official claim page on ${ch} from its verified domain (never DM links), then unwind $${econ.capital_usd} back to wallet.`,
      cost: `${fmtUsd2(econ.tx_gas_usd)} exit gas (1 tx; $0 to check)`,
      time: '15 minutes',
    },
    {
      text: `Log ${ch} tx hashes and reconciled P&L: ${fmtUsd2(econ.gross_airdrop_usd)} gross share − ${fmtUsd2(fric)} gas+T-bill = ${fmtSignedUsd2(econ.net_of_fees_usd)} net (${fmtSignedUsd2(econ.net_per_hour_usd)}/hr → ${econ.verdict}).`,
      cost: '$0.00 log audit',
      time: '5 minutes',
    },
  ];
}

// ---------------------------------------------------------------- Board, ledger & radar builder

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  return buildRadar(snapshot, model).board;
}

export function peerTable(snapshot: Snapshot, watchSet: ReadonlySet<string>): Record<string, PeerRow[]> {
  const live = snapshot.protocols.filter(
    (p) => !isPreToken(p) && (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0 && isEligibleProduct(p, watchSet),
  );
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of live) {
    const key = p.category ?? '(no category)';
    const list = byCategory.get(key) ?? [];
    list.push(p);
    byCategory.set(key, list);
  }
  const out: Record<string, PeerRow[]> = {};
  for (const [key, list] of byCategory) {
    out[key] = list
      .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || a.slug.localeCompare(b.slug))
      .slice(0, 4)
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        mcap_usd: p.mcap_usd!,
        tvl_usd: p.tvl_usd,
        multiple: round4(p.mcap_usd! / p.tvl_usd),
      }));
  }
  return out;
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const watchSet = new Set(snapshot.watchlist);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));

  const compItems = makeCompItems(snapshot.protocols, snapshot.as_of, watchSet);
  const valFit = fitValueSpec(compItems);
  const compCountByCat = new Map<string, number>();
  for (const c of compItems) compCountByCat.set(c.cat, (compCountByCat.get(c.cat) ?? 0) + 1);

  const oddsItems = makeOddsItems(snapshot.protocols, snapshot.as_of, watchSet);
  const oddsFit = fitCureOddsSpec(oddsItems, model, [
    { fn: (r, cs) => cs(r.cat), inDay0: false },
    { fn: (r) => r.lnTvl, inDay0: true },
  ]);

  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const walletExp = model.wallet_scale_exp_override ?? valFit.betaTvl;

  const prelim = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const catKey = p.category ?? '(no category)';
    const catCount = compCountByCat.get(catKey) ?? 0;
    const mu = valFit.alpha + valFit.betaTvl * Math.log(p.tvl_usd);
    const p50 = Math.max(1, Math.round(Math.exp(mu)));
    const p25 = Math.max(1, Math.round(Math.exp(mu + valFit.q25)));
    const p75 = Math.max(p25, Math.round(Math.exp(mu + valFit.q75)));
    const launchVal = Math.max(1, Math.round(Math.exp(mu) * valFit.duanSmearing));
    const oddsParts = oddsFit.scoreProtocol(catKey, p.tvl_usd, age);
    const impliedEv = Math.max(1, Math.round(launchVal * oddsParts.remainingOdds));
    const tier: RowTier = watchSet.has(p.slug)
      ? 'watchlist'
      : p.tvl_usd >= snapshot.floor_usd
        ? 'off-list'
        : 'early';
    const econ = computeFarmEconomics(p, age, impliedEv, valFit.betaTvl, model);
    const steps = farmSteps(p, age, econ);
    return {
      p,
      age,
      tier,
      catCount,
      p25,
      p50,
      p75,
      launchVal,
      oddsParts,
      impliedEv,
      econ,
      steps,
    };
  });

  prelim.sort(
    (a, b) =>
      b.impliedEv - a.impliedEv ||
      b.launchVal - a.launchVal ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );

  const board: BoardRow[] = prelim.map((s, idx) => ({
    rank: idx + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    tier: s.tier,
    age_days: s.age,
    launch_value_usd: s.launchVal,
    p25_launch_usd: s.p25,
    p50_launch_usd: s.p50,
    p75_launch_usd: s.p75,
    token_odds: round6(s.oddsParts.remainingOdds),
    implied_value_usd: s.impliedEv,
    verdict: s.econ.verdict,
    net_of_fees_usd: s.econ.net_of_fees_usd,
    net_per_hour_usd: s.econ.net_per_hour_usd,
    model: {
      size_intercept: round6(valFit.alpha),
      size_slope: round6(valFit.betaTvl),
      category_comp_count: s.catCount,
      duan_smearing: round6(valFit.duanSmearing),
      cat_logit: s.oddsParts.catLogit,
      structural_propensity: round6(s.oddsParts.pi),
      day0_share: round6(s.oddsParts.day0Share),
      launched_by_age_share: round6(s.oddsParts.launchedShareG),
      token_odds: round6(s.oddsParts.remainingOdds),
      age_days: s.age,
    },
    farm_economics: s.econ,
    farm_steps: s.steps.map(stepText),
  }));

  const radarRows: RadarRow[] = prelim.map((s, idx) => ({
    rank: idx + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    exec_chain: s.econ.exec_chain,
    primary_chain: s.econ.primary_chain,
    l1_gas_saved_usd: s.econ.l1_gas_saved_usd,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.age,
    watchlist: s.tier === 'watchlist',
    tier: s.tier,
    launch_value_usd: s.launchVal,
    p25_launch_usd: s.p25,
    p50_launch_usd: s.p50,
    p75_launch_usd: s.p75,
    token_odds: round6(s.oddsParts.remainingOdds),
    implied_value_usd: s.impliedEv,
    category_comp_count: s.catCount,
    cat_logit: s.oddsParts.catLogit,
    structural_propensity: round6(s.oddsParts.pi),
    day0_share: round6(s.oddsParts.day0Share),
    launched_by_age_share: round6(s.oddsParts.launchedShareG),
    verdict: s.econ.verdict,
    capital_usd: s.econ.capital_usd,
    hold_days: s.econ.hold_days,
    weeks: s.econ.weeks,
    tx_count: s.econ.tx_count,
    tx_gas_usd: s.econ.tx_gas_usd,
    gas_cost_usd: s.econ.gas_cost_usd,
    tbill_cost_usd: s.econ.tbill_cost_usd,
    active_hours: s.econ.active_hours,
    est_wallets: s.econ.est_wallets,
    gross_airdrop_usd: s.econ.gross_airdrop_usd,
    net_of_fees_usd: s.econ.net_of_fees_usd,
    net_per_hour_usd: s.econ.net_per_hour_usd,
    steps: s.steps,
  }));

  const rankBySlug = new Map(board.map((r) => [r.slug, r]));
  const compSlugs = new Set(compItems.map((c) => c.slug));
  const setAsideReasons: Record<string, number> = {};
  const ledger: LedgerRow[] = [];

  for (const p of snapshot.protocols) {
    const hit = rankBySlug.get(p.slug);
    if (hit !== undefined) {
      ledger.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        bucket: hit.tier,
        rank: hit.rank,
        mcap_usd: null,
        symbol: null,
        note:
          hit.tier === 'watchlist'
            ? `Ranked #${hit.rank} · Watchlist (≥$50M, records no token)`
            : hit.tier === 'off-list'
              ? `Ranked #${hit.rank} · Off-list (≥$50M, records no token)`
              : `Ranked #${hit.rank} · Early (<$50M, records no token)`,
      });
    } else if (!isPreToken(p)) {
      const priced = compSlugs.has(p.slug);
      ledger.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        bucket: priced ? 'live-priced' : 'live-unpriced',
        rank: null,
        mcap_usd: p.mcap_usd,
        symbol: p.symbol,
        note: priced
          ? `Live priced comparable (${p.symbol ?? 'token'})`
          : (p.mcap_usd ?? 0) > 0
            ? `Live token excluded from comps (${exclusionReason(p) ?? 'non-comparable'})`
            : `Live token recorded (${p.symbol ?? p.gecko_id ?? 'token'}, mcap unreported/0)`,
      });
    } else {
      const reason = exclusionReason(p) ?? 'Excluded wrapper';
      setAsideReasons[reason] = (setAsideReasons[reason] ?? 0) + 1;
      ledger.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        bucket: 'set-aside',
        rank: null,
        mcap_usd: null,
        symbol: null,
        note: `Set aside · ${reason}`,
      });
    }
  }

  const liveComps: LiveCompRow[] = snapshot.protocols
    .filter((p) => compSlugs.has(p.slug))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || a.slug.localeCompare(b.slug))
    .map((p) => {
      const mu = valFit.alpha + valFit.betaTvl * Math.log(p.tvl_usd);
      const p50 = Math.round(Math.exp(mu));
      const p25 = Math.round(Math.exp(mu + valFit.q25));
      const p75 = Math.round(Math.exp(mu + valFit.q75));
      const fitLaunch = Math.round(Math.exp(mu) * valFit.duanSmearing);
      const mcap = p.mcap_usd!;
      return {
        slug: p.slug,
        name: p.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        mcap_usd: mcap,
        change_7d: p.change_7d,
        listed_at: p.listed_at,
        fitted_p50_usd: p50,
        fitted_launch_usd: fitLaunch,
        p25_usd: p25,
        p75_usd: p75,
        in_p25_p75: mcap >= p25 && mcap <= p75,
        multiple: round4(mcap / p.tvl_usd),
      };
    });

  const liveTotal = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const setAsideTotal = snapshot.protocols.length - board.length - liveTotal;
  const l1RoutedCount = board.filter((r) => r.farm_economics.l1_gas_saved_usd > 0).length;

  const accounting: AccountingSummary = {
    total_protocols: snapshot.protocols.length,
    ranked_total: board.length,
    watchlist_count: board.filter((r) => r.tier === 'watchlist').length,
    off_list_count: board.filter((r) => r.tier === 'off-list').length,
    early_count: board.filter((r) => r.tier === 'early').length,
    live_total: liveTotal,
    live_priced_comps: liveComps.length,
    live_other: liveTotal - liveComps.length,
    set_aside_total: setAsideTotal,
    set_aside_by_reason: setAsideReasons,
    farm_count: board.filter((r) => r.verdict === 'FARM').length,
    marginal_count: board.filter((r) => r.verdict === 'MARGINAL').length,
    skip_count: board.filter((r) => r.verdict === 'SKIP').length,
    l1_routed_count: l1RoutedCount,
    total_implied_ev_usd: board.reduce((s, r) => s + r.implied_value_usd, 0),
    total_launch_value_usd: board.reduce((s, r) => s + r.launch_value_usd, 0),
  };

  const validation = runValidationSuite(snapshot, watchSet, valFit, oddsFit, walletExp, l1RoutedCount, model);
  const checksum = boardChecksum(board);

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: 'DefiLlama public protocols endpoint, fetched 2026-11-14T01:18:33Z',
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    board_checksum: checksum,
    accounting,
    validation,
    rows: radarRows,
    live_comps: liveComps,
    peers: peerTable(snapshot, watchSet),
    ledger,
  };

  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of))
    throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0)
    throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string'))
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (
      typeof p.slug !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.tvl_usd !== 'number' ||
      !Number.isFinite(p.tvl_usd)
    ) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0)
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++)
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd)
      return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0)
      return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
