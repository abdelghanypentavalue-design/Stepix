import { v4 as uuidv4 } from 'uuid';
import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  HardwareProtocol,
  LedType,
  ServerToClientEvents,
  TileInventoryResponse,
} from '@shutter-studio/shared';
import type { MqttService } from '../mqtt/mqtt-service';
import type { SystemMessenger } from '../services/system-messenger';
import type { TileRegistry } from './tile-registry';
import { logger } from '../utils/logger';

const INVENTORY_TIMEOUT_MS = 12000;

/**
 * Asks IoT gateway (via MQTT) how many tiles (بلاطات) are connected.
 * Registers reported tiles and notifies UI via WebSocket.
 */
export class TileInventoryService {
  private pendingRequestId: string | null = null;
  private timeoutHandle: NodeJS.Timeout | null = null;

  constructor(
    private mqtt: MqttService,
    private tileRegistry: TileRegistry,
    private messenger: SystemMessenger,
    private io: Server<ClientToServerEvents, ServerToClientEvents>
  ) {}

  async requestInventory(): Promise<void> {
    if (!this.mqtt.isConnected()) {
      logger.debug('Skipping tile inventory — MQTT not connected');
      return;
    }

    const requestId = uuidv4();
    this.pendingRequestId = requestId;
    this.clearTimeout();

    this.messenger.emit('TILE_INVENTORY_REQUEST', {
      message: 'Asking IoT: how many tiles (بلاطات) are connected?',
      messageAr: 'سؤال IoT: كم عدد البلاطات المتصلة؟',
    });

    await this.mqtt.publishTileInventoryRequest({
      requestId,
      action: 'count_tiles',
      message: 'How many tiles are connected to the floor system?',
      messageAr: 'كم عدد البلاطات المتصلة بنظام الأرضية؟',
      timestamp: Date.now(),
    });

    this.timeoutHandle = setTimeout(() => {
      if (this.pendingRequestId === requestId) {
        this.pendingRequestId = null;
        const registered = this.tileRegistry.getAll().length;
        this.messenger.emit('TILE_INVENTORY_TIMEOUT', {
          metadata: { requestId, registeredTiles: registered },
        });
        this.broadcastInventory({
          requestId,
          tileCount: registered,
          timestamp: Date.now(),
          message: 'No IoT gateway response — using registered tiles',
          messageAr: 'لا رد من بوابة IoT — استخدام البلاطات المسجلة',
        }, registered);
      }
    }, INVENTORY_TIMEOUT_MS);
  }

  handleResponse(payload: TileInventoryResponse): void {
    if (this.pendingRequestId && payload.requestId !== this.pendingRequestId) {
      logger.debug('Ignoring inventory response for stale request', {
        expected: this.pendingRequestId,
        got: payload.requestId,
      });
    }

    this.clearTimeout();
    this.pendingRequestId = null;

    const tiles = payload.tiles ?? [];
    for (const t of tiles) {
      this.tileRegistry.register({
        hardwareId: t.hardwareId,
        row: t.row,
        col: t.col,
        protocol: (t.protocol as HardwareProtocol) ?? 'unknown',
        ledType: (t.ledType as LedType) ?? 'rgb',
      });
    }

    const count = payload.tileCount ?? tiles.length ?? this.tileRegistry.getConnectedCount();
    const registered = this.tileRegistry.getAll().length;

    this.messenger.emit('TILE_INVENTORY_RECEIVED', {
      message: `IoT reports ${count} tile(s) (بلاطات) connected`,
      messageAr: `أبلغت IoT عن ${count} بلاطة متصلة`,
      metadata: {
        tileCount: count,
        gatewayId: payload.gatewayId,
        registeredTiles: registered,
      },
    });

    if (count > 0 || registered > 0) {
      this.messenger.emit('HARDWARE_LINKED', {
        message: `Software ↔ Hardware linked — ${Math.max(count, registered)} tile(s) online`,
        messageAr: `البرنامج والأجهزة متصلان — ${Math.max(count, registered)} بلاطة نشطة`,
        metadata: { tileCount: count, registeredTiles: registered },
      });
    }

    this.broadcastInventory(payload, registered);
    logger.info('Tile inventory received', { tileCount: count, gatewayId: payload.gatewayId });
  }

  private broadcastInventory(payload: TileInventoryResponse, registeredCount: number): void {
    this.io.emit('iot:inventory', { ...payload, registeredCount });
  }

  private clearTimeout(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
  }
}
