'use strict';
/* Token Radar dashboard. One state object drives board, detail and sandbox,
   so a scenario change moves every number together (or the note says why not).
   The checkstrip renders the verifier's actual results, computed below from
   the shipped data before anything is drawn. */
const D = window.DATA;
const $ = (id) => document.getElementById(id);
const PIVOT = 250_000_000;
const state = {
  beta: D.model.beta, pool: D.model.assumptions.poolShare,
  q: '', verdict: '', watchOnly: false, sort: 'implied', selected: null,
};
const baseline = { beta: state.beta, pool: state.pool };
const params = new URLSearchParams(location.search);
if (params.get('filter') === 'farm') state.verdict = 'FARM';
if (params.get('watch') === '1') state.watchOnly = true;
if (params.get('slug')) state.selected = params.get('slug');

const money = (x) => {
  const a = Math.abs(x);
  const s = a >= 1e9 ? `$${(x / 1e9).toFixed(2)}B`
    : a >= 1e6 ? `$${(x / 1e6).toFixed(2)}M`
    : a >= 1e3 ? `$${(x / 1e3).toFixed(1)}k` : `$${x.toFixed(2)}`;
  return s;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Category action binding, mirrored from the model so each plan names the
// concrete rewarded action for this protocol on its cheapest chain.
const ACTIONS = {
  'Risk Curators': 'Deposit into a {name} curated vault on {chain}; keep the vault shares',
  'Onchain Capital Allocator': 'Deposit into a {name} allocation vault on {chain}; hold the receipt token',
  Lending: 'Supply collateral on {name} ({chain}) and keep the position open',
  Dexs: 'Provide liquidity to a {name} pool on {chain}; keep the LP position',
  RWA: 'Buy/hold a {name} tokenized-asset position on {chain}',
  Yield: 'Deposit into a {name} yield vault on {chain}; hold the vault token',
  'Yield Aggregator': 'Deposit into a {name} strategy vault on {chain}',
  Restaking: 'Restake through {name} on {chain}; keep the restaked position',
  'Liquid Staking': 'Stake through {name} on {chain}; hold the liquid staking token',
  'Basis Trading': 'Deposit into a {name} basis-trade vault on {chain}',
  CDP: 'Mint/hold {name} stablecoin position on {chain}',
  'CDP Manager': 'Open a {name} managed CDP position on {chain}',
  Derivatives: 'Open and keep a {name} derivatives position on {chain}',
  Insurance: 'Provide cover capital to {name} on {chain}',
  CeDeFi: 'Deposit into a {name} CeDeFi earn product on {chain}',
  'Governance Incentives': 'Deposit and vote through {name} on {chain}',
  'Stablecoin Wrapper': 'Wrap stablecoins through {name} on {chain}; hold the wrapped token',
  'Staking Pool': 'Stake in a {name} pool on {chain}',
  'Collateral Markets': 'Supply collateral to {name} markets on {chain}',
  Farm: 'Stake LP tokens in {name} on {chain}',
  'Prediction Market': 'Provide liquidity / trade on {name} ({chain})',
  'OTC Marketplace': 'Settle an OTC trade through {name} on {chain}',
  'Restaked BTC': 'Restake BTC through {name} on {chain}',
  Chain: 'Bridge in and use {name} natively; keep activity on-chain',
  Payments: 'Route payments through {name}; keep the channel funded',
};
const actionFor = (r) => (ACTIONS[r.cat] || 'Deposit into {name} on {chain}; keep the position open')
  .replace('{name}', r.name).replace('{chain}', r.farm.chain);
const stepLabels = (r) => [
  `Bridge/swap into position asset on ${r.farm.chain}`,
  `Approve + enter: ${actionFor(r)}`,
  `Periodic rewarded action x${Math.max(1, Math.round(r.farm.hold / 30))} (monthly)`,
  'Claim reward (when distributed)',
  'Exit: withdraw + swap back',
  `Opportunity cost: $${r.farm.capital} locked ${r.farm.hold}d at 4.5%`,
];

// Recompute a row under the active scenario. Slope pivots at PIVOT TVL, so
// the conditional value at the pivot is unchanged; pool share scales gross.
function scenarioRow(r) {
  const cond = r.cond * Math.exp((state.beta - baseline.beta) * Math.log(r.tvl / PIVOT));
  const implied = cond * r.prop;
  const gross = r.farm.gross * (implied / r.implied) * (state.pool / baseline.pool);
  const net = gross - r.farm.cost;
  const perHour = net / r.farm.hours;
  const verdict = net > 0 && perHour >= D.model.assumptions.hurdlePerHour ? 'FARM'
    : net > 0 ? 'MARGINAL' : 'SKIP';
  return { ...r, cond, implied, gross, net, perHour, verdict };
}
const scenarioRows = () => D.rows.map(scenarioRow);

// ---- verifier: runs on the shipped baseline data, results feed checkstrip
function verify() {
  const checks = [];
  const slugs = new Set(D.rows.map((r) => r.slug));
  checks.push(['unique slugs', slugs.size === D.rows.length, `${slugs.size}/${D.rows.length}`]);
  const watchFound = D.meta.watchlist.filter((id) => slugs.has(id)).length;
  checks.push(['watchlist', watchFound === D.meta.watchlist.length,
    `${watchFound}/${D.meta.watchlist.length}`]);
  const L = D.meta.ledger;
  checks.push(['ledger', L.ranked + L.liveToken + L.setAside === D.meta.total,
    `${L.ranked}+${L.liveToken}+${L.setAside}=${D.meta.total}`]);
  let ranked = true;
  for (let i = 1; i < D.rows.length; i++) if (D.rows[i].implied > D.rows[i - 1].implied + 1) ranked = false;
  checks.push(['ranking', ranked, `${D.rows.length} rows`]);
  const sum = D.rows.reduce((s, r) => s + r.implied, 0);
  checks.push(['implied total', Math.abs(sum - D.totals.implied) <= 1, money(D.totals.implied)]);
  const identity = D.rows.filter((r) =>
    Math.abs(r.cond * r.prop - r.implied) <= Math.max(2, r.implied * 0.001)).length;
  checks.push(['cond x prop = implied', identity === D.rows.length, `${identity}/${D.rows.length}`]);
  let steps = 0; let neg = 0;
  for (const r of D.rows) for (const s of r.farm.steps) { steps++; if (s[1] < 0) neg++; }
  checks.push(['step costs >= 0', neg === 0, `${steps - neg}/${steps}`]);
  return checks;
}

function renderChecks() {
  $('checkstrip').innerHTML = verify().map(([label, ok, detail]) =>
    `<span class="check${ok ? '' : ' fail'}">${ok ? '✓' : '✗'} ${esc(label)} ${esc(detail)}</span>`).join('');
}

function renderKpis() {
  const v = D.model.value; const o = D.model.odds;
  const kpis = [
    [`×${v.medianFoldError.toFixed(2)}`, `median LOO value error (n=${v.n} peers; log-RMSE ${v.looRmse.toFixed(3)} vs median-baseline ${v.baselineRmse.toFixed(3)})`],
    [o.brier.toFixed(3), `odds Brier, 5-fold (baseline ${o.baselineBrier.toFixed(3)}; target: symbol present, n=${o.n})`],
    [o.auc.toFixed(3), 'odds AUC, same 5-fold split'],
    [`${Math.round(v.coverage80 * 100)}%`, 'LOO coverage of the 80% value band (nominal 80%)'],
    [`${D.totals.farm} FARM`, `${D.totals.marginal} marginal · ${D.totals.skip} skip under base assumptions`],
    [`${D.meta.watchlist.length}/40`, `watchlist on board · ledger ${D.meta.ledger.ranked} ranked + ${D.meta.ledger.liveToken} live-token + ${D.meta.ledger.setAside} set aside`],
  ];
  $('kpis').innerHTML = kpis.map(([b, s]) =>
    `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
}

function renderMethod() {
  $('asof').textContent = D.meta.asOf;
  $('peers').textContent = D.model.peers;
  $('alpha').textContent = D.model.alpha.toFixed(4);
  $('beta').textContent = D.model.beta.toFixed(4);
  $('oddsn').textContent = D.model.odds.n;
  const v = D.model.value;
  $('growth').textContent = D.model.keepGrowth
    ? `kept (LOO log-RMSE ${v.growthLooRmse.toFixed(3)} < ${v.looRmse.toFixed(3)})`
    : `rejected: LOO log-RMSE ${v.growthLooRmse.toFixed(3)} vs ${v.looRmse.toFixed(3)} without it, so 7d change is shown but does not move value`;
  const L = D.meta.ledger;
  $('ledger').textContent =
    `Ledger: ${D.meta.total} snapshot protocols = ${L.ranked} ranked (no token symbol, TVL ≥ $50M, ` +
    `farmable category; all 40 watchlist included) + ${L.liveToken} live-token (symbol present) + ` +
    `${L.setAside} set aside (${L.structural} structural/exchange-issued, ${L.belowFloor} below floor). ` +
    `Board implied total ${money(D.totals.implied)}; conditional total ${money(D.totals.conditional)}.`;
}

function visibleRows() {
  let rows = scenarioRows();
  if (state.verdict) rows = rows.filter((r) => r.verdict === state.verdict);
  if (state.watchOnly) rows = rows.filter((r) => r.watch);
  if (state.q) {
    const q = state.q.toLowerCase();
    rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.slug.includes(q));
  }
  const key = { implied: 'implied', tvl: 'tvl', prop: 'prop', perHour: 'perHour' }[state.sort];
  return rows.sort((a, b) => b[key] - a[key]);
}

function renderBoard() {
  const rows = visibleRows();
  const scenario = state.beta !== baseline.beta || state.pool !== baseline.pool;
  $('boardtitle').textContent = `Ranked board — ${rows.length} shown` +
    (scenario ? ' (scenario state; detail follows the same state)' : '');
  $('state-note').textContent = scenario
    ? `Scenario active: β=${state.beta.toFixed(3)} (baseline ${baseline.beta.toFixed(3)}, pivot $250M), ` +
      `pool share ${(state.pool * 100).toFixed(1)}% (assumption). Ranking, totals and detail use this state.`
    : '';
  $('rows').innerHTML = rows.map((r, i) => `<tr data-slug="${esc(r.slug)}" class="${r.slug === state.selected ? 'sel' : ''}">
    <td>${i + 1}</td>
    <td><span class="name">${esc(r.name)}</span>${r.watch ? ' <span class="watch">★ watchlist</span>' : ''}
      <div class="slug">${esc(r.slug)}</div></td>
    <td>${esc(r.cat)}</td>
    <td class="num">${money(r.tvl)}</td>
    <td class="num">${r.ch7 === null ? '—' : `${r.ch7.toFixed(1)}%`}</td>
    <td class="num">${money(r.cond)}</td>
    <td class="num">${r.prop.toFixed(3)}</td>
    <td class="num"><b>${money(r.implied)}</b></td>
    <td class="num">$${r.perHour.toFixed(0)}</td>
    <td><span class="verdict ${r.verdict}">${r.verdict}</span></td></tr>`).join('');
  for (const tr of $('rows').querySelectorAll('tr'))
    tr.addEventListener('click', () => { state.selected = tr.dataset.slug; render(); });
}

function renderDetail() {
  const rows = scenarioRows();
  const r = rows.find((x) => x.slug === state.selected) || rows[0];
  if (!r) { $('detail').innerHTML = '<h2>No protocol selected</h2>'; return; }
  state.selected = r.slug;
  const alphaPivot = D.model.alpha + baseline.beta * Math.log(PIVOT / D.meta.floor);
  const x = Math.log(r.tvl / PIVOT);
  const logPred = alphaPivot + state.beta * x;
  const [lo, hi] = D.model.value.interval80;
  const labels = stepLabels(r);
  const steps = r.farm.steps.map((s, i) =>
    `<tr><td>${esc(labels[i])}</td><td class="num">${s[0]} tx</td>` +
    `<td class="num">$${s[1].toFixed(2)}</td><td class="num">${s[2]}m</td></tr>`).join('');
  $('detail').innerHTML = `
    <h2>${esc(r.name)}${r.watch ? ' <span class="watch">★</span>' : ''}</h2>
    <p class="meta">${esc(r.slug)} · ${esc(r.cat)} · TVL ${money(r.tvl)} ·
      age ${r.age === null ? 'unknown (median imputed in odds model)' : `${r.age}d`} ·
      cheapest chain ${esc(r.farm.chain)}</p>
    <div class="formula">ln(conditional) = ${alphaPivot.toFixed(4)} + ${state.beta.toFixed(4)} × ln(TVL/$250M)
  = ${alphaPivot.toFixed(4)} + ${state.beta.toFixed(4)} × ${x.toFixed(4)} = ${logPred.toFixed(4)}
conditional median = exp(${logPred.toFixed(4)}) = ${money(r.cond)}
80% band (LOO residuals) = ${money(r.cond * Math.exp(lo))} … ${money(r.cond * Math.exp(hi))}
implied = ${money(r.cond)} × propensity ${r.prop.toFixed(3)} = ${money(r.implied)}</div>
    <p><b>Farm plan</b><span class="tag">assumptions, not fitted</span><br>
      ${esc(actionFor(r))}. Capital $${r.farm.capital}, hold ${r.farm.hold}d,
      ~${r.farm.wallets.toLocaleString('en-US')} competing wallets (assumed),
      pool share ${(state.pool * 100).toFixed(1)}% of implied (assumed).</p>
    <table><thead><tr><th>Step</th><th class="num">Txs</th><th class="num">Cost</th><th class="num">Time</th></tr></thead>
    <tbody>${steps}</tbody></table>
    <p>Gross scenario reward <b>$${r.gross.toFixed(2)}</b> − total cost
      <b>$${r.farm.cost.toFixed(2)}</b> = net <b>$${r.net.toFixed(2)}</b> over
      ${r.farm.hours.toFixed(2)} active hours = <b>$${r.perHour.toFixed(2)}/h</b>
      → <span class="verdict ${r.verdict}">${r.verdict}</span></p>
    <p class="meta">Sensitivity: gross scales linearly with pool share; at 1% pool
      net = $${(r.gross * 0.01 / state.pool - r.farm.cost).toFixed(2)}, at 6% pool
      net = $${(r.gross * 0.06 / state.pool - r.farm.cost).toFixed(2)}.</p>`;
}

function render() { renderBoard(); renderDetail(); }

function bind() {
  $('q').addEventListener('input', (e) => { state.q = e.target.value; renderBoard(); });
  $('verdict').value = state.verdict;
  $('verdict').addEventListener('change', (e) => { state.verdict = e.target.value; renderBoard(); });
  $('watchonly').checked = state.watchOnly;
  $('watchonly').addEventListener('change', (e) => { state.watchOnly = e.target.checked; renderBoard(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
  const slope = $('slope'); const pool = $('pool');
  slope.value = state.beta; pool.value = state.pool;
  const syncLabels = () => {
    $('slopeval').textContent = state.beta.toFixed(3);
    $('poolval').textContent = `${(state.pool * 100).toFixed(1)}%`;
  };
  slope.addEventListener('input', (e) => { state.beta = Number(e.target.value); syncLabels(); render(); });
  pool.addEventListener('input', (e) => { state.pool = Number(e.target.value); syncLabels(); render(); });
  $('reset').addEventListener('click', () => {
    state.beta = baseline.beta; state.pool = baseline.pool;
    slope.value = state.beta; pool.value = state.pool; syncLabels(); render();
  });
  syncLabels();
}

renderChecks();
renderKpis();
renderMethod();
bind();
render();
