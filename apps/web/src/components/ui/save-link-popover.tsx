import { cn } from "cn";
import { LoaderCircle } from "lucide-react";
import type { FormEvent, ReactElement, ReactNode } from "react";
import { BottomSheet } from "#components/ui/bottom-sheet.tsx";
import { Button } from "#components/ui/button.tsx";
import { Field, FieldError, FieldLabel } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger
} from "#components/ui/popover.tsx";

type SaveLinkProps = {
	/** The Button that opens it, rendered as the trigger. */
	readonly trigger: ReactElement;
	/** `sheet`: a bottom sheet, for phones (DESIGN.md, Responsive). */
	readonly layout?: "popover" | "sheet";
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
	readonly url: string;
	readonly onUrlChange: (url: string) => void;
	readonly saving: boolean;
	/** Shown under the field. */
	readonly error: string | undefined;
	/** A Button next to Save that leads out of the error, such as "Open in Archived". */
	readonly action?: ReactNode;
	readonly onSubmit: () => void;
};

const title = "Save a link";
const description = "Teka fetches the article so you can read it here.";

// Save link from the top bar: a URL field and Save. Enter saves, Esc closes, and an error shows under
// the field. A popover under the "Save link" Button from md up, a bottom sheet above the keyboard on
// phones, with the same form. It holds no state: the caller owns the draft and the save, and passes
// the trigger Button. Paper: SaveLinkPopover (with showFolder off until folders exist, plan stage 6)
// and "Save link sheet, phone".
function SaveLinkPopover({
	trigger,
	layout = "popover",
	open,
	onOpenChange,
	...form
}: SaveLinkProps) {
	if (layout === "sheet") {
		return (
			<BottomSheet
				open={open}
				onOpenChange={onOpenChange}
				trigger={trigger}
				title={title}
				description={description}
			>
				<SaveLinkForm {...form} sheet />
			</BottomSheet>
		);
	}
	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger render={trigger} />
			<PopoverContent align="end" className="w-90 gap-3 p-3">
				<PopoverHeader>
					<PopoverTitle>{title}</PopoverTitle>
					<PopoverDescription>{description}</PopoverDescription>
				</PopoverHeader>
				<SaveLinkForm {...form} />
			</PopoverContent>
		</Popover>
	);
}

function SaveLinkForm({
	url,
	onUrlChange,
	saving,
	error,
	action,
	onSubmit,
	sheet = false
}: Pick<SaveLinkProps, "url" | "onUrlChange" | "saving" | "error" | "action" | "onSubmit"> & {
	readonly sheet?: boolean;
}) {
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!saving) onSubmit();
	};
	return (
		// noValidate: the browser's own bubbles would show outside the popover.
		<form noValidate onSubmit={submit} className="flex flex-col gap-3">
			<Field data-invalid={error !== undefined || undefined} className="gap-1.5">
				{/* The title above names the form; the field still needs a name. */}
				<FieldLabel htmlFor="save-link-url" className="sr-only">
					Link
				</FieldLabel>
				<Input
					id="save-link-url"
					name="url"
					type="url"
					inputMode="url"
					placeholder="https://"
					autoComplete="off"
					// A sheet opens for typing: the keyboard comes up with it.
					autoFocus={sheet}
					value={url}
					disabled={saving}
					aria-invalid={error !== undefined || undefined}
					onChange={(event) => onUrlChange(event.target.value)}
					className={cn(sheet && "h-11 text-base")}
				/>
				<FieldError>{error}</FieldError>
			</Field>
			<div className={cn("flex gap-2", sheet ? "flex-col" : "justify-end")}>
				{!sheet && action}
				<Button type="submit" size={sheet ? "lg" : "sm"} disabled={saving}>
					{saving && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
					{saving ? "Saving…" : "Save"}
				</Button>
				{sheet && action}
			</div>
		</form>
	);
}

export { SaveLinkPopover };
