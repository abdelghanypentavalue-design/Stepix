import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import type { SystemMessageLevel } from '@shutter-studio/shared';

const levelStyles: Record<SystemMessageLevel, string> = {
  info: 'border-arcade-cyan/50 bg-arcade-cyan/10 text-arcade-cyan',
  success: 'border-arcade-green/50 bg-arcade-green/10 text-arcade-green',
  warning: 'border-yellow-500/50 bg-yellow-500/10 text-yellow-300',
  error: 'border-arcade-red/50 bg-arcade-red/10 text-arcade-red',
};

export default function SystemMessageBanner() {
  const { systemMessages, tileInventory, connection } = useGameStore();
  const latest = systemMessages[0];

  const hardwareReady =
    connection.mqtt === 'connected' &&
    (tileInventory?.tileCount ?? 0) > 0;

  return (
    <motion.div className="space-y-2 mb-4" layout>
      {hardwareReady && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="panel-glass border border-arcade-green/40 px-4 py-3 flex items-center gap-3"
        >
          <span className="w-3 h-3 rounded-full bg-arcade-green animate-pulse" />
          <motion.div>
            <p className="font-display text-sm text-arcade-green">
              Software ↔ Hardware Connected
            </p>
            <p className="font-body text-xs text-arcade-white/60" dir="rtl">
              البرنامج والأجهزة متصلان — {tileInventory?.tileCount} بلاطة
            </p>
          </motion.div>
        </motion.div>
      )}

      <AnimatePresence mode="popLayout">
        {latest && (
          <motion.div
            key={latest.id}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`panel-glass border px-4 py-3 ${levelStyles[latest.level]}`}
          >
            <p className="font-body text-sm">{latest.message}</p>
            {latest.messageAr && (
              <p className="font-body text-xs opacity-80 mt-1" dir="rtl">
                {latest.messageAr}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
