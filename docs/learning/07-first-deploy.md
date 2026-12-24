# First deploy: concepts and questions

Stages 1 to 3 run on real Cloudflare for the first time, as the `staging` stage. ADR 3 has the rate limits, ADR 8 the CPU measurements, and ADR 9 what a redeploy does to sockets.

## Concepts

- **Stage.** A separate copy of the whole app: its own Worker, database, queues, secret and URL. Breaking `staging` can't touch a later `prod`. Standard; the word "stage" is Alchemy's, others say "environment".

- **Plan and deploy.** `plan` compares the code with what was deployed and lists what would change; `deploy` does it. Read the plan first, above all for `replace` or `delete` on the database. Standard (Terraform works the same way).

- **Infrastructure state.** Alchemy's notes on what it created, in `apps/server/.alchemy/state/Teka/<stage>`. Without them it no longer knows the database exists, and clean-up is by hand in the dashboard. They also hold the auth secret, so they are never committed. Keeping them on one Mac is fine for a test; teams use shared, remote state. Standard concept.

- **CPU time vs. wall time.** Wall time is how long something took; CPU time is only the computing, not the waiting. A fetch that waits 2 s for a site and parses for 80 ms has 2,080 ms of wall time and 80 ms of CPU. Cloudflare limits CPU: 10 ms per invocation on the free plan. Standard concept; the limit is Cloudflare's.

- **A soft limit.** Cloudflare allows some invocations to run far over 10 ms, then stops them early for a while. So one test that works proves little: a 680 ms article worked, and later a 32 KB page failed four times. Measure repeated use. Specific to Cloudflare.

- **Why passwords are slow on purpose.** A password hash takes real work (scrypt), so someone who steals the database can only try guesses slowly. Each sign-in pays it once: 72 to 202 ms here. Standard.

- **Rate limiting.** At most N tries per window, then `429 Too Many Requests`: 5 sign-ins a minute and 5 sign-ups an hour per address. Correct sign-ins count too. The count is in D1 because Worker instances share no memory. The address comes from `cf-connecting-ip`, which Cloudflare sets; a client can write its own `x-forwarded-for`. Standard; the numbers are Teka's.

- **`Secure` cookies.** A cookie marked `Secure` is only sent over HTTPS, so it can't leak on a plain HTTP request. better-auth didn't mark ours, because it didn't know the site's address. Local dev is plain HTTP, so there the flag stays off. Only a deploy showed this. Standard.

- **Logs.** `alchemy logs` shows what the deployed Worker printed. An error without a message is useless there: failed fetches logged only `Transient:` until the reason was added (`Transient: HTTP 530`). Standard.

## How to deploy

From the repo root:

```sh
pnpm --filter @teka/web build            # the Worker serves this build
cd apps/server
pnpm exec alchemy plan --stage staging   # read it
pnpm exec alchemy deploy --stage staging
pnpm exec alchemy logs --stage staging --tail
```

Always pass `--stage`: without it, Alchemy uses `live_<your user name>` and creates another copy.

## How to roll back

Check out the last good commit, build and deploy it again. This was not tried. It brings back the code, **not the database**: migrations that ran stay. So a migration should keep the previous version of the code working, for example by adding a column first and removing the old one in a later deploy.

`alchemy destroy --stage staging` removes the stage with its database and everything in it.

## Questions to come back to

- When to move to Workers Paid ($5 a month)? Long articles need it, and steady sign-ins may too. Deploy again after upgrading, or the old limit stays.
- A fetch stopped by the CPU limit says "Couldn't fetch the article", as if the site were down. Worth its own message if Teka stays on the free plan?
- Remote state before a real `prod`: where should it live?
- A signed-in user can save links without a limit. Limit it before sharing the URL.
- Deploys are by hand. Should CI deploy `staging` on every push to `main`?
