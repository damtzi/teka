import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Link, LinkId, Note, NoteId } from "@teka/domain";
import { useMemo } from "react";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { listNotesQuery } from "#features/notes/api/list-notes.ts";
import { linkSearch, type PageView, viewLink } from "./link-view.ts";

// A row of the list: a link, or on the Notes page a note of a link.
interface Entry {
	readonly linkId: LinkId;
	readonly note?: NoteId;
}
const ofLink = (link: Link): Entry => ({ linkId: link.id });
const ofNote = (note: Note): Entry => ({ linkId: note.link.id, note: note.id });

// The rows before and after the open one, in the pages of the list loaded so far, and how to
// open them. Previous and next keep focus mode on. At the last loaded row, `next` loads the next
// page and opens its first row. A link opened by its address that is not in the loaded pages has
// neither. In Notes they go from note to note, also when the next one is on the same link.
export function useAdjacentLinks({
	userId,
	view,
	linkId,
	note,
	focus
}: {
	readonly userId: string;
	readonly view: PageView;
	/** `undefined` when no link is open: `next` opens the first one. */
	readonly linkId: LinkId | undefined;
	/** The highlighted note, if any. */
	readonly note: NoteId | undefined;
	readonly focus: boolean;
}) {
	const inNotes = view === "notes";
	const links = useInfiniteQuery({
		...listLinksQuery(userId, inNotes ? "home" : view),
		enabled: !inNotes
	});
	const notes = useInfiniteQuery({ ...listNotesQuery(userId, null), enabled: inNotes });
	const list = inNotes ? notes : links;
	const navigate = useNavigate();
	const all = useMemo(
		() =>
			inNotes
				? (notes.data?.pages.flatMap((page) => page.notes.map(ofNote)) ?? [])
				: (links.data?.pages.flatMap((page) => page.links.map(ofLink)) ?? []),
		[inNotes, notes.data, links.data]
	);

	// A note that isn't in the list, such as a deleted one, falls back to its link's first note.
	const noteIndex = note === undefined ? -1 : all.findIndex((entry) => entry.note === note);
	const index = noteIndex >= 0 ? noteIndex : all.findIndex((entry) => entry.linkId === linkId);
	const previous = index > 0 ? all[index - 1] : undefined;
	const next = linkId === undefined ? all[0] : index >= 0 ? all[index + 1] : undefined;
	const loadsNext = index >= 0 && next === undefined && list.hasNextPage;

	const open = (entry: Entry) =>
		navigate({
			to: "/links/$linkId",
			params: { linkId: entry.linkId },
			search: linkSearch(view, { focus, note: entry.note })
		});

	const loadNext = async (): Promise<ReadonlyArray<Entry>> => {
		if (inNotes) {
			const result = await notes.fetchNextPage();
			return (result.isError ? undefined : result.data?.pages.at(-1)?.notes)?.map(ofNote) ?? [];
		}
		const result = await links.fetchNextPage();
		return (result.isError ? undefined : result.data?.pages.at(-1)?.links)?.map(ofLink) ?? [];
	};
	// In Notes, a link's other notes leave the list with it.
	const isOther = (entry: Entry) => entry.linkId !== linkId;

	return {
		hasPrevious: previous !== undefined,
		hasNext: next !== undefined || loadsNext,
		goPrevious: () => {
			if (previous) void open(previous);
		},
		goNext: async () => {
			if (next) return void open(next);
			if (!loadsNext || list.isFetchingNextPage) return;
			const [first] = await loadNext();
			if (first) void open(first);
		},
		/** Moves off the open link before it leaves the list: the next, else the previous, else the list. */
		leave: async () => {
			const after = index >= 0 ? all.slice(index + 1).find(isOther) : undefined;
			const target =
				after ??
				(index >= 0 && list.hasNextPage ? (await loadNext()).find(isOther) : undefined) ??
				all.slice(0, Math.max(index, 0)).findLast(isOther);
			await (target ? open(target) : navigate(viewLink(view)));
		}
	};
}
