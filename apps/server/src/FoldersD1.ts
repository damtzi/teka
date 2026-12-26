import { FolderChanged } from "@teka/api";
import {
	Folder,
	FolderId,
	folderNameKey,
	FolderNameTaken,
	FolderNotFound,
	Folders,
	type UserId
} from "@teka/domain";
import { Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient } from "effect/sql";
import { LiveUpdates } from "./LiveUpdates.ts";

const FolderRow = Schema.Struct({ id: FolderId, name: Schema.String, link_count: Schema.Int });
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(FolderRow));
const toFolder = (row: typeof FolderRow.Type) =>
	new Folder({ id: row.id, name: row.name, linkCount: row.link_count });

export const FoldersD1 = Layer.effect(
	Folders,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		const random = yield* SecureRandom.SecureRandom;
		// The user's other tabs see a change at once (ADR 9).
		const live = yield* LiveUpdates;

		// Counted from an index, one folder at a time; a join with GROUP BY would sort first (ADR 12).
		const select = sql`
			SELECT f.id, f.name,
				(SELECT COUNT(*) FROM links l WHERE l.folder_id = f.id) AS link_count
			FROM folders f
		`;

		const list = Effect.fn("Folders.list")(
			function* (userId: UserId) {
				const rows = yield* sql`${select} WHERE f.user_id = ${userId} ORDER BY f.name_key`.pipe(
					Effect.flatMap(decodeRows)
				);
				return rows.map(toFolder);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const create = Effect.fn("Folders.create")(
			function* ({ userId, name }: Parameters<Folders["Service"]["create"]>[0]) {
				const id = FolderId.make(yield* random.uuidV7());
				const created = yield* sql`
					INSERT INTO folders (id, user_id, name, name_key)
					VALUES (${id}, ${userId}, ${name}, ${folderNameKey(name)})
					ON CONFLICT (user_id, name_key) DO NOTHING
					RETURNING id
				`;
				if (created.length === 0) return yield* new FolderNameTaken();
				yield* live.notify(userId, new FolderChanged({ id }));
				return new Folder({ id, name, linkCount: 0 });
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		const rename = Effect.fn("Folders.rename")(
			function* ({ userId, id, name }: Parameters<Folders["Service"]["rename"]>[0]) {
				// OR IGNORE: a name that is taken changes nothing instead of failing the query.
				const renamed = yield* sql`
					UPDATE OR IGNORE folders SET name = ${name}, name_key = ${folderNameKey(name)}
					WHERE id = ${id} AND user_id = ${userId}
					RETURNING id
				`;
				const [row] = yield* sql`${select} WHERE f.id = ${id} AND f.user_id = ${userId}`.pipe(
					Effect.flatMap(decodeRows)
				);
				if (row === undefined) return yield* new FolderNotFound();
				if (renamed.length === 0) return yield* new FolderNameTaken();
				yield* live.notify(userId, new FolderChanged({ id }));
				return toFolder(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const remove = Effect.fn("Folders.remove")(
			function* ({ userId, id }: Parameters<Folders["Service"]["remove"]>[0]) {
				// The links stay: ON DELETE SET NULL takes them out of it.
				const removed = yield* sql`
					DELETE FROM folders WHERE id = ${id} AND user_id = ${userId} RETURNING id
				`;
				if (removed.length > 0) yield* live.notify(userId, new FolderChanged({ id }));
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		return Folders.of({ list, create, rename, remove });
	})
).pipe(Layer.provide(SecureRandom.layerWebCrypto));
