# 4. Data access and migrations

- Status: Accepted
- Date: 2026-12-04

## Context

The Worker stores data in D1 (ADR 1), deployed with Alchemy. A goal of the project is to learn backend development, including SQL. Alchemy v2 is Effect-native: it applies SQL migrations to D1 on deploy and in local dev, provides an `@effect/sql-d1` client for the D1 binding, and has a better-auth integration (ADR 3). It is still in beta.

## Decision

- Use Alchemy v2, pinned to an exact version.
- App tables are defined by hand-written `.sql` migrations in `apps/server/migrations`, numbered `0001_`, `0002_`, and so on. Alchemy applies new ones on deploy and in local dev.
- The Worker queries D1 through the `@effect/sql-d1` `SqlClient`, with plain SQL and no ORM. Queries live in the D1 implementations of the domain service interfaces, such as `Links`.
- better-auth's tables are created and updated by Alchemy's better-auth integration, not by our migrations.

## Consequences

- SQL is explicit and visible, at the cost of writing row-to-schema decoding by hand.
- The database schema has two owners: our migrations for app tables and the better-auth integration for auth tables. App tables reference better-auth's `user` table but never change it.
- Alchemy beta releases may break APIs, so upgrades are deliberate.
- D1 has no interactive transactions. Multi-statement writes that must be atomic use batches.
