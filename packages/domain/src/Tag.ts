import { Schema, SchemaTransformation } from "effect";
import { oneLine } from "./Folder.ts";

export const TagId = Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand("TagId"));
export type TagId = typeof TagId.Type;

/** The longest tag name, in characters. */
export const tagNameMaxLength = 30;

/** "  #Local  First" → "local first". Lowercased here: SQLite only knows A to Z (ADR 12). */
export const toTagName = (text: string) => oneLine(oneLine(text).replace(/^#+/, "").toLowerCase());

/** A tag's name: always lowercase, so there is one tag per name. */
export const TagName = Schema.String.pipe(
	Schema.decodeTo(
		Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(tagNameMaxLength)),
		SchemaTransformation.transform({ decode: toTagName, encode: (name) => name })
	)
);
export type TagName = typeof TagName.Type;

export class Tag extends Schema.TaggedClass<Tag>()("Tag", {
	id: TagId,
	name: Schema.String,
	/** How many links have it, archived ones too. */
	linkCount: Schema.Int
}) {}

// Missing, or another user's: the API answers both the same.
export class TagNotFound extends Schema.TaggedError<TagNotFound>()("TagNotFound", {}) {}

export class TagNameTaken extends Schema.TaggedError<TagNameTaken>()("TagNameTaken", {}) {}
