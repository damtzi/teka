# Teka

Teka is a private, local-first library for captured links, notes, files, and fragments.

It is a web app first, installable as a PWA. PWA support (`vite-plugin-pwa`) will be added with the first deploy, once the data layer settles what to cache offline.

## Stack

- [Effect](https://effect.website) for application and domain code.
- [Alchemy](https://alchemy.run) for infrastructure as code.
- [React](https://react.dev) on [Vite](https://vite.dev) for the frontend, with [TanStack Router](https://tanstack.com/router) and [TanStack Query](https://tanstack.com/query), styled with Tailwind CSS and [shadcn/ui](https://ui.shadcn.com) components (ADR 0005). Effect runs the API and auth clients underneath.
- [oxlint](https://oxc.rs/docs/guide/usage/linter) and [oxfmt](https://oxc.rs/docs/guide/usage/formatter) for linting and formatting.
- pnpm workspaces and Turborepo.

## Layout

- `apps/*` — deployable apps.
  - `apps/web` — the web app (React, Vite, TanStack Router and Query, Tailwind). Code is grouped by feature in `src/features/<feature>/{api,components}`, shared setup lives in `src/lib`, and routes in `src/routes` stay thin; `src/route-tree.gen.ts` is generated from them. `#features/*` and `#lib/*` imports (`package.json#imports`) resolve into `src/`. `pnpm --filter @teka/web dev` serves it and proxies `/api` to the local Worker, so run the server's dev task too.
  - `apps/server` — the Cloudflare Worker and its D1 database, defined in `alchemy.run.ts`. SQL migrations live in `migrations/`. `pnpm --filter @teka/server dev` runs it locally with Alchemy (workerd and a local D1, no Cloudflare account needed). The Worker also serves the web app's build (`apps/web/dist`, from `pnpm --filter @teka/web build`) with SPA fallback; `alchemy dev` reads the build when it starts, so restart it after rebuilding.
- `packages/*` — shared packages.
  - `packages/domain` — domain schemas, errors and service interfaces, with no HTTP or database code (ADR 0001).
  - `packages/api` — the `HttpApi` contract under `/api`, shared by the web client and the Worker. Declares endpoints, status codes and the `Authentication` middleware; implementations live in the server.

Apps and packages are added as the product grows.

## Commands

```sh
pnpm install
pnpm lint
pnpm format
pnpm check-types
pnpm test
pnpm build
```

### Try the API locally

With `pnpm --filter @teka/server dev` running (it prints the URL, usually `http://localhost:1337`):

```sh
curl -c cookies.txt -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","password":"correct horse battery","name":"Ada"}' \
  http://localhost:1337/api/auth/sign-up/email
curl -b cookies.txt -H 'content-type: application/json' \
  -d '{"url":"https://example.com"}' http://localhost:1337/api/links
curl -b cookies.txt http://localhost:1337/api/links
```
