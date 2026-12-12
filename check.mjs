// Round 9 gate: oracle reproduction, determinism, grader simulation, mutation rejection.
// Usage: node check.mjs <snapshot.json>
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, chmodSync,
  readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import Radar from './dashboard/core.js';
import { packSnapshot, boardRows, valueEval, propEval } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = dirname(fileURLToPath(import.meta.url));
const snapPath = process.argv[2];
if (!snapPath) { console.error('usage: node check.mjs <snapshot.json>'); process.exit(2); }
const raw = JSON.parse(readFileSync(snapPath, 'utf8'));
const snapshot = { asOf: raw.as_of, floor: raw.floor_usd,
  protocols: raw.protocols, watchlist: raw.watchlist };
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const built = Radar.build(snapshot);
const S = built.summary, rows = built.rows;
const bySlug = Object.fromEntries(rows.map(r => [r.slug, r]));

// --- populations & board oracle ---
ok('ledger 758 = 198 + 416 + 144',
  S.total === 758 && S.ranked === 198 && S.recorded === 416 && S.aside === 144);
ok('watchlist 40, off-list 20, early 138', S.watch === 40 && S.offList === 20 && S.early === 138);
ok('eligible 442, marker+ 244, priced peers 92, no-positive-mcap 152',
  S.eligible === 442 && S.markerPos === 244 && S.pricedPeers === 92 && S.noPositiveMcap === 152);
ok('total implied 829,915,059', S.totalImplied === 829915059, String(S.totalImplied));
ok('top ranks', rows.slice(0, 3).map(r => r.slug).join(',') ===
  'veda,usdd,polymarket-international');
ok('USDD oracle', bySlug.usdd.rank === 2 && bySlug.usdd.implied === 24346185 &&
  near(bySlug.usdd.cond, 36943255.152676634, 1e-9) &&
  near(bySlug.usdd.prop, 0.6590157072607083, 1e-9));
ok('Curvance oracle', bySlug.curvance.rank === 20 && bySlug.curvance.implied === 10929264 &&
  bySlug.curvance.peerN === 14);
ok('value beta', near(S.valueBeta[0], 16.129906568729503, 1e-9) &&
  near(S.valueBeta[1], 0.4245824489949614, 1e-9), S.valueBeta.join(' '));
const pb = [-1.3541641527988058, 0.267885861096331, 1.5838423452251378,
  1.537698084466274, 1.2810050843858343];
ok('propensity beta', S.propBeta.every((v, i) => near(v, pb[i], 1e-9)), S.propBeta.join(' '));
ok('verify() clean', Radar.verify(built, snapshot).length === 0,
  Radar.verify(built, snapshot).slice(0, 3).join('; '));

// --- evaluation oracle ---
const ve = valueEval(built.peers), pe = propEval(built.elig);
ok('value LOO RMSE', near(ve.looRmse, 1.9600662732039673, 1e-9), String(ve.looRmse));
ok('value LOO baseline', near(ve.looBase, 2.1994883261336247, 1e-9), String(ve.looBase));
ok('median miss', near(ve.medianMiss, 3.395815135088071, 1e-9), String(ve.medianMiss));
ok('band coverage 46/73', ve.cov50 === 46 && ve.cov80 === 73, `${ve.cov50}/${ve.cov80}`);
ok('cohort value (OLS pick)', ve.cohortPick === 'OLS' &&
  near(ve.cohortRmse, 2.2604549930739615, 1e-9) &&
  near(ve.cohortBase, 2.6532526708268973, 1e-9), `${ve.cohortRmse} ${ve.cohortPick}`);
ok('propensity nested Brier/AUC oracle',
  Math.abs(pe.brier - 0.19595582146437257) <= 1e-10 &&
  Math.abs(pe.auc - 36900 / 48312) <= 1e-12 &&
  pe.picks.join(',') === 'category,category,growth,category,base',
  `${pe.brier} ${pe.auc} ${pe.picks.join(',')}`);
ok('propensity baseline Brier', near(pe.base, 0.24771414100405142, 1e-9), String(pe.base));
ok('propensity cohort', near(pe.cohortBrier, 0.233612398556004, 1e-6) &&
  near(pe.cohortBase, 0.3021796209461617, 1e-9), `${pe.cohortBrier} ${pe.cohortPick}`);

