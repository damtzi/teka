-- Folders (ADR 7, ADR 12). `name_key` is the lowercase name, so "design" can't be added next to
-- "Design".
CREATE TABLE folders (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
	name TEXT NOT NULL,
	name_key TEXT NOT NULL,
	UNIQUE (user_id, name_key)
) STRICT;

-- NULL is "No folder", which is true of every link saved before this migration. Deleting a folder
-- sets it back to NULL and keeps the links.
ALTER TABLE links ADD COLUMN folder_id TEXT REFERENCES folders (id) ON DELETE SET NULL;

-- A folder's links in the list's order, and their count.
CREATE INDEX links_folder_id_saved_at_id ON links (folder_id, saved_at, id);

-- Tags. Names are stored in lowercase, so the name is its own key.
CREATE TABLE tags (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
	name TEXT NOT NULL,
	UNIQUE (user_id, name)
) STRICT;

-- Which link has which tag. Deleting either side deletes the pair, never the other side.
CREATE TABLE link_tags (
	link_id TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE,
	tag_id TEXT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
	PRIMARY KEY (link_id, tag_id)
) STRICT;

-- The primary key finds a link's tags; this finds a tag's links, and their count.
CREATE INDEX link_tags_tag_id_link_id ON link_tags (tag_id, link_id);
