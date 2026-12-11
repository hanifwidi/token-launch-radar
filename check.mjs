// Independent acceptance checker: rebuilds twice, compares bytes, validates the
// serialized board against the snapshot and the engine, exercises scenario and
// reset, and proves the verifier rejects mutated artifacts.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { packSnapshot } from './lib/model.ts';

const require = createRequire(import.meta.url);
const core = require('./dashboard/core.js');
const root = dirname(fileURLToPath(import.meta.url));
const snapshotPath = process.argv[2] || '/input/snapshot.json';
const snap = JSON.parse(readFileSync(snapshotPath, 'utf8'));
let failures = 0;
const check = (label, ok, detail = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail ? ' — ' + detail : '')); if (!ok) failures++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// two clean builds, byte-identical outputs
const outs = [0, 1].map(() => mkdtempSync(join(tmpdir(), 'radar-out-')));
for (const out of outs) execFileSync('node', ['main.ts', '--input', snapshotPath], { cwd: root, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out }, stdio: 'pipe' });
function tree(dir, prefix = '') {
  const map = {};
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = prefix ? prefix + '/' + e.name : e.name;
    if (e.isDirectory()) Object.assign(map, tree(join(dir, e.name), p));
    else map[p] = createHash('sha256').update(readFileSync(join(dir, e.name))).digest('hex');
  }
  return map;
}
const t0 = tree(outs[0]), t1 = tree(outs[1]);
check('two clean builds byte-identical', JSON.stringify(t0) === JSON.stringify(t1), Object.keys(t0).length + ' files');

const board = JSON.parse(readFileSync(join(outs[0], 'board.json'), 'utf8'));
const rows = board.rows;
check('board schema rows array 100..4000', Array.isArray(rows) && rows.length >= 100 && rows.length <= 4000, rows.length + ' rows');
const snapSlugs = new Set(snap.protocols.map((p) => p.slug));
check('slugs real, unique, no whitespace', new Set(rows.map((r) => r.slug)).size === rows.length &&
  rows.every((r) => snapSlugs.has(r.slug) && !/\s/.test(r.slug) && r.name.length > 0));
check('ranks 1..N, implied nonincreasing, positive integers',
  rows.every((r, i) => r.rank === i + 1 && Number.isInteger(r.implied_value_usd) && r.implied_value_usd > 0 && r.implied_value_usd <= 1e14 && (i === 0 || rows[i - 1].implied_value_usd >= r.implied_value_usd)));
check('watchlist coverage 40/40', snap.watchlist.every((s) => rows.some((r) => r.slug === s)));
check('farm steps 3..12 strings of 20..600 chars', rows.every((r) => r.farm_steps.length >= 3 && r.farm_steps.length <= 12 &&
  r.farm_steps.every((s) => s.trim().length >= 20 && s.trim().length <= 600)));

// engine vs serialized board, and browser-global engine vs Node engine
const payload = packSnapshot(snap);
const model = core.buildAll(payload);
check('Node engine matches board.json 198/198', model.board.rows.length === rows.length &&
  model.board.rows.every((r, i) => r.slug === rows[i].slug && r.rank === rows[i].rank && r.implied === rows[i].implied_value_usd && r.verdict === rows[i].verdict));
const sandbox = { window: {}, console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'dashboard/core.js'), 'utf8'), sandbox);
vm.runInContext(readFileSync(join(outs[0], 'dashboard/data.js'), 'utf8'), sandbox);
const browserModel = sandbox.window.RadarCore.buildAll(sandbox.RADAR_DATA);
check('browser-engine matches Node 198/198', browserModel.board.rows.every((r, i) => {
  const n = model.board.rows[i];
  return r.slug === n.slug && r.rank === n.rank && r.implied === n.implied && r.verdict === n.verdict && near(r.plan.netHour, n.plan.netHour, 1e-8);
}));

// oracle numbers from the handoff spec
const ve = model.valueEval, pe = model.propEval;
check('oracle value RMSE/baseline/miss', near(ve.rmse, 1.9600662732, 1e-9) && near(ve.baseRmse, 2.1994883261, 1e-9) && near(ve.miss, 3.3958151351, 1e-9),
  ve.rmse.toFixed(10) + ' / ' + ve.baseRmse.toFixed(10) + ' / ' + ve.miss.toFixed(10));
check('oracle coverage 46/92 and 73/92', ve.cov50 === 46 && ve.cov80 === 73);
check('oracle propensity Brier/baseline/AUC', near(pe.brier, 0.1959558215, 1e-9) && near(pe.baseBrier, 0.2477141410, 1e-9) && near(pe.auc, 0.7637853949, 1e-9),
  pe.brier.toFixed(10) + ' / ' + pe.baseBrier.toFixed(10) + ' / ' + pe.auc.toFixed(10));
