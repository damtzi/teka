import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";
import { Item } from "#components/ui/item.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";

// A saved link in Home's list column, built on <Item> rendered as the router's <Link>: a source line
// with the site's initial, the title and the saved date. The link that is open in the reader is the
// one the router marks `aria-current="page"`, and shows a fill. Paper: SavedItem (excerpt, author,
// reading time, favorite and notes come with plan stages 3 to 5).
function SavedItem({
	render,
	title,
	site,
	savedAt,
	className
}: {
	/** The row's link, such as <Link to="/links/$linkId" params={{ linkId }} />. */
	readonly render: ReactElement;
	readonly title: string;
	/** Hostname without `www.`. */
	readonly site: string;
	/** Short and relative: "2h ago", "Yesterday", "Dec 12". */
	readonly savedAt: string;
	readonly className?: string;
}) {
	return (
		<Item
			role="listitem"
			render={render}
			className={cn(
				"flex-col flex-nowrap items-stretch gap-1.5 p-3 aria-[current=page]:bg-fill-subtle",
				className
			)}
		>
			<span className="flex min-w-0 items-center gap-1.5 text-xs text-content-secondary">
				<SiteInitial site={site} />
				<span className="truncate">{site}</span>
			</span>
			<span className="text-sm font-semibold wrap-anywhere text-content-primary">{title}</span>
			<span className="text-xs text-content-tertiary">{savedAt}</span>
		</Item>
	);
}

// The square with the site's first letter, until sites have icons.
function SiteInitial({ site, className }: { readonly site: string; readonly className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex size-4 shrink-0 items-center justify-center rounded-sm bg-fill-subtle text-[9px]/2.5 font-semibold text-content-secondary",
				className
			)}
		>
			{site.slice(0, 1).toUpperCase()}
		</span>
	);
}

// A group of rows under a small label, such as "Today".
function SavedItemList({
	label,
	children
}: {
	readonly label: string;
	readonly children: ReactNode;
}) {
	return (
		<section aria-label={label} className="flex flex-col gap-0.5">
			<h2 className="px-3 pt-3 pb-1 text-xs font-medium text-content-tertiary">{label}</h2>
			<div role="list" className="flex flex-col gap-0.5">
				{children}
			</div>
		</section>
	);
}

// A row's shape while the list loads.
function SavedItemSkeleton({ titleWidth = "w-55" }: { readonly titleWidth?: string }) {
	return (
		<div aria-hidden className="flex flex-col gap-2 p-3">
			<Skeleton className="h-3 w-30" />
			<Skeleton className={cn("h-4", titleWidth)} />
			<Skeleton className="h-3 w-14" />
		</div>
	);
}

export { SavedItem, SavedItemList, SavedItemSkeleton, SiteInitial };
