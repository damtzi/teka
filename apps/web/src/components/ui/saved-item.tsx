import { cn } from "cn";
import { CircleAlert, LoaderCircle, RefreshCw } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { Item } from "#components/ui/item.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";

// A saved link in Home's list column, built on <Item> rendered as the router's <Link>: a source line
// with the site's initial and the author, the title, a two-line excerpt and a meta line with the
// reading time and the saved date. The link that is open in the reader is the one the router marks
// `aria-current="page"`, and shows a fill. Paper: SavedItem (favorite and notes come with plan
// stages 4 and 5).
//
// `status` (plan stage 3a): until the article is fetched, the meta line says so instead of the
// excerpt and reading time. Failed and blocked rows show Retry, as a sibling of the link (a button
// can't sit inside an <a>).
function SavedItem({
	render,
	title,
	site,
	author,
	excerpt,
	readingTime,
	savedAt,
	status = "ready",
	statusText,
	onRetry,
	retrying = false,
	className
}: {
	/** The row's link, such as <Link to="/links/$linkId" params={{ linkId }} />. */
	readonly render: ReactElement;
	readonly title: string;
	/** Hostname without `www.`. */
	readonly site: string;
	readonly author?: string | null;
	/** Two lines at most. */
	readonly excerpt?: string | null;
	/** "32 min". */
	readonly readingTime?: string | null;
	/** Short and relative: "2h ago", "Yesterday", "Dec 12". */
	readonly savedAt: string;
	readonly status?: "ready" | "pending" | "failed" | "blocked" | "too_large";
	/** What the meta line says when not ready, such as "Fetching article…". */
	readonly statusText?: string | null;
	/** Failed and blocked rows show Retry when this is set. */
	readonly onRetry?: () => void;
	readonly retrying?: boolean;
	readonly className?: string;
}) {
	const ready = status === "ready";
	const problem = status === "failed" || status === "blocked";
	return (
		<div role="listitem" className={cn("flex flex-col", className)}>
			<Item
				render={render}
				className="flex-col flex-nowrap items-stretch gap-1.5 p-3 aria-[current=page]:bg-fill-subtle"
			>
				<span className="flex min-w-0 items-center gap-1.5 text-xs text-content-secondary">
					<SiteInitial site={site} />
					<span className="shrink-0">{site}</span>
					{author && (
						<>
							<span aria-hidden>·</span>
							<span className="truncate">{author}</span>
						</>
					)}
				</span>
				<span className="text-sm font-semibold wrap-anywhere text-content-primary">{title}</span>
				{ready && excerpt && (
					<span className="line-clamp-2 text-sm wrap-anywhere text-content-secondary">
						{excerpt}
					</span>
				)}
				<span className="flex items-center gap-1.5 text-xs text-content-tertiary">
					{status === "pending" && <LoaderCircle className="size-3 animate-spin" aria-hidden />}
					{problem && <CircleAlert className="size-3 text-danger" aria-hidden />}
					{!ready && statusText && (
						<>
							<span className={cn(problem && "text-danger")}>{statusText}</span>
							<span aria-hidden>·</span>
						</>
					)}
					{ready && readingTime && (
						<>
							<span>{readingTime}</span>
							<span aria-hidden>·</span>
						</>
					)}
					<span>{savedAt}</span>
				</span>
			</Item>
			{problem && onRetry && (
				<div className="flex px-3 pb-3">
					<Button
						variant="outline"
						size="xs"
						className="max-md:h-9"
						disabled={retrying}
						onClick={onRetry}
					>
						<RefreshCw data-icon="inline-start" />
						Retry
					</Button>
				</div>
			)}
		</div>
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
