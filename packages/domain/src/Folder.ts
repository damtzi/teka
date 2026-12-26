import { Schema, SchemaTransformation } from "effect";

export const FolderId = Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand("FolderId"));
export type FolderId = typeof FolderId.Type;

/** The longest folder name, in characters. */
export const folderNameMaxLength = 50;

/** One line: spaces around it are cut, and several in a row become one. */
export const oneLine = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();

/** A folder's name, as the user typed it (ADR 12). */
export const FolderName = Schema.String.pipe(
	Schema.decodeTo(
		Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(folderNameMaxLength)),
		SchemaTransformation.transform({ decode: oneLine, encode: (name) => name })
	)
);
export type FolderName = typeof FolderName.Type;

/** What makes two folder names the same: "Design" and "design" are. */
export const folderNameKey = (name: string) => oneLine(name).toLowerCase();

export class Folder extends Schema.TaggedClass<Folder>()("Folder", {
	id: FolderId,
	name: Schema.String,
	/** How many links are in it, archived ones too. */
	linkCount: Schema.Int
}) {}

// Missing, or another user's: the API answers both the same.
export class FolderNotFound extends Schema.TaggedError<FolderNotFound>()("FolderNotFound", {}) {}

export class FolderNameTaken extends Schema.TaggedError<FolderNameTaken>()("FolderNameTaken", {}) {}
