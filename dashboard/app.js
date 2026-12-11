'use strict';
const $=id=>document.getElementById(id);
const snapshot=Radar.decodeData(window.RADAR_DATA);
snapshot.metrics=window.RADAR_METRICS||null;
const built=Radar.build(snapshot),rows=built.rows,S=built.summary;
const fmt$=x=>'$'+Math.round(x).toLocaleString('en-US');
const fmtM=x=>x>=1e6?'$'+(x/1e6).toFixed(2)+'M':fmt$(x);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const BASE={P:0.03,M:1,hurdle:25,L:0,extra:0};
let state=fresh();
function fresh(){return{q:'',cat:'',verdict:'',watch:false,selOnly:false,sort:'rank',page:0,
detail:null,ledger:false,params:{...BASE},selected:[],edits:{},budgetCap:500,budgetMin:240,
loftyFees:false,error:''};}
const econOf=r=>Radar.econ(r,{...state.params,...(state.edits[r.slug]||{})});
function countsFor(opt){const c={FARM:0,MARGINAL:0,SKIP:0};
for(const r of rows)c[Radar.econ(r,opt).verdict]++;return c;}
const badge=v=>`<span class="badge ${v==='FARM'?'farm':v==='MARGINAL'?'marg':'skip'}">MODEL ${v}</span>`;
function renderEvidence(){
const ve=S.valueEval,pe=S.propEval;
$('snapDate').textContent=S.asOf==='2026-11-14'?'14 November 2026':S.asOf;
const kpi=(v,l)=>`<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
$('evidence').innerHTML=
kpi(`${S.ranked} ranked`,`${S.total} ledger = ${S.ranked} + ${S.recorded} recorded + ${S.aside} aside`)+
(ve?kpi(`${ve.looRmse.toFixed(3)} vs ${ve.looBase.toFixed(3)}`,'value LOO log-RMSE vs median-multiple')+
kpi(`${ve.cohortRmse.toFixed(3)} vs ${ve.cohortBase.toFixed(3)}`,`later-listed cohort (${ve.cohortN[0]}/${ve.cohortN[1]}, ${ve.cohortPick})`):'')+
(pe?kpi(`${pe.brier.toFixed(3)} vs ${pe.base.toFixed(3)}`,'propensity nested Brier vs prevalence')+
kpi(`${pe.cohortBrier.toFixed(3)} vs ${pe.cohortBase.toFixed(3)}`,`later-listed Brier (${pe.cohortN[0]}/${pe.cohortN[1]})`):'')+
kpi(`${S.pricedPeers}/${S.markerPos}`,'priced peers of marker-positive eligible')+
(ve?kpi('×'+ve.medianMiss.toFixed(2),'median held-out miss')+
kpi(`${ve.cov80}/${S.pricedPeers}`,'80% band coverage (nested)'):'');
const line=c=>`${c.FARM} MODEL FARM / ${c.MARGINAL} MARGINAL / ${c.SKIP} SKIP`;
$('stress').innerHTML=`<b>Scenario stress (separate counterfactuals):</b> baseline ${line(countsFor(BASE))}`+
` → principal stress 1% ${line(countsFor({...BASE,L:0.01}))}`+
` → pool 1% + crowd ×2 ${line(countsFor({P:0.01,M:2,hurdle:25,L:0,extra:0}))}`+
` <span class="small">Rank stability: 128 resamples, forms fixed — not launch/profit probability.</span>`;
const errs=Radar.verify(built,snapshot);
$('validationBody').innerHTML=errs.length?'<span class="err">'+errs.map(esc).join('<br>')+'</span>':
`Engine self-check passed: ${S.ranked} rows, watchlist ${S.watch}/${snapshot.watchlist.length}, `+
`total implied ${fmt$(S.totalImplied)}, bootstrap top-10 counts sum 1280, step budgets reconcile.`;
}
function renderControls(){
const cats=[...new Set(rows.map(r=>r.category))].sort(),p=state.params;
$('controls').innerHTML=`
<label>Search<input id="q" value="${esc(state.q)}" placeholder="name or slug"></label>
<label>Category<select id="cat"><option value="">All</option>
${cats.map(c=>`<option ${c===state.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
<label>Verdict<select id="verdict"><option value="">All</option>
${['FARM','MARGINAL','SKIP'].map(v=>`<option ${v===state.verdict?'selected':''}>${v}</option>`).join('')}</select></label>
<label>Sort<select id="sort">
${[['rank','Canonical rank'],['netHour','Net/hour'],['boot','Bootstrap median'],['tvl','TVL']]
.map(([v,l])=>`<option value="${v}" ${v===state.sort?'selected':''}>${l}</option>`).join('')}</select></label>
<label>Pool %<input id="pool" type="number" step="0.1" value="${p.P*100}"></label>
<label>Crowd ×<input id="crowd" type="number" step="0.1" value="${p.M}"></label>
<label>Hurdle $/h<input id="hurdle" type="number" step="1" value="${p.hurdle}"></label>
<label>Loss stress %<input id="loss" type="number" step="0.1" value="${p.L*100}"></label>
<label><span><input id="watch" type="checkbox" ${state.watch?'checked':''}> Watchlist</span></label>
<label><span><input id="selOnly" type="checkbox" ${state.selOnly?'checked':''}> Selected only</span></label>
<button id="ledgerBtn">${state.ledger?'Board':'Ledger 758'}</button>
<button id="resetBtn">Reset</button>
${state.error?`<span class="err">${esc(state.error)}</span>`:''}`;
const onFilter=()=>{state.selected=state.selected.filter(s=>filteredRows().some(r=>r.slug===s));
state.page=0;render();};
$('q').oninput=e=>{state.q=e.target.value;onFilter();};
$('cat').onchange=e=>{state.cat=e.target.value;onFilter();};
$('verdict').onchange=e=>{state.verdict=e.target.value;onFilter();};
$('sort').onchange=e=>{state.sort=e.target.value;state.page=0;render();};
$('watch').onchange=e=>{state.watch=e.target.checked;onFilter();};
$('selOnly').onchange=e=>{state.selOnly=e.target.checked;state.page=0;render();};
const onParam=()=>{
const next={P:Number($('pool').value)/100,M:Number($('crowd').value),
hurdle:Number($('hurdle').value),L:Number($('loss').value)/100,extra:0};
const errs=Radar.validateParams({C:100,H:30,G:0.25,...next});
state.error=errs.join('; ');
if(!errs.length)state.params=next;
render();};
for(const id of['pool','crowd','hurdle','loss'])$(id).onchange=onParam;
$('ledgerBtn').onclick=()=>{state.ledger=!state.ledger;state.detail=null;render();};
$('resetBtn').onclick=()=>{state=fresh();render();};
$('stateLine').textContent=JSON.stringify(state.params)===JSON.stringify(BASE)?'Baseline scenario':
`Scenario: pool ${(state.params.P*100).toFixed(1)}%, crowd ×${state.params.M}, hurdle $${state.params.hurdle}/h, loss ${(state.params.L*100).toFixed(1)}%`;
}
function filteredRows(){
let out=rows.filter(r=>
(!state.q||(r.name+' '+r.slug).toLowerCase().includes(state.q.toLowerCase()))&&
(!state.cat||r.category===state.cat)&&(!state.watch||r.watch)&&
(!state.selOnly||state.selected.includes(r.slug))&&
(!state.verdict||econOf(r).verdict===state.verdict));
if(state.sort==='netHour')out=[...out].sort((a,b)=>econOf(b).netHour-econOf(a).netHour);
if(state.sort==='boot')out=[...out].sort((a,b)=>a.bootMedian-b.bootMedian||a.rank-b.rank);
if(state.sort==='tvl')out=[...out].sort((a,b)=>b.tvl_usd-a.tvl_usd);
return out;
}
function renderBoard(){
const list=filteredRows(),per=25,pages=Math.max(1,Math.ceil(list.length/per));
state.page=Math.min(state.page,pages-1);
const pageRows=list.slice(state.page*per,state.page*per+per);
$('view').innerHTML=`
<p class="small">${state.selOnly?`Selected only: ${list.length} of ${rows.length}`:
`Showing ${list.length} of ${rows.length} ranked`} · canonical rank is by implied screening value;
economic sorting never changes it. Click row for detail; tick ≤3 for workbench.</p>
<table><thead><tr><th></th><th class="num">Rank</th><th>Protocol</th><th class="num">TVL</th>
<th class="num">Implied</th><th class="num">Cond. 80% band</th><th class="num">Boot rank p10–p90</th>
<th class="num">Peers</th><th class="num">Net/h</th><th>Verdict</th><th>Route</th></tr></thead>
<tbody>${pageRows.map(r=>{const e=econOf(r);return`<tr data-slug="${r.slug}">
<td><input type="checkbox" class="sel" data-slug="${r.slug}" ${state.selected.includes(r.slug)?'checked':''}></td>
<td class="num">${r.rank}</td>
<td><b>${esc(r.name)}</b><br><span class="small">${esc(r.category)}${r.watch?' · watchlist':''} · prop ≈${r.prop.toFixed(3)}</span></td>
<td class="num">${fmtM(r.tvl_usd)}</td><td class="num"><b>${fmtM(r.implied)}</b></td>
<td class="num">${fmtM(r.band80[0])}–${fmtM(r.band80[1])}</td>
<td class="num">${r.bootP10}–${r.bootP90}<br><span class="small">med ${r.bootMedian}, top10 ${r.bootTop10}/128</span></td>
<td class="num">${r.peerN}${r.peerCross?'*':''}</td>
<td class="num">$${e.netHour.toFixed(2)}</td><td>${badge(e.verdict)}</td>
<td><span class="badge route">${r.readiness}</span></td></tr>`;}).join('')}
</tbody></table>
<p class="small">* no same-category peer; global analogues in detail (cross-category).</p>
<div class="pager"><button id="prev" ${state.page===0?'disabled':''}>← Prev</button>
<span>Page ${state.page+1} / ${pages}</span>
<button id="next" ${state.page>=pages-1?'disabled':''}>Next →</button></div>
${renderWorkbench()}`;
document.querySelectorAll('tbody tr').forEach(tr=>tr.onclick=ev=>{
if(ev.target.classList.contains('sel'))return;
state.detail=tr.dataset.slug;render();});
document.querySelectorAll('.sel').forEach(cb=>cb.onchange=()=>{
const slug=cb.dataset.slug;
if(cb.checked){
if(state.selected.length>=3)state.error='Workbench holds at most 3 candidates';
else state.selected.push(slug);
}else state.selected=state.selected.filter(s=>s!==slug);
render();});
$('prev').onclick=()=>{state.page--;render();};
$('next').onclick=()=>{state.page++;render();};
bindWorkbench();
}
const wbRows=()=>state.selected.map(s=>rows.find(r=>r.slug===s)).filter(Boolean);
function aggregate(list,opt){
const t={cap:0,capDays:0,minutes:0,gross:0,cost:0,net:0,feeCash:0,opp:0};
for(const r of list){
const e=Radar.econ(r,{...opt,...(state.edits[r.slug]||{})});
t.cap+=e.C;t.capDays+=e.C*e.H;t.minutes+=e.minutes;t.gross+=e.gross;
t.cost+=e.cost;t.net+=e.net;t.feeCash+=e.feeCash;t.opp+=e.oppCost;}
t.netHour=t.minutes?t.net/(t.minutes/60):0;
return t;
}
function renderWorkbench(){
const list=wbRows();
if(!list.length)return'<p class="small">Workbench empty — tick ≤3 candidates: baseline vs 1% stress vs adverse pool/crowd.</p>';
const base=aggregate(list,state.params),
stress=aggregate(list,{...state.params,L:0.01}),
adverse=aggregate(list,{P:0.01,M:2,hurdle:state.params.hurdle,L:0,extra:0});
const cell=e=>`${badge(e.verdict)}<br><span class="small">$${e.netHour.toFixed(2)}/h</span>`;
const rowHtml=r=>{
const edit=state.edits[r.slug]||{};
const e=econOf(r),
es=Radar.econ(r,{...state.params,L:0.01,...edit}),
ea=Radar.econ(r,{P:0.01,M:2,hurdle:state.params.hurdle,L:0,extra:0,...edit});
return`<tr><td><b>${esc(r.name)}</b> <span class="small">#${r.rank}</span></td>
<td class="num"><input class="wbC" data-slug="${r.slug}" type="number" value="${edit.C??r.C}" style="width:70px"></td>
<td class="num"><input class="wbH" data-slug="${r.slug}" type="number" value="${edit.H??r.H}" style="width:60px"></td>
<td class="num">${e.minutes}</td><td>${cell(e)}</td><td>${cell(es)}</td><td>${cell(ea)}</td>
<td class="num">pool ≥${(e.poolHurdle*100).toFixed(2)}%<br><span class="small">crowd ≤${e.crowdMax.toFixed(2)}×</span></td>
<td><span class="badge route">${r.readiness}</span></td></tr>`;};
const lofty=list.find(r=>r.slug==='lofty');
let loftyHtml='';
if(lofty){
const e=econOf(lofty),sensCost=e.cost-0.002*e.C+0.055*e.C,sensNet=e.gross-sensCost;
loftyHtml=`<p><label><input type="checkbox" id="loftyFees" ${state.loftyFees?'checked':''}>
Lofty documented-fee sensitivity</label> <span class="small">(FAQ: 2.5% buy + 3% sale; replaces 0.2% swap allowance — not a quote)</span>
${state.loftyFees?`<br>Lofty sensitivity: cost $${sensCost.toFixed(2)}, net $${sensNet.toFixed(2)},
$${(sensNet/e.hours).toFixed(2)}/h → ${badge(sensNet<=0?'SKIP':sensNet/e.hours>=state.params.hurdle?'FARM':'MARGINAL')}`:''}</p>`;
}
return`<h3>Workbench (${list.length} selected)</h3>
<table><thead><tr><th>Candidate</th><th class="num">Capital $</th><th class="num">Hold d</th>
<th class="num">Minutes</th><th>Baseline</th><th>Loss 1%</th><th>Pool 1% crowd ×2</th>
<th class="num">Thresholds</th><th>Route</th></tr></thead>
<tbody>${list.map(rowHtml).join('')}</tbody></table>
<p>Deployed capital <b>$${base.cap}</b> (budget $${state.budgetCap}, remaining $${state.budgetCap-base.cap})
${base.cap>state.budgetCap?'<span class="err">OVER BUDGET</span>':''} · capital-days ${base.capDays.toLocaleString()} ·
active ${base.minutes} min (budget ${state.budgetMin}, remaining ${state.budgetMin-base.minutes})
${base.minutes>state.budgetMin?'<span class="err">OVER TIME</span>':''}<br>
Baseline gross $${base.gross.toFixed(2)} − cost $${base.cost.toFixed(2)} = net <b>$${base.net.toFixed(2)}</b>
($${base.netHour.toFixed(2)}/active h) · loss-1% net $${stress.net.toFixed(2)} · adverse net $${adverse.net.toFixed(2)}<br>
<span class="small">Cash fee allowance $${base.feeCash.toFixed(2)} + opportunity cost $${base.opp.toFixed(2)};
conservative cash needed $${(base.cap+base.feeCash).toFixed(2)}. Scenario sums, not expected income.</span></p>
<label>Budget capital $<input id="budgetCap" type="number" value="${state.budgetCap}" style="width:80px"></label>
<label>Budget minutes<input id="budgetMin" type="number" value="${state.budgetMin}" style="width:80px"></label>
${loftyHtml}`;
}
function bindWorkbench(){
document.querySelectorAll('.wbC,.wbH').forEach(inp=>inp.onchange=()=>{
const slug=inp.dataset.slug,r=rows.find(x=>x.slug===slug);
const edit={...(state.edits[slug]||{})};
edit[inp.classList.contains('wbC')?'C':'H']=Number(inp.value);
const errs=Radar.validateParams({...state.params,C:edit.C??r.C,H:edit.H??r.H,G:r.G});
state.error=errs.join('; ');
if(!errs.length)state.edits[slug]=edit;
render();});
const bc=$('budgetCap'),bm=$('budgetMin'),lf=$('loftyFees');
if(bc)bc.onchange=()=>{state.budgetCap=Number(bc.value);render();};
if(bm)bm.onchange=()=>{state.budgetMin=Number(bm.value);render();};
if(lf)lf.onchange=()=>{state.loftyFees=lf.checked;render();};
}
function renderDetail(){
const r=rows.find(x=>x.slug===state.detail);
if(!r){state.detail=null;return renderBoard();}
const e=econOf(r),steps=Radar.planSteps(r,e),wf=r.workflow;
$('view').innerHTML=`
<button id="back">← Back to board</button>
<h2 style="margin:10px 0 2px">#${r.rank} ${esc(r.name)} <span class="small">${esc(r.category)} · ${r.chains.map(esc).join(', ')}</span></h2>
<p>${badge(e.verdict)} <span class="badge route">ROUTE ${r.readiness}</span>
${wf?'<span class="badge route">WORKFLOW DOCUMENTED / ROUTE &amp; ELIGIBILITY UNVERIFIED</span>':''}
<span class="small">TVL ${fmt$(r.tvl_usd)} · listed age ${r.ageDays===null?'unknown':r.ageDays+' days'} ·
7d change ${r.change_7d===null?'n/a':r.change_7d.toFixed(2)+'%'} (shown, not in valuation)</span></p>
<div class="grid">
<div class="card"><h3>Value derivation</h3>
<p>Conditional proxy ≈ ${fmt$(r.cond)}<br>× marker propensity ≈ ${r.prop.toFixed(4)}<br>
= implied screening value <b>${fmt$(r.implied)}</b></p>
<p class="small">50% band ${fmtM(r.band50[0])}–${fmtM(r.band50[1])} ·
80% band ${fmtM(r.band80[0])}–${fmtM(r.band80[1])} (LOO quantiles; not earnings).</p>
<p>Rank stability, 128 resamples (forms fixed): median ${r.bootMedian},
p10–p90 ${r.bootP10}–${r.bootP90}, top-10 in ${r.bootTop10}/128.</p></div>
<div class="card"><h3>Peer support</h3>
<p>${r.peerN} priced peer(s) in ${esc(r.category)}${r.peerCross?' — none, so global size analogues below are cross-category':''}.
${r.peerRange?`Category peer TVL range ${fmtM(r.peerRange[0])}–${fmtM(r.peerRange[1])};
this protocol is ${r.peerInRange?'inside':'outside'} that range.`:''}</p>
<table><thead><tr><th>Neighbor</th><th class="num">TVL</th><th class="num">Mcap</th></tr></thead>
<tbody>${r.neighbors.map(n=>`<tr><td>${esc(n.name)}<br><span class="small">${esc(n.category)}</span></td>
<td class="num">${fmtM(n.tvl)}</td><td class="num">${fmtM(n.mcap)}</td></tr>`).join('')}</tbody></table>
<p class="small">Peers bound evidence; no value guarantee. Thin support stays visible.</p></div>
<div class="card"><h3>Farm economics (scenario)</h3>
<p>Chain ${esc(r.chain)} (fee budget $${e.G}/tx, assumption) · capital $${e.C} · hold ${e.H}d · ${e.minutes} active minutes</p>
<p>Gross ≈ $${e.gross.toFixed(2)} − cost ≈ $${e.cost.toFixed(2)} = net ≈ $${e.net.toFixed(2)}
→ <b>$${e.netHour.toFixed(2)}/h</b> vs hurdle $${e.hurdle}/h</p>
<p class="small">Pool break-even ≈ ${(e.poolBE*100).toFixed(3)}% · pool hurdle ≈ ${(e.poolHurdle*100).toFixed(3)}%
${e.poolHurdle>1?' (unreachable within 0–100% pool)':''} ·
crowd multiplier max ≈ ${e.crowdMax.toFixed(3)}×${e.Nmax<100?' (floor-bound: hurdle unreachable by crowd alone)':''}<br>
Effective wallets ≈ ${Math.round(e.N).toLocaleString()}, share ≈ ${(e.share*100).toFixed(4)}% of pool;
allocation is conserved across wallets.</p></div>
${wf?`<div class="card"><h3>${esc(wf.title)}</h3><p>${esc(wf.body)}</p>
<p class="small">Sources (plain text, checked 11 Dec 2026):<br>${wf.sources.map(esc).join('<br>')}</p></div>`:''}
</div>
<h3>Plan — 10 steps, budget allowances reconcile to $${e.cost.toFixed(2)} and ${e.minutes} minutes</h3>
<ol class="steps">${steps.map(s=>`<li>${esc(s.text)}
<span class="small">[${s.minutes} min · $${s.cost.toFixed(2)}]</span></li>`).join('')}</ol>
<p class="small">Allowances, not claimed transactions. Facts, assumptions, prerequisites stay separate.</p>`;
$('back').onclick=()=>{state.detail=null;render();};
}
function renderLedger(){
const list=built.ledger;
$('view').innerHTML=`<h3>Ledger — all ${list.length} snapshot protocols</h3>
<p class="small">${S.ranked} ranked (no token recorded, eligible) · ${S.recorded} token marker recorded ·
${S.aside} set aside. “No token recorded” ≠ proof none exists.</p>
<table><thead><tr><th>Slug</th><th>Status</th><th>Reason</th><th>Watchlist</th></tr></thead>
<tbody>${list.map(l=>`<tr><td>${esc(l.slug)}</td><td>${l.status}</td>
<td>${esc(l.reason||'')}</td><td>${l.watch?'yes':''}</td></tr>`).join('')}</tbody></table>`;
}
function render(){
renderEvidence();renderControls();
if(state.ledger)renderLedger();
else if(state.detail)renderDetail();
else renderBoard();
}
render();
