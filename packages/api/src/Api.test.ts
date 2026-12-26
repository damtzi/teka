import { afterAll, assert, describe, it } from "@effect/vitest";
import { DateTime, Effect, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest } from "effect/http";
import { HttpApiBuilder, HttpApiError, HttpApiMiddleware } from "effect/http-api";
import {
	AlreadyFetching,
	ArticleContent,
	ContentNotReady,
	Folder,
	FolderId,
	FolderNameTaken,
	FolderNotFound,
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	LinkResult,
	linkTitleMaxLength,
	Note,
	NoteId,
	NoteIdTaken,
	NoteLink,
	noteMaxLength,
	NoteNotFound,
	searchMaxLength,
	Tag,
	TagId,
	TagNameTaken,
	TagNotFound,
	UserId
} from "@teka/domain";
import { Api } from "./Api.ts";
import { Authentication, CurrentUser } from "./Authentication.ts";

const linkId = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e";
// A link whose article isn't fetched yet: `content` answers 409, `refetch` too.
const pendingId = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3f";

const pending = {
	favoritedAt: null,
	archivedAt: null,
	status: "pending",
	failure: null,
	article: null,
	noteCount: 0,
	folderId: null,
	tagIds: []
} as const;

const LinksHandlers = HttpApiBuilder.group(Api, "links", (handlers) =>
	handlers.handleAll({
		save: ({ payload }) =>
			payload.url.hostname === "saved.example"
				? Effect.fail(new LinkAlreadySaved({ linkId: LinkId.make(linkId), archived: true }))
				: Effect.succeed(
						new Link({
							id: LinkId.make(linkId),
							url: payload.url,
							title: payload.title ?? null,
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending
						})
					),
		list: ({ query }) =>
			query.cursor === "bad"
				? Effect.fail(new InvalidCursor())
				: Effect.succeed({ links: [], nextCursor: null }),
		favorites: () => Effect.succeed({ links: [], nextCursor: "favorites" }),
		archived: () => Effect.succeed({ links: [], nextCursor: "archived" }),
		update: ({ params, payload }) =>
			params.id === linkId
				? Effect.succeed(
						new Link({
							id: params.id,
							url: new URL("https://example.com/a"),
							title: payload.title === undefined ? "A" : payload.title,
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending,
							archivedAt: payload.archived ? DateTime.makeUnsafe("2026-12-08T10:00:00.000Z") : null
						})
					)
				: Effect.fail(new LinkNotFound()),
		remove: () => Effect.void,
		get: ({ params }) =>
			params.id === linkId
				? Effect.succeed(
						new Link({
							id: params.id,
							url: new URL("https://example.com/a"),
							title: "A",
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending
						})
					)
				: Effect.fail(new LinkNotFound()),
		tag: ({ params, payload }) =>
			params.id === linkId
				? Effect.succeed(
						new Link({
							id: params.id,
							url: new URL("https://example.com/a"),
							// Says which name arrived.
							title: payload.name,
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending
						})
					)
				: Effect.fail(new LinkNotFound()),
		untag: () => Effect.fail(new LinkNotFound()),
		content: ({ params }) =>
			params.id === linkId
				? Effect.succeed(new ArticleContent({ kind: "article", html: "<p>Hi</p>" }))
				: params.id === pendingId
					? Effect.fail(new ContentNotReady({ status: "pending" }))
					: Effect.fail(new LinkNotFound()),
		refetch: ({ params }) =>
			params.id === pendingId
				? Effect.fail(new AlreadyFetching())
				: Effect.succeed(
						new Link({
							id: params.id,
							url: new URL("https://example.com/a"),
							title: "A",
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending
						})
					)
	})
);

const noteId = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d40";
const takenId = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d41";
const note = (id: NoteId, text: string) =>
	new Note({
		id,
		link: new NoteLink({
			id: LinkId.make(linkId),
			url: new URL("https://example.com/a"),
			title: "A"
		}),
		text,
		createdAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
		editedAt: null
	});

