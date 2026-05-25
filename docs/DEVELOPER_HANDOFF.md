# Developer Handoff — Shutter Studio

## Quick Start

```bash
cp .env.example .env
npm install
npm run build
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- Admin: http://localhost:5173/admin

## Repository Structure

```
apps/frontend/     React + Vite + Tailwind
apps/backend/      Express + Socket.IO + MQTT
packages/shared/   Types, constants, MQTT topics, game rules
supabase/          PostgreSQL migrations
hardware/          ESP32 reference firmware
docker/            Production containers
docs/              Architecture documentation
```

## Key Files

| File | Purpose |
|------|---------|
| `apps/backend/src/game/game-engine.ts` | Master game controller |
| `apps/backend/src/game/movement-engine.ts` | Randomization |
| `apps/backend/src/game/anti-cheat.ts` | Cheat detection |
| `apps/backend/src/mqtt/mqtt-service.ts` | Broker integration |
| `apps/backend/src/iot/hardware-abstraction.ts` | HAL |
| `packages/shared/src/game-rules.ts` | Scoring rules |
| `apps/frontend/src/store/gameStore.ts` | Client state + offline |

## Connecting Hardware

1. Flash `hardware/esp32-tile-firmware/tile_mqtt.ino`
2. Set WiFi/MQTT credentials and `HARDWARE_ID`, `GRID_ROW`, `GRID_COL`
3. Start Mosquitto (`docker compose up mosquitto`)
4. Tile auto-registers on boot
5. Map physical position to grid in registration payload

## Production Checklist

- [ ] Change `JWT_SECRET`, `ADMIN_PASSWORD`, MQTT password
- [ ] Run Supabase migration `001_initial_schema.sql`
- [ ] Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
- [ ] Generate Mosquitto passwd: `mosquitto_passwd -b docker/mosquitto/passwd shutter_mqtt <password>`
- [ ] Deploy via `docker compose up -d --build`
- [ ] Configure venue LAN MQTT for offline play

## Extension Points

- Add protocols in `HardwareProtocol` type and HAL
- Add LED animations in `MqttTileCommand.animation`
- Multiplayer: use `multiplayer_sessions` tables + lobby Socket events
- Redis: add `@socket.io/redis-adapter` for multi-instance backend
