import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { type ComponentProps, useEffect } from "react";
import { isGroupView } from "#features/groups/api/group-view.ts";
import { isGroupGone, listLinksQuery } from "#features/links/api/list-links.ts";
import { LinkList } from "#features/links/components/link-list.tsx";
import { LinkEditingProvider, useLinkEditing } from "#features/links/components/link-editing.tsx";
import { linkSearch, useLinkView } from "#features/links/components/link-view.ts";
import { useAdjacentLinks } from "#features/links/components/use-adjacent-links.ts";
import { useLinkActions } from "#features/links/components/use-link-actions.ts";
import { NoteList } from "#features/notes/components/note-list.tsx";
import { isShortcut } from "#lib/shortcuts.ts";

// Home, Favorites, Archived, Notes, and each folder and tag: the list column, and the reader of the open link (`/links/$linkId`) as a
// child route, so the list stays mounted, with its scroll and loaded pages, while links open and close. From lg up they sit
// side by side; below lg the list is hidden while a link is open (DESIGN.md, Responsive). Focus mode
// (`?focus=1`) hides the list too.
//
// Keys: `j` and `k` open the next and previous link (`j` opens the first when none is open).
// The reader adds `Esc`, `⇧F`, `f`, `e` and `r`; the shell's `SearchMenu` owns `/`.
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

	// The folder or tag beside an open link was deleted, here or in another tab: Home takes its place, and
	// the link stays open.
	const navigate = useNavigate();
	const inGroup = isGroupView(view);
	const { error } = useInfiniteQuery({
		...listLinksQuery(session.user.id, inGroup ? view : "home"),
		enabled: inGroup
	});
	const groupGone = inGroup && isGroupGone(error);
	useEffect(() => {
		if (!groupGone || linkId === undefined) return;
		void navigate({
			to: "/links/$linkId",
			params: { linkId },
			search: linkSearch("home", { focus, note }),
			replace: true
		});
	}, [groupGone, linkId, focus, note, navigate]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (isShortcut(event, "next")) {
				event.preventDefault();
				void adjacent.goNext();
			} else if (isShortcut(event, "previous")) {
				event.preventDefault();
				adjacent.goPrevious();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [adjacent]);

	return (
		<LinkEditingProvider
			userId={session.user.id}
			view={view}
			openId={linkId}
			leave={adjacent.leave}
		>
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
						<Links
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
		</LinkEditingProvider>
	);
}

// The list, with the title and the dialog that its rows share with the reader.
function Links(props: Omit<ComponentProps<typeof LinkList>, "onEditTitle" | "onDelete">) {
	const { editTitle, askToDelete } = useLinkEditing();
	return <LinkList {...props} onEditTitle={editTitle} onDelete={askToDelete} />;
}