// --- bootstrap oracle ---
const bm = S.bootMeta;
ok('bootstrap first indices', bm.firstIdx.join(',') === '68,312,197,81,345,274,89,184,37,45');
ok('bootstrap final state', bm.finalState === 2657989981, String(bm.finalState));
ok('bootstrap priced counts', bm.pricedCounts[0] === 83 &&
  Math.min(...bm.pricedCounts) === 66 && Math.max(...bm.pricedCounts) === 116);
ok('bootstrap first top5', bm.firstTop5.map(x => x.slug).join(',') ===
  'veda,usdd,defi-saver-asset-management,polymarket-international,lightning-network' &&
  bm.firstTop5[0].implied === 23220167);
ok('bootstrap top10 sum 1280', rows.reduce((t, r) => t + r.bootTop10, 0) === 1280);
ok('bootstrap table Veda/USDD/Curvance',
  bySlug.veda.bootTop10 === 126 && bySlug.usdd.bootTop10 === 123 &&
  bySlug.curvance.bootMedian === 16 && bySlug.curvance.bootP10 === 11 &&
  bySlug.curvance.bootP90 === 20 && bySlug.curvance.bootTop10 === 8);

// --- peer support ---
const buckets = [0, 0, 0, 0];
for (const r of rows) buckets[r.peerN === 0 ? 0 : r.peerN === 1 ? 1 : r.peerN <= 4 ? 2 : 3]++;
ok('peer buckets 22/43/57/76', buckets.join('/') === '22/43/57/76', buckets.join('/'));
ok('USDD neighbors', bySlug.usdd.neighbors.map(n => n.slug).join(',') ===
  'reservoir-protocol,frankencoin,inverse-finance-firm');

// --- economics oracle ---
const counts = opt => {
  const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of rows) c[Radar.econ(r, opt).verdict]++;
  return `${c.FARM}/${c.MARGINAL}/${c.SKIP}`;
};
ok('scenario baseline 9/148/41', counts({}) === '9/148/41', counts({}));
ok('scenario stress 7/147/44', counts({ L: 0.01 }) === '7/147/44');
ok('scenario adverse 0/86/112', counts({ P: 0.01, M: 2 }) === '0/86/112');
ok('scenario low80 0/38/160',
  counts({}) && (() => { const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    for (const r of rows) c[Radar.econ(r, { V: r.band80[0] * r.prop }).verdict]++;
    return `${c.FARM}/${c.MARGINAL}/${c.SKIP}`; })() === '0/38/160');
ok('scenario high80 165/18/15', (() => { const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    for (const r of rows) c[Radar.econ(r, { V: r.band80[1] * r.prop }).verdict]++;
    return `${c.FARM}/${c.MARGINAL}/${c.SKIP}`; })() === '165/18/15');
const usdd = Radar.econ(bySlug.usdd);
ok('USDD econ', near(usdd.netHour, 22.83290092425583, 1e-9) && usdd.verdict === 'MARGINAL' &&
  near(usdd.poolHurdle, 0.032504481603648556, 1e-9) &&
  near(usdd.crowdMax, 0.922958549077964, 1e-9), String(usdd.netHour));
const curv = Radar.econ(bySlug.curvance);
ok('Curvance econ', near(curv.netHour, 33.10633375864267, 1e-9) && curv.verdict === 'FARM');
const farmSlugs = rows.filter(r => r.econ.verdict === 'FARM').map(r => r.slug).sort().join(',');
ok('baseline FARM set', farmSlugs === ['bittensor-dtao', 'curvance',
  'defi-saver-asset-management', 'kava-mint', 'lofty', 'marginfi-lending', 'noble',
  'plasma-one', 'polymarket-international'].join(','), farmSlugs);
let grossT = 0, costT = 0, hoursT = 0;
for (const r of rows) { grossT += r.econ.gross; costT += r.econ.cost; hoursT += r.econ.hours; }
ok('econ totals gross/hours', near(grossT, 2543.903986042945, 1e-9) && near(hoursT, 172.25),
  `${grossT} ${hoursT}`);
ok('econ total cost oracle', Math.abs(costT - 3441.83082191780822) <= 1e-8 &&
  Math.abs(rows.reduce((t, r) => t + r.econ.G * (6 + r.econ.v), 0) - 3359.40) <= 1e-8 &&
  Math.abs(rows.reduce((t, r) => t + 0.002 * r.econ.C, 0) - 23.90) <= 1e-8 &&
  Math.abs(rows.reduce((t, r) => t + r.econ.oppCost, 0) - 58.53082191780822) <= 1e-8 &&
  rows.reduce((t, r) => t + r.econ.v, 0) === 285 &&
  rows.reduce((t, r) => t + 6 + r.econ.v, 0) === 1473, String(costT));
