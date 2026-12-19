import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const alertMeta = {
	component: "Alert",
	whenNotToUse: [
		{
			when: "An error about one field",
			why: "The message belongs next to the field it is about.",
			instead: "<FieldError> inside that <Field>"
		},
		{
			when: "A short confirmation after an action",
			why: "An Alert stays on the page; a confirmation should go away on its own.",
			instead: "A toast (install Sonner with `shadcn add sonner`)"
		}
	],
	aliases: ["callout", "banner", "notice", "error message"],
	example:
		'<Alert variant="destructive"><CircleAlert /><AlertTitle>Could not save the link</AlertTitle><AlertDescription>Check your connection and try again.</AlertDescription></Alert>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
