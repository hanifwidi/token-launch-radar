// Token Radar — radar-ev-3: Plain OLS size curve, conformal bands, scale-coupled odds.
//
// One snapshot of the protocol universe in, one ranked board out. The board covers
// every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// pre-token protocols below the floor that the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id,
// no symbol); the snapshot's live-token protocols are kept apart and shown as the
// market's own values, never mixed into the ranked board.
//
// Value follows only from the snapshot's own figures, fitted — never hardcoded:
//   log(mcap) ~ alpha + beta * log(tvl)          (Plain OLS on priced comparables)
//   launch    = exp(alpha + beta*log(tvl)) * phi  (Duan smearing, conformal-IQR winsorised)
//   band      = launch * exp(+/- q)               (conformal nonconformity quantiles)
//
// Token odds follow the same rule — fitted, never hardcoded:
//   pi  = sigmoid(b0 + b_cat*z_cat + b_TVL*ln(tvl/$50M))   (ever has a token)
//   w0  = 0.5 * sigmoid(c0 + b_TVL*ln(tvl/$50M))           (Day-0 launch mass)
//   G   = 1 - (1-w0) * exp(-h1 * age^3)                    (cubic Weibull arrival)
//   odds = pi * (1-G) / (1 - pi*G)                          (posterior, still pre-token)
// No protocol name is ever special-cased: the same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The value model's fitted constants (Plain OLS + conformal + Duan). */
export interface ValueModel {
  alpha: number;
  beta: number;
  q75: number;
  q90: number;
  duan: number;
  nComparable: number;
}

