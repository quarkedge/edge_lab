    // Declare shared view helpers before any early initialization code uses them.
    let currentView = 'perf';
    const el = id => document.getElementById(id);
    const MASTER_FIREBASE_URL = "https://quark-journal-default-rtdb.firebaseio.com";

    /* =====================================================================
       SETUP — Google / Apple sign-in (real, via Firebase Authentication)
       1. Firebase console > Project settings > Your apps > Web app > copy the config below.
       2. Authentication > Sign-in method > enable Google (free) and/or Apple (needs an Apple Developer account).
       3. Authentication > Settings > Authorized domains > add the domain where this site is hosted.
       4. Social login does NOT work when this file is opened directly (file://). Host it (Netlify, GitHub Pages, Firebase Hosting) or run on localhost.
       5. DEPLOY database.rules.json (included) so every account can only touch its own data. These older rules, for social accounts can only read/write their own data
          (test them in the Rules Playground first; password accounts keep working as before):
          { "rules": { "quark_vault": { "users": { "$u": {
              ".read":  "!$u.beginsWith('fb_') || (auth != null && $u === 'fb_' + auth.uid)",
              ".write": "!$u.beginsWith('fb_') || (auth != null && $u === 'fb_' + auth.uid)" } } } } }
       ===================================================================== */
    // projectId and authDomain below are inferred from your database URL. Verify them in the console, then paste apiKey and appId.
    // Until apiKey is filled in, the Google / Apple buttons stay hidden so visitors never see a setup error.
    // apiKey is public by design. Restrict it to your domain in Google Cloud > APIs & Services > Credentials.
    const FIREBASE_WEB_CONFIG = { apiKey: 'AIzaSyCuqvtB-KoFDgzuKPtvUbh6LDIvjA62WAw', authDomain: 'quark-journal.firebaseapp.com', projectId: 'quark-journal', appId: '1:914889019168:web:092775bc0a54ccb7265145' };
    // Shared read-only config for the separate modular Firebase AI Logic SDK.
    window.__QUARK_FIREBASE_CONFIG = FIREBASE_WEB_CONFIG;
    // Apple sign-in needs a paid Apple Developer account. Set apple: true only after you configured it in Firebase.
    const SOCIAL_LOGIN = { google: true, apple: false };
    const socialReady = p => !!FIREBASE_WEB_CONFIG.apiKey && !!SOCIAL_LOGIN[p];
    function applySocialAvailability(show) {
      const g = socialReady('google'), a = socialReady('apple'), grp = document.getElementById('socialAuthGroup');
      document.getElementById('btnGoogle').style.display = g ? '' : 'none';
      document.getElementById('btnApple').style.display = a ? '' : 'none';
      grp.style.gridTemplateColumns = (g && a) ? '1fr 1fr' : '1fr';
      grp.style.display = (show && (g || a)) ? 'grid' : 'none';
      document.getElementById('authDivider').style.display = (show && (g || a)) ? 'flex' : 'none';
    }
    function loginSubText() {
      const n = [socialReady('google') && 'Google', socialReady('apple') && 'Apple ID'].filter(Boolean);
      return n.length ? `Sign in with ${n.join(', ')}, or your Trader credentials.` : 'Sign in with your Trader ID and password.';
    }

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function lsRemove(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
    const ICON_PATHS = {
      alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
      bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
      pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
      trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'
    };
    function svgIcon(name, cls = 'ui-icon') {
      return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
    }

    // Trade cache: lets the calendar paint instantly on reload. Screenshots are left out
    // because they are large and would exceed the localStorage quota.
    const tradeCacheKey = u => 'quark_trades_v1_' + u;
    function readTradeCache(u) {
      try { const v = JSON.parse(lsGet(tradeCacheKey(u)) || 'null'); return Array.isArray(v) ? sanitizeTrades(v) : null; } catch (e) { return null; }
    }
    function writeTradeCache(u) {
      lsSet(tradeCacheKey(u), JSON.stringify(trades.map(({ imageBase64, ...t }) => t)));
    }
    function showCalendarSkeleton() {
      calendarDays.innerHTML = Array.from({ length: 42 }, () => '<div class="day-cell day-skel" aria-hidden="true"></div>').join('');
    }

    let authToken = null;
    function fbUrl(path) {
      const q = (authToken && path.indexOf('fb_') === 0) ? '?auth=' + encodeURIComponent(authToken) : '';
      return `${MASTER_FIREBASE_URL}/quark_vault/users/${path}.json${q}`;
    }
    function withTimeout(promise, ms, msg) {
      return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(msg || 'Timed out')), ms))]);
    }
    async function dbGetUser(userKey) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000); // never leave the calendar waiting forever
      try {
        const res = await fetch(fbUrl(userKey), { signal: ctrl.signal });
        if (!res.ok) throw new Error('Database error ' + res.status);
        return await res.json();
      } finally { clearTimeout(timer); }
    }
    async function dbPut(path, value) {
      const res = await fetch(fbUrl(path), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
      if (!res.ok) throw new Error('Database error ' + res.status);
    }


    let currentSessionUser = lsGet('quark_active_user') || null;
    let authMode = 'login';
    let authOpenedAt = Date.now();
    let trades = [];
    let tradesLoaded = false;  // false = show skeleton
    let tradesFresh = false;   // true only after the cloud copy for this user has loaded
    let loadedUserKey = null;  // user whose trades are currently loaded
    let selectedDate = null;

    const authGateOverlay = document.getElementById('authGateOverlay');
    const authForm = document.getElementById('authForm');
    const authErrorBox = document.getElementById('authErrorBox');
    const authSuccessBox = document.getElementById('authSuccessBox');

    function initTheme() {
      const savedTheme = lsGet('quark_theme') || 'dark';
      if (savedTheme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
        document.getElementById('themeToggleLabel').textContent = 'Switch to Dark Mode';
      } else {
        document.documentElement.removeAttribute('data-theme');
        document.getElementById('themeToggleLabel').textContent = 'Switch to Light Mode';
      }
    }

    function toggleDarkMode() {
      const currentTheme = document.documentElement.getAttribute('data-theme');
      if (currentTheme === 'light') {
        document.documentElement.removeAttribute('data-theme');
        lsSet('quark_theme', 'dark');
        document.getElementById('themeToggleLabel').textContent = 'Switch to Light Mode';
      } else {
        document.documentElement.setAttribute('data-theme', 'light');
        lsSet('quark_theme', 'light');
        document.getElementById('themeToggleLabel').textContent = 'Switch to Dark Mode';
      }
      closeProfileDropdown();
    }

    const IMG_RE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
    function sanitizeTrades(list) {
      return list.filter(t => t && typeof t === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(t.date))).map(t => ({
        id: Number(t.id) || 0, date: String(t.date), symbol: String(t.symbol || '').slice(0, 30),
        direction: t.direction === 'Short' ? 'Short' : 'Long', pnl: Number(t.pnl) || 0, riskR: Number(t.riskR) || null,
        setup: String(t.setup || '').slice(0, 60), mistake: String(t.mistake || 'None').slice(0, 60),
        notes: String(t.notes || '').slice(0, 5000), imageBase64: IMG_RE.test(String(t.imageBase64 || '')) ? t.imageBase64 : undefined, screenshotReviewed: t.screenshotReviewed === true, screenshotReviewNote: String(t.screenshotReviewNote || '').slice(0, 1000) }));
    }
    function cleanUserKey(username) {
      return username.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    }

        async function initAuthSystem() {
      initTheme();
      renderDashboard(); // paint the calendar grid immediately (shows the loading state until trades arrive)
      // 1) Firebase remembers the signed-in user across reloads. Trust that first.
      let firebaseAnswered = false; // true only when Firebase has actually told us who (if anyone) is signed in
      if (FIREBASE_WEB_CONFIG.apiKey) {
        try {
          const auth = await withTimeout(ensureFirebaseAuth(), 20000, 'Firebase took too long to load');
          const user = await withTimeout(new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }); }), 20000, 'Sign-in check timed out');
          firebaseAnswered = true;
          if (user) {
            authToken = await user.getIdToken();
            currentSessionUser = 'fb_' + user.uid;
            lsSet('quark_active_user', currentSessionUser);
            loadUserProfileAndTrades(currentSessionUser);
            return;
          }
        } catch (e) { console.warn('Could not restore Firebase session', e); }
      }
      // 2) Keep a saved session when Firebase could not answer (slow network or error), so a refresh never logs the user out by accident.
      //    Legacy trader-ID sessions are always kept. A fb_ session is dropped only when Firebase confirms nobody is signed in.
      if (currentSessionUser && (currentSessionUser.indexOf('fb_') !== 0 || !firebaseAnswered)) {
        loadUserProfileAndTrades(currentSessionUser);
        return;
      }
      // 3) Nobody signed in: show the guest view.
      lsRemove('quark_active_user'); currentSessionUser = null;
      authGateOverlay.style.display = 'none'; tradesLoaded = true; tradesFresh = false; renderDashboard();
    }
