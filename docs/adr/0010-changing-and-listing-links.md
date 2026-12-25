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
