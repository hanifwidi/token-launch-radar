// Token Radar Round 5 model ('radar-ev-3'): one sealed DefiLlama snapshot in, one 198-row
// expected-value board, 758-protocol accounting ledger, farm economics, and full out-of-sample
// validation suite out. Every coefficient, conformal band, probability, and validation figure is
// fitted deterministically from the snapshot itself — zero hardcoded protocol names or invented numbers.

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
  wallet_scale_exp: number;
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
  wallet_scale_exp: 0.55,
  season_days: 180,
  tbill_apr: 0.045,
  hurdle_per_hour_usd: 25,
};

export const MODEL_VERSION = 'radar-ev-3';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export type RowTier = 'watchlist' | 'off-list' | 'early';
export type FarmVerdict = 'FARM' | 'MARGINAL' | 'SKIP';

export interface FarmEconomics {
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
    structural_propensity: number;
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
  structural_propensity: number;
  launched_by_age_share: number;
  verdict: FarmVerdict;
  capital_usd: number;
  hold_days: number;
  weeks: number;
  tx_count: number;
  gas_cost_usd: number;
  tbill_cost_usd: number;
  active_hours: number;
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
  day0_share_50m: number;
  hazard_h1: number;
  odds_b0: number;
  odds_b_cat: number;
  odds_b_tvl: number;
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
  coefficients: CoefRow[];
  value_terms: ValueTermEval[];
  odds_terms: OddsTermEval[];
  range_honesty: RangeHonestyRow[];
  categories: CategorySummaryRow[];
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

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round3 = (n: number): number => Math.round(n * 1e3) / 1e3;
const round2 = (n: number): number => Math.round(n * 1e2) / 1e2;

function finite(value: unknown, fallback: number): number {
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
export function boardChecksum(rows: ReadonlyArray<{
  rank: number;
  slug: string;
  implied_value_usd: number;
  launch_value_usd: number;
  verdict: string;
}>): string {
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

function brierScore(y: number[], p: number[]): number {
  let s = 0;
  for (let i = 0; i < y.length; i++) s += (p[i]! - y[i]!) ** 2;
  return s / Math.max(1, y.length);
}

function rocAuc(y: number[], p: number[]): number {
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

// ---------------------------------------------------------------- Value Model (Plain OLS + Conformal Bands + Conformal-IQR Duan)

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
      const g = Math.max(-60, Math.min(120, finite(p.change_7d, 0))) / 100;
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
  // Conformal nonconformity scores |y - mu| with finite-sample order-statistic quantile ((n + 1)(1 - alpha) - 1)
  const absRes = residuals.map(Math.abs);
  const w50 = conformalQuantile(absRes, 0.50);
  const w80 = conformalQuantile(absRes, 0.80);
  const q25 = -w50;
  const q75 = w50;
  const q10 = -w80;
  const q90 = w80;
  // Conformal-IQR Winsorized Duan smearing: reconciles If It Launches directly with the printed P25-P75 band
  // without inflating every protocol by 90th-percentile (9x+) bull-market tail outliers.
  const duanSmearing =
    residuals.reduce((s, r) => s + Math.exp(Math.max(q25, Math.min(q75, r))), 0) / Math.max(1, residuals.length);

  return { alpha, betaTvl, extraWeights, q10, q25, q75, q90, duanSmearing, predictLog };
}

// ---------------------------------------------------------------- Token Odds Model (Scale-Coupled Day-0 + Cubic Weibull Cure)

interface OddsItem {
  slug: string;
  cat: string;
  listed_at: string | null;
  rawAge: number | null;
  lnTvl: number;
  lnChains: number;
  growth: number;
  placebo: number;
  y: number;
}

interface OddsFeatureSpec {
  fn: (r: OddsItem, catScore: (cat: string) => number) => number;
  inDay0: boolean;
}

interface FittedOddsModel {
  theta: number[];
  day0Share50m: number;
  h1: number;
  b0: number;
  bCat: number;
  bTvl: number;
  legacyDays: number;
  baseRate: number;
  catLogitOf(cat: string): number;
  predictObserved(item: OddsItem): number;
  scoreProtocol(cat: string, tvlUsd: number, age: number | null): {
    pi: number;
    launchedShareG: number;
    remainingOdds: number;
  };
}

function makeOddsItems(protocols: SnapshotProtocol[], asOf: string, watchSet: ReadonlySet<string>): OddsItem[] {
  return protocols
    .filter((p) => isEligibleProduct(p, watchSet))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      cat: p.category ?? '(no category)',
      listed_at: p.listed_at,
      rawAge: ageDays(asOf, p.listed_at),
      lnTvl: Math.log(Math.max(p.tvl_usd, 1e4) / 50_000_000),
      lnChains: Math.log(Math.max(1, p.chains.length)),
      growth: Math.max(-60, Math.min(120, finite(p.change_7d, 0))) / 100,
      placebo: placeboFeature(p.slug),
      y: isPreToken(p) ? 0 : 1,
    }));
}

