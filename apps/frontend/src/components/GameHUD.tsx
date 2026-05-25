import { motion, AnimatePresence } from 'framer-motion';
import { LEVEL_SCORE_CAP, MAX_MISTAKES } from '@shutter-studio/shared';
import type { GameSession } from '@shutter-studio/shared';

interface GameHUDProps {
  session: GameSession;
  countdown: number | null;
  levelTransition: { from: number; to: number } | null;
}

function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}

export default function GameHUD({ session, countdown, levelTransition }: GameHUDProps) {
  return (
    <motion.div
      className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <HudCard label="Score" value={session.score} accent="text-arcade-neon" />
      <HudCard label="Level" value={session.level} accent="text-arcade-cyan" />
      <HudCard
        label="Level Progress"
        value={`${session.levelScore}/${LEVEL_SCORE_CAP}`}
        accent="text-arcade-pink"
      />
      <HudCard
        label="Mistakes"
        value={`${session.mistakes}/${MAX_MISTAKES}`}
        accent={session.mistakes >= 2 ? 'text-arcade-red' : 'text-arcade-white'}
      />
      <HudCard label="Hearts" value={session.hearts} accent="text-arcade-blue" hearts />
      <HudCard label="Timer" value={formatTime(session.elapsedMs)} accent="text-arcade-white" />

      <AnimatePresence>
        {countdown !== null && (
          <motion.div
            className="col-span-full flex justify-center"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
          >
            <span className="text-8xl font-display font-black text-glow">{countdown}</span>
          </motion.div>
        )}
        {levelTransition && (
          <motion.div
            className="col-span-full text-center py-8"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <p className="text-arcade-cyan font-display text-2xl">LEVEL UP</p>
            <p className="text-6xl font-display font-black text-glow">
              {levelTransition.from} → {levelTransition.to}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function HudCard({
  label,
  value,
  accent,
  hearts,
}: {
  label: string;
  value: string | number;
  accent: string;
  hearts?: boolean;
}) {
  return (
    <div className="panel-glass p-4 text-center">
      <p className="text-xs uppercase tracking-widest text-arcade-white/50 font-body">{label}</p>
      {hearts ? (
        <div className="flex justify-center gap-1 mt-1">
          {Array.from({ length: Math.max(3, Number(value)) }).map((_, i) => (
            <span key={i} className={i < Number(value) ? 'text-arcade-blue text-2xl' : 'text-arcade-white/20 text-2xl'}>
              ♥
            </span>
          ))}
        </div>
      ) : (
        <p className={`text-2xl md:text-3xl font-display font-bold mt-1 ${accent}`}>{value}</p>
      )}
    </div>
  );
}
