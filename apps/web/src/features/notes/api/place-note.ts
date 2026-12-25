import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Note, NotesPage } from "@teka/domain";
import { DateTime } from "effect";
import { listNotesQuery } from "./list-notes.ts";

// Putting a note where it belongs in the cached lists, or taking it out: the link's notes and the
// Notes page. The same idea as `place-link.ts`.

type Pages = InfiniteData<NotesPage>;

// The server's order: newest first, then the highest id.
const comesBefore = (a: Note, b: Note) => {
	const difference = DateTime.toEpochMillis(a.createdAt) - DateTime.toEpochMillis(b.createdAt);
	return difference === 0 ? a.id > b.id : difference > 0;
};

const without = (data: Pages, note: Note): Pages => ({
	...data,
	pages: data.pages.map((page) => ({
		...page,
		notes: page.notes.filter((other) => other.id !== note.id)
	}))
});

/** A note older than everything loaded is left out while there are more pages: it comes with them. */
export const placeNote = (data: Pages, note: Note): Pages => {
	const { pages, ...rest } = without(data, note);
	const at = pages.findIndex((page) => page.notes.some((other) => comesBefore(note, other)));
	const target = at === -1 && pages.at(-1)?.nextCursor === null ? pages.length - 1 : at;
	return {
		...rest,
		pages: pages.map((page, index) => {
			if (index !== target) return page;
			const before = page.notes.findIndex((other) => comesBefore(note, other));
			const position = before === -1 ? page.notes.length : before;
			return { ...page, notes: page.notes.toSpliced(position, 0, note) };
		})
	};
};

const update = (
	queryClient: QueryClient,
	userId: string,
	note: Note,
	change: (data: Pages, note: Note) => Pages
) => {
	for (const linkId of [note.link.id, null]) {
		queryClient.setQueryData(
			listNotesQuery(userId, linkId).queryKey,
			(data) => data && change(data, note)
		);
	}
};

export const showNote = (queryClient: QueryClient, userId: string, note: Note) =>
	update(queryClient, userId, note, placeNote);
export const hideNote = (queryClient: QueryClient, userId: string, note: Note) =>
	update(queryClient, userId, note, without);
