CREATE TABLE IF NOT EXISTS story_users (
  did        TEXT PRIMARY KEY,
  handle     TEXT NOT NULL DEFAULT '',
  plan       TEXT,
  expires_at INTEGER NOT NULL DEFAULT 0,   -- 0 = بلا انتهاء
  created_at TEXT NOT NULL,
  last_seen  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS story_users_exp ON story_users(expires_at);

CREATE TABLE IF NOT EXISTS story_compat (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  title    TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS story_compat_title ON story_compat(title);
