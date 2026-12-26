import { assert, describe, it } from "@effect/vitest";
import { LinkChanged, type LiveEvent } from "@teka/api";
import { LinkId, type UserId } from "@teka/domain";
import { Deferred, Effect, Fiber, Layer, Predicate } from "effect";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import { SqlClient } from "effect/sql";
import { fetchLink, giveUp } from "./FetchLinks.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { migrations, runMigration, TestDatabase } from "./TestDatabase.ts";

// The queue consumer's logic over a fake network: each test says what the site answers.

const id = LinkId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e");

const article = `<!doctype html><html><head><title>Local-first software</title>
<meta name="author" content="Martin Kleppmann"></head><body><article><h1>Local-first software</h1>
${"<p>Local-first software keeps the primary copy of your data on your own device, and syncs it.</p>".repeat(30)}
</article></body></html>`;

let requests = 0;
// Answers every request with `make()`, or fails like a dropped connection when it returns null.
const site = (make: () => Response | null) =>
	Layer.succeed(
		HttpClient.HttpClient,
		HttpClient.make((request) =>
			Effect.suspend(() => {
				requests++;
				const response = make();
				return response === null
					? Effect.fail(
							new HttpClientError.HttpClientError({
								reason: new HttpClientError.TransportError({ request, description: "reset" })
							})
						)
					: Effect.succeed(HttpClientResponse.fromWeb(request, response));
			})
		)
	);

const html = (body: string, status = 200) =>
	new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

// What was pushed to the tabs, reset by each test's layer.
let pushed: Array<readonly [UserId, LiveEvent]> = [];

const Test = (answer: () => Response | null) =>
	Layer.mergeAll(
		LinkContentStore.layer,
		site(answer),
		Layer.suspend(() => LiveUpdates.layerTest((pushed = [])))
	).pipe(Layer.provideMerge(TestDatabase()));

const pushes = (): ReadonlyArray<ReadonlyArray<unknown>> =>
	pushed.map(([user, event]) =>
		event instanceof LinkChanged ? [user, event.id, event.status] : [user, event]
	);

const insertPending = Effect.gen(function* () {
	const sql = yield* SqlClient.SqlClient;
	yield* sql`
		INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, status)
		VALUES (${id}, 'alice', 'https://example.com/a', 'https://example.com/a', NULL, '2026-12-22T10:00:00.000Z', 'pending')
	`;
});

const row = Effect.gen(function* () {
	const sql = yield* SqlClient.SqlClient;
	const [link] = yield* sql<{ status: string; failure: string | null }>`
		SELECT status, failure FROM links WHERE id = ${id}
	`;
	const [content] = yield* sql<{ title: string; body: string }>`
		SELECT title, body FROM link_content WHERE link_id = ${id}
	`;
	return { ...link!, content };
});

