# Favorites and archive: concepts and questions

Stage 4 of the redesign plan: a link can be a favorite or archived, from its row, the reader or the keyboard (`f`, `e`), with Undo. ADR 7 has the data, ADR 10 the API.

## Concepts

- **Partial update (`PATCH`).** The request holds only what changes; everything else stays. `PUT` would mean "make it exactly this". Standard HTTP.

  ```
  PATCH /api/links/01a2…   { "archived": true }   → 200, the whole link
  ```

- **Idempotency.** Doing it twice gives the same result as once, so a repeated request is harmless. "Set archived to true" is idempotent, "toggle" is not. `PATCH` doesn't promise it, so the SQL does: `COALESCE(archived_at, now)` keeps the first date. Standard.

- **Dates instead of booleans.** `archived_at` says whether and when in one column: `NULL` means no. The Archived page needs the "when" to sort. Common practice. The server's clock sets it, because a device's clock can be wrong.

- **Adding columns to a table with data.** `ALTER TABLE links ADD COLUMN archived_at TEXT` changes the table's description, not its rows; old rows read as `NULL`. That is already true for them, so there is no backfill, unlike `status` in stage 3a. The old code keeps working, since it never reads the new columns. Standard.

- **A cursor belongs to one order.** A cursor is a bookmark: "continue after this date and id". Home sorts by saved date and Favorites by favorited date, so a Home bookmark is meaningless in Favorites. The cursor now holds its list's name, and the wrong list answers 400. Naming the list is Teka's; keyset pagination is standard.

- **Checking a query plan.** `EXPLAIN QUERY PLAN` says how SQLite will run a query. A test checks that each list reads its index and never sorts (`TEMP B-TREE`). Standard tool.

- **Optimistic update and rollback.** The row disappears at once, and comes back if the server can't save it. Standard in TanStack Query (`onMutate`, `onSettled`).

  ```
  press e → row gone → PATCH fails → row back, "Couldn’t archive. Try again."
  ```

- **Placing a link instead of restoring a snapshot.** The usual rollback restores a copy of the list. With two quick changes that both fail, the second copy already misses the first link. So `placeLink` puts one version of one link where it belongs in every loaded list. The change, the rollback and the server's answer all use it. Specific to Teka, for a problem every snapshot rollback has.

- **Three ways old data can overwrite a change.** A refetch already on its way is cancelled first. A live push that arrives meanwhile is skipped. Changes are sent one at a time (`scope`), so `f` `f` can't arrive swapped. When the last change is done, the lists refetch once. The first is standard, the others depend on having pushes and quick keys.

- **Write the reason before the risky part.** When Cloudflare stops a job for using too much CPU, no code runs afterwards to say so. Each fetch first notes `too_heavy` on the link and replaces it if it gets to the end; what is left at the end is the truth. The same idea as a write-ahead log in databases.

## What was checked

- Tests: both dates and their undo, repeats, another user's link, paging with equal times, a cursor from the wrong list, the migration on an existing row, order and rollback with quick changes, pushes during a change, and the keys and Undo in the app.
- In the browser, locally, at 390, 768 and 1440 px in light and dark: rows, reader, Undo, two tabs, and a stopped Worker.
- On `staging`: the migration kept all 42 links that were there, and favorite, archive, Undo and two tabs worked. Five of 14 new links ended as "Too heavy to fetch".
- Found this way: when the Worker was down, the refetch after a failed change replaced the whole list with an error. A list that is already loaded now stays on screen.

## Questions to come back to

- Saving a link that is in the archive says "You already saved this link", but Home doesn't show it. Offer "Move to Home" there?
- Undoing "remove from favorites" gives a new date, so the link returns at the top. Worth keeping the old date?
- A new value in a shared schema, such as `too_heavy`, can't be read by a tab that was open during the deploy: its list fails until it is reloaded. Should the client accept unknown values?
- Home skips archived links while reading its index. With thousands of archived links, an index on only the others (`WHERE archived_at IS NULL`) would read fewer rows.
- Should `f` and `e` work on a row that has focus but isn't open?
