// Node-side helpers: pack the sealed snapshot into dashboard/data.js and shape board.json rows.
// The packing is lossless for every field the dashboard engine reads; dashboard/core.js decodes it.
import Radar from '../dashboard/core.js';

export interface Snapshot {
  as_of: string;
  floor_usd: number;
  protocols: any[];
  watchlist: string[];
}

const REASONS = [
  'wrapped/staked/bridge category',
  'versioned name',
  'wrapped/staked name',
  'exchange product',
];

export function packSnapshot(snap: Snapshot, metrics?: any): string {
  const protocols = [...snap.protocols].sort((a, b) =>
    a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
  const watch = new Set(snap.watchlist);
  const cats: string[] = [];
  const chainNames: string[] = [];
  const catIdx = (c: string | null) => {
    const key = c ?? 'null';
    let i = cats.indexOf(key);
    if (i < 0) { cats.push(key); i = cats.length - 1; }
    return i;
  };
  const chainIdx = (c: string) => {
    let i = chainNames.indexOf(c);
    if (i < 0) { chainNames.push(c); i = chainNames.length - 1; }
    return i;
  };
  let ids = '';
  let prev = '';
  let code = '';
  const num: string[] = [];
  const names: string[] = [];
  const chainRows: string[] = [];
  for (const p of protocols) {
    let keep = 0;
    while (keep < prev.length && keep < p.slug.length && prev[keep] === p.slug[keep]) keep++;
    ids += (ids ? ' ' : '') + keep.toString(36) + ':' + p.slug.slice(keep);
    prev = p.slug;
    const reason = Radar.exclusionReason(p);
    const eligible = reason === null;
    const marker = Radar.hasMarker(p);
    const rc = eligible ? 0 : REASONS.indexOf(reason) + 1;
    code += (rc * 4 + (eligible ? 2 : 0) + (marker ? 1 : 0)).toString(36).padStart(2, '0');
    if (eligible) {
      const b36s = (x: number) => x < 0 ? '-' + Math.abs(x).toString(36) : x.toString(36);
      const listed = p.listed_at === null ? '-' :
        Math.round((Date.parse(p.listed_at + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000).toString(36);
      const mcap = p.mcap_usd === null ? '-' : b36s(Math.round(p.mcap_usd));
      const change = p.change_7d === null || marker ? '-' :
        b36s(Math.round(p.change_7d * 10000));
      num.push([catIdx(p.category).toString(36), Math.round(p.tvl_usd).toString(36),
        mcap, listed, change].join(','));
      if (!marker) {
        const title = p.slug.split('-')
          .map((w: string) => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
        names.push(title === p.name ? '' : p.name);
        chainRows.push(p.chains.map((c: string) => chainIdx(c).toString(36)).join('.'));
      }
    }
  }
  const data = {
    v: 2,
    asOf: snap.as_of,
    floor: snap.floor_usd,
    cats: cats.join('|'),
    chainNames: chainNames.join('|'),
    ids,
    code,
    reasons: REASONS,
    num: num.join(';'),
    names: names.join('|'),
    chains: chainRows.join(';'),
    watch: snap.watchlist.map((w: string) => protocols.findIndex((p: any) => p.slug === w).toString(36)).join('.'),
  };
  return 'window.RADAR_DATA = ' + JSON.stringify(data) + ';\n' +
    'window.RADAR_METRICS = ' + JSON.stringify(metrics || null, (k, v) =>
      typeof v === 'number' ? Number(v.toPrecision(7)) : v) + ';\n' +
    'if (typeof module !== "undefined" && module.exports) module.exports = window.RADAR_DATA;\n';
}

export function boardRows(built: any): any[] {
  return built.rows.map((r: any) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    chain: r.econ.chain ?? r.chain,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    listed_at: r.listed_at,
    watchlist: r.watch,
    conditional_value_usd: r.cond,
    propensity: r.prop,
    implied_value_usd: r.implied,
    band50_usd: r.band50,
    band80_usd: r.band80,
    bootstrap_rank_median: r.bootMedian,
    bootstrap_rank_p10: r.bootP10,
    bootstrap_rank_p90: r.bootP90,
    bootstrap_top10_of_128: r.bootTop10,
    peer_count_same_category: r.peerN,
    peer_cross_category: r.peerCross,
    verdict: r.econ.verdict,
    model_verdict: 'MODEL ' + r.econ.verdict,
    route_readiness: r.readiness,
    capital_usd: r.C,
    hold_days: r.H,
    active_minutes: r.econ.minutes,
    gross_usd: r.econ.gross,
    cost_usd: r.econ.cost,
    net_usd: r.econ.net,
    net_per_hour_usd: r.econ.netHour,
    pool_breakeven: r.econ.poolBE,
    pool_hurdle: r.econ.poolHurdle,
    crowd_multiplier_max: r.econ.crowdMax,
    farm_steps: r.steps.map((s: any) => s.text),
    farm_step_minutes: r.steps.map((s: any) => s.minutes),
    farm_step_costs_usd: r.steps.map((s: any) => s.cost),
  }));
}

export { Radar };

// Nested evaluation metrics (Node-side; injected into data.js as RADAR_METRICS so the page
// displays computed evidence without recomputing 8k nested fits in the browser).
const rmse = (e: number[]) => Math.sqrt(e.reduce((t, v) => t + v * v, 0) / e.length);

function innerCvRmse(rows: any[], fit: any): number {
  const P = Radar.xyOf(rows);
  let errs: number[] = [];
  for (let f = 0; f < 10; f++) {
    const te = P.filter((_: any, i: number) => i % 10 === f);
    const tr = P.filter((_: any, i: number) => i % 10 !== f);
    const b = fit(tr);
    errs.push(...te.map(([x, y]: number[]) => y - b[0] - b[1] * x));
  }
  return rmse(errs);
}

export function valueEval(peers: any[]): any {
  const P = Radar.xyOf(peers);
  const looErr: number[] = [];
  peers.forEach((p: any, i: number) => {
    const tr = peers.filter((_: any, j: number) => j !== i);
    const fit = innerCvRmse(tr, Radar.huber) <= innerCvRmse(tr, Radar.ols)
      ? Radar.huber : Radar.ols;
    const b = fit(Radar.xyOf(tr));
    looErr.push(P[i][1] - b[0] - b[1] * P[i][0]);
  });
  const baseErr = peers.map((p: any, i: number) => {
    const tr = peers.filter((_: any, j: number) => j !== i);
    const medMult = Radar.median(tr.map((q: any) =>
      Math.log(q.mcap_usd) - Math.log(q.tvl_usd / Radar.FLOOR)));
    return P[i][1] - (P[i][0] + medMult);
  });
  let cov50 = 0, cov80 = 0;
  peers.forEach((p: any, i: number) => {
    const tr = P.filter((_: any, j: number) => j !== i);
    const inner = tr.map((pt: number[], k: number) => {
      const b = Radar.huber(tr.filter((_: any, j: number) => j !== k));
      return pt[1] - b[0] - b[1] * pt[0];
    }).sort((a: number, b: number) => a - b);
    const qq = (x: number) => inner[Math.floor(x * inner.length)];
    if (looErr[i] >= qq(0.25) && looErr[i] <= qq(0.75)) cov50++;
    if (looErr[i] >= qq(0.10) && looErr[i] <= qq(0.90)) cov80++;
  });
  const known = peers.filter((p: any) => p.listed_at !== null);
  const ctr = known.filter((p: any) => p.listed_at <= '2025-01-23');
  const cte = known.filter((p: any) => p.listed_at > '2025-01-23');
  const cfit = innerCvRmse(ctr, Radar.huber) <= innerCvRmse(ctr, Radar.ols)
    ? Radar.huber : Radar.ols;
  const cb = cfit(Radar.xyOf(ctr));
  const cohortErr = cte.map((p: any) =>
    Math.log(p.mcap_usd) - cb[0] - cb[1] * Math.log(p.tvl_usd / Radar.FLOOR));
  const medMult = Radar.median(ctr.map((q: any) =>
    Math.log(q.mcap_usd) - Math.log(q.tvl_usd / Radar.FLOOR)));
  const cohortBase = cte.map((p: any) =>
    Math.log(p.mcap_usd) - (Math.log(p.tvl_usd / Radar.FLOOR) + medMult));
  return {
    looRmse: rmse(looErr), looBase: rmse(baseErr),
    medianMiss: Radar.median(looErr.map((v: number) => Math.exp(Math.abs(v)))),
    cov50, cov80, cohortN: [ctr.length, cte.length],
    cohortRmse: rmse(cohortErr), cohortBase: rmse(cohortBase),
    cohortPick: cfit === Radar.huber ? 'Huber' : 'OLS',
  };
}

export function cvBrier(rows: any[], kind: string): number {
  let oof = new Array(rows.length);
  for (let f = 0; f < 5; f++) {
    const idx = rows.map((_: any, i: number) => i).filter((i: number) => i % 5 === f);
    const tr = rows.filter((_: any, i: number) => i % 5 !== f);
    const ps = Radar.predictProp(tr, idx.map((i: number) => rows[i]), kind);
    idx.forEach((i: number, k: number) => oof[i] = ps[k]);
  }
  return oof.reduce((t: number, v: number, i: number) =>
    t + (v - (rows[i].marker ? 1 : 0)) ** 2, 0) / rows.length;
}

// Cohort diagnostic on the list handed to the selector: known-age rows sorted age
// descending (slug ascending on ties); cutoff age at index max(0, floor(0.6n)-1);
// train age >= cutoff, test age < cutoff. No nested selection inside the diagnostic.
export function cohortBrier(rows: any[], kind: string): number {
  const known = rows.filter((p: any) => p.ageDays !== null)
    .sort((a: any, b: any) => b.ageDays - a.ageDays ||
      (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const cut = known[Math.max(0, Math.floor(0.6 * known.length) - 1)].ageDays;
  const tr = known.filter((p: any) => p.ageDays >= cut);
  const te = known.filter((p: any) => p.ageDays < cut);
  const ps = Radar.predictProp(tr, te, kind);
  return ps.reduce((t: number, v: number, i: number) =>
    t + (v - (te[i].marker ? 1 : 0)) ** 2, 0) / te.length;
}

// Candidate menu in order base -> category -> growth ('nocat'/'full'/'growth' kinds).
// A candidate replaces the current choice only if BOTH its inner pooled Brier and its
// cohort Brier are strictly smaller at full precision; selection always continues to
// the next candidate (no early return after the first improvement).
export function selectKind(rows: any[]): string {
  let chosen = 'nocat';
  let chosenInner = cvBrier(rows, chosen);
  let chosenCohort = cohortBrier(rows, chosen);
  for (const kind of ['full', 'growth']) {
    const inner = cvBrier(rows, kind);
    const cohort = cohortBrier(rows, kind);
    if (inner < chosenInner && cohort < chosenCohort) {
      chosen = kind;
      chosenInner = inner;
      chosenCohort = cohort;
    }
  }
  return chosen;
}

const KIND_NAME: Record<string, string> = { nocat: 'base', full: 'category', growth: 'growth' };

export function propEval(elig: any[]): any {
  let oof = new Array(elig.length), base = new Array(elig.length);
  const picks: string[] = [];
  for (let f = 0; f < 5; f++) {
    const idx = elig.map((_: any, i: number) => i).filter((i: number) => i % 5 === f);
    const tr = elig.filter((_: any, i: number) => i % 5 !== f);
    const kind = selectKind(tr);
    picks.push(KIND_NAME[kind]);
    const ps = Radar.predictProp(tr, idx.map((i: number) => elig[i]), kind);
    const q = (tr.filter((p: any) => p.marker).length + 0.5) / (tr.length + 1);
    idx.forEach((i: number, k: number) => { oof[i] = ps[k]; base[i] = q; });
  }
  const brier = (a: number[]) => a.reduce((t: number, v: number, i: number) =>
    t + (v - (elig[i].marker ? 1 : 0)) ** 2, 0) / elig.length;
  let wins = 0, pairs = 0;
  oof.forEach((sc: number, i: number) => oof.forEach((sd: number, j: number) => {
    if (elig[i].marker && !elig[j].marker) {
      pairs++; wins += sc > sd ? 1 : sc === sd ? 0.5 : 0;
    }
  }));
  const known = elig.filter((p: any) => p.listed_at !== null);
  // Outer cohort train stays in age-descending (slug-ascending) order; the selector's
  // inner folds follow that list order, per the exact procedure.
  const ctr = known.filter((p: any) => p.listed_at <= '2025-07-28')
    .sort((a: any, b: any) => b.ageDays - a.ageDays ||
      (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const cte = known.filter((p: any) => p.listed_at > '2025-07-28');
  const ckind = selectKind(ctr);
  const cps = Radar.predictProp(ctr, cte, ckind);
  const cq = (ctr.filter((p: any) => p.marker).length + 0.5) / (ctr.length + 1);
  const cbrier = (a: number[]) => a.reduce((t: number, v: number, i: number) =>
    t + (v - (cte[i].marker ? 1 : 0)) ** 2, 0) / cte.length;
  return {
    brier: brier(oof), base: brier(base), auc: wins / pairs, picks,
    cohortN: [ctr.length, cte.length], cohortBrier: cbrier(cps),
    cohortBase: cbrier(cte.map(() => cq)), cohortPick: KIND_NAME[ckind],
  };
}
