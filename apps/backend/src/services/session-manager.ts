import type { GameSession } from '@shutter-studio/shared';
import type { GameEngine } from '../game/game-engine';

/**
 * Multi-session manager for concurrent players and future online expansion.
 */
export class SessionManager {
  private sessionRooms = new Map<string, Set<string>>();

  constructor(private gameEngine: GameEngine) {}

  create(playerName: string): GameSession {
    return this.gameEngine.createSession(playerName);
  }

  get(sessionId: string): GameSession | undefined {
    return this.gameEngine.getSession(sessionId);
  }

  joinRoom(sessionId: string, socketId: string, role: 'player' | 'spectator'): void {
    if (!this.sessionRooms.has(sessionId)) {
      this.sessionRooms.set(sessionId, new Set());
    }
    this.sessionRooms.get(sessionId)!.add(`${role}:${socketId}`);
  }

  leaveRoom(sessionId: string, socketId: string): void {
    const room = this.sessionRooms.get(sessionId);
    if (!room) return;
    for (const entry of room) {
      if (entry.endsWith(socketId)) room.delete(entry);
    }
    if (room.size === 0) this.sessionRooms.delete(sessionId);
  }

  getRoomSocketIds(sessionId: string): string[] {
    const room = this.sessionRooms.get(sessionId);
    if (!room) return [];
    return Array.from(room).map((e) => e.split(':')[1]);
  }

  getActiveSessionCount(): number {
    return this.gameEngine.getAllSessions().filter(
      (s) => s.status === 'playing' || s.status === 'paused' || s.status === 'countdown'
    ).length;
  }
}
