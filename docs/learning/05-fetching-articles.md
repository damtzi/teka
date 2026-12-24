# Fetching articles: concepts and questions

Stage 3a of the redesign plan: saving a link now queues it, a queue consumer fetches the page and extracts the article, and the list and reader show the article or why there is none. ADR 8 has the decisions.

## Concepts

- **Queue.** A list of messages that Cloudflare keeps for you. Saving writes `{ linkId }` to it and returns at once; the message stays until something handles it. If the Worker crashes halfway, the message is still there. Standard (SQS, RabbitMQ, Cloudflare Queues).

  ```ts
  yield * queue.send({ linkId }); // in Links.save, after the INSERT
  ```

- **Consumer.** The code that takes messages off the queue, here a second handler in the same Worker (`consumeQueueMessages` in `Worker.ts`). If it succeeds, the message is _acked_ (deleted); if it fails, it is _retried_. `batchSize: 1` gives each link its own invocation, so one slow page doesn't hold up the others. Standard.

- **Retries and the dead-letter queue.** A failing message is tried again after `retryDelay` (30 s), up to `maxRetries` (3). After that it goes to a second queue, the _dead-letter queue_, whose consumer marks the link `failed`. Without it the message would disappear and the link stay `pending` forever. Only errors worth retrying fail the handler (`Transient`: timeouts, 5xx, 429); a 403 or a PDF is written as `blocked` and acked, because waiting won't change it. Standard.

- **Idempotency.** Queues deliver _at least once_: the same message can arrive twice. So the consumer gives the same result when it runs twice: it skips a link that is no longer `pending`, and `settle` writes the article with an upsert (`ON CONFLICT (link_id) DO UPDATE`). The test "does nothing for a message delivered twice" checks it. Standard.

- **One place where a link changes.** Every fetch ends in `LinkContentStore.settle`, which writes the status and the article in one D1 batch (atomic: never `ready` without the article). Stage 3b adds "tell the user's Durable Object" there. Specific to Teka, but "one choke point for a state change" is a common pattern.

- **A migration with existing data.** `ALTER TABLE links ADD COLUMN status … DEFAULT 'pending'` gives old rows a value, but `pending` would be a lie (they were never queued, so they would poll forever). The same migration then runs `UPDATE links SET status = 'failed', failure = 'not_fetched'`, and the reader offers Fetch. A test runs migration 0001, inserts a link, then runs 0002 and checks the row. Standard: think about what each existing row should say.

- **Sanitizing HTML (against XSS).** A page can contain `<script>`, `onerror=` or `javascript:` links. Shown as is, that code would run as Teka, with your session: cross-site scripting. The consumer keeps an allow-list (`p`, `h2`, `a href`, `img src`, …), unwraps unknown tags, drops dangerous ones with their content, and allows only `https:`/`http:` addresses. The browser runs DOMPurify again before `dangerouslySetInnerHTML`. Two layers is standard practice (OWASP); the allow-list itself is Teka's.

  ```ts
  // apps/server/src/extract/article.ts
  const allowed = { p: [], a: ["href"], img: ["src", "alt", "width", "height"], … };
  ```

- **Readability and linkedom.** Readability is Firefox's reader view as a library: give it a DOM and it finds the main text, the title and the byline. Workers have no DOM, so `linkedom` builds a light one from the HTML string. It is CPU-heavy (about 9 ms for a short article, 16 ms for a long one, 68 ms for a very long one), which is why long articles need the $5 plan once deployed (10 ms CPU on the free plan).

- **Testing without the network.** The extractor is a pure function `(html, url) → Article | null`, tested on small pages written in the test. The consumer takes an Effect `HttpClient`; tests give it a fake that answers 200, 403, 503 or a dropped connection, over the same in-memory SQLite database as `LinksD1.test.ts`. Standard: put the network behind an interface so tests can replace it.

- **Polling as a stopgap.** While a loaded link is `pending`, TanStack Query's `refetchInterval` asks every 3 seconds, for at most 2 minutes per link. Simple and good enough for one user; stage 3b replaces it with a push over a WebSocket. Standard tradeoff: polling is simple and wasteful, push is efficient and more moving parts.

- **Local queues.** `alchemy dev` runs the queues, both consumers and the retries in workerd on your machine, with no Cloudflare account. Specific to Alchemy and Miniflare.

## Questions to come back to

- Free plan: long articles will exceed 10 ms of CPU once deployed. Watch the consumer's errors after the first deploy, and decide on the $5 plan then.
- An honest `TekaBot` user agent is blocked by some sites (nytimes.com, medium.com). Worth a browser-like user agent, or Cloudflare Browser Rendering for blocked sites?
- `failed` after retries means the site was down for about 100 seconds (measured once deployed). Should Teka retry such links once more later (a daily cron) instead of waiting for you?
- PDFs are `blocked` ("Not a web page"). A `pdf` kind could extract text (Workers AI `toMarkdown` does PDFs for free).
- Should an article's images be copied (R2), or is linking to the original site enough? Today they load from the site, which tells it you're reading.
- Titles: your title wins over the article's, and links saved without one show the article's. Should the list ever show both?
