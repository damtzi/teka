import { Schema, SchemaTransformation } from "effect";
import { LinkId, LinkUrl } from "./Link.ts";

export const NoteId = Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand("NoteId"));
export type NoteId = typeof NoteId.Type;

/** The longest note, in characters. */
export const noteMaxLength = 10_000;

/** Plain text, shown as typed (ADR 11). Blank lines and spaces around it are cut. */
export const NoteText = Schema.String.pipe(
	Schema.decodeTo(
		Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(noteMaxLength)),
		SchemaTransformation.transform({
			decode: (text) => text.trim(),
			encode: (text) => text
		})
	)
);
export type NoteText = typeof NoteText.Type;

// What a list of notes shows about the link a note belongs to.
export class NoteLink extends Schema.Class<NoteLink>("NoteLink")({
	id: LinkId,
	url: LinkUrl,
	/** The title the user gave, else the article's, or `null`. */
	title: Schema.NullOr(Schema.String)
}) {}

export class Note extends Schema.TaggedClass<Note>()("Note", {
	id: NoteId,
	link: NoteLink,
	text: Schema.String,
	createdAt: Schema.DateTimeUtcFromString,
	/** When the text was last changed, or `null`. */
	editedAt: Schema.NullOr(Schema.DateTimeUtcFromString)
}) {}

// Missing, or another user's: the API answers both the same.
export class NoteNotFound extends Schema.TaggedError<NoteNotFound>()("NoteNotFound", {}) {}

// The id sent with a new note already belongs to a note of another user or another link.
export class NoteIdTaken extends Schema.TaggedError<NoteIdTaken>()("NoteIdTaken", {}) {}
