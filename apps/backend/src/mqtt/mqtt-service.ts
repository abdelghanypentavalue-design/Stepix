import {
  MqttTopics,
  MqttTopicWildcards,
  tileColorToFloorMessage,
  type FloorHitPayload,
} from '@shutter-studio/shared/mqtt';
import type {
  ConnectionStatus,
  MqttGatewayRegister,
  MqttGatewayTileCommand,
  MqttTileCommand,
  MqttTileStateReport,
  TileInventoryRequest,
  TileInventoryResponse,
} from '@shutter-studio/shared';
import mqtt, { type MqttClient } from 'mqtt';
import { config } from '../config';
import { logger } from '../utils/logger';

export type MqttEventHandlers = {
  onTrigger: (payload: MqttTilePayload) => void;
  onRegister: (payload: Record<string, unknown>) => void;
  onHeartbeat: (hardwareId: string) => void;
  onReconnect: (hardwareId: string) => void;
  onError: (hardwareId: string, error: string) => void;
  onConnectionChange: (status: ConnectionStatus) => void;
  onInventoryResponse: (payload: TileInventoryResponse) => void;
  onGatewayRegister: (payload: MqttGatewayRegister) => void;
  onGatewayTrigger: (payload: MqttGatewayTrigger) => void;
  onGatewayStateReport: (payload: MqttTileStateReport) => void;
};

/**
 * MQTT broker integration — master controller messaging layer.
 * Uses reconnectPeriod: 0 until connected; destroys client fully on failure
 * to prevent unhandled 'connack timeout' crashes when no broker is running.
 */
export class MqttService {
  private client: MqttClient | null = null;
  private status: ConnectionStatus = 'disconnected';
  private messageCount = 0;
  private messageRateTimer: NodeJS.Timeout | null = null;
  private recentMessageCount = 0;

  constructor(private handlers: MqttEventHandlers) {}