describe("fetchLink", () => {
	it.effect("stores the article and marks the link ready", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* fetchLink(id);
			const result = yield* row;
			assert.strictEqual(result.status, "ready");
			assert.strictEqual(result.content?.title, "Local-first software");
			assert.include(result.content?.body, "primary copy");
			assert.deepStrictEqual(pushes(), [["alice", id, "ready"]]);
		}).pipe(Effect.provide(Test(() => html(article))))
	);

	it.effect("does nothing for a message delivered twice", () =>
		Effect.gen(function* () {
			requests = 0;
			yield* insertPending;
			yield* fetchLink(id);
			yield* fetchLink(id);
			assert.strictEqual(requests, 1);
			assert.strictEqual((yield* row).status, "ready");
			assert.strictEqual(pushed.length, 1);
		}).pipe(Effect.provide(Test(() => html(article))))
	);

	it.effect.each([
		[403, "blocked", "refused"],
		[404, "failed", "not_found"]
	] as const)("settles HTTP %i as %s (%s), without retrying", ([status, expected, failure]) =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* fetchLink(id);
			const result = yield* row;
			assert.strictEqual(result.status, expected);
			assert.strictEqual(result.failure, failure);
			assert.deepStrictEqual(pushes(), [["alice", id, expected]]);
		}).pipe(Effect.provide(Test(() => html("Nope", status))))
	);

	it.effect("blocks a bot wall even when it answers 503", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* fetchLink(id);
			assert.strictEqual((yield* row).status, "blocked");
		}).pipe(
			Effect.provide(
				Test(() => html("<html><head><title>Just a moment...</title></head></html>", 503))
			)
		)
	);

	it.effect("blocks a page that is not HTML", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* fetchLink(id);
			const result = yield* row;
			assert.strictEqual(result.status, "blocked");
			assert.strictEqual(result.failure, "not_html");
		}).pipe(
			Effect.provide(
				Test(() => new Response("%PDF-1.7", { headers: { "content-type": "application/pdf" } }))
			)
		)
	);

	it.effect("blocks a page with no article", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* fetchLink(id);
			assert.strictEqual((yield* row).failure, "no_article");
		}).pipe(Effect.provide(Test(() => html('<html><body><div id="root"></div></body></html>'))))
	);

	// The message is what the deployed logs show.
	const transient: Array<[string, () => Response | null, RegExp]> = [
		["a 503", () => html("Down", 503), /^HTTP 503$/],
		["a 429", () => html("Slow down", 429), /^HTTP 429$/],
		["a dropped connection", () => null, /./]
	];
	it.effect.each(transient)(
		"fails with Transient on %s, leaving the link pending",
		([, answer, message]) =>
			Effect.gen(function* () {
				yield* insertPending;
				const error = yield* Effect.flip(fetchLink(id));
				assert.isTrue(Predicate.isTagged(error, "Transient"));
				assert.match(error.message, message);
				assert.strictEqual((yield* row).status, "pending");
				assert.deepStrictEqual(pushes(), []);
			}).pipe(Effect.provide(Test(answer)))
	);

	it.effect("pushes nothing for a link deleted while it was fetched", () =>
		Effect.gen(function* () {
			const store = yield* LinkContentStore;
			const owner = yield* store.settle(id, { status: "failed", failure: "not_found" });
			assert.isNull(owner);
			assert.deepStrictEqual(pushes(), []);
		}).pipe(Effect.provide(Test(() => null)))
	);

	it.effect("stores nothing, and doesn't fail, when the link is deleted during the fetch", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* insertPending;
			// The site answers after the delete.
			const http = yield* HttpClient.HttpClient;
			const deleting = HttpClient.make((request) =>
				sql`DELETE FROM links WHERE id = ${id}`.pipe(
					Effect.orDie,
					Effect.andThen(http.execute(request))
				)
			);
			yield* fetchLink(id).pipe(Effect.provideService(HttpClient.HttpClient, deleting));
			assert.isEmpty(yield* sql`SELECT id FROM links`);
			assert.isEmpty(yield* sql`SELECT link_id FROM link_content`);
			assert.deepStrictEqual(pushes(), []);
			// The message once more, and the dead letters' turn.
			yield* fetchLink(id);
			yield* giveUp(id);
			assert.deepStrictEqual(pushes(), []);
		}).pipe(Effect.provide(Test(() => html(article))))
	);
});

describe("giveUp", () => {
	it.effect("says the site didn't answer when the last try found it down", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* Effect.flip(fetchLink(id));
			yield* giveUp(id);
			assert.strictEqual((yield* row).failure, "unreachable");
		}).pipe(Effect.provide(Test(() => html("Down", 503))))
	);

	it.effect("says the page is too heavy when the last try was stopped halfway", () =>
		Effect.gen(function* () {
			yield* insertPending;
			// The first try finds the site down. The second is stopped while it works on the page.
			yield* Effect.flip(fetchLink(id));
			const halfway = yield* Deferred.make<void>();
			const stopped = Layer.succeed(
				HttpClient.HttpClient,
				HttpClient.make(() =>
					Deferred.succeed(halfway, undefined).pipe(Effect.andThen(Effect.never))
				)
			);
			const fiber = yield* Effect.forkChild(fetchLink(id).pipe(Effect.provide(stopped)));
			yield* Deferred.await(halfway);
			yield* Fiber.interrupt(fiber);
			yield* giveUp(id);
			assert.strictEqual((yield* row).failure, "too_heavy");
		}).pipe(Effect.provide(Test(() => html("Down", 503))))
	);

	it.effect("marks a link failed when its retries ran out", () =>
		Effect.gen(function* () {
			yield* insertPending;
			yield* giveUp(id);
			const result = yield* row;
			assert.strictEqual(result.status, "failed");
			assert.strictEqual(result.failure, "unreachable");
			assert.deepStrictEqual(pushes(), [["alice", id, "failed"]]);
		}).pipe(Effect.provide(Test(() => null)))
	);
});

describe("0002_link_content.sql", () => {
	it.effect("marks links saved before it as not fetched", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* sql`
				INSERT INTO links (id, user_id, url, normalized_url, title, saved_at)
				VALUES (${id}, 'alice', 'https://example.com/a', 'https://example.com/a', NULL, '2026-12-01T10:00:00.000Z')
			`;
			yield* runMigration(migrations.find((m) => m.name === "0002_link_content.sql")!.sql);
			const [link] = yield* sql<{
				status: string;
				failure: string;
			}>`SELECT status, failure FROM links`;
			assert.deepStrictEqual({ ...link }, { status: "failed", failure: "not_fetched" });
		}).pipe(Effect.provide(TestDatabase("0001_links.sql")))
	);
});
