import {
  COUNTDOWN_SECONDS,
  createInitialPlayerStats,
  getLevelConfig,
  isPlayableStatus,
  resolveTileStep,
} from '@shutter-studio/shared';
import type {
  DifficultyLevel,
  GameSession,
  GameStatus,
  TileColor,
  TileState,
} from '@shutter-studio/shared';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { logger } from '../utils/logger';
import { AntiCheatService } from './anti-cheat';
import { MovementEngine } from './movement-engine';

export type GameEngineEvents = {
  onSessionUpdate: (session: GameSession) => void;
  onTilesUpdate: (sessionId: string, tiles: TileState[]) => void;
  onCountdown: (sessionId: string, seconds: number) => void;
  onLevelTransition: (sessionId: string, from: number, to: number) => void;
  onGameOver: (session: GameSession, victory: boolean) => void;
  onSound: (sessionId: string, sound: string) => void;
  onAntiCheat: (event: import('@shutter-studio/shared').AntiCheatEvent) => void;
};

export class GameEngine {
  private sessions = new Map<string, GameSession>();
  private movementEngines = new Map<string, MovementEngine>();
  private spawnTimers = new Map<string, NodeJS.Timeout>();
  private elapsedTimers = new Map<string, NodeJS.Timeout>();
  private antiCheat = new AntiCheatService();

  constructor(private events: GameEngineEvents) {}

  setEvents(events: GameEngineEvents): void {
    this.events = events;
  }

  createSession(playerName: string): GameSession {
    const id = uuidv4();
    const tiles = this.buildInitialGrid();
    const session: GameSession = {
      id,
      playerId: uuidv4(),
      playerName: playerName.trim() || 'Player',
      status: 'idle',
      score: 0,
      level: 1,
      mistakes: 0,
      hearts: 0,
      tiles,
      gridRows: config.game.gridRows,
      gridCols: config.game.gridCols,
      targetTileId: null,
      startedAt: null,
      pausedAt: null,
      elapsedMs: 0,
      levelScore: 0,
    };

    this.sessions.set(id, session);
    this.movementEngines.set(id, new MovementEngine(config.game.gridRows, config.game.gridCols));
    this.emitSession(session);
    return session;
  }

  getSession(sessionId: string): GameSession | undefined {
    return this.sessions.get(sessionId);
  }

  getAllSessions(): GameSession[] {
    return Array.from(this.sessions.values());
  }

  async startGame(sessionId: string): Promise<GameSession | null> {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    session.status = 'countdown';
    this.emitSession(session);

    for (let i = COUNTDOWN_SECONDS; i >= 1; i--) {
      this.events.onCountdown(sessionId, i);
      this.events.onSound(sessionId, 'countdown');
      await this.delay(1000);
      if (this.sessions.get(sessionId)?.status !== 'countdown') return this.sessions.get(sessionId) ?? null;
    }

    const stats = createInitialPlayerStats();
    Object.assign(session, stats, {
      status: 'playing' as GameStatus,
      startedAt: Date.now(),
      pausedAt: null,
      elapsedMs: 0,
      tiles: this.resetTilesWhite(session.tiles),
    });

    this.movementEngines.get(sessionId)?.reset();
    this.antiCheat.clearSession(sessionId);
    this.startElapsedTimer(sessionId);
    this.spawnNextTarget(sessionId);
    this.emitSession(session);
    return session;
  }

  pauseGame(sessionId: string): GameSession | null {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== 'playing') return null;

