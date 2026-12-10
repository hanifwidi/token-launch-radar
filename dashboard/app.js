// Token Radar dashboard: renders window.RADAR (written by main.ts as data.js).
// No framework, no network. Views: board, detail, FARM-only, model & evidence, live.
// Hash routing for screenshots: #board, #detail=<slug>, #farm, #model, #live.
(function () {
  var R = window.RADAR;
  if (!R) { document.body.innerHTML = '<p style="padding:24px">No data. Run main.ts first.</p>'; return; }

  function $(s) { return document.querySelector(s); }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function money2(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pct(n, d) { return (100 * n).toFixed(1) + '%'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---- cover ----
  var tiers = { watchlist: 0, off: 0, early: 0 };
  // Tier is not stored per row; derive from the watchlist floor and the live set size.
  var stats = [
    ['Board', R.board_size + ' rows'],
    ['Total implied value', money(R.total_ev_usd)],
    ['Checksum', R.checksum],
    ['FARM', R.verdicts.farm + ' rows'],
    ['MARGINAL', R.verdicts.marginal + ' rows'],
    ['SKIP', R.verdicts.skip + ' rows'],
    ['Watchlist', R.watchlist_size + ' covered'],
    ['Model', R.model_version],
  ];
  $('#cover-stats').innerHTML = stats.map(function (s) {
    return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>';
  }).join('');
  $('#cover-meta').textContent = 'Snapshot ' + R.as_of + ' · floor $' + R.floor_usd.toLocaleString('en-US') +
    ' · ' + R.board_size + ' ranked of 758 protocols (416 live-token set aside, 144 excluded) · ' + R.source;
  $('#foot').textContent = 'Token Radar ' + R.model_version + ' · snapshot ' + R.as_of +
    ' · value: Plain OLS log-log, conformal bands, Duan smearing · odds: scale-coupled Day-0 + cubic Weibull cure · ' +
    'farm hurdle $25/hr after gas and 4.5% T-bill cost · checksum ' + R.checksum + '.';

  // ---- board ----
  var rows = R.rows.slice();
  function rowHtml(r) {
    return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td>' +
      '<td><strong>' + esc(r.name) + '</strong><br><span style="color:var(--mut)">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td>' +
      '<td>' + esc(r.chains[0] || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + money(r.launch_value_usd) + '</td>' +
      '<td class="num">' + (r.token_odds * 100).toFixed(1) + '%</td>' +
      '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td>' +
      '<td class="num">' + money2(r.farm.net_per_hour_usd) + '</td>' +
      '<td><span class="verdict ' + r.verdict + '">' + r.verdict + '</span></td></tr>';
  }
  function renderBoard() {
    var q = ($('#q').value || '').toLowerCase();
    var v = $('#verdict').value;
    var sort = $('#sort').value;
    var list = rows.filter(function (r) {
      if (v && r.verdict !== v) return false;
      if (q && r.slug.toLowerCase().indexOf(q) < 0 && r.name.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = { rank: 'rank', ev: 'implied_value_usd', odds: 'token_odds', net: 'farm.net_per_hour_usd', tvl: 'tvl_usd' }[sort];
    list.sort(function (a, b) {
      var av = key.indexOf('.') >= 0 ? a.farm.net_per_hour_usd : a[key];
      var bv = key.indexOf('.') >= 0 ? b.farm.net_per_hour_usd : b[key];
      return sort === 'rank' ? av - bv : bv - av;
    });
    $('#board tbody').innerHTML = list.map(rowHtml).join('');
    $('#board-count').textContent = list.length + ' of ' + rows.length + ' rows shown.';
  }
  $('#board tbody').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) location.hash = '#detail=' + tr.getAttribute('data-slug');
  });
  ['q', 'verdict', 'sort'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', renderBoard);
  });
  renderBoard();

  // ---- FARM view ----
  var farmRows = rows.filter(function (r) { return r.verdict === 'FARM'; });
  $('#farm-table tbody').innerHTML = farmRows.map(function (r) {
    return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td>' +
      '<td><strong>' + esc(r.name) + '</strong><br><span style="color:var(--mut)">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains[0] || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + money(r.launch_value_usd) + '</td>' +
      '<td class="num">' + (r.token_odds * 100).toFixed(1) + '%</td>' +
      '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td>' +
      '<td class="num">' + money2(r.farm.net_per_hour_usd) + '</td></tr>';
  }).join('');
  $('#farm-table tbody').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) location.hash = '#detail=' + tr.getAttribute('data-slug');
  });

  // ---- detail view ----
  function renderDetail(slug) {
    var r = rows.find(function (x) { return x.slug === slug; });
    var el = $('#detail');
    if (!r) { el.innerHTML = '<p>Unknown protocol: ' + esc(slug) + '</p>'; return; }
    var f = r.farm;
    el.innerHTML =
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p>' + esc(r.slug) + ' · ' + esc(r.category || 'no category') + ' · ' + esc(r.chains.join(', ') || 'no chain') +
      ' · TVL ' + money(r.tvl_usd) + ' · listed ' + (r.listed_at || 'unknown') +
      (r.age_days === null ? '' : ' (' + r.age_days + ' days)') + '</p>' +
      '<div class="grid">' +
      '<div class="card"><h3>Implied value</h3>' +
      '<p>Launch value <strong>' + money(r.launch_value_usd) + '</strong></p>' +
      '<p>P25–P75 band ' + money(r.launch_p25) + ' – ' + money(r.launch_p75) + '</p>' +
      '<p>P10–P90 band ' + money(r.launch_p10) + ' – ' + money(r.launch_p90) + '</p>' +
      '<p>Token odds <strong>' + (r.token_odds * 100).toFixed(1) + '%</strong></p>' +
      '<p>Implied value <strong>' + money(r.implied_value_usd) + '</strong> = launch × odds</p></div>' +
      '<div class="card"><h3>Farm P&amp;L</h3>' +
      '<p>Chain ' + esc(f.chain) + ' · capital $' + f.capital_usd + ' · hold ' + f.hold_days + ' days (' + f.weeks + ' weeks)</p>' +
      '<p>Transactions ' + f.tx_count + ' · gas ' + money2(f.gas_cost_usd) + ' · T-bill cost ' + money2(f.tbill_cost_usd) + '</p>' +
      '<p>Est. wallets ' + Math.round(f.est_wallets).toLocaleString('en-US') + '</p>' +
      '<p>Gross ' + money2(f.gross_usd) + ' · net <strong>' + money2(f.net_usd) + '</strong></p>' +
      '<p>Net / hour <strong>' + money2(f.net_per_hour_usd) + '</strong> · verdict <span class="verdict ' + r.verdict + '">' + r.verdict + '</span></p></div>' +
      '</div>' +
      '<h3>Six-step farm plan</h3><ol>' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>';
  }

  // ---- model view ----
  function renderModel() {
    var v = R.value, o = R.odds, val = R.validation;
    $('#model').innerHTML =
      '<h2>Value model — Plain OLS size curve</h2>' +
      '<p>log(market cap) = α + β · log(TVL), fitted on ' + v.nComparable + ' priced comparables. ' +
      'Bands are conformal nonconformity quantiles; the point estimate uses Duan smearing winsorised to ±q75.</p>' +
      '<table><tbody>' +
      '<tr><td>α (intercept)</td><td>' + v.alpha.toFixed(4) + '</td></tr>' +
      '<tr><td>β (TVL slope)</td><td>' + v.beta.toFixed(4) + '</td></tr>' +
      '<tr><td>q75 (P25–P75 half-width, log)</td><td>' + v.q75.toFixed(4) + '</td></tr>' +
      '<tr><td>q90 (P10–P90 half-width, log)</td><td>' + v.q90.toFixed(4) + '</td></tr>' +
      '<tr><td>Duan φ (winsorised smearing)</td><td>' + v.duan.toFixed(4) + '</td></tr>' +
      '</tbody></table>' +
      '<h2>Token odds — scale-coupled Day-0 + cubic Weibull cure</h2>' +
      '<p>π = σ(b0 + b_cat·z_cat + b_TVL·ln(TVL/$50M)); w0 = ½σ(c0 + b_TVL·ln(TVL/$50M)); ' +
      'G = 1 − (1−w0)·exp(−h1·age³); odds = π(1−G)/(1−πG). z_cat is centred (logit(p_shrunk) − logit(p_global), κ=12). Age is days/365, capped at 3.5 years.</p>' +
      '<table><tbody>' +
      '<tr><td>c0 (Day-0 intercept)</td><td>' + o.c0.toFixed(6) + '</td></tr>' +
      '<tr><td>h1 (Weibull rate)</td><td>' + o.h1.toFixed(6) + '</td></tr>' +
      '<tr><td>b0 (intercept)</td><td>' + o.b0.toFixed(6) + '</td></tr>' +
      '<tr><td>b_cat (category slope)</td><td>' + o.bCat.toFixed(6) + '</td></tr>' +
      '<tr><td>b_TVL (size slope)</td><td>' + o.bTvl.toFixed(6) + '</td></tr>' +
      '<tr><td>w0 at $50M TVL</td><td>' + (0.5 * (1 / (1 + Math.exp(-o.c0)))).toFixed(4) + '</td></tr>' +
      '</tbody></table>' +
      '<h2>Evidence Table 1 — value model, held-out</h2>' +
      '<table><thead><tr><th>Split</th><th>Miss</th><th>log-RMSE</th><th>P25–P75 in range</th><th>P10–P90 in range</th></tr></thead><tbody>' +
      '<tr><td>Leave-one-out (n=92)</td><td>×' + val.value.looMiss.toFixed(2) + '</td><td>' + val.value.looLogRmse.toFixed(3) + '</td><td>' + pct(val.value.looRangeP25P75) + '</td><td>' + pct(val.value.looRangeP10P90) + '</td></tr>' +
      '<tr><td>Walk-forward (n=42)</td><td>×' + val.value.wfMiss.toFixed(2) + '</td><td>' + val.value.wfLogRmse.toFixed(3) + '</td><td>' + pct(val.value.wfRangeP25P75) + '</td><td>' + pct(val.value.wfRangeP10P90) + '</td></tr>' +
      '</tbody></table>' +
      '<h2>Evidence Table 2 — token odds, held-out</h2>' +
      '<table><thead><tr><th>Split</th><th>Brier</th><th>AUC</th><th>n</th></tr></thead><tbody>' +
      '<tr><td>Leave-one-out</td><td>' + val.odds.looBrier.toFixed(4) + '</td><td>' + val.odds.looAuc.toFixed(3) + '</td><td>' + val.odds.looN + '</td></tr>' +
      '<tr><td>Walk-forward (from ' + esc(val.odds.wfStart) + ')</td><td>' + val.odds.wfBrier.toFixed(4) + '</td><td>' + val.odds.wfAuc.toFixed(3) + '</td><td>' + val.odds.wfN + '</td></tr>' +
      '</tbody></table>' +
      '<p>Every quantity above is refit from scratch inside each training fold (value: OLS + conformal + Duan; odds: 20-iteration damped Fisher scoring). Nothing is hardcoded from the full fit.</p>' +
      '<h2>Farm economics</h2>' +
      '<p>Pool share 6% of implied value · wallets 1250·(TVL/$10M)^0.55 · season 180 days · T-bill 4.5% APR · hurdle $25/hour. ' +
      'Gas: Ethereum $14.00/tx, Solana $0.03/tx, L2s $0.35/tx, everything else $2.00/tx. ' +
      'Ticket: $250 / $150 / $100 / $50 by TVL tier. Hold 60 / 45 / 30 days by age; weeks = hold ÷ 7; transactions = 3 + weeks; active hours = (40 + 10·weeks) / 60.</p>' +
      '<p>Checksum <code>' + R.checksum + '</code> is the 32-bit FNV-1a hash of the 198 ranked rows (rank:slug:implied:launch:verdict, one line each).</p>';
  }

  // ---- live view ----
  $('#live-table tbody').innerHTML = R.live.map(function (r) {
    return '<tr><td><strong>' + esc(r.name) + '</strong><br><span style="color:var(--mut)">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains[0] || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + (r.mcap_usd === null ? '—' : money(r.mcap_usd)) + '</td>' +
      '<td class="num">' + (r.change_7d === null ? '—' : r.change_7d.toFixed(1) + '%') + '</td></tr>';
  }).join('');

  // ---- routing ----
  var views = ['board', 'detail', 'farm', 'model', 'live'];
  function show(view, slug) {
    views.forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = v !== view;
    });
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === (view === 'detail' ? 'board' : view));
    });
    if (view === 'detail') renderDetail(slug || '');
    if (view === 'model') renderModel();
    window.scrollTo(0, 0);
  }
  function route() {
    var h = location.hash || '#board';
    if (h.indexOf('#detail=') === 0) show('detail', decodeURIComponent(h.slice(8)));
    else if (h === '#farm') show('farm');
    else if (h === '#model') show('model');
    else if (h === '#live') show('live');
    else show('board');
  }
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { location.hash = '#' + b.getAttribute('data-view'); });
  });
  document.getElementById('back-link').addEventListener('click', function (e) {
    e.preventDefault(); location.hash = '#board';
  });
  window.addEventListener('hashchange', route);
  route();
})();
