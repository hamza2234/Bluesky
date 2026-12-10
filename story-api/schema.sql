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
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  brand          TEXT NOT NULL DEFAULT '',
  brand_file     TEXT NOT NULL DEFAULT '',
  component_type TEXT NOT NULL DEFAULT '',
  models         TEXT NOT NULL DEFAULT '[]',   -- JSON: قائمة الموديلات
  sub            TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS story_compat_brand ON story_compat(brand_file);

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

-- 2026-12: تعديلات المالك على التوافقات — طبقة فوق story_compat.
-- المصدر الأساسي لا يُمسّ: الحذف علامة، والتعديل دمج، والإضافة صفّ جديد.
CREATE TABLE IF NOT EXISTS story_compat_edits (
  id         TEXT PRIMARY KEY,              -- ce_<docKey>_<kind>
  doc_key    TEXT NOT NULL,                 -- id الصفّ الأصلي أو new_* أو type_*
  brand_file TEXT NOT NULL,
  kind       TEXT NOT NULL,                 -- new | patch | cat
  data       TEXT NOT NULL DEFAULT '{}',
  deleted    INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS story_compat_edits_brand ON story_compat_edits(brand_file);

-- 2026-12: ربط الجهاز بالحساب. install_id واحد قد يخدم أكثر من حساب، لكن
-- التجربة تُمنح مرة واحدة لكل جهاز، والنقل بين الأجهزة محدود.
CREATE TABLE IF NOT EXISTS story_devices (
  install_id TEXT PRIMARY KEY,
  did        TEXT NOT NULL,
  first_at   INTEGER NOT NULL,
  last_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_devices_did ON story_devices(did);

CREATE INDEX IF NOT EXISTS story_schem_log_did ON story_schem_log(did, ts);