ok('step costs >= 0 and reconcile', rows.every(r => {
  const steps = Radar.planSteps(r, r.econ);
  return steps.length === 10 && steps.every(s => s.cost >= 0 && s.text.length >= 20 &&
    s.text.length <= 600) &&
    near(steps.reduce((t, s) => t + s.cost, 0), r.econ.cost, 1e-9) &&
    steps.reduce((t, s) => t + s.minutes, 0) === r.econ.minutes;
}));
ok('share conserved < 1', rows.every(r => r.econ.share >= 0 && r.econ.share < 1));
ok('pool 0 => all SKIP', counts({ P: 0 }) === '0/0/198');
ok('invalid params rejected', Radar.validateParams(
  { C: -5, H: 30, G: 0.25, P: 0.03, M: 1, hurdle: 25, L: 0, extra: 0 }).length > 0 &&
  Radar.validateParams({ C: NaN, H: 30, G: 0.25, P: 2, M: 0, hurdle: -1, L: 2, extra: -1 })
    .length >= 5);

// --- workbench fixture ---
const wb = ['curvance', 'lofty', 'marginfi-lending'].map(s => bySlug[s]);
const agg = opt => wb.reduce((t, r) => {
  const e = Radar.econ(r, opt);
  return { cap: t.cap + e.C, minutes: t.minutes + e.minutes, gross: t.gross + e.gross,
    cost: t.cost + e.cost, net: t.net + e.net, feeCash: t.feeCash + e.feeCash };
}, { cap: 0, minutes: 0, gross: 0, cost: 0, net: 0, feeCash: 0 });
const wbBase = agg({}), wbAdv = agg({ P: 0.01, M: 2 });
ok('workbench fixture', wbBase.cap === 250 && wbBase.minutes === 155 &&
  near(wbBase.net, 75.60082908743513, 1e-9) && near(wbAdv.net, 9.005737766630943, 1e-9) &&
  near(wbBase.feeCash, 3.20, 1e-9), JSON.stringify(wbBase));

// --- packed data round-trip (browser path) ---
const metrics = { valueEval: ve, propEval: pe };
const packed = packSnapshot(raw, metrics);
const win = {};
new Function('window', packed)(win);
const decoded = Radar.decodeData(win.RADAR_DATA);
decoded.metrics = win.RADAR_METRICS;
const rebuilt = Radar.build(decoded);
ok('packed round-trip board identical', rebuilt.summary.totalImplied === S.totalImplied &&
  rebuilt.rows.every((r, i) => r.slug === rows[i].slug && r.implied === rows[i].implied) &&
  Radar.verify(rebuilt, decoded).length === 0);

// --- determinism: two clean builds byte-identical ---
const tmp = '/tmp/r9-check-' + process.pid;
try { execFileSync('chmod', ['-R', 'u+w', tmp]); } catch {}
rmSync(tmp, { recursive: true, force: true });
const runMain = (botDir, outDir, asUser) => {
  mkdirSync(outDir, { recursive: true });
  const env = { ...process.env, MAKEFUN_BOT_DIR: botDir,
    MAKEFUN_INPUT_DIR: dirname(snapPath), MAKEFUN_OUTPUT_DIR: outDir };
  if (asUser) {
    execFileSync('setpriv', ['--reuid=65534', '--regid=65534', '--clear-groups',
      'env', '-i', `MAKEFUN_BOT_DIR=${botDir}`, `MAKEFUN_INPUT_DIR=${process.env.R9_GRADER_INPUT || dirname(snapPath)}`,
      `MAKEFUN_OUTPUT_DIR=${outDir}`, 'PATH=/usr/local/bin:/usr/bin:/bin',
      'node', join(botDir, 'main.ts')], { cwd: '/', stdio: 'pipe' });
  } else {
    execFileSync('node', [join(botDir, 'main.ts')], { cwd: '/', env, stdio: 'pipe' });
  }
};
const hashTree = dir => {
  const out = {};
  const walk = d => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[p.slice(dir.length)] =
        createHash('sha256').update(readFileSync(p)).digest('hex');
    }
  };
  walk(dir);
  return out;
};
runMain(root, join(tmp, 'out1'), false);
runMain(root, join(tmp, 'out2'), false);
const h1 = hashTree(join(tmp, 'out1')), h2 = hashTree(join(tmp, 'out2'));
ok('two clean builds byte-identical', JSON.stringify(h1) === JSON.stringify(h2),
  Object.keys(h1).length + ' files');

