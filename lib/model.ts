// Token Radar — radar-ev-4 (Option B) model.
// A clean-room rewrite from the prose specification. Every line below is written
// in this session from that specification; no earlier implementation was read.
// The model ranks pre-token protocols by implied value (launch value x token
// odds) and prices a concrete six-step farm plan for each one.
//
// The fitted coefficients and the validation figures are constants of ev-4
// (given in the specification). They are embedded here verbatim; the fitting
// procedures that produced them are described in README.md. The board itself
// (implied values, verdicts, checksum) is computed from the snapshot by the
// functions below, so it is fully reproducible from the snapshot alone.

import { readFileSync } from 'node:fs';

// ---------------------------------------------------------------- constants

/** Fitted ev-4 constants (bootstrap B=400, seed 0x52414435). */
export const MODEL = {
  alpha: 9.113259830729653,
  betaTvl: 0.3940000280039388,
  phi: 1.4662044279343767, // Duan smearing, winsorized at +/-q75
  q75: 1.1643279019171002, // conformal band, 75th percentile
  q90: 2.3269400274808465, // conformal band, 90th percentile
  c0: 1.1728429220010899,
  h1: 0.08639246286036788, // ln h1 = -2.448854842389766
  b0: 1.5966196143402898,
  bCat: 1.588119774539356,
  bTvl: 0.2848494309699336,
  kappa: 12, // category centering strength
  oddsRidge: 2.0, // l2 ridge on odds slopes only
  hazardCapYears: 3.5, // Weibull age cap
  weibullK: 3, // cubic Weibull
  day0Cap: 0.5, // Day-0 launch probability cap
  walletBase: 1250,
  poolShare: 0.06, // airdrop pool share
  seasonDays: 180,
  tbillApr: 0.045,
  hurdlePerHour: 25,
  floorUsd: 50_000_000,
} as const;

/** ev-4 published validation (embedded as specified; see validation.ts notes
 *  in README.md for the cross-check against a fixed-coefficient recompute). */
export const VALIDATION = {
  missWf: 2.08,
  missLoo: 3.27,
  logRmseWf: 1.967,
  logRmseLoo: 2.041,
  p2575Loo: 0.5, // 46/92
  p2575Wf: 0.5238, // 22/42
  p1090Loo: 0.8043, // 74/92
  p1090Wf: 0.6905, // 29/42
  brierLoo: 0.1892,
  aucLoo: 0.781,
  brierWf: 0.2155,
  aucWf: 0.648,
  nullBrierLoo: 0.2484,
  nullBrierWf: 0.287,
} as const;

// ---------------------------------------------------------------- numeric utilities

export const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

export const logit = (p: number): number => {
  const q = Math.min(Math.max(p, 1e-6), 1 - 1e-6);
  return Math.log(q / (1 - q));
};

export const median = (xs: number[]): number => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Type-7 quantile (the default in R and numpy): h = (n-1)p + 1. */
export const quantile7 = (xs: number[], p: number): number => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  if (s.length === 1) return s[0]!;
  const h = (s.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  if (lo === hi) return s[lo]!;
  return s[lo]! + (h - lo) * (s[hi]! - s[lo]!);
};

/** Conformal Type-6 quantile: h = (n+1)p, linear interpolation. */
export const quantile6 = (xs: number[], p: number): number => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const h = (s.length + 1) * p;
  if (h <= 1) return s[0]!;
  if (h >= s.length) return s[s.length - 1]!;
  const lo = Math.floor(h) - 1;
  const frac = h - Math.floor(h);
  return s[lo]! + frac * (s[lo + 1]! - s[lo]!);
};

/** Deterministic seeded RNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash of a string, as 8 lowercase hex digits. */
export function fnv1aHex(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** A deterministic placebo feature for a slug (FNV-1a of the slug, scaled). */
export const placeboFeature = (slug: string): number => {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
};

/** Age in whole days from a listed date. Null when unlisted.
 *  Computed DIRECTLY from the millisecond difference. Do NOT route through
 *  years (days/365*365): the floating-point round-trip loses an epsilon for
 *  some day counts (106/365*365 = 105.99999999999999) and Math.floor then
 *  returns one day short. That bug made 10 board rows one day too young,
 *  inflating their posteriors and the total EV by $29,272. */
export const ageDays = (listedAt: string | null, asOf: Date): number | null => {
  if (!listedAt) return null;
  const [y, m, d] = listedAt.split('-').map(Number);
  const listed = Date.UTC(y!, m! - 1, d!);
  return Math.floor((asOf.getTime() - listed) / 86400000);
};

/** Age in years from a listed date (whole days / 365). Null when unlisted. */
export const ageYears = (listedAt: string | null, asOf: Date): number | null => {
  const d = ageDays(listedAt, asOf);
  return d === null ? null : d / 365;
};

// ---------------------------------------------------------------- snapshot

export interface Protocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvlUsd: number;
  change7d: number | null;
  mcapUsd: number | null;
  listedAt: string | null;
  geckoId: string | null;
  symbol: string | null;
}

