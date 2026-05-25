import {
  CORRECT_MOVE_POINTS,
  HEARTS_START,
  LEVEL_SCORE_CAP,
  MAX_DIFFICULTY_LEVEL,
  MAX_MISTAKES,
} from './constants';
import type { DifficultyLevel, GameStatus, TileColor } from './types';

export interface LevelConfig {
  level: DifficultyLevel;
  spawnIntervalMs: number;
  fakePatternChance: number;
  diagonalWeight: number;
  jumpWeight: number;
  rowSwitchWeight: number;
  colSwitchWeight: number;
  stressMultiplier: number;
}

export const LEVEL_CONFIGS: Record<DifficultyLevel, LevelConfig> = {
  1: {
    level: 1,
    spawnIntervalMs: 2200,
    fakePatternChance: 0.1,
    diagonalWeight: 0.15,
    jumpWeight: 0.2,
    rowSwitchWeight: 0.25,
    colSwitchWeight: 0.25,
    stressMultiplier: 1,
  },
  2: {
    level: 2,
    spawnIntervalMs: 1600,
    fakePatternChance: 0.2,
    diagonalWeight: 0.25,
    jumpWeight: 0.35,
    rowSwitchWeight: 0.35,
    colSwitchWeight: 0.35,
    stressMultiplier: 1.4,
  },
  3: {
    level: 3,
    spawnIntervalMs: 1100,
    fakePatternChance: 0.35,
    diagonalWeight: 0.35,
    jumpWeight: 0.45,
    rowSwitchWeight: 0.45,
    colSwitchWeight: 0.45,
    stressMultiplier: 1.8,
  },
};

export function createInitialPlayerStats() {
  return {
    score: 0,
    level: 1 as DifficultyLevel,
    mistakes: 0,
    hearts: HEARTS_START,
    levelScore: 0,
    maxMistakes: MAX_MISTAKES,
  };
}

export function resolveTileStep(
  tileColor: TileColor,
  current: ReturnType<typeof createInitialPlayerStats>
): {
  score: number;
  levelScore: number;
  mistakes: number;
  hearts: number;
  level: DifficultyLevel;
  gameOver: boolean;
  levelUp: boolean;
  pointsEarned: number;
} {
  let { score, levelScore, mistakes, hearts, level } = current;
  let pointsEarned = 0;
  let gameOver = false;
  let levelUp = false;

  if (tileColor === 'green') {
    pointsEarned = CORRECT_MOVE_POINTS;
    levelScore += CORRECT_MOVE_POINTS;
    score += CORRECT_MOVE_POINTS;

    if (levelScore >= LEVEL_SCORE_CAP && level < MAX_DIFFICULTY_LEVEL) {
      level = (level + 1) as DifficultyLevel;
      levelScore = 0;
      levelUp = true;
    } else if (levelScore >= LEVEL_SCORE_CAP && level === MAX_DIFFICULTY_LEVEL) {
      levelScore = LEVEL_SCORE_CAP;
    }
  } else if (tileColor === 'red') {
    mistakes += 1;
    if (mistakes >= MAX_MISTAKES) {
      if (hearts > 0) {
        hearts -= 1;
        mistakes = 0;
      } else {
        gameOver = true;
      }
    }
  } else if (tileColor === 'blue') {
    hearts += 1;
  }

  return { score, levelScore, mistakes, hearts, level, gameOver, levelUp, pointsEarned };
}

export function getLevelConfig(level: DifficultyLevel): LevelConfig {
  return LEVEL_CONFIGS[level];
}

export function isPlayableStatus(status: GameStatus): boolean {
  return status === 'playing' || status === 'countdown';
}
