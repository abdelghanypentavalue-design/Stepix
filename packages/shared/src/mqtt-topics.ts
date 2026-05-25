/**
 * Professional MQTT topic hierarchy for Shutter Studio IoT layer.
 *
 * Pattern: shutter/{env}/{category}/{...}
 * Backend is master; tiles are I/O devices only.
 */

const PREFIX = 'shutter';

function getMqttEnv(): string {
  if (typeof process !== 'undefined' && process.env?.MQTT_ENV) {
    return process.env.MQTT_ENV;
  }
  return 'prod';
}

const ENV = getMqttEnv();

function base(...parts: string[]): string {
  return [PREFIX, ENV, ...parts].join('/');
}

/** IoT floor protocol — plain string on color topics; JSON on hits */
export type FloorColorMessage = 'green' | 'red' | 'white' | 'blue';

export interface FloorHitPayload {
  tile_id: number;
}

export function tileColorToFloorMessage(
  color: string,
  valid = true
): FloorColorMessage {
  if (!valid) return 'red';
  if (color === 'green') return 'green';
  if (color === 'red') return 'red';
  if (color === 'blue') return 'blue';
  return 'white';
}

export const MqttTopics = {
  /** IoT → Server: sensor / player stepped on tile */
  floorHits: () => 'floor/hits',
  /** Server → IoT: LED color (publish body: green | red | white | blue) */
  floorTileColor: (tileId: number) => `floor/tile/${tileId}/color`,
  // Tile lifecycle
  tileRegister: () => base('tiles', 'register'),
  tileRegisterAck: (hardwareId: string) => base('tiles', hardwareId, 'register', 'ack'),
  tileDiscovery: () => base('tiles', 'discovery'),
  /** Server → IoT: ask how many tiles (بلاطات) are connected */
  tileInventoryRequest: () => base('tiles', 'inventory', 'request'),
  /** IoT → Server: tile count response */
  tileInventoryResponse: () => base('tiles', 'inventory', 'response'),
  tileHeartbeat: (hardwareId: string) => base('tiles', hardwareId, 'heartbeat'),
  tileStatus: (hardwareId: string) => base('tiles', hardwareId, 'status'),
  tileState: (hardwareId: string) => base('tiles', hardwareId, 'state'),
  tileCommand: (hardwareId: string) => base('tiles', hardwareId, 'command'),
  tileError: (hardwareId: string) => base('tiles', hardwareId, 'error'),
  tileReconnect: (hardwareId: string) => base('tiles', hardwareId, 'reconnect'),

  // ESP gateway (shift-register controller, multiple tiles per device)
  gatewayRegister: (gatewayId: string) => base('gateway', gatewayId, 'register'),
  gatewayRegisterAck: (gatewayId: string) => base('gateway', gatewayId, 'register', 'ack'),
  gatewayTrigger: (gatewayId: string) => base('gateway', gatewayId, 'trigger'),
  gatewayStateReport: (gatewayId: string) => base('gateway', gatewayId, 'state', 'report'),
  gatewayCommand: (gatewayId: string) => base('gateway', gatewayId, 'command'),
  gatewaySyncPush: (gatewayId: string) => base('gateway', gatewayId, 'sync', 'push'),
  gatewaySyncRequest: (gatewayId: string) => base('gateway', gatewayId, 'sync', 'request'),

  // Player input from hardware (legacy per-tile)
  tileTrigger: (hardwareId: string) => base('tiles', hardwareId, 'trigger'),

  // Session-scoped game control
  sessionState: (sessionId: string) => base('sessions', sessionId, 'state'),
  sessionScore: (sessionId: string) => base('sessions', sessionId, 'score'),
  sessionMovement: (sessionId: string) => base('sessions', sessionId, 'movement'),

  // Broadcast to all tiles in a session
  sessionTiles: (sessionId: string) => base('sessions', sessionId, 'tiles'),

  // Multiplayer
  multiplayerLobby: () => base('multiplayer', 'lobby'),
  multiplayerSession: (sessionId: string) => base('multiplayer', sessionId),

  // Admin / operator
  adminControl: () => base('admin', 'control'),
  adminBroadcast: () => base('admin', 'broadcast'),

  // System
  systemHealth: () => base('system', 'health'),
  systemLogs: () => base('system', 'logs'),

  // Wildcard subscriptions for backend
  allTiles: () => base('tiles', '#'),
  allSessions: () => base('sessions', '#'),
  allTriggers: () => base('tiles', '+', 'trigger'),
  allHeartbeats: () => base('tiles', '+', 'heartbeat'),
} as const;

export const MqttTopicWildcards = {
  floorHits: 'floor/hits',
  tileTrigger: `${PREFIX}/${ENV}/tiles/+/trigger`,
  tileHeartbeat: `${PREFIX}/${ENV}/tiles/+/heartbeat`,
  tileRegister: `${PREFIX}/${ENV}/tiles/register`,
  tileInventoryResponse: `${PREFIX}/${ENV}/tiles/inventory/response`,
  gatewayRegister: `${PREFIX}/${ENV}/gateway/+/register`,
  gatewayTrigger: `${PREFIX}/${ENV}/gateway/+/trigger`,
  gatewayStateReport: `${PREFIX}/${ENV}/gateway/+/state/report`,
} as const;
