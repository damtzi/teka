import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const badgeMeta = {
	component: "Badge",
	whenNotToUse: [
		{
			when: "An action the user can take",
			why: "A badge reads as a label, not something to press.",
			instead: '<Button size="xs" variant="outline">'
		}
	],
	limits: { maxLabelChars: 24 },
	aliases: ["tag", "chip", "label", "pill"],
	// Tags on a link use variant="secondary"; the tag being viewed uses "outline".
	example: '<Badge variant="secondary">local-first</Badge>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
