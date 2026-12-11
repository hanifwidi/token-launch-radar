// Token Radar — radar-ev-4 (Option B) entry point.
// Reads the sealed snapshot, builds the ranked board, writes board.json and
// the dashboard data, copies the dashboard and screenshots to the output
// directory, injects the static evidence fragments into the page, and writes
// the dossier with the kit's buildDossier. Node standard library only.
//
// Usage: node main.ts [snapshot.json] [output-dir]
// Defaults: /input/snapshot.json (else ./snapshot.json) and /output (else ./output).

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import {
  buildBoard,
  buildDataJs,
  buildFragments,
  loadSnapshot,
  placeboCorrelation,
  validationSets,
  valueModelCheck,
  oddsCrossCheck,
  bootstrapMissSe,
  fmtUsd,
} from './lib/model.ts';

const REPO_DIR = dirname(fileURLToPath(import.meta.url));
const MAX_SCREENSHOT_BYTES = 524288;
const MAX_DOSSIER_BYTES = 1572864; // 1.5 MiB, the gate's cap

function resolvePaths(): { snapshotPath: string; outDir: string } {
  const snapArg = process.argv[2];
  const outArg = process.argv[3];
  const snapshotPath =
    snapArg ?? (existsSync('/input/snapshot.json') ? '/input/snapshot.json' : join(REPO_DIR, 'snapshot.json'));
  const outDir = outArg ?? (existsSync('/output') ? '/output' : join(REPO_DIR, 'output'));
  return { snapshotPath, outDir };
}

