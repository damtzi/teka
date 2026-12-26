import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const titleFieldMeta = {
	component: "TitleField",
	whenNotToUse: [
		{
			when: "The name of a folder or tag",
			why: "A name can be taken, so its field waits for the server, and it can't be empty.",
			instead: "<NameField>"
		},
		{
			when: "A field in a form that is submitted as a whole",
			why: "TitleField saves by itself, on Enter or when it loses focus.",
			instead: "<Field> with an <Input>"
		}
	],
	aliases: ["edit title", "rename link", "inline title", "heading input"],
	// It takes the place of the page's <h1>. Unmount it once saved or cancelled, and show the new title at once. When it
	// opens from a menu, give the menu a `finalFocus`, or closing it takes the focus and ends the edit.
	example:
		'<TitleField label="Title" initial="Local-first software" placeholder={pageTitle} hint="Leave it empty to use the page’s own title." maxLength={300} onSave={saveTitle} onCancel={close} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
