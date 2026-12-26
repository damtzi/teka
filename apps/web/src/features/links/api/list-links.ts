import { infiniteQueryOptions } from "@tanstack/react-query";
import { FolderNotFound, type LinkView, TagNotFound } from "@teka/domain";
import { Effect, Predicate, Schema } from "effect";
import { groupOf, isGroupView, type GroupView } from "#features/groups/api/group-view.ts";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The list couldn't be loaded, such as when the network or the Worker is down.
export class LinksUnavailable extends Schema.TaggedError<LinksUnavailable>()(
	"LinksUnavailable",
	{}
) {}

/** A list of links: Home, Favorites, Archived, or those of a folder or tag. */
export type LinkListView = LinkView | GroupView;

/** The prefix of every list's key: Home, Favorites, Archived, and each folder and tag. */
export const linkListsKey = (userId: string) => ["links", userId, "list"] as const;

const fetchGroupPage = (view: GroupView, cursor: string | null) =>
	Effect.gen(function* () {
		const client = yield* ApiClient;
		const group = groupOf(view);
		const query = cursor === null ? {} : { cursor };
		// A malformed id, from an address: the same as one that doesn't exist, with no request.
		if (group === undefined) {
			return yield* view.startsWith("tag") ? new TagNotFound() : new FolderNotFound();
		}
		return yield* group.kind === "folder"
			? client.folders.links({ params: { id: group.id }, query })
			: client.tags.links({ params: { id: group.id }, query });
	});

/** Whether a list couldn't be loaded because its folder or tag is gone. */
export const isGroupGone = (error: unknown) =>
	Predicate.isTagged(error, "FolderNotFound") || Predicate.isTagged(error, "TagNotFound");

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
// Fails with `InvalidCursor`, `FolderNotFound`, `TagNotFound`, `Unauthorized` or `LinksUnavailable`.
//
// The server picks the user from the session cookie. The id keys the cache, so one account
// never sees another's cached pages after signing out and in again.
export const listLinksQuery = (userId: string, view: LinkListView) =>
	infiniteQueryOptions({
		queryKey: [...linkListsKey(userId), view],
		queryFn: ({ pageParam, signal }) =>
			runtime.runPromise(
				(isGroupView(view) ? fetchGroupPage(view, pageParam) : fetchPage(view, pageParam)).pipe(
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
