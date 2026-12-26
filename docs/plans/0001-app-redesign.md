# Plan: build the app redesign

The designs are done in Paper (file "Teka"). This plan builds them in stages. Each stage ships something usable, ends with a commit, and is small enough for one session.

## Where things are

- **Designs.** Paper pages, all in light and dark: App shell (the chosen layout), Home, Favorites, Notes, Archived, Settings, Folders and tags. Sign in and Sign up are already built. "Current app" and "Design system" are reference only.
- **Paper components** mirror the code in `apps/web/src/components/ui` and are linked to it: AppSidebar, TopBar, SavedItem, NoteItem, Note, SaveLinkPopover, CommandDialog, SettingsRow and the shadcn ones. Read a component's code in Paper (`get_jsx_component`) before building the screen that uses it.
- **Code.** All needed shadcn components are installed, on `DESIGN.md`'s roles, with meta files: Sidebar, Command, Kbd, Popover, Badge, Switch, Textarea, Sonner, Item, Empty, Field, Input, Card, Alert, DropdownMenu, Avatar, Separator. `DESIGN.md` describes the shell (Layout) and has the `surface-frame` role.
- **Decisions.** ADR 6 (design system), ADR 7 (folders, tags, favorites, archive, notes). Read both before stage 3.
- **Backend today.** `links` table (`id`, `user_id`, `url`, `normalized_url`, `title`, `saved_at`), `LinksApi` with `save` and `list` (cursor pages), `Links` service in `packages/domain`, D1 implementation in `apps/server/src/LinksD1.ts`.

## Stages

### 1. App shell on today's data

Frontend only. The signed-in layout (`routes/_authed.tsx`) becomes the shell from `DESIGN.md`'s Layout:

- `SidebarProvider` with `variant="inset"`, the top bar (logo, search trigger, "Save link"), the main panel.
- Sidebar: Home, Favorites, Notes, Archived as links (the last three go to placeholder pages that say "Coming soon"), Settings, the account at the bottom with Sign out in its menu. Folders and Tags groups are hidden until stage 6.
- "Save link" opens the popover (`SaveLinkPopover` in Paper) and uses the existing `save` endpoint. No folder picker yet.
- `Toaster` mounted once in the root layout.
- Remove the placeholder base styles from `styles.css` and the `p-4` in `_authed.tsx`, and the `<button>`, `<input>`, `<label>` entries they leave in `ds-baseline.json`.

Done when: signed in, the app shows the shell in light and dark; saving from the popover works and shows errors inside it; `pnpm ds:validate` passes.

### 2. Home list, reader route and the responsive layout

