import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { Link, type LinkChanges, type LinkId, type LinksPage, type TagId } from "@teka/domain";
import { DateTime } from "effect";
import { groupOf } from "#features/groups/api/group-view.ts";
import { fromList, getLinkKey } from "./get-link.ts";
import { linkListsKey, type LinkListView } from "./list-links.ts";

// Putting a changed link where it belongs in the cached lists. One function serves the optimistic
// change, its rollback and the server's answer: each just places a version of the link.

/** The date a list sorts a link by, or `null` when the link is not in that list (ADR 7). */
export const dateIn = (view: LinkListView, link: Link): DateTime.Utc | null => {
	switch (view) {
		case "home":
			return link.archivedAt === null ? link.savedAt : null;
		case "favorites":
			return link.favoritedAt;
		case "archived":
			return link.archivedAt;
	}
	// A folder or tag, with its archived links (ADR 12).
	const group = groupOf(view);
	const belongs =
		group?.kind === "folder"
			? link.folderId === group.id
			: group !== undefined && link.tagIds.includes(group.id);
	return belongs ? link.savedAt : null;
};

/** A tag to put on a link: one the user has, or a new one with an id of its own until it is saved. */
export interface TagOn {
	readonly id: TagId;
	readonly name: string;
}

/** A change to a link: to its fields, or a tag put on or taken off. */
export type LinkEdit = LinkChanges | { readonly tag: TagOn } | { readonly untag: TagId };

/** The link after a change. `now` stands in until the server answers with its own time. */
export const withChanges = (link: Link, changes: LinkEdit, now: DateTime.Utc) => {
	if ("tag" in changes) {
		const { id } = changes.tag;
		return link.tagIds.includes(id) ? link : new Link({ ...link, tagIds: [...link.tagIds, id] });
	}
	if ("untag" in changes) {
		return new Link({ ...link, tagIds: link.tagIds.filter((id) => id !== changes.untag) });
	}
	const date = (current: DateTime.Utc | null, on: boolean | undefined) =>
		on === undefined ? current : on ? (current ?? now) : null;
	return new Link({
		...link,
		favoritedAt: date(link.favoritedAt, changes.favorited),
		archivedAt: date(link.archivedAt, changes.archived),
		folderId: changes.folderId === undefined ? link.folderId : changes.folderId,
		title: changes.title === undefined ? link.title : changes.title
	});
};

type Pages = InfiniteData<LinksPage>;

// The server's order: newest first, then the highest id.
const comesBefore = (view: LinkListView, a: Link, b: Link) => {
	const [first, second] = [dateIn(view, a), dateIn(view, b)];
	if (first === null || second === null) return false;
	const difference = DateTime.toEpochMillis(first) - DateTime.toEpochMillis(second);
	return difference === 0 ? a.id > b.id : difference > 0;
};

/**
 * A list with this version of the link: removed if it doesn't belong, else at its place in the order.
 * A link older than everything loaded is left out while there are more pages: it comes with them.
 */
export const placeLink = (data: Pages, view: LinkListView, link: Link): Pages => {
	const pages = data.pages.map((page) => ({
		...page,
		links: page.links.filter((other) => other.id !== link.id)
	}));
	if (dateIn(view, link) === null) return { ...data, pages };

	const at = pages.findIndex((page) => page.links.some((other) => comesBefore(view, link, other)));
	const target = at === -1 && pages.at(-1)?.nextCursor === null ? pages.length - 1 : at;
	return {
		...data,
		pages: pages.map((page, index) => {
			if (index !== target) return page;
			const before = page.links.findIndex((other) => comesBefore(view, link, other));
			const position = before === -1 ? page.links.length : before;
			return { ...page, links: page.links.toSpliced(position, 0, link) };
		})
	};
};

/** Places the link in every loaded list, and updates it where it is open. */
export const applyLink = (queryClient: QueryClient, userId: string, link: Link) => {
	for (const { queryKey } of queryClient
		.getQueryCache()
		.findAll({ queryKey: linkListsKey(userId) })) {
		// `[…linkListsKey, view]`: see `listLinksQuery`.
		const view = queryKey.at(-1) as LinkListView;
		queryClient.setQueryData<Pages>(queryKey, (data) => data && placeLink(data, view, link));
	}
	queryClient.setQueryData<Link>(getLinkKey(userId, link.id), (current) => current && link);
};

/**
 * The freshest cached version of a link, from the reader or a loaded list. The freshest, because a copy
 * nothing shows may be from before a change made in another tab.
 */
export const cachedLink = (queryClient: QueryClient, userId: string, id: LinkId) => {
	const open = queryClient.getQueryState<Link>(getLinkKey(userId, id));
	const listed = fromList(queryClient, userId, id);
	if (open?.data === undefined) return listed?.link;
	return listed && listed.updatedAt > open.dataUpdatedAt ? listed.link : open.data;
};
