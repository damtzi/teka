import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link as RouterLink, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import {
	type FolderId,
	type Link,
	type LinkId,
	linkTitleMaxLength,
	type NoteId
} from "@teka/domain";
import { cn } from "cn";
import {
	Archive,
	ArrowLeft,
	Calendar,
	ChevronDown,
	CircleAlert,
	ChevronUp,
	Clock,
	Copy,
	Ellipsis,
	ExternalLink,
	Folder as FolderIcon,
	Globe,
	Hash,
	Heart,
	Link as LinkIcon,
	LoaderCircle,
	Maximize2,
	Minimize2,
	PanelRight,
	Pencil,
	Plus,
	RefreshCw,
	Text as TextIcon,
	Trash2,
	UserRound,
	X
} from "lucide-react";
import { DateTime, Predicate } from "effect";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "#components/ui/badge.tsx";
import { BottomSheet } from "#components/ui/bottom-sheet.tsx";
import { Button } from "#components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger
} from "#components/ui/dropdown-menu.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { NamePickerButton, NamePickerPopover } from "#components/ui/name-picker.tsx";
import { SiteInitial } from "#components/ui/saved-item.tsx";
import { Separator } from "#components/ui/separator.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";
import { TitleField } from "#components/ui/title-field.tsx";
import { groupsQuery } from "#features/groups/api/groups.ts";
import { FolderPicker } from "#features/groups/components/folder-picker.tsx";
import { TagPicker } from "#features/groups/components/tag-picker.tsx";
import { getLinkQuery } from "#features/links/api/get-link.ts";
import { linkContentQuery } from "#features/links/api/link-content.ts";
import { draftsOf, subscribeToDrafts } from "#features/notes/api/drafts.ts";
import { LinkNotes, useNoteCount } from "#features/notes/components/link-notes.tsx";
import { useReadingPreferences } from "#features/settings/api/reading-preferences.ts";
import { useIsDesktop } from "#hooks/use-media-query.ts";
import { longSavedAt } from "#lib/dates.ts";
import { isShortcut, keysOf, type ShortcutId } from "#lib/shortcuts.ts";
import {
	addressOf,
	failureTextOf,
	lowerFirst,
	pageTitleOf,
	readingTimeOf,
	savedDateOf,
	siteOf,
	titleOf,
	typedTitleOf
} from "./link-text.ts";
import { useLinkEditing } from "./link-editing.tsx";
import { linkSearch, useLinkView, viewLink } from "./link-view.ts";
import { useLinkActions } from "./use-link-actions.ts";
import { useRefetchLink } from "./use-refetch-link.ts";
import { useAdjacentLinks } from "./use-adjacent-links.ts";

