// Token Radar engine: one implementation for Node (main.ts) and browser.
// Decodes packed payload, eligibility, value+propensity fits, nested
// evaluation, board build, verifier. All decisions at full precision.
'use strict';
const RadarCore = (() => {
const EXCLUDED = ['CEX','Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC'];
const EXCHANGE = ['Binance','Coinbase','Bybit','Kraken','Bitget','OKX','Bitfinex','Gemini'];
const GAS = { Ethereum: 14, Bitcoin: 6, Tron: 1.2 };
for (const c of ['Solana','Sui','Aptos','Sei','Stellar','Algorand','Bittensor']) GAS[c] = 0.05;
for (const c of ['Base','Arbitrum','Optimism','Polygon','Binance','BNB Chain','Ink','Monad','Plume','Plume Mainnet','Sonic','Mantle','Unichain','Linea','Scroll','zkSync Era','Berachain','Avalanche','Hyperliquid L1']) GAS[c] = 0.25;
const BASE = { pool: 0.03, walletBase: 1500, walletMult: 1, season: 180, apr: 0.045, swapBps: 0.001, hurdle: 25 };
const bySlug = (a,b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
const sorted = (xs) => Float64Array.from(xs).sort();
const median = (xs) => { const s = sorted(xs), n = s.length; return n % 2 ? s[(n-1)/2] : (s[n/2-1]+s[n/2])/2; };
const quantile = (xs,q) => { const s = sorted(xs); return s[Math.min(s.length-1, Math.floor(q*s.length))]; };
const logit = (p) => Math.log(p/(1-p));
const sigmoid = (z) => (z >= 0 ? 1/(1+Math.exp(-z)) : Math.exp(z)/(1+Math.exp(z)));
const dot = (a,b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]*b[i]; return s; };
const humanName = (slug) => slug.split('-').map((w) => (w ? w[0].toUpperCase()+w.slice(1) : w)).join(' ');
function exclusionReason(name, category) {
if (EXCLUDED.includes(category)) return 'excluded category: '+category;
if (/\s([vV]\d+(\.\d+)?|\d+\.\d+)$/.test(name)) return 'versioned product name';
if (/\b(wrapped|staked|staking)\b/i.test(name)) return 'wrapped/staked product name';
for (const ex of EXCHANGE) if (new RegExp('^'+ex+'\\b').test(name)) return 'exchange product name';
return null;
}
const b36 = (s) => (s === '' ? null : parseInt(s,36));
function decode(payload) { // keys: d as_of f floor g growth-scale c categories
// h chains s slugs t tags (cat*4+marker*2+watch) n name exceptions r rows
const cats = payload.c.split('|'), chainNames = payload.h.split('|'), names = {};
if (payload.n) for (const e of payload.n.split('|')) { const i = e.indexOf(':'); names[parseInt(e.slice(0,i),36)] = e.slice(i+1); }
const all = payload.s.split(' ').map((slug,i) => {
const tag = parseInt(payload.t.slice(i*2,i*2+2),36);
return { i, slug, category: cats[Math.floor(tag/4)], marker: Math.floor(tag/2)%2 === 1, watch: tag%2 === 1,
name: names[i] !== undefined ? names[i] : humanName(slug),
chains: [], tvl: null, age: null, growth: null, mcap: null, eligible: false };
});
for (const row of payload.r.split(';')) {
const f = row.split(','), p = all[parseInt(f[0],36)];
p.tvl = b36(f[1]); p.age = b36(f[2]); p.mcap = b36(f[3]);
p.growth = f[4] === '' ? null : parseInt(f[4],36)/payload.g;
p.chains = f[5] ? f[5].split('.').map((c) => chainNames[parseInt(c,36)]) : [];
p.eligible = true;
}
for (const p of all) {
p.reason = exclusionReason(p.name, p.category);
p.group = p.marker ? 'recorded' : p.eligible ? 'ranked' : 'aside';
p.ledgerReason = p.group === 'recorded' ? 'token marker recorded in snapshot'
: p.group === 'aside' ? (p.reason || 'not eligible')
: p.watch ? 'watchlist, ranked' : p.tvl >= payload.f ? 'off-list at/above floor, ranked' : 'early below floor, ranked';
if (p.tvl !== null) { p.x = Math.log(p.tvl/payload.f); p.g = Math.asinh((p.growth === null ? 0 : p.growth)/10); }
}
return { asOf: payload.d, floor: payload.f, all, eligible: all.filter((p) => p.eligible) };
}
function solve(A,b) { // Gaussian elimination, partial pivoting
const n = b.length, M = A.map((row,i) => [...row, b[i]]);
for (let col = 0; col < n; col++) {
let piv = col;
for (let r = col+1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
[M[col],M[piv]] = [M[piv],M[col]];
if (Math.abs(M[col][col]) < 1e-12) M[col][col] += 1e-9;
for (let r = col+1; r < n; r++) {
const f = M[r][col]/M[col][col];
for (let c = col; c <= n; c++) M[r][c] -= f*M[col][c];
}
}
const out = new Array(n).fill(0);
for (let r = n-1; r >= 0; r--) {
let s = M[r][n];
for (let c = r+1; c < n; c++) s -= M[r][c]*out[c];
out[r] = s/M[r][r];
}
return out;
}
function wlsMatrix(F,Y,w) {
const k = F[0].length, A = Array.from({length:k},() => new Array(k).fill(0)), b = new Array(k).fill(0);
for (let i = 0; i < F.length; i++) {
const f = F[i], wi = w ? w[i] : 1, yi = Y[i];
for (let r = 0; r < k; r++) { b[r] += wi*f[r]*yi; for (let c = 0; c < k; c++) A[r][c] += wi*f[r]*f[c]; }
}
return solve(A,b);
}
function cohortSplit(obs) { // oldest ~60% train; same dates stay together
const known = obs.filter((o) => o.age !== null).sort((a,b) => b.age-a.age || bySlug(a,b));
const cut = known[Math.max(0, Math.floor(0.6*known.length)-1)].age;
return { train: known.filter((o) => o.age >= cut), test: known.filter((o) => o.age < cut), cut };
}
// Value: OLS vs Huber vs OLS+growth; adoption needs both diagnostics won.
const VALUE_CANDS = [
{ id:'ols', label:'OLS log-log', feats:(o) => [1,o.x] },
{ id:'huber', label:'Huber log-log (IRLS)', feats:(o) => [1,o.x] },
{ id:'growth', label:'OLS + growth term', feats:(o) => [1,o.x,o.g] },
];
function fitValue(cand, obs) {
const F = obs.map(cand.feats), Y = obs.map((o) => Math.log(o.mcap));
if (cand.id !== 'huber') return wlsMatrix(F,Y,null);
let w = obs.map(() => 1), coef = null;
for (let it = 0; it < 20; it++) { // exactly 20 weighted solves
coef = wlsMatrix(F,Y,w);
const r = F.map((f,i) => Y[i]-dot(coef,f));
const med = median(r), s = Math.max(1e-6, 1.4826*median(r.map((v) => Math.abs(v-med))));
w = r.map((v) => Math.min(1, (1.345*s)/Math.max(1e-12, Math.abs(v))));
}
return coef;
}
const predValue = (cand,coef,o) => dot(coef, cand.feats(o));
function valueDiagnostics(obs) {
return VALUE_CANDS.map((cand) => {
let se = 0; const looResid = [];
obs.forEach((o,i) => {
const r = Math.log(o.mcap)-predValue(cand, fitValue(cand, obs.filter((_,j) => j !== i)), o);
looResid.push(r); se += r*r;
});
const { train, test } = cohortSplit(obs), coef = fitValue(cand, train);
const cohortRmse = Math.sqrt(test.reduce((s,o) => s+(Math.log(o.mcap)-predValue(cand,coef,o))**2,0)/test.length);
return { cand, looRmse: Math.sqrt(se/obs.length), cohortRmse, looResid };
});
}
function selectValue(obs) {
const diag = valueDiagnostics(obs); let chosen = diag[0];
for (const d of diag.slice(1)) if (d.looRmse < chosen.looRmse && d.cohortRmse < chosen.cohortRmse) chosen = d;
return { chosen, diag };
}
function evaluateValue(peers) { // nested: select+fit+calibrate in each outer fold
const records = [];
peers.forEach((o,i) => {
const train = peers.filter((_,j) => j !== i);
const { chosen } = selectValue(train);
const pred = predValue(chosen.cand, fitValue(chosen.cand, train), o);
const q = (p) => quantile(chosen.looResid, p);
records.push({ slug:o.slug, cand:chosen.cand.id, y:Math.log(o.mcap), pred,
base: o.x+median(train.map((t) => Math.log(t.mcap)-t.x)),
lo50: pred+q(0.25), hi50: pred+q(0.75), lo80: pred+q(0.10), hi80: pred+q(0.90) });
});
const rmseOf = (key) => Math.sqrt(records.reduce((s,r) => s+(r.y-r[key])**2,0)/records.length);
const cov = (lo,hi) => records.filter((r) => r.y >= r[lo] && r.y <= r[hi]).length;
const { train, test } = cohortSplit(peers);
const sel = selectValue(train), coef = fitValue(sel.chosen.cand, train);
const baseMed = median(train.map((t) => Math.log(t.mcap)-t.x));
return { records, rmse: rmseOf('pred'), baseRmse: rmseOf('base'),
miss: median(records.map((r) => Math.exp(Math.abs(r.y-r.pred)))),
cov50: cov('lo50','hi50'), cov80: cov('lo80','hi80'), n: records.length,
cohortRmse: Math.sqrt(test.reduce((s,o) => s+(Math.log(o.mcap)-predValue(sel.chosen.cand,coef,o))**2,0)/test.length),
cohortBase: Math.sqrt(test.reduce((s,o) => s+(Math.log(o.mcap)-(o.x+baseMed))**2,0)/test.length),
cohortCand: sel.chosen.cand.id, cohortTrain: train.length, cohortTest: test.length };
}
// Propensity: ridge logistic; category encoding relearned per training set.
const PROP_CANDS = [
{ id:'base', label:'size + age', extra:0 },
{ id:'category', label:'size + age + category', extra:1 },
{ id:'growth', label:'size + age + category + growth', extra:2 },
];
function propSetup(train) {
const q = (train.filter((o) => o.marker).length+0.5)/(train.length+1);
const medAge = median(train.filter((o) => o.age !== null).map((o) => o.age));
const byCat = new Map();
for (const o of train) { const e = byCat.get(o.category) || {n:0,k:0}; e.n++; if (o.marker) e.k++; byCat.set(o.category,e); }
const z = new Map();
for (const [cat,e] of byCat) z.set(cat, logit((e.k+10*q)/(e.n+10))-logit(q));
return { q, medAge, z };
}
function propFeats(cand, setup, o) {
const f = [1, o.x, Math.log(1+(o.age === null ? setup.medAge : o.age)/365), o.age === null ? 1 : 0];
if (cand.extra >= 1) f.push(setup.z.get(o.category) || 0);
if (cand.extra >= 2) f.push(o.g);
return f;
}
function fitProp(cand, train) {
const setup = propSetup(train);
const X = train.map((o) => propFeats(cand,setup,o)), Y = train.map((o) => (o.marker ? 1 : 0));
const k = X[0].length;
let coef = [logit(setup.q), ...new Array(k-1).fill(0)];
for (let it = 0; it < 40; it++) { // Newton, ridge lambda=1 on slopes
const grad = new Array(k).fill(0), H = Array.from({length:k},() => new Array(k).fill(0));
X.forEach((f,i) => {
const p = sigmoid(dot(coef,f)), d = Y[i]-p, w = p*(1-p);
for (let r = 0; r < k; r++) { grad[r] += f[r]*d; for (let c = 0; c < k; c++) H[r][c] += w*f[r]*f[c]; }
});
for (let r = 1; r < k; r++) { grad[r] -= coef[r]; H[r][r] += 1; }
const step = solve(H,grad), maxAbs = Math.max(...step.map(Math.abs));
const scale = Math.min(1, 3/maxAbs);
coef = coef.map((v,i) => v+scale*step[i]);
if (maxAbs < 1e-9) break;
}
return { cand, setup, coef };
}
const predProp = (model,o) => sigmoid(dot(model.coef, propFeats(model.cand, model.setup, o)));
function propDiagnostics(obs) {
return PROP_CANDS.map((cand) => {
let se = 0;
for (let fold = 0; fold < 5; fold++) {
const model = fitProp(cand, obs.filter((_,i) => i%5 !== fold));
for (const o of obs.filter((_,i) => i%5 === fold)) se += (predProp(model,o)-(o.marker ? 1 : 0))**2;
}
const { train, test } = cohortSplit(obs), model = fitProp(cand, train);
return { cand, foldBrier: se/obs.length,
cohortBrier: test.reduce((s,o) => s+(predProp(model,o)-(o.marker ? 1 : 0))**2,0)/test.length };
});
}
function selectProp(obs) {
const diag = propDiagnostics(obs); let chosen = diag[0];
for (const d of diag.slice(1)) if (d.foldBrier < chosen.foldBrier && d.cohortBrier < chosen.cohortBrier) chosen = d;
return { chosen, diag };
}
function evaluateProp(pool) { // nested 5-fold headline + nested cohort
const records = [];
for (let fold = 0; fold < 5; fold++) {
const train = pool.filter((_,i) => i%5 !== fold), test = pool.filter((_,i) => i%5 === fold);
const { chosen } = selectProp(train), model = fitProp(chosen.cand, train);
for (const o of test) records.push({ slug:o.slug, fold, cand:chosen.cand.id, label:o.marker ? 1 : 0, p:predProp(model,o), base:model.setup.q });
}
const brierOf = (key) => records.reduce((s,r) => s+(r[key]-r.label)**2,0)/records.length;
let wins = 0, pairs = 0;
for (const a of records) if (a.label === 1) for (const b of records) if (b.label === 0) { pairs++; wins += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0; }
const { train, test } = cohortSplit(pool);
const sel = selectProp(train), model = fitProp(sel.chosen.cand, train);
return { records, brier: brierOf('p'), baseBrier: brierOf('base'), auc: wins/pairs,
n: records.length, positives: records.filter((r) => r.label).length,
cohortBrier: test.reduce((s,o) => s+(predProp(model,o)-(o.marker ? 1 : 0))**2,0)/test.length,
cohortBase: test.reduce((s,o) => s+(model.setup.q-(o.marker ? 1 : 0))**2,0)/test.length,
cohortCand: sel.chosen.cand.id, cohortTrain: train.length, cohortTest: test.length };
}
// Farm scenario: stated assumptions, tx-level costs, full precision.
const ACTION = {
'Risk Curators':'deposit into a curated vault, keep shares',
'Onchain Capital Allocator':'deposit into an allocation vault, keep receipt shares',
Lending:'supply supported collateral, monitor the position',
Dexs:'add a small balanced LP position to a liquid pool',
RWA:'check access, then take a tokenized-asset position',
Yield:'deposit into the yield vault, keep shares',
'Yield Aggregator':'deposit into the strategy vault, keep shares',
Restaking:'check withdrawal/slashing terms, then restake',
'Basis Trading':'check strategy exposure, deposit into its vault',
CDP:'check collateral options, open a small stablecoin position',
Derivatives:'check margin/liquidation terms, small position',
Chain:'fund a native wallet, use chain applications',
Payments:'fund a wallet, use the payment channel',
'Staking Pool':'delegate the asset to a staking pool',
'Prediction Market':'check settlement rules, small position',
};
const money = (v) => '$'+v.toFixed(2);
function farmPlan(p, implied, params) {
const capital = p.tvl >= 5e9 ? 250 : p.tvl >= 1e9 ? 150 : p.tvl >= 1e8 ? 100 : 50;
const hold = p.age === null ? 45 : p.age < 180 ? 60 : p.age < 365 ? 45 : 30;
const visits = Math.max(1, Math.round(hold/30));
const wallets = Math.max(100, BASE.walletBase*Math.sqrt(p.tvl/50000000)*params.walletMult);
const gross = (params.pool*implied/wallets)*Math.sqrt(capital/100)*Math.min(1, hold/BASE.season);
const chain = (p.chains.length ? [...p.chains] : ['Ethereum'])
.sort((a,b) => (GAS[a] ?? 0.5)-(GAS[b] ?? 0.5) || (a < b ? -1 : 1))[0];
const G = GAS[chain] ?? 0.5, action = ACTION[p.category] || 'check the product and supported deposit asset';
const steps = [
{ tx:0, cost:0, minutes:10, text:`Check ${p.name} access, eligibility, withdrawal and route on ${chain}; stop if unsupported.` },
{ tx:1, cost:G+BASE.swapBps*capital, minutes:10, text:`From a funded ${chain} wallet, one entry swap into the ${p.name} asset (${money(G)} gas + 10 bps on ${money(capital)}).` },
{ tx:2, cost:2*G, minutes:10, text:`Approve, then ${action} on ${p.name} with ${money(capital)} (2 tx at ${money(G)} gas).` },
{ tx:visits, cost:visits*G, minutes:5*visits, text:`Review ${p.name}, repeat the rewarded action ${visits} time(s) over ${hold} days (1 tx/visit, ${money(G)} gas).` },
{ tx:3, cost:3*G+BASE.swapBps*capital, minutes:15, text:`Claim any reward actually available, withdraw ${p.name}, swap out (3 tx + 10 bps).` },
{ tx:0, cost:capital*BASE.apr*hold/365, minutes:0, text:`Opportunity cost: ${money(capital)} locked ${hold} days at 4.5%/yr.` },
];
const cost = steps.reduce((s,x) => s+x.cost,0), minutes = steps.reduce((s,x) => s+x.minutes,0);
const net = gross-cost, hours = minutes/60, netHour = net/hours;
return { capital, hold, visits, wallets, gross, chain, gas:G, steps, cost, minutes, hours, net, netHour,
verdict: net <= 0 ? 'SKIP' : netHour >= params.hurdle ? 'FARM' : 'MARGINAL' };
}
function buildAll(payload) {
const data = decode(payload);
const peers = data.eligible.filter((p) => p.mcap !== null && p.mcap > 0);
const valueSel = selectValue(peers), valueCoef = fitValue(valueSel.chosen.cand, peers);
const bandQ = { lo50: quantile(valueSel.chosen.looResid,0.25), hi50: quantile(valueSel.chosen.looResid,0.75),
lo80: quantile(valueSel.chosen.looResid,0.10), hi80: quantile(valueSel.chosen.looResid,0.90) };
const propSel = selectProp(data.eligible);
const model = { data, peers, valueCand: valueSel.chosen.cand, valueCoef, valueDiag: valueSel.diag, bandQ,
propCand: propSel.chosen.cand, propModel: fitProp(propSel.chosen.cand, data.eligible), propDiag: propSel.diag,
valueEval: evaluateValue(peers), propEval: evaluateProp(data.eligible) };
model.baselineParams = { pool: BASE.pool, walletMult: BASE.walletMult, hurdle: BASE.hurdle, slope: valueCoef[1] };
model.board = buildBoard(model, model.baselineParams);
return model;
}
function buildBoard(model, params) {
const alpha = model.valueCoef[0], betaBase = model.valueCoef[1];
const gamma = model.valueCand.id === 'growth' ? model.valueCoef[2] : 0;
const pivotIntercept = alpha+betaBase*Math.log(5); // $250M pivot over $50M floor
const rows = model.data.eligible.filter((p) => !p.marker).map((p) => {
const logRatio = Math.log(p.tvl/250000000);
const logPred = pivotIntercept+params.slope*logRatio+gamma*p.g;
const conditional = Math.exp(logPred), propensity = predProp(model.propModel, p);
const implied = Math.max(1, Math.round(conditional*propensity));
const plan = farmPlan(p, implied, params);
return { slug:p.slug, name:p.name, category:p.category, watch:p.watch, tvl:p.tvl, age:p.age,
growth:p.growth, chains:p.chains, logRatio, logPred, conditional, propensity, implied,
band50:[Math.exp(logPred+model.bandQ.lo50), Math.exp(logPred+model.bandQ.hi50)],
band80:[Math.exp(logPred+model.bandQ.lo80), Math.exp(logPred+model.bandQ.hi80)],
plan, verdict: plan.verdict };
});
rows.sort((a,b) => b.implied-a.implied || (a.slug < b.slug ? -1 : 1));
rows.forEach((r,i) => { r.rank = i+1; });
const counts = { FARM:0, MARGINAL:0, SKIP:0 };
for (const r of rows) counts[r.verdict]++;
return { rows, counts, totalImplied: rows.reduce((s,r) => s+r.implied,0),
params:{...params}, pivotIntercept, gamma };
}
function verify(model, board) { // checks actual state; mutation must fail it
const checks = [], add = (label,ok) => checks.push({label, ok:!!ok});
const { data } = model, rows = board.rows;
add('unique slugs '+new Set(rows.map((r) => r.slug)).size+'/'+rows.length,
new Set(rows.map((r) => r.slug)).size === rows.length);
add('watchlist '+rows.filter((r) => r.watch).length+'/40', rows.filter((r) => r.watch).length === 40);
const groups = { ranked:0, recorded:0, aside:0 };
for (const p of data.all) groups[p.group]++;
add('ledger '+groups.ranked+'+'+groups.recorded+'+'+groups.aside+'='+data.all.length,
data.all.length === 758 && groups.ranked === rows.length);
add('ranked rows '+rows.length+' (>=100)', rows.length >= 100);
add('ranking by implied value', rows.every((r,i) => r.rank === i+1 && (i === 0 || rows[i-1].implied >= r.implied)));
const derivOk = rows.filter((r) => Math.max(1, Math.round(r.conditional*r.propensity)) === r.implied).length;
add('conditional x propensity = implied '+derivOk+'/'+rows.length, derivOk === rows.length);
let stepsOk = 0, stepsTotal = 0, acctOk = true;
for (const r of rows) {
for (const s of r.plan.steps) { stepsTotal++; if (Number.isFinite(s.cost) && s.cost >= 0) stepsOk++; }
if (Math.abs(r.plan.steps.reduce((s,x) => s+x.cost,0)-r.plan.cost) > 1e-9) acctOk = false;
if (r.plan.steps.reduce((s,x) => s+x.minutes,0) !== r.plan.minutes) acctOk = false;
if (Math.abs(r.plan.gross-r.plan.cost-r.plan.net) > 1e-9) acctOk = false;
if (Math.abs(r.plan.net/r.plan.hours-r.plan.netHour) > 1e-9) acctOk = false;
if ((r.plan.net <= 0 ? 'SKIP' : r.plan.netHour >= board.params.hurdle ? 'FARM' : 'MARGINAL') !== r.verdict) acctOk = false;
if (r.plan.steps.length < 3 || r.plan.steps.length > 12) acctOk = false;
for (const s of r.plan.steps) { const t = s.text.trim(); if (t.length < 20 || t.length > 600) acctOk = false; }
}
add('step costs >= 0 '+stepsOk+'/'+stepsTotal, stepsOk === stepsTotal);
add('farm accounting and verdicts', acctOk);
const counts = { FARM:0, MARGINAL:0, SKIP:0 };
for (const r of rows) counts[r.verdict]++;
add('verdict counts match metadata', counts.FARM === board.counts.FARM &&
counts.MARGINAL === board.counts.MARGINAL && counts.SKIP === board.counts.SKIP);
add('implied total matches rows', rows.reduce((s,r) => s+r.implied,0) === board.totalImplied);
const ve = model.valueEval, pe = model.propEval;
add('validation metrics recompute from records',
Math.abs(Math.sqrt(ve.records.reduce((s,r) => s+(r.y-r.pred)**2,0)/ve.records.length)-ve.rmse) < 1e-12 &&
Math.abs(pe.records.reduce((s,r) => s+(r.p-r.label)**2,0)/pe.records.length-pe.brier) < 1e-12);
return checks;
}
return { BASE, GAS, decode, exclusionReason, humanName, buildAll, buildBoard, verify, farmPlan, cohortSplit };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RadarCore;
if (typeof window !== 'undefined') window.RadarCore = RadarCore;
