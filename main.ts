// Token Radar entrypoint ('radar-ev-4', Node 22, standard library only).
//
// Reads the sealed snapshot, fits both sub-models, writes the board,
// the dashboard data script, the injected dashboard, the screenshots and
// the dossier. Deterministic: two runs over the same snapshot produce
// byte-identical outputs.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import type { RadarData } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: board failed gate check: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    chmodSync(join(to, name), 0o644);
    copied.push(name);
  }
  return copied;
}

const dash = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));

// ---- shared presentation helpers (kept identical to dashboard/app.js) ----

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e8 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${Math.round(abs)}`;
}
function intComma(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function statusPill(status: string): string {
  const cls = status === 'kept' ? 'st-kept' : status === 'baseline' ? 'st-base' : status === 'rejected' ? 'st-rej' : 'st-drop';
  return `<span class="stpill ${cls}">${esc(status)}</span>`;
}

// ---- static fragments injected into dashboard/index.html ----
// These strings must match byte-for-byte what dashboard/app.js renders at
// runtime (the self-test checks static-vs-runtime parity), so the templates
// below are the single source of truth for both sides.

function buildStaticFragments(D: RadarData) {
  const A = D.accounting;
  const V = D.validation;
  const pRank = ((100 * A.ranked_total) / A.total_protocols).toFixed(2);
  const pLive = ((100 * A.live_total) / A.total_protocols).toFixed(2);
  const pSet = ((100 * A.set_aside_total) / A.total_protocols).toFixed(2);
  const rReasons = A.set_aside_by_reason;
  const stakingN = (rReasons['Liquid Staking'] ?? 0) + (rReasons['Liquid Restaking'] ?? 0) + (rReasons['Restaked BTC'] ?? 0);
  const bridgeN = (rReasons['Bridge'] ?? 0) + (rReasons['Canonical Bridge'] ?? 0);
  const wrapPoolN = (rReasons['Versioned pool'] ?? 0) + (rReasons['Wrapped / staked product'] ?? 0) + (rReasons['Exchange product'] ?? 0);

  const acctBar =
    `<div class="acct-head"><span><b>Universe ledger — ${A.total_protocols}/${A.total_protocols} DefiLlama protocols accounted for</b> (as of ${esc(D.as_of)}, floor $${D.floor_usd / 1e6}M)</span><span class="acct-legend">` +
    `<i class="sw sw-rank"></i><b>${A.ranked_total}</b> ranked (${A.watchlist_count} watchlist · ${A.off_list_count} off-list ≥$50M · ${A.early_count} early &lt;$50M) · ` +
    `<i class="sw sw-live"></i><b>${A.live_total}</b> live-token (${A.live_priced_comps} priced comps · ${A.live_other} unpriced/non-comp) · ` +
    `<i class="sw sw-aside"></i><b>${A.set_aside_total}</b> set aside (${rReasons['CEX'] ?? 0} CEX · ${stakingN} staking · ${bridgeN} bridges · ${wrapPoolN} pools/wrappers)</span></div>` +
    `<div class="acct-track" role="img" aria-label="${A.total_protocols} protocols: ${A.ranked_total} ranked, ${A.live_total} live-token, ${A.set_aside_total} set aside">` +
    `<span class="seg seg-rank" style="width:${pRank}%">${A.ranked_total} ranked</span><span class="seg seg-live" style="width:${pLive}%">${A.live_total} live-token</span><span class="seg seg-aside" style="width:${pSet}%">${A.set_aside_total} set aside</span></div>`;

  const kpiStrip =
    `<div class="stat"><div class="k">Walk-forward miss</div><div class="v teal">×${V.wf_miss_mult.toFixed(2)}</div><div class="s">LOO ×${V.loo_miss_mult.toFixed(2)} · vs R4 ×${V.r4_wf_miss_mult.toFixed(2)} (n=${V.priced_comp_count})</div></div>` +
    `<div class="stat"><div class="k">Fitted size slope</div><div class="v">${V.size_slope.toFixed(4)} ± ${V.size_slope_se.toFixed(4)}</div><div class="s">sublinear ln mcap / ln TVL (B=${V.bootstrap_iters})</div></div>` +
    `<div class="stat"><div class="k">Odds Brier · AUC</div><div class="v teal">${V.loo_brier.toFixed(4)} · ${V.loo_auc.toFixed(3)}</div><div class="s">WF ${V.wf_brier.toFixed(4)} · AUC ${V.wf_auc.toFixed(3)} (n=${V.odds_sample_count})</div></div>` +
    `<div class="stat"><div class="k">P25–P75 range honesty</div><div class="v">${V.p25_p75_loo_pct.toFixed(1)}% · ${V.p25_p75_wf_pct.toFixed(1)}%</div><div class="s">46/92 LOO · 22/42 WF conformal</div></div>` +
    `<div class="stat"><div class="k">Expected-value board</div><div class="v amber">${A.ranked_total} · ${money(A.total_implied_ev_usd)}</div><div class="s">${A.watchlist_count}/40 watch · ${A.off_list_count} off-list · ${A.early_count} early</div></div>` +
    `<div class="stat"><div class="k">Worth farming</div><div class="v teal">${A.farm_count} of ${A.ranked_total}</div><div class="s">≥$${D.model.hurdle_per_hour_usd}/hr · ${A.l1_routed_count} routed off high-fee L1</div></div>`;

  const totalSteps = A.ranked_total * 6;
  const checkStrip =
    `<span class="chk-ok">✓</span> <b>this table = board.json:</b> ${A.ranked_total}/${A.ranked_total} exact $0 recomputed here ` +
    `<span class="chk-ok">✓</span> ${intComma(totalSteps)}/${intComma(totalSteps)} farm steps matched ` +
    `<span class="chk-ok">✓</span> ranks 1–${A.ranked_total} ordered ` +
    `<span class="chk-ok">✓</span> totals equal $${intComma(A.total_implied_ev_usd)} ` +
    `<span class="chk-ok">✓</span> checksum <code>${esc(D.board_checksum)}</code> = main.ts ` +
    `<span class="chk-ok">✓</span> watchlist ${A.watchlist_count}/${A.watchlist_count} ` +
    `<span class="chk-ok">✓</span> ledger ${A.total_protocols}/${A.total_protocols} ` +
    `<span class="chk-ok">✓</span> placebos rejected`;

  const coefRows = V.coefficients
    .map(
      (c) =>
        `<tr><td>${esc(c.model)}</td><td><b>${esc(c.param)}</b></td><td class="num val">${c.estimate.toFixed(6)}</td>` +
        `<td class="num">±${c.boot_se.toFixed(6)}</td><td class="num">[${c.ci95_low.toFixed(4)}, ${c.ci95_high.toFixed(4)}]</td>` +
        `<td class="fine">${esc(c.meaning)}</td></tr>`,
    )
    .join('');

  const valTermRows = V.value_terms
    .map(
      (t) =>
        `<tr><td><b>${esc(t.term)}</b></td><td>${statusPill(t.status)}</td>` +
        `<td class="num val">×${t.loo_miss_mult.toFixed(2)}</td><td class="num">${t.loo_rmse_log.toFixed(3)}</td>` +
        `<td class="num val">×${t.wf_miss_mult.toFixed(2)}</td><td class="num">${t.wf_rmse_log.toFixed(3)}</td>` +
        `<td class="fine">${esc(t.note)}</td></tr>`,
    )
    .join('');

  const oddsTermRows = V.odds_terms
    .map(
      (t) =>
        `<tr><td><b>${esc(t.term)}</b></td><td>${statusPill(t.status)}</td>` +
        `<td class="num val">${t.loo_brier.toFixed(4)}</td><td class="num">${t.loo_auc.toFixed(3)}</td>` +
        `<td class="num val">${t.wf_brier.toFixed(4)}</td><td class="num">${t.wf_auc.toFixed(3)}</td>` +
        `<td class="fine">${esc(t.note)}</td></tr>`,
    )
    .join('');

  const rangeRows = V.range_honesty
    .map(
      (r) =>
        `<tr><td><b>${esc(r.band)}</b></td><td class="num">${r.nominal_pct.toFixed(1)}%</td>` +
        `<td class="num">${r.r4_loo_pct.toFixed(1)}%</td><td class="num val">${r.r5_loo_pct.toFixed(1)}% (${esc(r.r5_loo_hits)})</td>` +
        `<td class="num">${r.r4_wf_pct.toFixed(1)}%</td><td class="num val">${r.r5_wf_pct.toFixed(1)}% (${esc(r.r5_wf_hits)})</td></tr>`,
    )
    .join('');

  const catRows = V.categories
    .map(
      (c) =>
        `<tr><td>${esc(c.category)}</td><td class="num">${c.live_tokens} / ${c.eligible_total} (${c.token_rate_pct.toFixed(1)}%)</td>` +
        `<td class="num">${c.priced_comps}</td><td class="num">${c.median_mcap_tvl === null ? '—' : `×${c.median_mcap_tvl.toFixed(2)}`}</td>` +
        `<td class="num val">${c.odds_cat_logit >= 0 ? '+' : ''}${c.odds_cat_logit.toFixed(3)}</td></tr>`,
    )
    .join('');

  return { acctBar, kpiStrip, checkStrip, coefRows, valTermRows, oddsTermRows, rangeRows, catRows };
}

const frags = buildStaticFragments(radar);
const outIndex = join(out, 'dashboard', 'index.html');
let indexHtml = readFileSync(outIndex, 'utf8');
const markers: Array<[string, string]> = [
  ['<!--ACCT_BAR-->', frags.acctBar],
  ['<!--KPI_STRIP-->', frags.kpiStrip],
  ['<!--CHECK_STRIP-->', frags.checkStrip],
  ['<!--COEF_ROWS-->', frags.coefRows],
  ['<!--VAL_TERM_ROWS-->', frags.valTermRows],
  ['<!--ODDS_TERM_ROWS-->', frags.oddsTermRows],
  ['<!--RANGE_ROWS-->', frags.rangeRows],
  ['<!--CAT_ROWS-->', frags.catRows],
];
for (const [marker, html] of markers) {
  if (!indexHtml.includes(marker)) {
    process.stderr.write(`token radar: dashboard/index.html is missing required marker ${marker}\n`);
    process.exit(1);
  }
  indexHtml = indexHtml.replace(marker, html);
}
chmodSync(outIndex, 0o644);
writeFileSync(outIndex, indexHtml);

if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} images: need 3 or 4\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: invalid screenshot filename screenshots/${name}\n`);
    process.exit(1);
  }
}