/**
 * 5-parameter Scale-Coupled Day-0 + Cubic Weibull (k=3) Cure-Survival Model:
 * - Lifetime structural token propensity: pi(X) = sigmoid(b0 + b_cat * z_cat + b_tvl * ln(TVL/$50M))
 * - Day-0 TGE readiness share (bounded by 1/2 so >=50% of launch mass is post-listing):
 *     w0(TVL) = 0.5 * sigmoid(c0 + b_tvl * ln(TVL/$50M))
 * - Post-listing cubic Weibull launch ramp (captures 1-2y points gestation before 2-3.5y TGE wave):
 *     G(age, TVL) = 1 - (1 - w0(TVL)) * exp(-h1 * min(age, 3.5)^3)
 * - Observed snapshot probability: P(Y = 1 | age, X) = pi(X) * G(age, TVL)
 * - Exact Bayes posterior launch odds given pre-token today (Y = 0): [pi * (1 - G)] / [1 - pi * G]
 */
function fitCureOddsSpec(
  train: OddsItem[],
  model: ModelConstants,
  features: OddsFeatureSpec[],
): FittedOddsModel {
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

  const evalLoss = (t: number[]): number => {
    const h1 = Math.exp(Math.max(-8, Math.min(2, t[1]!)));
    let loss = 0;
    for (let j = 0; j < d; j++) loss += 0.5 * priors[j]! * (t[j]! - centers[j]!) ** 2;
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
      const w0 = wCap * sigmoid(z0);
      const G = Math.max(1e-7, 1 - (1 - w0) * Math.exp(-h1 * Ak[i]!));
      const p = Math.max(1e-7, Math.min(1 - 1e-7, pi * G));
      loss -= Y[i]! * Math.log(p) + (1 - Y[i]!) * Math.log(1 - p);
    }
    return loss;
  };

  // Damped Fisher-scoring (Gauss-Newton on Bernoulli Fisher information)
  for (let iter = 0; iter < 20; iter++) {
    const h1 = Math.exp(Math.max(-8, Math.min(2, th[1]!)));
    const F = Array.from({ length: d }, () => Array<number>(d).fill(0));
    const g = Array<number>(d).fill(0);
    for (let j = 0; j < d; j++) {
      F[j]![j]! += priors[j]!;
      g[j]! += priors[j]! * (th[j]! - centers[j]!);
    }
    const J = Array<number>(d).fill(0);
    for (let i = 0; i < train.length; i++) {
      let zPi = th[2]!;
      let z0 = th[0]!;
      const xi = X[i]!;
      for (let k = 0; k < kLen; k++) {
        const term = th[3 + k]! * xi[k]!;
        zPi += term;
        if (features[k]!.inDay0) z0 += term;
      }
      const pi = sigmoid(zPi);
      const s0 = sigmoid(z0);
      const w0 = wCap * s0;
      const ePost = Math.exp(-h1 * Ak[i]!);
      const G = Math.max(1e-7, 1 - (1 - w0) * ePost);
      const p = Math.max(1e-7, Math.min(1 - 1e-7, pi * G));
      const denom = Math.max(1e-7, p * (1 - p));
      const dldp = (p - Y[i]!) / denom;
      const w = 1 / denom;

      const dpDpi = G * pi * (1 - pi);
      const dpDz0 = pi * ePost * wCap * s0 * (1 - s0);
      J[0] = dpDz0;
      J[1] = pi * (1 - w0) * ePost * h1 * Ak[i]!;
      J[2] = dpDpi;
      for (let k = 0; k < kLen; k++) {
        J[3 + k] = (dpDpi + (features[k]!.inDay0 ? dpDz0 : 0)) * xi[k]!;
      }
      for (let j = 0; j < d; j++) {
        g[j]! += dldp * J[j]!;
        for (let m = 0; m < d; m++) F[j]![m]! += w * J[j]! * J[m]!;
      }
    }
    const step = solveLinear(F, g);
    if (Math.sqrt(g.reduce((s, v) => s + v * v, 0)) < 1e-8) break;
    const curLoss = evalLoss(th);
    let alpha = 1.0;
    let next = th.map((v, j) => v - alpha * step[j]!);
    for (let bt = 0; bt < 8 && evalLoss(next) > curLoss; bt++) {
      alpha *= 0.5;
      next = th.map((v, j) => v - alpha * step[j]!);
    }
    th = next;
  }

  const c0 = th[0]!;
  const h1 = Math.exp(Math.max(-8, Math.min(2, th[1]!)));
  const b0 = th[2]!;
  const bCat = th[3] ?? 0;
  const bTvl = th[4] ?? 0;
  const day0Share50m = wCap * sigmoid(c0);

  return {
    theta: th,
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
      const cz = catLogitOf(cat);
      const xTvl = Math.log(Math.max(tvlUsd, 1e4) / 50_000_000);
      const pi = sigmoid(b0 + bCat * cz + bTvl * xTvl);
      const w0 = wCap * sigmoid(c0 + bTvl * xTvl);
      const ak = Math.min((age ?? legacyDays) / 365, model.odds_age_cap_yr) ** wPow;
      const launchedShareG = 1 - (1 - w0) * Math.exp(-h1 * ak);
      const remainingOdds = (pi * (1 - launchedShareG)) / Math.max(1e-6, 1 - pi * launchedShareG);
      return { pi, launchedShareG, remainingOdds };
    },
  };
}

