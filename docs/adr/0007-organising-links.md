# 7. Organising links: folders, tags, favorites, archive and notes

- Status: Accepted
- Date: 2026-12-20

## Context

The redesigned app (Paper: the Home, Favorites, Notes, Archived, Folders and tags pages) lets a user organise saved links in five ways: folders, tags, favorites, the archive and notes. Each one adds tables or columns to the `links` schema (ADR 4), and changing how they relate once real libraries use them means a data migration. The relations also decide what each page shows, for example whether an archived favorite still appears in Favorites.

Options considered for folders and tags:

- **A. At most one folder per link, any number of tags.** A folder is where a link lives; a tag is what it is about. Readwise, Pocket and Raindrop work this way.
- **B. Many folders per link.** A join table like the one for tags. Folders then behave like tags, and having both adds little.
- **C. Tags only, with saved filters in place of folders.** One idea and very flexible, but more abstract, and the sidebar no longer matches how people think of folders.

## Decision

Option A, with these rules. Every table below has a `user_id`, and uniqueness is scoped by it (ADR 3).

- **Folders.** A `folders` table, flat: no `parent_id`, so no nested folders. A link has an optional `folder_id`, and `NULL` means "No folder". Deleting a folder keeps its links and moves them to No folder (`ON DELETE SET NULL`).
- **Tags.** A `tags` table and a `link_tags` join table with `PRIMARY KEY (link_id, tag_id)`. A tag is created by typing a new name when tagging a link. Deleting a tag removes its pairings, never the links (`ON DELETE CASCADE` on the join table only). Listing a tag's links is one join through `link_tags`.
- **Favorites.** A nullable `favorited_at` timestamp on `links`, not a boolean, so the Favorites page can sort by when a link was favorited.
- **Archive.** A nullable `archived_at` timestamp on `links`, set only when the user archives a link: nothing archives automatically. An archived link leaves Home but stays in Favorites, its folder, its tags and search. Archiving is undoable and separate from deleting: deleting removes the link, its notes and its tags for good.
- **Notes.** A `notes` table. A note belongs to a whole link, not to a highlighted passage, and is deleted with its link (`ON DELETE CASCADE`). Notes are edited and deleted in place.

## Consequences

- Each page is one query on `links` with a filter: Home is `archived_at IS NULL`, Favorites is `favorited_at IS NOT NULL`, Archived is `archived_at IS NOT NULL`, a folder is `folder_id = ?`, and a tag joins `link_tags`. The Notes page queries `notes` and joins its links.
- Indexes follow the list orders, such as `(user_id, favorited_at)` and `(user_id, archived_at)`, next to the existing `(user_id, saved_at, id)`.
- A link cannot be in two folders. If that is needed later, `folder_id` moves to a join table, which means a data migration.
- Nested folders would need a `parent_id` and recursive queries. They are left out on purpose.
- Highlights (a note on a passage) would need to store a text position that survives changes to the stored article. They are a separate feature that can sit next to whole-link notes.
- Deleting a link has to delete its notes and tag pairings, which the cascades do. D1 has no interactive transactions (ADR 4), so a multi-statement change such as "create a tag and attach it" uses a batch.
