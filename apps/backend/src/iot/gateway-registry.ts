import type { MqttGatewayRegister } from '@shutter-studio/shared';
import { logger } from '../utils/logger';

export interface TileMapping {
  gatewayId: string;
  tileIndex: number;
  row: number;
  col: number;
  hardwareId: string;
}

/**
 * Maps ESP gateway + shift-register tile index → grid row/col.
 */
export class GatewayRegistry {
  private gateways = new Map<string, { tileCount: number; gridRows: number; gridCols: number }>();
  private mappings = new Map<string, TileMapping>();

  registerGateway(payload: MqttGatewayRegister): TileMapping[] {
    const { gatewayId, tileCount } = payload;
    const gridRows = payload.gridRows ?? 6;
    const gridCols = payload.gridCols ?? 6;

    this.gateways.set(gatewayId, { tileCount, gridRows, gridCols });

    const registered: TileMapping[] = [];

    if (payload.tileMap?.length) {
      for (const t of payload.tileMap) {
        const m = this.upsertMapping(gatewayId, t.tileIndex, t.row, t.col);
        registered.push(m);
      }
    } else {
      for (let i = 0; i < tileCount; i++) {
        const row = Math.floor(i / gridCols);
        const col = i % gridCols;
        registered.push(this.upsertMapping(gatewayId, i, row, col));
      }
    }

    logger.info('Gateway registered', { gatewayId, tileCount, gridRows, gridCols });
    return registered;
  }

  resolve(gatewayId: string, tileIndex: number): TileMapping | undefined {
    return this.mappings.get(this.key(gatewayId, tileIndex));
  }

  getGatewayTiles(gatewayId: string): TileMapping[] {
    return Array.from(this.mappings.values()).filter((m) => m.gatewayId === gatewayId);
  }

  getAllGateways(): string[] {
    return Array.from(this.gateways.keys());
  }

  private upsertMapping(
    gatewayId: string,
    tileIndex: number,
    row: number,
    col: number
  ): TileMapping {
    const hardwareId = `${gatewayId}-tile-${tileIndex}`;
    const m: TileMapping = { gatewayId, tileIndex, row, col, hardwareId };
    this.mappings.set(this.key(gatewayId, tileIndex), m);
    return m;
  }

  private key(gatewayId: string, tileIndex: number): string {
    return `${gatewayId}:${tileIndex}`;
  }
}
