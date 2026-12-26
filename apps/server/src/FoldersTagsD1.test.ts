import { assert, describe, it } from "@effect/vitest";
import { FolderChanged, LinkChanged, type LiveEvent, TagChanged } from "@teka/api";
import {
	Folder,
	FolderId,
	FolderNameTaken,
	FolderNotFound,
	Folders,
	InvalidCursor,
	type LinkChanges,
	LinkId,
	LinkNotFound,
	Links,
	Tag,
	TagId,
	TagNameTaken,
	TagNotFound,
	Tags,
	UserId
} from "@teka/domain";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { FetchQueue } from "./FetchQueue.ts";
import { FoldersD1 } from "./FoldersD1.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { TagsD1 } from "./TagsD1.ts";
import { migrations, runMigration, TestDatabase } from "./TestDatabase.ts";

let pushed: Array<readonly [UserId, LiveEvent]> = [];

const TestLibrary = Layer.unwrap(
	Effect.sync(() => {
		pushed = [];
		return Layer.mergeAll(LinksD1, FoldersD1, TagsD1).pipe(
			Layer.provideMerge(LinkContentStore.layer),
			Layer.provide(FetchQueue.layerTest([])),
			Layer.provide(LiveUpdates.layerTest(pushed)),
			Layer.provideMerge(TestDatabase())
		);
	})
);

const alice = UserId.make("alice");
const bob = UserId.make("bob");
const nobody = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0f";

const save = (userId: UserId, path: string, folderId: FolderId | null = null) =>
	Links.use((links) =>
		links.save({ userId, url: new URL(`https://example.com/${path}`), title: path, folderId })
	).pipe(Effect.map((link) => link.id));
const get = (userId: UserId, id: LinkId) => Links.use((links) => links.get({ userId, id }));
const update = (userId: UserId, id: LinkId, changes: LinkChanges) =>
	Links.use((links) => links.update({ userId, id, changes }));
const tag = (userId: UserId, id: LinkId, name: string) =>
	Links.use((links) => links.tag({ userId, id, name }));
const untag = (userId: UserId, id: LinkId, tagId: TagId) =>
	Links.use((links) => links.untag({ userId, id, tagId }));

const addFolder = (userId: UserId, name: string) =>
	Folders.use((folders) => folders.create({ userId, name }));
const renameFolder = (userId: UserId, id: FolderId, name: string) =>
	Folders.use((service) => service.rename({ userId, id, name }));
const folders = (userId: UserId) => Folders.use((service) => service.list(userId));
const addTag = (userId: UserId, name: string) => Tags.use((tags) => tags.create({ userId, name }));
const tags = (userId: UserId) => Tags.use((service) => service.list(userId));

const inFolder = (userId: UserId, folderId: FolderId, cursor: string | null = null, limit = 50) =>
	Links.use((links) => links.listFolder({ userId, folderId, cursor, limit }));
const withTag = (userId: UserId, tagId: TagId, cursor: string | null = null, limit = 50) =>
	Links.use((links) => links.listTag({ userId, tagId, cursor, limit }));

const summary = (list: ReadonlyArray<Folder | Tag>) =>
	list.map(({ name, linkCount }) => [name, linkCount]);

