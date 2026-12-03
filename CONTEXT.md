# Teka context

Teka is planned as a private, local-first library for captured links, notes, files, and fragments.

It is a web app first, with the option to install it as a PWA.

The repository currently contains tooling only. Product behavior, contracts, storage, and user interfaces have not been implemented.

## Decisions

- Effect for application and domain code.
- Alchemy for infrastructure.
- Effect UI on Vite for the frontend, with Tailwind CSS for styles. PWA support via the Vite build.
- oxlint and oxfmt for linting and formatting.
