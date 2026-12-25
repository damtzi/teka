import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { NoteId } from "@teka/domain";
import { DateTime } from "effect";
import { NotebookPen } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { NoteItem, NoteItemSkeleton } from "#components/ui/note-item.tsx";
import { SavedItemList } from "#components/ui/saved-item.tsx";
import { addressOf, siteOf } from "#features/links/components/link-text.ts";
import { linkSearch } from "#features/links/components/link-view.ts";
import { LoadMore } from "#features/links/components/load-more.tsx";
import { listNotesQuery } from "#features/notes/api/list-notes.ts";
import { groupByDay, shortSavedAt } from "#lib/dates.ts";

// The Notes page's list column: every note, newest first, grouped by the day it was written. A row
// opens its link with the note highlighted (ADR 11). Paper: "Notes – list" and "Notes – list states".
export function NoteList({
	userId,
	openNote
}: {
	readonly userId: string;
	/** The note the address names, if any. */
	readonly openNote: NoteId | undefined;
}) {
	const list = useInfiniteQuery(listNotesQuery(userId, null));
	const notes = list.data?.pages.flatMap((page) => page.notes);
	const now = new Date();
	const rows = useRef<HTMLDivElement>(null);

	// `j` and `k` can move to a row outside the scrolled view: bring it in.
	useEffect(() => {
		rows.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
	}, [openNote]);

	return (
		<>
			<header className="flex h-12 shrink-0 items-baseline gap-2 px-4 pt-3.5">
				<h1 className="text-sm font-semibold">Notes</h1>
				{notes !== undefined && notes.length > 0 && !list.hasNextPage && (
					<span className="text-xs text-content-tertiary">{notes.length}</span>
				)}
			</header>
			<div ref={rows} className="flex flex-col gap-0.5 px-2 pb-4">
				{list.isPending ? (
					<div role="status" aria-label="Loading your notes">
						<NoteItemSkeleton />
						<NoteItemSkeleton secondLine="w-55" />
						<NoteItemSkeleton secondLine="w-30" />
					</div>
				) : notes === undefined ? (
					<div className="flex flex-col items-start gap-3 p-3">
						<p role="alert" className="text-sm text-danger">
							Couldn’t load your notes.
						</p>
						<Button variant="outline" size="sm" onClick={() => void list.refetch()}>
							Try again
						</Button>
					</div>
				) : notes.length === 0 ? (
					<Empty className="mt-12">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<NotebookPen />
							</EmptyMedia>
							<EmptyTitle>No notes yet</EmptyTitle>
							<EmptyDescription>Add a note to any link and it shows up here.</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<>
						{groupByDay(notes, (note) => DateTime.toDate(note.createdAt), now).map(
							({ day, items }) => (
								<SavedItemList key={day} label={day}>
									{items.map((note) => (
										<NoteItem
											key={note.id}
											render={
												<Link
													to="/links/$linkId"
													params={{ linkId: note.link.id }}
													search={linkSearch("notes", { note: note.id })}
												/>
											}
											note={note.text}
											linkTitle={note.link.title ?? addressOf(note.link)}
											site={siteOf(note.link)}
											date={shortSavedAt(DateTime.toDate(note.createdAt), now)}
										/>
									))}
								</SavedItemList>
							)
						)}
						<LoadMore list={list} failed="Couldn’t load more notes." />
					</>
				)}
			</div>
		</>
	);
}

// Beside the list from lg up, with no note open. Blank while there are none.
export function SelectNote({ userId }: { readonly userId: string }) {
	const list = useInfiniteQuery(listNotesQuery(userId, null));
	const empty = list.data?.pages.every((page) => page.notes.length === 0);
	return (
		<div className="flex flex-1 items-center justify-center p-6">
			{!empty && <p className="text-sm text-content-secondary">Select a note to open its link</p>}
		</div>
	);
}
