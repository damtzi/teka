import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const appSidebarMeta = {
	component: "AppSidebar",
	whenNotToUse: [
		{
			when: "Navigation inside a page",
			why: "AppSidebar is the app's main navigation and appears once, in the signed-in layout.",
			instead: "<Tabs> (install with `shadcn add tabs`)"
		}
	],
	aliases: ["app navigation", "account menu", "sign out"],
	// Inside <SidebarProvider>, followed by <SidebarInset>, in routes/_authed.tsx. The active row
	// follows the URL. className="top-12" starts it under the TopBar.
	example:
		'<AppSidebar className="top-12" user={session.user} onSignOut={() => signOut.mutate()} groups={<SidebarGroups userId={userId} />} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
