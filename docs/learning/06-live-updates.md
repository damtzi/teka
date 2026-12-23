# Live updates: concepts and questions

Stage 3b of the redesign plan: when a link changes (saved, retried, fetched), the server tells every open tab of that user over a WebSocket, and the tabs refetch it. The 3a polling is gone. ADR 9 has the decisions.

## Concepts

- **Push vs. polling.** Polling: the tab asks "anything new?" every 3 seconds and mostly hears "no". Push: the tab keeps one quiet connection open and the server speaks only when something changed. Push is instant and cheap per change, but adds a stateful piece (who is connected) and the question "what if the connection drops?". Standard trade-off.

- **WebSocket and the upgrade.** A connection that stays open in both directions, so the server can send first. It starts as an ordinary HTTP request that asks to switch protocols; the server answers `101 Switching Protocols`, and from then on both sides send messages. Because it starts as HTTP, the browser sends cookies with it. Standard.

  ```
  GET /api/live            Upgrade: websocket   Cookie: better-auth.session_token=…
  ← 101 Switching Protocols
  ← {"_tag":"LinkChanged","id":"01a2…","status":"ready"}
  ```

- **Durable Object.** A small server with a name that Cloudflare runs in exactly one place at a time. `liveObjects.getByName(userId)` reaches the same object from any Worker, so the queue consumer (wherever it runs) and the user's tabs (connected wherever they are) meet in one place. Specific to Cloudflare; elsewhere this is Redis pub/sub or a socket server.

  ```ts
  // apps/server/src/Worker.ts: the consumer and the handlers tell the user's object
  liveObjects.getByName(userId).broadcast(message);
  // and the upgrade is forwarded to the same object
  liveObjects.getByName(userId).fetch(upgrade);
  ```

- **Hibernation.** A normal open socket keeps the Durable Object in memory, billed for every second. With the Hibernation API Cloudflare holds the sockets and evicts the object; it wakes it only to handle a message or a call. `state.getWebSockets()` still finds every socket after a wake-up. Specific to Cloudflare.

- **Auto-response.** Idle connections get cut by proxies after a minute or two, so the tab sends `ping` every 30 seconds. `setWebSocketAutoResponse(ping → pong)` makes Cloudflare answer without waking the object, so keep-alives cost nothing. Specific to Cloudflare; keep-alives themselves are standard.

- **RPC vs. `fetch` to a Durable Object.** `fetch` forwards an HTTP request (needed for the upgrade: the object returns the `101`). RPC calls a method on the stub like a local function (`broadcast(message)`), typed, one billed request. Standard split on Cloudflare.

- **Authenticating the socket in the Worker.** The Worker checks before forwarding: is it an upgrade (else 426), is `Origin` our own (else 403), is there a session (else 401). It picks the object from the session, never from something the client says. Cookie auth is the usual choice for a browser app on one origin; the `Origin` check stops another site from opening a socket that carries your cookie (cross-site WebSocket hijacking). Standard.

- **At-most-once delivery, made safe.** A push is sent once; a tab that is offline at that moment never sees it. Messages carry no data, so this is fine: on every reconnect the tab invalidates `["links", userId]` and refetches everything it has loaded. "Pushes are hints, the HTTP API is the truth." Standard pattern (invalidate on reconnect).

- **Thin messages and versioning.** The push says `LinkChanged { id, status }`, decoded with Effect Schema (`packages/api/src/LiveEvent.ts`) on both sides. A message this build doesn't know invalidates every link, so a new kind of event is safe for old tabs. Thin messages are standard; the "unknown means everything" rule is Teka's.

- **Exponential backoff with jitter.** After a drop the tab waits 1 s, 2 s, 4 s … up to 30 s, times a random 0.5–1. The randomness stops every tab reconnecting at the same moment after a deploy. It retries at once when the browser comes back `online` or the tab becomes visible. Standard.

- **Fire-and-forget side effects.** `LiveUpdates.notify` never fails its caller: a push that fails is logged. If it failed the queue consumer, the message would retry and fetch the page again just because a tab wasn't listening. Standard: a notification must not undo or repeat the work it reports.

- **`RETURNING`.** `UPDATE links … WHERE id = ? RETURNING user_id` changes the row and returns who owns it in one statement. `settle` uses it, so the queue message stays `{ linkId }` and a deleted link notifies no one. Standard SQL (SQLite, Postgres).

## What was checked

- Server tests: one push per settle with the right user and status, none for a transient failure, a duplicate message or a deleted link; save and Retry push `pending`; the upgrade's 426, 403, 401 and forward.
- Web tests: what a message marks stale, unknown messages, backoff, reconnect catch-up, pings and pongs, closing.
- By hand against `alchemy dev`: a script with a real WebSocket saw `pong`, then `pending` and the settled status after a save; curl saw 403, 401 and 426. In the browser, a save and a Retry in one tab refetched the other tab (desktop and 390 px) while it was hidden, with no polling; restarting the dev server reconnected and refetched.

## Questions to come back to

- Stage 4 (favorites, archive) and notes change links too. Push `LinkChanged` for those, or a new event kind (`LinkUpdated`)? The client already handles both.
- A native app or another origin would have no cookie: a short-lived ticket endpoint (ADR 9, option B) can sit next to the cookie.
- Hidden tabs keep their socket open. On phones (the PWA later), closing it after some minutes hidden would save battery.
- If a browser or proxy blocks WebSockets, the app only updates on focus. Worth measuring once deployed?
- A redeploy closes every socket (code 1006) and every tab refetches at once. Fine for a few users; at scale the jitter matters more.
- The tab that made a change also receives its push and refetches a second time. Cheap now; skip it later with a per-tab id?
