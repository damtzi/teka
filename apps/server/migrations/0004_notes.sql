-- Notes (ADR 7, ADR 11): each belongs to one link and is deleted with it.
CREATE TABLE notes (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
	link_id TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE,
	text TEXT NOT NULL,
	created_at TEXT NOT NULL,
	edited_at TEXT
) STRICT;

-- The Notes page, newest first, with the id for notes that share a time.
CREATE INDEX notes_user_id_created_at_id ON notes (user_id, created_at, id);

-- One link's notes, their count in the lists, and the cascade when a link is deleted.
CREATE INDEX notes_link_id_created_at_id ON notes (link_id, created_at, id);
