# 9. Live updates over a Durable Object per user

- Status: Accepted
- Date: 2026-12-23

## Context

A link is fetched in the background (ADR 8): it is saved `pending` and becomes `ready`, `failed`, `blocked` or `too_large` seconds later, in a queue consumer. In stage 3a the web app found out by polling every 3 seconds while a row was pending. Polling is wasteful (most answers are "no change"), slow to notice, and never reaches another tab or device of the same user that has nothing pending.

The Worker runs on Cloudflare's free plan where it can. SQLite-backed Durable Objects are on the free plan: 100,000 requests a day, 13,000 GB-s of duration. Opening a WebSocket is one request, each RPC call to an object is one request, messages sent to the browser are free, and a hibernating socket costs no duration.

Options considered for authenticating the WebSocket:

- **A. The session cookie on the upgrade request.** The browser sends it like on any request to the same origin (ADR 2). No new endpoint.
- **B. A short-lived ticket** from an HTTP endpoint, passed on the upgrade URL. Works for clients without cookies, but costs a round trip per connect and a shared store for tickets.
- **C. A token in the URL or the `Sec-WebSocket-Protocol` header.** Tokens in URLs end up in logs.

Options considered for when the socket is down: a slow poll while disconnected and something is pending, or no polling at all.

## Decision

- **One Durable Object per user** (`LiveUpdates`, named by the user id) holds the user's open WebSockets with the **Hibernation API**, so idle sockets cost nothing. Every socket in an object belongs to the same user, so a change is broadcast to all of them; no tags.
- **`GET /api/live` upgrades to a WebSocket**, authenticated with **the session cookie (option A)**. The Worker checks the `Origin` header equals the request's own origin (against cross-site WebSocket hijacking), resolves the session with better-auth, and forwards the request to that user's object. The client never says who it is. A ticket (B) can be added next to it if a client without cookies comes.
- **Thin messages.** The server pushes `LinkChanged { id, status }`, never the data. The web app invalidates the list and that link's queries (its content too), and they refetch through the HTTP API, which stays the one path for data. The schema lives in `packages/api` and both sides decode it with Effect Schema. A message the client can't decode invalidates the whole `["links", userId]`, so new kinds of event are additive and need no version field.
- **At most once, and the app catches up.** A push that fails or reaches no socket is dropped. On every reconnect the client invalidates `["links", userId]`, so a missed message never leaves stale data. A failed push is logged and never fails the caller: it must not retry the queue message.
- **Who notifies.** The consumer, after `settle` (`fetchLink` and `giveUp`), and the `save` and `refetch` handlers after they succeed, so another tab sees a new link or a Retry. `settle` returns the link's `user_id` (`UPDATE … RETURNING user_id`) instead of the queue message carrying it, so messages already queued keep working and a deleted link notifies no one.
- **`notify` is an RPC call on the object's stub**; the upgrade is forwarded with `fetch`. In Effect it is a `LiveUpdates` service with `notify(userId, event)`, and a test layer that records what was sent.
- **Reconnect** with exponential backoff and jitter, 1 second up to 30 seconds, at once when the browser comes back `online` or the tab becomes visible. Hidden tabs keep their socket. The client sends `ping` every 30 seconds and the object answers `pong` with `setWebSocketAutoResponse`, which doesn't wake it.
- **No polling and no "connection lost" indicator.** While the socket is down the app refetches on window focus and after the user's own actions, as before; data never comes from the socket, so nothing is lost.

## Consequences

- Each fetched, saved or retried link costs one Durable Object request, and each connect one more. Roughly 3,000 fetches a day (the Queues limit in ADR 8) stays far under 100,000. Nothing here needs the $5 plan.
- A redeploy may restart objects and close their sockets (code 1006); clients reconnect and catch up. On the first deploy (2026-12-24) an idle tab's hibernating socket stayed open through two redeploys, so a tab can also stay connected across versions.
- A browser or proxy that blocks WebSockets gets no live updates, only refetch on focus.
- Any new change to a link (stage 4's favorites and archive, notes later) should notify too, or other tabs only see it on focus.
- The Vite dev proxy forwards WebSockets (`ws: true`) to the local Worker.