const NotesHandlers = HttpApiBuilder.group(Api, "notes", (handlers) =>
	handlers.handleAll({
		// Answers with the link it was asked for, as the cursor.
		list: ({ query }) =>
			query.cursor === "bad"
				? Effect.fail(new InvalidCursor())
				: Effect.succeed({ notes: [], nextCursor: query.link ?? null }),
		add: ({ payload }) =>
			payload.id === takenId
				? Effect.fail(new NoteIdTaken())
				: payload.linkId === linkId
					? Effect.succeed(note(payload.id, payload.text))
					: Effect.fail(new LinkNotFound()),
		edit: ({ params, payload }) =>
			params.id === noteId
				? Effect.succeed(note(params.id, payload.text))
				: Effect.fail(new NoteNotFound()),
		remove: () => Effect.void
	})
);

const FoldersHandlers = HttpApiBuilder.group(Api, "folders", (handlers) =>
	handlers.handleAll({
		list: () => Effect.succeed([]),
		create: ({ payload }) =>
			payload.name === "Taken"
				? Effect.fail(new FolderNameTaken())
				: Effect.succeed(
						new Folder({ id: FolderId.make(linkId), name: payload.name, linkCount: 0 })
					),
		rename: () => Effect.fail(new FolderNotFound()),
		remove: () => Effect.void,
		links: ({ params }) =>
			params.id === linkId
				? Effect.succeed({ links: [], nextCursor: null })
				: Effect.fail(new FolderNotFound())
	})
);

const TagsHandlers = HttpApiBuilder.group(Api, "tags", (handlers) =>
	handlers.handleAll({
		list: () => Effect.succeed([]),
		create: ({ payload }) =>
			payload.name === "taken"
				? Effect.fail(new TagNameTaken())
				: Effect.succeed(new Tag({ id: TagId.make(linkId), name: payload.name, linkCount: 0 })),
		rename: () => Effect.fail(new TagNotFound()),
		remove: () => Effect.void,
		links: ({ params }) =>
			params.id === linkId
				? Effect.succeed({ links: [], nextCursor: null })
				: Effect.fail(new TagNotFound())
	})
);

const SearchHandlers = HttpApiBuilder.group(Api, "search", (handlers) =>
	handlers.handleAll({
		// Says which text arrived.
		search: ({ query }) =>
			Effect.succeed({
				links: [
					new LinkResult({
						id: LinkId.make(linkId),
						url: new URL("https://example.com/a"),
						title: null,
						address: [{ text: query.q, match: true }],
						site: null,
						author: null,
						excerpt: null,
						archived: false
					})
				],
				notes: []
			})
	})
);

// Stand-in for the better-auth middleware: a request is signed in when it has a cookie.
const AuthenticationTest = Layer.succeed(Authentication, (httpEffect) =>
	Effect.gen(function* () {
		const request = yield* HttpServerRequest.HttpServerRequest;
		if (request.headers.cookie === undefined) {
			return yield* new HttpApiError.Unauthorized();
		}
		return yield* Effect.provideService(httpEffect, CurrentUser, { id: UserId.make("user-1") });
	})
);

const { handler, dispose } = HttpRouter.toWebHandler(
	HttpApiBuilder.layer(Api).pipe(
		Layer.provide(
			Layer.mergeAll(
				LinksHandlers,
				NotesHandlers,
				FoldersHandlers,
				TagsHandlers,
				SearchHandlers
			).pipe(Layer.provideMerge([AuthenticationTest, HttpApiMiddleware.layerProblemDetails()]))
		),
		Layer.provide(HttpServer.layerServices)
	),
	{ disableLogger: true }
);
afterAll(dispose);

const request = (method: string, path: string, body?: unknown, signedIn = true) =>
	handler(
		new Request(`http://localhost${path}`, {
			method,
			headers: {
				...(signedIn ? { cookie: "session=1" } : {}),
				...(body === undefined ? {} : { "content-type": "application/json" })
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) })
		})
	);