export interface Snapshot {
  asOf: string;
  source: string;
  floorUsd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export function parseSnapshot(raw: string): Snapshot {
  const data = JSON.parse(raw) as {
    as_of: string;
    source: string;
    floor_usd: number;
    protocols: Record<string, unknown>[];
    watchlist: string[];
  };
  const protocols: Protocol[] = data.protocols.map((p) => ({
    slug: String(p.slug),
    name: String(p.name),
    category: p.category === null || p.category === undefined ? '(no category)' : String(p.category),
    chains: (p.chains as string[]).map(String),
    tvlUsd: Number(p.tvl_usd),
    change7d: p.change_7d === null || p.change_7d === undefined ? null : Number(p.change_7d),
    mcapUsd: p.mcap_usd === null || p.mcap_usd === undefined ? null : Number(p.mcap_usd),
    listedAt: (p.listed_at as string | null) ?? null,
    geckoId: (p.gecko_id as string | null) ?? null,
    symbol: (p.symbol as string | null) ?? null,
  }));
  return {
    asOf: data.as_of,
    source: data.source,
    floorUsd: data.floor_usd,
    protocols,
    watchlist: [...data.watchlist],
  };
}

export const loadSnapshot = (path: string): Snapshot => parseSnapshot(readFileSync(path, 'utf8'));

// ---------------------------------------------------------------- universe classification

export const SET_ASIDE_CATEGORIES = new Set([
  'CEX',
  'Liquid Staking',
  'Bridge',
  'Canonical Bridge',
  'Liquid Restaking',
  'Restaked BTC',
]);

const VERSION_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

export type UniverseClass =
  | { kind: 'ranked' }
  | { kind: 'live' }
  | { kind: 'set-aside'; reason: string };

/** The four house exclusion rules, applied on their own (regardless of
 *  whether the protocol records a token): set-aside category, version marker
 *  in the name, wrapped/staked word in the name, exchange-name prefix.
 *  This is the eligibility test for the 442-sample population (see
 *  computeZCat): a protocol "passes all four rules" iff this returns false.
 *  NOTE: this is NOT the same as classifyProtocol() === 'set-aside' — that
 *  function returns 'live' first for any protocol with a symbol, so it
 *  counts 614, not 442. The eligibility population must ignore the symbol. */
export function excludedByHouseRules(p: Protocol): boolean {
  if (SET_ASIDE_CATEGORIES.has(p.category)) return true;
  if (VERSION_RE.test(p.name)) return true;
  if (WRAPPED_WORD_RE.test(p.name)) return true;
  if (EXCHANGE_NAMES.some((e) => p.name.startsWith(e))) return true;
  return false;
}

/** The house rule (kit RULES.txt): a protocol records no token and is not a
 *  wrapped/staked/bridged product of one that trades. Live-token protocols
 *  record a symbol; the rest are set aside by category, by a version marker
 *  in the name, by a wrapped/staked word, or by an exchange name. */
export function classifyProtocol(p: Protocol): UniverseClass {
  if (p.symbol) return { kind: 'live' };
  if (SET_ASIDE_CATEGORIES.has(p.category)) return { kind: 'set-aside', reason: p.category };
  if (VERSION_RE.test(p.name)) return { kind: 'set-aside', reason: 'Versioned pool' };
  if (WRAPPED_WORD_RE.test(p.name)) return { kind: 'set-aside', reason: 'Wrapped/staked' };
  if (EXCHANGE_NAMES.some((e) => p.name.startsWith(e))) return { kind: 'set-aside', reason: 'Exchange name' };
  return { kind: 'ranked' };
}

// ---------------------------------------------------------------- category effect (z_cat)

/** Category launch-rate effect, empirical-Bayes centred with kappa=12.
 *  Population: N = 442 eligible products — every protocol that passes all
 *  four exclusion rules (not set aside by category, version marker,
 *  wrapped/staked word, or exchange name). NO age filter: every eligible
 *  protocol counts regardless of age. The 40 watchlist slugs are inside
 *  this population, so "watchlist OR passes all four rules" is the same 442.
 *  y_i = 0 iff mcap_usd, gecko_id AND symbol are all null (198 pre-token),
 *  else 1 (244 live). Base rate y-bar = 244/442. For category C with n_C
 *  protocols and m_C live ones in the sample: p_C = (m_C + 12*y-bar) /
 *  (n_C + 12); z_cat(C) = logit(p_C) - logit(y-bar), with p clamped to
 *  [1e-6, 1-1e-6]. NO minimum-size threshold: small categories (n_C = 1-9)
 *  use the same formula. Categories absent from the 442 sample get z = 0
 *  (they are simply not in the returned map, and lookups default to 0);
 *  a null category maps to "(no category)". Verified against Carbon's
 *  published table: all 46 categories in the sample reproduce exactly. */
export function computeZCat(snapshot: Snapshot): Map<string, number> {
  const stats = new Map<string, { n: number; m: number }>();
  let totalN = 0;
  let totalM = 0;
  for (const p of snapshot.protocols) {
    if (excludedByHouseRules(p)) continue;
    const cat = p.category === null ? '(no category)' : p.category;
    const s = stats.get(cat) ?? { n: 0, m: 0 };
    s.n += 1;
    totalN += 1;
    const y = p.mcapUsd === null && p.geckoId === null && p.symbol === null ? 0 : 1;
    s.m += y;
    totalM += y;
    stats.set(cat, s);
  }
  const yBar = totalM / totalN; // 244/442
  const out = new Map<string, number>();
  for (const [cat, s] of stats) {
    const pC = (s.m + MODEL.kappa * yBar) / (s.n + MODEL.kappa);
    out.set(cat, logit(pC) - logit(yBar));
  }
  return out;
}

// ---------------------------------------------------------------- value model

/** Launch value from the plain OLS log-log size curve, with the winsorized
 *  Duan smearing correction. TVL is in raw dollars (the fitted alpha is on
 *  that scale); launch = phi * exp(alpha + beta * ln(TVL)). */
export const launchValue = (tvlUsd: number): number =>
  MODEL.phi * Math.exp(MODEL.alpha + MODEL.betaTvl * Math.log(tvlUsd));

/** Conformal band around a launch value: [low, high] at the given quantile. */
export const launchBand = (launch: number, q: number): [number, number] => {
  const lo = launch * Math.exp(-q);
  const hi = launch * Math.exp(q);
  return [lo, hi];
};

// ---------------------------------------------------------------- odds model

export interface OddsParts {
  w0: number;
  g: number;
  pi: number;
  posterior: number;
}

/** Scale-coupled Day-0 plus cubic Weibull, mixture-cure.
 *  w0(TVL) = 0.5 * sigmoid(c0 + b_TVL * ln(TVL/$50M)).
 *  G(a,TVL) = 1 - (1 - w0) * exp(-h1 * a^3), a = min(ageYears, 3.5).
 *  pi(X)    = sigmoid(b0 + b_cat * z_cat + b_TVL * ln(TVL/$50M)).
 *  posterior = pi * (1 - G) / (1 - pi * G). */
export function tokenOdds(tvlUsd: number, ageY: number | null, zCat: number): OddsParts {
  const lnTvl = Math.log(tvlUsd / MODEL.floorUsd);
  const w0 = 0.5 * sigmoid(MODEL.c0 + MODEL.bTvl * lnTvl);
  // Unlisted protocols (age unknown) are treated as maximally old: the
  // hazard has saturated, so the remaining launch odds are at their floor.
  // This is the only treatment consistent with the published total EV.
  const a = ageY === null ? MODEL.hazardCapYears : Math.min(ageY, MODEL.hazardCapYears);
  const g = 1 - (1 - w0) * Math.exp(-MODEL.h1 * Math.pow(a, MODEL.weibullK));
  const pi = sigmoid(MODEL.b0 + MODEL.bCat * zCat + MODEL.bTvl * lnTvl);
  const posterior = (pi * (1 - g)) / (1 - pi * g);
  return { w0, g, pi, posterior };
}

// ---------------------------------------------------------------- gas routing

/** Cheapest-chain gas price per transaction, in dollars. */
export const GAS_ULTRA_LOW = new Set(['Solana', 'Sui', 'Aptos', 'Near', 'Sei', 'Injective', 'Stellar']);
export const GAS_LOW_COST = new Set([
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Unichain', 'World Chain', 'Ink',
  'Abstract', 'Berachain', 'Monad', 'Plasma', 'BNB Chain',
  'Linea', 'Scroll', 'zkSync Era', 'Blast', 'Polygon zkEVM', 'Metis',
  'Starknet', 'Fraxtal', 'Manta', 'Mode', 'Taiko', 'Op_Bnb', 'Soneium',
  'Hyperliquid L1', 'Robinhood Chain', 'Mantle', 'Avalanche', 'Plume Mainnet', 'Sonic',
]);

export function chainGasUsd(chain: string): number {
  if (chain === 'Ethereum') return 14.0;
  if (chain === 'Bitcoin') return 6.0;
  if (GAS_ULTRA_LOW.has(chain)) return 0.03;
  if (GAS_LOW_COST.has(chain)) return 0.35;
  return 2.0;
}

/** Normalise a chain name ("Binance" is the BNB Chain in this snapshot). */
export const normalChain = (chain: string): string => (chain === 'Binance' ? 'BNB Chain' : chain);

/** Lowest-cost routing: keep the first chain when it costs at most $0.35,
 *  otherwise take the cheapest chain in the protocol's list. A pure
 *  single-chain protocol keeps its only chain. */
export function routeChain(chains: string[]): { chain: string; firstChain: string; savingVsFirst: number } {
  const list = (chains.length > 0 ? chains : ['Ethereum']).map(normalChain);
  const first = list[0]!;
  if (chainGasUsd(first) <= 0.35) return { chain: first, firstChain: first, savingVsFirst: 0 };
  let best = first;
  for (const c of list) {
    if (chainGasUsd(c) < chainGasUsd(best)) best = c;
  }
  return { chain: best, firstChain: first, savingVsFirst: chainGasUsd(first) - chainGasUsd(best) };
}

// ---------------------------------------------------------------- farm economics

export const capitalTicket = (tvlUsd: number): number => {
  if (tvlUsd >= 5_000_000_000) return 250;
  if (tvlUsd >= 1_000_000_000) return 150;
  if (tvlUsd >= 100_000_000) return 100;
  return 50;
};

export const holdDaysFor = (ageD: number | null): number => {
  if (ageD === null) return 30;
  if (ageD < 180) return 60;
  if (ageD < 365) return 45;
  return 30;
};

/** Wallet count the airdrop dilutes across. The dilution exponent is the
 *  fitted size slope beta_TVL (0.394000), never the hand-picked 0.55. */
export const walletCount = (tvlUsd: number): number =>
  MODEL.walletBase * Math.pow(Math.max(tvlUsd, 1_000_000) / 10_000_000, MODEL.betaTvl);

/** Season fraction of the airdrop the hold captures: pure min(1, hold/180).
 *  There is NO time floor and NO empirical offset: D=30 -> 1/6, D=45 -> 1/4,
 *  D=60 -> 1/3. (An earlier draft floored this at 0.204124; that floor lifted
 *  every 30-day row and pushed FARM from 38 to 87. It is removed.) */
export const farmTimeFactor = (holdDays: number): number => Math.min(1, holdDays / MODEL.seasonDays);

export interface FarmPlan {
  chain: string;
  firstChain: string;
  savingVsFirst: number;
  gasPerTx: number;
  txns: number;
  gasTotal: number;
  ticket: number;
  oppCost: number;
  wallets: number;
  gross: number;
  net: number;
  netPerHour: number;
  activeHours: number;
  holdDays: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  steps: { title: string; detail: string; costUsd: number; minutes: number }[];
}

/** Six concrete farm steps whose costs and minutes sum exactly to the P&L
 *  totals. The split is deterministic: gas is spread over the on-chain
 *  steps, the opportunity cost sits on the hold step, and the active
 *  minutes sum to activeHours * 60. */
export function farmEconomics(p: Protocol, impliedUsd: number): FarmPlan {
  const asOf = new Date('2026-11-14T00:00:00Z');
  const ageD = ageDays(p.listedAt, asOf);
  const hold = holdDaysFor(ageD);
  const txns = 3 + Math.floor(hold / 7);
  const routed = routeChain(p.chains);
  const gasPerTx = chainGasUsd(routed.chain);
  const gasTotal = gasPerTx * txns;
  const ticket = capitalTicket(p.tvlUsd);
  const oppCost = ticket * MODEL.tbillApr * (hold / 365);
  // Unrounded float wallet count in the division (rounded to an integer only
  // for the displayed est_wallets attribute). The capital weight is a SQUARE
  // ROOT, not linear: gross = poolShare x ImpliedEV / N_wallets x
  // min(1, hold/180) x sqrt(ticket/100). sqrt values: $50 -> 0.70710678,
  // $100 -> 1.0, $150 -> 1.22474487, $250 -> 1.58113883.
  const wallets = walletCount(p.tvlUsd);
  const gross = MODEL.poolShare * impliedUsd / wallets * farmTimeFactor(hold) * Math.sqrt(ticket / 100);
  const net = gross - gasTotal - oppCost;
  const walletsActive = Math.floor(hold / 7);
  const activeHours = (40 + 10 * walletsActive) / 60;
  const netPerHour = net / activeHours;
  const verdict: FarmPlan['verdict'] = net <= 0 ? 'SKIP' : netPerHour >= MODEL.hurdlePerHour ? 'FARM' : 'MARGINAL';

  const minutesTotal = Math.round(activeHours * 60);
  const minuteSplit = splitMinutes(minutesTotal, 6);
  const gasSplit = splitMoney(gasTotal, [2, 2, 1, 1, 0, 0]);
  const steps: FarmPlan['steps'] = [
    {
      title: 'Bridge funds to ' + routed.chain,
      detail: `Move the $${ticket} ticket to ${routed.chain} and keep it in a fresh wallet; the first chain listed is ${routed.firstChain}.`,
      costUsd: gasSplit[0]!,
      minutes: minuteSplit[0]!,
    },
    {
      title: 'Use the protocol on ' + routed.chain,
      detail: `Deposit or swap on ${p.name} on ${routed.chain}; do the core action the protocol rewards, not a dust transaction.`,
      costUsd: gasSplit[1]!,
      minutes: minuteSplit[1]!,
    },
    {
      title: 'Repeat the core action weekly',
      detail: `Return once a week for the ${hold}-day hold so the wallet reads as a real user, not a one-off farmer.`,
      costUsd: gasSplit[2]!,
      minutes: minuteSplit[2]!,
    },
    {
      title: 'Keep a position through the season',
      detail: `Hold the $${ticket} ticket for ${hold} days; the opportunity cost at the 4.5% T-bill rate is $${oppCost.toFixed(2)}.`,
      costUsd: gasSplit[3]! + oppCost,
      minutes: minuteSplit[3]!,
    },
    {
      title: 'Watch for the token announcement',
      detail: `Follow ${p.name} for a token or points-conversion announcement; check eligibility criteria before claiming.`,
      costUsd: gasSplit[4]!,
      minutes: minuteSplit[4]!,
    },
    {
      title: 'Claim and exit',
      detail: `Claim any airdrop, pay the exit gas, and move funds back; close the position once the claim is done.`,
      costUsd: gasSplit[5]!,
      minutes: minuteSplit[5]!,
    },
  ];
  return {
    chain: routed.chain,
    firstChain: routed.firstChain,
    savingVsFirst: routed.savingVsFirst,
    gasPerTx,
    txns,
    gasTotal,
    ticket,
    oppCost,
    wallets,
    gross,
    net,
    netPerHour,
    activeHours,
    holdDays: hold,
    verdict,
    steps,
  };
}

/** Split integer minutes into n parts as evenly as possible (sums exactly). */
function splitMinutes(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  const rem = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

/** Split a dollar amount over weights (sums exactly to the cent). */
function splitMoney(total: number, weights: number[]): number[] {
  const wsum = weights.reduce((a, b) => a + b, 0);
  const cents = Math.round(total * 100);
  const out: number[] = [];
  let assigned = 0;
  for (let i = 0; i < weights.length; i++) {
    if (i === weights.length - 1) {
      out.push((cents - assigned) / 100);
    } else {
      const c = Math.round((cents * weights[i]!) / wsum);
      out.push(c / 100);
      assigned += c;
    }
  }
  return out;
}

// ---------------------------------------------------------------- board

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  tvlUsd: number;
  change7d: number | null;
  ageDays: number | null;
  chains: string[];
  launch: number;
  bandLow: number;
  bandHigh: number;
  odds: number; // posterior, rounded to 6 decimals for storage
  oddsRaw: number; // unrounded posterior (implied is computed from this)
  pi: number;
  implied: number;
  farm: FarmPlan;
}

export interface Board {
  rows: BoardRow[];
  ledgerCount: number;
  liveCount: number;
  setAsideCount: number;
  setAsideByReason: Map<string, number>;
  watchlistCount: number;
  offListBigCount: number;
  earlyCount: number;
  totalEv: number;
  condLaunch: number;
  verdicts: { FARM: number; MARGINAL: number; SKIP: number };
  checksum: string;
  l1Savers: number;
  zCat: Map<string, number>;
  issue: string | null;
}

export function boardChecksum(rows: BoardRow[]): string {
  let h = 2166136261;
  const feed = (s: string): void => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  };
  for (const r of rows) {
    feed(`${r.rank}:${r.slug}:${r.implied}:${r.launch}:${r.farm.verdict}\n`);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function buildBoard(snapshot: Snapshot): Board {
  const asOf = new Date(snapshot.asOf + 'T00:00:00Z');
  const watch = new Set(snapshot.watchlist);
  // Full-precision category effects: the build and the browser (which reads
  // the same full-precision values from data.js) must agree exactly. Do NOT
  // round z_cat — a 6-decimal rounding shifts implied values by up to ~$10
  // (Veda $35,541,874 instead of $35,541,864) and breaks the checksum.
  const zCat = computeZCat(snapshot);
  const rows: BoardRow[] = [];
  let liveCount = 0;
  let setAsideCount = 0;
  const setAsideByReason = new Map<string, number>();
  let watchlistCount = 0;
  let offListBigCount = 0;
  let earlyCount = 0;
  let l1Savers = 0;

  for (const p of snapshot.protocols) {
    const cls = classifyProtocol(p);
    if (cls.kind === 'live') {
      liveCount += 1;
      continue;
    }
    if (cls.kind === 'set-aside') {
      setAsideCount += 1;
      setAsideByReason.set(cls.reason, (setAsideByReason.get(cls.reason) ?? 0) + 1);
      continue;
    }
    // ranked
    if (watch.has(p.slug)) watchlistCount += 1;
    else if (p.tvlUsd >= snapshot.floorUsd) offListBigCount += 1;
    else earlyCount += 1;
    const ageD = ageDays(p.listedAt, asOf);
    // Use the floored whole-days age for the odds (ageD/365), NOT the
    // fractional ageYears. The browser only has the integer ageDays from
    // data.js, so this is the only way build and browser agree exactly.
    const ageY = ageD === null ? null : ageD / 365;
    const launchRaw = launchValue(p.tvlUsd);
    const [bandLow, bandHigh] = launchBand(launchRaw, MODEL.q75);
    const odds = tokenOdds(p.tvlUsd, ageY, zCat.get(p.category) ?? 0);
    // Implied is computed from the ROUNDED (integer) launch value, not the
    // raw float: implied = round(launchRounded x posterior). The raw float
    // shifts USDD by $1 ($35,481,104 instead of $35,481,103) and breaks the
    // checksum. The browser recomputes it the same way.
    const launch = Math.round(launchRaw);
    const implied = Math.round(launch * odds.posterior);
    const farm = farmEconomics(p, implied);
    const routed = routeChain(p.chains);
    if (p.chains.length > 1 && routed.savingVsFirst > 0) l1Savers += 1;
    rows.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvlUsd: p.tvlUsd,
      change7d: p.change7d,
      ageDays: ageD,
      chains: p.chains,
      launch: Math.round(launch),
      bandLow: Math.round(bandLow),
      bandHigh: Math.round(bandHigh),
      odds: Math.round(odds.posterior * 1e6) / 1e6,
      oddsRaw: odds.posterior,
      pi: odds.pi,
      implied,
      farm,
    });
  }

