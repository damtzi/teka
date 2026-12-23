import { assert, describe, it } from "@effect/vitest";
import type { UserId } from "@teka/domain";
import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { connectLive, isSameOrigin } from "./LiveSocket.ts";

// The checks before a WebSocket reaches a user's Durable Object. The object itself runs only in
// workerd; the two-tab browser check covers it.

const upgrade = (headers: Record<string, string>) =>
	HttpServerRequest.fromWeb(
		new Request("http://teka.test/api/live", {
			headers: { upgrade: "websocket", host: "teka.test", ...headers }
		})
	);

const connect = (
	request: HttpServerRequest.HttpServerRequest,
	session: { user: { id: string } } | null
) => {
	const forwarded: Array<UserId> = [];
	return connectLive(Effect.succeed(session), (userId) =>
		Effect.sync(() => {
			forwarded.push(userId);
			return HttpServerResponse.empty({ status: 101 });
		})
	).pipe(
		Effect.provideService(HttpServerRequest.HttpServerRequest, request),
		Effect.map((response) => ({ status: response.status, forwarded }))
	);
};

const alice = { user: { id: "alice" } };

describe("connectLive", () => {
	it.effect("forwards a same-origin upgrade to the signed-in user's object", () =>
		Effect.gen(function* () {
			const result = yield* connect(upgrade({ origin: "http://teka.test" }), alice);
			assert.deepStrictEqual(result, { status: 101, forwarded: ["alice"] });
		})
	);

	it.effect("refuses another site's page (403)", () =>
		Effect.gen(function* () {
			const result = yield* connect(upgrade({ origin: "https://evil.example" }), alice);
			assert.deepStrictEqual(result, { status: 403, forwarded: [] });
		})
	);

	it.effect("refuses a request without a session (401)", () =>
		Effect.gen(function* () {
			const result = yield* connect(upgrade({ origin: "http://teka.test" }), null);
			assert.deepStrictEqual(result, { status: 401, forwarded: [] });
		})
	);

	it.effect("answers a plain GET with 426 Upgrade Required", () =>
		Effect.gen(function* () {
			const request = HttpServerRequest.fromWeb(new Request("http://teka.test/api/live"));
			const result = yield* connect(request, alice);
			assert.deepStrictEqual(result, { status: 426, forwarded: [] });
		})
	);
});

describe("isSameOrigin", () => {
	it("needs both headers and a matching host, port included", () => {
		assert.isTrue(isSameOrigin({ origin: "http://localhost:5173", host: "localhost:5173" }));
		assert.isFalse(isSameOrigin({ origin: "http://localhost:3000", host: "localhost:5173" }));
		assert.isFalse(isSameOrigin({ host: "localhost:5173" }));
		assert.isFalse(isSameOrigin({ origin: "null", host: "localhost:5173" }));
	});
});
