# Search: concepts and questions

Stage 7a of the redesign plan: the search menu finds links, notes, folders and tags. ADR 13 has the decisions.

## Concepts

- **Full-text index.** `LIKE '%fowl%'` reads every row. A full-text index works like the index at the back of a book: look the word up, get the rows. It is often called an inverted index, because it goes from words to rows instead of from rows to words. Standard; SQLite's is called FTS5.

- **Tokenizer and trigrams.** The tokenizer decides what goes in the index. Usually that is words. Ours takes every three characters in a row, so it can find text inside a word. Standard; the price is a bigger index and nothing under three characters.

  ```
  fowler → fow, owl, wle, ler        "fowl" → fow, owl  ✓ found        "fo" → nothing to look up
  ```

- **Virtual table.** It looks like a table in SQL, but a module stores and answers it. `links_search` is one. SQLite's own idea.

- **View.** A saved `SELECT` with a name. `links_search_source` says once what a link's index row holds, and the triggers and the first fill all read it. Standard SQL.

- **Trigger.** "When this row changes, also run this", inside the same transaction. Nobody can forget it, and it also runs for cascading deletes. Standard SQL.

  ```sql
  CREATE TRIGGER notes_search_removed AFTER DELETE ON notes BEGIN
  	DELETE FROM notes_search WHERE rowid = old.rowid;
  END;
  ```

- **A copy of the data.** The index holds nothing of its own, so it can be dropped and filled again at any time. That makes choices such as the tokenizer cheap to change. Often called derived data; standard.

- **BM25.** The usual way to score a result: higher when the word is rare, appears often, and the text is short. We make a match in the title count ten times as much as one in the excerpt. Scores only compare within one table, which is why links and notes are two lists.

- **A query language inside a string.** SQL parameters keep user input out of the SQL. But `MATCH` reads its parameter as a small language of its own, where `AND`, `*` and `"` mean something, so `c++` was a syntax error. Putting each word in quotes, with `"` doubled, makes it plain text. The idea is standard, the rules are FTS5's.

- **Marked text without HTML.** The server could send `<mark>` around a match, but then a page's title could send HTML too. It sends pieces instead, `[{ text: "Local", match: true }, …]`, and React shows them as text.

- **Debouncing.** Wait until the typing stops for a moment (200 ms) before asking the server. Six letters, one request. Standard.

## Decisions, and why not the others

- **Triggers, not the services** (your pick). _The price:_ the rules are in SQL, out of sight of the TypeScript. Comments point there, and tests cover each rule.
- **One endpoint with two lists** (your pick). One request, and it matches the groups on screen. _The price:_ both lists succeed or fail together.
- **Every word must match, in any field.** As one phrase, `local first` would miss "Local-first software".
- **Folders and tags first.** They are found in the browser and show at once. Below the links, they would jump when the links arrive.
- **Addresses without `https://` and `www.`** Otherwise `https` finds everything.

## Found on the way

- An invisible character (NUL) in the search ended the text early and caused an error. A test with odd input found it.
- Tests used to split migrations at every `;`. A trigger has `;` inside, so they now use Alchemy's own splitter, the same as a deploy.

## What was checked

- Tests: every field, several words, accents, odd input, other users, an article arriving, changing and going, notes added, edited, deleted and restored, cascades, the order, the query plan, filling old rows, and the menu itself.
- In the browser, locally, at 390, 768 and 1440 px in light and dark.
- On `staging`: the migration indexed all 65 links and the note, and changed none of them. A search takes about 1 ms in the database and 100 ms from the browser.

## Questions to come back to

- `lodz` doesn't find "Łódź", because SQLite sees ł as its own letter. Worth fixing? It needs a second, simplified copy of the text.
- "Go" and "AI" only find folders and tags. Should two letters also search titles?
- With many users, one index for everyone means a search reads everyone's matches first. When does that start to matter?
- Should an empty menu show recently opened links?
- Is searching article text worth its size? Articles are far larger than titles and excerpts.
- Results aren't links, so ⌘-click can't open one in a new tab. Does anyone miss it?
