import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { cn } from "cn";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle
} from "#components/ui/dialog.tsx";
import { InputGroup, InputGroupAddon } from "#components/ui/input-group.tsx";
import { SearchIcon, CheckIcon, LoaderCircle } from "lucide-react";

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
	return (
		<CommandPrimitive
			data-slot="command"
			className={cn(
				"flex size-full flex-col overflow-hidden rounded-lg! bg-surface-raised p-1 text-content-primary",
				className
			)}
			{...props}
		/>
	);
}

function CommandDialog({
	title = "Command Palette",
	description = "Search for a command to run...",
	children,
	className,
	showCloseButton = false,
	...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
	title?: string;
	description?: string;
	className?: string;
	showCloseButton?: boolean;
	children: React.ReactNode;
}) {
	return (
		<Dialog {...props}>
			<DialogHeader className="sr-only">
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription>{description}</DialogDescription>
			</DialogHeader>
			<DialogContent
				// Pinned to the top on phones, where the keyboard covers the lower half (DESIGN.md,
				// Responsive); a third down from md up.
				className={cn(
					"top-2 max-w-[calc(100%-1rem)] translate-y-0 overflow-hidden rounded-lg! p-0 md:top-1/3",
					className
				)}
				showCloseButton={showCloseButton}
			>
				{children}
			</DialogContent>
		</Dialog>
	);
}

function CommandInput({
	className,
	touch = false,
	busy = false,
	end,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
	/** Something is loading: a spinner takes the place of the magnifier. */
	busy?: boolean;
	/** At the end of the field, such as a close Button on phones. */
	end?: React.ReactNode;
	/** In a phone's sheet: 44px high, with 16px text (iOS zooms into smaller fields). */
	touch?: boolean;
}) {
	return (
		<div data-slot="command-input-wrapper" className={cn("p-1 pb-0", touch && "p-0.5")}>
			<InputGroup
				className={cn(
					"h-8! rounded-lg! border-border-default bg-surface-sunken shadow-none! *:data-[slot=input-group-addon]:pl-2!",
					touch && "h-11!"
				)}
			>
				<CommandPrimitive.Input
					data-slot="command-input"
					className={cn(
						touch ? "text-base" : "text-sm",
						"w-full outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
						className
					)}
					{...props}
				/>
				<InputGroupAddon>
					{busy ? (
						<LoaderCircle className="size-4 shrink-0 animate-spin opacity-50" aria-hidden />
					) : (
						<SearchIcon className="size-4 shrink-0 opacity-50" />
					)}
				</InputGroupAddon>
				{end !== undefined && <InputGroupAddon align="inline-end">{end}</InputGroupAddon>}
			</InputGroup>
		</div>
	);
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
	return (
		<CommandPrimitive.List
			data-slot="command-list"
			className={cn(
				"no-scrollbar max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
				className
			)}
			{...props}
		/>
	);
}

function CommandEmpty({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
	return (
		<CommandPrimitive.Empty
			data-slot="command-empty"
			className={cn("py-6 text-center text-sm", className)}
			{...props}
		/>
	);
}

function CommandGroup({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
	return (
		<CommandPrimitive.Group
			data-slot="command-group"
			className={cn(
				"overflow-hidden p-1 text-content-primary **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-content-secondary",
				className
			)}
			{...props}
		/>
	);
}

function CommandSeparator({
	className,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
	return (
		<CommandPrimitive.Separator
			data-slot="command-separator"
			className={cn("-mx-1 h-px bg-border-default", className)}
			{...props}
		/>
	);
}

function CommandItem({
	className,
	children,
	check = true,
	...props
}: React.ComponentProps<typeof CommandPrimitive.Item> & {
	/** Keeps room at the end for the check of a chosen item. */
	check?: boolean;
}) {
	return (
		<CommandPrimitive.Item
			data-slot="command-item"
			className={cn(
				"group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:bg-fill-subtle data-selected:text-content-primary [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-selected:*:[svg]:text-content-primary",
				className
			)}
			{...props}
		>
			{children}
			{check && (
				<CheckIcon className="ml-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100" />
			)}
		</CommandPrimitive.Item>
	);
}

function CommandShortcut({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="command-shortcut"
			className={cn(
				"ml-auto text-xs tracking-widest text-content-secondary group-data-selected/command-item:text-content-primary",
				className
			)}
			{...props}
		/>
	);
}

export {
	Command,
	CommandDialog,
	CommandInput,
	CommandList,
	CommandEmpty,
	CommandGroup,
	CommandItem,
	CommandShortcut,
	CommandSeparator
};
