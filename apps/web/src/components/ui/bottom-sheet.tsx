import { ArrowLeft, XIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetTrigger
} from "#components/ui/sheet.tsx";

// A sheet from the bottom edge, for phone and tablet (DESIGN.md, Responsive): Save link below md,
// the reader's details below lg. A handle, the title (with a close Button when `showClose`), then the
// content. Paper: "Save link sheet, phone" and "Home – details sheet, phone".
function BottomSheet({
	open,
	onOpenChange,
	trigger,
	title,
	count,
	description,
	showClose = false,
	onBack,
	children
}: {
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
	/** The Button that opens it, if any. */
	readonly trigger?: ReactElement;
	readonly title: string;
	/** A quiet number after the title, such as how many notes. */
	readonly count?: number | undefined;
	readonly description?: string;
	/** A close Button next to the title. Sheets with a form close with Esc or the scrim. */
	readonly showClose?: boolean;
	/** Shows a back arrow before the title, while the sheet shows a picker in place of its content. */
	readonly onBack?: (() => void) | undefined;
	readonly children: ReactNode;
}) {
	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			{trigger && <SheetTrigger render={trigger} />}
			<SheetContent
				side="bottom"
				showCloseButton={false}
				className="max-h-[85svh] gap-4 rounded-t-lg border-t-0 px-5 pt-2 pb-8 ring-1 ring-border-default"
			>
				<div aria-hidden className="h-1 w-9 shrink-0 self-center rounded-full bg-border-strong" />
				<div className="flex items-center justify-between gap-2">
					{onBack && (
						// Focused, because what opened the picker is gone.
						<Button
							key={title}
							variant="ghost"
							size="icon-lg"
							aria-label="Back"
							autoFocus
							className="-ml-2.5"
							onClick={onBack}
						>
							<ArrowLeft />
						</Button>
					)}
					<div className="flex min-w-0 flex-1 flex-col gap-0.5">
						<div className="flex items-baseline gap-2">
							<SheetTitle className="font-semibold">{title}</SheetTitle>
							{count !== undefined && (
								<span className="text-xs text-content-tertiary">{count}</span>
							)}
						</div>
						{description && <SheetDescription>{description}</SheetDescription>}
					</div>
					{showClose && (
						<SheetClose render={<Button variant="ghost" size="icon-lg" className="-mr-2" />}>
							<XIcon />
							<span className="sr-only">Close</span>
						</SheetClose>
					)}
				</div>
				{children}
			</SheetContent>
		</Sheet>
	);
}

export { BottomSheet };