// The reader pane of `/links/$linkId`: the toolbar, the article (or why there is none yet: fetching,
// failed, blocked, too large), and the notes and details: a side panel from lg up and a bottom sheet below.
// `note` is the note to highlight; opening one opens the panel or the sheet it is in.
// Paper: "Home – article", "Home – reader states", "Home – details sheet, phone", "Home – focus mode"
// and "Home – link not found".
//
// Keys: `Esc` leaves focus mode, or else closes the link; `⇧F` turns focus mode on and off; `f` makes
// the link a favorite or not; `e` archives it or moves it back to Home; `r` edits its title.
export function Reader({
	userId,
	linkId,
	note
}: {
	readonly userId: string;
	readonly linkId: LinkId;
	/** From `?note=`. */
	readonly note: NoteId | undefined;
}) {
	const queryClient = useQueryClient();
	// The loader made sure it is in the cache, so `data` is there on the first render.
	const { data, error } = useQuery(getLinkQuery(queryClient, userId, linkId));
	// Deleted while it was open here: asking for it again answered 404 (ADR 10).
	const gone = Predicate.isTagged(error, "LinkNotFound");
	const link = gone ? undefined : data;
	const { editingId, editTitle, stopEditing, askToDelete } = useLinkEditing();
	const view = useLinkView();
	const focus = useFocusMode();
	const navigate = useNavigate();
	const adjacent = useAdjacentLinks({ userId, view, linkId, note, focus: focus.on });
	const actions = useLinkActions({
		userId,
		view,
		openId: linkId,
		leave: adjacent.leave
	});
	const { setFavorite, setArchived } = actions;
	const desktop = useIsDesktop();
	// What the sheet shows in place of the notes and details: on small screens a picker takes it over.
	const [picking, setPicking] = useState<Picking | null>(null);
	// The setting is how it starts; the toolbar's Button changes it until the reader closes.
	const { showDetails } = useReadingPreferences(userId);
	const [panelOpen, setPanelOpen] = useState(showDetails);
	const [sheetOpen, setSheetOpen] = useState(false);
	const noteCount = useNoteCount(userId, linkId);
	// Once per note, so closing the panel or the sheet afterwards sticks. Focus mode has neither: the
	// note waits until it is off.
	const [shownNote, setShownNote] = useState<NoteId>();
	if (note !== shownNote && !focus.on) {
		setShownNote(note);
		if (note !== undefined) {
			setPanelOpen(true);
			setSheetOpen(true);
		}
	}

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (isShortcut(event, "close")) {
				event.preventDefault();
				// Focus mode first, then the link: back to the list.
				if (focus.on) focus.toggle();
				else void navigate(viewLink(view));
			} else if (isShortcut(event, "focus")) {
				event.preventDefault();
				focus.toggle();
			} else if (link !== undefined && !event.repeat) {
				// Not on repeat: holding `e` would archive the whole list.
				if (isShortcut(event, "favorite")) {
					event.preventDefault();
					setFavorite(link, link.favoritedAt === null);
				} else if (isShortcut(event, "archive")) {
					event.preventDefault();
					void setArchived(link, link.archivedAt === null);
				} else if (isShortcut(event, "editTitle")) {
					// Or the field would get the "r".
					event.preventDefault();
					editTitle(link);
				}
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [focus, navigate, view, link, setFavorite, setArchived, editTitle]);

	if (gone) return <LinkGone linkId={linkId} />;
	if (link === undefined) return <ReaderPending />;

	const showPanel = desktop && panelOpen && !focus.on;
	const step = (
		<>
			<ToolbarButton
				label="Previous link"
				shortcut="previous"
				disabled={!adjacent.hasPrevious}
				onClick={adjacent.goPrevious}
			>
				<ChevronUp />
			</ToolbarButton>
			<ToolbarButton
				label="Next link"
				shortcut="next"
				disabled={!adjacent.hasNext}
				onClick={() => void adjacent.goNext()}
			>
				<ChevronDown />
			</ToolbarButton>
		</>
	);
	const openOriginal = (
		<Button
			variant="ghost"
			size="icon-touch"
			nativeButton={false}
			render={<a href={link.url.href} target="_blank" rel="noopener noreferrer" />}
			aria-label="Open original"
			title="Open original"
		>
			<ExternalLink />
		</Button>
	);

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<Toolbar plain={focus.on}>
				{focus.on ? (
					<>
						{step}
						<p className="hidden flex-1 items-center justify-center gap-1.5 text-xs text-content-tertiary md:flex">
							Press <Kbd>{keysOf("close")}</Kbd> to leave focus mode
						</p>
						<div className="flex-1 md:hidden" />
						{openOriginal}
						<ToolbarButton label="Leave focus mode" shortcut="focus" pressed onClick={focus.toggle}>
							<Minimize2 />
						</ToolbarButton>
					</>
				) : (
					<>
						<CloseButton />
						{step}
						<div className="flex-1" />
						<ToolbarButton
							label="Favorite"
							shortcut="favorite"
							pressed={link.favoritedAt !== null}
							onClick={() => setFavorite(link, link.favoritedAt === null)}
						>
							<Heart />
						</ToolbarButton>
						<ToolbarButton
							label="Archive"
							shortcut="archive"
							pressed={link.archivedAt !== null}
							onClick={() => void setArchived(link, link.archivedAt === null)}
						>
							<Archive />
						</ToolbarButton>
						{/* Seven Buttons and the arrows don't fit on a phone: there, these two are in a menu. */}
						<div className="flex gap-0.5 max-md:hidden">
							<ToolbarButton
								label="Edit title"
								shortcut="editTitle"
								onClick={() => editTitle(link)}
							>
								<Pencil />
							</ToolbarButton>
							<ToolbarButton label="Delete link" onClick={() => askToDelete(link)}>
								<Trash2 />
							</ToolbarButton>
						</div>
						{openOriginal}
						<ToolbarButton
							label={
								desktop
									? panelOpen
										? "Hide notes and details"
										: "Show notes and details"
									: "Notes and details"
							}
							pressed={showPanel}
							onClick={() => (desktop ? setPanelOpen(!panelOpen) : setSheetOpen(true))}
						>
							<PanelRight />
						</ToolbarButton>
						<ToolbarButton label="Focus mode" shortcut="focus" onClick={focus.toggle}>
							<Maximize2 />
						</ToolbarButton>
						<LinkMenu onEditTitle={() => editTitle(link)} onDelete={() => askToDelete(link)} />
					</>
				)}
			</Toolbar>
			{link.archivedAt !== null && !focus.on && (
				<ArchivedBanner
					archivedAt={link.archivedAt}
					onMoveToHome={() => void setArchived(link, false)}
				/>
			)}
			<div className="flex min-h-0 flex-1">
				<div className="min-w-0 flex-1 overflow-y-auto">
					<Article
						userId={userId}
						link={link}
						titleField={
							editingId === link.id && (
								<LinkTitleField
									link={link}
									onSave={(title) => {
										stopEditing();
										actions.setTitle(link, title);
									}}
									onCancel={stopEditing}
								/>
							)
						}
					/>
				</div>
				{showPanel && (
					<aside
						aria-label="Notes and details"
						className="flex w-70 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border-default p-5"
					>
						<section aria-labelledby="notes-heading" className="flex flex-col gap-2.5">
							<div className="flex items-baseline justify-between gap-2">
								<h2 id="notes-heading" className="text-sm font-semibold">
									Notes
								</h2>
								{noteCount !== undefined && (
									<span className="text-xs text-content-tertiary">{noteCount}</span>
								)}
							</div>
							<LinkNotes key={link.id} userId={userId} linkId={link.id} highlighted={note} />
						</section>
						<Separator />
						<h2 className="text-sm font-semibold">Details</h2>
						<Details userId={userId} link={link} actions={actions} />
					</aside>
				)}
			</div>
			{!desktop && (
				<BottomSheet
					open={sheetOpen}
					onOpenChange={(open) => {
						setSheetOpen(open);
						setPicking(null);
					}}
					title={picking === null ? "Notes" : picking === "folder" ? "Move to folder" : "Tags"}
					count={picking === null ? noteCount : undefined}
					onBack={picking === null ? undefined : () => setPicking(null)}
					showClose
				>
					{picking === "folder" && (
						<FolderPicker
							sheet
							userId={userId}
							selected={link.folderId}
							onPick={(folder) => actions.move(link, folder)}
							onDone={() => setPicking(null)}
						/>
					)}
					{picking === "tags" && (
						<TagPicker
							sheet
							userId={userId}
							selected={link.tagIds}
							onAdd={(tag) => actions.addTag(link, tag)}
							onRemove={(tag) => actions.removeTag(link, tag)}
						/>
					)}
					{/* The padding leaves room for the focus rings, which the scroll area would cut off. */}
					<div
						className={cn(
							"-mx-5 flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-1",
							picking !== null && "hidden"
						)}
					>
						<LinkNotes key={link.id} userId={userId} linkId={link.id} highlighted={note} />
						<Separator />
						<h2 className="text-sm font-semibold">Details</h2>
						<Details userId={userId} link={link} actions={actions} onPick={setPicking} />
					</div>
				</BottomSheet>
			)}
		</div>
	);
}

