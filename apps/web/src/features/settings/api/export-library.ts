import { type Folder, LibraryExport, type Link, type Note, type Tag } from "@teka/domain";
import { DateTime, Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";

// "Export your library" (ADR 14): the browser reads everything through the API, page by page, so a large
// library never meets the server's CPU limit, and writes one JSON file.

// The network or the Worker is down.
export class ExportFailed extends Schema.TaggedError<ExportFailed>()("ExportFailed", {}) {}

/** The file's content. Links that are in both lists, archived while they were being read, count once. */
export const toLibraryExport = ({
	links,
	notes,
	folders,
	tags,
	exportedAt
}: {
	readonly links: ReadonlyArray<Link>;
	readonly notes: ReadonlyArray<Note>;
	readonly folders: ReadonlyArray<Folder>;
	readonly tags: ReadonlyArray<Tag>;
	readonly exportedAt: DateTime.Utc;
}): LibraryExport => {
	const nameOf = new Map<string, string>([...folders, ...tags].map(({ id, name }) => [id, name]));
	const notesOf = Map.groupBy(notes, (note) => note.link.id);
	// The last one wins: it was read later.
	const unique = [...new Map(links.map((link) => [link.id, link])).values()];
	return {
		version: 1,
		exportedAt,
		folders: folders.map(({ name }) => name),
		tags: tags.map(({ name }) => name),
		links: unique
			.toSorted((a, b) => DateTime.toEpochMillis(b.savedAt) - DateTime.toEpochMillis(a.savedAt))
			.map((link) => ({
				url: link.url,
				title: link.title,
				savedAt: link.savedAt,
				favoritedAt: link.favoritedAt,
				archivedAt: link.archivedAt,
				folder: (link.folderId && nameOf.get(link.folderId)) ?? null,
				tags: link.tagIds.flatMap((id) => nameOf.get(id) ?? []),
				article: link.article && {
					title: link.article.title,
					author: link.article.author,
					siteName: link.article.siteName,
					publishedAt: link.article.publishedAt,
					excerpt: link.article.excerpt,
					readingMinutes: link.article.readingMinutes
				},
				notes: (notesOf.get(link.id) ?? []).map(({ text, createdAt, editedAt }) => ({
					text,
					createdAt,
					editedAt
				}))
			}))
	};
};

/** Reads every page of a list. `onItems` gets how many there are so far. */
const readAll = Effect.fnUntraced(function* <A, E, R>(
	readPage: (query: {
		readonly limit: number;
		readonly cursor?: string;
	}) => Effect.Effect<
		{ readonly items: ReadonlyArray<A>; readonly nextCursor: string | null },
		E,
		R
	>,
	onItems: (count: number) => void = () => {}
) {
	const all: Array<A> = [];
	let cursor: string | null = null;
	do {
		const page: { readonly items: ReadonlyArray<A>; readonly nextCursor: string | null } =
			yield* readPage({ limit: 100, ...(cursor === null ? {} : { cursor }) });
		all.push(...page.items);
		onItems(all.length);
		cursor = page.nextCursor;
	} while (cursor !== null);
	return all;
});

/** The whole library. `onProgress` gets the number of links read so far. */
export const collectLibrary = Effect.fnUntraced(
	function* (onProgress: (links: number) => void) {
		const client = yield* ApiClient;
		// In this order, everything a note or a link points to is read after it, so it is there.
		const notes = yield* readAll((query) =>
			client.notes
				.list({ query })
				.pipe(Effect.map((page) => ({ items: page.notes, nextCursor: page.nextCursor })))
		);
		const home = yield* readAll(
			(query) =>
				client.links
					.list({ query })
					.pipe(Effect.map((page) => ({ items: page.links, nextCursor: page.nextCursor }))),
			onProgress
		);
		const archived = yield* readAll(
			(query) =>
				client.links
					.archived({ query })
					.pipe(Effect.map((page) => ({ items: page.links, nextCursor: page.nextCursor }))),
			(count) => onProgress(home.length + count)
		);
		const folders = yield* client.folders.list();
		const tags = yield* client.tags.list();
		const exportedAt = yield* DateTime.now;
		return toLibraryExport({ links: [...home, ...archived], notes, folders, tags, exportedAt });
	},
	Effect.catchTags({
		InvalidCursor: () => Effect.fail(new ExportFailed()),
		BadRequestProblem: () => Effect.fail(new ExportFailed()),
		InternalServerErrorProblem: () => Effect.fail(new ExportFailed()),
		HttpClientError: () => Effect.fail(new ExportFailed()),
		SchemaError: () => Effect.fail(new ExportFailed())
	})
);

const encode = Schema.encodeSync(LibraryExport);

/** Indented, so a person can read it too. */
export const toFileText = (library: LibraryExport) => JSON.stringify(encode(library), null, 2);

const two = (part: number) => String(part).padStart(2, "0");

/** "teka-export-2026-12-26.json", with the user's own date. */
export const fileNameOf = (exportedAt: DateTime.Utc) => {
	const date = DateTime.toDate(exportedAt);
	return `teka-export-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
};

/** Hands the browser a file to save. */
export const downloadFile = (name: string, text: string) => {
	const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	// Not at once: some browsers read it only after asking the user.
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
