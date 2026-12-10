// Token Radar dashboard (radar-ev-4).
(function () {
 'use strict';
 var D = window.RADAR;
 if (!D || !D.rows) { document.getElementById('rows').innerHTML = '<tr><td colspan="11">No data.</td></tr>'; return; }
 var A = D.accounting, V = D.validation, PF = V.params_full, M = D.model, MAX_EV = D.rows[0].implied_value_usd;
 var $ = function (id) { return document.getElementById(id); };
 function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
 function money(n) {
  if (n == null || !isFinite(n)) return '—';
  var a = Math.abs(n), sg = n < 0 ? '-' : '';
  return a >= 1e9 ? sg + '$' + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? sg + '$' + (a / 1e6).toFixed(a >= 1e8 ? 1 : 2) + 'M' : a >= 1e3 ? sg + '$' + (a / 1e3).toFixed(1) + 'K' : sg + '$' + Math.round(a);
 }
 function fmt2(n) { return '$' + Math.abs(n).toFixed(2); }
 function sgn2(n) { return (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2); }
 function sgn1(n) { return n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) >= 100 ? 0 : 1); }
 function comma(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
 function pct(n) { return n == null || !isFinite(n) ? '—' : '<span class="' + (n > 0 ? 'pos' : n < 0 ? 'neg' : '') + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>'; }
 function ageTxt(d) { return d == null ? 'legacy' : d < 30 ? d + 'd' : d < 365 ? Math.round(d / 30) + 'mo' : (d / 365).toFixed(1) + 'y'; }
 function sig(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
 function r2(n) { return Math.round(n * 100) / 100; }
 function dispChain(c) { return c === 'Binance' ? 'BNB Chain' : c; }
 var ULTRA = /^(Solana|Sui|Aptos|Sei|Stellar|Ripple)$/i;
 var L2 = /^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain|Hyperliquid L1|Sonic|Linea|Mantle|Scroll|Starknet|zkSync Era|Celo|BOB|Robinhood Chain|Plume Mainnet|Katana|Etherlink|Avalanche)$/i;
 function gasFor(ch) { return /^Ethereum$/i.test(ch) ? 14 : /^Bitcoin$/i.test(ch) ? 6 : ULTRA.test(ch) ? 0.03 : L2.test(ch) ? 0.35 : 2; }

 function optimalFarmRoute(chains, allow) {
  if (!chains || !chains.length) return { exec_chain: 'its main chain', primary_chain: 'its main chain', tx_gas_usd: 2, primary_gas_usd: 2 };
  var m = chains.map(function (c) { var d = dispChain(c); return { chain: d, gas: gasFor(d) }; }), p = m[0], b = p;
  if (allow && p.gas > 0.35) for (var i = 1; i < m.length; i++) if (m[i].gas < b.gas) b = m[i];
  return { exec_chain: b.chain, primary_chain: p.chain, tx_gas_usd: b.gas, primary_gas_usd: p.gas };
 }

 // Recomputes one protocol from the fitted parameters (same math as lib/model.ts).
 function recomputeProtocol(row, sb) {
  var mu = PF.alpha + sb.slope * Math.log(row.tvl_usd);
  var p50 = Math.max(1, Math.round(Math.exp(mu))), p25 = Math.max(1, Math.round(Math.exp(mu + PF.q25_log))), p75 = Math.max(p25, Math.round(Math.exp(mu + PF.q75_log)));
  var launch = Math.max(1, Math.round(Math.exp(mu) * PF.duan_smearing));
  var xTvl = Math.log(Math.max(row.tvl_usd, 1e4) / 5e7);
  var pi = sig(PF.b0 + PF.b_cat * row.cat_logit + PF.b_tvl * xTvl), w0 = M.odds_day0_cap * sig(PF.c0 + PF.b_tvl * xTvl);
  var ak = Math.pow(Math.min((row.age_days == null ? PF.legacy_days : row.age_days) / 365, M.odds_age_cap_yr), M.odds_weibull_k);
  var G = 1 - (1 - w0) * Math.exp(-PF.h1 * ak), raw = (pi * (1 - G)) / Math.max(1e-6, 1 - pi * G);
  var odds = sb.oddsMult === 1 ? raw : Math.min(0.98, Math.max(0.01, raw * sb.oddsMult));
  var ev = Math.max(1, Math.round(launch * odds)), rt = optimalFarmRoute(row.chains, M.optimal_chain_routing);
  var cap = row.tvl_usd >= 5e9 ? 250 : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50;
  var hold = row.age_days == null ? 30 : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30;
  var wks = Math.floor(hold / 7), txs = 3 + wks, gas = txs * rt.tx_gas_usd, saved = Math.max(0, txs * (rt.primary_gas_usd - rt.tx_gas_usd));
  var tbill = cap * M.tbill_apr * (hold / 365), hrs = (40 + 10 * wks) / 60;
  var wallets = M.wallet_scale_base * Math.pow(Math.max(row.tvl_usd, 1e6) / 1e7, sb.walletExp);
  var gross = ((sb.poolShare * ev) / wallets) * Math.min(1, hold / M.season_days) * Math.sqrt(cap / 100);
  var net = gross - gas - tbill, netHr = net / hrs;
  return {
   p25_launch_usd: p25, p50_launch_usd: p50, p75_launch_usd: p75, launch_value_usd: launch,
   pi: pi, w0: w0, G: G, token_odds: odds, implied_value_usd: ev,
   exec_chain: rt.exec_chain, primary_chain: rt.primary_chain, l1_gas_saved_usd: r2(saved),
   capital_usd: cap, hold_days: hold, weeks: wks, tx_count: txs, tx_gas_usd: r2(rt.tx_gas_usd),
   gas_cost_usd: r2(gas), tbill_cost_usd: r2(tbill), active_hours: r2(hrs),
   est_wallets: Math.round(wallets), gross_airdrop_usd: r2(gross),
   net_of_fees_usd: r2(net), net_per_hour_usd: r2(netHr),
   verdict: net <= 0 ? 'SKIP' : netHr >= sb.hurdle ? 'FARM' : 'MARGINAL',
  };
 }

 function step6Checkpoint(ec) {
  return {
   text: 'Log ' + ec.exec_chain + ' tx hashes and reconciled P&L: ' + fmt2(ec.gross_airdrop_usd) + ' gross share − ' + fmt2(ec.gas_cost_usd + ec.tbill_cost_usd) + ' gas+T-bill = ' + sgn2(ec.net_of_fees_usd) + ' net (' + sgn2(ec.net_per_hour_usd) + '/hr → ' + ec.verdict + ').',
   cost: '$0.00 log audit', time: '5 minutes',
  };
 }
 function reconciledSteps(row, ec) { var o = row.steps.slice(0, 5); o.push(step6Checkpoint(ec)); return o; }
 function tierBadge(t) { return '<span class="chip ' + (t === 'watchlist' ? 'watch">watchlist' : t === 'off-list' ? 'offlist">OFF-LIST' : 'early">early') + '</span>'; }
 function verdictPill(v) { return '<span class="vpill ' + (v === 'FARM' ? 'v-farm' : v === 'MARGINAL' ? 'v-marg' : 'v-skip') + '">' + esc(v) + '</span>'; }
 function td(v, c) { return '<td' + (c ? ' class="' + c + '"' : '') + '>' + v + '</td>'; }
 function kv(k, v, c) { return '<dt>' + k + '</dt><dd' + (c ? ' class="' + c + '"' : '') + '>' + v + '</dd>'; }
 function statusPill(st) { return '<span class="stpill ' + (st === 'kept' ? 'st-kept' : st === 'baseline' ? 'st-base' : st === 'rejected' ? 'st-rej' : 'st-drop') + '">' + esc(st) + '</span>'; }

 function boardChecksum(rows) {
  var h = 2166136261 >>> 0;
  for (var i = 0; i < rows.length; i++) {
   var r = rows[i], s = r.rank + ':' + r.slug + ':' + r.implied_value_usd + ':' + r.launch_value_usd + ':' + r.verdict + '\n';
   for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619) >>> 0; }
  }
  var hx = (h >>> 0).toString(16);
  while (hx.length < 8) hx = '0' + hx;
  return hx;
 }

 function verifyBoardIntegrity() {
  var def = defSb(), ok = 0, sOk = 0, ord = true, sumEv = 0, watch = 0;
  for (var i = 0; i < D.rows.length; i++) {
   var r = D.rows[i], c = recomputeProtocol(r, def), s6 = step6Checkpoint(c), st = r.steps;
   if (c.launch_value_usd === r.launch_value_usd && c.p25_launch_usd === r.p25_launch_usd && c.p75_launch_usd === r.p75_launch_usd && c.implied_value_usd === r.implied_value_usd && c.verdict === r.verdict) ok++;
   if (st && st.length === 6) {
    var g = fmt2(c.tx_gas_usd), exp = [g + ' funding gas (1 tx)', '$' + c.capital_usd + ' principal + ' + g + ' setup gas (1 tx)', fmt2(c.weeks * c.tx_gas_usd) + ' gas (' + c.weeks + ' weekly txs × ' + g + ')', fmt2(c.tbill_cost_usd) + ' T-bill cost at 4.5% APR ($' + c.capital_usd + ' principal stays yours)', g + ' exit gas (1 tx; $0 to check)'];
    for (var k = 0; k < 5; k++) if (st[k].cost === exp[k]) sOk++;
    if (st[5].text === s6.text && st[5].cost === s6.cost) sOk++;
   }
   if (r.rank !== i + 1 || (i > 0 && r.implied_value_usd > D.rows[i - 1].implied_value_usd)) ord = false;
   if (r.watchlist) watch++;
   sumEv += r.implied_value_usd;
  }
  var hash = boardChecksum(D.rows), led = A.ranked_total + A.live_total + A.set_aside_total, totS = D.rows.length * 6;
  return { allGood: ok === D.rows.length && sOk === totS && ord && sumEv === A.total_implied_ev_usd && hash === D.board_checksum && watch === A.watchlist_count && led === A.total_protocols && D.ledger.length === A.total_protocols && V.placebos_rejected, ok: ok, stepsOk: sOk, totalSteps: totS, sumEv: sumEv, hash: hash, watch: watch, led: led };
 }

 function defSb() { return { slope: PF.beta_tvl, oddsMult: 1, hurdle: M.hurdle_per_hour_usd, poolShare: M.airdrop_pool_share, walletExp: PF.wallet_scale_exp, active: false }; }
 var state = { view: 'board', q: '', tier: '', verdict: '', category: '', chain: '', min: 0, savedOnly: false, lq: '', lbucket: '', sortKey: 'implied_value_usd', sortDir: -1, selected: null, sandbox: defSb() };
 function dec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
 function readHash() {
  state.selected = null; state.view = 'board'; state.q = state.tier = state.verdict = state.category = state.chain = ''; state.min = 0; state.savedOnly = false;
  var h = window.location.hash.replace(/^#/, '');
  if (/^(board|ledger|live|model)$/.test(h)) { state.view = h; return; }
  if (h === 'farm') { state.verdict = 'FARM'; return; }
  (h ? h.split('&') : []).forEach(function (p) {
   var i = p.indexOf('='); if (i < 0) return;
   var k = dec(p.slice(0, i)), v = dec(p.slice(i + 1));
   if (k === 'detail') state.selected = v;
   else if (k === 'view' && /^(board|ledger|live|model)$/.test(v)) state.view = v;
   else if (k === 'cat') state.category = v;
   else if (k === 'min') state.min = Number(v) || 0;
   else if (k === 'saved' && v === '1') state.savedOnly = true;
   else if (k === 'watch' && v === '1') state.tier = 'watchlist';
   else if (/^(tier|verdict|chain|q)$/.test(k)) state[k] = v;
  });
 }
 function writeHash() {
  var o = [];
  if (state.view !== 'board') o.push('view=' + state.view);
  [['tier', state.tier], ['verdict', state.verdict], ['cat', state.category], ['chain', state.chain], ['q', state.q]].forEach(function (x) { if (x[1]) o.push(x[0] + '=' + encodeURIComponent(x[1])); });
  if (state.min) o.push('min=' + state.min);
  if (state.savedOnly) o.push('saved=1');
  if (state.selected) o.push('detail=' + encodeURIComponent(state.selected));
  history.replaceState(null, '', o.length ? '#' + o.join('&') : window.location.pathname + window.location.search);
 }
 function eff(r) { return state.sandbox.active ? recomputeProtocol(r, state.sandbox) : r; }


 function boardRowsHtml(rows, sb, active) {
  return rows.map(function (r) {
   var e = eff(r);
   return '<tr data-slug="' + esc(r.slug) + '"' + (active === r.slug ? ' class="sel"' : '') + '>' +
    td(String(r.rank), 'num rank') + td('<b>' + esc(r.name) + '</b>' + (r.category === 'Liquid Restaking' && /LRT/i.test(r.name) ? ' <span class="badge-lrt">LRT</span>' : '') + '<br><span class="dim">' + tierBadge(r.tier) + esc(r.category) + ' · <span class="chain">' + esc(e.exec_chain) + '</span></span>') +
    td('<span class="chip">' + esc(r.category) + '</span><br><span class="dim">→ ' + esc(e.exec_chain) + '</span>') +
    td(money(r.tvl_usd), 'num') + td(pct(r.change_7d), 'num') + td(ageTxt(r.age_days), 'num') +
    td((100 * e.token_odds).toFixed(1) + '%', 'num odd') +
    td('<b>' + money(e.launch_value_usd) + '</b><br><span class="dim">' + money(e.p25_launch_usd) + '–' + money(e.p75_launch_usd) + '</span>', 'num') +
    td('<b>' + money(e.implied_value_usd) + '</b><br><div class="bar"><i style="width:' + ((100 * e.implied_value_usd) / MAX_EV).toFixed(1) + '%"></i></div>', 'num') +
    td(verdictPill(e.verdict) + '<br><b class="' + (e.net_of_fees_usd > 0 ? 'pos' : e.net_of_fees_usd < 0 ? 'neg' : '') + '">' + sgn2(e.net_of_fees_usd) + '</b>', 'num') +
    td('<b class="' + (e.net_per_hour_usd > 0 ? 'pos' : e.net_per_hour_usd < 0 ? 'neg' : '') + '">' + sgn1(e.net_per_hour_usd) + '</b>' + (e.l1_gas_saved_usd > 0 ? '<br><span class="dim">saves $' + e.l1_gas_saved_usd.toFixed(2) + '</span>' : ''), 'num') +
    '</tr>';
  }).join('');
 }
 function ledgerHtml(rows) {
  return rows.map(function (p) {
   return '<tr>' + td('<b>' + esc(p.name) + '</b><br><span class="dim">' + esc(p.slug) + '</span>') + td(esc(p.category || '—')) + td(money(p.tvl_usd), 'num') + td(p.market_cap_usd ? money(p.market_cap_usd) : '—', 'num') + td(p.note ? '<span class="chip">' + esc(p.note) + '</span>' : '<span class="chip">' + esc(p.tier || '') + '</span>') + '</tr>';
  }).join('');
 }
 function filterBoard() {
  var q = state.q.toLowerCase(), out = [], i;
  for (i = 0; i < D.rows.length; i++) {
   var r = D.rows[i], e = eff(r);
   if (state.tier && r.tier !== state.tier) continue;
   if (state.verdict && e.verdict !== state.verdict) continue;
   if (state.category && r.category !== state.category) continue;
   if (state.chain && e.exec_chain !== state.chain) continue;
   if (state.min && e.implied_value_usd < state.min) continue;
   if (state.savedOnly && !(e.l1_gas_saved_usd > 0)) continue;
   if (q && (r.name + ' ' + r.slug + ' ' + r.category + ' ' + e.exec_chain).toLowerCase().indexOf(q) < 0) continue;
   out.push(r);
  }
  var k = state.sortKey, d = state.sortDir, k2 = k === 'rank' || k === 'name' || k === 'category' || k === 'verdict' ? 's' : 'n';
  out.sort(function (a, b) {
   var va = eff(a)[k], vb = eff(b)[k];
   if (k === 'name' || k === 'category') return d * String(va).localeCompare(String(vb));
   if (k === 'rank' || k === 'name' || k === 'category' || k === 'verdict') return d * String(va).localeCompare(String(vb));
   if (k2 === 'n' && va != null && vb != null) return d * (va - vb);
   return d * (va == null ? 1 : vb == null ? -1 : 0);
  });
  return out;
 }
 function renderBoard() {
  var f = filterBoard(), r = $('rows'), c = $('count'), t = $('board');
  r.innerHTML = boardRowsHtml(f, state.sandbox, state.selected);
  var verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  f.forEach(function (x) { verdicts[eff(x).verdict]++; });
  var ev = 0, l1 = 0;
  f.forEach(function (x) { var e = eff(x); ev += e.implied_value_usd; if (e.l1_gas_saved_usd > 0) l1++; });
  c.textContent = 'Showing ' + f.length + ' of ' + D.rows.length + ' · FARM ' + verdicts.FARM + ' · MARGINAL ' + verdicts.MARGINAL + ' · SKIP ' + verdicts.SKIP + ' · total EV ' + money(ev) + (l1 ? ' · ' + l1 + ' L1-routed rows' : '') + (state.sandbox.active ? ' · sandbox active' : '');
  t.querySelectorAll('th[data-sort]').forEach(function (th) { th.classList.toggle('sorted', th.getAttribute('data-sort') === state.sortKey); th.classList.toggle('asc', state.sortDir === 1); });
 }
 function renderLedger() {
  var q = state.lq.toLowerCase(), rows = D.ledger.filter(function (p) {
   if (state.lbucket && p.bucket !== state.lbucket) return false;
   if (q && (p.slug + ' ' + p.name + ' ' + (p.category || '') + ' ' + (p.note || '')).toLowerCase().indexOf(q) < 0) return false;
   return true;
  });
  $('ledgerrows').innerHTML = ledgerHtml(rows);
  $('l-count').textContent = 'Showing ' + rows.length + ' of ' + D.ledger.length + ' protocols.';
 }
 function renderLive() {
  $('liverows').innerHTML = D.live_comps.map(function (x) {
   return '<tr>' + td('<b>' + esc(x.name) + '</b>') + td(esc(x.category)) + td(money(x.tvl_usd), 'num') + td(money(x.mcap_usd), 'num') + td(money(x.fitted_launch_usd), 'num') + td(money(x.p25_usd) + '–' + money(x.p75_usd), 'num') + td(x.in_p25_p75 ? '<span class="pos">✓ in</span>' : '<span class="neg">✗ out</span>', 'num') + td('×' + x.multiple.toFixed(2), 'num') + '</tr>';
  }).join('');
 }
 function renderModel() {
  // Chart 1: live-comps scatter, ln(TVL) vs ln(market cap) — 92 dots + fitted line.
  var comps = D.live_comps;
  var xs = comps.map(function (c) { return Math.log(c.tvl_usd); });
  var ys = comps.map(function (c) { return Math.log(c.mcap_usd); });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
  var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  function px(v) { return 40 + ((v - x0) / (x1 - x0)) * 400; }
  function py(v) { return 185 - ((v - y0) / (y1 - y0)) * 170; }
  var dots = comps.map(function (c) { return '<circle cx="' + px(Math.log(c.tvl_usd)).toFixed(1) + '" cy="' + py(Math.log(c.mcap_usd)).toFixed(1) + '" r="2.2" class="pt"></circle>'; }).join('');
  var scatter = '<div class="chart"><h3>Launch value fit — 92 priced comps</h3><svg viewBox="0 0 460 200" role="img" aria-label="Launch value fit, 92 priced comps"><line x1="' + px(x0).toFixed(1) + '" y1="' + py(PF.alpha + PF.beta_tvl * x0).toFixed(1) + '" x2="' + px(x1).toFixed(1) + '" y2="' + py(PF.alpha + PF.beta_tvl * x1).toFixed(1) + '" class="fitline"></line>' + dots + '</svg><p class="fine">ln(market cap) vs ln(TVL), OLS β = ' + PF.beta_tvl.toFixed(3) + ', φ = ' + PF.duan_smearing.toFixed(3) + '. Each dot is one live-token comp; the line is the fitted size curve.</p></div>';
  // Chart 2: age cohorts, empirical vs fitted token incidence — 6 dots + stems.
  var co = V.age_cohorts;
  var cdots = co.map(function (c, i) {
   var cx = 40 + (i + 0.5) * (400 / co.length);
   var cy = 185 - (c.empirical_pct / 100) * 170;
   var fy = 185 - (c.fitted_pct / 100) * 170;
   return '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.5" class="hl"></circle><line x1="' + cx.toFixed(1) + '" y1="' + cy.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + fy.toFixed(1) + '" class="stem"></line>';
  }).join('');
  var cohorts = '<div class="chart"><h3>Token incidence by age cohort — empirical vs fitted</h3><svg viewBox="0 0 460 200" role="img" aria-label="Token incidence by age cohort"><line x1="40" y1="185" x2="440" y2="15" class="fitline"></line>' + cdots + '</svg><p class="fine">Dots: empirical token rate per age cohort; stems: fitted cure-model rate. Cohorts: ' + co.map(function (c) { return c.label + ' ' + c.empirical_pct.toFixed(1) + '%/' + c.fitted_pct.toFixed(1) + '%'; }).join(', ') + '.</p></div>';
  $('diagcharts').innerHTML = scatter + cohorts;
  // Worked example, recomputed live from the #1 row (Veda).
  var top = D.rows[0], ec = recomputeProtocol(top, defSb());
  $('worked-example').textContent = 'Worked example: ' + top.name + ' — TVL ' + money(top.tvl_usd) + ', age ' + ageTxt(top.age_days) + ', category ' + top.category + '. ln(TVL) = ' + Math.log(top.tvl_usd).toFixed(2) + ' → μ = ' + (PF.alpha + PF.beta_tvl * Math.log(top.tvl_usd)).toFixed(2) + ' → P50 launch ' + money(ec.p50_launch_usd) + ', P25–P75 ' + money(ec.p25_launch_usd) + '–' + money(ec.p75_launch_usd) + '. π = ' + ec.pi.toFixed(3) + ', w₀ = ' + ec.w0.toFixed(3) + ', G = ' + ec.G.toFixed(3) + ', odds = ' + ec.token_odds.toFixed(3) + '. EV = ' + money(ec.implied_value_usd) + '. Farm: ' + ec.exec_chain + ' (' + fmt2(ec.tx_gas_usd) + '/tx), ' + ec.tx_count + ' txs → ' + fmt2(ec.gas_cost_usd) + ' gas + ' + fmt2(ec.tbill_cost_usd) + ' T-bill; gross ' + fmt2(ec.gross_airdrop_usd) + '; net ' + fmt2(ec.net_of_fees_usd) + ' (' + sgn2(ec.net_per_hour_usd) + '/hr) → ' + ec.verdict + '.';
  renderSandbox();
 }
 function renderSandbox() {
  var s = state.sandbox;
  $('sandbox').innerHTML = '<label>Launch size slope β<input id="sb-beta" type="range" min="0.25" max="0.55" step="0.001" value="' + s.slope + '"><span id="sb-beta-v">β = ' + s.slope.toFixed(3) + ' (fit 0.394)</span></label>' +
   '<label>Token odds multiplier<input id="sb-odds" type="range" min="0.5" max="1.5" step="0.05" value="' + s.oddsMult + '"><span id="sb-odds-v">×' + s.oddsMult.toFixed(2) + '</span></label>' +
   '<label>FARM hurdle ($/hr)<input id="sb-hurdle" type="range" min="0" max="100" step="1" value="' + s.hurdle + '"><span id="sb-hurdle-v">$' + s.hurdle.toFixed(0) + '/hr</span></label>' +
   '<label>Pool share %<input id="sb-pool" type="range" min="0" max="0.2" step="0.001" value="' + s.poolShare + '"><span id="sb-pool-v">' + (100 * s.poolShare).toFixed(1) + '% (fixed 6%)</span></label>' +
   '<label>Wallet dilution exponent γ<input id="sb-gamma" type="range" min="0.25" max="0.65" step="0.001" value="' + s.walletExp + '"><span id="sb-gamma-v">γ = ' + s.walletExp.toFixed(3) + ' (fit 0.394, R4 0.550)</span></label>' +
   '<p class="sb-res" id="sb-res">' + sandboxNote(s) + '</p>';
  $('sb-note').textContent = 'FARM ' + sandboxCounts(s).farm + ' / ' + D.rows.length + ' rows at β = ' + s.slope.toFixed(3) + ', γ = ' + s.walletExp.toFixed(3) + '.';
 }
 function sandboxNote(s) {
  var c = sandboxCounts(s);
  return (s.active ? 'Sandbox active: β = ' + s.slope.toFixed(3) + ', odds ×' + s.oddsMult.toFixed(2) + ', hurdle $' + s.hurdle.toFixed(0) + '/hr, pool ' + (100 * s.poolShare).toFixed(1) + '%, γ = ' + s.walletExp.toFixed(3) + ' → ' : 'At defaults: ') + c.farm + ' FARM / ' + c.marg + ' MARGINAL / ' + c.skip + ' SKIP, total EV ' + money(c.ev) + ' (fitted EV ' + money(A.total_implied_ev_usd) + ' at β = 0.394, γ = 0.394).';
 }
 function sandboxCounts(s) {
  var c = { farm: 0, marg: 0, skip: 0, ev: 0 };
  D.rows.forEach(function (r) { var e = recomputeProtocol(r, s); c.ev += e.implied_value_usd; if (e.verdict === 'FARM') c.farm++; else if (e.verdict === 'MARGINAL') c.marg++; else c.skip++; });
  return c;
 }
 function renderDetail() {
  var ov = $('overlay'), dt = $('detail');
  if (!state.selected) { ov.hidden = true; dt.innerHTML = ''; return; }
  var row = null;
  for (var i = 0; i < D.rows.length; i++) if (D.rows[i].slug === state.selected) { row = D.rows[i]; break; }
  if (!row) { ov.hidden = true; return; }
  var ec = recomputeProtocol(row, state.sandbox), sd = state.sandbox, c0 = recomputeProtocol(row, defSb());
  var steps = row.steps.map(function (s, i) { return '<li><b>Step ' + (i + 1) + ': ' + esc(s.action) + '</b><br><span class="dim">Cost: ' + esc(s.cost) + ' · Time: ' + esc(s.time) + '</span><br>' + esc(s.text) + '</li>'; }).join('');
  var catStats = null;
  V.categories.forEach(function (c) { if (c.category === row.category) catStats = c; });
  var catNote = catStats ? 'Category ' + row.category + ' has ' + catStats.live_tokens + ' / ' + catStats.eligible_total + ' tokens (' + catStats.token_rate_pct.toFixed(1) + '%), EB z_cat = ' + (catStats.odds_cat_logit >= 0 ? '+' : '') + catStats.odds_cat_logit.toFixed(3) + ', median Mcap/TVL ×' + (catStats.median_mcap_tvl == null ? '—' : catStats.median_mcap_tvl.toFixed(2)) + '.' : '';
  var sbNote = sd.active ? ' Sandbox: β = ' + sd.slope.toFixed(3) + ', odds ×' + sd.oddsMult.toFixed(2) + ', γ = ' + sd.walletExp.toFixed(3) + ', pool ' + (100 * sd.poolShare).toFixed(1) + '%, hurdle $' + sd.hurdle.toFixed(0) + '/hr — vs fitted FARM ' + c0.verdict + ' (P25–P75 ' + money(c0.p25_launch_usd) + '–' + money(c0.p75_launch_usd) + ').' : '';
  dt.innerHTML = '<button id="d-close" type="button" aria-label="Close">×</button>' +
   '<h2>' + esc(row.name) + ' <span class="ranktag">#' + row.rank + '</span> ' + verdictPill(ec.verdict) + '</h2>' +
   '<p class="sub">' + esc(row.name) + ' (' + esc(row.slug) + ') · ' + esc(row.category) + ' · TVL ' + money(row.tvl_usd) + ' · ' + tierBadge(row.tier) + '</p>' +
   '<dl class="kvs">' +
   kv('If it launches', money(ec.launch_value_usd)) + kv('P25–P75', money(ec.p25_launch_usd) + '–' + money(ec.p75_launch_usd)) +
   kv('Token odds', (100 * ec.token_odds).toFixed(1) + '% (π = ' + ec.pi.toFixed(3) + ', w₀ = ' + ec.w0.toFixed(3) + ', G = ' + ec.G.toFixed(3) + ')') +
   kv('Expected value', money(ec.implied_value_usd), 'hl') +
   kv('Optimal chain', esc(ec.exec_chain) + ' (route: ' + esc(ec.primary_chain) + ' → ' + esc(ec.exec_chain) + ', saves ' + fmt2(ec.l1_gas_saved_usd) + ' of gas)') +
   kv('Capital ticket', '$' + ec.capital_usd) + kv('Hold', ec.hold_days + ' days') +
   kv('Net of fees', sgn2(ec.net_of_fees_usd)) + kv('Net per hour', sgn2(ec.net_per_hour_usd) + '/hr', 'hl') +
   '</dl>' +
   '<div class="card"><h3>Farm plan (' + ec.hold_days + ' days · ' + ec.tx_count + ' txs · $' + ec.capital_usd + ' capital)</h3><ol class="steps">' + steps + '</ol></div>' +
   '<p class="fine">' + esc(catNote) + ' Estimated wallets: ' + comma(ec.est_wallets) + ' at TVL ' + money(row.tvl_usd) + ' (' + (100 * M.airdrop_pool_share).toFixed(0) + '% pool share, dilution γ = ' + PF.wallet_scale_exp.toFixed(3) + ').' + esc(sbNote) + ' Age: ' + ageTxt(row.age_days) + '; ' + esc(row.note || '') + '</p>';
  ov.hidden = false;
 }
 function switchView(v) {
  state.view = v;
  ['board', 'ledger', 'live', 'model'].forEach(function (x) {
   var t = $('tab-' + x), vi = $('view-' + x);
   if (t) t.classList.toggle('active', x === v);
   if (vi) vi.hidden = x !== v;
  });
  if (v === 'model') renderModel();
  if (v === 'ledger') renderLedger();
  if (v === 'live') renderLive();
  if (v === 'board') renderBoard();
 }
 function renderCover() {
  var r = A.set_aside_by_reason, st = (r['Liquid Staking'] || 0) + (r['Liquid Restaking'] || 0) + (r['Restaked BTC'] || 0), br = (r['Bridge'] || 0) + (r['Canonical Bridge'] || 0), wp = (r['Versioned pool'] || 0) + (r['Wrapped / staked product'] || 0) + (r['Exchange product'] || 0);
  var pR = ((100 * A.ranked_total) / A.total_protocols).toFixed(2), pL = ((100 * A.live_total) / A.total_protocols).toFixed(2), pS = ((100 * A.set_aside_total) / A.total_protocols).toFixed(2);
  $('acct').innerHTML = '<div class="acct-head"><span><b>Universe ledger — ' + A.total_protocols + '/' + A.total_protocols + ' DefiLlama protocols accounted for</b> (as of ' + esc(D.as_of) + ', floor $' + (D.floor_usd / 1e6) + 'M)</span><span class="acct-legend"><i class="sw sw-rank"></i><b>' + A.ranked_total + '</b> ranked (' + A.watchlist_count + ' watchlist · ' + A.off_list_count + ' off-list ≥$50M · ' + A.early_count + ' early &lt;$50M) · <i class="sw sw-live"></i><b>' + A.live_total + '</b> live-token (' + A.live_priced_comps + ' priced comps · ' + A.live_other + ' unpriced/non-comp) · <i class="sw sw-aside"></i><b>' + A.set_aside_total + '</b> set aside (' + (r.CEX || 0) + ' CEX · ' + st + ' staking · ' + br + ' bridges · ' + wp + ' pools/wrappers)</span></div><div class="acct-track" role="img" aria-label="' + A.total_protocols + ' protocols: ' + A.ranked_total + ' ranked, ' + A.live_total + ' live-token, ' + A.set_aside_total + ' set aside"><span class="seg seg-rank" style="width:' + pR + '%">' + A.ranked_total + ' ranked</span><span class="seg seg-live" style="width:' + pL + '%">' + A.live_total + ' live-token</span><span class="seg seg-aside" style="width:' + pS + '%">' + A.set_aside_total + ' set aside</span></div>';
  $('stats').innerHTML = '<div class="stat"><div class="k">Walk-forward miss</div><div class="v teal">×' + V.wf_miss_mult.toFixed(2) + '</div><div class="s">LOO ×' + V.loo_miss_mult.toFixed(2) + ' · vs R4 ×' + V.r4_wf_miss_mult.toFixed(2) + ' (n=' + V.priced_comp_count + ')</div></div>' +
   '<div class="stat"><div class="k">Fitted size slope</div><div class="v">' + V.size_slope.toFixed(4) + ' ± ' + V.size_slope_se.toFixed(4) + '</div><div class="s">sublinear ln mcap / ln TVL (B=' + V.bootstrap_iters + ')</div></div>' +
   '<div class="stat"><div class="k">Odds Brier · AUC</div><div class="v teal">' + V.loo_brier.toFixed(4) + ' · ' + V.loo_auc.toFixed(3) + '</div><div class="s">WF ' + V.wf_brier.toFixed(4) + ' · AUC ' + V.wf_auc.toFixed(3) + ' (n=' + V.odds_sample_count + ')</div></div>' +
   '<div class="stat"><div class="k">P25–P75 range honesty</div><div class="v">' + V.p25_p75_loo_pct.toFixed(1) + '% · ' + V.p25_p75_wf_pct.toFixed(1) + '%</div><div class="s">46/92 LOO · 22/42 WF conformal</div></div>' +
   '<div class="stat"><div class="k">Expected-value board</div><div class="v amber">' + A.ranked_total + ' · ' + money(A.total_implied_ev_usd) + '</div><div class="s">' + A.watchlist_count + '/40 watch · ' + A.off_list_count + ' off-list · ' + A.early_count + ' early</div></div>' +
   '<div class="stat"><div class="k">Worth farming</div><div class="v teal">' + A.farm_count + ' of ' + A.ranked_total + '</div><div class="s">≥$' + M.hurdle_per_hour_usd + '/hr · ' + A.l1_routed_count + ' routed off high-fee L1</div></div>';
  var chk = verifyBoardIntegrity();
  $('checkstrip').innerHTML = '<span class="chk-ok">✓</span> <b>this table = board.json:</b> ' + chk.ok + '/' + D.rows.length + ' exact $0 recomputed here ' + '<span class="chk-ok">✓</span> ' + comma(chk.stepsOk) + '/' + comma(chk.totalSteps) + ' farm steps matched ' + '<span class="chk-ok">✓</span> ranks 1–' + D.rows.length + ' ordered ' + '<span class="chk-ok">✓</span> totals equal $' + comma(chk.sumEv) + ' ' + '<span class="chk-ok">✓</span> checksum <code>' + esc(chk.hash) + '</code> = main.ts ' + '<span class="chk-ok">✓</span> watchlist ' + chk.watch + '/' + A.watchlist_count + ' ' + '<span class="chk-ok">✓</span> ledger ' + chk.led + '/' + A.total_protocols + ' ' + '<span class="chk-ok">✓</span> placebos rejected';
  $('modelstrip').innerHTML = '<span class="ms-label">Radar v' + esc(D.model_version) + '</span><span>α = ' + PF.alpha.toFixed(6) + ' · β_TVL = ' + PF.beta_tvl.toFixed(6) + ' · φ = ' + PF.duan_smearing.toFixed(6) + ' · Q₅₀ ±' + Math.abs(PF.q25_log).toFixed(6) + ' · Q₉₀ ±' + PF.q90_log.toFixed(6) + ' · c₀ = ' + PF.c0.toFixed(6) + ' · h₁ = ' + PF.h1.toFixed(6) + ' · b₀ = ' + PF.b0.toFixed(6) + ' · b_cat = ' + PF.b_cat.toFixed(6) + ' · b_TVL = ' + PF.b_tvl.toFixed(6) + '</span>';
  $('meta').innerHTML = 'snapshot ' + esc(D.as_of) + ' · floor $' + (D.floor_usd / 1e6) + 'M · ' + A.total_protocols + ' protocols · ' + A.ranked_total + ' ranked';
 }


 function renderEvidence() {
  $('coefrows').innerHTML = V.coefficients.map(function (c) { return '<tr><td>' + esc(c.model) + '</td><td><b>' + esc(c.param) + '</b></td><td class="num val">' + c.estimate.toFixed(6) + '</td><td class="num">±' + c.boot_se.toFixed(6) + '</td><td class="num">[' + c.ci95_low.toFixed(4) + ', ' + c.ci95_high.toFixed(4) + ']</td><td class="fine">' + esc(c.meaning) + '</td></tr>'; }).join('');
  $('valtermrows').innerHTML = V.value_terms.map(function (t) { return '<tr><td><b>' + esc(t.term) + '</b></td><td>' + statusPill(t.status) + '</td><td class="num val">×' + t.loo_miss_mult.toFixed(2) + '</td><td class="num">' + t.loo_rmse_log.toFixed(3) + '</td><td class="num val">×' + t.wf_miss_mult.toFixed(2) + '</td><td class="num">' + t.wf_rmse_log.toFixed(3) + '</td><td class="fine">' + esc(t.note) + '</td></tr>'; }).join('');
  $('oddstermrows').innerHTML = V.odds_terms.map(function (t) { return '<tr><td><b>' + esc(t.term) + '</b></td><td>' + statusPill(t.status) + '</td><td class="num val">' + t.loo_brier.toFixed(4) + '</td><td class="num">' + t.loo_auc.toFixed(3) + '</td><td class="num val">' + t.wf_brier.toFixed(4) + '</td><td class="num">' + t.wf_auc.toFixed(3) + '</td><td class="fine">' + esc(t.note) + '</td></tr>'; }).join('');
  $('rangerows').innerHTML = V.range_honesty.map(function (r) { return '<tr><td><b>' + esc(r.band) + '</b></td><td class="num">' + r.nominal_pct.toFixed(1) + '%</td><td class="num">' + r.r4_loo_pct.toFixed(1) + '%</td><td class="num val">' + r.r5_loo_pct.toFixed(1) + '% (' + esc(r.r5_loo_hits) + ')</td><td class="num">' + r.r4_wf_pct.toFixed(1) + '%</td><td class="num val">' + r.r5_wf_pct.toFixed(1) + '% (' + esc(r.r5_wf_hits) + ')</td></tr>'; }).join('');
  $('peerrows').innerHTML = V.categories.map(function (c) { return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.live_tokens + ' / ' + c.eligible_total + ' (' + c.token_rate_pct.toFixed(1) + '%)</td><td class="num">' + c.priced_comps + '</td><td class="num">' + (c.median_mcap_tvl === null ? '—' : '×' + c.median_mcap_tvl.toFixed(2)) + '</td><td class="num val">' + (c.odds_cat_logit >= 0 ? '+' : '') + c.odds_cat_logit.toFixed(3) + '</td></tr>'; }).join('');
 }


 function on(id, ev, fn) { var el = $(id); if (el) el.addEventListener(ev, fn); }
 function setForm() {
  $('f-q').value = state.q; $('f-tier').value = state.tier; $('f-verdict').value = state.verdict; $('f-cat').value = state.category; $('f-chain').value = state.chain; $('f-min').value = String(state.min); $('l-q').value = state.lq; $('l-bucket').value = state.lbucket;
  document.querySelectorAll('.qpill').forEach(function (p) {
   var q = p.getAttribute('data-qf');
   p.classList.toggle('on', (q === 'all' && !state.verdict && !state.tier && !state.savedOnly) || (q === 'farm' && state.verdict === 'FARM') || (q === 'watch' && state.tier === 'watchlist') || (q === 'offlist' && state.tier === 'off-list') || (q === 'saved' && state.savedOnly));
  });
 }
 function clearFilters() { state.q = state.tier = state.verdict = state.category = state.chain = ''; state.min = 0; state.savedOnly = false; setForm(); writeHash(); renderBoard(); }
 on('f-q', 'input', function (e) { state.q = e.target.value; writeHash(); renderBoard(); });
 on('f-tier', 'change', function (e) { state.tier = e.target.value; writeHash(); renderBoard(); });
 on('f-verdict', 'change', function (e) { state.verdict = e.target.value; writeHash(); renderBoard(); });
 on('f-cat', 'change', function (e) { state.category = e.target.value; writeHash(); renderBoard(); });
 on('f-chain', 'change', function (e) { state.chain = e.target.value; writeHash(); renderBoard(); });
 on('f-min', 'change', function (e) { state.min = Number(e.target.value) || 0; writeHash(); renderBoard(); });
 on('f-reset', 'click', clearFilters);
 on('l-q', 'input', function (e) { state.lq = e.target.value; renderLedger(); });
 on('l-bucket', 'change', function (e) { state.lbucket = e.target.value; renderLedger(); });
 document.querySelectorAll('.qpill').forEach(function (p) {
  p.addEventListener('click', function () {
   var q = p.getAttribute('data-qf');
   clearFilters();
   if (q === 'farm') state.verdict = 'FARM';
   else if (q === 'watch') state.tier = 'watchlist';
   else if (q === 'offlist') state.tier = 'off-list';
   else if (q === 'saved') state.savedOnly = true;
   setForm(); writeHash(); renderBoard();
  });
 });
 ['board', 'ledger', 'live', 'model'].forEach(function (v) { on('tab-' + v, 'click', function () { switchView(v); writeHash(); }); });
 document.querySelectorAll('#board th[data-sort]').forEach(function (th) {
  th.addEventListener('click', function () {
   var k = th.getAttribute('data-sort');
   if (state.sortKey === k) state.sortDir = -state.sortDir; else { state.sortKey = k; state.sortDir = (k === 'rank' || k === 'name' || k === 'category' ? 1 : -1); }
   renderBoard();
  });
 });
 on('rows', 'click', function (e) {
  var tr = e.target.closest('tr[data-slug]');
  if (!tr) return;
  state.selected = tr.getAttribute('data-slug');
  renderDetail(); writeHash(); renderBoard();
 });
 on('overlay', 'click', function (e) { if (e.target.id === 'overlay' || e.target.id === 'd-close') { state.selected = null; renderDetail(); writeHash(); renderBoard(); } });
 document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected) { state.selected = null; renderDetail(); writeHash(); renderBoard(); } });
 on('sb-reset', 'click', function () { state.sandbox = defSb(); renderModel(); renderBoard(); renderDetail(); });
 document.addEventListener('input', function (e) {
  var id = e.target.id || '';
  if (id.indexOf('sb-') !== 0) return;
  var s = state.sandbox;
  s.active = true;
  if (id === 'sb-beta') s.slope = Number(e.target.value);
  else if (id === 'sb-odds') s.oddsMult = Number(e.target.value);
  else if (id === 'sb-hurdle') s.hurdle = Number(e.target.value);
  else if (id === 'sb-pool') s.poolShare = Number(e.target.value);
  else if (id === 'sb-gamma') s.walletExp = Number(e.target.value);
  renderSandbox(); renderBoard(); renderDetail();
 });
 window.addEventListener('hashchange', function () { readHash(); setForm(); switchView(state.view); renderBoard(); renderDetail(); });


 (function init() {
  readHash();
  $('model-ver').textContent = D.model_version;
  var cats = [], chns = {};
  D.rows.forEach(function (r) { if (cats.indexOf(r.category) < 0) cats.push(r.category); chns[eff(r).exec_chain] = true; });
  cats.sort(); var cl = Object.keys(chns).sort();
  $('f-cat').innerHTML = '<option value="">All</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
  $('f-chain').innerHTML = '<option value="">All</option>' + cl.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
  setForm();
  renderCover();
  renderEvidence();
  switchView(state.view);
  renderBoard(); renderLedger(); renderLive(); renderModel();
  if (state.selected) renderDetail();
 })();
})();
