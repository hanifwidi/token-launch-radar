'use strict';
const Radar = (() => {
const FLOOR = 50000000;
const BAD_CAT = new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX']);
const VERSION = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const FEE = {Ethereum:14,Bitcoin:6,Tron:1.2};
for (const [fee, names] of [[0.05,'Solana Sui Aptos Sei Stellar Algorand Bittensor'],
[0.25,'Base Arbitrum Optimism Polygon Binance BNB|Chain Ink Monad Plume Plume|Mainnet Sonic Mantle Unichain Linea Scroll zkSync|Era Berachain Avalanche Hyperliquid|L1']])
for (const n of names.split(' ')) FEE[n.replace('|',' ')] = fee;
const FEE_DEFAULT = 0.5;
const feeOf = chain => (chain in FEE ? FEE[chain] : FEE_DEFAULT);
const bySlug = (a,b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
const median = a => { const b=[...a].sort((x,y)=>x-y), n=b.length;
return n%2 ? b[(n-1)/2] : (b[n/2-1]+b[n/2])/2; };
const logit = p => Math.log(p/(1-p));
const sigmoid = z => 1/(1+Math.exp(-z));
const DAY = 86400000;
function exclusionReason(p) {
if (BAD_CAT.has(p.category)) return 'wrapped/staked/bridge category';
if (VERSION.test(p.name)) return 'versioned name';
if (WRAPPED.test(p.name)) return 'wrapped/staked name';
if (EXCHANGE.test(p.name)) return 'exchange product';
return null;
}
const hasMarker = p => p.gecko_id !== null || p.symbol !== null;
function decodeData(D) {
if (!D || D.v !== 2) throw new Error('unsupported data version');
const slugs = [];
let prev = '';
for (const part of D.ids.split(' ')) {
const colon = part.indexOf(':');
const keep = parseInt(part.slice(0, colon), 36);
if (!(keep >= 0 && keep <= prev.length)) throw new Error('bad slug front-coding');
const slug = prev.slice(0, keep) + part.slice(colon+1);
slugs.push(slug); prev = slug;
}
if (D.code.length !== slugs.length * 2)
throw new Error('identity dimension mismatch');
const codes = slugs.map((_, i) => parseInt(D.code.substr(i * 2, 2), 36));
const numRows = D.num.split(';');
const eligCount = codes.filter(x => Math.floor(x / 2) % 2 === 1).length;
if (numRows.length !== eligCount) throw new Error('numeric row count mismatch');
const names = D.names.split('|');
const chainRows = D.chains.split(';');
const cats = D.cats.split('|'), chainNames = D.chainNames.split('|');
const watch = new Set(D.watch.split('.').map(x => slugs[parseInt(x, 36)]));
const protocols = [];
let ni = 0, ri = 0;
const asOfMs = Date.parse(D.asOf + 'T00:00:00Z');
for (let i = 0; i < slugs.length; i++) {
const slug = slugs[i];
const eligible = Math.floor(codes[i] / 2) % 2 === 1;
const marker = codes[i] % 2 === 1;
const p = { slug, name: slug, category: null, chains: [], tvl_usd: 0, change_7d: null,
mcap_usd: null, listed_at: null, gecko_id: marker ? 'recorded' : null,
symbol: null, eligible, marker, watch: watch.has(slug),
reason: codes[i] < 4 ? null : D.reasons[Math.floor(codes[i] / 4) - 1] };
if (eligible) {
const f = numRows[ni++].split(',');
if (f.length !== 5) throw new Error('numeric row width mismatch');
p.category = cats[parseInt(f[0], 36)] === 'null' ? null : cats[parseInt(f[0], 36)];
p.tvl_usd = parseInt(f[1], 36);
p.mcap_usd = f[2] === '-' ? null : parseInt(f[2], 36);
p.listed_at = f[3] === '-' ? null :
new Date(Date.UTC(2020,0,1) + parseInt(f[3], 36) * DAY).toISOString().slice(0,10);
p.change_7d = f[4] === '-' ? null : parseInt(f[4], 36) / 10000;
if (!marker) {
p.name = names[ri] || slug.split('-')
.map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
p.chains = chainRows[ri] === '' ? [] : chainRows[ri].split('.').map(k => chainNames[parseInt(k, 36)]);
ri++;
}
}
p.ageDays = p.listed_at === null ? null :
Math.round((asOfMs - Date.parse(p.listed_at + 'T00:00:00Z')) / DAY);
protocols.push(p);
}
if (ri !== names.length || ri !== chainRows.length) throw new Error('ranked extras mismatch');
return { asOf: D.asOf, floor: D.floor, protocols, watchlist: [...watch] };
}
function wls(P, w) {
let sw=0,sx=0,sy=0,sxx=0,sxy=0;
for (let i=0;i<P.length;i++){ const x=P[i][0],y=P[i][1],wi=w[i];
sw+=wi; sx+=wi*x; sy+=wi*y; sxx+=wi*x*x; sxy+=wi*x*y; }
const d = sw*sxx - sx*sx;
return [(sy*sxx - sx*sxy)/d, (sw*sxy - sx*sy)/d];
}
const ols = P => wls(P, P.map(()=>1));
function huber(P) {
let b = ols(P);
for (let it=1; it<20; it++) {
const r = P.map(([x,y]) => y - b[0] - b[1]*x);
const c = median(r);
const scale = Math.max(1e-6, 1.4826 * median(r.map(v => Math.abs(v-c))));
b = wls(P, r.map(v => { const u = Math.abs(v)/(1.345*scale); return u<=1 ? 1 : 1/u; }));
}
return b;
}
const xyOf = rows => rows.map(p => [Math.log(p.tvl_usd/FLOOR), Math.log(p.mcap_usd)]);
function features(train, rows, kind) {
kind = kind || 'full';
const q = (train.filter(p=>p.marker).length + 0.5) / (train.length + 1);
const medAge = median(train.filter(p=>p.ageDays!==null).map(p=>p.ageDays));
const cnt = {};
for (const p of train) { const c = p.category ?? 'null';
cnt[c] = cnt[c] || [0,0]; cnt[c][0]++; if (p.marker) cnt[c][1]++; }
return rows.map(p => {
const c = cnt[p.category ?? 'null'];
const enc = c ? logit((c[1]+10*q)/(c[0]+10)) - logit(q) : 0;
const full = [1, Math.log(p.tvl_usd/FLOOR),
Math.log(1 + (p.ageDays===null ? medAge : p.ageDays)/365),
p.ageDays===null ? 1 : 0, enc];
if (kind==='growth') full.push(Math.asinh((p.change_7d??0)/10));
return kind === 'nocat' ? full.slice(0,4) : full;
});
}
function solveLin(A, b) {
const n = b.length, M = A.map((r,i) => [...r, b[i]]);
for (let c=0;c<n;c++) {
let piv=c;
for (let r=c+1;r<n;r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv=r;
[M[c],M[piv]] = [M[piv],M[c]];
for (let r=0;r<n;r++) { if (r===c) continue;
const f = M[r][c]/M[c][c];
for (let k=c;k<=n;k++) M[r][k] -= f*M[c][k]; }
}
return M.map((r,i) => r[n]/r[i]);
}
function fitLogit(F, y, ridge) {
ridge = ridge ?? 1;
const d = F[0].length;
let beta = new Array(d).fill(0);
for (let it=0; it<40; it++) {
const g = new Array(d).fill(0), H = Array.from({length:d}, () => new Array(d).fill(0));
F.forEach((f,i) => {
const z = f.reduce((t,v,j)=>t+v*beta[j],0), p = sigmoid(z), w = p*(1-p);
for (let j=0;j<d;j++) { g[j] += f[j]*(y[i]-p);
for (let k=0;k<d;k++) H[j][k] += f[j]*f[k]*w; }
});
for (let j=1;j<d;j++) { g[j] -= ridge*beta[j]; H[j][j] += ridge; }
const step = solveLin(H, g);
const mx = Math.max(...step.map(Math.abs));
if (mx < 1e-9) break;
const cap = mx > 3 ? 3/mx : 1;
beta = beta.map((v,j) => v + step[j]*cap);
}
return beta;
}
function predictProp(train, rows, kind) {
const beta = fitLogit(features(train, train, kind), train.map(p=>p.marker?1:0));
return features(train, rows, kind).map(f => sigmoid(f.reduce((t,v,j)=>t+v*beta[j],0)));
}
function looQuantiles(peers) {
const P = xyOf(peers);
const err = peers.map((p,i) => {
const b = huber(xyOf(peers.filter((_,j)=>j!==i)));
return P[i][1] - b[0] - b[1]*P[i][0];
}).sort((a,b)=>a-b);
const q = x => err[Math.floor(x*err.length)];
return { q10:q(0.10), q25:q(0.25), q75:q(0.75), q90:q(0.90) };
}
function econDefaults(r) {
const C = r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50;
const H = r.ageDays === null ? 45 : r.ageDays < 180 ? 60 : r.ageDays < 365 ? 45 : 30;
const cs = [...r.chains].sort();
let chain = cs[0] || 'Ethereum', G = feeOf(chain);
for (const c of cs) if (feeOf(c) < G) { G = feeOf(c); chain = c; }
return { C, H, chain, G };
}
function econ(r, opt) {
opt = opt || {};
const C = opt.C ?? r.C, H = opt.H ?? r.H, G = opt.G ?? r.G;
const P = opt.P ?? 0.03, M = opt.M ?? 1, L = opt.L ?? 0;
const extra = opt.extra ?? 0, hurdle = opt.hurdle ?? 25;
const V = opt.V ?? r.implied;
const v = Math.max(1, Math.round(H/30));
const minutes = 45 + 5*v, hours = minutes/60;
const feeCash = G*(6+v) + 0.002*C + extra;
const oppCost = C*0.045*H/365;
const stress = L*C;
const cost = feeCash + oppCost + stress;
const Nraw = 1500*Math.sqrt(r.tvl_usd/FLOOR);
const N = Math.max(100, Nraw*M);
const w = Math.sqrt(C/100) * Math.min(1, H/180);
const share = w/(N-1+w);
const gross = P*V*share, net = gross - cost, netHour = net/hours;
const verdict = net <= 0 ? 'SKIP' : netHour >= hurdle ? 'FARM' : 'MARGINAL';
const poolBE = cost/(V*share);
const poolHurdle = (cost + hurdle*hours)/(V*share);
const Nmax = 1 - w + P*V*w/(cost + hurdle*hours);
return { C,H,G,chain:r.chain,P,M,L,extra,hurdle,V,v,minutes,hours,feeCash,oppCost,stress,cost,
Nraw,N,w,share,gross,net,netHour,verdict,poolBE,poolHurdle,Nmax,
crowdMax: Nmax/Nraw };
}
function validateParams(o) {
const errs = [];
const num = (k,v) => { if (!Number.isFinite(v)) errs.push(k+' must be a finite number'); };
num('capital',o.C); num('hold',o.H); num('pool',o.P); num('crowd',o.M);
num('fee',o.G); num('extra',o.extra); num('hurdle',o.hurdle); num('loss',o.L);
if (o.C <= 0) errs.push('capital must be > 0');
if (o.H <= 0 || o.H > 365) errs.push('hold must be 1..365 days');
if (o.P < 0 || o.P > 1) errs.push('pool fraction must be 0..1');
if (o.M <= 0) errs.push('crowd multiplier must be > 0');
if (o.G < 0 || o.extra < 0 || o.hurdle < 0) errs.push('fee/extra/hurdle must be >= 0');
if (o.L < 0 || o.L > 1) errs.push('principal-loss stress must be 0..1');
return errs;
}
const ADAPTERS = [
[/Lending|Collateral Markets|Uncollateralized/, 'lending'],
[/CDP/, 'cdp'],
[/Risk Curators|Onchain Capital Allocator|Yield|Farm|Indexes|Liquidity Manager|Leveraged/, 'vault'],
[/RWA/, 'rwa'],
[/Prediction/, 'prediction'],
[/Card|OTC|CeDeFi/, 'account'],
[/Insurance/, 'insurance'],
[/Basis|Derivatives|Interest Rate/, 'derivative'],
[/Bridge|Wrapper|BTC|Chain/, 'bridge'],
[/Governance/, 'governance'],
[/Dexs|Payments|Launchpad|Privacy|Synthetics|Staking|Restaking|Locker|AI|Stablecoin|Options/, 'app'],
];
const adapterOf = cat => { for (const [re,k] of ADAPTERS) if (re.test(cat||'')) return k; return 'unknown'; };
const ROLE = {
lending:'supply a supported underlying asset (no borrowing/leverage)',
cdp:'post collateral and manage the debt position, or the documented manager role',
vault:'deposit the named pool/vault asset and hold the receipt position',
rwa:'buy the documented underlying claim only after legal/access checks',
prediction:'take a sized position only if eligible; settlement loss is real',
account:'open the documented account route; custody/credit terms decide',
insurance:'choose cover-buyer or underwriter role explicitly; premium and loss differ',
derivative:'open the named instrument; maturity, margin, unwind understood',
bridge:'move the asset across the documented route; keep redemption open',
governance:'join only a documented program (asset, action, claim rule)',
app:'use the product core action with a named asset and role',
unknown:'research only: route, asset, action, exit undocumented',
};
const WORKFLOWS = {
'curvance': { title:'Documented workflow — Curvance lending',
body:'Docs show depositing USDC into a market-specific cUSDC; plain lending differs from posting collateral. Check market, deposit availability and allowance (approve only if required). Withdrawal depends on liquidity, pause, cooldown and health checks. Monad route, eligibility, fees and incentives unverified; not a Curvance-token swap or launch-reward promise.',
sources:['https://docs.curvance.com/app/developer-docs/quick-start-guides/loans-and-collateral/lend-assets',
'https://docs.curvance.com/app/developer-docs/quick-start-guides/loans-and-collateral/withdraw'] },
'lofty': { title:'Documented workflow — Lofty property shares',
body:'Buying shares in a per-property LLC after identity verification, via supported funding. Check property, eligibility, fees, selling and cash withdrawal; a sell order is not immediate liquidity. Algorand route and any incentive unverified; generic costs do not cover the whole route — see fee sensitivity.',
sources:['https://www.lofty.ai/how-it-works'] },
'marginfi-lending': { title:'Documented workflow — marginfi now points to Project 0',
body:'app.marginfi.com directs users/positions to Project 0. Guides document native Bank deposits (e.g. USDC/SOL); interest accrues automatically, no harvest claim. Check account, Bank, asset, withdrawal liquidity. Campaign eligibility unverified; no launch reward or all-in cost proven. No borrowing/leverage to look active.',
sources:['https://app.marginfi.com/','https://docs.marginfi.com/guides/lending-and-earning-yield'] },
};
function planSteps(r, e) {
const kind = adapterOf(r.category);
const role = ROLE[kind];
const wf = WORKFLOWS[r.slug];
const money = x => '$' + x.toFixed(2);
const steps = [
{ text:`Verify official route for ${r.name} on ${e.chain}: access, eligibility, reward rule, stop condition. Readiness stays UNVERIFIED until you confirm it.`, minutes:10, cost:0 },
{ text:`Name asset, role and exit before funding: ${role}. Protocol name is not an asset; no native-token swap assumed.`, minutes:5, cost:0 },
{ text:`Entry conversion only if needed, from a funded ${e.chain} wallet; bridging is extra, not free. Budget ${money(e.G + 0.001*e.C)}.`, minutes:5, cost:e.G + 0.001*e.C },
{ text:`Setup/permission only if required; check existing allowance first. Budget ${money(e.G)}.`, minutes:5, cost:e.G },
{ text:`Product action with ${money(e.C)} deployed: ${role}. Stop if asset/role/exit undocumented. Budget ${money(e.G)}.`, minutes:5, cost:e.G },
{ text:`Monitor ${e.v}× over ${e.H} days with a stopping rule; repeats not assumed rewarded. Budget ${money(e.v*e.G)}.`, minutes:5*e.v, cost:e.v*e.G },
{ text:`Check/realise benefit only if a program exists; automatic yield needs no harvest. Reserve budget ${money(e.G)}.`, minutes:5, cost:e.G },
{ text:`Exit (redeem/repay/sell/unwind per role) after checking liquidity, pauses, cooldowns. Budget ${money(e.G)}.`, minutes:5, cost:e.G },
{ text:`Exit conversion only if needed; verify balance and fees. Budget ${money(e.G + 0.001*e.C)}.`, minutes:5, cost:e.G + 0.001*e.C },
{ text:`Reconcile: opportunity cost ${money(e.oppCost)}${e.stress>0 ? ' + principal stress ' + money(e.stress) : ''}${e.extra>0 ? ' + extra fees ' + money(e.extra) : ''} over ${e.H} days; fees need cash reserve beyond capital.`, minutes:0, cost:e.oppCost + e.stress + e.extra },
];
if (wf) steps[4].text = wf.title + ': ' + wf.body.slice(0, 380) + ` Budget ${money(e.G)}.`;
return steps;
}
function build(snapshot) {
const protocols = snapshot.protocols.map(p => ({ ...p,
marker: typeof p.marker === 'boolean' ? p.marker : hasMarker(p),
eligible: typeof p.eligible === 'boolean' ? p.eligible : exclusionReason(p) === null,
reason: p.reason !== undefined ? p.reason : exclusionReason(p),
watch: snapshot.watchlist.includes(p.slug),
ageDays: p.listed_at === null ? null :
Math.round((Date.parse(snapshot.asOf+'T00:00:00Z') -
Date.parse(p.listed_at+'T00:00:00Z'))/DAY) }));
const elig = protocols.filter(p => p.eligible);
const peers = elig.filter(p => p.marker && p.mcap_usd > 0);
const ranked0 = elig.filter(p => !p.marker);
const vb = huber(xyOf(peers));
const pb = fitLogit(features(elig, elig), elig.map(p=>p.marker?1:0));
const F = features(elig, ranked0);
const rows = ranked0.map((p,i) => {
const cond = Math.exp(vb[0] + vb[1]*Math.log(p.tvl_usd/FLOOR));
const prop = sigmoid(F[i].reduce((t,v,j)=>t+v*pb[j],0));
const r = { ...p, cond, prop, implied: Math.max(1, Math.round(cond*prop)) };
Object.assign(r, econDefaults(r));
return r;
}).sort((a,b) => b.implied - a.implied || bySlug(a,b));
rows.forEach((r,i) => r.rank = i+1);
const eligSorted = [...elig].sort(bySlug);
let state = 20261211 >>> 0;
const nextU = () => { state ^= state<<13; state>>>=0; state ^= state>>>17;
state ^= state<<5; state>>>=0; return state/4294967296; };
const ranksBy = {}; rows.forEach(r => ranksBy[r.slug] = []);
const bootMeta = { firstIdx:[], pricedCounts:[], firstValue:null, firstProp:null, firstTop5:null };
for (let rep=0; rep<128; rep++) {
const idx = [];
for (let i=0;i<eligSorted.length;i++) {
const id = Math.floor(nextU()*eligSorted.length);
idx.push(id);
if (rep===0 && i<10) bootMeta.firstIdx.push(id);
}
const sample = idx.map(i => eligSorted[i]);
const priced = sample.filter(p => p.marker && p.mcap_usd > 0);
bootMeta.pricedCounts.push(priced.length);
const vbeta = huber(xyOf(priced));
const pbeta = fitLogit(features(sample, sample), sample.map(p=>p.marker?1:0));
if (rep===0) { bootMeta.firstValue = vbeta; bootMeta.firstProp = pbeta; }
const Fs = features(sample, ranked0);
const list = ranked0.map((p,i) => {
const cond = Math.exp(vbeta[0] + vbeta[1]*Math.log(p.tvl_usd/FLOOR));
const prop = sigmoid(Fs[i].reduce((t,v,j)=>t+v*pbeta[j],0));
return { slug:p.slug, implied:Math.max(1, Math.round(cond*prop)) };
}).sort((a,b) => b.implied - a.implied || bySlug(a,b));
if (rep===0) bootMeta.firstTop5 = list.slice(0,5);
list.forEach((r,i) => ranksBy[r.slug].push(i+1));
}
bootMeta.finalState = state;
for (const r of rows) {
const rs = [...ranksBy[r.slug]].sort((a,b)=>a-b);
r.bootRanks = ranksBy[r.slug];
r.bootMedian = median(rs);
r.bootP10 = rs[Math.floor(0.10*128)];
r.bootP90 = rs[Math.floor(0.90*128)];
r.bootTop10 = rs.filter(x=>x<=10).length;
}
const peersByCat = {};
for (const p of peers) { const c = p.category ?? 'null';
(peersByCat[c] = peersByCat[c] || []).push(p); }
const globalPeers = [...peers];
for (const r of rows) {
const same = peersByCat[r.category ?? 'null'] || [];
r.peerN = same.length;
const pool = same.length ? same : globalPeers;
r.peerCross = same.length === 0;
r.neighbors = [...pool].sort((a,b) =>
Math.abs(Math.log(a.tvl_usd/r.tvl_usd)) - Math.abs(Math.log(b.tvl_usd/r.tvl_usd)) ||
bySlug(a,b)).slice(0,3)
.map(p => ({ slug:p.slug, name:p.name===p.slug ? p.slug.split('-').map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(' ') : p.name, category:p.category,
tvl:p.tvl_usd, mcap:p.mcap_usd }));
if (same.length) {
const tvls = same.map(p=>p.tvl_usd);
r.peerRange = [Math.min(...tvls), Math.max(...tvls)];
r.peerInRange = r.tvl_usd >= r.peerRange[0] && r.tvl_usd <= r.peerRange[1];
} else { r.peerRange = null; r.peerInRange = null; }
}
const ve = looQuantiles(peers);
for (const r of rows) {
r.band50 = [r.cond*Math.exp(ve.q25), r.cond*Math.exp(ve.q75)];
r.band80 = [r.cond*Math.exp(ve.q10), r.cond*Math.exp(ve.q90)];
r.econ = econ(r);
r.steps = planSteps(r, r.econ);
r.readiness = 'UNVERIFIED';
r.workflow = WORKFLOWS[r.slug] || null;
}
const pe = (snapshot.metrics && snapshot.metrics.propEval) || null;
const ledger = protocols.map(p => ({ slug:p.slug, name:p.name===p.slug ? p.slug.split('-').map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(' ') : p.name, category:p.category,
status: p.eligible && !p.marker ? 'ranked' : p.marker ? 'recorded' : 'aside',
reason: p.eligible ? (p.marker ? 'token marker recorded' : 'no token recorded')
: p.reason, watch:p.watch }));
const summary = {
asOf: snapshot.asOf, total: protocols.length, ranked: rows.length,
recorded: ledger.filter(l=>l.status==='recorded').length,
aside: ledger.filter(l=>l.status==='aside').length,
watch: rows.filter(r=>r.watch).length,
offList: rows.filter(r=>!r.watch && r.tvl_usd>=FLOOR).length,
early: rows.filter(r=>r.tvl_usd<FLOOR).length,
eligible: elig.length, markerPos: elig.filter(p=>p.marker).length,
pricedPeers: peers.length,
noPositiveMcap: elig.filter(p=>p.marker && !(p.mcap_usd>0)).length,
totalImplied: rows.reduce((t,r)=>t+r.implied,0),
valueBeta: vb, propBeta: pb, quantiles: ve,
valueEval: (snapshot.metrics && snapshot.metrics.valueEval) || null, propEval: pe, bootMeta,
};
return { rows, ledger, summary, elig, peers, protocols };
}
function verify(built, snapshot) {
const errs = [];
const { rows, ledger, summary } = built;
const slugs = new Set(rows.map(r=>r.slug));
if (slugs.size !== rows.length) errs.push('duplicate slug on board');
for (const w of snapshot.watchlist) if (!slugs.has(w)) errs.push('missing watchlist '+w);
rows.forEach((r,i) => {
if (r.rank !== i+1) errs.push('rank sequence broken at '+r.slug);
if (i>0 && (rows[i-1].implied < r.implied ||
(rows[i-1].implied === r.implied && rows[i-1].slug > r.slug)))
errs.push('board order broken at '+r.slug);
const expect = Math.max(1, Math.round(r.cond*r.prop));
if (expect !== r.implied) errs.push('stale implied at '+r.slug);
const e = econ(r);
if (e.verdict !== r.econ.verdict) errs.push('stale verdict at '+r.slug);
if (!(e.share >= 0 && e.share < 1)) errs.push('share out of range at '+r.slug);
const stepCost = r.steps.reduce((t,s)=>t+s.cost,0);
const stepMin = r.steps.reduce((t,s)=>t+s.minutes,0);
if (Math.abs(stepCost - e.cost) > 1e-9) errs.push('step cost mismatch at '+r.slug);
if (stepMin !== e.minutes) errs.push('step minutes mismatch at '+r.slug);
for (const s of r.steps) {
if (s.text.length < 20 || s.text.length > 600) errs.push('step length at '+r.slug);
if (!(s.cost >= 0) || !Number.isFinite(s.cost)) errs.push('step cost invalid at '+r.slug);
}
if (r.bootRanks.length !== 128) errs.push('bootstrap ranks missing at '+r.slug);
});
if (summary.totalImplied !== rows.reduce((t,r)=>t+r.implied,0))
errs.push('stale total implied');
if (ledger.length !== summary.total) errs.push('ledger size mismatch');
const top10 = rows.reduce((t,r)=>t+r.bootTop10,0);
if (top10 !== 1280) errs.push('bootstrap top-10 sum '+top10+' != 1280');
return errs;
}
return { FLOOR, FEE, feeOf, exclusionReason, hasMarker, decodeData, huber, ols,
features, fitLogit, predictProp, looQuantiles, xyOf, econDefaults, econ,
validateParams, adapterOf, planSteps, WORKFLOWS, build, verify, median };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Radar;
if (typeof window !== 'undefined') window.Radar = Radar;
