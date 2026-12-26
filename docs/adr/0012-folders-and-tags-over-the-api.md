# 12. Folders and tags over the API

- Status: Accepted
- Date: 2026-12-26

## Context

ADR 7 decides how folders and tags relate to links: at most one folder per link, any number of tags, and deleting either never deletes a link. It leaves open how clients list, change and name them. These are contracts, and stored names can't be tightened later without merging what already exists.

Options considered for the links in a folder or with a tag:

- **A. Their own endpoints:** `GET /folders/:id/links` and `GET /tags/:id/links`.
- **B. A filter on Home's list:** `GET /links?folder=`. Combined filters would come for free, but none are planned, and search is separate.

Options considered for when two names are the same: as typed but compared without case, tags stored in lowercase, or "Design" and "design" as two names.

Options considered for tagging a link:

- **A. One call with the name,** and the server finds or creates the tag.
- **B. Two calls:** create the tag, then attach it by id. Each does one thing, but the second can fail and leave a tag on no link.
- **C. The whole list of tags** in `PATCH /links/:id`. Two tabs can undo each other's changes.

Options considered for deleting: a confirmation dialog, deleting at once with Undo, or a hidden row (`deleted_at`).

## Decision

- **Option A for the lists.** An unknown folder or tag, or another user's, is a 404. Both include archived links (ADR 7), are ordered by `saved_at` like Home, and share its query parameters and response. ADR 11's rule (the same list with fewer rows is a filter) doesn't apply: Home hides archived links, so a folder is not Home with fewer rows.
- **Tag names are lowercase, always.** What the user types is trimmed, inner spaces become one, a leading `#` is dropped and the rest is lowercased before anything is compared or stored, so "Design" is "design". One tag per name and user. 1 to 30 characters.
- **Folder names are kept as typed** and compared without case: "design" is refused when "Design" exists. 1 to 50 characters. A second column, `name_key`, holds the lowercase name with a unique index on it, like `links.normalized_url`.
- **Our code lowercases, not SQLite.** `COLLATE NOCASE` and `lower()` only know A to Z, so "Über" and "über" would be two names. Accents stay: "über" and "uber" are different.
- **Option A for tagging:** `POST /links/:id/tags` with `{ name }` finds or creates the tag and attaches it, in one D1 batch, so both happen or neither. `DELETE /links/:id/tags/:tagId` takes it off. Both answer with the link and are safe to repeat.
- **A tag can also be created by itself,** with `POST /tags`, for the sidebar's `+`. This adds to ADR 7, where a tag only came from tagging a link. A tag on no link stays until it is deleted.
- **A link's folder changes through `PATCH /links/:id`** with `folderId`, where `null` means No folder (ADR 10). Saving a link takes an optional `folderId`.
- **A link carries ids, not names:** `folderId` and `tagIds`. The names come from `GET /folders` and `GET /tags`, which aren't paged, so a rename refreshes one small list.
- **Counts are computed when asked,** with archived links included, so a count matches its list. No counter columns.
- **Deleting asks first** and is final. It changes many links the user can't see, so the dialog says what happens to them.
- **Live events (ADR 9):** moving and tagging push `LinkChanged`. Creating, renaming and deleting push `FolderChanged { id }` or `TagChanged { id }`.
- **Addresses:** `/folders/$folderId` and `/tags/$tagId`. An open link has `?in=folder-<id>` or `?in=tag-<id>` for the list beside it (ADR 10).

## Consequences

- "CRDT" and "iOS" become "crdt" and "ios", and the typed form is not kept. Allowing capitals later would only affect new tags.
- Renaming to a name that exists is a 409 and never merges. Merging tags would be a feature of its own.
- Counting reads one index entry per filed or tagged link each time the sidebar loads. If that becomes slow, counter columns are a migration, not a change of contract.
- A tag's list reads the tag's links and sorts them, so its cost follows the size of the tag. SQLite would rather walk the user's whole library in saved order; the query is written to prevent that.
- Moving the lists to a filter later would only change the API and the web app, not the data.
- The confirmation dialog can be used again for "Delete account" (stage 7).
