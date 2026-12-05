CREATE TABLE waitlist_signups (
  email TEXT NOT NULL COLLATE NOCASE,
  source TEXT NOT NULL CHECK (source IN ('early-access', 'demo')),
  interest TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (email, source)
);

CREATE TABLE voice_agent_audit_requests (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  agent_url TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (email, agent_url, details)
);
