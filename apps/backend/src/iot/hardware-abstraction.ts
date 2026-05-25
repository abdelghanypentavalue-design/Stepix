import type { MqttTileCommand, MqttTilePayload, TileColor } from '@shutter-studio/shared';
import type { MqttService } from '../mqtt/mqtt-service';
import { logger } from '../utils/logger';
import type { TileRegistry } from './tile-registry';

/**
 * Hardware Abstraction Layer (HAL)
 * Decouples game logic from physical device protocols.
 * Supports ESP32, Raspberry Pi, Arduino, and future controllers.
 */
export class HardwareAbstractionLayer {
  constructor(
    private mqtt: MqttService,
    private registry: TileRegistry
  ) {}

  async sendTileColor(hardwareId: string, color: TileColor, options?: Partial<MqttTileCommand>): Promise<void> {
    const tile = this.registry.getByHardwareId(hardwareId);
    if (!tile) {
      logger.debug('HAL: tile not registered, skipping command', { hardwareId });
      return;
    }

    const command: MqttTileCommand = {
      tileId: tile.id,
      color,
      brightness: options?.brightness ?? 255,
      animation: options?.animation,
      durationMs: options?.durationMs,
    };

    await this.mqtt.publishTileCommand(hardwareId, command);
  }

  async syncSessionTiles(
    hardwareCommands: Array<{ hardwareId: string; color: TileColor }>
  ): Promise<void> {
    await Promise.all(
      hardwareCommands.map(({ hardwareId, color }) => this.sendTileColor(hardwareId, color))
    );
  }

  handleTrigger(payload: MqttTilePayload): { hardwareId: string; tileId: string; row: number; col: number } | null {
    const tile = this.registry.getByHardwareId(payload.hardwareId);
    if (!tile) {
      logger.warn('Trigger from unregistered hardware', { hardwareId: payload.hardwareId });
      return null;
    }
    return {
      hardwareId: payload.hardwareId,
      tileId: tile.id,
      row: tile.row,
      col: tile.col,
    };
  }

  mapGridToHardware(
    gridTileId: string,
    tiles: Array<{ id: string; row: number; col: number; color: TileColor }>
  ): Array<{ hardwareId: string; color: TileColor }> {
    const gridTile = tiles.find((t) => t.id === gridTileId);
    if (!gridTile) return [];

    const registered = this.registry.getAll();
    const commands: Array<{ hardwareId: string; color: TileColor }> = [];

    for (const reg of registered) {
      const match = tiles.find((t) => t.row === reg.row && t.col === reg.col);
      if (match) {
        commands.push({ hardwareId: reg.hardwareId, color: match.color });
      }
    }
    return commands;
  }
}
