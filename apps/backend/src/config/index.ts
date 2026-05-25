import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

function required(key: string, fallback?: string): string {
  const val = process.env[key] ?? fallback;
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.BACKEND_PORT ?? '4000', 10),
  /** Legacy ESP8266 HTTP webhook port (your original firmware used 7707) */
  legacyWebhookPort: parseInt(process.env.LEGACY_WEBHOOK_PORT ?? '7707', 10),
  host: process.env.BACKEND_HOST ?? '0.0.0.0',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
  jwt: {
    secret: required('JWT_SECRET', 'dev-secret-change-in-production-min-32'),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '24h',
  },
  admin: {
    username: process.env.ADMIN_USERNAME ?? 'admin',
    password: process.env.ADMIN_PASSWORD ?? 'admin',
  },
  supabase: {
    url: process.env.SUPABASE_URL ?? '',
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  },
  mqtt: {
    url: process.env.MQTT_BROKER_URL ?? 'mqtt://localhost:1883',
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    clientId: process.env.MQTT_CLIENT_ID ?? 'shutter-studio-backend',
    reconnectPeriod: parseInt(process.env.MQTT_RECONNECT_PERIOD ?? '5000', 10),
    keepalive: parseInt(process.env.MQTT_KEEPALIVE ?? '60', 10),
    qos: parseInt(process.env.MQTT_QOS ?? '1', 10) as 0 | 1 | 2,
    /** Skip MQTT unless explicitly enabled in dev (set SKIP_MQTT=false + run Mosquitto) */
    skip:
      process.env.SKIP_MQTT === 'true' ||
      (process.env.NODE_ENV !== 'production' && process.env.SKIP_MQTT !== 'false'),
  },
  game: {
    gridRows: parseInt(process.env.GAME_GRID_ROWS ?? '6', 10),
    gridCols: parseInt(process.env.GAME_GRID_COLS ?? '6', 10),
    maxMistakes: parseInt(process.env.GAME_MAX_MISTAKES ?? '3', 10),
    levelScoreCap: parseInt(process.env.GAME_LEVEL_SCORE_CAP ?? '100', 10),
    correctPoints: parseInt(process.env.GAME_CORRECT_POINTS ?? '20', 10),
    targetLatencyMs: parseInt(process.env.GAME_TARGET_LATENCY_MS ?? '300', 10),
  },
  tile: {
    heartbeatIntervalMs: parseInt(process.env.TILE_HEARTBEAT_INTERVAL_MS ?? '5000', 10),
    heartbeatTimeoutMs: parseInt(process.env.TILE_HEARTBEAT_TIMEOUT_MS ?? '15000', 10),
    autoDiscovery: process.env.TILE_AUTO_DISCOVERY !== 'false',
  },
  /** Expected IoT WiFi + broker (same LAN as server PC) */
  iot: {
    wifiSsid: process.env.IOT_WIFI_SSID ?? 'Rr',
    wifiPassword: process.env.IOT_WIFI_PASSWORD ?? 'Kk.12345',
    mqttHost: process.env.IOT_MQTT_HOST ?? '',
    mqttPort: parseInt(process.env.IOT_MQTT_PORT ?? '1883', 10),
    gatewayId: process.env.LEGACY_GATEWAY_ID ?? 'esp8266-floor-01',
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? '60000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX ?? '100', 10),
  },
  log: {
    level: process.env.LOG_LEVEL ?? 'info',
  },
} as const;
