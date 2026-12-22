import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Link, LinkId } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { listLinksQuery } from "./list-links.ts";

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

// The loaded pages of Home's list, if any: opening a link from the list needs no request.
const fromList = (queryClient: QueryClient, userId: string, id: LinkId) => {
	const { queryKey } = listLinksQuery(userId);
	const link = queryClient
		.getQueryData(queryKey)
		?.pages.flatMap((page) => page.links)
		.find((candidate) => candidate.id === id);
	return link && { link, updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt };
};

// When this tab first saw each link `pending`, to stop asking after 2 minutes.
const pendingSince = new Map<LinkId, number>();

const stillPending = (id: LinkId, link: Link | undefined) => {
	if (link?.status !== "pending") {
		pendingSince.delete(id);
		return false;
	}
	const since = pendingSince.get(id) ?? Date.now();
	pendingSince.set(id, since);
	return Date.now() - since < 2 * 60 * 1000;
};

// Keyed under `["links", userId]`, so saving a link (which invalidates that key) refetches it too.
export const getLinkQuery = (queryClient: QueryClient, userId: string, id: LinkId) =>
	queryOptions<Link, Error>({
		queryKey: ["links", userId, "link", id],
		queryFn: ({ signal }) => runtime.runPromise(getLink(id), { signal }),
		// Seeded from the list when it has the link; it is then as fresh as the list.
		initialData: () => fromList(queryClient, userId, id)?.link,
		initialDataUpdatedAt: () => fromList(queryClient, userId, id)?.updatedAt,
		staleTime: 30 * 1000,
		// While its article is being fetched, like the list (stage 3b replaces this with a push).
		refetchInterval: (query) => (stillPending(id, query.state.data) ? 3000 : false)
	});
