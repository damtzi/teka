import { linkOptions, useRouterState } from "@tanstack/react-router";
import type { NoteId } from "@teka/domain";
import { groupOf, isGroupView } from "#features/groups/api/group-view.ts";
import type { LinkListView } from "#features/links/api/list-links.ts";

// Which list the page shows: Home, Favorites, Archived, Notes, a folder or a tag. A list's own page says so in its path,
// and an open link in `?in=` (ADR 10, 11 and 12), so every link keeps one address.

/** A list of links, or the list of notes. */
export type PageView = LinkListView | "notes";

/** Where a list lives, for a `<Link>` or `navigate`. */
export const viewLink = (view: PageView) => {
	const group = groupOf(view);
	if (group?.kind === "folder") {
		return linkOptions({ to: "/folders/$folderId", params: { folderId: group.id } });
	}
	if (group?.kind === "tag")
		return linkOptions({ to: "/tags/$tagId", params: { tagId: group.id } });
	switch (view) {
		case "favorites":
			return linkOptions({ to: "/favorites" });
		case "archived":
			return linkOptions({ to: "/archived" });
		case "notes":
			return linkOptions({ to: "/notes" });
		default:
			return linkOptions({ to: "/" });
	}
};

/** The list an address names in `?in=`. Anything else is Home. */
export const viewOf = (value: unknown): PageView => {
	if (value === "favorites" || value === "archived" || value === "notes") return value;
	if (isGroupView(value) && groupOf(value) !== undefined) return value;
	return "home";
};

export const viewTitles = {
	home: "Home",
	favorites: "Favorites",
	archived: "Archived"
} as const;

export interface LinkSearch {
	/** Focus mode. */
	readonly focus?: 1;
	/** The list beside the link. Home when left out. */
	readonly in?: Exclude<PageView, "home">;
	/** The note to highlight. */
	readonly note?: NoteId;
}

/** The search params of a link opened from a list. */
export const linkSearch = (
	view: PageView,
	{ focus = false, note }: { readonly focus?: boolean; readonly note?: NoteId | undefined } = {}
): LinkSearch => ({
	...(view === "home" ? {} : { in: view }),
	...(focus ? { focus: 1 as const } : {}),
	...(note === undefined ? {} : { note })
});

export const useLinkView = (): PageView =>
	useRouterState({
		select: (state): PageView => {
			const match = state.matches.at(-1);
			if (match?.fullPath === "/favorites") return "favorites";
			if (match?.fullPath === "/archived") return "archived";
			if (match?.fullPath === "/notes") return "notes";
			const params = match?.params as { folderId?: string; tagId?: string } | undefined;
			if (match?.fullPath === "/folders/$folderId") return `folder-${params?.folderId ?? ""}`;
			if (match?.fullPath === "/tags/$tagId") return `tag-${params?.tagId ?? ""}`;
			return (match?.search as LinkSearch | undefined)?.in ?? "home";
		}
	});
