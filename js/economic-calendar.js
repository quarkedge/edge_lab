(function () {
  const SRC = {"RBI": "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422", "MOSPI": "https://www.mospi.gov.in/uploads/documents/releaseCalender/1796812454321-ARC%202026-27%20updated%20till%20November%202026.pdf", "NSE": "https://nsearchives.nseindia.com/content/circulars/CMTR78111.pdf"};
  const EVENTS = [["2027-01-07", "GDP: First Advance Estimates, FY 2026-27", "MOSPI"], ["2027-01-12", "CPI inflation", "MOSPI"], ["2027-01-26", "NSE holiday: Republic Day", "NSE"], ["2027-01-28", "Industrial production (IIP)", "MOSPI"], ["2027-02-03", "RBI monetary policy meeting, 3 to 5 Feb", "RBI", "2027-02-05"], ["2027-02-12", "CPI inflation", "MOSPI"], ["2027-02-26", "GDP: Q3 and Second Advance Estimates", "MOSPI"], ["2027-02-28", "Industrial production (IIP)", "MOSPI"], ["2027-03-10", "NSE holiday: Id-Ul-Fitr", "NSE"], ["2027-03-12", "CPI inflation", "MOSPI"], ["2027-03-22", "NSE holiday: Holi", "NSE"], ["2027-03-26", "NSE holiday: Good Friday", "NSE"], ["2027-03-28", "Industrial production (IIP)", "MOSPI"], ["2027-04-14", "NSE holiday: Ambedkar Jayanti", "NSE"], ["2027-04-15", "NSE holiday: Ram Navami", "NSE"], ["2027-04-19", "NSE holiday: Mahavir Jayanti", "NSE"], ["2027-05-17", "NSE holiday: Bakri Id", "NSE"], ["2027-06-16", "NSE holiday: Muharram", "NSE"], ["2027-10-29", "NSE holiday: Diwali Laxmi Pujan (Muhurat trading)", "NSE"]];
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const up = EVENTS.filter(e => (e[3] || e[0]) >= today);
  const fmt = (d, o) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', Object.assign({ timeZone: 'UTC' }, o));
  const box = document.getElementById('inEcoRows'), next = document.getElementById('ecoNext');
  if (up.length) {
    const days = Math.max(0, Math.round((Date.parse(up[0][0]) - Date.parse(today)) / 864e5));
    next.innerHTML = '<div><small>Next event</small><b>' + up[0][1] + '</b><div>' + fmt(up[0][0], { weekday: 'long', day: 'numeric', month: 'long' }) + '</div></div><div class="eco-in">' + (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : 'In ' + days + ' days') + '</div>';
  } else next.innerHTML = '<b>No upcoming dates listed. This calendar needs updating.</b>';
  function show(filter) {
    let month = '';
    box.innerHTML = up.filter(e => !filter || e[2] === filter).map(e => {
      const m = fmt(e[0], { month: 'long', year: 'numeric' });
      const head = m === month ? '' : '<div class="eco-month">' + (month = m) + '</div>';
      return head + '<div class="eco-row"><div class="eco-date"><b>' + fmt(e[0], { day: 'numeric' }) + '</b><span>' + fmt(e[0], { weekday: 'short' }) + '</span></div><div class="eco-name">' + e[1] + '</div><a class="eco-src ' + e[2] + '" href="' + SRC[e[2]] + '" target="_blank" rel="noopener">' + e[2] + '</a></div>';
    }).join('');
  }
  document.getElementById('ecoTabs').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    ev.currentTarget.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    show(b.dataset.f);
  });
  show('');
})();
