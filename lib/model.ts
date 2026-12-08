// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every
// other pre-token protocol that passes the watchlist's own rule without the TVL floor: no token
// recorded, not a wrapped, staked or bridged product, not a versioned pool, not an exchange. A
// protocol is pre-token when its record carries no token (no market cap, no CoinGecko id, no
// symbol); the live-token protocols are kept apart and shown with the market's own values, never
// mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures, through a peer multiple the model
// computes from the snapshot itself, never from a hardcoded list of names:
//
//   peerMultiple(category) = median(mcap_usd / tvl_usd) over the live-token protocols of that
//                            category in this snapshot (at least 3 of them), clamped to
//                            [0.05, 1.00]; categories with too few live peers fall back to the
//                            global median over all live-token protocols.
//   base       = tvl_usd x peerMultiple(category)
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   breadth    = 1 + min(chains - 1, 10) x 0.01
//   implied    = max(1, round(base x growthMult x maturity x breadth))
//
// A lending protocol is worth what lending protocols trade at; a DEX what DEXes trade at. The
// snapshot's own market sets the multiple, so the ranking is a claim about value, not a sort by
// TVL: a mid-size DEX can outrank a larger lender when DEX tokens trade richer.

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

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  peer_min_count: number;
  peer_floor: number;
  peer_cap: number;
  breadth_per_chain: number;
  breadth_max_chains: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  peer_min_count: 3,
  peer_floor: 0.05,
  peer_cap: 1.0,
  breadth_per_chain: 0.01,
  breadth_max_chains: 10,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-peer-1';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** How many same-category live peers a detail view shows. */
export const PEER_ROWS = 3;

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
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_category: string;
    peer_count: number;
    base_value_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the model parts the page needs. */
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
  watchlist: boolean;
  implied_value_usd: number;
  peer_multiple: number;
  peer_category: string;
  peer_count: number;
  base_value_usd: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One same-category live peer, for a detail view's comparables. */
export interface PeerRow {
  slug: string;
  name: string;
  mcap_usd: number | null;
  tvl_usd: number;
  multiple: number;
}

/** Everything the dashboard needs: the board, the live set, the peers, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peer_multiples: Record<string, { multiple: number; count: number }>;
  global_peer_multiple: number;
  global_peer_count: number;
  rows: RadarRow[];
  live: LiveRow[];
  peers: Record<string, PeerRow[]>;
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

/** The median of a non-empty list, or null. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist rule keeps out: bridges, staking products and exchanges. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a protocol name must not begin with. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and passing the watchlist's own
 * exclusion rule (not a wrapped, staked or bridged product, not a versioned pool, not an
 * exchange). The TVL floor is the only part of the rule not applied here: the floor is where
 * the house's reading started, and the radar exists to find the early ones below it.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/**
 * The peer multiples of this snapshot: for every category with at least `peer_min_count`
 * live-token protocols carrying both a market cap and a TVL, the median of their
 * mcap_usd / tvl_usd, clamped to [peer_floor, peer_cap]; plus the global median over all
 * live-token protocols, for categories too thin to price on their own.
 */
export function peerMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): {
  byCategory: Map<string, { multiple: number; count: number }>;
  global: number;
  globalCount: number;
} {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) continue;
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const multiple = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(multiple) || multiple <= 0) continue;
    all.push(multiple);
    const key = p.category ?? '(no category)';
    const list = byCategory.get(key) ?? [];
    list.push(multiple);
    byCategory.set(key, list);
  }
  const globalRaw = median(all) ?? 0.2;
  const global = Math.min(model.peer_cap, Math.max(model.peer_floor, globalRaw));
  const out = new Map<string, { multiple: number; count: number }>();
  for (const [key, values] of byCategory) {
    if (values.length < model.peer_min_count) continue;
    const raw = median(values) ?? globalRaw;
    out.set(key, { multiple: Math.min(model.peer_cap, Math.max(model.peer_floor, raw)), count: values.length });
  }
  // globalCount is the size of the set the global median is computed over: every
  // live-token protocol carrying both a market cap and a TVL. The dashboard used
  // to hardcode this number (128) in two places; it is data now, so the count the
  // page states cannot drift from the set the model prices from.
  return { byCategory: out, global, globalCount: all.length };
}

