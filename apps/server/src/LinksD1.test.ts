import { assert, describe, it } from "@effect/vitest";
import type { LiveEvent } from "@teka/api";
import {
	AlreadyFetching,
	ContentNotReady,
	InvalidCursor,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	Links,
	UserId
} from "@teka/domain";
import { DateTime, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { FetchQueue } from "./FetchQueue.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { TestDatabase } from "./TestDatabase.ts";

// What `save` and `refetch` sent to the queue and pushed to the tabs, newest last.
let sent: Array<LinkId> = [];
let pushed: Array<readonly [UserId, LiveEvent]> = [];

const TestLinks = Layer.unwrap(
	Effect.sync(() => {
		sent = [];
		pushed = [];
		return LinksD1.pipe(
			Layer.provideMerge(LinkContentStore.layer),
			Layer.provide(FetchQueue.layerTest(sent)),
			Layer.provide(LiveUpdates.layerTest(pushed)),
			Layer.provideMerge(TestDatabase())
		);
	})
);

const article = {
	title: "Local-first software",
	author: "Martin Kleppmann",
	siteName: "Ink & Switch",
	publishedAt: "2019-04-01",
	excerpt: "You own your data.",
	readingMinutes: 32,
	html: "<p>Hello</p>"
};

const alice = UserId.make("alice");
const bob = UserId.make("bob");

const save = (userId: UserId, url: string, title: string | null = null) =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.save({ userId, url: new URL(url), title });
	});

const list = (userId: UserId, cursor: string | null, limit: number) =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.list({ userId, cursor, limit });
	});

const get = (userId: UserId, id: LinkId) =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.get({ userId, id });
	});

describe("LinksD1", () => {
	it.effect("lists a saved link with the same fields", () =>
		Effect.gen(function* () {
			yield* TestClock.setTime(Date.parse("2026-12-07T10:00:00.000Z"));
			const saved = yield* save(alice, "https://example.com/a", "A");
			const { links, nextCursor } = yield* list(alice, null, 50);

			assert.strictEqual(links.length, 1);
			assert.strictEqual(links[0]!.id, saved.id);
			assert.strictEqual(links[0]!.url.href, "https://example.com/a");
			assert.strictEqual(links[0]!.title, "A");
			assert.strictEqual(DateTime.formatIso(links[0]!.savedAt), "2026-12-07T10:00:00.000Z");
			assert.isNull(nextCursor);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("rejects a URL that normalizes to an already saved one", () =>
		Effect.gen(function* () {
			const first = yield* save(alice, "https://example.com/a?utm_source=x");
			const error = yield* Effect.flip(save(alice, "https://EXAMPLE.com/a/#top"));

			assert.deepStrictEqual(error, new LinkAlreadySaved({ linkId: first.id }));
			assert.strictEqual((yield* list(alice, null, 50)).links.length, 1);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("keeps each user's library separate", () =>
		Effect.gen(function* () {
			yield* save(alice, "https://example.com/a");
			const bobs = yield* save(bob, "https://example.com/a");

			const { links } = yield* list(bob, null, 50);
			assert.deepStrictEqual(
				links.map((link) => link.id),
				[bobs.id]
			);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("pages newest first, splitting links saved at the same time", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "https://example.com/a");
			yield* TestClock.adjust("1 second");
			// b, c and d share saved_at, so only the id orders them.
			const b = yield* save(alice, "https://example.com/b");
			const c = yield* save(alice, "https://example.com/c");
			const d = yield* save(alice, "https://example.com/d");

			const first = yield* list(alice, null, 2);
			assert.deepStrictEqual(
				first.links.map((link) => link.id),
				[d.id, c.id]
			);
			assert.isNotNull(first.nextCursor);

			const second = yield* list(alice, first.nextCursor, 2);
			assert.deepStrictEqual(
				second.links.map((link) => link.id),
				[b.id, a.id]
			);
			assert.isNull(second.nextCursor);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect.each(["not a cursor", btoa("{}"), btoa('{"savedAt":"x","id":"y"}')])(
		"fails with InvalidCursor for %j",
		(cursor) =>
			Effect.gen(function* () {
				const error = yield* Effect.flip(list(alice, cursor, 50));
				assert.instanceOf(error, InvalidCursor);
			}).pipe(Effect.provide(TestLinks))
	);

	it.effect("gets a saved link by id", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a", "A");
			const link = yield* get(alice, saved.id);
			assert.deepStrictEqual(link, saved);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("fails with LinkNotFound for another user's link", () =>
		Effect.gen(function* () {
			const bobs = yield* save(bob, "https://example.com/b");
			const error = yield* Effect.flip(get(alice, bobs.id));
			assert.instanceOf(error, LinkNotFound);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("fails with LinkNotFound for an id nobody saved", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(
				get(alice, LinkId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e"))
			);
			assert.instanceOf(error, LinkNotFound);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("saves a link as pending, queues it and tells the user's tabs", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a");
			assert.strictEqual(saved.status, "pending");
			assert.isNull(saved.article);
			assert.deepStrictEqual(sent, [saved.id]);
			assert.deepStrictEqual(
				pushed.map(([user, event]) => [user, event.id, event.status]),
				[[alice, saved.id, "pending"]]
			);
			assert.strictEqual((yield* get(alice, saved.id)).status, "pending");
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("lists a fetched article's summary, never its body", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a");
			const store = yield* LinkContentStore;
			yield* store.settle(saved.id, { status: "ready", article });

			const [link] = (yield* list(alice, null, 50)).links;
			assert.strictEqual(link!.status, "ready");
			assert.strictEqual(link!.article?.title, "Local-first software");
			assert.strictEqual(link!.article?.readingMinutes, 32);
			assert.notProperty(link!.article, "html");

			const links = yield* Links;
			const content = yield* links.content({ userId: alice, id: saved.id });
			assert.strictEqual(content.html, "<p>Hello</p>");
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("answers ContentNotReady while the article isn't there", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a");
			const links = yield* Links;
			const error = yield* Effect.flip(links.content({ userId: alice, id: saved.id }));
			assert.deepStrictEqual(error, new ContentNotReady({ status: "pending" }));
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("refetches a failed link once, and only the owner's", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a");
			const store = yield* LinkContentStore;
			yield* store.settle(saved.id, { status: "blocked", failure: "refused" });
			const links = yield* Links;

			const missing = yield* Effect.flip(links.refetch({ userId: bob, id: saved.id }));
			assert.instanceOf(missing, LinkNotFound);

			const again = yield* links.refetch({ userId: alice, id: saved.id });
			assert.strictEqual(again.status, "pending");
			assert.isNull(again.failure);
			assert.deepStrictEqual(sent, [saved.id, saved.id]);
			assert.deepStrictEqual(
				pushed.map(([user, event]) => [user, event.status]),
				[
					[alice, "pending"],
					[alice, "pending"]
				]
			);

			// A second click while it is pending queues nothing.
			const twice = yield* Effect.flip(links.refetch({ userId: alice, id: saved.id }));
			assert.instanceOf(twice, AlreadyFetching);
			assert.strictEqual(sent.length, 2);
			assert.strictEqual(pushed.length, 2);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("deletes the article when a link is deleted", () =>
		Effect.gen(function* () {
			const saved = yield* save(alice, "https://example.com/a");
			const store = yield* LinkContentStore;
			yield* store.settle(saved.id, { status: "ready", article });
			const sql = yield* SqlClient.SqlClient;
			yield* sql`DELETE FROM links WHERE id = ${saved.id}`;
			assert.isNull(yield* store.get(saved.id));
		}).pipe(Effect.provide(TestLinks))
	);
});
