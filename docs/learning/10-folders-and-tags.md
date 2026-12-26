# Folders and tags: concepts and questions

Stage 6 of the redesign plan: a link can be in one folder and have any number of tags. ADR 7 has the data, ADR 12 the API and the names.

## Concepts

- **Many-to-many and join tables.** A link has at most one folder, so it holds the pointer: `links.folder_id`. A link can have many tags and a tag many links, so neither can hold it, and a third table holds the pairs. Standard SQL.

  ```
  links L1, L2     tags T1 databases, T2 sync     link_tags (L1,T1) (L1,T2) (L2,T1)
  ```

  The primary key is the pair, so the same tag can't be on a link twice.

- **`SET NULL` or `CASCADE`.** What the database does with rows that point at a deleted one. Delete a folder: `SET NULL` empties the pointer and the link stays. Delete a tag: `CASCADE` deletes its pairs, not the links. Standard SQL.

- **Batch.** Tagging with a new name is two writes: create the tag, attach it. A batch sends both and D1 runs all or none. Batches are common; needing one here is because D1 has no transactions that stay open between statements.

- **Find or create without a race.** "Look if it exists, then create it" fails when two requests look at the same moment. Instead we always insert, and a unique rule makes the second insert do nothing (`ON CONFLICT DO NOTHING`). Three requests at once for a new tag made one tag. Standard.

- **Normalizing.** Turn every spelling into one form before comparing: `" #Design "` becomes `design`. For tags the normal form is what we store. For folders it sits in a second column, `name_key`, next to the name as typed. Standard.

- **Uppercase is harder than A to Z.** SQLite's `lower()` and `NOCASE` don't know that "Ü" and "ü" are one letter, so our code does it. "ü" can also be stored as one character or as "u" plus two dots, which look the same; `normalize("NFC")` makes them equal. Standard Unicode.

- **Counting per folder.** A subquery counts each folder's links from an index, without touching the links themselves. `GROUP BY` gives the same numbers, but SQLite sorted twice for it. Standard; check with `EXPLAIN QUERY PLAN`.

- **When the database picks the wrong way.** For a tag's links, SQLite wanted to walk your whole library in saved order and check each link for the tag. That is fast for a tag on everything and slow for a rare one. Writing `+l.user_id` stops it from using that index. Specific to SQLite, and a test holds it in place.

- **Nested address or filter.** `/folders/F1/links` reads as "the links in this folder", and an unknown folder is a natural 404. A filter (`/links?folder=F1`) fits when it is the same list with fewer rows. It isn't here: a folder shows archived links and Home doesn't. Both styles are standard.

- **A temporary id.** A new tag shows on the link before the server knows it, so the browser gives it an id, and swaps it for the server's when the answer comes. Common with optimistic updates.

- **Who has the focus.** Choosing Rename opened the field, but the closing menu gave the focus back to its button, and the field took that for clicking away. It was found in the browser; the tests, with no real focus or animation, passed. Standard trouble with menus and dialogs.

## Decisions, and why not the others

- **Tags are always lowercase** (your pick). One rule, no second column, no duplicates. _The price:_ "CRDT" shows as "crdt".
- **One call to tag a link,** not "create, then attach". _The price:_ a `POST` on a link can also create a tag.
- **Deleting asks first,** unlike notes, which have Undo. It changes many links you can't see, and undoing it would need a list of all of them.
- **Creating and renaming wait; moving and tagging don't.** The server can refuse a name. It has no reason to refuse a move.
- **A link carries ids, not names.** Renaming a tag refreshes one short list instead of every loaded link.

## What was checked

- Tests: names, races, other users' folders and tags, cascades, cursors, query plans, the migration on an existing row, and in the app: create, rename, delete, move, tag, Undo, failures and a deleted folder.
- In the browser, locally, at 390, 768 and 1440 px in light and dark, with two tabs and with blocked requests.
- On `staging`: the migration left all 60 links and 24 articles as they were. A move reached another tab in a third of a second.

## Questions to come back to

- Renaming "js" to "javascript" when both exist is refused. Should it offer to merge them?
- After moving a link out of the folder you are in, previous and next are off, as after removing a favorite. Should they go on from where it was?
- Changes made offline wait and are sent when the connection is back, without saying so. Worth showing?
- Should tags be searchable or filterable together ("databases" and "sync")? That would be the time for a filter on `/links`.
- With many tags, should the groups collapse?
