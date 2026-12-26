import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Folder, Link, LinkId } from "@teka/domain";
import { DateTime, Predicate } from "effect";
import { toast } from "sonner";
import { groupOf } from "#features/groups/api/group-view.ts";
import { dateIn, type LinkEdit, type TagOn, withChanges } from "#features/links/api/place-link.ts";
import { updateLinkMutation } from "#features/links/api/update-link.ts";
import { titleOf } from "./link-text.ts";
import type { PageView } from "./link-view.ts";

// Favorite, archive and rename, from a row, the reader or the keyboard, and move and tag, from the details. The
// change shows at once, and a toast offers Undo when the link left the list the user is looking at, or was
// archived. If the server can't save it the link goes back, and the toast says so.

interface Change {
	readonly changes: LinkEdit;
	readonly undo: LinkEdit;
	/** What the toast says. `null`: the screen already shows it, so no toast. */
	readonly message: string | null;
	/** "Couldn’t archive." */
	readonly failed: string;
	readonly undoFailed: string;
}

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
	const { mutateAsync: update } = useMutation(updateLinkMutation(useQueryClient(), userId));

	const change = (link: Link, { changes, undo, message, failed, undoFailed }: Change) => {
		// Replaces the change's own toast, with its Undo.
		const say = (text: string) => () =>
			void toast(`${text} Try again.`, { id: link.id, action: undefined });
		update({ link, changes }).catch(say(failed));
		if (message === null) return;
		const changed = withChanges(link, changes, DateTime.nowUnsafe());
		toast(message, {
			id: link.id,
			duration: 8000,
			action: {
				label: "Undo",
				onClick: () => void update({ link: changed, changes: undo }).catch(say(undoFailed))
			}
		});
	};

	// The new title is on screen already, so there is only something to say when it fails. "Try again" sends the
	// same text, so it isn't lost.
	const setTitle = (link: Link, title: string | null) => {
		if (title === link.title) return;
		update({ link, changes: { title } }).catch((error: unknown) => {
			if (Predicate.isTagged(error, "LinkNotFound")) return;
			toast("Couldn’t save the title.", {
				id: link.id,
				duration: 8000,
				action: { label: "Try again", onClick: () => setTitle(link, title) }
			});
		});
	};

	const inFolder = (id: string | null) => {
		const group = groupOf(view);
		return group?.kind === "folder" && group.id === id;
	};
	const withTag = (id: string) => {
		const group = groupOf(view);
		return group?.kind === "tag" && group.id === id;
	};

	return {
		setTitle,
		// Losing its row must not close the article: the heart is still there to press again.
		setFavorite: (link: Link, favorited: boolean) => {
			const added = "Couldn’t add to favorites.";
			const removed = "Couldn’t remove from favorites.";
			change(link, {
				changes: { favorited },
				undo: { favorited: !favorited },
				message:
					view === "favorites" && !favorited ? `Removed “${titleOf(link)}” from favorites` : null,
				failed: favorited ? added : removed,
				undoFailed: favorited ? removed : added
			});
		},
		setArchived: async (link: Link, archived: boolean) => {
			const after = withChanges(link, { archived }, DateTime.nowUnsafe());
			// In Notes a link never leaves: its notes are still listed.
			const leaves =
				view !== "notes" && dateIn(view, link) !== null && dateIn(view, after) === null;
			if (leaves && link.id === openId) await leave();
			const away = "Couldn’t archive.";
			const back = "Couldn’t move to Home.";
			change(link, {
				changes: { archived },
				undo: { archived: !archived },
				message: archived ? `Archived “${titleOf(link)}”` : `Moved “${titleOf(link)}” to Home`,
				failed: archived ? away : back,
				undoFailed: archived ? back : away
			});
		},
		// Moving and tagging keep the link open too: the user is still in its details.
		move: (link: Link, folder: Pick<Folder, "id" | "name"> | null) => {
			if (link.folderId === (folder?.id ?? null)) return;
			change(link, {
				changes: { folderId: folder?.id ?? null },
				undo: { folderId: link.folderId },
				message: inFolder(link.folderId)
					? folder === null
						? "Moved out of the folder"
						: `Moved to “${folder.name}”`
					: null,
				failed:
					folder === null
						? "Couldn’t move it out of the folder."
						: `Couldn’t move to “${folder.name}”.`,
				undoFailed: "Couldn’t move it back."
			});
		},
		addTag: (link: Link, tag: TagOn) =>
			change(link, {
				changes: { tag },
				undo: { untag: tag.id },
				message: null,
				failed: `Couldn’t add “${tag.name}”.`,
				undoFailed: `Couldn’t remove “${tag.name}”.`
			}),
		removeTag: (link: Link, tag: TagOn) =>
			change(link, {
				changes: { untag: tag.id },
				undo: { tag },
				message: withTag(tag.id) ? `Removed “${tag.name}”` : null,
				failed: `Couldn’t remove “${tag.name}”.`,
				undoFailed: `Couldn’t add “${tag.name}”.`
			})
	};
}
