import { assert, describe, it } from "@effect/vitest";
import {
	LinkId,
	Links,
	type MarkedText,
	NoteId,
	Notes,
	Search,
	searchWords,
	UserId
} from "@teka/domain";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import type { Article } from "./extract/article.ts";
import { FetchQueue } from "./FetchQueue.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { NotesD1 } from "./NotesD1.ts";
import { SearchD1 } from "./SearchD1.ts";
import { migrations, runMigration, TestDatabase } from "./TestDatabase.ts";

const TestSearch = Layer.unwrap(
	Effect.sync(() =>
		Layer.mergeAll(LinksD1, NotesD1, SearchD1).pipe(
			Layer.provideMerge(LinkContentStore.layer),
			Layer.provide(FetchQueue.layerTest([])),
			Layer.provide(LiveUpdates.layerTest([])),
			Layer.provideMerge(TestDatabase())
		)
	)
);

const alice = UserId.make("alice");
const bob = UserId.make("bob");
const noteId = (n: number) => NoteId.make(`019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0${n}`);

const save = (userId: UserId, url: string, title: string | null = null) =>
	Links.use((links) => links.save({ userId, url: new URL(url), title, folderId: null })).pipe(
		Effect.map((link) => link.id)
	);
const settle = (id: LinkId, article: Partial<Article>) =>
	LinkContentStore.use((store) =>
		store.settle(id, {
			status: "ready",
			article: {
				title: null,
				author: null,
				siteName: null,
				publishedAt: null,
				excerpt: null,
				readingMinutes: 1,
				html: "<p>Only in the body</p>",
				...article
			}
		})
	);
const addNote = (userId: UserId, linkId: LinkId, n: number, text: string) =>
	Notes.use((notes) => notes.add({ userId, note: { id: noteId(n), linkId, text } }));
const search = (text: string, userId = alice) =>
	Search.use((service) => service.search({ userId, text }));

/** "Local-first" with "first" found → "Local-[first]". */
const show = (text: MarkedText | null) =>
	text?.map((piece) => (piece.match ? `[${piece.text}]` : piece.text)).join("") ?? null;
const linkIds = (text: string, userId = alice) =>
	search(text, userId).pipe(Effect.map(({ links }) => links.map((link) => link.id)));
const notes = (text: string, userId = alice) =>
	search(text, userId).pipe(Effect.map((found) => found.notes.map((note) => show(note.text))));
const indexed = Effect.gen(function* () {
	const sql = yield* SqlClient.SqlClient;
	const [row] = yield* sql<{ links: number; notes: number }>`
		SELECT (SELECT COUNT(*) FROM links_search) AS links, (SELECT COUNT(*) FROM notes_search) AS notes
	`;
	return row;
});

describe("searchWords", () => {
	it("leaves out short words, and what the index doesn't have of an address", () => {
		assert.deepStrictEqual(searchWords("  go concurrency\nin C++ "), ["concurrency", "C++"]);
		assert.deepStrictEqual(searchWords("https://www.example.com/a/ http://b.example"), [
			"example.com/a",
			"b.example"
		]);
		assert.deepStrictEqual(searchWords("https://"), []);
		// Characters, not UTF-16 units.
		assert.deepStrictEqual(searchWords("😀😀 日本語"), ["日本語"]);
	});
});