function main(): void {
  const { snapshotPath, outDir } = resolvePaths();
  const snapshot = loadSnapshot(snapshotPath);
  const board = buildBoard(snapshot);
  if (board.issue) {
    console.error(`boardIssue: ${board.issue}`);
    process.exit(1);
  }
  const placeboR = placeboCorrelation(board.rows);
  const fragments = buildFragments(snapshot, board, placeboR);

  const outDash = join(outDir, 'dashboard');
  const outShots = join(outDir, 'screenshots');
  mkdirSync(outDash, { recursive: true });
  mkdirSync(outShots, { recursive: true });

  // board.json: the ranked board with a concrete six-step farm plan per row.
  const boardJson = {
    rows: board.rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      rank: r.rank,
      implied_value_usd: r.implied,
      farm_steps: r.farm.steps.map((s) => `${s.title}: ${s.detail}`),
    })),
  };
  writeFileSync(join(outDir, 'board.json'), JSON.stringify(boardJson, null, 2) + '\n', 'utf8');

  // dashboard data (compact; app.js recomputes odds and farm economics).
  writeFileSync(join(outDash, 'data.js'), buildDataJs(snapshot, board, placeboR), 'utf8');

  // dashboard page: inject the eight static evidence fragments.
  const htmlSrc = readFileSync(join(REPO_DIR, 'dashboard', 'index.html'), 'utf8');
  const fragMap: Record<string, string> = {
    ACCOUNTING: fragments.accounting,
    KPIS: fragments.kpis,
    CHECKSTRIP: fragments.checkstrip,
    COEFFICIENTS: fragments.coefficients,
    TABLE1: fragments.table1,
    TABLE2: fragments.table2,
    TABLE3: fragments.table3,
    CATEGORIES: fragments.categories,
  };
  let html = htmlSrc;
  for (const [key, frag] of Object.entries(fragMap)) {
    const marker = `<!--FRAG:${key}-->`;
    if (!html.includes(marker)) {
      console.error(`index.html is missing the ${marker} placeholder`);
      process.exit(1);
    }
    html = html.replace(marker, frag);
  }
  writeFileSync(join(outDash, 'index.html'), html, 'utf8');
  copyFileSync(join(REPO_DIR, 'dashboard', 'app.css'), join(outDash, 'app.css'));
  copyFileSync(join(REPO_DIR, 'dashboard', 'app.js'), join(outDash, 'app.js'));

  // screenshots: exactly four, each at most 512 KiB. When they are not ready
  // yet (first build, before the headless capture), write the board and the
  // dashboard and stop before the dossier so the page can be rendered.
  const shotSrcDir = join(REPO_DIR, 'screenshots');
  const shotNames = existsSync(shotSrcDir)
    ? readdirSync(shotSrcDir).filter((n) => !n.startsWith('.')).sort()
    : [];
  const validShots = shotNames.filter((n) => {
    const st = statSync(join(shotSrcDir, n));
    return st.isFile() && st.size <= MAX_SCREENSHOT_BYTES;
  });
  if (validShots.length !== 4) {
    console.log(`board: ${board.rows.length} rows, checksum ${board.checksum}, total EV ${fmtUsd(board.totalEv)}`);
    console.log(`verdicts: ${board.verdicts.FARM} FARM / ${board.verdicts.MARGINAL} MARGINAL / ${board.verdicts.SKIP} SKIP`);
    console.log(`screenshots: ${validShots.length}/4 ready — dossier skipped (capture the screenshots, then rebuild)`);
    return;
  }
  for (const n of validShots) copyFileSync(join(shotSrcDir, n), join(outShots, n));

  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  if (dossier.length > MAX_DOSSIER_BYTES) {
    console.error(`dossier is ${dossier.length} bytes, over the 1.5 MiB gate cap`);
    process.exit(1);
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const dossierText = JSON.parse(new TextDecoder().decode(dossier)) as { text: string };
  const uncut = !dossierText.text.includes('lines not shown') && !dossierText.text.includes('Cut at');

  console.log(`board: ${board.rows.length} rows, checksum ${board.checksum}, total EV ${fmtUsd(board.totalEv)}`);
  console.log(`verdicts: ${board.verdicts.FARM} FARM / ${board.verdicts.MARGINAL} MARGINAL / ${board.verdicts.SKIP} SKIP`);
  console.log(`top 5: ${board.rows.slice(0, 5).map((r) => `${r.name} ${fmtUsd(r.implied)}`).join(' · ')}`);
  console.log(`dossier: ${dossier.length} bytes, text ${new TextEncoder().encode(dossierText.text).length} bytes, uncut=${uncut}`);
  const { loo, wf } = validationSets(snapshot);
  const looCheck = valueModelCheck(loo.map((p) => ({ tvlUsd: p.tvlUsd, mcapUsd: p.mcapUsd ?? 0 })));
  const wfCheck = valueModelCheck(wf.map((p) => ({ tvlUsd: p.tvlUsd, mcapUsd: p.mcapUsd ?? 0 })));
  const odds = oddsCrossCheck(snapshot, board.zCat);
  const boot = bootstrapMissSe(loo.map((p) => ({ tvlUsd: p.tvlUsd, mcapUsd: p.mcapUsd ?? 0 })));
  console.log(
    `value cross-check (fixed coefficients): LOO miss x${looCheck.miss.toFixed(2)} log-RMSE ${looCheck.logRmse.toFixed(3)} ` +
      `P25-75 ${looCheck.in2575}/${looCheck.n} P10-90 ${looCheck.in1090}/${looCheck.n}; ` +
      `WF miss x${wfCheck.miss.toFixed(2)} log-RMSE ${wfCheck.logRmse.toFixed(3)} ` +
      `P25-75 ${wfCheck.in2575}/${wfCheck.n} P10-90 ${wfCheck.in1090}/${wfCheck.n}`,
  );
  console.log(
    `odds cross-check (fixed coefficients): LOO Brier ${odds.loo.brier.toFixed(4)} AUC ${odds.loo.auc.toFixed(3)} (n=${odds.loo.n}); ` +
      `WF Brier ${odds.wf.brier.toFixed(4)} AUC ${odds.wf.auc.toFixed(3)} (n=${odds.wf.n})`,
  );
  console.log(`bootstrap LOO miss: mean x${boot.mean.toFixed(3)} SE ${boot.se.toFixed(3)}; placebo r=${placeboR.toFixed(4)}`);
}

main();
