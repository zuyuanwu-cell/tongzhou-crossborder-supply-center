CREATE TABLE IF NOT EXISTS access_audit_events (
  id TEXT PRIMARY KEY, at_ms BIGINT NOT NULL, login_id TEXT NOT NULL,
  username TEXT NOT NULL, display_name TEXT NOT NULL, ip TEXT NOT NULL,
  kind TEXT NOT NULL, label TEXT NOT NULL, status INTEGER NOT NULL,
  flagged INTEGER NOT NULL, details TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS access_time_idx ON access_audit_events(at_ms DESC,id DESC);
CREATE INDEX IF NOT EXISTS access_session_idx ON access_audit_events(login_id,at_ms DESC);
CREATE INDEX IF NOT EXISTS access_ip_idx ON access_audit_events(ip,at_ms DESC);
CREATE INDEX IF NOT EXISTS access_user_idx ON access_audit_events(username,at_ms DESC);
CREATE TABLE IF NOT EXISTS access_ip_rules (
  id TEXT PRIMARY KEY, ip TEXT NOT NULL, reason TEXT NOT NULL, created_by TEXT NOT NULL,
  created_at BIGINT NOT NULL, removed_by TEXT, removed_at BIGINT
);
CREATE UNIQUE INDEX IF NOT EXISTS access_one_active_ip ON access_ip_rules(ip) WHERE removed_at IS NULL;
