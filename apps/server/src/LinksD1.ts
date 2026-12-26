import {
	AlreadyFetching,
	ArticleContent,
	ArticleSummary,
	ContentNotReady,
	FetchFailure,
	FetchStatus,
	FolderId,
	FolderNotFound,
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	Links,
	LinkTitle,
	LinkUrl,
	LinkView,
	normalizeUrl,
	TagId,
	TagNotFound,
	type UserId
} from "@teka/domain";
import { LinkChanged, LinkRemoved } from "@teka/api";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient, type Statement } from "effect/sql";
import { FetchQueue } from "./FetchQueue.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LiveUpdates } from "./LiveUpdates.ts";

const LinkRow = Schema.Struct({
	id: LinkId,
	url: LinkUrl,
	title: LinkTitle,
	saved_at: Schema.DateTimeUtcFromString,
	favorited_at: Schema.NullOr(Schema.DateTimeUtcFromString),
	archived_at: Schema.NullOr(Schema.DateTimeUtcFromString),
	status: FetchStatus,
	failure: Schema.NullOr(FetchFailure),
	// From `link_content`, NULL until an article is stored.
	content_kind: Schema.NullOr(Schema.Literals(["article"])),
	content_title: Schema.NullOr(Schema.String),
	author: Schema.NullOr(Schema.String),
	site_name: Schema.NullOr(Schema.String),
	published_at: Schema.NullOr(Schema.String),
	excerpt: Schema.NullOr(Schema.String),
	reading_minutes: Schema.NullOr(Schema.Int),
	note_count: Schema.Int,
	folder_id: Schema.NullOr(FolderId),
	tag_ids: Schema.fromJsonString(Schema.Array(TagId))
});

const toLink = (row: typeof LinkRow.Type) =>
	new Link({
		id: row.id,
		url: row.url,
		title: row.title,
		savedAt: row.saved_at,
		favoritedAt: row.favorited_at,
		archivedAt: row.archived_at,
		status: row.status,
		// While `pending`, the note of the try in progress (`FetchLinks.ts`).
		failure: row.status === "pending" ? null : row.failure,
		article:
			row.content_kind === null || row.status !== "ready"
				? null
				: new ArticleSummary({
						kind: row.content_kind,
						title: row.content_title,
						author: row.author,
						siteName: row.site_name,
						publishedAt: row.published_at,
						excerpt: row.excerpt,
						readingMinutes: row.reading_minutes ?? 1
					}),
		noteCount: row.note_count,
		folderId: row.folder_id,
		tagIds: row.tag_ids
	});

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(LinkRow));

// The column each list sorts by, newest first.
const sortColumn = {
	home: "saved_at",
	favorites: "favorited_at",
	archived: "archived_at"
} as const satisfies Record<LinkView, string>;
type SortColumn = (typeof sortColumn)[LinkView];

// The position of the last link on a page: its date in that list's order, and its id. As base64url
// JSON so clients treat it as opaque. It names its list (`home`, `folder-<id>`), because a
// position in one list means nothing in another.
const Cursor = Schema.StringFromBase64Url.pipe(
	Schema.decodeTo(
		Schema.fromJsonString(
			Schema.Struct({ view: Schema.String, at: Schema.DateTimeUtcFromString, id: LinkId })
		)
	)
);

const decodeCursor = Schema.decodeUnknownEffect(Cursor);
const encodeCursor = Schema.encodeSync(Cursor);

