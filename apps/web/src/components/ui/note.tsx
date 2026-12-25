import { cn } from "cn";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger
} from "#components/ui/dropdown-menu.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";

// A note in the reader's details: the text as typed, when it was written, and a … menu with Edit and Delete.
// The menu's Button shows on hover or keyboard focus with a mouse, and is always there on phones and
// touch screens. A long note shows eight lines and "Show more". `highlighted` is the note the address
// names: it has an accent outline, scrolls into view and shows in full. Paper: Note.
function Note({
	text,
	date,
	edited = false,
	highlighted = false,
	onEdit,
	onDelete
}: {
	readonly text: string;
	/** "Today at 13:40". */
	readonly date: string;
	readonly edited?: boolean;
	readonly highlighted?: boolean;
	readonly onEdit: () => void;
	readonly onDelete: () => void;
}) {
	const root = useRef<HTMLDivElement>(null);
	const body = useRef<HTMLParagraphElement>(null);
	const [expanded, setExpanded] = useState(highlighted);
	const [long, setLong] = useState(false);

	useEffect(() => {
		if (!highlighted) return;
		setExpanded(true);
		root.current?.scrollIntoView({ block: "nearest" });
	}, [highlighted]);

	// Whether the text is cut off depends on the width, so it is measured, not counted.
	useLayoutEffect(() => {
		const element = body.current;
		if (element === null || expanded) return;
		const measure = () => setLong(element.scrollHeight > element.clientHeight);
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [text, expanded]);

	return (
		<div
			ref={root}
			role="listitem"
			aria-current={highlighted || undefined}
			className="group/note relative flex scroll-my-4 flex-col gap-1 rounded-md bg-surface-sunken p-2.5 ring-border-default hover:ring-1 aria-current:ring-1 aria-current:ring-accent"
		>
			<p
				ref={body}
				className={cn(
					"pr-7 text-sm wrap-anywhere whitespace-pre-wrap text-content-primary",
					!expanded && "line-clamp-8"
				)}
			>
				{text}
			</p>
			{!expanded && long && (
				<div className="flex">
					<Button variant="ghost" size="xs" className="-ml-2" onClick={() => setExpanded(true)}>
						Show more
					</Button>
				</div>
			)}
			<p className="text-xs text-content-tertiary">
				{date}
				{edited && " · Edited"}
			</p>
			<div className="absolute top-0.5 right-0.5 flex md:pointer-fine:top-1.5 md:pointer-fine:right-1.5">
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<Button
								variant="ghost"
								size="icon-lg"
								className="md:pointer-fine:size-6 md:pointer-fine:rounded-md md:pointer-fine:opacity-0 md:pointer-fine:group-hover/note:opacity-100 md:pointer-fine:focus-visible:opacity-100 md:pointer-fine:aria-expanded:opacity-100"
							/>
						}
						aria-label="More for this note"
					>
						<Ellipsis />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-40">
						<DropdownMenuItem className="h-9 md:pointer-fine:h-7" onClick={onEdit}>
							<Pencil />
							Edit
						</DropdownMenuItem>
						<DropdownMenuItem
							variant="destructive"
							className="h-9 md:pointer-fine:h-7"
							onClick={onDelete}
						>
							<Trash2 />
							Delete
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</div>
	);
}

// A note's shape while the notes load.
function NoteSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-2 p-2.5">
			<Skeleton className="h-3.5 w-52" />
			<Skeleton className="h-3.5 w-36" />
			<Skeleton className="h-3 w-20" />
		</div>
	);
}

export { Note, NoteSkeleton };