// While the link loads, when it is not in the list's cache (opened by its address).
export function ReaderPending() {
	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<Toolbar>
				<CloseButton />
			</Toolbar>
			<div role="status" aria-label="Loading the link" className="flex flex-col">
				<ArticleColumn>
					<Skeleton className="h-8 w-3/4" />
					<Skeleton className="h-4 w-1/2" />
				</ArticleColumn>
			</div>
		</div>
	);
}

// A missing link, another user's, or a malformed address: the API answers all three the same.
export function LinkNotFoundView() {
	return (
		<ReaderMessage
			title="Link not found"
			description="It may have been deleted, or the address is wrong."
			action={<BackToHome />}
		/>
	);
}

const BackToHome = () => (
	<Button
		variant="outline"
		nativeButton={false}
		render={<RouterLink to="/" />}
		className="max-md:h-9"
	>
		Back to Home
	</Button>
);

const copyNote = (text: string) =>
	navigator.clipboard.writeText(text).then(
		() => toast("Note copied"),
		() => toast("Couldn’t copy. Select the text instead.")
	);

// The open link was deleted in another tab or on another device. It stays until the user moves on, and so does
// the text of a note that wasn't saved.
function LinkGone({ linkId }: { readonly linkId: LinkId }) {
	const drafts = useSyncExternalStore(
		(listener) => subscribeToDrafts(linkId, listener),
		() => draftsOf(linkId)
	);
	return (
		<ReaderMessage
			icon={<Trash2 />}
			title="This link was deleted"
			description="You deleted it in another tab or on another device."
			action={<BackToHome />}
		>
			{drafts
				.filter((draft) => draft.text.trim() !== "")
				.map((draft) => (
					<section
						key={draft.id}
						aria-label="Your unsaved note"
						className="flex w-full max-w-96 flex-col items-start gap-2 rounded-md bg-surface-sunken p-3"
					>
						<h2 className="text-xs text-content-tertiary">Your unsaved note</h2>
						<p className="max-h-80 w-full overflow-y-auto text-sm wrap-anywhere whitespace-pre-wrap">
							{draft.text}
						</p>
						<Button
							variant="outline"
							size="sm"
							className="max-md:h-9"
							onClick={() => void copyNote(draft.text)}
						>
							<Copy data-icon="inline-start" />
							Copy
						</Button>
					</section>
				))}
		</ReaderMessage>
	);
}

