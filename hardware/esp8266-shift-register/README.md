# ESP8266 + 74HC595 — Your Hardware

Based on your original firmware (`#include Arduino.h.txt`).

## Your hardware (unchanged)

| Pin | Function |
|-----|----------|
| D2 (4) | Shift register DATA |
| D6 (12) | LATCH |
| D5 (14) | CLOCK |
| D1 (5) | Pressure sensor (INPUT_PULLUP, LOW = pressed) |

## Relay patterns (Active Low)

| Color | Byte |
|-------|------|
| White | `0b11111111` |
| Green | `0b11111010` |
| Red | `0b11111001` |

## Two ways to connect

### Option A — Keep your HTTP firmware (minimal change)

1. Start Shutter Studio backend: `npm run dev`
2. Server listens on **`10.42.0.1:7707`** at `/api/webhook/` (same as your code)
3. Start a game on the web UI first
4. Press tile → sends `{ "answer": 2 }` → receives `{ "isRight": true|false }`

No firmware changes needed.

### Option B — Latest floor tile firmware (your IOT Code + network gate) **recommended**

1. Open `iot_tile_floor/iot_tile_floor.ino` in Arduino IDE
2. Edit `config.h` — `TILE_ID`, `MQTT_HOST` (= PC IP on WiFi **Rr**)
3. Tile **does not run** until connected to **Rr** + MQTT broker
4. `docker compose up mosquitto -d`, `SKIP_MQTT=false`, `npm run dev`
5. Check server: http://localhost:4000/api/iot/network

### Option C — Production MQTT firmware (extended features)

1. Open `production_tile_node/production_tile_node.ino` in Arduino IDE
2. Edit `config.h` — `TILE_ID`, `MQTT_HOST` (e.g. `192.168.1.50`), WiFi
3. Flash ESP8266
4. `docker compose up mosquitto -d` and `.env`: `SKIP_MQTT=false`
5. `npm run dev` + start game on web UI

See **`PRODUCTION_FIRMWARE.md`** for topics, commands, and Mosquitto tests.

### Option D — Legacy MQTT gateway sketch

`shutter_tile_gateway.ino` — older gateway topics (superseded by production node).

## Files

- `iot_tile_floor/` — **latest firmware** (your code + WiFi Rr gate + floor/hits)
- `production_tile_node/` — production firmware (modular, heartbeat, remote control)
- `PRODUCTION_FIRMWARE.md` — topic map, commands, state machine, testing
- `shutter_tile_gateway.ino` — legacy MQTT gateway
- `original-http-firmware.ino.txt` — original HTTP version (archived)
