import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ConnectionStatusPayload,
  GameSession,
  LeaderboardEntry,
  SystemHealth,
  SystemMessage,
  TileInventoryResponse,
  TileState,
} from '@shutter-studio/shared';

interface GameStore {
  session: GameSession | null;
  tiles: TileState[];
  countdown: number | null;
  levelTransition: { from: number; to: number } | null;
  connection: ConnectionStatusPayload;
  health: SystemHealth | null;
  leaderboard: LeaderboardEntry[];
  offlineQueue: Array<{ sessionId: string; tileId: string; timestamp: number }>;
  systemMessages: SystemMessage[];
  tileInventory: (TileInventoryResponse & { registeredCount: number }) | null;

  setSession: (session: GameSession | null) => void;
  setTiles: (tiles: TileState[]) => void;
  setCountdown: (n: number | null) => void;
  setLevelTransition: (t: { from: number; to: number } | null) => void;
  setConnection: (c: ConnectionStatusPayload) => void;
  setHealth: (h: SystemHealth) => void;
  setLeaderboard: (entries: LeaderboardEntry[]) => void;
  queueOfflineStep: (step: { sessionId: string; tileId: string; timestamp: number }) => void;
  clearOfflineQueue: () => void;
  addSystemMessage: (message: SystemMessage) => void;
  setTileInventory: (data: (TileInventoryResponse & { registeredCount: number }) | null) => void;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      session: null,
      tiles: [],
      countdown: null,
      levelTransition: null,
      connection: {
        websocket: 'disconnected',
        mqtt: 'disconnected',
        backend: 'offline',
      },
      health: null,
      leaderboard: [],
      offlineQueue: [],
      systemMessages: [],
      tileInventory: null,

      setSession: (session) => set({ session, tiles: session?.tiles ?? [] }),
      setTiles: (tiles) => set({ tiles }),
      setCountdown: (countdown) => set({ countdown }),
      setLevelTransition: (levelTransition) => set({ levelTransition }),
      setConnection: (connection) => set({ connection }),
      setHealth: (health) => set({ health }),
      setLeaderboard: (leaderboard) => set({ leaderboard }),
      queueOfflineStep: (step) =>
        set((s) => ({ offlineQueue: [...s.offlineQueue, step] })),
      clearOfflineQueue: () => set({ offlineQueue: [] }),
      addSystemMessage: (message) =>
        set((s) => ({
          systemMessages: [message, ...s.systemMessages].slice(0, 20),
        })),
      setTileInventory: (tileInventory) => set({ tileInventory }),
    }),
    {
      name: 'shutter-studio-offline',
      partialize: (s) => ({ offlineQueue: s.offlineQueue, session: s.session }),
    }
  )
);
