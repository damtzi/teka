# 2. SPA served from the API Worker

- Status: Accepted
- Date: 2026-12-03

## Context

The web app is built with Effect UI on Vite and should later be installable as a PWA. Effect UI supports server rendering, but Teka is a private app behind sign-in, so SEO and first-paint rendering do not matter. The backend is a Cloudflare Worker (ADR 1).

## Decision

`apps/web` is a client-rendered single-page app. Its built `dist/` is served as static assets by the same Worker that serves the API under `/api/*`, with the SPA fallback so unknown paths return `index.html`. In development, Vite proxies `/api` to the local Worker.

## Consequences

- One origin: no CORS, and cookie-based auth stays simple.
- One deploy unit for Alchemy: the Worker, its assets and its database.
- A static build is the simplest base for adding a service worker (PWA) later.
- Server rendering would need revisiting if public, indexable pages are ever added.
