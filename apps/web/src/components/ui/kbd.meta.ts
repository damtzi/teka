import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const kbdMeta = {
	component: "Kbd",
	whenNotToUse: [
		{
			when: "Inline code or a file name",
			why: "Kbd means a key to press.",
			instead: "<code>"
		}
	],
	limits: { maxLabelChars: 8 },
	aliases: ["keyboard shortcut", "hotkey", "key"],
	replaces: ["kbd"],
	example: "<Kbd>/</Kbd>",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
