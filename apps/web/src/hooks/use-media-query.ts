import { useSyncExternalStore } from "react";

// Whether a CSS media query matches, such as "(min-width: 1024px)", kept up to date as the window
// resizes. Prefer `md:` and `lg:` classes; use this only where a different component renders or a
// control does something different (DESIGN.md, Responsive).
export function useMediaQuery(query: string): boolean {
	return useSyncExternalStore(
		(onChange) => {
			const list = window.matchMedia(query);
			list.addEventListener("change", onChange);
			return () => list.removeEventListener("change", onChange);
		},
		() => window.matchMedia(query).matches,
		() => false
	);
}

// Tailwind's `lg`: the list and the reader fit side by side.
export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");
