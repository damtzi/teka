import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link as RouterLink, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import type { Link, LinkId } from "@teka/domain";
import { cn } from "cn";
import {
	ArrowLeft,
	ChevronDown,
	ChevronUp,
	Clock,
	ExternalLink,
	Globe,
	Link as LinkIcon,
	Maximize2,
	Minimize2,
	PanelRight,
	X
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BottomSheet } from "#components/ui/bottom-sheet.tsx";
import { Button } from "#components/ui/button.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { SiteInitial } from "#components/ui/saved-item.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";
import { getLinkQuery } from "#features/links/api/get-link.ts";
import { useIsDesktop } from "#hooks/use-media-query.ts";
import { longSavedAt } from "#lib/dates.ts";
import { ignoreShortcut } from "#lib/keyboard.ts";
import { addressOf, savedDateOf, siteOf, titleOf } from "./link-text.ts";
import { useAdjacentLinks } from "./use-adjacent-links.ts";

// The reader pane of `/links/$linkId`: the toolbar, the article (a placeholder until plan stage 3
// fetches articles) and the details, a side panel from lg up and a bottom sheet below. Paper: "Home –
// link open", "Home – details sheet, phone", "Home – focus mode" and "Home – link not found".
//
// Keys: `Esc` leaves focus mode, or else closes the link; `⇧F` turns focus mode on and off.
export function Reader({ userId, linkId }: { readonly userId: string; readonly linkId: LinkId }) {
	const queryClient = useQueryClient();
	// The loader made sure it is in the cache, so `data` is there on the first render.
	const { data: link } = useQuery(getLinkQuery(queryClient, userId, linkId));
	const focus = useFocusMode();
	const navigate = useNavigate();
	const adjacent = useAdjacentLinks({ userId, linkId, focus: focus.on });
	const desktop = useIsDesktop();
	const [panelOpen, setPanelOpen] = useState(true);
	const [sheetOpen, setSheetOpen] = useState(false);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (ignoreShortcut(event)) return;
			if (event.key === "Escape") {
				event.preventDefault();
				// Focus mode first, then the link: back to the list.
				if (focus.on) focus.toggle();
				else void navigate({ to: "/" });
			} else if (event.key === "F" && event.shiftKey) {
				event.preventDefault();
				focus.toggle();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [focus, navigate]);

	if (link === undefined) return <ReaderPending />;

	const showPanel = desktop && panelOpen && !focus.on;
	const step = (
		<>
			<ToolbarButton
				label="Previous link"
				shortcut="K"
				disabled={!adjacent.hasPrevious}
				onClick={adjacent.goPrevious}
			>
				<ChevronUp />
			</ToolbarButton>
			<ToolbarButton
				label="Next link"
				shortcut="J"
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
							Press <Kbd>Esc</Kbd> to leave focus mode
						</p>
						<div className="flex-1 md:hidden" />
						{openOriginal}
						<ToolbarButton label="Leave focus mode" shortcut="⇧F" pressed onClick={focus.toggle}>
							<Minimize2 />
						</ToolbarButton>
					</>
				) : (
					<>
						<CloseButton />
						{step}
						<div className="flex-1" />
						{openOriginal}
						<ToolbarButton
							label={desktop ? (panelOpen ? "Hide details" : "Show details") : "Details"}
							pressed={showPanel}
							onClick={() => (desktop ? setPanelOpen(!panelOpen) : setSheetOpen(true))}
						>
							<PanelRight />
						</ToolbarButton>
						<ToolbarButton label="Focus mode" shortcut="⇧F" onClick={focus.toggle}>
							<Maximize2 />
						</ToolbarButton>
					</>
				)}
			</Toolbar>
			<div className="flex min-h-0 flex-1">
				<div className="min-w-0 flex-1 overflow-y-auto">
					<Article link={link} />
				</div>
				{showPanel && (
					<aside
						aria-label="Details"
						className="flex w-70 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border-default p-5"
					>
						<h2 className="text-sm font-semibold">Details</h2>
						<Details link={link} />
					</aside>
				)}
			</div>
			{!desktop && (
				<BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Details" showClose>
					<Details link={link} />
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
			action={
				<Button
					variant="outline"
					nativeButton={false}
					render={<RouterLink to="/" />}
					className="max-md:h-9"
				>
					Back to Home
				</Button>
			}
		/>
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
	title,
	description,
	action
}: {
	readonly title: string;
	readonly description: string;
	readonly action: ReactNode;
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<Toolbar>
				<CloseButton />
			</Toolbar>
			<div className="flex flex-1 items-center justify-center px-6 pb-20 md:pb-0">
				<Empty>
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<LinkIcon />
						</EmptyMedia>
						<EmptyTitle>
							<h1>{title}</h1>
						</EmptyTitle>
						<EmptyDescription>{description}</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>{action}</EmptyContent>
				</Empty>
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

function ToolbarButton({
	label,
	shortcut,
	pressed,
	disabled,
	onClick,
	children
}: {
	readonly label: string;
	readonly shortcut?: string;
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
			title={shortcut ? `${label} (${shortcut})` : label}
			disabled={disabled}
			onClick={onClick}
		>
			{children}
		</Button>
	);
}

// Back to the list: an arrow on phones, where the reader replaces the list, a cross from md up.
function CloseButton() {
	return (
		<Button
			variant="ghost"
			size="icon-touch"
			nativeButton={false}
			render={<RouterLink to="/" />}
			aria-label="Close"
			title="Close (Esc)"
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

function Article({ link }: { readonly link: Link }) {
	const site = siteOf(link);
	return (
		<ArticleColumn>
			<h1 className="text-xl font-semibold tracking-tight wrap-anywhere">{titleOf(link)}</h1>
			<p className="flex items-center gap-2 text-sm text-content-secondary">
				<SiteInitial site={site} />
				<span className="min-w-0">
					{site} · Saved {lowerFirst(longSavedAt(savedDateOf(link), new Date()))}
				</span>
			</p>
			{/* Until plan stage 3 fetches the article. */}
			<div className="mt-3 flex flex-col items-start gap-3 rounded-lg border border-dashed border-border-default p-5">
				<div className="flex flex-col gap-1 text-sm">
					<p className="font-medium">Reader view comes in a later update</p>
					<p className="text-content-secondary">Until then, read it on {site}.</p>
				</div>
				<Button
					variant="outline"
					size="sm"
					nativeButton={false}
					render={<a href={link.url.href} target="_blank" rel="noopener noreferrer" />}
				>
					Open original
					<ExternalLink data-icon="inline-end" />
				</Button>
			</div>
		</ArticleColumn>
	);
}

// "Today at 13:02" → "today at 13:02", after "Saved". Month names keep their capital.
const lowerFirst = (text: string) =>
	text.startsWith("Today") || text.startsWith("Yesterday")
		? text[0]!.toLowerCase() + text.slice(1)
		: text;

function Details({ link }: { readonly link: Link }) {
	return (
		<dl className="flex flex-col gap-3.5">
			<Detail icon={<Globe />} label="Source" value={siteOf(link)} />
			<Detail icon={<LinkIcon />} label="Address" value={addressOf(link)} />
			<Detail icon={<Clock />} label="Saved" value={longSavedAt(savedDateOf(link), new Date())} />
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
	readonly value: string;
}) {
	return (
		<div className="flex items-start gap-2">
			<span aria-hidden className="flex pt-0.5 text-content-tertiary [&_svg]:size-3.5">
				{icon}
			</span>
			<div className="flex min-w-0 flex-col gap-0.5">
				<dt className="text-xs text-content-tertiary">{label}</dt>
				<dd className="text-sm wrap-anywhere">{value}</dd>
			</div>
		</div>
	);
}

// Focus mode lives in the URL (`?focus=1`), so a reload or a shared address keeps it.
function useFocusMode() {
	const navigate = useNavigate();
	const on = useSearch({ strict: false }).focus === 1;
	return {
		on,
		toggle: () => void navigate({ to: ".", search: on ? {} : { focus: 1 } })
	};
}
