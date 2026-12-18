# Design system setup: concepts and questions

The slice that added `DESIGN.md`, the generated theme, Button's metadata, the lint rules and the validator (ADR 6).

## Concepts

- **Primitive vs. role.** A primitive is a raw value with a meaningless name (`neutral.600 = oklch(0.439 0 0)`). A role names a job and points at a primitive (`content-secondary → neutral.600`). Components use roles, so changing a color or adding dark mode repoints a role and no component changes. Standard practice (Material, Radix, shadcn's own `--muted-foreground`).
- **OKLCH.** Colors as Lightness, Chroma and Hue. Equal steps in L look like equal steps to the eye, so scales and dark-mode variants are easy to build. Standard in modern CSS and Tailwind v4.
- **Contrast ratio.** How far apart text and background are in brightness, from 1:1 to 21:1. WCAG AA asks 4.5:1 for body text, 3:1 for large text and UI outlines. Standard.
- **Value vs. structure.** Changing a color is one line in `DESIGN.md`. Renaming or removing a role touches every call site. So roles and their number are the costly decisions; exact values are cheap.
- **Tailwind v4 `@theme`.** Declares CSS variables that become classes: `--color-content-secondary` makes `text-content-secondary` exist. `--text-*: initial` removes a whole default scale. Standard Tailwind v4.
- **Generated, committed files.** `theme.gen.css` is built from `DESIGN.md` and never edited by hand, like `route-tree.gen.ts`. The validator regenerates it in memory and fails on a mismatch. A common pattern.
- **Lint contracts.** `@shadcn/lint`'s `no-restyle` limits what `className` may change on a component. `allow: ["layout"]` lets callers place it (margin, width), not restyle it. A contract loosens one component. Specific to `@shadcn/lint`.
- **Component metadata.** `button.meta.ts` records what code cannot: when not to use it, numeric limits, the canonical call. Specific to this setup, close to Storybook usage docs.
- **Validator and baseline.** A script that checks rules needing the whole system (raw elements a component replaces, limits, deprecated tokens). The baseline records existing violations by file, rule and text (never line number), so only new ones fail, and it only ever shrinks. "Ratchet" baselines are a common way to adopt a check on an existing codebase.
- **Agent hooks.** A command the agent tool runs after every edit, which hands errors back to the agent in the same turn. Claude Code calls it a hook, pi an extension, Amp a plugin. An instruction in `AGENTS.md` is a request; a hook is a check.

## Questions to come back to

- When the kitchen sink shows the colors side by side, do the grays feel calm enough, and is cobalt too strong for links?
- Should `border-strong` pass 3:1 so input outlines meet WCAG's non-text contrast rule?
- Is one `default` Button per file the right limit, or should it be per screen?
- Which components do the next screens need first: Input, Checkbox or Switch, Card?
- When does a theme toggle become worth it, given ADR 6's system-setting choice?
- What is the first real mistake an agent makes that deserves an Avoid line in `DESIGN.md`?
