# Teka

Monorepo for Teka, a web app first, installable as a PWA.

## Stack

- [Effect](https://effect.website) for application and domain code.
- [Alchemy](https://alchemy.run) for infrastructure as code.
- [Effect UI](https://ui.effect.website) (Vite) for the frontend, styled with Tailwind CSS.
- [oxlint](https://oxc.rs/docs/guide/usage/linter) and [oxfmt](https://oxc.rs/docs/guide/usage/formatter) for linting and formatting.
- pnpm workspaces and Turborepo.

## Layout

- `apps/*` — deployable apps (none yet).
- `packages/*` — shared packages.
  - `packages/typescript-config` — shared tsconfig presets.

Apps and packages are added as the product grows.

## Commands

```sh
pnpm install
pnpm lint
pnpm format
pnpm check-types
pnpm build
```
