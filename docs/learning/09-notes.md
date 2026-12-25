# Notes: concepts and questions

Stage 5 of the redesign plan: a link can have notes, written beside its article and listed on the Notes page. ADR 11 has the decisions.

## Concepts

- **One-to-many and foreign keys.** One link has many notes, so each note points to its link: `notes.link_id`. The database refuses a note whose link doesn't exist, and `ON DELETE CASCADE` deletes the notes with the link. The relation is stored once but read both ways. Standard SQL.

  ```
  links  L1 "Local-first software"
  notes  N1 → L1 "The seven ideals…"     N2 → L1 "Compare with Automerge"
  ```

- **Nested or top-level resources.** `/links/L1/notes/N1` says who owns the note, `/notes/N1` only which note. The test we used: can you name the thing without its parent? A note's id is unique, so yes. Both styles are standard REST, and the tables are the same either way.

- **A filter, or another list?** `/notes?link=L1` is the list of all notes with some rows left out, in the same order. Favorites is not that: it sorts by another date. So a list with its own order gets its own address, and the same list with fewer rows is a filter. Our rule, on top of a standard idea.

- **Making a create safe to repeat.** You press Save, the server saves, and the answer gets lost. Press Save again and you have two notes, unless the server can tell it is the same one. So the browser makes the id and sends it, and the second request finds the first note. Often called an idempotency key; standard.

  ```sql
  INSERT INTO notes (id, …) … ON CONFLICT (id) DO UPDATE SET text = excluded.text
  ```

  `DO UPDATE`, not `DO NOTHING`: you may have changed the text before trying again.

- **Counting per row.** `(SELECT COUNT(*) FROM notes WHERE link_id = l.id)` runs once for each link on the page, on an index. Joining the tables and using `GROUP BY` gives the same numbers, but SQLite's plan showed that it groups and sorts every link you have before taking 50. Standard SQL; check with `EXPLAIN QUERY PLAN`.

- **State in the URL.** `?note=N1` says which note is highlighted. The screen follows the address, so a reload, the Back button and a shared address all work. Standard.

- **State outside React.** What you are writing lives in a small store (`drafts.ts`), not in the component, because the component goes away when you open another link. `useSyncExternalStore` is React's hook for reading such a store. Standard React.

## Decisions, and why not the others

- **Saving waits, deleting doesn't.** A failed `f` costs one key press; a failed note could cost a paragraph. So the editor stays open until the server has the text, and only deleting shows at once.
  - _The price:_ a short "Saving…", and an unsaved draft is still lost on reload.
- **Undo sends the note again**, with its id and its old dates.
  - _Not a `deleted_at` column:_ every query from now on would have to skip those rows.
  - _Not a confirmation dialog:_ an extra step for every delete.
  - _The price:_ the server accepts dates from the browser in this one case.
- **Plain text.** Nothing to render or clean. Markdown can come later without changing stored notes.
- **A new push, `NoteChanged`,** so other tabs refetch notes and counts, not the article.

## What was checked

- Tests: repeats, dates, another user's notes and ids, paging, the cascade, the query plans, and in the app: add, cancel, edit, delete, Undo, failures, drafts, and moving from note to note.
- In the browser, locally: the main flows at 1440 px, the Notes page and an open note at 390 px, an open note at 768 px. Light and dark were both seen at 1440, only light at 390 and 768.
- On `staging`: the migration kept all 56 links, and notes, Undo and two tabs worked. A change reached another tab in under a third of a second.

## Questions to come back to

- Should an unsaved draft survive a reload (`localStorage`)?
- Two tabs editing the same note: the last one to save wins, silently. Worth a warning?
- After deleting the highlighted note, `j` and `k` do nothing if its link has no other note. Should they go on from where it was?
- Should addresses in a note be clickable? That is possible without Markdown.
- Stage 6: is a folder's list a filter on `/links`, or its own endpoint, by the rule above?
- After `Esc` or Save, keyboard focus goes back to the page, not to the note. Better for shortcuts, worse for people who move with Tab.
