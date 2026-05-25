import type { Server, Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@shutter-studio/shared';
import type { GameEngine } from '../game/game-engine';
import type { SessionManager } from '../services/session-manager';
import type { DatabaseService } from '../db/supabase';
import type { HealthMonitor } from '../services/health-monitor';
import type { HardwareAbstractionLayer } from '../iot/hardware-abstraction';
import type { TileGatewaySyncService } from '../iot/tile-gateway-sync';
import type { TileInventoryService } from '../iot/tile-inventory';
import type { SystemMessenger } from '../services/system-messenger';
import { logger } from '../utils/logger';

type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function registerSocketHandlers(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  gameEngine: GameEngine,
  sessionManager: SessionManager,
  db: DatabaseService,
  healthMonitor: HealthMonitor,
  hal: HardwareAbstractionLayer,
  messenger: SystemMessenger,
  tileInventory: TileInventoryService,
  gatewaySync: TileGatewaySyncService
): void {
  io.on('connection', (socket: IoSocket) => {
    logger.info('Socket connected', { id: socket.id });

    const health = healthMonitor.getHealth();

    socket.emit('connection:status', {
      websocket: 'connected',
      mqtt: health.mqtt,
      backend: 'online',
    });

    socket.emit('system:health', health);
    messenger.emitToSocket(socket.id, 'WEBSOCKET_CONNECTED');

    if (health.mqtt === 'connected') {
      messenger.emitToSocket(socket.id, 'MQTT_CONNECTED');
    } else if (health.mqtt === 'offline') {
      messenger.emitToSocket(socket.id, 'MQTT_OFFLINE');
    }

    socket.on('session:create', (data, ack) => {
      const session = sessionManager.create(data.playerName);
      sessionManager.joinRoom(session.id, socket.id, 'player');
      socket.join(`session:${session.id}`);
      socket.join('spectator:lobby');
      ack?.({ success: true, session });
    });

    socket.on('session:join', (data, ack) => {
      const session = sessionManager.get(data.sessionId);
      if (!session) {
        ack?.({ success: false, error: 'Session not found' });
        return;
      }
      const role = data.role ?? 'spectator';
      sessionManager.joinRoom(data.sessionId, socket.id, role);
      socket.join(`session:${data.sessionId}`);
      if (role === 'spectator') socket.join(`spectator:${data.sessionId}`);
      ack?.({ success: true, session });
      socket.emit('session:state', session);
      socket.emit('tiles:update', session.tiles);
    });

    socket.on('game:start', async (data, ack) => {
      const session = await gameEngine.startGame(data.sessionId);
      if (!session) {
        ack?.({ success: false, error: 'Session not found' });
        return;
      }
      broadcastSession(io, data.sessionId, session);
      ack?.({ success: true, session });
    });

    socket.on('game:pause', (data, ack) => {
      const session = gameEngine.pauseGame(data.sessionId);
      if (!session) {
        ack?.({ success: false, error: 'Cannot pause' });
        return;
      }
      broadcastSession(io, data.sessionId, session);
      ack?.({ success: true, session });
    });

    socket.on('game:resume', (data, ack) => {
      const session = gameEngine.resumeGame(data.sessionId);
      if (!session) {
        ack?.({ success: false, error: 'Cannot resume' });
        return;
      }
      broadcastSession(io, data.sessionId, session);
      ack?.({ success: true, session });
    });

    socket.on('game:stop', (data, ack) => {
      const session = gameEngine.stopGame(data.sessionId);
      if (!session) {
        ack?.({ success: false, error: 'Session not found' });
        return;
      }
      broadcastSession(io, data.sessionId, session);
      ack?.({ success: true, session });
    });

    socket.on('tile:step', (data, ack) => {
      const start = Date.now();
      const { session, rejected, reason } = gameEngine.handleTileStep(
        data.sessionId,
        data.tileId,
        data.timestamp
      );

      healthMonitor.recordLatency(Date.now() - start);

      if (rejected) {
        ack?.({ success: false, rejected: true, reason, session: session ?? undefined });
        return;
      }
      if (session) {
        broadcastSession(io, data.sessionId, session);
        syncHardwareTiles(hal, gatewaySync, session);
      }
      ack?.({ success: true, session: session ?? undefined });
    });

    socket.on('admin:authenticate', (data, ack) => {
      try {
        const payload = JSON.parse(Buffer.from(data.token.split('.')[1], 'base64').toString());
        if (payload.role === 'admin') {
          socket.join('admin');
          ack?.({ success: true, token: data.token });
          return;
        }
      } catch {
        /* fall through */
      }
      ack?.({ success: false, error: 'Invalid admin token' });
    });

    socket.on('admin:control', (data, ack) => {
      if (!socket.rooms.has('admin')) {
        ack?.({ success: false, error: 'Not authorized' });
        return;
      }
      let session;
      switch (data.action) {
        case 'start':
          gameEngine.startGame(data.sessionId).then((s) => {
            if (s) broadcastSession(io, data.sessionId, s);
          });
          break;
        case 'pause':
          session = gameEngine.pauseGame(data.sessionId);
          break;
        case 'resume':
          session = gameEngine.resumeGame(data.sessionId);
          break;
        case 'stop':
          session = gameEngine.stopGame(data.sessionId);
          break;
        case 'restart':
          gameEngine.stopGame(data.sessionId);
          gameEngine.startGame(data.sessionId).then((s) => {
            if (s) broadcastSession(io, data.sessionId, s);
          });
          break;
        case 'set_level':
          if (data.level) {
            session = gameEngine.adminSetLevel(
              data.sessionId,
              data.level as 1 | 2 | 3
            );
          }
          break;
      }
      if (session) broadcastSession(io, data.sessionId, session);
      ack?.({ success: true, session: session ?? undefined });
    });

    socket.on('leaderboard:fetch', async (data, ack) => {
      const entries = await db.getLeaderboard(data.period, data.search, data.limit ?? 50);
      ack?.({ success: true, entries });
    });

    socket.on('ping:latency', (timestamp, ack) => {
      healthMonitor.recordLatency(Date.now() - timestamp);
      ack?.(Date.now());
    });

    socket.on('iot:request_inventory', async (ack) => {
      try {
        await tileInventory.requestInventory();
        ack?.({ success: true });
      } catch (err) {
        ack?.({ success: false, error: (err as Error).message });
      }
    });

    socket.on('disconnect', () => {
      logger.info('Socket disconnected', { id: socket.id });
    });
  });
}

function broadcastSession(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  sessionId: string,
  session: import('@shutter-studio/shared').GameSession
): void {
  io.to(`session:${sessionId}`).emit('session:state', session);
  io.to(`spectator:${sessionId}`).emit('session:state', session);
  io.to(`session:${sessionId}`).emit('tiles:update', session.tiles);
  io.to(`spectator:${sessionId}`).emit('tiles:update', session.tiles);

  io.to(`session:${sessionId}`).emit('session:player', {
    id: session.playerId,
    name: session.playerName,
    score: session.score,
    level: session.level,
    mistakes: session.mistakes,
    hearts: session.hearts,
    maxMistakes: 3,
    status: session.status,
    elapsedMs: session.elapsedMs,
    sessionId: session.id,
  });
}

function syncHardwareTiles(
  hal: HardwareAbstractionLayer,
  gatewaySync: TileGatewaySyncService,
  session: import('@shutter-studio/shared').GameSession
): void {
  const commands = hal.mapGridToHardware(session.targetTileId ?? '', session.tiles);
  hal.syncSessionTiles(commands).catch(() => {});
  gatewaySync.pushColorsForGrid(session.tiles).catch(() => {});
}

export function createGameEngineEvents(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  db: DatabaseService,
  gatewaySync: TileGatewaySyncService
): import('../game/game-engine').GameEngineEvents {
  return {
    onSessionUpdate: (session) => broadcastSession(io, session.id, session),
    onTilesUpdate: (sessionId, tiles) => {
      io.to(`session:${sessionId}`).emit('tiles:update', tiles);
      io.to(`spectator:${sessionId}`).emit('tiles:update', tiles);
      gatewaySync.pushColorsForGrid(tiles).catch(() => {});
    },
    onCountdown: (sessionId, seconds) => {
      io.to(`session:${sessionId}`).emit('game:countdown', seconds);
      io.to(`spectator:${sessionId}`).emit('game:countdown', seconds);
    },
    onLevelTransition: (sessionId, from, to) => {
      io.to(`session:${sessionId}`).emit('game:level_transition', { from, to });
      io.to(`spectator:${sessionId}`).emit('game:level_transition', { from, to });
      io.to(`session:${sessionId}`).emit('sound:play', 'level_up');
    },
    onGameOver: (session, victory) => {
      io.to(`session:${session.id}`).emit('game:over', {
        sessionId: session.id,
        playerName: session.playerName,
        finalScore: session.score,
        level: session.level,
        mistakes: session.mistakes,
        durationMs: session.elapsedMs,
        victory,
      });
      io.to(`session:${session.id}`).emit('sound:play', victory ? 'level_up' : 'game_over');
      db.saveScore({
        playerName: session.playerName,
        score: session.score,
        level: session.level,
        durationMs: session.elapsedMs,
        mistakes: session.mistakes,
        heartsCollected: session.hearts,
        sessionId: session.id,
      });
    },
    onSound: (sessionId, sound) => {
      io.to(`session:${sessionId}`).emit('sound:play', sound as import('@shutter-studio/shared').SoundEffect);
    },
    onAntiCheat: (event) => {
      io.to(`session:${event.sessionId}`).emit('anti-cheat:alert', event);
      db.logAntiCheat({
        sessionId: event.sessionId,
        playerId: event.playerId,
        violationType: event.type,
        details: event.details,
        tileId: event.tileId,
      });
    },
  };
}
