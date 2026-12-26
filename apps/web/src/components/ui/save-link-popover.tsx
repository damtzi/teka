import { cn } from "cn";
import { Folder, LoaderCircle } from "lucide-react";
import { useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { BottomSheet } from "#components/ui/bottom-sheet.tsx";
import { Button } from "#components/ui/button.tsx";
import { Field, FieldError, FieldLabel } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";
import { NamePickerButton, NamePickerPopover } from "#components/ui/name-picker.tsx";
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
	/** The name of the folder the link goes in, or "No folder". */
	readonly folder: string;
	/** The folder picker: `sheet` on phones, and `close` once a folder is chosen. */
	readonly folderPicker: (options: {
		readonly sheet: boolean;
		readonly close: () => void;
	}) => ReactNode;
	readonly onSubmit: () => void;
};

const title = "Save a link";
const description = "Teka fetches the article so you can read it here.";

// Save link from the top bar: a URL field, the folder it goes in, and Save. Enter saves, Esc closes, and an error shows under
// the field. A popover under the "Save link" Button from md up, a bottom sheet above the keyboard on
// phones, with the same form; there the folder picker takes over the sheet. The caller owns the draft and
// the save, and passes the trigger Button. Paper: SaveLinkPopover and "Save link sheet, folder, phone".
function SaveLinkPopover({
	trigger,
	layout = "popover",
	open,
	onOpenChange,
	...form
}: SaveLinkProps) {
	const [choosing, setChoosing] = useState(false);
	const close = () => setChoosing(false);
	if (layout === "sheet") {
		return (
			<BottomSheet
				open={open}
				onOpenChange={(next) => {
					close();
					onOpenChange(next);
				}}
				trigger={trigger}
				title={choosing ? "Folder" : title}
				{...(choosing ? { onBack: close } : { description })}
			>
				{choosing ? (
					form.folderPicker({ sheet: true, close })
				) : (
					<SaveLinkForm {...form} sheet onChooseFolder={() => setChoosing(true)} />
				)}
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
	folder,
	folderPicker,
	onSubmit,
	sheet = false,
	onChooseFolder
}: Omit<SaveLinkProps, "trigger" | "layout" | "open" | "onOpenChange"> & {
	readonly sheet?: boolean;
	readonly onChooseFolder?: () => void;
}) {
	const [choosing, setChoosing] = useState(false);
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
			{sheet && (
				<NamePickerButton
					look="field"
					icon={<Folder className="text-content-secondary" />}
					value={folder}
					aria-label={`Folder: ${folder}`}
					disabled={saving}
					onClick={onChooseFolder}
				/>
			)}
			<div className={cn("flex gap-2", sheet && "flex-col")}>
				{!sheet && (
					<NamePickerPopover
						trigger={
							<NamePickerButton
								look="small"
								className="mr-auto"
								icon={<Folder data-icon="inline-start" className="text-content-secondary" />}
								value={folder}
								disabled={saving}
							/>
						}
						label={`Folder: ${folder}`}
						open={choosing}
						onOpenChange={setChoosing}
					>
						{folderPicker({ sheet: false, close: () => setChoosing(false) })}
					</NamePickerPopover>
				)}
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
