import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import type { Link, LinkChanges, LinkId } from "@teka/domain";
import { DateTime, Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { getLinkKey } from "./get-link.ts";
import { linkListsKey } from "./list-links.ts";
import { applyLink, cachedLink, withChanges } from "./place-link.ts";

// The change couldn't be saved, such as when the network or the Worker is down.
export class UpdateUnavailable extends Schema.TaggedError<UpdateUnavailable>()(
	"UpdateUnavailable",
	{}
) {}

// Favorites or archives a link, or undoes either (ADR 10). Fails with `LinkNotFound`,
// `Unauthorized` or `UpdateUnavailable`.
export const updateLink = (id: LinkId, changes: LinkChanges) =>
	ApiClient.use((client) => client.links.update({ params: { id }, payload: changes })).pipe(
		Effect.catchTags({
			BadRequestProblem: () => Effect.fail(new UpdateUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new UpdateUnavailable()),
			HttpClientError: () => Effect.fail(new UpdateUnavailable()),
			SchemaError: () => Effect.fail(new UpdateUnavailable())
		})
	);

const updateKey = (userId: string) => ["links", userId, "update"] as const;

/** Whether this tab has changes to any link on their way. */
export const isUpdating = (queryClient: QueryClient, userId: string) =>
	queryClient.isMutating({ mutationKey: updateKey(userId) }) > 0;

// For each link with changes on their way: the last version the server confirmed, and how many
// changes are left. The screen shows the newest change; when none is left, it shows what the server
// confirmed, which is the rollback if they failed.
const confirmed = new Map<LinkId, { link: Link; left: number }>();

export const isUpdatingLink = (id: LinkId) => confirmed.has(id);

export interface LinkUpdate {
	/** The link as it is before the change, for when no list or reader has it cached. */
	readonly link: Link;
	readonly changes: LinkChanges;
}

/** Shows the change at once, sends it, and puts the link back if it fails. */
export const updateLinkMutation = (queryClient: QueryClient, userId: string) =>
	mutationOptions({
		mutationKey: updateKey(userId),
		// One at a time, in order: two quick changes can't arrive swapped.
		scope: { id: `update-links-${userId}` },
		mutationFn: ({ link, changes }: LinkUpdate) => runtime.runPromise(updateLink(link.id, changes)),
		onMutate: async ({ link, changes }) => {
			// An answer already on its way would bring back the old rows. First, because cancelling puts
			// a query back to how it was when its request started.
			await Promise.all([
				queryClient.cancelQueries({ queryKey: linkListsKey(userId) }),
				queryClient.cancelQueries({ queryKey: getLinkKey(userId, link.id), exact: true })
			]);
			const current = cachedLink(queryClient, userId, link.id) ?? link;
			const entry = confirmed.get(link.id) ?? { link: current, left: 0 };
			confirmed.set(link.id, { ...entry, left: entry.left + 1 });
			applyLink(queryClient, userId, withChanges(current, changes, DateTime.nowUnsafe()));
		},
		onSettled: (saved, _error, { link }) => {
			const entry = confirmed.get(link.id);
			if (entry) {
				const latest = { link: saved ?? entry.link, left: entry.left - 1 };
				if (latest.left > 0) confirmed.set(link.id, latest);
				else {
					confirmed.delete(link.id);
					applyLink(queryClient, userId, latest.link);
				}
			}
			// This one still counts. After the last change, refetch what it may have moved, and what
			// pushes were skipped for meanwhile. Not awaited: the next change needn't wait for it.
			void queryClient.invalidateQueries({ queryKey: getLinkKey(userId, link.id), exact: true });
			if (queryClient.isMutating({ mutationKey: updateKey(userId) }) <= 1) {
				void queryClient.invalidateQueries({ queryKey: linkListsKey(userId) });
			}
		}
	});