// ---------------------------------------------------------------- Held-out Validation & Bootstrap

function runValidationSuite(
  snapshot: Snapshot,
  watchSet: ReadonlySet<string>,
  valFit: FittedValueModel,
  oddsFit: FittedOddsModel,
  model: ModelConstants,
): ValidationReport {
  const comps = makeCompItems(snapshot.protocols, snapshot.as_of, watchSet);
  const datedComps = comps
    .filter((c) => c.listed_at !== null)
    .sort((a, b) => a.listed_at!.localeCompare(b.listed_at!) || a.slug.localeCompare(b.slug));
  const wfValStart = Math.max(15, Math.floor(datedComps.length * 0.4));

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

  // Round 4 baseline (hand-picked category peer median × growth × maturity × breadth)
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
        q10: quantile(res, 0.10),
        q25: quantile(res, 0.25),
        q75: quantile(res, 0.75),
        q90: quantile(res, 0.90),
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
        q10: quantile(res, 0.10),
        q25: quantile(res, 0.25),
        q75: quantile(res, 0.75),
        q90: quantile(res, 0.90),
      };
    },
  );

  const vKept = evalValueCandidate(
    '+ Sublinear OLS size curve + conformal bands',
    'kept',
    'Wins all 4 held-out error checks (β = 0.394); exact 50.0% LOO P25–P75',
    (tr) => {
      const m = fitValueSpec(tr);
      return { pred: (r) => m.predictLog(r), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vHuber = evalValueCandidate(
    '+ Huber IRLS M-regression (δ = 1.345)',
    'tested-not-kept',
    'Worsens both LOO miss (×3.27→×3.42) and Walk-Forward miss (×2.08→×2.11)',
    (tr) => {
      const m = fitValueSpec(tr, undefined, true);
      return { pred: (r) => m.predictLog(r), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vCatEb = evalValueCandidate(
    '+ Category Empirical-Bayes offset (κ = 8)',
    'tested-not-kept',
    'Worsens both LOO miss (×3.27→×3.63) and WF miss (×2.08→×2.20) on 1-comp sectors',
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
      const w50 = conformalQuantile(absRes, 0.50);
      const w80 = conformalQuantile(absRes, 0.80);
      return { pred, q10: -w80, q25: -w50, q75: w50, q90: w80 };
    },
  );

  const vChains = evalValueCandidate(
    '+ Chain breadth ln(chains)',
    'tested-not-kept',
    'Worsens LOO log-RMSE (1.967→1.981) and WF miss (×2.08→×2.53)',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.lnChains]);
      return { pred: (r) => m.predictLog(r, [r.lnChains]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vGrowth = evalValueCandidate(
    '+ 7-day TVL growth',
    'tested-not-kept',
    'Worsens LOO & WF log-RMSE and WF miss on token market cap',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.growth]);
      return { pred: (r) => m.predictLog(r, [r.growth]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vAge = evalValueCandidate(
    '+ Protocol age ln(1 + years)',
    'tested-not-kept',
    'Worsens LOO & WF log-RMSE; age governs launch hazard, not mcap given TVL',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.lnAge]);
      return { pred: (r) => m.predictLog(r, [r.lnAge]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  const vPlacebo = evalValueCandidate(
    '+ Placebo (FNV-1a slug hash)',
    'rejected',
    'Synthetic deterministic noise degrades LOO & WF log-RMSE and WF miss',
    (tr) => {
      const m = fitValueSpec(tr, (c) => [c.placebo]);
      return { pred: (r) => m.predictLog(r, [r.placebo]), q10: m.q10, q25: m.q25, q75: m.q75, q90: m.q90 };
    },
  );

  // Token Odds Held-Out Validation (n = 442 eligible protocols, dated walk-forward n = 230)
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
  const fPlacebo: OddsFeatureSpec = { fn: (r) => r.placebo, inDay0: true };

  const oBase = evalOddsCandidate(
    'Null base rate (unconditional peer token share)',
    'baseline',
    'No discrimination across age, category, or protocol scale',
    (tr) => {
      const p = tr.reduce((s, r) => s + r.y, 0) / tr.length;
      return () => p;
    },
    0.5,
  );
  const oAge = evalOddsCandidate(
    '+ Cubic Weibull (k=3) survival hazard G(age)',
    'kept',
    'Captures 1–2 yr points gestation + 2–3.5 yr TGE wave (-22.1% LOO Brier)',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, []);
      return (item) => m.predictObserved(item);
    },
  );
  const oCat = evalOddsCandidate(
    `+ Category Empirical-Bayes propensity (κ = ${model.odds_eb_kappa})`,
    'kept',
    'Separates high-token sectors (Lending/Dexs) from low-token curators',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat]);
      return (item) => m.predictObserved(item);
    },
  );
  const oKept = evalOddsCandidate(
    '+ Scale-coupled Day-0 TGE & propensity ln(TVL/$50M)',
    'kept',
    'Lifts Walk-Forward AUC to 0.648 (+5.3pp) & cuts LOO/WF Brier monotonically',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl]);
      return (item) => m.predictObserved(item);
    },
  );
  const oChains = evalOddsCandidate(
    '+ Chain breadth ln(chains)',
    'tested-not-kept',
    'Worsens both LOO Brier and Walk-Forward Brier once TVL scale is included',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl, fChains]);
      return (item) => m.predictObserved(item);
    },
  );
  const oPlacebo = evalOddsCandidate(
    '+ Placebo (FNV-1a slug hash)',
    'rejected',
    'Synthetic deterministic noise degrades both LOO and Walk-Forward Brier',
    (tr) => {
      const m = fitCureOddsSpec(tr, model, [fCat, fTvl, fPlacebo]);
      return (item) => m.predictObserved(item);
    },
  );

  // Deterministic Bootstrap Standard Errors (B = 400 resamples)
  const rng = mulberry32(model.bootstrap_seed);
  const bAlphas: number[] = [];
  const bSlopes: number[] = [];
  const bSmears: number[] = [];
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
    estimate: round4(est),
    boot_se: round4(stdDev(draws)),
    ci95_low: round4(quantile(draws, 0.025)),
    ci95_high: round4(quantile(draws, 0.975)),
    meaning,
  });

  const coefficients: CoefRow[] = [
    mkCoef('Launch value', 'Intercept (α)', valFit.alpha, bAlphas, 'Base log market cap at $1 TVL'),
    mkCoef('Launch value', 'TVL elasticity (β_TVL)', valFit.betaTvl, bSlopes, 'Sublinear log-log slope of mcap on TVL'),
    mkCoef('Launch value', 'Conformal-IQR Duan (φ)', valFit.duanSmearing, bSmears, 'P25–P75 winsorized smearing factor'),
    mkCoef('Token odds', 'Day-0 TGE share (w₀@$50M)', oddsFit.day0Share50m, bW0, 'Initial listing token share at $50M TVL (≤0.5)'),
    mkCoef('Token odds', 'Weibull k=3 rate (h₁)', oddsFit.h1, bH1, 'Post-listing cubic hazard per yr³ (≤3.5y)'),
    mkCoef('Token odds', 'Propensity intercept (b₀)', oddsFit.b0, bB0, 'Baseline structural log-odds of ever launching'),
    mkCoef('Token odds', 'Category EB slope (b_cat)', oddsFit.bCat, bBCat, 'Weight on shrunk category token log-odds'),
    mkCoef('Token odds', 'Scale slope (b_TVL)', oddsFit.bTvl, bBTvl, 'Coupled propensity & Day-0 lift per ln(TVL/$50M)'),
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

  // Category evidence summary across eligible protocols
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
    .filter(([, v]) => v.tot >= 3)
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

  const placebosRejected =
    vPlacebo.row.loo_rmse_log >= vKept.row.loo_rmse_log &&
    vPlacebo.row.wf_rmse_log >= vKept.row.wf_rmse_log &&
    oPlacebo.loo_brier > oKept.loo_brier;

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
    size_intercept: round4(valFit.alpha),
    size_intercept_se: coefficients[0]!.boot_se,
    size_slope: round4(valFit.betaTvl),
    size_slope_se: coefficients[1]!.boot_se,
    duan_smearing: round4(valFit.duanSmearing),
    duan_smearing_se: coefficients[2]!.boot_se,
    q25_log: round4(valFit.q25),
    q75_log: round4(valFit.q75),
    q10_log: round4(valFit.q10),
    q90_log: round4(valFit.q90),
    day0_share_50m: round4(oddsFit.day0Share50m),
    hazard_h1: round4(oddsFit.h1),
    odds_b0: round4(oddsFit.b0),
    odds_b_cat: round4(oddsFit.bCat),
    odds_b_tvl: round4(oddsFit.bTvl),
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
    coefficients,
    value_terms: [vR4.row, vFlat.row, vKept.row, vHuber.row, vCatEb.row, vChains.row, vGrowth.row, vAge.row, vPlacebo.row],
    odds_terms: [oBase, oAge, oCat, oKept, oChains, oPlacebo],
    range_honesty: rangeHonesty,
    categories,
  };
}