// Triggers keep the search index up to date with what is written here (ADR 13).
export const LinksD1 = Layer.effect(
	Links,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const random = yield* SecureRandom.SecureRandom;
		const queue = yield* FetchQueue;
		const store = yield* LinkContentStore;
		// Other tabs of the user see a save or a Retry at once (ADR 9); this tab refetches itself.
		const live = yield* LiveUpdates;

		// The list's columns: never the body (ADR 8). The notes are counted only for the rows returned; a
		// join with GROUP BY would go through every link first (ADR 11).
		const select = sql`
			SELECT l.id, l.url, l.title, l.saved_at, l.favorited_at, l.archived_at, l.status,
				l.failure, l.folder_id,
				c.kind AS content_kind, c.title AS content_title, c.author, c.site_name, c.published_at,
				c.excerpt, c.reading_minutes,
				(SELECT COUNT(*) FROM notes n WHERE n.link_id = l.id) AS note_count,
				(SELECT json_group_array(tag_id) FROM link_tags lt WHERE lt.link_id = l.id) AS tag_ids
			FROM links l LEFT JOIN link_content c ON c.link_id = l.id
		`;

		// user_id in the WHERE clause: another user's row never leaves the database.
		const find = (userId: UserId, id: LinkId) =>
			sql`${select} WHERE l.id = ${id} AND l.user_id = ${userId}`.pipe(
				Effect.flatMap(decodeRows),
				Effect.map((rows) => rows[0])
			);

		// A link after a change to it, which the user's tabs hear about.
		const changed = Effect.fnUntraced(function* (userId: UserId, id: LinkId) {
			const row = yield* find(userId, id);
			if (row === undefined) return yield* new LinkNotFound();
			yield* live.notify(userId, new LinkChanged({ id, status: row.status }));
			return toLink(row);
		});

		const ownsFolder = (userId: UserId, id: FolderId) =>
			sql`SELECT id FROM folders WHERE id = ${id} AND user_id = ${userId}`.pipe(
				Effect.map((rows) => rows.length > 0)
			);
		// Read again as it is written: a folder deleted since the check leaves the link in No folder, as
		// if it had been deleted right after.
		const folderOrNull = (userId: UserId, id: FolderId | null) =>
			sql`(SELECT id FROM folders WHERE id = ${id} AND user_id = ${userId})`;

		const save = Effect.fn("Links.save")(
			function* ({ userId, url, title, folderId }: Parameters<Links["Service"]["save"]>[0]) {
				if (folderId !== null && !(yield* ownsFolder(userId, folderId))) {
					return yield* new FolderNotFound();
				}
				const id = LinkId.make(yield* random.uuidV7());
				const savedAt = yield* DateTime.now;
				const normalizedUrl = normalizeUrl(url);

				// In one batch, so the link that is already there can't be deleted before it is read.
				const [, [stored]] = yield* sql.batch([
					sql`
						INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, status, folder_id)
						VALUES (${id}, ${userId}, ${url.href}, ${normalizedUrl}, ${title}, ${DateTime.formatIso(savedAt)}, 'pending', ${folderOrNull(userId, folderId)})
						ON CONFLICT (user_id, normalized_url) DO NOTHING
					`,
					sql<{ id: string; archived_at: string | null }>`
						SELECT id, archived_at FROM links WHERE user_id = ${userId} AND normalized_url = ${normalizedUrl}
					`
				]);
				if (stored!.id !== id) {
					return yield* new LinkAlreadySaved({
						linkId: LinkId.make(stored!.id),
						archived: stored!.archived_at !== null
					});
				}
				// If sending fails the save still stands: the link is `pending`, and Retry recovers it.
				yield* queue.send(id);
				yield* live.notify(userId, new LinkChanged({ id, status: "pending" }));
				return new Link({
					id,
					url,
					title,
					savedAt,
					favoritedAt: null,
					archivedAt: null,
					status: "pending",
					failure: null,
					article: null,
					noteCount: 0,
					folderId,
					tagIds: []
				});
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		// One page of a list. `name` is the list its cursors belong to, `where` which links are in it.
		const pageOf = Effect.fnUntraced(
			function* (
				list: {
					readonly name: string;
					readonly where: Statement.Fragment;
					readonly by: SortColumn;
				},
				{ cursor, limit }: { readonly cursor: string | null; readonly limit: number }
			) {
				const after =
					cursor === null
						? null
						: yield* decodeCursor(cursor).pipe(Effect.mapError(() => new InvalidCursor()));
				if (after !== null && after.view !== list.name) return yield* new InvalidCursor();
				const sort = sql`l.${sql(list.by)}`;

				// One extra row tells us whether there is a next page.
				const rows = yield* sql`
					${select}
					WHERE ${list.where}
					${after === null ? sql`` : sql`AND (${sort}, l.id) < (${DateTime.formatIso(after.at)}, ${after.id})`}
					ORDER BY ${sort} DESC, l.id DESC
					LIMIT ${limit + 1}
				`.pipe(Effect.flatMap(decodeRows));

				const page = rows.slice(0, limit);
				const last = page.at(-1);
				const at = last?.[list.by] ?? null;
				return {
					links: page.map(toLink),
					nextCursor:
						rows.length > limit && last !== undefined && at !== null
							? encodeCursor({ view: list.name, at, id: last.id })
							: null
				};
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const list = Effect.fn("Links.list")(function* ({
			userId,
			view,
			...page
		}: Parameters<Links["Service"]["list"]>[0]) {
			const by = sortColumn[view];
			const belongs = view === "home" ? sql`l.archived_at IS NULL` : sql`l.${sql(by)} IS NOT NULL`;
			return yield* pageOf(
				{ name: view, where: sql`l.user_id = ${userId} AND ${belongs}`, by },
				page
			);
		});

		// `+l.user_id` keeps SQLite from reading all of the user's links in saved order and picking out
		// the few it needs: `+` rules out the index on `user_id` (ADR 12).
		const listFolder = Effect.fn("Links.listFolder")(function* ({
			userId,
			folderId,
			...page
		}: Parameters<Links["Service"]["listFolder"]>[0]) {
			const owned = yield* ownsFolder(userId, folderId).pipe(
				Effect.catchTag("SqlError", Effect.die)
			);
			if (!owned) return yield* new FolderNotFound();
			return yield* pageOf(
				{
					name: `folder-${folderId}`,
					where: sql`l.folder_id = ${folderId} AND +l.user_id = ${userId}`,
					by: "saved_at"
				},
				page
			);
		});

		const listTag = Effect.fn("Links.listTag")(function* ({
			userId,
			tagId,
			...page
		}: Parameters<Links["Service"]["listTag"]>[0]) {
			const owned = yield* sql`
				SELECT id FROM tags WHERE id = ${tagId} AND user_id = ${userId}
			`.pipe(Effect.catchTag("SqlError", Effect.die));
			if (owned.length === 0) return yield* new TagNotFound();
			return yield* pageOf(
				{
					name: `tag-${tagId}`,
					where: sql`l.id IN (SELECT link_id FROM link_tags WHERE tag_id = ${tagId})
						AND +l.user_id = ${userId}`,
					by: "saved_at"
				},
				page
			);
		});

		const get = Effect.fn("Links.get")(
			function* ({ userId, id }: Parameters<Links["Service"]["get"]>[0]) {
				const row = yield* find(userId, id);
				if (row === undefined) return yield* new LinkNotFound();
				return toLink(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const update = Effect.fn("Links.update")(
			function* ({ userId, id, changes }: Parameters<Links["Service"]["update"]>[0]) {
				const { folderId } = changes;
				if (folderId && !(yield* ownsFolder(userId, folderId))) {
					return yield* (yield* find(userId, id)) === undefined
						? new LinkNotFound()
						: new FolderNotFound();
				}
				const now = DateTime.formatIso(yield* DateTime.now);
				// Left out: as it was. `true` twice keeps the first date, so a repeated request changes
				// nothing.
				const next = (column: "favorited_at" | "archived_at", on: boolean | undefined) =>
					on === undefined
						? sql`${sql(column)}`
						: on
							? sql`COALESCE(${sql(column)}, ${now})`
							: sql`NULL`;
				// The title only when it changes: naming the column is enough to run the search trigger.
				const updated = yield* sql`
					UPDATE links SET
						favorited_at = ${next("favorited_at", changes.favorited)},
						archived_at = ${next("archived_at", changes.archived)},
						folder_id = ${folderId === undefined ? sql`folder_id` : folderOrNull(userId, folderId)}
						${changes.title === undefined ? sql`` : sql`, title = ${changes.title}`}
					WHERE id = ${id} AND user_id = ${userId}
					RETURNING id
				`;
				if (updated.length === 0) return yield* new LinkNotFound();
				return yield* changed(userId, id);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const remove = Effect.fn("Links.remove")(
			function* ({ userId, id }: Parameters<Links["Service"]["remove"]>[0]) {
				// The article, notes and tag pairings go by cascade, and the search rows by trigger.
				const removed = yield* sql`
					DELETE FROM links WHERE id = ${id} AND user_id = ${userId} RETURNING id
				`;
				if (removed.length > 0) yield* live.notify(userId, new LinkRemoved({ id }));
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		const tag = Effect.fn("Links.tag")(
			function* ({ userId, id, name }: Parameters<Links["Service"]["tag"]>[0]) {
				const tagId = TagId.make(yield* random.uuidV7());
				// Both or neither: D1 runs a batch as one transaction. The tag is only created when the link
				// is this user's, and a repeat finds both there already.
				yield* sql.batch([
					sql`
						INSERT INTO tags (id, user_id, name)
						SELECT ${tagId}, l.user_id, ${name} FROM links l
						WHERE l.id = ${id} AND l.user_id = ${userId}
						ON CONFLICT (user_id, name) DO NOTHING
					`,
					sql`
						INSERT INTO link_tags (link_id, tag_id, user_id)
						SELECT l.id, t.id, l.user_id FROM links l JOIN tags t ON t.user_id = l.user_id
						WHERE l.id = ${id} AND l.user_id = ${userId} AND t.name = ${name}
						ON CONFLICT (link_id, tag_id) DO NOTHING
					`
				]);
				return yield* changed(userId, id);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const untag = Effect.fn("Links.untag")(
			function* ({ userId, id, tagId }: Parameters<Links["Service"]["untag"]>[0]) {
				yield* sql`
					DELETE FROM link_tags
					WHERE link_id = ${id} AND tag_id = ${tagId} AND user_id = ${userId}
				`;
				return yield* changed(userId, id);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const content = Effect.fn("Links.content")(
			function* ({ userId, id }: Parameters<Links["Service"]["content"]>[0]) {
				const row = yield* find(userId, id);
				if (row === undefined) return yield* new LinkNotFound();
				const body = row.status === "ready" ? yield* store.get(id) : null;
				if (body === null) return yield* new ContentNotReady({ status: row.status });
				return new ArticleContent({ kind: "article", html: body.html });
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const refetch = Effect.fn("Links.refetch")(
			function* ({ userId, id }: Parameters<Links["Service"]["refetch"]>[0]) {
				// Only a link that is not already pending: a double-click queues it once.
				const updated = yield* sql`
					UPDATE links SET status = 'pending', failure = NULL
					WHERE id = ${id} AND user_id = ${userId} AND status != 'pending'
					RETURNING id
				`;
				if (updated.length === 0) {
					const row = yield* find(userId, id);
					return yield* row === undefined ? new LinkNotFound() : new AlreadyFetching();
				}
				yield* queue.send(id);
				return yield* changed(userId, id);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		return Links.of({
			save,
			list,
			listFolder,
			listTag,
			get,
			update,
			remove,
			tag,
			untag,
			content,
			refetch
		});
	})
).pipe(Layer.provide(SecureRandom.layerWebCrypto));
