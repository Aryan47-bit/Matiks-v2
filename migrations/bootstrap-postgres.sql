BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> lab1

CREATE TABLE players (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    preferences JSONB NOT NULL, 
    PRIMARY KEY (id)
);

CREATE TABLE guest_sessions (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    token_hash VARCHAR, 
    expires_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE, 
    UNIQUE (token_hash)
);

CREATE INDEX ix_guest_sessions_player_id ON guest_sessions (player_id);

CREATE TABLE game_sessions (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    game_id VARCHAR NOT NULL, 
    mode VARCHAR NOT NULL, 
    provenance VARCHAR NOT NULL, 
    status VARCHAR NOT NULL, 
    seed VARCHAR NOT NULL, 
    rules_version VARCHAR NOT NULL, 
    version INTEGER NOT NULL CHECK (version>=0), 
    state JSONB NOT NULL, 
    PRIMARY KEY (id), 
    CHECK (status in ('active','completed','abandoned')), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE
);

CREATE INDEX by_date ON game_sessions (player_id, created_at);

CREATE INDEX ix_game_sessions_player_id ON game_sessions (player_id);

CREATE TABLE puzzles (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    template_id VARCHAR NOT NULL, 
    fingerprint VARCHAR NOT NULL, 
    level INTEGER NOT NULL CHECK (level>=0), 
    data JSONB NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE
);

CREATE INDEX ix_puzzles_player_id ON puzzles (player_id);

CREATE INDEX by_level ON puzzles (template_id, level);

CREATE TABLE studio_batches (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    template_id VARCHAR NOT NULL, 
    report JSONB NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE
);

CREATE INDEX ix_studio_batches_player_id ON studio_batches (player_id);

CREATE TABLE host_imports (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    source VARCHAR NOT NULL, 
    external_event_id VARCHAR NOT NULL, 
    payload JSONB NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (source, player_id, external_event_id), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE
);

CREATE INDEX ix_host_imports_player_id ON host_imports (player_id);

CREATE TABLE game_events (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    session_id VARCHAR NOT NULL, 
    seq INTEGER NOT NULL CHECK (seq>=0), 
    client_action_id VARCHAR, 
    event_type VARCHAR NOT NULL, 
    actor VARCHAR NOT NULL, 
    payload JSONB NOT NULL, 
    schema_version VARCHAR NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (session_id, seq), 
    UNIQUE (session_id, client_action_id), 
    FOREIGN KEY(session_id) REFERENCES game_sessions (id) ON DELETE CASCADE
);

CREATE INDEX ix_game_events_session_id ON game_events (session_id);

CREATE TABLE observations (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    session_id VARCHAR NOT NULL, 
    puzzle_id VARCHAR NOT NULL, 
    item_index INTEGER NOT NULL CHECK (item_index>=0), 
    skill VARCHAR NOT NULL, 
    mode VARCHAR NOT NULL, 
    source VARCHAR NOT NULL, 
    elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms>=0), 
    data JSONB NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (session_id, item_index), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE, 
    FOREIGN KEY(session_id) REFERENCES game_sessions (id) ON DELETE CASCADE, 
    FOREIGN KEY(puzzle_id) REFERENCES puzzles (id) ON DELETE CASCADE
);

CREATE INDEX ix_observations_puzzle_id ON observations (puzzle_id);

CREATE INDEX evidence ON observations (player_id, skill, created_at);

CREATE INDEX ix_observations_player_id ON observations (player_id);

CREATE INDEX ix_observations_session_id ON observations (session_id);

CREATE TABLE practice_plans (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    player_id VARCHAR NOT NULL, 
    source_session_id VARCHAR, 
    skill VARCHAR NOT NULL, 
    config JSONB NOT NULL, 
    started VARCHAR, 
    PRIMARY KEY (id), 
    FOREIGN KEY(player_id) REFERENCES players (id) ON DELETE CASCADE, 
    FOREIGN KEY(source_session_id) REFERENCES game_sessions (id) ON DELETE CASCADE
);

CREATE INDEX ix_practice_plans_source_session_id ON practice_plans (source_session_id);

CREATE INDEX ix_practice_plans_player_id ON practice_plans (player_id);

CREATE TABLE studio_batch_items (
    id VARCHAR NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    batch_id VARCHAR NOT NULL, 
    puzzle_id VARCHAR NOT NULL, 
    item_index INTEGER NOT NULL CHECK (item_index>=0), 
    PRIMARY KEY (id), 
    UNIQUE (batch_id, item_index), 
    FOREIGN KEY(batch_id) REFERENCES studio_batches (id) ON DELETE CASCADE, 
    FOREIGN KEY(puzzle_id) REFERENCES puzzles (id) ON DELETE CASCADE
);

CREATE INDEX ix_studio_batch_items_batch_id ON studio_batch_items (batch_id);

CREATE INDEX ix_studio_batch_items_puzzle_id ON studio_batch_items (puzzle_id);

INSERT INTO alembic_version (version_num) VALUES ('lab1') RETURNING alembic_version.version_num;

COMMIT;

