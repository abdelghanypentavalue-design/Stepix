# Shutter Studio — IoT Integration Handoff

**Document:** MQTT topics, JSON payloads, and legacy HTTP webhook  
**Version:** 1.0  
**Date:** May 2026  
**Platform:** Shutter Studio — physical reaction floor game

---

## 1. Server connection (LAN)

| Service | Address | Notes |
|---------|---------|-------|
| MQTT broker | `192.168.1.50:1883` | Set `SKIP_MQTT=false` in server `.env` + Mosquitto running |
| Legacy HTTP webhook | `http://192.168.1.50:7707/api/webhook/` | Compatible with original ESP8266 firmware |
| Backend API / WebSocket | `http://192.168.1.50:4000` | Health: `/api/health` |
| Web UI (start game first) | `http://192.168.1.50:5173` | Game must be **playing** before triggers are validated |

**Default gateway ID:** `esp8266-floor-01`  
**MQTT environment segment:** `prod`  
**Full topic prefix:** `shutter/prod/gateway/esp8266-floor-01/`

---

## 2. The two topics you asked about (ملخص المواضيع)

### 2.1 IoT → Server — tile state / player standing

| Use case | **Publish to this topic** |
|----------|---------------------------|
| Player steps on tile / sensor pressed (**main**) | `shutter/prod/gateway/esp8266-floor-01/trigger` |
| Optional: report occupied + current LED color | `shutter/prod/gateway/esp8266-floor-01/state/report` |
| On boot: register gateway + tile map | `shutter/prod/gateway/esp8266-floor-01/register` |

### 2.2 Server → IoT — LED color response

| Use case | **Subscribe to this topic** (server publishes here) |
|----------|-----------------------------------------------------|
| Single tile color + valid/wrong (**main**) | `shutter/prod/gateway/esp8266-floor-01/command` |
| Full floor sync (all tiles at once) | `shutter/prod/gateway/esp8266-floor-01/sync/push` |
| Registration acknowledged | `shutter/prod/gateway/esp8266-floor-01/register/ack` |

> **Important:** Your device must **subscribe** to `command` and `sync/push` after MQTT connect. The server **publishes** colors on those topics; you do not publish colors to the server.

---

## 3. Topic pattern (replace `GATEWAY_ID` if needed)

```
shutter/{env}/gateway/{GATEWAY_ID}/{action}
```

| Segment | Default value |
|---------|---------------|
| `{env}` | `prod` |
| `{GATEWAY_ID}` | `esp8266-floor-01` |

---

## 4. JSON payloads — Gateway MQTT (recommended)

### 4.1 Register (on boot) — IoT publishes

**Topic:** `shutter/prod/gateway/esp8266-floor-01/register`

```json
{
  "gatewayId": "esp8266-floor-01",
  "tileCount": 36,
  "gridRows": 6,
  "gridCols": 6,
  "firmwareVersion": "esp8266-74hc595-v2",
  "protocol": "wifi",
  "tileMap": [
    { "tileIndex": 2, "row": 0, "col": 2 }
  ]
}
```

---

### 4.2 Trigger — player on tile (IoT publishes)

**Topic:** `shutter/prod/gateway/esp8266-floor-01/trigger`

```json
{
  "gatewayId": "esp8266-floor-01",
  "tileIndex": 2,
  "occupied": true,
  "triggered": true,
  "timestamp": 1716192000000
}
```

| Field | Meaning |
|-------|---------|
| `tileIndex` | Physical tile number (e.g. `2` in original firmware) |
| `occupied` | `true` = someone standing on tile |
| `triggered` | `true` = step event for game logic |
| `timestamp` | `millis()` or Unix time in ms |

---

### 4.3 State report — optional sync (IoT publishes)

**Topic:** `shutter/prod/gateway/esp8266-floor-01/state/report`

```json
{
  "gatewayId": "esp8266-floor-01",
  "tileIndex": 2,
  "occupied": true,
  "currentColor": "white",
  "timestamp": 1716192000000
}
```

`currentColor`: `white` | `green` | `red` | `blue`

---

### 4.4 Command — server sends color (IoT subscribes)

