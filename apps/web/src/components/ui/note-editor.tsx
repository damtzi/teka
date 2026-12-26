import { cn } from "cn";
import { LoaderCircle } from "lucide-react";
import { useId, type KeyboardEvent } from "react";
import { Button } from "#components/ui/button.tsx";
import { Field, FieldError, FieldLabel } from "#components/ui/field.tsx";
import { Textarea } from "#components/ui/textarea.tsx";
import { isKeys } from "#lib/shortcuts.ts";

// The field a note is written in, for a new note and for editing one: one line until it has focus, then
// with Cancel and Save. ⌘Enter (Ctrl+Enter) saves, Esc cancels. It holds no state: the caller owns the text, and keeps it
// until the server has it, so a failed save loses nothing. Paper: NoteEditor.
function NoteEditor({
	label,
	open,
	text,
	saving = false,
	error,
	canSave,
	autoFocus = false,
	onOpen,
	onTextChange,
	onSave,
	onCancel
}: {
	/** Names the field for screen readers, such as "New note". */
	readonly label: string;
	/** Whether something is being written: shows Cancel and Save. */
	readonly open: boolean;
	readonly text: string;
	readonly saving?: boolean;
	/** Shown under the field. */
	readonly error?: string | null;
	/** Off when the text can't be saved: empty or too long. */
	readonly canSave: boolean;
	/** For an edit: starts at the end of the text. */
	readonly autoFocus?: boolean;
	/** The field got focus. */
	readonly onOpen?: () => void;
	readonly onTextChange: (text: string) => void;
	readonly onSave: () => void;
	readonly onCancel: () => void;
}) {
	const id = useId();
	const invalid = Boolean(error);
	const save = () => {
		if (canSave && !saving) onSave();
	};
	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// While composing, such as Japanese, Enter and Esc belong to the input method.
		if (event.nativeEvent.isComposing) return;
		if (isKeys(event, "saveNote")) {
			event.preventDefault();
			save();
		} else if (isKeys(event, "cancelNote") && open) {
			// Only the edit: a sheet around it stays open.
			event.preventDefault();
			event.stopPropagation();
			event.currentTarget.blur();
			onCancel();
		}
	};
	return (
		<div className="flex flex-col gap-2">
			<Field data-invalid={invalid || undefined}>
				<FieldLabel htmlFor={id} className="sr-only">
					{label}
				</FieldLabel>
				<Textarea
					id={id}
					placeholder="Add a note…"
					value={text}
					disabled={saving}
					aria-invalid={invalid || undefined}
					autoFocus={autoFocus}
					onFocus={(event) => {
						if (autoFocus) event.currentTarget.setSelectionRange(text.length, text.length);
						onOpen?.();
					}}
					onChange={(event) => onTextChange(event.target.value)}
					onKeyDown={onKeyDown}
					// A long note scrolls inside the field, so Save stays in view.
					className={cn(
						"max-h-80 resize-none wrap-anywhere text-content-primary",
						!open && "min-h-0"
					)}
				/>
				<FieldError>{error}</FieldError>
			</Field>
			{open && (
				<div className="flex justify-end gap-1.5">
					<Button
						variant="ghost"
						size="sm"
						className="max-md:h-9"
						disabled={saving}
						onClick={onCancel}
					>
						Cancel
					</Button>
					<Button
						variant="secondary"
						size="sm"
						className="max-md:h-9"
						disabled={saving || !canSave}
						onClick={save}
					>
						{saving && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
						{saving ? "Saving…" : "Save"}
					</Button>
				</div>
			)}
		</div>
	);
}

export { NoteEditor };
