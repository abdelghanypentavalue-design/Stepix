import { useEffect, useCallback } from 'react';
import { getSocket } from '@/lib/socket';
import { playSound } from '@/lib/sound';
import { useGameStore } from '@/store/gameStore';
import type { SoundEffect } from '@shutter-studio/shared';

export function useSocket() {
  const {
    setSession,
    setTiles,
    setCountdown,
    setLevelTransition,
    setConnection,
    setHealth,
    offlineQueue,
    clearOfflineQueue,
    addSystemMessage,
    setTileInventory,
  } = useGameStore();

  useEffect(() => {
    const socket = getSocket();

    socket.on('connect', () => {
      setConnection({ websocket: 'connected', mqtt: 'disconnected', backend: 'online' });
    });
    socket.on('disconnect', () => {
      setConnection({ websocket: 'disconnected', mqtt: 'disconnected', backend: 'offline' });
    });
    socket.on('connection:status', setConnection);
    socket.on('session:state', setSession);
    socket.on('tiles:update', setTiles);
    socket.on('game:countdown', (n) => setCountdown(n));
    socket.on('game:level_transition', (t) => {
      setLevelTransition(t);
      setTimeout(() => setLevelTransition(null), 3000);
    });
    socket.on('system:health', setHealth);
    socket.on('system:message', addSystemMessage);
    socket.on('iot:inventory', setTileInventory);
    socket.on('sound:play', (s: SoundEffect) => playSound(s));

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connection:status');
      socket.off('session:state');
      socket.off('tiles:update');
      socket.off('game:countdown');
      socket.off('game:level_transition');
      socket.off('system:health');
      socket.off('system:message');
      socket.off('iot:inventory');
      socket.off('sound:play');
    };
  }, [
    setSession,
    setTiles,
    setCountdown,
    setLevelTransition,
    setConnection,
    setHealth,
    addSystemMessage,
    setTileInventory,
  ]);

  useEffect(() => {
    if (offlineQueue.length === 0) return;
    const socket = getSocket();
    if (!socket.connected) return;
    const session = useGameStore.getState().session;
    if (!session) return;

    for (const step of offlineQueue) {
      socket.emit('tile:step', {
        sessionId: step.sessionId,
        tileId: step.tileId,
        timestamp: step.timestamp,
      });
    }
    clearOfflineQueue();
  }, [offlineQueue, clearOfflineQueue]);

  const createSession = useCallback((playerName: string) => {
    return new Promise<ReturnType<typeof useGameStore.getState>['session']>((resolve) => {
      getSocket().emit('session:create', { playerName }, (res) => {
        if (res.success && res.session) {
          setSession(res.session);
          resolve(res.session);
        } else resolve(null);
      });
    });
  }, [setSession]);

  const startGame = useCallback((sessionId: string) => {
    getSocket().emit('game:start', { sessionId });
  }, []);

  const pauseGame = useCallback((sessionId: string) => {
    getSocket().emit('game:pause', { sessionId });
  }, []);

  const resumeGame = useCallback((sessionId: string) => {
    getSocket().emit('game:resume', { sessionId });
  }, []);

  const stopGame = useCallback((sessionId: string) => {
    getSocket().emit('game:stop', { sessionId });
  }, []);

  const stepTile = useCallback((sessionId: string, tileId: string) => {
    const socket = getSocket();
    const timestamp = Date.now();
    if (!socket.connected) {
      useGameStore.getState().queueOfflineStep({ sessionId, tileId, timestamp });
      return;
    }
    socket.emit('tile:step', { sessionId, tileId, timestamp });
  }, []);

  return { createSession, startGame, pauseGame, resumeGame, stopGame, stepTile };
}
