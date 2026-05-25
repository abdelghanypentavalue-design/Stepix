import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DifficultyLevel, LeaderboardEntry } from '@shutter-studio/shared';
import { config } from '../config';
import { logger } from '../utils/logger';

export class DatabaseService {
  private client: SupabaseClient | null = null;

  initialize(): boolean {
    if (!config.supabase.url || !config.supabase.serviceKey) {
      logger.warn('Supabase not configured — running in memory-only mode');
      return false;
    }
    this.client = createClient(config.supabase.url, config.supabase.serviceKey);
    logger.info('Supabase client initialized');
    return true;
  }

  isConnected(): boolean {
    return this.client !== null;
  }

  /**
   * Verifies DB connectivity and permissions. This is used by health monitoring
   * so we don't show "connected" just because env vars exist.
   */
  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      // Lightweight request (no rows). Fails if auth/db is misconfigured.
      const { error } = await this.client.from('scores').select('id').limit(1);
      if (error) {
        logger.warn('Supabase ping failed', { error: error.message });
        return false;
      }
      return true;
    } catch (e) {
      logger.warn('Supabase ping exception', { error: (e as Error).message });
      return false;
    }
  }

  async saveScore(data: {
    playerName: string;
    score: number;
    level: DifficultyLevel;
    durationMs: number;
    mistakes: number;
    heartsCollected: number;
    sessionId: string;
    isMultiplayer?: boolean;
  }): Promise<void> {
    if (!this.client) return;
    const { error } = await this.client.from('scores').insert({
      player_name: data.playerName,
      score: data.score,
      level: data.level,
      duration_ms: data.durationMs,
      mistakes: data.mistakes,
      hearts_collected: data.heartsCollected,
      session_id: data.sessionId,
      is_multiplayer: data.isMultiplayer ?? false,
    });
    if (error) logger.error('Failed to save score', { error: error.message });
  }

  async getLeaderboard(
    period: 'daily' | 'all_time' | 'multiplayer',
    search?: string,
    limit = 50
  ): Promise<LeaderboardEntry[]> {
    if (!this.client) return this.getMockLeaderboard();

    let query = this.client
      .from('scores')
      .select('player_name, score, level, created_at')
      .order('score', { ascending: false })
      .limit(limit);

    if (period === 'daily') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      query = query.gte('created_at', today.toISOString());
    }
    if (period === 'multiplayer') {
      query = query.eq('is_multiplayer', true);
    }
    if (search) {
      query = query.ilike('player_name', `%${search}%`);
    }

    const { data, error } = await query;
    if (error) {
      logger.error('Leaderboard fetch failed', { error: error.message });
      return [];
    }

    return (data ?? []).map((row, i) => ({
      rank: i + 1,
      playerName: row.player_name,
      score: row.score,
      level: row.level as DifficultyLevel,
      createdAt: row.created_at,
    }));
  }

  async logAntiCheat(event: {
    sessionId: string;
    playerId: string;
    violationType: string;
    details: string;
    tileId?: string;
  }): Promise<void> {
    if (!this.client) return;
    await this.client.from('anti_cheat_events').insert({
      session_id: event.sessionId,
      player_id: event.playerId,
      violation_type: event.violationType,
      details: event.details,
      tile_id: event.tileId,
    });
  }

  async registerHardware(tile: {
    hardwareId: string;
    row: number;
    col: number;
    protocol: string;
    ledType: string;
    firmwareVersion?: string;
  }): Promise<void> {
    if (!this.client) return;
    await this.client.from('hardware_devices').upsert(
      {
        hardware_id: tile.hardwareId,
        grid_row: tile.row,
        grid_col: tile.col,
        protocol: tile.protocol,
        led_type: tile.ledType,
        firmware_version: tile.firmwareVersion,
        last_seen_at: new Date().toISOString(),
        status: 'connected',
      },
      { onConflict: 'hardware_id' }
    );
  }

  private getMockLeaderboard(): LeaderboardEntry[] {
    return [
      { rank: 1, playerName: 'ACE', score: 280, level: 3, createdAt: new Date().toISOString() },
      { rank: 2, playerName: 'NEON', score: 240, level: 3, createdAt: new Date().toISOString() },
      { rank: 3, playerName: 'PULSE', score: 200, level: 2, createdAt: new Date().toISOString() },
    ];
  }
}
