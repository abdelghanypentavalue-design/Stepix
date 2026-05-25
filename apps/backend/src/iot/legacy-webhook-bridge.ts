import type { TileColor } from '@shutter-studio/shared';
import type { GameEngine } from '../game/game-engine';
import type { GatewayRegistry } from './gateway-registry';
import type { TileGatewaySyncService } from './tile-gateway-sync';

const DEFAULT_GATEWAY_ID = process.env.LEGACY_GATEWAY_ID ?? 'esp8266-floor-01';

export interface WebhookPayload {
  uuid?: string;
  answer: number;
}

export interface WebhookResponse {
  isRight: boolean;
  color?: TileColor;
  message?: string;
}

/**
 * Bridges legacy ESP8266 HTTP webhook to the master game engine.
 * POST /api/webhook/ { "uuid", "answer": 2 } → { "isRight": true|false }
 */
export class LegacyWebhookBridge {
  constructor(
    private gameEngine: GameEngine,
    private gatewayRegistry: GatewayRegistry,
    private gatewaySync: TileGatewaySyncService
  ) {}

  handle(payload: WebhookPayload): WebhookResponse {
    const tileIndex = payload.answer;
    const gridCols = 6;

    let mapping = this.gatewayRegistry.resolve(DEFAULT_GATEWAY_ID, tileIndex);
    if (!mapping) {
      this.gatewayRegistry.registerGateway({
        gatewayId: DEFAULT_GATEWAY_ID,
        tileCount: 36,
        gridRows: 6,
        gridCols: 6,
      });
      mapping = this.gatewayRegistry.resolve(DEFAULT_GATEWAY_ID, tileIndex);
    }

    if (!mapping) {
      return { isRight: false, message: 'Tile not mapped' };
    }

    const activeSessions = this.gameEngine
      .getAllSessions()
      .filter((s) => s.status === 'playing');

    if (activeSessions.length === 0) {
      return {
        isRight: false,
        message: 'No active game — open web UI and press Start Game first',
      };
    }

    const session = activeSessions[0];
    const gridTile = session.tiles.find(
      (t) => t.row === mapping.row && t.col === mapping.col
    );

    if (!gridTile) {
      return { isRight: false, message: 'Tile not on game grid' };
    }

    const { session: updated, rejected } = this.gameEngine.handleTileStep(
      session.id,
      gridTile.id,
      Date.now()
    );

    const tile = updated?.tiles.find((t) => t.id === gridTile.id);
    const color: TileColor = tile?.color ?? 'white';
    const isRight = !rejected && (color === 'green' || color === 'blue');

    if (updated) {
      this.gatewaySync.pushColorsForGrid(updated.tiles).catch(() => {});
    }

    return {
      isRight,
      color,
      message: isRight ? 'Correct step' : 'Wrong step',
    };
  }
}
