import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createServer } from 'http';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ConnectionStatus,
  HardwareProtocol,
  LedType,
  MqttTilePayload,
  ServerToClientEvents,
} from '@shutter-studio/shared';
import { createApiRouter } from './api/routes';
import { config } from './config';
import { DatabaseService } from './db/supabase';
import { GameEngine } from './game/game-engine';
import { HardwareAbstractionLayer } from './iot/hardware-abstraction';
import { GatewayRegistry } from './iot/gateway-registry';
import { LegacyWebhookBridge } from './iot/legacy-webhook-bridge';
import { TileGatewaySyncService } from './iot/tile-gateway-sync';
import { TileInventoryService } from './iot/tile-inventory';
import { TileRegistry } from './iot/tile-registry';
import { MqttService } from './mqtt/mqtt-service';
import { createGameEngineEvents, registerSocketHandlers } from './socket/socket-handler';
import { HealthMonitor } from './services/health-monitor';
import { SessionManager } from './services/session-manager';
import { SystemMessenger } from './services/system-messenger';
import { logger } from './utils/logger';
import { getLanAddresses } from './utils/network-info';

async function bootstrap(): Promise<void> {
  const app = express();
  const httpServer = createServer(app);

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: config.corsOrigin, methods: ['GET', 'POST'] },
    pingInterval: 10000,
    pingTimeout: 5000,
    transports: ['websocket', 'polling'],
  });

  const db = new DatabaseService();
  const dbConnected = db.initialize();
  const tileRegistry = new TileRegistry();
  const gatewayRegistry = new GatewayRegistry();
  const gameEngine = new GameEngine({
    onSessionUpdate: () => {},
    onTilesUpdate: () => {},
    onCountdown: () => {},
    onLevelTransition: () => {},
    onGameOver: () => {},
    onSound: () => {},
    onAntiCheat: () => {},
  });
  const sessionManager = new SessionManager(gameEngine);
  const messenger = new SystemMessenger(io);

  let mqtt!: MqttService;
  let hal!: HardwareAbstractionLayer;
  let healthMonitor!: HealthMonitor;
  let tileInventory!: TileInventoryService;
  let gatewaySync!: TileGatewaySyncService;

  const onMqttConnectionChange = (status: ConnectionStatus) => {
    healthMonitor.setMqttStatus(status);

    if (status === 'connected') {
      messenger.emit('MQTT_CONNECTED');
      void tileInventory.requestInventory();
    } else if (status === 'reconnecting') {
      messenger.emit('MQTT_CONNECTING');
    } else if (status === 'disconnected') {
      messenger.emit('MQTT_DISCONNECTED');
    } else if (status === 'offline') {
      messenger.emit('MQTT_OFFLINE');
    }

    io.emit('connection:status', {
      websocket: 'connected',
      mqtt: status,
      backend: 'online',
    });
  };

  mqtt = new MqttService({
    onTrigger: (payload: MqttTilePayload) => {
      const result = hal.handleTrigger(payload);
      if (!result) return;
      for (const session of gameEngine.getAllSessions().filter((s) => s.status === 'playing')) {
        const gridTile = session.tiles.find((t) => t.row === result.row && t.col === result.col);
        if (gridTile) gameEngine.handleTileStep(session.id, gridTile.id, payload.timestamp);
      }
    },
    onRegister: async (payload: Record<string, unknown>) => {
      const tile = tileRegistry.register({
        hardwareId: String(payload.hardwareId),
        row: Number(payload.row),
        col: Number(payload.col),
        protocol: payload.protocol as HardwareProtocol,
        ledType: payload.ledType as LedType,
        firmwareVersion: payload.firmwareVersion as string | undefined,
      });
      await mqtt.publishRegisterAck(tile.hardwareId, { tileId: tile.id, status: 'ok' });
      await db.registerHardware({
        hardwareId: tile.hardwareId,
        row: tile.row,
        col: tile.col,
        protocol: tile.protocol,
        ledType: tile.ledType,
        firmwareVersion: tile.firmwareVersion,
      });
    },
    onHeartbeat: (hardwareId) => tileRegistry.heartbeat(hardwareId),
    onReconnect: (hardwareId) => tileRegistry.markReconnecting(hardwareId),
    onError: (hardwareId, error) => logger.error('Tile hardware error', { hardwareId, error }),
    onConnectionChange: onMqttConnectionChange,
    onInventoryResponse: (payload) => tileInventory.handleResponse(payload),
    onGatewayRegister: (payload) => gatewaySync.handleGatewayRegister(payload),
    onGatewayTrigger: (payload) => gatewaySync.handleTrigger(payload),
    onGatewayStateReport: (payload) => gatewaySync.handleStateReport(payload),
  });

  hal = new HardwareAbstractionLayer(mqtt, tileRegistry);
  healthMonitor = new HealthMonitor(mqtt, db, tileRegistry, sessionManager);
  tileInventory = new TileInventoryService(mqtt, tileRegistry, messenger, io);
  gatewaySync = new TileGatewaySyncService(mqtt, gatewayRegistry, tileRegistry, gameEngine);
  gameEngine.setEvents(createGameEngineEvents(io, db, gatewaySync));
  const webhookBridge = new LegacyWebhookBridge(gameEngine, gatewayRegistry, gatewaySync);
  healthMonitor.setDbStatus(dbConnected ? 'reconnecting' : 'disconnected');

  registerSocketHandlers(
    io,
    gameEngine,
    sessionManager,
    db,
    healthMonitor,
    hal,
    messenger,
    tileInventory,
    gatewaySync
  );

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));
  app.use(
    rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      standardHeaders: true,
    })
  );
  app.use('/api', createApiRouter(healthMonitor, db, tileRegistry, webhookBridge));

  const legacyWebhookApp = express();
  legacyWebhookApp.use(express.json());
  legacyWebhookApp.post('/api/webhook/', (req, res) => {
    const answer = Number(req.body?.answer);
    if (Number.isNaN(answer)) {
      res.status(400).json({ isRight: false });
      return;
    }
    const result = webhookBridge.handle({ uuid: req.body?.uuid, answer });
    res.json({ isRight: result.isRight });
  });
  createServer(legacyWebhookApp).listen(config.legacyWebhookPort, config.host, () => {
    logger.info(`Legacy ESP8266 webhook on ${config.host}:${config.legacyWebhookPort}/api/webhook/`);
  });

  messenger.emit('MQTT_CONNECTING');

  try {
    await mqtt.connect();
  } catch (err) {
    logger.warn('MQTT broker unavailable — continuing in web-only mode', {
      error: (err as Error).message,
    });
    healthMonitor.setMqttStatus('offline');
    messenger.emit('MQTT_OFFLINE');
  }

  setInterval(() => {
    tileRegistry.runHealthCheck();
    io.emit('system:health', healthMonitor.getHealth());
  }, 5000);

  // Keep DB status accurate (connected/disconnected) for operators.
  setInterval(async () => {
    if (!dbConnected) {
      healthMonitor.setDbStatus('disconnected');
      return;
    }
    const ok = await db.ping();
    healthMonitor.setDbStatus(ok ? 'connected' : 'disconnected');
  }, 7000);

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      logger.error(
        `Port ${config.port} is already in use. Stop the other backend process or set BACKEND_PORT to a free port.`,
        { port: config.port }
      );
    } else {
      logger.error('HTTP server error', { error: err.message });
    }
    process.exit(1);
  });

  httpServer.listen(config.port, config.host, () => {
    const lan = getLanAddresses();
    const mqttHost = config.iot.mqttHost || lan.primary || 'localhost';
    logger.info(`Shutter Studio backend running on ${config.host}:${config.port}`);
    logger.info('IoT network setup', {
      wifiSsid: config.iot.wifiSsid,
      mqttBroker: `mqtt://${mqttHost}:${config.iot.mqttPort}`,
      lanIps: lan.addresses,
      espConfig: `Set MQTT_HOST in config.h to ${mqttHost}`,
      api: `GET http://localhost:${config.port}/api/iot/network`,
    });
    if (!dbConnected) {
      logger.info('Tip: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env for persistent scores');
    }
  });

  process.on('SIGTERM', () => {
    mqtt.disconnect();
    httpServer.close();
    process.exit(0);
  });
}

bootstrap().catch((err) => {
  logger.error('Bootstrap failed', { error: err.message });
  process.exit(1);
});
