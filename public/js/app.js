const API_BASE = '/api';

// --- Utility ---

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

// --- Health Check ---

const statusIndicator = document.getElementById('status-indicator');
const btnCheckStatus = document.getElementById('btn-check-status');

async function checkStatus() {
  statusIndicator.textContent = 'Checking...';
  statusIndicator.className = 'status-indicator';
  try {
    const data = await apiFetch('/health');
    statusIndicator.textContent = `OK — ${data.timestamp}`;
    statusIndicator.className = 'status-indicator ok';
  } catch (err) {
    statusIndicator.textContent = `Error: ${err.message}`;
    statusIndicator.className = 'status-indicator error';
  }
}

btnCheckStatus.addEventListener('click', checkStatus);
checkStatus(); // run on page load

// --- Webhook Event Log ---

const eventLog = document.getElementById('event-log');
const eventCount = document.getElementById('event-count');
const btnClearLog = document.getElementById('btn-clear-log');
const TYPE_LABEL = { 1: 'face', 2: 'qrcode', 3: 'card' };
let lastEventId = null;

function renderEvents(events) {
  if (!events.length) {
    eventLog.innerHTML = '<p class="placeholder">No events yet. Waiting for incoming webhook data...</p>';
    eventCount.textContent = '0';
    return;
  }
  eventCount.textContent = events.length;
  eventLog.innerHTML = events.map(ev => {
    const typeName = TYPE_LABEL[ev.type] || 'unknown';
    const ts = new Date(ev.receivedAt).toLocaleTimeString();
    const extra = ev.extra ? ` &nbsp;·&nbsp; <b>extra:</b> ${escapeHtml(ev.extra)}` : '';
    return `
      <div class="event-entry">
        <div class="event-meta">
          <span class="event-type ${typeName}">${typeName.toUpperCase()}</span>
          <span class="event-device">device: <b>${escapeHtml(ev.deviceSn)}</b></span>
          <span class="event-time">${ts}</span>
        </div>
        <div class="event-data">data: ${escapeHtml(ev.data)}${extra}</div>
      </div>`;
  }).join('');
}

async function pollEvents() {
  try {
    const res = await apiFetch('/webhook/events');
    const events = res.data;
    const newestId = events.length ? events[0].id : null;
    if (newestId !== lastEventId) {
      lastEventId = newestId;
      renderEvents(events);
    }
  } catch (_) { /* silent */ }
}

btnClearLog.addEventListener('click', () => {
  lastEventId = 'cleared';
  eventLog.innerHTML = '<p class="placeholder">Log cleared. Waiting for new events...</p>';
  eventCount.textContent = '0';
});

// Poll every 3 seconds
pollEvents();
setInterval(pollEvents, 3000);

// --- List Manager (shared logic for QR codes and cards) ---

function makeListManager({ apiPath, listEl, countEl, errorEl, valueInput, labelInput, addBtn }) {
  async function load() {
    const res = await apiFetch(apiPath);
    render(res.data);
  }

  function render(entries) {
    countEl.textContent = entries.length;
    if (!entries.length) {
      listEl.innerHTML = '<p class="placeholder">No entries yet.</p>';
      return;
    }
    listEl.innerHTML = entries.map(e => `
      <div class="entry-row">
        <span class="entry-value">${escapeHtml(e.value)}</span>
        ${e.label ? `<span class="entry-label">${escapeHtml(e.label)}</span>` : ''}
        <button class="btn btn-danger" data-value="${escapeHtml(e.value)}">Delete</button>
      </div>
    `).join('');

    listEl.querySelectorAll('.btn-danger').forEach(btn => {
      btn.addEventListener('click', () => remove(btn.dataset.value));
    });
  }

  async function add() {
    const value = valueInput.value.trim();
    const label = labelInput.value.trim();
    errorEl.classList.add('hidden');
    if (!value) { showError('Value is required.'); return; }
    try {
      await apiFetch(apiPath, { method: 'POST', body: JSON.stringify({ value, label }) });
      valueInput.value = '';
      labelInput.value = '';
      load();
    } catch (err) {
      showError(err.message);
    }
  }

  async function remove(value) {
    errorEl.classList.add('hidden');
    try {
      await apiFetch(`${apiPath}/${encodeURIComponent(value)}`, { method: 'DELETE' });
      load();
    } catch (err) {
      showError(err.message);
    }
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }

  addBtn.addEventListener('click', add);
  valueInput.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  load();
}

makeListManager({
  apiPath: '/qrcodes',
  listEl: document.getElementById('qr-list'),
  countEl: document.getElementById('qr-count'),
  errorEl: document.getElementById('qr-error'),
  valueInput: document.getElementById('qr-value'),
  labelInput: document.getElementById('qr-label'),
  addBtn: document.getElementById('btn-add-qr'),
});

makeListManager({
  apiPath: '/cards',
  listEl: document.getElementById('card-list'),
  countEl: document.getElementById('card-count'),
  errorEl: document.getElementById('card-error'),
  valueInput: document.getElementById('card-value'),
  labelInput: document.getElementById('card-label'),
  addBtn: document.getElementById('btn-add-card'),
});

// --- Helpers ---

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