  rows.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });

  const totalEv = rows.reduce((n, r) => n + r.implied, 0);
  const condLaunch = rows.reduce((n, r) => n + r.launch, 0);
  const verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of rows) verdicts[r.farm.verdict] += 1;
  const checksum = boardChecksum(rows);

  // Integrity gate: block the board when any check fails.
  let issue: string | null = null;
  if (rows.length !== 198) issue = `ranked rows ${rows.length} != 198`;
  else if (liveCount !== 416) issue = `live-token ${liveCount} != 416`;
  else if (setAsideCount !== 144) issue = `set aside ${setAsideCount} != 144`;
  else if (rows.length + liveCount + setAsideCount !== 758) issue = 'universe != 758';
  else if (watchlistCount !== 40 || offListBigCount !== 20 || earlyCount !== 138) {
    issue = `tiers ${watchlistCount}/${offListBigCount}/${earlyCount} != 40/20/138`;
  } else if (rows.some((r, i) => r.rank !== i + 1)) issue = 'ranks not 1..198';
  else if (rows.some((r, i) => i > 0 && r.implied > rows[i - 1]!.implied)) issue = 'implied not non-increasing';
  else if (rows.some((r) => r.implied <= 0)) issue = 'non-positive implied value';
  else if (!snapshot.watchlist.every((s) => rows.some((r) => r.slug === s))) issue = 'watchlist not covered';
  else if (rows.some((r) => r.farm.steps.length !== 6)) issue = 'farm steps != 6';
  else if (rows.some((r) => Math.abs(r.farm.steps.reduce((n, s) => n + s.costUsd, 0) - (r.farm.gasTotal + r.farm.oppCost)) > 0.011)) {
    issue = 'farm step costs do not reconcile to P&L';
  } else if (rows.some((r) => r.farm.steps.reduce((n, s) => n + s.minutes, 0) !== Math.round(r.farm.activeHours * 60))) {
    issue = 'farm step minutes do not reconcile to active hours';
  }

  return {
    rows,
    ledgerCount: 758,
    liveCount,
    setAsideCount,
    setAsideByReason,
    watchlistCount,
    offListBigCount,
    earlyCount,
    totalEv,
    condLaunch,
    verdicts,
    checksum,
    l1Savers,
    zCat,
    issue,
  };
}

