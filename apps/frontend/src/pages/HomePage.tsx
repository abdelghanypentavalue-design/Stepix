import { Link } from 'react-router-dom';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { useMemo } from 'react';
import { playSound } from '@/lib/sound';
import { useSocket } from '@/hooks/useSocket';
import SystemMessageBanner from '@/components/SystemMessageBanner';
import HardwareConnectionPanel from '@/components/HardwareConnectionPanel';

const letters = 'Shutter Studio'.split('');

export default function HomePage() {
  useSocket();

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useTransform(mx, [-0.5, 0.5], [-16, 16]);
  const y = useTransform(my, [-0.5, 0.5], [-10, 10]);

  const particles = useMemo(
    () =>
      [...Array(26)].map((_, i) => ({
        id: i,
        left: `${(i * 13) % 100}%`,
        top: `${(i * 19) % 100}%`,
        size: (i % 3) + 1,
        duration: 2.2 + i * 0.13,
      })),
    []
  );

  return (
    <motion.div
      className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onMouseMove={(e) => {
        const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        mx.set((e.clientX - (r.left + r.width / 2)) / r.width);
        my.set((e.clientY - (r.top + r.height / 2)) / r.height);
      }}
    >
      <div className="absolute inset-0 pointer-events-none">
        {/* Cinematic gradient + energy waves */}
        <motion.div
          className="absolute -inset-40 opacity-70"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, rgba(168,85,247,0.35) 0%, rgba(10,6,18,0.0) 55%), radial-gradient(circle at 80% 40%, rgba(34,211,238,0.22) 0%, rgba(10,6,18,0.0) 55%), radial-gradient(circle at 55% 80%, rgba(236,72,153,0.22) 0%, rgba(10,6,18,0.0) 60%)',
          }}
          animate={{ rotate: [0, 3, 0] }}
          transition={{ repeat: Infinity, duration: 10, ease: 'easeInOut' }}
        />

        {/* Floating particles */}
        {particles.map((p) => (
          <motion.div
            key={p.id}
            className="absolute rounded-full"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: 'rgba(168,85,247,0.5)',
              boxShadow: '0 0 16px rgba(168,85,247,0.35)',
            }}
            animate={{
              opacity: [0.15, 0.9, 0.15],
              scale: [1, 1.6, 1],
              y: [0, -14, 0],
            }}
            transition={{ duration: p.duration, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </div>

      <motion.h1
        className="font-display text-4xl sm:text-6xl md:text-8xl font-black text-center mb-4 flex flex-wrap justify-center gap-1 md:gap-2"
        initial="hidden"
        animate="visible"
        style={{ x, y }}
      >
        {letters.map((char, i) => (
          <motion.span
            key={i}
            className={char === ' ' ? 'w-4 md:w-8' : 'text-glow inline-block'}
            style={{
              background: 'linear-gradient(180deg, #f8fafc 0%, #a855f7 50%, #ec4899 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
            variants={{
              hidden: { y: 80, opacity: 0, rotateX: -90 },
              visible: {
                y: 0,
                opacity: 1,
                rotateX: 0,
                transition: { type: 'spring', stiffness: 200, damping: 15, delay: i * 0.04 },
              },
            }}
            whileHover={{ y: -8, scale: 1.1 }}
          >
            {char === ' ' ? '\u00A0' : char}
          </motion.span>
        ))}
      </motion.h1>

      <motion.div className="w-full max-w-3xl mb-6 px-4" style={{ x: useTransform(x, (v) => v * 0.6), y: useTransform(y, (v) => v * 0.6) }}>
        <HardwareConnectionPanel />
      </motion.div>

      <div className="w-full max-w-lg mb-8 px-4">
        <SystemMessageBanner />
      </div>

      <motion.p
        className="text-arcade-cyan/80 font-body text-lg md:text-xl tracking-[0.3em] uppercase mb-16"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1 }}
      >
        Physical Reaction Arena
      </motion.p>

      <motion.div
        className="flex flex-col sm:flex-row gap-6"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2 }}
      >
        <Link to="/play" onClick={() => playSound('transition')}>
          <motion.button
            className="btn-arcade min-w-[200px]"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Start Play
          </motion.button>
        </Link>
        <Link to="/scores" onClick={() => playSound('transition')}>
          <motion.button
            className="btn-arcade min-w-[200px] bg-gradient-to-r from-arcade-pink to-arcade-violet"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Scores
          </motion.button>
        </Link>
      </motion.div>

      <motion.footer
        className="absolute bottom-6 text-arcade-white/30 text-sm font-body"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.5 }}
      >
        © Shutter Studio — IoT Reaction Gaming Platform
      </motion.footer>
    </motion.div>
  );
}
