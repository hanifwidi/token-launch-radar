// Snapshot packing: lossless, auditable. The dashboard payload keeps every
// identity and ledger reason derivable, exact numeric rows for the 442
// eligible observations the models use, and exact names where they matter.
// Encoding is dictionary + base36 integers; decoding lives in dashboard/core.js
// and returns the original numbers before any fitting happens.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../dashboard/core.js');

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[]; }

const codepoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const b36 = (n: number): string => n.toString(36);

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const days = (Date.parse(asOf + 'T00:00:00Z') - Date.parse(listedAt + 'T00:00:00Z')) / 86400000;
  if (!Number.isInteger(days) || days < 0) throw new Error('invalid listed_at ' + listedAt);
  return days;
}

export function packSnapshot(snap: Snapshot): Record<string, unknown> {
  const protocols = [...snap.protocols].sort((a, b) => codepoint(a.slug, b.slug));
  const watchSet = new Set(snap.watchlist);
  const cats = [...new Set(protocols.map((p) => p.category ?? 'Uncategorized'))].sort(codepoint);
  const catIndex = new Map(cats.map((c, i) => [c, i]));
  const enriched = protocols.map((p, i) => {
    const category = p.category ?? 'Uncategorized';
    const marker = p.symbol !== null || p.gecko_id !== null;
    const watch = watchSet.has(p.slug);
    const reason = core.exclusionReason(p.name, category);
    const eligible = watch || reason === null;
    return { p, i, category, marker, watch, reason, eligible };
  });
  const chainNames = [...new Set(enriched.filter((e) => e.eligible && !e.marker).flatMap((e) => e.p.chains))].sort(codepoint);
  const chainIndex = new Map(chainNames.map((c, i) => [c, i]));
  const names: string[] = [];
  for (const e of enriched) {
    const fallback = core.humanName(e.p.slug);
    if (e.p.name === fallback) continue;
    const ranked = e.eligible && !e.marker;
    const peer = e.eligible && e.p.mcap_usd !== null && e.p.mcap_usd > 0;
    const reasonDiffers = core.exclusionReason(fallback, e.category) !== e.reason;
    if (ranked || peer || reasonDiffers) names.push(b36(e.i) + ':' + e.p.name);
  }
  const rows: string[] = [];
  for (const e of enriched) {
    if (!e.eligible) continue;
    const age = ageDays(snap.as_of, e.p.listed_at);
    let growth = '';
    if (e.p.change_7d !== null) {
      const scaled = Math.round(e.p.change_7d * 10000);
      if (scaled / 10000 !== e.p.change_7d) throw new Error('growth not exact at scale 10000: ' + e.p.slug);
      growth = b36(scaled);
    }
    const chains = e.marker ? '' : e.p.chains.map((c) => b36(chainIndex.get(c) as number)).join('.');
    rows.push([b36(e.i), b36(e.p.tvl_usd), age === null ? '' : b36(age),
      e.p.mcap_usd === null ? '' : b36(e.p.mcap_usd), growth, chains].join(','));
  }
  // Compact keys: d=as_of f=floor g=growth scale c=categories h=chains
  // s=slugs t=tags (category*4 + marker*2 + watch, base36 pairs) n=name
  // exceptions r=eligible numeric rows. Decoder: dashboard/core.js.
  return {
    v: 1, d: snap.as_of, f: snap.floor_usd, g: 10000,
    c: cats.join('|'), h: chainNames.join('|'),
    s: protocols.map((p) => p.slug).join(' '),
    t: enriched.map((e) => b36((catIndex.get(e.category) as number) * 4 + (e.marker ? 2 : 0) + (e.watch ? 1 : 0)).padStart(2, '0')).join(''),
    n: names.join('|'),
    r: rows.join(';'),
  };
}

export function dataJs(payload: Record<string, unknown>): string {
  return 'globalThis.RADAR_DATA=' + JSON.stringify(payload) + ';\n';
}
