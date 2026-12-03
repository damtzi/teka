# 1. Server-first for v1

- Status: Accepted
- Date: 2026-12-03

## Context

Teka is meant to be a private, local-first library. Local-first means data lives on the device and a server only syncs it, which makes sync and conflict resolution the hard part. A goal of this project is also to learn backend development with Effect and Alchemy.

## Decision

v1 is server-first. A Cloudflare Worker running an Effect `HttpApi` owns the data, stored in a SQL database (D1), deployed with Alchemy. The web app reads and writes through that API.

Domain types and operations stay independent of storage: schemas and service interfaces do not depend on D1 or HTTP, so the storage can be swapped later.

## Consequences

- The app needs a network connection until offline caching is added.
- Backend concerns (API design, migrations, auth, deployment) are in scope from the start.
- Moving to local-first later means a new storage implementation and a sync layer, not a rewrite of the domain.
