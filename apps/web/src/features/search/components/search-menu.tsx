import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { searchMaxLength, searchWordMinLength, searchWords } from "@teka/domain";
import { Link2, StickyNote, XIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	Command,
	CommandDialog,
	CommandGroup,
	CommandInput,
	CommandList
} from "#components/ui/command.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { SearchItem } from "#components/ui/search-item.tsx";
import type { GroupKind } from "#features/groups/api/group-view.ts";
import { groupsQuery } from "#features/groups/api/groups.ts";
import { groupIcon } from "#features/groups/components/group-text.tsx";
import { addressOf } from "#features/links/components/link-text.ts";
import { linkSearch, viewLink } from "#features/links/components/link-view.ts";
import { searchQuery } from "#features/search/api/search.ts";
import { useReadingPreferences } from "#features/settings/api/reading-preferences.ts";
import { useIsMobile } from "#hooks/use-mobile.ts";
import { isShortcut } from "#lib/shortcuts.ts";
import { findGroups, linkLines } from "./search-text.ts";

// The command menu the top bar's search trigger and `/` open. It finds folders and tags in the lists the
// sidebar has, at once, and links and notes on the server (ADR 13). Paper: the Search page.
export function SearchMenu({
	userId,
	open,
	onOpenChange
}: {
	readonly userId: string;
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
}) {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!isShortcut(event, "search")) return;
			event.preventDefault();
			onOpenChange(true);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [onOpenChange]);

	return (
		<CommandDialog
			open={open}
			onOpenChange={onOpenChange}
			title="Search"
			description="Search your links, notes, folders and tags."
			className="md:top-30 md:max-w-140"
		>
			{/* Goes away with the dialog, so it opens empty. */}
			<SearchBox userId={userId} onClose={() => onOpenChange(false)} />
		</CommandDialog>
	);
}

/** The value once it has not changed for a moment, so the server isn't asked on every key. */
const useSettled = (value: string, wait: number) => {
	const [settled, setSettled] = useState(value);
	useEffect(() => {
		const timer = setTimeout(() => setSettled(value), wait);
		return () => clearTimeout(timer);
	}, [value, wait]);
	return settled;
};

function SearchBox({ userId, onClose }: { readonly userId: string; readonly onClose: () => void }) {
	const navigate = useNavigate();
	const phone = useIsMobile();
	const { openInReader } = useReadingPreferences(userId);
	const [text, setText] = useState("");
	const settled = useSettled(text, 200);
	const folders = useQuery(groupsQuery(userId, "folder"));
	const tags = useQuery(groupsQuery(userId, "tag"));
	const search = useQuery(searchQuery(userId, settled));

	// Follows the text at once, so results don't stay when it gets too short to search.
	const searches = searchWords(text).length > 0;
	const waiting = searches && (text.trim() !== settled.trim() || search.isFetching);
	const failed = searches && !waiting && search.isError;
	const { links, notes } = (searches && !search.isError && search.data) || { links: [], notes: [] };
	const groups = [
		...findGroups("folder", folders.data ?? [], text).map((found) => ({
			kind: "folder" as GroupKind,
			...found
		})),
		...findGroups("tag", tags.data ?? [], text).map((found) => ({
			kind: "tag" as GroupKind,
			...found
		}))
	];

	const message: ReactNode =
		text.trim() === "" ? (
			"Search links, notes, folders and tags."
		) : !searches ? (
			`Type ${searchWordMinLength} characters to search links and notes.`
		) : failed ? (
			<>
				Couldn’t search links and notes.
				<Button
					variant="outline"
					size={phone ? "lg" : "sm"}
					// The list reads Enter as "open the chosen result".
					onKeyDown={(event) => event.stopPropagation()}
					onClick={() => void search.refetch()}
				>
					Try again
				</Button>
			</>
		) : links.length > 0 || notes.length > 0 ? null : waiting ? (
			"Searching…"
		) : groups.length > 0 ? (
			"No links or notes match."
		) : (
			`Nothing matches “${text.trim()}”.`
		);

	return (
		// It doesn't filter: the server and `findGroups` already did.
		<Command shouldFilter={false} label="Search" loop>
			<CommandInput
				placeholder="Search your library…"
				value={text}
				onValueChange={setText}
				maxLength={searchMaxLength}
				touch={phone}
				busy={waiting}
				end={
					phone ? (
						<Button variant="ghost" size="icon-lg" aria-label="Close search" onClick={onClose}>
							<XIcon />
						</Button>
					) : undefined
				}
			/>
			{/* Shorter on phones, where the keyboard covers the rest. */}
			<CommandList label="Results" className="max-h-84 md:max-h-96">
				{groups.length > 0 && (
					<CommandGroup heading="Folders and tags">
						{groups.map(({ kind, group, name }) => {
							const Icon = groupIcon[kind];
							return (
								<SearchItem
									key={group.id}
									value={`${kind}-${group.id}`}
									icon={<Icon />}
									kind={kind === "folder" ? "Folder" : "Tag"}
									title={name}
									count={group.linkCount}
									touch={phone}
									onSelect={() => {
										onClose();
										void navigate(viewLink(`${kind}-${group.id}`));
									}}
								/>
							);
						})}
					</CommandGroup>
				)}
				{links.length > 0 && (
					<CommandGroup heading="Links">
						{links.map((link) => (
							<SearchItem
								key={link.id}
								value={`link-${link.id}`}
								icon={<Link2 />}
								{...linkLines(link)}
								archived={link.archived}
								touch={phone}
								onSelect={() => {
									onClose();
									if (!openInReader) {
										window.open(link.url.href, "_blank", "noopener,noreferrer");
										return;
									}
									void navigate({
										to: "/links/$linkId",
										params: { linkId: link.id },
										// Beside a list that has it.
										search: linkSearch(link.archived ? "archived" : "home")
									});
								}}
							/>
						))}
					</CommandGroup>
				)}
				{notes.length > 0 && (
					<CommandGroup heading="Notes">
						{notes.map((note) => (
							<SearchItem
								key={note.id}
								value={`note-${note.id}`}
								icon={<StickyNote />}
								title={note.text}
								detail={[{ text: note.link.title ?? addressOf(note.link), match: false }]}
								touch={phone}
								onSelect={() => {
									onClose();
									void navigate({
										to: "/links/$linkId",
										params: { linkId: note.link.id },
										search: linkSearch("home", { note: note.id })
									});
								}}
							/>
						))}
					</CommandGroup>
				)}
			</CommandList>
			{message !== null && (
				<div
					role="status"
					className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm text-content-secondary"
				>
					{message}
				</div>
			)}
			{!phone && (
				<div
					aria-hidden
					className="-mx-1 mt-1 flex items-center gap-4 border-t border-border-default px-3 pt-2 pb-1 text-xs text-content-tertiary"
				>
					<span className="flex items-center gap-1.5">
						<Kbd>↑↓</Kbd> Move
					</span>
					<span className="flex items-center gap-1.5">
						<Kbd>↵</Kbd> Open
					</span>
					<span className="flex items-center gap-1.5">
						<Kbd>esc</Kbd> Close
					</span>
				</div>
			)}
		</Command>
	);
}
