// Dashboard: one state; decisions from RadarCore at full precision.
'use strict';
const model = RadarCore.buildAll(globalThis.RADAR_DATA);
let params = {...model.baselineParams}, board = model.board, selected = null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g,(c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = (v) => v >= 1e9 ? '$'+(v/1e9).toFixed(2)+'B' : v >= 1e6 ? '$'+(v/1e6).toFixed(2)+'M'
: v >= 1e3 ? '$'+(v/1e3).toFixed(1)+'k' : '$'+v.toFixed(2);
const usdFull = (v) => '$'+v.toLocaleString('en-US',{maximumFractionDigits:2});
const pct = (v) => (v === null ? 'n/a' : (v > 0 ? '+' : '')+v.toFixed(1)+'%');
$('asof').textContent = model.data.asOf;
for (const c of [...new Set(board.rows.map((r) => r.category))].sort()) {
const o = document.createElement('option'); o.value = c; o.textContent = c; $('f-category').appendChild(o);
}
function renderKpis() {
const ve = model.valueEval, pe = model.propEval;
const cards = [
['×'+ve.miss.toFixed(2), `median held-out value miss · nested LOO log-RMSE ${ve.rmse.toFixed(3)} vs flat-multiple ${ve.baseRmse.toFixed(3)} (n=${ve.n})`],
[pe.brier.toFixed(3), `propensity Brier, nested 5-fold · baseline ${pe.baseBrier.toFixed(3)} (n=${pe.n})`],
[pe.auc.toFixed(3), 'propensity AUC, same held-out records'],
[Math.round(100*ve.cov50/ve.n)+'% / '+Math.round(100*ve.cov80/ve.n)+'%',
`outer interval coverage, nominal 50%/80% (${ve.cov50}/${ve.n}, ${ve.cov80}/${ve.n})`],
[board.counts.FARM+' FARM', `${board.counts.MARGINAL} marginal · ${board.counts.SKIP} skip · implied total ${usd(board.totalImplied)}`],
['40/40', 'watchlist on board · ledger 198+416+144=758'],
];
$('kpis').innerHTML = cards.map(([b,s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
}
function renderChecks() {
$('checkstrip').innerHTML = RadarCore.verify(model,board).map((c) =>
`<span class="pill${c.ok ? '' : ' fail'}">${c.ok ? '✓' : '✗'} ${esc(c.label)}</span>`).join('');
}
function visibleRows() {
const q = $('f-search').value.trim().toLowerCase();
const cat = $('f-category').value, verdict = $('f-verdict').value, ticket = $('f-ticket').value;
const rows = board.rows.filter((r) => (!cat || r.category === cat) && (!verdict || r.verdict === verdict) &&
(!ticket || r.plan.capital === Number(ticket)) && (!$('f-watch').checked || r.watch) &&
(!q || (r.name+' '+r.slug+' '+r.category+' '+r.plan.chain).toLowerCase().includes(q)));
const key = { rank:(a,b) => a.rank-b.rank, implied:(a,b) => b.implied-a.implied,
net:(a,b) => b.plan.netHour-a.plan.netHour, tvl:(a,b) => b.tvl-a.tvl,
score:(a,b) => b.propensity-a.propensity, name:(a,b) => a.name.localeCompare(b.name) }[$('f-sort').value];
return rows.sort(key);
}
function renderBoard() {
const rows = visibleRows();
$('shown').textContent = rows.length+' of '+board.rows.length+' ranked shown · rank is the full-board rank';
$('board-body').innerHTML = rows.map((r) => `<tr data-slug="${esc(r.slug)}" class="${r.slug === selected ? 'selected' : ''}">
<td>${r.rank}</td>
<td><span class="pname">${esc(r.name)}</span>${r.watch ? ' <span class="star">★</span>' : ''}<br><span class="slug">${esc(r.slug)}</span></td>
<td>${esc(r.category)}</td>
<td class="num">${usd(r.tvl)}<br><span class="${r.growth !== null && r.growth < 0 ? 'neg' : 'pos'}">${pct(r.growth)}</span></td>
<td class="num">${usd(r.conditional)}<br><span class="small">${usd(r.band80[0])} … ${usd(r.band80[1])}</span></td>
<td class="num">${r.propensity.toFixed(3)}</td><td class="num"><b>${usd(r.implied)}</b></td>
<td>${usd(r.plan.capital)} · ${esc(r.plan.chain)}</td>
<td class="num">${r.plan.netHour < 0 ? '−' : ''}$${Math.abs(r.plan.netHour).toFixed(0)}<br><span class="small">${r.plan.hold}d hold</span></td>
<td><span class="verdict v-${r.verdict}">${r.verdict}</span></td></tr>`).join('');
for (const tr of $('board-body').querySelectorAll('tr'))
tr.addEventListener('click',() => { selected = tr.dataset.slug; renderBoard(); renderDetail(); $('detail').scrollIntoView({block:'start'}); });
}
function renderDetail() {
const r = board.rows.find((x) => x.slug === selected);
if (!r) { $('detail').innerHTML = '<p class="note">Select a row for derivation and farm plan.</p>'; return; }
const p = r.plan;
const sens = [0.01,0.03,0.06].map((pool) => {
const alt = RadarCore.buildBoard(model,{...params,pool}).rows.find((x) => x.slug === r.slug);
return `pool ${(pool*100).toFixed(0)}%: net $${alt.plan.netHour.toFixed(2)}/h (${alt.verdict})`;
}).join(' · ');
$('detail').innerHTML = `<div class="detail-card">
<h2>#${r.rank} ${esc(r.name)}${r.watch ? ' ★' : ''} · ${esc(r.category)} · TVL ${usd(r.tvl)} · age ${r.age === null ? 'unknown' : r.age+'d'} · chain ${esc(p.chain)}</h2>
<div class="deriv">
ln(conditional) = ${board.pivotIntercept.toFixed(4)} + ${params.slope.toFixed(4)} × ln(TVL/$250M) = ${board.pivotIntercept.toFixed(4)} + ${params.slope.toFixed(4)} × ${r.logRatio.toFixed(4)} = ${r.logPred.toFixed(4)}<br>
conditional = exp(${r.logPred.toFixed(4)}) = ${usdFull(r.conditional)} · 50% band ${usd(r.band50[0])} … ${usd(r.band50[1])} · 80% ${usd(r.band80[0])} … ${usd(r.band80[1])}<br>
implied = ${usdFull(r.conditional)} × propensity ${r.propensity.toFixed(4)} = <b>${usdFull(r.implied)}</b> (rounded once)
</div>
<p>Farm scenario (assumptions, not fitted): capital ${usd(p.capital)}, hold ${p.hold}d, ~${Math.round(p.wallets).toLocaleString('en-US')} wallets (assumed), pool ${(params.pool*100).toFixed(1)}% of implied (assumed), hurdle $${params.hurdle}/active hour.</p>
<p class="small">Sensitivity: ${esc(sens)}</p>
<table class="steps"><tbody>${p.steps.map((s) =>
`<tr><td>${esc(s.text)}</td><td class="num">${s.tx} tx</td><td class="num">$${s.cost.toFixed(2)}</td><td class="num">${s.minutes}m</td></tr>`).join('')}
</tbody></table>
<p class="net${p.net <= 0 ? ' bad' : ''}">Gross $${p.gross.toFixed(2)} − cost $${p.cost.toFixed(2)} = net $${p.net.toFixed(2)} over ${p.hours.toFixed(2)} active hours = $${p.netHour.toFixed(2)}/h → ${r.verdict}</p>
</div>`;
}
function renderEvidence() {
const ve = model.valueEval, pe = model.propEval;
const vRows = model.valueDiag.map((d) => `<tr><td>${esc(d.cand.label)}${d.cand.id === model.valueCand.id ? ' <b>(selected)</b>' : ''}</td><td class="num">${d.looRmse.toFixed(4)}</td><td class="num">${d.cohortRmse.toFixed(4)}</td></tr>`).join('');
const pRows = model.propDiag.map((d) => `<tr><td>${esc(d.cand.label)}${d.cand.id === model.propCand.id ? ' <b>(selected)</b>' : ''}</td><td class="num">${d.foldBrier.toFixed(4)}</td><td class="num">${d.cohortBrier.toFixed(4)}</td></tr>`).join('');
$('tab-evidence').innerHTML = `<div class="ev-grid">
<div class="ev-card"><h3>Value candidates (92 priced peers)</h3>
<table><thead><tr><th>Candidate</th><th class="num">LOO log-RMSE</th><th class="num">Cohort log-RMSE</th></tr></thead><tbody>${vRows}</tbody></table>
<p>Adoption needs both diagnostics won. Headline nested: selection, fitting, interval calibration repeat in
each outer fold. Nested LOO log-RMSE <b>${ve.rmse.toFixed(4)}</b> vs flat-multiple ${ve.baseRmse.toFixed(4)};
median miss ×${ve.miss.toFixed(2)}; coverage ${ve.cov50}/${ve.n} (50%), ${ve.cov80}/${ve.n} (80%). Nested
cohort (${ve.cohortTrain}/${ve.cohortTest}, ${esc(ve.cohortCand)}): ${ve.cohortRmse.toFixed(4)} vs
${ve.cohortBase.toFixed(4)}. Cohort = listing-age holdout, not walk-forward. Growth lost both, rejected;
7d growth shown as data only.</p></div>
<div class="ev-card"><h3>Propensity candidates (442 eligible)</h3>
<table><thead><tr><th>Candidate</th><th class="num">5-fold Brier</th><th class="num">Cohort Brier</th></tr></thead><tbody>${pRows}</tbody></table>
<p>Target: recorded marker (symbol/Gecko ID), ${pe.positives}/${pe.n}. Category encoding, median age, baseline
relearned per fold. Nested 5-fold Brier <b>${pe.brier.toFixed(4)}</b> vs baseline ${pe.baseBrier.toFixed(4)};
AUC ${pe.auc.toFixed(4)}. Nested cohort (${pe.cohortTrain}/${pe.cohortTest}, ${esc(pe.cohortCand)}):
${pe.cohortBrier.toFixed(4)} vs ${pe.cohortBase.toFixed(4)}. Growth won 5-fold, lost cohort, rejected.
Score = prevalence, not launch forecast.</p></div>
<div class="ev-card"><h3>Population</h3>
<p>758 = 198 ranked (40 watchlist + 20 off-list ≥$50M + 138 early) + 416 recorded-token + 144 set aside with
reasons. Excluded: CEX/bridge/liquid-staking/restaking/restaked-BTC, versioned names, wrapped/staked names,
exchange-prefixed; watchlist mandatory. Same rule: 92 peers, 442 propensity observations.</p></div>
<div class="ev-card"><h3>Farm assumptions</h3>
<p>Pool 3% of implied, 1,500 wallets at $50M × sqrt(TVL), 180d season, ticket by TVL, hold by age, tx-level
gas on cheapest recorded chain, 10 bps swaps, 4.5% opportunity cost, $25/active-hour hurdle. None fitted;
scenario panel moves them together, verdicts/KPIs/ranks recompute from one state. Metadata does not prove
any action/reward exists.</p></div>
</div>`;
}
function renderLedger() {
const q = $('l-search').value.trim().toLowerCase(), group = $('l-group').value;
const rows = model.data.all.filter((p) => (!group || p.group === group) && (!q || (p.slug+' '+p.name).toLowerCase().includes(q)));
$('l-shown').textContent = rows.length+' of 758 identities';
$('ledger-body').innerHTML = rows.map((p) =>
`<tr><td>${esc(p.slug)}</td><td>${esc(p.name)}</td><td>${esc(p.category)}</td><td>${esc(p.group)}</td><td>${esc(p.ledgerReason)}</td></tr>`).join('');
}
function renderPeers() {
$('peers-body').innerHTML = model.peers.map((p) => `<tr><td><span class="pname">${esc(p.name)}</span><br><span class="slug">${esc(p.slug)}</span></td>
<td>${esc(p.category)}</td><td class="num">${usd(p.tvl)}</td><td class="num">${usd(p.mcap)}</td>
<td class="num">${p.age === null ? 'unknown' : p.age}</td><td class="num">${pct(p.growth)}</td></tr>`).join('');
}
function syncScenario() {
$('in-pool').value = params.pool*100; $('v-pool').textContent = (params.pool*100).toFixed(1)+'%';
$('in-wallet').value = params.walletMult; $('v-wallet').textContent = params.walletMult.toFixed(2)+'×';
$('in-hurdle').value = params.hurdle; $('v-hurdle').textContent = '$'+params.hurdle;
$('in-slope').value = params.slope; $('v-slope').textContent = params.slope.toFixed(3);
const isBase = JSON.stringify(params) === JSON.stringify(model.baselineParams);
$('state-badge').textContent = isBase ? 'baseline' : 'scenario (validation KPIs remain baseline)';
$('state-badge').className = 'badge'+(isBase ? '' : ' scenario');
}
function refresh() {
board = RadarCore.buildBoard(model, params);
syncScenario(); renderKpis(); renderChecks(); renderBoard(); renderDetail();
}
for (const id of ['f-search','f-category','f-verdict','f-ticket','f-watch','f-sort']) $(id).addEventListener('input', renderBoard);
for (const id of ['l-search','l-group']) $(id).addEventListener('input', renderLedger);
$('scenario-toggle').addEventListener('click',() => { $('scenario').hidden = !$('scenario').hidden; });
$('in-pool').addEventListener('input',(e) => { params.pool = Number(e.target.value)/100; refresh(); });
$('in-wallet').addEventListener('input',(e) => { params.walletMult = Number(e.target.value); refresh(); });
$('in-hurdle').addEventListener('input',(e) => { params.hurdle = Number(e.target.value); refresh(); });
$('in-slope').addEventListener('input',(e) => { params.slope = Number(e.target.value); refresh(); });
$('reset').addEventListener('click',() => { params = {...model.baselineParams}; refresh(); });
for (const btn of document.querySelectorAll('#tabs button[data-tab]')) btn.addEventListener('click',() => {
for (const b of document.querySelectorAll('#tabs button[data-tab]')) b.classList.toggle('active', b === btn);
for (const t of ['board','evidence','ledger','peers']) $('tab-'+t).hidden = t !== btn.dataset.tab;
});
const hashDetail = new URLSearchParams(location.hash.slice(1)).get('detail');
if (hashDetail && board.rows.some((r) => r.slug === hashDetail)) selected = hashDetail;
renderEvidence(); renderLedger(); renderPeers(); refresh();
