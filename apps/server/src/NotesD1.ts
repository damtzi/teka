import { NoteChanged } from "@teka/api";
import {
	InvalidCursor,
	LinkId,
	LinkNotFound,
	LinkUrl,
	Note,
	NoteId,
	NoteIdTaken,
	NoteLink,
	NoteNotFound,
	Notes,
	type UserId
} from "@teka/domain";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { LiveUpdates } from "./LiveUpdates.ts";

const NoteRow = Schema.Struct({
	id: NoteId,
	text: Schema.String,
	created_at: Schema.DateTimeUtcFromString,
	edited_at: Schema.NullOr(Schema.DateTimeUtcFromString),
	link_id: LinkId,
	link_url: LinkUrl,
	link_title: Schema.NullOr(Schema.String)
});

const toNote = (row: typeof NoteRow.Type) =>
	new Note({
		id: row.id,
		link: new NoteLink({ id: row.link_id, url: row.link_url, title: row.link_title }),
		text: row.text,
		createdAt: row.created_at,
		editedAt: row.edited_at
	});

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(NoteRow));

// The position of the last note on a page, and the list it belongs to: one link's, or all (`null`).
// Opaque to clients, like the links' cursor.
const Cursor = Schema.StringFromBase64Url.pipe(
	Schema.decodeTo(
		Schema.fromJsonString(
			Schema.Struct({ link: Schema.NullOr(LinkId), at: Schema.DateTimeUtcFromString, id: NoteId })
		)
	)
);
const decodeCursor = Schema.decodeUnknownEffect(Cursor);
const encodeCursor = Schema.encodeSync(Cursor);

// Triggers keep the search index up to date with what is written here (ADR 13).
export const NotesD1 = Layer.effect(
	Notes,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		// The user's other tabs see a change at once (ADR 9).
		const live = yield* LiveUpdates;

		const select = sql`
			SELECT n.id, n.text, n.created_at, n.edited_at,
				l.id AS link_id, l.url AS link_url, COALESCE(l.title, c.title) AS link_title
			FROM notes n
			JOIN links l ON l.id = n.link_id
			LEFT JOIN link_content c ON c.link_id = l.id
		`;

		const find = (userId: UserId, id: NoteId) =>
			sql`${select} WHERE n.id = ${id} AND n.user_id = ${userId}`.pipe(
				Effect.flatMap(decodeRows),
				Effect.map((rows) => rows[0])
			);

		const list = Effect.fn("Notes.list")(
			function* ({ userId, linkId, cursor, limit }: Parameters<Notes["Service"]["list"]>[0]) {
				const after =
					cursor === null
						? null
						: yield* decodeCursor(cursor).pipe(Effect.mapError(() => new InvalidCursor()));
				if (after !== null && after.link !== linkId) return yield* new InvalidCursor();

				// One extra row tells us whether there is a next page. For one link the owner is checked on
				// the link, so SQLite reads that link's notes from their index, not all of the user's.
				const rows = yield* sql`
					${select}
					WHERE ${linkId === null ? sql`n.user_id = ${userId}` : sql`n.link_id = ${linkId} AND l.user_id = ${userId}`}
					${after === null ? sql`` : sql`AND (n.created_at, n.id) < (${DateTime.formatIso(after.at)}, ${after.id})`}
					ORDER BY n.created_at DESC, n.id DESC
					LIMIT ${limit + 1}
				`.pipe(Effect.flatMap(decodeRows));

				const page = rows.slice(0, limit);
				const last = page.at(-1);
				return {
					notes: page.map(toNote),
					nextCursor:
						rows.length > limit && last !== undefined
							? encodeCursor({ link: linkId, at: last.created_at, id: last.id })
							: null
				};
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const add = Effect.fn("Notes.add")(
			function* ({ userId, note }: Parameters<Notes["Service"]["add"]>[0]) {
				const { id, linkId, text, restore } = note;
				const createdAt = DateTime.formatIso(restore?.createdAt ?? (yield* DateTime.now));
				const editedAt = restore?.editedAt ? DateTime.formatIso(restore.editedAt) : null;
				// Only on a link of this user. The same id again is a repeat: the user may have changed the
				// text since, so the newest text wins.
				const added = yield* sql`
					INSERT INTO notes (id, user_id, link_id, text, created_at, edited_at)
					SELECT ${id}, ${userId}, l.id, ${text}, ${createdAt}, ${editedAt}
					FROM links l WHERE l.id = ${linkId} AND l.user_id = ${userId}
					ON CONFLICT (id) DO UPDATE SET text = excluded.text
						WHERE notes.user_id = excluded.user_id AND notes.link_id = excluded.link_id
					RETURNING id
				`;
				if (added.length === 0) {
					const link =
						yield* sql`SELECT id FROM links WHERE id = ${linkId} AND user_id = ${userId}`;
					return yield* link.length === 0 ? new LinkNotFound() : new NoteIdTaken();
				}
				yield* live.notify(userId, new NoteChanged({ linkId }));
				const row = yield* find(userId, id);
				// Deleted by another tab in between, with its link.
				if (row === undefined) return yield* new LinkNotFound();
				return toNote(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const edit = Effect.fn("Notes.edit")(
			function* ({ userId, id, text }: Parameters<Notes["Service"]["edit"]>[0]) {
				const now = DateTime.formatIso(yield* DateTime.now);
				// The same text again, such as a repeated request, is not an edit.
				const edited = yield* sql`
					UPDATE notes SET
						edited_at = CASE WHEN text = ${text} THEN edited_at ELSE ${now} END,
						text = ${text}
					WHERE id = ${id} AND user_id = ${userId}
					RETURNING id
				`;
				const row = edited.length === 0 ? undefined : yield* find(userId, id);
				if (row === undefined) return yield* new NoteNotFound();
				yield* live.notify(userId, new NoteChanged({ linkId: row.link_id }));
				return toNote(row);
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		const remove = Effect.fn("Notes.remove")(
			function* ({ userId, id }: Parameters<Notes["Service"]["remove"]>[0]) {
				const [removed] = yield* sql<{ link_id: string }>`
					DELETE FROM notes WHERE id = ${id} AND user_id = ${userId} RETURNING link_id
				`;
				if (removed === undefined) return;
				yield* live.notify(userId, new NoteChanged({ linkId: LinkId.make(removed.link_id) }));
			},
			Effect.catchTag("SqlError", Effect.die)
		);

		return Notes.of({ list, add, edit, remove });
	})
);