// The link couldn't be loaded, such as when the network or the Worker is down.
export function LinkUnavailableView() {
	const router = useRouter();
	return (
		<ReaderMessage
			title="Couldn’t load this link"
			description="Check your connection and try again."
			action={
				<Button variant="outline" onClick={() => void router.invalidate()}>
					Try again
				</Button>
			}
		/>
	);
}

function ReaderMessage({
	icon = <LinkIcon />,
	title,
	description,
	action,
	children
}: {
	readonly icon?: ReactNode;
	readonly title: string;
	readonly description: string;
	readonly action: ReactNode;
	/** Below the message. */
	readonly children?: ReactNode;
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<Toolbar>
				<CloseButton />
			</Toolbar>
			<div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 pb-20 md:pb-6">
				<Empty className="flex-none">
					<EmptyHeader>
						<EmptyMedia variant="icon">{icon}</EmptyMedia>
						<EmptyTitle>
							<h1>{title}</h1>
						</EmptyTitle>
						<EmptyDescription>{description}</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>{action}</EmptyContent>
				</Empty>
				{children}
			</div>
		</div>
	);
}

// 56px with 36px Buttons on phones, 48px with 28px ones from md up (DESIGN.md, Responsive).
function Toolbar({
	plain = false,
	children
}: {
	readonly plain?: boolean;
	readonly children: ReactNode;
}) {
	return (
		<div
			role="toolbar"
			aria-label="Reader"
			className={cn(
				"flex h-14 shrink-0 items-center gap-0.5 px-1 md:h-12 md:px-2",
				!plain && "border-b border-border-default"
			)}
		>
			{children}
		</div>
	);
}

// Says an open link is archived, with the way back.
function ArchivedBanner({
	archivedAt,
	onMoveToHome
}: {
	readonly archivedAt: DateTime.Utc;
	readonly onMoveToHome: () => void;
}) {
	return (
		<div className="flex shrink-0 items-center gap-2 border-b border-border-default bg-surface-sunken py-1.5 pr-2 pl-4 text-sm text-content-secondary">
			<Archive aria-hidden className="size-3.5 text-content-tertiary" />
			<p className="flex-1">Archived {lowerFirst(longDate(archivedAt))}</p>
			<Button variant="ghost" size="sm" className="max-md:h-9" onClick={onMoveToHome}>
				Move to Home
			</Button>
		</div>
	);
}

const longDate = (date: DateTime.Utc) => longSavedAt(DateTime.toDate(date), new Date());

function ToolbarButton({
	label,
	shortcut,
	pressed,
	disabled,
	onClick,
	children
}: {
	readonly label: string;
	readonly shortcut?: ShortcutId;
	/** A toggle that is on, such as the details panel. */
	readonly pressed?: boolean;
	readonly disabled?: boolean;
	readonly onClick: () => void;
	readonly children: ReactNode;
}) {
	return (
		<Button
			variant={pressed ? "secondary" : "ghost"}
			size="icon-touch"
			aria-label={label}
			aria-pressed={pressed}
			title={shortcut ? `${label} (${keysOf(shortcut)})` : label}
			disabled={disabled}
			onClick={onClick}
		>
			{children}
		</Button>
	);
}