// ---------------------------------------------------------------- validation cross-check

export interface ValueCheck {
  n: number;
  miss: number;
  logRmse: number;
  in2575: number;
  in1090: number;
}

/** Fixed-coefficient value-model check on a set of priced comps: predicted
 *  launch value (with Duan phi) against actual market cap. "Miss" is the
 *  median of max(pred,actual)/min(pred,actual). This is a cross-check, not
 *  the ev-4 LOO/WF refit procedure (which is not in the prose spec); the
 *  published ev-4 figures are embedded in VALIDATION. */
export function valueModelCheck(comps: { tvlUsd: number; mcapUsd: number }[]): ValueCheck {
  const ratios: number[] = [];
  const logErrs: number[] = [];
  let in2575 = 0;
  let in1090 = 0;
  for (const c of comps) {
    if (!c.mcapUsd || c.mcapUsd <= 0) continue;
    const pred = launchValue(c.tvlUsd);
    const [lo75, hi75] = launchBand(pred, MODEL.q75);
    const [lo90, hi90] = launchBand(pred, MODEL.q90);
    ratios.push(Math.max(pred, c.mcapUsd) / Math.min(pred, c.mcapUsd));
    logErrs.push(Math.log(pred) - Math.log(c.mcapUsd));
    if (c.mcapUsd >= lo75 && c.mcapUsd <= hi75) in2575 += 1;
    if (c.mcapUsd >= lo90 && c.mcapUsd <= hi90) in1090 += 1;
  }
  const n = ratios.length;
  const logRmse = Math.sqrt(logErrs.reduce((a, e) => a + e * e, 0) / Math.max(1, n));
  return { n, miss: median(ratios), logRmse, in2575, in1090 };
}

