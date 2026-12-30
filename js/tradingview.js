    // ===== Tools & charts (TradingView widgets) =====
    const TV_STATE = { symbol: 'NSE:NIFTY', interval: 'D' };
    const TV_TA = { '1': '1m', '5': '5m', '15': '15m', '60': '1h', 'D': '1D', 'W': '1W', 'M': '1M' };
    let TV_BUILT = false;

    function tvNormalize(raw, exchange) {
      const s = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!s) return '';
      if (s.indexOf(':') > -1) return s;
      const alias = { NIFTY: 'NSE:NIFTY', BANKNIFTY: 'NSE:BANKNIFTY', SENSEX: 'BSE:SENSEX', GOLD: 'TVC:GOLD', SILVER: 'TVC:SILVER', BTC: 'BITSTAMP:BTCUSD', BITCOIN: 'BITSTAMP:BTCUSD', ETH: 'BITSTAMP:ETHUSD' };
      return alias[s] || (exchange + ':' + s);
    }

    function tvEmbed(container, script, cfg) {
      container.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'tradingview-widget-container';
      box.style.width = '100%';
      box.style.height = '100%';
      const inner = document.createElement('div');
      inner.className = 'tradingview-widget-container__widget';
      box.appendChild(inner);
      const s = document.createElement('script');
      s.type = 'text/javascript';
      s.async = true;
      s.src = 'https://s3.tradingview.com/external-embedding/' + script;
      s.textContent = JSON.stringify(cfg);
      box.appendChild(s);
      container.appendChild(box);
    }

    const TV_THEME = () => (document.querySelector('[data-theme="light"]') ? 'light' : 'dark');
    const TV_RENDER = {
      'tv-ticker': c => tvEmbed(c, 'embed-widget-ticker-tape.js', {
        symbols: [
          { proName: 'NSE:NIFTY', title: 'Nifty 50' }, { proName: 'NSE:BANKNIFTY', title: 'Bank Nifty' },
          { proName: 'BSE:SENSEX', title: 'Sensex' }, { proName: 'TVC:GOLD', title: 'Gold' },
          { proName: 'BITSTAMP:BTCUSD', title: 'Bitcoin' }, { proName: 'NASDAQ:AAPL', title: 'Apple' }
        ], showSymbolLogo: true, isTransparent: true, displayMode: 'adaptive', colorTheme: TV_THEME(), locale: 'en'
      }),
      'tv-chart': c => tvEmbed(c, 'embed-widget-advanced-chart.js', {
        width: '100%', height: 560, symbol: TV_STATE.symbol, interval: TV_STATE.interval,
        timezone: 'Asia/Kolkata', theme: TV_THEME(), style: '1', locale: 'en',
        allow_symbol_change: true, withdateranges: true, save_image: true, hide_side_toolbar: false, hide_top_toolbar: false, studies: ['RSI@tv-basicstudies', 'MACD@tv-basicstudies', 'MASimple@tv-basicstudies', 'BB@tv-basicstudies', 'Volume@tv-basicstudies'],
        support_host: 'https://www.tradingview.com'
      }),
      'tv-ta': c => tvEmbed(c, 'embed-widget-technical-analysis.js', {
        interval: TV_TA[TV_STATE.interval] || '1D', width: '100%', height: 450,
        symbol: TV_STATE.symbol, showIntervalTabs: true, displayMode: 'single', isTransparent: true,
        locale: 'en', colorTheme: TV_THEME()
      }),
      'tv-profile': c => tvEmbed(c, 'embed-widget-symbol-profile.js', {
        width: '100%', height: 450, symbol: TV_STATE.symbol, colorTheme: TV_THEME(), isTransparent: true, locale: 'en'
      }),
      'tv-fin': c => tvEmbed(c, 'embed-widget-financials.js', {
        width: '100%', height: 500, symbol: TV_STATE.symbol, colorTheme: TV_THEME(), displayMode: 'regular', isTransparent: true, locale: 'en'
      }),
      'tv-events': c => tvEmbed(c, 'embed-widget-events.js', {
        width: '100%', height: 500, colorTheme: TV_THEME(), isTransparent: true, locale: 'en',
        importanceFilter: '-1,0,1', countryFilter: 'in,us'
      }),
      'tv-overview': c => tvEmbed(c, 'embed-widget-market-overview.js', {
        colorTheme: TV_THEME(), dateRange: '12M', showChart: true, locale: 'en', width: '100%', height: 500,
        isTransparent: true, showSymbolLogo: true, showFloatingTooltip: true,
        tabs: [
          { title: 'India', symbols: [{ s: 'NSE:NIFTY', d: 'Nifty 50' }, { s: 'NSE:BANKNIFTY', d: 'Bank Nifty' }, { s: 'BSE:SENSEX', d: 'Sensex' }], originalTitle: 'India' },
          { title: 'Stocks', symbols: [{ s: 'NSE:RELIANCE', d: 'Reliance' }, { s: 'NSE:TCS', d: 'TCS' }, { s: 'NSE:HDFCBANK', d: 'HDFC Bank' }, { s: 'NSE:INFY', d: 'Infosys' }], originalTitle: 'Stocks' },
          { title: 'Crypto', symbols: [{ s: 'BITSTAMP:BTCUSD', d: 'Bitcoin' }, { s: 'BINANCE:ETHUSDT', d: 'Ethereum' }], originalTitle: 'Crypto' }
        ]
      }),
      'tv-screener': c => tvEmbed(c, 'embed-widget-screener.js', {
        width: '100%', height: 600, market: 'india', defaultColumn: 'overview', defaultScreen: 'most_capitalized',
        showToolbar: true, colorTheme: TV_THEME(), isTransparent: true, locale: 'en'
      }),
      'tv-forex': c => tvEmbed(c, 'embed-widget-forex-cross-rates.js', {
        width: '100%', height: 400, currencies: ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED'],
        isTransparent: true, colorTheme: TV_THEME(), locale: 'en'
      })
    };

    function tvRender(id) { const c = document.getElementById(id); if (c && TV_RENDER[id]) TV_RENDER[id](c); }
    function tvOpenTools() {
      if (TV_BUILT) return;
      TV_BUILT = true;
      if (!('IntersectionObserver' in window)) { Object.keys(TV_RENDER).forEach(tvRender); return; }
      const io = new IntersectionObserver((entries) => {
        entries.forEach(en => { if (en.isIntersecting) { io.unobserve(en.target); tvRender(en.target.id); } });
      }, { rootMargin: '250px' });
      Object.keys(TV_RENDER).forEach(id => { const el = document.getElementById(id); if (el) io.observe(el); });
    }
    function tvSetSymbol(sym) {
      TV_STATE.symbol = sym;
      document.getElementById('tvCurrentLabel').textContent = sym;
      document.getElementById('tvOpenSite').href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(sym);
      ['tv-chart', 'tv-ta', 'tv-profile', 'tv-fin'].forEach(tvRender);
    }
    function tvSetFromInput() {
      const input = document.getElementById('tvSymbol');
      const sym = tvNormalize(input.value, document.getElementById('tvExchange').value);
      if (!sym) return;
      input.value = '';
      tvSetSymbol(sym);
    }
    function tvSetInterval(v) {
      TV_STATE.interval = v;
      document.getElementById('tvInterval').value = v;
      document.getElementById('fullInterval').value = v;
      tvRender('tv-chart');
      tvRender('tv-ta');
    }

    /* Full-screen chart, inside this same page */
    function fullDraw() {
      document.getElementById('fullTitle').textContent = TV_STATE.symbol;
      watchWidget(document.getElementById('fullChart'), document.getElementById('fullNote'));
      tvEmbed(document.getElementById('fullChart'), 'embed-widget-advanced-chart.js', {
        width: '100%', height: Math.max(400, window.innerHeight - 60), symbol: TV_STATE.symbol, interval: TV_STATE.interval,
        timezone: 'Asia/Kolkata', theme: TV_THEME(), style: '1', locale: 'en',
        allow_symbol_change: true, withdateranges: true, save_image: true, hide_side_toolbar: false, hide_top_toolbar: false, studies: ['RSI@tv-basicstudies', 'MACD@tv-basicstudies', 'MASimple@tv-basicstudies', 'BB@tv-basicstudies', 'Volume@tv-basicstudies'],
        support_host: 'https://www.tradingview.com'
      });
    }
    function tvOpenFull() {
      document.getElementById('fullInterval').value = TV_STATE.interval;
      document.getElementById('fullOverlay').classList.add('open');
      fullDraw();
    }
    function tvCloseFull() {
      document.getElementById('fullOverlay').classList.remove('open');
      document.getElementById('fullChart').innerHTML = '';
    }
    function fullGo() {
      const sym = tvNormalize(document.getElementById('fullSymbol').value, 'NSE');
      if (!sym) return;
      document.getElementById('fullSymbol').value = '';
      tvSetSymbol(sym);
      fullDraw();
    }
