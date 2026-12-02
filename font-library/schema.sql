CREATE TABLE IF NOT EXISTS fonts (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  original_name TEXT NOT NULL,
  extension TEXT NOT NULL CHECK (extension IN ('ttf', 'otf', 'woff', 'woff2')),
  bucket_key TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL UNIQUE,
  use_count INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fonts_family ON fonts(family COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_fonts_eviction ON fonts(use_count ASC, last_used_at ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_fonts_bucket ON fonts(bucket_key);