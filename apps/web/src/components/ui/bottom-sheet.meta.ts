import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const bottomSheetMeta = {
	component: "BottomSheet",
	whenNotToUse: [
		{
			when: "Wide screens (md and up for Save link, lg and up for details)",
			why: "On a wide screen a sheet from the bottom spans far more than its content. Those widths have a popover or a side panel (DESIGN.md, Responsive).",
			instead: "<Popover>, or a panel in the page"
		},
		{
			when: "Asking the user to confirm something",
			why: "A confirmation needs a centered dialog that blocks the page.",
			instead: "<Dialog> (install with `shadcn add alert-dialog`)"
		}
	],
	aliases: ["drawer", "action sheet", "sheet", "mobile sheet"],
	// Controlled: the caller owns `open`. Render it only below the width where the wide version
	// takes over, or toggle it from a Button that only shows there (`lg:hidden`).
	example:
		'<BottomSheet open={open} onOpenChange={setOpen} title="Details" showClose>…</BottomSheet>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