    session.status = 'paused';
    session.pausedAt = Date.now();
    this.clearSpawnTimer(sessionId);
    this.clearElapsedTimer(sessionId);
    this.emitSession(session);
    return session;
  }

  resumeGame(sessionId: string): GameSession | null {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== 'paused') return null;

    session.status = 'playing';
    session.pausedAt = null;
    this.startElapsedTimer(sessionId);
    this.spawnNextTarget(sessionId);
    this.emitSession(session);
    return session;
  }

  stopGame(sessionId: string): GameSession | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    this.endSession(session, false);
    return session;
  }

  handleTileStep(
    sessionId: string,
    tileId: string,
    clientTimestamp?: number
  ): { session: GameSession | null; rejected: boolean; reason?: string } {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== 'playing') {
      return { session: session ?? null, rejected: true, reason: 'Game not active' };
    }

    const timestamp = clientTimestamp ?? Date.now();
    const validation = this.antiCheat.validateStep(
      sessionId,
      session.playerId,
      tileId,
      session.targetTileId,
      session.tiles,
      timestamp
    );

    if (!validation.allowed) {
      if (validation.event) this.events.onAntiCheat(validation.event);
      return { session, rejected: true, reason: validation.event?.details };
    }

    const tile = session.tiles.find((t) => t.id === tileId);
    if (!tile || tile.color === 'white') {
      return { session, rejected: true, reason: 'Invalid tile' };
    }

    const result = resolveTileStep(tile.color, {
      score: session.score,
      level: session.level,
      mistakes: session.mistakes,
      hearts: session.hearts,
      levelScore: session.levelScore,
      maxMistakes: 3,
    });

    session.score = result.score;
    session.levelScore = result.levelScore;
    session.mistakes = result.mistakes;
    session.hearts = result.hearts;
    session.level = result.level;

    if (tile.color === 'green') this.events.onSound(sessionId, 'correct');
    else if (tile.color === 'red') this.events.onSound(sessionId, 'wrong');
    else if (tile.color === 'blue') this.events.onSound(sessionId, 'heart');

    if (result.gameOver) {
      this.endSession(session, false);
      return { session, rejected: false };
    }

    if (result.levelUp) {
      this.handleLevelUp(session);
      return { session, rejected: false };
    }

    this.clearSpawnTimer(sessionId);
    this.spawnNextTarget(sessionId);
    this.emitSession(session);
    this.events.onTilesUpdate(sessionId, session.tiles);

    return { session, rejected: false };
  }

  adminSetLevel(sessionId: string, level: DifficultyLevel): GameSession | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    session.level = level;
    session.levelScore = 0;
    this.emitSession(session);
    return session;
  }

  destroySession(sessionId: string): void {
    this.clearSpawnTimer(sessionId);
    this.clearElapsedTimer(sessionId);
    this.antiCheat.clearSession(sessionId);
    this.movementEngines.delete(sessionId);
    this.sessions.delete(sessionId);
  }

  private handleLevelUp(session: GameSession): void {
    const from = session.level;
    session.status = 'level_transition';
    session.levelScore = 0;
    this.clearSpawnTimer(session.id);
    this.events.onLevelTransition(session.id, from, session.level);
    this.events.onSound(session.id, 'level_up');

    session.tiles = this.resetTilesWhite(session.tiles);
    this.events.onTilesUpdate(session.id, session.tiles);
    this.emitSession(session);

    setTimeout(() => {
      if (this.sessions.get(session.id)?.status === 'level_transition') {
        session.status = 'playing';
        this.spawnNextTarget(session.id);
        this.emitSession(session);
      }
    }, 2500);
  }

  private spawnNextTarget(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || !isPlayableStatus(session.status)) return;

    const engine = this.movementEngines.get(sessionId);
    if (!engine) return;

    session.tiles = this.resetTilesWhite(session.tiles);
    const target = engine.pickNextTarget(session.level, session.tiles);

    if (!target) return;

    session.targetTileId = target.id;
    session.tiles = session.tiles.map((t) => {
      if (t.id === target.id) return { ...t, color: 'green' as TileColor, isTarget: true };
      return { ...t, color: 'white' as TileColor, isTarget: false };
    });

    const decoys = engine.pickDecoys(target, session.tiles, session.level);
    session.tiles = session.tiles.map((t) => {
      const decoyColor = decoys.get(t.id);
      if (decoyColor) return { ...t, color: decoyColor, isTarget: false };
      return t;
    });

    this.events.onTilesUpdate(sessionId, session.tiles);
    this.emitSession(session);

    const cfg = getLevelConfig(session.level);
    const timer = setTimeout(() => {
      if (this.sessions.get(sessionId)?.status === 'playing') {
        const s = this.sessions.get(sessionId)!;
        s.mistakes += 1;
        if (s.mistakes >= 3) {
          if (s.hearts > 0) {
            s.hearts -= 1;
            s.mistakes = 0;
          } else {
            this.endSession(s, false);
            return;
          }
        }
        this.events.onSound(sessionId, 'wrong');
        this.spawnNextTarget(sessionId);
        this.emitSession(s);
      }
    }, cfg.spawnIntervalMs);

    this.spawnTimers.set(sessionId, timer);
  }

  private endSession(session: GameSession, victory: boolean): void {
    session.status = victory ? 'victory' : 'game_over';
    this.clearSpawnTimer(session.id);
    this.clearElapsedTimer(session.id);
    session.tiles = this.resetTilesWhite(session.tiles);
    this.events.onSound(session.id, victory ? 'level_up' : 'game_over');
    this.events.onGameOver(session, victory);
    this.emitSession(session);
  }

  private buildInitialGrid(): TileState[] {
    const tiles: TileState[] = [];
    for (let r = 0; r < config.game.gridRows; r++) {
      for (let c = 0; c < config.game.gridCols; c++) {
        tiles.push({
          id: `tile-${r}-${c}`,
          row: r,
          col: c,
          color: 'white',
          active: true,
          isTarget: false,
          lastUpdated: Date.now(),
        });
      }
    }
    return tiles;
  }

  private resetTilesWhite(tiles: TileState[]): TileState[] {
    return tiles.map((t) => ({
      ...t,
      color: 'white' as TileColor,
      isTarget: false,
      lastUpdated: Date.now(),
    }));
  }

  private startElapsedTimer(sessionId: string): void {
    this.clearElapsedTimer(sessionId);
    const timer = setInterval(() => {
      const session = this.sessions.get(sessionId);
      if (session && session.status === 'playing' && session.startedAt) {
        session.elapsedMs = Date.now() - session.startedAt;
        this.emitSession(session);
      }
    }, 100);
    this.elapsedTimers.set(sessionId, timer);
  }

  private clearSpawnTimer(sessionId: string): void {
    const t = this.spawnTimers.get(sessionId);
    if (t) clearTimeout(t);
    this.spawnTimers.delete(sessionId);
  }

  private clearElapsedTimer(sessionId: string): void {
    const t = this.elapsedTimers.get(sessionId);
    if (t) clearInterval(t);
    this.elapsedTimers.delete(sessionId);
  }

  private emitSession(session: GameSession): void {
    this.events.onSessionUpdate({ ...session, tiles: [...session.tiles] });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }
}
