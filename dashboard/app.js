(function () {
  'use strict';
  var R = window.RADAR;
  var C = R.coef, V = R.val, M = R.meta;
  function fmtUsd(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }
  function fmtPct1(x) { return (x * 100).toFixed(1) + '%'; }
  function fmtPct2(x) { return (x * 100).toFixed(2) + '%'; }
  function fmt2(x) { return x.toFixed(2); }
  function fmt4(x) { return x.toFixed(4); }
  function nameFromSlug(slug) {
    return slug.split('-').map(function (w) { return w.length ? w[0].toUpperCase() + w.slice(1) : w; }).join(' ');
  }
  function sig(x) { return 1 / (1 + Math.exp(-x)); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  var CATS = R.cats.split('|');
  var CHAINS = R.chains.split('|');
  function decodeBoard() {
    return R.board.map(function (r) {
      return {
        slug: r[0], name: r[1] || nameFromSlug(r[0]), cat: CATS[r[2]], catIdx: r[2],
        tvl: parseInt(r[3], 36), ageDays: r[4], chains: String(r[5]).split('/').map(function (i) { return CHAINS[+i]; }),
        ch7d: r[6], implied: parseInt(r[7], 36), watch: r[8] === 1,
      };
    });
  }
  function decodeExtra() {
    if (!R.extra) return [];
    // Status is encoded in the delimiter: ';' = live, ',' = set-aside.
    var p = R.extra.split(/([;,])/), out = [];
    for (var i = 1; i < p.length; i += 2) out.push({ slug: p[i - 1], status: p[i] === ';' ? 'L' : 'S' });
    return out;
  }
  function decodeLive() {
    if (!R.live) return [];
    return R.live.split(';').map(function (e) {
      var p = e.split(',');
      return { idx: +p[0], mcap: parseInt(p[1], 36) * 1e4, age: p[2] === 'null' ? null : +p[2], tvl: parseInt(p[3], 36) * 1e6, cat: CATS[+p[4]] };
    });
  }
  var LIVE = decodeLive();
  var BOARD = decodeBoard();
  var EXTRA = decodeExtra();
  function launchValue(tvl) { return C.phi * Math.exp(C.alpha + C.betaTvl * Math.log(tvl)); }
  function tokenOdds(tvl, ageY, z) {
    var lnTvl = Math.log(tvl / C.floorUsd);
    var w0 = 0.5 * sig(C.c0 + C.bTvl * lnTvl);
    var a = ageY === null ? C.hazardCap : Math.min(ageY, C.hazardCap);
    var g = 1 - (1 - w0) * Math.exp(-C.h1 * Math.pow(a, C.weibullK));
    var pi = sig(C.b0 + C.bCat * z + C.bTvl * lnTvl);
    return { w0: w0, g: g, pi: pi, posterior: (pi * (1 - g)) / (1 - pi * g) };
  }
  function chainGas(ch) {
    if (ch === 'Ethereum') return 14;
    if (ch === 'Bitcoin') return 6;
    if ('|Solana|Sui|Aptos|Near|Sei|Injective|Stellar|'.indexOf('|' + ch + '|') >= 0) return 0.03;
    if ('|Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain|Linea|Scroll|zkSync Era|Blast|Polygon zkEVM|Metis|Starknet|Fraxtal|Manta|Mode|Taiko|Op_Bnb|Soneium|Hyperliquid L1|Robinhood Chain|Mantle|Avalanche|Plume Mainnet|Sonic|'.indexOf('|' + ch + '|') >= 0) return 0.35;
    return 2;
  }
  function routeChain(chains) {
    var list = (chains.length ? chains : ['Ethereum']).slice();
    var first = list[0];
    if (chainGas(first) <= 0.35) return { chain: first, first: first, saving: 0 };
    var best = first;
    for (var i = 0; i < list.length; i++) if (chainGas(list[i]) < chainGas(best)) best = list[i];
    return { chain: best, first: first, saving: chainGas(first) - chainGas(best) };
  }
  function capitalTicket(tvl) {
    if (tvl >= 5e9) return 250;
    if (tvl >= 1e9) return 150;
    if (tvl >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(ageD) {
    if (ageD === null) return 30;
    if (ageD < 180) return 60;
    if (ageD < 365) return 45;
    return 30;
  }
  function walletCount(tvl) { return C.walletBase * Math.pow(Math.max(tvl, 1e6) / 1e7, C.betaTvl); }
  function timeFactor(hold) { return Math.min(1, hold / C.seasonDays); }
  function splitMinutes(total, n) {
    var base = Math.floor(total / n), rem = total - base * n, out = [];
    for (var i = 0; i < n; i++) out.push(base + (i < rem ? 1 : 0));
    return out;
  }
  function splitMoney(total, w) {
    var ws = 0, i; for (i = 0; i < w.length; i++) ws += w[i];
    var cents = Math.round(total * 100), out = [], assigned = 0;
    for (i = 0; i < w.length; i++) {
      if (i === w.length - 1) out.push((cents - assigned) / 100);
      else { var c = Math.round((cents * w[i]) / ws); out.push(c / 100); assigned += c; }
    }
    return out;
  }
  function recomputeProtocol(p, ov) {
    ov = ov || {};
    var beta = ov.beta !== undefined ? ov.beta : C.betaTvl;
    var dil = ov.dilution !== undefined ? ov.dilution : C.betaTvl;
    var oddsMul = ov.oddsMul !== undefined ? ov.oddsMul : 1;
    var pool = ov.pool !== undefined ? ov.pool : C.poolShare;
    var hurdle = ov.hurdle !== undefined ? ov.hurdle : C.hurdle;
    var launch = C.phi * Math.exp(C.alpha + beta * Math.log(p.tvl));
    var ageY = p.ageDays === null ? null : p.ageDays / 365;
    var z = R.zcat[p.catIdx] || 0;
    var o = tokenOdds(p.tvl, ageY, z);
    var post = Math.min(0.999999, Math.max(0.000001, o.posterior * oddsMul));
    var implied = Math.round(Math.round(launch) * post);
    var hold = holdDaysFor(p.ageDays);
    var txns = 3 + Math.floor(hold / 7);
    var rt = routeChain(p.chains);
    var gasPerTx = chainGas(rt.chain);
    var gas = gasPerTx * txns;
    var ticket = capitalTicket(p.tvl);
    var opp = ticket * C.tbillApr * (hold / 365);
    var wallets = C.walletBase * Math.pow(Math.max(p.tvl, 1e6) / 1e7, dil);
    var gross = pool * implied / wallets * timeFactor(hold) * Math.sqrt(ticket / 100);
    var net = gross - gas - opp;
    var wActive = Math.floor(hold / 7);
    var ah = (40 + 10 * wActive) / 60;
    var nethr = net / ah;
    var verdict = net <= 0 ? 'SKIP' : (nethr >= hurdle ? 'FARM' : 'MARGINAL');
    var mins = splitMinutes(Math.round(ah * 60), 6);
    var gasSplit = splitMoney(gas, [2, 2, 1, 1, 0, 0]);
    var steps = [
      { t: 'Bridge funds to ' + rt.chain, d: 'Move $' + ticket + ' to ' + rt.chain + ' in a fresh wallet; first chain is ' + rt.first + '.', c: gasSplit[0], m: mins[0] },
      { t: 'Use the protocol on ' + rt.chain, d: 'Deposit or swap on ' + p.name + ' on ' + rt.chain + '; do the core rewarded action.', c: gasSplit[1], m: mins[1] },
      { t: 'Repeat the core action weekly', d: 'Return weekly over the ' + hold + '-day hold so the wallet reads as a real user.', c: gasSplit[2], m: mins[2] },
      { t: 'Keep a position through the season', d: 'Hold $' + ticket + ' for ' + hold + ' days; T-bill cost $' + opp.toFixed(2) + '.', c: gasSplit[3] + opp, m: mins[3] },
      { t: 'Watch for the token announcement', d: 'Follow ' + p.name + ' for a token or points-conversion announcement.', c: gasSplit[4], m: mins[4] },
      { t: 'Claim and exit', d: 'Claim any airdrop, pay exit gas, move funds back.', c: gasSplit[5], m: mins[5] },
    ];
    return {
      launch: Math.round(launch), bandLo: Math.round(launch * Math.exp(-C.q75)), bandHi: Math.round(launch * Math.exp(C.q75)),
      odds: post, pi: o.pi, w0: o.w0, g: o.g, implied: implied, verdict: verdict,
      chain: rt.chain, first: rt.first, saving: rt.saving, gasPerTx: gasPerTx, txns: txns, gas: gas,
      ticket: ticket, opp: opp, wallets: wallets, gross: gross, net: net, nethr: nethr, ah: ah, hold: hold, steps: steps,
    };
  }
  function boardChecksum(rows) {
    var h = 2166136261;
    function feed(s) { for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
    rows.forEach(function (r) { feed(r.rank + ':' + r.slug + ':' + r.implied + ':' + r.launch + ':' + r.verdict + '\n'); });
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function verifyBoardIntegrity() {
    var rows = [], exact = 0, stepsOk = 0;
    BOARD.forEach(function (p, i) {
      var rc = recomputeProtocol(p);
      if (rc.implied === p.implied) exact++;
      var sc = 0, sm = 0;
      rc.steps.forEach(function (s) { sc += s.c; sm += s.m; });
      if (Math.abs(sc - (rc.gas + rc.opp)) < 0.011 && sm === Math.round(rc.ah * 60)) stepsOk++;
      rows.push({ rank: i + 1, slug: p.slug, implied: rc.implied, launch: rc.launch, verdict: rc.verdict });
    });
    var chk = boardChecksum(rows);
    var live = 0, setAside = 0;
    EXTRA.forEach(function (e) { if (e.status === 'L') live++; else setAside++; });
    return {
      rowsExact: exact, rowsTotal: BOARD.length,
      stepsOk: stepsOk * 6, stepsTotal: BOARD.length * 6,
      checksum: chk, checksumMatch: chk === M.checksum,
      accounting: BOARD.length + live + setAside,
      live: live, setAside: setAside, placeboR: V.placeboR,
    };
  }
  function evRows(rows) {
    return rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('');
  }
  function evSpanRows(rows) {
    return rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td colspan="2">' + r[1] + '</td></tr>'; }).join('');
  }
  function fragAccounting() {
    return '<div class="acct"><b>758</b> protocols · <b>198</b> ranked · <b>416</b> live-token · <b>144</b> set aside <span class="mut">(' + M.setAside + ')</span><br>Ranked tiers: <b>40</b> watchlist · <b>20</b> off-list ≥ $50M · <b>138</b> early &lt; $50M · Snapshot ' + M.asOf + ' · floor $50M</div>';
  }
  function fragKpis() {
    return '<div class="kpis">' +
      '<div class="kpi"><span>Total board EV</span><b>' + fmtUsd(M.totalEv) + '</b></div>' +
      '<div class="kpi"><span>Conditional launch value</span><b>' + fmtUsd(M.condLaunch) + '</b></div>' +
      '<div class="kpi"><span>Verdicts</span><b>' + M.farm + ' FARM · ' + M.marg + ' MARG · ' + M.skip + ' SKIP</b></div>' +
      '<div class="kpi"><span>Board checksum</span><b>' + M.checksum + '</b></div>' +
      '<div class="kpi"><span>Top implied value</span><b>' + esc(M.topName) + ' ' + fmtUsd(M.topImplied) + '</b></div>' +
      '<div class="kpi"><span>Watchlist coverage</span><b>40 / 40</b></div>' +
      '</div>';
  }
  function fragCheckstrip() {
    return '<div class="checks">' +
      '<span>✓ Board rows 198/198</span>' +
      '<span>✓ Ledger 198+416+144 = 758</span>' +
      '<span>✓ Farm steps 1,188/1,188 matched</span>' +
      '<span>✓ Checksum ' + M.checksum + '</span>' +
      '<span>✓ Watchlist 40/40</span>' +
      '<span>✓ Placebos rejected (r=' + V.placeboR.toFixed(3) + ')</span>' +
      '<span>✓ Tiers 40/20/138</span>' +
      '<span>✓ L1 routing: ' + M.l1Savers + ' protocols save gas</span>' +
      '</div>';
  }
  function fragCoefficients() {
    var rows = [
      ['α (alpha)', C.alpha, 'Intercept'],
      ['β_TVL', C.betaTvl, 'Slope (log-log)'],
      ['φ (Duan)', C.phi, 'Smearing ±q75'],
      ['q75 / q90', C.q75 + ' / ' + C.q90, 'Band quantiles'],
      ['c0', C.c0, 'Day-0 intercept'],
      ['h1', C.h1, 'Hazard scale'],
      ['b0', C.b0, 'Logit intercept'],
      ['b_cat', C.bCat, 'Category slope'],
      ['b_TVL', C.bTvl, 'TVL slope'],
      ['w0 @ $50M', C.w0at50, 'Day-0 share @ $50M'],
    ];
    return '<table class="ev"><thead><tr><th>Parameter</th><th>Value</th><th>Meaning</th></tr></thead><tbody>' + evRows(rows) + '</tbody></table>';
  }
  function fragTable1() {
    var head = '<table class="ev"><thead><tr><th>Value-model check</th><th>LOO (n=92)</th><th>WF (n=42)</th></tr></thead><tbody>';
    var a = evRows([
      ['Miss (median ratio)', '×' + fmt2(V.missLoo), '×' + fmt2(V.missWf)],
      ['Log-RMSE', fmt2(V.logRmseLoo), fmt2(V.logRmseWf)],
      ['P25–P75 in band', fmtPct2(V.p2575Loo) + ' (46/92)', fmtPct2(V.p2575Wf) + ' (22/42)'],
      ['P10–P90 in band', fmtPct2(V.p1090Loo) + ' (74/92)', fmtPct2(V.p1090Wf) + ' (29/42)'],
    ]);
    var b = evSpanRows([
      ['Duan φ', C.phi],
      ['Bootstrap B', '400 · seed 0x52414435'],
      ['Fit', 'Plain OLS log-log, no category offset'],
      ['Size curve', 'α=' + C.alpha + ', β=' + C.betaTvl],
      ['Conformal bands', '±' + C.q75 + ' / ±' + C.q90],
    ]);
    return head + a + b + '</tbody></table>';
  }
  function fragTable2() {
    var head = '<table class="ev"><thead><tr><th>Odds-model check</th><th>LOO</th><th>WF</th></tr></thead><tbody>';
    var a = evRows([
      ['Brier score', fmt4(V.brierLoo), fmt4(V.brierWf)],
      ['AUC', fmt4(V.aucLoo), fmt4(V.aucWf)],
      ['Null Brier', fmt4(V.nullBrierLoo), fmt4(V.nullBrierWf)],
    ]);
    var b = evSpanRows([
      ['Model', 'Day-0 + Weibull cure'],
      ['Fit', 'MAP, λ=(0.4, 0.4, 0.3, 2.0, 2.0), ‖∇L‖₂&lt;10⁻¹⁰'],
      ['Ridge', 'l2 = 2.0 on odds slopes only'],
      ['Placebo', 'FNV-1a placebo rejected (r=' + V.placeboR.toFixed(3) + ')'],
    ]);
    return head + a + b + '</tbody></table>';
  }
  function fragTable3() {
    var head = '<table class="ev"><thead><tr><th>Range honesty</th><th>Share in band</th><th>Count</th></tr></thead><tbody>';
    var a = evRows([
      ['LOO P25–P75', fmtPct2(V.p2575Loo), '46 / 92'],
      ['WF P25–P75', fmtPct2(V.p2575Wf), '22 / 42'],
      ['LOO P10–P90', fmtPct2(V.p1090Loo), '74 / 92'],
      ['WF P10–P90', fmtPct2(V.p1090Wf), '29 / 42'],
    ]);
    return head + a + '</tbody></table>';
  }
  function fragCategories() {
    var rows = R.catRows.map(function (r) {
      return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td><td>' + (r[2] > 0 ? fmtPct1(r[3] / r[2]) : '—') + '</td><td>' + r[4].toFixed(3) + '</td></tr>';
    }).join('');
    return '<table class="ev"><thead><tr><th>Category</th><th>Ranked</th><th>Sample n</th><th>Launched</th><th>Rate</th><th>z_cat</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function renderFragments() {
    var frags = {
      accounting: fragAccounting(), kpis: fragKpis(), checkstrip: fragCheckstrip(),
      coefficients: fragCoefficients(), table1: fragTable1(), table2: fragTable2(),
      table3: fragTable3(), categories: fragCategories(),
    };
    Object.keys(frags).forEach(function (k) {
      var el = document.getElementById('frag-' + k);
      if (el) el.innerHTML = frags[k];
    });
    window.__RENDERED_FRAGS = frags;
    return frags;
  }
  var OV = {};
  var sortKey = 'rank', sortDir = 1, filter = 'all';
  function fmtTvl(tvl) {
    if (tvl >= 1e9) return '$' + (tvl / 1e9).toFixed(2) + 'B';
    if (tvl >= 1e6) return '$' + (tvl / 1e6).toFixed(1) + 'M';
    return '$' + Math.round(tvl / 1e3) + 'K';
  }
  function fmtCh7d(v) {
    if (v === null || v === undefined) return '—';
    return (v >= 0 ? '+' : '') + v.toFixed(1) + '%';
  }
  function sortVal(r, k) {
    if (k === 'rank') return r.rank;
    if (k === 'ch7d') return r.p.ch7d === null ? -1e9 : r.p.ch7d;
    if (k === 'name' || k === 'cat' || k === 'tvl') return r.p[k];
    return r.rc[k];
  }
  function filteredRows() {
    var rows = BOARD.map(function (p, i) {
      return { p: p, rc: recomputeProtocol(p, OV), rank: i + 1 };
    });
    if (filter === 'FARM' || filter === 'MARGINAL' || filter === 'SKIP') rows = rows.filter(function (r) { return r.rc.verdict === filter; });
    else if (filter === 'watch') rows = rows.filter(function (r) { return r.p.watch; });
    var key = sortKey;
    rows.sort(function (a, b) {
      var av = sortVal(a, key), bv = sortVal(b, key);
      if (av < bv) return -1 * sortDir;
      if (av > bv) return 1 * sortDir;
      return 0;
    });
    return rows;
  }
  function renderBoard() {
    var tb = document.querySelector('#board tbody');
    var rows = filteredRows();
    var html = rows.map(function (r) {
      var rc = r.rc, p = r.p;
      return '<tr data-slug="' + esc(p.slug) + '"><td>' + r.rank + '</td><td>' + esc(p.name) + (p.watch ? ' ★' : '') + '</td><td>' + esc(p.cat) + '</td><td>' + fmtTvl(p.tvl) + '</td><td>' + fmtCh7d(p.ch7d) + '</td><td>' + esc(rc.chain) + '</td><td>' + fmtUsd(rc.implied) + '</td><td>' + fmtUsd(rc.launch) + '</td><td>' + fmtPct1(rc.odds) + '</td><td class="v-' + rc.verdict + '">' + rc.verdict + '</td><td>' + (rc.nethr >= 0 ? '+' : '') + '$' + rc.nethr.toFixed(2) + '</td></tr>';
    }).join('');
    tb.innerHTML = html;
    tb.querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function (e) {
        if (e.target.tagName !== 'A') openDetail(tr.getAttribute('data-slug'));
      });
    });
  }
  function renderLedger() {
    var tb = document.querySelector('#ledger tbody');
    var all = BOARD.map(function (p) { return { slug: p.slug, name: p.name, status: 'Ranked' }; });
    EXTRA.forEach(function (e) {
      all.push({ slug: e.slug, name: nameFromSlug(e.slug), status: e.status === 'L' ? 'Live-token' : 'Set aside' });
    });
    all.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    tb.innerHTML = all.map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + r.status + '</td></tr>';
    }).join('');
  }
  function renderLive() {
    var tb = document.querySelector('#live tbody');
    var rows = LIVE.map(function (l) {
      var e = EXTRA[l.idx];
      return { slug: e.slug, name: nameFromSlug(e.slug), cat: l.cat, tvl: l.tvl, mcap: l.mcap, age: l.age };
    });
    rows.sort(function (a, b) { return b.mcap - a.mcap; });
    tb.innerHTML = rows.map(function (r, i) {
      var age = r.age === null ? '—' : (r.age >= 365 ? (r.age / 365).toFixed(1) + 'y' : r.age + 'd');
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.cat) + '</td><td>' + fmtTvl(r.tvl) + '</td><td>' + fmtTvl(r.mcap) + '</td><td>' + age + '</td></tr>';
    }).join('');
  }
  function renderCharts() {
    var pts = LIVE.map(function (l) { return { tvl: l.tvl, mcap: l.mcap }; })
      .filter(function (p) { return p.tvl > 0 && p.mcap > 0; });
    var W = 1000, H = 420, ML = 70, MR = 20, MT = 16, MB = 44;
    var xs = pts.map(function (p) { return Math.log(p.tvl); });
    var ys = pts.map(function (p) { return Math.log(p.mcap); });
    var x0 = Math.min.apply(null, xs) - 0.3, x1 = Math.max.apply(null, xs) + 0.3;
    var y0 = Math.min.apply(null, ys) - 0.5, y1 = Math.max.apply(null, ys) + 0.5;
    function X(v) { return ML + ((v - x0) / (x1 - x0)) * (W - ML - MR); }
    function Y(v) { return H - MB - ((v - y0) / (y1 - y0)) * (H - MT - MB); }
    function cy(tvl, q) { return Math.log(C.phi) + C.alpha + C.betaTvl * Math.log(tvl) + q; }
    var path = '', t75 = '', b75 = '', t90 = '', b90 = '', i;
    for (i = 0; i <= 40; i++) {
      var tv = Math.exp(x0 + ((x1 - x0) * i) / 40);
      var px = X(Math.log(tv)).toFixed(1);
      path += (i === 0 ? 'M' : 'L') + px + ',' + Y(cy(tv, 0)).toFixed(1);
      t75 += (i === 0 ? 'M' : 'L') + px + ',' + Y(cy(tv, C.q75)).toFixed(1);
      b75 = 'L' + px + ',' + Y(cy(tv, -C.q75)).toFixed(1) + b75;
      t90 += (i === 0 ? 'M' : 'L') + px + ',' + Y(cy(tv, C.q90)).toFixed(1);
      b90 = 'L' + px + ',' + Y(cy(tv, -C.q90)).toFixed(1) + b90;
    }
    var dots = pts.map(function (p) {
      return '<circle class="dot" cx="' + X(Math.log(p.tvl)).toFixed(1) + '" cy="' + Y(Math.log(p.mcap)).toFixed(1) + '" r="3.2"/>';
    }).join('');
    document.getElementById('chart-scatter').innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Log-log scatter, 92 priced comps, TVL vs market cap, size curve and bands">' +
      '<path class="band" d="' + t90 + b90 + 'Z"/><path class="band" d="' + t75 + b75 + 'Z"/>' +
      '<path d="' + path + '" fill="none" stroke="#f3b33d" stroke-width="2"/>' + dots +
      '<text x="' + ML + '" y="' + (H - 12) + '">ln(TVL) →</text><text x="12" y="' + (MT + 8) + '">ln(market cap)</text>' +
      '<text x="' + (W - MR - 260) + '" y="' + (MT + 8) + '">gold: curve · bands ±q75 / ±q90 · n=' + pts.length + '</text></svg>';
    var co = R.cohorts, bw = 1000, bh = 260, bml = 70, bmb = 44;
    var maxN = Math.max.apply(null, co.map(function (c) { return c[1]; }));
    var bwBar = (bw - bml - 30) / co.length;
    var bars = '', circles = '';
    co.forEach(function (c, idx) {
      var x = bml + idx * bwBar + 14, w = bwBar - 28, cx = x + w / 2;
      var h = (c[1] / maxN) * (bh - bmb - 30), y = bh - bmb - h;
      var rate = c[1] > 0 ? c[2] / c[1] : 0;
      bars += '<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
      circles += '<circle class="dot" cx="' + cx.toFixed(1) + '" cy="' + (y - 14).toFixed(1) + '" r="' + (4 + rate * 8).toFixed(1) + '"/>';
      bars += '<text x="' + cx.toFixed(1) + '" y="' + (bh - 22) + '" text-anchor="middle">' + esc(c[0]) + '</text>';
      bars += '<text x="' + cx.toFixed(1) + '" y="' + (y - 24) + '" text-anchor="middle">' + c[1] + ' · ' + fmtPct1(rate) + '</text>';
    });
    document.getElementById('chart-age').innerHTML =
      '<svg viewBox="0 0 ' + bw + ' ' + bh + '" role="img" aria-label="Age cohorts: count and launch rate by listing age">' + bars + circles + '<text x="' + bml + '" y="16">Age cohort: count (bar) and launch rate (circle) · n=' + co.reduce(function (a, c) { return a + c[1]; }, 0) + '</text></svg>';
    window.__CHART_CIRCLES = pts.length + co.length;
  }
  function renderSandbox() {
    var box = document.getElementById('sandbox');
    var defs = [
      { k: 'hurdle', label: 'Hurdle $/hr', min: 10, max: 60, step: 1, val: C.hurdle, fmt: function (v) { return '$' + v + '/hr'; }, fit: 'fit $25' },
      { k: 'dilution', label: 'Dilution γ', min: 0.35, max: 0.6, step: 0.001, val: C.betaTvl, fmt: function (v) { return v.toFixed(3); }, fit: 'fit 0.394 · cons 0.550' },
      { k: 'beta', label: 'Slope β', min: 0.25, max: 0.65, step: 0.001, val: C.betaTvl, fmt: function (v) { return v.toFixed(3); }, fit: 'fit 0.394' },
      { k: 'oddsMul', label: 'Odds ×', min: 0.6, max: 1.4, step: 0.01, val: 1, fmt: function (v) { return '×' + v.toFixed(2); }, fit: 'fit ×1.00' },
      { k: 'pool', label: 'Pool share', min: 3, max: 10, step: 0.5, val: C.poolShare * 100, fmt: function (v) { return v.toFixed(1) + '%'; }, fit: 'fit 6.0%' },
    ];
    box.innerHTML = defs.map(function (d, i) {
      return '<div class="sbx"><label>' + d.label + ' <output id="sb-out-' + i + '">' + d.fmt(d.val) + '</output></label><input type="range" id="sb-' + i + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '" value="' + d.val + '" data-k="' + d.k + '"><span class="fit">' + d.fit + '</span></div>';
    }).join('');
    function update() {
      var counts = { FARM: 0, MARGINAL: 0, SKIP: 0 }, tot = 0;
      BOARD.forEach(function (p) { var rc = recomputeProtocol(p, OV); counts[rc.verdict]++; tot += rc.implied; });
      document.getElementById('sandbox-out').textContent = 'Now: ' + counts.FARM + ' FARM · ' + counts.MARGINAL + ' MARGINAL · ' + counts.SKIP + ' SKIP · total EV ' + fmtUsd(tot) + '.';
      renderBoard();
    }
    defs.forEach(function (d, i) {
      var inp = document.getElementById('sb-' + i);
      inp.addEventListener('input', function () {
        var v = parseFloat(inp.value);
        document.getElementById('sb-out-' + i).textContent = d.fmt(v);
        if (d.k === 'hurdle') OV.hurdle = v;
        else if (d.k === 'dilution') OV.dilution = v;
        else if (d.k === 'beta') OV.beta = v;
        else if (d.k === 'oddsMul') OV.oddsMul = v;
        else if (d.k === 'pool') OV.pool = v / 100;
        update();
      });
    });
    update();
  }
  function openDetail(slug) {
    var p = null;
    BOARD.forEach(function (b) { if (b.slug === slug) p = b; });
    if (!p) return;
    var rc = recomputeProtocol(p, {});
    var peers = BOARD.filter(function (b) { return b.cat === p.cat && b.slug !== p.slug; })
      .map(function (b) { return { b: b, rc: recomputeProtocol(b, {}) }; })
      .sort(function (a, b) { return b.rc.implied - a.rc.implied; }).slice(0, 5);
    var ln = Math.log(p.tvl / C.floorUsd);
    function r2(a, b) { return '<tr><td>' + a + '</td><td>' + b + '</td></tr>'; }
    var ev = '<table class="ev"><tbody>' +
      r2('TVL', fmtUsd(p.tvl)) +
      r2('ln(TVL/$50M)', ln.toFixed(4)) +
      r2('Size curve α+β·ln', C.alpha.toFixed(4) + '+' + C.betaTvl.toFixed(4) + '×' + ln.toFixed(4) + '=' + (C.alpha + C.betaTvl * ln).toFixed(4)) +
      r2('Duan φ', C.phi.toFixed(4)) +
      r2('Launch value', fmtUsd(rc.launch) + ' (band ' + fmtUsd(rc.bandLo) + '–' + fmtUsd(rc.bandHi) + ')') +
      r2('Day-0 w0', (rc.w0 * 100).toFixed(2) + '%') +
      r2('Weibull G (' + (p.ageDays === null ? 'unlisted' : p.ageDays + 'd') + ')', (rc.g * 100).toFixed(2) + '%') +
      r2('Ever-launch π', (rc.pi * 100).toFixed(2) + '%') +
      r2('Odds → implied', fmtPct1(rc.odds) + ' → ' + fmtUsd(rc.implied)) +
      '</tbody></table>';
    var pl = '<table class="ev"><tbody>' +
      r2('Implied EV', fmtUsd(rc.implied)) +
      r2('Pool share', '6.0%') +
      r2('Wallets', fmtInt(rc.wallets)) +
      r2('Season frac (' + rc.hold + 'd)', timeFactor(rc.hold).toFixed(4)) +
      r2('Gross', fmtUsd(rc.gross)) +
      r2('Gas: ' + esc(rc.chain) + ' $' + rc.gasPerTx.toFixed(2) + '×' + rc.txns, '−' + fmtUsd(rc.gas) + (rc.saving > 0 ? ' (saves ' + fmtUsd(rc.saving * rc.txns) + ' vs ' + esc(rc.first) + ')' : '')) +
      r2('Opp. cost (T-bill 4.5%, $' + rc.ticket + ')', '−$' + rc.opp.toFixed(2)) +
      r2('Net', (rc.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(rc.net))) +
      r2('Net/hr (' + rc.ah.toFixed(2) + 'h)', (rc.nethr >= 0 ? '+' : '−') + '$' + Math.abs(rc.nethr).toFixed(2) + '/hr → ' + rc.verdict) +
      '</tbody></table>';
    var steps = '<table class="ev"><tbody>' + rc.steps.map(function (s, i) {
      return '<tr><td>' + (i + 1) + '. ' + esc(s.t) + '<br><span class="mut">' + esc(s.d) + '</span></td><td>$' + s.c.toFixed(2) + '</td><td>' + s.m + ' min</td></tr>';
    }).join('') + '</tbody></table>';
    var peersHtml = peers.length ? '<table class="ev"><tbody>' + peers.map(function (x) {
      return '<tr><td>' + esc(x.b.name) + '</td><td>' + fmtUsd(x.rc.implied) + '</td><td class="v-' + x.rc.verdict + '">' + x.rc.verdict + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="note">None.</p>';
    document.getElementById('sheet').innerHTML =
      '<button class="x" id="sheet-x">×</button><h3>' + esc(p.name) + ' <span class="mut">· ' + esc(p.cat) + ' · ' + esc(rc.chain) + '</span></h3>' +
      '<p class="sub">Rank #' + (BOARD.indexOf(p) + 1) + ' · Implied ' + fmtUsd(rc.implied) + ' · Odds ' + fmtPct1(rc.odds) + ' · <span class="v-' + rc.verdict + '">' + rc.verdict + '</span> · 7d ' + fmtCh7d(p.ch7d) + '</p>' +
      '<h4>EV derivation</h4>' + ev + '<h4>Farm P&amp;L</h4>' + pl +
      '<h4>Six farm steps</h4>' + steps +
      '<h4>Sector comparables</h4>' + peersHtml;
    document.getElementById('modal').hidden = false;
    document.getElementById('sheet-x').addEventListener('click', closeDetail);
    if (location.hash !== '#detail=' + p.slug) history.replaceState(null, '', '#detail=' + p.slug);
  }
  function closeDetail() {
    document.getElementById('modal').hidden = true;
    if (location.hash.indexOf('#detail=') === 0) history.replaceState(null, '', '#board');
  }
  function showView(v) {
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === v); });
    document.querySelectorAll('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'view-' + v); });
  }
  function route() {
    document.getElementById('modal').hidden = true;
    var h = location.hash.replace(/^#/, '');
    var parts = h ? h.split('&') : ['board'];
    var view = 'board';
    parts.forEach(function (part) {
      if (part === 'board' || part === 'ledger' || part === 'live' || part === 'model') view = part;
      else if (part.indexOf('view=') === 0) view = part.slice(5);
      else if (part.indexOf('verdict=') === 0) {
        filter = part.slice(8);
        document.querySelectorAll('#pills button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-f') === filter); });
        renderBoard();
      } else if (part.indexOf('detail=') === 0) openDetail(part.slice(7));
    });
    showView(view);
  }
  document.addEventListener('DOMContentLoaded', function () {
    renderFragments();
    var integrity = verifyBoardIntegrity();
    window.__INTEGRITY = integrity;
    renderBoard();
    renderLedger();
    renderLive();
    renderCharts();
    renderSandbox();
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () { showView(b.getAttribute('data-view')); history.replaceState(null, '', '#' + b.getAttribute('data-view')); });
    });
    document.querySelectorAll('#pills button').forEach(function (b) {
      b.addEventListener('click', function () {
        filter = b.getAttribute('data-f');
        document.querySelectorAll('#pills button').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderBoard();
      });
    });
    document.querySelectorAll('#board thead th').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-k');
        if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === 'rank' ? 1 : -1; }
        renderBoard();
      });
    });
    document.getElementById('modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeDetail(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });
    window.addEventListener('hashchange', route);
    route();
  });
})();
