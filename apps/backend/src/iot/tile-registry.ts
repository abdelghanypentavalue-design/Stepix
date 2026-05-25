import type {
  ConnectionStatus,
  HardwareProtocol,
  LedType,
  RegisteredTile,
} from '@shutter-studio/shared';
import { TILE_HEARTBEAT_TIMEOUT_MS } from '@shutter-studio/shared';
import { logger } from '../utils/logger';

export interface TileRegistrationPayload {
  hardwareId: string;
  row: number;
  col: number;
  protocol?: HardwareProtocol;
  ledType?: LedType;
  firmwareVersion?: string;
}

/**
 * Universal tile registration & heartbeat tracking.
 * Supports dynamic discovery and hardware reconnection.
 */
export class TileRegistry {
  private tiles = new Map<string, RegisteredTile>();
  private hardwareIndex = new Map<string, string>();

  register(payload: TileRegistrationPayload): RegisteredTile {
    const existingId = this.hardwareIndex.get(payload.hardwareId);
    const now = Date.now();

    if (existingId) {
      const tile = this.tiles.get(existingId)!;
      tile.row = payload.row;
      tile.col = payload.col;
      tile.protocol = payload.protocol ?? tile.protocol;
      tile.ledType = payload.ledType ?? tile.ledType;
      tile.firmwareVersion = payload.firmwareVersion ?? tile.firmwareVersion;
      tile.lastHeartbeat = now;
      tile.connectionStatus = 'connected';
      logger.info('Tile re-registered', { hardwareId: payload.hardwareId, tileId: tile.id });
      return tile;
    }

    const id = `hw-${payload.hardwareId}`;
    const tile: RegisteredTile = {
      id,
      hardwareId: payload.hardwareId,
      row: payload.row,
      col: payload.col,
      protocol: payload.protocol ?? 'wifi',
      ledType: payload.ledType ?? 'rgb',
      firmwareVersion: payload.firmwareVersion,
      lastHeartbeat: now,
      connectionStatus: 'connected',
      registeredAt: now,
    };

    this.tiles.set(id, tile);
    this.hardwareIndex.set(payload.hardwareId, id);
    logger.info('Tile registered', { hardwareId: payload.hardwareId, tileId: id });
    return tile;
  }

  heartbeat(hardwareId: string): RegisteredTile | null {
    const id = this.hardwareIndex.get(hardwareId);
    if (!id) return null;
    const tile = this.tiles.get(id)!;
    tile.lastHeartbeat = Date.now();
    tile.connectionStatus = 'connected';
    return tile;
  }

  markDisconnected(hardwareId: string): void {
    const id = this.hardwareIndex.get(hardwareId);
    if (!id) return;
    const tile = this.tiles.get(id);
    if (tile) tile.connectionStatus = 'disconnected';
  }

  markReconnecting(hardwareId: string): void {
    const id = this.hardwareIndex.get(hardwareId);
    if (!id) return;
    const tile = this.tiles.get(id);
    if (tile) tile.connectionStatus = 'reconnecting';
  }

  getByHardwareId(hardwareId: string): RegisteredTile | undefined {
    const id = this.hardwareIndex.get(hardwareId);
    return id ? this.tiles.get(id) : undefined;
  }

  getAll(): RegisteredTile[] {
    return Array.from(this.tiles.values());
  }

  getConnectedCount(): number {
    return this.getAll().filter((t) => t.connectionStatus === 'connected').length;
  }

  /** Periodic health check — marks stale tiles as disconnected */
  runHealthCheck(): RegisteredTile[] {
    const now = Date.now();
    const stale: RegisteredTile[] = [];

    for (const tile of this.tiles.values()) {
      if (now - tile.lastHeartbeat > TILE_HEARTBEAT_TIMEOUT_MS) {
        if (tile.connectionStatus === 'connected') {
          tile.connectionStatus = 'disconnected';
          stale.push(tile);
          logger.warn('Tile heartbeat timeout', { hardwareId: tile.hardwareId });
        }
      }
    }
    return stale;
  }
}
