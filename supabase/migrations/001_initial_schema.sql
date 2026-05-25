-- Shutter Studio - Production Database Schema
-- Supabase PostgreSQL

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Players
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  display_name VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_players_display_name ON players(display_name);

-- Game sessions
CREATE TABLE IF NOT EXISTS game_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID REFERENCES players(id) ON DELETE SET NULL,
  player_name VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'idle',
  score INTEGER NOT NULL DEFAULT 0,
  level SMALLINT NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3),
  mistakes SMALLINT NOT NULL DEFAULT 0,
  hearts SMALLINT NOT NULL DEFAULT 0,
  level_score INTEGER NOT NULL DEFAULT 0,
  grid_rows SMALLINT NOT NULL DEFAULT 6,
  grid_cols SMALLINT NOT NULL DEFAULT 6,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  is_multiplayer BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_game_sessions_player ON game_sessions(player_id);
CREATE INDEX idx_game_sessions_status ON game_sessions(status);
CREATE INDEX idx_game_sessions_created ON game_sessions(created_at DESC);

-- Scores / leaderboard
CREATE TABLE IF NOT EXISTS scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_name VARCHAR(64) NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  level SMALLINT NOT NULL DEFAULT 1,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  mistakes SMALLINT NOT NULL DEFAULT 0,
  hearts_collected SMALLINT NOT NULL DEFAULT 0,
  session_id UUID REFERENCES game_sessions(id) ON DELETE SET NULL,
  is_multiplayer BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_scores_score_desc ON scores(score DESC);
CREATE INDEX idx_scores_created ON scores(created_at DESC);
CREATE INDEX idx_scores_player_name ON scores(player_name);
CREATE INDEX idx_scores_daily ON scores(created_at DESC) WHERE created_at >= CURRENT_DATE;

-- Hardware devices (IoT tiles)
CREATE TABLE IF NOT EXISTS hardware_devices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  hardware_id VARCHAR(128) NOT NULL UNIQUE,
  grid_row SMALLINT NOT NULL,
  grid_col SMALLINT NOT NULL,
  protocol VARCHAR(32) NOT NULL DEFAULT 'wifi',
  led_type VARCHAR(32) NOT NULL DEFAULT 'rgb',
  firmware_version VARCHAR(32),
  status VARCHAR(32) NOT NULL DEFAULT 'disconnected',
  last_seen_at TIMESTAMPTZ,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_hardware_status ON hardware_devices(status);
CREATE INDEX idx_hardware_grid ON hardware_devices(grid_row, grid_col);

-- Tile registration log
CREATE TABLE IF NOT EXISTS tile_registrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  hardware_id VARCHAR(128) NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Match history (detailed game events)
CREATE TABLE IF NOT EXISTS match_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  event_type VARCHAR(64) NOT NULL,
  tile_id VARCHAR(64),
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_match_events_session ON match_events(session_id, created_at);

-- Anti-cheat events
CREATE TABLE IF NOT EXISTS anti_cheat_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL,
  player_id UUID,
  violation_type VARCHAR(64) NOT NULL,
  tile_id VARCHAR(64),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_anti_cheat_session ON anti_cheat_events(session_id);
CREATE INDEX idx_anti_cheat_type ON anti_cheat_events(violation_type);

-- Multiplayer sessions
CREATE TABLE IF NOT EXISTS multiplayer_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lobby_code VARCHAR(8) UNIQUE,
  host_session_id UUID REFERENCES game_sessions(id),
  status VARCHAR(32) NOT NULL DEFAULT 'waiting',
  max_players SMALLINT NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS multiplayer_participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  multiplayer_session_id UUID NOT NULL REFERENCES multiplayer_sessions(id) ON DELETE CASCADE,
  game_session_id UUID NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  rank SMALLINT,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- System logs
CREATE TABLE IF NOT EXISTS system_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  level VARCHAR(16) NOT NULL,
  source VARCHAR(64) NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_system_logs_created ON system_logs(created_at DESC);
CREATE INDEX idx_system_logs_level ON system_logs(level);

-- Admin users (RBAC)
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'operator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- RLS policies (enable row level security in production)
ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read scores" ON scores FOR SELECT USING (true);
CREATE POLICY "Service insert scores" ON scores FOR INSERT WITH CHECK (true);

-- Realtime publication for spectator screens
ALTER PUBLICATION supabase_realtime ADD TABLE scores;
ALTER PUBLICATION supabase_realtime ADD TABLE game_sessions;
