-- Fetching articles (ADR 8). New links start `pending`, and the queue consumer settles them.
ALTER TABLE links ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'
	CHECK (status IN ('pending', 'ready', 'failed', 'blocked', 'too_large'));

ALTER TABLE links ADD COLUMN failure TEXT;

-- Links saved before this migration were never queued: mark them so the reader offers Fetch.
UPDATE links SET status = 'failed', failure = 'not_fetched';

-- One row per link with a fetched article. `kind` leaves room for videos and PDFs later.
CREATE TABLE link_content (
	link_id TEXT PRIMARY KEY REFERENCES links (id) ON DELETE CASCADE,
	kind TEXT NOT NULL CHECK (kind IN ('article')),
	title TEXT,
	author TEXT,
	site_name TEXT,
	published_at TEXT,
	excerpt TEXT,
	reading_minutes INTEGER NOT NULL,
	body TEXT NOT NULL,
	fetched_at TEXT NOT NULL
) STRICT;
