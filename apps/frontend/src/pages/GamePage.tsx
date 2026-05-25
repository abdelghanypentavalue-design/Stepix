import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import ConnectionStatus from '@/components/ConnectionStatus';
import SystemMessageBanner from '@/components/SystemMessageBanner';
import HardwareConnectionPanel from '@/components/HardwareConnectionPanel';
import GameBoard from '@/components/GameBoard';
import GameHUD from '@/components/GameHUD';
import { useSocket } from '@/hooks/useSocket';
import { useGameStore } from '@/store/gameStore';

export default function GamePage() {
  const navigate = useNavigate();
  const { session, tiles, countdown, levelTransition } = useGameStore();
  const { createSession, startGame, pauseGame, resumeGame, stopGame, stepTile } = useSocket();
  const [playerName, setPlayerName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleStart = async () => {
    if (!playerName.trim()) return;
    setLoading(true);
    const s = await createSession(playerName.trim());
    setLoading(false);
    if (s) startGame(s.id);
  };

  const handleTileClick = (tileId: string) => {
    if (!session || session.status !== 'playing') return;
    stepTile(session.id, tileId);
  };

  return (
    <motion.div
      className="min-h-screen p-4 md:p-8 max-w-6xl mx-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <Link to="/" className="text-arcade-neon/70 hover:text-arcade-neon text-sm font-body">
            ← Home
          </Link>
          <h1 className="font-display text-3xl font-bold text-glow mt-1">Game Arena</h1>
        </div>
        <ConnectionStatus />
      </header>

      <div className="mb-4">
        <HardwareConnectionPanel />
      </div>

      <SystemMessageBanner />

      {!session ? (
        <motion.div className="panel-glass p-8 max-w-md mx-auto text-center" layout>
          <label className="block text-left text-sm text-arcade-white/60 mb-2 font-body">
            Player Name
          </label>
          <input
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
            maxLength={32}
            className="w-full px-4 py-3 rounded-lg bg-arcade-bg border border-arcade-purple/50
              text-arcade-white font-body focus:outline-none focus:ring-2 focus:ring-arcade-neon mb-6"
            onKeyDown={(e) => e.key === 'Enter' && handleStart()}
          />
          <motion.button
            className="btn-arcade w-full"
            onClick={handleStart}
            disabled={loading || !playerName.trim()}
            whileTap={{ scale: 0.95 }}
          >
            {loading ? 'Connecting...' : 'Start Game'}
          </motion.button>
        </motion.div>
      ) : (
        <>
          <p className="text-center font-display text-xl text-arcade-cyan mb-4">
            {session.playerName}
          </p>

          <GameHUD session={session} countdown={countdown} levelTransition={levelTransition} />

          <GameBoard
            tiles={tiles.length ? tiles : session.tiles}
            gridRows={session.gridRows}
            gridCols={session.gridCols}
            onTileClick={handleTileClick}
            interactive={session.status === 'playing'}
          />

          <div className="flex flex-wrap justify-center gap-3 mt-8">
            {session.status === 'idle' && (
              <button className="btn-arcade" onClick={() => startGame(session.id)}>
                Start
              </button>
            )}
            {session.status === 'playing' && (
              <button className="btn-arcade" onClick={() => pauseGame(session.id)}>
                Pause
              </button>
            )}
            {session.status === 'paused' && (
              <button className="btn-arcade" onClick={() => resumeGame(session.id)}>
                Resume
              </button>
            )}
            {(session.status === 'playing' || session.status === 'paused') && (
              <button
                className="btn-arcade bg-gradient-to-r from-arcade-red to-arcade-pink"
                onClick={() => stopGame(session.id)}
              >
                Stop
              </button>
            )}
            <Link
              to={`/spectator/${session.id}`}
              className="btn-arcade bg-arcade-surface border border-arcade-purple"
            >
              Spectator View
            </Link>
            <button
              className="btn-arcade bg-arcade-surface border border-arcade-purple/50"
              onClick={() => navigate('/')}
            >
              Home
            </button>
          </div>

          {(session.status === 'game_over' || session.status === 'victory') && (
            <motion.div
              className="text-center mt-8 panel-glass p-8"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <h2 className="text-4xl font-display text-glow">
                {session.status === 'victory' ? 'Victory!' : 'Game Over'}
              </h2>
              <p className="text-2xl mt-4">Final Score: {session.score}</p>
            </motion.div>
          )}
        </>
      )}
    </motion.div>
  );
}
