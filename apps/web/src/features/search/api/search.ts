import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { searchWords } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The search couldn't run, such as when the network or the Worker is down.
export class SearchUnavailable extends Schema.TaggedError<SearchUnavailable>()(
	"SearchUnavailable",
	{}
) {}

/**
 * Links and notes that match (ADR 13). Off while no word is long enough. The results of the last search
 * stay until the new ones are there, and a search that is no longer needed is cancelled. Never fresh, so
 * searching again after a change finds it.
 */
export const searchQuery = (userId: string, text: string) =>
	queryOptions({
		queryKey: ["links", userId, "search", text.trim()],
		queryFn: ({ signal }) =>
			runtime.runPromise(
				ApiClient.use((client) => client.search.search({ query: { q: text.trim() } })).pipe(
					Effect.catchTags({
						BadRequestProblem: () => Effect.fail(new SearchUnavailable()),
						InternalServerErrorProblem: () => Effect.fail(new SearchUnavailable()),
						HttpClientError: () => Effect.fail(new SearchUnavailable()),
						SchemaError: () => Effect.fail(new SearchUnavailable())
					})
				),
				{ signal }
			),
		enabled: searchWords(text).length > 0,
		placeholderData: keepPreviousData,
		staleTime: 0
	});
