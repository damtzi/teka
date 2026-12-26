import { cn } from "cn";
import { Bookmark, Search } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { SidebarTrigger } from "#components/ui/sidebar.tsx";
import { keysOf } from "#lib/shortcuts.ts";

// The app shell's top bar, on surface-frame (DESIGN.md, Layout): the logo, the search trigger in the
// center and the page's primary action at the end. From md up, brand and end are as wide as the
// sidebar, so the search trigger centers over the page. Below md (DESIGN.md, Responsive) it is 56px:
// a menu button for the sidebar sheet, the logo, then search as an icon and the action (which renders
// itself as an icon Button there). Paper: TopBar (`layout="phone"` below md).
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
			className={cn("flex h-14 shrink-0 items-center gap-2 pr-2 md:h-12 md:pr-3", className)}
			{...props}
		>
			<div className="flex shrink-0 items-center gap-2 pl-1 md:w-58 md:pl-4">
				{/* Below md the sidebar is a sheet, so it needs a button to open it. */}
				<SidebarTrigger size="icon-lg" className="md:hidden" />
				<div className="flex size-6 items-center justify-center rounded-md bg-accent-fill text-content-on-accent">
					<Bookmark aria-hidden className="size-3.5" />
				</div>
				<span className="text-sm font-semibold tracking-tight">Teka</span>
			</div>
			<div className="hidden min-w-0 flex-1 justify-center px-2 md:flex">
				{/* Looks like a field, acts as a button: it opens the command menu, where typing happens. */}
				<Button
					variant="outline"
					onClick={onSearch}
					className="h-8 w-full max-w-110 justify-start gap-2 rounded-md border-border-default bg-surface-page pr-1.5 pl-2.5 font-normal text-content-tertiary hover:bg-surface-page hover:text-content-secondary"
				>
					<Search />
					<span className="flex-1 truncate text-left">Search your library…</span>
					<Kbd>{keysOf("search")}</Kbd>
				</Button>
			</div>
			<div className="flex flex-1 items-center justify-end gap-1 pr-1 md:w-58 md:flex-none">
				<Button
					variant="ghost"
					size="icon-lg"
					aria-label="Search"
					onClick={onSearch}
					className="md:hidden"
				>
					<Search />
				</Button>
				{action}
			</div>
		</header>
	);
}

export { TopBar };
