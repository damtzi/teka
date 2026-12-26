import { cn } from "cn";
import {
	Archive,
	BookOpen,
	CircleAlert,
	Ellipsis,
	ExternalLink,
	Heart,
	LoaderCircle,
	Pencil,
	RefreshCw,
	Trash2
} from "lucide-react";
import { type ReactElement, type ReactNode, useRef } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger
} from "#components/ui/dropdown-menu.tsx";
import { Item } from "#components/ui/item.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";

// A saved link in Home's list column, built on <Item> rendered as the router's <Link>: a source line
// with the site's initial and the author, the title, a two-line excerpt and a meta line with the
// reading time, the date and a heart on favorites. The link that is open in the reader is the one the router marks
// `aria-current="page"`, and shows a fill. The meta line ends with how many notes it has. Paper: SavedItem.
//
// `status` (plan stage 3a): until the article is fetched, the meta line says so instead of the
// excerpt and reading time. Failed and blocked rows show Retry, as a sibling of the link (a button
// can't sit inside an <a>).
//
// Favorite, archive, edit title and delete are siblings of the link too: Buttons on hover or keyboard focus
// with a mouse, and a `…` menu that is always there on phones and touch screens.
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
	favorite = false,
	favoriteMark = true,
	archived = false,
	archivedMark = false,
	notes = 0,
	original,
	reader,
	onFavorite,
	onArchive,
	onEditTitle,
	onDelete,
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
	/** Short and relative: "2h ago", "Yesterday", "Archived Dec 12". */
	readonly savedAt: string;
	readonly status?: "ready" | "pending" | "failed" | "blocked" | "too_large";
	/** What the meta line says when not ready, such as "Fetching article…". */
	readonly statusText?: string | null;
	/** Failed and blocked rows show Retry when this is set. */
	readonly onRetry?: () => void;
	readonly retrying?: boolean;
	readonly favorite?: boolean;
	/** The heart in a favorite's meta line. Off in Favorites, where every row would have it. */
	readonly favoriteMark?: boolean;
	readonly archived?: boolean;
	/** Says "Archived" on an archived row, in lists that also have others: Favorites, a folder, a tag. */
	readonly archivedMark?: boolean;
	/** How many notes the link has. 0 shows nothing. */
	readonly notes?: number;
	/** The page's own address, for Open original in the menu. */
	readonly original: string;
	/** The router's <Link> to the reader, when the row itself opens the original (Settings): adds "Open in reader". */
	readonly reader?: ReactElement | undefined;
	/** Adds to or removes from favorites. */
	readonly onFavorite: () => void;
	/** Archives, or moves back to Home when `archived`. */
	readonly onArchive: () => void;
	/** Opens the title for editing, in the reader. */
	readonly onEditTitle: () => void;
	/** Deletes the link, after asking. */
	readonly onDelete: () => void;
	readonly className?: string;
}) {
	const ready = status === "ready";
	const problem = status === "failed" || status === "blocked";
	// The closing menu gives the focus back to its Button, which would take it from the title's field.
	const toTitle = useRef(false);
	return (
		<div role="listitem" className={cn("group/row relative flex flex-col", className)}>
			<Item
				render={render}
				className="flex-col flex-nowrap items-stretch gap-1.5 p-3 group-hover/row:bg-fill-subtle aria-[current=page]:bg-fill-subtle"
			>
				<span
					className={cn(
						"flex min-w-0 items-center gap-1.5 pr-8 text-xs text-content-secondary md:pointer-fine:pr-0 md:pointer-fine:group-hover/row:pr-30 md:pointer-fine:group-has-focus-visible/row:pr-30",
						reader &&
							"md:pointer-fine:group-hover/row:pr-37.5 md:pointer-fine:group-has-focus-visible/row:pr-37.5"
					)}
				>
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
					{favorite && favoriteMark && (
						<>
							<span aria-hidden>·</span>
							<Heart className="size-3" role="img" aria-label="Favorite" />
						</>
					)}
					{archived && archivedMark && (
						<>
							<span aria-hidden>·</span>
							<span className="flex items-center gap-1">
								<Archive className="size-3" aria-hidden />
								Archived
							</span>
						</>
					)}
					{notes > 0 && (
						<>
							<span aria-hidden>·</span>
							<span>{notes === 1 ? "1 note" : `${notes} notes`}</span>
						</>
					)}
				</span>
			</Item>
			<div className="absolute top-1.5 right-1.5 hidden gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 md:pointer-fine:flex">
				{reader && (
					<Button
						variant="ghost"
						size="icon-sm"
						nativeButton={false}
						render={reader}
						aria-label={`Open “${title}” in the reader`}
						title="Open in reader"
					>
						<BookOpen />
					</Button>
				)}
				<Button
					variant={favorite ? "secondary" : "ghost"}
					size="icon-sm"
					aria-label={`Favorite “${title}”`}
					aria-pressed={favorite}
					title={favorite ? "Remove from favorites" : "Add to favorites"}
					onClick={onFavorite}
				>
					<Heart />
				</Button>
				<Button
					variant={archived ? "secondary" : "ghost"}
					size="icon-sm"
					aria-label={`Archive “${title}”`}
					aria-pressed={archived}
					title={archived ? "Move to Home" : "Archive"}
					onClick={onArchive}
				>
					<Archive />
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Edit the title of “${title}”`}
					title="Edit title"
					onClick={onEditTitle}
				>
					<Pencil />
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Delete “${title}”`}
					title="Delete link"
					onClick={onDelete}
				>
					<Trash2 />
				</Button>
			</div>
			<div className="absolute top-0.5 right-0.5 flex md:pointer-fine:hidden">
				<DropdownMenu>
					<DropdownMenuTrigger
						render={<Button variant="ghost" size="icon-lg" />}
						aria-label={`More for “${title}”`}
					>
						<Ellipsis />
					</DropdownMenuTrigger>
					<DropdownMenuContent
						align="end"
						className="w-50"
						finalFocus={() => {
							const keep = toTitle.current;
							toTitle.current = false;
							return !keep;
						}}
					>
						{reader && (
							<DropdownMenuItem className="h-9" render={reader}>
								<BookOpen />
								Open in reader
							</DropdownMenuItem>
						)}
						<DropdownMenuItem className="h-9" onClick={onFavorite}>
							<Heart />
							{favorite ? "Remove from favorites" : "Add to favorites"}
						</DropdownMenuItem>
						<DropdownMenuItem className="h-9" onClick={onArchive}>
							<Archive />
							{archived ? "Move to Home" : "Archive"}
						</DropdownMenuItem>
						<DropdownMenuItem
							className="h-9"
							render={<a href={original} target="_blank" rel="noopener noreferrer" />}
						>
							<ExternalLink />
							Open original
						</DropdownMenuItem>
						<DropdownMenuItem
							className="h-9"
							onClick={() => {
								toTitle.current = true;
								onEditTitle();
							}}
						>
							<Pencil />
							Edit title
						</DropdownMenuItem>
						<DropdownMenuItem variant="destructive" className="h-9" onClick={onDelete}>
							<Trash2 />
							Delete link
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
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
