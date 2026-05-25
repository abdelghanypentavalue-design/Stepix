import { motion } from 'framer-motion';
import type { TileColor, TileState } from '@shutter-studio/shared';

const colorMap: Record<TileColor, string> = {
  white: 'bg-arcade-white/90 shadow-[inset_0_0_20px_rgba(255,255,255,0.3)]',
  green: 'bg-arcade-green shadow-[0_0_25px_rgba(34,197,94,0.8)]',
  red: 'bg-arcade-red shadow-[0_0_25px_rgba(239,68,68,0.8)]',
  blue: 'bg-arcade-blue shadow-[0_0_25px_rgba(59,130,246,0.8)]',
};

interface GameBoardProps {
  tiles: TileState[];
  gridRows: number;
  gridCols: number;
  onTileClick?: (tileId: string) => void;
  interactive?: boolean;
}

export default function GameBoard({
  tiles,
  gridRows: _gridRows,
  gridCols,
  onTileClick,
  interactive = false,
}: GameBoardProps) {
  return (
    <motion.div
      className="panel-glass p-4 md:p-6"
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
    >
      <div
        className="grid gap-2 md:gap-3 mx-auto"
        style={{
          gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          maxWidth: `${gridCols * 72}px`,
        }}
      >
        {tiles.map((tile) => (
          <motion.button
            key={tile.id}
            type="button"
            disabled={!interactive || tile.color === 'white'}
            onClick={() => onTileClick?.(tile.id)}
            className={`
              aspect-square rounded-lg transition-all duration-150
              ${colorMap[tile.color]}
              ${tile.isTarget ? 'ring-2 ring-arcade-cyan ring-offset-2 ring-offset-arcade-bg' : ''}
              ${interactive && tile.color !== 'white' ? 'cursor-pointer hover:scale-105' : 'cursor-default'}
              disabled:opacity-80
            `}
            animate={
              tile.isTarget
                ? { scale: [1, 1.05, 1], transition: { repeat: Infinity, duration: 0.8 } }
                : {}
            }
            whileTap={interactive ? { scale: 0.92 } : {}}
          />
        ))}
      </div>
    </motion.div>
  );
}