// Edit title and delete, on phones.
function LinkMenu({
	onEditTitle,
	onDelete
}: {
	readonly onEditTitle: () => void;
	readonly onDelete: () => void;
}) {
	// The closing menu gives the focus back to its Button, which would take it from the title's field.
	const toTitle = useRef(false);
	return (
		<div className="flex md:hidden">
			<DropdownMenu>
				<DropdownMenuTrigger
					render={<Button variant="ghost" size="icon-touch" />}
					aria-label="More for this link"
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
	);
}

// Back to the list: an arrow on phones, where the reader replaces the list, a cross from md up.
function CloseButton() {
	return (
		<Button
			variant="ghost"
			size="icon-touch"
			nativeButton={false}
			render={<RouterLink {...viewLink(useLinkView())} />}
			aria-label="Close"
			title={`Close (${keysOf("close")})`}
		>
			<ArrowLeft className="md:hidden" />
			<X className="max-md:hidden" />
		</Button>
	);
}

function ArticleColumn({ children }: { readonly children: ReactNode }) {
	return (
		<div className="mx-auto flex w-full max-w-180 flex-col gap-5 px-5 pt-6 pb-16 md:px-10 md:pt-12">
			{children}
		</div>
	);
}

// The title while it is edited. It starts with the title on screen, unless that is only the address.
function LinkTitleField({
	link,
	onSave,
	onCancel
}: {
	readonly link: Link;
	/** With `null` to go back to the page's own title. */
	readonly onSave: (title: string | null) => void;
	readonly onCancel: () => void;
}) {
	const pageTitle = link.article?.title ?? null;
	return (
		<>
			<h1 className="sr-only">{titleOf(link)}</h1>
			<TitleField
				label="Title"
				initial={link.title ?? pageTitle ?? ""}
				placeholder={pageTitleOf(link)}
				hint={
					pageTitle === null
						? "Leave it empty to show the address."
						: "Leave it empty to use the page’s own title."
				}
				maxLength={linkTitleMaxLength}
				onSave={(typed) => onSave(typedTitleOf(link, typed))}
				onCancel={onCancel}
			/>
		</>
	);
}

function Article({
	userId,
	link,
	titleField
}: {
	readonly userId: string;
	readonly link: Link;
	/** In place of the title, while it is edited. */
	readonly titleField: ReactNode;
}) {
	const site = siteOf(link);
	const readingTime = readingTimeOf(link);
	return (
		<ArticleColumn>
			{titleField || (
				<h1 className="text-xl font-semibold tracking-tight wrap-anywhere">{titleOf(link)}</h1>
			)}
			<p className="flex items-center gap-2 text-sm text-content-secondary">
				<SiteInitial site={site} />
				<span className="min-w-0">
					{link.status === "ready" ? (
						<>
							{site}
							{/* The author and date are in the details panel on small screens. */}
							{link.article?.author && (
								<span className="max-md:hidden"> · {link.article.author}</span>
							)}
							{readingTime && ` · ${readingTime} read`}
						</>
					) : (
						<>
							{site} · Saved {lowerFirst(longSavedAt(savedDateOf(link), new Date()))}
						</>
					)}
				</span>
			</p>
			<ArticleState userId={userId} link={link} />
		</ArticleColumn>
	);
}

// The article, or why there is none yet.
function ArticleState({ userId, link }: { readonly userId: string; readonly link: Link }) {
	const retry = useRefetchLink(userId);
	if (link.status === "ready") return <ArticleBody userId={userId} link={link} />;
	if (link.status === "pending") {
		return (
			<div role="status" className="flex flex-col gap-3.5 pt-1">
				<p className="flex items-center gap-2 text-sm text-content-secondary">
					<LoaderCircle className="size-3.5 animate-spin text-content-tertiary" aria-hidden />
					Fetching the article…
				</p>
				<div aria-hidden className="flex flex-col gap-3 pt-2">
					<Skeleton className="h-3 w-full" />
					<Skeleton className="h-3 w-11/12" />
					<Skeleton className="h-3 w-full" />
					<Skeleton className="h-3 w-3/5" />
				</div>
			</div>
		);
	}
	const tooLarge = link.status === "too_large";
	const text = tooLarge
		? {
				title: "Too long for reader view",
				description: "This page is over 2 MB of text, so Teka keeps the link but not the article."
			}
		: failureTextOf(link);
	const neverFetched = link.failure === "not_fetched";
	return (
		<ArticleNotice
			icon={tooLarge ? <TextIcon /> : <CircleAlert className="text-danger" />}
			title={text.title}
			description={text.description}
		>
			{!tooLarge && (
				<Button
					variant="outline"
					size="sm"
					className="max-md:h-9"
					disabled={retry.isPending}
					onClick={() => retry.mutate(link.id)}
				>
					<RefreshCw data-icon="inline-start" />
					{neverFetched ? "Fetch" : "Retry"}
				</Button>
			)}
			<OpenOriginal link={link} />
		</ArticleNotice>
	);
}

