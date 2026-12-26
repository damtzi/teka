import {
	LinkId,
	LinkResult,
	LinkUrl,
	type MarkedText,
	NoteId,
	NoteLink,
	NoteResult,
	Search,
	searchWords
} from "@teka/domain";
import { Effect, Layer, Schema } from "effect";
import { SqlClient } from "effect/sql";

// Search over the full-text indexes (ADR 13). Nothing here writes to them: triggers do, in
// `migrations/0006_search.sql`.

const linkLimit = 20;
const noteLimit = 10;

// SQLite puts these around each match: control characters, which text from a page or a user doesn't have.
const start = "\u0002";
const end = "\u0003";

/** "a\u0002b\u0003c" → "a", "b" (a match), "c". White space becomes one space, for a single line. */
const toMarked = (text: string): MarkedText =>
	text
		.replace(/\s+/g, " ")
		.split(start)
		.flatMap((part, index) => {
			if (index === 0) return [{ text: part, match: false }];
			const [match = "", ...rest] = part.split(end);
			return [
				{ text: match, match: true },
				{ text: rest.join(""), match: false }
			];
		})
		.filter((piece) => piece.text !== "");

/** A snippet can start in the middle of a word: "…tive software" becomes "…software", unless that is the match. */
const toSnippet = (text: string) => {
	const cut = text.startsWith("…") ? text.search(/\s/) : -1;
	return toMarked(
		cut === -1 || text.slice(0, cut).includes(start) ? text : `…${text.slice(cut + 1)}`
	);
};

const marked = (text: string | null) => (text === null ? null : toMarked(text));

/**
 * The words as a `MATCH` expression. `MATCH` has its own language, in which `AND`, `*` and `"` mean
 * something, so each word goes in quotes, with its own quotes doubled. Side by side, all must match.
 */
const toMatch = (words: ReadonlyArray<string>) =>
	words.map((word) => `"${word.replaceAll('"', '""')}"`).join(" ");

const LinkRow = Schema.Struct({
	id: LinkId,
	url: LinkUrl,
	archived_at: Schema.NullOr(Schema.String),
	title: Schema.NullOr(Schema.String),
	address: Schema.String,
	site: Schema.NullOr(Schema.String),
	author: Schema.NullOr(Schema.String),
	excerpt: Schema.NullOr(Schema.String)
});
const NoteRow = Schema.Struct({
	id: NoteId,
	text: Schema.String,
	link_id: LinkId,
	link_url: LinkUrl,
	link_title: Schema.NullOr(Schema.String)
});
const decodeLinks = Schema.decodeUnknownEffect(Schema.Array(LinkRow));
const decodeNotes = Schema.decodeUnknownEffect(Schema.Array(NoteRow));

export const SearchD1 = Layer.effect(
	Search,
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;

		const search = Effect.fn("Search.search")(
			function* ({ userId, text }: Parameters<Search["Service"]["search"]>[0]) {
				const words = searchWords(text);
				if (words.length === 0) return { links: [], notes: [] };
				const match = toMatch(words);
				// `rank` is BM25, where a lower number is a better match. The numbers weigh the columns: title,
				// address, site, author, excerpt. Sorting by `rank` alone lets the index sort by itself, before
				// SQLite reads the links. `snippet` cuts out up to 64 trigrams, so about 66 characters.
				const [linkRows, noteRows] = yield* sql.batch([
					sql`
						SELECT l.id, l.url, l.archived_at,
							highlight(links_search, 0, ${start}, ${end}) AS title,
							highlight(links_search, 1, ${start}, ${end}) AS address,
							highlight(links_search, 2, ${start}, ${end}) AS site,
							highlight(links_search, 3, ${start}, ${end}) AS author,
							snippet(links_search, 4, ${start}, ${end}, '…', 64) AS excerpt
						FROM links_search JOIN links l ON l.rowid = links_search.rowid
						WHERE links_search MATCH ${match} AND links_search.user_id = ${userId}
							AND links_search.rank MATCH 'bm25(10.0, 4.0, 3.0, 3.0, 1.0)'
						ORDER BY links_search.rank
						LIMIT ${linkLimit}
					`,
					sql`
						SELECT n.id, snippet(notes_search, 0, ${start}, ${end}, '…', 64) AS text,
							l.id AS link_id, l.url AS link_url, COALESCE(l.title, c.title) AS link_title
						FROM notes_search
						JOIN notes n ON n.rowid = notes_search.rowid
						JOIN links l ON l.id = n.link_id
						LEFT JOIN link_content c ON c.link_id = l.id
						WHERE notes_search MATCH ${match} AND notes_search.user_id = ${userId}
						ORDER BY notes_search.rank
						LIMIT ${noteLimit}
					`
				]);
				return {
					links: (yield* decodeLinks(linkRows)).map(
						(row) =>
							new LinkResult({
								id: row.id,
								url: row.url,
								title: marked(row.title),
								address: toMarked(row.address),
								site: marked(row.site),
								author: marked(row.author),
								excerpt: row.excerpt?.includes(start) ? toSnippet(row.excerpt) : null,
								archived: row.archived_at !== null
							})
					),
					notes: (yield* decodeNotes(noteRows)).map(
						(row) =>
							new NoteResult({
								id: row.id,
								link: new NoteLink({ id: row.link_id, url: row.link_url, title: row.link_title }),
								text: toSnippet(row.text)
							})
					)
				};
			},
			Effect.catchTags({ SqlError: Effect.die, SchemaError: Effect.die })
		);

		return Search.of({ search });
	})
);
