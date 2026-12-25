# 8. Fetching articles in the background, stored in `link_content`

- Status: Accepted
- Date: 2026-12-22

## Context

Teka shows a saved link as a readable article (plan stage 3). Getting the article means fetching the page, which takes from under a second to many seconds, and extracting the text and metadata (title, author, published date, site name, excerpt, reading time). Some fetches fail for a moment (a timeout, a 503) and work a minute later; some never work (a 403 from a bot wall, a PDF, a page too large to store). Later, YouTube links get a transcript instead of an article.

The Worker runs on Cloudflare's free plan where it can: 10 ms of CPU per invocation, D1 with 500 MB, and since February 2026 Queues with 10,000 operations a day. The $5 Workers Paid plan raises CPU to 30 seconds by default (up to 5 minutes) and D1 to 10 GB.

Options considered for where extraction runs:

- **Inline in the save request.** Simple, but the save waits for a slow site, and a failure means the user saves again.
- **After the response, with `waitUntil`.** Saves return at once, but nothing retries a failure, and the work is lost if the Worker is evicted.
- **In a queue consumer (Cloudflare Queues).** Saves return at once; a message on the queue survives failures and is retried with backoff; messages that keep failing go to a dead-letter queue.

Options considered for where the article is stored:

- **A. Columns on `links`.** One table, but saved data (what the user did) mixes with scraped data (what a site sent), and every list query must avoid selecting a body of up to 2 MB.
- **B. A separate D1 table, `link_content`, one row per link.** One database, deletes cascade, and stage 7 can search the text with SQLite FTS5. A cleaned article is about 10 to 100 KB; a D1 row is at most 2 MB.
- **C. R2 objects for the bodies.** No size limit, but two systems with no shared transaction: a failed write or delete leaves orphaned files, and search needs the text in D1 too.

## Decision

- **Background extraction on a queue.** Saving inserts the link with the status `pending` and sends `{ linkId }` to a Cloudflare Queue, then returns. A consumer in the same Worker fetches and extracts. A transient failure retries the message, three times, 30 seconds apart; after the last retry, the link becomes `failed` (the dead-letter queue's consumer records it). `waitUntil` is not used for this.
- **A status on the link:** `pending`, then `ready`, `failed`, `blocked` (the site refused, or it is not a web page) or `too_large`, with a short failure reason. A failed or blocked link shows the reason with a Retry Button, backed by `POST /links/:id/fetch`, which sets `pending` again and queues the link.
- **Option B for storage.** `link_content` has `link_id` as its primary key (`REFERENCES links (id) ON DELETE CASCADE`), a `kind` (`article` now, `video` later, maybe `pdf`), the metadata and the cleaned body. A body over the row limit makes the link `too_large`, and the reader links to the original.
- **One service for bodies.** Article bodies are read and written only through one Effect service (`LinkContentStore`: `get`, `put`, `delete`), so moving them to R2 later changes one implementation.
- **One extractor per kind.** The consumer picks an extractor from the URL. This stage builds only `article`; YouTube (oEmbed and the transcript) is a new extractor, not a migration.
- **One place where a link changes.** The consumer ends every outcome in one function ("link X changed"). Stage 3b hooks a Durable Object per user into it to push the change over a WebSocket. Until then the web app refetches the list after a save, on window focus, and while a row is `pending`.
- **Free plan first.** Anything that needs the $5 plan is called out where it is chosen.

Settled with the owner before building stage 3a:

- **Extraction with Mozilla Readability on `linkedom`.** Readability is Firefox's reader view; `linkedom` gives it a DOM inside the Worker. Considered: our own extractor on `HTMLRewriter` (fits the free plan's CPU, lower quality on messy sites), and outside services (a third party sees the reading list). Measured in Node, Readability takes about 9 ms of CPU for a short article, 16 ms for a long one and 68 ms for a very long one, so on the free plan long articles fail; the $5 plan fixes that with no code change.
- **Sanitized HTML, cleaned on write and again in the browser.** The consumer keeps an allow-list of tags and attributes before storing, and the reader runs DOMPurify before rendering, so a page's scripts never run as Teka (XSS). Considered: a structured tree of blocks rendered by our components (safer by construction, loses anything unknown) and Markdown (loses tables and figures).
- **Fetching:** an honest user agent (`TekaBot`), a 10 second timeout, at most 5 MB of HTML, `text/html` only. 401, 403, 451, bot walls, other content types and pages with no article are `blocked`; 404 and 410 are `failed`; 408, 429, 5xx and network errors retry (3 attempts) before `failed`.
- **Links saved before stage 3a** get `failed` with the reason `not_fetched`, and the reader offers Fetch (the Retry endpoint).

## Consequences

- A save no longer means the article is there. Every screen that shows a link handles `pending`, `failed`, `blocked` and `too_large`.
- Queues deliver at least once, so the consumer must be idempotent: processing the same message twice writes the same row (an upsert on `link_id`) and never fails because the row exists.
- Free plan Queues: each fetched link costs about three operations (write, read, delete), plus three per retry, so 10,000 a day is roughly 3,000 fetches. Messages on the free plan are kept for 24 hours, so a consumer that is down for a day loses messages; Retry recovers those links.
- List queries select from `links` only; the reader reads `link_content` through its own endpoint. The `Link` the API returns gains the status and short metadata, never the body.
- Adding a column to `links` needs a value for existing rows. The migration backfills a status for links saved before this stage.
- Bodies over 2 MB are not stored. If that becomes common, `LinkContentStore` moves bodies to R2 and keeps the metadata in D1.
- Two queues (the main one and the dead-letter queue) and their consumers are new infrastructure that Alchemy deploys and runs locally.

## Measured on the first deploy (2026-12-24)

On the free plan, Cloudflare stopped 91 of 119 fetches (`exceededCpu`). 18 of 25 long Wikipedia pages saved together failed, and so did a 32 KB and a 750 KB blog post saved one or two at a time. Fetches that worked used from 13 ms to about 2,000 ms of CPU. Which ones fail is not predictable: Cloudflare allows some overruns, then stops invocations early for a while.

A stopped fetch is retried like a `Transient` one and ended as `failed` / `unreachable` after about 100 seconds, so no link stayed `pending`.

Since stage 4 it ends as `failed` / `too_heavy` instead. No code runs after Cloudflare stops a try, so each try first notes `too_heavy` on the pending link, and replaces the note if it gets to its end. Anything else that stops a try halfway gets the same reason.

The three retries come 30 seconds apart, on purpose without growing: a longer wait would leave a link "Fetching" for over ten minutes, and could not apply to stopped tries, where no code runs to ask for it.

The owner chose to stay on the free plan for now and move to Workers Paid ($5 a month) later. A lighter extractor and a size cap were considered: neither helps sign-in, which also goes over 10 ms, and a cap would not have saved the 32 KB page. After upgrading, deploy again: a Worker version keeps the CPU limit of the plan it was uploaded under.
