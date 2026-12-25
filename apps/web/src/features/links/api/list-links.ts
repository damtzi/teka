import { infiniteQueryOptions } from "@tanstack/react-query";
import type { LinkView } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The list couldn't be loaded, such as when the network or the Worker is down.
export class LinksUnavailable extends Schema.TaggedError<LinksUnavailable>()(
	"LinksUnavailable",
	{}
) {}

/** The prefix of every list's key: Home, Favorites and Archived. */
export const linkListsKey = (userId: string) => ["links", userId, "list"] as const;

const fetchPage = (view: LinkView, cursor: string | null) =>
	ApiClient.use((client) => {
		const page = { query: cursor === null ? {} : { cursor } };
		switch (view) {
			case "home":
				return client.links.list(page);
			case "favorites":
				return client.links.favorites(page);
			case "archived":
				return client.links.archived(page);
		}
	});

// One of the signed-in user's lists (ADR 7), newest first by its own date, one page per "Load more".
// Fails with `InvalidCursor`, `Unauthorized` or `LinksUnavailable`.
//
// The server picks the user from the session cookie. The id keys the cache, so one account
// never sees another's cached pages after signing out and in again.
export const listLinksQuery = (userId: string, view: LinkView) =>
	infiniteQueryOptions({
		queryKey: [...linkListsKey(userId), view],
		queryFn: ({ pageParam, signal }) =>
			runtime.runPromise(
				fetchPage(view, pageParam).pipe(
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
		staleTime: 30 * 1000,
		// The server pushes changes (`live-updates.ts`, ADR 9). Saving, Retry and focusing the window
		// refetch too, which covers the time the push socket is down.
		refetchOnWindowFocus: true
	});