describe("FoldersD1", () => {
	it.effect("lists folders by name, without case, with how many links each has", () =>
		Effect.gen(function* () {
			const work = yield* addFolder(alice, "Work");
			yield* addFolder(alice, "über");
			yield* addFolder(alice, "design");
			yield* save(alice, "a", work.id);
			const b = yield* save(alice, "b", work.id);
			yield* save(alice, "c");
			// Archived links stay in their folder, and count.
			yield* update(alice, b, { archived: true });
			assert.deepStrictEqual(summary(yield* folders(alice)), [
				["design", 0],
				["Work", 2],
				["über", 0]
			]);
			assert.deepStrictEqual(yield* folders(bob), []);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("refuses a name that is taken, in any case, but not another user's", () =>
		Effect.gen(function* () {
			const design = yield* addFolder(alice, "Über Design");
			const work = yield* addFolder(alice, "Work");
			assert.instanceOf(yield* Effect.flip(addFolder(alice, "über design")), FolderNameTaken);
			assert.instanceOf(
				yield* Effect.flip(renameFolder(alice, work.id, "ÜBER DESIGN")),
				FolderNameTaken
			);
			// Its own name in another case is fine.
			assert.strictEqual(
				(yield* renameFolder(alice, design.id, "über design")).name,
				"über design"
			);
			assert.deepStrictEqual(summary(yield* folders(alice)), [
				["Work", 0],
				["über design", 0]
			]);
			yield* addFolder(bob, "Work");
			assert.instanceOf(yield* Effect.flip(renameFolder(bob, work.id, "Mine")), FolderNotFound);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("keeps a deleted folder's links, with no folder", () =>
		Effect.gen(function* () {
			const work = yield* addFolder(alice, "Work");
			const a = yield* save(alice, "a", work.id);
			const remove = (userId: UserId) =>
				Folders.use((service) => service.remove({ userId, id: work.id }));
			yield* remove(bob);
			assert.strictEqual((yield* get(alice, a)).folderId, work.id);
			pushed.length = 0;
			yield* remove(alice);
			yield* remove(alice);
			assert.isNull((yield* get(alice, a)).folderId);
			assert.instanceOf(yield* Effect.flip(inFolder(alice, work.id)), FolderNotFound);
			// Once: the second time nothing changed.
			assert.deepStrictEqual(pushed, [[alice, new FolderChanged({ id: work.id })]]);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("moves a link between folders and out of them, and only the owner's", () =>
		Effect.gen(function* () {
			const work = yield* addFolder(alice, "Work");
			const bobs = yield* addFolder(bob, "Work");
			const a = yield* save(alice, "a");
			assert.strictEqual((yield* update(alice, a, { folderId: work.id })).folderId, work.id);
			// Another change leaves the folder alone.
			assert.strictEqual((yield* update(alice, a, { favorited: true })).folderId, work.id);
			for (const id of [bobs.id, FolderId.make(nobody)]) {
				const error = yield* Effect.flip(update(alice, a, { folderId: id, archived: true }));
				assert.instanceOf(error, FolderNotFound);
			}
			assert.isNull((yield* get(alice, a)).archivedAt);
			assert.instanceOf(yield* Effect.flip(save(alice, "b", bobs.id)), FolderNotFound);
			assert.instanceOf(yield* Effect.flip(update(bob, a, { folderId: bobs.id })), LinkNotFound);
			assert.instanceOf(yield* Effect.flip(update(bob, a, { folderId: work.id })), LinkNotFound);
			assert.isNull((yield* update(alice, a, { folderId: null })).folderId);
		}).pipe(Effect.provide(TestLibrary))
	);
});

describe("TagsD1", () => {
	it.effect("creates a tag once, however often links get it", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "a");
			const b = yield* save(alice, "b");
			const first = yield* tag(alice, a, "sync");
			assert.deepStrictEqual(yield* tag(alice, a, "sync"), first);
			assert.deepStrictEqual((yield* tag(alice, b, "sync")).tagIds, first.tagIds);
			yield* tag(alice, a, "css");
			assert.strictEqual((yield* get(alice, a)).tagIds.length, 2);
			assert.deepStrictEqual(summary(yield* tags(alice)), [
				["css", 1],
				["sync", 2]
			]);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("creates no tag when the link is missing or another user's", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "a");
			assert.instanceOf(yield* Effect.flip(tag(bob, a, "sync")), LinkNotFound);
			assert.instanceOf(yield* Effect.flip(tag(alice, LinkId.make(nobody), "x")), LinkNotFound);
			assert.deepStrictEqual(yield* tags(alice), []);
			assert.deepStrictEqual(yield* tags(bob), []);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("keeps users' tags of the same name apart", () =>
		Effect.gen(function* () {
			const mine = yield* tag(alice, yield* save(alice, "a"), "sync");
			const bobs = yield* tag(bob, yield* save(bob, "a"), "sync");
			assert.notDeepEqual(mine.tagIds, bobs.tagIds);
			assert.deepStrictEqual(summary(yield* tags(alice)), [["sync", 1]]);
			assert.instanceOf(yield* Effect.flip(withTag(bob, mine.tagIds[0]!)), TagNotFound);
			assert.instanceOf(yield* Effect.flip(untag(bob, mine.id, mine.tagIds[0]!)), LinkNotFound);
			assert.deepStrictEqual((yield* get(alice, mine.id)).tagIds, mine.tagIds);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("takes a tag off a link, twice without harm, and keeps the tag", () =>
		Effect.gen(function* () {
			const { id, tagIds } = yield* tag(alice, yield* save(alice, "a"), "sync");
			assert.deepStrictEqual((yield* untag(alice, id, tagIds[0]!)).tagIds, []);
			assert.deepStrictEqual((yield* untag(alice, id, tagIds[0]!)).tagIds, []);
			assert.deepStrictEqual(summary(yield* tags(alice)), [["sync", 0]]);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("renames a tag, but not to a name that is taken", () =>
		Effect.gen(function* () {
			const css = yield* addTag(alice, "css");
			yield* addTag(alice, "sync");
			assert.instanceOf(yield* Effect.flip(addTag(alice, "css")), TagNameTaken);
			const rename = (name: string) =>
				Tags.use((service) => service.rename({ userId: alice, id: css.id, name }));
			assert.instanceOf(yield* Effect.flip(rename("sync")), TagNameTaken);
			assert.strictEqual((yield* rename("styles")).name, "styles");
			assert.deepStrictEqual(summary(yield* tags(alice)), [
				["styles", 0],
				["sync", 0]
			]);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("deletes the pairs with a tag or a link, never the other side", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const pairs = sql`SELECT * FROM link_tags`.pipe(Effect.map((rows) => rows.length));
			const a = yield* save(alice, "a");
			const b = yield* save(alice, "b");
			const [sync] = (yield* tag(alice, a, "sync")).tagIds;
			yield* tag(alice, a, "css");
			yield* tag(alice, b, "css");
			yield* Tags.use((service) => service.remove({ userId: bob, id: sync! }));
			assert.strictEqual(yield* pairs, 3);
			yield* Tags.use((service) => service.remove({ userId: alice, id: sync! }));
			assert.strictEqual(yield* pairs, 2);
			assert.strictEqual((yield* get(alice, a)).tagIds.length, 1);
			yield* sql`DELETE FROM links WHERE id = ${a}`;
			assert.strictEqual(yield* pairs, 1);
			assert.deepStrictEqual(summary(yield* tags(alice)), [["css", 1]]);
		}).pipe(Effect.provide(TestLibrary))
	);
});

describe("a folder's and a tag's links", () => {
	it.effect("pages newest first with archived links, and keeps cursors apart", () =>
		Effect.gen(function* () {
			const work = yield* addFolder(alice, "Work");
			const other = yield* addFolder(alice, "Other");
			const ids: Array<LinkId> = [];
			for (const path of ["a", "b", "c"]) {
				const id = yield* save(alice, path, work.id);
				yield* tag(alice, id, "sync");
				ids.unshift(id);
				yield* TestClock.adjust("1 second");
			}
			yield* save(alice, "d");
			yield* update(alice, ids[1]!, { archived: true });
			const sync = (yield* tags(alice))[0]!;

			for (const page of [
				(cursor: string | null) => inFolder(alice, work.id, cursor, 2),
				(cursor: string | null) => withTag(alice, sync.id, cursor, 2)
			]) {
				const first = yield* page(null);
				const second = yield* page(first.nextCursor);
				assert.deepStrictEqual(
					[first, second].map(({ links }) => links.map((link) => link.id)),
					[ids.slice(0, 2), ids.slice(2)]
				);
				assert.isNull(second.nextCursor);
			}
			const { nextCursor } = yield* inFolder(alice, work.id, null, 1);
			assert.instanceOf(yield* Effect.flip(inFolder(alice, other.id, nextCursor)), InvalidCursor);
			assert.instanceOf(yield* Effect.flip(withTag(alice, sync.id, nextCursor)), InvalidCursor);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect("tells the user's tabs about each change", () =>
		Effect.gen(function* () {
			const a = yield* save(alice, "a");
			pushed.length = 0;
			const work = yield* addFolder(alice, "Work");
			yield* update(alice, a, { folderId: work.id });
			const [sync] = (yield* tag(alice, a, "sync")).tagIds;
			yield* untag(alice, a, sync!);
			yield* Tags.use((service) => service.remove({ userId: alice, id: sync! }));
			const link = new LinkChanged({ id: a, status: "pending" });
			assert.deepStrictEqual(
				pushed.map(([, event]) => event),
				[new FolderChanged({ id: work.id }), link, link, link, new TagChanged({ id: sync! })]
			);
		}).pipe(Effect.provide(TestLibrary))
	);

	it.effect.each([
		[
			"a folder's links",
			"SELECT * FROM links l WHERE l.folder_id = 'x' AND +l.user_id = 'alice' ORDER BY l.saved_at DESC, l.id DESC LIMIT 51",
			"links_folder_id_saved_at_id"
		],
		[
			"a folder's count",
			"SELECT (SELECT COUNT(*) FROM links l WHERE l.folder_id = f.id) FROM folders f",
			"COVERING INDEX links_folder_id_saved_at_id"
		],
		[
			"a tag's count",
			"SELECT (SELECT COUNT(*) FROM link_tags lt WHERE lt.tag_id = t.id) FROM tags t",
			"COVERING INDEX link_tags_tag_id_link_id"
		],
		[
			"a tag's links",
			"SELECT * FROM links l WHERE l.id IN (SELECT link_id FROM link_tags WHERE tag_id = 'x') AND +l.user_id = 'alice' ORDER BY l.saved_at DESC, l.id DESC LIMIT 51",
			"link_tags_tag_id_link_id"
		]
	] as const)("reads %s from an index", ([what, query, index]) =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			const plan = yield* sql.unsafe<{ detail: string }>(`EXPLAIN QUERY PLAN ${query}`);
			const detail = plan.map((step) => step.detail).join("; ");
			assert.include(detail, index);
			// Not the user's whole library.
			assert.notInclude(detail, "links_user_id");
			// Only a tag's links are sorted: their order isn't in `link_tags`.
			if (what !== "a tag's links") assert.notInclude(detail, "TEMP B-TREE");
		}).pipe(Effect.provide(TestLibrary))
	);
});

describe("0005_folders_tags.sql", () => {
	it.effect("keeps links saved before it, with no folder", () =>
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* sql`
				INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, status, favorited_at)
				VALUES (${nobody}, 'alice', 'https://example.com/a', 'https://example.com/a', 'A', '2026-12-01T10:00:00.000Z', 'ready', '2026-12-02T10:00:00.000Z')
			`;
			yield* runMigration(migrations.find((m) => m.name === "0005_folders_tags.sql")!.sql);
			const [link] = yield* sql`SELECT title, favorited_at, folder_id FROM links`;
			assert.deepStrictEqual(
				{ ...link },
				{ title: "A", favorited_at: "2026-12-02T10:00:00.000Z", folder_id: null }
			);
		}).pipe(Effect.provide(TestDatabase("0004_notes.sql")))
	);
});
