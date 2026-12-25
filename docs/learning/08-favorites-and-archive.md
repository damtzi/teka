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

## Decisions, and why not the others

ADR 10 records the first three as rules; this is the reasoning.

- **Changing a link: one `PATCH /links/:id`.** Being archived is a property of a link, like its title, so changing it is an edit. A folder (stage 6) becomes one more field, not another endpoint.
  - _Not `PUT` and `DELETE` per flag_ (`/links/:id/archive`): safe to repeat by definition, which is its real advantage, but two endpoints for every flag, and `DELETE …/archive` reads like deleting something. We get the same safety with `COALESCE`. It fits better when each flag has its own rules or permissions.
  - _Not actions_ (`POST /links/:id/archive`): the most explicit, and it matches `/fetch`. But `/fetch` starts work, while this only sets a value. The web code keeps the explicit names instead (`setArchived`, `setFavorite`).
  - _The price:_ the endpoint can slowly collect unrelated fields, and an empty body needs its own rule (400).

- **Lists: one endpoint per page** (`/links/favorites`, `/links/archived`). Each has a clear name and one fixed order.
  - _Not one list with `?view=`:_ this was close. It is one endpoint, but its order would silently depend on a parameter. The main argument against separate endpoints was repetition, and that went away: they share their schemas and one query function.
  - _The price:_ folders and tags each need their own list endpoint later.

- **Address of an open link: `/links/$linkId?in=favorites`.** A link keeps one main address wherever you opened it, and stage 5's `?note=` has one route to build on.
  - _Not `/favorites/$linkId`:_ the path would show where you are, but the same link would have several addresses, and each list would need its own reader route.
  - _The price:_ the sidebar and the list have to read a search param.

- **Dates come from the server.** One clock, so the order is always right.
  - _Not from the client:_ a device with a wrong clock would put links in the wrong place. Sending the date only pays off for changes made offline, which Teka doesn't have.
  - _The price:_ undoing "remove from favorites" gives a new date.

- **Optimistic, by placing one link in the lists.**
  - _Not waiting for the server:_ the simplest, but every `f` and `e` would lag by a round trip.
  - _Not restoring a snapshot:_ less code and fine for one change at a time, but wrong when two quick changes both fail. `e` `e` is a normal way to clear a list.
  - _The price:_ the browser has to know each list's rule and order, which the server knows too. If one changes, so must the other (`dateIn` in `place-link.ts`, `list` in `LinksD1.ts`).

- **Other tabs: reuse the `LinkChanged` push.**
  - _Not a new kind of event:_ it would spare another tab from refetching the open article's text, too little to justify one more kind.

- **Archiving in Favorites keeps the link open.** Moving on makes sense when the link leaves the list you are looking at. An archived favorite stays in Favorites (ADR 7), so jumping away would be surprising.
  - _Not always moving to the next link,_ which was the first plan: one simple rule, but wrong for this list.

- **"Too heavy": a note before each try.**
  - _Not recording only that a site was down:_ it saves one small write per fetch, but if the first try finds the site down and the later ones are stopped, it blames the site.
  - _Not carrying the reason in the queue message:_ a retried message can't be changed, so we would have to send new ones and count the tries ourselves.
  - _The price:_ anything else that stops a try halfway gets the same label.

- **Retries stay 30 seconds apart.**
  - _Not a growing delay:_ the usual advice, and better for a site that is down for some minutes. But the link would say "Fetching article…" for over ten minutes, and it can't help tries stopped by the CPU limit, today's main failure: no code runs to ask for a longer wait.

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
