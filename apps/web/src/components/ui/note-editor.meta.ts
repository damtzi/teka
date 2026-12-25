import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const noteEditorMeta = {
	component: "NoteEditor",
	whenNotToUse: [
		{
			when: "A field in a form that is submitted as a whole",
			why: "NoteEditor has its own Save and Cancel.",
			instead: "<Field> with a <Textarea>"
		}
	],
	aliases: ["note field", "add a note", "edit note", "comment box"],
	// Controlled: the caller keeps the text until it is saved, and passes `error` when saving failed.
	example:
		'<NoteEditor label="New note" open={writing} text={text} canSave={text !== ""} onOpen={start} onTextChange={setText} onSave={save} onCancel={cancel} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
