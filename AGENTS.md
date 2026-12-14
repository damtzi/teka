## Effect

Before writing Effect or Effect UI (`effect/ui`) code, read `node_modules/effect/AGENTS.md` and the guides it links. Prefer them over external docs.

## Architecture decisions

Decisions are recorded as short ADRs in `docs/adr/` (context, decision, consequences). Read the ones relevant to your task, and do not contradict one without raising it.

When a discussion settles a decision that is costly to reverse or not obvious from the code, propose an ADR and draft it in the same change once the user agrees. Do not write one for routine choices.

## Learning goals

Teka is a learning project: the owner is a frontend-leaning developer learning Effect, backend development and system design. On backend and Effect work:

- Before recommending, lay out the realistic options with their pros and cons and when each fits, then give your recommendation and why. The owner should be able to choose, not only approve.
- For decisions that are costly to reverse, ask which option the owner would pick and why before giving yours, then discuss the difference.
- Explain each new concept (Effect APIs, HTTP, SQL, auth, infrastructure) in plain language with a small concrete example when it first comes up, without waiting to be asked. Say whether it is standard practice or specific to this project.
- Keep explanations short and offer to go deeper.
- At the end of a slice, write a short artifact with the concepts and questions from that slice.

## Design system

Before writing UI, read `DESIGN.md` and the `*.meta.ts` of each component you use. Use roles only (`bg-surface-page`, `text-content-secondary`), never raw colors, Tailwind palette classes or arbitrary values. To change a token, edit `DESIGN.md` and run `pnpm ds:theme`.

`scripts/ds-validate.ts` runs after every edit (hooks in `.claude/settings.json`, `.pi/extensions/` and `.amp/plugins/`) and in CI. Fix the errors it returns before moving on. Before finishing UI work, run `pnpm ds:validate`; if it lowers `ds-baseline.json`, commit that with the fix.
