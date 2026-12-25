import { createFileRoute, Outlet, useParams, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect } from "react";
import { LinkList } from "#features/links/components/link-list.tsx";
import { useLinkView } from "#features/links/components/link-view.ts";
import { useAdjacentLinks } from "#features/links/components/use-adjacent-links.ts";
import { useLinkActions } from "#features/links/components/use-link-actions.ts";
import { NoteList } from "#features/notes/components/note-list.tsx";
import { ignoreShortcut } from "#lib/keyboard.ts";

// Home, Favorites, Archived and Notes: the list column, and the reader of the open link (`/links/$linkId`) as a
// child route, so the list stays mounted, with its scroll and loaded pages, while links open and close. From lg up they sit
// side by side; below lg the list is hidden while a link is open (DESIGN.md, Responsive). Focus mode
// (`?focus=1`) hides the list too.
//
// Keys: `j` and `k` open the next and previous link (`j` opens the first when none is open).
// The reader adds `Esc`, `⇧F`, `f` and `e`; the shell's `SearchMenu` owns `/`.
export const Route = createFileRoute("/_authed/_library")({
	component: Library
});

function Library() {
	const { session } = Route.useRouteContext();
	const linkId = useParams({ from: "/_authed/_library/links/$linkId", shouldThrow: false })?.linkId;
	const { focus: focusParam, note } = useSearch({ strict: false });
	const focus = focusParam === 1;
	const view = useLinkView();
	const open = linkId !== undefined;
	const adjacent = useAdjacentLinks({ userId: session.user.id, view, linkId, note, focus });
	const { setFavorite, setArchived } = useLinkActions({
		userId: session.user.id,
		view,
		openId: linkId,
		leave: adjacent.leave
	});

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (ignoreShortcut(event) || event.shiftKey) return;
			if (event.key === "j") {
				event.preventDefault();
				void adjacent.goNext();
			} else if (event.key === "k") {
				event.preventDefault();
				adjacent.goPrevious();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [adjacent]);

	return (
		<div className="flex min-h-0 flex-1">
			{/* Keyed by user and list: another account, or another list, starts at the top. */}
			<div
				key={`${session.user.id} ${view}`}
				className={cn(
					"min-h-0 w-full flex-col overflow-y-auto lg:w-95 lg:shrink-0 lg:border-r lg:border-border-default",
					focus ? "hidden" : open ? "hidden lg:flex" : "flex"
				)}
			>
				{view === "notes" ? (
					<NoteList userId={session.user.id} openNote={note} />
				) : (
					<LinkList
						userId={session.user.id}
						view={view}
						openId={linkId}
						onFavorite={setFavorite}
						onArchive={(link, archived) => void setArchived(link, archived)}
					/>
				)}
			</div>
			<div className={cn("min-h-0 min-w-0 flex-1 flex-col", open ? "flex" : "hidden lg:flex")}>
				<Outlet />
			</div>
		</div>
	);
}
