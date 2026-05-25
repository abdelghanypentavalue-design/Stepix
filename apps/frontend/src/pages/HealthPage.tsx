import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

type Health = Record<string, unknown>;

export default function HealthPage() {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as Health;
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <motion.div className="min-h-screen p-4 md:p-8 max-w-4xl mx-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Link to="/" className="text-arcade-neon/70 hover:text-arcade-neon text-sm font-body">
        ← Home
      </Link>
      <h1 className="font-display text-3xl font-bold text-glow mt-2 mb-6">System Health</h1>

      <div className="panel-glass p-6">
        {error ? (
          <p className="text-arcade-red font-body">Failed to load: {error}</p>
        ) : !data ? (
          <p className="text-arcade-white/50 font-body">Loading…</p>
        ) : (
          <pre className="text-xs overflow-auto text-arcade-white/80">{JSON.stringify(data, null, 2)}</pre>
        )}
      </div>
    </motion.div>
  );
}

