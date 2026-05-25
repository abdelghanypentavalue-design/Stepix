import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import GameBoard from '@/components/GameBoard';
import { getSocket } from '@/lib/socket';
import { useGameStore } from '@/store/gameStore';
import { useSocket } from '@/hooks/useSocket';

export default function SpectatorPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const { session, tiles, countdown, levelTransition } = useGameStore();
  useSocket();

  useEffect(() => {
    if (!sessionId) return;
    const socket = getSocket();
    socket.emit('session:join', { sessionId, role: 'spectator' });
  }, [sessionId]);

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <p className="font-display text-2xl text-arcade-neon animate-pulse">
          Waiting for game session...
        </p>
      </div>
    );
  }

  return (
    <motion.div
      className="min-h-screen bg-black p-4 md:p-8 flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <header className="text-center mb-8">
        <motion.h1
          className="font-display text-5xl md:text-7xl font-black text-glow"
          animate={{ scale: [1, 1.02, 1] }}
          transition={{ repeat: Infinity, duration: 2 }}
        >
          {session.playerName}
        </motion.h1>
        <div className="flex justify-center gap-12 mt-6 font-display text-3xl md:text-5xl">
          <span className="text-arcade-neon">Score: {session.score}</span>
          <span className="text-arcade-cyan">Level: {session.level}</span>
          <span className="text-arcade-blue">♥ {session.hearts}</span>
          <span className="text-arcade-red">✕ {session.mistakes}</span>
        </div>
        {countdown !== null && (
          <motion.p className="text-9xl font-black mt-8 text-glow" key={countdown}>
            {countdown}
          </motion.p>
        )}
        {levelTransition && (
          <motion.p
            className="text-6xl text-arcade-pink mt-4"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
          >
            LEVEL {levelTransition.to}
          </motion.p>
        )}
      </header>

      <div className="flex-1 flex items-center justify-center">
        <GameBoard
          tiles={tiles.length ? tiles : session.tiles}
          gridRows={session.gridRows}
          gridCols={session.gridCols}
          interactive={false}
        />
      </div>

      <footer className="text-center text-arcade-white/30 font-body mt-4">
        Shutter Studio — Live Spectator Mode
      </footer>
    </motion.div>
  );
}
