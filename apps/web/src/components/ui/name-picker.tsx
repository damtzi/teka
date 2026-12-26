import { cn } from "cn";
import { ChevronDown, Plus } from "lucide-react";
import { useState, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { Command, CommandInput, CommandItem, CommandList } from "#components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "#components/ui/popover.tsx";

type NamePickerOption = {
	readonly id: string;
	readonly name: string;
	readonly icon: ReactNode;
};

// Type to find, or create: the one picker behind "Move to folder", the save form's folder and a link's tags.
// Typing a name that doesn't exist adds a "Create" row. In a popover from md up; on phones it takes over the
// bottom sheet, and opens without the keyboard so the list shows first. Paper: NamePicker.
function NamePicker({
	label,
	placeholder,
	options,
	selected,
	last,
	sheet = false,
	keyOf,
	toName,
	onPick,
	onCreate
}: {
	/** For screen readers: "Folders". */
	readonly label: string;
	readonly placeholder: string;
	readonly options: ReadonlyArray<NamePickerOption>;
	/** The ids that end with a check. */
	readonly selected: ReadonlyArray<string>;
	/** A row after the others that isn't a name, such as "No folder". Hidden while typing. */
	readonly last?: NamePickerOption;
	/** In a bottom sheet: larger, and without a popover's padding. */
	readonly sheet?: boolean;
	/** What makes two names the same, for finding them. */
	readonly keyOf: (text: string) => string;
	/** The name as it would be stored, or `null` when it can't be one. */
	readonly toName: (text: string) => string | null;
	readonly onPick: (id: string) => void;
	readonly onCreate: (name: string) => void;
}) {
	const [query, setQuery] = useState("");
	const key = keyOf(query);
	const found = key === "" ? options : options.filter(({ name }) => keyOf(name).includes(key));
	const name = toName(query);
	const creates = name !== null && !options.some((option) => keyOf(option.name) === key);
	const row = cn("rounded-lg", sheet && "min-h-10");

	const option = ({ id, name: text, icon }: NamePickerOption) => (
		<CommandItem
			key={id}
			value={id}
			// Draws the check that <CommandItem> has at its end.
			data-checked={selected.includes(id)}
			className={row}
			onSelect={() => {
				setQuery("");
				onPick(id);
			}}
		>
			{icon}
			<span className="min-w-0 flex-1 truncate">{text}</span>
			{selected.includes(id) && <span className="sr-only">, chosen</span>}
		</CommandItem>
	);

	return (
		// It finds names itself: cmdk's own search is fuzzy, and "Create" must not be filtered out.
		<Command shouldFilter={false} label={label} className={cn(sheet && "bg-transparent p-0")}>
			<CommandInput
				touch={sheet}
				placeholder={placeholder}
				value={query}
				onValueChange={setQuery}
			/>
			<CommandList className="pt-1">
				{found.map(option)}
				{last !== undefined && key === "" && option(last)}
				{creates && (
					<CommandItem
						value="create"
						className={row}
						onSelect={() => {
							setQuery("");
							onCreate(name);
						}}
					>
						<Plus />
						<span className="min-w-0 flex-1 truncate">Create “{name}”</span>
					</CommandItem>
				)}
				{key !== "" && name === null && (
					<p className="px-2 py-1.5 text-sm text-content-secondary">That name is too long.</p>
				)}
			</CommandList>
		</Command>
	);
}

// The Button that shows what is chosen and opens the picker.
function NamePickerButton({
	value,
	icon,
	muted = false,
	look = "text",
	className,
	...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "children"> & {
	/** The name chosen, or "No folder". */
	readonly value: string;
	readonly icon?: ReactNode;
	/** Nothing is chosen. */
	readonly muted?: boolean;
	/**
	 * `text`: among text, such as a link's details. `small`: next to a small Button. `wide`: across a sheet.
	 * `field`: the same, as tall as the sheet's Inputs.
	 */
	readonly look?: "text" | "small" | "wide" | "field";
}) {
	return (
		<Button
			variant={look === "text" ? "ghost" : "outline"}
			size={look === "text" ? "xs" : look === "small" ? "sm" : "lg"}
			className={cn(
				"min-w-0 shrink justify-start font-normal",
				look === "text" && "-ml-2 max-w-full self-start text-sm",
				(look === "wide" || look === "field") && "w-full",
				look === "field" && "h-11 text-base",
				className
			)}
			{...props}
		>
			{icon}
			<span
				className={cn(
					"min-w-0 truncate text-left",
					(look === "wide" || look === "field") && "flex-1",
					muted && "text-content-secondary"
				)}
			>
				{value}
			</span>
			<ChevronDown data-icon="inline-end" className="text-content-tertiary" />
		</Button>
	);
}

// The popover a <NamePicker> goes in, from md up.
function NamePickerPopover({
	trigger,
	label,
	open,
	onOpenChange,
	children
}: {
	readonly trigger: ReactElement;
	/** For screen readers: "Folder: Reading list". */
	readonly label: string;
	/** Leave both out to let it open and close by itself. */
	readonly open?: boolean;
	readonly onOpenChange?: (open: boolean) => void;
	readonly children: ReactNode;
}) {
	return (
		<Popover {...(open === undefined ? {} : { open })} {...(onOpenChange && { onOpenChange })}>
			<PopoverTrigger render={trigger} aria-label={label} />
			<PopoverContent align="start" className="w-60 gap-0 p-0">
				{children}
			</PopoverContent>
		</Popover>
	);
}

export { NamePicker, NamePickerButton, NamePickerPopover, type NamePickerOption };
