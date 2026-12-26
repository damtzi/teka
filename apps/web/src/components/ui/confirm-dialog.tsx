import { LoaderCircle } from "lucide-react";
import { Button } from "#components/ui/button.tsx";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle
} from "#components/ui/dialog.tsx";
import { FieldError } from "#components/ui/field.tsx";

// Asks before something that can't be undone. The title names the thing, the text says what happens to the
// rest, and the button says what it does. It stays open until the server has answered, so a failure shows in
// it. Paper: ConfirmDialog.
function ConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	confirm,
	working,
	workingLabel,
	error,
	onConfirm
}: {
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
	readonly title: string;
	readonly description: string;
	/** "Delete folder", not "OK". */
	readonly confirm: string;
	readonly working: boolean;
	/** The button while working: "Deleting…". */
	readonly workingLabel: string;
	readonly error?: string | undefined;
	readonly onConfirm: () => void;
}) {
	return (
		<Dialog open={open} onOpenChange={(next) => !working && onOpenChange(next)}>
			<DialogContent
				role="alertdialog"
				showCloseButton={false}
				className="gap-5 p-5 shadow-overlay"
			>
				<div className="flex min-w-0 flex-col gap-1.5">
					<DialogTitle className="leading-6 font-semibold wrap-anywhere">{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
					<FieldError className="pt-1.5">{error}</FieldError>
				</div>
				<div className="flex justify-end gap-2">
					<DialogClose
						disabled={working}
						render={<Button variant="outline" className="max-md:h-9 max-md:flex-1" />}
					>
						Cancel
					</DialogClose>
					<Button
						variant="destructive"
						className="max-md:h-9 max-md:flex-1"
						disabled={working}
						onClick={onConfirm}
					>
						{working && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
						{working ? workingLabel : confirm}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}

export { ConfirmDialog };
