import { readFileSync } from "node:fs";
import { SqliteClient } from "@effect/sql-sqlite-node";
import { assert, describe, it } from "@effect/vitest";
import { InvalidCursor, LinkAlreadySaved, LinkId, LinkNotFound, Links, UserId } from "@teka/domain";
import { DateTime, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { LinksD1 } from "./LinksD1.ts";

const migration = readFileSync(new URL("../migrations/0001_links.sql", import.meta.url), "utf8");

// A fresh in-memory SQLite database with our migration applied. better-auth owns the real
// `user` table, so a one-column stand-in satisfies the foreign key.
const Database = Layer.effectDiscard(
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		yield* sql`CREATE TABLE "user" (id TEXT PRIMARY KEY)`;
		yield* sql`INSERT INTO "user" (id) VALUES ('alice'), ('bob')`;
		for (const statement of migration.split(";").filter((s) => s.trim() !== "")) {
			yield* sql.unsafe(statement);
		}
	})
).pipe(Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })));

const TestLinks = LinksD1.pipe(Layer.provide(Database));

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
});
