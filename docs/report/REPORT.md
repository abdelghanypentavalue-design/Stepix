# Shutter Studio — Production Engineering Report

> Version: 1.0.0  
> Audience: Engineers / Handoff / Operations  
> Goal: Full production technical documentation for the Shutter Studio physical reaction tile platform.

---

## 1) Executive Summary

Shutter Studio is a **server-authoritative**, real-time platform that runs a physical reaction game on smart LED tiles (sensors + LEDs).  
The backend is the **master controller**: **hardware never decides score**. Tiles/gateways are I/O only.

Key targets:
- **Latency**: \(250–300ms\) end-to-end target for step → UI + LED reaction
- **Scalability**: many tiles + many simultaneous sessions
- **Reliability**: local network operation + offline-safe behavior
- **Security**: authenticated MQTT, JWT admin, rate limits, anti-cheat

---

## 2) Architecture Overview

```mermaid
flowchart LR
  UI[React Frontend\nVite + Tailwind + Framer Motion] <--> WS[Socket.IO\nReal-time Events]
  WS <--> BE[Node Backend\nExpress + Game Engine]
  BE <--> DB[(Supabase\nPostgreSQL + Realtime)]
  BE <--> MQTT[(MQTT Broker\nMosquitto / EMQX)]
  MQTT <--> GW[ESP Gateway\nShift Register + Sensors]
  GW <--> TILES[Smart Tiles\nLEDs + Sensors]
```

### Core Principles
- **Authoritative server**: game logic validated and executed only on backend
- **Protocol abstraction**: support WiFi/Ethernet/RS485/CAN via HAL / gateway approach
- **Operator confidence**: UI shows clear pairing/connected/reconnecting/disconnected states

---

## 3) Frontend Architecture

### Tech
- React + Vite + TypeScript
- TailwindCSS (theme + reusable UI primitives)
- Framer Motion (route transitions, kinetic branding, connection animations)
- Zustand (state + offline queue)
- Socket.IO client (real-time)

### Key UX Systems
- **Hardware connection experience** (pairing-style flow)
  - searching → pairing → connected
  - reconnecting/disconnected states
  - signal strength derived from latency/health metrics
  - tile inventory count visible to operator

### Pages
- `/` home hero (premium cinematic branding + interactive parallax)
- `/play` game arena (board + HUD + controls)
- `/spectator/:sessionId` spectator mode
- `/scores` leaderboard
- `/admin` operator dashboard

---

## 4) Backend Architecture

### Tech
- Node.js + TypeScript
- Express (HTTP APIs)
- Socket.IO (real-time)
- MQTT (IoT messaging)
- Supabase client (scores, events, hardware registry)
- Winston logging

### Modules
- Game Engine (score/level/hearts/mistakes/timer)
- Movement Engine (anti-memorization weighted randomness)
- Anti-cheat (rate validation, impossible speed, spam, duplicates)
- Tile Registry (dynamic registration + heartbeat)
- Gateway Sync (ESP gateway protocol + full sync)

---

## 5) Real-time Event Flow

```mermaid
sequenceDiagram
  participant Player
  participant Tile as Tile/Gateway
  participant MQTT as MQTT Broker
  participant BE as Backend (Master)
  participant UI as Web UI

  Player->>Tile: Step on tile sensor
  Tile->>MQTT: publish trigger
  MQTT->>BE: deliver trigger
  BE->>BE: anti-cheat + validate move
  BE->>BE: update score/level/tile colors
  BE->>UI: Socket.IO broadcast state
  BE->>MQTT: publish command/sync push
  MQTT->>Tile: deliver LED update
```

---

## 6) MQTT Architecture

### Topic families
- `tiles/*` legacy per-tile devices (register/trigger/command)
- `gateway/*` modern gateway-based devices (shift-register controller)

Gateway topics:
- `shutter/{env}/gateway/{gatewayId}/register`
- `shutter/{env}/gateway/{gatewayId}/trigger`
- `shutter/{env}/gateway/{gatewayId}/state/report`
- `shutter/{env}/gateway/{gatewayId}/command`
- `shutter/{env}/gateway/{gatewayId}/sync/push`

---

## 7) Database (Supabase PostgreSQL)

Tables include:
- players, game_sessions, scores
- hardware_devices, tile_registrations
- anti_cheat_events, match_events
- multiplayer_sessions, multiplayer_participants
- system_logs, admin_users

RLS guidance:
- leaderboard read public
- inserts via service role only

---

## 8) Offline & Venue Deployment

Recommended venue stack:
- Local Mosquitto broker on LAN
- Backend running on local PC/RPi gateway
- Frontend served locally (nginx)
- Optional cloud Supabase sync when internet returns

---

## 9) Security Strategy

- MQTT authentication (username/password; later mTLS)
- JWT for admin/operator routes
- rate limiting + Helmet
- server-side anti-cheat only
- environment variables for all secrets

---

## 10) Scaling Strategy

- Multi-instance backend: Socket.IO Redis adapter (future)
- Broker clustering: EMQX/HiveMQ (future)
- Partition sessions by sessionId rooms

---

## 11) Production Recommendations

- Add metrics: Prometheus + Grafana
- Centralized logs: Loki/ELK
- Hardware gateway watchdog + OTA
- Add encryption at rest for sensitive logs

