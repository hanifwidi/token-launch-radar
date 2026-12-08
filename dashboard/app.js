// Token Radar dashboard: one static page, no network, no framework.
//
// The model, as the page states it (modelVersion 'radar-peer-1'):
//   peerMultiple(category) = median(mcap_usd / tvl_usd) over the live-token protocols of that
//   category in this snapshot (at least 3 peers), clamped to [0.05, 1.00]; thin categories fall
//   back to the global median. base = tvl_usd x peerMultiple. growthMultiplier =
//   1 + clamp(change_7d, -60, 120) / 100 x 0.5. maturityMultiplier =
//   0.6 + min(age_days, 1095) / 1095 x 0.4. breadthMultiplier =
//   1 + min(chains - 1, 10) x 0.01. implied_value_usd =
//   max(1, round(base x growthMultiplier x maturityMultiplier x breadthMultiplier)).
//
// The page renders window.RADAR (written by main.ts from the same snapshot), sorts and filters
// the board, opens a detail view for every protocol, and runs a model sandbox that re-ranks the
// board live from the stored model parts. Farm plans are generated here, in the page, from the
// protocol's own record (category, chains, TVL, age) — the same rules lib/model.ts uses for
// board.json — so the plan a reader sees is the plan the board carries.
//
// Deep links, for screenshots and sharing: #detail=<slug> opens a protocol,
// #view=live|model switches the view, #cat / #chain / #q / #min / #watch=1 set the filters.

