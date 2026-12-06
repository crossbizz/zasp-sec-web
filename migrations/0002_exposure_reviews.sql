CREATE TABLE exposure_review_requests (
  email TEXT NOT NULL COLLATE NOCASE,
  use_case TEXT NOT NULL,
  source TEXT NOT NULL,
  campaign TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (email, use_case)
);
