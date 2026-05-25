# Shutter Studio — Engineering Report

## Executive Summary

Shutter Studio delivers a production-grade software stack for a physical LED tile reaction game. The architecture enforces **server-authoritative game logic**, real-time WebSocket updates targeting **250–300ms latency**, and MQTT-based IoT integration supporting WiFi, Ethernet, RS485, and CAN Bus expansion.

## Requirements Coverage

| Requirement | Implementation |
|-------------|----------------|
| Dynamic tile count | Grid config via env; dynamic registration |
| Anti-memorization movement | Weighted MovementEngine with history avoidance |
| Anti-cheat | AntiCheatService on master controller |
| Offline play | Zustand persist queue + local MQTT |
| Multiplayer-ready | Session rooms, DB schema, session manager |
| Spectator mode | Fullscreen `/spectator/:sessionId` |
| Admin dashboard | JWT auth, tile monitoring, game controls |
| Sound | Web Audio API procedural SFX |
| Docker deployment | Compose: Mosquitto + backend + nginx frontend |

## Performance Strategy

- Socket.IO WebSocket-first transport
- 100ms elapsed timer tick
- Lean JSON payloads
- Tile state diff via full grid broadcast (optimize with deltas at scale)
- Connection pooling via Supabase client singleton

## Future Recommendations

1. **Redis** for Socket.IO horizontal scaling
2. **Edge gateway** Raspberry Pi running local backend + MQTT for zero-internet venues
3. **WS2812 animation engine** in firmware driven by `animation` field
4. **Computer vision** secondary validation for anti-cheat
5. **Tournament mode** using `multiplayer_sessions` schema
6. **Analytics pipeline** from `system_logs` to Grafana

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| MQTT broker down | Web-only mode; game continues |
| Cloud DB down | In-memory scores; sync when restored |
| Sensor spam | Rate limits + anti-cheat block window |
| Predictable patterns | Fake patterns + weighted randomness |
