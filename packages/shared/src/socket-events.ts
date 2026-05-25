import type {
  AdminDashboardStats,
  AntiCheatEvent,
  GameSession,
  LeaderboardEntry,
  LogEntry,
  PlayerState,
  RegisteredTile,
  SystemHealth,
  SystemMessage,
  TileInventoryResponse,
  TileState,
} from './types';

/** Client → Server Socket.IO events */
export interface ClientToServerEvents {
  'session:create': (data: { playerName: string }, ack?: (res: SessionCreateResponse) => void) => void;
  'session:join': (data: { sessionId: string; role?: 'player' | 'spectator' }, ack?: (res: SessionJoinResponse) => void) => void;
  'game:start': (data: { sessionId: string }, ack?: (res: GameActionResponse) => void) => void;
  'game:pause': (data: { sessionId: string }, ack?: (res: GameActionResponse) => void) => void;
  'game:resume': (data: { sessionId: string }, ack?: (res: GameActionResponse) => void) => void;
  'game:stop': (data: { sessionId: string }, ack?: (res: GameActionResponse) => void) => void;
  'tile:step': (data: { sessionId: string; tileId: string; timestamp?: number }, ack?: (res: TileStepResponse) => void) => void;
  'admin:authenticate': (data: { token: string }, ack?: (res: AdminAuthResponse) => void) => void;
  'admin:control': (data: AdminControlPayload, ack?: (res: GameActionResponse) => void) => void;
  'leaderboard:fetch': (data: LeaderboardQuery, ack?: (res: LeaderboardResponse) => void) => void;
  'ping:latency': (timestamp: number, ack?: (serverTime: number) => void) => void;
  'iot:request_inventory': (ack?: (res: TileInventoryAckResponse) => void) => void;
}

/** Server → Client Socket.IO events */
export interface ServerToClientEvents {
  'session:state': (session: GameSession) => void;
  'session:player': (player: PlayerState) => void;
  'tiles:update': (tiles: TileState[]) => void;
  'game:countdown': (seconds: number) => void;
  'game:level_transition': (data: { from: number; to: number }) => void;
  'game:over': (data: GameOverPayload) => void;
  'connection:status': (status: ConnectionStatusPayload) => void;
  'system:health': (health: SystemHealth) => void;
  'admin:stats': (stats: AdminDashboardStats) => void;
  'anti-cheat:alert': (event: AntiCheatEvent) => void;
  'log:entry': (entry: LogEntry) => void;
  'sound:play': (sound: SoundEffect) => void;
  'system:message': (message: SystemMessage) => void;
  'iot:inventory': (data: TileInventoryResponse & { registeredCount: number }) => void;
}

export interface TileInventoryAckResponse {
  success: boolean;
  error?: string;
}

export type SoundEffect =
  | 'correct'
  | 'wrong'
  | 'heart'
  | 'level_up'
  | 'game_over'
  | 'countdown'
  | 'transition';

export interface SessionCreateResponse {
  success: boolean;
  session?: GameSession;
  error?: string;
}

export interface SessionJoinResponse {
  success: boolean;
  session?: GameSession;
  error?: string;
}

export interface GameActionResponse {
  success: boolean;
  session?: GameSession;
  error?: string;
}

export interface TileStepResponse {
  success: boolean;
  rejected?: boolean;
  reason?: string;
  session?: GameSession;
}

export interface AdminAuthResponse {
  success: boolean;
  token?: string;
  error?: string;
}

export interface AdminControlPayload {
  action: 'start' | 'pause' | 'resume' | 'stop' | 'restart' | 'set_level';
  sessionId: string;
  level?: number;
}

export interface LeaderboardQuery {
  period: 'daily' | 'all_time' | 'multiplayer';
  search?: string;
  limit?: number;
}

export interface LeaderboardResponse {
  success: boolean;
  entries: LeaderboardEntry[];
  error?: string;
}

export interface GameOverPayload {
  sessionId: string;
  playerName: string;
  finalScore: number;
  level: number;
  mistakes: number;
  durationMs: number;
  victory: boolean;
}

export interface ConnectionStatusPayload {
  websocket: 'connected' | 'disconnected' | 'reconnecting';
  mqtt: 'connected' | 'disconnected' | 'reconnecting' | 'offline';
  backend: 'online' | 'offline';
}
