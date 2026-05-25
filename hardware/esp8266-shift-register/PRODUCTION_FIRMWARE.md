# Shutter Studio — Production IoT Tile Firmware

**Sketch path:** `hardware/esp8266-shift-register/production_tile_node/`  
**Target:** ESP8266 + 74HC595 + digital sensor (your existing hardware)

---

## 1. Architecture

| Module | File | Role |
|--------|------|------|
| `LedController` | `led_controller.h` | Shift-register colors, hex RGB, animation |
| `SensorReader` | `sensor_reader.h` | Debounced sensor, calibrate |
| `ConnectionManager` | `connection_manager.h` | WiFi + MQTT state machine, reconnect |
| `CommandParser` | `command_parser.h` | JSON remote commands |
| `MqttHandler` | `mqtt_handler.h` | Topics, publish/subscribe |
| Main loop | `production_tile_node.ino` | Non-blocking orchestration |

---

## 2. MQTT topic map

### Shutter Studio game (backend — required)

| Direction | Topic | Payload |
|-----------|-------|---------|
| **Device → Server** | `floor/hits` | `{"tile_id": 2}` |
| **Server → Device** | `floor/tile/2/color` | plain text: `white` \| `green` \| `red` \| `blue` |
| **Device → Server** | `shutter/prod/tiles/tile-2/heartbeat` | JSON heartbeat (dashboard) |
| **Device → Server** | `shutter/prod/tiles/register` | Registration on connect |

### Extended remote control (device + future dashboard)

| Direction | Topic | Payload |
|-----------|-------|---------|
| Device → Server | `tile/2/heartbeat` | See §3 |
| Device → Server | `tile/2/state` | Connection + LED + sensor |
| Device → Server | `tile/2/sensor` | Occupied / triggered |
| Device → Server | `tile/2/ack` | Command result |
| Server → Device | `tile/2/command` | JSON command |
| Server → Device | `tile/2/led` | JSON `{ "action":"led", ... }` |
| Server → Device | `tile/2/config` | JSON config |
| Server → Device | `tile/2/reset` | Any → reboot |
| Server → Device | `tile/2/mode` | JSON `{ "action":"game", "mode":"active" }` |

Replace `2` with `TILE_ID` from `config.h`.

---

## 3. Heartbeat JSON (every 3 s)

```json
{
  "tileId": 2,
  "hardwareId": "tile-2",
  "status": "active",
  "firmwareVersion": "2.0.0-prod",
  "uptime": 12345,
  "signalStrength": -45,
  "timestamp": 456789,
  "led": "white",
  "tileEnabled": true
}
```

`status`: `disconnected` | `wifi_connecting` | `wifi_connected` | `mqtt_connecting` | `mqtt_connected` | `active`

---

## 4. Command examples (publish to `tile/2/command`)

### LED on (green)

```json
{ "action": "led", "state": "on", "color": "#00FF00" }
```

### LED off

```json
{ "action": "led", "state": "off" }
```

### LED animation

```json
{ "action": "led", "state": "on", "color": "green", "animation": true }
```

### Game active / idle

```json
{ "action": "game", "mode": "active" }
```

```json
{ "action": "game", "mode": "idle" }
```

### Reset device

```json
{ "action": "reset" }
```

### Force MQTT reconnect

```json
{ "action": "reconnect" }
```

### Calibrate sensor

```json
{ "action": "calibrate" }
```

### Enable / disable tile

```json
{ "action": "enable", "value": false }
```

### Request status

```json
{ "action": "status" }
```

Device replies on `tile/2/ack`:

```json
{ "tileId": 2, "action": "led", "success": true, "message": "led_ok", "timestamp": 123 }
```

---

## 5. State machine

```
DISCONNECTED
    → WIFI_CONNECTING (WiFi.begin, retry every 5s)
    → WIFI_CONNECTED
    → MQTT_CONNECTING (connect broker, retry every 3s)
    → MQTT_CONNECTED (subscribe topics, register)
    → ACTIVE (heartbeat, sensor, commands)
```

On WiFi/MQTT drop → auto reconnect, subscriptions re-applied.

---

## 6. Flash & configure

1. Arduino IDE → board **ESP8266** → open `production_tile_node.ino`
2. Edit `config.h`:
   - `TILE_ID` — unique per tile (1, 2, 3…)
   - `HARDWARE_ID` — `"tile-2"` must match `TILE_ID`
   - `WIFI_SSID`, `WIFI_PASS`, `MQTT_HOST` (e.g. `192.168.1.50`)
3. Libraries: **PubSubClient**, **ArduinoJson** (v6)
4. Upload

---

## 7. Test with Mosquitto CLI

```bash
# Subscribe to device telemetry
mosquitto_sub -h 192.168.1.50 -t "tile/2/#" -v

# Simulate server color (game)
mosquitto_pub -h 192.168.1.50 -t "floor/tile/2/color" -m "green"

# Simulate player step
mosquitto_pub -h 192.168.1.50 -t "floor/hits" -m '{"tile_id":2}'

# Remote LED command
mosquitto_pub -h 192.168.1.50 -t "tile/2/command" \
  -m '{"action":"led","state":"on","color":"#FF0000"}'

# Reset
mosquitto_pub -h 192.168.1.50 -t "tile/2/reset" -m "1"
```

---

## 8. Dashboard UX mapping

| Dashboard shows | Firmware signal |
|-----------------|-----------------|
| Connected | `tile/N/heartbeat` + `status: active` |
| Online | MQTT connected + heartbeat < 5s |
| Responding | `tile/N/ack` after command |
| Command OK | `ack.success: true` |
| Disconnected | heartbeat stops / `status: disconnected` |

---

## 9. Files upgraded from original

| Original | Production |
|----------|------------|
| Blocking `delay(100)` debounce | `sensor_reader.h` millis debounce |
| HTTP webhook only | MQTT `floor/hits` + `floor/tile/N/color` |
| Single loop | Modular controllers + state machine |
| No heartbeat | 3s heartbeat + state publish |
| No remote commands | Full JSON command parser |

Legacy HTTP still works on server port `7707` if needed; this firmware uses MQTT only.