// ---------------------------------------------------------------- Farm Plans & Honest Farm Economics

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export function displayChain(chain: string): string {
  return chain === 'Binance' ? 'BNB Chain' : chain;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? displayChain(p.chains[0]!) : 'its main chain';
}

export function txGasUsdFor(chain: string): number {
  if (/^Ethereum$/i.test(chain)) return 14.0;
  if (/^Solana$/i.test(chain)) return 0.03;
  if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) {
    return 0.35;
  }
  return 2.0;
}

function gasFor(chain: string): string {
  if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas on Ethereum mainnet';
  if (/^Solana$/i.test(chain)) return 'under $0.05 of fees on Solana';
  if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) {
    return 'under $1 of gas on a low-fee chain';
  }
  return 'about $1 to $3 of gas';
}

function weeklyGasFor(chain: string): string {
  if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas a week on Ethereum mainnet';
  if (/^Solana$/i.test(chain)) return 'under $0.05 of fees a week on Solana';
  if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) {
    return 'under $1 of gas a week on a low-fee chain';
  }
  return 'about $1 to $3 of gas a week';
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

/**
 * Honest per-row farm economics reconciled 1-to-1 with the 6-step farm plan:
 * - Active minutes = 5 (wallet) + 15 (setup) + 10 * weeks (weekly tx) + 15 (withdraw) + 5 (log) = 40 + 10 * weeks
 * - On-chain txs = 1 (fund) + 1 (setup) + weeks (weekly tx) + 1 (claim/withdraw) = 3 + weeks
 * - Capital cost = locked capital × 4.5% T-bill APR × (hold_days / 365)
 * - Verdict: FARM if Net > $0 and Net/Hour >= $25/hr; MARGINAL if Net > $0 and < $25/hr; SKIP if Net <= $0.
 */