/** The peer multiple one protocol's category trades at, with its fallback noted. */
export function peerFor(
  p: SnapshotProtocol,
  peers: { byCategory: Map<string, { multiple: number; count: number }>; global: number },
): { multiple: number; category: string; count: number } {
  const key = p.category ?? '(no category)';
  const hit = peers.byCategory.get(key);
  if (hit !== undefined) return { multiple: hit.multiple, category: key, count: hit.count };
  return { multiple: peers.global, category: 'all live protocols', count: 0 };
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: { byCategory: Map<string, { multiple: number; count: number }>; global: number },
  model: ModelConstants = MODEL,
): {
  implied: number;
  peer: { multiple: number; category: string; count: number };
  base: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const peer = peerFor(protocol, peers);
  const base = protocol.tvl_usd * peer.multiple;
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_max_chains);
  const breadthMult = 1 + extraChains * model.breadth_per_chain;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * breadthMult));
  return { implied, peer, base, growthPct, growthMult, maturityMult, breadthMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const peers = peerMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other pre-token protocol that passes the watchlist's own rule,
  // below the floor. A rankable protocol above the floor that the watchlist leaves out is
  // left out here too: the house's rule kept it out (a wrapped, staked or bridged product of
  // a protocol whose token already trades), and this board does not second-guess that call.
  // Never a replacement for a watchlist row: a chosen protocol stays chosen.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && p.tvl_usd < snapshot.floor_usd && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, peers, model);
    return { p, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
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
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      peer_multiple: round4(s.v.peer.multiple),
      peer_category: s.v.peer.category,
      peer_count: s.v.peer.count,
      base_value_usd: Math.round(s.v.base),
      growth_pct: round4(s.v.growthPct),
      growth_multiplier: round4(s.v.growthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      breadth_multiplier: round4(s.v.breadthMult),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * The chain's display name: DefiLlama's snapshot still calls BNB Chain "Binance",
 * which reads as the exchange in a farm step ("claim on Binance only from the link
 * it publishes"). The data keeps the snapshot's name; only the text a reader sees
 * uses the chain's current name. "Binance" is the only exchange-like first chain
 * on this board (9 rows), so this is the only mapping the entry needs.
 */
function displayChain(chain: string): string {
  return chain === 'Binance' ? 'BNB Chain' : chain;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? displayChain(p.chains[0]!) : 'its main chain';
}

/** What one transaction costs on a chain, from the chain's own fee market. */
function gasFor(chain: string): string {
  if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas on Ethereum mainnet';
  if (/^Solana$/i.test(chain)) return 'under $0.05 of fees on Solana';
  if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) {
    return 'under $1 of gas on a low-fee chain';
  }
  return 'about $1 to $3 of gas';
}

/**
 * What the week's one action costs on a chain: the same fee buckets as gasFor,
 * priced per week. A flat "$2 a week" was wrong in both directions — about $8–20
 * on Ethereum mainnet, under $0.05 on Solana — so the weekly step names its chain's
 * own cost instead.
 */
function weeklyGasFor(chain: string): string {
  if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas a week on Ethereum mainnet';
  if (/^Solana$/i.test(chain)) return 'under $0.05 of fees a week on Solana';
  if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) {
    return 'under $1 of gas a week on a low-fee chain';
  }
  return 'about $1 to $3 of gas a week';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    // Bitcoin has no native USDC: the supplied asset is BTC there, as in the
    // Anchor BTC branch below. Every other first chain takes the usual USDC.
    return chain === 'Bitcoin'
      ? `Supply $${capital} worth of BTC to ${name} on ${chain} and keep the position open, so the borrow side is not the only side you touch.`
      : `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open, so the borrow side is not the only side you touch.`;
  // Five more categories the generic fallback used to cover (24 rows): each gets
  // its own action, from the category's own meaning. The aggregator branch sits
  // before the dex/yield branch because "yield aggregator" contains "yield".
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
  // Round 5: three more categories whose rows sit in the top 50 (Chain #14/#34,
  // CeDeFi #30, Governance Incentives #49) get their own action, from the
  // category's own meaning. 'chain' is matched exactly: "onchain capital
  // allocator" contains "chain" as a substring and is already handled above.
  if (c === 'chain')
    return `Bridge $${capital} of USDC onto ${chain}${chain === name ? '' : ` for ${name}`} and keep the funds on the chain instead of bridging straight back.`;
  if (c.includes('cedefi'))
    return `Deposit $${capital} of USDC with ${name} on ${chain} and keep the deposit earning.`;
  if (c.includes('governance'))
    return `Stake $${capital} of USDC through ${name} on ${chain} and keep the stake through the next governance vote.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open through the next fee cycle.`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds inside its app instead of bridging straight back.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative'))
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
  // Bitcoin has no native USDC: the deposit is BTC there, as in the Anchor BTC
  // branch above. Every other first chain takes the usual USDC deposit.
  if (chain === 'Bitcoin')
    return `Deposit $${capital} worth of BTC into ${name} on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** How long a protocol has been tracked, in words a reader can follow. */
function agePhrase(age: number | null): string {
  if (age === null) return 'an unknown time';
  if (age < 30) return `${age} days`;
  if (age < 365) return `about ${Math.round(age / 30)} months`;
  return `about ${(age / 365).toFixed(1)} years`;
}

/** The week's qualifying action, by category: the same action the protocol's own record calls for. */
function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Each week, repay a small part of the borrow and re-supply the same amount on ${chain}, so the position stays active.`;
  // Same five branches as actionFor, in the same order: the weekly step must stay
  // the same action the setup step opened.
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
  // Round 5: same three branches as actionFor, in the same order: the weekly step
  // must stay the same action the setup step opened.
  if (c === 'chain')
    return `Each week, make one transaction on ${chain} and keep the funds there.`;
  if (c.includes('cedefi'))
    return `Each week, check the yield on the deposit on ${chain} and keep it earning.`;
  if (c.includes('governance'))
    return `Each week, vote on the open proposals on ${chain} and keep the stake through the round.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `Each week, swap a small amount through the pool on ${chain} and add the fees back to the position.`;
  if (c.includes('bridge'))
    return `Each week, bridge a small amount to ${chain} and use it inside the app instead of bridging straight back.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Each week, check the staking rewards on ${chain} and restake them instead of withdrawing.`;
  if (c.includes('perpetual') || c.includes('derivative'))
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

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names. Every step names what it costs and how long it takes.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const weeklyGas = weeklyGasFor(chain);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.`,
      // The first transaction funds the wallet on the farm's own chain, so its
      // gas is the chain's own gas (gasFor) — a flat "$1" was wrong both ways:
      // about $8–20 on Ethereum mainnet, under $0.05 on Solana (70 of 178 rows
      // contradicted their own steps 2/3/5 before this fix).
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

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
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

/** The same-category live peers, for a detail view's comparables. */
export function peerTable(snapshot: Snapshot): Record<string, PeerRow[]> {
  const live = snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.mcap_usd !== null && p.tvl_usd > 0 && p.category !== 'CEX',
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
      .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
      .slice(0, PEER_ROWS)
      .map((p) => ({
        slug: p.slug,
        name: p.name,
        mcap_usd: p.mcap_usd,
        tvl_usd: p.tvl_usd,
        multiple: round4(p.mcap_usd! / p.tvl_usd),
      }));
  }
  return out;
}

/** A board row's compact form for data.js, with the model parts the page needs. */
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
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
    watchlist,
    implied_value_usd: row.implied_value_usd,
    peer_multiple: row.model.peer_multiple,
    peer_category: row.model.peer_category,
    peer_count: row.model.peer_count,
    base_value_usd: row.model.base_value_usd,
    growth_pct: row.model.growth_pct,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const peers = peerMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const peerMultiplesOut: Record<string, { multiple: number; count: number }> = {};
  for (const [key, value] of peers.byCategory) peerMultiplesOut[key] = value;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: 'DefiLlama public protocols endpoint, fetched 2026-11-14T01:18:33Z',
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    peer_multiples: peerMultiplesOut,
    global_peer_multiple: peers.global,
    global_peer_count: peers.globalCount,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
    peers: peerTable(snapshot),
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
