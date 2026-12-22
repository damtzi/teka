import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Link, LinkId } from "@teka/domain";
import { useMemo } from "react";
import { listLinksQuery } from "#features/links/api/list-links.ts";

// The links before and after the open one, in the pages of Home's list loaded so far, and how to
// open them. Previous and next keep focus mode on. At the last loaded link, `next` loads the next
// page and opens its first link. A link opened by its address that is not in the loaded pages has
// neither.
export function useAdjacentLinks({
	userId,
	linkId,
	focus
}: {
	readonly userId: string;
	/** `undefined` when no link is open: `next` opens the first one. */
	readonly linkId: LinkId | undefined;
	readonly focus: boolean;
}) {
	const links = useInfiniteQuery(listLinksQuery(userId));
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
			search: focus ? { focus: 1 } : {}
		});

	return {
		hasPrevious: previous !== undefined,
		hasNext: next !== undefined || loadsNext,
		goPrevious: () => {
			if (previous) void open(previous);
		},
		goNext: async () => {
			if (next) return void open(next);
			if (!loadsNext || links.isFetchingNextPage) return;
			const result = await links.fetchNextPage();
			const first = result.data?.pages.at(-1)?.links[0];
			if (first) void open(first);
		}
	};
}
