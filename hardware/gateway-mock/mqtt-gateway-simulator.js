/**
 * Shutter Studio — MQTT Gateway Simulator
 * Simulates an IoT gateway that responds to tile inventory (بلاطات count) requests.
 *
 * Usage: node hardware/gateway-mock/mqtt-gateway-simulator.js
 * Requires: Mosquitto on mqtt://localhost:1883
 */
import mqtt from 'mqtt';

const BROKER = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
const ENV = process.env.MQTT_ENV || 'prod';
const PREFIX = `shutter/${ENV}`;

const MOCK_TILES = [];
const ROWS = 6;
const COLS = 6;
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    MOCK_TILES.push({
      hardwareId: `tile-${r}-${c}`,
      row: r,
      col: c,
      protocol: 'wifi',
      ledType: 'rgb',
    });
  }
}

const client = mqtt.connect(BROKER, { clientId: `gateway-sim-${Date.now()}` });

const requestTopic = `${PREFIX}/tiles/inventory/request`;
const responseTopic = `${PREFIX}/tiles/inventory/response`;

client.on('connect', () => {
  console.log('[gateway-sim] Connected to', BROKER);
  client.subscribe(requestTopic, () => {
    console.log('[gateway-sim] Listening for tile count requests:', requestTopic);
  });
});

client.on('message', (topic, buf) => {
  if (!topic.endsWith('/inventory/request')) return;
  const req = JSON.parse(buf.toString());
  console.log('[gateway-sim] Inventory request:', req.messageAr || req.message);

  const response = {
    requestId: req.requestId,
    tileCount: MOCK_TILES.length,
    tiles: MOCK_TILES,
    gatewayId: 'gateway-sim-01',
    message: `${MOCK_TILES.length} tiles connected`,
    messageAr: `${MOCK_TILES.length} بلاطة متصلة`,
    timestamp: Date.now(),
  };

  client.publish(responseTopic, JSON.stringify(response), { qos: 1 }, () => {
    console.log('[gateway-sim] Responded: tileCount =', MOCK_TILES.length);
  });
});

client.on('error', (err) => console.error('[gateway-sim]', err.message));
