import type { HardwareProtocol, LedType, TileColor } from './types';

/**
 * ESP gateway (shift-register) ↔ Server sync protocol.
 * Server is master; gateway reports state, server replies with color + valid flag.
 */

export interface MqttGatewayRegister {
  gatewayId: string;
  tileCount: number;
  gridRows?: number;
  gridCols?: number;
  /** Optional explicit map; otherwise tileIndex → row/col auto layout */
  tileMap?: Array<{ tileIndex: number; row: number; col: number }>;
  firmwareVersion?: string;
  protocol?: HardwareProtocol;
  ledType?: LedType;
}

export interface MqttGatewayTrigger {
  gatewayId: string;
  tileIndex: number;
  /** Player standing on tile (pressure sensor) */
  occupied: boolean;
  triggered: boolean;
  timestamp: number;
  /** Legacy single-tile id */
  hardwareId?: string;
}

export interface MqttTileStateReport {
  gatewayId: string;
  tileIndex: number;
  occupied: boolean;
  currentColor: TileColor;
  timestamp: number;
}

/** Server → gateway: per-tile command (replaces legacy TRUE/FALSE + color) */
export interface MqttGatewayTileCommand {
  tileIndex: number;
  color: TileColor;
  /** TRUE = valid step / apply color; FALSE = reject (e.g. wrong tile) */
  valid: boolean;
  sync?: boolean;
  syncId?: string;
  brightness?: number;
}

/** Server → gateway: full floor sync (all tiles at once) */
export interface MqttGatewaySyncPush {
  gatewayId: string;
  syncId: string;
  tiles: Array<{ tileIndex: number; color: TileColor; valid?: boolean }>;
}

export interface MqttGatewayRegisterAck {
  gatewayId: string;
  status: 'ok';
  syncId: string;
  message: string;
}
