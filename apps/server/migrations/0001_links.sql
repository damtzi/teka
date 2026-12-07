CREATE TABLE links (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
	url TEXT NOT NULL,
	normalized_url TEXT NOT NULL,
	title TEXT,
	saved_at TEXT NOT NULL,
	UNIQUE (user_id, normalized_url)
) STRICT;

CREATE INDEX links_user_id_saved_at_id ON links (user_id, saved_at, id);
