(function () {
  const nav = document.getElementById('siteNav'), right = nav.querySelector('.nav-group.right');
  const signIn = right.querySelector(':scope > .nav-btn-ghost'), nameEl = document.getElementById('displayUsername');
  const wrap = document.createElement('div');
  wrap.className = 'tb-wrap';
  wrap.innerHTML = '<button type="button" class="tb-profile" aria-haspopup="true" aria-expanded="false"><span class="tb-av"></span>Profile <span aria-hidden="true">⌄</span></button><div class="tb-menu"></div>';
  signIn.after(wrap);
  const btn = wrap.firstChild, menu = wrap.lastChild;
  const toggle = open => { menu.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  [['My dashboard', () => navGo('perf')], ['Change name', () => openNameModal()], ['Change password', () => openChangePasswordModal()],
   ['Light / dark theme', () => toggleDarkMode()], ['FAQ', () => openFaq()], ['Sign out', () => logoutTerminal()]].forEach(([label, run]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = () => { toggle(false); run(); }; menu.append(b);
  });
  btn.onclick = () => toggle(!menu.classList.contains('open'));
  document.addEventListener('click', e => { if (!wrap.contains(e.target)) toggle(false); });
  function sync() {
    const inNow = !!currentSessionUser && nameEl.textContent.trim() !== 'Guest Visitor';
    signIn.style.display = inNow ? 'none' : '';
    btn.style.display = inNow ? 'flex' : 'none';
    btn.firstChild.textContent = (nameEl.textContent.trim()[0] || 'G').toUpperCase();
    if (!inNow) toggle(false);
  }
  new MutationObserver(sync).observe(nameEl, { childList: true, characterData: true, subtree: true });
  sync();
})();
