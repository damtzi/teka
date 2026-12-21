import { Link, useRouterState } from "@tanstack/react-router";
import { Archive, Ellipsis, Heart, House, LogOut, NotebookPen, Settings } from "lucide-react";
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
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem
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
// has Sign out. The Folders and Tags groups come with them (plan stage 6). Paper: AppSidebar.
function AppSidebar({
	user,
	onSignOut,
	signingOut = false,
	...props
}: React.ComponentProps<typeof Sidebar> & {
	readonly user: { readonly name: string; readonly email: string };
	readonly onSignOut: () => void;
	readonly signingOut?: boolean;
}) {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	return (
		<Sidebar variant="inset" {...props}>
			<SidebarContent>
				<SidebarGroup>
					<SidebarMenu>
						{pages.map(({ to, label, icon: Icon }) => (
							<SidebarMenuItem key={to}>
								<SidebarMenuButton render={<Link to={to} />} isActive={pathname === to}>
									<Icon />
									<span>{label}</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroup>
			</SidebarContent>
			<SidebarFooter>
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton render={<Link to="/settings" />} isActive={pathname === "/settings"}>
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
