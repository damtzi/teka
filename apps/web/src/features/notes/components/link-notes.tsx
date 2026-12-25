import { useInfiniteQuery } from "@tanstack/react-query";
import { type LinkId, type NoteId, noteMaxLength } from "@teka/domain";
import { DateTime } from "effect";
import { Button } from "#components/ui/button.tsx";
import { NoteEditor } from "#components/ui/note-editor.tsx";
import { Note, NoteSkeleton } from "#components/ui/note.tsx";
import { LoadMore } from "#features/links/components/load-more.tsx";
import type { Draft } from "#features/notes/api/drafts.ts";
import { listNotesQuery } from "#features/notes/api/list-notes.ts";
import { longSavedAt } from "#lib/dates.ts";
import { useNoteActions } from "./use-note-actions.ts";

/** How many notes a link has, once they are all loaded. */
export function useNoteCount(userId: string, linkId: LinkId) {
	const { data, hasNextPage } = useInfiniteQuery(listNotesQuery(userId, linkId));
	const count = data?.pages.reduce((total, page) => total + page.notes.length, 0);
	return hasNextPage || count === 0 ? undefined : count;
}

// A link's notes, newest first, under the field for a new one. In the reader's details panel, and in its
// sheet below lg. Paper: "Notes – details panel states" and "Notes – details sheet states, phone".
export function LinkNotes({
	userId,
	linkId,
	highlighted
}: {
	readonly userId: string;
	readonly linkId: LinkId;
	/** The note the address names (`?note=`). */
	readonly highlighted: NoteId | undefined;
}) {
	const list = useInfiniteQuery(listNotesQuery(userId, linkId));
	const { drafts, startNew, startEdit, write, cancel, save, remove } = useNoteActions(
		userId,
		linkId
	);
	const notes = list.data?.pages.flatMap((page) => page.notes);
	const added = drafts.find((draft) => draft.note === null);
	const gone =
		highlighted !== undefined &&
		notes !== undefined &&
		!list.hasNextPage &&
		!notes.some((note) => note.id === highlighted);

	const editor = (label: string, draft: Draft, edit: boolean) => (
		<NoteEditor
			label={label}
			open
			text={draft.text}
			saving={draft.saving}
			autoFocus={edit}
			{...check(draft)}
			onTextChange={(text) => write(draft, text)}
			onSave={() => save(draft)}
			onCancel={() => cancel(draft)}
		/>
	);
	// Being edited here while another tab deleted it: the text stays.
	const orphans = drafts.filter(
		(draft) => draft.note !== null && !notes?.some((note) => note.id === draft.id)
	);

	return (
		<div className="flex flex-col gap-2.5">
			<NoteEditor
				label="New note"
				open={added !== undefined}
				text={added?.text ?? ""}
				saving={added?.saving ?? false}
				{...(added === undefined ? { canSave: false } : check(added))}
				onOpen={() => {
					if (added === undefined) startNew();
				}}
				onTextChange={(text) => {
					if (added !== undefined) write(added, text);
				}}
				onSave={() => {
					if (added !== undefined) save(added);
				}}
				onCancel={() => {
					if (added !== undefined) cancel(added);
				}}
			/>
			{gone && <p className="text-sm text-content-secondary">That note was deleted.</p>}
			{orphans.map((draft) => (
				<div key={draft.id}>{editor("Edit note", draft, false)}</div>
			))}
			{list.isPending ? (
				<div role="status" aria-label="Loading the notes">
					<NoteSkeleton />
				</div>
			) : notes === undefined ? (
				<div className="flex flex-col items-start gap-2">
					<p role="alert" className="text-sm text-danger">
						Couldn’t load the notes.
					</p>
					<Button
						variant="outline"
						size="sm"
						className="max-md:h-9"
						onClick={() => void list.refetch()}
					>
						Try again
					</Button>
				</div>
			) : (
				notes.length > 0 && (
					<div role="list" aria-label="Notes" className="flex flex-col gap-2.5">
						{notes.map((note) => {
							const draft = drafts.find((other) => other.note !== null && other.id === note.id);
							return draft === undefined ? (
								<Note
									key={note.id}
									text={note.text}
									date={longSavedAt(DateTime.toDate(note.createdAt), new Date())}
									edited={note.editedAt !== null}
									highlighted={note.id === highlighted}
									onEdit={() => startEdit(note)}
									onDelete={() => remove(note)}
								/>
							) : (
								<div key={note.id} role="listitem">
									{editor("Edit note", draft, true)}
								</div>
							);
						})}
					</div>
				)
			)}
			<LoadMore list={list} failed="Couldn’t load more notes." />
		</div>
	);
}

// The server checks the same (`NoteText`).
const check = ({ text, error }: Draft) => {
	const length = text.trim().length;
	const tooLong = length > noteMaxLength;

	return {
		canSave: length > 0 && !tooLong,
		error: tooLong
			? `${length.toLocaleString()} of ${noteMaxLength.toLocaleString()} characters.`
			: error
	};
};
