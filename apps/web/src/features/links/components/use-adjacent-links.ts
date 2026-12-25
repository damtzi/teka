import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Link, LinkId, LinkView } from "@teka/domain";
import { useMemo } from "react";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { linkSearch, viewPaths } from "./link-view.ts";

// The links before and after the open one, in the pages of the list loaded so far, and how to
// open them. Previous and next keep focus mode on. At the last loaded link, `next` loads the next
// page and opens its first link. A link opened by its address that is not in the loaded pages has
// neither.
export function useAdjacentLinks({
	userId,
	view,
	linkId,
	focus
}: {
	readonly userId: string;
	readonly view: LinkView;
	/** `undefined` when no link is open: `next` opens the first one. */
	readonly linkId: LinkId | undefined;
	readonly focus: boolean;
}) {
	const links = useInfiniteQuery(listLinksQuery(userId, view));
	const navigate = useNavigate();
	const all = useMemo(() => links.data?.pages.flatMap((page) => page.links) ?? [], [links.data]);

	const index = linkId === undefined ? -1 : all.findIndex((link) => link.id === linkId);
	const previous = index > 0 ? all[index - 1] : undefined;
	const next = linkId === undefined ? all[0] : index >= 0 ? all[index + 1] : undefined;
	const loadsNext = index >= 0 && next === undefined && links.hasNextPage;

	const open = (link: Link) =>
		navigate({
			to: "/links/$linkId",
			params: { linkId: link.id },
			search: linkSearch(view, focus)
		});

	const loadNext = async () => {
		const result = await links.fetchNextPage();
		return result.isError ? undefined : result.data?.pages.at(-1)?.links[0];
	};

	return {
		hasPrevious: previous !== undefined,
		hasNext: next !== undefined || loadsNext,
		goPrevious: () => {
			if (previous) void open(previous);
		},
		goNext: async () => {
			if (next) return void open(next);
			if (!loadsNext || links.isFetchingNextPage) return;
			const first = await loadNext();
			if (first) void open(first);
		},
		/** Moves off the open link before it leaves the list: the next, else the previous, else the list. */
		leave: async () => {
			const target = next ?? (loadsNext ? await loadNext() : undefined) ?? previous;
			if (target) void open(target);
			else void navigate({ to: viewPaths[view] });
		}
	};
}
