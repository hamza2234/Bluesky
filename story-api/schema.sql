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

-- 2026-12: طبقات الحماية
ALTER TABLE story_users ADD COLUMN sig TEXT;                 -- HMAC للاشتراك
ALTER TABLE story_users ADD COLUMN revoked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE story_schem_log ADD COLUMN ip TEXT;

CREATE TABLE IF NOT EXISTS story_bans (
  kind       TEXT NOT NULL,          -- did | ip
  target     TEXT NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  until      INTEGER NOT NULL,       -- 0 = دائم
  created_at INTEGER NOT NULL,
  PRIMARY KEY(kind,target)
);

CREATE TABLE IF NOT EXISTS story_sub_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  did        TEXT NOT NULL DEFAULT '',
  kind       TEXT NOT NULL,          -- grant | revoke | ban | unban | tamper | settings
  payload    TEXT NOT NULL DEFAULT '',
  prev_hash  TEXT NOT NULL DEFAULT '',
  hash       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS story_user_flags (
  did             TEXT PRIMARY KEY,
  screens_blocked INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS story_settings (
  id   TEXT PRIMARY KEY,
  json TEXT NOT NULL
);

-- إعلانات المالك: صف واحد لكل إعلان، و`json` يحمل بياناته كاملة.
CREATE TABLE IF NOT EXISTS story_announcements (
  id         TEXT PRIMARY KEY,
  json       TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0
);
