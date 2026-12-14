# 5. React SPA with TanStack Router and Query

- Status: Accepted
- Date: 2026-12-14

## Context

`apps/web` was built with Effect UI (`effect/ui`). It works, but every `effect/ui` module is unstable, and its docs, examples and ecosystem are small. That makes the frontend slow to learn and hard to get help with. This project is about learning backend development and Effect on the server (ADR 1). The frontend should use a mainstream stack.

The app stays a private, client-rendered SPA that the API Worker serves (ADR 2), and a PWA comes later. Server rendering may matter one day, if public pages appear.

Options considered:

- **Next.js.** Server rendering is built in, and Next is widely used. But Next wants to be the server: its route handlers and server actions would duplicate the Effect `HttpApi`. On Cloudflare it needs the OpenNext adapter, which adds a second runtime next to the Worker. Server rendering and React Server Components also make a PWA harder.
- **React on Vite with TanStack Router and TanStack Query.** This keeps the Vite build and the static `dist/` that the Worker serves. TanStack Start, built on the same router and on Vite, adds server rendering on Workers if it is ever needed.

## Decision

`apps/web` uses React on Vite, with:

- TanStack Router for routes, using file-based routes in `src/routes`. Route guards in `beforeLoad` send signed-out users to `/sign-in`.
- TanStack Query for server state: the session, the links pages, and writes as mutations.
- Effect for everything that talks to the network. A `ManagedRuntime` holds the `HttpApi` client and the better-auth client. Query and mutation functions run Effects through it. A failed Effect rejects with its typed error, such as `Unauthorized`, and components read it from `error`.

## Consequences

- ADR 2 still holds: the build is static, one origin, and the Worker serves it with SPA fallback.
- Effect stays at the network boundary on the web. UI state is plain React (`useState`, query results), with no Effect services in components.
- Typed errors reach React as thrown values. TanStack Query types them as plain `Error`, so code narrows them with `Predicate.isTagged`.
- If server rendering is ever needed, the path is TanStack Start, which reuses the routes.
