import { assert, describe, it } from "@effect/vitest";
import { LinkChanged, LinkRemoved, type LiveEvent } from "@teka/api";
import {
	AlreadyFetching,
	ContentNotReady,
	FolderId,
	InvalidCursor,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	type LinkChanges,
	Links,
	type LinkView,
	TagName,
	UserId
} from "@teka/domain";
import { DateTime, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { FetchQueue } from "./FetchQueue.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { migrations, runMigration, TestDatabase } from "./TestDatabase.ts";

// What `save` and `refetch` sent to the queue and pushed to the tabs, newest last.
let sent: Array<LinkId> = [];
let pushed: Array<readonly [UserId, LiveEvent]> = [];

const pushes = (): ReadonlyArray<ReadonlyArray<unknown>> =>
	pushed.map(([user, event]) =>
		event instanceof LinkChanged ? [user, event.id, event.status] : [user, event]
	);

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
		return yield* links.save({ userId, url: new URL(url), title, folderId: null });
	});

const list = (userId: UserId, cursor: string | null, limit: number, view: LinkView = "home") =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.list({ userId, view, cursor, limit });
	});

const get = (userId: UserId, id: LinkId) =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.get({ userId, id });
	});

const update = (userId: UserId, id: LinkId, changes: LinkChanges) =>
	Effect.gen(function* () {
		const links = yield* Links;
		return yield* links.update({ userId, id, changes });
	});

const idsIn = (view: LinkView) =>
	list(alice, null, 50, view).pipe(Effect.map(({ links }) => links.map((link) => link.id)));

