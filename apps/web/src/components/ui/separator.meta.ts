import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const separatorMeta = {
	component: "Separator",
	whenNotToUse: [
		{
			when: "Between rows of a list",
			why: "Spacing separates rows; a line on every row makes a list busy.",
			instead: "The gap of <ItemGroup>, or <ItemSeparator> where a line is needed"
		}
	],
	aliases: ["divider", "rule", "line"],
	replaces: ["hr"],
	example: "<Separator />",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
