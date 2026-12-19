import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const labelMeta = {
	component: "Label",
	whenNotToUse: [
		{
			when: "Labelling a field in a form",
			why: "FieldLabel is a Label that also dims with a disabled field and turns red with an invalid one.",
			instead: "<FieldLabel> inside a <Field>"
		}
	],
	limits: { maxLabelChars: 32 },
	replaces: ["label"],
	example: '<Label htmlFor="remember">Remember me</Label>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
