import { cn } from "cn";
import type { ReactElement } from "react";
import { Item } from "#components/ui/item.tsx";
import { SiteInitial } from "#components/ui/saved-item.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";

// A note in the Notes page's list, built on <Item> rendered as the router's <Link>: up to three lines of the
// note, then the link it belongs to and when it was written. The one that is open is the one the router
// marks `aria-current="page"`, and shows a fill. Paper: NoteItem.
function NoteItem({
	render,
	note,
	linkTitle,
	site,
	date
}: {
	/** The row's link, such as <Link to="/links/$linkId" params={{ linkId }} search={…} />. */
	readonly render: ReactElement;
	/** Three lines at most. */
	readonly note: string;
	readonly linkTitle: string;
	/** Hostname without `www.`, for the initial. */
	readonly site: string;
	/** Short and relative: "2h ago", "Yesterday", "Nov 28". */
	readonly date: string;
}) {
	return (
		<div role="listitem" className="flex flex-col">
			<Item
				render={render}
				className="flex-col flex-nowrap items-stretch gap-2 p-3 aria-[current=page]:bg-fill-subtle"
			>
				<span className="line-clamp-3 text-sm wrap-anywhere text-content-primary">{note}</span>
				<span className="flex min-w-0 items-center gap-1.5 text-xs text-content-tertiary">
					<SiteInitial site={site} />
					<span className="truncate font-medium text-content-secondary">{linkTitle}</span>
					<span aria-hidden>·</span>
					<span className="shrink-0">{date}</span>
				</span>
			</Item>
		</div>
	);
}

// A row's shape while the list loads.
function NoteItemSkeleton({ secondLine = "w-45" }: { readonly secondLine?: string }) {
	return (
		<div aria-hidden className="flex flex-col gap-2 p-3">
			<Skeleton className="h-4 w-75" />
			<Skeleton className={cn("h-4", secondLine)} />
			<Skeleton className="h-3 w-35" />
		</div>
	);
}

export { NoteItem, NoteItemSkeleton };
