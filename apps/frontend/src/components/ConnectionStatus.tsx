import { motion } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';

const statusColors = {
  connected: 'bg-arcade-green',
  disconnected: 'bg-arcade-red',
  reconnecting: 'bg-yellow-400',
  offline: 'bg-gray-500',
  online: 'bg-arcade-green',
};

export default function ConnectionStatus() {
  const { connection, health, tileInventory } = useGameStore();

  const items: Array<{ label: string; status: string; detail?: string }> = [
    { label: 'WebSocket', status: connection.websocket },
    { label: 'MQTT', status: connection.mqtt },
    { label: 'Backend', status: connection.backend === 'online' ? 'connected' : 'disconnected' },
  ];

  if (health) {
    items.push({
      label: 'Tiles',
      status:
        (tileInventory?.tileCount ?? health.connectedTiles) > 0 ? 'connected' : 'disconnected',
      detail: tileInventory != null ? `${tileInventory.tileCount} بلاطة` : undefined,
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-wrap gap-3"
    >
      {items.map(({ label, status, detail }) => (
        <motion.div
          key={label}
          className="flex items-center gap-2 px-3 py-1.5 panel-glass text-sm font-body"
          whileHover={{ scale: 1.02 }}
        >
          <span
            className={`w-2 h-2 rounded-full ${statusColors[status as keyof typeof statusColors] ?? 'bg-gray-500'} ${
              status === 'connected' || status === 'online' ? 'animate-pulse' : ''
            }`}
          />
          <span className="text-arcade-white/70">{label}</span>
          <span className="capitalize text-xs">
            {detail ?? status}
          </span>
        </motion.div>
      ))}
    </motion.div>
  );
}
