    /* ===== Instruments view + Platform launcher (added) ===== */
    let instSelected = null;
    let instTab = 'cal';
    function escHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
    function symKey(s) { return String(s || '').trim().toUpperCase(); }
    function pnlColor(v) { return v > 0 ? 'var(--emerald)' : v < 0 ? 'var(--rose)' : 'var(--text-muted)'; }

    function setView(v) {
      currentView = v;
      const perf = v === 'perf', inst = v === 'inst', news = v === 'news', about = v === 'about', tools = v === 'tools', learn = v === 'learn', broker = v === 'broker';
      el('learnView').style.display = learn ? 'block' : 'none';
      el('aboutView').style.display = about ? 'block' : 'none';
      document.querySelectorAll('.tab-about').forEach(b => b.classList.toggle('active', about));
      el('nseChartCard').style.display = inst ? '' : 'none';
      el('toolsView').style.display = tools ? 'block' : 'none';
      el('perfCalendar').style.display = perf ? '' : 'none';
      el('perfKpis').style.display = perf ? '' : 'none';
      el('platformsCard').style.display = perf ? 'none' : '';
      document.querySelectorAll('.discipline-box, .leak-tracker').forEach(n => n.style.display = perf ? 'none' : '');
      el('instView').style.display = inst ? 'block' : 'none';
      el('newsView').style.display = news ? 'block' : 'none';
      el('brokerView').style.display = broker ? 'block' : 'none';
      document.querySelectorAll('.tab-perf').forEach(b => b.classList.toggle('active', perf));
      document.querySelectorAll('.tab-inst').forEach(b => b.classList.toggle('active', inst));
      document.querySelectorAll('.tab-news').forEach(b => b.classList.toggle('active', news));
      document.querySelectorAll('.tab-broker').forEach(b => b.classList.toggle('active', broker));
      el('viewHeading').textContent = perf ? 'Performance Matrix' : inst ? 'Economic Calendar' : about ? 'About Quark' : tools ? 'Tools' : learn ? 'Learning Centre' : broker ? 'Broker account' : 'Market News';
      document.querySelector('.month-selector').style.display = (news || about || learn || broker) ? 'none' : '';
      if (tools) tvOpenTools();
      if (inst) renderInstruments();
      if (news) { renderNewsCats(); updateMarketStatus(); loadNews(false); }
      if (broker) setBrokerTab(brokerTab);
    }

    function selectInstrument(key) { instSelected = key; renderInstruments(); }

    function renderInstruments() {
      const list = document.getElementById('instList');
      if (!list) return;
      const monthTrades = getSelectedMonthTrades();
      const monthBySym = {}, allBySym = {};
      trades.forEach(t => { const k = symKey(t.symbol); if (k) allBySym[k] = (allBySym[k] || 0) + 1; });
      monthTrades.forEach(t => { const k = symKey(t.symbol); if (k) (monthBySym[k] = monthBySym[k] || []).push(t); });

      const keys = Object.keys(allBySym).sort((a, b) => {
        const pa = (monthBySym[a] || []).reduce((s, t) => s + Number(t.pnl), 0), pb = (monthBySym[b] || []).reduce((s, t) => s + Number(t.pnl), 0);
        return (pb - pa) || (allBySym[b] - allBySym[a]) || a.localeCompare(b);
      });
      if (!instSelected || !allBySym[instSelected]) instSelected = keys[0] || null;

      if (!keys.length) {
        list.innerHTML = `<div class="inst-empty">No instruments yet. Log a trade from any calendar day and each symbol you trade shows up here as its own calendar.</div>`;
      } else {
        list.innerHTML = keys.map(k => {
          const g = monthBySym[k] || [];
          const pnl = g.reduce((s, t) => s + Number(t.pnl), 0);
          const safe = escHtml(k);
          return `<button type="button" class="inst-chip ${instSelected === k ? 'active' : ''}" data-key="${safe}" onclick="selectInstrument(this.dataset.key)">
            <span class="inst-name">${safe}</span>
            <span class="inst-sub">${g.length ? g.length + (g.length === 1 ? ' trade' : ' trades') : 'no trades'}</span>
            <span class="inst-pnl" style="color:${pnlColor(pnl)}">${g.length ? formatCurrency(pnl) : '—'}</span>
          </button>`;
        }).join('');
      }
      document.getElementById('instTitleText').textContent = instSelected ? 'Showing' : 'Instruments';
      document.getElementById('instTitleChip').textContent = instSelected || '—';
      renderInstCalendar();
    }

    function renderInstCalendar() {
      const wrap = document.getElementById('instCalendarDays');
      if (!wrap) return;
      const m = parseInt(monthSelect.value), y = parseInt(yearSelect.value);
      wrap.innerHTML = '';
      const match = t => !!instSelected && symKey(t.symbol) === instSelected;

      const startOffset = (new Date(y, m, 1).getDay() + 6) % 7;
      const totalDays = new Date(y, m + 1, 0).getDate();
      let dow = 0, weekNo = 1, wPnl = 0, wCnt = 0, all = [], green = 0, red = 0;

      const addEmpty = () => { const e = document.createElement('div'); e.className = 'day-cell empty'; wrap.appendChild(e); dow++; };
      const addWeek = () => {
        const c = document.createElement('div');
        c.className = 'week-summary-cell';
        c.innerHTML = `<div class="week-label">Week ${weekNo}</div><div class="week-pnl" style="color:${pnlColor(wPnl)}">${wCnt ? formatCurrency(wPnl) : '$0.00'}</div><div class="week-stats">${wCnt} ${wCnt === 1 ? 'trade' : 'trades'}</div>`;
        wrap.appendChild(c);
      };

      for (let i = 0; i < startOffset; i++) addEmpty();

      for (let d = 1; d <= totalDays; d++) {
        const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const dt = trades.filter(t => t.date === key && match(t));
        all = all.concat(dt);
        const pnl = dt.reduce((s, t) => s + Number(t.pnl), 0);
        wPnl += pnl; wCnt += dt.length;

        const cell = document.createElement('div');
        cell.className = 'day-cell' + (key === todayDateKey ? ' today-cell' : '');
        cell.onclick = () => openTradeModal(key);

        let body = '';
        if (dt.length) {
          if (pnl > 0) { cell.classList.add('profit'); green++; }
          else if (pnl < 0) { cell.classList.add('loss'); red++; }
          const chips = [...new Set(dt.map(t => symKey(t.symbol)))].slice(0, 2).map(s => `<span class="ticker-chip">${escHtml(s)}</span>`).join('');
          body = `<div class="day-body"><div class="day-pnl">${formatCurrency(pnl)}</div><div class="day-tickers">${chips}</div></div>`;
        }
        cell.innerHTML = `
          <div class="day-header"><span class="day-number">${d} ${key === todayDateKey ? '<span class="today-pill">Today</span>' : ''}</span>${dt.length ? `<span class="trade-badge">${dt.length}T</span>` : ''}</div>
          ${body}`;
        wrap.appendChild(cell);

        if (++dow === 7) { addWeek(); dow = 0; weekNo++; wPnl = 0; wCnt = 0; }
      }
      if (dow > 0) { while (dow < 7) addEmpty(); addWeek(); }

      // instrument KPIs
      const wins = all.filter(t => Number(t.pnl) > 0), losses = all.filter(t => Number(t.pnl) < 0);
      const gp = wins.reduce((s, t) => s + Number(t.pnl), 0);
      const gl = Math.abs(losses.reduce((s, t) => s + Number(t.pnl), 0));
      const net = all.reduce((s, t) => s + Number(t.pnl), 0);
      const pEl = document.getElementById('iPnl');
      pEl.textContent = formatCurrencyPlain(net);
      pEl.style.color = net > 0 ? 'var(--emerald)' : net < 0 ? 'var(--rose)' : 'var(--text-main)';
      document.getElementById('iPnlSub').textContent = `${all.length} ${all.length === 1 ? 'trade' : 'trades'}`;
      document.getElementById('iWin').textContent = `${all.length ? ((wins.length / all.length) * 100).toFixed(1) : 0}%`;
      document.getElementById('iWinSub').textContent = `${wins.length}W / ${losses.length}L`;
      document.getElementById('iPf').textContent = gl > 0 ? (gp / gl).toFixed(2) : (gp > 0 ? '∞' : '0.00');
      document.getElementById('iPfSub').textContent = `+$${Math.round(gp)} / -$${Math.round(gl)}`;
      document.getElementById('iDays').textContent = `${green} / ${red}`;
    }

    // keep the instruments view in sync whenever the main dashboard re-renders
    const _origRenderDashboard = renderDashboard;
    renderDashboard = function () { _origRenderDashboard(); renderInstruments(); if (currentView === 'news') { renderNewsCats(); if (newsCat === 'mine') loadNews(false); } };

    /* ---- My Platforms: every site is added by the user ---- */
    const SITES_KEY = 'quark_sites_v2', MAX_SITES = 12;
    let sites = [], editingSite = -1;
    function normUrl(raw) {
      let u = String(raw || '').trim(); if (!u) return null;
      if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      try { const x = new URL(u); return (/^https?:$/.test(x.protocol) && !x.username && !x.password && x.hostname.includes('.') && !/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.hostname) && !/\.(local|internal|localhost)$/.test(x.hostname)) ? x.href : null; } catch (e) { return null; }
    }
    function cleanSites(a) { return (Array.isArray(a) ? a : []).filter(s => s && normUrl(s.url)).map(s => ({ name: String(s.name || '').slice(0, 24), url: normUrl(s.url) })).slice(0, MAX_SITES); }
    function loadSites() { let a = []; try { a = JSON.parse(lsGet(SITES_KEY) || lsGet('quark_custom_sites') || '[]'); } catch (e) {} sites = cleanSites(a); }
    function hostOf(u) { return new URL(u).hostname.replace(/^www\./, ''); }
    function persistSites() {
      lsSet(SITES_KEY, JSON.stringify(sites));
      if (currentSessionUser) dbPut(`${currentSessionUser}/sites`, sites).catch(() => console.warn('Could not sync platforms'));
      renderLauncher();
    }
    function renderLauncher() {
      const grid = el('launcherGrid'); if (!grid) return;
      grid.innerHTML = sites.length ? sites.map((s, i) => {
        const h = hostOf(s.url);
        return `<div class="site-row"><a class="launch-btn" href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=128" alt="" loading="lazy"><span>${escHtml(s.name || h)}</span></a>
          <button type="button" class="site-act" title="Edit" aria-label="Edit ${escHtml(s.name || h)}" onclick="openSiteForm(${i})">✎</button>
          <button type="button" class="site-act del" title="Remove" aria-label="Remove ${escHtml(s.name || h)}" onclick="removeSite(${i})">×</button></div>`;
      }).join('') : '<div class="launch-empty">No sites yet. Add the broker, charting or research sites you use and open them in one tap.</div>';
      grid.querySelectorAll('img').forEach(im => im.addEventListener('error', () => { const f = document.createElement('span'); f.className = 'ico-fb'; f.textContent = (im.parentNode.textContent.trim()[0] || '?').toUpperCase(); im.replaceWith(f); }));
      const menu = el('navSitesMenu');
      if (menu) {
        menu.innerHTML = sites.map(s => `<a href="${escHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escHtml(s.name || hostOf(s.url))}<small>${escHtml(hostOf(s.url))}</small></a>`).join('')
          + `<button type="button" onclick="navGo('sites')">${sites.length ? 'Manage platforms' : 'Add your first site'}<small>Saved to your account</small></button>`;
      }
    }
    function openSiteForm(i = -1) {
      if (i < 0 && sites.length >= MAX_SITES) { alert(`You can keep up to ${MAX_SITES} sites. Remove one first.`); return; }
      editingSite = i;
      el('siteName').value = i >= 0 ? sites[i].name : ''; el('siteUrl').value = i >= 0 ? sites[i].url : ''; el('siteErr').textContent = '';
      el('siteForm').style.display = 'flex'; el('siteUrl').focus();
    }
    function closeSiteForm() { editingSite = -1; el('siteForm').style.display = 'none'; }
    function saveSite(e) {
      e.preventDefault();
      const url = normUrl(el('siteUrl').value);
      if (!url) { el('siteErr').textContent = 'Enter a valid website, for example groww.in'; return; }
      if (sites.some((s, i) => i !== editingSite && s.url === url)) { el('siteErr').textContent = 'That site is already in your list.'; return; }
      const site = { name: el('siteName').value.trim().slice(0, 24) || hostOf(url), url };
      if (editingSite >= 0) sites[editingSite] = site; else sites.push(site);
      closeSiteForm(); persistSites();
    }
    function removeSite(i) { if (confirm(`Remove "${sites[i].name}" from your platforms?`)) { sites.splice(i, 1); persistSites(); } }
    loadSites();
    renderLauncher();
    renderInstruments();
  
    /* ===== Navbar helpers (added) ===== */
    function toggleNavItem(btn) {
      const item = btn.closest('.nav-item');
      const wasOpen = item.classList.contains('open');
      document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open'));
      if (!wasOpen) item.classList.add('open');
    }
    document.addEventListener('click', e => { if (!e.target.closest('.nav-item')) document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open')); });
    function navGo(target) {
      document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open'));
      document.getElementById('siteNav').classList.remove('menu-open');
      if (target === 'inst' || target === 'perf') setView(target);
      if (target === 'news') setView('news');
      if (target === 'tools') openPicker();
      if (target === 'learn') setView('learn');
      if (target === 'broker') setView('broker');
      if (target === 'about') setView('about');
      if (target === 'sites') { if (currentView === 'perf') setView('inst'); setTimeout(() => { el('platformsCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); openSiteForm(); }, 450); }
      document.getElementById('workspace').scrollIntoView({ behavior: 'smooth' });
      if (target === 'audit') setTimeout(() => { const b = document.getElementById('openAiReportBtn'); if (b) b.click(); }, 500);
    }
