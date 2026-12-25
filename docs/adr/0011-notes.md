# 11. Notes as their own resource

- Status: Accepted
- Date: 2026-12-25

## Context

ADR 7 decides that a note belongs to a whole link, is deleted with it, and is edited and deleted in place. It leaves open how clients reach notes over the API, what a note may contain, and which address an open note has. These are contracts, and stored text can't be reinterpreted freely later.

Options considered for the API. All need `GET /notes` for the Notes page.

- **A. Nested:** everything under `/links/:id/notes`. Shows the relation, but a note's id is unique by itself, so the link in the address of an edit adds only one more thing to check.
- **B. Top-level:** `/notes` and `/notes/:id`, with one link's notes as `GET /notes?link=`.
- **C. A mix:** list and create under the link, edit and delete at `/notes/:id`.

Options considered for the content: plain text, Markdown (rendered and sanitized), or rich text from an editor.

## Decision

- **Option B.** A note has its own page, its own address and later a place in search and export, so it is a resource of its own: `GET /notes`, `POST /notes`, `PATCH /notes/:id`, `DELETE /notes/:id`.
- **`GET /notes?link=` lists one link's notes.** ADR 10 gives each list its own endpoint, because Home, Favorites and Archived each have their own order. The rule behind it: a list with its own order gets its own endpoint, and the same list with fewer rows is a filter. The cursor holds the link it was made for, so one from another list is `InvalidCursor`.
- **Plain text**, trimmed, 1 to 10,000 characters, shown as typed.
- **The client makes the id** (a UUIDv7) and sends it with `POST`. A note has nothing else that is unique, so a `POST` repeated after a lost answer would otherwise save it twice. Repeating it with other text updates the note: the last text the user saved wins.
- **The server sets the dates**, as in ADR 10, with one exception: undoing a delete sends the note again with the dates the server gave it. A delete is a real delete, with no hidden rows.
- **Deleting is safe to repeat:** a note that is already gone, or another user's, also answers 204.
- **Notes are listed by when they were written**, newest first. `edited_at` is stored and shown, never sorted by.
- **A change pushes `NoteChanged { linkId }`** (ADR 9).
- **The address of a note is `/links/$linkId?note=$noteId`.** ADR 10's `?in=` gains `notes`: the Notes list beside the link.

## Consequences

- Moving to Markdown later needs no data migration, only rendering and sanitizing, but old notes with `*` or `#` may look different.
- The `id` in a note's `POST` could belong to another user's note. That answers 409 `NoteIdTaken` and changes nothing.
- A client could send false dates when it restores a note. They only order that user's own notes.
- Every list of links counts each row's notes with a subquery on an index. A `GROUP BY` join would read the whole library for every page.
- Folders and tags (stage 6) should apply the same rule to their lists of links: ADR 10 suggested `GET /folders/:id/links`, but a folder sorted by saved date is Home's list with fewer rows.
