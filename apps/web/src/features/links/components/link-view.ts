import { useRouterState } from "@tanstack/react-router";
import type { LinkView, NoteId } from "@teka/domain";

// Which list the page shows: Home, Favorites, Archived or Notes. A list's own page says so in its path,
// and an open link in `?in=` (ADR 10, ADR 11), so every link keeps one address.

/** A list of links, or the list of notes. */
export type PageView = LinkView | "notes";

export const viewPaths = {
	home: "/",
	favorites: "/favorites",
	archived: "/archived",
	notes: "/notes"
} as const satisfies Record<PageView, string>;

export const viewTitles = {
	home: "Home",
	favorites: "Favorites",
	archived: "Archived"
} as const satisfies Record<LinkView, string>;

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
		select: (state) => {
			const match = state.matches.at(-1);
			if (match?.fullPath === "/favorites") return "favorites";
			if (match?.fullPath === "/archived") return "archived";
			if (match?.fullPath === "/notes") return "notes";
			return (match?.search as LinkSearch | undefined)?.in ?? "home";
		}
	});
