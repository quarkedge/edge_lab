    /* Sidebar: open the chosen screen at the top and highlight it */
    function qnMark(key) {
      document.querySelectorAll('[data-qn]').forEach(b => b.classList.toggle('active', b.dataset.qn === key));
    }
    const qnSetView = setView;
    setView = function (v) {
      qnSetView(v);
      document.querySelector('.app-workspace > main').classList.toggle('pf-mode', v === 'broker');
      document.querySelectorAll('.app-workspace > main > [id^="home"]').forEach(n => n.style.display = v === 'perf' ? '' : 'none');
      qnMark(v === 'broker' ? 'bt-' + brokerTab : v);
      if (v === 'broker') document.querySelector('[data-qn^="bt-"]').closest('details').open = true;
    };
    const qnSetTab = setBrokerTab;
    setBrokerTab = function (name) {
      qnSetTab(name);
      el('pfHead').style.display = name === 'portfolio' ? '' : 'none';
      if (currentView === 'broker') {
        qnMark('bt-' + name);
        el('viewHeading').textContent = { portfolio: 'Portfolio & Positions', funds: 'Funds & Margin', trades: 'Past Trades', ledger: 'Ledger' }[name];
      }
    };
    function qnGo(view, tab) {
      if (tab) brokerTab = tab;
      setView(view === 'cal' ? 'perf' : view);
      if (view === 'cal') qnMark('cal');
      (view === 'cal' ? el('perfCalendar') : el('workspace')).scrollIntoView({ behavior: 'smooth' });
      const main = document.querySelector('.app-workspace > main');
      if (view !== 'cal') main.scrollTop = 0;
    }

    setView('perf');
    renderMarketPulse();

    initAuthSystem();