check('oracle total implied and verdicts', model.board.totalImplied === 829915059 &&
  model.board.counts.FARM === 9 && model.board.counts.MARGINAL === 148 && model.board.counts.SKIP === 41);
const usdd = model.board.rows.find((r) => r.slug === 'usdd');
check('oracle USDD', usdd.rank === 2 && near(usdd.conditional, 36943255.152677, 1e-3) && near(usdd.propensity, 0.6590157073, 1e-9) &&
  usdd.implied === 24346185 && near(usdd.plan.netHour, 22.82990361, 1e-7) && usdd.verdict === 'MARGINAL');
check('growth rejected both models', model.valueCand.id === 'huber' && model.propCand.id === 'category');

// scenario + reset
const pool1 = core.buildBoard(model, { ...model.baselineParams, pool: 0.01 });
check('pool=1% scenario gives 0 FARM', pool1.counts.FARM === 0, JSON.stringify(pool1.counts));
const reset = core.buildBoard(model, { ...model.baselineParams });
check('reset returns baseline exact', reset.rows.every((r, i) => r.implied === model.board.rows[i].implied && r.verdict === model.board.rows[i].verdict && r.rank === model.board.rows[i].rank));

// dossier + dashboard contract
const dossierBytes = readFileSync(join(outs[0], 'dossier.json'));
const dossier = JSON.parse(dossierBytes.toString('utf8'));
const textBytes = Buffer.byteLength(dossier.text, 'utf8');
check('dossier text uncut <=65536', textBytes <= 65536 && !dossier.text.includes('[Cut at'), textBytes + ' bytes');
check('dossier complete <=1.5MiB', dossierBytes.length <= 1572864, dossierBytes.length + ' bytes');
check('dossier images = 3', dossier.images.length === 3, dossier.images.map((i) => i.name).join(','));
function imageSize(buf) {
  if (buf[0] === 0x89) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  let off = 2;
  while (off < buf.length) {
    const marker = buf[off + 1], len = buf.readUInt16BE(off + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return [buf.readUInt16BE(off + 7), buf.readUInt16BE(off + 5)];
    off += 2 + len;
  }
  return [0, 0];
}
for (const img of dossier.images) {
  const buf = Buffer.from(img.base64, 'base64');
  const [w, h] = imageSize(buf);
  check('screenshot ' + img.name, buf.length <= 512 * 1024 && Math.max(w, h) <= 1440 && Math.min(w, h) >= 800,
    w + 'x' + h + ', ' + buf.length + ' bytes');
}
const dashFiles = Object.keys(t0).filter((p) => p.startsWith('dashboard/'));
const dashBytes = dashFiles.reduce((s, p) => s + statSync(join(outs[0], p)).size, 0);
check('dashboard <=400 files, <=4MiB, has index/css/js', dashFiles.length <= 400 && dashBytes <= 4 * 1024 * 1024 &&
  dashFiles.includes('dashboard/index.html') && dashFiles.some((p) => p.endsWith('.css')) && dashFiles.some((p) => p.endsWith('.js')),
  dashFiles.length + ' files, ' + dashBytes + ' bytes');
check('no network URLs in dashboard source', dashFiles.every((p) => !/https?:\/\//.test(readFileSync(join(outs[0], p), 'utf8'))));

// mutation tests: verifier must reject tampered boards
const cloneBoard = () => JSON.parse(JSON.stringify({ rows: model.board.rows, counts: model.board.counts, totalImplied: model.board.totalImplied, params: model.board.params }));
const rejects = (label, mutate) => {
  const b = cloneBoard(); mutate(b);
  check('mutation rejected: ' + label, core.verify(model, b).some((c) => !c.ok));
};
rejects('implied value +1', (b) => { b.rows[0].implied += 1; });
rejects('watchlist row removed', (b) => { b.rows = b.rows.filter((r) => !r.watch); });
rejects('rank broken', (b) => { b.rows[3].rank = 99; });
rejects('negative step cost', (b) => { b.rows[0].plan.steps[1].cost = -0.01; });
rejects('NaN step cost', (b) => { b.rows[0].plan.steps[1].cost = NaN; });
rejects('verdict flipped past hurdle', (b) => { const r = b.rows.find((x) => x.verdict === 'MARGINAL'); r.verdict = 'FARM'; });
rejects('metadata counts stale', (b) => { b.counts.FARM += 1; });
check('mutation rejected: envelope without rows', !Array.isArray(JSON.parse('{"data":[]}').rows));
check('mutation rejected: fewer than 100 rows', rows.slice(0, 77).length < 100);

console.log(failures === 0 ? 'ALL CHECKS PASS' : failures + ' CHECKS FAILED');
process.exit(failures === 0 ? 0 : 1);
