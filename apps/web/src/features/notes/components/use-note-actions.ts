import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { type LinkId, type Note, NoteId } from "@teka/domain";
import { SecureRandom } from "effect/crypto";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { removeNoteMutation, saveDraftMutation } from "#features/notes/api/change-note.ts";
import {
	changeDraft,
	type Draft,
	draftsOf,
	draftsShown,
	dropDraft,
	putDraft,
	subscribeToDrafts
} from "#features/notes/api/drafts.ts";

// A link's drafts, and what can be done with its notes.
export function useNoteActions(userId: string, linkId: LinkId) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const highlighted = useSearch({ strict: false }).note;
	const drafts = useSyncExternalStore(
		(listener) => subscribeToDrafts(linkId, listener),
		() => draftsOf(linkId)
	);

	const saving = saveDraftMutation(queryClient, userId);
	const save = useMutation({
		...saving,
		onError: (error, draft, result, context) => {
			void saving.onError?.(error, draft, result, context);
			// The user moved on: the error under the field isn't on screen.
			if (!draftsShown(draft.linkId)) {
				toast("Couldn’t save your note. It’s kept on its link until you reload.");
			}
		}
	});

	const removal = removeNoteMutation(queryClient, userId);
	const remove = useMutation({
		...removal,
		onError: (error, change, result, context) => {
			void removal.onError?.(error, change, result, context);
			const { note, undo } = change;
			// Replaces the delete's own toast, with its Undo.
			if (undo) {
				toast("Couldn’t bring the note back.", {
					id: note.id,
					duration: 8000,
					action: { label: "Try again", onClick: () => remove.mutate(change) }
				});
			} else toast("Couldn’t delete the note. Try again.", { id: note.id, action: undefined });
		}
	});

	return {
		drafts,
		startNew: () =>
			putDraft({
				id: NoteId.make(SecureRandom.uuidV7Unsafe()),
				linkId,
				note: null,
				text: "",
				saving: false,
				error: null
			}),
		startEdit: (note: Note) =>
			putDraft({ id: note.id, linkId, note, text: note.text, saving: false, error: null }),
		write: (draft: Draft, text: string) => changeDraft(draft, { text, error: null }),
		cancel: dropDraft,
		save: (draft: Draft) => {
			// Nothing changed: nothing to send.
			if (draft.note?.text === draft.text.trim()) dropDraft(draft);
			else save.mutate(draft);
		},
		remove: (note: Note) => {
			remove.mutate({ note, undo: false });
			// The address shouldn't name a note that is gone.
			if (highlighted === note.id) {
				void navigate({
					to: ".",
					search: ({ note: _, ...search }) => search,
					replace: true
				});
			}
			toast("Note deleted", {
				id: note.id,
				duration: 8000,
				action: { label: "Undo", onClick: () => remove.mutate({ note, undo: true }) }
			});
		}
	};
}
