import { v4 as uuidv4 } from 'uuid';
import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SystemMessage,
  SystemMessageCode,
  SystemMessageLevel,
} from '@shutter-studio/shared';

const MESSAGES: Record<
  SystemMessageCode,
  { message: string; messageAr?: string; level: SystemMessageLevel }
> = {
  WEBSOCKET_CONNECTED: {
    message: 'WebSocket connected to game server',
    messageAr: 'تم الاتصال بخادم اللعبة عبر WebSocket',
    level: 'info',
  },
  MQTT_CONNECTING: {
    message: 'Connecting to MQTT broker…',
    messageAr: 'جاري الاتصال بوسيط MQTT…',
    level: 'info',
  },
  MQTT_CONNECTED: {
    message: 'MQTT broker connected — IoT channel ready',
    messageAr: 'تم الاتصال بوسيط MQTT — قناة IoT جاهزة',
    level: 'success',
  },
  MQTT_OFFLINE: {
    message: 'MQTT offline — web-only mode (no physical tiles)',
    level: 'warning',
  },
  MQTT_DISCONNECTED: {
    message: 'MQTT disconnected from broker',
    messageAr: 'انقطع الاتصال بوسيط MQTT',
    level: 'warning',
  },
  HARDWARE_LINKED: {
    message: 'Software ↔ Hardware bridge active — tiles online',
    messageAr: 'الجسر بين البرنامج والأجهزة نشط — البلاطات متصلة',
    level: 'success',
  },
  TILE_INVENTORY_REQUEST: {
    message: 'Requesting tile count from IoT gateway…',
    messageAr: 'جاري سؤال بوابة IoT عن عدد البلاطات…',
    level: 'info',
  },
  TILE_INVENTORY_RECEIVED: {
    message: 'Tile inventory received from IoT',
    messageAr: 'تم استلام جرد البلاطات من IoT',
    level: 'success',
  },
  TILE_INVENTORY_TIMEOUT: {
    message: 'IoT tile inventory timeout — no gateway response',
    messageAr: 'انتهت مهلة جرد البلاطات — لا رد من بوابة IoT',
    level: 'warning',
  },
};

export class SystemMessenger {
  constructor(private io: Server<ClientToServerEvents, ServerToClientEvents>) {}

  emit(
    code: SystemMessageCode,
    overrides?: Partial<Pick<SystemMessage, 'message' | 'messageAr' | 'level' | 'metadata'>>
  ): void {
    this.io.emit('system:message', this.buildPayload(code, overrides));
  }

  emitToSocket(
    socketId: string,
    code: SystemMessageCode,
    overrides?: Partial<Pick<SystemMessage, 'message' | 'messageAr' | 'level' | 'metadata'>>
  ): void {
    this.io.to(socketId).emit('system:message', this.buildPayload(code, overrides));
  }

  private buildPayload(
    code: SystemMessageCode,
    overrides?: Partial<Pick<SystemMessage, 'message' | 'messageAr' | 'level' | 'metadata'>>
  ): SystemMessage {
    const preset = MESSAGES[code];
    const messageAr =
      overrides?.messageAr !== undefined ? overrides.messageAr : preset.messageAr;

    return {
      id: uuidv4(),
      code,
      level: overrides?.level ?? preset.level,
      message: overrides?.message ?? preset.message,
      timestamp: Date.now(),
      metadata: overrides?.metadata,
      ...(messageAr ? { messageAr } : {}),
    };
  }
}
