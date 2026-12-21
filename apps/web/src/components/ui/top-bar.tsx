import { cn } from "cn";
import { Bookmark, Search } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { SidebarTrigger } from "#components/ui/sidebar.tsx";

// The app shell's top bar, on surface-frame (DESIGN.md, Layout): the logo, the search trigger in the
// center and the page's primary action at the end. Brand and end are as wide as the sidebar, so the
// search trigger centers over the page. Paper: TopBar.
function TopBar({
	onSearch,
	action,
	className,
	...props
}: React.ComponentProps<"header"> & {
	/** Opens the command menu. */
	readonly onSearch: () => void;
	/** The primary action, such as the Save link popover. */
	readonly action: ReactNode;
}) {
	return (
		<header
			data-slot="top-bar"
			className={cn("flex h-12 shrink-0 items-center gap-2 pr-3", className)}
			{...props}
		>
			<div className="flex shrink-0 items-center gap-2 pl-4 md:w-58">
				{/* Below md the sidebar is a sheet, so it needs a button to open it. */}
				<SidebarTrigger className="-ml-2 md:hidden" />
				<div className="flex size-6 items-center justify-center rounded-md bg-accent-fill text-content-on-accent">
					<Bookmark aria-hidden className="size-3.5" />
				</div>
				<span className="text-sm font-semibold tracking-tight">Teka</span>
			</div>
			<div className="flex min-w-0 flex-1 justify-center">
				{/* Looks like a field, acts as a button: it opens the command menu, where typing happens. */}
				<Button
					variant="outline"
					onClick={onSearch}
					className="h-8 w-full max-w-110 justify-start gap-2 rounded-md border-border-default bg-surface-page pr-1.5 pl-2.5 font-normal text-content-tertiary hover:bg-surface-page hover:text-content-secondary"
				>
					<Search />
					<span className="flex-1 truncate text-left">Search your library…</span>
					<Kbd>/</Kbd>
				</Button>
			</div>
			<div className="flex shrink-0 justify-end pr-1 md:w-58">{action}</div>
		</header>
	);
}

export { TopBar };
