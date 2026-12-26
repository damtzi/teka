import { assert, describe, it } from "@effect/vitest";
import { Api } from "@teka/api";
import { LinkId } from "@teka/domain";
import { Effect, Layer, Predicate } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { ApiClient } from "#lib/api-client.ts";
import { saveLink, SaveLinkFailed } from "./save-link.ts";

// The real typed client over a fake network: each test answers with what the Worker sends,
// so the contract's decoding of status codes and bodies runs too.
const answering = (status: number, body: unknown, contentType = "application/json") =>
	Layer.effect(ApiClient, HttpApiClient.make(Api)).pipe(
		Layer.provide(
			Layer.succeed(
				HttpClient.HttpClient,
				HttpClient.make((request) =>
					Effect.succeed(
						HttpClientResponse.fromWeb(
							request,
							new Response(body === null ? null : JSON.stringify(body), {
								status,
								headers: { "content-type": contentType }
							})
						)
					)
				)
			)
		)
	);

// The error `saveLink` fails with, or `undefined` when it succeeds.
const save = (url: string, network: ReturnType<typeof answering>) =>
	saveLink({ url, title: "", folderId: null }).pipe(
		Effect.flip,
		Effect.orElseSucceed(() => undefined),
		Effect.provide(network)
	);

const failed = (message: string) => new SaveLinkFailed({ message });

describe("saveLink", () => {
	it.effect("succeeds with a saved link", () =>
		Effect.gen(function* () {
			const error = yield* save(
				"https://example.com",
				answering(201, {
					_tag: "Link",
					id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
					url: "https://example.com/",
					title: null,
					savedAt: "2026-12-07T10:00:00.000Z",
					favoritedAt: null,
					archivedAt: null,
					status: "pending",
					failure: null,
					article: null,
					noteCount: 0,
					folderId: null,
					tagIds: []
				})
			);
			assert.strictEqual(error, undefined);
		})
	);

	it.effect("says the link is already saved on 409", () =>
		Effect.gen(function* () {
			const error = yield* save(
				"https://example.com",
				answering(409, {
					_tag: "LinkAlreadySaved",
					linkId: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
					archived: false
				})
			);
			assert.deepStrictEqual(error, failed("You already saved this link."));
		})
	);

	it.effect("says where an archived link is on 409", () =>
		Effect.gen(function* () {
			const linkId = LinkId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e");
			const error = yield* save(
				"https://example.com",
				answering(409, { _tag: "LinkAlreadySaved", linkId, archived: true })
			);
			assert.deepStrictEqual(
				error,
				new SaveLinkFailed({
					message: "You already saved this link. It’s in your archive.",
					archivedId: linkId
				})
			);
		})
	);

	it.effect("asks for an http link on the 400 problem", () =>
		Effect.gen(function* () {
			const error = yield* save(
				"https://example.com",
				answering(
					400,
					{
						type: "about:blank",
						title: "Bad Request",
						status: 400,
						detail: "Request validation failed"
					},
					"application/problem+json"
				)
			);
			assert.deepStrictEqual(error, failed("Enter a link starting with http:// or https://."));
		})
	);

	it.effect("fails with Unauthorized on 401", () =>
		Effect.gen(function* () {
			const error = yield* save("https://example.com", answering(401, { _tag: "Unauthorized" }));
			assert.isTrue(Predicate.isTagged(error, "Unauthorized"));
		})
	);

	it.effect("rejects a non-http URL without a request", () =>
		Effect.gen(function* () {
			// A 500 would give another message, so this passes only if nothing is sent.
			const error = yield* save("ftp://example.com", answering(500, null));
			assert.deepStrictEqual(error, failed("Enter a link starting with http:// or https://."));
		})
	);
});
