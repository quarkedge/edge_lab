(() => {
  // Account box sits above the menu
  const wrap = document.getElementById('profileWrapper'), nav = document.querySelector('.qnav');
  if (!wrap || !nav) return;
  nav.before(wrap);

  // Tool tray: one travelling tag, plus keyboard shortcuts
  const keys = { perf: '1', inst: '2', cal: '3', news: '4', tools: '5', audit: '6', learn: '7', about: '8' };
  const tag = document.createElement('div');
  tag.className = 'tr-tag'; document.body.appendChild(tag);
  const show = (node, text, side) => {
    tag.textContent = text;
    const r = node.getBoundingClientRect();
    const x = side ? r.right + 10 : r.left + r.width / 2 - tag.offsetWidth / 2;
    const y = side ? r.top + r.height / 2 - tag.offsetHeight / 2 : r.bottom + 8;
    tag.style.transform = `translate(${x}px,${y}px)`; tag.classList.add('on');
  };
  const hide = () => tag.classList.remove('on');
  const bind = (node, text, side) => {
    node.addEventListener('pointerenter', () => show(node, text, side));
    node.addEventListener('focus', () => show(node, text, side));
    node.addEventListener('pointerleave', hide); node.addEventListener('blur', hide);
  };
  const byKey = {};
  nav.querySelectorAll('.qn-item').forEach(node => {
    const name = node.textContent.trim();
    const key = keys[node.dataset.qn] || (name === 'Markets' ? 'm' : name === 'Portfolio' ? 'p' : '');
    if (key) byKey[key] = node;
    bind(node, key ? `${name}  (${key.toUpperCase()})` : name, true);
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if ([...document.querySelectorAll('[class*="overlay"]')].some(o => o.getClientRects().length && getComputedStyle(o).visibility !== 'hidden')) return;
    const node = byKey[e.key.toLowerCase()];
    if (node) node.click();
  });

  const out = document.querySelector('#profileDropdown .dropdown-btn.danger');
  if (out) out.textContent = 'Sign out';
})();
