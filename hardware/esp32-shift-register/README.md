# ESP32 Shift-Register Gateway

Place your existing firmware file here (e.g. `Include Arduino.h.txt`) and merge into `shutter_tile_gateway.ino`:

1. **Shift register output** → `setTileColor(tileIndex, color)`
2. **Pressure sensors** → `readSensor(tileIndex)`
3. **WiFi/MQTT settings** → top of `.ino` file

See [HARDWARE_SYNC_PROTOCOL.md](../../docs/HARDWARE_SYNC_PROTOCOL.md) for the full sync protocol.
