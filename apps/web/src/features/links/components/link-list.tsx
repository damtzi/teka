import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Link as LinkData, LinkId } from "@teka/domain";
import { Archive, Bookmark, Heart } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { SavedItem, SavedItemList, SavedItemSkeleton } from "#components/ui/saved-item.tsx";
import { groupOf } from "#features/groups/api/group-view.ts";
import { GroupHeader, MissingGroupHeader } from "#features/groups/components/group-header.tsx";
import { groupIcon, groupText } from "#features/groups/components/group-text.tsx";
import { isGroupGone, type LinkListView, listLinksQuery } from "#features/links/api/list-links.ts";
import { useReadingPreferences } from "#features/settings/api/reading-preferences.ts";
import { groupByDay } from "#lib/dates.ts";
import { dateOf, readingTimeOf, rowDateOf, siteOf, statusLineOf, titleOf } from "./link-text.ts";
import { linkSearch, viewTitles } from "./link-view.ts";
import { LoadMore } from "./load-more.tsx";
import { useRefetchLink } from "./use-refetch-link.ts";

const empty = {
	home: {
		icon: Bookmark,
		title: "No links yet",
		description: "Save your first link with Save link above."
	},
	favorites: {
		icon: Heart,
		title: "No favorites yet",
		description: "Press the heart on a link to keep it here."
	},
	archived: {
		icon: Archive,
		title: "Nothing archived",
		description: "Archive links you’re done with. They leave Home and rest here."
	}
} as const;

// The list column of Home, Favorites, Archived, a folder or a tag: newest first by that list's own date, grouped by day
// (Today, Yesterday, Earlier), with "Load more" at the end (DESIGN.md, Responsive: paging). The open
// link's row is selected. Paper: "Home – list", "Home – list states", "Favorites", "Archived"
// and "List – states" on the Folders and tags page.
export function LinkList({
	userId,
	view,
	openId,
	onFavorite,
	onArchive,
	onEditTitle,
	onDelete
}: {
	readonly userId: string;
	readonly view: LinkListView;
	/** The link open in the reader, if any. */
	readonly openId: LinkId | undefined;
	readonly onFavorite: (link: LinkData, favorite: boolean) => void;
	readonly onArchive: (link: LinkData, archived: boolean) => void;
	readonly onEditTitle: (link: LinkData) => void;
	/** Asks first. */
	readonly onDelete: (link: LinkData) => void;
}) {
	const links = useInfiniteQuery(listLinksQuery(userId, view));
	const retry = useRefetchLink(userId);
	const { openInReader } = useReadingPreferences(userId);
	const all = links.data?.pages.flatMap((page) => page.links);
	const group = groupOf(view);
	const kind = group?.kind ?? (view.startsWith("tag-") ? "tag" : "folder");
	const {
		icon: EmptyIcon,
		title,
		description
	} = view === "home" || view === "favorites" || view === "archived"
		? empty[view]
		: {
				icon: groupIcon[kind],
				title: groupText[kind].emptyTitle,
				description: groupText[kind].emptyDescription
			};
	const now = new Date();
	const list = useRef<HTMLDivElement>(null);

	// `j` and `k` can move to a row outside the scrolled view: bring it in.
	useEffect(() => {
		list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
	}, [openId]);

	// Deleted, also when its links are still loaded: they are elsewhere now.
	if (isGroupGone(links.error)) return <GroupGone kind={kind} />;

	return (
		<>
			{group ? (
				<GroupHeader userId={userId} group={group} openId={openId} />
			) : (
				<header className="flex h-12 shrink-0 items-baseline gap-2 px-4 pt-3.5">
					<h1 className="text-sm font-semibold">{viewTitles[view as keyof typeof viewTitles]}</h1>
					{/* The total is known once every page is loaded. */}
					{all !== undefined && !links.hasNextPage && (
						<span className="text-xs text-content-tertiary">{all.length}</span>
					)}
				</header>
			)}
			{/* A refetch that fails keeps the rows: they are the last known state, and the next one catches up. */}
			<div ref={list} className="flex flex-col gap-0.5 px-2 pb-4">
				{links.isPending ? (
					<div role="status" aria-label="Loading your links">
						<SavedItemSkeleton />
						<SavedItemSkeleton titleWidth="w-45" />
						<SavedItemSkeleton titleWidth="w-62.5" />
					</div>
				) : all === undefined ? (
					<div className="flex flex-col items-start gap-3 p-3">
						<p role="alert" className="text-sm text-danger">
							{group ? `Couldn’t load this ${group.kind}.` : "Couldn’t load your links."}
						</p>
						<Button variant="outline" size="sm" onClick={() => void links.refetch()}>
							Try again
						</Button>
					</div>
				) : all?.length === 0 ? (
					<Empty className="mt-12">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<EmptyIcon />
							</EmptyMedia>
							<EmptyTitle>{title}</EmptyTitle>
							<EmptyDescription>{description}</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<>
						{groupByDay(all ?? [], (link) => dateOf(view, link), now).map(({ day, items }) => (
							<SavedItemList key={day} label={day}>
								{items.map((link) => {
									const reader = (
										<Link
											to="/links/$linkId"
											params={{ linkId: link.id }}
											search={linkSearch(view)}
										/>
									);
									return (
										<SavedItem
											key={link.id}
											render={
												openInReader ? (
													reader
												) : (
													<a
														href={link.url.href}
														target="_blank"
														rel="noopener noreferrer"
														// The router marks its own links; this one isn't.
														aria-current={link.id === openId ? "page" : undefined}
													/>
												)
											}
											reader={openInReader ? undefined : reader}
											title={titleOf(link)}
											site={siteOf(link)}
											author={link.article?.author ?? null}
											excerpt={link.article?.excerpt ?? null}
											readingTime={readingTimeOf(link)}
											savedAt={rowDateOf(view, link, now)}
											favorite={link.favoritedAt !== null}
											favoriteMark={view !== "favorites"}
											archived={link.archivedAt !== null}
											archivedMark={view !== "archived"}
											notes={link.noteCount}
											original={link.url.href}
											onFavorite={() => onFavorite(link, link.favoritedAt === null)}
											onArchive={() => onArchive(link, link.archivedAt === null)}
											onEditTitle={() => onEditTitle(link)}
											onDelete={() => onDelete(link)}
											status={link.status}
											statusText={statusLineOf(link)}
											onRetry={() => retry.mutate(link.id)}
											retrying={retry.isPending && retry.variables === link.id}
										/>
									);
								})}
							</SavedItemList>
						))}
						<LoadMore list={links} failed="Couldn’t load more links." />
					</>
				)}
			</div>
		</>
	);
}

// A folder or tag that was deleted, or an address that never was one.
function GroupGone({ kind }: { readonly kind: "folder" | "tag" }) {
	const Icon = groupIcon[kind];
	const { goneTitle, goneDescription } = groupText[kind];
	return (
		<>
			<MissingGroupHeader kind={kind} />
			<Empty className="mt-12 flex-none">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<Icon />
					</EmptyMedia>
					<EmptyTitle>{goneTitle}</EmptyTitle>
					<EmptyDescription>{goneDescription}</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button
						variant="outline"
						size="sm"
						nativeButton={false}
						render={<Link to="/" />}
						className="max-md:h-9"
					>
						Back to Home
					</Button>
				</EmptyContent>
			</Empty>
		</>
	);
}
