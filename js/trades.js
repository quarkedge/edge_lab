    // Separate section on the AI audit: summarises the journal notes only, never mixed into the score or insights
    function notesSectionHtml(list) {
      const head = '<div class="ai-sec">Psychology &amp; session notes</div>';
      const withNotes = list.filter(t => String(t.notes || '').trim())
        .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id);
      if (!withNotes.length) return head + '<div class="ai-sub">No Psychology &amp; Session Context Notes written for this period. Add a note to a trade in the calendar to see its themes here.</div>';
      const themes = NOTE_THEMES.map(([label, re]) => ({ label, hits: withNotes.filter(t => re.test(t.notes)) }))
        .filter(x => x.hits.length).sort((a, b) => b.hits.length - a.hits.length);
      const themeTbl = themes.length
        ? tbl(['Theme', 'Notes', 'Net P&amp;L'], themes.map(x => { const n = sum(x.hits.map(t => Number(t.pnl))); return `<tr><td>${x.label}</td><td>${x.hits.length}</td><td style="color:${pnlColor(n)}">${formatCurrencyPlain(n)}</td></tr>`; }))
        : '<div class="ai-sub">No recurring theme found in your notes.</div>';
      const recent = withNotes.slice(0, 6).map(t => {
        const raw = String(t.notes).trim(), short = raw.length > 180 ? raw.slice(0, 180) + '…' : raw;
        return `<div class="ai-sub" style="margin-top:8px"><strong>${escHtml(t.date)}</strong> · ${escHtml(t.symbol || '—')} · ${formatCurrencyPlain(Number(t.pnl))}<br>${escHtml(short)}</div>`;
      }).join('');
      return head
        + `<div class="ai-sub">${withNotes.length} note${withNotes.length > 1 ? 's' : ''} in this period, summarised separately from the score above.</div>`
        + themeTbl + recent
        + (withNotes.length > 6 ? `<div class="ai-sub">Showing the 6 most recent of ${withNotes.length} notes.</div>` : '');
    }

    function openTradeModal(dateKey) {
      if (!currentSessionUser) {
        alert("Please sign in or create an account to log and edit trades.");
        openLoginModalFromProfile();
        return;
      }
      selectedDate = dateKey;
      document.getElementById('modalDateTitle').textContent = `Journal — ${dateKey}`;
      tradeModalOverlay.style.display = 'flex';
      const dayTrades = trades.filter(t => t.date === selectedDate);
      resetFormState();
      if (dayTrades.length > 0) { tradeForm.style.display = 'none'; btnShowForm.style.display = 'flex'; }
      else { tradeForm.style.display = 'block'; btnShowForm.style.display = 'none'; }
      renderModalTrades();
    }

    function showTradeForm() { tradeForm.style.display = 'block'; btnShowForm.style.display = 'none'; btnCancelEdit.style.display = 'inline-block'; }
    function cancelEditOrCollapse() { resetFormState(); if (trades.filter(t => t.date === selectedDate).length > 0) { tradeForm.style.display = 'none'; btnShowForm.style.display = 'flex'; } }
    function resetFormState() { tradeForm.reset(); editTradeId.value = ''; btnSubmitForm.textContent = 'Record Execution'; btnCancelEdit.style.display = 'none'; }

    function startEditTrade(id) {
      const trade = trades.find(t => t.id === id);
      if (!trade) return;
      tradeForm.style.display = 'block'; btnShowForm.style.display = 'none';
      editTradeId.value = trade.id;
      document.getElementById('symbol').value = trade.symbol || '';
      document.getElementById('direction').value = trade.direction || 'Long';
      document.getElementById('pnl').value = trade.pnl;
      document.getElementById('riskR').value = trade.riskR || '';
      document.getElementById('setup').value = trade.setup;
      document.getElementById('mistake').value = trade.mistake || 'None';
      document.getElementById('notes').value = trade.notes || '';
      document.getElementById('tradeImage').value = '';
      btnSubmitForm.textContent = 'Update Execution';
      btnCancelEdit.style.display = 'inline-block';
      tradeModalBox.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function formatTradeNotes(text) {
      if (!text) return '';
      let cleaned = text.trim();
      if (cleaned.startsWith('"') && cleaned.endsWith('"')) cleaned = cleaned.slice(1, -1);
      return cleaned.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function renderModalTrades() {
      const container = document.getElementById('modalTradeList');
      const header = document.getElementById('tradeListHeader');
      container.innerHTML = '';
      const dayTrades = trades.filter(t => t.date === selectedDate);
      if (dayTrades.length === 0) {
        header.style.display = 'none';
        container.innerHTML = `<div style="font-size:0.85rem; color:var(--text-muted); text-align:center; padding: 12px 0;">No trades recorded for this session yet.</div>`;
        return;
      }
      header.style.display = 'block';
      header.textContent = `Recorded Session Executions (${dayTrades.length})`;
      dayTrades.forEach(t => {
        const row = document.createElement('div');
        row.className = 'trade-row';
        const rDisplay = t.riskR ? ` (${(Number(t.pnl) / Number(t.riskR)).toFixed(1)}R)` : '';
        const isLong = (t.direction || 'Long') === 'Long';
        const mistakeDisplay = t.mistake && t.mistake !== 'None' ? `<div style="color:var(--amber); font-size:0.82rem; font-weight:600; background:rgba(245, 158, 11, 0.1); padding: 6px 10px; border-radius:6px; display:inline-block; align-self:flex-start;">⚠️ Execution Leak: ${escHtml(t.mistake)}</div>` : '';
        const notesDisplay = t.notes ? `<div class="trade-notes-card">${formatTradeNotes(t.notes)}</div>` : '';
        const photoThumb = t.imageBase64 ? `<a class="chart-thumb-link" data-lightbox="1" style="cursor:pointer"><svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg> View Attached Chart Screenshot</a>` : '';
        row.innerHTML = `
          <div class="trade-row-top">
            <div class="trade-title-group">
              <span class="trade-symbol">${escHtml(t.symbol)}</span>
              <span class="trade-dir-badge ${isLong ? 'long' : 'short'}">${isLong ? 'Long' : 'Short'}</span>
              <span class="trade-setup-tag">${escHtml(t.setup)}</span>
            </div>
            <div class="trade-row-actions">
              <span class="trade-pnl-pill" style="color:${Number(t.pnl) >= 0 ? 'var(--emerald)' : 'var(--rose)'}">${formatCurrency(Number(t.pnl))}${rDisplay}</span>
              <button class="action-btn edit" onclick="startEditTrade(${Number(t.id)})">${svgIcon('pencil')} Edit</button>
              <button class="action-btn delete" onclick="deleteTrade(${Number(t.id)})">${svgIcon('trash')}</button>
            </div>
          </div>
          ${mistakeDisplay} ${notesDisplay} ${photoThumb}
        `;
        const lb = row.querySelector('[data-lightbox]');
        if (lb) lb.addEventListener('click', () => openLightbox(t.imageBase64));
        container.appendChild(row);
      });
    }

        function openLightbox(src) {
      if (!/^data:image\//i.test(src || '')) return;
      lightboxImg.src = src; lightboxOverlay.style.display = 'flex';
    }
    lightboxOverlay.onclick = () => { lightboxOverlay.style.display = 'none'; };

        async function deleteTrade(id) {
      if (!confirm('Delete this execution? This cannot be undone.')) return;
      if (editTradeId.value == id) resetFormState();
      const backup = trades;
      trades = trades.filter(t => t.id !== id);
      const ok = await persistAllTradeData();
      if (!ok) trades = backup;
      if (trades.filter(t => t.date === selectedDate).length === 0) { tradeForm.style.display = 'block'; btnShowForm.style.display = 'none'; }
      renderModalTrades(); renderDashboard();
    }

        function compressImageFile(file, callback, maxWidth = 1280) {
      if (!file || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 8 * 1024 * 1024) { alert('Please use a JPG, PNG, WebP or GIF image under 8 MB.'); return callback(null); }
      const reader = new FileReader();
      reader.onerror = () => callback(null);
      reader.onload = function (event) {
        const img = new Image();
        img.onerror = () => callback(null);
        img.onload = function () {
          let width = img.width, height = img.height;
          if (width > maxWidth) { height = Math.round((height * maxWidth) / width); width = maxWidth; }
          const canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          callback(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }

    closeTradeModal.onclick = () => { tradeModalOverlay.style.display = 'none'; resetFormState(); };
    closeAiModal.onclick = () => aiModalOverlay.style.display = 'none';
    if (openAiReportBtn) openAiReportBtn.onclick = generateMonthlyAudit;
    if (topAiButton) topAiButton.onclick = generateMonthlyAudit;

    window.onclick = (e) => { 
      if (e.target === tradeModalOverlay) { tradeModalOverlay.style.display = 'none'; resetFormState(); }
      if (e.target === aiModalOverlay) aiModalOverlay.style.display = 'none'; 
    };

    monthSelect.addEventListener('change', renderDashboard);
    yearSelect.addEventListener('change', renderDashboard);

    tradeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('tradeImage');
      const file = fileInput.files[0];
      if (file) {
        compressImageFile(file, (compressedBase64) => {
          if (!compressedBase64) alert('That image could not be read, so the trade is saved without a screenshot.');
          saveTradeRecord(compressedBase64 || undefined);
        });
      } else {
        let existingImg = null;
        if (editTradeId.value) {
          const oldTrade = trades.find(t => t.id == editTradeId.value);
          if (oldTrade) existingImg = oldTrade.imageBase64;
        }
        saveTradeRecord(existingImg);
      }
    });

    async function saveTradeRecord(imageBase64) {
      const isEditing = Boolean(editTradeId.value);
      if (isEditing) {
        const index = trades.findIndex(t => t.id == editTradeId.value);
        if (index !== -1) {
          trades[index].symbol = document.getElementById('symbol').value.trim().toUpperCase();
          trades[index].direction = document.getElementById('direction').value;
          trades[index].pnl = parseFloat(document.getElementById('pnl').value);
          trades[index].riskR = parseFloat(document.getElementById('riskR').value) || null;
          trades[index].setup = document.getElementById('setup').value;
          trades[index].mistake = document.getElementById('mistake').value;
          trades[index].notes = document.getElementById('notes').value;
          if (imageBase64 !== undefined) trades[index].imageBase64 = imageBase64;
        }
      } else {
        trades.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          date: selectedDate,
          symbol: document.getElementById('symbol').value.trim().toUpperCase(),
          direction: document.getElementById('direction').value,
          pnl: parseFloat(document.getElementById('pnl').value),
          riskR: parseFloat(document.getElementById('riskR').value) || null,
          setup: document.getElementById('setup').value,
          mistake: document.getElementById('mistake').value,
          notes: document.getElementById('notes').value,
          imageBase64: imageBase64
        });
      }
      const saved = await persistAllTradeData();
      if (!saved) return;
      resetFormState();
      tradeForm.style.display = 'none';
      btnShowForm.style.display = 'flex';
      renderModalTrades();
      renderDashboard();
    }
