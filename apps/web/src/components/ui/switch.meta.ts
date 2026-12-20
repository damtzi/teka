import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const switchMeta = {
	component: "Switch",
	whenNotToUse: [
		{
			when: "A choice that only applies when a form is submitted",
			why: "A switch takes effect at once; users don't expect to press Save after it.",
			instead: "<Checkbox> (install with `shadcn add checkbox`)"
		}
	],
	aliases: ["toggle", "on/off", "setting"],
	// Inside a horizontal Field so the label is clickable and announced.
	example:
		'<Field orientation="horizontal"><FieldLabel htmlFor="open-reader">Open links in the reader</FieldLabel><Switch id="open-reader" /></Field>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
