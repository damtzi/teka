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

The largest backend stage. On save, the Worker fetches the page and extracts the readable article and metadata: title, author, published date, site name, excerpt, reading time.

- Decide where extraction runs: inline in the save request (simple, slow saves) or in a queue consumer (Cloudflare Queues, saves return at once and the article appears later). Write an ADR.
- Decide how the article is stored: a column on `links`, a separate `articles` table, or R2 for large HTML. Write it into the same ADR.
- Pick an extraction library that runs in Workers (Mozilla Readability needs a DOM: check `linkedom`, or use `HTMLRewriter`).
- The reader renders the stored article; `SavedItem` shows excerpt, author and reading time.
- States: fetching, failed (show the original link), and pages that block fetching.

Learning focus: background work on Workers (queues, `waitUntil`), sanitizing stored HTML, schema migrations with data.

### 4. Favorites and archive

ADR 7: `favorited_at`, `archived_at`. One migration, endpoints to set and clear each, and the Favorites and Archived pages (same list, different filter and sort). Archive from the reader moves to the next link and shows the Undo toast. `f` and `e` shortcuts.

Learning focus: partial updates (`PATCH`), optimistic updates in TanStack Query.

### 5. Notes

ADR 7: a `notes` table. Add, edit in place (`⌘Enter` saves, `Esc` cancels), delete from the `…` menu. The details panel lists a link's notes; the Notes page lists all notes, newest first, and opens `/links/$linkId?note=$noteId` with that note highlighted.

### 6. Folders and tags

ADR 7: `folders`, `tags`, `link_tags`, `links.folder_id`. Sidebar groups with counts, create from `+` (inline name field), rename and delete from the list header's `…` menu, the "Move to folder" menu in the details panel and the folder picker in the save popover, tags as badges with "+ Add" (type to find or create). Folder and tag pages are the list with a filter.

Learning focus: join tables and counts in SQL, D1 batches for multi-statement writes.

### 7. Search and settings

- Search: the command menu searches titles, URLs, notes, folders and tags. Start with SQL `LIKE`; consider SQLite FTS5 (D1 supports it) once articles are stored.
- Settings: profile name (email read-only, see ADR 3), the two reading switches, the shortcuts list, export as JSON, sign out. Delete account waits for a confirmation-dialog design.

## Across all stages

- Every new screen is designed and built for phone and desktop together, not desktop first and adapted later.
- Design first, code second: if a stage needs a screen state that is not in Paper, add it there and get it approved before building.
- Each stage that settles something costly to reverse proposes an ADR (stage 3 certainly).
- Each stage ends with `pnpm ds:validate`, `tsc`, tests and a short notes file in `docs/learning/` (concepts and open questions), as `AGENTS.md` asks.
- Linked Paper components that change in code get their link's `commit` updated.
