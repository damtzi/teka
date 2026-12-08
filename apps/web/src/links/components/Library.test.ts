import { assert, describe, it } from "@effect/vitest";
import { Api } from "@teka/api";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Story } from "effect/ui/testing";
import { ApiClient } from "../../api/ApiClient.ts";
import { LibraryMessage, LibraryNoDeps, SaveLink } from "./Library.ts";

// The real typed client over a fake network: each test answers with what the Worker sends,
// so the contract's decoding of status codes and bodies runs too.
const answering = (status: number, body: unknown, contentType = "application/json") =>
	SaveLink.layer.pipe(
		// Node has no page to resolve `/api/...` against, so the test client gets an origin.
		Layer.provide(
			Layer.effect(ApiClient, HttpApiClient.make(Api, { baseUrl: "http://localhost" }))
		),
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

const save = (url: string) => SaveLink.make({ url, title: "" }).effect;

describe("SaveLink", () => {
	it.effect("reports a saved link", () =>
		Effect.gen(function* () {
			const message = yield* save("https://example.com").pipe(
				Effect.provide(
					answering(201, {
						_tag: "Link",
						id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
						url: "https://example.com/",
						title: null,
						savedAt: "2026-12-07T10:00:00.000Z"
					})
				)
			);
			assert.deepStrictEqual(message, LibraryMessage.SucceededSaveLink());
		})
	);

	it.effect("says the link is already saved on 409", () =>
		Effect.gen(function* () {
			const message = yield* save("https://example.com").pipe(
				Effect.provide(
					answering(409, {
						_tag: "LinkAlreadySaved",
						linkId: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e"
					})
				)
			);
			assert.deepStrictEqual(
				message,
				LibraryMessage.FailedSaveLink({ message: "You already saved this link." })
			);
		})
	);

	it.effect("asks for an http link on the 400 problem", () =>
		Effect.gen(function* () {
			const message = yield* save("https://example.com").pipe(
				Effect.provide(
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
				)
			);
			assert.deepStrictEqual(
				message,
				LibraryMessage.FailedSaveLink({
					message: "Enter a link starting with http:// or https://."
				})
			);
		})
	);

	it.effect("reports a lost session on 401", () =>
		Effect.gen(function* () {
			const message = yield* save("https://example.com").pipe(
				Effect.provide(answering(401, { _tag: "Unauthorized" }))
			);
			assert.deepStrictEqual(message, LibraryMessage.LostSession());
		})
	);

	it.effect("rejects a non-http URL without a request", () =>
		Effect.gen(function* () {
			// A 500 would give another message, so this passes only if nothing is sent.
			const message = yield* save("ftp://example.com").pipe(Effect.provide(answering(500, null)));
			assert.deepStrictEqual(
				message,
				LibraryMessage.FailedSaveLink({
					message: "Enter a link starting with http:// or https://."
				})
			);
		})
	);
});

describe("Library", () => {
	it.effect("keeps the draft and shows why a save failed", () =>
		Effect.gen(function* () {
			const s = yield* Story.make(LibraryNoDeps, { userId: "user-1" });
			s.loaded("links", [{ links: [], nextCursor: null }])
				.send(LibraryMessage.UpdatedUrl({ url: "https://example.com" }))
				.send(LibraryMessage.SubmittedCaptureForm())
				.expectExact(SaveLink);

			s.resolve(
				SaveLink,
				LibraryMessage.FailedSaveLink({ message: "You already saved this link." })
			);
			assert.deepStrictEqual(
				{ error: s.model.error, saving: s.model.saving, url: s.model.url },
				{ error: "You already saved this link.", saving: false, url: "https://example.com" }
			);
		})
	);
});
