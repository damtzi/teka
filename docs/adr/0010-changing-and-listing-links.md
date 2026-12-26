# 10. Changing and listing links over the API

- Status: Accepted
- Date: 2026-12-25

## Context

ADR 7 adds favorites and an archive as timestamps on `links`, and says which links each page shows. It leaves open how clients change those timestamps, how they ask for each list, and which address an open link has when it was opened from Favorites or Archived. These are contracts: every client and every shared address depends on them.

Options considered for changing a link:

- **A. One `PATCH /links/:id`** with only the fields to change. One endpoint that later takes a folder too.
- **B. `PUT` and `DELETE` on `/links/:id/favorite` and `/links/:id/archive`.** Safe to repeat by definition, but two endpoints per flag.
- **C. Actions, such as `POST /links/:id/archive`.** Explicit, but `POST` promises nothing about repeats, and it also takes two endpoints per flag.

Options considered for the lists: one `GET /links` with a filter parameter, or one endpoint per page.

Options considered for the address of an open link: `/links/$linkId` with the list in a search param, or one path per list (`/favorites/$linkId`).

## Decision

- **`PATCH /links/:id`** takes `{ favorited?: boolean, archived?: boolean }` and returns the updated `Link`. Being a favorite or archived is a property of a link, not a job to start; `POST /links/:id/fetch` stays an action because it queues work. A body with neither field is a 400.
- **Repeats are safe.** The client sends the value it wants, never "toggle". Setting `true` on a link that already has a timestamp keeps the first one.
- **The server sets the timestamps**, from its own clock.
- **One list endpoint per page:** `GET /links` (Home, not archived), `GET /links/favorites` and `GET /links/archived`. They share their query parameters, response, errors and implementation.
- **A cursor belongs to one list.** It holds the list's name, the date that list sorts by and the link's id. A cursor from another list is `InvalidCursor`.
- **A link has one address, `/links/$linkId`.** `?in=favorites` or `?in=archived` says which list is beside it; without it, Home.

## Consequences

- `PATCH` is the place for later edits of a link, such as its folder (stage 6) or title.
- Removing a favorite and undoing it gives it a new time, so it returns to the top of Favorites. Undoing an archive from Home is exact, because Home sorts by `saved_at`.
- `/links/favorites` and `/links/archived` sit next to `/links/:id`. They can't clash: an id is a UUID.
- A folder's or tag's list (stage 6) follows the same style with its own endpoint, such as `GET /folders/:id/links`.
- Cursors issued before this change are rejected. A tab that was open during the deploy gets new ones when it refetches.
- A favorite or archive change pushes the existing `LinkChanged` event (ADR 9).

## Added in stage 8: titles and deleting (2026-12-26)

`PATCH` can now change a link's title, and a link can be deleted. ADR 7 already says that deleting removes the link, its notes and its tags for good, and is separate from archiving.

Options considered for deleting:

- **A1. Ask first, then a real delete.** One statement, final.
- **A2. A hidden row (`deleted_at`) with Undo.** Exact and forgiving, but every list, count, search and export has to skip it, saving the same address again meets the hidden row, and a scheduled job has to clean up.
- **A3. A toast with Undo, while the browser waits before it sends the delete.** No column, but closing the tab in time keeps the link.

Options considered for a `DELETE` of a link that is already gone: 204, or 404.

Decision:

- **Option A1.** The dialog says what goes with the link. The browser can't bring a link back as it does a note, because it doesn't have the link's notes and article.
- **`DELETE /links/:id` answers 204, also when the link is already gone or is another user's** (nothing is deleted then). A repeat after a lost answer is a success, as with notes, folders and tags. Both cases answer the same, so the API never says which ids exist.
- **The database does the rest.** The article, notes and tag pairings go by cascade, and the search rows by trigger (ADR 13). The folder and the tags stay.
- **A deleted link pushes `LinkRemoved { id }`** (ADR 9). `LinkChanged` carries a status, which a deleted link doesn't have.
- **A fetch that ends after the delete writes nothing.** The article is stored only if the link still exists, in the same statement, so the queue sees no error.
- **`PATCH` takes `title`:** one line of at most 300 characters. `null`, or only spaces, removes the user's title, so the article's shows again. `POST /links` has the same limit. A fetch never writes `links.title`.

Consequences:

- A wrong "yes" can't be undone in the app. Saving the address again makes a new link with a new id, without the notes.
- Moving to A2 later means a migration and a change to every query.
- Titles stored before the limit stay as they are, and are still read.
