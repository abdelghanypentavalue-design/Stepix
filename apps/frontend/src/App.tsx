import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import HomePage from './pages/HomePage';
import GamePage from './pages/GamePage';
import ScoresPage from './pages/ScoresPage';
import SpectatorPage from './pages/SpectatorPage';
import AdminPage from './pages/AdminPage';
import HealthPage from './pages/HealthPage';

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
      >
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/play" element={<GamePage />} />
          <Route path="/scores" element={<ScoresPage />} />
          <Route path="/spectator/:sessionId?" element={<SpectatorPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/health" element={<HealthPage />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}
