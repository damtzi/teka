import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const noteItemMeta = {
	component: "NoteItem",
	whenNotToUse: [
		{
			when: "A link's notes beside its article",
			why: "The link is already on screen, and those notes are edited in place.",
			instead: "<Note>"
		},
		{
			when: "A saved link",
			why: "NoteItem shows the note first and has no favorite or archive.",
			instead: "<SavedItem>"
		}
	],
	aliases: ["note row", "notes list item"],
	// Rows go in a <SavedItemList label="Today">. <NoteItemSkeleton /> while it loads.
	example:
		'<SavedItemList label="Today"><NoteItem render={<Link to="/links/$linkId" params={{ linkId }} search={linkSearch("notes", { note: note.id })} />} note={note.text} linkTitle="Local-first software" site="inkandswitch.com" date="2h ago" /></SavedItemList>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
