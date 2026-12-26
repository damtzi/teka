import { Schema, SchemaTransformation } from "effect";
import { oneLine } from "./Folder.ts";

/** The longest name of a user, in characters. */
export const userNameMaxLength = 100;

/** A user's name on one line, as they typed it. better-auth stores it (ADR 14). */
export const UserName = Schema.String.pipe(
	Schema.decodeTo(
		Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(userNameMaxLength)),
		SchemaTransformation.transform({ decode: oneLine, encode: (name) => name })
	)
);
export type UserName = typeof UserName.Type;
