import { v4 as uuidv4 } from 'uuid';
import type {
  MqttGatewayRegister,
  MqttGatewayTileCommand,
  MqttGatewayTrigger,
  MqttTileStateReport,
  TileColor,
} from '@shutter-studio/shared';
import type { GameEngine } from '../game/game-engine';
import type { MqttService } from '../mqtt/mqtt-service';
import { config } from '../config';
import { logger } from '../utils/logger';
import type { GatewayRegistry, TileMapping } from './gateway-registry';
import type { TileRegistry } from './tile-registry';

/**
 * Bidirectional sync: gateway reports state → server validates → server commands color + valid flag.
 * Replaces legacy TRUE/FALSE with structured MQTT commands.
 */
export class TileGatewaySyncService {
  /** Expected colors from active game sessions: gatewayId:tileIndex → color */
  private expectedColors = new Map<string, TileColor>();

  constructor(
    private mqtt: MqttService,
    private gatewayRegistry: GatewayRegistry,
    private tileRegistry: TileRegistry,
    private gameEngine: GameEngine
  ) {}

  async handleGatewayRegister(payload: MqttGatewayRegister): Promise<void> {
    const mappings = this.gatewayRegistry.registerGateway(payload);

    for (const m of mappings) {
      this.tileRegistry.register({
        hardwareId: m.hardwareId,
        row: m.row,
        col: m.col,
        protocol: payload.protocol ?? 'wifi',
        ledType: payload.ledType ?? 'rgb',
        firmwareVersion: payload.firmwareVersion,
      });
    }

    const syncId = uuidv4();
    await this.mqtt.publishGatewayRegisterAck(payload.gatewayId, {
      gatewayId: payload.gatewayId,
      status: 'ok',
      syncId,
      message: 'Gateway registered — pushing full tile sync',
    });

    await this.pushFullSync(payload.gatewayId, 'white');
  }

  async handleTrigger(payload: MqttGatewayTrigger): Promise<void> {
    const gatewayId = payload.gatewayId || config.iot.gatewayId;
    let mapping = this.gatewayRegistry.resolve(gatewayId, payload.tileIndex);

    if (!mapping) {
      const gridCols = 6;
      this.gatewayRegistry.registerGateway({
        gatewayId,
        tileCount: 36,
        gridRows: 6,
        gridCols,
        tileMap: [
          {
            tileIndex: payload.tileIndex,
            row: Math.floor(payload.tileIndex / gridCols),
            col: payload.tileIndex % gridCols,
          },
        ],
      });
      mapping = this.gatewayRegistry.resolve(gatewayId, payload.tileIndex);
      logger.info('Auto-registered tile from floor/hits', {
        gatewayId,
        tileIndex: payload.tileIndex,
      });
    }

    if (!mapping) {
      logger.warn('Trigger from unknown gateway tile', payload);
      await this.sendCommand(gatewayId, payload.tileIndex, 'red', false);
      return;
    }

    if (!payload.triggered && !payload.occupied) return;

    const activeSessions = this.gameEngine
      .getAllSessions()
      .filter((s) => s.status === 'playing');

    if (activeSessions.length === 0) {
      await this.sendCommand(gatewayId, payload.tileIndex, 'white', false);
      return;
    }

    for (const session of activeSessions) {
      const gridTile = session.tiles.find(
        (t) => t.row === mapping!.row && t.col === mapping!.col
      );
      if (!gridTile) continue;

      const { session: updated, rejected } = this.gameEngine.handleTileStep(
        session.id,
        gridTile.id,
        payload.timestamp
      );

      const tile = updated?.tiles.find((t) => t.id === gridTile.id);
      const color: TileColor = tile?.color ?? 'white';
      const valid = !rejected && (color === 'green' || color === 'blue');

      await this.sendCommand(gatewayId, payload.tileIndex, color, valid);

      if (updated) {
        this.updateExpectedFromSession(updated.tiles, gatewayId);
        await this.pushColorsForGrid(updated.tiles);
      }
      break;
    }
  }

  async handleStateReport(payload: MqttTileStateReport): Promise<void> {
    const key = `${payload.gatewayId}:${payload.tileIndex}`;
    const expected = this.expectedColors.get(key) ?? 'white';

    if (payload.currentColor !== expected) {
      logger.debug('Tile color drift — correcting', {
        gatewayId: payload.gatewayId,
        tileIndex: payload.tileIndex,
        reported: payload.currentColor,
        expected,
      });
      await this.sendCommand(payload.gatewayId, payload.tileIndex, expected, true, true);
    }
  }

  /** Push all tile colors for current game grid to every registered gateway */
  async pushColorsForGrid(
    tiles: Array<{ row: number; col: number; color: TileColor }>
  ): Promise<void> {
    for (const gatewayId of this.gatewayRegistry.getAllGateways()) {
      const gatewayTiles = this.gatewayRegistry.getGatewayTiles(gatewayId);
      const syncTiles = gatewayTiles.map((m) => {
        const grid = tiles.find((t) => t.row === m.row && t.col === m.col);
        const color = grid?.color ?? 'white';
        this.expectedColors.set(`${gatewayId}:${m.tileIndex}`, color);
        return { tileIndex: m.tileIndex, color, valid: true };
      });
      if (syncTiles.length > 0) {
        await this.mqtt.publishGatewaySyncPush(gatewayId, {
          gatewayId,
          syncId: uuidv4(),
          tiles: syncTiles,
        });
      }
    }
  }

  async pushFullSync(gatewayId: string, color: TileColor = 'white'): Promise<void> {
    const gatewayTiles = this.gatewayRegistry.getGatewayTiles(gatewayId);
    const tiles = gatewayTiles.map((m) => {
      this.expectedColors.set(`${gatewayId}:${m.tileIndex}`, color);
      return { tileIndex: m.tileIndex, color, valid: true };
    });
    if (tiles.length === 0) return;

    await this.mqtt.publishGatewaySyncPush(gatewayId, {
      gatewayId,
      syncId: uuidv4(),
      tiles,
    });
  }

  resolveMapping(gatewayId: string, tileIndex: number): TileMapping | undefined {
    return this.gatewayRegistry.resolve(gatewayId, tileIndex);
  }

  private updateExpectedFromSession(
    tiles: Array<{ row: number; col: number; color: TileColor }>,
    gatewayId: string
  ): void {
    for (const m of this.gatewayRegistry.getGatewayTiles(gatewayId)) {
      const grid = tiles.find((t) => t.row === m.row && t.col === m.col);
      if (grid) {
        this.expectedColors.set(`${gatewayId}:${m.tileIndex}`, grid.color);
      }
    }
  }

  private async sendCommand(
    gatewayId: string,
    tileIndex: number,
    color: TileColor,
    valid: boolean,
    sync = false
  ): Promise<void> {
    const cmd: MqttGatewayTileCommand = {
      tileIndex,
      color,
      valid,
      sync,
      syncId: sync ? uuidv4() : undefined,
      brightness: 255,
    };
    this.expectedColors.set(`${gatewayId}:${tileIndex}`, color);
    await this.mqtt.publishGatewayCommand(gatewayId, cmd);
  }
}
