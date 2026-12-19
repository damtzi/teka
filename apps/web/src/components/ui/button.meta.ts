import type { ComponentMeta } from "#lib/component-meta.ts";

export const buttonMeta = {
	component: "Button",
	whenNotToUse: [
		{
			when: "Navigating to another page or URL",
			why: "A Button announces an action. Navigation needs a link, so it can open in a new tab and shows its URL.",
			instead: "<Link> from @tanstack/react-router, or <a> for external URLs"
		}
	],
	limits: {
		maxLabelChars: 24,
		maxPerView: { prop: "variant", value: "default", max: 1 }
	},
	aliases: ["CTA", "action", "submit"],
	replaces: ["button"],
	example: '<Button type="submit">Save</Button>',
	// Icons are lucide-react children. `data-icon` trims the padding on the icon's side; the button sizes
	// and colors the svg, so pass no size or color classes:
	// <Button><Plus data-icon="inline-start" />Add link</Button>
	// <Button variant="outline">Open<ExternalLink data-icon="inline-end" /></Button>
	// Layout only, like `shadcn/no-restyle`'s `allow: ["layout"]`. `button.tsx` types `style` from this.
	allowedStyles: [
		"margin",
		"marginBlock",
		"marginInline",
		"marginTop",
		"marginRight",
		"marginBottom",
		"marginLeft",
		"width",
		"minWidth",
		"maxWidth",
		"flex",
		"flexGrow",
		"flexShrink",
		"flexBasis",
		"alignSelf",
		"justifySelf",
		"order",
		"gridColumn",
		"gridRow"
	]
} as const satisfies ComponentMeta;
