const express = require('express');
const cors = require('cors');
const path = require('path');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// --- In-memory stores ---

const webhookEvents = [];
const MAX_EVENTS = 100;

// Allowed QR codes and card numbers (value -> { value, label, addedAt })
const qrcodeList = new Map();
const cardList = new Map();

// --- QR Code CRUD ---

app.get('/api/qrcodes', (req, res) => {
  res.json({ success: true, data: [...qrcodeList.values()] });
});

app.post('/api/qrcodes', (req, res) => {
  const { value, label } = req.body;
  if (!value) return res.status(400).json({ success: false, message: 'value is required' });
  if (qrcodeList.has(value)) return res.status(409).json({ success: false, message: 'QR code already exists' });
  const entry = { value, label: label || '', addedAt: new Date().toISOString() };
  qrcodeList.set(value, entry);
  res.status(201).json({ success: true, data: entry });
});

app.delete('/api/qrcodes/:value', (req, res) => {
  const value = decodeURIComponent(req.params.value);
  if (!qrcodeList.has(value)) return res.status(404).json({ success: false, message: 'QR code not found' });
  qrcodeList.delete(value);
  res.json({ success: true });
});

// --- Card Number CRUD ---

app.get('/api/cards', (req, res) => {
  res.json({ success: true, data: [...cardList.values()] });
});

app.post('/api/cards', (req, res) => {
  const { value, label } = req.body;
  if (!value) return res.status(400).json({ success: false, message: 'value is required' });
  if (cardList.has(value)) return res.status(409).json({ success: false, message: 'Card number already exists' });
  const entry = { value, label: label || '', addedAt: new Date().toISOString() };
  cardList.set(value, entry);
  res.status(201).json({ success: true, data: entry });
});

app.delete('/api/cards/:value', (req, res) => {
  const value = decodeURIComponent(req.params.value);
  if (!cardList.has(value)) return res.status(404).json({ success: false, message: 'Card number not found' });
  cardList.delete(value);
  res.json({ success: true });
});

// Webhook: Protocol transparent mode (协议透传模式)
// POST /api/webhook
// Receives scan/swipe events from devices and returns relay/voice response
app.post('/api/webhook', (req, res) => {
  const { type, data, extra, time, deviceSn } = req.body;

  // Validate required fields
  if (type === undefined || type === null) {
    return res.json({ code: -1, message: 'type is required' });
  }
  if (!data) {
    return res.json({ code: -1, message: 'data is required' });
  }
  if (time === undefined || time === null) {
    return res.json({ code: -1, message: 'time is required' });
  }
  if (!deviceSn) {
    return res.json({ code: -1, message: 'deviceSn is required' });
  }

  // type: 1=face recognition, 2=QR code scan, 3=card swipe
  const typeMap = { 1: 'face', 2: 'qrcode', 3: 'card' };
  const typeName = typeMap[type] || 'unknown';

  console.log(`[Webhook] device=${deviceSn} type=${typeName}(${type}) data=${data} extra=${extra || ''} time=${time}`);

  // Store event in memory
  webhookEvents.unshift({
    id: Date.now(),
    receivedAt: new Date().toISOString(),
    type,
    typeName,
    data,
    extra: extra || null,
    time,
    deviceSn,
  });
  if (webhookEvents.length > MAX_EVENTS) webhookEvents.length = MAX_EVENTS;

  // QR code scan: allow only if value is in qrcodeList
  if (type === 2) {
    if (!qrcodeList.has(data)) {
      return res.json({ code: -1, cmd: 0, message: 'QR code not authorized' });
    }
    return res.json({ code: 1, cmd: 1, message: 'success', voiceData: 'Success' });
  }

  // Card swipe: allow only if card number is in cardList
  if (type === 3) {
    if (!cardList.has(data)) {
      return res.json({ code: -1, cmd: 0, message: 'Card not authorized' });
    }
    return res.json({ code: 0, cmd: 1, message: 'success', voiceData: 'Success' });
  }

  // Face recognition: always allow
  res.json({ code: 0, cmd: 1, message: 'success', voiceData: 'Success' });
});

// GET /api/webhook/events — return stored webhook event log
app.get('/api/webhook/events', (req, res) => {
  res.json({ success: true, data: webhookEvents });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Catch-all: serve frontend for any non-API route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Resolve LAN IP addresses for display
function getLanIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const iface of Object.values(interfaces)) {
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
}

// Bind to 0.0.0.0 so all network interfaces (LAN, Wi-Fi, etc.) are reachable
app.listen(PORT, '0.0.0.0', () => {
  const lanIPs = getLanIPs();
  console.log(`Server listening on port ${PORT}`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const ip of lanIPs) {
    console.log(`  Network: http://${ip}:${PORT}`);
  }
  console.log(`\nWebhook endpoint: POST http://<ip>:${PORT}/api/webhook`);
});