**Topic:** `shutter/prod/gateway/esp8266-floor-01/command`

```json
{
  "tileIndex": 2,
  "color": "green",
  "valid": true,
  "brightness": 255
}
```

| `valid` | `color` | Hardware action |
|---------|---------|-----------------|
| `true` | `green` | Correct step — show green |
| `true` | `blue` | Special tile |
| `false` | `red` | Wrong step — show red |
| any | `white` | Idle / reset |

**74HC595 patterns (active-low relays):**

| Color | Byte pattern |
|-------|--------------|
| White | `0b11111111` |
| Green | `0b11111010` |
| Red | `0b11111001` |

---

### 4.5 Sync push — full floor (IoT subscribes)

**Topic:** `shutter/prod/gateway/esp8266-floor-01/sync/push`

```json
{
  "gatewayId": "esp8266-floor-01",
  "syncId": "uuid-from-server",
  "tiles": [
    { "tileIndex": 2, "color": "green", "valid": true }
  ]
}
```

---

## 5. Legacy HTTP webhook (original ESP8266 code)

If you keep HTTP instead of MQTT:

**POST** `http://192.168.1.50:7707/api/webhook/`  
**Content-Type:** `application/json`

**Request body:**

```json
{
  "uuid": "test_uuid",
  "answer": 2
}
```

**Response:**

```json
{ "isRight": true }
```

or

```json
{ "isRight": false }
```

**Arduino string example:**

```cpp
String json_data = "{\"uuid\": \"test_uuid\", \"answer\": " + String(answer) + "}";
```

---

## 6. MQTT flow diagram

```
┌─────────────┐                              ┌─────────────┐
│  ESP8266    │  register (boot)             │   Server    │
│  Gateway    │ ──────────────────────────►  │  (Master)   │
│             │  .../register                │             │
│             │ ◄──────────────────────────  │             │
│             │  .../register/ack            │             │
│             │ ◄──────────────────────────  │             │
│             │  .../sync/push (all white)   │             │
├─────────────┤                              ├─────────────┤
│  Sensor     │  trigger (player steps)      │             │
│  pressed    │ ──────────────────────────►  │  validates  │
│             │  .../trigger                 │  game       │
│             │ ◄──────────────────────────  │             │
│             │  .../command (color+valid)   │             │
│  Shift reg  │  apply green/red/white       │             │
└─────────────┘                              └─────────────┘
```

---

## 7. ESP8266 firmware constants

| Constant | Value |
|----------|-------|
| `GATEWAY_ID` | `esp8266-floor-01` |
| `MQTT_ENV` | `prod` |
| `MQTT_HOST` | `192.168.1.50` |
| `MQTT_PORT` | `1883` |
| `TILE_INDEX` | `2` |
| Sensor pin | D1 (GPIO 5) |
| Shift register DATA / LATCH / CLOCK | D2 / D6 / D5 |

Reference firmware: `hardware/esp8266-shift-register/shutter_tile_gateway.ino`

---

## 8. Checklist before testing

1. Server running: `npm run dev` on PC `192.168.1.50`
2. Mosquitto on port `1883` (or `docker compose up mosquitto -d`)
3. `.env`: `SKIP_MQTT=false`
4. Windows Firewall allows ports `1883`, `7707`, `4000`
5. Open web UI → **Start Game** (no active session = wrong/reject)
6. ESP connects WiFi → MQTT → publish `register` → subscribe `command` + `sync/push`

---

## 9. Quick reference card

| Direction | Action | Topic |
|-----------|--------|-------|
| **IoT → Server** | Player on tile | `shutter/prod/gateway/esp8266-floor-01/trigger` |
| **IoT → Server** | State sync | `shutter/prod/gateway/esp8266-floor-01/state/report` |
| **Server → IoT** | LED color | `shutter/prod/gateway/esp8266-floor-01/command` |
| **Server → IoT** | All tiles | `shutter/prod/gateway/esp8266-floor-01/sync/push` |

---

*Shutter Studio — IoT handoff. For questions, see `docs/HARDWARE_SYNC_PROTOCOL.md` and `docs/MQTT.md` in the project repository.*