// --- dossier size / uncut ---
const dossier = JSON.parse(readFileSync(join(tmp, 'out1', 'dossier.json'), 'utf8'));
const textBytes = Buffer.byteLength(JSON.stringify(dossier.text ?? dossier), 'utf8');
console.log('dossier keys', Object.keys(dossier),
  'file bytes', statSync(join(tmp, 'out1', 'dossier.json')).size);
const rebuiltDossier = buildDossier(join(tmp, 'out1'), { text_max_bytes: 65536 });
ok('dossier rebuild identical', Buffer.from(rebuiltDossier).equals(
  readFileSync(join(tmp, 'out1', 'dossier.json'))));
const dossierTextBytes = Buffer.byteLength(dossier.text, 'utf8');
ok('dossier text intact <= 65394, no vendor cut markers',
  dossierTextBytes <= 65394 && !dossier.text.includes('[Cut at ') &&
  !dossier.text.includes('lines not shown') &&
  dossier.text.includes('### index.html') && dossier.text.includes('</html>'),
  String(dossierTextBytes));
ok('dossier shows every dashboard file whole',
  ['app.css', 'app.js', 'core.js', 'data.js', 'index.html'].every(name =>
    dossier.text.includes(`### ${name}\n`)));

// --- grader simulation: tracked files only, mode 444, user 65534, cwd / ---
const botCopy = join(tmp, 'bot');
mkdirSync(botCopy, { recursive: true });
for (const f of ['main.ts', 'README.md', 'LICENSE', 'check.mjs']) cpSync(join(root, f), join(botCopy, f));
for (const d of ['lib', 'dashboard', 'screenshots', 'vendor', '.makefun'])
  cpSync(join(root, d), join(botCopy, d), { recursive: true });
const chmodTree = (d, dirMode, fileMode) => {
  chmodSync(d, dirMode);
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) chmodTree(p, dirMode, fileMode);
    else chmodSync(p, fileMode);
  }
};
chmodTree(botCopy, 0o555, 0o444);
const gIn = join(tmp, 'grader-input');
mkdirSync(gIn, { recursive: true });
cpSync(snapPath, join(gIn, 'snapshot.json'));
chmodSync(gIn, 0o755); chmodSync(join(gIn, 'snapshot.json'), 0o444);
const gOut = join(tmp, 'grader-out');
mkdirSync(gOut, { recursive: true });
chmodSync(gOut, 0o777);
chmodSync(tmp, 0o777);
try {
  process.env.R9_GRADER_INPUT = gIn;
  runMain(botCopy, gOut, true);
  const board = JSON.parse(readFileSync(join(gOut, 'board.json'), 'utf8'));
  ok('grader simulation exit 0 + complete output',
    Array.isArray(board) && board.length === 198 &&
    existsSync(join(gOut, 'dossier.json')) &&
    existsSync(join(gOut, 'dashboard', 'index.html')) &&
    readdirSync(join(gOut, 'screenshots')).length === 3);
  const gh = hashTree(gOut);
  ok('grader output identical to local build', JSON.stringify(gh) === JSON.stringify(h1));
} catch (err) {
  ok('grader simulation exit 0 + complete output', false, String(err).slice(0, 300));
}

// --- mutations must be rejected ---
const mutated = JSON.parse(JSON.stringify(snapshot));
mutated.protocols.find(p => p.slug === 'usdd').tvl_usd *= 2;
const mutBuilt = Radar.build(mutated);
ok('mutation changes board (stale detection basis)',
  mutBuilt.summary.totalImplied !== S.totalImplied);
const corrupt = JSON.parse(JSON.stringify(built));
corrupt.rows[0].implied += 1;
ok('verify rejects stale implied', Radar.verify(corrupt, snapshot).length > 0);
const dup = JSON.parse(JSON.stringify(built));
dup.rows[1].slug = dup.rows[0].slug;
ok('verify rejects duplicate slug', Radar.verify(dup, snapshot).length > 0);
const noWatch = JSON.parse(JSON.stringify(built));
noWatch.rows = noWatch.rows.filter(r => r.slug !== 'usdd');
ok('verify rejects missing watchlist row', Radar.verify(noWatch, snapshot).length > 0);

try { execFileSync('chmod', ['-R', 'u+w', tmp]); } catch {}
rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