describe("POST /api/links", () => {
	it("returns 201 with the saved link", async () => {
		const response = await request("POST", "/api/links", {
			url: "https://example.com/a",
			title: "  A  "
		});
		assert.strictEqual(response.status, 201);
		assert.deepStrictEqual(await response.json(), {
			_tag: "Link",
			id: linkId,
			url: "https://example.com/a",
			title: "A",
			savedAt: "2026-12-07T10:00:00.000Z",
			...pending
		});
	});

	it("returns 409 with the existing link's id", async () => {
		const response = await request("POST", "/api/links", { url: "https://saved.example" });
		assert.strictEqual(response.status, 409);
		assert.deepStrictEqual(await response.json(), {
			_tag: "LinkAlreadySaved",
			linkId,
			archived: true
		});
	});

	it("returns a 400 problem for a non-http URL", async () => {
		const response = await request("POST", "/api/links", { url: "javascript:alert(1)" });
		assert.strictEqual(response.status, 400);
		assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
	});

	it("returns 401 without a session", async () => {
		const response = await request("POST", "/api/links", { url: "https://example.com" }, false);
		assert.strictEqual(response.status, 401);
	});
});

describe("GET /api/links", () => {
	it("returns 200 with a page", async () => {
		const response = await request("GET", "/api/links?limit=50");
		assert.strictEqual(response.status, 200);
		assert.deepStrictEqual(await response.json(), { links: [], nextCursor: null });
	});

	it("returns 400 InvalidCursor for a bad cursor", async () => {
		const response = await request("GET", "/api/links?cursor=bad");
		assert.strictEqual(response.status, 400);
		assert.deepStrictEqual(await response.json(), { _tag: "InvalidCursor" });
	});

	it.each(["0", "101", "abc"])("returns a 400 problem for limit=%s", async (limit) => {
		const response = await request("GET", `/api/links?limit=${limit}`);
		assert.strictEqual(response.status, 400);
		assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
	});
});

describe("GET /api/links/:id", () => {
	it("returns 200 with the link", async () => {
		const response = await request("GET", `/api/links/${linkId}`);
		assert.strictEqual(response.status, 200);
		assert.deepStrictEqual(await response.json(), {
			_tag: "Link",
			id: linkId,
			url: "https://example.com/a",
			title: "A",
			savedAt: "2026-12-07T10:00:00.000Z",
			...pending
		});
	});

	it("returns 404 LinkNotFound for a link that is missing or not the user's", async () => {
		const response = await request("GET", "/api/links/019aef3c-7a10-7c3e-9d2b-000000000000");
		assert.strictEqual(response.status, 404);
		assert.deepStrictEqual(await response.json(), { _tag: "LinkNotFound" });
	});

	it("returns a 400 problem for an id that is not a UUID", async () => {
		const response = await request("GET", "/api/links/abc");
		assert.strictEqual(response.status, 400);
		assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
	});

	it("returns 401 without a session", async () => {
		const response = await request("GET", `/api/links/${linkId}`, undefined, false);
		assert.strictEqual(response.status, 401);
	});
});

describe("GET /api/links/favorites and /archived", () => {
	it.each(["favorites", "archived"])("reaches %s, not GET /links/:id", async (view) => {
		const response = await request("GET", `/api/links/${view}`);
		assert.strictEqual(response.status, 200);
		assert.deepStrictEqual(await response.json(), { links: [], nextCursor: view });
	});
});

