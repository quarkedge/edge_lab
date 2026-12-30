(() => {
  const make = (parent, text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gx-row'; b.textContent = text; b.onclick = fn;
    parent.appendChild(b); return b;
  };
  const boxes = [...document.querySelectorAll('.gx')];
  const open = (box, on) => {
    box.classList.toggle('open', on);
    box.querySelector('.gx-fab,.gx-main').setAttribute('aria-expanded', on);
  };
  const closeAll = () => boxes.forEach(b => open(b, false));
  document.addEventListener('click', e => { if (!e.target.closest('.gx')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

  // Skeletons over the real feature cards, resolved by a passing light
  const host = document.getElementById('homeAbout');
  if (!host) return;
  const cards = [...host.querySelectorAll('.about-card')];
  if (!cards.length) return;
  cards.forEach(c => { c.classList.add('sk'); c.insertAdjacentHTML('beforeend', '<div class="sk-bones" aria-hidden="true"><b></b><b></b><b></b><b></b></div>'); });
  const bar = document.createElement('div');
  bar.className = 'sk-bar';
  const press = b => bar.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const load = (shared, b) => {
    host.classList.toggle('sk-shared', shared); press(b);
    cards.forEach(c => { c.style.setProperty('--d', '0s'); c.classList.add('loading'); });
  };
  const add = (text, fn, toggle) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; if (toggle) b.setAttribute('aria-pressed', 'false');
    b.onclick = () => fn(b); bar.appendChild(b); return b;
  };
  add('Gradient per bone', b => load(false, b), true);
  add('One shared sweep', b => load(true, b), true);
  add('Resolve', () => {
    const left = host.getBoundingClientRect().left, width = host.clientWidth || 1;
    cards.forEach(c => { c.style.setProperty('--d', ((c.getBoundingClientRect().left - left) / width).toFixed(2) + 's'); c.classList.remove('loading'); });
  });
  host.prepend(bar);
})();
