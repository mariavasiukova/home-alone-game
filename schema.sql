CREATE TABLE users (
id            SERIAL PRIMARY KEY,
login         VARCHAR(20) UNIQUE NOT NULL,
email         VARCHAR(100) UNIQUE NOT NULL,
password_hash VARCHAR(100) NOT NULL,
created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE refresh_sessions (
id          SERIAL PRIMARY KEY,
user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
token_hash  VARCHAR(64) UNIQUE NOT NULL,
created_at  TIMESTAMPTZ DEFAULT NOW(),
expires_at  TIMESTAMPTZ NOT NULL,
revoked     BOOLEAN DEFAULT FALSE
);
CREATE INDEX idx_sessions_user ON refresh_sessions(user_id);

CREATE TABLE progress (
user_id       INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
current_level INT NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 6),
updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE scores (
id           SERIAL PRIMARY KEY,
user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
level        INT NOT NULL CHECK (level BETWEEN 1 AND 6),
best_time_ms INT NOT NULL CHECK (best_time_ms > 0),
attempts     INT NOT NULL DEFAULT 1,
achieved_at  TIMESTAMPTZ DEFAULT NOW(),
UNIQUE (user_id, level)
);
CREATE INDEX idx_scores_top ON scores(level, best_time_ms);