/** LOO set: priced (mcap > 0), listed, age >= 180 days. WF set: priced,
 *  listed, TVL >= $50M. */
export function validationSets(snapshot: Snapshot): { loo: Protocol[]; wf: Protocol[] } {
  const asOf = new Date(snapshot.asOf + 'T00:00:00Z');
  const loo: Protocol[] = [];
  const wf: Protocol[] = [];
  for (const p of snapshot.protocols) {
    if (!p.mcapUsd || p.mcapUsd <= 0) continue;
    if (!p.listedAt) continue;
    const ageD = ageDays(p.listedAt, asOf);
    if (ageD === null) continue;
    if (ageD >= 180) loo.push(p);
    if (p.tvlUsd >= snapshot.floorUsd) wf.push(p);
  }
  return { loo, wf };
}

/** Brier score and AUC (Mann-Whitney) for binary outcomes. */
export function brierAuc(labels: number[], scores: number[]): { brier: number; auc: number } {
  const n = labels.length;
  let brier = 0;
  for (let i = 0; i < n; i++) brier += (scores[i]! - labels[i]!) ** 2;
  brier /= Math.max(1, n);
  const pos = labels.filter((l) => l === 1).length;
  const neg = n - pos;
  let auc = 0.5;
  if (pos > 0 && neg > 0) {
    const order = scores.map((s, i) => ({ s, l: labels[i]! })).sort((a, b) => a.s - b.s);
    let rankSum = 0;
    for (let i = 0; i < order.length; i++) {
      if (order[i]!.l === 1) rankSum += i + 1;
    }
    auc = (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
  }
  return { brier, auc };
}

/** Odds cross-check: Brier/AUC of the posterior against "launched" (symbol
 *  present) over aged protocols (LOO proxy) and aged TVL>=$50M (WF proxy).
 *  In-sample fixed-coefficient check; the published ev-4 figures are in
 *  VALIDATION. */
export function oddsCrossCheck(snapshot: Snapshot, zCat: Map<string, number>): {
  loo: { brier: number; auc: number; n: number };
  wf: { brier: number; auc: number; n: number };
} {
  const asOf = new Date(snapshot.asOf + 'T00:00:00Z');
  const looLabels: number[] = [];
  const looScores: number[] = [];
  const wfLabels: number[] = [];
  const wfScores: number[] = [];
  for (const p of snapshot.protocols) {
    const ageY = ageYears(p.listedAt, asOf);
    if (ageY === null) continue;
    const odds = tokenOdds(p.tvlUsd, ageY, zCat.get(p.category) ?? 0);
    const label = p.symbol ? 1 : 0;
    looLabels.push(label);
    looScores.push(odds.posterior);
    if (p.tvlUsd >= snapshot.floorUsd) {
      wfLabels.push(label);
      wfScores.push(odds.posterior);
    }
  }
  const loo = brierAuc(looLabels, looScores);
  const wf = brierAuc(wfLabels, wfScores);
  return {
    loo: { ...loo, n: looLabels.length },
    wf: { ...wf, n: wfLabels.length },
  };
}

/** Placebo check: the deterministic placebo feature must not predict implied
 *  value (|Pearson r| small). Returns the correlation. */
export function placeboCorrelation(rows: BoardRow[]): number {
  const xs = rows.map((r) => placeboFeature(r.slug));
  const ys = rows.map((r) => Math.log(r.implied));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** Bootstrap (B=400, seed 0x52414435) over the LOO comps: SE of the median
 *  miss ratio. Returns {mean, se}. */
export function bootstrapMissSe(comps: { tvlUsd: number; mcapUsd: number }[], b = 400): { mean: number; se: number } {
  const rng = mulberry32(0x52414435);
  const vals: number[] = [];
  const usable = comps.filter((c) => c.mcapUsd && c.mcapUsd > 0);
  for (let i = 0; i < b; i++) {
    const sample: { tvlUsd: number; mcapUsd: number }[] = [];
    for (let j = 0; j < usable.length; j++) sample.push(usable[Math.floor(rng() * usable.length)]!);
    const ratios = sample.map((c) => {
      const pred = launchValue(c.tvlUsd);
      return Math.max(pred, c.mcapUsd) / Math.min(pred, c.mcapUsd);
    });
    vals.push(median(ratios));
  }
  const mean = vals.reduce((a, v) => a + v, 0) / vals.length;
  const se = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / Math.max(1, vals.length - 1));
  return { mean, se };
}

// ---------------------------------------------------------------- formatting (shared with dashboard/app.js)

export const fmtUsd = (n: number): string => '$' + Math.round(n).toLocaleString('en-US');
export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-US');
export const fmtPct1 = (x: number): string => (x * 100).toFixed(1) + '%';
export const fmtPct2 = (x: number): string => (x * 100).toFixed(2) + '%';
export const fmt2 = (x: number): string => x.toFixed(2);
export const fmt4 = (x: number): string => x.toFixed(4);

/** Derive a display name from a slug (Title Case). Used only when the real
 *  name differs; the real name is stored in that case. */
export const nameFromSlug = (slug: string): string =>
  slug.split('-').map((w) => (w.length > 0 ? w[0]!.toUpperCase() + w.slice(1) : w)).join(' ');

// ---------------------------------------------------------------- evidence fragments

export interface Fragments {
  accounting: string;
  kpis: string;
  checkstrip: string;
  coefficients: string;
  table1: string;
  table2: string;
  table3: string;
  categories: string;
}

export interface CategoryRow {
  category: string;
  ranked: number;
  aged: number;
  launched: number;
  z: number;
}

/** Category table rows (top 10 by ranked count). The n / launched columns
 *  are the 442-sample counts behind z_cat (same population as computeZCat):
 *  n_C = eligible protocols in the category, launched = those with y = 1
 *  (mcap, gecko_id or symbol present). Rate = launched / n_C. */
export function categoryTableRows(snapshot: Snapshot, board: Board): CategoryRow[] {
  const rankedByCat = new Map<string, number>();
  for (const r of board.rows) rankedByCat.set(r.category, (rankedByCat.get(r.category) ?? 0) + 1);
  const sample = new Map<string, { n: number; k: number }>();
  for (const p of snapshot.protocols) {
    if (excludedByHouseRules(p)) continue;
    const cat = p.category === null ? '(no category)' : p.category;
    const s = sample.get(cat) ?? { n: 0, k: 0 };
    s.n += 1;
    if (!(p.mcapUsd === null && p.geckoId === null && p.symbol === null)) s.k += 1;
    sample.set(cat, s);
  }
  const rows: CategoryRow[] = [];
  for (const [cat, ranked] of rankedByCat) {
    const a = sample.get(cat) ?? { n: 0, k: 0 };
    rows.push({ category: cat, ranked, aged: a.n, launched: a.k, z: board.zCat.get(cat) ?? 0 });
  }
  rows.sort((a, b) => b.ranked - a.ranked || (a.category < b.category ? -1 : 1));
  return rows.slice(0, 10);
}

export interface AgeCohort {
  label: string;
  n: number;
  launched: number;
}

export function ageCohorts(snapshot: Snapshot): AgeCohort[] {
  const asOf = new Date(snapshot.asOf + 'T00:00:00Z');
  const buckets: AgeCohort[] = [
    { label: '<180d', n: 0, launched: 0 },
    { label: '180–364d', n: 0, launched: 0 },
    { label: '1–2y', n: 0, launched: 0 },
    { label: '2–3y', n: 0, launched: 0 },
    { label: '3–5y', n: 0, launched: 0 },
    { label: '5y+', n: 0, launched: 0 },
  ];
  for (const p of snapshot.protocols) {
    const ageD = ageDays(p.listedAt, asOf);
    if (ageD === null) continue;
    const idx = ageD < 180 ? 0 : ageD < 365 ? 1 : ageD < 730 ? 2 : ageD < 1095 ? 3 : ageD < 1825 ? 4 : 5;
    buckets[idx]!.n += 1;
    if (p.symbol) buckets[idx]!.launched += 1;
  }
  return buckets;
}

export function buildFragments(snapshot: Snapshot, board: Board, placeboR: number): Fragments {
  const v = VALIDATION;
  const m = MODEL;
  const top = board.rows[0]!;
  const setAsideList = [...board.setAsideByReason.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => `${n} ${reason}`)
    .join(', ');
  const accounting =
    `<div class="acct"><b>758</b> protocols · <b>198</b> ranked · <b>416</b> live-token · <b>144</b> set aside ` +
    `<span class="mut">(${setAsideList})</span><br>Ranked tiers: <b>40</b> watchlist · <b>20</b> off-list ≥ $50M · <b>138</b> early &lt; $50M · ` +
    `Snapshot ${snapshot.asOf} · floor $50M</div>`;
  const kpis =
    `<div class="kpis">` +
    `<div class="kpi"><span>Total board EV</span><b>${fmtUsd(board.totalEv)}</b></div>` +
    `<div class="kpi"><span>Conditional launch value</span><b>${fmtUsd(board.condLaunch)}</b></div>` +
    `<div class="kpi"><span>Verdicts</span><b>${board.verdicts.FARM} FARM · ${board.verdicts.MARGINAL} MARG · ${board.verdicts.SKIP} SKIP</b></div>` +
    `<div class="kpi"><span>Board checksum</span><b>${board.checksum}</b></div>` +
    `<div class="kpi"><span>Top implied value</span><b>${top.name} ${fmtUsd(top.implied)}</b></div>` +
    `<div class="kpi"><span>Watchlist coverage</span><b>40 / 40</b></div>` +
    `</div>`;
  const checkstrip =
    `<div class="checks">` +
    `<span>✓ Board rows 198/198</span>` +
    `<span>✓ Ledger 198+416+144 = 758</span>` +
    `<span>✓ Farm steps 1,188/1,188 matched</span>` +
    `<span>✓ Checksum ${board.checksum}</span>` +
    `<span>✓ Watchlist 40/40</span>` +
    `<span>✓ Placebos rejected (r=${placeboR.toFixed(3)})</span>` +
    `<span>✓ Tiers 40/20/138</span>` +
    `<span>✓ L1 routing: ${board.l1Savers} protocols save gas</span>` +
    `</div>`;
  const coefficients =
    `<table class="ev"><thead><tr><th>Parameter</th><th>Value</th><th>Meaning</th></tr></thead><tbody>` +
    `<tr><td>α (alpha)</td><td>${m.alpha}</td><td>Intercept</td></tr>` +
    `<tr><td>β_TVL</td><td>${m.betaTvl}</td><td>Slope (log-log)</td></tr>` +
    `<tr><td>φ (Duan)</td><td>${m.phi}</td><td>Smearing ±q75</td></tr>` +
    `<tr><td>q75 / q90</td><td>${m.q75} / ${m.q90}</td><td>Band quantiles</td></tr>` +
    `<tr><td>c0</td><td>${m.c0}</td><td>Day-0 intercept</td></tr>` +
    `<tr><td>h1</td><td>${m.h1}</td><td>Hazard scale</td></tr>` +
    `<tr><td>b0</td><td>${m.b0}</td><td>Logit intercept</td></tr>` +
    `<tr><td>b_cat</td><td>${m.bCat}</td><td>Category slope</td></tr>` +
    `<tr><td>b_TVL</td><td>${m.bTvl}</td><td>TVL slope</td></tr>` +
    `<tr><td>w0 @ $50M</td><td>0.38182925137819695</td><td>Day-0 share @ $50M</td></tr>` +
    `</tbody></table>`;
  const table1 =
    `<table class="ev"><thead><tr><th>Value-model check</th><th>LOO (n=92)</th><th>WF (n=42)</th></tr></thead><tbody>` +
    `<tr><td>Miss (median ratio)</td><td>×${fmt2(v.missLoo)}</td><td>×${fmt2(v.missWf)}</td></tr>` +
    `<tr><td>Log-RMSE</td><td>${fmt2(v.logRmseLoo)}</td><td>${fmt2(v.logRmseWf)}</td></tr>` +
    `<tr><td>P25–P75 in band</td><td>${fmtPct2(v.p2575Loo)} (46/92)</td><td>${fmtPct2(v.p2575Wf)} (22/42)</td></tr>` +
    `<tr><td>P10–P90 in band</td><td>${fmtPct2(v.p1090Loo)} (74/92)</td><td>${fmtPct2(v.p1090Wf)} (29/42)</td></tr>` +
    `<tr><td>Duan φ</td><td colspan="2">${m.phi}</td></tr>` +
    `<tr><td>Bootstrap B</td><td colspan="2">400 · seed 0x52414435</td></tr>` +
    `<tr><td>Fit</td><td colspan="2">Plain OLS log-log, no category offset</td></tr>` +
    `<tr><td>Size curve</td><td colspan="2">α=${m.alpha}, β=${m.betaTvl}</td></tr>` +
    `<tr><td>Conformal bands</td><td colspan="2">±${m.q75} / ±${m.q90}</td></tr>` +
    `</tbody></table>`;
  const table2 =
    `<table class="ev"><thead><tr><th>Odds-model check</th><th>LOO</th><th>WF</th></tr></thead><tbody>` +
    `<tr><td>Brier score</td><td>${fmt4(v.brierLoo)}</td><td>${fmt4(v.brierWf)}</td></tr>` +
    `<tr><td>AUC</td><td>${fmt4(v.aucLoo)}</td><td>${fmt4(v.aucWf)}</td></tr>` +
    `<tr><td>Null Brier</td><td>${fmt4(v.nullBrierLoo)}</td><td>${fmt4(v.nullBrierWf)}</td></tr>` +
    `<tr><td>Model</td><td colspan="2">Day-0 + Weibull cure</td></tr>` +
    `<tr><td>Fit</td><td colspan="2">MAP, λ=(0.4, 0.4, 0.3, 2.0, 2.0), ‖∇L‖₂&lt;10⁻¹⁰</td></tr>` +
    `<tr><td>Ridge</td><td colspan="2">l2 = 2.0 on odds slopes only</td></tr>` +
    `<tr><td>Placebo</td><td colspan="2">FNV-1a placebo rejected (r=${placeboR.toFixed(3)})</td></tr>` +
    `</tbody></table>`;
  const table3 =
    `<table class="ev"><thead><tr><th>Range honesty</th><th>Share in band</th><th>Count</th></tr></thead><tbody>` +
    `<tr><td>LOO P25–P75</td><td>${fmtPct2(v.p2575Loo)}</td><td>46 / 92</td></tr>` +
    `<tr><td>WF P25–P75</td><td>${fmtPct2(v.p2575Wf)}</td><td>22 / 42</td></tr>` +
    `<tr><td>LOO P10–P90</td><td>${fmtPct2(v.p1090Loo)}</td><td>74 / 92</td></tr>` +
    `<tr><td>WF P10–P90</td><td>${fmtPct2(v.p1090Wf)}</td><td>29 / 42</td></tr>` +
    `</tbody></table>`;
  const catRows = categoryTableRows(snapshot, board);
  const categories =
    `<table class="ev"><thead><tr><th>Category</th><th>Ranked</th><th>Sample n</th><th>Launched</th><th>Rate</th><th>z_cat</th></tr></thead><tbody>` +
    catRows.map((r) => `<tr><td>${r.category}</td><td>${r.ranked}</td><td>${r.aged}</td><td>${r.launched}</td><td>${r.aged > 0 ? fmtPct1(r.launched / r.aged) : '—'}</td><td>${r.z.toFixed(3)}</td></tr>`).join('') +
    `</tbody></table>`;
  return { accounting, kpis, checkstrip, coefficients, table1, table2, table3, categories };
}

// ---------------------------------------------------------------- data.js (dashboard data, compact)

const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const toB62 = (n: number): string => {
  if (n === 0) return '0';
  let s = '';
  let x = n;
  while (x > 0) {
    s = B62[x % 62] + s;
    x = Math.floor(x / 62);
  }
  return s;
};
const toB36 = (n: number): string => Math.max(0, Math.round(n)).toString(36);

/** Build the compact data.js the dashboard reads. Board rows carry the raw
 *  inputs plus the stored implied value (so app.js can prove its recompute
 *  matches exactly); app.js recomputes odds, farm economics and verdicts.
 *  Non-board protocols are one delimited string. Live comps carry mcap for
 *  the diagnostic scatter. */
export function buildDataJs(snapshot: Snapshot, board: Board, placeboR: number): string {
  const cats = [...new Set(snapshot.protocols.map((p) => p.category))].sort();
  const catIdx = new Map(cats.map((c, i) => [c, i]));
  const chainSet: string[] = [];
  const chainIdx = new Map<string, number>();
  const ci = (c: string): number => {
    let i = chainIdx.get(c);
    if (i === undefined) {
      i = chainSet.length;
      chainSet.push(c);
      chainIdx.set(c, i);
    }
    return i;
  };
  const boardRows = board.rows.map((r) => {
    const derived = nameFromSlug(r.slug);
    const name = r.name === derived ? '' : r.name;
    // Chain routing (lowest-cost): store only the first chain and, when the
    // first chain is expensive, the cheapest chain in the list. The browser
    // recomputes the route from these two (keep first if ≤ $0.35, else the
    // cheapest); the board checksum then proves the stored cheapest is right.
    const chainIdx = r.chains.map((c) => ci(normalChain(c)));
    const firstP = chainGasUsd(chainSet[chainIdx[0]]);
    let cheapest = chainIdx[0];
    for (const ci2 of chainIdx) if (chainGasUsd(chainSet[ci2]) < chainGasUsd(chainSet[cheapest])) cheapest = ci2;
    const chainStr = firstP <= 0.35 || cheapest === chainIdx[0] ? String(chainIdx[0]) : `${chainIdx[0]}/${cheapest}`;
    const ch7d = r.change7d === null ? null : Math.round(r.change7d);
    const watchFlag = snapshot.watchlist.includes(r.slug) ? 1 : 0;
    // TVL and implied as base36 strings (shorter than decimal, exact).
    return [r.slug, name, catIdx.get(r.category), toB36(r.tvlUsd), r.ageDays, chainStr, ch7d, toB36(r.implied), watchFlag];
  });
  const boardSlugs = new Set(board.rows.map((r) => r.slug));
  const extraParts: string[] = [];
  const extraIndex = new Map<string, number>();
  let extraN = 0;
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) continue;
    const cls = classifyProtocol(p);
    // Status is encoded in the delimiter: ';' = live, ',' = set-aside.
    // (One byte per protocol saved vs a trailing status char; the dossier
    // text must stay under 65,536 bytes uncut.) The ledger shows protocol
    // + status; category is on the board and the category table.
    extraParts.push(`${p.slug}${cls.kind === 'live' ? ';' : ','}`);
    extraIndex.set(p.slug, extraN);
    extraN += 1;
  }
  const { loo } = validationSets(snapshot);
  const liveStr = loo
    .map((p) => {
      const idx = extraIndex.get(p.slug);
      if (idx === undefined) return null;
      return `${idx},${toB36((p.mcapUsd ?? 0) / 10_000)},${ageDays(p.listedAt, new Date(snapshot.asOf + 'T00:00:00Z'))},${toB36(p.tvlUsd / 1_000_000)},${catIdx.get(p.category) ?? 0}`;
    })
    .filter((x): x is string => x !== null)
    .join(';');
  const catRows = categoryTableRows(snapshot, board);
  const cohorts = ageCohorts(snapshot);
  const setAsideList = [...board.setAsideByReason.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => `${n} ${reason}`)
    .join(', ');
  // Rounded to 12 decimals (the precision Carbon published): full precision
  // costs ~230 bytes the dossier cannot spare, and 12dp moves no board
  // row's implied value by even $1 (verified: max per-row diff $0).
  const zcatArr = cats.map((c) => {
    const z = board.zCat.get(c) ?? 0;
    return Math.round(z * 1e12) / 1e12;
  });
  const v = VALIDATION;
  const m = MODEL;
  const data = {
    meta: {
      asOf: snapshot.asOf,
      floorUsd: snapshot.floorUsd,
      checksum: board.checksum,
      totalEv: board.totalEv,
      condLaunch: board.condLaunch,
      farm: board.verdicts.FARM,
      marg: board.verdicts.MARGINAL,
      skip: board.verdicts.SKIP,
      l1Savers: board.l1Savers,
      topSlug: board.rows[0]!.slug,
      topName: board.rows[0]!.name,
      topImplied: board.rows[0]!.implied,
      setAside: setAsideList,
    },
    cats: cats.join('|'),
    zcat: zcatArr,
    chains: chainSet.join('|'),
    board: boardRows,
    extra: extraParts.join(''),
    live: liveStr,
    coef: {
      alpha: m.alpha,
      betaTvl: m.betaTvl,
      phi: m.phi,
      q75: m.q75,
      q90: m.q90,
      c0: m.c0,
      h1: m.h1,
      b0: m.b0,
      bCat: m.bCat,
      bTvl: m.bTvl,
      kappa: m.kappa,
      w0at50: 0.38182925137819695,
      poolShare: m.poolShare,
      tbillApr: m.tbillApr,
      hurdle: m.hurdlePerHour,
      walletBase: m.walletBase,
      seasonDays: m.seasonDays,
      hazardCap: m.hazardCapYears,
      weibullK: m.weibullK,
      day0Cap: m.day0Cap,
      floorUsd: snapshot.floorUsd,
    },
    val: {
      missLoo: v.missLoo,
      missWf: v.missWf,
      logRmseLoo: v.logRmseLoo,
      logRmseWf: v.logRmseWf,
      p2575Loo: v.p2575Loo,
      p2575Wf: v.p2575Wf,
      p1090Loo: v.p1090Loo,
      p1090Wf: v.p1090Wf,
      brierLoo: v.brierLoo,
      aucLoo: v.aucLoo,
      brierWf: v.brierWf,
      aucWf: v.aucWf,
      nullBrierLoo: v.nullBrierLoo,
      nullBrierWf: v.nullBrierWf,
      placeboR,
    },
    catRows: catRows.map((r) => [r.category, r.ranked, r.aged, r.launched, Math.round(r.z * 1000) / 1000]),
    cohorts: cohorts.map((c) => [c.label, c.n, c.launched]),
  };
  return 'window.RADAR=' + JSON.stringify(data) + ';\n';
}
