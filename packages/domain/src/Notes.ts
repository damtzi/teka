import { Context, Effect, Schema } from "effect";
import { LinkId, LinkNotFound, type UserId } from "./Link.ts";
import { type InvalidCursor } from "./Links.ts";
import { Note, NoteId, NoteIdTaken, type NoteNotFound, NoteText } from "./Note.ts";

export const NotesPage = Schema.Struct({
	notes: Schema.Array(Note),
	nextCursor: Schema.NullOr(Schema.String)
});
export type NotesPage = typeof NotesPage.Type;

export const NewNote = Schema.Struct({
	/** Made by the client, so sending a note twice saves it once (ADR 11). */
	id: NoteId,
	linkId: LinkId,
	text: NoteText,
	/** Only to undo a delete: the dates the server gave the note before. */
	restore: Schema.optionalKey(
		Schema.Struct({
			createdAt: Schema.DateTimeUtcFromString,
			editedAt: Schema.NullOr(Schema.DateTimeUtcFromString)
		})
	)
});
export type NewNote = typeof NewNote.Type;

export class Notes extends Context.Service<
	Notes,
	{
		/** One page of notes, newest first: all of the user's, or one link's. */
		readonly list: (input: {
			readonly userId: UserId;
			readonly linkId: LinkId | null;
			readonly cursor: string | null;
			readonly limit: number;
		}) => Effect.Effect<NotesPage, InvalidCursor>;
		/** Safe to repeat: the same id again updates the text. */
		readonly add: (input: {
			readonly userId: UserId;
			readonly note: NewNote;
		}) => Effect.Effect<Note, LinkNotFound | NoteIdTaken>;
		readonly edit: (input: {
			readonly userId: UserId;
			readonly id: NoteId;
			readonly text: NoteText;
		}) => Effect.Effect<Note, NoteNotFound>;
		/** Safe to repeat: a note that is already gone is fine. */
		readonly remove: (input: {
			readonly userId: UserId;
			readonly id: NoteId;
		}) => Effect.Effect<void>;
	}
>()("@teka/domain/Notes") {}
