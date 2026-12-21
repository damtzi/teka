# App shell: concepts and questions

Stage 1 of the redesign plan: the signed-in layout became the app shell from `DESIGN.md` (top bar, inset sidebar, main panel), saving moved into the top bar's popover, and the pages that don't exist yet say "coming soon". Frontend only.

## Concepts

- **Layout routes.** In TanStack Router, a file like `routes/_authed.tsx` wraps every route under `routes/_authed/`. Its component renders the shell once, and `<Outlet />` is where the child page goes, so moving from Home to Favorites swaps only the panel. The `_` prefix means the layout adds no URL segment: `_authed/favorites.tsx` is `/favorites`. Its `beforeLoad` guard runs before every child. Standard in TanStack Router; Next.js and Remix call these layouts.

  ```tsx
  // routes/_authed.tsx
  component: () => (
  	<Shell>
  		<Outlet />
  	</Shell>
  );
  // routes/_authed/favorites.tsx → /favorites, rendered inside <Shell>
  ```

- **Mutations in TanStack Query.** A query reads (`useInfiniteQuery(listLinksQuery)`); a mutation writes (`useMutation({ mutationFn })`). The mutation tracks `isPending` and `error` for you, and on success you tell the cache what changed. Here `onSuccess` closes the popover, shows a toast and invalidates `["links", userId]`, so Home refetches. Standard TanStack Query.

  ```ts
  const save = useMutation({
  	mutationFn: (url: string) => runtime.runPromise(saveLink({ url, title: "" })),
  	onSuccess: () => queryClient.invalidateQueries({ queryKey: ["links", userId] })
  });
  save.mutate("https://example.com");
  ```

- **How the popover reaches the `save` endpoint.** Three layers, each with one job. `SaveLinkPopover` (in `components/ui`) only draws the field, the button and the error. `SaveLink` (in `features/links`) owns the draft and the mutation. `saveLink` (an Effect) decodes the URL, calls the typed `HttpApi` client and turns every failure into `SaveLinkFailed` with a message for the user, except `Unauthorized`, which `router.tsx` handles by sending the user to sign in. React narrows the error with `Predicate.isTagged(save.error, "SaveLinkFailed")` (ADR 5). Splitting the drawing from the data is common practice ("presentational and container components"); the Effect boundary is this project's (ADR 5).

- **Errors where the action happened, confirmations in a toast.** A failed save keeps the popover open with the message under the field, because the user has to fix something. A successful one closes it and shows "Link saved", which goes away on its own. The meta files encode this (`sonner.meta.ts`, `alert.meta.ts`). A common UX rule.

- **Controlled components.** `SaveLinkPopover` takes `open`, `url` and `error` as props and reports changes through `onOpenChange` and `onUrlChange`, instead of keeping its own state. The parent decides, for example, to clear the last error when it reopens. Standard React.

- **A component that renders as another (`render`).** Base UI's `render` prop lets the sidebar's `SidebarMenuButton` _be_ a router `<Link>`, and the dropdown's trigger _be_ a `SidebarMenuButton`. You get one element with both behaviours: a real link (open in a new tab, shows its URL) that looks like a menu row. Specific to Base UI (Radix calls it `asChild`).

- **Global keyboard shortcuts.** `/` opens search through a `keydown` listener on `window`, skipped while typing in a field so `/` still types. Removing the listener in the effect's cleanup avoids duplicates. Standard DOM; stage 2 adds more shortcuts the same way.

- **Fixing a component vs. restyling it at the call site.** The inset layout needed changes inside `sidebar.tsx` (232px, frame background, the panel's hairline, no top gap). The lint rule `shadcn/no-restyle` lets call sites change layout only, so the look is fixed once in the component, not patched where it's used. Specific to this project (ADR 6).

## Questions to come back to

- Should the shell grow a mobile layout of its own? Below 768px the sidebar becomes a sheet (shadcn's default) with a trigger in the top bar, but Paper has no mobile design.
- Should the popover's draft survive a reload (for example in `sessionStorage`)? Today it survives closing, not reloading.
- When search exists (stage 7), should `/` work while the save popover is open?
- Do the "coming soon" pages earn their place in the sidebar, or should unfinished pages be hidden until they're built?
