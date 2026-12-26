# Settings: concepts and questions

Stage 7b of the redesign plan: the name, reading preferences, shortcuts, the export, and deleting an account. ADR 14 has the decisions.

## Concepts

- **User preference.** A choice about how the app behaves for one person. The first question is whether it belongs to the person or to the device: a details panel that is too much on a laptop may be right on a big screen. Standard question; keeping both switches per browser is Teka's answer.

- **`localStorage`.** A small store of text that a browser keeps per site. It survives a reload, but not clearing browser data, and other devices never see it. Treat what comes out as untrusted: Teka decodes it with Schema and falls back to the defaults. Standard.

  ```
  teka:reading:<user id> → {"openInReader":false,"showDetails":true}
  ```

- **External store in React.** React can't see a change in `localStorage`. `useSyncExternalStore` takes two functions, "tell me when it changes" and "give me the value now", and renders again when needed. The browser's `storage` event covers other tabs. Standard.

- **Data portability.** You can take your data with you in a format other programs read. In the EU it is also a right (GDPR). Standard.

- **Versioned file format.** The file says `"version": 1`, so a later reader knows what to expect. Adding a field is safe; renaming one needs version 2. Standard.

- **CPU limit per request.** Workers Free gives each request 10 ms of computing. One request for the whole library could run out, but one request per 100 links never gets near it, so the browser collects the pages. The limit is Cloudflare's.

- **Re-authentication.** Asking for the password again before something serious. A session proves that someone signed in here once, not that the same person is sitting there now. Standard.

- **Cascade.** `REFERENCES "user" (id) ON DELETE CASCADE` means: when the user row goes, so does this row. Deleting an account is then one statement. Standard SQL.

- **Atomic.** All or nothing. One SQL statement is atomic, and three statements in a row are not, unless a transaction holds them together. Standard. D1 has no transactions that stay open between requests to it, so steps can't be undone.

  ```
  delete sessions ✓   delete login ✓   delete user ✗   → a library nobody can sign in to
  delete user (cascade: sessions, login, links, notes …) ✗   → nothing happened, try again
  ```

- **Hook.** A place where a library calls your function in the middle of its own work. better-auth calls ours before it deletes a user, and we do the deleting there. Standard; the catch is that a new version may call it at another moment, so tests cover it.

- **Single source of truth.** Every shortcut is written once, in `lib/shortcuts.ts`. The key handlers, tooltips and the Settings list read it, so the list can't be wrong. Standard.

## Decisions, and why not the others

- **Preferences per browser** (your pick). The simplest, and the server doesn't need them. _The price:_ set them again on each device.
- **The export is nested, with names** (your pick). A person can read it. _The price:_ notes have no id, so importing twice has to compare text and date.
- **better-auth deletes, our hook makes it one statement.** It already checks the password, clears the cookie and limits the tries.
- **No waiting period.** Deleting is at once. The dialog asks for the password and suggests an export.

## Found on the way

- better-auth's own deletion can stop halfway on D1 and lock the user out. A test made the last step fail.
- better-auth deletes without a password when the session is less than a day old.
- better-auth accepted an empty name and one of 5,000 characters. Both are refused now, at sign-up too.
- `⌘B` hid the sidebar with no way back on screen. It came with shadcn's component and is gone.

## What was checked

- Tests: deleting removes every row of that user and none of another's, in every table the database has; a failed deletion changes nothing; the password, the limit, the name; the export's shape and pages; the switches; a second tab.
- In the browser, locally: the page at 390, 768 and 1440 px in light and dark, the switches, a real download, failures, sign out, and deleting with a second tab open.
- On `staging`: the same account flow. After deleting, all counts were the same as before the account existed.

## Questions to come back to

- Someone who forgot their password can't delete their account. Password reset needs an email service. When?
- Deleted data can be restored from D1's backups for 7 days. Should Teka say so somewhere?
- Should there be an import? Version 1 has what it needs, except ids for notes.
- Does the export work on an iPhone? There is a report of such downloads failing on iOS 26.5.2.
- An export takes one request per 100 links or notes. With very large libraries, is one file on the server better?
- If you use Teka on several devices, do you miss the switches following you?
- Signing out in one tab leaves the others open until their next request. Should they be told too, as with deleting?