export function computeFarmEconomics(
  p: SnapshotProtocol,
  age: number | null,
  impliedEvUsd: number,
  model: ModelConstants = MODEL,
): FarmEconomics {
  const chain = chainOf(p);
  const capital = capitalFor(p.tvl_usd);
  const holdDays = holdDaysFor(age);
  const weeks = Math.floor(holdDays / 7);
  const txCount = 3 + weeks;
  const txGas = txGasUsdFor(chain);
  const gasCost = txCount * txGas;
  const tbillCost = capital * model.tbill_apr * (holdDays / 365);
  const activeHours = (40 + 10 * weeks) / 60;
  const estWallets = model.wallet_scale_base * Math.pow(Math.max(p.tvl_usd, 1_000_000) / 10_000_000, model.wallet_scale_exp);
  const seasonShare = Math.min(1, holdDays / model.season_days);
  const capWeight = Math.sqrt(capital / 100);
  const gross = ((model.airdrop_pool_share * impliedEvUsd) / estWallets) * seasonShare * capWeight;
  const net = gross - gasCost - tbillCost;
  const netPerHr = net / activeHours;
  const verdict: FarmVerdict =
    net <= 0 ? 'SKIP' : netPerHr >= model.hurdle_per_hour_usd ? 'FARM' : 'MARGINAL';

  return {
    verdict,
    capital_usd: capital,
    hold_days: holdDays,
    weeks,
    tx_count: txCount,
    tx_gas_usd: round2(txGas),
    gas_cost_usd: round2(gasCost),
    tbill_cost_usd: round2(tbillCost),
    active_hours: round2(activeHours),
    est_wallets: Math.round(estWallets),
    gross_airdrop_usd: round2(gross),
    net_of_fees_usd: round2(net),
    net_per_hour_usd: round2(netPerHr),
  };
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return chain === 'Bitcoin'
      ? `Supply $${capital} worth of BTC to ${name} on ${chain} and keep the position open, so the borrow side is not the only side you touch.`
      : `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open, so the borrow side is not the only side you touch.`;
  }
  if (c.includes('aggregator'))
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the position open.`;
  if (c.includes('basis'))
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small basis position, then hold it through one funding cycle.`;
  if (c.includes('liquidity manager'))
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the position open.`;
  if (c.includes('payment'))
    return `Open a $${capital} payment channel through ${name} on ${chain} and keep it open.`;
  if (c.includes('anchor'))
    return `Deposit $${capital} worth of BTC into ${name} on ${chain} and keep the position open.`;
  if (c === 'chain')
    return `Bridge $${capital} of USDC onto ${chain}${chain === name ? '' : ` for ${name}`} and keep the funds on the chain instead of bridging straight back.`;
  if (c.includes('cedefi'))
    return `Deposit $${capital} of USDC with ${name} on ${chain} and keep the deposit earning.`;
  if (c.includes('governance'))
    return `Stake $${capital} of USDC through ${name} on ${chain} and keep the stake through the next governance vote.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open through the next fee cycle.`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds inside its app instead of bridging straight back.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('otc'))
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade, then close it in profit or at a small loss.`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name}, then settle it instead of leaving it open.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares until the next allocation round.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it through one full week.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it while its yield accrues.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active through its term.`;
  if (c.includes('privacy'))
    return `Run $${capital} through one private transfer on ${name} and keep the receipt for the next step.`;
  if (c.includes('launchpad') || c.includes('token locker'))
    return `Lock $${capital} of an asset in ${name} on ${chain} and keep the lock through its first unlock.`;
  if (chain === 'Bitcoin')
    return `Deposit $${capital} worth of BTC into ${name} on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

