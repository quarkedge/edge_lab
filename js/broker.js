    /* ===== Broker account: Portfolio, Funds, Past trades, Ledger (read-only, via secure proxy) ===== */
    // After you deploy dhan-proxy-worker.js, paste its URL here (no trailing slash).
    const DHAN_PROXY_URL = 'https://quark-dhan.armaanpandey010726.workers.dev';
    let brokerTab = 'portfolio';
    let brokerUserKey = null;
    const brokerLoaded = {};

    function brkEsc(s) {
      return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    function brkHas(v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); }
    function brkInr(v) { return brkHas(v) ? '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'; }
    function brkQty(v) { return brkHas(v) ? Number(v).toLocaleString('en-IN', { maximumFractionDigits: 4 }) : '—'; }
    function brkSign(v) { return !brkHas(v) || Number(v) === 0 ? '' : Number(v) > 0 ? 'brk-pos' : 'brk-neg'; }
    function brkCell(text, cls = '') { return `<span class="${cls}">${brkEsc(text)}</span>`; }
    function brkIso(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
    function brkBody(name) { return document.querySelector(`#bp-${name} .brk-body`); }
    function brkKpi(label, value, cls = '') {
      return `<div class="brk-kpi"><div class="kpi-label">${brkEsc(label)}</div><div class="brk-val ${cls}">${brkEsc(value)}</div></div>`;
    }
    // rows hold ready-made (already escaped) cell HTML
    function brkTable(headers, rows, numCols = []) {
      if (!rows.length) return '<div class="brk-empty">Nothing to show for this period.</div>';
      const th = headers.map((h, i) => `<th class="${numCols.includes(i) ? 'num' : ''}">${brkEsc(h)}</th>`).join('');
      const body = rows.map(r => `<tr>${r.map((c, i) => `<td class="${numCols.includes(i) ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('');
      return `<div class="brk-wrap"><table class="brk-table"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
    }
    function brkEnsureRange(prefix) {
      const from = document.getElementById(prefix + 'From'), to = document.getElementById(prefix + 'To');
      if (!to.value) to.value = brkIso(new Date());
      if (!from.value) { const d = new Date(); d.setDate(d.getDate() - 30); from.value = brkIso(d); }
    }
    function brkReadRange(prefix) {
      brkEnsureRange(prefix);
      const from = document.getElementById(prefix + 'From').value;
      const to = document.getElementById(prefix + 'To').value;
      if (from > to) throw new Error('The "From" date must be before the "To" date.');
      return { from, to };
    }

    async function brokerApi(route) {
      if (!DHAN_PROXY_URL) throw new Error('Broker connection is not set up yet. The site owner needs to deploy the proxy and set DHAN_PROXY_URL.');
      if (!authToken) throw new Error('Sign in to see your broker account.');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(`${DHAN_PROXY_URL}/${route}`, { headers: { Authorization: 'Bearer ' + authToken }, cache: 'no-store', signal: ctrl.signal });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error((body && (body.errorMessage || body.error)) || `Request failed (${res.status}).`);
        return body;
      } catch (e) {
        if (e.name === 'AbortError') throw new Error('The broker took too long to respond. Try again.');
        throw e;
      } finally { clearTimeout(timer); }
    }

    async function buildPortfolio() {
      const results = await Promise.allSettled([brokerApi('positions'), brokerApi('holdings'), brokerApi('fundlimit')]);
      const [positions, holdings, funds] = results.map(r => r.status === 'fulfilled' ? r.value : null);
      const failed = results.find(r => r.status === 'rejected');
      const posOk = Array.isArray(positions), holdOk = Array.isArray(holdings);
      const pos = Array.isArray(positions) ? positions : [];
      const hold = Array.isArray(holdings) ? holdings : [];
      const f = funds || {};
      const total = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
      const real = total(pos, p => Number(p.realizedProfit) || 0);
      const unreal = total(pos, p => Number(p.unrealizedProfit) || 0);
      // Market value is shown only if the broker sent a price for every holding.
      const priced = hold.length > 0 && hold.every(h => brkHas(h.lastTradedPrice) && Number(h.lastTradedPrice) > 0);
      const valueOf = h => (Number(h.totalQty) || 0) * (Number(priced ? h.lastTradedPrice : h.avgCostPrice) || 0);
      const value = total(hold, valueOf);
      const cost = total(hold, h => (Number(h.totalQty) || 0) * (Number(h.avgCostPrice) || 0));
      const icon = d => `<span class="pf-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></span>`;
      const card = (d, label, val, note = '', cls = '') => `<article class="pf-card">${icon(d)}<div><div class="pf-label">${label}</div><div class="pf-value ${cls}">${brkEsc(val)}</div><div class="pf-note">${note}</div></div></article>`;
      const gain = value - cost;
      const used = f.utilizedAmount;
      const usedNote = brkHas(used) && Number(f.sodLimit) > 0 ? `${(Number(used) / Number(f.sodLimit) * 100).toFixed(2)}% of start-of-day limit` : '';
      const cards = card('M5 20v-6M12 20V9M19 20V4', priced || !holdOk ? 'Portfolio value' : 'Holdings at cost', brkInr(holdOk ? value : null),
          priced && cost > 0 ? `<span class="${brkSign(gain)}">${brkEsc(brkInr(gain))} (${(gain / cost * 100).toFixed(2)}%)</span> on cost` : '')
        + card('M3 7h17v12H3zM3 7l13-3v3M16 13h1', 'Available balance', brkInr(f.availabelBalance ?? f.availableBalance))
        + card('M11 4a8 8 0 108 9h-8zM15 3v6h6', 'Used margin', brkInr(used), usedNote)
        + card('M13 2L5 14h6l-1 8 8-12h-6z', 'Realised P&amp;L', brkInr(posOk ? real : null), posOk ? `Unrealised <span class="${brkSign(unreal)}">${brkEsc(brkInr(unreal))}</span>` : '', posOk ? brkSign(real) : '');

      // Allocation by holding, built only from the holdings response.
      const colors = ['#d4af37', '#4d8fd6', '#45b08c', '#8b6fd1', '#7b8494'];
      const sorted = hold.map(h => ({ name: h.tradingSymbol || h.isin || '—', v: valueOf(h) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      const parts = sorted.length > 5 ? sorted.slice(0, 4).concat({ name: 'Others', v: total(sorted.slice(4), x => x.v) }) : sorted;
      let at = 0;
      const stops = parts.map((p, i) => { const from = at; at += p.v / value * 100; return `${colors[i]} ${from}% ${at}%`; }).join(',');
      const alloc = parts.length ? `<section class="pf-panel"><h3>Holdings allocation${priced ? '' : ' (at cost)'}</h3><div class="pf-alloc">
        <div class="pf-donut" style="background:conic-gradient(${stops})" aria-hidden="true"></div>
        <div class="pf-legend">${parts.map((p, i) => `<div><i style="background:${colors[i]}"></i>${brkEsc(p.name)}<b>${(p.v / value * 100).toFixed(1)}%</b></div>`).join('')}</div></div></section>` : '<section class="pf-panel"><h3>Holdings allocation</h3><div class="brk-empty">No holdings to show.</div></section>';

      const posRows = pos.filter(p => Number(p.netQty) !== 0).map(p => [
        brkEsc(p.tradingSymbol || p.securityId || '—'), brkEsc(p.productType || '—'), brkEsc(brkQty(p.netQty)),
        brkEsc(brkInr(p.buyAvg)), brkEsc(brkInr(p.sellAvg)),
        brkCell(brkInr(p.realizedProfit), brkSign(p.realizedProfit)),
        brkCell(brkInr(p.unrealizedProfit), brkSign(p.unrealizedProfit)),
      ]);
      const holdRows = hold.map(h => {
        const ltp = h.lastTradedPrice;
        const pnl = brkHas(ltp) && Number(ltp) > 0 && brkHas(h.avgCostPrice) && brkHas(h.totalQty) ? (Number(ltp) - Number(h.avgCostPrice)) * Number(h.totalQty) : null;
        return [brkEsc(h.tradingSymbol || h.isin || '—'), brkEsc(brkQty(h.totalQty)), brkEsc(brkQty(h.availableQty)),
          brkEsc(brkInr(h.avgCostPrice)), brkEsc(brkInr(ltp)), brkCell(brkInr(pnl), brkSign(pnl))];
      });
      const panel = (title, table) => `<section class="pf-panel"><h3>${title}</h3>${table}</section>`;
      const warn = failed ? `<div class="brk-err pf-warn">${brkEsc(failed.reason.message || 'Could not load some data.')}</div>` : '';
      return warn + `<div class="pf-cards">${cards}</div>` + alloc
        + panel('Current positions', brkTable(['Symbol', 'Product', 'Net qty', 'Buy avg', 'Sell avg', 'Realised', 'Unrealised'], posRows, [2, 3, 4, 5, 6]))
        + panel('Holdings', brkTable(['Symbol', 'Total qty', 'Available', 'Avg cost', 'LTP', 'P&L'], holdRows, [1, 2, 3, 4, 5]));
    }

    async function buildFunds() {
      const f = await brokerApi('fundlimit');
      if (!f || typeof f !== 'object') throw new Error('No funds data was returned.');

      // Values are taken directly from the broker response. No demo figures or derived
      // account statuses are introduced in this view.
      const available = f.availabelBalance ?? f.availableBalance;
      const metrics = [
        { label: 'Withdrawable', value: f.withdrawableBalance, tone: 'blue', note: 'Available to withdraw' },
        { label: 'Utilised margin', value: f.utilizedAmount, tone: 'violet', note: 'Margin currently in use' },
        { label: 'Start-of-day limit', value: f.sodLimit, tone: 'green', note: 'Opening funds limit' }
      ];

      const metricCards = metrics.map(item => `
        <article class="qf-metric qf-tone-${item.tone}">
          <div class="qf-metric-top">
            <span class="qf-metric-label">${brkEsc(item.label)}</span>
            <span class="qf-metric-mark" aria-hidden="true"></span>
          </div>
          <div class="qf-metric-value">${brkEsc(brkInr(item.value))}</div>
          <div class="qf-metric-note">${brkEsc(item.note)}</div>
        </article>
      `).join('');

      const breakdown = [
        { label: 'Collateral', value: f.collateralAmount, key: 'collateral' },
        { label: 'Receivables', value: f.receiveableAmount, key: 'receivables' },
        { label: 'Blocked for payout', value: f.blockedPayoutAmount, key: 'blocked' }
      ].map(item => `
        <div class="qf-breakdown-row">
          <div class="qf-breakdown-name">
            <span class="qf-row-indicator qf-row-${item.key}" aria-hidden="true"></span>
            <span>${brkEsc(item.label)}</span>
          </div>
          <div class="qf-breakdown-value">${brkEsc(brkInr(item.value))}</div>
        </div>
      `).join('');

      return `
        <section class="qf-funds" aria-label="Funds and margin overview">
          <div class="qf-heading">
            <div>
              <div class="qf-kicker">ACCOUNT OVERVIEW</div>
              <h2 class="qf-title">Funds &amp; Margin</h2>
              <p class="qf-subtitle">A clear view of your available funds and margin utilisation.</p>
            </div>
            <div class="qf-currency">INR <span>₹</span></div>
          </div>

          <div class="qf-metrics">
            <article class="qf-available">
              <div class="qf-available-top">
                <span class="qf-available-label">AVAILABLE BALANCE</span>
                <span class="qf-live-dot" aria-hidden="true"></span>
              </div>
              <div class="qf-available-value">${brkEsc(brkInr(available))}</div>
              <div class="qf-available-foot">
                <span class="qf-gold-rule" aria-hidden="true"></span>
                <span>Broker-reported balance</span>
              </div>
            </article>
            ${metricCards}
          </div>

          <section class="qf-breakdown">
            <div class="qf-breakdown-head">
              <div>
                <div class="qf-kicker">ACCOUNT COMPONENTS</div>
                <h3>Balance breakdown</h3>
              </div>
              <span class="qf-breakdown-unit">Amounts in INR (₹)</span>
            </div>
            <div class="qf-breakdown-list">${breakdown}</div>
          </section>

          <div class="qf-disclaimer">
            <span class="qf-info-icon" aria-hidden="true">i</span>
            <span>Figures are provided by your broker and may be delayed. For information only, not investment advice.</span>
          </div>
        </section>
      `;
    }

    async function buildTrades() {
      const { from, to } = brkReadRange('tr');
      let all = [];
      for (let page = 0; page < 10; page++) {
        const chunk = await brokerApi(`trades/${from}/${to}/${page}`);
        if (!Array.isArray(chunk) || !chunk.length) break;
        all = all.concat(chunk);
      }
      const sideSum = side => all
        .filter(t => String(t.transactionType || '').toUpperCase() === side)
        .reduce((s, t) => s + (Number(t.tradedQuantity ?? t.quantity) || 0) * (Number(t.tradedPrice) || 0), 0);
      const kpis = `<div class="brk-kpis">${brkKpi('Trades', all.length)}${brkKpi('Buy value', brkInr(sideSum('BUY')))}${brkKpi('Sell value', brkInr(sideSum('SELL')))}</div>`;
      const rows = all.map(t => {
        const qty = t.tradedQuantity ?? t.quantity;
        const price = t.tradedPrice;
        const value = brkHas(qty) && brkHas(price) ? Number(qty) * Number(price) : null;
        const side = String(t.transactionType || '').toUpperCase();
        const when = t.createTime || t.exchangeTime || '';
        return { when, cells: [
          brkEsc(when || '—'),
          brkEsc(t.tradingSymbol || '—'),
          brkCell(side || '—', side === 'BUY' ? 'brk-pos' : side === 'SELL' ? 'brk-neg' : ''),
          brkEsc(brkQty(qty)),
          brkEsc(brkInr(price)),
          brkEsc(brkInr(value)),
          brkEsc(t.productType || '—'),
        ] };
      }).sort((a, b) => String(b.when).localeCompare(String(a.when)));
      return kpis + brkTable(['Time', 'Symbol', 'Side', 'Qty', 'Price', 'Value', 'Product'], rows.map(r => r.cells), [3, 4, 5]);
    }

    async function buildLedger() {
      const { from, to } = brkReadRange('lg');
      const list = await brokerApi(`ledger?from-date=${from}&to-date=${to}`);
      const arr = Array.isArray(list) ? list : [];
      const rows = arr.map(e => [
        brkEsc(e.voucherdate || e.date || '—'),
        brkEsc(e.narration || e.voucherdesc || '—'),
        brkEsc(brkInr(e.debit)),
        brkEsc(brkInr(e.credit)),
        brkEsc(brkInr(e.runbal ?? e.balance)),
      ]);
      return brkTable(['Date', 'Narration', 'Debit', 'Credit', 'Balance'], rows, [2, 3, 4]);
    }

    const BROKER_LOADERS = { portfolio: buildPortfolio, funds: buildFunds, trades: buildTrades, ledger: buildLedger };

    // Clear cached results when the signed-in user changes (e.g. after logout).
    function brokerSyncUser() {
      if (brokerUserKey === currentSessionUser) return;
      brokerUserKey = currentSessionUser;
      Object.keys(brokerLoaded).forEach(k => delete brokerLoaded[k]);
    }

    async function loadBrokerTab(name = brokerTab) {
      brokerSyncUser();
      const body = brkBody(name);
      body.innerHTML = '<div class="brk-empty">Loading your broker data…</div>';
      try {
        body.innerHTML = await BROKER_LOADERS[name]();
        brokerLoaded[name] = true;
      } catch (e) {
        body.innerHTML = `<div class="brk-err">${brkEsc(e.message || 'Could not load this data.')}</div>`;
        brokerLoaded[name] = false;
      }
    }

    function setBrokerTab(name) {
      brokerTab = name;
      ['portfolio', 'funds', 'trades', 'ledger'].forEach(t => {
        document.getElementById('bp-' + t).style.display = t === name ? 'block' : 'none';
      });
      document.querySelectorAll('[data-bt]').forEach(b => b.classList.toggle('active', b.dataset.bt === name));
      brokerSyncUser();
      if (!brokerLoaded[name]) loadBrokerTab(name);
    }

    function brokerRefresh() { loadBrokerTab(brokerTab); }