(function () {
  'use strict';

  var D = window.RADAR;
  if (!D || !D.rows) {
    document.getElementById('rows').innerHTML = '<tr><td colspan="9">No radar data: data.js did not load.</td></tr>';
    return;
  }

  var MODEL = D.model;
  var WATCH = {};
  D.rows.forEach(function (r) { if (r.watchlist) WATCH[r.slug] = true; });

  // ---------------------------------------------------------------- formatting
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function money(n) {
    if (n == null || !isFinite(n)) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n == null || !isFinite(n)) return '—';
    var s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
    return '<span class="' + (n > 0 ? 'pos' : n < 0 ? 'neg' : '') + '">' + s + '</span>';
  }
  function mult(n) { return '×' + n.toFixed(2); }
  // mult3: three decimals, for the places a reader verifies by hand — the worked
  // example and the detail breakdown. At two decimals the displayed arithmetic
  // does not close ($2.75B × 0.21 = $578M, not the $589M base); at three it does.
  function mult3(n) { return '×' + n.toFixed(3); }
  function ageText(days) {
    if (days == null) return 'unknown';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }

  // ---------------------------------------------------------------- state
  var state = {
    view: 'board', q: '', category: '', chain: '', min: 0, watch: false,
    sortKey: 'implied_value_usd', sortDir: -1, selected: null,
    sandbox: { growth: MODEL.growth_weight, maturity: MODEL.maturity_range, peerCap: MODEL.peer_cap, active: false },
  };

  // safeDecode: decodeURIComponent throws URIError on a malformed % sequence,
  // which used to kill the whole boot (a fresh load of #q=% rendered nothing).
  // A bad link now falls back to the raw text instead of blanking the page.
  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }
  function readHash() {
    // The hash is the whole filter state: reset it, then apply what the hash carries,
    // so a back-button step to a bare URL really clears the filters and the detail view.
    state.selected = null; state.view = 'board';
    state.q = ''; state.category = ''; state.chain = ''; state.min = 0; state.watch = false;
    var h = window.location.hash.replace(/^#/, '');
    var parts = h ? h.split('&') : [];
    parts.forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = safeDecode(kv.slice(0, i));
      var v = safeDecode(kv.slice(i + 1));
      if (k === 'detail') state.selected = v;
      else if (k === 'view' && (v === 'board' || v === 'live' || v === 'model')) state.view = v;
      else if (k === 'cat') state.category = v;
      else if (k === 'chain') state.chain = v;
      else if (k === 'q') state.q = v;
      else if (k === 'min') state.min = Number(v) || 0;
      else if (k === 'watch') state.watch = v === '1';
    });
  }
  function writeHash() {
    var out = [];
    if (state.view !== 'board') out.push('view=' + state.view);
    if (state.category) out.push('cat=' + encodeURIComponent(state.category));
    if (state.chain) out.push('chain=' + encodeURIComponent(state.chain));
    if (state.q) out.push('q=' + encodeURIComponent(state.q));
    if (state.min) out.push('min=' + state.min);
    if (state.watch) out.push('watch=1');
    if (state.selected) out.push('detail=' + encodeURIComponent(state.selected));
    history.replaceState(null, '', out.length ? '#' + out.join('&') : window.location.pathname + window.location.search);
  }

  // ---------------------------------------------------------------- the model, re-run in the page
  // recomputeImplied: the sandbox's copy of impliedValue — same formula, new constants.
  function recomputeImplied(row, sb) {
    var peer = Math.min(row.peer_multiple, sb.peerCap);
    var base = row.tvl_usd * peer;
    var growthMult = 1 + (row.growth_pct / 100) * sb.growth;
    var age = row.age_days == null ? MODEL.unknown_age_days : row.age_days;
    var maturityMult = (1 - sb.maturity) + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * sb.maturity;
    return Math.max(1, Math.round(base * growthMult * maturityMult * row.breadth_multiplier));
  }
  function shownValue(row) {
    return state.sandbox.active ? recomputeImplied(row, state.sandbox) : row.implied_value_usd;
  }

  // ---------------------------------------------------------------- farm plans, generated in the page
  // farmSteps: the same rules lib/model.ts uses for board.json — category action, chain gas,
  // capital from TVL, hold days from age. Every step names its cost and its time.
  // displayChain: DefiLlama's snapshot still calls BNB Chain "Binance", which reads
  // as the exchange in a farm step ("claim on Binance"). The data keeps the
  // snapshot's name; only the text a reader sees uses the chain's current name.
  // "Binance" is the only exchange-like first chain on this board (9 rows).
  function displayChain(chain) {
    return chain === 'Binance' ? 'BNB Chain' : chain;
  }
  function gasFor(chain) {
    if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas on Ethereum mainnet';
    if (/^Solana$/i.test(chain)) return 'under $0.05 of fees on Solana';
    if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) return 'under $1 of gas on a low-fee chain';
    return 'about $1 to $3 of gas';
  }
  // weeklyGasFor: the same fee buckets as gasFor, priced per week. A flat "$2 a week"
  // was wrong in both directions — about $8–20 on Ethereum mainnet, under $0.05 on
  // Solana — so the weekly step names its chain's own cost instead. Same rules as
  // lib/model.ts, so the plan the page shows is the plan board.json carries.
  function weeklyGasFor(chain) {
    if (/^Ethereum$/i.test(chain)) return 'about $8 to $20 of gas a week on Ethereum mainnet';
    if (/^Solana$/i.test(chain)) return 'under $0.05 of fees a week on Solana';
    if (/^(Base|Arbitrum|Optimism|Polygon|Unichain|World Chain|Ink|Abstract|Berachain|Monad|Plasma|BNB Chain)$/i.test(chain)) return 'under $1 of gas a week on a low-fee chain';
    return 'about $1 to $3 of gas a week';
  }
  function capitalFor(tvl) {
    if (tvl >= 5e9) return 250;
    if (tvl >= 1e9) return 150;
    if (tvl >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age == null) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(row, capital, chain) {
    var c = (row.category || '').toLowerCase();
    var name = row.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return chain === 'Bitcoin' ? 'Supply $' + capital + ' worth of BTC to ' + name + ' on ' + chain + ' and keep the position open, so the borrow side is not the only side you touch.' : 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open, so the borrow side is not the only side you touch.';
    // Five more categories the generic fallback used to cover (24 rows): each gets
    // its own action, from the category's own meaning. The aggregator branch sits
    // before the dex/yield branch because "yield aggregator" contains "yield".
    // Same strings as lib/model.ts, so the plan the page shows is the plan board.json carries.
    if (c.indexOf('aggregator') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' vault on ' + chain + ' and keep the position open.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' on ' + chain + ' and open one small basis position, then hold it through one funding cycle.';
    if (c.indexOf('liquidity manager') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' vault on ' + chain + ' and keep the position open.';
    if (c.indexOf('payment') >= 0) return 'Open a $' + capital + ' payment channel through ' + name + ' on ' + chain + ' and keep it open.';
    if (c.indexOf('anchor') >= 0) return 'Deposit $' + capital + ' worth of BTC into ' + name + ' on ' + chain + ' and keep the position open.';
    // Round 5: three more categories whose rows sit in the top 50 (Chain #14/#34,
    // CeDeFi #30, Governance Incentives #49). 'chain' is matched exactly: "onchain
    // capital allocator" contains "chain" as a substring and is already handled above.
    if (c === 'chain') return 'Bridge $' + capital + ' of USDC onto ' + chain + (chain === name ? '' : ' for ' + name) + ' and keep the funds on the chain instead of bridging straight back.';
    if (c.indexOf('cedefi') >= 0) return 'Deposit $' + capital + ' of USDC with ' + name + ' on ' + chain + ' and keep the deposit earning.';
    if (c.indexOf('governance') >= 0) return 'Stake $' + capital + ' of USDC through ' + name + ' on ' + chain + ' and keep the stake through the next governance vote.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + '\'s main pool on ' + chain + ' and keep the position open through the next fee cycle.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds inside its app instead of bridging straight back.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of the chain\'s staking asset through ' + name + ' on ' + chain + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade, then close it in profit or at a small loss.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + ', then settle it instead of leaving it open.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares until the next allocation round.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it through one full week.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of the protocol\'s yield-bearing asset on ' + chain + ' and hold it while its yield accrues.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active through its term.';
    if (c.indexOf('privacy') >= 0) return 'Run $' + capital + ' through one private transfer on ' + name + ' and keep the receipt for the next step.';
    if (c.indexOf('launchpad') >= 0 || c.indexOf('token locker') >= 0) return 'Lock $' + capital + ' of an asset in ' + name + ' on ' + chain + ' and keep the lock through its first unlock.';
    if (chain === 'Bitcoin') return 'Deposit $' + capital + ' worth of BTC into ' + name + ' on ' + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function agePhrase(age) {
    if (age == null) return 'an unknown time';
    if (age < 30) return age + ' days';
    if (age < 365) return 'about ' + Math.round(age / 30) + ' months';
    return 'about ' + (age / 365).toFixed(1) + ' years';
  }
  function weeklyActionFor(row, chain) {
    var c = (row.category || '').toLowerCase();
    var name = row.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Each week, repay a small part of the borrow and re-supply the same amount on ' + chain + ', so the position stays active.';
    // Same five branches as actionFor, in the same order: the weekly step must stay
    // the same action the setup step opened. Same strings as lib/model.ts.
    if (c.indexOf('aggregator') >= 0) return 'Each week, check the vault\'s yield on ' + chain + ' and keep the position while it accrues.';
    if (c.indexOf('basis') >= 0) return 'Each week, check the funding on the basis position on ' + chain + ' and keep the margin posted.';
    if (c.indexOf('liquidity manager') >= 0) return 'Each week, check the vault\'s range on ' + chain + ' and keep the position through the rebalance.';
    if (c.indexOf('payment') >= 0) return 'Each week, route one small payment through the channel and keep it open.';
    if (c.indexOf('anchor') >= 0) return 'Each week, check the BTC backing of the position on ' + chain + ' and keep it open.';
    // Round 5: same three branches as actionFor, in the same order.
    if (c === 'chain') return 'Each week, make one transaction on ' + chain + ' and keep the funds there.';
    if (c.indexOf('cedefi') >= 0) return 'Each week, check the yield on the deposit on ' + chain + ' and keep it earning.';
    if (c.indexOf('governance') >= 0) return 'Each week, vote on the open proposals on ' + chain + ' and keep the stake through the round.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Each week, swap a small amount through the pool on ' + chain + ' and add the fees back to the position.';
    if (c.indexOf('bridge') >= 0) return 'Each week, bridge a small amount to ' + chain + ' and use it inside the app instead of bridging straight back.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Each week, check the staking rewards on ' + chain + ' and restake them instead of withdrawing.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Each week, open and close one small hedged trade on ' + chain + ' and keep the margin posted.';
    if (c.indexOf('prediction') >= 0) return 'Each week, settle one market position on ' + chain + ' instead of leaving it open.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Each week, check the vault\'s allocation on ' + chain + ' and keep the shares through the round.';
    if (c.indexOf('stable') >= 0) return 'Each week, move a small amount of the stable asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('rwa') >= 0) return 'Each week, check the yield that accrued on ' + chain + ' and keep the asset while it accrues.';
    if (c.indexOf('insurance') >= 0) return 'Each week, confirm the cover stays active on ' + chain + ' and keep the policy through its term.';
    if (c.indexOf('privacy') >= 0) return 'Each week, run one small private transfer on ' + chain + ' and keep the receipt.';
    if (c.indexOf('launchpad') >= 0 || c.indexOf('token locker') >= 0) return 'Each week, check the lock on ' + chain + ' and keep it through its first unlock.';
    return 'Make one qualifying action each week on ' + chain + ', such as a deposit, a borrow, a swap or a vote, and keep the receipts.';
  }
  function farmSteps(row) {
    var chain = row.chains.length ? displayChain(row.chains[0]) : 'its main chain';
    var capital = capitalFor(row.tvl_usd);
    var hold = holdDaysFor(row.age_days);
    var gas = gasFor(chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.', cost: 'nothing to create, and ' + gas + ' for the first transaction', time: '5 minutes' },
      { text: actionFor(row, capital, chain), cost: '$' + capital + ' of capital plus ' + gas, time: '15 minutes to set up' },
      { text: weeklyActionFor(row, chain), cost: weeklyGasFor(chain), time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot of the protocol, tracked for ' + agePhrase(row.age_days) + ' with no token.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'Before you withdraw, open the protocol\'s own points or rewards page and claim on ' + chain + ' only from the link it publishes, then unwind the position and withdraw the $' + capital + ' back to the same wallet, never from a link in a message.', cost: 'no fee to check, and ' + gas + ' to withdraw', time: '15 minutes' },
      { text: 'Write the wallet, the chain (' + chain + '), the dates and every transaction in a farm log so you can repeat the position or unwind it cleanly.', cost: 'nothing but the log', time: '5 minutes' },
    ];
  }

  // ---------------------------------------------------------------- rendering
  var $ = function (id) { return document.getElementById(id); };
  var rowsEl = $('rows'), countEl = $('count');

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var list = D.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (shownValue(r) < state.min) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sortKey, dir = state.sortDir;
    list.sort(function (a, b) {
      var av = key === 'implied_value_usd' ? shownValue(a) : key === 'chains' ? (a.chains[0] || '') : a[key];
      var bv = key === 'implied_value_usd' ? shownValue(b) : key === 'chains' ? (b.chains[0] || '') : b[key];
      if (av == null && bv == null) return a.slug < b.slug ? -1 : 1;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string') return dir * (av < bv ? -1 : av > bv ? 1 : (a.slug < b.slug ? -1 : 1));
      return dir * (av - bv) || (a.slug < b.slug ? -1 : 1);
    });
    return list;
  }

  function renderBoard() {
    var list = filteredRows();
    var total = list.reduce(function (s, r) { return s + shownValue(r); }, 0);
    var watchN = D.rows.filter(function (r) { return r.watchlist; }).length;
    // Name the active filters in the count line, so a filtered view states what is on:
    // "filtered by Category: Lending" reads at a glance, a bare row count does not.
    var active = [];
    if (state.category) active.push('Category: ' + state.category);
    if (state.chain) active.push('Chain: ' + displayChain(state.chain));
    if (state.q) active.push('Search: "' + state.q + '"');
    if (state.min) active.push('Implied value ≥ ' + money(state.min));
    if (state.watch) active.push('Watchlist only');
    countEl.innerHTML = 'Showing <b>' + list.length + '</b> of ' + D.rows.length + ' protocols · <b>' + watchN + '</b> on the watchlist · total implied value <b>' + money(total) + '</b>' +
      (active.length ? ' · filtered by <b>' + esc(active.join(' · ')) + '</b>' : '') +
      (state.sandbox.active ? ' · <b>sandbox re-ranking on</b>' : '');
    rowsEl.innerHTML = list.map(function (r) {
      var v = shownValue(r);
      var badge = r.rank <= 3 ? ' rankbadge r' + r.rank : ' rankbadge';
      var was = state.sandbox.active && r.rank !== list.indexOf(r) + 1 ? ' <span class="slug">was #' + r.rank + '</span>' : '';
      // When a chain filter is on, list that chain first in the cell: the reader
      // should see why the row matched instead of finding the chain hidden behind "+N".
      var shownChains = state.chain ? [state.chain].concat(r.chains.filter(function (c) { return c !== state.chain; })) : r.chains;
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num"><span class="' + badge + '">' + (state.sandbox.active ? list.indexOf(r) + 1 : r.rank) + '</span></td>' +
        '<td class="name"><b>' + esc(r.name) + '</b><span class="slug">' + esc(r.slug) + (r.watchlist ? ' · <span class="chip watch">watchlist</span>' : '') + was + '</span></td>' +
        '<td><span class="chip">' + esc(r.category || '—') + '</span></td>' +
        '<td>' + esc(shownChains.slice(0, 3).map(displayChain).join(', ')) + (shownChains.length > 3 ? ' +' + (shownChains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td>' +
        '<td class="num val">' + money(v) + '</td>' +
        '<td class="num"><span class="peer">' + mult(r.peer_multiple) + ' <span class="peerbasis">· ' + (r.peer_count ? r.peer_count + ' peers' : 'global') + '</span></span></td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="9">No protocol matches these filters.</td></tr>';
  }

  function renderLive() {
    $('liverows').innerHTML = D.live.map(function (p) {
      return '<tr data-slug="' + esc(p.slug) + '"><td class="name"><b>' + esc(p.name) + '</b><span class="slug">' + esc(p.slug) + '</span></td>' +
        '<td><span class="chip">' + esc(p.category || '—') + '</span></td>' +
        '<td class="num val">' + money(p.mcap_usd) + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td>' +
        '<td class="num">' + (p.mcap_usd != null && p.tvl_usd > 0 ? mult(p.mcap_usd / p.tvl_usd) : '—') + '</td>' +
        '<td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
  }

  function renderPeers() {
    var entries = Object.keys(D.peer_multiples).map(function (k) {
      return { cat: k, multiple: D.peer_multiples[k].multiple, count: D.peer_multiples[k].count };
    }).sort(function (a, b) { return b.multiple - a.multiple; });
    // The fallback row's count comes from the data now (global_peer_count), not a
    // hardcoded 128: the set the global median is computed over is the model's,
    // and the page states its size from the same figures.
    $('peerrows').innerHTML = entries.map(function (e) {
      return '<tr><td>' + esc(e.cat) + '</td><td class="num">' + e.count + '</td><td class="num val">' + mult(e.multiple) + '</td></tr>';
    }).join('') + '<tr><td>All live protocols (fallback)</td><td class="num">' + D.global_peer_count + '</td><td class="num val">' + mult(D.global_peer_multiple) + '</td></tr>';
  }

  function renderWorked() {
    var top = D.rows[0];
    // Three decimals here, so the arithmetic closes by hand: at two decimals
    // $2.75B × 0.21 = $578M, not the $589M base the model actually computes.
    var tvlStr = top.tvl_usd >= 1e9 ? '$' + (top.tvl_usd / 1e9).toFixed(3) + 'B' : money(top.tvl_usd);
    var text = 'Worked example — #' + top.rank + ' ' + esc(top.name) + ': ' + tvlStr + ' TVL × ' + mult3(top.peer_multiple) + ' peer multiple = ' + money(top.base_value_usd) + ' base × ' + mult3(top.growth_multiplier) + ' growth × ' + mult3(top.maturity_multiplier) + ' maturity × ' + mult3(top.breadth_multiplier) + ' breadth = <b>' + money(top.implied_value_usd) + '</b>.';
    $('worked-example').innerHTML = text + ' Every number above comes from this snapshot; change any of them and the value moves.';
    var ms = document.getElementById('ms-example');
    if (ms) ms.innerHTML = text;
  }

  function renderStats() {
    var total = D.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var top = D.rows[0];
    $('stats').innerHTML =
      '<div class="stat"><div class="k">Protocols ranked</div><div class="v">' + D.rows.length + '</div><div class="s">' + D.early_size + ' early, below the floor</div></div>' +
      '<div class="stat"><div class="k">Watchlist covered</div><div class="v amber">' + D.watchlist_size + ' / ' + D.watchlist_size + '</div><div class="s">every watchlist protocol</div></div>' +
      '<div class="stat"><div class="k">Total implied value</div><div class="v">' + money(total) + '</div><div class="s">across the board</div></div>' +
      '<div class="stat"><div class="k">Top implied value</div><div class="v amber">' + money(top.implied_value_usd) + '</div><div class="s">' + esc(top.name) + '</div></div>' +
      '<div class="stat"><div class="k">Global peer multiple</div><div class="v">' + mult(D.global_peer_multiple) + '</div><div class="s">median mcap / TVL, live tokens</div></div>';
    $('meta').innerHTML = 'Snapshot <b>' + esc(D.as_of) + '</b> · DefiLlama<br>Model <b>' + esc(D.model_version) + '</b> · floor $' + (D.floor_usd / 1e6) + 'M';
    $('model-ver').textContent = D.model_version;
    // The model strip: the formula and the worked example, on the board page itself,
    // so the first screenshot states how every value is scored — not only the model view.
    $('modelstrip').innerHTML =
      '<span><b>How each value is scored:</b> implied value = TVL × peer multiple × growth × maturity × breadth. The peer multiple is the median mcap / TVL of the category\u2019s own live tokens in this snapshot (global ' + mult3(D.global_peer_multiple) + ' when a category has too few peers) — no protocol name is ever special-cased.</span>' +
      '<span class="ms-example" id="ms-example"></span>' +
      '<button type="button" class="stripbtn" id="modelstrip-btn">See the full model</button>';
    $('modelstrip-btn').addEventListener('click', function () { showView('model'); });
  }

  function renderSandbox() {
    var sb = state.sandbox;
    $('sandbox').innerHTML =
      '<label>Growth weight — how much a 7-day move matters · <b class="rowval">' + sb.growth.toFixed(2) + '</b><input type="range" min="0" max="1" step="0.05" value="' + sb.growth + '" data-sb="growth"></label>' +
      '<label>Maturity range — how much age matters · <b class="rowval">' + sb.maturity.toFixed(2) + '</b><input type="range" min="0" max="0.8" step="0.05" value="' + sb.maturity + '" data-sb="maturity"></label>' +
      '<label>Peer cap — the richest multiple allowed · <b class="rowval">' + mult(sb.peerCap) + '</b><input type="range" min="0.2" max="1.5" step="0.05" value="' + sb.peerCap + '" data-sb="peerCap"></label>';
    $('sb-note').textContent = sb.active
      ? 'Sandbox on: the board is re-ranked with growth weight ' + sb.growth.toFixed(2) + ', maturity range ' + sb.maturity.toFixed(2) + ', peer cap ' + mult(sb.peerCap) + '. The published board uses 0.50 / 0.40 / ×1.00.'
      : 'Sliders at the published model. Move one and the board re-ranks live.';
    $('sandbox').querySelectorAll('input[type="range"]').forEach(function (input) {
      input.addEventListener('input', function () {
        var key = input.getAttribute('data-sb');
        state.sandbox[key] = Number(input.value);
        state.sandbox.active = state.sandbox.growth !== MODEL.growth_weight ||
          state.sandbox.maturity !== MODEL.maturity_range ||
          state.sandbox.peerCap !== MODEL.peer_cap;
        renderSandbox();
        renderBoard();
      });
    });
  }

  // ---------------------------------------------------------------- detail view
  function breakdownRows(row) {
    var maxBase = Math.max.apply(null, D.rows.map(function (r) { return r.base_value_usd; }));
    // Every bar is the same thing: where its factor sits between its own floor
    // and ceiling. Peer 0.05–1.00 (the clamp), growth 0.70–1.60 (1 + clamped
    // change × 0.5), maturity 0.60–1.00, breadth 1.00–1.10; base is a dollar
    // amount, so it is measured against the board's biggest base. The old
    // growth scale (÷2) was the one bar that did not match its factor's range,
    // and it made a near-neutral growth look like the biggest factor.
    var items = [
      { label: 'Peer multiple', value: mult3(row.peer_multiple) + ' · ' + (row.peer_count ? row.peer_count + ' peers' : 'global'), frac: (row.peer_multiple - 0.05) / 0.95 },
      { label: 'Base value', value: money(row.base_value_usd), frac: row.base_value_usd / maxBase },
      { label: 'Growth', value: mult3(row.growth_multiplier) + ' · ' + (row.growth_pct > 0 ? '+' : '') + row.growth_pct.toFixed(1) + '%', frac: (row.growth_multiplier - 0.7) / 0.9 },
      { label: 'Maturity', value: mult3(row.maturity_multiplier) + ' · ' + ageText(row.age_days), frac: (row.maturity_multiplier - 0.6) / 0.4 },
      { label: 'Breadth', value: mult3(row.breadth_multiplier) + ' · ' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's'), frac: (row.breadth_multiplier - 1) / 0.1 },
    ];
    return items.map(function (it) {
      return '<div class="brow"><span class="blabel">' + it.label + '</span><span class="bar"><i style="width:' + Math.round(Math.max(0, Math.min(1, it.frac)) * 100) + '%"></i></span><span class="bval">' + it.value + '</span></div>';
    }).join('');
  }

  function openDetail(slug) {
    var row = null;
    D.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    writeHash();
    var steps = farmSteps(row);
    var peers = D.peers[row.category || ''] || [];
    var peerHtml = peers.length
      ? '<table class="peers"><thead><tr><th>Live peer</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' +
        peers.map(function (p) {
          return '<tr><td>' + esc(p.name) + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + mult(p.multiple) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="fine">No live-token peer in this category in the snapshot; the board priced it at the global median instead.</p>';
    var peerNote = '';
    if (peers.length > 0 && row.peer_count === 0) {
      // Fewer than the 3 live peers the model needs to price a category on its own:
      // the table shows the peers that exist, but the row is priced at the global median.
      peerNote = '<p class="fine">Only ' + peers.length + ' live-token peer' + (peers.length === 1 ? '' : 's') + ' in this category in the snapshot — fewer than the 3 the model needs to price a category on its own — so this row is priced at the global median ' + mult(D.global_peer_multiple) + ' instead of a category multiple.</p>';
    } else if (row.peer_count > 0) {
      // The table shows the three largest live tokens by market cap, while the
      // multiple is the median of ALL the category's live tokens: say so, or the
      // table looks like it disagrees with the multiple (the biggest multiples
      // run far above the median — e.g. Dexs shows ×3.18 against a ×0.34 median).
      peerNote = '<p class="fine">' + mult3(row.peer_multiple) + ' is the median of all ' + row.peer_count + ' live ' + esc(row.category || 'uncategorised') + ' tokens in this snapshot; the table shows the three largest by market cap.</p>';
    }
    // The inputs line: the raw figures a reader needs to recompute the value by
    // hand, with the model's own adjustments stated — the 7-day change the model
    // clamps (4 rows on the board sit outside −60%…+120%), the exact age in days
    // (the maturity cap is 1095 days), and what backs the peer multiple.
    var inputsBits = ['TVL ' + money(row.tvl_usd)];
    if (row.change_7d == null) inputsBits.push('7-day change unknown (treated as 0%)');
    else {
      var raw7 = (row.change_7d > 0 ? '+' : '') + row.change_7d.toFixed(1) + '%';
      if (row.change_7d < -60 || row.change_7d > 120) inputsBits.push('7-day change ' + raw7 + ' (clamped to ' + (row.growth_pct > 0 ? '+' : '') + row.growth_pct.toFixed(1) + '% by the model)');
      else inputsBits.push('7-day change ' + raw7);
    }
    if (row.age_days == null) inputsBits.push('age unknown (365 days assumed)');
    else inputsBits.push('age ' + row.age_days + ' days' + (row.age_days > 1095 ? ' (maturity capped at 1095 days)' : ''));
    inputsBits.push(row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's'));
    if (row.peer_count > 0) inputsBits.push('peer ' + mult3(row.peer_multiple) + ' (median of ' + row.peer_count + ' live peers in ' + esc(row.category || 'this category') + ')');
    else inputsBits.push('peer ' + mult3(row.peer_multiple) + ' (global median — too few live peers in ' + esc(row.category || 'this category') + ')');
    var inputsHtml = '<p class="fine" style="margin-top:10px">Inputs, all from this snapshot: ' + inputsBits.join(' · ') + '.</p>';
    $('detail').innerHTML =
      '<button class="close" type="button" id="d-close">Close ✕</button>' +
      '<h2 id="d-name">' + esc(row.name) + '</h2>' +
      '<p class="sub">#' + row.rank + ' on the board · ' + esc(row.category || 'No category') + ' · ' + esc(row.chains.map(displayChain).join(', ')) +
      (row.watchlist ? ' · <span class="chip watch">watchlist</span>' : ' · early, below the $50M floor') + '</p>' +
      '<div class="dgrid"><div><h3>Record</h3><dl class="kv">' +
      '<dt>Implied value</dt><dd><b>' + money(shownValue(row)) + '</b></dd>' +
      '<dt>TVL</dt><dd>' + money(row.tvl_usd) + '</dd>' +
      '<dt>7-day change</dt><dd>' + pct(row.change_7d) + '</dd>' +
      '<dt>Tracked since</dt><dd>' + esc(row.listed_at || 'unknown') + ' (' + ageText(row.age_days) + ')</dd>' +
      '<dt>Token recorded</dt><dd>none — no token recorded</dd>' +
      '</dl></div><div><h3>How the value is built</h3><div class="breakdown">' + breakdownRows(row) + '</div>' + inputsHtml + '</div></div>' +
      '<h3 style="margin-top:14px">Farm plan — six steps, with cost and time</h3>' +
      '<ol class="steps">' + steps.map(function (s) {
        return '<li>' + esc(s.text) + '<br><span class="cost">Cost: ' + esc(s.cost) + '. Time: ' + esc(s.time) + '.</span></li>';
      }).join('') + '</ol>' +
      '<h3 style="margin-top:14px">Priced against — live tokens in ' + esc(row.category || 'this category') + '</h3>' + peerHtml + peerNote +
      '<p class="fine" style="margin-top:14px">This protocol records no token. The board does not predict whether or when one is issued; the implied value is this entry\'s own claim about what a token would be worth if the protocol\'s record stayed as it is.</p>';
    $('overlay').hidden = false;
    $('d-close').addEventListener('click', closeDetail);
  }
  function closeDetail() {
    state.selected = null;
    $('overlay').hidden = true;
    writeHash();
  }
  $('overlay').addEventListener('click', function (e) { if (e.target === $('overlay')) closeDetail(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('overlay').hidden) closeDetail(); });

  // ---------------------------------------------------------------- views, filters, sorting
  function showView(v) {
    state.view = v;
    ['board', 'live', 'model'].forEach(function (name) {
      $('view-' + name).hidden = name !== v;
      $('tab-' + name).classList.toggle('active', name === v);
    });
    writeHash();
  }
  $('tab-board').addEventListener('click', function () { showView('board'); });
  $('tab-live').addEventListener('click', function () { showView('live'); });
  $('tab-model').addEventListener('click', function () { showView('model'); });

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
  $('f-cat').addEventListener('change', function () { state.category = this.value; writeHash(); renderBoard(); });
  $('f-chain').addEventListener('change', function () { state.chain = this.value; writeHash(); renderBoard(); });
  $('f-min').addEventListener('change', function () { state.min = Number(this.value); writeHash(); renderBoard(); });
  $('f-watch').addEventListener('change', function () { state.watch = this.checked; writeHash(); renderBoard(); });
  $('f-reset').addEventListener('click', function () {
    state.q = ''; state.category = ''; state.chain = ''; state.min = 0; state.watch = false;
    $('f-q').value = ''; $('f-cat').value = ''; $('f-chain').value = ''; $('f-min').value = '0'; $('f-watch').checked = false;
    writeHash(); renderBoard();
  });
  $('sb-reset').addEventListener('click', function () {
    state.sandbox = { growth: MODEL.growth_weight, maturity: MODEL.maturity_range, peerCap: MODEL.peer_cap, active: false };
    renderSandbox(); renderBoard();
  });

  document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      var key = th.getAttribute('data-sort');
      if (state.sortKey === key) state.sortDir = -state.sortDir;
      else { state.sortKey = key; state.sortDir = key === 'name' || key === 'category' || key === 'chains' ? 1 : -1; }
      document.querySelectorAll('#board thead th').forEach(function (x) { x.classList.remove('sorted'); });
      th.classList.add('sorted');
      renderBoard();
    });
  });
  rowsEl.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });

  // ---------------------------------------------------------------- boot
  readHash();
  fillSelects();
  $('f-q').value = state.q;
  $('f-cat').value = state.category;
  $('f-chain').value = state.chain;
  $('f-min').value = String(state.min);
  $('f-watch').checked = state.watch;
  renderStats();
  renderWorked();
  renderSandbox();
  renderPeers();
  renderLive();
  showView(state.view);
  renderBoard();
  if (state.selected) openDetail(state.selected);

  // A hash change in the same tab (back button, pasted link) re-reads the state.
  window.addEventListener('hashchange', function () {
    var wasOpen = !$('overlay').hidden;
    readHash();
    $('f-q').value = state.q;
    $('f-cat').value = state.category;
    $('f-chain').value = state.chain;
    $('f-min').value = String(state.min);
    $('f-watch').checked = state.watch;
    showView(state.view);
    renderBoard();
    if (state.selected) openDetail(state.selected);
    else if (wasOpen) closeDetail();
  });
})();
