import { getLevelConfig } from '@shutter-studio/shared';
import type { DifficultyLevel, TilePosition, TileState } from '@shutter-studio/shared';

type MoveStrategy = 'jump' | 'row_switch' | 'col_switch' | 'diagonal' | 'fake_pattern' | 'random';

interface MovementContext {
  gridRows: number;
  gridCols: number;
  level: DifficultyLevel;
  history: TilePosition[];
  recentTargets: string[];
  rng: () => number;
}

/**
 * Competitive stress randomization engine.
 * Prevents memorization via weighted strategies, history avoidance, and fake patterns.
 */
export class MovementEngine {
  private history: TilePosition[] = [];
  private recentTargets: string[] = [];
  private readonly maxHistory = 24;

  constructor(
    private gridRows: number,
    private gridCols: number
  ) {}

  reset(): void {
    this.history = [];
    this.recentTargets = [];
  }

  pickNextTarget(level: DifficultyLevel, tiles: TileState[]): TileState | null {
    const activeTiles = tiles.filter((t) => t.active);
    if (activeTiles.length === 0) return null;

    const ctx: MovementContext = {
      gridRows: this.gridRows,
      gridCols: this.gridCols,
      level,
      history: this.history,
      recentTargets: this.recentTargets,
      rng: Math.random,
    };

    const cfg = getLevelConfig(level);
    const strategy = this.selectStrategy(ctx, cfg.fakePatternChance);
    let candidate: TilePosition;

    if (strategy === 'fake_pattern' && this.history.length >= 3) {
      candidate = this.fakePatternMove(ctx);
    } else {
      const last = this.history[this.history.length - 1];
      candidate = last
        ? this.applyStrategy(strategy, last, ctx)
        : this.randomPosition(ctx);
    }

    candidate = this.avoidRepetition(candidate, ctx);
    const tile = activeTiles.find((t) => t.row === candidate.row && t.col === candidate.col)
      ?? this.nearestTile(candidate, activeTiles);

    if (!tile) return activeTiles[Math.floor(ctx.rng() * activeTiles.length)];

    this.recordMove({ row: tile.row, col: tile.col }, tile.id);
    return tile;
  }

  /** Spawn decoy tiles (red/blue) around target for stress */
  pickDecoys(
    target: TileState,
    tiles: TileState[],
    level: DifficultyLevel
  ): Map<string, 'red' | 'blue'> {
    const decoys = new Map<string, 'red' | 'blue'>();
    const cfg = getLevelConfig(level);
    const count = Math.min(Math.floor(cfg.stressMultiplier * 2), 4);

    const neighbors = this.getNeighbors(target, tiles);
    const shuffled = neighbors.sort(() => Math.random() - 0.5).slice(0, count);

    for (const t of shuffled) {
      if (t.id === target.id) continue;
      decoys.set(t.id, Math.random() < 0.85 ? 'red' : 'blue');
    }
    return decoys;
  }

  private selectStrategy(ctx: MovementContext, fakeChance: number): MoveStrategy {
    const r = ctx.rng();
    const cfg = getLevelConfig(ctx.level);

    if (r < fakeChance) return 'fake_pattern';

    const total =
      cfg.jumpWeight + cfg.rowSwitchWeight + cfg.colSwitchWeight + cfg.diagonalWeight + 0.15;
    let acc = 0;

    acc += cfg.jumpWeight / total;
    if (r < acc) return 'jump';

    acc += cfg.rowSwitchWeight / total;
    if (r < acc) return 'row_switch';

    acc += cfg.colSwitchWeight / total;
    if (r < acc) return 'col_switch';

    acc += cfg.diagonalWeight / total;
    if (r < acc) return 'diagonal';

    return 'random';
  }

  private applyStrategy(
    strategy: MoveStrategy,
    last: TilePosition,
    ctx: MovementContext
  ): TilePosition {
    const { gridRows, gridCols, rng } = ctx;

    switch (strategy) {
      case 'jump': {
        const jumpRows = Math.floor(rng() * 3) + 2;
        const jumpCols = Math.floor(rng() * 3) + 2;
        const dir = rng() > 0.5 ? 1 : -1;
        return this.clamp(
          last.row + jumpRows * dir * (rng() > 0.5 ? 1 : 0),
          last.col + jumpCols * dir * (rng() > 0.5 ? 1 : 0),
          gridRows,
          gridCols
        );
      }
      case 'row_switch': {
        let row = Math.floor(rng() * gridRows);
        while (row === last.row && gridRows > 1) row = Math.floor(rng() * gridRows);
        return { row, col: last.col };
      }
      case 'col_switch': {
        let col = Math.floor(rng() * gridCols);
        while (col === last.col && gridCols > 1) col = Math.floor(rng() * gridCols);
        return { row: last.row, col };
      }
      case 'diagonal': {
        const dr = rng() > 0.5 ? 1 : -1;
        const dc = rng() > 0.5 ? 1 : -1;
        const steps = Math.floor(rng() * 2) + 1;
        return this.clamp(last.row + dr * steps, last.col + dc * steps, gridRows, gridCols);
      }
      default:
        return this.randomPosition(ctx);
    }
  }

  private fakePatternMove(ctx: MovementContext): TilePosition {
    const slice = ctx.history.slice(-3);
    const mirrored = slice[slice.length - 1];
    if (!mirrored) return this.randomPosition(ctx);
    return this.clamp(
      mirrored.row + (Math.random() > 0.5 ? 1 : -1),
      mirrored.col,
      ctx.gridRows,
      ctx.gridCols
    );
  }

  private avoidRepetition(pos: TilePosition, ctx: MovementContext): TilePosition {
    const key = `${pos.row}:${pos.col}`;
    if (!ctx.recentTargets.includes(key)) return pos;

    for (let i = 0; i < 12; i++) {
      const alt = this.randomPosition(ctx);
      const altKey = `${alt.row}:${alt.col}`;
      if (!ctx.recentTargets.includes(altKey)) return alt;
    }
    return pos;
  }

  private randomPosition(ctx: MovementContext): TilePosition {
    return {
      row: Math.floor(ctx.rng() * ctx.gridRows),
      col: Math.floor(ctx.rng() * ctx.gridCols),
    };
  }

  private clamp(row: number, col: number, maxR: number, maxC: number): TilePosition {
    return {
      row: Math.max(0, Math.min(maxR - 1, row)),
      col: Math.max(0, Math.min(maxC - 1, col)),
    };
  }

  private nearestTile(pos: TilePosition, tiles: TileState[]): TileState | undefined {
    return tiles.reduce<TileState | undefined>((best, t) => {
      const d = Math.abs(t.row - pos.row) + Math.abs(t.col - pos.col);
      const bestD = best ? Math.abs(best.row - pos.row) + Math.abs(best.col - pos.col) : Infinity;
      return d < bestD ? t : best;
    }, undefined);
  }

  private getNeighbors(target: TileState, tiles: TileState[]): TileState[] {
    return tiles.filter(
      (t) =>
        t.id !== target.id &&
        Math.abs(t.row - target.row) <= 1 &&
        Math.abs(t.col - target.col) <= 1
    );
  }

  private recordMove(pos: TilePosition, tileId: string): void {
    this.history.push(pos);
    if (this.history.length > this.maxHistory) this.history.shift();

    const key = `${pos.row}:${pos.col}`;
    this.recentTargets.push(key);
    if (this.recentTargets.length > 8) this.recentTargets.shift();
  }
}
