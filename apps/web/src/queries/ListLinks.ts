import { LinksUnavailable } from "#domain/Links";
import { InvalidCursor, LinksPage } from "@teka/domain";
import { Effect, Option, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Query } from "effect/ui";
import { ApiClient } from "../api/ApiClient.ts";

// The signed-in user's links, newest first, one page per "Load more". The query cache keeps
// the pages and the cursor of the next one, so no Model holds them.
export class ListLinks extends Query.InfiniteService<ListLinks>()("links/ListLinks", {
	// The server picks the user from the session cookie. The id keys the cache, so one account
	// never sees another's cached pages after signing out and in again.
	args: { userId: Schema.String },
	page: LinksPage,
	items: (page) => page.links,
	key: (link) => link.id,
	error: Schema.Union([InvalidCursor, HttpApiError.Unauthorized, LinksUnavailable]),
	cursor: Schema.String,
	next: (lastPage) => Option.fromNullishOr(lastPage.nextCursor),
	staleTime: "30 seconds"
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const client = yield* ApiClient;
			return (_, cursor) =>
				client.links
					.list({
						query: Option.match(cursor, {
							onNone: () => ({}),
							onSome: (value) => ({ cursor: value })
						})
					})
					.pipe(
						Effect.catchTags({
							BadRequestProblem: () => Effect.fail(new LinksUnavailable()),
							InternalServerErrorProblem: () => Effect.fail(new LinksUnavailable()),
							HttpClientError: () => Effect.fail(new LinksUnavailable()),
							SchemaError: () => Effect.fail(new LinksUnavailable())
						})
					);
		})
	);
}
