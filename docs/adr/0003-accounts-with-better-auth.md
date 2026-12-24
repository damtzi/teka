# 3. Accounts with better-auth

- Status: Accepted
- Date: 2026-12-04

## Context

Teka should be usable by friends too, and the same account should see the same library on web and mobile. The backend is a Cloudflare Worker with D1 (ADR 1) serving the SPA from the same origin (ADR 2). Writing auth from scratch is risky, and putting Cloudflare Access in front of the Worker would make the app single-user.

## Decision

Teka is multi-user. Authentication uses [better-auth](https://better-auth.com), mounted at `/api/auth/*` in the same Worker, with its tables in the same D1 database through Alchemy's better-auth integration.

- Sign-up is open to anyone.
- Users sign in with email and password. Other methods, such as OAuth, come later.
- Each user has a private library: every row of user data has a `user_id`, and uniqueness rules are scoped by it, such as `UNIQUE(user_id, normalized_url)` for links.
- The `HttpApi` has an authentication middleware that reads the better-auth session cookie and provides the current user to handlers. Requests without a session get `401`.

## Consequences

- Sync across devices comes from the server owning the data: every device signs in to the same account.
- Open sign-up needs abuse protection before a public deploy: better-auth's rate limiting, counted in D1 because in-memory limits do not hold across Worker instances. Per client address (`cf-connecting-ip`): 5 sign-ins a minute and 5 sign-ups an hour. Chosen for the first deploy over an email allow-list and Cloudflare Access.
- The rate limits cover only `/api/auth`. A signed-in user can still save links without a limit, and each one makes the Worker fetch a page. Limit that before sharing the URL widely.
- Password reset and email verification need an email service, which is not set up yet.
- Sharing items between users is not supported and would be a separate feature.
- Session cookies work without CORS because the SPA and API share one origin (ADR 2).
