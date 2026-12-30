(() => {
  // PUT YOUR REAL DETAILS HERE. Empty ones show as "Not added yet".
  const CONTACT = {
    email: '',
    phone: '',
    address: '',
    social: { Instagram: '', X: '', LinkedIn: '', YouTube: '' }
  };
  const about = document.getElementById('aboutView');
  if (!about) return;
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const link = (text, href) => {
    const a = node('a', '', text); a.href = href;
    if (href.startsWith('https:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  };
  const section = node('div', 'ct'), head = node('div', 'ct-head'), col = node('div', 'ct-col');
  head.appendChild(node('h2', '', 'Say hello'));
  const row = (label, items) => {
    const r = node('div', 'ct-row');
    r.appendChild(node('small', '', label));
    if (items.length) r.append(...items); else r.appendChild(node('span', '', 'Not added yet'));
    col.appendChild(r);
  };
  const { email, phone, address, social } = CONTACT;
  row('Email', email ? [link(email, 'mailto:' + email)] : []);
  row('Phone', phone ? [link(phone, 'tel:' + phone.replace(/\s/g, ''))] : []);
  row('Studio address', address ? [node('span', '', address)] : []);
  row('Social', Object.entries(social).filter(([, url]) => url).map(([name, url]) => link(name, url)));
  section.append(head, col);
  about.appendChild(section);
})();
;
/* ===== FAQ panel: topic nav, accordion, per-answer links ===== */
(function () {
  const FAQ = [
    { id: 'getting-started', t: 'Getting started', q: [
      ['what-is-quark', 'What is Quark?', 'Quark is a trading journal and toolkit for Indian markets. You log trades, see which instruments and setups actually pay you, and let the AI Edge Audit show where your discipline slips.'],
      ['need-account', 'Do I need an account?', 'Tools, charts, news and the Learning Centre work without one. Logging trades needs an account, so your journal is saved to you and follows you across devices.'],
      ['first-trade', 'How do I log my first trade?', 'Open the trading calendar, tap a day, then fill in the ticker, direction, net P&L and setup. Add a mistake tag, notes and a chart screenshot if you want. Save it and the day turns green or red.'] ] },
    { id: 'journal', t: 'Journal & audit', q: [
      ['audit-score', 'What does the AI Edge Audit measure?', 'It scores execution from discipline (50%), profit factor (30%) and whether the period was profitable (20%). It also shows expectancy, drawdown, your costliest mistakes and one rule to work on. Everything is calculated on your device from fixed rules.'],
      ['screenshots', 'Can I attach chart screenshots?', 'Yes. Use a JPG, PNG, WebP or GIF under 8 MB. Quark compresses it automatically before saving.'],
      ['instruments', 'How do instruments work?', 'Every symbol you trade gets its own calendar under Instruments, with its own net P&L, win rate and profit factor for the month.'] ] },
    { id: 'account', t: 'Account & security', q: [
      ['sign-in', 'How do I sign in?', 'Use your email and a password of 10 or more characters with letters and numbers, or continue with Google.'],
      ['forgot-password', 'I forgot my password. What now?', 'Choose Forgot Password on the sign-in window, enter your email, and we send a reset link. Check your spam folder if it does not arrive.'],
      ['privacy', 'Is my journal private?', 'Your journal is linked to your account, and the database rules are set so each account reads only its own trades. Log out on shared devices.'] ] },
    { id: 'markets', t: 'Markets & tools', q: [
      ['data-source', 'Where do charts and news come from?', 'Charts and market widgets are TradingView embeds. Headlines come from Google News (India edition) and open on the publisher\u2019s site. Data can lag live prices.'],
      ['calculators', 'How exact are the calculators?', 'They are estimates. Charge rates are approximate and change over time, so confirm figures with your broker before you trade.'],
      ['advice', 'Is Quark investment advice?', 'No. Quark is for education and information only. It is not a recommendation to buy or sell any security.'] ] }
  ];
  window.QUARK_FAQ = FAQ;
  const ov = document.getElementById('faqOverlay'), main = document.getElementById('faqMain'), topics = document.getElementById('faqTopics'), panel = document.getElementById('faqPanel');
  const LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0010 18.7l1-1"/></svg>';
  main.innerHTML = FAQ.map(g => `<section class="faq-sec" id="faq-sec-${g.id}" data-g="${g.id}"><h3>${g.t}</h3>${g.q.map(([id, q, a]) => `<article class="faq-item" id="faq-${id}"><button type="button" class="faq-q" aria-expanded="false" aria-controls="faq-a-${id}" data-id="${id}"><span>${q}</span><i class="faq-pm" aria-hidden="true"></i></button><div class="faq-a" id="faq-a-${id}" role="region" aria-label="${q}"><div><p>${a}</p><button type="button" class="faq-copy" data-copy="${id}">${LINK}<span>Copy link</span></button></div></div></article>`).join('')}</section>`).join('');
  topics.innerHTML = FAQ.map(g => `<button type="button" class="faq-topic" data-g="${g.id}"><b style="font-weight:inherit">${g.t}</b><span>${g.q.length}</span></button>`).join('');

  const scroller = () => window.matchMedia('(max-width:860px)').matches ? panel : main;
  function setActive(g) { topics.querySelectorAll('.faq-topic').forEach(b => b.setAttribute('aria-current', b.dataset.g === g ? 'true' : 'false')); }
  function toTopic(g) {
    const sec = document.getElementById('faq-sec-' + g); if (!sec) return;
    const sc = scroller(), bar = sc === panel ? topics.offsetHeight + 8 : 0;
    sc.scrollTo({ top: sec.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - bar - (sc === main ? 40 : 0) });
    setActive(g);
  }
  function spy() {
    const sc = scroller(), line = sc.getBoundingClientRect().top + (sc === panel ? topics.offsetHeight + 40 : 120);
    let cur = FAQ[0].id;
    main.querySelectorAll('.faq-sec').forEach(sec => { if (sec.getBoundingClientRect().top <= line) cur = sec.dataset.g; });
    setActive(cur);
  }
  function setItem(id, open) {
    const it = document.getElementById('faq-' + id); if (!it) return;
    it.classList.toggle('open', open); it.querySelector('.faq-q').setAttribute('aria-expanded', String(open));
  }
  function openItem(id) {
    main.querySelectorAll('.faq-item.open').forEach(i => { if (i.id !== 'faq-' + id) setItem(i.id.slice(4), false); });
    setItem(id, true);
    const it = document.getElementById('faq-' + id), sc = scroller(), bar = sc === panel ? topics.offsetHeight + 12 : 0;
    setTimeout(() => sc.scrollTo({ top: it.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - bar - 90 }), 60);
  }
  const base = () => location.href.split('#')[0];
  function setHash(h) { try { history.replaceState(null, '', base() + h); } catch (e) {} }
  let lastFocus = null;
  window.openFaq = function (id) {
    document.getElementById('siteNav').classList.remove('menu-open');
    if (!ov.classList.contains('open')) { lastFocus = document.activeElement; ov.classList.add('open'); ov.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; setActive(FAQ[0].id); document.getElementById('faqClose').focus({ preventScroll: true }); }
    if (id && document.getElementById('faq-' + id)) { openItem(id); setHash('#faq/' + id); } else { scroller().scrollTo({ top: 0 }); setHash('#faq'); }
  };
  window.closeFaq = function () {
    if (!ov.classList.contains('open')) return;
    ov.classList.remove('open'); ov.setAttribute('aria-hidden', 'true'); document.body.style.overflow = '';
    setHash(''); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };
  document.getElementById('faqClose').addEventListener('click', closeFaq);
  ov.addEventListener('click', e => { if (e.target === ov) closeFaq(); });
  topics.addEventListener('click', e => { const b = e.target.closest('.faq-topic'); if (b) toTopic(b.dataset.g); });
  main.addEventListener('scroll', spy, { passive: true }); panel.addEventListener('scroll', spy, { passive: true });
  main.addEventListener('click', e => {
    const q = e.target.closest('.faq-q');
    if (q) { const id = q.dataset.id, opening = !document.getElementById('faq-' + id).classList.contains('open'); if (opening) { main.querySelectorAll('.faq-item.open').forEach(i => setItem(i.id.slice(4), false)); } setItem(id, opening); setHash(opening ? '#faq/' + id : '#faq'); return; }
    const c = e.target.closest('.faq-copy'); if (!c) return;
    const url = base() + '#faq/' + c.dataset.copy, label = c.querySelector('span'), done = () => { label.textContent = 'Link copied'; setTimeout(() => label.textContent = 'Copy link', 1600); };
    const fallback = () => { const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (x) { label.textContent = 'Press Ctrl+C'; } t.remove(); };
    (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(url).then(done, fallback) : fallback());
  });
  document.addEventListener('keydown', e => {
    if (!ov.classList.contains('open')) return;
    if (e.key === 'Escape') { e.stopPropagation(); closeFaq(); }
    if (e.key === 'Tab') { const f = [...ov.querySelectorAll('button')].filter(b => b.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  }, true);
  function fromHash() { const m = location.hash.match(/^#faq(?:\/([a-z0-9-]+))?$/); if (m) openFaq(m[1]); else if (ov.classList.contains('open') && !location.hash) closeFaq(); }
  window.addEventListener('hashchange', fromHash);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fromHash); else fromHash();
})();
;
/* Home FAQ section (topic tabs + accordion) and About us scroll */
(function () {
  const F = window.QUARK_FAQ, tp = document.getElementById('hfTopics'), list = document.getElementById('hfList');
  if (!F || !tp || !list) return;
  const LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0010 18.7l1-1"/></svg>';
  let cur = 0;
  function draw() {
    tp.innerHTML = F.map((g, i) => `<button type="button" class="faq-topic" data-i="${i}" aria-current="${i === cur}"><b style="font-weight:inherit">${g.t}</b><span>${g.q.length}</span></button>`).join('');
    list.innerHTML = F[cur].q.map(([id, q, a], n) => `<article class="faq-item${n ? '' : ' open'}"><button type="button" class="faq-q" aria-expanded="${!n ? 'true' : 'false'}"><span>${q}</span><i class="faq-pm" aria-hidden="true"></i></button><div class="faq-a" role="region" aria-label="${q}"><div><p>${a}</p><button type="button" class="faq-copy" data-copy="${id}">${LINK}<span>Copy link</span></button></div></div></article>`).join('');
  }
  tp.addEventListener('click', e => { const b = e.target.closest('.faq-topic'); if (b) { cur = +b.dataset.i; draw(); } });
  list.addEventListener('click', e => {
    const q = e.target.closest('.faq-q');
    if (q) { const it = q.parentNode, on = !it.classList.contains('open'); list.querySelectorAll('.faq-item').forEach(x => { x.classList.remove('open'); x.querySelector('.faq-q').setAttribute('aria-expanded', 'false'); }); if (on) { it.classList.add('open'); q.setAttribute('aria-expanded', 'true'); } return; }
    const c = e.target.closest('.faq-copy'); if (!c) return;
    const url = location.href.split('#')[0] + '#faq/' + c.dataset.copy, lab = c.querySelector('span'), ok = () => { lab.textContent = 'Link copied'; setTimeout(() => lab.textContent = 'Copy link', 1600); };
    const fb = () => { const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (x) {} t.remove(); };
    navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(url).then(ok, fb) : fb();
  });
  draw();
  window.goAboutUs = function () {
    document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open'));
    document.getElementById('siteNav').classList.remove('menu-open');
    document.getElementById('aboutUs').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
})();
;
/* Blogs: default landing view, article reader */
(function () {
  const POSTS = [
    { id: 'journal-beats-memory', cat: 'Journaling', t: 'Why a trade journal beats your memory', min: 4,
      ex: 'Memory keeps the big wins and edits out the sloppy entries. A journal keeps both.',
      body: ['After a session, most traders remember the one great trade and the one painful loss. The ten ordinary trades in between fade, and those ordinary trades are where your real habits live.',
             'A journal fixes this by recording the same few facts every time: the symbol, the setup you meant to trade, the result, and whether you followed your plan. Write the mistake tag even when the trade made money. A win that broke your rules is a warning, not a reward.',
             'After a few weeks, patterns show up that no single day can show you. One setup pays steadily. One weekday keeps losing. One mistake costs more than all the others combined. Fix only that one, then review again.'] },
    { id: 'size-before-stock', cat: 'Risk', t: 'Size the position before you pick the stock', min: 5,
      ex: 'Your stop-loss decides how many shares you can buy, not how confident you feel.',
      body: ['Start with the amount you are willing to lose on one trade, often a small fixed share of your capital. Say your capital is ₹5,00,000 and you risk 1% per trade. That is ₹5,000.',
             'Next, find where the trade is proven wrong. If you would buy at ₹200 and exit at ₹190, you risk ₹10 per share. Divide ₹5,000 by ₹10 and you get 500 shares. The number comes from the stop distance, so a tighter stop allows more shares and a wider stop allows fewer.',
             'Do this before you enter, every time. It stops one bad trade from doing outsized damage, and it takes the feeling of certainty out of how big you trade. The position size calculator in Tools does the arithmetic for you.'] },
    { id: 'revenge-trading', cat: 'Psychology', t: 'The second trade after a loss', min: 4,
      ex: 'Revenge trades rarely start with a plan. They start with a wish to get the money back.',
      body: ['A loss stings, and the quickest way to stop the sting feels like another trade. That trade is usually bigger, faster and less planned than the first.',
             'Tag these trades honestly in your journal. When you see how many came right after a loss, and what they cost, the pattern is hard to argue with.',
             'A simple rule helps: after two losses in a row, stop for the day. Close the terminal, walk away, and review the trades tomorrow when the urge has passed.'] },
    { id: 'read-a-candle', cat: 'Basics', t: 'Reading a candle: open, high, low, close', min: 3,
      ex: 'One candle packs four prices and a short story about who was in control.',
      body: ['Each candle covers one time period, such as a day or five minutes. The body spans the open and the close. The thin lines, called wicks, reach the highest and lowest prices of that period.',
             'On most charts a green candle closed above its open and a red one closed below it. Colours can be changed in settings, so check your chart before you read it.',
             'A long wick shows a price that was tested and pushed back. One candle alone proves little, so read it together with the candles around it and the level it formed at.'] },
    { id: 'charges-add-up', cat: 'Costs', t: 'Small wins and the charges that eat them', min: 4,
      ex: 'A trade can be green on the chart and still lose money after costs.',
      body: ['Every trade carries brokerage, exchange fees, taxes and other charges. On a large position they feel small. On a small, quick profit they can take a big share of it.',
             'For example, if a trade makes ₹1,000 before costs and charges come to ₹150, you keep ₹850. If you place many trades like that in a month, the charges become a real line in your results.',
             'Check your broker\u2019s current fee schedule, and include estimated charges when you plan a trade. The risk : reward calculator in Tools shows the net figure, not just the gross one.'] }
  ];
  const grid = document.getElementById('blogGrid'), ov = document.getElementById('blogOverlay'), body = document.getElementById('blogBody');
  grid.innerHTML = POSTS.map(p => `<button type="button" class="bl-card" data-id="${p.id}"><span class="bl-cat">${p.cat}</span><span class="bl-t">${p.t}</span><span class="bl-ex">${p.ex}</span><span class="bl-meta">${p.min} min read</span></button>`).join('');
  let last = null;
  function openPost(id) {
    const p = POSTS.find(x => x.id === id); if (!p) return;
    last = document.activeElement;
    body.innerHTML = `<span class="bl-cat">${p.cat}</span><h2 id="blTitle">${p.t}</h2><div class="bl-meta">${p.min} min read</div>${p.body.map(t => `<p>${t}</p>`).join('')}<p class="bl-note">For education only. This is not investment advice.</p>`;
    body.scrollTop = 0; ov.classList.add('open'); ov.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
    document.getElementById('blogClose').focus({ preventScroll: true });
  }
  function closePost() {
    if (!ov.classList.contains('open')) return;
    ov.classList.remove('open'); ov.setAttribute('aria-hidden', 'true'); document.body.style.overflow = '';
    if (last && last.focus) last.focus({ preventScroll: true });
  }
  grid.addEventListener('click', e => { const c = e.target.closest('.bl-card'); if (c) openPost(c.dataset.id); });
  document.getElementById('blogClose').addEventListener('click', closePost);
  ov.addEventListener('click', e => { if (e.target === ov) closePost(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePost(); }, true);

  // "home" view: Blogs. The dashboard, calendar and other screens open from the sidebar.
  const prevSV = setView;
  setView = function (v) {
    const home = v === 'home';
    prevSV(v);
    document.getElementById('blogsView').style.display = home ? 'block' : 'none';
    document.querySelectorAll('.tab-home').forEach(b => b.classList.toggle('active', home));
    document.querySelector('.header-title-wrap').style.display = home ? 'none' : '';
    ['.btn-today', '#topAiButton'].forEach(q => { const n = document.querySelector(q); if (n) n.style.display = home ? 'none' : ''; });
    if (home) {
      document.getElementById('viewHeading').textContent = 'Home';
      document.querySelector('.month-selector').style.display = 'none';
      document.getElementById('platformsCard').style.display = 'none';
      document.querySelectorAll('.discipline-box, .leak-tracker').forEach(n => n.style.display = 'none');
    }
  };
  document.getElementById('slideDownBtn').addEventListener('click', () => setView('perf'));
  setView('home');
})();
;
(()=>{
const $=id=>document.getElementById(id), still=matchMedia('(prefers-reduced-motion: reduce)').matches;
/* trade photo drop box */
const input=$('tradeImage');
if(input){const z=document.createElement('div');z.className='dz';z.tabIndex=0;z.setAttribute('role','button');input.before(z);input.style.display='none';
const clear=()=>{z.textContent='Drop it here';z.style.cssText=''};clear();
const show=f=>{if(!f||!f.type.startsWith('image/'))return clear();const r=new FileReader();r.onload=()=>{const i=new Image();i.onload=()=>{
const c=document.createElement('canvas');c.width=c.height=20;const x=c.getContext('2d');x.drawImage(i,0,0,20,20);
const a=(p,q)=>x.getImageData(p,q,1,1).data[3];const round=Math.abs(i.width/i.height-1)<.1&&a(0,0)<20&&a(19,19)<20&&a(10,1)>200;
const k=Math.min((z.parentElement.clientWidth||300)/i.width,260/i.height);
z.style.width=i.width*k+'px';z.style.height=i.height*k+'px';z.style.borderRadius=round?'50%':'18px';i.alt='Selected trade screenshot';z.replaceChildren(i)};i.src=r.result};r.readAsDataURL(f)};
z.onclick=()=>input.click();z.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}};
z.ondragover=e=>{e.preventDefault();z.classList.add('over')};z.ondragleave=()=>z.classList.remove('over');
z.ondrop=e=>{e.preventDefault();z.classList.remove('over');const f=e.dataTransfer.files[0];if(!f||!f.type.startsWith('image/'))return;input.files=e.dataTransfer.files;show(f)};
input.addEventListener('change',()=>show(input.files[0]));
$('tradeForm').addEventListener('reset',clear);
new MutationObserver(()=>{if(!input.files.length)clear()}).observe($('tradeModalOverlay'),{attributes:true});}
/* password strength, new accounts only */
const pw=$('authPassword'),w=document.createElement('div');w.className='pw-word';w.setAttribute('aria-live','polite');pw.parentElement.after(w);
const rate=check=>{const v=pw.value;if(!v||!$('tabSignup').classList.contains('active')){w.textContent='';return}
const n=v.length+2*[/[a-z]/,/[A-Z]/,/\d/,/[^\w]/].filter(r=>r.test(v)).length;let l=n<10?0:n<15?1:2;
const bad=check&&/password|qwerty|12345|1234$|admin|letmein/i.test(v);if(bad)l=0;
w.textContent=bad?'Weak. This is one of the first things people guess.':['Weak','Better','Strong'][l];w.style.fontWeight=[400,600,800][l];w.style.color=['var(--rose)','var(--amber)','var(--emerald)'][l]};
pw.addEventListener('input',()=>rate(pw.type==='text'));pw.addEventListener('blur',()=>rate(true));
document.querySelector('.password-eye-btn').addEventListener('click',()=>rate(pw.type==='text'));
['tabLogin','tabSignup'].forEach(i=>$(i).addEventListener('click',()=>rate()));
/* year slider */
const sel=$('yearSelect'),box=document.createElement('span'),btn=document.createElement('button'),pop=document.createElement('div');
box.className='yr';btn.type='button';btn.className='month-nav-btn';btn.style.cssText='width:auto;padding:0 12px';pop.className='yr-list';pop.hidden=true;
pop.innerHTML='<output></output><input type="range" min="1987" step="1" aria-label="Year"><div class="yr-ends"><span>1987</span><span></span></div><p hidden>1987. You slid all the way to Black Monday, when the Dow fell over 22% in a day. Your worst trade suddenly looks fine.</p>';
sel.before(box);box.append(btn,pop);sel.style.display='none';
const out=pop.querySelector('output'),r=pop.querySelector('input'),n=pop.querySelector('p');
r.max=sel.options[0].value;pop.querySelector('.yr-ends').lastChild.textContent=r.max;
const paint=()=>{out.textContent=r.value;n.hidden=r.value!=='1987'};
const sync=()=>{btn.textContent=sel.value+' ▾';r.value=sel.value;paint()};sync();
r.oninput=paint;r.onchange=()=>{sel.value=r.value;sel.dispatchEvent(new Event('change'));sync()};
btn.onclick=()=>{pop.hidden=!pop.hidden;sync()};
document.addEventListener('click',e=>{if(!box.contains(e.target)){pop.hidden=true;sync()}else if(e.target!==btn)btn.textContent=sel.value+' ▾'});
/* sidebar slide button: works on every section, including Calendar */
const side=document.querySelector('.app-workspace aside'),tg=document.createElement('button');
tg.type='button';tg.className='side-toggle';side.after(tg);
const set=shut=>{side.style.setProperty('--sw',side.offsetWidth+'px');side.classList.toggle('shut',shut);side.inert=shut;
tg.textContent=shut?'›':'‹';tg.title=shut?'Show sidebar':'Hide sidebar';tg.setAttribute('aria-label',tg.title);tg.setAttribute('aria-expanded',!shut);
if(!shut&&!still)side.querySelectorAll('.qnav .qn-item').forEach((n,i)=>n.animate([{opacity:0,translate:'-28px 0'},{opacity:1,translate:'0 0'}],{duration:350,delay:150+i*45,fill:'backwards',easing:'ease-out'}))};
tg.onclick=()=>set(!side.classList.contains('shut'));
side.addEventListener('transitionend',e=>{if(e.target===side)dispatchEvent(new Event('resize'))});
tg.textContent='‹';tg.title='Hide sidebar';tg.setAttribute('aria-label',tg.title);tg.setAttribute('aria-expanded','true');
/* blog text types itself in */
const blog=$('blogsView');
if(blog&&!still){const seen=new WeakSet(),io2=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io2.unobserve(e.target);
e.target.querySelectorAll('.lv').forEach((s,i)=>s.animate([{opacity:0},{opacity:1}],{duration:120,delay:i*55,fill:'backwards'}));e.target.style.visibility=''}));
const prep=()=>blog.querySelectorAll('h2,h3,h4,p').forEach(el=>{if(seen.has(el)||el.children.length)return;seen.add(el);
el.replaceChildren(...el.textContent.split(/(\s+)/).map(t=>{if(!t.trim())return t;const s=document.createElement('span');s.className='lv';s.textContent=t;return s}));el.style.visibility='hidden';io2.observe(el)});
prep();new MutationObserver(prep).observe(blog,{childList:true,subtree:true});}
})();
;
(()=>{
const panel=document.getElementById('faqPanel'),b=document.createElement('button');b.type='button';b.className='faq-tg';
const set=shut=>{panel.classList.toggle('shut',shut);b.textContent=shut?'›':'‹';b.title=shut?'Show topics':'Hide topics';b.setAttribute('aria-label',b.title);b.setAttribute('aria-expanded',!shut)};
b.onclick=()=>set(!panel.classList.contains('shut'));panel.append(b);set(false);
/* logo click: reload the site from the top */
const logos=document.querySelectorAll('.nav-logo,.brand-left');
logos.forEach(l=>{l.removeAttribute('onclick');l.title='Refresh Quark';if(l.tagName!=='A'){l.tabIndex=0;l.setAttribute('role','button')}
const go=e=>{e.preventDefault();history.scrollRestoration='manual';history.replaceState(null,'',location.pathname+location.search);scrollTo({top:0,behavior:'instant'});location.reload()};
l.addEventListener('click',go);l.addEventListener('keydown',e=>{if(e.key==='Enter')go(e)})});
})();
;
(()=>{
/* questions section slides in while you scroll down */
const sec=document.getElementById('homeFaq');
if(!sec||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const io=new IntersectionObserver(es=>es.forEach(e=>{const t=e.target;if(e.isIntersecting&&!t.seen){t.seen=true;const left=!t.closest('#hfList');
t.animate([{opacity:0,translate:(left?'-60px':'60px')+' 0'},{opacity:1,translate:'0 0'}],{duration:600,delay:(+t.dataset.n||0)*90,fill:'backwards',easing:'cubic-bezier(.2,.7,.2,1)'})}
else if(!e.isIntersecting&&e.boundingClientRect.top>0)t.seen=false}),{threshold:.15});
const watch=()=>sec.querySelectorAll('#homeFaqT,.faq-lede,#hfTopics .faq-topic,#hfList>*').forEach(el=>{if(el.watched)return;el.watched=true;el.dataset.n=[...el.parentElement.children].indexOf(el);io.observe(el)});
watch();new MutationObserver(watch).observe(sec,{childList:true,subtree:true});
})();
;
(()=>{
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('rv-out',!e.isIntersecting&&e.boundingClientRect.top>0)),{rootMargin:'0px 0px -8% 0px'});
const watch=()=>document.querySelectorAll('#blogsView .bl-card,#aboutUs .faq-h,#aboutUs .faq-lede,#aboutUs .hs-cta,#aboutUs .ab-list>*,#aboutUs .ab-note').forEach(el=>{if(!el.classList.contains('rv')){el.classList.add('rv');io.observe(el)}});
watch();['blogsView','aboutUs'].forEach(id=>{const n=document.getElementById(id);n&&new MutationObserver(watch).observe(n,{childList:true,subtree:true})});
})();
;
/* Add today's Dhan realised P&L to the calendar after market close */
(()=>{
const TAG='DHAN DAY';
const ist=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
return{date:`${p.year}-${p.month}-${p.day}`,closed:!/Sat|Sun/.test(p.weekday)&&+p.hour*60+ +p.minute>=930}};
let busy=false,doneFor='';
async function sync(manual){
const say=m=>{if(manual)alert(m)},{date,closed}=ist(),user=currentSessionUser,key=user+date;
if(busy||(!manual&&doneFor===key))return;
if(!user||!authToken)return say('Sign in first.');
if(!tradesFresh)return say('Your trades are still loading. Try again in a moment.');
if(!closed)return say('This works on weekdays after 3:30 pm IST.');
const mine=()=>trades.find(t=>t.date===date&&t.symbol===TAG);
if(!mine()&&trades.some(t=>t.date===date))return say('You already logged trades for today, so nothing was added. This avoids counting the same profit twice.');
busy=true;
try{
const pos=await brokerApi('positions');
if(user!==currentSessionUser||!tradesFresh)return;
const pnl=Math.round((Array.isArray(pos)?pos:[]).reduce((a,p)=>a+(Number(p.realizedProfit)||0),0)*100)/100;
const old=mine();
if(!old&&(!pnl||trades.some(t=>t.date===date)))return say('Dhan shows no realised profit or loss for today.');
if(old&&old.pnl===pnl){doneFor=key;return say('Today is already up to date.')}
const backup=trades;
const entry={...(old||{id:Date.now(),date,symbol:TAG,direction:'Long',riskR:null,setup:'',mistake:'None',notes:'Added from Dhan: realised P&L in ₹, before charges.'}),pnl};
trades=old?trades.map(t=>t===old?entry:t):[...trades,entry];
if(await persistAllTradeData()){doneFor=key;renderDashboard();say('Added today’s P&L: ₹'+pnl.toLocaleString('en-IN'))}else trades=backup;
}catch(e){say(e.message)}finally{busy=false}
}
// Keep automatic after-close sync; the manual header button has been removed.
setInterval(()=>sync(false),60000);setTimeout(()=>sync(false),8000);
})();
