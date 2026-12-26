import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { type Link, type LinkId, Tag, type TagId } from "@teka/domain";
import { DateTime, Effect, Predicate, Schema } from "effect";
import { groupsKey, groupsQuery } from "#features/groups/api/groups.ts";
import { noteListKey } from "#features/notes/api/list-notes.ts";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { getLinkKey } from "./get-link.ts";
import { linkListsKey } from "./list-links.ts";
import { applyLink, cachedLink, type LinkEdit, type TagOn, withChanges } from "./place-link.ts";

// The change couldn't be saved, such as when the network or the Worker is down.
export class UpdateUnavailable extends Schema.TaggedError<UpdateUnavailable>()(
	"UpdateUnavailable",
	{}
) {}

// Favorites, archives, moves or renames a link (ADR 10), or changes its tags (ADR 12). Fails with
// `LinkNotFound`, `FolderNotFound`, `Unauthorized` or `UpdateUnavailable`.
export const updateLink = (id: LinkId, changes: LinkEdit) =>
	Effect.gen(function* () {
		const { links } = yield* ApiClient;
		if ("tag" in changes) {
			return yield* links.tag({ params: { id }, payload: { name: changes.tag.name } });
		}
		if ("untag" in changes) {
			const tagId = savedTagIds.get(changes.untag) ?? changes.untag;
			return yield* links.untag({ params: { id, tagId } });
		}
		return yield* links.update({ params: { id }, payload: changes });
	}).pipe(
		Effect.catchTags({
			BadRequestProblem: () => Effect.fail(new UpdateUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new UpdateUnavailable()),
			HttpClientError: () => Effect.fail(new UpdateUnavailable()),
			SchemaError: () => Effect.fail(new UpdateUnavailable())
		})
	);

// A new tag shows at once with an id made here, until the server answers with its own. Its later
// changes, such as taking it off again, may still have the first id.
const savedTagIds = new Map<TagId, TagId>();

const tagsKey = (userId: string) => groupsQuery(userId, "tag").queryKey;

/** Shows a new tag in the sidebar and on the link before it is saved. */
const showNewTag = (queryClient: QueryClient, userId: string, { id, name }: TagOn) =>
	queryClient.setQueryData(tagsKey(userId), (tags) =>
		tags && !tags.some((tag) => tag.id === id)
			? [...tags, new Tag({ id, name, linkCount: 1 })]
			: tags
	);

/** Gives a new tag the server's id, or removes it when it couldn't be saved. */
const settleNewTag = (
	queryClient: QueryClient,
	userId: string,
	{ id, name }: TagOn,
	saved: Link | undefined
) =>
	queryClient.setQueryData(tagsKey(userId), (tags) => {
		if (!tags) return tags;
		if (saved?.tagIds.includes(id)) return tags;
		const known = new Set<string>(tags.map((tag) => tag.id));
		// The one id nobody knows yet is the new tag's.
		const newId = saved?.tagIds.find((tagId) => !known.has(tagId));
		if (newId === undefined) return tags.filter((tag) => tag.id !== id);
		savedTagIds.set(id, newId);
		return tags.map((tag) => (tag.id === id ? new Tag({ id: newId, name, linkCount: 1 }) : tag));
	});

/** Changes to links are sent one at a time, in order: two quick changes can't arrive swapped. */
export const linkChangesScope = (userId: string) => ({ id: `update-links-${userId}` });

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
	readonly changes: LinkEdit;
}

/** Shows the change at once, sends it, and puts the link back if it fails. */
export const updateLinkMutation = (queryClient: QueryClient, userId: string) =>
	mutationOptions({
		mutationKey: updateKey(userId),
		scope: linkChangesScope(userId),
		mutationFn: ({ link, changes }: LinkUpdate) => runtime.runPromise(updateLink(link.id, changes)),
		onMutate: async ({ link, changes }) => {
			// An answer already on its way would bring back the old rows. First, because cancelling puts
			// a query back to how it was when its request started.
			await Promise.all([
				queryClient.cancelQueries({ queryKey: linkListsKey(userId) }),
				queryClient.cancelQueries({ queryKey: getLinkKey(userId, link.id), exact: true }),
				queryClient.cancelQueries({ queryKey: groupsKey(userId, "tag") })
			]);
			if ("tag" in changes) showNewTag(queryClient, userId, changes.tag);
			const current = cachedLink(queryClient, userId, link.id) ?? link;
			const entry = confirmed.get(link.id) ?? { link: current, left: 0 };
			confirmed.set(link.id, { ...entry, left: entry.left + 1 });
			applyLink(queryClient, userId, withChanges(current, changes, DateTime.nowUnsafe()));
		},
		onSettled: (saved, error, { link, changes }) => {
			if ("tag" in changes) settleNewTag(queryClient, userId, changes.tag, saved);
			const entry = confirmed.get(link.id);
			if (entry) {
				const latest = { link: saved ?? entry.link, left: entry.left - 1 };
				if (latest.left > 0) confirmed.set(link.id, latest);
				else {
					confirmed.delete(link.id);
					// Deleted meanwhile: putting it back would show a link that is gone. The refetch below
					// takes it out.
					if (!Predicate.isTagged(error, "LinkNotFound")) {
						applyLink(queryClient, userId, latest.link);
					}
				}
			}
			// The Notes page shows the title.
			if ("title" in changes) {
				void queryClient.invalidateQueries({ queryKey: noteListKey(userId, null) });
			}
			// This one still counts. After the last change, refetch what it may have moved, and what
			// pushes were skipped for meanwhile. Not awaited: the next change needn't wait for it.
			void queryClient.invalidateQueries({ queryKey: getLinkKey(userId, link.id), exact: true });
			if (queryClient.isMutating({ mutationKey: updateKey(userId) }) <= 1) {
				void queryClient.invalidateQueries({ queryKey: linkListsKey(userId) });
				// The counts.
				void queryClient.invalidateQueries({ queryKey: groupsKey(userId, "folder") });
				void queryClient.invalidateQueries({ queryKey: groupsKey(userId, "tag") });
			}
		}
	});
