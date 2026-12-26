import { assert, describe, it } from "@effect/vitest";
import { NoteChanged, type LiveEvent } from "@teka/api";
import {
	InvalidCursor,
	LinkId,
	LinkNotFound,
	Links,
	type NewNote,
	NoteId,
	NoteIdTaken,
	NoteNotFound,
	Notes,
	UserId
} from "@teka/domain";
import { DateTime, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { FetchQueue } from "./FetchQueue.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { NotesD1 } from "./NotesD1.ts";
import { TestDatabase } from "./TestDatabase.ts";

let pushed: Array<readonly [UserId, LiveEvent]> = [];

const TestNotes = Layer.unwrap(
	Effect.sync(() => {
		pushed = [];
		return Layer.mergeAll(NotesD1, LinksD1).pipe(
			Layer.provideMerge(LinkContentStore.layer),
			Layer.provide(FetchQueue.layerTest([])),
			Layer.provide(LiveUpdates.layerTest(pushed)),
			Layer.provideMerge(TestDatabase())
		);
	})
);

const alice = UserId.make("alice");
const bob = UserId.make("bob");
// `n` is the end of the id, so a higher one sorts first when times are equal.
const noteId = (n: number) => NoteId.make(`019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0${n}`);

const saveLink = (userId: UserId, path: string, title: string | null = null) =>
	Links.use((links) =>
		links.save({ userId, url: new URL(`https://example.com/${path}`), title, folderId: null })
	).pipe(Effect.map((link) => link.id));

const add = (userId: UserId, linkId: LinkId, n: number, more: Partial<NewNote> = {}) =>
	Notes.use((notes) =>
		notes.add({ userId, note: { id: noteId(n), linkId, text: `Note ${n}`, ...more } })
	);
const edit = (userId: UserId, n: number, text: string) =>
	Notes.use((notes) => notes.edit({ userId, id: noteId(n), text }));
const remove = (userId: UserId, n: number) =>
	Notes.use((notes) => notes.remove({ userId, id: noteId(n) }));
const list = (
	userId: UserId,
	linkId: LinkId | null = null,
	cursor: string | null = null,
	limit = 50
) => Notes.use((notes) => notes.list({ userId, linkId, cursor, limit }));
const texts = (userId: UserId, linkId: LinkId | null = null) =>
	list(userId, linkId).pipe(Effect.map(({ notes }) => notes.map((note) => note.text)));
const count = (userId: UserId, id: LinkId) =>
	Links.use((links) => links.get({ userId, id })).pipe(Effect.map((link) => link.noteCount));

describe("NotesD1", () => {
	it.effect("lists a note with its link's title and address", () =>
		Effect.gen(function* () {
			yield* TestClock.setTime(Date.parse("2026-12-25T10:00:00.000Z"));
			const a = yield* saveLink(alice, "a", "A");
			const added = yield* add(alice, a, 1);
			assert.strictEqual(DateTime.formatIso(added.createdAt), "2026-12-25T10:00:00.000Z");
			assert.isNull(added.editedAt);
			assert.strictEqual(added.link.title, "A");
			assert.strictEqual(added.link.url.href, "https://example.com/a");
			assert.deepStrictEqual((yield* list(alice)).notes, [added]);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("uses the article's title when the user gave none", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			assert.isNull((yield* add(alice, a, 1)).link.title);
			const store = yield* LinkContentStore;
			yield* store.settle(a, {
				status: "ready",
				article: {
					title: "From the page",
					author: null,
					siteName: null,
					publishedAt: null,
					excerpt: null,
					readingMinutes: 1,
					html: "<p>Hi</p>"
				}
			});
			assert.strictEqual((yield* list(alice)).notes[0]!.link.title, "From the page");
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("lists all notes or one link's, and counts them on the link", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			const b = yield* saveLink(alice, "b");
			yield* add(alice, a, 1);
			yield* add(alice, b, 2);
			yield* add(alice, a, 3);
			assert.deepStrictEqual(yield* texts(alice), ["Note 3", "Note 2", "Note 1"]);
			assert.deepStrictEqual(yield* texts(alice, a), ["Note 3", "Note 1"]);
			assert.strictEqual(yield* count(alice, a), 2);
			const { links } = yield* Links.use((service) =>
				service.list({ userId: alice, view: "home", cursor: null, limit: 50 })
			);
			assert.deepStrictEqual(
				links.map((link) => [link.id, link.noteCount]),
				[
					[b, 1],
					[a, 2]
				]
			);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("saves a repeated note once, with its newest text", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			const first = yield* add(alice, a, 1);
			yield* TestClock.adjust("1 minute");
			assert.deepStrictEqual(yield* add(alice, a, 1), first);
			const again = yield* add(alice, a, 1, { text: "Changed before the retry" });
			assert.deepStrictEqual(again.createdAt, first.createdAt);
			assert.deepStrictEqual(yield* texts(alice), ["Changed before the retry"]);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("dates an edit, and leaves a repeated one alone", () =>
		Effect.gen(function* () {
			yield* TestClock.setTime(Date.parse("2026-12-25T10:00:00.000Z"));
			const a = yield* saveLink(alice, "a");
			yield* add(alice, a, 1);
			yield* TestClock.adjust("1 hour");
			const edited = yield* edit(alice, 1, "New");
			assert.strictEqual(edited.text, "New");
			assert.strictEqual(DateTime.formatIso(edited.editedAt!), "2026-12-25T11:00:00.000Z");
			yield* TestClock.adjust("1 hour");
			assert.deepStrictEqual(yield* edit(alice, 1, "New"), edited);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("deletes a note, twice without harm, and restores it with its dates", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			yield* add(alice, a, 1);
			yield* TestClock.adjust("1 hour");
			const before = yield* edit(alice, 1, "New");
			yield* add(alice, a, 2);
			yield* remove(alice, 1);
			yield* remove(alice, 1);
			assert.deepStrictEqual(yield* texts(alice), ["Note 2"]);

			yield* TestClock.adjust("1 hour");
			const { createdAt, editedAt } = before;
			const restored = yield* add(alice, a, 1, { text: "New", restore: { createdAt, editedAt } });
			assert.deepStrictEqual(restored, before);
			assert.deepStrictEqual(yield* texts(alice), ["Note 2", "New"]);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("keeps each user's notes separate", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			const b = yield* saveLink(bob, "b");
			yield* add(alice, a, 1);
			assert.instanceOf(yield* Effect.flip(add(bob, a, 2)), LinkNotFound);
			// Alice's id, on Bob's own link.
			assert.instanceOf(yield* Effect.flip(add(bob, b, 1)), NoteIdTaken);
			assert.instanceOf(yield* Effect.flip(edit(bob, 1, "Mine")), NoteNotFound);
			yield* remove(bob, 1);
			assert.deepStrictEqual(yield* texts(bob), []);
			assert.deepStrictEqual(yield* texts(bob, a), []);
			assert.deepStrictEqual(yield* texts(alice), ["Note 1"]);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("tells the user's tabs about each change, and nothing when nothing changed", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			pushed.length = 0;
			yield* add(alice, a, 1);
			yield* edit(alice, 1, "New");
			yield* remove(alice, 1);
			yield* remove(alice, 1);
			const event = new NoteChanged({ linkId: a });
			assert.deepStrictEqual(pushed, [
				[alice, event],
				[alice, event],
				[alice, event]
			]);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("pages newest first, splitting notes written at the same time", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			for (const n of [1, 2, 3]) yield* add(alice, a, n);
			const first = yield* list(alice, a, null, 2);
			const second = yield* list(alice, a, first.nextCursor, 2);
			assert.deepStrictEqual(
				[first, second].map((page) => page.notes.map((note) => note.text)),
				[["Note 3", "Note 2"], ["Note 1"]]
			);
			assert.isNull(second.nextCursor);

			// One link's cursor means nothing in the list of all notes.
			const error = yield* Effect.flip(list(alice, null, first.nextCursor));
			assert.instanceOf(error, InvalidCursor);
			assert.instanceOf(yield* Effect.flip(list(alice, a, "nonsense")), InvalidCursor);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect("deletes a link's notes with the link", () =>
		Effect.gen(function* () {
			const a = yield* saveLink(alice, "a");
			yield* add(alice, a, 1);
			const sql = yield* SqlClient.SqlClient;
			yield* sql`DELETE FROM links WHERE id = ${a}`;
			assert.strictEqual((yield* sql`SELECT id FROM notes`).length, 0);
		}).pipe(Effect.provide(TestNotes))
	);

	it.effect.each([
		["all notes", "n.user_id = 'alice'", "notes_user_id_created_at_id"],
		["one link's", "n.link_id = 'x' AND l.user_id = 'alice'", "notes_link_id_created_at_id"]
	] as const)("reads %s from an index, without sorting", ([, where, index]) =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const plan = yield* sql.unsafe<{ detail: string }>(
				`EXPLAIN QUERY PLAN SELECT n.*, l.url, c.title FROM notes n
				 JOIN links l ON l.id = n.link_id LEFT JOIN link_content c ON c.link_id = l.id
				 WHERE ${where} ORDER BY n.created_at DESC, n.id DESC LIMIT 51`
			);
			const detail = plan.map((step) => step.detail).join("; ");
			assert.include(detail, index);
			assert.notInclude(detail, "TEMP B-TREE");
		}).pipe(Effect.provide(TestNotes))
	);
});
