import { type InfiniteData, mutationOptions, type QueryClient } from "@tanstack/react-query";
import type { LinkId, LinksPage, NotesPage } from "@teka/domain";
import { Effect, Schema } from "effect";
import { groupsKey } from "#features/groups/api/groups.ts";
import { notesKey } from "#features/notes/api/list-notes.ts";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { getLinkKey } from "./get-link.ts";
import { linkListsKey } from "./list-links.ts";
import { linkChangesScope } from "./update-link.ts";

// Deleting a link for good (ADR 10). Unlike other changes it waits for the server: the dialog that asks
// stays open until then, and there is no Undo.

// The link couldn't be deleted, such as when the network or the Worker is down.
export class RemoveUnavailable extends Schema.TaggedError<RemoveUnavailable>()(
	"RemoveUnavailable",
	{}
) {}

/** Fails with `Unauthorized` or `RemoveUnavailable`. A link that is already gone is a success. */
export const removeLink = (id: LinkId) =>
	ApiClient.use((client) => client.links.remove({ params: { id } })).pipe(
		Effect.catchTags({
			BadRequestProblem: () => Effect.fail(new RemoveUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new RemoveUnavailable()),
			HttpClientError: () => Effect.fail(new RemoveUnavailable()),
			SchemaError: () => Effect.fail(new RemoveUnavailable())
		})
	);

// Links this tab is deleting. The server's push about them comes first, and would show "This link was
// deleted" before the reader has moved on.
const removing = new Set<LinkId>();
export const isRemovingLink = (id: LinkId) => removing.has(id);

/** Takes a deleted link out of everything loaded, and refetches the counts. */
export const forgetLink = async (queryClient: QueryClient, userId: string, id: LinkId) => {
	const [lists, notes] = [linkListsKey(userId), notesKey(userId)];
	// An answer already on its way would bring it back.
	await Promise.all([
		queryClient.cancelQueries({ queryKey: lists }),
		queryClient.cancelQueries({ queryKey: notes })
	]);
	queryClient.setQueriesData<InfiniteData<LinksPage>>(
		{ queryKey: lists },
		(data) =>
			data && {
				...data,
				pages: data.pages.map((page) => ({
					...page,
					links: page.links.filter((link) => link.id !== id)
				}))
			}
	);
	queryClient.setQueriesData<InfiniteData<NotesPage>>(
		{ queryKey: notes },
		(data) =>
			data && {
				...data,
				pages: data.pages.map((page) => ({
					...page,
					notes: page.notes.filter((note) => note.link.id !== id)
				}))
			}
	);
	// Open in the reader, it is asked for again: the 404 is what says that it is gone.
	queryClient.removeQueries({ queryKey: getLinkKey(userId, id), type: "inactive" });
	for (const queryKey of [
		getLinkKey(userId, id),
		lists,
		notes,
		groupsKey(userId, "folder"),
		groupsKey(userId, "tag"),
		["links", userId, "search"]
	]) {
		void queryClient.invalidateQueries({ queryKey });
	}
};

/** Deletes a link. `leave` moves the reader off it, if it is open, before it goes from the lists. */
export const removeLinkMutation = (queryClient: QueryClient, userId: string) =>
	mutationOptions({
		// After this link's changes that are still on their way.
		scope: linkChangesScope(userId),
		// Offline it fails at once, instead of leaving the dialog waiting.
		networkMode: "always",
		mutationFn: async ({
			id,
			leave
		}: {
			readonly id: LinkId;
			readonly leave: () => Promise<void>;
		}) => {
			removing.add(id);
			try {
				await runtime.runPromise(removeLink(id));
				await leave();
				await forgetLink(queryClient, userId, id);
			} finally {
				removing.delete(id);
			}
		}
	});
