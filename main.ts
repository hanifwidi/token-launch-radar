// Token Radar entrypoint. Reads the sealed snapshot, builds the board with the shared engine,
// writes board.json, copies dashboard/ + screenshots/ to the output directory (making copied
// files writable before replacing data.js — the grader mounts the repo read-only), then writes
// dossier.json via the vendor library. Writes only under the output directory.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, chmodSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { packSnapshot, boardRows, valueEval, propEval, Radar } from './lib/model.ts';

const root = process.env.MAKEFUN_BOT_DIR || dirname(fileURLToPath(import.meta.url));
const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const snapRaw = JSON.parse(readFileSync(join(inputDir, 'snapshot.json'), 'utf8'));
const snapshot = {
  asOf: snapRaw.as_of,
  floor: snapRaw.floor_usd,
  protocols: snapRaw.protocols,
  watchlist: snapRaw.watchlist,
};

const built = Radar.build(snapshot);
const errs = Radar.verify(built, snapshot);
if (errs.length) throw new Error('verification failed: ' + errs.slice(0, 5).join('; '));

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'board.json'), JSON.stringify(boardRows(built), null, 1) + '\n');

function copyTree(src: string, dst: string) {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const s = join(src, name);
    const d = join(dst, name);
    if (statSync(s).isDirectory()) copyTree(s, d);
    else {
      copyFileSync(s, d);
      chmodSync(d, 0o644);
    }
  }
}
copyTree(join(root, 'dashboard'), join(outputDir, 'dashboard'));
copyTree(join(root, 'screenshots'), join(outputDir, 'screenshots'));
const metrics = { valueEval: valueEval(built.peers), propEval: propEval(built.elig) };
writeFileSync(join(outputDir, 'dashboard', 'data.js'),
  packSnapshot({ as_of: snapshot.asOf, floor_usd: snapshot.floor,
    protocols: snapshot.protocols, watchlist: snapshot.watchlist }, metrics));

const dossier = buildDossier(outputDir, { text_max_bytes: 65536 });
writeFileSync(join(outputDir, 'dossier.json'), dossier);

const s = built.summary;
const counts = { FARM: 0, MARGINAL: 0, SKIP: 0 } as Record<string, number>;
for (const r of built.rows) counts[r.econ.verdict]++;
console.log(JSON.stringify({
  ranked: s.ranked, ledger: s.total, recorded: s.recorded, aside: s.aside,
  totalImplied: s.totalImplied, verdicts: counts,
  valueLooRmse: metrics.valueEval.looRmse, propBrier: metrics.propEval.brier,
  dossierBytes: dossier.length,
}));
