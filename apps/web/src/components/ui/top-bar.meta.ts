import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const topBarMeta = {
	component: "TopBar",
	whenNotToUse: [
		{
			when: "A header inside a page, such as the list header or the reader toolbar",
			why: "The top bar is the app shell's, and appears once, in the signed-in layout.",
			instead: "A plain <div> with the page's own heading"
		}
	],
	aliases: ["app bar", "header", "navbar", "search trigger"],
	// One per app, above the Sidebar inside <SidebarProvider>, in routes/_authed.tsx.
	example: "<TopBar onSearch={() => setSearchOpen(true)} action={<SaveLink userId={userId} />} />",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