describe("PATCH /api/links/:id", () => {
	it("returns 200 with the changed link", async () => {
		const response = await request("PATCH", `/api/links/${linkId}`, { archived: true });
		assert.strictEqual(response.status, 200);
		assert.strictEqual((await response.json()).archivedAt, "2026-12-08T10:00:00.000Z");
	});

	it("takes a title on one line, and null or spaces for none", async () => {
		const titleOf = async (title: string | null) =>
			(await (await request("PATCH", `/api/links/${linkId}`, { title })).json()).title;
		assert.strictEqual(await titleOf(" My\ntitle "), "My title");
		assert.isNull(await titleOf("  "));
		assert.isNull(await titleOf(null));
	});

	it.each([{}, { archived: "yes" }, { title: "a".repeat(linkTitleMaxLength + 1) }])(
		"returns a 400 problem for %j",
		async (body) => {
			const response = await request("PATCH", `/api/links/${linkId}`, body);
			assert.strictEqual(response.status, 400);
			assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
		}
	);

	it("returns 404 LinkNotFound for a link that is missing or not the user's", async () => {
		const response = await request("PATCH", `/api/links/${pendingId}`, { favorited: true });
		assert.strictEqual(response.status, 404);
	});

	it("returns 401 without a session", async () => {
		const response = await request("PATCH", `/api/links/${linkId}`, { archived: true }, false);
		assert.strictEqual(response.status, 401);
	});
});

describe("DELETE /api/links/:id", () => {
	it("returns 204, and 400 for an id that is not a UUID", async () => {
		assert.strictEqual((await request("DELETE", `/api/links/${linkId}`)).status, 204);
		assert.strictEqual((await request("DELETE", "/api/links/abc")).status, 400);
	});

	it("returns 401 without a session", async () => {
		const response = await request("DELETE", `/api/links/${linkId}`, undefined, false);
		assert.strictEqual(response.status, 401);
	});
});

describe("GET /api/links/:id/content", () => {
	it("returns 200 with the article", async () => {
		const response = await request("GET", `/api/links/${linkId}/content`);
		assert.strictEqual(response.status, 200);
		assert.deepStrictEqual(await response.json(), { kind: "article", html: "<p>Hi</p>" });
	});

	it("returns 409 ContentNotReady while the article isn't fetched", async () => {
		const response = await request("GET", `/api/links/${pendingId}/content`);
		assert.strictEqual(response.status, 409);
		assert.deepStrictEqual(await response.json(), { _tag: "ContentNotReady", status: "pending" });
	});
});

describe("POST /api/links/:id/fetch", () => {
	it("returns 202 with the link, pending again", async () => {
		const response = await request("POST", `/api/links/${linkId}/fetch`);
		assert.strictEqual(response.status, 202);
		assert.strictEqual((await response.json()).status, "pending");
	});

	it("returns 409 AlreadyFetching while it is pending", async () => {
		const response = await request("POST", `/api/links/${pendingId}/fetch`);
		assert.strictEqual(response.status, 409);
		assert.deepStrictEqual(await response.json(), { _tag: "AlreadyFetching" });
	});
});

describe("/api/notes", () => {
	it("lists all notes, or one link's", async () => {
		const all = await request("GET", "/api/notes");
		assert.deepStrictEqual(await all.json(), { notes: [], nextCursor: null });
		const ofLink = await request("GET", `/api/notes?link=${linkId}`);
		assert.deepStrictEqual(await ofLink.json(), { notes: [], nextCursor: linkId });
	});

	it("returns 201 with the note, its text trimmed", async () => {
		const response = await request("POST", "/api/notes", { id: noteId, linkId, text: " Hi\n " });
		assert.strictEqual(response.status, 201);
		assert.deepStrictEqual(await response.json(), {
			_tag: "Note",
			id: noteId,
			link: { id: linkId, url: "https://example.com/a", title: "A" },
			text: "Hi",
			createdAt: "2026-12-07T10:00:00.000Z",
			editedAt: null
		});
	});

	it.each(["", "  \n ", "a".repeat(noteMaxLength + 1)])(
		"returns a 400 problem for an empty or too long text",
		async (text) => {
			for (const response of [
				await request("POST", "/api/notes", { id: noteId, linkId, text }),
				await request("PATCH", `/api/notes/${noteId}`, { text })
			]) {
				assert.strictEqual(response.status, 400);
				assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
			}
		}
	);

	it("returns 404 for a missing link, and 409 for an id that is taken", async () => {
		const missing = await request("POST", "/api/notes", {
			id: noteId,
			linkId: pendingId,
			text: "Hi"
		});
		assert.strictEqual(missing.status, 404);
		const taken = await request("POST", "/api/notes", { id: takenId, linkId, text: "Hi" });
		assert.strictEqual(taken.status, 409);
	});

	it("edits a note, and returns 404 for a missing one", async () => {
		const response = await request("PATCH", `/api/notes/${noteId}`, { text: "New" });
		assert.strictEqual((await response.json()).text, "New");
		const missing = await request("PATCH", `/api/notes/${takenId}`, { text: "New" });
		assert.strictEqual(missing.status, 404);
	});

	it("returns 204 for a delete", async () => {
		const response = await request("DELETE", `/api/notes/${noteId}`);
		assert.strictEqual(response.status, 204);
	});

	it("returns 401 without a session", async () => {
		const response = await request("GET", "/api/notes", undefined, false);
		assert.strictEqual(response.status, 401);
	});
});

