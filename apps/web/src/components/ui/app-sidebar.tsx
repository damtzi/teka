import { Link, useRouterState } from "@tanstack/react-router";
import {
	Archive,
	Bookmark,
	Ellipsis,
	Heart,
	House,
	LogOut,
	NotebookPen,
	Settings,
	X
} from "lucide-react";
import { Button } from "#components/ui/button.tsx";
import { Avatar, AvatarFallback } from "#components/ui/avatar.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger
} from "#components/ui/dropdown-menu.tsx";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar
} from "#components/ui/sidebar.tsx";

const pages = [
	{ to: "/", label: "Home", icon: House },
	{ to: "/favorites", label: "Favorites", icon: Heart },
	{ to: "/notes", label: "Notes", icon: NotebookPen },
	{ to: "/archived", label: "Archived", icon: Archive }
] as const;

// "Ada Lovelace" → "AL".
const initials = (name: string) =>
	name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word[0]!.toUpperCase())
		.join("");

// Teka's inset sidebar (DESIGN.md, Layout): the pages, then Settings and the account, whose menu
// has Sign out. The pages and the Folders and Tags groups scroll; the rest stays in view. Below md it is a 288px
// sheet with the logo and a close Button on top, and it closes when a page is picked (DESIGN.md,
// Responsive). Paper: AppSidebar, and "Sidebar sheet, phone".
function AppSidebar({
	user,
	onSignOut,
	signingOut = false,
	groups,
	...props
}: React.ComponentProps<typeof Sidebar> & {
	readonly user: { readonly name: string; readonly email: string };
	readonly onSignOut: () => void;
	readonly signingOut?: boolean;
	/** The Folders and Tags groups, under the pages. */
	readonly groups?: React.ReactNode;
}) {
	const pathname = useRouterState({
		// An open link belongs to the page whose list it was opened from (ADR 10).
		select: ({ location }) =>
			location.pathname.startsWith("/links/")
				? `/${(location.search as { in?: string }).in ?? ""}`
				: location.pathname
	});
	const { isMobile, setOpenMobile } = useSidebar();
	const isActive = (to: string) => pathname === to;
	const closeSheet = () => setOpenMobile(false);
	return (
		<Sidebar variant="inset" {...props}>
			{isMobile && (
				<SidebarHeader className="h-14 flex-row items-center gap-2 pr-2 pl-4">
					<div className="flex size-6 items-center justify-center rounded-md bg-accent-fill text-content-on-accent">
						<Bookmark aria-hidden className="size-3.5" />
					</div>
					<span className="flex-1 text-sm font-semibold tracking-tight text-content-primary">
						Teka
					</span>
					<Button variant="ghost" size="icon-lg" aria-label="Close menu" onClick={closeSheet}>
						<X />
					</Button>
				</SidebarHeader>
			)}
			<SidebarContent>
				<SidebarGroup>
					<SidebarMenu>
						{pages.map(({ to, label, icon: Icon }) => (
							<SidebarMenuItem key={to}>
								<SidebarMenuButton
									render={<Link to={to} onClick={closeSheet} />}
									isActive={isActive(to)}
								>
									<Icon />
									<span>{label}</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroup>
				{groups}
			</SidebarContent>
			<SidebarFooter>
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							render={<Link to="/settings" onClick={closeSheet} />}
							isActive={isActive("/settings")}
						>
							<Settings />
							<span>Settings</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
					<SidebarMenuItem>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={<SidebarMenuButton size="lg" />}
								aria-label={`Account: ${user.email}`}
							>
								<Avatar size="sm">
									<AvatarFallback>{initials(user.name)}</AvatarFallback>
								</Avatar>
								<div className="flex min-w-0 flex-1 flex-col">
									<span className="truncate font-medium text-content-primary">{user.name}</span>
									<span className="truncate text-xs text-content-tertiary">{user.email}</span>
								</div>
								<Ellipsis className="text-content-tertiary" />
							</DropdownMenuTrigger>
							<DropdownMenuContent side="top" align="start">
								<DropdownMenuGroup>
									<DropdownMenuLabel>{user.email}</DropdownMenuLabel>
								</DropdownMenuGroup>
								<DropdownMenuSeparator />
								<DropdownMenuItem disabled={signingOut} onClick={onSignOut}>
									<LogOut />
									Sign out
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarFooter>
		</Sidebar>
	);
}

export { AppSidebar };
