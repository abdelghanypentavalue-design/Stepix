# Shutter Studio

Production-grade web platform and real-time backend for a **physical reaction floor game** using smart LED tiles with sensors, connected via IoT (MQTT).

![Stack](https://img.shields.io/badge/React-Vite-61DAFB) ![Stack](https://img.shields.io/badge/Node-Express-339933) ![Stack](https://img.shields.io/badge/MQTT-IoT-660066) ![Stack](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E)

## Features

- **Server-authoritative** game logic (score, levels, anti-cheat)
- **Dynamic movement engine** — weighted randomness, fake patterns, anti-memorization
- **Real-time** Socket.IO updates (<300ms target)
- **MQTT IoT layer** — tile registration, heartbeat, triggers, LED commands
- **Hardware abstraction** — ESP32, Raspberry Pi, Arduino ready
- **Cyber arcade UI** — dark purple neon theme, Framer Motion, sound effects
- **Spectator fullscreen mode** for events and exhibitions
- **Admin operator dashboard**
- **Leaderboard** — daily, all-time, multiplayer
- **Offline support** — local step queue, MQTT LAN fallback
- **Docker Compose** production deployment

## Quick Start

```bash
cp .env.example .env
npm install
npm run dev
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:4000 |
| Admin | http://localhost:5173/admin |

### Docker (Production)

```bash
cp .env.example .env
# Edit secrets, then:
docker compose up -d --build
```

## Game Rules

| Color | Effect |
|-------|--------|
| White | Idle |
| Green | Correct (+20 score) |
| Red | Mistake (3 = game over) |
| Blue | +1 heart (absorbs 3 mistakes) |

- 3 difficulty levels, auto-advance at 100 level score
- Max level score per level: **100**

## Project Structure

```
apps/frontend/       React + Vite + Tailwind + Zustand
apps/backend/        Express + Socket.IO + MQTT + Game Engine
packages/shared/     Shared types, rules, MQTT topics
supabase/            Database migrations
hardware/            ESP32 reference firmware
docker/              Dockerfiles + Mosquitto config
docs/                Architecture & handoff docs
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [MQTT Topics](docs/MQTT.md)
- [Developer Handoff](docs/DEVELOPER_HANDOFF.md)
- [Engineering Report](docs/ENGINEERING_REPORT.md)

## Environment Variables

See [`.env.example`](.env.example) for the full list including Supabase, JWT, MQTT, and game configuration.

## Hardware Integration

Flash the reference firmware in `hardware/esp32-tile-firmware/`. Tiles publish triggers and subscribe to color commands. **All scoring runs on the server.**

## License

Proprietary — Shutter Studio © 2026
