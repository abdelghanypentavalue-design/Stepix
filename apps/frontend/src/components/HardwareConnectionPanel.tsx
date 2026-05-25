import { AnimatePresence, motion } from 'framer-motion';
import { useMemo } from 'react';
import { useGameStore } from '@/store/gameStore';

type Phase = 'searching' | 'pairing' | 'connected' | 'reconnecting' | 'disconnected';

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function computeSignal(avgLatencyMs: number): { bars: 0 | 1 | 2 | 3 | 4; label: string } {
  // Conservative mapping: <80ms excellent … >300ms weak
  if (!avgLatencyMs) return { bars: 0, label: '—' };
  const bars = clamp(5 - Math.ceil(avgLatencyMs / 80), 1, 4) as 1 | 2 | 3 | 4;
  const label = bars >= 4 ? 'Excellent' : bars === 3 ? 'Good' : bars === 2 ? 'Fair' : 'Weak';
  return { bars, label };
}

export default function HardwareConnectionPanel() {
  const { connection, health, tileInventory } = useGameStore();

  const tilesOnline = (tileInventory?.tileCount ?? health?.connectedTiles ?? 0) > 0;
  const mqtt = connection.mqtt;
  const websocket = connection.websocket;

  const phase: Phase = useMemo(() => {
    if (websocket !== 'connected') return 'disconnected';
    if (mqtt === 'reconnecting') return 'reconnecting';
    if (mqtt === 'disconnected') return 'reconnecting';
    if (mqtt === 'offline') return 'searching';
    if (mqtt === 'connected' && !tilesOnline) return 'pairing';
    if (mqtt === 'connected' && tilesOnline) return 'connected';
    return 'searching';
  }, [mqtt, tilesOnline, websocket]);

  const signal = computeSignal(health?.avgLatencyMs ?? 0);

  const theme = {
    searching: {
      ring: 'border-arcade-cyan/40',
      glow: 'shadow-[0_0_30px_rgba(34,211,238,0.25)]',
      title: 'Searching for hardware…',
      subtitle: 'Looking for MQTT + IoT gateway on the local network',
    },
    pairing: {
      ring: 'border-arcade-pink/40',
      glow: 'shadow-[0_0_35px_rgba(236,72,153,0.22)]',
      title: 'Pairing with tiles…',
      subtitle: 'MQTT connected. Waiting for gateway inventory (tile count).',
    },
    connected: {
      ring: 'border-arcade-green/40',
      glow: 'shadow-[0_0_40px_rgba(34,197,94,0.20)]',
      title: 'Hardware connected',
      subtitle: `${tileInventory?.tileCount ?? health?.connectedTiles ?? 0} tile(s) online`,
    },
    reconnecting: {
      ring: 'border-yellow-500/40',
      glow: 'shadow-[0_0_30px_rgba(234,179,8,0.18)]',
      title: 'Reconnecting…',
      subtitle: 'Hold on — restoring the IoT link',
    },
    disconnected: {
      ring: 'border-arcade-red/40',
      glow: 'shadow-[0_0_30px_rgba(239,68,68,0.18)]',
      title: 'Disconnected',
      subtitle: 'WebSocket or backend is offline',
    },
  }[phase];

  return (
    <motion.div
      className={`panel-glass border ${theme.ring} ${theme.glow} p-5 md:p-6`}
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      layout
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <motion.p
            className="font-display text-sm tracking-[0.25em] uppercase text-arcade-white/60"
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2.5 }}
          >
            Hardware Link
          </motion.p>
          <p className="font-display text-xl md:text-2xl text-glow truncate">{theme.title}</p>
          <p className="font-body text-sm text-arcade-white/60 mt-1">{theme.subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <SignalBars bars={signal.bars} label={signal.label} />
          <Orb phase={phase} />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
        <MiniChip label="WebSocket" value={connection.websocket} ok={connection.websocket === 'connected'} />
        <MiniChip label="MQTT" value={connection.mqtt} ok={connection.mqtt === 'connected'} warn={connection.mqtt === 'reconnecting'} />
        <MiniChip label="Backend" value={connection.backend} ok={connection.backend === 'online'} />
        <MiniChip
          label="Tiles"
          value={tileInventory ? `${tileInventory.tileCount}` : `${health?.connectedTiles ?? 0}`}
          ok={tilesOnline}
        />
      </div>

      <AnimatePresence>
        {phase !== 'connected' && (
          <motion.div
            className="mt-5 flex items-center gap-3 text-xs font-body text-arcade-white/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="h-1.5 flex-1 rounded-full bg-arcade-white/10 overflow-hidden"
              aria-hidden
            >
              <motion.div
                className="h-full w-1/2 bg-gradient-to-r from-arcade-violet via-arcade-neon to-arcade-cyan"
                animate={{ x: ['-40%', '140%'] }}
                transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
              />
            </motion.div>
            <span className="whitespace-nowrap">
              {phase === 'searching' ? 'Scanning…' : phase === 'pairing' ? 'Pairing…' : 'Reconnecting…'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function MiniChip({
  label,
  value,
  ok,
  warn,
}: {
  label: string;
  value: string;
  ok?: boolean;
  warn?: boolean;
}) {
  const dot = ok ? 'bg-arcade-green' : warn ? 'bg-yellow-400' : 'bg-arcade-red';
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-arcade-bg/50 border border-arcade-purple/25">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`w-2 h-2 rounded-full ${dot} ${ok ? 'animate-pulse' : ''}`} />
        <span className="uppercase tracking-widest text-[10px] text-arcade-white/50">{label}</span>
      </div>
      <span className="text-arcade-white/80 text-xs truncate">{value}</span>
    </div>
  );
}

function Orb({ phase }: { phase: Phase }) {
  const color =
    phase === 'connected'
      ? 'rgba(34,197,94,0.95)'
      : phase === 'pairing'
        ? 'rgba(236,72,153,0.95)'
        : phase === 'reconnecting'
          ? 'rgba(234,179,8,0.95)'
          : phase === 'disconnected'
            ? 'rgba(239,68,68,0.95)'
            : 'rgba(34,211,238,0.95)';

  return (
    <motion.div
      className="relative w-14 h-14 rounded-full"
      style={{
        background: `radial-gradient(circle at 30% 30%, ${color}, rgba(10,6,18,0.2) 60%, rgba(10,6,18,0.9) 100%)`,
        boxShadow: `0 0 30px ${color.replace('0.95', '0.25')}`,
      }}
      animate={{
        scale: phase === 'connected' ? [1, 1.05, 1] : [1, 1.02, 1],
      }}
      transition={{ repeat: Infinity, duration: phase === 'connected' ? 1.4 : 1.9 }}
    >
      <motion.div
        className="absolute inset-0 rounded-full border border-white/10"
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 7, ease: 'linear' }}
      />
    </motion.div>
  );
}

function SignalBars({ bars, label }: { bars: 0 | 1 | 2 | 3 | 4; label: string }) {
  const active = 'bg-arcade-cyan';
  const inactive = 'bg-arcade-white/15';
  return (
    <div className="hidden sm:flex flex-col items-end gap-1">
      <div className="flex items-end gap-1">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`${i <= bars ? active : inactive} w-1.5 rounded-sm`}
            style={{ height: 6 + i * 5 }}
          />
        ))}
      </div>
      <span className="text-[10px] uppercase tracking-widest text-arcade-white/50">{label}</span>
    </div>
  );
}

