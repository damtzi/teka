# 14. Preferences, export and deleting an account

- Status: Accepted
- Date: 2026-12-26

## Context

The Settings page brings two reading switches ("Open links in the reader", "Show the details panel"), an export of the library, and deleting an account. The server needs neither switch. An export file outlives the version of Teka that wrote it. Deleting can't be undone.

Options considered for the switches:

- **A. `localStorage`,** per browser. No server code, but nothing follows the user to another device.
- **B. Extra fields on better-auth's `user`.** They arrive with the session, but in a table we don't own (ADR 4).
- **C. A `user_preferences` table** with an endpoint. Follows the user and works like our other data, at the cost of the most code.

Options considered for the export's shape: links with everything about them inside, using folder and tag names, or flat lists joined by ids, like the database.

Options considered for where the export is made: a server response, a streamed one, or the browser, from the API it already uses. Workers Free allows 10 ms of CPU per request, and only encoding 1,000 links takes about 6 ms on a fast Mac.

Options considered for deleting: better-auth's `deleteUser` as it is, the same with hooks of ours, or our own endpoint. As it is, better-auth deletes the sessions, then the login, then the user. D1 has no interactive transactions, so a failure at the last step leaves a user row and a library that nobody can sign in to. It also skips the password when the session is less than a day old.

## Decision

- **Preferences: option A,** one entry per user in each browser. Both switches start on.
- **The export is nested and uses names.** Each link holds its folder, tags, article details and notes. `folders` and `tags` list every name, so empty ones are kept. It starts with `"version": 1`. The schema is `LibraryExport` in `packages/domain`.
- **Article text is not exported.** On `staging` it is 280 KB per article on average, and it is a copy of a public page.
- **The browser makes the file,** from pages of 100 links and notes.
- **Accounts are deleted through better-auth's `/delete-user`, with two hooks:** one refuses a request without the password, and one deletes the `user` row first. That is one statement, and its cascade removes everything else or nothing.
- **At once, with no waiting period.** Password tries are limited to 5 a minute per address, like sign-ins.
- **Open tabs are told and disconnected.** The user's Durable Object pushes `AccountDeleted` and closes its sockets.
- **A user's name is one line of 1 to 100 characters,** checked in a better-auth database hook, so sign-up follows the rule too.

## Consequences

- A new device, or cleared browser data, starts with the switches on. If a mobile app needs them, move them to option C: each device starts from its own values.
- Adding a field to the export keeps version 1. Renaming, removing or changing one needs version 2.
- An import can match folders and tags by name and links by address. Notes have no id, so importing twice has to compare their text and date.
- An export is not one moment in time: a change made in another tab while it runs can be missed.
- Every table with user data must reference `user` with `ON DELETE CASCADE`. A test finds the tables by itself and fails when rows stay behind.
- The hooks rely on when better-auth calls them. Tests run them through its D1 adapter, so check those when upgrading.
- Someone who forgot their password can't delete their account until there is a password reset (ADR 3).
- D1 can restore the database to any point in the last 7 days on the free plan, so deleted data can be brought back for that long.