describe("SearchD1", () => {
	it.effect("finds a link by title, address, site, author and excerpt, and marks where", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://www.martinfowler.com/articles/lmax.html");
			yield* settle(id, {
				title: "The LMAX Architecture",
				siteName: "Bliki",
				author: "Martin Fowler",
				excerpt: "LMAX is a new retail financial trading platform."
			});
			const found = Effect.fnUntraced(function* (text: string) {
				const [link] = (yield* search(text)).links;
				return link && [link.title, link.address, link.site, link.author, link.excerpt].map(show);
			});
			const [title, address, site, author] = [
				"The LMAX Architecture",
				"martinfowler.com/articles/lmax.html",
				"Bliki",
				"Martin Fowler"
			];
			assert.deepStrictEqual(yield* found("archi"), [
				"The LMAX [Archi]tecture",
				address,
				site,
				author,
				null
			]);
			assert.deepStrictEqual(yield* found("FOWL"), [
				title,
				"martin[fowl]er.com/articles/lmax.html",
				site,
				"Martin [Fowl]er",
				null
			]);
			assert.deepStrictEqual((yield* found("blik"))?.[2], "[Blik]i");
			assert.deepStrictEqual(yield* found("retail"), [
				title,
				address,
				site,
				author,
				"LMAX is a new [retail] financial trading platform."
			]);
			// Not the article itself, and not what every address has.
			assert.deepStrictEqual(yield* linkIds("body"), []);
			assert.deepStrictEqual(yield* linkIds("https"), []);
			assert.deepStrictEqual(yield* linkIds("www"), []);
			// A pasted address.
			assert.deepStrictEqual(yield* linkIds("https://www.martinfowler.com/articles/lmax.html"), [
				id
			]);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("needs every word, in any field and order", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "https://example.com/a", "Local-first software");
			yield* settle(a, { author: "Martin Kleppmann" });
			yield* save(alice, "https://example.com/b", "Local news");
			assert.deepStrictEqual(yield* linkIds("local first"), [a]);
			assert.deepStrictEqual(yield* linkIds("kleppmann local"), [a]);
			assert.deepStrictEqual(yield* linkIds("kleppmann news"), []);
			// "of" is too short to look for, so it doesn't count.
			assert.deepStrictEqual(yield* linkIds("first of"), [a]);
			assert.deepStrictEqual(yield* search("of"), { links: [], notes: [] });
			assert.deepStrictEqual(yield* search("  "), { links: [], notes: [] });
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("ignores accents, but not the Polish ł", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://example.com/a", "Książka: Główny świat");
			assert.deepStrictEqual(yield* linkIds("ksiazka swiat"), [id]);
			assert.deepStrictEqual(yield* linkIds("GŁOWNY"), [id]);
			assert.deepStrictEqual(yield* linkIds("glowny"), []);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("takes what the user types as text, never as a query", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://example.com/a", 'Learn C++ "fast" AND well (2026)*');
			for (const text of ["c++", '"fast"', "AND", "(2026)*", 'fast"', "learn\u0000"]) {
				assert.deepStrictEqual(yield* linkIds(text), [id], text);
			}
			for (const text of [
				'"""',
				"NOT learn",
				"title:learn",
				"lea*",
				"^learn",
				"NEAR(learn fast)",
				"learn OR nothing",
				"'; DROP TABLE links; --",
				"{title}: learn",
				"learn\u0000nothing",
				"%earn",
				"abc ".repeat(50)
			]) {
				assert.deepStrictEqual(yield* linkIds(text), [], text);
			}
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("finds only the user's own links and notes", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "https://example.com/a", "Shared words");
			const b = yield* save(bob, "https://example.com/a", "Shared words");
			yield* addNote(alice, a, 1, "Shared by Alice");
			yield* addNote(bob, b, 2, "Shared by Bob");
			assert.deepStrictEqual(yield* linkIds("shared"), [a]);
			assert.deepStrictEqual(yield* linkIds("shared", bob), [b]);
			assert.deepStrictEqual(yield* notes("shared"), ["[Shared] by Alice"]);
			assert.deepStrictEqual(yield* notes("shared", bob), ["[Shared] by Bob"]);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("follows an article that arrives, changes and goes", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://example.com/a");
			assert.deepStrictEqual(yield* linkIds("example"), [id]);
			yield* settle(id, { title: "First title", author: "Ada Lovelace", excerpt: "Engines" });
			assert.deepStrictEqual(yield* linkIds("lovelace engines"), [id]);
			// Fetched again.
			yield* settle(id, { title: "Second title", author: "Grace Hopper" });
			assert.deepStrictEqual(yield* linkIds("lovelace"), []);
			assert.deepStrictEqual(yield* linkIds("engines"), []);
			assert.deepStrictEqual(yield* linkIds("second hopper"), [id]);
			// Fetched again, and failed: the article is deleted.
			const store = yield* LinkContentStore;
			yield* store.settle(id, { status: "failed", failure: "unreachable" });
			assert.deepStrictEqual(yield* linkIds("hopper"), []);
			assert.deepStrictEqual(yield* linkIds("example"), [id]);
			assert.deepStrictEqual(yield* indexed, { links: 1, notes: 0 });
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("follows a new title, which wins over the article's", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const id = yield* save(alice, "https://example.com/a", "Mine");
			yield* settle(id, { title: "Theirs", author: "Ada" });
			assert.deepStrictEqual(yield* linkIds("theirs"), []);
			const links = yield* Links;
			yield* links.update({ userId: alice, id, changes: { title: "Renamed" } });
			assert.deepStrictEqual(yield* linkIds("mine"), []);
			assert.deepStrictEqual(yield* linkIds("renamed ada"), [id]);
			yield* links.update({ userId: alice, id, changes: { title: null } });
			assert.deepStrictEqual(yield* linkIds("theirs"), [id]);

			// Another change doesn't write the row again.
			yield* sql`UPDATE links_search SET title = 'Untouched'`;
			yield* links.update({ userId: alice, id, changes: { favorited: true } });
			assert.deepStrictEqual(yield* linkIds("untouched"), [id]);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("follows a note that is added, edited, deleted and restored", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://example.com/a", "A link");
			yield* addNote(alice, id, 1, "Compare\n\nwith Automerge");
			const [found] = (yield* search("automerge")).notes;
			assert.strictEqual(show(found!.text), "Compare with [Automerge]");
			assert.strictEqual(found!.link.title, "A link");
			// The same note sent again, with other text (ADR 11).
			yield* addNote(alice, id, 1, "Compare with Yjs");
			assert.deepStrictEqual(yield* notes("automerge"), []);
			yield* Notes.use((all) => all.edit({ userId: alice, id: noteId(1), text: "About Loro" }));
			assert.deepStrictEqual(yield* notes("yjs"), []);
			assert.deepStrictEqual(yield* notes("loro"), ["About [Loro]"]);
			yield* Notes.use((all) => all.remove({ userId: alice, id: noteId(1) }));
			assert.deepStrictEqual(yield* notes("loro"), []);
			yield* addNote(alice, id, 1, "About Loro");
			assert.deepStrictEqual(yield* notes("loro"), ["About [Loro]"]);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("cuts a long note around the match", () =>
		Effect.gen(function* () {
			const id = yield* save(alice, "https://example.com/a");
			yield* addNote(alice, id, 1, `${"before ".repeat(200)}needle${" after".repeat(200)}`);
			const [text] = yield* notes("needle");
			assert.match(text!, /^…before .*\[needle\] after .*…$/);
			assert.isBelow(text!.length, 80);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("keeps nothing of a deleted link or user", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const a = yield* save(alice, "https://example.com/a", "First");
			const b = yield* save(alice, "https://example.com/b", "Second");
			const c = yield* save(bob, "https://example.com/c", "Third");
			for (const id of [a, b, c]) yield* settle(id, { author: "Ada" });
			yield* addNote(alice, a, 1, "One");
			yield* addNote(alice, b, 2, "Two");
			yield* sql`DELETE FROM links WHERE id = ${a}`;
			assert.deepStrictEqual(yield* indexed, { links: 2, notes: 1 });
			yield* sql`DELETE FROM "user" WHERE id = 'alice'`;
			assert.deepStrictEqual(yield* indexed, { links: 1, notes: 0 });
			assert.deepStrictEqual(yield* linkIds("third", bob), [c]);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("puts a match in the title before one in the excerpt, and says what is archived", () =>
		Effect.gen(function* () {
			const inExcerpt = yield* save(alice, "https://example.com/a", "Something else");
			yield* settle(inExcerpt, { excerpt: "Databases" });
			const inTitle = yield* save(alice, "https://example.com/b", "Databases");
			yield* settle(inTitle, { excerpt: "Something else" });
			for (const n of [1, 2, 3, 4]) yield* save(alice, `https://example.com/${n}`, "Unrelated");
			yield* Links.use((links) =>
				links.update({ userId: alice, id: inExcerpt, changes: { archived: true } })
			);
			assert.deepStrictEqual(
				(yield* search("databases")).links.map((link) => [link.id, link.archived]),
				[
					[inTitle, false],
					[inExcerpt, true]
				]
			);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("answers with 20 links at most", () =>
		Effect.gen(function* () {
			for (let n = 0; n < 25; n++) yield* save(alice, `https://example.com/${n}`, "Same");
			assert.strictEqual((yield* linkIds("same")).length, 20);
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("lets the index sort, and finds each link by its rowid", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const plan = yield* sql.unsafe<{ detail: string }>(
				`EXPLAIN QUERY PLAN SELECT l.id FROM links_search JOIN links l ON l.rowid = links_search.rowid
				 WHERE links_search MATCH '"abc"' AND links_search.user_id = 'alice'
					AND links_search.rank MATCH 'bm25(10.0, 4.0, 3.0, 3.0, 1.0)'
				 ORDER BY links_search.rank LIMIT 20`
			);
			const detail = plan.map((step) => step.detail).join("; ");
			assert.include(detail, "INTEGER PRIMARY KEY (rowid=?)");
			assert.notInclude(detail, "TEMP B-TREE");
		}).pipe(Effect.provide(TestSearch))
	);

	it.effect("indexes what was saved before the migration, and can run again", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* sql`
				INSERT INTO links (id, user_id, url, normalized_url, title, saved_at) VALUES
					('L1', 'alice', 'https://www.example.com/', 'a', NULL, 't'),
					('L2', 'alice', 'https://b.example/www.html', 'b', 'Mine', 't')
			`;
			yield* sql`
				INSERT INTO link_content (link_id, kind, title, author, reading_minutes, body, fetched_at)
				VALUES ('L1', 'article', 'Theirs', 'Ada', 1, '', 't'), ('L2', 'article', 'Theirs', NULL, 1, '', 't')
			`;
			yield* sql`
				INSERT INTO notes (id, user_id, link_id, text, created_at) VALUES ('N1', 'alice', 'L1', 'A note', 't')
			`;
			const migration = migrations.find((m) => m.name === "0006_search.sql")!.sql;
			for (let run = 0; run < 2; run++) {
				yield* runMigration(migration);
				assert.deepStrictEqual(
					yield* sql`SELECT title, address, author, user_id FROM links_search ORDER BY rowid`,
					[
						{ title: "Theirs", address: "example.com", author: "Ada", user_id: "alice" },
						{ title: "Mine", address: "b.example/www.html", author: null, user_id: "alice" }
					]
				);
				assert.deepStrictEqual(yield* sql`SELECT text FROM notes_search`, [{ text: "A note" }]);
			}
		}).pipe(Effect.provide(TestDatabase("0005_folders_tags.sql")))
	);
});