function ArticleBody({ userId, link }: { readonly userId: string; readonly link: Link }) {
	const content = useQuery(linkContentQuery(userId, link.id));
	if (content.isPending) {
		return (
			<div role="status" aria-label="Loading the article" className="flex flex-col gap-3 pt-3">
				<Skeleton className="h-3 w-full" />
				<Skeleton className="h-3 w-11/12" />
				<Skeleton className="h-3 w-3/5" />
			</div>
		);
	}
	if (content.isError) {
		return (
			<ArticleNotice
				icon={<CircleAlert className="text-danger" />}
				title="Couldn’t load the article"
				description="Check your connection and try again."
			>
				<Button
					variant="outline"
					size="sm"
					className="max-md:h-9"
					onClick={() => void content.refetch()}
				>
					Try again
				</Button>
				<OpenOriginal link={link} />
			</ArticleNotice>
		);
	}
	// Cleaned twice: by the server before storing, and by DOMPurify in `getLinkContent` (ADR 8).
	// oxlint-disable-next-line react/no-danger
	return (
		<div className="article-body pt-2" dangerouslySetInnerHTML={{ __html: content.data.html }} />
	);
}

function ArticleNotice({
	icon,
	title,
	description,
	children
}: {
	readonly icon: ReactNode;
	readonly title: string;
	readonly description: string;
	readonly children: ReactNode;
}) {
	return (
		<div className="mt-3 flex flex-col items-start gap-3 rounded-lg border border-border-default p-5">
			<div className="flex items-start gap-2.5">
				<span aria-hidden className="flex pt-0.5 text-content-tertiary [&_svg]:size-3.5">
					{icon}
				</span>
				<div className="flex flex-col gap-1 text-sm">
					<p className="font-medium">{title}</p>
					<p className="text-content-secondary">{description}</p>
				</div>
			</div>
			<div className="flex flex-wrap gap-2 pl-6">{children}</div>
		</div>
	);
}

function OpenOriginal({ link }: { readonly link: Link }) {
	return (
		<Button
			variant="outline"
			size="sm"
			className="max-md:h-9"
			nativeButton={false}
			render={<a href={link.url.href} target="_blank" rel="noopener noreferrer" />}
		>
			Open original
			<ExternalLink data-icon="inline-end" />
		</Button>
	);
}

