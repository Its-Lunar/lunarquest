-- Admin-only custom device labels (never exposed publicly, keeps retired members.handle/display_name unused)
CREATE TABLE IF NOT EXISTS device_labels (
  member_id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

-- Single-use Ed25519 request nonce store for replay protection
CREATE TABLE IF NOT EXISTS request_nonces (
  public_key TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (public_key, nonce)
);

CREATE INDEX IF NOT EXISTS idx_request_nonces_expires ON request_nonces(expires_at);
