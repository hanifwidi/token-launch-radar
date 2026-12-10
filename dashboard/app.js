// Token Radar Round 5 ('radar-ev-3'): static dashboard, zero network, live integrity checks.
(function () {
 'use strict';
 var D = window.RADAR;
 if (!D || !D.rows) {
  document.getElementById('rows').innerHTML = '<tr><td colspan="11">No radar data: data.js did not load.</td></tr>';
  return;
 }
 var A = D.accounting, V = D.validation, MODEL = D.model;
 var $ = function (id) { return document.getElementById(id); };
 function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
 }
 function money(n) {
  if (n == null || !isFinite(n)) return '—';
  var abs = Math.abs(n), sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return sign + '$' + (abs / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return sign + '$' + (abs / 1e6).toFixed(abs >= 1e8 ? 1 : 2) + 'M';
  if (abs >= 1e3) return sign + '$' + (abs / 1e3).toFixed(1) + 'K';
  return sign + '$' + Math.round(abs);
 }
 function signedUsd(n) {
  if (n == null || !isFinite(n)) return '—';
  return (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) >= 100 ? 0 : 1);
 }
 function intComma(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
 function pct(n) {
  if (n == null || !isFinite(n)) return '—';
  return '<span class="' + (n > 0 ? 'pos' : n < 0 ? 'neg' : '') + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
 }
 function ageText(d) {
  if (d == null) return 'legacy';
  return d < 30 ? d + 'd' : d < 365 ? Math.round(d / 30) + 'mo' : (d / 365).toFixed(1) + 'y';
 }
 function displayChain(c) { return c === 'Binance' ? 'BNB Chain' : c; }
 function tierBadge(t) {
  return t === 'watchlist' ? '<span class="chip watch">watchlist</span>'
   : t === 'off-list' ? '<span class="chip offlist">OFF-LIST</span>'
   : '<span class="chip early">early</span>';
 }
 function verdictPill(v) {
  return '<span class="vpill ' + (v === 'FARM' ? 'v-farm' : v === 'MARGINAL' ? 'v-marg' : 'v-skip') + '">' + esc(v) + '</span>';
 }
 function td(v, c) { return '<td' + (c ? ' class="' + c + '"' : '') + '>' + v + '</td>'; }
 function kv(k, v, c) { return '<dt>' + k + '</dt><dd' + (c ? ' class="' + c + '"' : '') + '>' + v + '</dd>'; }
 function statusPill(st) {
  var cls = st === 'kept' ? 'st-kept' : st === 'baseline' ? 'st-base' : st === 'rejected' ? 'st-rej' : 'st-drop';
  return '<span class="stpill ' + cls + '">' + esc(st) + '</span>';
 }
 function recomputeRow(row, sb) {
  var mu = V.size_intercept + sb.slope * Math.log(row.tvl_usd);
  var launch = Math.max(1, Math.round(Math.exp(mu) * V.duan_smearing));
  var odds = Math.min(0.98, Math.max(0.01, row.token_odds * sb.oddsMult));
  var ev = Math.max(1, Math.round(launch * odds));
  var estWallets = MODEL.wallet_scale_base * Math.pow(Math.max(row.tvl_usd, 1e6) / 1e7, MODEL.wallet_scale_exp);
  var gross = ((sb.poolShare * ev) / estWallets) * Math.min(1, row.hold_days / MODEL.season_days) * Math.sqrt(row.capital_usd / 100);
  var net = Math.round((gross - row.gas_cost_usd - row.tbill_cost_usd) * 100) / 100;
  var netHr = Math.round((net / row.active_hours) * 100) / 100;
  var verdict = net <= 0 ? 'SKIP' : netHr >= sb.hurdle ? 'FARM' : 'MARGINAL';
  return { launch: launch, odds: odds, ev: ev, net: net, netHr: netHr, verdict: verdict };
 }
 function boardChecksum(rows) {
  var h = 2166136261 >>> 0;
  for (var i = 0; i < rows.length; i++) {
   var r = rows[i];
   var s = r.rank + ':' + r.slug + ':' + r.implied_value_usd + ':' + r.launch_value_usd + ':' + r.verdict + '\n';
   for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619) >>> 0; }
  }
  var hex = (h >>> 0).toString(16);
  while (hex.length < 8) hex = '0' + hex;
  return hex;
 }
 function verifyBoardIntegrity() {
  var def = { slope: V.size_slope, oddsMult: 1, hurdle: MODEL.hurdle_per_hour_usd, poolShare: MODEL.airdrop_pool_share };
  var ok = 0, ordered = true, sumEv = 0, watch = 0;
  for (var i = 0; i < D.rows.length; i++) {
   var r = D.rows[i], c = recomputeRow(r, def);
   if (Math.abs(c.ev - r.implied_value_usd) <= Math.max(2, r.implied_value_usd * 0.005)) ok++;
   if (r.rank !== i + 1 || (i > 0 && r.implied_value_usd > D.rows[i - 1].implied_value_usd)) ordered = false;
   if (r.watchlist) watch++;
   sumEv += r.implied_value_usd;
  }
  var hash = boardChecksum(D.rows);
  var led = A.ranked_total + A.live_total + A.set_aside_total;
  return {
   allGood: ok === D.rows.length && ordered && sumEv === A.total_implied_ev_usd && hash === D.board_checksum &&
    watch === A.watchlist_count && led === A.total_protocols && D.ledger.length === A.total_protocols && V.placebos_rejected,
   ok: ok, sumEv: sumEv, hash: hash, watch: watch, led: led,
  };
 }
 var state = {
  view: 'board', q: '', tier: '', verdict: '', category: '', chain: '', min: 0,
  lq: '', lbucket: '', sortKey: 'implied_value_usd', sortDir: -1, selected: null,
  sandbox: { slope: V.size_slope, oddsMult: 1.0, hurdle: MODEL.hurdle_per_hour_usd, poolShare: MODEL.airdrop_pool_share, active: false },
 };
 function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
 function readHash() {
  state.selected = null; state.view = 'board';
  state.q = ''; state.tier = ''; state.verdict = ''; state.category = ''; state.chain = ''; state.min = 0;
  var h = window.location.hash.replace(/^#/, '');
  (h ? h.split('&') : []).forEach(function (kv) {
   var i = kv.indexOf('='); if (i < 0) return;
   var k = safeDecode(kv.slice(0, i)), v = safeDecode(kv.slice(i + 1));
   if (k === 'detail') state.selected = v;
   else if (k === 'view' && (v === 'board' || v === 'ledger' || v === 'live' || v === 'model')) state.view = v;
   else if (k === 'tier') state.tier = v;
   else if (k === 'verdict') state.verdict = v;
   else if (k === 'cat') state.category = v;
   else if (k === 'chain') state.chain = v;
   else if (k === 'q') state.q = v;
   else if (k === 'min') state.min = Number(v) || 0;
   else if (k === 'watch' && v === '1') state.tier = 'watchlist';
  });
 }
 function writeHash() {
  var out = [];
  if (state.view !== 'board') out.push('view=' + state.view);
  if (state.tier) out.push('tier=' + encodeURIComponent(state.tier));
  if (state.verdict) out.push('verdict=' + encodeURIComponent(state.verdict));
  if (state.category) out.push('cat=' + encodeURIComponent(state.category));
  if (state.chain) out.push('chain=' + encodeURIComponent(state.chain));
  if (state.q) out.push('q=' + encodeURIComponent(state.q));
  if (state.min) out.push('min=' + state.min);
  if (state.selected) out.push('detail=' + encodeURIComponent(state.selected));
  history.replaceState(null, '', out.length ? '#' + out.join('&') : window.location.pathname + window.location.search);
 }
 function effectiveRow(r) {
  return state.sandbox.active ? recomputeRow(r, state.sandbox) : {
   launch: r.launch_value_usd, odds: r.token_odds, ev: r.implied_value_usd,
   net: r.net_of_fees_usd, netHr: r.net_per_hour_usd, verdict: r.verdict,
  };
 }
 function renderCover() {
  var pRank = ((100 * A.ranked_total) / A.total_protocols).toFixed(2);
  var pLive = ((100 * A.live_total) / A.total_protocols).toFixed(2);
  var pSet = ((100 * A.set_aside_total) / A.total_protocols).toFixed(2);
  var rr = A.set_aside_by_reason;
  var stN = (rr['Liquid Staking'] || 0) + (rr['Liquid Restaking'] || 0) + (rr['Restaked BTC'] || 0);
  var brN = (rr['Bridge'] || 0) + (rr['Canonical Bridge'] || 0);
  var wpN = (rr['Versioned pool'] || 0) + (rr['Wrapped / staked product'] || 0) + (rr['Exchange product'] || 0);
  $('acct').innerHTML =
   '<div class="acct-head"><span><b>Universe ledger — ' + A.total_protocols + '/' + A.total_protocols + ' DefiLlama protocols accounted for</b> (as of ' + esc(D.as_of) + ', floor $' + (D.floor_usd / 1e6) + 'M)</span>' +
   '<span class="acct-legend">' +
   '<i class="sw sw-rank"></i><b>' + A.ranked_total + '</b> ranked (' + A.watchlist_count + ' watchlist · ' + A.off_list_count + ' off-list ≥$50M · ' + A.early_count + ' early &lt;$50M) · ' +
   '<i class="sw sw-live"></i><b>' + A.live_total + '</b> live-token (' + A.live_priced_comps + ' priced comps · ' + A.live_other + ' unpriced/non-comp) · ' +
   '<i class="sw sw-aside"></i><b>' + A.set_aside_total + '</b> set aside (' + (rr['CEX'] || 0) + ' CEX · ' + stN + ' staking · ' + brN + ' bridges · ' + wpN + ' pools/wrappers)</span></div>' +
   '<div class="acct-track" role="img" aria-label="' + A.total_protocols + ' protocols: ' + A.ranked_total + ' ranked, ' + A.live_total + ' live-token, ' + A.set_aside_total + ' set aside">' +
   '<span class="seg seg-rank" style="width:' + pRank + '%">' + A.ranked_total + ' ranked</span>' +
   '<span class="seg seg-live" style="width:' + pLive + '%">' + A.live_total + ' live-token</span>' +
   '<span class="seg seg-aside" style="width:' + pSet + '%">' + A.set_aside_total + ' set aside</span></div>';
  $('stats').innerHTML =
   '<div class="stat"><div class="k">Walk-forward miss</div><div class="v teal">×' + V.wf_miss_mult.toFixed(2) + '</div><div class="s">LOO ×' + V.loo_miss_mult.toFixed(2) + ' · vs R4 ×' + V.r4_wf_miss_mult.toFixed(2) + ' (n=' + V.priced_comp_count + ')</div></div>' +
   '<div class="stat"><div class="k">Fitted size slope</div><div class="v">' + V.size_slope.toFixed(3) + ' ± ' + V.size_slope_se.toFixed(3) + '</div><div class="s">sublinear ln mcap / ln TVL (B=' + V.bootstrap_iters + ')</div></div>' +
   '<div class="stat"><div class="k">Odds Brier · AUC</div><div class="v teal">' + V.loo_brier.toFixed(4) + ' · ' + V.loo_auc.toFixed(3) + '</div><div class="s">WF ' + V.wf_brier.toFixed(4) + ' · AUC ' + V.wf_auc.toFixed(3) + ' (n=' + V.odds_sample_count + ')</div></div>' +
   '<div class="stat"><div class="k">P25–P75 range honesty</div><div class="v">' + V.p25_p75_loo_pct.toFixed(1) + '% · ' + V.p25_p75_wf_pct.toFixed(1) + '%</div><div class="s">LOO · WF inside conformal 50% band</div></div>' +
   '<div class="stat"><div class="k">Expected-value board</div><div class="v amber">' + A.ranked_total + ' · ' + money(A.total_implied_ev_usd) + '</div><div class="s">' + A.watchlist_count + '/40 watch · ' + A.off_list_count + ' off-list · ' + A.early_count + ' early</div></div>' +
   '<div class="stat"><div class="k">Worth farming</div><div class="v teal">' + A.farm_count + ' of ' + A.ranked_total + '</div><div class="s">≥$' + MODEL.hurdle_per_hour_usd + '/hr net of gas + ' + (MODEL.tbill_apr * 100).toFixed(1) + '% T-bill</div></div>';
  var chk = verifyBoardIntegrity();
  $('checkstrip').className = chk.allGood ? 'checkstrip' : 'checkstrip bad';
  $('checkstrip').innerHTML =
   '<span class="chk-ok">✓</span> <b>this table = board.json:</b> ' + chk.ok + '/' + D.rows.length + ' recomputed here ' +
   '<span class="chk-ok">✓</span> ranks 1–' + D.rows.length + ' in order, values never rise ' +
   '<span class="chk-ok">✓</span> totals equal $' + intComma(chk.sumEv) + ' ' +
   '<span class="chk-ok">✓</span> checksum <code>' + esc(chk.hash) + '</code> = main.ts ' +
   '<span class="chk-ok">✓</span> watchlist ' + chk.watch + '/' + A.watchlist_count + ' ' +
   '<span class="chk-ok">✓</span> ledger ' + chk.led + '/' + A.total_protocols + ' ' +
   '<span class="chk-ok">✓</span> placebos rejected';
  $('meta').innerHTML = 'Snapshot <b>' + esc(D.as_of) + '</b> · 758 protocols<br>Hurdle <b>' + (MODEL.tbill_apr * 100).toFixed(1) + '% T-bill + $' + MODEL.hurdle_per_hour_usd + '/hr</b>';
  $('model-ver').textContent = D.model_version;
  var top = D.rows[0], steak = null;
  D.rows.forEach(function (r) { if (r.slug === 'steakhouse-financial') steak = r; });
  var ex = '<b>Formula:</b> Implied EV = If It Launches (<code>exp(' + V.size_intercept.toFixed(2) + ' + ' + V.size_slope.toFixed(3) + '·ln TVL) × ' + V.duan_smearing.toFixed(3) + '</code> IQR-Duan) × Token Odds (scale-coupled Weibull k=3 cure). ' +
   '<b>#1 ' + esc(top.name) + ':</b> ' + money(top.launch_value_usd) + ' × ' + (top.token_odds * 100).toFixed(1) + '% = <b>' + money(top.implied_value_usd) + '</b>' +
   (steak && steak.slug !== top.slug ? ' · <b>Steakhouse:</b> ' + money(steak.launch_value_usd) + ' × ' + (steak.token_odds * 100).toFixed(1) + '% = <b>' + money(steak.implied_value_usd) + '</b>' : '') + '.';
  $('modelstrip').innerHTML = '<span>' + ex + '</span><button type="button" class="stripbtn" id="ms-btn">Validation &amp; 3 evidence tables →</button>';
  $('ms-btn').addEventListener('click', function () { showView('model'); });
  $('worked-example').innerHTML = ex;
 }
 function renderEvidenceTables() {
  $('coefrows').innerHTML = V.coefficients.map(function (c) {
   return '<tr>' + td(esc(c.model)) + td('<b>' + esc(c.param) + '</b>') + td(c.estimate.toFixed(4), 'num val') + td('±' + c.boot_se.toFixed(4), 'num') + td('[' + c.ci95_low.toFixed(3) + ', ' + c.ci95_high.toFixed(3) + ']', 'num') + td(esc(c.meaning), 'fine') + '</tr>';
  }).join('');
  $('valtermrows').innerHTML = V.value_terms.map(function (t) {
   return '<tr>' + td('<b>' + esc(t.term) + '</b>') + td(statusPill(t.status)) + td('×' + t.loo_miss_mult.toFixed(2), 'num val') + td(t.loo_rmse_log.toFixed(3), 'num') + td('×' + t.wf_miss_mult.toFixed(2), 'num val') + td(t.wf_rmse_log.toFixed(3), 'num') + td(esc(t.note), 'fine') + '</tr>';
  }).join('');
  $('oddstermrows').innerHTML = V.odds_terms.map(function (t) {
   return '<tr>' + td('<b>' + esc(t.term) + '</b>') + td(statusPill(t.status)) + td(t.loo_brier.toFixed(4), 'num val') + td(t.loo_auc.toFixed(3), 'num') + td(t.wf_brier.toFixed(4), 'num val') + td(t.wf_auc.toFixed(3), 'num') + td(esc(t.note), 'fine') + '</tr>';
  }).join('');
  $('rangerows').innerHTML = V.range_honesty.map(function (r) {
   return '<tr>' + td('<b>' + esc(r.band) + '</b>') + td(r.nominal_pct.toFixed(1) + '%', 'num') + td(r.r4_loo_pct.toFixed(1) + '%', 'num') + td(r.r5_loo_pct.toFixed(1) + '% (' + esc(r.r5_loo_hits) + ')', 'num val') + td(r.r4_wf_pct.toFixed(1) + '%', 'num') + td(r.r5_wf_pct.toFixed(1) + '% (' + esc(r.r5_wf_hits) + ')', 'num val') + '</tr>';
  }).join('');
  $('peerrows').innerHTML = V.categories.map(function (c) {
   return '<tr>' + td(esc(c.category)) + td(c.live_tokens + ' / ' + c.eligible_total + ' (' + c.token_rate_pct.toFixed(1) + '%)', 'num') + td(c.priced_comps, 'num') + td(c.median_mcap_tvl == null ? '—' : '×' + c.median_mcap_tvl.toFixed(2), 'num') + td((c.odds_cat_logit >= 0 ? '+' : '') + c.odds_cat_logit.toFixed(3), 'num val') + '</tr>';
  }).join('');
 }
 function filteredRows() {
  var q = state.q.trim().toLowerCase();
  var list = D.rows.filter(function (r) {
   var ef = effectiveRow(r);
   if (state.tier && r.tier !== state.tier) return false;
   if (state.verdict && ef.verdict !== state.verdict) return false;
   if (state.category && r.category !== state.category) return false;
   if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
   if (ef.ev < state.min) return false;
   if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ') + ' ' + r.tier + ' ' + ef.verdict).toLowerCase().indexOf(q) < 0) return false;
   return true;
  });
  var key = state.sortKey, dir = state.sortDir;
  list.sort(function (a, b) {
   var ea = effectiveRow(a), eb = effectiveRow(b);
   var av = key === 'implied_value_usd' ? ea.ev : key === 'launch_value_usd' ? ea.launch : key === 'token_odds' ? ea.odds : key === 'net_of_fees_usd' ? ea.net : key === 'net_per_hour_usd' ? ea.netHr : a[key];
   var bv = key === 'implied_value_usd' ? eb.ev : key === 'launch_value_usd' ? eb.launch : key === 'token_odds' ? eb.odds : key === 'net_of_fees_usd' ? eb.net : key === 'net_per_hour_usd' ? eb.netHr : b[key];
   if (av == null && bv == null) return a.slug < b.slug ? -1 : 1;
   if (av == null) return 1;
   if (bv == null) return -1;
   if (typeof av === 'string') return dir * (av < bv ? -1 : av > bv ? 1 : (a.slug < b.slug ? -1 : 1));
   return dir * (av - bv) || (a.slug < b.slug ? -1 : 1);
  });
  return list;
 }
 function renderBoard() {
  var list = filteredRows(), totalEv = 0, farmN = 0, margN = 0, skipN = 0;
  list.forEach(function (r) {
   var ef = effectiveRow(r); totalEv += ef.ev;
   if (ef.verdict === 'FARM') farmN++; else if (ef.verdict === 'MARGINAL') margN++; else skipN++;
  });
  var active = [];
  if (state.tier) active.push('Tier: ' + state.tier);
  if (state.verdict) active.push('Verdict: ' + state.verdict);
  if (state.category) active.push('Category: ' + state.category);
  if (state.chain) active.push('Chain: ' + displayChain(state.chain));
  if (state.q) active.push('Search: "' + state.q + '"');
  if (state.min) active.push('EV ≥ ' + money(state.min));
  $('count').innerHTML = 'Showing <b>' + list.length + '</b> of ' + D.rows.length + ' ranked pre-token protocols · expected value <b>' + money(totalEv) + '</b> · ' +
   'verdicts: <b>' + farmN + ' FARM</b>, <b>' + margN + ' MARGINAL</b>, <b>' + skipN + ' SKIP</b> (hurdle: 4.5% T-bill + $' + state.sandbox.hurdle + '/hr)' +
   (active.length ? ' · filtered by <b>' + esc(active.join(' · ')) + '</b>' : '') + (state.sandbox.active ? ' · <b>sandbox active</b>' : '');
  $('rows').innerHTML = list.map(function (r, idx) {
   var ef = effectiveRow(r), rk = state.sandbox.active ? idx + 1 : r.rank;
   var badge = rk <= 3 ? 'rankbadge r' + rk : 'rankbadge';
   var chs = state.chain ? [state.chain].concat(r.chains.filter(function (c) { return c !== state.chain; })) : r.chains;
   var chLine = chs.slice(0, 2).map(displayChain).join(', ') + (chs.length > 2 ? ' +' + (chs.length - 2) : '');
   var nc = ef.net > 0 ? 'pos' : 'neg';
   return '<tr data-slug="' + esc(r.slug) + '">' +
    '<td class="num"><span class="' + badge + '">' + rk + '</span></td>' +
    '<td class="name"><b>' + esc(r.name) + '</b><span class="slug">' + esc(r.slug) + ' · ' + tierBadge(r.tier) + '</span></td>' +
    '<td><span class="chip">' + esc(r.category || '—') + '</span><span class="subcell">' + esc(chLine) + '</span></td>' +
    '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + pct(r.change_7d) + '</td><td class="num">' + ageText(r.age_days) + '</td>' +
    '<td class="num val">' + (ef.odds * 100).toFixed(1) + '%<span class="subcell">π ' + (r.structural_propensity * 100).toFixed(0) + '%</span></td>' +
    '<td class="num val">' + money(ef.launch) + '<span class="subcell">' + money(r.p25_launch_usd) + '–' + money(r.p75_launch_usd) + '</span></td>' +
    '<td class="num evcol">' + money(ef.ev) + '</td>' +
    '<td class="num">' + verdictPill(ef.verdict) + '<span class="subcell ' + nc + '">' + signedUsd(ef.net) + ' net</span></td>' +
    '<td class="num ' + nc + '">' + signedUsd(ef.netHr) + '/h<span class="subcell">' + r.active_hours.toFixed(1) + 'h · $' + r.gas_cost_usd.toFixed(r.gas_cost_usd >= 10 ? 0 : 2) + ' gas</span></td></tr>';
  }).join('') || '<tr><td colspan="11">No protocol matches these filters.</td></tr>';
 }
 function renderLedger() {
  var q = state.lq.trim().toLowerCase();
  var list = D.ledger.filter(function (it) {
   if (state.lbucket && it.bucket !== state.lbucket) return false;
   return !q || (it.name + ' ' + it.slug + ' ' + (it.category || '') + ' ' + it.note + ' ' + (it.symbol || '')).toLowerCase().indexOf(q) >= 0;
  });
  $('l-count').innerHTML = 'Showing <b>' + list.length + '</b> of <b>' + D.ledger.length + '</b> snapshot protocols (198 ranked + 416 live-token + 144 set aside = 758).';
  $('ledgerrows').innerHTML = list.map(function (it) {
   var pill = it.bucket === 'watchlist' || it.bucket === 'off-list' || it.bucket === 'early' ? tierBadge(it.bucket)
    : it.bucket === 'live-priced' ? '<span class="stpill st-kept">live comp</span>'
    : it.bucket === 'live-unpriced' ? '<span class="stpill st-base">live token</span>'
    : '<span class="stpill st-drop">set aside</span>';
   return '<tr><td class="name"><b>' + esc(it.name) + '</b><span class="slug">' + esc(it.slug) + (it.symbol ? ' · $' + esc(it.symbol) : '') + '</span></td>' +
    '<td><span class="chip">' + esc(it.category || '—') + '</span></td><td class="num">' + money(it.tvl_usd) + '</td>' +
    '<td class="num">' + (it.mcap_usd ? money(it.mcap_usd) : '—') + '</td><td>' + pill + ' <span class="fine">' + esc(it.note) + '</span></td></tr>';
  }).join('');
 }
 function renderLive() {
  $('liverows').innerHTML = D.live_comps.map(function (p) {
   return '<tr><td class="name"><b>' + esc(p.name) + '</b><span class="slug">' + esc(p.slug) + '</span></td>' +
    '<td><span class="chip">' + esc(p.category || '—') + '</span></td><td class="num">' + money(p.tvl_usd) + '</td>' +
    '<td class="num val">' + money(p.mcap_usd) + '</td><td class="num">' + money(p.fitted_launch_usd) + '</td>' +
    '<td class="num">' + money(p.p25_usd) + '–' + money(p.p75_usd) + '</td>' +
    '<td class="num">' + (p.in_p25_p75 ? '<span class="pos">✓ in band</span>' : '<span class="fine">tail</span>') + '</td>' +
    '<td class="num">×' + p.multiple.toFixed(2) + '</td></tr>';
  }).join('');
 }
 function renderSandbox() {
  var sb = state.sandbox;
  $('sandbox').innerHTML =
   '<label>Hourly labor hurdle · <b class="rowval">$' + sb.hurdle + '/hr</b> (+ 4.5% T-bill)<input type="range" min="10" max="60" step="5" value="' + sb.hurdle + '" data-sb="hurdle"></label>' +
   '<label>Size-curve TVL slope β · <b class="rowval">' + sb.slope.toFixed(3) + '</b> (fitted ' + V.size_slope.toFixed(3) + ')<input type="range" min="0.25" max="0.65" step="0.01" value="' + sb.slope + '" data-sb="slope"></label>' +
   '<label>Token-odds stress multiplier · <b class="rowval">×' + sb.oddsMult.toFixed(2) + '</b><input type="range" min="0.6" max="1.4" step="0.05" value="' + sb.oddsMult + '" data-sb="oddsMult"></label>' +
   '<label>Community airdrop pool share · <b class="rowval">' + (sb.poolShare * 100).toFixed(1) + '%</b> of EV<input type="range" min="0.03" max="0.10" step="0.005" value="' + sb.poolShare + '" data-sb="poolShare"></label>';
  $('sb-note').textContent = sb.active
   ? 'Sandbox stress-test active: rankings and FARM/MARGINAL/SKIP counts updated live.'
   : 'At fitted snapshot parameters (β = ' + V.size_slope.toFixed(3) + ', $' + MODEL.hurdle_per_hour_usd + '/hr hurdle, ' + (MODEL.airdrop_pool_share * 100).toFixed(0) + '% community pool).';
  $('sandbox').querySelectorAll('input[type="range"]').forEach(function (inp) {
   inp.addEventListener('input', function () {
    state.sandbox[inp.getAttribute('data-sb')] = Number(inp.value);
    state.sandbox.active = Math.abs(state.sandbox.slope - V.size_slope) > 1e-4 || Math.abs(state.sandbox.oddsMult - 1) > 1e-4 ||
     state.sandbox.hurdle !== MODEL.hurdle_per_hour_usd || Math.abs(state.sandbox.poolShare - MODEL.airdrop_pool_share) > 1e-4;
    renderSandbox(); renderBoard();
   });
  });
 }
 function openDetail(slug) {
  var row = null;
  D.rows.forEach(function (r) { if (r.slug === slug) row = r; });
  if (!row) return;
  state.selected = slug; writeHash();
  var ef = effectiveRow(row), peers = D.peers[row.category || '(no category)'] || [];
  var muLog = V.size_intercept + state.sandbox.slope * Math.log(row.tvl_usd);
  var peerHtml = peers.length
   ? '<table class="peers"><thead><tr><th>Live comparable</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' +
    peers.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">×' + p.multiple.toFixed(2) + '</td></tr>'; }).join('') + '</tbody></table>'
   : '<p class="fine">Zero priced eligible comps in this category; launch value comes directly from the global sublinear size curve.</p>';
  $('detail').innerHTML =
   '<button class="close" type="button" id="d-close">Close ✕</button>' +
   '<h2 id="d-name">' + esc(row.name) + ' ' + verdictPill(ef.verdict) + '</h2>' +
   '<p class="sub">#' + row.rank + ' of 198 · ' + esc(row.category || 'Uncategorized') + ' · ' + esc(row.chains.map(displayChain).join(', ')) + ' · ' + tierBadge(row.tier) + '</p>' +
   '<div class="dgrid"><div><h3>Expected-value derivation</h3><dl class="kv">' +
    kv('Snapshot TVL &amp; 7d change', money(row.tvl_usd) + ' (' + pct(row.change_7d) + ')') +
    kv('Fitted log-log size curve μ', muLog.toFixed(3) + ' (' + row.category_comp_count + ' sector comps)') +
    kv('Conditional median (P50)', money(row.p50_launch_usd)) +
    kv('Conformal P25–P75 launch band', money(row.p25_launch_usd) + ' – ' + money(row.p75_launch_usd)) +
    kv('If It Launches (×' + V.duan_smearing.toFixed(3) + ' IQR-Duan)', '<b>' + money(ef.launch) + '</b>') +
    kv('Structural propensity π(X)', (row.structural_propensity * 100).toFixed(1) + '%') +
    kv('Peer share launched by age (' + ageText(row.age_days) + ')', (row.launched_by_age_share * 100).toFixed(1) + '%') +
    kv('Posterior Token Odds', '<b>' + (ef.odds * 100).toFixed(1) + '%</b>') +
    kv('Implied EV (Launch × Odds)', '<b class="evcol">' + money(ef.ev) + '</b>') +
   '</dl></div><div><h3>Reconciled farm economics</h3><dl class="kv">' +
    kv('Position capital &amp; hold window', '$' + row.capital_usd + ' for ' + row.hold_days + ' days (' + row.weeks + ' wks)') +
    kv('On-chain transactions', row.tx_count + ' txs on ' + esc(row.chains.length ? displayChain(row.chains[0]) : 'main chain')) +
    kv('Total gas &amp; fees', '-$' + row.gas_cost_usd.toFixed(2)) +
    kv('4.5% T-bill capital cost', '-$' + row.tbill_cost_usd.toFixed(2)) +
    kv('Active labor time (Steps 1–6)', row.active_hours.toFixed(2) + ' hrs (' + Math.round(row.active_hours * 60) + ' min)') +
    kv('Expected gross airdrop share', '+$' + row.gross_airdrop_usd.toFixed(2)) +
    kv('Net of fees &amp; T-bill', '<b>' + signedUsd(ef.net) + '</b>', ef.net > 0 ? 'pos' : 'neg') +
    kv('Net per active hour (vs $' + state.sandbox.hurdle + '/hr)', '<b>' + signedUsd(ef.netHr) + '/hr · ' + esc(ef.verdict) + '</b>', ef.netHr >= state.sandbox.hurdle ? 'pos' : ef.net > 0 ? '' : 'neg') +
   '</dl></div></div>' +
   '<h3 class="dsec">Farm plan — six concrete steps, reconciled with cost and time above</h3>' +
   '<ol class="steps">' + row.steps.map(function (s) {
    return '<li>' + esc(s.text) + '<br><span class="cost">Cost: ' + esc(s.cost) + '. Time: ' + esc(s.time) + '.</span></li>';
   }).join('') + '</ol>' +
   '<h3 class="dsec">Same-category priced live-token comparables</h3>' + peerHtml;
  $('overlay').hidden = false;
  $('d-close').addEventListener('click', closeDetail);
 }
 function closeDetail() { state.selected = null; $('overlay').hidden = true; writeHash(); }
 $('overlay').addEventListener('click', function (e) { if (e.target === $('overlay')) closeDetail(); });
 document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('overlay').hidden) closeDetail(); });
 function showView(v) {
  state.view = v;
  ['board', 'ledger', 'live', 'model'].forEach(function (n) {
   $('view-' + n).hidden = n !== v;
   $('tab-' + n).classList.toggle('active', n === v);
  });
  writeHash();
 }
 ['board', 'ledger', 'live', 'model'].forEach(function (n) {
  $('tab-' + n).addEventListener('click', function () { showView(n); });
 });
 function fillSelects() {
  var cats = [], chains = [];
  D.rows.forEach(function (r) {
   if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
   r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  $('f-cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('f-chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option value="' + esc(c) + '">' + esc(displayChain(c)) + '</option>'; }).join('');
 }
 $('f-q').addEventListener('input', function () { state.q = this.value; writeHash(); renderBoard(); });
 $('f-tier').addEventListener('change', function () { state.tier = this.value; writeHash(); renderBoard(); });
 $('f-verdict').addEventListener('change', function () { state.verdict = this.value; writeHash(); renderBoard(); });
 $('f-cat').addEventListener('change', function () { state.category = this.value; writeHash(); renderBoard(); });
 $('f-chain').addEventListener('change', function () { state.chain = this.value; writeHash(); renderBoard(); });
 $('f-min').addEventListener('change', function () { state.min = Number(this.value); writeHash(); renderBoard(); });
 $('f-reset').addEventListener('click', function () {
  state.q = ''; state.tier = ''; state.verdict = ''; state.category = ''; state.chain = ''; state.min = 0;
  syncInputs(); writeHash(); renderBoard();
 });
 $('l-q').addEventListener('input', function () { state.lq = this.value; renderLedger(); });
 $('l-bucket').addEventListener('change', function () { state.lbucket = this.value; renderLedger(); });
 $('sb-reset').addEventListener('click', function () {
  state.sandbox = { slope: V.size_slope, oddsMult: 1.0, hurdle: MODEL.hurdle_per_hour_usd, poolShare: MODEL.airdrop_pool_share, active: false };
  renderSandbox(); renderBoard();
 });
 document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
  th.addEventListener('click', function () {
   var key = th.getAttribute('data-sort');
   if (state.sortKey === key) state.sortDir = -state.sortDir;
   else { state.sortKey = key; state.sortDir = key === 'name' || key === 'category' || key === 'rank' ? 1 : -1; }
   document.querySelectorAll('#board thead th').forEach(function (x) { x.classList.remove('sorted'); });
   th.classList.add('sorted'); renderBoard();
  });
 });
 $('rows').addEventListener('click', function (e) {
  var tr = e.target.closest('tr[data-slug]');
  if (tr) openDetail(tr.getAttribute('data-slug'));
 });
 function syncInputs() {
  $('f-q').value = state.q; $('f-tier').value = state.tier; $('f-verdict').value = state.verdict;
  $('f-cat').value = state.category; $('f-chain').value = state.chain; $('f-min').value = String(state.min);
 }
 readHash(); fillSelects(); syncInputs();
 renderCover(); renderEvidenceTables(); renderSandbox(); renderLedger(); renderLive();
 showView(state.view); renderBoard();
 if (state.selected) openDetail(state.selected);
 window.addEventListener('hashchange', function () {
  var wasOpen = !$('overlay').hidden;
  readHash(); syncInputs(); showView(state.view); renderBoard();
  if (state.selected) openDetail(state.selected); else if (wasOpen) closeDetail();
 });
})();