// "2019-04-01T…" → "April 2019"; text that isn't a date is shown as it is.
const publishedOf = (value: string) => {
	const date = new Date(value);
	return Number.isNaN(date.getTime())
		? value
		: date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

type Picking = "folder" | "tags";
type LinkActions = ReturnType<typeof useLinkActions>;

// The folder and tags, which the user can change, then what is known about the page.
function Details({
	userId,
	link,
	actions,
	onPick
}: {
	readonly userId: string;
	readonly link: Link;
	readonly actions: LinkActions;
	/** In the sheet: shows a picker in its place. Without it, pickers open in a popover. */
	readonly onPick?: (picking: Picking) => void;
}) {
	return (
		<dl className="flex flex-col gap-3.5">
			<Detail
				icon={<FolderIcon />}
				label="Folder"
				value={<LinkFolder userId={userId} link={link} actions={actions} onPick={onPick} />}
			/>
			<Detail
				icon={<Hash />}
				label="Tags"
				value={<LinkTags userId={userId} link={link} actions={actions} onPick={onPick} />}
			/>
			<Detail icon={<Globe />} label="Source" value={siteOf(link)} />
			{link.article?.author && (
				<Detail icon={<UserRound />} label="Author" value={link.article.author} />
			)}
			{link.article?.publishedAt && (
				<Detail
					icon={<Calendar />}
					label="Published"
					value={publishedOf(link.article.publishedAt)}
				/>
			)}
			<Detail icon={<LinkIcon />} label="Address" value={addressOf(link)} />
			<Detail icon={<Clock />} label="Saved" value={longSavedAt(savedDateOf(link), new Date())} />
			{link.favoritedAt && (
				<Detail icon={<Heart />} label="Favorited" value={longDate(link.favoritedAt)} />
			)}
			{link.archivedAt && (
				<Detail icon={<Archive />} label="Archived" value={longDate(link.archivedAt)} />
			)}
		</dl>
	);
}

function Detail({
	icon,
	label,
	value
}: {
	readonly icon: ReactNode;
	readonly label: string;
	readonly value: ReactNode;
}) {
	return (
		<div className="flex items-start gap-2">
			<span aria-hidden className="flex pt-0.5 text-content-tertiary [&_svg]:size-3.5">
				{icon}
			</span>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<dt className="text-xs text-content-tertiary">{label}</dt>
				<dd className="text-sm wrap-anywhere">{value}</dd>
			</div>
		</div>
	);
}

interface LinkGroupProps {
	readonly userId: string;
	readonly link: Link;
	readonly actions: LinkActions;
	readonly onPick: ((picking: Picking) => void) | undefined;
}

const folderNameOf = (
	folders: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined,
	id: FolderId | null
) => (id === null ? "No folder" : (folders?.find((folder) => folder.id === id)?.name ?? "…"));

// The link's folder, which opens the picker to move it.
function LinkFolder({ userId, link, actions, onPick }: LinkGroupProps) {
	const { data: folders } = useQuery(groupsQuery(userId, "folder"));
	const [open, setOpen] = useState(false);
	const name = folderNameOf(folders, link.folderId);
	const muted = link.folderId === null;
	if (onPick) {
		return (
			<NamePickerButton
				className="mt-0.5"
				look="wide"
				value={name}
				muted={muted}
				aria-label={`Folder: ${name}`}
				onClick={() => onPick("folder")}
			/>
		);
	}
	return (
		<NamePickerPopover
			trigger={<NamePickerButton value={name} muted={muted} />}
			label={`Folder: ${name}`}
			open={open}
			onOpenChange={setOpen}
		>
			<FolderPicker
				userId={userId}
				selected={link.folderId}
				onPick={(folder) => actions.move(link, folder)}
				onDone={() => setOpen(false)}
			/>
		</NamePickerPopover>
	);
}

// The link's tags, each opening its page, and "Add", which opens the picker to add and remove them.
function LinkTags({ userId, link, actions, onPick }: LinkGroupProps) {
	const { data: tags = [] } = useQuery(groupsQuery(userId, "tag"));
	const view = useLinkView();
	const add = (
		<>
			<Plus data-icon="inline-start" />
			Add
		</>
	);
	return (
		<div className="flex flex-wrap items-center gap-2 pt-0.5 lg:gap-1.5">
			{tags
				.filter((tag) => link.tagIds.some((id) => id === tag.id))
				.map((tag) => (
					<Badge
						key={tag.id}
						variant={view === `tag-${tag.id}` ? "outline" : "secondary"}
						size="touch"
						className="max-w-full"
						render={<RouterLink {...viewLink(`tag-${tag.id}`)} />}
					>
						<span className="truncate">{tag.name}</span>
					</Badge>
				))}
			{onPick ? (
				<Button variant="outline" size="sm" aria-label="Add tags" onClick={() => onPick("tags")}>
					{add}
				</Button>
			) : (
				<NamePickerPopover
					trigger={
						<Button variant="outline" size="xs">
							{add}
						</Button>
					}
					label="Add tags"
				>
					<TagPicker
						userId={userId}
						selected={link.tagIds}
						onAdd={(tag) => actions.addTag(link, tag)}
						onRemove={(tag) => actions.removeTag(link, tag)}
					/>
				</NamePickerPopover>
			)}
		</div>
	);
}

// Focus mode lives in the URL (`?focus=1`), so a reload or a shared address keeps it.
function useFocusMode() {
	const navigate = useNavigate();
	const view = useLinkView();
	const { focus, note } = useSearch({ strict: false });
	const on = focus === 1;
	return {
		on,
		toggle: () => void navigate({ to: ".", search: linkSearch(view, { focus: !on, note }) })
	};
}
