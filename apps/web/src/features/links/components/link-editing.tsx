import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Link, LinkId } from "@teka/domain";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "#components/ui/confirm-dialog.tsx";
import { cachedLink } from "#features/links/api/place-link.ts";
import { removeLinkMutation } from "#features/links/api/remove-link.ts";
import { draftsOf, dropDraft } from "#features/notes/api/drafts.ts";
import { deleteTextOf, titleOf } from "./link-text.ts";
import { linkSearch, type PageView } from "./link-view.ts";

// Editing a link's title and deleting it, from its row or the reader (ADR 10). They live above both: a row's
// "Edit title" opens the link with its title being edited, and there is one dialog for deleting.
// Paper: "Home – edit title", "Home – delete link" and "Home – edit and delete states".

interface LinkEditing {
	/** The link whose title is being edited, if any. */
	readonly editingId: LinkId | undefined;
	/** Opens the link, if it isn't, and edits its title there. */
	readonly editTitle: (link: Link) => void;
	readonly stopEditing: () => void;
	/** Asks, then deletes. */
	readonly askToDelete: (link: Link) => void;
}

const LinkEditingContext = createContext<LinkEditing | null>(null);

export const useLinkEditing = () => {
	const editing = useContext(LinkEditingContext);
	if (editing === null) throw new Error("useLinkEditing needs <LinkEditingProvider>");
	return editing;
};

const writing = (id: LinkId) => draftsOf(id).filter((draft) => draft.text.trim() !== "");

export function LinkEditingProvider({
	userId,
	view,
	openId,
	leave,
	children
}: {
	readonly userId: string;
	readonly view: PageView;
	/** The link open in the reader, if any. */
	readonly openId: LinkId | undefined;
	/** Moves the reader off the open link, before it leaves the list. */
	readonly leave: () => Promise<void>;
	readonly children: ReactNode;
}) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [editingId, setEditingId] = useState<LinkId>();
	const [asking, setAsking] = useState(false);
	// Kept while the dialog closes, which still shows it.
	const [target, setTarget] = useState<Link>();
	const remove = useMutation(removeLinkMutation(queryClient, userId));

	// Moving to another link ends the edit, unless that is the link to edit.
	const [shownId, setShownId] = useState(openId);
	if (openId !== shownId) {
		setShownId(openId);
		if (editingId !== openId) setEditingId(undefined);
	}

	const { reset } = remove;
	const value = useMemo(
		(): LinkEditing => ({
			editingId,
			editTitle: (link) => {
				setEditingId(link.id);
				if (link.id === openId) return;
				void navigate({
					to: "/links/$linkId",
					params: { linkId: link.id },
					search: linkSearch(view)
				});
			},
			stopEditing: () => setEditingId(undefined),
			askToDelete: (link) => {
				reset();
				// The lists have the newest count of notes.
				setTarget(cachedLink(queryClient, userId, link.id) ?? link);
				setAsking(true);
			}
		}),
		[editingId, openId, view, navigate, reset, queryClient, userId]
	);

	const confirm = ({ id }: Link) =>
		remove.mutate(
			{ id, leave: id === openId ? leave : () => Promise.resolve() },
			{
				onSuccess: () => {
					setAsking(false);
					for (const draft of draftsOf(id)) dropDraft(draft);
					// Its last change may still offer Undo.
					toast.dismiss(id);
				}
			}
		);

	return (
		<LinkEditingContext value={value}>
			{children}
			{target && (
				<ConfirmDialog
					open={asking}
					onOpenChange={setAsking}
					title={`Delete “${titleOf(target)}”?`}
					description={deleteTextOf(target, writing(target.id).length > 0)}
					confirm="Delete link"
					workingLabel="Deleting…"
					working={remove.isPending}
					error={remove.isError ? "Couldn’t delete the link. Try again." : undefined}
					onConfirm={() => confirm(target)}
				/>
			)}
		</LinkEditingContext>
	);
}
