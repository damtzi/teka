-- Search (ADR 13): two full-text indexes, kept up to date by triggers. They are copies, so this can run
-- again from the start if it stopped halfway: it drops what it made and fills the indexes from the tables.
DROP TRIGGER IF EXISTS links_search_added;
DROP TRIGGER IF EXISTS links_search_changed;
DROP TRIGGER IF EXISTS links_search_removed;
DROP TRIGGER IF EXISTS links_search_article_added;
DROP TRIGGER IF EXISTS links_search_article_changed;
DROP TRIGGER IF EXISTS links_search_article_removed;
DROP TRIGGER IF EXISTS notes_search_added;
DROP TRIGGER IF EXISTS notes_search_changed;
DROP TRIGGER IF EXISTS notes_search_removed;
DROP VIEW IF EXISTS links_search_source;
DROP TABLE IF EXISTS links_search;
DROP TABLE IF EXISTS notes_search;

-- One row per link and per note, with the same rowid. `trigram` indexes every three characters in a row,
-- so "fowl" finds "martinfowler.com".
CREATE VIRTUAL TABLE links_search USING fts5(
	title, address, site, author, excerpt, user_id UNINDEXED,
	tokenize = 'trigram remove_diacritics 1'
);

CREATE VIRTUAL TABLE notes_search USING fts5(
	text, user_id UNINDEXED,
	tokenize = 'trigram remove_diacritics 1'
);

-- What a link's row holds. The address goes without "https://" and "www.", or "https" would find every
-- link. `searchWords` in `packages/domain` cuts the same from what the user types.
CREATE VIEW links_search_source AS
SELECT
	l.rowid AS link_rowid,
	l.id AS link_id,
	COALESCE(l.title, c.title) AS title,
	rtrim(
		substr(
			l.url,
			instr(l.url, '://') + CASE
				WHEN l.url GLOB 'http://www.*' OR l.url GLOB 'https://www.*' THEN 7
				ELSE 3
			END
		),
		'/'
	) AS address,
	c.site_name AS site,
	c.author AS author,
	c.excerpt AS excerpt,
	l.user_id AS user_id
FROM links l LEFT JOIN link_content c ON c.link_id = l.id;

INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
SELECT link_rowid, title, address, site, author, excerpt, user_id FROM links_search_source;

INSERT INTO notes_search (rowid, text, user_id)
SELECT rowid, text, user_id FROM notes;

-- Each change to a link or its article writes the link's row again from the view. Favorites, the archive,
-- folders and the status are not in the index, so changing them doesn't touch it.
CREATE TRIGGER links_search_added AFTER INSERT ON links BEGIN
	INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
	SELECT link_rowid, title, address, site, author, excerpt, user_id
	FROM links_search_source WHERE link_rowid = new.rowid;
END;

CREATE TRIGGER links_search_changed AFTER UPDATE OF title, url ON links BEGIN
	DELETE FROM links_search WHERE rowid = new.rowid;
	INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
	SELECT link_rowid, title, address, site, author, excerpt, user_id
	FROM links_search_source WHERE link_rowid = new.rowid;
END;

-- Also when the link goes with its user (ON DELETE CASCADE).
CREATE TRIGGER links_search_removed AFTER DELETE ON links BEGIN
	DELETE FROM links_search WHERE rowid = old.rowid;
END;

CREATE TRIGGER links_search_article_added AFTER INSERT ON link_content BEGIN
	DELETE FROM links_search WHERE rowid = (SELECT rowid FROM links WHERE id = new.link_id);
	INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
	SELECT link_rowid, title, address, site, author, excerpt, user_id
	FROM links_search_source WHERE link_id = new.link_id;
END;

CREATE TRIGGER links_search_article_changed
AFTER UPDATE OF title, site_name, author, excerpt ON link_content BEGIN
	DELETE FROM links_search WHERE rowid = (SELECT rowid FROM links WHERE id = new.link_id);
	INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
	SELECT link_rowid, title, address, site, author, excerpt, user_id
	FROM links_search_source WHERE link_id = new.link_id;
END;

-- When the article goes with its link, the link is already gone and this writes nothing.
CREATE TRIGGER links_search_article_removed AFTER DELETE ON link_content BEGIN
	DELETE FROM links_search WHERE rowid = (SELECT rowid FROM links WHERE id = old.link_id);
	INSERT INTO links_search (rowid, title, address, site, author, excerpt, user_id)
	SELECT link_rowid, title, address, site, author, excerpt, user_id
	FROM links_search_source WHERE link_id = old.link_id;
END;

CREATE TRIGGER notes_search_added AFTER INSERT ON notes BEGIN
	INSERT INTO notes_search (rowid, text, user_id) VALUES (new.rowid, new.text, new.user_id);
END;

CREATE TRIGGER notes_search_changed AFTER UPDATE OF text ON notes BEGIN
	UPDATE notes_search SET text = new.text WHERE rowid = new.rowid;
END;

-- Also when the note goes with its link or its user.
CREATE TRIGGER notes_search_removed AFTER DELETE ON notes BEGIN
	DELETE FROM notes_search WHERE rowid = old.rowid;
END;
