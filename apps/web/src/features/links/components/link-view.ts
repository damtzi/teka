import { useRouterState } from "@tanstack/react-router";
import type { LinkView } from "@teka/domain";

// Which list the page shows: Home, Favorites or Archived. A list's own page says so in its path, and an
// open link in `?in=` (ADR 10), so every link keeps one address.

export const viewPaths = {
	home: "/",
	favorites: "/favorites",
	archived: "/archived"
} as const satisfies Record<LinkView, string>;

export const viewTitles = {
	home: "Home",
	favorites: "Favorites",
	archived: "Archived"
} as const satisfies Record<LinkView, string>;

export interface LinkSearch {
	/** Focus mode. */
	readonly focus?: 1;
	/** The list beside the link. Home when left out. */
	readonly in?: Exclude<LinkView, "home">;
}

/** The search params of a link opened from a list. */
export const linkSearch = (view: LinkView, focus = false): LinkSearch => ({
	...(view === "home" ? {} : { in: view }),
	...(focus ? { focus: 1 as const } : {})
});

export const useLinkView = (): LinkView =>
	useRouterState({
		select: (state) => {
			const match = state.matches.at(-1);
			if (match?.fullPath === "/favorites") return "favorites";
			if (match?.fullPath === "/archived") return "archived";
			return (match?.search as LinkSearch | undefined)?.in ?? "home";
		}
	});