/** The odds model's fitted constants (full precision, scale-coupled cure model). */
export interface OddsModel {
  c0: number;
  h1: number;
  b0: number;
  bCat: number;
  bTvl: number;
  kappa: number;
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-ev-3';

/** Full-precision odds coefficients (fitted; hardcoded as constants, they are data). */
export const ODDS: OddsModel = {
  c0: 1.171459222965,
  h1: 0.086539921028,
  b0: 1.595259917418,
  bCat: 1.587000974281,
  bTvl: 0.284402111841,
  kappa: 12,
};

/** Farm economics constants. */
export const FARM = {
  poolShare: 0.06,
  walletBase: 1250,
  walletExp: 0.55,
  seasonDays: 180,
  tbillApr: 0.045,
  hurdlePerHour: 25,
};

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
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
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  token_odds: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  model: {
    launch_p25: number;
    launch_p75: number;
    launch_p10: number;
    launch_p90: number;
    odds: number;
    age_days: number | null;
  };
  farm: {
    chain: string;
    capital_usd: number;
    hold_days: number;
    weeks: number;
    tx_count: number;
    active_hours: number;
    gas_cost_usd: number;
    tbill_cost_usd: number;
    est_wallets: number;
    gross_usd: number;
    net_usd: number;
    net_per_hour_usd: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  launch_p25: number;
  launch_p75: number;
  launch_p10: number;
  launch_p90: number;
  implied_value_usd: number;
  token_odds: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  farm: {
    chain: string;
    capital_usd: number;
    hold_days: number;
    weeks: number;
    tx_count: number;
    active_hours: number;
    gas_cost_usd: number;
    tbill_cost_usd: number;
    est_wallets: number;
    gross_usd: number;
    net_usd: number;
    net_per_hour_usd: number;
  };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Held-out validation of the odds model (LOO and walk-forward). */
export interface OddsValidation {
  looBrier: number;
  looAuc: number;
  looN: number;
  wfBrier: number;
  wfAuc: number;
  wfN: number;
  wfStart: string;
}

/** Held-out validation of the value model (LOO and walk-forward). */
export interface ValueValidation {
  looMiss: number;
  looLogRmse: number;
  looRangeP25P75: number;
  looRangeP10P90: number;
  wfMiss: number;
  wfLogRmse: number;
  wfRangeP25P75: number;
  wfRangeP10P90: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  value: ValueModel;
  odds: OddsModel;
  checksum: string;
  total_ev_usd: number;
  verdicts: { farm: number; marginal: number; skip: number };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  validation: { value: ValueValidation; odds: OddsValidation };
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Age in years: days / 365 (not / 365.25). */
export function ageYears(asOf: string, listedAt: string | null): number | null {
  const d = ageDays(asOf, listedAt);
  return d === null ? null : d / 365;
}

/** The logistic sigmoid, stable for large |x|. */
export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the radar sets aside (bridges, staked/wrapped products, exchanges). */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Exchange names a protocol name must not begin with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol is set aside (not a subject for the odds universe or the board). */
export function isExcluded(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  const nm = p.name ?? '';
  if (VERSIONED.test(nm)) return true;
  const words = nm.toLowerCase().split(/\s+/);
  for (const w of ['wrapped', 'staked', 'staking']) if (words.includes(w)) return true;
  for (const ex of EXCHANGE_PREFIXES) if (nm.startsWith(ex)) return true;
  return false;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token and not set aside. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isExcluded(p);
}

// ---------------------------------------------------------------- value model

/** A priced comparable: a live-token protocol the size curve is fitted on. */
interface Comparable {
  logTvl: number;
  logMcap: number;
}

/** Priced comparables: live-token protocols with a positive market cap and TVL, not set aside. */
function comparables(snapshot: Snapshot): Comparable[] {
  const out: Comparable[] = [];
  for (const p of snapshot.protocols) {
    if (isExcluded(p)) continue;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    out.push({ logTvl: Math.log(p.tvl_usd), logMcap: Math.log(p.mcap_usd) });
  }
  return out;
}

/** A Type-6 quantile of a sorted sample (the R-6 / Weibull plotting position). */
function type6Quantile(sorted: number[], prob: number): number {
  const m = sorted.length;
  const h = prob * (m + 1);
  const j = Math.floor(h);
  const g = h - j;
  if (j < 1) return sorted[0]!;
  if (j >= m) return sorted[m - 1]!;
  return sorted[j - 1]! + g * (sorted[j]! - sorted[j - 1]!);
}

/** Fit the Plain OLS log-log size curve and its conformal bands on the comparables. */
export function fitValueModel(snapshot: Snapshot): ValueModel {
  const comp = comparables(snapshot);
  const n = comp.length;
  let sx = 0, sy = 0;
  for (const c of comp) { sx += c.logTvl; sy += c.logMcap; }
  const xm = sx / n, ym = sy / n;
  let sxx = 0, sxy = 0;
  for (const c of comp) { sxx += (c.logTvl - xm) ** 2; sxy += (c.logTvl - xm) * (c.logMcap - ym); }
  const beta = sxy / sxx;
  const alpha = ym - beta * xm;
  const absResid = comp.map((c) => Math.abs(c.logMcap - (alpha + beta * c.logTvl))).sort((a, b) => a - b);
  // q75 is the median of |residuals| (Type-6, p=0.50); q90 is p=0.80.
  const q75 = type6Quantile(absResid, 0.5);
  const q90 = type6Quantile(absResid, 0.8);
  // Duan smearing, winsorised to +/-q75 (conformal-IQR winsorisation).
  let phiSum = 0;
  for (const c of comp) {
    const r = c.logMcap - (alpha + beta * c.logTvl);
    const w = Math.max(-q75, Math.min(q75, r));
    phiSum += Math.exp(w);
  }
  const duan = phiSum / n;
  return { alpha, beta, q75, q90, duan, nComparable: n };
}

/** The launch value (whole dollars) and its conformal bands for one protocol. */
export function launchValue(p: SnapshotProtocol, vm: ValueModel): { launch: number; p25: number; p75: number; p10: number; p90: number } {
  const mu = vm.alpha + vm.beta * Math.log(p.tvl_usd);
  const base = Math.exp(mu);
  const launch = Math.max(1, Math.floor(base * vm.duan + 0.5));
  const p25 = Math.max(1, Math.floor(base * Math.exp(-vm.q75) * vm.duan + 0.5));
  const p75 = Math.max(1, Math.floor(base * Math.exp(vm.q75) * vm.duan + 0.5));
  const p10 = Math.max(1, Math.floor(base * Math.exp(-vm.q90) * vm.duan + 0.5));
  const p90 = Math.max(1, Math.floor(base * Math.exp(vm.q90) * vm.duan + 0.5));
  return { launch, p25, p75, p10, p90 };
}

// ---------------------------------------------------------------- odds model

/** One subject of the odds universe: a non-excluded protocol, with its label and features. */
export interface OddsItem {
  slug: string;
  cat: string;
  lnTvl: number;
  rawAge: number | null;
  listedAt: string | null;
  y: number;
}

/** The odds universe: every non-excluded protocol, sorted by slug ascending. */
export function oddsUniverse(snapshot: Snapshot): OddsItem[] {
  const items: OddsItem[] = [];
  for (const p of snapshot.protocols) {
    if (isExcluded(p)) continue;
    items.push({
      slug: p.slug,
      cat: p.category ?? '(null)',
      lnTvl: Math.log(Math.max(p.tvl_usd, 1e4) / 50_000_000),
      rawAge: ageDays(snapshot.as_of, p.listed_at),
      listedAt: p.listed_at,
      y: isPreToken(p) ? 0 : 1,
    });
  }
  items.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return items;
}

/** Category counts of a set of odds items: per category, [n, k with token]. */
export type ByCat = Map<string, [number, number]>;

export function byCatOf(items: OddsItem[]): ByCat {
  const m: ByCat = new Map();
  for (const it of items) {
    const e = m.get(it.cat) ?? [0, 0];
    e[0] += 1;
    if (it.y === 1) e[1] += 1;
    m.set(it.cat, e);
  }
  return m;
}

/** The centred category logit: logit(p_shrunk) - logit(p_global), kappa shrinkage. */
export function zCat(cat: string, baseRate: number, byCat: ByCat, kappa: number): number {
  const logitG = baseRate > 0 && baseRate < 1 ? Math.log(baseRate / (1 - baseRate)) : 0;
  const e = byCat.get(cat);
  if (e === undefined || e[0] === 0) return 0;
  const [n, k] = e;
  let ps = (k + kappa * baseRate) / (n + kappa);
  ps = Math.min(Math.max(ps, 1e-6), 1 - 1e-6);
  return Math.log(ps / (1 - ps)) - logitG;
}

/** The legacy age (days) for protocols with no listing date: median of rawAge >= 1095, else 1421. */
export function legacyDaysOf(items: OddsItem[]): number {
  const ages = items
    .map((it) => it.rawAge)
    .filter((a): a is number => a !== null && a >= 1095)
    .sort((a, b) => a - b);
  if (ages.length === 0) return 1421;
  const m = ages.length;
  return m % 2 === 1 ? ages[(m - 1) / 2]! : (ages[m / 2 - 1]! + ages[m / 2]!) / 2;
}

/** Age in years for the odds model, capped at 3.5; unknown age uses the legacy days. */
export function oddsAgeYears(rawAge: number | null, legacyDays: number): number {
  const days = rawAge === null ? legacyDays : rawAge;
  return Math.min(days / 365, 3.5);
}

/** pi, w0, G and the posterior remaining odds for one subject under `odds`. */
export function oddsParts(
  lnTvl: number,
  z: number,
  ageYr: number,
  odds: OddsModel,
): { pi: number; w0: number; g: number; post: number; observed: number } {
  const pi = sigmoid(odds.b0 + odds.bCat * z + odds.bTvl * lnTvl);
  const w0 = 0.5 * sigmoid(odds.c0 + odds.bTvl * lnTvl);
  const g = 1 - (1 - w0) * Math.exp(-odds.h1 * ageYr ** 3);
  const post = (pi * (1 - g)) / (1 - pi * g);
  return { pi, w0, g, post, observed: pi * g };
}

/** The posterior remaining token odds for one protocol under the fitted odds model. */
export function tokenOdds(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  vm: ValueModel,
  baseRate: number,
  byCat: ByCat,
  legacyDays: number,
  odds: OddsModel = ODDS,
): { odds: number; pi: number; w0: number; g: number; launch: number; implied: number; bands: { p25: number; p75: number; p10: number; p90: number } } {
  const z = zCat(p.category ?? '(null)', baseRate, byCat, odds.kappa);
  const ageYr = oddsAgeYears(ageDays(snapshot.as_of, p.listed_at), legacyDays);
  const lnTvl = Math.log(Math.max(p.tvl_usd, 1e4) / 50_000_000);
  const parts = oddsParts(lnTvl, z, ageYr, odds);
  const lv = launchValue(p, vm);
  const implied = Math.max(1, Math.floor(lv.launch * parts.post + 0.5));
  return { odds: parts.post, pi: parts.pi, w0: parts.w0, g: parts.g, launch: lv.launch, implied, bands: { p25: lv.p25, p75: lv.p75, p10: lv.p10, p90: lv.p90 } };
}

// ---------------------------------------------------------------- farm economics

/** The first chain a protocol names, or a neutral phrase. */
export function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Gas cost per transaction for a chain (USD). */
export function txGasUsd(chain: string): number {
  const c = chain === 'Binance' ? 'BNB Chain' : chain;
  const lc = c.toLowerCase();
  if (lc === 'ethereum') return 14.0;
  if (lc === 'solana') return 0.03;
  if (['base', 'arbitrum', 'optimism', 'polygon', 'unichain', 'world chain', 'ink', 'abstract', 'berachain', 'monad', 'plasma', 'bnb chain'].includes(lc)) return 0.35;
  return 2.0;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(tvlUsd: number): number {
  if (tvlUsd >= 5_000_000_000) return 250;
  if (tvlUsd >= 1_000_000_000) return 150;
  if (tvlUsd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The farm P&L and verdict for one protocol, on unrounded floats. */
export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  age: number | null,
): {
  chain: string;
  capital: number;
  holdDays: number;
  weeks: number;
  txCount: number;
  activeHours: number;
  gasCost: number;
  tbillCost: number;
  estWallets: number;
  gross: number;
  net: number;
  netPerHour: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
} {
  const chain = chainOf(p);
  const gas = txGasUsd(chain);
  const capital = capitalFor(p.tvl_usd);
  const holdDays = holdDaysFor(age);
  const weeks = Math.floor(holdDays / 7);
  const txCount = 3 + weeks;
  const activeHours = (40 + 10 * weeks) / 60;
  const gasCost = txCount * gas;
  const tbillCost = capital * FARM.tbillApr * (holdDays / 365);
  const estWallets = FARM.walletBase * (Math.max(p.tvl_usd, 1_000_000) / 10_000_000) ** FARM.walletExp;
  const seasonShare = Math.min(1, holdDays / FARM.seasonDays);
  const capWeight = Math.sqrt(capital / 100);
  const gross = ((FARM.poolShare * implied) / estWallets) * seasonShare * capWeight;
  const net = gross - gasCost - tbillCost;
  const netPerHour = net / activeHours;
  let verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  if (net <= 0) verdict = 'SKIP';
  else if (netPerHour >= FARM.hurdlePerHour) verdict = 'FARM';
  else verdict = 'MARGINAL';
  return { chain, capital, holdDays, weeks, txCount, activeHours, gasCost, tbillCost, estWallets, gross, net, netPerHour, verdict };
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}

// ---------------------------------------------------------------- checksum

/** The board checksum: 32-bit FNV-1a over the ranked rows, in rank order. */
export function boardChecksum(rows: BoardRow[]): string {
  let h = 2166136261;
  for (const r of rows) {
    const line = `${r.rank}:${r.slug}:${r.implied_value_usd}:${r.launch_value_usd}:${r.verdict}\n`;
    for (let i = 0; i < line.length; i++) {
      h ^= line.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h.toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------- board

/** Compare two strings by ASCII code unit. */
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, vm: ValueModel): BoardRow[] {
  const universe = oddsUniverse(snapshot);
  const baseRate = universe.reduce((n, it) => n + it.y, 0) / universe.length;
  const byCat = byCatOf(universe);
  const legacy = legacyDaysOf(universe);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable protocol (off-list and early by TVL).
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (!isRankable(p)) continue;
    chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const t = tokenOdds(p, snapshot, vm, baseRate, byCat, legacy);
    const econ = farmEconomics(p, t.implied, age);
    return { p, age, t, econ };
  });
  // Rank by implied value, then launch value, then slug (ASCII).
  scored.sort(
    (a, b) =>
      b.t.implied - a.t.implied ||
      b.t.launch - a.t.launch ||
      byCodeUnit(a.p.slug, b.p.slug),
  );
  return scored.map((s, i) => ({
    rank: i + 1,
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
    age_days: s.age,
    launch_value_usd: s.t.launch,
    implied_value_usd: s.t.implied,
    token_odds: s.t.odds,
    verdict: s.econ.verdict,
    model: {
      launch_p25: s.t.bands.p25,
      launch_p75: s.t.bands.p75,
      launch_p10: s.t.bands.p10,
      launch_p90: s.t.bands.p90,
      odds: s.t.odds,
      age_days: s.age,
    },
    farm: {
      chain: s.econ.chain,
      capital_usd: s.econ.capital,
      hold_days: s.econ.holdDays,
      weeks: s.econ.weeks,
      tx_count: s.econ.txCount,
      active_hours: s.econ.activeHours,
      gas_cost_usd: s.econ.gasCost,
      tbill_cost_usd: s.econ.tbillCost,
      est_wallets: s.econ.estWallets,
      gross_usd: s.econ.gross,
      net_usd: s.econ.net,
      net_per_hour_usd: s.econ.netPerHour,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    launch_value_usd: row.launch_value_usd,
    launch_p25: row.model.launch_p25,
    launch_p75: row.model.launch_p75,
    launch_p10: row.model.launch_p10,
    launch_p90: row.model.launch_p90,
    implied_value_usd: row.implied_value_usd,
    token_odds: row.token_odds,
    verdict: row.verdict,
    farm: {
      chain: row.farm.chain,
      capital_usd: row.farm.capital_usd,
      hold_days: row.farm.hold_days,
      weeks: row.farm.weeks,
      tx_count: row.farm.tx_count,
      active_hours: row.farm.active_hours,
      gas_cost_usd: row.farm.gas_cost_usd,
      tbill_cost_usd: row.farm.tbill_cost_usd,
      est_wallets: row.farm.est_wallets,
      gross_usd: row.farm.gross_usd,
      net_usd: row.farm.net_usd,
      net_per_hour_usd: row.farm.net_per_hour_usd,
    },
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  validation: { value: ValueValidation; odds: OddsValidation },
): { board: BoardRow[]; radar: RadarData } {
  const vm = fitValueModel(snapshot);
  const board = buildBoard(snapshot, vm);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const verdicts = { farm: 0, marginal: 0, skip: 0 };
  let total = 0;
  for (const r of board) {
    total += r.implied_value_usd;
    if (r.verdict === 'FARM') verdicts.farm++;
    else if (r.verdict === 'MARGINAL') verdicts.marginal++;
    else verdicts.skip++;
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    value: vm,
    odds: ODDS,
    checksum: boardChecksum(board),
    total_ev_usd: total,
    verdicts,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    validation,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

// ---------------------------------------------------------------- validation

/** Solve a small dense linear system A x = b by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    const tmp = m[col]!;
    m[col] = m[piv]!;
    m[piv] = tmp;
    const d = m[col]![col]!;
    if (Math.abs(d) < 1e-14) continue;
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / d;
      for (let c = col; c <= n; c++) m[r]![c] = m[r]![c]! - f * m[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i]![n]!;
    for (let j = i + 1; j < n; j++) s -= m[i]![j]! * x[j]!;
    const d = m[i]![i]!;
    x[i] = Math.abs(d) < 1e-14 ? 0 : s / d;
  }
  return x;
}

/** Median of a numeric array. */
function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length;
  return m % 2 === 1 ? s[(m - 1) / 2]! : (s[m / 2 - 1]! + s[m / 2]!) / 2;
}

/** The value model's held-out validation (LOO and walk-forward), on the raw OLS mean mu. */
export function validateValue(snapshot: Snapshot): ValueValidation {
  // Re-derive comparables with identity (slug + listed_at) for the walk-forward.
  const full: { x: number; y: number; listedAt: string | null; slug: string }[] = [];
  for (const p of snapshot.protocols) {
    if (isExcluded(p)) continue;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    full.push({ x: Math.log(p.tvl_usd), y: Math.log(p.mcap_usd), listedAt: p.listed_at, slug: p.slug });
  }
  const fit = (train: { x: number; y: number }[]): { alpha: number; beta: number; q75: number; q90: number } => {
    const n = train.length;
    let sx = 0, sy = 0;
    for (const c of train) { sx += c.x; sy += c.y; }
    const xm = sx / n, ym = sy / n;
    let sxx = 0, sxy = 0;
    for (const c of train) { sxx += (c.x - xm) ** 2; sxy += (c.x - xm) * (c.y - ym); }
    const beta = sxy / sxx;
    const alpha = ym - beta * xm;
    const absResid = train.map((c) => Math.abs(c.y - (alpha + beta * c.x))).sort((a, b) => a - b);
    return { alpha, beta, q75: type6Quantile(absResid, 0.5), q90: type6Quantile(absResid, 0.8) };
  };
  // LOO over all 92 comparables.
  const looErr: number[] = [];
  let looIn75 = 0, looIn90 = 0;
  for (let i = 0; i < full.length; i++) {
    const tr = full.filter((_, j) => j !== i);
    const f = fit(tr);
    const c = full[i]!;
    const mu = f.alpha + f.beta * c.x;
    const err = c.y - mu;
    looErr.push(err);
    if (Math.abs(err) <= f.q75) looIn75++;
    if (Math.abs(err) <= f.q90) looIn90++;
  }
  const looRmse = Math.sqrt(looErr.reduce((s, e) => s + e * e, 0) / looErr.length);
  const looMiss = medianOf(looErr.map((e) => Math.exp(Math.abs(e))));
  // Walk-forward over dated comparables, expanding window, K=28 initial train.
  const dated = full
    .filter((c) => c.listedAt !== null)
    .sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const wfErr: number[] = [];
  let wfIn75 = 0, wfIn90 = 0;
  for (let i = 28; i < dated.length; i++) {
    const tr = dated.slice(0, i);
    const f = fit(tr);
    const c = dated[i]!;
    const mu = f.alpha + f.beta * c.x;
    const err = c.y - mu;
    wfErr.push(err);
    if (Math.abs(err) <= f.q75) wfIn75++;
    if (Math.abs(err) <= f.q90) wfIn90++;
  }
  const wfRmse = Math.sqrt(wfErr.reduce((s, e) => s + e * e, 0) / wfErr.length);
  const wfMiss = medianOf(wfErr.map((e) => Math.exp(Math.abs(e))));
  return {
    looMiss,
    looLogRmse: looRmse,
    looRangeP25P75: looIn75 / looErr.length,
    looRangeP10P90: looIn90 / looErr.length,
    wfMiss,
    wfLogRmse: wfRmse,
    wfRangeP25P75: wfIn75 / wfErr.length,
    wfRangeP10P90: wfIn90 / wfErr.length,
  };
}

// ---- odds validation: damped Fisher scoring ----

/** Fisher-scoring parameters (the solver's start, priors and centres). */
const FISHER_START = [0.4, -2.3, 1.3, 0, 0];
const FISHER_PRIORS = [0.4, 0.4, 0.3, 2.0, 2.0];
const FISHER_CENTERS = [0.4, -2.3, 1.3, 0, 0];

/** One training row for the odds fit: lnTvl, centred z, age^3-capped years, label. */
interface OddsFitRow {
  lnTvl: number;
  z: number;
  a: number;
  y: number;
}

/** p = pi*G and dp/dtheta for one odds row under theta=[c0, log h1, b0, bCat, bTvl]. */
function oddsPAndDp(theta: number[], lnTvl: number, z: number, a: number): { p: number; dp: number[] } {
  const [c0, lh, b0, bCat, bTvl] = theta as [number, number, number, number, number];
  const h1 = Math.exp(lh);
  const pi = sigmoid(b0 + bCat * z + bTvl * lnTvl);
  const w0 = 0.5 * sigmoid(c0 + bTvl * lnTvl);
  const e = Math.exp(-h1 * a ** 3);
  const g = 1 - (1 - w0) * e;
  const p = pi * g;
  const dpiDb0 = pi * (1 - pi);
  const dpiDbcat = dpiDb0 * z;
  const dpiDbtvl = dpiDb0 * lnTvl;
  const dw0Dv = w0 * (1 - 2 * w0);
  const dGDc0 = e * dw0Dv;
  const dGDbtvl = e * dw0Dv * lnTvl;
  const dGDlh = h1 * (1 - w0) * a ** 3 * e;
  const dp = [
    pi * dGDc0,
    pi * dGDlh,
    g * dpiDb0,
    g * dpiDbcat,
    g * dpiDbtvl + pi * dGDbtvl,
  ];
  return { p, dp };
}

/** The penalised negative log-likelihood (loss) for the odds fit. */
function oddsNegPll(theta: number[], rows: OddsFitRow[]): number {
  let total = 0;
  for (const r of rows) {
    const { p } = oddsPAndDp(theta, r.lnTvl, r.z, r.a);
    const pc = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
    total += r.y * Math.log(pc) + (1 - r.y) * Math.log(1 - pc);
  }
  let pen = 0;
  for (let j = 0; j < 5; j++) {
    const d = theta[j]! - FISHER_CENTERS[j]!;
    pen += (d * d) / (2 * FISHER_PRIORS[j]! ** 2);
  }
  return -total + pen;
}

/** Damped Fisher scoring: up to 20 iterations, early stop ||g||_2 < 1e-8, up to 8 half-steps. */
function fitOddsFold(rows: OddsFitRow[]): number[] {
  const prec = FISHER_PRIORS.map((s) => 1 / (s * s));
  let th = [...FISHER_START];
  for (let iter = 0; iter < 20; iter++) {
    const g = [0, 0, 0, 0, 0];
    const info: number[][] = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
    for (const r of rows) {
      const { p, dp } = oddsPAndDp(th, r.lnTvl, r.z, r.a);
      const pc = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
      const w = 1 / (pc * (1 - pc));
      const resid = (r.y - pc) * w;
      for (let j = 0; j < 5; j++) g[j] = g[j]! + resid * dp[j]!;
      for (let j = 0; j < 5; j++) {
        for (let k = 0; k < 5; k++) info[j]![k] = info[j]![k]! + w * dp[j]! * dp[k]!;
      }
    }
    const gLoss = g.map((gj, j) => -gj + (th[j]! - FISHER_CENTERS[j]!) * prec[j]!);
    const norm = Math.sqrt(gLoss.reduce((s, v) => s + v * v, 0));
    if (norm < 1e-8) break;
    for (let j = 0; j < 5; j++) info[j]![j] = info[j]![j]! + prec[j]!;
    const delta = solveLinear(info, gLoss.map((v) => -v));
    const cur = oddsNegPll(th, rows);
    let step = 1;
    let accepted = false;
    for (let b = 0; b < 9; b++) {
      const cand = th.map((t, j) => t + step * delta[j]!);
      if (oddsNegPll(cand, rows) <= cur) {
        th = cand;
        accepted = true;
        break;
      }
      step *= 0.5;
    }
    if (!accepted) break;
  }
  return th;
}

/** Brier score of (prediction, label) pairs. */
function brierOf(scores: { p: number; y: number }[]): number {
  return scores.reduce((s, v) => s + (v.p - v.y) ** 2, 0) / scores.length;
}

/** Mann-Whitney ROC AUC with average ranks across exact ties. */
function aucOf(scores: { p: number; y: number }[]): number {
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]!.p - scores[b]!.p);
  const ranks = new Array<number>(scores.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && scores[order[j + 1]!]!.p === scores[order[i]!]!.p) j++;
    const avg = (i + 1 + j + 1) / 2;
    for (let k = i; k <= j; k++) ranks[order[k]!] = avg;
    i = j + 1;
  }
  const pos = scores.map((s, idx) => (s.y === 1 ? ranks[idx]! : 0)).reduce((a, b) => a + b, 0);
  const nPos = scores.filter((s) => s.y === 1).length;
  const nNeg = scores.length - nPos;
  return (pos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg);
}

/** The odds model's held-out validation (LOO and walk-forward), refitting every fold. */
export function validateOdds(snapshot: Snapshot): OddsValidation {
  const universe = oddsUniverse(snapshot);
  const predict = (
    theta: number[],
    item: OddsItem,
    legacy: number,
    base: number,
    byCat: ByCat,
  ): number => {
    const z = zCat(item.cat, base, byCat, ODDS.kappa);
    const ageYr = oddsAgeYears(item.rawAge, legacy);
    const parts = oddsParts(item.lnTvl, z, ageYr, {
      c0: theta[0]!,
      h1: Math.exp(theta[1]!),
      b0: theta[2]!,
      bCat: theta[3]!,
      bTvl: theta[4]!,
      kappa: ODDS.kappa,
    });
    return parts.observed;
  };
  const foldOf = (tr: OddsItem[]): { legacy: number; base: number; byCat: ByCat; rows: OddsFitRow[] } => {
    const legacy = legacyDaysOf(tr);
    const base = tr.reduce((n, it) => n + it.y, 0) / tr.length;
    const byCat = byCatOf(tr);
    const rows: OddsFitRow[] = tr.map((it) => ({
      lnTvl: it.lnTvl,
      z: zCat(it.cat, base, byCat, ODDS.kappa),
      a: oddsAgeYears(it.rawAge, legacy),
      y: it.y,
    }));
    return { legacy, base, byCat, rows };
  };
  // LOO over all 442 subjects.
  const loo: { p: number; y: number }[] = [];
  for (let i = 0; i < universe.length; i++) {
    const tr = universe.filter((_, j) => j !== i);
    const f = foldOf(tr);
    const th = fitOddsFold(f.rows);
    loo.push({ p: predict(th, universe[i]!, f.legacy, f.base, f.byCat), y: universe[i]!.y });
  }
  // Walk-forward over dated subjects, expanding window from floor(383*0.4)=153.
  const dated = universe
    .filter((it) => it.listedAt !== null)
    .sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : a.listedAt! > b.listedAt! ? 1 : a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const start = Math.floor(dated.length * 0.4);
  const wf: { p: number; y: number }[] = [];
  for (let i = start; i < dated.length; i++) {
    const tr = dated.slice(0, i);
    const f = foldOf(tr);
    const th = fitOddsFold(f.rows);
    wf.push({ p: predict(th, dated[i]!, f.legacy, f.base, f.byCat), y: dated[i]!.y });
  }
  return {
    looBrier: brierOf(loo),
    looAuc: aucOf(loo),
    looN: loo.length,
    wfBrier: brierOf(wf),
    wfAuc: aucOf(wf),
    wfN: wf.length,
    wfStart: dated[start]?.listedAt ?? '',
  };
}
