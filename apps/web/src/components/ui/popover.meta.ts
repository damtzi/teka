import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const popoverMeta = {
	component: "PopoverContent",
	whenNotToUse: [
		{
			when: "A list of actions",
			why: "A menu gets arrow-key navigation and roles that a popover lacks.",
			instead: "<DropdownMenu>"
		},
		{
			when: "Content the user must deal with before going on, such as confirming a deletion",
			why: "A popover closes on an outside click; a decision needs a modal.",
			instead: "<AlertDialog> (install with `shadcn add alert-dialog`)"
		}
	],
	aliases: ["popup", "flyout", "save link form"],
	// The trigger renders the Button, so it keeps the Button's look and focus ring.
	example:
		'<Popover><PopoverTrigger render={<Button size="sm"><Plus data-icon="inline-start" />Save link</Button>} /><PopoverContent align="end">…</PopoverContent></Popover>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
