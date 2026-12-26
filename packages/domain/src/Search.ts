import { Context, type Effect, Schema } from "effect";
import { LinkId, LinkUrl, type UserId } from "./Link.ts";
import { NoteId, NoteLink } from "./Note.ts";

// Searching links and notes (ADR 13). Folders and tags are found in the browser.

/** The fewest characters a word needs: the index holds every three characters in a row. */
export const searchWordMinLength = 3;

/** The longest search, in characters. */
export const searchMaxLength = 200;

/**
 * The words to look for. Shorter ones are left out, as the index can't find them. A pasted address loses
 * "https://", "www." and a slash at its end, which the index doesn't have either.
 */
export const searchWords = (text: string): ReadonlyArray<string> =>
	text
		.normalize("NFC")
		// Control characters too: SQLite reads text only up to a NUL.
		.split(/[\s\p{Cc}]+/u)
		.map((word) => word.replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/\/+$/, ""))
		.filter((word) => [...word].length >= searchWordMinLength);

/** Text in pieces, with the ones that match the search marked. Never HTML. */
export const MarkedText = Schema.Array(
	Schema.Struct({ text: Schema.String, match: Schema.Boolean })
);
export type MarkedText = typeof MarkedText.Type;

export class LinkResult extends Schema.Class<LinkResult>("LinkResult")({
	id: LinkId,
	url: LinkUrl,
	/** The title the user gave, else the article's, or `null`. */
	title: Schema.NullOr(MarkedText),
	/** Without "https://" and "www.". */
	address: MarkedText,
	site: Schema.NullOr(MarkedText),
	author: Schema.NullOr(MarkedText),
	/** The part of it around the match, or `null` when nothing in it matches. */
	excerpt: Schema.NullOr(MarkedText),
	archived: Schema.Boolean
}) {}

export class NoteResult extends Schema.Class<NoteResult>("NoteResult")({
	id: NoteId,
	link: NoteLink,
	/** The part of the note around the match, on one line. */
	text: MarkedText
}) {}

/** Each list has its best match first. */
export const SearchResults = Schema.Struct({
	links: Schema.Array(LinkResult),
	notes: Schema.Array(NoteResult)
});
export type SearchResults = typeof SearchResults.Type;

export class Search extends Context.Service<
	Search,
	{
		/** The user's links and notes that have every word of the text. Empty when no word is long enough. */
		readonly search: (input: {
			readonly userId: UserId;
			readonly text: string;
		}) => Effect.Effect<SearchResults>;
	}
>()("@teka/domain/Search") {}
