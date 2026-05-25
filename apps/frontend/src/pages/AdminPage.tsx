import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getSocket } from '@/lib/socket';
import { useGameStore } from '@/store/gameStore';
import ConnectionStatus from '@/components/ConnectionStatus';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export default function AdminPage() {
  const { health, session } = useGameStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState<string | null>(localStorage.getItem('admin_token'));
  const [tiles, setTiles] = useState<unknown[]>([]);
  const [sessionIdInput, setSessionIdInput] = useState('');

  useEffect(() => {
    const socket = getSocket();
    socket.on('system:health', () => {});
    return () => { socket.off('system:health'); };
  }, []);

  const login = async () => {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (data.token) {
      setToken(data.token);
      localStorage.setItem('admin_token', data.token);
    }
  };

  const fetchTiles = async () => {
    if (!token) return;
    const res = await fetch(`${API_URL}/api/tiles`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    setTiles(data.tiles ?? []);
  };

  const adminControl = (action: string) => {
    const sid = sessionIdInput || session?.id;
    if (!sid || !token) return;
    getSocket().emit('admin:authenticate', { token });
    getSocket().emit('admin:control', { action, sessionId: sid } as never);
  };

  if (!token) {
    return (
      <motion.div className="min-h-screen flex items-center justify-center p-4">
        <div className="panel-glass p-8 w-full max-w-md">
          <h1 className="font-display text-2xl mb-6">Admin Login</h1>
          <input
            className="w-full mb-4 px-4 py-2 rounded bg-arcade-bg border border-arcade-purple/50"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            type="password"
            className="w-full mb-6 px-4 py-2 rounded bg-arcade-bg border border-arcade-purple/50"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn-arcade w-full" onClick={login}>Login</button>
          <Link to="/" className="block text-center mt-4 text-arcade-neon/70 text-sm">← Home</Link>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <header className="flex justify-between items-center mb-8">
        <div>
          <Link to="/" className="text-arcade-neon/70 text-sm">← Home</Link>
          <h1 className="font-display text-3xl font-bold text-glow">Operator Dashboard</h1>
        </div>
        <ConnectionStatus />
      </header>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label="Active Sessions" value={health?.activeSessions ?? 0} />
        <StatCard label="Registered Tiles" value={health?.registeredTiles ?? 0} />
        <StatCard label="Connected Tiles" value={health?.connectedTiles ?? 0} />
        <StatCard label="Avg Latency" value={`${health?.avgLatencyMs ?? 0}ms`} />
        <StatCard label="Uptime" value={`${health?.uptime ?? 0}s`} />
        <StatCard label="MQTT" value={health?.mqtt ?? 'unknown'} />
      </div>

      <div className="panel-glass p-6 mb-8">
        <h2 className="font-display text-xl mb-4">Game Controls</h2>
        <input
          className="w-full mb-4 px-4 py-2 rounded bg-arcade-bg border border-arcade-purple/50"
          placeholder="Session ID"
          value={sessionIdInput}
          onChange={(e) => setSessionIdInput(e.target.value)}
        />
        <motion.div className="flex flex-wrap gap-2">
          {['start', 'pause', 'resume', 'stop', 'restart'].map((action) => (
            <button key={action} className="btn-arcade text-sm py-2 px-4" onClick={() => adminControl(action)}>
              {action}
            </button>
          ))}
        </motion.div>
      </div>

      <div className="panel-glass p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-display text-xl">Tile Monitoring</h2>
          <button className="btn-arcade text-sm py-2 px-4" onClick={fetchTiles}>Refresh</button>
        </div>
        <pre className="text-xs overflow-auto max-h-64 text-arcade-white/70">
          {JSON.stringify(tiles, null, 2) || 'No tiles registered'}
        </pre>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="panel-glass p-4">
      <p className="text-xs text-arcade-white/50 uppercase">{label}</p>
      <p className="text-2xl font-display font-bold text-arcade-neon mt-1">{value}</p>
    </div>
  );
}
