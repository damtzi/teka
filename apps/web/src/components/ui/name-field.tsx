import { cn } from "cn";
import { Check, LoaderCircle, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { FieldError } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";

// Keeps the focus in the field, which would save by losing it before the Button is pressed.
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

// The inline field for a folder's or tag's name: a new row at the end of its sidebar group, and in place
// of the list's title when renaming. Enter or clicking away saves, Esc cancels; on phones both have a
// Button. It stays open until the server has the name, because the name may be taken, and says so
// underneath. Paper: NameField.
function NameField({
	label,
	icon,
	initial = "",
	placeholder,
	maxLength,
	saving = false,
	error,
	lowercase = false,
	onSave,
	onCancel,
	className
}: {
	/** For screen readers: "New folder". */
	readonly label: string;
	readonly icon: ReactNode;
	readonly initial?: string;
	readonly placeholder?: string;
	readonly maxLength: number;
	readonly saving?: boolean;
	/** Shown under the field, about the name last sent. */
	readonly error?: string | undefined;
	/** Phones start names with a capital; tags have none. */
	readonly lowercase?: boolean;
	readonly onSave: (name: string) => void;
	readonly onCancel: () => void;
	readonly className?: string;
}) {
	const id = useId();
	const [name, setName] = useState(initial);
	const [sent, setSent] = useState<string>();
	// The error is about what was sent: typing on hides it.
	const shownError = name === sent ? error : undefined;

	// Removing the field from the page can also blur it, which must not save it.
	const cancelled = useRef(false);
	const cancel = () => {
		cancelled.current = true;
		onCancel();
	};
	const save = () => {
		if (saving) return;
		if (name.trim() === "" || name === initial) return cancel();
		setSent(name);
		onSave(name);
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		// While composing, such as Japanese, Enter and Esc belong to the input method.
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") {
			event.preventDefault();
			save();
		} else if (event.key === "Escape") {
			// Only the field: the phone's sidebar sheet stays open.
			event.preventDefault();
			event.stopPropagation();
			cancel();
		}
	};
	return (
		<div className={cn("flex flex-col gap-1", className)}>
			<div className="flex items-center gap-1">
				<span aria-hidden className="flex w-6 shrink-0 text-content-secondary [&_svg]:size-4">
					{icon}
				</span>
				<div className="relative min-w-0 flex-1">
					<Input
						id={id}
						aria-label={label}
						aria-invalid={shownError !== undefined || undefined}
						aria-describedby={shownError === undefined ? undefined : `${id}-error`}
						autoFocus
						autoComplete="off"
						autoCapitalize={lowercase ? "none" : "sentences"}
						enterKeyHint="done"
						placeholder={placeholder}
						maxLength={maxLength}
						// Not disabled: that would drop the focus.
						readOnly={saving}
						value={name}
						onFocus={(event) => event.currentTarget.select()}
						onChange={(event) => setName(event.target.value)}
						onKeyDown={onKeyDown}
						// A name already sent isn't sent again by clicking away.
						onBlur={() => {
							if (cancelled.current) return;
							if (shownError !== undefined) cancel();
							else if (name !== sent) save();
						}}
						className={cn("h-10 md:h-7 md:px-2", saving && "pr-7 opacity-50")}
					/>
					{saving && (
						<LoaderCircle
							aria-hidden
							className="absolute top-1/2 right-2 size-3.5 -translate-y-1/2 animate-spin text-content-tertiary"
						/>
					)}
				</div>
				<div className="flex gap-1 md:hidden">
					<Button
						variant="ghost"
						size="icon-lg"
						aria-label="Cancel"
						disabled={saving}
						onPointerDown={keepFocus}
						onMouseDown={keepFocus}
						onClick={cancel}
					>
						<X />
					</Button>
					<Button
						variant="secondary"
						size="icon-lg"
						aria-label="Save"
						disabled={saving || name.trim() === ""}
						onPointerDown={keepFocus}
						onMouseDown={keepFocus}
						onClick={save}
					>
						<Check />
					</Button>
				</div>
			</div>
			{shownError !== undefined && (
				<FieldError id={`${id}-error`} className="pl-7 text-xs">
					{shownError}
				</FieldError>
			)}
		</div>
	);
}

export { NameField };
