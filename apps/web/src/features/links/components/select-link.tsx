import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { useLinkView } from "./link-view.ts";

// Beside a list from lg up, with no link open; below lg the list takes the whole panel. Blank while the
// list is empty or missing: there is nothing to select. Paper: "Home – list, desktop".
export function SelectLink() {
	const { session } = useRouteContext({ from: "/_authed" });
	const view = useLinkView();
	// `/notes` has its own (`SelectNote`).
	const links = useInfiniteQuery(listLinksQuery(session.user.id, view === "notes" ? "home" : view));
	const empty = links.isError || links.data?.pages.every((page) => page.links.length === 0);
	return (
		<div className="flex flex-1 items-center justify-center p-6">
			{!empty && <p className="text-sm text-content-secondary">Select a link to read it</p>}
		</div>
	);
}
