import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const sidebarMeta = {
	component: "Sidebar",
	whenNotToUse: [
		{
			when: "Navigation inside a page, such as tabs between views of one item",
			why: "The Sidebar is the app's main navigation and appears once, in the app layout.",
			instead: "<Tabs> (install with `shadcn add tabs`)"
		}
	],
	aliases: ["nav", "navigation", "side nav", "app shell"],
	// One per app, in the authed layout. Wrap it and the page in <SidebarProvider>. Rows are
	// <SidebarMenuButton render={<Link to="/" />} isActive>: the button renders as the link.
	example:
		'<SidebarProvider><Sidebar><SidebarContent><SidebarGroup><SidebarMenu><SidebarMenuItem><SidebarMenuButton render={<Link to="/" />} isActive><House />Home</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent></Sidebar><SidebarInset>…</SidebarInset></SidebarProvider>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
