import { listLinksQuery } from "#features/links/api/list-links.ts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { Button } from "#components/ui/button.tsx";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "#components/ui/item.tsx";

// Home: the signed-in user's links, newest first. Saving is the top bar's popover. A plain list
// until stage 2 brings the list column (SavedItem rows grouped by date) and the reader.
export function Library({ userId }: { readonly userId: string }) {
	const links = useInfiniteQuery(listLinksQuery(userId));
	const count = links.data?.pages.reduce((n, page) => n + page.links.length, 0);

	return (
		<section className="flex w-full max-w-160 flex-col">
			<header className="flex h-12 shrink-0 items-baseline gap-2 px-4 pt-3.5">
				<h1 className="text-sm font-semibold">Home</h1>
				{count !== undefined && <span className="text-xs text-content-tertiary">{count}</span>}
			</header>
			<div className="flex flex-col gap-2 px-2 pb-4">
				{links.isPending ? (
					<p className="px-2 text-sm text-content-tertiary">Loading…</p>
				) : links.isError && !links.isFetchNextPageError ? (
					<div role="alert" className="flex items-center gap-3 px-2 text-sm text-danger">
						Couldn’t load your links.
						<Button variant="outline" size="sm" onClick={() => void links.refetch()}>
							Try again
						</Button>
					</div>
				) : links.data.pages[0]?.links.length === 0 ? (
					<Empty className="mt-12">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<Bookmark />
							</EmptyMedia>
							<EmptyTitle>No links yet</EmptyTitle>
							<EmptyDescription>Press Save link above to save your first link.</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<>
						<ItemGroup>
							{links.data.pages.flatMap((page) =>
								page.links.map((link) => (
									<Item
										key={link.id}
										role="listitem"
										size="sm"
										render={<a href={link.url.href} target="_blank" rel="noopener noreferrer" />}
									>
										<ItemContent>
											<ItemTitle>{link.title ?? link.url.href}</ItemTitle>
											<ItemDescription>{link.url.hostname}</ItemDescription>
										</ItemContent>
									</Item>
								))
							)}
						</ItemGroup>
						{links.isFetchNextPageError && (
							<p role="alert" className="px-2 text-sm text-danger">
								Couldn’t load more links.
							</p>
						)}
						{links.hasNextPage && (
							<Button
								variant="outline"
								size="sm"
								className="self-start"
								disabled={links.isFetchingNextPage}
								onClick={() => void links.fetchNextPage()}
							>
								{links.isFetchingNextPage ? "Loading…" : "Load more"}
							</Button>
						)}
					</>
				)}
			</div>
		</section>
	);
}
