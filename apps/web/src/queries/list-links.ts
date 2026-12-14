import { LinksUnavailable } from "#domain/links";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { Effect } from "effect";
import { ApiClient } from "../api/api-client.ts";
import { runtime } from "../runtime.ts";

// The signed-in user's links, newest first, one page per "Load more". Fails with
// `InvalidCursor`, `Unauthorized` or `LinksUnavailable`.
//
// The server picks the user from the session cookie. The id keys the cache, so one account
// never sees another's cached pages after signing out and in again.
export const listLinksQuery = (userId: string) =>
	infiniteQueryOptions({
		queryKey: ["links", userId],
		queryFn: ({ pageParam, signal }) =>
			runtime.runPromise(
				ApiClient.use((client) =>
					client.links.list({ query: pageParam === null ? {} : { cursor: pageParam } })
				).pipe(
					Effect.catchTags({
						BadRequestProblem: () => Effect.fail(new LinksUnavailable()),
						InternalServerErrorProblem: () => Effect.fail(new LinksUnavailable()),
						HttpClientError: () => Effect.fail(new LinksUnavailable()),
						SchemaError: () => Effect.fail(new LinksUnavailable())
					})
				),
				{ signal }
			),
		initialPageParam: null as string | null,
		// `undefined` tells TanStack Query there is no next page.
		getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
		staleTime: 30 * 1000
	});
