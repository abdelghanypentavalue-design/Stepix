# MQTT Topic Architecture

Prefix: `shutter/{env}/` (default env: `prod`)

## Tile Lifecycle

| Topic | Direction | Purpose |
|-------|-----------|---------|
| `tiles/register` | Tile → Server | Auto-discovery registration |
| `tiles/{id}/register/ack` | Server → Tile | Registration confirmation |
| `tiles/{id}/heartbeat` | Tile → Server | Health monitoring |
| `tiles/{id}/trigger` | Tile → Server | Player step detected |
| `tiles/{id}/command` | Server → Tile | LED color/animation |
| `tiles/{id}/error` | Tile → Server | Hardware faults |
| `tiles/{id}/reconnect` | Tile → Server | Reconnection event |

## Session (optional broadcast to hardware)

| Topic | Purpose |
|-------|---------|
| `sessions/{id}/state` | Full game state sync |
| `sessions/{id}/tiles` | Batch tile color update |

## System

| Topic | Purpose |
|-------|---------|
| `system/health` | Broker-level health publish |
| `admin/control` | Operator overrides |

## QoS

Default QoS 1 for commands and triggers. Configure via `MQTT_QOS` env var.

## Offline Fallback

- Local Mosquitto on venue LAN
- Backend continues game logic without cloud DB
- Frontend offline step queue syncs on reconnect
