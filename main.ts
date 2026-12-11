// Token Radar entrypoint. Sandbox contract: read snapshot.json from
// MAKEFUN_INPUT_DIR (default /input), write board.json, dashboard/,
// screenshots/ and dossier.json under MAKEFUN_OUTPUT_DIR (default /output).
// The repo (MAKEFUN_BOT_DIR, default this file's directory) is read-only:
// nothing is ever written there. Development override: --input <path>.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packSnapshot, dataJs } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const require = createRequire(import.meta.url);
const core = require('./dashboard/core.js');
const root = process.env.MAKEFUN_BOT_DIR || dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const inputArg = args.indexOf('--input');
const inputPath = inputArg >= 0 ? args[inputArg + 1]
  : join(process.env.MAKEFUN_INPUT_DIR || '/input', 'snapshot.json');
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = join(from, entry.name), dst = join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    // Source files may be read-only (444) and copyFileSync preserves the
    // mode; make the copy writable so data.js can be regenerated in place.
    else if (entry.isFile()) { copyFileSync(src, dst); chmodSync(dst, 0o644); }
  }
}

const snapshot = JSON.parse(readFileSync(inputPath, 'utf8'));
const payload = packSnapshot(snapshot);
const model = core.buildAll(payload);
const board = model.board;
const checks = core.verify(model, board);

mkdirSync(outputDir, { recursive: true });
const boardJson = {
  rows: board.rows.map((r: any) => ({
    slug: r.slug, name: r.name, rank: r.rank, implied_value_usd: r.implied,
    farm_steps: r.plan.steps.map((s: any) => s.text),
    verdict: r.verdict, category: r.category, tvl_usd: r.tvl, net_per_hour: r.plan.netHour,
  })),
};
writeFileSync(join(outputDir, 'board.json'), JSON.stringify(boardJson) + '\n');
copyTree(join(root, 'dashboard'), join(outputDir, 'dashboard'));
copyTree(join(root, 'screenshots'), join(outputDir, 'screenshots'));
writeFileSync(join(outputDir, 'dashboard', 'data.js'), dataJs(payload));

const dossier = buildDossier(outputDir, { text_max_bytes: 65536 });
writeFileSync(join(outputDir, 'dossier.json'), dossier);
const dossierText = JSON.parse(Buffer.from(dossier).toString('utf8')).text as string;

const summary = {
  rows: board.rows.length,
  counts: board.counts,
  totalImplied: board.totalImplied,
  valueCand: model.valueCand.id,
  propCand: model.propCand.id,
  valueRmse: model.valueEval.rmse,
  propBrier: model.propEval.brier,
  dossierBytes: dossier.length,
  dossierTextBytes: Buffer.byteLength(dossierText, 'utf8'),
  dossierCut: dossierText.includes('[Cut at'),
  checks: checks.map((c: any) => ({ label: c.label, ok: c.ok })),
};
console.log(JSON.stringify(summary, null, 1));
const failed = checks.filter((c: any) => !c.ok);
if (failed.length > 0) {
  console.error('VERIFY FAILED: ' + failed.map((c: any) => c.label).join('; '));
  process.exit(1);
}
if (!existsSync(join(outputDir, 'board.json')) || statSync(join(outputDir, 'board.json')).size === 0) process.exit(1);
