import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Link as LinkData, LinkId, LinkView } from "@teka/domain";
import { Archive, Bookmark, Heart, LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { SavedItem, SavedItemList, SavedItemSkeleton } from "#components/ui/saved-item.tsx";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { groupByDay } from "#lib/dates.ts";
import { dateOf, readingTimeOf, rowDateOf, siteOf, statusLineOf, titleOf } from "./link-text.ts";
import { linkSearch, viewTitles } from "./link-view.ts";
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

// The list column of Home, Favorites or Archived: newest first by that list's own date, grouped by day
// (Today, Yesterday, Earlier), with "Load more" at the end (DESIGN.md, Responsive: paging). The open
// link's row is selected. Paper: "Home – list", "Home – list states", "Favorites" and "Archived".
export function LinkList({
	userId,
	view,
	openId,
	onFavorite,
	onArchive
}: {
	readonly userId: string;
	readonly view: LinkView;
	/** The link open in the reader, if any. */
	readonly openId: LinkId | undefined;
	readonly onFavorite: (link: LinkData, favorite: boolean) => void;
	readonly onArchive: (link: LinkData, archived: boolean) => void;
}) {
	const links = useInfiniteQuery(listLinksQuery(userId, view));
	const retry = useRefetchLink(userId);
	const all = links.data?.pages.flatMap((page) => page.links);
	const { icon: EmptyIcon, title, description } = empty[view];
	const now = new Date();
	const list = useRef<HTMLDivElement>(null);

	// `j` and `k` can move to a row outside the scrolled view: bring it in.
	useEffect(() => {
		list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
	}, [openId]);

	return (
		<>
			<header className="flex h-12 shrink-0 items-baseline gap-2 px-4 pt-3.5">
				<h1 className="text-sm font-semibold">{viewTitles[view]}</h1>
				{/* The total is known once every page is loaded. */}
				{all !== undefined && !links.hasNextPage && (
					<span className="text-xs text-content-tertiary">{all.length}</span>
				)}
			</header>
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
							Couldn’t load your links.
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
								{items.map((link) => (
									<SavedItem
										key={link.id}
										render={
											<Link
												to="/links/$linkId"
												params={{ linkId: link.id }}
												search={linkSearch(view)}
											/>
										}
										title={titleOf(link)}
										site={siteOf(link)}
										author={link.article?.author ?? null}
										excerpt={link.article?.excerpt ?? null}
										readingTime={readingTimeOf(link)}
										savedAt={rowDateOf(view, link, now)}
										favorite={link.favoritedAt !== null}
										favoriteMark={view !== "favorites"}
										archived={link.archivedAt !== null}
										original={link.url.href}
										onFavorite={() => onFavorite(link, link.favoritedAt === null)}
										onArchive={() => onArchive(link, link.archivedAt === null)}
										status={link.status}
										statusText={statusLineOf(link)}
										onRetry={() => retry.mutate(link.id)}
										retrying={retry.isPending && retry.variables === link.id}
									/>
								))}
							</SavedItemList>
						))}
						{links.hasNextPage && !links.isFetchNextPageError && (
							<div className="flex pt-2 pl-3">
								<Button
									variant="outline"
									size="sm"
									disabled={links.isFetchingNextPage}
									onClick={() => void links.fetchNextPage()}
								>
									{links.isFetchingNextPage && (
										<LoaderCircle data-icon="inline-start" className="animate-spin" />
									)}
									{links.isFetchingNextPage ? "Loading…" : "Load more"}
								</Button>
							</div>
						)}
						{links.isFetchNextPageError && (
							<div className="flex flex-col items-start gap-2 pt-4 pl-3">
								<p role="alert" className="text-sm text-danger">
									Couldn’t load more links.
								</p>
								<Button
									variant="outline"
									size="sm"
									disabled={links.isFetchingNextPage}
									onClick={() => void links.fetchNextPage()}
								>
									Try again
								</Button>
							</div>
						)}
					</>
				)}
			</div>
		</>
	);
}
