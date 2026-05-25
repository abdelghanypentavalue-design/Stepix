# ESP32 Tile Firmware Reference

Reference implementation for connecting physical tiles to Shutter Studio via MQTT.

## Tile inventory (بلاطات count)

Gateway firmware must subscribe to:
- `shutter/prod/tiles/inventory/request`

And publish response to:
- `shutter/prod/tiles/inventory/response`

Example response:
```json
{
  "requestId": "uuid-from-request",
  "tileCount": 36,
  "gatewayId": "gateway-01",
  "messageAr": "36 بلاطة متصلة",
  "tiles": [{ "hardwareId": "tile-0-0", "row": 0, "col": 0 }]
}
```

For local testing without hardware, run:
`node hardware/gateway-mock/mqtt-gateway-simulator.js`

## Topics

- Publish register: `shutter/prod/tiles/register`
- Publish heartbeat: `shutter/prod/tiles/{hardwareId}/heartbeat`
- Publish trigger: `shutter/prod/tiles/{hardwareId}/trigger`
- Subscribe commands: `shutter/prod/tiles/{hardwareId}/command`

## Payload Examples

Registration:
```json
{"hardwareId":"tile-001","row":0,"col":0,"protocol":"wifi","ledType":"addressable"}
```

Trigger:
```json
{"hardwareId":"tile-001","triggered":true,"timestamp":1710000000000}
```

Command (from server):
```json
{"tileId":"hw-tile-001","color":"green","brightness":255}
```