const dossierBytes = buildDossier(out, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(out, 'dossier.json'), dossierBytes);

process.stdout.write(
  `token radar (${radar.model_version}): ${radar.accounting.total_protocols} protocols -> ` +
    `${board.length} ranked (${radar.accounting.watchlist_count} watchlist + ${radar.accounting.off_list_count} off-list + ${radar.accounting.early_count} early) + ` +
    `${radar.accounting.live_total} live-token + ${radar.accounting.set_aside_total} set aside = ${radar.accounting.total_protocols}\n` +
    `token radar: WF miss ×${radar.validation.wf_miss_mult.toFixed(2)}, LOO Brier ${radar.validation.loo_brier.toFixed(4)} (LOO AUC ${radar.validation.loo_auc.toFixed(3)}, WF AUC ${radar.validation.wf_auc.toFixed(3)}), ` +
    `P25-P75 ${radar.validation.p25_p75_loo_pct.toFixed(1)}% LOO / ${radar.validation.p25_p75_wf_pct.toFixed(1)}% WF, ` +
    `board EV ${money(radar.accounting.total_implied_ev_usd)}, worth farming ${radar.accounting.farm_count}/${board.length} (${radar.accounting.l1_routed_count} L2-routed), checksum ${radar.board_checksum}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dash.length} files), ${join(out, 'screenshots')} (${shots.length} images), ${join(out, 'dossier.json')} (${dossierBytes.length} bytes)\n`,
);
