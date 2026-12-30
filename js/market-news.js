    /* ===== Market News (added) ===== */
    const RSS2JSON_API_KEY = '';      // optional rss2json.com key (raises the fallback from 10 to 40 headlines)
    const NEWS_TTL = 10 * 60 * 1000;
    let newsCat = 'top', newsItems = [], newsReq = 0, newsUpdatedAt = null, visibleNews = [];
    const NEWS_CATS = [['top', 'Top stories'], ['idx', 'Nifty & Bank Nifty'], ['stocks', 'Stocks in focus'], ['results', ''], ['global', 'Global cues'], ['macro', 'Economy & RBI'], ['comm', 'Commodities & rupee'], ['ipo', 'IPOs'], ['crypto', 'Crypto'], ['mine', '🎯 My symbols'], ['saved', '🔖 Saved']];
    let newsLimit = 25, newsError = '';
    function moreNews() { newsLimit += 25; renderNewsList(); }
    function readJ(k, d) { try { const v = JSON.parse(lsGet(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function mySyms() { const c = {}; trades.forEach(t => { const s = symKey(t.symbol).split(/\s+/)[0]; if (s.length >= 3 && !/^\d+$/.test(s)) c[s] = (c[s] || 0) + 1; }); const k = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 6); readJ('quark_watchlist', []).forEach(s => { if (!k.includes(s) && k.length < 10) k.push(s); }); return k; }

    function resultsQuarter() {
      const d = new Date(), m = d.getMonth() + 1, y = d.getFullYear();
      let q, fy;
      if (m <= 3) { q = 3; fy = y; } else if (m <= 6) { q = 4; fy = y; } else if (m <= 9) { q = 1; fy = y + 1; } else { q = 2; fy = y + 1; }
      return `Q${q} FY${String(fy % 100).padStart(2, '0')}`;
    }

    function newsSpec(cat) {
      // Each section runs several searches in parallel and merges them, with wider time windows
      const S = {
        top: [['Sensex Nifty Indian stock market', 'Indian stock market today', 'BSE NSE stocks news'], '3d'],
        idx: [['Nifty Bank Nifty outlook levels', 'Nifty market outlook today', 'Bank Nifty news today'], '3d'],
        stocks: [['stocks in focus India buzzing', 'NSE BSE shares news today', 'stock market India companies news'], '3d'],
        results: [[resultsQuarter() + ' results India net profit', 'quarterly results India companies earnings', 'company earnings India profit'], '14d'],
        global: [['global cues Wall Street Fed crude dollar Asian markets', 'Wall Street overnight Asia markets', 'Fed rate outlook markets'], '3d'],
        macro: [['RBI inflation GDP India economy', 'RBI policy India banks loans', 'India economy news'], '7d'],
        comm: [['crude oil gold silver rupee dollar', 'rupee dollar forex India', 'gold silver price India today'], '3d'],
        ipo: [['IPO India subscription listing', 'IPO GMP India upcoming', 'SME IPO India'], '14d'],
        crypto: [['bitcoin ethereum crypto market', 'crypto news today'], '3d']
      };
      if (cat === 'mine') { const m = mySyms().slice(0, 6); const qs = [m.slice(0, 3), m.slice(3, 6)].filter(c => c.length).map(c => '(' + c.join(' OR ') + ') share news India'); return qs.length ? { qs, when: '3d' } : null; }
      return S[cat] ? { qs: S[cat][0], when: S[cat][1] } : null;
    }

    function stripTitle(raw) {
      let title = String(raw || '').trim(), source = '';
      const i = title.lastIndexOf(' - ');
      if (i > 20) { source = title.slice(i + 3).trim(); title = title.slice(0, i).trim(); }
      return { title, source };
    }
    function makeItem(rawTitle, link, dateStr, source) {
      const t = stripTitle(rawTitle);
      const ts = Date.parse(dateStr);
      if (!t.title || !/^https?:\/\//i.test(link || '')) return null;
      return { title: t.title, source: (source || t.source || '').trim(), link, ts: isFinite(ts) ? ts : 0 };
    }
    function parseRss(xml) {
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      if (doc.querySelector('parsererror')) return [];
      const txt = (el, tag) => { const n = el.getElementsByTagName(tag)[0]; return n ? n.textContent : ''; };
      return Array.from(doc.getElementsByTagName('item')).map(it => makeItem(txt(it, 'title'), txt(it, 'link'), txt(it, 'pubDate'), txt(it, 'source'))).filter(Boolean);
    }
    function fetchTimeout(url, ms) {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
      return fetch(url, { signal: c.signal }).finally(() => clearTimeout(t));
    }
    // Your own news relay (Cloudflare Worker). Paste its URL here, e.g. 'https://quark-news.yourname.workers.dev'. Leave '' to use the public relays only.
    const NEWS_WORKER_URL = 'https://quark-news.armaanpandey010726.workers.dev';
    const PROXIES = [u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u), u => 'https://corsproxy.io/?url=' + encodeURIComponent(u), u => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u)];
    function rssUrl(q, when) { return `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:' + when)}&hl=en-IN&gl=IN&ceid=IN:en`; }
    async function fetchOneFeed(rss) {
      if (NEWS_WORKER_URL) {   // fast path: your own relay, with a timestamp so the browser never reuses an old copy
        try {
          const r = await fetchTimeout(NEWS_WORKER_URL + '/?rss=' + encodeURIComponent(rss) + '&t=' + Date.now(), 7000);
          if (r.ok) { const items = parseRss(await r.text()); if (items.length) return items; }
        } catch (e) {}
      }
      try {   // race all relays, first good answer wins
        return await Promise.any(PROXIES.map(async p => {
          const r = await fetchTimeout(p(rss), 6000); if (!r.ok) throw new Error('relay');
          const items = parseRss(await r.text()); if (!items.length) throw new Error('empty'); return items;
        }));
      } catch (e) {}
      const r2 = await fetchTimeout('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(rss) + (RSS2JSON_API_KEY ? '&count=40&api_key=' + encodeURIComponent(RSS2JSON_API_KEY) : ''), 8000);
      const j = await r2.json();
      if (j.status !== 'ok' || !Array.isArray(j.items)) throw new Error('feed error');
      return j.items.map(i => makeItem(i.title, i.link, String(i.pubDate || '').replace(' ', 'T') + 'Z', '')).filter(Boolean);
    }
    async function fetchFeedItems(spec) {
      // run every query for the section in parallel; one quiet query no longer empties the list
      const settled = await Promise.allSettled(spec.qs.slice(0, 2).map(q => fetchOneFeed(rssUrl(q, spec.when))));
      settled.forEach((x, n) => { if (x.status === 'rejected') console.warn('[news] query failed:', spec.qs[n], x.reason); });
      const items = settled.filter(x => x.status === 'fulfilled').flatMap(x => x.value);
      if (!items.length) throw new Error('no headlines returned (all feeds failed; see browser console)');
      return items;
    }
    const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'after', 'amid', 'over', 'today', 'live', 'updates', 'update', 'stock', 'stocks', 'share', 'shares']);
    function toks(t) { return new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))); }
    function dedupe(items) {   // merge the same story reported by several outlets
      const out = []; items.sort((a, b) => b.ts - a.ts);
      for (const it of items) {
        const tk = toks(it.title);
        const dup = out.find(o => { let n = 0; tk.forEach(w => { if (o._t.has(w)) n++; }); return n >= 4 && n / Math.min(tk.size, o._t.size) >= 0.7; });
        if (dup) { if (it.source && it.source !== dup.source && !dup.also.includes(it.source) && dup.also.length < 3) dup.also.push(it.source); }
        else { it._t = tk; it.also = []; out.push(it); }
      }
      return out;
    }
    const ck = c => 'quark_news_v3_' + c + (c === 'mine' ? '_' + mySyms().join('') : '');

    function setRefreshing(on) {
      const b = el('newsRefreshBtn'); if (!b) return;
      b.disabled = on; b.textContent = on ? '⟳ Refreshing…' : '⟳ Refresh';
    }
    async function loadNews(force) {
      const list = el('newsList'); if (!list) return;
      const note = el('newsNote'); note.style.display = 'none';
      if (newsCat === 'saved') { newsItems = Object.values(readJ('quark_news_saved', {})).sort((a, b) => b.ts - a.ts); newsUpdatedAt = null; renderNewsList(); return; }
      const spec = newsSpec(newsCat);
      if (!spec) { newsItems = []; newsUpdatedAt = null; list.innerHTML = '<div class="news-empty">Log a trade first. Headlines for the symbols you trade appear here.</div>'; el('newsUpdated').textContent = ''; return; }
      const cached = readJ(ck(newsCat), null), fresh = cached && Date.now() - cached.t < NEWS_TTL;
      if (cached) { newsItems = cached.items; newsUpdatedAt = cached.t; renderNewsList(); if (fresh && !force) return; }
      else { newsItems = []; list.innerHTML = '<div class="news-skel"></div>'.repeat(6); }
      const id = ++newsReq, cat = newsCat; newsError = ''; setRefreshing(true);
      try {
        const items = dedupe(await fetchFeedItems(spec)).slice(0, 150);
        lsSet(ck(cat), JSON.stringify({ t: Date.now(), items: items.map(({ _t, ...r }) => r) }));
        if (id !== newsReq || cat !== newsCat) return;
        newsItems = items; newsUpdatedAt = Date.now(); renderNewsList();
      } catch (err) {
        if (id !== newsReq || cat !== newsCat) return;
        console.warn('[news] refresh failed:', err); newsError = err.message;
        if (cached) { note.textContent = 'Could not refresh the news (' + err.message + '). Showing headlines saved on this device.'; note.style.display = 'block'; }
        else list.innerHTML = '<div class="news-empty">Could not load headlines (' + escHtml(err.message) + ').<br>The feed uses free public relays that are sometimes busy.<br><button type="button" class="nav-btn-ghost" onclick="loadNews(true)">Try again</button></div>';
      } finally { if (id === newsReq) setRefreshing(false); }
    }

    const NEWS_TAGS = [
      [/\bfed\b|federal reserve|fomc|powell/i, 'Fed'],
      [/crude|brent|opec|\boil\b/i, 'Crude'],
      [/\bfii\b|\bfpi\b|\bdii\b|foreign (institutional|portfolio)/i, 'FII/DII'],
      [/\brbi\b|repo rate|monetary policy/i, 'RBI'],
      [/\bq[1-4]\s?fy\s?\d{2}\b|results|earnings|net profit|quarter|\bq[1-4]\b/i, 'Results'],
      [/\bipo\b|listing/i, 'IPO'],
      [/rupee|dollar|\busd\b|forex/i, 'Rupee/USD'],
      [/\bgold\b|silver/i, 'Metals'],
      [/tariff|trade deal|sanction|\bwar\b|geopolit/i, 'Geopolitics']
    ];
    function userSymbols() {
      const set = new Set();
      trades.forEach(t => { const s = symKey(t.symbol); if (!s) return; const w = s.split(/\s+/)[0]; if (w.length >= 3 && !/^\d+$/.test(w)) set.add(w); });
      wlList().forEach(s => set.add(s));
      return Array.from(set);
    }
    function timeAgo(ts) {
      if (!ts) return '';
      const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
      if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
      const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
      return Math.round(h / 24) + ' d ago';
    }
    function dayLabel(ts) {
      if (!ts) return 'Earlier';
      const d = new Date(ts), t = new Date();
      const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      const diff = Math.round((day(t) - day(d)) / 86400000);
      if (diff <= 0) return 'Today'; if (diff === 1) return 'Yesterday';
      return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    }

    const SENT_BULL = /\b(surge|surges|rally|rallies|jump|jumps|gain|gains|rise|rises|soar|soars|record high|beat|beats|upgrade|buy|bullish|up|higher)\b/i;
    const SENT_BEAR = /\b(fall|falls|slump|slumps|drop|drops|plunge|plunges|crash|selloff|sell-off|slide|slides|loss|losses|miss|misses|downgrade|sell|bearish|down|lower|tumble|tumbles|tank|tanks)\b/i;
    function sentimentOf(t) {
      const b = SENT_BULL.test(t), r = SENT_BEAR.test(t);
      if (b && !r) return { k: 'bull', l: '▲ Bullish' };
      if (r && !b) return { k: 'bear', l: '▼ Bearish' };
      return { k: 'neutral', l: '● Neutral' };
    }
    const TICKER_MAP = [[/\breliance\b|\bjio\b/i, 'Reliance'], [/\btcs\b/i, 'TCS'], [/\binfosys\b|\binfy\b/i, 'Infosys'], [/\bhdfc\b/i, 'HDFC'], [/\bicici\b/i, 'ICICI'], [/\bsbi\b/i, 'SBI'], [/\bitc\b/i, 'ITC'], [/\bntpc\b/i, 'NTPC'], [/tata motors/i, 'Tata Motors'], [/\bwipro\b/i, 'Wipro'], [/\badani\b/i, 'Adani'], [/\bzomato\b/i, 'Zomato'], [/\bpaytm\b/i, 'Paytm'], [/airtel/i, 'Airtel'], [/bajaj finance/i, 'Bajaj Finance'], [/\bnifty\b/i, 'Nifty'], [/sensex/i, 'Sensex']];
    function tickersOf(t) { const out = []; TICKER_MAP.forEach(([re, l]) => { if (out.length < 3 && re.test(t) && !out.includes(l)) out.push(l); }); return out; }
    const WHY = { 'Fed': 'Global rate signals can move Indian markets and the rupee.', 'Crude': 'Oil prices affect inflation, fuel costs and energy stocks.', 'FII/DII': 'Institutional flows often set the day\'s direction.', 'RBI': 'Rate and policy decisions affect banks, loans and bonds.', 'Results': 'Earnings can move a stock sharply on the day they are announced.', 'IPO': 'New listings add supply and can swing sentiment in the sector.', 'Rupee/USD': 'Currency moves change export earnings and import costs.', 'Metals': 'Gold and silver often rise when investors seek safety.', 'Geopolitics': 'Trade and conflict news can shift risk appetite quickly.' };
    function whyLine(tags) { return tags.length ? 'Context: ' + (WHY[tags[0]] || '') : ''; }
    function wlList() { return readJ('quark_watchlist', []); }
    function wlAddFromInput() {
      const v = (el('wlInput').value || '').toUpperCase().replace(/[^A-Z0-9&-]/g, '').trim();
      if (v.length < 2) return;
      const l = wlList(); if (!l.includes(v) && l.length < 15) l.push(v);
      lsSet('quark_watchlist', JSON.stringify(l)); el('wlInput').value = ''; renderNewsList();
    }
    function wlRemove(i) { const l = wlList(); l.splice(i, 1); lsSet('quark_watchlist', JSON.stringify(l)); renderNewsList(); }
    function savedSearches() { return readJ('quark_saved_searches', []); }
    function saveCurrentSearch() {
      const q = (el('newsSearch').value || '').trim(); if (!q) return;
      const l = savedSearches(); if (!l.includes(q) && l.length < 8) l.push(q);
      lsSet('quark_saved_searches', JSON.stringify(l)); renderNewsList();
    }
    function applySavedSearch(i) { el('newsSearch').value = savedSearches()[i] || ''; renderNewsList(); }
    function removeSavedSearch(i) { const l = savedSearches(); l.splice(i, 1); lsSet('quark_saved_searches', JSON.stringify(l)); renderNewsList(); }
    const PM_ITEMS = ['Read global cues', 'Check my watchlist news', 'Set my max loss for the day', 'Write one plan for the first trade'];
    function pmKey() { return 'quark_pm_' + new Date().toLocaleDateString(); }
    function pmToggle(i, on) { const st = readJ(pmKey(), {}); st[i] = !!on; lsSet(pmKey(), JSON.stringify(st)); renderNewsTools(); }
    function renderNewsTools() {
      const st = readJ(pmKey(), {}), done = PM_ITEMS.filter((_, i) => st[i]).length;
      el('pmList').innerHTML = PM_ITEMS.map((t, i) => `<label class="pm-item ${st[i] ? 'done' : ''}"><input type="checkbox" ${st[i] ? 'checked' : ''} onchange="pmToggle(${i}, this.checked)"><span>${escHtml(t)}</span></label>`).join('');
      el('pmCount').textContent = done + ' of ' + PM_ITEMS.length;
      el('wlList').innerHTML = wlList().length ? '<div class="chip-row">' + wlList().map((s, i) => `<span class="news-tk">${escHtml(s)}<span class="x" onclick="wlRemove(${i})" title="Remove">×</span></span>`).join('') + '</div>' : '<div class="ai-sub">Add symbols you follow. Their headlines are marked ★ and included in "Only my symbols".</div>';
      const ss = savedSearches();
      el('ssList').innerHTML = ss.length ? '<div class="chip-row">' + ss.map((q, i) => `<span class="news-tk" onclick="applySavedSearch(${i})">${escHtml(q)}<span class="x" onclick="event.stopPropagation();removeSavedSearch(${i})" title="Remove">×</span></span>`).join('') + '</div>' : '<div class="ai-sub">Type in the search box, then press ★ Save search to reuse it.</div>';
    }

    function newsRelevance(i, mine) {
      const title = (i.title || '').toLowerCase();
      let score = 0;
      if (mine.some(sym => title.toUpperCase().replace(/\s+/g, '').includes(sym))) score += 8;
      if (/results|earnings|profit|loss|guidance|order win|merger|acquisition|rbi|repo rate|inflation|fii|fpi|sebi| sebi | nse | bse |nifty|sensex|bank nifty|ban on|probe|fraud|default|downgrade|upgrade|record high|record low/i.test(title)) score += 3;
      if (/breaking|just in|announces|approved|cuts rate|raises rate|surges|plunges|crashes|jumps|falls sharply/i.test(title)) score += 2;
      const ageHours = i.ts ? Math.max(0, (Date.now() - i.ts) / 3600000) : 72;
      score += Math.max(0, 4 - Math.min(ageHours, 96) / 24);
      return score;
    }
    function renderNewsList() {
      const list = el('newsList'); if (!list) return;
      const q = (el('newsSearch').value || '').trim().toLowerCase(), age = +el('newsAge').value, only = el('newsMineOnly').checked, newOnly = el('newsNewOnly').checked;
      const sort = el('newsSort') ? el('newsSort').value : 'latest';
      const mine = userSymbols(), read = readJ('quark_news_read', {}), saved = readJ('quark_news_saved', {});
      const hitOf = i => { const f = i.title.toUpperCase().replace(/\s+/g, ''); return mine.find(s => f.includes(s)); };
      renderNewsTools();
      const items = newsItems.filter(i => (!q || (i.title + ' ' + i.source).toLowerCase().includes(q)) && (!age || !i.ts || Date.now() - i.ts < age * 3600000) && (!only || hitOf(i)) && (!newOnly || !read[i.link]));
      items.sort((a,b) => sort === 'relevant' ? newsRelevance(b,mine) - newsRelevance(a,mine) || (b.ts||0)-(a.ts||0) : (b.ts||0)-(a.ts||0));
      visibleNews = items; const shown = items.slice(0, newsLimit);
      el('newsUpdated').textContent = newsUpdatedAt ? `Updated ${timeAgo(newsUpdatedAt)} · ${items.length} of ${newsItems.length} stories` : (newsCat === 'saved' ? `${newsItems.length} saved` : '');
      if (!items.length) {
        let msg;
        if (newsCat === 'saved') msg = 'Nothing saved yet. Tap the bookmark on any story to keep it here.';
        else if (q || age || only || newOnly) msg = 'No stories match your filters.';
        else if (newsError) msg = 'Could not load headlines (' + escHtml(newsError) + ').<br>The feed uses free public relays that are sometimes busy.<br><button type="button" class="nav-btn-ghost" onclick="loadNews(true)">Try again</button>';
        else if (!newsUpdatedAt) msg = 'Loading headlines…';
        else msg = 'No fresh headlines for this section right now. Try another section or refresh later.';
        list.innerHTML = '<div class="news-empty">' + msg + '</div>'; return;
      }
      let html = '', last = '';
      shown.forEach((i, n) => {
        const dl = dayLabel(i.ts); if (dl !== last) { html += `<div class="news-day">${escHtml(dl)}</div>`; last = dl; }
        const tags = []; NEWS_TAGS.forEach(([re, label]) => { if (tags.length < 3 && re.test(i.title)) tags.push(label); });
        const hit = hitOf(i), sent = sentimentOf(i.title), tks = tickersOf(i.title), why = whyLine(tags);
        html += `<article class="news-item ${hit ? 'mine' : ''} ${read[i.link] ? 'read' : ''}">
          <a class="news-title" href="${escHtml(i.link)}" target="_blank" rel="noopener noreferrer" data-n="${n}" title="${escHtml((i.source || 'Unknown source') + ' · ' + timeAgo(i.ts))}">${escHtml(i.title)}</a>${why ? `<div class="news-why">${escHtml(why)}</div>` : ''}
          <div class="news-meta">${i.source ? `<span class="news-src">${escHtml(i.source)}</span>·` : ''}<span>${escHtml(timeAgo(i.ts))}</span>
            ${i.also && i.also.length ? `<span class="news-also">also ${escHtml(i.also.join(', '))}</span>` : ''}
            ${hit ? `<span class="news-tag mine">★ ${escHtml(hit)}</span>` : ''}<span class="news-tag sent-${sent.k}">${sent.l}</span>${tags.map(t => `<span class="news-tag">${escHtml(t)}</span>`).join('')}${tks.map(t => `<button type="button" class="news-tk" data-tk="${escHtml(t)}" title="Show headlines about ${escHtml(t)}">${escHtml(t)}</button>`).join('')}
            <button type="button" class="news-save ${saved[i.link] ? 'on' : ''}" data-n="${n}" title="Save for later" aria-label="Save for later">${svgIcon('bookmark')}</button></div>
        </article>`;
      });
      if (items.length > shown.length) html += `<button type="button" class="nav-btn-ghost news-more" onclick="moreNews()">Show ${Math.min(25, items.length - shown.length)} more (${items.length - shown.length} left)</button>`;
      list.innerHTML = html;
    }
    el('newsList').addEventListener('click', ev => {
      const tkb = ev.target.closest('.news-tk');
      if (tkb) { el('newsSearch').value = tkb.dataset.tk; renderNewsList(); return; }
      const b = ev.target.closest('.news-save'), a = ev.target.closest('.news-title');
      const it = visibleNews[+((b || a) && (b || a).dataset.n)]; if (!it) return;
      if (a) { const r = readJ('quark_news_read', {}); r[it.link] = 1; const ks = Object.keys(r); if (ks.length > 400) delete r[ks[0]]; lsSet('quark_news_read', JSON.stringify(r)); a.closest('.news-item').classList.add('read'); }
      if (b) {
        const s = readJ('quark_news_saved', {});
        if (s[it.link]) delete s[it.link]; else { const { _t, ...c } = it; s[it.link] = c; }
        lsSet('quark_news_saved', JSON.stringify(s));
        if (newsCat === 'saved') loadNews(false); else b.classList.toggle('on');
      }
    });
    function renderNewsCats() {
      const box = el('newsCats'); if (!box) return;
      box.innerHTML = NEWS_CATS.map(([id, l]) => `<button type="button" class="news-cat ${newsCat === id ? 'active' : ''}" onclick="setNewsCat('${id}')">${escHtml(l || resultsQuarter() + ' results')}</button>`).join('');
    }
    function setNewsCat(c) { newsCat = c; newsLimit = 25; renderNewsCats(); loadNews(false); }

    function updateMarketStatus() {
      const el = document.getElementById('mktStatus');
      if (!el) return;
      const ist = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const day = ist.getDay(), mins = ist.getHours() * 60 + ist.getMinutes();
      let txt, dot;
      if (day === 0 || day === 6) { txt = 'NSE closed (weekend)'; dot = 'off'; }
      else if (mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30) { txt = 'NSE open'; dot = 'open'; }
      else if (mins >= 9 * 60 && mins < 9 * 60 + 15) { txt = 'NSE pre-open'; dot = 'pre'; }
      else { txt = 'NSE closed'; dot = 'off'; }
      el.innerHTML = '<span class="mkt-dot ' + dot + '" aria-hidden="true"></span>' + txt + ' · IST ' + ist.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    setInterval(() => {
      if (currentView !== 'news') return;
      updateMarketStatus();
      if (newsCat !== 'saved' && (!newsUpdatedAt || Date.now() - newsUpdatedAt > NEWS_TTL)) loadNews(true); else renderNewsList();
    }, 60000);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      tradeModalOverlay.style.display = 'none'; aiModalOverlay.style.display = 'none'; lightboxOverlay.style.display = 'none';
      authGateOverlay.style.display = 'none';
      resetFormState(); closeProfileDropdown();
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#profileWrapper')) closeProfileDropdown(); });
