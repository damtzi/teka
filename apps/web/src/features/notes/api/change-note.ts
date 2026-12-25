import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import type { Note } from "@teka/domain";
import { Effect, Predicate, Schema } from "effect";
import { linkListsKey } from "#features/links/api/list-links.ts";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import { changeDraft, dropDraft, type Draft } from "./drafts.ts";
import { notesKey } from "./list-notes.ts";
import { hideNote, showNote } from "./place-note.ts";

// Changing notes (ADR 11). Saving waits for the server, so the text is never lost; deleting, and
// undoing it, shows at once and goes back if it fails.

// The change couldn't be made, such as when the network or the Worker is down.
export class NoteUnavailable extends Schema.TaggedError<NoteUnavailable>()("NoteUnavailable", {}) {}

const unavailable = {
	BadRequestProblem: () => Effect.fail(new NoteUnavailable()),
	InternalServerErrorProblem: () => Effect.fail(new NoteUnavailable()),
	HttpClientError: () => Effect.fail(new NoteUnavailable()),
	SchemaError: () => Effect.fail(new NoteUnavailable())
} as const;

const addNote = ({ id, linkId, text }: Draft) =>
	ApiClient.use((client) => client.notes.add({ payload: { id, linkId, text } })).pipe(
		Effect.catchTags(unavailable)
	);

const editNote = ({ id, text }: Draft) =>
	ApiClient.use((client) => client.notes.edit({ params: { id }, payload: { text } })).pipe(
		Effect.catchTags(unavailable)
	);

const removeNote = (note: Note) =>
	ApiClient.use((client) => client.notes.remove({ params: { id: note.id } })).pipe(
		Effect.catchTags(unavailable)
	);

const restoreNote = ({ id, link, text, createdAt, editedAt }: Note) =>
	ApiClient.use((client) =>
		client.notes.add({ payload: { id, linkId: link.id, text, restore: { createdAt, editedAt } } })
	).pipe(Effect.catchTags(unavailable));

const refetchNotes = (queryClient: QueryClient, userId: string) => {
	void queryClient.invalidateQueries({ queryKey: notesKey(userId) });
	// The rows' counts.
	void queryClient.invalidateQueries({ queryKey: linkListsKey(userId) });
};

/** Saves a draft. The draft shows "Saving…", then goes away or says what went wrong. */
export const saveDraftMutation = (queryClient: QueryClient, userId: string) =>
	mutationOptions({
		mutationFn: (draft: Draft) =>
			draft.note === null
				? runtime.runPromise(addNote(draft))
				: runtime.runPromise(editNote(draft)),
		onMutate: (draft) => changeDraft(draft, { saving: true, error: null }),
		onSuccess: async (note, draft) => {
			// An answer already on its way would take the note out again.
			await queryClient.cancelQueries({ queryKey: notesKey(userId) });
			showNote(queryClient, userId, note);
			dropDraft(draft);
			refetchNotes(queryClient, userId);
		},
		onError: (error, draft) =>
			changeDraft(draft, {
				saving: false,
				error: Predicate.isTagged(error, "NoteNotFound")
					? "This note was deleted. Copy the text to keep it."
					: Predicate.isTagged(error, "LinkNotFound")
						? "This link was deleted. Copy the text to keep it."
						: "Couldn’t save the note. Try again."
			})
	});

const removalKey = (userId: string) => ["links", userId, "remove-note"] as const;

/** Whether this tab has a delete, or its undo, on its way. */
export const isRemovingNote = (queryClient: QueryClient, userId: string) =>
	queryClient.isMutating({ mutationKey: removalKey(userId) }) > 0;

/** Deletes a note, or brings it back. */
export const removeNoteMutation = (queryClient: QueryClient, userId: string) => {
	const show = (note: Note, shown: boolean) =>
		(shown ? showNote : hideNote)(queryClient, userId, note);
	return mutationOptions({
		mutationKey: removalKey(userId),
		// In order: an undo never overtakes its delete.
		scope: { id: `remove-notes-${userId}` },
		mutationFn: ({ note, undo }: { readonly note: Note; readonly undo: boolean }) =>
			undo
				? runtime.runPromise(restoreNote(note)).then(() => undefined)
				: runtime.runPromise(removeNote(note)),
		onMutate: async ({ note, undo }) => {
			await queryClient.cancelQueries({ queryKey: notesKey(userId) });
			show(note, undo);
		},
		onError: (_error, { note, undo }) => show(note, !undo),
		onSettled: () => {
			// This one still counts. Refetch after the last, or the list would flicker between two.
			if (queryClient.isMutating({ mutationKey: removalKey(userId) }) <= 1) {
				refetchNotes(queryClient, userId);
			}
		}
	});
};
