-- Favorites and the archive (ADR 7). NULL means "not a favorite" and "not archived", which is true of
-- every link saved before this migration, so there is nothing to backfill.
ALTER TABLE links ADD COLUMN favorited_at TEXT;

ALTER TABLE links ADD COLUMN archived_at TEXT;

-- In the order of each list, with the id for links that share a time.
CREATE INDEX links_user_id_favorited_at_id ON links (user_id, favorited_at, id);

CREATE INDEX links_user_id_archived_at_id ON links (user_id, archived_at, id);
