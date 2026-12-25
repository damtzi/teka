import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const noteMeta = {
	component: "Note",
	whenNotToUse: [
		{
			when: "A note in the Notes page's list, apart from its link",
			why: "Note doesn't say which link it belongs to, and it can't be opened.",
			instead: "<NoteItem>"
		},
		{
			when: "Text that can't be edited or deleted",
			why: "Note always has its … menu.",
			instead: "a paragraph on bg-surface-sunken"
		}
	],
	aliases: ["note card", "annotation", "comment"],
	// Goes in an element with role="list". To edit, render a <NoteEditor> in its place.
	example:
		'<Note text="Compare with Automerge docs." date="Yesterday at 18:05" edited onEdit={edit} onDelete={remove} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
