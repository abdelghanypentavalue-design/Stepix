# Hardware Sync Protocol — ESP Gateway + Shift Register

## Overview

The **server is the master**. The ESP gateway (shift-register LED controller) is an I/O device.

| Direction | Topic | Purpose |
|-----------|-------|---------|
| Gateway → Server | `gateway/{id}/register` | Register tile count + grid map |
| Gateway → Server | `gateway/{id}/trigger` | Player stepped on tile (sensor change) |
| Gateway → Server | `gateway/{id}/state/report` | Current color + occupied (sync) |
| Server → Gateway | `gateway/{id}/command` | Single tile: color + `valid` (TRUE/FALSE) |
| Server → Gateway | `gateway/{id}/sync/push` | Full floor color sync |
| Server → Gateway | `gateway/{id}/register/ack` | Registration confirmed |

Prefix: `shutter/{env}/` (default `prod`)

---

## Flow (replaces old TRUE/FALSE)

### 1. Boot & register
```json
// Gateway → MQTT: .../gateway/esp-floor-01/register
{
  "gatewayId": "esp-floor-01",
  "tileCount": 36,
  "gridRows": 6,
  "gridCols": 6,
  "tileMap": [{ "tileIndex": 0, "row": 0, "col": 0 }]
}
```

Server replies with **sync/push** (all tiles white) + **register/ack**.

### 2. Normal state
All tiles **white** (idle).

### 3. Player steps on tile
```json
// Gateway → .../trigger
{
  "gatewayId": "esp-floor-01",
  "tileIndex": 5,
  "occupied": true,
  "triggered": true,
  "timestamp": 1710000000000
}
```

### 4. Server validates game & responds
```json
// Server → .../command
{
  "tileIndex": 5,
  "color": "green",
  "valid": true
}
```

- `valid: true` + `color: green` → correct step (old TRUE)
- `valid: false` + `color: red` → wrong step (old FALSE)

### 5. Ongoing sync
- Gateway sends **state/report** on change + every 2s
- If color drifts from server, server sends **command** or **sync/push** to correct

### 6. Game board update
When game logic changes tiles, server publishes **sync/push**:
```json
{
  "gatewayId": "esp-floor-01",
  "syncId": "uuid",
  "tiles": [
    { "tileIndex": 5, "color": "green", "valid": true },
    { "tileIndex": 12, "color": "red", "valid": true }
  ]
}
```

---

## Why this protocol?

| Old | New |
|-----|-----|
| Send tile number only | Send gatewayId + tileIndex + occupied |
| Server replies TRUE/FALSE | Server replies `{ valid, color }` |
| No full sync | Full **sync/push** on register + game updates |
| Color decided on device | **Server decides all colors** (anti-cheat safe) |

---

## Firmware

See `hardware/esp32-shift-register/shutter_tile_gateway.ino`

Integrate your existing shift-register code from `Include Arduino.h.txt` into:
- `setTileColor()` — write to shift registers
- `readSensor()` — read pressure sensor per tile

---

## Local testing

1. `SKIP_MQTT=false` in `.env`
2. `docker compose up mosquitto -d`
3. `npm run dev`
4. Flash ESP or run gateway mock (update mock to use gateway topics)