const iso = (date: DateTime.Utc | null) => (date === null ? null : DateTime.formatIso(date));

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

			assert.deepStrictEqual(error, new LinkAlreadySaved({ linkId: first.id, archived: false }));
			assert.strictEqual((yield* list(alice, null, 50)).links.length, 1);

			// An archived link stays archived.
			yield* update(alice, first.id, { archived: true });
			const again = yield* Effect.flip(save(alice, "https://example.com/a"));
			assert.deepStrictEqual(again, new LinkAlreadySaved({ linkId: first.id, archived: true }));
			assert.deepStrictEqual(yield* idsIn("home"), []);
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
			assert.deepStrictEqual(pushes(), [[alice, saved.id, "pending"]]);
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
			assert.deepStrictEqual(pushes(), [
				[alice, saved.id, "pending"],
				[alice, saved.id, "pending"]
			]);

			// A second click while it is pending queues nothing.
			const twice = yield* Effect.flip(links.refetch({ userId: alice, id: saved.id }));
			assert.instanceOf(twice, AlreadyFetching);
			assert.strictEqual(sent.length, 2);
			assert.strictEqual(pushed.length, 2);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("moves an archived link out of Home, and keeps it in Favorites", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "https://example.com/a");
			const b = yield* save(alice, "https://example.com/b");
			yield* update(alice, a.id, { favorited: true });
			yield* update(alice, a.id, { archived: true });
			assert.deepStrictEqual(yield* idsIn("home"), [b.id]);
			assert.deepStrictEqual(yield* idsIn("favorites"), [a.id]);
			assert.deepStrictEqual(yield* idsIn("archived"), [a.id]);

			const back = yield* update(alice, a.id, { archived: false });
			assert.isNull(back.archivedAt);
			assert.isNotNull(back.favoritedAt);
			assert.deepStrictEqual(yield* idsIn("home"), [b.id, a.id]);
			assert.deepStrictEqual(yield* idsIn("archived"), []);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("keeps the first date when a change is repeated", () =>
		Effect.gen(function* () {
			yield* TestClock.setTime(Date.parse("2026-12-24T10:00:00.000Z"));
			const { id } = yield* save(alice, "https://example.com/a");
			yield* update(alice, id, { favorited: true });
			yield* TestClock.adjust("1 hour");
			const again = yield* update(alice, id, { favorited: true });
			assert.strictEqual(iso(again.favoritedAt), "2026-12-24T10:00:00.000Z");

			yield* update(alice, id, { favorited: false });
			const later = yield* update(alice, id, { favorited: true });
			assert.strictEqual(iso(later.favoritedAt), "2026-12-24T11:00:00.000Z");
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("changes only the owner's link, and tells the owner's tabs", () =>
		Effect.gen(function* () {
			const { id } = yield* save(alice, "https://example.com/a");
			pushed.length = 0;
			const error = yield* Effect.flip(update(bob, id, { archived: true }));
			assert.instanceOf(error, LinkNotFound);
			assert.isNull((yield* get(alice, id)).archivedAt);
			assert.deepStrictEqual(pushed, []);

			yield* update(alice, id, { archived: true });
			assert.deepStrictEqual(pushes(), [[alice, id, "pending"]]);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect.each(["favorites", "archived"] as const)(
		"pages %s by when it happened, splitting equal times",
		(view) =>
			Effect.gen(function* () {
				const on = view === "favorites" ? { favorited: true } : { archived: true };
				const a = yield* save(alice, "https://example.com/a");
				const b = yield* save(alice, "https://example.com/b");
				const c = yield* save(alice, "https://example.com/c");
				yield* save(alice, "https://example.com/d");
				// c first, then a and b at the same time: the save order doesn't matter.
				yield* update(alice, c.id, on);
				yield* TestClock.adjust("1 second");
				yield* update(alice, a.id, on);
				yield* update(alice, b.id, on);

				const first = yield* list(alice, null, 1, view);
				const second = yield* list(alice, first.nextCursor, 1, view);
				const third = yield* list(alice, second.nextCursor, 1, view);
				assert.deepStrictEqual(
					[first, second, third].map((page) => page.links.map((link) => link.id)),
					[[b.id], [a.id], [c.id]]
				);
				assert.isNull(third.nextCursor);
			}).pipe(Effect.provide(TestLinks))
	);

	it.effect("rejects a cursor from another list", () =>
		Effect.gen(function* () {
			yield* save(alice, "https://example.com/a");
			yield* save(alice, "https://example.com/b");
			const { nextCursor } = yield* list(alice, null, 1);
			const error = yield* Effect.flip(list(alice, nextCursor, 1, "favorites"));
			assert.instanceOf(error, InvalidCursor);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect.each([
		["home", "saved_at IS NOT NULL AND archived_at IS NULL", "saved_at"],
		["favorites", "favorited_at IS NOT NULL", "favorited_at"],
		["archived", "archived_at IS NOT NULL", "archived_at"]
	] as const)("reads %s from an index, without sorting", ([, where, column]) =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const plan = yield* sql.unsafe<{ detail: string }>(
				`EXPLAIN QUERY PLAN SELECT * FROM links WHERE user_id = 'alice' AND ${where}
				 ORDER BY ${column} DESC, id DESC LIMIT 51`
			);
			const detail = plan.map((step) => step.detail).join("; ");
			assert.include(detail, `links_user_id_${column}_id`);
			assert.notInclude(detail, "TEMP B-TREE");
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect("changes and clears the title, and no other field does", () =>
		Effect.gen(function* () {
			const { id } = yield* save(alice, "https://example.com/a", "Mine");
			assert.strictEqual((yield* update(alice, id, { favorited: true })).title, "Mine");
			const renamed = yield* update(alice, id, { title: "New" });
			assert.strictEqual(renamed.title, "New");
			assert.isNotNull(renamed.favoritedAt);
			assert.instanceOf(yield* Effect.flip(update(bob, id, { title: "Bob's" })), LinkNotFound);
			assert.isNull((yield* update(alice, id, { title: null })).title);
		}).pipe(Effect.provide(TestLinks))
	);

	it.effect(
		"deletes a link with its article, notes, tag pairings and search rows, and no other",
		() =>
			Effect.gen(function* () {
				const links = yield* Links;
				const store = yield* LinkContentStore;
				const sql = yield* SqlClient.SqlClient;
				const folderId = FolderId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d50");
				yield* sql`INSERT INTO folders (id, user_id, name, name_key) VALUES (${folderId}, 'alice', 'F', 'f')`;
				const [a, b] = [
					yield* save(alice, "https://example.com/a"),
					yield* save(alice, "https://example.com/b")
				];
				for (const { id } of [a, b]) {
					yield* store.settle(id, { status: "ready", article });
					yield* update(alice, id, { folderId });
					yield* links.tag({ userId: alice, id, name: TagName.make("sync") });
					yield* sql`
					INSERT INTO notes (id, user_id, link_id, text, created_at)
					VALUES (${`note-${id}`}, 'alice', ${id}, 'A note', '2026-12-26T10:00:00.000Z')
				`;
				}
				const count = (table: string) =>
					sql
						.unsafe<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)
						.pipe(Effect.map(([row]) => row!.n));
				const owned = [
					"links",
					"link_content",
					"notes",
					"link_tags",
					"links_search",
					"notes_search"
				] as const;
				pushed.length = 0;

				// Another user's: nothing happens, and the answer is the same.
				yield* links.remove({ userId: bob, id: a.id });
				for (const table of owned) assert.strictEqual(yield* count(table), 2, table);
				assert.deepStrictEqual(pushed, []);

				yield* links.remove({ userId: alice, id: a.id });
				for (const table of owned) assert.strictEqual(yield* count(table), 1, table);
				for (const table of ["folders", "tags"]) assert.strictEqual(yield* count(table), 1, table);
				assert.instanceOf(yield* Effect.flip(get(alice, a.id)), LinkNotFound);
				assert.strictEqual((yield* get(alice, b.id)).noteCount, 1);

				// Again: still fine, and the tabs heard it once.
				yield* links.remove({ userId: alice, id: a.id });
				assert.deepStrictEqual(pushed, [[alice, new LinkRemoved({ id: a.id })]]);

				// The address can be saved again, as a new link.
				assert.notStrictEqual((yield* save(alice, "https://example.com/a")).id, a.id);
			}).pipe(Effect.provide(TestLinks))
	);
});

describe("0003_favorites_archive.sql", () => {
	it.effect("keeps links saved before it, neither favorite nor archived", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* sql`
				INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, status)
				VALUES ('019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e', 'alice', 'https://example.com/a', 'https://example.com/a', 'A', '2026-12-01T10:00:00.000Z', 'ready')
			`;
			yield* runMigration(migrations.find((m) => m.name === "0003_favorites_archive.sql")!.sql);
			const [link] = yield* sql`SELECT title, status, favorited_at, archived_at FROM links`;
			assert.deepStrictEqual(
				{ ...link },
				{ title: "A", status: "ready", favorited_at: null, archived_at: null }
			);
		}).pipe(Effect.provide(TestDatabase("0002_link_content.sql")))
	);
});