describe("POST /api/links/:id/tags", () => {
	it("lowercases the name before anything else sees it", async () => {
		const response = await request("POST", `/api/links/${linkId}/tags`, { name: " #Über " });
		assert.strictEqual(response.status, 200);
		assert.strictEqual((await response.json()).title, "über");
	});

	it("returns a 400 problem for an empty name, and 404 for a missing link", async () => {
		const empty = await request("POST", `/api/links/${linkId}/tags`, { name: "#" });
		assert.strictEqual(empty.status, 400);
		const missing = await request("POST", `/api/links/${pendingId}/tags`, { name: "sync" });
		assert.strictEqual(missing.status, 404);
	});
});

describe.each([
	["folders", "Folder", "Taken", "Design"],
	["tags", "Tag", "taken", "design"]
])("/api/%s", (group, kind, taken, stored) => {
	it("creates one, and returns 409 for a name that is taken", async () => {
		const created = await request("POST", `/api/${group}`, { name: " Design " });
		assert.strictEqual(created.status, 201);
		assert.deepStrictEqual(await created.json(), {
			_tag: kind,
			id: linkId,
			name: stored,
			linkCount: 0
		});
		const conflict = await request("POST", `/api/${group}`, { name: taken });
		assert.strictEqual(conflict.status, 409);
		assert.deepStrictEqual(await conflict.json(), { _tag: `${kind}NameTaken` });
	});

	it("lists its links, and returns 404 for a missing one", async () => {
		const found = await request("GET", `/api/${group}/${linkId}/links?limit=50`);
		assert.deepStrictEqual(await found.json(), { links: [], nextCursor: null });
		const missing = await request("GET", `/api/${group}/${pendingId}/links`);
		assert.strictEqual(missing.status, 404);
		const renamed = await request("PATCH", `/api/${group}/${pendingId}`, { name: "New" });
		assert.strictEqual(renamed.status, 404);
	});

	it("returns 204 for a delete, and 401 without a session", async () => {
		const deleted = await request("DELETE", `/api/${group}/${linkId}`);
		assert.strictEqual(deleted.status, 204);
		const signedOut = await request("GET", `/api/${group}`, undefined, false);
		assert.strictEqual(signedOut.status, 401);
	});
});

describe("GET /api/search", () => {
	it("returns 200 with what matches, for text with any characters", async () => {
		const response = await request("GET", `/api/search?q=${encodeURIComponent('c++ & "é"')}`);
		assert.strictEqual(response.status, 200);
		const { links, notes } = (await response.json()) as {
			links: ReadonlyArray<{ address: unknown }>;
			notes: unknown;
		};
		assert.deepStrictEqual(links[0]?.address, [{ text: 'c++ & "é"', match: true }]);
		assert.deepStrictEqual(notes, []);
	});

	it("returns a 400 problem without text, or with too much", async () => {
		assert.strictEqual((await request("GET", "/api/search")).status, 400);
		const long = "a".repeat(searchMaxLength + 1);
		assert.strictEqual((await request("GET", `/api/search?q=${long}`)).status, 400);
	});

	it("returns 401 without a session", async () => {
		assert.strictEqual((await request("GET", "/api/search?q=abc", undefined, false)).status, 401);
	});
});
