import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const textareaMeta = {
	component: "Textarea",
	whenNotToUse: [
		{
			when: "A single line of text, such as a URL or a title",
			why: "A textarea lets Enter add lines, so it can't submit a one-line form.",
			instead: "<Input>"
		}
	],
	aliases: ["multiline input", "text area", "note editor"],
	replaces: ["textarea"],
	// It grows with its content (field-sizing-content), from min-h-16.
	example: '<Textarea id="note" name="note" placeholder="Add a note…" />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
