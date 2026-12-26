import { Folder, FolderId, Link, LinkId, Note, NoteId, Tag, TagId } from "@teka/domain";
import { DateTime, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { afterEach, assert, describe, it, vi } from "vitest";
import { ApiClient } from "#lib/api-client.ts";
import { collectLibrary, fileNameOf, toFileText, toLibraryExport } from "./export-library.ts";

const uuid = (n: number) => `019aef3c-7a10-7c3e-9d2b-4f6a8b1c${String(n).padStart(4, "0")}`;
const at = (day: string) => DateTime.makeUnsafe(`2026-12-${day}T10:00:00.000Z`);

const linkOf = (
	n: number,
	day: string,
	more: Partial<ConstructorParameters<typeof Link>[0]> = {}
) =>
	new Link({
		id: LinkId.make(uuid(n)),
		url: new URL(`https://example.com/${n}`),
		title: null,
		savedAt: at(day),
		favoritedAt: null,
		archivedAt: null,
		status: "failed",
		failure: "not_found",
		article: null,
		noteCount: 0,
		folderId: null,
		tagIds: [],
		...more
	});
const folder = new Folder({ id: FolderId.make(uuid(1)), name: "Design", linkCount: 1 });
const empty = new Folder({ id: FolderId.make(uuid(2)), name: "Empty", linkCount: 0 });
const tag = new Tag({ id: TagId.make(uuid(3)), name: "databases", linkCount: 1 });
const none = { links: [], notes: [], folders: [], tags: [], exportedAt: at("26") };

describe("toLibraryExport", () => {
	it("puts everything about a link in it, by name", () => {
		const link = linkOf(10, "20", { folderId: folder.id, tagIds: [tag.id], archivedAt: at("22") });
		const note = new Note({
			id: NoteId.make(uuid(20)),
			link: { id: link.id, url: link.url, title: null },
			text: "Two\nlines",
			createdAt: at("21"),
			editedAt: null
		});
		const text = toFileText(
			toLibraryExport({
				...none,
				links: [link],
				notes: [note],
				folders: [folder, empty],
				tags: [tag]
			})
		);
		assert.deepStrictEqual(JSON.parse(text), {
			version: 1,
			exportedAt: "2026-12-26T10:00:00.000Z",
			folders: ["Design", "Empty"],
			tags: ["databases"],
			links: [
				{
					url: "https://example.com/10",
					title: null,
					savedAt: "2026-12-20T10:00:00.000Z",
					favoritedAt: null,
					archivedAt: "2026-12-22T10:00:00.000Z",
					folder: "Design",
					tags: ["databases"],
					article: null,
					notes: [{ text: "Two\nlines", createdAt: "2026-12-21T10:00:00.000Z", editedAt: null }]
				}
			]
		});
	});

	it("counts a link once that was archived meanwhile, newest links first", () => {
		const { links } = toLibraryExport({
			...none,
			links: [linkOf(1, "20"), linkOf(2, "21"), linkOf(1, "20", { archivedAt: at("26") })]
		});
		assert.deepStrictEqual(
			links.map((link) => [link.url.pathname, link.archivedAt !== null]),
			[
				["/2", false],
				["/1", true]
			]
		);
	});

	it("names the file by the day", () => {
		assert.match(fileNameOf(at("26")), /^teka-export-2026-12-2\d\.json$/);
	});
});

const json = (n: number) => ({
	_tag: "Link",
	id: uuid(n),
	url: `https://example.com/${n}`,
	title: null,
	savedAt: "2026-12-20T10:00:00.000Z",
	favoritedAt: null,
	archivedAt: null,
	status: "pending",
	failure: null,
	article: null,
	noteCount: 0,
	folderId: null,
	tagIds: []
});

const collect = (respond: (url: URL) => Response, progress: Array<number> = []) => {
	vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
		respond(new URL(input instanceof Request ? input.url : String(input), "http://localhost"))
	);
	return Effect.runPromise(
		collectLibrary((links) => progress.push(links)).pipe(
			Effect.provide(ApiClient.layer.pipe(Layer.provide(FetchHttpClient.layer)))
		)
	);
};

describe("collectLibrary", () => {
	afterEach(() => void vi.unstubAllGlobals());

	const answers = (url: URL) => {
		if (url.pathname === "/api/notes") return Response.json({ notes: [], nextCursor: null });
		if (url.pathname === "/api/links/archived") {
			return Response.json({ links: [json(3)], nextCursor: null });
		}
		if (url.pathname === "/api/links") {
			return url.searchParams.get("cursor") === "more"
				? Response.json({ links: [json(2)], nextCursor: null })
				: Response.json({ links: [json(1)], nextCursor: "more" });
		}
		return Response.json([]);
	};

	it("reads every page, archived links too", async () => {
		const progress: Array<number> = [];
		const library = await collect(answers, progress);
		assert.strictEqual(library.links.length, 3);
		assert.deepStrictEqual(progress, [1, 2, 3]);
	});

	it("fails as a whole when one page does", async () => {
		const error = await collect((url) =>
			url.searchParams.get("cursor") === "more"
				? new Response("Down", { status: 503 })
				: answers(url)
		).then(
			() => null,
			(reason: unknown) => reason
		);
		assert.propertyVal(error, "_tag", "ExportFailed");
	});
});
