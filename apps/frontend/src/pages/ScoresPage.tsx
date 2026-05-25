import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getSocket } from '@/lib/socket';
import type { LeaderboardEntry } from '@shutter-studio/shared';

type Period = 'daily' | 'all_time' | 'multiplayer';

export default function ScoresPage() {
  const [period, setPeriod] = useState<Period>('all_time');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const socket = getSocket();
    socket.emit('leaderboard:fetch', { period, search: search || undefined, limit: 50 }, (res) => {
      if (res.success) setEntries(res.entries);
      setLoading(false);
    });
  }, [period, search]);

  return (
    <motion.div className="min-h-screen p-4 md:p-8 max-w-4xl mx-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Link to="/" className="text-arcade-neon/70 hover:text-arcade-neon text-sm">← Home</Link>
      <h1 className="font-display text-4xl font-bold text-glow mt-4 mb-8">Leaderboard</h1>

      <motion.div className="flex flex-wrap gap-3 mb-6">
        {(['daily', 'all_time', 'multiplayer'] as Period[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-2 rounded-lg font-body uppercase text-sm tracking-wider transition-all ${
              period === p
                ? 'bg-arcade-neon text-white shadow-neon'
                : 'panel-glass hover:border-arcade-neon/50'
            }`}
          >
            {p.replace('_', ' ')}
          </button>
        ))}
      </motion.div>

      <input
        type="search"
        placeholder="Search player name..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full px-4 py-3 rounded-lg bg-arcade-surface border border-arcade-purple/50 mb-8 font-body"
      />

      <div className="panel-glass overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-arcade-white/50">Loading...</p>
        ) : entries.length === 0 ? (
          <p className="p-8 text-center text-arcade-white/50">No scores yet</p>
        ) : (
          <table className="w-full font-body">
            <thead>
              <tr className="border-b border-arcade-purple/30 text-arcade-white/50 text-sm uppercase">
                <th className="p-4 text-left">Rank</th>
                <th className="p-4 text-left">Player</th>
                <th className="p-4 text-right">Score</th>
                <th className="p-4 text-right">Level</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => (
                <motion.tr
                  key={`${e.playerName}-${e.createdAt}-${i}`}
                  className="border-b border-arcade-purple/10 hover:bg-arcade-purple/10"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  <td className="p-4 font-display text-arcade-neon">#{e.rank}</td>
                  <td className="p-4">{e.playerName}</td>
                  <td className="p-4 text-right font-bold">{e.score}</td>
                  <td className="p-4 text-right text-arcade-cyan">{e.level}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </motion.div>
  );
}
