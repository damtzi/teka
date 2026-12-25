import { queryOptions, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { Link, LinkId, LinksPage } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { linkListsKey } from "./list-links.ts";

// The link couldn't be loaded, such as when the network or the Worker is down.
export class LinkUnavailable extends Schema.TaggedError<LinkUnavailable>()("LinkUnavailable", {}) {}

// One link of the signed-in user, by id. Fails with `LinkNotFound` (missing, or another user's),
// `Unauthorized` or `LinkUnavailable`.
export const getLink = (id: LinkId) =>
	ApiClient.use((client) => client.links.get({ params: { id } })).pipe(
		Effect.catchTags({
			// The id is checked before the request (the route's `params.parse`), so a 400 is a bug.
			BadRequestProblem: () => Effect.fail(new LinkUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new LinkUnavailable()),
			HttpClientError: () => Effect.fail(new LinkUnavailable()),
			SchemaError: () => Effect.fail(new LinkUnavailable())
		})
	);

// The loaded pages of any list: opening a link from a list needs no request. The freshest list wins.
export const fromList = (queryClient: QueryClient, userId: string, id: LinkId) =>
	queryClient
		.getQueryCache()
		.findAll({ queryKey: linkListsKey(userId) })
		.toSorted((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
		.flatMap((query) => {
			const data = query.state.data as InfiniteData<LinksPage> | undefined;
			const link = data?.pages.flatMap((page) => page.links).find((other) => other.id === id);
			return link ? [{ link, updatedAt: query.state.dataUpdatedAt }] : [];
		})[0];

export const getLinkKey = (userId: string, id: LinkId) => ["links", userId, "link", id] as const;

// Keyed under `["links", userId]`, so saving a link (which invalidates that key) refetches it too.
export const getLinkQuery = (queryClient: QueryClient, userId: string, id: LinkId) =>
	queryOptions<Link, Error>({
		queryKey: getLinkKey(userId, id),
		queryFn: ({ signal }) => runtime.runPromise(getLink(id), { signal }),
		// Seeded from the list when it has the link; it is then as fresh as the list.
		initialData: () => fromList(queryClient, userId, id)?.link,
		initialDataUpdatedAt: () => fromList(queryClient, userId, id)?.updatedAt,
		// The server pushes when it changes (ADR 9).
		staleTime: 30 * 1000
	});
