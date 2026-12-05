const api = {
  async check(recipient, gift) {
    const res = await fetch('/api/check?recipient=' + encodeURIComponent(recipient) + '&gift=' + encodeURIComponent(gift));
    return res.json();
  },
  async listGifts(recipient) {
    const q = recipient ? '?recipient=' + encodeURIComponent(recipient) : '';
    const res = await fetch('/api/gifts' + q);
    const data = await res.json();
    return data.gifts || [];
  },
  async addGift(entry) {
    const res = await fetch('/api/gifts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(entry),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to log gift.');
    return data;
  },
  async stats() {
    const res = await fetch('/api/stats');
    return res.json();
  },
};

function matchList(matches) {
  if (!matches || matches.length === 0) return '';
  const items = matches
    .map((m) => `<li><strong>${escapeHtml(m.gift)}</strong> from ${escapeHtml(m.giver)} (${m.year}, ${escapeHtml(m.occasion)})</li>`)
    .join('');
  return `<p>Matching gifts already given:</p><ul>${items}</ul>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

const checkForm = document.getElementById('check-form');
const checkResult = document.getElementById('check-result');

checkForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const recipient = document.getElementById('check-recipient').value.trim();
  const gift = document.getElementById('check-gift').value.trim();
  checkResult.innerHTML = '<p class="muted">Checking...</p>';
  try {
    const data = await api.check(recipient, gift);
    if (data.duplicate) {
      checkResult.innerHTML =
        `<div class="warn"><p><strong>Already given.</strong> This gift (or a very similar one) was already given to ${escapeHtml(recipient)}.</p>` +
        matchList(data.matches) +
        `<p>Pick something else, or give it to someone new.</p></div>`;
    } else {
      checkResult.innerHTML =
        `<div class="ok"><p><strong>Looks clear.</strong> No matching gift found for ${escapeHtml(recipient)}. Safe to buy.</p></div>`;
    }
  } catch (err) {
    checkResult.innerHTML = `<div class="err"><p>Could not check right now: ${escapeHtml(err.message)}</p></div>`;
  }
});

const logForm = document.getElementById('log-form');
const logResult = document.getElementById('log-result');

logForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const entry = {
    giver: document.getElementById('log-giver').value.trim(),
    recipient: document.getElementById('log-recipient').value.trim(),
    gift: document.getElementById('log-gift').value.trim(),
    year: Number(document.getElementById('log-year').value),
    occasion: document.getElementById('log-occasion').value,
  };
  logResult.innerHTML = '<p class="muted">Logging...</p>';
  try {
    const data = await api.addGift(entry);
    let html = `<div class="ok"><p><strong>Logged.</strong> ${escapeHtml(entry.gift)} for ${escapeHtml(entry.recipient)} is now on the family ledger.</p>`;
    if (data.duplicateWarning) {
      html += `<p>Heads up: a similar gift was already given to ${escapeHtml(entry.recipient)}.</p>` + matchList(data.matches);
    }
    html += '</div>';
    logResult.innerHTML = html;
    logForm.reset();
    document.getElementById('log-year').value = new Date().getFullYear();
    await refreshAll();
  } catch (err) {
    logResult.innerHTML = `<div class="err"><p>Could not log this gift: ${escapeHtml(err.message)}</p></div>`;
  }
});

const historyFilter = document.getElementById('history-filter');
const historyList = document.getElementById('history-list');
const historyEmpty = document.getElementById('history-empty');

async function refreshHistory() {
  const recipient = historyFilter.value;
  const gifts = await api.listGifts(recipient);
  historyList.innerHTML = gifts
    .map((g) => `<li><strong>${escapeHtml(g.gift)}</strong> for ${escapeHtml(g.recipient)}<br><span class="meta">from ${escapeHtml(g.giver)}, ${g.year}, ${escapeHtml(g.occasion)}</span></li>`)
    .join('');
  historyEmpty.style.display = gifts.length ? 'none' : '';
}

async function refreshStats() {
  const s = await api.stats();
  document.getElementById('stat-total').textContent = s.total;
  document.getElementById('stat-this-year').textContent = s.thisYear;
  document.getElementById('top-recipients').innerHTML =
    (s.topRecipients || []).map((r) => `<li>${escapeHtml(r.recipient)} (${r.count})</li>`).join('') || '<li>None yet</li>';
  document.getElementById('top-givers').innerHTML =
    (s.topGivers || []).map((g) => `<li>${escapeHtml(g.giver)} (${g.count})</li>`).join('') || '<li>None yet</li>';
}

async function refreshFilterOptions() {
  const gifts = await api.listGifts('');
  const recipients = [...new Set(gifts.map((g) => g.recipient))].sort();
  const current = historyFilter.value;
  historyFilter.innerHTML = '<option value="">Everyone</option>' +
    recipients.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
  historyFilter.value = current;
}

async function refreshAll() {
  await refreshFilterOptions();
  await refreshHistory();
  await refreshStats();
}

historyFilter.addEventListener('change', refreshHistory);

refreshAll().catch((err) => {
  historyEmpty.textContent = 'Could not load the gift history: ' + err.message;
});