  async connect(): Promise<void> {
    if (config.mqtt.skip) {
      logger.info('MQTT disabled (SKIP_MQTT or non-production default)');
      this.setStatus('offline');
      return;
    }

    return new Promise((resolve, reject) => {
      let settled = false;

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      const options: mqtt.IClientOptions = {
        clientId: `${config.mqtt.clientId}-${Date.now()}`,
        reconnectPeriod: 0,
        keepalive: config.mqtt.keepalive,
        clean: true,
        connectTimeout: 5000,
      };

      if (config.mqtt.username) {
        options.username = config.mqtt.username;
        options.password = config.mqtt.password;
      }

      const client = mqtt.connect(config.mqtt.url, options);
      this.client = client;
      this.setStatus('reconnecting');

      const fail = (err: Error) => {
        clearTimeout(timeout);
        logger.error('MQTT error', { error: err.message });
        this.setStatus('offline');
        this.destroyClient();
        finish(() => reject(err));
      };

      const timeout = setTimeout(() => {
        fail(new Error('MQTT connection timeout'));
      }, 6000);

      client.on('connect', () => {
        clearTimeout(timeout);
        client.options.reconnectPeriod = config.mqtt.reconnectPeriod;
        logger.info('MQTT connected', { url: config.mqtt.url });
        this.setStatus('connected');
        this.subscribe();
        this.startMessageRateTracking();
        finish(resolve);
      });

      client.on('reconnect', () => {
        logger.info('MQTT reconnecting');
        this.setStatus('reconnecting');
      });

      client.on('close', () => {
        if (this.client === client) {
          logger.warn('MQTT connection closed');
          this.setStatus('disconnected');
        }
      });

      client.on('error', (err) => fail(err));

      client.on('message', (topic, buffer) => this.handleMessage(topic, buffer));
    });
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  isConnected(): boolean {
    return this.status === 'connected' && this.client?.connected === true;
  }

  getMessageRate(): number {
    return this.recentMessageCount;
  }

  async publishTileCommand(hardwareId: string, command: MqttTileCommand): Promise<void> {
    const tileId = this.tileIdFromHardwareId(hardwareId);
    if (tileId === null) return;
    const message = tileColorToFloorMessage(command.color, true);
    await this.publishFloorColor(tileId, message);
  }

  async publishRegisterAck(hardwareId: string, data: Record<string, unknown>): Promise<void> {
    await this.publish(MqttTopics.tileRegisterAck(hardwareId), data);
  }

  async publishSessionState(sessionId: string, state: Record<string, unknown>): Promise<void> {
    await this.publish(MqttTopics.sessionState(sessionId), state);
  }

  async publishSystemHealth(health: Record<string, unknown>): Promise<void> {
    await this.publish(MqttTopics.systemHealth(), health);
  }

  async publishTileInventoryRequest(payload: TileInventoryRequest): Promise<void> {
    await this.publish(MqttTopics.tileInventoryRequest(), payload);
  }

  async publishGatewayRegisterAck(
    gatewayId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    await this.publish(MqttTopics.gatewayRegisterAck(gatewayId), data);
  }

  async publishGatewayCommand(
    _gatewayId: string,
    command: MqttGatewayTileCommand
  ): Promise<void> {
    const message = tileColorToFloorMessage(command.color, command.valid);
    await this.publishFloorColor(command.tileIndex, message);
  }

  async publishGatewaySyncPush(
    _gatewayId: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    const tiles = payload.tiles as Array<{
      tileIndex: number;
      color: string;
      valid?: boolean;
    }> | undefined;
    if (!tiles?.length) return;
    for (const tile of tiles) {
      const message = tileColorToFloorMessage(tile.color, tile.valid ?? true);
      await this.publishFloorColor(tile.tileIndex, message);
    }
  }

  disconnect(): void {
    this.destroyClient();
    this.setStatus('offline');
  }

  /** Fully tear down client and swallow any late async errors (e.g. connack timeout). */
  private destroyClient(): void {
    if (this.messageRateTimer) {
      clearInterval(this.messageRateTimer);
      this.messageRateTimer = null;
    }

    const client = this.client;
    this.client = null;
    if (!client) return;

    client.removeAllListeners();
    client.on('error', () => {});
    client.options.reconnectPeriod = 0;

    try {
      client.end(true);
    } catch {
      /* ignore */
    }
  }

  private subscribe(): void {
    if (!this.client) return;
    const topics = [
      MqttTopicWildcards.floorHits,
      MqttTopicWildcards.tileHeartbeat,
      MqttTopicWildcards.tileRegister,
      MqttTopicWildcards.tileInventoryResponse,
      MqttTopicWildcards.gatewayRegister,
      MqttTopicWildcards.gatewayStateReport,
    ];
    topics.forEach((topic) => {
      this.client!.subscribe(topic, { qos: config.mqtt.qos }, (err) => {
        if (err) logger.error('MQTT subscribe failed', { topic, error: err.message });
        else logger.info('MQTT subscribed', { topic });
      });
    });
  }

  private handleMessage(topic: string, buffer: Buffer): void {
    this.messageCount++;
    this.recentMessageCount++;

    try {
      const parts = topic.split('/');
      const hardwareId = parts[parts.length - 2] ?? '';
      const gatewayId = parts[2] === 'gateway' ? parts[3] : '';

      if (topic === MqttTopics.floorHits()) {
        const hit = JSON.parse(buffer.toString()) as FloorHitPayload;
        const tileId = Number(hit.tile_id);
        if (Number.isNaN(tileId)) return;
        const defaultGateway = process.env.LEGACY_GATEWAY_ID ?? 'esp8266-floor-01';
        this.handlers.onGatewayTrigger({
          gatewayId: defaultGateway,
          tileIndex: tileId,
          occupied: true,
          triggered: true,
          timestamp: Date.now(),
        });
        return;
      }

      const payload = JSON.parse(buffer.toString()) as Record<string, unknown>;

      if (topic.includes('/gateway/') && topic.endsWith('/register')) {
        this.handlers.onGatewayRegister(payload as unknown as MqttGatewayRegister);
      } else if (topic.endsWith('/state/report')) {
        const report = payload as unknown as MqttTileStateReport;
        this.handlers.onGatewayStateReport({
          ...report,
          gatewayId: report.gatewayId || gatewayId,
        });
      } else if (topic.endsWith('/heartbeat')) {
        this.handlers.onHeartbeat(hardwareId || (payload.hardwareId as string));
      } else if (topic.endsWith('/register')) {
        this.handlers.onRegister(payload);
      } else if (topic.endsWith('/inventory/response')) {
        this.handlers.onInventoryResponse(payload as unknown as TileInventoryResponse);
      } else if (topic.endsWith('/reconnect')) {
        this.handlers.onReconnect(hardwareId);
      } else if (topic.endsWith('/error')) {
        this.handlers.onError(hardwareId, String(payload.message ?? 'Unknown error'));
      }
    } catch (err) {
      logger.error('MQTT message parse error', { topic, error: (err as Error).message });
    }
  }

  async publishFloorColor(tileId: number, message: string): Promise<void> {
    await this.publishRaw(MqttTopics.floorTileColor(tileId), message);
  }

  private tileIdFromHardwareId(hardwareId: string): number | null {
    const match = hardwareId.match(/tile-(\d+)$/);
    if (match) return Number(match[1]);
    const n = Number(hardwareId);
    return Number.isNaN(n) ? null : n;
  }

  private publish(topic: string, data: unknown): Promise<void> {
    return this.publishRaw(topic, JSON.stringify(data));
  }

  private publishRaw(topic: string, body: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.client?.connected) {
        resolve();
        return;
      }
      this.client.publish(topic, body, { qos: config.mqtt.qos }, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.handlers.onConnectionChange(status);
  }

  private startMessageRateTracking(): void {
    this.messageRateTimer = setInterval(() => {
      this.recentMessageCount = 0;
    }, 1000);
  }
}