- Responsive from the start: the shell (top bar, sidebar, main panel, save popover, search), the list and the reader are designed in Paper and built for phone, tablet and desktop widths together. `DESIGN.md` gains a Responsive section (breakpoints, what each region does at each width, touch targets).
- Unfinished pages (Favorites, Notes, Archived, Settings) stay in the sidebar as "coming soon" until their stage builds them.
- Home stays a single list column.
- Home is the list column (`SavedItem` rows grouped by date: Today, Yesterday, Earlier) from `list`, with "Load more" or infinite scroll.
- `/links/$linkId` opens a link: toolbar (close, previous, next, open original, details panel toggle, focus mode), and the details panel with what exists (source, saved date). The article area shows "Reader view comes in stage 3" and a link to the original.
- New endpoint `GET /links/:id` (404 when it is not the user's).
- Keyboard: `j`/`k` move through the list, `/` opens search (reuse stage 1's `SearchMenu`, no second command menu or `/` handler), `Esc` closes. On touch, the same actions have visible controls.
- Reuse `AppSidebar`'s `showGroups` switch: Folders and Tags stay hidden until stage 6.
- Focus mode: `⇧F`, hides the shell; kept in the URL as `?focus=1`.

Learning focus: nested routes and search params in TanStack Router; a `GET` by id with a typed 404 in `HttpApi`; responsive layout with Tailwind breakpoints.

### 3. Fetching articles (reader mode)

The largest backend stage, in two parts. ADR 8 records where extraction runs and how articles are stored.

#### 3a. Fetching in the background

On save, the link is stored with the status `pending` and a message goes on a Cloudflare Queue. A queue consumer fetches the page, extracts the readable article and its metadata (title, author, published date, site name, excerpt, reading time) and stores them in `link_content`. Saving returns at once.

- A migration adds the status to `links` (with a backfill for existing links) and creates `link_content`.
- The queue, its consumer and a dead-letter queue in `alchemy.run.ts`. Transient failures retry with backoff; when retries run out, the link is `failed`.
- One extractor per kind, chosen from the URL. Only `article` in this stage.
- One Effect service reads and writes article bodies, so they can move to R2 later.
- `Link` in the API gains the status, a failure reason, excerpt, author and reading time. The body comes from its own endpoint, never from the list.
- `POST /links/:id/fetch` resets a failed or blocked link and queues it again (Retry).
- Web: `SavedItem` shows excerpt, author and reading time, and a fetching, failed or blocked state with Retry. The reader renders the stored article, and its fetching, failed, blocked and too large states.
- The list refetches after a save, on window focus, and while a row is pending (short, bounded polling).

Done when: saving a real article shows the row at once as fetching, then the article in the reader; a blocked site shows the error with Retry; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: queues, consumers, retries and dead-letter queues, idempotency, migrations with existing data, sanitizing stored HTML.

#### 3b. Live updates

ADR 9 records the decisions. A Durable Object per user holds the open tabs' WebSockets (with hibernation, so idle sockets cost nothing), connected at `GET /api/live` with the session cookie. When the consumer settles a link, or a save or Retry changes one, it tells the user's Durable Object, which pushes "link X changed" to the web app, and the web app refetches that link. On every reconnect the app refetches its links. The polling from 3a goes away, with no fallback poll and no "connection lost" indicator.

Done when: a link saved in one tab turns ready in another tab without a reload or polling.

Learning focus: Durable Objects, WebSockets and hibernation, push versus polling.

### 4. Favorites and archive

ADR 7: `favorited_at`, `archived_at`. ADR 10: `PATCH /links/:id` changes them, `GET /links/favorites` and `GET /links/archived` list them, and an open link keeps the address `/links/$linkId`, with `?in=favorites` or `?in=archived` for the list beside it.

- One migration, and the Favorites and Archived pages (same list, different filter and sort).
- Archive from the reader shows the Undo toast and moves to the next link, or the previous one at the end of the list. In Favorites the link stays open, because it stays in that list.
- `f` and `e` act on the open link. Rows have a heart and an archive Button on hover or focus, and a `…` menu on touch.
- Two fixes from the first deploy: a fetch stopped by the CPU limit says so ("Too heavy to fetch"), and ADR 8 states the fixed retry delay.

Done when: favorite, archive and Undo work from the list, the reader and the keyboard; a failed change rolls back; another tab sees the change; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: partial updates (`PATCH`), optimistic updates in TanStack Query.

### 5. Notes

ADR 7: a `notes` table. ADR 11: notes are plain text at `/notes`, with `?link=` for one link's notes.

- The details panel (a bottom sheet below `lg`) lists a link's notes above its details. Add, edit in place (`⌘Enter` saves, `Esc` cancels), delete from the `…` menu with Undo. The editor stays open until the note is saved, so a failed save keeps the text.
- The Notes page lists all notes, newest first, and opens `/links/$linkId?in=notes&note=$noteId` with that note highlighted. `j` and `k` move from note to note.
- Rows in every list say how many notes a link has.
- Saving a link that is in the archive says so, and offers to open it there.

Done when: add, edit, delete and Undo work from the panel and the sheet; a note opens highlighted from the Notes page; another tab sees the change; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: one-to-many relations, nested and top-level resources, counting in SQL, state in the URL.

### 6. Folders and tags

ADR 7: `folders`, `tags`, `link_tags`, `links.folder_id`. ADR 12: `/folders` and `/tags` with their lists of links, name rules, and tagging in one call.

- Sidebar groups with counts, alphabetical. `+` creates a folder or tag with an inline name field; rename and delete are in the list header's `…` menu. Deleting asks first.
- Folder and tag pages are lists like Home, with archived links among the others, marked "Archived". Favorites marks them too.
- The details start with the folder and the tags. One picker for both: type to find, or create. In a popover from `md`, in the sheet on phones.
- The save form has a folder picker, and starts with the folder being viewed.

Done when: create, rename, delete, move, tag and untag work from the panel and the sheet; counts follow; a failed change rolls back; another tab sees the change; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: join tables and counts in SQL, D1 batches for multi-statement writes.

### 7. Search and settings

#### 7a. Search

ADR 13: SQLite FTS5 with trigrams, kept up to date by triggers, and `GET /search?q=`.

- The search menu finds links (title, address, site, author, excerpt) and notes on the server, from three characters, and folders and tags in the browser from the first.
- Folders and tags come first, then links, then notes, with the matches marked. Archived links say so.
- A link opens beside Home, or beside Archived when it is archived. A note opens on its link, highlighted.
- Article bodies are not searched. They can become a third index later.

Done when: a title, part of an address, an author, a note, a tag and a folder are found; `"`, `c++` and `AND` are safe; a rename or delete shows in the next search; the keyboard works throughout; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: full-text indexes, tokenizers, triggers, ranking, escaping a query language.

#### 7b. Settings

ADR 14: preferences per browser, the export format, and how an account is deleted.

- Profile name (email read-only, see ADR 3), and sign out.
- Two switches, kept in the browser: "Open links in the reader" and "Show the details panel". With the first one off, a click opens the original site, and rows get "Open in reader".
- The shortcuts list, from the same list in code that the keys and tooltips use. Hidden on phones.
- Export as JSON, made in the browser, without article text.
- Delete account with the `ConfirmDialog`, which asks for the password.

Done when: a rename shows in the sidebar; the switches change what a click does and whether the panel opens; the exported file matches the library; deleting an account removes every row of that user and none of another's, and its other tabs go to the sign-in page; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: where preferences live, data portability, re-authentication, cascades and all-or-nothing deletes.

### 8. Edit and delete a link

ADR 10 (its addition): `PATCH /links/:id` takes a title, and `DELETE /links/:id` removes a link for good.

- The title is edited in place in the reader. Enter or clicking away saves, `Esc` cancels, and empty goes back to the page's own title. It shows at once and goes back if saving fails.
- Deleting asks first and says what goes with the link. After it, the reader moves to the next link.
- The reader's toolbar and each row have a pencil and a trash Button. They are in a `…` menu in the reader on phones, and on rows on touch screens. `r` edits the title; deleting has no shortcut.
- A link deleted in another tab says so in the reader, and keeps the text of an unsaved note.

Done when: a new title is found by search; an emptied one goes back to the page's; a delete removes the article, notes, tag pairings and search rows of that link only, also while it is being fetched; counts follow; another tab sees both; all checks pass at 390, 768 and 1440 px, light and dark.

Learning focus: `DELETE` and idempotency, hard and soft deletes, races between a delete and a background job.

## Across all stages

- Every new screen is designed and built for phone and desktop together, not desktop first and adapted later.
- Design first, code second: if a stage needs a screen state that is not in Paper, add it there and get it approved before building.
- Each stage that settles something costly to reverse proposes an ADR (stage 3 certainly).
- Each stage ends with `pnpm ds:validate`, `tsc`, tests and a short notes file in `docs/learning/` (concepts and open questions), as `AGENTS.md` asks.
- Linked Paper components that change in code get their link's `commit` updated.
