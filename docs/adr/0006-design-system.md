# 6. Design system with job-named roles, enforced by checks

- Status: Accepted
- Date: 2026-12-18

## Context

`apps/web` uses shadcn/ui (ADR 5) with its default neutral theme. Its token names describe pairs (`muted`, `muted-foreground`, `accent`), not jobs, so agents pick them by color. Several coding agents (pi, Claude Code, Amp) write UI here, and nothing stopped them from using raw colors, Tailwind's palette or one-off values. The look should be calm, like Are.na or Shiori, with one cobalt accent.

Options considered for token names:

- **Keep shadcn's names.** Components from `shadcn add` work unchanged, but names like `muted` and `accent` do not say when to use them.
- **Job-named roles** (`surface-sunken`, `content-secondary`), with shadcn's names kept as deprecated aliases. The names guide agents, at the cost of renaming tokens in every component `shadcn add` brings in.
- **Hybrid:** job names in app code, shadcn names allowed inside `components/ui` only. Fewer renames, but two vocabularies and more rules.

Options considered for dark mode: a `.dark` class with a toggle (shadcn's default), or the system setting (`prefers-color-scheme`).

## Decision

- `DESIGN.md` is the one source of truth for tokens. `scripts/ds-theme.ts` generates `apps/web/src/theme.gen.css` from it. Tailwind's default color, type, radius, shadow and easing scales are removed, so only `DESIGN.md`'s tokens exist.
- Components use job-named roles only. Primitives (`neutral.950`, `cobalt.500`) have no meaning and are not Tailwind colors. shadcn's names stay as deprecated aliases and are renamed when a component comes in. shadcn's `accent` (a light gray) is not an alias: in Teka, `accent` is cobalt.
- Dark mode follows `prefers-color-scheme`. Each role points at a different primitive per mode, and components never use `dark:`.
- Reusable components live in `apps/web/src/components/ui` only. Each has a `*.meta.ts` with when not to use it, numeric limits and the canonical call.
- Three checks enforce this: `@shadcn/lint` (callers may change a component's layout only), `scripts/ds-validate.ts` (rules from `DESIGN.md` and the meta files, run after every agent edit and in CI), and a baseline of existing findings (`ds-baseline.json`), so new violations fail while old ones are migrated.

## Consequences

- Every `shadcn add` needs its tokens renamed, `dark:` overrides removed and arbitrary values replaced. The validator flags what is left.
- A token change is one edit in `DESIGN.md` plus `pnpm ds:theme`. Renaming or removing a role means editing every call site.
- A theme toggle later means changing `ds-theme.ts` to emit a class or attribute selector next to the media query. Components do not change.
- A new kind of component limit needs a validator change. A new token or a changed limit does not.
- Agents without hooks only get the rules through `AGENTS.md`, which is a request, not a check.
