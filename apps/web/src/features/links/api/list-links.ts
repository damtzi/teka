import { infiniteQueryOptions, type InfiniteData } from "@tanstack/react-query";
import type { LinksPage } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The list couldn't be loaded, such as when the network or the Worker is down.
export class LinksUnavailable extends Schema.TaggedError<LinksUnavailable>()(
	"LinksUnavailable",
	{}
) {}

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
		staleTime: 30 * 1000,
		// Until stage 3b pushes changes: while a loaded link is being fetched, ask again every 3
		// seconds, for 2 minutes at most per link (one stuck in `pending` doesn't poll forever).
		// Saving, Retry and focusing the window refetch too.
		refetchInterval: (query) => (waitingFor(query.state.data) ? 3000 : false),
		refetchOnWindowFocus: true
	});

const pollFor = 2 * 60 * 1000;
// When this tab first saw each link `pending`. A Retry makes it pending again: a new entry.
const pendingSince = new Map<string, number>();

const waitingFor = (data: InfiniteData<LinksPage, string | null> | undefined) => {
	const now = Date.now();
	const pending = new Set<string>();
	for (const page of data?.pages ?? [])
		for (const link of page.links) if (link.status === "pending") pending.add(link.id);
	for (const id of pendingSince.keys()) if (!pending.has(id)) pendingSince.delete(id);
	let waiting = false;
	for (const id of pending) {
		const since = pendingSince.get(id) ?? now;
		pendingSince.set(id, since);
		if (now - since < pollFor) waiting = true;
	}
	return waiting;
};
