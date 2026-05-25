/**
 * Simulates ESP shift-register gateway for local testing.
 * Responds to register + trigger like real hardware.
 */
import mqtt from 'mqtt';

const BROKER = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
const ENV = process.env.MQTT_ENV || 'prod';
const GATEWAY_ID = process.env.GATEWAY_ID || 'esp-floor-01';
const TILE_COUNT = 36;
const GRID_COLS = 6;
const PREFIX = `shutter/${ENV}/gateway/${GATEWAY_ID}`;

const client = mqtt.connect(BROKER, { clientId: `gateway-sim-${Date.now()}` });

const tileColors = Array(TILE_COUNT).fill('white');

client.on('connect', () => {
  console.log('[gateway-sim] Connected');

  const tileMap = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    tileMap.push({ tileIndex: i, row: Math.floor(i / GRID_COLS), col: i % GRID_COLS });
  }

  client.publish(
    `${PREFIX}/register`,
    JSON.stringify({
      gatewayId: GATEWAY_ID,
      tileCount: TILE_COUNT,
      gridRows: 6,
      gridCols: GRID_COLS,
      tileMap,
      firmwareVersion: 'sim-2.0',
    })
  );

  client.subscribe(`${PREFIX}/command`);
  client.subscribe(`${PREFIX}/sync/push`);
  client.subscribe(`${PREFIX}/register/ack`);
});

client.on('message', (topic, buf) => {
  const payload = JSON.parse(buf.toString());

  if (topic.endsWith('/sync/push')) {
    for (const t of payload.tiles) {
      tileColors[t.tileIndex] = t.color;
    }
    console.log('[gateway-sim] Full sync applied', payload.tiles.length, 'tiles');
  } else if (topic.endsWith('/command')) {
    const i = payload.tileIndex;
    tileColors[i] = payload.valid ? payload.color : 'red';
    console.log(`[gateway-sim] Tile ${i} → ${tileColors[i]} (valid=${payload.valid})`);
  } else if (topic.endsWith('/register/ack')) {
    console.log('[gateway-sim] Register ack:', payload.message);
  }
});

// Simulate step on tile 5 after 8s
setTimeout(() => {
  console.log('[gateway-sim] Simulating player on tile 5');
  client.publish(
    `${PREFIX}/trigger`,
    JSON.stringify({
      gatewayId: GATEWAY_ID,
      tileIndex: 5,
      occupied: true,
      triggered: true,
      timestamp: Date.now(),
    })
  );
}, 8000);

client.on('error', (e) => console.error(e.message));
