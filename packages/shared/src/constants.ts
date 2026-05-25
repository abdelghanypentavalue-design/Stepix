export const APP_NAME = 'Shutter Studio';

export const DEFAULT_GRID_ROWS = 6;
export const DEFAULT_GRID_COLS = 6;

export const MAX_MISTAKES = 3;
export const LEVEL_SCORE_CAP = 100;
export const CORRECT_MOVE_POINTS = 20;
export const HEARTS_START = 0;
export const MAX_DIFFICULTY_LEVEL = 3 as const;

export const TARGET_LATENCY_MS = 300;
export const COUNTDOWN_SECONDS = 3;

export const TILE_HEARTBEAT_INTERVAL_MS = 5000;
export const TILE_HEARTBEAT_TIMEOUT_MS = 15000;

/** Minimum ms between valid tile triggers per player */
export const MIN_STEP_INTERVAL_MS = 150;

/** Max tiles a player can "hit" per second before anti-cheat */
export const MAX_STEPS_PER_SECOND = 8;

/** Anti-cheat: impossible movement if two tiles < this ms apart on different tiles */
export const IMPOSSIBLE_MOVE_MS = 80;
