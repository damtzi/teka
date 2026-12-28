# Plan: after the redesign

Plan 0001 is built (stages 1 to 8) and deployed to `staging`. This is what is left, in the order to do it. Nothing here is started.

## 1. Test by hand (the owner)

Never tested so far, and likely to add findings to step 2:

- A real phone (iOS and Android): the on-screen keyboard with the save sheet, the note editor, the title field and the pickers; downloading the export (a report says such downloads fail on iOS 26.5.2).
- Safari and Firefox.
- A screen reader.
- A tab left open across a deploy (ADR 9 says it refetches everything; a new value in a shared schema, such as `too_heavy`, made the old list fail until reload in stage 4).
- "Load more" in the browser for notes, folders and tags; hundreds of folders, tags or search results.
- Rows with "Open links in the reader" off (five Buttons on hover).

## 2. Before sharing the URL

One stage. Each item needs options and the owner's pick first.

- **Limit saves per user.** Each save makes the Worker fetch a page. Count saves, not links: deleting a link and saving it again fetches again (stage 8). ADR 3.
- **Password reset** (and maybe email verification). Needs an email service (for example Resend or Cloudflare's email sending), with its cost. Without it, a forgotten password also means the account can't be deleted (ADR 14).
- **Alchemy's state off this Mac.** It lives only in `apps/server/.alchemy` and holds the auth secret. Decide where remote state lives before a `prod` stage.
- **Workers Paid ($5 a month).** Long articles exceed the free plan's CPU limit and end as `too_heavy`; sign-ins use 72 to 202 ms. The owner upgrades in Cloudflare; then deploy again (the old limit stays until a deploy) and measure.
- **A `prod` stage**, separate from `staging`.
- **Fix the flaky test** in `folders-tags.test.tsx` ("opens a folder with its archived links marked…" presses `j` before the link has opened; fails about 1 run in 14).

## 3. Worth doing for daily use

- CI deploys `staging` on every push to `main` (deploys are by hand today).
- Drafts of notes and of the save field survive a reload.
- Links that failed because a site was down are tried again later by themselves (a cron).
- Import, now that there is an export (version 1 has what it needs except note ids).
- Signing out in one tab tells the other tabs, as deleting an account does.

## 4. Later, if someone misses it

- Search: article text (a third FTS table, ADR 13), `lodz` for "Łódź", two-letter searches such as "Go".
- Tags: merge two tags, filter by several, collapse long groups.
- Content: text from PDFs, copies of images (R2), a browser-like user agent or Browser Rendering for blocked sites, YouTube (a new extractor, ADR 8).
- Delete: several links at once (empty the archive); soft delete with Undo if deleting the wrong link happens.
- A theme toggle, installing Teka as an app (PWA), preferences that follow you to other devices.

## Smaller open questions

Each learning note ends with its open questions; most are small UX choices (previous and next after a link leaves the list, the details panel's state, dates that don't tick, focus after saving a note). See `docs/learning/04-list-and-reader.md` to `13-edit-and-delete.md`.
