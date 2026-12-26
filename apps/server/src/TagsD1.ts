import { TagChanged } from "@teka/api";
import { Tag, TagId, TagNameTaken, TagNotFound, Tags, type UserId } from "@teka/domain";
import { Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient } from "effect/sql";
import { LiveUpdates } from "./LiveUpdates.ts";

const TagRow = Schema.Struct({ id: TagId, name: Schema.String, link_count: Schema.Int });
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(TagRow));
const toTag = (row: typeof TagRow.Type) =>
	new Tag({ id: row.id, name: row.name, linkCount: row.link_count });

// The tags themselves. `LinksD1` puts them on links.
export const TagsD1 = Layer.effect(
	Tags,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const random = yield* SecureRandom.SecureRandom;
		// The user's other tabs see a change at once (ADR 9).
		const live = yield* LiveUpdates;

		// Counted like the folders' links.
		const select = sql`
			SELECT t.id, t.name,
				(SELECT COUNT(*) FROM link_tags lt WHERE lt.tag_id = t.id) AS link_count
			FROM tags t
		`;

		const list = Effect.fn("Tags.list")(
			function* (userId: UserId) {
				const rows = yield* sql`${select} WHERE t.user_id = ${userId} ORDER BY t.name`.pipe(
					Effect.flatMap(decodeRows)
				);
				return rows.map(toTag);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const create = Effect.fn("Tags.create")(
			function* ({ userId, name }: Parameters<Tags["Service"]["create"]>[0]) {
				const id = TagId.make(yield* random.uuidV7());
				const created = yield* sql`
					INSERT INTO tags (id, user_id, name) VALUES (${id}, ${userId}, ${name})
					ON CONFLICT (user_id, name) DO NOTHING
					RETURNING id
				`;
				if (created.length === 0) return yield* new TagNameTaken();
				yield* live.notify(userId, new TagChanged({ id }));
				return new Tag({ id, name, linkCount: 0 });
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		const rename = Effect.fn("Tags.rename")(
			function* ({ userId, id, name }: Parameters<Tags["Service"]["rename"]>[0]) {
				// OR IGNORE: a name that is taken changes nothing instead of failing the query.
				const renamed = yield* sql`
					UPDATE OR IGNORE tags SET name = ${name} WHERE id = ${id} AND user_id = ${userId}
					RETURNING id
				`;
				const [row] = yield* sql`${select} WHERE t.id = ${id} AND t.user_id = ${userId}`.pipe(
					Effect.flatMap(decodeRows)
				);
				if (row === undefined) return yield* new TagNotFound();
				if (renamed.length === 0) return yield* new TagNameTaken();
				yield* live.notify(userId, new TagChanged({ id }));
				return toTag(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const remove = Effect.fn("Tags.remove")(
			function* ({ userId, id }: Parameters<Tags["Service"]["remove"]>[0]) {
				// The links stay: the cascade only deletes the pairs in `link_tags`.
				const removed = yield* sql`
					DELETE FROM tags WHERE id = ${id} AND user_id = ${userId} RETURNING id
				`;
				if (removed.length > 0) yield* live.notify(userId, new TagChanged({ id }));
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		return Tags.of({ list, create, rename, remove });
	})
).pipe(Layer.provide(SecureRandom.layerWebCrypto));
