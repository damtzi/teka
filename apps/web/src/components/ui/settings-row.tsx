import type { ReactNode } from "react";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldError,
	FieldLabel,
	FieldTitle
} from "#components/ui/field.tsx";

// A row in a settings section: what it is on the left, the control on the right. With `htmlFor` (a Switch's
// id) the label is clickable. Paper: SettingsRow.
function SettingsRow({
	label,
	htmlFor,
	description,
	error,
	children
}: {
	readonly label: string;
	/** The id of the control, when the label names it, such as a Switch. */
	readonly htmlFor?: string;
	readonly description: string;
	/** Under the description. */
	readonly error?: string | undefined;
	/** The control: a Switch or a Button. */
	readonly children: ReactNode;
}) {
	return (
		<Field
			orientation="horizontal"
			className="gap-6 py-3.5 has-[>[data-slot=field-content]]:items-center"
		>
			<FieldContent className="min-w-0">
				{htmlFor === undefined ? (
					<FieldTitle className="leading-5">{label}</FieldTitle>
				) : (
					<FieldLabel htmlFor={htmlFor} className="leading-5 text-content-primary">
						{label}
					</FieldLabel>
				)}
				{/* Polite: it can change, such as an export's progress. */}
				<FieldDescription aria-live="polite" className="leading-5 wrap-anywhere">
					{description}
				</FieldDescription>
				<FieldError className="leading-5">{error}</FieldError>
			</FieldContent>
			{children}
		</Field>
	);
}

export { SettingsRow };
