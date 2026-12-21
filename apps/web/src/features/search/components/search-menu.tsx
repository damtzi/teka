import { useEffect } from "react";
import {
	Command,
	CommandDialog,
	CommandEmpty,
	CommandInput,
	CommandList
} from "#components/ui/command.tsx";

// Whether a key press is typing into a field, where `/` must stay a character.
const typing = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

// The command menu the top bar's search trigger and `/` open. Empty until search exists (plan
// stage 7): it shows only that search is coming.
export function SearchMenu({
	open,
	onOpenChange
}: {
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
}) {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
			if (typing(event.target)) return;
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
			description="Search your library."
		>
			<Command>
				<CommandInput placeholder="Search your library…" />
				<CommandList>
					<CommandEmpty>Search comes in a later update.</CommandEmpty>
				</CommandList>
			</Command>
		</CommandDialog>
	);
}
