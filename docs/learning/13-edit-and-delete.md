# Editing and deleting a link: concepts and questions

Stage 8 of the redesign plan: change a link's title, and delete a link. The addition to ADR 10 has the decisions.

## Concepts

- **`DELETE`.** The HTTP method for removing something. Teka answers 204: it worked, and there is nothing to show. Standard.

- **Idempotent.** Doing it twice leaves the same result as doing it once. Standard for `DELETE`. It matters because an answer can get lost:

  ```
  DELETE /links/a  → deleted, but the train enters a tunnel and the answer never arrives
  DELETE /links/a  → 204 again: it is gone, which is what you wanted
  ```

- **Not telling which ids exist.** "Already gone" and "someone else's" get the same answer. If they differed, a stranger could try ids and learn which are real. Standard.

- **Hard and soft delete.** A hard delete removes the row. A soft delete only marks it (`deleted_at`), so it can come back, and every query has to skip marked rows. Both are standard. Teka deletes hard and asks first.

- **Cascade and trigger on delete.** One `DELETE` on the link is enough. `ON DELETE CASCADE` removes the article, notes and tag pairings, and triggers remove the search rows. Standard SQL.

- **Race.** Two things run at the same time and the order matters. Here: you delete a link while its article is being fetched. Standard problem.

  ```
  fetch starts → you delete the link → fetch ends → store the article for … nothing
  ```

  Checking first and then writing leaves a gap between the two. So the check is part of the write: `INSERT … SELECT … FROM links WHERE id = ?` inserts nothing when the link is gone.

- **Tombstone.** A message or record that says "this is gone". Teka sends one to your other tabs (`LinkRemoved`) and stores none. Standard idea; databases that copy data between machines store them.

- **Optimistic update, or waiting.** A new title shows at once, because going back is easy. A delete waits for the server, because the dialog is where a failure has to show. Standard trade-off.

- **`null` and "left out".** In a `PATCH`, leaving `title` out means "don't touch it", and `null` means "remove it". Standard.

  ```
  { "favorited": true }  → the title stays
  { "title": null }      → your title goes, and the page's own shows
  ```

## Decisions, and why not the others

- **Ask, then delete for good** (your pick). One statement and no hidden rows. _The price:_ a wrong "yes" is final.
- **A pencil and a trash Button** instead of a `…` menu (your pick). Two actions are easier to find in the open. _The price:_ on phones they don't fit next to the rest, so there they are in a menu.
- **The title is edited in place.** You change what you see. _The price:_ "Edit title" on a row opens the link first.
- **A link deleted elsewhere stays on screen as a message.** Jumping to another article while you read would be worse.

## Found on the way

- A fetch that ended after a delete failed on a foreign key, and the queue tried again 30 seconds later. Nothing was written, but the log had an error.
- `AFTER UPDATE OF title` runs when a statement names the column, even if the value stays the same. So favoriting must not mention `title`, or it would write the search row every time.
- Two rare crashes became possible with deleting: saving an address, or pressing Retry, just as that link is deleted. Both are handled.
- In Notes, the next row can be another note of the link you just deleted. "Next" skips those.
- A closing menu gives the focus back to its Button, which ended the edit at once. The same as with folder names in stage 6.

## What was checked

- Tests: a delete removes that link's rows in every table and no others; another user's link stays; a repeat; a delete during a fetch; search follows a new and a removed title; a failed title and "Try again"; a failed delete; the two-tab case with an unsaved note.
- In the browser, locally: the title field, the dialog and the menus at 390, 768 and 1440 px in light and dark, search for a new title, clearing one, deleting during a real slow fetch, and two tabs.
- On `staging`: rename, search, two tabs and both ways to delete. The row counts fell by exactly what belonged to each link.

## Questions to come back to

- Do you ever delete the wrong link? Then a soft delete with Undo is worth its price.
- Would deleting several links at once help, such as emptying the archive?
- Should the details show the page's own title when you have given your own?
- An open reader refetches the link to find out it is gone. Is that one extra request ever too many?
