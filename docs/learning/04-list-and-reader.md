# List and reader: concepts and questions

Stage 2 of the redesign plan: Home became the list column (links grouped by day, "Load more"), `/links/$linkId` opens a link in the reader beside it, and the shell, list and reader work at phone, tablet and desktop widths. Backend: `GET /links/:id` with a typed 404.

## Concepts

- **Pathless layout routes for a shared panel.** `routes/_authed/_home.tsx` has no URL segment of its own (the `_` prefix), but it wraps `/` (`_home/index.tsx`) and `/links/$linkId` (`_home/links.$linkId.tsx`). Its component renders the list and an `<Outlet />` for the child. Moving between links swaps only the outlet, so the list keeps its scroll and its loaded pages. Standard TanStack Router; the same idea as stage 1's `_authed`, one level down.

  ```
  _authed.tsx            shell (top bar, sidebar)
  └─ _home.tsx           list column + <Outlet />
     ├─ index.tsx        /                "Select a link"
     └─ links.$linkId    /links/$linkId   reader
  ```

- **Path params that are checked before anything loads (`params.parse`).** The route decodes `$linkId` with the domain's `LinkId` schema, the same one the API uses. If it is not a UUIDv7 it throws the router's `notFound()`, so the reader shows "Link not found" and no request goes out. The parsed value is typed as `LinkId`, not `string`, everywhere after. Standard TanStack Router; using the Effect Schema for it is this project's choice (one schema for both ends).

  ```ts
  params: {
  	parse: ({ linkId }) => {
  		const id = Schema.decodeUnknownOption(LinkId)(linkId);
  		if (Option.isNone(id)) throw notFound();
  		return { linkId: id.value };
  	};
  }
  ```

- **Loaders and `notFoundComponent`.** A route's `loader` runs before its component renders, so the component never sees a half-loaded link. Here it calls `queryClient.ensureQueryData(...)`: it returns the cached link if the list already has it (no request), or fetches it. When the API answers 404 (`LinkNotFound`), the loader throws `notFound()`, and the router renders the route's `notFoundComponent` in the same place. `errorComponent` covers anything else (network down). Standard TanStack Router with TanStack Query.

- **A typed 404 from `HttpApi` to the screen.** The contract declares `error: LinkNotFound.pipe(HttpApiSchema.status(404))`. The typed client decodes the 404 back into a `LinkNotFound` value, `getLink` keeps it and maps the other failures to `LinkUnavailable`, and the loader checks the tag with `Predicate.isTagged(error, "LinkNotFound")`. No status codes in the UI code. Specific to Effect's `HttpApi` (ADR 5).

- **Search params as state (`validateSearch`).** Focus mode is `?focus=1`, not React state, so a reload or a shared address keeps it, and the back button undoes it. `validateSearch` turns the raw query into a typed `{ focus?: 1 }` and drops anything else. Components read it with `useSearch` and change it with `navigate({ search })`. Standard TanStack Router; "put UI state in the URL when it should survive a reload" is a common rule.

- **Seeding a query from another query (`initialData`).** The reader's query (`["links", userId, "link", id]`) starts with the link from the list's cached pages, with the list's timestamp, so opening a row is instant and still refetches when stale. Keyed under `["links", userId]`, so saving a link invalidates both. Standard TanStack Query.

- **Breakpoints in CSS, a hook only where the component changes.** Most of the responsive layout is classes: `hidden lg:flex` shows the reader pane from `lg` up, `max-md:hidden` hides the top bar on phones while a link is open, `size-9 md:size-7` grows touch targets on phones. A hook (`useIsMobile`, `useIsDesktop`) is used only where a different component renders: the Save link bottom sheet instead of the popover, the details sheet instead of the side panel. Standard Tailwind; the "hook only where the component changes" rule is in `DESIGN.md`.

  ```tsx
  <div className={open ? "hidden lg:flex" : "flex"}>…list…</div>
  ```

- **`useSyncExternalStore` for browser state.** `useMediaQuery` subscribes to `matchMedia` with React's `useSyncExternalStore`, which reads the current value during render, so the first render is already right (shadcn's `useIsMobile` uses an effect, so its first render is always "desktop"). Standard React 18+.

- **Keyboard shortcuts that stay out of the way.** `j`, `k`, `Esc` and `⇧F` are `keydown` listeners on `window`, like stage 1's `/`. `ignoreShortcut` (`lib/keyboard.ts`) skips them while typing in a field, with a modifier held, or while a dialog or menu is open, so `Esc` closes the sheet first and the link only on the next press. Every shortcut also has a visible Button, with the key in its tooltip. Common practice.

- **Base UI's `render` for links that look like Buttons.** "Back to Home", "Open original" and the reader's close are links (they navigate), styled by `<Button>`: `<Button nativeButton={false} render={<Link to="/" />}>`. `nativeButton={false}` tells Base UI the element is not a `<button>`, so it doesn't add button-only attributes. Specific to Base UI.

## Questions to come back to

- Should previous and next work across all links, not only the pages loaded so far? Today `j` at the end of the loaded pages loads the next page; a link opened by its address that is not in the loaded pages has neither.
- Should "Load more" become infinite scroll once lists are long, or stay a Button (owner's choice for now)?
- The list's dates ("2h ago") are computed at render and don't tick. Worth a timer, or fine since any navigation re-renders?
- The details panel's open state is per page view. Should it be remembered (a cookie, like the sidebar), or go in the URL like focus mode?
- When the Worker is down, a full reload shows the root's "Couldn't reach Teka" line, not the shell. Should the shell render with a banner instead?
- `SavedItem` in Paper shows excerpt, author and reading time. Stage 3 adds them to the code; link the Paper component then.
