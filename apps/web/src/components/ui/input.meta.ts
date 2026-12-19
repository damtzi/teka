import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const inputMeta = {
	component: "Input",
	whenNotToUse: [
		{
			when: "Text longer than one line",
			why: "An input cannot wrap, so long text scrolls out of view.",
			instead: "<Textarea> (install it with `shadcn add textarea`)"
		},
		{
			when: "A field without a visible label",
			why: "A placeholder disappears on typing and is not a label for screen readers.",
			instead: "<Field> with <FieldLabel htmlFor> around the <Input id>"
		}
	],
	aliases: ["text field", "text box", "form input"],
	replaces: ["input"],
	example:
		'<Field><FieldLabel htmlFor="url">URL</FieldLabel><Input id="url" type="url" name="url" /></Field>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
