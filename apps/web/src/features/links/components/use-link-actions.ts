import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Link, LinkChanges, LinkId } from "@teka/domain";
import { DateTime } from "effect";
import { toast } from "sonner";
import { dateIn, withChanges } from "#features/links/api/place-link.ts";
import { updateLinkMutation, type LinkUpdate } from "#features/links/api/update-link.ts";
import { titleOf } from "./link-text.ts";
import type { PageView } from "./link-view.ts";

// Favorite and archive, from a row, the reader or the keyboard. The change shows at once, and a toast
// offers Undo when the link left the list the user is looking at, or was archived. If the server can't
// save it the link goes back, and the toast says so.

const failed = ({ archived, favorited }: LinkChanges) =>
	archived === true
		? "Couldn’t archive. Try again."
		: archived === false
			? "Couldn’t move to Home. Try again."
			: favorited
				? "Couldn’t add to favorites. Try again."
				: "Couldn’t remove from favorites. Try again.";

export function useLinkActions({
	userId,
	view,
	openId,
	leave
}: {
	readonly userId: string;
	readonly view: PageView;
	/** The link open in the reader, if any. */
	readonly openId: LinkId | undefined;
	/** Moves the reader off the open link, before it leaves the list. */
	readonly leave: () => Promise<void>;
}) {
	const update = useMutation({
		...updateLinkMutation(useQueryClient(), userId),
		// Replaces the change's own toast, with its Undo.
		onError: (_error, { link, changes }) =>
			void toast(failed(changes), { id: link.id, action: undefined })
	});

	const change = (link: Link, changes: LinkChanges, message: string | null) => {
		const undo: LinkUpdate = {
			link: withChanges(link, changes, DateTime.nowUnsafe()),
			changes:
				changes.archived === undefined
					? { favorited: !changes.favorited }
					: { archived: !changes.archived }
		};
		update.mutate({ link, changes });
		if (message !== null) {
			toast(message, {
				id: link.id,
				duration: 8000,
				action: { label: "Undo", onClick: () => update.mutate(undo) }
			});
		}
	};

	return {
		// Losing its row must not close the article: the heart is still there to press again.
		setFavorite: (link: Link, favorited: boolean) =>
			change(
				link,
				{ favorited },
				view === "favorites" && !favorited ? `Removed “${titleOf(link)}” from favorites` : null
			),
		setArchived: async (link: Link, archived: boolean) => {
			const after = withChanges(link, { archived }, DateTime.nowUnsafe());
			// In Notes a link never leaves: its notes are still listed.
			const leaves =
				view !== "notes" && dateIn(view, link) !== null && dateIn(view, after) === null;
			if (leaves && link.id === openId) await leave();
			change(
				link,
				{ archived },
				archived ? `Archived “${titleOf(link)}”` : `Moved “${titleOf(link)}” to Home`
			);
		}
	};
}
