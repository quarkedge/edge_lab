    /* ===== Gestures (swipe months, drag sheets down to close, scroll reveal, tap haptics) ===== */
    (function () {
      const haptic = () => { try { navigator.vibrate && navigator.vibrate(6); } catch (e) {} };
      document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.target.closest('button, .day-cell, .launch-btn')) haptic(); }, { passive: true });
      const cd = document.getElementById('calendarDays'); let sx = 0, sy = 0, st = 0;
      cd.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); }, { passive: true });
      cd.addEventListener('touchend', e => {
        const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st < 700) {
          changeMonth(dx < 0 ? 1 : -1); cd.classList.remove('swL', 'swR'); void cd.offsetWidth; cd.classList.add(dx < 0 ? 'swL' : 'swR'); haptic();
        }
      });
      document.querySelectorAll('.modal, .auth-card').forEach(box => {
        let y0 = null, dy = 0;
        box.addEventListener('touchstart', e => { if (box.scrollTop > 0 || e.touches.length > 1 || !e.target.closest('.modal-header, .auth-logo, .auth-title')) return; y0 = e.touches[0].clientY; dy = 0; box.style.transition = 'none'; }, { passive: true });
        box.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); box.style.transform = `translateY(${dy * .8}px) scale(${1 - Math.min(dy, 400) / 4000})`; }, { passive: true });
        box.addEventListener('touchend', () => {
          if (y0 === null) return; box.style.transition = 'transform .45s var(--spring)'; box.style.transform = '';
          if (dy > 110) { const c = box.querySelector('.close-btn, .auth-close-btn'); if (c) { haptic(); c.click(); } } y0 = null;
        });
      });
      const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 }) : null;
      document.querySelectorAll('#perfKpis > *, #platformsCard').forEach(n => n.classList.add('reveal'));
      document.querySelectorAll('.reveal').forEach(n => io ? io.observe(n) : n.classList.add('in'));
      new MutationObserver(() => document.querySelectorAll('#aboutView .reveal:not(.in)').forEach(n => io && io.observe(n))).observe(document.getElementById('aboutView'), { attributes: true, attributeFilter: ['style'] });
    })();

    // Start the Top stories feed once the page is loaded and idle, so it never delays taps on the calendar
    (function deferNewsStart() {
      const start = () => { if ('requestIdleCallback' in window) requestIdleCallback(() => loadNews(false), { timeout: 3000 }); else setTimeout(() => loadNews(false), 1500); };
      if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
    })();

    // ===== Calendar home (it moves into a full-screen view and back) =====
    const CAL_HOME = { parent: null, next: null, kpiParent: null, kpiNext: null };


    // ===== Tools picker: choose chart, calendar or all tools =====
    function openPicker() { buildSlider(); document.getElementById('toolsPicker').classList.add('open'); }
    function closePicker() { document.getElementById('toolsPicker').classList.remove('open'); }
    const SLIDER_TOOLS = [
      { id: 'calc', tag: 'RISK', icon: '🧮', title: 'Calculators', desc: 'Position size, risk : reward and options breakeven, with charges.' },
      { id: 'chart', tag: 'LIVE', icon: '📈', title: 'Trading chart', desc: 'Full-screen chart. Change symbol and timeframe.' },
      { id: 'calendar', tag: 'JOURNAL', icon: '🗓', title: 'Trading calendar', desc: 'Your daily P&L and trades, full screen.' },
      { id: 'ta', tag: 'SIGNALS', icon: '🎯', title: 'Technical analysis', desc: 'Buy / sell / neutral signals from indicators.' },
      { id: 'ticker', tag: 'TAPE', icon: '💹', title: 'Ticker tape', desc: 'Live scrolling prices for indices and assets.' },
      { id: 'overview', tag: 'MARKETS', icon: '🌐', title: 'Market overview', desc: 'Indices, stocks and crypto in one table.' },
      { id: 'nifty', tag: 'NIFTY', icon: '🇮🇳', title: 'NIFTY chart links', desc: 'Open NIFTY 50 live on free sites in one tap.' },
      { id: 'world', tag: 'GLOBAL', icon: '🌍', title: 'World market performance', desc: 'Indices from America, Europe, Asia, India and commodities.' },
      { id: 'screener', tag: 'SCAN', icon: '🔎', title: 'Stock screener', desc: 'Filter Indian stocks by size, price and more.' },
      { id: 'events', tag: 'MACRO', icon: '📅', title: 'Economic calendar', desc: 'Upcoming economic events and their impact.' },
      { id: 'profile', tag: 'FUNDAMENTALS', icon: '🏢', title: 'Company profile', desc: 'Business summary for the selected symbol.' },
      { id: 'financials', tag: 'FINANCIALS', icon: '📊', title: 'Financials', desc: 'Key financial figures for the selected symbol.' },
      { id: 'forex', tag: 'FX', icon: '💱', title: 'Forex rates', desc: 'Currency cross rates, including INR.' }
    ];

    function buildSlider() {
      const track = document.getElementById('sliderTrack');
      track.innerHTML = SLIDER_TOOLS.map(t => `<button type="button" class="slider-card" onclick="openTool('${t.id}')">
        <span class="slider-tag">${t.tag}</span><span class="ico">${t.icon}</span><b>${t.title}</b><small>${t.desc}</small></button>`).join('');
    }
    function slideBy(dir) {
      const track = document.getElementById('sliderTrack');
      track.scrollBy({ left: dir * 230, behavior: 'smooth' });
    }

    function openTool(id) {
      closePicker();
      if (id === 'calc') { openCalcFull(); return; }
      if (id === 'chart') { tvOpenFull(); return; }
      if (id === 'calendar') { openCalFull(); return; }
      openToolFull(id);
    }

    // Full-screen configs for each TradingView tool
    const TOOL_CFG = {
      ta: { script: 'embed-widget-technical-analysis.js', cfg: h => ({ interval: TV_TA[TV_STATE.interval] || '1D', width: '100%', height: h, symbol: TV_STATE.symbol, showIntervalTabs: true, displayMode: 'multiple', isTransparent: false, locale: 'en', colorTheme: TV_THEME() }) },
      ticker: { script: 'embed-widget-ticker-tape.js', cfg: () => ({ symbols: [
          { proName: 'NSE:NIFTY', title: 'Nifty 50' }, { proName: 'NSE:BANKNIFTY', title: 'Bank Nifty' },
          { proName: 'BSE:SENSEX', title: 'Sensex' }, { proName: 'TVC:GOLD', title: 'Gold' },
          { proName: 'BITSTAMP:BTCUSD', title: 'Bitcoin' }, { proName: 'NASDAQ:AAPL', title: 'Apple' }
        ], showSymbolLogo: true, isTransparent: false, displayMode: 'regular', colorTheme: TV_THEME(), locale: 'en' }) },
      overview: { script: 'embed-widget-market-overview.js', cfg: h => ({ colorTheme: TV_THEME(), dateRange: '12M', showChart: true, locale: 'en', width: '100%', height: h, isTransparent: false, showSymbolLogo: true, showFloatingTooltip: true, tabs: [
          { title: 'India', symbols: [{ s: 'NSE:NIFTY', d: 'Nifty 50' }, { s: 'NSE:BANKNIFTY', d: 'Bank Nifty' }, { s: 'BSE:SENSEX', d: 'Sensex' }], originalTitle: 'India' },
          { title: 'Stocks', symbols: [{ s: 'NSE:RELIANCE', d: 'Reliance' }, { s: 'NSE:TCS', d: 'TCS' }, { s: 'NSE:HDFCBANK', d: 'HDFC Bank' }, { s: 'NSE:INFY', d: 'Infosys' }], originalTitle: 'Stocks' },
          { title: 'Crypto', symbols: [{ s: 'BITSTAMP:BTCUSD', d: 'Bitcoin' }, { s: 'BINANCE:ETHUSDT', d: 'Ethereum' }], originalTitle: 'Crypto' }
        ] }) },
      world: { script: 'embed-widget-market-overview.js', cfg: h => ({ colorTheme: TV_THEME(), dateRange: '1D', showChart: true, locale: 'en', width: '100%', height: h, isTransparent: false, showSymbolLogo: true, showFloatingTooltip: true, tabs: [
          { title: 'Americas', symbols: [{ s: 'SP:SPX', d: 'S&P 500' }, { s: 'DJ:DJI', d: 'Dow Jones' }, { s: 'NASDAQ:NDX', d: 'Nasdaq 100' }, { s: 'BMFBOVESPA:IBOV', d: 'Bovespa' }], originalTitle: 'Americas' },
          { title: 'Europe', symbols: [{ s: 'XETR:DAX', d: 'DAX' }, { s: 'FTSE:UKX', d: 'FTSE 100' }, { s: 'INDEX:SX5E', d: 'Euro Stoxx 50' }, { s: 'EURONEXT:PX1', d: 'CAC 40' }], originalTitle: 'Europe' },
          { title: 'Asia', symbols: [{ s: 'TVC:NI225', d: 'Nikkei 225' }, { s: 'HSI:HSI', d: 'Hang Seng' }, { s: 'SSE:000001', d: 'Shanghai' }], originalTitle: 'Asia' },
          { title: 'India', symbols: [{ s: 'NSE:NIFTY', d: 'Nifty 50' }, { s: 'NSE:BANKNIFTY', d: 'Bank Nifty' }, { s: 'BSE:SENSEX', d: 'Sensex' }], originalTitle: 'India' },
          { title: 'Commodities', symbols: [{ s: 'TVC:GOLD', d: 'Gold' }, { s: 'TVC:SILVER', d: 'Silver' }, { s: 'TVC:USOIL', d: 'Crude oil' }], originalTitle: 'Commodities' }
        ] }) },
      screener: { script: 'embed-widget-screener.js', cfg: h => ({ width: '100%', height: h, market: 'india', defaultColumn: 'overview', defaultScreen: 'most_capitalized', showToolbar: true, colorTheme: TV_THEME(), isTransparent: false, locale: 'en' }) },
      events: { script: 'embed-widget-events.js', cfg: h => ({ width: '100%', height: h, colorTheme: TV_THEME(), isTransparent: false, locale: 'en', importanceFilter: '-1,0,1', countryFilter: 'in,us' }) },
      profile: { script: 'embed-widget-symbol-profile.js', cfg: h => ({ width: '100%', height: h, symbol: TV_STATE.symbol, colorTheme: TV_THEME(), isTransparent: false, locale: 'en' }) },
      financials: { script: 'embed-widget-financials.js', cfg: h => ({ width: '100%', height: h, symbol: TV_STATE.symbol, colorTheme: TV_THEME(), displayMode: 'regular', isTransparent: false, locale: 'en' }) },
      forex: { script: 'embed-widget-forex-cross-rates.js', cfg: h => ({ width: '100%', height: h, currencies: ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED'], isTransparent: false, colorTheme: TV_THEME(), locale: 'en' }) }
    };

    // Shows a note if a widget did not draw (blocked by an ad blocker, network, or policy)
    function watchWidget(box, noteEl) {
      noteEl.textContent = '';
      setTimeout(() => {
        if (!box.querySelector('iframe')) {
          noteEl.textContent = 'Not loaded. Turn off ad blockers for this site, or use “Open on TradingView”.';
        }
      }, 8000);
    }

    // All regions on one page. Uses ETFs for Americas and Europe/Asia, because the free embed
    // shows index data (S&P 500, Dow, Nasdaq, DAX, Nikkei...) only with a TradingView data subscription.
    const WORLD_GROUPS = [
      { title: 'Americas', symbols: [['AMEX:SPY', 'S&P 500 (SPY)'], ['NASDAQ:QQQ', 'Nasdaq 100 (QQQ)'], ['AMEX:DIA', 'Dow Jones (DIA)'], ['AMEX:EWZ', 'Brazil (EWZ)']] },
      { title: 'Europe', symbols: [['AMEX:EWG', 'Germany (EWG)'], ['AMEX:EWU', 'UK (EWU)'], ['AMEX:FEZ', 'Euro Stoxx 50 (FEZ)'], ['AMEX:EWQ', 'France (EWQ)']] },
      { title: 'Asia', symbols: [['AMEX:EWJ', 'Japan (EWJ)'], ['AMEX:FXI', 'China (FXI)'], ['AMEX:EWH', 'Hong Kong (EWH)'], ['AMEX:INDA', 'India ETF (INDA)']] },
      { title: 'India', symbols: [['NSE:NIFTY', 'Nifty 50'], ['NSE:BANKNIFTY', 'Bank Nifty'], ['BSE:SENSEX', 'Sensex']] },
      { title: 'Commodities', symbols: [['TVC:GOLD', 'Gold'], ['TVC:SILVER', 'Silver'], ['TVC:USOIL', 'Crude oil']] },
      { title: 'Crypto', symbols: [['BITSTAMP:BTCUSD', 'Bitcoin'], ['BINANCE:ETHUSDT', 'Ethereum']] }
    ];

    function openNiftyLinks() {
      document.getElementById('toolTitle').textContent = 'NIFTY 50 · free chart links';
      document.getElementById('toolNote').textContent = '';
      document.getElementById('toolOpenSite').href = 'https://www.nseindia.com/';
      document.getElementById('toolOpenSite').textContent = 'NSE website ↗';
      const links = [
        { href: 'https://www.tradingview.com/symbols/NSE-NIFTY/', name: 'TradingView', note: 'Interactive NIFTY chart with drawing tools' },
        { href: 'https://finance.yahoo.com/quote/%5ENSEI/', name: 'Yahoo Finance', note: 'NIFTY price history and chart' },
        { href: 'https://www.nseindia.com/market-data/live-equity-market', name: 'NSE live market', note: 'Official live NSE market data' }
      ];
      document.getElementById('toolSlot').innerHTML = '<div class="nifty-links">' + links.map(l =>
        `<a class="nifty-link" href="${l.href}" target="_blank" rel="noopener noreferrer"><b>${l.name} ↗</b><small>${l.note}</small></a>`).join('') +
        '<p class="nifty-note">These open on the provider’s own website, so the chart and data are theirs.</p></div>';
      document.getElementById('toolOverlay').classList.add('open');
    }

    function openWorld() {
      document.getElementById('toolTitle').textContent = 'World market performance';
      document.getElementById('toolNote').textContent = '';
      document.getElementById('toolOpenSite').href = 'https://www.tradingview.com/markets/world-stocks/';
      const slot = document.getElementById('toolSlot');
      slot.innerHTML = '<div class="world-grid"></div>';
      const grid = slot.firstChild;
      WORLD_GROUPS.forEach(g => {
        const cell = document.createElement('div');
        cell.className = 'world-cell';
        cell.innerHTML = '<h3>' + g.title + '</h3><div class="world-box"></div>';
        grid.appendChild(cell);
        tvEmbed(cell.querySelector('.world-box'), 'embed-widget-market-overview.js', {
          colorTheme: TV_THEME(), dateRange: '1D', showChart: false, locale: 'en', width: '100%', height: 300,
          isTransparent: false, showSymbolLogo: true, showFloatingTooltip: true,
          tabs: [{ title: g.title, symbols: g.symbols.map(([sym, name]) => ({ s: sym, d: name })), originalTitle: g.title }]
        });
      });
      document.getElementById('toolOverlay').classList.add('open');
    }

    function openToolFull(id) {
      if (id === 'world') { openWorld(); return; }
      if (id === 'nifty') { openNiftyLinks(); return; }
      const meta = SLIDER_TOOLS.find(t => t.id === id);
      const cfg = TOOL_CFG[id];
      if (!meta || !cfg) return;
      document.getElementById('toolTitle').textContent = meta.title + (id === 'chart' ? '' : ' · ' + TV_STATE.symbol);
      document.getElementById('toolOpenSite').href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(TV_STATE.symbol);
      const box = document.getElementById('toolSlot');
      const h = Math.max(400, window.innerHeight - 60);
      document.getElementById('toolOverlay').classList.add('open');
      tvEmbed(box, cfg.script, cfg.cfg(h));
      watchWidget(box, document.getElementById('toolNote'));
    }
    function openCalcFull() { document.getElementById('calcOverlay').classList.add('open'); }
    function closeCalcFull() { document.getElementById('calcOverlay').classList.remove('open'); }
    function closeToolFull() {
      document.getElementById('toolOverlay').classList.remove('open');
      document.getElementById('toolSlot').innerHTML = '';
    }

    function openCalFull() {
      const cal = document.getElementById('perfCalendar');
      const kpis = document.getElementById('perfKpis');
      if (!cal) return;
      if (!CAL_HOME.parent) { CAL_HOME.parent = cal.parentNode; CAL_HOME.next = cal.nextSibling; }
      if (kpis && !CAL_HOME.kpiParent) { CAL_HOME.kpiParent = kpis.parentNode; CAL_HOME.kpiNext = kpis.nextSibling; }
      const slot = document.getElementById('calFullSlot');
      if (kpis) {
        slot.appendChild(kpis);                       // stat row goes above the grid
        kpis.style.display = 'grid';
        kpis.querySelectorAll('.reveal').forEach(n => n.classList.add('in'));
      }
      slot.appendChild(cal);
      cal.style.display = '';
      document.getElementById('calOverlay').classList.add('open');
      renderDashboard(); // always draw the day grid when the calendar is opened
    }
    function closeCalFull() {
      const cal = document.getElementById('perfCalendar');
      const kpis = document.getElementById('perfKpis');
      if (cal && CAL_HOME.parent) {
        const next = CAL_HOME.next && CAL_HOME.next.parentNode === CAL_HOME.parent ? CAL_HOME.next : null;
        CAL_HOME.parent.insertBefore(cal, next);
        cal.style.display = currentView === 'perf' ? '' : 'none';
      }
      if (kpis && CAL_HOME.kpiParent) {
        const kn = CAL_HOME.kpiNext && CAL_HOME.kpiNext.parentNode === CAL_HOME.kpiParent ? CAL_HOME.kpiNext : null;
        CAL_HOME.kpiParent.insertBefore(kpis, kn);
        kpis.style.display = currentView === 'perf' ? '' : 'none';
      }
      document.getElementById('calOverlay').classList.remove('open');
    }
