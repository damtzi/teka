import { createFileRoute, Outlet, useParams, useSearch } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect } from "react";
import { HomeList } from "#features/links/components/home-list.tsx";
import { useAdjacentLinks } from "#features/links/components/use-adjacent-links.ts";
import { ignoreShortcut } from "#lib/keyboard.ts";

// Home: the list column, and the reader of the open link (`/links/$linkId`) as a child route, so the
// list stays mounted, with its scroll and loaded pages, while links open and close. From lg up they sit
// side by side; below lg the list is hidden while a link is open (DESIGN.md, Responsive). Focus mode
// (`?focus=1`) hides the list too.
//
// Keys: `j` and `k` open the next and previous link (`j` opens the first when none is open).
// The reader adds `Esc` and `⇧F`; the shell's `SearchMenu` owns `/`.
export const Route = createFileRoute("/_authed/_home")({
	component: Home
});

function Home() {
	const { session } = Route.useRouteContext();
	const linkId = useParams({ from: "/_authed/_home/links/$linkId", shouldThrow: false })?.linkId;
	const focus = useSearch({ strict: false }).focus === 1;
	const open = linkId !== undefined;
	const adjacent = useAdjacentLinks({ userId: session.user.id, linkId, focus });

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
			<div
				className={cn(
					"min-h-0 w-full flex-col overflow-y-auto lg:w-95 lg:shrink-0 lg:border-r lg:border-border-default",
					focus ? "hidden" : open ? "hidden lg:flex" : "flex"
				)}
			>
				{/* Keyed by user, so another account starts with its own list. */}
				<HomeList key={session.user.id} userId={session.user.id} openId={linkId} />
			</div>
			<div className={cn("min-h-0 min-w-0 flex-1 flex-col", open ? "flex" : "hidden lg:flex")}>
				<Outlet />
			</div>
		</div>
	);
}
