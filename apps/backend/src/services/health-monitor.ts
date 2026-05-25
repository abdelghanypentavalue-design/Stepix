import type { ConnectionStatus, SystemHealth } from '@shutter-studio/shared';
import type { MqttService } from '../mqtt/mqtt-service';
import type { DatabaseService } from '../db/supabase';
import type { TileRegistry } from '../iot/tile-registry';
import type { SessionManager } from './session-manager';

export class HealthMonitor {
  private startTime = Date.now();
  private latencySamples: number[] = [];
  private backendStatus: ConnectionStatus = 'connected';
  private mqttStatus: ConnectionStatus = 'disconnected';
  private dbStatus: ConnectionStatus = 'disconnected';

  constructor(
    private mqtt: MqttService,
    private db: DatabaseService,
    private tileRegistry: TileRegistry,
    private sessionManager: SessionManager
  ) {}

  setMqttStatus(status: ConnectionStatus): void {
    this.mqttStatus = status;
  }

  setDbStatus(status: ConnectionStatus): void {
    this.dbStatus = status;
  }

  recordLatency(ms: number): void {
    this.latencySamples.push(ms);
    if (this.latencySamples.length > 100) this.latencySamples.shift();
  }

  getHealth(): SystemHealth {
    const avgLatency =
      this.latencySamples.length > 0
        ? Math.round(this.latencySamples.reduce((a, b) => a + b, 0) / this.latencySamples.length)
        : 0;

    return {
      backend: this.backendStatus,
      mqtt: this.mqttStatus,
      database: this.dbStatus,
      activeSessions: this.sessionManager.getActiveSessionCount(),
      registeredTiles: this.tileRegistry.getAll().length,
      connectedTiles: this.tileRegistry.getConnectedCount(),
      avgLatencyMs: avgLatency,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
    };
  }

  getMqttMessageRate(): number {
    return this.mqtt.getMessageRate();
  }
}
