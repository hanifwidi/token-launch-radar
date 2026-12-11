// Build entrypoint: snapshot -> model -> dashboard data + dossier + checks.
// Usage: node main.ts [snapshot.json]   (default: kit input snapshot)
//        node main.ts --check [snapshot.json]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard, ASSUMPTIONS, type Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const snapPath = args.find((a) => !a.startsWith('--'))
  ?? join(root, '..', 'makefun-token-radar-kit-new', 'token-radar-01-kit', 'input', 'snapshot.json');
const snap = JSON.parse(readFileSync(snapPath, 'utf8')) as Snapshot;
const { rows, ledger, value, odds } = buildBoard(snap);

const r2 = (x: number) => Math.round(x * 100) / 100;
const data = {
  meta: {
    asOf: snap.as_of, source: snap.source, floor: snap.floor_usd,
    total: snap.protocols.length, watchlist: snap.watchlist, ledger,
  },
  model: {
    alpha: value.fit.alpha, beta: value.fit.beta, gamma: value.fit.gamma,
    keepGrowth: value.keepGrowth, peers: value.metrics.n,
    value: value.metrics, odds: odds.metrics, oddsCoef: odds.fit.coef,
    assumptions: ASSUMPTIONS,
  },
  // Compact rows: step labels and the action binding are regenerated in
  // app.js from category + chain; costs stay as computed by the model.
  rows: rows.map((r) => ({
    slug: r.slug, name: r.name, cat: r.category, tvl: r.tvl,
    ch7: r.change7d, age: r.ageDays, watch: r.watch,
    cond: Math.round(r.conditional), prop: Math.round(r.propensity * 1e5) / 1e5,
    implied: Math.round(r.implied),
    farm: {
      chain: r.farm.chain, capital: r.farm.capital, hold: r.farm.holdDays,
      wallets: r.farm.wallets, gross: r2(r.farm.gross),
      steps: r.farm.steps.map((s) => [s.txs, r2(s.cost), s.minutes]),
      cost: r2(r.farm.totalCost), net: r2(r.farm.net),
      hours: r.farm.activeHours, perHour: r2(r.farm.netPerHour), verdict: r.farm.verdict,
    },
  })),
  totals: {
    implied: rows.reduce((s, r) => s + Math.round(r.implied), 0),
    conditional: rows.reduce((s, r) => s + Math.round(r.conditional), 0),
    farm: rows.filter((r) => r.farm.verdict === 'FARM').length,
    marginal: rows.filter((r) => r.farm.verdict === 'MARGINAL').length,
    skip: rows.filter((r) => r.farm.verdict === 'SKIP').length,
  },
};

function verify(d: typeof data): string[] {
  const fails: string[] = [];
  const slugs = new Set(d.rows.map((r) => r.slug));
  if (slugs.size !== d.rows.length) fails.push('duplicate slugs');
  for (const id of d.meta.watchlist) if (!slugs.has(id)) fails.push(`watchlist missing: ${id}`);
  if (d.meta.ledger.ranked + d.meta.ledger.liveToken + d.meta.ledger.setAside !== d.meta.total)
    fails.push('ledger does not sum to snapshot total');
  for (let i = 1; i < d.rows.length; i++)
    if (d.rows[i]!.implied > d.rows[i - 1]!.implied + 0.01) fails.push(`ranking broken at ${i}`);
  const sum = d.rows.reduce((s, r) => s + r.implied, 0);
  if (Math.abs(sum - d.totals.implied) > 1) fails.push('implied total mismatch');
  for (const r of d.rows) {
    if (Math.abs(r.cond * r.prop - r.implied) > Math.max(1, r.implied * 0.001))
      fails.push(`implied != cond x prop: ${r.slug}`);
    for (const s of r.farm.steps) if ((s[1] as number) < 0) fails.push(`negative step cost: ${r.slug}`);
    const stepSum = r.farm.steps.reduce((s, x) => s + (x[1] as number), 0);
    if (Math.abs(stepSum - r.farm.cost) > 0.05) fails.push(`farm cost != step sum: ${r.slug}`);
    if (Math.abs(r.farm.gross - r.farm.cost - r.farm.net) > 0.05) fails.push(`net mismatch: ${r.slug}`);
  }
  return fails;
}

function gate(): void {
  const fails = verify(data);
  // Mutation tests: each corruption must be detected.
  const mut = structuredClone(data);
  mut.rows[0]!.implied += 1_000_000;
  if (verify(mut).length === 0) fails.push('mutation: EV change not detected');
  const mut2 = structuredClone(data);
  mut2.rows = mut2.rows.filter((r) => r.slug !== mut2.meta.watchlist[0]);
  if (verify(mut2).length === 0) fails.push('mutation: watchlist deletion not detected');
  const mut3 = structuredClone(data);
  [mut3.rows[0], mut3.rows[5]] = [mut3.rows[5]!, mut3.rows[0]!];
  if (verify(mut3).length === 0) fails.push('mutation: wrong ranking not detected');
  // Metrics recompute from per-observation records to display precision.
  const v = value.records;
  const rmse = Math.sqrt(v.reduce((s, r) => s + (r.y - r.pred) ** 2, 0) / v.length);
  if (Math.abs(rmse - value.metrics.looRmse) > 1e-12) fails.push('value LOO RMSE does not recompute');
  const o = odds.records;
  const brier = o.reduce((s, r) => s + (r.pred - r.y) ** 2, 0) / o.length;
  if (Math.abs(brier - odds.metrics.brier) > 1e-12) fails.push('odds Brier does not recompute');
  // Detail derivation equals evaluator for every row.
  for (const r of rows)
    if (Math.abs(Math.exp(r.derivation.logPred) - r.conditional) > 0.01)
      fails.push(`derivation mismatch: ${r.slug}`);
  const negSteps = rows.reduce((s, r) => s + r.farm.steps.filter((x) => x.cost < 0).length, 0);
  console.log(JSON.stringify({
    rows: rows.length, ledger, totals: data.totals,
    alpha: value.fit.alpha, beta: value.fit.beta, keepGrowth: value.keepGrowth,
    valueMetrics: value.metrics, oddsMetrics: odds.metrics, oddsCoef: odds.fit.coef,
    negativeSteps: negSteps, fails,
  }, null, 1));
  if (fails.length) { console.error('GATE FAIL'); process.exit(1); }
  console.log('GATE PASS');
}

if (checkOnly) {
  gate();
} else {
  mkdirSync(join(root, 'output'), { recursive: true });
  // One-line generated data: keeps dossier text budget for authored source.
  writeFileSync(join(root, 'dashboard', 'data.js'), `window.DATA=${JSON.stringify(data)};\n`);
  writeFileSync(join(root, 'output', 'board.json'), JSON.stringify({
    data, valueRecords: value.records, oddsRecords: odds.records,
  }, null, 1));
  gate();
  const dossier = buildDossier(root, { text_max_bytes: 65536 });
  writeFileSync(join(root, 'output', 'dossier.json'), dossier);
  const parsed = JSON.parse(Buffer.from(dossier).toString('utf8'));
  console.log(`dossier bytes=${dossier.length} text bytes=${Buffer.byteLength(parsed.text, 'utf8')} images=${parsed.images.length} cut=${parsed.text.includes('[Cut at')}`);
}
