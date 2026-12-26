# 13. Search with SQLite's full-text index

- Status: Accepted
- Date: 2026-12-26

## Context

The search menu (`/`) should find links and notes as the user types, and folders and tags. `LIKE '%word%'` reads every row for every search and can't say which result fits best. ADR 8 left room for SQLite FTS5 (Full-Text Search 5), which D1 has built in: an index from pieces of text to the rows that contain them, like the index at the back of a book.

Options considered for what counts as a piece of text (the tokenizer):

- **A. Whole words** (`unicode61`), with prefix queries. Small, but `fowl` doesn't find `martinfowler.com`.
- **B. Whole words, reduced to their stem** (`porter`). `running` finds `run`, in English only.
- **C. Every three characters in a row** (`trigram`). Finds text inside words, in any language, but needs at least three characters.

Options considered for keeping the index up to date:

- **A. Triggers:** SQL rules in the database that run with the change itself.
- **B. The D1 services** write to both tables. Visible in the code, and TypeScript can prepare the text, but every writer has to remember it and cascading deletes skip it.

Options considered for the API:

- **A. One endpoint with two lists,** links and notes, each ranked by itself.
- **B. One endpoint with one mixed list.** Scores from two indexes can't be compared fairly.
- **C. Two endpoints.** Each can page and fail alone, but every search takes two requests.

## Decision

- **What is searched:** a link's title (the user's, else the article's), address, site name, author and excerpt, and the text of notes. **Not the article's body,** for now.
- **Two FTS5 tables:** `links_search` with one row per link, and `notes_search` with one row per note. Each row uses the `rowid` of its link or note, so a change finds it directly.
- **Trigram, ignoring accents** (`trigram remove_diacritics 1`): `uber` finds "Über".
- **Triggers** on `links`, `link_content` and `notes` keep both up to date. What a link's row holds is written once, in the view `links_search_source`, which the triggers and the first fill both read.
- **The address is stored without `https://` and `www.`,** or `https` would match every link. The same is cut from what the user types, so a pasted address still finds its link.
- **`GET /search?q=`** answers `{ links, notes }`: at most 20 links and 10 notes, best first, with no paging. A more precise query is the next page.
- **Every word must match,** in any field, so `kleppmann local` finds an author and a title. Words under three characters are ignored next to longer ones, and with none longer the answer is empty.
- **Input never reaches `MATCH` raw.** `MATCH` has a language of its own, where `AND`, `*` and `"` mean something. Each word is put in quotes, with `"` doubled.
- **Ranked with BM25,** where a match in the title counts most, then the address, site and author, then the excerpt.
- **Matches come marked as pieces of text,** `[{ text, match }]`, never as HTML, so a page's title can't put markup in the menu.
- **Every query filters on `user_id`,** a column of both tables that is stored but not indexed.
- **Folders and tags are matched in the browser,** from the lists the sidebar already has. They are not in the index, so renaming a tag never rewrites links.

## Consequences

- The index is a copy. Changing the tokenizer or the fields is a migration that drops it and fills it again. No data is lost.
- The rules live in the database, not in the TypeScript. The services say so where they write, and tests cover each rule.
- Deleting an account needs nothing extra: the triggers also run for cascading deletes.
- One or two characters only find folders and tags.
- `ł` is a letter of its own to SQLite, not an accent: `lodz` doesn't find "Łódź". Other Polish accents are optional. Accents outside Latin letters, such as Greek, are not ignored either.
- An FTS table holds all users' rows, so a search reads other users' matches before it drops them. With many users, that is the first thing to look at.
- The index takes about 3 KB per link (measured with made-up links with 200-character excerpts).
- Searching articles later is a third table, `articles_search`, and a third list in the same answer.
- A D1 database with FTS tables can be exported, but Cloudflare doesn't import that dump into D1. Moving the data means dropping both tables first, and filling them again after.
