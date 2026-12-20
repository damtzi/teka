# App redesign in Paper: concepts and questions

The slice that redesigned sign-in and sign-up in code, then designed the rest of the app in Paper: the app shell, Home with a reader, Favorites, Notes, Archived, Settings, folders and tags. It settled ADR 7.

## Concepts

- **Routes vs. state.** What a user may want to come back to or share belongs in the URL: `/sign-up` instead of a toggle, `/links/:id` for the open link, `?focus=1` for focus mode. State in `useState` is lost on reload. Standard practice.
- **One-to-many vs. many-to-many.** "A link has at most one folder" is a nullable `folder_id` column on `links`. "A link has many tags, a tag has many links" needs a join table, `link_tags (link_id, tag_id)`. Standard relational modelling.
- **`ON DELETE SET NULL` vs. `CASCADE`.** What happens to rows that point at a deleted row. `SET NULL` keeps the link and clears its folder; `CASCADE` deletes the pointing row (a tag pairing, a note). Choosing per relation is how "deleting a folder never deletes links" becomes a database rule, not app code. Standard SQL.
- **Timestamps instead of booleans.** `favorited_at` answers "is it a favorite" (`IS NOT NULL`) and "since when", so the Favorites page can sort by it. Costs nothing now, needs a data migration later. A common habit.
- **Undo instead of confirm.** Archiving acts at once and offers Undo in a toast; deleting asks first. Use undo when the action is easy to reverse, confirmation when it is not. A common UX rule.
- **Roles with the same value but different jobs.** `surface-frame` and `surface-sunken` share colors today. Separate roles let one change without the other. Same idea as primitives vs. roles (slice 1).
- **Inset layout.** The app frame holds a raised main panel; the sidebar sits on the frame with no background of its own. shadcn's Sidebar supports it with `variant="inset"`. Specific to this design, common in recent apps.
- **Designing against real components.** Installing the shadcn components first, then mirroring them in Paper and linking them to the code, keeps the design buildable. Specific to this workflow.

## Questions to come back to

- Where does article extraction run: inline in the save request or in a queue? (Plan stage 3, needs an ADR.)
- How many sites block being fetched or embedded, and what does the reader show then?
- Is `⇧F` the right focus-mode shortcut, and should `j`/`k` work outside the list?
- Should the folder picker in the save popover remember the last folder used?
- When does search need FTS5 instead of `LIKE`?
- Does the 232px sidebar still fit when folder and tag names get long?
