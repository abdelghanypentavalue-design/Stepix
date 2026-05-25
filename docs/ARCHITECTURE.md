# Shutter Studio — System Architecture

## Overview

Shutter Studio is a production IoT physical reaction gaming platform. The **backend is the master controller**; tiles are input/output devices only.

```
┌─────────────┐     WebSocket      ┌──────────────┐     MQTT      ┌─────────────┐
│   React UI  │ ◄────────────────► │ Node.js API  │ ◄───────────► │ Smart Tiles │
│  (Vite)     │                    │  Game Engine │               │ ESP32/Pi/.. │
└─────────────┘                    └──────┬───────┘               └─────────────┘
                                        │
                                        ▼
                                 ┌──────────────┐
                                 │   Supabase   │
                                 │  PostgreSQL  │
                                 └──────────────┘
```

## Layers

| Layer | Responsibility |
|-------|----------------|
| Frontend | UI, spectator mode, admin dashboard, offline queue |
| Socket.IO | Real-time game state (<300ms target) |
| Game Engine | Score, levels, movement, anti-cheat |
| Movement Engine | Weighted random paths, anti-memorization |
| MQTT Service | Tile registration, triggers, commands |
| HAL | Protocol-agnostic hardware abstraction |
| Supabase | Scores, sessions, hardware registry, logs |

## Real-Time Event Flow

1. Player steps on tile → hardware publishes MQTT `trigger`
2. Backend maps hardware ID → grid position
3. Anti-cheat validates timing and sequence
4. Game engine resolves score/heart/mistake
5. Movement engine spawns next target + decoys
6. Socket.IO broadcasts to player + spectator rooms
7. HAL publishes LED commands to tiles

## Security

- JWT admin authentication
- MQTT username/password
- Express rate limiting + Helmet
- Server-side anti-cheat only
- RLS on Supabase scores table

## Scaling

- Horizontal: multiple backend instances + Redis adapter for Socket.IO
- MQTT: clustered Mosquitto or EMQX
- Sessions: UUID-based isolation per player
- Tiles: dynamic registration, no fixed grid size limit in software

See also: `docs/MQTT.md`, `docs/DEVELOPER_HANDOFF.md`, `docs/ENGINEERING_REPORT.md`
