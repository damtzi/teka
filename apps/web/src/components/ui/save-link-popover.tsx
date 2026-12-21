import { LoaderCircle } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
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

// The Save link popover under the top bar's "Save link" Button: a URL field and Save. Enter saves,
// Esc closes, and an error shows under the field. It holds no state: the caller owns the draft and
// the save, and passes the trigger Button.
// Paper: SaveLinkPopover (with showFolder off until folders exist, plan stage 6).
function SaveLinkPopover({
	trigger,
	open,
	onOpenChange,
	url,
	onUrlChange,
	saving,
	error,
	onSubmit
}: {
	/** The Button that opens it, rendered as the popover's trigger. */
	readonly trigger: ReactElement;
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
	readonly url: string;
	readonly onUrlChange: (url: string) => void;
	readonly saving: boolean;
	/** Shown under the field. */
	readonly error: string | undefined;
	readonly onSubmit: () => void;
}) {
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!saving) onSubmit();
	};
	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger render={trigger} />
			<PopoverContent align="end" className="w-90 gap-3 p-3">
				{/* noValidate: the browser's own bubbles would show outside the popover. */}
				<form noValidate onSubmit={submit} className="flex flex-col gap-3">
					<PopoverHeader>
						<PopoverTitle>Save a link</PopoverTitle>
						<PopoverDescription>
							Teka fetches the article so you can read it here.
						</PopoverDescription>
					</PopoverHeader>
					<Field data-invalid={error !== undefined || undefined} className="gap-1.5">
						{/* The title above names the popover; the field still needs a name. */}
						<FieldLabel htmlFor="save-link-url" className="sr-only">
							Link
						</FieldLabel>
						<Input
							id="save-link-url"
							name="url"
							type="url"
							placeholder="https://"
							autoComplete="off"
							value={url}
							disabled={saving}
							aria-invalid={error !== undefined || undefined}
							onChange={(event) => onUrlChange(event.target.value)}
						/>
						<FieldError>{error}</FieldError>
					</Field>
					<div className="flex justify-end">
						<Button type="submit" size="sm" disabled={saving}>
							{saving && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
							{saving ? "Saving…" : "Save"}
						</Button>
					</div>
				</form>
			</PopoverContent>
		</Popover>
	);
}

export { SaveLinkPopover };
