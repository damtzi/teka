import { cn } from "cn";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "#components/ui/button.tsx";
import { Textarea } from "#components/ui/textarea.tsx";

// Keeps the focus in the field, which would save by losing it before the Button is pressed.
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

// A page title while it is edited: in place of the <h1>, in its size and with its text in the same spot, so
// nothing jumps. It is one line that wraps: Enter saves instead of adding a line. Clicking away saves too, Esc
// cancels, and on phones both have a Button. Empty is an answer (go back to the placeholder), so it can be saved.
// Paper: TitleField.
function TitleField({
	label,
	initial,
	placeholder,
	hint,
	maxLength,
	onSave,
	onCancel,
	className
}: {
	/** For screen readers: "Title". */
	readonly label: string;
	readonly initial: string;
	/** What shows when it is saved empty. */
	readonly placeholder: string;
	/** Says what saving it empty does. */
	readonly hint: string;
	readonly maxLength: number;
	/** Called once, with the text as typed. Unmount the field then. */
	readonly onSave: (title: string) => void;
	readonly onCancel: () => void;
	readonly className?: string;
}) {
	const id = useId();
	const [title, setTitle] = useState(initial);
	// Removing the field from the page can also blur it, which must not save again.
	const done = useRef(false);
	const finish = (then: () => void) => {
		if (done.current) return;
		done.current = true;
		then();
	};
	const cancel = () => finish(onCancel);
	const save = () => finish(() => (title === initial ? onCancel() : onSave(title)));
	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// While composing, such as Japanese, Enter and Esc belong to the input method.
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") {
			event.preventDefault();
			save();
		} else if (event.key === "Escape") {
			// Only the field: the link stays open.
			event.preventDefault();
			event.stopPropagation();
			cancel();
		}
	};
	return (
		<div className={cn("-mt-1.5 flex flex-col gap-2", className)}>
			<div className="-mx-3.25 flex">
				<Textarea
					id={id}
					rows={1}
					aria-label={label}
					aria-describedby={`${id}-hint`}
					autoFocus
					autoComplete="off"
					enterKeyHint="done"
					placeholder={placeholder}
					maxLength={maxLength}
					value={title}
					onFocus={(event) => event.currentTarget.setSelectionRange(initial.length, initial.length)}
					// Pasted text can have several lines.
					onChange={(event) => setTitle(event.target.value.replace(/\s*\n\s*/g, " "))}
					onKeyDown={onKeyDown}
					onBlur={save}
					className="min-h-0 resize-none px-3 py-1.25 text-xl font-semibold tracking-tight wrap-anywhere md:text-xl"
				/>
			</div>
			<div className="flex items-center justify-between gap-3 text-xs text-content-tertiary">
				<p id={`${id}-hint`}>{hint}</p>
				<p className="shrink-0 max-md:hidden">↵ to save · esc to cancel</p>
				<div className="flex shrink-0 gap-1.5 md:hidden">
					<Button
						variant="ghost"
						size="lg"
						onPointerDown={keepFocus}
						onMouseDown={keepFocus}
						onClick={cancel}
					>
						Cancel
					</Button>
					<Button
						variant="secondary"
						size="lg"
						onPointerDown={keepFocus}
						onMouseDown={keepFocus}
						onClick={save}
					>
						Save
					</Button>
				</div>
			</div>
		</div>
	);
}

export { TitleField };
