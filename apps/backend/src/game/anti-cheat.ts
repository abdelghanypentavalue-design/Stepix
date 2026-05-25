import {
  IMPOSSIBLE_MOVE_MS,
  MAX_STEPS_PER_SECOND,
  MIN_STEP_INTERVAL_MS,
} from '@shutter-studio/shared';
import type { AntiCheatEvent, AntiCheatViolationType, TileState } from '@shutter-studio/shared';

interface StepRecord {
  tileId: string;
  timestamp: number;
}

interface SessionCheatState {
  lastStep: StepRecord | null;
  recentSteps: StepRecord[];
  violationCounts: Map<AntiCheatViolationType, number>;
  blockedUntil: number;
}

/**
 * Server-side anti-cheat — all validation runs on the master controller.
 */
export class AntiCheatService {
  private sessions = new Map<string, SessionCheatState>();

  validateStep(
    sessionId: string,
    playerId: string,
    tileId: string,
    targetTileId: string | null,
    tiles: TileState[],
    timestamp: number
  ): { allowed: boolean; event?: AntiCheatEvent } {
    const state = this.getOrCreate(sessionId);
    const now = timestamp || Date.now();

    if (now < state.blockedUntil) {
      return this.deny(sessionId, playerId, 'sensor_spam', 'Player temporarily blocked', tileId, now);
    }

    if (state.lastStep) {
      const delta = now - state.lastStep.timestamp;
      if (delta < MIN_STEP_INTERVAL_MS) {
        return this.deny(sessionId, playerId, 'sensor_spam', `Step too fast: ${delta}ms`, tileId, now);
      }
      if (state.lastStep.tileId !== tileId && delta < IMPOSSIBLE_MOVE_MS) {
        return this.deny(
          sessionId,
          playerId,
          'impossible_speed',
          `Impossible move between tiles in ${delta}ms`,
          tileId,
          now
        );
      }
    }

    state.recentSteps = state.recentSteps.filter((s) => now - s.timestamp < 1000);
    state.recentSteps.push({ tileId, timestamp: now });
    if (state.recentSteps.length > MAX_STEPS_PER_SECOND) {
      state.blockedUntil = now + 2000;
      return this.deny(sessionId, playerId, 'sensor_spam', 'Exceeded max steps per second', tileId, now);
    }

    const tile = tiles.find((t) => t.id === tileId);
    if (!tile) {
      return this.deny(sessionId, playerId, 'fake_trigger', 'Unknown tile', tileId, now);
    }

    if (targetTileId && tileId !== targetTileId && tile.color !== 'red' && tile.color !== 'blue') {
      const dupes = state.recentSteps.filter((s) => s.tileId === tileId).length;
      if (dupes > 2) {
        return this.deny(sessionId, playerId, 'duplicate_signal', 'Duplicate tile signals', tileId, now);
      }
    }

    if (targetTileId && tileId === targetTileId) {
      const recentSame = state.recentSteps.filter((s) => s.tileId === tileId).length;
      if (recentSame > 1) {
        return this.deny(sessionId, playerId, 'exploit_pattern', 'Repeated target exploit', tileId, now);
      }
    }

    state.lastStep = { tileId, timestamp: now };
    return { allowed: true };
  }

  clearSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  private getOrCreate(sessionId: string): SessionCheatState {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        lastStep: null,
        recentSteps: [],
        violationCounts: new Map(),
        blockedUntil: 0,
      });
    }
    return this.sessions.get(sessionId)!;
  }

  private deny(
    sessionId: string,
    playerId: string,
    type: AntiCheatViolationType,
    details: string,
    tileId: string,
    timestamp: number
  ): { allowed: boolean; event: AntiCheatEvent } {
    const state = this.getOrCreate(sessionId);
    state.violationCounts.set(type, (state.violationCounts.get(type) ?? 0) + 1);

    return {
      allowed: false,
      event: {
        type,
        sessionId,
        playerId,
        tileId,
        details,
        timestamp,
      },
    };
  }
}
