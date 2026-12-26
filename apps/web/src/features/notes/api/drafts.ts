import type { LinkId, Note, NoteId } from "@teka/domain";

// What the user is writing: new notes and edits that the server doesn't have yet. Kept outside React,
// so moving to another link or closing the sheet loses nothing. A draft goes away when it is saved or
// cancelled. In memory only: a reload loses it.

export interface Draft {
	/** The note's id. A new note keeps it across retries, so it is saved once (ADR 11). */
	readonly id: NoteId;
	readonly linkId: LinkId;
	/** The note being edited, or `null` for a new one. */
	readonly note: Note | null;
	readonly text: string;
	readonly saving: boolean;
	readonly error: string | null;
}

const none: ReadonlyArray<Draft> = [];
const drafts = new Map<LinkId, ReadonlyArray<Draft>>();
const listeners = new Map<LinkId, Set<() => void>>();

const set = (linkId: LinkId, next: ReadonlyArray<Draft>) => {
	if (next.length === 0) drafts.delete(linkId);
	else drafts.set(linkId, next);
	for (const listener of listeners.get(linkId) ?? []) listener();
};

export const draftsOf = (linkId: LinkId) => drafts.get(linkId) ?? none;

export const putDraft = (draft: Draft) =>
	set(draft.linkId, [...draftsOf(draft.linkId).filter((other) => other.id !== draft.id), draft]);

/** Changes a draft, unless it was cancelled meanwhile. */
export const changeDraft = (
	{ id, linkId }: Pick<Draft, "id" | "linkId">,
	changes: Partial<Pick<Draft, "text" | "saving" | "error">>
) =>
	set(
		linkId,
		draftsOf(linkId).map((draft) => (draft.id === id ? { ...draft, ...changes } : draft))
	);

export const dropDraft = ({ id, linkId }: Pick<Draft, "id" | "linkId">) =>
	set(
		linkId,
		draftsOf(linkId).filter((draft) => draft.id !== id)
	);

/** Forgets every draft: the account is gone. */
export const clearDrafts = () => {
	for (const linkId of drafts.keys()) set(linkId, none);
};

/** Whether the link's drafts are on screen, so an error under the field is seen. */
export const draftsShown = (linkId: LinkId) => (listeners.get(linkId)?.size ?? 0) > 0;

export const subscribeToDrafts = (linkId: LinkId, listener: () => void) => {
	const all = listeners.get(linkId) ?? new Set();
	listeners.set(linkId, all.add(listener));
	return () => void all.delete(listener);
};
