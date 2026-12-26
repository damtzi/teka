import { Schema } from "effect";
import { LinkUrl } from "./Link.ts";

// The file "Export your library" makes (ADR 14). People keep these files, so its shape is a promise:
// adding a field is fine, but renaming, removing or changing one needs a new `version`.

const Time = Schema.DateTimeUtcFromString;

export const LibraryExport = Schema.Struct({
	version: Schema.Literal(1),
	exportedAt: Time,
	/** Every folder's name, also the empty ones. */
	folders: Schema.Array(Schema.String),
	/** Every tag's name, also those on no link. */
	tags: Schema.Array(Schema.String),
	/** Newest first, archived ones too. */
	links: Schema.Array(
		Schema.Struct({
			url: LinkUrl,
			/** The title the user gave, or `null`. The article's own is in `article`. */
			title: Schema.NullOr(Schema.String),
			savedAt: Time,
			favoritedAt: Schema.NullOr(Time),
			archivedAt: Schema.NullOr(Time),
			/** The folder's name, or `null`. */
			folder: Schema.NullOr(Schema.String),
			tags: Schema.Array(Schema.String),
			/** What is known about the page, or `null` when it couldn't be fetched. Never its text. */
			article: Schema.NullOr(
				Schema.Struct({
					title: Schema.NullOr(Schema.String),
					author: Schema.NullOr(Schema.String),
					siteName: Schema.NullOr(Schema.String),
					publishedAt: Schema.NullOr(Schema.String),
					excerpt: Schema.NullOr(Schema.String),
					readingMinutes: Schema.Int
				})
			),
			/** Newest first. */
			notes: Schema.Array(
				Schema.Struct({
					text: Schema.String,
					createdAt: Time,
					editedAt: Schema.NullOr(Time)
				})
			)
		})
	)
});
export type LibraryExport = typeof LibraryExport.Type;
