import { afterAll, assert, describe, it } from "@effect/vitest";
import { DateTime, Effect, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest } from "effect/http";
import { HttpApiBuilder, HttpApiError, HttpApiMiddleware } from "effect/http-api";
import {
	AlreadyFetching,
	ArticleContent,
	ContentNotReady,
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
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
	article: null
} as const;

const LinksHandlers = HttpApiBuilder.group(Api, "links", (handlers) =>
	handlers.handleAll({
		save: ({ payload }) =>
			payload.url.hostname === "saved.example"
				? Effect.fail(new LinkAlreadySaved({ linkId: LinkId.make(linkId) }))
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
							title: "A",
							savedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
							...pending,
							archivedAt: payload.archived ? DateTime.makeUnsafe("2026-12-08T10:00:00.000Z") : null
						})
					)
				: Effect.fail(new LinkNotFound()),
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
			LinksHandlers.pipe(
				Layer.provideMerge([AuthenticationTest, HttpApiMiddleware.layerProblemDetails()])
			)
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
		assert.deepStrictEqual(await response.json(), { _tag: "LinkAlreadySaved", linkId });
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

	it.each([{}, { archived: "yes" }])("returns a 400 problem for %j", async (body) => {
		const response = await request("PATCH", `/api/links/${linkId}`, body);
		assert.strictEqual(response.status, 400);
		assert.strictEqual(response.headers.get("content-type"), "application/problem+json");
	});

	it("returns 404 LinkNotFound for a link that is missing or not the user's", async () => {
		const response = await request("PATCH", `/api/links/${pendingId}`, { favorited: true });
		assert.strictEqual(response.status, 404);
	});

	it("returns 401 without a session", async () => {
		const response = await request("PATCH", `/api/links/${linkId}`, { archived: true }, false);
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
