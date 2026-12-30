    // One-Click Google & Apple Sign In Handler
        let fbAuthReady = null;
    function loadExternalScript(url) {
      return new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + url)); document.head.appendChild(s); });
    }
    function ensureFirebaseAuth() {
      if (!FIREBASE_WEB_CONFIG.apiKey) return Promise.reject(new Error('NO_CONFIG'));
      if (!fbAuthReady) {
        fbAuthReady = (async () => {
          await loadExternalScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
          // App Check is enabled only in local development. Never enable the debug
          // provider on the public Quark deployment.
          const isLocalDev = ['localhost', '127.0.0.1'].includes(location.hostname);
          if (isLocalDev) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
          await loadExternalScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check-compat.js');
          await loadExternalScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js');
          if (!firebase.apps.length) firebase.initializeApp(FIREBASE_WEB_CONFIG);
          if (isLocalDev && !window.__quarkAppCheckActivated) {
            firebase.appCheck().activate(
              new firebase.appCheck.ReCaptchaV3Provider('debug-only-placeholder'),
              true
            );
            window.__quarkAppCheckActivated = true;
          }
          firebase.auth().onIdTokenChanged(async u => { authToken = u ? await u.getIdToken() : null; });
          return firebase.auth();
        })();
        fbAuthReady.catch(() => { fbAuthReady = null; });
      }
      return fbAuthReady;
    }

    // Real Google / Apple sign-in through Firebase Authentication
    async function handleSocialLogin(provider) {
      authErrorBox.style.display = 'none';
      authSuccessBox.style.display = 'none';
      if (!FIREBASE_WEB_CONFIG.apiKey) {
        console.warn('Social sign-in is off: add apiKey and appId to FIREBASE_WEB_CONFIG (see SETUP note).');
        showAuthError(`${provider} sign-in is not available on this site yet. Use your Trader ID and password.`);
        return;
      }
      if (location.protocol === 'file:') {
        showAuthError(`${provider} sign-in only works when the site is hosted (https:// or localhost), not when the file is opened directly.`);
        return;
      }
      try {
        const auth = await ensureFirebaseAuth();
        let prov;
        if (provider === 'Google') { prov = new firebase.auth.GoogleAuthProvider(); }
        else { prov = new firebase.auth.OAuthProvider('apple.com'); prov.addScope('email'); prov.addScope('name'); }
        const result = await auth.signInWithPopup(prov);
        const user = result.user;
        authToken = await user.getIdToken();
        const userKey = 'fb_' + user.uid;
        const label = user.displayName || (user.email ? user.email.split('@')[0] : provider + ' trader');
        let userData = await dbGetUser(userKey);
        if (!userData) {
          userData = { displayName: label, authProvider: provider, email: user.email || null, createdAt: Date.now(), trades: [], avatar: user.photoURL || null };
          await dbPut(userKey, userData);
        }
        loadUserProfileAndTrades(userKey, userData.displayName || label, userData.trades || [], userData.avatar || null);
      } catch (err) {
        const code = err && err.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
        const msgs = {
          'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
          'auth/unauthorized-domain': 'This domain is not authorized. Add it in Firebase console > Authentication > Settings > Authorized domains.',
          'auth/operation-not-allowed': `${provider} sign-in is not enabled. Turn it on in Firebase console > Authentication > Sign-in method.`,
          'auth/network-request-failed': 'Network error. Check your connection and try again.'
        };
        showAuthError(msgs[code] || `Could not sign in with ${provider}. ${err && err.message === 'Database error 401' ? 'Database rules rejected the request.' : 'Please try again.'}${code ? ' (' + code + ')' : ''}`);
        console.error(err);
      }
    }

    function switchAuthTab(mode) {
      authMode = mode; authOpenedAt = Date.now();
      authErrorBox.style.display = 'none';
      authSuccessBox.style.display = 'none';

      const isLoginOrSignup = mode === 'login' || mode === 'signup';
      document.getElementById('authTabsContainer').style.display = isLoginOrSignup ? 'grid' : 'none';
      applySocialAvailability(isLoginOrSignup);
      document.getElementById('authPassword').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
      document.getElementById('tabSignup').classList.toggle('active', mode === 'signup');

      const currentPassGroup = document.getElementById('currentPasswordGroup');
      const recoveryPinGroup = document.getElementById('recoveryPinGroup');
      const forgotPassRow = document.getElementById('forgotPassRow');
      const backToLoginBtn = document.getElementById('backToLoginBtn');
      const passLabel = document.getElementById('passwordLabel');
      const usernameInput = document.getElementById('authUsername');

      currentPassGroup.style.display = 'none';
      recoveryPinGroup.style.display = 'none';
      backToLoginBtn.style.display = 'none';
      usernameInput.readOnly = false;
      document.getElementById('passwordGroup').style.display = mode === 'forgot' ? 'none' : '';
      document.getElementById('authPassword').required = mode !== 'forgot';
      usernameInput.required = mode !== 'change_password';

      if (mode === 'login') {
        document.getElementById('authSubText').textContent = loginSubText();
        document.getElementById('authSubmitBtn').textContent = "Unlock Terminal →";
        passLabel.textContent = "Password";
        forgotPassRow.style.display = 'flex';
      } else if (mode === 'signup') {
        document.getElementById('authSubText').textContent = "Create an account with your email. Use 10+ characters with letters and numbers.";
        document.getElementById('authSubmitBtn').textContent = "Create Account →";
        passLabel.textContent = "Create Password";
        recoveryPinGroup.style.display = 'none';
        document.getElementById('recoveryPinLabel').textContent = "Set 4-Digit Recovery PIN (For Password Reset)";
        forgotPassRow.style.display = 'none';
      } else if (mode === 'forgot') {
        document.getElementById('authSubText').textContent = "Enter your account email and we will send you a reset link.";
        document.getElementById('authSubmitBtn').textContent = "Send Reset Link →";
        passLabel.textContent = "New Password";
        recoveryPinGroup.style.display = 'none';
        document.getElementById('recoveryPinLabel').textContent = "Recovery PIN";
        forgotPassRow.style.display = 'none';
        backToLoginBtn.style.display = 'block';
      } else if (mode === 'change_password') {
        document.getElementById('authSubText').textContent = "Update your account password below.";
        document.getElementById('authSubmitBtn').textContent = "Update Password →";
        currentPassGroup.style.display = 'flex';
        recoveryPinGroup.style.display = 'none';
        document.getElementById('recoveryPinLabel').textContent = "New Recovery PIN (optional, 4 to 8 digits)";
        passLabel.textContent = "New Password";
        forgotPassRow.style.display = 'none';
        backToLoginBtn.style.display = 'block';
        if (currentSessionUser) {
          usernameInput.value = (window.firebase && firebase.apps.length && firebase.auth().currentUser && firebase.auth().currentUser.email) || ''; usernameInput.readOnly = true;
        }
      }
    }

    function openChangePasswordModal() {
      closeProfileDropdown();
      if (!currentSessionUser) {
        openLoginModalFromProfile();
        return;
      }
      switchAuthTab('change_password');
      authGateOverlay.style.display = 'flex';
    }

    function togglePasswordVisibility() {
      const passInput = document.getElementById('authPassword');
      passInput.type = passInput.type === 'password' ? 'text' : 'password';
      document.querySelector('.password-eye-btn').textContent = passInput.type === 'password' ? '👁️' : '🙈';
    }

    function closeAuthModal() {
      authGateOverlay.style.display = 'none';
    }

    function openLoginModalFromProfile() {
      closeProfileDropdown();
      switchAuthTab('login');
      authGateOverlay.style.display = 'flex';
    }

    function toggleProfileMenu() {
      const dropdown = document.getElementById('profileDropdown');
      const wrapper = document.getElementById('profileWrapper');
      dropdown.classList.toggle('open');
      wrapper.classList.toggle('open');
    }

    function closeProfileDropdown() {
      document.getElementById('profileDropdown').classList.remove('open');
      document.getElementById('profileWrapper').classList.remove('open');
    }

    const NAME_CHANGE_LIMIT = 3;
    let nameChangesUsed = 0;
    function setNameMsg(m) { document.getElementById('nameMsg').textContent = m; }
    function openNameModal() {
      closeProfileDropdown();
      if (!currentSessionUser) { openLoginModalFromProfile(); return; }
      const left = Math.max(0, NAME_CHANGE_LIMIT - nameChangesUsed);
      document.getElementById('nameInput').value = document.getElementById('displayUsername').textContent.trim();
      document.getElementById('nameModalSub').textContent = left + ' of ' + NAME_CHANGE_LIMIT + ' name changes left.';
      document.getElementById('nameSaveBtn').disabled = false;
      setNameMsg('');
      document.getElementById('nameModalOverlay').style.display = 'flex';
      document.getElementById('nameInput').focus();
    }
    function closeNameModal() { document.getElementById('nameModalOverlay').style.display = 'none'; }
    async function saveDisplayName() {
      const btn = document.getElementById('nameSaveBtn');
      const name = document.getElementById('nameInput').value.trim().replace(/\s+/g, ' ');
      if (!/^[A-Za-z0-9 _.\-]{2,24}$/.test(name)) { setNameMsg('Use 2 to 24 letters, numbers, spaces, _ . or -.'); return; }
      if (name === document.getElementById('displayUsername').textContent.trim()) { setNameMsg('That is already your name.'); return; }
      if (nameChangesUsed >= NAME_CHANGE_LIMIT) { setNameMsg('You have used all ' + NAME_CHANGE_LIMIT + ' name changes.'); return; }
      btn.disabled = true; setNameMsg('Saving...');
      try {
        // Save the count first, so a failed name save cannot be used to skip the limit.
        const next = nameChangesUsed + 1;
        await dbPut(`${currentSessionUser}/nameChanges`, next);
        nameChangesUsed = next;
        await dbPut(`${currentSessionUser}/displayName`, name);
        document.getElementById('displayUsername').textContent = name;
        closeNameModal();
      } catch (err) {
        setNameMsg('Could not save. Check your connection and try again.');
      } finally { btn.disabled = false; }
    }

    function triggerAvatarUpload() {
      if (!currentSessionUser) {
        alert("Please sign in first to customize your profile photo.");
        openLoginModalFromProfile();
        return;
      }
      closeProfileDropdown();
      document.getElementById('avatarFileInput').click();
    }

        function handleAvatarUpload(event) {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file || !currentSessionUser) return;
      if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
      // shrink to 256px so it stays small in the database
      compressImageFile(file, async (dataUrl) => { if (!dataUrl) return;
        try {
          await dbPut(`${currentSessionUser}/avatar`, dataUrl);
          applyAvatarToUI(dataUrl);
          alert('Profile photo updated successfully!');
        } catch (err) { alert('Failed to save avatar.'); }
      }, 256);
    }

        function applyAvatarToUI(avatarData) {
      const box = document.getElementById('userAvatar');
      box.textContent = '';
      if (avatarData && (/^data:image\/(jpeg|png|webp|gif);base64,/i.test(avatarData) || /^https:\/\//i.test(avatarData))) {
        const img = document.createElement('img');
        img.alt = 'Profile Avatar'; img.referrerPolicy = 'no-referrer'; img.src = avatarData;
        box.appendChild(img);
      } else {
        const name = document.getElementById('displayUsername').textContent || 'G';
        box.textContent = name.charAt(0).toUpperCase();
      }
    }

        // client-side brake against guessing (a real limit needs server-side auth, see notes)
    function triesGet() { try { return JSON.parse(lsGet('quark_tries') || '{}'); } catch (e) { return {}; } }
    function throttleLeft(k) { const r = triesGet()[k]; return r && r.until > Date.now() ? Math.ceil((r.until - Date.now()) / 1000) : 0; }
    function throttleFail(k) { const s = triesGet(), r = s[k] || { n: 0 }; r.n++; if (r.n >= 5) r.until = Date.now() + 30000 * Math.min(r.n - 4, 20); s[k] = r; lsSet('quark_tries', JSON.stringify(s)); }
    function throttleClear(k) { const s = triesGet(); delete s[k]; lsSet('quark_tries', JSON.stringify(s)); }

    const COMMON_PW = ['password','123456','qwerty','letmein','welcome','admin','iloveyou','trading','quark'];
    function passwordProblem(pw, email) {
      if (pw.length < 10) return 'Password must be at least 10 characters.';
      if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return 'Use both letters and numbers in your password.';
      const low = pw.toLowerCase(), local = (email || '').split('@')[0];
      if (COMMON_PW.some(w => low.includes(w)) || (local.length > 3 && low.includes(local))) return 'That password is too easy to guess. Pick something less obvious.';
      return '';
    }
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      // bot checks: hidden honeypot field, too-fast submit, and a cap on sign-ups per browser
      if (document.getElementById('authWebsite').value) return;
      if (Date.now() - authOpenedAt < 1500) { showAuthError('Please take a moment, then try again.'); return; }
      if (authMode === 'signup') {
        let su = []; try { su = JSON.parse(lsGet('quark_su') || '[]').filter(t => Date.now() - t < 3600000); } catch (x) {}
        if (su.length >= 3) { showAuthError('Too many sign-ups from this browser. Try again later.'); return; }
        su.push(Date.now()); lsSet('quark_su', JSON.stringify(su));
      }
      const email = document.getElementById('authUsername').value.trim().toLowerCase();
      const pass = document.getElementById('authPassword').value;
      const currentPass = document.getElementById('authCurrentPassword').value;
      const btn = document.getElementById('authSubmitBtn');
      if (!FIREBASE_WEB_CONFIG.apiKey) { showAuthError('Sign-in is not configured yet. Add your Firebase apiKey and appId (see the SETUP note in the code).'); return; }
      if (authMode !== 'change_password' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { showAuthError('Please enter a valid email address.'); return; }
      if (authMode === 'signup' || authMode === 'change_password') { const p = passwordProblem(pass, email); if (p) { showAuthError(p); return; } }
      const tk = email || 'session';
      const wait = throttleLeft(tk);
      if (wait) { showAuthError(`Too many failed attempts. Try again in ${wait}s.`); return; }
      btn.disabled = true;
      let keepDisabled = false;
      try {
        const auth = await ensureFirebaseAuth();
        if (authMode === 'forgot') {
          try { await auth.sendPasswordResetEmail(email); } catch (err) { if (err.code !== 'auth/user-not-found' && err.code !== 'auth/invalid-email') throw err; }
          showAuthSuccess('If that email has an account, a password reset link is on its way.');
          return;
        }
        if (authMode === 'change_password') {
          const u = auth.currentUser;
          if (!u || !u.email) { showAuthError('Please sign in again, then change your password.'); return; }
          await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, currentPass));
          await u.updatePassword(pass);
          throttleClear(tk);
          showAuthSuccess('Password updated! Closing window...');
          keepDisabled = true;
          setTimeout(() => { closeAuthModal(); btn.disabled = false; }, 1200);
          return;
        }
        let cred;
        if (authMode === 'signup') {
          cred = await auth.createUserWithEmailAndPassword(email, pass);
          try { await cred.user.sendEmailVerification(); } catch (err) {}
        } else {
          cred = await auth.signInWithEmailAndPassword(email, pass);
        }
        throttleClear(tk);
        authToken = await cred.user.getIdToken();
        const userKey = 'fb_' + cred.user.uid;
        let userData = await dbGetUser(userKey);
        if (!userData) {
          userData = { displayName: email.split('@')[0].slice(0, 40), email, createdAt: Date.now(), trades: [], avatar: null };
          await dbPut(userKey, userData);
        }
        loadUserProfileAndTrades(userKey, userData.displayName, userData.trades || [], userData.avatar || null);
      } catch (err) {
        const c = (err && err.code) || '', m = String(err && err.message);
        if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(c)) { throttleFail(tk); showAuthError('Incorrect email or password.'); }
        else if (c === 'auth/email-already-in-use') showAuthError('An account with this email already exists. Try logging in.');
        else if (c === 'auth/weak-password') showAuthError('That password is too weak.');
        else if (c === 'auth/too-many-requests') showAuthError('Too many attempts. Please wait a few minutes and try again.');
        else if (c === 'auth/requires-recent-login') showAuthError('Please log out, sign in again and retry.');
        else if (c === 'auth/multi-factor-auth-required') showAuthError('This account uses two-step verification, which this page does not prompt for yet.');
        else if (/Database error (401|403)/.test(m)) showAuthError('The database refused the request. Check your Firebase Realtime Database rules.');
        else showAuthError('Connection error. Check your internet and try again.');
        console.error(c || m);
      } finally {
        if (!keepDisabled) btn.disabled = false;
      }
    });

    function showAuthError(msg) {
      authSuccessBox.style.display = 'none';
      authErrorBox.textContent = msg;
      authErrorBox.style.display = 'block';
    }

    function showAuthSuccess(msg) {
      authErrorBox.style.display = 'none';
      authSuccessBox.textContent = msg;
      authSuccessBox.style.display = 'block';
    }

        async function loadUserProfileAndTrades(userKey, fallbackName = null, initialTrades = [], avatarData = null) {
      currentSessionUser = userKey;
      lsSet('quark_active_user', userKey);
      authGateOverlay.style.display = 'none';
      if (loadedUserKey === userKey && tradesFresh) { renderDashboard(); return; } // already loaded this session
      tradesFresh = false;
      const cachedTrades = readTradeCache(userKey);
      if (cachedTrades) { trades = cachedTrades; tradesLoaded = true; renderDashboard(); }
      else { tradesLoaded = false; showCalendarSkeleton(); }

      let nameToDisplay = fallbackName || userKey;
      let fetched = false;
      try {
        const data = await dbGetUser(userKey);
        fetched = true;
        if (data) {
          if (data.displayName) nameToDisplay = data.displayName;
          nameChangesUsed = Number(data.nameChanges) || 0;
          if (data.avatar) avatarData = data.avatar;
          if (data.trades) initialTrades = data.trades;
          if (Array.isArray(data.sites)) { sites = cleanSites(data.sites); lsSet(SITES_KEY, JSON.stringify(sites)); renderLauncher(); }
          else if (sites.length) { dbPut(`${userKey}/sites`, sites).catch(() => {}); }
        }
      } catch (e) { console.warn('Could not load profile', e); }

      document.getElementById('displayUsername').textContent = nameToDisplay;
      applyAvatarToUI(avatarData);
      document.getElementById('topAuthBtn').style.display = 'none';

      const list = Array.isArray(initialTrades) ? initialTrades : Object.values(initialTrades || {});
      trades = sanitizeTrades(list);
      tradesLoaded = true;
      if (fetched) { tradesFresh = true; loadedUserKey = userKey; writeTradeCache(userKey); }
      renderDashboard();
    }

        function logoutTerminal() {
      lsRemove('quark_active_user');
      currentSessionUser = null;
      authToken = null;
      try { if (window.firebase && firebase.apps && firebase.apps.length) firebase.auth().signOut(); } catch (e) {}
      closeProfileDropdown();
      document.getElementById('displayUsername').textContent = 'Guest Visitor';
      applyAvatarToUI(null);
      document.getElementById('topAuthBtn').style.display = 'flex';
      trades = []; tradesFresh = false; tradesLoaded = false; loadedUserKey = null;
      renderDashboard();
      switchAuthTab('login');
      authGateOverlay.style.display = 'flex';
    }

        async function persistAllTradeData() {
      if (!currentSessionUser) return false;
      if (!tradesFresh) { alert('Your trades are still loading from the cloud. Try again in a moment.'); return false; }
      try {
        await dbPut(`${currentSessionUser}/trades`, trades);
        writeTradeCache(currentSessionUser);
        return true;
      } catch (e) {
        console.error('Failed to sync trades', e);
        alert('Could not save to the cloud. Your change is only on this screen right now, so check your connection and try again.');
        return false;
      }
    }

    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const todayDateKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const monthSelect = document.getElementById('monthSelect');
    const yearSelect = document.getElementById('yearSelect');
    const calendarDays = document.getElementById('calendarDays');
    
    const tradeModalOverlay = document.getElementById('tradeModalOverlay');
    const tradeModalBox = document.getElementById('tradeModalBox');
    const closeTradeModal = document.getElementById('closeTradeModal');
    const aiModalOverlay = document.getElementById('aiModalOverlay');
    const closeAiModal = document.getElementById('closeAiModal');
    const openAiReportBtn = document.getElementById('openAiReportBtn');
    const topAiButton = document.getElementById('topAiButton');
    const tradeForm = document.getElementById('tradeForm');
    const btnShowForm = document.getElementById('btnShowForm');
    const btnSubmitForm = document.getElementById('btnSubmitForm');
    const btnCancelEdit = document.getElementById('btnCancelEdit');
    const editTradeId = document.getElementById('editTradeId');
    const slideDownBtn = document.getElementById('slideDownBtn');
    const lightboxOverlay = document.getElementById('lightboxOverlay');
    const lightboxImg = document.getElementById('lightboxImg');

    slideDownBtn.addEventListener('click', (e) => { e.preventDefault(); document.getElementById('workspace').scrollIntoView({ behavior: 'smooth' }); });

    months.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = idx; opt.textContent = m;
      if (idx === currentMonth) opt.selected = true;
      monthSelect.appendChild(opt);
    });

    for (let y = currentYear; y >= 1987; y--) {
      const opt = document.createElement('option');
      opt.value = y; opt.textContent = y;
      if (y === currentYear) opt.selected = true;
      yearSelect.appendChild(opt);
    }

        function changeMonth(delta) {
      let m = parseInt(monthSelect.value) + delta;
      let y = parseInt(yearSelect.value);
      if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
      if (y < 1987 || y > currentYear) return;
      monthSelect.value = m; yearSelect.value = y;
      renderDashboard();
    }

    function jumpToToday() { monthSelect.value = currentMonth; yearSelect.value = currentYear; renderDashboard(); }
    function formatCurrency(val) { const sign = val < 0 ? '-' : (val > 0 ? '+' : ''); return `${sign}$${Math.abs(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
    function formatCurrencyPlain(val) { const sign = val < 0 ? '-' : ''; return `${sign}$${Math.abs(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }

    function getSelectedMonthTrades() {
      const m = parseInt(monthSelect.value);
      const y = parseInt(yearSelect.value);
      return trades.filter(t => {
        const [tY, tM] = t.date.split('-').map(Number);
        return tY === y && (tM - 1) === m;
      });
    }

    function appendWeekSummaryCell(weekNum, weekPnl, weekTrades) {
      const wkCell = document.createElement('div');
      wkCell.className = 'week-summary-cell';
      const pnlColor = weekPnl > 0 ? 'var(--emerald)' : weekPnl < 0 ? 'var(--rose)' : 'var(--text-muted)';
      wkCell.innerHTML = `
        <div class="week-label">Week ${weekNum}</div>
        <div class="week-pnl" style="color:${pnlColor}">${weekTrades > 0 ? formatCurrency(weekPnl) : '$0.00'}</div>
        <div class="week-stats">${weekTrades} ${weekTrades === 1 ? 'trade' : 'trades'}</div>
      `;
      calendarDays.appendChild(wkCell);
    }

    function renderDashboard() {
      if (!tradesLoaded) { showCalendarSkeleton(); return; }
      const m = parseInt(monthSelect.value);
      const y = parseInt(yearSelect.value);
      calendarDays.innerHTML = '';

      const firstDay = new Date(y, m, 1).getDay();
      const startOffset = (firstDay + 6) % 7; 
      const totalDays = new Date(y, m + 1, 0).getDate();

      let currentDayOfWeek = 0;
      let weekNumber = 1, weekPnl = 0, weekTradeCount = 0;

      for (let i = 0; i < startOffset; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'day-cell empty';
        calendarDays.appendChild(emptyCell);
        currentDayOfWeek++;
      }

      let monthTrades = [], greenDays = 0, redDays = 0;

      for (let day = 1; day <= totalDays; day++) {
        const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayTrades = trades.filter(t => t.date === dateKey);
        monthTrades = monthTrades.concat(dayTrades);

        const cell = document.createElement('div');
        cell.className = 'day-cell';
        if (dateKey === todayDateKey) cell.classList.add('today-cell');
        cell.onclick = () => openTradeModal(dateKey);

        const dayTotalPnl = dayTrades.reduce((acc, t) => acc + Number(t.pnl), 0);
        const dayWins = dayTrades.filter(t => Number(t.pnl) > 0).length;
        const dayLosses = dayTrades.filter(t => Number(t.pnl) < 0).length;
        const dayMistakes = dayTrades.filter(t => t.mistake && t.mistake !== 'None').length;

        weekPnl += dayTotalPnl;
        weekTradeCount += dayTrades.length;

        let bodyHtml = '', wlBarHtml = '';
        if (dayTrades.length > 0) {
          if (dayTotalPnl > 0) { cell.classList.add('profit'); greenDays++; }
          else if (dayTotalPnl < 0) { cell.classList.add('loss'); redDays++; }

          const uniqueTickers = [...new Set(dayTrades.map(t => t.symbol))];
          const tickerTags = uniqueTickers.slice(0, 2).map(sym => `<span class="ticker-chip">${escHtml(sym)}</span>`).join('');
          const moreTag = uniqueTickers.length > 2 ? `<span class="ticker-chip">+${uniqueTickers.length - 2}</span>` : '';

          bodyHtml = `
            <div class="day-body">
              <div class="day-pnl">${formatCurrency(dayTotalPnl)}</div>
              <div class="day-tickers">${tickerTags}${moreTag}</div>
            </div>
          `;

          const winPct = Math.round((dayWins / dayTrades.length) * 100);
          const lossPct = 100 - winPct;
          wlBarHtml = `
            <div class="day-wl-bar" title="${dayWins}W / ${dayLosses}L">
              <div class="day-wl-win" style="width:${winPct}%"></div>
              <div class="day-wl-loss" style="width:${lossPct}%"></div>
            </div>
          `;
        }

        cell.innerHTML = `
          <div class="day-header">
            <span class="day-number">${day} ${dateKey === todayDateKey ? '<span class="today-pill">Today</span>' : ''}</span>
            ${dayTrades.length > 0 ? `<span class="trade-badge">${dayTrades.length}T</span>` : ''}
          </div>
          ${bodyHtml}
          <div class="day-footer">
            <div class="day-meta">${dayMistakes > 0 ? `<span class="mistake-badge">${svgIcon('alert')} ${dayMistakes} Leak</span>` : '<span></span>'}</div>
            ${wlBarHtml}
          </div>
        `;
        calendarDays.appendChild(cell);

        currentDayOfWeek++;
        if (currentDayOfWeek === 7) {
          appendWeekSummaryCell(weekNumber, weekPnl, weekTradeCount);
          currentDayOfWeek = 0; weekNumber++; weekPnl = 0; weekTradeCount = 0;
        }
      }

      if (currentDayOfWeek > 0) {
        while (currentDayOfWeek < 7) {
          const emptyCell = document.createElement('div');
          emptyCell.className = 'day-cell empty';
          calendarDays.appendChild(emptyCell);
          currentDayOfWeek++;
        }
        appendWeekSummaryCell(weekNumber, weekPnl, weekTradeCount);
      }

      const totalMonthPnl = monthTrades.reduce((acc, t) => acc + Number(t.pnl), 0);
      const winningTrades = monthTrades.filter(t => Number(t.pnl) > 0);
      const losingTrades = monthTrades.filter(t => Number(t.pnl) < 0);
      const grossProfit = winningTrades.reduce((acc, t) => acc + Number(t.pnl), 0);
      const grossLoss = Math.abs(losingTrades.reduce((acc, t) => acc + Number(t.pnl), 0));
      const winRate = monthTrades.length > 0 ? ((winningTrades.length / monthTrades.length) * 100).toFixed(1) : 0;
      const profitFactor = grossLoss > 0 ? (grossProfit / grossLoss).toFixed(2) : (grossProfit > 0 ? '∞' : '0.00');
      const avgWin = winningTrades.length > 0 ? grossProfit / winningTrades.length : 0;
      const avgLoss = losingTrades.length > 0 ? grossLoss / losingTrades.length : 0;

      const pnlEl = document.getElementById('totalPnl');
      pnlEl.textContent = formatCurrencyPlain(totalMonthPnl);
      pnlEl.style.color = totalMonthPnl > 0 ? 'var(--emerald)' : totalMonthPnl < 0 ? 'var(--rose)' : 'var(--text-main)';
      document.getElementById('pnlSub').textContent = `${monthTrades.length} logged trades`;

      document.getElementById('winRate').textContent = `${winRate}%`;
      document.getElementById('winLossCount').textContent = `${winningTrades.length}W / ${losingTrades.length}L`;
      document.getElementById('profitFactor').textContent = profitFactor;
      document.getElementById('grossWinsLosses').textContent = `+$${Math.round(grossProfit)} / -$${Math.round(grossLoss)}`;
      document.getElementById('avgWinLoss').textContent = `$${Math.round(avgWin)} / $${Math.round(avgLoss)}`;
      document.getElementById('riskRewardRatio').textContent = `Ratio: ${(avgLoss > 0 ? (avgWin / avgLoss).toFixed(2) : '0.00')}R`;
      document.getElementById('greenRedDays').textContent = `${greenDays} / ${redDays}`;
      document.getElementById('activeDaysCount').textContent = `${greenDays + redDays} active sessions`;

      renderDisciplineAndLeaks(monthTrades);
    }

    function renderDisciplineAndLeaks(monthTrades) {
      const mistakeStats = {};
      monthTrades.forEach(t => {
        if (t.mistake && t.mistake !== 'None') {
          if (!mistakeStats[t.mistake]) mistakeStats[t.mistake] = { count: 0, directLoss: 0, luckyProfit: 0 };
          mistakeStats[t.mistake].count += 1;
          const p = Number(t.pnl);
          if (p < 0) mistakeStats[t.mistake].directLoss += p;
          else if (p > 0) mistakeStats[t.mistake].luckyProfit += p;
        }
      });

      const totalTrades = monthTrades.length;
      const disciplinedTrades = totalTrades - Object.values(mistakeStats).reduce((a, b) => a + b.count, 0);
      const disciplineRate = totalTrades > 0 ? Math.round((disciplinedTrades / totalTrades) * 100) : 100;

      document.getElementById('disciplineScore').textContent = `${disciplineRate}%`;
      const barFill = document.getElementById('disciplineBar');
      barFill.style.width = `${disciplineRate}%`;
      barFill.style.background = disciplineRate >= 80 ? 'var(--emerald)' : disciplineRate >= 50 ? '#fbbf24' : 'var(--rose)';

      const leakList = document.getElementById('leakList');
      leakList.innerHTML = '';
      const keys = Object.keys(mistakeStats);
      if (keys.length === 0) {
        leakList.innerHTML = `<span style="color: var(--text-muted); font-size: 0.8rem;">No rule violations logged</span>`;
        return;
      }

      keys.forEach(k => {
        const s = mistakeStats[k];
        const item = document.createElement('div');
        item.className = 'leak-item';
        let metricsHtml = '';
        if (s.directLoss < 0) metricsHtml += `<div class="leak-cost-loss">🛑 Loss Cost: ${formatCurrencyPlain(s.directLoss)}</div>`;
        if (s.luckyProfit > 0) metricsHtml += `<div class="leak-cost-lucky">${svgIcon('alert')} Toxic Reward: +$${s.luckyProfit.toFixed(2)}</div>`;
        item.innerHTML = `
          <div class="leak-header"><span>${escHtml(k)}</span><span class="leak-count-pill">${s.count}x</span></div>
          <div class="leak-metrics">${metricsHtml}</div>
        `;
        leakList.appendChild(item);
      });
    }

    let auditScope = 'month';
    const sum = a => a.reduce((s, x) => s + x, 0);
    const isClean = t => !t.mistake || t.mistake === 'None';
    const pfTxt = x => x === Infinity ? '∞' : x.toFixed(2);
    function stat(list) {
      const p = list.map(t => Number(t.pnl) || 0), w = p.filter(x => x > 0), l = p.filter(x => x < 0), n = p.length;
      const gp = sum(w), gl = Math.abs(sum(l)), aw = w.length ? gp / w.length : 0, al = l.length ? gl / l.length : 0;
      return { n, net: sum(p), gp, gl, wr: n ? w.length / n : 0, aw, al, pf: gl ? gp / gl : (gp ? Infinity : 0), exp: n ? sum(p) / n : 0, be: aw + al ? al / (aw + al) : 0 };
    }
    function groupBy(list, f) { const m = {}; list.forEach(t => { const k = f(t); (m[k] = m[k] || []).push(t); }); return Object.entries(m).map(([k, v]) => ({ k, ...stat(v) })).sort((a, b) => b.net - a.net); }
    function eqSvg(eq) {
      if (eq.length < 2) return '';
      const W = 600, H = 140, P = 8, mn = Math.min(0, ...eq), mx = Math.max(0, ...eq), r = (mx - mn) || 1;
      const x = i => P + i * (W - 2 * P) / (eq.length - 1), y = v => H - P - (v - mn) / r * (H - 2 * P);
      const pts = eq.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' '), col = eq[eq.length - 1] >= 0 ? 'var(--emerald)' : 'var(--rose)';
      return `<svg class="eq" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative P&L by trading day"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--border-subtle)" stroke-dasharray="4 4"/><polygon points="${P},${y(0)} ${pts} ${x(eq.length - 1)},${y(0)}" fill="${col}" opacity=".13"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
    }
    const LEAK_RULES = { 'Revenge Trading': 'Stop trading for the day after 2 losses in a row.', 'Moved Stop Loss': 'Place the stop as a live order and never widen it.', 'FOMO / Chased': 'No entry unless your setup trigger prints. Skip if price is already past your plan.', 'Oversized Position': 'Size every trade from planned risk (1R) before you enter.', 'Early Exit (Cut Winner)': 'Set the target before entry and use bracket orders to exit.', 'No Stop Loss / Wide Stop': 'No stop, no trade.', 'Late Entry': 'If you miss the trigger, wait for the next setup.', 'Traded News / High Vol': 'Sit out or halve size around major events.', 'Overtrading (Boredom)': 'Set a hard cap on trades per day.', 'Hesitation / Missed Entry': 'Pre-plan entries and use alerts or limit orders.', 'Premature Entry (Jumped Trigger)': 'Wait for the candle close before entering.' };
    const TILT = ['Revenge Trading', 'FOMO / Chased', 'Overtrading (Boredom)', 'Oversized Position'];
    const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const tbl = (head, rows) => `<div class="ai-tbl-wrap"><table class="ai-table"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
    const row = (name, s) => `<tr><td>${escHtml(name)}</td><td>${s.n}</td><td>${Math.round(s.wr * 100)}%</td><td style="color:${pnlColor(s.net)}">${formatCurrencyPlain(s.net)}</td><td style="color:${pnlColor(s.exp)}">${formatCurrencyPlain(s.exp)}</td></tr>`;
    const TH = ['', 'Trades', 'Win', 'Net', 'Per trade'];

    function auditHero(score, grade, ins) {
      const col = score >= 70 ? 'var(--emerald)' : score >= 55 ? 'var(--amber)' : 'var(--rose)', C = 2 * Math.PI * 42;
      const verdict = score >= 80 ? 'Elite execution' : score >= 70 ? 'Solid and disciplined' : score >= 55 ? 'Inconsistent, fixable' : 'Your edge is leaking';
      const f = ins.find(i => i.sev !== 'good');
      return `<div class="ai-hero"><div class="ai-ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" class="trk"/><circle cx="50" cy="50" r="42" class="bar" style="stroke:${col};--c:${C.toFixed(1)};--o:${(C * (1 - Math.min(score, 100) / 100)).toFixed(1)}"/></svg><div class="ai-ring-n"><b style="color:${col}">${score}</b><span>${escHtml(grade)}</span></div></div>
        <div class="ai-hero-t"><div class="ai-verdict" style="color:${col}">${verdict}</div>${f ? `<div class="ai-focus"><span>Focus first</span>${f.t}</div>` : '<div class="ai-focus"><span>Focus first</span>Keep logging. Patterns appear after about 20 trades.</div>'}</div></div>`;
    }
    function auditBars(rows) {
      const mx = Math.max(1, ...rows.map(r => Math.abs(r.net)));
      return `<div class="ai-bars">${rows.map(r => `<div class="ai-bar-row"><span>${escHtml(r.k)}</span><div class="ai-bar-track"><i style="width:${(Math.abs(r.net) / mx * 100).toFixed(0)}%;background:${r.net >= 0 ? 'var(--emerald)' : 'var(--rose)'}"></i></div><em style="color:${pnlColor(r.net)}">${formatCurrencyPlain(r.net)}</em></div>`).join('')}</div>`;
    }
    function copyAudit() {
      const t = el('aiReportContent').innerText.replace(/\n{3,}/g, '\n\n');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { el('auditCopy').textContent = 'Copied ✓'; setTimeout(() => el('auditCopy').textContent = 'Copy summary', 1500); }).catch(() => {});
    }
    function setAuditScope(s) { auditScope = s; renderAudit(); }
    function generateMonthlyAudit() { aiModalOverlay.style.display = 'flex'; renderAudit(); }

    function improvementCoachHtml(ins, list) {
      const priority = ins.find(x => x.sev === 'bad') || ins.find(x => x.sev === 'warn') || ins[0];
      if (!priority) return `<div class="ai-sec">Rule-based Improvement Coach</div><div class="ai-sub">Keep recording trades. The coach needs a repeatable pattern before it can suggest a priority.</div>`;
      const action = priority.sev === 'bad'
        ? 'Before your next session, write this rule in your checklist and do not take a trade unless you can confirm it.'
        : 'For the next 10 logged trades, track this condition deliberately and review the results before changing your strategy.';
      return `<div class="ai-sec">Rule-based Improvement Coach</div><div class="ai-headline-box"><div style="font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;color:var(--amber);margin-bottom:7px">Your next improvement priority</div><div style="font-weight:650;margin-bottom:8px">${priority.t}</div><div class="ai-sub">Evidence: ${list.length} journalled trades in this audit period. Recommendation is generated from your recorded tags and performance rules, not from an AI model.</div><div style="margin-top:10px"><strong>Next-session action:</strong> ${action}</div></div>`;
    }

    function liveGeminiCoachHtml() {
      return `<div class="ai-sec">Quark AI Coach · Gemini</div>
        <div class="ai-headline-box">
          <div class="ai-sub">Run a real AI analysis of the trades in this audit period. Your journal data is sent to Firebase AI Logic only after you press the button.</div>
          <button type="button" class="action-btn" id="quarkRunAiCoach" onclick="runQuarkAiAudit()" style="margin-top:12px">✦ Generate AI coaching</button>
          <div id="quarkAiCoachStatus" class="ai-sub" role="status" aria-live="polite" style="margin-top:10px">Ready when you are.</div>
          <div id="quarkAiCoachResult" style="white-space:pre-wrap;line-height:1.65;margin-top:10px"></div>
        </div>`;
    }

    async function runQuarkAiAudit() {
      const btn = document.getElementById('quarkRunAiCoach');
      const status = document.getElementById('quarkAiCoachStatus');
      const output = document.getElementById('quarkAiCoachResult');
      if (!btn || !status || !output) return;
      btn.disabled = true;
      status.textContent = 'Connecting securely to Firebase AI Logic…';
      output.textContent = '';
      try {
        if (!window.QuarkAIReady) throw new Error('AI module did not load. Check the browser console and internet connection.');
        await window.QuarkAIReady;
        if (!window.QuarkAI || !window.QuarkAI.analyzeTrades) throw new Error('Firebase AI Logic is not initialized.');
        const result = await window.QuarkAI.analyzeTrades(window.__QUARK_AUDIT_CONTEXT || []);
        output.textContent = result;
        status.textContent = 'AI analysis complete · Based on the trades shown in this audit.';
      } catch (err) {
        console.error('Quark AI Coach error:', err);
        const msg = String(err && err.message || err);
        status.textContent = /429|quota|resource.exhausted/i.test(msg)
          ? 'Free-tier request limit reached. Wait for the quota window to reset and try again.'
          : /app.?check|403|attestation|token/i.test(msg)
            ? 'App Check did not authorize this request. The debug token must be safelisted for this exact Firebase web app.'
            : 'AI request failed. See the browser console for the technical detail.';
        output.textContent = msg;
      } finally {
        btn.disabled = false;
      }
    }
    window.runQuarkAiAudit = runQuarkAiAudit;

    function isoWeekStart(dateString) {
      const d = new Date(dateString + 'T00:00:00');
      if (!Number.isFinite(d.getTime())) return null;
      const day = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - day);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    }
    function weeklyIntelligenceHtml(list) {
      const groups = {};
      list.forEach(t => {
        const start = isoWeekStart(t.date);
        if (start) (groups[start] = groups[start] || []).push(t);
      });
      const weeks = Object.entries(groups).sort((a,b) => a[0].localeCompare(b[0])).map(([start, tradesInWeek]) => ({ start, ...stat(tradesInWeek), sessions: new Set(tradesInWeek.map(t => t.date)).size }));
      const heading = '<div class="ai-sec">Weekly Trading Intelligence</div>';
      if (!weeks.length) return heading + '<div class="ai-sub">Not enough dated trades to build a weekly report.</div>';
      const latest = weeks[weeks.length - 1], previous = weeks.length > 1 ? weeks[weeks.length - 2] : null;
      const weekLabel = start => {
        const d = new Date(start + 'T00:00:00');
        const end = new Date(d); end.setDate(end.getDate()+6);
        const fmt = x => x.toLocaleDateString(undefined,{day:'numeric',month:'short'});
        return `${fmt(d)} – ${fmt(end)}`;
      };
      let comparison = '<div class="ai-sub">Log another active week to unlock a week-to-week comparison.</div>';
      if (previous) {
        const delta = latest.net - previous.net, wrDelta = Math.round((latest.wr-previous.wr)*100);
        const sign = n => `${n > 0 ? '+' : ''}${n}`;
        comparison = `<div class="ai-headline-box"><strong>Latest active week vs previous active week</strong><div class="ai-grid-stats" style="margin-top:10px">${`<div class="ai-stat-card"><div class="label">Net P&amp;L change</div><div class="val" style="color:${pnlColor(delta)}">${delta > 0 ? '+' : ''}${formatCurrencyPlain(delta)}</div><div class="ai-sub">${weekLabel(previous.start)} → ${weekLabel(latest.start)}</div></div>`}<div class="ai-stat-card"><div class="label">Win-rate change</div><div class="val" style="color:${wrDelta >= 0 ? 'var(--emerald)' : 'var(--rose)'}">${sign(wrDelta)} pts</div><div class="ai-sub">${Math.round(previous.wr*100)}% → ${Math.round(latest.wr*100)}%</div></div><div class="ai-stat-card"><div class="label">Trade count</div><div class="val">${previous.n} → ${latest.n}</div><div class="ai-sub">Compare activity, not just returns</div></div></div></div>`;
      }
      const best = weeks.reduce((a,b) => b.net > a.net ? b : a, weeks[0]);
      const worst = weeks.reduce((a,b) => b.net < a.net ? b : a, weeks[0]);
      const rows = weeks.slice().reverse().map(w => `<tr><td>${weekLabel(w.start)}</td><td>${w.sessions}</td><td>${w.n}</td><td>${Math.round(w.wr*100)}%</td><td style="color:${pnlColor(w.net)}">${formatCurrencyPlain(w.net)}</td><td style="color:${pnlColor(w.exp)}">${formatCurrencyPlain(w.exp)}</td></tr>`);
      let coach = `<div class="ai-sub" style="margin-top:10px">Strongest week: <strong>${weekLabel(best.start)}</strong> (${formatCurrencyPlain(best.net)}). Weakest week: <strong>${weekLabel(worst.start)}</strong> (${formatCurrencyPlain(worst.net)}).</div>`;
      if (weeks.length >= 2 && latest.n >= 3 && previous.n >= 3) {
        const improved = latest.net > previous.net && latest.wr >= previous.wr;
        coach += `<div class="ai-sub">Weekly focus: ${improved ? 'Your latest active week improved in both net P&amp;L and win rate. Identify which documented habits or setups were repeated—do not assume the result will persist.' : 'Review the latest week for changes in trade frequency, setup mix and recorded rule breaks before changing position size.'}</div>`;
      } else {
        coach += '<div class="ai-sub">Weekly focus: treat this as an early read. A useful comparison needs at least 3 trades in each of two active weeks.</div>';
      }
      return heading + `<div class="ai-headline-box"><strong>${weeks.length} active week${weeks.length===1?'':'s'} in this audit period</strong>${comparison}${coach}</div>` + tbl(['Week (Mon–Sun)','Sessions','Trades','Win rate','Net P&amp;L','Per trade'], rows);
    }

    function screenshotReviewHtml(list) {
      const shots = list.filter(t => t.imageBase64).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id);
      if (!shots.length) return `<div class="ai-sec">Screenshot Intelligence</div><div class="ai-sub">No chart screenshots are attached to trades in this period. Add a screenshot while recording an execution to build a visual review history.</div>`;
      const reviewed = shots.filter(t => t.screenshotReviewed).length;
      return `<div class="ai-sec">Screenshot Intelligence</div>
        <div class="ai-headline-box"><strong>${shots.length} chart screenshot${shots.length === 1 ? '' : 's'}</strong> · ${reviewed} marked reviewed · ${shots.length-reviewed} awaiting review.<br><span class="ai-sub">Review the chart against your recorded direction, setup, entry/exit notes and outcome. This is a human verification workflow; this page does not yet run an AI vision model or infer chart signals.</span></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:12px 0 18px">${shots.map(t => `<div style="border:1px solid var(--border);background:rgba(255,255,255,.025);border-radius:12px;padding:12px;min-width:0">
          <img src="${t.imageBase64}" alt="${escHtml(t.symbol || 'Trade')} chart screenshot" data-shot-open="${Number(t.id)}" style="width:100%;height:132px;object-fit:contain;background:#090b0e;border-radius:8px;cursor:zoom-in">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin:10px 0 6px"><strong>${escHtml(t.symbol || '—')} · ${escHtml(t.date)}</strong><span style="font-size:.75rem;color:${t.screenshotReviewed ? 'var(--emerald)' : 'var(--amber)'}">${t.screenshotReviewed ? 'Reviewed' : 'Pending'}</span></div>
          <div class="ai-sub">${escHtml(t.direction || 'Long')} · ${escHtml(t.setup || 'Unspecified setup')} · ${formatCurrencyPlain(Number(t.pnl))}</div>
          ${t.screenshotReviewNote ? `<div class="ai-sub" style="margin-top:7px">Review note: ${escHtml(t.screenshotReviewNote)}</div>` : ''}
          <button type="button" class="action-btn" style="margin-top:10px" onclick="toggleScreenshotReviewed(${Number(t.id)})">${t.screenshotReviewed ? 'Undo review' : 'Mark reviewed'}</button>
        </div>`).join('')}</div>`;
    }

    async function toggleScreenshotReviewed(id) {
      const trade = trades.find(t => Number(t.id) === Number(id));
      if (!trade) return;
      const oldValue = trade.screenshotReviewed === true;
      trade.screenshotReviewed = !oldValue;
      const ok = await persistAllTradeData();
      if (!ok) trade.screenshotReviewed = oldValue;
      renderAudit();
    }
    window.toggleScreenshotReviewed = toggleScreenshotReviewed;

    el('aiReportContent').addEventListener('click', (event) => {
      const img = event.target.closest('[data-shot-open]');
      if (!img) return;
      const trade = trades.find(t => Number(t.id) === Number(img.dataset.shotOpen));
      if (trade && trade.imageBase64) openLightbox(trade.imageBase64);
    });

    function renderAudit() {
      el('scopeMonth').classList.toggle('active', auditScope === 'month'); el('scopeAll').classList.toggle('active', auditScope === 'all');
      const m = parseInt(monthSelect.value), y = parseInt(yearSelect.value), content = el('aiReportContent');
      const label = auditScope === 'month' ? `${months[m]} ${y}` : 'All time';
      el('aiModalTitle').textContent = `✨ Quark AI Execution Audit — ${label}`;
      const list = auditScope === 'month' ? getSelectedMonthTrades() : trades.slice();
      window.__QUARK_AUDIT_CONTEXT = list.slice(-80).map(t => ({ date: String(t.date || ''), symbol: String(t.symbol || ''), direction: String(t.direction || ''), setup: String(t.setup || ''), pnl: Number(t.pnl) || 0, mistake: String(t.mistake || ''), riskR: Number(t.riskR) || null, notes: String(t.notes || '').slice(0, 500), screenshotReviewed: t.screenshotReviewed === true }));
      if (!list.length) { content.innerHTML = `<div class="ai-headline-box">No executions logged for <strong>${label}</strong>. Log a few trades and the audit fills in.</div>`; return; }

      const s = stat(list), ord = list.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);
      const byDay = {}, cnt = {}; list.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + Number(t.pnl); cnt[t.date] = (cnt[t.date] || 0) + 1; });
      const dates = Object.keys(byDay).sort(); let c = 0, peak = 0, dd = 0;
      const eq = dates.map(d => { c += byDay[d]; peak = Math.max(peak, c); dd = Math.max(dd, peak - c); return c; });
      let cw = 0, cl = 0, ws = 0, ls = 0;
      ord.forEach(t => { const p = Number(t.pnl); if (p > 0) { cw++; cl = 0; } else if (p < 0) { cl++; cw = 0; } else { cw = cl = 0; } ws = Math.max(ws, cw); ls = Math.max(ls, cl); });
      let tiltN = 0, tiltPnl = 0;
      dates.forEach(d => { let lost = false; ord.filter(t => t.date === d).forEach(t => { if (lost && TILT.includes(t.mistake)) { tiltN++; tiltPnl += Number(t.pnl); } if (Number(t.pnl) < 0) lost = true; }); });
      const avgDay = list.length / dates.length, heavy = dates.filter(d => cnt[d] >= Math.max(4, avgDay * 1.5) && byDay[d] < 0);
      const rs = list.filter(t => Number(t.riskR) > 0).map(t => Number(t.pnl) / Number(t.riskR)), breach = rs.filter(r => r < -1.25).length;
      const leaks = groupBy(list.filter(t => !isClean(t)), t => t.mistake).map(L => ({ ...L, cost: sum(list.filter(t => t.mistake === L.k && Number(t.pnl) < 0).map(t => Number(t.pnl))) })).sort((a, b) => a.cost - b.cost);
      const cleanNet = sum(list.filter(isClean).map(t => Number(t.pnl))), leakNet = s.net - cleanNet;
      const disc = Math.round(100 * list.filter(isClean).length / s.n);
      const score = Math.round(0.5 * disc + 0.3 * Math.min(s.pf === Infinity ? 2 : s.pf, 2) / 2 * 100 + 0.2 * (s.net > 0 ? 100 : 30));
      const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';
      const setups = groupBy(list, t => t.setup || 'Unspecified'), syms = groupBy(list, t => symKey(t.symbol) || '—'), wd = groupBy(list, t => WD[new Date(t.date + 'T00:00:00').getDay()]);
      wd.sort((a, b) => ((WD.indexOf(a.k) + 6) % 7) - ((WD.indexOf(b.k) + 6) % 7));

      let prevTxt = '';
      if (auditScope === 'month') {
        const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y;
        const pl = trades.filter(t => { const [a, b] = t.date.split('-').map(Number); return a === py && b - 1 === pm; });
        if (pl.length) { const p = stat(pl), d = s.net - p.net; prevTxt = ` Versus ${months[pm]}: net ${d >= 0 ? 'up' : 'down'} ${formatCurrencyPlain(Math.abs(d))}, win rate ${s.wr >= p.wr ? 'up' : 'down'} ${Math.abs(Math.round((s.wr - p.wr) * 100))} pts, profit factor ${pfTxt(p.pf)} → ${pfTxt(s.pf)}.`; }
      }

      const ins = [], add = (sev, t) => ins.push({ sev, t });
      if (leaks.length && leaks[0].cost < 0) { const L = leaks[0]; add('bad', `<strong>${escHtml(L.k)}</strong> is your costliest leak: ${L.n} trades, ${formatCurrencyPlain(L.cost)} in losses (${s.gl ? Math.round(-L.cost / s.gl * 100) : 0}% of all losses). Rule: ${LEAK_RULES[L.k] || 'write a one-line rule and review it before each session.'}`); }
      if (leakNet < 0) add('warn', `Without the trades that broke your rules, this period would read ${formatCurrencyPlain(cleanNet)} instead of ${formatCurrencyPlain(s.net)}.`);
      if (tiltN >= 2) add(tiltPnl < 0 ? 'bad' : 'warn', `${tiltN} trades came right after a loss and were tagged as tilt behaviour, netting ${formatCurrencyPlain(tiltPnl)}. A "two losses and done" rule targets this.`);
      if (s.n >= 8 && s.wr < s.be) add('bad', `You win ${Math.round(s.wr * 100)}% but need ${Math.round(s.be * 100)}% at your current payoff (avg win ${formatCurrencyPlain(s.aw)}, avg loss ${formatCurrencyPlain(s.al)}). Cut losers sooner or hold winners longer.`);
      else if (s.n >= 8 && s.net > 0) add('good', `Positive edge: ${formatCurrencyPlain(s.exp)} per trade with a ${Math.round(s.wr * 100)}% win rate (break-even is ${Math.round(s.be * 100)}%).`);
      const worstSetup = setups.filter(x => x.n >= 3 && x.net < 0).pop(), bestSetup = setups.find(x => x.n >= 3 && x.net > 0);
      if (worstSetup) add('bad', `<strong>${escHtml(worstSetup.k)}</strong> is losing money: ${worstSetup.n} trades, ${formatCurrencyPlain(worstSetup.net)}. Pause it or trade it at half size until the numbers improve.`);
      if (bestSetup) add('good', `<strong>${escHtml(bestSetup.k)}</strong> is your best playbook: ${bestSetup.n} trades, ${Math.round(bestSetup.wr * 100)}% win, ${formatCurrencyPlain(bestSetup.net)}.`);
      const badDay = wd.filter(x => x.n >= 3 && x.net < 0).sort((a, b) => a.net - b.net)[0];
      if (badDay) add('warn', `${badDay.k} is your weakest weekday (${badDay.n} trades, ${formatCurrencyPlain(badDay.net)}). Consider smaller size that day.`);
      const badSym = syms.filter(x => x.n >= 3 && x.net < 0).pop();
      if (badSym) add('warn', `<strong>${escHtml(badSym.k)}</strong> keeps costing you: ${badSym.n} trades, ${formatCurrencyPlain(badSym.net)}.`);
      if (heavy.length) add('warn', `Overtrading: ${heavy.length} heavy day${heavy.length > 1 ? 's' : ''} (${Math.round(Math.max(...heavy.map(d => cnt[d])))} trades at most) finished red. Cap trades per day.`);
      if (breach) add('bad', `${breach} trade${breach > 1 ? 's' : ''} lost more than 1.25× the planned risk. Your stop is not being respected.`);
      if (disc >= 90 && s.n >= 5) add('good', `Discipline is ${disc}%. Almost every trade followed the plan.`);
      ins.sort((a, b) => ({ bad: 0, warn: 1, good: 2 }[a.sev] - { bad: 0, warn: 1, good: 2 }[b.sev]));

      const bestD = dates.reduce((a, d) => byDay[d] > byDay[a] ? d : a, dates[0]), worstD = dates.reduce((a, d) => byDay[d] < byDay[a] ? d : a, dates[0]);
      const card = (l, v, sub, col) => `<div class="ai-stat-card"><div class="label">${l}</div><div class="val" style="${col ? 'color:' + col : ''}">${v}</div><div class="ai-sub">${sub}</div></div>`;
      content.innerHTML = `
        ${auditHero(score, grade, ins)}
        <div class="ai-headline-box"><strong>${s.n} trades</strong> over <strong>${dates.length} sessions</strong> netted <strong style="color:${pnlColor(s.net)}">${formatCurrencyPlain(s.net)}</strong>. ${leaks.length ? `<strong>${list.length - list.filter(isClean).length}</strong> broke your rules, costing <strong>${formatCurrencyPlain(sum(leaks.map(l => l.cost)))}</strong> in losses.` : 'No rule breaks were logged.'}${prevTxt}</div>
        <div id="quarkGeminiCoachPanel" style="border:1px solid rgba(213,177,74,.55);background:linear-gradient(135deg,rgba(213,177,74,.12),rgba(255,255,255,.025));border-radius:16px;padding:18px;margin:18px 0 22px;box-shadow:0 8px 28px rgba(0,0,0,.18)">
          ${liveGeminiCoachHtml()}
        </div>
        <div class="ai-grid-stats">
          ${card('Execution score', `${grade} · ${score}`, 'Discipline 50%, profit factor 30%, profitable 20%', score >= 70 ? 'var(--emerald)' : score >= 55 ? 'var(--amber)' : 'var(--rose)')}
          ${card('Net P&L', formatCurrencyPlain(s.net), `${formatCurrencyPlain(s.exp)} per trade`, pnlColor(s.net))}
          ${card('Win rate', Math.round(s.wr * 100) + '%', `Break-even at ${Math.round(s.be * 100)}%`)}
          ${card('Profit factor', pfTxt(s.pf), `${formatCurrencyPlain(s.gp)} / ${formatCurrencyPlain(s.gl)}`)}
          ${card('Max drawdown', formatCurrencyPlain(-dd), 'Peak to trough, by day', dd ? 'var(--rose)' : '')}
          ${card('Best day', formatCurrencyPlain(byDay[bestD]), bestD, pnlColor(byDay[bestD]))}
          ${card('Worst day', formatCurrencyPlain(byDay[worstD]), worstD, pnlColor(byDay[worstD]))}
          ${card('Streaks', `${ws}W / ${ls}L`, rs.length ? `Avg ${(sum(rs) / rs.length).toFixed(2)}R over ${rs.length} trades` : 'Add planned risk to see R')}
        </div>
        ${eq.length > 1 ? `<div class="ai-sec">Equity curve</div>${eqSvg(eq)}` : ''}
        <div class="ai-sec">What to work on</div>
        <div class="ai-ins">${ins.length ? ins.slice(0, 7).map(i => `<div class="${i.sev}">${i.t}</div>`).join('') : '<div>Not enough data for a pattern yet. Keep logging.</div>'}</div>
        ${improvementCoachHtml(ins, list)}
        ${leaks.length ? `<div class="ai-sec">Leak cost</div>${tbl(['Mistake', 'Trades', 'Loss cost', 'Lucky wins'], leaks.map(L => `<tr><td>${escHtml(L.k)}</td><td>${L.n}</td><td style="color:var(--rose)">${formatCurrencyPlain(L.cost)}</td><td style="color:var(--amber)">${formatCurrencyPlain(sum(list.filter(t => t.mistake === L.k && Number(t.pnl) > 0).map(t => Number(t.pnl))))}</td></tr>`))}` : ''}
        <div class="ai-sec">Setup P&amp;L</div>${auditBars(setups.slice(0, 8))}
        <div class="ai-sec">By setup</div>${tbl(['Setup', ...TH.slice(1)], setups.map(x => row(x.k, x)))}
        <div class="ai-sec">By instrument</div>${tbl(['Symbol', ...TH.slice(1)], syms.slice(0, 8).map(x => row(x.k, x)))}
        ${weeklyIntelligenceHtml(list)}
        <div class="ai-sec">Weekday P&amp;L</div>${auditBars(wd)}
        <div class="ai-sec">By weekday</div>${tbl(['Day', ...TH.slice(1)], wd.map(x => row(x.k, x)))}
        ${screenshotReviewHtml(list)}
        ${notesSectionHtml(list)}
        <p class="ai-sub">${s.n < 20 ? `Only ${s.n} trades: treat these as hints, not proof. ` : ''}Rule-based audit metrics are calculated on this device. If you request Gemini coaching, the journal fields shown in this audit are sent to Firebase AI Logic for analysis. Not investment advice.</p>`;
    }

    const NOTE_THEMES = [
      ['Impatience / rushing', /impatien|rush|hurry|too fast|forced|urgen/i],
      ['Distraction', /distract|phone|noise|scroll|multitask/i],
      ['Fear / hesitation', /fear|scared|hesitat|afraid|freez|doubt/i],
      ['Greed / oversizing', /greed|oversiz|too big|size up|overconfid/i],
      ['Revenge / tilt', /revenge|angry|anger|tilt|frustrat|upset|annoyed/i],
      ['FOMO / chasing', /fomo|chas(e|ing)|missed|late entry/i],
      ['Followed plan', /followed|as planned|per plan|checklist|stuck to/i],
      ['Session timing', /\bopen(ing)?\b|lunch|expiry|pre-?open|first hour|last hour|session/i]
    ];
