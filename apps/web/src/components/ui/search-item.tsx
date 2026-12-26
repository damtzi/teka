import { cn } from "cn";
import { Archive } from "lucide-react";
import type { ReactNode } from "react";
import { CommandItem } from "#components/ui/command.tsx";

/** Text in pieces, with those that match the search marked. */
type MarkedPieces = ReadonlyArray<{ readonly text: string; readonly match: boolean }>;

// Weight and the darkest text color, not the accent, which is for things to act on.
function Marked({ text }: { readonly text: MarkedPieces }) {
	return text.map((piece, index) =>
		piece.match ? (
			<mark key={index} className="bg-transparent font-semibold text-content-primary">
				{piece.text}
			</mark>
		) : (
			piece.text
		)
	);
}

// A search result in the command menu, built on <CommandItem>: what it is, and a second line with where the
// match is. A folder or a tag is one line with its count at the end. Paper: SearchItem.
function SearchItem({
	value,
	icon,
	kind,
	title,
	detail,
	count,
	archived = false,
	touch = false,
	onSelect
}: {
	/** Tells the results apart: "link-<id>". */
	readonly value: string;
	readonly icon: ReactNode;
	/** For screen readers, when the group's heading doesn't say it: "Folder". */
	readonly kind?: string;
	readonly title: MarkedPieces;
	/** Site and author, or the piece of text that matched. */
	readonly detail?: MarkedPieces;
	/** How many links a folder or tag has. */
	readonly count?: number;
	/** Says "Archived" at the end. */
	readonly archived?: boolean;
	/** On phones: a taller row. */
	readonly touch?: boolean;
	readonly onSelect: () => void;
}) {
	return (
		<CommandItem
			value={value}
			check={false}
			onSelect={onSelect}
			className={cn(
				"items-start gap-2.5 [&>svg]:mt-0.5 [&>svg]:text-content-tertiary",
				touch && (detail === undefined ? "py-2.5" : "py-2")
			)}
		>
			{icon}
			{kind !== undefined && <span className="sr-only">{kind}: </span>}
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="truncate">
					<Marked text={title} />
				</span>
				{detail !== undefined && (
					<span className="truncate text-xs text-content-secondary">
						<Marked text={detail} />
					</span>
				)}
			</span>
			{archived && (
				<span className="flex h-5 shrink-0 items-center gap-1 text-xs text-content-tertiary">
					<Archive className="size-3" aria-hidden />
					Archived
				</span>
			)}
			{count !== undefined && (
				<span className="flex h-5 shrink-0 items-center text-xs text-content-tertiary">
					{count}
					<span className="sr-only">{count === 1 ? " link" : " links"}</span>
				</span>
			)}
		</CommandItem>
	);
}

export { SearchItem, type MarkedPieces };
