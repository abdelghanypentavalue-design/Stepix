/** Tile color states controlled exclusively by the backend master controller */
export type TileColor = 'white' | 'green' | 'red' | 'blue';

export type GameStatus = 'idle' | 'countdown' | 'playing' | 'paused' | 'level_transition' | 'game_over' | 'victory';

export type DifficultyLevel = 1 | 2 | 3;

export type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting' | 'offline';

export type HardwareProtocol = 'wifi' | 'ethernet' | 'rs485' | 'can' | 'unknown';

export type LedType = 'rgb' | 'addressable';

export type UserRole = 'player' | 'spectator' | 'operator' | 'admin';

export interface TilePosition {
  row: number;
  col: number;
}

export interface TileState {
  id: string;
  row: number;
  col: number;
  color: TileColor;
  active: boolean;
  isTarget: boolean;
  lastUpdated: number;
}

export interface RegisteredTile {
  id: string;
  hardwareId: string;
  row: number;
  col: number;
  protocol: HardwareProtocol;
  ledType: LedType;
  firmwareVersion?: string;
  lastHeartbeat: number;
  connectionStatus: ConnectionStatus;
  registeredAt: number;
}

export interface PlayerState {
  id: string;
  name: string;
  score: number;
  level: DifficultyLevel;
  mistakes: number;
  hearts: number;
  maxMistakes: number;
  status: GameStatus;
  elapsedMs: number;
  sessionId: string;
}

export interface GameSession {
  id: string;
  playerId: string;
  playerName: string;
  status: GameStatus;
  score: number;
  level: DifficultyLevel;
  mistakes: number;
  hearts: number;
  tiles: TileState[];
  gridRows: number;
  gridCols: number;
  targetTileId: string | null;
  startedAt: number | null;
  pausedAt: number | null;
  elapsedMs: number;
  levelScore: number;
}

export interface MovementEvent {
  tileId: string;
  row: number;
  col: number;
  timestamp: number;
  sessionId: string;
  playerId: string;
}

export interface AntiCheatEvent {
  type: AntiCheatViolationType;
  sessionId: string;
  playerId: string;
  tileId?: string;
  details: string;
  timestamp: number;
}

export type AntiCheatViolationType =
  | 'impossible_speed'
  | 'sensor_spam'
  | 'duplicate_signal'
  | 'invalid_sequence'
  | 'fake_trigger'
  | 'exploit_pattern';

export interface ScoreRecord {
  id: string;
  playerName: string;
  score: number;
  level: DifficultyLevel;
  durationMs: number;
  mistakes: number;
  heartsCollected: number;
  sessionId: string;
  createdAt: string;
  isMultiplayer: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  playerName: string;
  score: number;
  level: DifficultyLevel;
  createdAt: string;
}

export interface SystemHealth {
  backend: ConnectionStatus;
  mqtt: ConnectionStatus;
  database: ConnectionStatus;
  activeSessions: number;
  registeredTiles: number;
  connectedTiles: number;
  avgLatencyMs: number;
  uptime: number;
}

export interface MqttTilePayload {
  tileId: string;
  hardwareId: string;
  row: number;
  col: number;
  triggered: boolean;
  timestamp: number;
  protocol?: HardwareProtocol;
}

export interface MqttTileCommand {
  tileId: string;
  color: TileColor;
  brightness?: number;
  animation?: string;
  durationMs?: number;
}

export interface AdminDashboardStats {
  health: SystemHealth;
  activePlayers: PlayerState[];
  tiles: RegisteredTile[];
  recentLogs: LogEntry[];
  mqttMessageRate: number;
}

export interface LogEntry {
  id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  source: string;
  message: string;
  metadata?: Record<string, unknown>;
  timestamp: number;
}

export type SystemMessageLevel = 'info' | 'success' | 'warning' | 'error';

export type SystemMessageCode =
  | 'WEBSOCKET_CONNECTED'
  | 'MQTT_CONNECTING'
  | 'MQTT_CONNECTED'
  | 'MQTT_OFFLINE'
  | 'MQTT_DISCONNECTED'
  | 'HARDWARE_LINKED'
  | 'TILE_INVENTORY_REQUEST'
  | 'TILE_INVENTORY_RECEIVED'
  | 'TILE_INVENTORY_TIMEOUT';

/** Real-time system display message (WebSocket → UI) */
export interface SystemMessage {
  id: string;
  level: SystemMessageLevel;
  code: SystemMessageCode;
  message: string;
  messageAr?: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

/** MQTT: server asks IoT gateway how many tiles (بلاطات) are connected */
export interface TileInventoryRequest {
  requestId: string;
  action: 'count_tiles';
  message: string;
  messageAr: string;
  timestamp: number;
}

/** MQTT: IoT gateway reports tile count and list */
export interface TileInventoryResponse {
  requestId: string;
  tileCount: number;
  tiles?: Array<{
    hardwareId: string;
    row: number;
    col: number;
    protocol?: HardwareProtocol;
    ledType?: LedType;
  }>;
  gatewayId?: string;
  message?: string;
  messageAr?: string;
  timestamp: number;
}
