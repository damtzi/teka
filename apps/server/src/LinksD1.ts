import {
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	Links,
	LinkTitle,
	LinkUrl,
	normalizeUrl
} from "@teka/domain";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient } from "effect/sql";

const LinkRow = Schema.Struct({
	id: LinkId,
	url: LinkUrl,
	title: LinkTitle,
	saved_at: Schema.DateTimeUtcFromString
});

const toLink = ({ saved_at, ...row }: typeof LinkRow.Type) =>
	new Link({ ...row, savedAt: saved_at });

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(LinkRow));

// The position of the last link on a page, as base64url JSON so clients treat it as opaque.
const Cursor = Schema.StringFromBase64Url.pipe(
	Schema.decodeTo(
		Schema.fromJsonString(Schema.Struct({ savedAt: Schema.DateTimeUtcFromString, id: LinkId }))
	)
);

const decodeCursor = Schema.decodeUnknownEffect(Cursor);
const encodeCursor = Schema.encodeSync(Cursor);

export const LinksD1 = Layer.effect(
	Links,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const random = yield* SecureRandom.SecureRandom;

		const save = Effect.fn("Links.save")(
			function* ({ userId, url, title }: Parameters<Links["Service"]["save"]>[0]) {
				const id = LinkId.make(yield* random.uuidV7());
				const savedAt = yield* DateTime.now;
				const normalizedUrl = normalizeUrl(url);

				const inserted = yield* sql`
					INSERT INTO links (id, user_id, url, normalized_url, title, saved_at)
					VALUES (${id}, ${userId}, ${url.href}, ${normalizedUrl}, ${title}, ${DateTime.formatIso(savedAt)})
					ON CONFLICT (user_id, normalized_url) DO NOTHING
					RETURNING id
				`;
				if (inserted.length === 0) {
					const [existing] = yield* sql<{ id: string }>`
						SELECT id FROM links WHERE user_id = ${userId} AND normalized_url = ${normalizedUrl}
					`;
					return yield* new LinkAlreadySaved({ linkId: LinkId.make(existing!.id) });
				}
				return new Link({ id, url, title, savedAt });
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		const list = Effect.fn("Links.list")(
			function* ({ userId, cursor, limit }: Parameters<Links["Service"]["list"]>[0]) {
				const after =
					cursor === null
						? null
						: yield* decodeCursor(cursor).pipe(Effect.mapError(() => new InvalidCursor()));

				// One extra row tells us whether there is a next page.
				const rows = yield* sql`
					SELECT id, url, title, saved_at FROM links
					WHERE user_id = ${userId}
					${after === null ? sql`` : sql`AND (saved_at, id) < (${DateTime.formatIso(after.savedAt)}, ${after.id})`}
					ORDER BY saved_at DESC, id DESC
					LIMIT ${limit + 1}
				`.pipe(Effect.flatMap(decodeRows));

				const page = rows.slice(0, limit);
				const last = page.at(-1);
				return {
					links: page.map(toLink),
					nextCursor:
						rows.length > limit && last !== undefined
							? encodeCursor({ savedAt: last.saved_at, id: last.id })
							: null
				};
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		// user_id in the WHERE clause: another user's row never leaves the database.
		const get = Effect.fn("Links.get")(
			function* ({ userId, id }: Parameters<Links["Service"]["get"]>[0]) {
				const [row] = yield* sql`
					SELECT id, url, title, saved_at FROM links
					WHERE id = ${id} AND user_id = ${userId}
				`.pipe(Effect.flatMap(decodeRows));
				if (row === undefined) {
					return yield* new LinkNotFound();
				}
				return toLink(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		return Links.of({ save, list, get });
	})
).pipe(Layer.provide(SecureRandom.layerWebCrypto));
