import { Router } from 'express';
import { z } from 'zod';
import { generateAdminToken, verifyAdminCredentials, authMiddleware } from '../middleware/auth';
import type { HealthMonitor } from '../services/health-monitor';
import type { DatabaseService } from '../db/supabase';
import type { LegacyWebhookBridge } from '../iot/legacy-webhook-bridge';
import type { TileRegistry } from '../iot/tile-registry';
import { config } from '../config';
import { getLanAddresses } from '../utils/network-info';

export function createApiRouter(
  healthMonitor: HealthMonitor,
  db: DatabaseService,
  tileRegistry: TileRegistry,
  webhookBridge?: LegacyWebhookBridge
): Router {
  const router = Router();

  // Convenience endpoint so GET /api doesn't 404 (useful for proxies/health checks)
  router.get('/', (_req, res) => {
    res.json({ name: 'Shutter Studio API', status: 'ok' });
  });

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', ...healthMonitor.getHealth() });
  });

  /** IoT setup: WiFi name, MQTT host IP, topics (ESP must use same LAN) */
  router.get('/iot/network', (_req, res) => {
    const lan = getLanAddresses();
    const mqttHost = config.iot.mqttHost || lan.primary || 'localhost';
    const recommended = lan.primary ?? mqttHost;
    const hostMismatch =
      config.iot.mqttHost.length > 0 &&
      !lan.addresses.includes(config.iot.mqttHost);
    res.json({
      ready: healthMonitor.getHealth().mqtt === 'connected',
      wifi: {
        ssid: config.iot.wifiSsid,
        password: config.iot.wifiPassword,
      },
      mqtt: {
        host: mqttHost,
        port: config.iot.mqttPort,
        url: `mqtt://${mqttHost}:${config.iot.mqttPort}`,
      },
      lan: lan.addresses,
      recommendedMqttHost: recommended,
      configuredMqttHost: config.iot.mqttHost || null,
      hostMismatch,
      warning: hostMismatch
        ? `IOT_MQTT_HOST (${config.iot.mqttHost}) is not on this PC — ESP must use recommendedMqttHost: ${recommended}`
        : null,
      topics: {
        hits: 'floor/hits',
        hitsPayload: '{"tile_id": <TILE_ID>}',
        color: 'floor/tile/<TILE_ID>/color',
        colorValues: ['white', 'green', 'red', 'blue'],
      },
      note: 'Connect PC and ESP8266 to the same WiFi (e.g. Rr), then set MQTT_HOST to recommendedMqttHost',
    });
  });

  router.post('/auth/login', (req, res) => {
    const schema = z.object({ username: z.string(), password: z.string() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid credentials format' });
      return;
    }
    const { username, password } = parsed.data;
    if (!verifyAdminCredentials(username, password)) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const token = generateAdminToken(username);
    res.json({ success: true, token });
  });

  router.get('/leaderboard', async (req, res) => {
    const period = (req.query.period as string) ?? 'all_time';
    const search = req.query.search as string | undefined;
    const limit = parseInt((req.query.limit as string) ?? '50', 10);
    const entries = await db.getLeaderboard(
      period as 'daily' | 'all_time' | 'multiplayer',
      search,
      limit
    );
    res.json({ success: true, entries });
  });

  router.get('/tiles', authMiddleware, (_req, res) => {
    res.json({ tiles: tileRegistry.getAll() });
  });

  router.get('/admin/stats', authMiddleware, (_req, res) => {
    res.json({
      health: healthMonitor.getHealth(),
      tiles: tileRegistry.getAll(),
      mqttMessageRate: healthMonitor.getMqttMessageRate(),
    });
  });

  /** Legacy ESP8266 firmware: POST { "uuid", "answer": 2 } → { "isRight": true|false } */
  router.post('/webhook/', (req, res) => {
    if (!webhookBridge) {
      res.status(503).json({ isRight: false, message: 'Webhook bridge not ready' });
      return;
    }
    const answer = Number(req.body?.answer);
    if (Number.isNaN(answer)) {
      res.status(400).json({ isRight: false, message: 'Missing answer field' });
      return;
    }
    const result = webhookBridge.handle({
      uuid: req.body?.uuid,
      answer,
    });
    res.json({ isRight: result.isRight, color: result.color, message: result.message });
  });

  return router;
}
