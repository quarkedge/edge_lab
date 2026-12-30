    /* ---- Trader tools logic (pure browser maths, no data feed needed) ---- */
    function num(id) { const v = parseFloat(document.getElementById(id).value); return isNaN(v) ? null : v; }
    function inr(x) { return '₹' + x.toLocaleString('en-IN', { maximumFractionDigits: 2 }); }

    /* ---- Trading charges (NSE, approximate rates) ----
       Rates change over time. Confirm them with your broker and on the NSE website. */
    const CHARGE_RATES = {
      intraday: { brokPct: 0.0003, sttBuy: 0,       sttSell: 0.00025, exch: 0.0000297, stamp: 0.00003,  sebi: 0.000001 },
      delivery: { brokPct: 0,      sttBuy: 0.001,   sttSell: 0.001,   exch: 0.0000297, stamp: 0.00015,  sebi: 0.000001 },
      options:  { brokPct: 0,      sttBuy: 0,       sttSell: 0.001,   exch: 0.0003503, stamp: 0.00003,  sebi: 0.000001 }
    };
    // buyVal and sellVal are the rupee turnover on each side of the trade. fee is the flat broker fee per order.
    // Intraday brokerage is the lower of the fee and 0.03% of the order value.
    function chargesFor(seg, buyVal, sellVal, fee) {
      const R = CHARGE_RATES[seg] || CHARGE_RATES.intraday;
      let brok = 0, stt = 0, exch = 0, stamp = 0, sebi = 0;
      [['buy', buyVal], ['sell', sellVal]].forEach(([side, v]) => {
        if (!v || v <= 0) return;
        brok += seg === 'intraday' ? Math.min(fee, R.brokPct * v) : fee;
        stt += v * (side === 'buy' ? R.sttBuy : R.sttSell);
        exch += v * R.exch;
        if (side === 'buy') stamp += v * R.stamp;
        sebi += v * R.sebi;
      });
      const gst = 0.18 * (brok + exch + sebi);
      const total = brok + stt + exch + stamp + sebi + gst;
      return { brok, stt, exch, stamp, sebi, gst, total };
    }
    function chargeLine(c) {
      return `Brokerage ${inr(c.brok)} · STT ${inr(c.stt)} · Exchange ${inr(c.exch)} · Stamp ${inr(c.stamp)} · SEBI ${inr(c.sebi)} · GST ${inr(c.gst)}`;
    }

    function calcPosition() {
      const cap = num('psCap'), risk = num('psRisk'), entry = num('psEntry'), stop = num('psStop');
      const seg = document.getElementById('psSeg').value, fee = num('psFee') ?? 0;
      const out = document.getElementById('psOut');
      if (cap == null || risk == null || entry == null || stop == null || entry === stop || entry <= 0 || stop <= 0) {
        out.textContent = 'Enter entry and stop-loss (they must differ) to see quantity.'; return;
      }
      const isLong = stop < entry;
      const grossLoss = q => Math.abs(entry - stop) * q;
      const legs = q => isLong ? chargesFor(seg, entry * q, stop * q, fee) : chargesFor(seg, stop * q, entry * q, fee);
      const totalLoss = q => grossLoss(q) + legs(q).total;
      const maxLoss = cap * (risk / 100);
      // Binary search for the largest quantity whose loss at stop, including charges, fits the risk budget
      let lo = 0, hi = Math.floor(maxLoss / Math.abs(entry - stop));
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (totalLoss(mid) <= maxLoss) lo = mid; else hi = mid - 1;
      }
      const qty = lo;
      if (qty < 1) { out.textContent = 'Your risk budget is too small for one share once charges are included.'; return; }
      const c = legs(qty);
      out.innerHTML = `Quantity: <b>${qty}</b><br>Gross loss at stop: <b>${inr(grossLoss(qty))}</b><br>Charges (round trip): <b>${inr(c.total)}</b><br>Total max loss: <b class="neg">${inr(totalLoss(qty))}</b><br>Position value: <b>${inr(qty * entry)}</b><br><span class="calc-sub">${chargeLine(c)}</span>`;
    }

    function calcRR() {
      const e = num('rrEntry'), s = num('rrStop'), t = num('rrTarget'), q = num('rrQty') || 0;
      const seg = document.getElementById('rrSeg').value, fee = num('rrFee') ?? 0;
      const out = document.getElementById('rrOut');
      if (e == null || s == null || t == null || e === s) { out.textContent = 'Enter entry, stop-loss and target to see reward per risk.'; return; }
      if (q <= 0) { out.textContent = 'Enter a quantity to see the net figures.'; return; }
      const isLong = t > e;
      const legs = exitPrice => isLong ? chargesFor(seg, e * q, exitPrice * q, fee) : chargesFor(seg, exitPrice * q, e * q, fee);
      const cT = legs(t), cS = legs(s);
      const grossReward = Math.abs(t - e) * q, grossRisk = Math.abs(e - s) * q;
      const netReward = grossReward - cT.total;
      const totalRisk = grossRisk + cS.total;
      const ratioGross = Math.abs(t - e) / Math.abs(e - s);
      const ratioNet = netReward / totalRisk;
      const cls = netReward >= 0 ? 'pos' : 'neg';
      out.innerHTML = `Direction: <b>${isLong ? 'Long' : 'Short'}</b><br>Reward : risk before charges: <b>1 : ${ratioGross.toFixed(2)}</b><br>Reward : risk after charges: <b class="${cls}">1 : ${ratioNet.toFixed(2)}</b><br>Max loss at stop incl. charges: <b class="neg">${inr(-totalRisk)}</b><br>Net gain at target: <b class="${cls}">${inr(netReward)}</b><br><span class="calc-sub">Charges at target: ${inr(cT.total)} · at stop: ${inr(cS.total)}<br>${chargeLine(cT)}</span>`;
    }

    function calcOptions() {
      const type = document.getElementById('opType').value;
      const k = num('opStrike'), p = num('opPremium'), lot = num('opLot') || 1, lots = num('opLots') || 1, fee = num('opFee') ?? 0;
      const out = document.getElementById('opOut');
      if (k == null || p == null) { out.textContent = 'Enter strike and premium to see breakeven.'; return; }
      const units = lot * lots;
      const premium = p * units;
      const c = chargesFor('options', premium, 0, fee);
      const totalCost = premium + c.total;
      const perUnit = totalCost / units;
      const be = type === 'call' ? k + perUnit : k - perUnit;
      out.innerHTML = `Breakeven at expiry (incl. charges): <b>${inr(be)}</b><br>Premium paid: <b>${inr(premium)}</b><br>Entry charges: <b>${inr(c.total)}</b><br>Total cost (buyer): <b class="neg">${inr(-totalCost)}</b><br><span class="calc-sub">Exit charges, including STT on sale, are extra. ${chargeLine(c)}</span>`;
    }

    /* Market status: NSE regular session 9:15-15:30 IST, pre-open 9:00-9:15. Weekends closed. Holidays not included. */
    function nseStatus() {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      const wd = parts.find(p => p.type === 'weekday').value;
      const mins = parseInt(parts.find(p => p.type === 'hour').value, 10) * 60 + parseInt(parts.find(p => p.type === 'minute').value, 10);
      const pill = document.getElementById('nseLiveStatus'), txt = document.getElementById('nseLiveText');
      const weekday = !['Sat', 'Sun'].includes(wd);
      pill.classList.remove('open', 'pre', 'closed');
      if (weekday && mins >= 555 && mins < 930) { pill.classList.add('open'); txt.textContent = 'NSE open · closes 3:30 PM IST'; }
      else if (weekday && mins >= 540 && mins < 555) { pill.classList.add('pre'); txt.textContent = 'NSE pre-open · opens 9:15 AM IST'; }
      else { pill.classList.add('closed'); txt.textContent = weekday && mins < 540 ? 'NSE closed · pre-open 9:00 AM IST' : 'NSE closed · next session 9:15 AM IST'; }
    }
    nseStatus(); setInterval(nseStatus, 60000);
    document.addEventListener('DOMContentLoaded', () => { calcPosition(); calcRR(); calcOptions(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { tvCloseFull(); closeCalFull(); closeCalcFull(); closePicker(); closeToolFull(); } });

    // Performance-page chart (NIFTY)
    (function () {
      const s = document.createElement('script');
      s.src = 'https://s3.tradingview.com/tv.js';
      s.onload = () => {
        new TradingView.widget({
          width: '100%', height: 460, symbol: 'NSE:NIFTY', interval: 'D',
          timezone: 'Asia/Kolkata', theme: TV_THEME(), style: '1', locale: 'en',
          container_id: 'tradingview_nifty', allow_symbol_change: false
        });
      };
      document.head.appendChild(s);
    })();

    function renderMarketPulse() {
      const base = { market: 'india', defaultColumn: 'overview', showToolbar: false, width: '100%', height: 360, colorTheme: TV_THEME(), isTransparent: false, locale: 'en' };
      [['marketGainersBox', 'top_gainers'], ['marketLosersBox', 'top_losers']].forEach(([id, screen]) => {
        const box = document.getElementById(id);
        if (!box || box.dataset.loaded) return;
        box.dataset.loaded = '1';
        tvEmbed(box, 'embed-widget-screener.js', Object.assign({}, base, { defaultScreen: screen }));
        setTimeout(() => {
          if (!box.querySelector('iframe')) {
            box.innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;color:var(--text-muted);font-size:0.85rem;">Live table did not load. Turn off ad blockers, or open Tools and choose Stock screener.</div>';
          }
        }, 9000);
      });
    }
