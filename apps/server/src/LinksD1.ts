import {
	AlreadyFetching,
	ArticleContent,
	ArticleSummary,
	ContentNotReady,
	FetchFailure,
	FetchStatus,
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
	type UserId
} from "@teka/domain";
import { LinkChanged } from "@teka/api";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient } from "effect/sql";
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
	note_count: Schema.Int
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
		noteCount: row.note_count
	});

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(LinkRow));

// The column each list sorts by, newest first.
const sortColumn = {
	home: "saved_at",
	favorites: "favorited_at",
	archived: "archived_at"
} as const satisfies Record<LinkView, string>;

// The position of the last link on a page: its date in that list's order, and its id. As base64url
// JSON so clients treat it as opaque. It names its list, because a date from one order means nothing
// in another.
const Cursor = Schema.StringFromBase64Url.pipe(
	Schema.decodeTo(
		Schema.fromJsonString(
			Schema.Struct({ view: LinkView, at: Schema.DateTimeUtcFromString, id: LinkId })
		)
	)
);

const decodeCursor = Schema.decodeUnknownEffect(Cursor);
const encodeCursor = Schema.encodeSync(Cursor);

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
				l.failure,
				c.kind AS content_kind, c.title AS content_title, c.author, c.site_name, c.published_at,
				c.excerpt, c.reading_minutes,
				(SELECT COUNT(*) FROM notes n WHERE n.link_id = l.id) AS note_count
			FROM links l LEFT JOIN link_content c ON c.link_id = l.id
		`;

		// user_id in the WHERE clause: another user's row never leaves the database.
		const find = (userId: UserId, id: LinkId) =>
			sql`${select} WHERE l.id = ${id} AND l.user_id = ${userId}`.pipe(
				Effect.flatMap(decodeRows),
				Effect.map((rows) => rows[0])
			);

		const save = Effect.fn("Links.save")(
			function* ({ userId, url, title }: Parameters<Links["Service"]["save"]>[0]) {
				const id = LinkId.make(yield* random.uuidV7());
				const savedAt = yield* DateTime.now;
				const normalizedUrl = normalizeUrl(url);

				const inserted = yield* sql`
					INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, status)
					VALUES (${id}, ${userId}, ${url.href}, ${normalizedUrl}, ${title}, ${DateTime.formatIso(savedAt)}, 'pending')
					ON CONFLICT (user_id, normalized_url) DO NOTHING
					RETURNING id
				`;
				if (inserted.length === 0) {
					const [existing] = yield* sql<{ id: string; archived_at: string | null }>`
						SELECT id, archived_at FROM links WHERE user_id = ${userId} AND normalized_url = ${normalizedUrl}
					`;
					return yield* new LinkAlreadySaved({
						linkId: LinkId.make(existing!.id),
						archived: existing!.archived_at !== null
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
					noteCount: 0
				});
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		const list = Effect.fn("Links.list")(
			function* ({ userId, view, cursor, limit }: Parameters<Links["Service"]["list"]>[0]) {
				const after =
					cursor === null
						? null
						: yield* decodeCursor(cursor).pipe(Effect.mapError(() => new InvalidCursor()));
				if (after !== null && after.view !== view) return yield* new InvalidCursor();
				const column = sortColumn[view];
				const sort = sql`l.${sql(column)}`;

				// One extra row tells us whether there is a next page.
				const rows = yield* sql`
					${select}
					WHERE l.user_id = ${userId}
						AND ${view === "home" ? sql`l.archived_at IS NULL` : sql`${sort} IS NOT NULL`}
					${after === null ? sql`` : sql`AND (${sort}, l.id) < (${DateTime.formatIso(after.at)}, ${after.id})`}
					ORDER BY ${sort} DESC, l.id DESC
					LIMIT ${limit + 1}
				`.pipe(Effect.flatMap(decodeRows));

				const page = rows.slice(0, limit);
				const last = page.at(-1);
				const at = last?.[column] ?? null;
				return {
					links: page.map(toLink),
					nextCursor:
						rows.length > limit && last !== undefined && at !== null
							? encodeCursor({ view, at, id: last.id })
							: null
				};
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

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
				const now = DateTime.formatIso(yield* DateTime.now);
				// Left out: as it was. `true` twice keeps the first date, so a repeated request changes
				// nothing.
				const next = (column: "favorited_at" | "archived_at", on: boolean | undefined) =>
					on === undefined
						? sql`${sql(column)}`
						: on
							? sql`COALESCE(${sql(column)}, ${now})`
							: sql`NULL`;
				const updated = yield* sql`
					UPDATE links SET
						favorited_at = ${next("favorited_at", changes.favorited)},
						archived_at = ${next("archived_at", changes.archived)}
					WHERE id = ${id} AND user_id = ${userId}
					RETURNING id
				`;
				const row = updated.length === 0 ? undefined : yield* find(userId, id);
				if (row === undefined) return yield* new LinkNotFound();
				yield* live.notify(userId, new LinkChanged({ id, status: row.status }));
				return toLink(row);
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
				yield* live.notify(userId, new LinkChanged({ id, status: "pending" }));
				const row = yield* find(userId, id);
				return toLink(row!);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		return Links.of({ save, list, get, update, content, refetch });
	})
).pipe(Layer.provide(SecureRandom.layerWebCrypto));
