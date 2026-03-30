# VF Face Machine

A Node.js + Express server that receives webhook events from face recognition / QR code / card swipe devices and serves a frontend dashboard.

---

## Requirements

- [Node.js](https://nodejs.org/) v18 or later
- [VS Code](https://code.visualstudio.com/)

---

## Setup

```bash
npm install
```

---

## Run & Debug in VS Code

Open the project folder in VS Code, then go to the **Run and Debug** panel (`Ctrl+Shift+D`).

Three launch configurations are available:

| Configuration | Description |
|---|---|
| **Run Server** | Start the server normally with `node` |
| **Debug Server** | Start with full breakpoint support |
| **Debug Server (nodemon)** | Start with breakpoints + auto-reload on file save |

Click the green **play button** next to the configuration name to start.

The terminal will print the server address:

```
Server listening on port 3000
  Local:   http://localhost:3000
  Network: http://192.168.x.x:3000
```

Open `http://localhost:3000` in your browser to view the dashboard.

### Setting Breakpoints

1. Open any `.js` file (e.g. `server.js`)
2. Click the gutter (left of the line number) to set a breakpoint
3. Start **Debug Server** or **Debug Server (nodemon)**
4. When the breakpoint is hit, use the debug toolbar to step through, inspect variables, etc.

---

## Webhook API

Devices POST to `/api/webhook`. The server checks QR codes and card numbers against the local allow-list and responds accordingly.

**Request** — `POST /api/webhook`

```json
{
  "type": 1,
  "data": "10001",
  "extra": "John",
  "time": 1625465218,
  "deviceSn": "aabbccddeeff"
}
```

| Field | Required | Type | Description |
|---|---|---|---|
| `type` | Yes | Int | `1` = face, `2` = QR code, `3` = card swipe |
| `data` | Yes | String | Person ID, QR code value, or card number |
| `extra` | No | String | Name (face/card only) |
| `time` | Yes | Long | Unix timestamp |
| `deviceSn` | Yes | String | Device serial number |

**Response**

```json
{ "code": 1, "cmd": 1, "message": "success", "voiceData": "Success" }
```

| Field | Description |
|---|---|
| `code` | `>= 0` success, `< 0` failure |
| `cmd` | `1` = trigger relay |
| `voiceData` | Text played on device speaker |

### Access Control

| Type | Logic |
|---|---|
| Face (`1`) | Always allowed |
| QR code (`2`) | Must be in the QR code allow-list |
| Card (`3`) | Must be in the card number allow-list |

---

## Other API Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Server health check |
| GET | `/api/webhook/events` | Last 100 received webhook events |
| GET | `/api/qrcodes` | List allowed QR codes |
| POST | `/api/qrcodes` | Add QR code `{ value, label? }` |
| DELETE | `/api/qrcodes/:value` | Remove a QR code |
| GET | `/api/cards` | List allowed card numbers |
| POST | `/api/cards` | Add card number `{ value, label? }` |
| DELETE | `/api/cards/:value` | Remove a card number |

---

## Network Access

The server binds to `0.0.0.0`, so any device on the same network can reach it using the host machine's IP shown at startup.

If other devices cannot connect, allow port `3000` through Windows Firewall (run once in elevated PowerShell):

```powershell
New-NetFirewallRule -DisplayName "Node 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```