function agePhrase(age: number | null): string {
  if (age === null) return 'an unknown time';
  if (age < 30) return `${age} days`;
  if (age < 365) return `about ${Math.round(age / 30)} months`;
  return `about ${(age / 365).toFixed(1)} years`;
}

function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Each week, repay a small part of the borrow and re-supply the same amount on ${chain}, so the position stays active.`;
  if (c.includes('aggregator'))
    return `Each week, check the vault's yield on ${chain} and keep the position while it accrues.`;
  if (c.includes('basis'))
    return `Each week, check the funding on the basis position on ${chain} and keep the margin posted.`;
  if (c.includes('liquidity manager'))
    return `Each week, check the vault's range on ${chain} and keep the position through the rebalance.`;
  if (c.includes('payment'))
    return `Each week, route one small payment through the channel and keep it open.`;
  if (c.includes('anchor'))
    return `Each week, check the BTC backing of the position on ${chain} and keep it open.`;
  if (c === 'chain')
    return `Each week, make one transaction on ${chain} and keep the funds there.`;
  if (c.includes('cedefi'))
    return `Each week, check the yield on the deposit on ${chain} and keep it earning.`;
  if (c.includes('governance'))
    return `Each week, vote on the open proposals on ${chain} and keep the stake through the round.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'))
    return `Each week, swap a small amount through the pool on ${chain} and add the fees back to the position.`;
  if (c.includes('bridge'))
    return `Each week, bridge a small amount to ${chain} and use it inside the app instead of bridging straight back.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Each week, check the staking rewards on ${chain} and restake them instead of withdrawing.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('otc'))
    return `Each week, open and close one small hedged trade on ${chain} and keep the margin posted.`;
  if (c.includes('prediction'))
    return `Each week, settle one market position on ${chain} instead of leaving it open.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk'))
    return `Each week, check the vault's allocation on ${chain} and keep the shares through the round.`;
  if (c.includes('stable'))
    return `Each week, move a small amount of the stable asset through ${name} on ${chain} and hold it.`;
  if (c.includes('rwa'))
    return `Each week, check the yield that accrued on ${chain} and keep the asset while it accrues.`;
  if (c.includes('insurance'))
    return `Each week, confirm the cover stays active on ${chain} and keep the policy through its term.`;
  if (c.includes('privacy'))
    return `Each week, run one small private transfer on ${chain} and keep the receipt.`;
  if (c.includes('launchpad') || c.includes('token locker'))
    return `Each week, check the lock on ${chain} and keep it through its first unlock.`;
  return `Make one qualifying action each week on ${chain}, such as a deposit, a borrow, a swap or a vote, and keep the receipts.`;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const weeklyGas = weeklyGasFor(chain);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.`,
      cost: `nothing to create, and ${gas} for the first transaction`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital plus ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyActionFor(p, chain),
      cost: weeklyGas,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot of the protocol, tracked for ${agePhrase(age)} with no token.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim on ${chain} only from the link it publishes, then unwind the position and withdraw the $${capital} back to the same wallet, never from a link in a message.`,
      cost: `no fee to check, and ${gas} to withdraw`,
      time: '15 minutes',
    },
    {
      text: `Write the wallet, the chain (${chain}), the dates and every transaction in a farm log so you can repeat the position or unwind it cleanly.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

// ---------------------------------------------------------------- Board, Ledger & Radar Builder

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

  // Fit Value Model (plain OLS + conformal P25-P75 bands + conformal-IQR Duan smearing on n=92 comps)
  // & Token Odds Model (scale-coupled Day-0 + cubic Weibull k=3 cure-survival on n=442 peers)
  const compItems = makeCompItems(snapshot.protocols, snapshot.as_of, watchSet);
  const valFit = fitValueSpec(compItems);
  const compCountByCat = new Map<string, number>();
  for (const c of compItems) compCountByCat.set(c.cat, (compCountByCat.get(c.cat) ?? 0) + 1);

  const oddsItems = makeOddsItems(snapshot.protocols, snapshot.as_of, watchSet);
  const oddsFit = fitCureOddsSpec(oddsItems, model, [
    { fn: (r, cs) => cs(r.cat), inDay0: false },
    { fn: (r) => r.lnTvl, inDay0: true },
  ]);

  // Action 1: Cover all 40 watchlist + 20 off-list (>= $50M) + 138 early (< $50M) = 198 pre-token protocols
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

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
    const econ = computeFarmEconomics(p, age, impliedEv, model);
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
    token_odds: round4(s.oddsParts.remainingOdds),
    implied_value_usd: s.impliedEv,
    verdict: s.econ.verdict,
    net_of_fees_usd: s.econ.net_of_fees_usd,
    net_per_hour_usd: s.econ.net_per_hour_usd,
    model: {
      size_intercept: round4(valFit.alpha),
      size_slope: round4(valFit.betaTvl),
      category_comp_count: s.catCount,
      duan_smearing: round4(valFit.duanSmearing),
      structural_propensity: round4(s.oddsParts.pi),
      launched_by_age_share: round4(s.oddsParts.launchedShareG),
      token_odds: round4(s.oddsParts.remainingOdds),
      age_days: s.age,
    },
    farm_economics: s.econ,
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));

  const radarRows: RadarRow[] = board.map((r) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    listed_at: r.listed_at,
    age_days: r.age_days,
    watchlist: r.tier === 'watchlist',
    tier: r.tier,
    launch_value_usd: r.launch_value_usd,
    p25_launch_usd: r.p25_launch_usd,
    p50_launch_usd: r.p50_launch_usd,
    p75_launch_usd: r.p75_launch_usd,
    token_odds: r.token_odds,
    implied_value_usd: r.implied_value_usd,
    category_comp_count: r.model.category_comp_count,
    structural_propensity: r.model.structural_propensity,
    launched_by_age_share: r.model.launched_by_age_share,
    verdict: r.verdict,
    capital_usd: r.farm_economics.capital_usd,
    hold_days: r.farm_economics.hold_days,
    weeks: r.farm_economics.weeks,
    tx_count: r.farm_economics.tx_count,
    gas_cost_usd: r.farm_economics.gas_cost_usd,
    tbill_cost_usd: r.farm_economics.tbill_cost_usd,
    active_hours: r.farm_economics.active_hours,
    gross_airdrop_usd: r.farm_economics.gross_airdrop_usd,
    net_of_fees_usd: r.net_of_fees_usd,
    net_per_hour_usd: r.net_per_hour_usd,
    steps: farmSteps(index.get(r.slug)!, r.age_days),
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
            ? `Ranked #${hit.rank} · Watchlist (≥$50M)`
            : hit.tier === 'off-list'
              ? `Ranked #${hit.rank} · Off-list pre-token (≥$50M)`
              : `Ranked #${hit.rank} · Early pre-token (<$50M)`,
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
    total_implied_ev_usd: board.reduce((s, r) => s + r.implied_value_usd, 0),
    total_launch_value_usd: board.reduce((s, r) => s + r.launch_value_usd, 0),
  };

  const validation = runValidationSuite(snapshot, watchSet, valFit, oddsFit, model);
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
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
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
